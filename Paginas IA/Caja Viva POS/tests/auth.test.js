const test = require("node:test"), assert = require("node:assert");
const A = require("../js/auth-core.js");

test("la contraseña se protege y se verifica", async () => {
  const s = await A.newSecret("tienda de la esquina 2026", "password", 2000);
  assert.equal(s.type, "password"); assert.ok(s.salt && s.hash);
  assert.ok(!JSON.stringify(s).includes("esquina"));
  assert.equal(await A.verifySecret("tienda de la esquina 2026", s), true);
  assert.equal(await A.verifySecret("tienda de la esquina 2025", s), false);
});
test("dos usuarios con el mismo PIN quedan con hashes distintos (sal)", async () => {
  const a = await A.newSecret("4831", "pin", 1000), b = await A.newSecret("4831", "pin", 1000);
  assert.notEqual(a.hash, b.hash); assert.equal(a.length, 4);
});
test("verificar rechaza un secreto dañado sin lanzar error", async () => {
  assert.equal(await A.verifySecret("x", null), false);
  assert.equal(await A.verifySecret("x", { salt: "", hash: "", iter: 0 }), false);
});
test("reglas de contraseña del dueño", () => {
  assert.match(A.passwordProblem("corta"), /8 caracteres/);
  assert.match(A.passwordProblem("12345678"), /común/);
  assert.match(A.passwordProblem("Colombia"), /común/);
  assert.match(A.passwordProblem("aaaaaaaaaa"), /común/);
  assert.match(A.passwordProblem("donpepe2026!", { business: "Don Pepe" }), /nombre/);
  assert.match(A.passwordProblem("ana-vende-mucho", { name: "Ana" }), /nombre/);
  assert.equal(A.passwordProblem("mangos verdes con sal"), "");
  assert.ok(A.passwordScore("mangos verdes con sal") >= 2);
  assert.ok(A.passwordScore("12345678") <= 1);
});
test("reglas de PIN del cajero", () => {
  assert.match(A.pinProblem("123"), /4 números/);
  assert.match(A.pinProblem("12a4"), /4 números/);
  assert.match(A.pinProblem("1234"), /fácil/);
  assert.match(A.pinProblem("0000"), /fácil/);
  assert.equal(A.pinProblem("4831"), "");
});
test("5 intentos fallidos bloquean y cada bloqueo dura el doble hasta 15 min", () => {
  let u = { failedAttempts: 0, lockLevel: 0 }, now = 1e12;
  for (let i = 1; i <= 4; i++) { const r = A.afterFail(u, now); assert.equal(r.left, 5 - i); u = Object.assign(u, r); }
  let r = A.afterFail(u, now); assert.equal(r.lockedMinutes, 1); assert.equal(A.isLocked(Object.assign({}, u, r), now + 30000) > 0, true);
  u = Object.assign(u, r);
  assert.equal(A.isLocked(u, now + 61000), 0);
  const mins = [];
  for (let k = 0; k < 6; k++) { for (let i = 0; i < 4; i++) Object.assign(u, A.afterFail(u, now)); const x = A.afterFail(u, now); mins.push(x.lockedMinutes); Object.assign(u, x); }
  assert.deepEqual(mins, [2, 4, 8, 15, 15, 15]);
  assert.deepEqual(A.afterSuccess(5), { failedAttempts: 0, lockLevel: 0, lockedUntil: 0, lastLoginAt: 5 });
});
test("código de recuperación: 16 caracteres legibles, se acepta con guiones o minúsculas", () => {
  const c = A.recoveryCode();
  assert.match(c, /^[A-HJKMNP-Z2-9]{16}$/);
  assert.equal(A.cleanCode(A.formatCode(c).toLowerCase()), c);
  assert.equal(A.formatCode("k7qm4xrt9wch2plb"), "K7QM-4XRT-9WCH-2PLB");
});
test("permisos: el cajero solo ve Vender, Caja y Más", () => {
  const cajero = { role: "cashier" }, dueno = { role: "owner" };
  for (const v of ["vender", "caja", "mas"]) assert.equal(A.canView(cajero, v), true);
  for (const v of ["productos", "inventario", "reportes", "ajustes"]) assert.equal(A.canView(cajero, v), false);
  for (const v of ["productos", "ajustes"]) assert.equal(A.canView(dueno, v), true);
  assert.equal(A.canView(null, "ajustes"), true);   // sin usuarios activados, todo abierto como antes
});
test("qué acciones piden al dueño", () => {
  const auth = Object.assign({}, A.DEFAULT_AUTH, { enabled: true }), c = { role: "cashier" };
  assert.equal(A.needsOwner(c, auth, "void_sale"), true);
  assert.equal(A.needsOwner(c, auth, "cash_out"), true);
  assert.equal(A.needsOwner(c, auth, "discount", 10), false);
  assert.equal(A.needsOwner(c, auth, "discount", 10.5), true);
  assert.equal(A.needsOwner({ role: "owner" }, auth, "void_sale"), false);
  assert.equal(A.needsOwner(c, Object.assign({}, auth, { approvals: { void_sale: false } }), "void_sale"), false);
  assert.equal(A.needsOwner(c, Object.assign({}, auth, { enabled: false }), "void_sale"), false);
  assert.equal(A.needsOwner(c, Object.assign({}, auth, { discountLimit: 0 }), "discount", 5), true);   // límite 0: todo descuento pide al dueño
  assert.equal(A.needsOwner(c, Object.assign({}, auth, { discountLimit: 0 }), "discount", 0), false);
});
