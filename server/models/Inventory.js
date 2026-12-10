import mongoose from 'mongoose';
import { SUPPLY_ITEMS } from '../config/constants.js';

const inventorySchema = new mongoose.Schema(
  {
    warehouse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Warehouse',
      required: true,
      index: true
    },
    itemName: {
      type: String,
      enum: SUPPLY_ITEMS,
      required: true
    },
    category: {
      type: String,
      enum: ['Hydration', 'Nutrition', 'Medical', 'Shelter'],
      required: true
    },
    quantity: {
      type: Number,
      required: true,
      min: [0, 'Quantity cannot be negative']
    },
    unit: {
      type: String,
      required: true,
      default: 'units'
    },
    minThreshold: {
      type: Number,
      default: 50,
      min: 0
    },
    lastUpdatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    isSimulated: {
      type: Boolean,
      default: true
    }
  },
  { timestamps: true }
);

inventorySchema.index({ warehouse: 1, itemName: 1 }, { unique: true });
inventorySchema.index({ itemName: 1 });

export default mongoose.model('Inventory', inventorySchema);
