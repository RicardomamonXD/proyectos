# Norte & Co.: plantilla HTML

**Categoría:** Corporativo · Empresa de servicios
**Dónde se vende:** ThemeForest › Site Templates › Corporate / Business
**Precio sugerido de venta:** USD 14–20 por licencia (referencia: precios de plantillas similares en ThemeForest, diciembre de 2026)

Sitio de firma contable o de asesoría: servicios con precio desde, cotizador mensual, calendario de vencimientos, proceso, equipo y formulario con validación.

## Funciones
- Cotizador por servicios, tamaño y volumen (descuento por paquete)
- El cotizador rellena el mensaje del formulario
- Menú móvil accesible
- Formulario con validación en el navegador

## Técnica
- Un solo archivo `index.html` con HTML, CSS y JavaScript, sin dependencias. Solo usa Google Fonts.
- Responsive: probada en computador (1366 px) y en celular (390 px) sin desborde horizontal.
- Accesibilidad: 0 problemas en axe-core (WCAG 2.1 AA) en las dos pantallas, foco visible, objetivos táctiles de 44 px y movimiento reducido respetado.
- Modo claro y oscuro automático según el sistema.

## Personalizar
1. Abre `index.html` y busca los arreglos de datos en el `<script>` del final (productos, cursos, inmuebles, platos…). Cambia nombres, precios y textos.
2. Cambia los colores en las variables de `:root`, al inicio del `<style>`.
3. Donde aparece `573000000000`, pon tu número de WhatsApp con indicativo; donde aparece `tudominio.com`, tu dominio.
4. Todo el contenido es de muestra: reemplaza cifras, nombres y reseñas por datos reales antes de publicar.

## Publicar
Sube la carpeta a Netlify (arrastrar y soltar), Vercel, GitHub Pages o el `public_html` de tu hosting.
