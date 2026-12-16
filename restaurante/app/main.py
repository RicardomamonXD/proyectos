"""Arma la aplicación: configuración, base de datos, rutas y manejo de errores."""

from __future__ import annotations

import logging
from urllib.parse import quote, urlsplit

from fastapi import FastAPI, Request
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException

from app import db
from app.config import Config, cargar_config
from app.negocio import respaldo
from app.negocio.errores import ErrorNegocio
from app.rutas import caja, cocina, conectar, cuentas, menu, pedidos
from app.web import CARPETA, Eventos, SinPermiso, SinSesion, ir_a, plantillas


def volver_con_error(request: Request, mensaje: str) -> Response:
    """Regresa a la pantalla anterior (misma app) mostrando el mensaje de error."""
    origen = urlsplit(request.headers.get("referer", ""))
    ruta = "/" + origen.path.lstrip("/")  # nunca "//otro-sitio": solo rutas de esta app
    return ir_a(f"{ruta}?error={quote(mensaje)}")


def crear_app(config: Config | None = None) -> FastAPI:
    """Crea la aplicación con su configuración y deja la base de datos al día."""
    config = config or cargar_config()
    if config.ruta_db.exists():
        # El PC del local se apaga al terminar la jornada: cada arranque deja una copia.
        respaldo.respaldar(config.ruta_db)
    db.migrar(config.ruta_db)
    app = FastAPI(title="Restaurante", docs_url=None, redoc_url=None, openapi_url=None)
    app.state.config = config
    app.state.eventos = Eventos()
    app.mount("/static", StaticFiles(directory=CARPETA / "static"), name="static")
    for modulo in (cuentas, menu, pedidos, cocina, caja, conectar):
        app.include_router(modulo.rutas)

    @app.get("/favicon.ico", include_in_schema=False)
    async def _favicon() -> Response:
        # Los navegadores lo piden solos; sin esto queda un error 404 en cada pantalla.
        return ir_a("/static/icono.svg")

    @app.exception_handler(SinSesion)
    async def _sin_sesion(request: Request, exc: SinSesion) -> Response:
        return ir_a("/entrar")

    @app.exception_handler(SinPermiso)
    async def _sin_permiso(request: Request, exc: SinPermiso) -> Response:
        return plantillas.TemplateResponse(
            request,
            "mensaje.html",
            {"titulo": "Sin permiso", "texto": "Tu rol no puede abrir esta pantalla."},
            status_code=403,
        )

    @app.exception_handler(HTTPException)
    async def _http(request: Request, exc: HTTPException) -> Response:
        if exc.status_code == 404:
            return plantillas.TemplateResponse(
                request,
                "mensaje.html",
                {"titulo": "No encontrado", "texto": "Esa pantalla no existe o ya fue borrada."},
                status_code=404,
            )
        return Response(str(exc.detail), status_code=exc.status_code, headers=exc.headers)

    @app.exception_handler(Exception)
    async def _inesperado(request: Request, exc: Exception) -> Response:
        logging.getLogger("restaurante").exception("Error inesperado en %s", request.url.path)
        return plantillas.TemplateResponse(
            request,
            "mensaje.html",
            {
                "titulo": "Algo salió mal",
                "texto": "No se guardó nada de esta acción. Vuelve atrás e inténtalo de nuevo; "
                "si se repite, avisa al administrador.",
            },
            status_code=500,
        )

    @app.exception_handler(ErrorNegocio)
    async def _error_negocio(request: Request, exc: ErrorNegocio) -> Response:
        return volver_con_error(request, str(exc))

    return app
