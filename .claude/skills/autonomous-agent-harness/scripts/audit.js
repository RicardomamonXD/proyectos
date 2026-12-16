#!/usr/bin/env node
// Auditoría con herramientas reales: axe-core (WCAG, contraste medido) + Playwright (consola, desborde,
// áreas táctiles) + Lighthouse (rendimiento, a11y, SEO, buenas prácticas).
// Uso: node audit.js <carpeta|archivo.html|http(s)://url> [--out DIR] [--no-lighthouse]
// Solo lee y mide; no modifica el proyecto. Devuelve código 1 si hay violaciones serias.
const fs = require('fs'), path = require('path'), http = require('http'), cp = require('child_process');
const TOOLS = path.resolve(__dirname, '..', 'tools');
const args = process.argv.slice(2);
const flag = n => args.includes(n);
const optVal = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const target = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--out');
const outDir = path.resolve(optVal('--out') || 'audit-out');
if (!target || flag('--help') || flag('-h')) { console.error('Uso: node audit.js <carpeta|archivo.html|url> [--out DIR] [--no-lighthouse]'); process.exit(target ? 0 : 2); }

let playwright;
try { playwright = require('playwright'); } catch (e) {
  try { playwright = require(require.resolve('playwright', { paths: [TOOLS, process.cwd(), '/usr/lib/node_modules', '/usr/local/lib/node_modules'] })); }
  catch (e2) { console.error('No se encontró Playwright (npm i -g playwright o usa el del entorno).'); process.exit(2); }
}
let axeSource;
try { axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js', { paths: [TOOLS] }), 'utf8'); }
catch (e) { console.error('Falta axe-core. Ejecuta: cd "' + TOOLS + '" && npm install'); process.exit(2); }
fs.mkdirSync(outDir, { recursive: true });

function serve(root, startFile) {
  return new Promise(res => {
    const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
    const s = http.createServer((q, r) => {
      let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!p.startsWith(root)) { r.writeHead(403); return r.end(); }
      if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
      if (!fs.existsSync(p)) { r.writeHead(404); return r.end('no encontrado'); }
      r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r);
    }).listen(0, '127.0.0.1', () => res({ url: `http://127.0.0.1:${s.address().port}/${startFile || ''}`, close: () => s.close() }));
  });
}

