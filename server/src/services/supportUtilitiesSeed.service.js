import Role from '../models/Role.js';
import { ROLE_PERMISSIONS } from '../config/modules.js';
import SupportSettings, { DEFAULT_SUPPORT_CATEGORIES } from '../models/SupportSettings.js';
import CompanyPolicy from '../models/CompanyPolicy.js';
import CompanyFaq from '../models/CompanyFaq.js';
import KnowledgeArticle from '../models/KnowledgeArticle.js';
import MeetingRoom from '../models/MeetingRoom.js';
import QuickLink from '../models/QuickLink.js';
import Employee from '../models/Employee.js';
import User from '../models/User.js';
import Department from '../models/Department.js';
import Shift from '../models/Shift.js';
import { invalidateHierarchyCache } from './visibility.service.js';

/**
 * Syncs ROLE_PERMISSIONS onto Role documents idempotently (merges new keys without wiping custom ones).
 */
export const syncRolePermissionsCatalog = async () => {
  for (const [key, perms] of Object.entries(ROLE_PERMISSIONS)) {
    if (!Array.isArray(perms) || perms.includes('*')) continue;
    if (key === 'sales') {
      await Role.updateOne(
        { key },
        {
          $setOnInsert: {
            name: 'Sales Executive',
            key: 'sales',
            description: 'Sales team access to own leads, contacts, accounts, deals, activities, and quotations',
            isSystem: true,
          },
          $addToSet: { permissions: { $each: perms } },
        },
        { upsert: true }
      );
    } else {
      await Role.updateOne(
        { key },
        { $addToSet: { permissions: { $each: perms } } }
      );
    }
  }
};

/**
 * Seeds ONLY non-employee reference items:
 * - Default SupportSettings categories & SLA config
 * - 1 sample Policy entry (Attendance and Leave Rule Book, marked isSample: true)
 * - Sample FAQs & KB help articles
 * - Default Studio Meeting Rooms & Quick Links
 * Does NOT seed any real employee tickets, announcements, or meetings.
 */
export const seedSupportUtilitiesSamples = async () => {
  // 1. Default Support Settings
  const existingSettings = await SupportSettings.findOne({ key: 'default' });
  if (!existingSettings) {
    await SupportSettings.create({
      key: 'default',
      categories: DEFAULT_SUPPORT_CATEGORIES,
    });
  }

  // 2. Sample Policy Entry (Attendance & Leave Rule Book — HR to upload final signed PDF)
  const existingPolicy = await CompanyPolicy.findOne({ code: 'IDS-POL-ATTENDANCE-01' });
  if (!existingPolicy) {
    await CompanyPolicy.create({
      title: 'Attendance and Leave Rule Book (Sample — Confirm with HR)',
      code: 'IDS-POL-ATTENDANCE-01',
      category: 'Attendance & Leave',
      version: '1.0',
      effectiveDate: new Date('2026-01-01T00:00:00Z'),
      summary:
        'Standard studio working hours (07 hr 45 min policy hours, 10:00 AM–6:45 PM IST), mandatory break punching, late clock-in reason workflow, remote work, and annual leave guidelines.',
      content:
        '<h3>Attendance & Leave Rule Book (Sample Placeholder)</h3><p>HR should upload the signed official company policy document here. Studio shift runs 10:00 AM – 6:45 PM IST (07 hr 45 min net work hours excluding break). Mandatory break punching and late reason reporting apply from 10:01 AM IST onwards.</p>',
      isSample: true,
      requiresAcknowledgement: true,
      isPublished: true,
    });
  }

  // 3. Sample FAQs
  const faqCount = await CompanyFaq.countDocuments();
  if (faqCount === 0) {
    await CompanyFaq.insertMany([
      {
        question: 'How do I punch Break In and Break Out daily?',
        answer: '<p>From your Home dashboard Attendance card, click <strong>Break In</strong> when stepping out and <strong>Break Out</strong> once you return.</p>',
        category: 'Attendance',
        order: 1,
        isSample: true,
      },
      {
        question: 'What happens if I clock in at or after 10:01 AM IST?',
        answer: '<p>You will be prompted to select a late reason category and optional explanation before your clock-in timestamp is saved.</p>',
        category: 'Attendance',
        order: 2,
        isSample: true,
      },
      {
        question: 'Who should I raise an IT software or asset ticket to?',
        answer: '<p>Go to <strong>Support → Raise a Ticket</strong> and choose <strong>IT or access</strong>, <strong>Software or tools</strong>, or <strong>Assets</strong>. It routes automatically to IT Admin.</p>',
        category: 'Support & IT',
        order: 3,
        isSample: true,
      },
    ]);
  }

  // 4. Sample KB Articles (linked from Support Raise Ticket screen)
  const kbCount = await KnowledgeArticle.countDocuments();
  if (kbCount === 0) {
    await KnowledgeArticle.insertMany([
      {
        title: 'Fixing a Missed Clock-Out or Break Punch',
        slug: 'fixing-missed-clock-out-or-break-punch',
        category: 'Attendance issue',
        summary: 'Use Log Regularization in People & HR before raising an attendance support ticket.',
        body: '<p>Go to <strong>People & HR → Apply Log Regularization</strong>, select the date, and submit your corrected clock-out or break time for manager/HR approval.</p>',
        tags: ['attendance', 'regularization', 'punch', 'clock out'],
        isSample: true,
      },
      {
        title: 'Requesting Software Licenses or Studio Hardware',
        slug: 'requesting-software-licenses-or-hardware',
        category: 'Software or tools',
        summary: 'How to request Adobe Creative Cloud, Figma seats, or hardware accessories.',
        body: '<p>Select <strong>Software or tools</strong> or <strong>Assets</strong> in Support and specify the tool name, project need, and urgency.</p>',
        tags: ['software', 'figma', 'license', 'it', 'hardware', 'assets'],
        isSample: true,
      },
    ]);
  }

  // 5. Default Meeting Rooms
  const roomCount = await MeetingRoom.countDocuments();
  if (roomCount === 0) {
    await MeetingRoom.insertMany([
      {
        name: 'Boardroom Alpha',
        code: 'ROOM-ALPHA',
        capacity: 12,
        location: 'Studio Floor — Zone A',
        amenities: ['4K Display', 'Video Conferencing', 'Whiteboard'],
        requiresApproval: false,
      },
      {
        name: 'Design Pod Studio',
        code: 'POD-DESIGN',
        capacity: 6,
        location: 'Studio Floor — Creative Wing',
        amenities: ['Smart TV', 'Apple TV'],
        requiresApproval: false,
      },
    ]);
  }

  // 6. Default Quick Links
  const linkCount = await QuickLink.countDocuments();
  if (linkCount === 0) {
    await QuickLink.insertMany([
      {
        title: 'My Profile & Visibility',
        url: '/my-profile',
        description: 'View who can see your data and manage devices',
        category: 'Self Service',
        order: 1,
      },
      {
        title: 'Raise IT / HR Ticket',
        url: '/support',
        description: 'Get fast help from HR or IT Admin',
        category: 'Helpdesk',
        order: 2,
      },
    ]);
  }
};

