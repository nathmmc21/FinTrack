import { Router } from 'express';
import { z } from 'zod';
import { goalsController } from '../controllers/goals.controller';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';

const router = Router();
router.use(authenticate);

const idParam = z.object({ id: z.string().uuid() });

const createSchema = z.object({
  linkedAccountId: z.string().uuid().nullable().optional(),
  goalName: z.string().min(2).max(120),
  goalCategory: z.enum(['emergency_fund', 'retirement', 'home', 'travel', 'education', 'debt_payoff', 'investment', 'other']),
  targetAmount: z.number().positive().max(100000000),
  currentAmount: z.number().min(0).max(100000000).optional(),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  priority: z.number().int().min(1).max(3).optional(),
});

const updateSchema = z.object({
  goalName: z.string().min(2).max(120).optional(),
  targetAmount: z.number().positive().max(100000000).optional(),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  priority: z.number().int().min(1).max(3).optional(),
  status: z.enum(['active', 'completed', 'paused', 'cancelled']).optional(),
  linkedAccountId: z.string().uuid().nullable().optional(),
});

const contributeSchema = z.object({
  sourceAccountId: z.string().uuid().nullable().optional(),
  amount: z.number().positive().max(100000000),
  note: z.string().max(255).nullable().optional(),
});

router.get('/', goalsController.list);
router.post('/', validate(createSchema), goalsController.create);
router.patch('/:id', validate(idParam, 'params'), validate(updateSchema), goalsController.update);
router.post('/:id/contribute', validate(idParam, 'params'), validate(contributeSchema), goalsController.contribute);
router.get('/:id/contributions', validate(idParam, 'params'), goalsController.contributions);
router.delete('/:id', validate(idParam, 'params'), goalsController.remove);

export default router;
