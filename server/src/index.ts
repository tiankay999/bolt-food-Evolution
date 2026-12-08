import http from 'http';

import { createApp } from './app';
import { connectDb } from './config/db';
import { assertEnv, env } from './config/env';
import { startSimulator } from './services/simulator';
import { createSocketServer } from './sockets';

async function main() {
  assertEnv('jwtSecret');

  const server = http.createServer(createApp());
  createSocketServer(server);
  server.listen(env.port, '0.0.0.0', () => {
    console.log(`API + Socket.IO listening on http://localhost:${env.port}`);
  });

  if (!env.mongoUri) {
    console.warn('MONGO_URI is not set: running without a database. Copy .env.example to .env.');
    return;
  }

  try {
    await connectDb(env.mongoUri);
    console.log('Connected to MongoDB');
    startSimulator();
  } catch (err) {
    console.error('MongoDB connection failed:', (err as Error).message);
  }
}

main();
