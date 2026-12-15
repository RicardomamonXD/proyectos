"""Configuración del local (solo admin): menú, mesas y domiciliarios."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Form, Request
from fastapi.responses import HTMLResponse, Response

from app import db
from app.negocio import menu, pedidos
from app.negocio.errores import ErrorNegocio
from app.web import Admin, Con, a_entero, ir_a, plantillas

rutas = APIRouter()


def _precio(texto: str) -> int:
    valor = a_entero(texto)
    if valor is None:
        raise ErrorNegocio("Escribe un precio válido, sin centavos (ej. 12500).")
    return valor


def _stock(texto: str) -> int:
    valor = a_entero(texto or "0")
    if valor is None:
        raise ErrorNegocio("El stock debe ser un número entero, 0 o más.")
    return valor


@rutas.get("/menu", response_class=HTMLResponse)
def ver_menu(request: Request, con: Con, admin: Admin) -> Response:
    grupos = menu.productos_por_categoria(con, admin["negocio_id"], solo_activos=False)
    return plantillas.TemplateResponse(request, "menu.html", {"usuario": admin, "grupos": grupos})


@rutas.post("/menu/categorias")
def crear_categoria(con: Con, admin: Admin, nombre: Annotated[str, Form()] = "") -> Response:
    menu.crear_categoria(con, admin["negocio_id"], nombre)
    return ir_a("/menu")


@rutas.post("/menu/productos")
def crear_producto(
    con: Con,
    admin: Admin,
    categoria_id: Annotated[str, Form()] = "",
    nombre: Annotated[str, Form()] = "",
    precio: Annotated[str, Form()] = "",
    controla_stock: Annotated[str, Form()] = "",
    stock: Annotated[str, Form()] = "0",
) -> Response:
    menu.crear_producto(
        con,
        admin["negocio_id"],
        categoria_id,
        nombre,
        _precio(precio),
        bool(controla_stock),
        _stock(stock),
    )
    return ir_a("/menu")


@rutas.get("/menu/productos/{producto_id}", response_class=HTMLResponse)
def editar_producto_form(request: Request, producto_id: str, con: Con, admin: Admin) -> Response:
    producto = con.execute(
        "SELECT p.*, (SELECT precio_nuevo FROM cambio_precio_pendiente c WHERE c.producto_id = p.id "
        "AND c.aplicado IS NULL) AS precio_pendiente FROM producto p WHERE p.id = ? AND p.negocio_id = ?",
        (producto_id, admin["negocio_id"]),
    ).fetchone()
    if producto is None:
        raise ErrorNegocio("Ese producto no existe.")
    categorias = con.execute(
        "SELECT * FROM categoria WHERE negocio_id = ? ORDER BY orden", (admin["negocio_id"],)
    ).fetchall()
    return plantillas.TemplateResponse(
        request,
        "producto.html",
        {"usuario": admin, "producto": producto, "categorias": categorias},
    )


@rutas.post("/menu/productos/{producto_id}")
def editar_producto(
    producto_id: str,
    con: Con,
    admin: Admin,
    categoria_id: Annotated[str, Form()] = "",
    nombre: Annotated[str, Form()] = "",
    precio: Annotated[str, Form()] = "",
    controla_stock: Annotated[str, Form()] = "",
    stock: Annotated[str, Form()] = "0",
    activo: Annotated[str, Form()] = "",
) -> Response:
    pendiente = menu.actualizar_producto(
        con,
        admin["negocio_id"],
        producto_id,
        admin["id"],
        categoria_id=categoria_id,
        nombre=nombre,
        precio=_precio(precio),
        controla_stock=bool(controla_stock),
        stock=_stock(stock),
        activo=bool(activo),
    )
    if pendiente:
        return ir_a("/menu?ok=Guardado.+El+precio+nuevo+se+aplica+al+abrir+la+siguiente+caja")
    return ir_a("/menu?ok=Producto+guardado")


@rutas.get("/mesas/gestionar", response_class=HTMLResponse)
def gestionar_mesas(request: Request, con: Con, admin: Admin) -> Response:
    mesas = con.execute(
        "SELECT * FROM mesa WHERE negocio_id = ? ORDER BY activo DESC, zona, "
        "CAST(numero AS INTEGER), numero",
        (admin["negocio_id"],),
    ).fetchall()
    domiciliarios = con.execute(
        "SELECT * FROM domiciliario WHERE negocio_id = ? ORDER BY activo DESC, nombre",
        (admin["negocio_id"],),
    ).fetchall()
    return plantillas.TemplateResponse(
        request,
        "local.html",
        {"usuario": admin, "mesas": mesas, "domiciliarios": domiciliarios},
    )


@rutas.post("/mesas/gestionar")
def crear_mesa(
    con: Con,
    admin: Admin,
    numero: Annotated[str, Form()] = "",
    zona: Annotated[str, Form()] = "",
) -> Response:
    menu.crear_mesa(con, admin["negocio_id"], numero, zona)
    return ir_a("/mesas/gestionar")


@rutas.post("/mesas/{mesa_id}/estado")
def alternar_mesa(mesa_id: str, con: Con, admin: Admin) -> Response:
    menu.alternar_mesa(con, admin["negocio_id"], mesa_id)
    return ir_a("/mesas/gestionar")


@rutas.post("/domiciliarios")
def crear_domiciliario(
    con: Con,
    admin: Admin,
    nombre: Annotated[str, Form()] = "",
    telefono: Annotated[str, Form()] = "",
) -> Response:
    pedidos.crear_domiciliario(con, admin["negocio_id"], nombre, telefono)
    return ir_a("/mesas/gestionar")


@rutas.post("/domiciliarios/{domiciliario_id}/estado")
def alternar_domiciliario(domiciliario_id: str, con: Con, admin: Admin) -> Response:
    with con:
        con.execute(
            "UPDATE domiciliario SET activo = 1 - activo, actualizado = ? "
            "WHERE id = ? AND negocio_id = ?",
            (db.ahora(), domiciliario_id, admin["negocio_id"]),
        )
    return ir_a("/mesas/gestionar")
