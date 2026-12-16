# Plan: App del restaurante

## Criterio de terminado
- Funciona: pytest en verde y `tests/e2e/recorrido.js` con 0 fallos (admin, cajero, mesero en celular, cocina en tablet).
- Auditoría: axe sin violaciones serias, 0 errores de consola, 0 px de desborde; Lighthouse >= 90 en páginas públicas.
- Revisado a mano: capturas de escritorio, tablet y móvil.

## Fases
- [x] 1 Esqueleto, base de datos, login y roles
- [x] 2 Menú, categorías, productos con stock y mesas
- [x] 3 Pedidos por mesa y cocina en vivo
- [x] 4 Caja: abrir, cobrar, cerrar, informe (PDF por impresión y CSV)
- [x] 5 Para llevar y domicilios
- [x] 6a Respaldos locales, uso desde celulares (QR, aviso https)
- [x] 7 Reconstrucción con la skill: skills en el repo, recorrido e2e, auditoría y arreglos
- [ ] 6b Sincronización con la nube / modo servidor (esperar a Ricardo)
- [ ] 8 Factura electrónica DIAN (cuando la app ya se use)
