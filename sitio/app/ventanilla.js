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
    caja.hidden = false;
    // La persona abierta queda en la dirección (?persona=, un identificador interno, no un dato personal): con «Atrás» o al
    // recargar sigue abierta (C4-02)
    const url = new URL(location.href);
    if (url.searchParams.get('persona') !== p.id) { url.searchParams.set('persona', p.id); history.replaceState(null, '', url); }
    if (enfoca) $('[data-ficha-nombre]').focus();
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
    palabra: 'CANCELAR',
    textoPalabra: 'Escriba CANCELAR, en mayúsculas, para confirmar.',
    alAbrir(datos, p, s) {
      cancelando = { p, s };
      $('[data-cancelar-titulo]').textContent = `¿Cancelar la solicitud ${s.folio} de ${APD.nombreCompleto(p)}?`;
      const cita = s.estado === 'validada_en_linea' && s.cita_en ? `El trámite termina y se cierra su cita del ${APD.fechaLarga(s.cita_en, { hora: true })}.` : 'El trámite termina.';
      $('[data-cancelar-consecuencias]').replaceChildren(...[cita,
        s.estado === 'inscrita' ? 'Sale de su grupo y su lugar queda libre.' : null,
        'La persona recibe un correo con el motivo y puede iniciar una solicitud nueva.'].filter(Boolean).map((t) => el('li', { texto: t })));
      $('[data-ya-pago]').hidden = !X.yaPago(s);
    },
    enviar(d) {
      const { p, s } = cancelando;
      const motivo = X.motivoPersonal(d);
      return X.guardaComprobado({
        folio: s.folio,
        antes: (d1) => { const x = d1.solicitud.find((y) => y.folio === s.folio); return x && !APD.FINALES.includes(x.estado) && x.estado !== 'aprobada' ? null : 'la solicitud ya cambió: recargue la página para verla como está'; },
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
  const tope = (datos) => APD.parametro(datos, 'reprogramaciones_cita') || 1;
  /* ¿Se puede reprogramar? 'si', 'agotada' (ya se usó) o null (no aplica: sin cita por atender antes de su día) */
  function sePuedeReprogramar(datos, s) {
    if (s.estado !== 'validada_en_linea' || s.cotejo_pausa) return null;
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
      if (!cargaPintada) { APD_PERSONAL.pintaCargaCitas(vivo, dReprogramar.form.querySelector('[data-carga-cita]')); cargaPintada = true; }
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
        if (typeof APD_CORREO !== 'undefined') APD_CORREO.muestra($('[data-ficha]'), { clave: 'S9', para: 'personal', a: { nombre: APD.nombreCompleto(p), correo: p.correo },
          asunto: `Se canceló tu solicitud ${s.folio}`, antes: $('[data-ficha-datos]'),
          lineas: [`La Secretaría canceló tu solicitud ${s.folio} (${APD.TIPOS[s.tipo_acreditacion]}) el ${APD.fechaCorta(s.estado_desde)}.`, `Motivo: ${APD.paraTi(s.motivo_cierre)}`, 'Puedes iniciar una solicitud nueva cuando quieras.'] });
      }
      if (s && hecho.tipo === 'reprogramada' && s.cita_motivo === 'reprogramada') {
        const aviso = FormKit.aviso(el('div', { class: 'aviso', 'data-excepcion-hecha': '' }), { tono: 'ok', titulo: `Se reprogramó la cita de ${s.folio}`, texto: [`Cita nueva: ${APD.fechaLarga(s.cita_en, { hora: true })}.`, `Motivo: ${s.reprogramada_motivo}`] });
        $('[data-ficha-datos]').before(aviso);
        if (typeof APD_CORREO !== 'undefined') APD_CORREO.muestra($('[data-ficha]'), { clave: 'T5', para: 'personal', a: { nombre: APD.nombreCompleto(p), correo: p.correo },
          asunto: `Tu cita de cotejo documental cambió: ${APD.fechaCorta(s.cita_en)}`, antes: $('[data-ficha-datos]'),
          lineas: [`La Secretaría cambió tu cita del ${APD.fechaCorta(s.cita_anterior)}.`, `Tu cita nueva es el ${APD.fechaLarga(s.cita_en, { hora: true })}.`, `Motivo: ${APD.paraTi(s.reprogramada_motivo)}`, 'Lleva los originales de tus documentos, tu comprobante de pago y tu identificación oficial.'] });
      }
      hecho = null;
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
      tarjeta.append(el('div', { class: 'ficha-excepciones', 'data-excepciones': s.folio }, hijos));
    }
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
    const u = new URLSearchParams(location.search);
    // Sólo al volver con «Atrás» o al recargar; si se llega de nuevo (desde el menú), la consulta empieza sin búsqueda
    const nav = (performance.getEntriesByType('navigation')[0] || {}).type;
    try { const b = sessionStorage.getItem(CLAVE_BUSQUEDA); if (b && ['back_forward', 'reload'].includes(nav)) { entrada.value = b; APD.avisa(entrada); } } catch (e) { /* sin almacenamiento */ }
    buscar(datos);
    const porId = u.get('persona') && datos.solicitante.find((p) => p.id === u.get('persona'));
    if (porId) ficha(datos, porId, false);
    let t = 0;
    entrada.addEventListener('input', () => {
      guardaBusqueda();
      clearTimeout(t);
      t = setTimeout(() => APD.cargar().then((d) => { buscar(d); })
        .catch(() => APD.escribe($('[data-cuenta]'), 'No se pudo cargar la información. Recargue la página.')), 150);
    });
  }).catch(() => APD.escribe($('[data-cuenta]'), 'No se pudo cargar la información. Recargue la página.'));
}());
