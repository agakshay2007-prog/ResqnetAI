import Inventory from '../models/Inventory.js';
import InventoryTransaction from '../models/InventoryTransaction.js';
import ReliefOrder from '../models/ReliefOrder.js';
import { ROLES, SUPPLY_UNITS } from '../config/constants.js';
import { emitToRooms } from '../utils/realtime.js';

const ITEM_CATEGORIES = {
  'Drinking Water': 'Hydration',
  'Food Packets': 'Nutrition',
  'Medical Kits': 'Medical',
  Blankets: 'Shelter',
  'First Aid Kits': 'Medical'
};

export async function getInventory(req, res, next) {
  try {
    const filter = {};
    if (req.query.warehouseId && typeof req.query.warehouseId === 'string') {
      filter.warehouse = req.query.warehouseId;
    } else if (req.user.role === ROLES.WAREHOUSE_MANAGER && req.user.assignedWarehouse) {
      filter.warehouse = req.user.assignedWarehouse._id || req.user.assignedWarehouse;
    }

    const items = await Inventory.find(filter)
      .populate('warehouse', 'name code locationName status')
      .populate('lastUpdatedBy', 'name role')
      .sort({ itemName: 1 });

    res.json({ inventory: items });
  } catch (err) {
    next(err);
  }
}

export async function getInventoryTransactions(req, res, next) {
  try {
    const filter = {};
    if (req.user.role === ROLES.WAREHOUSE_MANAGER && req.user.assignedWarehouse) {
      filter.warehouse = req.user.assignedWarehouse._id || req.user.assignedWarehouse;
    } else if (req.query.warehouseId && typeof req.query.warehouseId === 'string') {
      filter.warehouse = req.query.warehouseId;
    }

    const limit = Math.min(Number(req.query.limit) || 60, 200);
    const transactions = await InventoryTransaction.find(filter)
      .populate('warehouse', 'name code locationName')
      .populate('performedBy', 'name role')
      .populate('reliefOrder', 'orderNumber status')
      .populate('emergency', 'title locationName')
      .sort({ createdAt: -1 })
      .limit(limit);

    res.json({ transactions });
  } catch (err) {
    next(err);
  }
}

export async function upsertInventoryItem(req, res, next) {
  try {
    const { warehouse, itemName, quantity, minThreshold } = req.body;

    if (req.user.role === ROLES.WAREHOUSE_MANAGER) {
      const assignedId = String(req.user.assignedWarehouse?._id || req.user.assignedWarehouse || '');
      if (!assignedId || assignedId !== String(warehouse)) {
        return res.status(403).json({
          message: 'Warehouse managers can only manage inventory for their assigned warehouse.'
        });
      }
    }

    const existing = await Inventory.findOne({ warehouse, itemName }).lean();
    const quantityBefore = existing ? existing.quantity : 0;
    const quantityAfter = Number(quantity);

    const item = await Inventory.findOneAndUpdate(
      { warehouse, itemName },
      {
        $set: {
          category: ITEM_CATEGORIES[itemName] || 'Medical',
          quantity: quantityAfter,
          unit: SUPPLY_UNITS[itemName] || 'units',
          minThreshold: minThreshold !== undefined ? Number(minThreshold) : 50,
          lastUpdatedBy: req.user._id
        }
      },
      { upsert: true, new: true, runValidators: true }
    )
      .populate('warehouse', 'name code locationName')
      .populate('lastUpdatedBy', 'name role');

    await InventoryTransaction.create({
      warehouse,
      inventory: item._id,
      itemName,
      type: quantityAfter >= quantityBefore ? 'RESTOCK' : 'ADJUSTMENT',
      quantityBefore,
      delta: quantityAfter - quantityBefore,
      quantityAfter,
      unit: item.unit,
      performedBy: req.user._id,
      note: existing ? 'Inventory level set via warehouse console' : 'New supply item registered'
    });

    emitToRooms(
      req.io,
      { roles: ['ADMIN'], warehouseIds: [warehouse] },
      'inventory:updated',
      item
    );
    res.status(201).json({ item });
  } catch (err) {
    next(err);
  }
}

