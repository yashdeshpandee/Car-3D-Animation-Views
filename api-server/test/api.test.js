import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';
import { loadCatalogue } from '../src/services/catalogue.js';
import { createConfigService } from '../src/services/configService.js';
import { createDemoProvider } from '../src/services/paymentProvider.js';
import { createStore } from '../src/services/store.js';

const RESULT = { buildCode: 'ABCD1234', price: { lines: [{ label: 'Noctis R', amount: 42500000 }], total: 42500000 }, performance: { topSpeed: 300, curve: [[0, 0]] } };
let base;
let server;
let dir;
let upstream; // replaces the network call to FastAPI
let calls = 0;

before(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'car-api-'));
  const catalogue = loadCatalogue(config.catalogueFile);
  const configService = createConfigService({
    url: 'http://service', timeoutMs: 500, internalKey: 'k', catalogue,
    fetchImpl: (...args) => (calls++, upstream(...args)),
  });
  const store = await createStore(path.join(dir, 'builds.json'));
  const payments = await createStore(path.join(dir, 'payments.json'));
  server = createApp({ config, catalogue, configService, store, payments, paymentProvider: createDemoProvider() }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(async () => {
  server.close();
  await fs.rm(dir, { recursive: true, force: true });
});

const ok = async () => Response.json(RESULT);
const selection = { paint: 'copper', finish: 'gloss', wheels: 'vektor', rim: 'silver', caliper: 'blue' };
const send = (url, method, body, visitor) =>
  fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(visitor && { 'X-Visitor-Id': visitor }) },
    body: body && JSON.stringify(body),
  });

test('lists cars and returns one', async () => {
  const all = await (await fetch(`${base}/cars`)).json();
  assert.equal(all.cars.length, 3);
  assert.equal((await fetch(`${base}/cars/noctis-r`)).status, 200);
  assert.equal((await fetch(`${base}/cars/nope`)).status, 404);
});

test('preview forwards the car, options and key, then caches', async () => {
  let seen;
  upstream = async (url, init) => ((seen = { url, init }), ok());
  calls = 0;
  const body = { carId: 'noctis-r', selection };
  assert.deepEqual(await (await send('/configurations/preview', 'POST', body)).json(), RESULT);
  await send('/configurations/preview', 'POST', body);
  assert.equal(calls, 1);
  assert.equal(seen.url, 'http://service/v1/process');
  assert.equal(seen.init.headers['X-Internal-Key'], 'k');
  assert.equal(JSON.parse(seen.init.body).car.physics.redline, 8200);
});

test('retries once, then reports the service as unavailable', async () => {
  calls = 0;
  upstream = async () => { throw new TypeError('down'); };
  const r = await send('/configurations/preview', 'POST', { carId: 'axiom-e', selection });
  assert.equal(r.status, 503);
  assert.equal((await r.json()).error.code, 'config_service_unavailable');
  assert.equal(calls, 2);
});

test('builds are private to the visitor who saved them', async () => {
  upstream = ok;
  const me = crypto.randomUUID();
  const other = crypto.randomUUID();
  const saved = await send('/configurations', 'POST', { name: '  Track day ', carId: 'noctis-r', selection }, me);
  assert.equal(saved.status, 201);
  const build = await saved.json();
  assert.equal(build.name, 'Track day');
  assert.equal(build.owner, undefined);

  assert.equal((await (await send('/configurations', 'GET', null, me)).json()).configurations.length, 1);
  assert.equal((await (await send('/configurations', 'GET', null, other)).json()).configurations.length, 0);
  assert.equal((await send(`/configurations/${build.id}`, 'GET')).status, 200);
  assert.equal((await send(`/configurations/${build.id}`, 'DELETE', null, other)).status, 404);
  assert.equal((await send(`/configurations/${build.id}`, 'DELETE', null, me)).status, 204);
  assert.equal((await send(`/configurations/${build.id}`, 'GET')).status, 404);
});

