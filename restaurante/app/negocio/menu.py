"""Menú (categorías y productos) y mesas, con la regla de precios con caja abierta."""

from __future__ import annotations

import sqlite3

from app import db
from app.negocio.errores import ErrorNegocio


def crear_categoria(con: sqlite3.Connection, negocio_id: str, nombre: str) -> str:
    nombre = nombre.strip()
    if not nombre:
        raise ErrorNegocio("Escribe el nombre de la categoría.")
    orden = con.execute(
        "SELECT COALESCE(MAX(orden), 0) + 1 FROM categoria WHERE negocio_id = ?", (negocio_id,)
    ).fetchone()[0]
    nuevo, momento = db.nuevo_id(), db.ahora()
    with con:
        con.execute(
            "INSERT INTO categoria (id, negocio_id, nombre, orden, creado, actualizado) "
            "VALUES (?, ?, ?, ?, ?, ?)",
            (nuevo, negocio_id, nombre, orden, momento, momento),
        )
    return nuevo


def _validar_producto(
    con: sqlite3.Connection, negocio_id: str, categoria_id: str, nombre: str
) -> None:
    if not nombre.strip():
        raise ErrorNegocio("Escribe el nombre del producto.")
    existe = con.execute(
        "SELECT 1 FROM categoria WHERE id = ? AND negocio_id = ?", (categoria_id, negocio_id)
    ).fetchone()
    if existe is None:
        raise ErrorNegocio("Elige una categoría.")


def crear_producto(
    con: sqlite3.Connection,
    negocio_id: str,
    categoria_id: str,
    nombre: str,
    precio: int,
    controla_stock: bool = False,
    stock: int = 0,
) -> str:
    _validar_producto(con, negocio_id, categoria_id, nombre)
    nuevo, momento = db.nuevo_id(), db.ahora()
    with con:
        con.execute(
            "INSERT INTO producto (id, negocio_id, categoria_id, nombre, precio, controla_stock, "
            "stock, creado, actualizado) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                nuevo,
                negocio_id,
                categoria_id,
                nombre.strip(),
                precio,
                int(controla_stock),
                stock,
                momento,
                momento,
            ),
        )
    return nuevo


def actualizar_producto(
    con: sqlite3.Connection,
    negocio_id: str,
    producto_id: str,
    usuario_id: str,
    *,
    categoria_id: str,
    nombre: str,
    precio: int,
    controla_stock: bool,
    stock: int,
    activo: bool,
) -> bool:
    """Guarda los cambios. Si hay caja abierta y cambia el precio, el precio queda pendiente
    hasta que se abra la siguiente caja. Devuelve True cuando eso pasa."""
    from app.negocio.caja import caja_abierta  # evita importación circular

    actual = con.execute(
        "SELECT * FROM producto WHERE id = ? AND negocio_id = ?", (producto_id, negocio_id)
    ).fetchone()
    if actual is None:
        raise ErrorNegocio("Ese producto no existe.")
    _validar_producto(con, negocio_id, categoria_id, nombre)
    momento = db.ahora()
    queda_pendiente = precio != actual["precio"] and caja_abierta(con, negocio_id) is not None
    with con:
        con.execute(
            "UPDATE producto SET categoria_id = ?, nombre = ?, precio = ?, controla_stock = ?, "
            "stock = ?, activo = ?, actualizado = ? WHERE id = ?",
            (
                categoria_id,
                nombre.strip(),
                actual["precio"] if queda_pendiente else precio,
                int(controla_stock),
                stock,
                int(activo),
                momento,
                producto_id,
            ),
        )
        if precio != actual["precio"]:
            con.execute(
                "DELETE FROM cambio_precio_pendiente WHERE producto_id = ? AND aplicado IS NULL",
                (producto_id,),
            )
        if queda_pendiente:
            con.execute(
                "INSERT INTO cambio_precio_pendiente (id, producto_id, precio_nuevo, pedido_por, "
                "creado) VALUES (?, ?, ?, ?, ?)",
                (db.nuevo_id(), producto_id, precio, usuario_id, momento),
            )
    return queda_pendiente


