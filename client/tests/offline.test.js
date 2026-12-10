import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  OFFLINE_STATUSES,
  createMemoryOfflineStore,
  validateOfflineReport,
  saveOfflineEmergency,
  listOfflineEmergencies,
  getOfflineEmergency,
  deleteOfflineEmergency
} from '../src/utils/offlineDb.js';
import { syncPendingEmergencies, isSyncInProgress } from '../src/utils/syncEngine.js';
import { deriveNetworkStatus } from '../src/utils/networkStatus.js';
import { registerServiceWorker } from '../src/utils/pwa.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientRoot = path.resolve(__dirname, '..');

const samplePayload = {
  title: 'Electronic City Flood Offline Draft',
  description: 'Waterlogging blocking access road, 15 residents stranded.',
  category: 'Flood',
  severity: 'HIGH',
  locationName: 'Electronic City',
  coordinates: { lat: 12.8452, lng: 77.6602 },
  latitude: 12.8452,
  longitude: 77.6602,
  locationSource: 'GPS',
  locationAccuracy: 18,
  affectedPeople: 15,
  requiredSupplies: [{ item: 'Drinking Water', quantity: 30, unit: 'liters' }],
  contactInfo: '+91-98450-11223'
};

test('PWA 1: Web app manifest is valid and icon/offline assets exist', () => {
  const manifestPath = path.join(clientRoot, 'public', 'manifest.webmanifest');
  const raw = fs.readFileSync(manifestPath, 'utf8');
  const manifest = JSON.parse(raw);

  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.name.includes('RESQNET AI'));
  assert.ok(manifest.theme_color);
  assert.ok(manifest.background_color);
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2);

  for (const icon of manifest.icons) {
    const iconFile = path.join(clientRoot, 'public', icon.src.replace(/^\//, ''));
    assert.equal(fs.existsSync(iconFile), true, `Missing icon ${icon.src}`);
  }

  const offlineHtml = fs.readFileSync(path.join(clientRoot, 'public', 'offline.html'), 'utf8');
  assert.ok(offlineHtml.includes('112'));

  const swSource = fs.readFileSync(path.join(clientRoot, 'public', 'sw.js'), 'utf8');
  assert.ok(swSource.includes('/api/'));
  assert.ok(swSource.includes('/socket.io'));
  assert.ok(swSource.toLowerCase().includes('authorization'));
});

test('PWA 2: registerServiceWorker registers /sw.js and handles errors or missing API safely', async () => {
  let registeredPath = null;
  const mockNav = {
    serviceWorker: {
      register: async (url) => {
        registeredPath = url;
        return { scope: '/' };
      }
    }
  };
  const reg = await registerServiceWorker(mockNav);
  assert.equal(registeredPath, '/sw.js');
  assert.equal(reg.scope, '/');

  const failingNav = {
    serviceWorker: {
      register: async () => {
        throw new Error('Blocked in test');
      }
    }
  };
  const failed = await registerServiceWorker(failingNav);
  assert.equal(failed, null);
  assert.equal(await registerServiceWorker({}), null);
});

test('Network 3: deriveNetworkStatus covers ONLINE, OFFLINE, SYNCING, and SYNC_REQUIRED', () => {
  assert.equal(
    deriveNetworkStatus({ browserOnline: true, backendReachable: true, syncing: false, pendingSyncCount: 0 }),
    'ONLINE'
  );
  assert.equal(
    deriveNetworkStatus({ browserOnline: false, backendReachable: true, syncing: false, pendingSyncCount: 0 }),
    'OFFLINE'
  );
  assert.equal(
    deriveNetworkStatus({ browserOnline: true, backendReachable: false, syncing: false, pendingSyncCount: 2 }),
    'OFFLINE'
  );
  assert.equal(
    deriveNetworkStatus({ browserOnline: true, backendReachable: true, syncing: true, pendingSyncCount: 2 }),
    'SYNCING'
  );
  assert.equal(
    deriveNetworkStatus({ browserOnline: true, backendReachable: true, syncing: false, pendingSyncCount: 2 }),
    'SYNC_REQUIRED'
  );
});

test('Offline Drafts 4-6: Supports creating incomplete drafts, editing, and deleting', async () => {
  const store = createMemoryOfflineStore();

  // Partial DRAFT is permitted without full description
  const draft = await saveOfflineEmergency(
    {
      userId: 'user_a',
      userEmail: 'a@resqnet.ai',
      payload: { title: 'Partial Flood Note', locationName: 'Electronic City', category: 'Flood' },
      status: OFFLINE_STATUSES.DRAFT
    },
    store
  );
  assert.equal(draft.status, OFFLINE_STATUSES.DRAFT);
  assert.ok(draft.localId.startsWith('local_'));
  assert.ok(draft.idempotencyKey.startsWith('idem_'));

  // Validation rejects incomplete report if queued for PENDING_SYNC
  assert.ok(validateOfflineReport(draft, true).length > 0);
  await assert.rejects(() =>
    saveOfflineEmergency(
      { userId: 'user_a', existingLocalId: draft.localId, payload: draft, status: OFFLINE_STATUSES.PENDING_SYNC },
      store
    )
  );

  // Edit draft to complete payload + upgrade to PENDING_SYNC
  const edited = await saveOfflineEmergency(
    {
      userId: 'user_a',
      existingLocalId: draft.localId,
      payload: samplePayload,
      status: OFFLINE_STATUSES.PENDING_SYNC
    },
    store
  );
  assert.equal(edited.localId, draft.localId);
  assert.equal(edited.idempotencyKey, draft.idempotencyKey);
  assert.equal(edited.status, OFFLINE_STATUSES.PENDING_SYNC);
  assert.equal(edited.latitude, 12.8452);

  // Delete draft
  const deleted = await deleteOfflineEmergency('user_a', draft.localId, store);
  assert.equal(deleted, true);
  assert.equal((await listOfflineEmergencies('user_a', store)).length, 0);
});

