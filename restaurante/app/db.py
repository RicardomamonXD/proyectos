"""Acceso a SQLite: conexión, modo WAL y migraciones numeradas con PRAGMA user_version."""

from __future__ import annotations

import sqlite3
import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path

# Cada entrada es una migración. Nunca se edita una ya publicada: se agrega otra al final.
MIGRACIONES: tuple[str, ...] = (
    """
    CREATE TABLE negocio (
        id TEXT PRIMARY KEY,
        nombre TEXT NOT NULL,
        tipo TEXT NOT NULL DEFAULT 'restaurante',
        moneda TEXT NOT NULL DEFAULT 'COP',
        creado TEXT NOT NULL,
        actualizado TEXT NOT NULL
    );
    CREATE TABLE usuario (
        id TEXT PRIMARY KEY,
        negocio_id TEXT NOT NULL REFERENCES negocio(id) ON DELETE CASCADE,
        nombre TEXT NOT NULL,
        usuario TEXT NOT NULL COLLATE NOCASE UNIQUE,
        clave_hash TEXT NOT NULL,
        rol TEXT NOT NULL CHECK (rol IN ('admin', 'cajero', 'mesero', 'cocina')),
        activo INTEGER NOT NULL DEFAULT 1,
        creado TEXT NOT NULL,
        actualizado TEXT NOT NULL
    );
    """,
    """
    CREATE TABLE categoria (
        id TEXT PRIMARY KEY,
        negocio_id TEXT NOT NULL REFERENCES negocio(id) ON DELETE CASCADE,
        nombre TEXT NOT NULL,
        orden INTEGER NOT NULL DEFAULT 0,
        activo INTEGER NOT NULL DEFAULT 1,
        creado TEXT NOT NULL,
        actualizado TEXT NOT NULL
    );
    CREATE TABLE producto (
        id TEXT PRIMARY KEY,
        negocio_id TEXT NOT NULL REFERENCES negocio(id) ON DELETE CASCADE,
        categoria_id TEXT NOT NULL REFERENCES categoria(id),
        nombre TEXT NOT NULL,
        precio INTEGER NOT NULL CHECK (precio >= 0),
        controla_stock INTEGER NOT NULL DEFAULT 0,
        stock INTEGER NOT NULL DEFAULT 0,
        activo INTEGER NOT NULL DEFAULT 1,
        creado TEXT NOT NULL,
        actualizado TEXT NOT NULL
    );
    CREATE TABLE mesa (
        id TEXT PRIMARY KEY,
        negocio_id TEXT NOT NULL REFERENCES negocio(id) ON DELETE CASCADE,
        numero TEXT NOT NULL,
        zona TEXT NOT NULL DEFAULT '',
        activo INTEGER NOT NULL DEFAULT 1,
        creado TEXT NOT NULL,
        actualizado TEXT NOT NULL,
        UNIQUE (negocio_id, numero)
    );
    CREATE TABLE cliente (
        id TEXT PRIMARY KEY,
        negocio_id TEXT NOT NULL REFERENCES negocio(id) ON DELETE CASCADE,
        nombre TEXT NOT NULL,
        telefono TEXT NOT NULL,
        direccion TEXT NOT NULL DEFAULT '',
        creado TEXT NOT NULL,
        actualizado TEXT NOT NULL,
        UNIQUE (negocio_id, telefono)
    );
    CREATE TABLE domiciliario (
        id TEXT PRIMARY KEY,
        negocio_id TEXT NOT NULL REFERENCES negocio(id) ON DELETE CASCADE,
        nombre TEXT NOT NULL,
        telefono TEXT NOT NULL DEFAULT '',
        activo INTEGER NOT NULL DEFAULT 1,
        creado TEXT NOT NULL,
        actualizado TEXT NOT NULL
    );
    CREATE TABLE caja (
        id TEXT PRIMARY KEY,
        negocio_id TEXT NOT NULL REFERENCES negocio(id) ON DELETE CASCADE,
        abierta_por TEXT NOT NULL REFERENCES usuario(id),
        base INTEGER NOT NULL CHECK (base >= 0),
        abierta TEXT NOT NULL,
        cerrada_por TEXT REFERENCES usuario(id),
        cerrada TEXT,
        efectivo_contado INTEGER
    );
    CREATE UNIQUE INDEX una_caja_abierta ON caja(negocio_id) WHERE cerrada IS NULL;
    CREATE TABLE pedido (
        id TEXT PRIMARY KEY,
        negocio_id TEXT NOT NULL REFERENCES negocio(id) ON DELETE CASCADE,
        numero INTEGER NOT NULL,
        tipo TEXT NOT NULL CHECK (tipo IN ('mesa', 'llevar', 'domicilio')),
        mesa_id TEXT REFERENCES mesa(id),
        cliente_id TEXT REFERENCES cliente(id),
        domiciliario_id TEXT REFERENCES domiciliario(id),
        entrega TEXT NOT NULL DEFAULT '' CHECK (entrega IN ('', 'en_camino', 'entregado')),
        estado TEXT NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'pagado', 'anulado')),
        metodo_pago TEXT CHECK (metodo_pago IN ('efectivo', 'tarjeta', 'transferencia')),
        total INTEGER NOT NULL DEFAULT 0,
        caja_id TEXT REFERENCES caja(id),
        creado_por TEXT NOT NULL REFERENCES usuario(id),
        cerrado_por TEXT REFERENCES usuario(id),
        notas TEXT NOT NULL DEFAULT '',
        creado TEXT NOT NULL,
        actualizado TEXT NOT NULL,
        UNIQUE (negocio_id, numero)
    );
    CREATE UNIQUE INDEX un_pedido_por_mesa ON pedido(mesa_id)
        WHERE estado = 'abierto' AND mesa_id IS NOT NULL;
    CREATE TABLE pedido_linea (
        id TEXT PRIMARY KEY,
        pedido_id TEXT NOT NULL REFERENCES pedido(id) ON DELETE CASCADE,
        producto_id TEXT NOT NULL REFERENCES producto(id),
        nombre TEXT NOT NULL,
        cantidad INTEGER NOT NULL CHECK (cantidad > 0),
        precio_unitario INTEGER NOT NULL,
        nota TEXT NOT NULL DEFAULT '',
        estado TEXT NOT NULL DEFAULT 'pendiente'
            CHECK (estado IN ('pendiente', 'en_cocina', 'listo', 'entregado')),
        creado TEXT NOT NULL,
        actualizado TEXT NOT NULL
    );
    CREATE INDEX linea_por_estado ON pedido_linea(estado);
    CREATE TABLE cambio_precio_pendiente (
        id TEXT PRIMARY KEY,
        producto_id TEXT NOT NULL REFERENCES producto(id) ON DELETE CASCADE,
        precio_nuevo INTEGER NOT NULL CHECK (precio_nuevo >= 0),
        pedido_por TEXT NOT NULL REFERENCES usuario(id),
        creado TEXT NOT NULL,
        aplicado TEXT
    );
    """,
)


