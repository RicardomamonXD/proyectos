"""Un día de servicio completo, más las reglas que no se pueden romper."""

from __future__ import annotations

import sqlite3
from pathlib import Path

from fastapi.testclient import TestClient

from tests.ayuda import crear_usuario, entrar, id_de, montar_menu, pedido_de


def _valor(ruta: Path, sql: str, *args: object) -> object:
    con = sqlite3.connect(ruta)
    try:
        return con.execute(sql, args).fetchone()[0]
    finally:
        con.close()


def test_dia_completo_mesa(con_admin: TestClient, ruta_db: Path) -> None:
    c = con_admin
    ids = montar_menu(c, ruta_db)
    for u, rol in (("ana", "mesero"), ("luis", "cocina"), ("caro", "cajero")):
        crear_usuario(c, u, rol)

    # Cajero abre caja con base de 50.000.
    entrar(c, "caro")
    assert c.post("/caja/abrir", data={"base": "50.000"}).status_code == 200

    # Mesero abre la mesa 1 y pide 2 bandejas (una sin cebolla) y 2 gaseosas.
    entrar(c, "ana")
    r = c.post(f"/mesas/{ids['mesa1']}/abrir", follow_redirects=False)
    pedido = pedido_de(r.headers["location"])
    assert (
        pedido_de(
            c.post(f"/mesas/{ids['mesa1']}/abrir", follow_redirects=False).headers["location"]
        )
        == pedido
    )  # misma mesa, mismo pedido
    c.post(f"/pedidos/{pedido}/agregar", data={"producto_id": ids["bandeja"]})
    c.post(
        f"/pedidos/{pedido}/agregar", data={"producto_id": ids["bandeja"], "nota": "sin cebolla"}
    )
    c.post(f"/pedidos/{pedido}/agregar", data={"producto_id": ids["gaseosa"]})
    c.post(f"/pedidos/{pedido}/agregar", data={"producto_id": ids["gaseosa"]})  # se suma a la línea
    assert _valor(ruta_db, "SELECT COUNT(*) FROM pedido_linea WHERE pedido_id = ?", pedido) == 3
    assert "Mesa 1" in c.get(f"/pedidos/{pedido}").text
    assert "$\u00a058.000" in c.get("/mesas").text
    c.post(f"/pedidos/{pedido}/enviar")
    assert _valor(ruta_db, "SELECT COUNT(*) FROM pedido_linea WHERE estado = 'en_cocina'") == 3

    # Cocina ve la comanda y la marca lista.
    entrar(c, "luis")
    pantalla = c.get("/cocina").text
    assert "Mesa 1" in pantalla and "sin cebolla" in pantalla
    linea = id_de(ruta_db, "SELECT id FROM pedido_linea WHERE nota = 'sin cebolla'")
    c.post(f"/cocina/lineas/{linea}/listo")
    c.post(f"/cocina/pedidos/{pedido}/listo")
    assert _valor(ruta_db, "SELECT COUNT(*) FROM pedido_linea WHERE estado = 'listo'") == 3
    assert c.get("/caja").status_code == 403

    # Mesero entrega.
    entrar(c, "ana")
    assert "listo" in c.get("/mesas").text
    c.post(f"/pedidos/{pedido}/entregar")
    assert _valor(ruta_db, "SELECT COUNT(*) FROM pedido_linea WHERE estado = 'entregado'") == 3
    assert c.post(f"/pedidos/{pedido}/cobrar", data={"metodo": "efectivo"}).status_code == 403

    # Cajero cobra: descuenta stock, libera la mesa y cierra caja con informe.
    entrar(c, "caro")
    r = c.post(f"/pedidos/{pedido}/cobrar", data={"metodo": "efectivo"})
    assert "$\u00a058.000" in r.text
    assert _valor(ruta_db, "SELECT stock FROM producto WHERE id = ?", ids["gaseosa"]) == 1
    assert _valor(ruta_db, "SELECT estado FROM pedido WHERE id = ?", pedido) == "pagado"
    assert "Libre" in c.get("/mesas").text
    r = c.post("/caja/cerrar", data={"efectivo": "107000"})
    assert "Informe de caja" in r.text
    assert "$\u00a0108.000" in r.text  # efectivo esperado = 50.000 + 58.000
    assert "-$\u00a01.000" in r.text  # faltó mil
    caja = id_de(ruta_db, "SELECT id FROM caja")
    csv = c.get(f"/caja/{caja}/informe.csv")
    assert csv.headers["content-type"].startswith("text/csv")
    assert "Bandeja;2;50000" in csv.text
    assert list((ruta_db.parent / "respaldos").glob("*.db"))  # respaldo al cerrar


