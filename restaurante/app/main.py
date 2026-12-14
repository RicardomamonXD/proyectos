"""Servidor del restaurante: configuración inicial, entrada, salida y gestión de usuarios."""

from __future__ import annotations

import sqlite3
from collections.abc import Callable, Iterator
from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI, Form, Request
from fastapi.responses import HTMLResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

from app import db, seguridad
from app.config import Config, cargar_config

CARPETA = Path(__file__).resolve().parent
COOKIE = "sesion"
plantillas = Jinja2Templates(directory=CARPETA / "templates")
plantillas.env.globals["NOMBRE_ROL"] = seguridad.NOMBRE_ROL


class SinSesion(Exception):
    """No hay una sesión válida: se envía a la pantalla de entrada."""


class SinPermiso(Exception):
    """El usuario no tiene el rol que pide la pantalla."""


def obtener_db(request: Request) -> Iterator[sqlite3.Connection]:
    """Una conexión por petición, cerrada siempre al terminar."""
    config: Config = request.app.state.config
    with db.sesion_db(config.ruta_db) as con:
        yield con


Con = Annotated[sqlite3.Connection, Depends(obtener_db)]


def usuario_actual(request: Request, con: Con) -> sqlite3.Row:
    """Devuelve el usuario de la sesión o lanza SinSesion."""
    token = request.cookies.get(COOKIE)
    config: Config = request.app.state.config
    usuario_id = seguridad.leer_token(token, config.secreto) if token else None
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
    """Dependencia que deja pasar solo a los roles indicados."""

    def verificar(usuario: Usuario) -> sqlite3.Row:
        if usuario["rol"] not in roles:
            raise SinPermiso
        return usuario

    return verificar


Admin = Annotated[sqlite3.Row, Depends(requiere_rol("admin"))]


def hay_usuarios(con: sqlite3.Connection) -> bool:
    return con.execute("SELECT 1 FROM usuario LIMIT 1").fetchone() is not None


def ir_a(url: str) -> RedirectResponse:
    return RedirectResponse(url, status_code=303)


def validar_cuenta(nombre: str, usuario: str, clave: str, confirmacion: str) -> str | None:
    """Devuelve el mensaje de error de los datos de una cuenta, o None si están bien."""
    if not nombre.strip() or not usuario.strip():
        return "El nombre y el usuario son obligatorios."
    if " " in usuario.strip():
        return "El usuario no puede tener espacios."
    if len(clave) < seguridad.LARGO_MINIMO_CLAVE:
        return f"La clave debe tener al menos {seguridad.LARGO_MINIMO_CLAVE} caracteres."
    if clave != confirmacion:
        return "Las claves no coinciden."
    return None


