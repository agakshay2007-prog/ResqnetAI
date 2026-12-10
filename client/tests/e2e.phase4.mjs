import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(clientRoot, '..');
const serverRoot = path.join(repoRoot, 'server');

const API_PORT = 5055;
const PREVIEW_PORT = 4173;
const API_ORIGIN = `http://127.0.0.1:${API_PORT}`;
const FRONTEND_URL = `http://127.0.0.1:${PREVIEW_PORT}`;

const results = {
  passed: [],
  failed: [],
  offlineScenarios: [],
  securityChecks: [],
  responsiveChecks: []
};

function recordPass(name, detail = '') {
  results.passed.push({ name, detail });
  console.log(`✔ PASS: ${name}${detail ? ` — ${detail}` : ''}`);
}

function recordFail(name, err) {
  results.failed.push({ name, error: err?.message || String(err) });
  console.error(`✖ FAIL: ${name} — ${err?.stack || err}`);
}

async function runStep(name, fn, bucket = null) {
  try {
    const out = await fn();
    recordPass(name, typeof out === 'string' ? out : '');
    if (bucket) results[bucket].push({ name, status: 'PASSED' });
    return out;
  } catch (err) {
    recordFail(name, err);
    if (bucket) results[bucket].push({ name, status: 'FAILED', error: err.message });
    throw err;
  }
}

async function waitForHttp(url, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function runSyncCommand(command, args, cwd, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env: { ...process.env, ...env },
      shell: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let out = '';
    child.stdout.on('data', (d) => {
      out += d.toString();
    });
    child.stderr.on('data', (d) => {
      out += d.toString();
    });
    child.on('exit', (code) => {
      if (code === 0) resolve(out);
      else reject(new Error(`${command} ${args.join(' ')} exited ${code}:\n${out}`));
    });
  });
}

async function loginViaUi(page, email, password) {
  await page.goto(`${FRONTEND_URL}/login`, { waitUntil: 'networkidle' });
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', password);
  await page.click('button[type="submit"]');
  await page.waitForFunction(() => !window.location.pathname.endsWith('/login'), { timeout: 15000 });
  await page.waitForLoadState('networkidle');
}

async function clearSession(page) {
  await page.evaluate(() => {
    localStorage.removeItem('resqnet_token');
    localStorage.removeItem('resqnet_user_profile');
  });
}

