/* =========================================================
   archivos-prueba.js · Lo que se registra en la versión de prueba, guardado en este navegador
   (decisiones 2026-10-16, 2026-10-17 y 2026-10-18)

   Para recorrer el trámite completo sin servidor, todo lo que se hace en la prueba queda guardado en ESTE navegador
   y sobrevive a recargar, abrir otra pestaña o cerrar el navegador:
     · cuentas creadas (IndexedDB «cuentas», por CURP), con la contraseña sólo como resumen SHA-256;
     · fotografías de perfil (IndexedDB «fotos», por CURP);
     · solicitudes enviadas y cada uno de sus reenvíos (IndexedDB «solicitudes», con la lista de envíos) y todos sus
       documentos, sin sustituir las cargas anteriores (IndexedDB «documentos»): lo del envío, la corrección de una
       cita en pausa y la factura que carga facturación;
     · cambios hechos en «Mi perfil» (localStorage «apd.perfiles»);
     · revisiones del personal («apd.personal.revisiones») y citas de cotejo atendidas («apd.personal.cotejos»);
     · grupos, sus cambios y la asistencia («apd.personal.grupos», una lista de eventos en orden);
     · el pase de lista del día del examen («apd.examen.lista») y los exámenes en línea («apd.examen.c.<código>»,
       app/examen-servidor.js): la calificación llega a la solicitud como la llevaría la base (apd.examen);
     · el material de estudio que sube el personal (IndexedDB «material»);
     · las excepciones del trámite («apd.tramite.excepciones», una lista por folio; auditoría C8, 20/12/2026): la
       cancelación de una solicitud por la persona o por el personal;
     · la cancelación de acreditaciones y la reposición de credenciales («apd.acreditaciones», una lista de eventos en orden;
       el acta de la reposición, en IndexedDB «documentos» con el folio «reposicion:<número>»; sesión del 23/10/2026).
   APD.cargar() los suma a los datos ficticios con mezcla() y mezclaMaterial(), así que todas las pantallas —«Mis
   trámites», «Mi perfil», la bandeja, las citas, los grupos, la asistencia, el examen y el material— ven lo mismo.
   Lo que la base rechazaría, aquí no cambia nada: la mezcla aplica a cada evento las reglas de la base en el momento en
   que pasó (transiciones de la solicitud y de la cita, una solicitud activa por persona y tipo, folio de solicitud y de
   grupo únicos, expediente consecutivo, folio fiscal único; auditoría «intentar romperlo», bloque 2), así que dos
   pestañas o dos personas a la vez quedan como las dejaría la base. Las pantallas vuelven a leer antes de guardar y
   comprueban después que su cambio se aplicó: si no, lo retiran y lo dicen (nunca un éxito falso). Nada sale de la computadora; «Empezar de
   cero» (menú de pruebas) lo quita, y se borra solo a los 7 días sin usar la prueba (caduca). Otro navegador u otro
   equipo no lo ven.

   En la etapa 3 este archivo se quita: todo lo guarda y lo entrega la API.
   ========================================================= */
