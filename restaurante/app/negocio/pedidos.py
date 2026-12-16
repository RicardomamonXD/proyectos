"""Pedidos: abrirlos, agregar platos, enviarlos a cocina, marcarlos listos y entregarlos."""

from __future__ import annotations

import sqlite3

from app import db
from app.negocio.errores import ErrorNegocio

TIPOS = ("mesa", "llevar", "domicilio")
MAXIMO_POR_LINEA = 999


def _insertar(
    con: sqlite3.Connection,
    negocio_id: str,
    tipo: str,
    usuario_id: str,
    mesa_id: str | None = None,
    cliente_id: str | None = None,
    notas: str = "",
) -> str:
    """Inserta el pedido con el siguiente número. Debe llamarse dentro de db.transaccion."""
    nuevo, momento = db.nuevo_id(), db.ahora()
    con.execute(
        "INSERT INTO pedido (id, negocio_id, numero, tipo, mesa_id, cliente_id, creado_por, "
        "notas, creado, actualizado) VALUES (?, ?, "
        "(SELECT COALESCE(MAX(numero), 0) + 1 FROM pedido WHERE negocio_id = ?), "
        "?, ?, ?, ?, ?, ?, ?)",
        (
            nuevo,
            negocio_id,
            negocio_id,
            tipo,
            mesa_id,
            cliente_id,
            usuario_id,
            notas.strip(),
            momento,
            momento,
        ),
    )
    return nuevo


def abrir_en_mesa(con: sqlite3.Connection, negocio_id: str, mesa_id: str, usuario_id: str) -> str:
    """Devuelve el pedido abierto de la mesa, o abre uno nuevo si está libre."""
    mesa = con.execute(
        "SELECT * FROM mesa WHERE id = ? AND negocio_id = ? AND activo = 1", (mesa_id, negocio_id)
    ).fetchone()
    if mesa is None:
        raise ErrorNegocio("Esa mesa no existe.")
    with db.transaccion(con):
        abierto = con.execute(
            "SELECT id FROM pedido WHERE mesa_id = ? AND estado = 'abierto'", (mesa_id,)
        ).fetchone()
        if abierto:
            return str(abierto["id"])
        return _insertar(con, negocio_id, "mesa", usuario_id, mesa_id=mesa_id)


def guardar_cliente(
    con: sqlite3.Connection, negocio_id: str, nombre: str, telefono: str, direccion: str
) -> str:
    """Crea el cliente o actualiza sus datos si el teléfono ya existe."""
    nombre, telefono, direccion = nombre.strip(), telefono.strip(), direccion.strip()
    if not nombre or not telefono:
        raise ErrorNegocio("El cliente necesita nombre y teléfono.")
    momento = db.ahora()
    existe = con.execute(
        "SELECT id FROM cliente WHERE negocio_id = ? AND telefono = ?", (negocio_id, telefono)
    ).fetchone()
    with con:
        if existe:
            con.execute(
                "UPDATE cliente SET nombre = ?, direccion = ?, actualizado = ? WHERE id = ?",
                (nombre, direccion, momento, existe["id"]),
            )
            return str(existe["id"])
        nuevo = db.nuevo_id()
        con.execute(
            "INSERT INTO cliente (id, negocio_id, nombre, telefono, direccion, creado, "
            "actualizado) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (nuevo, negocio_id, nombre, telefono, direccion, momento, momento),
        )
        return nuevo


def crear_sin_mesa(
    con: sqlite3.Connection,
    negocio_id: str,
    tipo: str,
    usuario_id: str,
    nombre: str = "",
    telefono: str = "",
    direccion: str = "",
    notas: str = "",
) -> str:
    """Pedido para llevar o a domicilio. A domicilio exige cliente con dirección."""
    if tipo not in ("llevar", "domicilio"):
        raise ErrorNegocio("Tipo de pedido no válido.")
    cliente_id = None
    if tipo == "domicilio":
        if not direccion.strip():
            raise ErrorNegocio("El domicilio necesita una dirección.")
        cliente_id = guardar_cliente(con, negocio_id, nombre, telefono, direccion)
    elif nombre.strip() and telefono.strip():
        cliente_id = guardar_cliente(con, negocio_id, nombre, telefono, direccion)
    elif nombre.strip():
        notas = f"Cliente: {nombre.strip()}. {notas}".strip()
    with db.transaccion(con):
        return _insertar(con, negocio_id, tipo, usuario_id, cliente_id=cliente_id, notas=notas)


