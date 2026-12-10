import mongoose from 'mongoose';
import { DELIVERY_STATUSES, ROAD_CONDITIONS, SUPPLY_ITEMS } from '../config/constants.js';

const allocatedSupplySchema = new mongoose.Schema(
  {
    item: { type: String, enum: SUPPLY_ITEMS, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unit: { type: String, default: 'units' }
  },
  { _id: false }
);

const timelineEventSchema = new mongoose.Schema(
  {
    status: { type: String, enum: DELIVERY_STATUSES, required: true },
    timestamp: { type: Date, default: Date.now },
    note: { type: String, default: '' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { _id: false }
);

const reliefOrderSchema = new mongoose.Schema(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true,
      uppercase: true
    },
    emergency: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Emergency',
      required: true,
      index: true
    },
    warehouse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Warehouse',
      required: true,
      index: true
    },
    vehicle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vehicle',
      required: true,
      index: true
    },
    destinationName: {
      type: String,
      required: true
    },
    destinationCoordinates: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true }
    },
    routeSummary: {
      routeName: { type: String, required: true },
      corridors: [{ type: String }],
      waypoints: [{ lat: Number, lng: Number, label: String }],
      roadCondition: { type: String, enum: ROAD_CONDITIONS, required: true },
      distanceKm: { type: Number, required: true },
      estimatedMinutes: { type: Number, required: true },
      routeScore: { type: Number, required: true },
      safetyDisclaimer: {
        type: String,
        default: 'Simulated road condition assessment. Does not guarantee live road safety.'
      }
    },
    allocatedSupplies: [allocatedSupplySchema],
    estimatedDeliveryTime: {
      type: Date,
      required: true
    },
    estimatedMinutes: {
      type: Number,
      required: true
    },
    status: {
      type: String,
      enum: DELIVERY_STATUSES,
      default: 'ALLOCATED',
      index: true
    },
    stockConfirmedByWarehouse: {
      type: Boolean,
      default: false
    },
    timeline: [timelineEventSchema],
    isSimulated: {
      type: Boolean,
      default: true
    }
  },
  { timestamps: true }
);

reliefOrderSchema.index({ createdAt: -1 });

export default mongoose.model('ReliefOrder', reliefOrderSchema);
