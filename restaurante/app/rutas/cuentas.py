"""Configuración inicial, entrada, salida, inicio por rol y gestión de usuarios."""

from __future__ import annotations

import sqlite3
from typing import Annotated

from fastapi import APIRouter, Form, Request
from fastapi.responses import HTMLResponse, Response

from app import db, seguridad
from app.negocio import caja as caja_negocio
from app.negocio import respaldo
from app.web import COOKIE, Admin, Con, config_de, ir_a, plantillas, usuario_actual

rutas = APIRouter()


def hay_usuarios(con: sqlite3.Connection) -> bool:
    return con.execute("SELECT 1 FROM usuario LIMIT 1").fetchone() is not None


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


@rutas.get("/", response_class=HTMLResponse)
def inicio(request: Request, con: Con) -> Response:
    if not hay_usuarios(con):
        return ir_a("/configurar")
    usuario = usuario_actual(request, con)
    destino = {"mesero": "/mesas", "cocina": "/cocina", "cajero": "/caja"}.get(usuario["rol"])
    if destino:
        return ir_a(destino)
    caja = caja_negocio.caja_abierta(con, usuario["negocio_id"])
    return plantillas.TemplateResponse(request, "inicio.html", {"usuario": usuario, "caja": caja})


@rutas.get("/configurar", response_class=HTMLResponse)
def configurar_form(request: Request, con: Con) -> Response:
    if hay_usuarios(con):
        return ir_a("/entrar")
    return plantillas.TemplateResponse(request, "configurar.html", {"datos": {}})


@rutas.post("/configurar", response_class=HTMLResponse)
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


@rutas.get("/entrar", response_class=HTMLResponse)
def entrar_form(request: Request, con: Con) -> Response:
    if not hay_usuarios(con):
        return ir_a("/configurar")
    return plantillas.TemplateResponse(request, "entrar.html", {})


@rutas.post("/entrar", response_class=HTMLResponse)
def entrar(
    request: Request,
    con: Con,
    usuario: Annotated[str, Form()] = "",
    clave: Annotated[str, Form()] = "",
) -> Response:
    config = config_de(request)
    fila = con.execute(
        "SELECT id, clave_hash FROM usuario WHERE usuario = ? AND activo = 1", (usuario.strip(),)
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


@rutas.post("/salir")
def salir() -> Response:
    respuesta = ir_a("/entrar")
    respuesta.delete_cookie(COOKIE)
    return respuesta


def _pagina_usuarios(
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


@rutas.get("/usuarios", response_class=HTMLResponse)
def usuarios(request: Request, con: Con, admin: Admin) -> Response:
    return _pagina_usuarios(request, con, admin)


@rutas.post("/usuarios", response_class=HTMLResponse)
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
    existe = con.execute("SELECT 1 FROM usuario WHERE usuario = ?", (usuario.strip(),)).fetchone()
    if not error and existe:
        error = "Ese usuario ya existe."
    if error:
        datos = {"nombre": nombre, "usuario": usuario, "rol": rol}
        return _pagina_usuarios(request, con, admin, error, datos, 400)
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


@rutas.post("/usuarios/{usuario_id}/estado")
def cambiar_estado(usuario_id: str, con: Con, admin: Admin) -> Response:
    if usuario_id != admin["id"]:
        with con:
            con.execute(
                "UPDATE usuario SET activo = 1 - activo, actualizado = ? "
                "WHERE id = ? AND negocio_id = ?",
                (db.ahora(), usuario_id, admin["negocio_id"]),
            )
    return ir_a("/usuarios")


@rutas.get("/respaldos", response_class=HTMLResponse)
def respaldos(request: Request, admin: Admin) -> Response:
    archivos = respaldo.listar(config_de(request).ruta_db)
    return plantillas.TemplateResponse(
        request, "respaldos.html", {"usuario": admin, "archivos": archivos}
    )


@rutas.post("/respaldos")
def respaldar(request: Request, admin: Admin) -> Response:
    respaldo.respaldar(config_de(request).ruta_db)
    return ir_a("/respaldos?ok=Respaldo+creado")