(function (global) {
  'use strict';
  const BASE = 'apd-prueba';
  const DOCS = 'documentos';
  const SOLS = 'solicitudes';
  const FOTOS = 'fotos';
  const CUENTAS = 'cuentas';
  const MATERIAL = 'material';
  /* Las claves de localStorage de la prueba, en un solo lugar (auditoría 2026-10-18, A 6.1). El servidor simulado del
     examen (app/examen-servidor.js) usa las mismas para los códigos y el pase de lista. */
  const CLAVES = {
    sesion: 'apd.sesion',
    perfiles: 'apd.perfiles',
    revisiones: 'apd.personal.revisiones',
    cotejos: 'apd.personal.cotejos',
    // Facturas que carga el perfil de facturación después de la cita (decisión D5 de Liber, 13/12/2026)
    facturas: 'apd.personal.facturas',
    // Excepciones del trámite (auditoría C8, 20/12/2026): cancelar la solicitud, reprogramar la cita, reabrir y desbloquear
    excepciones: 'apd.tramite.excepciones',
    // «Corregir un dato» (bloque 2, 21/12/2026): nombre y CURP que corrige el personal, una lista en orden
    correcciones: 'apd.tramite.correcciones',
    grupos: 'apd.personal.grupos',
    acreditaciones: 'apd.acreditaciones',
    configuracion: 'apd.personal.configuracion',
    lista: 'apd.examen.lista',
    examen: 'apd.examen.c.',
    latido: 'apd.examen.latido.',
    ultimoUso: 'apd.prueba.ultimo_uso',
    inicio: 'apd.prueba.inicio'
  };
  /* Lo que anota la sesión (cuándo se usó y si se cerró sola; app/apd.js) y el aviso de mantenimiento (errores-y-avisos/avisos.js): no son
     datos de la prueba, y cambian a cada rato sin que haya nada que volver a leer */
  const DE_LA_SESION = /^apd\.(uso|sesion\.fin|mantenimiento)/;
  let abierta = null;

  /* ----- Aviso de que algo cambió en lo guardado (auditoría «intentar romperlo», F2 B1) -----
     localStorage avisa solo a las otras pestañas (evento storage); IndexedDB no. Cada escritura en IndexedDB de la prueba
     lo dice por un canal del mismo origen, y alCambiar(fn) junta las dos señales y la vuelta a la pestaña (foco), para
     que una pantalla abierta (la agenda de citas, el cotejo que se retoma) vuelva a leer lo de ahora. En la etapa 3 la
     pantalla consulta la API al volver el foco o cada minuto. */
  let canal = null;
  try { canal = typeof global.BroadcastChannel === 'function' ? new global.BroadcastChannel('apd-prueba') : null; } catch (e) { canal = null; }
  function avisaCambio() { try { if (canal) canal.postMessage('cambio'); } catch (e) { /* sin canal: queda el foco */ } }
  const despuesDe = (promesa) => promesa.then((r) => { avisaCambio(); return r; });
  function alCambiar(fn) {
    let t = 0;
    const programa = () => { clearTimeout(t); t = setTimeout(fn, 150); };
    if (canal) canal.addEventListener('message', programa);
    global.addEventListener('storage', (e) => {
      if (!e.key || (e.key.startsWith('apd.') && !e.key.startsWith(CLAVES.latido) && e.key !== CLAVES.ultimoUso && !DE_LA_SESION.test(e.key))) programa();
    });
    global.addEventListener('focus', programa);
    global.document.addEventListener('visibilitychange', () => { if (global.document.visibilityState === 'visible') programa(); });
  }

  /* Las preguntas del banco ficticio vigente (datos/examen-ficticio.js), sin la clave de respuestas: un examen guardado con
     otro banco (preguntas que ya no existen) se ignora en la mezcla igual que en el servidor simulado del examen, también
     en las pantallas que no cargan el banco (auditoría «intentar romperlo», F4 M5). probar-examen comprueba que esta
     lista sea la del banco. */
  const PREGUNTAS_BANCO = ['F01', 'F02', 'F03', 'F04', 'F05', 'F06', 'F07', 'F08', 'F09', 'F10'];
  const preguntasBanco = () => (global.APD_EXAMEN_BANCO && Array.isArray(global.APD_EXAMEN_BANCO.reactivos)
    ? global.APD_EXAMEN_BANCO.reactivos.map((r) => r.clave) : PREGUNTAS_BANCO);
  const delBanco = (r) => Array.isArray(r.preguntas) && r.preguntas.length > 0 && r.preguntas.every((k) => preguntasBanco().includes(k));

  function abre() {
    if (abierta) return abierta;
    abierta = new Promise((ok, mal) => {
      let r;
      try { r = global.indexedDB.open(BASE, 4); } catch (e) { mal(e); return; }
      r.onupgradeneeded = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains(DOCS)) db.createObjectStore(DOCS, { keyPath: 'clave' }).createIndex('folio', 'folio');
        if (!db.objectStoreNames.contains(SOLS)) db.createObjectStore(SOLS, { keyPath: 'folio' });
        if (!db.objectStoreNames.contains(FOTOS)) db.createObjectStore(FOTOS, { keyPath: 'curp' });
        if (!db.objectStoreNames.contains(CUENTAS)) db.createObjectStore(CUENTAS, { keyPath: 'curp' });
        if (!db.objectStoreNames.contains(MATERIAL)) db.createObjectStore(MATERIAL, { keyPath: 'id' });
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => mal(r.error);
    });
    return abierta;
  }
  function tx(almacen, modo, accion) {
    return abre().then((db) => new Promise((ok, mal) => {
      const t = db.transaction(almacen, modo);
      const res = accion(t.objectStore(almacen));
      t.oncomplete = () => ok(res && 'result' in res ? res.result : undefined);
      t.onerror = () => mal(t.error);
      t.onabort = () => mal(t.error);
    }));
  }
  /* Lee un registro y escribe el que resulte, en la misma transacción. Si nuevo() lanza un error (el registro ya no admite
     el cambio), la transacción se deshace y la promesa se rechaza con ese error: no se guarda nada. nuevo() puede
     devolver null para borrar el registro. */
  function cambia(almacen, llave, nuevo) {
    return abre().then((db) => new Promise((ok, mal) => {
      const t = db.transaction(almacen, 'readwrite');
      const s = t.objectStore(almacen);
      const g = s.get(llave);
      let error = null;
      g.onsuccess = () => {
        try {
          const n = nuevo(g.result || null);
          if (n === null) s.delete(llave); else s.put(n);
        } catch (e) { error = e; t.abort(); }
      };
      t.oncomplete = () => ok();
      t.onerror = () => mal(error || t.error);
      t.onabort = () => mal(error || t.error);
    }));
  }

  /* ----- Registros dañados (auditoría «intentar romperlo», F4 A6) -----
     Un solo registro sin forma (null, sin su persona, sin su hora) hacía que la mezcla fallara entera y todas las pantallas
     vieran sólo los ficticios. Ahora la mezcla salta lo que no tiene forma de registro y aplica cada folio y cada evento de
     grupo por su cuenta: si uno no se puede aplicar, se deja como estaba antes de él y siguen los demás. Cuántos se
     ignoraron en la última lectura lo dice ignorados(); el menú de pruebas lo avisa una vez por pantalla («Empezar de
     cero» los quita). La base no admite registros así: en la etapa 3 no aplica. */
  const esObjeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  const conTexto = (x, k) => esObjeto(x) && typeof x[k] === 'string' && x[k] !== '';
  let ultimosIgnorados = 0;
  function ignorados() { return ultimosIgnorados; }

  /* ----- localStorage de la prueba ----- */
  const leeLs = (clave, vacio) => { try { const v = JSON.parse(global.localStorage.getItem(clave) || 'null'); return v === null ? vacio : v; } catch (e) { return vacio; } };
  /* Revisiones y citas atendidas: una lista por folio. Lo guardado antes de 0.27 era un registro por folio: lista de uno. */
  const comoLista = (t) => Object.fromEntries(Object.entries(esObjeto(t) ? t : {}).map(([f, v]) => [f, Array.isArray(v) ? v : [v]]));
  const listaPorFolio = (clave) => comoLista(leeLs(clave, {}));
  const eventosGrupos = () => { const v = leeLs(CLAVES.grupos, []); return Array.isArray(v) ? v : []; };
  const eventosAcreditaciones = () => { const v = leeLs(CLAVES.acreditaciones, []); return Array.isArray(v) ? v : []; };
  /* ----- «Corregir un dato» (bloque 2, 21/12/2026) -----
     { dato: 'nombre'|'curp', solicitante_id, nombre, primer_apellido, segundo_apellido | curp, motivo, pedida_en, perfil, por,
     en, uid }, en orden. Como la base (apd.solicitante_cambio y apd.anotar_correccion): sólo el personal con
     perfiles_corrigen_datos, con motivo de 10 caracteres o más y dónde lo pidió; la CURP válida y sin otra cuenta. El correo
     (P242): { dato: 'correo', correo, antes, identidad }, de una cuenta activa, con la persona presente e identificada. */
  const eventosCorreccion = () => { const v = leeLs(CLAVES.correcciones, []); return Array.isArray(v) ? v : []; };
  function guardaCorreccion(e) {
    const ev = Object.assign({ en: new Date().toISOString(), uid: `${Date.now()}-${Math.random().toString(36).slice(2)}` }, e);
    try { global.localStorage.setItem(CLAVES.correcciones, JSON.stringify(eventosCorreccion().concat([ev]))); avisaCambio(); return ev; } catch (x) { return null; }
  }
  function retiraCorreccion(uid) {
    try { global.localStorage.setItem(CLAVES.correcciones, JSON.stringify(eventosCorreccion().filter((x) => !esObjeto(x) || x.uid !== uid))); } catch (x) { /* sin almacenamiento */ }
  }
  /* Al cambiar el correo se cierra la sesión de esa cuenta (como la base) y deja de valer el código que se había mandado al
     correo anterior (lo hará el servidor) */
  function cierraPorCorreo(p) {
    const sesion = leeLs(CLAVES.sesion, null);
    if (esObjeto(sesion) && sesion.id === p.id) global.APD.cierraSesion();
    const pedido = leeLs('apd.recuperar', null);
    try { if (esObjeto(pedido) && pedido.curp === p.curp) global.localStorage.removeItem('apd.recuperar'); } catch (x) { /* sin almacenamiento */ }
  }
  /* Un evento de cancelación o de reposición (P120, P140), con su hora real «en». Devuelve el evento guardado, o null si el
     navegador no lo permitió (la pantalla lo dice, bloque 3) */
  function guardaEventoAcreditacion(e) {
    const ev = Object.assign({ en: new Date().toISOString() }, e);
    try { global.localStorage.setItem(CLAVES.acreditaciones, JSON.stringify(eventosAcreditaciones().concat([ev]))); return ev; } catch (x) { return null; }
  }
  /* Retira un evento que la base no habría aplicado (se reconoce por su hora real «en») */
  function retiraEventoAcreditacion(en) {
    try { global.localStorage.setItem(CLAVES.acreditaciones, JSON.stringify(eventosAcreditaciones().filter((x) => !esObjeto(x) || x.en !== en))); } catch (x) { /* sin almacenamiento */ }
  }
  /* ----- Configuración (bloque 3, 13/12/2026) -----
     Cambios de un parámetro ({ tipo: 'parametro', clave, valor, motivo, fundamento, perfil, por, en }) y del calendario
     de días inhábiles ({ tipo: 'dia_inhabil', fecha, motivo, fundamento, activo, perfil, por, en }), en orden. Como la
     falla_sistema: una falla del sistema (P277), con lo que la base pondría: limite_nuevo y las ampliadas (id y observada_en). Como la
     base (apd.parametro_cambio, apd.dia_inhabil_cambio, apd.falla_sistema_alta, apd.reduccion_cuota_cambio): el que no cumple la regla no se aplica. */
  const eventosConfiguracion = () => { const v = leeLs(CLAVES.configuracion, []); return Array.isArray(v) ? v : []; };
  function guardaEventoConfiguracion(e) {
    const ev = Object.assign({ en: new Date().toISOString() }, e);
    try { global.localStorage.setItem(CLAVES.configuracion, JSON.stringify(eventosConfiguracion().concat([ev]))); avisaCambio(); return ev; } catch (x) { return null; }
  }
  function retiraEventoConfiguracion(en) {
    try { global.localStorage.setItem(CLAVES.configuracion, JSON.stringify(eventosConfiguracion().filter((x) => !esObjeto(x) || x.en !== en))); } catch (x) { /* sin almacenamiento */ }
  }
  /* Los datos con la configuración de esta prueba aplicada, y su historial (configuracion_historial: lo que en el SIA lee
     la API de la bitácora, accion cambio_parametro y dia_inhabil) */
  function conConfiguracion(datos) {
    const eventos = eventosConfiguracion().filter((e) => esObjeto(e) && conTexto(e, 'tipo') && conTexto(e, 'en'));
    const historial = [];
    if (!eventos.length) return Object.assign({}, datos, { configuracion_historial: historial });
    const d = Object.assign({}, datos, { parametro: (datos.parametro || []).map((p) => Object.assign({}, p)), dia_inhabil: (datos.dia_inhabil || []).map((x) => Object.assign({}, x)),
      falla_sistema: (datos.falla_sistema || []).slice(), reduccion_cuota: (datos.reduccion_cuota || []).map((r) => Object.assign({}, r)), ampliacion_correccion: (datos.ampliacion_correccion || []).slice(),
      curso: (datos.curso || []).map((c) => Object.assign({}, c)), organizacion: (datos.organizacion || []).map((o) => Object.assign({}, o)),
      carrera: (datos.carrera || []).map((c) => Object.assign({}, c)), catalogo_alias: (datos.catalogo_alias || []).map((a) => Object.assign({}, a)) });
    const APDg = global.APD;
    for (const e of eventos) {
      const motivo = String(e.motivo || '').trim();
      const fundamento = String(e.fundamento || '').trim();
      if (e.tipo === 'parametro') {
        const p = d.parametro.find((x) => x.clave === e.clave);
        const valor = String(e.valor == null ? '' : e.valor);
        if (!p || p.valor === valor || APDg.puedeCambiar(p, e.perfil) || !motivo || (p.nivel === 'B' && !fundamento) || APDg.problemaDeValor(d, p, valor)) continue;
        historial.push({ entidad: 'parametro', id: p.clave, antes: p.valor, despues: valor, motivo, fundamento, por: e.por || '', en: e.en });
        Object.assign(p, { valor, actualizado_en: e.en, actualizado_por: e.por || '' });
      } else if (e.tipo === 'curso_cupo') {
        // Los cupos de un curso (bloque 5, nivel B), como apd.curso_cambio y curso_cupo_ck: administración, motivo,
        // fundamento y 1 ≤ mínimo ≤ máximo. Los grupos ya creados conservan su cupo (lo copiaron al crearse)
        const c = d.curso.find((x) => x.tipo_acreditacion === e.tipo_acreditacion && x.modalidad === e.modalidad);
        const min = Number(e.cupo_minimo);
        const max = Number(e.cupo_maximo);
        if (!c || e.perfil !== 'administracion' || !motivo || !fundamento || !Number.isInteger(min) || !Number.isInteger(max) || min < 1 || min > max || max > 999) continue;
        if (c.cupo_minimo === min && c.cupo_maximo === max) continue;
        historial.push({ entidad: 'curso', id: `${c.tipo_acreditacion}/${c.modalidad}`, antes: `${c.cupo_minimo}-${c.cupo_maximo}`, despues: `${min}-${max}`, motivo, fundamento, por: e.por || '', en: e.en });
        Object.assign(c, { cupo_minimo: min, cupo_maximo: max, actualizado_en: e.en });
      } else if (e.tipo === 'dia_inhabil') {
        const f = String(e.fecha || '');
        const dia = new Date(`${f}T12:00:00Z`).getUTCDay();
        if (e.perfil !== 'administracion' || !/^\d{4}-\d{2}-\d{2}$/.test(f) || Number.isNaN(dia) || dia === 0 || dia === 6) continue;
        const ya = d.dia_inhabil.find((x) => String(x.fecha).slice(0, 10) === f);
        const activo = e.activo !== false;
        if (ya) {
          if (ya.activo === activo && !motivo) continue;
          Object.assign(ya, { activo, motivo: motivo || ya.motivo, fundamento: fundamento || ya.fundamento || null });
        } else {
          if (!motivo || !activo) continue;
          d.dia_inhabil.push({ fecha: f, motivo, fundamento: fundamento || null, activo: true });
        }
        historial.push({ entidad: 'dia_inhabil', id: f, activo, motivo, fundamento, por: e.por || '', en: e.en });
      } else if (e.tipo === 'falla_sistema') {
        const f = String(e.fecha || '');
        const limite = String(e.limite_nuevo || '');
        if (e.perfil !== 'administracion' || !motivo || ![f, limite].every((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)) || limite <= f || f > datos.fecha_corte
          || d.falla_sistema.some((x) => String(x.fecha).slice(0, 10) === f)) continue;
        const ampliadas = (Array.isArray(e.ampliadas) ? e.ampliadas : []).filter((a) => esObjeto(a) && conTexto(a, 'id') && conTexto(a, 'observada_en'));
        d.falla_sistema.push({ fecha: f, motivo, limite_nuevo: limite, solicitudes_ampliadas: ampliadas.length, registrada_por: e.por || '', registrada_en: e.en });
        d.ampliacion_correccion.push(...ampliadas.map((a) => ({ falla_fecha: f, solicitud_id: a.id, observada_en: a.observada_en, limite })));
      } else if (e.tipo === 'reduccion_cuota') {
        // La reducción de la cuota de un año: registrarla (sin anio) o corregirla (con anio y motivo)
        const r = { porcentaje: Number(e.porcentaje), vigente_desde: String(e.vigente_desde || ''), vigente_hasta: String(e.vigente_hasta || ''), oficio: String(e.oficio || '').trim() };
        const ya = e.anio ? d.reduccion_cuota.find((x) => x.anio === e.anio) : null;
        const regla = APDg.reglaReduccion(d, r, e.anio);
        if (e.perfil !== 'administracion' || !r.oficio || regla.error || (e.anio && (!ya || !motivo))) continue;
        Object.assign(r, { anio: regla.anio, actualizada_por: e.por || '', actualizada_en: e.en });
        if (ya) historial.push({ entidad: 'reduccion_cuota', id: String(ya.anio), antes: `${ya.porcentaje} %`, despues: `${r.porcentaje} %`, motivo, por: e.por || '', en: e.en });
        if (ya) Object.assign(ya, r); else d.reduccion_cuota.push(r);
      } else if (e.tipo === 'catalogo') {
        const h = cambioDeCatalogo(d, e, motivo);
        if (h) historial.push(Object.assign(h, { motivo, por: e.por || '', en: e.en }));
      }
    }
    d.dia_inhabil.sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
    return Object.assign(d, { configuracion_historial: historial });
  }
  /* Corregir, juntar, ocultar o volver a mostrar una empresa o una carrera (pantalla «Catálogos», 15/12/2026), con las
     reglas de la base (apd.catalogo_cambio y apd.catalogo_cambiado): administración y motivo; una ya juntada no cambia;
     se junta con una vigente del mismo catálogo (y, en las empresas, del mismo tipo); un nombre corregido no puede ser el
     de otra. El nombre que se deja de usar queda en catalogo_alias. Devuelve el renglón del historial, o null si no aplica. */
  function cambioDeCatalogo(d, e, motivo) {
    const cat = e.catalogo === 'carrera' ? 'carrera' : e.catalogo === 'organizacion' ? 'organizacion' : '';
    const norm = global.APD_PERFIL_ACADEMICO.normaliza;
    const lista = cat ? d[cat] : null;
    const r = lista && lista.find((x) => x.id === e.id);
    if (!r || e.perfil !== 'administracion' || !motivo || r.fusionada_en) return null;
    const alias = (n, destino) => {
      d.catalogo_alias = d.catalogo_alias.filter((a) => !(a.catalogo === cat && a.nombre_normalizado === n));
      d.catalogo_alias.push({ catalogo: cat, nombre_normalizado: n, destino_id: destino });
    };
    if (e.accion === 'corregir') {
      const nombre = String(e.nombre || '').trim().replace(/\s+/g, ' ');
      const n = norm(nombre);
      if (!n || nombre === r.nombre) return null;
      const otra = lista.some((x) => x.id !== r.id && x.nombre_normalizado === n)
        || d.catalogo_alias.some((a) => a.catalogo === cat && a.nombre_normalizado === n && a.destino_id !== r.id);
      if (otra) return null;
      const antes = r.nombre;
      if (n !== r.nombre_normalizado) { d.catalogo_alias = d.catalogo_alias.filter((a) => !(a.catalogo === cat && a.nombre_normalizado === n)); alias(r.nombre_normalizado, r.id); }
      Object.assign(r, { nombre, nombre_normalizado: n });
      return { entidad: cat, id: r.id, accion: 'corregir', antes, despues: nombre };
    }
    if (e.accion === 'juntar') {
      const destino = lista.find((x) => x.id === e.destino);
      if (!destino || destino.id === r.id || !destino.activa || destino.fusionada_en || (cat === 'organizacion' && destino.tipo !== r.tipo)) return null;
      d.catalogo_alias.forEach((a) => { if (a.catalogo === cat && a.destino_id === r.id) a.destino_id = destino.id; });
      alias(r.nombre_normalizado, destino.id);
      Object.assign(r, { activa: false, fusionada_en: destino.id });
      return { entidad: cat, id: r.id, accion: 'juntar', antes: r.nombre, despues: destino.nombre, destino: destino.id };
    }
    if (e.accion === 'ocultar' || e.accion === 'mostrar') {
      const activa = e.accion === 'mostrar';
      if (r.activa === activa) return null;
      r.activa = activa;
      return { entidad: cat, id: r.id, accion: e.accion, antes: r.nombre, despues: r.nombre };
    }
    return null;
  }
  const paseDeLista = () => { const v = leeLs(CLAVES.lista, {}); return esObjeto(v) ? v : {}; };
  function clavesLs(prefijo) { try { return Object.keys(global.localStorage).filter((k) => k.startsWith(prefijo)); } catch (e) { return []; } }
  /* dañado(): se llama por cada código que no tiene forma de registro (F4 A6); uno de otro banco se ignora sin contarlo */
  function codigosExamen(danado) {
    const lista = [];
    for (const k of clavesLs(CLAVES.examen)) {
      const r = leeLs(k, null);
      if (!esObjeto(r) || !r.inscripcion_id) { if (danado) danado(); continue; }
      if (delBanco(r)) lista.push(r);
    }
    return lista;
  }

  /* ----- Solicitudes y documentos ----- */
  /* Guarda el envío (resumen para la bandeja) y sus archivos: [{ requisito, blob, nombre, tipo, size }]. Cada reenvío se
     agrega a la lista de envíos del folio y cada archivo queda como una carga más, con su hora (auditoría 2026-10-18,
     C2): sustituir el registro perdía las revisiones de en medio y las cargas anteriores. */
  function guardaEnvio(solicitud, archivos) {
    const ahora = new Date().toISOString();
    const envio = Object.assign({}, solicitud, { guardada_en: ahora });
    return despuesDe(cambia(SOLS, solicitud.folio, (previo) => {
      // Una solicitud nueva con un folio que otra pestaña acaba de tomar: no se suma como reenvío de la otra (la base
      // asigna el folio al guardar, solicitud_folio_uk; auditoría «intentar romperlo», bloque 2)
      if (previo && !solicitud.existente) throw Object.assign(new Error('folio_ocupado'), { codigo: 'folio_ocupado' });
      const envios = previo ? (previo.envios || [Object.assign({}, previo, { envios: undefined })]) : [];
      return Object.assign({}, previo && envios[0] ? envios[0] : envio, { folio: solicitud.folio, envios: envios.concat([envio]), guardada_en: ahora });
    }).then(() => tx(DOCS, 'readwrite', (s) => {
      for (const a of archivos) {
        s.put({ clave: `${solicitud.folio}|${a.requisito}|${ahora}`, folio: solicitud.folio, requisito: a.requisito, blob: a.blob, envio: true,
          nombre_original: a.nombre, tipo_mime: a.tipo, tamano_bytes: a.size, cargado_en: ahora });
      }
    })).then(() => ahora));
  }
  /* Un documento suelto, con historial (no sustituye la carga anterior en el almacén): la corrección de un documento
     que no coincidió en el cotejo, o la factura que carga facturación. extra: { en, estado, cargado_por, motivo } */
  function guardaDocumento(folio, requisito, a, extra) {
    const { en, ...resto } = extra || {};
    const ahora = en || new Date().toISOString();
    return despuesDe(tx(DOCS, 'readwrite', (s) => s.put(Object.assign({ clave: `${folio}|${requisito}|${ahora}`, folio, requisito, blob: a.blob,
      nombre_original: a.nombre, tipo_mime: a.tipo, tamano_bytes: a.size, cargado_en: ahora }, resto))));
  }
  /* Retira lo que se acaba de guardar y la base habría rechazado (bloque 2: la página vuelve a leer después de guardar y,
     si el cambio no se aplicó, lo quita y lo dice; en la base ni siquiera se habría guardado). retiraEnvio quita un
     envío de la lista del folio (el registro, si era el único) y sus archivos; quitaDocumento, una carga suelta. */
  function retiraEnvio(folio, guardadaEn) {
    return despuesDe(cambia(SOLS, folio, (previo) => {
      if (!previo) return null;
      const envios = (previo.envios || [previo]).filter((x) => x.guardada_en !== guardadaEn);
      return envios.length ? Object.assign({}, previo, { envios }) : null;
    }).then(() => abre()).then((db) => new Promise((ok, mal) => {
      const t = db.transaction(DOCS, 'readwrite');
      const s = t.objectStore(DOCS);
      const q = s.index('folio').getAll(folio);
      q.onsuccess = () => { for (const a of q.result || []) if (a.envio && a.cargado_en === guardadaEn) s.delete(a.clave); };
      t.oncomplete = () => ok();
      t.onerror = () => mal(t.error);
      t.onabort = () => mal(t.error);
    })));
  }
  function quitaDocumento(folio, requisito, en) {
    return despuesDe(tx(DOCS, 'readwrite', (s) => s.delete(`${folio}|${requisito}|${en}`)));
  }
  function solicitudes() { return tx(SOLS, 'readonly', (s) => s.getAll()).catch(() => []); }
  function todosLosDocumentos() { return tx(DOCS, 'readonly', (s) => s.getAll()).catch(() => []); }
  /* Los documentos de un folio, por el índice «folio» (lo usa el borrador de la solicitud: «borrador:<persona>:<folio>») */
  function documentos(folio) { return tx(DOCS, 'readonly', (s) => s.index('folio').getAll(folio)).then((r) => r || []).catch(() => []); }
  /* Borra los documentos de un folio: «Empezar de nuevo» y el envío borran los del borrador (auditoría «intentar
     romperlo», F1 7 y F4 M6: se quedaban en este navegador y el menú los contaba como «cargados aparte») */
  function borraDocumentos(folio) {
    return despuesDe(abre().then((db) => new Promise((ok, mal) => {
      const t = db.transaction(DOCS, 'readwrite');
      const s = t.objectStore(DOCS);
      const q = s.index('folio').getAllKeys(folio);
      q.onsuccess = () => { for (const k of q.result || []) s.delete(k); };
      t.oncomplete = () => ok();
      t.onerror = () => mal(t.error);
      t.onabort = () => mal(t.error);
    })));
  }

  /* ----- Fotografía de la persona: { blob, nombre, tipo } por CURP ----- */
  function guardaFoto(curp, a) {
    return despuesDe(tx(FOTOS, 'readwrite', (s) => s.put({ curp, blob: a.blob, nombre_original: a.nombre, tipo_mime: a.tipo, cargada_en: new Date().toISOString() })));
  }
  function foto(curp) { return curp ? tx(FOTOS, 'readonly', (s) => s.get(curp)).catch(() => null) : Promise.resolve(null); }
  function fotos() { return tx(FOTOS, 'readonly', (s) => s.count()).catch(() => 0); }

  /* ----- Material de estudio que sube el personal (decisión 2026-10-18) -----
     Una carga nueva lleva su registro completo, con el archivo (blob), como apd.material_estudio. Un cambio de datos o
     de publicación se COMBINA con lo guardado del mismo documento (auditoría 2026-10-18, C4: sustituirlo borraba el
     archivo, el título y la fecha): en una carga de la prueba, en su campo «cambios»; en un documento de los ficticios,
     en un registro de cambios que se acumulan. Como la base (apd.material_alta y apd.material_cambio): la carga nueva
     de un documento deja la anterior como no vigente y conserva si estaba publicado; el archivo no se modifica. */
  function guardaMaterial(registro) {
    const ahora = new Date().toISOString();
    if (registro.blob) return despuesDe(tx(MATERIAL, 'readwrite', (s) => s.put(Object.assign({ guardado_en: ahora }, registro))));
    const { id, ...cambios } = registro;
    return despuesDe(cambia(MATERIAL, id, (previo) => {
      if (previo && previo.blob) return Object.assign({}, previo, { cambios: Object.assign({}, previo.cambios, cambios) });
      return Object.assign({ guardado_en: ahora }, previo, cambios, { id });
    }));
  }
  function materiales() { return tx(MATERIAL, 'readonly', (s) => s.getAll()).catch(() => []); }
  const urls = {};
  function mezclaMaterial(datos) {
    return materiales().then((todos) => {
      // El archivo de un documento de la base está en el sitio, en la ruta de su clave en el almacén
      let filas = (datos.material_estudio || []).map((m) => Object.assign({}, m, { url: m.url || m.archivo_clave }));
      // Un registro sin forma (null, sin id) se salta y se cuenta con los demás dañados (F4 A6)
      const registros = (todos || []).filter((r) => esObjeto(r) && r.id);
      // prueba_ignorados: los dañados de la mezcla (mezcla) más los del material; es lo que dice ignorados()
      const prueba_ignorados = (Number(datos.prueba_ignorados) || 0) + (todos || []).length - registros.length;
      ultimosIgnorados = prueba_ignorados;
      if (!registros.length) return Object.assign({}, datos, { material_estudio: filas, prueba_ignorados });
      registros.sort((a, b) => String(a.guardado_en).localeCompare(String(b.guardado_en)));
      for (const r of registros) {
        const { blob, guardado_en, cambios, ...campos } = r;
        const i = filas.findIndex((m) => m.id === r.id);
        if (i >= 0 && !blob) { filas[i] = Object.assign({}, filas[i], campos); continue; }
        // Un cambio sin su documento (lo dejó así una versión anterior de la prueba, que sustituía el registro): no se aplica
        // Una carga incompleta (de una versión anterior de la prueba, sin páginas ni nombre de archivo) tampoco: se veía
        // «undefined páginas» (auditoría «intentar romperlo», F4 B7). La base exige los dos (apd.material_estudio).
        if (!blob || !campos.clave || !(Number(campos.paginas) > 0) || !campos.nombre_archivo) continue;
        // Carga nueva: sustituye a la vigente del mismo documento y hereda si estaba publicada; después, sus cambios
        const previa = filas.find((m) => m.clave === r.clave && m.vigente);
        if (previa) { previa.vigente = false; campos.publicado = previa.publicado; }
        if (!urls[r.id]) { try { urls[r.id] = global.URL.createObjectURL(blob); } catch (e) { urls[r.id] = ''; } }
        filas.push(Object.assign({ temas: [], orden: (previa && previa.orden) || 99 }, campos, cambios || {}, { vigente: true, url: urls[r.id] || '' }));
      }
      filas = filas.map((m) => Object.assign({}, m));
      return Object.assign({}, datos, { material_estudio: filas, prueba_ignorados });
    });
  }

  /* ----- Cuentas creadas en la prueba ----- */
  /* La contraseña nunca se guarda: sólo su resumen SHA-256, para poder entrar otra vez con ella en este navegador. */
  function resumen(texto) {
    const datos = new TextEncoder().encode(String(texto));
    return global.crypto.subtle.digest('SHA-256', datos)
      .then((b) => Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, '0')).join(''));
  }
  /* cuenta: { curp, id, persona: {…datos de la persona…}, contrasena } → se guarda con el resumen. Sin CURP no hay
     cuenta (auditoría 2026-10-18, A 8.3: quedaba una cuenta con la CURP vacía). */
  function guardaCuenta({ curp, id, persona, contrasena }) {
    if (!curp || !id) return Promise.reject(new Error('sin_curp'));
    return despuesDe(resumen(contrasena).then((r) => tx(CUENTAS, 'readwrite', (s) => s.put({ curp, id, persona, resumen: r, creada_en: new Date().toISOString() }))));
  }
  function cuentas() { return tx(CUENTAS, 'readonly', (s) => s.getAll()).catch(() => []); }
  function cuenta(curp) { return curp ? tx(CUENTAS, 'readonly', (s) => s.get(curp)).catch(() => null) : Promise.resolve(null); }
  function contrasenaValida(c, contrasena) { return c ? resumen(contrasena).then((r) => r === c.resumen) : Promise.resolve(false); }

  /* La adscripción de un envío guardado: la que la persona respondió en la solicitud (decisión 2026-12-11). Lo guardado
     antes de ese cambio la traía en la persona, copiada de «Mi perfil». */
  function adscripcionDel(registro) {
    const r = registro && registro.adscripcion ? registro : ((registro && registro.persona) || {});
    return r.adscripcion ? { adscripcion: r.adscripcion, organizacion_id: r.organizacion_id || null, organizacion_nombre: r.organizacion_nombre || '' } : {};
  }

  /* ----- Cambios de «Mi perfil» (contacto, fotografía nueva), por persona ----- */
  const leePerfiles = () => { const v = leeLs(CLAVES.perfiles, {}); return esObjeto(v) ? v : {}; };
  /* Devuelve true si quedó guardado (false: el navegador no lo permitió; la pantalla lo dice, bloque 3) */
  function guardaPerfil(id, cambios) {
    const t = leePerfiles();
    // La hora del correo: si después lo cambió el personal («Corregir un dato»), vale el último
    t[id] = Object.assign({}, esObjeto(t[id]) ? t[id] : {}, cambios, cambios.correo ? { correo_en: new Date().toISOString() } : {});
    try { global.localStorage.setItem(CLAVES.perfiles, JSON.stringify(t)); return true; } catch (e) { return false; }
  }

  /* ----- Borrar lo guardado (auditoría 2026-10-18, C 1.1 a 1.4) -----
     Una sola lista: todo lo de la prueba en localStorage (prefijo «apd.»), salvo la sesión y la fecha del último uso, y
     los cinco almacenes de IndexedDB. Si la sesión era de una cuenta creada en la prueba, se cierra: la cuenta ya no
     existe. Lo usan «Empezar de cero» y la caducidad. */
  function borraTodo() {
    const sesion = leeLs(CLAVES.sesion, null);
    for (const k of clavesLs('apd.')) {
      if (k === CLAVES.ultimoUso || (k === CLAVES.sesion && !(sesion && /^prueba:/.test(String(sesion.id))))) continue;
      try { global.localStorage.removeItem(k); } catch (e) { /* sin almacenamiento */ }
    }
    return Promise.all([SOLS, DOCS, FOTOS, CUENTAS, MATERIAL].map((a) => tx(a, 'readwrite', (s) => s.clear())));
  }
  /* Lo de esta pestaña (sessionStorage): el código de examen abierto, la pantalla del examen y las preguntas
     obligatorias desactivadas */
  function borraPestana() {
    try { for (const k of Object.keys(global.sessionStorage)) if (k.startsWith('apd.')) global.sessionStorage.removeItem(k); } catch (e) { /* sin almacenamiento */ }
  }
  /* Caducidad (auditoría integral, alta 1): la dirección del sitio de prueba la comparten otros sitios, así que lo
     guardado no se queda para siempre. Si pasan CADUCA_DIAS días sin usar la prueba en este navegador, se borra todo
     lo suyo (también la sesión, los códigos de examen y lo de la pestaña) antes de leer los datos. La cuenta es en
     días reales, no en la fecha simulada. */
  const CADUCA_DIAS = 7;
  let revisada = null;
  function caduca() {
    if (revisada) return revisada;
    let antes = 0;
    try { antes = Number(global.localStorage.getItem(CLAVES.ultimoUso)) || 0; } catch (e) { /* sin almacenamiento */ }
    const ahora = Date.now();
    const vencida = antes > 0 && ahora - antes > CADUCA_DIAS * 864e5;
    const borra = () => {
      try { for (const k of clavesLs('apd.')) global.localStorage.removeItem(k); } catch (e) { /* sin almacenamiento */ }
      borraPestana();
      return borraTodo();
    };
    revisada = (vencida ? borra() : Promise.resolve()).catch(() => undefined).then(() => {
      try { global.localStorage.setItem(CLAVES.ultimoUso, String(ahora)); } catch (e) { /* sin almacenamiento */ }
      return vencida;
    });
    return revisada;
  }
  /* El borrador de una solicitud: «apd.borrador.solicitud.<persona>.<folio>» en localStorage (app/config-solicitud.js) y
     sus archivos con folio «borrador:<persona>:<folio>» */
  const BORRADOR_LS = 'apd.borrador.solicitud.';
  const folioDeBorrador = (k) => { const r = k.slice(BORRADOR_LS.length); const i = r.lastIndexOf('.'); return `borrador:${r.slice(0, i)}:${r.slice(i + 1)}`; };
  /* Lo guardado, para el menú de pruebas: cuántos registros de cada cosa */
  function guardado() {
    const cuantos = (clave) => { const v = leeLs(clave, {}); return Object.values(esObjeto(v) ? v : {}).reduce((n, x) => n + (Array.isArray(x) ? x.length : 1), 0); };
    // Los archivos de un borrador de solicitud (folio «borrador:…») no son documentos cargados aparte: se cuentan como
    // borradores (auditoría «intentar romperlo», F4 M6)
    const deBorrador = (x) => String(x.folio || '').startsWith('borrador:');
    // Un registro dañado (null) se cuenta como uno más, sin leerlo (F4 A6: el conteo fallaba y el menú decía «nada»)
    return Promise.all([solicitudes(), fotos(), cuentas(), todosLosDocumentos(), materiales()]).then(([s, f, c, docsLeidos, mat]) => {
      const docs = docsLeidos.map((x) => (esObjeto(x) ? x : {}));
      return {
        cuentas: c.length, fotos: f,
        envios: s.reduce((n, x) => n + ((esObjeto(x) && Array.isArray(x.envios) && x.envios.length) || 1), 0),
        documentos: docs.filter((x) => !x.envio && !deBorrador(x) && String(x.clave).split('|').length > 2).length,
        borradores: new Set(docs.filter(deBorrador).map((x) => x.folio).concat(clavesLs(BORRADOR_LS).map(folioDeBorrador))).size,
        borradorArchivos: docs.filter(deBorrador).length,
        perfiles: Object.keys(leePerfiles()).length,
        material: mat.length,
        revisiones: cuantos(CLAVES.revisiones), cotejos: cuantos(CLAVES.cotejos), facturas: cuantos(CLAVES.facturas), excepciones: cuantos(CLAVES.excepciones), grupos: eventosGrupos().length,
        acreditaciones: eventosAcreditaciones().length,
        lista: Object.keys(paseDeLista()).length, examenes: clavesLs(CLAVES.examen).length,
        // Cualquier otra clave de la prueba (por ejemplo, una señal de pantalla abierta del examen)
        otras: clavesLs('apd.').filter((k) => ![CLAVES.sesion, CLAVES.ultimoUso, CLAVES.inicio].includes(k) && !DE_LA_SESION.test(k) && !k.startsWith(BORRADOR_LS)).length
      };
    });
  }

  /* ----- La fecha simulada (auditoría 2026-10-18, C 5.1 a 5.5) -----
     La prueba vive en la fecha de corte de los ficticios (fecha_corte): lo hecho de verdad se registra ese día, para
     que la espera no salga negativa (decisión 2026-10-17). El tiempo real se comprime a partir de un ancla fija, el
     primer uso de la prueba en este navegador («apd.prueba.inicio»): un día real son unos 86 segundos simulados desde
     las 18:00, sin llegar a las 19:00. Así la misma acción tiene la misma hora en cada carga y en las dos caras, y se
     conserva el orden entre envío, revisión, cotejo y reenvío. Lo que tiene un día fijo posterior (una cita, el
     examen del grupo) se fecha ese día: no se atiende una cita antes de su hora. */
  function inicioPrueba() {
    let t = 0;
    try { t = Number(global.localStorage.getItem(CLAVES.inicio)) || 0; } catch (e) { /* sin almacenamiento */ }
    if (!t) { t = Date.now(); try { global.localStorage.setItem(CLAVES.inicio, String(t)); } catch (e) { /* sin almacenamiento */ } }
    return t;
  }
  function reloj(datos) {
    const tope = new Date(`${datos.fecha_corte}T19:00:00-06:00`).getTime();
    const desde = tope - 3600000;           // 18:00 del día simulado
    const techo = 3599000;                  // nunca después de las 18:59:59
    const inicio = inicioPrueba();
    const ms = (iso) => new Date(iso).getTime();
    /* Lo hecho de verdad, en el día simulado (lo que ya está en ese día o antes, como viene) */
    const alCorte = (iso) => {
      if (!iso || !datos.fecha_corte || !(ms(iso) > tope)) return iso;
      const x = (ms(iso) - inicio) / 1000;
      const y = x >= 0 ? techo * (1 - Math.exp(-x / techo)) : x;
      return new Date(Math.round(desde + y)).toISOString();
    };
    const hora = (iso) => new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'America/Mexico_City', hour12: false });
    /* Lo hecho de verdad en un acto con día fijo (el examen): ese día, a la hora real */
    const enSuDia = (iso, dia) => (dia && datos.fecha_corte && dia > datos.fecha_corte ? `${dia}T${hora(iso)}-06:00` : alCorte(iso));
    /* La mayor de dos fechas y horas (se comparan como fechas: los ficticios usan -06:00 y la prueba, Z) */
    const mayor = (a, b) => (!a ? b : !b ? a : ms(a) >= ms(b) ? a : b);
    return { alCorte, enSuDia, mayor, ms };
  }

  /* ----- Mezcla: lo guardado en la prueba, encima de los datos ficticios (lo llama APD.cargar) ----- */
  /* Todo lo que pasó en la prueba se aplica en el orden en que pasó, como lo dejaría la base (decisión 2026-10-17): en una
     solicitud, sus cargas de documentos, envíos y reenvíos, revisiones y citas de cotejo. Así puede dar todas las vueltas:
     observada, reenviada, validada, en pausa en el cotejo, corregida el mismo día, regresada con observaciones desde el
     cotejo, sin presentarse, con el cotejo terminado… Desde el 29/12/2026 es una sola línea de tiempo para todo: las
     solicitudes, «Corregir un dato», los grupos con su asistencia y su examen, y las acreditaciones. Antes iba por tipo (todas
     las solicitudes, después los grupos y al final las acreditaciones) y dos trámites seguidos no cuadraban: cancelar una
     solicitud deshacía el grupo que ya tenía, y la que dependía de un examen o de una acreditación de la prueba no entraba. */
  const ORDEN_TIPO = { doc: 0, envio: 1, revision: 2, cotejo: 3, factura: 4, excepcion: 5 };
  // Resultado de la pantalla de cotejo → resultado de la cita en la base (apd.cita.resultado)
  const EN_LA_BASE = { terminado: 'atendida', pausa: 'en_pausa', con_observaciones: 'con_observaciones', otra_cita: 'sin_pago',
    no_se_presento: 'no_se_presento', cerrar: 'no_se_presento', no_es_la_persona: 'no_es_la_persona' };

  /* Grupos, asistencia y examen de la prueba (grupos.html, grupo.html, asistencia.html, aplicar.html,
     examen.html): una lista de lo que pasó, en orden. Cada evento se aplica como lo dejaría la base (apd.grupo_cambio,
     apd.inscripcion_alta, apd.asistencia_captura, apd.examen_captura y apd.examen_aplicar): lo que la base rechazaría,
     aquí no cambia nada. */
  /* El primer día de un curso «iniciado hoy» en la prueba (auditoría 2026-12-12, B8-01): los cursos son de lunes a viernes
     (decisión del 23/10/2026, P150), así que no empieza hoy a secas. Es el día más cercano a hoy, sin pasar de hoy, con el
     que el curso cabe completo entre el lunes y el viernes de esta semana: hoy si cabe; si no, el que termina el viernes
     (con cinco días, el lunes). En sábado o domingo, el curso es el de esa semana, ya pasado. */
  function inicioSimulado(hoy, dias) {
    const APD = global.APD;
    const dow = new Date(`${hoy}T12:00:00Z`).getUTCDay();
    const lunes = APD.sumaDias(hoy, -((dow + 6) % 7));
    const viernes = APD.sumaDias(lunes, 4);
    const n = Math.max(1, Number(dias) || 1);
    if (dow >= 1 && dow <= 5 && APD.sumaDias(hoy, n - 1) <= viernes) return hoy;
    const desde = APD.sumaDias(viernes, -(n - 1));
    return desde > lunes ? desde : lunes;
  }
  /* Un grupo confirmado que queda por debajo del mínimo regresa a integración, con su fecha (como la base) */
  function regresaSinMinimo(d, gid, en) {
    d.grupo = d.grupo.map((g) => (g.id === gid && g.estado === 'confirmado' && d.inscripcion.filter((i) => i.grupo_id === gid && i.activa).length < g.cupo_minimo
      ? Object.assign({}, g, { estado: 'en_integracion', estado_desde: en }) : g));
  }
  /* { aplica(evento), avanza() }: los eventos llegan de uno en uno, en la línea de tiempo de mezcla */
  function aplicaGrupos(d, t) {
    const hoy = d.fecha_corte;
    const sede = global.APD.sede(d).nombre || null;
    const curso = (tipo, m) => global.APD.curso(d, tipo, m);
    const cursoDe = (g) => global.APD.cursoDelGrupo(d, g);   // con las reglas que el grupo guardó al crearse
    const activas = (gid) => d.inscripcion.filter((i) => i.grupo_id === gid && i.activa);
    const conExamen = (insId) => d.examen.some((x) => x.inscripcion_id === insId);
    const ponSol = (id, cambios) => { const i = d.solicitud.findIndex((x) => x.id === id); if (i >= 0) d.solicitud[i] = Object.assign({}, d.solicitud[i], cambios); };
    const ponGrupo = (g, cambios) => { const i = d.grupo.indexOf(g); const n = Object.assign({}, g, cambios); d.grupo[i] = n; return n; };
    const fechaExamen = (g, c) => global.APD.sumaDias(g.fecha_inicio, c.dias_duracion - 1);
    /* Las fechas de un grupo, como apd.comprobar_fechas_grupo (auditoría 2026-12-12, C4-01): ningún día del curso en sábado
       ni domingo y como máximo grupos_simultaneos_maximo grupos activos con clase el mismo día, de cualquier curso. Antes
       la prueba no lo revisaba y tres pestañas dejaban tres grupos en la misma semana. */
    function fechasNoValen(g, inicio) {
      const c = cursoDe(g);
      if (!c || !inicio) return true;
      const fin = global.APD.sumaDias(inicio, c.dias_duracion - 1);
      const maximo = Number(global.APD.parametro(d, 'grupos_simultaneos_maximo')) || 2;
      const otros = d.grupo.filter((o) => o.id !== g.id && ['en_integracion', 'confirmado', 'en_curso'].includes(o.estado) && o.fecha_inicio && cursoDe(o));
      for (let dia = inicio; dia <= fin; dia = global.APD.sumaDias(dia, 1)) {
        if (!global.APD.esHabil(dia)) return true;
        const ese = otros.filter((o) => o.fecha_inicio <= dia && dia <= fechaExamen(o, cursoDe(o))).length;
        if (ese >= maximo) return true;
      }
      // Nadie del grupo tiene otro curso esas fechas (la base: persona_en_otro_curso; C7-06)
      return d.grupo.includes(g) && global.APD.personasEncimadas(d, g, inicio).length > 0;
    }
    function recibe(g) { return g.estado === 'en_integracion' || (g.estado === 'confirmado' && hoy < g.fecha_inicio); }
    function inscribe(g, folios, en) {
      for (const f of folios || []) {
        const s = d.solicitud.find((x) => x.folio === f);
        if (!s || s.estado !== 'lista_para_curso' || !s.factura_id || !recibe(g) || s.tipo_acreditacion !== g.tipo_acreditacion || s.modalidad !== g.modalidad) continue;
        if (g.integracion === 'especifico' && (s.organizacion_id || null) !== g.organizacion_id) continue;
        if (activas(g.id).length >= g.cupo_maximo) continue;
        // Ni si ya tiene otro curso esas fechas (la base: persona_en_otro_curso; auditoría 2026-12-29, C7-06)
        if (g.fecha_inicio && global.APD.cursoEncimado(d, s.solicitante_id, g.fecha_inicio, global.APD.ultimoDia(d, g), g.id)) continue;
        // No se inscribe antes de que la persona llegara a la espera
        const cuando = t.mayor(en, s.lista_para_curso_en || s.estado_desde);
        d.inscripcion.push({ id: `prueba:${g.id}:${s.id}:${en}`, solicitud_id: s.id, grupo_id: g.id, activa: true, inscrita_en: cuando, baja_en: null, motivo_baja: null, de_prueba: true });
        ponSol(s.id, { estado: 'inscrita', estado_desde: cuando });
      }
    }
    function baja(ins, motivo, en) {
      d.inscripcion = d.inscripcion.map((x) => (x === ins ? Object.assign({}, x, { activa: false, baja_en: en, motivo_baja: motivo }) : x));
      const s = d.solicitud.find((x) => x.id === ins.solicitud_id);
      // Regresa a la espera con su antigüedad (lista_para_curso_en no cambia)
      if (s && s.estado === 'inscrita') ponSol(s.id, { estado: 'lista_para_curso', estado_desde: en });
    }
    /* La inscripción activa, su grupo y su curso */
    const deInscripcion = (insId) => {
      const ins = d.inscripcion.find((i) => i.id === insId && i.activa);
      const g = ins && d.grupo.find((x) => x.id === ins.grupo_id);
      const c = g && cursoDe(g);
      return c ? { ins, g, c } : null;
    };
    /* Hora real del último hecho de esta prueba en cada grupo. El que se cierra solo guarda lo que valía entonces; sin ninguno,
       terminó antes de la prueba y guarda lo que había al empezarla */
    const tocado = new Map();
    return { aplica, avanza };
    /* Lo que el grupo guarda al terminar o cancelarse, como apd.grupo_cambio: el lugar y las horas que valían entonces, no los
       que se pongan después en «Configuración» (decisión 2026-12-29) */
    function lugarYHoras(g, en) {
      const valia = (clave) => {
        const despues = (d.configuracion_historial || []).filter((h) => h.entidad === 'parametro' && h.id === clave && (!en || t.ms(h.en) > t.ms(en))).sort((a, b) => t.ms(a.en) - t.ms(b.en))[0];
        return String((despues ? despues.antes : global.APD.parametroTexto(d, clave)) || '').trim();
      };
      return { curso_lugar: valia('curso_lugar') || g.sede, hora_salida: valia('curso_hora_salida') || '15:00', examen_lugar: valia('examen_lugar') || g.sede, examen_hora: g.examen_hora || valia('examen_hora') || null };
    }
    /* Los grupos empiezan y se cierran solos (P124; decisión de Liber del 22/12/2026), como apd.avanzar_grupos: el confirmado
       pasa a «en curso» el primer día de su curso; el que ya terminó se cierra cuando cada persona tiene su examen o una
       asistencia que ya no llega al mínimo (sin derecho a examen, como apd.grupo_cambio_aplicar). */
    function avanza() {
      for (const g of d.grupo.slice()) {
        if (g.estado === 'confirmado' && g.fecha_inicio <= hoy) ponGrupo(g, { estado: 'en_curso', estado_desde: `${g.fecha_inicio}T00:10:00-06:00` });
      }
      for (const g of d.grupo.slice()) {
        const c = cursoDe(g);
        if (g.estado !== 'en_curso' || !c || fechaExamen(g, c) >= hoy || global.APD.porResolver(d, g).length) continue;
        const cierre = `${global.APD.sumaDias(fechaExamen(g, c), 1)}T00:10:00-06:00`;
        for (const i of activas(g.id)) if (!conExamen(i.id)) ponSol(i.solicitud_id, { estado: 'sin_derecho_examen', estado_desde: cierre });
        ponGrupo(g, Object.assign({ estado: 'concluido', estado_desde: cierre }, lugarYHoras(g, tocado.get(g.id))));
      }
    }
    function aplica(e) {
      const en = t.alCorte(e.en);
      const suya = e.registro ? e.registro.inscripcion_id : e.inscripcion_id;
      tocado.set(e.grupo_id || (d.inscripcion.find((i) => i.id === suya) || {}).grupo_id, e.en);
      // Los arma, cambia y cancela quien puede (perfiles_arman_grupos; la base: grupos_sin_permiso). Los eventos guardados
      // antes del 24/12/2026 no llevan perfil
      if (['crear', 'agregar', 'baja', 'cancelar'].includes(e.tipo) && e.perfil && !global.APD.perfilesArman(d).includes(e.perfil)) return;
      if (e.tipo === 'pase') {
        // Pase de lista del día del examen (P94, decisión 2026-10-18): la asistencia del último día, como la registraría
        // la API en apd.asistencia. Con la calificación ya capturada, la base no la cambia (asistencia_cerrada).
        const x = deInscripcion(e.inscripcion_id);
        if (!x || x.g.estado !== 'en_curso' || conExamen(x.ins.id)) return;
        const dia = x.c.dias_duracion;
        d.asistencia = d.asistencia.filter((a) => !(a.inscripcion_id === x.ins.id && a.dia === dia));
        d.asistencia.push({ inscripcion_id: x.ins.id, dia, asistio: Boolean(e.presente), capturada_por: e.por, capturada_en: t.enSuDia(e.en, fechaExamen(x.g, x.c)), de_prueba: true, pase_de_lista: true });
        return;
      }
      if (e.tipo === 'examen') {
        // Examen en línea enviado (auditoría 2026-10-18, C3): la calificación llega a apd.examen con origen «examen_web»
        // y la solicitud queda acreditada, aprobada o no acreditada (apd.examen_captura y apd.examen_aplicar). Se presenta el último
        // día del curso, con el pase de lista de ese día; la calificación no se modifica.
        const r = e.registro;
        const x = deInscripcion(r.inscripcion_id);
        if (!x || x.g.estado !== 'en_curso' || conExamen(x.ins.id)) return;
        const dia = fechaExamen(x.g, x.c);
        if (!d.asistencia.some((a) => a.inscripcion_id === x.ins.id && a.dia === x.c.dias_duracion && a.asistio)) return;
        const capturado = t.enSuDia(r.terminado_en, dia);
        d.examen.push({ inscripcion_id: x.ins.id, presentado_en: dia, calificacion: Number(r.calificacion), origen: 'examen_web',
          capturado_por: r.generado_por || 'examen_web', capturado_en: capturado, de_prueba: true });
        ponSol(x.ins.solicitud_id, { estado: Number(r.calificacion) >= Number(x.c.calificacion_minima) ? 'aprobada' : 'no_acreditada', estado_desde: capturado });
        // Al aprobar, la acreditación se emite sola con la fecha del examen (apd.emitir_al_aprobar; decisión de Liber del
        // 29/12/2026), salvo que la institución de gobierno deba parcialidades: espera a que liquide
        const s = d.solicitud.find((y) => y.id === x.ins.solicitud_id);
        if (s && !global.APD.enParcialidades(d, s)) emiteAcreditacion(d, s, dia, capturado);
        return;
      }
      if (e.tipo === 'crear') {
        // El folio no se repite (grupo_folio_uk): un «crear» con un folio que ya tiene otro grupo (dos pestañas de
        // «Programar» que lo calcularon igual) no se aplica, y los eventos que lo acompañan tampoco, porque llevan el id
        // propio de esa creación y ese grupo no existe (auditoría «intentar romperlo», F3 A1: sobrescribían al otro)
        const c = curso(e.tipo_acreditacion, e.modalidad);
        if (!c || d.grupo.some((g) => g.id === e.grupo_id || g.folio === e.folio)) return;
        // El grupo propio de una organización, sólo de una institución de gobierno (la base: grupo_propio_sin_gobierno;
        // ajustes del equipo, 25/10/2026)
        const org = e.integracion === 'especifico' ? (d.organizacion || []).find((o) => o.id === e.organizacion_id) : null;
        if (e.integracion === 'especifico' && !(org && ['dependencia_cdmx', 'alcaldia', 'dependencia_federal'].includes(org.tipo))) return;
        // Primero se completan los abiertos (la base: combinado_con_lugares; decisión de Liber del 17/12/2026): no se crea
        // otro combinado del curso mientras uno combinado reciba personas y tenga lugares
        if (e.integracion !== 'especifico' && d.grupo.some((x) => x.tipo_acreditacion === e.tipo_acreditacion && x.modalidad === e.modalidad
          && x.integracion === 'combinado' && (x.estado === 'en_integracion' || (x.estado === 'confirmado' && hoy < x.fecha_inicio))
          && activas(x.id).length < x.cupo_maximo)) return;
        // Un grupo nace completo: con su semana y con el mínimo de personas del curso (la base: grupo_nace_completo, al cerrar
        // la transacción; decisión de Liber del 22/12/2026). Si no, no se crea nada
        const nuevo = { id: e.grupo_id, tipo_acreditacion: e.tipo_acreditacion, modalidad: e.modalidad };
        if (!e.fecha_inicio || e.fecha_inicio > global.APD.sumaMeses(hoy, 12) || fechasNoValen(nuevo, e.fecha_inicio)) return;
        const g = { id: e.grupo_id, folio: e.folio, tipo_acreditacion: e.tipo_acreditacion, modalidad: e.modalidad, integracion: e.integracion,
          organizacion_id: e.integracion === 'especifico' ? e.organizacion_id : null, cupo_minimo: c.cupo_minimo, cupo_maximo: c.cupo_maximo,
          ...Object.fromEntries(global.APD.REGLAS_DEL_GRUPO.map((k) => [k, c[k]])),
          instructor: null, sede, fecha_inicio: e.fecha_inicio, hora_entrada: e.hora_entrada || null, estado: 'en_integracion', estado_desde: en, creado_en: en,
          motivo_cancelacion: null, de_prueba: true };
        const antes = { inscripcion: d.inscripcion.slice(), solicitud: d.solicitud.slice() };
        d.grupo.push(g);
        inscribe(g, e.folios, en);
        if (activas(g.id).length < g.cupo_minimo) { d.grupo = d.grupo.filter((x) => x !== g); Object.assign(d, antes); }
        return;
      }
      if (e.tipo === 'minimo_prueba') {
        // Sólo en la prueba (recorrido con un curso de poca gente en espera, decisión de Liber del 13/12/2026): el mínimo del
        // curso baja a las personas que esperan, antes de armar el grupo (desde el 22/12/2026 un grupo nace completo). La
        // base no tiene este evento: es como «iniciar».
        const n = Math.trunc(Number(e.cupo_minimo));
        d.curso = d.curso.map((x) => (x.tipo_acreditacion === e.tipo_acreditacion && x.modalidad === e.modalidad && n >= 1 && n < x.cupo_minimo ? Object.assign({}, x, { cupo_minimo: n }) : x));
        return;
      }
      const g = d.grupo.find((x) => x.id === e.grupo_id);
      if (!g) return;
      if (e.tipo === 'agregar') {
        inscribe(g, e.folios, en);
      } else if (e.tipo === 'baja') {
        const s = d.solicitud.find((x) => x.folio === e.folio);
        const ins = s && activas(g.id).find((i) => i.solicitud_id === s.id);
        if (!ins || conExamen(ins.id) || !String(e.motivo || '').trim()) return;
        baja(ins, e.motivo, en);
        regresaSinMinimo(d, g.id, en);
      } else if (e.tipo === 'instructor') {
        // Asignar o cambiar la persona instructora (ajustes del equipo, 25/10/2026): sólo el área de Instructores y
        // Capacitación o la Dirección (la base: instructor_sin_permiso), hasta concluir el grupo, y siempre con alguien en
        // un grupo confirmado o en curso (sin_instructor). La base lo deja en la bitácora.
        if (!global.APD.perfilesAsignan(d).includes(e.perfil) || ['concluido', 'cancelado'].includes(g.estado)) return;
        if (!e.instructor && g.estado !== 'en_integracion') return;
        ponGrupo(g, { instructor: e.instructor || null });
      } else if (e.tipo === 'confirmar') {
        const c = cursoDe(g);
        const anticipacion = Number(global.APD.parametro(d, 'dias_anticipacion_grupo') || 7);
        // Lo confirma el área de Instructores y Capacitación o la Dirección (la base: confirmacion_sin_permiso; 25/10/2026)
        if (!global.APD.perfilesAsignan(d).includes(e.perfil)) return;
        if (g.estado !== 'en_integracion' || activas(g.id).length < g.cupo_minimo || !e.fecha_inicio || !e.hora_entrada || !e.instructor) return;
        // Como la base: ni antes de la anticipación ni más de un año después de hoy (decisión 3, auditoría 2026-10-19)
        if (e.fecha_inicio < global.APD.sumaDias(hoy, anticipacion) || e.fecha_inicio > global.APD.sumaMeses(hoy, 12) || !c) return;
        if (fechasNoValen(g, e.fecha_inicio)) return;
        ponGrupo(g, { estado: 'confirmado', estado_desde: en, fecha_inicio: e.fecha_inicio, hora_entrada: e.hora_entrada, instructor: e.instructor });
      } else if (e.tipo === 'proponer') {
        // La semana de un grupo por confirmar («Cambiar la semana»; 2026-10-18): la base admite primer día y hora de entrada
        // en un grupo en integración (apd.grupo_cambio sólo los exige al confirmar); el curso no cambia. La persona
        // instructora no se toca aquí: la asigna el área de Instructores y Capacitación (evento «instructor», 25/10/2026).
        if (g.estado !== 'en_integracion' || !e.fecha_inicio || e.fecha_inicio > global.APD.sumaMeses(hoy, 12)) return;
        // Capacitación o la administración la mueven con motivo (la base: ajuste_sin_motivo; decisión de Liber del 22/12/2026)
        if (g.fecha_inicio && e.fecha_inicio !== g.fecha_inicio && global.APD.perfilesAsignan(d).includes(e.perfil) && !String(e.motivo || '').trim()) return;
        if (fechasNoValen(g, e.fecha_inicio)) return;
        ponGrupo(g, { fecha_inicio: e.fecha_inicio, hora_entrada: e.hora_entrada || null });
      } else if (e.tipo === 'iniciar') {
        // Sólo en la versión de prueba (auditoría 2026-10-18, B5): la fecha simulada no avanza, así que un grupo
        // confirmado nunca llegaría a su primer día. «Iniciar el curso hoy» (menú de pruebas, en la ficha del grupo)
        // hace lo que la base permite: mover el primer día de un grupo confirmado a hoy y pasarlo a «en curso»
        // (apd.grupo_cambio: confirmado → en_curso desde su primer día, con el cupo mínimo). En el sistema el curso
        // empieza solo en la fecha confirmada (P124, decisión de Liber del 22/12/2026; avanza, abajo). El primer día respeta
        // lunes a viernes (inicioSimulado; auditoría 2026-12-12, B8-01): antes era hoy y un miércoles daba examen en domingo.
        const c = cursoDe(g);
        if (g.estado !== 'confirmado' || activas(g.id).length < g.cupo_minimo || !g.instructor || !c) return;
        ponGrupo(g, { estado: 'en_curso', estado_desde: en, fecha_inicio: inicioSimulado(hoy, c.dias_duracion), inicio_simulado: true, fecha_inicio_confirmada: g.fecha_inicio });
      } else if (e.tipo === 'cancelar') {
        if (!['en_integracion', 'confirmado'].includes(g.estado) || !String(e.motivo || '').trim()) return;
        for (const ins of activas(g.id)) baja(ins, `Grupo cancelado: ${e.motivo}`, en);
        ponGrupo(g, Object.assign({ estado: 'cancelado', estado_desde: en, motivo_cancelacion: e.motivo }, lugarYHoras(g, e.en)));
      } else if (e.tipo === 'cupo') {
        // Ajuste de un caso (configuración, bloque 4; decisión de Liber del 13/12/2026), como apd.grupo_cambio: el área de
        // Instructores y Capacitación o la administración, sólo en integración, con motivo, entre el cupo mínimo (o las
        // inscritas) y el máximo del curso más cupo_ajuste_maximo
        const c = curso(g.tipo_acreditacion, g.modalidad);
        const tope = c ? Number(c.cupo_maximo) + Number(global.APD.parametro(d, 'cupo_ajuste_maximo') || 0) : 0;
        const cupo = Number(e.cupo_maximo);
        if (!global.APD.perfilesAsignan(d).includes(e.perfil) || g.estado !== 'en_integracion' || !String(e.motivo || '').trim()) return;
        if (!Number.isInteger(cupo) || cupo > tope || cupo < Math.max(g.cupo_minimo, activas(g.id).length)) return;
        ponGrupo(g, { cupo_maximo: cupo });
      } else if (e.tipo === 'hora_examen') {
        // La hora del examen de este grupo (vacía: la general), con motivo, hasta concluir, dentro del horario del curso
        const h = e.examen_hora ? String(e.examen_hora).slice(0, 5) : null;
        const entrada = String(global.APD.parametroTexto(d, 'curso_hora_entrada') || '09:00').slice(0, 5);
        const salida = String(global.APD.parametroTexto(d, 'curso_hora_salida') || '15:00').slice(0, 5);
        if (!global.APD.perfilesAsignan(d).includes(e.perfil) || ['concluido', 'cancelado'].includes(g.estado) || !String(e.motivo || '').trim()) return;
        if (h && (!/^([01]\d|2[0-3]):[0-5]\d$/.test(h) || h < entrada || h >= salida)) return;
        ponGrupo(g, { examen_hora: h });
      } else if (e.tipo === 'asistencia') {
        const c = cursoDe(g);
        if (g.estado !== 'en_curso' || !c || e.dia < 1 || e.dia > c.dias_duracion) return;
        // Un día que aún no llega sólo se captura en la prueba (la base lo rechaza: dia_futuro). Va marcado «simulada» y
        // se fecha el día capturado, a la hora real, como lo registraría la base ese día (C 3.4)
        const cuando = e.simulada ? t.enSuDia(e.en, e.fecha_dia || global.APD.sumaDias(g.fecha_inicio, e.dia - 1)) : en;
        for (const [insId, asistio] of Object.entries(e.lista || {})) {
          const ins = activas(g.id).find((i) => i.id === insId);
          if (!ins || conExamen(insId)) continue;
          d.asistencia = d.asistencia.filter((a) => !(a.inscripcion_id === insId && a.dia === e.dia));
          d.asistencia.push(Object.assign({ inscripcion_id: insId, dia: e.dia, asistio: Boolean(asistio), capturada_por: e.por, capturada_en: cuando, de_prueba: true },
            e.simulada ? { simulada: true, fecha_dia: e.fecha_dia || null } : {}));
        }
      }
    }
  }

  /* Cancelación de acreditaciones (P120) y reposición de credenciales (P140), sesión de trabajo del 23/10/2026: una lista
     de eventos en orden, cada uno aplicado como lo dejaría la base (apd.acreditacion_cambio, apd.acreditacion_cancelada,
     apd.reposicion_alta y apd.reposicion_cambio); lo que la base rechazaría, aquí no cambia nada. Tipos:
       cancelar { numero, motivo, fundamento, perfil, por } · reposicion { numero, motivo, acta } (deterioro: sin acta) · acta { numero,
       resultado: acta_aceptada | con_observaciones, observacion, por } · acta_corregida { numero, motivo, acta } ·
       repuesta { numero, factura: { datos, xml_nombre } (lo leído del XML de la factura; bloque 3 de facturación), devuelta (deterioro), por }
     acta: { nombre, tipo, tamano, en } (el archivo, en IndexedDB «documentos», folio «reposicion:<número>», requisito
     «acta_reposicion» y la hora en). */
  /* Lo leído del XML de una factura ({ datos, xml_nombre }), con la forma de apd.factura; null si no trae folio fiscal */
  function facturaDe(f) {
    const fd = (f && f.datos) || {};
    const ff = String(fd.folio_fiscal || '').trim().toUpperCase();
    if (!ff) return null;
    return { folio_fiscal: ff, rfc_emisor: String(fd.rfc_emisor || '').toUpperCase(), rfc_receptor: String(fd.rfc_receptor || '').toUpperCase(),
      nombre_receptor: fd.nombre_receptor || '', total: Number(fd.total), metodo_pago: fd.metodo_pago || '', fecha_emision: fd.fecha || '', forma_pago: fd.forma_pago || null };
  }
  /* El día en que la persona presentó su examen («» si no lo ha presentado) */
  function fechaDelExamen(d, s) {
    const ins = d.inscripcion.filter((i) => i.solicitud_id === s.id).map((i) => i.id);
    return d.examen.filter((x) => ins.includes(x.inscripcion_id)).map((x) => String(x.presentado_en).slice(0, 10)).sort().pop() || '';
  }
  /* Emite la acreditación de una solicitud aprobada, con la fecha «dia» (como apd.acreditacion_alta): número consecutivo del
     año (PD-AAAA-NNNN o DT-AAAA-NNNN), vigente un año y en la verificación pública; queda sin entregar. No emite la
     renovación de una acreditación cancelada (la base: renovacion_de_cancelada; auditoría 2026-12-12, E2-04). */
  function emiteAcreditacion(d, s, dia, en) {
    const APD = global.APD;
    if (s.estado !== 'aprobada' || d.acreditacion.some((a) => a.solicitud_id === s.id)) return;
    const anterior = s.modalidad === 'renovacion' ? d.acreditacion.find((a) => a.id === s.acreditacion_anterior_id) : null;
    if (anterior && anterior.cancelada_en) return;
    const prefijo = `${s.tipo_acreditacion === 'dictaminador' ? 'DT' : 'PD'}-${dia.slice(0, 4)}-`;
    const ultimo = d.acreditacion.map((a) => (String(a.numero).startsWith(prefijo) && /^\d{4,}$/.test(a.numero.slice(prefijo.length)) ? Number(a.numero.slice(prefijo.length)) : 0)).reduce((m, n) => Math.max(m, n), 0);
    const numero = `${prefijo}${String(ultimo + 1).padStart(4, '0')}`;
    // Renovada a tiempo: empieza al día siguiente del vencimiento anterior; si ya venció, desde la emisión (26/12/2026)
    const { desde, vence } = APD.vigenciaNueva(d, s.solicitante_id, s.tipo_acreditacion, dia);
    d.acreditacion = d.acreditacion.concat([{ id: `prueba-${numero}`, numero, origen: 'sistema', vence_en: vence, emitida_en: dia, vigente_desde: desde, de_prueba: true, cancelada_en: null,
      entregada_en: null, folio_origen: null, solicitud_id: s.id, cancelada_por: null, solicitante_id: s.solicitante_id, tipo_acreditacion: s.tipo_acreditacion,
      cancelacion_motivo: null, cancelacion_fundamento: null }]);
    d.estado_acreditacion = Object.assign({}, d.estado_acreditacion, { [numero]: desde > dia ? 'por_iniciar' : 'vigente' });
    d.verificacion_publica = (d.verificacion_publica || []).concat([{ tipo: APD.TIPOS[s.tipo_acreditacion], nombre: APD.nombreCompleto(d.solicitante.find((p) => p.id === s.solicitante_id) || {}), numero, vence_en: vence,
      situacion: desde > dia ? 'Por iniciar' : 'Vigente', emitida_en: dia, vigente_desde: desde, cancelada_el: null }]);
    d.solicitud = d.solicitud.map((x) => (x.id === s.id ? Object.assign({}, x, { estado: 'acreditada', estado_desde: en }) : x));
  }
  const ABIERTAS_REPOSICION = ['solicitada', 'con_observaciones', 'acta_aceptada'];
  const CIERRA_RENOVACION = ['borrador', 'enviada', 'con_observaciones', 'validada_en_linea', 'lista_para_curso', 'inscrita'];
  /* Devuelve la función que aplica un evento: llegan de uno en uno, en la línea de tiempo de mezcla */
  function aplicaAcreditaciones(d, t, danado, docsDe) {
    const APD = global.APD;
    const sit = (a) => d.estado_acreditacion[a.numero];
    const vigente = (a) => ['vigente', 'por_vencer'].includes(sit(a));
    const texto = (x) => String(x || '').trim();
    const persona = (a) => d.solicitante.find((p) => p.id === a.solicitante_id) || {};
    /* La acreditación la emite el examen aprobado (emiteAcreditacion, desde aplicaGrupos). Aquí quedan dos eventos:
       · { tipo: 'emitir', folio, por }: «Entregar la credencial», sólo la que esperaba a que la institución de gobierno
         liquidara sus parcialidades: se emite con la fecha de ese día (decisión de Liber del 29/12/2026);
       · { tipo: 'emitida', folio, por }: el atajo del recorrido del trámite (12/12/2026): la da por entregada. */
    function emite(e, entregada) {
      const s = d.solicitud.find((x) => x.folio === e.folio);
      if (!s) return;
      // Nunca antes del examen que la origina (auditoría 2026-12-12, B8-01): el examen simulado puede caer después de la
      // fecha de la prueba (el viernes del curso)
      const examen = fechaDelExamen(d, s);
      const corte = APD.diaDe(t.alCorte(e.en));
      const dia = examen > corte ? examen : corte;
      emiteAcreditacion(d, s, dia, t.enSuDia(e.en, dia));
      if (entregada) d.acreditacion = d.acreditacion.map((a) => (a.solicitud_id === s.id && !a.entregada_en && !a.cancelada_en ? Object.assign({}, a, { entregada_en: dia }) : a));
    }
    return (e) => {
      if (e.tipo === 'emitida' || e.tipo === 'emitir') { emite(e, e.tipo === 'emitida'); return; }
      const i = d.acreditacion.findIndex((a) => a.numero === e.numero);
      if (i < 0) { danado(); return; }
      const a = d.acreditacion[i];
      const en = t.alCorte(e.en);
      const ri = d.reposicion.findIndex((r) => r.acreditacion_id === a.id && ABIERTAS_REPOSICION.includes(r.estado));
      const ponR = (cambios) => { d.reposicion[ri] = Object.assign({}, d.reposicion[ri], cambios, { estado_desde: en }); };
      const acta = (x) => (esObjeto(x) ? { acta_archivo_clave: `reposicion:${a.numero}|acta_reposicion|${x.en}`, acta_nombre_original: texto(x.nombre) || 'acta.pdf',
        acta_tipo_mime: x.tipo || 'application/pdf', acta_tamano_bytes: Number(x.tamano) || 0, acta_en: x.en,
        acta_nombre_archivo: APD.nombreDeArchivo('ACTA DE PERDIDA O ROBO', persona(a), x.nombre) } : null);
      switch (e.tipo) {
        case 'cancelar': {
          // Sólo instructores y la Dirección, con motivo (10 caracteres) y fundamento, de una vigente (o de una renovada que todavía no empieza) y una sola vez
          if (a.cancelada_en || !(vigente(a) || sit(a) === 'por_iniciar') || !APD.perfilesCancelan(d).includes(e.perfil) || texto(e.motivo).length < 10 || !texto(e.fundamento)) break;
          const cancela = (x) => {
            d.acreditacion[d.acreditacion.indexOf(x)] = Object.assign({}, x, { cancelada_en: en, cancelada_por: e.por || '', cancelacion_motivo: texto(e.motivo), cancelacion_fundamento: texto(e.fundamento) });
            d.estado_acreditacion[x.numero] = 'cancelada';
            d.verificacion_publica = d.verificacion_publica.map((v) => (v.numero === x.numero ? Object.assign({}, v, { situacion: 'Cancelada', cancelada_el: APD.diaDe(en) }) : v));
          };
          // Su renovación ya emitida que todavía no empieza se cancela con ella (apd.acreditacion_cancelada, 26/12/2026)
          const renovada = APD.renovadaCon(d, a);
          cancela(a);
          if (renovada && sit(renovada) === 'por_iniciar') cancela(renovada);
          if (ri >= 0) ponR({ estado: 'cancelada', observacion: 'La acreditación se canceló.' });
          // La renovación en trámite se cancela con el motivo; sale de su grupo y su cita abierta se cierra
          d.solicitud = d.solicitud.map((s) => {
            if (s.acreditacion_anterior_id !== a.id || s.modalidad !== 'renovacion' || !CIERRA_RENOVACION.includes(s.estado)) return s;
            const motivo = `La acreditación ${a.numero} que se renovaba fue cancelada.`;
            const enGrupo = d.inscripcion.find((x) => x.solicitud_id === s.id && x.activa);
            d.inscripcion = d.inscripcion.map((x) => (x.solicitud_id === s.id && x.activa ? Object.assign({}, x, { activa: false, baja_en: en, motivo_baja: `Solicitud cancelada: ${motivo}` }) : x));
            if (enGrupo) regresaSinMinimo(d, enGrupo.grupo_id, en);
            d.cita = d.cita.map((c) => (c.solicitud_id === s.id && ['pendiente', 'en_pausa'].includes(c.resultado) ? Object.assign({}, c, { resultado: 'cancelada', observacion: `Solicitud cancelada: ${motivo}`, atendida_en: en }) : c));
            return Object.assign({}, s, { estado: 'cancelada', estado_desde: en, motivo_cierre: motivo, cotejo_pausa: null });
          });
          break;
        }
        case 'reposicion': {
          // Por deterioro no lleva acta (art. 15; auditoría C8-07, 21/12/2026): nace lista para pagar y recoger, con la cuota de hoy
          if (e.motivo === 'deterioro') {
            if (APD.porQueNoReponer(d, a)) break;
            d.reposicion.push({ id: `prueba:reposicion:${a.numero}:${e.en}`, acreditacion_id: a.id, motivo: 'deterioro', estado: 'acta_aceptada', estado_desde: en,
              observacion: '', solicitada_en: en, revisada_por: null, revisada_en: null, pago_monto: APD.cuotaReposicion(d).monto, factura_id: null,
              repuesta_en: null, repuesta_por: null, credencial_devuelta: false, acta_archivo_clave: null, acta_nombre_original: null, acta_tipo_mime: null,
              acta_tamano_bytes: null, acta_nombre_archivo: '', de_prueba: true });
            break;
          }
          const x = acta(e.acta);
          if (!x || APD.porQueNoReponer(d, a) || !['perdida', 'robo'].includes(e.motivo)) break;
          d.reposicion.push(Object.assign({ id: `prueba:reposicion:${a.numero}:${e.en}`, acreditacion_id: a.id, motivo: e.motivo, estado: 'solicitada', estado_desde: en,
            observacion: '', solicitada_en: en, revisada_por: null, revisada_en: null, pago_monto: null, factura_id: null,
            repuesta_en: null, repuesta_por: null, de_prueba: true }, x));
          break;
        }
        case 'acta': {
          if (ri < 0 || d.reposicion[ri].estado !== 'solicitada' || !vigente(a)) break;
          if (e.resultado === 'con_observaciones' && texto(e.observacion).length >= 10) ponR({ estado: 'con_observaciones', observacion: texto(e.observacion), revisada_por: e.por || '', revisada_en: en });
          else if (e.resultado === 'acta_aceptada') ponR({ estado: 'acta_aceptada', observacion: '', revisada_por: e.por || '', revisada_en: en, pago_monto: APD.cuotaReposicion(d).monto });
          break;
        }
        /* Cancelar la reposición (23/12/2026; apd.reposicion_cambio): la persona, la suya, o el personal que las atiende, hasta
           antes de entregar la credencial y con su motivo */
        case 'cancelar_reposicion': {
          const motivo = texto(e.motivo);
          if (ri < 0 || motivo.length < 10 || (e.quien === 'persona' ? e.solicitante_id !== a.solicitante_id : ['directivo', 'instructor'].includes(e.perfil))) break;
          ponR({ estado: 'cancelada', observacion: motivo });
          break;
        }
        /* Deshacer una entrega registrada por error (C8-10, 23/12/2026; apd.acreditacion_cambio): la Dirección o la
           administración, con motivo; no, si está cancelada o ya se pidió reponerla. Su fotografía y su comprobante dejan de
           ser los vigentes */
        case 'deshacer_entrega': {
          const motivo = texto(e.motivo);
          if (a.origen !== 'sistema' || !a.entregada_en || a.cancelada_en || !APD.reabre(d, e.perfil) || motivo.length < 10
            || d.reposicion.some((r) => r.acreditacion_id === a.id && r.estado !== 'cancelada')) break;
          d.acreditacion[i] = Object.assign({}, a, { entregada_en: null, entrega_deshecha_en: e.en });
          d.documento = d.documento.map((y) => (y.solicitud_id === a.solicitud_id && ['foto_credencial', 'acuse_entrega'].includes(y.requisito) && y.vigente ? Object.assign({}, y, { vigente: false }) : y));
          d.correccion = (d.correccion || []).concat([{ solicitante_id: a.solicitante_id, solicitud_id: a.solicitud_id, dato: 'entrega', valor_anterior: `${a.numero} entregada el ${APD.fechaCorta(a.entregada_en)}`,
            valor_nuevo: 'Por entregar', motivo, pedida_en: 'error_personal', corregida_por: e.por || '', perfil: e.perfil || '', corregida_en: en, de_prueba: true }]);
          break;
        }
        case 'acta_corregida': {
          const x = acta(e.acta);
          if (!x || ri < 0 || d.reposicion[ri].estado !== 'con_observaciones' || !['perdida', 'robo'].includes(e.motivo)) break;
          ponR(Object.assign({ estado: 'solicitada', motivo: e.motivo, observacion: '' }, x));
          break;
        }
        /* Entrega de la credencial (P203; apd.acreditacion_cambio): { tipo: 'entregada', numero, foto_en, comprobante_en, por }.
           Sólo de una emitida en el sistema, sin entregar ni cancelar, con la fotografía de la credencial y el comprobante
           de recepción firmado ya cargados (IndexedDB «documentos», folio «entrega:<número>», con esas horas); si falta
           uno, la base responde sin_foto_credencial o sin_acuse_entrega y aquí no se aplica. */
        case 'entregada': {
          if (a.origen !== 'sistema' || a.entregada_en || a.cancelada_en) break;
          const cargados = (docsDe && docsDe[`entrega:${a.numero}`]) || [];
          const doc = (req, cuando) => cargados.find((x) => x.requisito === req && x.cargado_en === cuando);
          const foto = doc('foto_credencial', e.foto_en);
          const comprobante = doc('acuse_entrega', e.comprobante_en);
          // El examen simulado puede caer después de la fecha de la prueba (el viernes del curso) y la acreditación se emite ese
          // día: la entrega también, nunca antes de la emisión (auditoría 2026-12-29, C4-01)
          const dia = a.emitida_en > APD.diaDe(en) ? a.emitida_en : APD.diaDe(en);
          if (!foto || !comprobante || (a.entrega_deshecha_en && foto.cargado_en < a.entrega_deshecha_en)) break;
          d.acreditacion[i] = Object.assign({}, a, { entregada_en: dia });
          const s = d.solicitud.find((x) => x.id === a.solicitud_id);
          for (const [req, x, archivo] of [['foto_credencial', foto, 'FOTOGRAFIA CREDENCIAL'], ['acuse_entrega', comprobante, 'COMPROBANTE DE RECEPCION']]) {
            d.documento = d.documento.map((y) => (y.solicitud_id === a.solicitud_id && y.requisito === req && y.vigente ? Object.assign({}, y, { vigente: false }) : y));
            d.documento.push({ solicitud_id: a.solicitud_id, requisito: req, vigente: true, estado: 'aceptado', observacion: '', cargado_en: t.enSuDia(x.cargado_en, dia),
              cargado_por: e.por || '', revisado_por: e.por || '', revisado_en: t.enSuDia(x.cargado_en, dia), nombre_original: x.nombre_original, tipo_mime: x.tipo_mime,
              tamano_bytes: x.tamano_bytes, archivo_clave: x.clave, nombre_archivo: APD.nombreDeArchivo(archivo, persona(a), x.nombre_original), blob: x.blob, de_prueba: true,
              folio: s ? s.folio : null });
          }
          break;
        }
        case 'repuesta': {
          if (ri < 0 || d.reposicion[ri].estado !== 'acta_aceptada' || !vigente(a)) break;
          // Por deterioro, el personal recibe la deteriorada al entregar la nueva (la base: sin_credencial_devuelta)
          const devuelta = d.reposicion[ri].motivo === 'deterioro';
          if (devuelta && e.devuelta !== true) break;
          // La factura con lo leído de su XML, como la base (apd.factura_alta y apd.reposicion_cambio): un folio fiscal que
          // no está registrado, emitida por la Secretaría, en una sola exhibición y por la cuota indicada
          const xf = facturaDe(e.factura);
          if (!xf || APD.reglaFacturaReposicion(d, d.reposicion[ri], xf).error) break;
          const factura = Object.assign({ id: `prueba-${xf.folio_fiscal}`, registrada_por: e.por || '', registrada_en: en,
            xml_nombre_original: (e.factura && e.factura.xml_nombre) || 'factura.xml', de_prueba: true }, xf);
          d.factura = (d.factura || []).concat([factura]);
          ponR({ estado: 'repuesta', factura_id: factura.id, repuesta_en: APD.diaDe(en), repuesta_por: e.por || '', credencial_devuelta: devuelta });
          break;
        }
        default:
          danado();
      }
    };
  }

  function mezcla(datos) {
    let danados = 0;
    const danado = () => { danados += 1; };
    /* Sólo lo que tiene forma de registro; lo demás se cuenta (F4 A6) */
    const conForma = (lista, valido) => (lista || []).filter((x) => { const si = valido(x); if (!si) danado(); return si; });
    const porFolioConForma = (t) => Object.fromEntries(Object.entries(t).map(([f, l]) => [f, conForma(l, (x) => conTexto(x, 'en'))]).filter(([, l]) => l.length));
    return Promise.all([cuentas(), solicitudes(), todosLosDocumentos()]).then(([cuentasLeidas, solsLeidas, docsLeidos]) => {
      const listaCuentas = conForma(cuentasLeidas, (c) => conTexto(c, 'curp') && Boolean(c.id));
      // Una solicitud guardada necesita su folio y sus envíos; si no es de los ficticios (la crea la prueba), su primer
      // envío con la persona (sin ella, la base no la crea). El reenvío de una ficticia no la necesita.
      const ficticias = new Set((datos.solicitud || []).map((s) => s.folio));
      const registros = conForma(solsLeidas, (r) => {
        if (!conTexto(r, 'folio')) return false;
        const envios = Array.isArray(r.envios) ? r.envios : [r];
        return envios.length > 0 && envios.every(esObjeto) && (ficticias.has(r.folio) || esObjeto(envios[0].persona));
      });
      const docs = conForma(docsLeidos, (a) => conTexto(a, 'folio') && conTexto(a, 'cargado_en'));
      const revisiones = porFolioConForma(listaPorFolio(CLAVES.revisiones));
      const cotejos = porFolioConForma(listaPorFolio(CLAVES.cotejos));
      const facturas = porFolioConForma(listaPorFolio(CLAVES.facturas));
      const excepciones = porFolioConForma(listaPorFolio(CLAVES.excepciones));
      const perfiles = Object.fromEntries(Object.entries(leePerfiles()).filter(([, v]) => { if (!esObjeto(v)) danado(); return esObjeto(v); }));
      // Pase de lista y exámenes en línea, en la misma línea de tiempo que los grupos y la asistencia
      const lista = paseDeLista();
      const examenes = codigosExamen(danado).filter((r) => r.terminado_en && !r.reemplazado_por && !r.suspendido);
      const eventosGrupo = conForma(eventosGrupos(), (e) => conTexto(e, 'tipo') && conTexto(e, 'en'))
        .concat(conForma(Object.entries(lista), ([, r]) => conTexto(r, 'en')).map(([insId, r]) => ({ tipo: 'pase', en: r.en, inscripcion_id: insId, presente: r.presente, por: r.por })))
        .concat(examenes.filter((r) => typeof r.terminado_en === 'string').map((r) => ({ tipo: 'examen', en: r.terminado_en, registro: r })));
      // Todos los folios con algo guardado: también los que sólo tienen documentos sueltos, como la corrección de una
      // cita en pausa de una solicitud ficticia (auditoría 2026-10-18, C1)
      const docsDe = {};
      for (const a of docs) (docsDe[a.folio] = docsDe[a.folio] || []).push(a);
      const folios = [...new Set([...registros.map((r) => r.folio), ...Object.keys(docsDe), ...Object.keys(revisiones), ...Object.keys(cotejos), ...Object.keys(excepciones)])];
      const eventosAcred = conForma(eventosAcreditaciones(), (e) => conTexto(e, 'tipo') && conTexto(e, 'en') && (conTexto(e, 'numero') || (['emitida', 'emitir'].includes(e.tipo) && conTexto(e, 'folio'))));
      const correcciones = conForma(eventosCorreccion(), (e) => conTexto(e, 'en') && conTexto(e, 'solicitante_id') && ['nombre', 'curp', 'correo', 'adscripcion', 'estudios'].includes(e.dato));
      if (!listaCuentas.length && !folios.length && !Object.keys(perfiles).length && !eventosGrupo.length && !eventosAcred.length && !correcciones.length) return Object.assign({}, datos, { prueba_ignorados: danados });
      const d = Object.assign({}, datos, { solicitud: datos.solicitud.slice(), solicitante: datos.solicitante.slice(), documento: datos.documento.slice(),
        revision: datos.revision.slice(), fotografia: datos.fotografia.slice(), cita: (datos.cita || []).slice(),
        grupo: datos.grupo.slice(), inscripcion: datos.inscripcion.slice(), asistencia: datos.asistencia.slice(), examen: (datos.examen || []).slice(),
        carrera: (datos.carrera || []).slice(), factura: (datos.factura || []).slice(), correccion: (datos.correccion || []).slice(),
        acreditacion: datos.acreditacion.slice(), reposicion: (datos.reposicion || []).slice(), estado_acreditacion: Object.assign({}, datos.estado_acreditacion),
        verificacion_publica: (datos.verificacion_publica || []).slice() });
      const t = reloj(datos);
      // ¿Ese folio fiscal ya amparó una credencial repuesta (en los ficticios o en esta prueba, antes de la hora dada)?
      // (Desde el bloque 3 de facturación la de los ficticios ya está en datos.factura; aquí, las de esta prueba.)
      const folioDeReposicion = (ff, antesDe) => eventosAcreditaciones().some((e) => esObjeto(e) && e.tipo === 'repuesta'
        && (facturaDe(e.factura) || {}).folio_fiscal === ff && (!antesDe || t.ms(e.en) < t.ms(antesDe)));
      const { alCorte, mayor } = t;
      // Cuentas: una del registro anterior queda activa; una nueva se agrega como persona de la prueba (la cuenta se
      // crea el día simulado, no después de su propia solicitud: C 5.3)
      for (const c of listaCuentas) {
        if (!c.curp) continue;
        const i = d.solicitante.findIndex((x) => x.curp === c.curp);
        if (i >= 0) d.solicitante[i] = Object.assign({}, d.solicitante[i], c.persona, { id: d.solicitante[i].id, estado: d.solicitante[i].estado === 'bloqueada' ? 'bloqueada' : 'activa' }); // cambiar la contraseña no desbloquea
        else d.solicitante.push(Object.assign({ numero_expediente: null }, c.persona, { id: c.id, curp: c.curp, estado: 'activa', creada_en: alCorte(c.creada_en), de_prueba: true }));
      }
      // Cambios de «Mi perfil»
      d.solicitante = d.solicitante.map((p) => (perfiles[p.id] ? Object.assign({}, p, perfiles[p.id]) : p));
      const registroDe = Object.fromEntries(registros.map((r) => [r.folio, r]));
      const persona = (id) => d.solicitante.findIndex((x) => x.id === id);
      const cambiaPersona = (id, cambios) => { const i = persona(id); if (i >= 0) d.solicitante[i] = Object.assign({}, d.solicitante[i], cambios); };
      /* Un renglón de «Corregir un dato» (apd.correccion), como lo deja apd.anotar_correccion */
      const anotaCorreccion = (r) => d.correccion.push(Object.assign({ solicitud_id: null, perfil: '', de_prueba: true }, r));
      // «Corregir un dato»: nombre y CURP (bloque 2), y el correo (P242)
      const mayus = (v) => String(v || '').trim().replace(/\s+/g, ' ').toLocaleUpperCase('es-MX');
      const corrigePersona = (x) => {
        const i = persona(x.solicitante_id);
        const motivo = String(x.motivo || '').trim();
        if (i < 0 || !global.APD.corrigeDatos(d, x.perfil) || motivo.length < 10 || !['cita', x.dato === 'correo' ? 'sede' : 'soporte'].includes(x.pedida_en)) return;
        const p = d.solicitante[i];
        let antes; let despues; let cambios;
        if (x.dato === 'nombre') {
          cambios = { nombre: mayus(x.nombre), primer_apellido: mayus(x.primer_apellido), segundo_apellido: mayus(x.segundo_apellido) || null };
          if (!cambios.nombre || !cambios.primer_apellido) return;
          antes = global.APD.nombreCompleto(p);
          despues = global.APD.nombreCompleto(Object.assign({}, p, cambios));
        } else if (x.dato === 'correo') {
          const correo = String(x.correo || '').trim().toLowerCase();
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo) || x.identidad !== true || p.estado !== 'activa' || global.APD.correoEnUso(d, correo, p)) return;
          // Si la persona lo cambió después en «Mi perfil», queda el suyo y aquí sólo el historial
          const propio = esObjeto(perfiles[p.id]) && String(perfiles[p.id].correo_en || '') > x.en;
          cambios = propio ? {} : { correo };
          antes = conTexto(x, 'antes') ? x.antes : p.correo;
          despues = correo;
        } else {
          const curp = mayus(x.curp);
          // La forma de la CURP (como apd.solicitante, curp_formato) y sin otra cuenta con ella (solicitante_curp_uk)
          if (!/^[A-Z][AEIOUX][A-Z]{2}\d{6}[HMX][A-Z]{2}[B-DF-HJ-NP-TV-Z]{3}[0-9A-Z]\d$/.test(curp) || d.solicitante.some((o) => o.id !== p.id && o.curp === curp)) return;
          cambios = { curp };
          antes = p.curp;
          despues = curp;
        }
        if (antes === despues) return;
        d.solicitante[i] = Object.assign({}, p, cambios);
        // La consulta pública dice el nombre de ahora (la base: vista verificacion_publica; auditoría 2026-12-29, C8-01)
        if (x.dato === 'nombre') {
          const suyas = d.acreditacion.filter((y) => y.solicitante_id === p.id).map((y) => y.numero);
          d.verificacion_publica = d.verificacion_publica.map((v) => (suyas.includes(v.numero) ? Object.assign({}, v, { nombre: despues }) : v));
        }
        anotaCorreccion({ solicitante_id: p.id, dato: x.dato, valor_anterior: antes, valor_nuevo: despues, motivo, pedida_en: x.pedida_en,
          corregida_por: x.por || '', perfil: x.perfil || '', corregida_en: alCorte(x.en) });
      };
      const citaEn = (fecha, hora) => `${fecha}T${hora || '09:00'}:00-06:00`;
      const hoy = datos.fecha_corte || global.APD.hoy(datos);
      const momentoDe = (k) => ((d.requisito || []).find((r) => r.clave === k) || {}).momento;
      /* Perfil del dictaminador y experiencia mínima de una solicitud, con el catálogo de carreras de ahora (el de la base,
         con lo que el personal clasificó en la prueba) */
      const conPerfil = (x) => {
        if (x.tipo_acreditacion !== 'dictaminador') return x;
        const pf = global.APD.perfilAcademico(d, x.nivel_estudios, x.estatus_estudios, x.carrera);
        return Object.assign({}, x, { perfil_academico: pf ? pf.perfil : null, experiencia_minima: pf ? pf.minimo : null });
      };
      /* La clasificación de una carrera en la revisión (P62) queda en el catálogo (apd.carrera.grupo) y la base recalcula el
         perfil de las solicitudes abiertas con esa carrera (apd.carrera_clasificada; auditoría «intentar romperlo», F2 M3) */
      const ABIERTAS = ['borrador', 'enviada', 'con_observaciones'];
      function clasifica(carrera, grupo) {
        const norm = global.APD_PERFIL_ACADEMICO.normaliza;
        const n = norm(carrera);
        if (!n || !['afin', 'disciplina_afin', 'no_afin'].includes(grupo)) return;
        const i = d.carrera.findIndex((x) => x.nombre_normalizado === n);
        if (i >= 0) d.carrera[i] = Object.assign({}, d.carrera[i], { grupo });
        else d.carrera.push({ id: `prueba-carrera:${n}`, nombre: String(carrera).trim(), nombre_normalizado: n, grupo, activa: true, de_prueba: true });
        d.solicitud = d.solicitud.map((x) => (x.tipo_acreditacion === 'dictaminador' && ABIERTAS.includes(x.estado) && norm(x.carrera) === n ? conPerfil(x) : x));
      }
      const nombreReq = (k) => ((d.requisito || []).find((r) => r.clave === k) || {}).nombre || k;
      /* EXP-AAAA-NNNN: el siguiente del año, con lo asignado hasta ese momento (el formato de APD_PERSONAL.siguienteExpediente) */
      const siguienteExpediente = () => {
        const anio = String(hoy).slice(0, 4);
        const n = d.solicitante.map((x) => String(x.numero_expediente || '').match(new RegExp(`^EXP-${anio}-(\\d+)$`))).filter(Boolean).map((m) => Number(m[1]));
        return `EXP-${anio}-${String((n.length ? Math.max(...n) : 0) + 1).padStart(4, '0')}`;
      };

      /* ¿Tiene la persona otra solicitud activa de ese tipo al enviar ésta? (la base: solicitud_una_activa y la regla
         solicitud_activa). En la línea de tiempo, lo de ahora es lo que había en ese momento. */
      const FINALES = global.APD.FINALES;
      const otraActiva = (pid, tipo) => d.solicitud.some((o) => o.solicitante_id === pid && o.tipo_acreditacion === tipo && !FINALES.includes(o.estado));

      /* La línea de tiempo: cada hecho con su hora real, qué es y cómo se aplica. A la misma hora, en el orden de siempre:
         la solicitud, «Corregir un dato», los grupos y las acreditaciones. */
      const linea = [];
      const anota = (en, orden, que, aplica) => { const x = t.ms(en); linea.push({ ms: Number.isNaN(x) ? Infinity : x, orden, que, aplica }); };
      const grupos = aplicaGrupos(d, t);
      for (const folio of folios) {
        const r = registroDe[folio];
        const envios = r ? (r.envios || [r]) : [];
        const primero = envios[0];
        let i = d.solicitud.findIndex((x) => x.folio === folio);
        if (i < 0 && !primero) continue; // algo guardado de una solicitud que ya no existe
        // Un envío nuevo con el folio de una solicitud que ya existe (otra pestaña lo calculó igual): la base no lo admite
        // (solicitud_folio_uk); no es un reenvío de aquélla (auditoría «intentar romperlo», bloque 2)
        if (i >= 0 && primero && primero.existente === false) continue;
        const nueva = i < 0;
        let visto = nueva ? null : d.solicitud[i].estado_desde; // su estado_desde después de su último hecho
        const crea = () => {
          // Lo que el calendario ya cerró (un grupo que terminó) deja de contar como trámite activo
          grupos.avanza();
          // Solicitud nueva de la prueba: entra enviada (su primer envío); un reenvío posterior es otro evento «envio»
          let p = d.solicitante.find((x) => x.id === primero.persona.id) || d.solicitante.find((x) => x.curp === primero.persona.curp);
          // Sin persona no hay solicitud (auditoría «intentar romperlo», F1 2: un envío sin sesión creaba una solicitud de
          // «prueba:undefined»); la base exige solicitante_id
          if (!p && !primero.persona.curp) return;
          const sinCuenta = !p;
          if (sinCuenta) p = Object.assign({ id: `prueba:${primero.persona.curp || primero.folio}`, estado: 'activa', de_prueba: true }, primero.persona);
          const enviada = alCorte(primero.enviada_en);
          // Las reglas de la base al iniciar una solicitud (apd.solicitud_alta): una sola activa por persona y tipo (F1 3:
          // dos pestañas enviaban dos solicitudes de poda), y la elegibilidad por sus acreditaciones (apd.comprobar_elegibilidad)
          if (otraActiva(p.id, primero.tipo_acreditacion)) return;
          const op = (global.APD.opciones(Object.assign({}, d, { solicitud: [] }), p) || {})[primero.tipo_acreditacion];
          if (!op || !op.disponible || op.modalidad !== primero.modalidad) return;
          if (sinCuenta) d.solicitante.push(p);
          const perfil = primero.tipo_acreditacion === 'dictaminador' ? global.APD.perfilAcademico(d, primero.nivel_estudios, primero.estatus_estudios, primero.carrera) : null;
          d.solicitud.push({ id: `prueba:${primero.folio}`, folio: primero.folio, solicitante_id: p.id, estado: 'enviada', estado_desde: enviada,
            enviada_en: enviada, creada_en: enviada, tipo_acreditacion: primero.tipo_acreditacion, modalidad: primero.modalidad,
            nivel_estudios: primero.nivel_estudios, carrera: primero.carrera, carrera_tecnica: primero.carrera_tecnica || null, estatus_estudios: primero.estatus_estudios,
            anios_experiencia: primero.anios_experiencia, perfil_academico: perfil ? perfil.perfil : null, experiencia_minima: perfil ? perfil.minimo : null,
            // La adscripción que respondió en la solicitud (decisión 2026-12-11); lo guardado antes la traía en la persona
            ...adscripcionDel(primero),
            factura_con_datos: typeof primero.factura_con_datos === 'boolean' ? primero.factura_con_datos : null,
            acreditacion_anterior_id: primero.acreditacion_anterior_id || null, pago_referencia: primero.folio.replace(/-/g, ''), de_prueba: true });
          i = d.solicitud.length - 1;
          visto = enviada;
        };
        const id = nueva ? `prueba:${primero.folio}` : d.solicitud[i].id;
        let s = nueva ? null : d.solicitud[i];
        const pon = (cambios) => { s = Object.assign({}, s, cambios); d.solicitud[i] = s; };
        const docsVigentes = () => d.documento.filter((x) => x.solicitud_id === id && x.vigente);
        const marcaDoc = (k, cambios) => { d.documento = d.documento.map((x) => (x.solicitud_id === id && x.vigente && x.requisito === k ? Object.assign({}, x, cambios) : x)); };
        /* Reloj de la solicitud: cada hecho después del anterior (y de lo que ya traían los ficticios), y lo de una cita
           no antes de su hora (C 5.1) */
        let ultimo = s ? s.estado_desde : null;
        const fecha = (iso, minimo) => {
          let x = mayor(alCorte(iso), minimo);
          if (ultimo && t.ms(x) <= t.ms(ultimo)) x = new Date(t.ms(ultimo) + 1000).toISOString();
          ultimo = x;
          return x;
        };

        const eventos = [
          ...(docsDe[folio] || []).map((a) => ({ tipo: 'doc', en: a.cargado_en, a })),
          ...envios.map((x) => ({ tipo: 'envio', en: x.guardada_en, r: x })),
          ...(revisiones[folio] || []).map((rev) => ({ tipo: 'revision', en: rev.en, rev })),
          ...(cotejos[folio] || []).map((c) => ({ tipo: 'cotejo', en: c.en, c })),
          ...(facturas[folio] || []).map((f) => ({ tipo: 'factura', en: f.en, f })),
          ...(excepciones[folio] || []).map((x) => ({ tipo: 'excepcion', en: x.en, x }))
        ].filter((e) => e.en).sort((x, y) => String(x.en).localeCompare(String(y.en)) || ORDEN_TIPO[x.tipo] - ORDEN_TIPO[y.tipo]);
        if (nueva) anota(eventos.length ? eventos[0].en : primero.enviada_en, 0, `la solicitud ${folio}`, crea);
        for (const e of eventos) {
          anota(e.en, 0, `la solicitud ${folio}`, () => {
            if (i < 0) return; // la base no la habría creado
            // Lo que le pasó desde su hecho anterior: entró a un grupo, presentó el examen, se corrigió un dato…
            s = d.solicitud[i];
            if (s.estado_desde !== visto) ultimo = mayor(ultimo, s.estado_desde);
            aplicaHecho(e);
            visto = s.estado_desde;
          });
        }

        // dia: el del primer envío, para sus documentos (la persona los cargó antes de enviar; el acuse los lista, B3-01)
        const cargaDoc = (a, dia) => {
          const en = dia || fecha(a.cargado_en);
          d.documento = d.documento.map((x) => (x.solicitud_id === id && x.requisito === a.requisito && x.vigente ? Object.assign({}, x, { vigente: false }) : x));
          d.documento.push({ solicitud_id: id, requisito: a.requisito, vigente: true, estado: a.estado || 'pendiente', observacion: '',
            cargado_en: en, cargado_real: a.cargado_en, cargado_por: a.cargado_por || 'persona', motivo: a.motivo || null,
            nombre_original: a.nombre_original, tamano_bytes: a.tamano_bytes, tipo_mime: a.tipo_mime, blob: a.blob, de_prueba: true });
        };
        // Los archivos de un envío van con su envío (misma hora): si la base rechaza el envío, tampoco quedan sus archivos
        const horasDeEnvio = new Set(envios.map((x) => x.guardada_en));
        const delEnvio = (a) => Boolean(a.envio) && horasDeEnvio.has(a.cargado_en);
        function aplicaHecho(e) {
          if (e.tipo === 'doc') {
            if (!delEnvio(e.a)) cargaDoc(e.a);
          } else if (e.tipo === 'envio') {
            // La máquina de estados de la base (apd.solicitud_cambio): sólo se envía una solicitud en borrador o con
            // observaciones (auditoría «intentar romperlo», F1 4: una pestaña vieja reenviaba una solicitud ya validada y
            // la regresaba a revisión). El primer envío de una solicitud nueva de la prueba es el que la crea.
            const primerEnvio = nueva && e.r === primero;
            if (!primerEnvio && !['borrador', 'con_observaciones'].includes(s.estado)) return;
            for (const a of docsDe[folio] || []) if (delEnvio(a) && a.cargado_en === e.r.guardada_en) cargaDoc(a, primerEnvio ? s.enviada_en : null);
            // Envío o reenvío: vuelve a revisión documental con lo que la persona corrigió (estudios, experiencia) y la
            // adscripción que respondió en la solicitud (decisión 2026-12-11), como la base al pasar a «enviada»; en dictaminador se recalculan el
            // perfil y la experiencia mínima (decisión 2026-10-16, opción C; auditoría «intentar romperlo», F1 5). Sólo lo
            // que el envío trae: un envío sin un campo no lo borra.
            const env = e.r || {};
            const corregido = {};
            for (const k of ['nivel_estudios', 'carrera', 'carrera_tecnica', 'estatus_estudios', 'anios_experiencia']) if (k in env) corregido[k] = env[k];
            const ads = adscripcionDel(env);
            if (ads.adscripcion) Object.assign(corregido, ads);
            if (typeof env.factura_con_datos === 'boolean') corregido.factura_con_datos = env.factura_con_datos;
            // envio_real: la hora real del envío, que no depende de la fecha simulada; marca la vuelta de revisión (bloque 2)
            // Una solicitud que estaba en borrador se envía aquí por primera vez (la base: enviada_en)
            const en = fecha(env.estado_desde || e.en);
            pon(Object.assign(conPerfil(Object.assign({}, s, corregido)), { estado: 'enviada', estado_desde: en, enviada_en: s.enviada_en || en, envio_real: e.r.guardada_en || null, de_prueba: true, cotejo_pausa: null }));
          } else if (e.tipo === 'revision') {
            // Revisión del personal: la persona ve el resultado en «Mis trámites» como lo dejaría la base
            const rev = e.rev;
            const rd = rev.datos || {};
            const RESULTADO = { validada: 'validada_en_linea', con_observaciones: 'con_observaciones', rechazada: 'rechazada' };
            if (s.estado !== 'enviada' || !RESULTADO[rev.resultado]) return;
            // La revisión es de la vuelta que se abrió: si la solicitud cambió desde entonces (la persona la reenvió con un
            // documento nuevo que nadie abrió), no se aplica (auditoría «intentar romperlo», F2 A2). La vuelta se reconoce por
            // la hora real de su envío (o, en una solicitud ficticia que no se ha reenviado, por su estado_desde), que no
            // cambia con la fecha simulada. Lo guardado antes del bloque 2 no trae «desde» y se aplica como antes.
            if (rev.desde && rev.desde !== (s.envio_real || s.estado_desde)) return;
            if (rd.clasificacion && s.perfil_academico === 'por_clasificar') { clasifica(s.carrera, rd.clasificacion); s = d.solicitud[i]; }
            const en = fecha(rev.en);
            // registrada_en: la hora real con que la guardó la pantalla, para que la bandeja y la pantalla que la guardó
            // sepan si se aplicó (F2 M1)
            d.revision.push({ solicitud_id: id, revisor: rev.revisor, resultado: rev.resultado, revisada_en: en, observacion_general: rd.mensaje_general || rd.motivo_rechazo || '',
              texto: rev.texto || '', registrada_en: rev.en, de_prueba: true });
            for (const x of docsVigentes()) {
              const dec = rd[`decision_${x.requisito}`];
              if (dec) marcaDoc(x.requisito, { estado: dec, observacion: dec === 'con_observacion' ? rd[`observacion_${x.requisito}`] || '' : '', revisado_en: en, revisado_por: rev.revisor });
            }
            // Con observaciones después de la última oportunidad para corregir, la base la cierra en lugar de regresarla
            // (apd.solicitud_cambio; ajustes del equipo, 25/10/2026): la revisión que se acaba de agregar ya cuenta
            const cierra = rev.resultado === 'con_observaciones' && global.APD.correccionesUsadas(d, s) > global.APD.oportunidadesCorreccion(d);
            pon({ estado: cierra ? 'concluida_sin_atender' : RESULTADO[rev.resultado], estado_desde: en,
              estado_antes_cierre: cierra || rev.resultado === 'rechazada' ? 'enviada' : null,
              cita_en: rev.resultado === 'validada' && rd.cita_fecha ? citaEn(rd.cita_fecha, rd.cita_hora) : s.cita_en,
              // La cuenta de inasistencias no se reinicia al volver a validar: la base cuenta todas (auditoría, A4)
              inasistencias: s.inasistencias,
              motivo_cierre: cierra ? global.APD.MOTIVO_SIN_OPORTUNIDADES : rev.resultado === 'rechazada' ? rd.motivo_rechazo || null : s.motivo_cierre });
            // Al validar, la base crea la cita pendiente (apd.solicitud_cita). Es una cita nueva después de corregir: ya no se
            // debe a la inasistencia, al pago ni al cambio de una anterior (auditoría 2026-12-29, C4-07)
            // El monto que se le indica con la cita, menos su reducción si la tiene autorizada (Liber, 29/12/2026)
            if (rev.resultado === 'validada') pon(Object.assign({ cita_motivo: null, cita_anterior: null },
              global.APD.montoAlValidar(d, s, rd.reduccion_autorizada ? rd.reduccion_autorizada === 'si' : s.reduccion_autorizada == null ? null : s.reduccion_autorizada)));
            if (rev.resultado === 'validada' && s.cita_en) abreCita(s.cita_en);
          } else if (e.tipo === 'cotejo') {
            aplicaCotejo(e.c);
          } else if (e.tipo === 'factura') {
            aplicaFactura(e.f);
          } else if (e.tipo === 'excepcion') {
            aplicaExcepcion(e.x);
          }
        }

        /* Citas de cotejo (apd.cita, decisiones 2026-10-17): la abierta (pendiente o en pausa) se cierra con lo que pasó;
           una cita nueva nace pendiente. Mismo vocabulario que la base. */
        /* La factura que carga facturación después de la cita (decisión D5 de Liber, 13/12/2026), con lo leído de su
           XML. Como la base (apd.documento_alta, apd.solicitud_cambio y apd.comprobar_factura): sólo con el pago verificado
           y sin factura; un folio fiscal no se repite con el de una credencial repuesta antes (folio_fiscal_repetido, E2-05),
           y una factura ya registrada sólo se liga a otra persona si es de gobierno y de la misma institución. Si no se
           aplica, su PDF tampoco queda. */
        function aplicaFactura(f) {
          const xf = facturaDe(f) || {};
          const ff = xf.folio_fiscal;
          const regla = ff && s.estado === 'lista_para_curso' && !s.factura_id && !folioDeReposicion(ff, f.en) ? global.APD.reglaFactura(d, s, xf) : { error: 'fuera de turno' };
          if (regla.error) {
            d.documento = d.documento.filter((x) => !(x.solicitud_id === id && x.requisito === 'factura_pago' && x.cargado_real === f.en));
            const previo = d.documento.filter((x) => x.solicitud_id === id && x.requisito === 'factura_pago').pop();
            if (previo && !d.documento.some((x) => x.solicitud_id === id && x.requisito === 'factura_pago' && x.vigente)) d.documento = d.documento.map((x) => (x === previo ? Object.assign({}, x, { vigente: true }) : x));
            return;
          }
          d.factura = d.factura || [];
          const factura = regla.factura || Object.assign({ id: `prueba-${ff}`, registrada_por: f.por || '', registrada_en: fecha(f.en),
            xml_nombre_original: f.xml_nombre || 'factura.xml', xml: f.xml || '', de_prueba: true }, xf);
          if (!regla.factura) d.factura.push(factura);
          pon({ factura_id: factura.id });
        }
        /* Excepciones del trámite (auditoría C8, decisiones D1-D4 de Liber del 20/12/2026), como la base:
             · cancelar_solicitud { quien: 'persona'|'personal', solicitante_id, motivo, perfil, por } (apd.solicitud_cambio):
               la persona, sólo la suya y hasta antes de su cotejo documental; el personal, en cualquier estado abierto,
               con motivo. Se cierra la cita abierta y sale de su grupo (apd.solicitud_cambio_registrar).
             · reprogramar { fecha, hora, motivo, perfil, por } (apd.solicitud_cambio y apd.solicitud_cita; decisión D2):
               con la cita por atender y antes de su día, hasta reprogramaciones_cita veces, con motivo, en día hábil,
               dentro del plazo y en un horario con lugar. La cita anterior queda «reprogramada» y no cuenta como
               inasistencia.
             · reabrir { motivo, origen, fecha, hora, perfil, por } (apd.solicitud_cambio; decisión D3): la Dirección o la
               administración, dentro del plazo, de vuelta al paso en que estaba; si regresa a la cita, con una nueva, y si
               se cerró por inasistencias, la última deja de contar.
             · desbloquear { motivo, perfil, por } (apd.solicitante_cambio; decisión D4): la Dirección o la administración.
             · regresar_cotejo { motivo, origen, fecha, hora, perfil, por } (23/12/2026): un cotejo documental concluido por
               error vuelve a «Cita asignada» con una cita nueva, antes de tener grupo; conserva su factura y su antigüedad.
             · quitar_factura { motivo, perfil, por } (23/12/2026; apd.factura_retirar): facturación o la administración,
               antes de tener grupo; el folio fiscal queda libre si no ampara a nadie más. */
        function aplicaExcepcion(x) {
          if (x.tipo === 'cancelar_solicitud') {
            const motivo = String(x.motivo || '').trim();
            if (FINALES.includes(s.estado) || s.estado === 'aprobada' || !motivo) return;
            if (x.quien === 'persona' && (x.solicitante_id !== s.solicitante_id || !global.APD.CANCELA_PERSONA.includes(s.estado))) return;
            if (x.quien !== 'persona' && (motivo.length < 10 || !global.APD.perfilesCancelanSolicitud(d).includes(x.perfil))) return;
            const en = fecha(x.en);
            d.cita = d.cita.map((c) => (c.solicitud_id === id && ['pendiente', 'en_pausa'].includes(c.resultado) ? Object.assign({}, c, { resultado: 'cancelada', observacion: `Solicitud cancelada: ${motivo}`, atendida_en: en }) : c));
            const enGrupo = d.inscripcion.find((y) => y.solicitud_id === id && y.activa);
            d.inscripcion = d.inscripcion.map((y) => (y === enGrupo ? Object.assign({}, y, { activa: false, baja_en: en, motivo_baja: `Solicitud cancelada: ${motivo}` }) : y));
            if (enGrupo) regresaSinMinimo(d, enGrupo.grupo_id, en);
            pon({ estado: 'cancelada', estado_desde: en, estado_antes_cierre: s.estado, motivo_cierre: motivo, cotejo_pausa: null, cancelada_por: x.quien === 'persona' ? 'persona' : 'personal', cancelada_real: x.en });
          } else if (x.tipo === 'reprogramar') {
            const motivo = String(x.motivo || '').trim();
            if (s.estado !== 'validada_en_linea' || motivo.length < 10 || !x.fecha || !x.hora) return;
            const abierta = d.cita.findIndex((c) => c.solicitud_id === id && c.resultado === 'pendiente' && global.APD.diaDe(c.programada_en) > hoy);
            if (abierta < 0 || d.cita.some((c) => c.solicitud_id === id && c.resultado === 'en_pausa')) return;
            const veces = d.cita.filter((c) => c.solicitud_id === id && c.resultado === 'reprogramada').length;
            if (veces >= (global.APD.parametro(d, 'reprogramaciones_cita') ?? 1)) return;
            const plazo = global.APD.plazoCita(d);
            if (!global.APD.esHabil(x.fecha) || x.fecha < plazo.desde || x.fecha > plazo.hasta) return;
            const nueva = citaEn(x.fecha, x.hora);
            const ocupadas = d.cita.filter((c) => ['pendiente', 'en_pausa'].includes(c.resultado) && t.ms(c.programada_en) === t.ms(nueva)).length;
            if (ocupadas >= (global.APD.parametro(d, 'citas_por_horario') || 2)) return;
            const anterior = d.cita[abierta].programada_en;
            d.cita[abierta] = Object.assign({}, d.cita[abierta], { resultado: 'reprogramada', observacion: `Reprogramada: ${motivo}`, atendida_por: x.por || '', atendida_en: fecha(x.en) });
            pon({ cita_anterior: anterior, cita_motivo: 'reprogramada', cita_en: nueva, reprogramada_motivo: motivo });
            d.cita.push({ solicitud_id: id, programada_en: nueva, resultado: 'pendiente', observacion: '', creada_en: fecha(x.en), de_prueba: true });
          } else if (x.tipo === 'reabrir') {
            grupos.avanza();
            s = d.solicitud[i];
            const motivo = String(x.motivo || '').trim();
            const destino = global.APD.destinoReapertura(s);
            if (!destino || !global.APD.reabre(d, x.perfil) || motivo.length < 10) return;
            if (hoy > global.APD.limiteReabrir(d, s.estado_desde)) return;
            const otra = d.solicitud.some((o) => o.id !== id && o.solicitante_id === s.solicitante_id && o.tipo_acreditacion === s.tipo_acreditacion
              && !global.APD.FINALES.includes(o.estado) && o.estado !== 'aprobada');
            if (otra) return;
            const en = fecha(x.en);
            const estadoAntes = s.estado;
            const cambios = { estado: destino, estado_desde: en, motivo_cierre: null, estado_antes_cierre: null, reabierta_motivo: motivo, cotejo_bloqueado: false };
            if (destino === 'validada_en_linea') {
              const plazo = global.APD.plazoCita(d);
              if (!x.fecha || !x.hora || !global.APD.esHabil(x.fecha) || x.fecha < plazo.desde || x.fecha > plazo.hasta) return;
              const nueva = citaEn(x.fecha, x.hora);
              if (d.cita.filter((c) => ['pendiente', 'en_pausa'].includes(c.resultado) && t.ms(c.programada_en) === t.ms(nueva)).length >= (global.APD.parametro(d, 'citas_por_horario') || 2)) return;
              // La última inasistencia deja de contar (apd.reabrir_aplicar)
              if (s.estado === 'concluida_sin_atender') {
                const ult = d.cita.map((c, k) => [c, k]).filter(([c]) => c.solicitud_id === id && c.resultado === 'no_se_presento' && !c.anulada)
                  .sort(([a], [b]) => t.ms(b.programada_en) - t.ms(a.programada_en))[0];
                if (ult) { d.cita[ult[1]] = Object.assign({}, ult[0], { anulada: true }); cambios.inasistencias = Math.max(0, (s.inasistencias || 1) - 1); }
              }
              Object.assign(cambios, { cita_en: nueva, cita_anterior: null, cita_motivo: null });
              d.cita.push({ solicitud_id: id, programada_en: nueva, resultado: 'pendiente', observacion: '', creada_en: en, de_prueba: true });
            }
            if (s.estado === 'sin_derecho_examen') {
              d.inscripcion = d.inscripcion.map((i) => (i.solicitud_id === id && i.activa ? Object.assign({}, i, { activa: false, baja_en: en, motivo_baja: `Solicitud reabierta: ${motivo}` }) : i));
            }
            pon(cambios);
            anotaCorreccion({ solicitante_id: s.solicitante_id, solicitud_id: id, dato: 'estado_solicitud', valor_anterior: (global.APD.ESTADOS[estadoAntes] || {}).texto || estadoAntes,
              valor_nuevo: (global.APD.ESTADOS[destino] || {}).texto || destino, motivo, pedida_en: x.origen || 'error_personal', corregida_por: x.por || '', perfil: x.perfil || '', corregida_en: en });
          } else if (x.tipo === 'regresar_cotejo') {
            const motivo = String(x.motivo || '').trim();
            if (s.estado !== 'lista_para_curso' || !global.APD.reabre(d, x.perfil) || motivo.length < 10 || !x.fecha || !x.hora) return;
            const plazo = global.APD.plazoCita(d);
            if (!global.APD.esHabil(x.fecha) || x.fecha < plazo.desde || x.fecha > plazo.hasta) return;
            const nueva = citaEn(x.fecha, x.hora);
            if (d.cita.filter((c) => ['pendiente', 'en_pausa'].includes(c.resultado) && t.ms(c.programada_en) === t.ms(nueva)).length >= (global.APD.parametro(d, 'citas_por_horario') || 2)) return;
            const en = fecha(x.en);
            pon({ estado: 'validada_en_linea', estado_desde: en, cita_en: nueva, cita_anterior: null, cita_motivo: null, cotejo_pausa: null, reabierta_motivo: motivo, lista_para_curso_en: s.lista_para_curso_en || s.estado_desde });
            abreCita(nueva);
            anotaCorreccion({ solicitante_id: s.solicitante_id, solicitud_id: id, dato: 'estado_solicitud', valor_anterior: global.APD.ESTADOS.lista_para_curso.texto,
              valor_nuevo: global.APD.ESTADOS.validada_en_linea.texto, motivo, pedida_en: x.origen || 'error_personal', corregida_por: x.por || '', perfil: x.perfil || '', corregida_en: en });
          } else if (x.tipo === 'quitar_factura') {
            const motivo = String(x.motivo || '').trim();
            const f = (d.factura || []).find((y) => y.id === s.factura_id);
            if (s.estado !== 'lista_para_curso' || !f || !global.APD.quitaFacturas(x.perfil) || motivo.length < 10) return;
            const en = fecha(x.en);
            pon({ factura_id: null });
            if (!d.solicitud.some((o) => o.factura_id === f.id)) d.factura = d.factura.filter((y) => y !== f);
            d.documento = d.documento.map((y) => (y.solicitud_id === id && y.requisito === 'factura_pago' && y.vigente ? Object.assign({}, y, { vigente: false }) : y));
            anotaCorreccion({ solicitante_id: s.solicitante_id, solicitud_id: id, dato: 'factura_quitada', valor_anterior: `${f.folio_fiscal}, a nombre de ${f.nombre_receptor}`,
              valor_nuevo: 'Sin factura', motivo, pedida_en: 'error_personal', corregida_por: x.por || '', perfil: x.perfil || '', corregida_en: en });
          } else if (x.tipo === 'desbloquear') {
            const p = d.solicitante[persona(s.solicitante_id)];
            if (!p || p.bloqueo_motivo !== 'identidad' || !global.APD.reabre(d, x.perfil) || String(x.motivo || '').trim().length < 10) return;
            cambiaPersona(s.solicitante_id, { estado: 'activa', bloqueo_motivo: null, desbloqueo_motivo: String(x.motivo).trim() });
          }
        }
        function abreCita(en) {
          d.cita.push({ solicitud_id: id, programada_en: en, resultado: 'pendiente', observacion: '', creada_en: s.estado_desde, de_prueba: true });
        }
        function aplicaCotejo(c) {
          if (s.estado !== 'validada_en_linea') return;
          const cd = c.datos || {};
          const abierta = d.cita.findIndex((x) => x.solicitud_id === id && ['pendiente', 'en_pausa'].includes(x.resultado));
          // Sin cita abierta, la cita ya se cerró (la base: cita_cerrada). Sólo lo guardado por versiones anteriores de la
          // prueba en una solicitud sin ninguna cita registrada se aplica como antes.
          if (abierta < 0 && d.cita.some((x) => x.solicitud_id === id)) return;
          const programada = abierta >= 0 ? d.cita[abierta].programada_en : c.cita_en;
          // Lo de dos pestañas con la misma cita (auditoría «intentar romperlo», F2 A3): lo registrado es de la cita que se
          // abrió, no de la cita nueva que otra pestaña acaba de dar; y desde la situación en que se abrió (pendiente o en
          // pausa, y la misma pausa). Como la base (apd.cita_cambio): una cita en pausa no pasa a «no se presentó» ni a
          // «no era la persona» (cita_transicion).
          if (abierta >= 0 && c.cita_en && t.ms(programada) !== t.ms(c.cita_en)) return;
          const deAhora = abierta >= 0 ? d.cita[abierta].resultado : 'pendiente';
          if (c.desde && c.desde !== deAhora) return;
          if (c.pausa_real && (!s.cotejo_pausa || s.cotejo_pausa.real !== c.pausa_real)) return;
          if (deAhora === 'en_pausa' && ['no_se_presento', 'cerrar', 'no_es_la_persona'].includes(c.resultado)) return;
          // Lo que pasó en una cita se registra su día, no antes (la base: cita_futura; auditoría «intentar romperlo», F2
          // A6). Sólo la prueba atiende una cita futura «como si fuera su día», marcada simulada (la fecha no avanza).
          if (global.APD.diaDe(programada) > hoy && !c.simulada) return;
          const noCoinciden = Object.keys(cd).filter((k) => k.startsWith('coincide_') && cd[k] === 'no').map((k) => k.slice(9));
          if (c.resultado === 'terminado') {
            // Terminar el cotejo exige que todos los documentos coincidan (la base: documentos_sin_cotejar). Al retomar una
            // pausa, el que no coincidió sólo cuenta si la persona cargó otro después (F2 A7); lo cotejado queda aceptado.
            if (noCoinciden.length) return;
            const pausa = s.cotejo_pausa;
            if (pausa && (pausa.docs || []).some((k) => !docsVigentes().some((x) => x.requisito === k && global.APD.cargadoTras(x, pausa)))) return;
            const coinciden = Object.keys(cd).filter((x) => x.startsWith('coincide_') && cd[x] === 'si').map((x) => x.slice(9));
            if (docsVigentes().some((x) => momentoDe(x.requisito) === 'en_linea' && x.estado !== 'aceptado' && !coinciden.includes(x.requisito))) return;
            // La factura ya no se carga en la cita: la carga facturación después (decisión D5 de Liber, 13/12/2026)
            for (const k of coinciden) marcaDoc(k, { estado: 'aceptado' });
          }
          // Factura a su nombre pedida en la cita (Liber, 20/12/2026): como la base (apd.solicitud_cambio, sin_constancia), sólo
          // si en línea pidió público en general y todavía no hay factura, y con su constancia ya cargada por el personal
          const aSuNombre = cd.factura_a_su_nombre === 'si' && ['terminado', 'otra_cita'].includes(c.resultado) && s.factura_con_datos === false && !s.factura_id;
          if (aSuNombre && !docsVigentes().some((x) => x.requisito === 'constancia_situacion_fiscal')) return;
          let en = fecha(c.en, programada);
          // La pausa vence al terminar el día simulado en que se puso: si después cambia la fecha de corte, no se corre con ella
          // (la cita futura atendida «como si fuera su día» se pausa ese día)
          const diaPausa = c.simulada ? global.APD.diaDe(programada) : c.dia;
          if (c.resultado === 'pausa' && diaPausa && global.APD.diaDe(en) > diaPausa) en = new Date(`${diaPausa}T18:59:59-06:00`).toISOString();
          // La observación de la cita (C 3.1): lo que no coincidió, documento por documento; la base la exige en una cita
          // en pausa, con observaciones o de otra persona (cita_observacion_ck) y la usa como motivo («Cotejo: …»)
          const observacion = [cd.nota_identidad, ...noCoinciden.map((k) => `${nombreReq(k)}: ${String(cd[`diferencia_${k}`] || '').trim()}`)]
            .map((x) => String(x || '').trim()).filter(Boolean).join('; ');
          const cierre = { resultado: EN_LA_BASE[c.resultado], atendida_por: c.atendio, cierra: c.resultado === 'cerrar', de_prueba: true,
            observacion: observacion || (abierta >= 0 ? d.cita[abierta].observacion : '') || '', pausada_en: c.resultado === 'pausa' ? en : undefined, atendida_en: c.resultado === 'pausa' ? null : en };
          if (cierre.pausada_en === undefined) delete cierre.pausada_en;
          if (abierta >= 0) d.cita[abierta] = Object.assign({}, d.cita[abierta], cierre);
          else d.cita.push(Object.assign({ solicitud_id: id, programada_en: c.cita_en }, cierre));
          // en_cotejo: marca propia de la prueba en el documento (la base lo sabe por la cita con observaciones de esa hora)
          const observa = () => { for (const k of noCoinciden) marcaDoc(k, { estado: 'con_observacion', observacion: cd[`diferencia_${k}`] || '', revisado_en: en, revisado_por: c.atendio, en_cotejo: true }); };
          // factura_en_cita: marca propia de la prueba (la base lo deja en su bitácora, «factura_a_su_nombre»)
          if (aSuNombre) {
            pon({ factura_con_datos: true, factura_en_cita: true });
            // Queda en «Corregir un dato» (bloque 2, 21/12/2026), con el motivo fijo de la cita
            anotaCorreccion({ solicitante_id: s.solicitante_id, solicitud_id: id, dato: 'factura', valor_anterior: 'A público en general', valor_nuevo: 'A su nombre',
              motivo: global.APD.MOTIVO_FACTURA_EN_CITA, pedida_en: 'cita', corregida_por: c.atendio || '', perfil: 'revision_cotejo', corregida_en: en });
          }
          switch (c.resultado) {
            case 'terminado': {
              // El expediente lo asigna la base al terminar el cotejo, consecutivo y sin huecos (apd.asignar_expediente): el
              // siguiente en orden de registro, no el que la pantalla anticipó al abrir (auditoría «intentar romperlo», F2
              // A4: dos ventanillas daban el mismo número a dos personas)
              const p = d.solicitante[persona(s.solicitante_id)] || {};
              cambiaPersona(s.solicitante_id, { numero_expediente: p.numero_expediente || siguienteExpediente() });
              // La fotografía de su cuenta queda confirmada (en la cita no se toma otra, decisión 2026-10-17)
              const f = d.fotografia.find((x) => x.solicitante_id === s.solicitante_id && x.vigente);
              if (f) d.fotografia = d.fotografia.map((x) => (x === f ? Object.assign({}, x, { estado: 'confirmada', confirmada_en: en, confirmada_por: c.atendio }) : x));
              else d.fotografia.push({ solicitante_id: s.solicitante_id, vigente: true, origen: 'en_linea', estado: 'confirmada', confirmada_en: en, confirmada_por: c.atendio, de_prueba: true });
              cambiaPersona(s.solicitante_id, { foto_nueva: false });
              pon({ estado: 'lista_para_curso', estado_desde: en, lista_para_curso_en: s.lista_para_curso_en || en, cotejo_pausa: null });
              break;
            }
            case 'pausa':
              observa();
              pon({ cotejo_pausa: { desde: en, real: c.en, cita_en: c.cita_en, docs: noCoinciden } });
              break;
            case 'con_observaciones':
              // Como la base (apd.cita_aplicar): la cita queda «con observaciones» y la solicitud regresa a corregir. No es
              // una revisión: la base no la crearía (C 3.2); el historial lo lee de la cita.
              observa();
              pon({ estado: 'con_observaciones', estado_desde: en, cotejo_pausa: null });
              break;
            case 'no_se_presento':
              pon({ inasistencias: (s.inasistencias || 0) + 1, cita_anterior: c.cita_en, cita_motivo: 'inasistencia', cita_en: citaEn(cd.cita_fecha, cd.cita_hora) });
              abreCita(s.cita_en);
              break;
            case 'otra_cita':
              pon({ cita_anterior: c.cita_en, cita_motivo: 'sin_pago', cita_en: citaEn(cd.cita_fecha, cd.cita_hora), cotejo_pausa: null });
              abreCita(s.cita_en);
              break;
            case 'cerrar':
              // El mismo motivo que escribe la base (03-apd-reglas.sql): «Mis trámites» lo distingue por él (alta 5)
              pon({ estado: 'concluida_sin_atender', estado_desde: en, estado_antes_cierre: 'validada_en_linea', inasistencias: (s.inasistencias || 0) + 1,
                motivo_cierre: `No se presentó a su cita de cotejo documental ${(s.inasistencias || 0) + 1} veces.` });
              break;
            case 'no_es_la_persona':
              // No se atiende la cita; la solicitud se da por concluida (art. 36; auditoría C8, D4) y la cuenta queda
              // bloqueada hasta que la Dirección la desbloquee con motivo
              cambiaPersona(s.solicitante_id, { estado: 'bloqueada', bloqueo_motivo: 'identidad' });
              pon({ cotejo_bloqueado: true, estado: 'concluida_sin_atender', estado_desde: en, estado_antes_cierre: 'validada_en_linea',
                motivo_cierre: global.APD.MOTIVO_NO_ES_LA_PERSONA });
              break;
            default:
              break;
          }
        }
      }
      /* «Corregir un dato», bloque 3 (22/12/2026): la adscripción y los estudios de una solicitud enviada, antes de su
         grupo (apd.solicitud_cambio). La pantalla comprobó el estado al guardar; aquí, quién, el motivo y los valores. */
      const corrigeSolicitud = (x) => {
        const i = d.solicitud.findIndex((y) => y.id === x.solicitud_id && y.solicitante_id === x.solicitante_id);
        const motivo = String(x.motivo || '').trim();
        if (i < 0 || !global.APD.corrigeDatos(d, x.perfil) || motivo.length < 10 || !['cita', 'soporte'].includes(x.pedida_en)) return;
        const s0 = d.solicitud[i];
        let cambios;
        if (x.dato === 'adscripcion') {
          if (!global.APD.ADSCRIPCIONES_CLAVES.includes(x.adscripcion) || (x.adscripcion === 'independiente') !== !x.organizacion_id) return;
          const o = (d.organizacion || []).find((y) => y.id === x.organizacion_id);
          if (o && o.tipo !== x.adscripcion) return;
          cambios = { adscripcion: x.adscripcion, organizacion_id: x.organizacion_id || null, organizacion_nombre: o ? o.nombre : String(x.organizacion_nombre || '') };
        } else {
          if (!Object.keys(global.APD.NIVEL_TEXTO).includes(x.nivel_estudios)) return;
          cambios = { nivel_estudios: x.nivel_estudios, carrera: x.carrera || null, carrera_tecnica: x.carrera_tecnica || null,
            estatus_estudios: x.estatus_estudios || null, anios_experiencia: x.anios_experiencia == null ? s0.anios_experiencia : Number(x.anios_experiencia) };
        }
        const s1 = conPerfil(Object.assign({}, s0, cambios, x.dato === 'adscripcion' ? global.APD.sinReduccion(d, s0, cambios) : null));
        const texto = x.dato === 'adscripcion' ? (y) => global.APD.adscripcionTexto(d, y) : global.APD.estudiosTexto;
        if (texto(s0) === texto(s1)) return;
        d.solicitud[i] = s1;
        anotaCorreccion({ solicitante_id: s0.solicitante_id, solicitud_id: s0.id, dato: x.dato, valor_anterior: texto(s0), valor_nuevo: texto(s1),
          motivo, pedida_en: x.pedida_en, corregida_por: x.por || '', perfil: x.perfil || '', corregida_en: alCorte(x.en) });
      };
      for (const x of correcciones) anota(x.en, 1, `una corrección (${x.dato})`, () => (['adscripcion', 'estudios'].includes(x.dato) ? corrigeSolicitud(x) : corrigePersona(x)));
      for (const x of eventosGrupo) anota(x.en, 2, `un evento de grupos (${x.tipo})`, () => grupos.aplica(x));
      const acreditacion = aplicaAcreditaciones(d, t, danado, docsDe);
      for (const x of eventosAcred) anota(x.en, 3, `un evento de acreditaciones (${x.tipo})`, () => acreditacion(x));

      /* Cada hecho por su cuenta (F4 A6): si uno no se puede aplicar, todo queda como estaba antes de él y siguen los demás.
         Lo que un hecho cambia: estas listas de d. */
      const LISTAS = ['solicitud', 'solicitante', 'documento', 'revision', 'cita', 'fotografia', 'carrera', 'inscripcion', 'grupo', 'asistencia', 'examen',
        'curso', 'factura', 'correccion', 'acreditacion', 'reposicion', 'verificacion_publica'];
      for (const x of linea.sort((a, b) => (a.ms === b.ms ? 0 : a.ms - b.ms) || a.orden - b.orden)) {
        const antes = Object.fromEntries(LISTAS.map((k) => [k, d[k].slice()]));
        antes.estado_acreditacion = Object.assign({}, d.estado_acreditacion);
        try {
          x.aplica();
        } catch (error) {
          Object.assign(d, antes);
          danado();
          if (global.console) global.console.warn(`Versión de prueba: no se pudo aplicar lo guardado de ${x.que}; se ignora.`, error);
        }
      }
      grupos.avanza();
      /* El examen suspendido y sin código nuevo (auditoría 2026-12-29, C7-03): «Mis trámites», la ficha del grupo y el
         concentrado de asistencia lo dicen; en el SIA sale de su registro de examen (docs/contrato-api.json) */
      const suspendidos = new Map(codigosExamen().filter((r) => esObjeto(r.suspendido) && !r.reemplazado_por && !r.terminado_en && !r.anulado).map((r) => [r.inscripcion_id, r.suspendido]));
      if (suspendidos.size) d.inscripcion = d.inscripcion.map((i) => (suspendidos.has(i.id) ? Object.assign({}, i, { examen_suspendido: { motivo: suspendidos.get(i.id).motivo, en: suspendidos.get(i.id).en } }) : i));
      d.prueba_ignorados = danados;
      return d;
    }).catch((e) => {
      // Último recurso: si lo guardado no se pudo leer en absoluto, se ven los ficticios solos y el menú de pruebas lo dice
      if (global.console) global.console.warn('Versión de prueba: no se pudo aplicar lo guardado en este navegador.', e);
      return Object.assign({}, datos, { prueba_ignorados: danados + 1 });
    });
  }

  /* Una fecha y hora real, en el día simulado de la prueba (el acuse de la solicitud: F4 M7) */
  function alCorte(datos, iso) { return datos && datos.fecha_corte ? reloj(datos).alCorte(iso) : iso; }

  global.APD_ARCHIVOS_PRUEBA = {
    CLAVES, caduca, comoLista, listaPorFolio, excepciones: () => listaPorFolio(CLAVES.excepciones), eventosCorreccion, guardaCorreccion, retiraCorreccion, cierraPorCorreo, eventosGrupos, alCambiar, avisaCambio, alCorte, PREGUNTAS_BANCO,
    guardaEnvio, retiraEnvio, guardaDocumento, quitaDocumento, documentos, borraDocumentos, guardaFoto, foto,
    guardaCuenta, cuenta, contrasenaValida, guardaPerfil, borraTodo, borraPestana, guardado, mezcla,
    guardaMaterial, mezclaMaterial, ignorados, eventosAcreditaciones, guardaEventoAcreditacion, retiraEventoAcreditacion,
    inicioSimulado, eventosConfiguracion, guardaEventoConfiguracion, retiraEventoConfiguracion, conConfiguracion
  };
}(window));
