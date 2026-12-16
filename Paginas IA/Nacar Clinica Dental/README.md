# Nácar: plantilla web para clínicas odontológicas

Landing page de alta conversión para consultorios y clínicas dentales en Colombia y Latinoamérica. Es HTML, CSS y JavaScript puro: no necesita base de datos, servidor ni WordPress. Se sube tal cual a cualquier hosting.

## Qué trae

| Función | Para qué le sirve a la clínica |
|---|---|
| Valoración virtual en 3 pasos | Guía al paciente a tomar 3 fotos útiles y abre WhatsApp con el mensaje armado (motivo, nombre, ciudad). Llegan leads listos para cotizar. |
| Simulador de cuotas | Tratamiento, valor, cuota inicial y plazo dan una cuota mensual de referencia, que el paciente envía por WhatsApp. Quita la objeción del precio. |
| Precios claros por tratamiento | Rango "desde" con su cuota mensual. Botón "Simular cuotas" en cada tarjeta. |
| Test "¿Qué tratamiento necesito?" | 3 preguntas, una recomendación con precio y botón a WhatsApp. Detecta urgencias por dolor. |
| Antes y después deslizable | Funciona con mouse, dedo y teclado. Hoy muestra una ilustración; se cambia por fotos reales. |
| Pacientes internacionales | Itinerario de viaje (antes de viajar, día 1, días 2 a 5…) y precios en COP o USD. |
| Abierto ahora | Calcula en vivo, con la zona horaria de la clínica, si está abierta y cuándo abre. |
| Español / inglés | Botón ES/EN; el idioma elegido se recuerda. |
| Confianza | Código REPS, tarjeta profesional del equipo, reseñas y aviso de urgencias. |
| Cumplimiento | Casilla de autorización de datos y página de política según la Ley 1581 de 2012. |
| SEO local | Datos estructurados `Dentist` y `FAQPage`, metadatos sociales, sitemap y robots. |
| Móvil primero | Barra inferior fija con "Llamar" y "Valoración"; botón flotante de WhatsApp en escritorio. |

## Personalizar en 15 minutos

1. **`assets/config.js`**: nombre, ciudad, dirección, teléfono, WhatsApp (solo números, con 57), correo, código REPS, horarios, tasa de financiación, tasa del dólar, tratamientos con precios, equipo y preguntas frecuentes. Todo el sitio se actualiza desde aquí.
2. **`index.html`**, en la cabecera: título, descripción, `canonical`, `og:url` y los dos bloques `application/ld+json` (nombre, teléfono, dirección, horario y preguntas). Busca `tudominio.com` y reemplázalo.
3. **Colores**: al inicio de `assets/styles.css`, en `:root`. `--accent` es el color de los botones (si lo cambias, deja contraste de 4.5:1 con el blanco) y `--deep` es el azul de las bandas oscuras.
4. **Fotos de antes y después**: en `assets/app.js`, en la sección "Antes / después", cambia `teeth(false)` y `teeth(true)` por `<img src="assets/antes.jpg" alt="">` y `<img src="assets/despues.jpg" alt="">`. Usa fotos propias con autorización escrita del paciente.
5. **Reseñas**: en `app.js`, en la función `people()`, pon reseñas reales de Google (texto y nombre, con permiso). No uses reseñas inventadas: además de engañar al paciente, la publicidad engañosa la sanciona la Superintendencia de Industria y Comercio.
6. **Política de privacidad**: completa lo que está entre corchetes en `privacidad.html` y haz que la revise un abogado.
7. **`sitemap.xml`, `robots.txt` y `assets/og-image.png`**: cambia el dominio y, si quieres, la imagen social (1200×630).

## Publicar

- **Netlify (gratis)**: arrastra la carpeta a app.netlify.com/drop. Ya incluye `netlify.toml` con cabeceras de seguridad, caché y la página 404.
- **Vercel o Cloudflare Pages**: importa la carpeta como sitio estático, sin comando de compilación.
- **Hosting compartido (Hostinger, cPanel)**: sube todo a `public_html`. Ya incluye `.htaccess` con compresión, caché y la 404.
- **GitHub Pages**: sube el repositorio y activa Pages en la rama principal.

Después de publicar: crea la ficha de Google Business Profile con el enlace al sitio, envía el sitemap en Google Search Console y prueba los datos estructurados en la prueba de resultados enriquecidos de Google.

## Estructura

```
index.html          página principal
privacidad.html     política de datos (Ley 1581)
404.html            página de error
assets/config.js    ← todo lo editable
assets/app.js       lógica: simulador, test, asistente, idiomas
assets/styles.css   estilos (claro y oscuro automático)
assets/favicon.svg, og-image.png
site.webmanifest, robots.txt, sitemap.xml, netlify.toml, .htaccess
```

## Ideas de ampliación (para vender como extra)

- Reemplazar el envío por WhatsApp con un formulario que guarde leads (Formspree, Netlify Forms o Google Sheets).
- Agenda en línea con Calendly o Cal.com incrustado.
- Píxel de Meta y Google Analytics 4 con eventos en "Enviar simulación" y "Abrir WhatsApp".
- Páginas por tratamiento (`/diseno-de-sonrisa-cali`) para posicionar búsquedas locales.

Los precios, el equipo, el código REPS y las reseñas que trae la plantilla son de muestra.

## Pruebas (16 de diciembre de 2026)

| Prueba | Herramienta | Resultado |
|---|---|---|
| Rendimiento, accesibilidad, buenas prácticas, SEO | Lighthouse (móvil) | 99 · 100 · 100 · 100 |
| Accesibilidad WCAG 2.1 AA | axe-core, en computador (1366 px) y celular (390 px) | 0 problemas |
| Funcionamiento | Playwright: simular cuotas desde una tarjeta, validación del asistente de valoración | Pasa en computador y celular |
| Datos extremos | Textos de 230 caracteres sin espacios, HTML inyectado y 40 clics seguidos | Sin desborde, sin HTML ejecutado, sin errores |
| Desborde horizontal y consola | Playwright | 0 px y 0 errores |
