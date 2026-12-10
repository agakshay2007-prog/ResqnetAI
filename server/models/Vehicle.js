import mongoose from 'mongoose';
import { VEHICLE_TYPES } from '../config/constants.js';

const vehicleSchema = new mongoose.Schema(
  {
    vehicleId: {
      type: String,
      required: [true, 'Vehicle ID is required'],
      unique: true,
      uppercase: true,
      trim: true
    },
    name: {
      type: String,
      required: true,
      trim: true
    },
    type: {
      type: String,
      enum: VEHICLE_TYPES,
      required: true
    },
    capacityUnits: {
      type: Number,
      required: true,
      min: [1, 'Capacity must be at least 1 unit']
    },
    currentLocationName: {
      type: String,
      required: true,
      trim: true
    },
    coordinates: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true }
    },
    homeWarehouse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Warehouse',
      default: null
    },
    isAvailable: {
      type: Boolean,
      default: true,
      index: true
    },
    assignmentStatus: {
      type: String,
      enum: ['AVAILABLE', 'ASSIGNED', 'IN_TRANSIT', 'MAINTENANCE'],
      default: 'AVAILABLE',
      index: true
    },
    assignedEmergency: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Emergency',
      default: null
    },
    driverName: {
      type: String,
      default: 'Simulated Fleet Operator'
    },
    isSimulated: {
      type: Boolean,
      default: true
    }
  },
  { timestamps: true }
);

export default mongoose.model('Vehicle', vehicleSchema);
