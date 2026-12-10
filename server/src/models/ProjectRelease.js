import mongoose from 'mongoose';

const releaseChecklistItemSchema = new mongoose.Schema(
  {
    scenario: { type: mongoose.Schema.Types.ObjectId, ref: 'TestScenario', default: null },
    title: { type: String, required: true, trim: true },
    expectedBehaviour: { type: String, trim: true, default: '' },
    status: {
      type: String,
      enum: ['pending', 'pass', 'fail'],
      default: 'pending',
    },
    note: { type: String, trim: true, default: '' },
    checkedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    checkedAt: { type: Date, default: null },
  },
  { _id: true }
);

const projectReleaseSchema = new mongoose.Schema(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: [true, 'Project is required'],
      index: true,
    },
    version: {
      type: String,
      required: [true, 'Semantic version is required'],
      trim: true,
    },
    platform: {
      type: String,
      enum: ['web', 'android', 'ios', 'backend', 'other'],
      default: 'web',
      index: true,
    },
    releaseType: {
      type: String,
      enum: ['major', 'minor', 'patch', 'hotfix'],
      default: 'minor',
    },
    description: { type: String, trim: true, default: '' },
    releaseNotes: { type: String, trim: true, default: '' },
    appliedReleaseDate: { type: Date, default: Date.now, index: true },
    company: { type: String, trim: true, default: 'Illusory Design Studios Pvt. Ltd.' },
    addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
    addedByUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    qaStatus: {
      type: String,
      enum: ['pending', 'in_testing', 'passed', 'failed'],
      default: 'pending',
      index: true,
    },
    qaUpdatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    qaUpdatedAt: { type: Date, default: null },
    managerStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
      index: true,
    },
    managerActedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    managerActedAt: { type: Date, default: null },
    managerNote: { type: String, trim: true, default: '' },
    releaseStatus: {
      type: String,
      enum: ['planned', 'ready', 'released', 'rolled_back', 'cancelled'],
      default: 'planned',
      index: true,
    },
    approvalRequest: { type: mongoose.Schema.Types.ObjectId, ref: 'ApprovalRequest', default: null },
    linkedTasks: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Task' }],
    linkedIssues: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ProjectIssue' }],
    checklist: [releaseChecklistItemSchema],
    attachments: [
      {
        name: { type: String, required: true },
        url: { type: String, required: true },
        publicId: { type: String },
        size: { type: Number },
        uploadedAt: { type: Date, default: Date.now },
      },
    ],
    history: [
      {
        action: { type: String, required: true },
        note: { type: String, default: '' },
        actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        at: { type: Date, default: Date.now },
      },
    ],
    isDemo: { type: Boolean, default: false, index: true },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

projectReleaseSchema.index(
  { project: 1, platform: 1, version: 1 },
  { unique: true, partialFilterExpression: { isDeleted: false } }
);

export const ProjectRelease = mongoose.model('ProjectRelease', projectReleaseSchema);
export default ProjectRelease;
