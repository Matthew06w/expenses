// Sample data for demo mode (open the app with ?demo). Stored under its own key, so real data is never touched.
import { state, save, today } from './store.js';

const day = (offset) => { const d = new Date(); d.setDate(d.getDate() + offset); return today(d); };

export function loadDemo() {
  if (state.tx.length) return;
  const bal = { dbs: 4250, sgsave: 8000, travelcard: 200, alipay: 800, scb: 30000, kbank: 25000 };
  state.accounts.forEach((a) => { a.start = bal[a.id] ?? 0; });
  state.trips = [{ id: 'demo-trip', name: 'Shanghai', start: day(-4), end: day(5), currency: 'SGD', budget: 600, account: 'alipay' }];
  state.budgets = { currency: 'SGD', amounts: { food: 350, transport: 100, necessary: 150, extravagant: 80 } };
  const fx = { ...state.rates.rates };
  let n = 0;
  const add = (offset, type, account, amount, category, note, extra = {}) => {
    state.tx.push({ id: 'demo' + n, type, date: day(offset), account, amount, category, note, created: ++n, fx, ...extra });
  };
  const trip = { trip: 'demo-trip' };
  add(-18, 'expense', 'dbs', 30, 'necessary', 'Phone bill');
  add(-18, 'expense', 'dbs', 12.5, 'food', 'Lunch');
  add(-16, 'expense', 'dbs', 18, 'food', 'Dinner');
  add(-15, 'income', 'scb', 2000, 'family', 'Allowance');
  add(-13, 'expense', 'dbs', 59, 'extravagant', 'Sneakers');
  add(-11, 'expense', 'dbs', 30, 'transport', 'Transit card top up');
  add(-9, 'expense', 'dbs', 42.8, 'food', 'Groceries');
  add(-7, 'transfer', 'dbs', 80, null, 'Alipay top up', { to: 'alipay', toAmount: 410 });
  add(-4, 'expense', 'alipay', 260, 'travel', 'Hotel', trip);
  add(-4, 'expense', 'alipay', 18, 'food', 'Coffee', trip);
  add(-4, 'expense', 'alipay', 32, 'food', 'Noodles', trip);
  add(-3, 'expense', 'alipay', 45, 'food', 'Dinner', trip);
  add(-3, 'expense', 'alipay', 25, 'extravagant', 'Souvenir', trip);
  add(-3, 'expense', 'alipay', 6, 'transport', 'Metro', trip);
  add(-2, 'expense', 'alipay', 22, 'food', 'Dumplings', trip);
  add(-2, 'expense', 'alipay', 54, 'transport', 'Train ticket', trip);
  add(-2, 'expense', 'travelcard', 7.8, 'food', 'Snacks', { ...trip, orig: { amount: 40, currency: 'CNY' } });
  add(-2, 'expense', 'alipay', 28, 'transport', 'Taxi', trip);
  add(-2, 'expense', 'alipay', 68, 'food', 'Hotpot', trip);
  add(-1, 'expense', 'alipay', 35, 'necessary', 'Pharmacy', trip);
  add(-1, 'expense', 'alipay', 20, 'food', 'Breakfast', trip);
  add(0, 'expense', 'alipay', 10, 'food', 'Bubble tea', trip);
  add(0, 'expense', 'alipay', 12, 'food', 'Street food', trip);
  add(-35, 'expense', 'dbs', 300, 'food', 'Food last month');
  add(-35, 'expense', 'dbs', 120, 'necessary', 'Bills last month');
  save();
}
