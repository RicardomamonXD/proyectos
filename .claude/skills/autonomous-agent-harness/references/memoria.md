# Memoria del proyecto

Dos capas, ambas dentro del proyecto. Así cualquier sesión futura (en otra máquina o con el contexto vacío) puede retomar sin preguntarle nada al usuario.

## 1. `.agent/`: memoria de trabajo
Se crea con `scripts/init_memory.py <carpeta> --titulo "<nombre>"`, que no sobrescribe nada existente.

| Archivo | Contenido | Cuándo se actualiza |
|---|---|---|
| `BRIEF.md` | Pedido, respuestas del intake y supuestos | Tras el intake y si el usuario corrige algo |
| `PLAN.md` | Fases con casillas y criterio de "terminado" | Al planear y al cerrar cada fase |
| `QUEUE.md` | Activas, bloqueadas (qué falta y de quién) y hechas | Al empezar y terminar cada tarea |
| `DECISIONS.md` | Decisión y su porqué, en una línea | Cada vez que eliges algo no obvio |
| `LOG.md` | Qué se hizo y **cómo se verificó** | Al terminar cada tarea o auditoría |

Mantén estos archivos cortos: se leen enteros al retomar. Cuando `LOG.md` pase de unas 150 líneas, mueve lo viejo a `.agent/archivo/LOG-<fecha>.md`. No guardes credenciales ni datos personales; si hacen falta, anota "pedir X al usuario".

## 2. Graphify: memoria estructural del código
Sirve para que no tengas que releer todo el proyecto en cada sesión: consultar el grafo gasta muchos menos tokens que leer archivos.

- **Si existe `graphify-out/graph.json`**, consúltalo antes de buscar en archivos: `/graphify query "<pregunta>"`, `/graphify path "A" "B"`, `/graphify explain "X"`. Sigue la skill `graphify`.
- **Constrúyelo** (`/graphify .`) cuando el proyecto tenga más de unos 15–20 archivos de código, cuando retomes un proyecto ajeno o desconocido, o cuando vayas a hacer muchas preguntas sobre él. Para 3–5 archivos no vale la pena: basta con `.agent/` y una búsqueda de texto.
- **Refréscalo** con `/graphify . --update` tras cambios grandes. La extracción de código es estructural y no gasta modelo. La de documentos o imágenes sí gasta tokens: úsala solo si aporta.
- No necesita clave de API, así que no la pidas. `--mcp` y `--wiki` son opcionales; si implican tocar la configuración MCP global, pide aprobación.

## Memoria personal del usuario
Sus preferencias generales (estilo, cómo le gusta trabajar) van en las herramientas de memoria del entorno, si existen, y solo si él pidió recordarlas. No van en `.agent/`, que es del proyecto.
