/* acreditacion.js · Ficha de una acreditación (personal; sesión de trabajo del 23/10/2026). ?numero=PD-…
   Su situación y su titular; «Cancelar acreditación» (P120) para la Dirección y la administración (perfiles del parámetro
   perfiles_cancelan_acreditacion, P27), con motivo y fundamento en un diálogo de confirmación; y cómo va la
   reposición de su credencial (P140), que se atiende en atender-reposicion.html (22/12/2026).
   La base vuelve a aplicar todo (apd.acreditacion_cambio, apd.acreditacion_cancelada); en la prueba,
   app/archivos-prueba.js (aplicaAcreditaciones). El perfil de la prueba llega en ?perfil= (lo pone el menú de pruebas). */
(function () {
  'use strict';
  const { el, estado, fechaCorta } = APD;
  const P = APD_PERSONAL;
  const $ = (s, r) => (r || document).querySelector(s);
  const params = new URLSearchParams(location.search);
  const numero = params.get('numero') || '';
  const perfil = P.perfilDePrueba();
  const conPerfil = perfil !== 'revision_cotejo' ? `&perfil=${perfil}` : '';
  const aqui = (hecho) => `acreditacion.html?numero=${encodeURIComponent(numero)}${conPerfil}${hecho ? `&hecho=${hecho}` : ''}`;
  const ORIGEN = { sistema: 'Emitida en este sistema', kobo: 'Registro anterior de la Secretaría (Kobo)', papel: 'Registro anterior de la Secretaría (papel)' };

  /* El correo que sale al cancelar la acreditación (A8; Liber, 14/12/2026; app/correos.js) */
  function correoDeLaCancelacion(datos, a) {
    const p = datos.solicitante.find((x) => x.id === a.solicitante_id);
    APD_CORREO.muestra($('[data-hecho]'), { clave: 'A8', para: 'personal', a: APD_CORREO.de(p), asunto: `Tu acreditación ${a.numero} fue cancelada`,
      lineas: [`Tu acreditación de ${APD.TIPOS[a.tipo_acreditacion].toLowerCase()} ${a.numero} quedó cancelada desde el ${APD.fechaLarga(a.cancelada_en || APD.hoy(datos))}.`,
        `Motivo: ${a.cancelacion_motivo || ''}`, `Fundamento: ${a.cancelacion_fundamento || ''}`,
        'Desde hoy no puedes ejercerla. Si tenías una renovación o una reposición en trámite, también se cancelaron.',
        el('p', { class: 'pendiente', texto: 'Pendiente (P120): la forma de notificación la fija la Dirección Jurídica.' })] });
  }

  /* Aviso de lo que se acaba de hacer (llega en la dirección tras guardar aquí) */
  function avisoHecho(datos, a) {
    if (params.get('hecho') === 'entrega_deshecha' && !a.entregada_en) {
      const c = (datos.correccion || []).filter((x) => x.solicitud_id === a.solicitud_id && x.dato === 'entrega').pop() || {};
      APD.pintaAviso($('[data-hecho]'), 'ok', 'Se deshizo la entrega', 'La credencial vuelve a «Credenciales por entregar». Al entregarla se toman otra fotografía y otro comprobante.', true);
      const p = datos.solicitante.find((x) => x.id === a.solicitante_id);
      APD_CORREO.muestra($('[data-hecho]'), { clave: 'C8', para: 'personal', a: APD_CORREO.de(p), asunto: `Tu credencial ${a.numero} sigue por entregar`,
        lineas: ['La Secretaría había registrado por error la entrega de tu credencial y ya lo corrigió.', `Motivo: ${APD.paraTi(c.motivo || '')}`,
          `Tu acreditación ${a.numero} está vigente. Recoge tu credencial en la oficina del ${APD.sede(datos).nombre}.`, 'Si ya la tienes, comunícate con la Secretaría.'] });
      params.delete('hecho');
      history.replaceState(null, '', `${location.pathname}?${params.toString()}`);
      return;
    }
    if (params.get('hecho') !== 'cancelada') return;
    APD.pintaAviso($('[data-hecho]'), 'info', 'Acreditación cancelada', '«Verificar» ya la muestra como «Cancelada», sin el motivo. La persona la ve cancelada en «Mis trámites», con el motivo y el fundamento.', true);
    correoDeLaCancelacion(datos, a);
    params.delete('hecho');
    history.replaceState(null, '', `${location.pathname}?${params.toString()}`);
  }
  const { guarda, noSeHizo } = P.eventosDeAcreditacion({ numero, perfil, aqui });
  const deAhora = (d) => d.acreditacion.find((x) => x.numero === numero);
  const vigente = (d, a) => ['vigente', 'por_vencer'].includes(APD.situacion(d, a));

  APD.cargar().then((datos) => {
    P.pintaSesion($('[data-sesion-personal]'), 'acreditaciones', perfil);
    $('[data-volver]').href = `acreditaciones.html${perfil !== 'revision_cotejo' ? `?perfil=${perfil}` : ''}`;
    const a = deAhora(datos);
    if (!a) { $('[data-bajada]').textContent = APD.pareceClave(numero) ? `No se encontró la acreditación ${numero}. Vuelva a «Consulta de acreditaciones».` : 'El enlace no trae un número de acreditación válido. Vuelva a «Consulta de acreditaciones».'; return; }
    avisoHecho(datos, a);
    const p = datos.solicitante.find((x) => x.id === a.solicitante_id) || {};
    const sit = APD.situacion(datos, a);
    document.title = `${a.numero} · Personal · Acreditaciones de arbolado urbano`;
    $('#t-acreditacion').textContent = `Acreditación ${a.numero}`;
    $('[data-bajada]').replaceChildren(APD.lineaDatos([APD.TIPOS[a.tipo_acreditacion], APD.nombreCompleto(p)]));
    const v = APD.vigencia(sit, { personal: true });
    $('[data-situacion]').replaceChildren(estado(v.texto, v.tono));
    $('[data-datos]').replaceChildren(APD.datosLista([
      ['Titular', APD.nombreCompleto(p)],
      ['CURP', p.curp || ''],
      ['Acreditación', APD.TIPOS[a.tipo_acreditacion]],
      ['Número de acreditación', a.numero],
      ['Emitida el', fechaCorta(a.emitida_en)],
      ['Vence el', fechaCorta(a.vence_en)],
      ['Origen', ORIGEN[a.origen] || a.origen],
      ['Credencial entregada el', a.origen === 'sistema' ? (a.entregada_en ? fechaCorta(a.entregada_en) : 'Todavía no se entrega') : '']
    ]));

    /* Cancelada: cuándo, quién, el motivo y el fundamento */
    if (a.cancelada_en) {
      $('[data-cancelacion]').replaceChildren(el('h3', { class: 'titulo-bloque', texto: 'Cancelación' }), APD.datosLista([
        ['Cancelada el', fechaCorta(a.cancelada_en, { hora: true })],
        ['Canceló', P.nombreDeCuenta(a.cancelada_por)],
        ['Motivo', a.cancelacion_motivo],
        ['Fundamento', a.cancelacion_fundamento]
      ]));
    }

    /* Cancelar (P120): sólo de una vigente, sólo la Dirección y la administración (perfiles_cancelan_acreditacion; Liber, 15/12/2026) */
    const acciones = [];
    let cancelar = null;
    const abierta = APD.reposicionAbierta(datos, a);
    const renovacion = datos.solicitud.find((s) => s.acreditacion_anterior_id === a.id && s.modalidad === 'renovacion'
      && ['borrador', 'enviada', 'con_observaciones', 'validada_en_linea', 'lista_para_curso', 'inscrita'].includes(s.estado));
    if (!a.cancelada_en && vigente(datos, a)) {
      if (APD.perfilesCancelan(datos).includes(perfil)) {
        cancelar = el('button', { type: 'button', class: 'btn btn-peligro-contorno', texto: 'Cancelar acreditación' });
        cancelar.addEventListener('click', () => {
          $('[data-cancelar-titulo]').textContent = `¿Cancelar la acreditación ${a.numero} de ${APD.nombreCompleto(p)}?`;
          $('[data-cancelar-de]').replaceChildren(...['Deja de estar vigente hoy: con ella ya no se puede trabajar en el arbolado urbano.',
            '«Verificar» la muestra como «Cancelada», sin el motivo.',
            'La persona la ve cancelada en «Mis trámites», con el motivo y el fundamento, y ya no puede renovarla.',
            renovacion ? `Su renovación en trámite (folio ${renovacion.folio}) se cancela.` : '',
            abierta ? 'La reposición de su credencial que está en trámite se cancela.' : ''].filter(Boolean).map((t) => el('li', { texto: t })));
          FormKit.abreDialogo($('#dlg-cancelar'), { foco: '[name="motivo"]' });
        });
        acciones.push(cancelar);
      } else {
        acciones.push(el('p', { class: 'texto-gris', texto: 'Sólo el perfil directivo y la administración del sistema pueden cancelar una acreditación.' }));
      }
    }
    // Emitida y todavía sin entregar: «Entregar la credencial» (P203, 13/12/2026); el directivo sólo consulta (P201)
    const sol = datos.solicitud.find((x) => x.id === a.solicitud_id);
    if (a.origen === 'sistema' && !a.entregada_en && !a.cancelada_en && sol && !P.soloConsultaReposicion(perfil)) {
      acciones.push(el('a', { class: 'btn btn-primario', href: `entregar.html?folio=${encodeURIComponent(sol.folio)}${conPerfil}`, texto: 'Entregar la credencial' }));
    }
    // Entregada por error (C8-10, 23/12/2026): la deshace la Dirección o la administración, si no se ha pedido reponerla
    let deshacer = null;
    if (a.origen === 'sistema' && a.entregada_en && !a.cancelada_en && APD.reabre(datos, perfil) && !APD.reposicionesDe(datos, a).some((r) => r.estado !== 'cancelada')) {
      deshacer = el('button', { type: 'button', class: 'btn btn-secundario', texto: 'Deshacer la entrega' });
      deshacer.addEventListener('click', () => {
        $('[data-deshacer-titulo]').textContent = `¿Deshacer la entrega de la credencial de ${APD.nombreCompleto(p)}?`;
        $('[data-deshacer-de]').replaceChildren(...['La credencial vuelve a estar por entregar. La acreditación sigue vigente, con el mismo número.',
          'Al entregarla se toman otra fotografía y otro comprobante de recepción.', 'Queda en «Datos corregidos» con su motivo, y la persona recibe un correo.'].map((t) => el('li', { texto: t })));
        FormKit.abreDialogo($('#dlg-deshacer-entrega'), { foco: '[name="motivo"]' });
      });
      acciones.push(deshacer);
    }
    // Los documentos de la acreditación (credencial, comprobante de recepción y, si se canceló, el modelo de resolución; 13/12/2026)
    acciones.push(el('a', { class: 'btn btn-secundario', href: `documento.html?numero=${encodeURIComponent(numero)}&perfil=${perfil}`, texto: 'Documentos de la acreditación' }));
    $('[data-acciones]').replaceChildren(...acciones);
    $('[data-acciones]').hidden = !acciones.length;

    /* Dialogo de cancelación: formulario del estándar con motivo y fundamento; el foco inicial va al motivo (primer control
       del diálogo, como en los de baja y cancelación de un grupo: excepción del 20/10/2026) */
    const formC = $('#cancelar');
    const dlg = $('#dlg-cancelar');
    const instC = FormKit.iniciar(formC, {
      enviar(payload) {
        return APD.cargar().then((d1) => {
          const a1 = deAhora(d1);
          if (!a1 || a1.cancelada_en) return Promise.reject(noSeHizo('No se canceló la acreditación', 'ya estaba cancelada'));
          if (!vigente(d1, a1)) return Promise.reject(noSeHizo('No se canceló la acreditación', 'ya no está vigente'));
          return guarda({ tipo: 'cancelar', motivo: payload.datos.motivo, fundamento: payload.datos.fundamento },
            (d2) => (APD.situacion(d2, deAhora(d2)) === 'cancelada' ? null : 'la base no la canceló'), 'No se canceló la acreditación');
        });
      },
      alEnviar() { location.href = aqui('cancelada'); },
      alFallar(err) { if (APD.muestraRechazo(err, formC)) return; const t = $('[data-estado-envio] .aviso-texto', formC); if (err && err.mensaje && t) t.textContent = err.mensaje; }
    });
    dlg.addEventListener('close', () => { formC.reset(); instC.ctx.limpia('motivo'); instC.ctx.limpia('fundamento'); if (cancelar && cancelar.isConnected) cancelar.focus(); });

    const formD = $('#deshacer-entrega');
    const instD = FormKit.iniciar(formD, {
      enviar(payload) {
        return APD.cargar().then((d1) => {
          const a1 = deAhora(d1);
          if (!a1 || !a1.entregada_en) return Promise.reject(noSeHizo('No se deshizo la entrega', 'la credencial ya está por entregar'));
          return guarda({ tipo: 'deshacer_entrega', motivo: payload.datos.motivo },
            (d2) => (deAhora(d2).entregada_en ? 'la acreditación se canceló o la persona pidió reponer su credencial' : null), 'No se deshizo la entrega');
        });
      },
      alEnviar() { location.href = aqui('entrega_deshecha'); },
      alFallar(err) { if (APD.muestraRechazo(err, formD)) return; const t = $('[data-estado-envio] .aviso-texto', formD); if (err && err.mensaje && t) t.textContent = err.mensaje; }
    });
    $('#dlg-deshacer-entrega').addEventListener('close', () => { formD.reset(); instD.ctx.limpia('motivo'); if (deshacer && deshacer.isConnected) deshacer.focus(); });

    /* Reposición de la credencial (P140): la abierta o, si no hay, la última */
    const r = abierta || APD.reposicionesDe(datos, a)[0];
    if (!r) return;
    $('[data-reposicion]').hidden = false;
    $('[data-reposicion-situacion]').replaceChildren(APD.estadoReposicion(r, true));
    $('[data-reposicion-datos]').replaceChildren(APD.datosLista(P.datosReposicion(datos, r)));
    // Se atiende en su propia pantalla (22/12/2026); el directivo sólo la ve aquí (P201)
    if (abierta && !P.soloConsultaReposicion(perfil)) {
      const caja = $('[data-reposicion-acciones]');
      caja.replaceChildren(el('a', { class: 'btn btn-primario', href: `atender-reposicion.html?numero=${encodeURIComponent(numero)}${conPerfil}`, texto: 'Atender la reposición' }));
      caja.hidden = false;
    }
  }).catch(() => { $('[data-bajada]').textContent = 'No se pudo cargar la acreditación. Intente de nuevo más tarde.'; });
}());
