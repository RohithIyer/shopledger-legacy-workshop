# ShopLedger

ShopLedger serves a retail and wholesale order desk with a product catalog, stock reservations, Khata credit, coupon pricing, printable GST invoices, and reconciliation reports. It uses CommonJS Node.js, Express 4, body-parser, plain HTML/CSS/browser JavaScript, and a local JSON store.

## Module map

- `server.js` serves `public/`, mounts the four `routes/` modules at `/api`, and handles `GET /orders/:id/invoice`.
- `public/js/app.js` manages browser state and calls the JSON endpoints with XMLHttpRequest.
- `lib/pricing.js`, `lib/coupons.js`, and `lib/tax.js` implement checkout totals, discounts, and GST.
- `lib/invoice.js` renders printable invoices. `lib/reports.js` compares invoice figures with billed order records.
- `lib/orders.js`, `lib/inventory.js`, `lib/ledger.js`, and `lib/dates.js` handle orders, stock, Khata, and date operations.
- `config.js` holds business settings. `lib/store.js` reads and writes the tracked database, `data/db.json`.
- See [docs/architecture.svg](docs/architecture.svg) for the module relationships and checkout flow.

## Development commands

Use Node.js 22 or newer for the workshop.

- `npm install` installs the existing dependencies when needed. Obtain approval before installing.
- `npm start` runs the existing `node server.js` script. The default port is 3000. Obtain approval before starting a local server.
- `node --test` runs the new CommonJS tests in `test/` using `node:test` and `node:assert/strict`.
- The existing `npm test` script is a placeholder that exits with status 1. Use `node --test` for verification.

## Change and data safety

- Write and run characterization tests before changing existing behavior. Use a failing regression test to demonstrate the ticket before implementing the fix.
- Make the smallest correct change in the modules required by the selected ticket. Preserve unrelated behavior and add no dependencies.
- Automated tests must never read or write `data/db.json`. Give each test a fresh in-memory fixture.
- For application-level reproduction, use an isolated project copy with an independent database fixture. Verify its store path resolves inside that copy, and check the original database hash before and after each major checkpoint.
- Review the diff and run the complete test suite before committing. Do not commit database changes, the installation-generated `package-lock.json`, `node_modules/`, or temporary reproduction files.
