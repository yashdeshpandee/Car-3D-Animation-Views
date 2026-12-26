import { useEffect } from 'react';
import { useStore } from '../lib/store.js';
import { rig, turnBy, zoomBy } from '../scene/rig.js';

/**
 * Mouse, touch, trackpad and keyboard control of the 3D view.
 * One finger sideways turns the car while up/down still scrolls the page;
 * two fingers pinch to zoom.
 */
export function useStageControls(ref) {
  useEffect(() => {
    const el = ref.current;
    const pointers = new Map();
    let pinch = 0;
    let lastTime = 0;

    const spread = () => {
      const [a, b] = [...pointers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const down = (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      el.setPointerCapture(e.pointerId);
      rig.dragging = true;
      rig.velAz = 0;
      lastTime = e.timeStamp;
      if (pointers.size === 2) pinch = spread();
    };
    const move = (e) => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (pointers.size === 2) {
        const now = spread();
        if (pinch > 0) rig.userZoom = Math.min(1.9, Math.max(0.45, (rig.userZoom * pinch) / now));
        pinch = now;
        return;
      }
      const k = (Math.PI * 1.15) / Math.min(el.clientWidth, 900);
      rig.userAz += dx * k;
      if (e.pointerType === 'mouse' || useStore.getState().viewMode) rig.userEl += dy * k * 0.6;
      const dt = Math.max(8, e.timeStamp - lastTime) / 1000;
      rig.velAz = rig.velAz * 0.6 + ((dx * k) / dt) * 0.4;
      lastTime = e.timeStamp;
    };
    const up = (e) => {
      if (!pointers.delete(e.pointerId)) return;
      if (e.timeStamp - lastTime > 80 || e.type === 'pointercancel') rig.velAz = 0;
      rig.velAz = Math.max(-5, Math.min(5, rig.velAz));
      pinch = 0;
      if (!pointers.size) rig.dragging = false;
    };
    const wheel = (e) => {
      if (!useStore.getState().viewMode && !e.ctrlKey) return; // plain wheel scrolls the page
      e.preventDefault();
      rig.userZoom = Math.min(1.9, Math.max(0.45, rig.userZoom * Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0012))));
    };
    const key = (e) => {
      const actions = {
        ArrowLeft: () => turnBy(-0.3), ArrowRight: () => turnBy(0.3),
        ArrowUp: () => turnBy(0, 0.12), ArrowDown: () => turnBy(0, -0.12),
        '+': () => zoomBy(0.85), '=': () => zoomBy(0.85), '-': () => zoomBy(1.18),
      };
      if (!actions[e.key] || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      actions[e.key]();
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('keydown', key);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('keydown', key);
    };
  }, [ref]);
}