def crear_app(config: Config | None = None) -> FastAPI:
    """Crea la aplicación con su configuración y deja la base de datos al día."""
    config = config or cargar_config()
    db.migrar(config.ruta_db)
    app = FastAPI(title="Restaurante", docs_url=None, redoc_url=None)
    app.state.config = config
    app.mount("/static", StaticFiles(directory=CARPETA / "static"), name="static")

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

    @app.get("/", response_class=HTMLResponse)
    def inicio(request: Request, con: Con) -> Response:
        if not hay_usuarios(con):
            return ir_a("/configurar")
        usuario = usuario_actual(request, con)
        return plantillas.TemplateResponse(request, "inicio.html", {"usuario": usuario})

    @app.get("/configurar", response_class=HTMLResponse)
    def configurar_form(request: Request, con: Con) -> Response:
        if hay_usuarios(con):
            return ir_a("/entrar")
        return plantillas.TemplateResponse(request, "configurar.html", {"datos": {}})

    @app.post("/configurar", response_class=HTMLResponse)
    def configurar(
        request: Request,
        con: Con,
        negocio: Annotated[str, Form()] = "",
        nombre: Annotated[str, Form()] = "",
        usuario: Annotated[str, Form()] = "",
        clave: Annotated[str, Form()] = "",
        confirmacion: Annotated[str, Form()] = "",
    ) -> Response:
        if hay_usuarios(con):
            return ir_a("/entrar")
        error = validar_cuenta(nombre, usuario, clave, confirmacion)
        if not negocio.strip():
            error = "Escribe el nombre del restaurante."
        if error:
            datos = {"negocio": negocio, "nombre": nombre, "usuario": usuario}
            return plantillas.TemplateResponse(
                request, "configurar.html", {"error": error, "datos": datos}, status_code=400
            )
        momento, negocio_id = db.ahora(), db.nuevo_id()
        with con:
            con.execute(
                "INSERT INTO negocio (id, nombre, creado, actualizado) VALUES (?, ?, ?, ?)",
                (negocio_id, negocio.strip(), momento, momento),
            )
            con.execute(
                "INSERT INTO usuario (id, negocio_id, nombre, usuario, clave_hash, rol, creado, "
                "actualizado) VALUES (?, ?, ?, ?, ?, 'admin', ?, ?)",
                (
                    db.nuevo_id(),
                    negocio_id,
                    nombre.strip(),
                    usuario.strip(),
                    seguridad.cifrar_clave(clave),
                    momento,
                    momento,
                ),
            )
        return ir_a("/entrar")

    @app.get("/entrar", response_class=HTMLResponse)
    def entrar_form(request: Request, con: Con) -> Response:
        if not hay_usuarios(con):
            return ir_a("/configurar")
        return plantillas.TemplateResponse(request, "entrar.html", {})

    @app.post("/entrar", response_class=HTMLResponse)
    def entrar(
        request: Request,
        con: Con,
        usuario: Annotated[str, Form()] = "",
        clave: Annotated[str, Form()] = "",
    ) -> Response:
        fila = con.execute(
            "SELECT id, clave_hash FROM usuario WHERE usuario = ? AND activo = 1",
            (usuario.strip(),),
        ).fetchone()
        if fila is None or not seguridad.verificar_clave(clave, fila["clave_hash"]):
            return plantillas.TemplateResponse(
                request,
                "entrar.html",
                {"error": "Usuario o clave incorrectos.", "usuario": usuario},
                status_code=401,
            )
        respuesta = ir_a("/")
        respuesta.set_cookie(
            COOKIE,
            seguridad.crear_token(fila["id"], config.secreto, config.horas_sesion),
            max_age=config.horas_sesion * 3600,
            httponly=True,
            samesite="strict",
            secure=config.cookie_segura,
        )
        return respuesta

    @app.post("/salir")
    def salir() -> Response:
        respuesta = ir_a("/entrar")
        respuesta.delete_cookie(COOKIE)
        return respuesta

    def pagina_usuarios(
        request: Request,
        con: sqlite3.Connection,
        admin: sqlite3.Row,
        error: str | None = None,
        datos: dict[str, str] | None = None,
        codigo: int = 200,
    ) -> Response:
        usuarios = con.execute(
            "SELECT id, nombre, usuario, rol, activo FROM usuario WHERE negocio_id = ? "
            "ORDER BY activo DESC, nombre",
            (admin["negocio_id"],),
        ).fetchall()
        contexto = {
            "usuario": admin,
            "usuarios": usuarios,
            "roles": seguridad.ROLES,
            "error": error,
            "datos": datos or {},
        }
        return plantillas.TemplateResponse(request, "usuarios.html", contexto, status_code=codigo)

    @app.get("/usuarios", response_class=HTMLResponse)
    def usuarios(request: Request, con: Con, admin: Admin) -> Response:
        return pagina_usuarios(request, con, admin)

    @app.post("/usuarios", response_class=HTMLResponse)
    def crear_usuario(
        request: Request,
        con: Con,
        admin: Admin,
        nombre: Annotated[str, Form()] = "",
        usuario: Annotated[str, Form()] = "",
        rol: Annotated[str, Form()] = "",
        clave: Annotated[str, Form()] = "",
        confirmacion: Annotated[str, Form()] = "",
    ) -> Response:
        error = validar_cuenta(nombre, usuario, clave, confirmacion)
        if rol not in seguridad.ROLES:
            error = "Elige un rol válido."
        existe = con.execute(
            "SELECT 1 FROM usuario WHERE usuario = ?", (usuario.strip(),)
        ).fetchone()
        if not error and existe:
            error = "Ese usuario ya existe."
        if error:
            datos = {"nombre": nombre, "usuario": usuario, "rol": rol}
            return pagina_usuarios(request, con, admin, error, datos, 400)
        momento = db.ahora()
        with con:
            con.execute(
                "INSERT INTO usuario (id, negocio_id, nombre, usuario, clave_hash, rol, creado, "
                "actualizado) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    db.nuevo_id(),
                    admin["negocio_id"],
                    nombre.strip(),
                    usuario.strip(),
                    seguridad.cifrar_clave(clave),
                    rol,
                    momento,
                    momento,
                ),
            )
        return ir_a("/usuarios")

    @app.post("/usuarios/{usuario_id}/estado")
    def cambiar_estado(usuario_id: str, con: Con, admin: Admin) -> Response:
        if usuario_id != admin["id"]:
            with con:
                con.execute(
                    "UPDATE usuario SET activo = 1 - activo, actualizado = ? "
                    "WHERE id = ? AND negocio_id = ?",
                    (db.ahora(), usuario_id, admin["negocio_id"]),
                )
        return ir_a("/usuarios")

    return app
