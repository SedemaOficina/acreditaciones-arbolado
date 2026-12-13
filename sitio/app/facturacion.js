/* facturacion.js · «Facturación» (perfil facturación; decisión D5 de Liber, 13/12/2026). La bandeja de las solicitudes con
   el pago verificado en la cita y sin factura todavía (la base: apd.bandeja_facturacion), las más antiguas primero, y las
   últimas facturas cargadas. Cada solicitud abre factura.html, donde se cargan el PDF y el XML. Lee los datos ficticios y
   lo registrado en la prueba (APD.cargar); en la etapa 3 los da la API del personal. */
(function () {
  'use strict';
  const { el } = APD;
  const P = APD_PERSONAL;
  const $ = (s) => document.querySelector(s);

  APD.cargar().then((datos) => {
    P.pintaSesion($('[data-sesion-personal]'), 'facturacion', 'facturacion');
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
        : APD.esGobierno(s) && o ? `${o.nombre} (gobierno)` : 'La persona (con su constancia)';
      const desde = s.lista_para_curso_en || s.estado_desde;
      const dias = Math.max(0, P.dias(desde, hoy));
      return el('tr', { 'data-folio': s.folio }, [
        el('td', { texto: quien }),
        el('td', {}, [el('span', { class: 'mono', texto: s.folio })]),
        el('td', { texto: nombre }),
        el('td', { texto: `${APD.fechaCorta(desde)} · ${dias ? `hace ${APD.plural(dias, 'día', 'días')}` : 'hoy'}` }),
        el('td', {}, [el('a', { class: 'btn btn-secundario btn-chico', href: `factura.html?folio=${encodeURIComponent(s.folio)}`, 'aria-label': `Cargar la factura de ${quien}`, texto: 'Cargar factura' })])
      ]);
    });
    $('[data-filas]').replaceChildren(...filas);
    const tabla = $('[data-por-facturar]');
    tabla.querySelector('[data-tabla-vacia]').hidden = filas.length > 0;
    $('[data-cuenta]').textContent = filas.length ? `${APD.plural(filas.length, 'solicitud espera', 'solicitudes esperan')} su factura.` : 'No hay solicitudes por facturar.';
    tabla.dispatchEvent(new CustomEvent('formkit:tabla'));

    /* Facturadas: las últimas 20, con a quién amparan (la de gobierno puede amparar a varias personas) */
    const facturas = (datos.factura || []).slice().sort((x, y) => String(y.registrada_en || '').localeCompare(String(x.registrada_en || ''))).slice(0, 20);
    const filasF = facturas.map((f) => {
      const amparadas = datos.solicitud.filter((s) => s.factura_id === f.id);
      // La de la cuota de una credencial repuesta (bloque 3): la carga el personal del Vivero al entregarla
      const repuestas = (datos.reposicion || []).filter((r) => r.factura_id === f.id)
        .map((r) => `reposición de la credencial ${((datos.acreditacion || []).find((a) => a.id === r.acreditacion_id) || {}).numero || ''}`.trim());
      return el('tr', { 'data-folio': f.folio_fiscal }, [
        el('td', {}, [el('span', { class: 'mono', texto: f.folio_fiscal })]),
        el('td', { texto: `${f.nombre_receptor} · ${f.rfc_receptor}` }),
        el('td', { texto: APD.moneda(f.total) }),
        el('td', { texto: amparadas.map((s) => `${APD.nombreCompleto(persona[s.solicitante_id] || {})} (${s.folio})`).concat(repuestas).join('; ') || '—' })
      ]);
    });
    $('[data-filas-facturadas]').replaceChildren(...filasF);
    const tablaF = $('[data-facturadas]');
    tablaF.querySelector('[data-tabla-vacia]').hidden = filasF.length > 0;
    $('[data-cuenta-facturadas]').textContent = filasF.length ? `Las últimas ${APD.plural(filasF.length, 'factura', 'facturas')}.` : 'Todavía no hay facturas cargadas.';
    tablaF.dispatchEvent(new CustomEvent('formkit:tabla'));
  }).catch(() => {
    for (const t of document.querySelectorAll('[data-por-facturar], [data-facturadas]')) t.hidden = true;
    $('[data-cuenta]').textContent = 'No se pudieron cargar las solicitudes por facturar. Intente de nuevo más tarde.';
    $('[data-cuenta-facturadas]').textContent = '';
  });
}());
