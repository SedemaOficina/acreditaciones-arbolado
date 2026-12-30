/* =========================================================
   personal.js · Lo común de las pantallas del personal de la Secretaría (etapa 2)

   A las personas del personal se les habla de usted (decisión 2026-10-16).

   ACCESO SIMULADO: en la versión de prueba no hay cuentas del personal. Las
   pantallas entran con un perfil ficticio: «revisión y cotejo» (la misma
   persona revisa en línea, atiende las citas de cotejo, arma los grupos y sube
   el material de estudio; decisión 2026-10-17, P27 y P92), «instructor»
   (asistencia y examen, INSTRUCTORA) o «capacitación» (el área de Instructores y
   Capacitación: asigna la persona instructora y confirma los grupos; ajustes del
   equipo, 25/10/2026). Los perfiles de emisión y consulta se simulan cuando
   existan sus pantallas. En la etapa 3 lo sustituye el acceso del SIA.

   Las decisiones que se registran en una prueba sólo se recuerdan en este
   navegador (localStorage, con las claves de APD_ARCHIVOS_PRUEBA.CLAVES):
   revisiones («apd.personal.revisiones») y citas de cotejo atendidas
   («apd.personal.cotejos»), una lista por folio, en orden; grupos y asistencia
   («apd.personal.grupos», una lista de eventos); el pase de lista y los
   exámenes los guarda el servidor simulado (app/examen-servidor.js).
   APD.cargar las aplica a los datos (app/archivos-prueba.js, mezcla).
   ========================================================= */
