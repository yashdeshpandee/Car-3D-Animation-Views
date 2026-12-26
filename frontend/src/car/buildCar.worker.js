import { buildCar } from './buildCar.js';

/** Runs the solid modeller off the main thread and hands the buffers back without copying. */
self.onmessage = ({ data: { id } }) => {
  try {
    const { body } = buildCar(id);
    const parts = {};
    const transfer = [];
    for (const [name, g] of Object.entries(body)) {
      parts[name] = { position: g.attributes.position.array, normal: g.attributes.normal.array };
      transfer.push(parts[name].position.buffer, parts[name].normal.buffer);
    }
    self.postMessage({ id, parts }, transfer);
  } catch (err) {
    self.postMessage({ id, error: err.message });
  }
};
