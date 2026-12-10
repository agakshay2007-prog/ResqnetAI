import mongoose from 'mongoose';
import {
  EMERGENCY_CATEGORIES,
  EMERGENCY_STATUSES,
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
      lat: { type: Number, required: true },
      lng: { type: Number, required: true }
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

emergencySchema.index({ createdAt: -1 });

export default mongoose.model('Emergency', emergencySchema);
