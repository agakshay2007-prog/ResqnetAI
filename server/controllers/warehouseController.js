import Warehouse from '../models/Warehouse.js';
import Inventory from '../models/Inventory.js';
import { resolveCoordinates } from '../utils/geo.js';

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
    req.io?.emit('warehouse:updated', populated);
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

    const inventoryAgg = await Inventory.aggregate([
      {
        $group: {
          _id: '$warehouse',
          totalUnits: { $sum: '$quantity' },
          itemCount: { $sum: 1 },
          lowStockItems: {
            $sum: { $cond: [{ $lte: ['$quantity', '$minThreshold'] }, 1, 0] }
          }
        }
      }
    ]);
    const statsMap = new Map(inventoryAgg.map((a) => [String(a._id), a]));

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
    req.io?.emit('warehouse:updated', warehouse);
    res.json({ warehouse });
  } catch (err) {
    next(err);
  }
}