(async () => {
  let server = null, url = target;
  if (!/^https?:\/\//.test(target)) {
    const abs = path.resolve(target); if (!fs.existsSync(abs)) { console.error('No existe: ' + abs); process.exit(2); }
    const isDir = fs.statSync(abs).isDirectory();
    server = await serve(isDir ? abs : path.dirname(abs), isDir ? '' : path.basename(abs)); url = server.url;
  }
  const browser = await playwright.chromium.launch();
  const report = { url: target, viewports: {}, lighthouse: null };
  let serious = 0;
  for (const [name, vp] of [['escritorio', { width: 1280, height: 800 }], ['movil', { width: 375, height: 740 }]]) {
    const page = await browser.newPage({ viewport: vp, hasTouch: name === 'movil' });
    const errs = []; page.on('console', m => m.type() === 'error' && errs.push(m.text())); page.on('pageerror', e => errs.push(String(e)));
    page.on('requestfailed', r => errs.push('request fallida: ' + r.url()));
    page.on('response', r => { if (r.status() >= 400) errs.push('HTTP ' + r.status() + ': ' + r.url()); });
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.addScriptTag({ content: axeSource });
    const axe = await page.evaluate(() => axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } }));
    const violations = axe.violations.map(v => ({
      id: v.id, impact: v.impact, help: v.help, url: v.helpUrl,
      nodes: v.nodes.slice(0, 5).map(n => {
        const d = (n.any[0] || {}).data || {};
        return { target: n.target.join(' '), html: n.html.slice(0, 120), ...(v.id === 'color-contrast' ? { ratio: d.contrastRatio, necesario: d.expectedContrastRatio, fg: d.fgColor, bg: d.bgColor, size: d.fontSize } : {}) };
      })
    }));
    const extra = await page.evaluate(() => {
      const de = document.documentElement;
      const small = [...document.querySelectorAll('a,button,input,select,textarea,[role=button]')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height && (r.width < 24 || r.height < 24) && getComputedStyle(e).display !== 'inline'; })
        .map(e => ({ el: e.tagName.toLowerCase() + (e.id ? '#' + e.id : ''), w: Math.round(e.getBoundingClientRect().width), h: Math.round(e.getBoundingClientRect().height) }));
      return { desborde_horizontal_px: de.scrollWidth - de.clientWidth, objetivos_menores_24px: small, titulo: document.title, lang: de.lang, h1: document.querySelectorAll('h1').length, meta_viewport: !!document.querySelector('meta[name=viewport]'), meta_description: !!document.querySelector('meta[name=description]') };
    });
    await page.screenshot({ path: path.join(outDir, `${name}.png`), fullPage: true });
    report.viewports[name] = { violations, errores_consola: errs, ...extra };
    serious += violations.filter(v => ['serious', 'critical'].includes(v.impact)).length + errs.length + (extra.desborde_horizontal_px > 0 ? 1 : 0);
    await page.close();
  }
  await browser.close();

  if (!flag('--no-lighthouse')) {
    let lhCli = null; try { lhCli = require.resolve('lighthouse/cli/index.js', { paths: [TOOLS] }); } catch (e) {}
    let chrome = process.env.CHROME_PATH || '';
    if (!chrome) { try { const p = playwright.chromium.executablePath(); if (p && fs.existsSync(p)) chrome = p; } catch (e) {} }
    const needNoSandbox = process.platform === 'linux' && typeof process.getuid === 'function' && process.getuid() === 0;
    const chromeFlags = '--chrome-flags=--headless=new' + (needNoSandbox ? ' --no-sandbox' : '');
    const run = !lhCli ? { stderr: 'lighthouse no instalado en tools/ (npm install)' } : await new Promise(res => {
      // asíncrono a propósito: spawnSync bloquearía el servidor local que sirve la página.
      // Se lanza con node + cli/index.js para que funcione igual en Windows, macOS y Linux.
      const p = cp.spawn(process.execPath, [lhCli, url, '--output=json', '--quiet', '--only-categories=performance,accessibility,best-practices,seo', chromeFlags, '--output-path=' + path.join(outDir, 'lighthouse.json')], { env: { ...process.env, ...(chrome ? { CHROME_PATH: chrome } : {}) } });
      let err = ''; p.stderr.on('data', d => err += d);
      const t = setTimeout(() => { p.kill('SIGKILL'); err += ' [timeout 180s]'; }, 180000);
      p.on('close', () => { clearTimeout(t); res({ stderr: err }); });
    });
    try {
      const lh = JSON.parse(fs.readFileSync(path.join(outDir, 'lighthouse.json'), 'utf8'));
      report.lighthouse = { puntajes: Object.fromEntries(Object.entries(lh.categories).map(([k, v]) => [k, Math.round(v.score * 100)])),
        metricas: Object.fromEntries(['first-contentful-paint', 'largest-contentful-paint', 'total-blocking-time', 'cumulative-layout-shift', 'speed-index'].map(k => [k, lh.audits[k] && lh.audits[k].displayValue])),
        fallos: Object.values(lh.audits).filter(a => a.score !== null && a.score < 0.9 && a.scoreDisplayMode !== 'informative' && a.scoreDisplayMode !== 'notApplicable').slice(0, 15).map(a => a.id + ': ' + a.title) };
    } catch (e) { report.lighthouse = { error: 'Lighthouse no produjo resultado', detalle: (run.stderr || '').slice(-400) }; }
  }
  if (server) server.close();
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));

  // Resumen legible
  const L = [`# Auditoría — ${target}`, ''];
  for (const [n, v] of Object.entries(report.viewports)) {
    L.push(`## ${n}`, `- Errores de consola/red: ${v.errores_consola.length}${v.errores_consola.length ? ' → ' + v.errores_consola.join(' | ') : ''}`, `- Desborde horizontal: ${v.desborde_horizontal_px}px`, `- Objetivos táctiles < 24px: ${v.objetivos_menores_24px.length}`, `- h1: ${v.h1}, lang="${v.lang}", viewport: ${v.meta_viewport}, description: ${v.meta_description}`, `- Violaciones axe: ${v.violations.length}`);
    for (const x of v.violations) { L.push(`  - [${x.impact}] ${x.id}: ${x.help}`); for (const nd of x.nodes) L.push(`      · ${nd.target}${nd.ratio ? `  contraste ${nd.ratio}:1 (necesita ${String(nd.necesario).replace(/:1$/, '')}:1, ${nd.fg} sobre ${nd.bg})` : ''}`); }
    L.push('');
  }
  if (report.lighthouse) L.push('## Lighthouse', '```json', JSON.stringify(report.lighthouse, null, 2), '```');
  fs.writeFileSync(path.join(outDir, 'report.md'), L.join('\n'));
  console.log(L.join('\n')); console.log(`\nArchivos: ${outDir}/ (report.md, report.json, escritorio.png, movil.png${report.lighthouse && !report.lighthouse.error ? ', lighthouse.json' : ''})`);
  process.exit(serious ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
