/* entregar.js · «Entregar la credencial» (personal; P203, 13/12/2026). ?folio=APD-S-… (la solicitud)
   El día del examen, a quien aprobó (decisión 2026-10-17), en el Vivero (decisión 2026-10-18). Cada parte aparece cuando
   se cumple la anterior y se ve una a la vez, con los pasos en la columna de la persona (22/12/2026):
     1. comprobar la identidad con la identificación oficial y tomar la fotografía de la credencial (requisito
        foto_credencial, momento «entrega»);
     2. imprimir la credencial (con esa fotografía) y el comprobante de recepción; cargar el comprobante firmado
        (acuse_entrega) y registrar la entrega (apd.acreditacion_cambio: sin las dos cargas responde sin_foto_credencial o
        sin_acuse_entrega; decisiones 2026-10-14).
   La acreditación llega emitida: la emite la base al aprobar, con la fecha del examen (apd.emitir_al_aprobar; decisión de
   Liber del 29/12/2026). Sólo la de una institución de gobierno que paga en parcialidades se emite aquí, antes de lo
   demás y con la fecha del día, cuando Facturación confirma que liquidó (apd.acreditacion_alta).
   En la prueba, lo emitido y lo entregado son eventos de app/archivos-prueba.js («emitir», «entregada») y los archivos se
   guardan en este navegador con el folio «entrega:<número>». Después de guardar se vuelve a leer: si la base no lo habría
   aplicado, se retira y se dice (nunca un éxito falso). El directivo sólo consulta (P201). */
