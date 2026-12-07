import assert from 'assert';
import fs from 'fs';
import http from 'http';
import https from 'https';
import { AddressInfo } from 'net';
import { createApp } from '../app';
import { env } from '../config/env';
import { runMigrations } from '../db/migrate';
import { seedDemoData } from '../db/seed-runner';
import { db } from '../db/database';

function httpsRequest(
  urlPath: string,
  port: number,
  options: { method?: string; headers?: Record<string, string>; body?: string } = {}
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: '127.0.0.1',
        port,
        path: urlPath,
        method: options.method || 'GET',
        headers: options.headers,
        rejectUnauthorized: false,
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => resolve({ status: res.statusCode || 0, headers: res.headers, body: data }));
      }
    );
    req.on('error', reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}

function extractCookie(setCookieHeader: string | null, name: string): string {
  if (!setCookieHeader) return '';
  const regex = new RegExp(`${name}=([^;]+)`);
  const match = setCookieHeader.match(regex);
  return match ? match[1] : '';
}

async function runVerification() {
  await runMigrations();
  await seedDemoData();

  const app = createApp();
  const server = http.createServer(app);

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}/api`;

  console.log(`[Verify] Running end-to-end verification against ${baseUrl}`);

  try {
    // 1. Health check
    const healthRes = await fetch(`${baseUrl}/health`);
    assert.strictEqual(healthRes.status, 200, 'Health endpoint should return 200');
    const health = await healthRes.json();
    assert.strictEqual(health.status, 'ok');
    console.log('✓ 1. Health & DB connection verified');

    // 2. Login as user, analyst, admin + HttpOnly cookie + token rotation
    const login = async (email: string, password: string) => {
      const res = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      assert.strictEqual(res.status, 200, `Login failed for ${email}`);
      const setCookie = res.headers.get('set-cookie');
      const rt = extractCookie(setCookie, 'fintrack_rt');
      assert.ok(rt.length > 10, `HttpOnly refresh cookie missing for ${email}`);
      const body = await res.json();
      assert.ok(body.accessToken, 'Access token missing');
      return { token: body.accessToken as string, refreshToken: rt, user: body.user };
    };

    const userSession = await login('alex@fintrack.app', 'FinTrack!2026');
    const analystSession = await login('analyst@fintrack.app', 'Analyst!2026');
    const adminSession = await login('admin@fintrack.app', 'Admin!2026');
    console.log('✓ 2. Login & HttpOnly refresh cookies verified for user, analyst, admin');

    // Refresh token rotation test
    const refreshRes = await fetch(`${baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `fintrack_rt=${userSession.refreshToken}`,
      },
    });
    assert.strictEqual(refreshRes.status, 200, 'Refresh rotation should succeed');
    const rotatedRt = extractCookie(refreshRes.headers.get('set-cookie'), 'fintrack_rt');
    assert.ok(rotatedRt && rotatedRt !== userSession.refreshToken, 'Refresh token must rotate');

    // Reuse detection test on a freshly logged-in temporary session? Verify old token fails with 401
    // (Skip revoking alex's new rotated token by testing reuse on a disposable login)
    const tempLogin = await login('analyst@fintrack.app', 'Analyst!2026');
    const tempRot = await fetch(`${baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: { Cookie: `fintrack_rt=${tempLogin.refreshToken}` },
    });
    assert.strictEqual(tempRot.status, 200);
    const reuseRes = await fetch(`${baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: { Cookie: `fintrack_rt=${tempLogin.refreshToken}` },
    });
    assert.strictEqual(reuseRes.status, 401, 'Reused revoked refresh token must be rejected with 401');
    console.log('✓ 3. Refresh token rotation & reuse detection verified');

    // 4. RBAC Enforcement
    const userOnAdminUsers = await fetch(`${baseUrl}/admin/users`, {
      headers: { Authorization: `Bearer ${userSession.token}` },
    });
    assert.strictEqual(userOnAdminUsers.status, 403, 'Standard user must get 403 on /admin/users');

    const analystOnAnalytics = await fetch(`${baseUrl}/admin/analytics`, {
      headers: { Authorization: `Bearer ${analystSession.token}` },
    });
    assert.strictEqual(analystOnAnalytics.status, 200, 'Analyst must get 200 on /admin/analytics');

    const analystOnUsers = await fetch(`${baseUrl}/admin/users`, {
      headers: { Authorization: `Bearer ${analystSession.token}` },
    });
    assert.strictEqual(analystOnUsers.status, 403, 'Analyst must get 403 on /admin/users');

    const adminDbRes = await fetch(`${baseUrl}/admin/db-overview`, {
      headers: { Authorization: `Bearer ${adminSession.token}` },
    });
    assert.strictEqual(adminDbRes.status, 200);
    const dbOverview = await adminDbRes.json();
    assert.strictEqual(dbOverview.tables.length, 16, `Expected 16 tables, got ${dbOverview.tables.length}`);
    assert.strictEqual(dbOverview.views.length, 5, `Expected 5 views, got ${dbOverview.views.length}`);
    assert.strictEqual(dbOverview.routines.length, 4, `Expected 4 stored procedures/functions, got ${dbOverview.routines.length}`);
    assert.ok(dbOverview.triggers.length >= 5, `Expected >= 5 triggers, got ${dbOverview.triggers.length}`);
    console.log(
      `✓ 4. RBAC & PostgreSQL catalog verified (${dbOverview.tables.length} tables, ${dbOverview.views.length} views, ${dbOverview.routines.length} routines, ${dbOverview.triggers.length} triggers)`
    );

    // 5. SQL Injection prevention
    const sqliRes = await fetch(`${baseUrl}/transactions?search=${encodeURIComponent("' OR 1=1 --")}`, {
      headers: { Authorization: `Bearer ${userSession.token}` },
    });
    assert.strictEqual(sqliRes.status, 200);
    const sqliData = await sqliRes.json();
    assert.strictEqual(sqliData.items.length, 0, 'SQLi payload should return 0 matched rows safely');
    console.log('✓ 5. Parameterized SQL injection prevention verified');

    // 6. Stored Procedure sp_transfer_funds + trg_sync_account_balance + trg_audit_*
    const accRes = await fetch(`${baseUrl}/accounts`, {
      headers: { Authorization: `Bearer ${userSession.token}` },
    });
    const accData = await accRes.json();
    const checking = accData.accounts.find((a: any) => a.type_code === 'checking');
    const savings = accData.accounts.find((a: any) => a.type_code === 'savings');
    assert.ok(checking && savings);

    const beforeChecking = Number(checking.current_balance);
    const beforeSavings = Number(savings.current_balance);

    const transferRes = await fetch(`${baseUrl}/accounts/transfer`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userSession.token}`,
      },
      body: JSON.stringify({
        fromAccountId: checking.account_id,
        toAccountId: savings.account_id,
        amount: 100,
        description: 'Verification transfer',
      }),
    });
    assert.strictEqual(transferRes.status, 201, 'sp_transfer_funds API should return 201');
    const transferBody = await transferRes.json();
    const afterChecking = Number(transferBody.accounts.find((a: any) => a.account_id === checking.account_id).current_balance);
    const afterSavings = Number(transferBody.accounts.find((a: any) => a.account_id === savings.account_id).current_balance);
    assert.strictEqual(Number((beforeChecking - afterChecking).toFixed(2)), 100);
    assert.strictEqual(Number((afterSavings - beforeSavings).toFixed(2)), 100);
    console.log('✓ 6. Stored procedure sp_transfer_funds + trg_sync_account_balance verified');

    // 7. Goal creation + sp_allocate_goal_contribution + trg_goal_auto_complete
    const createGoalRes = await fetch(`${baseUrl}/goals`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userSession.token}`,
      },
      body: JSON.stringify({
        goalName: 'Verify Auto-Complete Goal',
        goalCategory: 'other',
        targetAmount: 50,
        currentAmount: 25,
      }),
    });
    assert.strictEqual(createGoalRes.status, 201);
    const { goal: createdGoal } = await createGoalRes.json();

    const contribRes = await fetch(`${baseUrl}/goals/${createdGoal.goal_id}/contribute`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userSession.token}`,
      },
      body: JSON.stringify({ amount: 25, note: 'Final test allocation' }),
    });
    assert.strictEqual(contribRes.status, 201);
    const { goal: updatedGoal } = await contribRes.json();
    assert.strictEqual(updatedGoal.status, 'completed', 'trg_goal_auto_complete should mark goal completed at 100%');
    console.log('✓ 7. sp_allocate_goal_contribution + trg_goal_auto_complete verified');

    // 8. AI Auto-Categorizer & 3-Month Spending Forecast
    const aiCatTests = [
      { raw: 'POS DEBIT STARBUCKS STORE #4421', expected: 'Dining & Coffee' },
      { raw: 'AMZN MKTP US*2K91A', expected: 'Shopping & Retail' },
      { raw: 'ACH DEBIT NETFLIX.COM', expected: 'Subscriptions & Software' },
      { raw: 'CHECKCARD TRADER JOE #104', expected: 'Groceries' },
    ];
    for (const test of aiCatTests) {
      const catRes = await fetch(`${baseUrl}/ai/categorize`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userSession.token}`,
        },
        body: JSON.stringify({ rawDescription: test.raw, transactionType: 'expense' }),
      });
      assert.strictEqual(catRes.status, 200);
      const catJson = await catRes.json();
      assert.strictEqual(catJson.categoryName, test.expected, `Expected ${test.expected} for "${test.raw}", got ${catJson.categoryName}`);
    }

    const forecastRes = await fetch(`${baseUrl}/ai/forecast/run`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userSession.token}` },
    });
    assert.strictEqual(forecastRes.status, 200);
    const forecastJson = await forecastRes.json();
    const totalFc = forecastJson.forecasts.filter((f: any) => f.category_id === null);
    assert.strictEqual(totalFc.length, 3, 'Expected 3-month aggregate AI spending forecasts');
    console.log('✓ 8. AI auto-categorization & 3-month Holt-SQL spending forecast verified');

    // 9. Audit logs verification (populated by trigger)
    const auditRes = await fetch(`${baseUrl}/admin/audit-logs?limit=10`, {
      headers: { Authorization: `Bearer ${adminSession.token}` },
    });
    assert.strictEqual(auditRes.status, 200);
    const auditData = await auditRes.json();
    assert.ok(auditData.items.length > 0, 'trg_audit_* must populate audit_logs');
    console.log(`✓ 9. SQL trigger audit trail verified (${auditData.pagination.total} audit entries logged)`);

    // 10. OpenAPI Docs endpoint
    const docsRes = await fetch(`${baseUrl}/docs`);
    assert.strictEqual(docsRes.status, 200);
    const docsJson = await docsRes.json();
    assert.strictEqual(docsJson.openapi, '3.0.3');
    console.log('✓ 10. OpenAPI 3.0 specification endpoint verified');

    // 11. HTTPS TLS server + HSTS + Secure Cookie + SPA serving
    assert.ok(fs.existsSync(env.SSL_KEY_PATH) && fs.existsSync(env.SSL_CERT_PATH), 'Local TLS certs must exist');
    const tlsServer = https.createServer(
      {
        key: fs.readFileSync(env.SSL_KEY_PATH),
        cert: fs.readFileSync(env.SSL_CERT_PATH),
      },
      app
    );
    await new Promise<void>((resolve) => tlsServer.listen(0, '127.0.0.1', () => resolve()));
    const tlsPort = (tlsServer.address() as AddressInfo).port;
    try {
      const tlsHealth = await httpsRequest('/api/health', tlsPort);
      assert.strictEqual(tlsHealth.status, 200, 'HTTPS /api/health should return 200');
      assert.ok(tlsHealth.headers['strict-transport-security'], 'HSTS header must be present');

      const loginPayload = JSON.stringify({ email: 'alex@fintrack.app', password: 'FinTrack!2026' });
      const tlsLogin = await httpsRequest('/api/auth/login', tlsPort, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': String(Buffer.byteLength(loginPayload)) },
        body: loginPayload,
      });
      assert.strictEqual(tlsLogin.status, 200, 'HTTPS login should return 200');
      const setCookies = (tlsLogin.headers['set-cookie'] || []).join('; ');
      assert.ok(setCookies.includes('HttpOnly') && setCookies.includes('Secure'), 'HTTPS login cookie must be HttpOnly and Secure');

      const spaRes = await httpsRequest('/', tlsPort);
      assert.strictEqual(spaRes.status, 200, 'HTTPS / should serve built React SPA');
      assert.ok(spaRes.body.includes('<title>FinTrack'), 'SPA HTML must include FinTrack title');
      console.log('✓ 11. Native HTTPS TLS, HSTS, Secure cookies & SPA serving verified');
    } finally {
      await new Promise<void>((resolve) => tlsServer.close(() => resolve()));
    }

    // 12. Smart Receipt Parser AI endpoint
    const receiptRes = await fetch(`${baseUrl}/ai/parse-receipt`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userSession.token}`,
      },
      body: JSON.stringify({
        rawText:
          'STARBUCKS COFFEE #4421\n1204 MARKET ST\nDATE 2026-12-07\nGRANDE OAT LATTE 5.95\nICED MATCHA LATTE 5.45\nALMOND CROISSANT 3.45\nSUBTOTAL 13.60\nTAX 1.25\nGRAND TOTAL $14.85',
      }),
    });
    assert.strictEqual(receiptRes.status, 200, 'parse-receipt should return 200');
    const parsedReceipt = await receiptRes.json();
    assert.strictEqual(parsedReceipt.amount, 14.85, `Expected receipt total 14.85, got ${parsedReceipt.amount}`);
    assert.strictEqual(parsedReceipt.transactionDate, '2026-12-07');
    assert.strictEqual(parsedReceipt.categoryName, 'Dining & Coffee');
    assert.ok(parsedReceipt.lineItems.length >= 3, 'Expected extracted line items');
    console.log('✓ 12. AI receipt parser (merchant, total, date, line items & category) verified');

    // 13. Google OAuth schema & endpoints
    const providersRes = await fetch(`${baseUrl}/auth/providers`);
    assert.strictEqual(providersRes.status, 200, '/auth/providers should return 200');
    const providersJson = await providersRes.json();
    assert.strictEqual(typeof providersJson.googleEnabled, 'boolean');

    const googleInvalidRes = await fetch(`${baseUrl}/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential: 'invalid-google-id-token-payload-1234567890' }),
    });
    assert.ok(
      googleInvalidRes.status === 401 || googleInvalidRes.status === 503,
      `Expected 401 or 503 on invalid/unconfigured Google auth, got ${googleInvalidRes.status}`
    );

    const colsRes = await db.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns
       WHERE table_name = 'users' AND column_name IN ('google_sub', 'auth_provider', 'avatar_url')`
    );
    assert.strictEqual(colsRes.rows.length, 3, 'users table must contain google_sub, auth_provider, and avatar_url');
    console.log('✓ 13. Google OAuth schema, /auth/providers, and /auth/google guard verified');

    // 14. 6-digit verification codes for registration & forgot password
    const testEmail = `verify_${Date.now()}@fintrack.app`;
    const reqRegRes = await fetch(`${baseUrl}/auth/register/request-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail, fullName: 'Test Verifier' }),
    });
    assert.strictEqual(reqRegRes.status, 200, 'register/request-code should return 200');
    const reqRegJson = await reqRegRes.json();
    assert.ok(/^\d{6}$/.test(reqRegJson.previewCode), 'Expected 6-digit previewCode for registration');

    const badRegRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: testEmail,
        password: 'Password!123',
        fullName: 'Test Verifier',
        verificationCode: '000000',
      }),
    });
    assert.strictEqual(badRegRes.status, 400, 'Wrong registration verification code must fail with 400');

    const goodRegRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: testEmail,
        password: 'Password!123',
        fullName: 'Test Verifier',
        verificationCode: reqRegJson.previewCode,
      }),
    });
    assert.strictEqual(goodRegRes.status, 201, 'Valid verification code must register user with 201');

    const reqResetRes = await fetch(`${baseUrl}/auth/password/request-reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail }),
    });
    assert.strictEqual(reqResetRes.status, 200);
    const reqResetJson = await reqResetRes.json();
    assert.ok(/^\d{6}$/.test(reqResetJson.previewCode), 'Expected 6-digit previewCode for password reset');

    const resetRes = await fetch(`${baseUrl}/auth/password/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: testEmail,
        code: reqResetJson.previewCode,
        newPassword: 'NewPassword!456',
      }),
    });
    assert.strictEqual(resetRes.status, 200, 'Valid reset code should update password');

    const oldPassLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail, password: 'Password!123' }),
    });
    assert.strictEqual(oldPassLogin.status, 401, 'Old password must fail after reset');

    const newPassLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail, password: 'NewPassword!456' }),
    });
    assert.strictEqual(newPassLogin.status, 200, 'New password must succeed after reset');
    console.log('✓ 14. 6-digit registration & forgot-password verification codes verified');

    console.log('\nALL FINTRACK VERIFICATION CHECKS PASSED!');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await db.close();
  }
}

runVerification().catch((err) => {
  console.error('[Verify] FAILED:', err);
  process.exit(1);
});
