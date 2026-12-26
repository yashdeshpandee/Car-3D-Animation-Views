import { Router } from 'express';
import { ApiError } from '../lib/errors.js';

export function carsRouter(catalogue, storage) {
  const router = Router();
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'public, max-age=60');
    next();
  });
  router.get('/', (_req, res) => res.json({ ...catalogue.raw, storage }));
  router.get('/:id', (req, res) => {
    const car = catalogue.find(req.params.id);
    if (!car) throw new ApiError(404, 'car_not_found', `There is no car with the id "${req.params.id}"`);
    res.json({ car, options: catalogue.options, currency: catalogue.raw.currency });
  });
  return router;
}
