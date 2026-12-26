import * as THREE from 'three';
import { SUBTRACTION, INTERSECTION, Brush, Evaluator } from 'three-bvh-csg';
import { sampleClosedBSpline } from './curves.js';

/** Boolean + lofting toolkit. Units are metres. +x is the nose, +y up, +z the left side. */

const evaluator = new Evaluator();
evaluator.attributes = ['position', 'normal'];
evaluator.useGroups = true;

export function brush(geometry, material) {
  const b = new Brush(geometry, material);
  b.updateMatrixWorld(true);
  return b;
}
export const subtract = (a, b) => evaluator.evaluate(a, b, SUBTRACTION);
export const intersect = (a, b) => evaluator.evaluate(a, b, INTERSECTION);

/** Loft closed [z,y] rings along x into a watertight solid. */
export function loft(xs, ringAt, ringSamples) {
  const pos = [];
  const idx = [];
  const rings = xs.length;
  const pole = (x) => {
    const ring = sampleClosedBSpline(ringAt(x), ringSamples);
    let y = 0;
    for (const p of ring) y += p[1];
    pos.push(x, y / ringSamples, 0);
  };
  pole(xs[0]);
  for (let i = 1; i < rings - 1; i++) {
    for (const [z, y] of sampleClosedBSpline(ringAt(xs[i]), ringSamples)) pos.push(xs[i], y, z);
  }
  pole(xs[rings - 1]);
  const last = pos.length / 3 - 1;
  const at = (r, s) => 1 + (r - 1) * ringSamples + (s % ringSamples);
  for (let s = 0; s < ringSamples; s++) {
    idx.push(0, at(1, s), at(1, s + 1));
    idx.push(last, at(rings - 2, s + 1), at(rings - 2, s));
  }
  for (let r = 1; r < rings - 2; r++) {
    for (let s = 0; s < ringSamples; s++) {
      const a = at(r, s);
      const b = at(r, s + 1);
      const c = at(r + 1, s);
      const d = at(r + 1, s + 1);
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  if (signedVolume(g) < 0) flip(g);
  g.computeVertexNormals();
  return g;
}

export function signedVolume(g) {
  const p = g.attributes.position;
  const ix = g.index;
  const n = ix ? ix.count : p.count;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  let v = 0;
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(p, ix ? ix.getX(i) : i);
    b.fromBufferAttribute(p, ix ? ix.getX(i + 1) : i + 1);
    c.fromBufferAttribute(p, ix ? ix.getX(i + 2) : i + 2);
    v += a.dot(b.cross(c));
  }
  return v / 6;
}

function flip(g) {
  const arr = g.index ? g.index.array : null;
  if (arr) {
    for (let i = 0; i < arr.length; i += 3) [arr[i + 1], arr[i + 2]] = [arr[i + 2], arr[i + 1]];
    return;
  }
  for (const name of Object.keys(g.attributes)) {
    const at = g.attributes[name];
    const s = at.itemSize;
    for (let i = 0; i < at.count; i += 3) {
      for (let k = 0; k < s; k++) {
        const t = at.array[(i + 1) * s + k];
        at.array[(i + 1) * s + k] = at.array[(i + 2) * s + k];
        at.array[(i + 2) * s + k] = t;
      }
    }
  }
}

/** Polygon with rounded corners. pts: [u, v, radius?] */
export function roundedShape(pts, radius = 0.02) {
  const n = pts.length;
  const shape = new THREE.Shape();
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const a = pts[(i + n - 1) % n];
    const b = pts[(i + 1) % n];
    const r = p[2] ?? radius;
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]);
    const lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const ra = Math.min(r, la * 0.48);
    const rb = Math.min(r, lb * 0.48);
    const s = [p[0] + ((a[0] - p[0]) * ra) / la, p[1] + ((a[1] - p[1]) * ra) / la];
    const e = [p[0] + ((b[0] - p[0]) * rb) / lb, p[1] + ((b[1] - p[1]) * rb) / lb];
    if (i === 0) shape.moveTo(s[0], s[1]);
    else shape.lineTo(s[0], s[1]);
    if (r > 0) shape.quadraticCurveTo(p[0], p[1], e[0], e[1]);
  }
  shape.closePath();
  return shape;
}

