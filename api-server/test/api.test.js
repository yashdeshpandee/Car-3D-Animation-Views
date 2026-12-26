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
import { createStore } from '../src/services/store.js';

const RESULT = { buildCode: 'ABCD1234', price: { lines: [], total: 1 }, performance: { topSpeed: 300, curve: [[0, 0]] } };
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
  server = createApp({ config, catalogue, configService, store }).listen(0);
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
