/* =========================================================
   recorrido.js · Recorrido del trámite (sólo en la versión de prueba)

   Pedido de Liber (12/12/2026, maqueta aprobada en maquetas/recorrido/): recorrer la plataforma con UNA persona ficticia,
   la que crea su cuenta en el paso 1, y hacer cada paso con el papel que le toca (la persona, la revisión documental, el
   cotejo…). Se empieza desde el menú de pruebas («Recorrer el trámite completo»). Mientras dura:
     · una barra bajo la franja de la versión de prueba (en lugar de la línea «Pantalla · Fase») dice el paso, el papel
       («Eres: …»), qué hacer y, sólo cuando el paso se cumplió, «Siguiente paso» (revelado progresivo);
     · «Siguiente paso» cambia la sesión al papel que sigue y abre su pantalla, ya en el folio de la persona; si cambia el
       papel, al llegar sale el aviso «Ahora eres: …»;
     · «Hacerlo por mí» hace el paso con las pantallas reales (llena y envía como lo haría una persona), para saltar lo que
       no se quiere probar;
     · «Ver los pasos» despliega la lista (15 desde el bloque 3 de facturación, 13/12/2026: Facturación carga la factura).
   Un paso se da por cumplido leyendo los datos (APD.cargar), no por haber pulsado algo: la regla vive en los datos.

   Bloque 1: pasos 1 a 6 (cuenta, solicitud, revisión, cita, cotejo, espera de curso). Bloque 2: pasos 7 a 14 (grupo,
   confirmación, asistencia, pase de lista, examen, credencial y verificación). Lo que la fecha simulada no deja (empezar
   el curso, la cita otro día) se simula con un botón que lo dice. La credencial se emite y entrega en «Entregar la
   credencial» (entregar.html, P203); el paso 14 también ofrece el atajo simulado.
   El estado vive en localStorage «apd.recorrido» («Empezar de cero» y «Borrar lo guardado» lo quitan).
   Se quita al pasar al SIA, junto con el menú de pruebas.

   Los cuatro cursos (decisión de Liber del 13/12/2026, tras la revisión de coherencia de contexto): al empezar se elige el
   curso. Poda y derribo nueva empieza creando una cuenta. Los otros tres no pueden empezar con una persona recién creada
   (dictaminador pide dos años de poda; renovar pide una acreditación), así que el recorrido toma a una persona ficticia que
   ya cumple: si alguna puede iniciar la solicitud, desde «Entra a tu cuenta»; si no, la que va más atrás en el trámite de
   ese curso (en revisión, con cita o en espera de curso), desde ese paso. Si el curso no junta el mínimo para confirmar el
   grupo, el paso 8 lo baja sólo para ese grupo y lo dice (como «Empezar el curso como si fuera ese día»).
   ========================================================= */