/** Closed outline that follows a smoothed polyline at a constant thickness. */
export function ribbonShape(pts, width, { closed = false, samples = 60, tension = 0.5, sharp = false } = {}) {
  let line;
  if (sharp) line = pts.map((p) => new THREE.Vector2(p[0], p[1]));
  else {
    const c = new THREE.CatmullRomCurve3(
      pts.map((p) => new THREE.Vector3(p[0], p[1], 0)),
      closed,
      'catmullrom',
      tension,
    );
    line = c.getSpacedPoints(samples).map((p) => new THREE.Vector2(p.x, p.y));
    if (closed) line.pop();
  }
  const n = line.length;
  const left = [];
  const right = [];
  for (let i = 0; i < n; i++) {
    const a = closed ? line[(i + n - 1) % n] : line[Math.max(0, i - 1)];
    const b = closed ? line[(i + 1) % n] : line[Math.min(n - 1, i + 1)];
    const d = b.clone().sub(a).normalize();
    const w = width / 2;
    left.push(new THREE.Vector2(line[i].x - d.y * w, line[i].y + d.x * w));
    right.push(new THREE.Vector2(line[i].x + d.y * w, line[i].y - d.x * w));
  }
  if (!closed) return new THREE.Shape([...left, ...right.reverse()]);
  const area = THREE.ShapeUtils.area(left) > THREE.ShapeUtils.area(right);
  const s = new THREE.Shape(area ? left : right);
  s.holes.push(new THREE.Path(area ? right : left));
  return s;
}

const AXES = {
  // drawing coordinates (a, b) + depth c -> car space
  side: (a, b, c) => [a, b, c], // drawn as (x, y), pushed along z
  front: (a, b, c) => [c, b, a], // drawn as (z, y), pushed along x
  top: (a, b, c) => [a, c, b], // drawn as (x, z), pushed along y
};

/**
 * Pushes a 2D drawing through the car to make a cutter.
 * mirror: also adds the copy on the right-hand side of the car.
 */
export function prism(shape, axis, from, to, { mirror = false, segments = 10 } = {}) {
  const src = new THREE.ExtrudeGeometry(shape, { depth: to - from, bevelEnabled: false, curveSegments: segments });
  const g = src.index ? src.toNonIndexed() : src;
  const map = AXES[axis];
  const p = g.attributes.position;
  const out = new Float32Array(p.count * 3 * (mirror ? 2 : 1));
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = map(p.getX(i), p.getY(i), p.getZ(i) + from);
    out.set([x, y, z], i * 3);
    if (mirror) out.set([x, y, -z], (p.count + i) * 3);
  }
  const make = (arr) => {
    const m = new THREE.BufferGeometry();
    m.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    if (signedVolume(m) < 0) flip(m);
    m.computeVertexNormals();
    return m;
  };
  if (!mirror) return make(out);
  return mergeSoup([make(out.slice(0, p.count * 3)), make(out.slice(p.count * 3))]);
}

/** Merge geometries down to a plain position + normal triangle soup. */
export function mergeSoup(list) {
  const parts = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const total = parts.reduce((s, g) => s + g.attributes.position.count, 0);
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  let o = 0;
  for (const g of parts) {
    const p = g.attributes.position;
    const nn = g.attributes.normal;
    for (let i = 0; i < p.count; i++, o += 3) {
      pos[o] = p.getX(i);
      pos[o + 1] = p.getY(i);
      pos[o + 2] = p.getZ(i);
      nor[o] = nn.getX(i);
      nor[o + 1] = nn.getY(i);
      nor[o + 2] = nn.getZ(i);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}

/** Splits a CSG result into one geometry per material. */
export function splitByMaterial(mesh, sink) {
  const g = mesh.geometry;
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const groups = g.groups.length ? g.groups : [{ start: 0, count: Infinity, materialIndex: 0 }];
  const ix = g.index;
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const limit = Math.min(ix ? ix.count : p.count, g.drawRange.count);
  for (const gr of groups) {
    const end = Math.min(limit, gr.start + gr.count);
    if (end <= gr.start) continue;
    const pos = new Float32Array((end - gr.start) * 3);
    const nor = new Float32Array((end - gr.start) * 3);
    for (let i = gr.start, o = 0; i < end; i++, o += 3) {
      const v = ix ? ix.getX(i) : i;
      pos[o] = p.getX(v);
      pos[o + 1] = p.getY(v);
      pos[o + 2] = p.getZ(v);
      nor[o] = n.getX(v);
      nor[o + 1] = n.getY(v);
      nor[o + 2] = n.getZ(v);
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    sink(mats[gr.materialIndex].name, out);
  }
}

export function box(w, h, d, x, y, z, rot) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)));
  g.translate(x, y, z);
  return g;
}

export function tube(points, r, segments = 40, radial = 8) {
  const c = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(c, segments, r, radial, false);
}
