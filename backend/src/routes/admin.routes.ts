import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.middleware';
import { requireRole } from '../middleware/rbac.middleware';
import { validate } from '../middleware/validate.middleware';
import { adminService } from '../services/admin.service';

const router = Router();
router.use(authenticate);

const idParam = z.object({ id: z.string().uuid() });
const roleSchema = z.object({ role: z.enum(['user', 'analyst', 'admin']) });
const statusSchema = z.object({ isActive: z.boolean() });

router.get('/analytics', requireRole('admin', 'analyst'), async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await adminService.getPlatformAnalytics();
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/db-overview', requireRole('admin', 'analyst'), async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await adminService.getDbOverview();
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/users', requireRole('admin'), async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const users = await adminService.listUsers();
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/users/:id/role',
  requireRole('admin'),
  validate(idParam, 'params'),
  validate(roleSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await adminService.updateUserRole(String(req.params.id), req.body.role);
      res.json({ user });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/users/:id/status',
  requireRole('admin'),
  validate(idParam, 'params'),
  validate(statusSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await adminService.updateUserStatus(String(req.params.id), req.body.isActive, req.user!.userId);
      res.json({ user });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/audit-logs', requireRole('admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 30);
    const tableName = typeof req.query.tableName === 'string' && req.query.tableName ? req.query.tableName : undefined;
    const logs = await adminService.listAuditLogs(page, limit, tableName);
    res.json(logs);
  } catch (err) {
    next(err);
  }
});

export default router;
