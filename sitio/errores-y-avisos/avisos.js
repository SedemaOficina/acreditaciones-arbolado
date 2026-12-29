/* avisos.js · Estándar de errores y avisos del SIA (SEDEMA) · v1.0
   Lo que ve la persona cuando algo sale mal: páginas completas y avisos dentro de la pantalla. No sabe nada del sistema ni
   de cuentas. Se copia y NO se edita: lo propio va en avisos.config.js. Los casos de la sesión están en acceso/sesion.js.
   Necesita el núcleo de formularios 1.9.6 o posterior. Reglas y casos: ESTANDAR.md. */
(function (global) {
  'use strict';
  const MIN = 60000, ZONA = 'America/Mexico_City';
  /* Lo que va entre llaves lo llena la pieza. En sin-red y con-red: título, texto con un formulario a la vista y sin él. */
  const TEXTOS = {
    tu: {
      reintenta: 'Intentar de nuevo', inicio: 'Ir al inicio', ayuda: '¿Necesitas ayuda?', escribe: 'Escribe a', llama: 'Llama al', acude: 'Acude a', consulta: 'Consulta la',
      registro: ['No encontramos {que}', 'Revisa que el folio esté completo. Si te llegó por correo, abre el enlace otra vez desde ahí.'], folio: 'Folio que buscaste',
      falla: ['Algo falló de nuestro lado', 'Lo que ya habías enviado sigue ahí. Espera un minuto e intenta de nuevo.'], soporte: 'Para soporte', copia: 'Copiar los datos', copiado: 'Datos copiados', sinCopia: 'Cópialos de arriba',
      mantenimiento: ['El sistema está en mantenimiento', 'Regresa {cuando}.'],
      internet: ['Sin conexión', 'Revisa tu internet e intenta de nuevo.'], tarda: ['Está tardando más de lo normal', 'Puede ser tu conexión o el sistema. Seguimos intentando.'],
      'mantenimiento-aviso': ['El sistema estará en mantenimiento hoy, de {desde} a {hasta}', 'Termina antes lo que tengas a medias.'],
      'sin-red': ['Sin conexión', 'Puedes seguir escribiendo; envía lo que escribas cuando vuelva.', 'Lo que ves puede no estar al día.'],
      'con-red': ['Volvió la conexión', 'Ya puedes enviar.', 'Ya puedes continuar.'],
      reviso: ['Revisando si {que} llegó…', 'Deja abierta esta ventana.'], 'no-llego': ['No llegó {que}', 'Lo que escribiste sigue aquí. Intenta de nuevo.'],
      'no-se-sabe': ['No pudimos revisar si {que} llegó', 'Antes de enviar otra vez, revisa en {donde}.'],
      archivo: ['{documento} no terminó de subir', 'Van {van} de {de} MB. Lo que escribiste sigue aquí.'], continua: 'Continuar la subida',
      consultaFallo: ['No pudimos hacer la consulta', 'Todavía no sabemos {que}. Intenta de nuevo.'], version: ['Hay una versión nueva del sistema', 'Actualizar']
    },
    usted: {
      reintenta: 'Intentar de nuevo', inicio: 'Ir al inicio', ayuda: '¿Sigue el problema?', escribe: 'Escriba a', llama: 'Llame al', acude: 'Acuda a', consulta: 'Consulte la',
      registro: ['No se encontró {que}', 'Revise que el folio esté completo o búsquelo en la lista.'], folio: 'Folio que buscó',
      falla: ['El sistema falló', 'Lo que ya había guardado sigue ahí. Espere un minuto e intente de nuevo.'], soporte: 'Para soporte', copia: 'Copiar los datos', copiado: 'Datos copiados', sinCopia: 'Cópielos de arriba',
      mantenimiento: ['El sistema está en mantenimiento', 'Regrese {cuando}.'],
      internet: ['Sin conexión', 'Revise su internet e intente de nuevo.'], tarda: ['Está tardando más de lo normal', 'Puede ser la conexión o el sistema. Se sigue intentando.'],
      'mantenimiento-aviso': ['El sistema estará en mantenimiento hoy, de {desde} a {hasta}', 'Termine antes lo que tenga a medias.'],
      'sin-red': ['Sin conexión', 'Puede seguir escribiendo; guarde lo que escriba cuando vuelva.', 'Lo que ve puede no estar al día.'],
      'con-red': ['Volvió la conexión', 'Ya puede guardar.', 'Ya puede continuar.'],
      reviso: ['Revisando si {que} llegó…', 'Deje abierta esta ventana.'], 'no-llego': ['No llegó {que}', 'Lo que escribió sigue aquí. Intente de nuevo.'],
      'no-se-sabe': ['No se pudo revisar si {que} llegó', 'Antes de enviar otra vez, revise en {donde}.'],
      archivo: ['{documento} no terminó de subir', 'Van {van} de {de} MB. Lo que escribió sigue aquí.'], continua: 'Continuar la subida',
      consultaFallo: ['No se pudo hacer la consulta', 'Todavía no se sabe {que}. Intente de nuevo.'], version: ['Hay una versión nueva del sistema', 'Actualizar']
    }
  };
  const BASE = { nombre: '', clave: '', version: '', trato: 'tu', inicio: './', soporte: {}, ayuda: null, datosParaSoporte: false, mantenimiento: null, urlVersion: '', aparte: false, tardaMs: 10000, revisaMs: 15000, textos: {} };

  /* ---------- Piezas ---------- */
  function el(etiqueta, attrs = {}, ...hijos) {
    const n = document.createElement(etiqueta);
    for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined && v !== false) n.setAttribute(k, v === true ? '' : v);
    n.append(...hijos.flat(Infinity).filter((h) => h !== null && h !== undefined && h !== ''));
    return n;
  }
  function icono(nombre) {
    const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), u = document.createElementNS(ns, 'use');
    s.setAttribute('class', 'icono'); s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', `#i-${nombre}`); s.append(u); return s;
  }
  /* Los iconos son los de formularios; el núcleo los pone al iniciar un formulario, y aquí puede no haber ninguno. */
  function ponIconos() {
    if (!global.FORMKIT_ICONOS || document.querySelector('[data-sprite-iconos]')) return;
    const caja = el('div', { 'data-sprite-iconos': true, hidden: true }); caja.innerHTML = global.FORMKIT_ICONOS; document.body.prepend(caja);
  }
  function boton(texto, hace, clase = 'btn-primario') {
    const b = el('button', { type: 'button', class: `btn ${clase}` }, texto); b.addEventListener('click', () => hace(b)); return b;
  }
  /* [[texto, dirección o función]…]; la primera es la principal */
  const acciones = (lista) => el('div', { class: 'sis-acciones' }, lista.map(([texto, hace], i) => {
    const clase = i ? 'btn-secundario' : 'btn-primario';
    return typeof hace === 'string' ? el('a', { class: `btn ${clase}`, href: hace }, texto) : boton(texto, hace, clase);
  }));
  const hora = (d = new Date()) => new Intl.DateTimeFormat('es-MX', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
  const hoy = () => new Date().toLocaleString('sv-SE', { timeZone: ZONA }).slice(0, 10);
  const minutos = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
  /* «AAAA-MM-DD HH:MM-HH:MM» */
  function periodo(valor) {
    const m = String(valor || '').match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})-(\d{2}:\d{2})$/);
    return m && m[3] > m[2] ? { dia: m[1], desde: m[2].replace(/^0/, ''), hasta: m[3].replace(/^0/, ''), min: [minutos(m[2]), minutos(m[3])] } : null;
  }
  const guarda = (caja, k, v) => { try { if (v === null) global[caja].removeItem(k); else global[caja].setItem(k, v); } catch (e) { /* sin almacenamiento */ } };
  const lee = (caja, k) => { try { return global[caja].getItem(k); } catch (e) { return null; } };

  /* Pide datos y marca la falla para que se sepa cuál aviso toca: respuesta (el código) o sinRespuesta (no llegó al servidor). */
  async function pide(url, op) {
    let r;
    try { r = await global.fetch(url, op); } catch (e) { if (e && e.name === 'AbortError') throw e; throw Object.assign(new Error('sin respuesta'), { sinRespuesta: true }); }
    if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { respuesta: r.status });
    return r.status === 204 ? null : r.json();
  }

  function comprobar(c) {
    const mal = [], s = c.soporte || {};
    if (!c.nombre) mal.push('Falta «nombre»: el del sistema.');
    if (!/^[a-z0-9-]+$/.test(c.clave || '')) mal.push('Falta «clave»: el nombre corto, en minúsculas y sin espacios.');
    if (!TEXTOS[c.trato]) mal.push('«trato» es «tu» o «usted».');
    if (c.urlVersion && !c.version) mal.push('Falta «version»: con «urlVersion», sin ella no se sabe si hay una nueva.');
    if (!s.correo && !s.telefono && !s.lugar) mal.push('Falta «soporte»: un correo, un teléfono o un lugar a dónde acudir.');
    if (!document.getElementById('contenido')) mal.push('Falta <main id="contenido">: ahí se pintan las páginas.');
    return mal;
  }

  function iniciar(propia = global.AVISOS_CONFIG || {}) {
    const c = { ...BASE, ...propia }, problemas = comprobar(c);
    problemas.forEach((p) => console.error(`Avisos: ${p}`));
    if (!global.FormKit || !TEXTOS[c.trato] || !document.getElementById('contenido')) { if (!global.FormKit) console.error('Avisos: falta el núcleo de formularios.'); return null; }
    ponIconos();
    const T = { ...TEXTOS[c.trato], ...c.textos }, main = document.getElementById('contenido');
    const llena = (t, v) => t.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '').replace(/^./, (x) => x.toLocaleUpperCase('es-MX'));
    const di = (clave, v = {}) => (Array.isArray(T[clave]) ? T[clave].map((t) => llena(t, v)) : llena(T[clave], v));
    /* «Intentar de nuevo» recarga la página, salvo que haya algo a medias: entonces repite la carga ahí mismo, o quita el
       aviso si no hay carga que repetir, para no perder lo escrito. */
    let repite = null, cede = null;
    const recarga = c.reintenta || (() => global.location.reload());
    const reintenta = (b) => {
      if (!hayAlgoAMedias()) { recarga(); return; } if (!repite) { quita(); return; }
      if (b) { if (b.getAttribute('aria-disabled') === 'true') return; b.setAttribute('aria-disabled', 'true'); }
      repite();
    };

    function ayuda() {
      const s = c.soporte || {}, vias = [];
      if (c.ayuda) vias.push([`${T.consulta} `, el('a', { href: c.ayuda, target: '_blank', rel: 'noopener' }, 'página de ayuda', el('span', { class: 'solo-lector' }, ' (se abre en otra pestaña)'))]);
      if (s.correo) vias.push([`${T.escribe} `, el('a', { href: `mailto:${s.correo}` }, s.correo)]);
      if (s.telefono) vias.push([`${T.llama} `, el('a', { href: `tel:${s.telefono.replace(/[^\d+]/g, '')}` }, s.telefono)]);
      if (s.lugar) vias.push([`${T.acude} ${s.lugar}`]);
      if (s.horario) vias.push([s.horario]);
      return el('div', { class: 'aviso' }, icono('info'), el('div', { class: 'aviso-texto' }, el('strong', { class: 'aviso-titulo' }, T.ayuda), el('p', {}, vias.map((v) => [v, '. ']))));
    }

    /* ---------- Páginas completas: ocupan <main>; lo que había se esconde sin borrarse ---------- */
    let antesDe = null;
    function quita() {
      if (!main.dataset.sistema) return;
      const enfocada = Boolean(document.activeElement.closest('.sis')); delete main.dataset.sistema; main.querySelectorAll(':scope > .sis').forEach((x) => x.remove());
      if (enfocada && antesDe && antesDe.isConnected) antesDe.focus();
      antesDe = null;
    }
    function pon(clave, nodo) {
      const antes = main.dataset.sistema ? antesDe : document.activeElement;
      quita(); antesDe = antes; main.dataset.sistema = clave; main.prepend(nodo);
      const titulo = nodo.querySelector('h2'); titulo.tabIndex = -1; titulo.focus({ preventScroll: true }); global.scrollTo(0, 0);
    }
    /* { icono, titulo, texto, dato: [rótulo, valor], hacer: [[texto, a dónde]…] } */
    function pagina(clave, { icono: i = 'info', titulo, texto, dato, hacer }) {
      pon(clave, el('section', { class: 'sis sis-hoja' }, el('div', { class: 'sis-imagen', 'aria-hidden': 'true' }), el('div', { class: 'sis-lado' },
        icono(i), el('h2', { class: 'titulo-paso' }, titulo), el('p', { class: 'sis-texto' }, texto),
        dato ? el('p', { class: 'sis-dato' }, el('span', {}, `${dato[0]}: `), el('strong', {}, dato[1])) : null, acciones(hacer), ayuda())));
    }
    /* Un aviso en lugar de los datos que no llegaron, con el título de la pantalla */
    function enLugar(clave, tono, i) {
      const [titulo, texto] = di(clave), propio = [...main.querySelectorAll('.titulo-paso')].find((x) => !x.closest('[hidden], .sis') && x.textContent.trim());
      pon(clave, el('section', { class: 'sis' }, el('h2', { class: 'titulo-paso' }, propio ? propio.textContent : document.title.split(' · ')[0]),
        el('div', { class: `aviso ${tono}`.trim(), role: 'status' }, icono(i), el('div', { class: 'aviso-texto' }, el('strong', { class: 'aviso-titulo' }, titulo), el('p', {}, texto), acciones([[T.reintenta, reintenta]])))));
    }
    function falla() {
      const [titulo, texto] = di('falla');
      if (!c.datosParaSoporte) return pagina('falla', { icono: 'error', titulo, texto, hacer: [[T.reintenta, reintenta], [T.inicio, c.inicio]] });
      /* Solo pantalla, versión y hora: ningún dato de la persona */
      const [a, m, d] = hoy().split('-'), datos = `${document.title.split(' · ')[0]} · versión ${c.version || 'sin número'} · ${d}/${m}/${a}, ${hora()}`;
      return pagina('falla', { icono: 'error', titulo, texto, dato: [T.soporte, datos], hacer: [[T.reintenta, reintenta],
        [T.copia, (b) => Promise.resolve().then(() => navigator.clipboard.writeText(datos)).then(() => { b.textContent = T.copiado; }, () => { b.textContent = T.sinCopia; })]] });
    }
    const CLAVE_MANT = `${c.clave}.mantenimiento`;
    const enCurso = (p) => p && p.dia === hoy() && minutos(hora()) < p.min[1];
    function enMantenimiento() {
      const p = periodo(lee('localStorage', CLAVE_MANT)), [titulo, texto] = di('mantenimiento', { cuando: enCurso(p) ? `hoy a las ${p.hasta}` : 'más tarde' });
      pagina('mantenimiento', { icono: 'reloj', titulo, texto, hacer: [[T.reintenta, reintenta]] });
    }
    let esperaRed = false;
    function sinInternet() { enLugar('internet', 'aviso-advertencia', 'alerta'); esperaRed = true; }

    /* Carga los datos de la pantalla y pinta lo que toque si tardan o no llegan. Devuelve los datos; si fallan, el error ya se
       avisó (e.avisado). Con algo a medias no se rinde: espera a que se intente de nuevo y repite sin recargar. Un 401 no se pinta aquí: lo atiende acceso/sesion.js con el evento avisos:sin-sesion. */
    let turno = 0; const OTRA = {};
    async function cargando(trae) {
      const este = ++turno; if (cede) cede(); // la anterior deja de esperar a que se intente de nuevo
      for (;;) {
        esperaRed = false; let otra; const pedida = new Promise((ya) => { otra = () => ya(OTRA); }); repite = otra;
        const reloj = setTimeout(() => { if (este === turno) enLugar('tarda', '', 'reloj'); }, c.tardaMs);
        try {
          const datos = await Promise.race([Promise.resolve().then(trae), pedida]);
          if (datos !== OTRA) { if (este === turno) { repite = null; quita(); } return datos; }
        } catch (e) {
          clearTimeout(reloj); const error = e instanceof Error ? e : new Error(String(e)); let espera = false;
          if (este === turno) {
            if (error.respuesta === 401) { quita(); document.dispatchEvent(new CustomEvent('avisos:sin-sesion')); }
            else { espera = hayAlgoAMedias(); if (error.respuesta === 503) enMantenimiento(); else if (error.sinRespuesta) sinInternet(); else falla(); }
          }
          if (espera) { cede = otra; await pedida; if (cede === otra) cede = null; }
          if (!espera || este !== turno) { if (este === turno) repite = null; error.avisado = true; throw error; }
        } finally { clearTimeout(reloj); }
      }
    }
    /* { que: 'ese trámite', folio, hacer }. Se dice igual si no existe que si es de otra persona. El folio solo se repite si tiene
       forma de folio, para que un enlace ajeno no ponga un mensaje en la pantalla. */
    function noEncontrado({ que, folio, hacer }) {
      const [titulo, texto] = di('registro', { que }), sirve = typeof folio === 'string' && (c.pareceFolio ? c.pareceFolio(folio) : /^[A-Za-z0-9/-]{1,30}$/.test(folio) && /\d/.test(folio));
      pagina('registro', { icono: 'archivo', titulo, texto, dato: sirve ? [T.folio, folio] : null, hacer: hacer || [[T.inicio, c.inicio]] });
    }

    /* ---------- Qué está a medias: lo que tocó la persona, también en una ventana abierta, sin buscadores ---------- */
    const LUGARES = 'main, dialog, [role="dialog"], [role="alertdialog"]', AJENOS = '[role="search"], .sis, .sis-ventana, [data-menu-de-pruebas]';
    const tocados = new Set(), conArchivo = new Set();
    function toca(e) {
      const x = e.target;
      if (!x || !x.matches || !x.matches('input, textarea, select') || x.type === 'search' || !x.closest(LUGARES) || x.closest(AJENOS)) return;
      if (x.type === 'file') { if (x.files.length) conArchivo.add(x); return; }
      if (e.isTrusted || document.activeElement === x) tocados.add(x);
    }
    document.addEventListener('input', toca, true); document.addEventListener('change', toca, true);
    document.addEventListener('drop', (e) => { if (e.target.closest && e.target.closest('form') && e.target.closest(LUGARES) && !e.target.closest(AJENOS) && e.dataTransfer && e.dataTransfer.files.length) conArchivo.add(e.target); }, true);
    /* Con un formulario, solo lo de ese; sin él, todo. */
    const enviado = (form) => [tocados, conArchivo].forEach((s) => s.forEach((x) => { if (!form || form.contains(x)) s.delete(x); }));
    document.addEventListener('formkit:enviado', (e) => enviado(e.target), true);
    /* Lo de una ventana cerrada ya no cuenta: la persona la descartó o la envió. */
    const aLaVista = (x) => { const f = x.closest('form'), d = x.closest('dialog'); return x.isConnected && !(f && f.hidden) && !(d && !d.open); };
    const hayAlgoAMedias = () => [...conArchivo].some(aLaVista) || [...tocados].some((x) => aLaVista(x) && (['checkbox', 'radio'].includes(x.type) ? x.checked : x.value));

    /* ---------- Avisos que llegan solos: fijos arriba, con su ✕ ---------- */
    const quitaFranja = (clave) => document.querySelectorAll(`[data-franja="${clave}"]`).forEach((x) => { x.remove(); document.documentElement.style.scrollPaddingTop = ''; });
    function franja(clave, { tono = 'neutro', titulo, texto }) {
      if (main.dataset.sistema) return null;
      quitaFranja(clave); const caja = el('div', { class: 'aviso', 'data-franja': clave }); main.prepend(caja);
      return global.FormKit.aviso(caja, { tono, titulo, texto, llega: true });
    }
    let sinRed = false;
    function internet(clave, tono) { const [titulo, conForma, sinForma] = di(clave); franja(clave, { tono, titulo, texto: main.querySelector('form:not([hidden]):not([role="search"])') ? conForma : sinForma }); }
    global.addEventListener('offline', () => { if (c.aparte || main.dataset.sistema) return; sinRed = true; quitaFranja('con-red'); internet('sin-red', 'advertencia'); });
    global.addEventListener('online', () => {
      if (main.dataset.sistema === 'internet' && esperaRed) { reintenta(); return; }
      if (sinRed) { sinRed = false; quitaFranja('sin-red'); internet('con-red', 'ok'); }
    });

    /* Mantenimiento: se avisa desde una hora antes; quitado con la ✕, no vuelve en esa visita */
    let programado = null;
    function revisaMantenimiento() {
      if (c.aparte || !programado) return;
      const ahora = minutos(hora()), cual = `${programado.dia} ${programado.desde}`, clave = `${CLAVE_MANT}.visto`;
      if (programado.dia !== hoy() || programado.min[0] - ahora > 60 || ahora >= programado.min[1]) { quitaFranja('mantenimiento'); return; }
      if (lee('sessionStorage', clave) === cual || document.querySelector('[data-franja="mantenimiento"]')) return;
      const [titulo, texto] = di('mantenimiento-aviso', programado), a = franja('mantenimiento', { titulo, texto }), x = a && a.querySelector('.aviso-quitar');
      if (x) x.addEventListener('click', () => guarda('sessionStorage', clave, cual));
    }
    /* valor: «AAAA-MM-DD HH:MM-HH:MM» o vacío. Se recuerda para que mantenimiento.html diga a qué hora regresar */
    function programaMantenimiento(valor) { programado = periodo(valor); guarda('localStorage', CLAVE_MANT, programado ? valor : null); quitaFranja('mantenimiento'); revisaMantenimiento(); }

    /* Versión nueva: cada 10 minutos con la pantalla a la vista, y solo sin nada a medias */
    let preguntada = Date.now();
    function revisaVersion(ya) {
      if (!c.urlVersion || !c.version || c.aparte || document.hidden || (ya !== true && Date.now() - preguntada < 10 * MIN)) return Promise.resolve();
      preguntada = Date.now();
      return global.fetch(c.urlVersion, { cache: 'no-store' }).then((r) => (r.ok ? r.text() : '')).then((v) => {
        if (!/^\d[\d.]*$/.test(v.trim()) || v.trim() === c.version || hayAlgoAMedias() || document.querySelector('[data-franja="version"]')) return;
        franja('version', { titulo: T.version[0], texto: el('div', { class: 'sis-acciones' }, boton(T.version[1], () => global.location.reload(), 'btn-secundario')) });
      }).catch(() => { /* sin red: se pregunta después */ });
    }

    /* ---------- Avisos que pide la pantalla ---------- */
    /* No se sabe si llegó: se acabó el tiempo, se cortó la conexión o falló el servidor sin decir por qué. Un rechazo con su
       mensaje, o un 4xx, sí es una respuesta. */
    const sinSaber = (e) => Boolean(e) && !Array.isArray(e.errores) && !e.limite && (e.message === 'plazo' || e.sinRespuesta || e.respuesta >= 500 || /^HTTP 5\d\d$/.test(e.message) || e instanceof TypeError || ['AbortError', 'TimeoutError', 'NetworkError'].includes(e.name));
    /* El envío quedó en duda: antes de pedir otro se revisa si llegó, para no duplicarlo. Se llama desde alFallar; devuelve true si se
       hizo cargo. { que: 'tu solicitud', donde: '«Mis trámites»', comprueba: () => Promise<bool>, llego } */
    function revisaSiLlego(e, form, { que, donde, comprueba, llego }) {
      if (!sinSaber(e)) return false;
      const aviso = form.querySelector('[data-estado-envio]'), botones = [...form.querySelectorAll('[data-accion="enviar"], button[type="submit"]')];
      const pinta = (clave, tono) => {
        const [titulo, texto] = di(clave, { que, donde }); aviso.classList.remove('aviso-bloqueo'); aviso.classList.toggle('aviso-advertencia', tono);
        aviso.querySelector('.aviso-texto').replaceChildren(el('strong', { class: 'aviso-titulo' }, titulo), el('span', {}, texto)); aviso.hidden = false;
      };
      const libera = () => { botones.forEach((b) => b.removeAttribute('aria-disabled')); aviso.focus(); };
      pinta('reviso', false);
      /* El formulario libera sus botones al terminar de fallar: se vuelven a detener justo después. */
      const espera = new Promise((ya) => setTimeout(() => { botones.forEach((b) => b.setAttribute('aria-disabled', 'true')); ya(); }, 0));
      /* Si la revisión tampoco contesta, no se queda esperando. */
      const limite = new Promise((_, mal) => setTimeout(() => mal(new Error('plazo')), c.revisaMs));
      Promise.all([espera.then(() => Promise.race([Promise.resolve().then(comprueba), limite])), new Promise((ya) => setTimeout(ya, 1200))]).then(([si]) => {
        if (si) { enviado(form); llego(); return; } pinta('no-llego', true); libera();
      }).catch(() => { pinta('no-se-sabe', true); libera(); });
      return true;
    }
    function dentro(lugar, clave, titulo, texto, accion) {
      lugar.querySelectorAll(`:scope > [data-aviso="${clave}"]`).forEach((x) => x.remove());
      const caja = el('div', { class: 'aviso', 'data-aviso': clave }); lugar.prepend(caja);
      const a = global.FormKit.aviso(caja, { tono: 'advertencia', titulo, texto, foco: true });
      a.querySelector('.aviso-texto').append(acciones([[accion[0], () => { a.remove(); accion[1](); }]])); return a;
    }
    /* { documento, van, de (bytes), continua } */
    function noTerminoDeSubir(lugar, { documento, van, de, continua }) {
      const mb = (b) => new Intl.NumberFormat('es-MX', { maximumFractionDigits: 1 }).format(b / 1048576), [titulo, texto] = di('archivo', { documento, van: mb(van), de: mb(de) });
      return dentro(lugar, 'archivo', titulo, texto, [T.continua, continua]);
    }
    /* Una consulta que falla no dice que no exista: dice que todavía no se sabe. { que: 'si está vigente', reintenta } */
    function noSePudoConsultar(lugar, { que, reintenta: otra }) { const [titulo, texto] = di('consultaFallo', { que }); return dentro(lugar, 'consulta', titulo, texto, [T.reintenta, otra]); }

    /* ---------- Ventanas ---------- */
    let abierta = null;
    function ventana(clave, { titulo, cuerpo = [], hacer, tapa, cierra }) {
      cierraVentana();
      const id = `sis-${clave}`, d = el('dialog', { class: `sis-ventana${tapa ? ' sis-ventana-tapa' : ''}`, 'data-ventana': clave, role: tapa ? 'dialog' : 'alertdialog', 'aria-labelledby': id },
        el('h2', { class: 'titulo-paso', id }, titulo), cuerpo, hacer ? acciones(hacer) : null), antes = document.activeElement;
      d.addEventListener('cancel', (e) => { e.preventDefault(); if (cierra) cierra(); });
      d.addEventListener('keydown', (e) => { if (tapa && e.key === 'Escape') e.preventDefault(); });
      /* El navegador puede cerrarla por su cuenta (Esc repetido, «Atrás» en el teléfono): la que tapa la pantalla se vuelve a abrir */
      const suelta = () => { if (abierta === d) { abierta = null; document.documentElement.removeAttribute('data-tapada'); } };
      let enfocado = null; d.addEventListener('focusin', (e) => { enfocado = e.target; });
      let quitada = false; d.close = () => { quitada = true; suelta(); HTMLDialogElement.prototype.close.call(d); };
      d.addEventListener('close', () => {
        if (tapa && !quitada) { d.showModal(); if (enfocado && enfocado.isConnected) enfocado.focus(); return; }
        suelta(); d.remove(); if (antes && antes.isConnected && !abierta) antes.focus();
      });
      abierta = d; document.body.append(d); document.documentElement.toggleAttribute('data-tapada', Boolean(tapa)); d.showModal(); return d;
    }
    function cierraVentana() { if (abierta) abierta.close(); }
    /* { titulo: 'Zutano Ejemplo ya revisó esta solicitud', texto, hacer } */
    const yaLoAtendio = ({ titulo, texto, hacer }) => ventana('otra', { titulo, cuerpo: [el('p', {}, texto)], hacer, cierra: cierraVentana });

    if (c.mantenimiento) Promise.resolve().then(c.mantenimiento).then(programaMantenimiento).catch(() => { /* sin datos: no se avisa */ });
    setInterval(() => { revisaMantenimiento(); revisaVersion(); }, 1000);
    document.addEventListener('visibilitychange', () => { revisaVersion(); });
    global.Avisos.listo = true;
    return { cargando, falla, noEncontrado, enMantenimiento, programaMantenimiento, revisaVersion, revisaSiLlego, noTerminoDeSubir, noSePudoConsultar, yaLoAtendio,
      pagina, quita, ventana, cierraVentana, abierta: () => abierta, hayAlgoAMedias, enviado, quitaFranja, configuracion: c, textos: T, problemas };
  }

  global.Avisos = { version: '1.0', listo: false, iniciar, pide, comprobar, periodo, piezas: { el, boton, icono, acciones }, TEXTOS };
}(window));
