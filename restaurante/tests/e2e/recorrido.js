// Recorrido de punta a punta en un navegador real (Playwright) + medición en cada pantalla.
//
// Uso:  node tests/e2e/recorrido.js [--url http://127.0.0.1:8765] [--out carpeta] [--axe ruta/axe.min.js]
// Requiere el servidor corriendo con una base de datos VACÍA (ver tests/e2e/README.md).
//
// Simula un día completo: el admin configura el restaurante, crea menú, mesas y cuentas;
// el mesero toma un pedido desde el celular; cocina lo marca listo desde la tablet;
// el cajero abre caja, cobra y cierra. En cada pantalla mide accesibilidad (axe-core),
// errores de consola, desborde horizontal y botones demasiado pequeños para el dedo,
// y guarda una captura. Sale con código 1 si algo falla.

const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const URL = opt('--url', 'http://127.0.0.1:8765');
const OUT = opt('--out', 'e2e-out');
const AXE = opt('--axe', path.join(__dirname, '..', '..', '..', '.claude', 'skills',
  'autonomous-agent-harness', 'tools', 'node_modules', 'axe-core', 'axe.min.js'));

const DISPOSITIVOS = {
  celular: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  tablet: { viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true },
  pc: { viewport: { width: 1366, height: 800 } },
};

const hallazgos = [];
const pasos = [];
let fallos = 0;
let capturas = 0;

function fallo(msg) { fallos++; hallazgos.push(`FALLO: ${msg}`); console.log(`  ✗ ${msg}`); }
function ok(msg) { pasos.push(msg); console.log(`  ✓ ${msg}`); }

async function medir(page, nombre) {
  const axeSrc = fs.readFileSync(AXE, 'utf8');
  await page.addScriptTag({ content: axeSrc });
  const r = await page.evaluate(async () => {
    const res = await window.axe.run(document, { resultTypes: ['violations'] });
    const v = res.violations
      .filter((x) => ['serious', 'critical'].includes(x.impact))
      .map((x) => ({ id: x.id, impacto: x.impact, nodos: x.nodes.slice(0, 3).map((n) => n.target.join(' ') + ' ' + (n.any[0]?.message || '')) }));
    const desborde = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    const chicos = [...document.querySelectorAll('a, button, input, select, textarea')]
      .filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && (b.height < 24 || b.width < 24) && e.type !== 'hidden' && e.type !== 'checkbox'; })
      .map((e) => `${e.tagName.toLowerCase()} "${(e.innerText || e.name || '').trim().slice(0, 30)}" ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`);
    return { v, desborde, chicos };
  });
  const archivo = `${String(++capturas).padStart(2, '0')}-${nombre}.png`;
  await page.screenshot({ path: path.join(OUT, archivo), fullPage: true });
  for (const x of r.v) fallo(`[${nombre}] axe ${x.id} (${x.impacto}): ${x.nodos.join(' | ')}`);
  if (r.desborde > 0) fallo(`[${nombre}] desborde horizontal de ${r.desborde}px`);
  if (r.chicos.length) hallazgos.push(`AVISO [${nombre}] objetivos táctiles < 24px: ${r.chicos.join(', ')}`);
}

async function nuevaPagina(browser, dispositivo, etiqueta) {
  const ctx = await browser.newContext({ ...DISPOSITIVOS[dispositivo], locale: 'es-CO' });
  const page = await ctx.newPage();
  page.on('dialog', (d) => d.accept());
  page.on('console', (m) => { if (m.type() === 'error') fallo(`[${etiqueta}] consola: ${m.text()}`); });
  page.on('pageerror', (e) => fallo(`[${etiqueta}] error JS: ${e.message}`));
  page.on('response', (r) => { if (r.status() >= 500) fallo(`[${etiqueta}] ${r.status()} en ${r.url()}`); });
  return { ctx, page };
}

