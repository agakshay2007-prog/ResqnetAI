import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  WifiOff,
  RefreshCw,
  Edit3,
  Trash2,
  AlertTriangle,
  PhoneCall,
  CheckCircle2,
  CloudUpload,
  MapPin,
  ShieldAlert,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNetwork } from '../context/NetworkContext';
import { useToast } from '../context/ToastContext';
import { StatusBadge } from './StatusBadges';
import {
  OFFLINE_STATUSES,
  deleteOfflineEmergency,
  saveOfflineEmergency
} from '../utils/offlineDb';

export default function OfflineDraftsPanel({ onSynced = null, compact = false }) {
  const { user } = useAuth();
  const {
    isOnline,
    syncing,
    syncProgress,
    offlineDrafts,
    pendingSyncCount,
    refreshDrafts,
    syncConfirmedReports
  } = useNetwork();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [confirmTargetIds, setConfirmTargetIds] = useState(null); // array of localIds or null
  const [busyId, setBusyId] = useState(null);

  if (!user?._id) return null;
  if (offlineDrafts.length === 0 && isOnline) return null;

  const confirmDrafts = confirmTargetIds
    ? offlineDrafts.filter((d) => confirmTargetIds.includes(d.localId))
    : [];

  const openSyncConfirmation = (targetIds) => {
    if (!isOnline) {
      addToast('Backend is currently unreachable. Wait until connection is restored to sync.', 'warning');
      return;
    }
    setConfirmTargetIds(targetIds);
  };

  const handleConfirmSync = async () => {
    if (!confirmTargetIds || confirmTargetIds.length === 0) return;
    const ids = confirmTargetIds;
    setConfirmTargetIds(null);
    const result = await syncConfirmedReports(ids);
    if (result?.syncedCount > 0 && typeof onSynced === 'function') {
      onSynced();
    }
  };

  const handleQueueDraft = async (draft) => {
    setBusyId(draft.localId);
    try {
      await saveOfflineEmergency({
        userId: user._id,
        userEmail: user.email,
        existingLocalId: draft.localId,
        payload: {
          title: draft.title,
          description: draft.description,
          category: draft.category,
          severity: draft.severity,
          locationName: draft.locationName,
          coordinates: draft.coordinates,
          latitude: draft.latitude,
          longitude: draft.longitude,
          locationSource: draft.locationSource,
          locationAccuracy: draft.locationAccuracy,
          affectedPeople: draft.affectedPeople,
          requiredSupplies: draft.requiredSupplies,
          contactInfo: draft.contactInfo
        },
        status: OFFLINE_STATUSES.PENDING_SYNC
      });
      await refreshDrafts();
      addToast('Draft validated and queued as PENDING_SYNC.', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (draft) => {
    setBusyId(draft.localId);
    try {
      await deleteOfflineEmergency(user._id, draft.localId);
      await refreshDrafts();
      addToast('Offline draft deleted from this device.', 'info');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const allPendingIds = offlineDrafts
    .filter(
      (d) => d.status === OFFLINE_STATUSES.PENDING_SYNC || d.status === OFFLINE_STATUSES.SYNC_FAILED
    )
    .map((d) => d.localId);

  return (
    <section
      aria-label="Offline Emergency Drafts and Sync Queue"
      className="rounded-xl bg-[#0B1120] border border-amber-500/35 p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <WifiOff className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-white">
              Local Device Drafts &amp; Offline Sync Queue ({offlineDrafts.length})
            </h2>
          </div>
          <p className="text-xs text-slate-400">
            Stored safely in this browser&apos;s IndexedDB for <span className="text-slate-200">{user.email}</span>.
            Reports require your explicit confirmation before transmission.
          </p>
        </div>

        {pendingSyncCount > 0 && (
          <button
            type="button"
            disabled={!isOnline || syncing}
            onClick={() => openSyncConfirmation(allPendingIds)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
          >
            <CloudUpload className={`w-3.5 h-3.5 ${syncing ? 'animate-pulse' : ''}`} />
            {syncing ? 'Syncing...' : `Sync Pending (${pendingSyncCount})`}
          </button>
        )}
      </div>

      {/* Life-safety warning banner */}
      <div className="p-3 rounded-lg bg-red-950/40 border border-red-500/40 text-xs text-red-200 flex items-start gap-2.5">
        <PhoneCall className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-red-100">Critical Notice:</span>{' '}
          Local drafts (<span className="font-mono">DRAFT</span>,{' '}
          <span className="font-mono">PENDING_SYNC</span>, <span className="font-mono">SYNC_FAILED</span>) have{' '}
          <span className="underline font-semibold">NOT yet reached emergency administrators</span>. Do not rely on
          an unsynchronized report for immediate life-saving assistance — call emergency services (<strong>112</strong>)
          directly if you have phone service.
        </div>
      </div>

      {/* Sync progress bar */}
      {syncing && syncProgress && (
        <div className="p-3 rounded-lg bg-blue-950/40 border border-blue-500/40 space-y-2">
          <div className="flex items-center justify-between text-xs text-blue-200">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-blue-400" />
              Synchronizing report {syncProgress.current} of {syncProgress.total}...
            </span>
            <span>
              {Math.round((syncProgress.current / Math.max(syncProgress.total, 1)) * 100)}%
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-blue-500 transition-all duration-300"
              style={{
                width: `${Math.round((syncProgress.current / Math.max(syncProgress.total, 1)) * 100)}%`
              }}
            />
          </div>
        </div>
      )}

      {offlineDrafts.length === 0 ? (
        <div className="text-xs text-slate-400 py-2">
          No unsent emergency reports saved on this device. Use &ldquo;Report Emergency&rdquo; to prepare an offline draft.
        </div>
      ) : (
        <div className={`space-y-3 ${compact ? 'max-h-96 overflow-y-auto pr-1' : ''}`}>
          {offlineDrafts.map((draft) => {
            const isSubmitted = draft.status === OFFLINE_STATUSES.SUBMITTED;
            const isSyncingRow = draft.status === OFFLINE_STATUSES.SYNCING;
            const canSyncRow =
              draft.status === OFFLINE_STATUSES.PENDING_SYNC ||
              draft.status === OFFLINE_STATUSES.SYNC_FAILED;

            return (
              <div
                key={draft.localId}
                className="p-3.5 rounded-lg bg-slate-900/80 border border-slate-800 space-y-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-white truncate">
                      {draft.title || '(Untitled Draft Emergency)'}
                    </div>
                    <div className="text-xs text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-cyan-400" />
                        {draft.locationName || 'Unknown'}
                      </span>
                      {Number.isFinite(draft.latitude) && Number.isFinite(draft.longitude) && (
                        <span className="font-mono text-[11px] text-slate-400">
                          ({draft.latitude.toFixed(4)}, {draft.longitude.toFixed(4)})
                        </span>
                      )}
                      <span>· {draft.category}</span>
                      <span>· {draft.affectedPeople} affected</span>
                    </div>
                  </div>
                  <StatusBadge status={draft.status} />
                </div>

                {draft.requiredSupplies?.length > 0 && (
                  <div className="text-[11px] text-slate-400">
                    Supplies:{' '}
                    {draft.requiredSupplies.map((s) => `${s.item} (${s.quantity} ${s.unit})`).join(', ')}
                  </div>
                )}

                {draft.lastError && (
                  <div className="p-2.5 rounded bg-red-950/40 border border-red-500/30 text-xs text-red-300 flex items-start gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                    <span>Sync failed: {draft.lastError}</span>
                  </div>
                )}

                {isSubmitted && draft.syncedAt && (
                  <div className="text-[11px] text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Synced to RESQNET AI command server on {new Date(draft.syncedAt).toLocaleString()} (Idempotency Key:{' '}
                    <span className="font-mono">{draft.idempotencyKey}</span>)
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
                  <span className="text-[11px] text-slate-500">
                    Saved {new Date(draft.updatedAt).toLocaleString()}
                  </span>

                  <div className="flex flex-wrap items-center gap-2">
                    {!isSubmitted && !isSyncingRow && (
                      <button
                        type="button"
                        disabled={busyId === draft.localId}
                        onClick={() => navigate(`/citizen/report?draftId=${encodeURIComponent(draft.localId)}`)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs"
                      >
                        <Edit3 className="w-3 h-3" /> Edit
                      </button>
                    )}

                    {draft.status === OFFLINE_STATUSES.DRAFT && (
                      <button
                        type="button"
                        disabled={busyId === draft.localId}
                        onClick={() => handleQueueDraft(draft)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 text-xs"
                      >
                        Queue for Sync
                      </button>
                    )}

                    {canSyncRow && (
                      <button
                        type="button"
                        disabled={!isOnline || syncing || busyId === draft.localId}
                        onClick={() => openSyncConfirmation([draft.localId])}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-medium"
                      >
                        <RefreshCw className="w-3 h-3" />
                        {draft.status === OFFLINE_STATUSES.SYNC_FAILED ? 'Retry Sync' : 'Sync Now'}
                      </button>
                    )}

                    {!isSyncingRow && (
                      <button
                        type="button"
                        disabled={busyId === draft.localId}
                        onClick={() => handleDelete(draft)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-red-500/10 hover:bg-red-500/20 text-red-300 text-xs"
                      >
                        <Trash2 className="w-3 h-3" /> {isSubmitted ? 'Clear' : 'Delete'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Explicit Sync Confirmation Modal */}
      {confirmTargetIds && confirmDrafts.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="max-w-lg w-full rounded-xl bg-[#0B1120] border border-slate-700 p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2 text-white font-semibold text-base">
                <ShieldAlert className="w-5 h-5 text-amber-400" />
                Confirm Emergency Report Synchronization
              </div>
              <button
                type="button"
                onClick={() => setConfirmTargetIds(null)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              You are about to transmit <strong>{confirmDrafts.length}</strong> locally queued emergency report(s)
              including stored coordinates to the RESQNET AI command server under account{' '}
              <span className="font-mono text-cyan-300">{user.email}</span>:
            </p>

            <ul className="space-y-2 max-h-48 overflow-y-auto">
              {confirmDrafts.map((d) => (
                <li
                  key={d.localId}
                  className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 text-xs space-y-0.5"
                >
                  <div className="font-semibold text-white">{d.title}</div>
                  <div className="text-slate-400">
                    {d.category} · {d.locationName} · {d.affectedPeople} affected · Severity {d.severity}
                  </div>
                </li>
              ))}
            </ul>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setConfirmTargetIds(null)}
                className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmSync}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold"
              >
                <CloudUpload className="w-3.5 h-3.5" />
                Confirm &amp; Transmit Now
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
