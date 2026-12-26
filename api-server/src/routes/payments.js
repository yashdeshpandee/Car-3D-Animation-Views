import crypto from 'node:crypto';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { ApiError } from '../lib/errors.js';
import { Build, parse, slug, visitor } from './configurations.js';

const Customer = z.object({
  name: z.string().trim().min(2, 'Enter your full name').max(80, 'Use 80 characters or fewer for the name'),
  email: z.string().trim().max(120).pipe(z.email('Enter a valid email address')),
  phone: z
    .string()
    .transform((v) => v.replace(/[\s()-]/g, '').replace(/^(\+?91|0)(?=\d{10}$)/, ''))
    .pipe(z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit Indian mobile number'))
    .transform((v) => `+91 ${v.slice(0, 5)} ${v.slice(5)}`),
});
const Payment = Build.extend({
  plan: z.enum(['booking', 'full']),
  method: slug,
  customer: Customer,
  expectedAmount: z.number().positive(),
  simulateDecline: z.boolean().optional(),
});
const Attempt = z.uuid();
const OPTION_LISTS = { paint: ['Paint', 'paints'], finish: ['Finish', 'finishes'], wheels: ['Wheels', 'wheels'], rim: ['Rims', 'rims'], caliper: ['Calipers', 'calipers'] };

const publicView = ({ owner, attempt, ...payment }) => payment;
const day = (date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(date).replaceAll('-', '');

/** `payments` is null when the browser keeps the records (config.storage === 'browser'). */
export function paymentsRouter({ catalogue, configService, payments, provider }) {
  const router = Router();
  const running = new Map(); // attempt -> promise, so a double click pays once
  const limit = rateLimit({
    windowMs: 60_000, limit: 15, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: { code: 'rate_limited', message: 'Too many payment attempts. Wait a minute and try again.' } },
  });
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  const drawReceipt = (p) =>
    configService.receipt({
      receiptNumber: p.receiptNumber, paidAt: p.createdAt, demo: p.demo, customer: p.customer, carName: p.carName,
      buildCode: p.buildCode, plan: p.plan, method: p.method, options: p.options, priceLines: p.priceLines, total: p.total, paid: p.paid,
    });

  async function pay(owner, attempt, body) {
    const car = catalogue.find(body.carId);
    if (!car) throw new ApiError(404, 'car_not_found', `There is no car with the id "${body.carId}"`);
    const settings = catalogue.raw.payment;
    const method = settings.methods.find((m) => m.id === body.method);
    if (!method) throw new ApiError(400, 'invalid_method', 'Choose one of the payment options');

    // The amount always comes from the server's own price, never from the browser.
    const { buildCode, price } = await configService.process(car, body.selection);
    const amount = body.plan === 'full' ? price.total : Math.min(settings.bookingAmount, price.total);
    if (amount !== body.expectedAmount) {
      throw new ApiError(409, 'price_changed', 'The price has changed. Reload the page to see the new amount. Nothing was charged.');
    }
    const result = await provider.charge({ attempt, amount, currency: catalogue.raw.currency, method: method.id, simulateDecline: body.simulateDecline });
    if (!result.approved) throw new ApiError(402, 'payment_declined', result.reason);

    const now = new Date();
    const id = crypto.randomUUID();
    const payment = {
      id, owner, attempt, demo: provider.demo,
      receiptNumber: `C3D-${day(now)}-${id.slice(0, 8).toUpperCase()}`,
      createdAt: now.toISOString(),
      carId: car.id, carName: car.name, buildCode, plan: body.plan,
      method: { label: method.name, value: method.demoAccount },
      customer: body.customer,
      // Stored as text, so a later price or name change never alters an old receipt
      options: Object.entries(OPTION_LISTS).map(([key, [label, list]]) => ({ label, value: catalogue.options[list].find((o) => o.id === body.selection[key]).name })),
      priceLines: price.lines, total: price.total, paid: amount, currency: catalogue.raw.currency,
    };
    if (payments) await payments.add(payment);
    // Nothing is kept here, so the receipt travels with the answer
    else payment.receiptPdf = (await drawReceipt(payment)).toString('base64');
    return payment;
  }

  router.post('/', limit, async (req, res) => {
    const owner = visitor(req);
    const key = Attempt.safeParse(req.get('Idempotency-Key'));
    if (!key.success) throw new ApiError(400, 'idempotency_key_required', 'Send a UUID in the Idempotency-Key header');
    const body = parse(Payment, req.body);

    const attempt = `${owner}:${key.data}`;
    const earlier = payments?.list(owner).find((p) => p.attempt === key.data);
    if (earlier) return res.json(publicView(earlier));
    if (!running.has(attempt)) {
      const job = pay(owner, key.data, body);
      running.set(attempt, job);
      const done = () => running.delete(attempt);
      job.then(done, done);
    }
    return res.status(201).json(publicView(await running.get(attempt)));
  });

  if (!payments) return router;

  router.get('/', (req, res) => res.json({ payments: payments.list(visitor(req)).map(publicView) }));

  router.get('/:id/receipt.pdf', async (req, res) => {
    const owner = visitor(req);
    const p = payments.get(req.params.id);
    if (!p || p.owner !== owner) throw new ApiError(404, 'payment_not_found', 'This payment can’t be found');
    const pdf = await drawReceipt(p);
    res.type('application/pdf').attachment(`Receipt-${p.receiptNumber}.pdf`).send(pdf);
  });
  return router;
}
