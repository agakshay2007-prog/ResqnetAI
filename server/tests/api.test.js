import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import { createApp } from '../app.js';
import { seedDatabase } from '../scripts/seed.js';
import Vehicle from '../models/Vehicle.js';
import Inventory from '../models/Inventory.js';
import AgentExecution from '../models/AgentExecution.js';

let app;
let citizenToken;
let adminToken;
let warehouseMgrToken;
let warehouseMgr2Token;
let createdEmergencyId;
let createdOrderId;
let assignedVehicleId;

test.before(async () => {
  process.env.NODE_ENV = 'test';
  process.env.USE_IN_MEMORY_DB = 'true';
  process.env.JWT_SECRET = 'test_jwt_secret_for_resqnet_ai_12345';

  const { mode } = await connectDB();
  await seedDatabase({ clearExisting: true });
  app = createApp({ dbMode: mode });
});

test.after(async () => {
  await disconnectDB();
});

test('1. Citizen registration succeeds and assigns CITIZEN role', async () => {
  const res = await request(app).post('/api/auth/register').send({
    name: 'Test Citizen Bengaluru',
    email: 'newcitizen@resqnet.ai',
    password: 'Password@123',
    phone: '+91-99000-11111',
    location: 'Electronic City',
    role: 'ADMIN' // Attempted privilege escalation should be ignored
  });

  assert.equal(res.status, 201);
  assert.ok(res.body.token);
  assert.equal(res.body.user.role, 'CITIZEN');
  assert.equal(res.body.user.email, 'newcitizen@resqnet.ai');
});

test('2. Citizen login succeeds', async () => {
  const res = await request(app).post('/api/auth/login').send({
    email: 'citizen@resqnet.ai',
    password: 'Citizen@123'
  });
  assert.equal(res.status, 200);
  assert.ok(res.body.token);
  assert.equal(res.body.user.role, 'CITIZEN');
  citizenToken = res.body.token;
});

test('3. Admin login succeeds', async () => {
  const res = await request(app).post('/api/auth/login').send({
    email: 'admin@resqnet.ai',
    password: 'Admin@123'
  });
  assert.equal(res.status, 200);
  assert.ok(res.body.token);
  assert.equal(res.body.user.role, 'ADMIN');
  adminToken = res.body.token;
});

test('4. Warehouse manager login succeeds', async () => {
  const res = await request(app).post('/api/auth/login').send({
    email: 'warehouse@resqnet.ai',
    password: 'Warehouse@123'
  });
  assert.equal(res.status, 200);
  assert.ok(res.body.token);
  assert.equal(res.body.user.role, 'WAREHOUSE_MANAGER');
  warehouseMgrToken = res.body.token;

  const res2 = await request(app).post('/api/auth/login').send({
    email: 'whitefield.mgr@resqnet.ai',
    password: 'Warehouse@123'
  });
  assert.equal(res2.status, 200);
  warehouseMgr2Token = res2.body.token;
});

test('5. Unauthorized access prevention across roles', async () => {
  // Unauthenticated
  const noAuth = await request(app).get('/api/emergencies');
  assert.equal(noAuth.status, 401);

  // Citizen cannot initiate AI response or view admin analytics
  const citizenAnalytics = await request(app)
    .get('/api/analytics/dashboard')
    .set('Authorization', `Bearer ${citizenToken}`);
  assert.equal(citizenAnalytics.status, 403);

  const citizenCoord = await request(app)
    .post(`/api/agents/coordinate/${new mongoose.Types.ObjectId()}`)
    .set('Authorization', `Bearer ${citizenToken}`);
  assert.equal(citizenCoord.status, 403);

  // Warehouse manager cannot create vehicles
  const whCreateVeh = await request(app)
    .post('/api/vehicles')
    .set('Authorization', `Bearer ${warehouseMgrToken}`)
    .send({
      vehicleId: 'RESQ-VH-99',
      name: 'Unauthorized',
      type: 'Mini Truck',
      capacityUnits: 100,
      currentLocationName: 'Bengaluru'
    });
  assert.equal(whCreateVeh.status, 403);
});

