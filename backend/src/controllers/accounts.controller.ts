import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { accountsRepository } from '../repositories/accounts.repository';
import { Errors } from '../utils/errors';

export const accountsController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const [accounts, netWorth, metadata] = await Promise.all([
        accountsRepository.listByUser(req.user!.userId),
        accountsRepository.getNetWorthSummary(req.user!.userId),
        accountsRepository.listMetadata(),
      ]);
      res.json({ accounts, netWorth, metadata });
    } catch (err) {
      next(err);
    }
  },

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const account = await accountsRepository.create({
        userId: req.user!.userId,
        ...req.body,
      });
      res.status(201).json({ account });
    } catch (err) {
      next(err);
    }
  },

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const account = await accountsRepository.update(String(req.params.id), req.user!.userId, req.body);
      if (!account) return next(Errors.notFound('Account not found'));
      res.json({ account });
    } catch (err) {
      next(err);
    }
  },

  async transfer(req: Request, res: Response, next: NextFunction) {
    try {
      const transferGroupId = crypto.randomUUID();
      await accountsRepository.transferFunds({
        userId: req.user!.userId,
        fromAccountId: req.body.fromAccountId,
        toAccountId: req.body.toAccountId,
        amount: req.body.amount,
        date: req.body.date,
        description: req.body.description,
        transferGroupId,
      });

      const [accounts, netWorth] = await Promise.all([
        accountsRepository.listByUser(req.user!.userId),
        accountsRepository.getNetWorthSummary(req.user!.userId),
      ]);

      res.status(201).json({
        transferGroupId,
        accounts,
        netWorth,
      });
    } catch (err) {
      next(err);
    }
  },
};
