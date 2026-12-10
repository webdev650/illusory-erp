import { Router } from 'express';
import {
  listStructures,
  createStructure,
  upsertEmployeeSalary,
  generatePayroll,
  listPayrollRuns,
  approvePayrollRun,
  getMyPayslips,
  downloadPayslipPdf,
} from '../controllers/payroll.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/rbac.js';

const router = Router();

router.use(requireAuth);

// Self-service payslips
router.get('/my-payslips', getMyPayslips);
router.get('/payslips/:id/pdf', downloadPayslipPdf);

// Admin / Payroll management
router.get('/structures', requirePermission('payroll.manage'), listStructures);
router.post('/structures', requirePermission('payroll.manage'), createStructure);
router.put('/salary/:employeeId', requirePermission('payroll.manage'), upsertEmployeeSalary);
router.post('/generate', requirePermission('payroll.manage'), generatePayroll);
router.get('/runs', requirePermission('payroll.manage'), listPayrollRuns);
router.patch('/runs/:id/approve', requirePermission('payroll.manage'), approvePayrollRun);

export default router;
