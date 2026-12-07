const fs = require('fs');
const os = require('os');
const path = require('path');
const selfsigned = require('selfsigned');

const CERTS_DIR = path.resolve(__dirname, '../certs');
const KEY_PATH = path.join(CERTS_DIR, 'key.pem');
const CERT_PATH = path.join(CERTS_DIR, 'cert.pem');

function getLanIpv4Addresses() {
  const interfaces = os.networkInterfaces();
  const ips = [];
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family === 'IPv4' && !info.internal) {
        ips.push(info.address);
      }
    }
  }
  return Array.from(new Set(ips));
}

function ensureCerts(force = false) {
  if (!force && fs.existsSync(KEY_PATH) && fs.existsSync(CERT_PATH)) {
    return;
  }

  fs.mkdirSync(CERTS_DIR, { recursive: true });
  const lanIps = getLanIpv4Addresses();

  const altNames = [
    { type: 2, value: 'localhost' },
    { type: 7, ip: '127.0.0.1' },
    { type: 7, ip: '::1' },
    ...lanIps.map((ip) => ({ type: 7, ip })),
  ];

  const attrs = [{ name: 'commonName', value: 'FinTrack Local HTTPS' }];
  const pems = selfsigned.generate(attrs, {
    keySize: 2048,
    days: 365,
    algorithm: 'sha256',
    extensions: [
      { name: 'basicConstraints', cA: true },
      {
        name: 'keyUsage',
        keyCertSign: true,
        digitalSignature: true,
        keyEncipherment: true,
      },
      {
        name: 'extKeyUsage',
        serverAuth: true,
      },
      {
        name: 'subjectAltName',
        altNames,
      },
    ],
  });

  fs.writeFileSync(KEY_PATH, pems.private, { encoding: 'utf-8', mode: 0o600 });
  fs.writeFileSync(CERT_PATH, pems.cert, { encoding: 'utf-8' });

  console.log(`[Certs] Generated local HTTPS certificate at ${CERTS_DIR}`);
  console.log(`[Certs] SANs: localhost, 127.0.0.1, ::1${lanIps.length ? ', ' + lanIps.join(', ') : ''}`);
}

const force = process.argv.includes('--force');
ensureCerts(force);
