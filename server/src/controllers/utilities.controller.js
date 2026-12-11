import { z } from 'zod';
import mongoose from 'mongoose';
import Announcement from '../models/Announcement.js';
import LibraryFolder from '../models/LibraryFolder.js';
import LibraryDocument from '../models/LibraryDocument.js';
import CompanyPolicy from '../models/CompanyPolicy.js';
import CompanyFaq from '../models/CompanyFaq.js';
import QuickLink from '../models/QuickLink.js';
import Holiday from '../models/Holiday.js';
import CriticalDate from '../models/CriticalDate.js';
import Employee from '../models/Employee.js';
import User from '../models/User.js';
import AttendancePolicy from '../models/AttendancePolicy.js';
import { sendSuccess, sendError } from '../utils/apiResponse.js';
import { logAudit } from '../middleware/audit.js';
import { notifyUser } from '../services/notification.service.js';
import {
  resolveViewer,
  buildPublicCard,
  getVisibilitySettings,
  getCoarseAvailabilityMap,
} from '../services/visibility.service.js';
import { createDocumentDownloadToken, verifyDocumentDownloadToken } from '../services/signedUrl.service.js';
import { sanitizeRichText, sanitizePlainText } from '../utils/sanitize.js';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const buildViewerContext = async (req) => resolveViewer(req);

const hasUtilitiesManagerAccess = (viewer, specificPerm = '') => {
  if (viewer.isSuperAdmin || viewer.roleKey === 'admin' || viewer.roleKey === 'hr') return true;
  if (specificPerm && viewer.permissions?.includes(specificPerm)) return true;
  return Boolean(viewer.permissions?.includes('utility.manage'));
};

const getAudienceFilter = async (viewer, reqUser) => {
  const now = new Date();
  const baseFilter = {
    $and: [
      { $or: [{ publishAt: null }, { publishAt: { $lte: now } }] },
      { $or: [{ expiresAt: null }, { expiresAt: { $gte: now } }] },
    ],
  };

  if (viewer.isSuperAdmin || viewer.roleKey === 'admin' || viewer.roleKey === 'hr') {
    return baseFilter;
  }

  const emp = viewer.employeeId ? await Employee.findById(viewer.employeeId).select('employment.department').lean() : null;
  const userDept = emp?.employment?.department || null;
  const roleId = reqUser?.role?._id || reqUser?.role || null;

  baseFilter.$and.push({
    $or: [
      { audience: 'all' },
      ...(userDept ? [{ audience: 'department', department: userDept }] : []),
      ...(roleId ? [{ audience: 'role', role: roleId }] : []),
      ...(viewer.employeeId ? [{ audience: 'selected', selectedEmployees: viewer.employeeId }] : []),
    ],
  });

  return baseFilter;
};

const canAccessDocOrFolder = (doc, viewer, empDept) => {
  if (viewer.isSuperAdmin || viewer.roleKey === 'admin') return true;
  const allowedRoles = doc.allowedRoles || [];
  const allowedDepts = (doc.allowedDepartments || []).map((d) => String(d._id || d));

  const roleOk = allowedRoles.length === 0 || allowedRoles.includes(viewer.roleKey);
  const deptOk = allowedDepts.length === 0 || (empDept && allowedDepts.includes(String(empDept)));

  return roleOk && deptOk;
};

const sanitizeAnnouncementResponse = (annDoc, viewer) => {
  const obj = typeof annDoc.toObject === 'function' ? annDoc.toObject() : { ...annDoc };
  const uid = String(viewer.userId || '');
  const hasRead = (obj.readReceipts || []).some((r) => String(r.user?._id || r.user) === uid);
  const hasAcknowledged = (obj.acknowledgements || []).some((a) => String(a.user?._id || a.user) === uid);

  const canSeeReceipts = viewer.isSuperAdmin || viewer.roleKey === 'hr';
  if (!canSeeReceipts) {
    delete obj.readReceipts;
    delete obj.acknowledgements;
  } else {
    obj.readCount = (obj.readReceipts || []).length;
    obj.acknowledgedCount = (obj.acknowledgements || []).length;
  }

  obj.hasRead = hasRead;
  obj.hasAcknowledged = hasAcknowledged;
  return obj;
};

// ===================== ANNOUNCEMENTS =====================

