// Recarga la pantalla cuando otro equipo cambia un pedido, sin interrumpir a quien está escribiendo.
(function () {
  var pendiente = false;
  function escribiendo() {
    var el = document.activeElement;
    return el && /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName);
  }
  function recargar() {
    if (escribiendo()) { pendiente = true; return; }
    var url = new URL(location.href);
    url.searchParams.delete("ok"); url.searchParams.delete("error");
    location.replace(url.toString());
  }
  document.addEventListener("focusout", function () {
    setTimeout(function () { if (pendiente && !escribiendo()) recargar(); }, 300);
  });
  var primera = true;
  var fuente = new EventSource("/eventos");
  fuente.onmessage = function () {
    if (primera) { primera = false; return; }
    recargar();
  };
  var aviso = document.createElement("div");
  aviso.className = "sin-conexion"; aviso.textContent = "Sin conexión con el servidor. Reintentando…";
  fuente.onerror = function () { document.body.appendChild(aviso); };
  fuente.onopen = function () { if (aviso.parentNode) aviso.remove(); };
})();
