import { Employee } from '../models/Employee.js';
import { Department } from '../models/Department.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { applySubjectFilter, enforceMinGroupSize } from '../services/visibility.service.js';

export const getDashboardSummary = async (req, res, next) => {
  try {
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const visibleEmpFilter = await applySubjectFilter({ isDeleted: false }, '_id', req, 'dashboards');

    const [
      totalEmployees,
      activeEmployees,
      onNoticeEmployees,
      probationEmployees,
      newJoinersThisMonth,
      totalDepartments,
      rawDepartmentStats,
      rawStatusStats,
      recentJoiners,
    ] = await Promise.all([
      Employee.countDocuments({ ...visibleEmpFilter }),
      Employee.countDocuments({ ...visibleEmpFilter, status: 'active' }),
      Employee.countDocuments({ ...visibleEmpFilter, status: 'notice' }),
      Employee.countDocuments({ ...visibleEmpFilter, status: 'probation' }),
      Employee.countDocuments({
        ...visibleEmpFilter,
        'employment.dateOfJoining': { $gte: startOfMonth },
      }),
      Department.countDocuments({ isDeleted: false }),
      Employee.aggregate([
        { $match: visibleEmpFilter },
        {
          $group: {
            _id: '$employment.department',
            count: { $sum: 1 },
          },
        },
        {
          $lookup: {
            from: 'departments',
            localField: '_id',
            foreignField: '_id',
            as: 'department',
          },
        },
        { $unwind: '$department' },
        {
          $project: {
            departmentId: '$_id',
            name: '$department.name',
            code: '$department.code',
            count: 1,
          },
        },
        { $sort: { count: -1 } },
      ]),
      Employee.aggregate([
        { $match: visibleEmpFilter },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
          },
        },
      ]),
      Employee.find(visibleEmpFilter)
        .populate('employment.department', 'name code')
        .sort({ 'employment.dateOfJoining': -1 })
        .limit(5)
        .select('personal.firstName personal.lastName personal.photo employment.designation employment.department employment.dateOfJoining employeeId status'),
    ]);

    const departmentStats = await enforceMinGroupSize(rawDepartmentStats, 'count');
    const statusStats = await enforceMinGroupSize(
      rawStatusStats.map((s) => ({ status: s._id, count: s.count })),
      'count'
    );

    return sendSuccess(res, {
      metrics: {
        totalEmployees,
        activeEmployees,
        onNoticeEmployees,
        probationEmployees,
        newJoinersThisMonth,
        totalDepartments,
      },
      departmentDistribution: departmentStats,
      statusDistribution: statusStats,
      recentJoiners,
    });
  } catch (error) {
    next(error);
  }
};