export const listUtilitiesAnnouncements = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    const filter = await getAudienceFilter(viewer, req.user);

    const { page = 1, limit = 20, search } = req.query;
    if (search) {
      const rx = { $regex: String(search).trim(), $options: 'i' };
      filter.$and.push({ $or: [{ title: rx }, { body: rx }] });
    }

    const p = Math.max(1, Number(page));
    const l = Math.min(50, Math.max(1, Number(limit)));

    const [rows, total] = await Promise.all([
      Announcement.find(filter)
        .populate('createdBy', 'email')
        .populate('department', 'name code')
        .populate('role', 'name key')
        .populate('readReceipts.employee', 'personal.firstName personal.lastName employeeId')
        .populate('acknowledgements.employee', 'personal.firstName personal.lastName employeeId')
        .sort({ pinned: -1, publishAt: -1, createdAt: -1 })
        .skip((p - 1) * l)
        .limit(l),
      Announcement.countDocuments(filter),
    ]);

    const announcements = rows.map((a) => sanitizeAnnouncementResponse(a, viewer));
    return sendSuccess(res, { announcements, pagination: { page: p, limit: l, total } });
  } catch (err) {
    next(err);
  }
};

export const createUtilitiesAnnouncement = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    if (!hasUtilitiesManagerAccess(viewer, 'announcement.manage') && !viewer.permissions?.includes('announcement.create')) {
      return sendError(res, 'Insufficient permissions to create announcement', 403);
    }

    const schema = z.object({
      title: z.string().min(2).max(200),
      body: z.string().min(2).max(20000),
      audience: z.enum(['all', 'department', 'role', 'selected']).default('all'),
      department: z.string().optional().nullable(),
      role: z.string().optional().nullable(),
      selectedEmployees: z.array(z.string()).optional().default([]),
      pinned: z.union([z.boolean(), z.string()]).optional().default(false),
      requiresAcknowledgement: z.union([z.boolean(), z.string()]).optional().default(false),
      publishAt: z.string().optional().nullable(),
      expiresAt: z.string().optional().nullable(),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return sendError(res, parsed.error.issues[0]?.message || 'Invalid announcement data', 400);

    const data = parsed.data;
    const files = (req.files || []).map((f) => ({
      url: f.path || f.secure_url || '',
      publicId: f.filename || f.public_id || '',
      fileName: f.originalname || 'attachment',
      mimeType: f.mimetype || '',
      bytes: f.size || 0,
    }));

    const ann = await Announcement.create({
      title: sanitizePlainText(data.title),
      body: sanitizeRichText(data.body),
      audience: data.audience,
      department: data.department || null,
      role: data.role || null,
      selectedEmployees: Array.isArray(data.selectedEmployees) ? data.selectedEmployees : [],
      pinned: data.pinned === true || data.pinned === 'true',
      requiresAcknowledgement: data.requiresAcknowledgement === true || data.requiresAcknowledgement === 'true',
      publishAt: data.publishAt ? new Date(data.publishAt) : new Date(),
      expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
      attachments: files,
      attachment: files[0] ? { url: files[0].url, publicId: files[0].publicId } : { url: '', publicId: '' },
      createdBy: req.user._id,
    });

    // Notify targeted audience cleanly
    let targetUserIds = [];
    if (data.audience === 'all') {
      const users = await User.find({ isActive: true }).select('_id').lean();
      targetUserIds = users.map((u) => u._id);
    } else if (data.audience === 'role' && data.role) {
      const users = await User.find({ role: data.role, isActive: true }).select('_id').lean();
      targetUserIds = users.map((u) => u._id);
    } else if (data.audience === 'department' && data.department) {
      const emps = await Employee.find({ 'employment.department': data.department, isDeleted: false }).select('_id').lean();
      const users = await User.find({ employee: { $in: emps.map((e) => e._id) }, isActive: true }).select('_id').lean();
      targetUserIds = users.map((u) => u._id);
    } else if (data.audience === 'selected' && data.selectedEmployees?.length) {
      const users = await User.find({ employee: { $in: data.selectedEmployees }, isActive: true }).select('_id').lean();
      targetUserIds = users.map((u) => u._id);
    }

    const previewMsg = sanitizePlainText(data.body).slice(0, 110);
    for (const uid of targetUserIds) {
      if (String(uid) !== String(req.user._id)) {
        await notifyUser({
          userId: uid,
          title: `Announcement: ${ann.title}`,
          message: previewMsg,
          link: '/utilities/announcements',
          type: 'announcement',
        });
      }
    }

    await logAudit({
      req,
      action: 'CREATE_ANNOUNCEMENT',
      entity: 'Announcement',
      entityId: ann._id,
      changes: { title: ann.title, audience: ann.audience },
    });

    return sendSuccess(res, sanitizeAnnouncementResponse(ann, viewer), 'Announcement published', 201);
  } catch (err) {
    next(err);
  }
};

