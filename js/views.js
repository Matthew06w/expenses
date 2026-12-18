// Screens. Each returns HTML for #view.
import { state, acc, cat, trip, tripFor, balance, effectOn, monthOf, today, shiftMonth, daysInMonth, sortTx, pad, KINDS, isValidBackup, replaceState, resetAll } from './store.js';
import { money, convert, SYM, refreshRates } from './fx.js';
import { esc, icon, on, changed, rerender, toast, monthLabel, dayLabel, shortDate } from './ui.js';
import { KIND_ICON } from './icons.js';
import { monthStats, tripStats, txValue, budgetAmount, totalBudget, daysElapsed } from './stats.js';
import { openTx } from './add.js';
import { openAccount, openBalances, openBudgets, openTrip, openCategory } from './forms.js';

const D = () => state.settings.display;
const pct = (a, b) => (b > 0 ? Math.max(0, Math.min(100, (a / b) * 100)) : 0);
const tone = (spent, budget) => (!budget ? '' : spent > budget ? 'is-over' : spent >= budget * 0.8 ? 'is-warn' : '');

// ---------- shared pieces ----------
function topbar({ title, back, right = '', sub = '' }) {
  return `<header class="top">
    ${back ? `<a class="back" href="${back.href}">${icon('back')}<span>${esc(back.label)}</span></a>` : ''}
    <div class="top-row"><h1 class="large-title">${esc(title)}</h1>${right}</div>
    ${sub}
  </header>`;
}
function curToggle() {
  return `<div class="seg seg-ink" role="group" aria-label="Show totals in">
    ${['SGD', 'THB'].map((c) => `<button type="button" data-act="setDisplay" data-v="${c}" aria-pressed="${D() === c}">${c}</button>`).join('')}
  </div>`;
}
function monthNav(key, base) {
  const link = (k) => base(k);
  const isCurrent = key >= monthOf(today());
  return `<div class="month-nav">
    <a class="icon-btn" href="${link(shiftMonth(key, -1))}" aria-label="Previous month">${icon('back')}</a>
    <span class="month-label">${monthLabel(key)}</span>
    ${isCurrent ? `<span class="icon-btn is-disabled" aria-hidden="true">${icon('next')}</span>` : `<a class="icon-btn" href="${link(shiftMonth(key, 1))}" aria-label="Next month">${icon('next')}</a>`}
  </div>`;
}
function meter(value, max, cls = '', label = '') {
  return `<div class="meter ${cls}" role="meter" aria-valuemin="0" aria-valuemax="${Math.round(max)}" aria-valuenow="${Math.round(value)}" aria-label="${esc(label)}"><span style="width:${pct(value, max)}%"></span></div>`;
}
function catBadge(c, fallback = 'tag', color = '#5F6B7A') {
  return `<span class="badge" style="--c:${c?.color ?? color}">${icon(c?.icon ?? fallback)}</span>`;
}

export function txRow(t, { showAccount = true, forAccount = null } = {}) {
  const a = acc(t.account);
  if (!a) return '';
  const Dc = D();
  let badge, title, sub, main, second = '', cls = '';
  if (t.type === 'transfer') {
    const b = acc(t.to);
    badge = `<span class="badge" style="--c:#5F6B7A">${icon('transfer')}</span>`;
    title = t.note || 'Transfer';
    sub = `${a.name} → ${b?.name ?? 'Deleted account'}`;
    if (forAccount === t.to) { main = money(t.toAmount, b.currency, { plus: true }); cls = 'pos'; }
    else if (forAccount === t.account) main = money(-t.amount, a.currency);
    else main = money(t.amount, a.currency);
    if (b && b.currency !== a.currency && !forAccount) second = money(t.toAmount, b.currency);
  } else if (t.type === 'adjust') {
    badge = `<span class="badge" style="--c:#5F6B7A">${icon('adjust')}</span>`;
    title = 'Balance correction';
    sub = a.name;
    main = money(t.amount, a.currency, { plus: true });
  } else {
    const c = cat(t.category);
    badge = catBadge(c);
    title = t.note || c?.name || 'Uncategorised';
    sub = [t.note ? c?.name : null, showAccount ? a.name : null, t.trip ? trip(t.trip)?.name : null].filter(Boolean).join(' · ');
    const sign = t.type === 'income' ? 1 : -1;
    if (t.type === 'income') cls = 'pos';
    if (t.orig) {
      main = money(t.orig.amount, t.orig.currency, { plus: sign > 0 });
      second = money(t.amount, a.currency, { plus: sign > 0 });
    } else {
      main = money(t.amount, a.currency, { plus: sign > 0 });
      if (a.currency !== Dc) second = '≈ ' + money(txValue(t, Dc), Dc);
    }
  }
  return `<button type="button" class="row" data-act="editTx" data-id="${t.id}">
    ${badge}
    <span class="row-main"><span class="row-title">${esc(title)}</span>${sub ? `<span class="row-sub">${esc(sub)}</span>` : ''}</span>
    <span class="row-end"><span class="row-amt num ${cls}">${main}</span>${second ? `<span class="row-sub num">${second}</span>` : ''}</span>
  </button>`;
}

