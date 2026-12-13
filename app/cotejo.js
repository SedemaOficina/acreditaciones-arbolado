/* cotejo.js · «Atender una cita de cotejo» (personal, etapa 2).

   Reglas del cotejo presencial (decisiones 2026-10-17, Liber; la base las vuelve a aplicar, 03-apd-reglas.sql):
     · Si la persona no se presenta: se le da una cita nueva una sola vez; a la segunda inasistencia la solicitud se
       cierra como «concluida sin atender».
     · Si no es la persona de la fotografía ni de la identificación: no se atiende la cita, se avisa a la Dirección y
       la cuenta queda bloqueada hasta aclararlo.
     · Si un documento no coincide con el que cargó: si la persona puede conseguir hoy el correcto, la cita queda en
       pausa; lo carga en «Mis trámites» y aquí se retoma el cotejo de ese documento. Si no, la solicitud regresa con
       observaciones, la persona corrige en línea y, tras una nueva revisión, recibe otra cita.
     · Si no presenta el comprobante de pago: no se termina el cotejo; se le da otra cita y conserva el monto.
     · Con todo en orden y la factura cargada, la solicitud pasa a «En espera de grupo» y se abre el expediente de la
       persona (si es su primer trámite).
   Por pasos (decisión de Liber del 24/10/2026; módulo «pasos» del Estándar 1.5.1): «¿Es la persona?» (llegada e
   identidad), «Documentos originales», «Pago y factura» y «Resultado», con el resumen antes de registrar. Si no se
   presentó o no es la persona, de «¿Es la persona?» se pasa a «Resultado»; si un documento no es igual, de «Documentos
   originales» también. Al retomar una pausa no hay primer paso. Una sola acción para registrar, en «Resultado», cuyo
   texto cambia con el resultado. Cerrar la solicitud o no atender a la persona piden confirmación.

   Campos auxiliares que calcula la página (y el servidor por su cuenta, con apd.cita y los documentos):
   pedir_llegada, pedir_identidad, pedir_documentos, cotejar_<requisito>, pedir_hoy, pedir_pago, pedir_factura y resultado.

   El registro es una SIMULACIÓN: se recuerda en este navegador (APD_PERSONAL.guardaCotejo; la factura, en IndexedDB). En la etapa 3 lo sustituye la API del personal. */
