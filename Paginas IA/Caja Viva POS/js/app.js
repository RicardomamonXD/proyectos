/* Caja Viva · interfaz principal y pantalla Vender */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const S = {            // estado en memoria
    settings: null, categories: [], products: [], shift: null,
    cart: [], discount: { type: "pct", value: 0 }, cat: "all", q: "", view: "vender", saving: false
  };
  const VIEWS = {};
  const money = n => CV.money(n, S.settings);
  const qtyFmt = (q, p) => p && p.unit === "kg" ? `${String(CV.round(q, 3)).replace(".", ",")} kg` : String(q);
  const byId = id => S.products.find(p => p.id === id);
  const catOf = id => S.categories.find(c => c.id === id) || { name: "Sin categoría", color: "#a9b2ca" };
  const initials = name => { const w = String(name).trim().split(/\s+/).filter(x => !/^(de|del|la|el|y|x|con|para|\d.*)$/i.test(x)); return (w.length > 1 ? w[0][0] + w[1][0] : (w[0] || "?").slice(0, 2)).toUpperCase(); };
  const ICON = {
    cash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/></svg>',
    card: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/></svg>',
    transfer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 8h14l-4-4M20 16H6l4 4"/></svg>',
    other: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/></svg>',
    mixed: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3v18M3 12h18"/></svg>'
  };
  const methodIcon = k => ICON[k] || ICON.other;
  /* Acceso (js/auth.js). Sin usuarios activados, todo funciona como antes. */
  const AUTH = () => window.CVAuth || null;
  const who = () => (AUTH() ? AUTH().userId() : null);
  const authorize = (action, info, label) => AUTH() ? AUTH().authorize(action, info, label) : Promise.resolve({ ok: true, by: null });

  /* ---------- utilidades de interfaz ---------- */
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(t._t); t._t = setTimeout(() => (t.hidden = true), 3200); }
  const dlg = $("#dlg");
  function openDialog(html, onReady) {
    if (AUTH() && AUTH().isLocked() && !/data-lockok/.test(html)) return;
    // Cada diálogo vive en su propio contenedor: así sus eventos no se acumulan entre aperturas.
    dlg.innerHTML = `<div class="dlg-root">${html}</div>`;
    if (!dlg.open) dlg.showModal();
    onReady && onReady(dlg.firstElementChild);
    const f = dlg.querySelector("[autofocus]") || dlg.querySelector("input,select,button");
    f && f.focus();
  }
  function closeDialog() { if (dlg.open) dlg.close(); }
  dlg.addEventListener("click", e => { if (e.target === dlg) closeDialog(); if (e.target.closest("[data-close]")) closeDialog(); });
  /* Evita guardar dos veces: bloquea el botón mientras la acción termina. */
  async function busy(btn, fn) {
    if (btn && btn.dataset.busy) return;
    if (btn) { btn.dataset.busy = "1"; btn.disabled = true; }
    try { return await fn(); }
    finally { if (btn && btn.isConnected) { delete btn.dataset.busy; btn.disabled = false; } }
  }

  /* ---------- datos ---------- */
  async function loadAll() {
    const saved = await CVDB.getMeta("settings", null);
    S.settings = Object.assign({}, CV_DEFAULTS, saved || {});
    S.settings.business = Object.assign({}, CV_DEFAULTS.business, (saved || {}).business || {});
    S.settings.methods = Object.assign({}, (saved || {}).methods || CV_DEFAULTS.methods);
    S.categories = (await CVDB.all("categories")).sort((a, b) => (a.order || 0) - (b.order || 0));
    S.products = (await CVDB.all("products")).sort((a, b) => a.name.localeCompare(b.name, "es", { numeric: true }));
    const shifts = await CVDB.all("shifts");
    S.shift = shifts.filter(s => !s.closedAt).sort((a, b) => b.openedAt - a.openedAt)[0] || null;
  }
  /* Guarda ajustes sin retroceder el consecutivo si otra pestaña ya vendió. */
  async function saveSettings() {
    const db = await CVDB.getMeta("settings", {});
    S.settings.lastNumber = Math.max(+S.settings.lastNumber || 0, +(db || {}).lastNumber || 0);
    await CVDB.setMeta("settings", S.settings);
  }
  async function firstRun() {
    if (await CVDB.getMeta("initialized", false)) return;
    const demo = CV_DEMO();
    const ops = demo.categories.map(c => ({ store: "categories", put: c })).concat(demo.products.map(p => ({ store: "products", put: p })));
    ops.push({ store: "meta", put: { key: "settings", value: CV_DEFAULTS } }, { store: "meta", put: { key: "initialized", value: true } });
    await CVDB.batch(ops);
    S.firstRun = true;
  }

  /* ---------- venta en curso: se guarda para sobrevivir a una recarga ---------- */
  let cartTimer;
  function persistCart() { clearTimeout(cartTimer); cartTimer = setTimeout(() => CVDB.setMeta("cart", { items: S.cart, discount: S.discount }).catch(() => {}), 250); }
  /* Saca de la venta lo que ya no existe o no se puede vender. */
  function cleanCart(silent) {
    const before = S.cart.length;
    S.cart = S.cart.filter(l => { const p = byId(l.productId); return p && p.active !== false && l.qty > 0; });
    if (S.cart.length !== before) { persistCart(); if (!silent) toast("Quitamos de la venta productos que ya no están disponibles."); }
  }

  /* ---------- encabezado ---------- */
  function header() {
    $("#bizName").textContent = S.settings.business.name;
    const b = $("#shiftBtn");
    b.classList.toggle("open", !!S.shift);
    const old = S.shift && new Date(S.shift.openedAt).toDateString() !== new Date().toDateString();
    b.classList.toggle("stale", !!old);
    $("#shiftTxt").textContent = !S.shift ? "Caja cerrada · abrir" : old ? "Caja abierta desde el " + new Date(S.shift.openedAt).toLocaleDateString(S.settings.locale, { day: "numeric", month: "short" }) : "Caja abierta";
    $("#lowDot").hidden = !CV.lowStock(S.products).length;
  }
  function tick() { $("#clock").textContent = new Date().toLocaleString(S.settings ? S.settings.locale : "es-CO", { weekday: "short", hour: "2-digit", minute: "2-digit" }); }
  $("#shiftBtn").addEventListener("click", () => { location.hash = "#caja"; });

  // Temas: Viva (por defecto), Oscuro y Claro. Se guardan en este navegador.
  const THEMES = {
    viva: { name: "Viva", note: "Oscuro con vidrio y brillo", color: "#0b1020", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/></svg>' },
    oscuro: { name: "Oscuro", note: "Sobrio, sin brillos", color: "#0f1012", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>' },
    claro: { name: "Claro", note: "Para locales con mucha luz", color: "#f2f3f7", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>' }
  };
  const ORDER = ["viva", "oscuro", "claro"];
  function getTheme() { const t = document.documentElement.getAttribute("data-theme"); return THEMES[t] ? t : "viva"; }
  function setTheme(k, announce) {
    if (!THEMES[k]) k = "viva";
    if (k === "viva") document.documentElement.removeAttribute("data-theme"); else document.documentElement.setAttribute("data-theme", k);
    try { localStorage.setItem("cv-theme", k); } catch (e) { /* sin almacenamiento: el tema dura hasta recargar */ }
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = THEMES[k].color;
    const b = $("#themeBtn"), next = THEMES[ORDER[(ORDER.indexOf(k) + 1) % ORDER.length]];
    if (b) { b.innerHTML = THEMES[k].icon; b.setAttribute("aria-label", `Tema ${THEMES[k].name}. Cambiar a ${next.name}`); b.title = `Tema ${THEMES[k].name} · toca para cambiar a ${next.name}`; }
    $$('input[name="theme"]').forEach(i => { i.checked = i.value === k; });
    if (announce) toast(`Tema ${THEMES[k].name}`);
  }
  $("#themeBtn").addEventListener("click", () => setTheme(ORDER[(ORDER.indexOf(getTheme()) + 1) % ORDER.length], true));
  setTheme(getTheme());


  /* ---------- enrutador ---------- */
  const TITLES = { vender: "Vender", productos: "Productos", inventario: "Inventario", caja: "Caja", reportes: "Reportes", ajustes: "Ajustes", mas: "Más" };
  let renderToken = 0;
  function route() {
    let v = location.hash.slice(1) || "vender";
    if (!TITLES[v]) v = "vender";
    if (AUTH() && !AUTH().canView(v)) {
      if (!AUTH().isLocked()) toast(`${TITLES[v]} solo lo ve el dueño.`);
      v = "vender"; history.replaceState(null, "", "#vender");
    }
    S.view = v;
    closeDialog();
    $$("[data-nav]").forEach(a => a.dataset.nav === v ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
    $("#title").textContent = TITLES[v];
    document.title = TITLES[v] + " · Caja Viva";
    const el = $("#view"); el.onclick = null;
    const token = ++renderToken;
    // Las secciones que leen datos comprueban este token para no dibujarse encima de otra.
    (VIEWS[v] || VIEWS.pending)(el, () => token === renderToken);
    header();
  }
  window.addEventListener("hashchange", route);
  VIEWS.pending = el => { el.innerHTML = `<div class="empty glass" style="margin-top:8px"><h2>${esc(TITLES[S.view])}</h2></div>`; };

  /* Otra pestaña cambió datos: recargar sin perder la venta en curso. */
  let syncPending = false;
  async function syncFromOtherTab() {
    if (dlg.open || S.saving) { syncPending = true; return; }
    await loadAll(); AUTH() && await AUTH().reload(); cleanCart(); route();
  }
  dlg.addEventListener("close", () => { if (syncPending) { syncPending = false; setTimeout(syncFromOtherTab, 0); } });

  /* =================== VENDER =================== */
  const discOpts = () => S.discount.type === "amt" ? { discountAmount: S.discount.value } : { discountPct: S.discount.value };
  const cartTotals = () => CV.totals(S.cart.map(l => { const p = byId(l.productId); return { price: p.price, qty: l.qty, taxRate: p.taxRate }; }),
    Object.assign({ pricesIncludeTax: S.settings.pricesIncludeTax, decimals: S.settings.decimals }, discOpts()));
  const inCart = id => (S.cart.find(l => l.productId === id) || {}).qty || 0;
  const discLabel = () => S.discount.type === "amt" ? money(S.discount.value) : `${String(S.discount.value).replace(".", ",")} %`;

  VIEWS.vender = el => {
    cleanCart();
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
          <p class="taxnote num" id="taxNote"></p>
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
    $("#lines").addEventListener("click", e => { const b = e.target.closest("[data-step]"); if (b) { const p = byId(b.dataset.id); setQty(b.dataset.id, CV.round(inCart(b.dataset.id) + +b.dataset.step * (p.unit === "kg" ? 0.25 : 1), 3)); } });
    $("#lines").addEventListener("change", e => { const i = e.target.closest("[data-qty]"); if (i) { const p = byId(i.dataset.qty); const v = CV.parseMoney(i.value); setQty(i.dataset.qty, p.unit === "kg" ? CV.round(v, 3) : Math.floor(v)); } });
    $("#tkClear").addEventListener("click", () => { if (!S.cart.length) return; S.cart = []; S.discount = { type: "pct", value: 0 }; persistCart(); renderTicket(); renderGrid(); toast("Venta vaciada."); });
    $("#tkDisc").addEventListener("click", discountDialog);
    $("#tkPay").addEventListener("click", checkout);
    $("#sbOpen").addEventListener("click", () => sheet(true));
    $("#shade").addEventListener("click", () => sheet(false));
    if (matchMedia("(min-width: 861px)").matches) $("#q").focus();
  };
  function sheet(open) { const t = $("#ticket"); if (!t) return; t.classList.toggle("open", open); $("#shade").hidden = !open; document.body.classList.toggle("sheet-open", open); if (open) $("#tkPay").focus(); }

  function visibleProducts() {
    const act = S.products.filter(p => p.active !== false && (S.cat === "all" || p.categoryId === S.cat));
    return CV.search(act, S.q);
  }
  function renderCats() {
    const chips = [{ id: "all", name: "Todo" }].concat(S.categories);
    $("#cats").innerHTML = chips.map(c => `<button type="button" class="chip" data-cat="${esc(c.id)}" aria-pressed="${S.cat === c.id}">${c.color ? `<i style="background:${esc(c.color)}"></i>` : ""}${esc(c.name)}</button>`).join("");
  }
  function renderGrid() {
    if (!$("#grid")) return;
    const list = visibleProducts();
    if (!S.products.length) { $("#grid").innerHTML = `<div class="empty"><h2>Aún no tienes productos</h2><p>Agrégalos en Productos para empezar a vender.</p><a class="btn primary" href="#productos">Agregar productos</a></div>`; return; }
    $("#grid").innerHTML = list.map(p => {
      const c = catOf(p.categoryId), q = inCart(p.id), left = CV.round(p.stock - q, 3);
      const out = p.trackStock !== false && !S.settings.allowNegativeStock && left <= 0;
      const st = p.trackStock === false ? "Sin control de stock" : left <= 0 ? "Agotado" : `${esc(qtyFmt(left, p))} disponibles`;
      return `<button type="button" class="tile" data-add="${esc(p.id)}" ${out ? "disabled" : ""}>
        <span class="sw" style="background:${esc(c.color)}" aria-hidden="true">${esc(initials(p.name))}</span>
        <b>${esc(p.name)}</b><span class="pr num">${money(p.price)}${p.unit === "kg" ? "<small> /kg</small>" : ""}</span>
        <span class="st ${p.trackStock !== false && left <= (+p.minStock || 0) ? "low" : ""}">${st}</span>
        ${q ? `<span class="qty num" aria-label="${esc(qtyFmt(q, p))} en la venta">${esc(p.unit === "kg" ? String(CV.round(q, 2)).replace(".", ",") : q)}</span>` : ""}</button>`;
    }).join("") || `<div class="empty"><p>No hay productos que coincidan con “${esc(S.q)}”.</p></div>`;
  }
  function addToCart(id) {
    const p = byId(id); if (!p) return;
    if (p.unit === "kg") { weightDialog(p); return; }
    const q = inCart(id);
    if (p.trackStock !== false && !S.settings.allowNegativeStock && q + 1 > p.stock) { toast(`Solo hay ${qtyFmt(p.stock, p)} de ${p.name}.`); return; }
    const l = S.cart.find(x => x.productId === id);
    l ? l.qty++ : S.cart.push({ productId: id, qty: 1 });
    persistCart(); renderTicket(); renderGrid();
  }
  function weightDialog(p) {
    openDialog(`<form class="dlg" id="fW" novalidate><h2 id="dlgTitle">${esc(p.name)}</h2><p style="color:var(--soft)">${money(p.price)} por kilo</p>
      <div class="field"><label for="wKg">Peso en kilos</label><input class="input num" id="wKg" inputmode="decimal" placeholder="Ej.: 0,5" autofocus></div>
      <div class="quick">${[0.25, 0.5, 1, 2].map(v => `<button type="button" class="chip num" data-kg="${v}">${String(v).replace(".", ",")} kg</button>`).join("")}</div>
      <div class="change good" id="wTot"><span>Valor</span><strong class="num">${money(0)}</strong></div>
      <div class="acts"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Agregar</button></div></form>`, d => {
      const inp = d.querySelector("#wKg"), upd = () => { d.querySelector("#wTot strong").textContent = money(Math.round(CV.parseMoney(inp.value) * p.price)); };
      inp.oninput = upd; d.querySelector(".quick").onclick = e => { const b = e.target.closest("[data-kg]"); if (b) { inp.value = String(b.dataset.kg).replace(".", ","); upd(); } };
      d.querySelector("#fW").onsubmit = e => {
        e.preventDefault(); const kg = CV.round(CV.parseMoney(inp.value), 3);
        if (!(kg > 0)) { toast("Escribe un peso mayor que cero."); inp.focus(); return; }
        const total = CV.round(inCart(p.id) + kg, 3);
        if (p.trackStock !== false && !S.settings.allowNegativeStock && total > p.stock) { toast(`Solo hay ${qtyFmt(p.stock, p)} de ${p.name}.`); return; }
        const l = S.cart.find(x => x.productId === p.id); l ? (l.qty = total) : S.cart.push({ productId: p.id, qty: kg });
        closeDialog(); persistCart(); renderTicket(); renderGrid();
      };
    });
  }
  function setQty(id, qty) {
    const p = byId(id);
    if (p && p.trackStock !== false && !S.settings.allowNegativeStock && qty > p.stock) { qty = p.stock; toast(`Solo hay ${qtyFmt(p.stock, p)} de ${p.name}.`); }
    if (!(qty > 0)) S.cart = S.cart.filter(l => l.productId !== id);
    else { const l = S.cart.find(x => x.productId === id); if (l) l.qty = qty; }
    persistCart(); renderTicket(); renderGrid();
  }
  /* El descuento se vuelve a revisar con el carrito actual: si ya pasa de lo autorizado, se quita. */
  function discountGuard(silent) {
    if (!S.discount.value) return true;
    if (!S.cart.length) { S.discount = { type: "pct", value: 0 }; persistCart(); return true; }
    const t = cartTotals(), share = t.gross ? t.discount / t.gross * 100 : 0;
    const a = AUTH();
    if (!a || !a.needsOwner("discount", share)) return true;
    if (S.discount.authorizedBy && share <= (+S.discount.authPct || 0) + 0.01) return true;
    S.discount = { type: "pct", value: 0 }; persistCart();
    if (!silent) toast("Quitamos el descuento: con los cambios de la venta pasa del límite. Pídelo de nuevo al dueño.");
    return false;
  }
  function renderTicket() {
    if (!$("#lines")) return;
    // Si el cursor está en una cantidad, se guarda primero (su "change" llega al perder el foco), y luego se dibuja.
    const fe = document.activeElement; if (fe && $("#lines").contains(fe)) fe.blur();
    if (!$("#lines")) return;
    cleanCart(true);
    discountGuard();
    const t = cartTotals();
    const next = CV.nextNumber(S.settings.lastNumber, S.settings.receiptPrefix);
    $("#tkNum").textContent = "Recibo " + next.label;
    $("#lines").innerHTML = S.cart.length ? S.cart.map(l => {
      const p = byId(l.productId), kg = p.unit === "kg";
      return `<div class="line"><b>${esc(p.name)}</b><span class="amt num">${money(Math.round(p.price * l.qty))}</span>
        <span class="meta num">${money(p.price)} ${kg ? "/kg" : "c/u"}${p.taxRate ? ` · IVA ${esc(p.taxRate)} %` : ""}</span>
        <span class="stepper"><button type="button" data-step="-1" data-id="${esc(p.id)}" aria-label="Quitar ${kg ? "0,25 kg" : "uno"} de ${esc(p.name)}">−</button><label class="vh" for="q_${esc(p.id)}">Cantidad de ${esc(p.name)}</label><input id="q_${esc(p.id)}" class="num" inputmode="${kg ? "decimal" : "numeric"}" data-qty="${esc(p.id)}" value="${esc(kg ? String(l.qty).replace(".", ",") : l.qty)}"><button type="button" data-step="1" data-id="${esc(p.id)}" aria-label="Agregar ${kg ? "0,25 kg" : "uno"} de ${esc(p.name)}">+</button></span></div>`;
    }).join("") : `<div class="empty"><p>Toca un producto o escanea su código para empezar.</p></div>`;
    // Orden que cuadra a la vista: productos − descuento (+ IVA si no está incluido) = total.
    const taxLines = Object.entries(t.taxes).map(([r, v]) => `<div><span>IVA ${esc(r)} %</span><span>+${money(v)}</span></div>`).join("");
    $("#sums").innerHTML = `<div><span>Productos</span><span>${money(t.gross)}</span></div>
      <div class="disc"><span>${S.discount.value ? `Descuento ${esc(discLabel())}` : "Descuento"}</span>${S.discount.value ? `<span>−${money(t.discount)}</span>` : `<button type="button" id="discLink">Agregar</button>`}</div>
      ${S.settings.pricesIncludeTax ? "" : taxLines}`;
    $("#discLink") && $("#discLink").addEventListener("click", discountDialog);
    $("#taxNote").textContent = S.settings.pricesIncludeTax && t.tax ? `Incluye IVA ${Object.entries(t.taxes).map(([r, v]) => `${r} %: ${money(v)}`).join(" · ")}` : "";
    $("#tkTotal").textContent = money(t.total);
    $("#tkTotal").dataset.len = money(t.total).length > 13 ? "xl" : money(t.total).length > 10 ? "l" : "";
    $("#sbTotal").textContent = money(t.total);
    const n = S.cart.length;
    $("#sbUnits").textContent = n === 1 ? "1 producto" : `${n} productos`;
    $("#tkPay").disabled = !n;
    $("#sbOpen").textContent = n ? "Ver venta" : "Venta vacía";
  }

  function discountDialog() {
    if (!S.cart.length) { toast("Agrega productos antes de aplicar un descuento."); return; }
    const t = cartTotals();
    openDialog(`<form class="dlg" id="fDisc" novalidate><h2 id="dlgTitle">Descuento a la venta</h2>
      <fieldset style="border:0;padding:0;margin:0"><legend class="vh">Tipo de descuento</legend><div class="methods" style="grid-template-columns:1fr 1fr"><label><input type="radio" name="dt" value="pct" ${S.discount.type === "pct" ? "checked" : ""}>Porcentaje (%)</label><label><input type="radio" name="dt" value="amt" ${S.discount.type === "amt" ? "checked" : ""}>Valor en pesos</label></div></fieldset>
      <div class="field"><label for="dVal" id="dLbl">Valor</label><input class="input num" id="dVal" inputmode="decimal" value="${S.discount.value || ""}" placeholder="0" autofocus></div>
      <div class="quick" id="dQuick"></div>
      <div class="acts"><button type="button" class="btn ghost" data-close>Cancelar</button>${S.discount.value ? `<button type="button" class="btn" id="dOff">Quitar descuento</button>` : ""}<button class="btn primary">Aplicar</button></div></form>`, d => {
      const type = () => d.querySelector("[name=dt]:checked").value;
      const quick = () => {
        const pct = type() === "pct";
        d.querySelector("#dLbl").textContent = pct ? "Porcentaje de descuento" : `Descuento en pesos (máximo ${money(t.gross)})`;
        d.querySelector("#dQuick").innerHTML = (pct ? [5, 10, 15, 20] : [1000, 2000, 5000, 10000].filter(v => v < t.gross)).map(v => `<button type="button" class="chip num" data-p="${v}">${pct ? v + " %" : money(v)}</button>`).join("");
      };
      quick(); d.addEventListener("change", e => { if (e.target.name === "dt") { d.querySelector("#dVal").value = ""; quick(); } });
      d.querySelector("#dQuick").addEventListener("click", e => { const b = e.target.closest("[data-p]"); if (b) d.querySelector("#dVal").value = b.dataset.p; });
      d.querySelector("#dOff") && d.querySelector("#dOff").addEventListener("click", () => { S.discount = { type: "pct", value: 0 }; persistCart(); closeDialog(); renderTicket(); });
      d.querySelector("#fDisc").addEventListener("submit", e => {
        e.preventDefault();
        const v = CV.parseMoney(d.querySelector("#dVal").value), pct = type() === "pct";
        if (pct && (v < 0 || v > 100)) { toast("El descuento debe estar entre 0 y 100 %."); return; }
        if (!pct && (v < 0 || v > t.gross)) { toast(`El descuento no puede pasar de ${money(t.gross)}.`); return; }
        const next = { type: type(), value: CV.round(v, pct ? 2 : 0) };
        const share = pct ? next.value : next.value / (t.gross || 1) * 100;
        closeDialog();
        authorize("discount", share, `Dar un descuento de ${pct ? String(next.value).replace(".", ",") + " %" : money(next.value)}`).then(a => {
          if (!a.ok) return;
          // Quien autoriza queda guardado (el cajero con el dueño, o el dueño mismo) junto con el % aprobado.
          const by = a.by || (AUTH() && AUTH().isOwner() ? who() : null);
          S.discount = Object.assign(next, by ? { authorizedBy: by, authPct: CV.round(share, 2) } : {}); persistCart(); renderTicket();
        });
      });
    });
  }

  /* ---------- cobro ---------- */
  function checkout() {
    if (!S.cart.length || S.saving) return;
    if (!S.shift) { openShiftDialog(checkout); return; }
    const t = cartTotals();
    const M = Object.entries(S.settings.methods);
    openDialog(`<form class="dlg" id="fPay" novalidate><h2 id="dlgTitle">Cobrar</h2>
      <div class="due"><span>Total a pagar</span><strong class="num">${money(t.total)}</strong></div>
      <fieldset style="border:0;padding:0;margin:0"><legend class="lbl" style="margin-bottom:8px">Método de pago</legend>
      <div class="methods">${M.map(([k, v], i) => `<label>${methodIcon(k)}<input type="radio" name="m" value="${esc(k)}" ${i ? "" : "checked"}>${esc(v)}</label>`).join("")}<label>${ICON.mixed}<input type="radio" name="m" value="__mixed">Pago mixto</label></div></fieldset>
      <div id="cashBox" class="field"><label for="paid">Efectivo recibido</label><input class="input num" id="paid" inputmode="numeric" autocomplete="off" placeholder="${money(t.total)}">
        <div class="quick">${CV.quickCash(t.total).map(v => `<button type="button" class="chip num" data-cash="${v}">${money(v)}</button>`).join("")}</div></div>
      <div id="mixBox" class="form" hidden>${M.map(([k, v]) => `<div class="field"><label for="mx_${esc(k)}">${esc(v)}</label><input class="input num" id="mx_${esc(k)}" data-mx="${esc(k)}" inputmode="numeric" autocomplete="off" placeholder="$0"></div>`).join("")}</div>
      <div class="change" id="chg" aria-live="polite"><span>Cambio</span><strong class="num">${money(0)}</strong></div>
      <div class="acts"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary" id="pOk">Confirmar venta</button></div></form>`, d => {
      const paid = d.querySelector("#paid");
      const method = () => d.querySelector("[name=m]:checked").value;
      /* Devuelve { payments, received, change, ok, missing } según lo escrito. */
      const compute = () => {
        const m = method();
        if (m === "__mixed") {
          const parts = $$("[data-mx]", d).map(i => ({ method: i.dataset.mx, amount: Math.max(0, CV.parseMoney(i.value)) })).filter(p => p.amount > 0);
          const sum = parts.reduce((a, p) => a + p.amount, 0), cash = parts.filter(p => p.method === "cash").reduce((a, p) => a + p.amount, 0);
          const nonCash = sum - cash, change = Math.max(0, sum - t.total);
          const ok = sum >= t.total && nonCash <= t.total && change <= cash && parts.length > 0;
          // El cambio solo sale del efectivo: lo registrado en efectivo es lo que se queda en caja.
          const payments = parts.map(p => p.method === "cash" ? { method: "cash", amount: p.amount - change } : p).filter(p => p.amount > 0);
          return { payments, received: sum, change, ok, missing: Math.max(0, t.total - sum), reason: nonCash > t.total ? "Lo pagado sin efectivo supera el total." : "" };
        }
        if (m === "cash") {
          const r = paid.value.trim() ? CV.parseMoney(paid.value) : t.total, c = CV.change(t.total, r);
          return { payments: [{ method: "cash", amount: t.total }], received: r, change: c.change, ok: c.ok, missing: c.missing };
        }
        return { payments: [{ method: m, amount: t.total }], received: t.total, change: 0, ok: true, missing: 0 };
      };
      const upd = () => {
        const m = method(), r = compute(), box = d.querySelector("#chg");
        d.querySelector("#cashBox").hidden = m !== "cash"; d.querySelector("#mixBox").hidden = m !== "__mixed";
        box.hidden = m !== "cash" && m !== "__mixed";
        box.className = "change " + (r.ok ? "good" : "bad");
        box.innerHTML = r.reason ? `<span>${esc(r.reason)}</span><strong class="num"></strong>` : r.ok ? `<span>Cambio</span><strong class="num">${money(r.change)}</strong>` : `<span>Faltan</span><strong class="num">${money(r.missing)}</strong>`;
        d.querySelector("#pOk").disabled = !r.ok;
      };
      d.addEventListener("change", upd); d.addEventListener("input", upd);
      d.querySelector(".quick").addEventListener("click", e => { const b = e.target.closest("[data-cash]"); if (b) { paid.value = b.dataset.cash; upd(); } });
      d.querySelector("#fPay").addEventListener("submit", e => {
        e.preventDefault(); const r = compute(); if (!r.ok) return;
        busy(d.querySelector("#pOk"), () => finishSale(r));
      });
      upd(); paid.focus();
    });
  }

  async function finishSale(pay) {
    if (S.saving) return;
    if (!discountGuard()) { closeDialog(); renderTicket(); return; }
    S.saving = true;
    try {
      const t = cartTotals(), now = Date.now();
      const ids = S.cart.map(l => l.productId);
      // Se calcula con los datos frescos de la base, dentro de la misma transacción.
      const sale = await CVDB.commitSale(ids, fresh => {
        const settings = Object.assign({}, S.settings, fresh.settings || {});
        const items = S.cart.map(l => { const p = fresh.products[l.productId]; if (!p) throw new Error("Un producto de la venta ya no existe."); return { productId: p.id, name: p.name, code: p.code || "", unit: p.unit || "und", price: p.price, cost: p.cost || 0, qty: l.qty, taxRate: p.taxRate || 0 }; });
        const problems = CV.checkStock(fresh.products, items, settings.allowNegativeStock);
        if (problems.length) { const p = fresh.products[problems[0].productId]; throw new Error(p ? `Solo quedan ${qtyFmt(p.stock, p)} de ${p.name}.` : "Un producto de la venta ya no existe."); }
        const num = CV.nextNumber(settings.lastNumber, settings.receiptPrefix);
        const sale = {
          id: CVDB.uid(), number: num.label, n: num.n, date: now, shiftId: S.shift.id, status: "ok", items, userId: who(), discountAuthorizedBy: S.discount.authorizedBy || null,
          gross: t.gross, discountType: S.discount.type, discountValue: S.discount.value, discountPct: S.discount.type === "pct" ? S.discount.value : CV.round(t.discount / (t.gross || 1) * 100, 2),
          discount: t.discount, subtotal: t.subtotal, taxes: t.taxes, tax: t.tax, total: t.total,
          payments: pay.payments, received: pay.received, change: pay.change, pricesIncludeTax: settings.pricesIncludeTax
        };
        const ops = [{ store: "sales", put: sale }];
        for (const it of items) {
          const p = fresh.products[it.productId]; if (p.trackStock === false) continue;
          const after = CV.round(p.stock - it.qty, 3);
          ops.push({ store: "products", put: Object.assign({}, p, { stock: after }) });
          ops.push({ store: "stockMoves", put: { id: CVDB.uid(), date: now, productId: p.id, type: "sale", qty: -it.qty, ref: sale.number, before: p.stock, after } });
        }
        ops.push({ store: "meta", put: { key: "settings", value: Object.assign({}, settings, { lastNumber: num.n }) } });
        ops.push({ store: "meta", put: { key: "cart", value: { items: [], discount: { type: "pct", value: 0 } } } });
        return { ops, result: sale };
      });
      clearTimeout(cartTimer);
      if (sale.discountAuthorizedBy && AUTH()) AUTH().log("big_discount", sale.number, `${money(sale.discount)}`, sale.discountAuthorizedBy);
      S.cart = []; S.discount = { type: "pct", value: 0 }; S.lastSale = sale;
      await loadAll();
      if ($("#ticket")) { renderTicket(); renderGrid(); sheet(false); }
      header();
      const cashPart = sale.payments.some(p => p.method === "cash") || sale.change > 0;
      openDialog(`<div class="dlg"><h2 id="dlgTitle">Venta ${esc(sale.number)} guardada</h2>
        ${cashPart ? `<div class="change good"><span>Entrega de cambio</span><strong class="num">${money(sale.change)}</strong></div>` : `<p style="color:var(--soft)">Pago con ${esc(String(S.settings.methods[sale.payments[0].method] || "").toLowerCase())} por ${money(sale.total)}.</p>`}
        <div class="acts"><button type="button" class="btn" id="pPrint">Imprimir recibo</button><button type="button" class="btn primary" data-close autofocus>Nueva venta</button></div></div>`, d => {
        d.querySelector("#pPrint").addEventListener("click", () => printReceipt(sale));
      });
      dlg.addEventListener("close", () => { const q = $("#q"); q && matchMedia("(min-width: 861px)").matches && q.focus(); }, { once: true });
    } catch (err) {
      toast(err && err.message ? err.message : "No se pudo guardar la venta. Intenta de nuevo.");
      await loadAll(); closeDialog(); renderTicket(); renderGrid();
    } finally { S.saving = false; }
  }

  function printReceipt(sale) {
    if (!sale) return;
    const b = S.settings.business, M = S.settings.methods;
    const r = (a, c) => `<div class="r"><span>${a}</span><span>${c}</span></div>`;
    const incl = sale.pricesIncludeTax !== false;
    const discTxt = sale.discountType === "amt" ? "Descuento" : `Descuento ${esc(String(sale.discountPct).replace(".", ","))} %`;
    $("#receipt").innerHTML = `<h1>${esc(b.name)}</h1>${b.nit ? `<div class="c">NIT ${esc(b.nit)}</div>` : ""}${b.address ? `<div class="c">${esc(b.address)}</div>` : ""}${b.phone ? `<div class="c">Tel. ${esc(b.phone)}</div>` : ""}
      <hr>${r("Recibo", esc(sale.number))}${r("Fecha", esc(new Date(sale.date).toLocaleString(S.settings.locale)))}${sale.status === "void" ? `<div class="c"><b>*** ANULADA ***</b></div>` : ""}<hr>
      ${sale.items.map(it => `<div>${esc(it.name)}</div>${r(`${esc(qtyFmt(it.qty, it))} x ${money(it.price)}`, money(Math.round(it.qty * it.price)))}`).join("")}<hr>
      ${r("Productos", money(sale.gross))}${sale.discount ? r(discTxt, "-" + money(sale.discount)) : ""}
      ${incl ? "" : Object.entries(sale.taxes || {}).map(([k, v]) => r(`IVA ${esc(k)} %`, "+" + money(v))).join("")}
      ${r("<b>TOTAL</b>", `<b>${money(sale.total)}</b>`)}
      ${incl && sale.tax ? `<div>Incluye IVA:</div>${Object.entries(sale.taxes || {}).map(([k, v]) => r(`&nbsp;&nbsp;${esc(k)} %`, money(v))).join("")}` : ""}<hr>
      ${sale.payments.map(p => r(esc(M[p.method] || p.method), money(p.amount))).join("")}
      ${sale.change > 0 || sale.payments.some(p => p.method === "cash") ? r("Recibido", money(sale.received)) + r("Cambio", money(sale.change)) : ""}<hr>
      ${sale.userId && AUTH() ? `<div>Atendió: ${esc(AUTH().nameOf(sale.userId))}</div>` : ""}
      <div class="c">${esc(b.footer)}</div><div class="c" style="margin-top:6px">Comprobante de venta. No es factura electrónica.</div>`;
    try { window.print(); } catch (e) { toast("Este navegador no permite imprimir desde aquí."); }
  }

  // Lo impreso no se queda guardado: así Ctrl+P no vuelve a imprimir un cierre o recibo anterior.
  window.addEventListener("afterprint", () => { $("#receipt").innerHTML = ""; });

  /* ---------- turno de caja (apertura) ---------- */
  function openShiftDialog(then) {
    openDialog(`<form class="dlg" id="fShift" novalidate><h2 id="dlgTitle">Abrir caja</h2><p style="color:var(--soft)">Escribe el efectivo con el que empiezas el turno.</p>
      <div class="field"><label for="base">Base en efectivo</label><input class="input num" id="base" inputmode="numeric" placeholder="$0" autofocus></div>
      <p class="note" id="sErr" role="alert" style="color:var(--bad)" hidden></p>
      <div class="acts"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Abrir caja</button></div></form>`, d => {
      d.querySelector("#fShift").addEventListener("submit", e => {
        e.preventDefault();
        busy(d.querySelector("#fShift .primary"), async () => {
          const base = CV.parseMoney(d.querySelector("#base").value);
          if (base < 0) { const x = d.querySelector("#sErr"); x.hidden = false; x.textContent = "La base no puede ser negativa."; return; }
          const open = (await CVDB.all("shifts")).find(s => !s.closedAt);   // otra pestaña pudo abrirla
          const shift = open || { id: CVDB.uid(), openedAt: Date.now(), openingCash: base, openedBy: who() };
          if (!open) await CVDB.put("shifts", shift);
          S.shift = shift; closeDialog(); header();
          toast(open ? "La caja ya estaba abierta en otra pestaña." : `Caja abierta con ${money(shift.openingCash)}.`);
          then && then();
        });
      });
    });
  }
  S.openShiftDialog = openShiftDialog;

  /* ---------- atajos de teclado ---------- */
  document.addEventListener("keydown", e => {
    if (dlg.open || (AUTH() && AUTH().isLocked())) return;
    if (e.key === "F2") { e.preventDefault(); if (S.view !== "vender") location.hash = "#vender"; setTimeout(() => $("#q") && $("#q").focus(), 0); }
    if (e.key === "F9" && S.view === "vender") { e.preventDefault(); checkout(); }
  });

  /* ---------- inicio ---------- */
  (async function start() {
    window.addEventListener("cv-db-blocked", () => toast("Cierra las otras pestañas de Caja Viva para terminar de actualizar."));
    const st = await CVDB.open();
    await firstRun();
    await loadAll();
    const saved = await CVDB.getMeta("cart", null);
    if (saved && Array.isArray(saved.items)) {
      S.cart = saved.items.filter(l => l && typeof l.productId === "string" && +l.qty > 0).map(l => ({ productId: l.productId, qty: +l.qty }));
      if (saved.discount && ["pct", "amt"].includes(saved.discount.type)) S.discount = Object.assign({ type: saved.discount.type, value: Math.max(0, +saved.discount.value || 0) }, typeof saved.discount.authorizedBy === "string" ? { authorizedBy: saved.discount.authorizedBy, authPct: +saved.discount.authPct || 0 } : {});
      cleanCart(true);
    }
    CVDB.onChange(syncFromOtherTab);
    if (AUTH()) await AUTH().init();
    tick(); setInterval(tick, 30000); setInterval(header, 60000);
    route();
    if (!st.persistent) toast("Este navegador no permite guardar datos: lo que hagas se perderá al cerrar.");
    else if (S.firstRun) toast("Cargamos productos de ejemplo. Puedes borrarlos en Ajustes.");
    else if (S.cart.length) toast("Recuperamos la venta que estabas haciendo.");
  })();

  window.CVApp = { who, authorize, dlg, $, $$, THEMES, getTheme, setTheme, S, VIEWS, money, esc, toast, openDialog, closeDialog, header, route, loadAll, saveSettings, busy, catOf, initials, byId, printReceipt, ICON, methodIcon, qtyFmt, cleanCart, persistCart };
})();