def obtener(con: sqlite3.Connection, negocio_id: str, pedido_id: str) -> sqlite3.Row:
    pedido = con.execute(
        "SELECT p.*, m.numero AS mesa, c.nombre AS cliente, c.telefono, c.direccion, "
        "d.nombre AS domiciliario, u.nombre AS creado_por_nombre FROM pedido p "
        "LEFT JOIN mesa m ON m.id = p.mesa_id LEFT JOIN cliente c ON c.id = p.cliente_id "
        "LEFT JOIN domiciliario d ON d.id = p.domiciliario_id "
        "JOIN usuario u ON u.id = p.creado_por WHERE p.id = ? AND p.negocio_id = ?",
        (pedido_id, negocio_id),
    ).fetchone()
    if pedido is None:
        raise ErrorNegocio("Ese pedido no existe.")
    return pedido


def lineas(con: sqlite3.Connection, pedido_id: str) -> list[sqlite3.Row]:
    return con.execute(
        "SELECT * FROM pedido_linea WHERE pedido_id = ? ORDER BY creado, nombre", (pedido_id,)
    ).fetchall()


def total(con: sqlite3.Connection, pedido_id: str) -> int:
    return int(
        con.execute(
            "SELECT COALESCE(SUM(cantidad * precio_unitario), 0) FROM pedido_linea "
            "WHERE pedido_id = ?",
            (pedido_id,),
        ).fetchone()[0]
    )


def _abierto(con: sqlite3.Connection, negocio_id: str, pedido_id: str) -> sqlite3.Row:
    pedido = obtener(con, negocio_id, pedido_id)
    if pedido["estado"] != "abierto":
        raise ErrorNegocio("Este pedido ya está cerrado.")
    return pedido


def _linea(con: sqlite3.Connection, negocio_id: str, linea_id: str) -> sqlite3.Row:
    linea = con.execute(
        "SELECT l.*, p.estado AS estado_pedido FROM pedido_linea l "
        "JOIN pedido p ON p.id = l.pedido_id WHERE l.id = ? AND p.negocio_id = ?",
        (linea_id, negocio_id),
    ).fetchone()
    if linea is None:
        raise ErrorNegocio("Ese plato no existe.")
    if linea["estado_pedido"] != "abierto":
        raise ErrorNegocio("Este pedido ya está cerrado.")
    return linea


def reservado(con: sqlite3.Connection, producto_id: str, excluir_linea: str | None = None) -> int:
    """Unidades de un producto ya pedidas en pedidos abiertos (aún no cobradas ni anuladas).

    El stock solo se descuenta al cobrar, así que lo pedido en otras mesas se aparta aquí
    para no ofrecer dos veces la misma bebida.
    """
    return int(
        con.execute(
            "SELECT COALESCE(SUM(l.cantidad), 0) FROM pedido_linea l "
            "JOIN pedido p ON p.id = l.pedido_id "
            "WHERE l.producto_id = ? AND p.estado = 'abierto' AND l.id != ?",
            (producto_id, excluir_linea or ""),
        ).fetchone()[0]
    )


def agregar(
    con: sqlite3.Connection,
    negocio_id: str,
    pedido_id: str,
    producto_id: str,
    cantidad: int = 1,
    nota: str = "",
) -> None:
    """Agrega un plato. Si ya hay uno igual sin enviar (misma nota), suma la cantidad."""
    if not 1 <= cantidad <= MAXIMO_POR_LINEA:
        raise ErrorNegocio(f"La cantidad debe estar entre 1 y {MAXIMO_POR_LINEA}.")
    nota = nota.strip()
    with db.transaccion(con):
        _abierto(con, negocio_id, pedido_id)
        producto = con.execute(
            "SELECT * FROM producto WHERE id = ? AND negocio_id = ? AND activo = 1",
            (producto_id, negocio_id),
        ).fetchone()
        if producto is None:
            raise ErrorNegocio("Ese producto no está disponible.")
        if producto["controla_stock"]:
            libres = producto["stock"] - reservado(con, producto_id)
            if cantidad > libres:
                raise ErrorNegocio(f"Solo quedan {max(libres, 0)} de {producto['nombre']}.")
        momento = db.ahora()
        igual = con.execute(
            "SELECT id FROM pedido_linea WHERE pedido_id = ? AND producto_id = ? AND nota = ? "
            "AND estado = 'pendiente'",
            (pedido_id, producto_id, nota),
        ).fetchone()
        if igual:
            suma = con.execute(
                "SELECT cantidad FROM pedido_linea WHERE id = ?", (igual["id"],)
            ).fetchone()[0]
            if suma + cantidad > MAXIMO_POR_LINEA:
                raise ErrorNegocio(f"Máximo {MAXIMO_POR_LINEA} por línea.")
            con.execute(
                "UPDATE pedido_linea SET cantidad = cantidad + ?, actualizado = ? WHERE id = ?",
                (cantidad, momento, igual["id"]),
            )
        else:
            con.execute(
                "INSERT INTO pedido_linea (id, pedido_id, producto_id, nombre, cantidad, "
                "precio_unitario, nota, creado, actualizado) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    db.nuevo_id(),
                    pedido_id,
                    producto_id,
                    producto["nombre"],
                    cantidad,
                    producto["precio"],
                    nota,
                    momento,
                    momento,
                ),
            )
        con.execute("UPDATE pedido SET actualizado = ? WHERE id = ?", (momento, pedido_id))


