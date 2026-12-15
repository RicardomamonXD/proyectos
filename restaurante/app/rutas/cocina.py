"""Pantalla de cocina y canal de avisos en vivo (Server-Sent Events) por la red local."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import APIRouter, Depends, Request
from fastapi.responses import HTMLResponse, Response, StreamingResponse

from app.negocio import pedidos
from app.web import Cocina, Con, Eventos, Usuario, eventos_de, ir_a, plantillas

rutas = APIRouter()
Ev = Annotated[Eventos, Depends(eventos_de)]


@rutas.get("/cocina", response_class=HTMLResponse)
def cocina(request: Request, con: Con, usuario: Cocina) -> Response:
    grupos = pedidos.para_cocina(con, usuario["negocio_id"])
    return plantillas.TemplateResponse(
        request, "cocina.html", {"usuario": usuario, "grupos": grupos, "vivo": True}
    )


@rutas.post("/cocina/lineas/{linea_id}/listo")
def linea_lista(linea_id: str, con: Con, usuario: Cocina, ev: Ev) -> Response:
    pedidos.marcar_listo(con, usuario["negocio_id"], linea_id)
    ev.notificar()
    return ir_a("/cocina")


@rutas.post("/cocina/pedidos/{pedido_id}/listo")
def pedido_listo(pedido_id: str, con: Con, usuario: Cocina, ev: Ev) -> Response:
    pedidos.marcar_pedido_listo(con, usuario["negocio_id"], pedido_id)
    ev.notificar()
    return ir_a("/cocina")


async def _flujo(request: Request, ev: Eventos, intervalo: float) -> AsyncIterator[str]:
    visto = ev.version
    yield f"retry: 3000\ndata: {visto}\n\n"
    pulsos = 0
    while not await request.is_disconnected():
        await asyncio.sleep(intervalo)
        if ev.version != visto:
            visto = ev.version
            yield f"data: {visto}\n\n"
        else:
            pulsos += 1
            if pulsos % 15 == 0:
                yield ": sigo aquí\n\n"  # mantiene viva la conexión


@rutas.get("/eventos")
def eventos(request: Request, usuario: Usuario, ev: Ev) -> Response:
    return StreamingResponse(
        _flujo(request, ev, 1.0),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache"},
    )