def aplicar_precios_pendientes(con: sqlite3.Connection, negocio_id: str) -> int:
    """Aplica los precios pendientes. Se llama dentro de la transacción que abre la caja."""
    momento = db.ahora()
    pendientes = con.execute(
        "SELECT c.id, c.producto_id, c.precio_nuevo FROM cambio_precio_pendiente c "
        "JOIN producto p ON p.id = c.producto_id WHERE p.negocio_id = ? AND c.aplicado IS NULL",
        (negocio_id,),
    ).fetchall()
    for c in pendientes:
        con.execute(
            "UPDATE producto SET precio = ?, actualizado = ? WHERE id = ?",
            (c["precio_nuevo"], momento, c["producto_id"]),
        )
        con.execute(
            "UPDATE cambio_precio_pendiente SET aplicado = ? WHERE id = ?", (momento, c["id"])
        )
    return len(pendientes)


def productos_por_categoria(
    con: sqlite3.Connection, negocio_id: str, solo_activos: bool = True
) -> list[tuple[sqlite3.Row, list[sqlite3.Row]]]:
    """Categorías en orden, cada una con sus productos y su precio pendiente si lo hay."""
    filtro = "AND p.activo = 1" if solo_activos else ""
    productos = con.execute(
        "SELECT p.*, (SELECT precio_nuevo FROM cambio_precio_pendiente c "
        "WHERE c.producto_id = p.id AND c.aplicado IS NULL) AS precio_pendiente, "
        "p.stock - (SELECT COALESCE(SUM(l.cantidad), 0) FROM pedido_linea l "
        "JOIN pedido pe ON pe.id = l.pedido_id "
        "WHERE l.producto_id = p.id AND pe.estado = 'abierto') AS disponible "
        f"FROM producto p WHERE p.negocio_id = ? {filtro} ORDER BY p.nombre",
        (negocio_id,),
    ).fetchall()
    categorias = con.execute(
        "SELECT * FROM categoria WHERE negocio_id = ? ORDER BY orden, nombre", (negocio_id,)
    ).fetchall()
    resultado = []
    for cat in categorias:
        propios = [p for p in productos if p["categoria_id"] == cat["id"]]
        if propios or not solo_activos:
            resultado.append((cat, propios))
    return resultado


def crear_mesa(con: sqlite3.Connection, negocio_id: str, numero: str, zona: str = "") -> str:
    numero = numero.strip()
    if not numero:
        raise ErrorNegocio("Escribe el número o nombre de la mesa.")
    existe = con.execute(
        "SELECT 1 FROM mesa WHERE negocio_id = ? AND numero = ?", (negocio_id, numero)
    ).fetchone()
    if existe:
        raise ErrorNegocio("Ya existe una mesa con ese número.")
    nuevo, momento = db.nuevo_id(), db.ahora()
    with con:
        con.execute(
            "INSERT INTO mesa (id, negocio_id, numero, zona, creado, actualizado) "
            "VALUES (?, ?, ?, ?, ?, ?)",
            (nuevo, negocio_id, numero, zona.strip(), momento, momento),
        )
    return nuevo


def alternar_mesa(con: sqlite3.Connection, negocio_id: str, mesa_id: str) -> None:
    ocupada = con.execute(
        "SELECT 1 FROM pedido WHERE mesa_id = ? AND estado = 'abierto'", (mesa_id,)
    ).fetchone()
    if ocupada:
        raise ErrorNegocio("No se puede desactivar una mesa ocupada.")
    with con:
        con.execute(
            "UPDATE mesa SET activo = 1 - activo, actualizado = ? WHERE id = ? AND negocio_id = ?",
            (db.ahora(), mesa_id, negocio_id),
        )


def mesas_con_estado(con: sqlite3.Connection, negocio_id: str) -> list[sqlite3.Row]:
    """Mesas activas con su pedido abierto (si lo hay), total y platos listos para llevar."""
    return con.execute(
        "SELECT m.*, p.id AS pedido_id, p.numero AS pedido_numero, p.creado AS desde, "
        "(SELECT COALESCE(SUM(cantidad * precio_unitario), 0) FROM pedido_linea "
        " WHERE pedido_id = p.id) AS total, "
        "(SELECT COUNT(*) FROM pedido_linea WHERE pedido_id = p.id AND estado = 'listo') AS listos, "
        "(SELECT COUNT(*) FROM pedido_linea WHERE pedido_id = p.id AND estado = 'pendiente') "
        " AS sin_enviar "
        "FROM mesa m LEFT JOIN pedido p ON p.mesa_id = m.id AND p.estado = 'abierto' "
        "WHERE m.negocio_id = ? AND m.activo = 1 "
        "ORDER BY m.zona, CAST(m.numero AS INTEGER), m.numero",
        (negocio_id,),
    ).fetchall()
