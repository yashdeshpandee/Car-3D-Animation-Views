import * as THREE from 'three';
import { makeCurve, lerp } from './curves.js';
import {
  brush, subtract, intersect, loft, prism, roundedShape, ribbonShape, mergeSoup, splitByMaterial, box, tube,
} from './solids.js';
import { DESIGNS } from './designs.js';

/** Named placeholders. Real materials are attached later, by name. */
const M = Object.fromEntries(
  ['paint', 'dark', 'gloss', 'carbon', 'glass', 'lens', 'drl', 'tail', 'metal', 'interior', 'mesh', 'skip'].map((name) => {
    const m = new THREE.MeshBasicMaterial();
    m.name = name;
    return [name, m];
  }),
);

const RING = 132;

/** x stations: dense near the tips (where the plan view curves) and even in between. */
function stations(front, rear, frontFrom, rearFrom, frontPower, rearPower) {
  const xs = [];
  const N = 34;
  for (let i = N; i >= 1; i--) {
    const s = Math.sin((i / N) * (Math.PI / 2)) ** (2 / frontPower);
    xs.push(frontFrom + (front - frontFrom) * s);
  }
  const mid = Math.max(8, Math.round((frontFrom - rearFrom) / 0.045));
  for (let i = 0; i <= mid; i++) xs.push(lerp(frontFrom, rearFrom, i / mid));
  for (let i = 1; i <= N; i++) {
    const s = Math.sin((i / N) * (Math.PI / 2)) ** (2 / rearPower);
    xs.push(rearFrom + (rear - rearFrom) * s);
  }
  return xs;
}

/** 1 in the middle of the car, falling to 0 at the tip along a superellipse. */
const cap = (x, from, tip, power) => {
  const s = (x - from) / (tip - from);
  if (s <= 0) return 1;
  return Math.max(0, 1 - Math.min(1, s) ** power) ** (1 / power);
};

const mirrored = (half) => {
  const ring = half.map((p) => [...p]);
  for (let i = half.length - 2; i > 0; i--) ring.push([-half[i][0], half[i][1]]);
  return ring;
};

function bodySurface(d) {
  const c = {};
  for (const k of ['width', 'crest', 'centre', 'bottom', 'wide', 'tuck', 'crestInset']) c[k] = makeCurve(d[k], 0.09);
  const halfWidth = (x) =>
    c.width(x) * cap(x, d.nose.widthFrom, d.front, d.nose.widthPower) * cap(x, d.tail.widthFrom, d.rear, d.tail.widthPower);
  const ringAt = (x) => {
    const W = c.width(x);
    const w = halfWidth(x);
    const hf = cap(x, d.nose.heightFrom, d.front, d.nose.heightPower);
    const hr = cap(x, d.tail.heightFrom, d.rear, d.tail.heightPower);
    const yb = c.bottom(x);
    const yw = c.wide(x);
    const ys = c.crest(x);
    const yc = c.centre(x);
    const inset = c.crestInset(x);
    const tuck = c.tuck(x) / W;
    const half = [
      [0, yb],
      [0.5, yb],
      [0.9, yb],
      [0.985 - tuck * 0.25, yb + 0.02],
      [0.985 - tuck * 0.9, lerp(yb, yw, 0.42)],
      [0.998 - tuck * 0.75, lerp(yb, yw, 0.76)],
      [1.022, yw],
      [1.018, lerp(yw, ys, 0.45)],
      [0.985, lerp(yw, ys, 0.8)],
      [lerp(0.985, inset, 0.5), ys + 0.012],
      [inset - 0.04, ys + 0.008],
      [inset - 0.2, lerp(ys, yc, 0.55)],
      [0.4, lerp(ys, yc, 0.95)],
      [0.2, yc],
      [0, yc],
    ].map(([z, y]) => {
      let yy = y;
      if (hf < 1) yy = d.nose.y + (yy - d.nose.y) * hf;
      if (hr < 1) yy = d.tail.y + (yy - d.tail.y) * hr;
      return [z * w, yy];
    });
    return mirrored(half);
  };
  const xs = stations(d.front, d.rear, d.nose.widthFrom, d.tail.widthFrom, d.nose.widthPower, d.tail.widthPower);
  return { geometry: loft(xs, ringAt, RING), halfWidth };
}

