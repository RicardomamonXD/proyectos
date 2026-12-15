"""Direcciones del PC en la red local, para que los celulares sepan a dónde conectarse."""

from __future__ import annotations

import os
import socket

PUERTO = int(os.environ.get("RESTAURANTE_PUERTO", "8000"))


def ips_locales() -> list[str]:
    """IPs IPv4 de este equipo en la red local, la más probable primero."""
    encontradas: list[str] = []
    try:
        # No envía nada: solo pregunta al sistema qué interfaz usaría para salir.
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("10.255.255.255", 1))
            encontradas.append(s.getsockname()[0])
    except OSError:
        pass
    try:
        for ip in socket.gethostbyname_ex(socket.gethostname())[2]:
            if ip not in encontradas:
                encontradas.append(ip)
    except OSError:
        pass
    return [ip for ip in encontradas if not ip.startswith(("127.", "169.254."))]


def direccion(ip: str, puerto: int = PUERTO) -> str:
    return f"http://{ip}:{puerto}"
