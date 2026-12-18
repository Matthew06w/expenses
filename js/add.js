// Add / edit an entry: expense, income or transfer.
import { state, acc, cat, trip, tripFor, today, uid, upsertTx, deleteTx, round2 } from './store.js';
import { money, convert, SYM, ratesOn } from './fx.js';
import { esc, icon, on, openSheet, changed, toast, accOptions, curOptions, shortDate } from './ui.js';

let f = null;
let sheet = null;

const liveAccounts = () => state.accounts.filter((a) => !a.archived);
const firstAcc = () => liveAccounts()[0]?.id;
const otherAcc = (id) => liveAccounts().find((a) => a.id !== id)?.id ?? id;
const asText = (n) => (n ? String(round2(n)) : '');

export function openTx(id, preset = {}) {
  if (!liveAccounts().length) { toast('Add an account first'); return; }
  const t = id ? state.tx.find((x) => x.id === id) : null;
  if (id && !t) return;
  if (t) {
    const a = acc(t.account);
    f = {
      id: t.id, type: t.type, account: t.account, to: t.to ?? otherAcc(t.account), date: t.date,
      category: t.category ?? null, note: t.note ?? '', trip: t.trip ?? null,
      payCur: t.orig?.currency ?? a.currency,
      a1: asText(t.orig?.amount ?? Math.abs(t.amount)),
      a2: t.type === 'transfer' ? asText(t.toAmount) : t.orig ? asText(t.amount) : '',
      edited2: true, field: 'a1', tripTouched: true, err: null,
    };
  } else {
    const d = today();
    const tr = tripFor(d);
    const pick = [tr?.account, state.settings.lastAccount, firstAcc()].find((x) => x && acc(x) && !acc(x).archived);
    f = {
      id: null, type: preset.type || 'expense', account: pick, to: otherAcc(pick), date: d,
      category: null, note: '', trip: tr?.id ?? null, payCur: acc(pick).currency,
      a1: '', a2: '', edited2: false, field: 'a1', tripTouched: false, err: null,
    };
  }
  sheet = openSheet(render, { label: t ? 'Edit entry' : 'New entry', tall: true, onClose() { f = null; sheet = null; } });
}

const A = () => acc(f.account);
const cur1 = () => (f.type === 'transfer' ? A().currency : f.payCur);
const cur2 = () => (f.type === 'transfer' ? acc(f.to)?.currency : A().currency);
const needs2 = () => (f.type === 'transfer' ? !!acc(f.to) && acc(f.to).currency !== A().currency : f.payCur !== A().currency);
const v1 = () => parseFloat(f.a1) || 0;
const auto2 = () => (v1() ? round2(convert(v1(), cur1(), cur2())) : 0);
const val2 = () => (f.edited2 && f.a2 !== '' ? parseFloat(f.a2) || 0 : auto2());

