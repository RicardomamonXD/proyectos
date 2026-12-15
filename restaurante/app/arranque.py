"""Arranca el servidor del restaurante: `python -m app.arranque`.

Muestra la dirección exacta para los celulares y convierte el aviso críptico
"Invalid HTTP request received" (alguien entró con https://) en una explicación clara.
"""

from __future__ import annotations

import copy
import logging
import time

import uvicorn
from uvicorn.config import LOGGING_CONFIG

from app.red import PUERTO, direccion, ips_locales

AVISO_HTTPS = (
    "Un equipo intentó entrar con https:// y eso no funciona en la red local.\n"
    "      En el celular escribe la dirección completa empezando por http://  ->  {url}\n"
    "      Si el navegador la cambia sola a https, desactiva 'Usar siempre conexiones seguras'."
)


class FiltroHttps(logging.Filter):
    """Cambia el aviso de petición inválida por una explicación, como mucho una vez por minuto."""

    def __init__(self) -> None:
        super().__init__()
        self._ultimo = float("-inf")
        ips = ips_locales()
        self._url = direccion(ips[0]) if ips else f"http://IP-DE-ESTE-PC:{PUERTO}"

    def filter(self, record: logging.LogRecord) -> bool:
        if "Invalid HTTP request received" not in record.getMessage():
            return True
        ahora = time.monotonic()
        if ahora - self._ultimo < 60:
            return False
        self._ultimo = ahora
        record.msg, record.args = AVISO_HTTPS.format(url=self._url), ()
        return True


def configuracion_logs() -> dict[str, object]:
    config = copy.deepcopy(LOGGING_CONFIG)
    config["filters"] = {"https": {"()": "app.arranque.FiltroHttps"}}
    config["handlers"]["default"]["filters"] = ["https"]
    return config


def mostrar_bienvenida() -> None:
    ips = ips_locales()
    linea = "=" * 64
    print(linea)
    print("  RESTAURANTE - servidor encendido. No cierres esta ventana.")
    print(linea)
    print(f"  En este PC:        http://localhost:{PUERTO}")
    if ips:
        for ip in ips:
            print(f"  Celulares/tablets: {direccion(ip)}")
    else:
        print("  No se encontró la red wifi: conecta este PC al router del local.")
    print(f"  Código QR para los celulares: http://localhost:{PUERTO}/conectar")
    print("  Escribe la dirección con http:// (no https).")
    print(linea, flush=True)


def main() -> None:
    from app.servidor import app

    mostrar_bienvenida()
    uvicorn.run(app, host="0.0.0.0", port=PUERTO, log_config=configuracion_logs())


if __name__ == "__main__":
    main()
