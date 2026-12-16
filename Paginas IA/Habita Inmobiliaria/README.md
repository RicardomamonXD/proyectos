# Habita: plantilla HTML

**Categoría:** Nicho · Inmobiliaria
**Dónde se vende:** ThemeForest › Site Templates › Real Estate (Business)
**Precio sugerido de venta:** USD 19–29 por licencia (referencia: precios de plantillas similares en ThemeForest, diciembre de 2026)

Portal inmobiliario con buscador compra/arriendo, filtros, mapa ilustrativo con precios sincronizado con la lista, favoritos, ficha del inmueble, simulador hipotecario y publicación por WhatsApp.

## Funciones
- Filtros por zona, tipo, habitaciones y precio
- Mapa con marcadores que resaltan la tarjeta
- Ficha con agendar visita por WhatsApp
- Simulador de crédito (tasa E.A. a mensual)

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
