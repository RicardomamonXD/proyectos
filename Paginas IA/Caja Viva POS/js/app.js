/* Caja Viva · interfaz */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const S = {            // estado en memoria
    settings: null, categories: [], products: [], shift: null,
    cart: [], discountPct: 0, cat: "all", q: "", view: "vender"
  };
  const VIEWS = {};
  const money = n => CV.money(n, S.settings);
  const byId = id => S.products.find(p => p.id === id);
  const catOf = id => S.categories.find(c => c.id === id) || { name: "Sin categoría", color: "#a9b2ca" };
  const initials = name => { const w = String(name).trim().split(/\s+/).filter(x => !/^(de|del|la|el|y|x|con|para|\d.*)$/i.test(x)); return (w.length > 1 ? w[0][0] + w[1][0] : (w[0] || "?").slice(0, 2)).toUpperCase(); };
  const ICON = {
    cash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/></svg>',
    card: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/></svg>',
    transfer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 8h14l-4-4M20 16H6l4 4"/></svg>'
  };

  /* ---------- utilidades de interfaz ---------- */
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(t._t); t._t = setTimeout(() => (t.hidden = true), 2800); }
  const dlg = $("#dlg");
  function openDialog(html, onReady) {
    // Cada diálogo vive en su propio contenedor: así sus eventos no se acumulan entre aperturas.
    dlg.innerHTML = `<div class="dlg-root">${html}</div>`;
    if (!dlg.open) dlg.showModal();
    onReady && onReady(dlg.firstElementChild);
    const f = dlg.querySelector("[autofocus]") || dlg.querySelector("input,select,button");
    f && f.focus();
  }
  function closeDialog() { if (dlg.open) dlg.close(); }
  dlg.addEventListener("click", e => { if (e.target === dlg) closeDialog(); if (e.target.closest("[data-close]")) closeDialog(); });

  /* ---------- datos ---------- */
  async function loadAll() {
    const saved = await CVDB.getMeta("settings", null);
    S.settings = Object.assign({}, CV_DEFAULTS, saved || {});
    S.settings.business = Object.assign({}, CV_DEFAULTS.business, (saved || {}).business || {});
    S.categories = (await CVDB.all("categories")).sort((a, b) => (a.order || 0) - (b.order || 0));
    S.products = (await CVDB.all("products")).sort((a, b) => a.name.localeCompare(b.name, "es", { numeric: true }));
    const shifts = await CVDB.all("shifts");
    S.shift = shifts.find(s => !s.closedAt) || null;
  }
  const saveSettings = () => CVDB.setMeta("settings", S.settings);

  async function firstRun() {
    if (await CVDB.getMeta("initialized", false)) return;
    const demo = CV_DEMO();
    const ops = demo.categories.map(c => ({ store: "categories", put: c })).concat(demo.products.map(p => ({ store: "products", put: p })));
    await CVDB.batch(ops);
    await CVDB.setMeta("settings", CV_DEFAULTS);
    await CVDB.setMeta("initialized", true);
    S.firstRun = true;
  }

  /* ---------- encabezado ---------- */
  function header() {
    $("#bizName").textContent = S.settings.business.name;
    const b = $("#shiftBtn");
    b.classList.toggle("open", !!S.shift);
    $("#shiftTxt").textContent = S.shift ? "Caja abierta" : "Caja cerrada · abrir";
    $("#lowDot").hidden = !CV.lowStock(S.products).length;
  }
  function tick() { $("#clock").textContent = new Date().toLocaleString(S.settings ? S.settings.locale : "es-CO", { weekday: "short", hour: "2-digit", minute: "2-digit" }); }
  $("#shiftBtn").addEventListener("click", () => { location.hash = "#caja"; });

  /* ---------- enrutador ---------- */
  const TITLES = { vender: "Vender", productos: "Productos", inventario: "Inventario", caja: "Caja", reportes: "Reportes", ajustes: "Ajustes", mas: "Más" };
  function route() {
    let v = location.hash.slice(1) || "vender";
    if (!TITLES[v]) v = "vender";
    S.view = v;
    $$("[data-nav]").forEach(a => a.dataset.nav === v ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
    $("#title").textContent = TITLES[v];
    document.title = TITLES[v] + " · Caja Viva";
    closeDialog();
    const el = $("#view"); el.onclick = null;
    (VIEWS[v] || VIEWS.pending)(el);
    header();
  }
  window.addEventListener("hashchange", route);
  VIEWS.pending = el => { el.innerHTML = `<div class="empty glass" style="margin-top:8px"><h2>${esc(TITLES[S.view])}</h2><p>Esta sección se está construyendo.</p></div>`; };

  /* =================== VENDER =================== */
  const cartTotals = () => CV.totals(S.cart.map(l => { const p = byId(l.productId); return { price: p.price, qty: l.qty, taxRate: p.taxRate }; }), { pricesIncludeTax: S.settings.pricesIncludeTax, discountPct: S.discountPct, decimals: S.settings.decimals });
  const inCart = id => (S.cart.find(l => l.productId === id) || {}).qty || 0;

  VIEWS.vender = el => {
    el.innerHTML = `
      <div class="sell">
        <section class="catalog" aria-label="Productos">
          <div class="findbar">
            <label class="vh" for="q">Buscar producto o escanear código</label>
            <input class="input" id="q" type="search" autocomplete="off" placeholder="Buscar o escanear código (F2)" value="${esc(S.q)}">
          </div>
          <div class="cats" id="cats" role="group" aria-label="Categorías"></div>
          <div class="grid" id="grid"></div>
        </section>
        <aside class="ticket glass" id="ticket" aria-label="Venta actual">
          <header><div><h2>Venta actual</h2><small id="tkNum"></small></div><button class="btn sm ghost" id="tkClear" type="button">Vaciar</button></header>
          <div class="lines" id="lines"></div>
          <div class="sums num" id="sums"></div>
          <div class="total"><span>Total</span><strong class="num" id="tkTotal">$0</strong></div>
          <div class="pay"><button class="btn" id="tkDisc" type="button">Descuento</button><button class="btn primary" id="tkPay" type="button">Cobrar <span class="kbd">F9</span></button></div>
        </aside>
      </div>
      <div class="shade" id="shade" hidden></div>
      <div class="sheetbar glass" id="sheetbar"><div><small id="sbUnits">0 productos</small><b class="num" id="sbTotal">$0</b></div><button class="btn primary" id="sbOpen" type="button">Ver venta</button></div>`;
    renderCats(); renderGrid(); renderTicket();
    $("#q").addEventListener("input", e => { S.q = e.target.value; renderGrid(); });
    $("#q").addEventListener("keydown", e => {
      if (e.key === "Enter") {
        const code = e.target.value.trim(); if (!code) return;
        const p = S.products.find(x => x.active !== false && x.code && x.code.toLowerCase() === code.toLowerCase());
        const list = visibleProducts();
        const target = p || (list.length === 1 ? list[0] : null);
        if (target) { addToCart(target.id); e.target.value = ""; S.q = ""; renderGrid(); }
        else toast(`No hay un producto con el código “${code}”.`);
      }
      if (e.key === "Escape") { e.target.value = ""; S.q = ""; renderGrid(); }
    });
    $("#cats").addEventListener("click", e => { const b = e.target.closest("[data-cat]"); if (!b) return; S.cat = b.dataset.cat; renderCats(); renderGrid(); });
    $("#grid").addEventListener("click", e => { const t = e.target.closest("[data-add]"); if (t) addToCart(t.dataset.add); });
    $("#lines").addEventListener("click", e => { const b = e.target.closest("[data-step]"); if (b) setQty(b.dataset.id, inCart(b.dataset.id) + +b.dataset.step); });
    $("#lines").addEventListener("change", e => { const i = e.target.closest("[data-qty]"); if (i) setQty(i.dataset.qty, Math.floor(+i.value || 0)); });
    $("#tkClear").addEventListener("click", () => { if (!S.cart.length) return; S.cart = []; S.discountPct = 0; renderTicket(); renderGrid(); toast("Venta vaciada."); });
    $("#tkDisc").addEventListener("click", discountDialog);
    $("#tkPay").addEventListener("click", checkout);
    $("#sbOpen").addEventListener("click", () => sheet(true));
    $("#shade").addEventListener("click", () => sheet(false));
    if (matchMedia("(min-width: 861px)").matches) $("#q").focus();
  };
  function sheet(open) { $("#ticket").classList.toggle("open", open); $("#shade").hidden = !open; if (open) $("#tkPay").focus(); }

  function visibleProducts() {
    const act = S.products.filter(p => p.active !== false && (S.cat === "all" || p.categoryId === S.cat));
    return CV.search(act, S.q);
  }
  function renderCats() {
    const chips = [{ id: "all", name: "Todo" }].concat(S.categories);
    $("#cats").innerHTML = chips.map(c => `<button type="button" class="chip" data-cat="${esc(c.id)}" aria-pressed="${S.cat === c.id}">${c.color ? `<i style="background:${esc(c.color)}"></i>` : ""}${esc(c.name)}</button>`).join("");
  }
  function renderGrid() {
    const list = visibleProducts();
    if (!S.products.length) { $("#grid").innerHTML = `<div class="empty"><h2>Aún no tienes productos</h2><p>Agrégalos en Productos para empezar a vender.</p><a class="btn primary" href="#productos">Agregar productos</a></div>`; return; }
    $("#grid").innerHTML = list.map(p => {
      const c = catOf(p.categoryId), q = inCart(p.id), left = p.stock - q;
      const out = p.trackStock !== false && !S.settings.allowNegativeStock && left <= 0;
      const st = p.trackStock === false ? "Sin control de stock" : left <= 0 ? "Agotado" : `${left} disponibles`;
      return `<button type="button" class="tile" data-add="${esc(p.id)}" ${out ? "disabled" : ""}>
        <span class="sw" style="background:${esc(c.color)}" aria-hidden="true">${esc(initials(p.name))}</span>
        <b>${esc(p.name)}</b><span class="pr num">${money(p.price)}</span>
        <span class="st ${p.trackStock !== false && left <= p.minStock ? "low" : ""}">${st}</span>
        ${q ? `<span class="qty num" aria-label="${q} en la venta">${q}</span>` : ""}</button>`;
    }).join("") || `<div class="empty"><p>No hay productos que coincidan con “${esc(S.q)}”.</p></div>`;
  }
  function addToCart(id) {
    const p = byId(id); if (!p) return;
    const q = inCart(id);
    if (p.trackStock !== false && !S.settings.allowNegativeStock && q + 1 > p.stock) { toast(`Solo hay ${p.stock} de ${p.name}.`); return; }
    const l = S.cart.find(x => x.productId === id);
    l ? l.qty++ : S.cart.push({ productId: id, qty: 1 });
    renderTicket(); renderGrid();
  }
  function setQty(id, qty) {
    const p = byId(id);
    if (p && p.trackStock !== false && !S.settings.allowNegativeStock && qty > p.stock) { qty = p.stock; toast(`Solo hay ${p.stock} de ${p.name}.`); }
    if (qty <= 0) S.cart = S.cart.filter(l => l.productId !== id);
    else { const l = S.cart.find(x => x.productId === id); if (l) l.qty = qty; }
    renderTicket(); renderGrid();
  }
  async function renderTicket() {
    const t = cartTotals();
    const next = CV.nextNumber(S.settings.lastNumber, S.settings.receiptPrefix);
    $("#tkNum").textContent = "Recibo " + next.label;
    $("#lines").innerHTML = S.cart.length ? S.cart.map(l => {
      const p = byId(l.productId);
      return `<div class="line"><b>${esc(p.name)}</b><span class="amt num">${money(p.price * l.qty)}</span>
        <span class="meta num">${money(p.price)} c/u${p.taxRate ? ` · IVA ${p.taxRate} %` : ""}</span>
        <span class="stepper"><button type="button" data-step="-1" data-id="${esc(p.id)}" aria-label="Quitar uno de ${esc(p.name)}">−</button><label class="vh" for="q_${esc(p.id)}">Cantidad de ${esc(p.name)}</label><input id="q_${esc(p.id)}" class="num" inputmode="numeric" data-qty="${esc(p.id)}" value="${l.qty}"><button type="button" data-step="1" data-id="${esc(p.id)}" aria-label="Agregar uno de ${esc(p.name)}">+</button></span></div>`;
    }).join("") : `<div class="empty"><p>Toca un producto o escanea su código para empezar.</p></div>`;
    const taxes = Object.entries(t.taxes).map(([r, v]) => `<div><span>IVA ${r} %</span><span>${money(v)}</span></div>`).join("");
    $("#sums").innerHTML = `<div><span>Subtotal</span><span>${money(t.subtotal)}</span></div>${taxes}
      <div class="disc"><span>${S.discountPct ? `Descuento ${S.discountPct} %` : "Descuento"}</span>${S.discountPct ? `<span>−${money(t.discount)}</span>` : `<button type="button" id="discLink">Agregar</button>`}</div>`;
    $("#discLink") && $("#discLink").addEventListener("click", discountDialog);
    $("#tkTotal").textContent = money(t.total);
    $("#tkTotal").dataset.len = money(t.total).length > 13 ? "xl" : money(t.total).length > 10 ? "l" : "";
    $("#sbTotal").textContent = money(t.total);
    $("#sbUnits").textContent = t.units === 1 ? "1 producto" : `${t.units} productos`;
    $("#tkPay").disabled = !S.cart.length;
    $("#sbOpen").textContent = S.cart.length ? "Ver venta" : "Venta vacía";
  }

  function discountDialog() {
    if (!S.cart.length) { toast("Agrega productos antes de aplicar un descuento."); return; }
    openDialog(`<form class="dlg" method="dialog" id="fDisc"><h2 id="dlgTitle">Descuento a la venta</h2>
      <div class="field"><label for="dPct">Porcentaje de descuento</label><input class="input num" id="dPct" inputmode="decimal" value="${S.discountPct || ""}" placeholder="0" autofocus></div>
      <div class="quick">${[5, 10, 15, 20].map(v => `<button type="button" class="chip" data-p="${v}">${v} %</button>`).join("")}</div>
      <div class="acts"><button type="button" class="btn ghost" data-close>Cancelar</button>${S.discountPct ? `<button type="button" class="btn" id="dOff">Quitar descuento</button>` : ""}<button class="btn primary">Aplicar</button></div></form>`, d => {
      d.querySelector(".quick").addEventListener("click", e => { const b = e.target.closest("[data-p]"); if (b) d.querySelector("#dPct").value = b.dataset.p; });
      d.querySelector("#dOff") && d.querySelector("#dOff").addEventListener("click", () => { S.discountPct = 0; closeDialog(); renderTicket(); });
      d.querySelector("#fDisc").addEventListener("submit", e => {
        e.preventDefault();
        const v = CV.parseMoney(d.querySelector("#dPct").value);
        if (v < 0 || v > 100) { toast("El descuento debe estar entre 0 y 100 %."); return; }
        S.discountPct = CV.round(v, 2); closeDialog(); renderTicket();
      });
    });
  }

  /* ---------- cobro ---------- */
  function checkout() {
    if (!S.cart.length) return;
    if (!S.shift) { openShiftDialog(checkout); return; }
    const t = cartTotals();
    const M = S.settings.methods;
    openDialog(`<form class="dlg" id="fPay" novalidate><h2 id="dlgTitle">Cobrar</h2>
      <div class="due"><span>Total a pagar</span><strong class="num">${money(t.total)}</strong></div>
      <fieldset style="border:0;padding:0;margin:0"><legend class="lbl" style="margin-bottom:8px">Método de pago</legend>
      <div class="methods">${Object.entries(M).map(([k, v], i) => `<label>${ICON[k] || ""}<input type="radio" name="m" value="${esc(k)}" ${i ? "" : "checked"}>${esc(v)}</label>`).join("")}</div></fieldset>
      <div id="cashBox" class="field"><label for="paid">Efectivo recibido</label><input class="input num" id="paid" inputmode="numeric" autocomplete="off" placeholder="${money(t.total)}">
        <div class="quick">${CV.quickCash(t.total).map(v => `<button type="button" class="chip num" data-cash="${v}">${money(v)}</button>`).join("")}</div></div>
      <div class="change" id="chg" aria-live="polite"><span>Cambio</span><strong class="num">${money(0)}</strong></div>
      <div class="acts"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary" id="pOk">Confirmar venta</button></div></form>`, d => {
      const paid = d.querySelector("#paid");
      const method = () => d.querySelector("[name=m]:checked").value;
      const upd = () => {
        const isCash = method() === "cash"; d.querySelector("#cashBox").hidden = !isCash;
        const c = CV.change(t.total, paid.value.trim() ? CV.parseMoney(paid.value) : t.total);
        const box = d.querySelector("#chg"); box.hidden = !isCash;
        box.className = "change " + (c.ok ? "good" : "bad");
        box.innerHTML = c.ok ? `<span>Cambio</span><strong class="num">${money(c.change)}</strong>` : `<span>Faltan</span><strong class="num">${money(c.missing)}</strong>`;
        d.querySelector("#pOk").disabled = isCash && !c.ok;
      };
      d.addEventListener("change", upd); paid.addEventListener("input", upd);
      d.querySelector(".quick").addEventListener("click", e => { const b = e.target.closest("[data-cash]"); if (b) { paid.value = b.dataset.cash; upd(); } });
      d.querySelector("#fPay").addEventListener("submit", async e => {
        e.preventDefault(); const m = method();
        const received = m === "cash" ? (paid.value.trim() ? CV.parseMoney(paid.value) : t.total) : t.total;
        await finishSale(m, received);
      });
      upd(); paid.focus();
    });
  }

  async function finishSale(method, received) {
    const t = cartTotals();
    const stockMap = Object.fromEntries(S.products.map(p => [p.id, p]));
    const items = S.cart.map(l => { const p = byId(l.productId); return { productId: p.id, name: p.name, code: p.code || "", price: p.price, cost: p.cost || 0, qty: l.qty, taxRate: p.taxRate || 0 }; });
    const problems = CV.checkStock(stockMap, items, S.settings.allowNegativeStock);
    if (problems.length) { toast("El stock cambió: revisa las cantidades."); closeDialog(); return; }
    const num = CV.nextNumber(S.settings.lastNumber, S.settings.receiptPrefix);
    const now = Date.now();
    const sale = {
      id: CVDB.uid(), number: num.label, n: num.n, date: now, shiftId: S.shift.id, status: "ok",
      items, gross: t.gross, discountPct: S.discountPct, discount: t.discount, subtotal: t.subtotal, taxes: t.taxes, tax: t.tax, total: t.total,
      payments: [{ method, amount: t.total }], received, change: Math.max(0, received - t.total)
    };
    const ops = [{ store: "sales", put: sale }];
    for (const it of items) {
      const p = byId(it.productId);
      if (p.trackStock === false) continue;
      const updated = Object.assign({}, p, { stock: p.stock - it.qty });
      ops.push({ store: "products", put: updated });
      ops.push({ store: "stockMoves", put: { id: CVDB.uid(), date: now, productId: p.id, type: "sale", qty: -it.qty, ref: sale.number, before: p.stock, after: updated.stock } });
    }
    const newSettings = Object.assign({}, S.settings, { lastNumber: num.n });
    ops.push({ store: "meta", put: { key: "settings", value: newSettings } });
    try { await CVDB.batch(ops); }
    catch (err) { toast("No se pudo guardar la venta. Intenta de nuevo."); return; }
    S.settings = newSettings;
    for (const o of ops) if (o.store === "products") { const i = S.products.findIndex(p => p.id === o.put.id); S.products[i] = o.put; }
    S.cart = []; S.discountPct = 0; S.lastSale = sale;
    if ($("#ticket")) { renderTicket(); renderGrid(); sheet(false); }
    header();
    openDialog(`<div class="dlg"><h2 id="dlgTitle">Venta ${esc(sale.number)} guardada</h2>
      ${method === "cash" ? `<div class="change good"><span>Entrega de cambio</span><strong class="num">${money(sale.change)}</strong></div>` : `<p style="color:var(--soft)">Pago con ${esc(S.settings.methods[method]).toLowerCase()} por ${money(sale.total)}.</p>`}
      <div class="acts"><button type="button" class="btn" id="pPrint">Imprimir recibo</button><button type="button" class="btn primary" data-close autofocus>Nueva venta</button></div></div>`, d => {
      d.querySelector("#pPrint").addEventListener("click", () => printReceipt(sale));
    });
    dlg.addEventListener("close", () => { const q = $("#q"); q && matchMedia("(min-width: 861px)").matches && q.focus(); }, { once: true });
  }

  function printReceipt(sale) {
    const b = S.settings.business, M = S.settings.methods;
    const r = (a, c) => `<div class="r"><span>${a}</span><span>${c}</span></div>`;
    $("#receipt").innerHTML = `<h1>${esc(b.name)}</h1>${b.nit ? `<div class="c">NIT ${esc(b.nit)}</div>` : ""}${b.address ? `<div class="c">${esc(b.address)}</div>` : ""}${b.phone ? `<div class="c">Tel. ${esc(b.phone)}</div>` : ""}
      <hr>${r("Recibo", esc(sale.number))}${r("Fecha", new Date(sale.date).toLocaleString(S.settings.locale))}${sale.status === "void" ? `<div class="c"><b>*** ANULADA ***</b></div>` : ""}<hr>
      ${sale.items.map(it => `<div>${esc(it.name)}</div>${r(`${it.qty} x ${money(it.price)}`, money(it.qty * it.price))}`).join("")}<hr>
      ${r("Subtotal", money(sale.subtotal))}${Object.entries(sale.taxes || {}).map(([k, v]) => r(`IVA ${k} %`, money(v))).join("")}${sale.discount ? r(`Descuento ${sale.discountPct} %`, "-" + money(sale.discount)) : ""}
      ${r("<b>TOTAL</b>", `<b>${money(sale.total)}</b>`)}${sale.payments.map(p => r(esc(M[p.method] || p.method), money(p.amount))).join("")}
      ${sale.payments[0].method === "cash" ? r("Recibido", money(sale.received)) + r("Cambio", money(sale.change)) : ""}<hr><div class="c">${esc(b.footer)}</div>`;
    try { window.print(); } catch (e) { toast("Este navegador no permite imprimir desde aquí."); }
  }

  /* ---------- turno de caja (apertura rápida) ---------- */
  function openShiftDialog(then) {
    openDialog(`<form class="dlg" id="fShift" novalidate><h2 id="dlgTitle">Abrir caja</h2><p style="color:var(--soft)">Escribe el efectivo con el que empiezas el turno.</p>
      <div class="field"><label for="base">Base en efectivo</label><input class="input num" id="base" inputmode="numeric" placeholder="$0" autofocus></div>
      <div class="acts"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Abrir caja</button></div></form>`, d => {
      d.querySelector("#fShift").addEventListener("submit", async e => {
        e.preventDefault();
        const shift = { id: CVDB.uid(), openedAt: Date.now(), openingCash: CV.parseMoney(d.querySelector("#base").value) };
        await CVDB.put("shifts", shift); S.shift = shift; closeDialog(); header();
        toast(`Caja abierta con ${money(shift.openingCash)}.`);
        then && then();
      });
    });
  }
  S.openShiftDialog = openShiftDialog;

  /* ---------- atajos de teclado ---------- */
  document.addEventListener("keydown", e => {
    if (dlg.open) return;
    if (e.key === "F2") { e.preventDefault(); if (S.view !== "vender") location.hash = "#vender"; setTimeout(() => $("#q") && $("#q").focus(), 0); }
    if (e.key === "F9" && S.view === "vender") { e.preventDefault(); checkout(); }
  });

  /* ---------- inicio ---------- */
  (async function start() {
    const st = await CVDB.open();
    await firstRun();
    await loadAll();
    tick(); setInterval(tick, 30000);
    route();
    if (!st.persistent) toast("Este navegador no permite guardar datos: lo que hagas se perderá al cerrar.");
    else if (S.firstRun) toast("Cargamos productos de ejemplo. Puedes borrarlos en Ajustes.");
  })();

  window.CVApp = { S, VIEWS, money, esc, toast, openDialog, closeDialog, header, route, loadAll, renderAfterData: () => route(), catOf, initials, byId, printReceipt, ICON };
})();
