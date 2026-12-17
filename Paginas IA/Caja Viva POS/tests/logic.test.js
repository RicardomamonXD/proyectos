// Pruebas de la lógica de Caja Viva. Ejecutar: node --test tests/
const test = require("node:test");
const assert = require("node:assert/strict");
const CV = require("../js/logic.js");

test("totales con IVA incluido (19 %)", () => {
  const t = CV.totals([{ price: 11900, qty: 1, taxRate: 19 }]);
  assert.equal(t.total, 11900);
  assert.equal(t.subtotal, 10000);
  assert.equal(t.tax, 1900);
  assert.deepEqual(t.taxes, { 19: 1900 });
});

test("totales mezclando tasas y productos exentos", () => {
  const t = CV.totals([{ price: 11900, qty: 2, taxRate: 19 }, { price: 10500, qty: 1, taxRate: 5 }, { price: 3000, qty: 3, taxRate: 0 }]);
  assert.equal(t.total, 23800 + 10500 + 9000);
  assert.equal(t.taxes[19], 3800);
  assert.equal(t.taxes[5], 500);
  assert.equal(t.units, 6);
  assert.equal(t.subtotal + t.tax, t.total);
});

test("descuento porcentual sobre el total", () => {
  const t = CV.totals([{ price: 10000, qty: 2, taxRate: 0 }], { discountPct: 10 });
  assert.equal(t.gross, 20000);
  assert.equal(t.discount, 2000);
  assert.equal(t.total, 18000);
});

test("descuento fuera de rango se limita entre 0 y 100", () => {
  assert.equal(CV.totals([{ price: 5000, qty: 1 }], { discountPct: 150 }).total, 0);
  assert.equal(CV.totals([{ price: 5000, qty: 1 }], { discountPct: -20 }).total, 5000);
});

test("precios sin IVA incluido suman el impuesto", () => {
  const t = CV.totals([{ price: 10000, qty: 1, taxRate: 19 }], { pricesIncludeTax: false });
  assert.equal(t.subtotal, 10000);
  assert.equal(t.tax, 1900);
  assert.equal(t.total, 11900);
});

test("carrito vacío y cantidades inválidas dan cero", () => {
  assert.equal(CV.totals([]).total, 0);
  assert.equal(CV.totals([{ price: "x", qty: -3 }]).total, 0);
});

test("cambio y faltante", () => {
  assert.deepEqual(CV.change(18500, 20000), { change: 1500, missing: 0, ok: true });
  assert.deepEqual(CV.change(18500, 10000), { change: 0, missing: 8500, ok: false });
});

test("billetes sugeridos", () => {
  assert.deepEqual(CV.quickCash(18500), [18500, 20000, 50000, 100000]);
  assert.equal(CV.quickCash(20000)[0], 20000);
});

test("comas como separador de miles (error encontrado en la revisión)", () => {
  assert.equal(CV.parseMoney("3,500"), 3500);
  assert.equal(CV.parseMoney("50,000"), 50000);
  assert.equal(CV.parseMoney("1,250,000"), 1250000);
  assert.equal(CV.parseMoney("3,5"), 3.5);
  assert.equal(CV.parseMoney("2.5"), 2.5);
  assert.equal(CV.parseMoney("-5.000"), -5000);
});

test("descuento en pesos", () => {
  const t = CV.totals([{ price: 10000, qty: 2, taxRate: 0 }], { discountAmount: 3000 });
  assert.equal(t.discount, 3000);
  assert.equal(t.total, 17000);
  assert.equal(CV.totals([{ price: 1000, qty: 1 }], { discountAmount: 5000 }).total, 0);
});

test("cantidades con decimales (venta por peso)", () => {
  const t = CV.totals([{ price: 12000, qty: 0.75, taxRate: 0 }]);
  assert.equal(t.total, 9000);
});

test("leer valores de dinero escritos de varias formas", () => {
  assert.equal(CV.parseMoney("12.500"), 12500);
  assert.equal(CV.parseMoney("$ 1.250.000"), 1250000);
  assert.equal(CV.parseMoney("12500"), 12500);
  assert.equal(CV.parseMoney("12.500,50"), 12500.5);
  assert.equal(CV.parseMoney("abc"), 0);
});

