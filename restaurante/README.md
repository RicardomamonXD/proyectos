# Restaurante

Sistema para administrar un restaurante que funciona **sin internet**. Corre en un PC del local y
se usa desde el navegador de cualquier celular, tablet o PC conectado al mismo wifi.

Plan técnico completo: https://claude.ai/artifact/R8qN1psegEWg5z6uEpRvUJ

## Cómo usarlo (Windows)

1. Necesitas Python 3.11 o superior instalado (al instalarlo marca **"Add python.exe to PATH"**).
2. Doble clic en `iniciar.bat`. La primera vez crea el entorno e instala lo necesario (requiere internet
   esa única vez). Si cambian las dependencias, las vuelve a instalar solo.
3. La ventana negra muestra las direcciones: `http://localhost:8000` para este PC y
   `http://192.168.X.X:8000` para los celulares. **No cierres esa ventana** mientras haya servicio.
4. La primera vez te pide el nombre del restaurante y crea la cuenta del administrador.

Para correr las pruebas: doble clic en `probar.bat`. El recorrido en navegador real
(mesero en celular, cocina en tablet, caja en PC) está en `tests/e2e/` y se explica en su README.

## Para quien trabaje en el código (o para Claude)

- `.claude/skills/restaurante/SKILL.md` (en la raíz del repositorio): cómo arrancar, probar y
  cambiar esta app sin romper sus reglas.
- `.claude/skills/autonomous-agent-harness/`: la skill con la que se reconstruyó y auditó la app.
- `restaurante/.agent/`: memoria de trabajo (pedido, plan, decisiones y bitácora de pruebas).

## Celulares

Los celulares y tablets deben estar en **el mismo wifi** que el PC del local.

1. **Solo la primera vez**, en el PC: clic derecho en `permitir_celulares.bat` →
   *Ejecutar como administrador*. Abre el puerto 8000 en el firewall de Windows para redes privadas.
   Luego, en *Configuración → Red e Internet → Wi-Fi → (tu red)*, marca la red como **Privada**.
2. En el PC abre `http://localhost:8000/conectar`: muestra un **código QR**. Escanéalo con la cámara
   del celular y se abre la app. También puedes escribir la dirección que sale ahí.
3. Escribe siempre **`http://`** (no `https://`). Si el navegador la cambia solo a https, en Chrome
   ve a *Configuración → Privacidad y seguridad → Seguridad* y desactiva
   **"Usar siempre conexiones seguras"**.
4. Para tenerla como app: en el menú del navegador elige **"Agregar a la pantalla de inicio"**.
   (La instalación completa como app requiere https; eso llega con el modo servidor.)

Si el celular no carga:

| Lo que ves | Causa | Solución |
| --- | --- | --- |
| En la ventana negra: *"Un equipo intentó entrar con https://"* (antes: `Invalid HTTP request received`) | El celular usó https | Escribe `http://` y desactiva "Usar siempre conexiones seguras" |
| El celular se queda cargando y termina en error | Firewall de Windows o red marcada como Pública | Paso 1 de esta sección |
| "No se puede acceder a este sitio" al instante | IP equivocada o el servidor está apagado | Usa la dirección de la ventana negra o el QR; abre `iniciar.bat` |
| Funcionaba y dejó de funcionar otro día | El router le dio otra IP al PC | Vuelve a escanear el QR. Para evitarlo, reserva la IP del PC en el router |

## Estado

| Hito | Contenido | Estado |
| --- | --- | --- |
| 1 | Esqueleto, base de datos, login y roles (admin, cajero, mesero, cocina) | Listo |
| 2 | Menú, categorías, productos con stock opcional y mesas | Listo |
| 3 | Toma de pedidos por mesa y pantalla de cocina en vivo | Listo |
| 4 | Caja: abrir, cobrar (efectivo, tarjeta, transferencia), stock, cierre e informe (pantalla, PDF por impresión y CSV) | Listo |
| 5 | Para llevar y domicilios con domiciliario | Listo |
| 6 | Respaldo automático (al arrancar y al cerrar caja) | Listo |
| 7 | Reconstrucción con la skill: recorrido en navegador real, auditoría y arreglos | Listo |
| 6 | Sincronización con la nube y modo servidor en internet | Pendiente |
| — | Factura electrónica DIAN | Pendiente, cuando el sistema ya esté en uso |

## Cómo se usa en el día a día

1. **Admin**: crea el menú (Menú), las mesas y domiciliarios (Local) y las cuentas (Usuarios).
2. **Cajero**: abre la caja con la base en efectivo. Los precios que cambiaste con caja abierta se aplican aquí.
3. **Mesero** (desde el celular): toca una mesa, agrega platos con notas y pulsa *Enviar a cocina*.
4. **Cocina** (tablet): ve las comandas al instante y marca *Listo*. La mesa se resalta en verde para el mesero.
5. **Cajero**: cobra cada pedido (descuenta stock y libera la mesa) y al final cierra la caja con el
   efectivo contado. Se genera el informe y una copia de seguridad.

## Arquitectura

- `app/main.py`: arma la app, rutas y páginas de error. `app/arranque.py`: lo que corre `iniciar.bat`
  (muestra las direcciones y traduce el aviso de https). `app/red.py`: IPs del PC en el wifi.
- `app/db.py`: SQLite en modo WAL y migraciones numeradas (`PRAGMA user_version`). Para cambiar el
  esquema se agrega una migración nueva al final de `MIGRACIONES`; nunca se edita una existente.
- `app/seguridad.py`: claves con scrypt y sesiones firmadas con HMAC, sin librerías externas.
- `app/templates/` y `app/static/`: pantallas HTML y estilos, sin compilación ni Node.
- `app/negocio/`: reglas del negocio (menú, pedidos, caja, respaldos), separadas de las pantallas.
- `app/rutas/`: pantallas por módulo. `/eventos` avisa en vivo (Server-Sent Events) a cocina y mesas.
- `data/`: la base de datos, la clave de firma de sesiones y `respaldos/`. **No se sube a git.**

Decisiones: todos los ids son UUID y cada fila guarda `creado`/`actualizado`, para que la futura
sincronización con la nube no tenga choques. Sin Node ni compilación para que corra cómodo en un PC de 4 GB.

## Mantenimiento

- Dependencias en `requirements.txt` con rangos de versión acotados; actualiza y corre `probar.bat`.
- Variables opcionales: `RESTAURANTE_DATOS` (carpeta de datos), `RESTAURANTE_SECRETO`,
  `RESTAURANTE_HORAS_SESION` (12 por defecto), `RESTAURANTE_UTC_OFFSET` (-5, Colombia),
  `RESTAURANTE_PUERTO` (8000; si lo cambias, ajusta también `permitir_celulares.bat`).
- Varias personas a la vez: las operaciones que leen y luego escriben (abrir mesa, numerar pedidos,
  cobrar y descontar stock) van en una transacción `BEGIN IMMEDIATE` (`db.transaccion`).
- Valores en pesos enteros (sin centavos). Las horas se guardan en UTC y se muestran en hora local.
