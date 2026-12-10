import AgentExecution from '../models/AgentExecution.js';
import { runCoordinationWorkflow } from '../agents/coordinationAgent.js';
import { emitToRooms } from '../utils/realtime.js';
import {
  getSimulatedRoadConditions,
  updateSimulatedRoadCondition
} from '../agents/routeIntelligenceAgent.js';

const AGENT_NAMES = [
  'Emergency Detection Agent',
  'Supply Management Agent',
  'Route Intelligence Agent',
  'Dispatch Agent',
  'Coordination Agent'
];

export async function coordinateEmergency(req, res, next) {
  try {
    const result = await runCoordinationWorkflow({
      emergencyId: req.params.emergencyId,
      triggeredByUser: req.user,
      io: req.io
    });

    if (!result.success) {
      return res.status(422).json({
        success: false,
        message: `AI Coordination halted at ${result.failedStage}: ${result.reason}`,
        ...result
      });
    }

    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function getAgentLogs(req, res, next) {
  try {
    const filter = {};
    if (req.query.emergencyId) filter.emergency = req.query.emergencyId;
    if (req.query.agentName) filter.agentName = req.query.agentName;
    if (req.query.status) filter.status = req.query.status;

    const limit = Math.min(Number(req.query.limit) || 100, 300);
    const logs = await AgentExecution.find(filter)
      .populate('emergency', 'title locationName category priority status')
      .populate('reliefOrder', 'orderNumber status')
      .sort({ createdAt: -1, stepOrder: 1 })
      .limit(limit);

    res.json({ logs });
  } catch (err) {
    next(err);
  }
}

export async function getAgentStatus(req, res, next) {
  try {
    const statuses = await Promise.all(
      AGENT_NAMES.map(async (agentName, index) => {
        const latest = await AgentExecution.findOne({ agentName })
          .populate('emergency', 'title locationName')
          .sort({ createdAt: -1 })
          .lean();

        const [totalRuns, successRuns, failedRuns] = await Promise.all([
          AgentExecution.countDocuments({ agentName }),
          AgentExecution.countDocuments({ agentName, status: { $in: ['SUCCESS', 'WARNING'] } }),
          AgentExecution.countDocuments({ agentName, status: 'FAILED' })
        ]);

        return {
          agentName,
          stepOrder: index + 1,
          operationalState: 'READY',
          totalRuns,
          successRuns,
          failedRuns,
          latestExecution: latest || null
        };
      })
    );

    res.json({
      agents: statuses,
      roadConditions: getSimulatedRoadConditions()
    });
  } catch (err) {
    next(err);
  }
}

export async function getRoadConditions(req, res) {
  res.json(getSimulatedRoadConditions());
}

export async function setRoadCondition(req, res, next) {
  try {
    const { corridor, condition } = req.body;
    const updated = updateSimulatedRoadCondition(corridor, condition);
    emitToRooms(req.io, { roles: ['ADMIN'] }, 'roads:updated', updated);
    res.json(updated);
  } catch (err) {
    err.statusCode = 400;
    next(err);
  }
}
