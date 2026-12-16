# Recorrido de punta a punta

`recorrido.js` usa un navegador real (Playwright) para simular un día del restaurante y medir
cada pantalla con axe-core. No corre con `pytest`: necesita Node y el servidor encendido.

```bash
# 1. Una vez: herramientas de medición de la skill
(cd ../.claude/skills/autonomous-agent-harness/tools && npm install)
npm i -g playwright && npx playwright install chromium     # si no los tienes

# 2. Servidor con una base de datos vacía
RESTAURANTE_DATOS=/tmp/datos RESTAURANTE_PUERTO=8765 python -m app.arranque

# 3. En otra terminal
node tests/e2e/recorrido.js --out e2e-out
```

Deja `e2e-out/informe.md` y una captura por pantalla. Sale con código 1 si algo falla.