(function () {
  'use strict';
  const { el, estado, fechaCorta } = APD;
  const P = APD_PERSONAL;
  const A = typeof APD_ARCHIVOS_PRUEBA !== 'undefined' ? APD_ARCHIVOS_PRUEBA : null;
  const $ = (s, r) => (r || document).querySelector(s);
  const params = new URLSearchParams(location.search);
  const folio = params.get('folio') || '';
  const perfil = P.perfilDePrueba();
  const quien = P.quienEs(perfil);
  const conPerfil = perfil !== 'revision_cotejo' ? `&perfil=${perfil}` : '';
  const aqui = (hecho) => { const h = `entregar.html?folio=${encodeURIComponent(folio)}${conPerfil}`; return hecho ? P.conHecho(`${h}&hecho=${hecho}`) : h; };
  const parte = (n) => $(`[data-parte="${n}"]`);

  function avisoHecho(datos, p, a) {
    const textos = {
      emitida: ['ok', 'Acreditación emitida', `${a && APD.iniciaEn(a) > a.emitida_en ? `Empieza el ${fechaCorta(APD.iniciaEn(a))}, al terminar la anterior,` : 'Ya está vigente'} y «Verificar» la encuentra. Ya puede entregar la credencial.`],
      foto: ['ok', 'Fotografía guardada', 'Imprima la credencial y el comprobante de recepción, pida a la persona que firme el comprobante y cárguelo.'],
      entregada: ['ok', 'Entrega registrada', 'La persona ve en «Mis trámites» su credencial entregada y puede imprimir de nuevo su comprobante.']
    };
    const t = textos[params.get('hecho')];
    if (!t) return;
    APD.pintaAviso($('[data-hecho]'), t[0], t[1], t[2], true);
    // La entrega manda el correo A1 (Liber, 14/12/2026; app/correos.js)
    if (params.get('hecho') === 'entregada' && a) {
      APD_CORREO.muestra($('[data-hecho]'), { clave: 'A1', para: 'personal', a: APD_CORREO.de(p),
        datos: { tipo: APD.TIPOS[a.tipo_acreditacion].toLowerCase(), vence: APD.fechaLarga(a.vence_en), desde: APD.iniciaEn(a) > APD.hoy(datos) ? APD.fechaLarga(APD.iniciaEn(a)) : '' } });
    }
    params.delete('hecho');
    history.replaceState(null, '', `${location.pathname}?${params.toString()}`);
  }
  const noSeHizo = (titulo, motivo) => APD.rechazo(titulo, `${motivo.charAt(0).toLocaleUpperCase('es-MX')}${motivo.slice(1)}.`,
    { href: aqui(), texto: 'Ver la solicitud como está ahora' }, 'conflicto');
  const noGuardo = (titulo) => APD.noGuardo(titulo, 'el registro de prueba', 'usted');
  const falla = (form) => (err) => { if (APD.muestraRechazo(err, form)) return; const t = $('[data-estado-envio] .aviso-texto', form); if (err && err.mensaje && t) t.textContent = err.mensaje; };
  const archivoDe = (payload, campo) => (payload.archivos || []).find((x) => x.campo === campo && x.blob);

  const solicitudDe = (d) => d.solicitud.find((s) => s.folio === folio);
  const acreditacionDe = (d, s) => (s ? d.acreditacion.find((a) => a.solicitud_id === s.id && a.origen === 'sistema') : null);
  // La última carga de un requisito de la entrega, en este navegador
  const ultima = (docs, req) => docs.filter((x) => x.requisito === req && x.blob).sort((x, y) => String(y.cargado_en).localeCompare(String(x.cargado_en)))[0] || null;
  // Si se deshizo una entrega (23/12/2026), sólo cuentan las cargas de después
  const cargasDe = (a) => (A && a ? A.documentos(`entrega:${a.numero}`).then((l) => l.filter((x) => !a.entrega_deshecha_en || x.cargado_en > a.entrega_deshecha_en)) : Promise.resolve([]));

  /* Guarda un evento de la acreditación y comprueba después que se aplicó; si no, lo retira y lo dice */
  function guardaEvento(evento, aplicado, titulo) {
    const ev = A && A.guardaEventoAcreditacion(Object.assign({ por: quien.usuario, perfil }, evento));
    if (!ev) return Promise.reject(noGuardo(titulo));
    return APD.cargar().then((d2) => {
      const motivo = aplicado(d2);
      if (!motivo) return d2;
      A.retiraEventoAcreditacion(ev.en);
      return Promise.reject(noSeHizo(titulo, motivo));
    });
  }

  APD.cargar().then((datos) => {
    P.pintaSesion($('[data-sesion-personal]'), 'credenciales', perfil);
    $('[data-volver]').href = P.conPerfil('credenciales.html', perfil);
    const s = solicitudDe(datos);
    if (!s) { APD_AVISOS.noEncontrado({ que: 'esa solicitud', folio, hacer: [['Ir a «Credenciales por entregar»', $('[data-volver]').href]] }); return; }
    const p = datos.solicitante.find((x) => x.id === s.solicitante_id) || {};
    const a = acreditacionDe(datos, s);
    const ins = datos.inscripcion.filter((i) => i.solicitud_id === s.id).map((i) => i.id);
    const examen = datos.examen.filter((x) => ins.includes(x.inscripcion_id)).sort((x, y) => String(y.presentado_en).localeCompare(String(x.presentado_en)))[0];
    const insG = datos.inscripcion.find((i) => i.solicitud_id === s.id && (i.activa || examen));
    const g = insG && datos.grupo.find((x) => x.id === insG.grupo_id);
    const nombre = APD.nombreCompleto(p);
    avisoHecho(datos, p, a);
    document.title = `Entregar la credencial · ${nombre} · Personal · Acreditaciones de arbolado urbano`;
    /* La persona, su acreditación y los pasos en la columna (decisión de Liber del 22/12/2026, el diseño de «Cotejo documental») */
    const espera = APD.esperaLiquidacion(datos, s);
    const PASOS = ['Identidad y fotografía', 'Comprobante y entrega'];
    const columna = (pasos, actual, alIr) => P.columnaDeTrabajo(datos, { p, caso: `${APD.TIPOS[s.tipo_acreditacion]} · ${(APD.MODALIDADES[s.modalidad] || '').toLocaleLowerCase('es-MX')}`,
      linea: a ? [el('span', { class: 'mono', texto: a.numero }), `vigente ${APD.iniciaEn(a) > a.emitida_en ? `del ${fechaCorta(APD.iniciaEn(a))} al` : 'hasta el'} ${fechaCorta(a.vence_en)}`] : [el('span', { class: 'mono', texto: s.folio })],
      detalle: ['Grupo y calificación', [['Solicitud', s.folio], ['Grupo', g ? APD.grupoTitulo(g, datos) : ''], ['Calificación', examen ? `${examen.calificacion} (examen del ${fechaCorta(examen.presentado_en)})` : '']]],
      pasos, actual, alIr });
    // Un paso a la vista; el mensaje inicial ya no
    const muestra = (n) => { $('[data-mensaje]').hidden = true; for (const x of document.querySelectorAll('[data-parte]')) x.hidden = x.dataset.parte !== n; return parte(n); };
    const di = (texto) => { $('[data-bajada]').textContent = texto; };

    const soloConsulta = P.soloConsultaReposicion(perfil);
    const pinta = (texto, tono) => $('[data-situacion]').replaceChildren(estado(texto, tono));

    /* Ya entregada: lo que quedó, con sus documentos */
    if (a && a.entregada_en) {
      columna(PASOS, PASOS.length);
      muestra('entregada');
      $('[data-entregada]').replaceChildren(APD.datosLista([['Entregada el', fechaCorta(a.entregada_en)], ['Número de acreditación', a.numero], ['Vigente desde el', APD.iniciaEn(a) > a.emitida_en ? fechaCorta(APD.iniciaEn(a)) : ''], ['Vigente hasta el', fechaCorta(a.vence_en)]]));
      $('[data-entregada-acciones]').replaceChildren(
        el('a', { class: 'btn btn-secundario', href: P.conPerfil('credenciales.html', perfil), texto: 'Volver a «Credenciales por entregar»' }),
        el('a', { class: 'btn btn-secundario', href: `documento.html?numero=${encodeURIComponent(a.numero)}&perfil=${perfil}`, texto: 'Documentos de la acreditación' }),
        el('a', { class: 'btn btn-secundario', href: `acreditacion.html?numero=${encodeURIComponent(a.numero)}${conPerfil}`, texto: 'Ver la acreditación' }));
      return;
    }
    if (a && a.cancelada_en) { columna([]); pinta('Cancelada', 'terminado'); di('La acreditación se canceló antes de entregarse: ya no se entrega.'); return; }
    if (!a && s.estado !== 'aprobada') {
      columna([]);
      $('[data-situacion]').replaceChildren(APD.estadoSolicitud(s, true));
      di('Esta solicitud no tiene una acreditación por entregar: se entrega a quien aprobó el examen.');
      return;
    }
    if (!a && !espera) { columna([]); pinta('Sin acreditación', 'terminado'); di('La acreditación que renovaba se canceló: esta no se emite.'); return; }
    if (soloConsulta) { columna([]); pinta(a ? 'Por entregar' : 'Su institución debe', a ? 'marcha' : 'pend'); di('La entrega la registra el personal del Vivero; aquí solo se consulta.'); return; }

    /* Con parcialidades: emitir cuando la institución ya liquidó */
    if (!a) {
      columna([]);
      muestra('emitir');
      const form = $('#emitir');
      FormKit.iniciar(form, {
        enviar() {
          return APD.cargar().then((d1) => {
            const s1 = solicitudDe(d1);
            if (acreditacionDe(d1, s1)) return Promise.reject(noSeHizo('No se emitió la acreditación', 'ya estaba emitida'));
            if (!s1 || s1.estado !== 'aprobada') return Promise.reject(noSeHizo('No se emitió la acreditación', 'la solicitud ya no está aprobada'));
            return guardaEvento({ tipo: 'emitir', folio }, (d2) => (acreditacionDe(d2, solicitudDe(d2)) ? null : 'la base no la emitió'), 'No se emitió la acreditación');
          });
        },
        alEnviar() { location.href = aqui('emitida'); },
        alFallar: falla(form)
      });
      return;
    }

    /* 1 y 2 · Identidad y fotografía; impresión y comprobante firmado */
    cargasDe(a).then((docs) => {
      const tomada = ultima(docs, 'foto_credencial');
      const formF = $('#foto');
      /* Con la fotografía guardada toca el comprobante; se puede regresar a tomar otra desde los pasos o con «Tomar otra» */
      const alPaso = (n, titulo) => () => { muestra(n); FormKit.enfoca($(titulo)); };
      const pasos = columna(PASOS, tomada ? 1 : 0, tomada ? { 0: alPaso('foto', '#t-foto'), 1: alPaso('comprobante', '#t-comprobante') } : {});
      muestra(tomada ? 'comprobante' : 'foto');
      if (tomada) {
        const otra = el('button', { type: 'button', class: 'btn-enlace', texto: 'Tomar otra' });
        otra.addEventListener('click', () => { pasos.ir(0); alPaso('foto', '#t-foto')(); });
        $('[data-foto-guardada]').replaceChildren(el('div', { class: 'foto-guardada' }, [
          el('div', { class: 'perfil-foto perfil-foto-chica' }, [el('img', { class: 'perfil-imagen', src: URL.createObjectURL(tomada.blob), alt: `Fotografía de la credencial de ${nombre}` })]),
          el('div', {}, [el('p', { class: 'texto-gris', texto: `Fotografía guardada el ${fechaCorta(A.alCorte(datos, tomada.cargado_en), { hora: true })}.` }), otra])]));
        $('#t-foto').textContent = 'Tome otra fotografía';
        // La identidad ya se comprobó con la primera
        $('[data-campo="identidad"]', formF).hidden = true;
        formF.before(el('p', { class: 'bajada', texto: 'Sustituye a la que ya guardó.' }));
        $('[data-accion="enviar"]', formF).textContent = 'Guardar otra fotografía';
      }
      FormKit.iniciar(formF, {
        enviar(payload) {
          const f = archivoDe(payload, 'foto_credencial');
          if (!A) return Promise.reject(noGuardo('No se guardó la fotografía'));
          return APD.cargar().then((d1) => {
            const a1 = acreditacionDe(d1, solicitudDe(d1));
            if (!a1 || a1.entregada_en || a1.cancelada_en) return Promise.reject(noSeHizo('No se guardó la fotografía', 'la credencial ya no está por entregar'));
            return A.guardaDocumento(`entrega:${a1.numero}`, 'foto_credencial', f, { estado: 'aceptado', cargado_por: quien.usuario }).catch(() => Promise.reject(noGuardo('No se guardó la fotografía')));
          });
        },
        alEnviar() { location.href = aqui('foto'); },
        alFallar: falla(formF)
      });
      if (!tomada) return;

      // Con la fotografía: imprimir y registrar la entrega
      const doc = (clave) => `documento.html?doc=${clave}&numero=${encodeURIComponent(a.numero)}&perfil=${perfil}`;
      $('[data-imprimir]').replaceChildren(
        document.createTextNode('Imprima la '), el('a', { href: doc('credencial'), texto: 'credencial' }),
        document.createTextNode(' (ya con la fotografía) y el '), el('a', { href: doc('recepcion'), texto: 'comprobante de recepción' }),
        document.createTextNode('. Entregue la credencial y pida a la persona que firme el comprobante.'));
      const formC = $('#comprobante');
      FormKit.iniciar(formC, {
        enviar(payload) {
          const f = archivoDe(payload, 'acuse_entrega');
          if (!A) return Promise.reject(noGuardo('No se registró la entrega'));
          let guardado = null;
          return APD.cargar().then((d1) => {
            const a1 = acreditacionDe(d1, solicitudDe(d1));
            if (!a1 || a1.entregada_en || a1.cancelada_en) return Promise.reject(noSeHizo('No se registró la entrega', 'la credencial ya no está por entregar'));
            return cargasDe(a1).then((docs1) => {
              const foto1 = ultima(docs1, 'foto_credencial');
              if (!foto1) return Promise.reject(noSeHizo('No se registró la entrega', 'falta la fotografía de la credencial'));
              return A.guardaDocumento(`entrega:${a1.numero}`, 'acuse_entrega', f, { estado: 'aceptado', cargado_por: quien.usuario })
                .catch(() => Promise.reject(noGuardo('No se registró la entrega')))
                .then(() => A.documentos(`entrega:${a1.numero}`))
                .then((docs2) => {
                  guardado = ultima(docs2, 'acuse_entrega');
                  return guardaEvento({ tipo: 'entregada', numero: a1.numero, foto_en: foto1.cargado_en, comprobante_en: guardado.cargado_en },
                    (d2) => { const a2 = acreditacionDe(d2, solicitudDe(d2)); return a2 && a2.entregada_en ? null : 'la base no registró la entrega'; }, 'No se registró la entrega');
                })
                .catch((e) => {
                  // La entrega no quedó: el comprobante tampoco (en la base, la carga y la entrega van juntas)
                  if (guardado) A.quitaDocumento(`entrega:${a1.numero}`, 'acuse_entrega', guardado.cargado_en).catch(() => {});
                  return Promise.reject(e);
                });
            });
          });
        },
        alEnviar() { location.href = aqui('entregada'); },
        alFallar: falla(formC)
      });
    });
  }).catch(() => { $('[data-bajada]').textContent = 'No se pudo cargar la solicitud. Intente de nuevo más tarde.'; });
}());