(function (global) {
  'use strict';
  if (!document.querySelector('.entorno-pruebas')) return;
  const CLAVE = 'apd.recorrido';
  const SEGUIR = 'apd.recorrido.seguir'; // «Hacerlo por mí» que sigue después de recargar la pantalla
  const pagina = (location.pathname.split('/').pop() || 'index.html');
  /* Lo guardado sólo vale si tiene forma (auditoría 2026-12-12, B5-02 y B5-03): un objeto con un paso entero de 1 al último
     (un «4» de texto se vuelve 4). Lo de otra versión o dañado se ignora, como la mezcla ignora un registro dañado: el
     menú vuelve a ofrecer «Recorrer el trámite completo». */
  const lee = () => {
    try {
      const st = JSON.parse(global.localStorage.getItem(CLAVE) || 'null');
      if (!st || typeof st !== 'object' || Array.isArray(st)) return null;
      const paso = typeof st.paso === 'string' && st.paso.trim() !== '' ? Number(st.paso) : st.paso;
      if (!Number.isInteger(paso) || paso < 1 || paso > PASOS.length) return null;
      return Object.assign({}, st, { paso, cambio: st.cambio == null ? null : Number(st.cambio) });
    } catch (e) { return null; }
  };
  const escribe = (st) => { try { global.localStorage.setItem(CLAVE, JSON.stringify(st)); return true; } catch (e) { return false; } };
  const borra = () => { try { global.localStorage.removeItem(CLAVE); } catch (e) { /* sin almacenamiento */ } };
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const hasta = async (fn, ms = 8000) => { const fin = Date.now() + ms; for (;;) { const v = fn(); if (v) return v; if (Date.now() > fin) return null; await espera(120); } };

  /* ── Ayudas para hacer un paso con la pantalla real («Hacerlo por mí») ── */
  const $ = (s, r) => (r || document).querySelector(s);
  const avisa = (c) => APD.avisa(c);
  function marca(sel) { const r = $(sel); if (r && !r.checked) { r.checked = true; avisa(r); } return Boolean(r); }
  function pon(sel, v) { const c = $(sel); if (c) { c.value = v; avisa(c); } return Boolean(c); }
  function adjuntaPdf(campo) {
    const input = campo && campo.querySelector('[data-archivos] > input[type="file"]');
    if (!input || campo.querySelector('.lista-arch li')) return;
    const dt = new DataTransfer();
    dt.items.add(new File(['%PDF-1.4\n% documento ficticio de prueba\n%%EOF\n'], 'documento-ficticio.pdf', { type: 'application/pdf' }));
    input.files = dt.files;
    avisa(input);
  }
  function adjuntaXml(campo, texto) {
    const input = campo && campo.querySelector('[data-archivos] > input[type="file"]');
    if (!input || campo.querySelector('.lista-arch li')) return;
    const dt = new DataTransfer();
    dt.items.add(new File([texto], 'factura-ficticia.xml', { type: 'text/xml' }));
    input.files = dt.files;
    avisa(input);
  }
  const pasos = () => (global.FormKit && FormKit.pasos ? FormKit.pasos.elementos : []);
  const alPasoDe = (sel) => { const i = pasos().findIndex((p) => p.querySelector(sel)); if (i >= 0) FormKit.pasos.ir(i); return i >= 0; };
  const alPaso = (titulo) => { const i = pasos().findIndex((p) => p.dataset.titulo === titulo); if (i >= 0) FormKit.pasos.ir(i); return i >= 0; };
  async function envia() {
    const b = $('#formulario [data-accion="enviar"]');
    if (!b) return false;
    alPasoDe('[data-accion="enviar"]');
    await espera(150);
    b.click();
    return true;
  }
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const dma = (s) => s.split('-').reverse().join('/');

  /* ── Los pasos: papel, quién, qué hacer, dónde, cuándo está hecho y cómo se hace solo ── */
  const nombreDe = (st, datos) => { const p = st.persona && datos.solicitante.find((x) => x.id === st.persona); return p ? APD.nombreCompleto(p) : 'la persona'; };
  const solicitudDe = (st, datos) => (st.folio ? datos.solicitud.find((x) => x.folio === st.folio) : null);
  const DESPUES_DE_REVISION = ['validada_en_linea', 'lista_para_curso', 'inscrita', 'aprobada', 'acreditada', 'no_acreditada', 'sin_derecho_examen'];
  const DESPUES_DE_COTEJO = ['lista_para_curso', 'inscrita', 'aprobada', 'acreditada', 'no_acreditada', 'sin_derecho_examen'];
  const PERSONA = 'Persona solicitante';
  const INSTRUCTOR = 'Persona instructora';
  const INSTRUCTORA = () => (global.APD_PERSONAL ? APD_PERSONAL.INSTRUCTORA.nombre : 'Laura Ejemplo Instructora');
  // El grupo combinado del curso de la solicitud que todavía recibe personas (el de semana más próxima; sin semana, al final)
  const combinadoAbierto = (s, datos) => (s && global.APD_PERSONAL ? APD_PERSONAL.grupos(datos)
    .filter((x) => x.g.tipo_acreditacion === s.tipo_acreditacion && x.g.modalidad === s.modalidad && x.g.integracion === 'combinado'
      && (x.g.estado === 'en_integracion' || x.recibe) && x.lugar > 0)
    .sort((a, b) => String(a.g.fecha_inicio || '9999').localeCompare(String(b.g.fecha_inicio || '9999')))[0] || null : null);
  const grupoDe = (st, datos) => (st.grupo ? datos.grupo.find((g) => g.folio === st.grupo) : null);
  // La inscripción activa de la solicitud del recorrido, con su grupo y su curso
  function inscripcionDe(st, datos) {
    const s = solicitudDe(st, datos);
    if (!s) return null;
    const ins = datos.inscripcion.find((i) => i.solicitud_id === s.id && i.activa);
    const g = ins && datos.grupo.find((x) => x.id === ins.grupo_id && x.estado !== 'cancelado');
    return g ? { s, ins, g, c: APD.cursoDelGrupo(datos, g) } : null;
  }
  // El código de examen vigente de la persona (servidor simulado del examen; sólo en las páginas que lo cargan)
  const codigoDe = (x) => (global.APD_EXAMEN_API ? APD_EXAMEN_API.delGrupo(x.g.id).find((r) => r.inscripcion_id === x.ins.id && !r.reemplazado_por) : null);
  const acreditacionDe = (st, datos) => { const s = solicitudDe(st, datos); return s ? datos.acreditacion.find((a) => a.solicitud_id === s.id && !a.cancelada_en) : null; };
  // «Como si fuera ese día»: el curso empieza hoy (evento «iniciar» de la prueba, el mismo del menú de pruebas en la ficha)
  function inicia(g) {
    return APD_PERSONAL.guardaGrupo({ tipo: 'iniciar', grupo_id: g.id, por: APD_PERSONAL.REVISORA.usuario }).then(() => { location.reload(); return ''; });
  }
  // El mínimo del grupo, sólo en la prueba: con pocas personas en espera del curso, el grupo se puede confirmar
  function bajaMinimo(g, n, recarga) {
    return APD_PERSONAL.guardaGrupo({ tipo: 'minimo_prueba', grupo_id: g.id, cupo_minimo: n, por: 'recorrido.prueba' }).then(() => { if (recarga) location.reload(); return ''; });
  }
  // Emisión y entrega simuladas en un paso (el atajo; la pantalla del personal es «Entregar la credencial», P203):
  // evento «emitida» de la prueba (archivos-prueba.js)
  async function entrega(st) {
    const A = global.APD_ARCHIVOS_PRUEBA;
    if (!A || !A.guardaEventoAcreditacion({ tipo: 'emitida', folio: st.folio, por: 'recorrido.prueba' })) return 'No se pudo guardar en este navegador.';
    const datos = await APD.cargar();
    return acreditacionDe(st, datos) ? '' : 'La acreditación no se emitió: la solicitud tiene que estar aprobada.';
  }
  /* ── El curso del recorrido (st.curso, «poda-nueva» si no dice) ── */
  const CURSOS = ['poda-nueva', 'poda-renovacion', 'dictaminador-nueva', 'dictaminador-renovacion'];
  const cursoDe = (st) => (st && CURSOS.includes(st.curso) ? st.curso : 'poda-nueva');
  const tipoDe = (st) => cursoDe(st).split('-')[0];
  const modalidadDe = (st) => cursoDe(st).split('-')[1];
  const cursoDelRecorrido = (k) => APD.cursoLargo(k.split('-')[0], k.split('-')[1]);
  const existente = () => Boolean((lee() || {}).existente);
  const PASOS = [
    { papel: PERSONA, quien: (st, datos) => (st && st.existente ? nombreDe(st, datos) : 'tú, como la persona que solicita'),
      get titulo() { return existente() ? 'Entra a tu cuenta' : 'Crea tu cuenta'; },
      que: (st, datos) => {
        if (!st || !st.existente) return 'Llena «Crea tu cuenta» y presiona «Crear mi cuenta». Con «Llenar con datos ficticios» del menú de pruebas va más rápido.';
        const p = datos && datos.solicitante.find((x) => x.id === st.persona);
        return `${nombreDe(st, datos)} ya tiene cuenta. Escribe su CURP${p ? ` ${p.curp}` : ''} y la contraseña de prueba «${APD.CONTRASENA_FICTICIA}» y presiona «Entrar».`;
      },
      pantalla: (st) => (st && st.existente ? 'entrar.html' : 'cuenta.html'), sesion: 'ninguna',
      hecho: (st, datos) => {
        const s = APD.leeSesion();
        const p = s && s.id ? datos.solicitante.find((x) => x.id === s.id) : null;
        if (!p || (st.existente && p.id !== st.persona)) return null;
        st.persona = p.id;
        return st.existente ? `Entraste como ${APD.nombreCompleto(p)}.` : `${APD.nombreCompleto(p)} ya tiene cuenta.`;
      },
      haz: async () => {
        const st = lee();
        if (st && st.existente) {
          const datos = await APD.cargar();
          const p = datos.solicitante.find((x) => x.id === st.persona);
          if (!p || !$('#curp')) return 'Esta pantalla no es la de entrar.';
          pon('#curp', p.curp);
          pon('#contrasena', APD.CONTRASENA_FICTICIA);
          await envia();
          return (await hasta(() => APD.leeSesion() && APD.leeSesion().id === p.id)) ? '' : 'No se pudo entrar: revisa el mensaje del formulario.';
        }
        if (!global.APD_PRUEBAS) return 'Esta pantalla no tiene formulario.';
        await APD_PRUEBAS.llena();
        await hasta(() => $('[data-campo="foto"] .lista-arch li[data-estado="listo"]'));
        await envia();
        return (await hasta(() => $('[data-acuse]:not([hidden])'))) ? '' : 'No se pudo crear la cuenta: revisa el mensaje del formulario.';
      } },
    { papel: PERSONA, quien: nombreDe, titulo: 'Envía tu solicitud',
      que: (st) => `Elige la acreditación de ${APD.TIPOS[tipoDe(st)].toLocaleLowerCase('es-MX')}${modalidadDe(st) === 'renovacion' ? ' (el sistema la reconoce como renovación)' : ''}, carga los documentos y envía la solicitud.`,
      pantalla: (st) => (cursoDe(st) === 'poda-nueva' ? 'solicitud.html' : `solicitud.html?tipo=${tipoDe(st)}`), sesion: 'persona',
      hecho: (st, datos) => {
        const p = datos.solicitante.find((x) => x.id === st.persona);
        // Sólo una solicitud abierta del curso del recorrido (la persona ficticia puede tener trámites anteriores ya cerrados)
        const s = p ? APD.solicitudesDe(datos, p).find((x) => x.estado !== 'borrador' && !APD.FINALES.includes(x.estado) && x.tipo_acreditacion === tipoDe(st) && x.modalidad === modalidadDe(st)) : null;
        if (!s) return null;
        st.folio = s.folio;
        return `Solicitud ${s.folio} enviada.`;
      },
      haz: async () => {
        if (!global.APD_PRUEBAS || !$('#formulario')) return 'Esta pantalla no tiene la solicitud.';
        for (let vuelta = 0; vuelta < 8; vuelta++) {
          await APD_PRUEBAS.llena();
          const visible = pasos().find((p) => !p.hidden);
          await hasta(() => !visible || ![...visible.querySelectorAll('[data-campo^="doc_"]')].some((c) => c.offsetParent !== null && c.querySelector('.lista-arch li:not([data-estado="listo"])')), 5000);
          const enviar = visible && visible.querySelector('[data-accion="enviar"]');
          if (enviar) { enviar.click(); break; }
          const sig = visible && visible.querySelector('[data-accion="siguiente"]');
          if (!sig) break;
          sig.click();
          await espera(300);
          if (pasos().find((p) => !p.hidden) === visible) return 'Un dato no deja avanzar: revisa el mensaje del formulario.';
        }
        return (await hasta(() => $('[data-acuse]:not([hidden])'))) ? '' : 'No se pudo enviar: revisa el mensaje del formulario.';
      } },
    { papel: 'Revisión documental', quien: () => (global.APD_PERSONAL ? APD_PERSONAL.REVISORA.nombre : 'María Ejemplo Revisora'), titulo: 'Revisa la solicitud y valídala con cita',
      que: (st) => `Revisa los documentos de ${st.folio || 'la solicitud'} uno por uno («Sí, está bien»), elige la fecha de la cita y presiona «Validar y dar la cita».`,
      pantalla: (st) => `revisar.html?folio=${encodeURIComponent(st.folio || '')}`, sesion: 'personal',
      hecho: (st, datos) => {
        const s = solicitudDe(st, datos);
        if (!s) return null;
        if (DESPUES_DE_REVISION.includes(s.estado)) return `Validada, con cita el ${APD.fechaCorta(s.cita_en)}.`;
        if (['con_observaciones', 'rechazada'].includes(s.estado)) return { otro: `La revisión la dejó «${(APD.ESTADOS[s.estado] || {}).texto || s.estado}». Por ahora el recorrido sigue el camino normal: los caminos alternos llegan después. Para seguir, «Empezar de cero» en el menú de pruebas.` };
        return null;
      },
      haz: async () => {
        if (!$('#formulario') || !global.APD_PERSONAL) return 'Esta pantalla no tiene la revisión.';
        await hasta(() => $('#formulario:not([hidden])'));
        for (const art of document.querySelectorAll('#formulario [data-paso-doc]')) {
          const k = art.dataset.pasoDoc;
          const decidir = document.getElementById(`decidir_${k}`);
          if (decidir && decidir.value !== 'si') continue;
          alPasoDe(`input[name="decision_${k}"]`);
          await espera(80);
          marca(`input[name="decision_${k}"][value="aceptado"]`);
        }
        // Dictaminador: el paso «Perfil» (una carrera sin clasificar se clasifica como afín; con lo declarado que no
        // cumple, el recorrido no sigue el camino normal)
        const perfil = $('#formulario [data-perfil]:not([hidden])');
        if (perfil) {
          alPaso('Perfil');
          await espera(150);
          if ($('input[name="comprobante_confirma"]') && $('input[name="comprobante_confirma"]').offsetParent !== null) return 'Con lo que declaró, esta persona no cumple el perfil de dictaminador: decide tú en el paso «Perfil».';
          if ($('input[name="clasificacion"]') && $('input[name="clasificacion"]').offsetParent !== null) marca('input[name="clasificacion"][value="afin"]');
        }
        alPaso('Resultado');
        await espera(150);
        if (!$('#resultado') || $('#resultado').value !== 'validada') return 'La revisión no quedó para validar: revisa el resultado.';
        alPaso('Fecha de la cita');
        await espera(150);
        const campo = $('[data-campo="cita_fecha"]');
        const desde = new Date(`${campo.dataset.min}T12:00:00`);
        const tope = campo.dataset.max;
        for (let d = new Date(desde.getTime() + 2 * 864e5); iso(d) <= tope; d = new Date(d.getTime() + 864e5)) {
          if (!APD_PERSONAL.motivoDiaCita(iso(d))) { pon('#cita_fecha', dma(iso(d))); break; }
        }
        // La hora es un botón por horario (cupo por horario, 19/12/2026): el primero que tenga lugar
        const hora = $('input[name="cita_hora"][value="10:00"]:not(:disabled)') || $('input[name="cita_hora"]:not(:disabled)');
        if (hora) { hora.checked = true; avisa(hora); }
        await envia();
        return (await hasta(() => $('#formulario[hidden]'))) ? '' : 'No se pudo registrar la revisión: revisa el mensaje del formulario.';
      } },
    { papel: PERSONA, quien: nombreDe, titulo: 'Mira tu cita y los datos de pago', que: () => 'En «Mis trámites», revisa la fecha y el lugar de la cita y la referencia para pagar. En «Documentos de esta solicitud» están el acuse y la cita para imprimir.',
      pantalla: () => 'tramites.html', sesion: 'persona', vista: true, hecho: () => 'Viste tu cita y los datos de pago.' },
    { papel: 'Cotejo documental', quien: () => (global.APD_PERSONAL ? APD_PERSONAL.REVISORA.nombre : 'María Ejemplo Revisora'), titulo: 'Atiende la cita',
      que: (st, datos) => `La persona llega a su cita: confirma que es ${nombreDe(st, datos)}, que los originales son iguales y el pago. La factura la carga Facturación después.`,
      pantalla: (st) => `cotejo.html?folio=${encodeURIComponent(st.folio || '')}`, sesion: 'personal',
      // Sin botón propio (auditoría 2026-12-12, C3-02): el de la pantalla ya hace eso, y dos a la vista confundían
      extra: () => ($('[data-atender-simulada]') && $('[data-atender-simulada]').offsetParent !== null
        ? { nota: `La cita es otro día y la fecha de la prueba no avanza: abajo, «${$('[data-atender-simulada]').textContent.trim()}» la abre hoy.` } : null),
      hecho: (st, datos) => {
        const s = solicitudDe(st, datos);
        if (!s) return null;
        if (DESPUES_DE_COTEJO.includes(s.estado)) return 'Cotejo documental terminado: espera su factura.';
        if (s.estado === 'concluida_sin_atender' || s.cotejo_pausa) return { otro: 'El cotejo documental tomó otro camino (pausa o inasistencia). Por ahora el recorrido sigue el camino normal: los caminos alternos llegan después.' };
        return null;
      },
      haz: async () => {
        if (!$('#formulario')) return 'Esta pantalla no tiene la cita.';
        const simulada = await hasta(() => $('[data-atender-simulada]:not([hidden])') || $('#formulario:not([hidden])'));
        if (simulada && simulada.matches('[data-atender-simulada]') && simulada.offsetParent !== null) simulada.click();
        if (!(await hasta(() => $('#formulario:not([hidden])')))) return 'La cita no se pudo abrir.';
        marca('input[name="identidad"][value="misma"]');
        await espera(150);
        for (const art of document.querySelectorAll('article.doc-revision')) {
          alPasoDe(`input[name="coincide_${art.dataset.doc}"]`);
          await espera(60);
          marca(`input[name="coincide_${art.dataset.doc}"][value="si"]`);
        }
        alPaso('Pago');
        await espera(150);
        marca('input[name="pago"][value="si"]');
        await espera(150);
        await envia();
        return (await hasta(() => $('#formulario[hidden]'))) ? '' : 'No se pudo registrar la cita: revisa el mensaje del formulario.';
      } },
    /* Facturación (bloque 3, decisión D5 de Liber del 13/12/2026): carga el PDF y el XML después de la cita; sin factura
       no entra a la espera de grupo */
    { papel: 'Facturación', quien: () => (global.APD_PERSONAL ? APD_PERSONAL.FACTURACION.nombre : 'Sofía Ejemplo Facturadora'), titulo: 'Carga la factura de su pago',
      que: (st, datos) => `${nombreDe(st, datos)} ya pagó en su cita: carga el PDF y el XML de su factura y presiona «Registrar la factura».`,
      pantalla: (st) => `factura.html?folio=${encodeURIComponent(st.folio || '')}`, sesion: 'personal',
      hecho: (st, datos) => {
        const s = solicitudDe(st, datos);
        return s && s.factura_id ? 'Factura cargada: entra a la espera de grupo.' : null;
      },
      haz: async () => {
        const form = await hasta(() => $('#factura:not([hidden])'));
        if (!form) return 'Esta pantalla no tiene la factura.';
        adjuntaPdf($('[data-campo="factura_pago"]'));
        await hasta(() => $('[data-campo="factura_pago"] .lista-arch li[data-estado="listo"]'));
        // XML ficticio, a público en general, por más de la cuota
        adjuntaXml($('[data-campo="factura_xml"]'), global.APD_CFDI ? APD_CFDI.ficticio({ folio: (global.crypto && crypto.randomUUID ? crypto.randomUUID() : '6F1C2D3E-4A5B-4C6D-8E7F-9A0B1C2D3E4F').toUpperCase(), total: 99999 }) : '');
        await hasta(() => $('[data-campo="factura_xml"] .lista-arch li[data-estado="listo"]'));
        await espera(150);
        $('#factura [data-accion="enviar"]').click();
        return (await hasta(() => $('#factura[hidden]'))) ? '' : 'No se pudo registrar la factura: revisa el mensaje del formulario.';
      } },
    { papel: PERSONA, quien: nombreDe, titulo: 'Mira que estás en espera de curso', que: () => 'En «Mis trámites», revisa qué sigue después del cotejo documental.',
      pantalla: () => 'tramites.html', sesion: 'persona', vista: true, hecho: () => 'Viste que estás en espera de curso.' },
    { papel: 'Grupos', quien: () => (global.APD_PERSONAL ? APD_PERSONAL.REVISORA.nombre : 'María Ejemplo Revisora'), titulo: 'Ponla en un grupo',
      /* La pantalla abre ya con el curso del trámite y sólo ése (reporte de Liber del 13/12/2026: si el trámite es de poda
         y derribo, no se ofrecen grupos de dictaminador). Si el curso tiene un grupo combinado con lugares, va ahí: mientras
         tenga lugares no se abre otro (combinado_con_lugares, decisión de Liber del 17/12/2026) */
      que: (st, datos) => { const s = solicitudDe(st, datos); const ab = combinadoAbierto(s, datos);
        if (ab) return `En «Grupos», el curso ${APD.cursoLargo(s.tipo_acreditacion, s.modalidad).toLocaleLowerCase('es-MX')} ya tiene el grupo combinado ${ab.g.folio} con lugares: presiona «Agregar personas» en ese grupo, marca a ${nombreDe(st, datos)} y presiona «Guardar».`;
        return `En «Grupos», confirma el curso ${s ? `de ${APD.cursoLargo(s.tipo_acreditacion, s.modalidad).toLocaleLowerCase('es-MX')}` : 'del trámite'}, elige una semana sin otros grupos (la persona instructora debe estar libre), deja marcada a ${nombreDe(st, datos)} y presiona «Crear el grupo».`; },
      pantalla: (st) => `grupos.html?tramite=${encodeURIComponent(st.folio || '')}`, sesion: 'personal',
      hecho: (st, datos) => {
        const x = inscripcionDe(st, datos);
        if (!x) return null;
        st.grupo = x.g.folio;
        return `${nombreDe(st, datos)} quedó en el grupo ${x.g.folio}, por confirmar.`;
      },
      haz: async () => {
        const st = lee();
        const datos = await APD.cargar();
        const s = solicitudDe(st, datos);
        if (!s || !$('#armar')) return 'Esta pantalla no tiene «Grupos».';
        const ab = combinadoAbierto(s, datos);
        if (ab && new URLSearchParams(location.search).get('grupo') !== ab.g.folio) {
          // A la pantalla corta «Agregar personas» de ese grupo; «Hacerlo por mí» sigue al llegar (monta lo retoma)
          try { sessionStorage.setItem(SEGUIR, String(st.paso)); } catch (e) { /* sin almacenamiento: se pulsa otra vez */ }
          location.href = `grupos.html?grupo=${encodeURIComponent(ab.g.folio)}&paso=3`;
          return '';
        }
        await hasta(() => global.FormKit && FormKit.pasos && $('#armar[data-formkit="listo"]'));
        if (ab) {
          const k = await hasta(() => $(`[data-personas] input.plan-casilla[value="${s.folio}"]`));
          if (!k) return `${s.folio} no está en la espera de este curso.`;
          if (!k.checked) k.click();
          await espera(150);
          const g = $('#armar [data-paso]:not([hidden]) [data-accion="siguiente"]');
          if (!g) return 'No se encontró «Guardar».';
          g.click();
          return '';
        }
        const siguiente = async () => { const b = $('#armar [data-paso]:not([hidden]) [data-accion="siguiente"]'); if (b) { b.click(); await espera(250); } return Boolean(b); };
        if (!marca(`input[name="curso"][value="${s.tipo_acreditacion}-${s.modalidad}"]`) && !$(`input[name="curso"][value="${s.tipo_acreditacion}-${s.modalidad}"]`)) return 'No está el curso de esta solicitud.';
        await siguiente();
        // Una semana sin otros grupos: la persona instructora de la prueba está libre (se buscan hasta tres meses)
        let semana = null;
        for (let m = 0; m < 4 && !semana; m++) {
          semana = [...document.querySelectorAll('.arm-semana-elegir')].find((b) => /Caben 2 grupos/.test(b.getAttribute('aria-label') || ''));
          if (!semana && $('[data-mes="1"]')) { $('[data-mes="1"]').click(); await espera(250); }
        }
        if (!semana) return 'No hay una semana libre en los próximos meses: elígela tú.';
        if (semana.getAttribute('aria-pressed') !== 'true') { semana.click(); await espera(150); }
        await siguiente();
        const k = $(`[data-personas] input.plan-casilla[value="${s.folio}"]`);
        if (!k) return `${s.folio} no está en la espera de este curso.`;
        if (!k.checked) k.click();
        await siguiente();
        const crear = $('[data-armar="crear"]');
        if (!crear) return 'No se pudo llegar a «Crear el grupo»: revisa los pasos.';
        crear.click();
        return '';
      } },
    { papel: 'Capacitación', quien: () => (global.APD_PERSONAL ? APD_PERSONAL.CAPACITACION.nombre : 'Patricia Ejemplo Capacitadora'), titulo: 'Asigna la persona instructora y confirma el grupo',
      que: (st) => `En la ficha del grupo ${st.grupo || ''}, elige a ${INSTRUCTORA()} como persona instructora (es quien pasa la asistencia en el paso 10) y confirma el grupo.`,
      pantalla: (st) => `grupo.html?folio=${encodeURIComponent(st.grupo || '')}&perfil=capacitacion`, sesion: 'personal',
      /* Un curso con poca gente en espera (renovación, dictaminador) no junta el mínimo para confirmar: la prueba lo baja
         sólo para este grupo, con un botón que lo dice (evento «minimo_prueba» de archivos-prueba.js) */
      extra: (st, datos) => {
        const g = grupoDe(st, datos);
        const n = g ? datos.inscripcion.filter((i) => i.grupo_id === g.id && i.activa).length : 0;
        if (!g || g.estado !== 'en_integracion' || !n || n >= g.cupo_minimo) return null;
        return { nota: `El grupo tiene ${APD.plural(n, 'persona', 'personas')} y para confirmarlo se piden al menos ${g.cupo_minimo}: en este curso no hay más personas en espera en los datos de prueba. «Bajar el mínimo de este grupo a ${n}» lo permite sólo aquí, en la prueba.`,
          boton: `Bajar el mínimo de este grupo a ${n}`, accion: () => bajaMinimo(g, n) };
      },
      hecho: (st, datos) => {
        const g = grupoDe(st, datos);
        if (!g || !['confirmado', 'en_curso', 'concluido'].includes(g.estado)) return null;
        if (global.APD_PERSONAL && g.instructor !== APD_PERSONAL.INSTRUCTORA.usuario) return { otro: `El grupo quedó con otra persona instructora. En la prueba la asistencia la pasa ${INSTRUCTORA()}: cámbiala en la ficha del grupo («Persona instructora»).` };
        return `Grupo ${g.folio} confirmado, del ${APD.fechaCorta(g.fecha_inicio)}, con ${INSTRUCTORA()}.`;
      },
      haz: async () => {
        const st = lee();
        const datos = await APD.cargar();
        const g = grupoDe(st, datos);
        const n = g ? datos.inscripcion.filter((i) => i.grupo_id === g.id && i.activa).length : 0;
        if (g && g.estado === 'en_integracion' && n && n < g.cupo_minimo) {
          // La ficha no se vuelve a pintar sola: se recarga y «Hacerlo por mí» sigue al volver (monta lo retoma)
          try { sessionStorage.setItem(SEGUIR, String(st.paso)); } catch (e) { /* sin almacenamiento: se pulsa otra vez */ }
          await bajaMinimo(g, n, true);
          return '';
        }
        const form = await hasta(() => $('#confirmar:not([hidden])'));
        if (!form || !global.APD_PERSONAL) return 'Este grupo no se puede confirmar desde aquí: revisa que tenga semana y al menos el cupo mínimo.';
        const sel = $('#instructor');
        if (!sel || ![...sel.options].some((o) => o.value === APD_PERSONAL.INSTRUCTORA.usuario)) return `${INSTRUCTORA()} no está libre esa semana: cambia la semana del grupo.`;
        pon('#instructor', APD_PERSONAL.INSTRUCTORA.usuario);
        await espera(100);
        const b = $('#confirmar [data-accion="enviar"]');
        if (!b) return 'No se encontró «Confirmar el grupo».';
        b.click();
        return '';
      } },
    { papel: PERSONA, quien: nombreDe, titulo: 'Mira tu grupo confirmado', que: () => 'En «Mis trámites», revisa las fechas, el horario y el lugar de tu curso.',
      pantalla: () => 'tramites.html', sesion: 'persona', vista: true, hecho: () => 'Viste las fechas y el lugar de tu curso.' },
    { papel: INSTRUCTOR, quien: INSTRUCTORA, titulo: 'Captura la asistencia',
      que: (st, datos) => { const x = inscripcionDe(st, datos); const n = x && x.c ? x.c.dias_duracion - 1 : 4;
        // El curso de renovación dura un día, el del examen: no hay asistencia que capturar antes (cuatro cursos, 13/12/2026)
        if (n < 1) return `El curso de ${cursoDelRecorrido(cursoDe(st)).toLocaleLowerCase('es-MX')} dura un día, el del examen: no hay días de asistencia antes. Cuando el grupo ${st.grupo || ''} esté en curso, sigue al pase de lista.`;
        return `Captura la asistencia de los días 1 a ${n} del grupo ${st.grupo || ''}; marca a ${nombreDe(st, datos)} como presente. Al guardar un día, «Seguir con el día…» lleva al siguiente.`; },
      pantalla: (st) => `asistencia.html?folio=${encodeURIComponent(st.grupo || '')}`, sesion: 'personal',
      extra: (st, datos) => {
        const g = grupoDe(st, datos);
                if (!g || g.estado !== 'confirmado') return null;
        // De lunes a viernes (auditoría 2026-12-12, B8-01): el primer día simulado es el que da archivos-prueba.js
        const x = inscripcionDe(st, datos);
        const desde = global.APD_ARCHIVOS_PRUEBA && x && x.c ? APD_ARCHIVOS_PRUEBA.inicioSimulado(APD.hoy(datos), x.c.dias_duracion) : null;
        return { nota: `El curso empieza el ${APD.fechaCorta(g.fecha_inicio)} y la fecha de la prueba no avanza: «Empezar el curso como si fuera ese día» lo pasa a «En curso» en esta semana${desde ? `, desde el ${APD.fechaCorta(desde)}` : ''}, de lunes a viernes.`, boton: 'Empezar el curso como si fuera ese día', accion: () => inicia(g) };
      },
      hecho: (st, datos) => {
        const x = inscripcionDe(st, datos);
        if (!x || x.g.estado !== 'en_curso') return null;
        const n = x.c.dias_duracion - 1;
        if (n < 1) return `El curso de un día ya empezó: la asistencia de ${nombreDe(st, datos)} se toma en el pase de lista del examen.`;
        const dias = datos.asistencia.filter((a) => a.inscripcion_id === x.ins.id && a.dia <= n);
        if (dias.length < n) return null;
        const asistio = dias.filter((a) => a.asistio).length;
        if (asistio + 1 < x.c.dias_minimos_asistencia) return { otro: `Con esas faltas, ${nombreDe(st, datos)} se queda sin derecho a examen. Corrige un día («Corregir otro día») para seguir el camino normal.` };
        return `Asistencia de los días 1 a ${n} capturada: ${nombreDe(st, datos)} asistió ${asistio} de ${n}.`;
      },
      haz: async () => {
        const st = lee();
        let datos = await APD.cargar();
        let x = inscripcionDe(st, datos);
        if (!x || !global.APD_PERSONAL) return 'No se encontró el grupo de la persona.';
        if (x.g.estado === 'confirmado') { await APD_PERSONAL.guardaGrupo({ tipo: 'iniciar', grupo_id: x.g.id, por: APD_PERSONAL.REVISORA.usuario }); datos = await APD.cargar(); x = inscripcionDe(st, datos); }
        if (!x || x.g.estado !== 'en_curso') return 'El grupo no está en curso.';
        const inscritas = APD_PERSONAL.grupo(datos, x.g).inscritas;
        for (let dia = 1; dia < x.c.dias_duracion; dia++) {
          if (datos.asistencia.some((a) => a.inscripcion_id === x.ins.id && a.dia === dia)) continue;
          const fecha = APD.sumaDias(x.g.fecha_inicio, dia - 1);
          await APD_PERSONAL.guardaGrupo(Object.assign({ tipo: 'asistencia', grupo_id: x.g.id, dia, lista: Object.fromEntries(inscritas.map((i) => [i.id, true])), por: APD_PERSONAL.INSTRUCTORA.usuario },
            fecha > APD.hoy(datos) ? { simulada: true, fecha_dia: fecha } : {}));
        }
        location.reload();
        return '';
      } },
    { papel: INSTRUCTOR, quien: INSTRUCTORA, titulo: 'Pasa lista y abre el examen',
      que: (st, datos) => `Último día, en el salón de cómputo: en «Aplicación de examen», marca a ${nombreDe(st, datos)} como presente. Le sale su código para entrar al examen.`,
      pantalla: (st) => `aplicar.html?folio=${encodeURIComponent(st.grupo || '')}`, sesion: 'personal',
      hecho: (st, datos) => {
        const x = inscripcionDe(st, datos);
        if (!x) return null;
        const pase = datos.asistencia.find((a) => a.inscripcion_id === x.ins.id && a.dia === x.c.dias_duracion);
        if (!pase) return null;
        if (!pase.asistio) return { otro: `Quedó como que ${nombreDe(st, datos)} no llegó al examen. Márcala como presente para seguir el camino normal.` };
        const r = codigoDe(x);
        if (r) return `Pasaste lista. Código de ${nombreDe(st, datos)}: ${r.codigo}.`;
        return global.APD_EXAMEN_API ? null : 'Pasaste lista.';
      },
      haz: async () => {
        const st = lee();
        const datos = await APD.cargar();
        const x = inscripcionDe(st, datos);
        const b = x && (await hasta(() => $(`[data-filas] [data-accion="presente"][data-ins="${x.ins.id}"]`)));
        if (!b) return 'No está la persona en el pase de lista.';
        b.click();
        return (await hasta(() => $(`[data-filas] tr[data-ins="${x.ins.id}"] .examen-codigo`))) ? '' : 'No se generó el código.';
      } },
    { papel: 'Persona solicitante, en el salón de cómputo', quien: nombreDe, titulo: 'Presenta el examen',
      que: (st, datos) => { const x = inscripcionDe(st, datos); const r = x && codigoDe(x); return `Ahora eres la persona frente a la computadora del salón. Escribe tu código${r ? ` ${r.codigo}` : ''}, presiona «Entrar al examen», contesta y envía. Con «Contestar todas bien» del menú de pruebas va más rápido.`; },
      pantalla: () => 'examen.html', sesion: 'ninguna',
      hecho: (st, datos) => {
        const s = solicitudDe(st, datos);
        if (!s) return null;
        const x = inscripcionDe(st, datos);
        const e = x && datos.examen.find((r) => r.inscripcion_id === x.ins.id);
        if (['aprobada', 'acreditada'].includes(s.estado)) return `Aprobaste el examen${e ? ` con ${e.calificacion}` : ''}.`;
        if (s.estado === 'no_acreditada') return { otro: 'No aprobó el examen. Por ahora el recorrido sigue el camino normal: los caminos alternos llegan después.' };
        return null;
      },
      haz: async () => {
        const st = lee();
        const datos = await APD.cargar();
        const x = inscripcionDe(st, datos);
        const r = x && codigoDe(x);
        if (!r || !global.APD_EXAMEN_API) return 'No hay código de examen: regresa al paso anterior y pasa lista.';
        const API = APD_EXAMEN_API;
        API.pruebas.iniciar(r.codigo);
        API.pruebas.contestar(r.codigo, 'bien');
        await API.terminar(r.codigo, 'enviado');
        location.reload();
        return '';
      } },
    { papel: PERSONA, quien: nombreDe, titulo: 'Mira tu resultado y recoge tu credencial',
      que: () => 'En «Mis trámites», mira tu resultado y lo que sigue para recoger tu credencial. Con la credencial entregada, «Credencial y comprobante de recepción» la muestra lista para imprimir.',
      pantalla: () => 'tramites.html', sesion: 'persona',
      extra: (st, datos) => (acreditacionDe(st, datos) ? null : { nota: 'La Secretaría emite tu acreditación y te entrega la credencial en «Entregar la credencial» del personal (Acreditaciones → Credenciales por entregar). Para seguir rápido, aquí se puede simular.', boton: 'Simular la entrega de la credencial', accion: () => entrega(st) }),
      hecho: (st, datos) => {
        const a = acreditacionDe(st, datos);
        if (!a) return null;
        st.numero = a.numero;
        return `Recibiste tu credencial: acreditación ${a.numero}, vigente hasta el ${APD.fechaCorta(a.vence_en)}.`;
      },
      haz: async () => { const m = await entrega(lee()); if (!m) location.reload(); return m; } },
    { papel: 'Público', quien: () => 'cualquier persona que quiere comprobar una credencial', titulo: 'Verifica la acreditación',
      que: (st) => `Escribe el número ${st.numero || 'de la acreditación'} y presiona «Verificar».`,
      pantalla: () => 'verificar.html', sesion: 'ninguna',
      hecho: (st) => {
        const caja = $('[data-verificacion]:not([hidden])');
        return caja && st.numero && caja.textContent.includes(st.numero) && /Vigente/.test(caja.textContent) ? `La acreditación ${st.numero} aparece vigente.` : null;
      },
      haz: async () => {
        const st = lee();
        if (!st.numero || !$('#numero')) return 'Falta el número de la acreditación.';
        pon('#numero', st.numero);
        await envia();
        return (await hasta(() => $('[data-verificacion]:not([hidden])'))) ? '' : 'No se pudo verificar: revisa el mensaje del formulario.';
      } }
  ];

  /* ── Moverse: cambia la sesión al papel del paso y abre su pantalla ── */
  /* Primero se guarda el recorrido y sólo si quedó guardado se cambia la sesión (auditoría 2026-12-12, B5-04): antes,
     con el almacenamiento bloqueado, cerraba la sesión de la persona aunque el recorrido no avanzara. */
  function irAl(st, n, cambio) {
    const paso = PASOS[n - 1];
    if (!paso) return false;
    const nuevo = Object.assign({}, st, { paso: n, cambio: cambio ? n : null, auto: false });
    if (!escribe(nuevo)) return false;
    if (paso.sesion === 'persona' && nuevo.persona) APD.guardaSesion({ id: nuevo.persona });
    else if (paso.sesion !== 'persona') APD.cierraSesion();
    location.href = paso.pantalla(nuevo);
    return true;
  }
  /* Dónde empieza cada curso (decisión de Liber del 13/12/2026): poda y derribo nueva, creando la cuenta; los demás, con una
     persona ficticia que puede iniciar esa solicitud o, si no hay, con la que va más atrás en un trámite de ese curso. Una
     solicitud con el perfil por decidir o con el cotejo en pausa no sirve: el recorrido sigue el camino normal. */
  const DESDE_ESTADO = { enviada: 3, validada_en_linea: 5, lista_para_curso: 7 };
  function arranque(datos, curso) {
    const base = { curso, persona: null, folio: null, vistos: {}, inicio: new Date().toISOString() };
    if (curso === 'poda-nueva') return Object.assign(base, { paso: 1, desde: 1 });
    const [tipo, modalidad] = curso.split('-');
    const libre = datos.solicitante.find((p) => p.estado === 'activa' && !APD.solicitudesDe(datos, p).some((x) => !APD.FINALES.includes(x.estado))
      && ((o) => o && o.disponible && o.modalidad === modalidad)(APD.opciones(datos, p, [])[tipo]));
    if (libre) return Object.assign(base, { paso: 1, desde: 1, persona: libre.id, existente: true });
    const s = datos.solicitud.filter((x) => x.tipo_acreditacion === tipo && x.modalidad === modalidad && DESDE_ESTADO[x.estado]
      && !x.cotejo_pausa && x.perfil_academico !== 'no_cumple' && x.perfil_revision !== 'no_cumple')
      .sort((a, b) => DESDE_ESTADO[a.estado] - DESDE_ESTADO[b.estado] || String(a.folio).localeCompare(String(b.folio)))[0];
    if (!s) return null;
    const paso = DESDE_ESTADO[s.estado];
    return Object.assign(base, { paso, desde: paso, persona: s.solicitante_id, folio: s.folio, existente: true });
  }
  /* Para el menú de pruebas: cada curso, si se puede recorrer y desde dónde */
  function opciones(datos) {
    return CURSOS.map((curso) => {
      const a = arranque(datos, curso);
      const p = a && a.persona ? datos.solicitante.find((x) => x.id === a.persona) : null;
      const desde = !a ? 'No hay en los datos de prueba una persona para este curso.'
        : curso === 'poda-nueva' ? 'Desde crear la cuenta, con una persona nueva.'
          : a.paso === 1 ? `Con ${APD.nombreCompleto(p)}, que ya cumple lo que pide: desde entrar a su cuenta.`
            : `Con ${APD.nombreCompleto(p)}, cuyo trámite ${a.folio} ya va en el paso ${a.paso} de ${PASOS.length}: desde ahí.`;
      return { curso, nombre: cursoDelRecorrido(curso), disponible: Boolean(a), desde };
    });
  }
  function empieza(curso, datos) {
    try { sessionStorage.removeItem('apd.prueba.caso'); } catch (e) { /* sin almacenamiento */ }
    const k = CURSOS.includes(curso) ? curso : 'poda-nueva';
    const st = k === 'poda-nueva' || !datos ? arranque({ solicitante: [], solicitud: [] }, 'poda-nueva') : arranque(datos, k);
    return st ? irAl(st, st.paso, true) : false;
  }
  function termina() { borra(); location.href = 'index.html'; }

  /* ── La barra ── */
  const enSuPantalla = (paso, st) => paso.pantalla(st).split('?')[0] === pagina;
  function barra(datos, st) {
    const { el } = APD;
    const k = st.paso - 1;
    const paso = PASOS[k];
    const sig = PASOS[k + 1];
    const caja = el('section', { class: 'recorrido', 'aria-label': 'Recorrido del trámite (versión de prueba)', 'data-recorrido': String(st.paso) });
    const int = el('div', { class: 'recorrido-int' });
    caja.append(int);
    const estado = vivo(); // una sola región de estado, que pasa de una barra a la otra (B4-03)
    const vigente = () => { if (lee()) return true; quita(); return false; }; // «Salir» en otra pestaña (B6-01)
    const boton = (texto, accion, clase = 'btn btn-secundario') => { const b = el('button', { type: 'button', class: clase, texto }); b.addEventListener('click', accion); return b; };
    if (paso.vista && enSuPantalla(paso, st)) { st.vistos = Object.assign({}, st.vistos, { [st.paso]: true }); escribe(st); }
    let hecho = paso.vista ? (st.vistos && st.vistos[st.paso] ? paso.hecho(st, datos) : null) : paso.hecho(st, datos);
    const otro = hecho && typeof hecho === 'object' ? hecho.otro : null;
    if (otro) hecho = null;
    if (hecho) escribe(st); // hecho() pudo anotar la persona o el folio
    const progreso = el('ol', { class: 'recorrido-progreso', 'aria-hidden': 'true' }, PASOS.map((p, i) => el('li', { 'data-e': i < k || (i === k && hecho) ? 'hecho' : i === k ? 'ahora' : null })));
    const lista = el('details', { class: 'recorrido-pasos' }, [el('summary', { texto: `Ver los ${PASOS.length} pasos` }),
      el('ol', { class: 'recorrido-lista' }, PASOS.map((p, i) => el('li', { 'aria-current': i === k ? 'step' : null }, [
        el('span', { class: i < k ? 'recorrido-num recorrido-num-hecho' : i === k ? 'recorrido-num recorrido-num-ahora' : 'recorrido-num', 'aria-hidden': 'true', texto: i < k ? '✓' : String(i + 1) }),
        el('span', {}, [document.createTextNode(p.titulo), el('small', { texto: `${p.papel}${i < k ? ' · hecho' : i === k ? ' · ahora' : ''}` })])])))]);
    const acciones = el('div', { class: 'recorrido-acciones' });
    int.append(
      el('div', { class: 'recorrido-fila' }, [el('p', { class: 'recorrido-paso', texto: `Recorrido del trámite · paso ${st.paso} de ${PASOS.length}` }),
        boton('Salir', termina, 'btn-enlace')]),
      progreso,
      el('p', { class: 'recorrido-papel' }, [document.createTextNode(`Eres: ${paso.papel} `), el('span', { texto: `· ${paso.quien(st, datos)}` })]),
      el('p', { class: 'recorrido-que' }, [el('strong', { texto: `${paso.titulo}. ` }), document.createTextNode(paso.que(st, datos))])
    );
    if (otro) int.append(el('p', { class: 'recorrido-simulado', texto: otro }));
    // Lo hecho se ve aquí y se anuncia en la región de estado, que ya estaba en la página (pinta → anuncia; B4-03)
    if (hecho) {
      int.append(el('p', { class: 'recorrido-hecho' }, [el('span', { 'aria-hidden': 'true', texto: '✓' }), document.createTextNode(`Hecho. ${hecho}`)]));
      caja.dataset.hecho = hecho;
      caja.dataset.anuncio = `Hecho. ${hecho}${sig ? ` Ya puedes seguir al paso ${st.paso + 1}: ${sig.titulo.toLocaleLowerCase('es-MX')}.` : ' Terminaste el recorrido.'}`;
    }
    const siguiente = (texto, accion) => { const b = boton(texto, accion, 'btn btn-primario'); b.dataset.recorridoSiguiente = ''; return b; };
    if (hecho && sig) {
      acciones.append(siguiente(`Siguiente paso: ${sig.titulo.toLocaleLowerCase('es-MX')} →`, () => { if (vigente() && !irAl(st, st.paso + 1, sig.papel !== paso.papel)) estado.textContent = APD.textoNoGuardo('el recorrido'); }));
    } else if (hecho && !sig) {
      int.append(el('p', { class: 'recorrido-que', texto: `Terminaste el recorrido: ${nombreDe(st, datos)} hizo el trámite de ${cursoDelRecorrido(cursoDe(st)).toLocaleLowerCase('es-MX')}${(st.desde || 1) > 1 ? `, desde el paso ${st.desde},` : st.existente ? ', de entrar a su cuenta' : ', de crear su cuenta'} hasta tener su acreditación vigente.` }));
      acciones.append(siguiente('Terminar el recorrido', termina));
    } else if (!enSuPantalla(paso, st)) {
      // Con «Atrás» del navegador se puede llegar a otra pantalla: se dice (auditoría 2026-12-12, C4-03)
      int.append(el('p', { class: 'recorrido-simulado', texto: `Esta pantalla no es la del paso ${st.paso}.` }));
      acciones.append(boton('Ir a la pantalla de este paso', () => { if (vigente() && !irAl(st, st.paso, false)) estado.textContent = APD.textoNoGuardo('el recorrido'); }, 'btn btn-primario'));
    } else {
      // Lo que la prueba simula para seguir (la fecha no avanza; la entrega no tiene pantalla): nota y botón
      const extra = paso.extra && paso.extra(st, datos);
      if (extra) {
        int.append(el('p', { class: 'recorrido-simulado', texto: extra.nota }));
        if (extra.boton) {
          acciones.append(boton(extra.boton, (e) => {
            if (!vigente()) return;
            const b = e.currentTarget;
            b.disabled = true;
            // Si la barra no cambia (pinta no la sustituye), el botón vuelve a quedar disponible
            Promise.resolve().then(extra.accion).then((m) => { if (m) { estado.textContent = m; b.disabled = false; return null; } return APD.cargar().then((d) => { pinta(d); b.disabled = false; }); },
              () => { estado.textContent = 'No se pudo guardar en este navegador.'; b.disabled = false; });
          }));
        }
      }
      if (paso.haz) {
        acciones.append(boton('Hacerlo por mí', (e) => {
          if (!vigente()) return;
          const b = e.currentTarget;
          b.disabled = true;
          estado.textContent = 'Haciendo el paso…';
          Promise.resolve().then(paso.haz).then((m) => {
            if (m) { estado.textContent = m; b.disabled = false; return null; }
            estado.textContent = 'Listo.';
            return APD.cargar().then((d) => { pinta(d); b.disabled = false; });
          }, () => { estado.textContent = 'No se pudo hacer el paso en este navegador.'; b.disabled = false; });
        }, 'btn-enlace'));
      }
    }
    if (st.paso > (st.desde || 1) && !hecho) acciones.append(boton('Volver al paso anterior', () => { if (vigente() && !irAl(st, st.paso - 1, PASOS[st.paso - 2].papel !== paso.papel)) estado.textContent = APD.textoNoGuardo('el recorrido'); }, 'btn-enlace'));
    acciones.append(lista);
    int.append(acciones); // la región de estado la pone pinta(), sólo si la barra cambió
    return caja;
  }

  /* ── El aviso de cambio de papel ── */
  function avisoCambio(datos, st) {
    const { el } = APD;
    const paso = PASOS[st.paso - 1];
    const antes = st.paso > 1 ? PASOS[st.paso - 2] : null;
    const continuar = el('button', { type: 'button', class: 'btn btn-primario', texto: 'Continuar' });
    const d = el('dialog', { class: 'recorrido-cambio', 'aria-labelledby': 'recorrido-cambio-titulo' }, [
      el('p', { class: 'recorrido-paso', texto: st.paso === 1 ? 'Empieza el recorrido del trámite' : `Paso ${st.paso} de ${PASOS.length}` }),
      el('h2', { class: 'titulo-bloque', id: 'recorrido-cambio-titulo', texto: `Ahora eres: ${paso.papel}` }),
      antes ? el('div', { class: 'recorrido-de-a' }, [el('span', {}, [document.createTextNode('Antes'), el('strong', { texto: antes.papel })]),
        el('span', { class: 'recorrido-flecha', 'aria-hidden': 'true', texto: '→' }),
        el('span', {}, [document.createTextNode('Ahora'), el('strong', { texto: `${paso.papel} · ${paso.quien(st, datos)}` })])]) : null,
      el('p', {}, [el('strong', { texto: `${paso.titulo}. ` }), document.createTextNode(paso.que(st, datos))]),
      el('p', { class: 'menu-pruebas-ayuda', texto: st.paso === (st.desde || 1) && !st.existente && st.paso === 1
        ? 'Vas a hacer todo el trámite con una sola persona ficticia, la que crees aquí. En cada paso la barra de arriba dice qué papel tienes y qué hacer.'
        : st.paso === (st.desde || 1)
          ? `Curso: ${cursoDelRecorrido(cursoDe(st))}. Lo haces con ${nombreDe(st, datos)}, una persona ficticia que ya cumple lo que pide este curso${st.paso > 1 ? `; su trámite ya va en este punto, así que el recorrido empieza en el paso ${st.paso}` : ''}. En cada paso la barra de arriba dice qué papel tienes y qué hacer.`
        : `El recorrido cambió la sesión al papel de este paso. Lo que hizo ${nombreDe(st, datos)} queda guardado en este navegador.` }),
      el('div', { class: 'recorrido-acciones' }, [continuar])
    ].filter(Boolean));
    continuar.addEventListener('click', () => d.close());
    // Al cerrarlo, el foco va a la barra que el aviso acaba de explicar (auditoría 2026-12-12, B4-02): antes caía en <body>
    d.addEventListener('close', () => {
      const s = lee();
      if (s) { s.cambio = null; escribe(s); }
      const destino = actual && (actual.querySelector('[data-recorrido-siguiente], .recorrido-acciones .btn-primario, .recorrido-acciones button') || actual);
      if (destino) { if (destino === actual) actual.tabIndex = -1; destino.focus(); }
    });
    return d;
  }

  /* ── Pintar sin perder el lugar (auditoría 2026-12-12, B4-01, B4-03, B6-01 y C2-01) ──
     · La barra sólo se sustituye si cambió lo que dice: antes, cualquier atributo hidden de la página (un «Siguiente» del
       formulario) la rehacía, cerraba «Ver los 14 pasos» y el foco caía en <body>. Si cambió, la lista conserva si
       estaba abierta y el foco vuelve al mismo control o, si ya no está, a «Siguiente paso».
     · Una sola región de estado (role="status") pasa de una barra a otra y sólo cambia su texto: así «Hecho…» se anuncia.
     · Sin recorrido guardado («Salir» en otra pestaña), la barra se quita y vuelve la línea de ubicación de la prueba.
     · Propuesta de pantalla (C2-01, decide Liber): si el paso se cumplió y «Siguiente paso» quedó fuera de la vista (la
       barra no es fija), abajo aparece un aviso compacto con «Hecho» y el mismo botón; se va cuando la barra se ve. */
  let actual = null;
  let ubicacion = null;
  let anunciado = '';
  let focoClave = null;
  let observador = null;
  let region = null;
  let fijoEl = null;
  function vivo() {
    if (!region) region = APD.el('p', { class: 'recorrido-estado', role: 'status' });
    return region;
  }
  const clave = (e) => `${e.tagName}|${e.textContent.trim()}`;
  function fijo() {
    if (fijoEl) return fijoEl;
    fijoEl = APD.el('div', { class: 'recorrido-fijo', hidden: '' }, [
      APD.el('p', { class: 'recorrido-fijo-texto' }),
      APD.el('button', { type: 'button', class: 'btn btn-primario' })
    ]);
    document.body.append(fijoEl);
    return fijoEl;
  }
  function vigilaSiguiente(caja) {
    if (observador) { observador.disconnect(); observador = null; }
    if (fijoEl) fijoEl.hidden = true;
    const b = caja && caja.querySelector('[data-recorrido-siguiente]');
    if (!b || !('IntersectionObserver' in global)) return;
    const f = fijo();
    const texto = f.querySelector('.recorrido-fijo-texto');
    texto.replaceChildren(APD.el('span', { 'aria-hidden': 'true', texto: '✓' }), document.createTextNode(` Hecho · paso ${caja.dataset.recorrido} de ${PASOS.length}`));
    const fb = f.querySelector('button');
    fb.textContent = b.textContent;
    fb.onclick = () => b.click();
    observador = new IntersectionObserver((entradas) => { f.hidden = entradas.some((x) => x.isIntersecting); });
    observador.observe(b);
  }
  function quita() {
    if (actual && actual.isConnected) {
      if (ubicacion) { ubicacion.hidden = false; actual.replaceWith(ubicacion); } else actual.remove();
    }
    const oculta = document.querySelector('.ubicacion-prueba[hidden]');
    if (oculta) oculta.hidden = false;
    actual = null;
    anunciado = '';
    vigilaSiguiente(null);
  }
  function anuncia(caja) {
    const k = caja.dataset.hecho ? `${caja.dataset.recorrido}|${caja.dataset.hecho}` : '';
    if (!k) { anunciado = ''; return; }
    if (k === anunciado) return;
    anunciado = k;
    // Después de que la barra entró: la región ya está en la página y lo que cambia es su texto
    const texto = caja.dataset.anuncio;
    setTimeout(() => { vivo().textContent = texto; }, 60);
  }
  function pinta(datos) {
    const st = lee();
    if (!st || !PASOS[st.paso - 1]) { quita(); return; }
    const nueva = barra(datos, st);
    const firma = `${st.paso}|${nueva.innerHTML}`;
    if (actual && actual.isConnected && actual.dataset.firma === firma) return;
    nueva.dataset.firma = firma;
    const listaAntes = actual && actual.querySelector('details.recorrido-pasos');
    const activo = document.activeElement;
    const volverFoco = Boolean(focoClave) && (!activo || activo === document.body || Boolean(actual && actual.contains(activo)));
    nueva.querySelector('.recorrido-int').append(vivo());
    if (listaAntes && listaAntes.open) nueva.querySelector('details.recorrido-pasos').open = true;
    if (actual && actual.isConnected) actual.replaceWith(nueva);
    else {
      const ubic = document.querySelector('.ubicacion-prueba');
      const franja = document.querySelector('.entorno-pruebas');
      if (ubic) { ubicacion = ubic; ubic.replaceWith(nueva); } else if (franja) franja.after(nueva);
      // La ubicación que la prueba pone después (oculta) se queda fuera: vuelve si el recorrido termina
    }
    actual = nueva;
    if (volverFoco) {
      const igual = [...nueva.querySelectorAll('button, summary, a')].find((e) => clave(e) === focoClave && !e.disabled);
      const destino = igual || nueva.querySelector('[data-recorrido-siguiente]') || nueva.querySelector('details.recorrido-pasos summary');
      if (destino) destino.focus();
    }
    anuncia(nueva);
    vigilaSiguiente(nueva);
  }
  function monta() {
    const st = lee();
    if (!st) return;
    // El último control de la barra que tuvo el foco (un botón que se deshabilita deja el foco en <body> sin avisar)
    document.addEventListener('focusin', (e) => {
      if (fijoEl && fijoEl.contains(e.target)) return;
      focoClave = actual && actual.contains(e.target) ? clave(e.target) : null;
    });
    APD.cargar().then((datos) => {
      pinta(datos);
      if (st.cambio === st.paso) { const d = avisoCambio(datos, st); document.body.append(d); d.showModal(); }
      let seguir = null;
      try { seguir = sessionStorage.getItem(SEGUIR); sessionStorage.removeItem(SEGUIR); } catch (e) { /* sin almacenamiento */ }
      if (seguir === String(st.paso) && actual) {
        const b = [...actual.querySelectorAll('.recorrido-acciones button')].find((x) => x.textContent === 'Hacerlo por mí');
        if (b) setTimeout(() => b.click(), 300);
      }
      // Lo que cambia en esta pestaña o en otra (un envío, un registro del personal) vuelve a leer y a pintar la barra
      let pendiente = 0;
      const repinta = () => { clearTimeout(pendiente); pendiente = setTimeout(() => APD.cargar().then(pinta).catch(() => {}), 200); };
      if (global.APD_ARCHIVOS_PRUEBA && APD_ARCHIVOS_PRUEBA.alCambiar) APD_ARCHIVOS_PRUEBA.alCambiar(repinta);
      // El recorrido mismo, cambiado en otra pestaña («Salir», «Siguiente paso»)
      global.addEventListener('storage', (e) => { if (e.key === CLAVE || e.key === null) repinta(); });
      // En esta misma pestaña no llega aviso: el acuse o el resultado que aparece (atributo hidden) es la señal
      const propio = (n) => (actual && actual.contains(n)) || (fijoEl && fijoEl.contains(n));
      new MutationObserver((cambios) => { if (cambios.some((c) => !propio(c.target))) repinta(); })
        .observe(document.body, { attributes: true, attributeFilter: ['hidden'], subtree: true });
    }).catch(() => { /* sin datos: sin barra */ });
  }

  global.APD_RECORRIDO = { activo: () => Boolean(lee()), paso: () => (lee() || {}).paso || 0, curso: () => cursoDe(lee()), empieza, opciones, termina, total: PASOS.length, PASOS };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', monta); else monta();
}(window));
