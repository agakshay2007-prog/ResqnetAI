import Warehouse from '../models/Warehouse.js';
import Inventory from '../models/Inventory.js';
import { LOCATION_SOURCES } from '../config/constants.js';
import { haversineDistanceKm, resolveCoordinates } from '../utils/geo.js';
import { emitToRooms } from '../utils/realtime.js';

export async function createWarehouse(req, res, next) {
  try {
    const {
      name,
      code,
      locationName,
      coordinates,
      latitude,
      longitude,
      locationSource,
      manager,
      status,
      contactPhone,
      capacityUnits
    } = req.body;

    const rawCoords =
      latitude !== undefined || longitude !== undefined
        ? { lat: latitude, lng: longitude }
        : coordinates;
    const resolvedCoords = resolveCoordinates(locationName, rawCoords);
    const source = LOCATION_SOURCES.includes(locationSource) ? locationSource : 'MANUAL';

    const warehouse = await Warehouse.create({
      name,
      code: code.toUpperCase(),
      locationName,
      coordinates: resolvedCoords,
      locationSource: source,
      locationUpdatedAt: new Date(),
      manager: manager || null,
      status: status || 'OPERATIONAL',
      contactPhone: contactPhone || '+91-80-4000-0100',
      capacityUnits: capacityUnits || 5000,
      isSimulated: source === 'SEEDED'
    });

    const populated = await Warehouse.findById(warehouse._id).populate('manager', 'name email');
    emitToRooms(req.io, { roles: ['ADMIN', 'WAREHOUSE_MANAGER'] }, 'warehouse:updated', populated);
    res.status(201).json({ warehouse: populated });
  } catch (err) {
    next(err);
  }
}

export async function getWarehouses(req, res, next) {
  try {
    const warehouses = await Warehouse.find()
      .populate('manager', 'name email phone')
      .sort({ name: 1 })
      .lean();

    const inventoryDocs = await Inventory.find({}, 'warehouse quantity minThreshold').lean();
    const statsMap = new Map();
    for (const inv of inventoryDocs) {
      const key = String(inv.warehouse);
      const curr = statsMap.get(key) || { totalUnits: 0, itemCount: 0, lowStockItems: 0 };
      curr.totalUnits += inv.quantity || 0;
      curr.itemCount += 1;
      if ((inv.quantity || 0) <= (inv.minThreshold || 0)) {
        curr.lowStockItems += 1;
      }
      statsMap.set(key, curr);
    }

    const enriched = warehouses.map((wh) => ({
      ...wh,
      inventorySummary: statsMap.get(String(wh._id)) || {
        totalUnits: 0,
        itemCount: 0,
        lowStockItems: 0
      }
    }));

    res.json({ warehouses: enriched });
  } catch (err) {
    next(err);
  }
}

export async function getNearbyWarehouses(req, res, next) {
  try {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      return res.status(400).json({
        message: 'Valid lat (-90..90) and lng (-180..180) query parameters are required.'
      });
    }

    const warehouses = await Warehouse.find({ status: { $ne: 'CLOSED' } }).lean();
    const inventoryDocs = await Inventory.find({}, 'warehouse itemName quantity unit').lean();
    const invMap = new Map();
    for (const inv of inventoryDocs) {
      const k = String(inv.warehouse);
      if (!invMap.has(k)) invMap.set(k, []);
      invMap.get(k).push({ itemName: inv.itemName, quantity: inv.quantity, unit: inv.unit });
    }

    const nearby = warehouses
      .map((wh) => {
        const straightLineDistanceKm = haversineDistanceKm(wh.coordinates, { lat, lng });
        const stock = invMap.get(String(wh._id)) || [];
        return {
          _id: wh._id,
          name: wh.name,
          code: wh.code,
          locationName: wh.locationName,
          coordinates: wh.coordinates,
          status: wh.status,
          straightLineDistanceKm,
          totalAvailableUnits: stock.reduce((sum, s) => sum + s.quantity, 0),
          items: stock
        };
      })
      .filter((w) => w.straightLineDistanceKm !== null)
      .sort((a, b) => a.straightLineDistanceKm - b.straightLineDistanceKm);

    res.json({
      origin: { lat, lng },
      distanceMethod: 'Haversine (straight-line distance, not actual road distance)',
      warehouses: nearby
    });
  } catch (err) {
    next(err);
  }
}

export async function updateWarehouse(req, res, next) {
  try {
    const allowedFields = [
      'name',
      'locationName',
      'status',
      'contactPhone',
      'capacityUnits',
      'manager',
      'locationSource'
    ];
    const updates = {};
    for (const key of allowedFields) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }

    const rawCoords =
      req.body.latitude !== undefined || req.body.longitude !== undefined
        ? { lat: req.body.latitude, lng: req.body.longitude }
        : req.body.coordinates;

    if (rawCoords !== undefined) {
      updates.coordinates = resolveCoordinates(updates.locationName, rawCoords);
      updates.locationUpdatedAt = new Date();
      if (!updates.locationSource) {
        updates.locationSource = 'MAP_SELECTION';
      }
      updates.isSimulated = updates.locationSource === 'SEEDED';
    } else if (updates.locationName) {
      updates.coordinates = resolveCoordinates(updates.locationName);
      updates.locationUpdatedAt = new Date();
    }

    const warehouse = await Warehouse.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true
    }).populate('manager', 'name email phone');

    if (!warehouse) {
      return res.status(404).json({ message: 'Warehouse not found.' });
    }
    emitToRooms(
      req.io,
      { roles: ['ADMIN'], warehouseIds: [warehouse._id] },
      'warehouse:updated',
      warehouse
    );
    res.json({ warehouse });
  } catch (err) {
    next(err);
  }
}
