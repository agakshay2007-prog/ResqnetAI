import Emergency from '../models/Emergency.js';
import Notification from '../models/Notification.js';
import ReliefOrder from '../models/ReliefOrder.js';
import AgentExecution from '../models/AgentExecution.js';
import { ROLES, SUPPLY_UNITS } from '../config/constants.js';
import { resolveEmergencyLocation } from '../utils/geo.js';
import { emitToRooms } from '../utils/realtime.js';
import { runEmergencyDetectionAgent } from '../agents/emergencyDetectionAgent.js';

export async function createEmergency(req, res, next) {
  try {
    const {
      title,
      description,
      category,
      severity,
      locationName,
      coordinates,
      latitude,
      longitude,
      locationSource,
      locationAccuracy,
      affectedPeople,
      requiredSupplies,
      contactInfo
    } = req.body;

    const locationData = resolveEmergencyLocation({
      locationName,
      coordinates,
      latitude,
      longitude,
      locationSource,
      locationAccuracy
    });

    const normalizedSupplies = requiredSupplies.map((s) => ({
      item: s.item,
      quantity: Number(s.quantity),
      unit: s.unit || SUPPLY_UNITS[s.item] || 'units'
    }));

    const emergency = await Emergency.create({
      title,
      description,
      category,
      severity: severity || 'MEDIUM',
      priority: severity || 'MEDIUM',
      locationName,
      ...locationData,
      affectedPeople: Number(affectedPeople) || 1,
      requiredSupplies: normalizedSupplies,
      contactInfo,
      reportedBy: req.user._id,
      status: 'PENDING',
      isSimulated: locationData.locationSource === 'SEEDED'
    });

    // Run lightweight triage detection on submission so initial priority reflects risk
    const detection = await runEmergencyDetectionAgent(emergency);
    emergency.priority = detection.output.priority;
    emergency.severity = detection.output.severity;
    emergency.aiAnalysis = {
      detectedCategory: detection.output.emergencyType,
      computedSeverity: detection.output.severity,
      computedPriority: detection.output.priority,
      recommendedAction: detection.output.recommendedAction,
      rationale: detection.output.rationale,
      analysisSource: detection.output.analysisSource,
      lastRunAt: new Date()
    };
    await emergency.save();

    await Notification.create({
      targetRole: 'ADMIN',
      emergency: emergency._id,
      title: `New ${emergency.priority} Emergency: ${emergency.locationName}`,
      message: `${emergency.category} reported by ${req.user.name} (${emergency.affectedPeople} affected). Ready for AI coordination.`,
      type: emergency.priority === 'CRITICAL' ? 'CRITICAL' : 'WARNING'
    });

    const populated = await Emergency.findById(emergency._id).populate('reportedBy', 'name email phone');
    emitToRooms(
      req.io,
      { roles: ['ADMIN', 'WAREHOUSE_MANAGER'], userIds: [req.user._id] },
      'emergency:created',
      populated
    );

    res.status(201).json({ emergency: populated });
  } catch (err) {
    next(err);
  }
}

export async function getEmergencies(req, res, next) {
  try {
    const filter = {};
    if (req.user.role === ROLES.CITIZEN) {
      filter.reportedBy = req.user._id;
    }
    if (typeof req.query.status === 'string' && req.query.status) filter.status = req.query.status;
    if (typeof req.query.priority === 'string' && req.query.priority) filter.priority = req.query.priority;
    if (typeof req.query.category === 'string' && req.query.category) filter.category = req.query.category;

    const emergencies = await Emergency.find(filter)
      .populate('reportedBy', 'name email phone location')
      .sort({ createdAt: -1 });

    res.json({ emergencies });
  } catch (err) {
    next(err);
  }
}

export async function getEmergencyById(req, res, next) {
  try {
    const emergency = await Emergency.findById(req.params.id).populate(
      'reportedBy',
      'name email phone location'
    );
    if (!emergency) {
      return res.status(404).json({ message: 'Emergency not found.' });
    }

    if (
      req.user.role === ROLES.CITIZEN &&
      String(emergency.reportedBy._id) !== String(req.user._id)
    ) {
      return res.status(403).json({ message: 'Access denied to another citizen’s emergency record.' });
    }

    const reliefOrder = await ReliefOrder.findOne({ emergency: emergency._id })
      .populate('warehouse', 'name code locationName coordinates')
      .populate('vehicle', 'vehicleId name type capacityUnits assignmentStatus');
    const agentLogs = await AgentExecution.find({ emergency: emergency._id }).sort({
      createdAt: -1,
      stepOrder: 1
    });

    res.json({ emergency, reliefOrder, agentLogs });
  } catch (err) {
    next(err);
  }
}

export async function updateEmergencyStatus(req, res, next) {
  try {
    const { status, note } = req.body;
    const emergency = await Emergency.findById(req.params.id);
    if (!emergency) {
      return res.status(404).json({ message: 'Emergency not found.' });
    }

    emergency.status = status;
    await emergency.save();

    await Notification.create({
      recipient: emergency.reportedBy,
      targetRole: 'CITIZEN',
      emergency: emergency._id,
      title: `Emergency Status Updated: ${status}`,
      message: note || `Your emergency "${emergency.title}" status is now ${status}.`,
      type: status === 'REJECTED' ? 'WARNING' : 'INFO'
    });

    emitToRooms(
      req.io,
      { roles: ['ADMIN'], userIds: [emergency.reportedBy] },
      'emergency:updated',
      emergency
    );
    res.json({ emergency });
  } catch (err) {
    next(err);
  }
}
