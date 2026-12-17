# BRIEF — Caja Viva POS

## Lo que dijo Ricardo (17-dic-2026)
- Le gustó la demo Caja Viva y quiere terminarla.
- Enfoque elegido (Puerta 1): **app real sin servidor**. Funciona en el navegador y sin internet, se puede instalar y guarda los datos en el equipo.
- Negocio: **cualquier tienda** (categorías, impuestos y datos del negocio configurables).
- Estilo: **oscuro con vidrio** (glassmorphism, paleta oscura ejecutiva).

## Supuestos
- Colombia por defecto: pesos (COP), IVA 19 %, 5 % y exento, precios con IVA incluido (configurable).
- Un solo equipo y un solo usuario por caja (sin login); los respaldos se exportan e importan en JSON.
- Debe abrir con doble clic (scripts clásicos, no módulos) y además funcionar como app instalable en un hosting.
- Recibo imprimible en papel de 80 mm.
- Sin cobros con tarjeta integrados: el método de pago solo se registra.
