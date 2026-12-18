// Small UI toolkit: event delegation, icons, sheets, toasts, shared form snippets.
import { save, state, CURRENCIES, parseDate, today } from './store.js';
import { ICONS, KIND_ICON } from './icons.js';
import { SYM } from './fx.js';

const ACT = {};
export const on = (name, fn) => { ACT[name] = fn; };

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = ACT[el.dataset.act];
  if (fn) { e.preventDefault(); fn(el, e); }
});
document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-change]');
  if (el) ACT[el.dataset.change]?.(el, e);
});
document.addEventListener('input', (e) => {
  const el = e.target.closest('[data-input]');
  if (el) ACT[el.dataset.input]?.(el, e);
});
document.addEventListener('submit', (e) => {
  const form = e.target.closest('form[data-submit]');
  if (form) { e.preventDefault(); ACT[form.dataset.submit]?.(form, e); }
});

export const rerender = () => document.dispatchEvent(new Event('rerender'));
export function changed() { save(); rerender(); }

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
export function icon(name, cls = '') {
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name] || ICONS.tag}</svg>`;
}

export function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 2400);
}
document.addEventListener('save-failed', () => toast('Could not save. Storage may be full.'));

// ---- Sheets (bottom panels) ----
const stack = [];
export function openSheet(render, { label = '', tall = false, onClose } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet-backdrop" data-close></div>
    <div class="sheet${tall ? ' sheet-tall' : ''}" role="dialog" aria-modal="true" aria-label="${esc(label)}" tabindex="-1"></div>`;
  const panel = wrap.querySelector('.sheet');
  const prevFocus = document.activeElement;
  const api = {
    panel,
    render() {
      const scroller = panel.querySelector('[data-scroll]');
      const top = scroller ? scroller.scrollTop : 0;
      panel.innerHTML = render(api);
      const s2 = panel.querySelector('[data-scroll]');
      if (s2) s2.scrollTop = top;
    },
    close() {
      if (api.closed) return;
      api.closed = true;
      wrap.classList.remove('open');
      setTimeout(() => wrap.remove(), 260);
      stack.splice(stack.indexOf(api), 1);
      if (!stack.length) document.body.classList.remove('locked');
      prevFocus?.focus?.({ preventScroll: true });
      onClose?.();
    },
  };
  wrap.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) { e.preventDefault(); api.close(); } });
  document.body.append(wrap);
  document.body.classList.add('locked');
  stack.push(api);
  api.render();
  requestAnimationFrame(() => { wrap.classList.add('open'); panel.focus({ preventScroll: true }); });
  return api;
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && stack.length) stack.at(-1).close(); });

// ---- Shared snippets ----
export function curOptions(selected, list = CURRENCIES) {
  return list.map((c) => `<option value="${c}" ${c === selected ? 'selected' : ''}>${c} (${SYM[c] || c})</option>`).join('');
}
export function accOptions(accounts, selected) {
  return accounts.map((a) => `<option value="${a.id}" ${a.id === selected ? 'selected' : ''}>${esc(a.name)} · ${a.currency}</option>`).join('');
}
export function sheetHead(title, formId, { saveLabel = 'Save' } = {}) {
  return `<div class="sheet-head">
    <button type="button" class="btn-text" data-close>Cancel</button>
    <h2 class="sheet-title">${esc(title)}</h2>
    ${formId ? `<button type="submit" class="btn-text strong" form="${formId}">${saveLabel}</button>` : '<span class="head-spacer"></span>'}
  </div>`;
}
export function parseAmount(v) {
  const n = parseFloat(String(v ?? '').replace(/[,\s]/g, ''));
  return Number.isFinite(n) ? n : NaN;
}

export function monthLabel(key, opts = { month: 'long', year: 'numeric' }) {
  return parseDate(key + '-01').toLocaleDateString('en-GB', opts);
}
export function dayLabel(date) {
  const t = today();
  if (date === t) return 'Today';
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (date === today(y)) return 'Yesterday';
  const d = parseDate(date);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
}
export function shortDate(date, withYear = false) {
  return parseDate(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) });
}
export const displayCur = () => state.settings.display;

// Account icon: the user's own logo photo when set, otherwise a coloured type icon.
const LOGO_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
export const validLogo = (s) => typeof s === 'string' && s.length < 200000 && LOGO_RE.test(s);
export function accBadge(a, size = '') {
  if (validLogo(a?.logo)) return `<span class="badge badge-logo ${size}"><img src="${esc(a.logo)}" alt=""></span>`;
  return `<span class="badge ${size}" style="--c:${esc(a?.color ?? '#5F6B7A')}">${icon(KIND_ICON[a?.kind] || 'wallet')}</span>`;
}