export const markAnnouncementRead = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    const ann = await Announcement.findById(req.params.id);
    if (!ann) return sendError(res, 'Announcement not found', 404);

    // Ensure viewer is within audience
    const audienceFilter = await getAudienceFilter(viewer, req.user);
    const allowed = await Announcement.exists({ _id: ann._id, ...audienceFilter });
    if (!allowed) return sendError(res, 'Access denied to this announcement', 403);

    const already = (ann.readReceipts || []).some((r) => String(r.user) === String(req.user._id));
    if (!already) {
      ann.readReceipts.push({
        user: req.user._id,
        employee: viewer.employeeId || null,
        readAt: new Date(),
      });
      await ann.save();
    }

    return sendSuccess(res, sanitizeAnnouncementResponse(ann, viewer), 'Marked as read');
  } catch (err) {
    next(err);
  }
};

export const acknowledgeAnnouncement = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    const ann = await Announcement.findById(req.params.id);
    if (!ann) return sendError(res, 'Announcement not found', 404);

    const audienceFilter = await getAudienceFilter(viewer, req.user);
    const allowed = await Announcement.exists({ _id: ann._id, ...audienceFilter });
    if (!allowed) return sendError(res, 'Access denied to this announcement', 403);

    if (!(ann.readReceipts || []).some((r) => String(r.user) === String(req.user._id))) {
      ann.readReceipts.push({ user: req.user._id, employee: viewer.employeeId || null, readAt: new Date() });
    }
    if (!(ann.acknowledgements || []).some((a) => String(a.user) === String(req.user._id))) {
      ann.acknowledgements.push({ user: req.user._id, employee: viewer.employeeId || null, acknowledgedAt: new Date() });
    }
    await ann.save();

    return sendSuccess(res, sanitizeAnnouncementResponse(ann, viewer), 'Announcement acknowledged');
  } catch (err) {
    next(err);
  }
};

export const deleteUtilitiesAnnouncement = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    if (!hasUtilitiesManagerAccess(viewer, 'announcement.manage') && !viewer.permissions?.includes('announcement.create')) {
      return sendError(res, 'Forbidden', 403);
    }
    const deleted = await Announcement.findByIdAndDelete(req.params.id);
    if (!deleted) return sendError(res, 'Announcement not found', 404);
    return sendSuccess(res, null, 'Announcement deleted');
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/utilities/unread-count
export const getUtilitiesUnreadCount = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    const filter = await getAudienceFilter(viewer, req.user);

    const [unreadAnnouncements, pendingPolicies] = await Promise.all([
      Announcement.countDocuments({
        ...filter,
        'readReceipts.user': { $ne: req.user._id },
      }),
      viewer.employeeId
        ? CompanyPolicy.countDocuments({
            isPublished: true,
            requiresAcknowledgement: true,
            'acknowledgements.employee': { $ne: viewer.employeeId },
          })
        : 0,
    ]);

    return sendSuccess(res, { unreadAnnouncements, pendingPolicies });
  } catch (err) {
    next(err);
  }
};

// ===================== DOCUMENT LIBRARY =====================

