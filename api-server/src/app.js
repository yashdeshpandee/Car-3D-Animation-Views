import compression from 'compression';
import cors from 'cors';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { errorHandler, notFound } from './lib/errors.js';
import { carsRouter } from './routes/cars.js';
import { configurationsRouter } from './routes/configurations.js';
import { paymentsRouter } from './routes/payments.js';

export function createApp({ config, catalogue, configService, store, payments, paymentProvider }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigins, methods: ['GET', 'POST', 'DELETE'], allowedHeaders: ['Content-Type', 'X-Visitor-Id', 'Idempotency-Key'] }));
  app.use(compression());
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', async (_req, res) => {
    const configOk = await configService.healthy();
    res.set('Cache-Control', 'no-store').json({ status: configOk ? 'ok' : 'degraded', services: { api: 'ok', configService: configOk ? 'ok' : 'unavailable' } });
  });
  app.use('/api', rateLimit({
    windowMs: 60_000, limit: 300, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: { code: 'rate_limited', message: 'Too many requests. Wait a minute and try again.' } },
  }));
  app.use('/api/cars', carsRouter(catalogue, store ? 'server' : 'browser'));
  app.use('/api/configurations', configurationsRouter({ catalogue, configService, store, maxBuilds: config.maxBuildsPerVisitor }));
  app.use('/api/payments', paymentsRouter({ catalogue, configService, payments, provider: paymentProvider }));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
