/* Caja Viva · almacenamiento local con IndexedDB (con respaldo en memoria si el navegador lo bloquea). */
(function (root) {
  "use strict";
  const NAME = "caja-viva", VERSION = 1;
  const STORES = {
    products: { keyPath: "id" },
    categories: { keyPath: "id" },
    sales: { keyPath: "id", indexes: [["date", "date"], ["shiftId", "shiftId"]] },
    stockMoves: { keyPath: "id", indexes: [["date", "date"], ["productId", "productId"]] },
    cashMoves: { keyPath: "id", indexes: [["shiftId", "shiftId"]] },
    shifts: { keyPath: "id", indexes: [["openedAt", "openedAt"]] },
    meta: { keyPath: "key" }
  };
  let db = null, memory = null;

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
      r.onsuccess = () => { db = r.result; resolve({ persistent: true }); };
      r.onerror = () => { memory = {}; resolve({ persistent: false }); };
      r.onblocked = () => { memory = {}; resolve({ persistent: false }); };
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
    return value;
  }
  async function del(store, key) {
    if (memory) { mem(store).delete(key); return; }
    await req(db.transaction(store, "readwrite").objectStore(store).delete(key));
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
      tx.oncomplete = () => ok(); tx.onerror = () => ko(tx.error); tx.onabort = () => ko(tx.error || new Error("abortada"));
    });
  }

  async function getMeta(key, fallback) { const v = await get("meta", key); return v ? v.value : fallback; }
  const setMeta = (key, value) => put("meta", { key, value });

  async function exportAll() {
    const out = { app: "caja-viva", version: VERSION, exportedAt: new Date().toISOString(), data: {} };
    for (const s of Object.keys(STORES)) out.data[s] = await all(s);
    return out;
  }
  async function importAll(json) {
    if (!json || json.app !== "caja-viva" || !json.data) throw new Error("El archivo no es un respaldo de Caja Viva.");
    const ops = [];
    for (const s of Object.keys(STORES)) { await clear(s); for (const v of json.data[s] || []) ops.push({ store: s, put: v }); }
    await batch(ops);
  }
  async function wipe() { for (const s of Object.keys(STORES)) await clear(s); }

  root.CVDB = { open, all, get, put, del, clear, batch, getMeta, setMeta, exportAll, importAll, wipe, uid, isPersistent: () => !memory };
})(window);