export const ensureDemoTestEmployees = async () => {
  const [empRole, dept, defaultShift, hrEmp] = await Promise.all([
    Role.findOne({ key: 'employee' }),
    Department.findOne({ isDeleted: false }),
    Shift.findOne({ isDefault: true }),
    Employee.findOne({ 'personal.officialEmail': 'hr@illusorydesignstudios.com', isDeleted: false }),
  ]);
  if (!empRole || !dept) return [];

  const demoDefs = [
    {
      employeeId: 'IDS-DEMO-001',
      firstName: 'Test',
      lastName: 'Employee 1',
      email: 'test.employee1@illusorydesignstudios.com',
      phone: '9000000001',
      designation: 'QA & Product Tester',
      remoteWorkAllowed: true,
    },
    {
      employeeId: 'IDS-DEMO-002',
      firstName: 'Test',
      lastName: 'Employee 2',
      email: 'test.employee2@illusorydesignstudios.com',
      phone: '9000000002',
      designation: 'Studio Tester',
      remoteWorkAllowed: false,
    },
  ];

  const passHash = await User.hashPassword('DemoTest@12345');
  const results = [];

  for (const d of demoDefs) {
    let emp = await Employee.findOne({ employeeId: d.employeeId });
    if (!emp) {
      emp = await Employee.create({
        employeeId: d.employeeId,
        isDemo: true,
        status: 'active',
        personal: {
          firstName: d.firstName,
          lastName: d.lastName,
          phone: d.phone,
          officialEmail: d.email,
        },
        employment: {
          department: dept._id,
          designation: d.designation,
          shift: defaultShift?._id || null,
          reportingManager: hrEmp?._id || null,
          attendanceTracked: true,
          remoteWorkAllowed: d.remoteWorkAllowed,
        },
      });
    }

    let user = await User.findOne({ email: d.email });
    if (!user) {
      user = await User.create({
        email: d.email,
        passwordHash: passHash,
        role: empRole._id,
        employee: emp._id,
        isActive: true,
        mustChangePassword: false,
        privacyNoticeAcceptedAt: new Date(),
      });
    } else if (String(user.employee) !== String(emp._id)) {
      user.employee = emp._id;
      await user.save();
    }
    results.push({ employeeId: emp.employeeId, name: `${d.firstName} ${d.lastName}`, email: d.email });
  }

  await invalidateHierarchyCache();
  return results;
};

export default {
  syncRolePermissionsCatalog,
  seedSupportUtilitiesSamples,
  ensureDemoTestEmployees,
};
