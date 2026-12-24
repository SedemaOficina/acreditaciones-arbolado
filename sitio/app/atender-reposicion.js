/* atender-reposicion.js · «Atender la reposición» (personal; P140). ?numero=PD-… (la acreditación)
   En su propia pantalla desde el 22/12/2026 (decisión de Liber; antes, al pie de la ficha de la acreditación), con el diseño de
   «Cotejo documental»: la persona y los pasos en una columna y lo que toca hacer al centro.
     1. El acta (pérdida o robo; por deterioro no hay): se ve al lado, en el visor, y se acepta o se dice qué corregir.
     2. El pago y la entrega: con el XML de la factura de la cuota y, por deterioro, al recibir la credencial deteriorada.
   La base vuelve a aplicar todo (apd.reposicion_cambio); en la prueba, app/archivos-prueba.js (aplicaAcreditaciones). El
   directivo sólo consulta (P201). El perfil de la prueba llega en ?perfil=. */
(function () {
  'use strict';
  const { el, fechaCorta } = APD;
  const P = APD_PERSONAL;
  const $ = (s, r) => (r || document).querySelector(s);
  const params = new URLSearchParams(location.search);
  const numero = params.get('numero') || '';
  const perfil = P.perfilDePrueba();
  const aqui = (hecho) => P.conPerfil(`atender-reposicion.html?numero=${encodeURIComponent(numero)}${hecho ? `&hecho=${hecho}` : ''}`, perfil);
  const { guarda, noSeHizo } = P.eventosDeAcreditacion({ numero, perfil, aqui });
  const deAhora = (d) => d.acreditacion.find((x) => x.numero === numero);
  const vigente = (d, a) => ['vigente', 'por_vencer'].includes(APD.situacion(d, a));

  /* El correo de cada paso (A9; Liber, 14/12/2026; app/correos.js): acta con observaciones, acta aceptada, credencial repuesta */
  function correoDeLaReposicion(hecho, datos, a) {
    const p = datos.solicitante.find((x) => x.id === a.solicitante_id);
    const tipo = APD.TIPOS[a.tipo_acreditacion].toLowerCase();
    const r = APD.reposicionesDe(datos, a)[0] || {};
    const A9 = {
      con_observaciones: [`Corrige el acta de tu reposición · ${a.numero}`, ['Tu acta tiene observaciones:', el('blockquote', { class: 'correo-cita', texto: r.observacion || '' }), 'Carga el acta corregida desde «Mis trámites».']],
      acta_aceptada: [`Tu reposición sigue: paga y recoge tu credencial · ${a.numero}`, ['La Secretaría aceptó tu acta.',
        `Paga la cuota de reposición${r.pago_monto != null ? `: ${APD.moneda(r.pago_monto)}` : ''} y recoge tu credencial en la oficina del ${APD.sede(datos).nombre}.`, ...APD_CORREO.dondePagar(datos)]],
      repuesta: [`Tu credencial ${a.numero} fue repuesta`, [`Recibiste tu credencial repuesta: conserva el número ${a.numero} y la vigencia hasta el ${APD.fechaLarga(a.vence_en)}.`,
        r.motivo === 'deterioro' ? 'Entregaste la credencial deteriorada: ya no tiene validez.' : 'La credencial anterior ya no tiene validez.']],
      cancelada: [`Se canceló la reposición de tu credencial · ${a.numero}`, ['La Secretaría canceló la reposición de tu credencial.', `Motivo: ${APD.paraTi(r.observacion || '')}`,
        'Tu acreditación sigue vigente. Si todavía necesitas otra credencial, pídela de nuevo en «Mis trámites».']]
    }[hecho];
    APD_CORREO.muestra($('[data-hecho]'), { clave: 'A9', para: 'personal', a: APD_CORREO.de(p), asunto: A9[0], lineas: [`Acreditación de ${tipo} ${a.numero}.`, ...A9[1]] });
  }
  /* Aviso de lo que se acaba de hacer (llega en la dirección tras guardar aquí) */
  function avisoHecho(datos, a) {
    const hecho = params.get('hecho');
    const textos = {
      acta_aceptada: ['Acta aceptada', 'La persona ve en «Mis trámites» cuánto pagar y dónde recoger su credencial.'],
      con_observaciones: ['Observaciones del acta registradas', 'La persona ve en «Mis trámites» qué corregir y carga el acta corregida.'],
      cancelada: ['Reposición cancelada', 'La acreditación sigue vigente. La persona lo ve en «Mis trámites», con el motivo, y puede pedir otra.'],
      repuesta: ['Credencial repuesta', 'Se registró la entrega con la factura de la cuota. La acreditación conserva su número y su vigencia.']
    };
    const t = Object.hasOwn(textos, hecho || '') ? textos[hecho] : null;
    if (!t) return;
    APD.pintaAviso($('[data-hecho]'), 'ok', t[0], t[1], true);
    correoDeLaReposicion(hecho, datos, a);
    params.delete('hecho');
    history.replaceState(null, '', `${location.pathname}?${params.toString()}`);
  }

  APD.cargar().then((datos) => {
    P.pintaSesion($('[data-sesion-personal]'), 'reposiciones', perfil);
    $('[data-volver]').href = P.conPerfil('reposiciones.html', perfil);
    const mensaje = $('[data-mensaje]');
    const di = (texto) => { $('[data-bajada]').textContent = texto; };
    const enlaceFicha = () => el('a', { class: 'btn btn-secundario', href: P.conPerfil(`acreditacion.html?numero=${encodeURIComponent(numero)}`, perfil), texto: 'Ver la acreditación' });
    const a = deAhora(datos);
    if (!a) { di(APD.pareceClave(numero) ? `No se encontró la acreditación ${numero}. Vuelva a «Reposiciones por atender».` : 'El enlace no trae un número de acreditación válido. Vuelva a «Reposiciones por atender».'); return; }
    const conFicha = (texto) => { di(texto); const caja = $('[data-mensaje-acciones]'); caja.replaceChildren(enlaceFicha()); caja.hidden = false; };
    // El directivo no atiende reposiciones: la ve en la ficha (P201)
    if (P.soloConsultaReposicion(perfil)) { conFicha('Las reposiciones las atiende el personal del Vivero. Puede consultarla en la ficha de la acreditación.'); return; }
    // La abierta o, si no hay, la última
    const r = APD.reposicionAbierta(datos, a) || APD.reposicionesDe(datos, a)[0];
    if (!r) { conFicha(`La acreditación ${numero} no tiene una reposición de su credencial.`); return; }
    avisoHecho(datos, a);
    const p = datos.solicitante.find((x) => x.id === a.solicitante_id) || {};
    document.title = `Atender la reposición · ${APD.nombreCompleto(p)} · Personal · Acreditaciones de arbolado urbano`;
    const deterioro = r.motivo === 'deterioro';
    const abierta = APD.REPOSICION_ABIERTA.includes(r.estado);
    const enActa = ['solicitada', 'con_observaciones'].includes(r.estado);
    const pasos = deterioro ? ['Pago y entrega'] : ['Acta', 'Pago y entrega'];
    P.columnaDeTrabajo(datos, { p, caso: APD.TIPOS[a.tipo_acreditacion], linea: [el('span', { class: 'mono', texto: a.numero }), `vence el ${fechaCorta(a.vence_en)}`],
      detalle: ['Datos de la acreditación', [['Número de acreditación', a.numero], ['Emitida el', fechaCorta(a.emitida_en)], ['Vence el', fechaCorta(a.vence_en)], ['Situación', APD.vigencia(APD.situacion(datos, a), { personal: true }).texto]]],
      pasos: r.estado === 'cancelada' ? [] : pasos, actual: !abierta ? pasos.length : enActa ? 0 : pasos.length - 1 });
    // Abierta en una acreditación que ya no está vigente: no se atiende (apd.reposicion_cambio)
    if (abierta && !vigente(datos, a)) { conFicha('La acreditación ya no está vigente: su credencial no se repone.'); return; }

    mensaje.hidden = true;
    const parte = $(`[data-parte="${!abierta ? 'cerrada' : enActa ? 'acta' : 'entrega'}"]`);
    parte.hidden = false;
    $('[data-reposicion-situacion]', parte).replaceChildren(APD.estadoReposicion(r, true));
    $('[data-reposicion-datos]', parte).replaceChildren(APD.datosLista(P.datosReposicion(datos, r)));
    if (!abierta) {
      $('[data-cerrada-acciones]').replaceChildren(el('a', { class: 'btn btn-secundario', href: P.conPerfil('reposiciones.html', perfil), texto: 'Volver a «Reposiciones por atender»' }), enlaceFicha());
      return;
    }

    /* Cancelarla, mientras no se entrega (23/12/2026; la base: apd.reposicion_cambio, con observación) */
    const formK = $('#cancelar-reposicion');
    const dlgK = $('#dlg-cancelar-reposicion');
    const cancelar = el('button', { type: 'button', class: 'btn btn-peligro-contorno', texto: 'Cancelar la reposición' });
    cancelar.addEventListener('click', () => {
      $('[data-cancelar-titulo]').textContent = `¿Cancelar la reposición de ${APD.nombreCompleto(p)}?`;
      $('[data-cancelar-de]').replaceChildren(...['Ya no se le entrega otra credencial. Su acreditación sigue vigente, con el mismo número.',
        'La persona recibe un correo con el motivo y puede pedir otra reposición.',
        r.estado === 'acta_aceptada' ? 'Si ya pagó la cuota, no la cancele: entréguele la credencial.' : ''].filter(Boolean).map((t) => el('li', { texto: t })));
      FormKit.abreDialogo(dlgK, { foco: '[name="motivo"]' });
    });
    $('[data-cancelar-reposicion]').replaceChildren(cancelar);
    $('[data-cancelar-reposicion]').hidden = false;
    const instK = FormKit.iniciar(formK, {
      enviar(payload) {
        return APD.cargar().then((d1) => {
          if (!APD.reposicionAbierta(d1, deAhora(d1))) return Promise.reject(noSeHizo('No se canceló la reposición', 'ya se entregó o ya estaba cancelada'));
          return guarda({ tipo: 'cancelar_reposicion', quien: 'personal', motivo: payload.datos.motivo },
            (d2) => ((APD.reposicionesDe(d2, deAhora(d2))[0] || {}).estado === 'cancelada' ? null : 'la base no la canceló'), 'No se canceló la reposición');
        });
      },
      alEnviar() { location.href = aqui('cancelada'); },
      alFallar(err) { if (APD.muestraRechazo(err, formK)) return; const t = $('[data-estado-envio] .aviso-texto', formK); if (err && err.mensaje && t) t.textContent = err.mensaje; }
    });
    dlgK.addEventListener('close', () => { formK.reset(); instK.ctx.limpia('motivo'); cancelar.focus(); });

    /* El acta: la cargada en este navegador se abre de aquí; la de los ficticios es un PDF ficticio, el mismo para todas. En
       computadora, al revisarla, se ve al lado; en teléfono, con «Ver el acta» */
    if (!deterioro) {
      const nombreActa = r.acta_nombre_archivo || r.acta_nombre_original || 'Acta';
      const archivo = { url: 'datos/documentos/acta_reposicion.pdf', titulo: 'Acta', archivo: nombreActa };
      const verActa = el('a', { class: 'btn-enlace', href: archivo.url, target: '_blank', rel: 'noopener', 'data-ver-acta': '', texto: 'Ver el acta' });
      const conVisor = Boolean(FormKit.visor);
      verActa.addEventListener('click', (e) => { if (conVisor && !e.ctrlKey && !e.metaKey) { e.preventDefault(); FormKit.visor.abre(archivo, verActa); } });
      $('[data-reposicion-datos]', parte).append(el('p', { class: 'ver-acta' }, [verActa]));
      const muestra = () => { if (enActa && conVisor && FormKit.visor.enComputadora()) FormKit.visor.abre(archivo, null); };
      const A = typeof APD_ARCHIVOS_PRUEBA !== 'undefined' ? APD_ARCHIVOS_PRUEBA : null;
      if (A && r.acta_en) {
        A.documentos(`reposicion:${a.numero}`).then((docs) => {
          const doc = docs.find((x) => x.cargado_en === r.acta_en && x.blob);
          if (doc) { archivo.url = verActa.href = URL.createObjectURL(doc.blob); archivo.tipo = doc.blob.type; }
        }).catch(() => {}).then(muestra);
      } else muestra();
    }
    if (r.estado === 'con_observaciones') {
      $('#t-acta').textContent = 'El acta tiene observaciones';
      $('#acta').replaceWith(el('p', { class: 'texto-gris', texto: 'Esperando el acta corregida de la persona.' }));
      return;
    }

    /* Revisar el acta */
    const formA = $('#acta');
    if (r.estado === 'solicitada') {
      FormKit.iniciar(formA, {
        enviar(payload) {
          const decision = payload.datos.decision;
          return APD.cargar().then((d1) => {
            const r1 = APD.reposicionAbierta(d1, deAhora(d1));
            if (!r1 || r1.estado !== 'solicitada') return Promise.reject(noSeHizo('No se registró la revisión del acta', 'el acta ya se revisó o la reposición cambió'));
            return guarda({ tipo: 'acta', resultado: decision, observacion: payload.datos.observacion || '' },
              (d2) => { const r2 = APD.reposicionAbierta(d2, deAhora(d2)); return r2 && r2.estado === decision ? null : 'la base no la registró'; }, 'No se registró la revisión del acta');
          // Desde el estándar 1.8.0 (B5-05) una respuesta que no es objeto llega a alEnviar como {}: la decisión va en uno
          }).then(() => ({ decision }));
        },
        alEnviar(r) { location.href = aqui(r.decision); },
        alFallar(err) { if (APD.muestraRechazo(err, formA)) return; const t = $('[data-estado-envio] .aviso-texto', formA); if (err && err.mensaje && t) t.textContent = err.mensaje; }
      });
    }

    /* Entregar la credencial repuesta, con el XML de la factura de la cuota (bloque 3 de facturación, decisión de Liber del
       13/12/2026): los datos se leen del XML, como en «Cargar la factura»; la base los vuelve a leer y aplica sus reglas */
    const formE = $('#entrega');
    if (r.estado === 'acta_aceptada') {
      if (deterioro) $('[data-solo-deterioro]', formE).setAttribute('data-requerido', '');
      if (deterioro) $('.ayuda-bloque', formE).textContent = 'Cuando llegue con su pago y la credencial deteriorada: verifique su identificación oficial, recíbale la deteriorada y cargue el XML de la factura.';
      else $('[data-solo-deterioro]', formE).remove();
      const METODO = { PUE: 'una sola exhibición', PPD: 'en parcialidades' };
      const caja = $('[data-factura-leida]', formE);
      const pintaFactura = (lectura, d) => {
        caja.replaceChildren();
        if (!lectura) { caja.hidden = true; return; }
        caja.hidden = false;
        const aviso = (titulo, texto) => { const lugar = el('div', { 'data-factura-aviso': 'bloqueo' }); caja.append(lugar); FormKit.aviso(lugar, { tono: 'bloqueo', titulo, texto }); };
        if (!lectura.ok) { aviso('No se pudo leer el XML', lectura.motivo); return; }
        const x = lectura.datos;
        caja.append(el('p', { class: 'etiqueta', texto: 'Leído del XML' }),
          APD.lineaDatos([x.rfc_receptor, x.nombre_receptor, `folio fiscal ${x.folio_fiscal}`, `total ${APD.moneda(x.total)}`, METODO[x.metodo_pago] || x.metodo_pago]));
        const regla = APD.reglaFacturaReposicion(d, APD.reposicionAbierta(d, deAhora(d)) || r, x);
        if (regla.error) aviso('La factura no se puede registrar', regla.error);
      };
      /* Se vigila la lista de archivos del campo (FormKit.archivos.de), no el evento del control, que FormKit vacía */
      const xmlCampo = $('[data-campo="factura_xml"]', formE);
      let xmlVisto = null;
      const revisaXml = () => {
        const lista = FormKit.archivos ? FormKit.archivos.de(xmlCampo).filter((x) => x.estado !== 'error') : [];
        const ax = lista[lista.length - 1];
        if (!ax || !ax.blob) { xmlVisto = null; pintaFactura(null); return; }
        if (xmlVisto === ax.blob || ax.estado !== 'listo' || !window.APD_CFDI) return;
        xmlVisto = ax.blob;
        Promise.all([APD.cargar(), APD_CFDI.leeArchivo(ax.blob)]).then(([d, lectura]) => { if (xmlVisto === ax.blob) pintaFactura(lectura, d); });
      };
      const zona = xmlCampo.querySelector('[data-archivos]');
      FormKit.iniciar(formE, {
        enviar(payload) {
          const xml = (payload.archivos || []).find((x) => x.campo === 'factura_xml' && x.blob);
          return Promise.all([APD.cargar(), xml && window.APD_CFDI ? APD_CFDI.leeArchivo(xml.blob) : null]).then(([d1, lectura]) => {
            const malXml = (mensaje) => Promise.reject({ mensaje, errores: [{ campo: 'factura_xml', mensaje }] });
            const r1 = APD.reposicionAbierta(d1, deAhora(d1));
            if (!r1 || r1.estado !== 'acta_aceptada') return Promise.reject(noSeHizo('No se registró la entrega', 'la reposición cambió'));
            if (!lectura) return malXml('Cargue el XML de la factura.');
            if (!lectura.ok) return malXml(lectura.motivo);
            const regla = APD.reglaFacturaReposicion(d1, r1, lectura.datos);
            if (regla.error) return malXml(regla.error);
            return guarda({ tipo: 'repuesta', factura: { datos: lectura.datos, xml_nombre: xml.nombre }, devuelta: r1.motivo === 'deterioro' && payload.datos.devuelta === 'si' },
              (d2) => (APD.reposicionesDe(d2, deAhora(d2))[0].estado === 'repuesta' ? null : 'la base no la registró'), 'No se registró la entrega');
          });
        },
        alEnviar() { location.href = aqui('repuesta'); },
        alFallar(err) { if (APD.muestraRechazo(err, formE)) return; const t = $('[data-estado-envio] .aviso-texto', formE); if (err && err.mensaje && t) t.textContent = err.mensaje; }
      });
      new MutationObserver(revisaXml).observe(zona.querySelector('.lista-arch') || zona, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-estado'] });
    }
  }).catch(() => { $('[data-bajada]').textContent = 'No se pudo cargar la reposición. Intente de nuevo más tarde.'; });
}());
