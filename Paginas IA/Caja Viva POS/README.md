# Caja Viva · punto de venta e inventario

Caja Viva es una app para vender, controlar el inventario y cuadrar la caja de cualquier tienda. Funciona en el navegador del computador o del celular, **sin internet y sin servidor**. Los datos se guardan en el mismo equipo.

## Cómo abrirla

- **En el computador:** abre `index.html` con doble clic, en Chrome, Edge o Firefox. La primera vez carga 18 productos de ejemplo, que puedes borrar en Ajustes.
- **Como app instalada y sin internet:** súbela a un hosting estático, como Netlify (arrastrar y soltar), Vercel, GitHub Pages o Cloudflare Pages. Ábrela una vez con internet. Después:
  - en el computador, toca «Instalar» en la barra de direcciones;
  - en Android, toca «Agregar a la pantalla principal».

  Desde ahí abre sin conexión.

## Qué hace

| Sección | Funciones |
|---|---|
| **Vender** | Búsqueda sin tildes y lector de código de barras (escribe o escanea el código y pulsa Enter). Venta por unidad o por peso (kg). Descuento en porcentaje o en pesos. Cobro en efectivo con cambio y billetes sugeridos, con tarjeta, transferencia u otros métodos, y pago mixto. Número de recibo consecutivo y recibo imprimible de 80 mm. Atajos: F2 para buscar y F9 para cobrar. |
| **Productos** | Crear, editar, desactivar y eliminar. Código único por producto, categorías con color, IVA por producto (0, 5 y 19 % o las tarifas que definas), costo y margen, y stock mínimo. |
| **Inventario** | Existencias con alertas de stock bajo. Entradas de mercancía (actualizan el costo si se indica) y ajustes con motivo (conteo, daño, vencimiento, pérdida). Historial de movimientos. |
| **Caja** | Apertura con base. Ingresos y retiros de efectivo. Anulación de ventas, que devuelve el stock. Cierre con efectivo esperado contra contado: dice si cuadra, falta o sobra. Historial de cierres y cierre imprimible. |
| **Reportes** | Hoy, ayer, 7 días, el mes o las fechas que elijas: ventas, ticket promedio, utilidad estimada, IVA, ventas por hora, por método de pago y los productos más vendidos. Exporta a CSV (Excel) en dos formas: resumen por venta y detalle por producto. |
| **Ajustes** | Tema de la app: Viva (oscuro con vidrio), Oscuro o Claro; también se cambia con el botón de la barra superior. Datos del negocio para el recibo, prefijo del recibo, métodos de pago (agrega Nequi, Daviplata…), precios con o sin IVA, vender sin stock y tarifas de IVA. Respaldo y restauración, exportar productos y borrar todo. |

**Lo que la hace confiable:**
- La venta, el stock, el movimiento de inventario y el número de recibo se guardan juntos: si algo falla, no se guarda nada.
- Un doble clic no duplica ventas. Con dos pestañas abiertas no se repiten números ni se pierde stock.
- La venta que estás armando se recupera si se recarga la página.
- Un respaldo dañado no borra nada, y antes de restaurar se descarga una copia de lo actual.

## Usuarios: dueño y cajeros

El acceso es opcional. Mientras no lo actives, la app abre directo, como siempre.

- **Cómo se activa:** en Ajustes › Usuarios y acceso › «Activar usuarios», en tres pasos:
  1. Tu nombre y una contraseña de 8 caracteres o más (sirve una frase).
  2. Un código de recuperación de 16 caracteres. Anótalo en papel: es la única forma de entrar si olvidas la contraseña.
  3. Agregar a los cajeros, cada uno con un PIN de 4 números.
- **Cómo se entra:** la app muestra «¿Quién vende?». El dueño toca su nombre y escribe su contraseña. El cajero toca su nombre y escribe su PIN, y la app entra sola al completar los números.
- **Qué hace el cajero:** vende, cobra, imprime recibos, abre la caja, registra ingresos de efectivo y cierra la caja.
- **Cierre a ciegas:** al cerrar, el cajero cuenta y escribe el efectivo sin ver cuánto debería haber. Si no cuadra, necesita al dueño.
- **Lo que el cajero no ve ni toca:** Productos, Inventario, Reportes, Ajustes, Usuarios y respaldos. Tampoco ve los cierres de días anteriores ni el efectivo esperado.
- **Acciones que piden la contraseña del dueño** en el mismo equipo, sin cerrar la sesión del cajero:
  - anular una venta;
  - un descuento mayor al límite (10 %, se puede cambiar);
  - un retiro de efectivo;
  - cerrar la caja con faltante o sobrante.

  El dueño elige cuáles. Si la venta cambia después de un descuento, la app lo revisa otra vez y lo quita si ya pasa del límite.
- **Cambios delicados:** el dueño vuelve a escribir su contraseña para cambiar la seguridad, apagar el acceso, crear un código de recuperación nuevo, restaurar un respaldo o borrar los datos.
- **Bloqueos:**
  - Con el candado de la barra superior, para el cambio de turno. Bloquea todas las pestañas abiertas.
  - Sola, después de 1, 5, 15 o 30 minutos sin uso.
  - Al recargar la página.
  - Por intentos: 5 claves incorrectas bloquean a esa persona 1 minuto, y cada nuevo bloqueo dura el doble, hasta 15 minutos. Los intentos fallidos de autorización tienen su propio contador, así que un cajero no puede dejar bloqueado al dueño.
