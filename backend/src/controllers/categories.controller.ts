import { Request, Response, NextFunction } from 'express';
import { categoriesRepository } from '../repositories/categories.repository';
import { Errors } from '../utils/errors';

export const categoriesController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const categories = await categoriesRepository.listForUser(req.user!.userId);
      res.json({ categories });
    } catch (err) {
      next(err);
    }
  },

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const isSystem = Boolean(req.body.isSystem) && req.user!.role === 'admin';
      const category = await categoriesRepository.create({
        userId: isSystem ? null : req.user!.userId,
        categoryName: req.body.categoryName,
        categoryType: req.body.categoryType,
        icon: req.body.icon,
        colorHex: req.body.colorHex,
        isSystem,
      });
      res.status(201).json({ category });
    } catch (err) {
      next(err);
    }
  },

  async remove(req: Request, res: Response, next: NextFunction) {
    try {
      const deleted = await categoriesRepository.deleteUserCategory(Number(req.params.id), req.user!.userId);
      if (!deleted) return next(Errors.notFound('Custom category not found or is a system category'));
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  },
};
