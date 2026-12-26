import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { useCar, useStore } from '../lib/store.js';
import { num, speedAt } from '../lib/format.js';
import { rig } from '../scene/rig.js';
import { SpeedChart } from './SpeedChart.jsx';

const LAUNCH_SECONDS = 12;

const METRICS = [
  { key: 'zeroToHundred', name: '0 to 100 km/h', unit: 's', digits: 2, better: 'Shorter is quicker' },
  { key: 'quarterMileTime', name: 'Quarter mile', unit: 's', digits: 2, better: 'Shorter is quicker' },
  { key: 'topSpeed', name: 'Top speed', unit: 'km/h', digits: 0, better: 'Longer is faster' },
  { key: 'brakingDistance', name: '100 to 0 km/h', unit: 'm', digits: 1, better: 'Shorter stops sooner' },
];

/** Drives the wheels, air streaks, camera shake, speed read-out and chart marker from one simulated run. */
function useLaunch(figures, clock) {
  const launching = useStore((s) => s.launching);
  const readout = useRef();
  const timeEl = useRef();
  const curve = figures?.performance.curve;
  useEffect(() => {
    const show = (kph, t) => {
      if (!readout.current) return;
      readout.current.textContent = Math.round(kph);
      readout.current.style.fontStretch = `${62 + Math.min(1, kph / 330) * 63}%`;
      timeEl.current.textContent = `${t.toFixed(1)} s`;
    };
    if (!launching || !curve) {
      show(0, 0);
      return undefined;
    }
    const run = { t: 0 };
    // The scroll timeline also writes rig.speed, so the launch re-applies it every frame.
    const tick = () => {
      const kph = speedAt(curve, run.t);
      rig.speed = kph / 3.6;
      show(kph, run.t);
      clock.current?.(run.t);
    };
    gsap.ticker.add(tick);
    const tl = gsap.timeline({ onComplete: () => useStore.setState({ launching: false }) });
    tl.to(rig, { launch: 1, duration: 0.4 }, 0)
      .to(run, { t: LAUNCH_SECONDS, duration: LAUNCH_SECONDS, ease: 'none' }, 0)
      .to({}, { duration: 1.2 });
    return () => {
      tl.kill();
      gsap.ticker.remove(tick);
      clock.current?.(null);
      gsap.to(rig, { launch: 0, speed: 0, duration: 1.2, ease: 'power2.out', overwrite: 'auto' });
    };
  }, [launching, curve, clock]);
  return { launching, readout, timeEl };
}

function Comparison({ series, activeId }) {
  return (
    <div className="compare">
      {METRICS.map((m) => {
        const max = Math.max(...series.map((s) => s.performance[m.key] ?? 0));
        return (
          <figure key={m.key}>
            <figcaption>{m.name}<small>{m.better}</small></figcaption>
            {series.map((s) => (
              <div key={s.id} className={s.id === activeId ? 'bar active' : 'bar'}>
                <span>{s.name}</span>
                <i><b style={{ transform: `scaleX(${(s.performance[m.key] ?? 0) / max})` }} /></i>
                <em>{num(s.performance[m.key], m.digits)} {m.unit}</em>
              </div>
            ))}
          </figure>
        );
      })}
    </div>
  );
}

export function Performance() {
  const car = useCar();
  const cars = useStore((s) => s.catalogue.cars);
  const all = useStore((s) => s.figures);
  const figures = all[car.id];
  const clock = useRef(null);
  const { launching, readout, timeEl } = useLaunch(figures, clock);
  const series = cars.filter((c) => all[c.id]).map((c) => ({ id: c.id, name: c.name, performance: all[c.id].performance, curve: all[c.id].performance.curve }));

  // The 3D buttons would cover the figures, so they step aside while the dashboard is on screen.
  const dashboard = useRef();
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => document.documentElement.classList.toggle('over-data', e.isIntersecting), { rootMargin: '0px 0px -45% 0px' });
    io.observe(dashboard.current);
    return () => io.disconnect();
  }, []);

  return (
    <section className="performance" id="performance" data-shot="performance">
      <div className="launch">
        <div className="speed">
          <p className="speed-number"><span ref={readout}>0</span></p>
          <p className="speed-unit">km/h <span ref={timeEl}>0.0 s</span></p>
        </div>
        <button type="button" className="button primary" disabled={!figures} onClick={() => useStore.setState({ launching: !launching })}>
          {launching ? 'Stop launch' : `Launch ${car.name}`}
        </button>
      </div>
      <div className="dashboard" ref={dashboard}>
        <h2>{car.name} from a standstill</h2>
        <p className="lead">Every figure is simulated for the build you configured. Change the wheels and the curve moves with them.</p>
        {series.length > 0 && <SpeedChart series={series} activeId={car.id} clock={clock} />}
        <h3>Against the other two</h3>
        {series.length > 0 && <Comparison series={series} activeId={car.id} />}
        <h3>Specifications</h3>
        <dl className="specs">
          {Object.entries(car.specs).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          {figures && <div><dt>Power to weight</dt><dd>{num(figures.performance.powerToWeight)} kW per tonne</dd></div>}
        </dl>
      </div>
    </section>
  );
}
