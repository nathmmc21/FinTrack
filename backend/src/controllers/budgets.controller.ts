import { Request, Response, NextFunction } from 'express';
import { budgetsRepository } from '../repositories/budgets.repository';
import { Errors } from '../utils/errors';

export const budgetsController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const monthParam = typeof req.query.month === 'string' ? req.query.month : new Date().toISOString().slice(0, 7) + '-01';
      const normalizedMonth = monthParam.length === 7 ? `${monthParam}-01` : monthParam.slice(0, 7) + '-01';
      const budgets = await budgetsRepository.listByMonth(req.user!.userId, normalizedMonth);
      res.json({ periodMonth: normalizedMonth, budgets });
    } catch (err) {
      next(err);
    }
  },

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const budget = await budgetsRepository.create({
        userId: req.user!.userId,
        ...req.body,
      });
      res.status(201).json({ budget });
    } catch (err) {
      next(err);
    }
  },

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const budget = await budgetsRepository.update(String(req.params.id), req.user!.userId, req.body);
      if (!budget) return next(Errors.notFound('Budget not found'));
      res.json({ budget });
    } catch (err) {
      next(err);
    }
  },

  async remove(req: Request, res: Response, next: NextFunction) {
    try {
      const deleted = await budgetsRepository.delete(String(req.params.id), req.user!.userId);
      if (!deleted) return next(Errors.notFound('Budget not found'));
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  },
};