def ahora() -> str:
    """Fecha y hora actual en UTC, formato ISO 8601."""
    return datetime.now(UTC).isoformat(timespec="seconds")


def nuevo_id() -> str:
    """Identificador único global, para que la futura sincronización no choque."""
    return str(uuid.uuid4())


def conectar(ruta: Path) -> sqlite3.Connection:
    """Abre una conexión con claves foráneas activas y filas accesibles por nombre."""
    ruta.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(ruta, check_same_thread=False)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")
    con.execute("PRAGMA busy_timeout = 5000")
    return con


def migrar(ruta: Path) -> int:
    """Aplica las migraciones pendientes y devuelve la versión final del esquema."""
    con = conectar(ruta)
    try:
        con.execute("PRAGMA journal_mode = WAL")
        version: int = con.execute("PRAGMA user_version").fetchone()[0]
        for numero, sql in enumerate(MIGRACIONES[version:], start=version + 1):
            with con:
                con.executescript(sql)
                con.execute(f"PRAGMA user_version = {numero}")
            version = numero
        return version
    finally:
        con.close()


@contextmanager
def sesion_db(ruta: Path) -> Iterator[sqlite3.Connection]:
    """Conexión de corta vida que siempre se cierra, haya error o no."""
    con = conectar(ruta)
    try:
        yield con
    finally:
        con.close()


@contextmanager
def transaccion(con: sqlite3.Connection) -> Iterator[sqlite3.Connection]:
    """Transacción que toma el candado de escritura desde el inicio (BEGIN IMMEDIATE).

    Así, lo que se lee para decidir (stock, mesa libre, siguiente número) no puede
    cambiar por otro equipo antes de escribir. Si algo falla, no queda nada a medias.
    """
    con.execute("BEGIN IMMEDIATE")
    try:
        yield con
    except BaseException:
        con.rollback()
        raise
    con.commit()
