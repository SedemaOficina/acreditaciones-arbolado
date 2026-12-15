/* solicitud.js · Lo que el formulario de solicitud ajusta según la persona (se carga después del núcleo
   y los módulos del estándar):
     · qué acreditación puede pedir hoy (APD.opciones, mismo criterio que la base); si no puede, la opción
       queda deshabilitada con su motivo. Si es nueva o renovación no se pregunta: se informa y se guarda en
       el campo auxiliar «tramite», del que dependen los documentos;
     · la acreditación que se renueva (sólo lectura);
     · la adscripción (decisión 2026-12-11: es de cada solicitud, ya no de la cuenta): se propone la de su solicitud
       anterior y lo dice; al continuar una solicitud, la que ya tenía. La persona la confirma o la cambia;
     · al continuar un borrador o corregir observaciones (?folio=…): la acreditación fija y, en cada documento, el
       archivo que ya está cargado, con su nombre y «Ver» (D1). Al corregir se abre en «Documentos», con el documento
       observado primero y su observación junto al campo; lo ya aceptado se ve plegado, como aceptado (D2);
     · en la revisión, el nombre con que se guarda cada documento (TIPO DE DOCUMENTO_NOMBRE COMPLETO; lo pone la
       base al cargarlos, apd.nombre_de_archivo) y, debajo, el archivo que subió; el que ya estaba cargado se dice
       «Ya cargado», no «No indicado» (D1);
     · estudios (poda y dictaminador); en dictaminador, con nivel, carrera y situación, la experiencia que se le pide (APD.perfilAcademico,
       mismo cálculo que la base). Fija el mínimo del campo de experiencia y advierte si podría no cumplir el perfil
       (se envía igual: lo revisa el personal);
     · el avance (auditoría 2026-10-18, B2): cada paso entra al historial del navegador («Atrás» regresa al paso
       anterior) y lo capturado se guarda como borrador en este dispositivo, con los documentos (en la versión de prueba,
       en el almacén de la prueba, app/archivos-prueba.js). Al volver, la franja del estándar ofrece seguir donde iba;
     · después de «Editar» en la revisión, «Continuar» regresa directo a la revisión (B13).
   La base vuelve a comprobar todo al enviar. */
