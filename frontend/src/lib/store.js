import { create } from 'zustand';
import fallback from '../../../shared/cars.json';
import { api, localBuilds, localPayments } from './api.js';
import { estimate } from './estimate.js';
import { previewPay, previewPayments, previewReceipt } from './previewPayments.js';

const STANDALONE = import.meta.env.MODE === 'standalone';
const METHOD_KEY = 'c3d.paymentMethod';
function readDefaultMethod() {
  try {
    return localStorage.getItem(METHOD_KEY);
  } catch {
    return null;
  }
}

const OPTION_KEYS = { paint: 'paints', finish: 'finishes', wheels: 'wheels', rim: 'rims', caliper: 'calipers' };
const defaults = (cat) => Object.fromEntries(cat.cars.map((c) => [c.id, { ...c.defaults }]));

/** Keeps only option ids that exist, so an old or edited link can't break the page. */
function cleanSelection(cat, carId, raw = {}) {
  const base = cat.cars.find((c) => c.id === carId).defaults;
  return Object.fromEntries(
    Object.entries(OPTION_KEYS).map(([k, list]) => [k, cat.options[list].some((o) => o.id === raw[k]) ? raw[k] : base[k]]),
  );
}

const forced = new URLSearchParams(location.search).get('quality');
const weak = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency ?? 8) <= 4;

