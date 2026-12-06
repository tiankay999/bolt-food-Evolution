import cors from 'cors';
import express from 'express';

import { healthRouter } from './routes/health';

/** Builds the Express app without starting it (so tests can import it). */
export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.use('/health', healthRouter);

  return app;
}