function render() {
  if (f.type === 'adjust') return renderAdjust();
  const a = A();
  const D = state.settings.display;
  const c1 = cur1();
  const two = needs2();
  const accounts = state.accounts.filter((x) => !x.archived || x.id === f.account || x.id === f.to);
  const cats = state.categories.filter((c) => c.type === f.type && (!c.archived || c.id === f.category));
  const tr = f.trip ? trip(f.trip) : tripFor(f.date);
  const payCurs = [...new Set([a.currency, ...state.accounts.map((x) => x.currency), 'SGD', 'THB', 'CNY'])];
  const typed = f.a1 || '0';

  let below = '';
  if (two) {
    const label = f.type === 'transfer' ? `Received in ${esc(acc(f.to).name)}` : `Charged to ${esc(a.name)}`;
    below = `<div class="amount2-row">
      <button type="button" class="amount2 ${f.field === 'a2' ? 'is-active' : ''}" data-act="txField" data-f="a2" aria-label="${label}, ${money(val2(), cur2())}. Tap to type the exact amount">
        <span class="amount2-label">${label}</span>
        <span class="amount2-val num">${money(val2(), cur2())}</span>
      </button>
      ${f.edited2 ? `<button type="button" class="btn-text small" data-act="txReset2">Use rate</button>` : `<span class="amount2-hint">at today’s rate</span>`}
    </div>`;
  } else if (c1 !== D && v1()) {
    below = `<p class="approx num">≈ ${money(convert(v1(), c1, D), D)}</p>`;
  } else {
    below = `<p class="approx" aria-hidden="true">&nbsp;</p>`;
  }

  return `
  <div class="sheet-head">
    <button type="button" class="btn-text" data-close>Cancel</button>
    <div class="seg seg-sm" role="group" aria-label="Entry type">
      ${['expense', 'income', 'transfer'].map((ty) => `<button type="button" data-act="txType" data-v="${ty}" aria-pressed="${f.type === ty}">${ty[0].toUpperCase() + ty.slice(1)}</button>`).join('')}
    </div>
    ${f.id ? `<button type="button" class="btn-text danger" data-act="txDelete">Delete</button>` : '<span class="head-spacer"></span>'}
  </div>
  <div class="tx-scroll" data-scroll>
    <div class="amount-block">
      <button type="button" class="amount ${f.field === 'a1' ? 'is-active' : ''} ${typed.length > 8 ? 'is-long' : ''}" data-act="txField" data-f="a1" aria-label="Amount ${typed} ${c1}">
        <span class="amount-cur">${SYM[c1] || c1}</span><span class="amount-val num ${f.a1 ? '' : 'is-empty'}">${esc(typed)}</span><span class="caret" aria-hidden="true"></span>
      </button>
      ${f.type !== 'transfer' ? `<label class="paycur"><span>Paid in</span><select data-change="txPayCur" aria-label="Currency you paid in">${curOptions(f.payCur, payCurs)}</select></label>` : ''}
      ${below}
    </div>

    ${f.type !== 'transfer' ? `
    <div class="cat-grid" role="group" aria-label="Category">
      ${cats.map((c) => `<button type="button" class="cat-chip" data-act="txCat" data-id="${c.id}" aria-pressed="${f.category === c.id}" style="--c:${c.color}">${icon(c.icon)}<span>${esc(c.name)}</span></button>`).join('')}
    </div>` : ''}

    <div class="group">
      <label class="frow"><span>${f.type === 'transfer' ? 'From' : f.type === 'income' ? 'Into' : 'Account'}</span>
        <select data-change="txAcc">${accOptions(accounts, f.account)}</select></label>
      ${f.type === 'transfer' ? `<label class="frow"><span>To</span><select data-change="txTo">${accOptions(accounts, f.to)}</select></label>` : ''}
      <label class="frow"><span>Date</span><input type="date" value="${f.date}" data-change="txDate" required></label>
      <label class="frow"><span>Note</span><input type="text" value="${esc(f.note)}" data-input="txNote" placeholder="${f.type === 'transfer' ? 'Top up' : 'Lunch'}" maxlength="80" enterkeyhint="done" autocomplete="off"></label>
    </div>

    ${f.type === 'expense' && tr ? `<button type="button" class="trip-toggle" data-act="txTrip" aria-pressed="${!!f.trip}">
        <span class="check" aria-hidden="true">${icon('check')}</span>Count towards ${esc(tr.name)}</button>` : ''}
  </div>
  <div class="keypad-wrap">
    ${f.err ? `<p class="form-error" role="alert">${esc(f.err)}</p>` : ''}
    <div class="keypad">
      ${['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'].map((k) => `<button type="button" class="key" data-act="txKey" data-k="${k}" aria-label="${k === 'del' ? 'Delete digit' : k === '.' ? 'Decimal point' : k}">${k === 'del' ? icon('backspace') : k}</button>`).join('')}
    </div>
    <button type="button" class="btn btn-primary btn-block" data-act="txSave">${f.id ? 'Save changes' : 'Save'}</button>
  </div>`;
}

function renderAdjust() {
  const a = A();
  return `
  <div class="sheet-head">
    <button type="button" class="btn-text" data-close>Close</button>
    <h2 class="sheet-title">Balance correction</h2>
    <button type="button" class="btn-text danger" data-act="txDelete">Delete</button>
  </div>
  <div class="form-body">
    <p class="big num">${money(state.tx.find((t) => t.id === f.id)?.amount ?? 0, a.currency, { plus: true })}</p>
    <p class="muted">${esc(a.name)} · ${shortDate(f.date, true)}</p>
    <p class="hint">Recorded when you set this account’s balance to match your bank. It doesn’t count as spending or income.</p>
  </div>`;
}

