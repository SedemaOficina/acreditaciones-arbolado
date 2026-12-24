/* grupo.js · Un grupo (personal, etapa 2; maqueta aprobada y decisiones del 2026-10-17). ?folio=APD-G-…
   Rediseño del 22/12/2026 (Liber): en qué va (cinco pasos), «Lo que sigue» con una sola acción o quién la hace
   (APD_PERSONAL.siguePara, lo mismo que dice el tablero) y, debajo, sus otras acciones, datos y personas.
     · por confirmar: quien arma los grupos completa personas, cambia la semana, da de baja o cancela; la persona instructora
       la asigna y el grupo lo confirma el área de Instructores y Capacitación (ajustes del equipo del 25/10/2026; la hora de
       entrada es la del curso y no se elige: decisión de Liber del 24/10/2026);
     · confirmado: recibe personas hasta el día anterior; si una baja lo deja sin el mínimo, regresa a por confirmar, con su
       fecha. Empieza solo el primer día (P124, 22/12/2026);
     · en curso: asistencia y, el último día, el examen; se cierra solo cuando todas las personas tienen resultado;
     · cerrado o cancelado: sólo consulta.
   Dar de baja y cancelar piden motivo; las personas regresan a la espera con su antigüedad. La base vuelve a aplicar
   todo (apd.grupo_cambio, apd.inscripcion_alta, apd.inscripcion_cambio); en la prueba, app/archivos-prueba.js. */
