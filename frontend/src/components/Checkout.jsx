import { useEffect, useRef, useState } from 'react';
import { uuid } from '../lib/api.js';
import { money, shortMoney } from '../lib/format.js';
import { useCar, useSelection, useStore } from '../lib/store.js';

const FIELDS = {
  name: { label: 'Full name', autoComplete: 'name', check: (v) => (v.trim().length >= 2 ? '' : 'Enter your full name') },
  email: { label: 'Email', type: 'email', autoComplete: 'email', check: (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? '' : 'Enter a valid email address') },
  phone: { label: 'Mobile number', type: 'tel', autoComplete: 'tel', check: (v) => (/^(\+?91|0)?[6-9]\d{9}$/.test(v.replace(/[\s()-]/g, '')) ? '' : 'Enter a 10-digit Indian mobile number') },
};

function PaymentForm({ onBusy }) {
  const car = useCar();
  const selection = useSelection();
  const payment = useStore((s) => s.catalogue.payment);
  const total = useStore((s) => s.figures[car.id]?.price.total);
  const savedDefault = useStore((s) => s.defaultMethod);
  const { pay, setDefaultMethod } = useStore.getState();
  const fallback = savedDefault ?? payment.defaultMethod;
  const [method, setMethod] = useState(payment.methods.some((m) => m.id === fallback) ? fallback : payment.methods[0].id);
  const [plan, setPlan] = useState('booking');
  const [customer, setCustomer] = useState({ name: '', email: '', phone: '' });
  const [errors, setErrors] = useState({});
  const [remember, setRemember] = useState(false);
  const [decline, setDecline] = useState(false);
  const [status, setStatus] = useState({ busy: false, error: '' });
  const attempt = useRef(uuid());
  const form = useRef();

  const booking = Math.min(payment.bookingAmount, total ?? payment.bookingAmount);
  const amount = plan === 'full' ? total : booking;
  const chosen = payment.methods.find((m) => m.id === method);
  const isDefault = method === fallback;

  const submit = async (e) => {
    e.preventDefault();
    if (status.busy || !amount) return;
    const found = Object.fromEntries(Object.entries(FIELDS).map(([k, f]) => [k, f.check(customer[k])]).filter(([, m]) => m));
    setErrors(found);
    if (Object.keys(found).length) {
      form.current.elements[Object.keys(found)[0]].focus();
      return;
    }
    setStatus({ busy: true, error: '' });
    onBusy(true);
    const error = await pay({ carId: car.id, selection, plan, method, customer, expectedAmount: amount, simulateDecline: decline }, attempt.current);
    onBusy(false);
    if (error) setStatus({ busy: false, error });
    else if (remember) setDefaultMethod(method);
  };

  return (
    <form ref={form} onSubmit={submit} noValidate>
      <p className="demo-note">Demo payment. No money is taken, so don’t enter real card or bank details. You won’t be asked for any.</p>

      <fieldset className="field">
        <legend>Amount</legend>
        <div className="choices two">
          <label>
            <input type="radio" name="plan" checked={plan === 'booking'} onChange={() => setPlan('booking')} />
            <span className="choice"><b>Booking amount</b><small>{money(booking)} now{total ? `, ${shortMoney(total - booking)} later` : ''}</small></span>
          </label>
          <label>
            <input type="radio" name="plan" checked={plan === 'full'} onChange={() => setPlan('full')} />
            <span className="choice"><b>Full price</b><small>{total ? money(total) : '…'}</small></span>
          </label>
        </div>
      </fieldset>

      <fieldset className="field">
        <legend>Payment options</legend>
        <div className="methods">
          {payment.methods.map((m) => (
            <label key={m.id}>
              <input type="radio" name="method" value={m.id} checked={m.id === method} onChange={() => { setMethod(m.id); setRemember(false); }} />
              <span className="choice">
                <b>{m.name}{m.id === fallback && <em>Default</em>}</b>
                <small>{m.detail}</small>
              </span>
            </label>
          ))}
        </div>
        <p className="paying-with">Paying with <b>{chosen.demoAccount}</b></p>
        {!isDefault && (
          <label className="check">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Make {chosen.name} my default
          </label>
        )}
      </fieldset>

      <fieldset className="field">
        <legend>Name on the receipt</legend>
        <div className="inputs">
          {Object.entries(FIELDS).map(([key, f]) => (
            <label key={key} className={`input input-${key}`}>
              {f.label}
              <input
                name={key} type={f.type ?? 'text'} autoComplete={f.autoComplete} maxLength={key === 'email' ? 120 : 80} value={customer[key]}
                aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? `${key}-error` : undefined}
                onChange={(e) => {
                  setCustomer({ ...customer, [key]: e.target.value });
                  if (errors[key]) setErrors({ ...errors, [key]: f.check(e.target.value) });
                }}
              />
              {errors[key] && <span className="input-error" id={`${key}-error`}>{errors[key]}</span>}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="check">
        <input type="checkbox" checked={decline} onChange={(e) => setDecline(e.target.checked)} /> Test a declined payment
      </label>
      {status.error && <p className="pay-error" role="alert">{status.error}</p>}
      <button type="submit" className="button primary wide" disabled={status.busy || !amount}>
        {status.busy ? 'Paying' : `Pay ${amount ? money(amount) : ''}`}
      </button>
    </form>
  );
}

function Receipt({ payment }) {
  const [pdf, setPdf] = useState({ url: null, error: '' });
  const [tries, setTries] = useState(0);
  const embed = navigator.pdfViewerEnabled && matchMedia('(min-width: 900px)').matches;
  const file = `Receipt-${payment.receiptNumber}.pdf`;

  useEffect(() => {
    let live = true;
    let url;
    setPdf({ url: null, error: '' });
    useStore.getState().fetchReceipt(payment).then(
      (blob) => {
        if (!live) return;
        url = URL.createObjectURL(blob);
        setPdf({ url, error: '' });
      },
      (err) => live && setPdf({ url: null, error: err.message }),
    );
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [payment, tries]);

  return (
    <div className={embed ? 'receipt with-pdf' : 'receipt'}>
      <div>
        <p className="paid">{money(payment.paid)}</p>
        <p>{payment.plan === 'booking' ? 'Booking amount' : 'Full price'} for {payment.carName}</p>
        <dl className="price">
          <div><dt>Receipt no.</dt><dd>{payment.receiptNumber}</dd></div>
          <div><dt>Date</dt><dd>{new Date(payment.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })}</dd></div>
          <div><dt>Paid with</dt><dd>{payment.method.label}</dd></div>
          <div><dt>Name</dt><dd>{payment.customer.name}</dd></div>
          <div><dt>Total price</dt><dd>{money(payment.total)}</dd></div>
          <div><dt>Balance</dt><dd>{money(payment.total - payment.paid)}</dd></div>
        </dl>
        <p className="demo-note">Demo payment. No money was taken.</p>
        {pdf.error ? (
          <>
            <p className="pay-error" role="alert">{pdf.error}</p>
            <button type="button" className="button wide" onClick={() => setTries(tries + 1)}>Try the receipt again</button>
          </>
        ) : pdf.url ? (
          <a className="button primary wide" href={pdf.url} download={file}>Download receipt (PDF)</a>
        ) : (
          <button type="button" className="button wide" disabled>Making your receipt</button>
        )}
      </div>
      {embed && <div className="pdf">{pdf.url && <iframe src={`${pdf.url}#toolbar=0&view=FitH`} title={`Receipt ${payment.receiptNumber}`} />}</div>}
    </div>
  );
}

export function Checkout() {
  const checkout = useStore((s) => s.checkout);
  const car = useCar();
  const dialog = useRef();
  const busy = useRef(false);
  const changedAt = useRef(0);
  const close = () => useStore.setState({ checkout: null });

  useEffect(() => {
    const el = dialog.current;
    changedAt.current = performance.now();
    if (checkout && !el.open) el.showModal();
    if (!checkout && el.open) el.close();
    el.scrollTop = 0;
    document.documentElement.classList.toggle('dialog-open', Boolean(checkout));
  }, [checkout]);

  return (
    <dialog
      ref={dialog} className={checkout?.payment ? 'checkout done' : 'checkout'} aria-labelledby="checkout-title"
      onCancel={(e) => busy.current && e.preventDefault()}
      onClose={close}
      // The dialog changes size when the receipt arrives, so the second half of a double click must not count as a click outside
      onMouseDown={(e) => e.target === dialog.current && !busy.current && performance.now() - changedAt.current > 700 && close()}
    >
      {checkout && (
        <div className="checkout-body">
          <div className="panel-head">
            <h2 id="checkout-title">{checkout.payment ? (checkout.fresh ? 'Payment successful' : 'Payment receipt') : `Pay for ${car.name}`}</h2>
            <button type="button" className="text" onClick={() => !busy.current && close()}>Close</button>
          </div>
          {checkout.payment ? <Receipt payment={checkout.payment} /> : <PaymentForm onBusy={(b) => (busy.current = b)} />}
        </div>
      )}
    </dialog>
  );
}
