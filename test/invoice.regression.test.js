var test = require('node:test');
var assert = require('node:assert/strict');

var invoice = require('../lib/invoice');
var reports = require('../lib/reports');

function billedSave10Order() {
  return {
    id: 1,
    items: [
      { name: 'Rice', sku: 'RICE', hsn: '1006', price: 640, qty: 1 },
      { name: 'Oil', sku: 'OIL', hsn: '1512', price: 190, qty: 2 }
    ],
    coupon: 'SAVE10',
    subtotal: 1020,
    discount: 102,
    tax: 45.90,
    total: 963.90
  };
}

test('invoice applies SAVE10 before GST and matches the billed total', function () {
  var order = billedSave10Order();

  var figures = invoice.computeInvoiceFigures(order);
  var html = invoice.render(order);

  assert.equal(figures.subtotal, 1020);
  assert.equal(figures.discount, 102);
  assert.equal(figures.tax, 45.90);
  assert.equal(figures.total, 963.90);
  assert.deepEqual(figures.rows.map(function (row) {
    return [row.sku, row.hsn, row.gstPercent, row.lineTax];
  }), [['RICE', '1006', 5, 28.80], ['OIL', '1512', 5, 17.10]]);
  assert.match(html, /<td>Invoice Total<\/td><td class="r">₹963\.90<\/td>/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

test('invoice honors the SAVE10 cap in both discount and taxable amount', function () {
  var order = {
    items: [{ name: 'Groundnut oil', hsn: '1508', price: 1120, qty: 2 }],
    coupon: 'SAVE10',
    subtotal: 2240,
    discount: 150,
    tax: 104.50,
    total: 2194.50
  };

  var figures = invoice.computeInvoiceFigures(order);

  assert.equal(figures.discount, 150);
  assert.equal(figures.rows[0].lineTax, 104.50);
  assert.equal(figures.tax, 104.50);
  assert.equal(figures.total, 2194.50);
});

test('invoice allocates FLAT50 before taxing a mixed-slab order', function () {
  var order = {
    items: [
      { name: 'Rice', hsn: '1006', price: 200, qty: 1 },
      { name: 'Butter', hsn: '0405', price: 100, qty: 1 },
      { name: 'Tea', hsn: '0902', price: 200, qty: 1 }
    ],
    coupon: 'FLAT50',
    subtotal: 500,
    discount: 50,
    tax: 52.20,
    total: 502.20
  };

  var figures = invoice.computeInvoiceFigures(order);

  assert.deepEqual(figures.rows.map(function (row) {
    return [row.gstPercent, row.lineTax];
  }), [[5, 9], [12, 10.80], [18, 32.40]]);
  assert.equal(figures.discount, 50);
  assert.equal(figures.tax, 52.20);
  assert.equal(figures.total, 502.20);
});

test('invoice follows checkout paisa rounding and the CGST and SGST split without a coupon', function () {
  var order = {
    items: [
      { name: 'Rice', hsn: '1006', price: 0.30, qty: 1 },
      { name: 'Dal', hsn: '0713', price: 0.20, qty: 1 }
    ],
    subtotal: 0.50,
    discount: 0,
    tax: 0.03,
    total: 0.53
  };

  var figures = invoice.computeInvoiceFigures(order);

  assert.deepEqual(figures.rows.map(function (row) { return row.lineTax; }), [0.02, 0.01]);
  assert.equal(figures.tax, 0.03);
  assert.equal(figures.cgst, 0.02);
  assert.equal(figures.sgst, 0.01);
  assert.equal(figures.total, 0.53);
});

test('GST audit matches the corrected invoice and retains a genuine stored GST discrepancy', function () {
  var current = billedSave10Order();
  var historical = billedSave10Order();
  historical.id = 2;
  historical.tax = 45.89;
  var db = { orders: [current, historical] };

  var audit = reports.getGstReconciliation(db);

  assert.equal(audit.totalChecked, 2);
  assert.equal(audit.mismatchCount, 1);
  assert.deepEqual(audit.rows.map(function (row) {
    return [row.matched, row.ledgerTax, row.invoiceTax, row.delta];
  }), [[true, 45.90, 45.90, 0], [false, 45.89, 45.90, 0]]);
  assert.equal(historical.tax, 45.89);
});
