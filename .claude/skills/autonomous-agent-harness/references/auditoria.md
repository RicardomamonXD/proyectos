# Medición con herramientas reales (`audit.js`)

`audit.js` no reemplaza a las skills de pruebas: es el **medidor** que les da números. Quien interpreta, prioriza y decide qué arreglar es la skill especialista:
- `web-quality-audit` lee el informe completo y prioriza por impacto. Si hay otra vía de medición mejor (Chrome DevTools MCP, PageSpeed), puede usarla en su lugar.
- `accessibility` usa los hallazgos de axe-core, incluida la razón de contraste medida, para arreglar con criterio WCAG.
- `performance` y `core-web-vitals` usan las métricas de Lighthouse (LCP, CLS, TBT).
- `seo` y `best-practices` usan sus categorías de Lighthouse y los metadatos.
- `impeccable audit` y `critique` miran las capturas y el código para la parte de diseño.
- `webapp-testing` cubre lo que `audit.js` no hace: recorrer flujos e interactuar.


## Instalación (una vez por máquina)
```bash
cd ~/.claude/skills/autonomous-agent-harness/tools
npm install                       # axe-core y lighthouse, versiones fijas
npm i -g playwright               # si `node -e "require('playwright')"` falla
npx playwright install chromium   # si Playwright no tiene navegador
```
En Windows, `~` es `%USERPROFILE%`. El script encuentra solo el Chromium de Playwright; si quieres usar otro Chrome, define `CHROME_PATH`.

## Uso
```bash
node <skill>/scripts/audit.js <carpeta|archivo.html|url> [--out DIR] [--no-lighthouse]
```
Con una carpeta o un archivo, levanta un servidor local temporal. Es de solo lectura: no toca el proyecto. Tarda unos 10–20 s.

Salida en `DIR` (por defecto `audit-out/`, fuera del proyecto si puedes):
- `report.md`: resumen legible por pantalla (escritorio y móvil) y de Lighthouse.
- `report.json`: los mismos datos para comparar antes y después.
- `escritorio.png`, `movil.png`: capturas de página completa. Míralas.
- `lighthouse.json`: el informe completo de Lighthouse.

Código de salida: `0` si está limpio; `1` si hay violaciones serias o críticas de axe, errores de consola o red, o desborde horizontal; `2` si hubo un error de uso.

## Cómo leerlo (guía rápida; la decisión final es de la skill especialista)
| Hallazgo | Qué significa | Cómo arreglarlo |
|---|---|---|
| `color-contrast` con `contraste X:1 (necesita Y:1)` | El texto no se lee bien | Oscurece el texto o aclara el fondo hasta superar Y; vuelve a medir |
| Errores de consola o red | Recursos rotos (favicon, imágenes, scripts) | Corrige la ruta o añade el recurso |
| Desborde horizontal > 0 | En móvil se puede arrastrar de lado | Busca anchos fijos o elementos que no se encogen |
| Objetivos táctiles < 24 px | Botones o enlaces difíciles de tocar | Aumenta el padding o el tamaño |
| Lighthouse con puntaje < 90 | Revisa la lista `fallos` | Usa la skill de esa categoría |

Prioridad: primero lo que impide usar la página (errores, accesibilidad crítica o seria, desborde), luego el contraste y después el rendimiento y el SEO. Tras cada tanda de arreglos, vuelve a correr la auditoría y anota el antes y el después en `.agent/LOG.md`.

En un servidor local, los `insights` de Lighthouse sobre caché o latencia del documento suelen ser ruido: no los persigas a menos que sea la web desplegada.

## Lo que no mide (revísalo tú)
- Alineación, espaciado y jerarquía visual: mira las capturas.
- Que el texto tenga sentido y no queden placeholders visibles sin marcar.
- Flujos completos: formulario de punta a punta, navegación, estados vacíos y de error. Usa `webapp-testing`.
- Lectores de pantalla reales, dispositivos físicos y datos de campo (CrUX). Dilo en el informe como "no verificado".

## Si algo falla
- **Playwright no encontrado**: instálalo (ver arriba) o usa el del entorno.
- **Lighthouse sin resultado**: el informe trae el final de su error. Reintenta con `--no-lighthouse` y avisa que esa parte quedó sin medir. No inventes puntajes.
- **Páginas con login**: el script no inicia sesión. Audita las páginas públicas y prueba las privadas con `webapp-testing` y una sesión preparada, si el usuario lo aprueba.
