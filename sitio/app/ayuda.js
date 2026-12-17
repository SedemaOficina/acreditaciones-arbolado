/* ayuda.js · «Ayuda» del personal (bloque 1B de la barra lateral, 16/12/2026): una línea por cada sección del menú del
   perfil con que entró, con el mismo nombre, enlace y orden que el menú (APD_PERSONAL.seccionesDelPerfil), y el bloque «Soporte»
   (en ayuda.html, sin datos de contacto hasta que se confirmen). */
(function () {
  'use strict';
  const global = window;
  const $ = (s, r = document) => r.querySelector(s);
  function iniciar() {
    const P = global.APD_PERSONAL;
    const perfil = P.perfilDePrueba();
    P.pintaSesion($('[data-sesion-personal]'), 'ayuda', perfil);
    const lista = $('[data-secciones]');
    // En el orden en que salen en el menú: por categoría
    const orden = P.CATEGORIAS_MENU.flatMap(([, claves]) => claves);
    P.seccionesDelPerfil(perfil).sort((x, y) => orden.indexOf(x.clave) - orden.indexOf(y.clave)).forEach((s) => {
      const dt = document.createElement('dt');
      dt.className = 'ayuda-seccion';
      const a = document.createElement('a');
      a.href = s.href;
      a.textContent = s.texto;
      dt.append(a);
      const dd = document.createElement('dd');
      dd.className = 'ayuda-descripcion';
      dd.textContent = P.descripcionDe(s.clave, perfil);
      lista.append(dt, dd);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
}());
