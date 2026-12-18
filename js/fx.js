// Currency formatting, conversion and exchange rates (European Central Bank data via frankfurter.dev).
import { state, save, CURRENCIES } from './store.js';

export const SYM = { SGD: 'S$', THB: '฿', CNY: '¥', USD: 'US$', EUR: '€', JPY: 'JP¥', MYR: 'RM', HKD: 'HK$', KRW: '₩', GBP: '£', AUD: 'A$' };
const nf2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export function money(n, cur, { plus = false, whole = false } = {}) {
  if (!Number.isFinite(n)) return '—';
  const body = (whole ? nf0 : nf2).format(Math.abs(n));
  const sign = n < 0 && Math.abs(n) >= 0.005 ? '−' : plus && n > 0 ? '+' : '';
  return sign + (SYM[cur] ?? cur + ' ') + body;
}

// Rates map: units of each currency per 1 SGD. `fx` is the snapshot stored on an entry.
export function convert(amount, from, to, fx) {
  if (from === to) return amount;
  const r = fx && fx[from] && fx[to] ? fx : state.rates.rates;
  if (!r[from] || !r[to]) return NaN;
  return (amount / r[from]) * r[to];
}

const API = 'https://api.frankfurter.dev/v1/';
const symbols = () => CURRENCIES.filter((c) => c !== 'SGD').join(',');

async function get(path) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(API + path, { signal: ctl.signal, cache: 'no-store' });
    if (!r.ok) throw new Error('Rates request failed: ' + r.status);
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

// Fetch today's rates at most every 6 hours unless forced. Resolves true when rates changed.
export async function refreshRates(force = false) {
  if (!force && Date.now() - (state.rates.fetched || 0) < 6 * 3600e3) return false;
  const j = await get(`latest?base=SGD&symbols=${symbols()}`);
  state.rates = { date: j.date, fetched: Date.now(), rates: { SGD: 1, ...j.rates } };
  save();
  return true;
}

// Rates for a past date (for back-dated entries). Null when offline.
export async function ratesOn(date) {
  if (!state.rates.date || date >= state.rates.date) return { ...state.rates.rates };
  if (state.rateHistory[date]) return { ...state.rateHistory[date] };
  try {
    const j = await get(`${date}?base=SGD&symbols=${symbols()}`);
    const r = { SGD: 1, ...j.rates };
    state.rateHistory[date] = r;
    save();
    return { ...r };
  } catch {
    return null;
  }
}
