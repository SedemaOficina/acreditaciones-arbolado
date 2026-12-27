/* =========================================================
   config-acceso-personal.js · Ajustes del formulario «Acceso para personal»

   SIMULACIÓN: acepta los usuarios ficticios de cada perfil (APD_PERSONAL.PERFILES) con la contraseña común de prueba y abre
   el inicio de su perfil. No protege nada. En la etapa 3 la cuenta y la contraseña las comprueba el SIA (esquema «acceso»,
   P27), que también dice el perfil: nunca viaja en la dirección.
   ========================================================= */
window.FORMKIT_CONFIG = {};

(function () {
  'use strict';
  // Dónde empieza cada perfil: el mismo inicio que en el menú de pruebas
  const INICIO = { revision_cotejo: 'revision.html', administracion: 'revision.html?perfil=administracion', capacitacion: 'grupos.html?perfil=capacitacion',
    instructor: 'mis-grupos.html', directivo: 'acreditaciones.html?perfil=directivo', facturacion: 'facturacion.html' };
  let destino = '';

  window.FORMKIT_OPCIONES = {
    enviar(payload, { signal }) {
      const modo = new URLSearchParams(location.search).get('simular') || (window.MenuPruebas && MenuPruebas.estado().respuesta);
      return new Promise((ok, mal) => {
        const t = setTimeout(() => {
          if (modo === 'limite') return mal({ limite: true });
          if (modo === 'error') return mal(new Error('simulado'));
          const { usuario, contrasena } = payload.datos;
          const quien = String(usuario || '').trim().toLowerCase();
          const perfil = Object.keys(INICIO).find((p) => APD_PERSONAL.PERFILES[p].usuario === quien);
          // El mensaje nunca dice cuál de los dos datos falló
          if (!perfil || contrasena !== APD.CONTRASENA_FICTICIA) return mal({ titulo: 'No pudo entrar', mensaje: 'El usuario o la contraseña no coinciden. Revise ambos e intente de nuevo.' });
          destino = INICIO[perfil];
          return ok({ ok: true });
        }, modo === 'lento' ? 20000 : 400);
        signal.addEventListener('abort', () => { clearTimeout(t); mal(new Error('plazo')); });
      });
    },
    alEnviar() { location.href = destino; },
    alFallar(error, form) {
      const aviso = form.querySelector('[data-estado-envio] .aviso-texto');
      if (!(error && error.mensaje && aviso)) return;
      aviso.replaceChildren(APD.el('span', { class: 'aviso-titulo', texto: error.titulo }), document.createTextNode(error.mensaje));
    }
  };
}());
