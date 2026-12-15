"""Punto de entrada para Uvicorn: `uvicorn app.servidor:app`."""

from app.main import crear_app

app = crear_app()
