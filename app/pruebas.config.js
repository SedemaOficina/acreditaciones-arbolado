/* =========================================================
   pruebas.config.js · Lo propio de este sistema en el menú de pruebas (sólo en la versión de prueba)

   El menú es el del estándar «menu-de-pruebas» de SedemaOficina/estandares-sia (app/menu-de-pruebas.js, copia que genera
   herramientas/construir-sitio.mjs). Aquí va con quién se entra, qué pantallas y casos hay, qué recorrer y cómo se abre
   cada parada. Una pantalla o un caso nuevo entra aquí (o en app/casos-prueba.js) en el mismo cambio que lo crea.

   · personas: una por papel. Las solicitantes son genéricas («Podador(a)»); el nombre ficticio va en cada caso.
   · pantallas: todas, con quien la usa; las que cambian según el perfil van una vez por perfil.
   · casos: salen de app/casos-prueba.js, con la persona ficticia que cumple cada situación.
   · recorridos: «Un trámite de principio a fin», donde cada parada entra con quien la hace. El recorrido con una sola
     persona (app/recorrido.js, pedido de Liber del 12/12/2026) sigue aparte: se empieza en «En esta pantalla».
   Se quita al pasar al SIA, junto con menu-de-pruebas.js, pruebas.js, pruebas.css, casos-prueba.js y recorrido.js.
   ========================================================= */