function dayGroups(list, opts) {
  const groups = new Map();
  for (const t of sortTx(list)) {
    if (!groups.has(t.date)) groups.set(t.date, []);
    groups.get(t.date).push(t);
  }
  return [...groups].map(([date, items]) => {
    const spent = items.filter((t) => t.type === 'expense').reduce((s, t) => s + txValue(t, D()), 0);
    return `<section class="day">
      <h3 class="day-head"><span>${dayLabel(date)}</span>${spent ? `<span class="num">${money(spent, D())} spent</span>` : ''}</h3>
      <div class="list">${items.map((t) => txRow(t, opts)).join('')}</div>
    </section>`;
  }).join('');
}

function accountRow(a) {
  const b = balance(a.id);
  const conv = a.currency !== D() ? `<span class="row-sub num">≈ ${money(convert(b, a.currency, D()), D())}</span>` : '';
  return `<a class="row" href="#/account/${a.id}">
    <span class="badge" style="--c:${a.color}">${icon(KIND_ICON[a.kind] || 'wallet')}</span>
    <span class="row-main"><span class="row-title">${esc(a.name)}</span><span class="row-sub">${KINDS[a.kind] || ''} · ${a.currency}</span></span>
    <span class="row-end"><span class="row-amt num ${b < 0 ? 'neg' : ''}">${money(b, a.currency)}</span>${conv}</span>
  </a>`;
}

function rateLine() {
  const r = state.rates;
  const parts = ['THB', 'CNY'].map((c) => `${SYM[c]}${(r.rates[c] ?? 0).toFixed(c === 'THB' ? 2 : 3)}`).join(' · ');
  return `S$1 = ${parts} · ${r.date ? 'rates from ' + shortDate(r.date) : 'approximate rates'}`;
}

