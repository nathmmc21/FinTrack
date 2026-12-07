import { Request, Response, NextFunction } from 'express';
import { transactionsRepository } from '../repositories/transactions.repository';
import { transactionsService } from '../services/transactions.service';
import { Errors } from '../utils/errors';

export const transactionsController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const q = req.query as Record<string, any>;
      const result = await transactionsRepository.list({
        userId: req.user!.userId,
        accountId: q.accountId,
        categoryId: q.categoryId ? Number(q.categoryId) : undefined,
        type: q.type,
        status: q.status,
        search: q.search,
        startDate: q.startDate,
        endDate: q.endDate,
        sortBy: q.sortBy,
        sortDir: q.sortDir,
        page: q.page ? Number(q.page) : 1,
        limit: q.limit ? Number(q.limit) : 25,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const transaction = await transactionsService.create(req.user!.userId, req.body);
      res.status(201).json({ transaction });
    } catch (err) {
      next(err);
    }
  },

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await transactionsService.update(String(req.params.id), req.user!.userId, req.body);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async remove(req: Request, res: Response, next: NextFunction) {
    try {
      const deleted = await transactionsRepository.delete(String(req.params.id), req.user!.userId);
      if (!deleted) return next(Errors.notFound('Transaction not found'));
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  },

  async importRaw(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await transactionsService.importRaw({
        userId: req.user!.userId,
        ...req.body,
      });
      res.status(req.body.dryRun ? 200 : 201).json(result);
    } catch (err) {
      next(err);
    }
  },
};