(function (global) {
  'use strict';
  const { el, estado } = APD;
  const A = global.APD_ARCHIVOS_PRUEBA;
  const CLAVE = A.CLAVES.revisiones;
  const COTEJOS = A.CLAVES.cotejos;

  /* Perfil ficticio de quien revisa y coteja (no es una persona real) */
  const REVISORA = { usuario: 'revision.prueba', nombre: 'María Ejemplo Revisora', perfil: 'Atención de trámites' };
  /* La sesión del personal (auditoría «intentar romperlo», bloque 2, F1 1): en la prueba no hay cuentas del personal, el
     perfil es fijo y no cambia en otra pestaña, así que no hay sesión que comprobar al guardar. En la etapa 3 cada
     guardado del personal lleva el usuario del SIA con que se abrió la pantalla y la API lo compara con la sesión (409). */

  /* El plazo de la revisión documental, en días hábiles (P199, 29/12/2026): dias_habiles_revision, el mismo que se le dice a
     la persona. En ámbar desde AVISO días hábiles antes de que venza; atrasada, al pasar el plazo. */
  const AVISO = 3;
  function plazoRevision(datos) {
    const plazo = APD.parametro(datos, 'dias_habiles_revision') || 10;
    return { plazo, ambar: Math.max(1, plazo - AVISO) };
  }

  /* Cada folio guarda su lista de revisiones (una solicitud puede revisarse varias veces: reenvíos, regreso del cotejo).
     Lo guardado antes de 0.27 era una sola revisión por folio: se lee como lista de una. */
  /* La última revisión APLICADA de cada folio, de las registradas en esta prueba: { texto, resultado, en }. Lo guardado que
     la base habría rechazado (dos pestañas: otra revisión ya se registró) no cuenta (auditoría «intentar romperlo», F2 M1:
     la bandeja y «Ya registró la revisión…» enseñaban una revisión que no se aplicó). */
  function revisiones(datos) {
    const folioDe = Object.fromEntries(datos.solicitud.map((s) => [s.id, s.folio]));
    const r = {};
    for (const x of datos.revision.filter((y) => y.de_prueba && y.registrada_en).sort((a, b) => String(a.registrada_en).localeCompare(String(b.registrada_en)))) {
      if (folioDe[x.solicitud_id]) r[folioDe[x.solicitud_id]] = { texto: x.texto, resultado: x.resultado, en: x.registrada_en };
    }
    return r;
  }
  function agrega(clave, folio, registro) {
    const t = A.listaPorFolio(clave);
    t[folio] = (t[folio] || []).concat([registro]);
    try { global.localStorage.setItem(clave, JSON.stringify(t)); return true; } catch (e) { return false; }
  }
  /* Retira un registro que la base no habría aplicado (se reconoce por su hora real «en») */
  function retira(clave, folio, en) {
    const t = A.listaPorFolio(clave);
    if (!t[folio]) return;
    t[folio] = t[folio].filter((x) => x.en !== en);
    if (!t[folio].length) delete t[folio];
    try { global.localStorage.setItem(clave, JSON.stringify(t)); } catch (e) { /* sin almacenamiento: la mezcla lo ignora */ }
  }
  function guardaRevision(folio, registro) { return agrega(CLAVE, folio, registro); }
  /* Citas de cotejo atendidas en la prueba: { resultado, datos, en, cita_en, desde, pausa_real, atendio } por folio */
  function guardaCotejo(folio, registro) { return agrega(COTEJOS, folio, registro); }
  const retiraRevision = (folio, en) => retira(CLAVE, folio, en);
  const retiraCotejo = (folio, en) => retira(COTEJOS, folio, en);
  /* Facturas que carga facturación después de la cita (decisión D5 de Liber, 13/12/2026): { en, datos (lo leído del XML),
     xml_nombre, por } por folio */
  const FACTURAS = A.CLAVES.facturas;
  function guardaFactura(folio, registro) { return agrega(FACTURAS, folio, registro); }
  const retiraFactura = (folio, en) => retira(FACTURAS, folio, en);

  /* Días naturales entre dos fechas ISO, en hora de la Ciudad de México */
  function dias(desde, hasta) {
    const d = (iso) => new Date(`${String(iso).slice(0, 10)}T12:00:00-06:00`);
    /* Una fecha sin hora («2026-10-01») ya es el día de la Ciudad: new Date() la leería como medianoche UTC y la
       recorrería al día anterior (auditoría 2026-12-12, B2-01: «Grupos» contaba un día menos de espera) */
    const local = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(String(iso)) ? String(iso)
      : new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' }));
    return Math.round((d(local(hasta)) - d(local(desde))) / 86400000);
  }
  /* Días hábiles que lleva una solicitud en revisión, contados como el plazo que ve la persona (APD.limiteRevision): el día en
     que llegó no cuenta y el último día del plazo todavía no está atrasada. Nunca negativos: en la prueba, lo enviado en este
     navegador lleva la fecha real, que puede ser posterior a la simulada.
     Atrasada: la etiqueta de «te toca actuar» en rojo con «N días · atrasada», no la de «cerrado sin éxito» (decisión 3 a de
     Liber, auditoría 2026-10-20, C6-04; APD.estado y [data-plazo] del estándar) */
  function espera(datos, s) {
    const llego = APD.diaDe(s.estado_desde);
    const hoy = APD.hoy(datos);
    const { plazo, ambar } = plazoRevision(datos);
    const n = APD.habilesEntre(llego, hoy);
    const atrasada = n > plazo;
    return { n, atrasada, texto: llego >= hoy ? 'Hoy' : `${APD.plural(n, 'día', 'días')}${atrasada ? ' · atrasada' : ''}`, tono: n >= ambar ? 'pend' : '' };
  }
  /* Un solo término para la vuelta (Liber, 21/12/2026): «Primera», «Segunda», «Tercera» revisión, en la bandeja, su filtro y
     Revisar; la última oportunidad se dice aparte («· última»). Antes «1.ª» y «3.ª (reenviada)». */
  const ORDINAL = ['', 'Primera', 'Segunda', 'Tercera', 'Cuarta', 'Quinta', 'Sexta'];
  function vuelta(datos, s) {
    const n = datos.revision.filter((r) => r.solicitud_id === s.id).length + 1;
    const texto = ORDINAL[n] || `${n}.ª`;
    return { n, ordinal: texto, texto: APD.revisionDeLaUltima(datos, s) ? `${texto} · última` : texto, filtro: ['', 'primera', 'segunda'][n] || 'tercera' };
  }
  /* Documentos cargados de nuevo desde la última revisión: lo que la persona corrigió */
  function corregidos(datos, s) {
    const ult = datos.revision.filter((r) => r.solicitud_id === s.id).map((r) => r.revisada_en).sort().pop();
    if (!ult) return [];
    return datos.documento.filter((d) => d.solicitud_id === s.id && d.vigente && d.cargado_en > ult);
  }
  /* Lo que conviene revisar con atención */
  function senales(datos, s) {
    const lista = [];
    if (s.perfil_academico === 'por_clasificar') lista.push(['Carrera por clasificar', 'pend']);
    if (s.perfil_academico === 'no_cumple') lista.push(['Podría no cumplir el perfil', 'pend']);
    const c = corregidos(datos, s).length;
    // Todas como etiqueta (Liber, 15/12/2026): «corregidos» en la familia informativa; ya no se avisa «Archivos cargados en
    // este navegador», que sólo existía en la prueba y no es motivo de atención
    if (c) lista.push([c === 1 ? '1 documento corregido' : `${c} documentos corregidos`, 'marcha', 'sin-icono']);
    return lista;
  }

  /* ----- Citas de cotejo (decisiones 2026-10-17) -----
     Las por atender son las solicitudes validadas con su cita; una cita en pausa espera el documento correcto que la
     persona carga el mismo día. Las ya atendidas quedan como registro de la cita (apd.cita), con lo que pasó. */
  const SITUACION = {
    // Familias de etiqueta (propuesta «Avisos y confirmaciones», 2026-10-17): pend = le toca a usted, marcha = le toca a
    // otra parte, ok = logro, error = cerrada sin acreditación
    pendiente: { texto: 'Por atender', tono: 'pend' },
    en_pausa: { texto: 'En pausa · esperando el documento', tono: 'marcha' },
    documento_nuevo: { texto: 'Documento cargado · retomar', tono: 'pend' },
    // Días anteriores que nadie registró (auditoría de tareas, A3 y M6)
    sin_registrar: { texto: 'Sin registrar · el día ya pasó', tono: 'pend' },
    pausa_vencida: { texto: 'Pausa vencida · regresa con observaciones', tono: 'cerrado' },
    atendida: { texto: 'Atendida', tono: 'ok' },
    no_se_presento: { texto: 'No se presentó · cita nueva', tono: 'pend' },
    cerrada: { texto: 'No se presentó · solicitud cerrada', tono: 'error' },
    sin_pago: { texto: 'Sin pago · cita nueva', tono: 'pend' },
    con_observaciones: { texto: 'Regresó con observaciones', tono: 'marcha' },
    no_es_la_persona: { texto: 'No era la persona · cuenta bloqueada', tono: 'error' },
    // La cita cambiada antes de su día (auditoría C8, D2): no cuenta como inasistencia
    reprogramada: { texto: 'Reprogramada · cita nueva', tono: 'marcha' },
    // La solicitud se canceló con la cita abierta: la base la cierra así (decisión 8, 2026-10-19)
    cancelada: { texto: 'Cancelada', tono: 'error' }
  };
  /* Documentos que la persona cargó después de que su cita quedó en pausa */
  function cargadosEnPausa(datos, s) {
    const pausa = s.cotejo_pausa;
    if (!pausa) return [];
    return datos.documento.filter((d) => d.solicitud_id === s.id && d.vigente && pausa.docs.includes(d.requisito) && APD.cargadoTras(d, pausa));
  }
  /* Todas las citas (apd.cita): las abiertas se atienden; las cerradas quedan como registro de su día */
  function citas(datos) {
    const persona = Object.fromEntries(datos.solicitante.map((p) => [p.id, p]));
    const porId = Object.fromEntries(datos.solicitud.map((s) => [s.id, s]));
    const lista = [];
    for (const c of datos.cita || []) {
      const s = porId[c.solicitud_id];
      if (!s) continue;
      const p = persona[s.solicitante_id];
      const abierta = ['pendiente', 'en_pausa'].includes(c.resultado);
      // Una cita abierta sólo se atiende con la solicitud validada y la cuenta activa
      if (abierta && (s.estado !== 'validada_en_linea' || !p || p.estado === 'bloqueada')) continue;
      // Una cita abierta de un día que ya pasó: si nadie registró nada, queda «sin registrar» (sin eso la persona no
      // recibe cita nueva ni cuenta su inasistencia); una pausa sólo dura el día en que se puso (la base la rechaza después)
      const atrasada = abierta && diaDe((c.resultado === 'en_pausa' && c.pausada_en) || c.programada_en) < APD.hoy(datos);
      const situacion = atrasada ? (c.resultado === 'en_pausa' ? 'pausa_vencida' : 'sin_registrar')
        : c.resultado === 'en_pausa' ? (cargadosEnPausa(datos, s).length ? 'documento_nuevo' : 'en_pausa')
          : c.resultado === 'no_se_presento' && (c.cierra || (s.estado === 'concluida_sin_atender' && s.estado_desde <= (c.atendida_en || ''))) ? 'cerrada'
            : c.resultado;
      lista.push({ s, p, en: c.programada_en, situacion, cita: c, pendiente: abierta && situacion !== 'pausa_vencida', atrasada });
    }
    return lista.sort((a, b) => String(a.en).localeCompare(String(b.en)) || Number(b.pendiente) - Number(a.pendiente));
  }
  /* Citas por atender ese día, por horario, y los lugares que quedan (auditoría de tareas, M5). Cupo por horario
     (Liber, 19/12/2026): caben citas_por_horario en cada horario de la lista; el lleno ya no se elige y la base lo
     rechaza (cita_horario_lleno). El número lo confirma el área (P69); de prueba, 2. */
  const cupoHorario = (datos) => APD.parametro(datos, 'citas_por_horario') || 2;
  function cargaCitas(datos, dia) {
    const abiertas = citas(datos).filter((c) => c.pendiente && diaDe(c.en) === dia);
    const porHora = {};
    // Con la hora de las opciones del formulario (HH:MM): «9:30» no coincidía con «09:30» y ese horario nunca se llenaba
    // (auditoría 2026-12-29, C4-06)
    for (const c of abiertas) { const h = horaDe(c.en).padStart(5, '0'); porHora[h] = (porHora[h] || 0) + 1; }
    return { dia: abiertas.length, porHora };
  }
  const HORARIO_LLENO = 'Ese horario ya se llenó: elija otro.';
  /* Para guardar, con lo guardado de ahora: el motivo si el horario de ese día (AAAA-MM-DD, HH:MM) ya está lleno, o null */
  function motivoHoraLlena(datos, dia, hora) {
    if (!dia || !hora) return null;
    return (cargaCitas(datos, dia).porHora[hora] || 0) >= cupoHorario(datos) ? HORARIO_LLENO : null;
  }
  /* raiz y nombres: para una segunda fecha de cita en la misma página (reabrir con cita nueva, auditoría C8) */
  function pintaCargaCitas(datos, caja, raiz = document, nombres = { fecha: 'cita_fecha', hora: 'cita_hora' }) {
    const f = raiz.querySelector(`[name="${nombres.fecha}"]`);
    const horas = [...raiz.querySelectorAll(`input[name="${nombres.hora}"]`)];
    const cupo = cupoHorario(datos);
    raiz.querySelectorAll('[data-cupo-horario]').forEach((n) => { n.textContent = String(cupo); });
    const lugares = (q) => (q === 0 ? 'Lleno' : q === 1 ? 'Queda 1 lugar' : `Quedan ${q} lugares`);
    const pinta = () => {
      // La fecha se escribe día/mes/año (campo «fecha-dma» del estándar, D9): se lleva a AAAA-MM-DD
      const V = global.FORMKIT_VALIDACIONES;
      const dia = (V && V.isoDeDma && V.isoDeDma(f.value)) || f.value;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) {
        for (const r of horas) { r.disabled = false; r.closest('label').querySelector('[data-lugares]').textContent = ''; }
        caja.hidden = true;
        return;
      }
      const n = cargaCitas(datos, dia);
      let quedan = 0;
      for (const r of horas) {
        const q = Math.max(0, cupo - (n.porHora[r.value] || 0));
        quedan += q;
        r.closest('label').querySelector('[data-lugares]').textContent = lugares(q);
        r.disabled = q === 0;
        if (r.disabled && r.checked) { r.checked = false; r.dispatchEvent(new Event('change', { bubbles: true })); }
      }
      // «Ese día ya hay 0 citas» confundía (Liber, 19/12/2026): sin citas se dice así
      const cuantas = (k) => (k === 1 ? '1 cita' : `${k} citas`);
      caja.textContent = n.dia === 0 ? 'Ese día todavía no hay citas.'
        : `Ese día hay ${cuantas(n.dia)}; ${quedan === 0 ? 'ya no quedan lugares' : quedan === 1 ? 'queda 1 lugar' : `quedan ${quedan} lugares`}.`;
      caja.hidden = false;
    };
    f.addEventListener('input', pinta);
    f.addEventListener('change', pinta);
    pinta();
  }
  /* Las citas de cotejo son de lunes a viernes (sesión de trabajo del 23/10/2026, P150; la base: cita_en_fin_de_semana). El
     calendario del navegador no deja quitar sábados y domingos: un día así se dice junto al campo al elegirlo o escribirlo,
     y al guardar se rechaza con su error. Devuelve el motivo para un día AAAA-MM-DD, o null. */
  const CITA_FIN_DE_SEMANA = 'Las citas de cotejo documental son de lunes a viernes: elija otro día.';
  const motivoDiaCita = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso || '') && !APD.esHabil(iso) ? CITA_FIN_DE_SEMANA : null);
  function vigilaDiaCita(form, campo = 'cita_fecha') {
    const f = form && form.querySelector(`[name="${campo}"]`);
    if (!f || !form) return;
    const revisa = () => {
      const V = global.FORMKIT_VALIDACIONES;
      const m = motivoDiaCita((V && V.isoDeDma && V.isoDeDma(f.value)) || '');
      if (m) global.FormKit.marcaError(campo, m);
    };
    // Después de las validaciones del estándar (que se registraron antes, al iniciar el formulario)
    for (const ev of ['change', 'focusout', 'input']) form.addEventListener(ev, (e) => { if (e.target === f) revisa(); });
  }
  /* Día de una cita (AAAA-MM-DD) y su hora (HH:MM), en hora de la Ciudad de México */
  const diaDe = APD.diaDe;
  const horaDe = APD.hora;
  /* Número de expediente que se abriría hoy: consecutivo por año y sin huecos, como apd.asignar_expediente.
     Formato provisional EXP-AAAA-NNNN. */
  function siguienteExpediente(datos) {
    const anio = String(datos.fecha_corte).slice(0, 4);
    const n = datos.solicitante.map((p) => String(p.numero_expediente || '').match(new RegExp(`^EXP-${anio}-(\\d+)$`)))
      .filter(Boolean).map((m) => Number(m[1]));
    return `EXP-${anio}-${String((n.length ? Math.max(...n) : 0) + 1).padStart(4, '0')}`;
  }

  /* Solicitudes por revisar, en el orden de la bandeja: de la que más espera a la más reciente, sin excepciones (Liber,
     15/12/2026; antes, lo enviado en este navegador iba primero, decisión 2026-10-17). La usan la bandeja y «Revisar la
     siguiente». */
  function porRevisar(datos) {
    return datos.solicitud.filter((s) => s.estado === 'enviada')
      .sort((a, b) => a.estado_desde.localeCompare(b.estado_desde) || a.folio.localeCompare(b.folio));
  }

  /* ----- Grupos (maqueta aprobada y decisiones del 2026-10-17) -----
     La espera de cada curso, los grupos y su situación. Los arma el perfil «revisión y cotejo» (23/10, P92), que ya no
     elige instructor; la persona instructora la asigna y el grupo lo confirma el área de Instructores y Capacitación
     (perfil «capacitación», ajustes del equipo del 25/10/2026). Lo hecho en la prueba se guarda en «apd.personal.grupos»
     (una lista de eventos, en orden) y APD.cargar lo aplica como la base (app/archivos-prueba.js, aplicaGrupos). */
  const GRUPOS = A.CLAVES.grupos;
  /* Instructores ficticios (cuentas del acceso del SIA en la etapa 3, perfil «instructor», P27). Son los mismos de las
     listas cerradas de grupo.html y grupos.html, que se quedan en el HTML porque de ahí sale el esquema con que el
     servidor valida (esquema-desde-html del estándar); probar-sitio comprueba que coinciden (auditoría 2026-10-19,
     R4-08). Las horas de entrada sólo están en esas listas. */
  const INSTRUCTORES = [
    { usuario: 'instructor.ficticio', nombre: 'Laura Ejemplo Instructora' },
    { usuario: 'instructor2.ficticio', nombre: 'Instructor Ejemplo Dos' }
  ];
  const INSTRUCTORA = Object.assign({ perfil: 'Instructor(a)' }, INSTRUCTORES[0]);
  /* Perfil ficticio de la administración del sistema (perfil «administración» del acceso del SIA, P27): puede hacerlo todo,
     también cancelar acreditaciones (decisión de Liber del 15/12/2026; perfiles_cancelan_acreditacion y
     perfiles_asignan_instructor). No es una persona real. */
  const DIRECTORA = { usuario: 'administracion.prueba', nombre: 'Alberto Ejemplo Administrador', perfil: 'Administración del sistema' };
  /* Perfil ficticio «Directivo» (P201, decisión de Liber del 26/10/2026; perfil «directivo» del acceso del SIA, P27),
     distinto de la administración del sistema: consulta «Acreditaciones» (lista y ficha) y cancela una acreditación con la
     administración (parámetro perfiles_cancelan_acreditacion; la persona instructora ya no, 15/12/2026). No atiende reposiciones. No es una persona real. */
  const DIRECTIVO = { usuario: 'directivo.ficticio', nombre: 'Rosa Ejemplo Directiva', perfil: 'Directivo' };
  /* Perfil ficticio del área de Instructores y Capacitación (perfil «capacitación» del acceso del SIA, P27; ajustes del
     equipo, 25/10/2026): asigna o cambia la persona instructora de un grupo y lo confirma. No es una persona real. */
  const CAPACITACION = { usuario: 'capacitacion.prueba', nombre: 'Patricia Ejemplo Capacitadora', perfil: 'Coordinador(a) de capacitación' };
  /* Perfil ficticio «Facturación» (decisión D5 de Liber, 13/12/2026): carga la factura del pago después de la cita, desde
     su bandeja; se puede dar a dos personas para la suplencia. No es una persona real. */
  const FACTURACION = { usuario: 'facturacion.prueba', nombre: 'Sofía Ejemplo Facturadora', perfil: 'Facturación' };
  /* El perfil con que entra una pantalla del personal en la prueba (?perfil=, lo pone el menú de pruebas): revisión y
     cotejo, instructor, capacitación, directivo o administración. En la etapa 3 lo da el acceso del SIA. */
  const PERFILES = { revision_cotejo: REVISORA, instructor: INSTRUCTORA, capacitacion: CAPACITACION, directivo: DIRECTIVO, administracion: DIRECTORA, facturacion: FACTURACION };
  /* ¿Sólo consulta las reposiciones de credencial (no revisa el acta ni entrega)? El directivo (P201) */
  // El directivo y, desde el 15/12/2026 (Liber), la persona instructora no entregan credenciales ni atienden reposiciones
  const soloConsultaReposicion = (perfil) => perfil === 'directivo' || perfil === 'instructor';
  /* ¿Ve los grupos sólo para consultarlos, sin crearlos, cambiarlos, confirmarlos ni inscribir? Los perfiles del parámetro
     perfiles_grupos_solo_lectura: el directivo (respuesta de Liber del 26/10/2026; la base: grupos_solo_lectura) */
  const gruposSoloLectura = (datos, perfil) => String((datos && APD.parametroTexto(datos, 'perfiles_grupos_solo_lectura')) || 'directivo')
    .split(',').map((x) => x.trim()).includes(perfil);
  function perfilDePrueba(predeterminado) {
    const p = new URLSearchParams(global.location.search).get('perfil');
    return PERFILES[p] ? p : predeterminado || 'revision_cotejo';
  }
  const quienEs = (perfil) => PERFILES[perfil] || REVISORA;
  /* Qué perfiles abren cada pantalla del personal (27/12/2026): los de su menú y las que se abren desde ahí, igual que
     docs/contrato-api.json. A los demás, el estándar de acceso (sesion.js) les dice «Su perfil no abre esta sección». Las que no están aquí
     (ayuda, mi perfil) son de todos. En «Entregar» y «Atender la reposición», el directivo recibe el aviso de la propia
     pantalla, con el enlace a la ficha. En el SIA lo decide el servidor (403). */
  const TRAMITE = ['revision_cotejo', 'administracion'];
  const PERFILES_DE_PANTALLA = {
    'revision.html': TRAMITE, 'revisar.html': TRAMITE, 'citas.html': TRAMITE, 'cotejo.html': TRAMITE, 'credenciales.html': TRAMITE, 'reposiciones.html': TRAMITE,
    'entregar.html': TRAMITE.concat('directivo'), 'atender-reposicion.html': TRAMITE.concat('directivo'), 'ventanilla.html': TRAMITE.concat('directivo'),
    'acreditaciones.html': TRAMITE.concat('directivo'), 'acreditacion.html': TRAMITE.concat('directivo'),
    'grupos.html': TRAMITE.concat('capacitacion', 'directivo'), 'grupos-terminados.html': TRAMITE.concat('capacitacion', 'directivo'), 'grupo.html': TRAMITE.concat('capacitacion', 'directivo', 'instructor'),
    'mis-grupos.html': ['instructor', 'administracion'], 'asistencia.html': ['instructor', 'administracion'], 'aplicar.html': ['instructor', 'administracion'],
    'material-personal.html': ['capacitacion', 'administracion'], 'facturacion.html': ['facturacion', 'administracion'], 'factura.html': ['facturacion', 'administracion'],
    'configuracion.html': ['administracion', 'capacitacion', 'directivo'], 'catalogos.html': ['administracion']
  };
  const abrePantalla = (perfil, pagina) => !PERFILES_DE_PANTALLA[pagina] || PERFILES_DE_PANTALLA[pagina].includes(perfil);
  /* El perfil con que se abre una pantalla: el de la dirección o, si no lo dice, el suyo */
  const perfilDePantalla = (pagina) => perfilDePrueba(PERFIL_DE_PANTALLA[pagina]);
  /* El perfil con que abre una dirección («grupos.html?perfil=capacitacion»): para regresar ahí después de entrar */
  const perfilDeDireccion = (direccion) => {
    const [pagina, consulta] = direccion.split('?');
    const p = new URLSearchParams(consulta).get('perfil');
    return PERFILES[p] ? p : PERFIL_DE_PANTALLA[pagina] || 'revision_cotejo';
  };
  /* ¿Ese perfil asigna la persona instructora y confirma grupos? (parámetro perfiles_asignan_instructor) */
  const asignaInstructor = (datos, perfil) => APD.perfilesAsignan(datos).includes(perfil);
  /* La dirección de la ficha de un grupo con el perfil de la prueba (el de revisión y cotejo no la lleva) */
  /* Una dirección del personal con el perfil de la prueba (el de revisión y cotejo no lo lleva) */
  const conPerfil = (href, perfil) => (!perfil || perfil === 'revision_cotejo' || /[?&]perfil=/.test(href) ? href : `${href}${href.includes('?') ? '&' : '?'}perfil=${perfil}`);
  /* Los enlaces que ya vienen escritos en la página conservan el perfil de la prueba, si ese perfil abre la pantalla a la que van
     (auditoría 2026-12-29, B1-02: «Inicio del personal» o «Citas de hoy» pasaban a la administración a Atención de trámites) */
  function conservaPerfil(perfil) {
    for (const a of global.document.querySelectorAll('main a[href]')) {
      const href = a.getAttribute('href');
      const pagina = href.split(/[?#]/)[0];
      if (PERFILES_DE_PANTALLA[pagina] && abrePantalla(perfil, pagina)) a.setAttribute('href', enlaceDelPerfil(href, perfil));
    }
  }
  /* Quién captura la asistencia y aplica el examen: la persona instructora, en sus grupos, o la administración, en cualquiera
     (regla R32; la base: apd.lleva_el_grupo) */
  const LLEVAN = ['instructor', 'administracion'];
  const perfilQueLleva = () => { const p = perfilDePrueba('instructor'); return LLEVAN.includes(p) ? p : 'instructor'; };
  const llevaElGrupo = (g, perfil, usuario) => Boolean(g) && (perfil === 'administracion' || (perfil === 'instructor' && g.instructor === usuario));

  /* ----- El aviso de lo que se acaba de hacer (?hecho=), sólo si de verdad se acaba de hacer (auditoría 2026-12-29, E1-13) -----
     La pantalla que guarda deja anotada la dirección a la que va (conHecho) y ésta vale una vez, en esta pestaña. Si la
     dirección se escribió o se pegó, «hecho» se quita antes de que la página lo lea. */
  const CLAVE_HECHO = 'apd.hecho';
  const firmaDe = (href) => { const u = new URL(href, global.location.href); return `${u.pathname.split('/').pop()}${u.search}`; };
  function conHecho(href) {
    try { global.sessionStorage.setItem(CLAVE_HECHO, firmaDe(href)); } catch (e) { /* sin almacenamiento: sale sin el aviso */ }
    return href;
  }
  (function soloLoHecho() {
    let anotado = null;
    try { anotado = global.sessionStorage.getItem(CLAVE_HECHO); global.sessionStorage.removeItem(CLAVE_HECHO); } catch (e) { /* sin almacenamiento */ }
    const u = new URL(global.location.href);
    if (!u.searchParams.has('hecho') || anotado === firmaDe(u.href)) return;
    u.searchParams.delete('hecho');
    global.history.replaceState(global.history.state, '', `${u.pathname}${u.search}${u.hash}`);
  }());

  const fichaGrupo = (folio, perfil) => `grupo.html?folio=${encodeURIComponent(folio)}${perfil && perfil !== 'revision_cotejo' ? `&perfil=${perfil}` : ''}`;
  /* El nombre de una cuenta del personal (las ficticias de la prueba); si no es de ellas, la cuenta tal cual */
  const nombreDeCuenta = (u) => ([REVISORA, DIRECTORA, DIRECTIVO, CAPACITACION].find((x) => x.usuario === u) || {}).nombre || nombreInstructor(u);
  const nombreInstructor = (u) => (INSTRUCTORES.find((i) => i.usuario === u) || {}).nombre || u || '';
  /* Cada evento lleva su uid, para retirarlo si la base no lo habría aplicado */
  const uid = () => (global.crypto && global.crypto.randomUUID ? global.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
  function guardaGrupo(evento) {
    const lista = A.eventosGrupos().concat([Object.assign({ en: new Date().toISOString(), uid: uid() }, evento)]);
    try { global.localStorage.setItem(GRUPOS, JSON.stringify(lista)); return Promise.resolve(lista[lista.length - 1]); } catch (e) { return Promise.reject(new Error('almacenamiento')); }
  }
  function retiraGrupo(uids) {
    const quita = new Set(uids);
    try { global.localStorage.setItem(GRUPOS, JSON.stringify(A.eventosGrupos().filter((e) => !quita.has(e.uid)))); } catch (e) { /* sin almacenamiento: la mezcla lo ignora */ }
  }
  /* Guarda eventos de grupos como lo haría la API, en una sola operación (auditoría «intentar romperlo», bloque 2):
       1. vuelve a leer lo guardado más reciente y, si el cambio ya no procede, no guarda (antes(datos) → motivo o null);
       2. guarda los eventos, con lo que se calcule en ese momento (eventos(datos) → lista; el folio de un grupo nuevo, por
          ejemplo, con lo guardado de ahora y no con lo de cuando se abrió la página);
       3. vuelve a leer y comprueba que se aplicó (comprueba(despues, antes) → motivo o null); si no, retira los eventos
          (la base no habría guardado nada) y rechaza con el motivo.
     Resuelve con { datos: despues, antes, eventos }. Los motivos van de usted y sin punto final: «el grupo tiene 4
     personas y el mínimo es 5». */
  function guardaGrupoComprobado({ antes, eventos, comprueba }) {
    return APD.cargar().then((d1) => {
      const motivo = antes ? antes(d1) : null;
      if (motivo) return Promise.reject(Object.assign(new Error(motivo), { motivo }));
      const lista = [].concat(eventos(d1)).filter(Boolean);
      return lista.reduce((p, e) => p.then((hechos) => guardaGrupo(e).then((x) => hechos.concat([x]))), Promise.resolve([]))
        .then((hechos) => APD.cargar().then((d2) => {
          const falla = comprueba ? comprueba(d2, d1, hechos) : null;
          if (falla) { retiraGrupo(hechos.map((x) => x.uid)); return Promise.reject(Object.assign(new Error(falla), { motivo: falla })); }
          return { datos: d2, antes: d1, eventos: hechos };
        }));
    });
  }
  /* Por qué la base no confirmaría el grupo ahora (apd.grupo_cambio: estado, cupo_minimo, anticipacion, datos), o null */
  function razonNoConfirma(datos, g, fechaInicio) {
    if (!g) return 'el grupo ya no existe';
    const x = grupo(datos, g);
    if (g.estado !== 'en_integracion') return `el grupo ya está «${x.situacion.texto}»`;
    if (x.n < g.cupo_minimo) return `el grupo tiene ${APD.plural(x.n, 'persona', 'personas')} y el mínimo es ${g.cupo_minimo}`;
    if (fechaInicio && fechaInicio < primerDiaPosible(datos)) return `el curso debe empezar al menos ${APD.parametro(datos, 'dias_anticipacion_grupo') || 7} días después de confirmarlo`;
    // Sábados y domingos sin curso y como máximo 2 grupos al mismo tiempo (sesión de trabajo del 23/10/2026)
    const r = fechaInicio ? razonNoInicio(datos, g.tipo_acreditacion, g.modalidad, fechaInicio, g.id) : null;
    if (r && ['fin_de_semana', 'simultaneos', 'persona'].includes(r.clave)) return `el ${APD.fechaCorta(fechaInicio)} no se puede: ${r.texto}`;
    return null;
  }

  const CURSOS = [['poda', 'nueva'], ['poda', 'renovacion'], ['dictaminador', 'nueva'], ['dictaminador', 'renovacion']];
  const claveCurso = (t, m) => `${t}-${m}`;
  const deClave = (k) => CURSOS.find(([t, m]) => claveCurso(t, m) === k) || null;
  const INTEGRACION = { especifico: 'De una organización', combinado: 'Combinado' };

  /* Adscripción con la que se envió la solicitud (copia de la de la cuenta) */
  function organizacionDe(datos, s) {
    if (!s.organizacion_id) return s.adscripcion && s.adscripcion !== 'independiente' && s.organizacion_nombre ? s.organizacion_nombre : 'Independiente';
    const o = datos.organizacion.find((x) => x.id === s.organizacion_id);
    return o ? o.nombre : s.organizacion_nombre || 'Independiente';
  }

  /* Personas en espera de grupo de un curso: de la que más espera a la más reciente; desde dias_alerta_espera días es
     prioritaria (15 desde la sesión de trabajo del 23/10/2026, P143: la Secretaría asigna grupo en 15 días si se completa
     el cupo mínimo; antes 31). En renovación, por la fecha en que vence su acreditación (decisión 2026-10-14). Cada una
     dice si su institución es de gobierno local o federal: sólo ésas se agrupan en bloque (bloquesEspera). */
  function enEspera(datos, tipo, modalidad) {
    const hoy = APD.hoy(datos);
    const alerta = APD.parametro(datos, 'dias_alerta_espera') || 15;
    const tipoOrg = Object.fromEntries((datos.organizacion || []).map((o) => [o.id, o.tipo]));
    const persona = Object.fromEntries(datos.solicitante.map((p) => [p.id, p]));
    // Sin factura todavía no está en la espera de grupo (decisión D5 de Liber, 13/12/2026; la base: apd.bandeja_demanda)
    const lista = datos.solicitud.filter((s) => s.estado === 'lista_para_curso' && s.factura_id && s.tipo_acreditacion === tipo && s.modalidad === modalidad).map((s) => {
      const desde = s.lista_para_curso_en || s.estado_desde;
      const n = Math.max(0, dias(desde, hoy));
      const ant = s.acreditacion_anterior_id ? datos.acreditacion.find((a) => a.id === s.acreditacion_anterior_id) : null;
      const vence = ant ? ant.vence_en : null;
      return { s, p: persona[s.solicitante_id] || {}, organizacion: organizacionDe(datos, s), desde, dias: n, prioritaria: n >= alerta,
        vence, vencida: vence ? vence < hoy : false, gobierno: esGobierno(tipoOrg[s.organizacion_id]) };
    });
    return lista.sort((a, b) => (modalidad === 'renovacion' && a.vence && b.vence ? a.vence.localeCompare(b.vence) : 0)
      || String(a.desde).localeCompare(String(b.desde)) || a.s.folio.localeCompare(b.s.folio));
  }

  /* Gobierno local (dependencias de la Ciudad de México y alcaldías) o federal: el tipo de la institución en el catálogo
     (apd.es_gobierno). Sólo éstas se agrupan en bloque en la espera (sesión de trabajo del 23/10/2026). */
  const esGobierno = (tipo) => ['dependencia_cdmx', 'alcaldia', 'dependencia_federal'].includes(tipo);

  /* Un grupo con su curso, sus personas y su situación */
  const SITUACION_GRUPO = {
    en_integracion: { texto: 'Por confirmar', tono: 'pend' },
    confirmado: { texto: 'Confirmado', tono: 'ok' },
    en_curso: { texto: 'En curso', tono: 'marcha' },
    concluido: { texto: 'Concluido', tono: 'cerrado' },
    cancelado: { texto: 'Cancelado', tono: 'cerrado' }
  };
  /* La situación de un grupo confirmado o en curso según la fecha: una sola cuenta para «Grupos», «Capacitación» y la
     ficha del grupo (auditoría 2026-12-12, B2-02). Los grupos empiezan y se cierran solos por fecha
     (P124; decisión de Liber del 22/12/2026):
     · en curso, dentro de sus fechas: «En curso · día 2 de 5» o «En curso · día 5 de 5 · examen hoy»;
     · en curso, después del último día, porque falta el resultado de alguien: «Terminó · faltan resultados». */
  function situacionPorFecha(datos, g, c, sit, hoy, ultimo) {
    const base = { dia: null, texto: sit.texto, tono: sit.tono };
    if (!g.fecha_inicio || !c) return base;
    if (g.estado === 'en_curso') {
      if (hoy > ultimo) return { dia: null, texto: 'Terminó · faltan resultados', tono: 'pend' };
      const d = diaDelCurso(datos, g);
      return d ? { dia: d.n, texto: `${sit.texto} · ${d.texto.charAt(0).toLocaleLowerCase('es-MX')}${d.texto.slice(1)}`, tono: sit.tono } : base;
    }
    return base;
  }
  function grupo(datos, g) {
    const c = APD.cursoDelGrupo(datos, g);
    const inscritas = datos.inscripcion.filter((i) => i.grupo_id === g.id && i.activa);
    const hoy = APD.hoy(datos);
    const ultimo = g.fecha_inicio && c ? APD.sumaDias(g.fecha_inicio, c.dias_duracion - 1) : null;
    const sit = SITUACION_GRUPO[g.estado] || { texto: g.estado, tono: '' };
    const { dia, texto, tono } = situacionPorFecha(datos, g, c, sit, hoy, ultimo);
    // Recibe personas en integración o, confirmado, hasta el día anterior al inicio, sin pasar del máximo
    const recibe = (g.estado === 'en_integracion' || (g.estado === 'confirmado' && hoy < g.fecha_inicio)) && inscritas.length < g.cupo_maximo;
    const org = g.organizacion_id ? datos.organizacion.find((o) => o.id === g.organizacion_id) : null;
    return { g, c, inscritas, n: inscritas.length, ultimo, dia, situacion: { texto, tono }, recibe, lugar: g.cupo_maximo - inscritas.length,
      integracion: g.integracion === 'especifico' ? `${INTEGRACION.especifico} · ${org ? org.nombre : ''}` : INTEGRACION.combinado,
      nombre: APD.cursoLargo(g.tipo_acreditacion, g.modalidad), calculado: APD.nombreGrupo(g, datos) };
  }
  const ORDEN_GRUPO = { en_curso: 0, confirmado: 1, en_integracion: 2, concluido: 3, cancelado: 4 };
  function grupos(datos) {
    return datos.grupo.map((g) => grupo(datos, g))
      .sort((a, b) => ORDEN_GRUPO[a.g.estado] - ORDEN_GRUPO[b.g.estado] || String(b.g.folio).localeCompare(String(a.g.folio)));
  }
  /* ----- Qué sigue y a quién le toca (rediseño de «Grupos», decisión de Liber del 22/12/2026) -----
     Una sola cuenta para la lista de grupos, la ficha y la cifra del menú: antes cada una calculaba lo suyo y ofrecían cosas
     distintas (la lista ofrecía confirmar un grupo que la ficha rechazaba por el plazo).
     quien: 'arma' (Atención de trámites), 'asigna' (Capacitación), 'instructor' (la persona instructora) o null (nadie). */
  // Último día en que se puede confirmar un grupo: dias_anticipacion_grupo días antes de empezar
  const limiteConfirmar = (datos, g) => (g.fecha_inicio ? APD.sumaDias(g.fecha_inicio, -(APD.parametro(datos, 'dias_anticipacion_grupo') || 7)) : null);
  function siguePara(datos, x) {
    const { g } = x;
    if (g.estado === 'en_integracion') {
      const faltan = Math.max(0, g.cupo_minimo - x.n);
      const razon = g.fecha_inicio ? razonNoInicio(datos, g.tipo_acreditacion, g.modalidad, g.fecha_inicio, g.id) : { clave: 'sin_semana', texto: 'no tiene semana' };
      const base = { faltan, limite: limiteConfirmar(datos, g), razon };
      if (razon) return { ...base, clave: 'semana', quien: 'arma', texto: g.fecha_inicio ? 'Elegir otra semana' : 'Elegir la semana' };
      if (faltan) return { ...base, clave: 'personas', quien: 'arma', texto: 'Agregar personas' };
      return { ...base, clave: 'confirmar', quien: 'asigna', texto: g.instructor ? 'Confirmar el grupo' : 'Asignar instructor y confirmar' };
    }
    if (g.estado === 'en_curso') {
      const pendientes = APD.hoy(datos) > x.ultimo ? APD.porResolver(datos, g).length : 0;
      return { clave: pendientes ? 'resultados' : 'curso', quien: 'instructor', texto: 'Ver la asistencia', pendientes };
    }
    return { clave: g.estado === 'confirmado' ? 'espera_inicio' : 'fin', quien: null, texto: '' };
  }
  /* Quienes esperan grupo de un curso y lo único que se puede hacer con ellas: 'agregar' al grupo combinado que tiene lugares
     (mientras los tenga no se abre otro: combinado_con_lugares), 'armar' uno si alcanza el mínimo, o null. propios: las
     instituciones de gobierno cuya gente tiene ya su grupo con lugares o alcanza para uno. */
  function esperaDeCurso(datos, tipo, modalidad) {
    const lista = enEspera(datos, tipo, modalidad);
    const c = APD.curso(datos, tipo, modalidad);
    const delCurso = grupos(datos).filter((x) => x.g.tipo_acreditacion === tipo && x.g.modalidad === modalidad && x.recibe)
      .sort((a, b) => String(a.g.fecha_inicio || '9999').localeCompare(String(b.g.fecha_inicio || '9999')));
    const abierto = delCurso.find((x) => x.g.integracion === 'combinado') || null;
    const sinFactura = datos.solicitud.filter((s) => s.estado === 'lista_para_curso' && !s.factura_id && s.tipo_acreditacion === tipo && s.modalidad === modalidad).length;
    const orgs = [...new Set(lista.filter((x) => x.gobierno && x.s.organizacion_id).map((x) => x.s.organizacion_id))];
    const propios = orgs.map((org) => {
      const suyas = lista.filter((x) => x.s.organizacion_id === org);
      return { org, nombre: suyas[0].organizacion, n: suyas.length, grupo: delCurso.find((x) => x.g.organizacion_id === org) || null };
    }).filter((p) => p.grupo || p.n >= c.cupo_minimo);
    return { tipo, modalidad, c, lista, abierto, propios, sinFactura, falta: Math.max(0, c.cupo_minimo - lista.length),
      accion: !lista.length ? null : abierto ? 'agregar' : lista.length >= c.cupo_minimo ? 'armar' : null };
  }
  const armaGrupos = (datos, perfil) => !gruposSoloLectura(datos, perfil) && APD.perfilesArman(datos).includes(perfil);
  const leTocaGrupo = (datos, x, perfil) => {
    const s = siguePara(datos, x);
    // «Agregar personas» se hace desde el renglón del curso, donde están las personas: el grupo no lo repite
    return (s.quien === 'arma' && s.clave === 'semana' && armaGrupos(datos, perfil)) || (s.quien === 'asigna' && asignaInstructor(datos, perfil));
  };
  /* Lo que ese perfil tiene por hacer en «Grupos»: los cursos con algo que hacer y los grupos que le tocan */
  function porHacerEnGrupos(datos, perfil) {
    return (armaGrupos(datos, perfil) ? CURSOS.filter(([t, m]) => esperaDeCurso(datos, t, m).accion).length : 0)
      + grupos(datos).filter((x) => leTocaGrupo(datos, x, perfil)).length;
  }

  /* Folio que la base le daría al siguiente grupo del año (APD-G-AAAA-NNN) */
  function siguienteFolioGrupo(datos) {
    const anio = String(APD.hoy(datos)).slice(0, 4);
    const n = datos.grupo.map((g) => String(g.folio).match(new RegExp(`^APD-G-${anio}-(\\d+)$`))).filter(Boolean).map((m) => Number(m[1]));
    return `APD-G-${anio}-${String((n.length ? Math.max(...n) : 0) + 1).padStart(3, '0')}`;
  }

  /* ----- Planear los cursos (propuestas A, B y D aprobadas por Liber el 2026-10-18) -----
     Lo que comparten «Grupos» (planeador por curso), «Programar un curso» y «Mis grupos». */
  /* Lunes de la semana de una fecha (las semanas van de lunes a domingo) */
  function lunesDe(iso) {
    const d = new Date(`${String(iso).slice(0, 10)}T12:00:00-06:00`);
    return APD.sumaDias(String(iso).slice(0, 10), -((d.getUTCDay() + 6) % 7));
  }
  /* Primer día en que puede empezar un curso que se confirma hoy: dias_anticipacion_grupo días después (R25) */
  const primerDiaPosible = (datos) => APD.sumaDias(APD.hoy(datos), APD.parametro(datos, 'dias_anticipacion_grupo') || 7);
  /* Último día en que puede empezar un curso: meses_tope_inicio_grupo meses después de hoy (12), ese día incluido
     (decisión 3 de la auditoría del 2026-10-19, Liber: en la pantalla y en la base; parámetro desde la configuración,
     13/12/2026). En la prueba, «hoy» es la fecha simulada, como en el mínimo. */
  const mesesTope = (datos) => APD.parametro(datos, 'meses_tope_inicio_grupo') || 12;
  const ultimoDiaPosible = (datos) => APD.sumaMeses(APD.hoy(datos), mesesTope(datos));
  /* Los días inhábiles del calendario (apd.dia_inhabil, activos; configuración, 13/12/2026), además de sábado y domingo:
     [{ fecha, motivo }] por fecha. Sustituye el parámetro dias_inhabiles que P150 dejó previsto y nunca existió. */
  function inhabilesDe(datos) {
    return (datos.dia_inhabil || []).filter((x) => x.activo !== false).map((x) => ({ fecha: String(x.fecha).slice(0, 10), motivo: x.motivo || '' }))
      .sort((a, b) => a.fecha.localeCompare(b.fecha));
  }
  const diasInhabiles = (datos) => inhabilesDe(datos).map((x) => x.fecha);
  /* Lo que cambia un día del calendario que se vuelve inhábil: las citas por atender y los grupos con curso ese día (auditoría
     2026-12-29, C8-02). No se mueven solos: hay que reprogramarlos */
  function loDelDia(datos, dia) {
    return { citas: citas(datos).filter((c) => c.pendiente && diaDe(c.en) === dia), grupos: delDia(datos, dia) };
  }
  /* Los grupos activos (sin los cancelados ni los concluidos) */
  const ACTIVOS = ['en_integracion', 'confirmado', 'en_curso'];
  const traslapa = (a1, a2, b1, b2) => a1 <= b2 && b1 <= a2;
  /* Los grupos que ese instructor da en esas fechas, de cualquier curso */
  function ocupado(datos, usuario, desde, hasta, exceptoId) {
    return datos.grupo.filter((g) => g.id !== exceptoId && g.instructor === usuario && ACTIVOS.includes(g.estado)
      && g.fecha_inicio && traslapa(desde, hasta, g.fecha_inicio, APD.ultimoDia(datos, g)));
  }
  /* Los grupos activos, de cualquier curso, que tienen clase un día (P149: como máximo grupos_simultaneos_maximo a la vez) */
  function delDia(datos, dia, exceptoId) {
    return datos.grupo.filter((g) => g.id !== exceptoId && ACTIVOS.includes(g.estado) && g.fecha_inicio && g.fecha_inicio <= dia && dia <= APD.ultimoDia(datos, g));
  }
  /* El día más ocupado de esas fechas: los grupos que ya tienen clase ese día */
  function simultaneos(datos, desde, hasta, exceptoId) {
    let peor = [];
    for (let d = desde; d <= hasta; d = APD.sumaDias(d, 1)) { const g = delDia(datos, d, exceptoId); if (g.length > peor.length) peor = g; }
    return peor;
  }
  /* ¿Puede empezar ahí un curso? → null o la razón (para el calendario y para el error del formulario). La razón va sin «:»
     propios, entre paréntesis: quien la usa la pone después de los suyos («El lunes ya no se puede: …»; auditoría
     2026-10-20, C5-04, eran dos «:» seguidos). Sesión de trabajo del 23/10/2026: ningún día del curso en sábado ni domingo
     (el de 5 días empieza en lunes, P151) y como máximo grupos_simultaneos_maximo grupos al mismo tiempo (P149), como la base
     (apd.comprobar_fechas_grupo). */
  function razonNoInicio(datos, tipo, modalidad, inicio, exceptoId) {
    // Un grupo que ya existe (exceptoId) conserva la duración que guardó al crearse; uno nuevo toma la del curso hoy
    const ya = exceptoId ? datos.grupo.find((x) => x.id === exceptoId) : null;
    const c = ya ? APD.cursoDelGrupo(datos, ya) : APD.curso(datos, tipo, modalidad);
    const fin = APD.sumaDias(inicio, c.dias_duracion - 1);
    const anticipacion = APD.parametro(datos, 'dias_anticipacion_grupo') || 7;
    if (inicio < primerDiaPosible(datos)) return { clave: 'anticipacion', texto: `faltan menos de ${anticipacion} días (el curso empieza al menos ${anticipacion} días después de confirmarlo)` };
    if (inicio > ultimoDiaPosible(datos)) {
      const plazo = mesesTope(datos) === 12 ? 'un año' : APD.plural(mesesTope(datos), 'mes', 'meses');
      return { clave: 'lejana', texto: `falta más de ${plazo} (el curso empieza a más tardar ${plazo} después de hoy, el ${APD.fechaCorta(ultimoDiaPosible(datos))})` };
    }
    // Un día inhábil del calendario, antes que sábado y domingo: esHabil también lo excluye y el motivo sería otro
    const inhabil = inhabilesDe(datos).find((x) => x.fecha >= inicio && x.fecha <= fin);
    if (inhabil) return { clave: 'inhabil', texto: `el ${APD.fechaCorta(inhabil.fecha)} es día inhábil${inhabil.motivo ? ` (${inhabil.motivo})` : ''}` };
    for (let d = inicio; d <= fin; d = APD.sumaDias(d, 1)) {
      if (!APD.esHabil(d)) return { clave: 'fin_de_semana', texto: c.dias_duracion > 1 ? `el curso de ${c.dias_duracion} días va de lunes a viernes (empieza en lunes)` : 'no hay cursos en sábado ni domingo' };
    }
    const maximo = APD.parametro(datos, 'grupos_simultaneos_maximo') || 2;
    const ocupan = simultaneos(datos, inicio, fin, exceptoId);
    if (ocupan.length >= maximo) {
      return { clave: 'simultaneos', texto: `ya hay ${APD.plural(ocupan.length, 'grupo', 'grupos')} esas fechas (${ocupan.map((g) => g.folio).join(', ')}) y como máximo hay ${maximo} al mismo tiempo`, grupo: ocupan[0] };
    }
    // Una persona del grupo que ya tiene otro curso esas fechas (C7-06; la base: persona_en_otro_curso)
    if (ya) {
      const en = APD.personasEncimadas(datos, ya, inicio);
      if (en.length) return { clave: 'persona', texto: `${en.map((x) => `${APD.nombreCompleto(x.p)} ya tiene el grupo ${x.g.folio}`).join(' y ')} en esas fechas` };
    }
    return null;
  }
  /* Bloques de la espera (propuesta A): las personas de una misma organización van juntas, en un bloque que ocupa el
     lugar de quien más espera de ellas; las demás (independientes o solas de su organización), una por una, en su orden.
     Desde la sesión de trabajo del 23/10/2026, sólo las instituciones de gobierno local y federal se agrupan en bloque
     (x.gobierno, de enEspera): empresas, particulares e instituciones educativas van una por una en el orden general.
     En renovación (decisión 11 b de Liber, auditoría 2026-10-20, C1-03) la lista ya va por vencimiento: cada bloque
     ocupa el lugar de la primera de su gente en vencer (su vencimiento más antiguo) y, dentro, van primero las que ya
     vencieron. Así conviven «por vencimiento» (DECISIONES, 14/10) y «agrupada por adscripción» (DECISIONES, 17/10). */
  function bloquesEspera(lista) {
    const cuenta = {};
    for (const x of lista) if (x.s.organizacion_id && x.gobierno) cuenta[x.s.organizacion_id] = (cuenta[x.s.organizacion_id] || 0) + 1;
    const bloques = [];
    for (const x of lista) {
      const org = x.gobierno ? x.s.organizacion_id : null;
      if (org && cuenta[org] > 1) {
        let b = bloques.find((y) => y.clave === org);
        if (!b) { b = { clave: org, nombre: x.organizacion, junta: true, xs: [] }; bloques.push(b); }
        b.xs.push(x);
      } else bloques.push({ clave: `sola:${x.s.folio}`, nombre: x.organizacion, junta: false, xs: [x] });
    }
    // Dentro de cada bloque, primero las vencidas (sort estable: lo demás conserva su orden)
    for (const b of bloques) b.xs.sort((a, c) => Number(Boolean(c.vencida)) - Number(Boolean(a.vencida)));
    return bloques;
  }
  /* Las que más esperan, hasta n lugares: por bloques completos, para que una organización no se separe; un bloque que no
     cabe se salta y sigue el siguiente. filtro (opcional) deja sólo a quien puede ir (un grupo de una organización).
     En renovación, primero todas las que ya vencieron (no pueden trabajar mientras esperan), aunque eso parta el bloque
     de su organización; después, las demás por bloques (decisión 11 b, auditoría 2026-10-20, C1-03). */
  function lasQueMasEsperan(lista, n, filtro) {
    const todas = filtro ? lista.filter(filtro) : lista;
    const vencidas = todas.filter((x) => x.vencida).slice(0, Math.max(0, n));
    if (vencidas.length) {
      const resto = todas.filter((x) => !x.vencida);
      // (con filtro, el resto también una por una: ya está filtrado)
      return vencidas.concat(vencidas.length < n ? lasQueMasEsperan(resto, n - vencidas.length, filtro ? () => true : undefined) : []);
    }
    const candidatas = todas;
    // En un grupo de una organización, o si todas las que esperan son de la misma, no hay a quién no separar: se toman
    // una por una, en su orden (auditoría «intentar romperlo», F3 M4: un bloque de 13 no cabía en 2 lugares y no se
    // proponía a nadie)
    const orgs = new Set(candidatas.map((x) => (x.gobierno && x.s.organizacion_id) || null));
    if (filtro || (orgs.size === 1 && !orgs.has(null))) return candidatas.slice(0, Math.max(0, n));
    const elegidas = [];
    for (const b of bloquesEspera(candidatas)) {
      if (elegidas.length >= n) break;
      if (elegidas.length + b.xs.length <= n) elegidas.push(...b.xs);
    }
    return elegidas;
  }
  /* ----- Personas de la espera con su casilla: la fila y el bloque que comparten «Grupos» y «Programar» (R4-08) -----
     filaEspera: nombre, cuánto lleva esperando (prioritaria desde dias_alerta_espera), en renovación cuándo vence y, si va
     sola, su organización; casilla es el <input type="checkbox"> que la elige. */
  function filaEspera(x, casilla, conOrganizacion) {
    const dias = x.dias === 0 ? 'Hoy' : x.dias === 1 ? '1 día' : `${x.dias} días`;
    const espera = [x.prioritaria ? estado(`${dias} · prioritaria`, 'pend') : el('span', { class: 'plan-dias', texto: dias })];
    // «Vencida el …» y «Vence el …», con la misma mayúscula (auditoría 2026-10-20, C5-04)
    if (x.vence) espera.push(x.vencida ? estado(`Vencida el ${APD.fechaCorta(x.vence)}`, 'pend') : el('span', { class: 'plan-dias', texto: `Vence el ${APD.fechaCorta(x.vence)}` }));
    return el('label', { class: 'plan-persona' }, [casilla,
      el('span', { class: 'plan-persona-nombre', texto: APD.nombreCompleto(x.p) }),
      el('span', { class: 'plan-persona-espera' }, espera),
      conOrganizacion ? el('span', { class: 'plan-persona-org', texto: x.organizacion }) : null]);
  }
  /* El bloque de una organización (propuesta A): una casilla elige a todas y se marca a medias cuando sólo algunas lo
     están. propias: las filas del bloque; casillas: sus casillas; extra: lo que va junto al nombre (su grupo);
     alCambiar: después de marcar o desmarcar a todas. Devuelve { bloque, refleja }. */
  function bloqueEspera(b, id, propias, casillas, extra, alCambiar) {
    const todas = el('input', { class: 'casilla-input plan-casilla', type: 'checkbox', 'aria-label': `Elegir a las ${b.xs.length} personas de ${b.nombre}` });
    const refleja = () => { const m = casillas.filter((k) => k.checked).length; const n = casillas.filter((k) => !k.disabled).length; todas.disabled = !n; todas.checked = n > 0 && m === n; todas.indeterminate = m > 0 && m < n; };
    todas.addEventListener('change', () => { for (const k of casillas) if (!k.disabled) k.checked = todas.checked; if (alCambiar) alCambiar(); });
    const bloque = el('div', { class: 'plan-bloque', role: 'group', 'aria-labelledby': id }, [
      el('label', { class: 'plan-bloque-cabeza' }, [todas, el('span', { class: 'plan-bloque-nombre', id, texto: `${b.nombre} · ${b.xs.length} personas, juntas` }), extra || null]),
      ...propias
    ]);
    bloque.addEventListener('change', (e) => { if (e.target !== todas) refleja(); });
    return { bloque, refleja };
  }
  /* Situación de un grupo en una fecha: «Día 2 de 5», «Examen hoy» (en curso), o null */
  function diaDelCurso(datos, g) {
    if (g.estado !== 'en_curso' || !g.fecha_inicio) return null;
    const c = APD.cursoDelGrupo(datos, g);
    const n = dias(g.fecha_inicio, APD.hoy(datos)) + 1;
    if (n < 1 || n > c.dias_duracion) return null;
    // El quinto día del curso de primera vez: repaso de conocimientos y examen final (sesión de trabajo del 23/10/2026)
    const final = APD.diaFinal(c) === 'Examen' ? 'examen hoy' : `${APD.diaFinal(c).toLowerCase()} hoy`;
    return { n, de: c.dias_duracion, examen: n === c.dias_duracion, texto: n === c.dias_duracion ? (c.dias_duracion > 1 ? `Día ${n} de ${n} · ${final}` : 'Curso y examen hoy') : `Día ${n} de ${c.dias_duracion}` };
  }
  /* Los grupos de una persona instructora, por lo que les toca («Mis grupos», decisión de Liber del 22/12/2026):
       hoy         con clase o examen hoy; faltan: los días anteriores sin capturar
       pendientes  ya pasó su último día y falta capturar asistencia (faltan) o el resultado de alguien (sinResultado); antes
                   salían de la lista al día siguiente del examen y la persona instructora ya no los encontraba
       proximos    por confirmar o confirmados, con semana
       terminados  concluidos, del más reciente al más antiguo */
  function misGrupos(datos, usuario) {
    const hoy = APD.hoy(datos);
    const mios = datos.grupo.filter((g) => g.instructor === usuario && g.fecha_inicio).map((g) => {
      const x = grupo(datos, g);
      const capturado = (dia) => x.inscritas.every((i) => datos.asistencia.some((a) => a.inscripcion_id === i.id && a.dia === dia));
      const faltan = [];
      if (g.estado === 'en_curso' && x.n) for (let n = 1; n < x.c.dias_duracion && APD.sumaDias(g.fecha_inicio, n - 1) < hoy; n++) if (!capturado(n)) faltan.push(n);
      const sin = g.estado === 'en_curso' && x.ultimo < hoy ? APD.porResolver(datos, g) : [];
      // Con la asistencia y sin llegar al examen: su resultado lo define la Dirección (P241); la persona instructora ya no puede hacer más
      const porDefinir = sin.filter((i) => datos.asistencia.some((a) => a.inscripcion_id === i.id && a.dia === x.c.dias_duracion && !a.asistio)).length;
      return { ...x, dia: diaDelCurso(datos, g), faltan, sinResultado: sin.length - porDefinir, porDefinir };
    }).sort((a, b) => a.g.fecha_inicio.localeCompare(b.g.fecha_inicio) || a.g.folio.localeCompare(b.g.folio));
    return {
      hoy: mios.filter((x) => x.dia),
      pendientes: mios.filter((x) => x.g.estado === 'en_curso' && x.ultimo < hoy && (x.faltan.length || x.sinResultado || x.porDefinir)),
      proximos: mios.filter((x) => ['confirmado', 'en_integracion'].includes(x.g.estado) && x.g.fecha_inicio > hoy),
      terminados: mios.filter((x) => x.g.estado === 'concluido').reverse()
    };
  }

  /* Menú del personal por perfil (pintaSesion). El perfil «instructor» sólo ve sus grupos (asistencia y examen); el de
     «capacitación», su inicio con los grupos que esperan persona instructora o confirmación (ajustes del equipo, 25/10/2026).
     Menú lateral (decisiones de Liber del 14/12/2026, maqueta en maquetas/menu-lateral/): desde 1024 px, columna a la
     izquierda con las secciones agrupadas por categoría, con icono, nombre completo y, donde hay trabajo, un globito con lo
     pendiente. Sigue el estándar de barra lateral 1.6: desde 1280 px empieza abierta y fija; la flechita la pliega a una barra
     de iconos y se recuerda. Plegada, al pasar el ratón se abre encima del contenido, que no se mueve. De 1024 a 1279 px, y en
     Revisar, Cotejo, Factura, Entregar y Reposición (con su propia columna), empieza plegada. En teléfono y tableta, un renglón con el nombre y el botón «Menú», que despliega la
     lista en la página, sin cubrir nada. Un perfil con una sola sección (facturación) no lleva columna. */
  // El perfil con que entra cada pantalla del personal cuando no se dice (perfilDePrueba de cada una); las demás, revisión y cotejo
  const PERFIL_DE_PANTALLA = { 'capacitacion.html': 'capacitacion', 'material-personal.html': 'capacitacion', 'configuracion.html': 'administracion', 'catalogos.html': 'administracion',
    'mis-grupos.html': 'instructor', 'asistencia.html': 'instructor', 'aplicar.html': 'instructor', 'facturacion.html': 'facturacion', 'factura.html': 'facturacion' };
  // Categorías del menú, en el orden del trámite; cada sección por su clave (la «actual» de cada pantalla)
  const CATEGORIAS_MENU = [
    ['Trámites', ['revision', 'citas', 'ventanilla']],
    ['Capacitación', ['mis-grupos', 'grupos', 'terminados', 'capacitacion', 'material']],
    // Tres entradas (decisión de Liber del 22/12/2026): lo que hay que atender, con su globito, y la consulta del padrón
    ['Acreditaciones', ['credenciales', 'reposiciones', 'acreditaciones']],
    ['Facturación', ['facturacion']],
    ['Administración', ['configuracion', 'catalogos']],
    // «Ayuda», al final y para todos los perfiles (bloque 1B de la barra lateral, 16/12/2026)
    ['Sistema', ['ayuda']]
  ];
  // Pantallas de trabajo sobre un trámite: el menú empieza plegado (decisión de Liber del 14/12/2026; más abajo, las que
  // llevan su propia columna lateral)
  const PANTALLAS_DE_TRABAJO = ['revisar.html', 'cotejo.html', 'factura.html', 'entregar.html', 'atender-reposicion.html'];
  // Ancho desde el que el menú empieza abierto (CONFIG.abiertaDesde del estándar de barra lateral 1.6)
  const ABIERTA_DESDE = 1280;
  const CLAVE_MENU = 'apd.personal.menu';
  // Iconos de trazo (24 × 24, del color del texto), uno por acción; decorativos: el nombre va siempre en texto
  const ICONOS_MENU = {
    revision: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="m9 14 2 2 4-4"/>',
    citas: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="m9 15 2 2 4-4"/>',
    ventanilla: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    grupos: '<circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0 1 12 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2A5 5 0 0 1 21 19"/>',
    terminados: '<path d="M4 4h16v5H4zM6 9v11h12V9M10 13h4"/>',
    capacitacion: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="m9 13 2 2 4-4"/>',
    material: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21a2 2 0 0 1 2-2h13v2"/><path d="M9 7h6"/>',
    'mis-grupos': '<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3 6 1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17"/>',
    credenciales: '<rect x="2" y="4" width="20" height="13" rx="2"/><circle cx="8" cy="9.5" r="1.8"/><path d="M5 14a3 3 0 0 1 6 0M14 9h5"/><path d="m13 20 2 2 5-5"/>',
    reposiciones: '<path d="M4 11a8 8 0 0 1 14-4l2 2"/><path d="M20 4v5h-5"/><path d="M20 13a8 8 0 0 1-14 4l-2-2"/><path d="M4 20v-5h5"/>',
    acreditaciones: '<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8" cy="11" r="2"/><path d="M5 16a3 3 0 0 1 6 0M14 10h5M14 14h3"/>',
    facturacion: '<path d="M6 2h12v20l-3-2-3 2-3-2-3 2z"/><path d="M9 7h6M9 11h6M9 15h4"/>',
    catalogos: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
    configuracion: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/>',
    ayuda: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.8-.9 1.4v.8"/><path d="M12 17h.01"/>',
    salir: '<path d="M10 4H5v16h5"/><path d="M14 8l4 4-4 4M18 12H9"/>',
    // Cuenta de quien entró (pedido de Liber del 15/12/2026): el icono de usuario junto al nombre y «Mi perfil»
    usuario: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    plegar: '<path d="m15 6-6 6 6 6"/>',
    desplegar: '<path d="m9 6 6 6-6 6"/>',
    // Tipo de acreditación en la bandeja (Liber, 21/12/2026): árbol para poda y derribo, portapapeles para dictaminador
    poda: '<path d="M12 22v-7"/><path d="M12 15c-4 0-7-2.5-7-6a7 7 0 0 1 14 0c0 3.5-3 6-7 6z"/>',
    dictaminador: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9zM9 12h6M9 16h4"/>'
  };
  function iconoMenu(clave) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('class', 'menu-icono');
    svg.innerHTML = ICONOS_MENU[clave] || '';
    return svg;
  }
  /* Insignia del tipo de acreditación (Liber, 21/12/2026): se distingue de un vistazo poda y derribo (guinda) de
     dictaminador técnico (dorado). Esquinas rectas y borde a la izquierda para no confundirla con una etiqueta de estado. */
  function insigniaTipo(tipo) {
    const ic = iconoMenu(tipo);
    ic.setAttribute('class', 'tipo-acr-icono');
    return el('span', { class: `tipo-acr ${tipo === 'dictaminador' ? 'tipo-acr-dictaminador' : 'tipo-acr-poda'}` }, [ic, document.createTextNode(APD.TIPOS[tipo])]);
  }
  const leeMenu = () => { try { return JSON.parse(global.localStorage.getItem(CLAVE_MENU)) || {}; } catch (e) { return {}; } };
  const guardaMenu = (cambio) => { try { global.localStorage.setItem(CLAVE_MENU, JSON.stringify({ ...leeMenu(), ...cambio })); } catch (e) { /* sin almacenamiento */ } };

  /* Credenciales por entregar (P203): emitidas en el sistema sin entregar ni cancelar, y las aprobadas que
     esperan a que su institución de gobierno liquide para emitirse (decisión de Liber del 29/12/2026);
     primero las de examen más antiguo. Las usan su página y el globito del menú: [{ s, a, examen }] */
  function credencialesPorEntregar(datos) {
    const examenDe = (s) => {
      const ins = datos.inscripcion.filter((i) => i.solicitud_id === s.id).map((i) => i.id);
      return datos.examen.filter((x) => ins.includes(x.inscripcion_id)).map((x) => String(x.presentado_en).slice(0, 10)).sort().pop() || '';
    };
    return datos.solicitud.map((s) => {
      const a = datos.acreditacion.find((x) => x.solicitud_id === s.id && x.origen === 'sistema');
      if (a ? a.entregada_en || a.cancelada_en : !APD.esperaLiquidacion(datos, s)) return null;
      return { s, a, examen: examenDe(s) };
    }).filter(Boolean).sort((x, y) => x.examen.localeCompare(y.examen) || x.s.folio.localeCompare(y.s.folio));
  }
  /* Reposiciones abiertas (P140): primero las que esperan al personal (acta por revisar y por entregar) y, de ellas, las más
     antiguas. Las usan su página y el globito del menú: [{ r, a }] */
  function reposicionesPorAtender(datos) {
    const porId = Object.fromEntries(datos.acreditacion.map((a) => [a.id, a]));
    return (datos.reposicion || []).filter((r) => APD.REPOSICION_ABIERTA.includes(r.estado) && porId[r.acreditacion_id])
      .sort((x, y) => Number(x.estado === 'con_observaciones') - Number(y.estado === 'con_observaciones') || String(x.solicitada_en).localeCompare(String(y.solicitada_en)))
      .map((r) => ({ r, a: porId[r.acreditacion_id] }));
  }
  /* Los datos de una reposición, [etiqueta, valor]: los ven «Atender la reposición» y la ficha de la acreditación */
  function datosReposicion(datos, r) {
    const MOTIVO = { perdida: 'Pérdida', robo: 'Robo', deterioro: 'Deterioro' };
    // Por deterioro no hay acta (art. 15): ni acta ni revisión; al entregar, el personal recibe la deteriorada
    const deterioro = r.motivo === 'deterioro';
    const f = (datos.factura || []).find((x) => x.id === r.factura_id);
    return [
      ['Pedida el', APD.fechaCorta(r.solicitada_en, { hora: true })],
      ['Motivo', MOTIVO[r.motivo] || r.motivo],
      ['Acta', deterioro ? '' : r.acta_nombre_archivo || r.acta_nombre_original || 'Acta'],
      ['Observaciones del acta', r.estado === 'con_observaciones' ? r.observacion : ''],
      ['Acta revisada el', r.revisada_en ? APD.fechaCorta(r.revisada_en, { hora: true }) : ''],
      ['Cuota de reposición indicada', r.pago_monto != null ? APD.moneda(r.pago_monto) : r.estado === 'acta_aceptada' ? 'Sin monto vigente' : ''],
      ['Credencial repuesta el', r.repuesta_en ? APD.fechaCorta(r.repuesta_en) : ''],
      ['Credencial deteriorada', deterioro && r.estado === 'repuesta' ? 'Recibida al entregar la nueva' : ''],
      // La factura de la cuota, leída de su XML (bloque 3 de facturación)
      ['Factura', r.estado === 'repuesta' ? (f ? `${f.rfc_receptor} · ${f.nombre_receptor} · ${f.folio_fiscal}` : 'Registrada') : ''],
      ['Cancelada', r.estado === 'cancelada' ? r.observacion : '']
    ];
  }
  /* Guardar un evento de una acreditación (cancelarla o un paso de su reposición): comprueba después que la base lo aplicó y,
     si no, lo retira y lo dice (nunca un éxito falso). Lo usan su ficha y «Atender la reposición».
     { numero, perfil, aqui } → { guarda(evento, aplicado, titulo), noSeHizo(titulo, motivo) } */
  function eventosDeAcreditacion({ numero, perfil, aqui }) {
    const quien = quienEs(perfil);
    // Un cambio que la base no aplicó: el aviso del formulario lo dice, con el enlace para ver cómo está ahora
    const noSeHizo = (titulo, motivo) => APD.rechazo(titulo, `${motivo.charAt(0).toLocaleUpperCase('es-MX')}${motivo.slice(1)}. Lo que escribió sigue aquí.`,
      { href: aqui(), texto: 'Ver la acreditación como está ahora' }, 'conflicto');
    function guarda(evento, aplicado, titulo) {
      const A = typeof APD_ARCHIVOS_PRUEBA !== 'undefined' ? APD_ARCHIVOS_PRUEBA : null;
      const ev = A && A.guardaEventoAcreditacion(Object.assign({ numero, por: quien.usuario, perfil }, evento));
      if (!ev) return Promise.reject(APD.noGuardo(titulo, 'el registro de prueba', 'usted'));
      return APD.cargar().then((d2) => {
        const motivo = aplicado(d2);
        if (!motivo) return d2;
        A.retiraEventoAcreditacion(ev.en);
        return Promise.reject(noSeHizo(titulo, motivo));
      });
    }
    return { guarda, noSeHizo };
  }

  /* Lo pendiente de cada sección, para el globito: sólo donde hay trabajo que atender, con las mismas cuentas que los
     indicadores de «Revisión documental» y «Grupos por confirmar». [número, texto para el lector, urgente, aviso visible] */
  function pendientesMenu(datos, perfil) {
    const hoy = APD.hoy(datos);
    const enviadas = porRevisar(datos);
    const atrasadas = enviadas.filter((s) => espera(datos, s).atrasada).length;
    const porAtender = citas(datos).filter((c) => diaDe(c.en) === hoy && c.pendiente).length;
    return {
      revision: [enviadas.length, `por revisar${atrasadas ? `, ${APD.plural(atrasadas, 'atrasada', 'atrasadas')}` : ''}`, atrasadas > 0,
        atrasadas ? APD.plural(atrasadas, 'atrasada', 'atrasadas') : ''],
      citas: [porAtender, 'por atender hoy', false],
      credenciales: [credencialesPorEntregar(datos).length, 'por entregar', false],
      // Las que esperan a la Secretaría; la que espera el acta corregida de la persona no cuenta
      reposiciones: [reposicionesPorAtender(datos).filter((x) => x.r.estado !== 'con_observaciones').length, 'por atender', false],
      // «Grupos», uno solo para todos (16/12/2026): sólo lo que ese perfil puede hacer hoy ahí (22/12/2026). Antes Capacitación
      // contaba también los grupos incompletos, y Atención de trámites, a personas con las que no había nada que hacer
      grupos: [porHacerEnGrupos(datos, perfil), 'por hacer', false],
      'mis-grupos': [perfil === 'instructor' ? misGrupos(datos, INSTRUCTORA.usuario).pendientes.filter((x) => x.faltan.length || x.sinResultado).length : 0, 'por completar', false]
    };
  }
  function pintaPendientesMenu(contenedor, perfil) {
    APD.cargar().then((datos) => {
      const cuentas = pendientesMenu(datos, perfil);
      contenedor.querySelectorAll('.menu-enlace[data-seccion]').forEach((a) => {
        a.querySelector('.menu-cifra')?.remove();
        const [n, texto, urgente, aviso] = cuentas[a.dataset.seccion] || [0];
        const caja = a.querySelector('.menu-nombre');
        caja.querySelector('.menu-aviso')?.remove();
        // El nombre de la sección es el primer texto de .menu-nombre, sin el aviso
        const nombre = [...caja.childNodes].find((x) => x.nodeType === 3)?.textContent.trim() || caja.textContent;
        // El tooltip dice sólo el nombre de la sección (pedido de Liber del 15/12/2026); la cifra la dice el globito y,
        // al lector de pantalla, su texto oculto
        a.dataset.tip = nombre;
        // «N atrasadas» a la vista bajo el nombre; el lector ya lo oye en el texto oculto del globito
        if (n && aviso) caja.append(el('span', { class: 'menu-aviso', 'aria-hidden': 'true', texto: aviso }));
        if (!n) return;
        a.append(el('span', { class: `menu-cifra${urgente ? ' menu-cifra-urgente' : ''}` }, [document.createTextNode(String(n)), el('span', { class: 'solo-lector', texto: ` ${texto}` })]));
      });
    }).catch(() => { /* sin datos, el menú se queda sin globitos */ });
  }

  /* Un solo tooltip para todo el menú (pedido de Liber del 15/12/2026): con la columna plegada, a la derecha de cada icono
     (sección con su cifra, «Mi perfil», «Cerrar sesión»); abierta, sólo en el icono de usuario (arriba) y en la flechita. Fijo,
     porque la columna recorta lo que se sale de ella. Es apoyo visual: cada enlace ya dice su nombre al lector. */
  function tooltipsMenu(contenedor) {
    const tip = el('div', { class: 'menu-tip', 'aria-hidden': 'true', hidden: '' });
    contenedor.append(tip);
    const oculta = () => { tip.hidden = true; };
    // Sólo en computadora (desde 1024 px): en teléfono el menú es una lista desplegable con los nombres a la vista
    const conColumna = global.matchMedia('(min-width: 1024px)');
    const muestra = (a) => {
      if (!conColumna.matches) return oculta();
      const plegado = contenedor.dataset.plegado === 'true';
      const lado = plegado || a.classList.contains('menu-plegar');
      if (!lado && !a.classList.contains('menu-avatar')) return oculta();
      const r = a.getBoundingClientRect();
      tip.textContent = a.dataset.tip || a.getAttribute('aria-label') || a.textContent.trim();
      tip.dataset.lado = lado ? 'derecha' : 'arriba';
      tip.style.left = `${Math.round(lado ? r.right + 10 : r.left)}px`;
      tip.style.top = `${Math.round(lado ? r.top + r.height / 2 : r.top - 8)}px`;
      tip.hidden = false;
    };
    const objetivo = (e) => e.target.closest && e.target.closest('.menu-enlace, .menu-cuenta-accion, a.menu-avatar, .menu-plegar');
    contenedor.addEventListener('mouseover', (e) => { const a = objetivo(e); if (a) muestra(a); else oculta(); });
    contenedor.addEventListener('mouseleave', oculta);
    contenedor.addEventListener('focusin', (e) => { const a = objetivo(e); if (a && a.matches(':focus-visible')) muestra(a); });
    contenedor.addEventListener('focusout', oculta);
    contenedor.addEventListener('click', oculta);
    global.addEventListener('scroll', oculta, { passive: true });
    return oculta;
  }

  /* Las secciones del menú de un perfil, en orden: [{ href, clave, texto }]. Función pura (sólo depende del perfil): la
     usan el menú (pintaSesion) y la pantalla «Ayuda» (bloque 1B de la barra lateral, 16/12/2026). No incluye «Ayuda». */
  // Los enlaces del menú conservan el perfil de la prueba, salvo cuando es el que la pantalla toma sin que se diga
  const enlaceDelPerfil = (href, perfil) => (perfil === (PERFIL_DE_PANTALLA[href.split('?')[0]] || 'revision_cotejo') || /[?&]perfil=/.test(href)
    ? href : `${href}${href.includes('?') ? '&' : '?'}perfil=${perfil}`);
  function seccionesDelPerfil(perfil) {
    const seccion = (href, clave, texto) => ({ href: enlaceDelPerfil(href, perfil), clave, texto });
    // «Acreditaciones» en tres entradas (decisión de Liber del 22/12/2026): credenciales por entregar, reposiciones por
    // atender y la consulta del padrón, que antes iban juntas en una pantalla. El directivo sólo consulta (P201)
    const acreditaciones = seccion('acreditaciones.html', 'acreditaciones', 'Consulta de acreditaciones');
    // «Grupos terminados»: debajo de «Grupos» para todos los que ven «Grupos» (decisión de Liber del 22/12/2026)
    const terminados = seccion('grupos-terminados.html', 'terminados', 'Grupos terminados');
    const secciones = perfil === 'instructor'
      // Instructor(a): sólo sus grupos; sin «Acreditaciones» (decisión de Liber del 15/12/2026). Una sola entrada: la asistencia
      // y el examen se abren desde el grupo (decisión de Liber del 22/12/2026)
      ? [seccion('mis-grupos.html', 'mis-grupos', 'Mis grupos')]
      // Directivo (P201, 26/10/2026): «Acreditaciones», que es su inicio, y, para consultar (respuesta de Liber del
      // 26/10/2026), «Consulta de trámites» y «Grupos», sólo de lectura. Una sola entrada «Grupos» para todos los perfiles
      // (decisión de Liber del 16/12/2026): antes el directivo y Capacitación entraban a «Grupos por confirmar»
      : perfil === 'directivo' ? [acreditaciones, seccion('ventanilla.html?perfil=directivo', 'ventanilla', 'Consulta de trámites'),
        seccion('grupos.html?perfil=directivo', 'grupos', 'Grupos'), terminados, seccion('configuracion.html?perfil=directivo', 'configuracion', 'Configuración')]
      : perfil === 'capacitacion'
        // Material de estudio: lo suben Capacitación y administración (perfiles_material; decisión de Liber del 14/12/2026)
        ? [seccion('grupos.html?perfil=capacitacion', 'grupos', 'Grupos'), terminados, seccion('material-personal.html', 'material', 'Material de estudio'),
          seccion('configuracion.html?perfil=capacitacion', 'configuracion', 'Configuración')]
        // Facturación (decisión D5 de Liber, 13/12/2026): sólo su bandeja
        : perfil === 'facturacion' ? [seccion('facturacion.html', 'facturacion', 'Facturación')]
          : [seccion('revision.html', 'revision', 'Revisión documental'), seccion('citas.html', 'citas', 'Cotejo documental'), seccion('grupos.html', 'grupos', 'Grupos'), terminados,
            seccion('credenciales.html', 'credenciales', 'Credenciales por entregar'), seccion('reposiciones.html', 'reposiciones', 'Reposiciones por atender'), acreditaciones,
            // Consulta general del trámite de una persona (sin registro asistido, decisión de Liber del 26/10/2026)
            seccion('ventanilla.html', 'ventanilla', 'Consulta de trámites')]
            // Administración: además asigna instructor y confirma grupos (perfiles_asignan_instructor) y lleva «Configuración»
            // (bloque 3, 13/12/2026); revisión y cotejo no ve ninguna de las dos (revisión del menú, 14/12/2026). En la columna
            // lateral los nombres ya van completos (en la cabecera se acortaban para caber)
            // «Grupos» es uno solo: ahí también asigna instructor y confirma (decisión de Liber del 16/12/2026)
            .concat(perfil === 'administracion' ? [seccion('material-personal.html', 'material', 'Material de estudio'),
              // También carga facturas: la administración puede hacerlo todo (decisión de Liber del 15/12/2026)
              seccion('facturacion.html', 'facturacion', 'Facturación'), seccion('configuracion.html', 'configuracion', 'Configuración'),
              // Catálogos de empresas y carreras (decisión de Liber del 15/12/2026): sólo la administración los depura
              seccion('catalogos.html', 'catalogos', 'Catálogos')] : []);
    return secciones;
  }
  function pintaSesion(contenedor, actual, perfilDado) {
    if (!contenedor) return;
    // Sin perfil dado, el de la prueba (?perfil=): así la administración no se vuelve «revisión y cotejo» al entrar a
    // «Revisión documental», «Citas de cotejo», «Grupos» o «Material de estudio» (revisión del menú, 14/12/2026)
    // Quien no abre esta pantalla conserva su menú, aunque la pantalla pida pintar el del perfil que sí (27/12/2026)
    const pagina = global.location.pathname.split('/').pop();
    const deLaPantalla = perfilDePantalla(pagina);
    const perfil = !abrePantalla(deLaPantalla, pagina) ? deLaPantalla : perfilDado || perfilDePrueba();
    conservaPerfil(perfil);
    const quien = quienEs(perfil);
    const secciones = seccionesDelPerfil(perfil);
    // «Ayuda» va en todos los perfiles (bloque 1B, 16/12/2026), pero no cuenta para decidir si lleva columna: facturación,
    // con una sola sección, sigue en un renglón
    const todas = secciones.concat({ href: enlaceDelPerfil('ayuda.html', perfil), clave: 'ayuda', texto: 'Ayuda' });
    const enlace = (s) => el('a', { class: 'menu-enlace', href: s.href, 'data-seccion': s.clave, 'aria-current': actual === s.clave ? 'page' : null },
      [iconoMenu(s.clave), el('span', { class: 'menu-nombre', texto: s.texto })]);
    // La cuenta de quien entró (pedido de Liber del 15/12/2026): icono de usuario junto al nombre y, debajo, «Mi perfil» y
    // «Cerrar sesión» (antes «Salir» iba al final de la lista)
    const accion = (clase, href, icono, texto, seccion) => el('a', { class: `menu-cuenta-accion ${clase}`, href, 'data-seccion': seccion || null,
      'aria-current': seccion && actual === seccion ? 'page' : null }, [iconoMenu(icono), el('span', { class: 'menu-cuenta-texto', texto })]);
    const acciones = el('div', { class: 'menu-cuenta-acciones' }, [accion('menu-cuenta-salir', 'acceso-personal.html', 'salir', 'Cerrar sesión')]);
    // El icono de usuario abre «Mi perfil» (sin botón aparte, pedido de Liber del 15/12/2026), con su tooltip al pasar el
    // cursor o llegar con el teclado
    const avatar = el('a', { class: 'menu-avatar', href: enlaceDelPerfil('perfil-personal.html', perfil), 'aria-label': 'Mi perfil',
      'aria-current': actual === 'perfil' ? 'page' : null }, [iconoMenu('usuario')]);
    // El perfil no es un estado (auditoría 2026-10-18, B11 y D6): va como texto, no como etiqueta de estado
    const nombre = el('div', { class: 'menu-cuenta' }, [avatar,
      el('p', { class: 'sesion-nombre' }, [document.createTextNode(quien.nombre), el('span', { class: 'sesion-perfil', texto: `Perfil: ${quien.perfil.toLowerCase()}` })])]);
    const simple = secciones.length < 2;
    contenedor.classList.toggle('menu-simple', simple);
    // El marco de dos columnas lee el estado del menú en su propio atributo (con :has() Chromium no siempre recalculaba
    // la rejilla al plegar)
    const marco = contenedor.closest('.marco-personal');
    const ponMarco = (v) => { if (marco) marco.dataset.menu = v; };
    ponMarco(simple ? 'simple' : 'abierto');
    if (simple) {
      contenedor.replaceChildren(el('div', { class: 'menu-cabeza' }, [nombre, acciones,
        el('nav', { class: 'menu-secciones', 'aria-label': 'Secciones del personal' }, [el('ul', { class: 'menu-lista' }, todas.map((s) => el('li', {}, [enlace(s)])))])]));
      tooltipsMenu(contenedor);
      return;
    }
    const categorias = CATEGORIAS_MENU.map(([titulo, claves], i) => {
      const suyas = todas.filter((s) => claves.includes(s.clave));
      if (!suyas.length) return null;
      const id = `menu-cat-${i}`;
      // Grupo con nombre, no región: «Acreditaciones» repetía el nombre de una región de la página (axe, landmark-unique)
      return el('div', { class: 'menu-grupo', role: 'group', 'aria-labelledby': id }, [el('p', { class: 'menu-grupo-titulo', id, texto: titulo }),
        el('ul', { class: 'menu-lista' }, suyas.map((s) => el('li', {}, [enlace(s)])))]);
    }).filter(Boolean);
    const nav = el('nav', { class: 'menu-secciones', id: 'menu-secciones', 'aria-label': 'Secciones del personal' }, categorias);
    // Teléfono y tableta: «Menú» despliega la lista debajo, en la página; Escape la cierra y regresa al botón
    const abrir = el('button', { type: 'button', class: 'btn btn-secundario menu-abrir', 'aria-expanded': 'false', 'aria-controls': 'menu-secciones' },
      [iconoMenu('menu'), el('span', { texto: 'Menú' })]);
    const ponAbierto = (si) => { contenedor.dataset.abierto = String(si); abrir.setAttribute('aria-expanded', String(si)); };
    abrir.addEventListener('click', () => ponAbierto(contenedor.dataset.abierto !== 'true'));
    const computadora = global.matchMedia('(min-width: 1024px)');
    /* Abierta y fija, plegada, o plegada y abierta por un momento, encima del contenido (estándar de barra lateral 1.6).
       Desde ABIERTA_DESDE empieza abierta; en ventanas más angostas y en las pantallas de trabajo, plegada. Lo que se elige
       con la flechita se recuerda, aparte para cada ancho y tipo de pantalla */
    const amplia = global.matchMedia(`(min-width: ${ABIERTA_DESDE}px)`);
    let modo = 'abierto';
    let ocultaTip = () => {};
    let conRaton = false; // la abrió el ratón: se pliega cuando el ratón sale
    contenedor.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!computadora.matches && contenedor.dataset.abierto === 'true') { ponAbierto(false); abrir.focus(); }
    });
    // Abierta por el ratón, el foco puede estar en la página: Escape se escucha en todo el documento
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || modo !== 'encima') return;
      const dentro = contenedor.contains(document.activeElement);
      callado = true;
      ponModo('plegado');
      if (dentro) plegar.focus();
    });
    document.addEventListener('click', (e) => { if (modo === 'encima' && !e.composedPath().includes(contenedor)) ponModo('plegado'); });
    // Las pantallas de trabajo recuerdan su menú por separado
    const pantalla = (global.location.pathname.split('/').pop() || 'index.html');
    // También son de trabajo las que llevan su propia columna lateral: el paso a paso de «Grupos» (panel «Grupo en
    // preparación» y calendario) y la ficha del grupo
    const deTrabajo = PANTALLAS_DE_TRABAJO.includes(pantalla) || pantalla === 'grupo.html'
      || (pantalla === 'grupos.html' && /[?&](nuevo|curso|grupo|tramite|paso)=/.test(global.location.search));
    const tipo = deTrabajo ? 'trabajo' : 'bandeja';
    const lugar = () => tipo + (amplia.matches ? '' : '-angosta');
    const plegar = el('button', { type: 'button', class: 'menu-plegar', 'aria-controls': 'menu-secciones' }, [iconoMenu('plegar'), el('span', { class: 'menu-plegar-texto' })]);
    const ponModo = (nuevo) => {
      modo = nuevo;
      if (nuevo !== 'encima') conRaton = false;
      contenedor.dataset.plegado = String(nuevo === 'plegado');
      ponMarco(nuevo);
      const texto = nuevo === 'abierto' ? 'Contraer menú' : nuevo === 'encima' ? 'Dejar abierto el menú' : 'Expandir menú';
      plegar.setAttribute('aria-expanded', String(nuevo === 'abierto'));
      plegar.replaceChildren(iconoMenu(nuevo === 'abierto' ? 'plegar' : 'desplegar'), el('span', { class: 'menu-plegar-texto', texto }));
      plegar.dataset.tip = texto;
      plegar.setAttribute('aria-label', texto);
    };
    plegar.addEventListener('click', () => {
      olvida();
      ponModo(modo === 'abierto' ? 'plegado' : 'abierto');
      guardaMenu({ [lugar()]: modo === 'plegado' });
      plegar.focus();
    });
    /* Plegada, se abre encima del contenido, sin moverlo, al pasar el ratón: a los 200 ms (cruzarla no la abre), y se pliega
       300 ms después de salir. Sobre la flechita no se abre: se movería bajo el puntero antes del clic. Sólo cuenta el
       ratón que se mueve: al cargar o desplazarse la página, el navegador también avisa que «entró» un ratón quieto, y
       el menú taparía lo que se recorre con el teclado */
    const raton = global.matchMedia('(hover: hover) and (pointer: fine)');
    let tPasar = 0;
    let callado = false; // Escape la plegó con el ratón encima: no se vuelve a abrir hasta que salga
    const alPasar = (e) => {
      if (tPasar && modo === 'encima') { global.clearTimeout(tPasar); tPasar = 0; }
      if (tPasar || (!e.movementX && !e.movementY) || plegar.contains(e.target)) return;
      if (callado || modo !== 'plegado' || !raton.matches || !computadora.matches) return;
      tPasar = global.setTimeout(() => { tPasar = 0; if (modo === 'plegado') { ponModo('encima'); conRaton = true; ocultaTip(); } }, 200);
    };
    const olvida = () => { global.clearTimeout(tPasar); tPasar = 0; };
    contenedor.addEventListener('mousemove', alPasar);
    contenedor.addEventListener('mouseleave', () => {
      olvida();
      callado = false;
      if (conRaton) tPasar = global.setTimeout(() => { tPasar = 0; if (modo === 'encima') ponModo('plegado'); }, 300);
    });
    plegar.addEventListener('mouseenter', () => { if (modo === 'plegado') olvida(); });
    // Abierta encima, si el teclado lleva el foco a la página se pliega, para no tapar lo enfocado
    document.addEventListener('focusin', (e) => {
      if (modo !== 'encima' || contenedor.contains(e.target)) return;
      olvida();
      callado = contenedor.matches(':hover');
      ponModo('plegado');
    });
    ponAbierto(false);
    const inicial = () => { const p = leeMenu()[lugar()]; return (typeof p === 'boolean' ? p : deTrabajo || !amplia.matches) ? 'plegado' : 'abierto'; };
    ponModo(inicial());
    // Sólo al pasar de un ancho a otro: cambiar poco la ventana no mueve nada
    amplia.addEventListener('change', () => ponModo(inicial()));
    // La cuenta va al final de la columna (pedido de Liber del 15/12/2026); en teléfono, al final del menú desplegado
    contenedor.replaceChildren(el('div', { class: 'menu-cabeza' }, [abrir]), plegar, nav, el('div', { class: 'menu-sigue', 'aria-hidden': 'true' }),
      el('div', { class: 'menu-pie-cuenta' }, [nombre, acciones]));
    // La lista sigue hacia abajo (P256): se nota mientras haya más por ver
    const sigue = () => nav.toggleAttribute('data-sigue', nav.scrollHeight - nav.clientHeight - nav.scrollTop > 4);
    nav.addEventListener('scroll', sigue, { passive: true });
    if (global.ResizeObserver) { const ro = new global.ResizeObserver(sigue); [nav, ...categorias].forEach((n) => ro.observe(n)); }
    ocultaTip = tooltipsMenu(contenedor);
    // La columna mide lo que queda de la ventana debajo de la cabecera (y toda la ventana al bajar), para que la cuenta se
    // vea al final sin tener que bajar la página; las secciones se desplazan dentro de la columna (apd.css)
    const fija = computadora;
    const mide = () => {
      // Nunca más arriba de donde la columna se queda fija (--sb-arriba, apd.css)
      const arriba = Math.max(parseFloat(getComputedStyle(contenedor).top) || 0, (marco || contenedor).getBoundingClientRect().top);
      // La flechita de plegar va fija en el borde derecho de la columna, a la altura de su inicio (apd.css)
      contenedor.style.setProperty('--menu-arriba', `${Math.round(arriba)}px`);
      if (!fija.matches) { contenedor.style.removeProperty('block-size'); return; }
      contenedor.style.blockSize = `calc(100vh - ${Math.round(arriba)}px)`;
    };
    let pendiente = false;
    const pide = () => { if (!pendiente) { pendiente = true; global.requestAnimationFrame(() => { pendiente = false; mide(); }); } };
    global.addEventListener('scroll', pide, { passive: true });
    global.addEventListener('resize', pide);
    // La cabecera cambia de alto al cargar las letras y las franjas de prueba: se vuelve a medir
    global.addEventListener('load', pide);
    if (global.ResizeObserver) new global.ResizeObserver(pide).observe(document.body);
    mide();
    // En una ventana baja, la sección actual queda a la vista dentro de la lista
    const aqui = nav.querySelector('[aria-current="page"]');
    if (computadora.matches && aqui) nav.scrollTop = Math.max(0, aqui.offsetTop + aqui.offsetHeight - nav.offsetTop - nav.clientHeight / 2);
    pintaPendientesMenu(contenedor, perfil);
  }

  /* Tablas que no caben en su espacio (auditoría 2026-12-26, B1-01 y B4-02), desde 760 px (en teléfono ya son tarjetas):
     con botones o enlaces pasan a tarjetas (data-tarjetas, apd.css), para que ninguno quede fuera de la vista; sin ellos,
     el marco recibe el foco, con el nombre de la tabla, para desplazarla con el teclado. Se mide y no se fija un ancho
     porque el espacio depende también del menú (abierto o plegado) y de lo que traiga la tabla. */
  function acomodaTablas() {
    const conColumnas = global.matchMedia('(min-width: 760px)');
    document.querySelectorAll('.tabla-marco').forEach((marco, i) => {
      const tabla = marco.querySelector('table');
      if (!tabla) return;
      let ancho = -1;
      const cabe = () => marco.scrollWidth <= marco.clientWidth + 1;
      const mide = () => {
        const alto = global.scrollY;
        ancho = marco.clientWidth;
        marco.removeAttribute('data-tarjetas');
        const falta = conColumnas.matches && !cabe();
        const acciones = Boolean(tabla.querySelector('tbody a, tbody button'));
        marco.toggleAttribute('data-tarjetas', falta && acciones);
        if (falta && !acciones) {
          const titulo = tabla.caption;
          if (titulo && !titulo.id) titulo.id = `tabla-titulo-${i}`;
          marco.tabIndex = 0;
          marco.setAttribute('role', 'region');
          marco.setAttribute('aria-labelledby', titulo ? titulo.id : tabla.getAttribute('aria-labelledby') || '');
        } else ['tabindex', 'role', 'aria-labelledby'].forEach((a) => marco.removeAttribute(a));
        // Al medirla como tabla la página se acorta un instante: se conserva el lugar donde se leía
        if (global.scrollY !== alto) global.scrollTo({ top: alto, behavior: 'instant' });
      };
      // Al pintar las filas, después de que el módulo «tabla» prepara sus celdas y antes de que se vean
      marco.addEventListener('formkit:tabla', () => global.queueMicrotask(mide));
      if (!global.ResizeObserver) return;
      const ro = new global.ResizeObserver(() => { if (marco.clientWidth !== ancho || (!marco.hasAttribute('data-tarjetas') && !marco.hasAttribute('tabindex') && !cabe())) mide(); });
      ro.observe(marco);
      ro.observe(tabla);
    });
  }
  acomodaTablas();

  /* Acomodo de escritorio (decisión de Liber del 25/10/2026; docs/diseno-escritorio/DIAGNOSTICO.md, 4.1 y 4.2): algunas
     piezas cambian de lugar en computadora y regresan al suyo en pantallas más chicas, para que el teléfono y la tableta
     queden exactamente como estaban (mismo orden, mismos textos). Por ejemplo, la ficha de la persona entra a «Datos de la
     persona» de la franja de contexto. Cada pieza recuerda su lugar con un marcador vacío.
     consulta: la de matchMedia (p. ej. «(min-width: 1024px)»); movimientos: [[nodo, destino], …], en orden. */
  function acomodaEscritorio(consulta, movimientos) {
    const mq = global.matchMedia(consulta);
    const lista = movimientos.filter(([nodo, destino]) => nodo && destino);
    const marcas = lista.map(([nodo]) => { const m = document.createComment(' lugar en pantallas chicas '); nodo.before(m); return m; });
    const acomoda = () => lista.forEach(([nodo, destino], i) => {
      if (mq.matches) { if (nodo.parentNode !== destino) destino.append(nodo); } else if (marcas[i].nextSibling !== nodo) marcas[i].after(nodo);
    });
    mq.addEventListener('change', acomoda);
    acomoda();
    return mq;
  }

  /* La persona arriba de los pasos (pedido de Liber del 14/12/2026, «Revisar una solicitud» y «Cita de cotejo»): desde
     1280 px, con la barra de pasos vertical, la fotografía, el nombre, la CURP y la adscripción van en la columna de los
     pasos, arriba de «Paso 1 de N», y ya no en la franja (app/apd.css). Es una copia de lo que la franja muestra entre 1024
     y 1279 px; sólo se ve una de las dos. La fotografía llega después (archivo de prueba): se copia cuando aparece. */
  function personaLateral(foto, quien) {
    const barra = document.querySelector('[data-con-formulario]');
    if (!foto || !quien || !barra) return null;
    const copiaFoto = foto.cloneNode(true);
    const lado = el('div', { class: 'persona-lateral' }, [copiaFoto, quien.cloneNode(true)]);
    new MutationObserver(() => copiaFoto.replaceChildren(...[...foto.childNodes].map((n) => n.cloneNode(true)))).observe(foto, { childList: true });
    barra.prepend(lado);
    return lado;
  }

  /* Sin franja arriba mientras se ven los pasos (pedido de Liber del 19/12/2026, «Revisar una solicitud» y «Cita de
     cotejo»): desde 1280 px, con la barra de pasos a la vista, la solicitud (tipo, folio y vuelta o cita), la etiqueta de
     la última oportunidad y «Datos de la persona» pasan a la columna de los pasos, debajo de la persona, y la franja no se
     muestra (app/apd.css). El estado no se lleva: mientras se revisa siempre dice lo mismo. Al registrar, la barra se
     oculta y todo regresa a la franja, pero desde 1280 px la franja ya no se muestra (reporte de Liber del 20/12/2026): la
     tarjeta del resultado dice cómo quedó y trae el regreso (app/apd.css). */
  function franjaEnColumna(lado, nodos) {
    const barra = document.querySelector('[data-con-formulario]');
    if (!lado || !barra) return;
    const lista = nodos.filter(Boolean);
    const marcas = lista.map((n) => { const m = document.createComment(' lugar en la franja '); n.before(m); return m; });
    const caja = el('div', { class: 'persona-lateral-caso' });
    lado.append(caja);
    const mq = global.matchMedia('(min-width: 1280px)');
    const acomoda = () => {
      const enColumna = mq.matches && !barra.hidden;
      lista.forEach((n, i) => { if (enColumna) { if (n.parentNode !== caja) caja.append(n); } else if (marcas[i].nextSibling !== n) marcas[i].after(n); });
    };
    mq.addEventListener('change', acomoda);
    new MutationObserver(acomoda).observe(barra, { attributes: true, attributeFilter: ['hidden'] });
    acomoda();
  }

  /* «Entregar la credencial» y «Atender la reposición» con el diseño de «Cotejo documental» (decisión de Liber del 22/12/2026):
     la persona y los pasos en la columna [data-columna]. Desde 1280 px va a la izquierda; debajo, arriba de lo que toca hacer.
     p: la persona; caso y linea: qué acreditación es; detalle: [título, pares] de lo que se consulta plegado; pasos: sus
     nombres; actual: el que toca (pasos.length si ya terminó); alIr: los pasos ya abiertos, { índice: función }. Sin pasos, sólo
     la persona. */
  function columnaDeTrabajo(datos, { p, caso, linea, detalle, pasos = [], actual = 0, alIr = {} }) {
    const columna = document.querySelector('[data-columna]');
    const nombre = APD.nombreCompleto(p);
    const foto = el('div', { class: 'perfil-foto perfil-foto-chica' }, [el('span', { class: 'perfil-iniciales', 'aria-hidden': 'true', texto: `${(p.nombre || '').charAt(0)}${(p.primer_apellido || '').charAt(0)}` })]);
    // La fotografía de su cuenta, para comprobar que es ella
    if (typeof APD_ARCHIVOS_PRUEBA !== 'undefined') {
      APD_ARCHIVOS_PRUEBA.foto(p.curp).then((r) => { if (r && r.blob) foto.append(el('img', { class: 'perfil-imagen', src: URL.createObjectURL(r.blob), alt: `Fotografía de la cuenta de ${nombre}` })); });
    }
    columna.querySelector('[data-persona]').replaceChildren(foto,
      el('div', { class: 'franja-quien' }, [el('p', { class: 'franja-nombre', texto: nombre }), el('p', { class: 'franja-dato mono', texto: p.curp || '' })]),
      el('div', { class: 'persona-lateral-caso' }, [el('p', { class: 'titulo-paso', texto: caso }), APD.lineaDatos(linea.filter(Boolean)),
        el('details', { class: 'plegable franja-datos' }, [el('summary', { class: 'plegable-titulo', texto: detalle[0] }), el('div', { class: 'franja-datos-panel' }, [APD.datosLista(detalle[1])])])]));
    const lugar = columna.querySelector('[data-pasos]');
    const pinta = (ahora) => {
      if (!pasos.length) { lugar.replaceChildren(); return; }
      const paso = (texto, i) => {
        const hecho = i < actual && i !== ahora;
        // La palabra del estado, como en la barra del estándar (1.9.7): no lo dice sólo el color
        const M = FormKit.config.mensajes;
        const estado = i === ahora ? M.pasoActual : hecho ? M.pasoHecho : M.pasoPendiente;
        const partes = [el('span', { class: 'pasos-bolita' }, [el('span', { class: 'pasos-num', texto: String(i + 1) }), APD.icono('palomita', 'icono icono-sm pasos-icono pasos-hecho')]),
          el('span', { class: 'pasos-etq' }, [document.createTextNode(`${texto} `), el('span', { class: 'pasos-estado', texto: estado })])];
        const attrs = { class: 'pasos-btn', 'data-hecho': hecho ? '' : null, 'aria-current': i === ahora ? 'step' : null };
        // Sólo es un botón el paso al que de verdad se puede ir
        if (!alIr[i] || i === ahora) return el('li', { class: 'pasos-item' }, [el('div', attrs, partes)]);
        const b = el('button', { type: 'button', ...attrs, 'aria-label': `Ir al paso ${i + 1} de ${pasos.length}: ${texto}, ${estado}` }, partes);
        b.addEventListener('click', () => { pinta(i); alIr[i](); });
        return el('li', { class: 'pasos-item' }, [b]);
      };
      lugar.replaceChildren(el('nav', { 'aria-label': 'Avance' }, [el('ol', { class: 'pasos' }, pasos.map(paso)),
        el('p', { class: 'pasos-actual', 'aria-hidden': 'true', texto: ahora < pasos.length ? `Paso ${ahora + 1} de ${pasos.length} · ${pasos[ahora]}` : 'Terminado' })]));
    };
    pinta(actual);
    columna.hidden = false;
    return { ir: pinta };
  }

  /* Concentrado de asistencia del grupo (pedido de Liber, 2026-10-18): una fila por persona y una columna por día, con
     los días asistidos y si conserva el derecho a examen. La captura sigue siendo por día («Asistencia»); esto es la
     vista de conjunto, en la ficha del grupo (en curso o concluido). El último día es el del examen:
     su asistencia es el pase de lista del examen. Sólo cuenta como falta lo marcado «No» (antes «Faltó»); un día que ya
     pasó sin capturar se señala aparte («Sin capturar»), como en la captura.
     marco: el [data-tabla] con [data-conc-encabezado], [data-conc-filas] y [data-conc-leyenda].
     El pase de lista ya viene en datos.asistencia (en la prueba lo aplica APD.cargar; en el SIA, apd.asistencia). */
  /* ¿Se quedó sin derecho a examen por faltas? Las faltas registradas antes del día del examen contra las permitidas
     (dias_duracion − dias_minimos_asistencia). Lo usan el concentrado y la lista de personas de la ficha del grupo, para
     que digan lo mismo (auditoría 2026-10-20, C4-07: la lista decía «Inscrita» a quien el concentrado marcaba «Sin
     derecho»). */
  function sinDerechoPorFaltas(datos, x, insId) {
    const { c } = x;
    if (!c) return false;
    const ultimo = c.dias_duracion;
    let faltas = 0;
    for (let n = 1; n <= ultimo; n++) {
      const a = datos.asistencia.find((r) => r.inscripcion_id === insId && r.dia === n);
      if (a && a.asistio === false && !(n === ultimo && ultimo > 1)) faltas += 1;
    }
    return faltas > c.dias_duracion - c.dias_minimos_asistencia;
  }
  function pintaConcentrado(marco, datos, x) {
    const { g, c } = x;
    if (!marco || !c || !g.fecha_inicio) return;
    const hoy = APD.hoy(datos);
    const ultimo = c.dias_duracion;
    const permitidas = c.dias_duracion - c.dias_minimos_asistencia;
    const fechaDia = (n) => APD.sumaDias(g.fecha_inicio, n - 1);
    const registro = (insId, n) => {
      const a = datos.asistencia.find((r) => r.inscripcion_id === insId && r.dia === n);
      return a ? a.asistio : null;
    };
    const $$ = (s) => marco.querySelector(s);
    const dias = Array.from({ length: ultimo }, (_, k) => k + 1);
    // El último día: «examen» o, en el curso de primera vez, «repaso de conocimientos y examen final» (sesión del 23/10/2026)
    const final = APD.diaFinal(c).toLowerCase();
    $$('[data-conc-encabezado]').replaceChildren(...['Persona', ...dias.map((n) => `${APD.fechaCorta(fechaDia(n))}${n === ultimo && ultimo > 1 ? ` · ${final}` : ''}`), 'Días', 'Examen']
      .map((t) => el('th', { scope: 'col', texto: t })));
    const persona = Object.fromEntries(datos.solicitante.map((p) => [p.id, p]));
    const sols = Object.fromEntries(datos.solicitud.map((s) => [s.id, s]));
    const inscritas = g.estado === 'cancelado' ? [] : x.inscritas;
    const filas = inscritas.map((i) => {
      const s = sols[i.solicitud_id] || {};
      const quien = APD.nombreCompleto(persona[s.solicitante_id] || {});
      let asistidos = 0;
      let faltas = 0;
      // Ficha compacta (propuesta A, 2026-10-18): ✓ y ✗ con su texto para el lector; sólo «Sin derecho» lleva color
      const marca = (simbolo, texto, clase) => el('td', { class: clase }, [el('span', { 'aria-hidden': 'true', texto: simbolo }), el('span', { class: 'solo-lector', texto })]);
      const celdas = dias.map((n) => {
        const r = registro(i.id, n);
        const examen = n === ultimo && ultimo > 1;
        if (r === true) { asistidos += 1; return marca('✓', examen ? 'Presente' : 'Asistió', 'conc-si'); }
        if (r === false) { if (!examen) faltas += 1; return marca('✗', examen ? 'No llegó' : 'Faltó', 'conc-no'); }
        const f = fechaDia(n);
        if (f < hoy) return el('td', {}, [el('span', { class: 'conc-hueco', texto: 'Sin capturar' })]);
        return el('td', { class: 'texto-gris', texto: f === hoy ? 'Hoy' : '—' });
      });
      const sinDerecho = sinDerechoPorFaltas(datos, x, i.id);
      const derecho = el('span', { class: sinDerecho ? 'conc-sin-derecho' : 'texto-gris',
        texto: sinDerecho ? 'Sin derecho' : i.examen_suspendido ? 'Suspendido' : registro(i.id, ultimo) === true ? 'Lo presentó' : faltas === permitidas && faltas ? 'Ya no puede faltar' : 'Con derecho' });
      return el('tr', {}, [el('td', { texto: quien }), ...celdas, el('td', { class: 'sin-corte', texto: `${asistidos} de ${ultimo}` }), el('td', {}, [derecho])]);
    });
    $$('[data-conc-filas]').replaceChildren(...filas);
    const leyenda = $$('[data-conc-leyenda]');
    if (leyenda) leyenda.textContent = `Asistencia del grupo ${g.folio} por persona y por día`;
    const vacia = marco.querySelector('[data-conc-vacia]');
    if (vacia) vacia.hidden = filas.length > 0;
    marco.dispatchEvent(new CustomEvent('formkit:tabla'));
  }

  /* El cupo, lugar por lugar (Liber, 27/12/2026: en la barra «no se sabe dónde está el 4, dónde está el 5, cuándo se
     llena»): un cuadro numerado por lugar, con «Mínimo» y «Límite» escritos bajo el suyo. Gris quien ya está, dorado quien
     se agrega, blanco lo libre y rojo quien ya no cabe. Los cuadros son sólo para la vista: el título, las cantidades y la
     línea de abajo dicen lo mismo al lector. */
  // ya: las que ya están en el grupo (en «Agregar personas»), aparte de las que se agregan. nota: en la ficha del grupo ya
  // armado, donde nadie se agrega, lo que se suma a la última línea ('' si nada)
  function medidorCupo(n, minimo, maximo, { ya = null, nota = null } = {}) {
    const plural = APD.plural;
    const enFicha = nota !== null;
    const tono = n > maximo ? 'error' : n >= minimo ? 'ok' : 'pend';
    const falta = minimo - n;
    const sobran = Math.max(0, n - maximo);
    const libres = Math.max(0, maximo - n);
    const previas = enFicha ? n : ya || 0;
    const linea = sobran ? `Pasa del límite de ${maximo}: ${sobran === 1 ? 'sobra 1 persona' : `sobran ${sobran} personas`}.`
      : falta > 0 ? `${falta === 1 ? 'Falta 1 persona' : `Faltan ${falta} personas`} para el mínimo de ${minimo}.`
        : libres === 0 ? `El grupo ${enFicha ? 'está' : 'queda'} lleno: llega al límite de ${maximo}.`
          : `Ya llega al mínimo de ${minimo}.`;
    const parteDe = (i) => (i > maximo ? 'sobra' : i <= previas ? 'ya' : i <= n ? 'agregan' : 'libre');
    const lugares = Array.from({ length: Math.max(n, maximo) }, (_, k) => k + 1).map((i) => {
      const marca = i === maximo ? 'Límite' : i === minimo ? 'Mínimo' : null;
      return el('span', { class: 'cupo-lugar', 'data-parte': parteDe(i), ...(marca ? { 'data-marca': marca } : {}) }, [el('span', { class: 'cupo-lugar-num', texto: String(i) })]);
    });
    const cantidades = [
      enFicha ? ['ya', `${n} en el grupo`] : ya === null ? null : ['ya', ya === 1 ? '1 ya está' : `${ya} ya están`],
      enFicha ? null : ['agregan', ya === null ? (n === 1 ? '1 elegida' : `${n} elegidas`) : (n - ya === 1 ? '1 se agrega' : `${n - ya} se agregan`)],
      ['libre', plural(libres, 'lugar libre', 'lugares libres')]
    ].filter(Boolean);
    return el('div', { class: 'cupo-medidor', 'data-tono': tono }, [
      el('p', { class: 'cupo-medidor-titulo', texto: `El grupo ${enFicha || (ya !== null && n === ya) ? 'tiene' : 'queda con'} ${n} de ${maximo} personas` }),
      el('ul', { class: 'cupo-medidor-partes' }, cantidades.map(([parte, texto]) => el('li', { 'data-parte': parte, texto }))),
      el('div', { class: 'cupo-lugares', 'aria-hidden': 'true' }, lugares),
      el('p', { class: 'cupo-medidor-linea', texto: [linea, nota].filter(Boolean).join(' ') })
    ]);
  }

  global.APD_PERSONAL = { medidorCupo, PERFILES, filaEspera, bloqueEspera, lunesDe, primerDiaPosible, ultimoDiaPosible, diasInhabiles, ocupado, razonNoInicio, bloquesEspera, lasQueMasEsperan,
    delDia, motivoDiaCita, vigilaDiaCita, motivoHoraLlena,
    credencialesPorEntregar, reposicionesPorAtender, datosReposicion, eventosDeAcreditacion, columnaDeTrabajo,
    enlaceDelPerfil, conHecho, loDelDia, perfilQueLleva, llevaElGrupo,
    iconoMenu, insigniaTipo, misGrupos, porRevisar, REVISORA, INSTRUCTORA, CAPACITACION, INSTRUCTORES, perfilDePrueba, perfilDePantalla, perfilDeDireccion, abrePantalla, quienEs, seccionesDelPerfil, soloConsultaReposicion, gruposSoloLectura, asignaInstructor, fichaGrupo, conPerfil, nombreDeCuenta, nombreInstructor, guardaGrupo, CURSOS, claveCurso, deClave,
    organizacionDe, enEspera, grupo, grupos, limiteConfirmar, siguePara, esperaDeCurso, armaGrupos, leTocaGrupo, siguienteFolioGrupo, plazoRevision, revisiones, guardaRevision, guardaCotejo, SITUACION, citas, cargadosEnPausa, diaDe, horaDe, siguienteExpediente, pintaCargaCitas, espera, vuelta, corregidos, senales, pintaSesion, pintaConcentrado,
    retiraRevision, retiraCotejo, guardaFactura, retiraFactura, FACTURACION, dias, retiraGrupo, guardaGrupoComprobado, razonNoConfirma, sinDerechoPorFaltas, acomodaEscritorio, personaLateral, franjaEnColumna };
}(window));
