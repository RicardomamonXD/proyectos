"""Copias de seguridad de la base de datos con la API de respaldo de SQLite (segura en caliente)."""

from __future__ import annotations

import sqlite3
from datetime import datetime
from pathlib import Path

CONSERVAR = 30


def respaldar(ruta_db: Path, carpeta: Path | None = None) -> Path:
    """Copia la base a `respaldos/` con fecha y hora y borra las más viejas (deja 30)."""
    carpeta = carpeta or ruta_db.parent / "respaldos"
    carpeta.mkdir(parents=True, exist_ok=True)
    destino = carpeta / f"restaurante-{datetime.now():%Y%m%d-%H%M%S}.db"
    origen = sqlite3.connect(ruta_db)
    copia = sqlite3.connect(destino)
    try:
        origen.backup(copia)
    finally:
        copia.close()
        origen.close()
    for viejo in sorted(carpeta.glob("restaurante-*.db"))[:-CONSERVAR]:
        viejo.unlink()
    return destino


def listar(ruta_db: Path) -> list[Path]:
    carpeta = ruta_db.parent / "respaldos"
    return sorted(carpeta.glob("restaurante-*.db"), reverse=True) if carpeta.exists() else []
