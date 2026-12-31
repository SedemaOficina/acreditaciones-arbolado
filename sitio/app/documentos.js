/* documentos.js · Los documentos que produce el trámite (13/12/2026, a pedido de Liber: «todos los documentos»)

   Cada documento es una hoja tamaño carta (la credencial, del tamaño de una tarjeta) que se imprime o se guarda como PDF
   desde el navegador, igual que el acuse. Se arma con los mismos datos que «Mis trámites» y las pantallas del personal
   (APD.cargar: los ficticios más lo hecho en este navegador), así que en el recorrido del trámite salen con lo que la
   persona capturó. En el SIA los genera el servidor con la misma información.

   Dirección: documento.html?doc=<clave>&folio=<solicitud> | &numero=<acreditación> | &grupo=<folio del grupo>
   Sin ?doc=, la lista de los documentos que ya existen para esa solicitud, acreditación o grupo.
   Con ?perfil= (lo pone el menú de pruebas), la pantalla es del personal y ve cualquier documento; sin él, la persona
   sólo ve los de sus propios trámites, y nunca los internos (lista de asistencia, carátula del expediente).

   Ningún documento de la prueba tiene validez: todos llevan la franja «Versión de prueba · sin validez oficial». La
   factura es la que cargó Facturación: su PDF, tal cual (Liber, 21/12/2026: «si carga un PDF de factura real, ahí debería
   de salir»); sólo cuando no hay PDF (los ficticios) se arma una muestra con lo leído del XML. La
   resolución de cancelación es un modelo (la redacta la Dirección Jurídica). Las citas normativas son las verificadas
   contra el texto vigente: artículo 111 de la Ley Ambiental de la Ciudad de México y numeral 5.5 de la NADF-001-RNAT-2015;
   los artículos de los Lineamientos son los del anteproyecto y pueden cambiar; su versión se escribe una sola vez, en LINEAMIENTOS. */