def test_stock_no_permite_vender_de_mas(con_admin: TestClient, ruta_db: Path) -> None:
    ids = montar_menu(con_admin, ruta_db)
    r = con_admin.post(f"/mesas/{ids['mesa1']}/abrir", follow_redirects=False)
    pedido = pedido_de(r.headers["location"])
    r = con_admin.post(
        f"/pedidos/{pedido}/agregar",
        data={"producto_id": ids["gaseosa"], "cantidad": "4"},
        headers={"referer": f"http://x/pedidos/{pedido}"},
        follow_redirects=False,
    )
    assert "Solo%20quedan%203" in r.headers["location"]
    assert _valor(ruta_db, "SELECT COUNT(*) FROM pedido_linea") == 0


def test_precio_con_caja_abierta_queda_pendiente(con_admin: TestClient, ruta_db: Path) -> None:
    c = con_admin
    ids = montar_menu(c, ruta_db)
    cat = id_de(ruta_db, "SELECT categoria_id FROM producto WHERE id = ?", ids["bandeja"])
    datos = {"categoria_id": cat, "nombre": "Bandeja", "precio": "30000", "activo": "1"}
    c.post("/caja/abrir", data={"base": "0"})
    r = c.post(f"/menu/productos/{ids['bandeja']}", data=datos)
    assert "siguiente caja" in r.text
    assert _valor(ruta_db, "SELECT precio FROM producto WHERE id = ?", ids["bandeja"]) == 25000
    c.post("/caja/cerrar", data={"efectivo": "0"})
    c.post("/caja/abrir", data={"base": "0"})
    assert _valor(ruta_db, "SELECT precio FROM producto WHERE id = ?", ids["bandeja"]) == 30000
    # Sin caja abierta el cambio es inmediato.
    c.post("/caja/cerrar", data={"efectivo": "0"})
    c.post(f"/menu/productos/{ids['bandeja']}", data={**datos, "precio": "32000"})
    assert _valor(ruta_db, "SELECT precio FROM producto WHERE id = ?", ids["bandeja"]) == 32000


def test_precio_queda_congelado_en_el_pedido(con_admin: TestClient, ruta_db: Path) -> None:
    c = con_admin
    ids = montar_menu(c, ruta_db)
    pedido = pedido_de(
        c.post(f"/mesas/{ids['mesa1']}/abrir", follow_redirects=False).headers["location"]
    )
    c.post(f"/pedidos/{pedido}/agregar", data={"producto_id": ids["bandeja"]})
    cat = id_de(ruta_db, "SELECT categoria_id FROM producto WHERE id = ?", ids["bandeja"])
    c.post(
        f"/menu/productos/{ids['bandeja']}",
        data={"categoria_id": cat, "nombre": "Bandeja", "precio": "99000", "activo": "1"},
    )
    assert _valor(ruta_db, "SELECT precio_unitario FROM pedido_linea") == 25000


def test_reglas_de_caja(con_admin: TestClient, ruta_db: Path) -> None:
    c = con_admin
    ids = montar_menu(c, ruta_db)
    pedido = pedido_de(
        c.post(f"/mesas/{ids['mesa1']}/abrir", follow_redirects=False).headers["location"]
    )
    ref = {"referer": "http://x/caja"}
    # Sin caja no se cobra.
    r = c.post(
        f"/pedidos/{pedido}/cobrar",
        data={"metodo": "efectivo"},
        headers=ref,
        follow_redirects=False,
    )
    assert "Abre%20la%20caja" in r.headers["location"]
    c.post("/caja/abrir", data={"base": "0"})
    r = c.post("/caja/abrir", data={"base": "0"}, headers=ref, follow_redirects=False)
    assert "Ya%20hay%20una%20caja" in r.headers["location"]
    # Pedido vacío no se cobra, y no se cierra caja con pedidos abiertos.
    r = c.post(
        f"/pedidos/{pedido}/cobrar",
        data={"metodo": "efectivo"},
        headers=ref,
        follow_redirects=False,
    )
    assert "no%20tiene%20productos" in r.headers["location"]
    r = c.post("/caja/cerrar", data={"efectivo": "0"}, headers=ref, follow_redirects=False)
    assert "sin%20cobrar" in r.headers["location"]
    # Anular libera la mesa y deja cerrar.
    c.post(f"/pedidos/{pedido}/anular")
    assert _valor(ruta_db, "SELECT estado FROM pedido WHERE id = ?", pedido) == "anulado"
    r = c.post("/caja/cerrar", data={"efectivo": "0"})
    assert "Pedidos anulados" in r.text


