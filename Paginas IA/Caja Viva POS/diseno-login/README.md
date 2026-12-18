# Login con PIN · diseño (no implementado)

Esta carpeta guarda **solo el diseño** del login de Caja Viva para aprobarlo. Nada de esto está conectado a la app: ni `index.html` ni `js/` cargan estos archivos. Cuando se apruebe, se construye y esta carpeta se puede borrar o mover a la documentación.

**Decisiones aprobadas por Ricardo (18-dic-2026):**
- Funciona local ahora y queda preparado para la nube después.
- Hay dos roles: dueño y cajeros.
- Cada persona entra eligiendo su nombre y escribiendo un PIN.

## Cómo funciona

1. **El login es opcional.** Una tienda de una sola persona sigue abriendo la app como hoy. El dueño lo activa en Ajustes › Usuarios.
2. **Activación, una sola vez, en 3 pasos:**
   - Nombre y PIN del dueño, escrito dos veces.
   - Código de recuperación de 16 caracteres, que se muestra una sola vez.
   - Agregar cajeros. Este paso se puede saltar.
3. **Entrada:** la pantalla «¿Quién vende?» muestra los usuarios. La persona toca su nombre y escribe su PIN, y la app entra sola al completar los números, sin botón de confirmar.
4. **Bloqueo:** la app se bloquea con el candado de la barra, después de 5 minutos sin uso (se puede elegir 1, 5, 15 o 30), o al recargar o cerrar la pestaña. Si hay una venta a medias, no se pierde: queda guardada y la retoma quien entre.
5. **Intentos fallidos:** después de 5 PIN incorrectos ese usuario espera 1 minuto. Cada nuevo bloqueo dura el doble, hasta 15 minutos. Los demás usuarios pueden entrar mientras tanto. La app avisa cuántos intentos quedan desde el tercer error.
6. **Olvidé el PIN:**
   - **Cajero:** el dueño le pone uno nuevo desde Usuarios.
   - **Dueño:** usa el código de recuperación. Si también lo perdió, la única salida es restaurar un respaldo o borrar los datos. La app no tiene una puerta trasera.
7. **Autorización del dueño:** algunas acciones del cajero piden el PIN del dueño en el mismo equipo, sin cerrar la sesión del cajero:
   - anular una venta;
   - un descuento mayor al 10 %;
   - un retiro de efectivo;
   - cerrar la caja con diferencia.

   El dueño elige cuáles en Ajustes.
8. **Firma:** cada venta, anulación, movimiento y cierre guarda quién lo hizo y, si aplica, quién lo autorizó. El registro de actividad (`audit`) lo puede ver solo el dueño.

## Qué ve cada rol

| | Dueño | Cajero |
|---|---|---|
| Vender, cobrar, recibos | Sí | Sí |
| Abrir caja e ingresos de efectivo | Sí | Sí |
| Anular, retiros, descuentos grandes, cierre con diferencia | Sí | Con el PIN del dueño |
| Productos, inventario, reportes | Sí | No aparecen en el menú |
| Ajustes, usuarios, respaldo | Sí | No aparecen en el menú |
| Tema (Viva, Oscuro, Claro) | Sí | Sí, en su equipo |

## Pantallas

La maqueta está en `maqueta/index.html`; ábrela con doble clic. Para ver los otros temas, agrega `?tema=oscuro` o `?tema=claro` al final de la dirección. Las capturas están en `maqueta/capturas/` (`viva-`, `oscuro-` y `claro-` + número):

| | Pantalla |
|---|---|
| s1 | ¿Quién vende? |
| s2 | PIN |
| s3 | PIN incorrecto |
| s4 | Bloqueo temporal |
| s5 | Usuario conectado en la barra y botón Bloquear |
| s6 | Autorización del dueño |
| s7 | Ajustes › Usuarios |
| s8 | Activación: código de recuperación |
| d1 | Computador |

## Base de datos

La base está en `base-de-datos/`:

- **`esquema-local.json`:** cómo crece la base que ya usa la app, IndexedDB `caja-viva`, de la versión 1 a la 2.
  - Trae dos almacenes nuevos: `users` (usuarios) y `audit` (registro de actividad).
  - Agrega la configuración `auth` en `meta`.
  - Agrega quién hizo cada cosa en ventas, turnos y movimientos.
  - Incluye la migración y la tabla de permisos.
- **`datos-ejemplo.json`:** 3 personas ficticias con su PIN ya protegido, como quedaría en la base. Los PIN de prueba están anotados en el archivo.
- **`esquema-nube.sql`:** la fase futura en PostgreSQL. Agrega organización, sedes, la cuenta web del dueño, los equipos vinculados, los usuarios y el registro de actividad. Usa los mismos `id` que la base local, para que un equipo pueda subir sus datos sin convertirlos.

### Cómo se guarda el PIN

- El PIN nunca se guarda tal cual. Se guarda el resultado de PBKDF2-SHA256 con 210.000 vueltas, con una sal aleatoria por persona. El navegador lo hace con `crypto.subtle`, sin librerías.
- La sesión vive solo en memoria y se borra al cerrar la pestaña.

## Límites que hay que decir claro

- **Es una protección de mostrador, no una caja fuerte.**
  - Un PIN de 4 números evita que un cajero entre como dueño o que alguien use la caja sin permiso.
  - Pero quien tenga el equipo y sepa usar las herramientas del navegador podría leer o borrar los datos: la base local no está cifrada.
  - Por eso el diseño recomienda un PIN de 6 números para el dueño y respaldos frecuentes.
- **Los usuarios de un equipo no pasan a otro.** Eso llega con la fase en la nube, que necesita hosting y conexión y tiene costo mensual.
- Desactivar a un cajero no borra sus ventas: siguen firmadas con su nombre.

## Para construirlo (cuando se apruebe)

1. Migración de IndexedDB 1 → 2 y funciones de usuarios en `js/db.js`.
2. PIN con `crypto.subtle`, con pruebas.
3. Pantallas de bloqueo, PIN y activación.
4. Permisos por rol y autorización del dueño.
5. Firma de quién hizo cada cosa en ventas, turnos y movimientos, y el registro de actividad.
6. Ajustes › Usuarios.
7. Pruebas en el navegador:
   - entrar y salir;
   - 5 errores y el bloqueo;
   - cajero intentando anular;
   - restaurar un respaldo con usuarios;
   - dos pestañas abiertas.
8. Accesibilidad en los tres temas y revisión independiente.
