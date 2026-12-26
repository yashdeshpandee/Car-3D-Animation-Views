const BASE = import.meta.env.VITE_API_URL ?? '';
const STANDALONE = import.meta.env.MODE === 'standalone';
const VISITOR_KEY = 'c3d.visitor';

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'offline' } = {}) {
    super(message);
    this.status = status;
    this.code = code;
  }
  /** True when the servers can't be reached, as opposed to refusing the request. */
  get offline() {
    return this.status === 0 || this.status >= 502;
  }
}

export const uuid = () =>
  crypto.randomUUID?.() ??
  '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16));

let sessionVisitor;
function visitorId() {
  try {
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id) localStorage.setItem(VISITOR_KEY, (id = uuid()));
    return id;
  } catch {
    return (sessionVisitor ??= uuid()); // storage blocked: lasts for this visit
  }
}

async function request(path, { method = 'GET', body, signal, timeout = 10000, headers, blob } = {}) {
  if (STANDALONE) throw new ApiError('This preview runs without a server');
  let r;
  try {
    r = await fetch(`${BASE}/api${path}`, {
      method,
      headers: { 'X-Visitor-Id': visitorId(), ...(body && { 'Content-Type': 'application/json' }), ...headers },
      body: body && JSON.stringify(body),
      signal: AbortSignal.any ? AbortSignal.any([AbortSignal.timeout(timeout), ...(signal ? [signal] : [])]) : signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new ApiError('The server can’t be reached');
  }
  if (r.status === 204) return null;
  if (blob && r.ok && r.headers.get('content-type')?.includes('pdf')) return r.blob();
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new ApiError(data?.error?.message ?? 'The server gave an unexpected answer', { status: data?.error ? r.status : r.status >= 500 ? 502 : r.status, code: data?.error?.code });
  if (data === null) throw new ApiError('The server can’t be reached'); // e.g. an HTML page from a static host
  return data;
}

export const api = {
  catalogue: () => request('/cars', { timeout: 2500 }),
  preview: (carId, selection, signal) => request('/configurations/preview', { method: 'POST', body: { carId, selection }, signal }),
  listBuilds: () => request('/configurations').then((r) => r.configurations),
  getBuild: (id) => request(`/configurations/${encodeURIComponent(id)}`, { timeout: 4000 }),
  saveBuild: (build) => request('/configurations', { method: 'POST', body: build }),
  listPayments: () => request('/payments').then((r) => r.payments),
  pay: (body, attempt) => request('/payments', { method: 'POST', body, headers: { 'Idempotency-Key': attempt }, timeout: 30000 }),
  receipt: (id) => request(`/payments/${encodeURIComponent(id)}/receipt.pdf`, { blob: true, timeout: 12000 }),
  deleteBuild: (id) => request(`/configurations/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

/** Payments kept in this browser when the server stores nothing (as on Vercel). The PDF is stored with them. */
const PAYMENTS_KEY = 'c3d.payments';
export const localPayments = {
  list() {
    try {
      const v = JSON.parse(localStorage.getItem(PAYMENTS_KEY) ?? '[]');
      return Array.isArray(v) ? v : [];
    } catch {
      return [];
    }
  },
  add(payment) {
    try {
      localStorage.setItem(PAYMENTS_KEY, JSON.stringify([payment, ...this.list()].slice(0, 10)));
    } catch {
      /* storage blocked or full: the receipt can still be downloaded now */
    }
  },
};

/** Builds kept in this browser when the server is unavailable. */
const LOCAL_KEY = 'c3d.builds';
let memory = [];
export const localBuilds = {
  list() {
    try {
      const v = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? '[]');
      return Array.isArray(v) ? v : [];
    } catch {
      return memory;
    }
  },
  write(list) {
    memory = list;
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(list));
    } catch {
      /* storage blocked: the list lasts until the page closes */
    }
  },
  add(build) {
    const saved = { ...build, id: `local-${uuid()}`, createdAt: new Date().toISOString(), local: true };
    this.write([saved, ...this.list()]);
    return saved;
  },
  remove(id) {
    this.write(this.list().filter((b) => b.id !== id));
  },
};
