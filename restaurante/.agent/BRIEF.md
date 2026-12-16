# Brief: App del restaurante
Creado: 2026-12-15 (reconstrucción guiada por la skill autonomous-agent-harness)

## Pedido (palabras del usuario)
- "Quieres intentar recrear la de nuevo junto a una skill?" … "La app sí [está en el repositorio], la skill no".
- Antes: web para administrar un restaurante, que funcione sin internet; "termina el proyecto por tu cuenta"; "hagamos todo en el github mientras se pueda".

## Respuestas ya dadas (no volver a preguntar)
- Un solo local por ahora, pero debe poder correr en un servidor más adelante.
- PC del local encendido durante el servicio, NO después de la jornada.
- DIAN sí, pero cuando el sistema ya funcione. Clientes no entran a esta web.
- Solo admin cambia precios e inventario; precio cambiado con caja abierta se aplica en la siguiente caja.
- Las claves .env de otros proyectos se dejan como están.

## Supuestos (lo que decidí sin preguntar; el usuario puede corregirlos)
- "Recrear con la skill" = poner las skills en el repositorio y rehacer la app siguiendo el proceso de la skill (medir, probar en navegador real, rehacer lo que falle), conservando la lógica ya probada en vez de reescribirla de cero.
- Se respeta el diseño actual (terracota, sistema de fuentes): la skill pide no rediseñar sin que lo pidan.