export const listDocumentsAndFolders = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    const emp = viewer.employeeId ? await Employee.findById(viewer.employeeId).select('employment.department').lean() : null;
    const empDept = emp?.employment?.department || null;

    const { folder, category, search, formsOnly } = req.query;

    const folderQuery = { isArchived: false };
    const docQuery = { isArchived: false };
    if (folder) docQuery.folder = folder;
    if (category) {
      folderQuery.category = category;
      docQuery.category = category;
    }
    if (formsOnly === 'true') docQuery.isFormOrTemplate = true;
    if (search) {
      const rx = { $regex: String(search).trim(), $options: 'i' };
      docQuery.$or = [{ title: rx }, { description: rx }];
    }

    const [allFolders, allDocs] = await Promise.all([
      LibraryFolder.find(folderQuery).sort({ name: 1 }).lean(),
      LibraryDocument.find(docQuery).populate('folder', 'name').sort({ updatedAt: -1 }).lean(),
    ]);

    const visibleFolders = allFolders.filter((f) => canAccessDocOrFolder(f, viewer, empDept));
    const visibleDocs = allDocs
      .filter((d) => canAccessDocOrFolder(d, viewer, empDept))
      .map((d) => ({
        ...d,
        // Never leak raw Cloudinary URL directly without signed link check when restricted; expose safe metadata
        versions: (d.versions || []).map((v) => ({
          _id: v._id,
          version: v.version,
          fileName: v.fileName,
          mimeType: v.mimeType,
          bytes: v.bytes,
          changelog: v.changelog,
          uploadedAt: v.uploadedAt,
        })),
      }));

    return sendSuccess(res, { folders: visibleFolders, documents: visibleDocs });
  } catch (err) {
    next(err);
  }
};

export const createLibraryFolder = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    if (!hasUtilitiesManagerAccess(viewer, 'document.manage')) return sendError(res, 'Forbidden', 403);

    const { name, parent, category = 'other', allowedRoles = [], allowedDepartments = [] } = req.body;
    if (!name) return sendError(res, 'Folder name is required', 400);

    const folder = await LibraryFolder.create({
      name: sanitizePlainText(name),
      parent: parent || null,
      category,
      allowedRoles,
      allowedDepartments,
      createdBy: req.user._id,
    });

    return sendSuccess(res, folder, 'Folder created', 201);
  } catch (err) {
    next(err);
  }
};

export const uploadLibraryDocument = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    if (!hasUtilitiesManagerAccess(viewer, 'document.manage')) return sendError(res, 'Forbidden', 403);

    const {
      title,
      description = '',
      folder = null,
      category = 'other',
      allowedRoles = [],
      allowedDepartments = [],
      isFormOrTemplate = false,
      documentId = null,
      changelog = 'Initial upload',
      externalUrl = '',
    } = req.body;

    const file = req.file;
    const fileUrl = file?.path || file?.secure_url || externalUrl;
    if (!fileUrl) return sendError(res, 'File upload or document URL required', 400);

    const normalizedRoles = Array.isArray(allowedRoles)
      ? allowedRoles
      : typeof allowedRoles === 'string' && allowedRoles
      ? allowedRoles.split(',').map((s) => s.trim()).filter(Boolean)
      : [];
    const normalizedDepts = Array.isArray(allowedDepartments)
      ? allowedDepartments
      : typeof allowedDepartments === 'string' && allowedDepartments
      ? allowedDepartments.split(',').map((s) => s.trim()).filter(Boolean)
      : [];

    if (documentId) {
      const existing = await LibraryDocument.findById(documentId);
      if (!existing) return sendError(res, 'Document not found', 404);
      const nextVer = (existing.currentVersion || 1) + 1;
      existing.currentVersion = nextVer;
      existing.versions.push({
        version: nextVer,
        url: fileUrl,
        publicId: file?.filename || file?.public_id || '',
        resourceType: file?.mimetype === 'application/pdf' ? 'raw' : 'image',
        mimeType: file?.mimetype || '',
        fileName: file?.originalname || `${existing.title}-v${nextVer}`,
        bytes: file?.size || 0,
        changelog: sanitizePlainText(changelog),
        uploadedBy: req.user._id,
      });
      await existing.save();
      return sendSuccess(res, existing, `Uploaded version v${nextVer}`, 201);
    }

    if (!title) return sendError(res, 'Document title required', 400);
    const doc = await LibraryDocument.create({
      title: sanitizePlainText(title),
      description: sanitizePlainText(description),
      folder: folder || null,
      category,
      currentVersion: 1,
      versions: [
        {
          version: 1,
          url: fileUrl,
          publicId: file?.filename || file?.public_id || '',
          resourceType: file?.mimetype === 'application/pdf' ? 'raw' : 'image',
          mimeType: file?.mimetype || '',
          fileName: file?.originalname || sanitizePlainText(title),
          bytes: file?.size || 0,
          changelog: sanitizePlainText(changelog),
          uploadedBy: req.user._id,
        },
      ],
      allowedRoles: normalizedRoles,
      allowedDepartments: normalizedDepts,
      isFormOrTemplate: isFormOrTemplate === true || isFormOrTemplate === 'true',
      createdBy: req.user._id,
    });

    return sendSuccess(res, doc, 'Document uploaded', 201);
  } catch (err) {
    next(err);
  }
};

