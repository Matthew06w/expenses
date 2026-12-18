# Expenses

An iPhone web app for tracking spending across accounts in SGD, THB and CNY. There's no build step and no server-side data: everything is stored on the phone.

## How it works

- **Every entry is one of three types.** An **Expense** or **Income** belongs to one account. A **Transfer** moves money between two of your accounts and never counts as spending.
- **You type the amount you actually paid.** The account sets the currency. Use "Paid in" for a foreign currency, for example ¥ on the SGD Travel Card. The app estimates the charge, and you can correct it to match your statement.
- **Totals show in SGD or THB.** Tap the switch on Home to change. Rates come from the European Central Bank (via frankfurter.dev) and refresh every 6 hours. Each entry keeps the rate from its own day.
- **Trips** have dates and a budget. During a trip, new expenses start on the trip's account and count towards it.
- **Set balance** records a correction when an account doesn't match your bank app.

## Run it on a computer

```
python -m http.server 8000
```

Then open http://localhost:8000.

## Files

| Path | What it is |
|---|---|
| `index.html` | App page |
| `css/app.css` | All styles (light and dark) |
| `js/store.js` | Data model and saving |
| `js/fx.js` | Currency formatting and exchange rates |
| `js/stats.js` | Monthly, budget and trip totals |
| `js/views.js` | Home, Activity, Insights, Settings, Account and Trip screens |
| `js/add.js` | Add/edit entry sheet |
| `js/forms.js` | Account, balance, budget, trip and category sheets |
| `sw.js` | Offline support. Bump `VERSION` when you add or remove files |
| `tools/make-icons.mjs` | Regenerates the app icons (`node tools/make-icons.mjs`) |

## Things to know

- A Safari tab and the Home Screen app keep **separate** data. Add the app to your Home Screen first, then enter your balances there.
- Use **Settings → Save a backup file** now and then. Saving the file to iCloud Drive keeps a copy off the phone.
