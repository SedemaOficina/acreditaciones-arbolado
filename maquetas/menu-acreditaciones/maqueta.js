/* MAQUETA (22/12/2026) · «Acreditaciones» en tres entradas del menú y «Entregar la credencial» y «Atender la reposición»
   con el patrón de Cotejo documental. Se inyecta sobre las pantallas reales (capturas.mjs); no es código del sitio.
   window.MQ = { vista: 'entregar'|'reposiciones'|'consulta'|'credencial'|'acta', paso, cifras, directivo } */
(function () {
  'use strict';
  const { el } = APD;
  const M = window.MQ;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];

  /* ── Menú: tres entradas bajo «Acreditaciones» ── */
  const TRAZOS = {
    entregar: '<rect x="2" y="4" width="20" height="13" rx="2"/><circle cx="8" cy="9.5" r="1.8"/><path d="M5 14a3 3 0 0 1 6 0M14 9h5"/><path d="m13 20 2 2 5-5"/>',
    reposiciones: '<path d="M4 11a8 8 0 0 1 14-4l2 2"/><path d="M20 4v5h-5"/><path d="M20 13a8 8 0 0 1-14 4l-2-2"/><path d="M4 20v-5h5"/>',
    consulta: '<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8" cy="11" r="2"/><path d="M5 16a3 3 0 0 1 6 0M14 10h5M14 14h3"/>'
  };
  const ENTRADAS = [['entregar', 'Credenciales por entregar', M.cifras.entregar], ['reposiciones', 'Reposiciones por atender', M.cifras.reposiciones], ['consulta', 'Consulta de acreditaciones', 0]];
  const activa = { credencial: 'entregar', acta: 'reposiciones' }[M.vista] || M.vista;
  const vieja = $('.menu-enlace[data-seccion="acreditaciones"]').closest('ul');
  vieja.replaceChildren(...ENTRADAS.filter(([k]) => !M.directivo || k === 'consulta').map(([k, texto, n]) => {
    const ic = APD_PERSONAL.iconoMenu('acreditaciones');
    ic.innerHTML = TRAZOS[k];
    return el('li', {}, [el('a', { class: 'menu-enlace', href: '#', 'data-seccion': k, 'aria-current': k === activa ? 'page' : null },
      [ic, el('span', { class: 'menu-nombre', texto })].concat(n ? [el('span', { class: 'menu-cifra', texto: String(n) })] : []))]);
  }));

  /* ── Las tres listas, cada una sola en su página ── */
  const seccion = { entregar: '[data-por-entregar]', reposiciones: '[data-reposiciones]' };
  const buscador = (etiqueta, id) => el('form', { class: 'filtros-bandeja filtros-compactos', role: 'search' }, [el('div', { class: 'campo' }, [
    el('label', { class: 'etiqueta', for: id, texto: etiqueta }), el('input', { class: 'control', id, type: 'search' })])]);
  if (['entregar', 'reposiciones', 'consulta'].includes(M.vista)) {
    const consulta = $('#t-acreditaciones').closest('section');
    for (const [k, s] of [['entregar', $(seccion.entregar)], ['reposiciones', $(seccion.reposiciones)], ['consulta', consulta]]) s.hidden = k !== M.vista;
    if (M.vista === 'entregar') $('[data-cuenta-por-entregar]').before(buscador('Buscar por nombre, CURP o número', 'mq-b'));
    if (M.vista === 'consulta') {
      $('#t-acreditaciones').textContent = 'Consulta de acreditaciones';
      $('#t-acreditaciones').after(el('p', { class: 'bajada', texto: 'Todas las acreditaciones, vigentes o no.' }));
      const elige = (id, etq, ops) => el('div', { class: 'campo' }, [el('label', { class: 'etiqueta', for: id, texto: etq }),
        el('div', { class: 'select' }, [el('select', { class: 'control control-select', id }, ops.map((o) => el('option', { texto: o })))])]);
      const f = $('#filtros');
      f.classList.add('filtros-compactos', 'filtros-dos');
      $('.etiqueta', f).textContent = 'Buscar por número, nombre o CURP';
      $('.ayuda', f)?.remove();
      f.append(el('div', { class: 'filtros-extra' }, [elige('mq-t', 'Acreditación', ['Todas', 'Poda y derribo', 'Dictaminador técnico']), elige('mq-s', 'Situación', ['Todas', 'Vigente', 'Por vencer', 'Vencida', 'Cancelada'])]));
    }
    return;
  }

  /* ── Pantalla de trabajo: persona y pasos a la izquierda, lo que toca hacer al centro ── */
  const icono = (n, c) => APD.icono(n, c || 'icono icono-sm');
  const barra = (pasos, actual) => el('nav', { 'aria-label': 'Avance' }, [el('ol', { class: 'pasos' }, pasos.map((t, i) => el('li', { class: 'pasos-item' }, [
    el('button', { type: 'button', class: 'pasos-btn', 'data-hecho': i < actual ? '' : null, 'aria-current': i === actual ? 'step' : null }, [
      el('span', { class: 'pasos-bolita' }, [el('span', { class: 'pasos-num', texto: String(i + 1) }), icono('palomita', 'icono icono-sm pasos-icono pasos-hecho')]), el('span', { class: 'pasos-etq', texto: t })])]))),
  el('p', { class: 'pasos-actual', texto: `Paso ${actual + 1} de ${pasos.length} · ${pasos[actual]}` })]);
  const valor = (etq) => { const par = $$('.datos-par').find((x) => $('.datos-etq', x)?.textContent.trim() === etq); return par ? $('.datos-valor', par).textContent.trim() : ''; };
  const nombre = valor('Nombre') || valor('Titular');
  const partes = nombre.split(' ');
  const iniciales = $('.perfil-iniciales')?.textContent || `${partes[0][0]}${partes[partes.length > 2 ? partes.length - 2 : 1][0]}`;
  const persona = (caso, linea, datos) => el('div', { class: 'persona-lateral' }, [
    el('div', { class: 'perfil-foto perfil-foto-chica' }, [el('span', { class: 'perfil-iniciales', texto: iniciales })]),
    el('div', { class: 'franja-quien' }, [el('p', { class: 'franja-nombre', texto: nombre }), el('p', { class: 'franja-dato mono', texto: valor('CURP') })]),
    el('div', { class: 'persona-lateral-caso' }, [el('p', { class: 'titulo-paso', texto: caso }), el('p', { class: 'linea-datos mq-linea', texto: linea }),
      el('details', { class: 'plegable franja-datos' }, [el('summary', { class: 'plegable-titulo' }, [el('span', { texto: datos }), icono('chevron', 'icono plegable-flecha')])])])]);
  const main = $('#contenido');
  const monta = (lado, pasos, actual, centro, visor) => {
    const area = el('div', { class: 'area-trabajo area-cotejo' }, [
      el('div', { class: 'barra-fija barra-paso-visible', 'data-con-formulario': '' }, [lado, el('div', {}, [barra(pasos, actual)])]),
      el('div', { class: 'visor-area' }, [el('div', { id: 'formulario' }, centro)].concat(visor ? [visor] : []))]);
    main.replaceChildren(area);
  };
  if (M.vista === 'credencial') {
    const acr = valor('Acreditación').split(' · ')[0];
    const lado = persona(acr, `${valor('Número de acreditación')} · vigente hasta el ${valor('Vigente hasta el')}`, 'Grupo y calificación');
    const foto = $('[data-parte="foto"]'); const comp = $('[data-parte="comprobante"]'); const emitir = $('[data-parte="emitir"]');
    const sec = [emitir, foto, comp][M.paso];
    sec.hidden = false;
    $('.titulo-paso', sec).textContent = $('.titulo-paso', sec).textContent.replace(/^\d\.\s*/, '');
    if (M.paso === 2) $('[data-imprimir]').replaceChildren('Imprima la ', el('a', { href: '#', texto: 'credencial' }), ' y el ', el('a', { href: '#', texto: 'comprobante de recepción' }), '. Entregue la credencial y pida a la persona que firme el comprobante.');
    if (M.paso === 1) $('.ayuda', sec).textContent = 'De frente, con el rostro descubierto. JPG o PNG de hasta 5 MB.';
    monta(lado, ['Identidad', 'Fotografía', 'Comprobante y entrega'], M.paso, [sec]);
  } else {
    const lado = persona(valor('Acreditación'), `${location.search.match(/numero=([^&]+)/)[1]} · vence el ${valor('Vence el')}`, 'Datos de la acreditación');
    const acta = $('#acta');
    const sec = el('section', { class: 'tarjeta' }, [el('div', { class: 'grupo-cabeza' }, [el('h2', { class: 'titulo-paso', texto: 'Revisar el acta' }), el('span', {}, [$('[data-reposicion-situacion]').firstElementChild])]),
      el('p', { class: 'bajada', texto: `${valor('Motivo')} · pedida el ${valor('Pedida el')}` }), acta]);
    $('.titulo-bloque', acta).remove();
    const visor = el('dialog', { class: 'visor', open: '' }, [el('div', { class: 'visor-cabeza' }, [el('div', { class: 'visor-nombre' }, [el('h3', { class: 'visor-titulo', texto: 'Acta' }), el('p', { class: 'visor-archivo mono', texto: valor('Acta') })])]),
      el('div', { class: 'visor-marco-hojas' }, [el('div', { class: 'visor-hojas' }, [el('img', { src: M.acta, alt: 'Acta ficticia', class: 'mq-hoja' })])])]);
    monta(lado, ['Acta', 'Pago y entrega'], 0, [sec], visor);
  }
}());
