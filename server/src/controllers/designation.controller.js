import { Designation } from '../models/Designation.js';
import { Employee } from '../models/Employee.js';
import { sendSuccess, sendError } from '../utils/apiResponse.js';
import { logAudit } from '../middleware/audit.js';

const escapeRegex = (s) => String(s).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const listDesignations = async (req, res, next) => {
  try {
    const [designations, counts] = await Promise.all([
      Designation.find({ isDeleted: false })
        .populate('department', 'name code')
        .sort({ name: 1 })
        .lean(),
      Employee.aggregate([
        { $match: { isDeleted: false, 'employment.designation': { $nin: [null, ''] } } },
        { $group: { _id: { $toLower: '$employment.designation' }, count: { $sum: 1 } } },
      ]),
    ]);

    const countMap = new Map(counts.map((c) => [c._id, c.count]));
    const data = designations.map((d) => ({
      ...d,
      employeeCount: countMap.get(String(d.name).toLowerCase()) || 0,
    }));

    return sendSuccess(res, data, 'Designations retrieved successfully');
  } catch (error) {
    next(error);
  }
};

export const createDesignation = async (req, res, next) => {
  try {
    const { name, code, description, department, isDemo } = req.body;
    if (!name || !String(name).trim() || !code || !String(code).trim()) {
      return sendError(res, 'Designation name and code are required', 400);
    }

    const cleanName = String(name).trim();
    const cleanCode = String(code).trim().toUpperCase();

    const existing = await Designation.findOne({
      isDeleted: false,
      $or: [
        { code: cleanCode },
        { name: { $regex: `^${escapeRegex(cleanName)}$`, $options: 'i' } },
      ],
    });

    if (existing) {
      return sendError(res, 'A designation with this name or code already exists', 409);
    }

    const designation = await Designation.create({
      name: cleanName,
      code: cleanCode,
      description: description || '',
      department: department || null,
      isDemo: Boolean(isDemo),
    });

    await logAudit({
      req,
      action: 'CREATE_DESIGNATION',
      entity: 'Designation',
      entityId: designation._id,
      changes: req.body,
    });

    return sendSuccess(res, designation, 'Designation created successfully', 201);
  } catch (error) {
    next(error);
  }
};

export const updateDesignation = async (req, res, next) => {
  try {
    const { id } = req.params;
    const current = await Designation.findOne({ _id: id, isDeleted: false });
    if (!current) {
      return sendError(res, 'Designation not found', 404);
    }

    const cleanName = req.body.name !== undefined ? String(req.body.name).trim() : current.name;
    const cleanCode = req.body.code !== undefined ? String(req.body.code).trim().toUpperCase() : current.code;

    const duplicate = await Designation.findOne({
      _id: { $ne: id },
      isDeleted: false,
      $or: [
        { code: cleanCode },
        { name: { $regex: `^${escapeRegex(cleanName)}$`, $options: 'i' } },
      ],
    });
    if (duplicate) {
      return sendError(res, 'A designation with this name or code already exists', 409);
    }

    const updates = { ...req.body, name: cleanName, code: cleanCode };
    const designation = await Designation.findByIdAndUpdate(id, { $set: updates }, { new: true, runValidators: true })
      .populate('department', 'name code');

    await logAudit({
      req,
      action: 'UPDATE_DESIGNATION',
      entity: 'Designation',
      entityId: id,
      changes: updates,
    });

    return sendSuccess(res, designation, 'Designation updated successfully');
  } catch (error) {
    next(error);
  }
};

export const deleteDesignation = async (req, res, next) => {
  try {
    const { id } = req.params;
    const current = await Designation.findOne({ _id: id, isDeleted: false });
    if (!current) {
      return sendError(res, 'Designation not found', 404);
    }

    const linkedCount = await Employee.countDocuments({
      isDeleted: false,
      'employment.designation': { $regex: `^${escapeRegex(current.name)}$`, $options: 'i' },
    });

    if (linkedCount > 0 && req.query.force !== 'true' && !req.query.reassignTo) {
      return sendError(
        res,
        `Cannot delete designation: ${linkedCount} employee(s) are assigned to it. Use force=true or reassignTo.`,
        409,
        { linkedCount }
      );
    }

    if (linkedCount > 0) {
      await Employee.updateMany(
        { isDeleted: false, 'employment.designation': { $regex: `^${escapeRegex(current.name)}$`, $options: 'i' } },
        { $set: { 'employment.designation': req.query.reassignTo || '' } }
      );
    }

    await Designation.findByIdAndUpdate(id, { isDeleted: true });

    await logAudit({
      req,
      action: 'DELETE_DESIGNATION',
      entity: 'Designation',
      entityId: id,
      changes: { linkedCount, force: req.query.force === 'true', reassignTo: req.query.reassignTo || null },
    });

    return sendSuccess(res, null, 'Designation deleted successfully');
  } catch (error) {
    next(error);
  }
};
