/* Caja Viva · ajustes por defecto y datos de demostración (se cargan solo si el usuario lo pide o la base está vacía). */
(function (root) {
  "use strict";
  root.CV_DEFAULTS = {
    business: { name: "Mi tienda", nit: "", address: "", phone: "", footer: "¡Gracias por tu compra!" },
    locale: "es-CO", currency: "COP", decimals: 0, timezone: "America/Bogota",
    pricesIncludeTax: true, taxRates: [0, 5, 19], defaultTax: 19,
    allowNegativeStock: false, receiptPrefix: "CV-", lastNumber: 0,
    methods: { cash: "Efectivo", card: "Tarjeta", transfer: "Transferencia" }
  };

  const C = [
    ["bebidas", "Bebidas", "#6cc8ff"], ["panaderia", "Panadería", "#ffc857"], ["despensa", "Despensa", "#c9a7ff"],
    ["lacteos", "Lácteos", "#f2f4ff"], ["snacks", "Snacks", "#ff9e7a"], ["aseo", "Aseo", "#3ddc97"]
  ];
  // [nombre, categoría, precio, costo, stock, mínimo, IVA, código]
  const P = [
    ["Gaseosa 400 ml", "bebidas", 3500, 2100, 48, 24, 19, "7702004003508"], ["Agua 600 ml", "bebidas", 2500, 1200, 60, 24, 19, "7702004001207"],
    ["Jugo de naranja 1 L", "bebidas", 7900, 5200, 14, 8, 19, "7702004007905"], ["Café tinto", "bebidas", 2000, 600, 0, 0, 0, "CAFE01", false],
    ["Pan tajado", "panaderia", 6500, 4300, 18, 10, 0, "7702011065001"], ["Pan de bono", "panaderia", 2500, 1100, 30, 15, 0, "PANB01"],
    ["Croissant", "panaderia", 4500, 2200, 6, 10, 0, "CROI01"], ["Arroz 1 kg", "despensa", 4900, 3700, 40, 15, 0, "7702511000017"],
    ["Aceite 1 L", "despensa", 12900, 9800, 12, 6, 5, "7702535011129"], ["Huevos x 12", "despensa", 9800, 7600, 20, 10, 0, "HUEV12"],
    ["Leche entera 1 L", "lacteos", 4500, 3500, 36, 18, 0, "7702001045001"], ["Queso campesino 250 g", "lacteos", 8900, 6300, 9, 6, 0, "QUES25"],
    ["Yogur 200 g", "lacteos", 2900, 1800, 4, 12, 19, "7702001029002"], ["Papas 45 g", "snacks", 2800, 1600, 42, 20, 19, "7702189002801"],
    ["Chocolatina", "snacks", 2200, 1300, 3, 15, 19, "7702007022007"], ["Galletas x 6", "snacks", 4200, 2700, 25, 10, 19, "7702025042004"],
    ["Jabón de loza 500 g", "aseo", 6200, 4300, 15, 6, 19, "7702191062002"], ["Papel higiénico x 4", "aseo", 8900, 6400, 11, 8, 19, "7702026089004"]
  ];
  root.CV_DEMO = function () {
    const categories = C.map(([id, name, color], i) => ({ id, name, color, order: i }));
    const products = P.map((p, i) => ({
      id: "p" + (i + 1), name: p[0], categoryId: p[1], price: p[2], cost: p[3], stock: p[4], minStock: p[5],
      taxRate: p[6], code: p[7], trackStock: p[8] !== false, active: true, createdAt: Date.now()
    }));
    return { categories, products };
  };
})(window);