async function main() {
  console.log('--- Phase 4 E2E Verification Setup ---');
  await runSyncCommand('npm.cmd', ['run', 'build'], clientRoot, {
    VITE_API_URL: `${API_ORIGIN}/api`,
    VITE_SOCKET_URL: API_ORIGIN
  });

  const cachedMongoDir = path.join(serverRoot, 'node_modules', '.cache', 'mongodb-memory-server');
  const serverEnv = {
    ...process.env,
    PORT: String(API_PORT),
    USE_IN_MEMORY_DB: 'true',
    NODE_ENV: 'development',
    CLIENT_URL: FRONTEND_URL,
    JWT_SECRET: 'phase4_e2e_jwt_secret_key_for_verification_only_32chars'
  };
  if (fs.existsSync(cachedMongoDir)) {
    serverEnv.MONGOMS_DOWNLOAD_DIR = cachedMongoDir;
  }

  const serverProc = spawn('node', ['server.js'], {
    cwd: serverRoot,
    env: serverEnv,
    stdio: ['ignore', 'pipe', 'pipe']
  });

  const previewProc = spawn(
    'npx.cmd',
    ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PREVIEW_PORT), '--strictPort'],
    {
      cwd: clientRoot,
      shell: true,
      stdio: ['ignore', 'pipe', 'pipe']
    }
  );

  const serverLogs = [];
  serverProc.stdout.on('data', (d) => serverLogs.push(d.toString()));
  serverProc.stderr.on('data', (d) => serverLogs.push(d.toString()));

  let browser;
  try {
    try {
      await waitForHttp(`${API_ORIGIN}/api/health`, 60000);
      await waitForHttp(FRONTEND_URL, 30000);
    } catch (waitErr) {
      throw new Error(`${waitErr.message}\nServer logs:\n${serverLogs.join('')}`);
    }
    console.log(`Backend healthy at ${API_ORIGIN}, Preview healthy at ${FRONTEND_URL}`);

    browser = await chromium.launch({ headless: true });

    // =========================================================================
    // 1. CITIZEN COMPLETE WORKFLOW
    // =========================================================================
    const citizenContext = await browser.newContext({
      viewport: { width: 1366, height: 768 },
      geolocation: { latitude: 12.8461, longitude: 77.6615 },
      permissions: ['geolocation']
    });
    const citizenPage = await citizenContext.newPage();
    const pageErrors = [];
    citizenPage.on('pageerror', (e) => pageErrors.push(e.message));

    const uniqueCitizenEmail = `phase4.citizen.${Date.now()}@resqnet.ai`;

    await runStep('Citizen 1: Landing page & navigation to registration', async () => {
      await citizenPage.goto(FRONTEND_URL, { waitUntil: 'networkidle' });
      const title = await citizenPage.textContent('body');
      assert.ok(title.includes('RESQNET AI'));
      await citizenPage.goto(`${FRONTEND_URL}/register`, { waitUntil: 'networkidle' });
    });

    await runStep('Citizen 2: Registration & redirect to Citizen Dashboard', async () => {
      await citizenPage.fill('input[placeholder="Ananya Sharma"]', 'Phase4 Citizen');
      await citizenPage.fill('input[placeholder="ananya@example.com"]', uniqueCitizenEmail);
      await citizenPage.fill('input[type="password"]', 'Citizen@123');
      const phoneInput = citizenPage.locator('input[placeholder*="98450"]');
      if ((await phoneInput.count()) > 0) {
        await phoneInput.fill('+91-98450-55555');
      }
      await citizenPage.click('button[type="submit"]');
      await citizenPage.waitForURL('**/citizen', { timeout: 15000 });
    });

    await runStep('Citizen 3: Profile editing persists across reload', async () => {
      await citizenPage.goto(`${FRONTEND_URL}/profile`, { waitUntil: 'networkidle' });
      const inputs = citizenPage.locator('form input');
      await inputs.nth(0).fill('Phase4 Citizen Updated');
      await inputs.nth(1).fill('+91-99001-12345');
      await inputs.nth(2).fill('Koramangala');
      await citizenPage.click('button[type="submit"]');
      await citizenPage.waitForSelector('text=Profile updated successfully', { timeout: 10000 });
      await citizenPage.reload({ waitUntil: 'networkidle' });
      const persistedName = await citizenPage.locator('form input').nth(0).inputValue();
      assert.equal(persistedName, 'Phase4 Citizen Updated');
    });

    const citizenReportTitle = `Phase4 Electronic City Flood ${Date.now()}`;
    await runStep('Citizen 4-6: GPS detect, manual map pin adjust & emergency report submit', async () => {
      await citizenPage.goto(`${FRONTEND_URL}/citizen/report`, { waitUntil: 'networkidle' });
      await citizenPage.click('button:has-text("Detect My Current Location")');
      await citizenPage.waitForSelector('text=Device GPS', { timeout: 10000 });

      // Test manual coordinate/map adjustment + confirmation
      const latInput = citizenPage.locator('label:has-text("Latitude") + input');
      const lngInput = citizenPage.locator('label:has-text("Longitude") + input');
      await latInput.fill('12.8475');
      await lngInput.fill('77.6625');
      await citizenPage.click('button:has-text("Confirm Location")');
      await citizenPage.waitForSelector('text=Location Confirmed', { timeout: 5000 });

      await citizenPage.fill('input[placeholder*="Flood waterlogging"]', citizenReportTitle);
      await citizenPage.fill(
        'textarea',
        'Flood emergency in Electronic City Phase 1 requiring drinking water and food packets for 20 stranded citizens.'
      );
      await citizenPage.click('button[type="submit"]');
      await citizenPage.waitForURL('**/citizen/requests', { timeout: 15000 });
    });

    await runStep('Citizen 7-9: Emergency history, notifications & tracking page load', async () => {
      await citizenPage.waitForSelector(`text=${citizenReportTitle}`, { timeout: 10000 });
      await citizenPage.goto(`${FRONTEND_URL}/citizen/notifications`, { waitUntil: 'networkidle' });
      await citizenPage.goto(`${FRONTEND_URL}/citizen/tracking`, { waitUntil: 'networkidle' });
      await citizenPage.waitForSelector('.leaflet-container', { timeout: 10000 });
    });

    // Get Citizen JWT from localStorage for backend security/sync assertions
    const citizenJwt = await citizenPage.evaluate(() => localStorage.getItem('resqnet_token'));
    assert.ok(citizenJwt);

    // =========================================================================
    // 2. ADMIN COMPLETE WORKFLOW
    // =========================================================================
    const adminContext = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const adminPage = await adminContext.newPage();
    adminPage.on('pageerror', (e) => pageErrors.push(e.message));

    await runStep('Admin 1-2: Login & Command Centre KPIs + Leaflet Map', async () => {
      await loginViaUi(adminPage, 'admin@resqnet.ai', 'Admin@123');
      await adminPage.waitForURL('**/admin', { timeout: 15000 });
      await adminPage.waitForSelector('text=Total Emergencies', { timeout: 10000 });
      await adminPage.waitForSelector('.leaflet-container', { timeout: 10000 });
      await adminPage.waitForSelector(`text=${citizenReportTitle}`, { timeout: 10000 });
    });

    await runStep('Admin 3-6: Run 5-Agent Coordination (INITIATE AI RESPONSE) on Citizen Emergency', async () => {
      const targetRow = adminPage.locator('tr', { hasText: citizenReportTitle });
      await targetRow.locator('button:has-text("INITIATE AI RESPONSE")').click();
      await adminPage.waitForSelector('text=AI Swarm Execution:', { timeout: 20000 });
      const modalText = await adminPage.locator('div.fixed').first().textContent();
      assert.ok(modalText.includes('Emergency Detection Agent'));
      assert.ok(modalText.includes('Supply Management Agent'));
      assert.ok(modalText.includes('Route Intelligence Agent'));
      assert.ok(modalText.includes('Dispatch Agent'));
      assert.ok(modalText.includes('Coordination Agent'));
      assert.ok(modalText.includes('Relief Order Allocated: ORD-'));
      await adminPage.locator('div.fixed button').first().click();
      await adminPage.waitForSelector('text=AI Swarm Execution:', { state: 'detached', timeout: 5000 }).catch(() => {});
    });

    await runStep('Admin 7: Emergency Management filters & Warehouse creation', async () => {
      await adminPage.goto(`${FRONTEND_URL}/admin/emergencies`, { waitUntil: 'networkidle' });
      await adminPage.waitForSelector(`text=${citizenReportTitle}`, { timeout: 10000 });

      await adminPage.goto(`${FRONTEND_URL}/admin/warehouses`, { waitUntil: 'networkidle' });
      const code = `P4-${Date.now().toString().slice(-4)}`;
      const whInputs = adminPage.locator('form input[type="text"]');
      await whInputs.nth(0).fill(`Phase4 Peenya Hub ${code}`);
      await whInputs.nth(1).fill(code);
      await adminPage.click('button:has-text("Create Warehouse"), button:has-text("Add Warehouse")');
      await adminPage.waitForSelector(`text=${code}`, { timeout: 10000 });
    });

    await runStep('Admin 8-10: Inventory, Vehicle, User Management & Recharts Analytics', async () => {
      await adminPage.goto(`${FRONTEND_URL}/admin/inventory`, { waitUntil: 'networkidle' });
      await adminPage.waitForSelector('td:has-text("Drinking Water")', { timeout: 10000 });

      await adminPage.goto(`${FRONTEND_URL}/admin/vehicles`, { waitUntil: 'networkidle' });
      await adminPage.waitForSelector('div.font-mono:has-text("RESQ-")', { timeout: 10000 });
      await adminPage.fill('input[placeholder="RESQ-VH-08"]', 'RESQ-P4-09');
      await adminPage.fill('input[placeholder="HSR Rapid Van"]', 'Phase4 Peenya Rapid Van');
      await adminPage.click('button:has-text("Add Vehicle")');
      await adminPage.waitForSelector('div.font-mono:has-text("RESQ-P4-09")', { timeout: 10000 });

      await adminPage.goto(`${FRONTEND_URL}/admin/users`, { waitUntil: 'networkidle' });
      await adminPage.waitForSelector(`text=${uniqueCitizenEmail}`, { timeout: 10000 });

      await adminPage.goto(`${FRONTEND_URL}/admin/analytics`, { waitUntil: 'networkidle' });
      await adminPage.waitForSelector('.recharts-wrapper', { timeout: 15000 });
    });

    await runStep('Admin 11: Delivery progression & Failed Delivery recovery via UI', async () => {
      await adminPage.goto(`${FRONTEND_URL}/admin/deliveries`, { waitUntil: 'networkidle' });
      await adminPage.waitForSelector(`text=${citizenReportTitle}`, { timeout: 10000 });

      // Mark one active delivery as DISPATCHED, then simulate failure on another or create another emergency via API & fail it cleanly
      const adminJwt = await adminPage.evaluate(() => localStorage.getItem('resqnet_token'));
      const createRes = await fetch(`${API_ORIGIN}/api/emergencies`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${citizenJwt}`
        },
        body: JSON.stringify({
          title: 'Phase4 Failed Delivery Drill Emergency',
          description: 'Emergency used to test Admin Delivery failure & vehicle release recovery in UI.',
          category: 'Fire',
          severity: 'HIGH',
          locationName: 'Whitefield',
          latitude: 12.9698,
          longitude: 77.75,
          affectedPeople: 5,
          requiredSupplies: [{ item: 'First Aid Kits', quantity: 5, unit: 'kits' }],
          contactInfo: '+91-98450-11223'
        })
      });
      const createdJson = await createRes.json();
      assert.equal(createRes.status, 201);

      const coordRes = await fetch(`${API_ORIGIN}/api/agents/coordinate/${createdJson.emergency._id}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminJwt}` }
      });
      assert.equal(coordRes.status, 200);

      await adminPage.reload({ waitUntil: 'networkidle' });
      const failCard = adminPage.locator('div.rounded-xl', {
        hasText: 'Phase4 Failed Delivery Drill Emergency'
      }).first();
      await failCard.locator('button:has-text("FAILED"), button:has-text("Mark Failed"), button:has-text("Report Failure")').first().click();
      await adminPage.waitForSelector('text=updated to FAILED', { timeout: 10000 });
    });

    // =========================================================================
    // 3. WAREHOUSE MANAGER WORKFLOW
    // =========================================================================
    const whContext = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const whPage = await whContext.newPage();
    whPage.on('pageerror', (e) => pageErrors.push(e.message));

    await runStep('Warehouse 1-4: Manager dashboard, inventory update, tx audit & dispatch progression', async () => {
      await loginViaUi(whPage, 'warehouse@resqnet.ai', 'Warehouse@123');
      await whPage.waitForURL('**/warehouse', { timeout: 15000 });
      await whPage.waitForSelector('text=Current Hub Stock', { timeout: 10000 });

      await whPage.goto(`${FRONTEND_URL}/warehouse/inventory`, { waitUntil: 'networkidle' });
      const plusBtn = whPage.locator('button:has-text("+50")').first();
      await plusBtn.click();
      await whPage.waitForSelector('text=Adjusted stock by +50', { timeout: 10000 });

      await whPage.goto(`${FRONTEND_URL}/warehouse/requests`, { waitUntil: 'networkidle' });
      const confirmBtn = whPage.locator('button:has-text("Confirm Stock & Dispatch")').first();
      if ((await confirmBtn.count()) > 0) {
        await confirmBtn.click();
        await whPage.waitForSelector('text=updated to DISPATCHED', { timeout: 10000 });
      }
      const inTransitBtn = whPage.locator('button:has-text("Mark In Transit")').first();
      if ((await inTransitBtn.count()) > 0) {
        await inTransitBtn.click();
        await whPage.waitForSelector('text=updated to IN_TRANSIT', { timeout: 10000 });
      }
      const deliveredBtn = whPage.locator('button:has-text("Confirm Delivered")').first();
      if ((await deliveredBtn.count()) > 0) {
        await deliveredBtn.click();
        await whPage.waitForSelector('text=updated to DELIVERED', { timeout: 10000 });
      }

      // Check Citizen Tracking sees progression
      await citizenPage.goto(`${FRONTEND_URL}/citizen/tracking`, { waitUntil: 'networkidle' });
      await citizenPage.waitForSelector(`text=${citizenReportTitle}`, { timeout: 10000 });
    });

    // =========================================================================
    // 4. REAL OFFLINE BROWSER & PWA TESTING
    // =========================================================================
    const offlineContext = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const offlinePage = await offlineContext.newPage();
    offlinePage.on('pageerror', (e) => pageErrors.push(e.message));

    const offlineReportTitle = `Offline Real Browser Queue ${Date.now()}`;

    await runStep(
      'Offline PWA 1: Verify Service Worker registered & activated in production preview',
      async () => {
        await loginViaUi(offlinePage, uniqueCitizenEmail, 'Citizen@123');
        // Wait for SW registration and controller activation
        const swReady = await offlinePage.evaluate(async () => {
          if (!('serviceWorker' in navigator)) return { supported: false };
          const reg = await navigator.serviceWorker.ready;
          return {
            supported: true,
            activeState: reg.active?.state || null,
            scriptURL: reg.active?.scriptURL || null
          };
        });
        assert.equal(swReady.supported, true);
        assert.equal(swReady.activeState, 'activated');

        // Navigate once online so page is controlled by SW and Vite chunks are cached cleanly
        await offlinePage.goto(`${FRONTEND_URL}/citizen/report`, { waitUntil: 'networkidle' });
        await offlinePage.waitForSelector('text=ONLINE', { timeout: 10000 });
      },
      'offlineScenarios'
    );

    await runStep(
      'Offline PWA 2: Switch browser offline, reload page via SW shell, save draft & queue report',
      async () => {
        await offlineContext.setOffline(true);
        await offlinePage.evaluate(() => window.dispatchEvent(new Event('offline')));
        await offlinePage.waitForSelector('text=OFFLINE', { timeout: 10000 });

        // Refresh while completely offline!
        await offlinePage.reload({ waitUntil: 'domcontentloaded' });
        await offlinePage.waitForSelector('text=Offline Drafting Mode Active', { timeout: 15000 });

        // First save incomplete draft (DRAFT)
        await offlinePage.fill('input[placeholder*="Flood waterlogging"]', 'Partial Incomplete Draft Title');
        await offlinePage.click('button:has-text("Save Incomplete Draft")');
        await offlinePage.waitForSelector('text=Incomplete emergency draft saved locally', { timeout: 10000 });

        // Now complete and queue PENDING_SYNC emergency report
        await offlinePage.fill('input[placeholder*="Flood waterlogging"]', offlineReportTitle);
        await offlinePage.fill(
          'textarea',
          'Offline queued report verifying IndexedDB persistence across offline browser refresh.'
        );
        await offlinePage.click('button:has-text("Queue Offline (Pending Sync)")');
        await offlinePage.waitForURL('**/citizen/requests', { timeout: 15000 });
        await offlinePage.waitForSelector(`text=${offlineReportTitle}`, { timeout: 10000 });
        await offlinePage.waitForSelector('text=PENDING_SYNC', { timeout: 10000 });

        // Refresh /citizen/requests while offline -> IndexedDB persistence + 112 notice check
        await offlinePage.reload({ waitUntil: 'domcontentloaded' });
        await offlinePage.waitForSelector(`text=${offlineReportTitle}`, { timeout: 15000 });
        await offlinePage.waitForSelector('text=NOT yet reached emergency administrators', { timeout: 10000 });

        // Verify backend does NOT have this report yet
        const srvRes = await fetch(`${API_ORIGIN}/api/emergencies`, {
          headers: { Authorization: `Bearer ${citizenJwt}` }
        });
        const srvJson = await srvRes.json();
        assert.equal(
          srvJson.emergencies.some((e) => e.title === offlineReportTitle),
          false,
          'Offline queued emergency must NOT exist on server prior to sync confirmation'
        );
      },
      'offlineScenarios'
    );

    await runStep(
      'Offline PWA 3: Reconnect without auto-submit, handle failed sync, retry & verify 1 server emergency',
      async () => {
        await offlineContext.setOffline(false);
        await offlinePage.evaluate(() => window.dispatchEvent(new Event('online')));
        await offlinePage.waitForSelector('text=SYNC REQUIRED', { timeout: 15000 });

        // Wait 1.5s to verify NO automatic background submission occurs
        await offlinePage.waitForTimeout(1500);
        const beforeConfirm = await fetch(`${API_ORIGIN}/api/emergencies`, {
          headers: { Authorization: `Bearer ${citizenJwt}` }
        }).then((r) => r.json());
        assert.equal(
          beforeConfirm.emergencies.some((e) => e.title === offlineReportTitle),
          false,
          'Must NOT auto-submit without explicit user confirmation'
        );

        // Simulate transient server 503 failure on first sync attempt
        let failOnce = true;
        await offlinePage.route('**/api/emergencies', async (route) => {
          if (route.request().method() === 'POST' && failOnce) {
            failOnce = false;
            return route.fulfill({
              status: 503,
              contentType: 'application/json',
              body: JSON.stringify({ message: 'Simulated gateway timeout 503' })
            });
          }
          return route.continue();
        });

        await offlinePage.click('button:has-text("Sync Pending")');
        await offlinePage.waitForSelector('text=Confirm Emergency Report Synchronization', { timeout: 10000 });
        await offlinePage.click('button:has-text("Confirm & Transmit Now")');
        await offlinePage.waitForSelector('button:has-text("Retry Sync")', { timeout: 15000 });

        await offlinePage.unroute('**/api/emergencies');

        // Manual retry succeeds
        await offlinePage.click('button:has-text("Retry Sync")');
        await offlinePage.waitForSelector('text=Confirm Emergency Report Synchronization', { timeout: 10000 });
        await offlinePage.click('button:has-text("Confirm & Transmit Now")');
        await offlinePage.waitForSelector('text=Synchronized 1 offline emergency report(s).', { timeout: 15000 });

        const afterSync = await fetch(`${API_ORIGIN}/api/emergencies`, {
          headers: { Authorization: `Bearer ${citizenJwt}` }
        }).then((r) => r.json());
        const matches = afterSync.emergencies.filter((e) => e.title === offlineReportTitle);
        assert.equal(matches.length, 1, 'Expected exact single emergency on backend after retry');
      },
      'offlineScenarios'
    );

    await runStep(
      'Offline PWA 4: Expired 401 session preserves queued report without loss & SW skips /api cache',
      async () => {
        const expiredTitle = `Expired Auth Draft ${Date.now()}`;
        await offlineContext.setOffline(true);
        await offlinePage.evaluate(() => window.dispatchEvent(new Event('offline')));
        await offlinePage.goto(`${FRONTEND_URL}/citizen/report`, { waitUntil: 'domcontentloaded' });
        await offlinePage.waitForSelector('text=Offline Drafting Mode Active', { timeout: 10000 });
        await offlinePage.fill('input[placeholder*="Flood waterlogging"]', expiredTitle);
        await offlinePage.fill('textarea', 'Verifying 401 expired session preservation.');
        await offlinePage.click('button:has-text("Queue Offline (Pending Sync)")');
        await offlinePage.waitForURL('**/citizen/requests', { timeout: 15000 });

        // Return online, simulate expired JWT returning 401
        await offlineContext.setOffline(false);
        await offlinePage.evaluate(() => window.dispatchEvent(new Event('online')));
        await offlinePage.waitForSelector('button:has-text("Sync Pending")', { timeout: 15000 });

        await offlinePage.route('**/api/emergencies', async (route) => {
          if (route.request().method() === 'POST') {
            return route.fulfill({
              status: 401,
              contentType: 'application/json',
              body: JSON.stringify({ message: 'Session expired' })
            });
          }
          return route.continue();
        });

        await offlinePage.click('button:has-text("Sync Pending")');
        await offlinePage.waitForSelector('button:has-text("Confirm & Transmit Now")', { timeout: 10000 });
        await offlinePage.click('button:has-text("Confirm & Transmit Now")');
        await offlinePage.waitForTimeout(1000);

        // Verify draft record still safely exists in IndexedDB for this user (PENDING_SYNC, not lost)
        const idbCount = await offlinePage.evaluate(async (expectedTitle) => {
          return new Promise((resolve) => {
            const req = indexedDB.open('resqnet_offline_db', 1);
            req.onsuccess = () => {
              const db = req.result;
              const tx = db.transaction('emergency_drafts', 'readonly');
              const getAll = tx.objectStore('emergency_drafts').getAll();
              getAll.onsuccess = () => {
                const found = getAll.result.find((r) => r.title === expectedTitle);
                db.close();
                resolve(found ? found.status : null);
              };
            };
          });
        }, expiredTitle);
        assert.equal(idbCount, 'PENDING_SYNC');

        // Verify Service Worker cache never stored any /api/ responses
        const apiCacheKeys = await offlinePage.evaluate(async () => {
          const names = await caches.keys();
          const urls = [];
          for (const n of names) {
            const cache = await caches.open(n);
            const keys = await cache.keys();
            keys.forEach((k) => urls.push(k.url));
          }
          return urls.filter((u) => u.includes('/api/') || u.includes('/socket.io'));
        });
        assert.equal(apiCacheKeys.length, 0, `SW must never cache /api/ URLs: ${apiCacheKeys.join(', ')}`);
      },
      'offlineScenarios'
    );

    // =========================================================================
    // 5. SECURITY TESTING
    // =========================================================================
    await runStep(
      'Security 1: Same-browser Citizen 2 cannot access Citizen 1 IndexedDB offline drafts',
      async () => {
        // Logout & sign in as seeded citizen@resqnet.ai in the SAME browser context (shared IndexedDB origin)
        await clearSession(offlinePage);
        await loginViaUi(offlinePage, 'citizen@resqnet.ai', 'Citizen@123');
        await offlinePage.goto(`${FRONTEND_URL}/citizen/requests`, { waitUntil: 'networkidle' });
        const body = await offlinePage.textContent('body');
        assert.equal(
          body.includes('Expired Auth Draft'),
          false,
          'Another user must never see previous user IndexedDB offline drafts'
        );
      },
      'securityChecks'
    );

    await runStep(
      'Security 2: RBAC blocks unauthorized routes & API tampering + Socket.IO rejects unauth',
      async () => {
        await citizenPage.goto(`${FRONTEND_URL}/admin`, { waitUntil: 'networkidle' });
        assert.equal(citizenPage.url().includes('/admin'), false, 'Citizen redirected out of /admin');

        const analyticsForbidden = await fetch(`${API_ORIGIN}/api/analytics/dashboard`, {
          headers: { Authorization: `Bearer ${citizenJwt}` }
        });
        assert.equal(analyticsForbidden.status, 403);

        // Cross-warehouse isolation check for warehouse manager 1
        const whJwt = await whPage.evaluate(() => localStorage.getItem('resqnet_token'));
        const invList = await fetch(`${API_ORIGIN}/api/inventory`, {
          headers: { Authorization: `Bearer ${await adminPage.evaluate(() => localStorage.getItem('resqnet_token'))}` }
        }).then((r) => r.json());
        const otherHubItem = invList.inventory.find((i) => !i.warehouse?.code?.includes('EC'));
        assert.ok(otherHubItem);
        const crossWhRes = await fetch(`${API_ORIGIN}/api/inventory/${otherHubItem._id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${whJwt}` },
          body: JSON.stringify({ delta: 5 })
        });
        assert.equal(crossWhRes.status, 403);

        // Unauthenticated Socket.IO handshake must fail
        const { io } = await import('socket.io-client');
        const rejected = await new Promise((resolve) => {
          const s = io(API_ORIGIN, { transports: ['websocket'], reconnection: false });
          s.on('connect', () => {
            s.close();
            resolve(false);
          });
          s.on('connect_error', (err) => {
            s.close();
            resolve(Boolean(err.message));
          });
        });
        assert.equal(rejected, true);
      },
      'securityChecks'
    );

    // =========================================================================
    // 6. RESPONSIVENESS ACROSS 375x812, 768x1024, 1366x768
    // =========================================================================
    for (const vp of [
      { label: 'Mobile', width: 375, height: 812 },
      { label: 'Tablet', width: 768, height: 1024 },
      { label: 'Desktop', width: 1366, height: 768 }
    ]) {
      await runStep(
        `Responsive ${vp.label} (${vp.width}x${vp.height}): Check overflow, nav, map & offline status pill`,
        async () => {
          await adminPage.setViewportSize({ width: vp.width, height: vp.height });
          await adminPage.goto(`${FRONTEND_URL}/admin`, { waitUntil: 'domcontentloaded' });
          await adminPage.waitForSelector('.leaflet-container', { timeout: 15000 });
          await adminPage.waitForTimeout(400);
          const metrics = await adminPage.evaluate(() => ({
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
            hasMap: Boolean(document.querySelector('.leaflet-container')),
            hasNetworkBadge: document.body.innerText.includes('ONLINE') || document.body.innerText.includes('OFFLINE')
          }));
          assert.ok(
            metrics.scrollWidth <= metrics.innerWidth + 2,
            `Horizontal overflow on ${vp.label} Admin: scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`
          );
          assert.equal(metrics.hasMap, true);
          assert.equal(metrics.hasNetworkBadge, true);

          await citizenPage.setViewportSize({ width: vp.width, height: vp.height });
          for (const routePath of ['/citizen', '/citizen/report', '/citizen/requests', '/citizen/tracking']) {
            await citizenPage.goto(`${FRONTEND_URL}${routePath}`, { waitUntil: 'domcontentloaded' });
            await citizenPage.waitForSelector('main', { timeout: 10000 });
            await citizenPage.waitForTimeout(250);
            const overflowOk = await citizenPage.evaluate(
              () => document.documentElement.scrollWidth <= window.innerWidth + 2
            );
            assert.equal(overflowOk, true, `Overflow on ${vp.label} ${routePath}`);
          }

          if (vp.label === 'Mobile') {
            await adminPage.locator('header button.lg\\:hidden').first().click();
            await adminPage.waitForSelector('aside a:has-text("Analytics")', { timeout: 5000 });
          }

          for (const adminPath of ['/admin/emergencies', '/admin/inventory', '/admin/users', '/admin/analytics']) {
            await adminPage.goto(`${FRONTEND_URL}${adminPath}`, { waitUntil: 'domcontentloaded' });
            await adminPage.waitForSelector('main', { timeout: 10000 });
            await adminPage.waitForTimeout(250);
            const adminOverflowOk = await adminPage.evaluate(
              () => document.documentElement.scrollWidth <= window.innerWidth + 2
            );
            assert.equal(adminOverflowOk, true, `Overflow on ${vp.label} ${adminPath}`);
          }
        },
        'responsiveChecks'
      );
    }

    assert.equal(pageErrors.length, 0, `Uncaught browser pageerrors: ${pageErrors.join('; ')}`);

    console.log('\n=== PHASE 4 E2E SUMMARY ===');
    console.log(`Passed: ${results.passed.length}, Failed: ${results.failed.length}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    try {
      serverProc.kill();
    } catch {}
    try {
      previewProc.kill();
    } catch {}
    if (serverProc.pid) {
      await runSyncCommand('taskkill', ['/PID', String(serverProc.pid), '/T', '/F'], repoRoot).catch(() => {});
    }
    if (previewProc.pid) {
      await runSyncCommand('taskkill', ['/PID', String(previewProc.pid), '/T', '/F'], repoRoot).catch(() => {});
    }
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Phase 4 E2E runner failed:', err);
    process.exit(1);
  });
