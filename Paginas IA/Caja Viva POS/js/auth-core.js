/* Caja Viva · reglas y claves del acceso (sin pantalla). Funciona en el navegador y en Node para las pruebas. */
(function (root) {
  "use strict";
  const ITER = { password: 310000, pin: 100000, recovery: 100000 };
  const MAX_TRIES = 5, MAX_LOCK_MIN = 15;
  const subtle = () => {
    const c = (typeof crypto !== "undefined" && crypto) || (root && root.crypto);
    if (!c || !c.subtle) throw new Error("Este navegador no permite proteger claves aquí. Abre Caja Viva desde https o instalada como app.");
    return c;
  };
  const b64 = buf => { let s = ""; new Uint8Array(buf).forEach(b => (s += String.fromCharCode(b))); return typeof btoa === "function" ? btoa(s) : Buffer.from(s, "binary").toString("base64"); };
  const unb64 = str => typeof atob === "function" ? Uint8Array.from(atob(str), c => c.charCodeAt(0)) : new Uint8Array(Buffer.from(str, "base64"));
  const supported = () => { try { subtle(); return true; } catch (e) { return false; } };

  async function derive(value, salt, iter) {
    const c = subtle();
    const key = await c.subtle.importKey("raw", new TextEncoder().encode(String(value).normalize("NFC")), "PBKDF2", false, ["deriveBits"]);
    return c.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, key, 256);
  }
  /* Protege una clave: nunca se guarda tal cual. type: password | pin | recovery */
  async function newSecret(value, type, iter) {
    const salt = subtle().getRandomValues(new Uint8Array(16)), it = iter || ITER[type] || ITER.password;
    const out = { type, algo: "PBKDF2-SHA256", iter: it, salt: b64(salt), hash: b64(await derive(value, salt, it)) };
    if (type === "pin") out.length = String(value).length;
    return out;
  }
  async function verifySecret(value, secret) {
    if (!secret || !secret.salt || !secret.hash || !(secret.iter > 0)) return false;
    const a = new Uint8Array(await derive(value, unb64(secret.salt), secret.iter)), b = unb64(secret.hash);
    if (a.length !== b.length) return false;
    let diff = 0; for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
    return diff === 0;
  }

  const COMMON = ["12345678", "123456789", "1234567890", "password", "contraseña", "contrasena", "qwertyui", "qwerty123", "11111111", "00000000", "12341234", "87654321", "abc12345", "abcd1234", "iloveyou", "teamo123", "colombia", "colombia1", "venezuela", "bogota123", "medellin", "cali1234", "tienda123", "mitienda", "admin123", "administrador", "cajaviva", "caja1234", "1q2w3e4r", "q1w2e3r4", "asdfghjk", "zxcvbnm1", "password1", "passw0rd", "superman", "princesa", "futbol10", "america1", "millonarios", "nacional", "12121212", "11223344", "123123123", "88888888", "99999999", "55555555", "dragon12", "monkey12", "sunshine", "football"];
  const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "");
  /* Devuelve el problema de la contraseña o "" si sirve. */
  function passwordProblem(pw, ctx) {
    const p = String(pw || "");
    if (p.length < 8) return "Usa al menos 8 caracteres.";
    if (p.length > 128) return "Usa máximo 128 caracteres.";
    const n = norm(p);
    if (COMMON.includes(n) || /^(.)\1+$/.test(n) || /^(0123456789|1234567890|abcdefghij)/.test(n)) return "Esa contraseña es muy común. Prueba con una frase.";
    for (const w of [(ctx || {}).business, (ctx || {}).name]) { const x = norm(w); if (x.length >= 3 && n.includes(x)) return "No uses el nombre de la tienda ni tu nombre."; }
    return "";
  }
  /* 0 a 4: qué tan difícil es de adivinar (aproximado, para la barra). */
  function passwordScore(pw) {
    const p = String(pw || ""); if (!p) return 0;
    let kinds = 0; [/[a-zñ]/, /[A-ZÑ]/, /\d/, /[^A-Za-zÑñ\d]/].forEach(r => r.test(p) && kinds++);
    let s = p.length >= 16 ? 3 : p.length >= 12 ? 2 : p.length >= 8 ? 1 : 0;
    if (kinds >= 3) s++;
    if (passwordProblem(p)) s = Math.min(s, 1);
    return Math.min(4, s);
  }
  const WEAK_PINS = ["0000", "1111", "2222", "3333", "4444", "5555", "6666", "7777", "8888", "9999", "1234", "4321", "1212", "2121", "1122", "0123", "9876", "6789", "1010", "2000", "2020", "2580", "0852", "1357", "2468"];
  function pinProblem(pin) {
    const p = String(pin || "");
    if (!/^\d{4}$/.test(p)) return "El PIN debe tener exactamente 4 números.";
    if (WEAK_PINS.includes(p)) return "Ese PIN es muy fácil de adivinar. Elige otro.";
    return "";
  }

  /* ---- intentos y bloqueo temporal ---- */
  const isLocked = (u, now) => (u && +u.lockedUntil > now) ? +u.lockedUntil - now : 0;
  /* Devuelve los cambios del usuario tras un intento fallido. */
  function afterFail(u, now) {
    const tries = (+u.failedAttempts || 0) + 1;
    if (tries < MAX_TRIES) return { failedAttempts: tries, left: MAX_TRIES - tries };
    const level = +u.lockLevel || 0, minutes = Math.min(MAX_LOCK_MIN, Math.pow(2, level));
    return { failedAttempts: 0, lockLevel: level + 1, lockedUntil: now + minutes * 60000, left: 0, lockedMinutes: minutes };
  }
  const afterSuccess = now => ({ failedAttempts: 0, lockLevel: 0, lockedUntil: 0, lastLoginAt: now });

  /* Código de recuperación: 16 caracteres sin letras que se confundan (0/O, 1/I/L). */
  const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  function recoveryCode() {
    const r = subtle().getRandomValues(new Uint8Array(16)); let s = "";
    r.forEach(b => (s += ALPHA[b % ALPHA.length])); return s;
  }
  const cleanCode = s => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const formatCode = s => (cleanCode(s).match(/.{1,4}/g) || []).join("-");

  /* ---- permisos ---- */
  const CASHIER_VIEWS = ["vender", "caja", "mas"];
  const canView = (user, view) => !user || user.role === "owner" || CASHIER_VIEWS.includes(view);
  const APPROVALS = {
    void_sale: "Anular ventas",
    discount: "Descuentos mayores al límite",
    cash_out: "Retiros de efectivo",
    close_diff: "Cerrar la caja con diferencia"
  };
  /* ¿Esta acción del usuario necesita al dueño? */
  function needsOwner(user, auth, action, info) {
    if (!auth || !auth.enabled || !user || user.role === "owner") return false;
    const on = (auth.approvals || {})[action] !== false;
    if (!on) return false;
    if (action === "discount") { const lim = Number(auth.discountLimit); return (+info || 0) > (Number.isFinite(lim) && auth.discountLimit !== null && auth.discountLimit !== "" ? lim : 10); }
    return true;
  }
  const DEFAULT_AUTH = { enabled: false, autoLockMinutes: 5, discountLimit: 10, approvals: { void_sale: true, discount: true, cash_out: true, close_diff: true }, recovery: null };

  const api = { ITER, MAX_TRIES, supported, newSecret, verifySecret, passwordProblem, passwordScore, pinProblem, isLocked, afterFail, afterSuccess, recoveryCode, cleanCode, formatCode, canView, needsOwner, APPROVALS, CASHIER_VIEWS, DEFAULT_AUTH };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.CVAuthCore = api;
})(typeof window !== "undefined" ? window : globalThis);
