"""Pantalla con la dirección y un código QR para conectar celulares y tablets."""

from __future__ import annotations

from fastapi import APIRouter, Request
from fastapi.responses import HTMLResponse, Response
from markupsafe import Markup

from app.red import direccion, ips_locales
from app.web import plantillas

rutas = APIRouter()


def _qr_svg(texto: str) -> Markup | None:
    try:
        import segno
    except ImportError:  # el QR es una ayuda; sin la librería se muestra solo la dirección
        return None
    svg: str = segno.make(texto, error="m").svg_inline(scale=6, dark="#1f2328", light="#ffffff")
    return Markup(svg)  # noqa: S704 - SVG generado por segno, sin datos del usuario


@rutas.get("/conectar", response_class=HTMLResponse)
def conectar(request: Request) -> Response:
    puerto = request.url.port or 80
    host = request.url.hostname or ""
    if host in ("localhost", "127.0.0.1", "::1"):
        ips = ips_locales()
        urls = [direccion(ip, puerto) for ip in ips]
    else:
        urls = [f"http://{host}:{puerto}"]
    principal = urls[0] if urls else None
    return plantillas.TemplateResponse(
        request,
        "conectar.html",
        {"urls": urls, "principal": principal, "qr": _qr_svg(principal) if principal else None},
    )
