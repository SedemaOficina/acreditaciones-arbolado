/* ayuda-pinta.js · Arma la página de ayuda, igual para el personal (ayuda.html) y para quien hace el trámite
   (ayuda-tramite.html): buscador, índice de secciones y las secciones que le da cada página (ayuda.js y ayuda-tramite.js).
   Maqueta aprobada por Liber el 27/12/2026. */
(function (global) {
  'use strict';
  const { el } = APD;
  /* Los manuales, cuando existan: [clave de quién lo consulta («solicitante» o el perfil), título, archivo PDF]. Vacío hasta
     que se escriban con la versión final (Liber, 27/12/2026): mientras tanto, la sección no sale. Cada quien ve el suyo y la
     administración, todos. */
  const MANUALES = [];

  const correo = (t) => el('a', { href: `mailto:${t}`, texto: t });
  /* Una pregunta plegada: su título, los pasos (numerados si son instrucciones y hay más de uno) y el botón a la pantalla */
  function plegable(titulo, pasos, { href, boton, numerar } = {}) {
    return el('details', { class: 'plegable ay-item' }, [el('summary', { class: 'plegable-titulo', texto: titulo }),
      el('div', { class: 'plegable-cuerpo' }, [
        ...(numerar && pasos.length > 1 ? [el('ol', {}, pasos.map((p) => el('li', { texto: p })))] : pasos.map((p) => el('p', { texto: p }))),
        href ? el('a', { class: 'btn btn-secundario ay-ir', href, texto: boton }) : null])]);
  }
  // Pares: palabra y qué significa, o asunto y a quién acudir
  const pares = (lista, clase) => el('dl', { class: clase }, lista.map(([t, d]) => el('div', { class: 'ay-item' }, [el('dt', { texto: t }), el('dd', {}, [d])])));
  function manuales(quien) {
    const suyos = MANUALES.filter(([de]) => de === quien || quien === 'administracion');
    return suyos.length ? [['manual', suyos.length > 1 ? 'Manuales' : 'Manual', [el('ul', { class: 'ay-manuales' }, suyos.map(([, titulo, archivo]) =>
      el('li', { class: 'ay-item' }, [el('span', { texto: titulo }), el('a', { class: 'btn btn-secundario', href: archivo, target: '_blank', rel: 'noopener' },
        ['Abrir el PDF', el('span', { class: 'solo-lector', texto: `: ${titulo} (se abre en otra pestaña)` })])])))]]] : [];
  }
  const llano = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

  /* Lo que la gente escribe y lo que dice la ayuda (revisión del 27/12/2026): palabras afines, por su inicio y sin acentos;
     buscar una encuentra las demás */
  const AFINES = ['cuesta costo precio cuota monto banco deposit transferencia pago paga', 'cancel anular', 'bloque desbloque', 'rechaz', 'contrasena clave password', 'fotografia foto',
    'robo robada robaron', 'perdi perdida extravi', 'danada dano deterior', 'correo mail email', 'telefono celular', 'cargar subir adjuntar', 'factura cfdi',
    'direccion ubicacion domicilio', 'renovar renovacion vencida vencio venza', 'instructor maestro profesor', 'falta asistencia inasistencia'].map((g) => g.split(' '));
  // No distinguen una respuesta de otra
  const VACIAS = new Set('que como cual cuando cuanto cuanta donde quien para por con sin una uno unos unas los las del mis sus puedo puede quiero quiere tengo tiene hay hacer necesito'.split(' '));
  // Cada palabra buscada, en singular, con sus afines
  const buscadas = (t) => llano(t).split(' ').filter((w) => w.length > 2 && !VACIAS.has(w)).map((w) => {
    const raiz = w.length > 5 && /[^aeiou]es$/.test(w) ? w.slice(0, -2) : w.length > 3 ? w.replace(/s$/, '') : w;
    return AFINES.filter((g) => g.some((a) => raiz.startsWith(a) || (raiz.length > 3 && a.startsWith(raiz)))).flat().concat(raiz);
  });

  /* secciones: [id, título, contenido]; busca: etiqueta del buscador; sinResultados: qué hacer si no encuentra nada */
  function pinta(main, { quien, busca, secciones, sinResultados }) {
    const todas = secciones.concat(manuales(quien));
    const campo = el('input', { class: 'control', type: 'search', id: 'ay-busca', autocomplete: 'off' });
    const cuenta = el('p', { class: 'ayuda', role: 'status', 'data-cuenta': '' });
    const nada = el('p', { class: 'tarjeta ay-nada', hidden: true }, sinResultados);
    const indice = el('nav', { class: 'ay-indice', 'aria-label': 'Secciones de la ayuda' }, todas.map(([id, t]) => el('a', { href: `#t-${id}`, texto: t })));
    main.querySelector('[data-ayuda-cabeza]').append(
      el('div', { class: 'campo' }, [el('label', { class: 'etiqueta', for: 'ay-busca', texto: busca }), campo, cuenta]), indice);
    main.append(...todas.map(([id, t, hijos]) => el('section', { class: 'tarjeta ay-sec', 'data-ay': id, 'aria-labelledby': `t-${id}` },
      [el('h2', { class: 'titulo-bloque', id: `t-${id}`, tabindex: '-1', texto: t }), ...hijos])), nada);

    const $$ = (s) => main.querySelectorAll(s);
    campo.addEventListener('input', () => {
      // Por inicio de palabra, sin acentos: «cita» no encuentra «capacitación»
      const q = buscadas(campo.value);
      let n = 0;
      for (const i of $$('.ay-item')) {
        const texto = ` ${llano(i.textContent)}`;
        i.hidden = !q.every((formas) => formas.some((w) => texto.includes(` ${w}`)));
        if (!i.hidden) n += 1;
      }
      const vacio = (caja) => q.length > 0 && !caja.querySelector('.ay-item:not([hidden])');
      for (const caja of $$('.ay-grupo, .ay-sec')) caja.hidden = vacio(caja);
      indice.hidden = q.length > 0;
      nada.hidden = n > 0;
      cuenta.textContent = q.length && n ? `${n} ${n === 1 ? 'resultado' : 'resultados'}` : '';
    });
  }
  global.APD_AYUDA = { pinta, plegable, pares, correo };
}(window));
