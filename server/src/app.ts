import cors from 'cors';
import express from 'express';

import { errorHandler, notFoundHandler } from './middleware/errors';
import { authRouter } from './routes/auth';
import { healthRouter } from './routes/health';
import { meRouter } from './routes/me';

/** Builds the Express app without starting it (so tests can import it). */
export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '100kb' }));

  app.use('/health', healthRouter);
  app.use('/auth', authRouter);
  app.use('/me', meRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
