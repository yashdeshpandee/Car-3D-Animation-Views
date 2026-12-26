import fs from 'node:fs';

/** Cars and options, read once at start-up. */
export function loadCatalogue(file) {
  return createCatalogue(JSON.parse(fs.readFileSync(file, 'utf8')));
}

export function createCatalogue(raw) {
  const cars = new Map(raw.cars.map((c) => [c.id, c]));
  return {
    raw,
    cars: raw.cars,
    options: raw.options,
    find: (id) => cars.get(id),
  };
}
