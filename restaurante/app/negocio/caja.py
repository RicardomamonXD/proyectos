"""Turnos de caja: abrir, cobrar pedidos, cerrar y resumir."""

from __future__ import annotations

import sqlite3
from dataclasses import dataclass, field

from app import db
from app.negocio import menu
from app.negocio.errores import ErrorNegocio

METODOS = ("efectivo", "tarjeta", "transferencia")


def caja_abierta(con: sqlite3.Connection, negocio_id: str) -> sqlite3.Row | None:
    return con.execute(
        "SELECT c.*, u.nombre AS abierta_por_nombre FROM caja c "
        "JOIN usuario u ON u.id = c.abierta_por WHERE c.negocio_id = ? AND c.cerrada IS NULL",
        (negocio_id,),
    ).fetchone()


def abrir_caja(con: sqlite3.Connection, negocio_id: str, usuario_id: str, base: int) -> str:
    """Abre un turno y aplica los cambios de precio que quedaron pendientes."""
    caja_id = db.nuevo_id()
    with db.transaccion(con):
        if caja_abierta(con, negocio_id):
            raise ErrorNegocio("Ya hay una caja abierta.")
        con.execute(
            "INSERT INTO caja (id, negocio_id, abierta_por, base, abierta) VALUES (?, ?, ?, ?, ?)",
            (caja_id, negocio_id, usuario_id, base, db.ahora()),
        )
        menu.aplicar_precios_pendientes(con, negocio_id)
    return caja_id


def cobrar(
    con: sqlite3.Connection, negocio_id: str, pedido_id: str, metodo: str, usuario_id: str
) -> int:
    """Cobra un pedido abierto: descuenta stock, fija el total y libera la mesa."""
    if metodo not in METODOS:
        raise ErrorNegocio("Elige un método de pago.")
    with db.transaccion(con):
        caja = caja_abierta(con, negocio_id)
        if caja is None:
            raise ErrorNegocio("Abre la caja antes de cobrar.")
        pedido = con.execute(
            "SELECT * FROM pedido WHERE id = ? AND negocio_id = ?", (pedido_id, negocio_id)
        ).fetchone()
        if pedido is None or pedido["estado"] != "abierto":
            raise ErrorNegocio("Ese pedido no está abierto.")
        lineas = con.execute(
            "SELECT l.producto_id, l.nombre, SUM(l.cantidad) AS cantidad, "
            "SUM(l.cantidad * l.precio_unitario) AS valor, p.controla_stock, p.stock "
            "FROM pedido_linea l JOIN producto p ON p.id = l.producto_id "
            "WHERE l.pedido_id = ? GROUP BY l.producto_id",
            (pedido_id,),
        ).fetchall()
        if not lineas:
            raise ErrorNegocio("El pedido no tiene productos.")
        for ln in lineas:
            if ln["controla_stock"] and ln["stock"] < ln["cantidad"]:
                raise ErrorNegocio(
                    f"No hay stock suficiente de {ln['nombre']} (quedan {ln['stock']})."
                )
        total = sum(ln["valor"] for ln in lineas)
        momento = db.ahora()
        for ln in lineas:
            if ln["controla_stock"]:
                con.execute(
                    "UPDATE producto SET stock = stock - ?, actualizado = ? WHERE id = ?",
                    (ln["cantidad"], momento, ln["producto_id"]),
                )
        con.execute(
            "UPDATE pedido SET estado = 'pagado', metodo_pago = ?, total = ?, caja_id = ?, "
            "cerrado_por = ?, actualizado = ? WHERE id = ?",
            (metodo, total, caja["id"], usuario_id, momento, pedido_id),
        )
    return int(total)


def cerrar_caja(
    con: sqlite3.Connection, negocio_id: str, usuario_id: str, efectivo_contado: int
) -> str:
    """Cierra el turno abierto; no deja cerrar con pedidos sin cobrar."""
    with db.transaccion(con):
        caja = caja_abierta(con, negocio_id)
        if caja is None:
            raise ErrorNegocio("No hay caja abierta.")
        abiertos = con.execute(
            "SELECT COUNT(*) FROM pedido WHERE negocio_id = ? AND estado = 'abierto'",
            (negocio_id,),
        ).fetchone()[0]
        if abiertos:
            raise ErrorNegocio(f"Hay {abiertos} pedido(s) sin cobrar. Cóbralos o anúlalos primero.")
        con.execute(
            "UPDATE caja SET cerrada = ?, cerrada_por = ?, efectivo_contado = ? WHERE id = ?",
            (db.ahora(), usuario_id, efectivo_contado, caja["id"]),
        )
    return str(caja["id"])


@dataclass
class Resumen:
    """Números de un turno de caja."""

    caja: sqlite3.Row
    por_metodo: dict[str, int] = field(default_factory=dict)
    pedidos: int = 0
    anulados: int = 0
    total: int = 0
    productos: list[sqlite3.Row] = field(default_factory=list)

    @property
    def efectivo_esperado(self) -> int:
        return int(self.caja["base"]) + self.por_metodo.get("efectivo", 0)

    @property
    def diferencia(self) -> int | None:
        contado = self.caja["efectivo_contado"]
        return None if contado is None else int(contado) - self.efectivo_esperado


def resumen(con: sqlite3.Connection, negocio_id: str, caja_id: str) -> Resumen:
    caja = con.execute(
        "SELECT c.*, a.nombre AS abierta_por_nombre, b.nombre AS cerrada_por_nombre "
        "FROM caja c JOIN usuario a ON a.id = c.abierta_por "
        "LEFT JOIN usuario b ON b.id = c.cerrada_por WHERE c.id = ? AND c.negocio_id = ?",
        (caja_id, negocio_id),
    ).fetchone()
    if caja is None:
        raise ErrorNegocio("Esa caja no existe.")
    r = Resumen(caja=caja)
    for fila in con.execute(
        "SELECT metodo_pago, COUNT(*) AS n, SUM(total) AS valor FROM pedido "
        "WHERE caja_id = ? AND estado = 'pagado' GROUP BY metodo_pago",
        (caja_id,),
    ):
        r.por_metodo[fila["metodo_pago"]] = int(fila["valor"])
        r.pedidos += int(fila["n"])
    r.total = sum(r.por_metodo.values())
    fin = caja["cerrada"] or "9999"
    r.anulados = con.execute(
        "SELECT COUNT(*) FROM pedido WHERE negocio_id = ? AND estado = 'anulado' "
        "AND actualizado BETWEEN ? AND ?",
        (negocio_id, caja["abierta"], fin),
    ).fetchone()[0]
    r.productos = con.execute(
        "SELECT l.nombre, SUM(l.cantidad) AS cantidad, SUM(l.cantidad * l.precio_unitario) AS valor "
        "FROM pedido_linea l JOIN pedido p ON p.id = l.pedido_id "
        "WHERE p.caja_id = ? AND p.estado = 'pagado' GROUP BY l.nombre ORDER BY valor DESC",
        (caja_id,),
    ).fetchall()
    return r