// POST /api/v1/utilities/documents/:id/signed-url
export const getSignedDocumentLink = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    const emp = viewer.employeeId ? await Employee.findById(viewer.employeeId).select('employment.department').lean() : null;
    const empDept = emp?.employment?.department || null;

    const doc = await LibraryDocument.findById(req.params.id).lean();
    if (!doc || doc.isArchived) return sendError(res, 'Document not found', 404);

    if (!canAccessDocOrFolder(doc, viewer, empDept)) {
      return sendError(res, 'You do not have permission to download this document', 403);
    }

    const version = Number(req.body?.version || req.query?.version || doc.currentVersion || 1);
    const ttl = Math.min(900, Math.max(30, Number(req.body?.ttlSeconds || 300)));
    const { token, expiresAt } = createDocumentDownloadToken({
      documentId: doc._id,
      version,
      userId: req.user._id,
      ttlSeconds: ttl,
    });

    return sendSuccess(res, {
      downloadPath: `/api/v1/utilities/documents/${doc._id}/download?token=${encodeURIComponent(token)}`,
      token,
      expiresAt,
      version,
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/utilities/documents/:id/download?token=...
export const downloadDocumentWithSignedToken = async (req, res, next) => {
  try {
    const { token } = req.query;
    const verification = verifyDocumentDownloadToken(token);
    if (!verification.valid) {
      return sendError(res, verification.reason, verification.expired ? 410 : 403);
    }

    const { payload } = verification;
    if (String(payload.docId) !== String(req.params.id)) {
      return sendError(res, 'Signed token does not match document', 403);
    }
    if (String(payload.uid) !== String(req.user._id)) {
      return sendError(res, 'Signed token belongs to another user', 403);
    }

    const viewer = await buildViewerContext(req);
    const emp = viewer.employeeId ? await Employee.findById(viewer.employeeId).select('employment.department').lean() : null;
    const doc = await LibraryDocument.findById(req.params.id).lean();
    if (!doc || doc.isArchived) return sendError(res, 'Document not found', 404);

    if (!canAccessDocOrFolder(doc, viewer, emp?.employment?.department)) {
      return sendError(res, 'Document access denied', 403);
    }

    const versionObj =
      (doc.versions || []).find((v) => v.version === Number(payload.ver)) ||
      (doc.versions || [])[(doc.versions || []).length - 1];

    if (!versionObj) return sendError(res, 'Document file version not found', 404);

    return sendSuccess(res, {
      fileName: versionObj.fileName,
      mimeType: versionObj.mimeType,
      version: versionObj.version,
      url: versionObj.url,
    }, 'Download verified');
  } catch (err) {
    next(err);
  }
};

// ===================== POLICY HUB =====================

export const listCompanyPolicies = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    const policies = await CompanyPolicy.find({ isPublished: true }).sort({ effectiveDate: -1, createdAt: -1 }).lean();

    const empIdStr = viewer.employeeId ? String(viewer.employeeId) : '';
    const isAdminOrHr = viewer.isSuperAdmin || viewer.roleKey === 'hr' || viewer.permissions?.includes('policy.manage');

    const result = policies.map((p) => {
      const ack = empIdStr
        ? (p.acknowledgements || []).find((a) => String(a.employee) === empIdStr && a.version === p.version)
        : null;
      const copy = {
        ...p,
        acknowledgedByMe: Boolean(ack),
        myAcknowledgedAt: ack?.acknowledgedAt || null,
      };
      if (!isAdminOrHr) {
        delete copy.acknowledgements;
      } else {
        copy.acknowledgedCount = (p.acknowledgements || []).filter((a) => a.version === p.version).length;
      }
      return copy;
    });

    return sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
};

export const createCompanyPolicy = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    if (!hasUtilitiesManagerAccess(viewer, 'policy.manage')) return sendError(res, 'Forbidden', 403);

    const { title, code, category = 'HR', version = '1.0', effectiveDate, summary = '', content = '', requiresAcknowledgement = true, isSample = false } = req.body;
    if (!title || !code) return sendError(res, 'Title and unique policy code are required', 400);

    const file = req.file;
    const policy = await CompanyPolicy.create({
      title: sanitizePlainText(title),
      code: sanitizePlainText(code).toUpperCase(),
      category: sanitizePlainText(category),
      version: sanitizePlainText(version),
      effectiveDate: effectiveDate ? new Date(effectiveDate) : new Date(),
      summary: sanitizePlainText(summary),
      content: sanitizeRichText(content),
      attachmentUrl: file?.path || file?.secure_url || '',
      attachmentPublicId: file?.filename || file?.public_id || '',
      attachmentName: file?.originalname || '',
      isSample: isSample === true || isSample === 'true',
      requiresAcknowledgement: requiresAcknowledgement !== false && requiresAcknowledgement !== 'false',
      createdBy: req.user._id,
    });

    return sendSuccess(res, policy, 'Policy created', 201);
  } catch (err) {
    next(err);
  }
};

