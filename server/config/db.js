import mongoose from 'mongoose';

let memoryServer = null;

function isPlaceholderUri(uri) {
  if (!uri || typeof uri !== 'string') return true;
  const trimmed = uri.trim();
  return (
    trimmed === '' ||
    trimmed.includes('<username>') ||
    trimmed.includes('<password>') ||
    trimmed.includes('<account>')
  );
}

export async function connectDB() {
  const uri = process.env.MONGODB_URI?.trim();
  const isProd = process.env.NODE_ENV === 'production';
  const forceMemory = process.env.USE_IN_MEMORY_DB === 'true';

  if (isProd) {
    if (forceMemory) {
      throw new Error(
        '[DB] USE_IN_MEMORY_DB=true is not permitted in production. Configure MONGODB_URI for Azure Cosmos DB / MongoDB.'
      );
    }
    if (isPlaceholderUri(uri)) {
      throw new Error(
        '[DB] MONGODB_URI is required in production. Provide a valid Azure Cosmos DB for MongoDB API connection string.'
      );
    }
  }

  if (!isPlaceholderUri(uri) && !forceMemory) {
    const isCosmos =
      uri.includes('cosmos.azure.com') || process.env.COSMOS_DB === 'true';

    // Azure Cosmos DB (RU API) requires retryWrites=false; safe across Cosmos RU, vCore, and MongoDB Atlas
    const connectionOptions = {
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      maxPoolSize: 10,
      retryWrites: process.env.MONGODB_RETRY_WRITES === 'true' ? true : false
    };

    if (isCosmos && !uri.includes('tls=') && !uri.includes('ssl=')) {
      connectionOptions.tls = true;
    }

    await mongoose.connect(uri, connectionOptions);
    const provider = isCosmos ? 'azure-cosmos-mongodb' : 'mongodb';
    console.log(`[DB] Connected to ${provider} (host: ${mongoose.connection.host})`);
    return { mode: provider };
  }

  // Local development / test fallback using mongodb-memory-server
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  memoryServer = await MongoMemoryServer.create({
    instance: { dbName: 'resqnet_ai' }
  });
  const memUri = memoryServer.getUri();
  await mongoose.connect(memUri);
  console.log('[DB] Connected to local in-memory MongoDB development instance');
  return { mode: 'memory' };
}

export async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
