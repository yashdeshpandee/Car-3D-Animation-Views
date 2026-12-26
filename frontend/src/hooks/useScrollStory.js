import { useEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { reducedMotion, resetView, rig } from '../scene/rig.js';

gsap.registerPlugin(ScrollTrigger);

/** Camera and lighting for each section, by data-shot name. Azimuth keeps falling, so the camera makes one continuous lap. */
const LAP = Math.PI * 2;
const WIDE = {
  hero: { az: 0.62, el: 0.07, dist: 7.6, span: 5.8, tx: 0, ty: 0.62, tz: 0, shiftX: 0, shiftY: 0.03, sign: 1, air: 0, speed: 0, dim: 1 },
  air: { az: Math.PI / 2, el: 0.06, dist: 8.4, span: 6.2, tx: 0, ty: 0.6, tz: 0, shiftX: 0, shiftY: -0.13, sign: 0, air: 1, speed: 38, dim: 0.75 },
  grip: { az: -1.2, el: 0.08, dist: 3, span: 2.9, tx: 1.34, ty: 0.42, tz: -0.8, shiftX: -0.2, shiftY: 0, sign: 0, air: 0, speed: 5, dim: 0.95 },
  light: { az: 2.62 - LAP, el: 0.1, dist: 6.6, span: 6, tx: -0.5, ty: 0.6, tz: 0, shiftX: 0.17, shiftY: 0, sign: 0, air: 0, speed: 0, dim: 0.35 },
  configure: { az: 0.8 - LAP, el: 0.13, dist: 8.6, span: 9.6, tx: 0, ty: 0.55, tz: 0, shiftX: 0.2, shiftY: 0, sign: 0, air: 0, speed: 0, dim: 1 },
  performance: { az: 1.16 - LAP, el: 0.05, dist: 8.6, span: 6.4, tx: 0, ty: 0.55, tz: 0, shiftX: 0, shiftY: 0.2, sign: 0, air: 0, speed: 0, dim: 0.85 },
};
const NARROW = {
  hero: { ...WIDE.hero, span: 4.5, shiftY: 0.06 },
  air: { ...WIDE.air, span: 5.2, shiftY: -0.12 },
  grip: { ...WIDE.grip, span: 1.75, shiftX: 0, shiftY: -0.16 },
  light: { ...WIDE.light, span: 4.4, shiftX: 0, shiftY: -0.14 },
  configure: { ...WIDE.configure, span: 4.7, shiftX: 0, shiftY: 0.24 },
  performance: { ...WIDE.performance, span: 4.8, shiftY: 0.25 },
};

/** Ties the camera to the scroll position: each section blends from the previous shot to its own. */
export function useScrollStory(ready) {
  useEffect(() => {
    if (!ready) return undefined;
    const mm = gsap.matchMedia();
    mm.add({ wide: '(min-width: 900px)', narrow: '(max-width: 899px)' }, (ctx) => {
      const shots = ctx.conditions.wide ? WIDE : NARROW;
      const sections = gsap.utils.toArray('[data-shot]');
      Object.assign(rig, shots.hero);
      sections.slice(1).forEach((section, i) => {
        const from = shots[sections[i].dataset.shot];
        const to = shots[section.dataset.shot];
        gsap.fromTo(rig, from, {
          ...to,
          ease: 'power1.inOut',
          immediateRender: false,
          overwrite: false,
          scrollTrigger: {
            trigger: section,
            // Hold the configurator shot until its panel has scrolled away
            start: section.dataset.shot === 'performance' ? 'top 45%' : 'top bottom',
            end: 'top top',
            scrub: reducedMotion() ? true : 0.6,
            onToggle: () => {
              if (rig.userAz || rig.userEl || rig.userZoom !== 1) resetView(0.8);
            },
          },
        });
      });
      ScrollTrigger.refresh();
    });
    const refresh = () => ScrollTrigger.refresh();
    document.fonts?.ready.then(refresh);
    return () => mm.revert();
  }, [ready]);
}
