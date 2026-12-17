"""Pruebas de extremo a extremo de Caja Viva (Playwright).
Ejecutar desde la carpeta del proyecto:  python3 tests/e2e.py
"""
import asyncio, http.server, threading, functools, json, os, sys, tempfile
from playwright.async_api import async_playwright, expect

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 8811
URL = f"http://127.0.0.1:{PORT}/"
results = []

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def serve():
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()

async def check(name, coro):
    try:
        await coro
        results.append((name, "OK", ""))
    except Exception as e:
        results.append((name, "FALLA", repr(e)[:1500]))

def money_text(n):
    return "$\u00a0" + f"{n:,}".replace(",", ".")

async def num(pg, sel):
    t = await pg.text_content(sel)
    return int("".join(ch for ch in t if ch.isdigit()) or 0)

async def desktop(b):
    ctx = await b.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True)
    pg = await ctx.new_page(); errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("console", lambda m: m.type == "error" and errors.append(m.text))
    await pg.goto(URL, wait_until="networkidle"); await pg.wait_for_timeout(600)

    async def t_seed():
        assert await pg.locator(".tile").count() == 18, "deben cargarse 18 productos de ejemplo"
    await check("Primera apertura carga 18 productos de ejemplo", t_seed())

    async def t_sale():
        stock_before = await num(pg, '[data-add="p1"] .st')
        for pid in ["p1", "p1", "p5"]: await pg.click(f'[data-add="{pid}"]')
        assert await num(pg, "#tkTotal") == 3500 * 2 + 6500
        await pg.click("#tkDisc"); await pg.fill("#dPct", "10"); await pg.click("#fDisc button.primary")
        assert await num(pg, "#tkTotal") == 12150, await pg.text_content("#tkTotal")
        await pg.click("#tkPay"); await pg.fill("#base", "100000"); await pg.click("#fShift button.primary")
        await pg.fill("#paid", "10000"); assert await pg.is_disabled("#pOk"), "no debe dejar cobrar si falta dinero"
        await pg.fill("#paid", "20000"); assert await num(pg, "#chg strong") == 7850
        await pg.click("#pOk"); await expect(pg.locator("#dlgTitle")).to_contain_text("CV-000001")
        await pg.keyboard.press("Escape")
        assert await num(pg, '[data-add="p1"] .st') == stock_before - 2
    await check("Venta con descuento, apertura de caja y cambio", t_sale())

    async def t_persist():
        await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(500)
        assert "CV-000002" in await pg.text_content("#tkNum"), "el consecutivo debe seguir después de recargar"
        assert "abierta" in (await pg.text_content("#shiftTxt")).lower()
    await check("Los datos siguen después de recargar", t_persist())

    async def t_product():
        await pg.goto(URL + "#productos"); await pg.wait_for_timeout(300)
        await pg.click("#pNew"); await pg.fill("#fName", "Té helado"); await pg.fill("#fCode", "7702004003508")
        await pg.fill("#fPrice", "3.900"); await pg.fill("#fStock", "12"); await pg.click("#fProd button.primary")
        assert "ya lo usa" in await pg.text_content("#fErr"), "debe rechazar un código repetido"
        await pg.fill("#fCode", "TE001"); await pg.click("#fProd button.primary"); await pg.wait_for_timeout(300)
        await expect(pg.locator("#pRows")).to_contain_text("Té helado")
        await pg.goto(URL + "#vender"); await pg.wait_for_timeout(300)
        await pg.fill("#q", "TE001"); await pg.press("#q", "Enter")
        await expect(pg.locator("#lines")).to_contain_text("Té helado")
        assert await num(pg, "#tkTotal") == 3900
        await pg.click("#tkClear")
    await check("Crear producto, código único y lector de código de barras", t_product())

    async def t_inventory():
        await pg.goto(URL + "#inventario"); await pg.wait_for_timeout(400)
        await pg.click("#iIn"); await pg.select_option("#mP", "p15"); await pg.fill("#mQ", "20"); await pg.fill("#mN", "Proveedor X")
        await pg.click("#fMove button.primary"); await pg.wait_for_timeout(300)
        await expect(pg.locator("#iMoves")).to_contain_text("Proveedor X")
        await pg.click('[data-adj="p15"]'); await pg.fill("#mQ", "21"); await pg.select_option("#mR", "Producto dañado")
        await pg.click("#fMove button.primary"); await pg.wait_for_timeout(300)
        await expect(pg.locator("#iMoves")).to_contain_text("Producto dañado")
        await expect(pg.locator("#iMoves")).to_contain_text("23 → 21")
    await check("Entrada de mercancía y ajuste con motivo", t_inventory())

    async def t_cash():
        await pg.goto(URL + "#vender"); await pg.wait_for_timeout(300)
        await pg.click('[data-add="p8"]'); await pg.click("#tkPay"); await pg.click('label:has(input[value="card"])'); await pg.click("#pOk")
        await expect(pg.locator("#dlgTitle")).to_contain_text("guardada"); await pg.keyboard.press("Escape")
        await pg.goto(URL + "#caja"); await pg.wait_for_timeout(400)
        await pg.click('[data-cash="out"]'); await pg.fill("#ca", "5000"); await pg.fill("#cn", "Bolsas"); await pg.click("#fCash button.primary"); await pg.wait_for_timeout(300)
        await pg.click('[data-cash="in"]'); await pg.fill("#ca", "2000"); await pg.click("#fCash button.primary"); await pg.wait_for_timeout(300)
        stock = await (await pg.evaluate_handle("CVApp.byId('p8').stock")).json_value()
        await pg.locator("[data-void]").first.click(); await pg.click("#cYes"); await pg.wait_for_timeout(400)
        stock2 = await (await pg.evaluate_handle("CVApp.byId('p8').stock")).json_value()
        assert stock2 == stock + 1, "anular debe devolver el stock"
        await pg.click("#cClose")
        expected = 100000 + 12150 - 5000 + 2000
        assert await num(pg, "#dlg .due strong") == expected, "efectivo esperado incorrecto"
        await pg.fill("#cc", str(expected - 1000)); await expect(pg.locator("#cd")).to_contain_text("Falta")
        await pg.click("#ccOk"); await pg.wait_for_timeout(400)
        await expect(pg.locator("#dlg")).to_contain_text("Faltó")
        await pg.click("#dlg [data-close]")
        assert "cerrada" in (await pg.text_content("#shiftTxt")).lower()
        await expect(pg.locator("#view")).to_contain_text("Cierres anteriores")
    await check("Caja: tarjeta, retiro, ingreso, anulación y cierre con diferencia", t_cash())

    async def t_reports():
        await pg.goto(URL + "#reportes"); await pg.wait_for_timeout(400)
        assert await num(pg, ".kpi.hot b") == 12150, "el reporte debe excluir la venta anulada"
        async with pg.expect_download() as d:
            await pg.click("#rCsv")
        path = await (await d.value).path(); txt = open(path, encoding="utf-8-sig").read()
        assert "CV-000001" in txt and "Anulada" in txt
    await check("Reporte del día y exportación CSV", t_reports())

    async def t_settings_backup():
        await pg.goto(URL + "#ajustes"); await pg.wait_for_timeout(300)
        await pg.fill("#bN", "Tienda Don Ricardo"); await pg.click("#fBiz button.primary"); await pg.wait_for_timeout(200)
        assert await pg.text_content("#bizName") == "Tienda Don Ricardo"
        async with pg.expect_download() as d:
            await pg.click("#dExp")
        backup = await (await d.value).path(); data = json.load(open(backup))
        assert data["app"] == "caja-viva" and len(data["data"]["sales"]) == 2
        await pg.click("#dWipe"); await pg.fill("#wTxt", "borrar"); await pg.click("#wOk"); await pg.wait_for_timeout(500)
        assert await pg.locator(".tile").count() == 0
        await pg.goto(URL + "#ajustes"); await pg.wait_for_timeout(300)
        await pg.set_input_files("#dImp", backup); await pg.click("#cYes"); await pg.wait_for_timeout(600)
        await pg.goto(URL + "#vender"); await pg.wait_for_timeout(300)
        assert await pg.locator(".tile").count() == 19
        assert await pg.text_content("#bizName") == "Tienda Don Ricardo"
        bad = tempfile.NamedTemporaryFile("w", suffix=".json", delete=False); bad.write('{"x":1}'); bad.close()
        await pg.goto(URL + "#ajustes"); await pg.wait_for_timeout(300)
        await pg.set_input_files("#dImp", bad.name); await pg.wait_for_timeout(300)
        await expect(pg.locator("#toast")).to_contain_text("no es un respaldo")
    await check("Ajustes, respaldo, borrado total y restauración", t_settings_backup())

    async def t_offline():
        await pg.goto(URL + "#vender"); await pg.wait_for_timeout(1500)
        ready = await pg.evaluate("navigator.serviceWorker.ready.then(r => !!r.active)")
        assert ready, "el service worker debe estar activo"
        await ctx.set_offline(True)
        await pg.reload(wait_until="domcontentloaded"); await pg.wait_for_timeout(1200)
        assert await pg.locator(".tile").count() == 19, "debe abrir sin internet"
        await ctx.set_offline(False)
    await check("Funciona sin internet", t_offline())

    async def t_keys():
        await pg.keyboard.press("F2"); assert await pg.evaluate("document.activeElement.id") == "q"
        await pg.click('[data-add="p2"]'); await pg.keyboard.press("F9"); await pg.wait_for_timeout(300)
        await expect(pg.locator("#dlg")).to_contain_text("Abrir caja")
        await pg.keyboard.press("Escape")
    await check("Atajos F2 y F9", t_keys())

    async def t_err():
        assert not errors, errors
    await check("Sin errores en la consola (computador)", t_err())
    await ctx.close()