export const acknowledgeCompanyPolicy = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    if (!viewer.employeeId) return sendError(res, 'Employee record required to acknowledge policy', 400);

    const policy = await CompanyPolicy.findById(req.params.id);
    if (!policy) return sendError(res, 'Policy not found', 404);

    const existing = (policy.acknowledgements || []).find(
      (a) => String(a.employee) === String(viewer.employeeId) && a.version === policy.version
    );
    if (!existing) {
      policy.acknowledgements.push({
        employee: viewer.employeeId,
        user: req.user._id,
        version: policy.version,
        acknowledgedAt: new Date(),
      });
      await policy.save();
    }

    await logAudit({
      req,
      action: 'ACKNOWLEDGE_POLICY',
      entity: 'CompanyPolicy',
      entityId: policy._id,
      changes: { code: policy.code, version: policy.version },
    });

    return sendSuccess(
      res,
      { policyId: policy._id, version: policy.version, acknowledgedByMe: true, acknowledgedAt: existing?.acknowledgedAt || new Date() },
      'Policy acknowledged'
    );
  } catch (err) {
    next(err);
  }
};

export const getPolicyAcknowledgementReport = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    if (!hasUtilitiesManagerAccess(viewer, 'policy.manage')) return sendError(res, 'Forbidden', 403);

    const policy = await CompanyPolicy.findById(req.params.id).lean();
    if (!policy) return sendError(res, 'Policy not found', 404);

    const empFilter = { status: 'active', isDeleted: false };
    if (!viewer.isSuperAdmin) empFilter.isProtected = { $ne: true };
    const employees = await Employee.find(empFilter)
      .select('employeeId personal.firstName personal.lastName employment.designation')
      .lean();

    const ackMap = new Map(
      (policy.acknowledgements || [])
        .filter((a) => a.version === policy.version)
        .map((a) => [String(a.employee), a.acknowledgedAt])
    );

    const rows = employees.map((e) => ({
      employee: e,
      acknowledged: ackMap.has(String(e._id)),
      acknowledgedAt: ackMap.get(String(e._id)) || null,
    }));

    return sendSuccess(res, {
      policy: { _id: policy._id, title: policy.title, code: policy.code, version: policy.version },
      totalStaff: rows.length,
      acknowledgedCount: rows.filter((r) => r.acknowledged).length,
      pendingCount: rows.filter((r) => !r.acknowledged).length,
      rows,
    });
  } catch (err) {
    next(err);
  }
};

export const sendPolicyPendingReminders = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    if (!hasUtilitiesManagerAccess(viewer, 'policy.manage')) return sendError(res, 'Forbidden', 403);

    const preview = req.query.preview === 'true' || req.body?.preview === true;
    const attPolicy = await AttendancePolicy.findOne({ isActive: true }).lean();
    const automationEnabled = Boolean(attPolicy?.automationEnabled);

    const policy = await CompanyPolicy.findById(req.params.id).lean();
    if (!policy) return sendError(res, 'Policy not found', 404);

    const ackEmpIds = (policy.acknowledgements || [])
      .filter((a) => a.version === policy.version)
      .map((a) => a.employee);

    const pendingEmps = await Employee.find({
      status: 'active',
      isDeleted: false,
      _id: { $nin: ackEmpIds },
    })
      .select('_id')
      .lean();

    if (!automationEnabled && !preview) {
      return sendSuccess(
        res,
        {
          executed: false,
          automationEnabled: false,
          pendingCount: pendingEmps.length,
          blockedReason: 'Automation is OFF (automationEnabled: false). Reminders blocked.',
        },
        'Automation is OFF — reminders blocked'
      );
    }

    if (preview) {
      return sendSuccess(res, {
        executed: false,
        preview: true,
        automationEnabled,
        pendingCount: pendingEmps.length,
      });
    }

    const pendingUsers = await User.find({ employee: { $in: pendingEmps.map((e) => e._id) }, isActive: true })
      .select('_id')
      .lean();
    for (const u of pendingUsers) {
      await notifyUser({
        userId: u._id,
        title: `Policy Acknowledgement Pending: ${policy.title}`,
        message: `Please read and acknowledge policy v${policy.version} in Utilities → Policy Hub.`,
        link: '/utilities/policies',
        type: 'policy',
      });
    }

    await CompanyPolicy.findByIdAndUpdate(policy._id, { $set: { reminderSentAt: new Date() } });
    return sendSuccess(res, { executed: true, notifiedCount: pendingUsers.length }, 'Policy reminders sent');
  } catch (err) {
    next(err);
  }
};

