"""Atajos para pruebas que recorren la app como lo haría una persona."""

from __future__ import annotations

import re
import sqlite3
from pathlib import Path

from fastapi.testclient import TestClient


def crear_usuario(c: TestClient, usuario: str, rol: str) -> None:
    c.post(
        "/usuarios",
        data={
            "nombre": usuario.title(),
            "usuario": usuario,
            "rol": rol,
            "clave": "clave123",
            "confirmacion": "clave123",
        },
    )


def entrar(c: TestClient, usuario: str) -> None:
    c.post("/salir")
    r = c.post("/entrar", data={"usuario": usuario, "clave": "clave123"})
    assert r.status_code == 200, r.text


def id_de(ruta_db: Path, sql: str, *args: object) -> str:
    con = sqlite3.connect(ruta_db)
    try:
        return str(con.execute(sql, args).fetchone()[0])
    finally:
        con.close()


def montar_menu(c: TestClient, ruta_db: Path) -> dict[str, str]:
    """Crea categorías, productos y dos mesas. Devuelve los ids por nombre."""
    c.post("/menu/categorias", data={"nombre": "Platos"})
    c.post("/menu/categorias", data={"nombre": "Bebidas"})
    platos = id_de(ruta_db, "SELECT id FROM categoria WHERE nombre = 'Platos'")
    bebidas = id_de(ruta_db, "SELECT id FROM categoria WHERE nombre = 'Bebidas'")
    c.post(
        "/menu/productos", data={"categoria_id": platos, "nombre": "Bandeja", "precio": "25.000"}
    )
    c.post(
        "/menu/productos",
        data={
            "categoria_id": bebidas,
            "nombre": "Gaseosa",
            "precio": "4000",
            "controla_stock": "1",
            "stock": "3",
        },
    )
    c.post("/mesas/gestionar", data={"numero": "1", "zona": "Salón"})
    c.post("/mesas/gestionar", data={"numero": "2"})
    return {
        "bandeja": id_de(ruta_db, "SELECT id FROM producto WHERE nombre = 'Bandeja'"),
        "gaseosa": id_de(ruta_db, "SELECT id FROM producto WHERE nombre = 'Gaseosa'"),
        "mesa1": id_de(ruta_db, "SELECT id FROM mesa WHERE numero = '1'"),
        "mesa2": id_de(ruta_db, "SELECT id FROM mesa WHERE numero = '2'"),
    }


def pedido_de(respuesta_location: str) -> str:
    m = re.search(r"/pedidos/([0-9a-f-]{36})", respuesta_location)
    assert m, respuesta_location
    return m.group(1)
