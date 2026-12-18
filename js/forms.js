// Settings sheets: accounts, balances, budgets, trips, categories.
import { state, acc, cat, trip, uid, balance, setBalance, accountHasTx, today, round2, KINDS, PALETTE } from './store.js';
import { SYM } from './fx.js';
import { CATEGORY_ICONS } from './icons.js';
import { esc, icon, on, openSheet, changed, toast, sheetHead, curOptions, accOptions, parseAmount, accBadge, validLogo } from './ui.js';

let ctx = null; // the open form's sheet + subject

function swatches(selected) {
  return `<fieldset class="swatches"><legend>Colour</legend>
    ${PALETTE.map((c) => `<label class="swatch" style="--c:${c}"><input type="radio" name="color" value="${c}" ${c === selected ? 'checked' : ''}><span class="sr-only">Colour ${c}</span></label>`).join('')}
  </fieldset>`;
}
function amountInput(name, value, cur, label) {
  return `<span class="money-input"><span class="money-sym" aria-hidden="true">${SYM[cur] || cur}</span>
    <input name="${name}" inputmode="decimal" autocomplete="off" value="${value === '' || value == null ? '' : round2(value)}" placeholder="0.00" aria-label="${esc(label)}"></span>`;
}
function setError(form, name, msg) {
  const input = form.querySelector(`[name="${name}"]`);
  const box = form.querySelector(`[data-err="${name}"]`);
  if (input) input.setAttribute('aria-invalid', msg ? 'true' : 'false');
  if (box) box.textContent = msg || '';
  if (msg) input?.focus();
  return !msg;
}

