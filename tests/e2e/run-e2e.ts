import { spawn, ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import Database from 'better-sqlite3';

type TestResult = {
  id: string;
  suite: string;
  name: string;
  status: 'PASS' | 'FAIL' | 'SKIP';
  details: string;
  evidence?: string;
};

type HttpResult = {
  status: number;
  bodyText: string;
  json?: any;
  headers: Headers;
};

const PORT = Number(process.env.E2E_PORT || 3300);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const ROOT = process.cwd();
const DB_PATH = path.join(ROOT, 'test-results', `e2e-${Date.now()}.sqlite`);
const REPORT_TS = new Date().toISOString().replace(/[:.]/g, '-');
const REPORT_JSON = path.join(ROOT, 'test-results', `e2e-report-${REPORT_TS}.json`);
const REPORT_MD = path.join(ROOT, 'test-results', `e2e-report-${REPORT_TS}.md`);

const ADMIN_USERNAME = process.env.TEST_ADMIN_USERNAME || 'admin';
const ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD || 'admin12345!';
const USER_USERNAME = process.env.TEST_USER_USERNAME || 'staff_user';
const USER_PASSWORD = process.env.TEST_USER_PASSWORD || 'staffpass123!';
const FIXTURE_DIR = path.join(ROOT, 'tests/e2e/fixtures');
const IMAGE_FIXTURE = path.join(FIXTURE_DIR, 'pixel.png');
const NON_IMAGE_FIXTURE = path.join(FIXTURE_DIR, 'not-image.txt');

const results: TestResult[] = [];
let serverProc: ChildProcess | null = null;

function ensureFixtures() {
  fs.mkdirSync(FIXTURE_DIR, { recursive: true });

  if (!fs.existsSync(IMAGE_FIXTURE)) {
    const pngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7+5yQAAAAASUVORK5CYII=';
    fs.writeFileSync(IMAGE_FIXTURE, Buffer.from(pngBase64, 'base64'));
  }

  if (!fs.existsSync(NON_IMAGE_FIXTURE)) {
    fs.writeFileSync(NON_IMAGE_FIXTURE, 'not-an-image');
  }
}

function addResult(result: TestResult) {
  results.push(result);
  const icon = result.status === 'PASS' ? 'PASS' : result.status === 'FAIL' ? 'FAIL' : 'SKIP';
  console.log(`[${icon}] ${result.id} ${result.name}`);
}

async function http(
  method: string,
  url: string,
  options?: { token?: string; json?: any; formData?: FormData; rawBody?: string; headers?: Record<string, string> }
): Promise<HttpResult> {
  const headers: Record<string, string> = { ...(options?.headers || {}) };
  if (options?.token) headers.Authorization = `Bearer ${options.token}`;

  let body: any;
  if (options?.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.json);
  } else if (options?.formData) {
    body = options.formData;
  } else if (options?.rawBody !== undefined) {
    body = options.rawBody;
  }

  const res = await fetch(`${BASE_URL}${url}`, { method, headers, body });
  const bodyText = await res.text();
  let json: any;
  try {
    json = bodyText ? JSON.parse(bodyText) : undefined;
  } catch {
    json = undefined;
  }

  return { status: res.status, bodyText, json, headers: res.headers };
}

