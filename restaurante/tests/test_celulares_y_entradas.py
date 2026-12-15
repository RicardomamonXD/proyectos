"""Uso desde celulares (QR, aviso https, cookie) y entradas raras o maliciosas."""

from __future__ import annotations

import builtins
import logging
import sqlite3
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import arranque, red
from app.rutas import conectar as modulo_conectar
from tests.ayuda import montar_menu, pedido_de


def _registro(mensaje: str) -> logging.LogRecord:
    return logging.LogRecord("uvicorn.error", logging.WARNING, __file__, 1, mensaje, (), None)


def test_aviso_https_se_explica_una_vez_por_minuto(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(arranque, "ips_locales", lambda: ["192.168.1.50"])
    reloj = iter([1000.0, 1010.0, 1075.0])
    monkeypatch.setattr(arranque.time, "monotonic", lambda: next(reloj))
    filtro = arranque.FiltroHttps()

    primero = _registro("Invalid HTTP request received.")
    assert filtro.filter(primero)
    assert "http://192.168.1.50:8000" in primero.getMessage()
    assert "https" in primero.getMessage()
    assert not filtro.filter(_registro("Invalid HTTP request received."))  # 10 s después: calla
    assert filtro.filter(_registro("Invalid HTTP request received."))  # 75 s después: repite
    otro = _registro("Started server process")
    assert filtro.filter(otro) and otro.getMessage() == "Started server process"


def test_configuracion_de_logs_no_altera_la_de_uvicorn() -> None:
    from uvicorn.config import LOGGING_CONFIG

    config = arranque.configuracion_logs()
    assert config["handlers"]["default"]["filters"] == ["https"]  # type: ignore[index]
    assert "filters" not in LOGGING_CONFIG["handlers"]["default"]


def test_bienvenida_muestra_direcciones(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setattr(arranque, "ips_locales", lambda: ["192.168.1.50"])
    arranque.mostrar_bienvenida()
    salida = capsys.readouterr().out
    assert "http://192.168.1.50:8000" in salida and "no https" in salida

    monkeypatch.setattr(arranque, "ips_locales", lambda: [])
    arranque.mostrar_bienvenida()
    assert "conecta este PC al router" in capsys.readouterr().out


def test_ips_locales_descarta_loopback(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        red.socket,
        "gethostbyname_ex",
        lambda _: ("pc", [], ["127.0.1.1", "169.254.3.4", "10.0.0.7"]),
    )
    ips = red.ips_locales()
    assert "10.0.0.7" in ips
    assert not any(ip.startswith(("127.", "169.254.")) for ip in ips)


def test_conectar_es_publica_y_muestra_qr(
    cliente: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(modulo_conectar, "ips_locales", lambda: ["192.168.1.50"])
    r = cliente.get("http://localhost:8000/conectar")
    assert r.status_code == 200
    assert "http://192.168.1.50:8000" in r.text and "<svg" in r.text

    # Desde un celular se muestra la misma dirección con la que entró.
    r = cliente.get("http://192.168.1.77:8000/conectar")
    assert "http://192.168.1.77:8000" in r.text


def test_conectar_funciona_sin_libreria_qr(
    cliente: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    original = builtins.__import__

    def sin_segno(nombre: str, *args: object, **kwargs: object) -> object:
        if nombre == "segno":
            raise ImportError(nombre)
        return original(nombre, *args, **kwargs)  # type: ignore[arg-type]

    monkeypatch.setattr(builtins, "__import__", sin_segno)
    r = cliente.get("http://192.168.1.77:8000/conectar")
    assert r.status_code == 200
    assert "http://192.168.1.77:8000" in r.text and "<svg" not in r.text


def test_sin_wifi_conectar_lo_dice(cliente: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(modulo_conectar, "ips_locales", lambda: [])
    r = cliente.get("http://localhost:8000/conectar")
    assert r.status_code == 200 and "<svg" not in r.text


def test_cookie_de_sesion_sirve_al_abrir_enlaces_desde_otra_app(cliente: TestClient) -> None:
    from tests.conftest import ADMIN

    cliente.post("/configurar", data=ADMIN)
    r = cliente.post(
        "/entrar", data={"usuario": "admin", "clave": "clave123"}, follow_redirects=False
    )
    cookie = r.headers["set-cookie"].lower()
    assert "samesite=lax" in cookie and "httponly" in cookie


def test_nombres_con_html_se_escapan(con_admin: TestClient, ruta_db: Path) -> None:
    c = con_admin
    ids = montar_menu(c, ruta_db)
    malo = "<script>alert(1)</script>"
    c.post("/menu/categorias", data={"nombre": malo})
    r = c.post(f"/mesas/{ids['mesa1']}/abrir", follow_redirects=False)
    pedido = pedido_de(r.headers["location"])
    c.post(f"/pedidos/{pedido}/agregar", data={"producto_id": ids["bandeja"], "nota": malo})
    for pagina in ("/menu", f"/pedidos/{pedido}"):
        texto = c.get(pagina).text
        assert malo not in texto and "&lt;script&gt;" in texto
    c.post(f"/pedidos/{pedido}/enviar")
    assert malo not in c.get("/cocina").text


@pytest.mark.parametrize("cantidad", ["abc", "-1", "0", "1e9", "99999999999999999999999", "5000"])
def test_cantidades_invalidas_no_rompen(
    con_admin: TestClient, ruta_db: Path, cantidad: str
) -> None:
    c = con_admin
    ids = montar_menu(c, ruta_db)
    pedido = pedido_de(
        c.post(f"/mesas/{ids['mesa1']}/abrir", follow_redirects=False).headers["location"]
    )
    r = c.post(
        f"/pedidos/{pedido}/agregar",
        data={"producto_id": ids["bandeja"], "cantidad": cantidad},
        headers={"referer": f"http://testserver/pedidos/{pedido}"},
        follow_redirects=False,
    )
    assert r.status_code in (303, 302), r.text
    assert "error=" in r.headers["location"]
    con = sqlite3.connect(ruta_db)
    try:
        assert con.execute("SELECT COUNT(*) FROM pedido_linea").fetchone()[0] == 0
    finally:
        con.close()


def test_ids_inexistentes_no_dan_error_500(con_admin: TestClient) -> None:
    falso = "00000000-0000-0000-0000-000000000000"
    for ruta in (
        f"/pedidos/{falso}",
        f"/menu/productos/{falso}",
        f"/caja/{falso}/informe",
        f"/caja/{falso}/informe.csv",
    ):
        assert c_estado(con_admin, "GET", ruta) < 500, ruta
    for ruta in (f"/pedidos/{falso}/agregar", f"/mesas/{falso}/abrir", f"/lineas/{falso}/quitar"):
        assert c_estado(con_admin, "POST", ruta, {"producto_id": falso}) < 500, ruta


def c_estado(c: TestClient, metodo: str, ruta: str, datos: dict[str, str] | None = None) -> int:
    return c.request(metodo, ruta, data=datos, follow_redirects=False).status_code


def test_editar_linea_respeta_stock_y_maximo(con_admin: TestClient, ruta_db: Path) -> None:
    c = con_admin
    ids = montar_menu(c, ruta_db)  # gaseosa con stock 3
    pedido = pedido_de(
        c.post(f"/mesas/{ids['mesa1']}/abrir", follow_redirects=False).headers["location"]
    )
    c.post(f"/pedidos/{pedido}/agregar", data={"producto_id": ids["gaseosa"]})
    c.post(f"/pedidos/{pedido}/agregar", data={"producto_id": ids["bandeja"], "cantidad": "998"})
    con = sqlite3.connect(ruta_db)
    try:
        gaseosa, bandeja = (
            con.execute("SELECT id FROM pedido_linea WHERE producto_id = ?", (p,)).fetchone()[0]
            for p in (ids["gaseosa"], ids["bandeja"])
        )
        r = c.post(f"/lineas/{gaseosa}", data={"cantidad": "4"}, follow_redirects=False)
        assert "Solo%20quedan%203" in r.headers["location"]
        c.post(f"/lineas/{gaseosa}", data={"cantidad": "3"})
        r = c.post(
            f"/pedidos/{pedido}/agregar",
            data={"producto_id": ids["bandeja"], "cantidad": "2"},
            follow_redirects=False,
        )
        assert "error=" in r.headers["location"]
        r = c.post(f"/lineas/{bandeja}", data={"cantidad": "1000"}, follow_redirects=False)
        assert "error=" in r.headers["location"]
        filas = dict(con.execute("SELECT producto_id, cantidad FROM pedido_linea").fetchall())
        assert filas == {ids["gaseosa"]: 3, ids["bandeja"]: 998}
    finally:
        con.close()


@pytest.mark.parametrize("precio", ["9999999999999999999", "-5", "abc"])
def test_precios_absurdos_se_rechazan(con_admin: TestClient, ruta_db: Path, precio: str) -> None:
    c = con_admin
    montar_menu(c, ruta_db)
    con = sqlite3.connect(ruta_db)
    try:
        categoria = con.execute("SELECT id FROM categoria LIMIT 1").fetchone()[0]
        r = c.post(
            "/menu/productos",
            data={"categoria_id": categoria, "nombre": "Raro", "precio": precio},
            follow_redirects=False,
        )
        assert r.status_code < 500
        assert con.execute("SELECT COUNT(*) FROM producto WHERE nombre = 'Raro'").fetchone()[0] == 0
    finally:
        con.close()


def test_pagina_inexistente_es_amable(con_admin: TestClient) -> None:
    r = con_admin.get("/no-existe")
    assert r.status_code == 404 and "No encontrado" in r.text


def test_error_inesperado_muestra_pagina_en_espanol(tmp_path: Path) -> None:
    from app.config import Config
    from app.main import crear_app

    app = crear_app(Config(ruta_db=tmp_path / "x.db", secreto=b"s"))

    def falla() -> None:
        raise RuntimeError("boom")

    app.add_api_route("/falla", falla)
    with TestClient(app, raise_server_exceptions=False) as c:
        r = c.get("/falla")
    assert r.status_code == 500 and "Algo salió mal" in r.text and "boom" not in r.text


def test_error_no_redirige_a_otro_sitio(con_admin: TestClient, ruta_db: Path) -> None:
    ids = montar_menu(con_admin, ruta_db)
    r = con_admin.post(
        f"/pedidos/{ids['mesa1']}/agregar",  # id de mesa, no de pedido: error de negocio
        data={"producto_id": ids["bandeja"]},
        headers={"referer": "http://192.168.1.50:8000//sitio-malo.com/x"},
        follow_redirects=False,
    )
    assert r.headers["location"].startswith("/sitio-malo.com/x?error=")
