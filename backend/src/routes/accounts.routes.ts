import { Router } from 'express';
import { z } from 'zod';
import { accountsController } from '../controllers/accounts.controller';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';

const router = Router();
router.use(authenticate);

const idParam = z.object({ id: z.string().uuid() });

const createSchema = z.object({
  institutionId: z.number().int().positive().nullable().optional(),
  accountTypeId: z.number().int().positive(),
  accountName: z.string().min(2).max(120),
  accountMask: z.string().regex(/^\d{4}$/).nullable().optional(),
  currency: z.string().length(3).optional(),
  initialBalance: z.number().min(-1000000).max(100000000).optional(),
  creditLimit: z.number().min(0).max(10000000).nullable().optional(),
});

const updateSchema = z.object({
  accountName: z.string().min(2).max(120).optional(),
  creditLimit: z.number().min(0).max(10000000).nullable().optional(),
  isActive: z.boolean().optional(),
  accountMask: z.string().regex(/^\d{4}$/).nullable().optional(),
});

const transferSchema = z.object({
  fromAccountId: z.string().uuid(),
  toAccountId: z.string().uuid(),
  amount: z.number().positive().max(10000000),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  description: z.string().max(255).optional(),
});

router.get('/', accountsController.list);
router.post('/', validate(createSchema), accountsController.create);
router.patch('/:id', validate(idParam, 'params'), validate(updateSchema), accountsController.update);
router.post('/transfer', validate(transferSchema), accountsController.transfer);

export default router;
