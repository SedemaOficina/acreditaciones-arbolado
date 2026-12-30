/* catalogos.js · «Catálogos» del personal (decisión de Liber del 15/12/2026).
   Las empresas (apd.organizacion, tipo privada) y las carreras (apd.carrera) se llenan con lo que escriben las personas al
   solicitar. La administración las depura aquí:
   - corregir el nombre (ortografía, acentos, espacios); el nombre anterior sigue llevando a la misma;
   - juntar dos que son la misma: la juntada se oculta y su nombre lleva a la que queda (fusionada_en y apd.catalogo_alias);
     las solicitudes ya enviadas no cambian, pero se cuentan y se clasifican con la que queda;
   - ocultar de la lista (deja de sugerirse) o volver a mostrar.
   Cada cambio pide motivo y queda en el historial (apd.catalogo_cambio y apd.catalogo_cambiado en la base).
   ACCESO SIMULADO (P27): el perfil sale de ?perfil= (administración si no se dice); a los demás, el estándar de acceso (sesion.js) les dice que no la abren.
   En la prueba los cambios se guardan en este navegador (archivos-prueba.js) y APD.cargar los aplica con las reglas de la base. */
(function () {
  'use strict';
  const { el, estado, fechaCorta } = APD;
  const P = APD_PERSONAL;
  const A = window.APD_ARCHIVOS_PRUEBA;
  const PA = window.APD_PERFIL_ACADEMICO;
  const $ = (s, r) => (r || document).querySelector(s);
  const params = new URLSearchParams(location.search);
  const perfil = P.perfilDePrueba('administracion');
  const quien = P.quienEs(perfil);
  const GRUPO = { principal: 'Carrera principal', afin: 'Carrera afín', disciplina_afin: 'Disciplina afín' };
  const nombreDe = (usuario) => (Object.values(P.PERFILES || {}).find((x) => x.usuario === usuario) || {}).nombre || usuario;
  const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

  APD.cargar().then((datos) => {
    P.pintaSesion($('[data-sesion-personal]'), 'catalogos', perfil);
    const historial = (datos.configuracion_historial || []).filter((h) => h.entidad === 'organizacion' || h.entidad === 'carrera');
    const filas = {
      organizacion: (datos.organizacion || []).filter((o) => o.tipo === 'privada'),
      carrera: datos.carrera || []
    };
    // La que queda: sigue fusionada_en hasta una que no esté juntada
    const final = (cat, id) => {
      let r = (datos[cat] || []).find((x) => x.id === id);
      for (let i = 0; r && r.fusionada_en && i < 10; i++) r = (datos[cat] || []).find((x) => x.id === r.fusionada_en);
      return r || null;
    };
    // Solicitudes de cada una (por la que queda)
    const cuenta = { organizacion: {}, carrera: {} };
    (datos.solicitud || []).forEach((s) => {
      const o = s.organizacion_id && final('organizacion', s.organizacion_id);
      if (o) cuenta.organizacion[o.id] = (cuenta.organizacion[o.id] || 0) + 1;
      const c = (s.carrera_id && final('carrera', s.carrera_id)) || (s.carrera && PA.destinoDe(datos, 'carrera', s.carrera));
      if (c) cuenta.carrera[c.id] = (cuenta.carrera[c.id] || 0) + 1;
    });
    // Otros nombres que llevan a cada una: las juntadas y los nombres corregidos
    const otrosNombres = (cat, r) => {
      const n = new Set(filas[cat].filter((x) => x.fusionada_en && final(cat, x.id) === r).map((x) => x.nombre));
      historial.filter((h) => h.entidad === cat && h.accion === 'corregir' && h.id === r.id).forEach((h) => n.add(h.antes));
      // Un cambio sólo de mayúsculas o acentos no es otro nombre
      return [...n].filter((x) => PA.normaliza(x) !== r.nombre_normalizado);
    };

    /* Lo que se acaba de hacer (después de guardar, la página se vuelve a cargar con ?hecho) */
    const hecho = params.get('hecho');
    if (hecho) {
      const cat = params.get('catalogo') === 'carrera' ? 'carrera' : 'organizacion';
      const r = filas[cat].find((x) => x.id === params.get('id'));
      const destino = r && r.fusionada_en ? final(cat, r.id) : null;
      const RES = !r ? null
        : hecho === 'corregir' ? [`Nombre corregido: «${r.nombre}»`, 'Así aparece desde ahora en la lista. Quien escriba el nombre anterior llegará a ésta.']
          : hecho === 'juntar' && destino ? [`«${r.nombre}» quedó junto con «${destino.nombre}»`, 'Ya no aparece en la lista. Sus solicitudes se cuentan con la que queda y quien escriba ese nombre llegará a ella.']
            : hecho === 'ocultar' ? [`«${r.nombre}» ya no aparece en la lista`, 'No se sugiere a quien solicita. Puede volver a mostrarla cuando quiera.']
              : hecho === 'mostrar' ? [`«${r.nombre}» aparece otra vez en la lista`, 'Se sugiere de nuevo a quien solicita.'] : null;
      if (RES) FormKit.resultado($('[data-resultado]'), { tono: 'ok', titulo: RES[0], texto: RES[1], quien: quien.nombre });
      ['hecho', 'catalogo', 'id'].forEach((k) => params.delete(k));
      history.replaceState(null, '', `${location.pathname}${params.toString() ? `?${params}` : ''}`);
    }

    /* Cada renglón: nombre, estado, solicitudes, otros nombres, último cambio y, para la administración, las acciones */
    const renglon = (cat, r) => {
      const n = cuenta[cat][r.id] || 0;
      const otros = otrosNombres(cat, r);
      const cambios = historial.filter((h) => h.entidad === cat && (h.id === r.id || h.destino === r.id));
      const ultimo = cambios[cambios.length - 1];
      const etiquetas = [];
      if (!r.activa) etiquetas.push(estado('Oculta', 'cerrado'));
      if (cat === 'carrera') etiquetas.push(r.grupo ? el('span', { class: 'config-nivel', texto: GRUPO[r.grupo] || r.grupo }) : estado('Sin clasificar', 'pend'));
      const boton = (accion, texto) => el('button', { type: 'button', class: 'btn-enlace', 'data-accion-catalogo': accion,
        'aria-label': `${texto}: ${r.nombre}`, texto });
      return el('li', { class: 'config-valor', 'data-id': r.id, 'data-nombre': PA.normaliza([r.nombre, ...otros].join(' ')) }, [
        el('div', { class: 'config-valor-cabeza' }, [el('span', { class: 'config-valor-nombre', texto: r.nombre }), ...etiquetas]),
        el('p', { class: 'config-valor-actual', texto: n ? `${plural(n, 'solicitud', 'solicitudes')}` : 'Sin solicitudes' }),
        otros.length ? el('p', { class: 'config-valor-desc', 'data-otros-nombres': '', texto: `También se escribió: ${otros.join(' · ')}` }) : null,
        ultimo ? el('p', { class: 'config-valor-cambio', texto: `Último cambio: ${fechaCorta(ultimo.en)}, ${nombreDe(ultimo.por)}. Motivo: ${ultimo.motivo}` }) : null,
        el('div', { class: 'acciones-catalogo' }, [
          boton('corregir', 'Corregir el nombre'),
          r.activa ? boton('juntar', 'Juntar con otra') : null,
          r.activa ? boton('ocultar', 'Ocultar de la lista') : boton('mostrar', 'Volver a mostrar')
        ])
      ]);
    };
    const orden = (a, b) => (b.activa - a.activa) || a.nombre.localeCompare(b.nombre, 'es');
    ['organizacion', 'carrera'].forEach((cat) => {
      const sec = $(`[data-catalogo="${cat}"]`);
      const vigentes = filas[cat].filter((r) => !r.fusionada_en).sort(orden);
      const ocultas = vigentes.filter((r) => !r.activa).length;
      $('[data-cuenta-catalogo]', sec).textContent = `${plural(vigentes.length, cat === 'carrera' ? 'carrera' : 'nombre', cat === 'carrera' ? 'carreras' : 'nombres')}${ocultas ? `, ${ocultas === 1 ? '1 oculta' : `${ocultas} ocultas`}` : ''}.`;
      $('[data-lista]', sec).replaceChildren(...vigentes.map((r) => renglon(cat, r)));
    });
    $('[data-cuenta]').textContent = 'Con su perfil puede corregir, juntar y ocultar. Cada cambio pide el motivo y queda en el historial.';

    /* Buscar: filtra los renglones de los dos catálogos por el nombre (sin acentos ni mayúsculas) */
    let pausa = null;
    $('#buscar').addEventListener('input', (e) => {
      const q = PA.normaliza(e.target.value);
      let visibles = 0;
      document.querySelectorAll('[data-catalogo] li[data-id]').forEach((li) => {
        const si = !q || li.dataset.nombre.includes(q);
        li.hidden = !si;
        if (si) visibles++;
      });
      clearTimeout(pausa);
      pausa = setTimeout(() => { $('[data-anuncio]').textContent = q ? `${plural(visibles, 'resultado', 'resultados')}.` : ''; }, 400);
    });
    $('#filtros').addEventListener('submit', (e) => e.preventDefault());

    /* El editor: un formulario para corregir, juntar, ocultar y volver a mostrar */
    const form = $('#form-catalogo');
    let actual = null;
    let origen = null;
    /* Lo escrito sin guardar, como en «Configuración» (P257), con el módulo «cambios» del estándar: compara el formulario con
       como se abrió. Al salir de la página pregunta el navegador (data-cambios); al abrir otro cambio, este recuadro.
       «Cancelar» descarta sin preguntar */
    let ultimoCampo = null;
    form.addEventListener('focusin', (e) => { if (e.target.matches('input, select, textarea')) ultimoCampo = e.target; });
    const alDia = () => { FormKit.cambios.huella(form); ultimoCampo = null; };
    function siSeDescarta(boton, sigue) {
      if ($('[data-editor]').hidden || !FormKit.cambios.hay(form)) { sigue(); return; }
      FormKit.confirma(boton, { titulo: '¿Descartar el cambio?', texto: `No ha guardado el cambio de «${actual.r.nombre}».`,
        si: 'Descartar cambio', no: 'Seguir editando', peligro: true }).then((si) => {
        if (si) { sigue(); return; }
        if (ultimoCampo) { ultimoCampo.focus({ preventScroll: true }); ultimoCampo.scrollIntoView({ block: 'center' }); }
      });
    }
    const ponValor = (id, v) => { const c = document.getElementById(id); c.value = v; c.dispatchEvent(new Event('input', { bubbles: true })); };
    const TITULO = { corregir: 'Corregir el nombre', juntar: 'Juntar', ocultar: 'Ocultar de la lista', mostrar: 'Volver a mostrar' };
    const BOTON = { corregir: 'Guardar el nombre', juntar: 'Juntar', ocultar: 'Ocultar', mostrar: 'Volver a mostrar' };
    function abre(cat, r, accion, boton) {
      actual = { cat, r, accion }; origen = boton;
      ponValor('accion', accion); ponValor('nombre', r.nombre); ponValor('motivo', '');
      const sel = document.getElementById('destino');
      const opciones = filas[cat].filter((x) => x.id !== r.id && x.activa && !x.fusionada_en && (cat !== 'organizacion' || x.tipo === r.tipo))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
      sel.replaceChildren(el('option', { value: '', texto: 'Elija una' }), ...opciones.map((x) => el('option', { value: x.id, texto: x.nombre })));
      ponValor('destino', '');
      alDia();
      const n = cuenta[cat][r.id] || 0;
      $('[data-editor-titulo]').textContent = `${TITULO[accion]}: «${r.nombre}»`;
      $('[data-editor-bajada]').textContent = accion === 'juntar'
        ? `${n ? `${plural(n, 'solicitud', 'solicitudes')} se contará${n === 1 ? '' : 'n'} con la que elija. ` : ''}Ésta deja de aparecer en la lista.`
        : accion === 'ocultar' ? 'Deja de sugerirse a quien solicita. Las solicitudes que ya la tienen no cambian.'
          : accion === 'mostrar' ? 'Se sugiere otra vez a quien solicita.'
            : 'Corrija ortografía, acentos o espacios. Las solicitudes ya enviadas no cambian.';
      $('[data-editor-boton]').textContent = BOTON[accion];
      $('[data-editor]').hidden = false;
      $('[data-editor]').scrollIntoView({ block: 'start' });
      $('#t-cambio').setAttribute('tabindex', '-1');
      FormKit.enfoca($('#t-cambio'));
    }
    const cierra = () => { $('[data-editor]').hidden = true; alDia(); if (origen) origen.focus(); };
    document.querySelectorAll('[data-catalogo]').forEach((sec) => sec.addEventListener('click', (e) => {
      const b = e.target.closest('[data-accion-catalogo]');
      const li = b && b.closest('li[data-id]');
      const cat = sec.dataset.catalogo;
      const r = li && filas[cat].find((x) => x.id === li.dataset.id);
      if (r) siSeDescarta(b, () => abre(cat, r, b.dataset.accionCatalogo, b));
    }));
    $('[data-cancelar]').addEventListener('click', cierra);

    const falla = (campo, mensaje) => Promise.reject(Object.assign(new Error(mensaje), { errores: [{ campo, mensaje }] }));
    // La prueba vive en la fecha simulada (fecha_corte), a la hora real con milésimas (identifica el cambio para retirarlo)
    const ahora = () => { const t = new Date(); return `${datos.fecha_corte}T${t.toLocaleTimeString('en-GB', { timeZone: 'America/Mexico_City', hour12: false })}.${String(t.getMilliseconds()).padStart(3, '0')}-06:00`; };
    FormKit.iniciar(form, {
      enviar(payload) {
        const d = payload.datos;
        const { cat, r, accion } = actual;
        const motivo = String(d.motivo || '').trim();
        const evento = { tipo: 'catalogo', catalogo: cat, accion, id: r.id, motivo, perfil, por: quien.usuario, en: ahora() };
        let aplicado;
        if (accion === 'corregir') {
          const nombre = String(d.nombre || '').trim().replace(/\s+/g, ' ');
          const n = PA.normaliza(nombre);
          if (!n) return falla('nombre', 'Escriba el nombre.');
          if (nombre === r.nombre) return falla('nombre', 'Es el mismo nombre que ya tiene: escriba el correcto.');
          const otra = PA.destinoDe(datos, cat, nombre);
          if (otra && otra.id !== r.id) return falla('nombre', `Ese nombre ya lo tiene «${otra.nombre}»: si son la misma, júntelas.`);
          evento.nombre = nombre;
          aplicado = (x) => (x[cat] || []).some((y) => y.id === r.id && y.nombre === nombre);
        } else if (accion === 'juntar') {
          if (!d.destino) return falla('destino', 'Elija con cuál se junta.');
          evento.destino = d.destino;
          aplicado = (x) => (x[cat] || []).some((y) => y.id === r.id && y.fusionada_en === d.destino);
        } else {
          aplicado = (x) => (x[cat] || []).some((y) => y.id === r.id && y.activa === (accion === 'mostrar'));
        }
        const que = `el cambio de «${r.nombre}»`;
        const ev = A.guardaEventoConfiguracion(evento);
        if (!ev) return Promise.reject(APD.noGuardo('No se guardó', que, 'usted'));
        return APD.cargar().then((x) => {
          if (aplicado(x)) return { cat, id: r.id, accion };
          A.retiraEventoConfiguracion(ev.en);
          return Promise.reject(APD.noGuardo('No se guardó', que, 'usted'));
        });
      },
      alFallar(e) { APD.muestraRechazo(e, form); },
      alEnviar(r) { alDia(); location.href = P.conHecho(`catalogos.html?hecho=${r.accion}&catalogo=${r.cat}&id=${encodeURIComponent(r.id)}`); }
    });
  }).catch(() => {
    $('[data-cuenta]').textContent = 'No se pudieron cargar los catálogos. Intente de nuevo más tarde.';
  });
}());
