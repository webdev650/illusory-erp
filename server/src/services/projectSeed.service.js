import ProjectWorkflow from '../models/ProjectWorkflow.js';
import ProjectConfig from '../models/ProjectConfig.js';
import TestScenario from '../models/TestScenario.js';
import Project from '../models/Project.js';
import Task from '../models/Task.js';
import Client from '../models/Client.js';
import { Employee } from '../models/Employee.js';
import { ensureDemoTestEmployees } from './supportUtilitiesSeed.service.js';

export const DEFAULT_WORKFLOWS = [
  {
    key: 'development-default',
    name: 'Development (Sample)',
    category: 'Development',
    isDefaultForCategory: true,
    isSample: true,
    statuses: [
      { key: 'open', name: 'Open', color: '#64748b', order: 1, type: 'open', wipLimit: 0 },
      { key: 'active', name: 'Active', color: '#3b82f6', order: 2, type: 'active', wipLimit: 5 },
      { key: 'on_hold', name: 'On Hold', color: '#f59e0b', order: 3, type: 'blocked', wipLimit: 0 },
      { key: 'qa_round', name: 'QA round', color: '#8b5cf6', order: 4, type: 'review', wipLimit: 4 },
      { key: 'done', name: 'Done', color: '#10b981', order: 5, type: 'done', wipLimit: 0 },
    ],
    transitions: [
      { from: 'open', to: 'active', allowedRoles: ['super_admin', 'admin', 'project_manager', 'employee', 'sales'] },
      { from: 'active', to: 'on_hold', allowedRoles: ['super_admin', 'admin', 'project_manager', 'employee', 'sales'] },
      { from: 'on_hold', to: 'active', allowedRoles: ['super_admin', 'admin', 'project_manager', 'employee', 'sales'] },
      { from: 'active', to: 'qa_round', allowedRoles: ['super_admin', 'admin', 'project_manager', 'employee', 'sales'] },
      { from: 'qa_round', to: 'active', allowedRoles: ['super_admin', 'admin', 'project_manager', 'employee', 'sales'] },
      { from: 'qa_round', to: 'done', allowedRoles: ['super_admin', 'admin', 'project_manager'] },
      { from: 'active', to: 'done', allowedRoles: ['super_admin', 'admin', 'project_manager'] },
    ],
  },
  {
    key: 'design-default',
    name: 'Design (Sample)',
    category: 'Design',
    isDefaultForCategory: true,
    isSample: true,
    statuses: [
      { key: 'open', name: 'Open', color: '#64748b', order: 1, type: 'open', wipLimit: 0 },
      { key: 'active', name: 'Active', color: '#3b82f6', order: 2, type: 'active', wipLimit: 0 },
      { key: 'in_review', name: 'In review', color: '#8b5cf6', order: 3, type: 'review', wipLimit: 0 },
      { key: 'client_approval', name: 'Client approval', color: '#f59e0b', order: 4, type: 'review', wipLimit: 0 },
      { key: 'done', name: 'Done', color: '#10b981', order: 5, type: 'done', wipLimit: 0 },
    ],
    transitions: [
      { from: '*', to: 'open', allowedRoles: [] },
      { from: '*', to: 'active', allowedRoles: [] },
      { from: '*', to: 'in_review', allowedRoles: [] },
      { from: '*', to: 'client_approval', allowedRoles: ['super_admin', 'admin', 'project_manager'] },
      { from: '*', to: 'done', allowedRoles: ['super_admin', 'admin', 'project_manager'] },
    ],
  },
  {
    key: 'marketing-default',
    name: 'Marketing (Sample)',
    category: 'Marketing',
    isDefaultForCategory: true,
    isSample: true,
    statuses: [
      { key: 'planned', name: 'Planned', color: '#64748b', order: 1, type: 'open', wipLimit: 0 },
      { key: 'active', name: 'Active', color: '#3b82f6', order: 2, type: 'active', wipLimit: 0 },
      { key: 'in_review', name: 'In review', color: '#8b5cf6', order: 3, type: 'review', wipLimit: 0 },
      { key: 'published', name: 'Published', color: '#06b6d4', order: 4, type: 'review', wipLimit: 0 },
      { key: 'done', name: 'Done', color: '#10b981', order: 5, type: 'done', wipLimit: 0 },
    ],
    transitions: [
      { from: '*', to: 'planned', allowedRoles: [] },
      { from: '*', to: 'active', allowedRoles: [] },
      { from: '*', to: 'in_review', allowedRoles: [] },
      { from: '*', to: 'published', allowedRoles: ['super_admin', 'admin', 'project_manager'] },
      { from: '*', to: 'done', allowedRoles: ['super_admin', 'admin', 'project_manager'] },
    ],
  },
];

