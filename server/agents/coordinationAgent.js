import crypto from 'crypto';
import Emergency from '../models/Emergency.js';
import Inventory from '../models/Inventory.js';
import InventoryTransaction from '../models/InventoryTransaction.js';
import Vehicle from '../models/Vehicle.js';
import ReliefOrder from '../models/ReliefOrder.js';
import AgentExecution from '../models/AgentExecution.js';
import Notification from '../models/Notification.js';
import { emitToRooms } from '../utils/realtime.js';
import { runEmergencyDetectionAgent } from './emergencyDetectionAgent.js';
import { runSupplyManagementAgent } from './supplyManagementAgent.js';
import { runRouteIntelligenceAgent } from './routeIntelligenceAgent.js';
import { runDispatchAgent } from './dispatchAgent.js';

async function recordAgentLog({ workflowRunId, emergencyId, reliefOrderId = null, agentName, stepOrder, result }) {
  return AgentExecution.create({
    workflowRunId,
    emergency: emergencyId,
    reliefOrder: reliefOrderId,
    agentName,
    stepOrder,
    executionTimeMs: result.executionTimeMs,
    inputSummary: result.inputSummary,
    decision: result.decision,
    output: result.output || {},
    status: result.status,
    errorMessage: result.errorMessage || null
  });
}

function emitAuthorizedWorkflowUpdate(io, event, { emergency, warehouseId = null, payload }) {
  emitToRooms(
    io,
    {
      roles: ['ADMIN'],
      userIds: emergency?.reportedBy ? [emergency.reportedBy] : [],
      warehouseIds: warehouseId ? [warehouseId] : []
    },
    event,
    payload
  );
}

const DEFAULT_LOCK_TIMEOUT_MS = 60_000;

export async function recoverStaleAnalyzingEmergencies(lockTimeoutMs = 0) {
  const query = { status: 'ANALYZING' };
  if (lockTimeoutMs > 0) {
    query.analyzingStartedAt = { $lte: new Date(Date.now() - lockTimeoutMs) };
  }

  const stuck = await Emergency.find(query).lean();
  let recoveredCount = 0;

  for (const em of stuck) {
    const existingOrder = await ReliefOrder.findOne({ emergency: em._id }).lean();
    if (existingOrder) {
      await Emergency.findByIdAndUpdate(em._id, {
        $set: { status: existingOrder.status, analyzingStartedAt: null }
      });
    } else {
      await Emergency.findByIdAndUpdate(em._id, {
        $set: {
          status: 'FAILED',
          analyzingStartedAt: null,
          'aiAnalysis.lastRunAt': new Date(),
          'aiAnalysis.failureReason': 'Coordination interrupted by server restart or timeout. Safe to retry.'
        }
      });
    }
    recoveredCount += 1;
  }
  return recoveredCount;
}