function cabinSurface(d, inset = 0, base = d.cabin.base) {
  const k = d.cabin;
  const roof = makeCurve(k.roof, 0.08);
  const belt = makeCurve(k.belt, 0.08);
  const top = makeCurve(k.top, 0.08);
  const front = k.front - inset * 3;
  const rear = k.rear + inset * 6;
  const ringAt = (x) => {
    const s = cap(x, k.noseFrom, front, k.nosePower) * cap(x, k.tailFrom, rear, k.tailPower);
    const wb = (belt(x) - inset) * s;
    const wt = (top(x) - inset) * s;
    const yr = Math.max(base + 0.02, roof(x) - inset);
    const yBelt = lerp(base, yr, 0.5);
    return mirrored([
      [0, base],
      [wb * 0.6, base],
      [wb, base],
      [wb * 1.03, lerp(base, yBelt, 0.6)],
      [wb, yBelt],
      [lerp(wb, wt, 0.42), lerp(yBelt, yr, 0.5)],
      [lerp(wb, wt, 0.82), lerp(yBelt, yr, 0.9)],
      [wt * 0.86, yr + 0.004],
      [wt * 0.45, yr],
      [0, yr],
    ]);
  };
  return loft(stations(front, rear, k.noseFrom, k.tailFrom, k.nosePower, k.tailPower), ringAt, 96);
}

/** Outline that is drawn for one side and completed by reflection (last/first points on the centre line). */
const reflectV = (pts) => [...pts, ...[...pts].reverse().filter((p) => p[1] !== 0).map((p) => [p[0], -p[1], p[2]])];
const reflectU = (pts) => [...pts, ...[...pts].reverse().filter((p) => p[0] !== 0).map((p) => [-p[0], p[1], p[2]])];

/** Widest horizontal span of an outline at height v. */
function spanAt(pts, v) {
  const hits = [];
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    if (p[1] > v !== q[1] > v) hits.push(p[0] + ((v - p[1]) / (q[1] - p[1])) * (q[0] - p[0]));
  });
  return hits.length === 2 ? hits.sort((a, b) => a - b) : [0, 0];
}

function drawing(q) {
  if (q.width) {
    const line = q.halfLine ? [...q.pts, ...[...q.pts].reverse().slice(1).map((p) => [p[0], -p[1]])] : q.pts;
    return ribbonShape(line, q.width, { samples: q.halfLine || q.full ? 110 : 60 });
  }
  const pts = q.half ? (q.axis === 'top' ? reflectV(q.pts) : reflectU(q.pts)) : q.pts;
  return roundedShape(pts, 0.05);
}
const cutter = (q, from = q.from, to = q.to) =>
  prism(drawing(q), q.axis, from, to, { mirror: !(q.half || q.halfLine || q.full) });

/**
 * Builds one car.
 * Returns { id, body: { materialName: BufferGeometry } }. Wheels are separate: see layout.js and buildWheel.js.
 */
