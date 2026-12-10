import 'dotenv/config';
import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { connectDB } from './config/db.js';
import { buildCorsOptions } from './config/cors.js';
import { getJwtSecret } from './middleware/auth.js';
import { createApp } from './app.js';
import { seedDatabaseIfEmpty } from './scripts/seed.js';
import { recoverStaleAnalyzingEmergencies } from './agents/coordinationAgent.js';

const PORT = Number(process.env.PORT) || 5000;
const HOST = '0.0.0.0';

async function startServer() {
  // Fail fast in production if required secrets are missing
  getJwtSecret();

  // Wait for database connection before accepting traffic
  const { mode } = await connectDB();
  await seedDatabaseIfEmpty();
  const recovered = await recoverStaleAnalyzingEmergencies();
  if (recovered > 0) {
    console.log(`[Startup] Recovered ${recovered} interrupted ANALYZING emergency lock(s).`);
  }

  const httpServer = http.createServer();
  const io = new SocketIOServer(httpServer, {
    cors: buildCorsOptions(),
    transports: ['websocket', 'polling']
  });

  io.on('connection', (socket) => {
    socket.emit('system:connected', {
      message: 'Connected to RESQNET AI real-time command stream (simulated data).',
      timestamp: new Date().toISOString()
    });
  });

  const app = createApp({ io, dbMode: mode });
  httpServer.on('request', app);

  httpServer.listen(PORT, HOST, () => {
    console.log(
      `[Server] RESQNET AI listening on http://${HOST}:${PORT} (env: ${
        process.env.NODE_ENV || 'development'
      }, db: ${mode})`
    );
  });
}

startServer().catch((err) => {
  console.error('[Startup Error]', err.message);
  process.exit(1);
});
