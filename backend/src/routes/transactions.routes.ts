import { Router } from 'express';
import { z } from 'zod';
import { transactionsController } from '../controllers/transactions.controller';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';

const router = Router();
router.use(authenticate);

const idParam = z.object({ id: z.string().uuid() });

const listQuery = z.object({
  accountId: z.string().uuid().optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  type: z.enum(['income', 'expense', 'transfer_in', 'transfer_out']).optional(),
  status: z.enum(['pending', 'posted', 'void']).optional(),
  search: z.string().max(120).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  sortBy: z.enum(['date', 'amount', 'merchant', 'created_at']).optional(),
  sortDir: z.enum(['asc', 'desc']).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

const createSchema = z.object({
  accountId: z.string().uuid(),
  categoryId: z.number().int().positive().nullable().optional(),
  transactionType: z.enum(['income', 'expense', 'transfer_in', 'transfer_out']),
  amount: z.number().positive().max(100000000),
  transactionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  merchantName: z.string().max(160).optional(),
  rawDescription: z.string().max(500).optional(),
  notes: z.string().max(500).nullable().optional(),
  status: z.enum(['pending', 'posted', 'void']).optional(),
  isRecurring: z.boolean().optional(),
  autoCategorize: z.boolean().optional(),
});

const updateSchema = z.object({
  categoryId: z.number().int().positive().nullable().optional(),
  merchantName: z.string().min(1).max(160).optional(),
  amount: z.number().positive().max(100000000).optional(),
  transactionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().max(500).nullable().optional(),
  status: z.enum(['pending', 'posted', 'void']).optional(),
  isRecurring: z.boolean().optional(),
});

const importSchema = z.object({
  accountId: z.string().uuid(),
  csvText: z.string().max(100000).optional(),
  rows: z
    .array(
      z.object({
        transactionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        rawDescription: z.string().min(1).max(500),
        amount: z.number(),
        transactionType: z.enum(['income', 'expense']).optional(),
      })
    )
    .optional(),
  dryRun: z.boolean().optional(),
});

router.get('/', validate(listQuery, 'query'), transactionsController.list);
router.post('/', validate(createSchema), transactionsController.create);
router.post('/import', validate(importSchema), transactionsController.importRaw);
router.patch('/:id', validate(idParam, 'params'), validate(updateSchema), transactionsController.update);
router.delete('/:id', validate(idParam, 'params'), transactionsController.remove);

export default router;