// ===================== CALENDAR (HOLIDAYS, EVENTS, DAY/MONTH CELEBRATIONS) =====================

export const getUtilitiesCalendar = async (req, res, next) => {
  try {
    const year = Number(req.query.year) || new Date().getFullYear();
    const yearStart = new Date(Date.UTC(year, 0, 1));
    const yearEnd = new Date(Date.UTC(year, 11, 31, 23, 59, 59));

    const [holidays, events, employees] = await Promise.all([
      Holiday.find({ isActive: { $ne: false }, date: { $gte: yearStart, $lte: yearEnd } }).sort({ date: 1 }).lean(),
      CriticalDate.find({ isActive: { $ne: false }, targetDate: { $gte: yearStart, $lte: yearEnd } }).sort({ targetDate: 1 }).lean(),
      Employee.find({
        $or: [
          { status: { $in: ['active', 'probation'] } },
          { 'employment.status': { $in: ['active', 'probation'] } },
        ],
        isDeleted: { $ne: true },
      })
        .select('employeeId personal.firstName personal.lastName personal.dob personal.photo employment.designation employment.dateOfJoining isProtected')
        .lean(),
    ]);

    // Celebrations expose DAY and MONTH ONLY (never birth year)
    const birthdays = [];
    const anniversaries = [];

    for (const emp of employees) {
      const name = `${emp.personal?.firstName || ''} ${emp.personal?.lastName || ''}`.trim();
      if (emp.personal?.dob) {
        const dob = new Date(new Date(emp.personal.dob).getTime() + IST_OFFSET_MS);
        birthdays.push({
          employeeId: emp.employeeId,
          _id: emp._id,
          name,
          designation: emp.employment?.designation || '',
          photo: emp.personal?.photo || '',
          month: dob.getUTCMonth() + 1,
          day: dob.getUTCDate(),
        });
      }
      if (emp.employment?.dateOfJoining) {
        const doj = new Date(new Date(emp.employment.dateOfJoining).getTime() + IST_OFFSET_MS);
        anniversaries.push({
          employeeId: emp.employeeId,
          _id: emp._id,
          name,
          designation: emp.employment?.designation || '',
          photo: emp.personal?.photo || '',
          month: doj.getUTCMonth() + 1,
          day: doj.getUTCDate(),
        });
      }
    }

    return sendSuccess(res, { year, holidays, events, birthdays, anniversaries });
  } catch (err) {
    next(err);
  }
};

export const createCalendarEvent = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    if (!hasUtilitiesManagerAccess(viewer, 'calendar.manage')) return sendError(res, 'Forbidden', 403);

    const { title, description = '', category = 'other', targetDate, isRecurringYearly = false } = req.body;
    if (!title || !targetDate) return sendError(res, 'Title and target date required', 400);

    const ev = await CriticalDate.create({
      title: sanitizePlainText(title),
      description: sanitizePlainText(description),
      category,
      targetDate: new Date(targetDate),
      isRecurringYearly: Boolean(isRecurringYearly),
      createdBy: req.user._id,
    });

    return sendSuccess(res, ev, 'Company calendar event added', 201);
  } catch (err) {
    next(err);
  }
};

// ===================== FAQs, QUICK LINKS & DIRECTORY =====================

