import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { buildCar } from '../src/car/buildCar.js';
import { WHEEL_STYLES, buildWheel } from '../src/car/buildWheel.js';
import { DESIGNS } from '../src/car/designs.js';
import { carLayout } from '../src/car/layout.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), 'utf8'));
const catalogue = read('../../shared/cars.json');
const manifest = read('../public/models/models.json');

for (const id of Object.keys(DESIGNS)) {
  test(`${id} can be generated without any model file`, () => {
    const { body } = buildCar(id);
    for (const part of ['paint', 'glass', 'lens', 'drl', 'tail', 'dark', 'gloss', 'interior', 'carbon']) {
      assert.ok(body[part]?.attributes.position.count > 0, `${part} is missing`);
      assert.ok(body[part].attributes.position.array.every(Number.isFinite), `${part} has bad coordinates`);
    }
    assert.equal(carLayout(id).wheels.length, 4);
  });
  test(`${id} has a model entry`, () => {
    const entry = manifest[id];
    assert.ok(entry);
    if (entry.type === 'builtin') assert.ok(fs.existsSync(new URL(`../public/models/${entry.url}`, import.meta.url)));
  });
}
test('every wheel option has geometry', () => {
  assert.deepEqual(catalogue.options.wheels.map((w) => w.id).sort(), [...WHEEL_STYLES].sort());
  for (const style of WHEEL_STYLES) assert.ok(buildWheel(style, 0.35, 0.28).rim.attributes.position.count > 1000);
});
