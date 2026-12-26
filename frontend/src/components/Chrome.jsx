import { useEffect } from 'react';
import { useCar, useStore } from '../lib/store.js';
import { resetView, rig, turnBy, zoomBy } from '../scene/rig.js';
import { Icon } from './Icon.jsx';

export function CarSwitch() {
  const cars = useStore((s) => s.catalogue.cars);
  const carId = useStore((s) => s.carId);
  const selectCar = useStore((s) => s.selectCar);
  return (
    <div className="car-switch" role="group" aria-label="Choose a car">
      {cars.map((c) => (
        <button key={c.id} type="button" aria-pressed={c.id === carId} onClick={() => selectCar(c.id)}>
          {c.name}
        </button>
      ))}
    </div>
  );
}

export function Header() {
  return (
    <header className="header">
      <a className="mark" href="#top" aria-label="Car 3D Animation Views, back to top">
        <svg viewBox="0 0 34 24" width="34" height="24" aria-hidden="true">
          <path d="M1 3h32M4 9h26M7 15h20M10 21h14" stroke="currentColor" strokeWidth="2.4" />
        </svg>
      </a>
      <CarSwitch />
      <nav aria-label="Page">
        <a href="#configure">Configure</a>
        <a href="#performance">Performance</a>
      </nav>
    </header>
  );
}

export function ViewControls() {
  const autoRotate = useStore((s) => s.autoRotate);
  const viewMode = useStore((s) => s.viewMode);
  const set = useStore((s) => s.set);
  const car = useCar();

  useEffect(() => {
    rig.autoRotate = autoRotate;
  }, [autoRotate]);
  useEffect(() => {
    document.documentElement.classList.toggle('view-mode', viewMode);
    if (!viewMode) return undefined;
    const esc = (e) => e.key === 'Escape' && set({ viewMode: false });
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [viewMode, set]);

  return (
    <div className="view-controls" role="toolbar" aria-label="3D view controls">
      <button type="button" onClick={() => turnBy(-Math.PI / 4)} aria-label="Turn left" title="Turn left"><Icon name="left" /></button>
      <button type="button" onClick={() => turnBy(Math.PI / 4)} aria-label="Turn right" title="Turn right"><Icon name="right" /></button>
      <button type="button" onClick={() => zoomBy(0.8)} aria-label="Zoom in" title="Zoom in"><Icon name="plus" /></button>
      <button type="button" onClick={() => zoomBy(1.25)} aria-label="Zoom out" title="Zoom out"><Icon name="minus" /></button>
      <button type="button" aria-pressed={autoRotate} onClick={() => set({ autoRotate: !autoRotate })} aria-label="Rotate automatically" title="Rotate automatically">
        <Icon name={autoRotate ? 'pause' : 'play'} />
      </button>
      <button type="button" onClick={() => { set({ autoRotate: false }); resetView(); }} aria-label="Reset view" title="Reset view"><Icon name="reset" /></button>
      {viewMode && (
        <button type="button" className="exit" onClick={() => { set({ viewMode: false }); resetView(); }}>
          <Icon name="close" /> Close {car.name} view
        </button>
      )}
    </div>
  );
}

export function Notice() {
  const notice = useStore((s) => s.notice);
  const set = useStore((s) => s.set);
  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => set({ notice: null }), notice.tone === 'error' ? 7000 : 3500);
    return () => clearTimeout(t);
  }, [notice, set]);
  return (
    <div className="notice-area" role="status" aria-live="polite">
      {notice && <p key={notice.key} className={`notice ${notice.tone}`}>{notice.text}</p>}
    </div>
  );
}