// ---------- Home ----------
export function home() {
  const Dc = D();
  const live = state.accounts.filter((a) => !a.archived);
  const total = live.reduce((s, a) => s + convert(balance(a.id), a.currency, Dc), 0);
  const mk = monthOf(today());
  const ms = monthStats(mk, Dc);
  const budget = totalBudget(Dc);
  const daysLeft = daysInMonth(mk) - daysElapsed(mk);
  const tr = tripFor(today()) || state.trips.filter((t) => t.start > today()).sort((a, b) => (a.start < b.start ? -1 : 1))[0];
  const spending = live.filter((a) => a.kind !== 'savings');
  const savings = live.filter((a) => a.kind === 'savings');
  const recent = sortTx(state.tx).slice(0, 6);
  const fresh = !state.tx.length && live.every((a) => !a.start);

  return `
  <header class="top top-home">
    <div class="top-row"><p class="eyebrow">Total money</p>${curToggle()}</div>
    <p class="hero-amount num">${money(total, Dc)}</p>
    <p class="hero-sub num">${rateLine()}</p>
  </header>
  <div class="content">
    ${fresh ? `<section class="card callout">
      <h2>Start with your balances</h2>
      <p>Enter what each account holds today. After that, every entry updates them for you.</p>
      <button type="button" class="btn btn-primary" data-act="openBalances">Enter balances</button>
    </section>` : ''}

    <section class="card">
      <div class="card-head"><h2>${monthLabel(mk, { month: 'long' })}</h2><a class="link" href="#/insights">Insights</a></div>
      <div class="stats">
        <div><p class="stat-label">Spent</p><p class="stat num">${money(ms.spent, Dc)}</p></div>
        <div><p class="stat-label">Income</p><p class="stat num pos">${money(ms.income, Dc)}</p></div>
        <div><p class="stat-label">Left over</p><p class="stat num ${ms.net < 0 ? 'neg' : ''}">${money(ms.net, Dc)}</p></div>
      </div>
      ${budget ? `${meter(ms.spent, budget, tone(ms.spent, budget), 'Monthly budget used')}
        <p class="meter-note ${tone(ms.spent, budget)}">${ms.spent > budget ? `Over budget by ${money(ms.spent - budget, Dc)}` : `${money(budget - ms.spent, Dc)} left of ${money(budget, Dc, { whole: true })}`} · ${daysLeft} day${daysLeft === 1 ? '' : 's'} to go</p>`
        : `<button type="button" class="link-btn" data-act="openBudgets">Set monthly budgets</button>`}
    </section>

    ${tr ? tripCard(tr) : ''}

    <section class="section">
      <div class="section-head"><h2>Accounts</h2><button type="button" class="link-btn" data-act="openBalances">Update balances</button></div>
      <div class="list">${spending.map(accountRow).join('')}</div>
      ${savings.length ? `<h3 class="sub-head">Savings</h3><div class="list">${savings.map(accountRow).join('')}</div>` : ''}
    </section>

    <section class="section">
      <div class="section-head"><h2>Recent</h2>${recent.length ? '<a class="link" href="#/activity">See all</a>' : ''}</div>
      ${recent.length ? `<div class="list">${recent.map((t) => txRow(t)).join('')}</div>`
        : `<div class="empty"><p>Nothing recorded yet.</p><button type="button" class="btn btn-primary" data-act="add">Add an expense</button></div>`}
    </section>
  </div>`;
}

function tripCard(tr, link = true) {
  const s = tripStats(tr);
  const c = tr.currency;
  const status = s.status === 'upcoming' ? `Starts ${shortDate(tr.start)}` : `Day ${s.elapsed} of ${s.totalDays}`;
  const open = link ? `<a class="card trip-card" href="#/trip/${tr.id}">` : '<div class="card trip-card">';
  return `${open}
    <div class="card-head"><h2><span class="h-icon">${icon('plane')}</span>${esc(tr.name)}</h2><span class="muted">${status}</span></div>
    <p class="big num">${money(s.spent, c)}${tr.budget ? ` <span class="muted">of ${money(tr.budget, c, { whole: true })}</span>` : ''}</p>
    ${tr.budget ? meter(s.spent, tr.budget, tone(s.spent, tr.budget), 'Trip budget used') : ''}
    <p class="meter-note ${tone(s.spent, tr.budget)}">${s.elapsed ? `${money(s.perDay, c)}/day so far` : 'No spending yet'}${s.leftPerDay != null ? ` · ${s.leftPerDay >= 0 ? `${money(s.leftPerDay, c)}/day left` : `over by ${money(-s.left, c)}`}` : ''}</p>
  ${link ? '</a>' : '</div>'}`;
}

