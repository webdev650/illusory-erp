import mongoose from 'mongoose';

const workflowStatusSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    color: { type: String, default: '#64748b' },
    order: { type: Number, required: true },
    type: {
      type: String,
      enum: ['open', 'active', 'review', 'blocked', 'done'],
      default: 'open',
    },
    wipLimit: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const workflowTransitionSchema = new mongoose.Schema(
  {
    from: { type: String, required: true, trim: true }, // status key or '*'
    to: { type: String, required: true, trim: true },
    allowedRoles: [{ type: String, trim: true }], // empty = any permitted project member
    allowedEmployees: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Employee' }],
  },
  { _id: false }
);

const projectWorkflowSchema = new mongoose.Schema(
  {
    key: { type: String, unique: true, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    isDefaultForCategory: { type: Boolean, default: false },
    isSample: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    statuses: [workflowStatusSchema],
    transitions: [workflowTransitionSchema],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const ProjectWorkflow = mongoose.model('ProjectWorkflow', projectWorkflowSchema);
export default ProjectWorkflow;