test("consecutivo de factura", () => {
  assert.deepEqual(CV.nextNumber(41, "CV-"), { n: 42, label: "CV-000042" });
  assert.equal(CV.nextNumber(undefined).n, 1);
});

test("control de stock", () => {
  const P = { a: { stock: 2 }, b: { stock: 0, trackStock: false } };
  assert.deepEqual(CV.checkStock(P, [{ productId: "a", qty: 3 }], false), [{ productId: "a", reason: "stock", available: 2 }]);
  assert.deepEqual(CV.checkStock(P, [{ productId: "a", qty: 3 }], true), []);
  assert.deepEqual(CV.checkStock(P, [{ productId: "b", qty: 9 }], false), []);
  assert.equal(CV.checkStock(P, [{ productId: "z", qty: 1 }])[0].reason, "missing");
});

test("cierre de caja: efectivo esperado y diferencia", () => {
  const shift = { id: 1, openingCash: 100000, countedCash: 180000 };
  const sales = [
    { shiftId: 1, total: 50000, payments: [{ method: "cash", amount: 50000 }] },
    { shiftId: 1, total: 40000, payments: [{ method: "card", amount: 40000 }] },
    { shiftId: 1, total: 35000, payments: [{ method: "cash", amount: 20000 }, { method: "transfer", amount: 15000 }] },
    { shiftId: 1, total: 99000, status: "void", payments: [{ method: "cash", amount: 99000 }] },
    { shiftId: 2, total: 70000, payments: [{ method: "cash", amount: 70000 }] }
  ];
  const moves = [{ shiftId: 1, type: "out", amount: 5000 }, { shiftId: 1, type: "in", amount: 10000 }];
  const s = CV.shiftSummary(shift, sales, moves);
  assert.equal(s.sales, 125000);
  assert.equal(s.count, 3);
  assert.equal(s.voided, 1);
  assert.equal(s.expectedCash, 100000 + 70000 + 10000 - 5000);
  assert.equal(s.difference, 180000 - 175000);
});

test("reporte por rango: utilidad, horas y más vendidos", () => {
  const d = Date.UTC(2026, 11, 17, 15, 30); // 10:30 en Bogotá
  const sales = [
    { date: d, total: 11900, gross: 11900, tax: 1900, payments: [{ method: "cash", amount: 11900 }], items: [{ productId: "a", name: "A", price: 11900, qty: 1, taxRate: 19, cost: 6000 }] },
    { date: d + 3600e3, total: 9000, gross: 10000, payments: [{ method: "card", amount: 9000 }], items: [{ productId: "b", name: "B", price: 5000, qty: 2, taxRate: 0, cost: 2000 }] },
    { date: d, total: 50000, status: "void", payments: [], items: [] },
    { date: d - 864e5 * 5, total: 1000, payments: [], items: [] }
  ];
  const r = CV.report(sales, d - 864e5, d + 864e5, "America/Bogota");
  assert.equal(r.total, 20900);
  assert.equal(r.count, 2);
  assert.equal(r.byHour[10], 11900);
  assert.equal(r.byHour[11], 9000);
  assert.equal(r.profit, (10000 - 6000) + (9000 - 4000));
  assert.equal(r.top[0].id, "b");
  assert.equal(r.byMethod.card, 9000);
});

test("CSV con separador ; y comillas", () => {
  const csv = CV.toCSV([["Producto", "Valor"], ['Café "tinto"; grande', 2500]]);
  assert.ok(csv.startsWith("\ufeff"));
  assert.ok(csv.includes('"Café ""tinto""; grande";2500'));
});

test("búsqueda sin tildes y por código exacto", () => {
  const P = [{ name: "Café tinto", code: "7701" }, { name: "Pan", code: "7702" }];
  assert.equal(CV.search(P, "cafe").length, 1);
  assert.equal(CV.search(P, "7702")[0].name, "Pan");
  assert.equal(CV.search(P, "").length, 2);
});

test("stock bajo ignora inactivos y sin control", () => {
  const P = [{ stock: 1, minStock: 5 }, { stock: 1, minStock: 5, active: false }, { stock: 0, minStock: 2, trackStock: false }, { stock: 9, minStock: 5 }];
  assert.equal(CV.lowStock(P).length, 1);
});
