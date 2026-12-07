import { Router } from 'express';
import { z } from 'zod';
import { aiController } from '../controllers/ai.controller';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';

const router = Router();
router.use(authenticate);

const categorizeSchema = z.object({
  rawDescription: z.string().min(1).max(500),
  amount: z.number().positive().optional(),
  transactionType: z.enum(['income', 'expense', 'transfer_in', 'transfer_out']).optional(),
});

const feedbackSchema = z.object({
  rawDescription: z.string().min(1).max(500),
  correctedCategoryId: z.number().int().positive(),
});

const parseReceiptSchema = z.object({
  rawText: z.string().min(2).max(15000),
});

const idParam = z.object({ id: z.string().uuid() });

router.post('/categorize', validate(categorizeSchema), aiController.categorize);
router.post('/feedback', validate(feedbackSchema), aiController.feedback);
router.get('/forecasts', aiController.getForecasts);
router.post('/forecast/run', aiController.runForecast);
router.get('/insights', aiController.getInsights);
router.patch('/insights/:id/dismiss', validate(idParam, 'params'), aiController.dismissInsight);
router.get('/subscriptions', aiController.getSubscriptions);
router.post('/parse-receipt', validate(parseReceiptSchema), aiController.parseReceipt);

export default router;
