/* Caja Viva · secciones de gestión: Productos, Inventario, Caja, Reportes, Ajustes y Más */
(function () {
  "use strict";
  const A = window.CVApp, S = A.S, V = A.VIEWS, esc = A.esc, money = A.money, toast = A.toast;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const methodName = m => S.settings.methods[m] || m;
  const fmtDate = (t, o) => new Date(t).toLocaleString(S.settings.locale, o || { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
  const n0 = v => CV.parseMoney(v);

  /* ---------- ayudas ---------- */
  function confirmDialog(title, text, ok, danger) {
    return new Promise(res => {
      A.openDialog(`<div class="dlg"><h2 id="dlgTitle">${esc(title)}</h2><p style="color:var(--soft)">${text}</p>
        <div class="acts"><button type="button" class="btn ghost" id="cNo">Cancelar</button><button type="button" class="btn ${danger ? "bad" : "primary"}" id="cYes">${esc(ok)}</button></div></div>`, d => {
        let done = false; const fin = v => { if (done) return; done = true; A.closeDialog(); res(v); };
        d.querySelector("#cNo").onclick = () => fin(false); d.querySelector("#cYes").onclick = () => fin(true);
        $("#dlg").addEventListener("close", () => fin(false), { once: true });
      });
    });
  }
  function download(name, content, type) {
    try {
      const url = URL.createObjectURL(new Blob([content], { type }));
      const a = Object.assign(document.createElement("a"), { href: url, download: name });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast(`Se descargó ${name}.`);
    } catch (e) { toast("Este navegador no permite descargar archivos desde aquí."); }
  }
  const stamp = () => new Date().toISOString().slice(0, 10);
  async function reloadProducts() { S.products = (await CVDB.all("products")).sort((a, b) => a.name.localeCompare(b.name, "es", { numeric: true })); A.header(); }
  const swatch = p => { const c = A.catOf(p.categoryId); return `<span class="sw" style="background:${esc(c.color)}" aria-hidden="true">${esc(A.initials(p.name))}</span>`; };
  const stockState = p => p.trackStock === false ? ["Sin control", ""] : p.stock <= 0 ? ["Agotado", "bad"] : p.stock <= (p.minStock || 0) ? ["Bajo", "warn"] : ["Bien", "ok"];

  /* =================== PRODUCTOS =================== */
  const PS = { q: "", cat: "all" };
  V.productos = el => {
    el.innerHTML = `<div class="page">
      <div class="toolbar"><label class="vh" for="pq">Buscar producto</label><input class="input" id="pq" type="search" placeholder="Buscar por nombre o código" value="${esc(PS.q)}">
        <label class="vh" for="pcat">Categoría</label><select class="input" id="pcat"></select>
        <button class="btn" id="pCats" type="button">Categorías</button><button class="btn primary" id="pNew" type="button">Nuevo producto</button></div>
      <section class="glass panel"><h2>Catálogo <small id="pCount"></small></h2><div class="scroll"><table class="tbl stack"><thead><tr><th>Producto</th><th>Categoría</th><th class="r">Precio</th><th class="r">Margen</th><th class="r">IVA</th><th class="r">Stock</th><th><span class="vh">Acciones</span></th></tr></thead><tbody id="pRows"></tbody></table></div></section></div>`;
    const fillCats = () => { $("#pcat").innerHTML = `<option value="all">Todas las categorías</option>` + S.categories.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join(""); $("#pcat").value = S.categories.some(c => c.id === PS.cat) ? PS.cat : "all"; };
    const rows = () => {
      const list = CV.search(S.products.filter(p => PS.cat === "all" || p.categoryId === PS.cat), PS.q);
      $("#pCount").textContent = `${list.length} de ${S.products.length}`;
      $("#pRows").innerHTML = list.map(p => {
        const m = p.price ? Math.round(((p.price / (1 + (S.settings.pricesIncludeTax ? (p.taxRate || 0) / 100 : 0))) - (p.cost || 0)) / (p.price / (1 + (S.settings.pricesIncludeTax ? (p.taxRate || 0) / 100 : 0))) * 100) : 0;
        return `<tr class="${p.active === false ? "off" : ""}"><td><div class="cname">${swatch(p)}<div><b>${esc(p.name)}</b><small>${esc(p.code || "Sin código")}${p.active === false ? " · inactivo" : ""}</small></div></div></td>
        <td data-l="Categoría">${esc(A.catOf(p.categoryId).name)}</td><td class="r" data-l="Precio">${money(p.price)}</td>
        <td class="r" data-l="Margen">${p.cost ? m + " %" : "—"}</td><td class="r" data-l="IVA">${p.taxRate || 0} %</td>
        <td class="r" data-l="Stock">${p.trackStock === false ? "—" : p.stock}</td>
        <td class="acts"><button class="btn sm" type="button" data-edit="${esc(p.id)}">Editar</button></td></tr>`;
      }).join("") || `<tr><td colspan="7"><div class="empty"><p>${S.products.length ? `No hay productos que coincidan.` : `Aún no tienes productos.`}</p><button class="btn primary" type="button" id="pNew2">Agregar el primero</button></div></td></tr>`;
      $("#pNew2") && ($("#pNew2").onclick = () => productDialog());
    };
    fillCats(); rows();
    $("#pq").oninput = e => { PS.q = e.target.value; rows(); };
    $("#pcat").onchange = e => { PS.cat = e.target.value; rows(); };
    $("#pNew").onclick = () => productDialog();
    $("#pCats").onclick = () => categoriesDialog();
    $("#pRows").onclick = e => { const b = e.target.closest("[data-edit]"); if (b) productDialog(A.byId(b.dataset.edit)); };
  };

  function productDialog(p) {
    const isNew = !p;
    p = p || { name: "", code: "", categoryId: (S.categories[0] || {}).id || "", price: "", cost: "", taxRate: S.settings.defaultTax, stock: 0, minStock: 0, trackStock: true, active: true };
    A.openDialog(`<form class="dlg" id="fProd" novalidate><h2 id="dlgTitle">${isNew ? "Nuevo producto" : "Editar producto"}</h2>
      <div class="form">
        <div class="field full"><label for="fName">Nombre</label><input class="input" id="fName" value="${esc(p.name)}" maxlength="80" required autofocus></div>
        <div class="field"><label for="fCode">Código o código de barras</label><input class="input" id="fCode" value="${esc(p.code || "")}" maxlength="40" autocomplete="off"></div>
        <div class="field"><label for="fCat">Categoría</label><select class="input" id="fCat"><option value="">Sin categoría</option>${S.categories.map(c => `<option value="${esc(c.id)}" ${c.id === p.categoryId ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></div>
        <div class="field"><label for="fPrice">Precio de venta${S.settings.pricesIncludeTax ? " (con IVA)" : ""}</label><input class="input num" id="fPrice" inputmode="decimal" value="${esc(p.price)}" required></div>
        <div class="field"><label for="fCost">Costo (opcional)</label><input class="input num" id="fCost" inputmode="decimal" value="${esc(p.cost || "")}"></div>
        <div class="field"><label for="fTax">IVA</label><select class="input" id="fTax">${S.settings.taxRates.map(r => `<option value="${r}" ${+r === +p.taxRate ? "selected" : ""}>${r === 0 ? "Exento (0 %)" : r + " %"}</option>`).join("")}</select></div>
        <div class="field"><label for="fMin">Stock mínimo (alerta)</label><input class="input num" id="fMin" inputmode="numeric" value="${esc(p.minStock || 0)}"></div>
        ${isNew ? `<div class="field"><label for="fStock">Stock inicial</label><input class="input num" id="fStock" inputmode="numeric" value="0"></div>` : `<div class="field"><span class="lbl">Stock actual</span><p style="padding:10px 0">${p.trackStock === false ? "Sin control" : esc(p.stock)} · se cambia en Inventario</p></div>`}
        <label class="check"><input type="checkbox" id="fTrack" ${p.trackStock !== false ? "checked" : ""}>Controlar stock</label>
        <label class="check"><input type="checkbox" id="fActive" ${p.active !== false ? "checked" : ""}>Disponible para vender</label>
      </div>
      <p class="note" id="fErr" role="alert" style="color:var(--bad)" hidden></p>
      <div class="acts">${isNew ? "" : `<button type="button" class="btn bad" id="fDel" style="margin-right:auto">Eliminar</button>`}<button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">${isNew ? "Crear producto" : "Guardar cambios"}</button></div></form>`, d => {
      d.querySelector("#fDel") && (d.querySelector("#fDel").onclick = async () => {
        if (await confirmDialog("Eliminar producto", `Se eliminará <b>${esc(p.name)}</b>. Las ventas pasadas conservan su nombre y precio.`, "Eliminar", true)) {
          await CVDB.del("products", p.id); await reloadProducts(); A.route(); toast(`${p.name} eliminado.`);
        }
      });
      d.querySelector("#fProd").onsubmit = async e => {
        e.preventDefault();
        const err = m => { const x = d.querySelector("#fErr"); x.textContent = m; x.hidden = false; };
        const name = d.querySelector("#fName").value.trim(), code = d.querySelector("#fCode").value.trim();
        const price = n0(d.querySelector("#fPrice").value), cost = n0(d.querySelector("#fCost").value);
        if (!name) return err("Escribe el nombre del producto."), d.querySelector("#fName").focus();
        if (!(price > 0)) return err("El precio debe ser mayor que cero."), d.querySelector("#fPrice").focus();
        if (code && S.products.some(x => x.id !== p.id && (x.code || "").toLowerCase() === code.toLowerCase())) return err(`El código ${code} ya lo usa otro producto.`), d.querySelector("#fCode").focus();
        const rec = Object.assign({}, p, {
          id: p.id || CVDB.uid(), name, code, categoryId: d.querySelector("#fCat").value, price, cost,
          taxRate: +d.querySelector("#fTax").value, minStock: Math.max(0, Math.floor(n0(d.querySelector("#fMin").value))),
          trackStock: d.querySelector("#fTrack").checked, active: d.querySelector("#fActive").checked, updatedAt: Date.now()
        });
        const ops = [];
        if (isNew) {
          rec.createdAt = Date.now(); rec.stock = Math.max(0, Math.floor(n0(d.querySelector("#fStock").value)));
          if (rec.stock) ops.push({ store: "stockMoves", put: { id: CVDB.uid(), date: Date.now(), productId: rec.id, type: "initial", qty: rec.stock, before: 0, after: rec.stock, note: "Stock inicial" } });
        }
        ops.push({ store: "products", put: rec });
        await CVDB.batch(ops); await reloadProducts(); A.closeDialog(); A.route();
        toast(isNew ? `${name} creado.` : "Cambios guardados.");
      };
    });
  }

  const PALETTE = ["#6cc8ff", "#ffc857", "#c9a7ff", "#f2f4ff", "#ff9e7a", "#3ddc97", "#ff7ab8", "#9be564", "#7aa2ff", "#ffd6a5"];
  function categoriesDialog() {
    const draw = d => {
      d.querySelector("#cList").innerHTML = S.categories.map(c => `<div class="cname" style="padding:6px 0"><label class="vh" for="cc_${esc(c.id)}">Color de ${esc(c.name)}</label><input type="color" id="cc_${esc(c.id)}" value="${esc(c.color)}" data-color="${esc(c.id)}" style="width:40px;height:40px;border:0;background:none;padding:0">
        <label class="vh" for="cn_${esc(c.id)}">Nombre</label><input class="input" id="cn_${esc(c.id)}" value="${esc(c.name)}" data-name="${esc(c.id)}" maxlength="30">
        <button type="button" class="btn sm bad" data-delcat="${esc(c.id)}" aria-label="Eliminar ${esc(c.name)}">Eliminar</button></div>`).join("") || `<p class="note">Aún no hay categorías.</p>`;
    };
    A.openDialog(`<div class="dlg"><h2 id="dlgTitle">Categorías</h2><div id="cList"></div>
      <form class="toolbar" id="fCat"><label class="vh" for="cNew">Nueva categoría</label><input class="input" id="cNew" placeholder="Nueva categoría" maxlength="30"><button class="btn">Agregar</button></form>
      <div class="acts"><button type="button" class="btn primary" data-close>Listo</button></div></div>`, d => {
      draw(d);
      d.querySelector("#fCat").onsubmit = async e => {
        e.preventDefault(); const name = d.querySelector("#cNew").value.trim(); if (!name) return;
        const c = { id: CVDB.uid(), name, color: PALETTE[S.categories.length % PALETTE.length], order: S.categories.length };
        await CVDB.put("categories", c); S.categories.push(c); d.querySelector("#cNew").value = ""; draw(d);
      };
      d.addEventListener("change", async e => {
        const id = e.target.dataset.name || e.target.dataset.color; if (!id) return;
        const c = S.categories.find(x => x.id === id);
        if (e.target.dataset.name) { const v = e.target.value.trim(); if (!v) { e.target.value = c.name; return; } c.name = v; } else c.color = e.target.value;
        await CVDB.put("categories", c);
      });
      d.addEventListener("click", async e => {
        const b = e.target.closest("[data-delcat]"); if (!b) return;
        const id = b.dataset.delcat, used = S.products.filter(p => p.categoryId === id);
        const ops = [{ store: "categories", del: id }].concat(used.map(p => ({ store: "products", put: Object.assign({}, p, { categoryId: "" }) })));
        await CVDB.batch(ops); S.categories = S.categories.filter(c => c.id !== id); await reloadProducts(); draw(d);
        toast(used.length ? `Categoría eliminada; ${used.length} productos quedaron sin categoría.` : "Categoría eliminada.");
      });
      $("#dlg").addEventListener("close", () => A.route(), { once: true });
    });
  }

  /* =================== INVENTARIO =================== */
  const IS = { q: "", f: "all" };
  V.inventario = async el => {
    const tracked = S.products.filter(p => p.trackStock !== false);
    const low = CV.lowStock(S.products);
    const value = tracked.reduce((a, p) => a + Math.max(0, p.stock) * (p.cost || 0), 0);
    el.innerHTML = `<div class="page">
      <div class="kpis">
        <div class="glass kpi"><span>Referencias con stock</span><b class="num">${tracked.length}</b></div>
        <div class="glass kpi"><span>Unidades</span><b class="num">${tracked.reduce((a, p) => a + Math.max(0, p.stock), 0)}</b></div>
        <div class="glass kpi"><span>Valor al costo</span><b class="num">${money(value)}</b></div>
        <div class="glass kpi ${low.length ? "warn" : "good"}"><span>Por reponer</span><b class="num">${low.length}</b><small>${low.length ? "En el mínimo o por debajo" : "Todo en orden"}</small></div>
      </div>
      <div class="toolbar"><label class="vh" for="iq">Buscar</label><input class="input" id="iq" type="search" placeholder="Buscar producto" value="${esc(IS.q)}">
        <div class="cats" role="group" aria-label="Filtro">${[["all", "Todos"], ["low", "Por reponer"], ["zero", "Agotados"]].map(([k, v]) => `<button type="button" class="chip" data-if="${k}" aria-pressed="${IS.f === k}">${v}</button>`).join("")}</div>
        <span class="grow"></span><button class="btn primary" type="button" id="iIn">Entrada de mercancía</button></div>
      <div class="cols">
        <section class="glass panel"><h2>Existencias</h2><div class="scroll"><table class="tbl stack"><thead><tr><th>Producto</th><th class="r">Stock</th><th class="r">Mínimo</th><th>Estado</th><th><span class="vh">Acciones</span></th></tr></thead><tbody id="iRows"></tbody></table></div></section>
        <section class="glass panel"><h2>Movimientos recientes</h2><div id="iMoves"></div></section>
      </div></div>`;
    const rows = () => {
      let l = CV.search(tracked, IS.q);
      if (IS.f === "low") l = l.filter(p => p.stock <= (p.minStock || 0)); if (IS.f === "zero") l = l.filter(p => p.stock <= 0);
      l = l.slice().sort((a, b) => (a.stock - (a.minStock || 0)) - (b.stock - (b.minStock || 0)));
      $("#iRows").innerHTML = l.map(p => {
        const [t, c] = stockState(p), pct = Math.min(100, Math.max(0, p.stock) / Math.max(1, (p.minStock || 1) * 3) * 100);
        return `<tr><td><div class="cname">${swatch(p)}<b>${esc(p.name)}</b></div></td>
          <td class="r" data-l="Stock"><b>${p.stock}</b><div class="meter ${c === "bad" ? "zero" : c === "warn" ? "low" : ""}" style="margin-left:auto" aria-hidden="true"><i style="width:${pct}%"></i></div></td>
          <td class="r" data-l="Mínimo">${p.minStock || 0}</td><td><span class="tag ${c}">${t}</span></td>
          <td class="acts"><button class="btn sm" type="button" data-in="${esc(p.id)}">Entrada</button> <button class="btn sm" type="button" data-adj="${esc(p.id)}">Ajustar</button></td></tr>`;
      }).join("") || `<tr><td colspan="5"><p class="note" style="padding:16px 0">No hay productos en este filtro.</p></td></tr>`;
    };
    rows();
    const moves = (await CVDB.all("stockMoves")).sort((a, b) => b.date - a.date).slice(0, 40);
    const TYPE = { sale: "Venta", void: "Anulación", in: "Entrada", adjust: "Ajuste", initial: "Inicial" };
    $("#iMoves").innerHTML = moves.length ? `<table class="tbl"><tbody>${moves.map(m => { const p = A.byId(m.productId);
      return `<tr><td><b>${esc(p ? p.name : "Producto eliminado")}</b><br><small class="note">${fmtDate(m.date)} · ${TYPE[m.type] || m.type}${m.ref ? " " + esc(m.ref) : ""}${m.note ? " · " + esc(m.note) : ""}</small></td><td class="r"><b style="color:${m.qty < 0 ? "var(--bad)" : "var(--ok)"}">${m.qty > 0 ? "+" : ""}${m.qty}</b><br><small class="note">${m.before} → ${m.after}</small></td></tr>`; }).join("")}</tbody></table>` : `<p class="note">Aquí verás cada entrada, venta y ajuste.</p>`;
    $("#iq").oninput = e => { IS.q = e.target.value; rows(); };
    el.querySelector(".toolbar .cats").onclick = e => { const b = e.target.closest("[data-if]"); if (!b) return; IS.f = b.dataset.if; $$("[data-if]").forEach(x => x.setAttribute("aria-pressed", x === b)); rows(); };
    $("#iIn").onclick = () => moveDialog("in");
    $("#iRows").onclick = e => { const a = e.target.closest("[data-in]"), b = e.target.closest("[data-adj]"); if (a) moveDialog("in", a.dataset.in); if (b) moveDialog("adjust", b.dataset.adj); };
  };

  function moveDialog(type, pid) {
    const tracked = S.products.filter(p => p.trackStock !== false);
    if (!tracked.length) { toast("Primero crea productos con control de stock."); return; }
    const isIn = type === "in";
    A.openDialog(`<form class="dlg" id="fMove" novalidate><h2 id="dlgTitle">${isIn ? "Entrada de mercancía" : "Ajustar stock"}</h2>
      <div class="field"><label for="mP">Producto</label><select class="input" id="mP">${tracked.map(p => `<option value="${esc(p.id)}" ${p.id === pid ? "selected" : ""}>${esc(p.name)} (stock ${p.stock})</option>`).join("")}</select></div>
      ${isIn ? `<div class="form"><div class="field"><label for="mQ">Cantidad que entra</label><input class="input num" id="mQ" inputmode="numeric" autofocus></div>
        <div class="field"><label for="mC">Costo unitario (opcional)</label><input class="input num" id="mC" inputmode="decimal" placeholder="Deja vacío para no cambiarlo"></div>
        <div class="field full"><label for="mN">Proveedor o nota (opcional)</label><input class="input" id="mN" maxlength="80"></div></div>`
      : `<div class="form"><div class="field"><label for="mQ">Stock contado (real)</label><input class="input num" id="mQ" inputmode="numeric" autofocus></div>
        <div class="field"><label for="mR">Motivo</label><select class="input" id="mR"><option>Conteo físico</option><option>Producto dañado</option><option>Producto vencido</option><option>Pérdida</option><option>Otro</option></select></div></div>`}
      <p class="note" id="mInfo" aria-live="polite"></p>
      <div class="acts"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`, d => {
      const info = () => { const p = A.byId(d.querySelector("#mP").value), q = Math.floor(n0(d.querySelector("#mQ").value));
        d.querySelector("#mInfo").textContent = d.querySelector("#mQ").value.trim() === "" ? "" : isIn ? `Quedará en ${p.stock + q}.` : `Cambio de ${q - p.stock > 0 ? "+" : ""}${q - p.stock} unidades.`; };
      d.addEventListener("input", info); d.addEventListener("change", info);
      d.querySelector("#fMove").onsubmit = async e => {
        e.preventDefault();
        const p = A.byId(d.querySelector("#mP").value), raw = d.querySelector("#mQ").value.trim(), q = Math.floor(n0(raw));
        if (raw === "" || q < 0 || (isIn && q === 0)) { d.querySelector("#mInfo").textContent = isIn ? "Escribe cuántas unidades entran." : "Escribe el stock contado."; d.querySelector("#mQ").focus(); return; }
        const after = isIn ? p.stock + q : q, upd = Object.assign({}, p, { stock: after });
        const cost = isIn && d.querySelector("#mC").value.trim() ? n0(d.querySelector("#mC").value) : null;
        if (cost != null) upd.cost = cost;
        await CVDB.batch([{ store: "products", put: upd }, { store: "stockMoves", put: { id: CVDB.uid(), date: Date.now(), productId: p.id, type, qty: after - p.stock, before: p.stock, after, note: isIn ? d.querySelector("#mN").value.trim() : d.querySelector("#mR").value } }]);
        await reloadProducts(); A.closeDialog(); A.route(); toast(`${p.name}: stock en ${after}.`);
      };
      info();
    });
  }

  /* =================== CAJA =================== */
  V.caja = async el => {
    const shifts = (await CVDB.all("shifts")).sort((a, b) => b.openedAt - a.openedAt);
    const sales = await CVDB.all("sales"), cm = await CVDB.all("cashMoves");
    const closed = shifts.filter(s => s.closedAt).slice(0, 12);
    const hist = closed.length ? `<section class="glass panel"><h2>Cierres anteriores</h2><div class="scroll"><table class="tbl stack"><thead><tr><th>Turno</th><th class="r">Ventas</th><th class="r">Efectivo esperado</th><th class="r">Contado</th><th class="r">Diferencia</th><th><span class="vh">Acciones</span></th></tr></thead><tbody>${closed.map(s => { const r = CV.shiftSummary(s, sales, cm);
      return `<tr><td>${fmtDate(s.openedAt)} → ${fmtDate(s.closedAt, { hour: "2-digit", minute: "2-digit" })}</td><td class="r" data-l="Ventas">${money(r.sales)}</td><td class="r" data-l="Esperado">${money(r.expectedCash)}</td><td class="r" data-l="Contado">${money(s.countedCash)}</td><td class="r" data-l="Diferencia" style="color:${r.difference < 0 ? "var(--bad)" : r.difference > 0 ? "var(--warn)" : "var(--ok)"}">${r.difference > 0 ? "+" : ""}${money(r.difference)}</td><td class="acts"><button class="btn sm" type="button" data-zprint="${esc(s.id)}">Imprimir</button></td></tr>`; }).join("")}</tbody></table></div></section>` : "";
    if (!S.shift) {
      el.innerHTML = `<div class="page"><section class="glass panel"><h2>La caja está cerrada</h2><p class="note" style="margin-bottom:14px">Ábrela con la base en efectivo para empezar a vender. Al final del día la cierras y la app te dice si cuadra.</p><button class="btn primary" type="button" id="cOpen">Abrir caja</button></section>${hist}</div>`;
      $("#cOpen").onclick = () => S.openShiftDialog(() => A.route());
    } else {
      const r = CV.shiftSummary(S.shift, sales, cm);
      const mine = sales.filter(v => v.shiftId === S.shift.id).sort((a, b) => b.date - a.date);
      el.innerHTML = `<div class="page">
        <div class="kpis">
          <div class="glass kpi hot"><span>Ventas del turno</span><b class="num">${money(r.sales)}</b><small>${r.count} ventas${r.voided ? ` · ${r.voided} anuladas` : ""}</small></div>
          <div class="glass kpi"><span>Efectivo esperado en caja</span><b class="num">${money(r.expectedCash)}</b><small>Base ${money(S.shift.openingCash)}</small></div>
          <div class="glass kpi"><span>${esc(methodName("card"))}</span><b class="num">${money(r.byMethod.card || 0)}</b></div>
          <div class="glass kpi"><span>${esc(methodName("transfer"))}</span><b class="num">${money(r.byMethod.transfer || 0)}</b></div>
        </div>
        <div class="toolbar"><span class="note">Abierta el ${fmtDate(S.shift.openedAt, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</span><span class="grow"></span>
          <button class="btn" type="button" data-cash="in">Ingreso de efectivo</button><button class="btn" type="button" data-cash="out">Retiro de efectivo</button><button class="btn primary" type="button" id="cClose">Cerrar caja</button></div>
        <section class="glass panel"><h2>Ventas del turno <small>${mine.length}</small></h2>${mine.length ? `<div class="scroll"><table class="tbl stack"><thead><tr><th>Recibo</th><th>Hora</th><th>Pago</th><th class="r">Total</th><th><span class="vh">Acciones</span></th></tr></thead><tbody>${mine.map(v => `
          <tr class="${v.status === "void" ? "off" : ""}"><td><b>${esc(v.number)}</b>${v.status === "void" ? ` <span class="tag bad">Anulada</span>` : ""}<br><small class="note">${v.items.reduce((a, i) => a + i.qty, 0)} productos</small></td><td data-l="Hora">${fmtDate(v.date, { hour: "2-digit", minute: "2-digit" })}</td><td data-l="Pago">${esc(methodName(v.payments[0].method))}</td><td class="r" data-l="Total"><b>${money(v.total)}</b></td>
          <td class="acts"><button class="btn sm" type="button" data-reprint="${esc(v.id)}">Recibo</button> ${v.status === "void" ? "" : `<button class="btn sm bad" type="button" data-void="${esc(v.id)}">Anular</button>`}</td></tr>`).join("")}</tbody></table></div>` : `<p class="note">Todavía no hay ventas en este turno.</p>`}</section>
        ${hist}</div>`;
      el.querySelectorAll("[data-cash]").forEach(b => b.onclick = () => cashDialog(b.dataset.cash));
      $("#cClose").onclick = () => closeShiftDialog(r);
    }
    el.onclick = async e => {
      const rp = e.target.closest("[data-reprint]"); if (rp) A.printReceipt(sales.find(v => v.id === rp.dataset.reprint));
      const vd = e.target.closest("[data-void]"); if (vd) voidSale(sales.find(v => v.id === vd.dataset.void));
      const zp = e.target.closest("[data-zprint]"); if (zp) { const s = shifts.find(x => x.id === zp.dataset.zprint); printZ(s, CV.shiftSummary(s, sales, cm)); }
    };
  };

  function cashDialog(kind) {
    A.openDialog(`<form class="dlg" id="fCash" novalidate><h2 id="dlgTitle">${kind === "in" ? "Ingreso de efectivo" : "Retiro de efectivo"}</h2>
      <div class="field"><label for="ca">Valor</label><input class="input num" id="ca" inputmode="numeric" autofocus></div>
      <div class="field"><label for="cn">Motivo</label><input class="input" id="cn" maxlength="80" placeholder="${kind === "in" ? "Ej.: más sencillo para el cambio" : "Ej.: pago a proveedor"}"></div>
      <p class="note" id="cErr" role="alert" hidden></p>
      <div class="acts"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Registrar</button></div></form>`, d => {
      d.querySelector("#fCash").onsubmit = async e => {
        e.preventDefault(); const v = n0(d.querySelector("#ca").value);
        if (!(v > 0)) { const x = d.querySelector("#cErr"); x.hidden = false; x.textContent = "Escribe un valor mayor que cero."; return; }
        await CVDB.put("cashMoves", { id: CVDB.uid(), shiftId: S.shift.id, date: Date.now(), type: kind, amount: v, note: d.querySelector("#cn").value.trim() });
        A.closeDialog(); A.route(); toast(`${kind === "in" ? "Ingreso" : "Retiro"} de ${money(v)} registrado.`);
      };
    });
  }

  async function voidSale(v) {
    if (!v || v.status === "void") return;
    if (!(await confirmDialog(`Anular ${v.number}`, `Se anula la venta de <b>${money(v.total)}</b> y los productos vuelven al inventario. No se puede deshacer.`, "Anular venta", true))) return;
    const now = Date.now(), ops = [{ store: "sales", put: Object.assign({}, v, { status: "void", voidedAt: now }) }];
    for (const it of v.items) {
      const p = A.byId(it.productId); if (!p || p.trackStock === false) continue;
      const up = Object.assign({}, p, { stock: p.stock + it.qty });
      ops.push({ store: "products", put: up }, { store: "stockMoves", put: { id: CVDB.uid(), date: now, productId: p.id, type: "void", qty: it.qty, ref: v.number, before: p.stock, after: up.stock } });
      p.stock = up.stock;
    }
    await CVDB.batch(ops); await reloadProducts(); A.route(); toast(`${v.number} anulada.`);
  }

  function closeShiftDialog(r) {
    A.openDialog(`<form class="dlg" id="fClose" novalidate><h2 id="dlgTitle">Cerrar caja</h2>
      <div class="due"><span>Efectivo esperado</span><strong class="num">${money(r.expectedCash)}</strong></div>
      <p class="note">Base ${money(S.shift.openingCash)} + ventas en efectivo ${money(r.byMethod.cash || 0)} + ingresos ${money(r.cashIn)} − retiros ${money(r.cashOut)}.</p>
      <div class="field"><label for="cc">Efectivo contado en caja</label><input class="input num" id="cc" inputmode="numeric" autofocus></div>
      <div class="change" id="cd" aria-live="polite"><span>Diferencia</span><strong class="num">—</strong></div>
      <div class="acts"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary" id="ccOk" disabled>Cerrar caja</button></div></form>`, d => {
      const inp = d.querySelector("#cc");
      inp.oninput = () => {
        const has = inp.value.trim() !== "", diff = n0(inp.value) - r.expectedCash, box = d.querySelector("#cd");
        d.querySelector("#ccOk").disabled = !has;
        box.className = "change " + (!has ? "" : diff === 0 ? "good" : "bad");
        box.innerHTML = !has ? `<span>Diferencia</span><strong class="num">—</strong>` : diff === 0 ? `<span>La caja cuadra</span><strong class="num">${money(0)}</strong>` : `<span>${diff < 0 ? "Falta" : "Sobra"}</span><strong class="num">${money(Math.abs(diff))}</strong>`;
      };
      d.querySelector("#fClose").onsubmit = async e => {
        e.preventDefault(); if (inp.value.trim() === "") return;
        const s = Object.assign({}, S.shift, { closedAt: Date.now(), countedCash: n0(inp.value) });
        await CVDB.put("shifts", s); S.shift = null; A.closeDialog(); A.route();
        const sales = await CVDB.all("sales"), cm = await CVDB.all("cashMoves"), sum = CV.shiftSummary(s, sales, cm);
        A.openDialog(`<div class="dlg"><h2 id="dlgTitle">Caja cerrada</h2><div class="change ${sum.difference === 0 ? "good" : "bad"}"><span>${sum.difference === 0 ? "Cuadró exacto" : sum.difference < 0 ? "Faltó" : "Sobró"}</span><strong class="num">${money(Math.abs(sum.difference))}</strong></div>
          <p class="note">Ventas del turno: ${money(sum.sales)} en ${sum.count} ventas.</p><div class="acts"><button type="button" class="btn" id="zP">Imprimir cierre</button><button type="button" class="btn primary" data-close>Listo</button></div></div>`, dd => { dd.querySelector("#zP").onclick = () => printZ(s, sum); });
      };
    });
  }

  function printZ(s, r) {
    const row = (a, b) => `<div class="r"><span>${a}</span><span>${b}</span></div>`;
    $("#receipt").innerHTML = `<h1>${esc(S.settings.business.name)}</h1><div class="c">CIERRE DE CAJA</div><hr>${row("Apertura", fmtDate(s.openedAt))}${row("Cierre", fmtDate(s.closedAt))}<hr>
      ${row("Ventas", r.count)}${row("Anuladas", r.voided)}${Object.entries(r.byMethod).map(([k, v]) => row(esc(methodName(k)), money(v))).join("")}${row("<b>Total ventas</b>", `<b>${money(r.sales)}</b>`)}<hr>
      ${row("Base", money(s.openingCash))}${row("Ingresos", money(r.cashIn))}${row("Retiros", money(r.cashOut))}${row("Esperado", money(r.expectedCash))}${row("Contado", money(s.countedCash))}${row("<b>Diferencia</b>", `<b>${money(r.difference)}</b>`)}`;
    try { window.print(); } catch (e) { toast("Este navegador no permite imprimir desde aquí."); }
  }

  /* =================== REPORTES =================== */
  const RS = { preset: "today", from: "", to: "" };
  const dayStart = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  function range() {
    const now = new Date(), t0 = dayStart(now);
    if (RS.preset === "today") return [t0, t0 + 864e5 - 1];
    if (RS.preset === "yesterday") return [t0 - 864e5, t0 - 1];
    if (RS.preset === "week") return [t0 - 6 * 864e5, t0 + 864e5 - 1];
    if (RS.preset === "month") return [new Date(now.getFullYear(), now.getMonth(), 1).getTime(), t0 + 864e5 - 1];
    const f = RS.from ? new Date(RS.from + "T00:00").getTime() : t0, t = RS.to ? new Date(RS.to + "T00:00").getTime() + 864e5 - 1 : t0 + 864e5 - 1;
    return [Math.min(f, t), Math.max(f, t)];
  }
  V.reportes = async el => {
    const sales = await CVDB.all("sales"), [from, to] = range();
    const r = CV.report(sales, from, to, S.settings.timezone);
    const inRange = sales.filter(v => v.date >= from && v.date <= to).sort((a, b) => b.date - a.date);
    const maxH = Math.max(1, ...r.byHour), hrs = r.byHour.map((v, h) => [h, v]).filter(([h, v]) => v > 0 || (h >= 7 && h <= 21));
    const maxM = Math.max(1, ...Object.values(r.byMethod)), maxT = Math.max(1, ...r.top.map(t => t.qty));
    el.innerHTML = `<div class="page">
      <div class="toolbar"><div class="cats" role="group" aria-label="Periodo">${[["today", "Hoy"], ["yesterday", "Ayer"], ["week", "Últimos 7 días"], ["month", "Este mes"], ["custom", "Elegir fechas"]].map(([k, v]) => `<button type="button" class="chip" data-rp="${k}" aria-pressed="${RS.preset === k}">${v}</button>`).join("")}</div>
        ${RS.preset === "custom" ? `<label class="vh" for="rf">Desde</label><input class="input" type="date" id="rf" value="${esc(RS.from || iso(new Date()))}" style="flex:0 1 170px"><label class="vh" for="rt">Hasta</label><input class="input" type="date" id="rt" value="${esc(RS.to || iso(new Date()))}" style="flex:0 1 170px">` : ""}
        <span class="grow"></span><button class="btn" type="button" id="rCsv" ${inRange.length ? "" : "disabled"}>Exportar ventas (CSV)</button></div>
      <div class="kpis">
        <div class="glass kpi hot"><span>Ventas</span><b class="num">${money(r.total)}</b><small>${r.count} ventas</small></div>
        <div class="glass kpi"><span>Ticket promedio</span><b class="num">${money(Math.round(r.avg))}</b></div>
        <div class="glass kpi good"><span>Utilidad estimada</span><b class="num">${money(r.profit)}</b><small>Ventas sin IVA menos costo</small></div>
        <div class="glass kpi"><span>Productos vendidos</span><b class="num">${r.units}</b><small>IVA generado ${money(r.tax)}</small></div>
      </div>
      ${r.count ? `<div class="cols">
        <section class="glass panel"><h2>Ventas por hora</h2><div class="hours" role="img" aria-label="Ventas por hora del día">${hrs.map(([h, v]) => `<div title="${h}:00 · ${money(v)}"><em style="height:${v / maxH * 100}%"></em><span>${h}</span></div>`).join("")}</div></section>
        <section class="glass panel"><h2>Por método de pago</h2><div class="bars">${Object.entries(r.byMethod).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="row"><span>${esc(methodName(k))}</span><em><i style="width:${v / maxM * 100}%"></i></em><b class="num">${money(v)}</b></div>`).join("")}</div></section>
      </div>
      <section class="glass panel"><h2>Más vendidos</h2><div class="bars">${r.top.slice(0, 10).map(t => `<div class="row"><span>${esc(t.name)}</span><em><i style="width:${t.qty / maxT * 100}%;background:var(--rose)"></i></em><b class="num">${t.qty} · ${money(Math.round(t.revenue))}</b></div>`).join("")}</div></section>
      <section class="glass panel"><h2>Ventas del periodo <small>${inRange.length}</small></h2><div class="scroll"><table class="tbl stack"><thead><tr><th>Recibo</th><th>Fecha</th><th>Pago</th><th class="r">Total</th><th><span class="vh">Acciones</span></th></tr></thead><tbody>${inRange.slice(0, 200).map(v => `<tr class="${v.status === "void" ? "off" : ""}"><td><b>${esc(v.number)}</b>${v.status === "void" ? ` <span class="tag bad">Anulada</span>` : ""}</td><td data-l="Fecha">${fmtDate(v.date)}</td><td data-l="Pago">${esc(methodName(v.payments[0].method))}</td><td class="r" data-l="Total">${money(v.total)}</td><td class="acts"><button class="btn sm" type="button" data-reprint="${esc(v.id)}">Recibo</button></td></tr>`).join("")}</tbody></table></div></section>`
      : `<section class="glass panel"><div class="empty"><h2>Sin ventas en este periodo</h2><p>Elige otro rango de fechas o registra ventas en Vender.</p></div></section>`}
    </div>`;
    el.querySelector(".cats").onclick = e => { const b = e.target.closest("[data-rp]"); if (b) { RS.preset = b.dataset.rp; A.route(); } };
    $("#rf") && ($("#rf").onchange = e => { RS.from = e.target.value; A.route(); });
    $("#rt") && ($("#rt").onchange = e => { RS.to = e.target.value; A.route(); });
    el.onclick = e => { const rp = e.target.closest("[data-reprint]"); if (rp) A.printReceipt(sales.find(v => v.id === rp.dataset.reprint)); };
    $("#rCsv").onclick = () => {
      const rows = [["Recibo", "Fecha", "Estado", "Producto", "Código", "Cantidad", "Precio", "IVA %", "Total línea", "Descuento venta %", "Total venta", "Método de pago"]];
      for (const v of inRange.slice().reverse()) for (const it of v.items) rows.push([v.number, new Date(v.date).toLocaleString(S.settings.locale), v.status === "void" ? "Anulada" : "Válida", it.name, it.code, it.qty, it.price, it.taxRate, it.price * it.qty, v.discountPct || 0, v.total, methodName(v.payments[0].method)]);
      download(`ventas-${iso(new Date(from))}-a-${iso(new Date(to))}.csv`, CV.toCSV(rows), "text/csv;charset=utf-8");
    };
  };

  /* =================== AJUSTES =================== */
  V.ajustes = el => {
    const s = S.settings, b = s.business;
    el.innerHTML = `<div class="page" style="max-width:900px">
      <form class="glass panel" id="fBiz" novalidate><h2>Tu negocio <small>Aparece en el recibo</small></h2><div class="form">
        <div class="field full"><label for="bN">Nombre</label><input class="input" id="bN" value="${esc(b.name)}" maxlength="60"></div>
        <div class="field"><label for="bNit">NIT o documento</label><input class="input" id="bNit" value="${esc(b.nit)}" maxlength="30"></div>
        <div class="field"><label for="bTel">Teléfono</label><input class="input" id="bTel" value="${esc(b.phone)}" maxlength="30"></div>
        <div class="field full"><label for="bAd">Dirección</label><input class="input" id="bAd" value="${esc(b.address)}" maxlength="90"></div>
        <div class="field"><label for="bPre">Prefijo del recibo</label><input class="input" id="bPre" value="${esc(s.receiptPrefix)}" maxlength="8"></div>
        <div class="field"><label for="bFt">Mensaje al final del recibo</label><input class="input" id="bFt" value="${esc(b.footer)}" maxlength="90"></div>
      </div><div class="acts" style="display:flex;justify-content:flex-end;margin-top:14px"><button class="btn primary">Guardar datos del negocio</button></div></form>

      <form class="glass panel" id="fSale" novalidate><h2>Ventas e impuestos</h2><div class="form">
        <label class="check full"><input type="checkbox" id="sInc" ${s.pricesIncludeTax ? "checked" : ""}>Los precios ya incluyen el IVA</label>
        <label class="check full"><input type="checkbox" id="sNeg" ${s.allowNegativeStock ? "checked" : ""}>Permitir vender aunque no haya stock</label>
        <div class="field"><label for="sRates">Tarifas de IVA (separadas por coma)</label><input class="input" id="sRates" value="${esc(s.taxRates.join(", "))}"></div>
        <div class="field"><label for="sDef">IVA por defecto para productos nuevos</label><select class="input" id="sDef">${s.taxRates.map(r => `<option value="${r}" ${+r === +s.defaultTax ? "selected" : ""}>${r} %</option>`).join("")}</select></div>
      </div><div style="display:flex;justify-content:flex-end;margin-top:14px"><button class="btn primary">Guardar</button></div></form>

      <section class="glass panel"><h2>Tus datos</h2>
        <p class="note" style="margin-bottom:12px">${CVDB.isPersistent() ? "Todo se guarda en este equipo y navegador, sin internet. Haz un respaldo cada semana: si borras los datos del navegador o cambias de equipo, lo necesitarás." : "Este navegador no está guardando datos. Ábrela en Chrome, Edge o Firefox sin modo incógnito."}</p>
        <div class="toolbar"><button class="btn" type="button" id="dExp">Descargar respaldo</button>
          <label class="btn" for="dImp" tabindex="0" id="dImpL">Restaurar respaldo</label><input type="file" id="dImp" accept=".json,application/json" class="vh">
          <button class="btn" type="button" id="dCsv">Exportar productos (CSV)</button>
          <button class="btn" type="button" id="dPersist">Proteger datos del borrado automático</button></div></section>

      <section class="glass panel danger"><h2>Zona de cuidado</h2>
        <div class="toolbar"><button class="btn" type="button" id="dDemo">Cargar productos de ejemplo</button><button class="btn bad" type="button" id="dWipe">Borrar todos los datos</button></div></section>
      <p class="note">Caja Viva · funciona sin internet. Atajos: F2 buscar, F9 cobrar.</p></div>`;
    $("#fBiz").onsubmit = async e => {
      e.preventDefault();
      Object.assign(S.settings.business, { name: $("#bN").value.trim() || "Mi tienda", nit: $("#bNit").value.trim(), phone: $("#bTel").value.trim(), address: $("#bAd").value.trim(), footer: $("#bFt").value.trim() });
      S.settings.receiptPrefix = $("#bPre").value.trim();
      await CVDB.setMeta("settings", S.settings); A.header(); toast("Datos del negocio guardados.");
    };
    $("#fSale").onsubmit = async e => {
      e.preventDefault();
      const rates = [...new Set($("#sRates").value.split(/[,;\s]+/).map(Number).filter(n => isFinite(n) && n >= 0 && n <= 100))].sort((a, b) => a - b);
      if (!rates.length) { toast("Escribe al menos una tarifa, por ejemplo 0, 5, 19."); return; }
      Object.assign(S.settings, { pricesIncludeTax: $("#sInc").checked, allowNegativeStock: $("#sNeg").checked, taxRates: rates, defaultTax: rates.includes(+$("#sDef").value) ? +$("#sDef").value : rates[rates.length - 1] });
      await CVDB.setMeta("settings", S.settings); A.route(); toast("Ajustes de venta guardados.");
    };
    $("#dExp").onclick = async () => download(`caja-viva-respaldo-${stamp()}.json`, JSON.stringify(await CVDB.exportAll()), "application/json");
    $("#dImpL").onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("#dImp").click(); } };
    $("#dImp").onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const json = JSON.parse(await f.text());
        if (!json || json.app !== "caja-viva" || !json.data) throw new Error("El archivo no es un respaldo de Caja Viva.");
        if (!(await confirmDialog("Restaurar respaldo", `Se reemplazarán <b>todos</b> los datos actuales por los del archivo ${esc(f.name)}.`, "Restaurar", true))) return;
        await CVDB.importAll(json); await A.loadAll(); A.route(); toast("Respaldo restaurado.");
      } catch (err) { toast(err.message.includes("Caja Viva") ? err.message : "No se pudo leer el archivo. Elige un respaldo .json de Caja Viva."); }
      e.target.value = "";
    };
    $("#dCsv").onclick = () => download(`productos-${stamp()}.csv`, CV.toCSV([["Nombre", "Código", "Categoría", "Precio", "Costo", "IVA %", "Stock", "Mínimo", "Activo"]].concat(S.products.map(p => [p.name, p.code, A.catOf(p.categoryId).name, p.price, p.cost, p.taxRate, p.stock, p.minStock, p.active === false ? "No" : "Sí"]))), "text/csv;charset=utf-8");
    $("#dPersist").onclick = async () => {
      try { const ok = navigator.storage && navigator.storage.persist && await navigator.storage.persist(); toast(ok ? "Listo: el navegador no borrará estos datos por falta de espacio." : "El navegador no lo permitió; instala la app o haz respaldos frecuentes."); }
      catch (e) { toast("Este navegador no ofrece esa protección; haz respaldos frecuentes."); }
    };
    $("#dDemo").onclick = async () => {
      const demo = CV_DEMO(), have = new Set(S.products.map(p => p.code));
      const ops = demo.categories.filter(c => !S.categories.some(x => x.id === c.id)).map(c => ({ store: "categories", put: c }))
        .concat(demo.products.filter(p => !have.has(p.code)).map(p => ({ store: "products", put: Object.assign(p, { id: CVDB.uid() }) })));
      await CVDB.batch(ops); await A.loadAll(); A.route(); toast(ops.length ? "Productos de ejemplo cargados." : "Los productos de ejemplo ya estaban.");
    };
    $("#dWipe").onclick = () => {
      A.openDialog(`<form class="dlg" id="fWipe" novalidate><h2 id="dlgTitle">Borrar todos los datos</h2><p style="color:var(--soft)">Se borran productos, ventas, inventario, cierres y ajustes de este equipo. Descarga un respaldo antes si lo necesitas. Escribe <b>BORRAR</b> para confirmar.</p>
        <label class="vh" for="wTxt">Confirmación</label><input class="input" id="wTxt" autocomplete="off" autofocus>
        <div class="acts"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn bad" id="wOk" disabled>Borrar todo</button></div></form>`, d => {
        d.querySelector("#wTxt").oninput = e => { d.querySelector("#wOk").disabled = e.target.value.trim().toUpperCase() !== "BORRAR"; };
        d.querySelector("#fWipe").onsubmit = async e => {
          e.preventDefault(); if (d.querySelector("#wOk").disabled) return;
          await CVDB.wipe(); await CVDB.setMeta("initialized", true); await CVDB.setMeta("settings", CV_DEFAULTS);
          S.cart = []; await A.loadAll(); A.closeDialog(); location.hash = "#vender"; A.route(); toast("Datos borrados. Empiezas de cero.");
        };
      });
    };
  };

  /* =================== MÁS (celular) =================== */
  V.mas = el => {
    el.innerHTML = `<div class="page"><div class="more">
      <a class="glass" href="#reportes"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12a9 9 0 1 1-9-9v9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/></svg>Reportes</a>
      <a class="glass" href="#ajustes"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>Ajustes y respaldo</a>
    </div></div>`;
  };
})();
