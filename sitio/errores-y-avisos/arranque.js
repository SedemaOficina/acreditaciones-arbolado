/* arranque.js · El primer guion de la página: comprueba que el navegador pueda con los demás. Se copia y no se edita.
   Escrito a la antigua (sin const ni flechas) para que lo entienda un navegador viejo, que si no se queda en «Cargando…».
   Va así: <script id="arranque" src="arranque.js" data-trato="tu" data-ayuda="Escribe a soporte@ejemplo.local."></script>
   Con JavaScript apagado sale el <noscript> de la página (modelo en ejemplo/index.html) y sin-js.css. */
(function () {
  'use strict';
  var yo = document.getElementById('arranque'), usted = yo.getAttribute('data-trato') === 'usted', ayuda = yo.getAttribute('data-ayuda') || '';
  function pon(padre, etiqueta, clase, texto) {
    var e = document.createElement(etiqueta);
    if (clase) e.className = clase;
    if (texto) e.appendChild(document.createTextNode(texto));
    padre.appendChild(e); return e;
  }
  function pinta(titulo, texto, reintenta) {
    var main = document.getElementById('contenido');
    if (!main || main.getAttribute('data-sistema')) return;
    main.setAttribute('data-sistema', reintenta ? 'falla' : 'navegador');
    var hoja = pon(main, 'section', 'sis sis-hoja');
    pon(hoja, 'div', 'sis-imagen').setAttribute('aria-hidden', 'true');
    var lado = pon(hoja, 'div', 'sis-lado');
    pon(lado, 'h2', 'titulo-paso', titulo); pon(lado, 'p', 'sis-texto', texto);
    if (reintenta) { var b = pon(pon(lado, 'div', 'sis-acciones'), 'button', 'btn btn-primario', 'Intentar de nuevo'); b.type = 'button'; b.onclick = function () { location.reload(); }; }
    if (!ayuda) return;
    var a = pon(pon(lado, 'div', 'aviso'), 'div', 'aviso-texto');
    pon(a, 'strong', 'aviso-titulo', usted ? '¿Sigue el problema?' : '¿Necesitas ayuda?'); pon(a, 'p', '', ayuda);
  }
  function viejo() {
    pinta('Este navegador no puede abrir el sistema', usted ? 'Actualícelo o use Chrome, Edge, Firefox o Safari al día.' : 'Actualízalo, o entra desde otro teléfono o computadora con Chrome, Edge, Firefox o Safari al día.');
  }
  function listo(hace) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hace); else hace(); }
  window.ARRANQUE_VIEJO = viejo; // para verla desde el menú de pruebas
  var puede = 'noModule' in document.createElement('script') && window.Promise && Promise.allSettled && window.HTMLDialogElement && Element.prototype.replaceChildren && window.fetch && window.URLSearchParams;
  if (!puede) { listo(viejo); return; }
  /* El navegador puede, pero los guiones de la página no llegaron completos. */
  window.addEventListener('load', function () {
    if (window.Avisos && window.Avisos.listo) return;
    pinta(usted ? 'El sistema falló' : 'Algo falló de nuestro lado', usted ? 'Espere un minuto e intente de nuevo.' : 'Espera un minuto e intenta de nuevo.', true);
  });
}());
