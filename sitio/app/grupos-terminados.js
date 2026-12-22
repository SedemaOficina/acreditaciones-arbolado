/* grupos-terminados.js · «Grupos terminados» (decisión de Liber del 22/12/2026): los concluidos y los cancelados, que antes
   iban plegados al final de «Grupos», en su propia página del menú. Sólo consulta: cada folio abre su ficha. La ven los
   mismos perfiles que «Grupos». Lee los datos ficticios y lo registrado en la prueba (APD.cargar); en la etapa 3 los da
   la API del personal.
   El curso y cómo terminó van en la dirección (?curso=&termino=), para volver con «Atrás» a lo mismo; la búsqueda no,
   porque puede llevar un nombre: se conserva en esta pestaña, como en «Facturación». */
(function () {
  'use strict';
  const { el } = APD;
  const P = APD_PERSONAL;
  const $ = (s) => document.querySelector(s);
  const norm = APD.normalizaBusqueda;
  const form = document.getElementById('filtros');
  const buscar = document.getElementById('buscar');
  const nav = $('[data-paginacion]');
  const bF = $('[data-filtrar]');
  const extra = document.getElementById('filtros-extra');
  const FILTROS = { f_curso: 'curso', f_termino: 'termino' };
  const SELECTS = Object.keys(FILTROS).map((id) => document.getElementById(id));
  const CLAVE_BUSQUEDA = 'apd.grupos-terminados.buscar';
  const POR_PAGINA = 25;
  let pagina = 1;
  let filtraYa = () => {};
  form.addEventListener('submit', (e) => { e.preventDefault(); e.stopImmediatePropagation(); filtraYa(); }, true);
  FormKit.iniciar(form, {});
  bF.addEventListener('click', () => {
    const abrir = bF.getAttribute('aria-expanded') !== 'true';
    bF.setAttribute('aria-expanded', String(abrir));
    extra.dataset.plegado = String(!abrir);
  });
  const CURSOS = Object.keys(APD.TIPOS).flatMap((tipo) => ['nueva', 'renovacion'].map((modalidad) => [`${tipo}-${modalidad}`, APD.cursoLargo(tipo, modalidad)]));
  document.getElementById('f_curso').append(...CURSOS.map(([value, texto]) => el('option', { value, texto })));
  {
    const u = new URLSearchParams(location.search);
    for (const s of SELECTS) { const v = u.get(FILTROS[s.id]); if (v && [...s.options].some((o) => o.value === v)) s.value = v; }
    // La búsqueda, sólo al volver con «Atrás» o al recargar; desde el menú se empieza sin ella
    const tipo = (performance.getEntriesByType('navigation')[0] || {}).type;
    try { const b = sessionStorage.getItem(CLAVE_BUSQUEDA); if (b && ['back_forward', 'reload'].includes(tipo)) buscar.value = b; } catch (e) { /* sin almacenamiento */ }
  }

  APD.cargar().then((datos) => {
    const perfil = P.perfilDePrueba();
    P.pintaSesion($('[data-sesion-personal]'), 'terminados', perfil);
    const anio = APD.hoy(datos).slice(0, 4);
    const persona = Object.fromEntries(datos.solicitante.map((p) => [p.id, p]));
    const solicitud = Object.fromEntries(datos.solicitud.map((s) => [s.id, s]));
    const calificacion = Object.fromEntries(datos.examen.map((e) => [e.inscripcion_id, e.calificacion]));
    const mayus = (t) => t.charAt(0).toUpperCase() + t.slice(1);

    const filas = P.grupos(datos).filter((x) => ['concluido', 'cancelado'].includes(x.g.estado))
      .sort((a, b) => Date.parse(b.g.estado_desde) - Date.parse(a.g.estado_desde) || String(b.g.folio).localeCompare(String(a.g.folio)))
      .map((x) => {
        const { g } = x;
        const cancelado = g.estado === 'cancelado';
        // De un grupo cancelado, quienes estaban al cancelarse, como en su ficha
        const suyas = cancelado ? datos.inscripcion.filter((i) => i.grupo_id === g.id && String(i.motivo_baja || '').startsWith('Grupo cancelado')) : x.inscritas;
        const aprobaron = suyas.filter((i) => calificacion[i.id] >= g.calificacion_minima).length;
        const fechas = g.fecha_inicio ? mayus(APD.rangoFechas(g.fecha_inicio, APD.ultimoDia(datos, g), anio)) : 'Sin fechas';
        const personas = suyas.map((i) => { const s = solicitud[i.solicitud_id] || {}; return `${APD.nombreCompleto(persona[s.solicitante_id] || {})} ${s.folio || ''}`; });
        const integracion = g.integracion === 'especifico' ? x.integracion.replace('De una organización · ', '') : 'Combinado';
        const tr = el('tr', { class: 'gr-fila', 'data-grupo': g.folio }, [
          el('td', {}, [
            el('p', { class: 'gr-nombre' }, [el('a', { class: 'mono', href: P.fichaGrupo(g.folio, perfil), 'aria-label': `Ver el grupo ${g.folio}`, texto: g.folio })]),
            el('p', { class: 'gr-dato', texto: integracion })]),
          el('td', { texto: x.nombre }),
          el('td', { texto: fechas }),
          el('td', { texto: String(suyas.length) }),
          el('td', {}, [APD.estado(x.situacion.texto, cancelado ? 'error' : 'ok')]),
          el('td', { texto: cancelado ? g.motivo_cancelacion || '' : `Aprobaron ${aprobaron} de ${suyas.length}` })
        ]);
        return { tr, curso: `${g.tipo_acreditacion}-${g.modalidad}`, termino: g.estado, texto: norm([g.folio, integracion, ...personas].join(' ')) };
      });
    $('[data-filas]').replaceChildren(...filas.map((f) => f.tr));
    // El módulo tabla copia el encabezado a cada celda para leerla como ficha en teléfono
    $('[data-tabla]').dispatchEvent(new CustomEvent('formkit:tabla'));

    let esperaFiltro = null;
    let esperaAnuncio = null;
    function pinta(anunciar) {
      const crudo = buscar.value.trim();
      const q = norm(crudo);
      const [curso, termino] = SELECTS.map((s) => s.value);
      try { if (q) sessionStorage.setItem(CLAVE_BUSQUEDA, buscar.value); else sessionStorage.removeItem(CLAVE_BUSQUEDA); } catch (e) { /* sin almacenamiento */ }
      const url = new URL(location.href);
      for (const s of SELECTS) { if (s.value) url.searchParams.set(FILTROS[s.id], s.value); else url.searchParams.delete(FILTROS[s.id]); }
      if (url.search !== location.search) history.replaceState(null, '', url);
      const coinciden = filas.filter((f) => (!q || f.texto.includes(q)) && (!curso || f.curso === curso) && (!termino || f.termino === termino));
      const n = coinciden.length;
      const tam = Number(nav.dataset.tamano) || POR_PAGINA;
      pagina = Math.min(Math.max(1, pagina), Math.max(1, Math.ceil(n / tam)));
      const ve = new Set(coinciden.slice((pagina - 1) * tam, pagina * tam));
      for (const f of filas) f.tr.hidden = !ve.has(f);
      nav.hidden = n <= POR_PAGINA;
      FormKit.paginacion(nav, { total: n, pagina });
      $('[data-tabla-vacia]').hidden = n > 0 || !filas.length;
      const puestos = SELECTS.filter((s) => s.value);
      bF.textContent = puestos.length ? `Filtrar (${APD.plural(puestos.length, 'activo', 'activos')})` : 'Filtrar';
      const con = [q ? `búsqueda «${crudo}»` : '', ...puestos.map((s) => s.selectedOptions[0].textContent)].filter(Boolean);
      const cuenta = !filas.length ? 'Todavía no hay grupos terminados.'
        : !con.length ? APD.plural(n, 'grupo', 'grupos')
        : `Se muestran ${n} de ${filas.length} (${con.join(' · ')}).`;
      $('[data-cuenta]').textContent = cuenta;
      clearTimeout(esperaAnuncio);
      if (anunciar) esperaAnuncio = setTimeout(() => { $('[data-anuncio]').textContent = cuenta; }, anunciar);
    }
    filtraYa = () => { clearTimeout(esperaFiltro); pagina = 1; pinta(1); };
    // Cada tecla espera 150 ms para pintar una vez; la cuenta se anuncia cuando se deja de escribir
    buscar.addEventListener('input', () => { clearTimeout(esperaFiltro); esperaFiltro = setTimeout(() => { pagina = 1; pinta(550); }, 150); });
    SELECTS.forEach((s) => s.addEventListener('change', filtraYa));
    nav.addEventListener('formkit:pagina', (e) => { pagina = e.detail.pagina; pinta(0); });
    form.hidden = !filas.length;
    $('[data-tabla]').hidden = !filas.length;
    pinta(0);
  }).catch(() => {
    form.hidden = true;
    $('[data-tabla]').hidden = true;
    $('[data-cuenta]').textContent = 'No se pudieron cargar los grupos terminados. Intente de nuevo más tarde.';
  });
}());
