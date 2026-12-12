import cors from 'cors';
import express from 'express';
import path from 'node:path';

import { errorHandler, notFoundHandler } from './middleware/errors';
import { agentRouter } from './routes/agent';
import { authRouter } from './routes/auth';
import { chatRouter } from './routes/chat';
import { complaintsRouter } from './routes/complaints';
import { demoRouter } from './routes/demo';
import { orderActionsRouter } from './routes/orderActions';
import { courierRouter, restaurantRouter } from './routes/staff';
import { healthRouter } from './routes/health';
import { meRouter } from './routes/me';
import { menuItemsRouter } from './routes/menuItems';
import { ordersRouter } from './routes/orders';
import { restaurantsRouter } from './routes/restaurants';

/** Builds the Express app without starting it (so tests can import it). */
export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '100kb' }));

  // Seeded food photos (public, long-cached). Uploads are never served from here.
  app.use('/static', express.static(path.join(__dirname, '..', 'public'), { maxAge: '7d', index: false }));

  app.use('/health', healthRouter);
  app.use('/auth', authRouter);
  app.use('/me', meRouter);
  app.use('/restaurants', restaurantsRouter);
  app.use('/menu-items', menuItemsRouter);
  // Routes for every participant role go before the customer-only orders router.
  app.use('/orders', chatRouter);
  app.use('/orders', orderActionsRouter);
  app.use('/orders', ordersRouter);
  app.use('/courier', courierRouter);
  app.use('/restaurant', restaurantRouter);
  app.use('/complaints', complaintsRouter);
  app.use('/agent', agentRouter);
  app.use('/demo', demoRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