const redraw = () => sheet?.render();

on('txType', (el) => {
  f.type = el.dataset.v;
  f.category = null;
  f.edited2 = false;
  f.field = 'a1';
  if (f.type === 'transfer') {
    f.payCur = A().currency;
    if (f.to === f.account) f.to = otherAcc(f.account);
  }
  f.err = null;
  redraw();
});
on('txField', (el) => { f.field = el.dataset.f; redraw(); });
on('txKey', (el) => {
  const k = el.dataset.k;
  const fld = f.field;
  if (fld === 'a2' && !f.edited2) { f.a2 = ''; f.edited2 = true; }
  let s = f[fld];
  if (k === 'del') s = s.slice(0, -1);
  else if (k === '.') { if (!s.includes('.')) s = (s || '0') + '.'; }
  else if (s.includes('.') && s.split('.')[1].length >= 2) { /* two decimals max */ }
  else if (s.replace('.', '').length >= 10) { /* long enough */ }
  else s = (s === '0' ? '' : s) + k;
  f[fld] = s;
  f.err = null;
  redraw();
});
on('txReset2', () => { f.edited2 = false; f.a2 = ''; f.field = 'a1'; redraw(); });
on('txPayCur', (el) => { f.payCur = el.value; f.edited2 = false; f.field = 'a1'; redraw(); });
on('txAcc', (el) => {
  f.account = el.value;
  f.payCur = A().currency;
  f.edited2 = false;
  f.field = 'a1';
  if (f.to === f.account) f.to = otherAcc(f.account);
  redraw();
});
on('txTo', (el) => { f.to = el.value; f.edited2 = false; f.field = 'a1'; redraw(); });
on('txDate', (el) => {
  if (!el.value) return;
  f.date = el.value;
  if (!f.tripTouched) f.trip = tripFor(f.date)?.id ?? null;
  redraw();
});
on('txNote', (el) => { f.note = el.value; });
on('txCat', (el) => { f.category = el.dataset.id; f.err = null; redraw(); });
on('txTrip', () => {
  f.tripTouched = true;
  f.trip = f.trip ? null : (tripFor(f.date)?.id ?? null);
  redraw();
});

function fail(msg) { f.err = msg; redraw(); }

on('txSave', () => {
  const n1 = v1();
  if (n1 <= 0) return fail('Enter an amount.');
  if (f.type !== 'transfer' && !f.category) return fail('Choose a category.');
  if (f.type === 'transfer' && f.to === f.account) return fail('Choose two different accounts.');
  const two = needs2();
  const n2 = two ? val2() : n1;
  if (two && !(n2 > 0)) return fail(`Enter the amount in ${cur2()}. No exchange rate is saved for it yet.`);

  const old = f.id ? state.tx.find((x) => x.id === f.id) : null;
  const t = {
    id: f.id || uid(), type: f.type, date: f.date, account: f.account, note: f.note.trim(),
    created: old?.created ?? Date.now(),
    fx: old && old.date === f.date && old.fx ? old.fx : { ...state.rates.rates },
  };
  if (f.type === 'transfer') {
    t.to = f.to;
    t.amount = round2(n1);
    t.toAmount = round2(n2);
  } else {
    t.category = f.category;
    t.amount = round2(n2);
    if (two) t.orig = { amount: round2(n1), currency: f.payCur };
    if (f.type === 'expense' && f.trip) t.trip = f.trip;
  }
  upsertTx(t);
  state.settings.lastAccount = f.account;
  const msg = f.id ? 'Changes saved' : `${t.type === 'transfer' ? 'Transfer' : cat(t.category)?.name ?? 'Entry'} added`;
  sheet.close();
  changed();
  toast(msg);

  // Back-dated entry: swap in that day's exchange rate when we can get it.
  if (state.rates.date && t.date < state.rates.date && (!old || old.date !== t.date)) {
    ratesOn(t.date).then((r) => {
      const x = r && state.tx.find((y) => y.id === t.id);
      if (x) { x.fx = r; changed(); }
    });
  }
});

on('txDelete', () => {
  if (!confirm('Delete this entry? This can’t be undone.')) return;
  deleteTx(f.id);
  sheet.close();
  changed();
  toast('Entry deleted');
});
