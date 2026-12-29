/* acceso.js · Estándar de acceso del SIA (SEDEMA) · v1.1
   Las cinco pantallas de entrada: Entrar · ¿Olvidaste tu contraseña? · Tengo un código · Contraseña guardada ·
   Cambiar la contraseña temporal. Se copia y NO se edita: lo propio de cada sistema va en acceso.config.js.
   Necesita el núcleo de formularios 1.10.1 o posterior. Reglas y contrato con el servidor: ESTANDAR.md. */
(function (global) {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* ---------- Textos, de tú y de usted ---------- */
  const TEXTOS = {
    tu: {
      entrar: 'Inicia sesión', botonEntrar: 'Entrar', olvido: '¿Olvidaste tu contraseña?', tengoCodigo: 'Tengo un código', volver: 'Volver al inicio de sesión',
      olvide: '¿Olvidaste tu contraseña?', olvideBajada: 'Te llegará un código al correo de tu cuenta para crear una contraseña nueva.', botonOlvide: 'Enviar código',
      olvideSinCorreo: 'Pide una contraseña temporal. Al entrar con ella, crearás una tuya.',
      codigo: 'Crea tu contraseña', codigoBajada: 'Usa el código que te llegó por correo.', codigoAyuda: 'Si no ves el correo, búscalo en correo no deseado.', botonCodigo: 'Guardar contraseña',
      faltaCuenta: 'Escribe {tuCuenta} para pedir otro código.',
      temporal: 'Cambia tu contraseña temporal', temporalBajada: 'Crea una contraseña tuya para continuar.', botonTemporal: 'Guardar y entrar',
      otra: 'Escríbela otra vez', sinCuenta: '¿No tienes cuenta?', ayuda: '¿Necesitas ayuda?', escribe: 'Escribe a', llama: 'Llama al', acude: 'Acude a',
      reglaMin: 'Usa al menos {n} caracteres.', reglaMezcla: 'Usa letras y números.', reglaCuenta: 'No uses {tuCuenta}.', reglasSin: 'sin {tuCuenta}',
      guardada: 'Contraseña guardada. Ya puedes entrar.', enviado: 'Si la cuenta existe, te llegará un código por correo. Vence en {minutos} minutos.',
      sesion: 'Tu sesión terminó. Entra de nuevo.',
      sinRed: 'Sin conexión. Revisa tu internet e intenta de nuevo.', ocupado: 'El sistema no responde. Espera un minuto e intenta de nuevo.', muchos: 'Demasiados intentos. Espera unos minutos e intenta de nuevo.',
      formulario: {
        obligatorioTexto: 'Completa «{etiqueta}».', resumenUno: 'Revisa 1 dato.', resumenVarios: 'Revisa {n} datos.', resumenServidorUno: 'Revisa este dato.', resumenServidorVarios: 'Revisa estos {n} datos.',
        enviando: 'Un momento…', czIgual: 'Las contraseñas no coinciden.', envioTimeout: 'El sistema tardó demasiado. Intenta de nuevo.'
      }
    },
    usted: {
      entrar: 'Inicie sesión', botonEntrar: 'Entrar', olvido: '¿Olvidó su contraseña?', tengoCodigo: 'Tengo un código', volver: 'Volver al inicio de sesión',
      olvide: '¿Olvidó su contraseña?', olvideBajada: 'Le llegará un código al correo de su cuenta para crear una contraseña nueva.', botonOlvide: 'Enviar código',
      olvideSinCorreo: 'Pida una contraseña temporal. Al entrar con ella, creará una propia.',
      codigo: 'Cree su contraseña', codigoBajada: 'Use el código que le llegó por correo.', codigoAyuda: 'Si no ve el correo, búsquelo en correo no deseado.', botonCodigo: 'Guardar contraseña',
      faltaCuenta: 'Escriba {tuCuenta} para pedir otro código.',
      temporal: 'Cambie su contraseña temporal', temporalBajada: 'Cree una contraseña propia para continuar.', botonTemporal: 'Guardar y entrar',
      otra: 'Escríbala otra vez', sinCuenta: '¿No tiene cuenta?', ayuda: '¿Necesita ayuda?', escribe: 'Escriba a', llama: 'Llame al', acude: 'Acuda a',
      reglaMin: 'Use al menos {n} caracteres.', reglaMezcla: 'Use letras y números.', reglaCuenta: 'No use {tuCuenta}.', reglasSin: 'sin {tuCuenta}',
      guardada: 'Contraseña guardada. Ya puede entrar.', enviado: 'Si la cuenta existe, le llegará un código por correo. Vence en {minutos} minutos.',
      sesion: 'Su sesión terminó. Entre de nuevo.',
      sinRed: 'Sin conexión. Revise su internet e intente de nuevo.', ocupado: 'El sistema no responde. Espere un minuto e intente de nuevo.', muchos: 'Demasiados intentos. Espere unos minutos e intente de nuevo.',
      formulario: {
        obligatorioTexto: 'Complete «{etiqueta}».', resumenUno: 'Revise 1 dato.', resumenVarios: 'Revise {n} datos.', resumenServidorUno: 'Revise este dato.', resumenServidorVarios: 'Revise estos {n} datos.',
        enviando: 'Un momento…', czIgual: 'Las contraseñas no coinciden.', envioTimeout: 'El sistema tardó demasiado. Intente de nuevo.', fmtCodigoCorreo: 'El código lleva 6 números. Revíselo tal como llegó en el correo.',
        fmtCorreoLargo: 'El correo es demasiado largo: use hasta {max} caracteres.', fmtCorreoDominio: 'Revise lo que va después de la arroba. Ejemplo: nombre@dominio.mx',
        fmtCorreoUsuario: 'Revise lo que va antes de la arroba: sin comas ni espacios. Ejemplo: nombre.apellido@dominio.mx', fmtCorreoEspacios: 'El correo no lleva espacios: revíselo y quítelos. Ejemplo: nombre@dominio.mx',
        fmtCorreoSugerencia: '¿Quiso escribir {correo}?', fmtCurpLargo: 'La CURP tiene {largo} caracteres; escribió {n}.', fmtCurpEstructura: 'La CURP no tiene la estructura esperada. Revísela tal como aparece en su documento.',
        fmtCurpFecha: 'La fecha dentro de la CURP (posiciones 5 a 10) no es una fecha real. Revísela.', fmtCurpFutura: 'La fecha de nacimiento dentro de la CURP está en el futuro. Revísela.',
        fmtCurpEntidad: 'La entidad de nacimiento dentro de la CURP (posiciones 12 y 13) no corresponde a ninguna clave. Revísela.',
        fmtCurpDigito: 'El último carácter de la CURP no coincide con el resto. Revise que la haya copiado completa y sin cambiar letras por números.'
      }
    }
  };
  /* Con qué se identifica la cuenta. */
  const CUENTAS = {
    correo: { etiqueta: 'Correo', tu: 'tu correo', usted: 'su correo', atributos: { type: 'email', maxlength: 254, autocapitalize: 'off' }, formato: 'correo' },
    curp: { etiqueta: 'CURP', tu: 'tu CURP', usted: 'su CURP', atributos: { type: 'text', maxlength: 24 }, formato: 'curp' },
    usuario: { etiqueta: 'Usuario', tu: 'tu usuario', usted: 'su usuario', atributos: { type: 'text', maxlength: 80, autocapitalize: 'none' }, formato: '' }
  };
  const BASE = {
    nombre: '', siglas: '', trato: 'tu', cuenta: 'correo', inicio: './', correo: true, servidor: null, api: '/acceso',
    logo: null, ilustracion: '', crearCuenta: null, sinCuenta: '', soporte: {}, pie: 'Secretaría del Medio Ambiente de la Ciudad de México',
    contrasena: { minimo: 10, letrasYNumeros: true, sinCuenta: true }, codigo: { minutos: 15, esperaSegundos: 60 }, textos: {}
  };

  /* Elementos sin innerHTML: lo de la configuración entra siempre como texto. */
  const SVG = 'http://www.w3.org/2000/svg';
  function el(tag, atributos = {}, ...hijos) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(atributos)) if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v === true ? '' : v);
    e.append(...hijos.flat(Infinity).filter((h) => h !== null && h !== undefined && h !== ''));
    return e;
  }
  function icono(nombre) {
    const s = document.createElementNS(SVG, 'svg'), u = document.createElementNS(SVG, 'use');
    s.setAttribute('class', 'icono'); s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', `#i-${nombre}`); s.append(u); return s;
  }

  /* Qué le falta a la configuración: se dice en la consola, no a quien quiere entrar. */
  function comprobar(c) {
    const mal = [];
    if (!c.nombre) mal.push('Falta «nombre»: el del sistema.');
    if (!TEXTOS[c.trato]) mal.push('«trato» es «tu» o «usted».');
    if (!CUENTAS[c.cuenta]) mal.push('«cuenta» es «correo», «curp» o «usuario».');
    if (!c.logo || !c.logo.src || !c.logo.alt) mal.push('Falta «logo» con «src» y «alt».');
    const s = c.soporte || {};
    if (!s.correo && !s.telefono && !s.lugar) mal.push('Falta «soporte»: un correo, un teléfono o un lugar a dónde acudir.');
    if (!((c.contrasena || {}).minimo >= 8)) mal.push('«contrasena.minimo» es 8 o más.');
    return mal;
  }

  /* A dónde se va al entrar: a la página que pidió la sesión (?volver=), solo si es de este mismo sitio. */
  function destino(inicio, buscar = location.search) {
    const v = new URLSearchParams(buscar).get('volver');
    if (v) try { const u = new URL(v, location.href); if (u.origin === location.origin && /^https?:$/.test(u.protocol)) return u.href; } catch (e) { /* dirección inválida: se va al inicio */ }
    return inicio;
  }

  /* Conexión con el servidor del SIA. El texto de un rechazo es el que mande él; aquí solo se elige el campo. */
  const CAMPO_DE = { CODIGO_INVALIDO: 'codigo', NUEVA_INVALIDA: 'nueva' };
  function conexion(api, T) {
    return async (ruta, datos, { signal } = {}) => {
      const falla = (mensaje, campo) => Object.assign(new Error(mensaje), { errores: [campo ? { campo, mensaje } : { mensaje }] });
      let r;
      try {
        r = await fetch(`${api}/${ruta}`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos), signal });
      } catch (e) { if (signal && signal.aborted) throw e; throw falla(navigator.onLine ? T.ocupado : T.sinRed); }
      const cuerpo = await r.json().catch(() => ({})) || {};
      if (r.ok) return cuerpo;
      throw falla(cuerpo.mensaje || (r.status === 429 ? T.muchos : T.ocupado), CAMPO_DE[cuerpo.codigo]);
    };
  }

  function iniciar(propia = global.ACCESO_CONFIG || {}) {
    const K = global.FormKit;
    if (!K) { console.error('Acceso: falta el núcleo de formularios (formkit.core.js).'); return null; }
    const c = { ...BASE, ...propia, contrasena: { ...BASE.contrasena, ...propia.contrasena }, codigo: { ...BASE.codigo, ...propia.codigo } };
    const problemas = comprobar(c);
    problemas.forEach((p) => console.error(`Acceso: ${p}`));
    if (!TEXTOS[c.trato] || !CUENTAS[c.cuenta]) return null;

    const cuenta = CUENTAS[c.cuenta], nombreCuenta = c.cuenta, corto = c.siglas || c.nombre, tuCuenta = cuenta[c.trato];
    const base = TEXTOS[c.trato];
    const T = { ...base, ...c.textos, formulario: { ...base.formulario, ...(c.textos || {}).formulario } };
    const pon = (t, d = {}) => K.utilidades.plantilla(t, { tuCuenta, ...d });
    const servidor = c.servidor || conexion(c.api, T);
    const RUTAS = c.correo ? ['entrar', 'olvide', 'codigo'] : ['entrar', 'olvide'];
    Object.assign(K.config.mensajes, T.formulario);

    /* ----- Reglas de la contraseña: las mismas en la ayuda, en la pantalla y en el servidor ----- */
    const reglas = c.contrasena, escrita = (f) => { const x = f && f.elements[nombreCuenta]; return x ? x.value : cuentaActual; };
    let cuentaActual = '';
    function revisaNueva(v, deCuenta = '') {
      if ([...v].length < reglas.minimo) return pon(T.reglaMin, { n: reglas.minimo });
      if (reglas.letrasYNumeros && (!/\p{L}/u.test(v) || !/\d/.test(v))) return T.reglaMezcla;
      const parte = String(deCuenta).trim().split('@')[0].toLowerCase();
      return reglas.sinCuenta && parte.length >= 4 && v.toLowerCase().includes(parte) ? pon(T.reglaCuenta) : '';
    }
    const partes = [reglas.letrasYNumeros && 'con letras y números', reglas.sinCuenta && pon(T.reglasSin)].filter(Boolean);
    const textoReglas = `Al menos ${reglas.minimo} caracteres${partes.length ? `, ${partes.join(' y ')}` : ''}.`;
    K.config.formatos['contrasena-acceso'] = {
      descripcion: 'Contraseña nueva, con las reglas del sistema', autocomplete: 'new-password', normaliza: (v) => String(v ?? ''),
      valida: (v) => revisaNueva(v, escrita(formas[actual]))
    };

    /* ----- Piezas ----- */
    const campo = (vista, nombre, { etiqueta, ayuda, atributos, formato, uso, finalidad, extra = {}, junto }) => {
      const id = `${vista}-${nombre}`, control = el('input', { class: 'control', id, name: nombre, spellcheck: 'false', ...atributos });
      return el('div', { class: 'campo', 'data-campo': nombre, 'data-formato': formato || null, 'data-requerido': true, 'data-sensible': true, 'data-uso': uso, 'data-finalidad': finalidad, ...extra },
        el('label', { class: 'etiqueta', for: id }, etiqueta), ayuda ? el('p', { class: 'ayuda' }, ayuda) : null, junto ? el('div', { class: 'acceso-codigo' }, control, junto) : control);
    };
    const campoCuenta = (vista) => campo(vista, nombreCuenta, { etiqueta: cuenta.etiqueta, atributos: { ...cuenta.atributos, autocomplete: 'username' }, formato: cuenta.formato, uso: 'Encontrar la cuenta.', finalidad: 'Identificar la cuenta.' });
    const camposNueva = (vista) => [
      campo(vista, 'nueva', { etiqueta: 'Contraseña nueva', ayuda: textoReglas, atributos: { type: 'password', maxlength: 128, autocomplete: 'new-password' }, formato: 'contrasena-acceso', uso: 'Entrar al sistema.', finalidad: 'Proteger la cuenta.' }),
      campo(vista, 'otra', { etiqueta: T.otra, atributos: { type: 'password', maxlength: 128, autocomplete: 'new-password' }, uso: 'Evitar un error al escribirla.', finalidad: 'Proteger la cuenta.', extra: { 'data-cruzada': 'igual', 'data-cruzada-campos': 'original=nueva confirmacion=otra' } })];
    const forma = (vista, boton, ...campos) => el('form', { id: `acceso-form-${vista}`, class: 'acceso-forma', 'data-formkit': 'manual', method: 'post', action: '#', novalidate: true },
      el('p', { class: 'aviso aviso-bloqueo estado-envio', 'data-estado-envio': true, role: 'alert', tabindex: '-1', hidden: true }, icono('error'), el('span', { class: 'aviso-texto' })),
      campos, el('button', { type: 'submit', class: 'btn btn-primario btn-ancho', 'data-accion': 'enviar' }, boton));
    const aviso = (vista) => el('div', { class: 'aviso', 'data-acceso-aviso': vista, role: 'status', hidden: true }, icono('info'), el('p', { class: 'aviso-texto' }));
    const vista = (clave, titulo, ...hijos) => el('section', { class: 'acceso-vista', 'data-vista': clave, 'aria-labelledby': `acceso-t-${clave}`, hidden: true },
      clave !== 'entrar' ? el('a', { class: 'btn-atras', href: '#entrar' }, icono('flecha-izq'), T.volver) : null,
      el('h2', { class: 'titulo-paso', id: `acceso-t-${clave}`, tabindex: '-1' }, titulo), hijos);
    const soporte = () => {
      const s = c.soporte || {}, vias = [];
      if (s.correo) vias.push([`${T.escribe} `, el('a', { href: `mailto:${s.correo}` }, s.correo)]);
      if (s.telefono) vias.push([`${T.llama} `, el('a', { href: `tel:${s.telefono.replace(/[^\d+]/g, '')}` }, s.telefono)]);
      if (s.lugar) vias.push([`${T.acude} ${s.lugar}`]);
      return vias.map((v) => el('span', { class: 'acceso-via' }, v, '. ')).concat(s.horario ? el('span', { class: 'acceso-via' }, `${s.horario}.`) : []);
    };
    const otro = el('button', { type: 'button', class: 'btn btn-secundario', id: 'acceso-otro' }, 'Pedir otro código');

    /* ----- La página ----- */
    const logo = c.logo || {};
    const crear = c.crearCuenta ? el('p', {}, el('strong', {}, T.sinCuenta), ' ', el('a', { href: c.crearCuenta.href }, c.crearCuenta.texto)) : c.sinCuenta ? el('p', {}, el('strong', {}, T.sinCuenta), ` ${c.sinCuenta}`) : null;
    const pagina = el('div', { class: `acceso${c.ilustracion ? ' acceso-con-ilustracion' : ''}` },
      c.ilustracion ? el('div', { class: 'acceso-ilustracion', 'aria-hidden': 'true' }, el('img', { src: c.ilustracion, alt: '' })) : null,
      el('main', { class: 'acceso-puerta', id: 'contenido', tabindex: '-1' },
        logo.src ? el('img', { class: 'acceso-logo', src: logo.src, alt: logo.alt || '' }) : null,
        el('div', { class: 'acceso-cuerpo' },
          el('h1', { class: 'acceso-sistema' }, c.siglas ? [el('span', { class: 'acceso-siglas' }, c.siglas), ' ', el('span', { class: 'acceso-nombre' }, c.nombre)] : el('span', { class: 'acceso-siglas' }, c.nombre)),
          vista('entrar', T.entrar, aviso('entrar'),
            forma('entrar', T.botonEntrar, campoCuenta('entrar'), campo('entrar', 'contrasena', { etiqueta: 'Contraseña', atributos: { type: 'password', maxlength: 128, autocomplete: 'current-password' }, uso: 'Comprobar el acceso; no se guarda.', finalidad: 'Comprobar que entra la persona dueña de la cuenta.' })),
            el('nav', { class: 'acceso-enlaces', 'aria-label': 'Ayuda para entrar' }, el('a', { class: 'btn-enlace', href: '#olvide' }, T.olvido), c.correo ? el('a', { class: 'btn-enlace', href: '#codigo' }, T.tengoCodigo) : null)),
          c.correo ? vista('olvide', T.olvide, el('p', { class: 'bajada' }, T.olvideBajada), forma('olvide', T.botonOlvide, campoCuenta('olvide')))
            : vista('olvide', T.olvide, el('p', { class: 'bajada' }, T.olvideSinCorreo), el('p', { class: 'acceso-soporte' }, soporte())),
          c.correo ? vista('codigo', T.codigo, el('p', { class: 'bajada', 'data-codigo-bajada': true }, T.codigoBajada), aviso('codigo'),
            forma('codigo', T.botonCodigo, campoCuenta('codigo'),
              campo('codigo', 'codigo', { etiqueta: 'Código de 6 números', ayuda: T.codigoAyuda, atributos: { type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code' }, formato: 'codigo-correo', uso: 'Autorizar la contraseña nueva; se usa una sola vez.', finalidad: 'Comprobar que la persona recibió el correo.', junto: otro }),
              camposNueva('codigo'))) : null,
          vista('temporal', T.temporal, el('p', { class: 'bajada' }, T.temporalBajada), forma('temporal', T.botonTemporal, camposNueva('temporal'))),
          el('div', { class: 'acceso-ayuda' }, crear, el('p', { 'data-acceso-soporte': true }, el('strong', {}, T.ayuda), ' ', soporte()))),
        el('footer', { class: 'acceso-pie' }, c.pie)));
    const lugar = $('[data-acceso]') || document.body;
    lugar.replaceChildren(pagina);
    if ($('#codigo-codigo')) $('#codigo-codigo').classList.add('acceso-codigo-numero');

    /* ----- Pantallas ----- */
    const formas = {}, TITULOS = { entrar: T.entrar, olvide: T.olvide, codigo: T.codigo, temporal: T.temporal };
    let temporalActual = '', actual = 'entrar', desde = 0, reloj = 0, pedidos = 0;
    function avisa(clave, texto, tono = '') {
      const a = $(`[data-acceso-aviso="${clave}"]`); if (!a) return;
      a.className = `aviso ${tono}`.trim(); $('use', a).setAttribute('href', tono === 'aviso-ok' ? '#i-ok' : '#i-info');
      $('.aviso-texto', a).textContent = texto; a.hidden = !texto;
      if (texto) setTimeout(() => a.scrollIntoView({ block: 'nearest' }), 0);
    }
    /* Ninguna contraseña escrita se queda al cambiar de pantalla. */
    function vacia(f) {
      const { ctx } = K.formulario(f);
      f.reset(); ctx.nombres().forEach((n) => { ctx.limpia(n); ctx.estadoDe(n).tocado = false; }); ctx.quitaResumen(f); $('[data-estado-envio]', f).hidden = true;
    }
    function muestra(clave, { cuenta: escrito = '', foco = true } = {}) {
      actual = clave;
      $$('.acceso-vista').forEach((v) => { v.hidden = v.dataset.vista !== clave; });
      Object.values(formas).forEach(vacia); avisa('entrar', ''); avisa('codigo', '');
      if (clave !== 'temporal') temporalActual = '';
      $('.acceso-ayuda').hidden = clave === 'olvide' && !c.correo; // ahí el soporte ya es el contenido
      $('.acceso-ayuda').classList.toggle('acceso-solo-soporte', clave !== 'entrar');
      if ($('[data-codigo-bajada]')) $('[data-codigo-bajada]').hidden = false;
      document.title = `${TITULOS[clave]} · ${corto}`;
      const x = $(`#${clave}-${nombreCuenta}`); if (x) x.value = escrito;
      if (clave === 'codigo') cuentaAtras();
      if (foco) $(`#acceso-t-${clave}`).focus();
      document.dispatchEvent(new CustomEvent('acceso:pantalla', { detail: { pantalla: clave } }));
    }
    function ir(clave, o) {
      if (RUTAS.includes(clave) && location.hash !== `#${clave}`) history.pushState(null, '', `#${clave}`);
      muestra(clave, o);
    }
    const deRuta = () => { const r = location.hash.slice(1); return RUTAS.includes(r) ? r : 'entrar'; };

    /* «Pedir otro código» dice cuánto falta y se enciende solo. */
    function cuentaAtras() {
      const pinta = () => {
        const s = Math.ceil((desde - Date.now()) / 1000);
        if (s > 0) { otro.setAttribute('aria-disabled', 'true'); otro.textContent = `Pedir otro en ${s} s`; } else { otro.removeAttribute('aria-disabled'); otro.textContent = 'Pedir otro código'; clearInterval(reloj); }
      };
      clearInterval(reloj); reloj = setInterval(pinta, 1000); pinta();
    }
    const enviado = (r) => (r && r.mensaje) || pon(T.enviado, { minutos: c.codigo.minutos });
    const espera = () => { desde = Date.now() + c.codigo.esperaSegundos * 1000; };
    /* Antes de irse se vacía todo: el navegador puede guardar la página tal como estaba y «Atrás» la traería con la contraseña. */
    const entro = (r) => { Object.values(formas).forEach(vacia); cuentaActual = ''; if (c.alEntrar) c.alEntrar(r); else location.assign(destino(c.inicio)); };

    function prepara(clave, ruta, arma, alEnviar) {
      const f = $(`#acceso-form-${clave}`); if (!f) return;
      let d;
      K.iniciar(f, {
        enviar: (p, o) => { d = p.datos; $('[type="submit"]', f).focus(); return servidor(ruta, arma(d), o); },
        alEnviar: (r) => { const suyos = d; d = null; alEnviar(r, suyos); }
      });
      formas[clave] = f;
    }
    const cta = (d) => ({ [nombreCuenta]: d[nombreCuenta] });
    prepara('entrar', 'entrar', (d) => ({ ...cta(d), contrasena: d.contrasena }), (r, d) => {
      if (r.temporal) { temporalActual = d.contrasena; cuentaActual = d[nombreCuenta]; muestra('temporal'); } else entro(r);
    });
    prepara('olvide', 'olvide', cta, (r, d) => { espera(); if (actual !== 'olvide') return; ir('codigo', { cuenta: d[nombreCuenta] }); $('[data-codigo-bajada]').hidden = true; avisa('codigo', enviado(r), 'aviso-ok'); });
    prepara('codigo', 'codigo', (d) => ({ ...cta(d), codigo: d.codigo, nueva: d.nueva }), (r, d) => {
      desde = 0;
      /* Si ya se fue a otra pantalla, no se le mueve ni se le cambia la cuenta que esté escribiendo. */
      if (actual !== 'codigo') { if (actual === 'entrar') avisa('entrar', T.guardada, 'aviso-ok'); return; }
      ir('entrar', { cuenta: d[nombreCuenta], foco: false }); avisa('entrar', T.guardada, 'aviso-ok'); $('#entrar-contrasena').focus();
    });
    prepara('temporal', 'contrasena', (d) => ({ actual: temporalActual, nueva: d.nueva }), (r) => { temporalActual = ''; entro(r); });

    otro.addEventListener('click', async () => {
      if (otro.getAttribute('aria-disabled') === 'true') return;
      const { ctx } = K.formulario(formas.codigo), x = $(`#codigo-${nombreCuenta}`), turno = ++pedidos;
      if (!x.value.trim() || ctx.validaCampo(nombreCuenta)) { x.focus(); avisa('codigo', pon(T.faltaCuenta)); return; }
      otro.setAttribute('aria-disabled', 'true'); otro.textContent = T.formulario.enviando;
      try {
        const r = await servidor('olvide', { [nombreCuenta]: ctx.arma().datos[nombreCuenta] });
        espera(); if (actual !== 'codigo' || turno !== pedidos) return;
        /* El nuevo anula al anterior: lo escrito ya no sirve. */
        $('#codigo-codigo').value = ''; ctx.limpia('codigo'); ctx.revisaResumen(); $('[data-estado-envio]', formas.codigo).hidden = true;
        $('[data-codigo-bajada]').hidden = true; avisa('codigo', enviado(r), 'aviso-ok'); $('#codigo-codigo').focus();
      } catch (e) { if (actual === 'codigo') avisa('codigo', ((e.errores || [])[0] || {}).mensaje || T.ocupado, 'aviso-bloqueo'); }
      cuentaAtras();
    });
    if (formas.codigo) $('#codigo-codigo').addEventListener('input', (e) => { const l = e.target.value.replace(/[\s-]/g, '').slice(0, 6); if (l !== e.target.value) e.target.value = l; });

    pagina.addEventListener('click', (e) => {
      const a = e.target.closest('a[href^="#"]'), r = a && a.getAttribute('href').slice(1);
      if (!RUTAS.includes(r)) return;
      e.preventDefault(); const x = $(`#${actual}-${nombreCuenta}`); ir(r, { cuenta: x ? x.value.trim() : '' });
    });
    addEventListener('popstate', () => muestra(deRuta()));
    muestra(deRuta(), { foco: false });
    /* ?aviso=sesion: la dirección elige un aviso conocido, nunca trae el texto. */
    if (new URLSearchParams(location.search).get('aviso') === 'sesion' && actual === 'entrar') avisa('entrar', T.sesion);
    return { ir, muestra, avisa, formas, textos: T, configuracion: c, revisaNueva, problemas, sinEspera: () => { desde = 0; if (actual === 'codigo') cuentaAtras(); } };
  }

  global.Acceso = { version: '1.1', iniciar, comprobar, destino, TEXTOS };
}(window));
