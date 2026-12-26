import crypto from 'node:crypto';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { ApiError } from '../lib/errors.js';

export const slug = z.string().regex(/^[a-z0-9-]{1,40}$/);
export const Build = z.object({
  carId: slug,
  selection: z.object({ paint: slug, finish: slug, wheels: slug, rim: slug, caliper: slug }),
});
const NamedBuild = Build.extend({ name: z.string().trim().min(1, 'Give the build a name').max(40, 'Use 40 characters or fewer') });
const VisitorId = z.uuid();

export const parse = (schema, value) => {
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  throw new ApiError(400, 'invalid_request', r.error.issues[0].message, r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
};

/**
 * Builds belong to an anonymous visitor id that the browser generates and
 * sends as X-Visitor-Id. It is never returned, so opening a shared build does
 * not let anyone delete it.
 */
export const visitor = (req) => {
  const r = VisitorId.safeParse(req.get('X-Visitor-Id'));
  if (!r.success) throw new ApiError(400, 'visitor_id_required', 'Send a UUID in the X-Visitor-Id header');
  return r.data;
};
const publicView = ({ owner, ...build }) => build;

export function configurationsRouter({ catalogue, configService, store, maxBuilds }) {
  const router = Router();
  const saveLimit = rateLimit({
    windowMs: 60_000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: { code: 'rate_limited', message: 'Too many saves. Wait a minute and try again.' } },
  });
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  const carFor = (id) => {
    const car = catalogue.find(id);
    if (!car) throw new ApiError(404, 'car_not_found', `There is no car with the id "${id}"`);
    return car;
  };

  // Price and simulate without saving
  router.post('/preview', async (req, res) => {
    const { carId, selection } = parse(Build, req.body);
    res.json(await configService.process(carFor(carId), selection));
  });

  if (!store) return router; // the browser keeps saved builds itself

  router.get('/', (req, res) => res.json({ configurations: store.list(visitor(req)).map(publicView) }));

  router.post('/', saveLimit, async (req, res) => {
    const owner = visitor(req);
    const { carId, selection, name } = parse(NamedBuild, req.body);
    if (store.count(owner) >= maxBuilds) {
      throw new ApiError(409, 'limit_reached', `You can keep ${maxBuilds} builds. Delete one to save another.`);
    }
    const { buildCode, price, performance } = await configService.process(carFor(carId), selection);
    const { curve, ...figures } = performance;
    const build = {
      id: crypto.randomUUID(), owner, name, carId, selection, buildCode,
      total: price.total, currency: catalogue.raw.currency, performance: figures, createdAt: new Date().toISOString(),
    };
    await store.add(build);
    res.status(201).location(`/api/configurations/${build.id}`).json(publicView(build));
  });

  router.get('/:id', (req, res) => {
    const build = store.get(req.params.id);
    if (!build) throw new ApiError(404, 'build_not_found', 'This build no longer exists');
    res.json(publicView(build));
  });

  router.delete('/:id', async (req, res) => {
    const owner = visitor(req);
    const build = store.get(req.params.id);
    if (!build || build.owner !== owner) throw new ApiError(404, 'build_not_found', 'This build no longer exists');
    await store.remove(build.id);
    res.status(204).end();
  });
  return router;
}
