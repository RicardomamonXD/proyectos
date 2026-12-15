# Restaurante

Sistema para administrar un restaurante que funciona **sin internet**. Corre en un PC del local y
se usa desde el navegador de cualquier celular, tablet o PC conectado al mismo wifi.

Plan técnico completo: https://claude.ai/artifact/R8qN1psegEWg5z6uEpRvUJ

## Cómo usarlo (Windows)

1. Necesitas Python 3.11 o superior instalado.
2. Doble clic en `iniciar.bat`. La primera vez crea el entorno e instala lo necesario (requiere internet esa única vez).
3. Abre http://localhost:8000 en este PC. Desde otro equipo del wifi usa `http://IP-DE-ESTE-PC:8000`
   (la IP se ve con el comando `ipconfig`).
4. La primera vez te pide el nombre del restaurante y crea la cuenta del administrador.

Para correr las pruebas: doble clic en `probar.bat`.

## Estado

| Hito | Contenido | Estado |
| --- | --- | --- |
| 1 | Esqueleto, base de datos, login y roles (admin, cajero, mesero, cocina) | Listo |
| 2 | Menú, categorías, productos con stock opcional y mesas | Listo |
| 3 | Toma de pedidos por mesa y pantalla de cocina en vivo | Listo |
| 4 | Caja: abrir, cobrar (efectivo, tarjeta, transferencia), stock, cierre e informe (pantalla, PDF por impresión y CSV) | Listo |
| 5 | Para llevar y domicilios con domiciliario | Listo |
| 6 | Respaldo automático (al arrancar y al cerrar caja) | Listo |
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

- `app/main.py`: rutas y reglas de acceso por rol.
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
  `RESTAURANTE_HORAS_SESION` (12 por defecto), `RESTAURANTE_UTC_OFFSET` (-5, Colombia).
- Valores en pesos enteros (sin centavos). Las horas se guardan en UTC y se muestran en hora local.
