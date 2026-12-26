import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const int = (value, fallback) => (Number.isFinite(Number.parseInt(value, 10)) ? Number.parseInt(value, 10) : fallback);

export const config = {
  port: int(process.env.PORT, 4000),
  production: process.env.NODE_ENV === 'production',
  corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173').split(',').map((s) => s.trim()).filter(Boolean),
  trustProxy: int(process.env.TRUST_PROXY, 0),
  catalogueFile: process.env.CATALOGUE_FILE ?? path.resolve(here, '../../shared/cars.json'),
  dataFile: process.env.DATA_FILE ?? path.resolve(here, '../data/configurations.json'),
  paymentsFile: process.env.PAYMENTS_FILE ?? path.resolve(here, '../data/payments.json'),
  configServiceUrl: (process.env.CONFIG_SERVICE_URL ?? 'http://127.0.0.1:8000').replace(/\/$/, ''),
  configServiceTimeoutMs: int(process.env.CONFIG_SERVICE_TIMEOUT_MS, 2500),
  internalApiKey: process.env.INTERNAL_API_KEY ?? '',
  maxBuildsPerVisitor: int(process.env.MAX_BUILDS_PER_VISITOR, 30),
};
