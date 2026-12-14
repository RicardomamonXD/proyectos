from __future__ import annotations

import sqlite3

from fastapi.testclient import TestClient

from app import db
from tests.conftest import ADMIN


def test_sin_usuarios_pide_configurar(cliente: TestClient) -> None:
    r = cliente.get("/", follow_redirects=False)
    assert r.headers["location"] == "/configurar"


def test_configurar_una_sola_vez(cliente: TestClient) -> None:
    assert cliente.post("/configurar", data=ADMIN, follow_redirects=False).status_code == 303
    otro = {**ADMIN, "usuario": "intruso"}
    r = cliente.post("/configurar", data=otro, follow_redirects=False)
    assert r.headers["location"] == "/entrar"
    assert (
        cliente.post("/entrar", data={"usuario": "intruso", "clave": "clave123"}).status_code == 401
    )


def test_configurar_valida_claves(cliente: TestClient) -> None:
    r = cliente.post("/configurar", data={**ADMIN, "confirmacion": "distinta"})
    assert r.status_code == 400
    assert "no coinciden" in r.text


def test_entrar_mal_y_bien(cliente: TestClient) -> None:
    cliente.post("/configurar", data=ADMIN)
    assert cliente.post("/entrar", data={"usuario": "admin", "clave": "mala"}).status_code == 401
    r = cliente.post("/entrar", data={"usuario": "ADMIN", "clave": "clave123"})
    assert r.status_code == 200
    assert "Hola, Ricardo" in r.text


def test_sin_sesion_va_a_entrar(cliente: TestClient) -> None:
    cliente.post("/configurar", data=ADMIN)
    r = cliente.get("/usuarios", follow_redirects=False)
    assert r.headers["location"] == "/entrar"


def test_cookie_falsa_no_entra(cliente: TestClient) -> None:
    cliente.post("/configurar", data=ADMIN)
    cliente.cookies.set("sesion", "id.9999999999.firmafalsa")
    assert cliente.get("/", follow_redirects=False).headers["location"] == "/entrar"


def test_salir(con_admin: TestClient) -> None:
    con_admin.post("/salir")
    assert con_admin.get("/", follow_redirects=False).headers["location"] == "/entrar"


def test_admin_crea_mesero_y_mesero_no_ve_usuarios(con_admin: TestClient) -> None:
    datos = {
        "nombre": "Ana",
        "usuario": "ana",
        "rol": "mesero",
        "clave": "mesero1",
        "confirmacion": "mesero1",
    }
    assert con_admin.post("/usuarios", data=datos, follow_redirects=False).status_code == 303
    assert "Ana" in con_admin.get("/usuarios").text
    assert con_admin.post("/usuarios", data=datos).status_code == 400  # repetido
    con_admin.post("/salir")
    r = con_admin.post("/entrar", data={"usuario": "ana", "clave": "mesero1"})
    assert "Pedidos" in r.text and "Usuarios" not in r.text
    assert con_admin.get("/usuarios").status_code == 403


def test_rol_invalido(con_admin: TestClient) -> None:
    datos = {
        "nombre": "X",
        "usuario": "x",
        "rol": "jefe",
        "clave": "123456",
        "confirmacion": "123456",
    }
    assert con_admin.post("/usuarios", data=datos).status_code == 400


def test_desactivar_corta_acceso(con_admin: TestClient, tmp_path) -> None:  # type: ignore[no-untyped-def]
    datos = {
        "nombre": "Luis",
        "usuario": "luis",
        "rol": "cocina",
        "clave": "cocina1",
        "confirmacion": "cocina1",
    }
    con_admin.post("/usuarios", data=datos)
    con = sqlite3.connect(tmp_path / "prueba.db")
    luis_id, admin_id = (
        con.execute("SELECT id FROM usuario WHERE usuario = ?", (u,)).fetchone()[0]
        for u in ("luis", "admin")
    )
    con_admin.post(f"/usuarios/{luis_id}/estado")
    con_admin.post(f"/usuarios/{admin_id}/estado")  # no se puede desactivar a sí mismo
    estados = dict(con.execute("SELECT usuario, activo FROM usuario").fetchall())
    assert estados == {"admin": 1, "luis": 0}
    con_admin.post("/salir")
    assert (
        con_admin.post("/entrar", data={"usuario": "luis", "clave": "cocina1"}).status_code == 401
    )


def test_migracion_idempotente_y_wal(tmp_path) -> None:  # type: ignore[no-untyped-def]
    ruta = tmp_path / "m.db"
    assert db.migrar(ruta) == len(db.MIGRACIONES)
    assert db.migrar(ruta) == len(db.MIGRACIONES)
    con = sqlite3.connect(ruta)
    assert con.execute("PRAGMA journal_mode").fetchone()[0] == "wal"
