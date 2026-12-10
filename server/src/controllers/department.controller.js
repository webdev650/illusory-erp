import { Department } from '../models/Department.js';
import { Employee } from '../models/Employee.js';
import { sendSuccess, sendError } from '../utils/apiResponse.js';
import { logAudit } from '../middleware/audit.js';

const escapeRegex = (s) => String(s).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const listDepartments = async (req, res, next) => {
  try {
    const [departments, counts] = await Promise.all([
      Department.find({ isDeleted: false })
        .populate('head', 'personal.firstName personal.lastName employeeId')
        .sort({ name: 1 })
        .lean(),
      Employee.aggregate([
        { $match: { isDeleted: false, 'employment.department': { $ne: null } } },
        { $group: { _id: '$employment.department', count: { $sum: 1 } } },
      ]),
    ]);

    const countMap = new Map(counts.map((c) => [String(c._id), c.count]));
    const data = departments.map((d) => ({
      ...d,
      employeeCount: countMap.get(String(d._id)) || 0,
    }));

    return sendSuccess(res, data, 'Departments retrieved successfully');
  } catch (error) {
    next(error);
  }
};

export const createDepartment = async (req, res, next) => {
  try {
    const { name, code, description, head } = req.body;
    const cleanName = String(name || '').trim();
    const cleanCode = String(code || '').trim().toUpperCase();

    const existing = await Department.findOne({
      $or: [{ code: cleanCode }, { name: { $regex: `^${escapeRegex(cleanName)}$`, $options: 'i' } }],
      isDeleted: false,
    });

    if (existing) {
      return sendError(res, 'A department with this name or code already exists', 409);
    }

    const department = await Department.create({
      name: cleanName,
      code: cleanCode,
      description,
      head: head || null,
    });

    await logAudit({
      req,
      action: 'CREATE_DEPARTMENT',
      entity: 'Department',
      entityId: department._id,
      changes: req.body,
    });

    return sendSuccess(res, department, 'Department created successfully', 201);
  } catch (error) {
    next(error);
  }
};

export const updateDepartment = async (req, res, next) => {
  try {
    const { id } = req.params;
    const current = await Department.findOne({ _id: id, isDeleted: false });
    if (!current) {
      return sendError(res, 'Department not found', 404);
    }

    const cleanName = req.body.name !== undefined ? String(req.body.name).trim() : current.name;
    const cleanCode = req.body.code !== undefined ? String(req.body.code).trim().toUpperCase() : current.code;

    const duplicate = await Department.findOne({
      _id: { $ne: id },
      isDeleted: false,
      $or: [{ code: cleanCode }, { name: { $regex: `^${escapeRegex(cleanName)}$`, $options: 'i' } }],
    });
    if (duplicate) {
      return sendError(res, 'A department with this name or code already exists', 409);
    }

    const department = await Department.findOneAndUpdate(
      { _id: id, isDeleted: false },
      { $set: { ...req.body, name: cleanName, code: cleanCode } },
      { new: true, runValidators: true }
    ).populate('head', 'personal.firstName personal.lastName employeeId');

    await logAudit({
      req,
      action: 'UPDATE_DEPARTMENT',
      entity: 'Department',
      entityId: id,
      changes: req.body,
    });

    return sendSuccess(res, department, 'Department updated successfully');
  } catch (error) {
    next(error);
  }
};

export const deleteDepartment = async (req, res, next) => {
  try {
    const { id } = req.params;
    const current = await Department.findOne({ _id: id, isDeleted: false });
    if (!current) {
      return sendError(res, 'Department not found', 404);
    }

    const linkedCount = await Employee.countDocuments({
      'employment.department': id,
      isDeleted: false,
    });

    if (linkedCount > 0 && req.query.force !== 'true' && !req.query.reassignTo) {
      return sendError(
        res,
        `Cannot delete department: ${linkedCount} employee(s) are assigned to it. Use force=true or reassignTo.`,
        409,
        { linkedCount }
      );
    }

    if (linkedCount > 0) {
      await Employee.updateMany(
        { 'employment.department': id, isDeleted: false },
        { $set: { 'employment.department': req.query.reassignTo || null } }
      );
    }

    const department = await Department.findByIdAndUpdate(
      id,
      { isDeleted: true },
      { new: true }
    );

    await logAudit({
      req,
      action: 'DELETE_DEPARTMENT',
      entity: 'Department',
      entityId: id,
    });

    return sendSuccess(res, null, 'Department deleted successfully');
  } catch (error) {
    next(error);
  }
};

