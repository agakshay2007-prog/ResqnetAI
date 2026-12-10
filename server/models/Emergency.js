import mongoose from 'mongoose';
import {
  EMERGENCY_CATEGORIES,
  EMERGENCY_STATUSES,
  LOCATION_SOURCES,
  SEVERITIES,
  SUPPLY_ITEMS
} from '../config/constants.js';

const requiredSupplySchema = new mongoose.Schema(
  {
    item: {
      type: String,
      enum: SUPPLY_ITEMS,
      required: true
    },
    quantity: {
      type: Number,
      required: true,
      min: 1
    },
    unit: {
      type: String,
      default: 'units'
    }
  },
  { _id: false }
);

const emergencySchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Emergency title is required'],
      trim: true,
      maxlength: 160
    },
    description: {
      type: String,
      required: [true, 'Emergency description is required'],
      trim: true,
      maxlength: 2000
    },
    category: {
      type: String,
      enum: EMERGENCY_CATEGORIES,
      required: true,
      index: true
    },
    severity: {
      type: String,
      enum: SEVERITIES,
      default: 'MEDIUM',
      index: true
    },
    priority: {
      type: String,
      enum: SEVERITIES,
      default: 'MEDIUM',
      index: true
    },
    locationName: {
      type: String,
      required: [true, 'Location is required'],
      trim: true
    },
    coordinates: {
      lat: { type: Number, required: true, min: -90, max: 90 },
      lng: { type: Number, required: true, min: -180, max: 180 }
    },
    latitude: {
      type: Number,
      min: [-90, 'Latitude must be >= -90'],
      max: [90, 'Latitude must be <= 90'],
      default: null
    },
    longitude: {
      type: Number,
      min: [-180, 'Longitude must be >= -180'],
      max: [180, 'Longitude must be <= 180'],
      default: null
    },
    locationSource: {
      type: String,
      enum: LOCATION_SOURCES,
      default: 'MANUAL'
    },
    locationAccuracy: {
      type: Number,
      min: 0,
      default: null
    },
    locationUpdatedAt: {
      type: Date,
      default: null
    },
    affectedPeople: {
      type: Number,
      required: true,
      min: 1,
      default: 1
    },
    requiredSupplies: {
      type: [requiredSupplySchema],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: 'At least one required supply item must be specified'
      }
    },
    contactInfo: {
      type: String,
      required: [true, 'Contact information is required'],
      trim: true
    },
    status: {
      type: String,
      enum: EMERGENCY_STATUSES,
      default: 'PENDING',
      index: true
    },
    analyzingStartedAt: {
      type: Date,
      default: null
    },
    reportedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    clientRequestId: {
      type: String,
      trim: true,
      maxlength: 100,
      default: undefined
    },
    idempotencyCompositeKey: {
      type: String,
      trim: true,
      maxlength: 160,
      default: undefined
    },
    aiAnalysis: {
      detectedCategory: String,
      computedSeverity: String,
      computedPriority: String,
      recommendedAction: String,
      rationale: String,
      analysisSource: String,
      lastRunAt: Date,
      failureReason: String
    },
    isSimulated: {
      type: Boolean,
      default: true
    }
  },
  { timestamps: true }
);

emergencySchema.pre('validate', function (next) {
  if (this.latitude !== null && this.latitude !== undefined && this.longitude !== null && this.longitude !== undefined) {
    this.coordinates = { lat: this.latitude, lng: this.longitude };
  } else if (this.coordinates && typeof this.coordinates.lat === 'number' && typeof this.coordinates.lng === 'number') {
    this.latitude = this.coordinates.lat;
    this.longitude = this.coordinates.lng;
  }
  next();
});

emergencySchema.index({ createdAt: -1 });
emergencySchema.index({ idempotencyCompositeKey: 1 }, { unique: true, sparse: true });

export default mongoose.model('Emergency', emergencySchema);
