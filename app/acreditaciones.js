/* acreditaciones.js · «Consulta de acreditaciones» (personal; sesión de trabajo del 23/10/2026): el padrón, para abrir la ficha de
   una acreditación y cancelarla (P120). Las credenciales por entregar y las reposiciones por atender tienen su propia página
   desde el 22/12/2026 (credenciales.js y reposiciones.js; decisión de Liber). Lee los datos ficticios y lo registrado en la
   prueba (APD.cargar); en la etapa 3 los da la API del personal. El perfil de la prueba llega en ?perfil= y pasa a la ficha. */
(function () {
  'use strict';
  const { el, estado } = APD;
  const P = APD_PERSONAL;
  const form = document.getElementById('filtros');
  const $ = (s) => document.querySelector(s);
  const perfil = P.perfilDePrueba();
  const ficha = (numero) => `acreditacion.html?numero=${encodeURIComponent(numero)}${perfil !== 'revision_cotejo' ? `&perfil=${perfil}` : ''}`;

  /* La búsqueda no se envía: Enter sólo filtra */
  form.addEventListener('submit', (e) => { e.preventDefault(); e.stopImmediatePropagation(); filtra(true, true); }, true);
  FormKit.iniciar(form, {});
  const norm = APD.normalizaBusqueda;
  /* Filtros por acreditación y por situación (22/12/2026), como en «Grupos terminados»; en teléfono, tras el botón «Filtrar».
     «Vencida» junta las que ya no se renuevan y las que todavía sí */
  const buscar = document.getElementById('buscar');
  const fTipo = document.getElementById('f_tipo');
  const fSituacion = document.getElementById('f_situacion');
  const SELECTS = [fTipo, fSituacion];
  const bF = $('[data-filtrar]');
  bF.addEventListener('click', () => {
    const abrir = bF.getAttribute('aria-expanded') !== 'true';
    bF.setAttribute('aria-expanded', String(abrir));
    document.getElementById('filtros-extra').dataset.plegado = String(!abrir);
  });
  let filas = [];

  /* De 25 en 25, por número (auditoría 2026-12-12, C3-01; propuesta para Liber, como la bandeja de «Solicitudes por
     revisar»). La cuenta de arriba sigue siendo la de todas las que coinciden. */
  const nav = $('[data-paginacion]');
  const POR_PAGINA = 25;
  let pagina = 1;
  nav.addEventListener('formkit:pagina', (e) => { pagina = e.detail.pagina; filtra(false); guardaBusqueda(); });

  /* La búsqueda, los filtros y la página se conservan en esta pestaña (auditoría 2026-12-12, C4-02), no en la dirección: la búsqueda
     puede llevar un nombre o una CURP (decisión C4-03 del 20/10, como «Citas»). Vuelven al recargar, con «Atrás» y con
     «← Consulta de acreditaciones» desde la ficha; si se llega de otra pantalla, empieza sin búsqueda. */
  const CLAVE_BUSQUEDA = 'apd.acreditaciones.buscar';
  function guardaBusqueda() {
    const v = buscar.value;
    const [tipo, situacion] = SELECTS.map((s) => s.value);
    try {
      if (norm(v) || tipo || situacion || pagina > 1) sessionStorage.setItem(CLAVE_BUSQUEDA, JSON.stringify({ v, tipo, situacion, pagina }));
      else sessionStorage.removeItem(CLAVE_BUSQUEDA);
    } catch (e) { /* sin almacenamiento */ }
  }
  {
    const tipo = (performance.getEntriesByType('navigation')[0] || {}).type;
    const deLaFicha = /\/acreditacion\.html/.test(document.referrer || '');
    try {
      const b = JSON.parse(sessionStorage.getItem(CLAVE_BUSQUEDA) || 'null');
      if (b && typeof b.v === 'string' && (['back_forward', 'reload'].includes(tipo) || deLaFicha)) {
        buscar.value = b.v;
        fTipo.value = b.tipo || '';
        fSituacion.value = b.situacion || '';
        pagina = Math.max(1, Number(b.pagina) || 1);
      } else sessionStorage.removeItem(CLAVE_BUSQUEDA);
    } catch (e) { /* sin almacenamiento o dañado: sin búsqueda */ }
  }

  function filtra(anuncia, desdeUno) {
    if (desdeUno) pagina = 1;
    const q = norm(buscar.value);
    const puestos = SELECTS.filter((s) => s.value);
    const coinciden = filas.filter((f) => (!q || f.clave.includes(q)) && (!fTipo.value || f.tipo === fTipo.value) && (!fSituacion.value || f.situacion === fSituacion.value));
    const n = coinciden.length;
    const tam = Number(nav.dataset.tamano) || POR_PAGINA;
    pagina = Math.min(Math.max(1, pagina), Math.max(1, Math.ceil(n / tam)));
    const enPagina = new Set(coinciden.slice((pagina - 1) * tam, pagina * tam));
    for (const f of filas) f.tr.hidden = !enPagina.has(f);
    nav.hidden = n <= POR_PAGINA;
    if (FormKit.paginacion) FormKit.paginacion(nav, { total: n, pagina });
    const tabla = $('[data-acreditaciones-tabla]');
    tabla.querySelector('[data-tabla-vacia]').hidden = n > 0;
    bF.textContent = puestos.length ? `Filtrar (${APD.plural(puestos.length, 'activo', 'activos')})` : 'Filtrar';
    const con = [q ? `búsqueda «${buscar.value.trim()}»` : '', ...puestos.map((s) => s.selectedOptions[0].textContent)].filter(Boolean);
    const texto = con.length ? `${APD.plural(n, 'acreditación coincide', 'acreditaciones coinciden')} (${con.join(' · ')}).` : `${APD.plural(filas.length, 'acreditación', 'acreditaciones')} en el padrón.`;
    APD.escribe($('[data-cuenta]'), texto);
    if (anuncia && FormKit.anuncia) FormKit.anuncia(texto);
    tabla.dispatchEvent(new CustomEvent('formkit:tabla'));
  }
  let espera = 0;
  SELECTS.forEach((s) => s.addEventListener('change', () => { filtra(true, true); guardaBusqueda(); }));
  buscar.addEventListener('input', () => { guardaBusqueda(); clearTimeout(espera); espera = setTimeout(() => { filtra(true, true); guardaBusqueda(); }, 350); });

  APD.cargar().then((datos) => {
    P.pintaSesion($('[data-sesion-personal]'), 'acreditaciones', perfil);
    const persona = Object.fromEntries(datos.solicitante.map((p) => [p.id, p]));

    /* El padrón, por número */
    filas = datos.acreditacion.slice().sort((x, y) => x.numero.localeCompare(y.numero)).map((a) => {
      const p = persona[a.solicitante_id] || {};
      const sit = APD.situacion(datos, a);
      const v = APD.vigencia(sit, { personal: true, renovada: APD.renovadaCon(datos, a) });
      const quien = APD.nombreCompleto(p);
      const tr = el('tr', { 'data-numero': a.numero }, [
        el('td', {}, [el('span', { class: 'mono', texto: a.numero })]),
        el('td', { texto: quien }),
        el('td', { texto: APD.TIPOS[a.tipo_acreditacion] }),
        el('td', {}, [estado(v.texto, v.tono)]),
        el('td', {}, [el('a', { class: 'btn btn-secundario btn-chico', href: ficha(a.numero), 'aria-label': `Ver la acreditación ${a.numero} de ${quien}`, texto: 'Ver' })])
      ]);
      return { tr, tipo: a.tipo_acreditacion, situacion: /^vencida/.test(sit) ? 'vencida' : sit, clave: norm(`${a.numero} ${a.numero.replace(/-/g, '')} ${quien} ${p.curp || ''}`) };
    });
    $('[data-filas]').replaceChildren(...filas.map((f) => f.tr));
    filtra(false);
  }).catch(() => {
    // Un solo mensaje (auditoría 2026-12-12, B5-01): sin la búsqueda, la tabla ni su texto de vacío
    for (const t of document.querySelectorAll('[data-acreditaciones-tabla], #filtros, [data-paginacion]')) t.hidden = true;
    $('[data-cuenta]').textContent = 'No se pudieron cargar las acreditaciones. Intente de nuevo más tarde.';
  });
}());