async def mobile(b):
    ctx = await b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    pg = await ctx.new_page(); errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    await pg.goto(URL, wait_until="networkidle"); await pg.wait_for_timeout(600)

    async def t_mobile_sale():
        await pg.tap('[data-add="p2"]'); await pg.tap('[data-add="p2"]')
        await expect(pg.locator("#sbTotal")).to_have_text(money_text(5000))
        await pg.tap("#sbOpen"); await pg.wait_for_timeout(400)
        await pg.tap("#tkPay"); await pg.fill("#base", "50000"); await pg.tap("#fShift button.primary"); await pg.wait_for_timeout(300)
        await pg.tap("#pOk"); await expect(pg.locator("#dlgTitle")).to_contain_text("guardada")
    await check("Venta completa en celular", t_mobile_sale())

    async def t_overflow():
        bad = []
        for v in ["vender", "productos", "inventario", "caja", "reportes", "ajustes", "mas"]:
            await pg.goto(URL + "#" + v); await pg.wait_for_timeout(350)
            ov = await pg.evaluate("document.documentElement.scrollWidth - innerWidth")
            if ov > 0: bad.append((v, ov))
        assert not bad, bad
    await check("Ninguna sección se desborda en celular", t_overflow())
    async def t_err():
        assert not errors, errors
    await check("Sin errores en la consola (celular)", t_err())
    await ctx.close()

async def main():
    serve()
    async with async_playwright() as p:
        b = await p.chromium.launch()
        await desktop(b); await mobile(b)
        await b.close()
    w = max(len(n) for n, _, _ in results)
    for n, r, e in results: print(f"{r:5}  {n.ljust(w)}  {e}")
    ok = sum(r == "OK" for _, r, _ in results)
    print(f"\n{ok}/{len(results)} pruebas pasaron")
    sys.exit(0 if ok == len(results) else 1)

asyncio.run(main())