export function buildCar(id) {
  const d = DESIGNS[id];
  if (!d) throw new Error(`Unknown built-in car "${id}"`);
  const bins = {};
  const add = (name, g) => {
    if (name !== 'skip') (bins[name] ??= []).push(g);
  };
  const patch = (solid, geo, name) => {
    // Keeps only the outer skin of the overlap, so the part follows the bodywork exactly.
    splitByMaterial(intersect(solid, brush(geo, M.skip)), (m, g) => add(m === 'skip' ? 'skip' : name, g));
  };

  const { geometry: skin, halfWidth } = bodySurface(d);
  const solid = brush(skin, M.paint);
  let body = solid;

  // Lamps, light strips
  patch(solid, cutter(d.lamps), 'lens');
  patch(solid, cutter(d.drl), 'drl');
  const strip = d.tailStrip && prism(ribbonShape(d.tailStrip.line, d.tailStrip.width, { samples: 90 }), 'front', -3, -1.75);
  if (strip) patch(solid, strip, 'tail');

  // Wheel arches
  const arches = d.axles.flatMap((x, i) =>
    [1, -1].map((s) => {
      const g = new THREE.CylinderGeometry(d.arch[i], d.arch[i], 0.75, 72, 1);
      g.rotateX(Math.PI / 2);
      g.translate(x, d.wheel.radius[i] + 0.012, s * 0.905);
      return g;
    }),
  );
  body = subtract(body, brush(mergeSoup(arches), M.dark));

  // Rear fascia recess
  body = subtract(body, brush(prism(roundedShape(reflectU(d.rearFascia), 0.04), 'front', -3, d.rear + d.rearDepth), M.dark));

  // Shut lines first, then the openings that may cross them
  const lines = d.lines.map((l) => ({ ...l, width: 0.0055 }));
  for (const l of lines) body = subtract(body, brush(cutter(l), M.dark));
  body = subtract(body, brush(mergeSoup(d.cuts.map((q) => cutter(q))), M.dark));
  body = subtract(body, brush(cutter(d.lamps), M.gloss));
  if (d.drl.axis === 'front') body = subtract(body, brush(cutter(d.drl), M.gloss));
  if (strip) body = subtract(body, brush(strip, M.gloss));

  // Cockpit
  const inner = brush(cabinSurface(d, 0.028, 0.3), M.interior);
  body = subtract(body, inner);
  splitByMaterial(body, add);

  // Greenhouse: glass panels, roof panel, pillars
  const cabin = brush(cabinSurface(d), M.gloss);
  let shell = cabin;
  for (const w of d.windows) {
    const g = cutter(w);
    patch(cabin, g, 'glass');
    shell = subtract(shell, brush(g, M.gloss));
  }
  shell = subtract(shell, inner);
  if (d.roofPanel) {
    const g = prism(roundedShape(reflectV(d.roofPanel), 0.06), 'top', 0.98, 1.6);
    patch(cabin, g, 'roof');
    shell = subtract(shell, brush(g, M.dark));
  }
  if (d.louvres) {
    const l = d.louvres;
    const slots = [];
    for (let i = 0; i < l.count; i++) {
      const x = lerp(l.from, l.to, i / (l.count - 1));
      const h = lerp(l.half, l.half * 0.72, i / (l.count - 1));
      slots.push(prism(roundedShape([[x, -h], [x, h], [x - 0.07, h], [x - 0.07, -h]], 0.02), 'top', l.y, 1.5));
    }
    shell = subtract(shell, brush(mergeSoup(slots), M.dark));
  }
  splitByMaterial(shell, (name, g) => add(name === 'gloss' ? d.shellPaint ?? 'gloss' : name, g));

  addDetails(d, add, halfWidth);

  const out = {};
  for (const [name, list] of Object.entries(bins)) {
    out[name] = mergeSoup(list);
    out[name].computeBoundingSphere();
  }
  return { id, body: out };
}

