/* configuracion.js · «Configuración» del personal (bloque 3 de la configuración; decisiones de Liber del 13/12/2026).
   Los parámetros de la base por apartado, con su nivel:
   - A, operación: los cambia la administración; capacitación, sólo horarios y lugares del curso y del examen;
   - B, plazos y umbrales de los lineamientos: sólo la administración, con el acuerdo de la Gaceta que lo funda;
   - C, sólo consulta: los cambia una versión nueva del sistema.
   Cambiar pide el valor nuevo y el motivo (y el fundamento en el B); la base revisa lo mismo (apd.parametro_cambio) y lo
   deja en la bitácora, de donde sale el historial. El calendario de días inhábiles lo llena sólo la administración
   (apd.dia_inhabil_cambio). Un cambio aplica hacia adelante: los grupos ya creados conservan sus reglas (bloque 113).
   ACCESO SIMULADO (P27): el perfil sale de ?perfil= (administración si no se dice). En la prueba los cambios se guardan
   en este navegador (archivos-prueba.js, apd.personal.configuracion) y APD.cargar los aplica con las reglas de la base. */
(function () {
  'use strict';
  const { el, estado, fechaCorta } = APD;
  const P = APD_PERSONAL;
  const A = window.APD_ARCHIVOS_PRUEBA;
  const $ = (s, r) => (r || document).querySelector(s);
  const params = new URLSearchParams(location.search);
  const perfil = P.perfilDePrueba('administracion');
  const quien = P.quienEs(perfil);
  const TEMAS = [
    ['curso_examen', 'Curso y examen', 'Dónde y a qué hora. Capacitación también los cambia.'],
    ['cotejo', 'Citas de cotejo documental', 'El horario en que se dan las citas.'],
    ['sede_informes', 'Sede e informes', 'Lo que la persona lee para llegar, pagar, recoger su credencial y pedir informes, y quién firma la credencial.'],
    ['grupos', 'Grupos', 'Cuándo puede empezar un grupo y cuántos van a la vez.'],
    ['plazos', 'Plazos de los lineamientos', 'Plazos y umbrales que fijan los lineamientos: se cambian con el acuerdo publicado en la Gaceta Oficial.'],
    ['examen', 'Examen', 'Cuántas preguntas y minutos tiene cada examen, con el aval del área técnica, y lo que pasa si se corta la luz o la red.'],
    ['archivos', 'Archivos', 'Lo más que puede pesar un archivo y cuántos días se guarda la fotografía anterior de una cuenta.'],
    ['sistema', 'Solo consulta', 'Permisos, seguridad y requisitos de ley: los cambia una versión nueva del sistema, no esta pantalla.']
  ];

  /* Cómo saldrá la firma en la credencial: con nombre y cargo, o pendiente mientras falte alguno */
  function firmaEnCredencial(d) {
    const f = APD.firmante(d);
    return el('p', { class: 'ayuda-bloque', 'data-firma-credencial': '', texto: f
      ? `La credencial sale firmada por ${f.nombre}, ${f.cargo}.`
      : 'Falta el nombre o el cargo de quien firma la credencial: no se puede emitir con firma hasta que estén los dos.' });
  }

  /* El valor como lo lee una persona: una hora como H:MM, los bytes en MB, lo vacío y lo pendiente dicho con palabras */
  function legible(p) {
    const v = String(p.valor == null ? '' : p.valor);
    if (p.tipo === 'hora_opcional' && !v) return 'Sin hora aparte';
    if (p.tipo === 'rfc_opcional' && !String(v).trim()) return 'Sin revisar';
    if (/^\[pendiente/i.test(v)) return 'Pendiente';
    if (p.tipo === 'hora' || p.tipo === 'hora_opcional') return v.replace(/^0(\d):/, '$1:');
    if (/_bytes$/.test(p.clave)) return APD.tamano(Number(v));
    if (p.tipo === 'lista') return v.split(',').join(', ');
    return v;
  }
  const ultimoCambio = (datos, entidad, id) => (datos.configuracion_historial || []).filter((h) => h.entidad === entidad && h.id === id);
  const nombreDe = (usuario) => (Object.values(P.PERFILES || {}).find((x) => x.usuario === usuario) || {}).nombre || usuario;

  APD.cargar().then((datos) => {
    P.pintaSesion($('[data-sesion-personal]'), 'configuracion', perfil);
    const parametros = (datos.parametro || []).filter((p) => p.tema);
    const editables = parametros.filter((p) => !APD.puedeCambiar(p, perfil));
    // El directivo y los demás perfiles sólo consultan (plan, §6)
    $('[data-cuenta]').textContent = editables.length
      ? `${parametros.length} valores en ${TEMAS.length} apartados. Con su perfil puede cambiar ${editables.length === 1 ? '1' : editables.length}; los demás, solo consultarlos.`
      : `${parametros.length} valores en ${TEMAS.length} apartados. Con su perfil solo puede consultarlos.`;

    /* Lo que se acaba de hacer (después de guardar, la página se vuelve a cargar con ?hecho) */
    const hecho = params.get('hecho');
    if (hecho) {
      const p = parametros.find((x) => x.clave === params.get('clave'));
      const cc = hecho === 'cupo_curso' ? (datos.curso || []).find((x) => `${x.tipo_acreditacion}/${x.modalidad}` === params.get('curso')) : null;
      const RES = cc ? [`Cupos de ${APD.cursoLargo(cc.tipo_acreditacion, cc.modalidad)} cambiados`, `Ahora: de ${cc.cupo_minimo} a ${cc.cupo_maximo} personas. Aplica a los grupos que se creen desde hoy; los ya creados conservan su cupo.`]
        : hecho === 'parametro' && p ? [`«${p.nombre}» cambiado`, `Ahora: ${legible(p)}. Aplica desde hoy; los grupos ya creados conservan sus reglas y las citas ya dadas, su hora.`]
        : hecho === 'inhabil' ? [`${fechaCorta(params.get('fecha'))} agregado como día inhábil`, 'Ya no cuenta en los plazos en días hábiles, ni para citas ni para cursos. Las citas y los grupos ya dados ese día no se mueven solos: revíselos.']
          : hecho === 'desactivado' ? [`${fechaCorta(params.get('fecha'))} vuelve a ser hábil`, 'Cuenta otra vez en los plazos en días hábiles.'] : null;
      if (RES) FormKit.resultado($('[data-resultado]'), { tono: 'ok', titulo: RES[0], texto: RES[1], quien: quien.nombre });
      ['hecho', 'clave', 'fecha', 'curso'].forEach((k) => params.delete(k));
      history.replaceState(null, '', `${location.pathname}${params.toString() ? `?${params}` : ''}`);
    }

    /* Los apartados: cada valor con para qué sirve, su nivel, su último cambio y, si el perfil puede, «Cambiar» */
    const porClave = Object.fromEntries(parametros.map((p) => [p.clave, p]));
    $('[data-temas]').replaceChildren(...TEMAS.map(([tema, titulo, bajada]) => {
      const lista = parametros.filter((p) => p.tema === tema);
      if (!lista.length) return document.createComment(` ${tema}: sin valores `);
      const idT = `t-tema-${tema}`;
      return el('section', { class: 'tarjeta', 'aria-labelledby': idT, 'data-tema': tema }, [
        el('h2', { class: 'titulo-paso', id: idT, texto: titulo }),
        el('p', { class: 'bajada', texto: bajada }),
        tema === 'sede_informes' ? firmaEnCredencial(datos) : document.createComment(' sin firma '),
        el('ul', { class: 'lista-config' }, lista.map((p) => {
          const cambios = ultimoCambio(datos, 'parametro', p.clave);
          const ultimo = cambios[cambios.length - 1];
          const puede = !APD.puedeCambiar(p, perfil);
          return el('li', { class: 'config-valor', 'data-clave': p.clave }, [
            el('div', { class: 'config-valor-cabeza' }, [
              el('span', { class: 'config-valor-nombre', texto: p.nombre }),
              p.nivel === 'B' ? el('span', { class: 'config-nivel', texto: 'Lineamientos: con acuerdo de la Gaceta' }) : null
            ]),
            el('p', { class: 'config-valor-actual', 'data-valor': p.clave, texto: legible(p) }),
            // Textos mínimos (13/12/2026): la descripción, plegada; «Sin cambios desde la instalación» ya no se escribe
            el('details', { class: 'config-valor-mas' }, [el('summary', { texto: 'Qué es' }),
              el('p', { class: 'config-valor-desc', texto: p.descripcion.replace(/\s*\([^)]*\)\.?$/, '.').replace(/\s*\[pendiente[^\]]*\]/gi, '') })]),
            el('p', { class: 'config-valor-cambio', hidden: !(ultimo || p.actualizado_por) }, [document.createTextNode(ultimo
              ? `Último cambio: ${fechaCorta(ultimo.en)}, ${nombreDe(ultimo.por)}. Motivo: ${ultimo.motivo}${ultimo.fundamento ? ` Fundamento: ${ultimo.fundamento}` : ''}`
              : p.actualizado_por ? `Último cambio: ${fechaCorta(p.actualizado_en)}, ${nombreDe(p.actualizado_por)}.` : '')]),
            puede ? el('button', { type: 'button', class: 'btn-enlace', 'data-cambiar': p.clave, 'aria-label': `Cambiar: ${p.nombre}`, texto: 'Cambiar' }) : null
          ]);
        }))
      ]);
    }));

    /* Los cupos de cada curso (bloque 5, nivel B): los ven todos; los cambia la administración con motivo y fundamento */
    const admin = perfil === 'administracion';
    const cursos = (datos.curso || []).slice().sort((a, b) => P.CURSOS.findIndex(([t, m]) => t === a.tipo_acreditacion && m === a.modalidad)
      - P.CURSOS.findIndex(([t, m]) => t === b.tipo_acreditacion && m === b.modalidad));
    const idCurso = (c) => `${c.tipo_acreditacion}/${c.modalidad}`;
    $('[data-cupos-cursos]').hidden = !cursos.length;
    $('[data-cursos]').replaceChildren(...cursos.map((c) => {
      const cambios = ultimoCambio(datos, 'curso', idCurso(c));
      const ultimo = cambios[cambios.length - 1];
      const nombre = APD.cursoLargo(c.tipo_acreditacion, c.modalidad);
      return el('li', { class: 'config-valor', 'data-curso': idCurso(c) }, [
        el('div', { class: 'config-valor-cabeza' }, [
          el('span', { class: 'config-valor-nombre', texto: nombre }),
          el('span', { class: 'config-nivel', texto: 'Lineamientos: con acuerdo de la Gaceta' })
        ]),
        el('p', { class: 'config-valor-actual', 'data-cupo-curso': idCurso(c), texto: `De ${c.cupo_minimo} a ${c.cupo_maximo} personas` }),
        el('p', { class: 'config-valor-cambio', texto: ultimo
          ? `Último cambio: ${fechaCorta(ultimo.en)}, ${nombreDe(ultimo.por)}. Motivo: ${ultimo.motivo} Fundamento: ${ultimo.fundamento}`
          : '', hidden: !ultimo }),
        admin ? el('button', { type: 'button', class: 'btn-enlace', 'data-cambiar-cupo': idCurso(c), 'aria-label': `Cambiar los cupos: ${nombre}`, texto: 'Cambiar' }) : null
      ]);
    }));

    /* El calendario de días inhábiles: lo ven todos; lo llena y lo desactiva la administración */
    const dias = (datos.dia_inhabil || []).slice().sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
    const activos = dias.filter((x) => x.activo !== false);
    $('[data-calendario-inhabiles]').hidden = false;
    $('[data-inhabiles-cuenta]').textContent = activos.length
      ? `${activos.length === 1 ? '1 día inhábil' : `${activos.length} días inhábiles`} además de sábado y domingo.`
      : 'Ninguno por ahora: solo sábado y domingo son inhábiles.';
    $('[data-inhabiles]').replaceChildren(...dias.map((x) => el('li', { class: 'config-valor', 'data-fecha': String(x.fecha).slice(0, 10) }, [
      el('div', { class: 'config-valor-cabeza' }, [
        el('span', { class: 'config-valor-nombre', texto: APD.fechaLarga(x.fecha, { mayuscula: true }) }),
        x.activo === false ? estado('Desactivado', 'cerrado') : estado('Inhábil', 'pend')
      ]),
      el('p', { class: 'config-valor-desc', texto: `${x.motivo}${x.fundamento ? `. Fundamento: ${x.fundamento}` : ''}` }),
      admin ? el('button', { type: 'button', class: 'btn-enlace', 'data-dia': String(x.fecha).slice(0, 10), 'data-activo': x.activo === false ? 'no' : 'si',
        'aria-label': `${x.activo === false ? 'Volver a marcar como inhábil' : 'Desactivar'}: ${fechaCorta(x.fecha)}`, texto: x.activo === false ? 'Volver a marcar como inhábil' : 'Desactivar' }) : null
    ])));
    $('[data-inhabiles]').hidden = !dias.length;
    $('[data-inhabil-agregar-marco]').hidden = !admin;

    const noGuardo = (que) => () => Promise.reject(APD.noGuardo('No se guardó', que, 'usted'));
    const falla = (campo, mensaje) => Promise.reject(Object.assign(new Error(mensaje), { errores: [{ campo, mensaje }] }));
    /* Guarda el evento y comprueba que la regla lo aplicó (nunca un éxito falso); si no, lo retira y dice por qué */
    // La prueba vive en la fecha simulada (fecha_corte): lo hecho hoy se registra ese día, a la hora real (con milésimas:
    // la hora identifica el cambio para retirarlo si la regla no lo aplicó)
    const ahora = () => { const n = new Date(); return `${datos.fecha_corte}T${n.toLocaleTimeString('en-GB', { timeZone: 'America/Mexico_City', hour12: false })}.${String(n.getMilliseconds()).padStart(3, '0')}-06:00`; };
    function guardaYComprueba(evento, aplicado, que) {
      const ev = A.guardaEventoConfiguracion(Object.assign({ perfil, por: quien.usuario, en: ahora() }, evento));
      if (!ev) return noGuardo(que)();
      return APD.cargar().then((d) => {
        if (aplicado(d)) return true;
        A.retiraEventoConfiguracion(ev.en);
        return Promise.reject(APD.noGuardo('No se guardó', que, 'usted'));
      });
    }

    /* Cambiar un valor */
    const form = $('#form-parametro');
    let actual = null;
    let origen = null;
    const ponValor = (id, v) => { const c = document.getElementById(id); c.value = v; c.dispatchEvent(new Event('input', { bubbles: true })); };
    const AYUDA = {
      entero: 'Un número entero, sin puntos ni comas.',
      hora: 'Como HH:MM, en 24 horas. Ejemplo: 09:00.',
      hora_opcional: 'Como HH:MM, en 24 horas, o vacía si no hay una hora aparte. Ejemplo: 10:30.',
      rfc_opcional: 'El RFC de la Secretaría, de 12 caracteres; vacío, no se revisa el emisor de la factura.',
      lista: 'Las claves separadas por coma, sin espacios.',
      texto: 'Como lo leerá la persona.'
    };
    function abre(p, boton) {
      actual = p; origen = boton;
      ponValor('clave', p.clave); ponValor('nivel', p.nivel);
      ponValor('valor', p.valor); ponValor('motivo', ''); ponValor('fundamento', '');
      $('[data-editor-titulo]').textContent = `Cambiar «${p.nombre}»`;
      $('[data-editor-bajada]').textContent = `Ahora: ${legible(p)}. ${p.tema === 'curso_examen' || p.tema === 'grupos' ? 'Aplica a los grupos que se creen desde hoy; los ya creados conservan sus reglas.' : 'Aplica desde que lo guarde.'}`;
      $('[data-valor-etiqueta]').textContent = p.tipo.startsWith('hora') ? 'Hora nueva' : 'Valor nuevo';
      $('[data-valor-ayuda]').textContent = AYUDA[p.tipo] || AYUDA.texto;
      const control = document.getElementById('valor');
      control.inputMode = p.tipo === 'entero' || p.tipo.startsWith('hora') ? 'numeric' : 'text';
      control.closest('.campo').toggleAttribute('data-requerido', !p.tipo.endsWith('_opcional'));
      $('[data-editor-inhabil]').hidden = true;
      $('[data-editor-cupo]').hidden = true;
      $('[data-editor]').hidden = false;
      $('[data-editor]').scrollIntoView({ block: 'start' });
      $('#t-parametro').setAttribute('tabindex', '-1');
      $('#t-parametro').focus();
    }
    const cierra = () => { $('[data-editor]').hidden = true; if (origen) origen.focus(); };
    $('[data-temas]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-cambiar]');
      if (b && porClave[b.dataset.cambiar]) abre(porClave[b.dataset.cambiar], b);
    });
    $('[data-cancelar]').addEventListener('click', cierra);
    FormKit.iniciar(form, {
      enviar(payload) {
        const d = payload.datos;
        const p = actual;
        const valor = String(d.valor || '').trim();
        const porQue = APD.puedeCambiar(p, perfil);
        if (porQue) return falla('valor', porQue);
        if (valor === p.valor) return falla('valor', 'Es el mismo valor que ya tiene: escriba el nuevo.');
        const problema = APD.problemaDeValor(datos, p, valor);
        if (problema) return falla('valor', problema);
        return guardaYComprueba({ tipo: 'parametro', clave: p.clave, valor, motivo: String(d.motivo || '').trim(), fundamento: String(d.fundamento || '').trim() },
          (x) => APD.parametroTexto(x, p.clave) === valor, `el cambio de «${p.nombre}»`).then(() => ({ clave: p.clave }));
      },
      alFallar(e) { APD.muestraRechazo(e, form); },
      // Estándar 1.8.0 (B5-05): alEnviar recibe un objeto; un texto llegaría como {}
      alEnviar(r) { location.href = `configuracion.html?${perfil !== 'administracion' ? `perfil=${perfil}&` : ''}hecho=parametro&clave=${encodeURIComponent(r.clave)}`; }
    });

    /* Cambiar los cupos de un curso (administración) */
    if (!admin) return;
    const formCupo = $('#form-cupo-curso');
    let cursoActual = null;
    let origenCupo = null;
    $('[data-cursos]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-cambiar-cupo]');
      const c = b && cursos.find((x) => idCurso(x) === b.dataset.cambiarCupo);
      if (!c) return;
      cursoActual = c; origenCupo = b;
      ponValor('curso', idCurso(c)); ponValor('cupo_minimo', String(c.cupo_minimo)); ponValor('cupo_maximo', String(c.cupo_maximo));
      ponValor('motivo_cupo', ''); ponValor('fundamento_cupo', '');
      $('[data-cupo-titulo]').textContent = `Cambiar los cupos de ${APD.cursoLargo(c.tipo_acreditacion, c.modalidad)}`;
      $('[data-cupo-bajada]').textContent = `Ahora: de ${c.cupo_minimo} a ${c.cupo_maximo} personas. Aplica a los grupos que se creen desde que lo guarde; los ya creados conservan su cupo.`;
      $('[data-editor]').hidden = true;
      $('[data-editor-inhabil]').hidden = true;
      $('[data-editor-cupo]').hidden = false;
      $('[data-editor-cupo]').scrollIntoView({ block: 'start' });
      $('#t-cupo-curso').setAttribute('tabindex', '-1');
      $('#t-cupo-curso').focus();
    });
    $('[data-cancelar-cupo]').addEventListener('click', () => { $('[data-editor-cupo]').hidden = true; if (origenCupo) origenCupo.focus(); });
    FormKit.iniciar(formCupo, {
      enviar(payload) {
        const d = payload.datos;
        const c = cursoActual;
        const entero = (v) => (/^\d{1,3}$/.test(String(v || '').trim()) ? Number(v) : NaN);
        const min = entero(d.cupo_minimo);
        const max = entero(d.cupo_maximo);
        if (!(min >= 1)) return falla('cupo_minimo', 'Escriba un número entero de 1 en adelante, sin puntos ni comas.');
        if (!(max >= 1)) return falla('cupo_maximo', 'Escriba un número entero, sin puntos ni comas.');
        if (max < min) return falla('cupo_maximo', `El máximo no puede ser menor que el mínimo (${min}).`);
        if (min === c.cupo_minimo && max === c.cupo_maximo) return falla('cupo_maximo', 'Son los mismos cupos que ya tiene: escriba los nuevos.');
        return guardaYComprueba({ tipo: 'curso_cupo', tipo_acreditacion: c.tipo_acreditacion, modalidad: c.modalidad, cupo_minimo: min, cupo_maximo: max,
          motivo: String(d.motivo_cupo || '').trim(), fundamento: String(d.fundamento_cupo || '').trim() },
          (x) => (x.curso || []).some((y) => y.tipo_acreditacion === c.tipo_acreditacion && y.modalidad === c.modalidad && y.cupo_minimo === min && y.cupo_maximo === max),
          `los cupos de ${APD.cursoLargo(c.tipo_acreditacion, c.modalidad)}`).then(() => ({ curso: idCurso(c) }));
      },
      alFallar(e) { APD.muestraRechazo(e, formCupo); },
      alEnviar(r) { location.href = `configuracion.html?hecho=cupo_curso&curso=${encodeURIComponent(r.curso)}`; }
    });

    /* Agregar, desactivar o volver a marcar un día inhábil (administración) */
    const formDia = $('#form-inhabil');
    let origenDia = null;
    $('[data-inhabil-agregar]').addEventListener('click', (e) => {
      origenDia = e.currentTarget;
      ['fecha', 'motivo_dia', 'fundamento_dia'].forEach((k) => ponValor(k, ''));
      $('[data-editor]').hidden = true;
      $('[data-editor-cupo]').hidden = true;
      $('[data-editor-inhabil]').hidden = false;
      $('[data-editor-inhabil]').scrollIntoView({ block: 'start' });
      $('#t-inhabil').setAttribute('tabindex', '-1');
      $('#t-inhabil').focus();
    });
    $('[data-cancelar-inhabil]').addEventListener('click', () => { $('[data-editor-inhabil]').hidden = true; if (origenDia) origenDia.focus(); });
    const vuelveDia = (que, fecha) => { location.href = `configuracion.html?hecho=${que}&fecha=${fecha}`; };
    $('[data-inhabiles]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-dia]');
      if (!b) return;
      const fecha = b.dataset.dia;
      const activar = b.dataset.activo === 'no';
      const hacer = () => {
        const libera = APD.ocupa(b);
        guardaYComprueba({ tipo: 'dia_inhabil', fecha, activo: activar, motivo: '' },
          (x) => (x.dia_inhabil || []).some((y) => String(y.fecha).slice(0, 10) === fecha && (y.activo !== false) === activar), `el cambio del ${fechaCorta(fecha)}`)
          .then(() => vuelveDia(activar ? 'inhabil' : 'desactivado', fecha), (err) => {
            libera();
            APD.pintaAviso($('[data-aviso-configuracion]'), 'error', 'No se guardó', err.message || APD.textoNoGuardo(`el cambio del ${fechaCorta(fecha)}`, 'usted'), true);
          });
      };
      if (activar) { hacer(); return; }
      // Desactivar devuelve el día a los plazos: se confirma (módulo modal del estándar)
      FormKit.confirma(b, {
        titulo: `¿El ${fechaCorta(fecha)} vuelve a ser hábil?`,
        consecuencias: ['Cuenta otra vez en los plazos en días hábiles y se pueden dar citas y cursos ese día.', 'Queda en la lista como desactivado: puede volver a marcarlo como inhábil.'],
        si: 'Sí, vuelve a ser hábil'
      }).then((si) => { if (si) hacer(); });
    });
    FormKit.iniciar(formDia, {
      enviar(payload) {
        const d = payload.datos;
        const iso = (window.FORMKIT_VALIDACIONES && FORMKIT_VALIDACIONES.isoDeDma(d.fecha)) || '';
        if (!iso) return falla('fecha', 'Escriba la fecha como dd/mm/aaaa.');
        const dia = new Date(`${iso}T12:00:00Z`).getUTCDay();
        if (dia === 0 || dia === 6) return falla('fecha', 'Sábado y domingo ya son inhábiles: elija un día de lunes a viernes.');
        const ya = (datos.dia_inhabil || []).find((x) => String(x.fecha).slice(0, 10) === iso);
        if (ya && ya.activo !== false) return falla('fecha', 'Ese día ya es inhábil.');
        return guardaYComprueba({ tipo: 'dia_inhabil', fecha: iso, activo: true, motivo: String(d.motivo_dia || '').trim(), fundamento: String(d.fundamento_dia || '').trim() },
          (x) => (x.dia_inhabil || []).some((y) => String(y.fecha).slice(0, 10) === iso && y.activo !== false), `el día ${fechaCorta(iso)}`).then(() => ({ iso }));
      },
      alFallar(e) { APD.muestraRechazo(e, formDia); },
      alEnviar(r) { vuelveDia('inhabil', r.iso); }
    });
  }).catch(() => {
    $('[data-cuenta]').textContent = 'No se pudo cargar la configuración. Intente de nuevo más tarde.';
  });
}());
