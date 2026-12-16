# Diseño: qué skill usar y cuándo

## Enrutador
| Necesidad | Skill |
|---|---|
| Dirección estética, evitar lo genérico | `frontend-design` |
| Paleta, tipografía, estilos, guías UX, stack concreto | `ui-ux-pro-max` |
| Web de empresa, producto, SaaS, tienda o juego con acabado profesional | `taste-skill` |
| Diseñar, criticar o pulir interfaces; `DESIGN.md`; comandos `shape`, `critique`, `audit`, `polish`, `generate` | `impeccable` |
| Crear animaciones e interacción | `animate`, `choreograph`, `emil-design-eng`, `gestures`, `apple-design` |
| Revisar movimiento existente | `review-animations`, `interrupt-ui`, `animation-performance`, `remove-animations` |
| Saltos de layout, móvil | `fix-layout-shift`, `mobile-native` |
| Datos extremos (nombres larguísimos, vacíos) | `break-ui` |
| React Native / Expo | `animate-expo` |

## Cuánto usar
- **Pedido sencillo o rápido**: `frontend-design` para decidir la dirección y luego construir directo. Cierra con la auditoría.
- **Web profesional**: el orden completo (frontend-design → ui-ux-pro-max → taste-skill o impeccable → construir → animate/choreograph → impeccable critique/polish).
- **Retomar un diseño existente**: respeta lo que ya hay (colores, tipografía, tono). Usa `impeccable critique` para decidir qué cambiar, en vez de rediseñar sin que te lo pidan.

## Si dos skills se contradicen
1. Gana lo que ya esté decidido en `.agent/DECISIONS.md`.
2. Si no hay nada decidido: en diseño visual manda `impeccable`; en movimiento, las de Emil (`animate`, `review-animations`); en accesibilidad, los hallazgos medidos de la auditoría, que están por encima de cualquier preferencia estética.
3. Registra la decisión y su porqué.

## 3D
No hay una skill 3D dedicada. Decide tú si aporta: un héroe de producto, un configurador o algo con identidad tech o gaming, sí; como adorno en una web de servicios, normalmente no.
- **Stack**: three.js puro en sitios estáticos; React Three Fiber + drei en proyectos React o Next. Modelos en `glTF/GLB`. Shaders solo si el brief es tech o gaming.
- **Obligatorio**: carga diferida, imagen estática de respaldo, respeto de `prefers-reduced-motion`, `dpr` ≤ 2, pausa cuando no está en pantalla, y medir el rendimiento en móvil con la auditoría (LCP y TBT de Lighthouse).
- **Activos**: solo con licencia clara, o geometría generada por código. Comprar o generar un modelo con créditos requiere aprobación.
