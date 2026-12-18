/* Caja Viva · usuarios y acceso: el dueño entra con contraseña y los cajeros con PIN.
   Opcional: mientras el dueño no lo active, la app funciona como antes. */
(function () {
  "use strict";
  const A = window.CVApp, C = window.CVAuthCore, S = A.S, esc = A.esc, money = A.money, toast = A.toast;
  const $ = A.$, $$ = A.$$;
  const COLORS = ["#ffc857", "#6cc8ff", "#c9a7ff", "#3ddc97", "#ff9e7a", "#ff7ab8", "#9be564", "#7aa2ff", "#ffd6a5", "#f2f4ff"];
  const ROLE = { owner: "Dueño", cashier: "Cajero" };
  const ACTIONS = { login: "Entró", login_fail: "Clave incorrecta", lock: "Bloqueo por intentos", logout: "Bloqueó la caja", auto_lock: "Bloqueo por inactividad", void_sale: "Anuló una venta", big_discount: "Descuento autorizado", cash_out: "Retiro de efectivo", close_shift: "Cerró la caja", user_created: "Creó un usuario", user_disabled: "Desactivó un usuario", user_enabled: "Activó un usuario", pin_changed: "Cambió un PIN", password_changed: "Cambió la contraseña", settings_changed: "Cambió la seguridad", recovery_used: "Usó el código de recuperación", activated: "Activó los usuarios" };

  const U = { users: [], auth: Object.assign({}, C.DEFAULT_AUTH), user: null, locked: false, sel: null, pin: "", checking: false, msg: "", bad: false, last: Date.now() };
  const lockEl = $("#lock"), appEl = $(".app"), tabEl = $(".tabbar");
  // Avisos entre pestañas: bloquear todas a la vez y cerrar la sesión de un usuario al que le cambiaron la clave.
  const chan = "BroadcastChannel" in window ? new BroadcastChannel("caja-viva-acceso") : null;
  const tell = msg => { try { chan && chan.postMessage(msg); } catch (e) {} };
  // Estructura fija: el panel cambia por dentro y el aviso para lectores de pantalla no se vuelve a crear.
  lockEl.innerHTML = `<div class="lk-body" id="lkBody"></div><p class="vh" id="lkLive" aria-live="assertive"></p>`;
  const lkBody = $("#lkBody"), lkLive = $("#lkLive");
  function announce(t) { lkLive.textContent = ""; setTimeout(() => { lkLive.textContent = t; }, 60); }

  /* El evento "close" del diálogo llega un instante después: si ya se abrió otro, ese aviso viejo se ignora. */
  function onDlgClose(fn) { const h = () => { if (A.dlg.open) return; A.dlg.removeEventListener("close", h); fn(); }; A.dlg.addEventListener("close", h); }

  /* ---------- datos ---------- */
  async function load() {
    U.users = (await CVDB.all("users")) || [];
    U.auth = Object.assign({}, C.DEFAULT_AUTH, (await CVDB.getMeta("auth", null)) || {});
    U.auth.approvals = Object.assign({}, C.DEFAULT_AUTH.approvals, U.auth.approvals || {});
  }
  const owners = () => U.users.filter(u => u.role === "owner" && u.active !== false);
  const active = () => U.users.filter(u => u.active !== false).sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name, "es") : a.role === "owner" ? -1 : 1));
  const on = () => !!(U.auth.enabled && owners().length);
  const byId = id => U.users.find(u => u.id === id);
  const initials = n => { const w = String(n).trim().split(/\s+/); return ((w[0] || "?")[0] + (w[1] ? w[1][0] : (w[0] || "").slice(1, 2))).toUpperCase(); };
  const avatar = (u, cls = "av") => `<span class="${cls}" style="background:${esc(u.color || COLORS[0])}" aria-hidden="true">${esc(initials(u.name))}</span>`;
  const when = t => t ? new Date(t).toLocaleString(S.settings.locale, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "Nunca";
  async function saveUser(u) { u.updatedAt = Date.now(); await CVDB.put("users", u); const i = U.users.findIndex(x => x.id === u.id); i < 0 ? U.users.push(u) : (U.users[i] = u); }
  async function saveAuth() { await CVDB.setMeta("auth", U.auth); }
  async function log(action, ref, detail, by) {
    try { await CVDB.put("audit", { id: CVDB.uid(), date: Date.now(), userId: U.user ? U.user.id : null, authorizedBy: by || null, action, ref: ref || null, detail: detail ? String(detail).slice(0, 120) : "" }); } catch (e) { /* el registro nunca frena una venta */ }
  }

  /* ---------- sesión ---------- */
  function applyChrome() {
    const enabled = on(), cashier = enabled && U.user && U.user.role === "cashier";
    $$("[data-nav]").forEach(a => { a.hidden = !!cashier && !C.canView(U.user, a.dataset.nav); });
    const chip = $("#userChip"), lb = $("#lockBtn");
    chip.hidden = !(enabled && U.user); lb.hidden = !enabled;
    if (enabled && U.user) chip.innerHTML = `${avatar(U.user)}<span>${esc(U.user.name)}</span><span class="vh"> · ${ROLE[U.user.role]}</span>`;
    document.body.classList.toggle("is-cashier", !!cashier);
  }
  function setLocked(v) {
    U.locked = v; lockEl.hidden = !v;
    appEl.inert = v; if (tabEl) tabEl.inert = v;
    document.body.classList.toggle("locked", v);
  }
  function lock(reason, fromOtherTab) {
    if (!on()) return;
    if (!fromOtherTab) tell({ type: "lock" });
    if (U.user && reason !== "auto") log("logout");
    U.user = null; U.sel = null; U.pin = ""; U.msg = reason === "auto" ? "La caja se bloqueó por inactividad." : ""; U.bad = false;
    A.closeDialog(); setLocked(true); applyChrome(); renderLock();
  }
  async function enter(u) {
    U.user = u; U.sel = null; U.pin = ""; U.msg = ""; U.last = Date.now();
    setLocked(false); applyChrome(); log("login");
    A.route(); toast(`Hola, ${u.name}.`);
  }

  /* ---------- pantalla de bloqueo ---------- */
  const PAD = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "forgot", "0", "del"];
  let countdown = null;
  let rendering = false, again = false;
  function renderLock() {
    // Quitar el foco antes de reemplazar el panel: un "blur" a mitad del cambio no debe volver a dibujarlo.
    if (rendering) { again = true; return; }
    rendering = true;
    try { if (lkBody.contains(document.activeElement)) document.activeElement.blur(); drawLock(); }
    finally { rendering = false; }
    if (again) { again = false; renderLock(); }
  }
  function drawLock() {
    clearInterval(countdown);
    const keepPw = $("#lkPass") ? $("#lkPass").value : "", keepFor = U._panelFor, hadFocus = document.activeElement && document.activeElement.id;
    const list = active(), sel = U.sel && byId(U.sel);
    const biz = esc(S.settings.business.name);
    const time = new Date().toLocaleString(S.settings.locale, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
    const users = list.map(u => `<button type="button" class="user glass ${sel && sel.id === u.id ? "sel" : ""}" data-user="${esc(u.id)}">${avatar(u)}<span><b>${esc(u.name)}</b> <span class="role ${u.role === "owner" ? "own" : ""}">${ROLE[u.role]}</span><small>${u.lastLoginAt ? "Último ingreso: " + esc(when(u.lastLoginAt)) : "Aún no ha entrado"}</small></span></button>`).join("");
    let panel = `<div class="lk-empty"><p>Elige tu nombre para entrar.</p></div>`;
    if (sel) {
      const wait = C.isLocked(sel, Date.now());
      const head = `<div class="who">${avatar(sel, "av big")}<b id="lkWho">${esc(sel.name)}</b><small>${ROLE[sel.role]}</small></div>`;
      if (wait) {
        panel = `${head}<div class="lockbox glass"><p>Demasiados intentos. Vuelve a intentar en</p><strong class="num" id="lkWait" aria-hidden="true">${fmtWait(wait)}</strong><p>${sel.role === "owner" ? "o usa tu código de recuperación." : `o pide a ${esc((owners()[0] || {}).name || "el dueño")} que te ponga un PIN nuevo.`}</p></div>
          ${sel.role === "owner" ? `<button type="button" class="link" id="lkForgot">Usar el código de recuperación</button>` : ""}`;
        countdown = setInterval(() => { const w = C.isLocked(byId(U.sel) || {}, Date.now()); const el = $("#lkWait"); if (!w || !el) { clearInterval(countdown); renderLock(); } else el.textContent = fmtWait(w); }, 1000);
      } else if (sel.role === "owner") {
        panel = `${head}<form class="pwf" id="lkPw" novalidate><label for="lkPass">Contraseña</label>
          <div class="pw"><input class="input" id="lkPass" type="password" autocomplete="current-password" ${U.checking ? "disabled" : ""}><button type="button" class="eye" id="lkEye" aria-label="Mostrar contraseña" aria-pressed="false">${EYE}</button></div>
          <p class="msg ${U.bad ? "bad" : ""}" id="lkMsg">${esc(U.msg)}</p>
          <button class="btn primary big" ${U.checking ? "disabled" : ""}>${U.checking ? "Verificando…" : "Entrar"}</button>
          <button type="button" class="link" id="lkForgot">¿Olvidaste tu contraseña?</button></form>`;
      } else {
        panel = `${head}<div class="dots ${U.bad ? "err" : ""}" aria-hidden="true">${[0, 1, 2, 3].map(i => `<i class="${i < U.pin.length ? "on" : ""}"></i>`).join("")}</div>
          <p class="msg ${U.bad ? "bad" : ""}" id="lkMsg">${esc(U.msg || (U.checking ? "Verificando…" : "Escribe tu PIN de 4 números"))}</p>
          <div class="pad" role="group" aria-label="Teclado del PIN">${PAD.map(k => k === "forgot" ? `<button type="button" class="t" data-k="forgot">¿Olvidaste tu PIN?</button>` : k === "del" ? `<button type="button" class="t" data-k="del" aria-label="Borrar">Borrar</button>` : `<button type="button" data-k="${k}" ${U.checking ? "disabled" : ""}>${k}</button>`).join("")}</div>`;
      }
    }
    lockEl.className = "lock" + (sel ? " has-sel" : "");
    lkBody.innerHTML = `<div class="lk-list">
        <div class="lk-top"><b><span class="mark" aria-hidden="true">CV</span>${biz}</b><span>${esc(time)}</span></div>
        <h2 id="lkTitle">¿Quién vende?</h2><p class="sub">${U.msg && !sel ? `<span class="warnline">${esc(U.msg)}</span> ` : ""}Toca tu nombre para entrar.</p>
        <div class="users">${users}</div>
        <p class="foot">Los usuarios y sus claves se guardan solo en este equipo.</p>
      </div>
      <div class="lk-panel glass">${sel ? `<button type="button" class="back" id="lkBack">← Cambiar de usuario</button>` : ""}${panel}</div>`;
    U._panelFor = sel ? sel.id : null;
    if ($("#lkPass") && keepPw && keepFor === U._panelFor) $("#lkPass").value = keepPw;   // otra pestaña guardó algo: no se borra lo escrito
    const f = (hadFocus && keepFor === U._panelFor && document.getElementById(hadFocus)) || $("#lkPass") || (sel && !C.isLocked(sel, Date.now()) && sel.role === "cashier" ? $('[data-k="1"]', lockEl) : null) || $(".user.sel", lockEl) || $(".user", lockEl);
    f && f.focus();
  }
  const EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const fmtWait = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

  lockEl.addEventListener("click", e => {
    const u = e.target.closest("[data-user]");
    if (u) { U.sel = u.dataset.user; U.pin = ""; U.msg = ""; U.bad = false; renderLock(); return; }
    if (e.target.closest("#lkBack")) { U.sel = null; U.pin = ""; U.msg = ""; U.bad = false; renderLock(); return; }
    if (e.target.closest("#lkForgot")) { forgot(); return; }
    if (e.target.closest("#lkEye")) { const i = $("#lkPass"), b = $("#lkEye"); const show = i.type === "password"; i.type = show ? "text" : "password"; b.setAttribute("aria-pressed", show); b.setAttribute("aria-label", show ? "Ocultar contraseña" : "Mostrar contraseña"); i.focus(); return; }
    const k = e.target.closest("[data-k]"); if (k) key(k.dataset.k);
  });
  lockEl.addEventListener("submit", e => { if (e.target.id === "lkPw") { e.preventDefault(); tryPassword(); } });
  document.addEventListener("keydown", e => {
    if (!U.locked || A.dlg.open) return;
    const sel = U.sel && byId(U.sel);
    if (!sel || sel.role !== "cashier") return;
    if (/^[0-9]$/.test(e.key)) { e.preventDefault(); key(e.key); }
    else if (e.key === "Backspace") { e.preventDefault(); key("del"); }
    else if (e.key === "Escape") { U.sel = null; U.pin = ""; renderLock(); }
  });
  function key(k) {
    if (U.checking) return;
    const sel = byId(U.sel); if (!sel || C.isLocked(sel, Date.now())) return;
    if (k === "forgot") { toast(`Pide a ${(owners()[0] || {}).name || "el dueño"} que te ponga un PIN nuevo en Ajustes.`); return; }
    if (k === "del") { U.pin = U.pin.slice(0, -1); }
    else { if (U.pin.length >= 4) return; U.pin += k; }
    if (U.bad || U.msg) { U.bad = false; U.msg = ""; const dots = $(".dots", lockEl); dots && dots.classList.remove("err"); const m = $("#lkMsg"); if (m) { m.className = "msg"; m.textContent = "Escribe tu PIN de 4 números"; } }
    $$(".dots i", lockEl).forEach((i, n) => i.classList.toggle("on", n < U.pin.length));
    announce(`${U.pin.length} de 4`);
    if (U.pin.length === 4) tryPin();
  }
  /* Comprueba una clave con las reglas de intentos y bloqueo. Devuelve true si entra. */
  function check(user, value) {
    // Una pestaña a la vez por usuario: así varias pestañas no se saltan el límite de intentos.
    return navigator.locks ? navigator.locks.request("cv-auth-" + user.id, () => checkNow(user, value)) : checkNow(user, value);
  }
  async function checkNow(user, value) {
    const fresh = (await CVDB.get("users", user.id)) || user;   // otra pestaña pudo sumar intentos
    const now = Date.now();
    if (fresh.active === false) return { ok: false, msg: "Este usuario está desactivado." };
    if (C.isLocked(fresh, now)) { Object.assign(user, fresh); return { ok: false, locked: true }; }
    const ok = await C.verifySecret(value, fresh.secret);
    if (ok) { Object.assign(fresh, C.afterSuccess(now)); await saveUser(fresh); return { ok: true, user: fresh }; }
    const r = C.afterFail(fresh, now); const left = r.left; delete r.left; delete r.lockedMinutes;
    Object.assign(fresh, r); await saveUser(fresh);
    const prev = U.user; U.user = fresh; log(r.lockedUntil ? "lock" : "login_fail", null, r.lockedUntil ? "5 intentos" : ""); U.user = prev;
    if (r.lockedUntil) return { ok: false, locked: true };
    return { ok: false, msg: left <= 2 ? `${user.role === "owner" ? "Contraseña" : "PIN"} incorrecto. Te ${left === 1 ? "queda 1 intento" : `quedan ${left} intentos`}.` : `${user.role === "owner" ? "Contraseña incorrecta" : "PIN incorrecto"}. Intenta de nuevo.` };
  }
  async function tryPin() {
    const sel = byId(U.sel); U.checking = true; renderLock();
    try {
      const r = await check(sel, U.pin);
      U.checking = false;
      if (r.ok) return enter(r.user);
      U.pin = ""; U.bad = !r.locked; U.msg = r.msg || ""; renderLock();
      announce(r.locked ? "Demasiados intentos. Espera unos minutos para volver a intentar." : U.msg);
    } catch (err) { U.checking = false; U.pin = ""; U.bad = true; U.msg = err.message; renderLock(); announce(U.msg); }
  }
  async function tryPassword() {
    const sel = byId(U.sel), v = $("#lkPass").value;
    if (!v) { U.bad = true; U.msg = "Escribe tu contraseña."; renderLock(); announce(U.msg); return; }
    U.checking = true; U.msg = ""; renderLock();
    try {
      const r = await check(sel, v);
      U.checking = false;
      if (r.ok) return enter(r.user);
      U.bad = !r.locked; U.msg = r.msg || ""; renderLock();
      announce(r.locked ? "Demasiados intentos. Espera unos minutos o usa tu código de recuperación." : U.msg);
    } catch (err) { U.checking = false; U.bad = true; U.msg = err.message; renderLock(); announce(U.msg); }
  }

  /* Intentos con su propio contador en este equipo: fallar la contraseña del dueño al autorizar
     o el código de recuperación no bloquea la cuenta del dueño. */
  function gate(key, verify) {
    const run = async () => {
      const g = Object.assign({ failedAttempts: 0, lockLevel: 0, lockedUntil: 0 }, (await CVDB.getMeta(key, null)) || {}), now = Date.now();
      if (C.isLocked(g, now)) return { ok: false, locked: true, wait: C.isLocked(g, now) };
      if (await verify()) { await CVDB.setMeta(key, { failedAttempts: 0, lockLevel: g.lockLevel > 0 ? g.lockLevel - 1 : 0, lockedUntil: 0 }); return { ok: true }; }
      const r = C.afterFail(g, now), left = r.left; delete r.left; delete r.lockedMinutes;
      await CVDB.setMeta(key, Object.assign(g, r));
      return { ok: false, locked: !!r.lockedUntil, left };
    };
    return navigator.locks ? navigator.locks.request("cv-gate-" + key, run) : run();
  }
  const waitText = r => r.locked ? `Demasiados intentos. Espera ${Math.max(1, Math.ceil((r.wait || 60000) / 60000))} min para volver a intentar.` : r.left <= 2 ? `No es correcta. ${r.left === 1 ? "Queda 1 intento" : `Quedan ${r.left} intentos`}.` : "No es correcta. Intenta de nuevo.";

  /* ---------- autorización del dueño ---------- */
  function authorize(action, info, label) {
    if (!C.needsOwner(U.user, U.auth, action, info)) return Promise.resolve({ ok: true, by: null });
    const list = owners();
    return new Promise(resolve => {
      let done = false; const finish = v => { if (!done) { done = true; resolve(v); } };
      A.openDialog(`<form class="dlg" id="fAuth" novalidate><h2 id="dlgTitle">Necesitas al dueño</h2>
        <p class="note">${esc(label)} requiere autorización.</p>
        ${list.length > 1 ? `<div class="field"><label for="auWho">Dueño que autoriza</label><select class="input" id="auWho">${list.map(o => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join("")}</select></div>`
          : `<div class="ask">${avatar(list[0])}<div><b>${esc(list[0].name)}</b><br><small class="note">Escribe tu contraseña aquí, sin cerrar la sesión de ${esc(U.user.name)}.</small></div></div>`}
        <div class="field"><label for="auPass">Contraseña del dueño</label><input class="input" id="auPass" type="password" autocomplete="off" autofocus></div>
        <p class="note" id="auMsg" role="alert" style="color:var(--bad)" hidden></p>
        <div class="acts"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary" id="auOk">Autorizar</button></div></form>`, d => {
        d.querySelector("#fAuth").onsubmit = e => {
          e.preventDefault();
          A.busy(d.querySelector("#auOk"), async () => {
            const o = byId(list.length > 1 ? d.querySelector("#auWho").value : list[0].id), m = d.querySelector("#auMsg");
            const v = d.querySelector("#auPass").value;
            if (!v) { m.hidden = false; m.textContent = "Escribe la contraseña del dueño."; return; }
            const r = await gate("authzTries", () => C.verifySecret(v, o.secret));
            if (r.ok) { finish({ ok: true, by: o.id }); A.closeDialog(); return; }
            log("login_fail", null, `contraseña del dueño al autorizar: ${label}`);
            m.hidden = false; m.textContent = r.locked ? waitText(r) : `La contraseña de ${o.name} ${waitText(r).replace(/^No es correcta\. /, "no es correcta. ")}`;
            d.querySelector("#auPass").value = ""; d.querySelector("#auPass").focus();
          });
        };
      });
      onDlgClose(() => finish({ ok: false, by: null }));
    });
  }

  /* El dueño confirma con su contraseña antes de un cambio delicado (por si dejó la sesión abierta). */
  function confirmOwner(label) {
    if (!on() || !U.user || U.user.role !== "owner") return Promise.resolve(true);
    const me = U.user;
    return new Promise(resolve => {
      let done = false; const finish = v => { if (!done) { done = true; resolve(v); } };
      A.openDialog(`<form class="dlg" id="fCo" novalidate><h2 id="dlgTitle">Confirma que eres ${esc(me.name)}</h2>
        <p class="note">${esc(label)} necesita tu contraseña.</p>
        <div class="field"><label for="coPass">Tu contraseña</label><input class="input" id="coPass" type="password" autocomplete="current-password" autofocus></div>
        <p class="note" id="coMsg" role="alert" style="color:var(--bad)" hidden></p>
        <div class="acts"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary" id="coOk">Confirmar</button></div></form>`, d => {
        d.querySelector("#fCo").onsubmit = e => {
          e.preventDefault();
          A.busy(d.querySelector("#coOk"), async () => {
            const v = d.querySelector("#coPass").value, m = d.querySelector("#coMsg");
            if (!v) { m.hidden = false; m.textContent = "Escribe tu contraseña."; return; }
            const r = await gate("authzTries", async () => C.verifySecret(v, ((await CVDB.get("users", me.id)) || me).secret));
            if (r.ok) { finish(true); A.closeDialog(); return; }
            m.hidden = false; m.textContent = waitText(r); d.querySelector("#coPass").value = "";
          });
        };
      });
      onDlgClose(() => finish(false));
    });
  }

  /* ---------- recuperación ---------- */
  function forgot() {
    const sel = byId(U.sel);
    if (!sel || sel.role !== "owner") return;
    if (!U.auth.recovery) { toast("No hay código de recuperación guardado. Restaura un respaldo o borra los datos del navegador."); return; }
    A.openDialog(`<form class="dlg" id="fRec" data-lockok novalidate><h2 id="dlgTitle">Usar el código de recuperación</h2>
      <p class="note">Es el código de 16 caracteres que anotaste al activar los usuarios. Después pondrás una contraseña nueva y recibirás un código nuevo.</p>
      <div class="field"><label for="rcCode">Código de recuperación</label><input class="input" id="rcCode" autocomplete="off" autocapitalize="characters" placeholder="XXXX-XXXX-XXXX-XXXX" autofocus></div>
      <p class="note" id="rcMsg" role="alert" style="color:var(--bad)" hidden></p>
      <div class="acts"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary" id="rcOk">Continuar</button></div></form>`, d => {
      d.querySelector("#fRec").onsubmit = e => {
        e.preventDefault();
        A.busy(d.querySelector("#rcOk"), async () => {
          const m = d.querySelector("#rcMsg"), fresh = (await CVDB.get("users", sel.id)) || sel;
          const r = await gate("recoveryTries", () => C.verifySecret(C.cleanCode(d.querySelector("#rcCode").value), U.auth.recovery));
          if (!r.ok) { m.hidden = false; m.textContent = r.locked ? waitText(r) : `El código no coincide. Revísalo letra por letra. ${waitText(r).replace(/^No es correcta\. ?/, "")}`; return; }
          passwordDialog(fresh, { recovery: true });
        });
      };
    });
  }

  /* ---------- formularios de claves ---------- */
  function meter(pw) { const s = C.passwordScore(pw); return `<div class="meterp" aria-hidden="true"><i style="width:${[6, 30, 55, 80, 100][s]}%;background:${s < 2 ? "var(--bad)" : s < 3 ? "var(--warn)" : "var(--ok)"}"></i></div><small class="note">${["", "Débil", "Aceptable", "Buena", "Muy buena"][s] || ""}</small>`; }
  /* Contraseña del dueño: crear (activación), cambiar o recuperar. */
  function passwordDialog(user, opt = {}) {
    const creating = !user;
    return new Promise(resolve => {
      A.openDialog(`<form class="dlg" id="fPw" ${opt.recovery ? "data-lockok" : ""} novalidate><h2 id="dlgTitle">${creating ? "Crea la cuenta del dueño" : opt.recovery ? "Pon una contraseña nueva" : "Cambiar tu contraseña"}</h2>
        ${creating ? `<p class="note">Con ella entras a todo: reportes, ajustes y usuarios. Paso 1 de 3.</p>
          <div class="field"><label for="pwName">Tu nombre</label><input class="input" id="pwName" maxlength="40" autocomplete="name" autofocus></div>` : ""}
        ${!creating && !opt.recovery ? `<div class="field"><label for="pwOld">Contraseña actual</label><input class="input" id="pwOld" type="password" autocomplete="current-password" autofocus></div>` : ""}
        <div class="field"><label for="pwNew">${creating ? "Contraseña" : "Contraseña nueva"}</label><input class="input" id="pwNew" type="password" autocomplete="new-password" ${opt.recovery ? "autofocus" : ""}><div id="pwMeter">${meter("")}</div></div>
        <div class="field"><label for="pwRep">Escríbela otra vez</label><input class="input" id="pwRep" type="password" autocomplete="new-password"></div>
        <label class="check"><input type="checkbox" id="pwShow">Mostrar lo que escribo</label>
        <p class="note">Mínimo 8 caracteres. Una frase fácil de recordar sirve, como «mangos verdes con sal».</p>
        <p class="note" id="pwMsg" role="alert" style="color:var(--bad)" hidden></p>
        <div class="acts"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary" id="pwOk">${creating ? "Siguiente" : "Guardar contraseña"}</button></div></form>`, d => {
        const q = s => d.querySelector(s), err = t => { q("#pwMsg").hidden = !t; q("#pwMsg").textContent = t; };
        q("#pwNew").oninput = () => { q("#pwMeter").innerHTML = meter(q("#pwNew").value); };
        q("#pwShow").onchange = e => $$("input[type=password],input[data-pw]", d).forEach(i => { i.dataset.pw = "1"; i.type = e.target.checked ? "text" : "password"; });
        q("#fPw").onsubmit = e => {
          e.preventDefault();
          A.busy(q("#pwOk"), async () => {
            const name = creating ? q("#pwName").value.trim() : user.name, pw = q("#pwNew").value;
            if (creating && !name) return err("Escribe tu nombre.");
            const prob = C.passwordProblem(pw, { business: S.settings.business.name === "Mi tienda" ? "" : S.settings.business.name, name });
            if (prob) return err(prob);
            if (pw !== q("#pwRep").value) return err("Las dos contraseñas no coinciden.");
            if (!creating && !opt.recovery) {
              const r = await check(user, q("#pwOld").value);
              if (!r.ok) return err(r.locked ? "Demasiados intentos. Espera unos minutos." : "La contraseña actual no es correcta.");
            }
            try {
              const secret = await C.newSecret(pw, "password");
              if (creating) { resolve({ name, secret }); return; }
              const u = Object.assign((await CVDB.get("users", user.id)) || user, { secret }, C.afterSuccess(Date.now()));
              await saveUser(u);
              if (opt.recovery) {
                const code = await newRecovery();
                U.user = u; log("recovery_used"); A.closeDialog();
                await showCode(code, "Tu código nuevo", "El código anterior ya no sirve.", true);
                enter(u);
              } else { log("password_changed", null, u.name); A.closeDialog(); toast("Contraseña cambiada."); renderPanelAgain(); }
              resolve(true);
            } catch (ex) { err(ex.message); }
          });
        };
      });
      onDlgClose(() => resolve(null));
    });
  }
  /* Cajero: crear o cambiar PIN. */
  function cashierDialog(user) {
    const creating = !user;
    A.openDialog(`<form class="dlg" id="fCa" novalidate><h2 id="dlgTitle">${creating ? "Agregar cajero" : `PIN nuevo para ${esc(user.name)}`}</h2>
      ${creating ? `<div class="field"><label for="caName">Nombre</label><input class="input" id="caName" maxlength="40" autocomplete="off" autofocus></div>` : ""}
      <div class="form"><div class="field"><label for="caPin">PIN de 4 números</label><input class="input num" id="caPin" type="password" inputmode="numeric" maxlength="4" autocomplete="off" ${creating ? "" : "autofocus"}></div>
      <div class="field"><label for="caRep">Escríbelo otra vez</label><input class="input num" id="caRep" type="password" inputmode="numeric" maxlength="4" autocomplete="off"></div></div>
      <p class="note">${creating ? "Dale el PIN en persona. Lo puede usar para vender, abrir la caja y cerrarla." : "El PIN anterior deja de funcionar enseguida."}</p>
      <p class="note" id="caMsg" role="alert" style="color:var(--bad)" hidden></p>
      <div class="acts"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary" id="caOk">${creating ? "Agregar" : "Guardar PIN"}</button></div></form>`, d => {
      const q = s => d.querySelector(s), err = t => { q("#caMsg").hidden = !t; q("#caMsg").textContent = t; };
      q("#fCa").onsubmit = e => {
        e.preventDefault();
        A.busy(q("#caOk"), async () => {
          const name = creating ? q("#caName").value.trim() : user.name, pin = q("#caPin").value.trim();
          if (creating && !name) return err("Escribe el nombre del cajero.");
          if (creating && active().some(u => u.name.toLowerCase() === name.toLowerCase())) return err("Ya hay un usuario con ese nombre. Agrega el apellido o una inicial.");
          const prob = C.pinProblem(pin); if (prob) return err(prob);
          if (pin !== q("#caRep").value.trim()) return err("Los dos PIN no coinciden.");
          const secret = await C.newSecret(pin, "pin");
          if (creating) {
            const u = { id: CVDB.uid(), name, role: "cashier", color: COLORS[(U.users.length) % COLORS.length], secret, active: true, failedAttempts: 0, lockedUntil: 0, lockLevel: 0, lastLoginAt: null, createdAt: Date.now(), deviceId: U.auth.deviceId || null };
            await saveUser(u); log("user_created", null, name); toast(`${name} ya puede entrar con su PIN.`);
          } else {
            const u = Object.assign((await CVDB.get("users", user.id)) || user, { secret }, C.afterSuccess(user.lastLoginAt || null)); u.lastLoginAt = user.lastLoginAt || null;
            await saveUser(u); log("pin_changed", null, u.name); tell({ type: "revoke", id: u.id }); toast(`PIN de ${u.name} cambiado.`);
          }
          A.closeDialog(); renderPanelAgain();
        });
      };
    });
  }
  async function newRecovery() {
    const code = C.recoveryCode();
    U.auth.recovery = await C.newSecret(code, "recovery");
    await saveAuth();
    return code;
  }
  function showCode(code, title, extra, lockok) {
    return new Promise(resolve => {
      const pretty = C.formatCode(code);
      A.openDialog(`<div class="dlg" ${lockok ? "data-lockok" : ""}><h2 id="dlgTitle">${esc(title)}</h2>
        <p class="note">Si olvidas tu contraseña, este código es la única forma de entrar sin borrar los datos. ${esc(extra || "")}</p>
        <div class="code" aria-label="Código: ${esc(pretty.split("").join(" "))}">${pretty.split("-").map(p => `<span>${esc(p)}</span>`).join("")}</div>
        <div class="warnbox"><b>Anótalo en papel</b> y guárdalo fuera de la caja. No se vuelve a mostrar y nadie, ni Caja Viva, puede recuperarlo.</div>
        <div class="acts"><button type="button" class="btn" id="cdDl">Descargar como archivo</button><button type="button" class="btn primary" data-close>Ya lo anoté</button></div></div>`, d => {
        d.querySelector("#cdDl").onclick = () => {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(new Blob([`Caja Viva · ${S.settings.business.name}\nCódigo de recuperación del dueño: ${pretty}\nGuárdalo fuera de la caja.\n`], { type: "text/plain" }));
          a.download = "caja-viva-codigo-de-recuperacion.txt"; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
        };
      });
      onDlgClose(() => resolve());
    });
  }

  /* ---------- activación (3 pasos) ---------- */
  async function activate() {
    if (!C.supported()) { toast("Este navegador no permite proteger claves aquí. Abre Caja Viva desde https o instalada como app."); return; }
    const r = await passwordDialog(null);
    if (!r) return;
    const owner = { id: CVDB.uid(), name: r.name, role: "owner", color: COLORS[0], secret: r.secret, active: true, failedAttempts: 0, lockedUntil: 0, lockLevel: 0, lastLoginAt: Date.now(), createdAt: Date.now() };
    U.auth.deviceId = U.auth.deviceId || CVDB.uid(); owner.deviceId = U.auth.deviceId;
    const code = C.recoveryCode();
    U.auth.recovery = await C.newSecret(code, "recovery");
    U.auth.enabled = true;
    await CVDB.batch([{ store: "users", put: owner }, { store: "meta", put: { key: "auth", value: U.auth } }]);
    await load(); U.user = byId(owner.id); log("activated", null, owner.name);
    A.closeDialog();
    if (U.locked) return;
    await showCode(code, "Paso 2 de 3: guarda tu código de recuperación");
    if (U.locked || !U.user) return;   // se bloqueó mientras se mostraba el código: el paso 3 queda para Ajustes
    applyChrome(); A.route();
    A.openDialog(`<div class="dlg"><h2 id="dlgTitle">Paso 3 de 3: agrega a tus cajeros</h2><p class="note">Cada cajero entra con su nombre y un PIN de 4 números. Puedes hacerlo ahora o después en Ajustes.</p>
      <div class="acts"><button type="button" class="btn ghost" data-close>Después</button><button type="button" class="btn primary" id="acAdd">Agregar cajero</button></div></div>`, d => { d.querySelector("#acAdd").onclick = () => cashierDialog(null); });
    toast("Usuarios activados. La app pedirá entrar desde ahora.");
  }

  /* ---------- Ajustes › Usuarios (solo el dueño) ---------- */
  let panelEl = null;
  function renderPanelAgain() { if (panelEl && panelEl.isConnected) renderPanel(panelEl); }
  async function renderPanel(el) {
    panelEl = el;
    await load();
    if (!owners().length) {
      el.innerHTML = `<h2 id="uTitle">Usuarios y acceso</h2>
        <p class="note" style="margin-bottom:12px">Hoy cualquiera que abra la app puede hacer todo. Al activar usuarios, tú entras con contraseña y tus cajeros con un PIN de 4 números. Los cajeros solo venden y manejan la caja: no ven reportes ni cambian productos, inventario o ajustes.</p>
        ${C.supported() ? `<button class="btn primary" type="button" id="uAct">Activar usuarios</button>` : `<p class="note" style="color:var(--warn)">Para activar usuarios abre Caja Viva desde https o instalada como app.</p>`}`;
      $("#uAct", el) && ($("#uAct", el).onclick = activate);
      return;
    }
    const audit = (await CVDB.all("audit")).sort((a, b) => b.date - a.date).slice(0, 25);
    const list = U.users.slice().sort((a, b) => (a.active === false) - (b.active === false) || (a.role === b.role ? a.name.localeCompare(b.name, "es") : a.role === "owner" ? -1 : 1));
    const ap = U.auth.approvals;
    el.innerHTML = `<h2 id="uTitle">Usuarios y acceso <small>${active().length} activos</small></h2>
      <div class="ulist">${list.map(u => `<div class="it ${u.active === false ? "off" : ""}">${avatar(u)}<div><b>${esc(u.name)}</b> <span class="role ${u.role === "owner" ? "own" : ""}">${ROLE[u.role]}</span>${u.active === false ? ` <span class="tag">Desactivado</span>` : ""}<small>${U.user && U.user.id === u.id ? "Conectado ahora" : "Último ingreso: " + esc(when(u.lastLoginAt))}${C.isLocked(u, Date.now()) ? " · bloqueado por intentos" : ""}</small></div>
        <span class="acts">${u.role === "owner" ? (U.user && U.user.id === u.id ? `<button class="btn sm" type="button" data-pw="${esc(u.id)}">Cambiar contraseña</button>` : "")
          : `${u.active !== false ? `<button class="btn sm" type="button" data-pin="${esc(u.id)}">Cambiar PIN</button>` : ""}<button class="btn sm ${u.active !== false ? "bad" : ""}" type="button" data-toggle="${esc(u.id)}">${u.active !== false ? "Desactivar" : "Activar"}</button>`}</span></div>`).join("")}</div>
      <button class="btn primary" type="button" id="uAdd" style="margin-top:12px">Agregar cajero</button>
      <h3 class="subh">Seguridad</h3>
      <form id="fSec" novalidate class="form">
        <label class="check full"><input type="checkbox" id="sEn" ${U.auth.enabled ? "checked" : ""}>Pedir entrar al abrir la app</label>
        <p class="note full" style="margin-top:-8px">Si lo apagas, cualquiera entra a todo, como antes. Los usuarios no se borran.</p>
        <div class="field"><label for="sLock">Bloquear la caja si nadie la usa durante</label><select class="input" id="sLock">${[1, 5, 15, 30].map(m => `<option value="${m}" ${+U.auth.autoLockMinutes === m ? "selected" : ""}>${m} ${m === 1 ? "minuto" : "minutos"}</option>`).join("")}</select></div>
        <div class="field"><label for="sLim">Descuento máximo sin autorización (%)</label><input class="input num" id="sLim" inputmode="decimal" value="${esc(U.auth.discountLimit)}"></div>
        <fieldset class="full" style="border:0;padding:0;margin:0"><legend class="lbl" style="margin-bottom:4px">El cajero necesita tu contraseña para</legend>
          ${Object.entries(C.APPROVALS).map(([k, v]) => `<label class="check"><input type="checkbox" data-ap="${k}" ${ap[k] !== false ? "checked" : ""}>${esc(v)}</label>`).join("")}</fieldset>
        <div class="full" style="display:flex;gap:10px;flex-wrap:wrap;justify-content:flex-end"><button type="button" class="btn" id="sCode">Nuevo código de recuperación</button><button class="btn primary">Guardar seguridad</button></div>
      </form>
      <h3 class="subh">Actividad reciente</h3>
      ${audit.length ? `<div class="scroll"><table class="tbl stack"><thead><tr><th>Cuándo</th><th>Quién</th><th>Qué</th><th>Detalle</th></tr></thead><tbody>${audit.map(a => `<tr><td data-l="Cuándo">${esc(when(a.date))}</td><td data-l="Quién">${esc(a.userId ? nameOf(a.userId) : "—")}</td><td data-l="Qué">${esc(ACTIONS[a.action] || a.action)}${a.authorizedBy ? ` <span class="tag ok">autorizó ${esc(nameOf(a.authorizedBy))}</span>` : ""}</td><td data-l="Detalle">${esc([a.ref, a.detail].filter(Boolean).join(" · ")) || "—"}</td></tr>`).join("")}</tbody></table></div>` : `<p class="note">Todavía no hay actividad.</p>`}`;
    $("#uAdd", el).onclick = () => cashierDialog(null);
    el.onclick = async e => {
      const pw = e.target.closest("[data-pw]"); if (pw) { passwordDialog(byId(pw.dataset.pw)); return; }
      const pn = e.target.closest("[data-pin]"); if (pn) { cashierDialog(byId(pn.dataset.pin)); return; }
      const tg = e.target.closest("[data-toggle]");
      if (tg) {
        const u = Object.assign({}, byId(tg.dataset.toggle)); const off = u.active !== false;
        if (!off && active().some(x => x.name.toLowerCase() === u.name.toLowerCase())) { toast("Ya hay un usuario activo con ese nombre."); return; }
        u.active = !off; if (u.active) Object.assign(u, C.afterSuccess(u.lastLoginAt || null), { lastLoginAt: u.lastLoginAt || null });
        await saveUser(u); log(off ? "user_disabled" : "user_enabled", null, u.name); if (off) tell({ type: "revoke", id: u.id }); toast(off ? `${u.name} ya no puede entrar. Sus ventas siguen firmadas con su nombre.` : `${u.name} puede entrar otra vez.`); renderPanelAgain();
      }
    };
    $("#sCode", el).onclick = async () => { if (!(await confirmOwner("Crear un código de recuperación nuevo"))) return; const code = await newRecovery(); log("settings_changed", null, "código de recuperación nuevo"); await showCode(code, "Tu código nuevo", "El código anterior ya no sirve."); };
    $("#fSec", el).onsubmit = async e => {
      e.preventDefault();
      const lim = CV.parseMoney($("#sLim", el).value);
      if (!(lim >= 0 && lim <= 100)) { toast("El límite de descuento debe estar entre 0 y 100 %."); return; }
      const en = $("#sEn", el).checked;
      if (!(await confirmOwner("Cambiar la seguridad"))) { renderPanelAgain(); return; }
      if (!en && U.auth.enabled) {
        const ok = await new Promise(res => { A.openDialog(`<div class="dlg"><h2 id="dlgTitle">Dejar de pedir entrar</h2><p class="note">Cualquier persona que abra la app podrá ver reportes, cambiar precios y ajustes, y anular ventas. Los usuarios quedan guardados para volver a activarlo.</p><div class="acts"><button type="button" class="btn ghost" data-close>Cancelar</button><button type="button" class="btn bad" id="dOk">Dejar de pedir</button></div></div>`, d => { d.querySelector("#dOk").onclick = () => { res(true); A.closeDialog(); }; }); onDlgClose(() => res(false)); });
        if (!ok) { $("#sEn", el).checked = true; return; }
      }
      U.auth.enabled = en; U.auth.autoLockMinutes = +$("#sLock", el).value || 5; U.auth.discountLimit = CV.round(lim, 2);
      $$("[data-ap]", el).forEach(i => { U.auth.approvals[i.dataset.ap] = i.checked; });
      await saveAuth(); log("settings_changed", null, en ? "acceso activo" : "acceso apagado");
      applyChrome(); toast("Seguridad guardada.");
      if (en && !U.user) { lock(); return; }
      renderPanelAgain();
    };
  }

  /* ---------- inactividad ---------- */
  const idle = () => on() && !U.locked && U.user && !S.saving && Date.now() - U.last > (+U.auth.autoLockMinutes || 5) * 60000;
  function idleCheck() { if (idle()) { log("auto_lock"); lock("auto"); return true; } return false; }
  // Tras suspender el equipo los relojes no corren: el primer toque revisa el tiempo antes de contar como uso.
  ["pointerdown", "keydown", "wheel", "touchstart", "input"].forEach(ev => document.addEventListener(ev, e => {
    if (idleCheck()) { if (ev !== "input" && !lockEl.contains(e.target)) { e.preventDefault(); e.stopPropagation(); } return; }
    U.last = Date.now();
  }, { capture: true }));
  document.addEventListener("visibilitychange", () => { if (!document.hidden) idleCheck(); });
  window.addEventListener("pageshow", idleCheck);
  setInterval(idleCheck, 10000);
  if (chan) chan.addEventListener("message", e => {
    const m = e.data || {};
    if (m.type === "lock" && on() && !U.locked) lock("other", true);
    if (m.type === "revoke" && U.user && U.user.id === m.id && !U.locked) { lock("revoked", true); }
  });
  $("#lockBtn").addEventListener("click", () => lock());

  /* ---------- inicio y sincronización ---------- */
  async function init() {
    await load();
    if (on()) { setLocked(true); renderLock(); } else setLocked(false);
    applyChrome();
  }
  /* Releer usuarios (otra pestaña, restauración o borrado). force: tras restaurar, volver a pedir entrar. */
  async function reload(force) {
    await load();
    if (!on()) { U.user = null; setLocked(false); applyChrome(); return; }
    const me = U.user && byId(U.user.id);
    const changed = me && U.user.secret && me.secret && me.secret.hash !== U.user.secret.hash;
    if (force || !me || me.active === false || me.role !== U.user.role || changed) { U.user = null; setLocked(true); renderLock(); }
    else { U.user = me; if (U.locked) renderLock(); }
    applyChrome();
  }
  const nameOf = id => { const u = byId(id); return u ? u.name : "Usuario borrado"; };

  window.CVAuth = {
    init, reload, lock: () => lock(), renderPanel, authorize, log, nameOf,
    userId: () => (on() && U.user ? U.user.id : null),
    isCashier: () => !!(on() && U.user && U.user.role === "cashier"),
    isOwner: () => !!(on() && U.user && U.user.role === "owner"),
    confirmOwner,
    isLocked: () => U.locked,
    canView: v => !on() || (U.user ? C.canView(U.user, v) : C.CASHIER_VIEWS.includes(v)),
    needsOwner: (action, info) => C.needsOwner(U.user, U.auth, action, info),
    _state: U
  };
})();
