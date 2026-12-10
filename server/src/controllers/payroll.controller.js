import PDFDocument from 'pdfkit';
import { SalaryStructure } from '../models/SalaryStructure.js';
import { EmployeeSalary } from '../models/EmployeeSalary.js';
import { PayrollRun } from '../models/PayrollRun.js';
import { Employee } from '../models/Employee.js';
import { LeaveRequest } from '../models/LeaveRequest.js';
import { sendSuccess, sendError } from '../utils/apiResponse.js';
import { logAudit } from '../middleware/audit.js';
import { applySubjectFilter, canView, sendVisibilityDenied } from '../services/visibility.service.js';

const toIntPaise = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) return null;
  return n;
};

export const listStructures = async (req, res, next) => {
  try {
    const items = await SalaryStructure.find({ isActive: true }).sort({ name: 1 }).lean();
    return sendSuccess(res, items, 'Salary structures retrieved');
  } catch (err) {
    next(err);
  }
};

export const createStructure = async (req, res, next) => {
  try {
    const { name, basicPaise, hraPaise = 0, allowancesPaise = 0, pfPercent = 12, esiPercent = 0.75, ptPaise = 20000, tdsPaise = 0, isDemo } = req.body;
    if (!name || toIntPaise(basicPaise) === null) {
      return sendError(res, 'Valid name and integer basicPaise (>= 0) are required', 400);
    }
    const existing = await SalaryStructure.findOne({ name: String(name).trim() });
    if (existing) return sendError(res, 'Salary structure with this name already exists', 409);

    const doc = await SalaryStructure.create({
      name: String(name).trim(),
      basicPaise,
      hraPaise,
      allowancesPaise,
      pfPercent,
      esiPercent,
      ptPaise,
      tdsPaise,
      isDemo: Boolean(isDemo),
    });

    await logAudit({ req, action: 'CREATE_SALARY_STRUCTURE', entity: 'SalaryStructure', entityId: doc._id, changes: { name: doc.name, basicPaise } });
    return sendSuccess(res, doc, 'Salary structure created', 201);
  } catch (err) {
    next(err);
  }
};

export const upsertEmployeeSalary = async (req, res, next) => {
  try {
    const { employeeId } = req.params;
    const emp = await Employee.findOne({ _id: employeeId, isDeleted: false });
    if (!emp) return sendError(res, 'Employee not found', 404);

    const check = await canView(req, employeeId, 'payroll');
    if (!check.allowed) return sendVisibilityDenied(res, check);

    const { structure = null, basicPaise, hraPaise = 0, allowancesPaise = 0, bonusPaise = 0, pfPaise = 0, esiPaise = 0, ptPaise = 0, tdsPaise = 0, isDemo } = req.body;
    for (const [k, v] of Object.entries({ basicPaise, hraPaise, allowancesPaise, bonusPaise, pfPaise, esiPaise, ptPaise, tdsPaise })) {
      if (toIntPaise(v) === null) {
        return sendError(res, `Invalid integer paise value for ${k}`, 400);
      }
    }

    const doc = await EmployeeSalary.findOneAndUpdate(
      { employee: employeeId },
      {
        $set: {
          employee: employeeId,
          structure,
          basicPaise,
          hraPaise,
          allowancesPaise,
          bonusPaise,
          pfPaise,
          esiPaise,
          ptPaise,
          tdsPaise,
          updatedBy: req.user._id,
          isDemo: Boolean(isDemo),
        },
      },
      { upsert: true, new: true, runValidators: true }
    );

    await logAudit({ req, action: 'UPSERT_EMPLOYEE_SALARY', entity: 'EmployeeSalary', entityId: doc._id, changes: { employeeId, basicPaise } });
    return sendSuccess(res, doc, 'Employee salary configured');
  } catch (err) {
    next(err);
  }
};

export const generatePayroll = async (req, res, next) => {
  try {
    const { employeeId, month, year, isDemo } = req.body;
    const m = parseInt(month, 10);
    const y = parseInt(year, 10);
    if (!employeeId || !(m >= 1 && m <= 12) || !(y >= 2020 && y <= 2100)) {
      return sendError(res, 'Valid employeeId, month (1-12), and year are required', 400);
    }

    const existing = await PayrollRun.findOne({ employee: employeeId, month: m, year: y });
    if (existing) {
      return sendError(res, 'Payroll already generated for this employee and period', 409);
    }

    const salary = await EmployeeSalary.findOne({ employee: employeeId }).lean();
    if (!salary) return sendError(res, 'Employee salary is not configured', 400);

    const totalDays = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const monthStart = new Date(Date.UTC(y, m - 1, 1));
    const monthEnd = new Date(Date.UTC(y, m, 0, 23, 59, 59, 999));

    // Count approved unpaid leave days in this month
    const leaves = await LeaveRequest.find({
      employee: employeeId,
      status: 'approved',
      fromDate: { $lte: monthEnd },
      toDate: { $gte: monthStart },
    })
      .populate('leaveType', 'paid')
      .lean();

    let unpaidLeaveDays = 0;
    for (const lv of leaves) {
      if (lv.leaveType && lv.leaveType.paid === false) {
        unpaidLeaveDays += lv.days || 1;
      }
    }
    unpaidLeaveDays = Math.min(totalDays, unpaidLeaveDays);
    const payableDays = Math.max(0, totalDays - unpaidLeaveDays);

    const baseGross = salary.basicPaise + salary.hraPaise + salary.allowancesPaise + salary.bonusPaise;
    const proratedGross = Math.round((baseGross * payableDays) / totalDays);
    const unpaidDeductionPaise = Math.max(0, baseGross - proratedGross);
    const deductionsPaise = salary.pfPaise + salary.esiPaise + salary.ptPaise + salary.tdsPaise;
    const netPaise = Math.max(0, proratedGross - deductionsPaise);

    const run = await PayrollRun.create({
      employee: employeeId,
      month: m,
      year: y,
      totalDays,
      payableDays,
      unpaidLeaveDays,
      grossPaise: proratedGross,
      deductionsPaise,
      netPaise,
      breakdown: {
        basicPaise: salary.basicPaise,
        hraPaise: salary.hraPaise,
        allowancesPaise: salary.allowancesPaise,
        bonusPaise: salary.bonusPaise,
        pfPaise: salary.pfPaise,
        esiPaise: salary.esiPaise,
        ptPaise: salary.ptPaise,
        tdsPaise: salary.tdsPaise,
        unpaidDeductionPaise,
      },
      status: 'draft',
      generatedBy: req.user._id,
      isDemo: Boolean(isDemo),
    });

    await logAudit({ req, action: 'GENERATE_PAYROLL', entity: 'PayrollRun', entityId: run._id, changes: { employeeId, month: m, year: y, netPaise } });
    return sendSuccess(res, run, 'Payroll generated successfully', 201);
  } catch (err) {
    next(err);
  }
};

