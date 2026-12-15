"""Pantallas del mesero y del cajero: mesas, pedidos, platos y domicilios."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Form, Request
from fastapi.responses import HTMLResponse, Response

from app.negocio import caja as caja_negocio
from app.negocio import menu, pedidos
from app.negocio.errores import ErrorNegocio
from app.web import Con, Eventos, Mesero, Usuario, a_entero, eventos_de, ir_a, plantillas

rutas = APIRouter()
Ev = Annotated[Eventos, Depends(eventos_de)]


@rutas.get("/mesas", response_class=HTMLResponse)
def mesas(request: Request, con: Con, usuario: Mesero) -> Response:
    lista = menu.mesas_con_estado(con, usuario["negocio_id"])
    otros = [p for p in pedidos.abiertos(con, usuario["negocio_id"]) if p["tipo"] != "mesa"]
    return plantillas.TemplateResponse(
        request, "mesas.html", {"usuario": usuario, "mesas": lista, "otros": otros, "vivo": True}
    )


@rutas.post("/mesas/{mesa_id}/abrir")
def abrir_mesa(mesa_id: str, con: Con, usuario: Mesero, ev: Ev) -> Response:
    pedido_id = pedidos.abrir_en_mesa(con, usuario["negocio_id"], mesa_id, usuario["id"])
    ev.notificar()
    return ir_a(f"/pedidos/{pedido_id}")


@rutas.get("/pedidos", response_class=HTMLResponse)
def lista(request: Request, con: Con, usuario: Mesero) -> Response:
    abiertos = pedidos.abiertos(con, usuario["negocio_id"])
    domiciliarios = con.execute(
        "SELECT * FROM domiciliario WHERE negocio_id = ? AND activo = 1 ORDER BY nombre",
        (usuario["negocio_id"],),
    ).fetchall()
    return plantillas.TemplateResponse(
        request,
        "pedidos.html",
        {"usuario": usuario, "pedidos": abiertos, "domiciliarios": domiciliarios, "vivo": True},
    )


@rutas.post("/pedidos")
def crear(
    con: Con,
    usuario: Mesero,
    ev: Ev,
    tipo: Annotated[str, Form()] = "llevar",
    nombre: Annotated[str, Form()] = "",
    telefono: Annotated[str, Form()] = "",
    direccion: Annotated[str, Form()] = "",
    notas: Annotated[str, Form()] = "",
) -> Response:
    pedido_id = pedidos.crear_sin_mesa(
        con, usuario["negocio_id"], tipo, usuario["id"], nombre, telefono, direccion, notas
    )
    ev.notificar()
    return ir_a(f"/pedidos/{pedido_id}")


@rutas.get("/pedidos/{pedido_id}", response_class=HTMLResponse)
def ver(request: Request, pedido_id: str, con: Con, usuario: Usuario) -> Response:
    pedido = pedidos.obtener(con, usuario["negocio_id"], pedido_id)
    contexto = {
        "usuario": usuario,
        "pedido": pedido,
        "lineas": pedidos.lineas(con, pedido_id),
        "total": pedidos.total(con, pedido_id),
        "grupos": menu.productos_por_categoria(con, usuario["negocio_id"]),
        "caja": caja_negocio.caja_abierta(con, usuario["negocio_id"]),
        "domiciliarios": con.execute(
            "SELECT * FROM domiciliario WHERE negocio_id = ? AND activo = 1 ORDER BY nombre",
            (usuario["negocio_id"],),
        ).fetchall(),
        "vivo": pedido["estado"] == "abierto",
    }
    return plantillas.TemplateResponse(request, "pedido.html", contexto)


@rutas.post("/pedidos/{pedido_id}/agregar")
def agregar(
    pedido_id: str,
    con: Con,
    usuario: Mesero,
    producto_id: Annotated[str, Form()] = "",
    cantidad: Annotated[str, Form()] = "1",
    nota: Annotated[str, Form()] = "",
) -> Response:
    n = a_entero(cantidad, 1)
    if n is None:
        raise ErrorNegocio("La cantidad debe ser 1 o más.")
    pedidos.agregar(con, usuario["negocio_id"], pedido_id, producto_id, n, nota)
    return ir_a(f"/pedidos/{pedido_id}#agregar")


@rutas.post("/lineas/{linea_id}")
def cambiar_linea(
    linea_id: str,
    con: Con,
    usuario: Mesero,
    cantidad: Annotated[str, Form()] = "1",
    nota: Annotated[str, Form()] = "",
) -> Response:
    n = a_entero(cantidad)
    if n is None:
        raise ErrorNegocio("Cantidad no válida.")
    pedido_id = pedidos.cambiar_linea(con, usuario["negocio_id"], linea_id, n, nota)
    return ir_a(f"/pedidos/{pedido_id}#platos")


@rutas.post("/lineas/{linea_id}/quitar")
def quitar_linea(linea_id: str, con: Con, usuario: Mesero, ev: Ev) -> Response:
    pedido_id = pedidos.quitar_linea(con, usuario["negocio_id"], linea_id, usuario["rol"])
    ev.notificar()
    return ir_a(f"/pedidos/{pedido_id}#platos")


@rutas.post("/lineas/{linea_id}/entregar")
def entregar_linea(linea_id: str, con: Con, usuario: Mesero, ev: Ev) -> Response:
    pedido_id = pedidos.marcar_entregado(con, usuario["negocio_id"], linea_id)
    ev.notificar()
    return ir_a(f"/pedidos/{pedido_id}#platos")


@rutas.post("/pedidos/{pedido_id}/entregar")
def entregar_listos(pedido_id: str, con: Con, usuario: Mesero, ev: Ev) -> Response:
    pedidos.entregar_listos(con, usuario["negocio_id"], pedido_id)
    ev.notificar()
    return ir_a(f"/pedidos/{pedido_id}")


@rutas.post("/pedidos/{pedido_id}/enviar")
def enviar(pedido_id: str, con: Con, usuario: Mesero, ev: Ev) -> Response:
    n = pedidos.enviar_a_cocina(con, usuario["negocio_id"], pedido_id)
    ev.notificar()
    return ir_a(f"/pedidos/{pedido_id}?ok={n}+plato(s)+enviados+a+cocina")


@rutas.post("/pedidos/{pedido_id}/domiciliario")
def domiciliario(
    pedido_id: str,
    con: Con,
    usuario: Mesero,
    ev: Ev,
    domiciliario_id: Annotated[str, Form()] = "",
) -> Response:
    pedidos.asignar_domiciliario(con, usuario["negocio_id"], pedido_id, domiciliario_id or None)
    ev.notificar()
    return ir_a(f"/pedidos/{pedido_id}")


@rutas.post("/pedidos/{pedido_id}/entrega")
def entrega(
    pedido_id: str,
    con: Con,
    usuario: Mesero,
    ev: Ev,
    estado: Annotated[str, Form()] = "",
) -> Response:
    pedidos.cambiar_entrega(con, usuario["negocio_id"], pedido_id, estado)
    ev.notificar()
    return ir_a(f"/pedidos/{pedido_id}")