// ---- Account ----
export function openAccount(id) {
  const a = id ? acc(id) : null;
  const locked = a && accountHasTx(a.id);
  ctx = { id, logo: validLogo(a?.logo) ? a.logo : null };
  ctx.sheet = openSheet(() => `
    ${sheetHead(a ? 'Edit account' : 'New account', 'accForm')}
    <form id="accForm" class="form-body" data-submit="accSave" novalidate data-scroll>
      <div class="group">
        <label class="frow"><span>Name</span><input name="name" value="${esc(a?.name ?? '')}" placeholder="e.g. Wise" maxlength="40" required autocomplete="off"></label>
        <label class="frow"><span>Currency</span><select name="currency" ${locked ? 'disabled' : ''}>${curOptions(a?.currency ?? 'SGD')}</select></label>
        <label class="frow"><span>Type</span><select name="kind">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}" ${k === (a?.kind ?? 'bank') ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label class="frow"><span>${a ? 'Current balance' : 'Starting balance'}</span>${amountInput('balance', a ? balance(a.id) : '', a?.currency ?? 'SGD', 'Balance')}</label>
      </div>
      <p class="field-error" data-err="name" role="alert"></p>
      ${locked ? '<p class="hint">The currency can’t change because this account already has entries.</p>' : ''}
      ${a ? '<p class="hint">Changing the balance records a correction, so your past entries stay as they are.</p>' : ''}
      <div class="logo-row">
        <span data-logo-preview>${accBadge({ ...a, logo: ctx.logo }, 'badge-lg')}</span>
        <div class="logo-actions">
          <label class="btn btn-sm">${icon('upload')}Choose logo photo<input type="file" accept="image/*" class="sr-only" data-change="accLogo"></label>
          <button type="button" class="btn-text small danger" data-act="accLogoRemove" ${ctx.logo ? '' : 'hidden'}>Remove logo</button>
        </div>
      </div>
      <p class="hint">Tip: screenshot your bank’s app icon or logo, then choose it here. It’s fitted into a small square.</p>
      ${swatches(a?.color ?? PALETTE[6])}
      ${a ? `<div class="group"><button type="button" class="row-btn ${locked ? '' : 'danger'}" data-act="${locked ? 'accArchive' : 'accDelete'}">
        ${locked ? (a.archived ? 'Show this account again' : 'Hide this account') : 'Delete account'}</button></div>
        ${locked ? '<p class="hint">Hidden accounts keep their history but leave your lists and totals.</p>' : ''}` : ''}
    </form>`, { label: a ? 'Edit account' : 'New account', onClose() { ctx = null; } });
}
on('accSave', (form) => {
  const fd = new FormData(form);
  const name = String(fd.get('name') || '').trim();
  if (!setError(form, 'name', name ? '' : 'Give the account a name.')) return;
  const bal = parseAmount(fd.get('balance'));
  const a = ctx.id ? acc(ctx.id) : null;
  if (a) {
    a.name = name;
    if (!accountHasTx(a.id)) a.currency = fd.get('currency') || a.currency;
    a.kind = fd.get('kind');
    a.color = fd.get('color') || a.color;
    if (ctx.logo) a.logo = ctx.logo;
    else delete a.logo;
    if (Number.isFinite(bal)) setBalance(a.id, bal);
  } else {
    const n = { id: uid(), name, currency: fd.get('currency'), kind: fd.get('kind'), color: fd.get('color') || PALETTE[6], start: Number.isFinite(bal) ? round2(bal) : 0 };
    if (ctx.logo) n.logo = ctx.logo;
    state.accounts.push(n);
  }
  ctx.sheet.close();
  changed();
  toast(a ? 'Account saved' : 'Account added');
});
// Shrink a chosen photo to a 128px square. The whole image is kept, padded with its own corner colour.
async function toLogo(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('unreadable'));
      i.src = url;
    });
    const S = 128;
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, 1, 1, 0, 0, 1, 1);
    const [r, gg, b] = g.getImageData(0, 0, 1, 1).data;
    g.fillStyle = `rgb(${r},${gg},${b})`;
    g.fillRect(0, 0, S, S);
    const k = Math.min(S / img.naturalWidth, S / img.naturalHeight);
    const w = img.naturalWidth * k;
    const h = img.naturalHeight * k;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
    return c.toDataURL('image/jpeg', 0.88);
  } finally {
    URL.revokeObjectURL(url);
  }
}
function showLogo(form) {
  const color = form.querySelector('[name="color"]:checked')?.value;
  const kind = form.querySelector('[name="kind"]')?.value;
  form.querySelector('[data-logo-preview]').innerHTML = accBadge({ logo: ctx.logo, color, kind }, 'badge-lg');
  form.querySelector('[data-act="accLogoRemove"]').hidden = !ctx.logo;
}
on('accLogo', async (el) => {
  const file = el.files?.[0];
  const form = el.closest('form');
  el.value = '';
  if (!file || !ctx) return;
  try {
    ctx.logo = await toLogo(file);
    showLogo(form);
  } catch {
    toast('That photo couldn’t be read. Try a screenshot instead.');
  }
});
on('accLogoRemove', (el) => {
  ctx.logo = null;
  showLogo(el.closest('form'));
});

on('accArchive', () => {
  const a = acc(ctx.id);
  a.archived = !a.archived;
  ctx.sheet.close();
  changed();
  toast(a.archived ? 'Account hidden' : 'Account shown');
});
on('accDelete', () => {
  if (!confirm('Delete this account?')) return;
  state.accounts = state.accounts.filter((x) => x.id !== ctx.id);
  state.trips.forEach((t) => { if (t.account === ctx.id) t.account = null; });
  ctx.sheet.close();
  location.hash = '#/settings';
  changed();
  toast('Account deleted');
});

// ---- All balances at once ----
export function openBalances(ids) {
  const list = (ids ? ids.map(acc) : state.accounts.filter((a) => !a.archived)).filter(Boolean);
  ctx = {};
  ctx.sheet = openSheet(() => `
    ${sheetHead(list.length === 1 ? 'Set balance' : 'Update balances', 'balForm')}
    <form id="balForm" class="form-body" data-submit="balSave" novalidate data-scroll>
      <p class="hint">Type what each bank or wallet app shows right now.</p>
      <div class="group">
        ${list.map((a) => `<label class="frow"><span>${esc(a.name)}</span>${amountInput('b_' + a.id, balance(a.id), a.currency, a.name + ' balance')}</label>`).join('')}
      </div>
    </form>`, { label: 'Update balances', onClose() { ctx = null; } });
}
on('balSave', (form) => {
  const fd = new FormData(form);
  let n = 0;
  for (const [k, v] of fd.entries()) {
    const val = parseAmount(v);
    const id = k.slice(2);
    if (Number.isFinite(val) && round2(val) !== balance(id)) { setBalance(id, val); n++; }
  }
  ctx.sheet.close();
  changed();
  toast(n ? `Updated ${n} balance${n > 1 ? 's' : ''}` : 'No changes');
});

