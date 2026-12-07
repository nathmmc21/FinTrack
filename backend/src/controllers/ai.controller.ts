import { Request, Response, NextFunction } from 'express';
import { aiCategorizerService } from '../services/ai-categorizer.service';
import { aiForecastService } from '../services/ai-forecast.service';
import { receiptParserService } from '../services/receipt-parser.service';
import { Errors } from '../utils/errors';

export const aiController = {
  async categorize(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await aiCategorizerService.categorize({
        userId: req.user!.userId,
        rawDescription: req.body.rawDescription,
        amount: req.body.amount,
        transactionType: req.body.transactionType,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async feedback(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await aiCategorizerService.recordFeedback({
        userId: req.user!.userId,
        rawDescription: req.body.rawDescription,
        correctedCategoryId: req.body.correctedCategoryId,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async getForecasts(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await aiForecastService.getForecasts(req.user!.userId);
      res.json(data);
    } catch (err) {
      next(err);
    }
  },

  async runForecast(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await aiForecastService.runForecastAndInsights(req.user!.userId);
      res.json(data);
    } catch (err) {
      next(err);
    }
  },

  async getInsights(req: Request, res: Response, next: NextFunction) {
    try {
      const includeDismissed = req.query.includeDismissed === 'true';
      const insights = await aiForecastService.getInsights(req.user!.userId, includeDismissed);
      res.json({ insights });
    } catch (err) {
      next(err);
    }
  },

  async dismissInsight(req: Request, res: Response, next: NextFunction) {
    try {
      const ok = await aiForecastService.dismissInsight(String(req.params.id), req.user!.userId);
      if (!ok) return next(Errors.notFound('Insight not found'));
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  },

  async getSubscriptions(req: Request, res: Response, next: NextFunction) {
    try {
      const subscriptions = await aiForecastService.detectSubscriptions(req.user!.userId);
      res.json({ subscriptions });
    } catch (err) {
      next(err);
    }
  },

  async parseReceipt(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = await receiptParserService.parseReceiptText(req.user!.userId, req.body.rawText);
      res.json(parsed);
    } catch (err) {
      next(err);
    }
  },
};
