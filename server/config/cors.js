function normalizeOrigin(origin) {
  return origin.trim().replace(/\/+$/, '');
}

export function getAllowedOrigins() {
  const raw = process.env.CLIENT_URL || '';
  const origins = raw
    .split(',')
    .map(normalizeOrigin)
    .filter(Boolean);

  if (origins.length === 0 && process.env.NODE_ENV !== 'production') {
    origins.push('http://localhost:5173', 'http://127.0.0.1:5173');
  }
  return origins;
}

export function buildCorsOptions() {
  const allowedOrigins = getAllowedOrigins();
  const allowVercelPreviews = process.env.ALLOW_VERCEL_PREVIEWS === 'true';
  const isProd = process.env.NODE_ENV === 'production';

  return {
    origin: (origin, callback) => {
      // Allow server-to-server, curl, and health check requests with no Origin header
      if (!origin) {
        return callback(null, true);
      }

      const normalized = normalizeOrigin(origin);
      if (allowedOrigins.includes('*') || allowedOrigins.includes(normalized)) {
        return callback(null, true);
      }

      if (allowVercelPreviews && /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(normalized)) {
        return callback(null, true);
      }

      if (!isProd && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(normalized)) {
        return callback(null, true);
      }

      return callback(new Error(`CORS policy blocked origin: ${origin}`));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true
  };
}
