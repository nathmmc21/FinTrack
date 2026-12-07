import { Router, Request, Response, NextFunction } from 'express';
import { authenticate } from '../middleware/auth.middleware';
import { dashboardService } from '../services/dashboard.service';

const router = Router();
router.use(authenticate);

router.get('/summary', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const summary = await dashboardService.getSummary(req.user!.userId);
    res.json(summary);
  } catch (err) {
    next(err);
  }
});

export default router;