(function () {
  'use strict';
  const franja = document.querySelector('.entorno-pruebas');
  if (!franja || !window.APD_PRUEBAS || !window.MenuPruebas) return;
  const P = window.APD_PRUEBAS;
  const { pagina, form } = P;
  const params = new URLSearchParams(location.search);

  /* ── Personas ── */
  const SOLICITANTE = 'Persona solicitante';
  const PERSONAS = [
    { clave: 'publico', nombre: 'Sin sesión', papel: 'Público', nota: 'Lo que ve cualquiera: inicio y verificar.' },
    { clave: 'nueva', nombre: 'Persona nueva', papel: SOLICITANTE, nota: 'Con su cuenta recién creada, sin trámites.' },
    { clave: 'podador', nombre: 'Podador(a)', papel: SOLICITANTE, nota: 'Con trámites o acreditación de poda y derribo.' },
    { clave: 'dictaminador', nombre: 'Dictaminador(a)', papel: SOLICITANTE, nota: 'Tiene la de poda y tramita la de dictaminador técnico.' },
    { clave: 'anterior', nombre: 'Del registro anterior', papel: SOLICITANTE, nota: 'Ya estaba acreditada; todavía sin cuenta.' },
    { clave: 'revision', nombre: 'María Ejemplo Revisora', papel: 'Atención de trámites', nota: 'Revisa, atiende citas, arma grupos y entrega credenciales.' },
    { clave: 'facturacion', nombre: 'Sofía Ejemplo Facturadora', papel: 'Facturación', nota: 'Carga la factura de cada pago.' },
    { clave: 'capacitacion', nombre: 'Patricia Ejemplo Capacitadora', papel: 'Coordinador(a) de capacitación', nota: 'Asigna instructor, confirma grupos y sube el material.' },
    { clave: 'instructor', nombre: 'Laura Ejemplo Instructora', papel: 'Instructor(a)', nota: 'Pasa asistencia y aplica el examen.' },
    { clave: 'examen', nombre: 'Persona en su examen', papel: 'Examen en línea', nota: 'Entra con su código, sin cuenta.' },
    { clave: 'directivo', nombre: 'Rosa Ejemplo Directiva', papel: 'Directivo', nota: 'Consulta y cancela acreditaciones.' },
    { clave: 'administracion', nombre: 'Alberto Ejemplo Administrador', papel: 'Administración del sistema', nota: 'Horarios, lugares, plazos y catálogos.' }
  ];
  const DE_PERFIL = { revision_cotejo: 'revision', instructor: 'instructor', capacitacion: 'capacitacion', directivo: 'directivo', administracion: 'administracion', facturacion: 'facturacion' };

  /* ── Pantallas, en el orden en que se recorren ──
     [clave, persona, nombre, dirección (o función de los datos), qué probar, extra: { como, parte, cuando }]
       como: con qué caso se abre la sesión («nadie» la cierra; las del personal no la tocan).
       parte: con qué parte de la dirección (#olvide) se reconoce.
       cuando: con qué parámetro se reconoce, si la misma página tiene varias paradas del mismo papel. */
  const folioDe = (d, f) => encodeURIComponent((d.solicitud.find(f) || {}).folio || '');
  const grupoDe = (d, f) => encodeURIComponent((d.grupo.find(f) || {}).folio || '');
  const numeroConReposicion = (d, estado) => {
    const r = (d.reposicion || []).find((x) => x.estado === estado);
    return encodeURIComponent(((r && d.acreditacion.find((a) => a.id === r.acreditacion_id)) || {}).numero || '');
  };
  const porEntregar = (d, s) => d.acreditacion.some((a) => a.solicitud_id === s.id && a.origen === 'sistema' && !a.entregada_en && !a.cancelada_en);
  const enCurso = (g) => g.estado === 'en_curso';
  const VIGENTE = 'PD-2026-K100';
  const PANTALLAS = [
    ['inicio', 'publico', 'Inicio', 'index.html', 'Elegir entre tramitar y verificar; el acceso para personal, al pie.', { como: 'nadie' }],
    ['pasos', 'publico', 'Pasos y requisitos', 'pasos-y-requisitos.html', 'Leer los pasos y abrir los requisitos de cada curso.', { como: 'nadie' }],
    ['verificar', 'publico', 'Verificar una acreditación', 'verificar.html', 'Buscar un número. «Llenar con datos ficticios» pone uno que existe.', { como: 'nadie' }],
    ['ayuda-tramite', 'publico', 'Ayuda del trámite', 'ayuda-tramite.html', 'Buscar una duda y ver qué hacer en cada paso.', { como: 'nadie' }],
    ['cuenta', 'publico', 'Crear cuenta', 'cuenta.html', 'Avanzar paso por paso; dejar algo vacío y ver el mensaje.', { como: 'nadie' }],
    ['entrar', 'publico', 'Entrar', 'entrar.html', 'Entrar con datos correctos y con una contraseña equivocada.', { como: 'nadie' }],
    ['recuperar', 'publico', 'Contraseña olvidada', 'entrar.html#olvide', 'Pedir el código y crear otra contraseña con él.', { como: 'nadie', parte: 'olvide' }],
    ['nueva-contrasena', 'publico', 'Crear otra contraseña', 'entrar.html#codigo', 'Escribir el código, también uno equivocado. Primero pídelo en la pantalla anterior.', { como: 'nadie', parte: 'codigo' }],
    ['acceso-personal', 'publico', 'Acceso para personal', 'acceso-personal.html', 'Entrar con el usuario de ejemplo y con una contraseña equivocada.', { como: 'nadie' }],
    ['tramites-nueva', 'nueva', 'Mis trámites, sin trámites', 'tramites.html', 'La pantalla vacía y cómo empezar una solicitud.', { como: 'nueva' }],
    ['solicitud', 'nueva', 'Solicitud nueva', 'solicitud.html', 'Llenar los pasos, cargar documentos y enviar.', { como: 'nueva' }],
    ['tramites', 'podador', 'Mis trámites', 'tramites.html', 'Ver en qué va su trámite y qué sigue.', { como: 'cita' }],
    ['solicitud-corregir', 'podador', 'Corregir una solicitud', (d) => `solicitud.html?folio=${encodeURIComponent(folioDelCaso('obs-poda', d))}`, 'Cambiar solo lo observado y reenviar.', { como: 'obs-poda' }],
    ['corregir', 'podador', 'Cargar el documento correcto', (d) => `corregir.html?folio=${encodeURIComponent(folioDelCaso('cita-pausa', d))}`, 'Cargar el documento que no coincidió en la cita.', { como: 'cita-pausa' }],
    ['material', 'podador', 'Material de estudio', 'material.html', 'Abrir y descargar los documentos. Sin cuenta, o antes de terminar el cotejo documental, no se abren.', { como: 'espera' }],
    ['perfil', 'podador', 'Mi perfil', 'datos.html', 'Cambiar su contacto o su fotografía.', { como: 'cita' }],
    ['documento', 'podador', 'Documentos del trámite', (d) => `documento.html?folio=${encodeURIComponent(folioDelCaso('acreditada', d))}`, 'Abrir cada documento e imprimirlo.', { como: 'acreditada' }],
    ['reposicion', 'podador', 'Pedir la reposición de la credencial', (d) => `reposicion.html?numero=${encodeURIComponent(numeroDelCaso('repos-puede', d))}`, 'Elegir el motivo y ver qué pide cada uno.', { como: 'repos-puede' }],
    ['tramites-dictaminador', 'dictaminador', 'Mis trámites (dictaminador)', 'tramites.html', 'Iniciar la solicitud de dictaminador técnico.', { como: 'dict-puede' }],
    ['solicitud-dictaminador', 'dictaminador', 'Solicitud de dictaminador', 'solicitud.html?tipo=dictaminador', 'Estudios y experiencia: ver qué se pide según lo que contesta.', { como: 'dict-puede' }],
    ['cuenta-anterior', 'anterior', 'Crear cuenta, del registro anterior', (d) => `cuenta.html?migrada=${encodeURIComponent((personaDelCaso('kobo-renovar', d) || {}).id || '')}`, 'Crear la cuenta con una CURP que ya estaba acreditada.', { como: 'nadie' }],
    ['revision', 'revision', 'Pendientes de revisión documental', 'revision.html', 'Buscar, filtrar y abrir una solicitud.'],
    ['revisar', 'revision', 'Revisar una solicitud', (d) => `revisar.html?folio=${folioDe(d, (s) => s.estado === 'enviada' && s.tipo_acreditacion === 'poda' && s.modalidad === 'nueva')}`, 'Un documento a la vez: aceptar, observar y registrar el resultado.'],
    ['citas', 'revision', 'Cotejo documental', 'citas.html', 'Cambiar de día y atender una cita.'],
    ['cotejo', 'revision', 'Atender una cita de cotejo documental', (d) => `cotejo.html?folio=${encodeURIComponent(folioDelCaso('cita', d))}`, 'Presionar «Atenderla como si fuera…», porque su cita es otro día, y comprobar a la persona, los originales y el pago. Con la cita a medias, recargar: ofrece seguir donde iba.'],
    ['grupos', 'revision', 'Grupos', 'grupos.html', 'Ver quiénes esperan y qué grupos hay.'],
    ['grupos-armar', 'revision', 'Armar un grupo', 'grupos.html?curso=dictaminador-nueva', 'Elegir la semana y las personas.', { cuando: ['curso', 'grupo', 'tramite'] }],
    ['grupo', 'revision', 'Un grupo', (d) => `grupo.html?folio=${grupoDe(d, enCurso)}`, 'Ver a las personas, las fechas y la asistencia.'],
    ['grupos-terminados', 'revision', 'Grupos terminados', 'grupos-terminados.html', 'Abrir un grupo concluido y ver sus resultados.'],
    ['credenciales', 'revision', 'Credenciales por entregar', 'credenciales.html', 'Buscar a quien viene por su credencial.'],
    ['entregar', 'revision', 'Entregar la credencial', (d) => `entregar.html?folio=${folioDe(d, (s) => porEntregar(d, s))}`, 'Comprobar la identidad, tomar la fotografía y registrar la entrega.'],
    ['emitir', 'revision', 'Emitir la que esperaba el pago', (d) => `entregar.html?folio=${folioDe(d, (s) => APD.esperaLiquidacion(d, s))}&espera=pago`, 'Emitir cuando la institución de gobierno ya terminó de pagar.', { cuando: ['espera'] }],
    ['reposiciones', 'revision', 'Reposiciones por atender', 'reposiciones.html', 'Ver qué sigue en cada reposición.'],
    ['atender-reposicion', 'revision', 'Atender una reposición', (d) => `atender-reposicion.html?numero=${numeroConReposicion(d, 'solicitada')}`, 'Revisar el acta: aceptarla o pedir que la corrija.'],
    ['acreditaciones', 'revision', 'Consulta de acreditaciones', 'acreditaciones.html', 'Buscar por número, nombre o CURP.'],
    ['acreditacion', 'revision', 'Una acreditación', `acreditacion.html?numero=${VIGENTE}`, 'Ver su vigencia y sus documentos.'],
    ['ventanilla', 'revision', 'Consulta de trámites', 'ventanilla.html', 'Buscar a una persona y ver en qué va su trámite.'],
    ['corregir-correo', 'revision', 'Cambiar el correo de quien lo perdió', (d) => `ventanilla.html?persona=${encodeURIComponent((personaDelCaso('cita', d) || {}).id || '')}&corregir=1`, 'Elegir «Correo de su cuenta»: pide a la persona presente y su identificación oficial. Al guardar, avisa a los dos correos.', { cuando: ['corregir'] }],
    ['perfil-personal', 'revision', 'Mi perfil (personal)', 'perfil-personal.html', 'Ver qué puede hacer su perfil.'],
    ['ayuda', 'revision', 'Ayuda (personal)', 'ayuda.html', 'Buscar una duda; cada perfil ve lo suyo.'],
    ['facturacion', 'facturacion', 'Por facturar', 'facturacion.html', 'Ver quién espera factura y buscar una cargada.'],
    ['factura', 'facturacion', 'Cargar una factura', (d) => `factura.html?folio=${folioDe(d, (s) => s.estado === 'lista_para_curso' && !s.factura_id)}`, 'Cargar el PDF y el XML, y ver los datos que se leen. En el menú, «Cargar una factura ficticia» pone los dos.'],
    ['grupos-capacitacion', 'capacitacion', 'Grupos (Capacitación)', 'grupos.html?perfil=capacitacion', 'Ver lo que le toca confirmar.'],
    ['grupo-capacitacion', 'capacitacion', 'Confirmar un grupo', (d) => `grupo.html?folio=${grupoDe(d, (g) => g.estado === 'en_integracion' && d.inscripcion.filter((i) => i.grupo_id === g.id && i.activa).length >= 5)}&perfil=capacitacion`, 'Asignar a la persona instructora y confirmar.'],
    ['material-personal', 'capacitacion', 'Material de estudio (personal)', 'material-personal.html', 'Subir, reemplazar u ocultar un documento.'],
    ['mis-grupos', 'instructor', 'Mis grupos', 'mis-grupos.html', 'Abrir el grupo en curso.'],
    ['asistencia', 'instructor', 'Asistencia de un grupo', (d) => `asistencia.html?folio=${grupoDe(d, enCurso)}`, 'Pasar la asistencia del día y corregir otro día. Con «Quitar la conexión», se guarda en el equipo y se envía al volver.'],
    ['aplicar', 'instructor', 'Aplicación de examen', (d) => `aplicar.html?folio=${grupoDe(d, enCurso)}`, 'Pasar lista, dar códigos y ver los resultados. Suspender un examen: «Mis trámites» de esa persona lo dice. Con «Quitar la conexión», el código sale al volver.'],
    ['examen', 'examen', 'Examen en línea', 'examen.html', 'En el menú, «Usar el código de alguien del grupo en curso»; entrar y contestar.'],
    ['acreditaciones-directivo', 'directivo', 'Consulta de acreditaciones (Directivo)', 'acreditaciones.html?perfil=directivo', 'Buscar una acreditación vigente.'],
    ['acreditacion-directivo', 'directivo', 'Cancelar una acreditación', `acreditacion.html?numero=${VIGENTE}&perfil=directivo`, 'Presionar «Cancelar acreditación» y ver qué pide.'],
    ['grupos-directivo', 'directivo', 'Grupos (Directivo)', 'grupos.html?perfil=directivo', 'Ver los grupos, solo de consulta.'],
    ['ventanilla-directivo', 'directivo', 'Consulta de trámites (Directivo)', 'ventanilla.html?perfil=directivo', 'Buscar un trámite, solo de consulta.'],
    ['configuracion', 'administracion', 'Configuración', 'configuracion.html', 'Cambiar un horario o un plazo, con su motivo.'],
    ['catalogos', 'administracion', 'Catálogos', 'catalogos.html', 'Corregir o juntar empresas y carreras repetidas.']
  ].map(([clave, persona, nombre, url, prueba, extra]) => Object.assign({ clave, persona, nombre, url, prueba }, extra));

  /* ── Cuando algo sale mal: los 19 casos de las páginas de error y los avisos del sistema (Liber, 27/12/2026) ──
     [clave, persona, nombre, pantalla, dirección, qué probar, qué debe verse, con qué caso entra]. Los provoca
     app/errores-prueba.js con ?error=. 404.html y mantenimiento.html las pone el servidor y no llevan menú: se ven dentro
     de la pantalla, para poder seguir con «Siguiente». */
  const conError = (url, error) => `${url}${url.includes('?') ? '&' : '?'}error=${error}`;
  const SOLICITUD = 'solicitud.html?tipo=dictaminador';
  const REVISAR = (d) => `revisar.html?folio=${folioDe(d, (s) => s.estado === 'enviada')}`;
  const FALLAS = [
    ['error-404', 'publico', 'La página no existe', 'inicio', conError('index.html', 'fija-404.html'), 'Abrir una dirección mal escrita.', 'Dice que no se encontró y lleva al inicio.', 'nadie'],
    ['error-registro', 'podador', 'El trámite no aparece', 'documento', 'documento.html?folio=APD-S-2026-99999', 'Abrir un folio que no existe o que es de otra persona.', 'Las dos veces contesta lo mismo, sin decir de quién es.', 'cita'],
    ['error-registro-personal', 'revision', 'El trámite no aparece (personal)', 'revisar', 'revisar.html?folio=APD-S-2026-99999', 'Abrir un folio mal escrito.', 'Lleva a pendientes o a buscarlo.'],
    ['error-permiso', 'revision', 'Su perfil no abre esta sección', 'configuracion', 'configuracion.html?perfil=revision_cotejo', 'Entrar a una sección que no es de su perfil.', 'Dice cuál es su perfil y conserva su menú.'],
    ['error-falla', 'podador', 'El sistema falló', 'tramites', conError('tramites.html', 'falla'), 'Presionar «Intentar de nuevo».', 'La pantalla abre bien la segunda vez.', 'cita'],
    ['error-falla-personal', 'revision', 'El sistema falló (personal)', 'revision', conError('revision.html', 'falla'), 'Copiar los datos para soporte.', 'Son la pantalla, la versión y la hora; nada de la persona.'],
    ['error-mantenimiento', 'podador', 'Sistema en mantenimiento', 'tramites', conError('tramites.html', 'fija-mantenimiento.html'), 'Leer a qué hora regresar.', 'Dice cuándo volver y que la cita, el curso o el examen siguen en pie.', 'cita'],
    ['error-internet', 'podador', 'Sin internet al abrir', 'tramites', conError('tramites.html', 'internet'), 'Presionar «Intentar de nuevo».', 'La lista sale la segunda vez; si vuelve el internet, sale sola.', 'cita'],
    ['error-tarda', 'podador', 'Está tardando mucho', 'tramites', conError('tramites.html', 'tarda'), 'Esperar 10 segundos.', 'Lo dice a los 10 segundos y la lista llega a los 20.', 'cita'],
    ['error-navegador', 'publico', 'El navegador no puede abrirlo', 'inicio', conError('index.html', 'navegador'), 'Leer qué hacer.', 'Pide otro navegador o activar JavaScript, y dice a dónde ir.', 'nadie'],
    ['error-sesion', 'publico', 'La sesión terminó, sin nada a medias', 'entrar', 'entrar.html?aviso=sesion&volver=tramites.html', 'Leer por qué pide entrar otra vez.', 'Al entrar, regresa a donde estaba.', 'nadie'],
    ['error-verificar', 'publico', 'No se pudo verificar', 'verificar', conError('verificar.html', 'verificar'), 'Escribir un número y presionar «Verificar».', 'Dice que todavía no se sabe; no que la credencial sea falsa.', 'nadie'],
    ['aviso-mantenimiento', 'podador', 'Viene un mantenimiento', 'tramites', conError('tramites.html', 'mantenimiento-aviso'), 'Cerrarlo con la ✕ y cambiar de pantalla.', 'No vuelve a salir en esta visita.', 'cita'],
    ['aviso-sesion', 'podador', 'La sesión está por cerrarse', 'tramites', conError('tramites.html', 'sesion-aviso'), 'Ver la cuenta y presionar «Seguir aquí».', 'El recuadro se cierra y la sesión sigue.', 'cita'],
    ['aviso-sesion-fin', 'dictaminador', 'La sesión terminó, con algo a medias', 'solicitud-dictaminador', conError(SOLICITUD, 'sesion-fin'), 'Escribir la contraseña de prueba.', 'La pantalla queda tapada y, al entrar, lo escrito sigue ahí.', 'dict-puede'],
    ['aviso-sesion-fin-personal', 'revision', 'La sesión terminó (personal)', 'revisar', (d) => conError(REVISAR(d), 'sesion-fin'), 'Escribir la contraseña de prueba.', 'Los datos de la persona quedan tapados hasta entrar.'],
    ['aviso-sin-red', 'dictaminador', 'Se fue el internet a la mitad', 'solicitud-dictaminador', conError(SOLICITUD, 'sin-red'), 'Seguir escribiendo.', 'Dice que puede seguir y enviar después.', 'dict-puede'],
    ['aviso-con-red', 'dictaminador', 'Volvió el internet', 'solicitud-dictaminador', conError(SOLICITUD, 'con-red'), 'Esperar 4 segundos.', 'El aviso verde sustituye al amarillo.', 'dict-puede'],
    ['aviso-reviso', 'dictaminador', 'El envío tardó', 'solicitud-dictaminador', conError(SOLICITUD, 'reviso'), 'Ver qué hace antes de pedir otro envío.', 'Revisa solo si llegó; si no, pide enviarla otra vez.', 'dict-puede'],
    ['aviso-archivo', 'dictaminador', 'El documento no terminó de subir', 'solicitud-dictaminador', conError(SOLICITUD, 'archivo'), 'Presionar «Continuar la subida».', 'Dice cuánto va; en la prueba solo se cierra.', 'dict-puede'],
    ['aviso-otra', 'revision', 'Otra persona ya la atendió', 'revisar', (d) => conError(REVISAR(d), 'otra'), 'Ver quién la revisó y a qué hora.', 'Lo marcado no se guardó y ofrece ver la solicitud.'],
    ['aviso-version', 'podador', 'Hay una versión nueva', 'tramites', conError('tramites.html', 'version'), 'Presionar «Actualizar».', 'Se vuelve a cargar la pantalla.', 'cita']
  ].map(([clave, persona, nombre, pantalla, url, prueba, debe, como]) => ({ clave, persona, nombre, pantalla, url, prueba, debe, como, etapa: 'Cuando algo sale mal' }));
  const archivoDe = (p) => p.archivo || (p.archivo = (typeof p.url === 'function' ? String(p.url).match(/`([\w-]+\.html)/)[1] : p.url).split(/[?#]/)[0]);

  /* ── Casos: con quién entra cada uno y a qué pantalla llega ── */
  const QUIEN = { nueva: 'nueva', poda: 'podador', dictaminador: 'dictaminador', kobo: 'anterior' };
  const LLEGA = { nueva: 'tramites-nueva', podador: 'tramites', dictaminador: 'tramites-dictaminador', anterior: 'cuenta-anterior' };
  const DEL_PERSONAL = {
    personal: 'revision', 'personal-ultima-revision': 'revisar', 'personal-reduccion': 'revisar', 'personal-citas': 'citas', 'personal-facturacion': 'facturacion', 'personal-ventanilla': 'ventanilla',
    'personal-grupos': 'grupos', 'personal-programar': 'grupos-armar', 'personal-capacitacion': 'grupos-capacitacion', 'personal-material': 'material-personal',
    'personal-configuracion': 'configuracion', 'personal-asistencia': 'mis-grupos', 'personal-examen': 'aplicar', 'personal-cancelar-instructor': 'acreditaciones',
    'personal-directivo': 'acreditaciones-directivo', 'personal-directivo-grupos': 'grupos-directivo', 'personal-acreditaciones': 'reposiciones'
  };
  let hallados = null; // clave → el caso con su persona ficticia (APD_CASOS_PRUEBA.lista)
  const caso = (clave, d) => {
    if (!hallados) hallados = new Map(APD_CASOS_PRUEBA.lista(d).flatMap((g) => g.casos.map((c) => [c.clave, c])));
    return hallados.get(clave);
  };
  const personaDelCaso = (clave, d) => (caso(clave, d) || {}).persona || null;
  const folioDelCaso = (clave, d) => { const p = personaDelCaso(clave, d); return (p && (APD.solicitudesDe(d, p)[0] || {}).folio) || ''; };
  const numeroDelCaso = (clave, d) => { const p = personaDelCaso(clave, d); return (p && (APD.acreditacionesDe(d, p)[0] || {}).numero) || ''; };
  function casos(d) {
    // Qué persona ficticia es, para buscarla después en las pantallas del personal
    const con = (c) => (c.persona ? ` Con ${APD.nombreCompleto(c.persona)}${c.migrada ? '' : ((f) => (f ? `, ${f}` : ''))((APD.solicitudesDe(d, c.persona)[0] || {}).folio)}.` : '');
    const deLaPersona = APD_CASOS_PRUEBA.porEtapa(d).flatMap((e) => e.casos.map((c) => {
      const persona = QUIEN[APD_CASOS_PRUEBA.perfilDe(c.clave)];
      const nombre = persona === 'dictaminador' && !/ictaminador|la poda|su poda/.test(c.texto) ? `${c.texto} (dictaminador)` : persona === 'anterior' ? `Del registro anterior: ${c.texto.charAt(0).toLocaleLowerCase('es-MX')}${c.texto.slice(1)}` : c.texto;
      return { clave: c.clave, etapa: `${e.n}. ${e.titulo}`, nombre, persona, pantalla: LLEGA[persona], prueba: `${c.prueba}${con(c)}`, debe: c.debe };
    }));
    const delPersonal = APD_CASOS_PRUEBA.personal(d).flatMap((g) => g.casos.map((c) => ({
      clave: c.clave, etapa: `Personal: ${g.grupo}`, nombre: c.texto, pantalla: DEL_PERSONAL[c.clave], prueba: c.prueba, debe: c.debe,
      persona: c.clave === 'personal-cancelar-instructor' ? 'instructor' : (PANTALLAS.find((p) => p.clave === DEL_PERSONAL[c.clave]) || {}).persona
    })));
    const fallas = FALLAS.map(({ clave, etapa, nombre, persona, pantalla, prueba, debe }) => ({ clave, etapa, nombre, persona, pantalla, prueba, debe }));
    return deLaPersona.concat(delPersonal, fallas);
  }

  // Si a los datos les falta una tabla, el menú sale igual, sin los casos: la pantalla que se prueba dice lo suyo
  const casosSiHay = (d) => { try { return casos(d); } catch (e) { hallados = null; return []; } };

  /* ── Un trámite de principio a fin: cada parada entra con quien la hace, con datos listos ── */
  const TRAMITE = [
    { pantalla: 'cuenta', nombre: 'Crear la cuenta', debe: 'Al terminar, dice que la cuenta quedó activa.' },
    { pantalla: 'solicitud', nombre: 'Hacer la solicitud', debe: 'Al enviar, da el folio y dice qué sigue.' },
    { pantalla: 'revisar', nombre: 'Revisar los documentos', debe: 'Con todo aceptado, pide la fecha de la cita.' },
    { caso: 'cita', nombre: 'La persona ve su cita' },
    { pantalla: 'cotejo', nombre: 'Atender la cita', debe: 'Con todo en orden, la solicitud pasa a Facturación.' },
    { pantalla: 'factura', nombre: 'Cargar la factura', debe: 'Con el XML, los datos se llenan solos.' },
    { caso: 'espera', nombre: 'La persona espera grupo' },
    { pantalla: 'grupos-armar', nombre: 'Armar el grupo', debe: 'Con el mínimo de personas y su semana, el grupo queda por confirmar.' },
    { pantalla: 'grupo-capacitacion', nombre: 'Confirmar el grupo', debe: 'Con instructor asignado, se puede confirmar.' },
    { caso: 'grupo', nombre: 'La persona ve su curso' },
    { pantalla: 'asistencia', nombre: 'Pasar la asistencia', debe: 'La del día se guarda y se puede corregir.' },
    { pantalla: 'aplicar', nombre: 'Aplicar el examen', debe: 'Al pasar lista, cada persona recibe su código.' },
    { pantalla: 'examen', nombre: 'Contestar el examen', debe: 'Al enviar, dice que se recibió.' },
    { caso: 'por-recoger', nombre: 'La persona ve que aprobó' },
    { pantalla: 'entregar', nombre: 'Entregar la credencial', debe: 'La acreditación ya tiene la fecha del examen; al registrar la entrega, queda entregada.' },
    { caso: 'acreditada', nombre: 'La persona ve su acreditación' },
    { pantalla: 'verificar', nombre: 'Verificar la acreditación', debe: 'Dice si está vigente y hasta cuándo.' }
  ];

  /* ── Avisos de la prueba, a la vista: la respuesta de una acción del menú (el estándar 1.3 sólo dice «listo») ── */
  function dice(titulo, texto, tono) {
    let c = document.querySelector('[data-aviso-prueba="accion"]');
    if (!c) { c = APD.el('div', { class: 'aviso-prueba', 'data-aviso-prueba': 'accion' }); franja.after(c); }
    APD.pintaAviso(c, tono || 'info', titulo, texto || '', true);
  }

  /* ── Abrir una parada ── */
  const SESION = 'apd.prueba.sesion'; // con qué persona del menú se abrió la sesión, en esta pestaña
  const anota = (id, clave) => { try { sessionStorage.setItem(SESION, JSON.stringify({ id, clave })); } catch (e) { /* sin almacenamiento: se deduce de sus datos */ } };
  const anotada = () => { try { return JSON.parse(sessionStorage.getItem(SESION) || 'null') || {}; } catch (e) { return {}; } };

  /* Va a otra página. Si la pantalla pregunta antes de salir con algo a medias y la persona se queda, la sesión vuelve a
     ser la de antes y se contesta false: la barra regresa a donde estaba. */
  let salio = false;
  function sal(hazlo, regresa) {
    return new Promise((contesta) => {
      let reloj = 0;
      window.addEventListener('beforeunload', (ev) => {
        // El reloj no corre mientras la pregunta está abierta; si se fue de la página, ya no llega
        reloj = setTimeout(() => { if (ev.defaultPrevented) { salio = false; if (regresa) regresa(); contesta(false); } }, 1500);
      }, { once: true });
      window.addEventListener('pagehide', () => clearTimeout(reloj), { once: true });
      salio = true;
      hazlo();
    });
  }
  // Con «Atrás», el navegador puede devolver la página como quedó, con la barra ya en la parada siguiente: se vuelve a leer
  window.addEventListener('pageshow', (ev) => { if (ev.persisted && salio) location.reload(); });

  /* Persona nueva: una cuenta de prueba con la contraseña común, guardada en este navegador. Al recorrer pantallas se usa
     la misma mientras no tenga trámites; el caso «Persona nueva» siempre crea otra. */
  async function personaNueva(d, otra) {
    const lista = otra ? null : d.solicitante.find((p) => p.de_prueba && /^prueba\./.test(p.correo || '') && !APD.solicitudesDe(d, p).length);
    if (lista) return lista.id;
    const n = P.personaNueva();
    const id = `prueba:${n.curp}`;
    const alto = (t) => t.toLocaleUpperCase('es-MX');
    await APD_ARCHIVOS_PRUEBA.guardaCuenta({ curp: n.curp, id, contrasena: APD.CONTRASENA_FICTICIA,
      persona: { nombre: alto(n.nombre), primer_apellido: alto(n.primer), segundo_apellido: alto(n.segundo), sexo: n.sexo, correo: P.correoDe(n.curp), telefono: '0000000099' } });
    return id;
  }

  async function abre(e, d) {
    const antes = APD.leeSesion();
    const notaAntes = anotada();
    const falla = FALLAS.find((x) => x.clave === e.caso);
    const elegido = e.caso && !falla ? caso(e.caso, d) : null;
    const p = falla || PANTALLAS.find((x) => x.clave === e.pantalla);
    const como = elegido ? (elegido.pantalla ? null : elegido.migrada ? 'nadie' : elegido.clave) : p.como;
    let destino = elegido ? elegido.pantalla || (elegido.migrada ? `cuenta.html?migrada=${encodeURIComponent(elegido.persona.id)}` : 'tramites.html')
      : typeof p.url === 'function' ? p.url(d) : p.url;
    if (como === 'nadie') APD.cierraSesion();
    else if (como) {
      let id;
      try { id = como === 'nueva' ? await personaNueva(d, Boolean(elegido)) : (personaDelCaso(como, d) || {}).id; } catch (err) { dice('No se pudo crear la persona nueva', APD.textoNoGuardo('la persona nueva'), 'error'); return false; }
      // Si el navegador no deja guardar la sesión, se dice: «Mis trámites» mandaría a «Entrar» sin decir por qué (F4 M1)
      if (!id || !APD.guardaSesion({ id })) { dice('No se pudo entrar', APD.textoNoGuardo('la sesión de prueba'), 'error'); return false; }
      anota(id, e.persona);
    }
    // Sin nada guardado, «Empezar de cero» en el inicio no recarga por la dirección sola
    if (!destino) destino = 'index.html';
    // De una parte de la entrada a otra (#olvide, #codigo) cambia sólo el final de la dirección: hay que recargar
    const recarga = new URL(destino, location.href).href.split('#')[0] === location.href.split('#')[0] && destino.includes('#');
    return sal(() => { location.href = destino; if (recarga) location.reload(); }, () => { if (antes) APD.guardaSesion(antes); else APD.cierraSesion(); if (notaAntes.id) anota(notaAntes.id, notaAntes.clave); });
  }

  /* ── Dónde está la persona, también si llegó sin el menú ── */
  function quienEsta(d) {
    if (pagina === 'examen.html') return 'examen';
    if (document.querySelector('[data-sesion-personal]') || (pagina === 'documento.html' && params.get('perfil'))) {
      return DE_PERFIL[params.get('perfil')] || (PANTALLAS.find((p) => archivoDe(p) === pagina) || {}).persona || 'revision';
    }
    if (pagina === 'cuenta.html' && params.get('migrada')) return 'anterior';
    const p = APD.personaDeSesion(d);
    if (!p) return 'publico';
    const n = anotada();
    if (n.id === p.id && PERSONAS.some((x) => x.clave === n.clave)) return n.clave;
    if (p.de_prueba) return 'nueva';
    return APD.acreditacionesDe(d, p).some((a) => a.tipo_acreditacion === 'dictaminador') || (APD.solicitudesDe(d, p)[0] || {}).tipo_acreditacion === 'dictaminador' ? 'dictaminador' : 'podador';
  }
  function dondeEsta(d) {
    const persona = quienEsta(d);
    const deLaPagina = PANTALLAS.filter((p) => archivoDe(p) === pagina);
    if (!deLaPagina.length) return;
    const suyas = deLaPagina.filter((p) => p.persona === persona);
    const con = suyas.find((p) => p.cuando && p.cuando.some((k) => params.has(k)));
    const actual = suyas.find((p) => p.clave === MenuPruebas.estado().pantalla && !p.cuando && !p.parte);
    const parte = suyas.find((p) => p.parte && p.parte === location.hash.slice(1));
    MenuPruebas.estoyEn((con || parte || actual || suyas.find((p) => !p.cuando && !p.parte) || deLaPagina[0]).clave, persona);
  }

  /* ── «En esta pantalla» ── */
  let datos = null;
  let guardado = 'Se borra lo que hiciste en esta prueba y vuelven los datos de ejemplo.';
  function cuentaLoGuardado() {
    P.guardado().then((g) => { guardado = P.textoGuardado(g) === 'nada' ? 'No hay nada guardado en este navegador. Se cierra la sesión y vuelves al inicio.'
      : `Se borra de este navegador: ${P.textoGuardado(g)}. También se cierra la sesión y vuelven los datos de ejemplo.`; });
  }
  /* El curso se elige antes de empezar el recorrido con una sola persona (decisión de Liber del 13/12/2026) */
  function eligeCurso() {
    const { el } = APD;
    const cerrar = el('button', { type: 'button', class: 'btn-enlace', texto: 'Cancelar' });
    const d = el('dialog', { class: 'recorrido-cambio', 'aria-labelledby': 'recorrido-curso-titulo', 'data-elige-curso': '' }, [
      el('h2', { class: 'titulo-bloque', id: 'recorrido-curso-titulo', texto: '¿Con qué curso recorres el trámite?' }),
      el('p', { class: 'texto-gris', texto: 'Una sola persona hace todo el trámite, en 15 pasos. En cada paso eres quien le toca.' }),
      el('ul', { class: 'recorrido-cursos' }, window.APD_RECORRIDO.opciones(datos).map((o) => {
        const b = el('button', { type: 'button', class: 'recorrido-curso', 'data-curso': o.curso, disabled: o.disponible ? null : '' }, [el('strong', { texto: o.nombre }), el('span', { texto: o.desde })]);
        b.addEventListener('click', () => { if (!window.APD_RECORRIDO.empieza(o.curso, datos)) { d.close(); dice('No se pudo empezar', APD.textoNoGuardo('el recorrido'), 'error'); } });
        return el('li', {}, [b]);
      })),
      el('div', { class: 'recorrido-acciones' }, [cerrar])
    ]);
    cerrar.addEventListener('click', () => d.close());
    d.addEventListener('close', () => d.remove());
    document.body.append(d);
    d.showModal();
  }
  const EMPIEZA_RECORRIDO = ['index.html', 'cuenta.html', 'entrar.html', 'tramites.html', 'revision.html'];
  function acciones() {
    const lista = [];
    cuentaLoGuardado();
    if (form && ['cuenta.html', 'solicitud.html', 'verificar.html'].includes(pagina)) lista.push(['Llenar con datos ficticios', () => P.llena()]);
    // Las páginas de entrada: los datos de una persona con trámite (o el usuario de ejemplo), para probar la pantalla misma
    if (window.ACCESO) lista.push(['Llenar con datos ficticios', () => P.llenaAcceso(personaDelCaso('obs-poda', datos))]);
    if (form && form.querySelector('section[data-paso]')) {
      Array.from(form.querySelectorAll('section[data-paso]')).forEach((s, k) => {
        if (s.hidden) lista.push([`Ir al paso ${k + 1}: ${s.dataset.titulo}`, async () => { const m = await P.irAlPaso(k); if (m) dice('No se llegó a ese paso', m, 'pend'); }]);
      });
    }
    /* Un grupo confirmado (grupo.html): la fecha simulada no avanza, así que nunca llegaría a su primer día. Aquí se
       inicia en la semana de hoy, de lunes a viernes, como lo permitiría la base (archivos-prueba.js, evento «iniciar»;
       auditoría 2026-10-18, B5; auditoría 2026-12-12, B8-01). */
    const g = pagina === 'grupo.html' && typeof APD_PERSONAL !== 'undefined' ? datos.grupo.find((x) => x.folio === params.get('folio')) : null;
    if (g && g.estado === 'confirmado') {
      lista.push(['Iniciar el curso hoy (simulado)', () => APD_PERSONAL.guardaGrupo({ tipo: 'iniciar', grupo_id: g.id, por: APD_PERSONAL.REVISORA.usuario })
        .then(() => { location.reload(); }, () => dice('No se inició el curso', 'No se pudo guardar en este navegador.', 'error'))]);
    }
    // Facturación y la reposición piden el PDF y el XML de una factura: se ponen unos ficticios, sin enviar
    const xml = ['factura.html', 'atender-reposicion.html'].includes(pagina) && window.APD_RECORRIDO ? document.querySelector('[data-campo="factura_xml"]') : null;
    if (xml && xml.offsetParent) lista.push(['Cargar una factura ficticia', () => window.APD_RECORRIDO.cargaFactura().then((m) => { if (m) dice('No se cargó la factura', m, 'pend'); })]);
    /* Acciones propias de una pantalla (examen.html, aplicar.html): [texto, función async que devuelve el aviso] */
    if (typeof window.APD_PRUEBAS_AQUI === 'function') {
      for (const [texto, hace] of window.APD_PRUEBAS_AQUI(datos)) {
        lista.push([texto, () => Promise.resolve().then(hace).then((m) => dice(texto, m || 'Listo.'), () => dice(texto, 'No se pudo hacer en este navegador.', 'error'))]);
      }
    }
    if (window.APD_RECORRIDO && !window.APD_RECORRIDO.activo() && EMPIEZA_RECORRIDO.includes(pagina)) lista.push(['Recorrer el trámite con una sola persona', eligeCurso]);
    return lista;
  }

  /* ── La franja: en qué fase del trámite va la pantalla y el documento «Proceso y reglas» (decisiones de Liber del 17/10/2026) ── */
  const PROCESO = 'https://github.com/SedemaOficina/acreditaciones-arbolado/blob/main/docs/PROCESO-Y-REGLAS.md#pasos';
  const FASES = ['Cuenta y solicitud', 'Revisión en línea', 'Cotejo documental y pago', 'Bandeja y grupos', 'Curso y examen', 'Emisión y entrega', 'Vigencia y renovación'];
  const FASE_PANTALLA = { 'index.html': 1, 'pasos-y-requisitos.html': 1, 'cuenta.html': 1, 'ventanilla.html': 1, 'entrar.html': 1, 'datos.html': 1, 'solicitud.html': 1, 'revision.html': 2, 'revisar.html': 2, 'citas.html': 3, 'cotejo.html': 3, 'corregir.html': 3, 'facturacion.html': 3, 'factura.html': 3, 'grupos.html': 4, 'grupos-terminados.html': 4, 'grupo.html': 4, 'capacitacion.html': 4, 'mis-grupos.html': 5, 'asistencia.html': 5, 'aplicar.html': 5, 'examen.html': 5, 'material.html': 5, 'material-personal.html': 5, 'verificar.html': 7,
    'acreditaciones.html': 7, 'acreditacion.html': 7, 'reposicion.html': 7, 'entregar.html': 6, 'credenciales.html': 6, 'reposiciones.html': 7, 'atender-reposicion.html': 7 };
  const FASE_ESTADO = { borrador: 1, enviada: 2, con_observaciones: 2, rechazada: 2, cancelada: 1, concluida_sin_atender: 2, validada_en_linea: 3,
    lista_para_curso: 4, inscrita: 4, aprobada: 5, no_acreditada: 5, sin_derecho_examen: 5, acreditada: 6 };
  /* En teléfono la franja se queda con lo que no dice la barra: los datos, la fecha y la fase. Lo demás va marcado y lo
     esconde pruebas.css; sin el menú, la franja sale completa. */
  function acortaFranja() {
    const t = franja.firstChild;
    const partes = t && t.nodeType === 3 ? t.data.split(' · ') : [];
    if (partes.length < 4) return;
    const largo = (texto) => APD.el('span', { class: 'franja-largo', texto });
    t.replaceWith(largo(`${partes[0]} · `), document.createTextNode(partes[1]), largo(` · ${partes.slice(2, -1).join(' · ')}`), document.createTextNode(` · ${partes[partes.length - 1]}`));
  }
  function pintaFase(d) {
    acortaFranja();
    let n = FASE_PANTALLA[pagina] || 0;
    if (pagina === 'tramites.html') { const p = APD.personaDeSesion(d); const s = p ? APD.solicitudesDe(d, p)[0] : null; n = s ? FASE_ESTADO[s.estado] || 1 : 1; }
    // En el examen, sin enlace: Safe Exam Browser no abre pestañas nuevas ni sitios fuera del dominio del examen
    const proceso = pagina === 'examen.html' ? null : APD.el('a', { href: PROCESO, target: '_blank', rel: 'noopener' }, [document.createTextNode('Proceso y reglas'), APD.el('span', { class: 'solo-lector', texto: ' (se abre en otra pestaña)' })]);
    franja.append(APD.el('span', { 'data-fase': n ? String(n) : '' }, [n ? document.createTextNode(` · Fase ${n} de 7`) : null, n ? APD.el('span', { class: 'franja-largo', texto: `: ${FASES[n - 1]}` }) : null, proceso ? document.createTextNode(' · ') : null, proceso].filter(Boolean)));
  }

  /* ── Arranque ── */
  // El renglón de contexto se queda a la vista durante el recorrido con una sola persona sólo si hay algo encendido
  const marcaEncendido = (e) => document.documentElement.toggleAttribute('data-pruebas-encendido', (e.respuesta && e.respuesta !== 'normal') || Object.values(e.opciones || {}).some(Boolean));
  function monta() {
    // Los datos, aparte de los de la pantalla: con una falla simulada (app/errores-prueba.js), el menú tiene que servir para seguir
    APD.cargarAparte().then((d) => {
      datos = d;
      const hay = casosSiHay(d);
      const abierto = MenuPruebas.iniciar({
        sistema: 'acreditaciones',
        personas: PERSONAS,
        pantallas: PANTALLAS.map(({ clave, nombre, persona, prueba }) => ({ clave, nombre, persona, prueba })),
        casos: hay,
        recorridos: [{ clave: 'tramite', nombre: 'Un trámite de principio a fin', nota: 'Cada paso con quien lo hace.', paradas: TRAMITE.filter((p) => !p.caso || hay.some((x) => x.clave === p.caso)) }],
        respuestas: [
          { clave: 'normal', nombre: 'Normal', nota: 'Lo de abajo se nota al enviar en «Crear cuenta», «Entrar», «Mi perfil» y «Solicitud».' },
          { clave: 'error', nombre: 'Falla', nota: 'El envío no llega; lo capturado se conserva.' },
          { clave: 'limite', nombre: 'Límite de envíos', nota: 'Demasiados envíos seguidos.' },
          { clave: 'lento', nombre: 'Lento', nota: 'Tarda 20 segundos en contestar.' }
        ],
        opciones: [{ clave: 'sinObligatorias', nombre: 'Saltar las preguntas obligatorias', nota: 'Los formatos y la CURP se siguen revisando.',
          pantallas: PANTALLAS.filter((p) => ['cuenta.html', 'verificar.html', 'solicitud.html', 'corregir.html', 'datos.html', 'reposicion.html', 'revisar.html', 'cotejo.html', 'factura.html'].includes(archivoDe(p))).map((p) => p.clave) }],
        abrir: (e) => abre(e, datos),
        acciones,
        alCambiar(e) {
          marcaEncendido(e);
          const quiere = Boolean(e.opciones.sinObligatorias);
          if (quiere === P.sinObligatorias()) return true;
          if (!P.ponSinObligatorias(quiere)) { dice('No se guardó el ajuste', APD.textoNoGuardo('este ajuste'), 'error'); return false; }
          // Las marcas de obligatorio se quitan antes de que arranque el formulario: hay que recargar
          return form ? sal(() => location.reload(), () => P.ponSinObligatorias(!quiere)) : true;
        },
        guardado: () => guardado,
        reiniciar: () => APD_ARCHIVOS_PRUEBA.borraTodo().catch(() => {}).then(() => { APD_ARCHIVOS_PRUEBA.borraPestana(); APD.cierraSesion(); return APD.cargar(); }).then((nuevos) => { datos = nuevos; hallados = null; })
      });
      if (!abierto) return;
      dondeEsta(d);
      marcaEncendido(MenuPruebas.estado());
      pintaFase(d);
      franja.after(...P.avisosDeLaPrueba(d));
      // Caso del registro anterior: «Crea tu cuenta» llega llenada con su CURP
      const migrada = pagina === 'cuenta.html' && form ? APD_CASOS_PRUEBA.migradas(d).find((x) => x.id === params.get('migrada')) : null;
      if (migrada) setTimeout(() => P.llenaMigrada(migrada), 300);
    }).catch((err) => { console.error('Menú de pruebas:', err); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', monta); else monta();
}());
