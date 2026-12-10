import mongoose from 'mongoose';

const stageSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    order: { type: Number, required: true },
    probability: { type: Number, min: 0, max: 100, default: 10 },
    isWon: { type: Boolean, default: false },
    isLost: { type: Boolean, default: false },
    color: { type: String, default: '#6366f1' },
  },
  { _id: false }
);

const pipelineSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    isDefault: { type: Boolean, default: false },
    isSample: { type: Boolean, default: true },
    stages: [stageSchema],
  },
  { _id: false }
);

const serviceCatalogSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    defaultPricePaise: { type: Number, default: 0, min: 0 },
    description: { type: String, default: '' },
    isSample: { type: Boolean, default: true },
  },
  { _id: false }
);

const assignmentRuleSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    matchField: { type: String, enum: ['serviceInterest', 'source'], required: true },
    matchValue: { type: String, required: true, trim: true },
    assignToEmployee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
    isActive: { type: Boolean, default: true },
    priority: { type: Number, default: 10 },
  },
  { _id: true }
);

const scoringRuleSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true },
    label: { type: String, required: true, trim: true },
    points: { type: Number, required: true },
    isActive: { type: Boolean, default: true },
  },
  { _id: false }
);

const crmSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, unique: true, default: 'default' },
    pipelines: [pipelineSchema],
    leadSources: [{ type: String, trim: true }],
    serviceCatalogue: [serviceCatalogSchema],
    scoringRules: [scoringRuleSchema],
    assignmentRules: [assignmentRuleSchema],
    roundRobinPool: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Employee' }],
    roundRobinIndex: { type: Number, default: 0 },
    salesCanSeeTeamTotals: { type: Boolean, default: false },
    lostReasons: [{ type: String, trim: true }],
  },
  { timestamps: true }
);

export const DEFAULT_CRM_PIPELINES = [
  {
    key: 'projects',
    name: 'Projects',
    isDefault: true,
    isSample: true,
    stages: [
      { name: 'New', order: 1, probability: 10, color: '#64748b' },
      { name: 'Discovery', order: 2, probability: 25, color: '#3b82f6' },
      { name: 'Proposal sent', order: 3, probability: 50, color: '#8b5cf6' },
      { name: 'Negotiation', order: 4, probability: 75, color: '#f59e0b' },
      { name: 'Won', order: 5, probability: 100, isWon: true, color: '#10b981' },
      { name: 'Lost', order: 6, probability: 0, isLost: true, color: '#ef4444' },
    ],
  },
  {
    key: 'retainers',
    name: 'Retainers',
    isDefault: false,
    isSample: true,
    stages: [
      { name: 'New', order: 1, probability: 15, color: '#64748b' },
      { name: 'Discovery', order: 2, probability: 35, color: '#3b82f6' },
      { name: 'Proposal sent', order: 3, probability: 60, color: '#8b5cf6' },
      { name: 'Negotiation', order: 4, probability: 80, color: '#f59e0b' },
      { name: 'Won', order: 5, probability: 100, isWon: true, color: '#10b981' },
      { name: 'Lost', order: 6, probability: 0, isLost: true, color: '#ef4444' },
    ],
  },
];

export const DEFAULT_LEAD_SOURCES = [
  'website form',
  'referral',
  'social media',
  'LinkedIn',
  'cold outreach',
  'event',
  'existing client',
  'partner',
  'other',
];

export const DEFAULT_SERVICE_CATALOGUE = [
  { key: 'branding', name: 'Branding & Identity (Sample)', defaultPricePaise: 15000000, description: 'Logo, brand guidelines, and visual identity system', isSample: true },
  { key: 'UI/UX', name: 'UI/UX Design (Sample)', defaultPricePaise: 20000000, description: 'Product discovery, wireframes, and Figma design system', isSample: true },
  { key: 'website', name: 'Website Design & Build (Sample)', defaultPricePaise: 25000000, description: 'Responsive marketing or web platform build', isSample: true },
  { key: 'app', name: 'Mobile / Web App (Sample)', defaultPricePaise: 50000000, description: 'Full-stack web or mobile application development', isSample: true },
  { key: 'marketing', name: 'Growth & Marketing (Sample)', defaultPricePaise: 8000000, description: 'Performance campaigns, SEO, and content', isSample: true },
  { key: 'video', name: 'Video & Motion (Sample)', defaultPricePaise: 10000000, description: 'Brand films, product explainers, and motion graphics', isSample: true },
  { key: 'other', name: 'Custom Consulting (Sample)', defaultPricePaise: 5000000, description: 'Custom design or technology advisory', isSample: true },
];

export const DEFAULT_SCORING_RULES = [
  { key: 'has_email', label: 'Work email provided', points: 15, isActive: true },
  { key: 'has_phone', label: 'Phone number provided', points: 15, isActive: true },
  { key: 'has_company', label: 'Company name provided', points: 15, isActive: true },
  { key: 'budget_1l_plus', label: 'Budget >= INR 1,00,000', points: 25, isActive: true },
  { key: 'budget_5l_plus', label: 'Budget >= INR 5,00,000', points: 15, isActive: true },
  { key: 'referral_or_existing', label: 'Referral or Existing Client', points: 15, isActive: true },
];

export const DEFAULT_LOST_REASONS = [
  'Budget mismatch',
  'Timeline mismatch',
  'Went with competitor',
  'Project cancelled / on hold',
  'Unresponsive',
  'Other',
];

export const CrmSettings = mongoose.model('CrmSettings', crmSettingsSchema);
export default CrmSettings;