(function () {
  'use strict';
  const { el } = APD;
  const form = document.getElementById('formulario');
  const radios = (nombre) => Array.from(form.querySelectorAll(`input[name="${nombre}"]`));
  const avisa = (control) => APD.avisa(control);
  /* Lo que ya está cargado en la solicitud que se continúa, por campo (data-campo) */
  const previos = new Map();

  /* Marca una opción y oculta las demás: no aplican al caso de la persona (revelado progresivo, 11/12/2026: antes se veían
     deshabilitadas). Se deshabilitan también, para que no viajen ni las tome la validación. */
  function fija(nombre, valor) {
    for (const r of radios(nombre)) { r.disabled = r.value !== valor; r.checked = r.value === valor; r.closest('label').hidden = r.value !== valor; }
    const elegido = radios(nombre).find((r) => r.checked);
    if (elegido) avisa(elegido);
  }
  /* Adscripción (decisión 2026-12-11): en una solicitud nueva se propone la de su solicitud anterior (como la base al
     crearla), y se dice de cuál viene para que la persona la revise; la primera vez queda sin responder. */
  function proponAdscripcion(datos, persona) {
    const anterior = APD.adscripcionAnterior(datos, persona);
    if (!anterior || !APD.llenaAdscripcion(form, datos, anterior)) return;
    const nota = document.querySelector('[data-adscripcion-propuesta]');
    if (nota) {
      nota.textContent = `Te proponemos lo que respondiste en tu solicitud ${anterior.folio}. Si cambiaste de trabajo, cámbialo.`;
      nota.hidden = false;
    }
  }

  /* Estudios: nivel y, con licenciatura o posgrado, carrera y situación (o la carrera técnica) */
  function llenaEstudios(s) {
    ponValor('nivel_estudios', s.nivel_estudios);
    pideSituacion();
    const st = radios('estatus_estudios').find((x) => x.value === s.estatus_estudios);
    if (st) { st.checked = true; avisa(st); }
    ponValor('carrera', s.carrera);
    ponValor('carrera_tecnica', s.carrera_tecnica);
  }
  /* No pedir dos veces lo mismo (P223, 13/12/2026): en una solicitud nueva se proponen los estudios de su solicitud
     anterior, como la adscripción, y se dice de cuál vienen. La persona los confirma o los cambia (pudo titularse). */
  function proponEstudios(datos, persona) {
    const anterior = APD.solicitudesDe(datos, persona).find((x) => x.nivel_estudios);
    if (!anterior) return;
    llenaEstudios(anterior);
    const nota = document.querySelector('[data-estudios-propuestos]');
    if (nota) {
      nota.textContent = `Te proponemos lo que respondiste en tu solicitud ${anterior.folio}. Si estudiaste algo más o te titulaste, cámbialo.`;
      nota.hidden = false;
    }
  }

  /* Nombres con que se guardan los archivos (decisión 2026-10-15, ajustada por Liber): el sistema renombra solo y no
     se avisa al cargar; en su revisión, la persona ve el nombre nuevo de cada documento y, debajo, el archivo que subió
     (el personal sólo ve el nombre nuevo, 2026-10-17). El tipo
     de documento viene en data-nombre-archivo de cada campo (apd.requisito.nombre_archivo). */
  const archivoDe = (campo) => { const a = campo && campo.querySelector('[data-archivos] .arch:not([data-estado="error"]) .arch-nombre'); return a ? a.textContent : ''; };
  const nombreGuardado = (d, campo, persona) => d.nombre_archivo || APD.nombreDeArchivo(campo.dataset.nombreArchivo || d.requisito.toUpperCase(), persona, d.nombre_original);
  /* La etiqueta de un campo como la escribe la revisión del estándar (sin la marca de obligatorio ni lo oculto) */
  function etiquetaCampo(campo) {
    const e = campo.querySelector('.etiqueta') || campo.querySelector('legend, label');
    if (!e) return campo.dataset.etiqueta || campo.dataset.campo;
    const c = e.cloneNode(true);
    for (const x of c.querySelectorAll('.marca-oblig, .solo-lector, [data-tooltip]')) x.remove();
    return c.textContent.replace(/\s+/g, ' ').trim();
  }
  /* Desde el estándar 1.8.0 (1.6.2, C3-01) la revisión trae un bloque abierto por paso, con un solo «Editar», y cada dato
     como etiqueta (dt) y valor (dd): el valor de cada documento se busca por su etiqueta. */
  function revisionConNombres(persona) {
    const lista = form.querySelector('[data-revision-lista]');
    if (!lista) return;
    // Los datos auxiliares (calculados y ocultos, como «anterior» o «pedir_situacion») no son respuestas de la persona: el
    // módulo de revisión del estándar los lista con su nombre interno; aquí se quitan
    const auxiliares = new Set([...form.querySelectorAll('[data-campo][data-auxiliar]')].map((c) => c.dataset.campo));
    for (const dt of [...lista.querySelectorAll('dt.rev-dato-etq')]) {
      if (auxiliares.has(dt.textContent.trim())) { dt.nextElementSibling.remove(); dt.remove(); }
    }
    const etiquetas = [...lista.querySelectorAll('dt.rev-dato-etq')];
    for (const campo of form.querySelectorAll('[data-campo^="doc_"][data-nombre-archivo]')) {
      const texto = etiquetaCampo(campo);
      const dt = etiquetas.find((x) => x.textContent.replace(/\s+/g, ' ').trim() === texto);
      const val = dt && dt.nextElementSibling;
      if (!val) continue;
      const original = archivoDe(campo);
      const previo = previos.get(campo.dataset.campo);
      if (original) {
        const nuevo = APD.nombreDeArchivo(campo.dataset.nombreArchivo, persona, original);
        val.replaceChildren(el('span', { class: 'rev-archivo-nuevo', texto: nuevo }), el('span', { class: 'rev-archivo-original' }, ['Archivo que subiste: ', el('em', { texto: original })]));
      } else if (previo && previo.estado !== 'con_observacion') {
        // Lo que ya estaba cargado se envía con la solicitud: se dice así, no «No indicado» (D1)
        const guardado = nombreGuardado(previo, campo, persona);
        val.replaceChildren(el('span', { class: 'rev-archivo-nuevo', texto: `Ya cargado: ${guardado}` }),
          el('span', { class: 'rev-archivo-original', texto: previo.estado === 'aceptado' ? 'La Secretaría ya lo aceptó; no lo vuelves a cargar.' : 'Se envía el que ya cargaste.' }));
      }
    }
  }

  function ponValor(id, valor) {
    const c = document.getElementById(id);
    if (!c) return;
    c.value = valor == null ? '' : String(valor);
    avisa(c);
  }
  function sinOpciones(motivos) {
    form.hidden = true;
    document.querySelector('[data-con-formulario]').hidden = true;
    const sec = document.querySelector('[data-sin-opciones]');
    document.querySelector('[data-sin-opciones-motivos]').replaceChildren(...motivos.map((m) => el('li', { texto: m })));
    sec.hidden = false;
    sec.querySelector('.titulo-paso').focus();
  }

  /* Un documento que ya está cargado y no tiene observaciones no se vuelve a pedir. */
  function yaNoObligatorio(campo) {
    campo.removeAttribute('data-requerido');
    const etq = campo.querySelector('.etiqueta');
    if (etq) for (const x of etq.querySelectorAll('.marca-oblig, .solo-lector')) x.remove();
  }

  /* ----- El archivo que ya está cargado (D1), con la forma de la lista del módulo archivos ----- */
  const urls = new Map();
  function urlDe(d) {
    if (!d.blob) return `datos/documentos/${d.requisito}.pdf`; // versión de prueba: el PDF ficticio del requisito
    if (!urls.has(d)) urls.set(d, URL.createObjectURL(d.blob));
    return urls.get(d);
  }
  function tarjetaArchivo(d, campo, persona) {
    const nombre = nombreGuardado(d, campo, persona);
    return el('ul', { class: 'lista-arch arch-previo' }, [el('li', { class: 'arch', 'data-estado': 'listo' }, [
      APD.icono('adjunto', 'icono arch-icono'),
      el('div', { class: 'arch-cuerpo' }, [
        el('span', { class: 'arch-nombre', texto: nombre }),
        el('span', { class: 'arch-estado', texto: [d.cargado_en ? `Cargado el ${APD.fechaCorta(d.cargado_en)}` : '', d.tamano_bytes ? APD.tamano(d.tamano_bytes) : ''].filter(Boolean).join(' · ') })
      ]),
      el('a', { class: 'btn-enlace', href: urlDe(d), target: '_blank', rel: 'noopener' }, [
        document.createTextNode('Ver'), el('span', { class: 'solo-lector', texto: ` ${nombre} (se abre en otra pestaña)` })])
    ])]);
  }
  /* Cargado y sin revisar (borrador): se ve el archivo; elegir otro lo reemplaza */
  function marcaCargado(campo, d, persona) {
    yaNoObligatorio(campo);
    const caja = el('div', { class: 'doc-previo-archivo' }, [el('p', { class: 'doc-previo-titulo', texto: 'Archivo que ya cargaste' }), tarjetaArchivo(d, campo, persona)]);
    const zona = campo.querySelector('[data-archivos]');
    zona.before(caja);
    const texto = zona.querySelector('.zona-carga-texto');
    if (texto) texto.textContent = 'Elegir otro archivo para reemplazarlo';
    // Con un archivo nuevo, el anterior deja de verse aquí: el que se envía es el nuevo
    new MutationObserver(() => { caja.hidden = Boolean(archivoDe(campo)); }).observe(zona.querySelector('.lista-arch'), { childList: true, subtree: true });
  }
  /* Aceptado: plegado, con su etiqueta; cambiarlo es posible, pero no compite con lo observado (D2) */
  function marcaAceptado(campo, d, persona) {
    yaNoObligatorio(campo);
    campo.classList.add('doc-aceptado');
    const etq = campo.querySelector('.etiqueta');
    if (etq) etq.after(el('span', { class: 'doc-aceptado-estado' }, [APD.estado('Aceptado', 'ok')]));
    const zona = campo.querySelector('[data-archivos]');
    const ayuda = campo.querySelector('.ayuda');
    const plegado = el('details', { class: 'doc-reemplazo' }, [el('summary', { class: 'doc-reemplazo-titulo', texto: 'Cambiar este archivo' })]);
    zona.before(tarjetaArchivo(d, campo, persona), plegado);
    plegado.append(...[ayuda, zona].filter(Boolean));
    // Plegado de verdad: lo de dentro no ocupa lugar ni se recorre hasta abrir «Cambiar este archivo»
    const sincroniza = () => { for (const x of [ayuda, zona]) if (x) x.hidden = !plegado.open; };
    plegado.addEventListener('toggle', sincroniza);
    sincroniza();
  }
  /* Con observación: primero, con lo que hay que corregir junto al campo y el archivo que se observó (D2) */
  function marcaObservado(campo, d, persona) {
    campo.classList.add('doc-observado');
    const nombre = nombreGuardado(d, campo, persona);
    const aviso = el('div', { class: 'aviso aviso-advertencia doc-observacion' }, [
      APD.icono('alerta'),
      el('div', { class: 'aviso-texto' }, [
        el('strong', { class: 'aviso-titulo', texto: 'Corrige este documento' }),
        el('p', { class: 'con-renglones', texto: APD.paraTi(d.observacion) || 'Tiene una observación de la Secretaría.' }),
        el('p', { class: 'doc-observacion-archivo' }, [document.createTextNode('El que cargaste: '),
          el('a', { href: urlDe(d), target: '_blank', rel: 'noopener' }, [document.createTextNode(nombre), el('span', { class: 'solo-lector', texto: ' (se abre en otra pestaña)' })])])
      ])
    ]);
    (campo.querySelector('.ayuda') || campo.querySelector('.etiqueta')).after(aviso);
  }

  /* Primera renovación de quien viene del registro anterior (Kobo), que no guardó archivos (decisión 2026-10-18): los
     documentos «si aplica» de su renovación se vuelven obligatorios, como en una solicitud nueva. La base lo vuelve a
     comprobar al enviar (faltan_documentos_kobo). */
  function docsKobo(datos, tipo, modalidad, anterior) {
    const a = modalidad === 'renovacion' ? datos.acreditacion.find((x) => x.numero === anterior) : null;
    const sinArchivos = a && a.origen === 'kobo'
      && !datos.solicitud.some((s) => s.solicitante_id === a.solicitante_id && datos.documento.some((d) => d.solicitud_id === s.id));
    document.querySelector('[data-kobo-docs]').hidden = !sinArchivos;
    if (!sinArchivos) return;
    for (const campo of form.querySelectorAll(`[data-si="tramite=${tipo}_renovacion"] [data-campo^="doc_"]`)) vuelveObligatorio(campo);
  }
  /* Un documento «si aplica» que se vuelve obligatorio: sin «(si aplica)» ni «Sólo si cambió…», con su marca */
  function vuelveObligatorio(campo) {
    const M = FormKit.config.mensajes;
    if (campo.hasAttribute('data-requerido')) return;
    /* Menú de pruebas con «preguntas obligatorias desactivadas»: no se vuelve a pedir */
    try { if (window.sessionStorage.getItem('apd.pruebas.sinObligatorias') === 'si') return; } catch (e) { /* sin almacenamiento */ }
    campo.setAttribute('data-requerido', '');
    const etq = campo.querySelector('.etiqueta');
    if (etq) {
      for (const n of etq.childNodes) if (n.nodeType === 3) n.textContent = n.textContent.replace(' (si aplica)', '');
      etq.append(el('span', { class: 'marca-oblig', 'aria-hidden': 'true', texto: '*' }), el('span', { class: 'solo-lector', texto: ` (${M.palabraObligatorio})` }));
    }
    const ayuda = campo.querySelector('.ayuda');
    if (ayuda) for (const n of ayuda.childNodes) if (n.nodeType === 3) n.textContent = n.textContent.replace(/ (?:La primera vez se pide; después, s|S)ólo si (cambió o ya no está vigente|cambiaste de domicilio)\./, '');
  }
  /* Solicitud nueva con documentos «si aplica» (dictaminador: identificación y domicilio; decisión de Liber del
     13/12/2026, P224): se reutiliza el que la Secretaría ya aceptó en otro trámite de la persona y se dice de cuál; si no
     tiene ninguno aceptado (viene de Kobo), se vuelve obligatorio. La base lo vuelve a comprobar al enviar
     (faltan_documentos_previos). */
  function docsPrevios(datos, tipo, modalidad) {
    if (modalidad !== 'nueva') return;
    const persona = APD.personaDeSesion(datos);
    if (!persona) return;
    const propias = APD.solicitudesDe(datos, persona);
    // Los «si aplica» del catálogo (no los que el menú de pruebas dejó sin obligatorio)
    const siAplica = datos.requisito_curso.filter((rc) => rc.tipo_acreditacion === tipo && rc.modalidad === 'nueva' && !rc.obligatorio).map((rc) => rc.requisito);
    for (const requisito of siAplica) {
      const campo = form.querySelector(`[data-campo="doc_${tipo}_nueva_${requisito}"]`);
      if (!campo) continue;
      const previa = propias.find((x) => datos.documento.some((d) => d.solicitud_id === x.id && d.requisito === requisito && d.vigente && d.estado === 'aceptado'));
      if (!previa) { vuelveObligatorio(campo); continue; }
      const ayuda = campo.querySelector('.ayuda');
      if (ayuda && !ayuda.querySelector('[data-doc-previo-solicitud]')) {
        ayuda.append(' ', el('span', { 'data-doc-previo-solicitud': '', texto: `Ya tenemos el de tu solicitud ${previa.folio}.` }));
      }
    }
  }

  /* El curso que corresponde (tipo + nueva o renovación) va en el campo auxiliar «tramite»: de él dependen
     los documentos. Se informa a la persona; no se le pregunta. */
  /* La situación de la licenciatura sólo se pregunta en dictaminador (sesión de trabajo del 23/10/2026): en poda no */
  function pideSituacion() {
    const tipo = (radios('tipo').find((x) => x.checked) || {}).value;
    const v = tipo === 'dictaminador' && document.getElementById('nivel_estudios').value === 'licenciatura' ? 'si' : 'no';
    if (document.getElementById('pedir_situacion').value !== v) ponValor('pedir_situacion', v);
  }
  /* El aviso de lo que le corresponde dice el motivo concreto, no las dos posibilidades (revisión del 14/12/2026): en una
     renovación, cuál acreditación y cuándo vence o venció; en una nueva, si es la primera de ese tipo, o cuál venció hace más
     de un año o fue cancelada. Va antes de las opciones: explica por qué sólo aparece lo que le corresponde. */
  function textoModalidad(datos, tipo, modalidad, anterior, dias) {
    const persona = APD.personaDeSesion(datos);
    const previa = persona ? APD.acreditacionesDe(datos, persona).find((a) => modalidad === 'renovacion' ? a.numero === anterior : a.tipo_acreditacion === tipo) : null;
    if (modalidad === 'renovacion') {
      const cuando = previa ? (previa.vence_en < APD.hoy(datos) ? `, que venció el ${APD.fechaCorta(previa.vence_en)}` : `, que vence el ${APD.fechaCorta(previa.vence_en)}`) : '';
      return `Te corresponde la renovación de tu acreditación ${anterior}${cuando}. Curso de ${dias}. Si esa acreditación no es tuya, avisa a la Secretaría.`;
    }
    if (!previa) return `Te corresponde una solicitud nueva: es tu primera acreditación de ${APD.TIPOS[tipo].toLowerCase()}. Curso de ${dias}.`;
    if (APD.situacion(datos, previa) === 'cancelada') return `Te corresponde una solicitud nueva: tu acreditación ${previa.numero} fue cancelada. Curso de ${dias}.`;
    return `Te corresponde una solicitud nueva: tu acreditación ${previa.numero} venció el ${APD.fechaCorta(previa.vence_en)}, hace más de un año. Curso de ${dias}.`;
  }
  function ponTramite(tipo, modalidad, anterior, datos) {
    ponValor('tramite', tipo && modalidad ? `${tipo}_${modalidad}` : '');
    pideSituacion();
    ponValor('anterior', anterior || '');
    const caja = document.querySelector('[data-modalidad-info]');
    if (!tipo || !modalidad) { caja.hidden = true; return; }
    const c = APD.curso(datos, tipo, modalidad);
    const dias = c ? `${c.dias_duracion} ${c.dias_duracion === 1 ? 'día' : 'días'}` : '';
    document.querySelector('[data-modalidad-texto]').textContent = textoModalidad(datos, tipo, modalidad, anterior, dias);
    // El acuse dice cuánto dura el curso y qué es el último día (ajustes del equipo, 25/10/2026: duración y quinto día)
    const acuseCurso = document.querySelector('[data-acuse-curso]');
    if (acuseCurso) acuseCurso.textContent = !c ? '' : c.dias_duracion > 1
      ? ` El curso es de ${dias}, de lunes a viernes; el día ${c.dias_duracion} es de ${APD.diaFinal(c).toLowerCase()}.`
      : ' El curso es de un día y ese mismo día presentas el examen.';
    caja.hidden = false;
    docsKobo(datos, tipo, modalidad, anterior);
    docsPrevios(datos, tipo, modalidad);
  }

  let alCambiarTipo = () => {};
  function nueva(datos, persona) {
    const op = APD.opciones(datos, persona, []);
    const disponibles = ['poda', 'dictaminador'].filter((t) => op[t].disponible);
    if (!disponibles.length) { sinOpciones(['poda', 'dictaminador'].map((t) => `${APD.TIPOS[t]}: ${op[t].motivo}`)); return false; }

    /* Lo que no se puede pedir hoy no se muestra (revelado progresivo; decisión de Liber del 11/12/2026, que sustituye la de
       deshabilitarlo del 14/10/2026). Su motivo queda como ayuda de la pregunta, a contraste normal (decisión 5 b de Liber;
       auditoría 2026-10-20). Se deshabilita también, para que no viaje ni la tome la validación. */
    const motivos = [];
    for (const r of radios('tipo')) {
      if (op[r.value].disponible) continue;
      r.disabled = true;
      r.closest('label').hidden = true;
      r.checked = false;
      motivos.push(`${APD.TIPOS[r.value]}: ${op[r.value].motivo}`);
    }
    const ayudaMotivo = form.querySelector('[data-motivo-tipo]');
    ayudaMotivo.textContent = motivos.join(' ');
    ayudaMotivo.hidden = !motivos.length;
    if (motivos.length) {
      for (const r of radios('tipo')) {
        const ids = (r.getAttribute('aria-describedby') || '').split(' ').filter(Boolean);
        if (!ids.includes(ayudaMotivo.id)) r.setAttribute('aria-describedby', [ayudaMotivo.id, ...ids].join(' '));
      }
    }
    alCambiarTipo = () => {
      const r = radios('tipo').find((x) => x.checked && !x.disabled);
      if (!r) return ponTramite('', '', '', datos);
      ponTramite(r.value, op[r.value].modalidad, op[r.value].anterior, datos);
    };
    for (const r of radios('tipo')) r.addEventListener('change', alCambiarTipo);

    const pedido = new URLSearchParams(location.search).get('tipo');
    const inicial = disponibles.includes(pedido) ? pedido : disponibles.length === 1 ? disponibles[0] : null;
    if (inicial) { const r = radios('tipo').find((x) => x.value === inicial); r.checked = true; avisa(r); }
    alCambiarTipo();
    return true;
  }

  /* Acuse (Liber, 14/12/2026): dice para qué es la solicitud (título y dato «Acreditación»), que se manda por correo y a
     qué dirección (correo S1), y debajo el resumen de lo enviado: la revisión del último paso, sin «Editar». */
  function acuseDeLaSolicitud(datos, persona) {
    const acuse = document.querySelector('[data-acuse]');
    if (!acuse) return;
    const [tipo, modalidad] = document.getElementById('tramite').value.split('_');
    if (!APD.TIPOS[tipo]) return;
    const nombre = APD.TIPOS[tipo].toLowerCase();
    const titulo = acuse.querySelector('.titulo-paso');
    if (titulo && !document.querySelector('[data-observaciones]:not([hidden])')) {
      titulo.textContent = modalidad === 'renovacion' ? `Recibimos tu solicitud de renovación de ${nombre}` : `Recibimos tu solicitud de ${nombre}`;
    }
    const acred = acuse.querySelector('[data-acuse-acreditacion]');
    if (acred) acred.textContent = `${APD.TIPOS[tipo]} · ${modalidad === 'renovacion' ? 'renovación' : 'solicitud nueva'}`;
    const folio = ((acuse.querySelector('[data-acuse-folio]') || {}).textContent || '').trim();
    const descarga = acuse.querySelector('[data-acuse-descarga]');
    if (descarga && folio) { descarga.href = `documento.html?doc=acuse&folio=${encodeURIComponent(folio)}`; descarga.hidden = false; }
    // Sin el resumen «Lo que enviaste» (Liber, 15/12/2026): el correo va antes de «Qué sigue»
    correoDelAcuse(acuse, acuse.querySelector('.secuencia'), persona, folio, tipo, modalidad);
  }

  /* El correo del acuse (Liber, 14/12/2026; app/correos.js): S1 al enviar la solicitud, S8 (propuesto) al reenviar una
     corrección. Va entre los datos del acuse y «Qué sigue». */
  function correoDelAcuse(acuse, resumen, persona, folio, tipo, modalidad) {
    const fecha = ((acuse.querySelector('[data-acuse-fecha]') || {}).textContent || '').trim();
    const tramite = `${APD.TIPOS[tipo]} · ${modalidad === 'renovacion' ? 'renovación' : 'solicitud nueva'}`;
    const plazo = ((acuse.querySelector('[data-param="dias_habiles_revision"]') || {}).textContent || '10').trim();
    APD_CORREO.muestra(acuse, Object.assign({ a: APD_CORREO.de(persona), antes: resumen }, acuse.dataset.correccion === 'si' ? {
      clave: 'S8', asunto: `Recibimos la corrección de tu solicitud ${folio}`,
      lineas: [`Folio: ${folio}. Acreditación: ${tramite}.`, fecha ? `Corrección recibida el ${fecha}.` : '',
        'La Secretaría revisa los documentos que corregiste; lo que ya te aceptó no lo vuelve a revisar.',
        'Si está en orden, te asigna una cita de cotejo documental. Si todavía falta algo, te lo indica por correo y en «Mis trámites».']
    } : {
      clave: 'S1', asunto: `Recibimos tu solicitud ${folio}`,
      lineas: [`Folio: ${folio}. Acreditación: ${tramite}.`, fecha ? `Recibida el ${fecha}.` : '',
        `La Secretaría revisa tus documentos en un plazo de hasta ${plazo} días hábiles.`,
        'Va adjunto el acuse en PDF, con el resumen de lo que enviaste: tus datos y tus documentos.']
    }));
  }

  /* Al reenviar con lo corregido, la confirmación es la de una corrección (sesión de trabajo del 23/10/2026, nuevo 6):
     «Recibimos la corrección de tus documentos», no «Recibimos tu solicitud», con los pasos que siguen a una corrección.
     El acuse del estándar sólo llena el folio y la fecha; el título, la etiqueta de la fecha y los pasos son de la página. */
  function acuseDeCorreccion() {
    const acuse = document.querySelector('[data-acuse]');
    if (!acuse) return;
    acuse.dataset.correccion = 'si';
    acuse.querySelector('.titulo-paso').textContent = 'Recibimos la corrección de tus documentos';
    const bajada = acuse.querySelector('.bajada');
    if (bajada) bajada.textContent = 'Tu solicitud conserva su folio: es la referencia de tu trámite.';
    const fecha = acuse.querySelector('[data-acuse-fecha]');
    const etq = fecha && fecha.parentElement.querySelector('.acuse-etq');
    if (etq) etq.textContent = 'Corrección recibida el';
    const pasos = acuse.querySelector('.secuencia');
    if (pasos) pasos.replaceChildren(...[
      'La Secretaría revisa los documentos que corregiste. Lo que ya te aceptó no lo vuelve a revisar.',
      'Si lo corregido está en orden, te asigna una cita de cotejo documental: llevas los originales, sin copias, y tu comprobante de pago.',
      'Si todavía falta algo, te lo indica en «Mis trámites» y lo vuelves a corregir en línea.'
    ].map((texto) => el('li', { class: 'secuencia-item', texto })));
  }

  /* Devuelve la solicitud que se continúa, o null si no se puede */
  function continua(datos, persona, folio) {
    const s = APD.solicitudesDe(datos, persona).find((x) => x.folio === folio);
    if (!s || !['borrador', 'con_observaciones'].includes(s.estado)) {
      sinOpciones([`No encontramos la solicitud ${folio} entre tus trámites, o ya no se puede modificar.`]);
      return null;
    }
    Object.assign(document.querySelector('[data-bajada-tramite]'), { textContent: `Continúas la solicitud ${s.folio}. La acreditación ya no cambia.`, hidden: false });
    fija('tipo', s.tipo_acreditacion);
    const ant = s.acreditacion_anterior_id ? datos.acreditacion.find((a) => a.id === s.acreditacion_anterior_id) : null;
    ponTramite(s.tipo_acreditacion, s.modalidad, ant ? ant.numero : '', datos);
    // Estudios en los dos tipos (nivel; con licenciatura o posgrado, carrera y situación); experiencia, en dictaminador
    llenaEstudios(s);
    if (s.tipo_acreditacion === 'dictaminador') ponValor('anios_experiencia', s.anios_experiencia);
    APD.llenaAdscripcion(form, datos, s);
    // Cómo quiere su factura (decisión 2026-12-11); lo que guardó antes de la pregunta queda sin responder
    if (typeof s.factura_con_datos === 'boolean') {
      const fd = radios('factura_datos').find((x) => x.value === (s.factura_con_datos ? 'si' : 'no'));
      if (fd) { fd.checked = true; avisa(fd); }
    }

    const docs = datos.documento.filter((d) => d.solicitud_id === s.id && d.vigente);
    const req = Object.fromEntries(datos.requisito.map((r) => [r.clave, r.nombre]));
    const observados = [];
    for (const d of docs) {
      const campo = form.querySelector(`[data-campo="doc_${s.tipo_acreditacion}_${s.modalidad}_${d.requisito}"]`);
      if (!campo) continue;
      previos.set(campo.dataset.campo, d);
      if (d.estado === 'con_observacion') { marcaObservado(campo, d, persona); observados.push(campo); }
      else if (d.estado === 'aceptado') marcaAceptado(campo, d, persona);
      else marcaCargado(campo, d, persona);
    }
    // Lo observado va primero en su paso, en el mismo orden entre sí (D2)
    for (const campo of observados.slice().reverse()) campo.parentElement.prepend(campo);
    const obs = docs.filter((d) => d.estado === 'con_observacion');
    if (s.estado === 'con_observaciones') { acuseDeCorreccion(); soloLoObservado(s, docs); }
    if (obs.length) {
      document.querySelector('[data-observaciones-lista]').replaceChildren(...obs.map((d) => {
        const campo = form.querySelector(`[data-campo="doc_${s.tipo_acreditacion}_${s.modalidad}_${d.requisito}"]`);
        const etq = campo && campo.querySelector('.etiqueta');
        const nombre = req[d.requisito] || d.requisito;
        return el('li', {}, [etq && etq.id ? el('a', { href: `#${etq.id}`, texto: nombre }) : document.createTextNode(nombre)]);
      }));
      document.querySelector('[data-observaciones-nota]').textContent = obs.length === 1
        ? 'Abajo está, con lo que debes corregir. Lo demás ya está aceptado y no cambia.'
        : 'Abajo están, cada uno con lo que debes corregir. Lo demás ya está aceptado y no cambia.';
      // Cuántas oportunidades le quedan para corregir, contando ésta, o que es la última (ajustes del equipo, 25/10/2026; lo
      // del cotejo no cuenta y lo dice). Va en el aviso de lo que debe corregir, sin cambiar el HTML de la página.
      const oport = APD.oportunidades(datos, s);
      const nota = document.querySelector('[data-observaciones-nota]');
      if (oport && nota && !nota.parentElement.querySelector('[data-oportunidades]')) {
        nota.after(el('p', { 'data-oportunidades': oport.ultima ? 'ultima' : oport.cotejo ? 'cotejo' : String(oport.quedan) }, [el('strong', { texto: oport.texto }), oport.detalle ? document.createTextNode(` ${oport.detalle}`) : null]));
      }
      document.querySelector('[data-observaciones]').hidden = false;
      const bajada = document.querySelector('[data-bajada-tramite]');
      if (bajada) bajada.hidden = false;
      if (bajada) bajada.textContent = `Corriges la solicitud ${s.folio}: ${obs.length === 1 ? 'tienes 1 observación' : `tienes ${obs.length} observaciones`} en «Documentos» (paso 3). La acreditación ya no cambia.`;
    }
    return s;
  }

  /* Al corregir, sólo lo observado (Liber, 14/12/2026): la pantalla muestra los documentos con observación y nada más; lo
     aceptado, el trámite, «Tu trabajo» y la factura quedan fijos y no se ven. Excepciones: si se observó el comprobante de
     estudios, se abren los estudios (la persona corrige su grado, R53); si se observó la constancia de situación fiscal, la
     pregunta de la factura. Lo fijo no se oculta con hidden: un campo oculto así no viaja y el envío lo perdería; se oculta
     a la vista (clase) y la base lo vuelve a fijar (solicitud_cambio). */
  function soloLoObservado(s, docs) {
    const observado = (req) => docs.some((d) => d.requisito === req && d.estado === 'con_observacion');
    const estudios = observado('comprobante_estudios');
    const factura = observado('constancia_situacion_fiscal');
    document.body.classList.add('correccion-solo-observado');
    const oculta = (x) => { if (x) x.classList.add('oculto-correccion'); };
    // Documentos: fuera lo que no tiene observación
    for (const campo of form.querySelectorAll(`[data-si="tramite=${s.tipo_acreditacion}_${s.modalidad}"] [data-campo^="doc_"]`)) {
      const req = campo.dataset.campo.replace(`doc_${s.tipo_acreditacion}_${s.modalidad}_`, '');
      if (!observado(req)) oculta(campo);
    }
    // La factura: su pregunta y su título, salvo que se observara la constancia
    if (!factura) { const f = form.querySelector('[data-campo="factura_datos"]'); oculta(f); oculta(f && f.previousElementSibling); }
    // Sin observaciones de estudios, la corrección empieza y termina en «Documentos»: sin barra de pasos ni «Atrás» hacia
    // «Tu perfil». Con ellas, «Tu perfil» muestra sólo los estudios.
    const perfil = form.querySelector('section[data-paso][data-titulo="Tu perfil"]');
    if (estudios && perfil) {
      for (const x of perfil.querySelectorAll('[data-campo="adscrito"], [data-campo="tipo_adscripcion"], [data-adscripcion-propuesta]')) oculta(x);
      for (const h of perfil.querySelectorAll('h3.titulo-bloque')) if (/Tu trabajo/.test(h.textContent)) oculta(h);
    } else {
      document.body.classList.add('correccion-sin-perfil');
    }
    // La revisión del final: sólo los bloques y los documentos que se corrigen
    form.addEventListener('formkit:paso', () => {
      const lista = form.querySelector('[data-revision-lista]');
      if (!lista) return;
      for (const b of lista.querySelectorAll('.rev-bloque')) {
        const t = (b.querySelector('.rev-rotulo') || {}).textContent || '';
        if (t === 'Trámite' || (t === 'Tu perfil' && !estudios)) { b.remove(); continue; }
        if (t === 'Tu perfil') {
          // Sólo lo de los estudios
          const dts = [...b.querySelectorAll('dt.rev-dato-etq')];
          const deEstudios = new Set(['nivel_estudios', 'carrera', 'carrera_tecnica', 'estatus_estudios', 'anios_experiencia']
            .map((n) => { const c = form.querySelector(`[data-campo="${n}"]`); return c ? etiquetaCampo(c) : ''; }).filter(Boolean));
          for (const dt of dts) if (!deEstudios.has(dt.textContent.replace(/\s+/g, ' ').trim())) { dt.nextElementSibling.remove(); dt.remove(); }
          continue;
        }
        if (t === 'Documentos') {
          const visibles = new Set([...form.querySelectorAll('section[data-paso][data-titulo="Documentos"] [data-campo]:not(.oculto-correccion)')]
            .filter((c) => !c.closest('.oculto-correccion') && !c.closest('[hidden]:not([data-paso])')).map((c) => etiquetaCampo(c)));
          for (const dt of [...b.querySelectorAll('dt.rev-dato-etq')]) if (!visibles.has(dt.textContent.replace(/\s+/g, ' ').trim())) { dt.nextElementSibling.remove(); dt.remove(); }
        }
      }
    });
  }

  /* Experiencia mínima según el perfil: el mínimo lo calcula el núcleo con FORMKIT_CONFIG.limitesSegun.experiencia
     (data-min-segun, config-solicitud.js); aquí sólo se ajustan los textos que lo explican. Sin perfil completo, o por
     clasificar, el mínimo queda en 0 y la Secretaría lo revisa. */
  function experiencia(datos) {
    const valor = (n) => { const r = radios(n).find((x) => x.checked); return r ? r.value : ''; };
    const nivel = document.getElementById('nivel_estudios').value;
    const superior = APD.SUPERIORES.includes(nivel);
    // La indicación de escribir la carrera del posgrado sólo con maestría o doctorado
    document.querySelector('[data-ayuda-posgrado]').hidden = !['maestria', 'doctorado'].includes(nivel);
    const p = APD.perfilAcademico(datos, nivel, superior ? valor('estatus_estudios') : '', superior ? document.getElementById('carrera').value : '');
    document.querySelector('[data-perfil-no-cumple]').hidden = !(p && p.perfil === 'no_cumple');
    const texto = document.querySelector('[data-experiencia-minima]');
    if (!texto.dataset.original) texto.dataset.original = texto.textContent;
    texto.textContent = !p ? texto.dataset.original
      : p.perfil === 'por_clasificar'
        ? 'Dos años si tu carrera es de las que piden los lineamientos o afín; cinco si no. La Secretaría la revisa con tus documentos.'
        : p.perfil === 'no_cumple'
          ? 'Con tu perfil se piden al menos cinco años. Puedes enviar con menos: la Secretaría decide con tus documentos.'
          : `Con tu perfil se piden al menos ${p.minimo === 2 ? 'dos' : 'cinco'} años.`;
  }

  /* ----- Pasos en el historial del navegador (B2): «Atrás» regresa al paso anterior, no saca de la solicitud -----
     Desde el estándar 1.8.0 lo hace el módulo de pasos (1.6.2, C4-05): cada paso deja su entrada en el historial y, con
     el acuse a la vista, «Atrás» sale de la página. Aquí sólo se abre un paso al cargar sin agregar entrada: la de la
     página dice ese paso. */
  /* Falla del estándar 1.8.0, registrada como P221 (continuidad B6-03): al recargar, el módulo de pasos reescribe la
     entrada del historial con el paso 1 y conserva su número; al recuperar el borrador abre el paso con una entrada
     NUEVA, y al descartarlo deja atrás las entradas de antes. Cada «Atrás» ya no cambiaba nada una vez (Documentos →
     Trámite → Trámite). Mientras el estándar lo corrige: se lee la entrada antes de que el estándar la reescriba (este
     archivo corre antes de DOMContentLoaded); al recuperar, la entrada nueva sustituye a la recargada (con su número), y al descartar se
     regresa a la primera entrada del formulario, que es su primer paso. */
  const entradaAlCargar = ((st) => (st && st.formkitForm === form.id && Number.isInteger(st.formkitEntrada) ? st.formkitEntrada : 0))(history.state);
  function rodeaHistorialDelBorrador(franjaDelBorrador) {
    if (!franjaDelBorrador || entradaAlCargar < 1) return;
    let pendiente = true;
    franjaDelBorrador.addEventListener('click', (e) => {
      const a = e.target.closest('[data-borrador="recuperar"], [data-borrador="descartar-si"]');
      if (!a || !pendiente) return;
      pendiente = false;
      if (a.dataset.borrador === 'recuperar') {
        const push = history.pushState;
        /* La entrada sustituida conserva su número; el módulo de pasos se pone al día con él como cuando llega con «Atrás»
           (si no, el acuse calculaba mal cuántas entradas regresar y «Atrás» se pasaba de «Mis trámites»). */
        history.pushState = function (estado, titulo, url) {
          history.pushState = push;
          const corregido = { ...estado, formkitEntrada: entradaAlCargar };
          history.replaceState(corregido, titulo, url);
          window.dispatchEvent(new PopStateEvent('popstate', { state: corregido }));
        };
        setTimeout(() => { history.pushState = push; }, 0);
      } else setTimeout(() => history.go(-entradaAlCargar), 0);
    }, true);
  }

  function irAlCargar(i) {
    FormKit.pasos.ir(i, { historial: false });
    history.replaceState({ ...(history.state && typeof history.state === 'object' ? history.state : {}), formkitPaso: FormKit.pasos.actual() }, '');
  }

  /* ----- «Editar» desde la revisión (B13): «Continuar» regresa a la revisión, sin recorrer los pasos ----- */
  function editarDesdeRevision() {
    let editando = false;
    form.addEventListener('click', (e) => {
      if (e.target.closest('[data-revision] [data-editar]')) { editando = true; return; }
      const sigue = e.target.closest('[data-accion="siguiente"]');
      if (!sigue || !editando) return;
      // Se valida lo de en medio, como al avanzar con la barra: si algo falta, se queda en ese paso con su error
      e.stopPropagation();
      FormKit.pasos.ir(FormKit.pasos.total - 1);
    }, true);
    form.addEventListener('formkit:paso', (e) => {
      const enRevision = e.detail.paso.hasAttribute('data-revision');
      if (enRevision) editando = false;
      for (const b of form.querySelectorAll('[data-paso]:not([data-revision]) [data-accion="siguiente"]')) {
        if (!b.dataset.textoOriginal) b.dataset.textoOriginal = b.textContent;
        b.textContent = editando && !enRevision ? 'Volver a la revisión' : b.dataset.textoOriginal;
      }
    });
  }

  /* ----- Borrador en este dispositivo (B2) -----
     Es el del núcleo (estándar 1.5.0, P148): la clave la pone app/config-solicitud.js en el formulario y los documentos los
     guarda su proveedor de archivos. El núcleo guarda los campos y el paso desde el primer gesto de la persona, así que
     lo que esta página precarga al continuar una solicitud no crea un borrador. Aquí queda lo propio del trámite:
       · la franja se ofrece cuando la solicitud ya está lista para la persona (el núcleo la muestra al iniciar el
         formulario, antes de que lleguen sus datos) y nunca si hoy no puede pedir nada;
       · al recuperarlo, las declaraciones se vuelven a marcar (no se recuperan), un tipo que ya no se puede pedir no queda
         elegido, y cuando llegan los documentos se recalculan el curso, la experiencia y, si iba en ella, la revisión;
       · la recuperación y el descarte se dicen también en pantalla. */
  const franja = document.querySelector('[data-franja-borrador]');
  const notaBorrador = document.querySelector('[data-borrador-recuperado]');
  // «No soy un programa automático» ya no va en la solicitud: se marca al crear la cuenta (decisión 13 a, C3-03)
  const DECLARACIONES = ['protesta', 'aviso'];
  let solicitudLista = false;
  let franjaEnEspera = false;
  const esperaFranja = () => { if (franja && !franja.hidden && !solicitudLista) { franja.hidden = true; franjaEnEspera = true; } };
  document.addEventListener('DOMContentLoaded', esperaFranja);
  /* Falla del estándar, registrada como P179 (RS-01; auditoría 2026-10-20, también B4-02): al recuperar o descartar el
     borrador, el núcleo (formkit.core.js, iniciaFranja) oculta la franja con el botón enfocado y el foco cae en <body>.
     Mientras el estándar lo corrige, el foco va al primer campo del paso que queda a la vista (el recuperado, o el primero
     al descartar); lo recuperado se anuncia una vez en la región de anuncios del estándar. */
  function alPrimerCampo() {
    const paso = (FormKit.pasos && FormKit.pasos.elementos && FormKit.pasos.elementos[FormKit.pasos.actual()]) || form;
    const campos = [...paso.querySelectorAll('input:not([type="hidden"]), select, textarea')].filter((c) => !c.disabled && c.checkVisibility());
    const c = campos[0] && campos[0].type === 'radio' ? (campos.find((x) => x.name === campos[0].name && x.checked) || campos[0]) : campos[0];
    if (c) c.focus();
  }
  function borrador(alRecuperar) {
    const { ctx } = FormKit.iniciar(form);
    esperaFranja();
    /* Falla del estándar, registrada como P186 (auditoría 2026-10-20, B4-03): el núcleo vuelve a escribir «Borrador
       guardado en este dispositivo.» en su indicador (aria-live) con cada cambio, y se anunciaba cada vez (5 veces en el
       paso de documentos). El indicador de la página ya no es región viva: se ve como siempre y se anuncia una sola vez,
       la primera que se guarda. */
    const indicador = document.querySelector('[data-guardado]');
    let guardadoDicho = false;
    if (indicador && ctx.alBorrador) ctx.alBorrador({ escribe() {
      if (guardadoDicho) return;
      // El núcleo avisa antes de pintar el indicador, y lo pinta sólo si de verdad se guardó
      queueMicrotask(() => { if (!guardadoDicho && indicador.hasAttribute('data-visible')) { guardadoDicho = true; FormKit.anuncia(indicador.textContent); } });
    } });
    // La carrera escrita (combo libre) también revisa su formato (auditoría «intentar romperlo», F1 12)
    APD.formatoEnCombos(ctx);
    // Después de que el módulo de pasos abre el paso recuperado (estándar 1.8.0: se suscribe con ctx.alBorrador)
    ctx.alBorrador({ restaura() {
      for (const n of DECLARACIONES) for (const c of form.querySelectorAll(`input[name="${n}"]`)) c.checked = false;
      // El tipo restaurado vuelve a calcular el curso y sus documentos; uno que ya no se puede pedir no queda elegido
      for (const r of radios('tipo')) if (r.disabled) r.checked = false;
      const r = radios('tipo').find((x) => x.checked);
      if (r) avisa(r);
      FormKit.anuncia(FormKit.config.mensajes.borradorRecuperado, { visible: notaBorrador });
      // Los documentos llegan del proveedor después de restaurar los campos
      setTimeout(() => window.APD_SOLICITUD.borradorArchivos.leyendo().catch(() => {}).then(() => setTimeout(alRecuperar, 50)), 0);
    } });
    rodeaHistorialDelBorrador(franja);
    if (franja) {
      franja.addEventListener('click', (e) => {
        const a = e.target.closest('[data-borrador="recuperar"], [data-borrador="descartar-si"]');
        if (!a) return;
        if (a.dataset.borrador === 'descartar-si') FormKit.anuncia('Se descartó el borrador.', { visible: notaBorrador });
        alPrimerCampo();
      });
    }
    solicitudLista = true;
    if (franjaEnEspera) franja.hidden = false;
  }

  APD.cargar().then((datos) => {
    const persona = APD.requiereSesion(datos);
    if (!persona) return;
    window.APD_SOLICITUD.usaCatalogo(datos);
    // Catálogos depurados por la administración (pantalla «Catálogos», 15/12/2026): las listas de empresas y carreras que se
    // sugieren salen de los datos ya con los cambios aplicados (sin las ocultas ni las juntadas), como las serviría la base
    const cat = window.FORMKIT_CATALOGOS || {};
    const ordena = (l) => l.map((x) => x.nombre).sort((a, b) => a.localeCompare(b, 'es'));
    if (cat.empresas) cat.empresas = Object.assign({}, cat.empresas, { filas: ordena((datos.organizacion || []).filter((o) => o.activa && o.tipo === 'privada' && !o.fusionada_en)) });
    if (cat.carreras) cat.carreras = Object.assign({}, cat.carreras, { filas: ordena((datos.carrera || []).filter((c) => c.activa && !c.fusionada_en && ['principal', 'afin', 'disciplina_afin'].includes(c.grupo))) });
    if (FormKit.combo) FormKit.combo.recarga();
    for (const ev of ['input', 'change']) {
      form.addEventListener(ev, (e) => {
        if (e.target.name === 'nivel_estudios') pideSituacion();
        if (['nivel_estudios', 'estatus_estudios', 'carrera'].includes(e.target.name)) experiencia(datos);
      });
    }
    APD.pintaSesion(document.querySelector('[data-sesion]'), persona);
    // Lectura automática de la constancia al cargarla: avisa, nunca bloquea (P217, app/lector-documentos.js)
    if (window.APD_LECTOR) APD_LECTOR.vigila(form, persona, APD.hoy(datos));
    form.addEventListener('formkit:paso', () => revisionConNombres(persona));
    // El módulo del acuse encadena el alEnviar de la página y pinta el acuse después: lo propio va al terminar de pintarlo
    // (el acuse estándar no lanza formkit:enviado cuando el módulo está cargado)
    window.FORMKIT_OPCIONES.alEnviar = () => setTimeout(() => acuseDeLaSolicitud(datos, persona), 0);
    const folio = new URLSearchParams(location.search).get('folio');
    const s = folio ? continua(datos, persona, folio) : null;
    const hayFormulario = folio ? Boolean(s) : nueva(datos, persona);
    if (hayFormulario && !folio) { proponAdscripcion(datos, persona); proponEstudios(datos, persona); }
    experiencia(datos);
    if (!hayFormulario) { esperaFranja(); return; }
    // Corregir y reenviar abre donde está lo que hay que corregir: el paso de documentos (D2)
    if (s && s.estado === 'con_observaciones') irAlCargar(2);
    editarDesdeRevision();
    borrador(() => {
      alCambiarTipo();
      pideSituacion();
      experiencia(datos);
      // Si lo recuperado deja a la persona en la revisión, se vuelve a pintar con lo de ahora
      const actual = FormKit.pasos.elementos[FormKit.pasos.actual()];
      if (actual && actual.hasAttribute('data-revision') && FormKit.revision) { FormKit.revision.pinta(); revisionConNombres(persona); }
      // Si al repintar el paso el campo enfocado desapareció, el foco vuelve al primero del paso (RS-01)
      if (document.activeElement === document.body) alPrimerCampo();
    });
  }).catch((e) => {
    if (window.console) console.error(e);
    sinOpciones(['No se pudo cargar tu información. Intenta de nuevo más tarde.']);
  });
}());
