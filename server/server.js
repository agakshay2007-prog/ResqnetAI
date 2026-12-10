import 'dotenv/config';
import http from 'http';
import jwt from 'jsonwebtoken';
import { Server as SocketIOServer } from 'socket.io';
import { connectDB } from './config/db.js';
import { buildCorsOptions } from './config/cors.js';
import { getJwtSecret } from './middleware/auth.js';
import { createApp } from './app.js';
import { seedDatabaseIfEmpty } from './scripts/seed.js';
import { recoverStaleAnalyzingEmergencies } from './agents/coordinationAgent.js';
import User from './models/User.js';

const PORT = Number(process.env.PORT) || 5000;
const HOST = '0.0.0.0';

export function configureSocketIO(httpServer) {
  const io = new SocketIOServer(httpServer, {
    cors: buildCorsOptions(),
    transports: ['websocket', 'polling']
  });

  // Require valid JWT on Socket.IO handshake and join authorized rooms
  io.use(async (socket, next) => {
    try {
      const authHeader = socket.handshake.headers?.authorization;
      const token =
        socket.handshake.auth?.token ||
        (authHeader?.startsWith('Bearer ') ? authHeader.split(' ')[1] : null);

      if (!token) {
        return next(new Error('Authentication required for real-time stream.'));
      }

      const decoded = jwt.verify(token, getJwtSecret());
      const user = await User.findById(decoded.id).select('_id role active assignedWarehouse').lean();
      if (!user || !user.active) {
        return next(new Error('Invalid or inactive user session.'));
      }

      socket.user = {
        id: String(user._id),
        role: user.role,
        assignedWarehouse: user.assignedWarehouse ? String(user.assignedWarehouse) : null
      };
      next();
    } catch {
      next(new Error('Invalid or expired real-time authentication token.'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.user.id}`);
    socket.join(`role:${socket.user.role}`);
    if (socket.user.assignedWarehouse) {
      socket.join(`warehouse:${socket.user.assignedWarehouse}`);
    }

    socket.emit('system:connected', {
      message: 'Connected to RESQNET AI authorized real-time command stream (simulated data).',
      role: socket.user.role,
      timestamp: new Date().toISOString()
    });
  });

  return io;
}

async function startServer() {
  getJwtSecret();

  const { mode } = await connectDB();
  await seedDatabaseIfEmpty();
  const recovered = await recoverStaleAnalyzingEmergencies();
  if (recovered > 0) {
    console.log(`[Startup] Recovered ${recovered} interrupted ANALYZING emergency lock(s).`);
  }

  const httpServer = http.createServer();
  const io = configureSocketIO(httpServer);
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

const isDirectExecution = process.argv[1] && process.argv[1].endsWith('server.js');
if (isDirectExecution) {
  startServer().catch((err) => {
    console.error('[Startup Error]', err.message);
    process.exit(1);
  });
}
