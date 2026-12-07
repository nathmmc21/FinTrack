import { Request, Response, NextFunction } from 'express';
import { goalsRepository } from '../repositories/goals.repository';
import { Errors } from '../utils/errors';

export const goalsController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const goals = await goalsRepository.listByUser(req.user!.userId);
      res.json({ goals });
    } catch (err) {
      next(err);
    }
  },

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const goal = await goalsRepository.create({
        userId: req.user!.userId,
        ...req.body,
      });
      res.status(201).json({ goal });
    } catch (err) {
      next(err);
    }
  },

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const goal = await goalsRepository.update(String(req.params.id), req.user!.userId, req.body);
      if (!goal) return next(Errors.notFound('Goal not found'));
      res.json({ goal });
    } catch (err) {
      next(err);
    }
  },

  async contribute(req: Request, res: Response, next: NextFunction) {
    try {
      const goal = await goalsRepository.contribute({
        userId: req.user!.userId,
        goalId: String(req.params.id),
        sourceAccountId: req.body.sourceAccountId ?? null,
        amount: req.body.amount,
        note: req.body.note ?? null,
      });
      res.status(201).json({ goal });
    } catch (err) {
      next(err);
    }
  },

  async contributions(req: Request, res: Response, next: NextFunction) {
    try {
      const contributions = await goalsRepository.listContributions(String(req.params.id), req.user!.userId);
      res.json({ contributions });
    } catch (err) {
      next(err);
    }
  },

  async remove(req: Request, res: Response, next: NextFunction) {
    try {
      const deleted = await goalsRepository.delete(String(req.params.id), req.user!.userId);
      if (!deleted) return next(Errors.notFound('Goal not found'));
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  },
};
