---
name: restaurante
description: Cómo trabajar en la app del restaurante de Ricardo (carpeta restaurante/): arrancarla, probarla de punta a punta, respetar sus reglas de negocio y entregar cambios. Úsala para cualquier cambio, arreglo, prueba o reconstrucción de esa app.
---

# App del restaurante

Sistema para administrar un restaurante **sin internet**: un PC del local corre el servidor y
meseros, cocina y caja entran desde el navegador del celular, tablet o PC por el wifi.
Stack: Python 3.11+, FastAPI, SQLite (WAL), Jinja2, HTML + CSS + JS sin compilar. Sin Node en
la app (el PC del local tiene 4 GB de RAM).

## Antes de tocar nada
1. Lee `restaurante/.agent/` (BRIEF, PLAN, QUEUE, DECISIONS, LOG): ahí está dónde quedó el trabajo
   y qué ya decidió Ricardo. No le repitas preguntas que estén respondidas ahí.
2. Trabaja en una rama `claude/...` y entrega con un PR. Ricardo pidió "todo en GitHub".
3. Para un proyecto grande o una reconstrucción, sigue además la skill
   `autonomous-agent-harness` (en `.claude/skills/`): planea, construye, prueba con herramientas
   reales y entrega con lo verificado y lo no verificado.

## Cómo trabaja Ricardo
Ricardo es CEO y director creativo; Claude es COO y ejecutor. Claude arregla y estructura solo.
Solo consulta diseño/estética, funcionalidades clave o decisiones estratégicas, siempre con
máximo 3 opciones, pros y contras y una recomendación. Respuestas en español con las secciones
EJECUCIÓN COMPLETADA / ENTREGABLE LISTO / DECISIONES PENDIENTES (si aplica) / SIGUIENTE PASO.

## Arrancar y probar
```bash
cd restaurante
python -m venv .venv && .venv/bin/pip install -r requirements.txt -r requirements-dev.txt
.venv/bin/python -m pytest -q                       # pruebas de lógica y rutas
RESTAURANTE_DATOS=/tmp/datos RESTAURANTE_PUERTO=8765 .venv/bin/python -m app.arranque
```
En Windows: `iniciar.bat` arranca, `probar.bat` corre las pruebas.

Recorrido real en navegador (base de datos vacía, servidor en 8765):
```bash
(cd .claude/skills/autonomous-agent-harness/tools && npm install)   # axe-core, una vez
node restaurante/tests/e2e/recorrido.js --out /tmp/e2e
```
Simula admin (PC) → cajero (PC) → mesero (celular) → cocina (tablet) → cobro y cierre de caja,
mide axe-core, consola, desborde y tamaño de botones en cada pantalla y deja capturas.
**Mira las capturas**: alineación y jerarquía no las detecta ninguna herramienta.
Para una página pública (entrar, configurar, conectar) también sirve
`node .claude/skills/autonomous-agent-harness/scripts/audit.js http://127.0.0.1:8765/entrar`
(Lighthouse + axe).

Criterio de "terminado": pytest en verde, recorrido con 0 fallos, axe sin violaciones serias,
Lighthouse ≥ 90 en las páginas públicas, capturas revisadas.

## Reglas de negocio que no se rompen
- Solo el admin cambia precios, menú, mesas y cuentas. Un cambio de precio con caja abierta
  queda pendiente y se aplica al abrir la siguiente caja.
- El stock se descuenta al cobrar, pero lo pedido en pedidos abiertos queda apartado
  (`pedidos.reservado`): nunca se ofrece la misma bebida dos veces.
- Toda escritura que decide con lo que leyó va en `db.transaccion` (BEGIN IMMEDIATE): varios
  celulares escriben a la vez.
- Ids UUID y columnas `creado`/`actualizado` en todas las tablas (para la futura sync con la nube).
- El esquema solo cambia agregando una migración al final de `db.MIGRACIONES`; nunca se edita una vieja.
- Pesos enteros, sin centavos, con el filtro `pesos` ("$ 12.500" con espacio no separable).
  Horas en UTC en la base, mostradas en hora de Colombia.
- `data/` (base, clave de sesiones, respaldos) nunca se sube a git.

## Pendiente conocido (no empezar sin que Ricardo lo pida)
Sincronización con la nube / modo servidor en internet; factura electrónica DIAN (cuando el
sistema ya se use en el local); app para clientes (menú y domicilios).
