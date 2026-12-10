import ReliefOrder from '../models/ReliefOrder.js';
import Emergency from '../models/Emergency.js';
import Vehicle from '../models/Vehicle.js';
import Notification from '../models/Notification.js';
import { DELIVERY_STATUSES, ROLES } from '../config/constants.js';

export async function getDeliveries(req, res, next) {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;

    if (req.user.role === ROLES.WAREHOUSE_MANAGER && req.user.assignedWarehouse) {
      filter.warehouse = req.user.assignedWarehouse._id || req.user.assignedWarehouse;
    }

    let orders = await ReliefOrder.find(filter)
      .populate({
        path: 'emergency',
        select: 'title category priority severity locationName affectedPeople reportedBy status'
      })
      .populate('warehouse', 'name code locationName coordinates')
      .populate('vehicle', 'vehicleId name type capacityUnits assignmentStatus currentLocationName')
      .sort({ createdAt: -1 });

    if (req.user.role === ROLES.CITIZEN) {
      orders = orders.filter(
        (o) => o.emergency && String(o.emergency.reportedBy) === String(req.user._id)
      );
    }

    res.json({ deliveries: orders });
  } catch (err) {
    next(err);
  }
}

export async function getDeliveryById(req, res, next) {
  try {
    const order = await ReliefOrder.findById(req.params.id)
      .populate('emergency', 'title description category priority severity locationName affectedPeople reportedBy status')
      .populate('warehouse', 'name code locationName coordinates contactPhone')
      .populate('vehicle', 'vehicleId name type capacityUnits assignmentStatus driverName currentLocationName');

    if (!order) {
      return res.status(404).json({ message: 'Delivery order not found.' });
    }

    if (
      req.user.role === ROLES.CITIZEN &&
      String(order.emergency?.reportedBy) !== String(req.user._id)
    ) {
      return res.status(403).json({ message: 'Access denied to this relief delivery.' });
    }

    res.json({ delivery: order });
  } catch (err) {
    next(err);
  }
}

export async function updateDeliveryStatus(req, res, next) {
  try {
    const { status, note, stockConfirmedByWarehouse } = req.body;
    if (!DELIVERY_STATUSES.includes(status)) {
      return res.status(400).json({ message: `Invalid delivery status: ${status}` });
    }

    const order = await ReliefOrder.findById(req.params.id).populate('emergency');
    if (!order) {
      return res.status(404).json({ message: 'Delivery order not found.' });
    }

    if (req.user.role === ROLES.WAREHOUSE_MANAGER) {
      const assignedId = String(req.user.assignedWarehouse?._id || req.user.assignedWarehouse || '');
      if (!assignedId || assignedId !== String(order.warehouse)) {
        return res.status(403).json({
          message: 'Warehouse managers can only update deliveries assigned to their warehouse.'
        });
      }
    }

    if (order.status === 'DELIVERED') {
      return res.status(409).json({
        message: `Order ${order.orderNumber} is already DELIVERED and cannot be modified.`
      });
    }

    const statusOrder = {
      PENDING: 0,
      APPROVED: 1,
      ALLOCATED: 2,
      DISPATCHED: 3,
      IN_TRANSIT: 4,
      DELIVERED: 5
    };
    if (
      status !== 'FAILED' &&
      statusOrder[status] !== undefined &&
      statusOrder[order.status] !== undefined &&
      statusOrder[status] < statusOrder[order.status]
    ) {
      return res.status(400).json({
        message: `Invalid backward status transition from ${order.status} to ${status}.`
      });
    }

    order.status = status;
    if (typeof stockConfirmedByWarehouse === 'boolean') {
      order.stockConfirmedByWarehouse = stockConfirmedByWarehouse;
    }

    order.timeline.push({
      status,
      timestamp: new Date(),
      note: note || `Status updated to ${status} by ${req.user.name} (${req.user.role})`,
      updatedBy: req.user._id
    });
    await order.save();

    // Sync Emergency & Vehicle statuses
    if (order.emergency) {
      await Emergency.findByIdAndUpdate(order.emergency._id, { status });
    }

    let updatedVehicle = null;
    if (status === 'IN_TRANSIT') {
      updatedVehicle = await Vehicle.findByIdAndUpdate(
        order.vehicle,
        { assignmentStatus: 'IN_TRANSIT', isAvailable: false },
        { new: true }
      );
    } else if (status === 'DELIVERED') {
      updatedVehicle = await Vehicle.findByIdAndUpdate(
        order.vehicle,
        {
          isAvailable: true,
          assignmentStatus: 'AVAILABLE',
          assignedEmergency: null,
          currentLocationName: order.destinationName,
          coordinates: order.destinationCoordinates
        },
        { new: true }
      );
    } else if (status === 'DISPATCHED') {
      updatedVehicle = await Vehicle.findByIdAndUpdate(
        order.vehicle,
        { assignmentStatus: 'ASSIGNED', isAvailable: false },
        { new: true }
      );
    }
    if (updatedVehicle) {
      req.io?.emit('vehicle:updated', updatedVehicle);
    }

    if (order.emergency?.reportedBy) {
      await Notification.create({
        recipient: order.emergency.reportedBy,
        targetRole: 'CITIZEN',
        emergency: order.emergency._id,
        title: `Delivery Update (${order.orderNumber}): ${status}`,
        message:
          status === 'DELIVERED'
            ? `Relief supplies for "${order.emergency.title}" have been delivered to ${order.destinationName}.`
            : `Your relief order ${order.orderNumber} is now ${status}.`,
        type: status === 'DELIVERED' ? 'SUCCESS' : 'INFO'
      });
    }

    const populated = await ReliefOrder.findById(order._id)
      .populate('emergency', 'title category priority severity locationName reportedBy status')
      .populate('warehouse', 'name code locationName coordinates')
      .populate('vehicle', 'vehicleId name type capacityUnits assignmentStatus currentLocationName');

    req.io?.emit('delivery:updated', populated);
    res.json({ delivery: populated });
  } catch (err) {
    next(err);
  }
}
