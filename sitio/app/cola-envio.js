/* =========================================================
   cola-envio.js · Lo que el personal marca en el Vivero cuando se va el internet (P218; decisión de Liber del 29/12/2026)

   Resisten un corte, con la página ya abierta: la asistencia y el pase de lista (se guardan en este equipo y se envían solos
   al volver la conexión) y la cita de cotejo documental (se recupera donde iba; app/cotejo.js). Abrir una pantalla sin internet no
   se puede todavía: queda para el SIA. Por eso, sin conexión, un enlace que saldría de la pantalla se detiene y se dice.

   Cada envío lleva: uid (si llega dos veces, cuenta una), tipo, clave (lo último que se marca de lo mismo sustituye a lo
   anterior), por (la cuenta; sólo se envía con esa misma), en (la hora en que se marcó, no la del envío) y evento. No guarda
   nombres ni fotografías: sólo identificadores y folios. Un envío que el sistema no acepta no se borra: se dice por qué.

   En la etapa 3, ENVIA llama a la API (docs/CONTRATO-API.md, sección 1, «Lo que llega tarde»); lo demás se queda igual.
   ========================================================= */
(function (global) {
  'use strict';
  const CLAVE = 'apd.cola';
  const SIN_RED = 'apd.prueba.sin_red'; // sólo la prueba: esta pestaña «sin conexión» (menú de pruebas, «En esta pantalla»)
  const REINTENTO = 30000;
  const { el } = APD;
  const perfil = () => APD_PERSONAL.perfilQueLleva();
  const usuario = () => APD_PERSONAL.quienEs(perfil()).usuario;

  const sinRedDePrueba = () => { try { return global.sessionStorage.getItem(SIN_RED) === '1'; } catch (e) { return false; } };
  const hayRed = () => global.navigator.onLine !== false && !sinRedDePrueba();
  /* No hubo respuesta: no se sabe si llegó. Un rechazo con su motivo sí es una respuesta */
  const sinRespuesta = (e) => Boolean(e) && (e.sinRespuesta || e.message === 'plazo' || e instanceof TypeError);

  /* ----- El almacén ----- */
  function lee() {
    try { const l = JSON.parse(global.localStorage.getItem(CLAVE)); return Array.isArray(l) ? l.filter((i) => i && i.uid && i.evento && i.en) : []; } catch (e) { return []; }
  }
  function escribe(l) {
    try { if (l.length) global.localStorage.setItem(CLAVE, JSON.stringify(l)); else global.localStorage.removeItem(CLAVE); return true; } catch (e) { return false; }
  }
  const mios = (estado) => lee().filter((i) => i.por === usuario() && (!estado || i.estado === estado));
  const pendiente = (clave) => mios('espera').find((i) => i.clave === clave) || null;
  const quita = (uid) => escribe(lee().filter((i) => i.uid !== uid));
  const quitaClave = (clave) => { const hecho = escribe(lee().filter((i) => !(i.clave === clave && i.por === usuario()))); pinta(); return hecho; };

  /* ----- A dónde va cada tipo. Resuelve con lo que quedó o rechaza con { noProcede, motivo } si ya no procede ----- */
  const no = (motivo) => Promise.reject(Object.assign(new Error(motivo), { noProcede: true, motivo }));
  const grupoDe = (datos, i) => {
    const g = datos.grupo.find((x) => x.id === i.evento.grupo_id);
    if (!g || g.estado !== 'en_curso') return { motivo: 'el curso ya no está en marcha' };
    return g.instructor === i.por || i.perfil === 'administracion' ? { g } : { motivo: 'el grupo ahora lo lleva otra persona' };
  };
  /* La última asistencia guardada de ese día, para no poner encima algo que se marcó antes */
  const ultimaDelDia = (grupoId, dia) => APD_ARCHIVOS_PRUEBA.eventosGrupos().filter((e) => e.tipo === 'asistencia' && e.grupo_id === grupoId && e.dia === dia).sort((a, b) => String(a.en).localeCompare(String(b.en))).pop() || null;
  /* Dos personas a la vez (auditoría 2026-12-29, E3-03): lo que otra guardó después de que ésta abrió la página (evento.vio, lo que
     vio de cada quien) y que esta lista cambiaría. [inscripcion_id]; en el SIA lo compara la API y contesta 409 */
  function encimaria(datos, e) {
    if (!e.vio) return [];
    return Object.keys(e.lista).filter((id) => {
      const a = datos.asistencia.find((r) => r.inscripcion_id === id && r.dia === e.dia);
      const hay = a ? a.asistio : null;
      return hay !== e.vio[id] && hay !== e.lista[id];
    });
  }
  const quienGuardo = (e) => (e.por === usuario() ? 'usted, en otra ventana,' : APD_PERSONAL.nombreDeCuenta(e.por));
  const ENVIA = {
    asistencia(i) {
      return APD.cargarAparte().then((datos) => {
        if (APD_ARCHIVOS_PRUEBA.eventosGrupos().some((e) => e.uid === i.uid)) return {};
        const { motivo } = grupoDe(datos, i);
        if (motivo) return no(motivo);
        const otra = ultimaDelDia(i.evento.grupo_id, i.evento.dia);
        if (otra && otra.en > i.en) return no(`esa asistencia se guardó otra vez a las ${APD.hora(otra.en)}; se conservó la más reciente`);
        const distintas = encimaria(datos, i.evento);
        if (distintas.length) {
          return Promise.reject(Object.assign(new Error('conflicto'), { noProcede: true, conflicto: { otra, distintas, datos },
            motivo: `${otra ? `${quienGuardo(otra)} ya la había guardado a las ${APD.hora(otra.en)}` : 'esa asistencia ya había cambiado'}, con ${APD.plural(distintas.length, 'respuesta distinta', 'respuestas distintas')}; se conservó la que estaba` }));
        }
        return APD_PERSONAL.guardaGrupo(Object.assign({}, i.evento, { uid: i.uid, en: i.en, por: i.por }));
      });
    },
    pase(i) {
      const G = global.APD_EXAMEN_GRUPO;
      return APD.cargarAparte().then((datos) => {
        const { g, motivo } = grupoDe(datos, i);
        if (motivo) return no(motivo);
        const f = G.personas(datos, g).find((x) => x.inscripcion.id === i.evento.inscripcion_id);
        if (!f) return no('la persona ya no está en el grupo');
        if (f.examen) return no('ya tiene su calificación');
        if (!f.puede) return no('no tiene derecho a examen');
        const ya = global.APD_EXAMEN_API.lista()[f.inscripcion.id];
        if (ya && ya.en > i.en && ya.presente !== i.evento.presente) return no(`se marcó «${ya.presente ? 'Presente' : 'No llegó'}» a las ${APD.hora(ya.en)}; se conservó lo más reciente`);
        // Un «No llegó» que llega tarde no quita a quien ya empezó su examen; si no ha empezado, su código deja de servir
        const reg = !i.evento.presente && global.APD_EXAMEN_API.delGrupo(g.id).find((r) => r.inscripcion_id === f.inscripcion.id && !r.reemplazado_por && !r.anulado);
        if (reg && reg.situacion !== 'sin_empezar') return no('ya empezó su examen; se conservó «Presente»');
        return (reg ? G.deshacerLista(f, i.por) : Promise.resolve()).then(() => G.pasarLista(datos, g, f, i.evento.presente, i.por, i.en));
      });
    }
  };

  /* ----- Guardar: directo si hay conexión; si no hay o se corta a la mitad, en este equipo -----
     { tipo, clave, titulo, evento } → { espera, hecho }. Rechaza si no se pudo guardar en ningún lado. */
  function guarda(que) {
    const item = Object.assign({ uid: global.crypto && global.crypto.randomUUID ? global.crypto.randomUUID() : `${Date.now()}-${Math.random()}`, en: new Date().toISOString(), por: usuario(), perfil: perfil(), estado: 'espera' }, que);
    const enEsteEquipo = () => {
      if (!escribe(lee().filter((i) => !(i.clave === item.clave && i.por === item.por)).concat([item]))) return Promise.reject(new Error('almacenamiento'));
      pinta();
      return Promise.resolve({ espera: true });
    };
    if (!hayRed()) return enEsteEquipo();
    return ENVIA[item.tipo](item).then((hecho) => { if (lee().some((i) => i.clave === item.clave)) quitaClave(item.clave); return { espera: false, hecho }; },
      (e) => (sinRespuesta(e) ? enEsteEquipo() : Promise.reject(e)));
  }

  /* ----- Enviar lo que espera, en orden. Avisa con «apd:cola» en document: { enviados, rechazados } ----- */
  let enCurso = null;
  // Dos pestañas abiertas no envían lo mismo a la vez
  const deUnaEnUna = (hace) => (global.navigator.locks ? global.navigator.locks.request('apd.cola', hace) : hace());
  function envia() {
    if (enCurso) return enCurso;
    // Sólo desde las pantallas que muestran el aviso (las de la persona instructora)
    if (!caja || !hayRed() || !mios('espera').length) return Promise.resolve({ enviados: [], rechazados: [] });
    enCurso = deUnaEnUna(async () => {
      const enviados = [], rechazados = [];
      for (const i of mios('espera')) {
        try { await ENVIA[i.tipo](i); quita(i.uid); enviados.push(i); } catch (e) {
          if (!e || !e.noProcede) break; // sin respuesta o sin almacenamiento: sigue en espera
          escribe(lee().map((x) => (x.uid === i.uid ? Object.assign({}, x, { estado: 'rechazado', motivo: e.motivo }) : x)));
          rechazados.push(i);
        }
      }
      return { enviados, rechazados };
    }).then((r) => {
      enCurso = null;
      if (r.enviados.length) ultimos = r.enviados;
      pinta();
      if (r.enviados.length || r.rechazados.length) document.dispatchEvent(new CustomEvent('apd:cola', { detail: r }));
      return r;
    }, () => { enCurso = null; pinta(); return { enviados: [], rechazados: [] }; });
    return enCurso;
  }

  /* ----- El aviso: qué espera, qué se envió y qué no se aceptó. Va en [data-cola] y se queda mientras haga falta ----- */
  let caja = null;
  let ultimos = [];
  let firma = '';
  /* Las personas de un mismo pase de lista van en un renglón */
  function renglones(items) {
    const r = new Map();
    for (const i of items) { const x = r.get(i.titulo) || { titulo: i.titulo, n: 0, en: i.en, tipo: i.tipo }; x.n += 1; if (i.en < x.en) x.en = i.en; r.set(i.titulo, x); }
    return [...r.values()].map((x) => `${x.titulo}${x.tipo === 'pase' ? `: ${APD.plural(x.n, 'persona', 'personas')}, desde las` : ', marcada a las'} ${APD.hora(x.en)}`);
  }
  const listado = (textos) => el('ul', { class: 'cola-lista' }, textos.map((texto) => el('li', { texto })));
  function bloque(clave, op) {
    const lugar = el('div', { 'data-cola-aviso': clave });
    caja.append(lugar);
    // Aparece mientras se trabaja: se anuncia, sin mover la página ni el cursor
    const a = APD.avisoQuieto(lugar, op);
    if (op.quitar) {
      const x = el('button', { type: 'button', class: 'btn-icono aviso-quitar', 'aria-label': FormKit.config.mensajes.avisoQuitar }, [APD.icono('cerrar')]);
      x.addEventListener('click', () => { op.quitar(); pinta(); });
      a.append(x);
    }
    return a;
  }
  function pinta() {
    if (!caja) return;
    const espera = mios('espera'), rechazados = mios('rechazado'), red = hayRed();
    const nueva = JSON.stringify([espera.map((i) => i.uid), rechazados.map((i) => i.uid), ultimos.map((i) => i.uid), red]);
    if (nueva === firma) return;
    firma = nueva;
    const teniaFoco = caja.contains(document.activeElement);
    caja.replaceChildren();
    caja.hidden = !espera.length && !rechazados.length && !ultimos.length;
    if (rechazados.length) {
      bloque('rechazado', { tono: 'bloqueo', titulo: `${rechazados.length === 1 ? 'No se guardó 1 registro hecho' : `No se guardaron ${rechazados.length} registros hechos`} sin conexión`,
        texto: listado(rechazados.map((i) => `${i.titulo}${i.quien ? `, ${i.quien}` : ''}, ${APD.hora(i.en)}: ${i.motivo}.`)), quitar: () => { for (const i of rechazados) quita(i.uid); } });
    }
    if (espera.length) {
      const enviar = red ? el('button', { type: 'button', class: 'btn btn-secundario', 'data-cola-enviar': '', texto: 'Enviar ahora' }) : null;
      if (enviar) enviar.addEventListener('click', () => { envia().then((r) => { if (!r.enviados.length && !r.rechazados.length) FormKit.anuncia('Todavía no se pudo enviar. Se sigue intentando.'); }); });
      bloque('espera', { tono: 'advertencia', titulo: 'Guardado en este equipo, sin enviar', texto: [listado(renglones(espera)),
        el('p', { texto: red ? 'Se sigue intentando.' : 'Se envía solo al volver la conexión. No cierre esta pantalla: sin internet no se puede volver a abrir.' }), enviar].filter(Boolean) });
    }
    if (ultimos.length) bloque('enviado', { tono: 'ok', titulo: 'Se envió lo que guardó sin conexión', texto: listado(renglones(ultimos)), quitar: () => { ultimos = []; } });
    if (teniaFoco) { caja.tabIndex = -1; caja.focus({ preventScroll: true }); }
  }
  /* Lleva la pantalla y el foco al aviso, cuando responde a «Guardar» */
  function enfoca() { if (!caja || caja.hidden) return; caja.tabIndex = -1; caja.focus({ preventScroll: true }); caja.scrollIntoView({ block: 'center' }); }
  function muestra(lugar) { caja = lugar; firma = ''; pinta(); }

  /* ----- Sin conexión, salir de la pantalla la pierde: el navegador no puede abrir otra ni volver a ésta ----- */
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a || hayRed() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || a.target === '_blank' || a.hasAttribute('download') || a.closest('[data-menu-de-pruebas]')) return;
    const u = new URL(a.href, document.baseURI);
    if (!/^https?:$/.test(u.protocol) || (u.hash && u.href.split('#')[0] === global.location.href.split('#')[0])) return;
    e.preventDefault();
    const A = global.APD_AVISOS;
    A.ventana('sin-salida', { titulo: 'Sin conexión no se puede abrir otra pantalla', cuerpo: [el('p', { texto: 'Siga en ésta: si sale, no podrá volver a abrirla hasta que haya internet.' })], hacer: [['Seguir aquí', () => A.cierraVentana()]], cierra: () => A.cierraVentana() });
  }, true);

  // Primero se envía; después se pregunta por la sesión, que pudo vencer durante el corte (app/acceso.config.js)
  global.addEventListener('online', () => { firma = ''; pinta(); envia().then(() => { if (global.APD_SESION) global.APD_SESION.pregunta(); }); });
  global.addEventListener('offline', () => { firma = ''; pinta(); if (global.APD_SESION) global.APD_SESION.pregunta(); });
  global.addEventListener('storage', (e) => { if (e.key === CLAVE) pinta(); });
  setInterval(() => { envia(); }, REINTENTO);

  /* ----- Menú de pruebas: quitar y volver la conexión de esta pestaña; al recargar sigue como estaba ----- */
  function conexionDePrueba(hay) {
    try { if (hay) global.sessionStorage.removeItem(SIN_RED); else global.sessionStorage.setItem(SIN_RED, '1'); } catch (e) { return false; }
    global.dispatchEvent(new Event(hay ? 'online' : 'offline'));
    return true;
  }
  const accionesDePrueba = () => [sinRedDePrueba()
    ? ['Volver la conexión', () => { conexionDePrueba(true); return 'Volvió la conexión.'; }]
    : ['Quitar la conexión', () => { conexionDePrueba(false); return 'Esta pestaña se quedó sin conexión. Siga trabajando y después vuelva a ponerla aquí mismo.'; }]];
  if (sinRedDePrueba()) APD.cargarAparte().then(() => setTimeout(() => { if (sinRedDePrueba()) global.dispatchEvent(new Event('offline')); }, 400)).catch(() => { /* la pantalla lo dice */ });

  global.APD_COLA = { hayRed, guarda, envia, pendiente, quitaClave, ultimaDelDia, muestra, enfoca, accionesDePrueba, mios, quienGuardo };
}(window));
