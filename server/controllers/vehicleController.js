import Vehicle from '../models/Vehicle.js';
import { resolveCoordinates } from '../utils/geo.js';
import { emitToRooms } from '../utils/realtime.js';

export async function createVehicle(req, res, next) {
  try {
    const {
      vehicleId,
      name,
      type,
      capacityUnits,
      currentLocationName,
      coordinates,
      homeWarehouse,
      driverName
    } = req.body;

    const resolvedCoords = resolveCoordinates(currentLocationName, coordinates);
    const vehicle = await Vehicle.create({
      vehicleId: vehicleId.toUpperCase(),
      name,
      type,
      capacityUnits: Number(capacityUnits),
      currentLocationName,
      coordinates: resolvedCoords,
      homeWarehouse: homeWarehouse || null,
      driverName: driverName || 'Simulated Fleet Operator',
      isAvailable: true,
      assignmentStatus: 'AVAILABLE',
      isSimulated: true
    });

    const populated = await Vehicle.findById(vehicle._id).populate(
      'homeWarehouse',
      'name code locationName'
    );
    emitToRooms(req.io, { roles: ['ADMIN', 'WAREHOUSE_MANAGER'] }, 'vehicle:updated', populated);
    res.status(201).json({ vehicle: populated });
  } catch (err) {
    next(err);
  }
}

export async function getVehicles(req, res, next) {
  try {
    const filter = {};
    if (req.query.available === 'true') filter.isAvailable = true;
    if (req.query.type) filter.type = req.query.type;

    const vehicles = await Vehicle.find(filter)
      .populate('homeWarehouse', 'name code locationName')
      .populate('assignedEmergency', 'title locationName priority status')
      .sort({ vehicleId: 1 });

    res.json({ vehicles });
  } catch (err) {
    next(err);
  }
}

export async function updateVehicle(req, res, next) {
  try {
    const allowedFields = [
      'name',
      'capacityUnits',
      'currentLocationName',
      'coordinates',
      'homeWarehouse',
      'assignmentStatus',
      'driverName'
    ];
    const updates = {};
    for (const key of allowedFields) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }

    if (updates.assignmentStatus === 'AVAILABLE') {
      updates.isAvailable = true;
      updates.assignedEmergency = null;
    } else if (['ASSIGNED', 'IN_TRANSIT', 'MAINTENANCE'].includes(updates.assignmentStatus)) {
      updates.isAvailable = false;
    }

    if (updates.currentLocationName && !updates.coordinates) {
      updates.coordinates = resolveCoordinates(updates.currentLocationName);
    }

    const vehicle = await Vehicle.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true
    })
      .populate('homeWarehouse', 'name code locationName')
      .populate('assignedEmergency', 'title locationName priority status');

    if (!vehicle) {
      return res.status(404).json({ message: 'Vehicle not found.' });
    }

    emitToRooms(req.io, { roles: ['ADMIN', 'WAREHOUSE_MANAGER'] }, 'vehicle:updated', vehicle);
    res.json({ vehicle });
  } catch (err) {
    next(err);
  }
}
