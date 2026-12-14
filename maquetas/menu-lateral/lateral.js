/* MAQUETA (14/12/2026) · Menú lateral del personal por perfil. Toma los enlaces que hoy pinta pintaSesion (personal.js)
   y los vuelve a acomodar, agrupados y con su nombre completo. No forma parte del sitio. */
(function () {
  const GRUPOS = [
    ['Trámites', ['revision.html', 'citas.html', 'ventanilla.html']],
    ['Capacitación', ['grupos.html', 'capacitacion.html', 'material-personal.html', 'asistencia.html', 'aplicar.html']],
    ['Acreditaciones', ['acreditaciones.html']],
    ['Facturación', ['facturacion.html']],
    ['Administración', ['configuracion.html']],
  ];
  const COMPLETO = { 'Confirmar grupos': 'Grupos por asignar y confirmar', Material: 'Material de estudio' };
  const CIFRAS = window.MQ_CIFRAS || {};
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
          const n = CIFRAS[a.getAttribute('href').split('?')[0]];
          const hijos = [el('span', {}, texto)];
          if (n) hijos.push(el('span', { class: 'ml-cifra' }, [String(n), el('span', { class: 'solo-lector' }, ' por atender')]));
          return el('li', {}, el('a', { class: 'ml-enlace', href: a.getAttribute('href'), 'aria-current': a.getAttribute('aria-current') }, hijos));
        }))]));
    });
    lista.append(el('div', { class: 'ml-salir' }, el('a', { class: 'ml-enlace', href: salir.getAttribute('href') }, 'Salir')));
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
