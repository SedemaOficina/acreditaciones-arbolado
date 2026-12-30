/* factura.js · «Cargar la factura» (perfil facturación; decisión D5 de Liber, 13/12/2026). ?folio=APD-S-…
   Después de la cita, con el pago verificado, facturación carga el PDF y el XML de la factura. Del XML se leen el folio
   fiscal, el receptor, el total, la fecha y el método de pago (APD_CFDI); lo leído se muestra con lo que no cuadre con la
   persona, con las mismas reglas que la base (APD.reglaFactura: apd.factura_alta y apd.comprobar_factura). La constancia
   de situación fiscal que cargó la persona (P217) sólo se compara: si su RFC no es el de la factura, se avisa sin
   bloquear (decisión de Liber del 13/12/2026). En la prueba, la constancia sólo se lee si se cargó en este navegador (la
   ficticia común no es de nadie).
   El registro es una SIMULACIÓN: el PDF va a IndexedDB (APD_ARCHIVOS_PRUEBA.guardaDocumento) y lo leído del XML a
   «apd.personal.facturas» (APD_PERSONAL.guardaFactura); app/archivos-prueba.js lo aplica como la base (aplicaFactura).
   En la etapa 3 lo sustituye la API del personal. */
(function () {
  'use strict';
  const { el, fechaCorta } = APD;
  const P = APD_PERSONAL;
  const $ = (s, r) => (r || document).querySelector(s);
  const folio = new URLSearchParams(location.search).get('folio') || '';
  const form = $('#factura');
  const METODO = { PUE: 'en una sola exhibición', PPD: 'en parcialidades' };
  // Facturación o la administración del sistema, que puede hacerlo todo (Liber, 15/12/2026)
  const perfil = P.perfilDePrueba('facturacion');
  const quien = P.quienEs(perfil);
  const conPerfil = perfil !== 'facturacion' ? `&perfil=${perfil}` : '';

  APD.cargar().then((datos) => {
    P.pintaSesion($('[data-sesion-personal]'), 'facturacion', perfil);
    if (conPerfil) $('[data-volver]').href = `facturacion.html?perfil=${perfil}`;
    const s = datos.solicitud.find((x) => x.folio === folio);
    if (!s) { APD_AVISOS.noEncontrado({ que: 'esa solicitud', folio, hacer: [['Ir a «Facturación»', $('[data-volver]').href]] }); return; }
    const p = datos.solicitante.find((x) => x.id === s.solicitante_id) || {};
    const nombre = APD.nombreCompleto(p);
    const o = (datos.organizacion || []).find((x) => x.id === s.organizacion_id);
    $('[data-bajada]').textContent = `${nombre} · ${APD.TIPOS[s.tipo_acreditacion]} · ${APD.MODALIDADES[s.modalidad].toLowerCase()}`;
    $('[data-datos]').replaceChildren(APD.lineaDatos([
      el('strong', { class: 'mono', texto: s.folio }),
      s.factura_con_datos === false ? 'factura a público en general (sin constancia)' : APD.esGobierno(s) && o ? `factura a nombre de ${o.nombre} (gobierno)` : s.factura_en_cita ? 'factura con los datos fiscales de la persona (la pidió en su cita de cotejo documental)' : 'factura con los datos fiscales de la persona',
      s.pago_monto != null ? `cuota ${APD.moneda(s.pago_monto)}${s.reduccion_porcentaje ? `, ya con la reducción de ${s.reduccion_porcentaje} %` : ''}` : '',
      // Sólo si ya se verificó: antes de la cita decía una fecha que no era (auditoría 2026-12-29, C7-04)
      s.lista_para_curso_en || s.estado === 'lista_para_curso' ? `pago verificado el ${fechaCorta(s.lista_para_curso_en || s.estado_desde)}` : ''
    ]));
    // Ya tiene factura, o todavía no tiene el pago verificado: no hay nada que cargar
    if (s.factura_id || s.estado !== 'lista_para_curso') {
      const f = (datos.factura || []).find((x) => x.id === s.factura_id);
      APD.pintaAviso($('[data-hecho]'), f ? 'ok' : 'info', f ? 'Ya tiene su factura' : 'Todavía no se puede facturar',
        f ? `Folio fiscal ${f.folio_fiscal}, a nombre de ${f.nombre_receptor}.` : `La solicitud está «${APD.nombrePersonal(s.estado)}»: la factura se carga después de la cita, con el pago verificado.`);
      if (f && s.estado === 'lista_para_curso' && APD.quitaFacturas(perfil)) ofreceQuitar(f);
      return;
    }
    if (new URLSearchParams(location.search).get('hecho') === 'quitada') avisaQuitada();
    form.hidden = false;

    /* Quitar la factura de la solicitud equivocada (auditoría C8, caso 2, 23/12/2026), con motivo y mientras no tenga grupo. Si
       no ampara a nadie más, su folio fiscal queda libre para la solicitud correcta (la base: apd.factura_retirar) */
    function ofreceQuitar(f) {
      const X = window.APD_EXCEPCIONES;
      const otras = datos.solicitud.filter((x) => x.factura_id === f.id && x.id !== s.id).length;
      const difiere = noCoincide(f);
      if (difiere) FormKit.aviso($('[data-hecho]').appendChild(el('div', { class: 'aviso', 'data-no-coincide': '' })), { tono: 'advertencia', texto: difiere });
      const boton = el('button', { type: 'button', class: 'btn btn-peligro-contorno', texto: 'Quitar esta factura' });
      $('[data-hecho]').after(el('div', { class: 'acciones acciones-izq', 'data-quitar': '' }, [boton]));
      const d = X.dialogo('quitar-factura', {
        alAbrir() {
          $('[data-quitar-titulo]').textContent = `¿Quitar la factura de ${nombre}?`;
          $('[data-quitar-de]').replaceChildren(...[`La solicitud ${folio} vuelve a «Por facturar» hasta que cargue la correcta.`,
            otras ? `La factura sigue amparando a ${APD.plural(otras, 'otra persona', 'otras personas')} de la institución.` : `El folio fiscal ${f.folio_fiscal} queda libre para cargarlo en la solicitud correcta.`,
            'Queda en «Datos corregidos» con su motivo, y la persona recibe un correo.'].map((t) => el('li', { texto: t })));
        },
        enviar(v) {
          const sol = (dd) => dd.solicitud.find((x) => x.folio === folio) || {};
          return X.guardaComprobado({
            folio,
            antes: (d1) => (sol(d1).factura_id !== f.id ? 'la solicitud ya no tiene esta factura' : sol(d1).estado !== 'lista_para_curso' ? 'la persona ya tiene grupo: désela de baja del grupo primero' : null),
            evento: () => ({ tipo: 'quitar_factura', motivo: String(v.motivo || '').trim(), perfil, por: quien.usuario }),
            comprueba: (d2) => (sol(d2).factura_id ? 'la base no la quitó' : null)
          }).then(() => { location.href = P.conHecho(`factura.html?folio=${encodeURIComponent(folio)}${conPerfil}&hecho=quitada`); },
            (e) => Promise.reject(e && e.almacenamiento ? APD.noGuardo('No se quitó la factura', 'el cambio', 'usted')
              : e && e.motivo ? APD.rechazo('No se quitó la factura', `${e.motivo.charAt(0).toLocaleUpperCase('es-MX')}${e.motivo.slice(1)}.`) : e));
        }
      });
      boton.addEventListener('click', () => d.abre());
      d.dlg.addEventListener('close', () => boton.focus());
    }
    function avisaQuitada() {
      const c = (datos.correccion || []).filter((x) => x.solicitud_id === s.id && x.dato === 'factura_quitada').pop();
      if (!c) return;
      APD.pintaAviso($('[data-hecho]'), 'ok', 'Se quitó la factura', `Era la ${c.valor_anterior}. Cargue la factura correcta de ${nombre}.`, true);
      APD_CORREO.muestra($('[data-hecho]'), { clave: 'C8', caso: 'factura', para: 'personal', a: APD_CORREO.de(p), datos: { folio } });
      history.replaceState(null, '', `factura.html?folio=${encodeURIComponent(folio)}${conPerfil}`);
    }
    /* ¿Es la factura de esta persona? (caso 2) La que va a su nombre se compara con su CURP (los 10 primeros caracteres del RFC
       de una persona física son los de la CURP) y con su nombre, en cualquier orden. Avisa, nunca bloquea: puede ser la de su
       empresa. La de gobierno, que puede amparar a varias personas, y la de quien pidió público en general no se comparan */
    function otroTotal(x) {
      if (APD.esGobierno(s) || s.pago_monto == null || Number(x.total) === Number(s.pago_monto)) return '';
      return `El total de la factura es ${APD.moneda(Number(x.total))} y su cuota es ${APD.moneda(Number(s.pago_monto))}.`;
    }
    function noCoincide(x) {
      if (s.factura_con_datos === false || APD.esGobierno(s)) return '';
      // Pidió la factura con sus datos y ésta es a público en general: no le sirve (auditoría 2026-12-29, C8-03)
      if (x.rfc_receptor === 'XAXX010101000') return `${nombre} pidió la factura a su nombre y esta es a público en general. Compruebe que sea la suya.`;
      const palabras = (v) => APD.normalizaBusqueda(v || '').split(/[^a-z0-9ñ]+/i).filter(Boolean).sort().join(' ');
      const rfc = String(x.rfc_receptor || '').length === 13 && p.curp && x.rfc_receptor.slice(0, 10) !== p.curp.slice(0, 10);
      const otroNombre = palabras(x.nombre_receptor) !== palabras(nombre);
      if (!rfc && !otroNombre) return '';
      return `La factura está a nombre de ${x.nombre_receptor} (${x.rfc_receptor}) y la solicitud es de ${nombre}${rfc ? ', cuya CURP no corresponde a ese RFC' : ''}. Compruebe que sea la suya.`;
    }

    let rfcConstancia = '';
    const csf = datos.documento.find((x) => x.solicitud_id === s.id && x.vigente && x.requisito === 'constancia_situacion_fiscal' && x.blob);
    if (csf && window.APD_LECTOR) {
      APD_LECTOR.analiza('constancia_situacion_fiscal', csf.blob, p, APD.hoy(datos)).then((r) => {
        const c = r.datos || {};
        if (r.leido && c.es && c.rfc) { rfcConstancia = String(c.rfc).toUpperCase(); if (ultimaLectura) pintaFactura(ultimaLectura); }
      });
    }
    let ultimaLectura = null;
    let datosVivos = null;
    const caja = $('[data-factura-leida]');
    function pintaFactura(r) {
      ultimaLectura = r;
      caja.replaceChildren();
      if (!r) { caja.hidden = true; return; }
      caja.hidden = false;
      const aviso = (tono, titulo, texto) => {
        const lugar = el('div', { 'data-factura-aviso': tono });
        caja.append(lugar);
        FormKit.aviso(lugar, { tono, titulo, texto });
      };
      if (!r.ok) { aviso('bloqueo', 'No se pudo leer el XML', r.motivo); return; }
      const x = r.datos;
      const [fe, ho] = x.fecha.split('T');
      caja.append(el('p', { class: 'etiqueta' }, [document.createTextNode('Leído del XML')]),
        APD.lineaDatos([x.rfc_receptor, x.nombre_receptor, `folio fiscal ${x.folio_fiscal}`, `total ${APD.moneda(x.total)}`, METODO[x.metodo_pago] || x.metodo_pago,
          `emitida el ${fechaCorta(`${fe}T${ho}-06:00`)}`]));
      const regla = APD.reglaFactura(datosVivos || datos, s, x);
      const avisos = [];
      if (regla.error) avisos.push(regla.error);
      else if (regla.factura) avisos.push(`Es la factura de gobierno que ya ampara a ${APD.plural(regla.otras, 'persona', 'personas')} de la misma institución: se agrega esta persona.`);
      if (!regla.error && s.factura_con_datos !== false && !APD.esGobierno(s) && rfcConstancia && x.rfc_receptor !== rfcConstancia) {
        avisos.push(`El RFC de la factura (${x.rfc_receptor}) no es el de la constancia de situación fiscal que cargó la persona (${rfcConstancia}): revíselo con ella.`);
      }
      const dudas = [noCoincide(x), otroTotal(x)].filter(Boolean).join(' ');
      if (!regla.error && dudas) aviso('advertencia', '¿Es la factura de esta persona?', dudas);
      if (avisos.length) aviso(regla.error ? 'bloqueo' : 'neutro', regla.error ? 'La factura no se puede registrar' : '', avisos.join(' '));
    }
    /* Como el lector de documentos: se vigila la lista de archivos del campo (FormKit.archivos.de), no el evento del
       control, que FormKit vacía al tomar el archivo */
    const xmlCampo = $('[data-campo="factura_xml"]');
    let xmlVisto = null;
    const revisaXml = () => {
      const lista = FormKit.archivos ? FormKit.archivos.de(xmlCampo).filter((a) => a.estado !== 'error') : [];
      const a = lista[lista.length - 1];
      if (!a || !a.blob) { xmlVisto = null; pintaFactura(null); return; }
      if (xmlVisto === a.blob || a.estado !== 'listo' || !window.APD_CFDI) return;
      xmlVisto = a.blob;
      APD.cargar().then((d) => { datosVivos = d; return APD_CFDI.leeArchivo(a.blob); }).then((r) => { if (xmlVisto === a.blob) pintaFactura(r); });
    };
    const zona = xmlCampo.querySelector('[data-archivos]');
    new MutationObserver(revisaXml).observe(zona.querySelector('.lista-arch') || zona, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-estado'] });

    const noGuardo = () => APD.noGuardo('No se registró la factura', 'el registro de prueba', 'usted');
    const otraVez = (motivo) => APD.rechazo('No se registró la factura', `${motivo} No se guardó lo suyo.`,
      { href: `factura.html?folio=${encodeURIComponent(folio)}${conPerfil}`, texto: 'Abrir la solicitud otra vez' }, 'conflicto');
    FormKit.iniciar(form, {
      enviar(payload) {
        const archivo = (campo) => (payload.archivos || []).find((a) => a.campo === campo && a.blob);
        const xml = archivo('factura_xml');
        const pdf = archivo('factura_pago');
        // El XML se guarda tal cual, como apd.factura.xml en la base: la persona lo descarga en «Documentos» (Liber, 22/12/2026)
        return Promise.all([APD.cargar(), xml && window.APD_CFDI ? APD_CFDI.leeArchivo(xml.blob) : null, xml ? xml.blob.text().catch(() => '') : '']).then(([ahora, lectura, xmlTexto]) => {
          const malXml = (mensaje) => Promise.reject({ mensaje, errores: [{ campo: 'factura_xml', mensaje }] });
          // ¿Sigue por facturar? Otra pestaña u otra persona pudo cargarla mientras tanto
          const s2 = ahora.solicitud.find((x) => x.folio === folio);
          if (!s2 || s2.estado !== 'lista_para_curso' || s2.factura_id) return Promise.reject(otraVez('Mientras tenía abierta esta página, la solicitud cambió o ya tiene su factura.'));
          if (!lectura) return malXml('Cargue el XML de la factura.');
          if (!lectura.ok) return malXml(lectura.motivo);
          const regla = APD.reglaFactura(ahora, s2, lectura.datos);
          if (regla.error) return malXml(regla.error);
          const A = typeof APD_ARCHIVOS_PRUEBA !== 'undefined' ? APD_ARCHIVOS_PRUEBA : null;
          if (!A) return Promise.reject(noGuardo());
          const en = new Date().toISOString();
          return A.guardaDocumento(folio, 'factura_pago', pdf, { en, estado: 'aceptado', cargado_por: quien.usuario }).catch(() => Promise.reject(noGuardo())).then(() => {
            if (!P.guardaFactura(folio, { en, datos: lectura.datos, xml_nombre: xml.nombre, xml: xmlTexto, por: quien.usuario })) {
              return A.quitaDocumento(folio, 'factura_pago', en).catch(() => {}).then(() => Promise.reject(noGuardo()));
            }
            // Después: como la respuesta de la API. Si la base no la habría aplicado, se retira y se dice
            return APD.cargar().then((despues) => {
              const s3 = despues.solicitud.find((x) => x.folio === folio);
              const f = s3 && (despues.factura || []).find((x) => x.id === s3.factura_id);
              if (f) return { f, otras: despues.solicitud.filter((x) => x.factura_id === f.id && x.id !== s3.id).length };
              P.retiraFactura(folio, en);
              return A.quitaDocumento(folio, 'factura_pago', en).catch(() => {}).then(() => Promise.reject(otraVez('La base no la registró.')));
            });
          });
        });
      },
      alFallar(e) { if (APD.muestraRechazo(e, form)) return; const t = $('[data-estado-envio] .aviso-texto', form); if (e && e.mensaje && t) t.textContent = e.mensaje; },
      alEnviar(r) {
        form.hidden = true;
        const f = r && r.f;
        APD.pintaAviso($('[data-hecho]'), 'ok', 'Factura registrada',
          el('div', {}, [
            el('p', { texto: f ? `Folio fiscal ${f.folio_fiscal}, a nombre de ${f.nombre_receptor}${r.otras ? `; ampara también a ${APD.plural(r.otras, 'persona', 'personas')} de la misma institución` : ''}.` : 'Se registró la factura.' }),
            el('p', { texto: `${nombre} pasa a la espera de grupo y lo ve en «Mis trámites».` }),
            APD.quitaFacturas(perfil) ? el('p', {}, [document.createTextNode('¿La cargó en la solicitud equivocada? '), el('a', { href: `factura.html?folio=${encodeURIComponent(folio)}${conPerfil}`, texto: 'Quitar esta factura' })]) : '',
            el('p', {}, [el('a', { href: `facturacion.html${conPerfil.replace('&', '?')}`, texto: 'Volver a «Facturación»' })])
          ]), true);
        // El correo de la factura (F1, propuesto; Liber, 14/12/2026): a la persona; en factura de gobierno, a cada persona
        // que ampara
        if (!f) return;
        APD.cargar().then((d) => {
          const amparadas = d.solicitud.filter((x) => x.factura_id === f.id);
          const a = amparadas.map((x) => APD_CORREO.de(d.solicitante.find((y) => y.id === x.solicitante_id))).filter(Boolean);
          APD_CORREO.muestra($('[data-hecho]'), { clave: 'F1', para: 'personal', a });
        });
      }
    });
  }).catch(() => { $('[data-bajada]').textContent = 'No se pudo cargar la solicitud. Intente de nuevo más tarde.'; });
}());
