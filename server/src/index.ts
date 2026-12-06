import mongoose from 'mongoose';

import { createApp } from './app';
import { env } from './config/env';

async function main() {
  const app = createApp();

  app.listen(env.port, '0.0.0.0', () => {
    console.log(`API listening on http://localhost:${env.port}`);
  });

  if (!env.mongoUri) {
    console.warn('MONGO_URI is not set: running without a database. Copy .env.example to .env.');
    return;
  }

  try {
    await mongoose.connect(env.mongoUri);
    console.log('Connected to MongoDB');
  } catch (err) {
    console.error('MongoDB connection failed:', (err as Error).message);
  }
}

main();
