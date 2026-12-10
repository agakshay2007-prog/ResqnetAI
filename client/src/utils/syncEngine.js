import {
  OFFLINE_STATUSES,
  listOfflineEmergencies,
  updateOfflineRecordStatus,
  validateOfflineReport
} from './offlineDb.js';

const activeSyncUsers = new Set();

export function isSyncInProgress(userId) {
  return activeSyncUsers.has(String(userId));
}

export async function syncPendingEmergencies({
  userId,
  targetLocalIds = null,
  submitFn,
  onProgress = null,
  store = undefined
}) {
  const uid = String(userId || '');
  if (!uid) {
    throw new Error('Sign in required before synchronizing offline emergencies.');
  }
  if (activeSyncUsers.has(uid)) {
    return {
      alreadyRunning: true,
      syncedCount: 0,
      failedCount: 0,
      sessionExpired: false,
      results: []
    };
  }

  activeSyncUsers.add(uid);
  const results = [];
  let syncedCount = 0;
  let failedCount = 0;
  let sessionExpired = false;

  try {
    const all = await listOfflineEmergencies(uid, store);
    const queue = all.filter((rec) => {
      if (rec.ownerUserId !== uid) return false;
      const eligibleStatus =
        rec.status === OFFLINE_STATUSES.PENDING_SYNC ||
        rec.status === OFFLINE_STATUSES.SYNC_FAILED;
      if (!eligibleStatus) return false;
      if (Array.isArray(targetLocalIds) && targetLocalIds.length > 0) {
        return targetLocalIds.includes(rec.localId);
      }
      return true;
    });

    for (let i = 0; i < queue.length; i += 1) {
      const rec = queue[i];
      onProgress?.({ current: i + 1, total: queue.length, currentRecord: rec });

      const validationErrors = validateOfflineReport(rec, true);
      if (validationErrors.length > 0) {
        await updateOfflineRecordStatus(
          uid,
          rec.localId,
          { status: OFFLINE_STATUSES.SYNC_FAILED, lastError: validationErrors[0] },
          store
        );
        failedCount += 1;
        results.push({ localId: rec.localId, status: 'SYNC_FAILED', error: validationErrors[0] });
        continue;
      }

      await updateOfflineRecordStatus(
        uid,
        rec.localId,
        { status: OFFLINE_STATUSES.SYNCING, lastError: null },
        store
      );

      try {
        const response = await submitFn({
          title: rec.title,
          description: rec.description,
          category: rec.category,
          severity: rec.severity,
          locationName: rec.locationName,
          coordinates: rec.coordinates,
          latitude: rec.latitude,
          longitude: rec.longitude,
          locationSource: rec.locationSource,
          locationAccuracy: rec.locationAccuracy,
          affectedPeople: rec.affectedPeople,
          requiredSupplies: rec.requiredSupplies,
          contactInfo: rec.contactInfo,
          idempotencyKey: rec.idempotencyKey
        });

        await updateOfflineRecordStatus(
          uid,
          rec.localId,
          {
            status: OFFLINE_STATUSES.SUBMITTED,
            serverEmergencyId: response?.emergency?._id || null,
            syncedAt: new Date().toISOString(),
            lastError: null
          },
          store
        );
        syncedCount += 1;
        results.push({
          localId: rec.localId,
          status: 'SUBMITTED',
          serverEmergencyId: response?.emergency?._id || null,
          deduplicated: Boolean(response?.deduplicated)
        });
      } catch (err) {
        const statusCode = err?.status || err?.response?.status;
        if (statusCode === 401) {
          sessionExpired = true;
          await updateOfflineRecordStatus(
            uid,
            rec.localId,
            {
              status: OFFLINE_STATUSES.PENDING_SYNC,
              lastError: 'Session expired. Sign in again to synchronize this report.'
            },
            store
          );
          failedCount += 1;
          results.push({
            localId: rec.localId,
            status: 'PENDING_SYNC',
            error: 'Session expired. Sign in again to synchronize this report.'
          });
          break;
        }

        await updateOfflineRecordStatus(
          uid,
          rec.localId,
          {
            status: OFFLINE_STATUSES.SYNC_FAILED,
            lastError: err.message || 'Synchronization failed'
          },
          store
        );
        failedCount += 1;
        results.push({
          localId: rec.localId,
          status: 'SYNC_FAILED',
          error: err.message || 'Synchronization failed'
        });
      }
    }

    return {
      alreadyRunning: false,
      syncedCount,
      failedCount,
      sessionExpired,
      results
    };
  } finally {
    activeSyncUsers.delete(uid);
  }
}
