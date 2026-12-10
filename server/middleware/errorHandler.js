import { validationResult } from 'express-validator';

export function validateRequest(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      message: errors.array()[0].msg,
      errors: errors.array()
    });
  }
  next();
}

export function errorHandler(err, req, res, next) {
  const isProd = process.env.NODE_ENV === 'production';
  if (isProd) {
    console.error(`[API Error] ${req.method} ${req.originalUrl}: ${err.message}`);
  } else {
    console.error('[API Error]', err);
  }

  if (err.message?.startsWith('CORS policy blocked')) {
    return res.status(403).json({ message: err.message });
  }

  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({ message: messages[0] || 'Validation failed', errors: messages });
  }

  if (err.name === 'CastError') {
    return res.status(400).json({ message: `Invalid identifier format for ${err.path}` });
  }

  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    return res.status(409).json({ message: `Duplicate value for ${field}` });
  }

  const status = err.statusCode || 500;
  res.status(status).json({
    message: isProd && status === 500 ? 'Internal server error' : err.message || 'Internal server error'
  });
}
