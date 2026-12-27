/* =========================================================
   config-nueva-contrasena.js · Ajustes del formulario «Crea otra contraseña»

   SIMULACIÓN: compara con el código ficticio de esta pestaña
   (config-recuperar.js) y guarda la contraseña nueva, sólo como resumen,
   en este navegador (app/archivos-prueba.js). En la etapa 3 se sustituye
   por POST /cuenta/codigo, con la CURP del paso anterior: el servidor revisa
   la contraseña antes de gastar el código, cierra las demás sesiones y avisa
   por correo. Una cuenta bloqueada por identidad sigue bloqueada.
   ========================================================= */
window.FORMKIT_CONFIG = { formatos: window.APD_FORMATOS, mensajes: { fmtContrasenaMin: 'La contraseña necesita al menos {min} caracteres.' } };

/* El código pedido en esta pestaña, o null */
window.APD_RECUPERAR = () => { try { return JSON.parse(sessionStorage.getItem('apd.recuperar')); } catch (e) { return null; } };

window.FORMKIT_OPCIONES = {
  enviar(payload, { signal }) {
    const modo = new URLSearchParams(location.search).get('simular') || (window.MenuPruebas && MenuPruebas.estado().respuesta);
    return new Promise((ok, mal) => {
      const t = setTimeout(() => {
        if (modo === 'limite') return mal({ limite: true });
        if (modo === 'error') return mal(new Error('simulado'));
        const pedido = window.APD_RECUPERAR();
        APD.cargar().then(async (datos) => {
          const { codigo, contrasena } = payload.datos;
          const p = pedido && datos.solicitante.find((x) => x.curp === pedido.curp && x.estado !== 'sin_activar');
          // Un solo mensaje: no dice si falló el código, si venció o si la CURP no tiene cuenta
          if (!p || pedido.codigo !== codigo || Date.now() > pedido.vence) {
            return mal({ titulo: 'No se guardó tu contraseña', mensaje: 'El código no es correcto o ya venció. Revísalo o pide otro.',
              errores: [{ campo: 'codigo', mensaje: 'El código no es correcto o ya venció.' }] });
          }
          const P = window.APD_ARCHIVOS_PRUEBA;
          const antes = await P.cuenta(p.curp);
          await P.guardaCuenta({ curp: p.curp, id: p.id, persona: antes ? antes.persona : {}, contrasena });
          sessionStorage.removeItem('apd.recuperar');
          return ok({ ok: true });
        }).catch(mal);
      }, modo === 'lento' ? 20000 : 400);
      signal.addEventListener('abort', () => { clearTimeout(t); mal(new Error('plazo')); });
    });
  },
  alEnviar() {
    document.getElementById('formulario').hidden = true;
    document.querySelector('[data-codigo-ficticio]').hidden = true;
    const listo = document.querySelector('[data-listo]');
    listo.hidden = false;
    listo.focus();
  },
  alFallar(error, form) {
    const aviso = form.querySelector('[data-estado-envio] .aviso-texto');
    if (error && error.mensaje && aviso) aviso.replaceChildren(APD.el('span', { class: 'aviso-titulo', texto: error.titulo }), document.createTextNode(error.mensaje));
  }
};
