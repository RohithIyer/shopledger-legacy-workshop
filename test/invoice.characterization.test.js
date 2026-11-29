var test = require('node:test');
var assert = require('node:assert/strict');

var coupons = require('../lib/coupons');
var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');
var reports = require('../lib/reports');

function billedRiceOrder() {
  return {
    id: 1,
    status: 'completed',
    items: [{ id: 1, name: 'Rice', hsn: '1006', price: 1020, qty: 1 }],
    coupon: 'SAVE10',
    subtotal: 1020,
    discount: 102,
    tax: 45.90,
    total: 963.90
  };
}

function billedTeaOrder() {
  return {
    id: 2,
    status: 'completed',
    items: [{ id: 2, name: 'Tea & spice', sku: 'TEA-1', hsn: '0902', price: 140, qty: 1 }],
    subtotal: 140,
    discount: 0,
    tax: 25.20,
    total: 165.20
  };
}

test('checkout apportions SAVE10 before applying GST to mixed 5%, 12%, and 18% lines', function () {
  var items = [
    { hsn: '1006', price: 640, qty: 1 },
    { hsn: '0405', price: 450, qty: 1 },
    { hsn: '0902', price: 140, qty: 1 }
  ];

  var totals = pricing.computeTotals(items, ' save10 ');

  assert.equal(totals.subtotal, 1230);
  assert.equal(totals.discount, 123);
  assert.equal(totals.taxable, 1107);
  assert.equal(totals.tax, 100.08);
  assert.equal(totals.total, 1207.08);
  assert.deepEqual(totals.lines.map(function (line) {
    return [line.gstPercent, line.discount, line.taxable, line.tax];
  }), [[5, 64, 576, 28.80], [12, 45, 405, 48.60], [18, 14, 126, 22.68]]);
});

test('checkout caps SAVE10 at 150 before applying GST', function () {
  var items = [{ hsn: '1508', price: 1120, qty: 2 }];

  var totals = pricing.computeTotals(items, 'SAVE10');

  assert.equal(totals.subtotal, 2240);
  assert.equal(totals.discount, 150);
  assert.equal(totals.tax, 104.50);
  assert.equal(totals.total, 2194.50);
});

test('checkout applies FLAT50 as a fixed discount before GST', function () {
  var items = [{ hsn: '1006', price: 640, qty: 1 }];

  var totals = pricing.computeTotals(items, 'FLAT50');

  assert.equal(totals.discount, 50);
  assert.equal(totals.tax, 29.50);
  assert.equal(totals.total, 619.50);
});

test('coupon validation rejects unknown, expired, and below-minimum codes', function () {
  var unknown = coupons.validate('unknown', 500);
  var expired = coupons.validate('DIWALI20', 1000);
  var belowMinimum = coupons.validate('SAVE10', 499.99);
  var atMinimum = coupons.validate('SAVE10', 500);

  assert.deepEqual(unknown, { valid: false, error: 'Invalid coupon code: UNKNOWN' });
  assert.deepEqual(expired, { valid: false, error: 'Coupon DIWALI20 has expired' });
  assert.deepEqual(belowMinimum, {
    valid: false,
    error: 'Coupon SAVE10 requires a minimum order subtotal of ₹500'
  });
  assert.equal(atMinimum.valid, true);
  assert.equal(atMinimum.discount, 50);
});

test('checkout rounds line tax to paisa and assigns the odd paisa to CGST', function () {
  var items = [
    { hsn: '1006', price: 0.30, qty: 1 },
    { hsn: '0713', price: 0.20, qty: 1 }
  ];

  var totals = pricing.computeTotals(items, '');

  assert.deepEqual(totals.lines.map(function (line) { return line.tax; }), [0.02, 0.01]);
  assert.equal(totals.discount, 0);
  assert.equal(totals.tax, 0.03);
  assert.equal(totals.cgst, 0.02);
  assert.equal(totals.sgst, 0.01);
  assert.equal(totals.total, 0.53);
});

test('invoice matches a billed 18% order without a coupon', function () {
  var order = billedTeaOrder();

  var figures = invoice.computeInvoiceFigures(order);

  assert.equal(figures.subtotal, 140);
  assert.equal(figures.discount, 0);
  assert.equal(figures.tax, 25.20);
  assert.equal(figures.cgst, 12.60);
  assert.equal(figures.sgst, 12.60);
  assert.equal(figures.total, 165.20);
  assert.equal(figures.rows[0].gstPercent, 18);
  assert.equal(figures.rows[0].lineTax, 25.20);
});

test('invoice renders printable HTML and omits a mismatch notice when the billed total agrees', function () {
  var order = billedTeaOrder();

  var html = invoice.render(order);

  assert.match(html, /Tax Invoice #2/);
  assert.match(html, /Tea &amp; spice/);
  assert.match(html, /<td>Invoice Total<\/td><td class="r">₹165\.20<\/td>/);
  assert.match(html, /Print Invoice/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

test('invoice applies the 5% and 12% HSN rates without a coupon', function () {
  var order = {
    items: [
      { name: 'Rice', hsn: '1006', price: 640, qty: 1 },
      { name: 'Butter', hsn: '0405', price: 450, qty: 1 }
    ],
    subtotal: 1090,
    discount: 0,
    tax: 86,
    total: 1176
  };

  var figures = invoice.computeInvoiceFigures(order);

  assert.deepEqual(figures.rows.map(function (row) {
    return [row.gstPercent, row.lineTax];
  }), [[5, 32], [12, 54]]);
  assert.equal(figures.tax, 86);
  assert.equal(figures.total, 1176);
});

test('invoice applies SAVE10 to the subtotal and then calculates GST', function () {
  var order = billedRiceOrder();

  var figures = invoice.computeInvoiceFigures(order);

  assert.equal(figures.tax, 45.90);
  assert.equal(figures.discount, 102);
  assert.equal(figures.total, 963.90);
});

test('invoice respects the SAVE10 discount cap', function () {
  var order = {
    items: [{ name: 'Oil', hsn: '1508', price: 1120, qty: 2 }],
    coupon: 'SAVE10',
    subtotal: 2240,
    discount: 150,
    tax: 104.50,
    total: 2194.50
  };

  var figures = invoice.computeInvoiceFigures(order);

  assert.equal(figures.discount, 150);
});

test('printed invoice still shows a genuine discrepancy against the billed amount', function () {
  var order = billedRiceOrder();
  order.total = 963.89;

  var html = invoice.render(order);

  assert.match(html, /Accountant Reconciliation Notice/);
  assert.match(html, /computed total \(₹963\.90\)/);
  assert.match(html, /recorded total \(₹963\.89\) by \+₹0\.01/);
});

test('GST audit matches both active invoices and skips cancelled orders', function () {
  var cancelled = billedRiceOrder();
  cancelled.id = 3;
  cancelled.status = 'cancelled';
  var db = { orders: [billedRiceOrder(), billedTeaOrder(), cancelled] };

  var audit = reports.getGstReconciliation(db);

  assert.equal(audit.totalChecked, 2);
  assert.equal(audit.mismatchCount, 0);
  assert.equal(audit.totalDelta, 0);
  assert.deepEqual(audit.rows.map(function (row) {
    return [row.orderId, row.matched, row.ledgerTax, row.invoiceTax, row.delta];
  }), [[1, true, 45.90, 45.90, 0], [2, true, 25.20, 25.20, 0]]);
});