export const listPayrollRuns = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.month) filter.month = parseInt(req.query.month, 10);
    if (req.query.year) filter.year = parseInt(req.query.year, 10);
    if (req.query.status) filter.status = req.query.status;

    const scoped = await applySubjectFilter(filter, 'employee', req, 'payroll');
    const runs = await PayrollRun.find(scoped)
      .populate('employee', 'employeeId personal.firstName personal.lastName personal.officialEmail')
      .sort({ year: -1, month: -1, createdAt: -1 })
      .lean();

    return sendSuccess(res, runs, 'Payroll runs retrieved');
  } catch (err) {
    next(err);
  }
};

export const approvePayrollRun = async (req, res, next) => {
  try {
    const { id } = req.params;
    const run = await PayrollRun.findById(id);
    if (!run) return sendError(res, 'Payroll run not found', 404);
    if (String(run.employee) === String(req.user?.employee?._id || req.user?.employee)) {
      return sendError(res, 'You cannot approve your own payroll', 403);
    }

    run.status = 'approved';
    run.approvedBy = req.user._id;
    run.approvedAt = new Date();
    await run.save();

    await logAudit({ req, action: 'APPROVE_PAYROLL', entity: 'PayrollRun', entityId: run._id, changes: { status: 'approved' } });
    return sendSuccess(res, run, 'Payroll approved');
  } catch (err) {
    next(err);
  }
};

export const getMyPayslips = async (req, res, next) => {
  try {
    const empId = req.user?.employee?._id || req.user?.employee;
    if (!empId) return sendSuccess(res, [], 'No employee linked');

    const slips = await PayrollRun.find({
      employee: empId,
      status: { $in: ['approved', 'paid'] },
    })
      .sort({ year: -1, month: -1 })
      .lean();

    return sendSuccess(res, slips, 'My payslips retrieved');
  } catch (err) {
    next(err);
  }
};

export const downloadPayslipPdf = async (req, res, next) => {
  try {
    const { id } = req.params;
    const slip = await PayrollRun.findById(id).populate('employee', 'employeeId personal.firstName personal.lastName personal.officialEmail').lean();
    if (!slip) return sendError(res, 'Payslip not found', 404);

    const myEmpId = req.user?.employee?._id || req.user?.employee;
    const isSelf = myEmpId && String(slip.employee?._id || slip.employee) === String(myEmpId);
    const canManage = req.userRole === 'super_admin' || req.permissions?.includes('*') || req.permissions?.includes('payroll.manage');

    if (!isSelf && !canManage) {
      return sendError(res, 'Access denied to this payslip', 403);
    }

    await logAudit({ req, action: 'DOWNLOAD_PAYSLIP', entity: 'PayrollRun', entityId: slip._id, changes: { month: slip.month, year: slip.year } });

    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="payslip-${slip.employee?.employeeId || 'emp'}-${slip.month}-${slip.year}.pdf"`);
      res.status(200).send(Buffer.concat(chunks));
    });

    doc.fontSize(16).text('Illusory Design Studios Pvt. Ltd. — Payslip');
    doc.fontSize(10).text(`Period: ${slip.month}/${slip.year} | Status: ${slip.status.toUpperCase()}`);
    doc.moveDown(0.5);
    doc.text(`Employee: ${slip.employee?.personal?.firstName || ''} ${slip.employee?.personal?.lastName || ''} (${slip.employee?.employeeId || ''})`);
    doc.text(`Payable Days: ${slip.payableDays} / ${slip.totalDays} (Unpaid Leave: ${slip.unpaidLeaveDays})`);
    doc.moveDown(0.5);
    doc.text(`Gross Earnings: INR ${(slip.grossPaise / 100).toFixed(2)}`);
    doc.text(`Total Deductions: INR ${(slip.deductionsPaise / 100).toFixed(2)}`);
    doc.fontSize(12).text(`Net Pay: INR ${(slip.netPaise / 100).toFixed(2)}`);
    doc.end();
  } catch (err) {
    next(err);
  }
};