def cambiar_linea(
    con: sqlite3.Connection, negocio_id: str, linea_id: str, cantidad: int, nota: str
) -> str:
    """Cambia cantidad y nota de un plato aún sin enviar; cantidad 0 lo quita."""
    if cantidad > MAXIMO_POR_LINEA:
        raise ErrorNegocio(f"La cantidad máxima es {MAXIMO_POR_LINEA}.")
    with db.transaccion(con):
        linea = _linea(con, negocio_id, linea_id)
        if linea["estado"] != "pendiente":
            raise ErrorNegocio("Ese plato ya se envió a cocina.")
        if cantidad > 0:
            producto = con.execute(
                "SELECT nombre, controla_stock, stock FROM producto WHERE id = ?",
                (linea["producto_id"],),
            ).fetchone()
            if producto and producto["controla_stock"]:
                libres = producto["stock"] - reservado(con, linea["producto_id"], linea_id)
                if cantidad > libres:
                    raise ErrorNegocio(f"Solo quedan {max(libres, 0)} de {producto['nombre']}.")
        if cantidad <= 0:
            con.execute("DELETE FROM pedido_linea WHERE id = ?", (linea_id,))
        else:
            con.execute(
                "UPDATE pedido_linea SET cantidad = ?, nota = ?, actualizado = ? WHERE id = ?",
                (cantidad, nota.strip(), db.ahora(), linea_id),
            )
    return str(linea["pedido_id"])


def quitar_linea(con: sqlite3.Connection, negocio_id: str, linea_id: str, rol: str) -> str:
    """Quita un plato. Uno ya enviado a cocina solo lo quita el admin o el cajero."""
    linea = _linea(con, negocio_id, linea_id)
    if linea["estado"] != "pendiente" and rol not in ("admin", "cajero"):
        raise ErrorNegocio("Solo el cajero o el admin pueden quitar un plato ya enviado.")
    with con:
        con.execute("DELETE FROM pedido_linea WHERE id = ?", (linea_id,))
    return str(linea["pedido_id"])


def enviar_a_cocina(con: sqlite3.Connection, negocio_id: str, pedido_id: str) -> int:
    _abierto(con, negocio_id, pedido_id)
    with con:
        cur = con.execute(
            "UPDATE pedido_linea SET estado = 'en_cocina', actualizado = ? "
            "WHERE pedido_id = ? AND estado = 'pendiente'",
            (db.ahora(), pedido_id),
        )
    if cur.rowcount == 0:
        raise ErrorNegocio("No hay platos nuevos para enviar.")
    return int(cur.rowcount)


def _mover(con: sqlite3.Connection, negocio_id: str, linea_id: str, desde: str, hacia: str) -> str:
    linea = _linea(con, negocio_id, linea_id)
    if linea["estado"] != desde:
        raise ErrorNegocio("El plato cambió de estado; recarga la pantalla.")
    with con:
        con.execute(
            "UPDATE pedido_linea SET estado = ?, actualizado = ? WHERE id = ?",
            (hacia, db.ahora(), linea_id),
        )
    return str(linea["pedido_id"])


def marcar_listo(con: sqlite3.Connection, negocio_id: str, linea_id: str) -> str:
    return _mover(con, negocio_id, linea_id, "en_cocina", "listo")


def marcar_pedido_listo(con: sqlite3.Connection, negocio_id: str, pedido_id: str) -> int:
    _abierto(con, negocio_id, pedido_id)
    with con:
        cur = con.execute(
            "UPDATE pedido_linea SET estado = 'listo', actualizado = ? "
            "WHERE pedido_id = ? AND estado = 'en_cocina'",
            (db.ahora(), pedido_id),
        )
    return int(cur.rowcount)


def marcar_entregado(con: sqlite3.Connection, negocio_id: str, linea_id: str) -> str:
    return _mover(con, negocio_id, linea_id, "listo", "entregado")


def entregar_listos(con: sqlite3.Connection, negocio_id: str, pedido_id: str) -> int:
    _abierto(con, negocio_id, pedido_id)
    with con:
        cur = con.execute(
            "UPDATE pedido_linea SET estado = 'entregado', actualizado = ? "
            "WHERE pedido_id = ? AND estado = 'listo'",
            (db.ahora(), pedido_id),
        )
    return int(cur.rowcount)


