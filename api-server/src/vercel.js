/** Entry point on Vercel, which starts the app itself. Everywhere else, use server.js. */
import express from 'express'; // Vercel looks for this import to recognise the framework
import raw from '../../shared/cars.json' with { type: 'json' };
import { createApp } from './app.js';
import { config } from './config.js';
import { createCatalogue } from './services/catalogue.js';
import { createConfigService } from './services/configService.js';
import { createDemoProvider } from './services/paymentProvider.js';

const catalogue = createCatalogue(raw);
const configService = createConfigService({
  url: config.configServiceUrl,
  timeoutMs: config.configServiceTimeoutMs,
  internalKey: config.internalApiKey,
  catalogue,
});

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', config.trustProxy);
app.use(createApp({ config, catalogue, configService, store: null, payments: null, paymentProvider: createDemoProvider() }));
export default app;
