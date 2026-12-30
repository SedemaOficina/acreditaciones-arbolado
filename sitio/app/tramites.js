/* tramites.js · «Mis trámites»: acreditaciones con su situación de vigencia y solicitudes con su estado,
   qué sigue y los datos que la persona necesita (cita, expediente, grupo, observaciones, resultado).
   Lee los datos ficticios exportados por la base; en la etapa 3 los da GET /apd/mis-tramites. */
(function (global) {
  'use strict';
  const { el, estado, datosLista, fechaLarga, fechaCorta, sumaDias } = APD;
  /* Fechas (decisión 16 b, 20/10/2026): larga para lo que la persona tiene que recordar (su cita, su curso, su examen);
     dd/mm/aaaa para los datos (emisión, envío, vencimientos y lo que ya pasó). */
  const ORDINAL = { 2: 'Segunda', 3: 'Tercera', 4: 'Cuarta', 5: 'Quinta' };
  /* «a, b y c» */
  const comoLista = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}` : xs[0] || '');
  /* La acción que toca hacer con una acreditación: renovarla (auditoría 2026-10-18, D26: esa tarjeta va primero) */
  const porRenovar = (datos, a, op) => {
    const o = op[a.tipo_acreditacion];
    const ultima = APD.acreditacionesDe(datos, { id: a.solicitante_id }).find((x) => x.tipo_acreditacion === a.tipo_acreditacion) === a;
    return ultima && o.disponible && o.modalidad === 'renovacion';
  };

  /* Cancelada por la Secretaría (P120, sesión de trabajo del 23/10/2026): «Cancelada» en gris, con el día, el motivo y el
     fundamento, de tú; sin «Renovar» (una cancelada no se renueva) ni reposición */
  function fichaCancelada(datos, a) {
    const v = APD.vigencia('cancelada');
    // Se canceló sólo la renovada que no había empezado: la anterior sigue vigente (26/12/2026)
    const otra = datos.acreditacion.find((x) => x.solicitante_id === a.solicitante_id && x.tipo_acreditacion === a.tipo_acreditacion && ['vigente', 'por_vencer'].includes(APD.situacion(datos, x)));
    return el('article', { class: 'ficha' }, [
      el('div', { class: 'ficha-cabeza' }, [el('h4', { class: 'ficha-titulo', texto: APD.TIPOS[a.tipo_acreditacion] }), estado(v.texto, v.tono)]),
      datosLista([
        ['Número de acreditación', a.numero],
        ['Emitida el', fechaCorta(a.emitida_en)],
        ['Cancelada el', fechaCorta(a.cancelada_en)],
        ['Motivo', APD.paraTi(a.cancelacion_motivo)],
        ['Fundamento', APD.limpia(a.cancelacion_fundamento)],
        ['Origen', a.origen === 'kobo' ? 'Registro anterior de la Secretaría' : '']
      ]),
      el('p', { class: 'ficha-sigue', texto: `La Secretaría canceló ${otra ? 'esta' : 'tu'} acreditación: ya no puedes trabajar con ella y no se puede renovar.${otra ? ` La ${otra.numero} sigue vigente.` : ''}` })
    ]);
  }
  /* Reposición de la credencial (P140, sesión de trabajo del 23/10/2026): en qué va, qué te toca y, si se puede, «Pedir la
     reposición de tu credencial». Devuelve { partes, acciones }. */
  const MOTIVO_REPOSICION = { perdida: 'pérdida', robo: 'robo', deterioro: 'deterioro' };
  /* El lugar donde la persona tiene que ir (su cita de cotejo documental, su curso o la entrega de su credencial), en el
     mismo renglón que lo dice: la sede con su dirección, que es el enlace a Google Maps (Liber, 27/12/2026: sin «Abrir en
     Google Maps» aparte), y las referencias para llegar (decisión de Liber del 21/12/2026: «Dónde es» repetía el lugar de la cita y tenía dos botones; sustituye al bloque con
     el mapa dentro de la página del 23/10/2026, P68). El enlace abre Google Maps en otra pestaña, sólo si la persona lo
     pulsa: la página ya no carga nada de Google. Sin dirección, el lugar va «por confirmar»; la ubicación sale del
     parámetro sede_mapa (APD.sede). Devuelve [valor, porConfirmar] para datosLista. */
  function lugarDato(datos, nombre) {
    const lugar = APD.sede(datos);
    // Un curso en otro sitio no lleva la dirección del Vivero (auditoría 2026-12-29, B2-01)
    if (!APD.enLaSede(datos, nombre)) return [nombre];
    if (!lugar.direccion) return [nombre, 'dirección y referencias para llegar.'];
    const texto = `${nombre}, ${lugar.direccion}`;
    // La última palabra y el icono van juntos: el icono nunca queda solo en un renglón
    const corte = texto.lastIndexOf(' ') + 1;
    const direccion = lugar.mapa ? el('a', { class: 'lugar-mapa', 'data-mapa-abrir': '', href: `https://www.google.com/maps/search/?api=1&query=${lugar.mapa.lat},${lugar.mapa.lng}`, target: '_blank', rel: 'noopener' }, [
      el('span', { class: 'lugar-direccion' }, [document.createTextNode(texto.slice(0, corte)),
        el('span', { class: 'sin-corte' }, [document.createTextNode(texto.slice(corte)), APD.icono('externo', 'icono icono-sm')])]),
      el('span', { class: 'solo-lector', texto: ` en Google Maps ${FormKit.config.mensajes.enlaceNuevaPestana}` })]) : el('span', { class: 'lugar-direccion', texto });
    return [el('span', { class: 'lugar-sede', 'data-lugar-sede': '' }, [
      direccion,
      // Con la dirección confirmada (23/10/2026), sólo faltan las referencias mientras sigan «[pendiente]»
      lugar.referenciasPendientes ? el('span', { class: 'datos-nota', texto: 'Pendiente: referencias para llegar (puerta de acceso y transporte).' }) : null].filter(Boolean))];
  }

  /* Cómo y dónde se paga: las instrucciones y los datos de la cuenta (APD.pago; P18, Liber 21/12/2026),
     con los botones para llevarlos a la ventanilla (pago.js; Liber, 22/12/2026). de: { s } o { a }. «Consulta de trámites» (ventanilla.html) usa
     estas tarjetas sin pago.js: ahí el personal consulta y los botones no van. */
  function dondePagar(datos, de) {
    const pago = APD.pago(datos);
    if (!pago.cuenta.length) return [el('p', { class: 'pendiente', texto: 'Pendiente: banco y cuenta.' })];
    const cuenta = datosLista(pago.cuenta);
    cuenta.setAttribute('data-cuenta-pago', '');
    return [pago.instrucciones ? el('p', { texto: pago.instrucciones }) : null, cuenta, ...(global.APD_PAGO ? global.APD_PAGO.botones(datos, de) : [])].filter(Boolean);
  }

  function reposicion(datos, a) {
    const partes = [];
    const acciones = [];
    const r = APD.reposicionAbierta(datos, a);
    const ultima = APD.reposicionesDe(datos, a)[0];
    if (r) {
      const caja = [el('div', { class: 'ficha-cabeza' }, [el('h5', { class: 'ficha-subtitulo', texto: 'Reposición de tu credencial' }), APD.estadoReposicion(r)]),
        el('p', { texto: `La pediste el ${fechaCorta(r.solicitada_en)} por ${MOTIVO_REPOSICION[r.motivo] || r.motivo}.` })];
      if (r.estado === 'solicitada') caja.push(el('p', { class: 'ficha-sigue', texto: 'La Secretaría revisa tu acta y te avisa aquí si falta algo o cuánto pagar.' }));
      if (r.estado === 'con_observaciones') {
        caja.push(el('p', { class: 'con-renglones', texto: APD.observacionDe('Tu acta', r.observacion) }),
          el('p', { class: 'ficha-sigue', texto: 'Carga el acta corregida para que la Secretaría la revise otra vez.' }));
        acciones.push(el('a', { class: 'btn btn-primario', href: `reposicion.html?numero=${encodeURIComponent(a.numero)}`, texto: 'Cargar el acta corregida' }));
      }
      if (r.estado === 'acta_aceptada') {
        const monto = r.pago_monto != null ? APD.moneda(r.pago_monto) : null;
        // Por deterioro no hubo acta: lleva la deteriorada y la entrega al recibir la nueva (art. 15, fracc. I)
        const deterioro = r.motivo === 'deterioro';
        caja.push(datosLista([['Dónde recogerla', ...lugarDato(datos, `Oficina del ${APD.sede(datos).nombre}`)]]),
          el('p', { class: 'pendiente', texto: 'Pendiente: días y horario para recoger la credencial repuesta.' }),
          el('div', { class: 'ficha-sigue' }, APD.sigueEn({ texto: deterioro ? 'Ya puedes pagar y recoger tu credencial.' : 'Tu acta está aceptada.', pasos: [
          monto ? `Paga la cuota de reposición: ${monto}, e imprime tu comprobante.` : 'Paga la cuota de reposición e imprime tu comprobante.',
          deterioro ? `Acude a la oficina del ${APD.sede(datos).nombre} con tu identificación oficial, tu comprobante de pago y tu credencial deteriorada.`
            : `Acude a la oficina del ${APD.sede(datos).nombre} con tu identificación oficial y tu comprobante de pago.`,
          deterioro ? 'Ahí validan tu factura, entregas la deteriorada y recibes la nueva, con el mismo número y la misma vigencia.'
            : 'Ahí validan tu factura y te entregan tu credencial, con el mismo número y la misma vigencia.'] })),
        ...dondePagar(datos, { a }));
      }
      // Se arrepiente, la encontró o se equivocó de motivo (23/12/2026): hasta antes de recoger la credencial
      acciones.push(el('button', { type: 'button', class: 'btn btn-peligro-contorno', 'data-cancelar-reposicion': a.numero, texto: 'Cancelar la reposición' }));
      partes.push(el('div', { class: 'ficha-reposicion' }, caja));
    } else if (ultima && ultima.estado === 'cancelada' && !a.cancelada_en) {
      partes.push(datosLista([['Reposición cancelada el', fechaCorta(ultima.estado_desde)], ['Motivo', APD.paraTi(ultima.observacion || '')]]));
    } else if (ultima && ultima.estado === 'repuesta') {
      partes.push(datosLista([['Credencial repuesta el', fechaCorta(ultima.repuesta_en)]]));
    }
    // Si la pierdes, te la roban o se deteriora: con la acreditación vigente y la credencial ya entregada
    if (!APD.porQueNoReponer(datos, a)) acciones.push(el('a', { class: 'btn btn-secundario', href: `reposicion.html?numero=${encodeURIComponent(a.numero)}`, texto: 'Pedir la reposición de tu credencial' }));
    return { partes, acciones };
  }

  function fichaAcreditacion(datos, a, op) {
    const sit = APD.situacion(datos, a);
    if (sit === 'cancelada') return fichaCancelada(datos, a);
    // «Vencida · puedes renovarla» sólo si aparece «Renovar»; si no, «Vencida» (decisión de Liber del 21/10, C6-05 a)
    const renovada = APD.renovadaCon(datos, a);
    const v = APD.vigencia(sit, { renovable: porRenovar(datos, a, op), renovada });
    const repos = reposicion(datos, a);
    const abierta = Boolean(APD.reposicionAbierta(datos, a));
    const ficha = el('article', { class: 'ficha' }, [
      el('div', { class: 'ficha-cabeza' }, [
        el('h4', { class: 'ficha-titulo', texto: APD.TIPOS[a.tipo_acreditacion] }),
        estado(v.texto, v.tono)
      ]),
      // Una reposición en marcha es lo que cambia: va antes de los datos de la acreditación
      ...(abierta ? repos.partes : []),
      // El número con su rótulo, como en la tarjeta de la solicitud; el vencimiento con el rótulo según el caso (D10, D25)
      datosLista([
        ['Número de acreditación', a.numero],
        ...APD.fechasDeVigencia(a),
        // La que todavía no empieza no cuenta los días que faltan: sólo hasta cuándo vale
        ...(sit === 'por_iniciar' ? [['Vence el', fechaCorta(a.vence_en)]] : APD.vencimiento(datos, a.vence_en)),
        ['Origen', a.origen === 'kobo' ? 'Registro anterior de la Secretaría' : '']
      ])
    ]);
    if (!abierta) ficha.append(...repos.partes);
    // La credencial y su comprobante de recepción, para imprimir (13/12/2026)
    ficha.append(el('p', { class: 'ficha-documentos' }, [el('a', { class: 'btn-enlace', href: `documento.html?numero=${encodeURIComponent(a.numero)}` }, [APD.icono('archivo'), document.createTextNode('Credencial y comprobante de recepción')])]));
    // Las acciones de la reposición van después de «Renovar» (la acción que toca, D26), en la misma fila
    const conReposicion = () => { if (repos.acciones.length) ficha.append(el('div', { class: 'ficha-acciones' }, repos.acciones)); return ficha; };
    // Renovada a tiempo (26/12/2026): con cuál se trabaja hoy y desde cuándo vale la otra
    if (renovada && ['vigente', 'por_vencer'].includes(sit)) {
      ficha.append(el('p', { class: 'ficha-sigue', texto: `Ya la renovaste. Trabaja con esta hasta el ${fechaCorta(a.vence_en)}; desde el ${fechaCorta(APD.iniciaEn(renovada))}, con la ${renovada.numero}.` }));
      return conReposicion();
    }
    if (sit === 'por_iniciar') {
      const anterior = APD.renuevaA(datos, a);
      ficha.append(el('p', { class: 'ficha-sigue', texto: `Todavía no puedes trabajar con ella: empieza el ${fechaCorta(APD.iniciaEn(a))}.${anterior && !anterior.cancelada_en ? ` Hasta entonces, usa la ${anterior.numero}.` : ''}` }));
      return conReposicion();
    }
    const ultima = APD.acreditacionesDe(datos, { id: a.solicitante_id }).find((x) => x.tipo_acreditacion === a.tipo_acreditacion) === a;
    if (!ultima) {
      // Su renovación se canceló antes de empezar: ésta vale hasta su fecha (26/12/2026)
      if (['vigente', 'por_vencer'].includes(sit)) ficha.append(el('p', { class: 'ficha-sigue', texto: `Sigue vigente: puedes trabajar con ella hasta el ${fechaCorta(a.vence_en)}.` }));
      return conReposicion();
    }
    const o = op[a.tipo_acreditacion];
    if (o.disponible && o.modalidad === 'renovacion') {
      const limite = APD.sumaMeses(a.vence_en, APD.parametro(datos, 'meses_despues_renovacion') || 12);
      ficha.append(el('p', { class: 'ficha-sigue', texto: sit === 'por_vencer'
        ? 'Ya puedes renovarla. Empieza pronto para no quedarte sin acreditación vigente. No pierdes días: la nueva empieza cuando vence esta.'
        : `Ya no está vigente: no puedes trabajar con ella. Puedes renovarla hasta el ${fechaCorta(limite)}.` }));
      ficha.append(el('div', { class: 'ficha-acciones' }, [
        // Es la acción que toca: botón principal (D26)
        el('a', { class: 'btn btn-primario', href: `solicitud.html?tipo=${a.tipo_acreditacion}`, texto: 'Renovar' }),
        ...repos.acciones.splice(0)
      ]));
    } else if (sit === 'vencida_no_renovable') {
      ficha.append(el('p', { class: 'ficha-sigue', texto: 'Venció hace más de un año: para obtenerla de nuevo haces una solicitud nueva.' }));
    } else if (!o.disponible && a.tipo_acreditacion === 'dictaminador' && /poda y derribo/.test(o.motivo || '') && ['por_vencer', 'vencida_renovable'].includes(sit)) {
      // Dictaminador por renovar con la poda vencida (R43 y R05): se dice por qué no aparece «Renovar» y qué hacer
      ficha.append(el('p', { class: 'ficha-sigue', 'data-poda-primero': '', texto: `Para renovarla necesitas tener vigente tu acreditación de poda y derribo: ${
        !op.poda.disponible ? 'termina primero tu trámite de poda' : op.poda.modalidad === 'nueva' ? 'haz primero una solicitud nueva de poda' : 'renueva primero la de poda'}.` }));
    } else if (!o.disponible && o.motivo && sit === 'vigente') {
      ficha.append(el('p', { class: 'ficha-sigue texto-gris', texto: o.motivo.replace(/^Tu acreditación \S+ vence el [^.]+\. /, '') }));
    }
    return conReposicion();
  }

  /* Orden de «Mis acreditaciones»: primero la que pide hacer algo (reposición en marcha o renovar), luego las demás de hoy;
     las que ya fueron sustituidas por otra más reciente del mismo tipo van aparte, plegadas. */
  function ordenaAcreditaciones(datos, acs, op) {
    const pide = (a) => Number(Boolean(APD.reposicionAbierta(datos, a)) || porRenovar(datos, a, op));
    const ultima = (a) => acs.find((x) => x.tipo_acreditacion === a.tipo_acreditacion);
    const vale = (a) => ['vigente', 'por_vencer'].includes(APD.situacion(datos, a));
    // La renovada que todavía no empieza, o que se canceló antes de empezar, no sustituye a la anterior: se ven las dos,
    // primero la que vale hoy (26/12/2026)
    const actual = (a) => ultima(a) === a || vale(a);
    const espera = (a) => !vale(a) && acs.some((x) => x.tipo_acreditacion === a.tipo_acreditacion && vale(x));
    return { actuales: acs.filter(actual).sort((x, y) => pide(y) - pide(x) || Number(espera(x)) - Number(espera(y))), pasadas: acs.filter((a) => !actual(a)) };
  }

  function grupoDe(datos, s) {
    const ins = datos.inscripcion.find((i) => i.solicitud_id === s.id && i.activa);
    if (!ins) return null;
    return { ins, grupo: datos.grupo.find((g) => g.id === ins.grupo_id) };
  }

  function fichaSolicitud(datos, s, persona) {
    const e = APD.ESTADOS[s.estado] || { texto: s.estado, tono: '', sigue: '' };
    let sigue = e.sigue;
    const pares = [];
    // El folio es lo que la persona cita al pedir informes: va bajo el título en todas las etapas, no al final
    const folio = el('p', { class: 'ficha-folio' }, [document.createTextNode('Folio '), el('strong', { texto: s.folio }),
      s.enviada_en ? document.createTextNode(` · Enviada el ${fechaCorta(s.enviada_en, { hora: true })}`) : null].filter(Boolean));
    // Lo que la persona tiene que recordar (hasta cuándo corregir, dónde recoger), en recuadro al principio, como la cita
    const primero = [];
    const recuadro = (xs, mas) => primero.push(el('div', { class: 'ficha-cita' }, [datosLista(xs), mas].filter(Boolean)));
    const cambio = [];
    const extra = [];
    // Con grupo, las reglas que guardó al crearse (duración, asistencia y calificación mínimas); sin grupo, las del curso hoy
    const gIns = grupoDe(datos, s) || (() => { const i = datos.inscripcion.filter((x) => x.solicitud_id === s.id).pop(); return i ? { grupo: datos.grupo.find((g) => g.id === i.grupo_id) } : null; })();
    const c = (gIns && gIns.grupo && APD.cursoDelGrupo(datos, gIns.grupo)) || APD.curso(datos, s.tipo_acreditacion, s.modalidad);

    const lugar = APD.sede(datos);
    // La cita (fecha, hora y lugar) va al principio de la ficha, antes de los datos de pago (auditoría 2026-10-18, D4)
    const cita = s.estado === 'validada_en_linea' && s.cita_en
      ? el('div', { class: 'ficha-cita' }, [datosLista([['Cita de cotejo documental', fechaLarga(s.cita_en, { hora: true })], ['Lugar de la cita', ...lugarDato(datos, lugar.nombre)]])]) : null;
    const acudeEl = s.cita_en ? `el ${fechaLarga(s.cita_en, { hora: true })}` : '';
    const pagada = Boolean(global.APD_PAGO && global.APD_PAGO.yaPago(s));
    const pasosPagada = { pasos: ['No pagues otra vez: imprime el comprobante del pago que ya hiciste.', 'Reúne los originales de tus documentos, sin copias.', `Acude a tu cita ${acudeEl} con tus documentos, tu comprobante y tu identificación oficial.`] };
    if (s.estado === 'validada_en_linea' && s.cita_en && !s.cotejo_pausa) {
      sigue = pagada ? pasosPagada : { pasos: ['Paga los derechos con los datos de abajo e imprime tu comprobante de pago.', 'Reúne los originales de tus documentos, sin copias.', `Acude a tu cita ${acudeEl} con tus documentos, tu comprobante y tu identificación oficial.`] };
    }
    // El expediente físico es de la persona y lo comparten todos sus trámites; se abre en el primer cotejo
    if (persona.numero_expediente && !['borrador', 'enviada', 'con_observaciones', 'validada_en_linea', 'cancelada', 'concluida_sin_atender', 'rechazada'].includes(s.estado)) {
      pares.push(['Número de expediente', persona.numero_expediente]);
    }

    // Con la cita, los datos para pagar: el comprobante se presenta en la cita y después la Secretaría emite la factura (D5). En una cita
    // nueva (no se presentó o no llevó el comprobante) la persona pudo haber pagado ya: los datos se repiten para quien
    // no ha pagado, con la advertencia de no pagar dos veces (auditoría integral, alta 3)
    const citaNueva = s.estado === 'validada_en_linea' && s.cita_motivo && s.cita_anterior;
    // En una cita en pausa la persona ya está en su cita: los datos de pago ya no van
    if (s.estado === 'validada_en_linea' && c && !s.cotejo_pausa && !pagada) {
      const monto = APD.montoDelCurso(datos, s);
      // Con el icono de su tono, como todo aviso del estándar (auditoría 2026-10-20, C6-08)
      extra.push(el('div', { class: 'aviso' }, [APD.icono('info'),
        el('div', { class: 'aviso-texto aviso-pila' }, [
          el('p', {}, [el('strong', { texto: citaNueva ? 'Datos para tu pago, si todavía no pagas' : 'Datos para tu pago' })]),
          citaNueva ? el('p', { texto: 'Si ya pagaste, no pagues otra vez: lleva el comprobante de ese pago.' }) : null,
          APD.datosLista([
            ['Concepto', c.pago_concepto, 'texto oficial del concepto de pago.'],
            ['Monto', monto.texto || 'Sin monto', 'lo fija la Gaceta Oficial.'],
            ['Reducción', monto.reduccion],
            ['Referencia', s.pago_referencia, 'formato de la referencia de pago.']
          ]),
          s.pago_monto == null && c.pago_fundamento ? el('p', { class: 'texto-gris', texto: c.pago_fundamento }) : null,
          ...dondePagar(datos, { s })
        ])
      ]));
    }

    // Con grupo: lo que la persona necesita para asistir (cuándo se presenta, cuándo termina y dónde).
    // Los días del curso son consecutivos, como los cuenta la base al capturar asistencia (fecha_inicio + día - 1).
    // Terminado el curso (aprobada, acreditada…), la sede y las fechas del curso ya no se muestran.
    const g = grupoDe(datos, s);
    let cursoCaja = null;
    // La fecha sólo se da con el grupo confirmado: uno que regresó a «por confirmar» (una baja lo dejó bajo el mínimo)
    // conserva su fecha como propuesta, pero ya no es segura (auditoría integral, alta 2)
    if (g && g.grupo && s.estado === 'inscrita') {
      if (g.grupo.fecha_inicio && ['confirmado', 'en_curso'].includes(g.grupo.estado)) {
        const ultimo = c ? sumaDias(g.grupo.fecha_inicio, c.dias_duracion - 1) : null;
        // Hora de entrada del grupo (la misma todos los días) y la de salida del curso: de 9:00 a 15:00 (P91, sesión de
        // trabajo del 23/10/2026; parámetros curso_hora_entrada y curso_hora_salida)
        const sinHora = g.grupo.hora_entrada ? null : 'hora de entrada.';
        const salida = APD.horaSalida(datos, g.grupo);
        // El quinto día del curso de primera vez: repaso de conocimientos y examen final (sesión de trabajo del 23/10/2026)
        const final = APD.diaFinal(c);
        // Con el curso ya empezado no se dice «Preséntate el …» (día pasado): en qué día va y cuándo es el examen
        // (auditoría 2026-10-18, D13). Los días son consecutivos, como los cuenta la base.
        const hoy = APD.hoy(datos);
        const dia = Math.round((new Date(`${hoy}T12:00:00-06:00`) - new Date(`${g.grupo.fecha_inicio}T12:00:00-06:00`)) / 86400000) + 1;
        const empezo = dia >= 1;
        /* Cuándo, a qué hora y dónde, en un recuadro al principio de la tarjeta, como la cita de cotejo (auditoría
           2026-10-20, C2-02: quedaba debajo de «Qué sigue», fuera de la primera pantalla del teléfono). La fecha larga,
           como lo que se recuerda (decisión 16 b): «martes 13 de octubre de 2026 a las 09:00» (APD.fechaLarga). */
        const larga = (iso, hora) => fechaLarga(iso, { hora });
        // Dónde (y a qué hora, si el área fijó una aparte): parámetros examen_lugar y examen_hora (configuración, 13/12/2026)
        const examen = ultimo ? `${larga(ultimo, APD.horaExamen(datos, g.grupo) || undefined)} · ${APD.lugarExamen(datos, g.grupo)}` : '';
        // Primero cuándo y dónde; después en qué día va (o cuándo termina) y el examen
        cursoCaja = el('div', { class: 'ficha-cita' }, [datosLista([
          [empezo ? 'Tu curso empezó el' : 'Preséntate el', larga(g.grupo.fecha_inicio, g.grupo.hora_entrada), sinHora],
          ['Lugar del curso', ...lugarDato(datos, APD.lugarDelGrupo(datos, g.grupo))],
          ['Horario', g.grupo.hora_entrada ? `De ${APD.hhmm(g.grupo.hora_entrada)} a ${salida}, todos los días del curso` : `Hasta las ${salida}`],
          empezo && c && dia <= c.dias_duracion ? ['Hoy es el día', `${dia} de ${c.dias_duracion}${dia === c.dias_duracion && final !== 'Examen' ? ` · ${final.toLowerCase()}` : ''}`] : ['El curso termina el', ultimo && larga(ultimo)],
          [final === 'Examen' ? 'Examen' : `Día ${c.dias_duracion}: ${final.toLowerCase()}`, examen]])]);
        // Confirmado: el grupo por su nombre (curso y fechas) con el folio en chico (propuesta D, 2026-10-18). Por confirmar,
        // sólo el folio: la fecha propuesta todavía no es segura
        pares.push(['Grupo', APD.grupoTitulo(g.grupo, datos)]);
        // Lo que necesita para no perder el examen: asistencia, identificación, cuándo es y la calificación (alta 11)
        if (c) {
          const unDia = c.dias_duracion === 1;
          // De lunes a viernes, con el último día de repaso y examen (ajustes del equipo, 25/10/2026: duración y quinto día)
          sigue = { texto: `Tu curso dura ${c.dias_duracion} ${unDia ? 'día' : 'días, de lunes a viernes'}.`, pasos: [
            unDia ? 'Asiste al curso completo: sin esa asistencia no puedes presentar el examen.' : `Asiste al menos ${c.dias_minimos_asistencia} de los ${c.dias_duracion} días: con menos no puedes presentar el examen.`,
            unDia ? `Al terminar presentas el examen. Lugar: ${APD.lugarExamen(datos, g.grupo)}.`
              : `El día ${c.dias_duracion} presentas el examen. Lugar: ${APD.lugarExamen(datos, g.grupo)}.`,
            'Lleva tu identificación oficial: sin ella no hay examen.',
            `Apruebas con ${Number(c.calificacion_minima).toFixed(1)} o más, y ese día recoges tu credencial.`
          ] };
          /* Su examen se suspendió (auditoría 2026-12-29, C7-03: decía «El día 5 presentas el examen»): el motivo y qué hacer,
             con las palabras que leyó en la pantalla del examen. Qué pasa si ya no lo termina está por decidir (P241). */
          const susp = g.ins.examen_suspendido;
          if (susp) {
            cambio.push(FormKit.aviso(el('div', { class: 'aviso', 'data-examen-suspendido': '' }), { tono: 'advertencia', titulo: 'Tu examen está suspendido', texto: `Motivo: ${APD.paraTi(susp.motivo)}` }));
            sigue = { pasos: hoy <= ultimo ? ['Habla con quien aplica el examen.', 'Tus respuestas quedaron guardadas; si vas a seguir, te da un código nuevo.']
              : [`Acude al ${lugar.nombre}, ${APD.informes(datos)}: ahí te dicen cómo sigue tu trámite.`] };
          }
        }
      } else {
        pares.push(['Grupo', g.grupo.folio]);
        sigue = g.grupo.fecha_inicio
          ? 'Tu grupo todavía no está confirmado: la fecha propuesta puede cambiar. La Secretaría te avisará el primer día y la hora cuando se confirme.'
          : 'Ya tienes grupo, pero todavía no está confirmado. La Secretaría te avisará la fecha y la sede cuando se confirme.';
      }
    }

    // En espera de curso o con grupo: el material para preparar el examen, a libro cerrado (decisión 2026-10-18)
    if (APD.CON_MATERIAL.includes(s.estado)) {
      extra.push(el('p', { class: 'ficha-material' }, [
        document.createTextNode('El examen es a libro cerrado. Prepáralo con el '),
        el('a', { href: `material.html?curso=${encodeURIComponent(s.tipo_acreditacion)}`, texto: 'material de estudio' }),
        document.createTextNode('.')
      ]));
    }

    // Cita de cotejo en pausa (decisión 2026-10-17): un documento no coincidió y la persona puede cargar hoy el correcto
    const req = Object.fromEntries(datos.requisito.map((r) => [r.clave, r.nombre]));
    const vencida = APD.pausaVencida(datos, s);
    if (vencida) {
      // La pausa sólo dura el día de la cita: ya no se carga aquí (auditoría integral, alta 6)
      sigue = { texto: `La pausa del ${fechaCorta(APD.diaDePausa(s))} venció: solo duraba ese día.`, pasos: ['La Secretaría regresa tu solicitud con observaciones.', 'Cuando la veas así, corrige el documento que no coincidió y reenvía tu solicitud.', 'Después de revisarla otra vez, recibes una cita nueva.'] };
    } else if (s.estado === 'validada_en_linea' && s.cotejo_pausa) {
      const pausa = s.cotejo_pausa;
      const vigentes = datos.documento.filter((d) => d.solicitud_id === s.id && d.vigente && pausa.docs.includes(d.requisito));
      const cargados = vigentes.filter((d) => APD.cargadoTras(d, pausa));
      sigue = cargados.length === pausa.docs.length
        ? { texto: 'Ya cargaste el documento correcto.', pasos: ['Imprímelo.', `Regresa con la persona que te atiende en el ${lugar.nombre}.`, 'Ahí termina tu cotejo documental.'] }
        : { texto: 'Tu cita de cotejo documental está en pausa: un documento no coincidió con el que cargaste.', pasos: ['Consigue hoy el documento correcto.', 'Cárgalo aquí, en «Mis trámites».', 'Regresa con la persona que te atiende, con el original.'] };
      if (cargados.length < pausa.docs.length) {
        cambio.push(el('div', { class: 'aviso aviso-advertencia' }, [
          el('div', { class: 'aviso-texto' }, [
            el('p', {}, [el('strong', { texto: 'Lo que no coincidió en tu cita:' })]),
            el('ul', { class: 'lista-obs' }, vigentes.filter((d) => !cargados.includes(d)).map((d) => el('li', { texto: APD.observacionDe(req[d.requisito] || d.requisito, d.observacion || 'no coincide con el que llevaste.') })))
          ])
        ]));
      }
    }
    // Lo que el correo ya no lleva y sólo se decía ahí (reglas del SIA del 24/12/2026): el motivo de una solicitud reabierta o
    // de un cotejo documental que se repite, mientras siga en el estado al que regresó; y lo que la Secretaría corrigió
    const corregidos = (datos.correccion || []).filter((x) => x.solicitud_id === s.id);
    const reabierta = corregidos.find((x) => x.dato === 'estado_solicitud' && x.corregida_en === s.estado_desde);
    // Lo que cambió va arriba de la ficha, antes de los datos (propuesta «Avisos y confirmaciones», 2026-10-17): cita
    // nueva por no presentarse o por no traer el comprobante de pago, observaciones del cotejo, grupo cancelado
    // En pausa, la persona ya está en su cita: ni la inasistencia ni los pasos de la cita nueva vienen al caso; taparían qué
    // documento cargar hoy (auditoría 2026-12-29, B2-02)
    if (citaNueva && !s.cotejo_pausa) {
      // Sin pago, el aviso ya trae sus pasos; no se repiten abajo
      if (s.cita_motivo === 'sin_pago') sigue = '';
      else if (!pagada) sigue = { pasos: ['Si ya pagaste, lleva el comprobante de ese pago; si no, paga con los datos de abajo.', 'Reúne los originales de tus documentos, sin copias.', `Acude a tu cita nueva ${acudeEl} con tus documentos, tu comprobante y tu identificación oficial.`] };
      // Reabierta porque la inasistencia se registró por error: no se le dice que no se presentó
      if (!reabierta) cambio.push(s.cita_motivo === 'reprogramada'
        // La Secretaría la cambió antes de su día, a petición de la persona (auditoría C8, D2): no cuenta como inasistencia
        ? FormKit.aviso(el('div', { class: 'aviso', 'data-cita-reprogramada': '' }), { tono: 'neutro', titulo: `La Secretaría cambió tu cita del ${fechaCorta(s.cita_anterior)}`, texto: [`Tu cita nueva es el ${fechaLarga(s.cita_en, { hora: true })}.`, s.reprogramada_motivo ? `Motivo: ${APD.paraTi(s.reprogramada_motivo)}` : null].filter(Boolean) })
        : s.cita_motivo === 'sin_pago'
        ? FormKit.aviso(el('div', { class: 'aviso' }), { tono: 'advertencia', titulo: 'No presentaste tu comprobante de pago', texto: [`Tu cita nueva es el ${fechaLarga(s.cita_en, { hora: true })}.`, APD.tituloPasos()], pasos: [...(pagada ? pasosPagada.pasos.slice(0, 1) : ['Si ya pagaste, imprime el comprobante de ese pago: no pagues otra vez.', 'Si todavía no pagas, paga con los datos de abajo e imprime tu comprobante.']), `Acude a tu cita nueva ${acudeEl} con el comprobante y los originales de tus documentos.`] })
        : FormKit.aviso(el('div', { class: 'aviso' }), { tono: 'advertencia', titulo: `No te presentaste a tu cita del ${fechaCorta(s.cita_anterior)}`, texto: `Tu cita nueva es el ${fechaLarga(s.cita_en, { hora: true })}. Si tampoco te presentas, tu solicitud se cierra.` }));
    }
    /* En espera de grupo (P143, sesión de trabajo del 23/10/2026): la Secretaría asigna grupo en un plazo de 15 días
       (parámetro dias_alerta_espera), siempre que se reúna el cupo mínimo para abrirlo */
    if (s.estado === 'lista_para_curso' && c) {
      const plazo = APD.parametro(datos, 'dias_alerta_espera') || 15;
      sigue = { texto: 'Tu cotejo documental terminó.', pasos: [
        `La Secretaría te asigna un grupo del curso en un plazo de ${plazo} días, siempre que se reúnan al menos ${c.cupo_minimo} personas para abrirlo.`,
        `Te avisa las fechas y la hora: el curso es de lunes a viernes, de ${(APD.parametroTexto(datos, 'curso_hora_entrada') || '09:00').replace(/^0/, '')} a ${APD.parametroTexto(datos, 'curso_hora_salida') || '15:00'}.`,
        c.dias_duracion > 1 ? `Asistes al curso y, el día ${c.dias_duracion}, ${APD.diaFinal(c).toLowerCase()}.` : 'Asistes al curso y ese mismo día presentas el examen.'] };
      // Pago verificado y factura en proceso (decisión D5 de Liber, 13/12/2026): el grupo se asigna con la factura cargada
      // Sin repetir «la Secretaría» en dos pasos seguidos (Liber, 14/12/2026)
      if (!s.factura_id) sigue.pasos.splice(0, 1, 'La Secretaría emite la factura de tu pago; en cuanto esté, entras a la espera de grupo.', sigue.pasos[0].replace(/^La Secretaría te asigna/, 'Después te asigna'));
    }
    const ultimaIns = datos.inscripcion.filter((i) => i.solicitud_id === s.id).pop();
    // La persona espera el curso; el personal arma los grupos (decisión 2026-10-18; auditoría 2026-10-20, C5-02)
    if (s.estado === 'lista_para_curso' && ultimaIns && !ultimaIns.activa && /^Grupo cancelado/.test(ultimaIns.motivo_baja || '')) {
      cambio.push(FormKit.aviso(el('div', { class: 'aviso' }), { tono: 'advertencia', titulo: 'Tu grupo se canceló', texto: 'Sigues en espera de un curso con tu misma antigüedad.' }));
    }
    // Lo que la Secretaría corrigió o regresó (el correo ya no lo lleva)
    if (reabierta) cambio.push(FormKit.aviso(el('div', { class: 'aviso', 'data-reabierta': '' }), { tono: 'neutro', titulo: 'La Secretaría regresó tu solicitud a este paso', texto: `Motivo: ${APD.paraTi(reabierta.motivo)}` }));
    for (const [dato, rotulo] of [['adscripcion', 'Para quién trabajas'], ['estudios', 'Estudios']]) {
      const x = corregidos.filter((y) => y.dato === dato).pop();
      if (x) pares.push([rotulo, `${x.valor_nuevo} (corregido el ${fechaCorta(x.corregida_en)})`]);
    }
    const porInasistencia = APD.cerradaPorInasistencia(s);
    if (porInasistencia) {
      sigue = 'No te presentaste a tu cita de cotejo documental por segunda vez y tu solicitud se cerró. Puedes iniciar una solicitud nueva.';
    }
    // Se agotaron las oportunidades de corrección (ajustes del equipo, 25/10/2026): el motivo y una sola acción principal,
    // «Iniciar una solicitud nueva»
    const sinOportunidades = APD.cerradaSinOportunidades(s);
    if (sinOportunidades) {
      sigue = 'En la revisión de tu última corrección siguieron las observaciones y tu solicitud se cerró. Puedes iniciar una solicitud nueva de inmediato.';
      // Quien ya tuvo cita pudo haber pagado (auditoría 2026-12-29, B2-03); qué procede con ese pago está en P233
      if (APD.tuvoCita(datos, s)) sigue += ` Si ya pagaste, acude al ${lugar.nombre} con tu comprobante, ${APD.informes(datos)}.`;
    }
    // No era la persona en su cita (art. 36; auditoría C8, D4): la solicitud se concluyó y la cuenta queda bloqueada
    const noEra = s.estado === 'concluida_sin_atender' && s.motivo_cierre === APD.MOTIVO_NO_ES_LA_PERSONA;
    if (noEra) sigue = 'En tu cita de cotejo documental no se pudo confirmar tu identidad y tu solicitud se concluyó. Comunícate con la Secretaría para aclararlo.';

    if (sinOportunidades) {
      const faltaron = datos.documento.filter((d) => d.solicitud_id === s.id && d.vigente && d.estado === 'con_observacion' && d.observacion);
      if (faltaron.length) {
        cambio.push(FormKit.aviso(el('div', { class: 'aviso', 'data-falto-corregir': '' }), { tono: 'neutro', titulo: 'Lo que faltó corregir',
          texto: el('ul', { class: 'lista-obs' }, faltaron.map((d) => el('li', { texto: APD.observacionDe(req[d.requisito] || d.requisito, d.observacion) }))) }));
      }
    }
    if (s.estado === 'con_observaciones') {
      const obs = datos.documento.filter((d) => d.solicitud_id === s.id && d.vigente && d.estado === 'con_observacion' && d.observacion);
      // Regresó desde el cotejo (C 3.2): la cita con resultado «con_observaciones», posterior a la última revisión, como
      // lo deja la base (apd.cita; APD.observadaEnCotejo); la marca en_cotejo del documento queda como respaldo de la prueba
      const enCotejo = APD.observadaEnCotejo(datos, s) || obs.some((d) => d.en_cotejo);
      if (obs.length) {
        cambio.push(FormKit.aviso(el('div', { class: 'aviso' }), { tono: 'advertencia', titulo: enCotejo ? 'En tu cita de cotejo documental esto no coincidió con lo que cargaste' : 'Lo que debes corregir',
          texto: el('ul', { class: 'lista-obs' }, obs.map((d) => el('li', { texto: APD.observacionDe(req[d.requisito] || d.requisito, d.observacion) }))) }));
      }
      // Cuántas oportunidades le quedan para corregir, contando ésta (ajustes del equipo, 25/10/2026; lo del cotejo no cuenta)
      const oport = APD.oportunidades(datos, s);
      if (oport) cambio.push(el('p', { class: 'ficha-sigue', 'data-oportunidades': oport.ultima ? 'ultima' : oport.cotejo ? 'cotejo' : String(oport.quedan) }, [el('strong', { texto: oport.texto }), oport.detalle ? document.createTextNode(` ${oport.detalle}`) : null]));
      // El plazo con su fecha (auditoría 2026-10-18, D3): dias_habiles_correccion días hábiles después de recibir las
      // observaciones (P02, P199; decisión de Liber del 26/10/2026 de tomarlo como parámetro). Todavía no hay tarea que cierre
      // la solicitud al vencer (P23).
      const limite = APD.limiteCorreccion(datos, s);
      // El sistema falló su último día (P277): por qué cambió la fecha; la nueva va en el recuadro de abajo
      const ampliado = APD.ampliacionCorreccion(datos, s);
      if (ampliado) {
        cambio.push(FormKit.aviso(el('div', { class: 'aviso', 'data-plazo-ampliado': '' }), { tono: 'neutro', titulo: 'Se amplió tu plazo para corregir',
          texto: `El sistema falló el ${comoLista(ampliado.dias.map((x) => fechaCorta(x)))}, cuando vencía tu plazo. La fecha de arriba ya es la nueva.` }));
      }
      sigue = { texto: `Recibiste las observaciones el ${fechaCorta(s.estado_desde)}. Tienes ${APD.parametro(datos, 'dias_habiles_correccion') || 20} días hábiles para corregir: si no reenvías tu solicitud a tiempo, se cierra.`,
        pasos: APD.ESTADOS.con_observaciones.sigue.pasos };
      recuadro([['Corrige a más tardar el', fechaLarga(limite)]]);
    }
    // En revisión (D12): qué sigue, el plazo pendiente y, si es otra vuelta, qué corrigió
    if (s.estado === 'enviada') {
      const vueltas = datos.revision.filter((r) => r.solicitud_id === s.id).length;
      const corregidos = [...new Set(datos.documento.filter((d) => d.solicitud_id === s.id && !d.vigente && d.estado === 'con_observacion').map((d) => d.requisito))]
        .filter((k) => datos.documento.some((d) => d.solicitud_id === s.id && d.vigente && d.requisito === k))
        .map((k) => (req[k] || k).toLocaleLowerCase('es-MX'));
      if (vueltas) {
        const n = vueltas + 1;
        sigue = Object.assign({}, sigue, { texto: `${ORDINAL[n] || `${n}.ª`} revisión${corregidos.length ? `: corregiste ${comoLista(corregidos)}` : ''}.` });
      }
      // El plazo de la revisión (P02, P199): dias_habiles_revision días hábiles desde que la enviaste o la reenviaste. Va en
      // el paso 1, no en un párrafo aparte que repetía «la Secretaría la revisa» (Liber, 14/12/2026)
      const limiteRev = APD.limiteRevision(datos, s);
      // Con el plazo pasado no se promete una fecha que ya venció (auditoría 2026-12-29, C5-08)
      if (limiteRev < APD.hoy(datos)) cambio.push(FormKit.aviso(el('div', { class: 'aviso', 'data-revision-atrasada': '' }), { tono: 'neutro', titulo: 'La revisión va con retraso',
        texto: [`Debía terminar el ${fechaCorta(limiteRev)}. Tu solicitud sigue en trámite y no tienes que enviarla otra vez.`, `Si quieres saber cómo va, acude al ${lugar.nombre}, ${APD.informes(datos)}.`] }));
      sigue = Object.assign({}, sigue, { pasos: [limiteRev < APD.hoy(datos) ? 'La Secretaría termina de revisar que tus documentos estén completos y correctos.' : `La Secretaría revisa que tus documentos estén completos y correctos en un máximo de ${APD.parametro(datos, 'dias_habiles_revision') || 10} días hábiles: a más tardar el ${fechaCorta(limiteRev)}.`, ...sigue.pasos.slice(1)] });
    }

    const ins = datos.inscripcion.filter((i) => i.solicitud_id === s.id).pop();
    // El resultado del curso se muestra mientras es lo último que pasó; con la credencial entregada ya no aporta
    const emitida = s.estado === 'acreditada' ? datos.acreditacion.find((x) => x.solicitud_id === s.id) : null;
    if (ins && c && (['aprobada', 'no_acreditada', 'sin_derecho_examen'].includes(s.estado) || (emitida && !emitida.entregada_en && !emitida.cancelada_en))) {
      const dias = datos.asistencia.filter((a) => a.inscripcion_id === ins.id && a.asistio).length;
      pares.push(['Asistencia', `${dias} de ${c.dias_duracion} ${c.dias_duracion === 1 ? 'día' : 'días'} (mínimo ${c.dias_minimos_asistencia})`]);
      const ex = datos.examen.find((x) => x.inscripcion_id === ins.id);
      if (ex) pares.push(['Calificación', `${Number(ex.calificacion).toFixed(1)} (mínima ${Number(c.calificacion_minima).toFixed(1)})`]);
    }
    if (s.estado === 'acreditada') {
      const a = emitida;
      if (a) {
        // Lo que importa de una acreditación emitida: su número y su vigencia; va primero
        // Los mismos rótulos que en «Mis acreditaciones» (auditoría integral, textos: vocabulario)
        // Emisión y vencimiento ya están en su tarjeta, en «Mis acreditaciones» (D25): aquí sólo el número que las liga
        pares.unshift(['Número de acreditación', a.numero]);
        if (a.entregada_en) sigue = `Recogiste tu credencial el ${fechaCorta(a.entregada_en)}.`;
        else {
          const entrega = (datos.parametro.find((x) => x.clave === 'entrega_lugar') || {}).valor || '';
          // Se emite al aprobar, con la fecha del examen (29/12/2026): «hoy mismo» sólo ese día (auditoría integral, media)
          const hoyMismo = a.emitida_en >= APD.hoy(datos);
          sigue = { texto: hoyMismo ? 'Aprobaste el examen y tu acreditación ya se emitió.' : `Tu acreditación se emitió el ${fechaCorta(a.emitida_en)}; tu credencial te espera.`,
            pasos: [hoyMismo ? 'Recoge tu credencial hoy mismo, en la oficina del Vivero, antes de irte.' : 'Recógela en persona, con tu identificación oficial.', 'Ahí te toman la fotografía que lleva tu credencial.', 'Al recibirla, firmas el comprobante de recepción.'] };
          recuadro([['Dónde recogerla', ...lugarDato(datos, `Oficina del ${lugar.nombre}`)]], APD.limpia(entrega) ? el('p', { texto: APD.limpia(entrega) }) : el('p', { class: 'pendiente', texto: 'Pendiente: días y horario de entrega.' }));
        }
      }
    }
    // Aprobada sin acreditación: su institución de gobierno paga en parcialidades y todavía debe (decisión de Liber del
    // 29/12/2026). Con la renovada cancelada tampoco se emite.
    if (s.estado === 'aprobada') {
      sigue = APD.esperaLiquidacion(datos, s)
        ? { texto: 'Aprobaste el examen.', pasos: ['La Secretaría confirma que tu institución terminó de pagar el curso y ese día emite tu acreditación.', 'Recoges tu credencial en la oficina del Vivero. Aquí verás cuando ya puedas ir.'] }
        : 'Aprobaste el examen, pero la acreditación que renovabas se canceló: no se emite otra.';
    }
    if (s.estado === 'no_acreditada') sigue = 'No alcanzaste la calificación mínima. Para obtener la acreditación haces un trámite nuevo, con su pago.';
    if (s.estado === 'sin_derecho_examen') sigue = 'No alcanzaste la asistencia mínima. Para obtener la acreditación haces un trámite nuevo, con su pago.';
    // El motivo es un párrafo: va a todo el ancho, como aviso, después de los datos (auditoría 2026-10-17)
    // Cerrada sin atender (por inasistencia o por plazo), el motivo de la base ya lo dice el texto de arriba
    // Cerrada por oportunidades agotadas, el motivo sí se muestra (ajustes del equipo, 25/10/2026)
    const motivo = s.motivo_cierre && (s.estado !== 'concluida_sin_atender' || sinOportunidades || noEra) ? el('div', { class: 'aviso' }, [APD.icono('info'), el('div', { class: 'aviso-texto aviso-pila' }, [
      el('p', {}, [el('strong', { texto: s.estado === 'rechazada' ? 'Motivo del rechazo' : s.estado === 'cancelada' ? 'Motivo de la cancelación' : sinOportunidades ? 'Motivo del cierre' : 'Motivo' })]),
      el('p', { class: 'con-renglones', texto: APD.paraTi(s.motivo_cierre) })])]) : null;

    const acciones = [];
    if (s.estado === 'validada_en_linea' && s.cotejo_pausa && !vencida) {
      const pausa = s.cotejo_pausa;
      const faltan = pausa.docs.filter((k) => !datos.documento.some((d) => d.solicitud_id === s.id && d.vigente && d.requisito === k && APD.cargadoTras(d, pausa)));
      if (faltan.length) acciones.push(el('a', { class: 'btn btn-primario', href: `corregir.html?folio=${encodeURIComponent(s.folio)}`, texto: faltan.length === 1 ? 'Cargar el documento' : 'Cargar los documentos' }));
    }
    if (['borrador', 'con_observaciones'].includes(s.estado)) {
      // La acción que toca hacer en ese estado: botón principal (auditoría 2026-10-17)
      acciones.push(el('a', { class: 'btn btn-primario', href: `solicitud.html?folio=${encodeURIComponent(s.folio)}`, texto: s.estado === 'borrador' ? 'Continuar solicitud' : 'Corregir y reenviar' }));
    }
    // Cerrada por oportunidades agotadas y es su solicitud más reciente de esa acreditación: «Iniciar una solicitud nueva»,
    // si la puede pedir como nueva (ninguna regla de «una solicitud activa» lo impide: esta ya terminó)
    const op = sinOportunidades ? APD.opciones(datos, persona, [])[s.tipo_acreditacion] : null;
    if (op && op.disponible && op.modalidad === 'nueva' && APD.solicitudesDe(datos, persona).find((x) => x.tipo_acreditacion === s.tipo_acreditacion) === s) {
      acciones.push(el('a', { class: 'btn btn-primario', 'data-nueva-tras-cierre': '', href: `solicitud.html?tipo=${s.tipo_acreditacion}`, texto: 'Iniciar una solicitud nueva' }));
    }

    // Etiqueta por familia, con icono; la cita nueva y el cierre por inasistencia dicen lo que pasó
    const etiqueta = vencida ? estado('La pausa venció', 'marcha')
      : s.estado === 'validada_en_linea' && s.cotejo_pausa
        // Con lo que no coincidió ya cargado, la etiqueta no pide cargarlo otra vez
        ? (s.cotejo_pausa.docs.every((k) => datos.documento.some((d) => d.solicitud_id === s.id && d.vigente && d.requisito === k && APD.cargadoTras(d, s.cotejo_pausa)))
          ? estado('Cita en pausa: documento cargado', 'marcha') : estado('Cita en pausa: carga el documento', 'pend'))
      : s.estado === 'validada_en_linea' && s.cita_motivo ? estado('Acude a tu cita nueva', 'pend')
        : porInasistencia ? estado('Cerrada: no te presentaste', 'error')
          : noEra ? estado('Concluida: identidad sin confirmar', 'error')
          : s.estado === 'inscrita' && g && g.ins.examen_suspendido ? estado('Examen suspendido', 'pend')
          : s.estado === 'inscrita' && g && g.grupo && g.grupo.estado === 'en_integracion' ? estado('Grupo por confirmar', 'marcha')
          : APD.estadoSolicitud(s);
    return el('article', { class: 'ficha', 'data-folio': s.folio }, [
      el('div', { class: 'ficha-cabeza' }, [
        el('h4', { class: 'ficha-titulo', texto: `${APD.TIPOS[s.tipo_acreditacion]} · ${APD.MODALIDADES[s.modalidad].toLowerCase()}` }),
        etiqueta
      ]),
      folio,
      cita,
      cursoCaja,
      ...primero,
      ...cambio,
      sigue ? (typeof sigue === 'string' ? el('p', { class: 'ficha-sigue', texto: sigue }) : el('div', { class: 'ficha-sigue' }, APD.sigueEn(sigue))) : null,
      motivo,
      acciones.length ? el('div', { class: 'ficha-acciones' }, acciones) : null,
      ...extra,
      pares.length ? datosLista(pares) : null,
      // Los documentos del trámite (acuse, cita, factura, curso, resultado…; 13/12/2026), listos para imprimir o guardar
      s.enviada_en ? el('p', { class: 'ficha-documentos' }, [el('a', { class: 'btn-enlace', href: `documento.html?folio=${encodeURIComponent(s.folio)}` }, [APD.icono('archivo'), document.createTextNode('Documentos de esta solicitud')])]) : null
    ]);
  }

  /* En curso: las que todavía avanzan, y la acreditada cuya credencial no se ha recogido (aún hay un paso). Anteriores: las
     terminadas (cerradas, rechazadas, no acreditadas o con la credencial ya entregada). */
  function separaSolicitudes(datos, persona) {
    const sols = APD.solicitudesDe(datos, persona);
    const terminada = (s) => APD.FINALES.includes(s.estado)
      && !(s.estado === 'acreditada' && !((datos.acreditacion.find((a) => a.solicitud_id === s.id) || {}).entregada_en));
    return { enCurso: sols.filter((s) => !terminada(s)), anteriores: sols.filter(terminada) };
  }
  /* Las mismas tarjetas, para «Consulta de trámites» del personal (auditoría 2026-12-12, C1-01 y C1-02): la ventanilla le
     dice a la persona lo mismo que ella ve aquí, con sus acreditaciones y reposiciones. */
  global.APD_TRAMITES = {
    acreditaciones: (datos, persona) => {
      const op = APD.opciones(datos, persona, []);
      return APD.acreditacionesDe(datos, persona).slice()
        .sort((x, y) => Number(porRenovar(datos, y, op)) - Number(porRenovar(datos, x, op)))
        .map((a) => fichaAcreditacion(datos, a, op));
    },
    solicitudes: (datos, persona) => {
      const { enCurso, anteriores } = separaSolicitudes(datos, persona);
      return { enCurso: enCurso.map((s) => fichaSolicitud(datos, s, persona)), anteriores: anteriores.map((s) => fichaSolicitud(datos, s, persona)) };
    }
  };
  // Sólo en «Mis trámites»: en otras pantallas este archivo sólo presta sus tarjetas
  if (!document.querySelector('[data-acreditaciones]')) return;

  /* ----- Cancelar la solicitud en línea (auditoría C8, decisión D1 de Liber del 20/12/2026) -----
     Hasta antes de su cotejo documental la persona la cancela aquí, con su motivo y escribiendo CANCELAR (no se deshace).
     Después ya presentó su pago: lo pide a la Secretaría y la cancela el personal. Como la base (cancelar_tras_cotejo). */
  let dialogoCancelar = null;
  let cancelando = null;
  const FECHA_CITA = (s) => fechaLarga(s.cita_en, { hora: true });
  function cancelarEnLinea(datos, persona, enCurso) {
    const X = global.APD_EXCEPCIONES;
    if (!X) return;
    if (!dialogoCancelar) {
      dialogoCancelar = X.dialogo('cancelar-solicitud', {
        alAbrir(s) {
          cancelando = s;
          document.querySelector('[data-cancelar-titulo]').textContent = `¿Cancelar tu solicitud ${s.folio}?`;
          document.querySelector('[data-cancelar-consecuencias]').replaceChildren(...[
            'Tu trámite termina y la Secretaría deja de revisarlo.',
            s.estado === 'validada_en_linea' && s.cita_en ? `Se libera tu cita del ${FECHA_CITA(s)}.` : null,
            s.estado === 'validada_en_linea' ? 'Si ya pagaste los derechos, el pago queda con esta solicitud: no se usa en otra.' : null,
            'Puedes iniciar una solicitud nueva cuando quieras.'
          ].filter(Boolean).map((t) => el('li', { texto: t })));
        },
        enviar(d) {
          const s = cancelando;
          // Con la sesión cerrada en otra pestaña no se cancela nada (auditoría 2026-12-29, E1-15)
          const sesion = APD.sesionCambio('No se canceló nada: vuelve a entrar y hazlo otra vez.');
          if (sesion) return Promise.reject(sesion);
          const motivo = X.motivoPersona(d);
          return X.guardaComprobado({
            folio: s.folio,
            antes: (d1) => { const x = d1.solicitud.find((y) => y.folio === s.folio); return x && APD.CANCELA_PERSONA.includes(x.estado) ? null : 'tu solicitud ya cambió: recarga la página para verla como está'; },
            evento: () => ({ tipo: 'cancelar_solicitud', quien: 'persona', solicitante_id: persona.id, motivo }),
            comprueba: (d2) => ((d2.solicitud.find((y) => y.folio === s.folio) || {}).estado === 'cancelada' ? null : 'tu solicitud no se canceló: recarga la página para verla como está')
          }).catch((e) => Promise.reject(e && e.almacenamiento ? APD.noGuardo('No se canceló tu solicitud', 'tu cancelación', 'tú')
            : e && e.motivo ? APD.rechazo('No se canceló tu solicitud', `${e.motivo.charAt(0).toLocaleUpperCase('es-MX')}${e.motivo.slice(1)}.`) : e))
            .then(({ datos: d2 }) => {
              dialogoCancelar.dlg.close();
              sessionStorage.setItem('apd.tramites.cancelada', s.folio);
              location.reload();
              return d2;
            });
        }
      });
    }
    for (const s of enCurso) {
      const ficha = document.querySelector(`[data-solicitudes] article.ficha[data-folio="${CSS.escape(s.folio)}"]`);
      if (!ficha) continue;
      if (APD.CANCELA_PERSONA.includes(s.estado)) {
        const b = el('button', { type: 'button', class: 'btn btn-peligro-contorno', 'data-cancelar-solicitud': s.folio, texto: 'Cancelar esta solicitud' });
        b.addEventListener('click', () => dialogoCancelar.abre(s));
        ficha.append(el('p', { class: 'ficha-cancelar' }, [b]));
      } else if (!['aprobada', 'acreditada'].includes(s.estado)) {
        ficha.append(el('p', { class: 'ficha-cancelar texto-gris', texto: 'Ya pasaste tu cotejo documental: si quieres cancelar esta solicitud, pídelo a la Secretaría.' }));
      }
    }
    // Recién cancelada: lo dice arriba, con el correo que se le manda
    let folio = null;
    try { folio = sessionStorage.getItem('apd.tramites.cancelada'); sessionStorage.removeItem('apd.tramites.cancelada'); } catch (e) { folio = null; }
    const s = folio && datos.solicitud.find((x) => x.folio === folio && x.solicitante_id === persona.id && x.estado === 'cancelada');
    if (s) {
      const aviso = FormKit.aviso(el('div', { class: 'aviso', 'data-cancelada': '', tabindex: '-1' }), { tono: 'ok', titulo: `Cancelaste tu solicitud ${s.folio}`,
        texto: 'Puedes iniciar una solicitud nueva cuando quieras.' });
      document.querySelector('main .titulo-paso').after(aviso);
      if (global.APD_CORREO) global.APD_CORREO.muestra(aviso.parentNode, { clave: 'S9', caso: 'persona', a: APD_CORREO.de(persona), antes: aviso.nextSibling, datos: { folio: s.folio, fecha: fechaCorta(s.estado_desde) } });
      FormKit.enfoca(aviso);
    }
  }

  /* ----- Cancelar la reposición de la credencial (repaso de la auditoría C8, 23/12/2026) -----
     Hasta antes de recogerla. Se puede pedir otra después, por eso no pide escribir una palabra. Como la base
     (apd.reposicion_cambio): queda cancelada con su motivo. */
  function cancelarReposicion(datos, persona) {
    const A = global.APD_ARCHIVOS_PRUEBA;
    const lugar = (tono, titulo, texto) => {
      const previo = document.querySelector('[data-reposicion-cancelada]');
      if (previo) previo.remove();
      const aviso = FormKit.aviso(el('div', { class: 'aviso', 'data-reposicion-cancelada': '', tabindex: '-1' }), { tono, titulo, texto });
      document.querySelector('main .titulo-paso').after(aviso);
      FormKit.enfoca(aviso);
      return aviso;
    };
    for (const b of document.querySelectorAll('[data-acreditaciones] [data-cancelar-reposicion]')) {
      b.addEventListener('click', () => {
        const numero = b.dataset.cancelarReposicion;
        const r = APD.reposicionAbierta(datos, datos.acreditacion.find((x) => x.numero === numero)) || {};
        FormKit.confirma(b, { titulo: '¿Cancelar la reposición de tu credencial?',
          consecuencias: ['La Secretaría ya no te prepara otra credencial. Tu acreditación sigue vigente, con el mismo número.',
            r.estado === 'acta_aceptada' ? 'Si ya pagaste la cuota, no la canceles: acude por tu credencial.' : null,
            'Si después la necesitas, puedes pedir otra reposición.'].filter(Boolean),
          si: 'Sí, cancelar la reposición', no: 'No, seguir con ella' }).then((si) => {
          if (!si) return null;
          const sesion = APD.sesionCambio('No se canceló nada: vuelve a entrar y hazlo otra vez.');
          if (sesion) return lugar('error', sesion.titulo, el('p', {}, [document.createTextNode(`${sesion.texto} `), el('a', { href: sesion.enlace.href, texto: sesion.enlace.texto })]));
          const no = () => lugar('error', 'No se canceló la reposición', 'Tu reposición ya cambió o este navegador no permitió guardar. Recarga la página para verla como está.');
          const ev = A && A.guardaEventoAcreditacion({ numero, tipo: 'cancelar_reposicion', quien: 'persona', solicitante_id: persona.id, motivo: 'Cancelada por la persona en «Mis trámites».' });
          if (!ev) return no();
          return APD.cargar().then((d2) => {
            const r2 = APD.reposicionesDe(d2, d2.acreditacion.find((x) => x.numero === numero))[0] || {};
            if (r2.estado !== 'cancelada') { A.retiraEventoAcreditacion(ev.en); return no(); }
            try { sessionStorage.setItem('apd.tramites.reposicion_cancelada', numero); } catch (e) { /* sin aviso al recargar */ }
            location.reload();
            return null;
          });
        });
      });
    }
    let numero = null;
    try { numero = sessionStorage.getItem('apd.tramites.reposicion_cancelada'); sessionStorage.removeItem('apd.tramites.reposicion_cancelada'); } catch (e) { numero = null; }
    const a = numero && datos.acreditacion.find((x) => x.numero === numero && x.solicitante_id === persona.id);
    if (!a) return;
    const aviso = lugar('ok', 'Cancelaste la reposición de tu credencial', `Tu acreditación ${numero} sigue vigente. Si la necesitas, puedes pedir otra reposición.`);
    if (global.APD_CORREO) global.APD_CORREO.muestra(aviso.parentNode, { clave: 'A9', caso: 'cancelaste', a: APD_CORREO.de(persona), antes: aviso.nextSibling, datos: { tipo: APD.TIPOS[a.tipo_acreditacion].toLowerCase() } });
  }

  APD.cargar().then((datos) => {
    const persona = APD.requiereSesion(datos);
    if (!persona) return;
    APD.pintaSesion(document.querySelector('[data-sesion]'), persona);
    // Un enlace a una solicitud que no es suya o no existe se dice, igual en los dos casos (auditoría 2026-12-29, C7-05)
    const pedido = new URLSearchParams(global.location.search).get('folio');
    if (pedido && !datos.solicitud.some((s) => s.folio === pedido && s.solicitante_id === persona.id)) {
      global.APD_AVISOS.noEncontrado({ que: 'esa solicitud', folio: pedido, hacer: [['Ir a «Mis trámites»', 'tramites.html']] });
      return;
    }
    // datos ya trae lo enviado en este navegador durante la prueba (APD.cargar)
    const op = APD.opciones(datos, persona, []);

    const acs = APD.acreditacionesDe(datos, persona);
    const { actuales, pasadas } = ordenaAcreditaciones(datos, acs, op);
    document.querySelector('[data-acreditaciones]').replaceChildren(...(acs.length
      ? [...actuales.map((a) => fichaAcreditacion(datos, a, op)), pasadas.length ? el('details', { class: 'plegable' }, [
        el('summary', { class: 'plegable-titulo', texto: `Acreditaciones anteriores (${pasadas.length})` }),
        el('div', { class: 'plegable-cuerpo seccion' }, pasadas.map((a) => fichaAcreditacion(datos, a, op)))]) : null].filter(Boolean)
      : [el('p', { class: 'vacio', texto: 'Todavía no tienes acreditaciones.' })]));
    // Antes de empezar (sesión de trabajo del 23/10/2026): la de dictaminador pide la de poda durante al menos dos años
    // consecutivos; quien todavía no los tiene sabe desde cuándo podrá pedirla
    if (op.dictaminador.clave === 'dos_anios') {
      document.querySelector('[data-acreditaciones]').append(FormKit.aviso(el('div', { class: 'aviso' }),
        { tono: 'neutro', titulo: 'Acreditación de dictaminador técnico', texto: op.dictaminador.motivo }));
    }

    const { enCurso, anteriores } = separaSolicitudes(datos, persona);
    // Una sola acción principal: iniciar una solicitud nueva, si hay algo que se pueda pedir como nueva
    const puedeNueva = ['poda', 'dictaminador'].some((t) => op[t].disponible && op[t].modalidad === 'nueva');
    // Un solo texto para «sin solicitudes en curso», con la guía de cómo empezar si se puede (D14)
    document.querySelector('[data-solicitudes]').replaceChildren(...(enCurso.length
      ? enCurso.map((s) => fichaSolicitud(datos, s, persona))
      : [el('p', { class: 'vacio', texto: `No tienes solicitudes en curso.${puedeNueva ? '' : op.poda.clave === 'menor_de_edad' ? ` ${op.poda.motivo}` : ''}` })]));
    // Una sección vacía no se muestra: «Solicitudes en curso», si hay acreditaciones que ver; «Mis acreditaciones», si no hay
    // ninguna ni el aviso de la de dictaminador
    document.querySelector('#t-solicitudes').closest('section').hidden = !enCurso.length && acs.length > 0;
    document.querySelector('#t-acreditaciones').closest('section').hidden = !acs.length && op.dictaminador.clave !== 'dos_anios';
    document.querySelector('[data-anteriores-seccion]').hidden = !anteriores.length;
    document.querySelector('[data-anteriores]').replaceChildren(...anteriores.map((s) => fichaSolicitud(datos, s, persona)));

    cancelarEnLinea(datos, persona, enCurso);
    cancelarReposicion(datos, persona);

    // Con «Iniciar una solicitud nueva» en la solicitud cerrada por oportunidades agotadas, no se repite abajo (una sola
    // acción principal; ajustes del equipo, 25/10/2026)
    document.querySelector('[data-nueva]').hidden = !puedeNueva || Boolean(document.querySelector('[data-nueva-tras-cierre]'));
    /* Un solo botón principal por pantalla (auditoría 2026-10-20, C6-02 con P164; decisión 2 de Liber). Queda principal el
       primero en este orden y los demás pasan a secundarios: lo que toca hacer con una solicitud en curso (continuar,
       corregir y reenviar, cargar el documento), «Renovar» (la acreditación por renovar va primero en su lista) y, al
       final, «Iniciar una solicitud». Con la poda por vencer, «Renovar» es el principal (P164). */
    const principales = ['[data-solicitudes]', '[data-acreditaciones]', '[data-anteriores]', '[data-nueva]']
      .flatMap((s) => [...document.querySelectorAll(`${s} .btn-primario`)]).filter((b) => !b.closest('[hidden]'));
    for (const b of principales.slice(1)) b.classList.replace('btn-primario', 'btn-secundario');
    { const n = document.querySelector('[data-cargando]'); n.textContent = ''; n.hidden = true; }

    /* Si en otra pestaña se entró con otra cuenta (o se salió), esta lo dice al enterarse (evento storage o al volver a
       ella, APD.alCambiar) y deja de mostrar los trámites de antes, con el mismo texto que la solicitud y «Mi perfil»
       (auditoría 2026-10-20, C4-06: seguía con los trámites de la persona anterior y sus enlaces). */
    APD.alCambiar(() => {
      const r = APD.sesionCambio('Vuelve a entrar para ver tus trámites.');
      if (!r || document.querySelector('[data-sesion-cambio]')) return;
      const aviso = FormKit.aviso(el('div', { class: 'aviso', 'data-sesion-cambio': '' }), { tono: 'advertencia', titulo: r.titulo,
        texto: el('p', {}, [document.createTextNode(`${r.texto.replace(/ No se guardó nada, para no mezclar tus datos con los de otra persona\.$/, '')} `), el('a', { href: r.enlace.href, texto: r.enlace.texto })]) });
      for (const n of document.querySelectorAll('main > section, [data-nueva], [data-cargando], [data-sesion]')) n.hidden = true;
      document.querySelector('main .titulo-paso').after(aviso);
    });
  }).catch(() => {
    document.querySelector('[data-cargando]').textContent = 'No se pudo cargar tu información. Intenta de nuevo más tarde.';
  });
}(typeof window !== 'undefined' ? window : globalThis));
