import mongoose from 'mongoose';

export async function connectDb(uri: string) {
  await mongoose.connect(uri);
  // Build indexes (unique email, etc.) before the app relies on them.
  await mongoose.connection.syncIndexes();
}

export async function disconnectDb() {
  await mongoose.disconnect();
}
