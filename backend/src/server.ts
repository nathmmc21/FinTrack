import fs from 'fs';
import http from 'http';
import https from 'https';
import os from 'os';
import { createApp } from './app';
import { env } from './config/env';
import { runMigrations } from './db/migrate';
import { seedDemoData } from './db/seed-runner';

function getLanIps(): string[] {
  const result: string[] = [];
  for (const entries of Object.values(os.networkInterfaces())) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family === 'IPv4' && !info.internal) {
        result.push(info.address);
      }
    }
  }
  return Array.from(new Set(result));
}

async function bootstrap() {
  await runMigrations();
  await seedDemoData();

  const app = createApp();
  const certsExist = fs.existsSync(env.SSL_KEY_PATH) && fs.existsSync(env.SSL_CERT_PATH);
  const useLocalHttps =
    env.HTTPS_MODE === 'true' || (env.HTTPS_MODE !== 'false' && env.NODE_ENV !== 'production' && certsExist);

  const server = useLocalHttps
    ? https.createServer(
        {
          key: fs.readFileSync(env.SSL_KEY_PATH),
          cert: fs.readFileSync(env.SSL_CERT_PATH),
        },
        app
      )
    : http.createServer(app);

  const protocol = useLocalHttps ? 'https' : 'http';

  server.listen(env.PORT, env.HOST, () => {
    console.log(`[FinTrack API] Listening on ${protocol}://localhost:${env.PORT} (driver=${env.DB_DRIVER}, host=${env.HOST})`);
    for (const ip of getLanIps()) {
      console.log(`[FinTrack API] LAN access:   ${protocol}://${ip}:${env.PORT}`);
    }
  });
}

bootstrap().catch((err) => {
  console.error('[FinTrack API] Fatal startup error:', err);
  process.exit(1);
});
