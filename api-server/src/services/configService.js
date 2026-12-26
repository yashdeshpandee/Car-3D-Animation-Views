import { ApiError } from '../lib/errors.js';

const RETRY_DELAY_MS = 150;
const CACHE_SIZE = 500;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Client for the FastAPI service.
 * Express -> HTTP POST /v1/process -> FastAPI. Calls time out, retry once on
 * network or 5xx failures, and identical selections are answered from memory.
 */
export function createConfigService({ url, timeoutMs, internalKey, catalogue, fetchImpl = fetch }) {
  const cache = new Map();

  async function call(path, init) {
    return fetchImpl(`${url}${path}`, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  }

  /** Sends a request, retrying once when the service is down or fails. */
  async function post(path, body) {
    const init = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Internal-Key': internalKey },
      body: JSON.stringify(body),
    };
    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt) await sleep(RETRY_DELAY_MS);
      try {
        const response = await call(path, init);
        if (response.status < 500) return response;
      } catch (err) {
        if (attempt === 1) console.warn('[api] configuration service unreachable:', err.cause?.code ?? err.name);
      }
    }
    return null;
  }

  async function process(car, selection) {
    const key = [car.id, selection.paint, selection.finish, selection.wheels, selection.rim, selection.caliper].join('|');
    if (cache.has(key)) return cache.get(key);

    const response = await post('/v1/process', { car, options: catalogue.options, selection });
    if (!response) {
      throw new ApiError(503, 'config_service_unavailable', 'Price and performance figures are temporarily unavailable');
    }
    if (response.status === 422) {
      const body = await response.json().catch(() => ({}));
      const message = typeof body.detail === 'string' ? body.detail : 'The selection is not valid';
      throw new ApiError(422, 'invalid_selection', message, body.field ? { field: body.field } : undefined);
    }
    if (!response.ok) {
      console.error(`[api] configuration service answered ${response.status}; check INTERNAL_API_KEY on both services`);
      throw new ApiError(502, 'config_service_error', 'Price and performance figures are temporarily unavailable');
    }
    const result = await response.json();
    if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value);
    cache.set(key, result);
    return result;
  }

  /** Returns the receipt as PDF bytes. */
  async function receipt(data) {
    const response = await post('/v1/receipt', data);
    if (!response?.ok) {
      if (response) console.error(`[api] receipt request answered ${response.status}`);
      throw new ApiError(503, 'receipt_unavailable', 'The receipt can’t be made right now. Your payment is recorded, so try again shortly');
    }
    return Buffer.from(await response.arrayBuffer());
  }

  async function healthy() {
    try {
      return (await call('/health')).ok;
    } catch {
      return false;
    }
  }
  return { process, receipt, healthy };
}
