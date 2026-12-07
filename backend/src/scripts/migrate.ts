import { runMigrations } from '../db/migrate';
import { seedDemoData } from '../db/seed-runner';
import { db } from '../db/database';

async function main() {
  await runMigrations();
  await seedDemoData();
  await db.close();
  console.log('[Migrate] Done.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
