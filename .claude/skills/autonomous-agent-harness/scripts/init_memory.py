#!/usr/bin/env python3
"""Crea la memoria de trabajo .agent/ de un proyecto sin sobrescribir nada.

Uso: python init_memory.py <carpeta-del-proyecto> [--titulo "Nombre"]
Solo usa la biblioteca estándar; funciona en Windows, macOS y Linux.
"""
import argparse
import datetime
import pathlib
import sys

HOY = datetime.date.today().isoformat()

PLANTILLAS = {
    "BRIEF.md": """# Brief: {titulo}
Creado: {hoy}

## Pedido (palabras del usuario)
-

## Respuestas del intake
-

## Supuestos (lo que decidí sin preguntar; el usuario puede corregirlos)
-
""",
    "PLAN.md": """# Plan: {titulo}

## Criterio de terminado
- Funciona: ...
- Auditoría: sin violaciones serias de axe, 0 errores de consola, 0 px de desborde; Lighthouse >= 90 (si aplica)
- Revisado a mano: capturas de escritorio y móvil, flujos principales

## Fases
- [ ] 1 ...
""",
    "QUEUE.md": """# Cola de tareas

## Activas
- [ ] ...

## Bloqueadas (qué falta y de quién)

## Hechas
""",
    "DECISIONS.md": """# Decisiones (una línea: decisión, y por qué)
""",
    "LOG.md": """# Bitácora (qué se hizo y cómo se verificó)
- {hoy}: memoria creada.
""",
}


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("proyecto")
    ap.add_argument("--titulo", default=None)
    a = ap.parse_args()

    raiz = pathlib.Path(a.proyecto).expanduser().resolve()
    if not raiz.is_dir():
        print(f"No existe la carpeta: {raiz}", file=sys.stderr)
        return 2
    titulo = a.titulo or raiz.name
    dest = raiz / ".agent"
    dest.mkdir(exist_ok=True)

    for nombre, plantilla in PLANTILLAS.items():
        f = dest / nombre
        if f.exists():
            print(f"existe (sin tocar): .agent/{nombre}")
        else:
            f.write_text(plantilla.format(titulo=titulo, hoy=HOY), encoding="utf-8")
            print(f"creado: .agent/{nombre}")

    if (raiz / "graphify-out" / "graph.json").exists():
        print("Hay grafo de Graphify: consúltalo antes de leer archivos.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