async function entrar(page, usuario, clave) {
  await page.goto(`${URL}/entrar`);
  await page.getByLabel('Usuario').fill(usuario);
  await page.getByLabel('Clave').fill(clave);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForLoadState();
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();

  // 1. Admin en el PC: configurar, menú, mesas, cuentas.
  console.log('Admin (PC)');
  const { page: admin } = await nuevaPagina(browser, 'pc', 'admin');
  await admin.goto(URL);
  if (!admin.url().endsWith('/configurar')) fallo('una base vacía debería pedir configurar');
  await medir(admin, 'configurar');
  await admin.getByLabel('Nombre del restaurante').fill('La Fonda de Prueba');
  await admin.getByLabel('Tu nombre').fill('Ricardo');
  await admin.getByLabel('Usuario').fill('admin');
  await admin.getByLabel('Clave', { exact: true }).fill('clave123');
  await admin.getByLabel('Repite la clave').fill('clave123');
  await admin.getByRole('button', { name: 'Crear restaurante' }).click();
  await admin.waitForLoadState();
  if (admin.url().includes('/entrar')) { await medir(admin, 'entrar'); await entrar(admin, 'admin', 'clave123'); }
  ok('restaurante configurado');
  await medir(admin, 'inicio-admin');

  await admin.goto(`${URL}/menu`);
  for (const c of ['Platos fuertes', 'Bebidas']) {
    await admin.locator('form[action="/menu/categorias"]').getByLabel('Nombre').fill(c);
    await admin.getByRole('button', { name: 'Crear categoría' }).click();
    await admin.waitForLoadState();
  }
  const prod = admin.locator('form[action="/menu/productos"]');
  const productos = [
    ['Platos fuertes', 'Bandeja paisa con chicharrón, frijoles, arroz, huevo, aguacate y arepa', '28.000', false],
    ['Platos fuertes', 'Sancocho', '22000', false],
    ['Bebidas', 'Limonada de coco', '7000', true, '2'],
  ];
  for (const [cat, nombre, precio, stock, cuanto] of productos) {
    await prod.locator('select[name="categoria_id"]').selectOption({ label: cat });
    await prod.getByLabel('Nombre').fill(nombre);
    await prod.getByLabel('Precio (pesos)').fill(precio);
    if (stock) { await prod.getByLabel(/Controlar stock/).check(); await prod.getByLabel('Stock inicial').fill(cuanto); }
    await prod.getByRole('button', { name: 'Crear producto' }).click();
    await admin.waitForLoadState();
  }
  ok('menú creado (3 productos, uno con stock)');
  await medir(admin, 'menu');

  await admin.goto(`${URL}/mesas/gestionar`);
  for (const n of ['1', '2', '3']) {
    await admin.locator('form[action="/mesas/gestionar"]').getByLabel('Número o nombre').fill(n);
    await admin.getByRole('button', { name: 'Crear mesa' }).click();
    await admin.waitForLoadState();
  }
  await admin.locator('form[action="/domiciliarios"]').getByLabel('Nombre').fill('Pedro');
  await admin.getByRole('button', { name: 'Crear domiciliario' }).click();
  await admin.waitForLoadState();
  ok('3 mesas y un domiciliario');
  await medir(admin, 'local');

  await admin.goto(`${URL}/usuarios`);
  for (const [nombre, usuario, rol] of [['Ana', 'ana', 'mesero'], ['Luis', 'luis', 'cocina'], ['Caro', 'caro', 'cajero']]) {
    const f = admin.locator('form[action="/usuarios"]');
    await f.getByLabel('Nombre').fill(nombre);
    await f.getByLabel('Usuario').fill(usuario);
    await f.locator('select[name="rol"]').selectOption(rol);
    await f.getByLabel('Clave', { exact: true }).fill('clave123');
    await f.getByLabel('Repite la clave').fill('clave123');
    await f.getByRole('button', { name: 'Crear usuario' }).click();
    await admin.waitForLoadState();
  }
  ok('cuentas de mesero, cocina y cajero');
  await medir(admin, 'usuarios');
  await admin.goto(`${URL}/conectar`);
  await medir(admin, 'conectar');

  // 2. Cajero abre caja (PC).
  console.log('Cajero (PC)');
  const { page: caja } = await nuevaPagina(browser, 'pc', 'cajero');
  await entrar(caja, 'caro', 'clave123');
  await caja.goto(`${URL}/caja`);
  await medir(caja, 'caja-cerrada');
  await caja.getByLabel('Base en efectivo').fill('50.000');
  await caja.getByRole('button', { name: 'Abrir caja' }).click();
  await caja.waitForLoadState();
  ok('caja abierta con base de 50.000');

  // 3. Mesero en el celular: mesa 1, bandeja + 2 limonadas, enviar a cocina.
  console.log('Mesero (celular)');
  const { page: mesero } = await nuevaPagina(browser, 'celular', 'mesero');
  await entrar(mesero, 'ana', 'clave123');
  await medir(mesero, 'inicio-mesero');
  await mesero.goto(`${URL}/mesas`);
  await medir(mesero, 'mesas');
  await mesero.locator('button.mesa', { hasText: '1' }).first().click();
  await mesero.waitForLoadState();
  await mesero.getByRole('button', { name: /Bandeja paisa/ }).click();
  await mesero.waitForLoadState();
  await mesero.getByRole('button', { name: /Limonada de coco/ }).click();
  await mesero.waitForLoadState();
  await mesero.getByRole('button', { name: /Limonada de coco/ }).click();
  await mesero.waitForLoadState();
  const agotada = await mesero.getByRole('button', { name: /Limonada de coco/ }).isDisabled();
  if (!agotada) fallo('la limonada debería quedar agotada tras pedir las 2 que había');
  else ok('stock: la limonada se agota en el menú del mesero');
  await medir(mesero, 'pedido-mesero');
  await mesero.getByRole('button', { name: 'Enviar a cocina' }).click();
  await mesero.waitForLoadState();
  ok('pedido enviado a cocina');

  // 4. Cocina en la tablet: ve la comanda y la marca lista.
  console.log('Cocina (tablet)');
  const { page: cocina } = await nuevaPagina(browser, 'tablet', 'cocina');
  await entrar(cocina, 'luis', 'clave123');
  await cocina.goto(`${URL}/cocina`);
  if (!(await cocina.getByText(/Bandeja paisa/).count())) fallo('la comanda no aparece en cocina');
  await medir(cocina, 'cocina');
  await cocina.getByRole('button', { name: 'Todo listo' }).click();
  await cocina.waitForLoadState();
  ok('cocina marcó todo listo');

  // 5. El mesero ve la mesa en verde.
  await mesero.goto(`${URL}/mesas`);
  if (!(await mesero.locator('button.mesa.con-listos').count())) fallo('la mesa no se resalta como lista');
  else ok('la mesa aparece con platos listos');

  // 6. Cajero cobra y cierra.
  await caja.goto(`${URL}/pedidos`);
  await medir(caja, 'pedidos');
  await caja.getByRole('link', { name: /Mesa 1/ }).first().click();
  await caja.waitForLoadState();
  await medir(caja, 'pedido-cajero');
  await caja.getByRole('button', { name: /^Cobrar/ }).click();
  await caja.waitForLoadState();
  ok('pedido cobrado');
  await caja.goto(`${URL}/caja`);
  await medir(caja, 'caja-abierta');
  await caja.getByLabel('Efectivo contado').fill('92000');
  await caja.getByRole('button', { name: 'Cerrar caja' }).click();
  await caja.waitForLoadState();
  const informe = await caja.content();
  if (!/42\.000/.test(informe)) fallo('el informe no muestra la venta de $42.000');
  else ok('caja cerrada; el informe muestra $42.000 vendidos');
  await medir(caja, 'informe');

  await browser.close();
  const md = ['# Recorrido de punta a punta', '', `Servidor: ${URL}`, '', '## Pasos', ...pasos.map((p) => `- ${p}`),
    '', '## Hallazgos', ...(hallazgos.length ? hallazgos.map((h) => `- ${h}`) : ['- Ninguno'])].join('\n');
  fs.writeFileSync(path.join(OUT, 'informe.md'), md);
  console.log(`\n${pasos.length} pasos, ${fallos} fallos, ${hallazgos.length - fallos} avisos. Informe: ${OUT}/informe.md`);
  process.exit(fallos ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(2); });
