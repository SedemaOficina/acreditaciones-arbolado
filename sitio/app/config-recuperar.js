/* =========================================================
   config-recuperar.js · Ajustes del formulario «Recupera tu contraseña»

   SIMULACIÓN: no se manda ningún correo. El código ficticio se guarda en
   esta pestaña (sessionStorage) y «Crea otra contraseña» lo enseña. En la
   etapa 3 se sustituye por POST /cuenta/olvide: el servidor manda el código
   (6 números, 15 minutos, guardado sólo como huella) y responde siempre lo
   mismo, exista o no la cuenta.
   ========================================================= */
window.FORMKIT_CONFIG = {};

window.FORMKIT_OPCIONES = {
  enviar(payload, { signal }) {
    const modo = new URLSearchParams(location.search).get('simular') || (window.MenuPruebas && MenuPruebas.estado().respuesta);
    return new Promise((ok, mal) => {
      const t = setTimeout(() => {
        if (modo === 'limite') return mal({ limite: true });
        if (modo === 'error') return mal(new Error('simulado'));
        const codigo = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
        try {
          sessionStorage.setItem('apd.recuperar', JSON.stringify({ curp: payload.datos.curp, codigo, vence: Date.now() + 15 * 60000 }));
        } catch (e) { return mal({ titulo: 'No se pudo pedir el código', mensaje: APD.textoNoGuardo('el código de prueba') }); }
        return ok({ ok: true });
      }, modo === 'lento' ? 20000 : 400);
      signal.addEventListener('abort', () => { clearTimeout(t); mal(new Error('plazo')); });
    });
  },
  alEnviar() { location.href = 'nueva-contrasena.html'; },
  alFallar(error, form) {
    const aviso = form.querySelector('[data-estado-envio] .aviso-texto');
    if (error && error.mensaje && aviso) aviso.replaceChildren(APD.el('span', { class: 'aviso-titulo', texto: error.titulo }), document.createTextNode(error.mensaje));
  }
};
