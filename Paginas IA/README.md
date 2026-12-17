# Páginas IA

12 plantillas web listas para vender o publicar, elegidas según lo que más se vende en ThemeForest (diciembre de 2026). Cada página vive en su propia carpeta y funciona sola: se abre con doble clic o se sube tal cual a cualquier hosting estático.

Empieza por **[Catalogo/index.html](<Catalogo/index.html>)**: muestra las 12 con su captura y un enlace a cada demo.

## Las páginas

| Carpeta | Categoría | Lo principal | Lighthouse (rend. · acces. · b. prácticas · SEO) |
|---|---|---|---|
| [Nacar Clinica Dental](<Nacar Clinica Dental/>) | Salud · Clínica dental | Valoración virtual por WhatsApp, simulador de cuotas, test, antes/después, ES/EN | 99 · 100 · 100 · 100 |
| [Pulso CRM](<Pulso CRM/>) | Panel admin · CRM con IA | Embudo movible, prospectos, asistente IA de demostración | 100 · 100 · 100 · 100 |
| [Caja Viva POS](<Caja Viva POS/>) | **App real** · Punto de venta | App terminada que funciona sin internet: ventas, pago mixto, caja, inventario, reportes, respaldos (ver su README) | 95 · 100 · 100 · 100 |
| [Equipo RRHH](<Equipo RRHH/>) | Panel admin · Recursos humanos | Directorio, aprobación de vacaciones, asistencia, nómina | 100 · 100 · 100 · 100 |
| [Brujula IA](<Brujula IA/>) | Landing SaaS de IA | Demo de chat, calculadora de ahorro, precios mensual/anual | 100 · 100 · 100 · 100 |
| [Norte y Co Servicios](<Norte y Co Servicios/>) | Corporativo · Servicios profesionales | Cotizador, calendario de vencimientos, formulario | 100 · 100 · 100 · 100 |
| [Estudio Kilo Agencia](<Estudio Kilo Agencia/>) | Creativo · Agencia | Portafolio filtrable, casos, armador de brief | 100 · 100 · 100 · 100 |
| [Sofia Arango Portafolio](<Sofia Arango Portafolio/>) | Creativo · Portafolio personal | Proyectos filtrables, servicios con precio, contacto | 100 · 100 · 100 · 100 |
| [Tostado Tienda](<Tostado Tienda/>) | eCommerce | Catálogo, variantes, carrito, envío gratis, pedido por WhatsApp | 100 · 100 · 100 · 100 |
| [Habita Inmobiliaria](<Habita Inmobiliaria/>) | Nicho · Inmobiliaria | Buscador, mapa con precios, favoritos, simulador hipotecario | 100 · 100 · 100 · 100 |
| [Aula Norte Academia](<Aula Norte Academia/>) | Nicho · Cursos online | Catálogo, rutas por meta, temario, COP/USD | 99 · 100 · 100 · 100 |
| [Fogon Restaurante](<Fogon Restaurante/>) | Nicho · Restaurante | Menú con filtros, pedido y reservas por WhatsApp | 99 · 100 · 100 · 100 |

Todo el contenido (nombres, cifras, precios, reseñas, equipo) es de muestra.

## Por qué estas categorías

En ThemeForest, 17 de las 30 plantillas HTML más vendidas de la semana son paneles admin, así que esa categoría lleva 3 páginas. Empresa/SaaS y creativo aparecen varias veces en el top (2 páginas cada una). eCommerce, inmobiliaria, cursos, salud y restaurantes llevan 1 cada una. El detalle, con las fuentes, está en [INVESTIGACION-MERCADO.md](<INVESTIGACION-MERCADO.md>).

## Cómo se construyeron

- HTML, CSS y JavaScript puros, sin frameworks ni compilación. Las 11 plantillas nuevas son un solo `index.html` cada una; Nácar separa estilos, lógica y configuración en `assets/` y trae archivos de hosting (`netlify.toml`, `.htaccess`, `404.html`, `sitemap.xml`).
- Diseñadas para computador y celular, con modo claro y oscuro automático.
- Fuentes de Google Fonts con `display=optional`, para que el contenido no salte al cargar.
- Imágenes e ilustraciones en SVG propio: no hay fotos de terceros ni licencias que gestionar.

## Cómo se probaron (16 de diciembre de 2026)

Revisadas con la skill de agente autónomo (`autonomous-agent-harness`) y su medidor (`scripts/audit.js`):

