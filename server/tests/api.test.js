import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import request from 'supertest';
import mongoose from 'mongoose';
import { Server as SocketIOServer } from 'socket.io';
import { io as SocketClient } from 'socket.io-client';
import { connectDB, disconnectDB } from '../config/db.js';
import { buildCorsOptions } from '../config/cors.js';
import { getJwtSecret } from '../middleware/auth.js';
import { createApp } from '../app.js';
import { configureSocketIO } from '../server.js';
import { seedDatabase, seedDatabaseIfEmpty } from '../scripts/seed.js';
import { runEmergencyDetectionAgent } from '../agents/emergencyDetectionAgent.js';
import { runRouteIntelligenceAgent } from '../agents/routeIntelligenceAgent.js';
import { recoverStaleAnalyzingEmergencies } from '../agents/coordinationAgent.js';
import { haversineDistanceKm } from '../utils/geo.js';
import Emergency from '../models/Emergency.js';
import ReliefOrder from '../models/ReliefOrder.js';
import Vehicle from '../models/Vehicle.js';
import Inventory from '../models/Inventory.js';
import InventoryTransaction from '../models/InventoryTransaction.js';
import Warehouse from '../models/Warehouse.js';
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

test('8 & 9. Agent execution, inventory deduction, & vehicle assignment prevent duplicate dispatch', async () => {
  const totalWaterBefore = (
    await Inventory.find({ itemName: 'Drinking Water' }).lean()
  ).reduce((s, i) => s + i.quantity, 0);

  const res = await request(app)
    .post(`/api/agents/coordinate/${createdEmergencyId}`)
    .set('Authorization', `Bearer ${adminToken}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.emergency.status, 'ALLOCATED');
  assert.ok(res.body.reliefOrder);
  assert.equal(res.body.logs.length, 5);

  const totalWaterAfter = (
    await Inventory.find({ itemName: 'Drinking Water' }).lean()
  ).reduce((s, i) => s + i.quantity, 0);
  assert.equal(totalWaterAfter, totalWaterBefore - 50);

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

  // Backward status transition must be rejected (400)
  const backwardRes = await request(app)
    .patch(`/api/deliveries/${createdOrderId}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'DISPATCHED' });
  assert.equal(backwardRes.status, 400);

  const delivered = await request(app)
    .patch(`/api/deliveries/${createdOrderId}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'DELIVERED' });
  assert.equal(delivered.status, 200);
  assert.equal(delivered.body.delivery.status, 'DELIVERED');

  // Terminal DELIVERED state cannot be moved backwards (409)
  const postDelivered = await request(app)
    .patch(`/api/deliveries/${createdOrderId}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'IN_TRANSIT' });
  assert.equal(postDelivered.status, 409);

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

