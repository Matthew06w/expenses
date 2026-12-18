// Boot, routing and the tab bar.
import { save, DEMO } from './store.js';
import { refreshRates } from './fx.js';
import { icon } from './ui.js';
import * as V from './views.js';

const ROUTES = {
  home: V.home, activity: V.activity, insights: V.insights, settings: V.settings,
  account: V.account, trip: V.tripView, categories: V.categories,
};
const TAB_OF = { home: 'home', account: 'home', trip: 'home', activity: 'activity', insights: 'insights', settings: 'settings', categories: 'settings' };
const TABS = [['home', 'Home', 'home'], ['activity', 'Activity', 'list'], null, ['insights', 'Insights', 'chart'], ['settings', 'Settings', 'sliders']];

function parse() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, q = ''] = h.split('?');
  const [name, id] = path.split('/');
  return { name: ROUTES[name] ? name : 'home', id: id && decodeURIComponent(id), q: new URLSearchParams(q) };
}

const view = document.getElementById('view');
const nav = document.getElementById('tabbar');
nav.innerHTML = TABS.map((t) => (t
  ? `<a href="#/${t[0]}" class="tab" data-tab="${t[0]}">${icon(t[2])}<span>${t[1]}</span></a>`
  : `<button type="button" class="tab-add" data-act="add" aria-label="Add an entry">${icon('plus')}</button>`)).join('');

function render() {
  const r = parse();
  view.innerHTML = ROUTES[r.name](r);
  const active = TAB_OF[r.name];
  nav.querySelectorAll('.tab').forEach((a) => {
    if (a.dataset.tab === active) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
document.addEventListener('rerender', render);

const updateRates = (force) => refreshRates(force).then((changed) => changed && render()).catch(() => {});

if (DEMO) {
  (await import('./demo.js')).loadDemo();
  document.body.classList.add('is-demo');
  document.body.insertAdjacentHTML('afterbegin', '<p class="demo-banner">Demo with sample data. Your real data isn’t affected.</p>');
}
save();
render();
updateRates();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { render(); updateRates(); }
});

navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
