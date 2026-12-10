import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import api from '../api/client';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import {
  OFFLINE_STATUSES,
  listOfflineEmergencies
} from '../utils/offlineDb';
import { syncPendingEmergencies } from '../utils/syncEngine';

import { deriveNetworkStatus } from '../utils/networkStatus';

const NetworkContext = createContext(null);

export function NetworkProvider({ children }) {
  const { user, refreshUser } = useAuth();
  const { addToast } = useToast();

  const [browserOnline, setBrowserOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [backendReachable, setBackendReachable] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [syncing, setSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState(null);
  const [offlineDrafts, setOfflineDrafts] = useState([]);
  const [lastCheckedAt, setLastCheckedAt] = useState(null);
  const [installPromptEvent, setInstallPromptEvent] = useState(null);

  const prevOnlineRef = useRef(browserOnline && backendReachable);

  const refreshDrafts = useCallback(async () => {
    if (!user?._id) {
      setOfflineDrafts([]);
      return [];
    }
    try {
      const list = await listOfflineEmergencies(user._id);
      setOfflineDrafts(list);
      return list;
    } catch {
      return [];
    }
  }, [user?._id]);

  useEffect(() => {
    refreshDrafts();
  }, [refreshDrafts]);

  const checkHealth = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setBrowserOnline(false);
      setBackendReachable(false);
      setLastCheckedAt(new Date());
      return false;
    }

    try {
      await api.get('/health', { timeout: 4000 });
      setBrowserOnline(true);
      setBackendReachable(true);
      setLastCheckedAt(new Date());
      return true;
    } catch (err) {
      // If server responded with 503 degraded, backend itself is still reachable
      const reachable = Boolean(err?.status);
      setBackendReachable(reachable);
      setLastCheckedAt(new Date());
      return reachable;
    }
  }, []);

  useEffect(() => {
    checkHealth();

    const onOnline = async () => {
      setBrowserOnline(true);
      const ok = await checkHealth();
      if (ok && user?._id) {
        await refreshUser();
        const drafts = await refreshDrafts();
        const pending = drafts.filter(
          (d) => d.status === OFFLINE_STATUSES.PENDING_SYNC || d.status === OFFLINE_STATUSES.SYNC_FAILED
        );
        if (pending.length > 0) {
          addToast(
            `Connection restored. ${pending.length} pending emergency report(s) ready for your confirmation to sync.`,
            'info'
          );
        } else {
          addToast('Connection restored.', 'success');
        }
      }
    };

    const onOffline = () => {
      setBrowserOnline(false);
      setBackendReachable(false);
      addToast('You are offline. Emergency drafts can still be saved locally.', 'warning');
    };

    const onNetworkErr = () => {
      setBackendReachable(false);
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('resqnet:network-error', onNetworkErr);

    // Gentle non-excessive health check every 45s while tab is visible
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        checkHealth();
      }
    }, 45000);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('resqnet:network-error', onNetworkErr);
      clearInterval(interval);
    };
  }, [checkHealth, user?._id, refreshUser, refreshDrafts, addToast]);

  useEffect(() => {
    const isNowOnline = browserOnline && backendReachable;
    if (!prevOnlineRef.current && isNowOnline && user?._id) {
      refreshUser();
    }
    prevOnlineRef.current = isNowOnline;
  }, [browserOnline, backendReachable, user?._id, refreshUser]);

  // PWA Install Prompt listener
  useEffect(() => {
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setInstallPromptEvent(e);
    };
    const onInstalled = () => {
      setInstallPromptEvent(null);
      addToast('RESQNET AI installed as a desktop/mobile app.', 'success');
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [addToast]);

  const triggerInstall = async () => {
    if (!installPromptEvent) return false;
    installPromptEvent.prompt();
    const choice = await installPromptEvent.userChoice;
    setInstallPromptEvent(null);
    return choice?.outcome === 'accepted';
  };

  const syncConfirmedReports = async (targetLocalIds = null) => {
    if (!user?._id) {
      addToast('Sign in required to synchronize offline reports.', 'error');
      return null;
    }
    const reachable = await checkHealth();
    if (!reachable) {
      addToast('Server is still unreachable. Pending reports remain safely queued.', 'warning');
      return null;
    }

    setSyncing(true);
    setSyncProgress({ current: 0, total: 0 });
    try {
      const outcome = await syncPendingEmergencies({
        userId: user._id,
        targetLocalIds,
        onProgress: (p) => setSyncProgress(p),
        submitFn: async (payload) => {
          const { data } = await api.post('/emergencies', payload, {
            headers: { 'Idempotency-Key': payload.idempotencyKey }
          });
          return data;
        }
      });

      await refreshDrafts();

      if (outcome.sessionExpired) {
        addToast('Session expired during sync. Sign in again — your pending reports were preserved.', 'warning');
      } else if (outcome.syncedCount > 0 && outcome.failedCount === 0) {
        addToast(`Synchronized ${outcome.syncedCount} offline emergency report(s).`, 'success');
      } else if (outcome.failedCount > 0) {
        addToast(
          `Synced ${outcome.syncedCount}, failed ${outcome.failedCount}. Review failed item(s) and retry.`,
          'warning'
        );
      }
      return outcome;
    } finally {
      setSyncing(false);
      setSyncProgress(null);
    }
  };

  const pendingSyncCount = offlineDrafts.filter(
    (d) =>
      d.status === OFFLINE_STATUSES.PENDING_SYNC ||
      d.status === OFFLINE_STATUSES.SYNC_FAILED ||
      d.status === OFFLINE_STATUSES.SYNCING
  ).length;

  const totalLocalDraftsCount = offlineDrafts.filter(
    (d) => d.status !== OFFLINE_STATUSES.SUBMITTED
  ).length;

  const networkStatus = deriveNetworkStatus({
    browserOnline,
    backendReachable,
    syncing,
    pendingSyncCount
  });

  return (
    <NetworkContext.Provider
      value={{
        networkStatus,
        browserOnline,
        backendReachable,
        isOnline: browserOnline && backendReachable,
        syncing,
        syncProgress,
        lastCheckedAt,
        offlineDrafts,
        pendingSyncCount,
        totalLocalDraftsCount,
        installAvailable: Boolean(installPromptEvent),
        triggerInstall,
        checkHealth,
        refreshDrafts,
        syncConfirmedReports
      }}
    >
      {children}
    </NetworkContext.Provider>
  );
}

export function useNetwork() {
  return useContext(NetworkContext);
}
