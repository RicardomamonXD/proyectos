"""Varios meseros y la caja trabajando al mismo tiempo sobre la misma base."""

from __future__ import annotations

import threading
from collections.abc import Callable
from pathlib import Path

from fastapi.testclient import TestClient

from app import db
from app.negocio import caja, pedidos
from tests.ayuda import id_de, montar_menu


def _en_paralelo(
    n: int, tarea: Callable[[int], object]
) -> tuple[list[object], list[BaseException]]:
    resultados: list[object] = []
    errores: list[BaseException] = []
    barrera = threading.Barrier(n)

    def correr(i: int) -> None:
        barrera.wait()
        try:
            resultados.append(tarea(i))
        except BaseException as e:  # noqa: BLE001 - la prueba quiere ver cualquier error
            errores.append(e)

    hilos = [threading.Thread(target=correr, args=(i,)) for i in range(n)]
    for h in hilos:
        h.start()
    for h in hilos:
        h.join()
    return resultados, errores


def test_misma_mesa_a_la_vez_da_un_solo_pedido(con_admin: TestClient, ruta_db: Path) -> None:
    ids = montar_menu(con_admin, ruta_db)
    negocio = id_de(ruta_db, "SELECT id FROM negocio")
    usuario = id_de(ruta_db, "SELECT id FROM usuario")

    def abrir(_: int) -> str:
        with db.sesion_db(ruta_db) as con:
            return pedidos.abrir_en_mesa(con, negocio, ids["mesa1"], usuario)

    resultados, errores = _en_paralelo(12, abrir)
    assert not errores, errores
    assert len(set(resultados)) == 1


def test_numeros_de_pedido_unicos_a_la_vez(con_admin: TestClient, ruta_db: Path) -> None:
    montar_menu(con_admin, ruta_db)
    negocio = id_de(ruta_db, "SELECT id FROM negocio")
    usuario = id_de(ruta_db, "SELECT id FROM usuario")

    def crear(_: int) -> str:
        with db.sesion_db(ruta_db) as con:
            return pedidos.crear_sin_mesa(con, negocio, "llevar", usuario)

    _, errores = _en_paralelo(15, crear)
    assert not errores, errores
    with db.sesion_db(ruta_db) as con:
        numeros = [r[0] for r in con.execute("SELECT numero FROM pedido ORDER BY numero")]
    assert numeros == list(range(1, 16))


def test_stock_no_se_vende_dos_veces(con_admin: TestClient, ruta_db: Path) -> None:
    ids = montar_menu(con_admin, ruta_db)  # gaseosa: stock 3
    negocio = id_de(ruta_db, "SELECT id FROM negocio")
    usuario = id_de(ruta_db, "SELECT id FROM usuario")
    with db.sesion_db(ruta_db) as con:
        caja.abrir_caja(con, negocio, usuario, 0)
        with con:
            con.execute("UPDATE producto SET stock = 6 WHERE id = ?", (ids["gaseosa"],))
        lista = []
        for _ in range(3):  # tres pedidos de 2 gaseosas con stock 6...
            p = pedidos.crear_sin_mesa(con, negocio, "llevar", usuario)
            pedidos.agregar(con, negocio, p, ids["gaseosa"], 2)
            lista.append(p)
        # ...y después el conteo físico baja el stock a 3: solo uno puede cobrarse.
        with con:
            con.execute("UPDATE producto SET stock = 3 WHERE id = ?", (ids["gaseosa"],))

    def cobrar(i: int) -> int:
        with db.sesion_db(ruta_db) as con:
            return caja.cobrar(con, negocio, lista[i], "efectivo", usuario)

    cobrados, errores = _en_paralelo(3, cobrar)
    assert len(cobrados) == 1
    assert all("stock" in str(e) for e in errores), errores
    assert id_de(ruta_db, "SELECT stock FROM producto WHERE id = ?", ids["gaseosa"]) == "1"
