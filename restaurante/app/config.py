"""Configuración del servidor, leída de variables de entorno con valores por defecto seguros."""

from __future__ import annotations

import os
import secrets
from dataclasses import dataclass
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent


@dataclass(frozen=True, slots=True)
class Config:
    """Valores de configuración inmutables.

    Attributes:
        ruta_db: Archivo SQLite donde vive todo el negocio.
        secreto: Clave para firmar las cookies de sesión.
        horas_sesion: Cuánto dura una sesión abierta.
        cookie_segura: Si la cookie exige HTTPS (falso en la red local).
    """

    ruta_db: Path
    secreto: bytes
    horas_sesion: int = 12
    cookie_segura: bool = False


def _cargar_secreto(carpeta_datos: Path) -> bytes:
    """Devuelve la clave de firma: de RESTAURANTE_SECRETO o de un archivo que se crea una vez."""
    desde_entorno = os.environ.get("RESTAURANTE_SECRETO")
    if desde_entorno:
        return desde_entorno.encode()
    archivo = carpeta_datos / "secreto.key"
    if not archivo.exists():
        carpeta_datos.mkdir(parents=True, exist_ok=True)
        archivo.write_text(secrets.token_hex(32), encoding="utf-8")
    return archivo.read_text(encoding="utf-8").strip().encode()


def cargar_config() -> Config:
    """Construye la configuración a partir del entorno."""
    carpeta_datos = Path(os.environ.get("RESTAURANTE_DATOS", RAIZ / "data"))
    return Config(
        ruta_db=carpeta_datos / "restaurante.db",
        secreto=_cargar_secreto(carpeta_datos),
        horas_sesion=int(os.environ.get("RESTAURANTE_HORAS_SESION", "12")),
    )
