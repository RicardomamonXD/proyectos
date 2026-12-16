"""Piezas compartidas por todas las rutas: plantillas, dependencias, permisos y avisos en vivo."""

from __future__ import annotations

import os
import sqlite3
import threading
from collections.abc import Callable, Iterator
from datetime import datetime, timedelta
from pathlib import Path
from typing import Annotated

from fastapi import Depends, Request
from fastapi.responses import RedirectResponse
from fastapi.templating import Jinja2Templates

from app import db, seguridad
from app.config import Config

CARPETA = Path(__file__).resolve().parent
COOKIE = "sesion"


def pesos(valor: int | None) -> str:
    """Formatea pesos sin decimales: 12500 -> '$ 12.500', -1000 -> '-$ 1.000'.

    El espacio es no separable para que el valor nunca se parta en dos renglones.
    """
    valor = valor or 0
    signo = "-" if valor < 0 else ""
    return f"{signo}$\u00a0" + f"{abs(valor):,}".replace(",", ".")


# Colombia no cambia de horario en el año; se puede ajustar con RESTAURANTE_UTC_OFFSET.
DESFASE = timedelta(hours=float(os.environ.get("RESTAURANTE_UTC_OFFSET", "-5")))


def hora_local(iso: str | None, formato: str = "%H:%M") -> str:
    """Convierte una fecha ISO guardada en UTC a la hora del local."""
    if not iso:
        return ""
    return (datetime.fromisoformat(iso) + DESFASE).strftime(formato)


ESTADO_LINEA = {
    "pendiente": "Sin enviar",
    "en_cocina": "En cocina",
    "listo": "Listo",
    "entregado": "Entregado",
}
METODOS_PAGO = {"efectivo": "Efectivo", "tarjeta": "Tarjeta", "transferencia": "Transferencia"}
TIPO_PEDIDO = {"mesa": "Mesa", "llevar": "Para llevar", "domicilio": "Domicilio"}
ENTREGA = {"": "En preparación", "en_camino": "En camino", "entregado": "Entregado"}

plantillas = Jinja2Templates(directory=CARPETA / "templates")
plantillas.env.filters["pesos"] = pesos
plantillas.env.filters["hora"] = lambda iso: hora_local(iso)
plantillas.env.filters["fecha"] = lambda iso: hora_local(iso, "%Y-%m-%d")
plantillas.env.globals.update(
    NOMBRE_ROL=seguridad.NOMBRE_ROL,
    ESTADO_LINEA=ESTADO_LINEA,
    METODOS_PAGO=METODOS_PAGO,
    TIPO_PEDIDO=TIPO_PEDIDO,
    ENTREGA=ENTREGA,
)


class SinSesion(Exception):
    """No hay una sesión válida: se envía a la pantalla de entrada."""


class SinPermiso(Exception):
    """El usuario no tiene el rol que pide la pantalla."""


class Eventos:
    """Contador de cambios compartido: cada cambio en pedidos lo sube y las pantallas en vivo
    (cocina, mesas) se refrescan cuando ven un número nuevo."""

    __slots__ = ("_version", "_candado")

    def __init__(self) -> None:
        self._version = 0
        self._candado = threading.Lock()

    @property
    def version(self) -> int:
        return self._version

    def notificar(self) -> None:
        with self._candado:
            self._version += 1


def config_de(request: Request) -> Config:
    config: Config = request.app.state.config
    return config


def obtener_db(request: Request) -> Iterator[sqlite3.Connection]:
    """Una conexión por petición, cerrada siempre al terminar."""
    with db.sesion_db(config_de(request).ruta_db) as con:
        yield con


Con = Annotated[sqlite3.Connection, Depends(obtener_db)]


def usuario_actual(request: Request, con: Con) -> sqlite3.Row:
    """Devuelve el usuario de la sesión o lanza SinSesion."""
    token = request.cookies.get(COOKIE)
    usuario_id = seguridad.leer_token(token, config_de(request).secreto) if token else None
    if usuario_id is None:
        raise SinSesion
    fila = con.execute(
        "SELECT u.*, n.nombre AS negocio FROM usuario u JOIN negocio n ON n.id = u.negocio_id "
        "WHERE u.id = ? AND u.activo = 1",
        (usuario_id,),
    ).fetchone()
    if fila is None:
        raise SinSesion
    return fila


Usuario = Annotated[sqlite3.Row, Depends(usuario_actual)]


def requiere_rol(*roles: str) -> Callable[[sqlite3.Row], sqlite3.Row]:
    """Dependencia que deja pasar solo a los roles indicados (el admin siempre pasa)."""

    def verificar(usuario: Usuario) -> sqlite3.Row:
        if usuario["rol"] != "admin" and usuario["rol"] not in roles:
            raise SinPermiso
        return usuario

    return verificar


Admin = Annotated[sqlite3.Row, Depends(requiere_rol("admin"))]
Mesero = Annotated[sqlite3.Row, Depends(requiere_rol("mesero", "cajero"))]
Cocina = Annotated[sqlite3.Row, Depends(requiere_rol("cocina"))]
Cajero = Annotated[sqlite3.Row, Depends(requiere_rol("cajero"))]


def eventos_de(request: Request) -> Eventos:
    ev: Eventos = request.app.state.eventos
    return ev


def ir_a(url: str) -> RedirectResponse:
    return RedirectResponse(url, status_code=303)


MAXIMO_ENTERO = 10**12  # un billón: tope para precios y dinero, muy por debajo del límite de SQLite


def a_entero(texto: str, minimo: int = 0, maximo: int = MAXIMO_ENTERO) -> int | None:
    """Convierte texto de un formulario a entero (acepta '12.500'); None si no es válido."""
    limpio = texto.strip().replace(".", "").replace(",", "").replace("$", "").replace(" ", "")
    if not limpio.lstrip("-").isdigit() or len(limpio) > 15:
        return None
    valor = int(limpio)
    return valor if minimo <= valor <= maximo else None