test('6. Emergency creation works and triggers initial detection triage', async () => {
  const res = await request(app)
    .post('/api/emergencies')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({
      title: 'Electronic City Phase 2 Flood Relief Needed',
      description: '20 people stranded due to flood waterlogging near Infosys gate; urgent drinking water and food packets needed.',
      category: 'Flood',
      severity: 'HIGH',
      locationName: 'Electronic City',
      affectedPeople: 20,
      requiredSupplies: [
        { item: 'Drinking Water', quantity: 50, unit: 'liters' },
        { item: 'Food Packets', quantity: 20, unit: 'packets' }
      ],
      contactInfo: '+91-98450-11223'
    });

  assert.equal(res.status, 201);
  assert.equal(res.body.emergency.status, 'PENDING');
  assert.ok(['HIGH', 'CRITICAL'].includes(res.body.emergency.priority));
  createdEmergencyId = res.body.emergency._id;
});

test('7. Inventory updates work for assigned warehouse manager and block cross-warehouse tampering', async () => {
  const invRes = await request(app)
    .get('/api/inventory')
    .set('Authorization', `Bearer ${warehouseMgrToken}`);
  assert.equal(invRes.status, 200);
  assert.ok(invRes.body.inventory.length > 0);

  const item = invRes.body.inventory[0];
  const oldQty = item.quantity;

  // Assigned manager updates stock
  const patchRes = await request(app)
    .patch(`/api/inventory/${item._id}`)
    .set('Authorization', `Bearer ${warehouseMgrToken}`)
    .send({ quantity: oldQty + 25 });
  assert.equal(patchRes.status, 200);
  assert.equal(patchRes.body.item.quantity, oldQty + 25);

  // Negative stock rejected
  const negRes = await request(app)
    .patch(`/api/inventory/${item._id}`)
    .set('Authorization', `Bearer ${warehouseMgrToken}`)
    .send({ quantity: -10 });
  assert.equal(negRes.status, 400);

  // Whitefield manager blocked from updating Electronic City inventory
  const crossRes = await request(app)
    .patch(`/api/inventory/${item._id}`)
    .set('Authorization', `Bearer ${warehouseMgr2Token}`)
    .send({ quantity: 999 });
  assert.equal(crossRes.status, 403);
});

