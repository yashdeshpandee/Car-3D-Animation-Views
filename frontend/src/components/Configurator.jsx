import { useState } from 'react';
import { findOption, useCar, useSelection, useStore } from '../lib/store.js';
import { money } from '../lib/format.js';

function Swatches({ legend, field, items, value, onChoose }) {
  const current = items.find((i) => i.id === value);
  return (
    <fieldset className="field">
      <legend>{legend} <span>{current.name}{current.price > 0 && `, ${money(current.price)}`}</span></legend>
      <div className="swatches">
        {items.map((o) => (
          <label key={o.id} title={o.name} style={{ '--chip': o.hex }}>
            <input type="radio" name={field} value={o.id} checked={o.id === value} onChange={() => onChoose(field, o.id)} />
            <i aria-hidden="true" />
            <span className="sr">{o.name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Choices({ legend, field, items, value, onChoose }) {
  return (
    <fieldset className="field">
      <legend>{legend}</legend>
      <div className={`choices ${items[0].detail ? 'two' : ''}`}>
        {items.map((o) => (
          <label key={o.id}>
            <input type="radio" name={field} value={o.id} checked={o.id === value} onChange={() => onChoose(field, o.id)} />
            <span className="choice">
              <b>{o.name}</b>
              {o.detail && <small>{o.detail}</small>}
              <small className="cost">{o.price ? `+${money(o.price)}` : 'Included'}</small>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Builds() {
  const { catalogue, builds, serverOnline, openBuild, deleteBuild, buildLink, notify } = useStore();
  const copy = async (b) => {
    const link = buildLink(b);
    try {
      await navigator.clipboard.writeText(link);
      notify('Link copied');
    } catch {
      window.prompt('Copy this link', link);
    }
  };
  return (
    <div className="builds">
      <h3>Saved builds</h3>
      {serverOnline === false && <p className="hint">The server can’t be reached, so new builds are kept in this browser.</p>}
      {builds.length === 0 ? (
        <p className="hint">Nothing saved yet. Name this build above to keep it.</p>
      ) : (
        <ul>
          {builds.map((b) => {
            const car = catalogue.cars.find((c) => c.id === b.carId);
            const paint = findOption(catalogue.options, 'paint', b.selection.paint);
            return (
              <li key={b.id}>
                <button type="button" className="build-open" onClick={() => openBuild(b)}>
                  <i style={{ '--chip': paint?.hex }} aria-hidden="true" />
                  <span><b>{b.name}</b><small>{car?.name}, {paint?.name}{b.total && b.currency === catalogue.currency ? `, ${money(b.total)}` : ''}</small></span>
                </button>
                <button type="button" className="text" onClick={() => copy(b)} aria-label={`Copy link to ${b.name}`}>Copy link</button>
                <button type="button" className="text" onClick={() => deleteBuild(b)} aria-label={`Delete ${b.name}`}>Delete</button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Payments() {
  const payments = useStore((s) => s.payments);
  const openReceipt = useStore((s) => s.openReceipt);
  if (!payments.length) return null;
  return (
    <div className="builds">
      <h3>Payments</h3>
      <ul>
        {payments.map((p) => (
          <li key={p.id}>
            <span className="payment-row"><b>{money(p.paid)}</b><small>{p.carName}, {p.method.label}, {new Date(p.createdAt).toLocaleDateString('en-IN', { dateStyle: 'medium' })}</small></span>
            <button type="button" className="text" onClick={() => openReceipt(p)} aria-label={`View receipt ${p.receiptNumber}`}>View receipt</button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Configurator() {
  const car = useCar();
  const selection = useSelection();
  const options = useStore((s) => s.catalogue.options);
  const figures = useStore((s) => s.figures[car.id]);
  const { choose, resetSelection, saveBuild, openCheckout } = useStore.getState();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean || saving) return;
    setSaving(true);
    if (await saveBuild(clean)) setName('');
    setSaving(false);
  };

  return (
    <section className="configure" id="configure" data-shot="configure">
      <div className="panel">
        <div className="panel-head">
          <h2>Configure {car.name}</h2>
          <button type="button" className="text" onClick={resetSelection}>Reset options</button>
        </div>
        <Swatches legend="Paint" field="paint" items={options.paints} value={selection.paint} onChoose={choose} />
        <Choices legend="Finish" field="finish" items={options.finishes} value={selection.finish} onChoose={choose} />
        <Choices legend="Wheels" field="wheels" items={options.wheels} value={selection.wheels} onChoose={choose} />
        <div className="pair">
          <Swatches legend="Rims" field="rim" items={options.rims} value={selection.rim} onChoose={choose} />
          <Swatches legend="Calipers" field="caliper" items={options.calipers} value={selection.caliper} onChoose={choose} />
        </div>
        <dl className="price" aria-live="polite">
          {figures?.price.lines.map((l) => (
            <div key={l.label}><dt>{l.label}</dt><dd>{money(l.amount)}</dd></div>
          ))}
          <div className="total">
            <dt>Total</dt>
            <dd><button type="button" className="total-button" onClick={openCheckout} disabled={!figures} title="See payment options">{figures ? money(figures.price.total) : '…'}</button></dd>
          </div>
        </dl>
        <button type="button" className="button primary wide" onClick={openCheckout} disabled={!figures}>See payment options</button>
        <form className="save" onSubmit={submit}>
          <label className="sr" htmlFor="build-name">Name this build</label>
          <input id="build-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Name this build" autoComplete="off" />
          <button type="submit" className="button" disabled={!name.trim() || saving}>{saving ? 'Saving' : 'Save build'}</button>
        </form>
        <Payments />
        <Builds />
      </div>
    </section>
  );
}
