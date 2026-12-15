"""Caja: abrir el turno, cobrar, anular, cerrar e informe del turno (pantalla, impresión y CSV)."""

from __future__ import annotations

import csv
import io
from typing import Annotated
from urllib.parse import quote

from fastapi import APIRouter, Depends, Form, Request
from fastapi.responses import HTMLResponse, Response

from app.negocio import caja as caja_negocio
from app.negocio import pedidos, respaldo
from app.negocio.errores import ErrorNegocio
from app.web import (
    METODOS_PAGO,
    Cajero,
    Con,
    Eventos,
    a_entero,
    config_de,
    eventos_de,
    hora_local,
    ir_a,
    pesos,
    plantillas,
)

rutas = APIRouter()
Ev = Annotated[Eventos, Depends(eventos_de)]


@rutas.get("/caja", response_class=HTMLResponse)
def caja(request: Request, con: Con, usuario: Cajero) -> Response:
    abierta = caja_negocio.caja_abierta(con, usuario["negocio_id"])
    contexto = {
        "usuario": usuario,
        "caja": abierta,
        "pedidos": pedidos.abiertos(con, usuario["negocio_id"]),
        "resumen": caja_negocio.resumen(con, usuario["negocio_id"], abierta["id"])
        if abierta
        else None,
        "pendientes": con.execute(
            "SELECT COUNT(*) FROM cambio_precio_pendiente c JOIN producto p ON p.id = c.producto_id "
            "WHERE p.negocio_id = ? AND c.aplicado IS NULL",
            (usuario["negocio_id"],),
        ).fetchone()[0],
        "historial": con.execute(
            "SELECT * FROM caja WHERE negocio_id = ? AND cerrada IS NOT NULL "
            "ORDER BY abierta DESC LIMIT 20",
            (usuario["negocio_id"],),
        ).fetchall(),
        "vivo": abierta is not None,
    }
    return plantillas.TemplateResponse(request, "caja.html", contexto)


@rutas.post("/caja/abrir")
def abrir(con: Con, usuario: Cajero, base: Annotated[str, Form()] = "0") -> Response:
    valor = a_entero(base or "0")
    if valor is None:
        raise ErrorNegocio("La base debe ser un valor en pesos, 0 o más.")
    caja_negocio.abrir_caja(con, usuario["negocio_id"], usuario["id"], valor)
    return ir_a("/caja")


@rutas.post("/pedidos/{pedido_id}/cobrar")
def cobrar(
    pedido_id: str,
    con: Con,
    usuario: Cajero,
    ev: Ev,
    metodo: Annotated[str, Form()] = "",
) -> Response:
    total = caja_negocio.cobrar(con, usuario["negocio_id"], pedido_id, metodo, usuario["id"])
    ev.notificar()
    return ir_a("/caja?ok=" + quote(f"Pedido cobrado: {pesos(total)}"))


@rutas.post("/pedidos/{pedido_id}/anular")
def anular(pedido_id: str, con: Con, usuario: Cajero, ev: Ev) -> Response:
    pedidos.anular(con, usuario["negocio_id"], pedido_id, usuario["id"])
    ev.notificar()
    return ir_a("/caja?ok=Pedido+anulado")


@rutas.post("/caja/cerrar")
def cerrar(
    request: Request,
    con: Con,
    usuario: Cajero,
    efectivo: Annotated[str, Form()] = "",
) -> Response:
    contado = a_entero(efectivo)
    if contado is None:
        raise ErrorNegocio("Escribe el efectivo que contaste en la caja.")
    caja_id = caja_negocio.cerrar_caja(con, usuario["negocio_id"], usuario["id"], contado)
    respaldo.respaldar(config_de(request).ruta_db)
    return ir_a(f"/caja/{caja_id}/informe")


@rutas.get("/caja/{caja_id}/informe", response_class=HTMLResponse)
def informe(request: Request, caja_id: str, con: Con, usuario: Cajero) -> Response:
    r = caja_negocio.resumen(con, usuario["negocio_id"], caja_id)
    return plantillas.TemplateResponse(request, "informe.html", {"usuario": usuario, "r": r})


@rutas.get("/caja/{caja_id}/informe.csv")
def informe_csv(caja_id: str, con: Con, usuario: Cajero) -> Response:
    r = caja_negocio.resumen(con, usuario["negocio_id"], caja_id)
    salida = io.StringIO()
    w = csv.writer(salida, delimiter=";")
    w.writerow(["Concepto", "Valor"])
    w.writerow(["Apertura", hora_local(r.caja["abierta"], "%Y-%m-%d %H:%M")])
    w.writerow(["Cierre", hora_local(r.caja["cerrada"], "%Y-%m-%d %H:%M")])
    w.writerow(["Base", r.caja["base"]])
    for metodo, nombre in METODOS_PAGO.items():
        w.writerow([nombre, r.por_metodo.get(metodo, 0)])
    w.writerow(["Total ventas", r.total])
    w.writerow(["Pedidos cobrados", r.pedidos])
    w.writerow(["Pedidos anulados", r.anulados])
    w.writerow(["Efectivo esperado", r.efectivo_esperado])
    w.writerow(
        [
            "Efectivo contado",
            r.caja["efectivo_contado"] if r.caja["efectivo_contado"] is not None else "",
        ]
    )
    w.writerow(["Diferencia", r.diferencia if r.diferencia is not None else ""])
    w.writerow([])
    w.writerow(["Producto", "Cantidad", "Valor"])
    for p in r.productos:
        w.writerow([p["nombre"], p["cantidad"], p["valor"]])
    nombre = f"caja-{hora_local(r.caja['abierta'], '%Y-%m-%d')}.csv"
    # BOM para que Excel abra bien las tildes.
    return Response(
        "﻿" + salida.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{nombre}"'},
    )
