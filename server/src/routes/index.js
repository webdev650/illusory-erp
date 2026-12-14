import { Router } from 'express';
import healthRoutes from './health.routes.js';
import authRoutes from './auth.routes.js';
import employeeRoutes from './employee.routes.js';
import departmentRoutes from './department.routes.js';
import designationRoutes from './designation.routes.js';
import payrollRoutes from './payroll.routes.js';
import roleRoutes from './role.routes.js';
import userRoutes from './user.routes.js';
import dashboardRoutes from './dashboard.routes.js';
import approvalRoutes from './approval.routes.js';
import notificationRoutes from './notification.routes.js';
import hrRoutes from './hr.routes.js';
import clientRoutes from './client.routes.js';
import projectRoutes from './project.routes.js';
import taskRoutes from './task.routes.js';
import activityRoutes from './activity.routes.js';
import assetRoutes from './asset.routes.js';
import preferenceRoutes from './preference.routes.js';
import hrmsDashboardRoutes from './hrmsDashboard.routes.js';
import attendanceRoutes from './attendance.routes.js';
import letterRoutes from './letter.routes.js';
import performanceRoutes from './performance.routes.js';
import configRoutes from './config.routes.js';
import visibilityRoutes from './visibility.routes.js';
import adminRoutes from './admin.routes.js';
import supportRoutes from './support.routes.js';
import utilitiesRoutes from './utilities.routes.js';
import meetingRoutes from './meeting.routes.js';
import crmRoutes from './crm.routes.js';
import issueRoutes from './issue.routes.js';
import releaseRoutes from './release.routes.js';
import testScenarioRoutes from './testScenario.routes.js';
import safetyInfoRoutes from './safetyInfo.routes.js';
import accessDelegationRoutes from './accessDelegation.routes.js';
import { getMyPerformance } from '../controllers/performance.controller.js';
import { getResolvedHomeGreeting } from '../controllers/menuConfig.controller.js';
import { globalSearch } from '../controllers/visibility.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { verifyPublicLetter } from '../controllers/letter.controller.js';

const router = Router();

// Public verification endpoint alias
router.get('/verify/:token', verifyPublicLetter);

// Me Performance endpoint
router.get('/me/performance', requireAuth, getMyPerformance);

// Home Greeting endpoint
router.get('/home/greeting', requireAuth, getResolvedHomeGreeting);

// Liveness & readiness probes
router.use('/', healthRoutes);

// Mount modular sub-routes
router.use('/auth', authRoutes);
router.use('/employees', employeeRoutes);
router.use('/hrms/dashboard', hrmsDashboardRoutes);
router.use('/hrms', hrmsDashboardRoutes);
router.use('/departments', departmentRoutes);
router.use('/designations', designationRoutes);
router.use('/payroll', payrollRoutes);
router.use('/roles', roleRoutes);
router.use('/users', userRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/approvals', approvalRoutes);
router.use('/notifications', notificationRoutes);
router.use('/attendance', attendanceRoutes);
router.use('/letters', letterRoutes);
router.use('/performance', performanceRoutes);
router.use('/hr', hrRoutes);
router.use('/clients', clientRoutes);
router.use('/projects', projectRoutes);
router.use('/tasks', taskRoutes);
router.use('/activity', activityRoutes);
router.use('/assets', assetRoutes);
router.use('/preferences', preferenceRoutes);
router.use('/configurations', configRoutes);
router.use('/visibility', visibilityRoutes);
router.use('/admin', adminRoutes);
router.use('/support', supportRoutes);
router.use('/utilities', utilitiesRoutes);
router.use('/meetings', meetingRoutes);
router.use('/crm', crmRoutes);
router.use('/issues', issueRoutes);
router.use('/releases', releaseRoutes);
router.use('/test-scenarios', testScenarioRoutes);
router.use('/safety-info', safetyInfoRoutes);
router.use('/delegations', accessDelegationRoutes);
router.get('/search', requireAuth, globalSearch);

export default router;
