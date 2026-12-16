# Operación programada (opcional, siempre con aprobación)

Solo si el usuario lo pide, y después de acordar **horario, carpeta y acciones permitidas**. Tiene costo: cada ejecución consume uso del modelo.

## Opciones
- **Dentro de una sesión abierta**: `/loop <intervalo> <tarea>` o las herramientas de tareas programadas del entorno (por ejemplo `send_later` o `create_trigger` en sesiones en la nube). Dependen de esa sesión o entorno; no son un servicio siempre encendido.
- **Sin sesión abierta**: un programador externo (cron, el Programador de tareas de Windows o un workflow de CI) que ejecute `claude -p "<tarea>"` en una carpeta dedicada. La autenticación y los permisos se configuran aparte.

## Reglas de cada ejecución
1. Lee `.agent/QUEUE.md` y haz **solo** lo permitido.
2. Escribe el resultado en `.agent/LOG.md` (fecha, qué hizo, cómo lo verificó).
3. Si algo falla, que quede registrado y se avise: nunca falles en silencio.
4. Las acciones hacia afuera (comentar, publicar, enviar) siguen necesitando la aprobación de la sección "Límites de autonomía".

## Ejemplos razonables
- Revisión diaria de PRs o del estado de CI, con un resumen.
- Auditoría semanal de una web publicada con `audit.js <url>` y una comparación contra la semana anterior.
- Un resumen periódico de investigación sobre un tema guardado.