(function () {
  'use strict';
  /* Fechas (decisión 16 b, 20/10/2026): la cita en los avisos y encabezados, con fecha larga («martes 20 de octubre de
     2026 a las 10:00»); en la línea de datos, la ficha, las ayudas y los mensajes de error, dd/mm/aaaa */
  const { el, fechaLarga, fechaCorta, datosLista } = APD;
  const P = APD_PERSONAL;
  const $ = (s, raiz) => (raiz || document).querySelector(s);
  const $$ = (s, raiz) => Array.from((raiz || document).querySelectorAll(s));
  const form = document.getElementById('formulario');
  const folio = new URLSearchParams(location.search).get('folio') || '';

  const RESULTADOS = {
    terminado: { boton: 'Terminar el cotejo', clase: 'btn-primario' },
    pausa: { boton: 'Poner la cita en pausa', clase: 'btn-primario' },
    con_observaciones: { boton: 'Regresar con observaciones', clase: 'btn-primario' },
    otra_cita: { boton: 'Darle otra cita', clase: 'btn-primario' },
    no_se_presento: { boton: 'Registrar la inasistencia y la cita nueva', clase: 'btn-primario' },
    cerrar: { boton: 'Cerrar la solicitud', clase: 'btn-peligro-contorno' },
    no_es_la_persona: { boton: 'No atender y avisar a la Dirección', clase: 'btn-peligro-contorno' },
    '': { boton: 'Registrar la cita', clase: 'btn-primario' }
  };

  function ponValor(id, valor) {
    const c = document.getElementById(id);
    if (!c || c.value === valor) return;
    c.value = valor;
    APD.avisa(c);
  }
  // La fecha de la cita nueva se escribe como día/mes/año (formato «fecha-dma», auditoría 2026-10-18, D9); se guarda
  // como AAAA-MM-DD
  const isoDe = (dma) => (window.FORMKIT_VALIDACIONES && FORMKIT_VALIDACIONES.isoDeDma(dma)) || dma;
  const hayVisor = () => Boolean(window.FormKit && FormKit.visor);
  const elegido = (nombre) => { const r = $(`input[name="${nombre}"]:checked`, form); return r ? r.value : ''; };
  const lista = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}` : xs[0] || '');
  const falla = (texto) => { $('[data-cargando]').textContent = texto; };
  const retomaInicial = (s) => (s.cotejo_pausa ? 'en_pausa' : 'pendiente');

  APD.cargar().then((datos) => {
    P.pintaSesion($('[data-sesion-personal]'), 'citas');
    const s = datos.solicitud.find((x) => x.folio === folio);
    if (!s) return falla('No se encontró esa cita. Vuelva a las citas de cotejo y elíjala de nuevo.');
    const p = datos.solicitante.find((x) => x.id === s.solicitante_id);
    if (p.estado === 'bloqueada' || s.cotejo_bloqueado) return falla('Esta cita no se atendió: no era la persona de la fotografía. La cuenta está bloqueada hasta que la Dirección lo aclare.');
    if (s.estado !== 'validada_en_linea' || !s.cita_en) {
      return falla(`Esta solicitud no tiene una cita de cotejo por atender. Su situación actual es «${APD.nombrePersonal(s.estado)}».`);
    }
    const req = Object.fromEntries(datos.requisito.map((r) => [r.clave, r]));
    const docs = datos.documento.filter((d) => d.solicitud_id === s.id && d.vigente && req[d.requisito] && req[d.requisito].momento === 'en_linea');
    const pausa = s.cotejo_pausa || null;
    const retoma = Boolean(pausa);
    // Lo que la persona ya cargó de nuevo desde la pausa: se vuelve a leer al volver a la pestaña o cuando otra pestaña
    // guarda algo, y otra vez al registrar (auditoría «intentar romperlo», F2 A7: la página se quedaba con lo del inicio)
    let nuevos = new Set(P.cargadosEnPausa(datos, s).map((d) => d.requisito));
    // En el orden de la pantalla (el del catálogo de requisitos)
    const aCotejar = $$('[data-doc]', form).map((a) => a.dataset.doc).filter((k) => docs.some((d) => d.requisito === k) && (!retoma || pausa.docs.includes(k)));
    // Inasistencias de esta solicitud, como las cuenta la base: todas sus citas en que no se presentó, aunque la
    // solicitud se haya vuelto a validar (auditoría de tareas, A4; decisión 2026-10-14 «a la segunda se cierra»)
    const inasistencias = Math.max(s.inasistencias || 0, (datos.cita || []).filter((c) => c.solicitud_id === s.id && c.resultado === 'no_se_presento').length);
    const maxInasistencias = Number(APD.parametro(datos, 'inasistencias_cotejo_maximas')) || 2;
    // El expediente lo asigna la base al terminar el cotejo, consecutivo (apd.asignar_expediente): la página no lo anticipa
    // al abrir; muestra el que quedó (auditoría «intentar romperlo», F2 A4: dos ventanillas daban el mismo a dos personas)
    const expediente = p.numero_expediente || null;
    /* La cita que se abrió y su situación (F2 A3): al registrar se compara con lo guardado de ahora; si otra pestaña ya
       registró algo de esta cita (una inasistencia con cita nueva, una pausa, el cotejo), no se guarda. En la etapa 3, la API
       responde 409 «Esta cita ya se registró». */
    const citaAbierta = (datos.cita || []).find((c) => c.solicitud_id === s.id && ['pendiente', 'en_pausa'].includes(c.resultado));
    const desde = citaAbierta ? citaAbierta.resultado : retomaInicial(s);
    const ms = (iso) => new Date(iso).getTime();
    const anterior = s.acreditacion_anterior_id ? datos.acreditacion.find((a) => a.id === s.acreditacion_anterior_id) : null;
    const nombre = APD.nombreCompleto(p);

    /* ----- Cabeza: la cita, la solicitud y la persona ----- */
    $('[data-titulo]').textContent = `${APD.TIPOS[s.tipo_acreditacion]} · ${APD.MODALIDADES[s.modalidad].toLowerCase()}`;
    $('[data-bajada]').replaceChildren(APD.lineaDatos([
      [document.createTextNode('Folio de la solicitud '), el('strong', { class: 'mono', texto: s.folio })],
      `cita del ${fechaCorta(s.cita_en, { hora: true })}`,
      `documentos validados en línea el ${fechaCorta(s.estado_desde)}`
    ]));
    $('[data-estado]').replaceChildren(retoma ? APD.estado('Cita en pausa', 'marcha') : APD.estado('Cita asignada', 'pend'));
    // Volver a la agenda del día de la cita, no al de hoy (auditoría 2026-10-18, B8)
    for (const a of $$('a[data-volver], [data-hecho-acciones] a[href="citas.html"]')) a.href = `citas.html?dia=${P.diaDe(s.cita_en)}`;
    const iniciales = `${(p.nombre || '').charAt(0)}${(p.primer_apellido || '').charAt(0)}`;
    const foto = el('div', { class: 'perfil-foto perfil-foto-chica' }, [el('span', { class: 'perfil-iniciales', 'aria-hidden': 'true', texto: iniciales })]);
    $('[data-iniciales]').textContent = iniciales;
    $('[data-nombre-persona]').textContent = nombre;
    if (typeof APD_ARCHIVOS_PRUEBA !== 'undefined') APD_ARCHIVOS_PRUEBA.foto(p.curp).then((r) => {
      if (!r || !r.blob) return;
      const url = URL.createObjectURL(r.blob);
      foto.append(el('img', { class: 'perfil-imagen', src: url, alt: `Fotografía de ${nombre}` }));
      // Al retomar una pausa no hay paso «¿Es la persona?» (se quita antes de iniciar): no hay dónde poner la grande
      const grande = $('[data-foto-grande]');
      if (!grande) return;
      grande.dataset.conImagen = 'si';
      grande.append(el('img', { class: 'perfil-imagen', src: url, alt: `Fotografía de la cuenta de ${nombre}` }));
    });
    $('[data-persona]').replaceChildren(el('div', { class: 'persona-con-foto' }, [foto, el('div', {}, [datosLista([
      ['Persona', nombre],
      ['CURP', p.curp],
      ['Número de expediente', p.numero_expediente || 'Todavía no tiene: el expediente físico se abre al terminar este cotejo (es su primer trámite)'],
      ...APD.adscripcionPares(datos, s, 'Adscripción'),
      ['Acreditación que renueva', anterior ? `${anterior.numero}, vence el ${fechaCorta(anterior.vence_en)}` : '']
    ])])]));
    /* ----- Escritorio (decisión de Liber del 25/10/2026; DIAGNOSTICO.md, 4.2) -----
       De 1024 a 1279 px la cabeza es la franja de contexto fija (como en «Revisar una solicitud») y la ficha entra a «Datos
       de la persona»; desde 1280 px es la columna fija de la persona, con la fotografía de la cuenta en grande, su ficha y,
       debajo, la barra de pasos vertical. Desde 1024 px los avisos de la cita (pausa, segunda cita) van arriba del
       formulario. Debajo de 1024 px todo regresa a su lugar (APD_PERSONAL.acomodaEscritorio). */
    {
      const conFoto = $('[data-persona] .persona-con-foto');
      const ficha = conFoto.lastElementChild;
      // La línea corta de la franja y de la columna de la persona: folio y cita (la completa queda en la tarjeta de teléfono)
      $('[data-bajada]').after(APD.lineaDatos([el('strong', { class: 'mono', texto: s.folio }), `cita del ${fechaCorta(s.cita_en, { hora: true })}`], 'franja-caso'));
      const pares = APD.adscripcionPares(datos, s, 'Adscripción');
      for (const par of $$('.datos-par', ficha)) {
        const etq = $('.datos-etq', par).textContent;
        if (['Persona', 'CURP'].includes(etq)) par.setAttribute('data-en-franja', '');
        // La adscripción ya la dice la franja: en la columna de la persona no se repite (sí en «Datos de la persona»)
        if (pares.some(([r]) => r === etq)) par.setAttribute('data-adscripcion', '');
      }
      conFoto.firstElementChild.after(el('div', { class: 'franja-quien' }, [
        el('p', { class: 'franja-nombre', texto: nombre }),
        // CURP y adscripción, cada una en su renglón (en la franja angosta no caben en uno)
        el('p', { class: 'franja-dato mono', texto: p.curp }),
        pares.length ? el('p', { class: 'franja-dato', texto: pares[pares.length - 1][1] }) : null
      ].filter(Boolean)));
      const panel = el('div', { class: 'franja-datos-panel' });
      const datosPersona = el('details', { class: 'plegable franja-datos' }, [el('summary', { class: 'plegable-titulo', texto: 'Datos de la persona' }), panel]);
      $('[data-cabeza]').append(datosPersona);
      P.acomodaEscritorio('(min-width: 1024px)', [[$('[data-retoma]'), $('[data-avisos-escritorio]')], [$('[data-antecedente]'), $('[data-avisos-escritorio]')]]);
      P.acomodaEscritorio('(min-width: 1024px) and (max-width: 1279.98px)', [[ficha, panel]]);
      P.acomodaEscritorio('(min-width: 1280px)', [[$('[data-con-formulario]'), $('[data-franja]')]]);
      datosPersona.addEventListener('keydown', (e) => { if (e.key === 'Escape' && datosPersona.open) { datosPersona.open = false; $('summary', datosPersona).focus(); } });
      document.addEventListener('click', (e) => { if (datosPersona.open && !datosPersona.contains(e.target)) datosPersona.open = false; });
    }
    // Una pausa sólo dura el día de la cita: después la base la rechaza y la solicitud regresa con observaciones
    // (auditoría de tareas, M6; P80)
    const diaPausa = retoma ? P.diaDe(pausa.cita_en || s.cita_en) : null;
    const pausaVencida = retoma && diaPausa < APD.hoy(datos);
    if (pausaVencida) {
      FormKit.aviso($('[data-retoma]'), { tono: 'bloqueo', titulo: `La pausa venció el ${fechaLarga(diaPausa)}`,
        texto: `Una cita en pausa sólo se retoma el mismo día. La solicitud regresa con observaciones para que ${nombre} cargue el documento correcto; no se retoma aquí.` });
      $('[data-estado]').replaceChildren(APD.estado('Pausa vencida', 'cerrado'));
    } else if (retoma) {
      pintaRetoma();
      $('[data-retoma]').hidden = false;
    }
    function pintaRetoma() {
      const nombres = pausa.docs.map((k) => (req[k] ? req[k].nombre : k));
      const faltan = pausa.docs.filter((k) => !nuevos.has(k)).map((k) => (req[k] ? req[k].nombre : k));
      $('[data-retoma-texto]').replaceChildren(
        el('p', { class: 'aviso-titulo', texto: `Cotejo en pausa desde el ${fechaLarga(diaPausa, { hora: APD.hora(pausa.real) })}` }),
        el('p', { texto: `No coincidió: ${lista(nombres)}. La identidad y los demás documentos ya se cotejaron.` }),
        el('p', { texto: faltan.length
          ? `La persona todavía no carga: ${lista(faltan)}. Mientras no lo cargue, sólo puede marcar «No es igual»; si no lo carga hoy, marque «No: regresa con observaciones».`
          : 'La persona ya cargó el documento nuevo: compárelo con el que trae.' })
      );
    }
    if (inasistencias || s.cita_motivo === 'sin_pago') {
      $('[data-antecedente-texto]').replaceChildren(...(s.cita_motivo === 'sin_pago'
        ? [el('p', { class: 'aviso-titulo', texto: 'Cita nueva por falta de pago' }), el('p', { texto: `En su cita del ${fechaLarga(s.cita_anterior, { hora: true })} no presentó el comprobante de pago.` })]
        : [el('p', { class: 'aviso-titulo', texto: 'Es su segunda cita' }), el('p', { texto: `No se presentó a su cita del ${fechaLarga(s.cita_anterior, { hora: true })}. Si tampoco se presenta a ésta, la solicitud se cierra.` })]));
      $('[data-antecedente]').hidden = false;
    }
    $('[data-cabeza]').hidden = false;

    /* ----- Documentos: lo que cargó, para compararlo con lo que trae ----- */
    const archivos = {};
    function pintaDoc(art, d) {
      const k = art.dataset.doc;
      const nombreArchivo = d.nombre_archivo || APD.nombreDeArchivo((req[k] && req[k].nombre_archivo) || k.toUpperCase(), p, d.nombre_original);
      archivos[k] = d.blob
        ? { url: URL.createObjectURL(d.blob), tipo: d.blob.type, titulo: req[k].nombre, archivo: nombreArchivo, nota: 'Versión de prueba: es el archivo que se cargó en este navegador.' }
        : { url: `datos/documentos/${k}.pdf`, titulo: req[k].nombre, archivo: nombreArchivo, nota: 'Versión de prueba: documento ficticio, el mismo para todas las solicitudes con este requisito.' };
      // En la tabla de documentos de escritorio el nombre del archivo no se repite (lo dice el visor): va en su envoltorio
      const pie = [el('span', { class: 'doc-archivo-nombre' }, [el('span', { class: 'mono', texto: nombreArchivo }), document.createTextNode(' · ')]),
        document.createTextNode(`lo cargó el ${fechaCorta(d.cargado_en)}`)];
      if (retoma && nuevos.has(k)) pie.push(el('span', { class: 'doc-corregido' }, [APD.estado('Cargado de nuevo hoy', 'pend')]));
      // Pide atención (puede cargarlo todavía hoy), no es un cierre (auditoría 2026-10-18, D6)
      if (retoma && pausa.docs.includes(k) && !nuevos.has(k)) pie.push(el('span', { class: 'doc-corregido' }, [APD.estado('Todavía no carga el nuevo', 'pend')]));
      $('[data-doc-archivo]', art).replaceChildren(...pie);
    }
    for (const art of $$('[data-doc]', form)) {
      const d = docs.find((x) => x.requisito === art.dataset.doc);
      if (d) pintaDoc(art, d);
    }
    /* Al retomar, el documento que no coincidió sólo puede «coincidir» si la persona cargó otro (F2 A7): sin él, «Sí, es
       igual» no se muestra (decisión de Liber del 11/12/2026: se oculta en lugar de verse deshabilitado) y lo dicen el aviso
       de arriba, la etiqueta del documento y una nota en la pregunta. Aparece en cuanto la página lee el documento nuevo. */
    function bloqueaSinNuevo() {
      if (!retoma) return;
      for (const k of pausa.docs) {
        const si = $(`input[name="coincide_${k}"][value="si"]`, form);
        if (!si) continue;
        const bloquea = !nuevos.has(k);
        si.disabled = bloquea;
        si.closest('label').hidden = bloquea;
        const grupo = si.closest('fieldset');
        let nota = $('[data-sin-nuevo]', grupo);
        if (bloquea && !nota) {
          nota = el('p', { class: 'ayuda', 'data-sin-nuevo': '', texto: '«Sí, es igual» aparece cuando la persona cargue el documento nuevo; esta pantalla lo vuelve a leer al regresar a ella.' });
          $('.etiqueta', grupo).after(nota);
        }
        if (nota) nota.hidden = !bloquea;
        if (bloquea && si.checked) { si.checked = false; si.dispatchEvent(new Event('change', { bubbles: true })); }
      }
    }
    /* Lee otra vez lo de la pausa: si la persona ya cargó el documento, se ve aquí sin recargar */
    function releePausa() {
      if (!retoma) return Promise.resolve();
      return APD.cargar().then((d2) => {
        const s2 = d2.solicitud.find((x) => x.folio === folio);
        if (!s2 || !s2.cotejo_pausa) return;
        const antes = [...nuevos].sort().join();
        nuevos = new Set(P.cargadosEnPausa(d2, s2).map((d) => d.requisito));
        if ([...nuevos].sort().join() === antes) return;
        for (const k of pausa.docs) {
          const art = $(`[data-doc="${k}"]`, form);
          const d = d2.documento.find((x) => x.solicitud_id === s2.id && x.vigente && x.requisito === k);
          if (art && d) pintaDoc(art, d);
          if (art && art.hasAttribute('data-viendo') && hayVisor() && FormKit.visor.enComputadora()) ver(k, null);
        }
        pintaRetoma();
        bloqueaSinNuevo();
        FormKit.anuncia(nuevos.size ? 'La persona ya cargó el documento nuevo.' : 'Se actualizó lo que cargó la persona.');
      });
    }
    if (retoma && !pausaVencida) APD.alCambiar(() => { releePausa(); });
    if (retoma) {
      const ya = docs.map((d) => d.requisito).filter((k) => !pausa.docs.includes(k)).map((k) => req[k].nombre);
      if (ya.length) { $('[data-ya-coincidieron]').textContent = `Ya coincidieron en la cita: ${lista(ya)}.`; $('[data-ya-coincidieron]').hidden = false; }
      $('[data-docs-titulo]').textContent = '¿Los originales que no coincidieron ya son iguales?';
      // La persona ya está y su identidad ya se comprobó: no hay paso «¿Es la persona?»
      $('[data-paso-persona]').remove();
    }

    /* ----- Pago: lo que se le indicó al darle la cita ----- */
    const c = APD.curso(datos, s.tipo_acreditacion, s.modalidad);
    const importe = s.pago_monto != null ? s.pago_monto : c && c.pago_monto;
    const PAGO = [
      ['Concepto', c ? c.pago_concepto : '', 'texto oficial del concepto de pago.'],
      ['Monto que se le indicó', importe != null ? Number(importe).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' }) : 'Sin monto', 'lo fija la Gaceta Oficial.'],
      ['Referencia', s.pago_referencia || s.folio.replace(/-/g, ''), 'formato de la referencia de pago.']
    ].filter((x) => x[1]);
    $('[data-pago-datos]').replaceChildren(datosLista(PAGO));
    /* Escritorio (DIAGNOSTICO.md, 4.2): los mismos datos en una línea de datos y, debajo, lo que falta confirmar de cada
       uno; debajo de 1024 px se ve la ficha (app/apd.css) */
    $('[data-pago-linea]').replaceChildren(
      APD.lineaDatos(PAGO.map(([etq, valor]) => [document.createTextNode(`${etq}: `), el('strong', { texto: valor })])),
      el('p', { class: 'datos-nota' }, [`Por confirmar: ${PAGO.map(([etq, , nota]) => `${etq.toLowerCase()} (${nota.replace(/\.$/, '')})`).join('; ')}.`]));

    /* ----- Lo que calcula la página ----- */
    let calculando = false;
    function recalcula() {
      if (calculando) return; // los auxiliares que se ajustan aquí disparan «change»: no se recalcula dentro
      calculando = true;
      try { calcula(); } finally { calculando = false; }
    }
    function calcula() {
      ponValor('pedir_llegada', retoma ? 'no' : 'si');
      const presente = retoma ? 'si' : elegido('se_presento');
      const ident = retoma ? 'misma' : elegido('identidad');
      ponValor('pedir_identidad', presente === 'si' && !retoma ? 'si' : 'no');
      const conDocs = presente === 'si' && ident !== 'no_es';
      ponValor('pedir_documentos', conDocs ? 'si' : 'no');
      for (const k of $$('[data-doc]', form).map((a) => a.dataset.doc)) ponValor(`cotejar_${k}`, conDocs && aCotejar.includes(k) ? 'si' : 'no');
      const coinciden = aCotejar.map((k) => elegido(`coincide_${k}`));
      const noCoinciden = coinciden.filter((x) => x === 'no').length;
      ponValor('pedir_hoy', conDocs && noCoinciden ? 'si' : 'no');
      ponValor('pedir_pago', conDocs && !noCoinciden ? 'si' : 'no');
      ponValor('pedir_factura', conDocs && !noCoinciden && elegido('pago') === 'si' ? 'si' : 'no');

      let resultado = '';
      if (presente === 'no') resultado = inasistencias + 1 >= maxInasistencias ? 'cerrar' : 'no_se_presento';
      else if (presente === 'si' && ident === 'no_es') resultado = 'no_es_la_persona';
      else if (presente === 'si' && noCoinciden) resultado = { si: 'pausa', no: 'con_observaciones' }[elegido('hoy_documento')] || '';
      else if (presente === 'si') resultado = { si: 'terminado', no: 'otra_cita' }[elegido('pago')] || '';
      ponValor('resultado', resultado);

      // Estado de cada documento, a la vista
      for (const art of $$('[data-doc]', form)) {
        const v = elegido(`coincide_${art.dataset.doc}`);
        // Etiqueta con icono de su familia: coincide (logro); por cotejar y no coincide (le toca actuar, D7)
        $('[data-doc-estado]', art).replaceWith(APD.estado(v === 'si' ? 'Es igual' : v === 'no' ? 'No es igual' : 'Por cotejar', v === 'si' ? 'ok' : 'pend'));
        $('.doc-cabeza .estado', art).setAttribute('data-doc-estado', '');
      }

      // Lo que falta, y lo que pasará al registrar
      const faltan = [];
      // «Falta indicar si…» (auditoría 2026-10-18, D32: «Falta: si la persona se presentó» era forzado)
      if (!presente) faltan.push('si la persona se presentó');
      if (presente === 'si' && !ident) faltan.push('si es la misma persona de la fotografía');
      const sinCotejar = conDocs ? coinciden.filter((x) => !x).length : 0;
      if (sinCotejar) faltan.push(sinCotejar === 1 ? 'si coincide un documento' : `si coinciden ${sinCotejar} documentos`);
      if (conDocs && noCoinciden && !elegido('hoy_documento')) faltan.push('si puede traer hoy el documento correcto');
      if (conDocs && !noCoinciden && !elegido('pago')) faltan.push('si presentó el comprobante de pago');
      const nuevo = p.numero_expediente ? `esta solicitud se agrega a su expediente físico ${expediente}` : 'se abre su expediente físico (el sistema le da el número al terminar)';
      const TEXTOS = {
        terminado: `Todo coincide y el pago está verificado. Al terminar, ${nuevo} y el siguiente paso es asignarle un grupo del curso.`,
        pausa: `${noCoinciden === 1 ? 'Un documento no coincide' : `${noCoinciden} documentos no coinciden`}: la cita queda en pausa. La persona carga hoy en «Mis trámites» el documento correcto y usted retoma el cotejo cuando regrese.`,
        con_observaciones: `${noCoinciden === 1 ? 'Un documento no coincide' : `${noCoinciden} documentos no coinciden`}: la solicitud regresa con observaciones. La persona corrige en línea y, después de una nueva revisión, recibe otra cita. El pago y la factura se ven en esa cita.`,
        otra_cita: 'Sin el comprobante de pago no se termina el cotejo: se le da otra cita y conserva el monto que se le indicó.',
        no_se_presento: 'Es su primera inasistencia: se le da una cita nueva, una sola vez. Si tampoco se presenta, la solicitud se cierra.',
        cerrar: 'Es su segunda inasistencia: la solicitud se cierra y el trámite termina sin acreditación. La persona puede iniciar una solicitud nueva.',
        no_es_la_persona: 'No se atiende la cita. La cuenta queda bloqueada y se avisa a la Dirección para aclararlo.'
      };
      // Un anuncio por acción (auditoría 2026-10-20, B4-03): el resumen no es región viva; se lee al llegar a «Resultado»,
      // que el módulo de pasos anuncia
      const resumen = faltan.length && ['', 'terminado', 'otra_cita'].includes(resultado) ? `Falta indicar ${lista(faltan)}.` : TEXTOS[resultado] || '';
      if ($('[data-resumen]').textContent !== resumen) $('[data-resumen]').textContent = resumen;
      // Lo de cada paso, antes de registrar
      const iguales = coinciden.filter((x) => x === 'si').length;
      const filas = [
        retoma ? null : ['¿Es la persona?', presente === 'no' ? 'No se presentó' : ident === 'misma' ? 'Sí es la persona' : ident === 'no_es' ? 'No es la persona' : 'Por revisar', presente === 'no' || ident === 'no_es' ? 'cerrado' : ident === 'misma' ? 'ok' : 'pend'],
        conDocs ? ['Documentos originales', sinCotejar ? `${iguales + noCoinciden} de ${aCotejar.length} cotejados` : noCoinciden ? (noCoinciden === 1 ? '1 no es igual' : `${noCoinciden} no son iguales`) : 'Todos son iguales', !sinCotejar && !noCoinciden ? 'ok' : 'pend'] : null,
        conDocs && !noCoinciden ? ['Pago', elegido('pago') === 'si' ? 'El pago está bien' : elegido('pago') === 'no' ? 'No trae el pago o no coincide' : 'Por revisar', elegido('pago') === 'si' ? 'ok' : 'pend'] : null
      ].filter(Boolean);
      const firma = JSON.stringify(filas);
      const ul = $('[data-resumen-lista]');
      if (ul.dataset.firma !== firma) { // sin cambios no se vuelve a escribir
        ul.dataset.firma = firma;
        ul.replaceChildren(...filas.map(([que, como, tono]) => el('li', { class: 'resumen-pasos-fila' }, [el('span', { class: 'resumen-pasos-nombre', texto: que }), APD.estado(como, tono)])));
      }
      // Los pasos que no hacen falta lo dicen (si se abren desde la barra)
      const sinAtender = presente === 'no' || ident === 'no_es';
      $('[data-docs-no-hace-falta]').hidden = !sinAtender;
      $('[data-pago-no-hace-falta]').hidden = !(sinAtender || noCoinciden);
      $('[data-pago-no-hace-falta-texto]').textContent = sinAtender ? 'No hace falta ver el pago: la cita no se atiende.'
        : 'No hace falta ver el pago todavía: un documento no es igual. El pago y la factura se ven cuando todos lo sean.';
      // El botón de cada paso dice a dónde lleva
      const sigPersona = $('[data-paso-persona] [data-accion="siguiente"]', form);
      if (sigPersona) sigPersona.textContent = sinAtender ? 'Ver el resultado' : 'Cotejar los documentos';
      const sigDocs = $('[data-paso][data-titulo="Documentos originales"] [data-accion="siguiente"]', form);
      if (sigDocs) sigDocs.textContent = noCoinciden ? 'Ver el resultado' : 'Ver el pago';
      // Sin nada que cotejar (no se presentó o no es la persona), el visor no sigue mostrando un documento (D32)
      if ((presente === 'no' || ident === 'no_es') && hayVisor()) {
        const visor = $('[data-visor]');
        if (visor && visor.open) visor.close();
        for (const a of $$('[data-doc]', form)) a.removeAttribute('data-viendo');
      }
      $('[data-cita-ayuda]').textContent = resultado === 'otra_cita'
        ? 'Asígnele una cita nueva para que presente su comprobante. Conserva el monto que se le indicó.'
        : 'Asígnele una cita nueva, una sola vez. Conserva el monto que se le indicó.';
      const r = RESULTADOS[resultado];
      const boton = $('[data-accion="enviar"]', form);
      if (boton.getAttribute('aria-busy') !== 'true') boton.textContent = r.boton;
      boton.classList.toggle('btn-primario', r.clase === 'btn-primario');
      boton.classList.toggle('btn-peligro-contorno', r.clase === 'btn-peligro-contorno');
    }

    /* Ver documento: en el visor, con todas sus hojas; el que se ve queda señalado en la lista y su botón dice «En el
       visor». En computadora, pedir otra vez el que ya está abierto lleva el foco a sus hojas (auditoría 2026-10-18, B16). */
    /* Falla del estándar, registrada como P181 (RS-03): el visor anuncia su acercamiento y «Hoja 1 de N» cada vez que
       carga un documento. Cuando lo abre la página sola, se callan; vuelven en cuanto quien atiende usa el visor o pide un
       documento con su botón (como en revisar.js). */
    function callaVisor(si) { for (const n of document.querySelectorAll('[data-visor-pagina], [data-visor-zoom]')) n.setAttribute('aria-live', si ? 'off' : 'polite'); }
    const visorNodo = $('[data-visor]');
    if (visorNodo) for (const ev of ['pointerdown', 'keydown', 'wheel', 'focusin']) visorNodo.addEventListener(ev, () => callaVisor(false));
    function ver(k, boton) {
      if (!archivos[k] || !hayVisor()) return;
      callaVisor(!boton);
      const yaAbierto = boton && $(`[data-doc="${k}"]`, form).hasAttribute('data-viendo') && FormKit.visor.enComputadora() && $('[data-visor]').open;
      for (const a of $$('[data-doc]', form)) {
        const viendo = a.dataset.doc === k;
        a.toggleAttribute('data-viendo', viendo);
        const b = $('[data-ver]', a);
        if (b) { b.toggleAttribute('aria-current', viendo); b.firstChild.textContent = viendo ? 'En el visor' : 'Ver lo que cargó'; }
      }
      FormKit.visor.abre(archivos[k], boton);
      if (yaAbierto) {
        const hojas = $('[data-visor-hojas]');
        hojas.scrollIntoView({ block: 'nearest' });
        hojas.focus();
      }
    }
    form.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ver]');
      if (b) ver(b.dataset.ver, b);
    });
    /* Al cerrar el visor (en teléfono es un diálogo; en computadora, con «Cerrar»), ningún botón sigue diciendo «En el
       visor» (auditoría 2026-10-20, RI-08). Si se cerró para volver a abrirse (cambio de tamaño), no se toca. */
    const visorDialogo = $('[data-visor]');
    if (visorDialogo) visorDialogo.addEventListener('close', () => {
      if (visorDialogo.open) return;
      for (const a of $$('[data-doc]', form)) {
        a.removeAttribute('data-viendo');
        const b = $('[data-ver]', a);
        if (b) { b.removeAttribute('aria-current'); b.firstChild.textContent = 'Ver lo que cargó'; }
      }
    });

    /* Los documentos van juntos en su paso «Documentos originales» (decisión de Liber del 24/10/2026): al marcar uno ya no
       se mueve el foco ni el visor (cada uno tiene su «Ver lo que cargó»); el visor anunciaba «Cargando el documento…»
       con cada respuesta (un anuncio por acción, B4-03; P181). */

    /* Una cita de un día que todavía no llega se atiende ese día (auditoría «intentar romperlo», F2 A6; la base:
       cita_futura): sin formulario, con su fecha. En la versión de prueba la fecha simulada no avanza: se puede atender
       «como si fuera su día», y queda marcada así (simulada); la prueba la fecha ese día. */
    const hoy = APD.hoy(datos);
    const diaCita = P.diaDe(s.cita_en);
    const futura = diaCita > hoy;
    let simulada = false;
    const prueba = Boolean(datos.fecha_corte) && typeof APD_ARCHIVOS_PRUEBA !== 'undefined';
    if (futura && !pausaVencida) {
      $('[data-futura-titulo]').textContent = `La cita es el ${fechaLarga(s.cita_en, { hora: true })}`;
      $('[data-futura-texto]').textContent = `Se atiende ese día: hasta entonces no se registra si ${nombre} se presentó, el cotejo ni una inasistencia. Hoy es ${fechaLarga(hoy)}.`;
      const b = $('[data-atender-simulada]');
      b.textContent = `Atenderla como si fuera el ${fechaCorta(diaCita)}`;
      $('[data-futura-prueba]').hidden = !prueba;
      b.addEventListener('click', () => {
        simulada = true;
        $('[data-futura]').hidden = true;
        form.hidden = false;
        $('[data-estado]').replaceChildren(APD.estado('Cita simulada', 'pend'));
        $('[data-con-formulario]').hidden = false;
        // El foco va al título del primer paso, como al cambiar de paso
        const h = $('[data-paso]:not([hidden]) .titulo-paso', form);
        if (h) { h.tabIndex = -1; h.focus(); }
      });
      $('[data-futura]').hidden = false;
    }
    /* La cita nueva: dentro de los 20 días hábiles siguientes al día en que se da (P205, decisión de Liber del 26/10/2026;
       parámetro dias_habiles_cita): desde el siguiente día hábil, nunca antes de la que se perdió (F2 A6), y ya no hasta
       meses_adelanto_cita meses (F2 M4). El formato «fecha-dma» del estándar lee data-min y data-max (AAAA-MM-DD) y los dice
       en día/mes/año. Sábados y domingos no hay citas (sesión de trabajo del 23/10/2026): P.vigilaDiaCita. */
    const plazo = APD.plazoCita(datos, diaCita);
    $('[data-campo="cita_fecha"]').dataset.min = plazo.desde;
    $('[data-campo="cita_fecha"]').dataset.max = plazo.hasta;
    $('[data-cita-dias]').textContent = String(plazo.dias);
    $('[data-cita-desde]').textContent = fechaCorta(plazo.desde);
    $('[data-cita-hasta]').textContent = fechaCorta(plazo.hasta);
    // Retomar una pausa empieza en los documentos: la nota de obligatorias va en esa tarjeta (D33)
    $('[data-leyenda-docs]').hidden = !retoma;
    P.pintaCargaCitas(datos, $('[data-carga-cita]'));

    form.hidden = pausaVencida || futura;
    $('[data-con-formulario]').hidden = form.hidden;
    /* ----- Los pasos (decisión de Liber del 24/10/2026) ----- */
    const pasosDom = () => $$('[data-paso]', form);
    const atrasPrimero = $('[data-accion="atras"]', pasosDom()[0]);
    if (atrasPrimero) atrasPrimero.remove();
    const indice = (titulo) => pasosDom().findIndex((x) => x.dataset.titulo === titulo);
    /* En computadora, al llegar a «Documentos originales» el visor muestra el primero por cotejar; en los demás pasos se
       cierra. La página lo abre sola: no se anuncia (P181). */
    form.addEventListener('formkit:paso', (e) => {
      if (!hayVisor() || !FormKit.visor.enComputadora()) return;
      if (e.detail.paso.dataset.titulo === 'Documentos originales' && document.getElementById('pedir_documentos').value === 'si') {
        const k = aCotejar.find((x) => archivos[x] && !elegido(`coincide_${x}`)) || aCotejar.find((x) => archivos[x]);
        if (k) ver(k, null);
        return;
      }
      const visor = $('[data-visor]');
      if (visor && visor.open) visor.close();
    });
    $('[data-cargando]').hidden = true;
    bloqueaSinNuevo();
    /* La factura (bloque 2 de facturación, decisiones de Liber del 11/12/2026): se cargan su PDF y su XML, y del XML se
       leen el folio fiscal, el receptor, el total, la fecha y el método de pago (APD_CFDI). Lo leído se muestra con lo que
       no cuadre con la persona, con las mismas reglas que la base (APD.reglaFactura). La constancia de situación fiscal que
       cargó la persona (P217) ya no prellena nada: su RFC se compara con el de la factura. En la prueba, sólo con la
       constancia cargada en este navegador (la ficticia común no es de nadie). */
    let rfcConstancia = '';
    const csf = docs.find((x) => x.requisito === 'constancia_situacion_fiscal' && x.blob);
    if (csf && window.APD_LECTOR) {
      APD_LECTOR.analiza('constancia_situacion_fiscal', csf.blob, p, APD.hoy(datos)).then((r) => {
        const c = r.datos || {};
        if (r.leido && c.es && c.rfc) { rfcConstancia = String(c.rfc).toUpperCase(); if (ultimaLectura) pintaFactura(ultimaLectura); }
      });
    }
    let ultimaLectura = null;
    const cajaFactura = $('[data-factura-leida]');
    const METODO = { PUE: 'en una sola exhibición', PPD: 'en parcialidades' };
    function pintaFactura(r) {
      ultimaLectura = r;
      if (!cajaFactura) return;
      cajaFactura.replaceChildren();
      if (!r) { cajaFactura.hidden = true; return; }
      cajaFactura.hidden = false;
      const aviso = (tono, titulo, texto) => {
        const lugar = el('div', { 'data-factura-aviso': tono });
        cajaFactura.append(lugar);
        FormKit.aviso(lugar, { tono, titulo, texto });
      };
      if (!r.ok) { aviso('bloqueo', 'No se pudo leer el XML', r.motivo); return; }
      const x = r.datos;
      const [fe, ho] = x.fecha.split('T');
      cajaFactura.append(el('p', { class: 'etiqueta' }, [document.createTextNode('Leído del XML')]),
        APD.lineaDatos([x.rfc_receptor, x.nombre_receptor, `folio fiscal ${x.folio_fiscal}`, `total ${APD.moneda(x.total)}`, METODO[x.metodo_pago] || x.metodo_pago,
          `emitida el ${fechaCorta(`${fe}T${ho}-06:00`)}`]));
      const s2 = Object.assign({}, s);
      const regla = APD.reglaFactura(datosVivos || datos, s2, x);
      const avisos = [];
      if (regla.error) avisos.push(regla.error);
      else if (regla.factura) avisos.push(`Es la factura de gobierno que ya ampara a ${APD.plural(regla.otras, 'persona', 'personas')} de la misma institución: se agrega esta persona.`);
      if (!regla.error && s.factura_con_datos !== false && !APD.esGobierno(s) && rfcConstancia && x.rfc_receptor !== rfcConstancia) {
        avisos.push(`El RFC de la factura (${x.rfc_receptor}) no es el de la constancia de situación fiscal que cargó la persona (${rfcConstancia}): revíselo con ella.`);
      }
      if (avisos.length) aviso(regla.error ? 'bloqueo' : 'neutro', regla.error ? 'La factura no se puede registrar' : '', avisos.join(' '));
    }
    let datosVivos = null;
    const xmlCampo = $('[data-campo="factura_xml"]');
    /* Como el lector de documentos: se vigila la lista de archivos del campo (FormKit.archivos.de), no el evento del
       control, que FormKit vacía al tomar el archivo */
    let xmlVisto = null;
    const revisaXml = () => {
      const lista = FormKit.archivos ? FormKit.archivos.de(xmlCampo).filter((a) => a.estado !== 'error') : [];
      const a = lista[lista.length - 1];
      if (!a || !a.blob) { xmlVisto = null; pintaFactura(null); return; }
      if (xmlVisto === a.blob || a.estado !== 'listo' || !window.APD_CFDI) return;
      xmlVisto = a.blob;
      APD.cargar().then((d) => { datosVivos = d; return APD_CFDI.leeArchivo(a.blob); }).then((r) => { if (xmlVisto === a.blob) pintaFactura(r); });
    };
    if (xmlCampo) {
      const zona = xmlCampo.querySelector('[data-archivos]');
      new MutationObserver(revisaXml).observe(zona.querySelector('.lista-arch') || zona, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-estado'] });
    }
    const instancia = FormKit.iniciar(form, {
      enviar(payload, { signal }) {
        return new Promise((ok, mal) => {
          const xmlFactura = (payload.archivos || []).find((a) => a.campo === 'factura_xml' && a.blob);
          const t = setTimeout(() => Promise.all([APD.cargar(), xmlFactura && window.APD_CFDI ? APD_CFDI.leeArchivo(xmlFactura.blob) : null]).then(([ahora, lectura]) => {
            const d = Object.assign({}, payload.datos, payload.datos.cita_fecha ? { cita_fecha: isoDe(payload.datos.cita_fecha) } : {});
            // Las citas de cotejo son de lunes a viernes (sesión de trabajo del 23/10/2026; la base: cita_en_fin_de_semana)
            const finDeSemana = d.cita_fecha ? P.motivoDiaCita(d.cita_fecha) : null;
            if (finDeSemana) return mal({ mensaje: finDeSemana, errores: [{ campo: 'cita_fecha', mensaje: finDeSemana }] });
            const resultado = document.getElementById('resultado').value;
            // Como lo hará la API: una cita que todavía no llega no se registra (F2 A6), y al retomar una pausa sólo
            // «coincide» el documento que la persona volvió a cargar, leído ahora, no al abrir la página (F2 A7)
            if (futura && !simulada) return mal({ mensaje: `La cita es el ${fechaCorta(diaCita)}: se registra ese día.` });
            const s2 = ahora.solicitud.find((x) => x.folio === folio);
            // ¿Sigue siendo la cita que se abrió, en la misma situación? (F2 A3)
            const abiertaAhora = s2 && (ahora.cita || []).find((c) => c.solicitud_id === s2.id && ['pendiente', 'en_pausa'].includes(c.resultado));
            const misma = s2 && s2.estado === 'validada_en_linea' && abiertaAhora && ms(abiertaAhora.programada_en) === ms(s.cita_en)
              && abiertaAhora.resultado === desde && (!retoma || (s2.cotejo_pausa && s2.cotejo_pausa.real === pausa.real));
            if (!misma) {
              const ahoraEs = !s2 ? 'sin datos' : s2.estado !== 'validada_en_linea' ? `la solicitud está «${APD.nombrePersonal(s2.estado)}»`
                : abiertaAhora && ms(abiertaAhora.programada_en) !== ms(s.cita_en) ? `tiene otra cita, el ${fechaCorta(abiertaAhora.programada_en, { hora: true })}`
                  : abiertaAhora && abiertaAhora.resultado === 'en_pausa' ? 'la cita está en pausa' : 'la cita ya se cerró';
              return mal(APD.rechazo('Esta cita ya se registró', `Mientras tenía abierta esta página se registró lo que pasó en ella (en otra pestaña o por otra persona): ${ahoraEs}. No se guardó lo suyo.`,
                { href: `cotejo.html?folio=${encodeURIComponent(folio)}`, texto: 'Abrir la cita otra vez' }, 'cita_cerrada'));
            }
            // La factura (bloque 2 de facturación): sus datos salen del XML, con las reglas de la base (apd.factura_alta y
            // apd.comprobar_factura); el error va junto al XML, como lo dirá la API
            if (resultado === 'terminado') {
              const malXml = (mensaje) => mal({ mensaje, errores: [{ campo: 'factura_xml', mensaje }] });
              if (!lectura) return malXml('Cargue el XML de la factura.');
              if (!lectura.ok) return malXml(lectura.motivo);
              const regla = APD.reglaFactura(ahora, s2, lectura.datos);
              if (regla.error) return malXml(regla.error);
              const x = lectura.datos;
              Object.assign(d, { factura_folio_fiscal: x.folio_fiscal, factura_rfc: x.rfc_receptor, factura_razon_social: x.nombre_receptor, factura_total: x.total,
                factura_metodo_pago: x.metodo_pago, factura_forma_pago: x.forma_pago || null, factura_fecha: x.fecha, factura_rfc_emisor: x.rfc_emisor,
                factura_xml_nombre: xmlFactura.nombre });
            }
            if (retoma && s2 && s2.cotejo_pausa) {
              nuevos = new Set(P.cargadosEnPausa(ahora, s2).map((x) => x.requisito));
              const sinNuevo = pausa.docs.filter((k) => d[`coincide_${k}`] === 'si' && !nuevos.has(k));
              if (sinNuevo.length) {
                pintaRetoma();
                bloqueaSinNuevo();
                const mensaje = 'La persona todavía no carga el documento nuevo: sólo puede marcar «No es igual».';
                return mal({ mensaje, errores: sinNuevo.map((k) => ({ campo: `coincide_${k}`, mensaje })) });
              }
            }
            const en = new Date().toISOString();
            const archivo = (campo) => (payload.archivos || []).find((a) => a.campo === campo && a.blob);
            const guardados = [];
            const A = typeof APD_ARCHIVOS_PRUEBA !== 'undefined' ? APD_ARCHIVOS_PRUEBA : null;
            // La factura queda en el expediente. En la cita no se toma otra fotografía (decisión 2026-10-17, Liber)
            // Si el navegador no guarda la factura o lo que pasó en la cita (almacenamiento bloqueado o lleno), no se registra
            // nada y se dice (auditoría «intentar romperlo», F4 A3: decía «Quedó guardado» y la cita seguía por atender)
            const conFactura = Boolean(A && resultado === 'terminado' && archivo('factura_pago'));
            const noGuardo = () => APD.noGuardo('No se guardó lo que pasó en la cita', 'el registro de la cita', 'usted');
            if (conFactura) {
              guardados.push(A.guardaDocumento(s.folio, 'factura_pago', archivo('factura_pago'), { en, estado: 'aceptado', cargado_por: P.REVISORA.usuario }));
            }
            return Promise.all(guardados).catch(() => Promise.reject(noGuardo())).then(() => {
              const registrado = P.guardaCotejo(s.folio, Object.assign({ resultado, datos: d, en, cita_en: s.cita_en, desde, atendio: P.REVISORA.usuario },
                retoma ? { pausa_real: pausa.real } : {}, simulada ? { simulada: true } : {}));
              if (!registrado) {
                const quita = conFactura ? A.quitaDocumento(s.folio, 'factura_pago', en).catch(() => {}) : null;
                return Promise.resolve(quita).then(() => mal(noGuardo()));
              }
              // Después: lo que quedó, como la respuesta de la API (el expediente que asignó, por ejemplo). Si la base no lo
              // habría aplicado (otra pestaña registró la cita al mismo tiempo), se retira y se dice: nunca un éxito falso
              return APD.cargar().then((despues) => {
                const s3 = despues.solicitud.find((x) => x.folio === folio);
                const cita = s3 && (despues.cita || []).find((c) => c.solicitud_id === s3.id && ms(c.programada_en) === ms(s.cita_en));
                const ESPERA = { terminado: 'atendida', pausa: 'en_pausa', con_observaciones: 'con_observaciones', otra_cita: 'sin_pago', no_se_presento: 'no_se_presento', cerrar: 'no_se_presento', no_es_la_persona: 'no_es_la_persona' };
                const aplicado = cita && cita.resultado === ESPERA[resultado] && (resultado !== 'pausa' || (s3.cotejo_pausa && s3.cotejo_pausa.real === en))
                  && (resultado !== 'terminado' || s3.estado === 'lista_para_curso');
                if (aplicado) {
                  const p3 = despues.solicitante.find((x) => x.id === s3.solicitante_id) || {};
                  return ok({ resultado, d, expediente: p3.numero_expediente || expediente });
                }
                P.retiraCotejo(s.folio, en);
                const quita = A && resultado === 'terminado' && archivo('factura_pago') ? A.quitaDocumento(s.folio, 'factura_pago', en).catch(() => {}) : null;
                return Promise.resolve(quita).then(() => mal(APD.rechazo('Esta cita ya se registró', 'Otra pestaña registró lo que pasó en ella al mismo tiempo. No se guardó lo suyo.',
                  { href: `cotejo.html?folio=${encodeURIComponent(folio)}`, texto: 'Abrir la cita otra vez' }, 'cita_cerrada')));
              });
            });
          }).catch(mal), 400);
          signal.addEventListener('abort', () => { clearTimeout(t); mal(new Error('plazo')); });
        });
      },
      // La cita ya se registró en otra pestaña: su mensaje y su enlace, en lugar del «No se pudo enviar» general
      // Lo capturado ya no se puede guardar (otra pestaña registró primero): salir o «Abrir … otra vez» no lo advierte
      alFallar(e) { if (APD.muestraRechazo(e, form) && !e.errores) sinGuardar = false; },
      alEnviar({ resultado, d, expediente }) {
        const cita = d.cita_fecha ? fechaLarga(d.cita_fecha, { hora: d.cita_hora }) : '';
        // Resultado de la cita con el módulo «resultado» del estándar (1.4.0, P113): [familia, título, texto, pasos]; lo
        // que sigue en varias acciones va en la secuencia «Qué sigue» (P119)
        const curso = `${APD.TIPOS[s.tipo_acreditacion].toLowerCase()} · ${APD.MODALIDADES[s.modalidad].toLowerCase()}`;
        const HECHO = {
          terminado: ['ok', `Cotejo terminado: expediente físico ${expediente}`, `Número de expediente: ${expediente}. ${nombre} ya lo ve en «Mis trámites».`, [
            `${p.numero_expediente ? 'Agregue esta solicitud al expediente físico' : 'Abra el expediente físico'} de ${nombre} con el número ${expediente}.`,
            `Asígnele un grupo del curso de ${curso}: ya aparece en «Grupos», entre las personas en espera.`,
            'Al confirmar el grupo, la persona ve en «Mis trámites» las fechas, la hora de entrada y dónde presentarse.']],
          pausa: ['proceso', 'En pausa: espera el documento correcto', `${nombre} ya ve en «Mis trámites» qué no coincidió.`, [
            `${nombre} carga el documento correcto desde «Mis trámites».`,
            'Cuando regrese, búsquela en las citas del día.',
            'Retome el cotejo: sólo se coteja el documento que no coincidió.']],
          con_observaciones: ['atencion', 'Regresa con observaciones', `${nombre} ya ve en «Mis trámites» qué no coincidió.`, [
            `${nombre} corrige y reenvía su solicitud.`,
            'La solicitud aparece de nuevo en «Revisión documental», marcada como reenviada.']],
          otra_cita: ['atencion', `Sin pago: cita nueva el ${cita}`, `${nombre} la ve en «Mis trámites», con los mismos datos para pagar.`],
          no_se_presento: ['atencion', `No se presentó: cita nueva el ${cita}`, `${nombre} la ve en «Mis trámites». Si tampoco se presenta, la solicitud se cierra.`],
          cerrar: ['rechazo', 'Solicitud cerrada: no se presentó por segunda vez', `${nombre} ve en «Mis trámites» que su solicitud se cerró. Puede iniciar una solicitud nueva.`],
          no_es_la_persona: ['rechazo', 'No se atendió: la cuenta quedó bloqueada', `${nombre} no puede entrar a su cuenta hasta que se aclare su identidad. Se avisa a la Dirección.`]
        };
        const [tono, titulo, texto, pasos] = HECHO[resultado];
        form.hidden = true;
        $('[data-con-formulario]').hidden = true;
        sinGuardar = false;
        // Lo de la cita que ya no es cierto se quita (el aviso de pausa no queda encima del resultado)
        $('[data-retoma]').hidden = true;
        $('[data-antecedente]').hidden = true;
        // La siguiente cita del mismo día que falta atender
        APD.cargar().then((nuevos) => {
          const dia = P.diaDe(s.cita_en);
          const sig = P.citas(nuevos).find((x) => x.pendiente && x.s.folio !== s.folio && P.diaDe(x.en) === dia && x.situacion !== 'en_pausa');
          if (sig) $('[data-hecho-acciones]').append(el('a', { class: 'btn btn-primario', href: `cotejo.html?folio=${encodeURIComponent(sig.s.folio)}`,
            texto: `Atender la siguiente: ${P.horaDe(sig.en)} · ${APD.nombreCompleto(sig.p)}` }));
        });
        const visor = $('[data-visor]');
        if (visor && visor.open) visor.close();
        $('[data-estado]').replaceChildren(APD.estado({ ok: 'Atendida', proceso: 'En pausa', atencion: 'Cita nueva', rechazo: 'Cerrada' }[tono], tono));
        FormKit.resultado($('section[data-resultado]'), { tono, titulo, texto, pasos, quien: P.REVISORA.nombre });
        if (resultado === 'no_es_la_persona') $('section[data-resultado] [data-resultado-acciones]').before(el('p', { class: 'pendiente', texto: 'Pendiente (P79): a quién de la Dirección se avisa y por qué medio.' }));
      }
    });
    // Un sábado o un domingo se dice junto a la fecha de la cita nueva (sesión de trabajo del 23/10/2026)
    P.vigilaDiaCita(form);

    /* Registrar es el último paso («Resultado»); Enter en un paso intermedio avanza (módulo «pasos»). Cerrar la solicitud o
       no atender a la persona no tiene vuelta atrás: se confirma (módulo modal del estándar) */
    const submitPasos = FormKit.ganchos.submit;
    FormKit.ganchos.submit = (f, enviar) => {
      if (f !== form) return submitPasos ? submitPasos(f, enviar) : false;
      const resultado = document.getElementById('resultado').value;
      const ultimo = FormKit.pasos.actual() === FormKit.pasos.total - 1;
      if (!ultimo || !['cerrar', 'no_es_la_persona'].includes(resultado)) return submitPasos(f, enviar);
      if (instancia.valida().length) { enviar(); return true; } // con errores, el módulo abre el paso y muestra el resumen
      const boton = $('[data-accion="enviar"]', form);
      const CONFIRMA = {
        cerrar: { titulo: `¿Cerrar la solicitud ${s.folio}?`, si: 'Sí, cerrar la solicitud',
          consecuencias: [`${nombre} no se presentó por segunda vez.`, 'La solicitud se cierra sin acreditación; la persona podrá iniciar una solicitud nueva.'] },
        no_es_la_persona: { titulo: `¿No atender a ${nombre}?`, si: 'Sí, no atender y bloquear la cuenta',
          consecuencias: ['La cuenta queda bloqueada: la persona no podrá entrar hasta que se aclare su identidad.', 'Se avisa a la Dirección con su nota.'] }
      }[resultado];
      FormKit.confirma(boton, Object.assign({ peligro: true, irreversible: resultado === 'cerrar' }, CONFIRMA)).then((si) => { if (si) enviar(); });
      return true;
    };
    /* Lo que no hace falta se salta: si no se presentó o no es la persona, de «¿Es la persona?» a «Resultado»; si un
       documento no es igual, de «Documentos originales» a «Resultado» (sin pago). «Atrás» regresa por el mismo camino. */
    form.addEventListener('click', (e) => {
      const b = e.target.closest('[data-accion="siguiente"],[data-accion="atras"]');
      if (!b) return;
      const paso = b.closest('[data-paso]');
      const resultado = document.getElementById('resultado').value;
      const sinAtender = ['no_se_presento', 'cerrar', 'no_es_la_persona'].includes(resultado);
      const sinPago = document.getElementById('pedir_pago').value !== 'si' && document.getElementById('pedir_documentos').value === 'si';
      const iRes = indice('Resultado');
      let destino = -1;
      if (b.dataset.accion === 'siguiente' && paso.hasAttribute('data-paso-persona') && sinAtender) destino = iRes;
      else if (b.dataset.accion === 'siguiente' && paso.dataset.titulo === 'Documentos originales' && sinPago) destino = iRes;
      else if (b.dataset.accion === 'atras' && paso.dataset.titulo === 'Resultado' && sinAtender) destino = 0;
      else if (b.dataset.accion === 'atras' && paso.dataset.titulo === 'Resultado' && sinPago) destino = indice('Documentos originales');
      if (destino < 0) return;
      e.stopPropagation();
      FormKit.pasos.ir(destino);
    }, true);

    form.addEventListener('change', recalcula);
    form.addEventListener('input', (e) => { if (e.target.type === 'radio') recalcula(); });
    /* Recargar o salir a mitad del cotejo pierde lo capturado: el navegador lo advierte mientras haya algo sin registrar
       (auditoría 2026-10-18, B9). Sólo cuenta lo que hace quien atiende, no lo que llena la página. */
    let sinGuardar = false;
    const marcaCambio = (e) => { if (e.isTrusted && !form.hidden) sinGuardar = true; };
    form.addEventListener('input', marcaCambio);
    form.addEventListener('change', marcaCambio);
    window.addEventListener('beforeunload', (e) => { if (sinGuardar) { e.preventDefault(); e.returnValue = ''; } });
    recalcula();
  }).catch(() => falla('No se pudo cargar la cita. Intente de nuevo más tarde.'));
}());
