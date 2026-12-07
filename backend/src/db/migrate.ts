import fs from 'fs';
import path from 'path';
import { db } from './database';

const SQL_DIR = path.resolve(__dirname, '../../sql');

const MIGRATION_FILES = [
  '001_schema.sql',
  '002_indexes.sql',
  '003_views.sql',
  '004_functions_procedures.sql',
  '005_triggers.sql',
  '006_seed.sql',
  '007_google_oauth.sql',
  '008_verification_codes.sql',
];

export async function runMigrations(): Promise<void> {
  await db.init();
  await db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename VARCHAR(120) PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  for (const file of MIGRATION_FILES) {
    const existing = await db.query<{ filename: string }>(
      'SELECT filename FROM schema_migrations WHERE filename = $1',
      [file]
    );
    if (existing.rows.length > 0) {
      continue;
    }

    const fullPath = path.join(SQL_DIR, file);
    const sql = fs.readFileSync(fullPath, 'utf-8');
    await db.exec(sql);
    await db.query('INSERT INTO schema_migrations (filename) VALUES ($1) ON CONFLICT DO NOTHING', [file]);
    console.log(`[DB] Applied migration: ${file}`);
  }
}
