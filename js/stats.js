// Totals, converted into a chosen currency using each entry's own saved rate.
import { state, acc, monthOf, today, daysBetween, daysInMonth } from './store.js';
import { convert } from './fx.js';

export function txValue(t, cur) {
  const a = acc(t.account);
  return a ? convert(t.amount, a.currency, cur, t.fx) : 0;
}

export function monthStats(key, cur) {
  const s = { spent: 0, income: 0, byCat: {}, incomeByCat: {}, byDay: {}, byAcc: {}, count: 0 };
  for (const t of state.tx) {
    if (monthOf(t.date) !== key) continue;
    const v = txValue(t, cur);
    if (!Number.isFinite(v)) continue;
    if (t.type === 'expense') {
      s.spent += v;
      s.byCat[t.category] = (s.byCat[t.category] || 0) + v;
      s.byDay[t.date] = (s.byDay[t.date] || 0) + v;
      s.byAcc[t.account] = (s.byAcc[t.account] || 0) + v;
      s.count++;
    } else if (t.type === 'income') {
      s.income += v;
      s.incomeByCat[t.category] = (s.incomeByCat[t.category] || 0) + v;
      s.count++;
    }
  }
  s.net = s.income - s.spent;
  return s;
}

// Days of the month that have happened so far (for per-day averages).
export function daysElapsed(key) {
  const t = today();
  const cur = monthOf(t);
  if (key < cur) return daysInMonth(key);
  if (key > cur) return 0;
  return Number(t.slice(8, 10));
}

export function budgetAmount(catId, cur) {
  const b = state.budgets;
  const v = b.amounts[catId];
  return v ? convert(v, b.currency, cur) : 0;
}
export function totalBudget(cur) {
  return state.categories
    .filter((c) => c.type === 'expense' && !c.archived)
    .reduce((s, c) => s + budgetAmount(c.id, cur), 0);
}

export function tripStats(tr) {
  const s = { spent: 0, byCat: {}, list: [] };
  for (const t of state.tx) {
    if (t.trip !== tr.id || t.type !== 'expense') continue;
    const v = txValue(t, tr.currency);
    if (!Number.isFinite(v)) continue;
    s.spent += v;
    s.byCat[t.category] = (s.byCat[t.category] || 0) + v;
    s.list.push(t);
  }
  const totalDays = daysBetween(tr.start, tr.end) + 1;
  const sinceStart = daysBetween(tr.start, today()) + 1;
  const elapsed = Math.max(0, Math.min(totalDays, sinceStart));
  s.totalDays = totalDays;
  s.elapsed = elapsed;
  s.daysLeft = totalDays - elapsed;
  s.status = sinceStart < 1 ? 'upcoming' : sinceStart > totalDays ? 'done' : 'active';
  s.perDay = elapsed ? s.spent / elapsed : 0;
  s.left = (tr.budget || 0) - s.spent;
  // Count today as still spendable while the trip is running.
  const remainingDays = s.status === 'upcoming' ? totalDays : s.status === 'active' ? s.daysLeft + 1 : 0;
  s.leftPerDay = tr.budget && remainingDays ? s.left / remainingDays : null;
  return s;
}
