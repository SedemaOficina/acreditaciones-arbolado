/* ventanilla.js · «Consulta de trámites» del personal de revisión y cotejo (sin registro asistido, decisión de Liber del
   26/10/2026)

   Busca a una persona por CURP, nombre, folio de solicitud o número de expediente, y muestra en qué va cada trámite y qué
   sigue con las mismas tarjetas de «Mis trámites» (de tú), para decírselo a la persona cuando pregunta en el Vivero o por
   otro medio. Es sólo una consulta: el personal no carga nada por la persona; ella corrige y
   envía en línea, con su propia cuenta. Era la ventanilla del registro asistido (25/10/2026), sin las cuentas asistidas,
   los avisos por teléfono ni la captura por el personal. ?persona=<id> abre con la ficha de esa persona; la búsqueda no
   va en la dirección (F2-02). Lee los datos ficticios; en la etapa 3 los da la API del personal. */
(function () {
  'use strict';
  const { el } = APD;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const form = document.getElementById('buscar-persona');
  form.addEventListener('submit', (e) => { e.preventDefault(); e.stopImmediatePropagation(); }, true);
  FormKit.iniciar(form, {});
  const entrada = document.getElementById('buscar');
  const norm = APD.normalizaBusqueda;

  function coincide(datos, p, q) {
    if (!q) return false;
    const folios = datos.solicitud.filter((s) => s.solicitante_id === p.id).map((s) => s.folio);
    const campos = [APD.nombreCompleto(p), p.curp, p.numero_expediente, ...folios].map(norm);
    return campos.some((c) => c && c.includes(q));
  }
  /* Cuántas se muestran a la vez: con más, se dice cuántas coinciden y cómo afinar (auditoría 2026-12-12, C1-03: se
     cortaba en 10 y decía «10 personas encontradas» con 98) */
  const MAXIMO = 10;
  function buscar(datos) {
    const q = norm(entrada.value);
    const lista = $('[data-resultados]');
    if (q.length < 3) { APD.escribe($('[data-cuenta]'), 'Escriba al menos 3 caracteres para buscar.'); lista.hidden = true; lista.replaceChildren(); return []; }
    const todas = datos.solicitante.filter((p) => coincide(datos, p, q));
    const halladas = todas.slice(0, MAXIMO);
    APD.escribe($('[data-cuenta]'), !todas.length ? 'Nadie coincide con la búsqueda. Revise lo que escribió.'
      : todas.length > MAXIMO ? `${todas.length} personas coinciden; se muestran las primeras ${MAXIMO}. Escriba la CURP, el folio o más letras del nombre para encontrarla.`
        : `${APD.plural(todas.length, 'persona encontrada', 'personas encontradas')}.`);
    lista.replaceChildren(...halladas.map((p) => {
      const b = el('button', { type: 'button', class: 'btn btn-secundario' }, [document.createTextNode('Ver su trámite'), el('span', { class: 'solo-lector', texto: `: ${APD.nombreCompleto(p)}` })]);
      b.addEventListener('click', () => ficha(datos, p, true));
      // El folio y el estado de su solicitud más reciente, para distinguir entre personas con el mismo nombre (C1-03)
      const s = APD.solicitudesDe(datos, p)[0];
      return el('li', { class: 'ficha' }, [
        el('div', { class: 'ficha-cabeza' }, [el('h3', { class: 'ficha-titulo', texto: APD.nombreCompleto(p) }), cuentaDe(p)]),
        APD.lineaDatos([p.curp, s ? s.folio : 'Sin solicitudes', p.telefono ? `Teléfono ${APD.telefonoTexto(p.telefono)}` : null]),
        s ? el('p', {}, [document.createTextNode('Su solicitud más reciente: '), APD.estadoSolicitud(s, true)]) : null,
        el('div', { class: 'ficha-acciones' }, [b])
      ]);
    }));
    lista.hidden = !halladas.length;
    return halladas;
  }
  /* Qué cuenta tiene: en línea, bloqueada o del registro anterior sin activar */
  function cuentaDe(p) {
    if (p.estado === 'sin_activar') return APD.estado('Registro anterior · sin cuenta en línea', 'cerrado');
    if (p.estado === 'bloqueada') return APD.estado('Cuenta bloqueada', 'error');
    return APD.estado('Cuenta en línea', 'ok');
  }

  /* ----- Lo que la persona ve en «Mis trámites» (auditoría 2026-12-12, C1-01, C1-02 y C1-04) -----
     Las tarjetas son las mismas de «Mis trámites» (APD_TRAMITES, tramites.js): sus acreditaciones (vigencia, renovación,
     cancelación y reposición) y sus solicitudes, con «qué sigue» escrito para ella. Antes la ventanilla armaba su propio
     texto con el estado de la solicitud y mandaba, por ejemplo, a recoger una credencial ya entregada. Los botones y
     enlaces de la persona (corregir, renovar, pedir la reposición) se quitan: los usa ella con su cuenta. */
  function paraElPersonal(tarjeta) {
    for (const n of tarjeta.querySelectorAll('.ficha-acciones, a.btn, a.btn-enlace, button, [data-nueva-tras-cierre]')) n.remove();
    return tarjeta;
  }
  // Los mismos bloques y en el mismo orden que «Mis trámites»: lo que avanza, lo que ya tiene y lo que terminó
  function grupo(titulo, tarjetas, vacio) {
    return el('section', { class: 'seccion' }, [
      el('h3', { class: 'titulo-bloque', texto: titulo }),
      el('div', { class: 'seccion' }, tarjetas.length ? tarjetas.map(paraElPersonal) : [el('p', { class: 'vacio', texto: vacio })])
    ]);
  }
  function ficha(datos, p, enfoca) {
    const caja = $('[data-ficha]');
    $('[data-ficha-nombre]').textContent = APD.nombreCompleto(p);
    $('[data-ficha-datos]').replaceChildren(el('p', {}, [cuentaDe(p)]), APD.datosLista([
      ['CURP', p.curp], ['Teléfono', APD.telefonoTexto(p.telefono)], ['Correo electrónico', p.correo || ''],
      ['Expediente', p.numero_expediente || '']
    ]));
    const sols = APD_TRAMITES.solicitudes(datos, p);
    $('[data-ficha-tramites]').replaceChildren(
      grupo('Solicitudes en curso', sols.enCurso, 'No tiene solicitudes en curso.'),
      grupo('Acreditaciones', APD_TRAMITES.acreditaciones(datos, p), 'No tiene acreditaciones.'),
      ...(sols.anteriores.length ? [grupo('Solicitudes anteriores', sols.anteriores, '')] : []));
    accionesDelPersonal(datos, p, sols);
    pintaCorreccion(datos, p);
    caja.hidden = false;
    // La persona abierta queda en la dirección (?persona=, un identificador interno, no un dato personal): con «Atrás» o al
    // recargar sigue abierta (C4-02)
    const url = new URL(location.href);
    if (url.searchParams.get('persona') !== p.id) { url.searchParams.set('persona', p.id); history.replaceState(null, '', url); }
    // Después de cancelar, reprogramar, reabrir o desbloquear, el foco va al aviso que lo dice (FRM-40); si no, a la persona
    if (enfoca) { const h = $('[data-ficha] [data-excepcion-hecha]') || $('[data-ficha-nombre]'); h.tabIndex = -1; FormKit.enfoca(h); }
  }

  /* ----- Excepciones del trámite (auditoría C8, decisiones D1-D4 de Liber del 20/12/2026) -----
     Debajo de cada solicitud en curso, lo que el personal hace a petición de la persona o por causa. C8-A: cancelar la
     solicitud, en cualquier estado abierto, con causa, motivo y escribiendo CANCELAR. Lo hacen revisión y cotejo documental,
     la Dirección (directivo) y la administración. */
  const PERFIL = APD_PERSONAL.perfilDePrueba();
  const ATIENDEN = ['revision_cotejo', 'directivo', 'administracion'];
  const X = typeof APD_EXCEPCIONES !== 'undefined' ? APD_EXCEPCIONES : null;
  const quien = APD_PERSONAL.quienEs ? APD_PERSONAL.quienEs(PERFIL) : APD_PERSONAL.REVISORA;
  let cancelando = null;
  let hecho = null;
  const dCancelar = X && X.dialogo('cancelar-personal', {
    alAbrir(datos, p, s) {
      cancelando = { p, s };
      $('[data-cancelar-titulo]').textContent = `¿Cancelar la solicitud ${s.folio} de ${APD.nombreCompleto(p)}?`;
      const cita = s.estado === 'validada_en_linea' && s.cita_en ? `El trámite termina y se cierra su cita del ${APD.fechaLarga(s.cita_en, { hora: true })}.` : 'El trámite termina.';
      $('[data-cancelar-consecuencias]').replaceChildren(...[cita,
        s.estado === 'inscrita' ? 'Sale de su grupo y su lugar queda libre.' : null,
        'La persona recibe un aviso por correo, ve el motivo en «Mis trámites» y puede iniciar una solicitud nueva.'].filter(Boolean).map((t) => el('li', { texto: t })));
      $('[data-ya-pago]').hidden = !X.yaPago(s);
    },
    enviar(d) {
      const { p, s } = cancelando;
      const motivo = X.motivoPersonal(d);
      return X.guardaComprobado({
        folio: s.folio,
        antes: (d1) => { const x = d1.solicitud.find((y) => y.folio === s.folio); return x && !APD.FINALES.includes(x.estado) && x.estado !== 'aprobada' ? (APD.perfilesCancelanSolicitud(d1).includes(PERFIL) ? null : 'con su perfil no se cancelan solicitudes') : 'la solicitud ya cambió: recargue la página para verla como está'; },
        evento: () => ({ tipo: 'cancelar_solicitud', quien: 'personal', motivo, perfil: PERFIL, por: quien.usuario }),
        comprueba: (d2) => ((d2.solicitud.find((y) => y.folio === s.folio) || {}).estado === 'cancelada' ? null : 'la solicitud no se canceló: recargue la página para verla como está')
      }).catch((e) => Promise.reject(e && e.almacenamiento ? APD.noGuardo('No se canceló la solicitud', 'la cancelación', 'usted')
        : e && e.motivo ? APD.rechazo('No se canceló la solicitud', `${e.motivo.charAt(0).toLocaleUpperCase('es-MX')}${e.motivo.slice(1)}.`) : e))
        .then(({ datos: d2 }) => {
          hecho = { tipo: 'cancelada', folio: s.folio };
          dCancelar.dlg.close();
          const p2 = d2.solicitante.find((x) => x.id === p.id) || p;
          ficha(d2, p2, true);
        });
    }
  });
  /* C8-B · Reprogramar la cita (decisión D2): antes de su día, a petición de la persona, hasta reprogramaciones_cita veces
     por solicitud, con motivo; la anterior queda «reprogramada» y no cuenta como inasistencia. Fecha y hora como en el
     cotejo documental, con los lugares de cada horario (P.pintaCargaCitas lee «vivo», que se pone al día al abrir). */
  const isoDe = (dma) => (window.FORMKIT_VALIDACIONES && FORMKIT_VALIDACIONES.isoDeDma(dma)) || dma;
  const vivo = {};
  let reprogramando = null;
  let cargaPintada = false;
  const veces = (datos, s) => (datos.cita || []).filter((c) => c.solicitud_id === s.id && c.resultado === 'reprogramada').length;
  const tope = (datos) => APD.parametro(datos, 'reprogramaciones_cita') ?? 1;
  /* ¿Se puede reprogramar? 'si', 'agotada' (ya se usó) o null (no aplica: sin cita por atender antes de su día, o no se permite reprogramar) */
  function sePuedeReprogramar(datos, s) {
    if (s.estado !== 'validada_en_linea' || s.cotejo_pausa || !tope(datos)) return null;
    const hoy = APD.hoy(datos);
    const pendiente = (datos.cita || []).some((c) => c.solicitud_id === s.id && c.resultado === 'pendiente' && APD.diaDe(c.programada_en) > hoy);
    if (!pendiente) return null;
    return veces(datos, s) >= tope(datos) ? 'agotada' : 'si';
  }
  const dReprogramar = X && X.dialogo('reprogramar', {
    alAbrir(datos, p, s) {
      reprogramando = { p, s };
      for (const k of Object.keys(vivo)) delete vivo[k];
      Object.assign(vivo, datos);
      $('[data-reprogramar-titulo]').textContent = `Reprogramar la cita de ${APD.nombreCompleto(p)}`;
      $('[data-reprogramar-ayuda]').textContent = `Su cita es el ${APD.fechaLarga(s.cita_en, { hora: true })}. Se reprograma ${tope(datos) === 1 ? 'una sola vez' : `hasta ${tope(datos)} veces`} y no cuenta como inasistencia.`;
      const plazo = APD.plazoCita(datos);
      const f = dReprogramar.form.querySelector('[data-campo="cita_fecha"]');
      f.dataset.min = plazo.desde;
      f.dataset.max = plazo.hasta;
      dReprogramar.form.querySelector('[data-cita-desde]').textContent = APD.fechaCorta(plazo.desde);
      dReprogramar.form.querySelector('[data-cita-hasta]').textContent = APD.fechaCorta(plazo.hasta);
      if (!cargaPintada) { APD_PERSONAL.pintaCargaCitas(vivo, dReprogramar.form.querySelector('[data-carga-cita]'), dReprogramar.form); cargaPintada = true; }
    },
    enviar(d) {
      const { p, s } = reprogramando;
      const fecha = isoDe(d.cita_fecha);
      const finDeSemana = APD_PERSONAL.motivoDiaCita(fecha);
      if (finDeSemana) return Promise.reject({ errores: [{ campo: 'cita_fecha', mensaje: finDeSemana }] });
      const motivo = String(d.motivo || '').trim();
      return X.guardaComprobado({
        folio: s.folio,
        antes: (d1) => {
          const x = d1.solicitud.find((y) => y.folio === s.folio);
          if (!x || sePuedeReprogramar(d1, x) !== 'si') return 'la cita ya cambió: recargue la página para verla como está';
          return APD_PERSONAL.motivoHoraLlena(d1, fecha, d.cita_hora) ? 'ese horario ya se llenó: elija otro' : null;
        },
        evento: () => ({ tipo: 'reprogramar', fecha, hora: d.cita_hora, motivo, perfil: PERFIL, por: quien.usuario }),
        comprueba: (d2) => ((d2.solicitud.find((y) => y.folio === s.folio) || {}).cita_motivo === 'reprogramada' ? null : 'la cita no se reprogramó: revise la fecha y la hora, o recargue la página')
      }).catch((e) => Promise.reject(e && e.almacenamiento ? APD.noGuardo('No se reprogramó la cita', 'la cita nueva', 'usted')
        : e && e.motivo ? APD.rechazo('No se reprogramó la cita', `${e.motivo.charAt(0).toLocaleUpperCase('es-MX')}${e.motivo.slice(1)}.`) : e))
        .then(({ datos: d2 }) => {
          hecho = { tipo: 'reprogramada', folio: s.folio };
          dReprogramar.dlg.close();
          const p2 = d2.solicitante.find((x) => x.id === p.id) || p;
          ficha(d2, p2, true);
        });
    }
  });
  if (dReprogramar) APD_PERSONAL.vigilaDiaCita(dReprogramar.form);

  /* C8-C · Reabrir una solicitud cerrada por un error del personal (decisión D3): la Dirección o la administración, dentro
     de los días hábiles del plazo, con origen y motivo; regresa al paso en que estaba (APD.destinoReapertura). Si regresa a
     la cita de cotejo documental, con una cita nueva (fecha y hora como al reprogramar). */
  const mensajeGuardado = (titulo, que) => (e) => Promise.reject(e && e.almacenamiento ? APD.noGuardo(titulo, que, 'usted')
    : e && e.motivo ? APD.rechazo(titulo, `${e.motivo.charAt(0).toLocaleUpperCase('es-MX')}${e.motivo.slice(1)}.`) : e);
  const sePuedeReabrir = (datos, s) => APD.reabre(datos, PERFIL) && Boolean(APD.destinoReapertura(s)) && APD.hoy(datos) <= APD.limiteReabrir(datos, s.estado_desde);
  const examenDe = (datos, s) => {
    const ins = (datos.inscripcion || []).find((i) => i.solicitud_id === s.id && i.activa);
    return ins ? (datos.examen || []).find((e) => e.inscripcion_id === ins.id) : null;
  };
  const vivoReabrir = {};
  let reabriendo = null;
  let cargaReabrir = false;
  const dReabrir = X && X.dialogo('reabrir', {
    alAbrir(datos, p, s) {
      // El mismo diálogo regresa un cotejo documental concluido por error (caso 4, 23/12/2026): también con cita nueva
      const regresa = s.estado === 'lista_para_curso';
      reabriendo = { p, s, regresa, destino: regresa ? 'validada_en_linea' : APD.destinoReapertura(s) };
      const f = dReabrir.form;
      f.querySelector('[data-accion="enviar"]').textContent = regresa ? 'Regresar el cotejo documental' : 'Reabrir la solicitud';
      const conCita = reabriendo.destino === 'validada_en_linea';
      f.querySelector('[data-reabrir-titulo]').textContent = regresa ? `¿Regresar el cotejo documental de ${APD.nombreCompleto(p)}?` : `¿Reabrir la solicitud ${s.folio} de ${APD.nombreCompleto(p)}?`;
      f.querySelector('[data-reabrir-consecuencias]').replaceChildren(...[
        `Regresa a «${(APD.ESTADOS[reabriendo.destino] || {}).texto || reabriendo.destino}».`,
        conCita ? 'Se le da una cita nueva de cotejo documental.' : null,
        s.estado === 'concluida_sin_atender' && conCita && /No se presentó/.test(s.motivo_cierre || '') ? 'Su última inasistencia deja de contar.' : null,
        s.estado === 'sin_derecho_examen' ? 'Sale del grupo concluido y espera otro grupo.' : null,
        regresa ? `Conserva su lugar en la espera de grupo${s.factura_id ? ' y su factura' : ''}. Se inscribe cuando se concluya el cotejo documental nuevo.` : null,
        regresa ? 'Queda en «Datos corregidos» con su motivo, y la persona recibe un correo.' : `Queda en «Datos corregidos» con su motivo. Se reabre hasta el ${APD.fechaCorta(APD.limiteReabrir(datos, s.estado_desde))}.`
      ].filter(Boolean).map((t) => el('li', { texto: t })));
      f.querySelector('[data-reabrir-cita]').hidden = !conCita;
      if (conCita) {
        for (const k of Object.keys(vivoReabrir)) delete vivoReabrir[k];
        Object.assign(vivoReabrir, datos);
        const plazo = APD.plazoCita(datos);
        const campo = f.querySelector('[data-campo="nueva_fecha"]');
        campo.dataset.min = plazo.desde;
        campo.dataset.max = plazo.hasta;
        f.querySelector('[data-cita-desde]').textContent = APD.fechaCorta(plazo.desde);
        f.querySelector('[data-cita-hasta]').textContent = APD.fechaCorta(plazo.hasta);
        if (!cargaReabrir) { APD_PERSONAL.pintaCargaCitas(vivoReabrir, f.querySelector('[data-carga-cita]'), f, { fecha: 'nueva_fecha', hora: 'nueva_hora' }); cargaReabrir = true; }
      }
    },
    enviar(d) {
      const { p, s, destino, regresa } = reabriendo;
      const conCita = destino === 'validada_en_linea';
      const fecha = conCita ? isoDe(d.nueva_fecha) : null;
      const finDeSemana = conCita ? APD_PERSONAL.motivoDiaCita(fecha) : null;
      if (finDeSemana) return Promise.reject({ errores: [{ campo: 'nueva_fecha', mensaje: finDeSemana }] });
      return X.guardaComprobado({
        folio: s.folio,
        antes: (d1) => {
          const x = d1.solicitud.find((y) => y.folio === s.folio);
          if (regresa) {
            if (!x || x.estado !== 'lista_para_curso') return 'la solicitud ya cambió o ya tiene grupo: recargue la página para verla como está';
          } else if (!x || !sePuedeReabrir(d1, x)) return 'la solicitud ya cambió o pasó el plazo: recargue la página para verla como está';
          if (d1.solicitud.some((o) => o.id !== x.id && o.solicitante_id === x.solicitante_id && o.tipo_acreditacion === x.tipo_acreditacion && !APD.FINALES.includes(o.estado) && o.estado !== 'aprobada')) {
            return 'la persona ya inició otra solicitud de esa acreditación: siga con ésa';
          }
          return conCita && APD_PERSONAL.motivoHoraLlena(d1, fecha, d.nueva_hora) ? 'ese horario ya se llenó: elija otro' : null;
        },
        evento: () => ({ tipo: regresa ? 'regresar_cotejo' : 'reabrir', motivo: String(d.motivo || '').trim(), origen: d.origen, fecha, hora: conCita ? d.nueva_hora : null, perfil: PERFIL, por: quien.usuario }),
        comprueba: (d2) => ((d2.solicitud.find((y) => y.folio === s.folio) || {}).estado === destino ? null : regresa ? 'el cotejo documental no se regresó: recargue la página para verlo como está' : 'la solicitud no se reabrió: recargue la página para verla como está')
      }).catch(mensajeGuardado(regresa ? 'No se regresó el cotejo documental' : 'No se reabrió la solicitud', regresa ? 'el cambio' : 'la reapertura'))
        .then(({ datos: d2 }) => {
          hecho = { tipo: 'reabierta', folio: s.folio, regresa };
          dReabrir.dlg.close();
          ficha(d2, d2.solicitante.find((x) => x.id === p.id) || p, true);
        });
    }
  });
  if (dReabrir) APD_PERSONAL.vigilaDiaCita(dReabrir.form, 'nueva_fecha');

  /* C8-D · Desbloquear la cuenta (decisión D4): la Dirección o la administración, con motivo */
  let desbloqueando = null;
  const dDesbloquear = X && X.dialogo('desbloquear', {
    alAbrir(datos, p, s) {
      desbloqueando = { p, s };
      dDesbloquear.form.querySelector('[data-desbloquear-titulo]').textContent = `¿Desbloquear la cuenta de ${APD.nombreCompleto(p)}?`;
    },
    enviar(d) {
      const { p, s } = desbloqueando;
      return X.guardaComprobado({
        folio: s.folio,
        antes: (d1) => ((d1.solicitante.find((x) => x.id === p.id) || {}).bloqueo_motivo === 'identidad' ? null : 'la cuenta ya cambió: recargue la página'),
        evento: () => ({ tipo: 'desbloquear', motivo: String(d.motivo || '').trim(), perfil: PERFIL, por: quien.usuario }),
        comprueba: (d2) => ((d2.solicitante.find((x) => x.id === p.id) || {}).bloqueo_motivo ? 'la cuenta no se desbloqueó: recargue la página' : null)
      }).catch(mensajeGuardado('No se desbloqueó la cuenta', 'el desbloqueo'))
        .then(({ datos: d2 }) => {
          hecho = { tipo: 'desbloqueada', folio: s.folio };
          dDesbloquear.dlg.close();
          ficha(d2, d2.solicitante.find((x) => x.id === p.id) || p, true);
        });
    }
  });

  function accionesDelPersonal(datos, p, sols) {
    // El aviso de lo que se acaba de hacer, con el correo que se le manda a la persona
    const previo = $('[data-ficha] [data-excepcion-hecha]');
    if (previo) previo.remove();
    const correoPrevio = $('[data-ficha] > [data-correo]');
    if (correoPrevio) correoPrevio.remove();
    if (hecho) {
      const s = datos.solicitud.find((x) => x.folio === hecho.folio);
      if (s && hecho.tipo === 'cancelada' && s.estado === 'cancelada') {
        const aviso = FormKit.aviso(el('div', { class: 'aviso', 'data-excepcion-hecha': '' }), { tono: 'ok', titulo: `Se canceló la solicitud ${s.folio}`, texto: `Motivo: ${s.motivo_cierre}` });
        $('[data-ficha-datos]').before(aviso);
        if (typeof APD_CORREO !== 'undefined') APD_CORREO.muestra($('[data-ficha]'), { clave: 'S9', caso: 'personal', para: 'personal', a: APD_CORREO.de(p), antes: $('[data-ficha-datos]'),
          datos: { folio: s.folio, fecha: APD.fechaCorta(s.estado_desde) } });
      }
      if (s && hecho.tipo === 'reprogramada' && s.cita_motivo === 'reprogramada') {
        const aviso = FormKit.aviso(el('div', { class: 'aviso', 'data-excepcion-hecha': '' }), { tono: 'ok', titulo: `Se reprogramó la cita de ${s.folio}`, texto: [`Cita nueva: ${APD.fechaLarga(s.cita_en, { hora: true })}.`, `Motivo: ${s.reprogramada_motivo}`] });
        $('[data-ficha-datos]').before(aviso);
        if (typeof APD_CORREO !== 'undefined') APD_CORREO.muestra($('[data-ficha]'), { clave: 'T5', para: 'personal', a: APD_CORREO.de(p), antes: $('[data-ficha-datos]'),
          datos: { folio: s.folio, cita: APD.fechaLarga(s.cita_en, { hora: true }), anterior: APD.fechaCorta(s.cita_anterior), sede: APD.sede(datos).nombre } });
      }
      if (s && hecho.tipo === 'reabierta' && !APD.FINALES.includes(s.estado)) {
        const conCita = s.estado === 'validada_en_linea';
        $('[data-ficha-datos]').before(FormKit.aviso(el('div', { class: 'aviso', 'data-excepcion-hecha': '' }), { tono: 'ok', titulo: hecho.regresa ? `Se regresó el cotejo documental de ${s.folio}` : `Se reabrió la solicitud ${s.folio}`,
          texto: [`Regresó a «${(APD.ESTADOS[s.estado] || {}).texto || s.estado}».`, conCita ? `Cita nueva: ${APD.fechaLarga(s.cita_en, { hora: true })}.` : null, `Motivo: ${s.reabierta_motivo}`].filter(Boolean) }));
        if (typeof APD_CORREO !== 'undefined') APD_CORREO.muestra($('[data-ficha]'), { clave: 'S10', caso: hecho.regresa ? 'cotejo' : 'reabierta', para: 'personal', a: APD_CORREO.de(p), antes: $('[data-ficha-datos]'),
          datos: { folio: s.folio, cita: conCita ? APD.fechaLarga(s.cita_en, { hora: true }) : '', sede: APD.sede(datos).nombre } });
      }
      if (s && hecho.tipo === 'desbloqueada' && p.estado === 'activa') {
        $('[data-ficha-datos]').before(FormKit.aviso(el('div', { class: 'aviso', 'data-excepcion-hecha': '' }), { tono: 'ok', titulo: 'Se desbloqueó la cuenta', texto: `Motivo: ${p.desbloqueo_motivo}` }));
        if (typeof APD_CORREO !== 'undefined') APD_CORREO.muestra($('[data-ficha]'), { clave: 'C7', para: 'personal', a: APD_CORREO.de(p), antes: $('[data-ficha-datos]') });
      }
      hecho = null;
    }
    // Lo de la Dirección y la administración (C8-C y C8-D): reabrir y desbloquear la cuenta
    const previaCuenta = $('[data-ficha] [data-cuenta-excepciones]');
    if (previaCuenta) previaCuenta.remove();
    if (X && APD.reabre(datos, PERFIL)) {
      const tarjetaDe = (s) => [...sols.enCurso, ...sols.anteriores].find((t) => t.dataset.folio === s.folio);
      for (const s of APD.solicitudesDe(datos, p)) {
        const tarjeta = tarjetaDe(s);
        if (!tarjeta) continue;
        const botones = [];
        if (APD.REABRIBLES.includes(s.estado) && sePuedeReabrir(datos, s)) {
          const b = el('button', { type: 'button', class: 'btn btn-secundario', 'data-reabrir': s.folio, texto: 'Reabrir la solicitud' });
          b.addEventListener('click', () => dReabrir.abre(datos, p, s));
          botones.push(b);
        }
        // Un cotejo documental concluido por error, antes de tener grupo (caso 4, 23/12/2026)
        if (s.estado === 'lista_para_curso') {
          const b = el('button', { type: 'button', class: 'btn btn-secundario', 'data-regresar-cotejo': s.folio, texto: 'Regresar el cotejo documental' });
          b.addEventListener('click', () => dReabrir.abre(datos, p, s));
          botones.push(b);
        }
        // La calificación no se escribe a mano (decisión de Liber del 20/12/2026): la recalcula el examen en línea
        if (['aprobada', 'no_acreditada'].includes(s.estado) && examenDe(datos, s) && !tarjeta.querySelector('[data-calificacion-recalculo]')) {
          tarjeta.append(el('p', { class: 'ayuda', 'data-calificacion-recalculo': s.folio,
            texto: 'La calificación no se escribe a mano. Si una pregunta del examen tenía mal la respuesta correcta, el examen en línea la recalcula con las respuestas guardadas.' }));
        }
        if (botones.length && APD.FINALES.concat(['aprobada']).includes(s.estado)) tarjeta.append(el('div', { class: 'ficha-excepciones', 'data-excepciones': s.folio }, botones));
        else if (botones.length) (tarjeta.querySelector('[data-excepciones]') || tarjeta.appendChild(el('div', { class: 'ficha-excepciones', 'data-excepciones': s.folio }))).prepend(...botones);
      }
      if (p.bloqueo_motivo === 'identidad') {
        const s = APD.solicitudesDe(datos, p).find((x) => x.motivo_cierre === APD.MOTIVO_NO_ES_LA_PERSONA) || APD.solicitudesDe(datos, p)[0];
        if (s) {
          const b = el('button', { type: 'button', class: 'btn btn-secundario', 'data-desbloquear': p.id, texto: 'Desbloquear la cuenta' });
          b.addEventListener('click', () => dDesbloquear.abre(datos, p, s));
          $('[data-ficha-datos]').append(el('div', { class: 'ficha-excepciones', 'data-cuenta-excepciones': '' }, [el('p', { class: 'ayuda', texto: 'Cuenta bloqueada: en su cita de cotejo documental no era la persona.' }), b]));
        }
      }
    }
    if (!X || !ATIENDEN.includes(PERFIL)) return;
    for (const s of APD.solicitudesDe(datos, p)) {
      if (APD.FINALES.includes(s.estado) || ['aprobada'].includes(s.estado)) continue;
      const tarjeta = sols.enCurso.find((t) => t.dataset.folio === s.folio);
      if (!tarjeta) continue;
      const b = el('button', { type: 'button', class: 'btn btn-peligro-contorno', 'data-cancelar-solicitud': s.folio, texto: 'Cancelar la solicitud' });
      b.addEventListener('click', () => dCancelar.abre(datos, p, s));
      const hijos = [];
      const repro = dReprogramar ? sePuedeReprogramar(datos, s) : null;
      if (repro === 'si') {
        const r = el('button', { type: 'button', class: 'btn btn-secundario', 'data-reprogramar': s.folio, texto: 'Reprogramar la cita' });
        r.addEventListener('click', () => dReprogramar.abre(datos, p, s));
        hijos.push(r);
      } else if (repro === 'agotada') {
        hijos.push(el('p', { class: 'ayuda', 'data-reprogramada-ya': s.folio, texto: tope(datos) === 1 ? 'La cita ya se reprogramó una vez: si no se presenta, se registra la inasistencia.' : `La cita ya se reprogramó ${tope(datos)} veces: si no se presenta, se registra la inasistencia.` }));
      }
      hijos.push(b);
      const caja = tarjeta.querySelector('[data-excepciones]');
      if (caja) caja.append(...hijos);
      else tarjeta.append(el('div', { class: 'ficha-excepciones', 'data-excepciones': s.folio }, hijos));
    }
  }

  /* ----- «Corregir un dato» (D1-D3 de Liber del 20/12/2026; maqueta aprobada el 21/12/2026, bloque 2) -----
     Debajo de los datos de la persona: el botón (para perfiles_corrigen_datos) y el historial «Datos corregidos»
     (apd.correccion). El formulario sustituye la ficha y la búsqueda; al guardar, el resultado con el correo C8. Desde la
     cita de cotejo documental (?corregir=1&cita=FOLIO) abre directo y regresa a la cita. */
  const AR = typeof APD_ARCHIVOS_PRUEBA !== 'undefined' ? APD_ARCHIVOS_PRUEBA : null;
  const tarjetaBuscar = document.querySelector('section[aria-labelledby="t-ventanilla"]');
  const secCorregir = $('[data-corregir]');
  const secCorregido = $('[data-corregido]');
  const formCorregir = document.getElementById('corregir-dato');
  const desdeCita = new URLSearchParams(location.search).get('cita') || '';
  const PEDIDA = { cita: 'en su cita de cotejo documental', soporte: 'por soporte', sede: 'en la oficina, con su identificación oficial' };
  const NOMBRES_DATO = { nombre: 'Nombre y apellidos', curp: 'CURP', correo: 'Correo de la cuenta', factura: 'Factura', estado_solicitud: 'Estado de la solicitud (reabrir)', calificacion: 'Calificación del examen (recálculo)',
    adscripcion: 'Adscripción', estudios: 'Estudios y experiencia', entrega: 'Entrega de la credencial (deshacer)', factura_quitada: 'Factura quitada' };
  let corrigiendo = null;
  const EJEMPLO = ($('[data-corregir-ejemplo]') || {}).textContent;
  const mayus = (v) => String(v || '').trim().replace(/\s+/g, ' ').toLocaleUpperCase('es-MX');
  const correoDe = (v) => String(v || '').trim().toLowerCase();
  const verTarjeta = (cual) => {
    tarjetaBuscar.hidden = cual !== 'ficha';
    $('[data-ficha]').hidden = cual !== 'ficha';
    secCorregir.hidden = cual !== 'corregir';
    secCorregido.hidden = cual !== 'corregido';
  };
  const correccionesDe = (datos, p) => (datos.correccion || []).filter((c) => c.solicitante_id === p.id)
    .sort((a, b) => String(b.corregida_en).localeCompare(String(a.corregida_en)));
  /* La solicitud cuya factura todavía puede pasar a su nombre en la cita: pidió público en general y no hay factura */
  const solicitudFactura = (datos, p) => APD.solicitudesDe(datos, p).find((s) => s.factura_con_datos === false && !s.factura_id && !APD.FINALES.includes(s.estado));
  /* Adscripción y estudios (bloque 3, 22/12/2026; P216): de una solicitud enviada y antes de que tenga grupo */
  const corregibles = (datos, p) => APD.solicitudesDe(datos, p).filter((s) => APD.CORRIGE_SOLICITUD.includes(s.estado));
  const enGrupo = (datos, p) => APD.solicitudesDe(datos, p).find((s) => APD.CON_GRUPO.includes(s.estado) && s.estado !== 'acreditada');
  const rotuloSolicitud = (s) => `${s.folio} · ${APD.TIPOS[s.tipo_acreditacion] || s.tipo_acreditacion}${s.modalidad === 'renovacion' ? ', renovación' : ''}`;
  const organizacionesDe = (datos, tipo) => (datos.organizacion || []).filter((o) => o.tipo === tipo && o.activa !== false && !o.fusionada_en)
    .map((o) => o.nombre).sort((a, b) => a.localeCompare(b, 'es'));
  const ETIQUETA_INSTITUCION = { privada: 'Nombre de la empresa, consultoría o persona física', dependencia_cdmx: 'Dependencia de la Ciudad de México',
    alcaldia: 'Alcaldía', dependencia_federal: 'Dependencia federal', educativa: 'Institución educativa' };
  const citaAbierta = (datos, s) => s.estado === 'validada_en_linea' && (datos.cita || []).some((c) => c.solicitud_id === s.id && ['pendiente', 'en_pausa'].includes(c.resultado) && APD.diaDe(c.programada_en) <= APD.hoy(datos));
  function pintaCorreccion(datos, p) {
    for (const n of $$('[data-ficha] [data-ficha-corregir], [data-ficha] [data-datos-corregidos]')) n.remove();
    const datosCaja = $('[data-ficha-datos]');
    if (AR && APD.corrigeDatos(datos, PERFIL)) {
      const b = el('button', { type: 'button', class: 'btn btn-secundario', 'data-corregir-abrir': p.id, texto: 'Corregir un dato' });
      b.addEventListener('click', () => abreCorregir(datos, p));
      datosCaja.append(el('div', { class: 'ficha-corregir', 'data-ficha-corregir': '' }, [
        el('p', { class: 'ayuda', texto: '¿La persona registró mal su nombre, su CURP, para quién trabaja o sus estudios? Corríjalo aquí cuando lo pida en su cita o por soporte. También su correo, si ya no puede entrar a él y está con usted.' }), b]));
    }
    const hechas = correccionesDe(datos, p);
    if (!hechas.length) return;
    datosCaja.append(el('div', { class: 'datos-corregidos', 'data-datos-corregidos': '' }, [
      el('h3', { class: 'titulo-bloque', texto: 'Datos corregidos' }),
      el('dl', { class: 'datos' }, hechas.map((c) => el('div', { class: 'datos-par' }, [
        el('dt', { class: 'datos-etq', texto: APD.fechaCorta(c.corregida_en, { hora: true }) }),
        el('dd', { class: 'datos-valor' }, [
          document.createTextNode(`${NOMBRES_DATO[c.dato] || c.dato}: ${c.valor_anterior || '—'} → ${c.valor_nuevo || '—'}.`),
          el('span', { class: 'datos-nota-corregido', texto: [PEDIDA[c.pedida_en] ? `Lo pidió ${PEDIDA[c.pedida_en]}.` : c.pedida_en === 'error_personal' ? 'Error del personal.' : null,
            c.corregida_por ? `Corrigió: ${APD_PERSONAL.nombreDeCuenta ? APD_PERSONAL.nombreDeCuenta(c.corregida_por) : c.corregida_por}.` : null, `Motivo: ${c.motivo}`].filter(Boolean).join(' ') })
        ])
      ])))
    ]));
  }
  function asiQueda() {
    if (!corrigiendo) return;
    const { p } = corrigiendo;
    const v = (n) => (formCorregir.elements[n] ? formCorregir.elements[n].value : '');
    const dato = (formCorregir.querySelector('input[name="dato"]:checked') || {}).value;
    let antes = ''; let despues = ''; let pierde = [];
    if (dato === 'nombre') {
      antes = APD.nombreCompleto(p);
      despues = APD.nombreCompleto({ nombre: mayus(v('nombre')), primer_apellido: mayus(v('primer_apellido')), segundo_apellido: mayus(v('segundo_apellido')) });
    } else if (dato === 'curp') { antes = p.curp; despues = mayus(v('curp')); } else if (dato === 'correo') { antes = p.correo; despues = correoDe(v('correo')); } else if (dato === 'adscripcion' || dato === 'estudios') {
      const s = solicitudElegida();
      const n = s && nuevaSolicitud(s);
      if (s) {
        antes = dato === 'adscripcion' ? APD.adscripcionTexto(corrigiendo.datos, s) : APD.estudiosTexto(s);
        despues = n ? (dato === 'adscripcion' ? APD.adscripcionTexto(corrigiendo.datos, n) : APD.estudiosTexto(n)) : '';
      }
      if (n && dato === 'adscripcion') pierde = cuotaCompleta(APD.sinReduccion(corrigiendo.datos, s, n));
      pintaPerfil(s, n, dato);
    }
    // Con el correo se avisa a los dos: al anterior, por si no fue la persona, y al nuevo
    $('[data-corregir-correo]').textContent = dato === 'correo' ? 'Se avisará al correo anterior y al nuevo, y se cerrará la sesión de su cuenta donde esté abierta.'
      : p.correo ? `Le avisaremos a la persona por correo (${p.correo}).` : 'La persona no tiene correo registrado: avísele usted.';
    $('[data-corregir-ejemplo]').textContent = dato === 'correo' ? 'Perdió el acceso a su correo anterior y olvidó su contraseña.' : EJEMPLO;
    $('[data-asi-queda]').replaceChildren(...APD.datosLista([['Antes', antes], ['Después', despues || '—'], ...pierde]).children);
  }
  /* Quien deja de ser personal de la Secretaría pierde la reducción de su cuota: lo que paga ahora */
  const cuotaCompleta = (x) => (x ? [['Cuota', x.pago_monto != null ? `Sin reducción: paga ${APD.moneda(x.pago_monto)}. Avísele antes de que pague.` : 'Sin reducción: paga la cuota completa.']] : []);
  /* La solicitud que se corrige: la única que se puede, o la que se eligió */
  function solicitudElegida() {
    if (!corrigiendo) return null;
    const lista = corregibles(corrigiendo.datos, corrigiendo.p);
    if (lista.length === 1) return lista[0];
    const id = (formCorregir.querySelector('input[name="solicitud"]:checked') || {}).value;
    return lista.find((s) => s.id === id) || null;
  }
  /* La solicitud como quedaría con lo escrito (null si falta algo) */
  function nuevaSolicitud(s) {
    const f = formCorregir.elements;
    const dato = (formCorregir.querySelector('input[name="dato"]:checked') || {}).value;
    if (dato === 'adscripcion') {
      const tipo = (formCorregir.querySelector('input[name="adscripcion"]:checked') || {}).value;
      if (!tipo) return null;
      if (tipo === 'independiente') return Object.assign({}, s, { adscripcion: tipo, organizacion_id: null, organizacion_nombre: '' });
      const o = institucionDe(corrigiendo.datos, tipo, f.institucion.value);
      return o ? Object.assign({}, s, { adscripcion: tipo, organizacion_id: o.id, organizacion_nombre: o.nombre }) : null;
    }
    const nivel = f.nivel_estudios.value;
    if (!nivel) return null;
    const superior = APD.SUPERIORES.includes(nivel);
    const n = Object.assign({}, s, { nivel_estudios: nivel, carrera: superior ? f.carrera.value.trim().replace(/\s+/g, ' ') || null : null,
      carrera_tecnica: nivel === 'tecnica' ? f.carrera_tecnica.value.trim().replace(/\s+/g, ' ') || null : null,
      estatus_estudios: s.tipo_acreditacion === 'dictaminador' && nivel === 'licenciatura' ? (formCorregir.querySelector('input[name="estatus_estudios"]:checked') || {}).value || null : null,
      anios_experiencia: s.tipo_acreditacion === 'dictaminador' && s.modalidad === 'nueva' && f.anios_experiencia.value.trim() !== '' ? Number(f.anios_experiencia.value.replace(',', '.')) : s.anios_experiencia });
    return n;
  }
  /* La institución de un tipo por su nombre (también por uno anterior o una juntada, como apd.organizacion_de); una empresa
     o dependencia que no está se agrega, como en la solicitud; las 16 alcaldías ya están todas */
  function institucionDe(datos, tipo, nombre) {
    const escrito = String(nombre || '').trim().replace(/\s+/g, ' ');
    if (!escrito) return null;
    const o = APD_PERFIL_ACADEMICO.destinoDe(datos, 'organizacion', escrito);
    if (o) return o.tipo === tipo ? o : null;
    if (tipo === 'alcaldia') return null;
    return { id: `prueba-org:${APD_PERFIL_ACADEMICO.normaliza(escrito)}`, nombre: escrito, tipo, nueva: true };
  }
  /* Dictaminador ya revisado: avisa antes de guardar si los estudios corregidos ya no cumplen (correccion_perfil_no_cumple) */
  function perfilNoCumple(datos, s, n) {
    if (!s || !n || s.tipo_acreditacion !== 'dictaminador' || !['validada_en_linea', 'lista_para_curso'].includes(s.estado)) return '';
    const pf = APD.perfilAcademico(datos, n.nivel_estudios, n.estatus_estudios, n.carrera);
    if (!pf || ['por_clasificar', 'no_cumple'].includes(pf.perfil)) return 'Con esos estudios el perfil de dictaminador queda por clasificar o no cumple: no se corrige aquí. En su cita de cotejo documental, marque su comprobante de estudios y regrésele la solicitud con observaciones.';
    if (s.modalidad === 'nueva' && Number(n.anios_experiencia || 0) < pf.minimo) return `Con esos estudios el perfil pide al menos ${pf.minimo} años de experiencia y la solicitud tiene ${n.anios_experiencia || 0}: no se corrige aquí. En su cita de cotejo documental, marque su comprobante de estudios y regrésele la solicitud con observaciones.`;
    return '';
  }
  function pintaPerfil(s, n, dato) {
    const caja = formCorregir.querySelector('[data-perfil-aviso]');
    const texto = dato === 'estudios' ? perfilNoCumple(corrigiendo.datos, s, n) : '';
    caja.hidden = !texto;
    formCorregir.querySelector('[data-perfil-aviso-texto]').textContent = texto;
  }
  /* Qué preguntar según la solicitud: la situación de la licenciatura y la experiencia sólo en dictaminador */
  function ajustaEstudios() {
    const s = solicitudElegida();
    const f = formCorregir.elements;
    const dict = s && s.tipo_acreditacion === 'dictaminador';
    const pon = (n, v) => { if (f[n].value !== v) { f[n].value = v; APD.avisa(f[n]); } };
    pon('pedir_situacion', dict && f.nivel_estudios.value === 'licenciatura' ? 'si' : 'no');
    pon('pedir_experiencia', dict && s.modalidad === 'nueva' ? 'si' : 'no');
  }
  /* Propone lo que la solicitud tiene hoy, para corregir sólo lo que está mal */
  function llenaSolicitud() {
    const s = solicitudElegida();
    const f = formCorregir.elements;
    const marca = (n, v) => { for (const r of formCorregir.querySelectorAll(`input[name="${n}"]`)) r.checked = r.value === v; };
    formCorregir.querySelector('[data-hoy="adscripcion"]').textContent = s ? `Hoy: ${APD.adscripcionTexto(corrigiendo.datos, s)}` : '';
    formCorregir.querySelector('[data-hoy="estudios"]').textContent = s ? `Hoy: ${APD.estudiosTexto(s)}` : '';
    if (!s) return;
    marca('adscripcion', s.adscripcion || '');
    const org = (corrigiendo.datos.organizacion || []).find((o) => o.id === s.organizacion_id);
    f.institucion.value = s.adscripcion && s.adscripcion !== 'independiente' ? (org ? org.nombre : s.organizacion_nombre || '') : '';
    f.nivel_estudios.value = s.nivel_estudios || '';
    f.carrera.value = s.carrera || '';
    f.carrera_tecnica.value = s.carrera_tecnica || '';
    marca('estatus_estudios', s.estatus_estudios || '');
    f.anios_experiencia.value = s.anios_experiencia == null ? '' : String(s.anios_experiencia);
    catalogoInstituciones();
    ajustaEstudios();
    for (const c of formCorregir.querySelectorAll('[data-si="dato=adscripcion"] input, [data-si="dato=estudios"] input, [data-si="dato=estudios"] select')) APD.avisa(c);
  }
  /* El combo de instituciones muestra las del tipo elegido */
  function catalogoInstituciones() {
    const tipo = (formCorregir.querySelector('input[name="adscripcion"]:checked') || {}).value;
    window.FORMKIT_CATALOGOS = Object.assign(window.FORMKIT_CATALOGOS || {}, { instituciones: { filas: tipo ? organizacionesDe(corrigiendo.datos, tipo) : [], fuente: 'apd.organizacion', corte: corrigiendo.datos.fecha_corte } });
    formCorregir.querySelector('[data-institucion-etiqueta]').textContent = ETIQUETA_INSTITUCION[tipo] || 'Nombre de la institución';
    formCorregir.querySelector('#ay-c-institucion').textContent = tipo === 'alcaldia' ? 'Escriba las primeras letras y elíjala de la lista.'
      : 'Escriba las primeras letras y elíjala de la lista. Si no está, escríbala completa.';
    if (FormKit.combo) FormKit.combo.recarga();
  }
  /* La fotografía de la cuenta, junto a la casilla de identidad, para compararla con la persona */
  let urlFoto = '';
  function pintaFotoCorregir(p) {
    const caja = $('[data-corregir-foto]');
    $('[data-corregir-iniciales]').textContent = `${(p.nombre || '').charAt(0)}${(p.primer_apellido || '').charAt(0)}`;
    const previa = caja.querySelector('img');
    if (previa) previa.remove();
    if (urlFoto) URL.revokeObjectURL(urlFoto);
    urlFoto = '';
    AR.foto(p.curp).then((r) => {
      if (!r || !r.blob || !corrigiendo || corrigiendo.p.id !== p.id) return;
      urlFoto = URL.createObjectURL(r.blob);
      caja.append(el('img', { class: 'perfil-imagen', src: urlFoto, alt: `Fotografía de la cuenta de ${APD.nombreCompleto(p)}` }));
    });
  }
  function abreCorregir(datos, p, enfoca = true) {
    corrigiendo = { p, datos };
    formCorregir.reset();
    $('[data-corregir-quien]').textContent = `${APD.nombreCompleto(p)} · CURP ${p.curp}`;
    formCorregir.querySelector('[data-hoy="nombre"]').textContent = `Hoy: ${APD.nombreCompleto(p)}`;
    formCorregir.querySelector('[data-hoy="curp"]').textContent = `Hoy: ${p.curp}`;
    formCorregir.elements.nombre.value = p.nombre || '';
    formCorregir.elements.primer_apellido.value = p.primer_apellido || '';
    formCorregir.elements.segundo_apellido.value = p.segundo_apellido || '';
    formCorregir.elements.curp.value = p.curp || '';
    // El correo (P242): de una cuenta activa. Bloqueada, se ve por qué no; sin cuenta en línea, no hay correo que cambiar
    const opCorreo = formCorregir.querySelector('[data-opcion-correo]');
    opCorreo.hidden = p.estado === 'sin_activar';
    opCorreo.querySelector('input').disabled = p.estado !== 'activa';
    formCorregir.querySelector('[data-hoy="correo"]').textContent = p.estado === 'bloqueada' ? 'Su cuenta está bloqueada: primero la desbloquea la Dirección o la administración.'
      : `Hoy: ${p.correo || 'sin registrar'}. Solo si ya no puede entrar a él y está con usted.`;
    pintaFotoCorregir(p);
    // Adscripción y estudios: con una solicitud enviada que todavía no tiene grupo. Con grupo se ven, sin poder elegirlos.
    const lista = corregibles(datos, p);
    const conGrupo = !lista.length && enGrupo(datos, p);
    for (const op of formCorregir.querySelectorAll('[data-opcion-solicitud]')) {
      op.hidden = !lista.length && !conGrupo;
      op.querySelector('input').disabled = !lista.length;
    }
    const caja = $('[data-corregir-solicitudes]');
    caja.replaceChildren(...(lista.length > 1 ? lista.map((s) => el('label', { class: 'opcion-fila' }, [
      el('input', { class: 'opcion-fila-input', type: 'radio', name: 'solicitud', autocomplete: 'off', value: s.id }),
      el('span', {}, [el('span', { class: 'opcion-nombre', texto: rotuloSolicitud(s) }), el('span', { class: 'opcion-desc', texto: (APD.ESTADOS[s.estado] || {}).texto || s.estado })])])) : []));
    formCorregir.querySelector('[data-corregir-solicitud]').hidden = lista.length < 2;
    if (lista.length > 1) caja.querySelector('input').checked = true;
    llenaSolicitud();
    if (conGrupo) {
      const t = `Su solicitud ${conGrupo.folio} ya tiene grupo: se corrige si se le da de baja del grupo.`;
      formCorregir.querySelector('[data-hoy="adscripcion"]').textContent = t;
      formCorregir.querySelector('[data-hoy="estudios"]').textContent = t;
    } else if (lista.length === 1) {
      formCorregir.querySelector('[data-hoy="adscripcion"]').textContent += ` · solicitud ${lista[0].folio}`;
    }
    // La factura: sólo si pidió público en general y todavía no hay factura; se registra en el paso «Pago» de su cita
    const sf = solicitudFactura(datos, p);
    formCorregir.querySelector('[data-opcion-factura]').hidden = !sf;
    const ir = formCorregir.querySelector('[data-factura-ir]');
    ir.hidden = true;
    if (sf) {
      const enCita = citaAbierta(datos, sf);
      const antesDeCita = ['enviada', 'en_revision', 'con_observaciones', 'validada_en_linea'].includes(sf.estado);
      formCorregir.querySelector('[data-factura-texto]').textContent = enCita
        ? `Se registra en el paso «Pago» de su cita de cotejo documental (${sf.folio}), donde se carga su constancia de situación fiscal.`
        : antesDeCita ? `Se registra en su cita de cotejo documental (${sf.folio}), en el paso «Pago», cuando traiga su constancia de situación fiscal.`
          : 'Ya pasó su cita de cotejo documental: su factura sale a público en general y aquí ya no se cambia.';
      if (enCita) { ir.href = APD_PERSONAL.conPerfil(`cotejo.html?folio=${encodeURIComponent(sf.folio)}`, PERFIL); ir.hidden = false; }
    }
    const volver = desdeCita ? 'Volver a la cita de cotejo documental' : 'Volver a la ficha de la persona';
    $('[data-corregir-volver-texto]').textContent = volver;
    if (formCorregir.__inst) for (const c of formCorregir.querySelectorAll('[data-campo]')) formCorregir.__inst.ctx.limpia(c.dataset.campo);
    const a = formCorregir.querySelector('[data-estado-envio]');
    if (a) a.hidden = true;
    for (const c of formCorregir.querySelectorAll('input, textarea')) APD.avisa(c);
    asiQueda();
    verTarjeta('corregir');
    if (enfoca) FormKit.enfoca($('#t-corregir'));
  }
  function cierraCorregir() {
    if (desdeCita) { location.href = APD_PERSONAL.conPerfil(`cotejo.html?folio=${encodeURIComponent(desdeCita)}`, PERFIL); return; }
    const p = corrigiendo && corrigiendo.p;
    corrigiendo = null;
    APD.cargar().then((d) => { ficha(d, d.solicitante.find((x) => x.id === (p && p.id)) || p, true); verTarjeta('ficha'); });
  }
  /* Qué cambió del nombre, para el título del resultado y el correo */
  function queCambio(antes, despues, dato) {
    if (dato === 'curp') return 'la CURP';
    if (dato === 'correo') return 'el correo';
    if (dato === 'adscripcion') return 'la adscripción';
    if (dato === 'estudios') return 'los estudios';
    const partes = [['nombre', 'el nombre'], ['primer_apellido', 'el primer apellido'], ['segundo_apellido', 'el segundo apellido']]
      .filter(([k]) => (antes[k] || '') !== (despues[k] || '')).map(([, t]) => t);
    return partes.length > 1 ? `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}` : partes[0] || 'el nombre';
  }
  function muestraCorregido(d2, p0, p2, ev, c) {
    const que = queCambio(p0, p2, ev.dato);
    $('[data-corregido-titulo]').textContent = ev.dato === 'estudios' ? 'Se corrigieron los estudios' : ev.dato === 'correo' ? 'Se cambió el correo de su cuenta' : `Se corrigió ${que}`;
    $('[data-corregido-meta]').textContent = `${APD.fechaCorta(c.corregida_en, { hora: true })} · ${quien.nombre || quien.usuario} · lo pidió ${PEDIDA[ev.pedida_en]}`;
    $('[data-corregido-datos]').replaceChildren(...APD.datosLista([['Antes', c.valor_anterior], ['Ahora', c.valor_nuevo], ...cuotaCompleta(ev.pierde)]).children);
    $('[data-corregido-volver]').textContent = desdeCita ? 'Volver a la cita de cotejo documental' : 'Volver a la ficha de la persona';
    $('[data-corregido-sigue]').hidden = ev.dato !== 'correo';
    const avisos = $('[data-corregido-avisos]');
    avisos.replaceChildren();
    if (typeof APD_CORREO !== 'undefined' && ev.dato === 'correo') {
      const previo = secCorregido.querySelector(':scope > [data-correo]');
      if (previo) previo.remove();
      const sede = APD.sede(d2).nombre;
      for (const [caso, a] of [['nuevo', p2], ['anterior', p0]]) {
        APD_CORREO.muestra(avisos.appendChild(el('div', { 'data-aviso-correo': caso })), { clave: 'C4', caso, para: 'personal', a: APD_CORREO.de(a), datos: { sede, informes: APD.parametroTexto(d2, 'informes_horario') } });
      }
    } else if (typeof APD_CORREO !== 'undefined') {
      const deSolicitud = ev.dato === 'adscripcion' || ev.dato === 'estudios';
      const dato = { curp: 'tu CURP', adscripcion: 'para quién trabajas', estudios: 'tus estudios' }[ev.dato] || 'tu nombre';
      APD_CORREO.muestra(secCorregido, { clave: 'C8', caso: deSolicitud ? 'solicitud' : 'cuenta', para: 'personal', a: APD_CORREO.de(p2), datos: { dato, folio: ev.folio } });
    }
    verTarjeta('corregido');
    FormKit.enfoca($('#t-corregido'));
  }
  /* Otra persona corrigió lo mismo mientras tanto (auditoría 2026-12-29, E3-04): no se guarda y se dice quién, cuándo y qué dice
     ahora. Lo escrito sigue ahí: guardar otra vez ya es a sabiendas */
  function yaCambio(d1, p1, ev, vio, ahora) {
    if (vio === ahora) return null;
    const c = correccionesDe(d1, p1).find((x) => x.dato === ev.dato && (!ev.solicitud_id || x.solicitud_id === ev.solicitud_id));
    corrigiendo = { p: p1, datos: d1 };
    formCorregir.querySelector(`[data-hoy="${ev.dato}"]`).textContent = `Hoy: ${ahora || 'sin registrar'}`;
    asiQueda();
    const por = c && (c.corregida_por === quien.usuario ? 'Usted lo corrigió en otra ventana' : `Lo corrigió ${APD_PERSONAL.nombreDeCuenta(c.corregida_por)}`);
    return Promise.reject(APD.rechazo('No se guardó: cambió mientras usted lo corregía',
      `${por ? `${por} el ${APD.fechaCorta(c.corregida_en, { hora: true })}. ` : ''}Ahora dice: ${ahora || 'sin registrar'}. Si de todos modos quiere el suyo, guarde otra vez.`, null, 'conflicto'));
  }
  const datoDe = (p, dato) => (dato === 'nombre' ? APD.nombreCompleto(p) : p[dato] || '');
  /* Guarda la adscripción o los estudios corregidos, con las reglas de apd.solicitud_cambio; vuelve a leer y comprueba */
  function guardaDeSolicitud(d, ev) {
    const { p } = corrigiendo;
    const falla = (motivo) => Promise.reject(APD.rechazo('No se guardó la corrección', `${motivo}.`));
    const s0 = solicitudElegida();
    if (!s0) return Promise.reject({ errores: [{ campo: 'solicitud', mensaje: 'Elija la solicitud que se corrige.' }] });
    return APD.cargar().then((d1) => {
      const s = (d1.solicitud || []).find((x) => x.id === s0.id);
      if (!s) return falla('No se encontró la solicitud: recargue la página');
      if (APD.CON_GRUPO.includes(s.estado)) return falla('Ya tiene grupo: la adscripción y los estudios se corrigen antes de inscribirla. Désela de baja del grupo, corríjalos y vuelva a inscribirla');
      if (!APD.CORRIGE_SOLICITUD.includes(s.estado)) return falla('Esta solicitud ya se cerró: sus datos no se corrigen');
      Object.assign(ev, { solicitud_id: s.id, folio: s.folio });
      const texto = (d2, x) => (d.dato === 'adscripcion' ? APD.adscripcionTexto(d2, x) : APD.estudiosTexto(x));
      const choque = yaCambio(d1, p, ev, texto(corrigiendo.datos, s0), texto(d1, s));
      if (choque) return choque;
      corrigiendo = { p, datos: d1 };
      if (d.dato === 'adscripcion') {
        const tipo = d.adscripcion;
        let o = null;
        if (tipo !== 'independiente') {
          o = institucionDe(d1, tipo, d.institucion);
          if (!o) return Promise.reject({ errores: [{ campo: 'institucion', mensaje: tipo === 'alcaldia' ? 'Elija una de las 16 alcaldías de la lista.' : 'Esa institución es de otro tipo: elija el tipo que le corresponde.' }] });
        }
        Object.assign(ev, { adscripcion: tipo, organizacion_id: o ? o.id : null, organizacion_nombre: o ? o.nombre : '' });
        if (ev.adscripcion === s.adscripcion && (ev.organizacion_id || null) === (s.organizacion_id || null)) return Promise.reject({ errores: [{ campo: 'adscripcion', mensaje: 'Es igual a lo que ya tiene: elija la adscripción corregida.' }] });
        if (s.factura_id && d1.solicitud.some((x) => x.id !== s.id && x.factura_id === s.factura_id)) return falla('Su factura ampara a otras personas de la misma institución: la adscripción se corrige cuando Facturación quite esa factura de esta solicitud');
      } else {
        const n = nuevaSolicitud(s);
        Object.assign(ev, { nivel_estudios: n.nivel_estudios, carrera: n.carrera, carrera_tecnica: n.carrera_tecnica, estatus_estudios: n.estatus_estudios, anios_experiencia: n.anios_experiencia });
        if (APD.estudiosTexto(n) === APD.estudiosTexto(s)) return Promise.reject({ errores: [{ campo: 'nivel_estudios', mensaje: 'Es igual a lo que ya tiene: escriba los estudios corregidos.' }] });
        const no = perfilNoCumple(d1, s, n);
        if (no) return falla(no.replace(/\.$/, ''));
      }
      const pierde = d.dato === 'adscripcion' ? APD.sinReduccion(d1, s, ev) : null;
      const r = AR.guardaCorreccion(ev);
      if (!r) return Promise.reject(APD.noGuardo('No se guardó la corrección', 'la corrección', 'usted'));
      return APD.cargar().then((d2) => {
        const c = (d2.correccion || []).find((x) => x.solicitud_id === s.id && x.dato === ev.dato && x.motivo === ev.motivo && x.de_prueba && x.corregida_por === ev.por);
        if (!c) { AR.retiraCorreccion(r.uid); return falla('La corrección no se aplicó: revise los datos o recargue la página'); }
        const p2 = d2.solicitante.find((x) => x.id === p.id);
        muestraCorregido(d2, p, p2, Object.assign({ pierde }, ev), c);
        corrigiendo = { p: p2, datos: d2 };
      });
    });
  }
  if (formCorregir && AR) {
    formCorregir.addEventListener('submit', (e) => e.preventDefault());
    formCorregir.addEventListener('input', asiQueda);
    formCorregir.addEventListener('change', (e) => {
      const n = e.target.name;
      if (n === 'solicitud') llenaSolicitud();
      if (n === 'adscripcion') { catalogoInstituciones(); if (e.isTrusted) { formCorregir.elements.institucion.value = ''; APD.avisa(formCorregir.elements.institucion); } }
      if (n === 'nivel_estudios') ajustaEstudios();
      asiQueda();
    });
    for (const b of formCorregir.querySelectorAll('[data-corregir-cancelar]')) b.addEventListener('click', cierraCorregir);
    $('[data-corregir-volver]').addEventListener('click', (e) => { e.preventDefault(); cierraCorregir(); });
    $('[data-corregido-volver]').addEventListener('click', (e) => { e.preventDefault(); cierraCorregir(); });
    formCorregir.__inst = FormKit.iniciar(formCorregir, {
      enviar(payload) {
        const d = payload.datos;
        const { p } = corrigiendo;
        const ev = { dato: d.dato, solicitante_id: p.id, motivo: String(d.motivo || '').trim(), pedida_en: d.dato === 'correo' ? d.presente_en : d.pedida_en, perfil: PERFIL, por: quien.usuario };
        if (d.dato === 'nombre') Object.assign(ev, { nombre: mayus(d.nombre), primer_apellido: mayus(d.primer_apellido), segundo_apellido: mayus(d.segundo_apellido) });
        else if (d.dato === 'curp') ev.curp = mayus(d.curp);
        else if (d.dato === 'correo') Object.assign(ev, { correo: correoDe(d.correo), identidad: Boolean(d.identidad) });
        else if (d.dato === 'adscripcion' || d.dato === 'estudios') return guardaDeSolicitud(d, ev);
        else return Promise.reject({ mensaje: 'La factura se registra en el paso «Pago» de su cita de cotejo documental.' });
        const falla = (motivo) => Promise.reject(APD.rechazo('No se guardó la corrección', `${motivo}.`));
        return APD.cargar().then((d1) => {
          const p1 = d1.solicitante.find((x) => x.id === p.id);
          if (!p1) return falla('No se encontró a la persona: recargue la página');
          const choque = yaCambio(d1, p1, ev, datoDe(p, d.dato), datoDe(p1, d.dato));
          if (choque) return choque;
          const sinCambio = d.dato === 'nombre' ? APD.nombreCompleto(p1) === APD.nombreCompleto(ev) : p1[d.dato] === ev[d.dato];
          if (sinCambio) return Promise.reject({ errores: [{ campo: d.dato === 'nombre' ? 'primer_apellido' : d.dato, mensaje: 'Es igual a lo que ya tiene: escriba el dato corregido.' }] });
          if (d.dato === 'curp' && d1.solicitante.some((o) => o.id !== p.id && o.curp === ev.curp)) {
            return Promise.reject({ errores: [{ campo: 'curp', mensaje: 'Otra cuenta ya tiene esa CURP. Revise con la Dirección antes de corregirla.' }] });
          }
          if (d.dato === 'correo') {
            if (p1.estado !== 'activa') return falla('La cuenta está bloqueada: primero la desbloquea la Dirección o la administración');
            if (APD.correoEnUso(d1, ev.correo, p1)) return Promise.reject({ errores: [{ campo: 'correo', mensaje: 'Ese correo ya está en otra cuenta. Pídale otro.' }] });
            ev.antes = p1.correo;
          }
          const r = AR.guardaCorreccion(ev);
          if (!r) return Promise.reject(APD.noGuardo('No se guardó la corrección', 'la corrección', 'usted'));
          return APD.cargar().then((d2) => {
            const c = (d2.correccion || []).find((x) => x.solicitante_id === p.id && x.dato === ev.dato && x.motivo === ev.motivo && x.de_prueba && x.corregida_por === ev.por && x.valor_nuevo === (d.dato === 'nombre' ? APD.nombreCompleto(ev) : ev[d.dato]));
            if (!c) { AR.retiraCorreccion(r.uid); return falla('La corrección no se aplicó: revise los datos o recargue la página'); }
            const p2 = d2.solicitante.find((x) => x.id === p.id);
            if (d.dato === 'correo') AR.cierraPorCorreo(p2);
            muestraCorregido(d2, p1, p2, ev, c);
            corrigiendo = { p: p2, datos: d2 };
          });
        });
      },
      alFallar(err) {
        if (APD.muestraRechazo(err, formCorregir)) return;
        const a = formCorregir.querySelector('[data-estado-envio] .aviso-texto');
        if (err && err.mensaje && a) a.textContent = err.mensaje;
      }
    });
  }

  /* La búsqueda se conserva en esta pestaña (sessionStorage), no en la dirección: lleva un nombre o una CURP, que no deben
     quedar en el historial ni en el registro del servidor (auditoría 2026-10-20, C4-03; 2026-12-12, F2-02 y C4-02) */
  const CLAVE_BUSQUEDA = 'apd.ventanilla.buscar';
  function guardaBusqueda() {
    try { if (norm(entrada.value)) sessionStorage.setItem(CLAVE_BUSQUEDA, entrada.value); else sessionStorage.removeItem(CLAVE_BUSQUEDA); } catch (e) { /* sin almacenamiento */ }
  }

  APD.cargar().then((datos) => {
    // El perfil de la prueba (?perfil=): revisión y cotejo o, para consultar, el directivo (respuesta de Liber del 26/10/2026)
    APD_PERSONAL.pintaSesion($('[data-sesion-personal]'), 'ventanilla', APD_PERSONAL.perfilDePrueba());
    // «Inicio del personal» lleva al inicio de cada perfil (B1-02)
    if (window.APD_INICIO && window.APD_INICIO[PERFIL]) $('.btn-atras').href = window.APD_INICIO[PERFIL];
    const u = new URLSearchParams(location.search);
    // Sólo al volver con «Atrás» o al recargar; si se llega de nuevo (desde el menú), la consulta empieza sin búsqueda
    const nav = (performance.getEntriesByType('navigation')[0] || {}).type;
    try { const b = sessionStorage.getItem(CLAVE_BUSQUEDA); if (b && ['back_forward', 'reload'].includes(nav)) { entrada.value = b; APD.avisa(entrada); } } catch (e) { /* sin almacenamiento */ }
    // Lo escrito mientras cargaban los datos ya se busca, y también se conserva
    if (entrada.value) guardaBusqueda();
    buscar(datos);
    // Por persona o por folio; si no existe, se dice (auditoría 2026-12-29, C7-05)
    const deFolio = u.get('folio') && datos.solicitud.find((s) => s.folio === u.get('folio') && s.estado !== 'borrador');
    const porId = u.get('persona') ? datos.solicitante.find((p) => p.id === u.get('persona')) : deFolio && datos.solicitante.find((p) => p.id === deFolio.solicitante_id);
    if (!porId && (u.get('persona') || u.get('folio'))) {
      APD_AVISOS.noEncontrado({ que: u.get('persona') ? 'esa persona' : 'esa solicitud', folio: u.get('persona') ? '' : u.get('folio'),
        hacer: [['Ir a «Consulta de trámites»', APD_PERSONAL.conPerfil('ventanilla.html', PERFIL)]] });
      return;
    }
    if (porId) ficha(datos, porId, false);
    if (porId && u.get('corregir') === '1' && AR && APD.corrigeDatos(datos, PERFIL)) abreCorregir(datos, porId, false);
    let t = 0;
    entrada.addEventListener('input', () => {
      guardaBusqueda();
      clearTimeout(t);
      t = setTimeout(() => APD.cargar().then((d) => { buscar(d); })
        .catch(() => APD.escribe($('[data-cuenta]'), 'No se pudo cargar la información. Recargue la página.')), 150);
    });
  }).catch(() => APD.escribe($('[data-cuenta]'), 'No se pudo cargar la información. Recargue la página.'));
}());
