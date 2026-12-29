/* sesion.js · Estándar de acceso del SIA (SEDEMA) · v1.1
   Los casos de la sesión dentro del sistema: por cerrarse · terminó sin nada a medias · terminó con algo a medias · el
   perfil no abre esta sección. Va en las páginas de adentro; en la de entrada va acceso.js. Se copia y NO se edita.
   Lee el mismo acceso.config.js. Necesita formularios 1.10.1 y errores-y-avisos 1.0. Reglas y contrato: ESTANDAR.md.
   El servidor decide cuánto queda y quién entra; aquí solo se explica. */
(function (global) {
  'use strict';
  const TEXTOS = {
    tu: {
      porCerrar: 'Tu sesión está por cerrarse', cierraEn: 'Se cierra en ', maximo: 'Dura {horas} horas como máximo: envía o guarda lo que tengas a medias.', sigue: 'Seguir aquí', entendido: 'Entendido', cerrar: 'Cerrar sesión',
      termino: ['Tu sesión terminó', 'Lo que escribiste sigue aquí. Escribe tu contraseña para continuar.'], salir: 'Salir', continuar: 'Entrar y continuar',
      falta: 'Escribe tu contraseña.', noCoincide: 'La contraseña no coincide. Intenta de nuevo.', muchos: 'Demasiados intentos. Espera unos minutos e intenta de nuevo.', ocupado: 'No se pudo comprobar. Intenta de nuevo.',
      permiso: ['Tu perfil no abre esta sección', 'Si la necesitas, pide el acceso a la administración del sistema.'], perfil: 'Tu perfil', inicio: 'Ir al inicio'
    },
    usted: {
      porCerrar: 'Su sesión está por cerrarse', cierraEn: 'Se cierra en ', maximo: 'Dura {horas} horas como máximo: guarde lo que tenga a medias.', sigue: 'Seguir aquí', entendido: 'Entendido', cerrar: 'Cerrar sesión',
      termino: ['Su sesión terminó', 'Lo que escribió sigue aquí. Escriba su contraseña para continuar.'], salir: 'Salir', continuar: 'Entrar y continuar',
      falta: 'Escriba su contraseña.', noCoincide: 'La contraseña no coincide. Intente de nuevo.', muchos: 'Demasiados intentos. Espere unos minutos e intente de nuevo.', ocupado: 'No se pudo comprobar. Intente de nuevo.',
      permiso: ['Su perfil no abre esta sección', 'Si la necesita, pida el acceso a la administración del sistema.'], perfil: 'Su perfil', inicio: 'Ir al inicio'
    }
  };
  const ROTULOS = { correo: 'Correo', curp: 'CURP', usuario: 'Usuario' };
  const CAMPOS = { correo: { type: 'email', maxlength: 254, autocapitalize: 'off' }, curp: { type: 'text', maxlength: 24 }, usuario: { type: 'text', maxlength: 80, autocapitalize: 'none' } };
  const BASE = { trato: 'tu', cuenta: 'correo', api: '/acceso', inicio: './', pagina: 'acceso.html', servidor: null, sesion: { avisoMinutos: 2, maximoHoras: 12, anotaSegundos: 60, reintentaSegundos: 10, aparte: false }, textosSesion: {} };

  /* La CURP va casi toda tapada: quien pase frente al equipo no la lee. */
  const tapada = (tipo, cuenta) => (tipo === 'curp' ? `${cuenta.slice(0, 4)}${'•'.repeat(Math.max(0, cuenta.length - 6))}${cuenta.slice(-2)}` : cuenta);
  const cuantoFalta = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  function conexion(api) {
    return async (ruta, datos, { metodo = 'POST', signal } = {}) => {
      const r = await fetch(`${api}/${ruta}`, { method: metodo, credentials: 'same-origin', cache: 'no-store', signal, ...(datos ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) } : {}) });
      const cuerpo = await r.json().catch(() => ({})) || {};
      if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { respuesta: r.status, mensaje: cuerpo.mensaje });
      return cuerpo;
    };
  }

  /* avisos: lo que devolvió Avisos.iniciar() */
  function iniciar(avisos, propia = global.ACCESO_CONFIG || {}) {
    const K = global.FormKit;
    if (!K || !avisos) { console.error('Sesión: faltan el núcleo de formularios o Avisos.iniciar().'); return null; }
    const c = { ...BASE, ...propia, sesion: { ...BASE.sesion, ...propia.sesion } }, S = c.sesion;
    if (!TEXTOS[c.trato] || !ROTULOS[c.cuenta]) { console.error('Sesión: revise «trato» y «cuenta» en acceso.config.js.'); return null; }
    const T = { ...TEXTOS[c.trato], ...c.textosSesion }, { el, boton, acciones } = global.Avisos.piezas, servidor = c.servidor || conexion(c.api);
    const ahora = () => Date.now(), avisa = S.avisoMinutos * 60000;
    let cuenta = '', hasta = 0, maximo = false, anotada = 0, avisado = false, preguntando = null, preguntada = 0, usada = false, salio = false;

    const cual = () => { const v = avisos.abierta(); return v ? v.dataset.ventana : ''; };
    /* Al irse por la sesión no se pregunta «¿Seguro que quieres salir?»: ya terminó o la persona lo decidió. */
    global.addEventListener('beforeunload', (e) => { if (salio) e.stopImmediatePropagation(); }, true);
    const ve = (a) => { salio = true; global.location.assign(a); };
    const deEntrada = (motivo) => `${c.pagina}?${motivo ? `aviso=${motivo}&` : ''}volver=${encodeURIComponent(global.location.pathname + global.location.search + global.location.hash)}`;
    const cierraYSale = () => Promise.resolve().then(() => servidor('salir', {})).catch(() => { /* la sesión vence sola */ }).then(() => ve(c.pagina));

    function anota(r) {
      if (cuenta && r.cuenta && r.cuenta !== cuenta) return false; // en otra pestaña entró otra persona: esto no es suyo
      cuenta = cuenta || r.cuenta || ''; hasta = ahora() + r.quedaSegundos * 1000; maximo = Boolean(r.maximo); return true;
    }
    /* Pregunta cuánto queda (GET, no cuenta como uso) o anota que se usó (POST). */
    async function pregunta(metodo = 'GET') {
      if (preguntando) { if (metodo === 'GET') return; await preguntando; }
      let ya; preguntando = new Promise((ok) => { ya = ok; }); preguntada = ahora();
      try { const r = await servidor('sesion', metodo === 'GET' ? null : {}, { metodo, signal: AbortSignal.timeout ? AbortSignal.timeout(10000) : undefined }); if (!anota(r)) termina(); else if (cual() === 'sesion-fin') avisos.cierraVentana(); } catch (e) {
        if (e && e.respuesta === 401) { hasta = Math.min(hasta, ahora()); termina(); } /* sin red: manda la última cuenta conocida */
      } finally { preguntando = null; preguntada = ahora(); ya(); revisa(); }
    }
    /* Escribir, tocar o elegir un archivo es uso; se anota una vez por minuto cuando mucho. */
    function usa(e) {
      if (S.aparte || !hasta || cual().startsWith('sesion-') || (e.target.closest && e.target.closest('[data-menu-de-pruebas]'))) return;
      usada = true; anotaUso();
    }
    function anotaUso() { if (usada && hasta > ahora() && ahora() - anotada >= S.anotaSegundos * 1000) { usada = false; anotada = ahora(); pregunta('POST'); } }
    for (const tipo of ['pointerdown', 'keydown', 'input', 'change']) document.addEventListener(tipo, usa, { capture: true, passive: true });

    function porCerrar() {
      const sigue = () => { avisos.cierraVentana(); if (maximo) avisado = true; else { anotada = ahora(); pregunta('POST'); } };
      avisos.ventana('sesion-aviso', { titulo: T.porCerrar, cierra: sigue, hacer: [[maximo ? T.entendido : T.sigue, sigue], [T.cerrar, cierraYSale]],
        cuerpo: [el('p', {}, T.cierraEn, el('strong', { class: 'sis-reloj', 'data-reloj': true }, cuantoFalta(hasta - ahora())), maximo ? `. ${K.utilidades.plantilla(T.maximo, { horas: S.maximoHoras })}` : '.')] });
    }
    /* Terminó. Sin nada a medias se va a la entrada, que dice por qué y regresa aquí. Con algo a medias la pantalla se tapa y
       se vuelve a entrar ahí mismo, sin perder lo escrito. Llámese también cuando un envío conteste 401.
       Si el servidor nunca alcanzó a decir de quién es la sesión, se pide también la cuenta. */
    function termina() {
      if (S.aparte || salio || cual() === 'sesion-fin') return;
      hasta = Math.min(hasta, ahora());
      if (!avisos.hayAlgoAMedias()) { ve(deEntrada(cuenta ? 'sesion' : '')); return; }
      const [titulo, texto] = T.termino, clave = el('input', { class: 'control', id: 'sesion-contrasena', name: 'contrasena', type: 'password', maxlength: 128, autocomplete: 'current-password' });
      const quien = cuenta ? null : el('input', { class: 'control', id: 'sesion-cuenta', name: c.cuenta, autocomplete: 'username', ...CAMPOS[c.cuenta] });
      const icono = global.Avisos.piezas.icono('error');
      const forma = el('form', { action: '#', method: 'post', novalidate: true, 'data-formkit': 'manual' },
        el('p', { class: 'aviso aviso-bloqueo estado-envio', 'data-estado-envio': true, role: 'alert', tabindex: '-1', hidden: true }, icono, el('span', { class: 'aviso-texto' })),
        quien ? el('div', { class: 'campo', 'data-campo': c.cuenta, 'data-requerido': true, 'data-sensible': true, 'data-formato': c.cuenta === 'usuario' ? null : c.cuenta, 'data-uso': 'Encontrar la cuenta.', 'data-finalidad': 'Identificar la cuenta.' },
          el('label', { class: 'etiqueta', for: 'sesion-cuenta' }, ROTULOS[c.cuenta]), quien) : null,
        el('div', { class: 'campo', 'data-campo': 'contrasena', 'data-requerido': true, 'data-sensible': true, 'data-mensaje': T.falta, 'data-uso': 'Comprobar el acceso; no se guarda.', 'data-finalidad': 'Proteger la cuenta.' },
          el('label', { class: 'etiqueta', for: 'sesion-contrasena' }, 'Contraseña'), clave),
        el('div', { class: 'sis-acciones' }, el('button', { type: 'submit', class: 'btn btn-primario', 'data-accion': 'enviar' }, T.continuar), boton(T.salir, cierraYSale, 'btn-secundario')));
      avisos.ventana('sesion-fin', { tapa: true, titulo, cuerpo: [el('p', {}, texto), quien ? null : el('p', { 'data-cuenta': true }, el('span', { class: 'texto-gris' }, ROTULOS[c.cuenta]), el('br'), el('strong', {}, tapada(c.cuenta, cuenta))), forma] });
      const rechazo = (campo, mensaje) => Object.assign(new Error(mensaje), { errores: [campo ? { campo, mensaje } : { mensaje }] });
      /* Con uno o dos campos no hace falta el resumen de errores: el error va junto al campo y el cursor se queda ahí. */
      const alCampo = () => { const r = forma.querySelector('.resumen-errores'); if (r) { r.remove(); (forma.querySelector('[aria-invalid="true"]') || clave).focus(); } };
      forma.addEventListener('submit', () => setTimeout(alCampo, 0));
      K.iniciar(forma, {
        alFallar: alCampo,
        enviar: async (p, o) => {
          let r;
          forma.querySelector('[type="submit"]').focus(); // con Intro el foco seguía en el campo y, al salir de él, se borraba el rechazo
          try { r = await servidor('entrar', { [c.cuenta]: cuenta || p.datos[c.cuenta], contrasena: p.datos.contrasena }, o); } catch (e) {
            if (o && o.signal && o.signal.aborted) throw e;
            const propio = e && (e.mensaje || ((e.errores || [])[0] || {}).mensaje), n = e && e.respuesta;
            throw n === 401 || n === 422 || (propio && !n) ? rechazo('contrasena', propio || T.noCoincide) : rechazo('', propio || (n === 429 ? T.muchos : T.ocupado));
          }
          if (r.temporal) forma.reset(); // hay que crear una propia: eso se hace en la entrada
          return r;
        },
        alEnviar: (r) => { if (r.temporal) { ve(deEntrada('')); return; } avisado = false; anotada = ahora(); hasta = ahora() + avisa + 60000; avisos.cierraVentana(); pregunta(); if (c.sesion.alVolver) c.sesion.alVolver(r); }
      });
      (quien || clave).focus();
    }

    function revisa() {
      if (S.aparte || salio) return;
      if (!hasta) { if (!preguntando && cual() !== 'sesion-fin' && ahora() - preguntada > S.reintentaSegundos * 1000) pregunta('POST'); return; } // la primera petición falló: se repite hasta saber cuánto queda
      const queda = hasta - ahora(), v = cual();
      if (v === 'sesion-fin') return;
      if (queda > avisa) { if (v === 'sesion-aviso') avisos.cierraVentana(); anotaUso(); return; }
      /* Antes de avisar o de dar por terminada se pregunta: pudo usarse en otra pestaña. */
      if (!preguntando && ahora() - preguntada > (queda <= 0 ? 2000 : avisa / 2)) { pregunta(); return; }
      if (preguntando) return;
      if (queda <= 0) termina(); else if (v === 'sesion-aviso') avisos.abierta().querySelector('[data-reloj]').textContent = cuantoFalta(queda); else if (!v && !(maximo && avisado)) porCerrar();
    }
    /* El perfil de quien entró no abre esta pantalla (el servidor contesta 403). { perfil, inicio } */
    function sinPermiso({ perfil = '', inicio = c.inicio } = {}) {
      const [titulo, texto] = T.permiso;
      avisos.pagina('permiso', { icono: 'info', titulo, texto, dato: perfil ? [T.perfil, perfil] : null, hacer: [[T.inicio, inicio]] });
    }

    document.addEventListener('avisos:sin-sesion', termina);
    /* Al volver a la pestaña se pregunta: pudo cerrarse o abrirse la sesión en otra. */
    const vuelve = () => { if (!document.hidden && !S.aparte && !salio && ahora() - preguntada > 2000) pregunta(); };
    document.addEventListener('visibilitychange', vuelve); global.addEventListener('focus', vuelve);
    const reloj = setInterval(revisa, 1000);
    /* Abrir la pantalla ya es uso. */
    anotada = ahora(); const lista = S.aparte ? Promise.resolve() : pregunta('POST');
    return { termina, sinPermiso, pregunta, cierra: cierraYSale, lista, textos: T, configuracion: c, para: () => clearInterval(reloj),
      queda: () => hasta - ahora(), prueba: (ms, max = false) => { cuenta = cuenta || 'fulana@ejemplo.local'; hasta = ahora() + ms; maximo = max; avisado = false; preguntada = ahora(); revisa(); } };
  }

  global.Sesion = { version: '1.1', iniciar, tapada, TEXTOS };
}(window));
