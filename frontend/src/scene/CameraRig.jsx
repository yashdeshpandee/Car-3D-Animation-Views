import { useFrame, useThree } from '@react-three/fiber';
import { MathUtils } from 'three';
import { EL_MAX, EL_MIN, reducedMotion, rig } from './rig.js';

export function CameraRig() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    if (!rig.dragging) {
      rig.userAz += rig.velAz * dt;
      rig.velAz *= Math.exp(-dt * 3.2);
      if (rig.autoRotate) rig.userAz += dt * 0.35;
    }
    rig.userEl = MathUtils.clamp(rig.userEl, EL_MIN - rig.el, EL_MAX - rig.el);
    const az = rig.az + rig.userAz;
    const el = rig.el + rig.userEl;
    const aspect = size.width / size.height;
    const fit = rig.span / (2 * Math.tan(MathUtils.degToRad(camera.fov / 2)) * aspect);
    let dist = Math.max(rig.dist, fit) * rig.userZoom * rig.intro;
    let { tx, ty, tz } = rig;
    if (rig.launch > 0 && !reducedMotion()) {
      const t = state.clock.elapsedTime;
      const k = rig.launch * Math.min(1, rig.speed / 80);
      ty += Math.sin(t * 47) * 0.004 * k;
      tz += Math.sin(t * 39) * 0.004 * k;
      dist *= 1 + 0.12 * k;
    }
    camera.position.set(tx + dist * Math.cos(el) * Math.cos(az), Math.max(0.12, ty + dist * Math.sin(el)), tz + dist * Math.cos(el) * Math.sin(az));
    camera.lookAt(tx, ty, tz);
    camera.setViewOffset(size.width, size.height, rig.shiftX * size.width, rig.shiftY * size.height, size.width, size.height);
  }, -1);
  return null;
}
