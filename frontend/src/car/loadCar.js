import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import ModelWorker from './buildCar.worker.js?worker&inline';
import { carLayout } from './layout.js';
import { DESIGNS } from './designs.js';

const BASE = `${import.meta.env.BASE_URL}models/`;
const STALL_MS = 15000;
const STANDALONE = import.meta.env.MODE === 'standalone';

/** public/models/models.json says which file each car uses. */
let manifestPromise;
const manifest = () =>
  (manifestPromise ??= fetch(`${BASE}models.json`, { signal: AbortSignal.timeout(15000) }).then((r) => {
    if (!r.ok) throw new Error(`models.json answered ${r.status}`);
    return r.json();
  }));

/** Download with progress; gives up when no data arrives for STALL_MS. */
async function download(url, onProgress) {
  const ctrl = new AbortController();
  let timer;
  const alive = () => {
    clearTimeout(timer);
    timer = setTimeout(() => ctrl.abort(new Error('Download stalled')), STALL_MS);
  };
  alive();
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) throw new Error(`${url} answered ${r.status}`);
    const total = Number(r.headers.get('content-length')) || 0;
    const reader = r.body.getReader();
    const chunks = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      alive();
      chunks.push(value);
      got += value.length;
      if (total) onProgress?.(Math.min(1, got / total));
    }
    const out = new Uint8Array(got);
    let o = 0;
    for (const c of chunks) {
      out.set(c, o);
      o += c.length;
    }
    return out.buffer;
  } finally {
    clearTimeout(timer);
  }
}

let draco;
async function parseGltf(buffer, entry) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  if (entry.draco) {
    draco ??= new DRACOLoader(); // decoder files are bundled by Vite
    loader.setDRACOLoader(draco);
  }
  return loader.parseAsync(buffer, BASE);
}

function builtinFromGltf(gltf, id) {
  const body = {};
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    // Undo the quantisation transform so every car shares the same units.
    const src = o.geometry.attributes.position;
    const pos = new Float32Array(src.count * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < src.count; i++) v.fromBufferAttribute(src, i).applyMatrix4(o.matrixWorld).toArray(pos, i * 3);
    o.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    o.geometry.computeBoundingSphere();
    body[o.material.name] = o.geometry;
  });
  if (!body.paint) throw new Error('The model has no "paint" part');
  return { kind: 'builtin', id, body, ...carLayout(id) };
}

const listed = (names, value) => names?.some((n) => value?.toLowerCase().includes(n.toLowerCase()));

/** Licensed / third-party model: scale, ground and hook it up to the configurator. */
function externalFromGltf(gltf, id, entry) {
  const pivot = new THREE.Group();
  const model = gltf.scene;
  pivot.add(model);
  model.rotation.y = THREE.MathUtils.degToRad(entry.rotateY ?? 0);
  model.updateMatrixWorld(true);
  let bounds = new THREE.Box3().setFromObject(model);
  if (bounds.isEmpty()) throw new Error('The model is empty');
  model.scale.multiplyScalar((entry.length ?? 4.6) / (bounds.max.x - bounds.min.x));
  model.updateMatrixWorld(true);
  bounds = new THREE.Box3().setFromObject(model);
  model.position.x -= (bounds.min.x + bounds.max.x) / 2;
  model.position.z -= (bounds.min.z + bounds.max.z) / 2;
  model.position.y -= bounds.min.y;
  pivot.updateMatrixWorld(true);

  const swaps = []; // meshes whose material the configurator replaces
  const wheelNodes = [];
  model.traverse((o) => {
    if (listed(entry.wheels, o.name) && !wheelNodes.some((w) => isInside(o, w))) wheelNodes.push(o);
    if (!o.isMesh) return;
    o.castShadow = true;
    const name = Array.isArray(o.material) ? '' : o.material.name;
    if (listed(entry.paint, name)) swaps.push([o, 'paint']);
    else if (listed(entry.caliper, name)) swaps.push([o, 'caliper']);
    else if (listed(entry.rim, name)) swaps.push([o, 'rim']);
  });
  if (entry.paint && !swaps.some(([, k]) => k === 'paint')) {
    console.warn(`[models] ${id}: no material name contains ${JSON.stringify(entry.paint)}; paint colours will have no effect.`);
  }
  let wheels = [];
  if (wheelNodes.length) {
    wheels = wheelNodes.map((node) => {
      const b = new THREE.Box3().setFromObject(node);
      const c = b.getCenter(new THREE.Vector3());
      const s = b.getSize(new THREE.Vector3());
      return { position: [c.x, c.y, c.z], radius: s.y / 2, width: s.z, front: c.x > 0, side: c.z > 0 ? 1 : -1 };
    });
    // The configurator's own wheels take the place of the originals.
    if (entry.replaceWheels !== false) for (const n of wheelNodes) n.visible = false;
    else wheels = [];
  }
  const size = new THREE.Box3().setFromObject(pivot);
  return { kind: 'external', id, scene: pivot, swaps, wheels, front: size.max.x, rear: size.min.x };
}
function isInside(o, ancestor) {
  for (let p = o.parent; p; p = p.parent) if (p === ancestor) return true;
  return false;
}

/** Fallback: generate the car in the browser. Needs no files at all. */
function generate(id) {
  const design = DESIGNS[id] ? id : 'noctis-r';
  return new Promise((resolve, reject) => {
    const worker = new ModelWorker();
    const finish = (fn, v) => {
      worker.terminate();
      fn(v);
    };
    worker.onerror = (e) => finish(reject, new Error(e.message || 'Worker failed'));
    worker.onmessage = ({ data }) => {
      if (data.error) return finish(reject, new Error(data.error));
      const body = {};
      for (const [name, p] of Object.entries(data.parts)) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(p.position, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(p.normal, 3));
        body[name] = g;
      }
      finish(resolve, { kind: 'builtin', id, body, ...carLayout(design) });
    };
    worker.postMessage({ id: design });
  }).catch(async (err) => {
    console.warn('[models] worker unavailable, building on the main thread:', err.message);
    const { buildCar } = await import('./buildCar.js');
    return { kind: 'builtin', id, body: buildCar(design).body, ...carLayout(design) };
  });
}

const cache = new Map();

/** Load order: GLB from /public/models -> car generated in the browser. */
export function loadCar(id, onProgress) {
  if (!cache.has(id)) {
    const job = (async () => {
      if (!STANDALONE) { // the single-file preview has no models folder
        try {
          const entry = (await manifest())[id];
          if (!entry) throw new Error('not listed in models.json');
          const gltf = await parseGltf(await download(BASE + entry.url, onProgress), entry);
          return entry.type === 'external' ? externalFromGltf(gltf, id, entry) : builtinFromGltf(gltf, id);
        } catch (err) {
          console.warn(`[models] ${id}: using the generated car instead (${err.message})`);
        }
      }
      return generate(id);
    })();
    job.catch(() => cache.delete(id));
    cache.set(id, job);
  }
  return cache.get(id);
}