def test_mesero_no_quita_lo_enviado(con_admin: TestClient, ruta_db: Path) -> None:
    c = con_admin
    ids = montar_menu(c, ruta_db)
    crear_usuario(c, "ana", "mesero")
    entrar(c, "ana")
    pedido = pedido_de(
        c.post(f"/mesas/{ids['mesa1']}/abrir", follow_redirects=False).headers["location"]
    )
    c.post(f"/pedidos/{pedido}/agregar", data={"producto_id": ids["bandeja"]})
    linea = id_de(ruta_db, "SELECT id FROM pedido_linea")
    c.post(f"/lineas/{linea}", data={"cantidad": "3", "nota": "bien asada"})
    assert _valor(ruta_db, "SELECT cantidad FROM pedido_linea") == 3
    c.post(f"/pedidos/{pedido}/enviar")
    r = c.post(
        f"/lineas/{linea}/quitar",
        headers={"referer": f"http://x/pedidos/{pedido}"},
        follow_redirects=False,
    )
    assert "Solo%20el%20cajero" in r.headers["location"]
    r = c.post(f"/lineas/{linea}", data={"cantidad": "1"}, follow_redirects=False)
    assert "enviado" in r.headers["location"] or "envi" in r.headers["location"]
    entrar(c, "admin")
    c.post(f"/lineas/{linea}/quitar")
    assert _valor(ruta_db, "SELECT COUNT(*) FROM pedido_linea") == 0
    # Cantidad 0 quita una línea sin enviar.
    c.post(f"/pedidos/{pedido}/agregar", data={"producto_id": ids["bandeja"]})
    linea = id_de(ruta_db, "SELECT id FROM pedido_linea")
    c.post(f"/lineas/{linea}", data={"cantidad": "0"})
    assert _valor(ruta_db, "SELECT COUNT(*) FROM pedido_linea") == 0


def test_domicilio(con_admin: TestClient, ruta_db: Path) -> None:
    c = con_admin
    ids = montar_menu(c, ruta_db)
    ref = {"referer": "http://x/pedidos"}
    r = c.post(
        "/pedidos",
        data={"tipo": "domicilio", "nombre": "Marta", "telefono": "300"},
        headers=ref,
        follow_redirects=False,
    )
    assert "direcci" in r.headers["location"]
    r = c.post(
        "/pedidos",
        data={
            "tipo": "domicilio",
            "nombre": "Marta",
            "telefono": "300",
            "direccion": "Cra 1 # 2-3",
        },
        follow_redirects=False,
    )
    pedido = pedido_de(r.headers["location"])
    c.post(f"/pedidos/{pedido}/agregar", data={"producto_id": ids["bandeja"]})
    r = c.post(
        f"/pedidos/{pedido}/entrega",
        data={"estado": "en_camino"},
        headers={"referer": f"http://x/pedidos/{pedido}"},
        follow_redirects=False,
    )
    assert "domiciliario" in r.headers["location"]
    c.post("/domiciliarios", data={"nombre": "Pedro", "telefono": "311"})
    dom = id_de(ruta_db, "SELECT id FROM domiciliario")
    c.post(f"/pedidos/{pedido}/domiciliario", data={"domiciliario_id": dom})
    c.post(f"/pedidos/{pedido}/entrega", data={"estado": "en_camino"})
    pagina = c.get("/pedidos").text
    assert "En camino" in pagina and "Pedro" in pagina and "Marta" in pagina
    # El mismo teléfono reutiliza el cliente.
    c.post(
        "/pedidos",
        data={"tipo": "domicilio", "nombre": "Marta R", "telefono": "300", "direccion": "Cra 9"},
    )
    assert _valor(ruta_db, "SELECT COUNT(*) FROM cliente") == 1
    # Para llevar sin datos también funciona.
    assert c.post("/pedidos", data={"tipo": "llevar"}, follow_redirects=False).status_code == 303