test('8 & 9. Agent execution & vehicle assignment log all 5 agents and prevent duplicate assignment', async () => {
  const res = await request(app)
    .post(`/api/agents/coordinate/${createdEmergencyId}`)
    .set('Authorization', `Bearer ${adminToken}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.emergency.status, 'ALLOCATED');
  assert.ok(res.body.reliefOrder);
  assert.equal(res.body.logs.length, 5);

  const agentNames = res.body.logs.map((l) => l.agentName);
  assert.deepEqual(agentNames, [
    'Emergency Detection Agent',
    'Supply Management Agent',
    'Route Intelligence Agent',
    'Dispatch Agent',
    'Coordination Agent'
  ]);

  createdOrderId = res.body.reliefOrder._id;
  assignedVehicleId = res.body.reliefOrder.vehicle._id;

  // Vehicle should now be marked unavailable / ASSIGNED
  const veh = await Vehicle.findById(assignedVehicleId);
  assert.equal(veh.isAvailable, false);
  assert.equal(veh.assignmentStatus, 'ASSIGNED');

  // Re-coordinating an already allocated emergency should be prevented (409)
  const dupRes = await request(app)
    .post(`/api/agents/coordinate/${createdEmergencyId}`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(dupRes.status, 409);
});

test('10. Successful delivery workflow progresses to DELIVERED and releases vehicle', async () => {
  const disp = await request(app)
    .patch(`/api/deliveries/${createdOrderId}/status`)
    .set('Authorization', `Bearer ${warehouseMgrToken}`)
    .send({ status: 'DISPATCHED', stockConfirmedByWarehouse: true });
  assert.equal(disp.status, 200);
  assert.equal(disp.body.delivery.status, 'DISPATCHED');

  const transit = await request(app)
    .patch(`/api/deliveries/${createdOrderId}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'IN_TRANSIT' });
  assert.equal(transit.status, 200);
  assert.equal(transit.body.delivery.status, 'IN_TRANSIT');

  const delivered = await request(app)
    .patch(`/api/deliveries/${createdOrderId}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'DELIVERED' });
  assert.equal(delivered.status, 200);
  assert.equal(delivered.body.delivery.status, 'DELIVERED');

  // Vehicle should be released back to AVAILABLE
  const veh = await Vehicle.findById(assignedVehicleId);
  assert.equal(veh.isAvailable, true);
  assert.equal(veh.assignmentStatus, 'AVAILABLE');
});

test('11. Insufficient inventory handling fails cleanly without marking completed', async () => {
  const emRes = await request(app)
    .post('/api/emergencies')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({
      title: 'Massive Flood Supply Request Exceeding Stock',
      description: 'Extreme requirement exceeding all warehouse inventory.',
      category: 'Flood',
      severity: 'CRITICAL',
      locationName: 'Electronic City',
      affectedPeople: 500,
      requiredSupplies: [{ item: 'Medical Kits', quantity: 99999, unit: 'kits' }],
      contactInfo: '+91-98450-00000'
    });
  assert.equal(emRes.status, 201);

  const coordRes = await request(app)
    .post(`/api/agents/coordinate/${emRes.body.emergency._id}`)
    .set('Authorization', `Bearer ${adminToken}`);

  assert.equal(coordRes.status, 422);
  assert.equal(coordRes.body.success, false);
  assert.equal(coordRes.body.failedStage, 'Supply Management Agent');
  assert.equal(coordRes.body.emergency.status, 'FAILED');
  assert.equal(coordRes.body.reliefOrder, null);
});

test('12. Unavailable vehicle handling fails cleanly without deducting inventory', async () => {
  // Temporarily mark all vehicles as MAINTENANCE
  await Vehicle.updateMany({}, { $set: { isAvailable: false, assignmentStatus: 'MAINTENANCE' } });

  const ecWaterBefore = await Inventory.findOne({ itemName: 'Drinking Water' }).lean();
  const totalWaterBefore = (
    await Inventory.find({ itemName: 'Drinking Water' }).lean()
  ).reduce((s, i) => s + i.quantity, 0);

  const emRes = await request(app)
    .post('/api/emergencies')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({
      title: 'No Vehicle Available Test Emergency',
      description: 'Small water request while fleet is unavailable.',
      category: 'Water Shortage',
      severity: 'HIGH',
      locationName: 'Koramangala',
      affectedPeople: 10,
      requiredSupplies: [{ item: 'Drinking Water', quantity: 20, unit: 'liters' }],
      contactInfo: '+91-98450-12345'
    });
  assert.equal(emRes.status, 201);

  const coordRes = await request(app)
    .post(`/api/agents/coordinate/${emRes.body.emergency._id}`)
    .set('Authorization', `Bearer ${adminToken}`);

  assert.equal(coordRes.status, 422);
  assert.equal(coordRes.body.success, false);
  assert.equal(coordRes.body.failedStage, 'Dispatch Agent');
  assert.equal(coordRes.body.emergency.status, 'FAILED');

  // Verify inventory was NOT deducted when dispatch failed
  const totalWaterAfter = (
    await Inventory.find({ itemName: 'Drinking Water' }).lean()
  ).reduce((s, i) => s + i.quantity, 0);
  assert.equal(totalWaterAfter, totalWaterBefore);
  assert.ok(ecWaterBefore);

  // Verify logs exist for this failed run
  const logsCount = await AgentExecution.countDocuments({ emergency: emRes.body.emergency._id });
  assert.equal(logsCount, 5);
});
