export function deriveNetworkStatus({ browserOnline, backendReachable, syncing, pendingSyncCount }) {
  if (syncing) return 'SYNCING';
  if (!browserOnline || !backendReachable) return 'OFFLINE';
  if (pendingSyncCount > 0) return 'SYNC_REQUIRED';
  return 'ONLINE';
}
