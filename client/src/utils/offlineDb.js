export const OFFLINE_STATUSES = {
  DRAFT: 'DRAFT',
  PENDING_SYNC: 'PENDING_SYNC',
  SYNCING: 'SYNCING',
  SUBMITTED: 'SUBMITTED',
  SYNC_FAILED: 'SYNC_FAILED'
};

const DB_NAME = 'resqnet_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'emergency_drafts';

function generateId(prefix = 'draft') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '')}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

// In-memory IndexedDB-compatible fallback for Node unit tests
export function createMemoryOfflineStore() {
  const records = new Map();
  return {
    async put(record) {
      records.set(record.localId, structuredClone(record));
      return structuredClone(record);
    },
    async get(localId) {
      const rec = records.get(localId);
      return rec ? structuredClone(rec) : null;
    },
    async getAllByOwner(ownerUserId) {
      return [...records.values()]
        .filter((r) => r.ownerUserId === String(ownerUserId))
        .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
        .map((r) => structuredClone(r));
    },
    async delete(localId) {
      records.delete(localId);
    }
  };
}

function openBrowserDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      return reject(new Error('IndexedDB is unavailable in this environment.'));
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'localId' });
        store.createIndex('ownerUserId', 'ownerUserId', { unique: false });
        store.createIndex('status', 'status', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB.'));
  });
}

const browserStore = {
  async put(record) {
    const db = await openBrowserDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      tx.oncomplete = () => {
        db.close();
        resolve(record);
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error || new Error('IndexedDB write failed.'));
      };
    });
  },
  async get(localId) {
    const db = await openBrowserDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(localId);
      req.onsuccess = () => {
        db.close();
        resolve(req.result || null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error || new Error('IndexedDB read failed.'));
      };
    });
  },
  async getAllByOwner(ownerUserId) {
    const db = await openBrowserDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const idx = store.index('ownerUserId');
      const req = idx.getAll(String(ownerUserId));
      req.onsuccess = () => {
        db.close();
        const items = (req.result || []).sort(
          (a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)
        );
        resolve(items);
      };
      req.onerror = () => {
        db.close();
        reject(req.error || new Error('IndexedDB query failed.'));
      };
    });
  },
  async delete(localId) {
    const db = await openBrowserDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(localId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error || new Error('IndexedDB delete failed.'));
      };
    });
  }
};

function getDefaultStore() {
  if (typeof indexedDB !== 'undefined') return browserStore;
  return createMemoryOfflineStore();
}

export function validateOfflineReport(payload, requireComplete = true) {
  const errors = [];
  if (requireComplete) {
    if (!payload.title || payload.title.trim().length < 3) {
      errors.push('Emergency title (min 3 characters) is required.');
    }
    if (!payload.description || payload.description.trim().length < 5) {
      errors.push('Situation description (min 5 characters) is required.');
    }
    if (!payload.locationName || !payload.locationName.trim()) {
      errors.push('Affected location is required.');
    }
    if (!payload.contactInfo || !payload.contactInfo.trim()) {
      errors.push('Contact information is required.');
    }
    if (!Number.isFinite(Number(payload.affectedPeople)) || Number(payload.affectedPeople) < 1) {
      errors.push('Affected people must be at least 1.');
    }
    if (!Array.isArray(payload.requiredSupplies) || payload.requiredSupplies.length === 0) {
      errors.push('At least one required supply item must be specified.');
    }
  }
  return errors;
}

export async function saveOfflineEmergency(
  { userId, userEmail = '', existingLocalId = null, payload, status = OFFLINE_STATUSES.DRAFT },
  store = getDefaultStore()
) {
  if (!userId) {
    throw new Error('Authenticated user ID is required to save offline reports.');
  }
  if (!Object.values(OFFLINE_STATUSES).includes(status)) {
    throw new Error(`Invalid offline status: ${status}`);
  }

  const errors = validateOfflineReport(payload, status === OFFLINE_STATUSES.PENDING_SYNC);
  if (errors.length > 0) {
    throw new Error(errors[0]);
  }

  const now = new Date().toISOString();
  let existing = null;
  if (existingLocalId) {
    existing = await store.get(existingLocalId);
    if (existing && existing.ownerUserId !== String(userId)) {
      throw new Error('Access denied: cannot modify another user’s offline report.');
    }
  }

  const record = {
    localId: existing?.localId || generateId('local'),
    idempotencyKey: existing?.idempotencyKey || generateId('idem'),
    ownerUserId: String(userId),
    ownerEmail: userEmail || existing?.ownerEmail || '',
    title: payload.title || '',
    description: payload.description || '',
    category: payload.category || 'Flood',
    severity: payload.severity || 'HIGH',
    locationName: payload.locationName || 'Electronic City',
    coordinates: payload.coordinates || null,
    latitude: payload.latitude ?? payload.coordinates?.lat ?? null,
    longitude: payload.longitude ?? payload.coordinates?.lng ?? null,
    locationSource: payload.locationSource || 'MANUAL',
    locationAccuracy: payload.locationAccuracy ?? null,
    affectedPeople: Number(payload.affectedPeople) || 1,
    requiredSupplies: Array.isArray(payload.requiredSupplies) ? payload.requiredSupplies : [],
    contactInfo: payload.contactInfo || '',
    status,
    lastError: status === OFFLINE_STATUSES.PENDING_SYNC ? null : existing?.lastError || null,
    serverEmergencyId: existing?.serverEmergencyId || null,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    syncedAt: existing?.syncedAt || null
  };

  return store.put(record);
}

export async function listOfflineEmergencies(userId, store = getDefaultStore()) {
  if (!userId) return [];
  return store.getAllByOwner(String(userId));
}

export async function getOfflineEmergency(userId, localId, store = getDefaultStore()) {
  if (!userId || !localId) return null;
  const rec = await store.get(localId);
  if (!rec || rec.ownerUserId !== String(userId)) return null;
  return rec;
}

export async function deleteOfflineEmergency(userId, localId, store = getDefaultStore()) {
  if (!userId || !localId) throw new Error('User ID and draft ID are required.');
  const rec = await store.get(localId);
  if (!rec) return false;
  if (rec.ownerUserId !== String(userId)) {
    throw new Error('Access denied: cannot delete another user’s offline report.');
  }
  await store.delete(localId);
  return true;
}

export async function updateOfflineRecordStatus(
  userId,
  localId,
  patch,
  store = getDefaultStore()
) {
  const rec = await getOfflineEmergency(userId, localId, store);
  if (!rec) {
    throw new Error('Offline emergency draft not found for current user.');
  }
  const updated = {
    ...rec,
    ...patch,
    ownerUserId: rec.ownerUserId,
    idempotencyKey: rec.idempotencyKey,
    updatedAt: new Date().toISOString()
  };
  return store.put(updated);
}
