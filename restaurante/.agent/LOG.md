# Bitácora (qué se hizo y cómo se verificó)
- 2026-12-15: memoria creada con init_memory.py de la skill.
- 2026-12-15: medición inicial. pytest 52/52. Recorrido e2e: 1 fallo (limonada con stock 2 seguía ofreciéndose tras pedir 2) y 14 avisos de botones < 24 px. audit.js en /entrar: Lighthouse 99/100/96/90, error 404 de favicon.ico, sin meta description.
- 2026-12-15: arreglos con prueba primero (test_stock_se_reserva_entre_pedidos_abiertos, test_favicon_no_da_404). Ajustado test_stock_no_se_vende_dos_veces a la nueva regla (sigue probando la carrera al cobrar).
- 2026-12-15: medición final. pytest 54/54. Recorrido e2e: 11 pasos, 0 fallos, 1 aviso (enlace "#1" de 16 px de ancho en la tabla de pedidos; la celda de mesa/cliente ahora también abre el pedido). audit.js en /entrar: Lighthouse 100/100/100/100, axe 0, consola 0, desborde 0. Capturas revisadas: menú alineado entre categorías, precios en una línea.
- No verificado: Windows real, celular físico, lector de pantalla real.
