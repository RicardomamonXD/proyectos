# Login · diseño

> **Construido el 18-dic-2026.** Este diseño ya está en la app (`js/auth.js`, `js/auth-core.js`). Cambios frente al diseño: la contraseña usa 310.000 vueltas y el PIN 100.000, para que entrar no tarde en celulares sencillos. Las tablas de la nube (`esquema-nube.sql`) siguen siendo solo diseño.

El dueño entra con **contraseña** y los cajeros con **PIN** de 4 números.

Esta carpeta guarda el diseño aprobado del login (maqueta, base de datos y fase en la nube). La app no carga estos archivos.

**Decisiones aprobadas por Ricardo (18-dic-2026):**
- Funciona local ahora y queda preparado para la nube después.
- Hay dos roles: dueño y cajeros.
- Cada persona entra eligiendo su nombre.
- El dueño escribe una contraseña y los cajeros un PIN (cambio pedido el 18-dic-2026).

## Cómo funciona

1. **El login es opcional.** Una tienda de una sola persona sigue abriendo la app como hoy. El dueño lo activa en Ajustes › Usuarios.
2. **Activación, una sola vez, en 3 pasos:**
   - Nombre y contraseña del dueño: mínimo 8 caracteres, escrita dos veces. Se rechazan las claves muy comunes.
   - Código de recuperación de 16 caracteres, que se muestra una sola vez.
   - Agregar cajeros con su PIN. Este paso se puede saltar.
3. **Entrada:** la pantalla «¿Quién vende?» muestra los usuarios.
   - El cajero toca su nombre y escribe su PIN en un teclado grande. La app entra sola al completar los números, sin botón de confirmar.
   - El dueño toca su nombre, escribe su contraseña con el teclado normal y toca «Entrar» o pulsa Enter. Un ojo permite ver lo que escribe.
4. **Bloqueo:** la app se bloquea con el candado de la barra, después de 5 minutos sin uso (se puede elegir 1, 5, 15 o 30), o al recargar o cerrar la pestaña. Si hay una venta a medias, no se pierde: queda guardada y la retoma quien entre.
5. **Intentos fallidos:** después de 5 intentos incorrectos de PIN o de contraseña, ese usuario espera 1 minuto. Cada nuevo bloqueo dura el doble, hasta 15 minutos. Los demás usuarios pueden entrar mientras tanto. La app avisa cuántos intentos quedan desde el tercer error.
6. **Olvidé mi clave:**
   - **Cajero:** el dueño le pone uno nuevo desde Usuarios.
   - **Dueño:** usa el código de recuperación para poner una contraseña nueva. Si también lo perdió, la única salida es restaurar un respaldo o borrar los datos. La app no tiene una puerta trasera.
7. **Autorización del dueño:** algunas acciones del cajero piden la contraseña del dueño en el mismo equipo, sin cerrar la sesión del cajero:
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
| Anular, retiros, descuentos grandes, cierre con diferencia | Sí | Con la contraseña del dueño |
| Productos, inventario, reportes | Sí | No aparecen en el menú |
| Ajustes, usuarios, respaldo | Sí | No aparecen en el menú |
| Tema (Viva, Oscuro, Claro) | Sí | Sí, en su equipo |

## Pantallas

La maqueta está en `maqueta/index.html`; ábrela con doble clic. Para ver los otros temas, agrega `?tema=oscuro` o `?tema=claro` al final de la dirección. Las capturas están en `maqueta/capturas/` (`viva-`, `oscuro-` y `claro-` + número):

| | Pantalla |
|---|---|
| p01 | ¿Quién vende? |
| p02 | Contraseña del dueño |
| p03 | PIN del cajero |
| p04 | PIN incorrecto |
| p05 | Bloqueo temporal |
| p06 | Usuario conectado en la barra y botón Bloquear |
| p07 | Autorización del dueño con su contraseña |
| p08 | Ajustes › Usuarios |
| p09 | Activación: cuenta del dueño |
| p10 | Activación: código de recuperación |
| p11 | Computador |

## Base de datos

La base está en `base-de-datos/`:

- **`esquema-local.json`:** cómo crece la base que ya usa la app, IndexedDB `caja-viva`, de la versión 1 a la 2.
  - Trae dos almacenes nuevos: `users` (usuarios) y `audit` (registro de actividad).
  - Agrega la configuración `auth` en `meta`.
  - Agrega quién hizo cada cosa en ventas, turnos y movimientos.
  - Incluye la migración y la tabla de permisos.
- **`datos-ejemplo.json`:** 3 personas ficticias con su clave ya protegida, como quedaría en la base. Las claves de prueba están anotadas en el archivo.
- **`esquema-nube.sql`:** la fase futura en PostgreSQL. Agrega organización, sedes, la cuenta web del dueño, los equipos vinculados, los usuarios y el registro de actividad. Usa los mismos `id` que la base local, para que un equipo pueda subir sus datos sin convertirlos.

### Cómo se guardan la contraseña y el PIN

- Ninguna clave se guarda tal cual. Se guarda el resultado de PBKDF2-SHA256 con una sal aleatoria por persona: 310.000 vueltas para la contraseña y 100.000 para el PIN. El navegador lo hace con `crypto.subtle`, sin librerías.
- La sesión vive solo en memoria y se borra al cerrar la pestaña.

## Límites que hay que decir claro

- **Es una protección de mostrador, no una caja fuerte.**
  - La contraseña del dueño es mucho más difícil de adivinar que un PIN, así que un cajero no puede entrar como dueño probando números.
  - El PIN de 4 números del cajero evita que alguien use la caja sin permiso, pero es fácil de adivinar.
  - Pero quien tenga el equipo y sepa usar las herramientas del navegador podría leer o borrar los datos: la base local no está cifrada.
  - Por eso la contraseña del dueño importa y los respaldos frecuentes también.
- **Los usuarios de un equipo no pasan a otro.** Eso llega con la fase en la nube, que necesita hosting y conexión y tiene costo mensual.
- Desactivar a un cajero no borra sus ventas: siguen firmadas con su nombre.

## Para construirlo (cuando se apruebe)

1. Migración de IndexedDB 1 → 2 y funciones de usuarios en `js/db.js`.
2. Contraseña y PIN con `crypto.subtle`, con pruebas.
3. Pantallas de bloqueo, PIN, contraseña y activación.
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
