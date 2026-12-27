/* =========================================================
   arranque.js · El primer programa de cada página: comprueba que el navegador pueda con los demás

   Escrito como se escribía hace diez años (sin const, flechas ni plantillas) para que lo entienda un navegador viejo, que
   se detiene al leer los otros archivos y dejaba «Cargando…» sin fin. Si no puede, pone la página «Este navegador no puede
   abrir el sistema» (caso 7 de las páginas de error, visto bueno de Liber del 27/12/2026). Con JavaScript apagado, la misma
   página sale del <noscript> que pone herramientas/construir-sitio.mjs.
   ========================================================= */
(function () {
  'use strict';
  var personal = function () { return Boolean(document.querySelector('[data-sesion-personal]')); };
  function pinta(titulo, texto, reintenta) {
    var main = document.getElementById('contenido');
    if (!main || main.getAttribute('data-sistema')) return;
    var usted = personal();
    var sede = document.querySelector('meta[name="apd-sede"]');
    var correo = document.querySelector('meta[name="apd-soporte"]');
    var pon = function (padre, etiqueta, clase, contenido) {
      var e = document.createElement(etiqueta);
      if (clase) e.className = clase;
      if (contenido) e.appendChild(document.createTextNode(contenido));
      padre.appendChild(e);
      return e;
    };
    while (main.firstChild) main.removeChild(main.firstChild);
    main.setAttribute('data-sistema', reintenta ? 'falla' : 'navegador');
    var hoja = pon(main, 'section', 'sis sis-hoja');
    pon(hoja, 'div', 'sis-imagen').setAttribute('aria-hidden', 'true');
    var lado = pon(hoja, 'div', 'sis-lado');
    pon(lado, 'h2', 'titulo-paso', titulo);
    pon(lado, 'p', 'sis-texto', texto);
    if (reintenta) {
      var b = pon(pon(lado, 'div', 'sis-acciones'), 'button', 'btn btn-primario', reintenta);
      b.type = 'button';
      b.onclick = function () { location.reload(); };
    }
    var aviso = pon(pon(lado, 'div', 'aviso'), 'div', 'aviso-texto');
    pon(aviso, 'strong', 'aviso-titulo', usted ? '¿Sigue el problema?' : '¿Necesitas ayuda?');
    pon(aviso, 'p', '', usted ? 'Escriba a ' + (correo ? correo.content : 'soporte') + '.' : 'Ve al ' + (sede ? sede.content : 'Vivero Nezahualcóyotl') + '.');
  }
  var puede = 'noModule' in document.createElement('script') && window.Promise && Promise.allSettled && window.HTMLDialogElement
    && Element.prototype.replaceChildren && window.fetch && window.URLSearchParams;
  function viejo() {
    pinta('Este navegador no puede abrir el sistema', personal() ? 'Actualícelo o use Chrome, Edge, Firefox o Safari al día.'
      : 'Actualízalo, o entra desde otro teléfono o computadora con Chrome, Edge, Firefox o Safari al día.');
  }
  if (!puede) { viejo(); return; }
  // En la versión de prueba, el menú puede pedir ver esta página (app/errores-prueba.js)
  window.addEventListener('sistema:navegador-viejo', viejo);
  // El navegador puede, pero los programas de la página no llegaron completos
  window.addEventListener('load', function () {
    if (window.APD && window.SISTEMA) return;
    pinta(personal() ? 'El sistema falló' : 'Algo falló de nuestro lado', personal() ? 'Espere un minuto e intente de nuevo.' : 'Espera un minuto e intenta de nuevo.',
      'Intentar de nuevo');
  });
}());