// ---- Budgets ----
export function openBudgets() {
  const b = state.budgets;
  const cats = state.categories.filter((c) => c.type === 'expense' && !c.archived);
  ctx = {};
  ctx.sheet = openSheet(() => `
    ${sheetHead('Monthly budgets', 'budForm')}
    <form id="budForm" class="form-body" data-submit="budSave" novalidate data-scroll>
      <div class="group">
        <label class="frow"><span>Budget currency</span><select name="currency" data-change="budCur">${curOptions(b.currency, ['SGD', 'THB'])}</select></label>
      </div>
      <p class="hint">Leave a category empty for no limit. Home shows a warning at 80% and when you go over.</p>
      <div class="group">
        ${cats.map((c) => `<label class="frow"><span class="frow-label">${icon(c.icon)}${esc(c.name)}</span>${amountInput('c_' + c.id, b.amounts[c.id] || '', b.currency, c.name + ' budget')}</label>`).join('')}
      </div>
    </form>`, { label: 'Monthly budgets', onClose() { ctx = null; } });
}
on('budCur', (el) => {
  el.closest('form').querySelectorAll('.money-sym').forEach((s) => { s.textContent = SYM[el.value]; });
});
on('budSave', (form) => {
  const fd = new FormData(form);
  const amounts = {};
  for (const [k, v] of fd.entries()) {
    if (!k.startsWith('c_')) continue;
    const n = parseAmount(v);
    if (Number.isFinite(n) && n > 0) amounts[k.slice(2)] = round2(n);
  }
  state.budgets = { currency: fd.get('currency'), amounts };
  ctx.sheet.close();
  changed();
  toast('Budgets saved');
});

// ---- Trips ----
export function openTrip(id) {
  const t = id ? trip(id) : null;
  const d = today();
  const accounts = state.accounts.filter((a) => !a.archived || a.id === t?.account);
  ctx = { id };
  ctx.sheet = openSheet(() => `
    ${sheetHead(t ? 'Edit trip' : 'New trip', 'tripForm')}
    <form id="tripForm" class="form-body" data-submit="tripSave" novalidate data-scroll>
      <div class="group">
        <label class="frow"><span>Name</span><input name="name" value="${esc(t?.name ?? '')}" placeholder="e.g. Tokyo" maxlength="40" required autocomplete="off"></label>
        <label class="frow"><span>First day</span><input type="date" name="start" value="${t?.start ?? d}" required></label>
        <label class="frow"><span>Last day</span><input type="date" name="end" value="${t?.end ?? d}" required></label>
      </div>
      <p class="field-error" data-err="name" role="alert"></p>
      <p class="field-error" data-err="end" role="alert"></p>
      <div class="group">
        <label class="frow"><span>Budget currency</span><select name="currency" data-change="budCur">${curOptions(t?.currency ?? 'SGD', ['SGD', 'THB', 'CNY'])}</select></label>
        <label class="frow"><span>Trip budget</span>${amountInput('budget', t?.budget || '', t?.currency ?? 'SGD', 'Trip budget')}</label>
        <label class="frow"><span>Pay from</span><select name="account"><option value="">Last used account</option>${accOptions(accounts, t?.account)}</select></label>
      </div>
      <p class="hint">During the trip, new expenses start on this account and count towards the trip. Untick “Count towards” on any expense that isn’t part of it.</p>
      ${t ? '<div class="group"><button type="button" class="row-btn danger" data-act="tripDelete">Delete trip</button></div><p class="hint">Deleting the trip keeps its expenses.</p>' : ''}
    </form>`, { label: t ? 'Edit trip' : 'New trip', onClose() { ctx = null; } });
}
on('tripSave', (form) => {
  const fd = new FormData(form);
  const name = String(fd.get('name') || '').trim();
  const start = fd.get('start');
  const end = fd.get('end');
  if (!setError(form, 'name', name ? '' : 'Give the trip a name.')) return;
  if (!setError(form, 'end', start && end && end >= start ? '' : 'The last day must be on or after the first day.')) return;
  const budget = parseAmount(fd.get('budget'));
  const data = { name, start, end, currency: fd.get('currency'), budget: Number.isFinite(budget) ? round2(budget) : 0, account: fd.get('account') || null };
  let t = ctx.id ? trip(ctx.id) : null;
  const isNew = !t;
  if (t) Object.assign(t, data);
  else { t = { id: uid(), ...data }; state.trips.push(t); }
  // New trips adopt matching expenses already entered within their dates.
  if (isNew) state.tx.forEach((x) => { if (x.type === 'expense' && !x.trip && x.date >= start && x.date <= end) x.trip = t.id; });
  ctx.sheet.close();
  changed();
  toast(isNew ? 'Trip added' : 'Trip saved');
});
on('tripDelete', () => {
  if (!confirm('Delete this trip? Its expenses stay.')) return;
  state.tx.forEach((x) => { if (x.trip === ctx.id) delete x.trip; });
  state.trips = state.trips.filter((t) => t.id !== ctx.id);
  ctx.sheet.close();
  location.hash = '#/settings';
  changed();
  toast('Trip deleted');
});

