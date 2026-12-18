/* Caja Viva · almacenamiento local con IndexedDB (con respaldo en memoria si el navegador lo bloquea). */
(function (root) {
  "use strict";
  const NAME = "caja-viva", VERSION = 2;   // 2: usuarios y registro de actividad
  const STORES = {
    products: { keyPath: "id" },
    categories: { keyPath: "id" },
    sales: { keyPath: "id", indexes: [["date", "date"], ["shiftId", "shiftId"]] },
    stockMoves: { keyPath: "id", indexes: [["date", "date"], ["productId", "productId"]] },
    cashMoves: { keyPath: "id", indexes: [["shiftId", "shiftId"]] },
    shifts: { keyPath: "id", indexes: [["openedAt", "openedAt"]] },
    meta: { keyPath: "key" },
    users: { keyPath: "id", indexes: [["role", "role"]] },
    audit: { keyPath: "id", indexes: [["date", "date"], ["userId", "userId"]] }
  };
  let db = null, memory = null;
  const channel = "BroadcastChannel" in root ? new BroadcastChannel("caja-viva") : null;
  const changed = () => { try { channel && channel.postMessage({ type: "changed", at: Date.now() }); } catch (e) {} };

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const req = r => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });

  function open() {
    return new Promise(resolve => {
      if (!root.indexedDB) { memory = {}; return resolve({ persistent: false }); }
      let r;
      try { r = indexedDB.open(NAME, VERSION); } catch (e) { memory = {}; return resolve({ persistent: false }); }
      r.onupgradeneeded = () => {
        const d = r.result;
        for (const [name, cfg] of Object.entries(STORES)) {
          if (d.objectStoreNames.contains(name)) continue;
          const s = d.createObjectStore(name, { keyPath: cfg.keyPath });
          for (const [iname, key] of cfg.indexes || []) s.createIndex(iname, key);
        }
      };
      r.onsuccess = () => {
        db = r.result;
        // Si otra pestaña abre una versión más nueva, esta se cierra y recarga para no bloquearla.
        db.onversionchange = () => { db.close(); root.location && root.location.reload(); };
        resolve({ persistent: true });
      };
      r.onerror = () => { memory = {}; resolve({ persistent: false }); };
      // Una pestaña vieja sigue abierta: se espera (no se pasa a memoria) y se avisa.
      r.onblocked = () => { try { root.dispatchEvent(new CustomEvent("cv-db-blocked")); } catch (e) {} };
    });
  }

  const mem = s => (memory[s] = memory[s] || new Map());
  const keyOf = (s, v) => v[STORES[s].keyPath];
  const clone = v => JSON.parse(JSON.stringify(v));

  async function all(store) {
    if (memory) return [...mem(store).values()].map(clone);
    return req(db.transaction(store).objectStore(store).getAll());
  }
  async function get(store, key) {
    if (memory) { const v = mem(store).get(key); return v ? clone(v) : undefined; }
    return req(db.transaction(store).objectStore(store).get(key));
  }
  async function put(store, value) {
    if (memory) { mem(store).set(keyOf(store, value), clone(value)); return value; }
    await req(db.transaction(store, "readwrite").objectStore(store).put(value));
    changed(); return value;
  }
  async function del(store, key) {
    if (memory) { mem(store).delete(key); return; }
    await req(db.transaction(store, "readwrite").objectStore(store).delete(key));
    changed();
  }
  async function clear(store) {
    if (memory) { mem(store).clear(); return; }
    await req(db.transaction(store, "readwrite").objectStore(store).clear());
  }

  /* Escribe varios cambios de una vez: si uno falla, no se guarda ninguno. ops: [{store, put|del}] */
  function batch(ops) {
    if (memory) { for (const o of ops) o.del != null ? mem(o.store).delete(o.del) : mem(o.store).set(keyOf(o.store, o.put), clone(o.put)); return Promise.resolve(); }
    return new Promise((ok, ko) => {
      const names = [...new Set(ops.map(o => o.store))];
      const tx = db.transaction(names, "readwrite");
      for (const o of ops) { const s = tx.objectStore(o.store); o.del != null ? s.delete(o.del) : s.put(o.put); }
      tx.oncomplete = () => { changed(); ok(); }; tx.onerror = () => ko(tx.error); tx.onabort = () => ko(tx.error || new Error("abortada"));
    });
  }

  /*
   * Guarda una venta leyendo el consecutivo y el stock DENTRO de la misma transacción,
   * para que dos pestañas o dos clics no repitan números ni pierdan descuentos de stock.
   * build({ settings, products }) devuelve { ops, result } o lanza un Error con el motivo.
   */
  async function commitSale(productIds, build) {
    const run = () => new Promise((ok, ko) => {
      if (memory) {
        try {
          const settings = (mem("meta").get("settings") || {}).value || {};
          const products = {}; for (const id of productIds) { const v = mem("products").get(id); if (v) products[id] = clone(v); }
          const out = build({ settings: clone(settings), products });
          for (const o of out.ops) o.del != null ? mem(o.store).delete(o.del) : mem(o.store).set(keyOf(o.store, o.put), clone(o.put));
          return ok(out.result);
        } catch (e) { return ko(e); }
      }
      const tx = db.transaction(["meta", "products", "sales", "stockMoves"], "readwrite");
      const fresh = { settings: null, products: {} };
      let pending = 1 + productIds.length, out = null, failed = null;
      const done = () => {
        if (--pending) return;
        try {
          out = build(fresh);
          for (const o of out.ops) { const st = tx.objectStore(o.store); o.del != null ? st.delete(o.del) : st.put(o.put); }
        } catch (e) { failed = e; tx.abort(); }
      };
      const g = tx.objectStore("meta").get("settings"); g.onsuccess = () => { fresh.settings = (g.result || {}).value || {}; done(); };
      for (const id of productIds) { const r = tx.objectStore("products").get(id); r.onsuccess = () => { if (r.result) fresh.products[id] = r.result; done(); }; }
      tx.oncomplete = () => { changed(); ok(out.result); };
      tx.onabort = () => ko(failed || tx.error || new Error("No se pudo guardar."));
    });
    // Web Locks: si el navegador lo permite, solo una pestaña guarda a la vez.
    return root.navigator && navigator.locks ? navigator.locks.request("caja-viva-venta", run) : run();
  }

  async function getMeta(key, fallback) { const v = await get("meta", key); return v ? v.value : fallback; }
  const setMeta = (key, value) => put("meta", { key, value });

  async function exportAll() {
    const out = { app: "caja-viva", version: VERSION, exportedAt: new Date().toISOString(), data: {} };
    for (const s of Object.keys(STORES)) out.data[s] = await all(s);
    return out;
  }
  const NUM = { products: ["price", "cost", "stock", "minStock", "taxRate"], sales: ["n", "date", "gross", "discount", "discountPct", "subtotal", "tax", "total", "received", "change"],
    stockMoves: ["date", "qty", "before", "after"], cashMoves: ["date", "amount"], shifts: ["openedAt", "closedAt", "openingCash", "countedCash"],
    users: ["failedAttempts", "lockedUntil", "lockLevel", "lastLoginAt", "createdAt", "updatedAt"], audit: ["date"] };
  /* Revisa un respaldo antes de tocar nada. Devuelve los datos limpios o lanza un Error claro. */
  function validate(json) {
    if (!json || json.app !== "caja-viva" || !json.data || typeof json.data !== "object") throw new Error("El archivo no es un respaldo de Caja Viva.");
    const clean = {};
    for (const [s, cfg] of Object.entries(STORES)) {
      const list = json.data[s] || [];
      if (!Array.isArray(list)) throw new Error(`El respaldo está dañado (${s}).`);
      clean[s] = list.map((v, i) => {
        if (!v || typeof v !== "object" || v[cfg.keyPath] == null || v[cfg.keyPath] === "") throw new Error(`El respaldo está dañado: falta el identificador en ${s} #${i + 1}.`);
        const c = clone(v);
        for (const f of NUM[s] || []) if (c[f] != null) { const n = Number(c[f]); if (!isFinite(n)) throw new Error(`El respaldo está dañado: ${f} no es un número en ${s} #${i + 1}.`); c[f] = n; }
        if (s === "users") {
          const sec = c.secret;
          if (!["owner", "cashier"].includes(c.role) || !sec || !["password", "pin"].includes(sec.type) || typeof sec.salt !== "string" || typeof sec.hash !== "string" || !(Number(sec.iter) > 0)) throw new Error(`El respaldo está dañado: el usuario #${i + 1} no es válido.`);
          c.name = String(c.name || "").slice(0, 40) || "Sin nombre"; c.secret = { type: sec.type, algo: "PBKDF2-SHA256", iter: Number(sec.iter), salt: sec.salt, hash: sec.hash, length: sec.length ? Number(sec.length) : undefined };
        }
        if (s === "sales") { c.items = (c.items || []).map(it => Object.assign({}, it, { price: Number(it.price) || 0, qty: Number(it.qty) || 0, taxRate: Number(it.taxRate) || 0, cost: Number(it.cost) || 0 })); c.payments = (c.payments || []).map(p => ({ method: String(p.method), amount: Number(p.amount) || 0 })); }
        return c;
      });
    }
    if (!clean.meta.some(m => m.key === "initialized")) clean.meta.push({ key: "initialized", value: true });
    return clean;
  }
  /* Reemplaza todo en UNA transacción: si algo falla, los datos actuales quedan intactos. */
  async function importAll(json) {
    const data = validate(json);
    if (memory) { for (const s of Object.keys(STORES)) { mem(s).clear(); for (const v of data[s]) mem(s).set(keyOf(s, v), v); } return; }
    await new Promise((ok, ko) => {
      const tx = db.transaction(Object.keys(STORES), "readwrite");
      for (const s of Object.keys(STORES)) { const st = tx.objectStore(s); st.clear(); for (const v of data[s]) st.put(v); }
      tx.oncomplete = () => { changed(); ok(); }; tx.onerror = () => ko(tx.error); tx.onabort = () => ko(tx.error || new Error("No se pudo restaurar."));
    });
  }
  async function wipe() {
    if (memory) { for (const s of Object.keys(STORES)) mem(s).clear(); return; }
    await new Promise((ok, ko) => { const tx = db.transaction(Object.keys(STORES), "readwrite"); for (const s of Object.keys(STORES)) tx.objectStore(s).clear(); tx.oncomplete = () => { changed(); ok(); }; tx.onerror = () => ko(tx.error); });
  }

  root.CVDB = { open, all, get, put, del, clear, batch, commitSale, getMeta, setMeta, exportAll, importAll, validate, wipe, uid, isPersistent: () => !memory, onChange: fn => channel && channel.addEventListener("message", e => e.data && e.data.type === "changed" && fn()) };
})(window);
