/**
 * Offline copy of the FastAPI configuration service (pricing + simulation).
 * Used only when the API can't be reached. Keep in step with
 * config-service/app/simulation.py; tests/test_parity.py compares the two.
 */
const G = 9.81;
const AIR = 1.2;
const ROLLING = 0.012;
const DT = 0.01;
const TAU = Math.PI * 2;

function interpolate(curve, x) {
  if (x <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    const [x0, y0] = curve[i - 1];
    const [x1, y1] = curve[i];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return curve[curve.length - 1][1];
}
const round = (v, d) => (v == null ? null : Number(v.toFixed(d)));

export function simulate(p, wheel) {
  const mass = p.massKg + wheel.massDeltaKg;
  const inertiaMass = p.massKg * 1.04 + wheel.massDeltaKg * 1.6;
  const cda = (p.dragCoefficient + wheel.dragDelta) * p.frontalArea;
  const share = { rear: p.rearWeight, front: 1 - p.rearWeight, all: 1 }[p.driven];
  const transfer = ({ rear: 1, front: -1, all: 0 }[p.driven] * p.cgHeight) / p.wheelbase;
  const revLimit = (((p.redline * TAU) / 60) / (p.gears.at(-1) * p.finalDrive)) * p.tyreRadius;
  const rpmAt = (v, gear) => ((v / p.tyreRadius) * p.gears[gear] * p.finalDrive * 60) / TAU;

  let v = 0;
  let x = 0;
  let top = 0;
  let gear = 0;
  let shiftLeft = 0;
  let t100 = null;
  let t200 = null;
  let quarterT = null;
  let quarterV = null;
  const curve = [[0, 0]];
  for (let step = 1; step <= 6000; step++) {
    let rpm = rpmAt(v, gear);
    if (rpm >= p.redline && gear < p.gears.length - 1) {
      gear++;
      shiftLeft = p.shiftTime;
      rpm = rpmAt(v, gear);
    }
    const q = 0.5 * AIR * v * v;
    const downforce = -q * p.liftArea;
    let engine = 0;
    if (shiftLeft > 0) shiftLeft -= DT;
    else engine = (interpolate(p.torqueCurve, Math.max(rpm, gear === 0 ? p.launchRpm : 0)) * p.gears[gear] * p.finalDrive * p.efficiency) / p.tyreRadius;
    const limit = (p.grip * share * (mass * G + downforce)) / (1 - p.grip * transfer);
    const resist = q * cda + ROLLING * (mass * G + downforce);
    v = Math.min(Math.max(0, v + ((Math.min(engine, limit) - resist) / inertiaMass) * DT), revLimit);
    x += v * DT;
    const t = step * DT;
    const kph = v * 3.6;
    top = Math.max(top, kph);
    if (t100 === null && kph >= 100) t100 = t;
    if (t200 === null && kph >= 200) t200 = t;
    if (quarterT === null && x >= 402.336) [quarterT, quarterV] = [t, kph];
    if (step % 25 === 0 && curve.length < 81) curve.push([round(t, 2), round(kph, 1)]);
  }

  let bv = 100 / 3.6;
  let bx = 0;
  while (bv > 0) {
    const q = 0.5 * AIR * bv * bv;
    bv -= ((p.brakeGrip * (mass * G - q * p.liftArea) + q * cda) / inertiaMass) * DT;
    bx += Math.max(bv, 0) * DT;
  }
  const power = Math.max(...p.torqueCurve.map(([rpm, nm]) => (nm * rpm * TAU) / 60 / 1000));
  return {
    zeroToHundred: round(t100, 2),
    zeroToTwoHundred: round(t200, 2),
    quarterMileTime: round(quarterT, 2),
    quarterMileSpeed: round(quarterV, 0),
    topSpeed: Math.round(top),
    brakingDistance: round(bx, 1),
    powerKw: Math.round(power),
    powerToWeight: Math.round((power / mass) * 1000),
    curve,
  };
}

const simCache = new Map();
export function estimate(car, options, sel) {
  const find = (list, id) => list.find((o) => o.id === id) ?? list[0];
  const chosen = [
    [find(options.paints, sel.paint), 'paint'],
    [find(options.finishes, sel.finish), 'finish'],
    [find(options.wheels, sel.wheels), 'wheels'],
    [find(options.rims, sel.rim), 'rims'],
    [find(options.calipers, sel.caliper), 'calipers'],
  ];
  const lines = [
    { label: car.name, amount: car.basePrice },
    ...chosen.filter(([o]) => o.price > 0).map(([o, suffix]) => ({ label: `${o.name} ${suffix}`, amount: o.price })),
  ];
  const wheel = chosen[2][0];
  const key = `${car.id}|${wheel.id}`;
  if (!simCache.has(key)) simCache.set(key, simulate(car.physics, wheel));
  return { buildCode: null, price: { lines, total: lines.reduce((s, l) => s + l.amount, 0) }, performance: simCache.get(key) };
}