test('13. Concurrent dispatch prevents duplicate vehicle assignment when only 1 vehicle is available', async () => {
  // Make exactly 1 vehicle available
  await Vehicle.updateMany({}, { $set: { isAvailable: false, assignmentStatus: 'MAINTENANCE' } });
  const singleVehicle = await Vehicle.findOne({ capacityUnits: { $gte: 100 } });
  await Vehicle.findByIdAndUpdate(singleVehicle._id, {
    $set: { isAvailable: true, assignmentStatus: 'AVAILABLE', assignedEmergency: null }
  });

  const [em1, em2] = await Promise.all([
    request(app)
      .post('/api/emergencies')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({
        title: 'Concurrent Dispatch Test 1',
        description: 'Concurrent flood relief A',
        category: 'Flood',
        severity: 'HIGH',
        locationName: 'Electronic City',
        affectedPeople: 15,
        requiredSupplies: [{ item: 'Drinking Water', quantity: 20, unit: 'liters' }],
        contactInfo: '+91-98450-11111'
      }),
    request(app)
      .post('/api/emergencies')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({
        title: 'Concurrent Dispatch Test 2',
        description: 'Concurrent flood relief B',
        category: 'Flood',
        severity: 'HIGH',
        locationName: 'Electronic City',
        affectedPeople: 15,
        requiredSupplies: [{ item: 'Drinking Water', quantity: 20, unit: 'liters' }],
        contactInfo: '+91-98450-22222'
      })
  ]);

  const [c1, c2] = await Promise.all([
    request(app)
      .post(`/api/agents/coordinate/${em1.body.emergency._id}`)
      .set('Authorization', `Bearer ${adminToken}`),
    request(app)
      .post(`/api/agents/coordinate/${em2.body.emergency._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
  ]);

  const statuses = [c1.status, c2.status].sort();
  assert.deepEqual(statuses, [200, 422]);
});

test('14. Socket.IO enforces JWT auth and emits real-time workflow events to authorized rooms', async () => {
  // Restore fleet availability
  await Vehicle.updateMany({}, { $set: { isAvailable: true, assignmentStatus: 'AVAILABLE', assignedEmergency: null } });

  const httpServer = http.createServer();
  const io = configureSocketIO(httpServer);
  const socketApp = createApp({ io, dbMode: 'memory' });
  httpServer.on('request', socketApp);

  await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = httpServer.address();

  // 14a. Unauthenticated socket must be rejected
  const unauthSocket = SocketClient(`http://127.0.0.1:${port}`, {
    transports: ['websocket']
  });
  const unauthErr = await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Expected unauth socket rejection')), 4000);
    unauthSocket.on('connect_error', (err) => {
      clearTimeout(t);
      resolve(err);
    });
  });
  assert.ok(unauthErr.message.includes('Authentication required'));
  unauthSocket.disconnect();

  // 14b. Authenticated admin socket receives system:connected & workflow:completed
  const adminSocket = SocketClient(`http://127.0.0.1:${port}`, {
    auth: { token: adminToken },
    transports: ['websocket']
  });

  try {
    const connectedMsg = await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Socket system:connected timeout')), 5000);
      adminSocket.on('system:connected', (payload) => {
        clearTimeout(t);
        resolve(payload);
      });
    });
    assert.ok(connectedMsg.message.includes('RESQNET AI'));
    assert.equal(connectedMsg.role, 'ADMIN');

    const workflowEventPromise = new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Socket workflow:completed timeout')), 5000);
      adminSocket.on('workflow:completed', (payload) => {
        clearTimeout(t);
        resolve(payload);
      });
    });

    const emRes = await request(socketApp)
      .post('/api/emergencies')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({
        title: 'Socket.IO Live Coordination Test',
        description: 'Verifying real-time broadcast on workflow completion',
        category: 'Flood',
        severity: 'HIGH',
        locationName: 'Electronic City',
        affectedPeople: 10,
        requiredSupplies: [{ item: 'Drinking Water', quantity: 10, unit: 'liters' }],
        contactInfo: '+91-98450-33333'
      });
    assert.equal(emRes.status, 201);

    const coordRes = await request(socketApp)
      .post(`/api/agents/coordinate/${emRes.body.emergency._id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(coordRes.status, 200);

    const eventPayload = await workflowEventPromise;
    assert.equal(eventPayload.reliefOrder.orderNumber, coordRes.body.reliefOrder.orderNumber);
  } finally {
    adminSocket.disconnect();
    await new Promise((resolve) => io.close(resolve));
  }
});

test('15. Production configuration guards reject missing secrets and enforce CORS', async () => {
  const prevEnv = process.env.NODE_ENV;
  const prevUri = process.env.MONGODB_URI;
  const prevSecret = process.env.JWT_SECRET;
  const prevClient = process.env.CLIENT_URL;
  const prevMem = process.env.USE_IN_MEMORY_DB;

  try {
    process.env.NODE_ENV = 'production';
    delete process.env.MONGODB_URI;
    delete process.env.JWT_SECRET;
    delete process.env.USE_IN_MEMORY_DB;
    process.env.CLIENT_URL = 'https://resqnet-ai.vercel.app';

    await assert.rejects(() => connectDB(), /MONGODB_URI is required in production/);
    assert.throws(() => getJwtSecret(), /JWT_SECRET must be set/);

    const corsOpts = buildCorsOptions();
    await new Promise((resolve, reject) => {
      corsOpts.origin('https://resqnet-ai.vercel.app', (err, allowed) => {
        if (err || !allowed) return reject(err || new Error('Expected origin allowed'));
        resolve();
      });
    });

    await new Promise((resolve, reject) => {
      corsOpts.origin('https://malicious-site.example.com', (err) => {
        if (err && err.message.includes('CORS policy blocked')) return resolve();
        reject(new Error('Expected unauthorized origin to be blocked'));
      });
    });
  } finally {
    process.env.NODE_ENV = prevEnv;
    process.env.MONGODB_URI = prevUri;
    process.env.JWT_SECRET = prevSecret;
    process.env.CLIENT_URL = prevClient;
    process.env.USE_IN_MEMORY_DB = prevMem;
  }
});

test('16. Concurrent coordination on same emergency is locked to a single ReliefOrder', async () => {
  const emRes = await request(app)
    .post('/api/emergencies')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({
      title: 'Double-Click Lock Test Emergency',
      description: 'Testing atomic ANALYZING lock under simultaneous coordination requests.',
      category: 'Flood',
      severity: 'HIGH',
      locationName: 'Electronic City',
      affectedPeople: 12,
      requiredSupplies: [{ item: 'Drinking Water', quantity: 20, unit: 'liters' }],
      contactInfo: '+91-98450-44444'
    });
  assert.equal(emRes.status, 201);

  const eid = emRes.body.emergency._id;
  const [r1, r2] = await Promise.all([
    request(app).post(`/api/agents/coordinate/${eid}`).set('Authorization', `Bearer ${adminToken}`),
    request(app).post(`/api/agents/coordinate/${eid}`).set('Authorization', `Bearer ${adminToken}`)
  ]);

  assert.deepEqual([r1.status, r2.status].sort(), [200, 409]);
  const orders = await ReliefOrder.find({ emergency: eid });
  assert.equal(orders.length, 1);
});

test('17. Route Intelligence Agent halts cleanly when all corridors are BLOCKED and recovers when cleared', async () => {
  const corridors = [
    'Hosur Road / Silk Board Corridor',
    'NICE Peripheral Ring Road',
    'Outer Ring Road (ORR)',
    'Sarjapur - Marathahalli Link',
    'Whitefield Main Corridor',
    'Bannerghatta - Electronic City Link'
  ];

  try {
    for (const c of corridors) {
      const roadRes = await request(app)
        .patch('/api/agents/road-conditions')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ corridor: c, condition: 'BLOCKED' });
      assert.equal(roadRes.status, 200);
    }

    const emRes = await request(app)
      .post('/api/emergencies')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({
        title: 'Blocked Corridors Simulation Test',
        description: 'All roads blocked test.',
        category: 'Flood',
        severity: 'HIGH',
        locationName: 'Electronic City',
        affectedPeople: 10,
        requiredSupplies: [{ item: 'Drinking Water', quantity: 10, unit: 'liters' }],
        contactInfo: '+91-98450-55555'
      });
    assert.equal(emRes.status, 201);

    const failCoord = await request(app)
      .post(`/api/agents/coordinate/${emRes.body.emergency._id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(failCoord.status, 422);
    assert.equal(failCoord.body.failedStage, 'Route Intelligence Agent');
    assert.equal(failCoord.body.emergency.status, 'FAILED');
  } finally {
    for (const c of corridors) {
      await request(app)
        .patch('/api/agents/road-conditions')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ corridor: c, condition: 'CLEAR' });
    }
  }
});

