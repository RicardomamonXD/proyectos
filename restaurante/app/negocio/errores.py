"""Errores de reglas del negocio: su mensaje se muestra tal cual a la persona."""


class ErrorNegocio(Exception):
    """Una regla del negocio impidió la operación."""