// ---- Categories ----
export function openCategory(id, type = 'expense') {
  const c = id ? cat(id) : null;
  const used = c && state.tx.some((t) => t.category === c.id);
  ctx = { id, type: c?.type ?? type };
  ctx.sheet = openSheet(() => `
    ${sheetHead(c ? 'Edit category' : `New ${ctx.type} category`, 'catForm')}
    <form id="catForm" class="form-body" data-submit="catSave" novalidate data-scroll>
      <div class="group">
        <label class="frow"><span>Name</span><input name="name" value="${esc(c?.name ?? '')}" maxlength="24" required autocomplete="off" placeholder="e.g. Coffee"></label>
      </div>
      <p class="field-error" data-err="name" role="alert"></p>
      <fieldset class="icon-pick"><legend>Icon</legend>
        ${CATEGORY_ICONS.map((k) => `<label class="icon-opt"><input type="radio" name="icon" value="${k}" ${k === (c?.icon ?? 'tag') ? 'checked' : ''}><span>${icon(k)}<span class="sr-only">${k}</span></span></label>`).join('')}
      </fieldset>
      ${swatches(c?.color ?? PALETTE[1])}
      ${c ? `<div class="group"><button type="button" class="row-btn ${used ? '' : 'danger'}" data-act="${used ? 'catArchive' : 'catDelete'}">${used ? (c.archived ? 'Show this category again' : 'Hide this category') : 'Delete category'}</button></div>` : ''}
    </form>`, { label: 'Category', onClose() { ctx = null; } });
}
on('catSave', (form) => {
  const fd = new FormData(form);
  const name = String(fd.get('name') || '').trim();
  if (!setError(form, 'name', name ? '' : 'Give the category a name.')) return;
  const data = { name, icon: fd.get('icon') || 'tag', color: fd.get('color') || PALETTE[1] };
  const c = ctx.id ? cat(ctx.id) : null;
  if (c) Object.assign(c, data);
  else state.categories.push({ id: uid(), type: ctx.type, ...data });
  ctx.sheet.close();
  changed();
  toast('Category saved');
});
on('catArchive', () => { const c = cat(ctx.id); c.archived = !c.archived; ctx.sheet.close(); changed(); });
on('catDelete', () => {
  if (!confirm('Delete this category?')) return;
  state.categories = state.categories.filter((c) => c.id !== ctx.id);
  delete state.budgets.amounts[ctx.id];
  ctx.sheet.close();
  changed();
});
