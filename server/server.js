import 'dotenv/config';
import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { connectDB } from './config/db.js';
import { createApp } from './app.js';
import { seedDatabaseIfEmpty } from './scripts/seed.js';

const PORT = process.env.PORT || 5000;

async function startServer() {
  const { mode } = await connectDB();
  await seedDatabaseIfEmpty();

  const httpServer = http.createServer();
  const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim());

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: allowedOrigins,
      methods: ['GET', 'POST', 'PATCH'],
      credentials: true
    }
  });

  io.on('connection', (socket) => {
    socket.emit('system:connected', {
      message: 'Connected to RESQNET AI real-time command stream (simulated data).',
      timestamp: new Date().toISOString()
    });
  });

  const app = createApp({ io, dbMode: mode });
  httpServer.on('request', app);

  httpServer.listen(PORT, () => {
    console.log(`[Server] RESQNET AI running on http://localhost:${PORT} (DB mode: ${mode})`);
  });
}

startServer().catch((err) => {
  console.error('[Startup Error]', err);
  process.exit(1);
});