(function () {
  'use strict';
  // La versión de trabajo del anteproyecto de Lineamientos que citan los documentos: solo se escribe aquí
  const LINEAMIENTOS = '0.20';
  const { el, fechaCorta, fechaLarga } = APD;
  const $ = (s, r) => (r || document).querySelector(s);
  const params = new URLSearchParams(location.search);
  const DOC = params.get('doc') || '';
  const FOLIO = params.get('folio') || '';
  const NUMERO = params.get('numero') || '';
  const GRUPO = params.get('grupo') || '';
  const P = window.APD_PERSONAL;
  const PERSONAL = Boolean(params.get('perfil')) && P && P.perfilDePrueba() === params.get('perfil');
  const perfil = PERSONAL ? params.get('perfil') : '';
  const conPerfil = PERSONAL ? `&perfil=${encodeURIComponent(perfil)}` : '';

  /* ----- Ayudas ----- */
  const nombre = (p) => APD.nombreCompleto(p || {});
  const req = (datos) => Object.fromEntries(datos.requisito.map((r) => [r.clave, r.nombre]));
  /* El lugar del curso, con la dirección si está en la sede */
  const lugarCurso = (datos, g) => { const l = APD.lugarDelGrupo(datos, g); const d = APD.sede(datos).direccion; return d && APD.enLaSede(datos, l) ? `${l}, ${d}` : l; };
  const sedeTexto = (datos) => { const s = APD.sede(datos); return s.direccion ? `${s.nombre}, ${s.direccion}` : s.nombre; };
  const pendiente = (texto) => el('span', { class: 'doc-pendiente', texto: `[${texto}]` });
  const parrafo = (texto, clase) => el('p', { class: clase, texto });
  const seccion = (titulo, hijos) => el('section', { class: 'doc-seccion' }, [el('h3', { class: 'doc-subtitulo', texto: titulo }), ...[].concat(hijos)]);
  const tabla = (encabezados, filas, clase) => el('table', { class: `doc-tabla ${clase || ''}` }, [
    el('thead', {}, [el('tr', {}, encabezados.map((h) => el('th', { scope: 'col', texto: h })))]),
    el('tbody', {}, filas.map((f) => el('tr', {}, f.map((c) => (typeof c === 'string' || typeof c === 'number' ? el('td', { texto: String(c) }) : el('td', {}, [c]))))))
  ]);
  const firma = (quien, cargo) => el('div', { class: 'doc-firma' }, [el('div', { class: 'doc-firma-linea' }), el('p', { class: 'doc-firma-nombre', texto: quien }), cargo ? el('p', { class: 'doc-firma-cargo', texto: cargo }) : null]);
  const ahoraSimulado = (datos) => `${APD.hoy(datos)}T${new Date().toLocaleTimeString('en-GB', { timeZone: 'America/Mexico_City', hour12: false }).slice(0, 5)}:00-06:00`;
  const TITULAR = 'Persona titular de la Secretaría del Medio Ambiente';
  /* Quién firma la credencial: parámetros credencial_firmante_nombre y credencial_firmante_cargo (nivel B, con fundamento;
     Liber, 13/12/2026: el cargo cambia, así que no se fija en el código). Mientras alguno siga «[pendiente]» o no exista,
     el cargo de la NADF-001-RNAT-2015 (num. 5.5) y el marcador visible del nombre (decisión del 13/12/2026). */
  const firmante = (datos) => {
    if (typeof APD.firmante === 'function') return APD.firmante(datos) || null;
    const t = (k) => { const v = String(APD.parametroTexto(datos, k) || '').trim(); return v && !/\[pendiente/i.test(v) ? v : ''; };
    const nombre = t('credencial_firmante_nombre'); const cargo = t('credencial_firmante_cargo');
    return nombre && cargo ? { nombre, cargo } : null;
  };

  /* ----- Qué hay: la solicitud, su persona, su grupo, su acreditación ----- */
  function contexto(datos) {
    const s = FOLIO ? datos.solicitud.find((x) => x.folio === FOLIO) : null;
    const a = NUMERO ? datos.acreditacion.find((x) => x.numero === NUMERO) : (s ? datos.acreditacion.find((x) => x.solicitud_id === s.id) : null);
    const sol = s || (a && a.solicitud_id ? datos.solicitud.find((x) => x.id === a.solicitud_id) : null);
    const persona = datos.solicitante.find((p) => p.id === ((sol && sol.solicitante_id) || (a && a.solicitante_id)));
    const ins = sol ? datos.inscripcion.filter((i) => i.solicitud_id === sol.id).sort((x, y) => String(x.inscrita_en).localeCompare(String(y.inscrita_en))).pop() : null;
    const grupo = GRUPO ? datos.grupo.find((g) => g.folio === GRUPO) : (ins ? datos.grupo.find((g) => g.id === ins.grupo_id) : null);
    // Con grupo, las reglas que guardó al crearse: cambiar el curso no altera los documentos de un grupo anterior
    // (auditoría 2026-12-29, F2-01 y B3-05)
    const curso = grupo ? APD.cursoDelGrupo(datos, grupo) : sol ? APD.curso(datos, sol.tipo_acreditacion, sol.modalidad) : null;
    const examen = ins ? datos.examen.find((x) => x.inscripcion_id === ins.id) : null;
    const fac = sol && sol.factura_id ? (datos.factura || []).find((x) => x.id === sol.factura_id) || null : null;
    return { s: sol, a, persona, ins, grupo, curso, examen, fac };
  }

  /* ----- El catálogo de documentos: clave, título, para quién, cuándo existe y cómo se arma ----- */
  const DOCUMENTOS = [
    { clave: 'acuse', titulo: 'Acuse de la solicitud', de: 'persona', hay: (c) => c.s && c.s.enviada_en, arma: acuse },
    { clave: 'observaciones', titulo: 'Notificación de observaciones', de: 'persona', hay: (c) => c.s && c.s.estado === 'con_observaciones', arma: observaciones },
    { clave: 'cierre', titulo: 'Notificación de rechazo o cierre', de: 'persona', hay: (c) => c.s && ['rechazada', 'concluida_sin_atender', 'cancelada'].includes(c.s.estado), arma: cierre },
    { clave: 'cita', titulo: 'Cita de cotejo documental y datos de pago', de: 'persona', hay: (c) => c.s && c.s.cita_en, arma: cita },
    { clave: 'pago', titulo: 'Datos para tu pago', de: 'persona', hay: (c) => c.pago, arma: hojaPago },
    { clave: 'factura', titulo: 'Factura de la cuota', de: 'persona', hay: (c) => c.s && c.fac, arma: factura },
    { clave: 'curso', titulo: 'Aviso del grupo y fechas del curso', de: 'persona', hay: (c) => c.s && c.grupo && c.grupo.fecha_inicio && ['confirmado', 'en_curso', 'concluido'].includes(c.grupo.estado) && c.ins && (c.ins.activa || c.examen), arma: curso },
    { clave: 'resultado', titulo: 'Resultado de la evaluación', de: 'persona', hay: (c) => c.s && (c.examen || c.s.estado === 'sin_derecho_examen'), arma: resultado },
    { clave: 'credencial', titulo: 'Credencial', de: 'persona', hay: (c) => c.a, arma: credencial },
    { clave: 'recepcion', titulo: 'Comprobante de recepción de la credencial', de: 'persona', hay: (c) => c.a, arma: recepcion },
    { clave: 'cancelacion', titulo: 'Resolución de cancelación (modelo)', de: 'persona', hay: (c) => c.a && c.a.cancelada_en, arma: cancelacion },
    { clave: 'asistencia', titulo: 'Lista de asistencia del grupo', de: 'personal', hay: (c) => c.grupo && c.grupo.fecha_inicio, arma: asistencia },
    { clave: 'expediente', titulo: 'Carátula del expediente', de: 'personal', hay: (c) => c.persona, arma: expediente }
  ];
  // La factura sin su PDF (los ficticios) es una muestra armada con lo leído del XML: el título lo dice
  const tituloDe = (d, c) => (d.clave === 'factura' && !c.pdf ? `${d.titulo} (muestra)`
    : d.clave === 'cita' && APD_PAGO.yaPago(c.s) ? 'Cita de cotejo documental' : d.titulo);
  const visibles = (c) => DOCUMENTOS.filter((d) => (PERSONAL || d.de === 'persona') && d.hay(c));
  const enlace = (d) => `documento.html?doc=${d.clave}${FOLIO ? `&folio=${encodeURIComponent(FOLIO)}` : ''}${NUMERO ? `&numero=${encodeURIComponent(NUMERO)}` : ''}${GRUPO ? `&grupo=${encodeURIComponent(GRUPO)}` : ''}${conPerfil}`;

  /* ----- La hoja: membrete, franja de prueba, título, cuerpo y pie ----- */
  function hoja(datos, { titulo, subtitulo, asunto, folioDoc, cuerpo, clase, fecha }) {
    return el('article', { class: `doc-hoja ${clase || ''}`, 'aria-labelledby': 'doc-titulo' }, [
      el('header', { class: 'doc-membrete' }, [
        el('img', { class: 'doc-logo', src: 'formkit/imagenes/logotipo-sedema.png', width: '477', height: '96', alt: 'Gobierno de la Ciudad de México · Secretaría del Medio Ambiente' }),
        el('div', { class: 'doc-membrete-texto' }, [
          el('p', { class: 'doc-membrete-1', texto: 'SECRETARÍA DEL MEDIO AMBIENTE' }),
          el('p', { class: 'doc-membrete-2', texto: 'Acreditaciones de arbolado urbano' }),
          folioDoc ? el('p', { class: 'doc-membrete-3', texto: folioDoc }) : null
        ])
      ]),
      el('p', { class: 'doc-prueba', texto: 'VERSIÓN DE PRUEBA · SIN VALIDEZ OFICIAL' }),
      el('p', { class: 'doc-fecha', texto: `Ciudad de México, a ${fechaLarga(fecha || APD.hoy(datos))}` }),
      el('h2', { class: 'doc-titulo', id: 'doc-titulo', texto: titulo }),
      subtitulo ? el('p', { class: 'doc-subtitulo-centro', texto: subtitulo }) : null,
      asunto ? el('div', { class: 'doc-asunto' }, [el('strong', { texto: 'Asunto: ' }), document.createTextNode(asunto)]) : null,
      ...cuerpo,
      el('footer', { class: 'doc-pie' }, [
        el('p', { texto: `Generado por el sistema de acreditaciones el ${fechaLarga(ahoraSimulado(datos), { hora: true })} (fecha simulada de la prueba).` }),
        el('p', { texto: 'Secretaría del Medio Ambiente de la Ciudad de México · Sistema de Información Ambiental.' })
      ])
    ]);
  }
  const datosPersona = (datos, c) => APD.datosLista([
    ['Nombre', nombre(c.persona)],
    ['CURP', c.persona && c.persona.curp],
    c.s ? ['Folio de la solicitud', c.s.folio] : null,
    c.s ? ['Acreditación', `${APD.TIPOS[c.s.tipo_acreditacion]} · ${APD.MODALIDADES[c.s.modalidad].toLowerCase()}`] : null
  ].filter(Boolean));

  /* 1 · Acuse de la solicitud (art. de envío y folio del anteproyecto: la Plataforma asigna folio y emite acuse) */
  function acuse(datos, c) {
    const R = req(datos);
    // Sólo lo que la persona cargó hasta el envío, como estaba ese día: lo de después (correcciones, factura, fotografía de la
    // credencial, comprobante de recepción) no lo envió en su solicitud (auditoría 2026-12-29, B3-01). En el SIA, el servidor
    // guarda el acuse fijo.
    const momento = (iso) => new Date(iso).getTime();
    const hastaElEnvio = datos.documento.filter((d) => d.solicitud_id === c.s.id && momento(d.cargado_en) <= momento(c.s.enviada_en))
      .sort((a, b) => momento(a.cargado_en) - momento(b.cargado_en));
    const docs = [...new Map(hastaElEnvio.map((d) => [d.requisito, d])).values()];
    return hoja(datos, { titulo: 'ACUSE DE RECIBO', subtitulo: 'Solicitud de acreditación', folioDoc: c.s.folio, fecha: c.s.enviada_en,
      asunto: `Recepción de la solicitud ${c.s.folio}.`,
      cuerpo: [
        parrafo('La Secretaría del Medio Ambiente recibió tu solicitud de acreditación por medio de la Plataforma, con los datos y documentos siguientes.'),
        datosPersona(datos, c),
        APD.datosLista([['Fecha y hora de envío', fechaLarga(c.s.enviada_en, { hora: true })]]),
        seccion('Documentos enviados', docs.length
          ? tabla(['Documento', 'Archivo', 'Cargado el'], docs.map((d) => [R[d.requisito] || d.requisito, d.nombre_archivo || d.nombre_original || '', fechaCorta(d.cargado_en)]))
          : parrafo('Sin documentos registrados.', 'texto-gris')),
        seccion('Qué sigue', el('ol', { class: 'doc-pasos' }, [
          el('li', { texto: `La Secretaría revisa tu solicitud en un máximo de ${APD.parametro(datos, 'dias_habiles_revision') || 10} días hábiles.` }),
          el('li', { texto: 'Si algo falta, recibes observaciones en «Mis trámites»; si todo está bien, tu cita de cotejo documental.' })
        ]))
      ] });
  }

  /* 2 · Notificación de observaciones */
  function observaciones(datos, c) {
    const R = req(datos);
    const obs = datos.documento.filter((d) => d.solicitud_id === c.s.id && d.vigente && d.estado === 'con_observacion' && d.observacion);
    const oport = APD.oportunidades(datos, c.s);
    const ampliado = APD.ampliacionCorreccion(datos, c.s);
    return hoja(datos, { titulo: 'NOTIFICACIÓN DE OBSERVACIONES', folioDoc: c.s.folio, asunto: `Observaciones a la solicitud ${c.s.folio}.`,
      cuerpo: [
        datosPersona(datos, c),
        parrafo(`En la revisión de tu solicitud, la Secretaría encontró lo siguiente (${fechaLarga(c.s.estado_desde)}):`),
        tabla(['Documento', 'Observación'], obs.map((d) => [R[d.requisito] || d.requisito, d.observacion])),
        APD.datosLista([['Corrige a más tardar el', fechaLarga(APD.limiteCorreccion(datos, c.s))]]),
        ampliado ? parrafo(`Tu plazo se amplió porque el sistema falló el ${ampliado.dias.map((x) => fechaCorta(x)).join(' y el ')}.`) : null,
        oport ? parrafo(oport.texto) : null,
        parrafo('Corrige los documentos señalados en «Mis trámites» y reenvía tu solicitud. Si no la reenvías dentro del plazo, la solicitud se cierra.')
      ] });
  }

  /* 3 · Notificación de rechazo o cierre, con su motivo */
  function cierre(datos, c) {
    const titulo = { rechazada: 'NOTIFICACIÓN DE RECHAZO', cancelada: 'NOTIFICACIÓN DE CANCELACIÓN DE LA SOLICITUD', concluida_sin_atender: 'NOTIFICACIÓN DE CIERRE DE LA SOLICITUD' }[c.s.estado];
    return hoja(datos, { titulo, folioDoc: c.s.folio, asunto: `Conclusión de la solicitud ${c.s.folio}.`,
      cuerpo: [
        datosPersona(datos, c),
        APD.datosLista([['Fecha', fechaLarga(c.s.estado_desde)]]),
        seccion('Motivo', parrafo(APD.paraTi(c.s.motivo_cierre || '') || 'Sin motivo registrado.', 'con-renglones')),
        parrafo(c.s.estado === 'rechazada' ? 'Puedes iniciar una solicitud nueva si cuentas con los requisitos.' : 'Puedes iniciar una solicitud nueva cuando lo decidas.')
      ] });
  }

  /* 4 · Cita de cotejo con los datos de pago; sin ellos si el pago ya se verificó (cotejo documental regresado) */
  function cita(datos, c) {
    const monto = APD.montoDelCurso(datos, c.s);
    const pago = APD.pago(datos);
    const pagada = APD_PAGO.yaPago(c.s);
    return hoja(datos, { titulo: 'CITA DE COTEJO DOCUMENTAL', subtitulo: pagada ? '' : 'Y DATOS PARA EL PAGO', folioDoc: c.s.folio, asunto: pagada ? 'Cita para repetir el cotejo documental.' : 'Cita para el cotejo documental y verificación del pago.',
      cuerpo: [
        datosPersona(datos, c),
        el('div', { class: 'doc-recuadro' }, [APD.datosLista([
          ['Fecha y hora', fechaLarga(c.s.cita_en, { hora: true })],
          ['Lugar', sedeTexto(datos)]
        ])]),
        pagada ? parrafo('No pagues otra vez: lleva el comprobante del pago que ya hiciste.') : seccion('Datos para el pago', [APD.datosLista([
          ['Concepto', c.curso && c.curso.pago_concepto],
          ['Monto', monto.texto || 'Sin monto'],
          ['Reducción', monto.reduccion],
          ['Referencia', c.s.pago_referencia]
        ]), pago.instrucciones ? parrafo(pago.instrucciones) : null,
        pago.cuenta.length ? APD.datosLista(pago.cuenta) : el('p', {}, [pendiente('Pendiente: banco y cuenta')]),
        parrafo('Paga antes de tu cita. En la cita la Secretaría verifica tu pago; después Facturación emite tu factura y te avisamos por correo.')]),
        seccion('Lleva a tu cita', el('ol', { class: 'doc-pasos' }, [
          el('li', { texto: 'Tu identificación oficial vigente.' }),
          el('li', { texto: 'Los originales de los documentos que cargaste, sin copias.' }),
          el('li', { texto: pagada ? 'El comprobante del pago que ya hiciste, impreso.' : 'El comprobante de tu pago, impreso.' }),
          // Quien pidió factura a público en general puede pedirla a su nombre en la cita (0.126; Liber, ficha del 21/12/2026)
          c.s.factura_con_datos === false ? el('li', { texto: 'Si ahora quieres tu factura a tu nombre, tu constancia de situación fiscal.' }) : null
        ].filter(Boolean))),
        parrafo('Si no te presentas, se te asigna una cita nueva; si tampoco te presentas a esa, tu solicitud se cierra.', 'texto-gris')
      ] });
  }

  /* 4 bis · Los datos para pagar, solos, para llevarlos a la ventanilla (pago.js; Liber, 22/12/2026) */
  function hojaPago(datos, c) {
    return hoja(datos, { titulo: 'DATOS PARA TU PAGO', folioDoc: c.pago.folio,
      cuerpo: [el('div', { class: 'doc-recuadro' }, [APD.datosLista(c.pago.renglones)]), c.pago.instrucciones ? parrafo(c.pago.instrucciones) : null].filter(Boolean) });
  }

  /* 5 · Factura de la cuota. La factura (CFDI) la emite el sistema de facturación de la Secretaría y Facturación carga su
     PDF y su XML desde su bandeja (bloque 3 de facturación). Si su PDF está (c.pdf), se muestra ése, hoja por hoja con
     pdf.js (el del visor), y se descarga tal cual; sin PDF (los ficticios), una MUESTRA con lo leído del XML. */
  function factura(datos, c) {
    if (c.pdf) return facturaReal(c);
    const f = c.fac || {};
    const importe = f.total != null ? f.total : APD.montoDelCurso(datos, c.s).importe;
    return hoja(datos, { titulo: 'FACTURA', subtitulo: 'MUESTRA SIN VALIDEZ FISCAL', clase: 'doc-muestra', folioDoc: f.folio_fiscal,
      asunto: 'Pago de derechos por la acreditación.',
      cuerpo: [
        el('p', { class: 'doc-marca', texto: 'Muestra. La factura real la emite el sistema de facturación de la Secretaría (CFDI) y Facturación carga su PDF y su XML después de la cita de cotejo documental.' }),
        seccion('Emisor', APD.datosLista([['Nombre', 'Secretaría del Medio Ambiente de la Ciudad de México'], ['RFC', f.rfc_emisor || 'Sin dato en la prueba']])),
        seccion('Receptor', APD.datosLista([['RFC', f.rfc_receptor], ['Nombre o razón social', f.nombre_receptor]])),
        tabla(['Cantidad', 'Concepto', 'Importe'], [['1', (c.curso && c.curso.pago_concepto) || 'Acreditación', importe != null ? APD.moneda(importe) : '—']]),
        APD.datosLista([['Folio fiscal', f.folio_fiscal], ['Solicitud', c.s.folio], ['Referencia de pago', c.s.pago_referencia]])
      ] });
  }

  function facturaReal(c) {
    const f = c.fac || {};
    const hojas = el('div', { class: 'doc-factura-hojas', 'data-factura-hojas': '' }, [el('p', { class: 'texto-gris', texto: 'Cargando la factura…' })]);
    pintaPdf(c.pdf.blob, hojas);
    return el('section', { class: 'doc-factura-real', 'aria-labelledby': 'doc-titulo' }, [
      el('h2', { class: 'titulo-paso', id: 'doc-titulo', texto: 'Factura de la cuota' }),
      el('p', { class: 'bajada', texto: `Folio fiscal ${f.folio_fiscal || '—'}, a nombre de ${f.nombre_receptor || '—'}.` }),
      hojas
    ]);
  }
  /* Las hojas del PDF como imágenes (la página no admite <object> ni marcos de blob: por su política de seguridad). pdf.js
     se carga sólo aquí; si no se puede, queda el botón de descarga y se dice. */
  let pdfjs = null;
  function cargaPdfjs() {
    if (pdfjs) return Promise.resolve(pdfjs);
    const base = new URL('vendor/pdfjs-dist/', document.baseURI).href;
    return import(new URL('pdf.min.mjs', base).href).then((m) => { m.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', base).href; pdfjs = m; return m; });
  }
  async function pintaPdf(blob, caja) {
    const falla = () => caja.replaceChildren(el('p', { class: 'texto-gris', 'data-factura-sin-vista': '', texto: 'No se pudo mostrar la factura aquí. Descárgala con el botón de arriba.' }));
    try {
      const m = await cargaPdfjs();
      const base = new URL('vendor/pdfjs-dist/', document.baseURI).href;
      const doc = await m.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false, standardFontDataUrl: new URL('standard_fonts/', base).href }).promise;
      const total = doc.numPages;
      const imgs = [];
      for (let i = 1; i <= total; i++) {
        const pag = await doc.getPage(i);
        const v = pag.getViewport({ scale: 2 });
        const lienzo = document.createElement('canvas');
        lienzo.width = Math.ceil(v.width); lienzo.height = Math.ceil(v.height);
        await pag.render({ canvasContext: lienzo.getContext('2d'), viewport: v }).promise;
        const hecha = await new Promise((ok) => lienzo.toBlob(ok, 'image/png'));
        imgs.push(el('img', { class: 'doc-factura-hoja', src: URL.createObjectURL(hecha), width: String(lienzo.width), height: String(lienzo.height),
          alt: total > 1 ? `Factura, hoja ${i} de ${total}` : 'Factura' }));
      }
      doc.destroy();
      if (!imgs.length) return falla();
      caja.replaceChildren(...imgs);
    } catch (e) { falla(); }
  }

  /* 6 · Aviso del grupo y fechas del curso */
  function curso(datos, c) {
    const g = c.grupo;
    const fin = APD.ultimoDia(datos, g);
    const salida = APD.horaSalida(datos, g);
    const final = APD.diaFinal(c.curso);
    return hoja(datos, { titulo: 'AVISO DE INSCRIPCIÓN AL CURSO', folioDoc: g.folio, asunto: `Inscripción en el grupo ${g.folio}.`,
      cuerpo: [
        datosPersona(datos, c),
        el('div', { class: 'doc-recuadro' }, [APD.datosLista([
          ['Grupo', APD.nombreGrupo(g, datos)],
          ['Primer día', fechaLarga(g.fecha_inicio) + (g.hora_entrada ? `, a las ${APD.hhmm(g.hora_entrada)}` : '')],
          ['Último día', fin && fechaLarga(fin)],
          ['Horario', g.hora_entrada ? `De ${APD.hhmm(g.hora_entrada)} a ${salida}, todos los días del curso` : `Hasta las ${salida}`],
          ['Lugar del curso', lugarCurso(datos, g)],
          ['Examen', c.curso ? `${final === 'Examen' ? 'Al terminar el curso' : `Día ${c.curso.dias_duracion}`}${APD.horaExamen(datos, g) ? `, a las ${APD.horaExamen(datos, g)}` : ''} · ${APD.lugarExamen(datos, g)}` : '']
        ])]),
        c.curso ? seccion('Para presentar el examen', el('ol', { class: 'doc-pasos' }, [
          el('li', { texto: c.curso.dias_duracion > 1 ? `Asiste al menos ${c.curso.dias_minimos_asistencia} de los ${c.curso.dias_duracion} días del curso.` : 'Asiste al curso completo.' }),
          el('li', { texto: 'Lleva tu identificación oficial: sin ella no te dan tu código para el examen.' }),
          el('li', { texto: `Para aprobar necesitas al menos ${Number(c.curso.calificacion_minima).toFixed(1)}.` })
        ])) : null
      ] });
  }

  /* 7 · Resultado de la evaluación */
  function resultado(datos, c) {
    const dias = c.ins ? datos.asistencia.filter((x) => x.inscripcion_id === c.ins.id && x.asistio).length : 0;
    const min = c.curso ? Number(c.curso.calificacion_minima) : null;
    const aprobo = c.examen && min != null && Number(c.examen.calificacion) >= min;
    const texto = !c.examen ? 'Sin derecho a examen: no alcanzó la asistencia mínima.' : aprobo ? 'Aprobada' : 'No aprobada';
    return hoja(datos, { titulo: 'RESULTADO DE LA EVALUACIÓN', folioDoc: c.s.folio, asunto: 'Resultado del curso y de la evaluación.',
      cuerpo: [
        datosPersona(datos, c),
        el('div', { class: 'doc-recuadro' }, [APD.datosLista([
          ['Grupo', c.grupo && c.grupo.folio],
          ['Asistencia', c.curso ? `${dias} de ${c.curso.dias_duracion} ${c.curso.dias_duracion === 1 ? 'día' : 'días'} (mínimo ${c.curso.dias_minimos_asistencia})` : String(dias)],
          ['Fecha del examen', c.examen && fechaLarga(c.examen.presentado_en)],
          ['Calificación', c.examen ? `${Number(c.examen.calificacion).toFixed(1)} (mínima ${min != null ? min.toFixed(1) : '—'})` : ''],
          ['Resultado', texto]
        ])]),
        parrafo(aprobo && APD.esperaLiquidacion(datos, c.s) ? 'Tu acreditación se emite cuando la Secretaría confirme que tu institución terminó de pagar el curso, con la fecha de ese día.'
          : aprobo && c.s.estado === 'aprobada' ? 'La acreditación que renovabas se canceló: no se emite otra.'
          : aprobo ? 'Tu acreditación se emitió con la fecha del examen. Recoge tu credencial en la oficina del Vivero, con tu identificación oficial.'
          : 'Para obtener la acreditación haces un trámite nuevo, con su pago.')
      ] });
  }

  /* 8 · Credencial (art. 14 y Anexo 3 del anteproyecto): anverso y reverso, del tamaño de una tarjeta. No lleva
     huella ni antigüedad (decisión del 23/10/2026, P49), ni CURP ni datos de contacto. La fotografía se toma en la entrega
     (art. 46); en la prueba se usa la de la cuenta, si se cargó en este navegador. */
  const LEYENDA_NORMA = (tipo) => `La presente credencial es única, personal e intransferible y acredita la realización de trabajos de ${tipo === 'poda' ? 'poda y derribo' : 'dictaminación'} de arbolado en la Ciudad de México, conforme a los requisitos y especificaciones establecidos en la norma ambiental NADF-001-RNAT-2015. No es válida si presenta tachaduras o enmendaduras.`;
  function qr(texto) {
    const ns = 'http://www.w3.org/2000/svg';
    const q = window.qrcode(0, 'M');
    q.addData(texto);
    q.make();
    const n = q.getModuleCount();
    const s = document.createElementNS(ns, 'svg');
    s.setAttribute('viewBox', `-2 -2 ${n + 4} ${n + 4}`);
    s.setAttribute('class', 'doc-qr');
    s.setAttribute('role', 'img');
    s.setAttribute('aria-label', `Código QR para verificar la acreditación: ${texto}`);
    const fondo = document.createElementNS(ns, 'rect');
    fondo.setAttribute('x', '-2'); fondo.setAttribute('y', '-2'); fondo.setAttribute('width', String(n + 4)); fondo.setAttribute('height', String(n + 4)); fondo.setAttribute('fill', '#fff');
    s.appendChild(fondo);
    let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', d);
    p.setAttribute('fill', '#000');
    s.appendChild(p);
    return s;
  }
  function urlVerificar(numero) { return new URL(`verificar.html?numero=${encodeURIComponent(numero)}`, location.href).href; }
  function credencial(datos, c, fotoUrl) {
    const a = c.a;
    const repuesta = APD.reposicionesDe(datos, a).find((r) => r.estado === 'repuesta');
    const sit = APD.situacion(datos, a);
    const anverso = el('div', { class: 'cred cred-anverso' }, [
      el('div', { class: 'cred-cabeza' }, [el('img', { class: 'cred-logo', src: 'formkit/imagenes/logotipo-sedema.png', width: '477', height: '96', alt: 'Gobierno de la Ciudad de México · Secretaría del Medio Ambiente' })]),
      el('p', { class: 'cred-tipo', texto: `ACREDITACIÓN DE ${APD.TIPOS[a.tipo_acreditacion].toUpperCase()}` }),
      el('div', { class: 'cred-cuerpo' }, [
        fotoUrl ? el('img', { class: 'cred-foto', src: fotoUrl, alt: `Fotografía de ${nombre(c.persona)}` }) : el('div', { class: 'cred-foto cred-sin-foto', texto: 'Fotografía: se toma en la entrega' }),
        el('dl', { class: 'cred-datos' }, [
          el('dt', { texto: 'Nombre' }), el('dd', { class: 'cred-nombre', texto: nombre(c.persona) }),
          el('dt', { texto: 'Folio' }), el('dd', { class: 'mono', texto: a.numero }),
          el('dt', { texto: 'Expedición' }), el('dd', { texto: fechaCorta(a.emitida_en) }),
          el('dt', { texto: 'Vigencia' }), el('dd', { texto: APD.iniciaEn(a) > a.emitida_en ? `Del ${fechaCorta(APD.iniciaEn(a))} al ${fechaCorta(a.vence_en)}` : `Hasta el ${fechaCorta(a.vence_en)}` }),
          repuesta ? el('dt', { texto: 'Reposición' }) : null, repuesta ? el('dd', { texto: fechaCorta(repuesta.repuesta_en) }) : null
        ])
      ]),
      el('div', { class: 'cred-firma-persona' }, [el('div', { class: 'cred-linea' }), el('p', { texto: 'Firma de la persona acreditada' })]),
      el('p', { class: 'cred-prueba', texto: 'PRUEBA · SIN VALIDEZ' })
    ]);
    const reverso = el('div', { class: 'cred cred-reverso' }, [
      el('p', { class: 'cred-leyenda', texto: LEYENDA_NORMA(a.tipo_acreditacion) }),
      el('p', { class: 'cred-leyenda', texto: 'Esta credencial puede ser cancelada conforme a los Lineamientos para tramitar y obtener las acreditaciones de poda y derribo y de dictaminador técnico de arbolado en la Ciudad de México.' }),
      el('p', { class: 'cred-fundamento', texto: 'Fundamento: artículo 111 de la Ley Ambiental de la Ciudad de México, numeral 5.5 de la Norma Ambiental NADF-001-RNAT-2015 y los Lineamientos.' }),
      el('div', { class: 'cred-pie' }, [
        el('div', { class: 'cred-titular' }, [el('div', { class: 'cred-linea' }), ...((f) => (f ? [el('p', { texto: f.nombre }), el('p', { texto: f.cargo })]
          : [el('p', { texto: TITULAR }), el('p', {}, [pendiente('nombre de la persona titular')])]))(firmante(datos))]),
        el('div', { class: 'cred-verifica' }, [qr(urlVerificar(a.numero)), el('p', { texto: 'Verifica su situación' })])
      ]),
      el('p', { class: 'cred-prueba', texto: 'PRUEBA · SIN VALIDEZ' })
    ]);
    return hoja(datos, { titulo: 'CREDENCIAL', subtitulo: `${APD.TIPOS[a.tipo_acreditacion]} · ${a.numero}`, folioDoc: a.numero, clase: 'doc-con-credencial',
      cuerpo: [
        sit === 'cancelada' ? el('p', { class: 'doc-marca', texto: 'Esta acreditación está cancelada: la credencial ya no es válida.' }) : null,
        el('div', { class: 'cred-par' }, [anverso, reverso]),
        parrafo('Tamaño real de una tarjeta (8.6 × 5.4 cm). Al imprimir, elige «tamaño real» o «escala 100 %». El código QR abre «Verificar una acreditación» con este número.', 'texto-gris doc-solo-pantalla'),
        el('p', { class: 'doc-nota', texto: `Contenido conforme al artículo 14 y al Anexo 3 del anteproyecto de Lineamientos (versión de trabajo ${LINEAMIENTOS}). La redacción final de las leyendas la define la Dirección Jurídica.` })
      ] });
  }

  /* 9 · Comprobante de recepción de la credencial (art. 46 del anteproyecto) */
  function recepcion(datos, c) {
    const a = c.a;
    return hoja(datos, { titulo: 'COMPROBANTE DE RECEPCIÓN', subtitulo: 'DE LA CREDENCIAL', folioDoc: a.numero, asunto: `Entrega de la credencial ${a.numero}.`,
      cuerpo: [
        APD.datosLista([
          ['Nombre', nombre(c.persona)],
          ['Número de acreditación', a.numero],
          ['Acreditación', APD.TIPOS[a.tipo_acreditacion]],
          ...APD.fechasDeVigencia(a, fechaLarga),
          ['Vigente hasta el', fechaLarga(a.vence_en)],
          ['Fecha de entrega', a.entregada_en ? fechaLarga(a.entregada_en) : 'Se llena al entregarla'],
          ['Lugar de entrega', `Oficina del ${APD.sede(datos).nombre}`]
        ]),
        parrafo('Recibo en este acto la credencial que me acredita, personal e intransferible. Me identifiqué con mi identificación oficial vigente y se tomó la fotografía que lleva la credencial.'),
        el('div', { class: 'doc-firmas' }, [firma(nombre(c.persona), 'Recibe'), firma('Nombre y firma', 'Entrega, por la Secretaría')]),
        el('p', { class: 'doc-nota', texto: `Este comprobante se integra al expediente de la persona (art. 46 del anteproyecto de Lineamientos, versión de trabajo ${LINEAMIENTOS}).` })
      ] });
  }

  /* 10 · Resolución de cancelación: MODELO para la Dirección Jurídica (arts. 63 a 66 del anteproyecto) */
  function cancelacion(datos, c) {
    const a = c.a;
    return hoja(datos, { titulo: 'RESOLUCIÓN DE CANCELACIÓN', subtitulo: 'MODELO · PROYECTO PARA LA DIRECCIÓN JURÍDICA', clase: 'doc-muestra', folioDoc: a.numero,
      asunto: `Cancelación de la acreditación ${a.numero}.`,
      cuerpo: [
        el('p', { class: 'doc-marca', texto: 'Modelo. La resolución es un acto de autoridad que redacta y firma la Secretaría con la Dirección Jurídica; esta hoja solo reúne lo que registró el sistema.' }),
        APD.datosLista([
          ['Persona', nombre(c.persona)],
          ['Acreditación', `${APD.TIPOS[a.tipo_acreditacion]} · ${a.numero}`],
          ['Cancelada el', fechaLarga(a.cancelada_en)],
          ['Registró', a.cancelada_por || '']
        ]),
        seccion('Motivo', parrafo(a.cancelacion_motivo || 'Sin motivo registrado.', 'con-renglones')),
        seccion('Fundamento', [parrafo(a.cancelacion_fundamento || 'Sin fundamento registrado.', 'con-renglones'),
          el('p', {}, [document.createTextNode(`Procedimiento: artículos 63 a 66 de los Lineamientos (anteproyecto, versión de trabajo ${LINEAMIENTOS}). `), pendiente('Ley de Procedimiento Administrativo de la Ciudad de México: Art. __, fracc. __')])]),
        seccion('Efectos', parrafo('A partir de la notificación, «Verificar una acreditación» la muestra como «Cancelada». La persona no puede trabajar en el arbolado urbano con ella.')),
        el('div', { class: 'doc-firmas' }, [firma(TITULAR, 'Secretaría del Medio Ambiente')])
      ] });
  }

  /* 11 · Lista de asistencia del grupo (personal): una fila por persona, una columna por día, con lo capturado */
  function asistencia(datos, c) {
    const g = c.grupo;
    const cu = APD.cursoDelGrupo(datos, g);
    const dur = cu ? cu.dias_duracion : 1;
    const ins = datos.inscripcion.filter((i) => i.grupo_id === g.id && (i.activa || datos.asistencia.some((x) => x.inscripcion_id === i.id)));
    const filas = ins.map((i, n) => {
      const s = datos.solicitud.find((x) => x.id === i.solicitud_id);
      const p = s && datos.solicitante.find((x) => x.id === s.solicitante_id);
      const dias = Array.from({ length: dur }, (_, k) => {
        const r = datos.asistencia.find((x) => x.inscripcion_id === i.id && x.dia === k + 1);
        return r ? (r.asistio ? 'Asistió' : 'Faltó') : '';
      });
      return [String(n + 1), nombre(p), ...dias, ''];
    });
    const dias = Array.from({ length: dur }, (_, k) => `Día ${k + 1}${g.fecha_inicio ? ` · ${fechaCorta(APD.sumaDias(g.fecha_inicio, k))}` : ''}`);
    return hoja(datos, { titulo: 'LISTA DE ASISTENCIA', subtitulo: APD.nombreGrupo(g, datos), folioDoc: g.folio, clase: 'doc-con-lista',
      cuerpo: [
        APD.datosLista([['Grupo', g.folio], ['Lugar', lugarCurso(datos, g)], ['Persona instructora', g.instructor ? P.nombreInstructor(g.instructor) : 'Sin asignar']]),
        tabla(['#', 'Nombre', ...dias, 'Firma'], filas, 'doc-tabla-asistencia'),
        el('div', { class: 'doc-firmas' }, [firma(g.instructor ? P.nombreInstructor(g.instructor) : 'Nombre y firma', 'Persona instructora')])
      ] });
  }

  /* 12 · Carátula del expediente (personal): sus solicitudes, documentos y acreditaciones */
  function expediente(datos, c) {
    const p = c.persona;
    const R = req(datos);
    const sols = APD.solicitudesDe(datos, p);
    const docs = datos.documento.filter((d) => d.vigente && sols.some((s) => s.id === d.solicitud_id));
    const acs = APD.acreditacionesDe(datos, p);
    return hoja(datos, { titulo: 'CARÁTULA DEL EXPEDIENTE', subtitulo: p.numero_expediente || 'Sin número de expediente todavía', folioDoc: p.numero_expediente,
      cuerpo: [
        APD.datosLista([['Nombre', nombre(p)], ['CURP', p.curp], ['Correo', p.correo], ['Teléfono', APD.telefonoTexto ? APD.telefonoTexto(p.telefono) : p.telefono]]),
        seccion('Solicitudes', tabla(['Folio', 'Acreditación', 'Situación', 'Enviada'], sols.map((s) => [s.folio, `${APD.TIPOS[s.tipo_acreditacion]} · ${APD.MODALIDADES[s.modalidad].toLowerCase()}`, (APD.ESTADOS[s.estado] || {}).texto || s.estado, s.enviada_en ? fechaCorta(s.enviada_en) : '—']))),
        seccion('Documentos vigentes', docs.length ? tabla(['Solicitud', 'Documento', 'Cargado el', 'Revisión'], docs.map((d) => [(sols.find((s) => s.id === d.solicitud_id) || {}).folio || '', R[d.requisito] || d.requisito, fechaCorta(d.cargado_en), d.estado === 'con_observacion' ? 'Con observación' : d.estado === 'aceptado' ? 'Aceptado' : 'Por revisar'])) : parrafo('Sin documentos.', 'texto-gris')),
        seccion('Acreditaciones', acs.length ? tabla(['Número', 'Tipo', 'Emitida', 'Vence', 'Situación'], acs.map((a) => [a.numero, APD.TIPOS[a.tipo_acreditacion], fechaCorta(a.emitida_en), fechaCorta(a.vence_en), APD.vigencia(APD.situacion(datos, a), { personal: true, renovada: APD.renovadaCon(datos, a) }).texto])) : parrafo('Sin acreditaciones.', 'texto-gris'))
      ] });
  }

  /* ----- Pantalla ----- */
  function avisa(tono, titulo, texto) {
    const caja = $('[data-aviso]');
    caja.replaceChildren(FormKit.aviso(el('div', { class: 'aviso' }), { tono, titulo, texto }));
    caja.hidden = false;
    $('[data-cargando]').hidden = true;
  }
  function volver(c) {
    const a = $('[data-volver]');
    const ir = (href, texto) => { a.href = href; a.lastChild.textContent = texto; };
    if (DOC) { const q = new URLSearchParams(location.search); q.delete('doc'); return ir(`documento.html?${q.toString()}`, 'Documentos'); }
    if (!PERSONAL) return ir('tramites.html', 'Mis trámites');
    if (GRUPO) return ir(P.fichaGrupo(GRUPO, perfil), 'Grupo');
    if (NUMERO || (c && c.a && !FOLIO)) return ir(`acreditacion.html?numero=${encodeURIComponent(NUMERO || c.a.numero)}${conPerfil}`, 'Acreditación');
    return ir(`revisar.html?folio=${encodeURIComponent(FOLIO)}${conPerfil}`, 'Solicitud');
  }

  APD.cargar().then((datos) => {
    APD.pintaCorte && APD.pintaCorte(datos);
    let quien = null;
    if (!PERSONAL) { quien = APD.requiereSesion(datos); if (!quien) return; }
    const c = contexto(datos);
    c.pago = APD_PAGO.datosDe(datos, NUMERO ? { a: c.a } : { s: c.s });
    volver(c);
    // La persona sólo ve sus propios documentos: el de alguien más contesta lo mismo que el que no existe, como pide
    // docs/contrato-api.json (27/12/2026; antes decía «Ese documento no es tuyo», que confirmaba que existía)
    if ((!c.s && !c.a && !c.grupo) || (!PERSONAL && (!c.persona || c.persona.id !== quien.id))) {
      return APD_AVISOS.noEncontrado({ que: PERSONAL ? 'ese trámite' : 'ese trámite en tu cuenta', folio: FOLIO || NUMERO || GRUPO, hacer: [PERSONAL ? ['Ir a mi inicio', P.seccionesDelPerfil(perfil)[0].href] : ['Ver mis trámites', 'tramites.html']] });
    }
    return pdfDeFactura(datos, c).then((pdf) => { c.pdf = pdf; return muestra(datos, c); });
  }).catch(() => {
    $('[data-cargando]').textContent = 'No se pudo armar el documento. Intenta de nuevo más tarde.';
  });

  /* El PDF de la factura que cargó Facturación (factura.js lo guarda con requisito factura_pago; en el SIA lo entrega la
     API). Una factura de gobierno ampara a varias solicitudes y su PDF quedó en la que se cargó: se busca en todas las
     que ampara. La última carga es la vigente. */
  function pdfDeFactura(datos, c) {
    const A = window.APD_ARCHIVOS_PRUEBA;
    if (!c.fac || !A) return Promise.resolve(null);
    const folios = datos.solicitud.filter((x) => x.factura_id === c.fac.id).map((x) => x.folio);
    return Promise.all(folios.map((f) => A.documentos(f))).then((listas) => [].concat(...listas).filter((x) => x.requisito === 'factura_pago' && x.blob)
      .sort((x, y) => String(y.cargado_en).localeCompare(String(x.cargado_en)))[0] || null)
      .catch(() => null);
  }

  function muestra(datos, c) {
    const lista = visibles(c);
    if (!DOC) {
      $('[data-cargando]').hidden = true;
      $('[data-indice-bajada]').textContent = lista.length
        ? `${c.s ? `Solicitud ${c.s.folio}` : c.a ? `Acreditación ${c.a.numero}` : `Grupo ${c.grupo.folio}`}. Abre uno para verlo, imprimirlo o guardarlo como PDF.`
        : 'Este trámite todavía no tiene documentos.';
      $('[data-indice-lista]').replaceChildren(...lista.map((d) => el('li', {}, [el('a', { class: 'doc-indice-enlace', href: enlace(d) }, [APD.icono('archivo'), document.createTextNode(tituloDe(d, c))])])));
      $('[data-indice]').hidden = false;
      return;
    }
    const d = DOCUMENTOS.find((x) => x.clave === DOC);
    if (d && d.de === 'personal' && !PERSONAL) return avisa('error', 'Ese documento es del personal', 'Lo consulta la Secretaría. Regresa a la lista de tus documentos.');
    if (!d || !lista.includes(d)) return avisa('advertencia', 'Ese documento todavía no existe', 'Aparece cuando el trámite llega a ese paso. Regresa a la lista de documentos.');
    // La fotografía de la credencial es la que se tomó al entregarla («Entregar la credencial», P203; la última cargada);
    // mientras no la hay, en la prueba se usa la de la cuenta para que el ensayo se vea completo
    const A = window.APD_ARCHIVOS_PRUEBA;
    const url = (x) => (x && x.blob ? URL.createObjectURL(x.blob) : null);
    const conFoto = d.clave === 'credencial' && A && c.persona
      ? (c.a ? A.documentos(`entrega:${c.a.numero}`) : Promise.resolve([]))
        .then((docs) => docs.filter((x) => x.requisito === 'foto_credencial' && x.blob).sort((x, y) => String(y.cargado_en).localeCompare(String(x.cargado_en)))[0])
        .then((tomada) => url(tomada) || A.foto(c.persona.curp).then(url)).catch(() => null)
      : Promise.resolve(null);
    return conFoto.then((url) => {
      const doc = d.arma(datos, c, url);
      document.title = `${tituloDe(d, c)} · Acreditaciones de arbolado urbano`;
      // La factura con su PDF se descarga tal cual (no se imprime la página)
      if (d.clave === 'factura' && c.pdf) {
        const href = URL.createObjectURL(c.pdf.blob);
        $('[data-acciones]').replaceChildren(
          el('a', { class: 'btn btn-primario', href, download: APD.nombreDeArchivo('FACTURA', c.persona || {}, 'factura.pdf'), 'data-descargar-factura': '' }, [APD.icono('descarga'), document.createTextNode('Descargar la factura (PDF)')]));
      }
      /* El XML de la factura (el comprobante fiscal, el que pide la contabilidad de una empresa; Liber, 22/12/2026): tal
         como lo cargó Facturación (apd.factura.xml). Las facturas de los ficticios no lo traen. */
      if (d.clave === 'factura' && c.fac && c.fac.xml) {
        const xmlHref = URL.createObjectURL(new Blob([c.fac.xml], { type: 'application/xml' }));
        $('[data-acciones]').append(el('a', { class: 'btn btn-secundario', href: xmlHref, download: APD.nombreDeArchivo('FACTURA', c.persona || {}, 'factura.pdf').replace(/\.pdf$/, '.xml'), 'data-descargar-xml': '' },
          [APD.icono('descarga'), document.createTextNode('Descargar el XML')]));
      }
      if (d.clave === 'pago') {
        const dice = APD_PAGO.estadoImagen();
        $('[data-acciones]').append(APD_PAGO.botonImagen(c.pago, 'btn btn-secundario', dice));
        $('[data-barra]').append(dice);
      }
      $('[data-documento]').replaceChildren(doc);
      $('[data-documento]').hidden = false;
      $('[data-acciones]').hidden = false;
      $('[data-cargando]').hidden = true;
      if (d.clave === 'pago' && params.has('imprimir')) imprimeAlAbrir();
    });
  }

  /* Desde «Imprimir» de «Mis trámites»: la ventana de impresión se abre sola, ya con el logotipo y las letras; al recargar
     o regresar, no se repite */
  function imprimeAlAbrir() {
    const q = new URLSearchParams(location.search); q.delete('imprimir');
    history.replaceState(null, '', `documento.html?${q.toString()}`);
    Promise.all([document.fonts.ready, ...[...document.querySelectorAll('.doc-hoja img')].map((i) => i.decode().catch(() => null))]).then(() => window.print());
  }

  document.addEventListener('click', (e) => { if (e.target.closest('[data-imprimir]')) window.print(); });
  window.APD_DOCUMENTOS = { DOCUMENTOS: DOCUMENTOS.map(({ clave, titulo, de }) => ({ clave, titulo, de })) };
}());