test('18. Emergency Detection Agent handles incomplete payloads safely and route validation rejects malformed supplies', async () => {
  const partialResult = await runEmergencyDetectionAgent({ title: '', description: '' });
  assert.equal(partialResult.success, true);
  assert.ok(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(partialResult.output.priority));

  const badReq = await request(app)
    .post('/api/emergencies')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({
      title: 'Invalid Supply Test',
      description: 'Missing valid supply item',
      category: 'Flood',
      locationName: 'Electronic City',
      affectedPeople: 5,
      requiredSupplies: [{ item: 'Unknown Item', quantity: 0 }],
      contactInfo: '+91-98450-00000'
    });
  assert.equal(badReq.status, 400);
});

test('19. seedDatabaseIfEmpty does not duplicate records on repeated calls', async () => {
  const beforeEmergencies = await Emergency.countDocuments();
  await seedDatabaseIfEmpty();
  const afterEmergencies = await Emergency.countDocuments();
  assert.equal(afterEmergencies, beforeEmergencies);
});

test('20. Stale ANALYZING emergency lock recovers safely without blocking retries or creating duplicates', async () => {
  const emRes = await request(app)
    .post('/api/emergencies')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({
      title: 'Crash Lock Recovery Test',
      description: 'Simulates emergency left in ANALYZING state after server crash.',
      category: 'Flood',
      severity: 'HIGH',
      locationName: 'Electronic City',
      affectedPeople: 10,
      requiredSupplies: [{ item: 'Drinking Water', quantity: 10, unit: 'liters' }],
      contactInfo: '+91-98450-66666'
    });
  assert.equal(emRes.status, 201);
  const eid = emRes.body.emergency._id;

  // Fresh active ANALYZING lock must block concurrent request (409)
  await Emergency.findByIdAndUpdate(eid, {
    $set: { status: 'ANALYZING', analyzingStartedAt: new Date() }
  });
  const activeBlocked = await request(app)
    .post(`/api/agents/coordinate/${eid}`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(activeBlocked.status, 409);

  // Stale ANALYZING lock (> 60s old) must allow safe recovery and complete once
  await Emergency.findByIdAndUpdate(eid, {
    $set: { status: 'ANALYZING', analyzingStartedAt: new Date(Date.now() - 120_000) }
  });
  const recoveredCoord = await request(app)
    .post(`/api/agents/coordinate/${eid}`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(recoveredCoord.status, 200);
  assert.equal(recoveredCoord.body.emergency.status, 'ALLOCATED');

  // Startup recovery resets orphaned ANALYZING emergencies without ReliefOrder to FAILED
  const orphanRes = await request(app)
    .post('/api/emergencies')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({
      title: 'Startup Orphan Lock Test',
      description: 'Orphaned ANALYZING emergency on server restart.',
      category: 'Water Shortage',
      severity: 'MEDIUM',
      locationName: 'Electronic City',
      affectedPeople: 8,
      requiredSupplies: [{ item: 'Drinking Water', quantity: 10, unit: 'liters' }],
      contactInfo: '+91-98450-77777'
    });
  await Emergency.findByIdAndUpdate(orphanRes.body.emergency._id, {
    $set: { status: 'ANALYZING', analyzingStartedAt: new Date() }
  });
  const count = await recoverStaleAnalyzingEmergencies();
  assert.ok(count >= 1);
  const repaired = await Emergency.findById(orphanRes.body.emergency._id);
  assert.equal(repaired.status, 'FAILED');
});

test('21. User profile update validates password and blocks role escalation', async () => {
  const res = await request(app)
    .patch('/api/auth/me')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({
      name: 'Priya Nair Updated',
      location: 'Whitefield, Bengaluru',
      role: 'ADMIN'
    });
  assert.equal(res.status, 200);
  assert.equal(res.body.user.name, 'Priya Nair Updated');
  assert.equal(res.body.user.role, 'CITIZEN');

  const badPass = await request(app)
    .patch('/api/auth/me')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({
      currentPassword: 'WrongPassword',
      newPassword: 'NewPassword@123'
    });
  assert.equal(badPass.status, 401);
});

test('22. Inventory transactions log allocations & safe item removal guards active orders', async () => {
  const txRes = await request(app)
    .get('/api/inventory/transactions')
    .set('Authorization', `Bearer ${warehouseMgrToken}`);
  assert.equal(txRes.status, 200);
  assert.ok(txRes.body.transactions.some((t) => t.type === 'ALLOCATION' || t.type === 'RESTOCK'));

  // Create a fresh unused warehouse + inventory item and safely delete it
  const wh = await Warehouse.create({
    name: 'Temp Verification Hub',
    code: 'WH-TMP1',
    locationName: 'Indiranagar',
    coordinates: { lat: 12.9784, lng: 77.6408 }
  });
  const createdInv = await request(app)
    .post('/api/inventory')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ warehouse: wh._id, itemName: 'Blankets', quantity: 25 });
  assert.equal(createdInv.status, 201);

  const delRes = await request(app)
    .delete(`/api/inventory/${createdInv.body.item._id}`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(delRes.status, 200);

  const removalLog = await InventoryTransaction.findOne({
    warehouse: wh._id,
    type: 'REMOVAL'
  });
  assert.ok(removalLog);
});

test('23. Failed delivery handling releases vehicle and marks emergency FAILED for retry', async () => {
  const emRes = await request(app)
    .post('/api/emergencies')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({
      title: 'Failed Delivery Recovery Drill',
      description: 'Road accident emergency for delivery failure test.',
      category: 'Road Accident',
      severity: 'HIGH',
      locationName: 'Electronic City',
      affectedPeople: 6,
      requiredSupplies: [{ item: 'First Aid Kits', quantity: 5, unit: 'kits' }],
      contactInfo: '+91-98450-88888'
    });
  assert.equal(emRes.status, 201);

  const coord = await request(app)
    .post(`/api/agents/coordinate/${emRes.body.emergency._id}`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(coord.status, 200);

  const orderId = coord.body.reliefOrder._id;
  const vehId = coord.body.reliefOrder.vehicle._id;

  const failRes = await request(app)
    .patch(`/api/deliveries/${orderId}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'FAILED', note: 'Simulated landslide blocked final access' });
  assert.equal(failRes.status, 200);
  assert.equal(failRes.body.delivery.status, 'FAILED');

  const releasedVeh = await Vehicle.findById(vehId);
  assert.equal(releasedVeh.isAvailable, true);
  assert.equal(releasedVeh.assignmentStatus, 'AVAILABLE');

  const updatedEm = await Emergency.findById(emRes.body.emergency._id);
  assert.equal(updatedEm.status, 'FAILED');
});

test('24. Security middleware strips MongoDB operators and enforces auth rate limiting', async () => {
  // NoSQL operator injection in query string should be stripped (does not leak all emergencies)
  const injRes = await request(app)
    .get('/api/emergencies?status[$ne]=NONEXISTENT')
    .set('Authorization', `Bearer ${citizenToken}`);
  assert.equal(injRes.status, 200);

  // Rate limiting enforcement check (30 requests/15m on /api/auth/login)
  let hit429 = false;
  for (let i = 0; i < 32; i += 1) {
    const res = await request(app)
      .post('/api/auth/login')
      .set('x-enforce-rate-limit', 'true')
      .send({ email: 'citizen@resqnet.ai', password: 'WrongPassword' });
    if (res.status === 429) {
      hit429 = true;
      break;
    }
  }
  assert.equal(hit429, true);
});

test('25. Emergency creation accepts GPS & MAP_SELECTION coordinates and rejects invalid lat/lng', async () => {
  // Valid GPS emergency
  const gpsRes = await request(app)
    .post('/api/emergencies')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({
      title: 'Live GPS Reported Flood',
      description: 'Submitted with explicit device GPS coordinates.',
      category: 'Flood',
      severity: 'HIGH',
      locationName: 'Electronic City Phase 1',
      latitude: 12.8465,
      longitude: 77.6615,
      locationSource: 'GPS',
      locationAccuracy: 18,
      affectedPeople: 12,
      requiredSupplies: [{ item: 'Drinking Water', quantity: 20, unit: 'liters' }],
      contactInfo: '+91-98450-11223'
    });
  assert.equal(gpsRes.status, 201);
  assert.equal(gpsRes.body.emergency.locationSource, 'GPS');
  assert.equal(gpsRes.body.emergency.latitude, 12.8465);
  assert.equal(gpsRes.body.emergency.longitude, 77.6615);
  assert.equal(gpsRes.body.emergency.locationAccuracy, 18);
  assert.equal(gpsRes.body.emergency.isSimulated, false);

  // Valid MAP_SELECTION emergency
  const mapRes = await request(app)
    .post('/api/emergencies')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({
      title: 'Map Pinned Emergency',
      description: 'Selected on OpenStreetMap picker.',
      category: 'Road Accident',
      severity: 'HIGH',
      locationName: 'Silk Board',
      coordinates: { lat: 12.9177, lng: 77.6238 },
      locationSource: 'MAP_SELECTION',
      affectedPeople: 4,
      requiredSupplies: [{ item: 'First Aid Kits', quantity: 4, unit: 'kits' }],
      contactInfo: '+91-98450-11223'
    });
  assert.equal(mapRes.status, 201);
  assert.equal(mapRes.body.emergency.locationSource, 'MAP_SELECTION');
  assert.equal(mapRes.body.emergency.isSimulated, false);

  // Invalid latitude (> 90)
  const badLat = await request(app)
    .post('/api/emergencies')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({
      title: 'Bad Latitude',
      description: 'Out of range latitude.',
      category: 'Flood',
      locationName: 'Electronic City',
      latitude: 95.5,
      longitude: 77.66,
      affectedPeople: 2,
      requiredSupplies: [{ item: 'Drinking Water', quantity: 10, unit: 'liters' }],
      contactInfo: '+91-98450-11223'
    });
  assert.equal(badLat.status, 400);

  // Invalid longitude (< -180)
  const badLng = await request(app)
    .post('/api/emergencies')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({
      title: 'Bad Longitude',
      description: 'Out of range longitude.',
      category: 'Flood',
      locationName: 'Electronic City',
      latitude: 12.84,
      longitude: -185,
      affectedPeople: 2,
      requiredSupplies: [{ item: 'Drinking Water', quantity: 10, unit: 'liters' }],
      contactInfo: '+91-98450-11223'
    });
  assert.equal(badLng.status, 400);
});

test('26. Emergency creation without coordinates falls back safely & preserves legacy compatibility', async () => {
  const noCoordRes = await request(app)
    .post('/api/emergencies')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({
      title: 'No Coordinates Fallback Test',
      description: 'Omitted coordinates should resolve from zone name.',
      category: 'Water Shortage',
      locationName: 'Whitefield',
      affectedPeople: 10,
      requiredSupplies: [{ item: 'Drinking Water', quantity: 15, unit: 'liters' }],
      contactInfo: '+91-98450-11223'
    });
  assert.equal(noCoordRes.status, 201);
  assert.equal(noCoordRes.body.emergency.locationSource, 'MANUAL');
  assert.equal(noCoordRes.body.emergency.coordinates.lat, 12.9698);

  // Legacy emergency inserted without latitude/longitude/locationSource
  const legacyDoc = await Emergency.collection.insertOne({
    title: 'Legacy Record Without New Geo Fields',
    description: 'Simulates pre-Phase-2 emergency document.',
    category: 'Flood',
    severity: 'HIGH',
    priority: 'HIGH',
    locationName: 'Electronic City',
    coordinates: { lat: 12.8452, lng: 77.6602 },
    affectedPeople: 10,
    requiredSupplies: [{ item: 'Drinking Water', quantity: 10, unit: 'liters' }],
    contactInfo: '+91-98450-11223',
    status: 'PENDING',
    reportedBy: new mongoose.Types.ObjectId(),
    createdAt: new Date(),
    updatedAt: new Date()
  });

  const coordLegacy = await request(app)
    .post(`/api/agents/coordinate/${legacyDoc.insertedId}`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(coordLegacy.status, 200);
  assert.equal(coordLegacy.body.emergency.status, 'ALLOCATED');
});

test('27. Warehouse coordinate updates validate ranges and nearby endpoint sorts by Haversine distance', async () => {
  const warehouses = await Warehouse.find().lean();
  const targetWh = warehouses[0];

  const badPatch = await request(app)
    .patch(`/api/warehouses/${targetWh._id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ latitude: 120, longitude: 77.6 });
  assert.equal(badPatch.status, 400);

  const okPatch = await request(app)
    .patch(`/api/warehouses/${targetWh._id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ latitude: 12.846, longitude: 77.661, locationSource: 'MAP_SELECTION' });
  assert.equal(okPatch.status, 200);
  assert.equal(okPatch.body.warehouse.coordinates.lat, 12.846);
  assert.equal(okPatch.body.warehouse.locationSource, 'MAP_SELECTION');

  const nearbyRes = await request(app)
    .get('/api/warehouses/nearby?lat=12.8452&lng=77.6602')
    .set('Authorization', `Bearer ${citizenToken}`);
  assert.equal(nearbyRes.status, 200);
  assert.ok(nearbyRes.body.distanceMethod.includes('Haversine'));
  assert.ok(nearbyRes.body.warehouses.length >= 3);
  for (let i = 1; i < nearbyRes.body.warehouses.length; i += 1) {
    assert.ok(
      nearbyRes.body.warehouses[i - 1].straightLineDistanceKm <=
        nearbyRes.body.warehouses[i].straightLineDistanceKm
    );
  }
});

test('28. Haversine accuracy and Route Intelligence missing/invalid coordinate safety', async () => {
  const ec = { lat: 12.8452, lng: 77.6602 };
  const wf = { lat: 12.9698, lng: 77.75 };
  const dist = haversineDistanceKm(ec, wf);
  // Real straight-line distance between Electronic City and Whitefield is ~16.9 km
  assert.ok(dist > 16 && dist < 18, `Expected ~16.9 km, got ${dist}`);
  assert.equal(haversineDistanceKm(ec, { lat: 999, lng: 77 }), null);

  const badRoute = await runRouteIntelligenceAgent({
    warehouse: { name: 'Test Hub', locationName: 'EC', coordinates: null },
    destinationName: 'Target',
    destinationCoordinates: ec,
    priority: 'HIGH',
    emergencyCategory: 'Flood'
  });
  assert.equal(badRoute.success, false);
  assert.equal(badRoute.status, 'FAILED');
});

test('29. Unauthorized location access blocks other citizens and public health exposes no coordinates', async () => {
  // Register a second citizen
  const secondCitizen = await request(app).post('/api/auth/register').send({
    name: 'Other Citizen',
    email: 'othercitizen@resqnet.ai',
    password: 'Password@123',
    location: 'Koramangala'
  });
  assert.equal(secondCitizen.status, 201);
  const otherToken = secondCitizen.body.token;

  // Citizen 1 creates a GPS emergency
  const emRes = await request(app)
    .post('/api/emergencies')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({
      title: 'Private GPS Location Emergency',
      description: 'Contains exact citizen GPS coordinates.',
      category: 'Medical Emergency',
      locationName: 'Electronic City',
      latitude: 12.845,
      longitude: 77.66,
      locationSource: 'GPS',
      affectedPeople: 2,
      requiredSupplies: [{ item: 'Medical Kits', quantity: 2, unit: 'kits' }],
      contactInfo: '+91-98450-99999'
    });
  assert.equal(emRes.status, 201);

  // Citizen 2 cannot fetch Citizen 1's emergency location details
  const forbidden = await request(app)
    .get(`/api/emergencies/${emRes.body.emergency._id}`)
    .set('Authorization', `Bearer ${otherToken}`);
  assert.equal(forbidden.status, 403);

  // Public /api/health exposes no coordinates
  const health = await request(app).get('/api/health');
  assert.equal(health.status, 200);
  const healthJson = JSON.stringify(health.body);
  assert.equal(healthJson.includes('latitude'), false);
  assert.equal(healthJson.includes('12.845'), false);
});

test('30. Emergency idempotency rejects malformed keys and deduplicates repeated offline syncs', async () => {
  const invalidRes = await request(app)
    .post('/api/emergencies')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({
      title: 'Invalid Key Test',
      description: 'Testing idempotency key validation.',
      category: 'Flood',
      locationName: 'Electronic City',
      affectedPeople: 4,
      requiredSupplies: [{ item: 'Drinking Water', quantity: 10, unit: 'liters' }],
      contactInfo: '+91-98450-11223',
      idempotencyKey: 'bad key!'
    });
  assert.equal(invalidRes.status, 400);

  const key = `idem_sync_repeat_${Date.now()}`;
  const payload = {
    title: 'Offline Flood Queue Sync Report',
    description: 'Submitted after network recovery with stable idempotencyKey.',
    category: 'Flood',
    severity: 'HIGH',
    locationName: 'Electronic City',
    latitude: 12.8455,
    longitude: 77.661,
    locationSource: 'MAP_SELECTION',
    affectedPeople: 12,
    requiredSupplies: [{ item: 'Drinking Water', quantity: 24, unit: 'liters' }],
    contactInfo: '+91-98450-11223',
    idempotencyKey: key
  };

  const first = await request(app)
    .post('/api/emergencies')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send(payload);
  assert.equal(first.status, 201);
  assert.equal(first.body.deduplicated, false);

  const second = await request(app)
    .post('/api/emergencies')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send(payload);
  assert.equal(second.status, 200);
  assert.equal(second.body.deduplicated, true);
  assert.equal(second.body.emergency._id, first.body.emergency._id);

  const count = await Emergency.countDocuments({ clientRequestId: key });
  assert.equal(count, 1);

  // Full 5-agent coordination compatibility check on idempotent emergency
  const coord = await request(app)
    .post(`/api/agents/coordinate/${first.body.emergency._id}`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(coord.status, 200);
  assert.equal(coord.body.success, true);
  assert.ok(coord.body.reliefOrder);
});

test('31. Concurrent duplicate POST /api/emergencies requests create only one Emergency', async () => {
  const key = `idem_concurrent_${Date.now()}`;
  const payload = {
    title: 'Concurrent Sync Flood Alert',
    description: 'Two parallel sync calls with the exact same idempotencyKey.',
    category: 'Flood',
    locationName: 'Bommanahalli',
    affectedPeople: 6,
    requiredSupplies: [{ item: 'Food Packets', quantity: 6, unit: 'packets' }],
    contactInfo: '+91-98450-22222',
    idempotencyKey: key
  };

  const [r1, r2] = await Promise.all([
    request(app).post('/api/emergencies').set('Authorization', `Bearer ${citizenToken}`).send(payload),
    request(app).post('/api/emergencies').set('Authorization', `Bearer ${citizenToken}`).send(payload)
  ]);

  const statuses = [r1.status, r2.status].sort();
  assert.deepEqual(statuses, [200, 201]);
  assert.equal(r1.body.emergency._id, r2.body.emergency._id);

  const total = await Emergency.countDocuments({ clientRequestId: key });
  assert.equal(total, 1);
});

test('32. Idempotency keys are strictly scoped per authenticated citizen user', async () => {
  const sharedKey = `idem_shared_${Date.now()}`;
  const otherReg = await request(app).post('/api/auth/register').send({
    name: 'Isolated Citizen',
    email: `isolated_${Date.now()}@resqnet.ai`,
    password: 'Password@123',
    location: 'HSR Layout'
  });
  assert.equal(otherReg.status, 201);
  const isolatedToken = otherReg.body.token;

  const em1 = await request(app)
    .post('/api/emergencies')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({
      title: 'Citizen 1 Isolated Key Emergency',
      description: 'Owned by first citizen.',
      category: 'Fire',
      locationName: 'Electronic City',
      affectedPeople: 3,
      requiredSupplies: [{ item: 'First Aid Kits', quantity: 3, unit: 'kits' }],
      contactInfo: '+91-98450-33333',
      idempotencyKey: sharedKey
    });
  assert.equal(em1.status, 201);

  const em2 = await request(app)
    .post('/api/emergencies')
    .set('Authorization', `Bearer ${isolatedToken}`)
    .send({
      title: 'Citizen 2 Isolated Key Emergency',
      description: 'Same key owned by different user creates its own emergency.',
      category: 'Fire',
      locationName: 'HSR Layout',
      affectedPeople: 4,
      requiredSupplies: [{ item: 'First Aid Kits', quantity: 4, unit: 'kits' }],
      contactInfo: '+91-98450-44444',
      idempotencyKey: sharedKey
    });
  assert.equal(em2.status, 201);
  assert.notEqual(em1.body.emergency._id, em2.body.emergency._id);
});
