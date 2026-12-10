import mongoose from 'mongoose';
import { LOCATION_SOURCES } from '../config/constants.js';

const warehouseSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Warehouse name is required'],
      trim: true,
      unique: true
    },
    code: {
      type: String,
      required: [true, 'Warehouse code is required'],
      trim: true,
      uppercase: true,
      unique: true
    },
    locationName: {
      type: String,
      required: [true, 'Location name is required'],
      trim: true
    },
    coordinates: {
      lat: { type: Number, required: true, min: -90, max: 90 },
      lng: { type: Number, required: true, min: -180, max: 180 }
    },
    locationSource: {
      type: String,
      enum: LOCATION_SOURCES,
      default: 'MANUAL'
    },
    locationUpdatedAt: {
      type: Date,
      default: null
    },
    manager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    status: {
      type: String,
      enum: ['OPERATIONAL', 'LIMITED', 'CLOSED'],
      default: 'OPERATIONAL',
      index: true
    },
    contactPhone: {
      type: String,
      default: '+91-80-4000-0100'
    },
    capacityUnits: {
      type: Number,
      default: 5000,
      min: 0
    },
    isSimulated: {
      type: Boolean,
      default: true
    }
  },
  { timestamps: true }
);

export default mongoose.model('Warehouse', warehouseSchema);