def anular(con: sqlite3.Connection, negocio_id: str, pedido_id: str, usuario_id: str) -> None:
    _abierto(con, negocio_id, pedido_id)
    with con:
        con.execute(
            "UPDATE pedido SET estado = 'anulado', cerrado_por = ?, actualizado = ? WHERE id = ?",
            (usuario_id, db.ahora(), pedido_id),
        )


def asignar_domiciliario(
    con: sqlite3.Connection, negocio_id: str, pedido_id: str, domiciliario_id: str | None
) -> None:
    pedido = _abierto(con, negocio_id, pedido_id)
    if pedido["tipo"] != "domicilio":
        raise ErrorNegocio("Solo los domicilios llevan domiciliario.")
    if domiciliario_id:
        existe = con.execute(
            "SELECT 1 FROM domiciliario WHERE id = ? AND negocio_id = ? AND activo = 1",
            (domiciliario_id, negocio_id),
        ).fetchone()
        if existe is None:
            raise ErrorNegocio("Ese domiciliario no existe.")
    with con:
        con.execute(
            "UPDATE pedido SET domiciliario_id = ?, actualizado = ? WHERE id = ?",
            (domiciliario_id or None, db.ahora(), pedido_id),
        )


def cambiar_entrega(con: sqlite3.Connection, negocio_id: str, pedido_id: str, entrega: str) -> None:
    pedido = obtener(con, negocio_id, pedido_id)
    if pedido["tipo"] != "domicilio":
        raise ErrorNegocio("Solo los domicilios tienen entrega.")
    if entrega not in ("", "en_camino", "entregado"):
        raise ErrorNegocio("Estado de entrega no válido.")
    if entrega == "en_camino" and not pedido["domiciliario_id"]:
        raise ErrorNegocio("Asigna un domiciliario antes de despachar.")
    with con:
        con.execute(
            "UPDATE pedido SET entrega = ?, actualizado = ? WHERE id = ?",
            (entrega, db.ahora(), pedido_id),
        )


def abiertos(con: sqlite3.Connection, negocio_id: str) -> list[sqlite3.Row]:
    """Todos los pedidos abiertos con su total, para la lista de pedidos y la caja."""
    return con.execute(
        "SELECT p.*, m.numero AS mesa, c.nombre AS cliente, d.nombre AS domiciliario, "
        "(SELECT COALESCE(SUM(cantidad * precio_unitario), 0) FROM pedido_linea "
        " WHERE pedido_id = p.id) AS valor, "
        "(SELECT COUNT(*) FROM pedido_linea WHERE pedido_id = p.id AND estado = 'listo') AS listos "
        "FROM pedido p LEFT JOIN mesa m ON m.id = p.mesa_id "
        "LEFT JOIN cliente c ON c.id = p.cliente_id "
        "LEFT JOIN domiciliario d ON d.id = p.domiciliario_id "
        "WHERE p.negocio_id = ? AND p.estado = 'abierto' ORDER BY p.numero",
        (negocio_id,),
    ).fetchall()


def para_cocina(
    con: sqlite3.Connection, negocio_id: str
) -> list[tuple[sqlite3.Row, list[sqlite3.Row]]]:
    """Pedidos con platos en cocina o listos, del más antiguo al más nuevo."""
    filas = con.execute(
        "SELECT l.*, p.numero, p.tipo, m.numero AS mesa, p.notas AS notas_pedido "
        "FROM pedido_linea l JOIN pedido p ON p.id = l.pedido_id "
        "LEFT JOIN mesa m ON m.id = p.mesa_id "
        "WHERE p.negocio_id = ? AND p.estado = 'abierto' AND l.estado IN ('en_cocina', 'listo') "
        "ORDER BY p.numero, l.creado",
        (negocio_id,),
    ).fetchall()
    grupos: dict[str, list[sqlite3.Row]] = {}
    for f in filas:
        grupos.setdefault(f["pedido_id"], []).append(f)
    resultado = [(g[0], g) for g in grupos.values()]
    # Primero los que aún tienen algo por preparar.
    resultado.sort(key=lambda par: all(x["estado"] == "listo" for x in par[1]))
    return resultado


def crear_domiciliario(con: sqlite3.Connection, negocio_id: str, nombre: str, telefono: str) -> str:
    if not nombre.strip():
        raise ErrorNegocio("Escribe el nombre del domiciliario.")
    nuevo, momento = db.nuevo_id(), db.ahora()
    with con:
        con.execute(
            "INSERT INTO domiciliario (id, negocio_id, nombre, telefono, creado, actualizado) "
            "VALUES (?, ?, ?, ?, ?, ?)",
            (nuevo, negocio_id, nombre.strip(), telefono.strip(), momento, momento),
        )
    return nuevo
