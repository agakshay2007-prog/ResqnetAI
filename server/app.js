import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import mongoose from 'mongoose';

import authRoutes from './routes/authRoutes.js';
import emergencyRoutes from './routes/emergencyRoutes.js';
import warehouseRoutes from './routes/warehouseRoutes.js';
import inventoryRoutes from './routes/inventoryRoutes.js';
import vehicleRoutes from './routes/vehicleRoutes.js';
import agentRoutes from './routes/agentRoutes.js';
import deliveryRoutes from './routes/deliveryRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import { errorHandler } from './middleware/errorHandler.js';
import { buildCorsOptions } from './config/cors.js';
import { sanitizeNoSql, createRateLimiter } from './middleware/security.js';

export function createApp({ io = null, dbMode = 'unknown' } = {}) {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(cors(buildCorsOptions()));

  app.use(express.json({ limit: '1mb' }));
  app.use(sanitizeNoSql);
  app.use(
    '/api',
    createRateLimiter({
      windowMs: 15 * 60 * 1000,
      max: 600,
      message: 'API rate limit exceeded. Please wait before sending more requests.'
    })
  );
  if (process.env.NODE_ENV === 'production') {
    app.use(morgan('combined'));
  } else if (process.env.NODE_ENV !== 'test') {
    app.use(morgan('dev'));
  }

  // Attach socket.io instance to every request
  app.use((req, res, next) => {
    req.io = io;
    next();
  });

  app.get('/api/health', (req, res) => {
    const dbStateMap = {
      0: 'disconnected',
      1: 'connected',
      2: 'connecting',
      3: 'disconnecting'
    };
    const isConnected = mongoose.connection.readyState === 1;
    res.status(isConnected ? 200 : 503).json({
      status: isConnected ? 'ok' : 'degraded',
      service: 'RESQNET AI Backend',
      database: dbStateMap[mongoose.connection.readyState] || 'unknown',
      dbMode,
      environment: process.env.NODE_ENV || 'development',
      simulationNotice: 'Hackathon simulation environment. Data is simulated.',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString()
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/emergencies', emergencyRoutes);
  app.use('/api/warehouses', warehouseRoutes);
  app.use('/api/inventory', inventoryRoutes);
  app.use('/api/vehicles', vehicleRoutes);
  app.use('/api/agents', agentRoutes);
  app.use('/api/deliveries', deliveryRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/notifications', notificationRoutes);

  app.use((req, res) => {
    res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
  });

  app.use(errorHandler);

  return app;
}