test('rejects bad input', async () => {
  const me = crypto.randomUUID();
  assert.equal((await send('/configurations', 'POST', { name: '', carId: 'noctis-r', selection }, me)).status, 400);
  assert.equal((await send('/configurations', 'POST', { name: 'x', carId: 'noctis-r', selection })).status, 400);
  assert.equal((await send('/configurations/preview', 'POST', { carId: '../etc', selection })).status, 400);
  const broken = await fetch(`${base}/configurations/preview`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' });
  assert.equal(broken.status, 400);
});

test('a corrupt data file is set aside, not fatal', async () => {
  const file = path.join(dir, 'bad.json');
  await fs.writeFile(file, '{oops');
  assert.deepEqual((await createStore(file)).list('x'), []);
  assert.ok((await fs.readdir(dir)).some((f) => f.startsWith('bad.json.corrupt-')));
});

const order = {
  carId: 'noctis-r', selection, plan: 'booking', method: 'upi', expectedAmount: 500000,
  customer: { name: 'Asha Kulkarni', email: 'asha@example.com', phone: '098765 43210' },
};
const pay = (body, visitor, key = crypto.randomUUID()) =>
  fetch(`${base}/payments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Visitor-Id': visitor, 'Idempotency-Key': key },
    body: JSON.stringify(body),
  });

test('a payment is priced by the server and gives a private PDF receipt', async () => {
  let sent;
  upstream = async (url, init) => {
    if (!url.endsWith('/v1/receipt')) return ok();
    sent = JSON.parse(init.body);
    return new Response('%PDF-1.4', { headers: { 'Content-Type': 'application/pdf' } });
  };
  const me = crypto.randomUUID();
  const r = await pay(order, me);
  assert.equal(r.status, 201);
  const p = await r.json();
  assert.equal(p.paid, 500000);
  assert.equal(p.demo, true);
  assert.equal(p.customer.phone, '+91 98765 43210');
  assert.match(p.receiptNumber, /^C3D-\d{8}-[0-9A-F]{8}$/);
  assert.equal(p.owner, undefined);

  const pdf = await fetch(`${base}/payments/${p.id}/receipt.pdf`, { headers: { 'X-Visitor-Id': me } });
  assert.equal(pdf.headers.get('content-type'), 'application/pdf');
  assert.equal(await pdf.text(), '%PDF-1.4');
  assert.equal(sent.receiptNumber, p.receiptNumber);
  assert.equal(sent.demo, true);
  const stranger = await fetch(`${base}/payments/${p.id}/receipt.pdf`, { headers: { 'X-Visitor-Id': crypto.randomUUID() } });
  assert.equal(stranger.status, 404);
  assert.equal((await (await send('/payments', 'GET', null, me)).json()).payments.length, 1);
});

test('without storage, the receipt comes with the payment and nothing is listed', async () => {
  upstream = async (url) => (url.endsWith('/v1/receipt') ? new Response('%PDF-1.4') : ok());
  const catalogue = loadCatalogue(config.catalogueFile);
  const configService = createConfigService({ url: 'http://service', timeoutMs: 500, internalKey: '', catalogue, fetchImpl: (...a) => upstream(...a) });
  const bare = createApp({ config, catalogue, configService, store: null, payments: null, paymentProvider: createDemoProvider() }).listen(0);
  await new Promise((r) => bare.once('listening', r));
  const url = `http://127.0.0.1:${bare.address().port}/api`;
  const headers = { 'Content-Type': 'application/json', 'X-Visitor-Id': crypto.randomUUID(), 'Idempotency-Key': crypto.randomUUID() };
  try {
    assert.equal((await (await fetch(`${url}/cars`)).json()).storage, 'browser');
    const p = await (await fetch(`${url}/payments`, { method: 'POST', headers, body: JSON.stringify(order) })).json();
    assert.equal(Buffer.from(p.receiptPdf, 'base64').toString(), '%PDF-1.4');
    assert.equal((await fetch(`${url}/payments`, { headers })).status, 404);
    assert.equal((await fetch(`${url}/configurations`, { headers })).status, 404);
  } finally {
    bare.close();
  }
});

test('a double click pays once', async () => {
  upstream = ok;
  const me = crypto.randomUUID();
  const key = crypto.randomUUID();
  const [a, b] = await Promise.all([pay(order, me, key), pay(order, me, key)]);
  const c = await pay(order, me, key);
  const ids = new Set(await Promise.all([a, b, c].map(async (r) => (await r.json()).id)));
  assert.equal(ids.size, 1);
  assert.equal((await (await send('/payments', 'GET', null, me)).json()).payments.length, 1);
});

test('declined, altered or incomplete payments are not recorded', async () => {
  upstream = ok;
  const me = crypto.randomUUID();
  assert.equal((await pay({ ...order, simulateDecline: true }, me)).status, 402);
  assert.equal((await pay({ ...order, expectedAmount: 1 }, me)).status, 409);
  assert.equal((await pay({ ...order, method: 'cash' }, me)).status, 400);
  assert.equal((await pay({ ...order, customer: { ...order.customer, phone: '12345' } }, me)).status, 400);
  assert.equal((await (await send('/payments', 'GET', null, me)).json()).payments.length, 0);
});