// ---------- Activity ----------
function activityHref(params) {
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  for (const [k, v] of Object.entries(params)) v ? q.set(k, v) : q.delete(k);
  const s = q.toString();
  return '#/activity' + (s ? '?' + s : '');
}
export function activity(r) {
  const Dc = D();
  const m = r.q.get('m') || monthOf(today());
  const fa = r.q.get('acc') || '';
  const ff = r.q.get('f') || '';
  const ft = r.q.get('trip') || '';
  let list = state.tx.filter((t) => (ft ? t.trip === ft : monthOf(t.date) === m));
  if (fa) list = list.filter((t) => t.account === fa || t.to === fa);
  if (ff) {
    const [k, v] = ff.split(':');
    list = list.filter((t) => (k === 'type' ? t.type === v : t.category === v));
  }
  const spent = list.filter((t) => t.type === 'expense').reduce((s, t) => s + txValue(t, Dc), 0);
  const income = list.filter((t) => t.type === 'income').reduce((s, t) => s + txValue(t, Dc), 0);
  const cats = (type) => state.categories.filter((c) => c.type === type).map((c) => `<option value="cat:${c.id}" ${ff === 'cat:' + c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('');

  const filters = `<div class="filters">
    <label class="pill-select"><span class="sr-only">Account</span><select name="acc" data-change="actFilter">
      <option value="">All accounts</option>
      ${state.accounts.map((a) => `<option value="${a.id}" ${fa === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}
    </select></label>
    <label class="pill-select"><span class="sr-only">Type or category</span><select name="f" data-change="actFilter">
      <option value="">Everything</option>
      <option value="type:expense" ${ff === 'type:expense' ? 'selected' : ''}>Expenses</option>
      <option value="type:income" ${ff === 'type:income' ? 'selected' : ''}>Income</option>
      <option value="type:transfer" ${ff === 'type:transfer' ? 'selected' : ''}>Transfers</option>
      <optgroup label="Expense categories">${cats('expense')}</optgroup>
      <optgroup label="Income categories">${cats('income')}</optgroup>
    </select></label>
    ${state.trips.length ? `<label class="pill-select"><span class="sr-only">Trip</span><select name="trip" data-change="actFilter">
      <option value="">Any trip</option>
      ${state.trips.map((t) => `<option value="${t.id}" ${ft === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}
    </select></label>` : ''}
  </div>`;

  return `
  ${topbar({ title: 'Activity', sub: ft ? `<p class="top-sub">All dates in ${esc(trip(ft)?.name ?? 'trip')}</p>` : monthNav(m, (k) => activityHref({ m: k })) })}
  <div class="content">
    ${filters}
    <p class="summary num">${list.length} entr${list.length === 1 ? 'y' : 'ies'} · ${money(spent, Dc)} spent${income ? ` · ${money(income, Dc)} income` : ''}</p>
    ${list.length ? dayGroups(list) : `<div class="empty"><p>No entries ${ft ? 'for this trip' : 'in ' + monthLabel(m)}${fa || ff ? ' with these filters' : ''}.</p></div>`}
  </div>`;
}
on('actFilter', (el) => {
  history.replaceState(null, '', activityHref({ [el.name]: el.value }));
  rerender();
});

// ---------- Insights ----------
export function insights(r) {
  const Dc = D();
  const m = r.q.get('m') || monthOf(today());
  const ms = monthStats(m, Dc);
  const prev = monthStats(shiftMonth(m, -1), Dc);
  const elapsed = daysElapsed(m);
  const avg = elapsed ? ms.spent / elapsed : 0;

  const expenseCats = state.categories.filter((c) => c.type === 'expense');
  const rows = expenseCats
    .map((c) => ({ c, v: ms.byCat[c.id] || 0, b: c.archived ? 0 : budgetAmount(c.id, Dc) }))
    .filter((x) => x.v > 0 || x.b > 0)
    .sort((a, b) => b.v - a.v);
  const uncategorised = Object.entries(ms.byCat).filter(([id]) => !cat(id)).reduce((s, [, v]) => s + v, 0);
  if (uncategorised) rows.push({ c: { name: 'Uncategorised', icon: 'tag', color: '#5F6B7A' }, v: uncategorised, b: 0 });
  const scale = Math.max(1, ...rows.map((x) => Math.max(x.v, x.b)));

  const catBars = rows.map(({ c, v, b }) => `<div class="bar-row">
      <div class="bar-top"><span class="bar-name">${catBadge(c)}${esc(c.name)}</span><span class="num">${money(v, Dc)}</span></div>
      <div class="bar-track"><span class="bar-fill ${tone(v, b)}" style="width:${pct(v, scale)}%;--c:${c.color}"></span>${b ? `<span class="bar-tick" style="left:${pct(b, scale)}%" aria-hidden="true"></span>` : ''}</div>
      <p class="bar-note ${tone(v, b)}">${ms.spent ? Math.round((v / ms.spent) * 100) + '% of spending' : ''}${b ? ` · ${v > b ? `over by ${money(v - b, Dc)}` : `${money(b - v, Dc)} left of ${money(b, Dc, { whole: true })}`}` : ''}</p>
    </div>`).join('');

  const accRows = Object.entries(ms.byAcc).sort((a, b) => b[1] - a[1]);
  const accMax = Math.max(1, ...accRows.map(([, v]) => v));
  const incRows = Object.entries(ms.incomeByCat).sort((a, b) => b[1] - a[1]);

  return `
  ${topbar({ title: 'Insights', right: '', sub: monthNav(m, (k) => '#/insights?m=' + k) })}
  <div class="content">
    <section class="card">
      <div class="stats">
        <div><p class="stat-label">Spent</p><p class="stat num">${money(ms.spent, Dc)}</p></div>
        <div><p class="stat-label">Income</p><p class="stat num pos">${money(ms.income, Dc)}</p></div>
        <div><p class="stat-label">Left over</p><p class="stat num ${ms.net < 0 ? 'neg' : ''}">${money(ms.net, Dc)}</p></div>
      </div>
      <p class="meter-note">${money(avg, Dc)} a day on average${prev.spent ? ` · ${monthLabel(shiftMonth(m, -1), { month: 'long' })}: ${money(prev.spent, Dc)}` : ''}</p>
    </section>

    <section class="section">
      <div class="section-head"><h2>Where it went</h2><button type="button" class="link-btn" data-act="openBudgets">Budgets</button></div>
      ${rows.length ? `<div class="card bars">${catBars}</div>` : '<div class="empty"><p>No spending this month.</p></div>'}
    </section>

    ${ms.spent ? `<section class="section">
      <div class="section-head"><h2>Day by day</h2></div>
      <div class="card">${dailyChart(ms.byDay, m, avg)}</div>
    </section>` : ''}

    ${accRows.length ? `<section class="section">
      <div class="section-head"><h2>Paid from</h2></div>
      <div class="card bars">${accRows.map(([id, v]) => {
        const a = acc(id);
        return `<div class="bar-row"><div class="bar-top"><span class="bar-name">${esc(a?.name ?? 'Deleted account')}</span><span class="num">${money(v, Dc)}</span></div>
          <div class="bar-track"><span class="bar-fill" style="width:${pct(v, accMax)}%;--c:${a?.color ?? '#5F6B7A'}"></span></div></div>`;
      }).join('')}</div>
    </section>` : ''}

    ${incRows.length ? `<section class="section">
      <div class="section-head"><h2>Income</h2></div>
      <div class="list">${incRows.map(([id, v]) => {
        const c = cat(id);
        return `<div class="row is-static">${catBadge(c, 'coin')}<span class="row-main"><span class="row-title">${esc(c?.name ?? 'Other')}</span></span><span class="row-end"><span class="row-amt num pos">${money(v, Dc, { plus: true })}</span></span></div>`;
      }).join('')}</div>
    </section>` : ''}
  </div>`;
}

function dailyChart(byDay, key, avg) {
  const Dc = D();
  const n = daysInMonth(key);
  const vals = Array.from({ length: n }, (_, i) => byDay[`${key}-${pad(i + 1)}`] || 0);
  const max = Math.max(...vals, avg, 1);
  const H = 100;
  const td = today();
  let peak = 0;
  vals.forEach((v, i) => { if (v > vals[peak]) peak = i; });
  const bars = vals.map((v, i) => {
    const h = v ? Math.max((v / max) * H, 2) : 0;
    const isToday = `${key}-${pad(i + 1)}` === td;
    return `<rect x="${i * 10 + 1.5}" y="${H - h}" width="7" height="${h}" class="${isToday ? 'is-today' : ''}"/>`;
  }).join('');
  const avgY = H - (avg / max) * H;
  const label = `Daily spending in ${monthLabel(key)}. Highest ${money(vals[peak], Dc)} on day ${peak + 1}. Average ${money(avg, Dc)} a day.`;
  const ticks = [1, 8, 15, 22, n].map((d) => `<span style="left:${((d - 0.5) / n) * 100}%">${d}</span>`).join('');
  return `<figure class="daily">
    <svg viewBox="0 0 ${n * 10} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(label)}">
      <line x1="0" x2="${n * 10}" y1="${H}" y2="${H}" class="axis"/>
      ${bars}
      ${avg ? `<line x1="0" x2="${n * 10}" y1="${avgY}" y2="${avgY}" class="avg"/>` : ''}
    </svg>
    <div class="daily-ticks" aria-hidden="true">${ticks}</div>
    <figcaption class="meter-note">Dashed line: average per day. Highest: ${money(vals[peak], Dc)} on ${shortDate(`${key}-${pad(peak + 1)}`)}.</figcaption>
  </figure>`;
}

// ---------- Account ----------
export function account(r) {
  const a = acc(r.id);
  if (!a) return notFound();
  const b = balance(a.id);
  const list = state.tx.filter((t) => t.account === a.id || t.to === a.id);
  const m = monthOf(today());
  const flow = list.filter((t) => monthOf(t.date) === m).reduce((s, t) => s + effectOn(t, a.id), 0);
  return `
  ${topbar({ title: a.name, back: { href: '#/home', label: 'Home' }, sub: `
    <p class="hero-amount num">${money(b, a.currency)}</p>
    <p class="hero-sub num">${a.currency !== D() ? `≈ ${money(convert(b, a.currency, D()), D())} · ` : ''}${money(flow, a.currency, { plus: true })} this month</p>` })}
  <div class="content">
    <div class="actions">
      <button type="button" class="btn" data-act="setBalance" data-id="${a.id}">Set balance</button>
      <button type="button" class="btn" data-act="editAccount" data-id="${a.id}">Edit account</button>
    </div>
    ${list.length ? dayGroups(list.slice(), { showAccount: false, forAccount: a.id }) : '<div class="empty"><p>No entries for this account yet.</p></div>'}
  </div>`;
}

// ---------- Trip ----------
export function tripView(r) {
  const tr = trip(r.id);
  if (!tr) return notFound();
  const s = tripStats(tr);
  const c = tr.currency;
  const rows = Object.entries(s.byCat).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...rows.map(([, v]) => v));
  return `
  ${topbar({ title: tr.name, back: { href: '#/home', label: 'Home' }, sub: `<p class="top-sub">${shortDate(tr.start)} – ${shortDate(tr.end, true)} · ${s.totalDays} days</p>` })}
  <div class="content">
    ${tripCard(tr, false)}
    <div class="actions"><button type="button" class="btn" data-act="editTrip" data-id="${tr.id}">Edit trip</button><a class="btn" href="#/activity?trip=${tr.id}">All entries</a></div>
    ${rows.length ? `<section class="section"><div class="section-head"><h2>By category</h2></div>
      <div class="card bars">${rows.map(([id, v]) => {
        const k = cat(id);
        return `<div class="bar-row"><div class="bar-top"><span class="bar-name">${catBadge(k)}${esc(k?.name ?? 'Uncategorised')}</span><span class="num">${money(v, c)}</span></div>
          <div class="bar-track"><span class="bar-fill" style="width:${pct(v, max)}%;--c:${k?.color ?? '#5F6B7A'}"></span></div></div>`;
      }).join('')}</div></section>` : ''}
    <section class="section"><div class="section-head"><h2>Entries</h2></div>
      ${s.list.length ? dayGroups(s.list) : '<div class="empty"><p>Expenses dated within the trip are added here automatically.</p></div>'}
    </section>
  </div>`;
}

// ---------- Settings ----------
export function settings() {
  const r = state.rates;
  return `
  ${topbar({ title: 'Settings' })}
  <div class="content">
    <section class="section">
      <h2 class="group-title">Show totals in</h2>
      <div class="seg seg-wide" role="group" aria-label="Show totals in">
        ${['SGD', 'THB'].map((c) => `<button type="button" data-act="setDisplay" data-v="${c}" aria-pressed="${D() === c}">${c} (${SYM[c]})</button>`).join('')}
      </div>
    </section>

    <section class="section">
      <h2 class="group-title">Accounts</h2>
      <div class="list">
        ${state.accounts.map((a) => `<button type="button" class="row" data-act="editAccount" data-id="${a.id}">
          <span class="badge" style="--c:${a.color}">${icon(KIND_ICON[a.kind] || 'wallet')}</span>
          <span class="row-main"><span class="row-title">${esc(a.name)}${a.archived ? ' <span class="tag">Hidden</span>' : ''}</span><span class="row-sub">${KINDS[a.kind]} · ${a.currency}</span></span>
          <span class="row-end"><span class="row-amt num">${money(balance(a.id), a.currency)}</span></span>
        </button>`).join('')}
        <button type="button" class="row-btn" data-act="newAccount">${icon('plus')}Add account</button>
        <button type="button" class="row-btn" data-act="openBalances">Update all balances</button>
      </div>
    </section>

    <section class="section">
      <h2 class="group-title">Planning</h2>
      <div class="list">
        <button type="button" class="row" data-act="openBudgets"><span class="row-main"><span class="row-title">Monthly budgets</span><span class="row-sub">${Object.keys(state.budgets.amounts).length ? `${money(totalBudget(state.budgets.currency), state.budgets.currency, { whole: true })} a month` : 'Not set'}</span></span>${icon('next', 'chev')}</button>
        <a class="row" href="#/categories"><span class="row-main"><span class="row-title">Categories</span><span class="row-sub">${state.categories.filter((c) => !c.archived).length} in use</span></span>${icon('next', 'chev')}</a>
      </div>
    </section>

    <section class="section">
      <h2 class="group-title">Trips</h2>
      <div class="list">
        ${[...state.trips].sort((a, b) => (a.start < b.start ? 1 : -1)).map((t) => `<a class="row" href="#/trip/${t.id}">
          <span class="badge" style="--c:#0B8A8A">${icon('plane')}</span>
          <span class="row-main"><span class="row-title">${esc(t.name)}</span><span class="row-sub">${shortDate(t.start)} – ${shortDate(t.end, true)}</span></span>
          <span class="row-end"><span class="row-amt num">${money(tripStats(t).spent, t.currency)}</span></span>
        </a>`).join('')}
        <button type="button" class="row-btn" data-act="newTrip">${icon('plus')}Add trip</button>
      </div>
    </section>

    <section class="section">
      <h2 class="group-title">Exchange rates</h2>
      <div class="list">
        <div class="row is-static"><span class="row-main"><span class="row-title num">${rateLine()}</span><span class="row-sub">Each entry keeps the rate from its own day.</span></span></div>
        <button type="button" class="row-btn" data-act="refreshRates">${icon('refresh')}Refresh rates now</button>
      </div>
    </section>

    <section class="section">
      <h2 class="group-title">Backup</h2>
      <div class="list">
        <button type="button" class="row-btn" data-act="exportJson">${icon('download')}Save a backup file</button>
        <button type="button" class="row-btn" data-act="exportCsv">${icon('download')}Export for Google Sheets (CSV)</button>
        <button type="button" class="row-btn" data-act="restore">${icon('upload')}Restore from backup</button>
      </div>
      <input type="file" id="restoreInput" accept="application/json,.json" hidden data-change="restoreFile">
      <p class="hint">Your data is stored only on this iPhone. Save a backup to Files or iCloud Drive now and then.</p>
    </section>

    <section class="section">
      <div class="list"><button type="button" class="row-btn danger" data-act="eraseAll">Erase all data</button></div>
      <p class="hint center">Expenses · version 1.0</p>
    </section>
  </div>`;
}

export function categories() {
  const block = (type, title) => `<section class="section">
    <h2 class="group-title">${title}</h2>
    <div class="list">
      ${state.categories.filter((c) => c.type === type).map((c) => `<button type="button" class="row" data-act="editCategory" data-id="${c.id}">
        ${catBadge(c)}<span class="row-main"><span class="row-title">${esc(c.name)}${c.archived ? ' <span class="tag">Hidden</span>' : ''}</span></span>${icon('next', 'chev')}
      </button>`).join('')}
      <button type="button" class="row-btn" data-act="newCategory" data-type="${type}">${icon('plus')}Add ${type} category</button>
    </div>
  </section>`;
  return `${topbar({ title: 'Categories', back: { href: '#/settings', label: 'Settings' } })}
  <div class="content">${block('expense', 'Expenses')}${block('income', 'Income')}</div>`;
}

export function notFound() {
  return `${topbar({ title: 'Not found', back: { href: '#/home', label: 'Home' } })}<div class="content"><div class="empty"><p>This page no longer exists.</p></div></div>`;
}

// ---------- actions ----------
on('add', () => openTx());
on('editTx', (el) => openTx(el.dataset.id));
on('setDisplay', (el) => { state.settings.display = el.dataset.v; changed(); });
on('openBalances', () => openBalances());
on('setBalance', (el) => openBalances([el.dataset.id]));
on('openBudgets', () => openBudgets());
on('editAccount', (el) => openAccount(el.dataset.id));
on('newAccount', () => openAccount());
on('newTrip', () => openTrip());
on('editTrip', (el) => openTrip(el.dataset.id));
on('newCategory', (el) => openCategory(null, el.dataset.type));
on('editCategory', (el) => openCategory(el.dataset.id));
on('refreshRates', async (el) => {
  el.disabled = true;
  try {
    await refreshRates(true);
    toast('Rates updated');
  } catch {
    toast('Couldn’t reach the rates service. Check your connection.');
  }
  rerender();
});

async function shareFile(name, text, type) {
  const file = new File([text], name, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
on('exportJson', () => shareFile(`expenses-backup-${today()}.json`, JSON.stringify(state, null, 1), 'application/json'));
on('exportCsv', () => {
  const cell = (v) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = ['date', 'type', 'category', 'note', 'account', 'currency', 'amount', 'paid_amount', 'paid_currency', 'to_account', 'to_currency', 'to_amount', 'trip', 'amount_SGD', 'amount_THB'];
  const lines = sortTx(state.tx).reverse().map((t) => {
    const a = acc(t.account);
    const b = acc(t.to);
    const signed = t.type === 'expense' || t.type === 'transfer' ? -t.amount : t.amount;
    return [t.date, t.type, cat(t.category)?.name, t.note, a?.name, a?.currency, signed, t.orig?.amount, t.orig?.currency, b?.name, b?.currency, t.toAmount,
      trip(t.trip)?.name, a ? convert(signed, a.currency, 'SGD', t.fx).toFixed(2) : '', a ? convert(signed, a.currency, 'THB', t.fx).toFixed(2) : ''].map(cell).join(',');
  });
  shareFile(`expenses-${today()}.csv`, [head.join(','), ...lines].join('\n'), 'text/csv');
});
on('restore', () => document.getElementById('restoreInput').click());
on('restoreFile', async (el) => {
  const file = el.files?.[0];
  el.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!isValidBackup(data)) throw new Error('Not a backup');
    if (!confirm(`Replace everything on this phone with the backup (${data.tx.length} entries)?`)) return;
    replaceState(data);
    changed();
    toast('Backup restored');
  } catch {
    toast('That file isn’t an Expenses backup.');
  }
});
on('eraseAll', () => {
  if (!confirm('Erase all accounts, entries, trips and budgets on this phone? Save a backup first if you might need them.')) return;
  resetAll();
  location.hash = '#/home';
  changed();
  toast('All data erased');
});
