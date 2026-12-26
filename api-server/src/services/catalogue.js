import fs from 'node:fs';

/** Cars and options, read once at start-up. */
export function loadCatalogue(file) {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const cars = new Map(raw.cars.map((c) => [c.id, c]));
  return {
    raw,
    cars: raw.cars,
    options: raw.options,
    find: (id) => cars.get(id),
  };
}
