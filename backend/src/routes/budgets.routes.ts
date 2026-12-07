import { Router } from 'express';
import { z } from 'zod';
import { budgetsController } from '../controllers/budgets.controller';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';

const router = Router();
router.use(authenticate);

const idParam = z.object({ id: z.string().uuid() });

const createSchema = z.object({
  categoryId: z.number().int().positive(),
  periodMonth: z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/),
  limitAmount: z.number().positive().max(10000000),
  alertThresholdPct: z.number().positive().max(100).optional(),
  rolloverEnabled: z.boolean().optional(),
});

const updateSchema = z.object({
  limitAmount: z.number().positive().max(10000000).optional(),
  alertThresholdPct: z.number().positive().max(100).optional(),
  rolloverEnabled: z.boolean().optional(),
});

router.get('/', budgetsController.list);
router.post('/', validate(createSchema), budgetsController.create);
router.patch('/:id', validate(idParam, 'params'), validate(updateSchema), budgetsController.update);
router.delete('/:id', validate(idParam, 'params'), budgetsController.remove);

export default router;
