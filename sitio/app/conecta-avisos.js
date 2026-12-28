/* =========================================================
   conecta-avisos.js · Enciende los dos estándares en cada pantalla: acceso y errores y avisos

   window.APD_AVISOS: lo que devuelve Avisos.iniciar() (noEncontrado, revisaSiLlego, yaLoAtendio…).
   window.APD_SESION: lo que devuelve Sesion.iniciar(), si la pantalla tiene sesión abierta.
   window.APD_ESPERA: cómo se piden los datos de la pantalla (APD.cargar): con los avisos de falla, sin internet y tardanza. No
   está en las que sirven aunque no lleguen los datos ni en el examen.
   La sesión y los permisos los decide el servidor (401 y 403); aquí sólo se explican.
   ========================================================= */
(function (global) {
  'use strict';
  const pagina = global.location.pathname.split('/').pop() || 'index.html';
  const menu = document.querySelector('[data-sesion-personal]');
  const P = global.APD_PERSONAL;
  // El navegador no puede (errores-y-avisos/arranque.js ya lo dijo): no se enciende nada, para que ningún otro aviso lo quite
  if (document.getElementById('contenido').dataset.sistema === 'navegador') return;
  if (document.querySelector('[data-acceso]')) global.ACCESO = global.Acceso.iniciar();
  const avisos = global.Avisos.iniciar();
  if (!avisos) return;
  global.APD_AVISOS = avisos;

  // El menú del personal lo pinta cada pantalla al recibir sus datos; si no llegan, se pinta aquí: sin él no hay a dónde ir
  const pintaMenu = (siempre) => { if (menu && P && (siempre || !menu.childElementCount)) P.pintaSesion(menu, null, P.perfilDePantalla(pagina)); };
  if (menu) new MutationObserver(() => pintaMenu()).observe(document.getElementById('contenido'), { attributes: true, attributeFilter: ['data-sistema'] });

  /* La sesión: en las pantallas del personal, siempre; en las de la persona, si entró. Las de entrar y crear la cuenta todavía no
     tienen */
  const SIN_SESION = ['entrar.html', 'acceso-personal.html', 'cuenta.html', 'examen.html'];
  if (!SIN_SESION.includes(pagina) && (menu || APD.leeSesion())) global.APD_SESION = global.Sesion.iniciar(avisos);

  const perfil = menu && P ? P.perfilDePantalla(pagina) : '';
  const sinPermiso = perfil && !P.abrePantalla(perfil, pagina);
  if (sinPermiso) {
    document.addEventListener('DOMContentLoaded', () => {
      pintaMenu(true);
      global.APD_SESION.sinPermiso({ perfil: P.quienEs(perfil).perfil, inicio: P.seccionesDelPerfil(perfil)[0].href });
    });
  }
  const SIN_DATOS = ['index.html', 'entrar.html', 'cuenta.html', 'verificar.html', 'ayuda.html', 'ayuda-tramite.html', 'capacitacion.html', 'perfil-personal.html',
    'acceso-personal.html', 'pasos-y-requisitos.html', 'examen.html'];
  if (!sinPermiso && !SIN_DATOS.includes(pagina)) {
    global.APD_ESPERA = (trae) => avisos.cargando(() => {
      // Sólo en la versión de prueba: la falla que pide el menú, una sola vez (app/errores-prueba.js)
      const falla = global.APD_PRUEBA_CARGA;
      global.APD_PRUEBA_CARGA = null;
      return falla ? falla(trae) : trae();
    });
  }
}(window));
