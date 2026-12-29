/* mis-grupos.js · «Mis grupos» (instructor): la única entrada de su menú (decisión de Liber del 22/12/2026). Sustituye a
   «Asistencia» y «Aplicación de examen», que ahora se abren desde el grupo. Los grupos van por lo que les toca
   (APD_PERSONAL.misGrupos): hoy, a los que les falta algo, próximos y terminados. Cada renglón dice en qué va el grupo y
   lleva un solo botón, con lo que sigue. Una sección sin grupos no aparece, salvo «Hoy», que dice que no hay.
   ACCESO SIMULADO: perfil ficticio «instructor» (P27). */
(function () {
  'use strict';
  const { el, estado, plural } = APD;
  const P = APD_PERSONAL;
  const caja = document.querySelector('[data-mis-grupos]');
  const TERMINADOS_A_LA_VISTA = 5;

  const enlace = (pagina, folio, mas = '') => `${pagina}.html?folio=${encodeURIComponent(folio)}${mas}`;
  const dias = (l) => (l.length === 1 ? `el día ${l[0]}` : `los días ${l.slice(0, -1).join(', ')} y ${l[l.length - 1]}`);

  /* Un renglón: el grupo por su nombre calculado, sus datos, en qué va y su botón. accion: [dirección, texto] */
  function renglon(x, { datosLinea, etiquetas, accion, principal }) {
    const id = `g-${x.g.folio}`;
    return el('li', { class: 'mi-grupo', 'data-grupo': x.g.folio }, [
      el('div', { class: 'mi-grupo-quien' }, [el('h4', { class: 'mi-grupo-nombre', id }, [APD.grupoTitulo(x.g, x.datos)]), APD.lineaDatos(datosLinea)]),
      el('div', { class: 'mi-grupo-estado' }, etiquetas),
      el('a', { class: `btn ${principal ? 'btn-primario' : 'btn-secundario'}`, href: accion[0], 'aria-describedby': id, texto: accion[1] })
    ]);
  }
  function seccion(clave, titulo, hijos) {
    return el('section', { class: 'mis-grupos-seccion', 'data-seccion-grupos': clave, 'aria-labelledby': `t-${clave}` },
      [el('h3', { class: 'titulo-bloque', id: `t-${clave}`, texto: titulo })].concat(hijos));
  }
  const lista = (hijos) => el('ul', { class: 'mis-grupos' }, hijos);

  APD_COLA.muestra(document.querySelector('[data-cola]'));
  APD.cargar().then(() => APD_COLA.envia()).then(() => APD.cargar()).then((datos) => {
    P.pintaSesion(document.querySelector('[data-sesion-personal]'), 'mis-grupos', 'instructor');
    const mios = P.misGrupos(datos, P.INSTRUCTORA.usuario);
    for (const l of Object.values(mios)) for (const x of l) x.datos = datos;
    const personas = (x) => plural(x.n, 'persona', 'personas');
    const partes = [];

    /* Hoy. Un solo botón principal por pantalla (C6-02): el del grupo con examen o, si ninguno tiene, el primero */
    const conExamen = mios.hoy.findIndex((x) => x.dia.examen);
    partes.push(seccion('hoy', `Hoy, ${APD.fechaLarga(APD.hoy(datos))}`, [mios.hoy.length ? lista(mios.hoy.map((x, i) => renglon(x, {
      datosLinea: [x.dia.examen ? APD.lugarExamen(datos, x.g) : APD.lugarDelGrupo(datos, x.g), APD.hhmm(x.g.hora_entrada), personas(x)],
      etiquetas: [estado(x.dia.examen && x.dia.de > 1 ? `Día ${x.dia.n} de ${x.dia.de} · examen hoy` : x.dia.texto, x.dia.examen ? 'pend' : 'marcha'), x.faltan.length ? estado(`Falta capturar ${dias(x.faltan)}`, 'error') : null].filter(Boolean),
      accion: x.dia.examen ? [enlace('aplicar', x.g.folio), 'Pasar lista y aplicar'] : [enlace('asistencia', x.g.folio), 'Pasar asistencia'],
      principal: i === Math.max(0, conExamen)
    }))) : el('p', { class: 'texto-gris', texto: 'No tiene grupos con clase ni examen.' })]));

    /* Le falta algo: ya terminó su último día y el grupo no se puede cerrar */
    if (mios.pendientes.length) {
      partes.push(seccion('pendientes', 'Le falta algo', [lista(mios.pendientes.map((x, i) => renglon(x, {
        datosLinea: [`Terminó el ${APD.fechaCorta(x.ultimo)}`, personas(x)],
        etiquetas: [x.faltan.length ? estado(`Falta capturar ${dias(x.faltan)}`, 'error') : x.sinResultado ? estado(`Falta el resultado de ${plural(x.sinResultado, 'persona', 'personas')}`, 'error')
          : estado(`La Dirección define el resultado de ${plural(x.porDefinir, 'persona', 'personas')}`, 'pend')],
        accion: !x.faltan.length && !x.sinResultado ? [enlace('aplicar', x.g.folio), 'Ver resultados'] : x.faltan.length ? [enlace('asistencia', x.g.folio, `&dia=${x.faltan[0]}`), 'Completar'] : [enlace('aplicar', x.g.folio), 'Completar'],
        principal: !mios.hoy.length && !i && Boolean(x.faltan.length || x.sinResultado)
      })))]));
    }
    if (mios.proximos.length) {
      partes.push(seccion('proximos', 'Próximos', [lista(mios.proximos.map((x) => renglon(x, {
        datosLinea: [APD.lugarDelGrupo(datos, x.g), APD.hhmm(x.g.hora_entrada), personas(x)],
        etiquetas: [x.g.estado === 'confirmado' ? estado('Confirmado', 'ok') : estado('Por confirmar', 'pend')],
        accion: [P.fichaGrupo(x.g.folio, 'instructor'), 'Ver el grupo']
      })))]));
    }
    if (mios.terminados.length) {
      const filas = mios.terminados.map((x) => {
        const deEste = datos.examen.filter((e) => x.inscritas.some((i) => i.id === e.inscripcion_id));
        const si = deEste.filter((e) => Number(e.calificacion) >= Number(x.c.calificacion_minima)).length;
        const no = deEste.length - si;
        return renglon(x, { datosLinea: [personas(x), `${si} ${si === 1 ? 'aprobó' : 'aprobaron'}`, no ? `${no} no ${no === 1 ? 'aprobó' : 'aprobaron'}` : null,
          x.n - deEste.length ? `${x.n - deEste.length} sin examen` : null],
        etiquetas: [estado('Concluido', '')], accion: [P.fichaGrupo(x.g.folio, 'instructor'), 'Ver resultados'] });
      });
      filas.slice(TERMINADOS_A_LA_VISTA).forEach((f) => { f.hidden = true; });
      const hijos = [lista(filas)];
      if (filas.length > TERMINADOS_A_LA_VISTA) {
        const mas = el('button', { type: 'button', class: 'btn-enlace', texto: `Ver los ${filas.length}` });
        mas.addEventListener('click', () => { filas.forEach((f) => { f.hidden = false; }); mas.remove(); filas[TERMINADOS_A_LA_VISTA].querySelector('a').focus(); });
        hijos.push(mas);
      }
      partes.push(seccion('terminados', 'Terminados', hijos));
    }
    caja.removeAttribute('aria-live');
    caja.replaceChildren(...partes);
  }).catch(() => { caja.replaceChildren(el('p', { texto: 'No se pudieron cargar sus grupos. Intente de nuevo más tarde.' })); });
}());