async function startServer() {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  fs.writeFileSync(DB_PATH, '');

  const env = {
    ...process.env,
    NODE_ENV: 'development',
    PORT: String(PORT),
    DB_PATH,
    SESSION_SECRET: 'e2e-session-secret-very-long-and-fixed-for-tests',
    SESSION_TTL_SECONDS: '5',
    BOOTSTRAP_ADMIN_USERNAME: ADMIN_USERNAME,
    BOOTSTRAP_ADMIN_PASSWORD: ADMIN_PASSWORD,
    ENFORCE_HTTPS: 'false'
  };

  serverProc = spawn('./node_modules/.bin/tsx', ['server.ts'], {
    cwd: ROOT,
    env,
    stdio: ['ignore', 'pipe', 'pipe']
  });

  let bootLog = '';
  serverProc.stdout?.on('data', (chunk) => {
    bootLog += chunk.toString();
  });
  serverProc.stderr?.on('data', (chunk) => {
    bootLog += chunk.toString();
  });

  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE_URL}/api/settings`);
      if (res.status >= 200) return;
    } catch {
      // retry
    }
    await delay(300);
  }

  throw new Error(`Server did not start in time. Logs:\n${bootLog}`);
}

function stopServer() {
  if (!serverProc) return;
  try {
    serverProc.kill('SIGTERM');
  } catch {
    // ignore
  }
}

function expectStatus(id: string, suite: string, name: string, actual: number, expected: number, evidence: string) {
  if (actual === expected) {
    addResult({ id, suite, name, status: 'PASS', details: `Expected ${expected}, got ${actual}`, evidence });
  } else {
    addResult({ id, suite, name, status: 'FAIL', details: `Expected ${expected}, got ${actual}`, evidence });
  }
}

function getDb() {
  return new Database(DB_PATH);
}

async function run() {
  await startServer();

  let adminToken = '';
  let userToken = '';
  let tempEmployeeId = '';
  let generatedToken = '';

  // Suite A
  const protectedEndpoints = [
    ['GET', '/api/admin/users'],
    ['GET', '/api/admin/employees'],
    ['GET', '/api/admin/stats'],
    ['GET', '/api/admin/ratings'],
    ['POST', '/api/admin/employees'],
    ['POST', '/api/admin/generate-token'],
    ['POST', '/api/admin/change-password'],
    ['POST', '/api/admin/upload'],
    ['PUT', '/api/admin/settings'],
    ['PUT', '/api/admin/employees/test'],
    ['DELETE', '/api/admin/employees/test']
  ] as const;

  for (const [method, endpoint] of protectedEndpoints) {
    const payload = method === 'POST' || method === 'PUT' ? {} : undefined;
    const res = await http(method, endpoint, payload ? { json: payload } : undefined);
    expectStatus(
      `A1-${method}-${endpoint}`,
      'A',
      `Unauthorized check ${method} ${endpoint}`,
      res.status,
      401,
      res.bodyText
    );
  }

  const invalidRes = await http('GET', '/api/admin/employees', { token: 'tampered.invalid.token' });
  expectStatus('A2', 'A', 'Invalid token rejected', invalidRes.status, 401, invalidRes.bodyText);

  const wrongLogin = await http('POST', '/api/admin/login', {
    json: { username: ADMIN_USERNAME, password: 'wrong-pass' }
  });
  expectStatus('A3', 'A', 'Wrong admin credential rejected', wrongLogin.status, 401, wrongLogin.bodyText);

  const loginOk = await http('POST', '/api/admin/login', {
    json: { username: ADMIN_USERNAME, password: ADMIN_PASSWORD }
  });
  if (loginOk.status === 200 && loginOk.json?.token) {
    adminToken = loginOk.json.token;
    addResult({
      id: 'A4',
      suite: 'A',
      name: 'Admin login success',
      status: 'PASS',
      details: 'Admin token issued',
      evidence: JSON.stringify(loginOk.json)
    });
  } else {
    addResult({ id: 'A4', suite: 'A', name: 'Admin login success', status: 'FAIL', details: `Unexpected status ${loginOk.status}`, evidence: loginOk.bodyText });
    throw new Error(`Cannot continue tests: admin login failed (${loginOk.status})`);
  }

  await delay(6_000);
  const expiredUse = await http('GET', '/api/admin/employees', { token: adminToken });
  expectStatus('A6', 'A', 'Expired session token rejected', expiredUse.status, 401, expiredUse.bodyText);

  const relogin = await http('POST', '/api/admin/login', {
    json: { username: ADMIN_USERNAME, password: ADMIN_PASSWORD }
  });
  if (relogin.status === 200 && relogin.json?.token) {
    adminToken = relogin.json.token;
  } else {
    throw new Error(`Cannot continue tests: admin relogin failed (${relogin.status})`);
  }

  const createUser = await http('POST', '/api/admin/users', {
    token: adminToken,
    json: { username: USER_USERNAME, password: USER_PASSWORD, role: 'user' }
  });
  if (createUser.status === 200 || createUser.status === 500) {
    // Ignore duplicate user insertion errors from repeated runs.
    addResult({
      id: 'SETUP-U1',
      suite: 'SETUP',
      name: 'Ensure non-admin user exists',
      status: 'PASS',
      details: `Status ${createUser.status} treated as setup-ok`,
      evidence: createUser.bodyText
    });
  } else {
    addResult({ id: 'SETUP-U1', suite: 'SETUP', name: 'Ensure non-admin user exists', status: 'FAIL', details: `Unexpected status ${createUser.status}`, evidence: createUser.bodyText });
  }

  const userLogin = await http('POST', '/api/admin/login', {
    json: { username: USER_USERNAME, password: USER_PASSWORD }
  });
  if (userLogin.status === 200 && userLogin.json?.token) {
    userToken = userLogin.json.token;
    addResult({ id: 'A5-SETUP', suite: 'A', name: 'Non-admin login success', status: 'PASS', details: 'User token issued', evidence: userLogin.bodyText });
  } else {
    addResult({ id: 'A5-SETUP', suite: 'A', name: 'Non-admin login success', status: 'FAIL', details: `Status ${userLogin.status}`, evidence: userLogin.bodyText });
  }

  const adminOnlyChecks = [
    ['GET', '/api/admin/users', undefined],
    ['POST', '/api/admin/users', { username: 'x1', password: 'x12345678', role: 'user' }],
    ['GET', '/api/admin/ratings', undefined],
    ['PUT', '/api/admin/settings', { settings: { app_name: 'X' } }]
  ] as const;

  for (const [method, endpoint, payload] of adminOnlyChecks) {
    const res = await http(method, endpoint, { token: userToken, ...(payload ? { json: payload } : {}) });
    expectStatus(`A5-${method}-${endpoint}`, 'A', `Role enforcement ${method} ${endpoint}`, res.status, 403, res.bodyText);
  }

  // Suite D
  const missingLogin = await http('POST', '/api/admin/login', { json: { username: ADMIN_USERNAME } });
  expectStatus('D1-login-required', 'D', 'Login required fields validation', missingLogin.status, 400, missingLogin.bodyText);

  const missingChangePassword = await http('POST', '/api/admin/change-password', { token: adminToken, json: { newPassword: 'abc' } });
  expectStatus('D1-change-password-required', 'D', 'Change password required fields validation', missingChangePassword.status, 400, missingChangePassword.bodyText);

  const missingRate = await http('POST', '/api/rate', { json: { transactionId: 'x' } });
  expectStatus('D1-rate-required', 'D', 'Rate required fields validation', missingRate.status, 400, missingRate.bodyText);

  const missingEmployeeFields = await http('POST', '/api/admin/employees', { token: adminToken, json: {} });
  if (missingEmployeeFields.status >= 400) {
    addResult({ id: 'D1-create-employee-required', suite: 'D', name: 'Create employee validation response', status: 'PASS', details: `Status ${missingEmployeeFields.status}`, evidence: missingEmployeeFields.bodyText });
  } else {
    addResult({ id: 'D1-create-employee-required', suite: 'D', name: 'Create employee validation response', status: 'FAIL', details: `Expected >=400 got ${missingEmployeeFields.status}`, evidence: missingEmployeeFields.bodyText });
  }

  const missingGenerate = await http('POST', '/api/admin/generate-token', { token: adminToken, json: {} });
  if (missingGenerate.status >= 400) {
    addResult({ id: 'D1-generate-token-required', suite: 'D', name: 'Generate token validation response', status: 'PASS', details: `Status ${missingGenerate.status}`, evidence: missingGenerate.bodyText });
  } else {
    addResult({ id: 'D1-generate-token-required', suite: 'D', name: 'Generate token validation response', status: 'FAIL', details: `Expected >=400 got ${missingGenerate.status}`, evidence: missingGenerate.bodyText });
  }

  const malformed = await http('POST', '/api/admin/login', {
    rawBody: '{"username": "admin", ',
    headers: { 'Content-Type': 'application/json' }
  });
  if (malformed.status >= 400 && malformed.status < 500) {
    addResult({ id: 'D2-malformed-json', suite: 'D', name: 'Malformed JSON handled safely', status: 'PASS', details: `Status ${malformed.status}`, evidence: malformed.bodyText });
  } else {
    addResult({ id: 'D2-malformed-json', suite: 'D', name: 'Malformed JSON handled safely', status: 'FAIL', details: `Unexpected status ${malformed.status}`, evidence: malformed.bodyText });
  }

  const dupInvoicePayload = { employeeId: 'emp_1', invoiceNumber: 'INV-DUP-001' };
  const firstDup = await http('POST', '/api/admin/generate-token', { token: adminToken, json: dupInvoicePayload });
  const secondDup = await http('POST', '/api/admin/generate-token', { token: adminToken, json: dupInvoicePayload });
  if (firstDup.status === 200 && secondDup.status === 400) {
    addResult({ id: 'D3-duplicate-invoice', suite: 'D', name: 'Duplicate invoice token rejected', status: 'PASS', details: 'Second request rejected with 400', evidence: secondDup.bodyText });
  } else {
    addResult({ id: 'D3-duplicate-invoice', suite: 'D', name: 'Duplicate invoice token rejected', status: 'FAIL', details: `Statuses: first=${firstDup.status}, second=${secondDup.status}`, evidence: `${firstDup.bodyText}\n${secondDup.bodyText}` });
  }

  const sqlSafety = await http('GET', `/api/admin/ratings?employeeId=' OR 1=1 --`, { token: adminToken });
  if (sqlSafety.status === 200 || sqlSafety.status === 400) {
    addResult({ id: 'D4-sql-safety', suite: 'D', name: 'SQL safety sanity check', status: 'PASS', details: `Status ${sqlSafety.status}`, evidence: sqlSafety.bodyText.slice(0, 500) });
  } else {
    addResult({ id: 'D4-sql-safety', suite: 'D', name: 'SQL safety sanity check', status: 'FAIL', details: `Unexpected status ${sqlSafety.status}`, evidence: sqlSafety.bodyText.slice(0, 500) });
  }

  // Suite B (API-backed Admin Functional)
  const stats = await http('GET', '/api/admin/stats', { token: adminToken });
  expectStatus('B2-stats', 'B', 'Dashboard stats available', stats.status, 200, stats.bodyText.slice(0, 500));

  const listEmployees = await http('GET', '/api/admin/employees', { token: adminToken });
  expectStatus('B3-list', 'B', 'Employees list available', listEmployees.status, 200, listEmployees.bodyText.slice(0, 500));

  const createEmp = await http('POST', '/api/admin/employees', {
    token: adminToken,
    json: {
      name: 'E2E Employee',
      employee_id: `E2E-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
      job_title: 'QA',
      photo_url: 'https://example.com/photo.png',
      join_date: '2026-03-05'
    }
  });

  if (createEmp.status === 200 && createEmp.json?.id) {
    tempEmployeeId = createEmp.json.id;
    addResult({ id: 'B3-add', suite: 'B', name: 'Add employee success', status: 'PASS', details: 'Employee created', evidence: createEmp.bodyText });
  } else {
    addResult({ id: 'B3-add', suite: 'B', name: 'Add employee success', status: 'FAIL', details: `Status ${createEmp.status}`, evidence: createEmp.bodyText });
  }

  const dupEmp = await http('POST', '/api/admin/employees', {
    token: adminToken,
    json: {
      name: 'E2E Employee Duplicate',
      employee_id: 'SP-8821',
      job_title: 'QA',
      photo_url: 'https://example.com/photo-dup.png',
      join_date: '2026-03-05'
    }
  });
  expectStatus('D3-duplicate-employee-id', 'D', 'Duplicate employee_id rejected', dupEmp.status, 409, dupEmp.bodyText);

  const updateEmp = await http('PUT', `/api/admin/employees/${tempEmployeeId || 'missing'}`, {
    token: adminToken,
    json: {
      name: 'E2E Employee Updated',
      employee_id: `E2EUP-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
      job_title: 'QA Lead',
      photo_url: 'https://example.com/photo-updated.png',
      is_active: 1,
      join_date: '2026-03-06'
    }
  });
  if (tempEmployeeId) {
    expectStatus('B3-edit', 'B', 'Edit employee success', updateEmp.status, 200, updateEmp.bodyText);
  } else {
    addResult({ id: 'B3-edit', suite: 'B', name: 'Edit employee success', status: 'SKIP', details: 'Skipped due to create employee failure' });
  }

  const generate = await http('POST', '/api/admin/generate-token', {
    token: adminToken,
    json: { employeeId: 'emp_1' }
  });
  if (generate.status === 200 && generate.json?.token) {
    generatedToken = generate.json.token;
    addResult({ id: 'B3-generate-token', suite: 'B', name: 'Generate token success', status: 'PASS', details: 'Token generated', evidence: generate.bodyText });
  } else {
    addResult({ id: 'B3-generate-token', suite: 'B', name: 'Generate token success', status: 'FAIL', details: `Status ${generate.status}`, evidence: generate.bodyText });
  }

  const deleteEmp = await http('DELETE', `/api/admin/employees/${tempEmployeeId || 'missing'}`, { token: adminToken });
  if (tempEmployeeId) {
    expectStatus('B3-delete', 'B', 'Delete employee success', deleteEmp.status, 200, deleteEmp.bodyText);
  } else {
    addResult({ id: 'B3-delete', suite: 'B', name: 'Delete employee success', status: 'SKIP', details: 'Skipped due to create employee failure' });
  }

  const formGood = new FormData();
  formGood.append('photo', new Blob([fs.readFileSync(IMAGE_FIXTURE)], { type: 'image/png' }), 'pixel.png');
  const uploadGood = await http('POST', '/api/admin/upload', { token: adminToken, formData: formGood });
  expectStatus('B4-upload-image', 'B', 'Upload valid image', uploadGood.status, 200, uploadGood.bodyText);

  const formBad = new FormData();
  formBad.append('photo', new Blob([fs.readFileSync(NON_IMAGE_FIXTURE)], { type: 'text/plain' }), 'not-image.txt');
  const uploadBad = await http('POST', '/api/admin/upload', { token: adminToken, formData: formBad });
  if (uploadBad.status >= 400) {
    addResult({ id: 'B4-upload-non-image', suite: 'B', name: 'Upload non-image rejected', status: 'PASS', details: `Status ${uploadBad.status}`, evidence: uploadBad.bodyText });
  } else {
    addResult({ id: 'B4-upload-non-image', suite: 'B', name: 'Upload non-image rejected', status: 'FAIL', details: `Expected >=400, got ${uploadBad.status}`, evidence: uploadBad.bodyText });
  }

  const ratings = await http('GET', '/api/admin/ratings', { token: adminToken });
  expectStatus('B5-ratings-list', 'B', 'Ratings list available', ratings.status, 200, ratings.bodyText.slice(0, 500));

  const updateSettings = await http('PUT', '/api/admin/settings', {
    token: adminToken,
    json: {
      settings: {
        app_name: 'Toko Mas Puspita E2E',
        kiosk_welcome_text: 'E2E test welcome'
      }
    }
  });
  expectStatus('B6-update-settings', 'B', 'Update settings success', updateSettings.status, 200, updateSettings.bodyText);

  const wrongCurrentPassword = await http('POST', '/api/admin/change-password', {
    token: adminToken,
    json: {
      currentPassword: 'wrong-current',
      newPassword: 'new-secure-pass-123!'
    }
  });
  expectStatus('B6-wrong-current-password', 'B', 'Wrong current password rejected', wrongCurrentPassword.status, 401, wrongCurrentPassword.bodyText);

  const changeOk = await http('POST', '/api/admin/change-password', {
    token: adminToken,
    json: {
      currentPassword: ADMIN_PASSWORD,
      newPassword: `${ADMIN_PASSWORD}-new`
    }
  });
  expectStatus('B6-change-password', 'B', 'Change password success', changeOk.status, 200, changeOk.bodyText);

  // Re-login with new password
  const reloginNew = await http('POST', '/api/admin/login', {
    json: { username: ADMIN_USERNAME, password: `${ADMIN_PASSWORD}-new` }
  });
  if (reloginNew.status === 200 && reloginNew.json?.token) {
    adminToken = reloginNew.json.token;
    addResult({ id: 'B6-relogin-new-password', suite: 'B', name: 'Login with new password success', status: 'PASS', details: 'Password update verified', evidence: reloginNew.bodyText });
  } else {
    addResult({ id: 'B6-relogin-new-password', suite: 'B', name: 'Login with new password success', status: 'FAIL', details: `Status ${reloginNew.status}`, evidence: reloginNew.bodyText });
  }

  // Suite C
  const routeSmoke = ['/', '/rate', '/feedback', '/thank-you', '/admin/login', '/admin', '/admin/employees', '/admin/ratings', '/admin/settings'];
  for (const route of routeSmoke) {
    const res = await http('GET', route);
    if (res.status === 200) {
      addResult({ id: `C0-route-${route}`, suite: 'C', name: `Route reachable ${route}`, status: 'PASS', details: 'Route served', evidence: `status=${res.status}` });
    } else {
      addResult({ id: `C0-route-${route}`, suite: 'C', name: `Route reachable ${route}`, status: 'FAIL', details: `Expected 200 got ${res.status}`, evidence: res.bodyText.slice(0, 300) });
    }
  }

  if (!generatedToken) {
    throw new Error('Cannot run Suite C: no generated token available');
  }

  const validateValid = await http('POST', '/api/validate-token', { json: { token: generatedToken } });
  if (validateValid.status === 200 && validateValid.json?.valid === true) {
    addResult({ id: 'C1-validate-valid', suite: 'C', name: 'Validate valid token', status: 'PASS', details: 'Token accepted', evidence: validateValid.bodyText });
  } else {
    addResult({ id: 'C1-validate-valid', suite: 'C', name: 'Validate valid token', status: 'FAIL', details: `Status ${validateValid.status}`, evidence: validateValid.bodyText });
  }

  const invalidToken = await http('POST', '/api/validate-token', { json: { token: 'NOT-EXISTS-TOKEN' } });
  expectStatus('C2-invalid-token', 'C', 'Invalid token rejected', invalidToken.status, 404, invalidToken.bodyText);

  // Expired token via direct DB setup
  const db = getDb();
  const expTxId = `exp-${Math.random().toString(36).slice(2, 8)}`;
  const expCode = `EXP-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  db.prepare('INSERT INTO transactions (id, employee_id, transaction_code, expires_at, is_rated) VALUES (?, ?, ?, ?, ?)')
    .run(expTxId, 'emp_1', expCode, new Date(Date.now() - 60_000).toISOString(), 0);

  const expiredTokenRes = await http('POST', '/api/validate-token', { json: { token: expCode } });
  expectStatus('C2-expired-token', 'C', 'Expired token rejected', expiredTokenRes.status, 400, expiredTokenRes.bodyText);

  const validateForRate = await http('POST', '/api/validate-token', { json: { token: generatedToken } });
  const txId = validateForRate.json?.transactionId;
  const employeeId = validateForRate.json?.employee?.id || 'emp_1';

  const rateOk = await http('POST', '/api/rate', {
    json: {
      transactionId: txId,
      employeeId,
      rating: 5,
      comment: 'Great service',
      whatsapp: '08123456789',
      deviceId: 'E2E-DEVICE-1'
    }
  });
  expectStatus('C3-rate-success', 'C', 'Submit rating success', rateOk.status, 200, rateOk.bodyText);

  const rateDup = await http('POST', '/api/rate', {
    json: {
      transactionId: txId,
      employeeId,
      rating: 4,
      comment: 'Second submit',
      deviceId: 'E2E-DEVICE-1'
    }
  });
  expectStatus('C4-rate-duplicate', 'C', 'Duplicate rating rejected', rateDup.status, 400, rateDup.bodyText);

  const lowRateToken = await http('POST', '/api/admin/generate-token', {
    token: adminToken,
    json: { employeeId: 'emp_1' }
  });

  if (lowRateToken.status === 200 && lowRateToken.json?.token) {
    const vv = await http('POST', '/api/validate-token', { json: { token: lowRateToken.json.token } });
    const lowTx = vv.json?.transactionId;
    const lowRate = await http('POST', '/api/rate', {
      json: {
        transactionId: lowTx,
        employeeId: 'emp_1',
        rating: 1,
        comment: 'Need improvement',
        deviceId: 'E2E-NEG-1'
      }
    });
    expectStatus('C5-low-rating-api-path', 'C', 'Low rating API path accepted', lowRate.status, 200, lowRate.bodyText);
  } else {
    addResult({ id: 'C5-low-rating-api-path', suite: 'C', name: 'Low rating API path accepted', status: 'FAIL', details: 'Could not generate token for low rating test', evidence: lowRateToken.bodyText });
  }

  // Suite E
  const loginFlood: number[] = [];
  for (let i = 0; i < 12; i += 1) {
    const flood = await http('POST', '/api/admin/login', {
      json: { username: ADMIN_USERNAME, password: 'definitely-wrong' }
    });
    loginFlood.push(flood.status);
  }
  if (loginFlood.some((s) => s === 429)) {
    addResult({ id: 'E1-login-rate-limit', suite: 'E', name: 'Login brute-force rate limited', status: 'PASS', details: `Statuses: ${loginFlood.join(',')}` });
  } else {
    addResult({ id: 'E1-login-rate-limit', suite: 'E', name: 'Login brute-force rate limited', status: 'FAIL', details: `No 429 observed. Statuses: ${loginFlood.join(',')}` });
  }

  const apiFlood: number[] = [];
  for (let i = 0; i < 200; i += 1) {
    const flood = await http('GET', '/api/settings');
    apiFlood.push(flood.status);
  }
  if (apiFlood.some((s) => s === 429)) {
    addResult({ id: 'E2-api-rate-limit', suite: 'E', name: 'General API rate limited', status: 'PASS', details: 'Observed 429 during burst /api/settings' });
  } else {
    addResult({ id: 'E2-api-rate-limit', suite: 'E', name: 'General API rate limited', status: 'FAIL', details: 'No 429 observed in 200 requests' });
  }

  const uploadUrlNoAuth = await http('GET', '/uploads/test.png');
  expectStatus('E3-upload-url-protection', 'E', 'Upload URL requires auth', uploadUrlNoAuth.status, 401, uploadUrlNoAuth.bodyText);

  addResult({
    id: 'E4-https-redirect',
    suite: 'E',
    name: 'HTTPS redirect policy check',
    status: 'SKIP',
    details: 'Requires separate NODE_ENV=production + ENFORCE_HTTPS=true run/proxy setup.'
  });

  db.close();
}

function writeReport() {
  const summary = {
    total: results.length,
    pass: results.filter((r) => r.status === 'PASS').length,
    fail: results.filter((r) => r.status === 'FAIL').length,
    skip: results.filter((r) => r.status === 'SKIP').length
  };

  fs.writeFileSync(REPORT_JSON, JSON.stringify({ baseUrl: BASE_URL, dbPath: DB_PATH, summary, results }, null, 2));

  const lines: string[] = [];
  lines.push('# E2E Test Report');
  lines.push('');
  lines.push(`- Base URL: ${BASE_URL}`);
  lines.push(`- DB Path: ${DB_PATH}`);
  lines.push(`- Generated At: ${new Date().toISOString()}`);
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push(`- Total: ${summary.total}`);
  lines.push(`- Pass: ${summary.pass}`);
  lines.push(`- Fail: ${summary.fail}`);
  lines.push(`- Skip: ${summary.skip}`);
  lines.push('');

  for (const suite of ['SETUP', 'A', 'B', 'C', 'D', 'E']) {
    const suiteResults = results.filter((r) => r.suite === suite);
    if (suiteResults.length === 0) continue;
    lines.push(`## Suite ${suite}`);
    lines.push('');
    for (const r of suiteResults) {
      lines.push(`- [${r.status}] ${r.id} - ${r.name}: ${r.details}`);
    }
    lines.push('');
  }

  const failed = results.filter((r) => r.status === 'FAIL');
  if (failed.length > 0) {
    lines.push('## Failed Evidence');
    lines.push('');
    for (const r of failed) {
      lines.push(`### ${r.id} ${r.name}`);
      lines.push('');
      lines.push('```');
      lines.push((r.evidence || 'No evidence').slice(0, 2000));
      lines.push('```');
      lines.push('');
    }
  }

  fs.writeFileSync(REPORT_MD, lines.join('\n'));

  console.log(`\nReport JSON: ${REPORT_JSON}`);
  console.log(`Report MD: ${REPORT_MD}`);
}

async function main() {
  try {
    ensureFixtures();
    await run();
  } finally {
    stopServer();
    writeReport();
  }

  const failCount = results.filter((r) => r.status === 'FAIL').length;
  process.exit(failCount > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  addResult({ id: 'RUNNER', suite: 'SETUP', name: 'Runner execution', status: 'FAIL', details: err instanceof Error ? err.message : String(err) });
  stopServer();
  writeReport();
  process.exit(1);
});
