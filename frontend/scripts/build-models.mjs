/**
 * Pre-builds the three built-in cars as compressed GLB files so that visitors
 * download ~0.5 MB instead of running the solid modeller in their browser.
 *   npm run models
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { buildCar } from '../src/car/buildCar.js';
import { DESIGNS } from '../src/car/designs.js';

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/models');
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

for (const id of Object.keys(DESIGNS)) {
  const car = buildCar(id);
  const doc = new Document();
  doc.getRoot().getAsset().copyright = 'Original procedural design, part of Car 3D Animation Views';
  const buffer = doc.createBuffer();
  const scene = doc.createScene(id);
  for (const [name, g] of Object.entries(car.body)) {
    const prim = doc
      .createPrimitive()
      .setMaterial(doc.createMaterial(name))
      .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(g.attributes.position.array).setBuffer(buffer))
      .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(g.attributes.normal.array).setBuffer(buffer));
    scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
  }
  await doc.transform(weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeNormal: 12 }));
  const file = path.join(out, `${id}.glb`);
  await io.write(file, doc);
  console.log(`${id}.glb  ${((await fs.stat(file)).size / 1024).toFixed(0)} kB`);
}