export const DEFAULT_TEST_SCENARIOS = [
  { code: 'TS-001', name: 'Dependency checks across modules', validationCriteria: 'Verify dependent APIs, env vars, and linked records load cleanly.', expectedBehaviour: 'All dependencies resolve without console or network errors.', category: 'Architecture', order: 1 },
  { code: 'TS-002', name: 'Cookies & auth token handling', validationCriteria: 'Inspect session cookies and JWT storage with HttpOnly/SameSite rules.', expectedBehaviour: 'Auth persists cleanly on refresh and clears on logout.', category: 'Security', order: 2 },
  { code: 'TS-003', name: 'URL sharing across browsers', validationCriteria: 'Copy a deep link and open it in another browser session.', expectedBehaviour: 'Permitted users see the exact view; unauthenticated users redirect to login.', category: 'Navigation', order: 3 },
  { code: 'TS-004', name: 'Back button after logout', validationCriteria: 'Log out and press the browser Back button.', expectedBehaviour: 'Protected pages remain inaccessible and redirect to login.', category: 'Security', order: 4 },
  { code: 'TS-005', name: 'Session timeout behaviour', validationCriteria: 'Simulate expired JWT or idle session timeout.', expectedBehaviour: 'User is prompted to re-authenticate without silent data corruption.', category: 'Security', order: 5 },
  { code: 'TS-006', name: 'Data recovery after network hiccup', validationCriteria: 'Toggle offline/online or reload during form draft.', expectedBehaviour: 'Unsaved state or error toast notifies clearly with retry option.', category: 'Reliability', order: 6 },
  { code: 'TS-007', name: 'Page stability under rapid clicks', validationCriteria: 'Rapidly switch tabs, filters, and submit buttons.', expectedBehaviour: 'No duplicate submissions, crashes, or unhandled promise rejections.', category: 'Reliability', order: 7 },
  { code: 'TS-008', name: 'Responsive layout across resolutions (360px–1440px)', validationCriteria: 'Test at 360px, 390px, 768px, and 1440px viewports.', expectedBehaviour: 'No horizontal overflow, overlapping text, or clipped action buttons.', category: 'UI/UX', order: 8 },
  { code: 'TS-009', name: 'Cross-OS compatibility (Windows / macOS / Android / iOS)', validationCriteria: 'Verify core flows on desktop and mobile OS browsers.', expectedBehaviour: 'Fonts, scrollbars, and date pickers work consistently.', category: 'Compatibility', order: 9 },
  { code: 'TS-010', name: 'Cross-browser rendering (Chrome / Edge / Safari / Firefox)', validationCriteria: 'Open key screens across modern browsers.', expectedBehaviour: 'Layout, SVG icons, and flex/grid alignment remain intact.', category: 'Compatibility', order: 10 },
  { code: 'TS-011', name: 'Page load & API performance', validationCriteria: 'Measure list and dashboard load times with pagination.', expectedBehaviour: 'Initial render completes smoothly with loading skeletons.', category: 'Performance', order: 11 },
  { code: 'TS-012', name: 'Data duplication prevention', validationCriteria: 'Attempt double-click create or duplicate unique identifiers.', expectedBehaviour: 'Unique constraints and idempotent guards prevent duplicates.', category: 'Data Integrity', order: 12 },
  { code: 'TS-013', name: 'Insert (Create) validation & persistence', validationCriteria: 'Create a new record with valid inputs and reload.', expectedBehaviour: 'Record saves to MongoDB and appears immediately in lists.', category: 'CRUD', order: 13 },
  { code: 'TS-014', name: 'Update (Edit) persistence & audit trail', validationCriteria: 'Modify fields on an existing record and refresh.', expectedBehaviour: 'Updated values persist and audit log captures the change.', category: 'CRUD', order: 14 },
  { code: 'TS-015', name: 'Delete / Soft-delete verification', validationCriteria: 'Delete or archive a record and check active lists.', expectedBehaviour: 'Removed from active views while preserving audit/soft-delete integrity.', category: 'CRUD', order: 15 },
  { code: 'TS-016', name: 'Edit button state & permissions', validationCriteria: 'Check Edit action across permitted vs read-only roles.', expectedBehaviour: 'Enabled for authorized roles; hidden/disabled for read-only viewers.', category: 'Controls', order: 16 },
  { code: 'TS-017', name: 'Close / Cancel button behaviour', validationCriteria: 'Open modals/drawers and click Close or press Escape.', expectedBehaviour: 'Drawer closes cleanly without saving unintended changes.', category: 'Controls', order: 17 },
  { code: 'TS-018', name: 'Create / Add button feedback', validationCriteria: 'Click Create/Add and verify loading & success toast.', expectedBehaviour: 'Button disables while submitting and shows clear confirmation.', category: 'Controls', order: 18 },
  { code: 'TS-019', name: 'Blank form submit validation', validationCriteria: 'Submit forms with required fields left empty.', expectedBehaviour: 'Inline validation errors highlight missing fields; API rejects 400.', category: 'Validation', order: 19 },
  { code: 'TS-020', name: 'Spelling, copy & label accuracy', validationCriteria: 'Review headings, tooltips, empty states, and error messages.', expectedBehaviour: 'Clear, typo-free wording matching Illusory ERP terminology.', category: 'Content', order: 20 },
  { code: 'TS-021', name: 'Page design, contrast & dark/light theme', validationCriteria: 'Toggle dark and light themes across all screens.', expectedBehaviour: 'High-contrast text, crisp borders, and readable charts in both themes.', category: 'UI/UX', order: 21 },
];

