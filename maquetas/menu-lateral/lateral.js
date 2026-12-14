/* MAQUETA (14/12/2026) · Menú lateral del personal por perfil. Toma los enlaces que hoy pinta pintaSesion (personal.js)
   y los vuelve a acomodar, agrupados y con su nombre completo. No forma parte del sitio. */
(function () {
  // Variante B (MQ_MODO = 'fases'): en el orden del trámite, con la fase del mapa; al final, lo que no es una fase
  const FASES = [
    ['Fase 2 · Revisión en línea', ['revision.html']],
    ['Fase 3 · Cotejo y pago', ['citas.html', 'facturacion.html']],
    ['Fase 4 · Bandeja y grupos', ['grupos.html', 'capacitacion.html']],
    ['Fase 5 · Curso y examen', ['asistencia.html', 'aplicar.html', 'material-personal.html']],
    ['Fases 6 y 7 · Entrega y vigencia', ['acreditaciones.html']],
    ['Consulta y ajustes', ['ventanilla.html', 'configuracion.html']],
  ];
  const GRUPOS_A = [
    ['Trámites', ['revision.html', 'citas.html', 'ventanilla.html']],
    ['Capacitación', ['grupos.html', 'capacitacion.html', 'material-personal.html', 'asistencia.html', 'aplicar.html']],
    ['Acreditaciones', ['acreditaciones.html']],
    ['Facturación', ['facturacion.html']],
    ['Administración', ['configuracion.html']],
  ];
  const GRUPOS = window.MQ_MODO === 'fases' ? FASES : GRUPOS_A;
  const COMPLETO = { 'Confirmar grupos': 'Grupos por asignar y confirmar', Material: 'Material de estudio' };
  // Cifras de lo pendiente: { 'revision.html': [7, 'por revisar', true(urgente)] }
  const CIFRAS = window.MQ_CIFRAS || {};
  // Iconos de trazo (24×24, currentColor), uno por acción; decorativos: el nombre va en el texto
  const P = {
    'revision.html': '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="m9 14 2 2 4-4"/>',
    'citas.html': '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="m9 15 2 2 4-4"/>',
    'ventanilla.html': '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    'grupos.html': '<circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0 1 12 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2A5 5 0 0 1 21 19"/>',
    'capacitacion.html': '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="m9 13 2 2 4-4"/>',
    'material-personal.html': '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21a2 2 0 0 1 2-2h13v2"/><path d="M9 7h6"/>',
    'asistencia.html': '<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3 6 1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17"/>',
    'aplicar.html': '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>',
    'acreditaciones.html': '<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8" cy="11" r="2"/><path d="M5 16a3 3 0 0 1 6 0M14 10h5M14 14h3"/>',
    'facturacion.html': '<path d="M6 2h12v20l-3-2-3 2-3-2-3 2z"/><path d="M9 7h6M9 11h6M9 15h4"/>',
    'configuracion.html': '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/>',
    'index.html': '<path d="M10 4H5v16h5"/><path d="M14 8l4 4-4 4M18 12H9"/>',
  };
  const icono = (href) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'ml-icono'); s.innerHTML = P[href] || ''; return s; };
  const el = (t, a = {}, h = []) => { const n = document.createElement(t); Object.entries(a).forEach(([k, v]) => { if (v != null) n.setAttribute(k, v); }); [].concat(h).forEach((x) => n.append(x)); return n; };
  function arma() {
    const viejo = document.querySelector('[data-sesion-personal]');
    const enlaces = viejo && [...viejo.querySelectorAll('.sesion-enlaces a')];
    if (!enlaces || !enlaces.length) return false;
    const nombre = viejo.querySelector('.sesion-nombre').firstChild.textContent;
    const perfil = viejo.querySelector('.sesion-perfil').textContent.replace('Perfil: ', '');
    const salir = enlaces.pop();
    let actual = '';
    const lista = el('div', { class: 'ml-lista', id: 'ml-lista', hidden: '' });
    GRUPOS.forEach(([titulo, hrefs], i) => {
      const suyos = enlaces.filter((a) => hrefs.includes(a.getAttribute('href').split('?')[0]));
      if (!suyos.length) return;
      const id = `ml-g${i}`;
      lista.append(el('section', { class: 'ml-grupo', 'aria-labelledby': id }, [el('p', { class: 'ml-grupo-titulo', id }, titulo),
        el('ul', {}, suyos.map((a) => {
          const texto = COMPLETO[a.textContent] || a.textContent;
          if (a.getAttribute('aria-current')) actual = texto;
          const base = a.getAttribute('href').split('?')[0];
          const c = CIFRAS[base];
          const hijos = [icono(base), el('span', { class: 'ml-nombre' }, texto)];
          if (c && c[0]) hijos.push(el('span', { class: `ml-cifra${c[2] ? ' ml-cifra-urgente' : ''}` }, [String(c[0]), el('span', { class: 'solo-lector' }, ` ${c[1]}`)]));
          return el('li', {}, el('a', { class: 'ml-enlace', href: a.getAttribute('href'), title: c && c[0] ? `${texto}: ${c[0]} ${c[1]}` : texto, 'aria-current': a.getAttribute('aria-current') }, hijos));
        }))]));
    });
    lista.append(el('div', { class: 'ml-salir' }, el('a', { class: 'ml-enlace', href: salir.getAttribute('href'), title: 'Salir' }, [icono('index.html'), el('span', { class: 'ml-nombre' }, 'Salir')])));
    const abrir = el('button', { type: 'button', class: 'ml-abrir', 'aria-expanded': 'false', 'aria-controls': 'ml-lista' },
      [el('span', { class: 'ml-hamb', 'aria-hidden': 'true' }, [el('i'), el('i'), el('i')]), 'Menú']);
    abrir.addEventListener('click', () => { const ab = abrir.getAttribute('aria-expanded') !== 'true'; abrir.setAttribute('aria-expanded', String(ab)); lista.hidden = !ab; });
    const plegar = el('button', { type: 'button', class: 'ml-plegar', 'aria-expanded': 'true', 'aria-controls': 'ml-lista' }, [el('span', { 'aria-hidden': 'true' }, '«'), el('span', { class: 'ml-texto' }, 'Ocultar menú')]);
    const nav = el('nav', { class: 'menu-lateral', 'aria-label': 'Secciones del personal' }, [
      el('div', { class: 'ml-barra' }, [el('p', { class: 'ml-quien' }, [el('strong', {}, nombre), el('span', {}, perfil)]), abrir]), lista, plegar]);
    const main = document.querySelector('main');
    const marco = el('div', { class: 'marco-lateral' });
    main.before(marco); marco.append(nav, main);
    const pon = (p) => { marco.dataset.plegado = String(p); plegar.setAttribute('aria-expanded', String(!p));
      plegar.lastChild.textContent = p ? 'Mostrar menú' : 'Ocultar menú'; plegar.firstChild.textContent = p ? '»' : '«'; };
    plegar.addEventListener('click', () => pon(marco.dataset.plegado !== 'true'));
    pon(!!window.MQ_PLEGADO);
    window.MQ_ABRIR = () => abrir.click();
    return true;
  }
  if (!arma()) { const t = setInterval(() => { if (arma()) clearInterval(t); }, 50); }
}());