| Prueba | Herramienta | Resultado |
|---|---|---|
| Calidad web | Lighthouse, perfil móvil | 99–100 en las cuatro categorías, en las 13 páginas (incluido el catálogo) |
| Accesibilidad WCAG 2.1 AA | axe-core en 1366 px y 390 px | 0 problemas en las 13 |
| Saltos de contenido (CLS) | Lighthouse | 0 en las 12 plantillas (0,004 en Nácar) |
| Funcionamiento | Playwright, un flujo principal por página | 24 de 24 pasan (12 páginas × computador y celular) |
| Datos extremos | Textos de 230 caracteres sin espacios, HTML inyectado y 40 clics seguidos | Sin desborde, sin HTML ejecutado, sin errores |

**Arreglos hechos en esta revisión:**
- Se eliminaron los saltos de contenido al cargar fuentes (CLS de hasta 0,76 → 0) en Recursos humanos, la Agencia y el POS.
- Se añadió favicon, color de tema, Open Graph y `canonical` a las 11 plantillas nuevas, lo que quitó el error 404 de la consola (buenas prácticas: 96 → 100).
- "Abierto ahora" y las reservas de Fogón ahora usan la hora de Colombia, no la del dispositivo.
- Los textos larguísimos sin espacios ya no desbordan la pantalla (POS, CRM, Agencia).
- El POS reserva el espacio de los productos antes de mostrarlos (CLS 0,37 → 0).
- La clínica Nácar se sumó al catálogo, que ahora tiene 12 tarjetas con rutas a estas carpetas.

**No verificado:** dispositivos físicos (iPhone, Android) ni la publicación en un hosting real.

## Publicar una página

Sube la carpeta de la página a Netlify (arrastrar y soltar en app.netlify.com/drop), Vercel, Cloudflare Pages o al `public_html` de tu hosting. Antes, cambia el número de WhatsApp (`573000000000`) y el dominio (`tudominio.com`). El README de cada carpeta explica qué editar.

## Árbol de archivos

```
Paginas IA/
├── Aula Norte Academia/
│   ├── index.html
│   └── README.md
├── Brujula IA/
│   ├── index.html
│   └── README.md
├── Caja Viva POS/
│   ├── .agent/
│   │   ├── BRIEF.md
│   │   ├── DECISIONS.md
│   │   ├── LOG.md
│   │   ├── PLAN.md
│   │   └── QUEUE.md
│   ├── css/
│   │   └── app.css
│   ├── icons/
│   │   ├── icon-192.png
│   │   ├── icon-512.png
│   │   ├── icon-maskable-512.png
│   │   └── icon.svg
│   ├── js/
│   │   ├── app.js
│   │   ├── db.js
│   │   ├── logic.js
│   │   ├── seed.js
│   │   └── views.js
│   ├── tests/
│   │   ├── e2e.py
│   │   └── logic.test.js
│   ├── index.html
│   ├── manifest.webmanifest
│   ├── README.md
│   └── sw.js
├── Catalogo/
│   ├── capturas/
│   │   ├── aula-norte-academia.jpg
│   │   ├── brujula-ia.jpg
│   │   ├── caja-viva-pos.jpg
│   │   ├── equipo-rrhh.jpg
│   │   ├── estudio-kilo-agencia.jpg
│   │   ├── fogon-restaurante.jpg
│   │   ├── habita-inmobiliaria.jpg
│   │   ├── nacar-clinica-dental.jpg
│   │   ├── norte-y-co-servicios.jpg
│   │   ├── pulso-crm.jpg
│   │   ├── sofia-arango-portafolio.jpg
│   │   └── tostado-tienda.jpg
│   ├── index.html
│   └── README.md
├── Equipo RRHH/
│   ├── index.html
│   └── README.md
├── Estudio Kilo Agencia/
│   ├── index.html
│   └── README.md
├── Fogon Restaurante/
│   ├── index.html
│   └── README.md
├── Habita Inmobiliaria/
│   ├── index.html
│   └── README.md
├── Nacar Clinica Dental/
│   ├── assets/
│   │   ├── app.js
│   │   ├── config.js
│   │   ├── favicon.svg
│   │   ├── og-image.png
│   │   └── styles.css
│   ├── .htaccess
│   ├── 404.html
│   ├── GUIA-DE-VENTA.md
│   ├── index.html
│   ├── netlify.toml
│   ├── privacidad.html
│   ├── README.md
│   ├── robots.txt
│   ├── site.webmanifest
│   └── sitemap.xml
├── Norte y Co Servicios/
│   ├── index.html
│   └── README.md
├── Pulso CRM/
│   ├── index.html
│   └── README.md
├── Sofia Arango Portafolio/
│   ├── index.html
│   └── README.md
├── Tostado Tienda/
│   ├── index.html
│   └── README.md
├── INVESTIGACION-MERCADO.md
└── README.md
```
