import { shortMoney } from '../lib/format.js';
import { useCar, useStore } from '../lib/store.js';

export function Hero() {
  const car = useCar();
  const set = useStore((s) => s.set);
  const total = useStore((s) => s.figures[car.id]?.price.total ?? car.basePrice);
  const openCheckout = useStore((s) => s.openCheckout);
  return (
    <section className="hero" id="top" data-shot="hero">
      <div className="hero-copy">
        <h1>Car 3D Animation Views</h1>
        <p>{car.summary} Drag to walk around it, then make it yours.</p>
        <div className="actions">
          <button type="button" className="price-button" onClick={openCheckout}>
            <b>{shortMoney(total)}</b>
            <span>See payment options</span>
          </button>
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
