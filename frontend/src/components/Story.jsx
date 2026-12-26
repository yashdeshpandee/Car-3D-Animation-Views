import { useCar, useStore } from '../lib/store.js';

export function Hero() {
  const car = useCar();
  const set = useStore((s) => s.set);
  return (
    <section className="hero" id="top" data-shot="hero">
      <div className="hero-copy">
        <h1>Car 3D Animation Views</h1>
        <p>{car.summary} Drag to walk around it, then make it yours.</p>
        <div className="actions">
          <a className="button primary" href="#configure">Configure {car.name}</a>
          <button type="button" className="button" onClick={() => set({ viewMode: true })}>View in 360°</button>
        </div>
      </div>
    </section>
  );
}

export function Chapter({ shot }) {
  const { title, text, value, label } = useCar().story[shot];
  return (
    <section className={`chapter chapter-${shot}`} data-shot={shot}>
      <div className="chapter-copy">
        <h2>{title}</h2>
        <p>{text}</p>
        <p className="fact"><strong>{value}</strong> {label}</p>
      </div>
    </section>
  );
}
