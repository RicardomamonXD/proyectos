from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import Config
from app.main import crear_app


@pytest.fixture
def ruta_db(tmp_path: Path) -> Path:
    return tmp_path / "prueba.db"


@pytest.fixture
def cliente(tmp_path: Path) -> Iterator[TestClient]:
    config = Config(ruta_db=tmp_path / "prueba.db", secreto=b"secreto-de-prueba")
    with TestClient(crear_app(config)) as c:
        yield c


ADMIN = {
    "negocio": "La Fonda",
    "nombre": "Ricardo",
    "usuario": "admin",
    "clave": "clave123",
    "confirmacion": "clave123",
}


@pytest.fixture
def con_admin(cliente: TestClient) -> TestClient:
    cliente.post("/configurar", data=ADMIN)
    cliente.post("/entrar", data={"usuario": "admin", "clave": "clave123"})
    return cliente
