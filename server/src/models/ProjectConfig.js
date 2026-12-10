import mongoose from 'mongoose';

const projectConfigSchema = new mongoose.Schema(
  {
    key: { type: String, unique: true, default: 'default' },
    companies: {
      type: [String],
      default: ['Illusory Design Studios Pvt. Ltd.'],
    },
    taskTypes: [
      {
        key: { type: String, required: true, trim: true },
        label: { type: String, required: true, trim: true },
        color: { type: String, default: '#6366f1' },
      },
    ],
    priorities: [
      {
        key: { type: String, required: true, trim: true },
        label: { type: String, required: true, trim: true },
        color: { type: String, default: '#64748b' },
      },
    ],
    labels: [
      {
        name: { type: String, required: true, trim: true },
        color: { type: String, default: '#8b5cf6' },
      },
    ],
    issueTypes: [{ type: String, trim: true }],
    issueSeverities: [{ type: String, trim: true }],
    projectCategories: [{ type: String, trim: true }],
    releasePlatforms: [{ type: String, trim: true }],
    isSample: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const ProjectConfig = mongoose.model('ProjectConfig', projectConfigSchema);
export default ProjectConfig;
