/* =========================================================
   sistema.js · Páginas de error y avisos del sistema, para todas las pantallas (window.SISTEMA)

   Los 19 casos que aprobó Liber el 27/12/2026: 7 páginas completas y 12 avisos; 15 vienen del SIGO, con los textos ajustados
   a este trámite. Los textos, las direcciones y la conexión con el sistema están en app/sistema.config.js; aquí sólo se decide
   cuándo sale cada uno y cómo se ve:
     · los datos no llegan al abrir (evento «sistema:carga»: pide, lista o falla): falla, mantenimiento, sin internet o tarda;
     · el perfil no abre la sección;
     · la sesión: aviso dos minutos antes y, al terminar, volver a entrar sin perder lo escrito;
     · se va y vuelve el internet; viene un mantenimiento; hay una versión nueva.
   Las pantallas llaman a noEncontrado, revisaSiLlego, noTerminoDeSubir y yaLaAtendio. «No existe» y «Mantenimiento» con el
   sistema apagado son archivos aparte (404.html y mantenimiento.html): no pueden depender de este programa.
   La sesión y los permisos los decide el servidor (401 y 403); aquí sólo se explican.
   ========================================================= */
(function (global) {
  'use strict';
  const C = global.SISTEMA_CONFIG;
  const S = C.sesion;
  const main = () => document.getElementById('contenido');
  const MIN = 60000;
  function el(etiqueta, attrs, hijos) {
    const n = document.createElement(etiqueta);
    for (const [k, v] of Object.entries(attrs || {})) { if (k === 'texto') n.textContent = v; else n.setAttribute(k, v); }
    n.append(...(hijos || []).filter(Boolean));
    return n;
  }
  function icono(nombre) {
    const ns = 'http://www.w3.org/2000/svg';
    const s = document.createElementNS(ns, 'svg');
    s.setAttribute('class', 'icono');
    s.setAttribute('aria-hidden', 'true');
    const u = document.createElementNS(ns, 'use');
    u.setAttribute('href', `#i-${nombre}`);
    s.append(u);
    return s;
  }
  /* El texto de un caso, de tú o de usted, con lo que va entre llaves */
  function di(clave, valores = {}) {
    const x = C.textos[clave];
    const llena = (t) => t.replace(/\{(\w+)\}/g, (_, k) => valores[k] ?? '').replace(/^./, (c) => c.toLocaleUpperCase('es-MX'));
    const t = (C.usted() && x.u) || x.t || x.u;
    return Array.isArray(t) ? t.map(llena) : llena(t);
  }

  /* ----- Piezas ----- */
  const boton = (texto, hace, clase = 'btn-primario') => {
    const b = el('button', { type: 'button', class: `btn ${clase}`, texto });
    b.addEventListener('click', () => hace(b));
    return b;
  };
  /* acciones: [texto, dirección o función]; la primera es la principal */
  const acciones = (lista) => el('div', { class: 'sis-acciones' }, lista.map(([texto, hace], i) => {
    const clase = i ? 'btn-secundario' : 'btn-primario';
    return typeof hace === 'string' ? el('a', { class: `btn ${clase}`, href: hace, texto }) : boton(texto, hace, clase);
  }));
  const reintenta = [[C.textos.reintenta.t, () => global.location.reload()]];
  function ayuda() {
    const [titulo, texto] = di('ayuda', { sede: C.sede });
    return el('div', { class: 'aviso' }, [icono('info'), el('div', { class: 'aviso-texto' }, [el('strong', { class: 'aviso-titulo', texto: titulo }), C.usted()
      ? el('p', {}, ['Consulte ', el('a', { href: C.ayudaDelPersonal, texto: 'Ayuda' }), ' o escriba a ', el('a', { href: `mailto:${C.soporte}`, texto: C.soporte }), '.'])
      : el('p', {}, [`${texto} También puedes buscar tu duda en la `, el('a', { href: C.ayudaDeLaPersona, target: '_blank', rel: 'noopener' }, ['página de ayuda', el('span', { class: 'solo-lector', texto: ' (se abre en otra pestaña)' })]), '.'])])]);
  }
  /* Quita lo que se haya puesto y devuelve la pantalla como estaba */
  function quita() {
    const m = main();
    if (!m || !m.dataset.sistema) return;
    delete m.dataset.sistema;
    m.querySelectorAll(':scope > .sis').forEach((x) => x.remove());
  }
  function pon(clave, nodo) {
    const m = main();
    quita();
    m.dataset.sistema = clave;
    m.prepend(nodo);
    const titulo = nodo.querySelector('h2');
    titulo.tabIndex = -1;
    titulo.focus({ preventScroll: true });
    global.scrollTo(0, 0);
  }
  /* Página completa: { icono, valores (del texto), dato: [rótulo, valor], hacer: [[texto, a dónde]…] } */
  function pintaPagina(clave, { icono: i, valores, dato, hacer }) {
    const [titulo, texto] = di(clave, valores);
    pon(clave, el('section', { class: 'sis sis-hoja' }, [el('div', { class: 'sis-imagen', 'aria-hidden': 'true' }), el('div', { class: 'sis-lado' }, [
      icono(i), el('h2', { class: 'titulo-paso', texto: titulo }), el('p', { class: 'sis-texto', texto }),
      dato ? el('p', { class: 'sis-dato' }, [el('span', { texto: `${dato[0]}: ` }), el('strong', { texto: dato[1] })]) : null,
      acciones(hacer), ayuda()].filter(Boolean))]));
  }
  /* Un aviso en lugar de la lista que no llegó, con el título de la pantalla */
  function pintaEnLugar(clave, { tono, icono: i }) {
    const m = main();
    const [titulo, texto] = di(clave);
    const deLaPantalla = ([...m.querySelectorAll('.titulo-paso')].find((x) => !x.closest('[hidden]') && x.textContent.trim()) || {}).textContent;
    pon(clave, el('section', { class: 'sis' }, [el('h2', { class: 'titulo-paso', texto: deLaPantalla || document.title.split(' · ')[0] }),
      el('div', { class: `aviso${tono ? ` aviso-${tono}` : ''}`, role: 'status' }, [icono(i), el('div', { class: 'aviso-texto' }, [
        el('strong', { class: 'aviso-titulo', texto: titulo }), el('p', { texto }), acciones(reintenta.map(([t, h]) => [t, h]))])])]));
  }

  /* ----- Los datos no llegan al abrir la pantalla ----- */
  let llegaron = false;
  let espera = 0;
  const cuando = () => { const d = new Date(); return `${new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', day: '2-digit', month: '2-digit', year: 'numeric' }).format(d)}, ${new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d)}`; };
  function falla() {
    if (!C.usted()) { pintaPagina('falla', { icono: 'error', hacer: [...reintenta, ['Ir al inicio', C.inicio]] }); return; }
    // Lo que soporte necesita para buscar la falla: la pantalla, la versión y la hora; ningún dato de la persona
    const datos = `${document.title.split(' · ')[0]} · versión ${C.version} · ${cuando()}`;
    pintaPagina('falla', { icono: 'error', dato: ['Para soporte', datos], hacer: [...reintenta, ['Copiar los datos', (b) => Promise.resolve().then(() => global.navigator.clipboard.writeText(datos)).then(() => { b.textContent = 'Datos copiados'; }, () => { b.textContent = 'Cópielos de arriba'; })]] });
  }
  /* «hoy a las 19:00», si se conoce el periodo del mantenimiento (se recuerda de la última visita) */
  function regresa() {
    let guardado = null;
    try { guardado = periodo(global.localStorage.getItem('apd.mantenimiento')); } catch (e) { /* sin almacenamiento */ }
    return guardado && enCurso(guardado) ? `hoy a las ${guardado.hasta}` : 'más tarde';
  }
  const mantenimiento = () => pintaPagina('mantenimiento', { icono: 'reloj', valores: { cuando: regresa() }, hacer: reintenta });
  function sinInternet() {
    pintaEnLugar('internet', { tono: 'advertencia', icono: 'alerta' });
    global.addEventListener('online', () => global.location.reload(), { once: true });
  }
  document.addEventListener('sistema:carga', ({ detail }) => {
    clearTimeout(espera);
    if (llegaron || C.aparte || C.sinDatos) return;
    const m = main();
    if (detail.estado === 'lista') { llegaron = true; if (m && m.dataset.sistema === 'tarda') quita(); return; }
    if (!m || m.dataset.sistema === 'permiso') return;
    if (detail.estado === 'pide') { espera = setTimeout(() => { C.pintaMenu(); pintaEnLugar('tarda', { icono: 'reloj' }); }, 10000); return; }
    const { respuesta, name } = detail.error || {};
    C.pintaMenu();
    if (respuesta === 503) mantenimiento();
    else if (name === 'TypeError') sinInternet(); // fetch no llegó al servidor
    else falla();
  });

  /* ----- El enlace trae un folio que no existe o que es de otra persona ----- */
  /* { que: «ese trámite», folio, hacer: [[texto, a dónde]…] } La misma respuesta si no existe que si es ajeno: decir «no es
     tuyo» confirmaba que existe. El folio sólo se repite si tiene forma de folio (auditoría 2026-10-19, E1-02). */
  function noEncontrado({ que, folio, hacer }) {
    pintaPagina('registro', { icono: 'archivo', valores: { que }, dato: C.pareceFolio(folio) ? [di('folio'), folio] : null, hacer });
  }

  /* ----- El perfil no abre la sección ----- */
  function revisaPerfil() {
    const sin = C.perfilSinPermiso();
    if (!sin) return;
    C.pintaMenu(true);
    pintaPagina('permiso', { icono: 'info', dato: ['Entró como', sin.nombre], hacer: [['Ir a mi inicio', sin.inicio]] });
  }

  /* ----- Lo que está a medias: campos tocados que siguen en la página, sin contar buscadores ni filtros ----- */
  const tocados = new Set();
  const conArchivo = new Set(); // aparte: el campo se vacía al recibir el archivo, y la ficha queda
  function toca(e) {
    const c = e.target;
    if (!c || !c.matches || !c.matches('input, textarea, select') || c.type === 'search' || !c.closest('main') || c.closest('[role="search"], .sis')) return;
    // Lo que escribe la página no cuenta: sólo lo que hace la persona (o un archivo que eligió)
    if (c.type === 'file') { if (c.files.length) conArchivo.add(c); return; }
    if (e.isTrusted || document.activeElement === c) tocados.add(c);
  }
  document.addEventListener('input', toca, true);
  document.addEventListener('change', toca, true);
  // Una pantalla avisa que algo quedó a medias aunque la persona no lo haya escrito en un campo
  document.addEventListener('sistema:toca', (e) => tocados.add(e.target), true);
  document.addEventListener('drop', (e) => {
    const f = e.target.closest && e.target.closest('main form');
    if (f && e.dataTransfer && e.dataTransfer.files.length) conArchivo.add(e.target);
  }, true);
  document.addEventListener('formkit:enviado', () => { tocados.clear(); conArchivo.clear(); }, true);
  const aLaVista = (c) => { const f = c.closest('form'); return c.isConnected && !(f && f.hidden); };
  const hayAlgoAMedias = () => [...conArchivo].some(aLaVista) || [...tocados].some((c) => aLaVista(c) && (['checkbox', 'radio'].includes(c.type) ? c.checked : c.value));

  /* ----- Ventanas ----- */
  let abierta = null;
  function ventana(clave, { icono: i, titulo, cuerpo, hacer, tapa, cierra }) {
    if (abierta) abierta.remove();
    const id = `sis-${clave}`;
    const d = el('dialog', { class: `sis-ventana${tapa ? ' sis-ventana-tapa' : ''}`, 'data-ventana': clave, role: tapa ? 'dialog' : 'alertdialog', 'aria-labelledby': id },
      [el('div', { class: 'sis-ventana-lado' }, [i ? icono(i) : null, el('h2', { class: 'titulo-paso', id, texto: titulo }), ...cuerpo, hacer ? acciones(hacer) : null].filter(Boolean))]);
    d.addEventListener('cancel', (e) => { e.preventDefault(); if (cierra) cierra(); });
    // El navegador cierra la ventana si se repite Esc, aunque se le pida que no: la que tapa la pantalla se vuelve a abrir
    d.addEventListener('keydown', (e) => { if (tapa && e.key === 'Escape') e.preventDefault(); });
    d.addEventListener('close', () => {
      if (tapa && abierta === d && !d.hasAttribute('data-quitada')) { d.showModal(); return; }
      if (abierta === d) abierta = null;
      d.remove();
      if (!abierta) document.documentElement.removeAttribute('data-tapada');
    });
    abierta = d;
    document.body.append(d);
    document.documentElement.toggleAttribute('data-tapada', Boolean(tapa)); // lo tapado tampoco se imprime (sistema.css)
    d.showModal();
    return d;
  }
  const cierraVentana = () => { if (abierta) { abierta.setAttribute('data-quitada', ''); abierta.close(); } };

  /* ----- La sesión (regla del SIGO: una hora sin uso, 12 horas como máximo; aviso dos minutos antes) ----- */
  let anotada = 0;
  let de = null; // de quién es la sesión que está abierta
  let salio = false;
  // Salir de la página sin la pregunta «¿Seguro que quieres salir?»: la sesión ya terminó y la persona lo decidió
  global.addEventListener('beforeunload', (e) => { if (salio) e.stopImmediatePropagation(); });
  const ve = (a) => { salio = true; global.location.href = a; };
  /* Escribir, tocar o elegir un archivo cuenta como uso; se anota cada 15 segundos cuando mucho */
  function usa(e) {
    if (!de || (abierta && abierta.dataset.ventana !== 'otra') || (e && e.target.closest && e.target.closest('[data-menu-de-pruebas]'))) return;
    if (Date.now() - anotada < 15000) return;
    if (S.queda().ms <= 0) { revisaSesion(); return; }
    anotada = Date.now();
    S.usa();
  }
  for (const tipo of ['pointerdown', 'keydown', 'input', 'change']) document.addEventListener(tipo, usa, { capture: true, passive: true });
  const cierraYSale = () => { S.cierra(); ve(C.inicio); };
  const reloj = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  function avisaSesion(queda) {
    const cuenta = el('strong', { class: 'sis-reloj', 'data-reloj': '', texto: reloj(queda.ms) });
    const sigue = () => { anotada = Date.now(); if (!queda.maximo) S.usa(); else avisoMaximo = true; cierraVentana(); };
    const texto = el('p', {}, ['Se cierra en ', cuenta, queda.maximo ? `. ${di('sesion-maximo')}` : '.']);
    ventana('sesion-aviso', { titulo: di('sesion-aviso')[0], cuerpo: [texto], cierra: sigue, hacer: [[queda.maximo ? 'Entendido' : 'Seguir aquí', sigue], ['Cerrar sesión', cierraYSale]] });
  }
  let avisoMaximo = false;
  /* Terminó: con algo a medias se tapa la pantalla y se vuelve a entrar ahí mismo; sin nada, la persona va a «Entra a tu
     cuenta», que dice por qué y la regresa. El personal entra por su propio acceso: siempre ahí mismo. */
  function terminaSesion(aMedias) {
    if (!S.aqui() && !aMedias) { ve(S.entrar()); return; }
    const [titulo, texto] = di(aMedias ? 'sesion-fin' : 'sesion');
    const deQuien = S.quien(de);
    const cuerpo = [el('p', { texto }),
      el('p', { 'data-cuenta-sesion': '' }, [el('span', { class: 'texto-gris', texto: '…' }), el('br'), el('strong', { texto: '…' })])];
    const error = el('p', { class: 'error', role: 'alert', id: 'sis-error', hidden: '' });
    const clave = el('input', { class: 'control', id: 'sis-contrasena', type: 'password', autocomplete: 'current-password', 'aria-describedby': 'sis-error' });
    const form = el('form', { action: '#', method: 'post', novalidate: '' }, [el('div', { class: 'campo' }, [el('label', { class: 'etiqueta', for: 'sis-contrasena', texto: 'Contraseña' }), clave, error]),
      el('div', { class: 'sis-acciones' }, [boton('Salir', cierraYSale, 'btn-secundario'), el('button', { type: 'submit', class: 'btn btn-primario', texto: aMedias ? 'Entrar y continuar' : 'Entrar' })])]);
    const dice = (t) => { error.textContent = t; error.hidden = false; clave.setAttribute('aria-invalid', 'true'); clave.focus(); };
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!clave.value) { dice(di('clave-falta')); return; }
      const boto = form.querySelector('[type="submit"]');
      if (boto.getAttribute('aria-disabled')) return;
      boto.setAttribute('aria-disabled', 'true');
      deQuien.then((q) => q.comprueba(clave.value).then((bien) => {
        if (!bien) { dice(di('clave-mal')); return; }
        q.entra();
        avisoMaximo = false;
        anotada = Date.now();
        cierraVentana();
      })).catch(() => dice(di('clave-falla'))).finally(() => boto.removeAttribute('aria-disabled'));
    });
    const d = ventana('sesion-fin', { tapa: true, titulo, cuerpo: [...cuerpo, form] });
    deQuien.then((q) => { d.querySelector('[data-cuenta-sesion] span').textContent = q.rotulo; d.querySelector('[data-cuenta-sesion] strong').textContent = q.cuenta; });
    clave.focus();
  }
  function revisaSesion() {
    if (C.aparte) return;
    if (abierta && abierta.dataset.ventana === 'sesion-fin') {
      // Entró otra vez en otra pestaña con la misma cuenta: aquí también continúa
      if (S.queda().ms > 0 && S.cual() === de) cierraVentana();
      return;
    }
    if (!de) { de = S.cual(); return; }
    const queda = S.queda();
    if (queda.ms <= 0) { S.cual(); terminaSesion(hayAlgoAMedias()); return; }
    const avisando = abierta && abierta.dataset.ventana === 'sesion-aviso';
    if (!S.cual()) { de = null; if (avisando) cierraVentana(); return; } // salió en otra pestaña: se dice al guardar
    if (queda.ms > S.avisa) { if (avisando) cierraVentana(); return; }
    if (avisando) abierta.querySelector('[data-reloj]').textContent = reloj(queda.ms);
    else if (!abierta && !(queda.maximo && avisoMaximo)) avisaSesion(queda);
  }

  /* ----- Avisos que llegan solos: fijos arriba, con su ✕ (estándar, FormKit.aviso con llega) ----- */
  function franja(clave, { tono, titulo, texto, accion }) {
    const m = main();
    if (!m || m.dataset.sistema || !global.FormKit) return null;
    quitaFranja(clave);
    const caja = el('div', { class: 'aviso', 'data-franja': clave });
    m.prepend(caja);
    const a = FormKit.aviso(caja, { tono: tono || 'neutro', titulo, texto: accion ? el('div', { class: 'sis-acciones' }, [boton(accion[0], accion[1], 'btn-secundario')]) : texto, llega: true });
    return a;
  }
  const quitaFranja = (clave) => document.querySelectorAll(`[data-franja="${clave}"]`).forEach((x) => { x.remove(); document.documentElement.style.scrollPaddingTop = ''; });

  /* ----- El internet, con la pantalla abierta ----- */
  /* Con un formulario a la vista, el texto que habla de él; si no, el de una lista */
  const delInternet = (clave) => { const [titulo, conForma, sinForma] = di(clave); return { titulo, texto: llena() ? conForma : sinForma }; };
  const llena = () => Boolean(document.querySelector('main form:not([hidden]):not([role="search"])'));
  let sinRed = false;
  global.addEventListener('offline', () => {
    if (C.aparte || !main() || main().dataset.sistema) return;
    sinRed = true;
    quitaFranja('con-red');
    franja('sin-red', { tono: 'advertencia', ...delInternet('sin-red') });
  });
  global.addEventListener('online', () => {
    if (!sinRed) return;
    sinRed = false;
    quitaFranja('sin-red');
    franja('con-red', { tono: 'ok', ...delInternet('con-red') });
  });

  /* ----- Viene un mantenimiento («AAAA-MM-DD HH:MM-HH:MM»): desde una hora antes ----- */
  function periodo(valor) {
    const m = String(valor || '').match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})-(\d{2}:\d{2})$/);
    return m ? { dia: m[1], desde: m[2].replace(/^0/, ''), hasta: m[3].replace(/^0/, ''), min: [m[2], m[3]].map((h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3))) } : null;
  }
  const ahoraMin = () => { const [h, m] = new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).split(':'); return Number(h) * 60 + Number(m); };
  let hoy = '';
  // Si los datos no llegaron, el día es el del reloj
  const hoyReal = () => new Date().toLocaleString('sv-SE', { timeZone: 'America/Mexico_City' }).slice(0, 10);
  const enCurso = (p) => p.dia === (hoy || hoyReal()) && ahoraMin() < p.min[1];
  let programado = null;
  function revisaMantenimiento() {
    if (C.aparte || !programado || programado.dia !== hoy) return;
    const falta = programado.min[0] - ahoraMin();
    const clave = 'apd.mantenimiento.visto';
    const cual = `${programado.dia} ${programado.desde}`;
    if (falta > 60 || ahoraMin() >= programado.min[1]) { quitaFranja('mantenimiento'); return; }
    try { if (global.sessionStorage.getItem(clave) === cual) return; } catch (e) { /* sin almacenamiento: sale en cada pantalla */ }
    if (document.querySelector('[data-franja="mantenimiento"]')) return;
    const [titulo, texto] = di('mantenimiento-aviso', programado);
    const a = franja('mantenimiento', { titulo, texto });
    const x = a && a.querySelector('.aviso-quitar');
    if (x) x.addEventListener('click', () => { try { global.sessionStorage.setItem(clave, cual); } catch (e) { /* sin almacenamiento */ } });
  }
  function leeMantenimiento({ hoy: dia, valor, prueba }) {
    hoy = dia;
    programado = periodo(valor);
    // La página fija de mantenimiento (mantenimiento.html) dice a qué hora regresar con lo que se leyó en la última visita
    if (prueba) { revisaMantenimiento(); return; } // el simulado en el menú de pruebas no se recuerda
    try { if (programado) global.localStorage.setItem('apd.mantenimiento', valor); else global.localStorage.removeItem('apd.mantenimiento'); } catch (e) { /* sin almacenamiento */ }
    revisaMantenimiento();
  }

  /* ----- Hay una versión nueva: se pregunta cada 10 minutos con la pantalla a la vista, y sólo se dice sin nada a medias ----- */
  let preguntada = Date.now();
  function revisaVersion(ya) {
    if (C.aparte || document.hidden || (ya !== true && Date.now() - preguntada < 10 * MIN)) return;
    preguntada = Date.now();
    global.fetch('VERSION', { cache: 'no-store' }).then((r) => (r.ok ? r.text() : '')).then((v) => {
      const nueva = v.trim();
      if (!/^\d[\d.]*$/.test(nueva) || nueva === C.version || hayAlgoAMedias() || document.querySelector('[data-franja="version"]')) return;
      franja('version', { titulo: C.textos.version.t[0], accion: [C.textos.version.t[1], () => global.location.reload()] });
    }).catch(() => { /* sin red: se pregunta después */ });
  }

  /* ----- El envío tardó: antes de pedir que se envíe otra vez, se revisa si llegó, para no duplicarlo ----- */
  /* { que: «tu solicitud», comprueba: () => Promise<bool>, llego: () => … } Se llama desde alFallar del formulario; devuelve true
     si se hizo cargo (sólo cuando se venció el plazo). */
  function revisaSiLlego(e, form, { que, comprueba, llego }) {
    if (!e || e.message !== 'plazo') return false;
    const aviso = form.querySelector('[data-estado-envio]');
    const botones = [...form.querySelectorAll('[data-accion="enviar"]')];
    const pinta = (clave, tono) => {
      const [titulo, texto] = di(clave, { que });
      aviso.classList.remove('aviso-bloqueo');
      aviso.classList.toggle('aviso-advertencia', tono === 'advertencia');
      aviso.querySelector('.aviso-texto').replaceChildren(el('strong', { class: 'aviso-titulo', texto: titulo }), el('span', { texto }));
      aviso.hidden = false;
    };
    pinta('reviso');
    // El núcleo libera el botón al terminar: aquí sigue ocupado mientras se revisa
    setTimeout(() => botones.forEach((b) => b.setAttribute('aria-disabled', 'true')), 0);
    Promise.all([comprueba(), new Promise((listo) => setTimeout(listo, 1200))]).then(([si]) => {
      if (si) { salio = true; llego(); return; }
      pinta('no-llego', 'advertencia');
      botones.forEach((b) => b.removeAttribute('aria-disabled'));
      aviso.focus();
    }).catch(() => {
      pinta('no-se-sabe', 'advertencia');
      botones.forEach((b) => b.removeAttribute('aria-disabled'));
    });
    return true;
  }

  /* ----- El documento no terminó de subir -----
     { documento, van, de (en bytes), continua } En la prueba los archivos no salen del navegador: lo usará la conexión con el
     servidor, que sube cada documento antes que el formulario. */
  function noTerminoDeSubir(lugar, { documento, van, de, continua }) {
    const mb = (b) => new Intl.NumberFormat('es-MX', { maximumFractionDigits: 1 }).format(b / 1048576);
    const [titulo, texto] = di('archivo', { documento, van: mb(van), de: mb(de) });
    const caja = el('div', { class: 'aviso', 'data-subida': '' });
    lugar.prepend(caja);
    const a = FormKit.aviso(caja, { tono: 'advertencia', titulo, texto, foco: true });
    a.querySelector('.aviso-texto').append(acciones([['Continuar la subida', () => { a.remove(); continua(); }]]));
    return a;
  }

  /* ----- Otra persona ya la atendió ----- */
  function yaLaAtendio({ titulo, texto, hacer }) {
    ventana('otra', { titulo, cuerpo: [el('p', { texto })], hacer, cierra: cierraVentana });
  }

  /* ----- Al abrir ----- */
  function abre() {
    if (!main()) return;
    revisaPerfil();
    if (new URLSearchParams(global.location.search).get('fin') === '1') {
      const [dice, texto] = di('sesion');
      const titulo = document.querySelector('main form .titulo-paso');
      const a = el('div', { class: 'aviso', role: 'status', 'data-sesion-termino': '' }, [icono('info'), el('div', { class: 'aviso-texto' }, [el('strong', { class: 'aviso-titulo', texto: dice }),
        el('p', { texto })])]);
      if (titulo) titulo.after(a);
    }
    // La pantalla que se abre ya es uso; en las del personal, la prueba empieza una sesión nueva si la anterior terminó
    if (S.cual()) S.usa(S.queda().ms <= 0);
    revisaSesion();
    global.addEventListener('sistema:pregunta-version', () => revisaVersion(true));
    setInterval(() => { revisaSesion(); revisaMantenimiento(); revisaVersion(); }, 1000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { revisaSesion(); revisaVersion(); } });
    C.mantenimiento().then(leeMantenimiento).catch(() => { /* sin datos: ya lo dijo la página */ });
  }
  document.addEventListener('DOMContentLoaded', abre);

  global.SISTEMA = { noEncontrado, revisaSiLlego, noTerminoDeSubir, yaLaAtendio };
}(window));
