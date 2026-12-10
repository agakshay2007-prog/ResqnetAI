import mongoose from 'mongoose';

let memoryServer = null;

export async function connectDB() {
  const uri = process.env.MONGODB_URI;
  const forceMemory = process.env.USE_IN_MEMORY_DB === 'true';

  if (uri && !forceMemory && !uri.includes('<username>')) {
    await mongoose.connect(uri);
    console.log('[DB] Connected to MongoDB:', mongoose.connection.host);
    return { mode: 'mongodb', uri };
  }

  // Local fallback using mongodb-memory-server so judges/developers can run without external Atlas credentials
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  memoryServer = await MongoMemoryServer.create({
    instance: { dbName: 'resqnet_ai' }
  });
  const memUri = memoryServer.getUri();
  await mongoose.connect(memUri);
  console.log('[DB] Connected to local in-memory MongoDB simulation instance');
  return { mode: 'memory', uri: memUri };
}

export async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
