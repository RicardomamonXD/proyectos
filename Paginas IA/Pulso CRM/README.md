# Pulso CRM

**Categoría:** Panel admin · CRM con IA
**Dónde se vende:** ThemeForest › Site Templates › Admin Templates
**Precio sugerido:** USD 24–39 por licencia, según los precios de plantillas similares en ThemeForest (diciembre de 2026)

Panel de ventas con indicadores, gráfica de ingresos vs. meta, embudo con etapas movibles, tabla de prospectos ordenable con puntaje IA, tareas del día y un asistente IA de demostración.

## Cómo abrirla
Abre `index.html` con doble clic: funciona sin servidor ni instalación. Para publicarla, sube esta carpeta a Netlify (arrastrar y soltar), Vercel, GitHub Pages o al `public_html` de tu hosting.

## Funciones
- Embudo de 4 etapas: mover negocios con flechas (al pasar la última se marca ganado)
- Búsqueda en vivo que filtra embudo y tabla
- Tabla ordenable por empresa, puntaje y valor
- Asistente con respuestas de demostración, listo para conectar a una API de IA
- Gráfica SVG que se redibuja al cambiar el tamaño

## Archivos
```
Pulso CRM/
├── README.md
└── index.html
```
- `index.html`: la página completa (HTML, CSS y JavaScript en un solo archivo, sin librerías; solo carga Google Fonts).
- `README.md`: este documento.

## Personalizar
1. En el `<script>` del final de `index.html` están los datos (productos, cursos, inmuebles, platos, personas…) en arreglos fáciles de editar.
2. Los colores están en las variables de `:root`, al inicio del `<style>`. El modo oscuro se activa solo, según el sistema.
3. Cambia `573000000000` por tu número de WhatsApp (con indicativo) y `tudominio.com` por tu dominio, también en la etiqueta `canonical`.
4. Todo el contenido es de muestra: reemplaza nombres, cifras y reseñas por datos reales antes de publicar.

## Pruebas (16 de diciembre de 2026)

| Prueba | Herramienta | Resultado |
|---|---|---|
| Rendimiento, accesibilidad, buenas prácticas, SEO | Lighthouse (móvil) | 100 · 100 · 100 · 100 |
| Accesibilidad WCAG 2.1 AA | axe-core, en computador (1366 px) y celular (390 px) | 0 problemas |
| Funcionamiento | Playwright: mover un negocio de etapa, búsqueda sin resultados, respuesta del asistente | Pasa en computador y celular |
| Datos extremos | Textos de 230 caracteres sin espacios, HTML inyectado y 40 clics seguidos | Sin desborde, sin HTML ejecutado, sin errores |
| Desborde horizontal y consola | Playwright | 0 px y 0 errores |