test('Offline Sync 7-10: Queues offline report, handles sync failure + retry, and transitions to SUBMITTED', async () => {
  const store = createMemoryOfflineStore();
  const saved = await saveOfflineEmergency(
    { userId: 'user_1', userEmail: 'c1@resqnet.ai', payload: samplePayload, status: OFFLINE_STATUSES.PENDING_SYNC },
    store
  );

  // First attempt fails (e.g. server down)
  const failRes = await syncPendingEmergencies({
    userId: 'user_1',
    store,
    submitFn: async () => {
      throw new Error('Network timeout');
    }
  });
  assert.equal(failRes.syncedCount, 0);
  assert.equal(failRes.failedCount, 1);

  const afterFail = await getOfflineEmergency('user_1', saved.localId, store);
  assert.equal(afterFail.status, OFFLINE_STATUSES.SYNC_FAILED);
  assert.ok(afterFail.lastError.includes('Network timeout'));

  // Retry succeeds and submits exact same idempotencyKey
  let sentKey = null;
  const retryRes = await syncPendingEmergencies({
    userId: 'user_1',
    store,
    submitFn: async (body) => {
      sentKey = body.idempotencyKey;
      return { emergency: { _id: 'srv_em_123' }, deduplicated: false };
    }
  });
  assert.equal(retryRes.syncedCount, 1);
  assert.equal(retryRes.failedCount, 0);
  assert.equal(sentKey, saved.idempotencyKey);

  const afterRetry = await getOfflineEmergency('user_1', saved.localId, store);
  assert.equal(afterRetry.status, OFFLINE_STATUSES.SUBMITTED);
  assert.equal(afterRetry.serverEmergencyId, 'srv_em_123');
});

test('Offline Concurrency & Auth 12-13: Prevents concurrent sync per user and preserves drafts on 401 expiry', async () => {
  const store = createMemoryOfflineStore();
  const saved = await saveOfflineEmergency(
    { userId: 'user_auth', payload: samplePayload, status: OFFLINE_STATUSES.PENDING_SYNC },
    store
  );

  let notifyStarted;
  const startedPromise = new Promise((resolve) => {
    notifyStarted = resolve;
  });
  let releaseSlowRequest;

  const slowPromise = syncPendingEmergencies({
    userId: 'user_auth',
    store,
    submitFn: () =>
      new Promise((_, reject) => {
        releaseSlowRequest = () => {
          const err = new Error('Session expired');
          err.status = 401;
          reject(err);
        };
        notifyStarted();
      })
  });

  await startedPromise;

  // Concurrent call while first is in flight must return alreadyRunning=true
  assert.equal(isSyncInProgress('user_auth'), true);
  const concurrentRes = await syncPendingEmergencies({
    userId: 'user_auth',
    store,
    submitFn: async () => ({ emergency: { _id: 'never' } })
  });
  assert.equal(concurrentRes.alreadyRunning, true);

  // Resolve slow request with 401 expired session
  releaseSlowRequest();
  const expiredRes = await slowPromise;
  assert.equal(expiredRes.sessionExpired, true);
  assert.equal(expiredRes.syncedCount, 0);
  assert.equal(isSyncInProgress('user_auth'), false);

  // Report is preserved safely as PENDING_SYNC
  const preserved = await getOfflineEmergency('user_auth', saved.localId, store);
  assert.equal(preserved.status, OFFLINE_STATUSES.PENDING_SYNC);
  assert.ok(preserved.lastError.includes('Session expired'));
});

test('Offline Security & Refresh 14-15: Isolates drafts between users and persists across store re-reads', async () => {
  const sharedBackingMap = new Map();
  const makePersistedView = () => ({
    async put(record) {
      sharedBackingMap.set(record.localId, structuredClone(record));
      return structuredClone(record);
    },
    async get(localId) {
      const r = sharedBackingMap.get(localId);
      return r ? structuredClone(r) : null;
    },
    async getAllByOwner(ownerUserId) {
      return [...sharedBackingMap.values()]
        .filter((r) => r.ownerUserId === String(ownerUserId))
        .map((r) => structuredClone(r));
    },
    async delete(localId) {
      sharedBackingMap.delete(localId);
    }
  });

  const session1 = makePersistedView();
  const userARec = await saveOfflineEmergency(
    { userId: 'citizen_a', payload: samplePayload, status: OFFLINE_STATUSES.PENDING_SYNC },
    session1
  );

  // Simulate app refresh with a fresh store handle
  const afterRefresh = makePersistedView();
  const listA = await listOfflineEmergencies('citizen_a', afterRefresh);
  assert.equal(listA.length, 1);
  assert.equal(listA[0].localId, userARec.localId);

  // User B cannot view, edit, or delete User A's report
  assert.equal((await listOfflineEmergencies('citizen_b', afterRefresh)).length, 0);
  assert.equal(await getOfflineEmergency('citizen_b', userARec.localId, afterRefresh), null);
  await assert.rejects(() =>
    saveOfflineEmergency(
      { userId: 'citizen_b', existingLocalId: userARec.localId, payload: samplePayload },
      afterRefresh
    )
  );
  await assert.rejects(() => deleteOfflineEmergency('citizen_b', userARec.localId, afterRefresh));
});
