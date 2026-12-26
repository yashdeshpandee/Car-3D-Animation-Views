import gsap from 'gsap';

/**
 * Mutable animation state shared by GSAP (writes) and the render loop (reads).
 * It lives outside React on purpose: nothing here should cause a re-render.
 */
export const rig = {
  // Camera, spherical around the target. Azimuth 0 looks at the nose, PI/2 at the left side.
  az: 0.62, el: 0.07, dist: 7.6, span: 5.6, // span: metres that must fit across the screen
  tx: 0, ty: 0.62, tz: 0,
  shiftX: 0, shiftY: 0, // moves the picture, as a fraction of the screen
  // Added by the visitor: drag, zoom
  userAz: 0, userEl: 0, userZoom: 1, velAz: 0,
  autoRotate: false, dragging: false, intro: 1,
  // Lighting, 0..1
  lights: 0, dim: 1, swap: 1, neon: 0, sign: 0, envTurn: 0,
  // Air streaks (0..1) and road speed in m/s
  air: 0, speed: 0, launch: 0,
};

export const EL_MIN = 0.015;
export const EL_MAX = 1.35;
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function zoomBy(factor) {
  const to = Math.min(1.9, Math.max(0.45, (rig.zoomGoal ?? rig.userZoom) * factor));
  rig.zoomGoal = to;
  gsap.to(rig, { userZoom: to, duration: 0.45, ease: 'power2.out', overwrite: 'auto', onComplete: () => (rig.zoomGoal = undefined) });
}
export function turnBy(angle, tilt = 0) {
  rig.velAz = 0;
  gsap.to(rig, { userAz: rig.userAz + angle, userEl: rig.userEl + tilt, duration: 0.5, ease: 'power2.out', overwrite: 'auto' });
}
/** Return to the section's own camera, the short way round. */
export function resetView(duration = 0.9) {
  rig.velAz = 0;
  rig.zoomGoal = undefined;
  rig.userAz = Math.atan2(Math.sin(rig.userAz), Math.cos(rig.userAz));
  gsap.to(rig, { userAz: 0, userEl: 0, userZoom: 1, duration, ease: 'power3.inOut', overwrite: 'auto' });
}