- **Firma:** cada venta, anulación, movimiento de efectivo o inventario y cierre guarda quién lo hizo y quién lo autorizó. Ajustes › Usuarios muestra la actividad reciente.
- **Qué protege y qué no:** las claves se guardan protegidas (PBKDF2-SHA256), nunca tal cual. Es una protección de mostrador: evita que un cajero entre como dueño o cambie precios. Pero quien tenga el equipo y sepa usar las herramientas del navegador podría leer o borrar los datos, porque la base local no está cifrada. Los respaldos incluyen los usuarios con sus claves protegidas.

## Tus datos

- Viven en el navegador de ese equipo (IndexedDB). Si borras los datos del navegador, usas modo incógnito o cambias de equipo, se pierden.
- **Haz un respaldo cada semana** en Ajustes, con «Descargar respaldo». En Ajustes también puedes pedir al navegador que no los borre por falta de espacio.
- Cada equipo tiene sus propios datos: no se sincronizan entre computador y celular.

## Lo que no hace (todavía)

- **No emite factura electrónica.** El recibo dice «Comprobante de venta. No es factura electrónica». En Colombia, la mayoría de responsables de IVA deben emitir factura electrónica o documento equivalente POS electrónico ante la DIAN, con un proveedor autorizado. Consulta a tu contador.
- Los usuarios de un equipo no pasan a otro: no hay cuentas en la nube todavía (está diseñado en `diseno-login/`).
- No hay devoluciones parciales: se anula la venta completa.
- No tiene base de datos en la nube ni varias sedes.

## Personalizar

- **Colores y estilo:** cada tema es un bloque de variables en `css/app.css` (`:root` para Viva, `[data-theme=oscuro]` y `[data-theme=claro]`).
- **Valores por defecto** (país, moneda, IVA, métodos de pago) y productos de ejemplo: `js/seed.js`.
- **Al publicar una versión nueva:** sube el número de `VERSION` en `sw.js`, para que los equipos sin internet reciban la actualización completa.

## Archivos

```
Caja Viva POS/
├── index.html               estructura de la app
├── manifest.webmanifest     datos para instalarla como app
├── sw.js                    funcionamiento sin internet
├── css/
│   └── app.css              estilo oscuro con vidrio, celular e impresión de 80 mm
├── js/
│   ├── logic.js             cálculos de dinero (IVA, descuentos, cambio, cierres, reportes), sin pantalla
│   ├── db.js                almacenamiento local, ventas atómicas, respaldos y aviso entre pestañas
│   ├── seed.js              ajustes por defecto y productos de ejemplo
│   ├── app.js               estructura, navegación y pantalla Vender
│   ├── views.js             Productos, Inventario, Caja, Reportes y Ajustes
│   ├── auth-core.js         reglas del acceso: claves protegidas, intentos, permisos (sin pantalla)
│   └── auth.js              pantalla «¿Quién vende?», PIN, contraseña, autorización del dueño y Ajustes › Usuarios
├── icons/                   íconos de la app (SVG y PNG)
├── tests/
│   ├── logic.test.js        19 pruebas de cálculo (node --test tests/logic.test.js)
│   ├── auth.test.js         9 pruebas de claves, bloqueos y permisos (node --test tests/auth.test.js)
│   ├── e2e.py               19 pruebas de uso real en navegador (python3 tests/e2e.py)
│   └── e2e_acceso.py        22 pruebas del acceso en navegador (python3 tests/e2e_acceso.py)
├── diseno-login/            diseño del login: maqueta, base de datos y fase en la nube
├── .agent/                  notas de trabajo del proyecto (brief, plan, decisiones)
└── README.md
```

## Pruebas (17 de diciembre de 2026)

| Prueba | Herramienta | Resultado |
|---|---|---|
| Cálculos de dinero | `node --test` | 19 de 19 |
| Claves, intentos, bloqueos y permisos | `node --test` | 9 de 9 |
| Acceso en el navegador: activación, cajero con PIN, secciones bloqueadas también por dirección, firmas, descuento/anulación/retiro/cierre con autorización, 5 intentos, PIN nuevo, desactivar, recuperación, inactividad, recarga, respaldos, apagar y encender, celular, descuento que cambia con la venta, varias pestañas, equipo que sale de suspensión | Playwright (`tests/e2e_acceso.py`) | 22 de 22 |
| Accesibilidad de las pantallas de acceso (54 pantallas y ventanas, computador y celular, tres temas) | axe-core | 0 problemas |
| Uso real: venta, recarga, productos, código de barras, inventario, caja, cierre, reportes, CSV, respaldo, sin internet, atajos, celular, doble clic, dos pestañas, respaldo dañado, peso, pago mixto | Playwright (`tests/e2e.py`) | 19 de 19 |
| Accesibilidad WCAG 2.1 AA en 28 pantallas y ventanas (computador y celular), en los tres temas | axe-core | 0 problemas en cada tema |
| Calidad de la pantalla inicial | Lighthouse | Rendimiento 95, Accesibilidad 100, Buenas prácticas 100, SEO 100 |
| Datos extremos: 519 productos, precio de $999.999.999, 9.999 unidades, nombres de 120 caracteres, HTML en nombres | Playwright | Carga en 0,6 s, búsqueda en 0,1 s, sin desbordes ni errores |
| Revisión independiente | Revisor que no participó en la construcción | 23 hallazgos: los 5 graves y la mayoría de los demás, corregidos y con prueba |
| Revisión independiente del acceso | Revisor que no participó en la construcción | 16 hallazgos (1 grave: descuento que se agrandaba al quitar productos); 15 corregidos con prueba, 1 sin cambios porque ya estaba bien (barra del celular) |

**No verificado:** impresoras térmicas reales, lectores de código de barras físicos, iPhone y Android físicos, Safari.
