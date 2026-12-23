/* =========================================================
   excepciones.js · Excepciones del trámite (auditoría C8, decisiones D1-D4 de Liber del 20/12/2026)

   Lo que pasa fuera del camino feliz, con su registro: cancelar la solicitud (la persona en «Mis trámites» hasta antes de
   su cotejo documental; el personal en «Consulta de trámites», siempre, con causa). Lo comparten «Mis trámites»
   (tramites.html, de tú) y «Consulta de trámites» (ventanilla.html, de usted).

   Confirmación escrita (Liber, 20/12/2026, «como GitHub al borrar»): sólo en lo que no se deshace (cancelar la
   solicitud: escribir CANCELAR). El botón queda marcado como no disponible (aria-disabled, que el núcleo del estándar ya
   respeta) hasta que la palabra coincide; enviar() lo comprueba otra vez, como lo hará la API. El Estándar de formularios todavía no la trae: se resuelve aquí y va como
   propuesta para su siguiente versión.

   En la versión de prueba cada excepción se guarda en este navegador («apd.tramite.excepciones», una lista por folio) y la
   mezcla la aplica con las reglas de la base (apd.solicitud_cambio). La pantalla vuelve a leer antes de guardar y
   comprueba después que se aplicó; si no, la retira y lo dice (nunca un éxito falso). En la etapa 3 lo guarda la API.
   ========================================================= */
(function (global) {
  'use strict';
  const A = global.APD_ARCHIVOS_PRUEBA;
  const CLAVE = A.CLAVES.excepciones;
  const uid = () => (global.crypto && global.crypto.randomUUID ? global.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

  function guarda(folio, evento) {
    const t = A.listaPorFolio(CLAVE);
    const r = Object.assign({ en: new Date().toISOString(), uid: uid() }, evento);
    t[folio] = (t[folio] || []).concat([r]);
    try { global.localStorage.setItem(CLAVE, JSON.stringify(t)); A.avisaCambio(); return r; } catch (e) { return null; }
  }
  function retira(folio, id) {
    const t = A.listaPorFolio(CLAVE);
    if (!t[folio]) return;
    t[folio] = t[folio].filter((x) => x.uid !== id);
    if (!t[folio].length) delete t[folio];
    try { global.localStorage.setItem(CLAVE, JSON.stringify(t)); } catch (e) { /* sin almacenamiento: la mezcla lo ignora */ }
  }
  /* Como la API: vuelve a leer (antes → motivo o null), guarda y comprueba (comprueba → motivo o null). Los motivos van sin
     punto final. Rechaza con { motivo } o { almacenamiento: true }. */
  function guardaComprobado({ folio, antes, evento, comprueba }) {
    return global.APD.cargar().then((d1) => {
      const m = antes ? antes(d1) : null;
      if (m) return Promise.reject({ motivo: m });
      const r = guarda(folio, evento(d1));
      if (!r) return Promise.reject({ almacenamiento: true });
      return global.APD.cargar().then((d2) => {
        const f = comprueba ? comprueba(d2, d1) : null;
        if (f) { retira(folio, r.uid); return Promise.reject({ motivo: f }); }
        return { datos: d2, evento: r };
      });
    });
  }

  /* Un formulario del estándar en un diálogo, con confirmación escrita si lleva palabra. enviar(datos) → Promise.
     textoPalabra: el error si se pulsa antes de escribirla (de tú o de usted, según la pantalla). */
  function dialogo(id, { palabra, textoPalabra, enviar, alAbrir }) {
    const dlg = document.getElementById(`dlg-${id}`);
    const form = document.getElementById(id);
    if (!dlg || !form) return null;
    const conf = form.querySelector('[name="confirmacion"]');
    const boton = form.querySelector('[data-accion="enviar"]');
    const listo = () => !palabra || String((conf && conf.value) || '').trim().toLocaleUpperCase('es-MX') === palabra;
    const marca = () => { if (palabra && boton) boton.setAttribute('aria-disabled', String(!listo())); };
    if (conf) conf.addEventListener('input', marca);
    const inst = global.FormKit.iniciar(form, {
      enviar(payload) {
        if (!listo()) return Promise.reject({ errores: [{ campo: 'confirmacion', mensaje: textoPalabra || `Escriba ${palabra} para confirmar.` }] });
        return enviar(payload.datos);
      },
      alFallar(err) {
        // El núcleo quita aria-disabled al terminar el envío: se vuelve a marcar según la palabra
        setTimeout(marca, 0);
        if (global.APD.muestraRechazo(err, form)) return;
        const a = form.querySelector('[data-estado-envio] .aviso-texto');
        if (err && err.mensaje && a) a.textContent = err.mensaje;
      }
    });
    dlg.addEventListener('close', () => {
      form.reset();
      for (const c of form.querySelectorAll('[data-campo]')) inst.ctx.limpia(c.dataset.campo);
      const a = form.querySelector('[data-estado-envio]');
      if (a) a.hidden = true;
      marca();
    });
    marca();
    return {
      dlg, form,
      abre(...args) { if (alAbrir) alAbrir(...args); marca(); global.APD.abreDialogo(dlg); }
    };
  }

  /* El motivo con que queda cerrada la solicitud: la causa (personal) o «Cancelada por la persona» y lo que eligió o escribió */
  const MOTIVO_PERSONA = { ya_no: 'Ya no la necesito.', curso: 'Me equivoqué de curso.' };
  const CAUSA_PERSONAL = { persona_pidio: 'La persona lo pidió', documento_falso: 'Documento falso o alterado (lineamientos, art. 31)', otra: 'Otra causa' };
  function motivoPersona(d) {
    const texto = d.motivo === 'otro' ? String(d.otro_motivo || '').trim() : MOTIVO_PERSONA[d.motivo] || '';
    return texto ? `Cancelada por la persona: ${texto}` : '';
  }
  const motivoPersonal = (d) => `${CAUSA_PERSONAL[d.causa] || 'Otra causa'}: ${String(d.motivo || '').trim()}`;
  /* ¿Ya pasó su cotejo documental? Entonces ya presentó su pago (art. 53: el pago ampara esa solicitud) */
  const yaPago = (s) => !global.APD.CANCELA_PERSONA.includes(s.estado);

  global.APD_EXCEPCIONES = { guarda, retira, guardaComprobado, dialogo, motivoPersona, motivoPersonal, yaPago, CAUSA_PERSONAL };
}(typeof window !== 'undefined' ? window : globalThis));