export async function updateInventory(req, res, next) {
  try {
    const existing = await Inventory.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ message: 'Inventory record not found.' });
    }

    if (req.user.role === ROLES.WAREHOUSE_MANAGER) {
      const assignedId = String(req.user.assignedWarehouse?._id || req.user.assignedWarehouse || '');
      if (!assignedId || assignedId !== String(existing.warehouse)) {
        return res.status(403).json({
          message: 'Access denied. You can only update inventory for your assigned warehouse.'
        });
      }
    }

    const { quantity, delta, minThreshold } = req.body;
    const updateMeta = { lastUpdatedBy: req.user._id };
    if (minThreshold !== undefined) {
      const parsedMin = Number(minThreshold);
      if (Number.isNaN(parsedMin) || parsedMin < 0) {
        return res.status(400).json({ message: 'Minimum threshold cannot be negative.' });
      }
      updateMeta.minThreshold = parsedMin;
    }

    const quantityBefore = existing.quantity;
    let populated;

    if (quantity !== undefined) {
      const newQuantity = Number(quantity);
      if (Number.isNaN(newQuantity) || newQuantity < 0) {
        return res.status(400).json({ message: 'Inventory quantity cannot be negative.' });
      }
      populated = await Inventory.findByIdAndUpdate(
        existing._id,
        { $set: { ...updateMeta, quantity: newQuantity } },
        { new: true, runValidators: true }
      )
        .populate('warehouse', 'name code locationName status')
        .populate('lastUpdatedBy', 'name role');
    } else if (delta !== undefined) {
      const parsedDelta = Number(delta);
      if (Number.isNaN(parsedDelta)) {
        return res.status(400).json({ message: 'Invalid stock adjustment delta.' });
      }
      const filterQuery = { _id: existing._id };
      if (parsedDelta < 0) {
        filterQuery.quantity = { $gte: Math.abs(parsedDelta) };
      }
      populated = await Inventory.findOneAndUpdate(
        filterQuery,
        { $inc: { quantity: parsedDelta }, $set: updateMeta },
        { new: true, runValidators: true }
      )
        .populate('warehouse', 'name code locationName status')
        .populate('lastUpdatedBy', 'name role');

      if (!populated) {
        return res.status(400).json({ message: 'Inventory quantity cannot be negative.' });
      }
    } else {
      populated = await Inventory.findByIdAndUpdate(
        existing._id,
        { $set: updateMeta },
        { new: true, runValidators: true }
      )
        .populate('warehouse', 'name code locationName status')
        .populate('lastUpdatedBy', 'name role');
    }

    const actualDelta = populated.quantity - quantityBefore;
    if (actualDelta !== 0) {
      await InventoryTransaction.create({
        warehouse: existing.warehouse,
        inventory: existing._id,
        itemName: existing.itemName,
        type: actualDelta > 0 ? 'RESTOCK' : 'ADJUSTMENT',
        quantityBefore,
        delta: actualDelta,
        quantityAfter: populated.quantity,
        unit: existing.unit,
        performedBy: req.user._id,
        note: actualDelta > 0 ? 'Manual stock replenishment' : 'Manual stock adjustment'
      });
    }

    emitToRooms(
      req.io,
      { roles: ['ADMIN'], warehouseIds: [existing.warehouse] },
      'inventory:updated',
      populated
    );
    res.json({ item: populated });
  } catch (err) {
    next(err);
  }
}

export async function deleteInventoryItem(req, res, next) {
  try {
    const existing = await Inventory.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ message: 'Inventory record not found.' });
    }

    if (req.user.role === ROLES.WAREHOUSE_MANAGER) {
      const assignedId = String(req.user.assignedWarehouse?._id || req.user.assignedWarehouse || '');
      if (!assignedId || assignedId !== String(existing.warehouse)) {
        return res.status(403).json({
          message: 'Access denied. You can only remove inventory from your assigned warehouse.'
        });
      }
    }

    const activeOrders = await ReliefOrder.countDocuments({
      warehouse: existing.warehouse,
      status: { $in: ['ALLOCATED', 'DISPATCHED', 'IN_TRANSIT'] },
      'allocatedSupplies.item': existing.itemName
    });
    if (activeOrders > 0) {
      return res.status(409).json({
        message: `Cannot remove ${existing.itemName}: ${activeOrders} active relief order(s) reference this item.`
      });
    }

    await Inventory.findByIdAndDelete(existing._id);
    await InventoryTransaction.create({
      warehouse: existing.warehouse,
      inventory: existing._id,
      itemName: existing.itemName,
      type: 'REMOVAL',
      quantityBefore: existing.quantity,
      delta: -existing.quantity,
      quantityAfter: 0,
      unit: existing.unit,
      performedBy: req.user._id,
      note: 'Supply item removed from warehouse inventory'
    });

    emitToRooms(
      req.io,
      { roles: ['ADMIN'], warehouseIds: [existing.warehouse] },
      'inventory:updated',
      { deletedId: existing._id, warehouseId: existing.warehouse }
    );
    res.json({ message: `${existing.itemName} removed from warehouse inventory.` });
  } catch (err) {
    next(err);
  }
}
