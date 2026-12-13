/* acreditaciones.js · «Acreditaciones» (personal; sesión de trabajo del 23/10/2026): las reposiciones de credencial por
   atender (P140) y la consulta del padrón, para abrir la ficha de una acreditación y cancelarla (P120) o atender su
   reposición. Lee los datos ficticios y lo registrado en la prueba (APD.cargar); en la etapa 3 los da la API del personal.
   El perfil de la prueba llega en ?perfil= y pasa a la ficha. */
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
  let filas = [];

  /* De 25 en 25, por número (auditoría 2026-12-12, C3-01; propuesta para Liber, como la bandeja de «Solicitudes por
     revisar»). La cuenta de arriba sigue siendo la de todas las que coinciden. */
  const nav = $('[data-paginacion]');
  const POR_PAGINA = 25;
  let pagina = 1;
  nav.addEventListener('formkit:pagina', (e) => { pagina = e.detail.pagina; filtra(false); guardaBusqueda(); });

  /* La búsqueda y la página se conservan en esta pestaña (auditoría 2026-12-12, C4-02), no en la dirección: la búsqueda
     puede llevar un nombre o una CURP (decisión C4-03 del 20/10, como «Citas»). Vuelven al recargar, con «Atrás» y con
     «← Acreditaciones» desde la ficha; si se llega de otra pantalla, empieza sin búsqueda. */
  const CLAVE_BUSQUEDA = 'apd.acreditaciones.buscar';
  function guardaBusqueda() {
    const v = document.getElementById('buscar').value;
    try {
      if (norm(v) || pagina > 1) sessionStorage.setItem(CLAVE_BUSQUEDA, JSON.stringify({ v, pagina }));
      else sessionStorage.removeItem(CLAVE_BUSQUEDA);
    } catch (e) { /* sin almacenamiento */ }
  }
  {
    const tipo = (performance.getEntriesByType('navigation')[0] || {}).type;
    const deLaFicha = /\/acreditacion\.html/.test(document.referrer || '');
    try {
      const b = JSON.parse(sessionStorage.getItem(CLAVE_BUSQUEDA) || 'null');
      if (b && typeof b.v === 'string' && (['back_forward', 'reload'].includes(tipo) || deLaFicha)) {
        document.getElementById('buscar').value = b.v;
        pagina = Math.max(1, Number(b.pagina) || 1);
      } else sessionStorage.removeItem(CLAVE_BUSQUEDA);
    } catch (e) { /* sin almacenamiento o dañado: sin búsqueda */ }
  }

  function filtra(anuncia, desdeUno) {
    if (desdeUno) pagina = 1;
    const q = norm(document.getElementById('buscar').value);
    const coinciden = filas.filter((f) => !q || f.clave.includes(q));
    const n = coinciden.length;
    const tam = Number(nav.dataset.tamano) || POR_PAGINA;
    pagina = Math.min(Math.max(1, pagina), Math.max(1, Math.ceil(n / tam)));
    const enPagina = new Set(coinciden.slice((pagina - 1) * tam, pagina * tam));
    for (const f of filas) f.tr.hidden = !enPagina.has(f);
    nav.hidden = n <= POR_PAGINA;
    if (FormKit.paginacion) FormKit.paginacion(nav, { total: n, pagina });
    const tabla = $('[data-acreditaciones-tabla]');
    tabla.querySelector('[data-tabla-vacia]').hidden = n > 0;
    const texto = q ? `${APD.plural(n, 'acreditación coincide', 'acreditaciones coinciden')} con la búsqueda.` : `${APD.plural(filas.length, 'acreditación', 'acreditaciones')} en el padrón.`;
    APD.escribe($('[data-cuenta]'), texto);
    if (anuncia && FormKit.anuncia) FormKit.anuncia(texto);
    tabla.dispatchEvent(new CustomEvent('formkit:tabla'));
  }
  let espera = 0;
  document.getElementById('buscar').addEventListener('input', () => { guardaBusqueda(); clearTimeout(espera); espera = setTimeout(() => { filtra(true, true); guardaBusqueda(); }, 350); });

  APD.cargar().then((datos) => {
    P.pintaSesion($('[data-sesion-personal]'), 'acreditaciones', perfil);
    // El directivo (P201, 26/10/2026) no atiende reposiciones: no ve «Reposiciones por atender»
    if (P.soloConsultaReposicion(perfil)) $('[data-reposiciones]').hidden = true;
    const persona = Object.fromEntries(datos.solicitante.map((p) => [p.id, p]));
    const porId = Object.fromEntries(datos.acreditacion.map((a) => [a.id, a]));

    /* Credenciales por entregar (P203): aprobadas sin acreditación (por emitir) y emitidas en el sistema sin entregar ni
       cancelar; primero las de examen más antiguo. El directivo no entrega (P201) */
    if (P.soloConsultaReposicion(perfil)) $('[data-por-entregar]').hidden = true;
    else {
      const examenDe = (s) => {
        const ins = datos.inscripcion.filter((i) => i.solicitud_id === s.id).map((i) => i.id);
        return datos.examen.filter((x) => ins.includes(x.inscripcion_id)).map((x) => String(x.presentado_en).slice(0, 10)).sort().pop() || '';
      };
      const pendientes = datos.solicitud.map((s) => {
        const a = datos.acreditacion.find((x) => x.solicitud_id === s.id && x.origen === 'sistema');
        if (a ? a.entregada_en || a.cancelada_en : s.estado !== 'aprobada') return null;
        return { s, a, examen: examenDe(s) };
      }).filter(Boolean).sort((x, y) => x.examen.localeCompare(y.examen) || x.s.folio.localeCompare(y.s.folio));
      const entregar = (s) => `entregar.html?folio=${encodeURIComponent(s.folio)}${perfil !== 'revision_cotejo' ? `&perfil=${perfil}` : ''}`;
      const filasE = pendientes.map(({ s, a, examen }) => {
        const quien = APD.nombreCompleto(persona[s.solicitante_id] || {});
        return el('tr', { 'data-folio': s.folio }, [
          el('td', { texto: quien }),
          el('td', { texto: a ? `${APD.TIPOS[s.tipo_acreditacion]} · ${a.numero}` : APD.TIPOS[s.tipo_acreditacion] }),
          el('td', { texto: examen ? APD.fechaCorta(examen) : '' }),
          el('td', {}, [estado(a ? 'Emitida · por entregar' : 'Aprobada · por emitir', 'marcha')]),
          el('td', {}, [el('a', { class: 'btn btn-secundario btn-chico', href: entregar(s), 'aria-label': `Entregar la credencial de ${quien}`, texto: 'Entregar' })])
        ]);
      });
      $('[data-filas-por-entregar]').replaceChildren(...filasE);
      const tablaE = $('[data-por-entregar-tabla]');
      tablaE.querySelector('[data-tabla-vacia]').hidden = filasE.length > 0;
      $('[data-cuenta-por-entregar]').textContent = filasE.length
        ? `${APD.plural(pendientes.filter((x) => !x.a).length, 'por emitir', 'por emitir')} y ${APD.plural(pendientes.filter((x) => x.a).length, 'emitida por entregar', 'emitidas por entregar')}.`
        : 'No hay credenciales por entregar.';
      tablaE.dispatchEvent(new CustomEvent('formkit:tabla'));
    }

    /* Reposiciones abiertas, primero las que esperan al personal (acta por revisar y por entregar), las más antiguas antes */
    const abiertas = (datos.reposicion || []).filter((r) => APD.REPOSICION_ABIERTA.includes(r.estado) && porId[r.acreditacion_id])
      .sort((x, y) => Number(x.estado === 'con_observaciones') - Number(y.estado === 'con_observaciones') || String(x.solicitada_en).localeCompare(String(y.solicitada_en)));
    const filasR = abiertas.map((r) => {
      const a = porId[r.acreditacion_id];
      const quien = APD.nombreCompleto(persona[a.solicitante_id] || {});
      const verbo = r.estado === 'solicitada' ? 'Revisar el acta' : r.estado === 'acta_aceptada' ? 'Entregar' : 'Ver';
      return el('tr', { 'data-numero': a.numero }, [
        el('td', { texto: quien }),
        el('td', {}, [el('span', { class: 'mono', texto: a.numero })]),
        el('td', { texto: APD.fechaCorta(r.solicitada_en) }),
        el('td', {}, [APD.estadoReposicion(r, true)]),
        el('td', {}, [el('a', { class: 'btn btn-secundario btn-chico', href: ficha(a.numero), 'aria-label': `${verbo}: reposición de la credencial de ${quien}`, texto: verbo })])
      ]);
    });
    $('[data-filas-reposiciones]').replaceChildren(...filasR);
    const tablaR = $('[data-reposiciones-tabla]');
    tablaR.querySelector('[data-tabla-vacia]').hidden = filasR.length > 0;
    $('[data-cuenta-reposiciones]').textContent = filasR.length
      ? `${APD.plural(abiertas.filter((r) => r.estado !== 'con_observaciones').length, 'espera', 'esperan')} a la Secretaría; ${APD.plural(abiertas.filter((r) => r.estado === 'con_observaciones').length, 'espera', 'esperan')} el acta corregida.`
      : 'No hay reposiciones por atender.';
    tablaR.dispatchEvent(new CustomEvent('formkit:tabla'));

    /* El padrón, por número */
    filas = datos.acreditacion.slice().sort((x, y) => x.numero.localeCompare(y.numero)).map((a) => {
      const p = persona[a.solicitante_id] || {};
      const v = APD.vigencia(APD.situacion(datos, a), { personal: true });
      const quien = APD.nombreCompleto(p);
      const tr = el('tr', { 'data-numero': a.numero }, [
        el('td', {}, [el('span', { class: 'mono', texto: a.numero })]),
        el('td', { texto: quien }),
        el('td', { texto: APD.TIPOS[a.tipo_acreditacion] }),
        el('td', {}, [estado(v.texto, v.tono)]),
        el('td', {}, [el('a', { class: 'btn btn-secundario btn-chico', href: ficha(a.numero), 'aria-label': `Ver la acreditación ${a.numero} de ${quien}`, texto: 'Ver' })])
      ]);
      return { tr, clave: norm(`${a.numero} ${a.numero.replace(/-/g, '')} ${quien} ${p.curp || ''}`) };
    });
    $('[data-filas]').replaceChildren(...filas.map((f) => f.tr));
    filtra(false);
  }).catch(() => {
    /* Un solo mensaje (auditoría 2026-12-12, B5-01): antes decía a la vez «Cargando…», «No hay reposiciones por atender» y
       «Ninguna acreditación coincide», y el personal podía creer que no había actas por revisar. Se quitan las tablas,
       sus textos de vacío y la búsqueda, y el aviso queda en la primera sección que se ve. */
    const msg = 'No se pudieron cargar las reposiciones ni las acreditaciones. Intente de nuevo más tarde.';
    for (const t of document.querySelectorAll('[data-reposiciones-tabla], [data-acreditaciones-tabla], #filtros, [data-paginacion]')) t.hidden = true;
    $('[data-por-entregar]').hidden = true;
    const conReposiciones = !P.soloConsultaReposicion(perfil);
    if (conReposiciones) {
      $('[data-cuenta-reposiciones]').textContent = msg;
      $('[data-acreditaciones-tabla]').closest('section').hidden = true;
    } else {
      $('[data-reposiciones]').hidden = true;
      $('[data-cuenta]').textContent = msg;
    }
  });
}());
