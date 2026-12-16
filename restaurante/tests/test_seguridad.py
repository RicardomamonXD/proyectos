from __future__ import annotations

import time

from app import seguridad


def test_clave_correcta_e_incorrecta() -> None:
    guardado = seguridad.cifrar_clave("secreta1")
    assert seguridad.verificar_clave("secreta1", guardado)
    assert not seguridad.verificar_clave("otra", guardado)
    assert "secreta1" not in guardado


def test_hash_corrupto_no_explota() -> None:
    assert not seguridad.verificar_clave("x", "basura")


def test_token_valido_y_alterado() -> None:
    token = seguridad.crear_token("abc", b"s", 1)
    assert seguridad.leer_token(token, b"s") == "abc"
    assert seguridad.leer_token(token, b"otro") is None
    assert seguridad.leer_token("xyz" + token[3:], b"s") is None
    assert seguridad.leer_token("basura", b"s") is None


def test_token_vencido(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    token = seguridad.crear_token("abc", b"s", 1)
    monkeypatch.setattr(time, "time", lambda: 10**12)
    assert seguridad.leer_token(token, b"s") is None


def test_favicon_no_da_404(cliente) -> None:  # type: ignore[no-untyped-def]
    r = cliente.get("/favicon.ico", follow_redirects=False)
    assert r.status_code in (302, 303, 307) and r.headers["location"] == "/static/icono.svg"