export async function runCoordinationWorkflow({ emergencyId, triggeredByUser, io }) {
  const workflowStartedAt = Date.now();
  const workflowRunId = `WF-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const lockTimeoutMs = Number(process.env.ANALYSIS_LOCK_TIMEOUT_MS) || DEFAULT_LOCK_TIMEOUT_MS;
  const staleCutoff = new Date(Date.now() - lockTimeoutMs);

  const emergency = await Emergency.findOneAndUpdate(
    {
      _id: emergencyId,
      $or: [
        { status: { $in: ['PENDING', 'APPROVED', 'FAILED'] } },
        { status: 'ANALYZING', analyzingStartedAt: { $lte: staleCutoff } },
        { status: 'ANALYZING', analyzingStartedAt: null }
      ]
    },
    { $set: { status: 'ANALYZING', analyzingStartedAt: new Date() } },
    { new: true }
  );

  if (!emergency) {
    const existing = await Emergency.findById(emergencyId).lean();
    if (!existing) {
      const err = new Error('Emergency request not found.');
      err.statusCode = 404;
      throw err;
    }
    const existingOrder = await ReliefOrder.findOne({ emergency: existing._id })
      .populate('warehouse vehicle');
    const err = new Error(
      existingOrder
        ? `Emergency already has an active relief order (${existingOrder.orderNumber}).`
        : `Emergency is currently in "${existing.status}" state and cannot be re-coordinated.`
    );
    err.statusCode = 409;
    throw err;
  }

  // Crash-idempotency guard: if a prior run crashed after creating ReliefOrder but before updating Emergency
  const priorOrder = await ReliefOrder.findOne({ emergency: emergency._id }).populate('warehouse vehicle');
  if (priorOrder) {
    await Emergency.findByIdAndUpdate(emergency._id, {
      $set: { status: priorOrder.status, analyzingStartedAt: null }
    });
    const err = new Error(`Emergency already has an active relief order (${priorOrder.orderNumber}).`);
    err.statusCode = 409;
    throw err;
  }

  const logs = [];
  let claimedVehicleId = null;
  const deductedInventory = [];

  try {
    // STEP 1: Emergency Detection Agent
    const detectionRes = await runEmergencyDetectionAgent(emergency);
    logs.push(
      await recordAgentLog({
        workflowRunId,
        emergencyId: emergency._id,
        agentName: 'Emergency Detection Agent',
        stepOrder: 1,
        result: detectionRes
      })
    );

    emergency.severity = detectionRes.output.severity;
    emergency.priority = detectionRes.output.priority;
    emergency.aiAnalysis = {
      detectedCategory: detectionRes.output.emergencyType,
      computedSeverity: detectionRes.output.severity,
      computedPriority: detectionRes.output.priority,
      recommendedAction: detectionRes.output.recommendedAction,
      rationale: detectionRes.output.rationale,
      analysisSource: detectionRes.output.analysisSource,
      lastRunAt: new Date(),
      failureReason: null
    };
    emergency.status = 'APPROVED';
    await emergency.save();

    // STEP 2: Supply Management Agent
    const supplyRes = await runSupplyManagementAgent({
      requiredSupplies: emergency.requiredSupplies,
      destinationCoordinates: emergency.coordinates,
      destinationName: emergency.locationName
    });
    logs.push(
      await recordAgentLog({
        workflowRunId,
        emergencyId: emergency._id,
        agentName: 'Supply Management Agent',
        stepOrder: 2,
        result: supplyRes
      })
    );

    if (!supplyRes.success) {
      return await handleWorkflowFailure({
        workflowRunId,
        workflowStartedAt,
        emergency,
        logs,
        failedStage: 'Supply Management Agent',
        reason: supplyRes.errorMessage,
        triggeredByUser,
        io
      });
    }

    const selectedWarehouse = supplyRes.output.selectedWarehouse;

    // STEP 3: Route Intelligence Agent
    const routeRes = await runRouteIntelligenceAgent({
      warehouse: selectedWarehouse,
      destinationName: emergency.locationName,
      destinationCoordinates: emergency.coordinates,
      priority: emergency.priority,
      emergencyCategory: emergency.category
    });
    logs.push(
      await recordAgentLog({
        workflowRunId,
        emergencyId: emergency._id,
        agentName: 'Route Intelligence Agent',
        stepOrder: 3,
        result: routeRes
      })
    );

    if (!routeRes.success) {
      return await handleWorkflowFailure({
        workflowRunId,
        workflowStartedAt,
        emergency,
        logs,
        failedStage: 'Route Intelligence Agent',
        reason: routeRes.errorMessage,
        triggeredByUser,
        io
      });
    }

    // STEP 4: Dispatch Agent
    const dispatchRes = await runDispatchAgent({
      emergencyId: emergency._id,
      warehouse: selectedWarehouse,
      allocatedSupplies: emergency.requiredSupplies,
      priority: emergency.priority
    });
    logs.push(
      await recordAgentLog({
        workflowRunId,
        emergencyId: emergency._id,
        agentName: 'Dispatch Agent',
        stepOrder: 4,
        result: dispatchRes
      })
    );

    if (!dispatchRes.success) {
      return await handleWorkflowFailure({
        workflowRunId,
        workflowStartedAt,
        emergency,
        logs,
        failedStage: 'Dispatch Agent',
        reason: dispatchRes.errorMessage,
        triggeredByUser,
        io
      });
    }

    claimedVehicleId = dispatchRes.output.assignedVehicle._id;

    // Atomically deduct reserved inventory quantities (prevent going negative)
    for (const resv of supplyRes.output.reservations) {
      const updatedInv = await Inventory.findOneAndUpdate(
        { _id: resv.inventoryId, quantity: { $gte: resv.quantity } },
        { $inc: { quantity: -resv.quantity }, $set: { lastUpdatedBy: triggeredByUser?._id || null } },
        { new: true }
      );
      if (!updatedInv) {
        throw new Error(`Concurrent inventory change prevented deduction for ${resv.item}`);
      }
      deductedInventory.push({
        inventoryId: resv.inventoryId,
        warehouseId: selectedWarehouse._id,
        itemName: resv.item,
        unit: resv.unit || 'units',
        quantity: resv.quantity,
        quantityBefore: updatedInv.quantity + resv.quantity,
        quantityAfter: updatedInv.quantity
      });
    }

    const selectedRoute = routeRes.output.selectedRoute;
    const estimatedDeliveryTime = new Date(Date.now() + selectedRoute.estimatedMinutes * 60 * 1000);
    const orderNumber = `ORD-${Date.now().toString().slice(-6)}-${crypto.randomBytes(1).toString('hex').toUpperCase()}`;

    const reliefOrder = await ReliefOrder.create({
      orderNumber,
      emergency: emergency._id,
      warehouse: selectedWarehouse._id,
      vehicle: claimedVehicleId,
      destinationName: emergency.locationName,
      destinationCoordinates: emergency.coordinates,
      routeSummary: selectedRoute,
      allocatedSupplies: emergency.requiredSupplies.map((s) => ({
        item: s.item,
        quantity: s.quantity,
        unit: s.unit || 'units'
      })),
      estimatedDeliveryTime,
      estimatedMinutes: selectedRoute.estimatedMinutes,
      status: 'ALLOCATED',
      timeline: [
        {
          status: 'PENDING',
          timestamp: emergency.createdAt,
          note: 'Emergency reported by citizen'
        },
        {
          status: 'APPROVED',
          timestamp: new Date(),
          note: `AI Detection prioritized as ${emergency.priority}`,
          updatedBy: triggeredByUser?._id || null
        },
        {
          status: 'ALLOCATED',
          timestamp: new Date(),
          note: `Allocated from ${selectedWarehouse.name} via ${dispatchRes.output.assignedVehicle.vehicleId}`,
          updatedBy: triggeredByUser?._id || null
        }
      ]
    });

    emergency.status = 'ALLOCATED';
    emergency.analyzingStartedAt = null;
    await emergency.save();

    // STEP 5: Coordination Agent Summary
    const coordDuration = Math.max(1, Date.now() - workflowStartedAt);
    const coordResult = {
      status: 'SUCCESS',
      executionTimeMs: coordDuration,
      inputSummary: `Orchestrated 4 agents for "${emergency.title}" (${emergency.locationName})`,
      decision: `Relief order ${reliefOrder.orderNumber} allocated via ${selectedWarehouse.name} & ${dispatchRes.output.assignedVehicle.vehicleId}`,
      output: {
        workflowRunId,
        workflowStatus: 'ALLOCATED',
        reliefOrderId: reliefOrder._id,
        orderNumber: reliefOrder.orderNumber,
        warehouse: selectedWarehouse.name,
        vehicle: dispatchRes.output.assignedVehicle.vehicleId,
        route: selectedRoute.routeName,
        estimatedMinutes: selectedRoute.estimatedMinutes
      }
    };

    const coordLog = await recordAgentLog({
      workflowRunId,
      emergencyId: emergency._id,
      reliefOrderId: reliefOrder._id,
      agentName: 'Coordination Agent',
      stepOrder: 5,
      result: coordResult
    });
    logs.push(coordLog);

    // Link reliefOrder to earlier logs
    await AgentExecution.updateMany(
      { workflowRunId },
      { $set: { reliefOrder: reliefOrder._id } }
    );

    // Notifications for Citizen, Admin, Warehouse Manager
    await Notification.insertMany([
      {
        recipient: emergency.reportedBy,
        targetRole: 'CITIZEN',
        emergency: emergency._id,
        title: 'Relief Dispatched & Allocated',
        message: `Your emergency "${emergency.title}" has been prioritized (${emergency.priority}). Order ${reliefOrder.orderNumber} from ${selectedWarehouse.name} is allocated (ETA ~${selectedRoute.estimatedMinutes} min, simulated).`,
        type: 'SUCCESS'
      },
      {
        targetRole: 'WAREHOUSE_MANAGER',
        emergency: emergency._id,
        title: `New Relief Order ${reliefOrder.orderNumber}`,
        message: `Prepare supplies at ${selectedWarehouse.name} for ${emergency.locationName}. Vehicle ${dispatchRes.output.assignedVehicle.vehicleId} assigned.`,
        type: 'WARNING'
      },
      {
        targetRole: 'ADMIN',
        emergency: emergency._id,
        title: `AI Swarm Completed: ${reliefOrder.orderNumber}`,
        message: `5-agent workflow allocated ${selectedWarehouse.name} + ${dispatchRes.output.assignedVehicle.vehicleId} for ${emergency.locationName}.`,
        type: 'INFO'
      }
    ]);

    // Record inventory allocation transaction audit trail
    if (deductedInventory.length > 0) {
      await InventoryTransaction.insertMany(
        deductedInventory.map((d) => ({
          warehouse: d.warehouseId,
          inventory: d.inventoryId,
          itemName: d.itemName,
          type: 'ALLOCATION',
          quantityBefore: d.quantityBefore,
          delta: -d.quantity,
          quantityAfter: d.quantityAfter,
          unit: d.unit,
          emergency: emergency._id,
          reliefOrder: reliefOrder._id,
          performedBy: triggeredByUser?._id || null,
          note: `Allocated to ${reliefOrder.orderNumber} (${emergency.locationName})`
        }))
      );
    }

    const populatedOrder = await ReliefOrder.findById(reliefOrder._id)
      .populate('warehouse', 'name code locationName coordinates')
      .populate('vehicle', 'vehicleId name type capacityUnits assignmentStatus')
      .populate('emergency', 'title category priority severity locationName status');

    emitAuthorizedWorkflowUpdate(io, 'workflow:completed', {
      emergency,
      warehouseId: selectedWarehouse._id,
      payload: {
        workflowRunId,
        emergency,
        reliefOrder: populatedOrder,
        logs
      }
    });
    emitToRooms(
      io,
      { roles: ['ADMIN'], warehouseIds: [selectedWarehouse._id] },
      'inventory:updated',
      { warehouseId: selectedWarehouse._id }
    );
    emitToRooms(io, { roles: ['ADMIN', 'WAREHOUSE_MANAGER'] }, 'vehicle:updated', {
      vehicleId: claimedVehicleId
    });

    return {
      success: true,
      workflowRunId,
      emergency,
      reliefOrder: populatedOrder,
      logs
    };
  } catch (err) {
    // Rollback any inventory or vehicle mutations if an unexpected error occurs mid-commit
    for (const inv of deductedInventory) {
      const restored = await Inventory.findByIdAndUpdate(
        inv.inventoryId,
        { $inc: { quantity: inv.quantity } },
        { new: true }
      );
      if (restored) {
        await InventoryTransaction.create({
          warehouse: inv.warehouseId,
          inventory: inv.inventoryId,
          itemName: inv.itemName,
          type: 'ROLLBACK',
          quantityBefore: restored.quantity - inv.quantity,
          delta: inv.quantity,
          quantityAfter: restored.quantity,
          unit: inv.unit,
          emergency: emergency._id,
          performedBy: triggeredByUser?._id || null,
          note: `Compensating rollback after workflow failure: ${err.message}`
        });
      }
    }
    if (claimedVehicleId) {
      await Vehicle.findByIdAndUpdate(claimedVehicleId, {
        $set: { isAvailable: true, assignmentStatus: 'AVAILABLE', assignedEmergency: null }
      });
    }

    return await handleWorkflowFailure({
      workflowRunId,
      workflowStartedAt,
      emergency,
      logs,
      failedStage: 'Coordination Agent',
      reason: err.message,
      triggeredByUser,
      io
    });
  }
}

async function handleWorkflowFailure({
  workflowRunId,
  workflowStartedAt,
  emergency,
  logs,
  failedStage,
  reason,
  triggeredByUser,
  io
}) {
  emergency.status = 'FAILED';
  emergency.analyzingStartedAt = null;
  emergency.aiAnalysis = {
    ...(emergency.aiAnalysis || {}),
    lastRunAt: new Date(),
    failureReason: `${failedStage}: ${reason}`
  };
  await emergency.save();

  const coordFailLog = await recordAgentLog({
    workflowRunId,
    emergencyId: emergency._id,
    agentName: 'Coordination Agent',
    stepOrder: 5,
    result: {
      status: 'FAILED',
      executionTimeMs: Math.max(1, Date.now() - workflowStartedAt),
      inputSummary: `Orchestrating relief workflow for "${emergency.title}"`,
      decision: `Workflow halted at ${failedStage}`,
      errorMessage: reason,
      output: {
        workflowRunId,
        workflowStatus: 'FAILED',
        failedStage,
        reason
      }
    }
  });
  logs.push(coordFailLog);

  await Notification.create({
    targetRole: 'ADMIN',
    emergency: emergency._id,
    title: `AI Swarm Alert: Allocation Failed (${emergency.locationName})`,
    message: `${failedStage} blocked relief allocation for "${emergency.title}": ${reason}`,
    type: 'CRITICAL'
  });

  emitAuthorizedWorkflowUpdate(io, 'workflow:failed', {
    emergency,
    payload: {
      workflowRunId,
      emergency,
      failedStage,
      reason,
      logs
    }
  });

  return {
    success: false,
    workflowRunId,
    failedStage,
    reason,
    emergency,
    reliefOrder: null,
    logs
  };
}
