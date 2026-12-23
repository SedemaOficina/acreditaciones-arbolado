/* facturacion.js · «Facturación» (perfil facturación; decisión D5 de Liber, 13/12/2026). La bandeja de las solicitudes con
   el pago verificado en la cita y sin factura todavía (la base: apd.bandeja_facturacion), las más antiguas primero, y las
   últimas facturas cargadas. Cada solicitud abre factura.html, donde se cargan el PDF y el XML. Lee los datos ficticios y
   lo registrado en la prueba (APD.cargar); en la etapa 3 los da la API del personal.
   Búsqueda (Liber, 13/12/2026): nombre, CURP, folio o folio fiscal filtra «Por facturar» y «Facturadas» (ésta, entre
   todas las facturas). No se envía ni va en la dirección (lleva nombres o CURP): se conserva en esta pestaña, como en
   «Citas de cotejo», y la cuenta se anuncia cuando se deja de escribir. */
(function () {
  'use strict';
  const { el } = APD;
  const P = APD_PERSONAL;
  const $ = (s) => document.querySelector(s);
  const norm = APD.normalizaBusqueda;
  const form = document.getElementById('filtros');
  const buscar = document.getElementById('buscar');
  /* La búsqueda no se envía: Enter sólo filtra, sin esperar */
  let filtraYa = () => {};
  form.addEventListener('submit', (e) => { e.preventDefault(); e.stopImmediatePropagation(); filtraYa(); }, true);
  FormKit.iniciar(form, {});
  const CLAVE_BUSQUEDA = 'apd.facturacion.buscar';
  {
    // Sólo al volver con «Atrás» o al recargar; si se llega desde el menú, la bandeja empieza sin búsqueda
    const nav = (performance.getEntriesByType('navigation')[0] || {}).type;
    try { const b = sessionStorage.getItem(CLAVE_BUSQUEDA); if (b && ['back_forward', 'reload'].includes(nav)) buscar.value = b; } catch (e) { /* sin almacenamiento */ }
  }
  const ULTIMAS = 20;
  const perfil = P.perfilDePrueba('facturacion');
  const conPerfil = perfil !== 'facturacion' ? `&perfil=${perfil}` : '';

  APD.cargar().then((datos) => {
    // Facturación o la administración del sistema, que puede hacerlo todo (Liber, 15/12/2026)
    P.pintaSesion($('[data-sesion-personal]'), 'facturacion', perfil);
    const persona = Object.fromEntries(datos.solicitante.map((p) => [p.id, p]));
    const org = Object.fromEntries((datos.organizacion || []).map((o) => [o.id, o]));
    const hoy = APD.hoy(datos);

    /* Por facturar: cotejo terminado (lista para curso) y sin factura */
    const pendientes = datos.solicitud.filter((s) => s.estado === 'lista_para_curso' && !s.factura_id)
      .sort((x, y) => String(x.lista_para_curso_en || x.estado_desde).localeCompare(String(y.lista_para_curso_en || y.estado_desde)));
    const filas = pendientes.map((s) => {
      const quien = APD.nombreCompleto(persona[s.solicitante_id] || {});
      const o = s.organizacion_id && org[s.organizacion_id];
      const nombre = s.factura_con_datos === false ? 'Público en general (sin constancia)'
        : APD.esGobierno(s) && o ? `${o.nombre} (gobierno)` : s.factura_en_cita ? 'La persona (con su constancia, la pidió en la cita)' : 'La persona (con su constancia)';
      const desde = s.lista_para_curso_en || s.estado_desde;
      const dias = Math.max(0, P.dias(desde, hoy));
      const tr = el('tr', { 'data-folio': s.folio }, [
        el('td', { texto: quien }),
        el('td', {}, [el('span', { class: 'mono', texto: s.folio })]),
        el('td', { texto: nombre }),
        el('td', { texto: `${APD.fechaCorta(desde)} · ${dias ? `hace ${APD.plural(dias, 'día', 'días')}` : 'hoy'}` }),
        el('td', {}, [el('a', { class: 'btn btn-secundario btn-chico', href: `factura.html?folio=${encodeURIComponent(s.folio)}${conPerfil}`, 'aria-label': `Cargar la factura de ${quien}`, texto: 'Cargar factura' })])
      ]);
      const p = persona[s.solicitante_id] || {};
      return { tr, texto: norm([quien, p.curp, s.folio, s.numero_expediente].join(' ')) };
    });
    $('[data-filas]').replaceChildren(...filas.map((f) => f.tr));
    const tabla = $('[data-por-facturar]');
    tabla.dispatchEvent(new CustomEvent('formkit:tabla'));

    /* Facturadas: las últimas 20 (al buscar, entre todas), con a quién amparan (la de gobierno puede amparar a varias) */
    const facturas = (datos.factura || []).slice().sort((x, y) => String(y.registrada_en || '').localeCompare(String(x.registrada_en || '')));
    const filasF = facturas.map((f, i) => {
      const amparadas = datos.solicitud.filter((s) => s.factura_id === f.id);
      // La de la cuota de una credencial repuesta (bloque 3): la carga el personal del Vivero al entregarla
      const repuestas = (datos.reposicion || []).filter((r) => r.factura_id === f.id)
        .map((r) => `reposición de la credencial ${((datos.acreditacion || []).find((a) => a.id === r.acreditacion_id) || {}).numero || ''}`.trim());
      const tr = el('tr', { 'data-folio': f.folio_fiscal }, [
        el('td', {}, [el('span', { class: 'mono', texto: f.folio_fiscal })]),
        el('td', { texto: `${f.nombre_receptor} · ${f.rfc_receptor}` }),
        el('td', { texto: APD.moneda(f.total) }),
        // El folio abre su factura; ahí se quita si se cargó en la solicitud equivocada (23/12/2026)
        el('td', {}, amparadas.length || repuestas.length ? amparadas.map((s) => [document.createTextNode(`${APD.nombreCompleto(persona[s.solicitante_id] || {})} (`),
          s.estado === 'lista_para_curso' ? el('a', { href: `factura.html?folio=${encodeURIComponent(s.folio)}${conPerfil}`, 'aria-label': `Ver la factura de ${s.folio}`, texto: s.folio }) : document.createTextNode(s.folio), document.createTextNode(')')])
          .concat(repuestas.map((r) => [document.createTextNode(r)])).flatMap((x, k) => (k ? [document.createTextNode('; '), ...x] : x)) : [document.createTextNode('—')])
      ]);
      const personas = amparadas.map((s) => { const p = persona[s.solicitante_id] || {}; return [APD.nombreCompleto(p), p.curp, s.folio, s.numero_expediente].join(' '); });
      return { tr, reciente: i < ULTIMAS, texto: norm([f.folio_fiscal, f.nombre_receptor, f.rfc_receptor, ...personas, ...repuestas].join(' ')) };
    });
    $('[data-filas-facturadas]').replaceChildren(...filasF.map((f) => f.tr));
    const tablaF = $('[data-facturadas]');
    tablaF.dispatchEvent(new CustomEvent('formkit:tabla'));

    /* Filtrar: cada tecla espera 150 ms para pintar una vez; la cuenta se anuncia 700 ms después de la última tecla */
    let esperaFiltro = null;
    let esperaAnuncio = null;
    function pinta(anunciar) {
      const crudo = buscar.value.trim();
      const q = norm(crudo);
      try { if (q) sessionStorage.setItem(CLAVE_BUSQUEDA, buscar.value); else sessionStorage.removeItem(CLAVE_BUSQUEDA); } catch (e) { /* sin almacenamiento */ }
      let n = 0;
      for (const f of filas) { const ve = !q || f.texto.includes(q); f.tr.hidden = !ve; if (ve) n += 1; }
      let nF = 0;
      for (const f of filasF) { const ve = q ? f.texto.includes(q) : f.reciente; f.tr.hidden = !ve; if (ve) nF += 1; }
      const vacia = tabla.querySelector('[data-tabla-vacia]');
      vacia.hidden = n > 0;
      vacia.textContent = filas.length ? `Ninguna solicitud por facturar coincide con «${crudo}».` : 'No hay solicitudes por facturar.';
      const vaciaF = tablaF.querySelector('[data-tabla-vacia]');
      vaciaF.hidden = nF > 0;
      vaciaF.textContent = filasF.length ? `Ninguna factura coincide con «${crudo}».` : 'Todavía no hay facturas cargadas.';
      $('[data-cuenta]').textContent = !filas.length ? 'No hay solicitudes por facturar.'
        : !q ? `${APD.plural(filas.length, 'solicitud espera', 'solicitudes esperan')} su factura.`
        : `Se muestran ${n} de ${filas.length} (búsqueda «${crudo}»).`;
      $('[data-cuenta-facturadas]').textContent = !filasF.length ? 'Todavía no hay facturas cargadas.'
        : !q ? `Las últimas ${APD.plural(nF, 'factura', 'facturas')}.`
        : `${APD.plural(nF, 'factura coincide', 'facturas coinciden')} con la búsqueda, de ${filasF.length}.`;
      clearTimeout(esperaAnuncio);
      if (anunciar) {
        esperaAnuncio = setTimeout(() => {
          $('[data-anuncio]').textContent = q ? `Por facturar: ${n}. Facturadas: ${nF}.` : '';
        }, anunciar);
      }
    }
    filtraYa = () => { clearTimeout(esperaFiltro); esperaFiltro = null; pinta(1); };
    buscar.addEventListener('input', () => {
      clearTimeout(esperaFiltro);
      esperaFiltro = setTimeout(() => { esperaFiltro = null; pinta(550); }, 150);
    });
    pinta(0);
  }).catch(() => {
    for (const t of document.querySelectorAll('[data-por-facturar], [data-facturadas], #filtros')) t.hidden = true;
    $('[data-cuenta]').textContent = 'No se pudieron cargar las solicitudes por facturar. Intente de nuevo más tarde.';
    $('[data-cuenta-facturadas]').textContent = '';
  });
}());
