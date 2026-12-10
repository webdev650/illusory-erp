import mongoose from 'mongoose';
import Counter from './Counter.js';

const issueCommentSchema = new mongoose.Schema(
  {
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, trim: true, maxlength: 4000 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const issueHistorySchema = new mongoose.Schema(
  {
    action: { type: String, required: true, trim: true },
    field: { type: String, trim: true },
    oldValue: { type: mongoose.Schema.Types.Mixed },
    newValue: { type: mongoose.Schema.Types.Mixed },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const projectIssueSchema = new mongoose.Schema(
  {
    issueCode: { type: String, unique: true, trim: true, uppercase: true },
    title: { type: String, required: [true, 'Issue title is required'], trim: true, maxlength: 250 },
    description: { type: String, trim: true, default: '' },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: [true, 'Project is required'],
      index: true,
    },
    issueType: {
      type: String,
      enum: ['bug', 'defect', 'client_feedback', 'risk'],
      default: 'bug',
      index: true,
    },
    severity: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium',
      index: true,
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'urgent'],
      default: 'medium',
      index: true,
    },
    status: {
      type: String,
      enum: ['open', 'in_progress', 'in_review', 'resolved', 'closed', 'reopened'],
      default: 'open',
      index: true,
    },
    owners: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Employee', index: true }],
    assignees: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Employee', index: true }],
    reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
    startDate: { type: Date },
    dueDate: { type: Date, index: true },
    loggedMinutes: { type: Number, default: 0, min: 0 },
    linkedTask: { type: mongoose.Schema.Types.ObjectId, ref: 'Task', default: null },
    comments: [issueCommentSchema],
    attachments: [
      {
        name: { type: String, required: true },
        url: { type: String, required: true },
        publicId: { type: String },
        size: { type: Number },
        uploadedAt: { type: Date, default: Date.now },
      },
    ],
    history: [issueHistorySchema],
    isDemo: { type: Boolean, default: false, index: true },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

projectIssueSchema.index({ title: 'text', description: 'text', issueCode: 'text' });

projectIssueSchema.pre('save', async function () {
  if (!this.issueCode) {
    const counter = await Counter.findOneAndUpdate(
      { _id: 'project_issue' },
      { $inc: { seq: 1 }, $setOnInsert: { prefix: 'ISS' } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    this.issueCode = `ISS-${String(counter.seq).padStart(4, '0')}`;
  }
});

export const ProjectIssue = mongoose.model('ProjectIssue', projectIssueSchema);
export default ProjectIssue;
