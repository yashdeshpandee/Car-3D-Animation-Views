/** Small numeric helpers used by the procedural car generator. */

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * Turns a few [x, y] control points into a very smooth lookup function.
 * Points are joined with a monotone (non-overshooting) cubic and then blurred,
 * so paint reflections flow over the surface without visible kinks.
 */
export function makeCurve(points, blur = 0.07, step = 0.01) {
  const p = [...points].sort((a, b) => a[0] - b[0]);
  const n = p.length;
  const d = [];
  const m = new Array(n);
  for (let i = 0; i < n - 1; i++) d[i] = (p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  }
  const raw = (x) => {
    if (x <= p[0][0]) return p[0][1] + m[0] * (x - p[0][0]);
    if (x >= p[n - 1][0]) return p[n - 1][1] + m[n - 1] * (x - p[n - 1][0]);
    let i = 0;
    while (x > p[i + 1][0]) i++;
    const h = p[i + 1][0] - p[i][0];
    const t = (x - p[i][0]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      p[i][1] * (2 * t3 - 3 * t2 + 1) +
      m[i] * h * (t3 - 2 * t2 + t) +
      p[i + 1][1] * (-2 * t3 + 3 * t2) +
      m[i + 1] * h * (t3 - t2)
    );
  };
  const x0 = p[0][0];
  const x1 = p[n - 1][0];
  const count = Math.ceil((x1 - x0) / step) + 1;
  const r = Math.ceil((blur * 3) / step);
  const kernel = [];
  let sum = 0;
  for (let k = -r; k <= r; k++) {
    const w = blur > 0 ? Math.exp(-((k * step) ** 2) / (2 * blur * blur)) : k === 0 ? 1 : 0;
    kernel.push(w);
    sum += w;
  }
  const table = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    let acc = 0;
    for (let k = -r; k <= r; k++) acc += kernel[k + r] * raw(x0 + (i + k) * step);
    table[i] = acc / sum;
  }
  return (x) => {
    const f = clamp((x - x0) / step, 0, count - 1.001);
    const i = Math.floor(f);
    return lerp(table[i], table[i + 1], f - i);
  };
}

/** Uniform cubic B-spline through a closed ring of [z, y] control points. */
export function sampleClosedBSpline(ctrl, samples) {
  const n = ctrl.length;
  const out = [];
  for (let s = 0; s < samples; s++) {
    const f = (s / samples) * n;
    const i = Math.floor(f);
    const t = f - i;
    const b0 = (1 - t) ** 3 / 6;
    const b1 = (3 * t ** 3 - 6 * t ** 2 + 4) / 6;
    const b2 = (-3 * t ** 3 + 3 * t ** 2 + 3 * t + 1) / 6;
    const b3 = t ** 3 / 6;
    const a = ctrl[(i + n - 1) % n];
    const b = ctrl[i % n];
    const c = ctrl[(i + 1) % n];
    const d = ctrl[(i + 2) % n];
    out.push([
      a[0] * b0 + b[0] * b1 + c[0] * b2 + d[0] * b3,
      a[1] * b0 + b[1] * b1 + c[1] * b2 + d[1] * b3,
    ]);
  }
  return out;
}
