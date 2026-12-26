import { config } from './config.js';
import { createApp } from './app.js';
import { loadCatalogue } from './services/catalogue.js';
import { createConfigService } from './services/configService.js';
import { createDemoProvider } from './services/paymentProvider.js';
import { createStore } from './services/store.js';

const catalogue = loadCatalogue(config.catalogueFile);
const onServer = config.storage === 'server';
const store = onServer ? await createStore(config.dataFile) : null;
const payments = onServer ? await createStore(config.paymentsFile) : null;
const configService = createConfigService({
  url: config.configServiceUrl,
  timeoutMs: config.configServiceTimeoutMs,
  internalKey: config.internalApiKey,
  catalogue,
});
if (config.production && !config.internalApiKey) console.warn('[api] INTERNAL_API_KEY is not set');

const server = createApp({ config, catalogue, configService, store, payments, paymentProvider: createDemoProvider() }).listen(config.port, (err) => {
  if (err) {
    console.error(`[api] could not listen on port ${config.port}: ${err.message}`);
    process.exit(1);
  }
  console.log(`[api] http://localhost:${config.port}  ->  configuration service at ${config.configServiceUrl}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 5000).unref();
  });
}
