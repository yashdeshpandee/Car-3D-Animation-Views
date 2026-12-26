/**
 * Stand-in for the payment API in the one-file preview, which has no server.
 * The normal build never uses this: there, payments only go through Express
 * and the receipt is made by FastAPI.
 */
import { estimate } from './estimate.js';
import { money } from './format.js';

const list = [];

export function previewPay(catalogue, body) {
  if (body.simulateDecline) return { declined: 'The demo payment was declined, as you asked. Nothing was charged.' };
  const o = catalogue.options;
  const car = catalogue.cars.find((c) => c.id === body.carId);
  const { price } = estimate(car, o, body.selection);
  const method = catalogue.payment.methods.find((m) => m.id === body.method);
  const name = (items, id) => items.find((i) => i.id === id).name;
  const id = crypto.getRandomValues(new Uint32Array(1))[0].toString(16).toUpperCase().padStart(8, '0');
  const s = body.selection;
  const payment = {
    id, demo: true, createdAt: new Date().toISOString(),
    receiptNumber: `C3D-${new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()).replaceAll('-', '')}-${id}`,
    carId: car.id, carName: car.name, plan: body.plan,
    method: { label: method.name, value: method.demoAccount },
    customer: body.customer,
    options: [['Paint', name(o.paints, s.paint)], ['Finish', name(o.finishes, s.finish)], ['Wheels', name(o.wheels, s.wheels)], ['Rims', name(o.rims, s.rim)], ['Calipers', name(o.calipers, s.caliper)]].map(([label, value]) => ({ label, value })),
    priceLines: price.lines, total: price.total, paid: body.expectedAmount,
  };
  list.unshift(payment);
  return { payment };
}
export const previewPayments = () => [...list];

/** Draws the receipt on a canvas and wraps the picture in a one-page PDF. */
export async function previewReceipt(p) {
  const c = document.createElement('canvas');
  c.width = 1240;
  c.height = 1754;
  const g = c.getContext('2d');
  const text = (t, x, y, size, color = '#12151a', weight = 400, align = 'left') => {
    g.font = `${weight} ${size}px "Archivo Variable", Arial, sans-serif`;
    g.fillStyle = color;
    g.textAlign = align;
    g.fillText(t, x, y, 700);
  };
  const L = 106;
  const R = 1134;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, 220);
  text('Car 3D Animation Views', L, 126, 36, '#fff', 600);
  text('Payment receipt', R, 126, 36, '#c5cad2', 400, 'right');
  g.fillStyle = '#fff3d6';
  g.fillRect(L, 270, R - L, 72);
  text('Demo receipt. No money was taken, and no car has been sold or reserved.', L + 20, 316, 26, '#704800', 600);
  text('Amount paid', L, 400, 26, '#626a75');
  text(money(p.paid), L, 470, 64, '#12151a', 600);
  const date = `${new Date(p.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'long', timeStyle: 'short' })} IST`;
  [p.receiptNumber, date, p.method.label, p.method.value].forEach((t, i) => text(t, R, 392 + i * 36, 24, '#12151a', 400, 'right'));
  let y = 580;
  const section = (title, rows) => {
    text(title, L, y, 30, '#12151a', 600);
    y += 18;
    for (const [a, b] of rows) {
      g.fillStyle = '#d6dae0';
      g.fillRect(L, y, R - L, 1);
      y += 34;
      text(a, L, y, 25, '#626a75');
      text(b, R, y, 25, '#12151a', 400, 'right');
      y += 14;
    }
    y += 50;
  };
  section('Customer', [['Name', p.customer.name], ['Email', p.customer.email], ['Phone', p.customer.phone]]);
  section(p.carName, p.options.map((o) => [o.label, o.value]));
  section('Price', [...p.priceLines.map((l) => [l.label, money(l.amount)]), ['Total price', money(p.total)], [p.plan === 'booking' ? 'Booking amount paid' : 'Paid in full', money(p.paid)], ['Balance', money(p.total - p.paid)]]);
  text('This is not a tax invoice. The cars are fictional and prices are illustrative.', L, 1690, 22, '#626a75');

  const jpeg = new Uint8Array(await (await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92))).arrayBuffer());
  const enc = new TextEncoder();
  const parts = [];
  const offsets = [];
  let size = 0;
  const add = (v) => {
    const b = typeof v === 'string' ? enc.encode(v) : v;
    parts.push(b);
    size += b.length;
  };
  const object = (n, ...body) => {
    offsets[n] = size;
    add(`${n} 0 obj\n`);
    body.forEach(add);
    add('\nendobj\n');
  };
  const draw = 'q 595 0 0 842 0 0 cm /I Do Q';
  add('%PDF-1.4\n');
  object(1, '<</Type/Catalog/Pages 2 0 R>>');
  object(2, '<</Type/Pages/Kids[3 0 R]/Count 1>>');
  object(3, '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</XObject<</I 4 0 R>>>>/Contents 5 0 R>>');
  object(4, `<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpeg.length}>>stream\n`, jpeg, '\nendstream');
  object(5, `<</Length ${draw.length}>>stream\n${draw}\nendstream`);
  const xref = size;
  add(`xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}