export const listFaqsAndQuickLinks = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    const { q, category } = req.query;

    const faqQuery = { isPublished: true };
    if (category) faqQuery.category = category;
    if (q) {
      const rx = { $regex: String(q).trim(), $options: 'i' };
      faqQuery.$or = [{ question: rx }, { answer: rx }, { category: rx }];
    }

    const [faqs, allLinks] = await Promise.all([
      CompanyFaq.find(faqQuery).sort({ order: 1, createdAt: 1 }).lean(),
      QuickLink.find({ isActive: true }).sort({ order: 1, createdAt: 1 }).lean(),
    ]);

    const quickLinks = allLinks.filter(
      (l) => !l.allowedRoles?.length || viewer.isSuperAdmin || l.allowedRoles.includes(viewer.roleKey)
    );

    return sendSuccess(res, { faqs, quickLinks });
  } catch (err) {
    next(err);
  }
};

export const createFaq = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    if (!hasUtilitiesManagerAccess(viewer, 'faq.manage')) return sendError(res, 'Forbidden', 403);

    const { question, answer, category = 'General', order = 0 } = req.body;
    if (!question || !answer) return sendError(res, 'Question and answer required', 400);

    const faq = await CompanyFaq.create({
      question: sanitizePlainText(question),
      answer: sanitizeRichText(answer),
      category: sanitizePlainText(category),
      order: Number(order || 0),
      createdBy: req.user._id,
    });
    return sendSuccess(res, faq, 'FAQ created', 201);
  } catch (err) {
    next(err);
  }
};

export const createQuickLink = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    if (!hasUtilitiesManagerAccess(viewer, 'calendar.manage')) return sendError(res, 'Forbidden', 403);

    const { title, url, description = '', category = 'Tools', allowedRoles = [] } = req.body;
    if (!title || !url) return sendError(res, 'Title and URL required', 400);

    const link = await QuickLink.create({
      title: sanitizePlainText(title),
      url: String(url).trim(),
      description: sanitizePlainText(description),
      category: sanitizePlainText(category),
      allowedRoles,
      createdBy: req.user._id,
    });
    return sendSuccess(res, link, 'Quick link added', 201);
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/utilities/directory -> STRICTLY public cards via visibility.service.js
export const getUtilitiesDirectory = async (req, res, next) => {
  try {
    const viewer = await buildViewerContext(req);
    const settings = await getVisibilitySettings();
    const { search = '', department } = req.query;

    const query = { isDeleted: false, status: 'active' };
    if (department) query['employment.department'] = department;
    if (search) {
      const rx = { $regex: String(search).trim(), $options: 'i' };
      query.$or = [
        { 'personal.firstName': rx },
        { 'personal.lastName': rx },
        { 'employment.designation': rx },
      ];
    }

    const employees = await Employee.find(query)
      .populate('employment.department', 'name code')
      .populate('employment.reportingManager', 'personal.firstName personal.lastName')
      .sort({ 'personal.firstName': 1 })
      .limit(100)
      .lean();

    const availMap = settings.showAvailabilityStatus
      ? await getCoarseAvailabilityMap(employees.map((e) => e._id))
      : new Map();

    const cards = [];
    for (const emp of employees) {
      const empUser = await User.findOne({ employee: emp._id }).populate('role', 'key').lean();
      const isProtected = Boolean(emp.isProtected) || empUser?.role?.key === 'super_admin';
      const card = await buildPublicCard(
        emp,
        settings,
        isProtected && !viewer.isSuperAdmin ? null : availMap.get(String(emp._id)),
        isProtected && !viewer.isSuperAdmin
      );
      cards.push(card);
    }

    return sendSuccess(res, cards);
  } catch (err) {
    next(err);
  }
};

export default {
  listUtilitiesAnnouncements,
  createUtilitiesAnnouncement,
  markAnnouncementRead,
  acknowledgeAnnouncement,
  deleteUtilitiesAnnouncement,
  getUtilitiesUnreadCount,
  listDocumentsAndFolders,
  createLibraryFolder,
  uploadLibraryDocument,
  getSignedDocumentLink,
  downloadDocumentWithSignedToken,
  listCompanyPolicies,
  createCompanyPolicy,
  acknowledgeCompanyPolicy,
  getPolicyAcknowledgementReport,
  sendPolicyPendingReminders,
  getUtilitiesCalendar,
  createCalendarEvent,
  listFaqsAndQuickLinks,
  createFaq,
  createQuickLink,
  getUtilitiesDirectory,
};
