/* Caja Viva · lógica pura (sin DOM). Se usa en el navegador (window.CV) y en las pruebas de Node. */
(function (root) {
  "use strict";

  const round = (n, d = 0) => { const f = Math.pow(10, d); return Math.round((n + Number.EPSILON) * f) / f; };

  function money(n, s) {
    s = s || {};
    return new Intl.NumberFormat(s.locale || "es-CO", {
      style: "currency", currency: s.currency || "COP",
      minimumFractionDigits: s.decimals || 0, maximumFractionDigits: s.decimals || 0
    }).format(n || 0);
  }

  /* Convierte texto en número. Pensado para pesos: "50,000", "50.000" y "1.250.000" son miles;
     "12.500,50" y "3,5" llevan decimales. Devuelve 0 si no hay número. */
  function parseMoney(str) {
    if (typeof str === "number") return isFinite(str) ? str : 0;
    let s = String(str || "").trim().replace(/[^\d,.-]/g, "");
    if (!s) return 0;
    const neg = s.startsWith("-"); s = s.replace(/-/g, "");
    if (/^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, "");           // separadores de miles
    else {
      const lc = s.lastIndexOf(","), ld = s.lastIndexOf(".");
      const dec = Math.max(lc, ld);
      if (dec > -1) s = s.slice(0, dec).replace(/[.,]/g, "") + "." + s.slice(dec + 1).replace(/[.,]/g, "");
    }
    const n = parseFloat(s);
    return isFinite(n) ? (neg ? -n : n) : 0;
  }

  /*
   * Totales de una venta.
   * items: [{ price, qty, taxRate }]   price = precio unitario de venta
   * opts:  { pricesIncludeTax=true, discountPct=0, decimals=0 }
   * Devuelve { gross, discount, subtotal, taxes: {tasa: valor}, tax, total, units }
   */
  function totals(items, opts) {
    opts = Object.assign({ pricesIncludeTax: true, discountPct: 0, discountAmount: 0, decimals: 0 }, opts || {});
    let pct = Math.min(Math.max(+opts.discountPct || 0, 0), 100) / 100;
    if (+opts.discountAmount > 0) {          // descuento en dinero: se reparte como porcentaje del bruto
      const g = (items || []).reduce((a, it) => a + Math.max(0, +it.price || 0) * Math.max(0, +it.qty || 0), 0);
      pct = g ? Math.min(+opts.discountAmount, g) / g : 0;
    }
    let gross = 0, subtotal = 0, units = 0;
    const taxes = {};
    for (const it of items || []) {
      const qty = Math.max(0, +it.qty || 0), price = Math.max(0, +it.price || 0), rate = Math.max(0, +it.taxRate || 0);
      const lineGross = price * qty;
      const afterDisc = lineGross * (1 - pct);
      let base, tax;
      if (opts.pricesIncludeTax) { base = afterDisc / (1 + rate / 100); tax = afterDisc - base; }
      else { base = afterDisc; tax = afterDisc * rate / 100; }
      gross += lineGross; subtotal += base; units += qty;
      if (rate > 0) taxes[rate] = (taxes[rate] || 0) + tax;
    }
    const d = opts.decimals;
    const tax = Object.values(taxes).reduce((a, b) => a + b, 0);
    const total = round(subtotal + tax, d);
    const discount = round(gross - (opts.pricesIncludeTax ? total : subtotal), d);
    for (const k in taxes) taxes[k] = round(taxes[k], d);
    return { gross: round(gross, d), discount: opts.pricesIncludeTax ? discount : round(gross * pct, d), subtotal: round(total - round(tax, d), d), taxes, tax: round(tax, d), total, units };
  }

  function change(total, paid) {
    const t = +total || 0, p = +paid || 0;
    return { change: Math.max(0, p - t), missing: Math.max(0, t - p), ok: p >= t };
  }

  /* Billetes sugeridos para cobrar en efectivo (Colombia por defecto). */
  function quickCash(total, notes) {
    notes = notes || [2000, 5000, 10000, 20000, 50000, 100000];
    const out = [total];
    for (const n of notes) { const v = Math.ceil(total / n) * n; if (v > total && !out.includes(v)) out.push(v); }
    return out.slice(0, 5);
  }

  function nextNumber(last, prefix) {
    const n = (+last || 0) + 1;
    return { n, label: (prefix || "") + String(n).padStart(6, "0") };
  }

  /* Revisa si hay stock suficiente. products: {id: {stock, trackStock}} */
  function checkStock(products, items, allowNegative) {
    const problems = [];
    for (const it of items) {
      const p = products[it.productId];
      if (!p) { problems.push({ productId: it.productId, reason: "missing" }); continue; }
      if (p.trackStock !== false && !allowNegative && p.stock < it.qty) problems.push({ productId: it.productId, reason: "stock", available: p.stock });
    }
    return problems;
  }

  /* Resumen del turno de caja. */
  function shiftSummary(shift, sales, moves) {
    const s = { sales: 0, count: 0, byMethod: {}, voided: 0, cashIn: 0, cashOut: 0 };
    for (const v of sales || []) {
      if (v.shiftId !== shift.id) continue;
      if (v.status === "void") { s.voided++; continue; }
      s.sales += v.total; s.count++;
      for (const p of v.payments || []) s.byMethod[p.method] = (s.byMethod[p.method] || 0) + p.amount;
    }
    for (const m of moves || []) {
      if (m.shiftId !== shift.id) continue;
      if (m.type === "in") s.cashIn += m.amount; else if (m.type === "out") s.cashOut += m.amount;
    }
    s.expectedCash = (shift.openingCash || 0) + (s.byMethod.cash || 0) + s.cashIn - s.cashOut;
    if (shift.countedCash != null) s.difference = shift.countedCash - s.expectedCash;
    return s;
  }

  /* Reporte por rango [from, to] (timestamps en ms). */
  function report(sales, from, to, tz) {
    const r = { total: 0, count: 0, profit: 0, tax: 0, units: 0, byMethod: {}, byHour: Array(24).fill(0), byDay: {}, products: {} };
    const fmtHour = new Intl.DateTimeFormat("en-US", { hour: "2-digit", hour12: false, timeZone: tz || undefined });
    const fmtDay = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: tz || undefined });
    for (const v of sales || []) {
      if (v.status === "void" || v.date < from || v.date > to) continue;
      r.total += v.total; r.count++; r.tax += v.tax || 0;
      for (const p of v.payments || []) r.byMethod[p.method] = (r.byMethod[p.method] || 0) + p.amount;
      const h = +fmtHour.format(new Date(v.date)) % 24; r.byHour[h] += v.total;
      const d = fmtDay.format(new Date(v.date)); r.byDay[d] = (r.byDay[d] || 0) + v.total;
      const factor = v.gross ? v.total / v.gross : 1; // reparte el descuento
      for (const it of v.items) {
        const revenue = it.price * it.qty * factor, net = revenue / (1 + (it.taxRate || 0) / 100);
        const cost = (it.cost || 0) * it.qty;
        r.profit += net - cost; r.units += it.qty;
        const k = it.productId;
        if (!r.products[k]) r.products[k] = { name: it.name, qty: 0, revenue: 0 };
        r.products[k].qty += it.qty; r.products[k].revenue += revenue;
      }
    }
    r.avg = r.count ? r.total / r.count : 0;
    r.top = Object.entries(r.products).map(([id, v]) => Object.assign({ id }, v)).sort((a, b) => b.qty - a.qty);
    r.profit = Math.round(r.profit);
    return r;
  }

  function toCSV(rows) {
    const q = v => { const s = v == null ? "" : String(v); return /[";\n,]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return "\ufeff" + rows.map(r => r.map(q).join(";")).join("\r\n");
  }

  function lowStock(products) {
    return (products || []).filter(p => p.active !== false && p.trackStock !== false && p.stock <= (p.minStock || 0));
  }

  /* Busca por nombre, categoría o código exacto. */
  function search(products, q) {
    q = String(q || "").trim().toLowerCase();
    if (!q) return products;
    const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const nq = norm(q);
    return products.filter(p => p.code === q || norm(p.name).includes(nq) || norm(p.code).includes(nq));
  }

  const api = { round, money, parseMoney, totals, change, quickCash, nextNumber, checkStock, shiftSummary, report, toCSV, lowStock, search };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CV = api;
})(typeof window !== "undefined" ? window : globalThis);
