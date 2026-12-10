import mongoose from 'mongoose';
import { SUPPLY_ITEMS } from '../config/constants.js';

const inventoryTransactionSchema = new mongoose.Schema(
  {
    warehouse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Warehouse',
      required: true,
      index: true
    },
    inventory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Inventory',
      default: null
    },
    itemName: {
      type: String,
      enum: SUPPLY_ITEMS,
      required: true
    },
    type: {
      type: String,
      enum: ['RESTOCK', 'ADJUSTMENT', 'ALLOCATION', 'ROLLBACK', 'REMOVAL'],
      required: true,
      index: true
    },
    quantityBefore: {
      type: Number,
      required: true,
      min: 0
    },
    delta: {
      type: Number,
      required: true
    },
    quantityAfter: {
      type: Number,
      required: true,
      min: 0
    },
    unit: {
      type: String,
      default: 'units'
    },
    emergency: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Emergency',
      default: null
    },
    reliefOrder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ReliefOrder',
      default: null
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    note: {
      type: String,
      default: ''
    }
  },
  { timestamps: true }
);

inventoryTransactionSchema.index({ createdAt: -1 });
inventoryTransactionSchema.index({ warehouse: 1, createdAt: -1 });

export default mongoose.model('InventoryTransaction', inventoryTransactionSchema);
