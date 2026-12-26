import * as THREE from 'three';
import { mergeSoup, roundedShape } from './solids.js';

/** Wheel styles offered in the configurator. Ids match shared/cars.json. */
export const WHEEL_STYLES = ['vektor', 'turbine', 'lattice', 'monolith'];

const lathe = (pts, seg = 72) => {
  const g = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), seg);
  g.rotateX(Math.PI / 2); // axis along z, +z faces outwards
  if (true) g.computeVertexNormals();
  return g;
};

function spoke(shapePts, depth, zOuter, dish, rIn, rOut, rounding = 0.008) {
  const g = new THREE.ExtrudeGeometry(roundedShape(shapePts, rounding), {
    depth, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.004, bevelSegments: 2, curveSegments: 5, steps: 1,
  });
  // Dish: push the hub side inwards so the spokes read as concave.
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getY(i));
    const t = Math.min(1, Math.max(0, (r - rIn) / (rOut - rIn)));
    p.setZ(i, p.getZ(i) + zOuter - depth - dish * (1 - t) ** 1.6);
  }
  g.computeVertexNormals();
  return g;
}
const around = (geo, count, offset = 0) =>
  Array.from({ length: count }, (_, i) => geo.clone().applyMatrix4(new THREE.Matrix4().makeRotationZ(offset + (i / count) * Math.PI * 2)));

/**
 * Builds wheel parts, outer face towards +z, centred on the hub.
 * Rotating: tyre, rim, disc. Fixed to the upright: caliper.
 */
export function buildWheel(style, radius, width) {
  const w = width / 2;
  const rr = radius * 0.79; // rim edge radius
  const tyre = lathe([
    [rr - 0.012, -w * 0.86], [rr + 0.012, -w * 0.97], [radius * 0.92, -w], [radius * 0.975, -w * 0.94], [radius, -w * 0.78],
    [radius, -w * 0.4], [radius - 0.007, -w * 0.385], [radius - 0.007, -w * 0.34], [radius, -w * 0.325],
    [radius, -0.02], [radius - 0.007, -0.016], [radius - 0.007, 0.016], [radius, 0.02],
    [radius, w * 0.325], [radius - 0.007, w * 0.34], [radius - 0.007, w * 0.385], [radius, w * 0.4],
    [radius, w * 0.78], [radius * 0.975, w * 0.94], [radius * 0.92, w], [rr + 0.012, w * 0.97], [rr - 0.012, w * 0.86],
  ], 96);
  const face = w * 0.9;
  const rim = [
    lathe([[rr - 0.022, face - 0.03], [rr - 0.02, face - 0.008], [rr - 0.01, face], [rr + 0.004, face], [rr + 0.006, face - 0.012]], 96),
    lathe([[rr - 0.012, -w * 0.86], [rr - 0.03, -w * 0.6], [rr - 0.034, 0], [rr - 0.022, face - 0.03]], 72),
  ];
  const accent = [];
  const R = rr - 0.014;
  const hub = 0.062;
  const dish = Math.min(0.075, w * 0.45);

  if (style === 'turbine') {
    const blade = spoke([[-0.012, hub * 0.7], [0.02, hub * 0.7], [0.075, R * 0.66], [0.072, R + 0.004], [0.03, R + 0.004], [0.034, R * 0.66]], 0.018, face - 0.004, dish, hub, R);
    rim.push(...around(blade, 14));
  } else if (style === 'lattice') {
    const a = spoke([[-0.011, hub * 0.6], [0.011, hub * 0.6], [0.013, R * 0.52], [-0.013, R * 0.52]], 0.024, face - 0.004, dish, hub, R);
    const b = spoke([[-0.012, R * 0.48], [0.008, R * 0.48], [0.07, R + 0.003], [0.05, R + 0.003]], 0.02, face - 0.004, dish, hub, R, 0.003);
    const c = spoke([[-0.008, R * 0.48], [0.012, R * 0.48], [-0.05, R + 0.003], [-0.07, R + 0.003]], 0.02, face - 0.004, dish, hub, R, 0.003);
    rim.push(...around(a, 10), ...around(b, 10), ...around(c, 10));
  } else if (style === 'monolith') {
    const s = spoke([[-0.045, hub * 0.6], [0.045, hub * 0.6], [0.098, R * 0.74], [0.088, R + 0.003], [-0.088, R + 0.003], [-0.098, R * 0.74]], 0.022, face - 0.002, dish * 0.55, hub, R, 0.02);
    rim.push(...around(s, 5));
    const slot = spoke([[-0.006, R * 0.42], [0.006, R * 0.42], [0.012, R * 0.86], [-0.012, R * 0.86]], 0.003, face + 0.0045, dish * 0.55, hub, R, 0.004);
    accent.push(...around(slot, 5));
  } else {
    const l = spoke([[0.008, hub * 0.6], [0.03, hub * 0.6], [0.05, R * 0.6], [0.088, R + 0.003], [0.056, R + 0.003], [0.024, R * 0.6]], 0.026, face - 0.004, dish, hub, R, 0.006);
    const r = spoke([[-0.03, hub * 0.6], [-0.008, hub * 0.6], [-0.024, R * 0.6], [-0.056, R + 0.003], [-0.088, R + 0.003], [-0.05, R * 0.6]], 0.026, face - 0.004, dish, hub, R, 0.006);
    rim.push(...around(l, 5), ...around(r, 5));
  }

  const hubFace = face - dish * (style === 'monolith' ? 0.55 : 1);
  rim.push(lathe([[0, hubFace - 0.006], [hub * 0.62, hubFace - 0.006], [hub * 0.7, hubFace + 0.002], [hub, hubFace], [hub * 1.12, hubFace - 0.012], [hub * 1.12, hubFace - 0.05]], 48));
  const nut = lathe([[0, hubFace + 0.012], [0.02, hubFace + 0.012], [0.026, hubFace + 0.006], [0.028, hubFace - 0.01]], 6);
  accent.push(nut);

  // Ventilated, drilled-look carbon disc
  const dr = rr * 0.8;
  const zd = Math.min(hubFace - 0.05, 0.02);
  const disc = [lathe([[dr * 0.5, zd], [dr - 0.002, zd], [dr, zd - 0.002], [dr, zd - 0.03], [dr * 0.5, zd - 0.032]], 72)];
  const bell = lathe([[0, zd + 0.012], [dr * 0.46, zd + 0.012], [dr * 0.52, zd]], 48);
  const holes = [];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const rad = dr * (0.62 + 0.115 * (i % 4));
    const h = new THREE.CircleGeometry(0.0042, 8);
    h.translate(Math.cos(a) * rad, Math.sin(a) * rad, zd + 0.0006);
    holes.push(h);
  }

  // Caliper wraps the disc edge
  const arc = new THREE.Shape();
  const a0 = -0.52;
  const a1 = 0.52;
  arc.absarc(0, 0, dr + 0.016, a0, a1, false);
  arc.absarc(0, 0, dr * 0.68, a1 * 0.86, a0 * 0.86, true);
  const cal = new THREE.ExtrudeGeometry(arc, { depth: 0.062, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 20 });
  cal.translate(0, 0, zd - 0.042);

  return {
    tyre: mergeSoup([tyre]),
    rim: mergeSoup(rim),
    accent: mergeSoup(accent),
    disc: mergeSoup(disc),
    bell: mergeSoup([bell]),
    holes: mergeSoup(holes),
    caliper: mergeSoup([cal]),
  };
}
