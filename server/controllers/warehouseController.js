import Warehouse from '../models/Warehouse.js';
import Inventory from '../models/Inventory.js';
import { resolveCoordinates } from '../utils/geo.js';
import { emitToRooms } from '../utils/realtime.js';

export async function createWarehouse(req, res, next) {
  try {
    const { name, code, locationName, coordinates, manager, status, contactPhone, capacityUnits } = req.body;
    const resolvedCoords = resolveCoordinates(locationName, coordinates);

    const warehouse = await Warehouse.create({
      name,
      code: code.toUpperCase(),
      locationName,
      coordinates: resolvedCoords,
      manager: manager || null,
      status: status || 'OPERATIONAL',
      contactPhone: contactPhone || '+91-80-4000-0100',
      capacityUnits: capacityUnits || 5000,
      isSimulated: true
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

export async function updateWarehouse(req, res, next) {
  try {
    const updates = { ...req.body };
    if (updates.locationName && !updates.coordinates) {
      updates.coordinates = resolveCoordinates(updates.locationName);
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
