# Plan — Caja Viva POS

## "Terminado" significa
1. Datos persistentes en IndexedDB: productos, categorías, ventas, movimientos de inventario, turnos de caja y ajustes.
2. Productos: crear, editar, desactivar, buscar; código/SKU y lector de código de barras (escribir + Enter).
3. Venta: carrito, descuento por venta, impuestos por producto, métodos de pago (efectivo, tarjeta, transferencia), cambio, número consecutivo, recibo imprimible de 80 mm, anulación que devuelve el stock.
4. Inventario: entradas, ajustes con motivo, historial y alertas de stock bajo.
5. Caja: apertura con base, cierre con efectivo esperado y contado, diferencia e historial.
6. Reportes por rango de fechas: ventas, utilidad, por hora, por método de pago y productos más vendidos; exportar CSV.
7. Ajustes: datos del negocio, impuestos, pie del recibo, respaldo e importación, borrado y datos de demostración.
8. App instalable y offline (manifest + service worker); atajos de teclado.
9. Computador y celular, AA de accesibilidad, 0 errores.
10. Pruebas: unitarias de la lógica (node --test), e2e (Playwright), audit.js, break-ui y revisión independiente.

## Arquitectura
- index.html (estructura) · css/app.css · js/logic.js (funciones puras, probadas) · js/db.js (IndexedDB) · js/app.js (interfaz) · sw.js · manifest.webmanifest · icons/