/** Everything that is bolted on: splitter, skirts, diffuser, lamps internals, mirrors, wing, seats. */
function addDetails(d, add, halfWidth) {
  // Splitter follows the plan outline of the nose
  const s = d.splitter;
  const edge = [];
  for (let i = 0; i <= 40; i++) {
    const x = lerp(s.x, d.front - 0.0005, Math.sin((i / 40) * (Math.PI / 2)));
    edge.push([x - s.tip * ((x - s.x) / (d.front - s.x)) ** 2, halfWidth(x) * 0.985 + s.out]);
  }
  const plan = new THREE.Shape([
    ...edge.map((p) => new THREE.Vector2(p[0], p[1])),
    ...edge.reverse().map((p) => new THREE.Vector2(p[0], -p[1])),
  ]);
  add('carbon', prism(plan, 'top', s.y, s.y + s.t));

  // Side skirts
  const k = d.skirt;
  const outer = [];
  for (let i = 0; i <= 24; i++) {
    const x = lerp(k.from, k.to, i / 24);
    outer.push([x, halfWidth(x) - 0.03 + k.out * lerp(0.4, 1, i / 24)]);
  }
  add('carbon', prism(new THREE.Shape([
    ...outer.map((p) => new THREE.Vector2(...p)),
    new THREE.Vector2(k.to, 0.6),
    new THREE.Vector2(k.from, 0.6),
  ]), 'top', k.y, k.y + 0.018, { mirror: true }));

  // Floor and diffuser. `lift` raises them for cars with more ground clearance.
  const lift = d.lift ?? 0;
  add('dark', box(d.front - d.rear - 0.7, 0.03, 1.1, 0, 0.13 + lift, 0));
  if (d.diffuser !== false) {
    const rx = d.rear + 0.02;
    add('carbon', prism(roundedShape([[rx + 0.75, 0.12 + lift, 0], [rx, 0.25 + lift, 0.01], [rx, 0.27 + lift, 0.01], [rx + 0.75, 0.15 + lift, 0]], 0.005), 'side', -0.62, 0.62));
    for (const z of [-0.54, -0.33, -0.12, 0.12, 0.33, 0.54]) {
      add('carbon', prism(roundedShape([[rx + 0.6, 0.13 + lift, 0], [rx - 0.02, 0.115 + lift, 0.02], [rx - 0.04, 0.27 + lift, 0.02], [rx + 0.6, 0.16 + lift, 0]], 0.01), 'side', z - 0.006, z + 0.006));
    }
  }

  // Headlamp projectors
  for (const [x, y, z] of d.projectors) {
    for (const m of [1, -1]) {
      const ring = new THREE.TorusGeometry(0.026, 0.005, 10, 28);
      ring.rotateY(Math.PI / 2);
      ring.translate(x, y, z * m);
      add('metal', ring);
      const led = new THREE.CircleGeometry(0.021, 24);
      led.rotateY(Math.PI / 2);
      led.translate(x - 0.004, y, z * m);
      add('drl', led);
    }
  }
  if (d.tailLamp) add('tail', tube(d.tailLamp.line.map(([z, y]) => [d.tailLamp.x + 0.06 * Math.max(0, Math.abs(z) - 0.5), y, z]), d.tailLamp.r, 120, 8));

  if (d.exhausts) {
    const e = d.exhausts;
    for (const z of e.z.flatMap((v) => [v, -v])) {
      const pts = [[e.r - 0.006, 0.16], [e.r - 0.006, 0], [e.r, -0.006], [e.r + 0.006, 0], [e.r + 0.006, 0.16]].map((p) => new THREE.Vector2(...p));
      const pipe = new THREE.LatheGeometry(pts, 40);
      pipe.rotateZ(-Math.PI / 2);
      pipe.translate(e.x, e.y, z);
      add('metal', pipe);
      const hole = new THREE.CircleGeometry(e.r - 0.005, 32);
      hole.rotateY(-Math.PI / 2);
      hole.translate(e.x + 0.1, e.y, z);
      add('dark', hole);
    }
  }

  // Slats inside the rear opening, trimmed to its outline
  const slatX = d.rear + d.rearDepth - 0.012;
  const ys = d.rearFascia.map((p) => p[1]);
  for (let y = Math.min(...ys) + 0.05; y < Math.max(...ys) - 0.05; y += 0.03) {
    const [z0, z1] = spanAt(reflectU(d.rearFascia), y);
    if (z1 - z0 > 0.2) add('mesh', box(0.02, 0.006, z1 - z0 - 0.16, slatX, y, (z0 + z1) / 2));
  }

  // Grille texture behind large front openings
  for (const q of d.cuts.filter((c) => c.mesh)) {
    const back = prism(drawing(q), 'front', q.from + 0.05, q.from + 0.06);
    add('mesh', back);
    for (let y = 0.27; y < 0.58; y += 0.036) add('metal', box(0.03, 0.005, 0.92, q.from + 0.075, y, 0));
  }

  // Mirrors
  const mr = d.mirror;
  for (const m of [1, -1]) {
    const cup = new THREE.SphereGeometry(1, 28, 18);
    cup.scale(0.055, 0.05, 0.11);
    cup.translate(mr.x, mr.y, (mr.z + 0.1) * m);
    add('paint', cup);
    const glass = new THREE.CircleGeometry(1, 28);
    glass.scale(0.092, 0.041, 1);
    glass.rotateY(-Math.PI / 2);
    glass.translate(mr.x - 0.031, mr.y, (mr.z + 0.1) * m);
    add('metal', glass);
    add('gloss', tube([[mr.x + 0.02, mr.y - 0.13, (mr.z - 0.13) * m], [mr.x + 0.015, mr.y - 0.05, (mr.z - 0.03) * m], [mr.x, mr.y - 0.02, (mr.z + 0.06) * m]], 0.011, 16, 8));
  }

  // Rear aero
  const w = d.spoiler;
  const foil = (chord, camber) => {
    const up = [];
    const lo = [];
    for (let i = 0; i <= 22; i++) {
      const t = i / 22;
      const th = 0.09 * chord * (2.97 * Math.sqrt(t) - 1.26 * t - 3.52 * t * t + 2.84 * t ** 3 - 1.03 * t ** 4) * 1.4;
      const cl = camber * chord * t * t;
      up.push(new THREE.Vector2(-t * chord, cl + th));
      lo.push(new THREE.Vector2(-t * chord, cl - th));
    }
    return new THREE.Shape([...up, ...lo.reverse()]);
  };
  if (w.type === 'wing') {
    const g = prism(foil(w.chord, 0.22), 'side', -w.half, w.half);
    g.translate(w.x + w.chord / 2, w.y, 0);
    add('carbon', g);
    const flap = prism(foil(0.1, 0.3), 'side', -w.half, w.half);
    flap.translate(w.x - w.chord / 2 + 0.03, w.y + 0.085, 0);
    add('carbon', flap);
    for (const m of [1, -1]) {
      add('carbon', prism(roundedShape([[w.x + 0.2, w.y - 0.03], [w.x - 0.24, w.y - 0.06], [w.x - 0.26, w.y + 0.13], [w.x + 0.06, w.y + 0.09]], 0.03), 'side', m * w.half - 0.005, m * w.half + 0.005));
      add('carbon', prism(roundedShape([[w.x + 0.34, 0.84], [w.x + 0.2, 0.84], [w.x - 0.08, w.y + 0.005], [w.x + 0.06, w.y + 0.012]], 0.03), 'side', m * 0.4 - 0.007, m * 0.4 + 0.007));
    }
  } else {
    // Ducktail: a thin blade that follows the tail in plan view
    const pts = [];
    for (let i = 0; i <= 30; i++) {
      const z = lerp(-w.half, w.half, i / 30);
      pts.push([w.x + 0.13 * Math.abs(z / w.half) ** 3, z]);
    }
    const shape = new THREE.Shape([
      ...pts.map((p) => new THREE.Vector2(...p)),
      ...[...pts].reverse().map((p) => new THREE.Vector2(p[0] + w.chord * (1 - 0.6 * Math.abs(p[1] / w.half) ** 4), p[1])),
    ]);
    const g = prism(shape, 'top', 0, 0.012);
    g.translate(-w.x, 0, 0);
    g.rotateZ(-0.2);
    g.translate(w.x, w.y, 0);
    add('carbon', g);
  }
  if (d.fin) {
    const f = d.fin;
    add('carbon', prism(roundedShape([[f.from, 0.95, 0], [f.to, 0.83, 0], [f.to - 0.02, 0.9 + f.height, 0.05], [f.from - 0.35, 0.93 + f.height, 0.2]], 0.02), 'side', -0.006, 0.006));
  }

  // Seats, dash and wheel, visible through the glass
  for (const [x, z] of d.seats) {
    const roofY = d.cabin.roof.reduce((m, p) => Math.max(m, p[1]), 0);
    for (const m of [1, -1]) {
      const back = new THREE.CapsuleGeometry(0.17, 0.34, 6, 18);
      back.scale(0.5, 1, 1.05);
      back.rotateZ(0.32);
      back.translate(x - 0.12, roofY - 0.5, z * m);
      add('seat', back);
      const head = new THREE.CapsuleGeometry(0.085, 0.06, 6, 16);
      head.scale(0.6, 1, 1.3);
      head.rotateZ(0.3);
      head.translate(x - 0.24, roofY - 0.21, z * m);
      add('seat', head);
      add('seat', box(0.46, 0.14, 0.4, x + 0.15, d.seatY ?? 0.42, z * m));
    }
    const wheel = new THREE.TorusGeometry(0.155, 0.014, 10, 36);
    wheel.rotateY(Math.PI / 2);
    wheel.rotateZ(-0.35);
    wheel.translate(x + 0.52, roofY - 0.4, z);
    add('seat', wheel);
    add('interior', box(0.34, 0.12, 1.15, x + 0.82, roofY - 0.45, 0, [0, 0, -0.2]));
  }
}
