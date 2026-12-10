export function registerServiceWorker(nav = typeof navigator !== 'undefined' ? navigator : null) {
  if (!nav || !('serviceWorker' in nav)) {
    return Promise.resolve(null);
  }
  return nav.serviceWorker.register('/sw.js').catch((err) => {
    console.warn('[PWA] Service worker registration skipped:', err.message);
    return null;
  });
}
