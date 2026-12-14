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
| 2 | Menú, categorías y mesas | Pendiente |
| 3 | Toma de pedidos y pantalla de cocina en vivo | Pendiente |
| 4 | Caja, cobro, stock e informe de cierre | Pendiente |
| 5 | Domicilios | Pendiente |
| 6 | Respaldo automático y sincronización con la nube | Pendiente |

## Arquitectura

- `app/main.py`: rutas y reglas de acceso por rol.
- `app/db.py`: SQLite en modo WAL y migraciones numeradas (`PRAGMA user_version`). Para cambiar el
  esquema se agrega una migración nueva al final de `MIGRACIONES`; nunca se edita una existente.
- `app/seguridad.py`: claves con scrypt y sesiones firmadas con HMAC, sin librerías externas.
- `app/templates/` y `app/static/`: pantallas HTML y estilos, sin compilación ni Node.
- `data/`: la base de datos y la clave de firma de sesiones. **No se sube a git.** Respáldala.

Decisiones: todos los ids son UUID y cada fila guarda `creado`/`actualizado`, para que la futura
sincronización con la nube no tenga choques. Sin Node ni compilación para que corra cómodo en un PC de 4 GB.

## Mantenimiento

- Dependencias en `requirements.txt` con rangos de versión acotados; actualiza y corre `probar.bat`.
- Variables opcionales: `RESTAURANTE_DATOS` (carpeta de datos), `RESTAURANTE_SECRETO`,
  `RESTAURANTE_HORAS_SESION` (12 por defecto).
