import fs from 'fs';
import { env } from '../config/env';
import { runMigrations } from '../db/migrate';
import { seedDemoData } from '../db/seed-runner';
import { db } from '../db/database';

async function main() {
  if (env.DB_DRIVER === 'pglite' && fs.existsSync(env.PGLITE_DATA_DIR)) {
    fs.rmSync(env.PGLITE_DATA_DIR, { recursive: true, force: true });
    console.log(`[Reset] Removed PGlite directory ${env.PGLITE_DATA_DIR}`);
  } else if (env.DB_DRIVER === 'pg') {
    await db.exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    console.log('[Reset] Recreated PostgreSQL public schema');
  }

  await runMigrations();
  await seedDemoData();
  await db.close();
  console.log('[Reset] Database reset & re-seeded successfully.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
