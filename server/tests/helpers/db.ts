import os from 'os';
import mongoose from 'mongoose';

/**
 * Connects mongoose to the in-memory MongoDB started in globalSetup.
 *
 * MongoDB driver 7.9 loads Node's `os` module with a dynamic import(), which Jest's
 * CommonJS sandbox can't run. The handshake then goes out empty and the server rejects
 * it ("Missing required sub-document 'driver'"). Passing `os` in directly avoids that.
 * Only tests need this; the real server runs in plain Node.
 */
export async function connectTestDb(dbName: string) {
  const uri = process.env.TEST_MONGO_URI;
  if (!uri) throw new Error('TEST_MONGO_URI not set: is globalSetup configured?');
  await mongoose.connect(`${uri}${dbName}`, { runtimeAdapters: { os } } as mongoose.ConnectOptions);
}

export async function disconnectTestDb() {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
