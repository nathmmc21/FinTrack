import { db } from '../db/database';

export interface CategoryRow {
  category_id: number;
  user_id: string | null;
  parent_category_id: number | null;
  category_name: string;
  category_type: 'income' | 'expense' | 'transfer';
  icon: string;
  color_hex: string;
  is_system: boolean;
  created_at: string;
}

export const categoriesRepository = {
  async listForUser(userId: string): Promise<CategoryRow[]> {
    const res = await db.query<CategoryRow>(
      `SELECT category_id, user_id, parent_category_id, category_name, category_type, icon, color_hex, is_system, created_at
       FROM categories
       WHERE is_system = TRUE OR user_id = $1
       ORDER BY is_system DESC, category_type, category_name`,
      [userId]
    );
    return res.rows;
  },

  async findByIdForUser(categoryId: number, userId: string): Promise<CategoryRow | null> {
    const res = await db.query<CategoryRow>(
      `SELECT category_id, user_id, parent_category_id, category_name, category_type, icon, color_hex, is_system, created_at
       FROM categories
       WHERE category_id = $1 AND (is_system = TRUE OR user_id = $2)`,
      [categoryId, userId]
    );
    return res.rows[0] ?? null;
  },

  async create(params: {
    userId: string | null;
    categoryName: string;
    categoryType: 'income' | 'expense' | 'transfer';
    icon?: string;
    colorHex?: string;
    isSystem?: boolean;
  }): Promise<CategoryRow> {
    const res = await db.query<CategoryRow>(
      `INSERT INTO categories (user_id, category_name, category_type, icon, color_hex, is_system)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        params.userId,
        params.categoryName,
        params.categoryType,
        params.icon || 'tag',
        params.colorHex || '#4F46E5',
        Boolean(params.isSystem),
      ]
    );
    return res.rows[0];
  },

  async deleteUserCategory(categoryId: number, userId: string): Promise<boolean> {
    const res = await db.query(
      'DELETE FROM categories WHERE category_id = $1 AND user_id = $2 AND is_system = FALSE',
      [categoryId, userId]
    );
    return (res.rowCount ?? 0) > 0;
  },
};
