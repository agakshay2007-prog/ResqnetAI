import Emergency from '../models/Emergency.js';
import Warehouse from '../models/Warehouse.js';
import Inventory from '../models/Inventory.js';
import Vehicle from '../models/Vehicle.js';
import ReliefOrder from '../models/ReliefOrder.js';
import AgentExecution from '../models/AgentExecution.js';
import Notification from '../models/Notification.js';

export async function getDashboardAnalytics(req, res, next) {
  try {
    const [
      totalEmergencies,
      activeEmergencies,
      criticalEmergencies,
      resolvedEmergencies,
      pendingRequests,
      activeDeliveries,
      deliveredCount,
      availableVehicles,
      totalVehicles,
      warehousesCount,
      operationalWarehouses,
      inventoryDocs,
      categoryBreakdown,
      severityBreakdown,
      agentPerformance,
      recentEvents
    ] = await Promise.all([
      Emergency.countDocuments(),
      Emergency.countDocuments({
        status: { $in: ['PENDING', 'ANALYZING', 'APPROVED', 'ALLOCATED', 'DISPATCHED', 'IN_TRANSIT'] }
      }),
      Emergency.countDocuments({ priority: 'CRITICAL' }),
      Emergency.countDocuments({ status: 'DELIVERED' }),
      Emergency.countDocuments({ status: { $in: ['PENDING', 'ANALYZING', 'APPROVED'] } }),
      ReliefOrder.countDocuments({ status: { $in: ['ALLOCATED', 'DISPATCHED', 'IN_TRANSIT'] } }),
      ReliefOrder.countDocuments({ status: 'DELIVERED' }),
      Vehicle.countDocuments({ isAvailable: true, assignmentStatus: 'AVAILABLE' }),
      Vehicle.countDocuments(),
      Warehouse.countDocuments(),
      Warehouse.countDocuments({ status: 'OPERATIONAL' }),
      Inventory.find().populate('warehouse', 'name code').lean(),
      Emergency.aggregate([{ $group: { _id: '$category', count: { $sum: 1 } } }]),
      Emergency.aggregate([{ $group: { _id: '$priority', count: { $sum: 1 } } }]),
      AgentExecution.aggregate([
        {
          $group: {
            _id: { agentName: '$agentName', status: '$status' },
            runs: { $sum: 1 },
            totalTimeMs: { $sum: '$executionTimeMs' }
          }
        }
      ]),
      Notification.find().sort({ createdAt: -1 }).limit(12).lean()
    ]);

    const totalAvailableSupplies = inventoryDocs.reduce((sum, i) => sum + i.quantity, 0);
    const lowStockAlerts = inventoryDocs.filter((i) => i.quantity <= i.minThreshold);

    const supplyByItem = Object.values(
      inventoryDocs.reduce((acc, i) => {
        if (!acc[i.itemName]) {
          acc[i.itemName] = { itemName: i.itemName, totalQuantity: 0, unit: i.unit };
        }
        acc[i.itemName].totalQuantity += i.quantity;
        return acc;
      }, {})
    );

    res.json({
      kpis: {
        totalEmergencies,
        activeEmergencies,
        criticalEmergencies,
        resolvedEmergencies,
        pendingRequests,
        activeDeliveries,
        deliveredCount,
        availableVehicles,
        totalVehicles,
        warehousesCount,
        operationalWarehouses,
        totalAvailableSupplies,
        lowStockCount: lowStockAlerts.length
      },
      lowStockAlerts,
      charts: {
        categoryBreakdown: categoryBreakdown.map((c) => ({ name: c._id, count: c.count })),
        severityBreakdown: severityBreakdown.map((s) => ({ name: s._id, count: s.count })),
        supplyByItem,
        agentPerformance: Object.values(
          agentPerformance.reduce((acc, row) => {
            const name = row._id?.agentName || 'Unknown Agent';
            if (!acc[name]) {
              acc[name] = { agentName: name, runs: 0, totalTimeMs: 0, failures: 0 };
            }
            acc[name].runs += row.runs || 0;
            acc[name].totalTimeMs += row.totalTimeMs || 0;
            if (row._id?.status === 'FAILED') {
              acc[name].failures += row.runs || 0;
            }
            return acc;
          }, {})
        ).map((a) => ({
          agentName: a.agentName,
          runs: a.runs,
          avgTimeMs: a.runs > 0 ? Math.round(a.totalTimeMs / a.runs) : 0,
          failures: a.failures
        }))
      },
      recentEvents
    });
  } catch (err) {
    next(err);
  }
}

export async function getNotifications(req, res, next) {
  try {
    const notifications = await Notification.find({
      $or: [
        { recipient: req.user._id },
        { recipient: null, targetRole: req.user.role },
        { recipient: null, targetRole: 'ALL' }
      ]
    })
      .populate('emergency', 'title locationName priority status')
      .sort({ createdAt: -1 })
      .limit(50);

    res.json({ notifications });
  } catch (err) {
    next(err);
  }
}

export async function markNotificationRead(req, res, next) {
  try {
    const notif = await Notification.findByIdAndUpdate(
      req.params.id,
      { $addToSet: { readBy: req.user._id } },
      { new: true }
    );
    if (!notif) {
      return res.status(404).json({ message: 'Notification not found.' });
    }
    res.json({ notification: notif });
  } catch (err) {
    next(err);
  }
}
