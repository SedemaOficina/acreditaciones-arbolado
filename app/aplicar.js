/* =========================================================
   aplicar.js · «Aplicación de examen» (personal, etapa 2): quien aplica el examen
   en el Vivero genera el código de cada persona, sigue
   su avance al momento, repone un código perdido y, si hace falta, suspende
   un examen con su motivo (decisiones 2026-10-17, P75 a P78).

   A las personas del personal se les habla de usted. Perfil simulado
   «instructor» (P27): en la etapa 3 lo da el acceso del SIA.

   Tres momentos, uno a la vez (decisión de Liber del 22/12/2026):
     lista       pasar lista, que es la asistencia del último día: «Presente» da el código; se puede deshacer mientras la
                 persona no empiece su examen
     examen      el avance de quienes están presentes; primero, quienes piden atención (sin conexión o sin empezar)
     resultados  las calificaciones y qué hacer con quienes aprobaron
   Sin folio, lleva a «Mis grupos», donde se elige el grupo.

   Lee los datos ficticios (APD.cargar) y los códigos del servidor simulado
   (APD_EXAMEN_API). El avance se actualiza solo: al cambiar lo guardado en
   otra pestaña (evento storage) y cada pocos segundos.
   ========================================================= */
(function () {
  'use strict';
  const { el, estado, plural } = APD;
  const API = APD_EXAMEN_API;
  const G = APD_EXAMEN_GRUPO;
  const COLA = APD_COLA;
  const $ = (s, c = document) => c.querySelector(s);

  /* Perfil ficticio de quien aplica el examen (no es una persona real): el mismo de «Asistencia» (app/personal.js) */
  const P = APD_PERSONAL;
  const perfil = P.perfilQueLleva(); // o la administración, que puede aplicar el de cualquier grupo (R32)
  const INSTRUCTOR = P.quienEs(perfil);
  const aGrupos = perfil === 'instructor' ? ['Ir a «Mis grupos»', 'mis-grupos.html'] : ['Ir a «Grupos»', P.enlaceDelPerfil('grupos.html', perfil)];

  /* Cabecera del perfil «instructor» (app/personal.js) */
  const pintaSesion = (contenedor) => P.pintaSesion(contenedor, perfil === 'instructor' ? 'mis-grupos' : 'grupos', perfil);
  const decimal = (n) => Number(n).toFixed(1);
  const minutos = (ms) => { const m = Math.ceil(ms / 60000); return m === 1 ? 'queda 1 minuto' : `quedan ${m} minutos`; };
  const veces = (n) => (n === 1 ? '1 vez' : `${n} veces`);
  /* Tiempo detenido por falta de conexión (decisión de Liber del 25/10/2026), en minutos */
  const lapso = (ms) => (ms < 60000 ? 'menos de 1 minuto' : Math.floor(ms / 60000) === 1 ? '1 minuto' : `${Math.floor(ms / 60000)} minutos`);
  const hora = APD.hora;
  /* Fechas (decisión 16 b, 20/10/2026): «Hoy, …» y el aviso del día del examen, con fecha larga; las listas, la ficha y la
     papeleta, dd/mm/aaaa */

  const pedido = new URLSearchParams(location.search).get('folio');
  if (!pedido) { location.replace(aGrupos[1]); return; }

  // Lo que haya quedado sin enviar por un corte se envía antes de leer los datos (P218)
  COLA.muestra($('[data-cola]'));
  APD.cargar().then(() => COLA.envia()).then(() => APD.cargar()).then((datos) => {
    pintaSesion($('[data-sesion-personal]'));
    if (perfil !== 'instructor') {
      // La administración llega desde la ficha del grupo y ahí regresa
      $('.btn-atras').href = P.fichaGrupo(pedido, perfil);
      $('.btn-atras').lastChild.textContent = 'Volver al grupo';
      $('[data-sin-grupo] a.btn').href = aGrupos[1];
      $('[data-sin-grupo] a.btn').textContent = aGrupos[0];
    }
    /* Un enlace a un grupo que no está en curso o no existe no abre otro: se dice (auditoría 2026-10-18, B4). El instructor
       sólo abre y opera sus propios grupos (decisión 12 de la auditoría del 2026-10-19, Liber; E1-01). En el SIA, la API lo
       compara con la sesión. */
    const hoy = APD.hoy(datos);
    const enCurso = G.grupos(datos).find((x) => x.folio === pedido) || null;
    const g = P.llevaElGrupo(enCurso, perfil, INSTRUCTOR.usuario) ? enCurso : null;
    if (!g) {
      // El que no existe y el de otra persona contestan lo mismo; uno suyo que no está en curso, por qué (27/12/2026)
      const suyo = datos.grupo.find((x) => x.folio === pedido && P.llevaElGrupo(x, perfil, INSTRUCTOR.usuario));
      if (!suyo) { APD_AVISOS.noEncontrado({ que: 'ese grupo', folio: pedido, hacer: [aGrupos] }); return; }
      $('[data-sin-grupo]').hidden = false;
      $('[data-sin-grupo-texto]').textContent = `El grupo ${pedido} no está en curso: el examen se aplica el último día de un curso en marcha.`;
      return;
    }
    $('[data-con-grupo]').hidden = false;
    const prueba = Boolean(datos.fecha_corte);
    // Los avisos del grupo van juntos: desde 1024 px, en una sola fila (app/apd.css)
    const avisosFila = [];
    // El examen es el último día del curso: otro día no se generan códigos (en la prueba se permite, para probar). Pasado ese
    // día, sólo queda marcar «No llegó» a quien faltó y consultar los resultados
    const fecha = G.fechaExamen(datos, g);
    const falta = fecha > hoy;
    const paso = fecha < hoy;
    if (falta || paso) {
      avisosFila.push(FormKit.aviso(el('div', { class: 'aviso' }), { tono: 'advertencia', titulo: `El examen de este grupo ${falta ? 'es' : 'fue'} el ${APD.fechaLarga(fecha)}, no hoy`,
        texto: prueba ? 'Versión de prueba: puede pasar lista para probar.' : falta ? 'Los códigos se generan el día del examen.' : 'Ya no se dan códigos. Marque «No llegó» a quien faltó.' }));
    }
    // Días del curso sin capturar: la base los cuenta como falta (auditoría de tareas, A1)
    const conHuecos = G.personas(datos, g).filter((f) => f.simulada).length;
    if (conHuecos) {
      avisosFila.push(FormKit.aviso(el('div', { class: 'aviso' }), { tono: 'bloqueo', titulo: 'Faltan días del curso por capturar en «Asistencia»',
        texto: el('p', {}, [document.createTextNode(prueba ? 'Versión de prueba: aquí se cuentan como asistidos. ' : 'Sin esos días, el sistema los cuenta como falta y nadie tendría derecho a examen. '),
          el('a', { href: P.enlaceDelPerfil(`asistencia.html?folio=${encodeURIComponent(g.folio)}`, perfil), texto: 'Capturar la asistencia' })]) }));
    }
    const c = G.curso(datos, g);
    // Preguntas y minutos de la configuración (bloque 5); en la prueba, no más que las del banco ficticio
    const ex = APD.examenDe(datos, g.tipo_acreditacion);
    // El grupo por su nombre calculado; el folio, que no cambia, junto en chico (propuesta D, 2026-10-18)
    $('[data-grupo]').replaceChildren(el('div', { class: 'examen-grupo-linea' }, [APD.grupoTitulo(g, datos), APD.lineaDatos([G.lugar(datos),
      `${ex.preguntas} preguntas${ex.configuradas > ex.preguntas ? ` (la configuración dice ${ex.configuradas}; el banco de prueba solo tiene ${ex.banco})` : ''}`,
      `${ex.minutos} minutos`, `calificación mínima ${decimal(c.calificacion_minima)}`])]),
    ...(avisosFila.length ? [el('div', { class: 'avisos-grupo' }, avisosFila)] : []));
    /* El pase de lista es la asistencia del último día (reporte de Liber del 24/10/2026): su título dice qué día del curso es
       y el texto, que esa lista es la asistencia de ese día; si hoy no hay que pasar lista, lo dice. */
    const ultimo = c.dias_duracion;
    const deUltimo = ultimo > 1 ? `del día ${ultimo}, «${APD.diaFinal(c)}», del ${APD.fechaLarga(fecha)}` : `del día del curso (curso y examen, ${APD.fechaLarga(fecha)})`;
    // Fuera del sistema de prueba no se pasa lista antes de su día ni con días sin capturar
    const sinLista = !prueba && (falta || conHuecos > 0);
    const TITULOS = { lista: `Día ${ultimo} de ${ultimo} · Pase de lista del examen`, examen: 'Examen: avance de cada persona', resultados: 'Resultados del examen' };
    const textoDe = {
      lista: () => (!prueba && falta ? `Hoy no hay que pasar lista: ${ultimo > 1 ? `el día ${ultimo} de este grupo, «${APD.diaFinal(c)}», es el` : 'el curso y examen de este grupo es el'} ${APD.fechaLarga(fecha)}. Ese día, esta lista es su asistencia.`
        : !prueba && conHuecos ? `Primero capture en «Asistencia» los días del curso que faltan; después pase lista aquí: esta lista es la asistencia ${deUltimo}.`
          : `Es la asistencia ${deUltimo}. Compare a cada persona con su fotografía y su identificación oficial.`),
      examen: () => 'La persona escribe su código en la computadora, en «Entra a tu examen». El avance se actualiza solo.',
      resultados: () => 'Cada persona ya vio su calificación. Quedaron registradas y no se modifican.'
    };
    const filas = G.personas(datos, g);
    // Códigos repuestos hace poco (inscripción → hora), para señalarlos en su fila
    const recientes = {};
    // Fotografías ampliadas (inscripción), para que sigan así al volver a pintar la lista (C1-02)
    const ampliadas = new Set();
    // Fotografías de la cuenta (las confirmadas en el cotejo), para pasar lista
    const fotos = {};
    Promise.all(filas.map((f) => G.fotoDe(f.persona.curp, APD.nombreCompleto(f.persona)).then((u) => { fotos[f.inscripcion.id] = u; })))
      .then(() => pinta(true));

    let firma = '';
    let codigos = [];
    let lista = {};
    let momento = null; // el que se ve; al abrir, el que toca según cómo va el grupo

    /* En qué va cada persona: registrada (ya tenía calificación), sin_derecho, por_lista, no_llego o la situación de su código
       (sin_empezar, contestando, terminado, suspendido). presente_sin_codigo: se marcó y el código no se pudo guardar */
    function situacionDe(f, r) {
      const l = lista[f.inscripcion.id];
      if (f.examen && !r) return 'registrada';
      if (!f.puede) return 'sin_derecho';
      if (!l) return 'por_lista';
      if (l.enEspera) return l.presente ? 'presente_sin_codigo' : 'no_llego';
      if (!l.presente) return 'no_llego';
      return r ? r.situacion : 'presente_sin_codigo';
    }
    const boton = (accion, x, texto, etiqueta, clase = 'btn-enlace') => el('button', { type: 'button', class: clase, 'data-accion': accion, 'data-ins': x.id, 'aria-label': etiqueta, texto });
    const nota = (texto, alerta) => el('span', { class: `examen-nota${alerta ? ' examen-nota-alerta' : ''}`, texto });
    const porEnviar = (x) => (lista[x.id] && lista[x.id].enEspera ? estado(lista[x.id].presente ? 'Por enviar: su código sale al volver la conexión' : 'Por enviar', 'pend') : null);
    const calificacion = (n) => el('span', { class: 'examen-nota-final', texto: decimal(n) });
    const aprueba = (n) => Number(n) >= Number(c.calificacion_minima);

    /* La fotografía, con que se confirma la identidad (DECISIONES, 17/10): miniatura que se amplía ahí mismo a unos 320 px con
       clic, toque, Intro o Espacio (decisión 14 a de Liber, C1-02; miniatura más chica desde el 22/12/2026, para que quepan
       más personas). Sigue ampliada al volver a pintar la lista. */
    function fotoDe({ id, nombre }) {
      const marco = el('span', { class: 'examen-foto-lista' }, [fotos[id] ? el('img', { class: 'perfil-imagen', src: fotos[id], alt: `Fotografía de ${nombre}` })
        : el('span', { class: 'perfil-iniciales', 'aria-hidden': 'true', texto: nombre.split(' ').slice(0, 2).map((x) => x[0]).join('') })]);
      if (!fotos[id]) return marco;
      const amplia = ampliadas.has(id);
      return el('button', { type: 'button', class: 'examen-foto-boton', 'data-ampliar': '', 'data-ins': id, 'data-ampliada': amplia ? '' : null,
        'aria-label': `${amplia ? 'Reducir' : 'Ampliar'} la fotografía de ${nombre}` }, [marco]);
    }

    /* Lo que dice cada renglón en cada momento: { medio, acciones, alerta, hecha } */
    const EN = {
      lista(x) {
        const { r, sit, nombre } = x;
        if (sit === 'registrada') return { medio: [estado(`${decimal(x.f.examen.calificacion)} · calificación registrada`, aprueba(x.f.examen.calificacion) ? 'ok' : 'error')], hecha: true };
        if (sit === 'sin_derecho') return { medio: [estado('Sin derecho a examen', 'error'), nota(`Necesita ${x.f.minimo} de ${x.f.dias} días`)], hecha: true };
        if (sit === 'por_lista') {
          // Las dos respuestas con el mismo peso (auditoría 2026-10-18, D29)
          return { acciones: [!prueba && paso ? null : boton('presente', x, 'Presente', `${nombre}: presente, generar su código`, 'btn btn-secundario btn-chico'),
            boton('ausente', x, 'No llegó', `${nombre}: no llegó`, 'btn btn-secundario btn-chico')] };
        }
        if (sit === 'no_llego') {
          return { medio: [estado('No llegó al examen', 'error'), porEnviar(x)], hecha: true, acciones: [!prueba && paso ? null : boton('presente', x, 'Llegó: marcar presente', `Llegó: marcar presente a ${nombre}`),
            boton('deshacer', x, 'Deshacer', `Deshacer «No llegó» de ${nombre}`)] };
        }
        // Un código recién repuesto se señala en su renglón durante un minuto, para que se vea el cambio (hallazgo P117)
        const repuesto = recientes[x.id] && Date.now() - recientes[x.id] < 60000;
        return { medio: [r && ['sin_empezar', 'contestando'].includes(sit) ? el('span', { class: `mono examen-codigo${repuesto ? ' recien-cambiado' : ''}`, texto: r.codigo }) : null, estado('Presente', 'ok'), porEnviar(x),
          repuesto ? estado('Código nuevo: el anterior ya no sirve', 'ok') : null, sit === 'contestando' ? nota('Ya empezó su examen') : sit === 'terminado' ? nota('Ya terminó su examen') : null],
        // Se deshace mientras no empiece; después, se suspende en «Examen»
        acciones: [['sin_empezar', 'presente_sin_codigo'].includes(sit) ? boton('deshacer', x, 'Deshacer', `Deshacer «Presente» de ${nombre}`) : null] };
      },
      examen(x) {
        const { r, sit, nombre } = x;
        if (sit === 'terminado') return { medio: [estado(`Terminó a las ${hora(r.terminado_en)}`, 'ok'), r.motivo_fin === 'tiempo' ? nota('Se acabó el tiempo') : null], acciones: [boton('resultado', x, 'Ver resultado', `Ver el resultado de ${nombre}`)], hecha: true };
        // Un examen suspendido puede seguir con otro código (docs/EXAMEN-SEB.md, 5; 23/12/2026)
        if (sit === 'suspendido') return { medio: [estado('Suspendido', 'error'), nota(r.suspendido.motivo)], acciones: [boton('reponer', x, 'Código nuevo', `Dar un código nuevo a ${nombre} para que siga su examen`)] };
        const medio = [];
        // Recién repuesto: su código, aquí mismo (como en «Pasar lista»)
        if (sit === 'contestando' && recientes[x.id] && Date.now() - recientes[x.id] < 60000) medio.push(el('span', { class: 'mono examen-codigo recien-cambiado', texto: r.codigo }), estado('Código nuevo: el anterior ya no sirve', 'ok'));
        const p = r.pausa || {};
        if (sit === 'sin_empezar') medio.push(el('span', { class: 'mono examen-codigo', texto: r.codigo }), estado('Sin empezar', x.atencion ? 'pend' : ''), x.atencion ? nota('Si ya no lo va a presentar, deshaga su «Presente».') : null);
        else {
          /* Sin conexión (decisión de Liber del 25/10/2026): desde la última señal de su pantalla, con el tiempo que lleva
             detenido; al pasar el tope de la pausa acumulada, el tiempo vuelve a correr y decide quien aplica (P214) */
          if (p.abierta) medio.push(estado(`Sin conexión desde las ${hora(p.abierta.desde)}`, 'error'));
          const barra = el('progress', { class: 'examen-progreso', 'aria-hidden': 'true' });
          barra.max = r.total; barra.value = r.contestadas;
          medio.push(el('span', { class: 'examen-avance-texto', texto: `${r.contestadas} de ${r.total} contestadas · ${minutos(r.restante_ms)}` }), barra);
          if (p.abierta) {
            medio.push(nota(p.tope ? `Pasó el tope de ${API.parametros().tope_pausa_min} minutos de tiempo detenido: su tiempo volvió a correr. Decida si espera o suspende el examen.`
              : `Su tiempo está detenido desde hace ${lapso(p.abierta.ms)}`, true));
          } else if (p.pausas) medio.push(nota(`Estuvo sin conexión ${veces(p.pausas)}; tiempo detenido: ${lapso(p.detenido_ms)}${p.tope ? ' (llegó al tope)' : ''}`));
        }
        if (r.salidas) medio.push(nota(`Salió de la ventana del examen ${veces(r.salidas)}`, true));
        // La computadora en que está abierto no puede leer en voz alta (ajustes del equipo, 25/10/2026: lectura en voz alta)
        if (r.voz === false) medio.push(nota('Esta computadora no puede leer en voz alta', true));
        if (r.otro_equipo) medio.push(nota(`Su código se intentó abrir en otra computadora ${veces(r.otro_equipo)}`, true));
        return { medio, alerta: x.atencion, acciones: [boton('reponer', x, 'Código nuevo', `Dar un código nuevo a ${nombre}`),
          sit === 'sin_empezar' ? boton('deshacer', x, 'Deshacer', `Deshacer «Presente» de ${nombre}`) : boton('suspender', x, 'Suspender', `Suspender el examen de ${nombre}`, 'btn-enlace examen-enlace-peligro')] };
      },
      resultados(x) {
        const { f, r, sit } = x;
        if (sit === 'registrada' || sit === 'terminado') {
          const n = r ? r.calificacion : f.examen.calificacion;
          return { medio: [calificacion(n), estado(aprueba(n) ? 'Aprobó' : 'No aprobó', aprueba(n) ? 'ok' : 'error'), r ? nota(`${r.motivo_fin === 'tiempo' ? 'Se acabó el tiempo' : 'Envió'} a las ${hora(r.terminado_en)}`) : null] };
        }
        if (sit === 'suspendido') return { medio: [estado('Suspendido', 'error'), nota(r.suspendido.motivo), nota('Sin calificación. Si va a seguir, dele un código nuevo en «Examen».')] };
        // P241: qué resultado le toca a quien cumple la asistencia y no llega lo decide la Dirección; aquí no se le asigna ninguno
        if (sit === 'no_llego') return { medio: [estado('No llegó', 'error'), el('span', { class: 'pendiente', texto: 'Pendiente: la Dirección define su resultado' })] };
        if (sit === 'sin_derecho') return { medio: [estado('Sin derecho a examen', 'error'), nota(`Asistió ${f.previos} de ${f.dias} días; necesitaba ${f.minimo}`)] };
        return { medio: [estado(sit === 'por_lista' ? 'Por pasar lista' : sit === 'contestando' ? 'Contestando' : 'Sin empezar', '')], hecha: true };
      }
    };

    function pinta(forzar) {
      codigos = API.delGrupo(g.id);
      // Lo marcado sin conexión cuenta en la lista desde ahora; su código sale al enviarse (P218)
      lista = Object.assign({}, API.lista());
      for (const i of COLA.mios('espera')) if (i.tipo === 'pase') lista[i.evento.inscripcion_id] = { presente: i.evento.presente, en: i.en, por: i.por, enEspera: true };
      const vigente = (f) => codigoDe(f.inscripcion.id);
      const nueva = JSON.stringify(filas.map((f) => { const r = vigente(f); const l = lista[f.inscripcion.id]; return [l ? l.presente : null, Boolean(l && l.enEspera), r ? [r.codigo, r.situacion, r.contestadas, Math.ceil(r.restante_ms / 60000), r.salidas, r.otro_equipo, r.calificacion, r.voz,
        r.pausa && r.pausa.abierta ? [r.pausa.abierta.desde, Math.floor(r.pausa.abierta.ms / 60000), r.pausa.tope] : null, r.pausa && r.pausa.pausas] : null]; }));
      if (nueva === firma && !forzar) return;
      firma = nueva;

      const todas = filas.map((f) => { const r = vigente(f) || null; return { f, r, id: f.inscripcion.id, nombre: APD.nombreCompleto(f.persona), sit: situacionDe(f, r) }; });
      const cuantas = (...sits) => todas.filter((x) => sits.includes(x.sit)).length;
      const n = { porLista: cuantas('por_lista'), noLlego: cuantas('no_llego'), sinEmpezar: cuantas('sin_empezar'), sinCodigo: cuantas('presente_sin_codigo'), contestando: cuantas('contestando'),
        terminaron: cuantas('terminado'), suspendidas: cuantas('suspendido'), registradas: cuantas('registrada') };
      n.presentes = n.sinCodigo + n.sinEmpezar + n.contestando + n.terminaron + n.suspendidas;
      n.sinConexion = todas.filter((x) => x.sit === 'contestando' && x.r.pausa && x.r.pausa.abierta).length;
      n.aprobadas = todas.filter((x) => x.sit === 'terminado' && x.r.aprobado).length;
      const conResultado = n.terminaron + n.suspendidas + n.registradas;
      const abiertos = n.sinCodigo + n.sinEmpezar + n.contestando;
      // Piden atención: sin conexión y, cuando otras personas ya empezaron, quienes no han empezado
      const empezaron = n.contestando + n.terminaron > 0;
      for (const x of todas) x.atencion = (x.sit === 'contestando' && Boolean(x.r.pausa && x.r.pausa.abierta)) || (x.sit === 'sin_empezar' && empezaron);

      /* Los momentos (revelado progresivo): «Examen» se abre con la primera persona presente; «Resultados», con el primero */
      const hay = { lista: true, examen: n.presentes > n.sinCodigo, resultados: conResultado > 0 || (!n.porLista && !abiertos) };
      const listaHecha = !n.porLista;
      const todoListo = listaHecha && !abiertos;
      if (!momento || !hay[momento]) momento = !listaHecha || sinLista ? 'lista' : abiertos ? 'examen' : 'resultados';
      pintaMomentos(n, hay, { listaHecha, todoListo, conResultado, abiertos });

      /* El orden: en la lista, alfabético; en el examen, primero quien pide atención y al final quien terminó; en los
         resultados, de la calificación más alta a la más baja */
      const nota10 = (x) => (x.r && x.sit === 'terminado' ? x.r.calificacion : x.sit === 'registrada' ? Number(x.f.examen.calificacion) : { suspendido: -1, no_llego: -2, sin_derecho: -3 }[x.sit] ?? -4);
      const turno = (x) => (x.atencion ? (x.sit === 'contestando' ? 0 : 1) : { contestando: 2, sin_empezar: 3, presente_sin_codigo: 3 }[x.sit] ?? 4);
      const visibles = momento === 'lista' ? todas
        : momento === 'examen' ? todas.filter((x) => x.r && ['sin_empezar', 'contestando', 'terminado', 'suspendido'].includes(x.sit)).sort((a, b) => turno(a) - turno(b))
          : todas.slice().sort((a, b) => nota10(b) - nota10(a));

      // Se conserva el foco en el botón de la misma persona al volver a pintar (la fotografía es un botón [data-ampliar]: C1-02)
      const activo = document.activeElement;
      const enfocado = activo && activo.closest('[data-filas]') ? [activo.hasAttribute('data-ampliar') ? null : activo.dataset.accion, activo.dataset.ins] : null;
      $('[data-filas]').hidden = sinLista && momento === 'lista';
      $('[data-filas]').replaceChildren(...visibles.map((x) => {
        const { medio = [], acciones = [], alerta, hecha } = EN[momento](x);
        const dias = x.f.anteriores ? `${x.f.previos} de ${x.f.anteriores} ${x.f.anteriores === 1 ? 'día' : 'días'}` : 'Curso de un día';
        return el('li', { 'data-ins': x.id, class: `persona-examen${alerta ? ' persona-examen-alerta' : ''}${hecha ? ' persona-examen-hecha' : ''}` }, [fotoDe(x),
          el('div', { class: 'examen-quien' }, [el('span', { class: 'examen-nombre', texto: x.nombre }), nota(momento === 'lista' ? `${dias} · ${x.f.solicitud.folio}`
            // Quien ya contesta puede necesitar su código otra vez (se cerró la ventana, se fue la luz)
            : momento === 'examen' && x.sit === 'contestando' ? `${x.f.solicitud.folio} · código ${x.r.codigo}` : x.f.solicitud.folio)]),
          el('div', { class: 'examen-medio' }, medio.filter(Boolean)), el('div', { class: 'examen-acciones' }, acciones.filter(Boolean))]);
      }));

      $('[data-titulo-momento]').textContent = TITULOS[momento];
      $('[data-momento-texto]').textContent = momento === 'resultados' && !conResultado ? 'Nadie presentó el examen.' : textoDe[momento]();
      if (momento === 'examen') {
        $('[data-momento-texto]').append(' ', el('a', { class: 'btn-enlace', href: 'examen.html', target: '_blank', rel: 'noopener' }, [document.createTextNode('Abrir la pantalla del examen'),
          el('span', { class: 'solo-lector', texto: ' (se abre en otra pestaña)' }), APD.icono('externo', 'icono icono-sm')]));
      }
      pintaCuentas(n, { todas, listaHecha, todoListo, abiertos, conResultado });

      if (enfocado) {
        const b = enfocado[0] === null ? $(`[data-filas] [data-ampliar][data-ins="${enfocado[1]}"]`)
          : $(`[data-filas] [data-accion="${enfocado[0]}"][data-ins="${enfocado[1]}"]`) || $(`[data-filas] li[data-ins="${enfocado[1]}"] [data-accion]`)
            // El renglón ya no tiene acciones: la siguiente persona por pasar lista o lo que sigue
            || $('[data-filas] [data-accion="presente"]') || $('[data-sigue-momento]:not([hidden])');
        if (b) b.focus();
      }
      pintaPapeletas(filas, vigente);
      pintaHojaResultados(todas.slice().sort((a, b) => nota10(b) - nota10(a)));
    }

    /* Los tres momentos: hecho, el que se ve y los demás; el que todavía no empieza es texto, no botón */
    function pintaMomentos(n, hay, { listaHecha, todoListo, conResultado, abiertos }) {
      const lineas = {
        lista: n.porLista ? `${n.porLista} por pasar lista` : n.presentes || n.noLlego ? [n.presentes ? plural(n.presentes, 'presente', 'presentes') : '', n.noLlego ? `${n.noLlego} no ${n.noLlego === 1 ? 'llegó' : 'llegaron'}` : ''].filter(Boolean).join(' · ') : 'Nadie por pasar lista',
        examen: !hay.examen ? (todoListo ? 'Nadie lo presentó aquí' : 'Empieza con el primer código') : abiertos && !n.contestando && !n.terminaron ? `${abiertos} por empezar` : abiertos ? `${n.terminaron} ${n.terminaron === 1 ? 'terminó' : 'terminaron'} · ${abiertos} en curso` : `${n.terminaron} ${n.terminaron === 1 ? 'terminó' : 'terminaron'}`,
        resultados: !hay.resultados ? 'Al terminar' : todoListo ? 'Completos' : `${conResultado} ${conResultado === 1 ? 'listo' : 'listos'}`
      };
      const hecho = { lista: listaHecha, examen: todoListo, resultados: false };
      const teniaFoco = document.activeElement && document.activeElement.closest('[data-momentos]') ? document.activeElement.dataset.ir : null;
      $('[data-momentos]').replaceChildren(...[['lista', '1. Pasar lista'], ['examen', '2. Examen'], ['resultados', '3. Resultados']].map(([clave, nombre]) => {
        const dentro = [el('span', { class: 'momento-nombre', texto: nombre }), hecho[clave] ? el('span', { class: 'solo-lector', texto: ', hecho' }) : null, el('span', { class: 'momento-detalle', texto: lineas[clave] })];
        const que = { class: 'momento', 'data-estado': clave === momento ? 'actual' : hecho[clave] ? 'hecho' : null };
        return el('li', {}, [hay[clave] && !sinLista ? el('button', { type: 'button', ...que, 'data-ir': clave, 'aria-current': clave === momento ? 'step' : null }, dentro) : el('span', que, dentro)]);
      }));
      if (teniaFoco) { const b = $(`[data-momentos] [data-ir="${teniaFoco}"]`); if (b) b.focus(); }
    }

    /* La cuenta (anunciada), las cifras, la barra de abajo y qué hacer con quienes aprobaron */
    function pintaCuentas(n, { todas, listaHecha, todoListo, abiertos, conResultado }) {
      const total = todas.length;
      const llego = (k) => `${k} no ${k === 1 ? 'llegó' : 'llegaron'}`;
      const partes = [];
      if (n.porLista) partes.push(`${n.porLista} por pasar lista`);
      if (n.noLlego) partes.push(llego(n.noLlego));
      if (n.terminaron) partes.push(`${n.terminaron} ${n.terminaron === 1 ? 'terminó' : 'terminaron'} (${n.aprobadas} ${n.aprobadas === 1 ? 'aprobada' : 'aprobadas'})`);
      if (n.contestando) partes.push(`${n.contestando} contestando${n.sinConexion ? ` (${n.sinConexion} sin conexión)` : ''}`);
      if (n.sinEmpezar) partes.push(`${n.sinEmpezar} con código sin empezar`);
      if (n.sinCodigo) partes.push(`${n.sinCodigo} ${n.sinCodigo === 1 ? 'presente' : 'presentes'} sin código todavía`);
      if (n.registradas) partes.push(`${n.registradas} ya ${n.registradas === 1 ? 'lo presentó' : 'lo presentaron'}, con la calificación registrada`);
      if (n.suspendidas) partes.push(`${n.suspendidas} ${n.suspendidas === 1 ? 'suspendida' : 'suspendidas'}`);
      // Quien ya presentó también tenía derecho: se cuenta ahí (auditoría «intentar romperlo», F3 B8)
      const conDerecho = todas.filter((x) => x.sit !== 'sin_derecho').length;
      const cuenta = n.registradas === total && total
        ? `${plural(total, 'persona inscrita', 'personas inscritas')}: ${total === 1 ? 'ya presentó' : `las ${total} ya presentaron`} el examen.`
        : `${plural(total, 'persona inscrita', 'personas inscritas')}, ${conDerecho} con derecho a examen${partes.length ? `: ${partes.slice(0, -1).join(', ')}${partes.length > 1 ? ' y ' : ''}${partes[partes.length - 1]}` : ''}.`;
      if ($('[data-cuenta]').textContent !== cuenta) $('[data-cuenta]').textContent = cuenta;

      const aprobaron = todas.filter((x) => (x.sit === 'terminado' && x.r.aprobado) || (x.sit === 'registrada' && aprueba(x.f.examen.calificacion))).length;
      const atencion = todas.filter((x) => x.atencion).length;
      const cifras = momento === 'examen' ? [[atencion, atencion === 1 ? 'pide atención' : 'piden atención'], [abiertos - atencion, n.contestando ? 'contestando' : 'sin empezar'], [n.terminaron, n.terminaron === 1 ? 'terminó' : 'terminaron'], [n.suspendidas, n.suspendidas === 1 ? 'suspendida' : 'suspendidas'], [n.noLlego, n.noLlego === 1 ? 'no llegó' : 'no llegaron']]
        : momento === 'resultados' ? [[aprobaron, aprobaron === 1 ? 'aprobó' : 'aprobaron'], [n.terminaron + n.registradas - aprobaron, n.terminaron + n.registradas - aprobaron === 1 ? 'no aprobó' : 'no aprobaron'], [n.suspendidas, n.suspendidas === 1 ? 'suspendida' : 'suspendidas'], [n.noLlego, n.noLlego === 1 ? 'no llegó' : 'no llegaron'], [abiertos + n.porLista, 'sin terminar']] : [];
      const conCifra = cifras.filter(([k]) => k > 0);
      $('[data-cifras]').hidden = !conCifra.length;
      $('[data-cifras]').replaceChildren(...conCifra.map(([k, t]) => el('li', {}, [el('strong', { texto: String(k) }), document.createTextNode(` ${t}`)])));

      $('[data-sigue]').hidden = momento !== 'resultados' || !(n.terminaron + n.registradas);
      $('[data-sigue-titulo]').textContent = aprobaron ? `${aprobaron === 1 ? '1 persona aprobó: envíela' : `${aprobaron} personas aprobaron: envíelas`} a la oficina del Vivero por su credencial` : 'Nadie ha aprobado el examen';
      $('[data-sigue-texto]').textContent = aprobaron ? `Ya ${aprobaron === 1 ? 'aparece' : 'aparecen'} en «Credenciales por entregar» de Atención de trámites.` : '';

      /* La barra de abajo: un solo botón principal, lo que sigue */
      const imprime = $('[data-imprimir]');
      imprime.hidden = sinLista || momento === 'resultados' || abiertos === n.sinCodigo;
      const sigue = $('[data-sigue-momento]');
      const [ir, texto] = momento === 'lista' && n.presentes > n.sinCodigo ? ['examen', 'Seguir con el examen'] : (momento === 'lista' && listaHecha && todoListo) || (momento === 'examen' && conResultado) ? ['resultados', 'Ver los resultados'] : [null, ''];
      sigue.hidden = !ir || sinLista;
      sigue.dataset.ir = ir || '';
      sigue.textContent = texto;
      // Mientras alguien siga contestando o falte lista, lo que sigue no es lo principal
      const principal = momento === 'lista' ? listaHecha : todoListo;
      sigue.classList.toggle('btn-primario', principal);
      sigue.classList.toggle('btn-secundario', !principal);
      $('[data-totales]').textContent = momento !== 'lista' ? '' : [n.presentes ? plural(n.presentes, 'presente', 'presentes') : '', n.noLlego ? llego(n.noLlego) : '', n.porLista ? `${n.porLista} por pasar lista` : ''].filter(Boolean).join(' · ');
      $('[data-pie]').hidden = sinLista || (momento !== 'lista' && imprime.hidden && sigue.hidden);
    }

    /* Cambia de momento: el foco va a su título o, si se pidió a una persona, a su renglón */
    function cambia(clave, ins) {
      momento = clave;
      quitaHecho();
      pinta(true);
      const persona = ins && $(`[data-filas] li[data-ins="${ins}"]`);
      if (persona) { persona.tabIndex = -1; persona.focus(); persona.scrollIntoView({ block: 'center' }); return; }
      $('[data-titulo-momento]').focus({ preventScroll: true });
      const arriba = $('[data-momentos]').getBoundingClientRect().top;
      if (arriba < 0) $('[data-momentos]').scrollIntoView({ block: 'start' });
    }

    /* La lista de resultados para imprimir: el grupo, la fecha y cada persona con su calificación */
    function pintaHojaResultados(todas) {
      const celda = (tag, texto) => el(tag, { texto });
      const dice = (x) => (x.sit === 'terminado' ? [decimal(x.r.calificacion), x.r.aprobado ? 'Aprobó' : 'No aprobó'] : x.sit === 'registrada' ? [decimal(x.f.examen.calificacion), aprueba(x.f.examen.calificacion) ? 'Aprobó' : 'No aprobó']
        : ['—', { suspendido: 'Suspendido', no_llego: 'No llegó', sin_derecho: 'Sin derecho a examen' }[x.sit] || 'Sin terminar']);
      $('[data-hoja-resultados]').replaceChildren(el('h2', { texto: 'Resultados del examen' }),
        el('p', { texto: `${APD.TIPOS[g.tipo_acreditacion]} · ${APD.nombreGrupo(g, datos)} · grupo ${g.folio} · ${APD.fechaCorta(fecha)} · calificación mínima ${decimal(c.calificacion_minima)}` }),
        el('table', {}, [el('thead', {}, [el('tr', {}, ['Persona', 'Folio', 'Calificación', 'Resultado'].map((t) => el('th', { scope: 'col', texto: t })))]),
          el('tbody', {}, todas.map((x) => el('tr', {}, [celda('td', x.nombre), celda('td', x.f.solicitud.folio), ...dice(x).map((t) => celda('td', t))])))]));
    }

    /* Papeletas para imprimir: nombre, grupo y código de cada persona con examen por presentar */
    function pintaPapeletas(lista, vigente) {
      $('[data-papeletas]').replaceChildren(...lista.map((f) => [f, vigente(f)]).filter(([, r]) => r && ['sin_empezar', 'contestando'].includes(r.situacion)).map(([f, r]) =>
        el('div', { class: 'papeleta' }, [
          el('p', { class: 'papeleta-nombre', texto: APD.nombreCompleto(f.persona) }),
          el('p', { class: 'papeleta-dato', texto: `Examen ${APD.TIPOS[g.tipo_acreditacion].toLowerCase()} · ${APD.nombreGrupo(g, datos)} · grupo ${g.folio} · ${APD.fechaCorta(G.fechaExamen(datos, g))}` }),
          el('p', { class: 'papeleta-codigo mono', texto: r.codigo }),
          el('p', { class: 'papeleta-dato', texto: 'Escribe este código en la computadora, en «Entra a tu examen». Solo sirve para tu examen.' })
        ])));
    }

    const fila = (ins) => filas.find((f) => f.inscripcion.id === ins);
    const codigoDe = (ins) => codigos.find((r) => r.inscripcion_id === ins && !['reemplazado', 'anulado'].includes(r.situacion));

    /* El aviso de cada acción, con el foco en él (FRM-40, 1.9.6). El de algo que falló se queda hasta que se quita con su ✕ o
       hasta que se logra con esa misma persona: el de otra acción no lo sustituye. */
    const avisos = $('[data-aviso-accion]');
    const quitaSi = (cuales) => { for (const n of [...avisos.children]) if (cuales(n)) n.remove(); avisos.hidden = !avisos.children.length; };
    const quitaHecho = (nombre) => quitaSi((n) => !n.hasAttribute('data-falla') || (nombre && n.dataset.falla === nombre));
    function avisaAccion(tono, titulo, texto, de = titulo) {
      const falla = tono === 'error';
      quitaHecho(falla ? de : null);
      const lugar = el('div', { 'data-falla': falla ? de : null });
      avisos.append(lugar);
      avisos.hidden = false;
      const aviso = APD.pintaAviso(lugar, tono, titulo, texto, true);
      if (!falla) return;
      const x = el('button', { type: 'button', class: 'btn-icono aviso-quitar', 'aria-label': FormKit.config.mensajes.avisoQuitar }, [APD.icono('cerrar')]);
      x.addEventListener('click', () => { quitaSi((n) => n === lugar); $('[data-titulo-momento]').focus({ preventScroll: true }); });
      aviso.append(x);
    }

    /* Acciones por persona. Si el navegador no guardó el pase de lista o el código (almacenamiento bloqueado o lleno), se
       dice: la fila quedaba igual, sin código ni aviso (auditoría «intentar romperlo», F4 M3) */
    const noSeHizo = (nombre) => (err) => {
      pinta(true);
      avisaAccion('error', `No se registró a ${nombre}`, (err && err.mensaje) || 'No se pudo registrar. Intente de nuevo.', nombre);
    };
    /* Sin conexión sólo se pasa lista; lo demás necesita al sistema y se dice */
    const sinRed = (nombre) => { if (COLA.hayRed()) return false; avisaAccion('error', `Sin conexión no se puede cambiar el examen de ${nombre}`, 'Inténtelo cuando vuelva. Mientras tanto puede seguir pasando lista.', nombre); return true; };
    const clavePase = (f) => `pase:${f.inscripcion.id}`;
    const pasaLista = (f, presente) => COLA.guarda({ tipo: 'pase', clave: clavePase(f), titulo: `Pase de lista, grupo ${g.folio}`, quien: f.solicitud.folio,
      evento: { grupo_id: g.id, inscripcion_id: f.inscripcion.id, presente } });
    const porque = (e) => (e && e.noProcede ? { mensaje: `${e.motivo.charAt(0).toUpperCase()}${e.motivo.slice(1)}.` } : e);
    document.addEventListener('apd:cola', () => pinta(true));
    let suspenderA = null;
    $('[data-filas]').addEventListener('click', (e) => {
      const fb = e.target.closest('[data-ampliar]');
      if (fb) {
        // La fotografía se amplía o se reduce ahí mismo; el foco sigue en el botón (C1-02)
        const amplia = !fb.hasAttribute('data-ampliada');
        if (amplia) ampliadas.add(fb.dataset.ins); else ampliadas.delete(fb.dataset.ins);
        fb.toggleAttribute('data-ampliada', amplia);
        fb.setAttribute('aria-label', `${amplia ? 'Reducir' : 'Ampliar'} la fotografía de ${APD.nombreCompleto(fila(fb.dataset.ins).persona)}`);
        return;
      }
      const b = e.target.closest('[data-accion]');
      if (!b) return;
      const f = fila(b.dataset.ins);
      const nombre = APD.nombreCompleto(f.persona);
      if (b.dataset.accion === 'resultado') {
        cambia('resultados', f.inscripcion.id);
      } else if (b.dataset.accion === 'deshacer') {
        const estaba = lista[f.inscripcion.id];
        // Lo que no se ha enviado se deshace aquí mismo
        if (estaba && estaba.enEspera) {
          COLA.quitaClave(clavePase(f));
          pinta(true);
          quitaHecho(nombre);
          avisaAccion('info', `Se quitó «${estaba.presente ? 'Presente' : 'No llegó'}» de ${nombre}`, 'No se había enviado.');
          return;
        }
        if (sinRed(nombre)) return;
        G.deshacerLista(f, INSTRUCTOR.usuario).then((r) => {
          pinta(true);
          quitaHecho(nombre);
          avisaAccion('info', `${nombre} vuelve a quedar por pasar lista`,
            r.codigo ? `Se quitó «Presente» y su código ${r.codigo} ya no sirve.` : `Se quitó «${estaba && estaba.presente ? 'Presente' : 'No llegó'}».`);
        }, noSeHizo(nombre));
      } else if (b.dataset.accion === 'presente') {
        pasaLista(f, true).then(({ espera, hecho }) => { quitaHecho(nombre); pinta(true); FormKit.anuncia(espera ? `${nombre}, presente. Su código sale al volver la conexión.` : `${nombre}, presente. Su código: ${hecho.codigo.split('').join(' ')}.`); }, (e) => noSeHizo(nombre)(porque(e)));
      } else if (b.dataset.accion === 'ausente') {
        pasaLista(f, false).then(() => { quitaHecho(nombre); pinta(true); FormKit.anuncia(`${nombre}: no llegó. Si llega después, márquela presente.`); }, (e) => noSeHizo(nombre)(porque(e)));
      } else if (b.dataset.accion === 'reponer') {
        if (sinRed(nombre)) return;
        const r = codigoDe(f.inscripcion.id);
        const quedaba = r.iniciado_en ? minutos(r.restante_ms).replace(/^quedan? /i, '') : '';
        FormKit.confirma(b, { titulo: `¿Dar un código nuevo a ${nombre}?`,
          consecuencias: r.situacion === 'suspendido'
            ? [`Su examen deja de estar suspendido y sigue donde se quedó: mismas preguntas, sus respuestas${quedaba ? ` y ${quedaba} de tiempo` : ''}.`, 'La suspensión y su motivo quedan en la bitácora del examen.']
            : [`El código ${r.codigo} deja de servir.`, 'El examen sigue igual con el código nuevo: mismas preguntas, respuestas guardadas y el tiempo que le quede.'],
          si: 'Sí, dar un código nuevo' })
          .then((si) => { if (si) API.reponer(r.codigo, INSTRUCTOR.usuario).then((nuevo) => { recientes[f.inscripcion.id] = Date.now(); quitaHecho(nombre); pinta(true); FormKit.anuncia(`Código nuevo de ${nombre}: ${nuevo.codigo.split('').join(' ')}.`); }, noSeHizo(nombre)); });
      } else if (b.dataset.accion === 'suspender') {
        if (sinRed(nombre)) return;
        suspenderA = { codigo: codigoDe(f.inscripcion.id).codigo, nombre, boton: b };
        $('[data-suspender-titulo]').textContent = `¿Suspender el examen de ${nombre}?`;
        $('[data-suspender-de]').replaceChildren(...['Deja de contestar y su tiempo se detiene. Lo contestado se guarda, sin calificar.', 'La persona lee el motivo en su pantalla.', 'Si va a seguir, dele un código nuevo.'].map((t) => el('li', { texto: t })));
        FormKit.abreDialogo($('#dlg-suspender'), { foco: '[name="motivo"]' });
        $('#motivo').focus();
      }
    });

    /* Suspender: formulario del estándar dentro de un diálogo */
    const formSusp = $('#suspender');
    const dialogo = $('#dlg-suspender');
    const instSusp = FormKit.iniciar(formSusp, {
      enviar(payload) { return !COLA.hayRed() ? Promise.reject({ mensaje: 'No hay conexión: el examen no se suspendió. Inténtelo cuando vuelva.' }) : API.suspender(suspenderA.codigo, payload.datos.motivo, INSTRUCTOR.usuario); },
      alEnviar() {
        const { nombre } = suspenderA;
        // El foco va al aviso, no de vuelta al botón que abrió el diálogo (FRM-40)
        suspenderA = null;
        dialogo.close();
        formSusp.reset();
        instSusp.ctx.limpia('motivo');
        pinta(true);
        quitaHecho(nombre);
        avisaAccion('info', `Examen de ${nombre} suspendido`, 'Queda registrado con su motivo. Si va a seguir, dele un código nuevo.');
      },
      alFallar(err) { const a = $('[data-estado-envio] .aviso-texto', formSusp); if (err && err.mensaje && a) a.textContent = err.mensaje; }
    });
    dialogo.addEventListener('close', () => { if (suspenderA && suspenderA.boton.isConnected) suspenderA.boton.focus(); });

    /* Imprimir sólo las papeletas */
    $('[data-imprimir]').addEventListener('click', () => {
      if (!$('[data-papeletas]').children.length) { avisaAccion('error', 'No hay códigos por imprimir', 'Primero pase lista: el código sale al marcar a cada persona «Presente».'); return; }
      document.body.classList.add('imprime-papeletas');
      window.print();
    });
    /* Imprimir sólo la lista de resultados */
    $('[data-imprimir-resultados]').addEventListener('click', () => { document.body.classList.add('imprime-resultados'); window.print(); });
    window.addEventListener('afterprint', () => document.body.classList.remove('imprime-papeletas', 'imprime-resultados'));

    $('[data-momentos]').addEventListener('click', (e) => { const b = e.target.closest('[data-ir]'); if (b) cambia(b.dataset.ir); });
    $('[data-sigue-momento]').addEventListener('click', (e) => cambia(e.currentTarget.dataset.ir));

    window.addEventListener('storage', (e) => { if (e.key && (e.key.startsWith(API.PREFIJO) || e.key === API.LISTA)) pinta(); });
    // Mientras alguien contesta, la pantalla abierta cuenta como uso: la sesión de quien aplica no se cierra a la mitad (P253)
    const contestan = () => API.delGrupo(g.id).some((r) => r.situacion === 'contestando');
    setInterval(() => { if (contestan() && APD.quedaSesion('personal').ms > 0) APD.anotaUso('personal'); pinta(); }, 2000);
    pinta(true);

    /* ----- Menú de pruebas: «En esta pantalla» (app/pruebas.js) ----- */
    window.APD_PRUEBAS_AQUI = () => [...COLA.accionesDePrueba(),
      ['Pasar lista: todas presentes', async () => {
        for (const f of filas.filter((x) => x.puede && !x.examen && !API.lista()[x.inscripcion.id])) await G.pasarLista(datos, g, f, true, INSTRUCTOR.usuario);
        pinta(true);
        return 'Lista pasada: todas presentes, con su código.';
      }],
      ['Simular que todas contestan y envían', async () => {
        const abiertos = API.delGrupo(g.id).filter((r) => ['sin_empezar', 'contestando'].includes(r.situacion));
        if (!abiertos.length) return 'No hay exámenes por contestar: primero pase lista.';
        for (const r of abiertos) { API.pruebas.iniciar(r.codigo); API.pruebas.contestar(r.codigo, 'azar'); await API.terminar(r.codigo, 'enviado'); }
        pinta(true);
        return `${abiertos.length} ${abiertos.length === 1 ? 'examen enviado' : 'exámenes enviados'} con respuestas al azar.`;
      }]
    ];
  }).catch(() => {
    $('[data-sin-grupo]').hidden = false;
    $('[data-sin-grupo-texto]').textContent = 'No se pudo cargar el grupo. Intente de nuevo más tarde.';
  });
}());
