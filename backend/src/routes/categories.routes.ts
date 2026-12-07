import { Router } from 'express';
import { z } from 'zod';
import { categoriesController } from '../controllers/categories.controller';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';

const router = Router();
router.use(authenticate);

const createSchema = z.object({
  categoryName: z.string().min(2).max(80),
  categoryType: z.enum(['income', 'expense', 'transfer']),
  icon: z.string().max(40).optional(),
  colorHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  isSystem: z.boolean().optional(),
});

const idParam = z.object({ id: z.coerce.number().int().positive() });

router.get('/', categoriesController.list);
router.post('/', validate(createSchema), categoriesController.create);
router.delete('/:id', validate(idParam, 'params'), categoriesController.remove);

export default router;
