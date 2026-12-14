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