def test_permisos_por_rol(con_admin: TestClient, ruta_db: Path) -> None:
    c = con_admin
    for u, rol in (("ana", "mesero"), ("luis", "cocina"), ("caro", "cajero")):
        crear_usuario(c, u, rol)
    reglas = {
        "ana": {"/mesas": 200, "/cocina": 403, "/caja": 403, "/menu": 403, "/usuarios": 403},
        "luis": {"/mesas": 403, "/cocina": 200, "/caja": 403, "/menu": 403},
        "caro": {"/mesas": 200, "/caja": 200, "/cocina": 403, "/menu": 403},
        "admin": {"/mesas": 200, "/cocina": 200, "/caja": 200, "/menu": 200, "/respaldos": 200},
    }
    for u, rutas in reglas.items():
        entrar(c, u)
        for ruta, codigo in rutas.items():
            assert c.get(ruta).status_code == codigo, (u, ruta)
    inicio = {"ana": "/mesas", "luis": "/cocina", "caro": "/caja"}
    for u, destino in inicio.items():
        entrar(c, u)
        assert c.get("/", follow_redirects=False).headers["location"] == destino


def test_eventos_suben_con_cambios(con_admin: TestClient, ruta_db: Path) -> None:
    c = con_admin
    ids = montar_menu(c, ruta_db)
    eventos = c.app.state.eventos  # type: ignore[attr-defined]
    antes = eventos.version
    pedido = pedido_de(
        c.post(f"/mesas/{ids['mesa1']}/abrir", follow_redirects=False).headers["location"]
    )
    c.post(f"/pedidos/{pedido}/agregar", data={"producto_id": ids["bandeja"]})
    c.post(f"/pedidos/{pedido}/enviar")
    assert eventos.version >= antes + 2


def test_respaldo_manual_y_al_arrancar(con_admin: TestClient, ruta_db: Path) -> None:
    from app.config import Config
    from app.main import crear_app

    con_admin.post("/respaldos")
    assert len(list((ruta_db.parent / "respaldos").glob("*.db"))) == 1
    crear_app(Config(ruta_db=ruta_db, secreto=b"x"))
    copias = list((ruta_db.parent / "respaldos").glob("*.db"))
    assert copias
    con = sqlite3.connect(copias[-1])
    assert con.execute("SELECT COUNT(*) FROM usuario").fetchone()[0] == 1


def test_mesa_ocupada_no_se_desactiva(con_admin: TestClient, ruta_db: Path) -> None:
    ids = montar_menu(con_admin, ruta_db)
    con_admin.post(f"/mesas/{ids['mesa2']}/abrir")
    r = con_admin.post(
        f"/mesas/{ids['mesa2']}/estado",
        headers={"referer": "http://x/mesas/gestionar"},
        follow_redirects=False,
    )
    assert "ocupada" in r.headers["location"]
    r = con_admin.post(
        "/mesas/gestionar",
        data={"numero": "1"},
        headers={"referer": "http://x/mesas/gestionar"},
        follow_redirects=False,
    )
    assert "Ya%20existe" in r.headers["location"]


def test_stock_se_reserva_entre_pedidos_abiertos(con_admin: TestClient, ruta_db: Path) -> None:
    """Lo que ya está pedido en otra mesa no se puede volver a ofrecer (gaseosa: stock 3)."""
    ids = montar_menu(con_admin, ruta_db)
    p1 = pedido_de(con_admin.post(f"/mesas/{ids['mesa1']}/abrir", follow_redirects=False).headers["location"])
    p2 = pedido_de(con_admin.post(f"/mesas/{ids['mesa2']}/abrir", follow_redirects=False).headers["location"])
    con_admin.post(f"/pedidos/{p1}/agregar", data={"producto_id": ids["gaseosa"], "cantidad": "2"})
    r = con_admin.post(
        f"/pedidos/{p2}/agregar",
        data={"producto_id": ids["gaseosa"], "cantidad": "2"},
        headers={"referer": f"http://x/pedidos/{p2}"},
        follow_redirects=False,
    )
    assert "Solo%20quedan%201" in r.headers["location"]
    # El menú del mesero muestra lo que de verdad queda.
    assert "1 disp." in con_admin.get(f"/pedidos/{p2}").text
    con_admin.post(f"/pedidos/{p2}/agregar", data={"producto_id": ids["gaseosa"], "cantidad": "1"})
    pagina = con_admin.get(f"/pedidos/{p2}").text
    assert "Agotado" in pagina
    # Al anular el primer pedido, sus gaseosas vuelven a quedar disponibles.
    con_admin.post(f"/pedidos/{p1}/anular")
    assert "2 disp." in con_admin.get(f"/pedidos/{p2}").text
