function sanitizeValue(val) {
  if (Array.isArray(val)) {
    return val.map(sanitizeValue);
  }
  if (val && typeof val === 'object') {
    const clean = {};
    for (const [k, v] of Object.entries(val)) {
      // Strip MongoDB operator keys ($gt, $ne, etc.) and dotted keys to prevent NoSQL injection
      if (k.startsWith('$') || k.includes('.')) continue;
      clean[k] = sanitizeValue(v);
    }
    return clean;
  }
  return val;
}

export function sanitizeNoSql(req, res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValue(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    req.query = sanitizeValue(req.query);
  }
  if (req.params && typeof req.params === 'object') {
    req.params = sanitizeValue(req.params);
  }
  next();
}

export function createRateLimiter({ windowMs = 15 * 60 * 1000, max = 100, message } = {}) {
  const hits = new Map();

  return (req, res, next) => {
    if (process.env.NODE_ENV === 'test' && req.headers['x-enforce-rate-limit'] !== 'true') {
      return next();
    }

    const key = `${req.ip || 'unknown'}:${req.baseUrl || ''}${req.path || ''}`;
    const now = Date.now();
    const record = hits.get(key);

    if (!record || now - record.windowStart > windowMs) {
      hits.set(key, { count: 1, windowStart: now });
      return next();
    }

    record.count += 1;
    if (record.count > max) {
      const retryAfterSec = Math.ceil((windowMs - (now - record.windowStart)) / 1000);
      res.set('Retry-After', String(Math.max(1, retryAfterSec)));
      return res.status(429).json({
        message: message || 'Too many requests. Please wait and try again.'
      });
    }

    // Periodic pruning to prevent unbounded memory growth
    if (hits.size > 5000) {
      for (const [k, v] of hits.entries()) {
        if (now - v.windowStart > windowMs) hits.delete(k);
      }
    }

    next();
  };
}
