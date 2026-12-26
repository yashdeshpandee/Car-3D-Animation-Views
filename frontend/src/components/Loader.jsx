import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { useStore } from '../lib/store.js';
import { reducedMotion, rig } from '../scene/rig.js';

/** Five tubes fill with real loading progress; the same five then light the showroom. */
export function Loader() {
  const stage = useStore((s) => s.stage);
  const progress = useStore((s) => s.progress);
  const [shown, setShown] = useState(0);
  const root = useRef();
  const value = useRef({ v: 0 });

  useEffect(() => {
    const t = gsap.to(value.current, { v: progress, duration: reducedMotion() ? 0 : 0.6, ease: 'power2.out', overwrite: true, onUpdate: () => setShown(value.current.v) });
    return () => t.kill();
  }, [progress]);

  useEffect(() => {
    if (stage === 'loading') return undefined;
    const calm = reducedMotion();
    const { set } = useStore.getState();
    const tl = gsap.timeline({ delay: calm || stage === 'failed' ? 0 : 0.65 });
    tl.call(() => set({ stage: stage === 'failed' ? 'failed-open' : 'open' }))
      .to(root.current, { autoAlpha: 0, duration: calm ? 0 : 0.5, ease: 'power1.in' })
      .fromTo(rig, { lights: 0 }, { lights: 1, duration: calm ? 0 : 1.7, ease: 'power1.inOut' }, calm ? 0 : 0.35)
      .fromTo(rig, { neon: 0 }, { neon: 1, duration: calm ? 0 : 1.2, ease: 'power2.in' }, calm ? 0 : 0.8);
    if (!calm) tl.fromTo(rig, { intro: 1.28, envTurn: -0.8 }, { intro: 1, envTurn: 0, duration: 2.6, ease: 'power3.out' }, 0.35);
    return undefined;
    // `stage` only moves forward, so this runs once per outcome.
  }, [stage === 'loading']); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="loader" ref={root} role="progressbar" aria-label="Loading the showroom" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(shown * 100)}>
      <div className="loader-tubes" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <i key={i}><b style={{ transform: `scaleX(${Math.min(1, Math.max(0, shown * 5 - i))})` }} /></i>
        ))}
      </div>
      <p className="loader-number" style={{ fontStretch: `${62 + shown * 63}%` }}>{Math.round(shown * 100)}</p>
      <p className="loader-text">{progress < 0.75 ? 'Bringing the car in' : 'Setting the lights'}</p>
    </div>
  );
}
