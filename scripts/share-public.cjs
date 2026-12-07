const fs = require('fs');
const path = require('path');
const { spawn, execSync, spawnSync } = require('child_process');
const http = require('http');

const ROOT = path.resolve(__dirname, '..');
const TOOLS_DIR = path.join(ROOT, '.tools');
const IS_WIN = process.platform === 'win32';
const CLOUDFLARED_LOCAL = path.join(TOOLS_DIR, IS_WIN ? 'cloudflared.exe' : 'cloudflared');
const VERIFY_ONCE = process.argv.includes('--verify-once');

function getDownloadUrl() {
  if (process.platform === 'win32') {
    return process.arch === 'arm64'
      ? 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-arm64.exe'
      : 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe';
  }
  if (process.platform === 'darwin') {
    return process.arch === 'arm64'
      ? 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-darwin-arm64.tgz'
      : 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-darwin-amd64.tgz';
  }
  return process.arch === 'arm64'
    ? 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-arm64'
    : 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64';
}

function commandExists(cmd) {
  const res = spawnSync(IS_WIN ? 'where' : 'which', [cmd], { stdio: 'ignore' });
  return res.status === 0;
}

function ensureBuild() {
  const backendEntry = path.join(ROOT, 'backend', 'dist', 'server.js');
  const frontendIndex = path.join(ROOT, 'frontend', 'dist', 'index.html');
  if (!fs.existsSync(backendEntry) || !fs.existsSync(frontendIndex)) {
    console.log('[Share] Building FinTrack backend and frontend...');
    execSync('npm run build', { cwd: ROOT, stdio: 'inherit' });
  }
}

async function ensureCloudflared() {
  if (commandExists('cloudflared')) return 'cloudflared';
  if (fs.existsSync(CLOUDFLARED_LOCAL)) return CLOUDFLARED_LOCAL;

  const url = getDownloadUrl();
  fs.mkdirSync(TOOLS_DIR, { recursive: true });
  console.log(`[Share] Downloading Cloudflare Tunnel binary from ${url}...`);

  try {
    const res = await fetch(url, { redirect: 'follow' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(CLOUDFLARED_LOCAL, buf);
    if (!IS_WIN) fs.chmodSync(CLOUDFLARED_LOCAL, 0o755);
    console.log(`[Share] Downloaded cloudflared to ${CLOUDFLARED_LOCAL}`);
    return CLOUDFLARED_LOCAL;
  } catch (err) {
    console.warn(`[Share] Could not download cloudflared (${err.message}). Falling back to SSH tunnel (localhost.run).`);
    return null;
  }
}

function waitForHealth(port, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const check = () => {
      const req = http.get(`http://127.0.0.1:${port}/api/health`, (res) => {
        res.resume();
        if (res.statusCode === 200) {
          resolve();
        } else if (Date.now() < deadline) {
          setTimeout(check, 400);
        } else {
          reject(new Error(`Server health check returned ${res.statusCode}`));
        }
      });
      req.on('error', () => {
        if (Date.now() < deadline) {
          setTimeout(check, 400);
        } else {
          reject(new Error('Timed out waiting for FinTrack server'));
        }
      });
    };
    check();
  });
}

async function verifyPublicUrl(publicUrl) {
  // Retry briefly to allow Cloudflare edge DNS propagation for the new quick tunnel
  for (let i = 0; i < 10; i++) {
    try {
      const [hRes, sRes] = await Promise.all([
        fetch(`${publicUrl}/api/health`),
        fetch(`${publicUrl}/`),
      ]);
      if (hRes.status === 200 && sRes.status === 200) {
        const html = await sRes.text();
        if (html.includes('<title>FinTrack')) {
          console.log(`PUBLIC_HTTPS_VERIFIED: ${publicUrl}`);
          return true;
        }
      }
    } catch {
      // Wait for DNS / edge propagation
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  return false;
}

async function main() {
  ensureBuild();
  const cloudflaredBin = await ensureCloudflared();

  const port = Number(process.env.PORT || 4000);
  console.log(`[Share] Starting FinTrack production server on http://127.0.0.1:${port}...`);

  const serverProc = spawn(process.execPath, [path.join(ROOT, 'backend', 'dist', 'server.js')], {
    cwd: ROOT,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      HTTPS: 'false',
      HOST: '127.0.0.1',
      PORT: String(port),
      CORS_ORIGIN: '*',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  serverProc.stdout.on('data', (d) => process.stdout.write(`[Server] ${d}`));
  serverProc.stderr.on('data', (d) => process.stderr.write(`[Server] ${d}`));

  let tunnelProc = null;
  let cleanedUp = false;

  const cleanup = (code = 0) => {
    if (cleanedUp) return;
    cleanedUp = true;
    if (tunnelProc && !tunnelProc.killed) {
      tunnelProc.kill('SIGTERM');
    }
    if (serverProc && !serverProc.killed) {
      serverProc.kill('SIGTERM');
    }
    setTimeout(() => process.exit(code), 300);
  };

  process.on('SIGINT', () => cleanup(0));
  process.on('SIGTERM', () => cleanup(0));

  try {
    await waitForHealth(port);
  } catch (err) {
    console.error('[Share] Server failed to start:', err.message);
    cleanup(1);
    return;
  }

  console.log('[Share] Opening public HTTPS tunnel...');

  if (cloudflaredBin) {
    tunnelProc = spawn(cloudflaredBin, ['tunnel', '--url', `http://127.0.0.1:${port}`, '--no-autoupdate'], {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } else {
    tunnelProc = spawn(
      'ssh',
      ['-o', 'StrictHostKeyChecking=no', '-o', 'ServerAliveInterval=30', '-R', `80:127.0.0.1:${port}`, 'nokey@localhost.run'],
      { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] }
    );
  }

  let announced = false;
  const urlRegex = /https:\/\/[a-zA-Z0-9.-]+\.(?:trycloudflare\.com|lhr\.life)/;

  const handleOutput = async (chunk) => {
    const text = chunk.toString();
    const match = text.match(urlRegex);
    if (match && !announced) {
      announced = true;
      const publicUrl = match[0];
      console.log('\n==============================================================');
      console.log('  FinTrack is LIVE on the Public Internet (Trusted HTTPS)!');
      console.log(`  Share this link with your friend: ${publicUrl}`);
      console.log('  Demo Login: alex@fintrack.app / FinTrack!2026');
      console.log('  Press Ctrl+C to stop sharing.');
      console.log('==============================================================\n');

      if (VERIFY_ONCE) {
        const ok = await verifyPublicUrl(publicUrl);
        if (!ok) {
          console.error('[Share] Public URL verification timed out.');
          cleanup(1);
          return;
        }
        cleanup(0);
      }
    }
  };

  tunnelProc.stdout.on('data', handleOutput);
  tunnelProc.stderr.on('data', handleOutput);
  tunnelProc.on('exit', (code) => {
    if (!cleanedUp) {
      console.log(`[Share] Tunnel exited with code ${code}`);
      cleanup(code || 0);
    }
  });
}

main().catch((err) => {
  console.error('[Share] Fatal error:', err);
  process.exit(1);
});