export const useStore = create((set, get) => ({
  catalogue: fallback,
  carId: fallback.cars[0].id, // what the visitor asked for
  shownId: null, // what is on stage; lags behind carId during a swap
  selections: defaults(fallback),
  figures: {}, // carId -> { price, performance, source }
  builds: [],
  payments: [],
  checkout: null, // {} while paying, { payment, fresh } on the receipt
  defaultMethod: readDefaultMethod(),
  serverOnline: null,
  notice: null,

  progress: 0,
  stage: 'loading', // loading -> ready -> open
  viewMode: false,
  autoRotate: false,
  launching: false,
  quality: forced === 'high' || forced === 'low' ? forced : weak ? 'low' : 'high',
  qualityLocked: Boolean(forced),

  setProgress: (p) => set((s) => ({ progress: Math.max(s.progress, p) })),
  set,
  notify(text, tone = 'info') {
    set({ notice: { text, tone, key: Date.now() } });
  },

  async boot() {
    const params = new URLSearchParams(location.search);
    let catalogue = fallback;
    try {
      catalogue = await api.catalogue();
      set({ catalogue, selections: defaults(catalogue), carId: catalogue.cars[0].id, serverOnline: true });
    } catch {
      set({ serverOnline: false });
    }
    // Shared links: ?build=<id>, or the options themselves
    try {
      if (params.get('build')) get().openBuild(await api.getBuild(params.get('build')), true);
      else if (catalogue.cars.some((c) => c.id === params.get('car'))) {
        get().openBuild({ carId: params.get('car'), selection: Object.fromEntries(params) }, true);
      }
    } catch (err) {
      get().notify(err.status === 404 ? 'That shared build no longer exists.' : 'That shared build couldn’t be opened.', 'error');
    }
    get().loadBuilds();
    get().loadPayments();
  },

  selectCar(id) {
    if (id !== get().carId && get().catalogue.cars.some((c) => c.id === id)) set({ carId: id, launching: false });
  },
  choose(key, value) {
    const { carId, selections } = get();
    set({ selections: { ...selections, [carId]: { ...selections[carId], [key]: value } } });
  },
  resetSelection() {
    const { carId, selections, catalogue } = get();
    set({ selections: { ...selections, [carId]: { ...catalogue.cars.find((c) => c.id === carId).defaults } } });
  },

  async refreshFigures(carId, signal) {
    const { catalogue, selections } = get();
    const selection = selections[carId];
    const put = (result, source) => set((s) => ({ figures: { ...s.figures, [carId]: { ...result, source } } }));
    try {
      put(await api.preview(carId, selection, signal), 'server');
      set({ serverOnline: true });
    } catch (err) {
      if (signal?.aborted) return;
      set({ serverOnline: false });
      put(estimate(catalogue.cars.find((c) => c.id === carId), catalogue.options, selection), 'browser');
    }
  },

  openCheckout: () => set({ checkout: {}, autoRotate: false, launching: false }),
  openReceipt: (payment) => set({ checkout: { payment } }),
  setDefaultMethod(id) {
    set({ defaultMethod: id });
    try {
      localStorage.setItem(METHOD_KEY, id);
    } catch {
      /* storage blocked: lasts for this visit */
    }
  },
  async loadPayments() {
    if (STANDALONE) return set({ payments: previewPayments() });
    if (get().catalogue.storage === 'browser') return set({ payments: localPayments.list() });
    try {
      set({ payments: await api.listPayments() });
    } catch {
      /* server unavailable: the list stays as it is */
    }
    return undefined;
  },
  /** Returns an error message, or nothing when the payment went through. */
  async pay(body, attempt) {
    let payment;
    if (STANDALONE) {
      const result = previewPay(get().catalogue, body);
      if (result.declined) return result.declined;
      payment = result.payment;
    } else {
      try {
        payment = await api.pay(body, attempt);
        if (payment.receiptPdf) localPayments.add(payment);
      } catch (err) {
        if (err.status === 503) return 'Payments aren’t available right now. Nothing was charged. Try again shortly.';
        if (err.offline) return 'The server didn’t confirm the payment. Check your connection and press Pay again. You won’t be charged twice.';
        return err.message;
      }
    }
    set((s) => ({ checkout: { payment, fresh: true }, payments: [payment, ...s.payments.filter((p) => p.id !== payment.id)] }));
    return undefined;
  },
  async fetchReceipt(payment) {
    if (STANDALONE) return previewReceipt(payment);
    if (!payment.receiptPdf) return api.receipt(payment.id);
    return new Blob([Uint8Array.from(atob(payment.receiptPdf), (c) => c.charCodeAt(0))], { type: 'application/pdf' });
  },

  async loadBuilds() {
    let remote = [];
    try {
      if (get().catalogue.storage !== 'browser') remote = await api.listBuilds();
    } catch {
      /* server unavailable: show local builds only */
    }
    set({ builds: [...localBuilds.list(), ...remote] });
  },
  async saveBuild(name) {
    const { carId, selections, figures, notify } = get();
    const build = { name, carId, selection: selections[carId] };
    const keep = () => {
      const saved = localBuilds.add({ ...build, total: figures[carId]?.price.total, currency: get().catalogue.currency });
      set((s) => ({ builds: [saved, ...s.builds] }));
      notify(`Saved “${saved.name}” in this browser`);
      return true;
    };
    if (get().catalogue.storage === 'browser') return keep();
    try {
      const saved = await api.saveBuild(build);
      set((s) => ({ builds: [saved, ...s.builds] }));
      notify(`Saved “${saved.name}”`);
    } catch (err) {
      if (!err.offline) {
        notify(err.message, 'error');
        return false;
      }
      return keep();
    }
    return true;
  },
  openBuild(build, quiet) {
    const { catalogue, selections, notify } = get();
    if (!catalogue.cars.some((c) => c.id === build.carId)) return notify('That car is no longer in the showroom.', 'error');
    set({
      carId: build.carId,
      launching: false,
      selections: { ...selections, [build.carId]: cleanSelection(catalogue, build.carId, build.selection) },
    });
    if (!quiet) notify(`Opened “${build.name}”`);
  },
  async deleteBuild(build) {
    try {
      if (build.local) localBuilds.remove(build.id);
      else await api.deleteBuild(build.id);
    } catch (err) {
      if (err.status !== 404) return get().notify(`“${build.name}” wasn’t deleted. ${err.message}.`, 'error');
    }
    set((s) => ({ builds: s.builds.filter((b) => b.id !== build.id) }));
    get().notify(`Deleted “${build.name}”`);
  },
  buildLink(build) {
    const url = new URL(location.pathname, location.href);
    if (build.local) url.search = new URLSearchParams({ car: build.carId, ...build.selection });
    else url.searchParams.set('build', build.id);
    return url.href;
  },
}));

export const useCar = () => useStore((s) => s.catalogue.cars.find((c) => c.id === s.carId));
export const useSelection = () => useStore((s) => s.selections[s.carId]);
export const findOption = (options, key, id) => options[OPTION_KEYS[key]].find((o) => o.id === id);
