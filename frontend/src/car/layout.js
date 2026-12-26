import { DESIGNS } from './designs.js';

/** Wheel positions and overall size, without running the modeller. */
export function carLayout(id) {
  const d = DESIGNS[id] ?? DESIGNS['noctis-r'];
  return {
    front: d.front,
    rear: d.rear,
    wheels: d.axles.flatMap((x, i) =>
      [1, -1].map((side) => ({
        position: [x, d.wheel.radius[i], side * d.wheel.z[i]],
        radius: d.wheel.radius[i],
        width: d.wheel.width[i],
        front: i === 0,
        side,
      })),
    ),
  };
}