export const ensureProjectModuleDefaults = async () => {
  // 1. ProjectConfig singleton
  let config = await ProjectConfig.findOne({ key: 'default' });
  if (!config) {
    config = await ProjectConfig.create({
      key: 'default',
      companies: ['Illusory Design Studios Pvt. Ltd.'],
      taskTypes: [
        { key: 'task', label: 'Task', color: '#6366f1' },
        { key: 'development', label: 'Development', color: '#3b82f6' },
        { key: 'design', label: 'Design', color: '#ec4899' },
        { key: 'bug', label: 'Bug', color: '#ef4444' },
        { key: 'revision', label: 'Revision', color: '#f59e0b' },
        { key: 'content', label: 'Content', color: '#10b981' },
        { key: 'other', label: 'Other', color: '#64748b' },
      ],
      priorities: [
        { key: 'low', label: 'Low', color: '#64748b' },
        { key: 'medium', label: 'Medium', color: '#3b82f6' },
        { key: 'high', label: 'High', color: '#f59e0b' },
        { key: 'urgent', label: 'Urgent', color: '#ef4444' },
      ],
      labels: [
        { name: 'Frontend', color: '#3b82f6' },
        { name: 'Backend', color: '#10b981' },
        { name: 'UI/UX', color: '#ec4899' },
        { name: 'Client Review', color: '#f59e0b' },
        { name: 'QA', color: '#8b5cf6' },
      ],
      issueTypes: ['bug', 'defect', 'client_feedback', 'risk'],
      issueSeverities: ['low', 'medium', 'high', 'critical'],
      projectCategories: ['Development', 'Design', 'Marketing', 'Other'],
      releasePlatforms: ['web', 'android', 'ios', 'backend', 'other'],
      isSample: true,
    });
  }

  // 2. Sample Workflows
  for (const wf of DEFAULT_WORKFLOWS) {
    await ProjectWorkflow.updateOne(
      { key: wf.key },
      { $setOnInsert: wf },
      { upsert: true }
    );
  }

  // 3. 21 Default Test Scenarios
  for (const ts of DEFAULT_TEST_SCENARIOS) {
    await TestScenario.updateOne(
      { code: ts.code },
      { $setOnInsert: { ...ts, isDefault: true, isSample: true, isActive: true } },
      { upsert: true }
    );
  }

  return config;
};