(function () {
  'use strict';
  const { el, estado, fechaCorta, fechaLarga } = APD;
  const P = APD_PERSONAL;
  const $ = (s, r) => (r || document).querySelector(s);
  const plural = APD.plural;
  /* Todas las personas instructoras de la lista, para volver a armarla en cada pintado: sólo se muestran las libres esas
     fechas y la asignada ahora (revelado progresivo, 11/12/2026: antes las ocupadas se veían deshabilitadas) */
  const instructoresTodos = [...document.querySelectorAll('#instructor option')].filter((o) => o.value).map((o) => o.value);
  const params = new URLSearchParams(location.search);
  // El perfil de la prueba (?perfil=): el de quien arma los grupos o el del área de Instructores y Capacitación (25/10/2026)
  const perfil = P.perfilDePrueba();
  const quien = P.quienEs(perfil);
  // «a, b y c»
  const y = (l) => (l.length < 2 ? l[0] || '' : `${l.slice(0, -1).join(', ')} y ${l[l.length - 1]}`);
  // «Inscrita»: el curso está en marcha, no terminado (auditoría 2026-10-18, D6)
  const ESTADO_SOLICITUD = { inscrita: ['Inscrita', 'marcha'], aprobada: ['Aprobada', 'ok'], acreditada: ['Acreditada', 'ok'], no_acreditada: ['No acreditada', 'error'], sin_derecho_examen: ['Sin derecho a examen', 'error'] };

  /* El correo que sale con lo que se acaba de hacer (Liber, 14/12/2026; app/correos.js): G1 al confirmar el grupo (a cada
     persona) o al agregar personas a un grupo confirmado (a las que entraron); G2 al cambiar la hora del examen (a cada
     persona), al cancelar el grupo (a las que salieron) o a la persona que salió. */
  function correoDelGrupo(hecho, datos, g) {
    const lugar = $('[data-hecho]');
    const ins = datos.inscripcion.filter((i) => i.grupo_id === g.id);
    const personaDe = (i) => { const s = datos.solicitud.find((x) => x.id === i.solicitud_id); return s && APD_CORREO.de(datos.solicitante.find((p) => p.id === s.solicitante_id)); };
    const activas = ins.filter((i) => i.activa).map(personaDe).filter(Boolean);
    const c = APD.cursoDelGrupo(datos, g) || {};
    const ultimo = APD.ultimoDia(datos, g);
    const hora = (datos.parametro.find((x) => x.clave === 'curso_hora_entrada') || {}).valor;
    const fechas = g.fecha_inicio ? `del ${APD.fechaLarga(g.fecha_inicio)} al ${APD.fechaLarga(ultimo)}` : '';
    const examen = [APD.lugarExamen(datos), APD.horaExamen(datos, g) && `a las ${APD.horaExamen(datos, g)}`].filter(Boolean).join(', ');
    const curso = `${APD.TIPOS[g.tipo_acreditacion]} · ${APD.MODALIDADES[g.modalidad].toLowerCase()}`;
    const G1 = (a) => APD_CORREO.muestra(lugar, { clave: 'G1', para: 'personal', a, asunto: `Tu grupo del curso: ${fechas}`,
      lineas: [`Curso de ${curso}. Grupo ${g.folio}.`,
        APD_CORREO.vinetas([`Fechas: ${fechas}${hora ? `; hora de entrada, ${APD.hhmm(hora)}` : ''}.`, `Lugar del curso: ${APD.lugarCurso(datos)}.`, `Examen: el último día; ${examen}.`,
          c.dias_minimos_asistencia ? `Asistencia mínima para presentar el examen: ${APD.plural(c.dias_minimos_asistencia, 'día', 'días')}.` : '']),
        'El material de estudio está en «Mis trámites».'] });
    if (hecho === 'confirmado') return G1(activas);
    // Las que entraron al grupo confirmado: las últimas n inscripciones activas
    const porFecha = (k) => (a, b) => String(a[k] || '').localeCompare(String(b[k] || ''));
    if (hecho === 'agregadas' && g.estado === 'confirmado') return G1(ins.filter((i) => i.activa).sort(porFecha('inscrita_en')).slice(-(Number(params.get('n')) || 0)).map(personaDe).filter(Boolean));
    const G2 = (a, asunto, lineas) => APD_CORREO.muestra(lugar, { clave: 'G2', para: 'personal', a, asunto, lineas: [`Curso de ${curso}. Grupo ${g.folio}.`, ...lineas] });
    if (hecho === 'hora_examen') return G2(activas, 'Cambió la hora de tu examen', [`Tu examen será ${examen}.`]);
    const fuera = ins.filter((i) => !i.activa).sort(porFecha('baja_en'));
    if (hecho === 'cancelado') return G2(fuera.filter((i) => String(i.motivo_baja || '').startsWith('Grupo cancelado')).map(personaDe).filter(Boolean), 'Se canceló tu grupo del curso', ['La Secretaría canceló tu grupo.', 'Vuelves a la espera de grupo y conservas tu lugar por antigüedad. Te avisamos cuando tengas grupo nuevo.']);
    if (['baja', 'baja_integracion'].includes(hecho)) return G2(fuera.slice(-1).map(personaDe).filter(Boolean), 'Saliste de tu grupo del curso', ['La Secretaría te dio de baja de tu grupo.', `Vuelves a la espera de grupo y conservas tu lugar por antigüedad.${['en_curso', 'concluido'].includes(g.estado) ? ' Tomarás el curso completo con tu grupo nuevo.' : ''} Te avisamos cuando lo tengas.`]);
    return null;
  }

  /* Aviso de lo que se acaba de hacer (llega en la dirección desde la espera o tras guardar aquí) */
  function avisoHecho(datos, g0) {
    const hecho = params.get('hecho');
    const n = Number(params.get('n')) || 0;
    const no = (params.get('no') || '').split(',').length;
    const noEntraron = no === 1 ? '1 de las que eligió no entró: ya tenía grupo o el grupo se llenó.' : `${no} de las que eligió no entraron: ya tenían grupo o el grupo se llenó.`;
    // [tono, título, texto]: aviso con título e icono (propuesta «Avisos y confirmaciones», 2026-10-17)
    const textos = {
      creado: [params.get('no') ? 'pend' : 'ok', `Grupo armado con ${plural(n, 'persona', 'personas')}`, params.get('no') ? noEntraron : ''],
      semana: ['ok', 'Semana guardada', ''],
      // Las que de verdad entraron; las que no, aparte (auditoría «intentar romperlo», F3 M1)
      agregadas: [params.get('no') ? 'pend' : 'ok', `${n === 1 ? 'Se agregó 1 persona' : `Se agregaron ${n} personas`} al grupo`,
        params.get('no') ? noEntraron : ''],
      confirmado: ['ok', 'Grupo confirmado', 'Cada persona ya ve en «Mis trámites» las fechas, la hora de entrada y dónde presentarse.'],
      // La persona instructora (ajustes del equipo, 25/10/2026): la asigna o la cambia el área de Instructores y Capacitación
      instructor: ['ok', 'Persona instructora asignada', 'El grupo sigue por confirmar hasta que tenga lo que le falta; la persona instructora ve el grupo en sus próximos.'],
      instructor_cambiado: ['ok', 'Persona instructora cambiada', 'El cambio queda en la bitácora. La persona instructora nueva ve el grupo en «Mis grupos».'],
      baja: ['ok', 'La persona salió del grupo', 'Regresó a la espera con su antigüedad.'],
      baja_integracion: ['pend', 'El grupo dejó de estar confirmado', 'La persona salió y el grupo quedó por debajo del mínimo. Conserva su semana y su persona instructora.'],
      cancelado: ['info', 'Grupo cancelado', 'Las personas regresaron a la espera con su antigüedad.'],
      // Ajustes de un caso (configuración, bloque 4)
      cupo: ['ok', 'Cupo del grupo ajustado', 'El cambio queda en la bitácora con su motivo. El curso y los demás grupos no cambian.'],
      hora_examen: ['ok', 'Hora del examen cambiada', 'El cambio queda en la bitácora con su motivo. Cada persona del grupo ve la hora en «Mis trámites».']
    };
    if (!textos[hecho]) return;
    const [tono, titulo, texto] = textos[hecho];
    APD.pintaAviso($('[data-hecho]'), tono, titulo, texto, true);
    correoDelGrupo(hecho, datos, g0);
    // Que recargar la página no repita el aviso
    params.delete('hecho'); params.delete('n'); params.delete('no');
    history.replaceState(null, '', `${location.pathname}?${params.toString()}`);
  }
  /* «Personas del grupo» y «Asistencia por día» como pestañas del módulo pestanas del estándar (acomodo de escritorio,
     25/10/2026), sólo si la página se abre en computadora (1024 px o más) y el grupo tiene asistencia (en curso o concluido).
     Son dos vistas de las mismas personas (decisión de Liber del 18/10/2026): cada tabla conserva sus columnas, su leyenda y su
     forma; la pestaña dice su título y el título de cada tabla sigue para el lector de pantalla, para navegar por encabezados.
     Las mismas pestañas de computadora del inicio del personal y de «Grupos» (app/escritorio.js, .pestanas-escritorio y
     .titulo-de-pestana): si la ventana se angosta, se vuelven las dos secciones de siempre, una debajo de otra. Se arman antes
     de FormKit.iniciar, que inicia el módulo. En teléfono y tableta, una debajo de otra, como antes. */
  function armaPestanas() {
    const tituloP = $('#t-personas');
    const tablaP = $('[data-tabla][data-clave="persona"]');
    const bloque = $('[data-concentrado-bloque]');
    const tituloA = $('#t-concentrado');
    const panelP = el('div', { class: 'pestanas-panel', id: 'pp-personas' });
    const panelA = el('div', { class: 'pestanas-panel', id: 'pp-asistencia' });
    const pestanas = el('div', { class: 'pestanas pestanas-escritorio pestanas-ficha', 'data-pestanas': '' }, [
      el('div', { class: 'pestanas-lista', role: 'tablist', 'aria-label': 'Personas y asistencia del grupo' }, [
        el('button', { type: 'button', class: 'pestana', role: 'tab', id: 'pt-personas', 'aria-controls': 'pp-personas', 'aria-selected': 'true', texto: tituloP.textContent }),
        el('button', { type: 'button', class: 'pestana', role: 'tab', id: 'pt-asistencia', 'aria-controls': 'pp-asistencia', 'aria-selected': 'false', tabindex: '-1', texto: tituloA.textContent })
      ]), panelP, panelA]);
    tituloP.before(pestanas);
    panelP.append(tituloP, tablaP);
    panelA.append(bloque);
    for (const t of [tituloP, tituloA]) t.classList.add('titulo-de-pestana');
    APD_ESCRITORIO.pestanas(pestanas);
  }
  const vuelve = (folio, hecho) => { location.href = `${P.fichaGrupo(folio, perfil)}&hecho=${hecho}`; };
  /* Un cambio que la base no aplicó (bloque 2): el aviso del formulario lo dice, con el enlace para ver el grupo como está */
  const noSeHizo = (titulo, motivo) => APD.rechazo(titulo, `${motivo.charAt(0).toLocaleUpperCase('es-MX')}${motivo.slice(1)}. Lo que escribió sigue aquí.`,
    { href: location.pathname.split('/').pop() + location.search, texto: 'Ver el grupo como está ahora' }, 'conflicto');

  APD.cargar().then((datos) => {
    // Una sola entrada «Grupos» para todos los perfiles (decisión de Liber del 16/12/2026): todos regresan a grupos.html con
    // su perfil (antes Capacitación y el directivo regresaban a capacitacion.html, «Grupos por confirmar»)
    // Un grupo concluido o cancelado vive en «Grupos terminados»: el menú y el regreso llevan ahí (Liber, 22/12/2026)
    const g0 = datos.grupo.find((g) => g.folio === params.get('folio'));
    const terminado = Boolean(g0) && ['concluido', 'cancelado'].includes(g0.estado);
    // La persona instructora llega desde «Mis grupos» y ahí regresa; sólo abre los suyos (E1-01; Liber, 22/12/2026)
    const instructor = perfil === 'instructor';
    P.pintaSesion($('[data-sesion-personal]'), instructor ? 'mis-grupos' : terminado ? 'terminados' : 'grupos', perfil);
    // ¿Asigna la persona instructora y confirma grupos? (capacitación y administración, parámetro perfiles_asignan_instructor)
    const asigna = P.asignaInstructor(datos, perfil);
    $('.btn-atras').href = instructor ? 'mis-grupos.html' : P.conPerfil(terminado ? 'grupos-terminados.html' : 'grupos.html', perfil);
    if (instructor || terminado) $('.btn-atras').lastChild.textContent = instructor ? 'Mis grupos' : 'Grupos terminados';
    // El directivo consulta los grupos sin cambiarlos (respuesta de Liber del 26/10/2026)
    const soloLectura = P.gruposSoloLectura(datos, perfil);
    const ajeno = Boolean(g0) && instructor && g0.instructor !== P.INSTRUCTORA.usuario;
    if (!g0 || ajeno) {
      $('[data-bajada]').textContent = ajeno ? 'Este grupo lo da otra persona. Vuelva a «Mis grupos».' : `No se encontró el grupo. Vuelva a «${instructor ? 'Mis grupos' : 'Grupos'}».`;
      // Sin grupo no van «Personas del grupo» ni la tabla vacía (coherencia de contexto, 13/12/2026)
      $('[data-cuerpo]').hidden = true;
      return;
    }
    avisoHecho(datos, g0);
    const x = P.grupo(datos, g0);
    const { g, c } = x;
    const deAhora = (d) => d.grupo.find((y) => y.id === g.id);
    const hoy = APD.hoy(datos);
    const abierto = ['en_integracion', 'confirmado'].includes(g.estado);
    const antesDeIniciar = g.estado === 'en_integracion' || (g.estado === 'confirmado' && hoy < g.fecha_inicio);
    // Nombre calculado y, debajo, el folio en chico (propuesta D, 2026-10-18): el folio no cambia
    document.title = `${x.calculado} · ${g.folio} · Personal · Acreditaciones de arbolado urbano`;
    $('#t-grupo').replaceChildren(APD.grupoTitulo(g, datos));
    $('[data-bajada]').replaceChildren(APD.lineaDatos([x.nombre, g.integracion === 'especifico' ? `grupo de ${x.integracion.replace('De una organización · ', '')}` : 'grupo combinado', ...(g.estado === 'cancelado' ? [`creado el ${fechaCorta(g.creado_en)}`] : [])]));
    $('[data-situacion]').replaceChildren(estado(x.situacion.texto, x.situacion.tono));

    /* En qué va: cinco pasos (el cancelado no los lleva: su situación ya lo dice). Cada uno dice quién lo hace y qué pasa en
       él (Liber, 22/12/2026) */
    const enPaso = { en_integracion: 1, confirmado: 2, en_curso: 3, concluido: 5 }[g.estado];
    const cierre = (v) => (v ? fechaCorta(v) : '');
    const pasos = [['Armado', cierre(g.creado_en), 'Atención de trámites elige semana y personas.'],
      ['Por confirmar', enPaso === 1 && x.ultimo ? `A más tardar el ${fechaCorta(P.limiteConfirmar(datos, g))}` : '', 'Capacitación asigna a la persona instructora y confirma.'],
      ['Confirmado', enPaso === 2 ? cierre(g.estado_desde) : '', 'Cada persona recibe por correo sus fechas y el lugar.'],
      ['En curso', g.fecha_inicio ? `${enPaso >= 3 ? 'Empezó' : 'Empieza'} el ${fechaCorta(g.fecha_inicio)}` : '', `${g.instructor ? P.nombreInstructor(g.instructor) : 'La persona instructora'} da el curso y aplica el examen.`],
      ['Concluido', enPaso === 5 ? cierre(g.estado_desde) : x.ultimo ? `Termina el ${fechaCorta(x.ultimo)}` : '', 'Se cierra solo cuando todas tienen su resultado.']];
    const recorrido = $('[data-recorrido-grupo]');
    recorrido.hidden = enPaso === undefined;
    if (enPaso !== undefined) recorrido.replaceChildren(...pasos.map(([t, d, que], i) => el('li', { 'data-estado': i < enPaso ? 'hecho' : i === enPaso ? 'actual' : 'falta', ...(i === enPaso ? { 'aria-current': 'step' } : {}) },
      [el('span', { class: 'gr-paso-nombre', texto: t }), el('span', { class: 'solo-lector', texto: i < enPaso ? ' (hecho) ' : i === enPaso ? ' (ahora) ' : ' (falta) ' }), el('span', { class: 'gr-paso-fecha', texto: d }), el('span', { class: 'gr-paso-que', texto: que })])));

    /* Cupo */
    if (g.estado !== 'cancelado') {
      const falta = g.cupo_minimo - x.n;
      $('[data-cupo]').hidden = false;
      // Hasta cuándo recibe y cuántos lugares quedan (auditoría de tareas, M10)
      const hasta = x.recibe && g.estado === 'confirmado' ? ` Recibe personas hasta el ${fechaCorta(APD.sumaDias(g.fecha_inicio, -1))}; ${x.lugar === 1 ? 'queda 1 lugar' : `quedan ${x.lugar} lugares`}.` : '';
      $('[data-cupo-texto]').textContent = `${x.n} de ${g.cupo_maximo} personas.${falta > 0 && abierto ? ` ${falta === 1 ? 'Falta 1' : `Faltan ${falta}`} para el mínimo de ${g.cupo_minimo}.` : ''}${hasta}`;
      $('[data-cupo-lleno]').style.width = `${Math.min(100, Math.round((x.n / g.cupo_maximo) * 100))}%`;
    }

    /* Datos del curso */
    // Las horas del curso (parámetros curso_hora_entrada y curso_hora_salida, P91): fijas, no se eligen (24/10/2026)
    // Se guarda en HH:MM («09:00»); se lee sin cero («9:00», decisión de Liber del 13/12/2026)
    const horaEntradaGuardada = String(APD.parametroTexto(datos, 'curso_hora_entrada') || '09:00').slice(0, 5);
    const horaEntrada = APD.hhmm(horaEntradaGuardada);
    const horaSalida = APD.hhmm(APD.parametroTexto(datos, 'curso_hora_salida') || '15:00');
    const hm = (t) => String(t).replace(/^0/, '');
    const pares = [];
    if (g.fecha_inicio) {
      // El último día es de examen o, en el curso de primera vez, de repaso de conocimientos y examen final; la salida es a
      // las 15:00 (sesión de trabajo del 23/10/2026, P91: parámetro curso_hora_salida)
      // La duración, de lunes a viernes (ajustes del equipo, 25/10/2026: duración y quinto día)
      pares.push(['Duración', x.c.dias_duracion > 1 ? `${x.c.dias_duracion} días, de lunes a viernes` : '1 día'],
        ['Primer día', fechaCorta(g.fecha_inicio)], [`Último día (${APD.diaFinal(x.c).toLowerCase()})`, fechaCorta(x.ultimo)],
        ['Hora de entrada', APD.hhmm(g.hora_entrada) || horaEntrada], ['Hora de salida', horaSalida],
        ['Persona instructora', g.instructor ? P.nombreInstructor(g.instructor) : 'Sin asignar'],
        ['Lugar del curso', APD.lugarCurso(datos)], ['Lugar del examen', [APD.lugarExamen(datos), APD.horaExamen(datos, g) && `a las ${hm(APD.horaExamen(datos, g))}${g.examen_hora ? ' (hora de este grupo)' : ''}`].filter(Boolean).join(', ')]);
    }
    if (g.estado === 'cancelado') pares.push(['Motivo de la cancelación', g.motivo_cancelacion || ''], ['Cancelado el', fechaCorta(g.estado_desde)]);
    $('[data-datos]').replaceChildren(pares.length ? APD.datosLista(pares) : '');

    /* Personas */
    const conSituacion = ['en_curso', 'concluido'].includes(g.estado);
    // Dar de baja, agregar personas, cambiar la semana y cancelar son de quien arma los grupos, no del área de Instructores
    // y Capacitación (ajustes del equipo, 25/10/2026)
    const armaGrupos = P.armaGrupos(datos, perfil);
    /* También con el curso en marcha, a quien no tiene examen ni resultado (repaso de la auditoría C8, 23/12/2026): la base ya
       lo admite (apd.inscripcion_cambio) y sin esto un grupo no se cierra cuando alguien deja el curso (P241) */
    const enMarcha = armaGrupos && !antesDeIniciar && ['confirmado', 'en_curso'].includes(g.estado);
    const saleDe = (i, s) => armaGrupos && (antesDeIniciar || (enMarcha && s.estado === 'inscrita' && !datos.examen.some((y) => y.inscripcion_id === i.id) && !P.sinDerechoPorFaltas(datos, x, i.id)));
    const puedeBaja = (antesDeIniciar && armaGrupos) || (enMarcha && x.inscritas.some((i) => saleDe(i, datos.solicitud.find((y) => y.id === i.solicitud_id) || {})));
    $('[data-encabezado]').replaceChildren(...['Persona', 'Folio de la solicitud', 'Adscripción', 'En el grupo desde', ...(conSituacion ? ['Situación'] : []), ...(puedeBaja ? ['Acción'] : [])]
      .map((t) => el('th', { scope: 'col' }, t === 'Acción' ? [el('span', { class: 'solo-lector', texto: t })] : [document.createTextNode(t)])));
    const persona = Object.fromEntries(datos.solicitante.map((p) => [p.id, p]));
    const sols = Object.fromEntries(datos.solicitud.map((s) => [s.id, s]));
    // Un grupo cancelado muestra a quienes estaban al cancelarse
    const lista = g.estado === 'cancelado'
      ? datos.inscripcion.filter((i) => i.grupo_id === g.id && String(i.motivo_baja || '').startsWith('Grupo cancelado'))
      : x.inscritas;
    let bajaDe = null;
    const filas = lista.map((i) => {
      const s = sols[i.solicitud_id] || {};
      const p = persona[s.solicitante_id] || {};
      const quien = APD.nombreCompleto(p);
      const celdas = [
        el('td', { texto: quien }),
        el('td', {}, [el('span', { class: 'mono', texto: s.folio || '' })]),
        el('td', { texto: P.organizacionDe(datos, s) }),
        el('td', { texto: fechaCorta(i.inscrita_en) })
      ];
      if (conSituacion) {
        // Mientras sigue «inscrita», quien ya pasó de las faltas permitidas se ve sin derecho, como en el concentrado
        // (auditoría 2026-10-20, C4-07)
        const e = s.estado === 'inscrita' && P.sinDerechoPorFaltas(datos, x, i.id) ? ESTADO_SOLICITUD.sin_derecho_examen
          : ESTADO_SOLICITUD[s.estado] || [APD.nombrePersonal(s.estado), (APD.ESTADOS[s.estado] || {}).tono || ''];
        celdas.push(el('td', {}, [estado(e[0], e[1])]));
      }
      if (puedeBaja && !saleDe(i, s)) celdas.push(el('td', {}));
      else if (puedeBaja) {
        const b = el('button', { type: 'button', class: 'btn-enlace sin-corte', 'aria-label': `Dar de baja a ${quien}`, texto: 'Dar de baja' });
        b.addEventListener('click', () => {
          bajaDe = { folio: s.folio, quien, boton: b };
          const queda = x.n - 1;
          $('[data-baja-titulo]').textContent = `¿Dar de baja a ${quien}?`;
          $('[data-baja-de]').replaceChildren(...(enMarcha ? ['Sale del curso y no presenta el examen; su asistencia queda registrada.', 'Regresa a la espera con su antigüedad y tomará el curso completo con otro grupo.']
            : ['Regresa a la espera con su antigüedad y deja de ver el grupo en «Mis trámites».']).concat(!enMarcha && g.estado === 'confirmado' && queda < g.cupo_minimo ? `El grupo queda con ${plural(queda, 'persona', 'personas')}, menos del mínimo de ${g.cupo_minimo}: deja de estar confirmado y conserva su fecha como propuesta.` : '')
            .filter(Boolean).map((t) => el('li', { texto: t })));
          FormKit.abreDialogo($('#dlg-baja'), { foco: '[name="motivo"]' });
        });
        celdas.push(el('td', {}, [b]));
      }
      return el('tr', { 'data-folio': s.folio }, celdas);
    });
    $('[data-filas]').replaceChildren(...filas);
    $('[data-tabla-vacia]').hidden = filas.length > 0;
    $('[data-leyenda]').textContent = g.estado === 'cancelado' ? `Personas que estaban en el grupo ${g.folio} al cancelarse` : `Personas inscritas en el grupo ${g.folio}`;
    $('[data-tabla]').dispatchEvent(new CustomEvent('formkit:tabla'));
    // Asistencia de conjunto: una columna por día, en curso o concluido (pedido de Liber 2026-10-18)
    $('[data-concentrado-bloque]').hidden = !conSituacion;
    if (conSituacion) P.pintaConcentrado($('[data-concentrado]'), datos, x);
    // Acomodo de escritorio (25/10/2026): en computadora, las dos vistas de las mismas personas como pestañas del estándar
    if (conSituacion && window.matchMedia('(min-width: 1024px)').matches) armaPestanas();
    $('[data-baja-ayuda]').hidden = !puedeBaja;
    if (enMarcha) $('[data-baja-ayuda]').textContent = 'Con el curso en marcha se da de baja a quien ya no va a seguir, mientras no tenga resultado. Regresa a la espera con su antigüedad.';

    /* Lo que sigue: una acción, o quién la hace. Lo que toca no se repite en las otras acciones. */
    const sigue = P.siguePara(datos, x);
    const enLista = (paso) => P.conPerfil(`grupos.html?grupo=${encodeURIComponent(g.folio)}&paso=${paso}`, perfil);
    const enlace = (href, texto, tono) => el('a', { class: `btn btn-${tono || 'secundario'}`, href, texto });
    // Un grupo de una organización sólo recibe a su gente: se cuenta sólo a ella (auditoría de tareas, M1)
    const propia = g.integracion === 'especifico';
    const org = propia ? x.integracion.replace('De una organización · ', '') : '';
    const espera = x.recibe && armaGrupos ? P.enEspera(datos, g.tipo_acreditacion, g.modalidad).filter((y) => !propia || y.s.organizacion_id === g.organizacion_id).length : 0;
    // La semana de un grupo por confirmar la cambia quien arma los grupos y, con motivo, Capacitación (decisión de Liber del
    // 22/12/2026): mover la fecha del examen es mover la semana, porque el examen es el último día del curso
    const mueveSemana = armaGrupos || (asigna && !soloLectura);
    const agregar = (tono) => enlace(enLista(3), propia ? `Agregar personas de ${org} (${espera} en espera)` : `Agregar personas (${espera} en espera)`, tono);
    const antesDel = (d) => `A más tardar el ${fechaLarga(d)}.`;
    const nombreInstr = g.instructor ? P.nombreInstructor(g.instructor) : 'la persona instructora';
    const dice = (titulo, detalle, accion) => {
      $('[data-confirmar]').hidden = false;
      $('[data-sigue]').textContent = titulo;
      $('[data-sigue-detalle]').hidden = !detalle;
      $('[data-sigue-detalle]').textContent = detalle || '';
      $('[data-sigue-accion]').hidden = !accion;
      $('[data-sigue-accion]').replaceChildren(...(accion ? [accion] : []));
    };
    if (sigue.clave === 'semana') {
      const porque = g.fecha_inicio ? `La semana del ${fechaLarga(g.fecha_inicio)} ya no se puede: ${sigue.razon.texto}.` : 'El grupo no tiene semana.';
      dice(sigue.texto, `${porque}${mueveSemana ? '' : ' La elige Atención de trámites.'}`, mueveSemana ? enlace(enLista(2), sigue.texto, 'primario') : null);
    } else if (sigue.clave === 'personas') {
      dice(sigue.faltan === 1 ? 'Falta 1 persona para poder confirmarlo' : `Faltan ${sigue.faltan} personas para poder confirmarlo`,
        [antesDel(sigue.limite), !armaGrupos ? 'Las agrega Atención de trámites.' : espera ? '' : propia ? `Nadie de ${org} espera grupo en este curso por ahora.` : 'Nadie espera grupo en este curso por ahora.'].filter(Boolean).join(' '),
        espera ? agregar('primario') : null);
    } else if (sigue.clave === 'confirmar') {
      dice(asigna ? sigue.texto : g.instructor ? 'Falta que Capacitación lo confirme' : 'Falta que Capacitación asigne a la persona instructora y lo confirme',
        `${antesDel(sigue.limite)}${asigna && x.ultimo ? ` El examen es el último día del curso, el ${fechaLarga(x.ultimo)}.` : ''}`);
      // En el mismo renglón: con un botón aparte, «Asignar y confirmar» quedaba fuera de la vista en 1366 × 768
      if (asigna && mueveSemana) $('[data-sigue-detalle]').append(' ', el('a', { class: 'btn-enlace', href: enLista(2), texto: 'Cambiar la semana' }));
    } else if (sigue.clave === 'espera_inicio') {
      dice(`El curso empieza solo el ${fechaLarga(g.fecha_inicio)}`, x.recibe ? `Recibe personas hasta el ${fechaLarga(APD.sumaDias(g.fecha_inicio, -1))}; ${x.lugar === 1 ? 'queda 1 lugar' : `quedan ${x.lugar} lugares`}.` : `El grupo está lleno: ${g.cupo_maximo} personas.`);
    } else if (sigue.clave === 'curso' || sigue.clave === 'resultados') {
      // La captura de la asistencia y el examen no son del directivo: el concentrado de asistencia ya está en la ficha
      const examenHoy = hoy === x.ultimo;
      const destino = soloLectura ? null : examenHoy ? enlace(`aplicar.html?folio=${encodeURIComponent(g.folio)}`, 'Aplicar el examen', 'primario') : enlace(`asistencia.html?folio=${encodeURIComponent(g.folio)}`, 'Ver la asistencia', 'primario');
      if (sigue.pendientes) dice(`Falta el resultado de ${plural(sigue.pendientes, 'persona', 'personas')}`, 'Cuando estén todos, el grupo se cierra solo.', destino);
      else dice(examenHoy ? 'Hoy es el examen' : `${nombreInstr.charAt(0).toLocaleUpperCase('es-MX')}${nombreInstr.slice(1)} pasa lista cada día`, '', destino);
    }

    /* Otras acciones: a la vista, junto a «Lo que sigue» (Liber, 22/12/2026) */
    const acciones = [];
    if (espera && sigue.clave !== 'personas') acciones.push(agregar());
    // La semana, en su pantalla corta de «Grupos»
    if (g.estado === 'en_integracion' && mueveSemana && sigue.clave !== 'semana' && !(sigue.clave === 'confirmar' && asigna)) acciones.push(enlace(enLista(2), 'Cambiar la semana'));
    if (g.estado === 'en_curso' && !soloLectura && hoy === x.ultimo) acciones.push(enlace(`asistencia.html?folio=${encodeURIComponent(g.folio)}`, 'Ver la asistencia'));
    // La lista de asistencia para imprimir y firmar (13/12/2026), con lo capturado hasta hoy; no es del directivo (sólo consulta)
    if (!soloLectura && g.fecha_inicio && ['confirmado', 'en_curso', 'concluido'].includes(g.estado)) {
      acciones.push(el('a', { class: 'btn btn-secundario', href: `documento.html?doc=asistencia&grupo=${encodeURIComponent(g.folio)}&perfil=${perfil}`, texto: 'Lista de asistencia para imprimir' }));
    }
    let cancelar = null;
    if (antesDeIniciar && armaGrupos) {
      cancelar = el('button', { type: 'button', class: 'btn btn-peligro-contorno', texto: 'Cancelar el grupo' });
      cancelar.addEventListener('click', () => {
        $('[data-cancelar-titulo]').textContent = `¿Cancelar el grupo ${g.folio} (${x.calculado})?`;
        $('[data-cancelar-de]').replaceChildren(...[x.n ? `${x.n === 1 ? 'La persona regresa' : `Las ${x.n} personas regresan`} a la espera, con su antigüedad.` : 'El grupo no tiene personas.',
          x.n && g.estado === 'confirmado' ? 'Dejan de ver fechas y sede en «Mis trámites».' : ''].filter(Boolean).map((t) => el('li', { texto: t })));
        FormKit.abreDialogo($('#dlg-cancelar'), { foco: '[name="motivo"]' });
      });
      acciones.push(cancelar);
    }
    /* Ajustes de un caso (configuración, bloque 4; decisión de Liber del 13/12/2026): el área de Instructores y
       Capacitación o la administración ajusta el cupo de este grupo (en integración, hasta cupo_ajuste_maximo sobre el del
       curso) o la hora de su examen (hasta concluir), siempre con motivo. Sólo se ofrece lo que la base acepta. */
    const cursoBase = APD.curso(datos, g.tipo_acreditacion, g.modalidad);
    const desdeCupo = Math.max(g.cupo_minimo, x.n);
    const hastaCupo = cursoBase ? Number(cursoBase.cupo_maximo) + Number(APD.parametro(datos, 'cupo_ajuste_maximo') || 0) : g.cupo_maximo;
    const ajustaCupo = asigna && !soloLectura && g.estado === 'en_integracion' && hastaCupo > desdeCupo;
    const ajustaHora = asigna && !soloLectura && !['concluido', 'cancelado'].includes(g.estado);
    let botonCupo = null;
    let botonHora = null;
    if (ajustaCupo) {
      botonCupo = el('button', { type: 'button', class: 'btn btn-secundario', texto: 'Ajustar el cupo' });
      botonCupo.addEventListener('click', () => FormKit.abreDialogo($('#dlg-cupo'), { foco: '[name="cupo_maximo"]' }));
      // Antes de «Cancelar el grupo»: lo que no se puede deshacer va al final
      acciones.splice(cancelar ? acciones.indexOf(cancelar) : acciones.length, 0, botonCupo);
    }
    if (ajustaHora) {
      botonHora = el('button', { type: 'button', class: 'btn btn-secundario', texto: 'Cambiar la hora del examen' });
      botonHora.addEventListener('click', () => FormKit.abreDialogo($('#dlg-hora-examen'), { foco: '[name="examen_hora"]' }));
      acciones.splice(cancelar ? acciones.indexOf(cancelar) : acciones.length, 0, botonHora);
    }
    acciones.forEach((a) => a.classList.add('btn-chico'));
    $('[data-acciones]').replaceChildren(...acciones);
    $('[data-acciones]').hidden = !acciones.length;

    /* Persona instructora y confirmación (ajustes del equipo, 25/10/2026). Las asigna, la cambia (también durante el curso,
       con constancia en la bitácora) y confirma el grupo el área de Instructores y Capacitación. Si toca confirmar, el
       formulario va en «Lo que sigue»; si no, plegado junto a los datos. Sólo se ofrecen las personas instructoras libres esas
       fechas (P.ocupado). La semana se cambia en su pantalla corta de «Grupos» («Cambiar la semana»). */
    const cambiable = ['confirmado', 'en_curso'].includes(g.estado);
    if (asigna && g.fecha_inicio && (g.estado === 'en_integracion' || cambiable)) {
      const form = $('#confirmar');
      const puedeConfirmar = sigue.clave === 'confirmar';
      if (!puedeConfirmar) {
        $('[data-instructor-aparte]').append(form);
        $('[data-instructor-titulo]').textContent = g.instructor ? 'Cambiar la persona instructora' : 'Asignar la persona instructora';
        $('[data-instructor-bloque]').hidden = false;
      }
      form.hidden = false;
      // Las fechas en que da el curso: todo el curso; en curso, de hoy al último día
      const desde = g.estado === 'en_curso' && hoy > g.fecha_inicio ? hoy : g.fecha_inicio;
      const sel = $('#instructor');
      let ocupadas = 0;
      const opciones = instructoresTodos.flatMap((v) => {
        const otros = P.ocupado(datos, v, desde, x.ultimo, g.id);
        if (otros.length && v !== g.instructor) { ocupadas += 1; return []; }
        // La asignada ahora también dice si tiene otro curso esas fechas (la semana pudo cambiar después de asignarla)
        return [el('option', { value: v, texto: `${P.nombreInstructor(v)}${v === g.instructor ? ' · la asignada ahora' : ''}${otros.length ? ' · tiene otro curso esas fechas' : v === g.instructor ? '' : ' · libre esas fechas'}` })];
      });
      sel.replaceChildren(el('option', { value: '', texto: 'Elija' }), ...opciones);
      $('[data-ayuda-instructor]').textContent = !opciones.length
        ? 'Ninguna persona instructora está libre esas fechas.'
        : `Sólo las libres esas fechas.${ocupadas ? ` ${ocupadas === 1 ? 'Otra tiene' : `Otras ${ocupadas} tienen`} otro curso.` : ''}`;
      sel.closest('.select').hidden = !opciones.length;
      if (g.instructor) sel.value = g.instructor;
      const principal = $('[data-asignar="principal"]');
      const solo = $('[data-asignar="solo"]');
      if (puedeConfirmar) {
        principal.textContent = g.instructor ? 'Confirmar el grupo' : 'Asignar y confirmar el grupo';
        solo.textContent = g.instructor ? 'Cambiar la persona instructora, sin confirmar' : 'Sólo asignar, sin confirmar';
        solo.hidden = false;
      } else {
        principal.textContent = g.instructor ? 'Cambiar la persona instructora' : 'Asignar la persona instructora';
        principal.className = 'btn btn-secundario';
      }
      let accion = 'principal';
      for (const b of [principal, solo]) b.addEventListener('click', () => { accion = b.dataset.asignar; }, true);
      FormKit.iniciar(form, {
        enviar(payload) {
          const instructor = payload.datos.instructor;
          const confirmar = puedeConfirmar && accion === 'principal';
          if (instructor === g.instructor && !confirmar) return Promise.reject({ errores: [{ campo: 'instructor', mensaje: 'Esa persona ya es la instructora del grupo: elija otra.' }] });
          // Como la API: con lo guardado de ahora (otra pestaña pudo cambiar el grupo) y comprobando después que quedó
          const eventos = [];
          if (instructor !== g.instructor) eventos.push({ tipo: 'instructor', grupo_id: g.id, instructor, perfil, por: quien.usuario });
          if (confirmar) eventos.push({ tipo: 'confirmar', grupo_id: g.id, fecha_inicio: g.fecha_inicio, hora_entrada: horaEntradaGuardada, instructor, perfil, por: quien.usuario });
          return P.guardaGrupoComprobado({
            antes: (d1) => {
              const g1 = deAhora(d1);
              if (!g1 || g1.estado !== g.estado) return g1 ? `el grupo ya está «${P.grupo(d1, g1).situacion.texto}»` : 'el grupo ya no existe';
              // Sólo una persona instructora libre esas fechas (también la que ya estaba, si su semana cambió)
              if (P.ocupado(d1, instructor, desde, x.ultimo, g.id).length) return `${P.nombreInstructor(instructor)} ya tiene otro curso esas fechas: elija a otra persona instructora`;
              return confirmar ? P.razonNoConfirma(d1, g1, g.fecha_inicio) : null;
            },
            eventos: () => eventos,
            comprueba: (d2) => {
              const g2 = deAhora(d2);
              if (!g2 || g2.instructor !== instructor) return 'la persona instructora no se guardó';
              return confirmar && g2.estado !== 'confirmado' ? P.razonNoConfirma(d2, g2, g.fecha_inicio) || 'la base no lo confirmó' : null;
            }
          }).then(() => ({ confirmar, cambio: Boolean(g.instructor) && instructor !== g.instructor }))
            .catch((e) => Promise.reject(e && e.motivo ? noSeHizo(confirmar ? 'No se confirmó el grupo' : 'No se guardó la persona instructora', e.motivo) : e));
        },
        alEnviar(r) { vuelve(g.folio, r.confirmar ? 'confirmado' : r.cambio ? 'instructor_cambiado' : 'instructor'); },
        alFallar(err) { if (APD.muestraRechazo(err, form)) return; const a = $('[data-estado-envio] .aviso-texto', form); if (err && err.mensaje && a) a.textContent = err.mensaje; }
      });
    }

    /* Dar de baja y cancelar: formularios del estándar en diálogos, con motivo */
    function dialogoConMotivo(id, alGuardar) {
      const form = $(`#${id}`);
      const dlg = $(`#dlg-${id}`);
      const inst = FormKit.iniciar(form, {
        enviar(payload) { return alGuardar(payload.datos.motivo); },
        alFallar(err) { if (APD.muestraRechazo(err, form)) return; const a = $('[data-estado-envio] .aviso-texto', form); if (err && err.mensaje && a) a.textContent = err.mensaje; }
      });
      dlg.addEventListener('close', () => { form.reset(); inst.ctx.limpia('motivo'); });
      return dlg;
    }
    // Lo mismo que confirmar: se comprueba después que la base lo aplicó (otra pestaña pudo haberla dado de baja o haber
    // cancelado el grupo); si no, se dice y no se anuncia un éxito
    const inscritaEn = (d, folio) => { const s = d.solicitud.find((y) => y.folio === folio); return Boolean(s) && d.inscripcion.some((i) => i.grupo_id === g.id && i.activa && i.solicitud_id === s.id); };
    dialogoConMotivo('baja', (motivo) => P.guardaGrupoComprobado({
      eventos: () => ({ tipo: 'baja', grupo_id: g.id, folio: bajaDe.folio, motivo, perfil, por: P.REVISORA.usuario }),
      antes: (d1) => (inscritaEn(d1, bajaDe.folio) ? null : `${bajaDe.quien} ya no está en el grupo`),
      comprueba: (d2) => (inscritaEn(d2, bajaDe.folio) ? `${bajaDe.quien} sigue en el grupo: ya presentó el examen o el grupo cambió` : null)
    }).then(({ datos: d2 }) => vuelve(g.folio, deAhora(d2).estado === 'en_integracion' && g.estado === 'confirmado' ? 'baja_integracion' : 'baja'),
      (e) => Promise.reject(e && e.motivo ? noSeHizo('No se dio de baja', e.motivo) : e)))
      .addEventListener('close', () => { if (bajaDe && bajaDe.boton.isConnected) bajaDe.boton.focus(); });
    dialogoConMotivo('cancelar', (motivo) => P.guardaGrupoComprobado({
      eventos: () => ({ tipo: 'cancelar', grupo_id: g.id, motivo, perfil, por: P.REVISORA.usuario }),
      antes: (d1) => (deAhora(d1) && ['en_integracion', 'confirmado'].includes(deAhora(d1).estado) ? null : `el grupo ya está «${deAhora(d1) ? P.grupo(d1, deAhora(d1)).situacion.texto : 'sin datos'}»`),
      comprueba: (d2) => (deAhora(d2) && deAhora(d2).estado === 'cancelado' ? null : 'el grupo no se canceló')
    }).then(() => vuelve(g.folio, 'cancelado'), (e) => Promise.reject(e && e.motivo ? noSeHizo('No se canceló el grupo', e.motivo) : e)))
      .addEventListener('close', () => { if (cancelar && cancelar.isConnected) cancelar.focus(); });

    /* Los dos ajustes, como formularios del estándar en diálogos: se comprueba después que la base los aplicó */
    function dialogoAjuste(id, boton, campo, opciones, actual, guarda) {
      const form = $(`#${id}`);
      const dlg = form.closest('dialog');
      const sel = $(`[name="${campo}"]`, form);
      sel.replaceChildren(el('option', { value: '', texto: 'Elija' }), ...opciones.map(([v, t]) => el('option', { value: v, texto: t })));
      sel.value = actual;
      const inst = FormKit.iniciar(form, {
        enviar(payload) {
          if (payload.datos[campo] === actual) return Promise.reject({ errores: [{ campo, mensaje: 'Es el valor que ya tiene el grupo: elija otro.' }] });
          return guarda(payload.datos[campo], payload.datos.motivo);
        },
        alFallar(err) { if (APD.muestraRechazo(err, form)) return; const a = $('[data-estado-envio] .aviso-texto', form); if (err && err.mensaje && a) a.textContent = err.mensaje; }
      });
      dlg.addEventListener('close', () => { form.reset(); sel.value = actual; inst.ctx.limpia('motivo'); if (boton && boton.isConnected) boton.focus(); });
    }
    if (ajustaCupo) {
      $('[data-cupo-bajada]').textContent = `Sólo para este grupo, mientras está en integración. El curso recibe hasta ${cursoBase.cupo_maximo} personas por grupo; este grupo puede ir de ${desdeCupo} a ${hastaCupo}.`;
      $('[data-ayuda-cupo]').textContent = `Ahora: ${g.cupo_maximo}. No baja del mínimo (${g.cupo_minimo}) ni de las personas que ya tiene (${x.n}).`;
      const opciones = [];
      for (let v = desdeCupo; v <= hastaCupo; v += 1) opciones.push([String(v), `${v} personas${v === g.cupo_maximo ? ' · el de ahora' : v === Number(cursoBase.cupo_maximo) ? ' · el del curso' : ''}`]);
      dialogoAjuste('ajuste-cupo', botonCupo, 'cupo_maximo', opciones, String(g.cupo_maximo), (v, motivo) => P.guardaGrupoComprobado({
        antes: (d1) => (deAhora(d1) && deAhora(d1).estado === 'en_integracion' ? null : 'el grupo ya no está en integración'),
        eventos: () => ({ tipo: 'cupo', grupo_id: g.id, cupo_maximo: Number(v), motivo, perfil, por: quien.usuario }),
        comprueba: (d2) => (deAhora(d2) && deAhora(d2).cupo_maximo === Number(v) ? null : 'el cupo no se guardó: el grupo cambió mientras tanto')
      }).then(() => vuelve(g.folio, 'cupo'), (e) => Promise.reject(e && e.motivo ? noSeHizo('No se ajustó el cupo', e.motivo) : e)));
    }
    if (ajustaHora) {
      const general = APD.horaExamen(datos);
      $('[data-hora-bajada]').textContent = `Sólo para este grupo${g.fecha_inicio ? `, el ${fechaCorta(x.ultimo)}` : ''}. La hora general la cambia la administración en «Configuración».`;
      $('[data-ayuda-hora]').textContent = `Entre las ${horaEntrada} y antes de las ${horaSalida}, en medias horas. Cada persona del grupo la ve en «Mis trámites».`;
      const opciones = [['general', general ? `La general (${general})` : 'La general (sin hora aparte)']];
      const [h0, m0] = horaEntradaGuardada.split(':').map(Number);
      const fin = String(APD.parametroTexto(datos, 'curso_hora_salida') || '15:00').slice(0, 5);
      for (let t = h0 * 60 + m0; ; t += 30) {
        const v = `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
        if (v >= fin) break;
        opciones.push([v, APD.hhmm(v)]);
      }
      const actual = g.examen_hora ? String(g.examen_hora).slice(0, 5) : 'general';
      if (!opciones.some(([v]) => v === actual)) opciones.push([actual, APD.hhmm(actual)]);
      dialogoAjuste('ajuste-hora-examen', botonHora, 'examen_hora', opciones.map(([v, t]) => [v, v === actual ? `${t} · la de ahora` : t]), actual, (v, motivo) => P.guardaGrupoComprobado({
        antes: (d1) => (deAhora(d1) && !['concluido', 'cancelado'].includes(deAhora(d1).estado) ? null : 'el grupo ya concluyó o se canceló'),
        eventos: () => ({ tipo: 'hora_examen', grupo_id: g.id, examen_hora: v === 'general' ? null : v, motivo, perfil, por: quien.usuario }),
        comprueba: (d2) => ((deAhora(d2) && (deAhora(d2).examen_hora || null) === (v === 'general' ? null : v)) ? null : 'la hora no se guardó: el grupo cambió mientras tanto')
      }).then(() => vuelve(g.folio, 'hora_examen'), (e) => Promise.reject(e && e.motivo ? noSeHizo('No se cambió la hora del examen', e.motivo) : e)));
    }
  }).catch(() => {
    $('[data-bajada]').textContent = 'No se pudo cargar el grupo. Intente de nuevo más tarde.';
  });
}());
