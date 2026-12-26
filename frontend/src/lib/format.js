const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
/** 42500000 -> ₹4,25,00,000 */
export const money = (v) => inr.format(v);
/** 42500000 -> ₹4.25 crore */
export function shortMoney(v) {
  const [size, unit] = v >= 1e7 ? [1e7, 'crore'] : [1e5, 'lakh'];
  return `₹${(v / size).toLocaleString('en-IN', { maximumFractionDigits: 2 })} ${unit}`;
}
export const num = (v, digits = 0) => (v == null ? 'n/a' : v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }));

/** Speed in km/h at time t from a [seconds, km/h] curve. */
export function speedAt(curve, t) {
  if (t <= 0) return 0;
  for (let i = 1; i < curve.length; i++) {
    if (t <= curve[i][0]) {
      const [t0, v0] = curve[i - 1];
      const [t1, v1] = curve[i];
      return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
    }
  }
  return curve.at(-1)[1];
}
