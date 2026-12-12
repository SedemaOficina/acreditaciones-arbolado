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
     · «Ver los 14 pasos» despliega la lista.
   Un paso se da por cumplido leyendo los datos (APD.cargar), no por haber pulsado algo: la regla vive en los datos.

   Bloque 1: pasos 1 a 6 (cuenta, solicitud, revisión, cita, cotejo, espera de curso). Los pasos 7 a 14 se listan como
   «próximamente». El estado vive en localStorage «apd.recorrido» («Empezar de cero» y «Borrar lo guardado» lo quitan).
   Se quita al pasar al SIA, junto con el menú de pruebas.
   ========================================================= */
(function (global) {
  'use strict';
  if (!document.querySelector('.entorno-pruebas')) return;
  const CLAVE = 'apd.recorrido';
  const pagina = (location.pathname.split('/').pop() || 'index.html');
  const lee = () => { try { return JSON.parse(global.localStorage.getItem(CLAVE) || 'null'); } catch (e) { return null; } };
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
  const PASOS = [
    { papel: PERSONA, quien: () => 'tú, como la persona que solicita', titulo: 'Crea tu cuenta', que: () => 'Llena «Crea tu cuenta» y presiona «Crear mi cuenta». Con «Llenar con datos ficticios» del menú de pruebas va más rápido.',
      pantalla: () => 'cuenta.html', sesion: 'ninguna',
      hecho: (st, datos) => {
        const s = APD.leeSesion();
        const p = s && s.id ? datos.solicitante.find((x) => x.id === s.id) : null;
        if (!p) return null;
        st.persona = p.id;
        return `${APD.nombreCompleto(p)} ya tiene cuenta.`;
      },
      haz: async () => {
        if (!global.APD_PRUEBAS) return 'Esta pantalla no tiene formulario.';
        await APD_PRUEBAS.llena();
        await hasta(() => $('[data-campo="foto"] .lista-arch li[data-estado="listo"]'));
        await envia();
        return (await hasta(() => $('[data-acuse]:not([hidden])'))) ? '' : 'No se pudo crear la cuenta: revisa el mensaje del formulario.';
      } },
    { papel: PERSONA, quien: nombreDe, titulo: 'Envía tu solicitud', que: () => 'Elige la acreditación de poda y derribo, carga los documentos y envía la solicitud.',
      pantalla: () => 'solicitud.html', sesion: 'persona',
      hecho: (st, datos) => {
        const p = datos.solicitante.find((x) => x.id === st.persona);
        const s = p ? APD.solicitudesDe(datos, p).find((x) => x.estado !== 'borrador' && x.estado !== 'cancelada') : null;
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
      que: (st) => `Revisa los documentos de ${st.folio || 'la solicitud'} uno por uno, elige «Validar con cita» y pon la fecha de la cita.`,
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
        pon('#cita_hora', '10:00');
        await envia();
        return (await hasta(() => $('#formulario[hidden]'))) ? '' : 'No se pudo registrar la revisión: revisa el mensaje del formulario.';
      } },
    { papel: PERSONA, quien: nombreDe, titulo: 'Mira tu cita y los datos de pago', que: () => 'En «Mis trámites», revisa la fecha y el lugar de la cita y la referencia para pagar.',
      pantalla: () => 'tramites.html', sesion: 'persona', vista: true, hecho: () => 'Viste tu cita y los datos de pago.' },
    { papel: 'Cotejo', quien: () => (global.APD_PERSONAL ? APD_PERSONAL.REVISORA.nombre : 'María Ejemplo Revisora'), titulo: 'Atiende la cita',
      que: (st, datos) => `La persona llega a su cita: confirma que es ${nombreDe(st, datos)}, que los originales son iguales, el pago y la factura.`,
      pantalla: (st) => `cotejo.html?folio=${encodeURIComponent(st.folio || '')}`, sesion: 'personal',
      fecha: () => Boolean($('[data-atender-simulada]') && $('[data-atender-simulada]').offsetParent !== null),
      hecho: (st, datos) => {
        const s = solicitudDe(st, datos);
        if (!s) return null;
        if (DESPUES_DE_COTEJO.includes(s.estado)) return 'Cotejo terminado: queda en espera de curso.';
        if (s.estado === 'concluida_sin_atender' || s.cotejo_pausa) return { otro: 'El cotejo tomó otro camino (pausa o inasistencia). Por ahora el recorrido sigue el camino normal: los caminos alternos llegan después.' };
        return null;
      },
      haz: async () => {
        if (!$('#formulario')) return 'Esta pantalla no tiene la cita.';
        const simulada = await hasta(() => $('[data-atender-simulada]:not([hidden])') || $('#formulario:not([hidden])'));
        if (simulada && simulada.matches('[data-atender-simulada]') && simulada.offsetParent !== null) simulada.click();
        if (!(await hasta(() => $('#formulario:not([hidden])')))) return 'La cita no se pudo abrir.';
        marca('input[name="se_presento"][value="si"]');
        marca('input[name="identidad"][value="misma"]');
        await espera(150);
        for (const art of document.querySelectorAll('article.doc-revision')) {
          alPasoDe(`input[name="coincide_${art.dataset.doc}"]`);
          await espera(60);
          marca(`input[name="coincide_${art.dataset.doc}"][value="si"]`);
        }
        alPaso('Pago y factura');
        await espera(150);
        marca('input[name="pago"][value="si"]');
        await espera(150);
        adjuntaPdf($('[data-campo="factura_pago"]'));
        await hasta(() => $('[data-campo="factura_pago"] .lista-arch li[data-estado="listo"]'));
        pon('#factura_rfc', 'XAXX010101000');
        pon('#factura_razon_social', 'PUBLICO EN GENERAL');
        pon('#factura_folio_fiscal', (global.crypto && crypto.randomUUID ? crypto.randomUUID() : '6F1C2D3E-4A5B-4C6D-8E7F-9A0B1C2D3E4F').toUpperCase());
        await envia();
        return (await hasta(() => $('#formulario[hidden]'))) ? '' : 'No se pudo registrar la cita: revisa el mensaje del formulario.';
      } },
    { papel: PERSONA, quien: nombreDe, titulo: 'Mira que estás en espera de curso', que: () => 'En «Mis trámites», revisa qué sigue después del cotejo.',
      pantalla: () => 'tramites.html', sesion: 'persona', vista: true, hecho: () => 'Viste que estás en espera de curso.' },
    // Próximamente (bloque 2)
    { papel: 'Grupos', titulo: 'Arma un grupo con ella', pronto: true },
    { papel: 'Capacitación', titulo: 'Asigna instructor y confirma el grupo', pronto: true },
    { papel: PERSONA, titulo: 'Mira tu grupo confirmado', pronto: true },
    { papel: 'Instructor', titulo: 'Captura la asistencia', pronto: true },
    { papel: 'Instructor', titulo: 'Pasa lista y abre el examen', pronto: true },
    { papel: 'Salón de cómputo', titulo: 'Presenta el examen', pronto: true },
    { papel: PERSONA, titulo: 'Mira tu resultado y recoge tu credencial', pronto: true },
    { papel: 'Público', titulo: 'Verifica la acreditación', pronto: true }
  ];
  const HECHOS = PASOS.filter((p) => !p.pronto).length;

  /* ── Moverse: cambia la sesión al papel del paso y abre su pantalla ── */
  function irAl(st, n, cambio) {
    const paso = PASOS[n - 1];
    st.paso = n;
    st.cambio = cambio ? n : null;
    st.auto = false;
    if (paso.sesion === 'persona' && st.persona) APD.guardaSesion({ id: st.persona });
    else if (paso.sesion !== 'persona') APD.cierraSesion();
    if (!escribe(st)) return false;
    location.href = paso.pantalla(st);
    return true;
  }
  function empieza() {
    APD.cierraSesion();
    try { sessionStorage.removeItem('apd.prueba.caso'); } catch (e) { /* sin almacenamiento */ }
    return irAl({ paso: 1, persona: null, folio: null, vistos: {}, inicio: new Date().toISOString() }, 1, true);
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
    const estado = el('p', { class: 'recorrido-estado', role: 'status' });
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
        el('span', {}, [document.createTextNode(p.titulo), el('small', { texto: `${p.papel}${i < k ? ' · hecho' : i === k ? ' · ahora' : p.pronto ? ' · próximamente' : ''}` })])])))]);
    const acciones = el('div', { class: 'recorrido-acciones' });
    int.append(
      el('div', { class: 'recorrido-fila' }, [el('p', { class: 'recorrido-paso', texto: `Recorrido del trámite · paso ${st.paso} de ${PASOS.length}` }),
        boton('Salir', termina, 'btn-enlace')]),
      progreso,
      el('p', { class: 'recorrido-papel' }, [document.createTextNode(`Eres: ${paso.papel} `), el('span', { texto: `· ${paso.quien(st, datos)}` })]),
      el('p', { class: 'recorrido-que' }, [el('strong', { texto: `${paso.titulo}. ` }), document.createTextNode(paso.que(st, datos))])
    );
    if (otro) int.append(el('p', { class: 'recorrido-simulado', texto: otro }));
    if (hecho) int.append(el('p', { class: 'recorrido-hecho', role: 'status' }, [el('span', { 'aria-hidden': 'true', texto: '✓' }), document.createTextNode(`Hecho. ${hecho}`)]));
    if (hecho && sig && !sig.pronto) {
      acciones.append(boton(`Siguiente paso: ${sig.titulo.toLocaleLowerCase('es-MX')} →`, () => { if (!irAl(st, st.paso + 1, sig.papel !== paso.papel)) estado.textContent = APD.textoNoGuardo('el recorrido'); }, 'btn btn-primario'));
    } else if (hecho && (!sig || sig.pronto)) {
      int.append(el('p', { class: 'recorrido-que', texto: `Llegaste al paso ${st.paso}. Los pasos ${st.paso + 1} a ${PASOS.length} (el grupo, el curso, el examen y la credencial) llegan en el siguiente bloque.` }));
      acciones.append(boton('Terminar el recorrido', termina, 'btn btn-primario'));
    } else if (!enSuPantalla(paso, st)) {
      acciones.append(boton(`Ir a la pantalla de este paso`, () => irAl(st, st.paso, false), 'btn btn-primario'));
    } else {
      if (paso.fecha && paso.fecha()) {
        int.append(el('p', { class: 'recorrido-simulado', texto: 'La cita es otro día y la fecha de la prueba no avanza: «Atender como si fuera ese día» la abre hoy.' }));
        acciones.append(boton('Atender como si fuera ese día', () => { const b = $('[data-atender-simulada]'); if (b) b.click(); }));
      }
      if (paso.haz) {
        acciones.append(boton('Hacerlo por mí', (e) => {
          const b = e.currentTarget;
          b.disabled = true;
          estado.textContent = 'Haciendo el paso…';
          Promise.resolve().then(paso.haz).then((m) => {
            if (m) { estado.textContent = m; b.disabled = false; return null; }
            estado.textContent = 'Listo.';
            return APD.cargar().then((d) => pinta(d));
          }, () => { estado.textContent = 'No se pudo hacer el paso en este navegador.'; b.disabled = false; });
        }, 'btn-enlace'));
      }
    }
    if (st.paso > 1 && !hecho) acciones.append(boton('Volver al paso anterior', () => irAl(st, st.paso - 1, PASOS[st.paso - 2].papel !== paso.papel), 'btn-enlace'));
    acciones.append(lista);
    int.append(acciones, estado);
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
      el('p', { class: 'menu-pruebas-ayuda', texto: st.paso === 1
        ? 'Vas a hacer todo el trámite con una sola persona ficticia, la que crees aquí. En cada paso la barra de arriba dice qué papel tienes y qué hacer.'
        : `El recorrido cambió la sesión al papel de este paso. Lo que hizo ${nombreDe(st, datos)} queda guardado en este navegador.` }),
      el('div', { class: 'recorrido-acciones' }, [continuar])
    ].filter(Boolean));
    continuar.addEventListener('click', () => d.close());
    d.addEventListener('close', () => { const s = lee(); if (s) { s.cambio = null; escribe(s); } });
    return d;
  }

  let actual = null;
  function pinta(datos) {
    const st = lee();
    if (!st || !PASOS[st.paso - 1] || PASOS[st.paso - 1].pronto) return;
    const nueva = barra(datos, st);
    if (actual && actual.isConnected) actual.replaceWith(nueva);
    else {
      const ubic = document.querySelector('.ubicacion-prueba');
      const franja = document.querySelector('.entorno-pruebas');
      if (ubic) ubic.replaceWith(nueva); else if (franja) franja.after(nueva);
    }
    actual = nueva;
  }
  function monta() {
    const st = lee();
    if (!st) return;
    APD.cargar().then((datos) => {
      pinta(datos);
      if (st.cambio === st.paso) { const d = avisoCambio(datos, st); document.body.append(d); d.showModal(); }
      // Lo que cambia en esta pestaña o en otra (un envío, un registro del personal) vuelve a leer y a pintar la barra
      let pendiente = 0;
      const repinta = () => { clearTimeout(pendiente); pendiente = setTimeout(() => APD.cargar().then(pinta).catch(() => {}), 200); };
      if (global.APD_ARCHIVOS_PRUEBA && APD_ARCHIVOS_PRUEBA.alCambiar) APD_ARCHIVOS_PRUEBA.alCambiar(repinta);
      // En esta misma pestaña no llega aviso: el acuse o el resultado que aparece (atributo hidden) es la señal
      new MutationObserver((cambios) => { if (cambios.some((c) => !(actual && actual.contains(c.target)))) repinta(); })
        .observe(document.body, { attributes: true, attributeFilter: ['hidden'], subtree: true });
    }).catch(() => { /* sin datos: sin barra */ });
  }

  global.APD_RECORRIDO = { activo: () => Boolean(lee()), paso: () => (lee() || {}).paso || 0, empieza, termina, total: PASOS.length, hechos: HECHOS, PASOS };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', monta); else monta();
}(window));
