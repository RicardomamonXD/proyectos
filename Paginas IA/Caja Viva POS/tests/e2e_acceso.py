"""Pruebas del acceso de Caja Viva: dueño con contraseña, cajeros con PIN (Playwright).
Ejecutar desde la carpeta del proyecto:  python3 tests/e2e_acceso.py
"""
import asyncio, http.server, threading, functools, os, re, json
from playwright.async_api import async_playwright, expect

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 8821
URL = f"http://127.0.0.1:{PORT}/"
OWNER_PW = "mangos verdes con sal"
results = []

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def serve():
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()

async def step(name, coro):
    try:
        await coro; results.append((name, "OK", ""))
    except Exception as e:
        results.append((name, "FALLA", repr(e)[:1200]))

async def pin(pg, digits):
    for d in digits: await pg.click(f'#lock [data-k="{d}"]')

async def login_cashier(pg, name, digits):
    await pg.click(f'#lock .user:has-text("{name}")'); await pin(pg, digits)

async def login_owner(pg, name="Ana", pw=OWNER_PW):
    await pg.click(f'#lock .user:has-text("{name}")'); await pg.fill("#lkPass", pw); await pg.click("#lkPw button.primary")

async def main():
    serve()
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True)
        pg = await ctx.new_page(); errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.on("console", lambda m: m.type == "error" and errors.append(m.text))
        await pg.goto(URL, wait_until="networkidle"); await pg.wait_for_timeout(500)
        code = {}

        async def t_off():
            # Sin activar: abre directo, sin candado ni usuario
            await expect(pg.locator("#lock")).to_be_hidden()
            await expect(pg.locator("#lockBtn")).to_be_hidden()
            await pg.goto(URL + "#ajustes"); await expect(pg.locator("#uAct")).to_be_visible()
        await step("Sin usuarios activados la app abre como antes", t_off())

        async def t_activate():
            await pg.click("#uAct")
            await pg.fill("#pwName", "Ana"); await pg.fill("#pwNew", "12345678"); await pg.fill("#pwRep", "12345678"); await pg.click("#pwOk")
            await expect(pg.locator("#pwMsg")).to_contain_text("común")
            await pg.fill("#pwNew", OWNER_PW); await pg.fill("#pwRep", "otra cosa distinta"); await pg.click("#pwOk")
            await expect(pg.locator("#pwMsg")).to_contain_text("no coinciden")
            await pg.fill("#pwRep", OWNER_PW); await pg.click("#pwOk")
            await expect(pg.locator("#dlgTitle")).to_contain_text("código de recuperación", timeout=15000)
            code["v"] = "".join(await pg.locator(".code span").all_inner_texts())
            assert re.fullmatch(r"[A-Z2-9]{16}", code["v"]), code
            await pg.click("#dlg [data-close]")
            await expect(pg.locator("#dlgTitle")).to_contain_text("agrega a tus cajeros")
            await pg.click("#acAdd")
            await pg.fill("#caName", "Luis"); await pg.fill("#caPin", "1234"); await pg.fill("#caRep", "1234"); await pg.click("#caOk")
            await expect(pg.locator("#caMsg")).to_contain_text("fácil")
            await pg.fill("#caPin", "4831"); await pg.fill("#caRep", "4831"); await pg.click("#caOk")
            await expect(pg.locator("#usersPanel")).to_contain_text("Luis", timeout=10000)
            await expect(pg.locator("#userChip")).to_contain_text("Ana")
            # Nada se guarda tal cual
            dump = await pg.evaluate("CVDB.exportAll().then(d => JSON.stringify(d))")
            assert OWNER_PW not in dump and "4831" not in dump and code["v"] not in dump
        await step("Activación: contraseña del dueño con reglas, código de recuperación y primer cajero", t_activate())

        async def t_cashier_login():
            await pg.click("#lockBtn")
            await expect(pg.locator("#lock")).to_be_visible()
            assert await pg.evaluate("document.querySelector('.app').inert")
            await login_cashier(pg, "Luis", "4831")
            await expect(pg.locator("#lock")).to_be_hidden(timeout=10000)
            await expect(pg.locator("#userChip")).to_contain_text("Luis")
            for v in ["productos", "inventario", "reportes", "ajustes"]:
                await expect(pg.locator(f'.rail [data-nav="{v}"]')).to_be_hidden()
            await expect(pg.locator('.rail [data-nav="caja"]')).to_be_visible()
        await step("El cajero entra con PIN y no ve Productos, Inventario, Reportes ni Ajustes", t_cashier_login())

        async def t_cashier_blocked_urls():
            for v in ["ajustes", "reportes", "productos", "inventario"]:
                await pg.goto(URL + "#" + v); await pg.wait_for_timeout(250)
                assert pg.url.endswith("#vender"), pg.url
                await expect(pg.locator("#title")).to_have_text("Vender")
        await step("El cajero tampoco entra escribiendo la dirección (#ajustes, #reportes…)", t_cashier_blocked_urls())

        async def t_sale_signed():
            await pg.click('[data-add="p1"]'); await pg.click('[data-add="p6"]'); await pg.click("#tkPay")
            await pg.fill("#base", "50000"); await pg.click("#fShift button.primary"); await pg.wait_for_timeout(300)
            await pg.click("#pOk"); await expect(pg.locator("#dlgTitle")).to_contain_text("guardada"); await pg.click("#dlg [data-close]")
            last = await pg.evaluate("CVDB.all('sales').then(s => s.sort((a,b)=>b.date-a.date)[0])")
            luis = await pg.evaluate("CVDB.all('users').then(u => u.find(x => x.name==='Luis').id)")
            assert last["userId"] == luis, last
        await step("La venta queda firmada con el cajero", t_sale_signed())

        async def t_discount_auth():
            await pg.click('[data-add="p2"]'); await pg.click("#tkDisc"); await pg.fill("#dVal", "10"); await pg.click("#fDisc button.primary")
            await expect(pg.locator("#sums")).to_contain_text("Descuento 10")
            await pg.click("#tkDisc"); await pg.fill("#dVal", "30"); await pg.click("#fDisc button.primary")
            await expect(pg.locator("#dlgTitle")).to_have_text("Necesitas al dueño")
            await pg.fill("#auPass", "clave equivocada"); await pg.click("#auOk")
            await expect(pg.locator("#auMsg")).to_be_visible()
            await pg.fill("#auPass", OWNER_PW); await pg.click("#auOk")
            await expect(pg.locator("#sums")).to_contain_text("Descuento 30", timeout=10000)
            await pg.click("#tkClear")
        await step("Descuento hasta 10 % libre; mayor pide la contraseña del dueño", t_discount_auth())

        async def t_discount_guard():
            # 5 aguas + 1 pan de bono, descuento en pesos menor al 10 %; quitar las aguas lo volvería 100 %
            for _ in range(5): await pg.click('[data-add="p2"]')
            await pg.click('[data-add="p6"]')
            await pg.click("#tkDisc"); await pg.click('#fDisc input[value="amt"]'); await pg.fill("#dVal", "1300"); await pg.click("#fDisc button.primary")
            await expect(pg.locator("#sums")).to_contain_text("Descuento")
            await pg.fill('[data-qty="p2"]', "0"); await pg.dispatch_event('[data-qty="p2"]', "change"); await pg.wait_for_timeout(300)
            await expect(pg.locator("#sums")).not_to_contain_text("−")
            await expect(pg.locator("#toast")).to_contain_text("Quitamos el descuento")
            # Un descuento autorizado no crece con la venta
            await pg.click("#tkDisc"); await pg.click('#fDisc input[value="amt"]'); await pg.fill("#dVal", "1000"); await pg.click("#fDisc button.primary")
            await pg.fill("#auPass", OWNER_PW); await pg.click("#auOk"); await pg.wait_for_timeout(600)
            await expect(pg.locator("#sums")).to_contain_text("−")
            await pg.click('[data-add="p9"]'); await pg.wait_for_timeout(200)
            await expect(pg.locator("#sums")).to_contain_text("−")   # en pesos, con más productos el % baja: sigue
            # Vaciar con «−» quita el descuento para la venta siguiente
            for pid in ["p6", "p9"]:
                await pg.fill(f'[data-qty="{pid}"]', "0"); await pg.dispatch_event(f'[data-qty="{pid}"]', "change"); await pg.wait_for_timeout(150)
            d = await pg.evaluate("CVApp.S.discount.value"); assert d == 0, d
        await step("El descuento se vuelve a revisar al cambiar la venta y se quita si pasa del límite", t_discount_guard())

        async def t_owner_not_locked_by_cashier():
            await pg.click('[data-add="p1"]'); await pg.click("#tkDisc"); await pg.fill("#dVal", "40"); await pg.click("#fDisc button.primary")
            for i in range(5):
                await pg.fill("#auPass", f"falsa {i}"); await pg.click("#auOk"); await pg.wait_for_timeout(250)
            await expect(pg.locator("#auMsg")).to_contain_text("Espera")
            await pg.click("#dlg [data-close]")
            ana = await pg.evaluate("CVDB.all('users').then(u => u.find(x => x.role==='owner'))")
            assert not ana.get("lockedUntil") and not ana.get("failedAttempts"), ana
            last = await pg.evaluate("CVDB.all('audit').then(a => a.sort((x,y)=>y.date-x.date)[0])")
            luis = await pg.evaluate("CVDB.all('users').then(u => u.find(x => x.name==='Luis').id)")
            assert last["userId"] == luis, last
            await pg.evaluate("CVDB.setMeta('authzTries', null)")
            await pg.click("#tkClear")
        await step("Fallar la contraseña del dueño al autorizar no bloquea la cuenta del dueño y queda a nombre del cajero", t_owner_not_locked_by_cashier())

        async def t_void_and_cash():
            await pg.goto(URL + "#caja"); await pg.wait_for_timeout(500)
            await expect(pg.locator("text=Cierres anteriores")).to_have_count(0)
            await pg.click("[data-void] >> nth=0"); await pg.click("#cYes")
            await expect(pg.locator("#dlgTitle")).to_have_text("Necesitas al dueño")
            await pg.click("#dlg [data-close]"); await pg.wait_for_timeout(300)
            n = await pg.evaluate("CVDB.all('sales').then(s => s.filter(x => x.status==='void').length)")
            assert n == 0, "se anuló sin autorización"
            await pg.click("[data-void] >> nth=0"); await pg.click("#cYes")
            await pg.fill("#auPass", OWNER_PW); await pg.click("#auOk"); await pg.wait_for_timeout(800)
            v = await pg.evaluate("CVDB.all('sales').then(s => s.find(x => x.status==='void'))")
            assert v and v["voidAuthorizedBy"] and v["voidedBy"], v
            await pg.click('[data-cash="out"]'); await pg.fill("#ca", "20000"); await pg.fill("#cn", "proveedor"); await pg.click("#fCash .primary")
            await expect(pg.locator("#dlgTitle")).to_have_text("Necesitas al dueño")
            await expect(pg.locator("#fAuth")).to_contain_text("20.000")
            await pg.click("#dlg [data-close]"); await pg.wait_for_timeout(300)
            n = await pg.evaluate("CVDB.all('cashMoves').then(m => m.length)"); assert n == 0, "retiro sin autorización"
            await pg.click('[data-cash="in"]'); await expect(pg.locator("#dlgTitle")).to_have_text("Ingreso de efectivo"); await pg.click("#dlg [data-close]")
        await step("Anular y retirar efectivo piden al dueño; cancelar no cambia nada", t_void_and_cash())

        async def t_close_diff():
            await expect(pg.locator("text=Efectivo esperado")).to_have_count(0)
            await pg.click("#cClose")
            await expect(pg.locator("#fClose .due")).to_have_count(0); await expect(pg.locator("#cd")).to_be_hidden()
            await pg.fill("#cc", "1"); await pg.dispatch_event("#cc", "input"); await pg.click("#ccOk")
            await expect(pg.locator("#dlgTitle")).to_have_text("Necesitas al dueño")
            await expect(pg.locator("#fAuth")).not_to_contain_text("$")
            await pg.fill("#auPass", OWNER_PW); await pg.click("#auOk")
            await expect(pg.locator("#dlgTitle")).to_have_text("Caja cerrada", timeout=10000)
            s = await pg.evaluate("CVDB.all('shifts').then(s => s.find(x => x.closedAt))")
            assert s["closedBy"] and s["closeAuthorizedBy"], s
            await pg.click("#dlg [data-close]")
        await step("Cerrar la caja con diferencia pide al dueño y queda firmado", t_close_diff())

        async def t_lockout():
            await pg.click("#lockBtn")
            await pg.click('#lock .user:has-text("Luis")')
            for i in range(4):
                await pin(pg, "1111"); await pg.wait_for_timeout(350)
            await expect(pg.locator("#lkMsg")).to_contain_text("queda 1 intento")
            await pin(pg, "1111"); await pg.wait_for_timeout(400)
            await expect(pg.locator("#lkWait")).to_be_visible()
            await expect(pg.locator('#lock [data-k="1"]')).to_have_count(0)
            # Los demás pueden entrar mientras tanto
            await login_owner(pg)
            await expect(pg.locator("#lock")).to_be_hidden(timeout=10000)
        await step("5 PIN incorrectos bloquean a ese cajero; el dueño sí puede entrar", t_lockout())

        async def t_owner_panel():
            await pg.goto(URL + "#ajustes"); await expect(pg.locator("#usersPanel")).to_contain_text("bloqueado por intentos")
            await pg.click('[data-pin]'); await pg.fill("#caPin", "5072"); await pg.fill("#caRep", "5072"); await pg.click("#caOk")
            await expect(pg.locator("#usersPanel")).not_to_contain_text("bloqueado por intentos", timeout=10000)
            await expect(pg.locator("#usersPanel")).to_contain_text("Cambió un PIN")
            await pg.click("#lockBtn"); await login_cashier(pg, "Luis", "5072")
            await expect(pg.locator("#lock")).to_be_hidden(timeout=10000)
        await step("El dueño pone un PIN nuevo y desbloquea al cajero", t_owner_panel())

        async def t_disable():
            await pg.click("#lockBtn"); await login_owner(pg); await expect(pg.locator("#lock")).to_be_hidden(timeout=10000)
            await pg.goto(URL + "#ajustes"); await pg.click('[data-toggle]')
            await expect(pg.locator("#usersPanel")).to_contain_text("Desactivado")
            await pg.click("#lockBtn")
            await expect(pg.locator('#lock .user:has-text("Luis")')).to_have_count(0)
            await login_owner(pg); await expect(pg.locator("#lock")).to_be_hidden(timeout=10000)
            await pg.goto(URL + "#ajustes"); await pg.click('[data-toggle]'); await expect(pg.locator("#usersPanel")).not_to_contain_text("Desactivado")
        await step("Desactivar a un cajero lo saca de la lista sin borrar sus ventas", t_disable())

        async def t_recovery():
            await pg.click("#lockBtn"); await pg.click('#lock .user:has-text("Ana")')
            await pg.click("#lkForgot"); await pg.fill("#rcCode", "AAAA-BBBB-CCCC-DDDD"); await pg.click("#rcOk")
            await expect(pg.locator("#rcMsg")).to_contain_text("no coincide")
            await pg.fill("#rcCode", "-".join(code["v"][i:i+4] for i in range(0, 16, 4)).lower()); await pg.click("#rcOk")
            await expect(pg.locator("#dlgTitle")).to_have_text("Pon una contraseña nueva", timeout=10000)
            await pg.fill("#pwNew", "piña colada en la playa"); await pg.fill("#pwRep", "piña colada en la playa"); await pg.click("#pwOk")
            await expect(pg.locator("#dlgTitle")).to_have_text("Tu código nuevo", timeout=15000)
            code["v2"] = "".join(await pg.locator(".code span").all_inner_texts()); assert code["v2"] != code["v"]
            await pg.click("#dlg [data-close]")
            await expect(pg.locator("#lock")).to_be_hidden(timeout=10000)
            await pg.click("#lockBtn"); await login_owner(pg, pw=OWNER_PW)
            await expect(pg.locator("#lkMsg")).to_contain_text("incorrect")
            await pg.fill("#lkPass", "piña colada en la playa"); await pg.click("#lkPw button.primary")
            await expect(pg.locator("#lock")).to_be_hidden(timeout=10000)
        await step("Código de recuperación: pone contraseña nueva y entrega un código nuevo", t_recovery())

        async def t_autolock():
            await pg.evaluate("CVAuth._state.last = Date.now() - 6*60000")
            await expect(pg.locator("#lock")).to_be_visible(timeout=15000)
            await expect(pg.locator("#lkTitle")).to_be_visible()
            await expect(pg.locator(".warnline")).to_contain_text("inactividad")
        await step("Se bloquea sola tras 5 minutos sin uso", t_autolock())

        async def t_wake_touch():
            await login_owner(pg, pw="piña colada en la playa"); await expect(pg.locator("#lock")).to_be_hidden(timeout=10000)
            await pg.evaluate("CVAuth._state.last = Date.now() - 60*60000")
            await pg.mouse.click(700, 500)
            await expect(pg.locator("#lock")).to_be_visible(timeout=2000)
        await step("Tras suspender el equipo, el primer toque bloquea en vez de reiniciar el reloj", t_wake_touch())

        async def t_reload_locks():
            await login_owner(pg, pw="piña colada en la playa"); await expect(pg.locator("#lock")).to_be_hidden(timeout=10000)
            await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(500)
            await expect(pg.locator("#lock")).to_be_visible()
        await step("Al recargar la página pide entrar otra vez", t_reload_locks())

        async def t_backup():
            await login_owner(pg, pw="piña colada en la playa"); await expect(pg.locator("#lock")).to_be_hidden(timeout=10000)
            data = await pg.evaluate("CVDB.exportAll()")
            assert len(data["data"]["users"]) == 2 and len(data["data"]["audit"]) > 5
            bad = json.loads(json.dumps(data)); bad["data"]["users"][0]["secret"] = None
            err = await pg.evaluate("j => { try { CVDB.validate(j); return '' } catch (e) { return e.message } }", bad)
            assert "usuario" in err, err
            # Un respaldo viejo (sin usuarios) se restaura y la app vuelve a abrir sin pedir entrar
            old = json.loads(json.dumps(data)); old["version"] = 1; del old["data"]["users"]; del old["data"]["audit"]
            old["data"]["meta"] = [m for m in old["data"]["meta"] if m["key"] != "auth"]
            await pg.evaluate("async j => { await CVDB.importAll(j); await CVAuth.reload(true); }", old)
            await expect(pg.locator("#lock")).to_be_hidden(); await expect(pg.locator("#lockBtn")).to_be_hidden()
            # Y restaurar el respaldo con usuarios vuelve a pedir entrar
            await pg.evaluate("async j => { await CVDB.importAll(j); await CVAuth.reload(true); }", data)
            await expect(pg.locator("#lock")).to_be_visible()
        await step("Respaldo: guarda usuarios protegidos, rechaza usuarios dañados y restaura versiones viejas", t_backup())

        async def t_turn_off():
            await login_owner(pg, pw="piña colada en la playa"); await expect(pg.locator("#lock")).to_be_hidden(timeout=10000)
            await pg.goto(URL + "#ajustes"); await pg.uncheck("#sEn"); await pg.click("#fSec button.primary")
            await expect(pg.locator("#dlgTitle")).to_contain_text("Confirma que eres Ana")
            await pg.fill("#coPass", "clave falsa"); await pg.click("#coOk"); await expect(pg.locator("#coMsg")).to_be_visible()
            await pg.fill("#coPass", "piña colada en la playa"); await pg.click("#coOk")
            await pg.click("#dOk"); await pg.wait_for_timeout(500)
            await expect(pg.locator("#lockBtn")).to_be_hidden()
            await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(400)
            await expect(pg.locator("#lock")).to_be_hidden()
            await pg.goto(URL + "#ajustes"); await pg.check("#sEn"); await pg.click("#fSec button.primary")
            await expect(pg.locator("#lock")).to_be_visible(timeout=10000)
        await step("El dueño puede dejar de pedir entrar y volver a activarlo", t_turn_off())

        async def t_tabs():
            await login_owner(pg, pw="piña colada en la playa"); await expect(pg.locator("#lock")).to_be_hidden(timeout=10000)
            p2 = await ctx.new_page(); await p2.goto(URL, wait_until="networkidle"); await p2.wait_for_timeout(400)
            await p2.click('#lock .user:has-text("Ana")'); await p2.fill("#lkPass", "piña colada en la playa"); await p2.click("#lkPw button.primary")
            await expect(p2.locator("#lock")).to_be_hidden(timeout=10000)
            await p2.click("#lockBtn")
            await expect(pg.locator("#lock")).to_be_visible(timeout=3000)
            await p2.close()
        await step("Bloquear en una pestaña bloquea todas las pestañas abiertas", t_tabs())

        async def t_noerr():
            assert not errors, errors
        await step("Sin errores en la consola (computador)", t_noerr())

        # Celular: cajero, tabbar reducida
        m = await b.new_context(viewport={"width": 390, "height": 844}); mp = await m.new_page(); merr = []
        mp.on("pageerror", lambda e: merr.append(str(e)))
        await mp.goto(URL, wait_until="networkidle"); await mp.wait_for_timeout(400)
        await mp.evaluate("j => CVDB.importAll(j).then(() => CVAuth.reload(true))", await pg.evaluate("CVDB.exportAll()"))
        async def t_mobile():
            await expect(mp.locator("#lock")).to_be_visible()
            await expect(mp.locator(".lk-panel")).to_be_hidden()
            await mp.click('#lock .user:has-text("Luis")')
            await expect(mp.locator(".lk-list")).to_be_hidden()
            for d in "5072": await mp.click(f'#lock [data-k="{d}"]')
            await expect(mp.locator("#lock")).to_be_hidden(timeout=10000)
            vis = await mp.eval_on_selector_all(".tabbar a", "a => a.filter(x => getComputedStyle(x).display !== 'none').map(x => x.dataset.nav)")
            assert vis == ["vender", "caja", "mas"], vis
            await mp.click('.tabbar [data-nav="mas"]'); await expect(mp.locator("#mLock")).to_be_visible()
            ov = await mp.evaluate("document.documentElement.scrollWidth - innerWidth"); assert ov <= 0, ov
            assert not merr, merr
        await step("Celular: el cajero entra con el teclado y solo ve Vender, Caja y Más", t_mobile())
        await b.close()

    ok = sum(1 for r in results if r[1] == "OK")
    for n, st, info in results: print(f"{st:6} {n}" + (f"\n       {info}" if info else ""))
    print(f"\n{ok}/{len(results)} pruebas pasaron")

asyncio.run(main())