/**
 * Seeds ONLY 2 Demo Projects + 2 Demo Employees (isDemo: true).
 * Never touches or creates fake records for real staff/clients.
 */
export const ensureDemoProjectsAndTasks = async () => {
  await ensureProjectModuleDefaults();
  await ensureDemoTestEmployees();

  const [demo1, demo2] = await Promise.all([
    Employee.findOne({ employeeId: 'IDS-DEMO-001' }).lean(),
    Employee.findOne({ employeeId: 'IDS-DEMO-002' }).lean(),
  ]);
  if (!demo1 || !demo2) return;

  let demoClient = await Client.findOne({ name: 'Demo Studio Client (Sample)', isDeleted: false });
  if (!demoClient) {
    demoClient = await Client.create({
      name: 'Demo Studio Client (Sample)',
      companyName: 'Demo Studio Client (Sample)',
      status: 'active',
      isSample: true,
      isDemo: true,
      notes: 'Sample demo client for testing Project module workflows.',
    });
  }

  const devWf = await ProjectWorkflow.findOne({ key: 'development-default' });
  const designWf = await ProjectWorkflow.findOne({ key: 'design-default' });

  let proj1 = await Project.findOne({ projectSeries: 'DEMO1', isDeleted: false });
  if (!proj1) {
    proj1 = await Project.create({
      projectCode: 'PRJ-DEMO-001',
      name: 'Demo Web Platform (Test Project 1)',
      client: demoClient._id,
      description: 'Demo project in Strict workflow mode for testing Development workflow and releases.',
      type: 'website',
      category: 'Development',
      projectSeries: 'DEMO1',
      mode: 'strict',
      requirements: 'Responsive web portal with role-based access and QA checklist.',
      status: 'active',
      priority: 'high',
      projectManager: demo1._id,
      members: [
        { employee: demo1._id, roleInProject: 'Lead Developer', allocationPercent: 100 },
        { employee: demo2._id, roleInProject: 'QA & UI Engineer', allocationPercent: 50 },
      ],
      workflow: devWf?._id || null,
      isDemo: true,
    });

    await Task.create([
      {
        taskCode: 'DEMO1-0001',
        title: 'Demo: Set up responsive Kanban board',
        project: proj1._id,
        assignees: [demo1._id],
        reporter: demo1._id,
        status: 'active',
        priority: 'high',
        type: 'development',
        isDemo: true,
      },
      {
        taskCode: 'DEMO1-0002',
        title: 'Demo: Verify mobile drawer at 360px',
        project: proj1._id,
        assignees: [demo2._id],
        reporter: demo1._id,
        status: 'qa_round',
        priority: 'medium',
        type: 'design',
        isDemo: true,
      },
    ]);
  }

  let proj2 = await Project.findOne({ projectSeries: 'DEMO2', isDeleted: false });
  if (!proj2) {
    proj2 = await Project.create({
      projectCode: 'PRJ-DEMO-002',
      name: 'Demo Brand Identity (Test Project 2)',
      client: demoClient._id,
      description: 'Demo project in Free mode for testing Design workflow.',
      type: 'branding',
      category: 'Design',
      projectSeries: 'DEMO2',
      mode: 'free',
      requirements: 'Brand guidelines, typography system, and social kit.',
      status: 'planning',
      priority: 'medium',
      projectManager: demo2._id,
      members: [
        { employee: demo2._id, roleInProject: 'Brand Designer', allocationPercent: 100 },
      ],
      workflow: designWf?._id || null,
      isDemo: true,
    });
  }
};
