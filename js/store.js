// All app data lives in one object, saved to this device's localStorage.
export const DEMO = typeof location !== 'undefined' && new URLSearchParams(location.search).has('demo');
const KEY = DEMO ? 'expenses-app/demo' : 'expenses-app/v1';

export const CURRENCIES = ['SGD', 'THB', 'CNY', 'USD', 'EUR', 'JPY', 'MYR', 'HKD', 'KRW', 'GBP', 'AUD'];
export const KINDS = { bank: 'Bank account', savings: 'Savings', card: 'Card', wallet: 'E-wallet', cash: 'Cash' };
export const PALETTE = ['#D32F2F', '#E8710A', '#A87900', '#2E7D32', '#00897B', '#0B8A8A', '#1A73E8', '#3949AB', '#6A3FB5', '#C2185B', '#6D4C41', '#5F6B7A'];

const pad = (n) => String(n).padStart(2, '0');
export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export function today(d = new Date()) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
export const monthOf = (date) => date.slice(0, 7);
export function shiftMonth(key, n) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}
export function daysInMonth(key) { const [y, m] = key.split('-').map(Number); return new Date(y, m, 0).getDate(); }
export function parseDate(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
export function daysBetween(a, b) { return Math.round((parseDate(b) - parseDate(a)) / 86400000); }
export { pad };

// Rates are "units of currency per 1 SGD". Replaced by live rates on first launch with a connection.
const DEFAULT_RATES = { SGD: 1, THB: 26.274, CNY: 5.1501 };

function seed() {
  return {
    v: 1,
    settings: { display: 'SGD', lastAccount: 'dbs' },
    accounts: [
      { id: 'dbs', name: 'DBS Main', currency: 'SGD', kind: 'bank', start: 0, color: '#D32F2F' },
      { id: 'sgsave', name: 'SG Savings', currency: 'SGD', kind: 'savings', start: 0, color: '#00897B' },
      { id: 'travelcard', name: 'Travel Card', currency: 'SGD', kind: 'card', start: 0, color: '#6A3FB5' },
      { id: 'alipay', name: 'Alipay', currency: 'CNY', kind: 'wallet', start: 0, color: '#1A73E8' },
      { id: 'scb', name: 'SCB Main', currency: 'THB', kind: 'bank', start: 0, color: '#3949AB' },
      { id: 'kbank', name: 'K-Bank Savings', currency: 'THB', kind: 'savings', start: 0, color: '#2E7D32' },
    ],
    categories: [
      { id: 'food', name: 'Food', type: 'expense', icon: 'food', color: '#E8710A' },
      { id: 'transport', name: 'Transport', type: 'expense', icon: 'transport', color: '#1A73E8' },
      { id: 'travel', name: 'Travel', type: 'expense', icon: 'plane', color: '#0B8A8A' },
      { id: 'necessary', name: 'Necessary', type: 'expense', icon: 'receipt', color: '#5F6B7A' },
      { id: 'extravagant', name: 'Extravagant', type: 'expense', icon: 'sparkles', color: '#C2185B' },
      { id: 'family', name: 'Family', type: 'income', icon: 'gift', color: '#2E7D32' },
      { id: 'salary', name: 'Salary', type: 'income', icon: 'briefcase', color: '#00897B' },
      { id: 'refund', name: 'Refund', type: 'income', icon: 'refund', color: '#6D4C41' },
      { id: 'other-in', name: 'Other', type: 'income', icon: 'coin', color: '#6A3FB5' },
    ],
    budgets: { currency: 'SGD', amounts: {} },
    trips: [],
    tx: [],
    rates: { date: null, fetched: 0, rates: { ...DEFAULT_RATES } },
    rateHistory: {},
  };
}

function migrate(s) {
  const base = seed();
  return {
    ...base,
    ...s,
    settings: { ...base.settings, ...(s.settings || {}) },
    budgets: { ...base.budgets, ...(s.budgets || {}), amounts: { ...(s.budgets?.amounts || {}) } },
    rates: s.rates?.rates ? s.rates : base.rates,
    rateHistory: s.rateHistory || {},
  };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return migrate(JSON.parse(raw));
  } catch (e) {
    console.error('Could not read saved data', e);
  }
  return seed();
}

export let state = load();

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch (e) {
    console.error(e);
    document.dispatchEvent(new CustomEvent('save-failed'));
    return false;
  }
}

export function isValidBackup(s) {
  return !!s && Array.isArray(s.accounts) && Array.isArray(s.tx) && Array.isArray(s.categories);
}
export function replaceState(s) { state = migrate(s); save(); }
export function resetAll() { state = seed(); save(); }

export const acc = (id) => state.accounts.find((a) => a.id === id);
export const cat = (id) => state.categories.find((c) => c.id === id);
export const trip = (id) => state.trips.find((t) => t.id === id);
export const tripFor = (date) => state.trips.find((t) => t.start <= date && date <= t.end);
export const accountHasTx = (id) => state.tx.some((t) => t.account === id || t.to === id);

// Effect of one entry on one account's balance, in that account's currency.
export function effectOn(t, id) {
  let v = 0;
  if (t.account === id) v += t.type === 'income' || t.type === 'adjust' ? t.amount : -t.amount;
  if (t.type === 'transfer' && t.to === id) v += t.toAmount;
  return v;
}

export function balance(id) {
  const a = acc(id);
  if (!a) return 0;
  let b = a.start || 0;
  for (const t of state.tx) b += effectOn(t, id);
  return round2(b);
}

// Make the account show `target`. With no entries yet, this just sets the opening balance;
// otherwise it records a correction so past entries stay untouched.
export function setBalance(id, target) {
  const a = acc(id);
  const delta = round2(target - balance(id));
  if (!a || delta === 0) return;
  if (!accountHasTx(id)) {
    a.start = round2((a.start || 0) + delta);
  } else {
    state.tx.push({ id: uid(), type: 'adjust', account: id, amount: delta, date: today(), note: '', created: Date.now(), fx: { ...state.rates.rates } });
  }
}

export function upsertTx(t) {
  const i = state.tx.findIndex((x) => x.id === t.id);
  if (i >= 0) state.tx[i] = t;
  else state.tx.push(t);
}
export function deleteTx(id) { state.tx = state.tx.filter((t) => t.id !== id); }

export function sortTx(list) {
  return [...list].sort((a, b) => (a.date === b.date ? (b.created || 0) - (a.created || 0) : a.date < b.date ? 1 : -1));
}
