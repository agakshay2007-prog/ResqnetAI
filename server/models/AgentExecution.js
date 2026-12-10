import mongoose from 'mongoose';

const agentExecutionSchema = new mongoose.Schema(
  {
    workflowRunId: {
      type: String,
      required: true,
      index: true
    },
    emergency: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Emergency',
      required: true,
      index: true
    },
    reliefOrder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ReliefOrder',
      default: null
    },
    agentName: {
      type: String,
      enum: [
        'Emergency Detection Agent',
        'Supply Management Agent',
        'Route Intelligence Agent',
        'Dispatch Agent',
        'Coordination Agent'
      ],
      required: true,
      index: true
    },
    stepOrder: {
      type: Number,
      required: true,
      min: 1,
      max: 5
    },
    executionTimeMs: {
      type: Number,
      required: true,
      min: 0
    },
    inputSummary: {
      type: String,
      required: true
    },
    decision: {
      type: String,
      required: true
    },
    output: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    status: {
      type: String,
      enum: ['SUCCESS', 'WARNING', 'FAILED'],
      required: true,
      index: true
    },
    errorMessage: {
      type: String,
      default: null
    }
  },
  { timestamps: true }
);

agentExecutionSchema.index({ createdAt: -1 });
agentExecutionSchema.index({ createdAt: -1, stepOrder: 1 });

export default mongoose.model('AgentExecution', agentExecutionSchema);
