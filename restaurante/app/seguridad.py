"""Contraseñas con scrypt y cookies de sesión firmadas con HMAC, solo con la librería estándar."""

from __future__ import annotations

import hashlib
import hmac
import secrets
import time

_N, _R, _P = 2**14, 8, 1
ROLES: tuple[str, ...] = ("admin", "cajero", "mesero", "cocina")
NOMBRE_ROL: dict[str, str] = {
    "admin": "Administrador",
    "cajero": "Cajero",
    "mesero": "Mesero",
    "cocina": "Cocina",
}
LARGO_MINIMO_CLAVE = 6


def cifrar_clave(clave: str) -> str:
    """Devuelve el hash scrypt de la clave con su sal, listo para guardar."""
    sal = secrets.token_bytes(16)
    digest = hashlib.scrypt(clave.encode(), salt=sal, n=_N, r=_R, p=_P)
    return f"scrypt${_N}${_R}${_P}${sal.hex()}${digest.hex()}"


def verificar_clave(clave: str, guardado: str) -> bool:
    """Compara la clave con el hash guardado en tiempo constante."""
    try:
        algoritmo, n, r, p, sal, digest = guardado.split("$")
    except ValueError:
        return False
    if algoritmo != "scrypt":
        return False
    calculado = hashlib.scrypt(
        clave.encode(), salt=bytes.fromhex(sal), n=int(n), r=int(r), p=int(p)
    )
    return hmac.compare_digest(calculado.hex(), digest)


def _firmar(datos: str, secreto: bytes) -> str:
    return hmac.new(secreto, datos.encode(), hashlib.sha256).hexdigest()


def crear_token(usuario_id: str, secreto: bytes, horas: int) -> str:
    """Token de sesión: id del usuario, vencimiento y firma."""
    vence = int(time.time()) + horas * 3600
    datos = f"{usuario_id}.{vence}"
    return f"{datos}.{_firmar(datos, secreto)}"


def leer_token(token: str, secreto: bytes) -> str | None:
    """Devuelve el id del usuario si el token es auténtico y no ha vencido."""
    try:
        usuario_id, vence, firma = token.rsplit(".", 2)
    except ValueError:
        return None
    if not hmac.compare_digest(firma, _firmar(f"{usuario_id}.{vence}", secreto)):
        return None
    if not vence.isdigit() or int(vence) < time.time():
        return None
    return usuario_id
