// ESTADOS DEL SITIO · la lista de pantallas y casos que recorren auditar-sitio.mjs y medir-textos.mjs (sacada de
// auditar-sitio.mjs el 13/12/2026 para que las dos herramientas revisen exactamente las mismas pantallas).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
export const datos = JSON.parse(readFileSync(join(raiz, 'datos/ficticios.json'), 'utf8'));
// Estados a recorrer: [nombre, página, sesión (id de solicitante) o null]
const sol = (estado, f = () => true) => datos.solicitud.find((s) => s.estado === estado && f(s));
const activa = (s) => s && datos.solicitante.find((p) => p.id === s.solicitante_id && p.estado === 'activa');
// «Consulta de trámites» (sin registro asistido, decisión del 26/10/2026): la ficha de una persona con observaciones
const conObsConsulta = datos.solicitud.find((s) => s.estado === 'con_observaciones' && activa(s));
const conPersona = (estado, f) => { const s = datos.solicitud.find((x) => x.estado === estado && (!f || f(x)) && activa(x)); return s ? [s, s.solicitante_id] : [null, null]; };
const [borr, pBorr] = conPersona('borrador');
const [obs, pObs] = conPersona('con_observaciones');
const [cita, pCita] = conPersona('validada_en_linea');
const [insc, pInsc] = conPersona('inscrita');
const [acred, pAcred] = conPersona('acreditada');
const [, pRech] = conPersona('rechazada');
const enviadaDict = sol('enviada', (s) => s.tipo_acreditacion === 'dictaminador') || sol('enviada');
const enviadaPoda = sol('enviada', (s) => s.tipo_acreditacion === 'poda');
// Una persona sin trámite que puede iniciar una solicitud: sin la poda vigente por más de un mes (desde la sesión del
// 23/10 hay personas con la poda vigente que todavía no pueden pedir nada: dos años de poda para la de dictaminador)
const unMes = new Date(`${datos.fecha_corte}T12:00:00Z`); unMes.setUTCMonth(unMes.getUTCMonth() + 1);
const sinTramite = datos.solicitante.find((p) => p.estado === 'activa' && !datos.solicitud.some((s) => s.solicitante_id === p.id)
  && !datos.acreditacion.some((a) => a.solicitante_id === p.id && a.tipo_acreditacion === 'poda' && a.vence_en > unMes.toISOString().slice(0, 10)));
const canc = datos.acreditacion.find((a) => a.cancelada_en);
// Oportunidades para corregir (ajustes del equipo, 25/10/2026): revisiones en línea con observaciones de cada solicitud
const obsDe = (s) => datos.revision.filter((r) => r.solicitud_id === s.id && r.resultado === 'con_observaciones').length;
const segundaCorreccion = datos.solicitud.find((s) => s.estado === 'enviada' && obsDe(s) === 2);
const ultimaOportunidad = datos.solicitud.find((s) => s.estado === 'con_observaciones' && obsDe(s) === 2);
const sinOportunidades = datos.solicitud.find((s) => s.estado === 'concluida_sin_atender' && /^Se agotaron las oportunidades de corrección/.test(s.motivo_cierre || ''));
const enPaso = (e) => { const r = (datos.reposicion || []).find((x) => x.estado === e); return r ? datos.acreditacion.find((a) => a.id === r.acreditacion_id) : null; };
export const ESTADOS = [
  ['inicio', 'index.html', null],
  ['pasos-y-requisitos', 'pasos-y-requisitos.html', null],
  ['acceso-personal', 'acceso-personal.html', null],
  ['crear-cuenta', 'cuenta.html', null],
  ['entrar', 'entrar.html', null],
  ['recuperar', 'entrar.html#olvide', null],
  ['nueva-contrasena', 'entrar.html#codigo', null],
  ['verificar', 'verificar.html', null],
  ['examen-entrar', 'examen.html', null],
  ['mis-grupos', 'mis-grupos.html', null],
  ['aplicar-examen', 'aplicar.html?folio=APD-G-2026-003', null],
  ['bandeja-revision', 'revision.html', null],
  ['agenda-citas', 'citas.html', null],
  // «Grupos» (rediseño del 22/12/2026): el tablero de quien arma y el de Capacitación, «Armar grupo» en una pantalla, el curso
  // que todavía no junta a las personas y agregar personas o cambiar la semana de un grupo
  ['grupos', 'grupos.html', null],
  ['grupos-terminados', 'grupos-terminados.html', null],
  ['grupos-capacitacion', 'grupos.html?perfil=capacitacion', null],
  ['grupos-armar', 'grupos.html?curso=dictaminador-nueva', null],
  ['grupos-no-alcanza', 'grupos.html?curso=poda-renovacion', null],
  ['grupos-agregar-personas', 'grupos.html?grupo=APD-G-2026-004&paso=3', null],
  ['grupos-cambiar-semana', 'grupos.html?grupo=APD-G-2026-004&paso=2', null],
  ['grupo-integracion', `grupo.html?folio=${datos.grupo.find((g) => g.estado === 'en_integracion').folio}`, null],
  ['grupo-en-curso', `grupo.html?folio=${datos.grupo.find((g) => g.estado === 'en_curso').folio}`, null],
  // Un grupo cancelado (B1-02: su barra de cupo, marcada hidden, se veía) y la asistencia de un grupo en curso, también a
  // 360 px (B1-04: «Corregir otro día» de 40.8 px; B1-05: encimado de la fila) (auditoría 2026-10-20)
  ['grupo-cancelado', `grupo.html?folio=${datos.grupo.find((g) => g.estado === 'cancelado').folio}`, null],
  ['asistencia-grupo', `asistencia.html?folio=${datos.grupo.find((g) => g.estado === 'en_curso' && g.fecha_inicio <= datos.fecha_corte).folio}`, null, ['telefono360']],
  // La lista de asistencia de un grupo y un folio que no existe (auditoría 2026-12-29, C1: no se recorrían)
  ['documento-asistencia', `documento.html?doc=asistencia&grupo=${datos.grupo.find((g) => g.estado === 'en_curso').folio}`, null],
  ['documento-no-existe', 'documento.html?doc=curso&folio=APD-S-2026-99999', null],
  // Material de estudio: el de la persona con grupo, el aviso a quien todavía no tiene examen por preparar y el del personal
  // (auditoría 2026-10-18, A 8.4; con cuenta desde el 27/12/2026)
  pInsc && ['material', 'material.html', pInsc],
  pCita && ['material-sin-examen', 'material.html', pCita],
  ['material-personal', 'material-personal.html', null],
  // «Mi perfil» del personal (15/12/2026)
  ['perfil-personal', 'perfil-personal.html', null],
  // «Ayuda» del personal (bloque 1B de la barra lateral, 16/12/2026), con columna y en el renglón de facturación
  ['ayuda', 'ayuda.html', null],
  ['ayuda-facturacion', 'ayuda.html?perfil=facturacion', null],
  // «Ayuda» para quien hace el trámite (27/12/2026)
  ['ayuda-tramite', 'ayuda-tramite.html', null],
  // Configuración (bloque 3, 13/12/2026)
  ['configuracion', 'configuracion.html', null],
  // Y con los otros dos perfiles que la tienen en su menú: «Agregar un día inhábil» se veía sin efecto (auditoría 2026-12-26, B1-02)
  ['configuracion-directivo', 'configuracion.html?perfil=directivo', null],
  ['configuracion-capacitacion', 'configuracion.html?perfil=capacitacion', null],
  // Catálogos de empresas y carreras (decisión de Liber del 15/12/2026)
  ['catalogos', 'catalogos.html', null],
  enviadaDict && ['revisar-dictaminador', `revisar.html?folio=${enviadaDict.folio}`, null],
  enviadaPoda && ['revisar-poda', `revisar.html?folio=${enviadaPoda.folio}`, null],
  cita && ['cotejo', `cotejo.html?folio=${cita.folio}`, null],
  pCita && ['tramites-cita', 'tramites.html', pCita],
  pObs && ['tramites-observaciones', 'tramites.html', pObs],
  pObs && ['corregir-observaciones', `solicitud.html?folio=${obs.folio}`, pObs],
  pInsc && ['tramites-grupo', 'tramites.html', pInsc],
  ['tramites-revision-atrasada', 'tramites.html', datos.solicitud.find((s) => s.folio === 'APD-S-2026-00062').solicitante_id],
  pAcred && ['tramites-acreditada', 'tramites.html', pAcred],
  pRech && ['tramites-rechazada', 'tramites.html', pRech],
  pBorr && ['solicitud-borrador', `solicitud.html?folio=${borr.folio}`, pBorr],
  sinTramite && ['solicitud-nueva', 'solicitud.html', sinTramite.id],
  (sinTramite || { id: pCita }) && ['mi-perfil', 'datos.html', (sinTramite || { id: pCita }).id],
  pCita && ['corregir-sin-pausa', 'corregir.html', pCita],
  // Cancelación (P120) y reposición de la credencial (P140), sesión de trabajo del 23/10/2026
  ['acreditaciones', 'acreditaciones.html', null],
  ['credenciales-por-entregar', 'credenciales.html', null],
  ['reposiciones-por-atender', 'reposiciones.html', null],
  enPaso('con_observaciones') && ['reposicion-acta-con-observaciones', `atender-reposicion.html?numero=${enPaso('con_observaciones').numero}`, null],
  ['acreditacion-vigente-instructor', 'acreditacion.html?numero=PD-2026-K100&perfil=instructor', null],
  canc && ['acreditacion-cancelada', `acreditacion.html?numero=${canc.numero}`, null],
  enPaso('solicitada') && ['reposicion-acta-por-revisar', `atender-reposicion.html?numero=${enPaso('solicitada').numero}`, null],
  enPaso('acta_aceptada') && ['reposicion-por-entregar', `atender-reposicion.html?numero=${enPaso('acta_aceptada').numero}`, null],
  canc && ['tramites-cancelada', 'tramites.html', canc.solicitante_id],
  enPaso('con_observaciones') && ['tramites-reposicion-observada', 'tramites.html', enPaso('con_observaciones').solicitante_id],
  enPaso('acta_aceptada') && ['tramites-reposicion-aceptada', 'tramites.html', enPaso('acta_aceptada').solicitante_id],
  enPaso('repuesta') && ['reposicion-pedir', `reposicion.html?numero=${enPaso('repuesta').numero}`, enPaso('repuesta').solicitante_id],
  enPaso('con_observaciones') && ['reposicion-corregir', `reposicion.html?numero=${enPaso('con_observaciones').numero}`, enPaso('con_observaciones').solicitante_id],
  // Ajustes del equipo, 25/10/2026: el inicio y la ficha del grupo del perfil «capacitación», la revisión de la segunda
  // corrección y la persona en su última oportunidad o con la solicitud cerrada al agotarlas. Al corregir en su última
  // oportunidad (solicitud.html?folio=) es la misma pantalla que «corregir-observaciones»: no se repite aquí (repetía su
  // aviso conocido, «a.salto»); la línea de las oportunidades la prueba probar-sitio (SOLO=ajustes25), con axe
  ['capacitacion', 'grupos.html?perfil=capacitacion', null],
  ['grupo-capacitacion', `grupo.html?folio=${(datos.grupo.find((g) => g.estado === 'en_integracion' && g.fecha_inicio) || {}).folio}&perfil=capacitacion`, null],
  ['grupo-en-curso-capacitacion', `grupo.html?folio=${datos.grupo.find((g) => g.estado === 'en_curso').folio}&perfil=capacitacion`, null],
  segundaCorreccion && ['revisar-ultima-oportunidad', `revisar.html?folio=${segundaCorreccion.folio}`, null],
  ultimaOportunidad && ['tramites-ultima-oportunidad', 'tramites.html', ultimaOportunidad.solicitante_id],
  sinOportunidades && ['tramites-sin-oportunidades', 'tramites.html', sinOportunidades.solicitante_id],
  // «Consulta de trámites» (sin registro asistido, decisión de Liber del 26/10/2026): la búsqueda y la ficha de una persona.
  // Ya no están «Registrar a una persona», la solicitud capturada por el personal ni la etiqueta de «Revisar»
  ['ventanilla', 'ventanilla.html', null],
  conObsConsulta && ['ventanilla-ficha', `ventanilla.html?persona=${encodeURIComponent(conObsConsulta.solicitante_id)}`, null],
  // Perfil «Directivo» (P201, decisión de Liber del 26/10/2026): su inicio («Acreditaciones») y la ficha de una vigente, con
  // «Cancelar acreditación»
  ['acreditaciones-directivo', 'acreditaciones.html?perfil=directivo', null],
  ['acreditacion-directivo', 'acreditacion.html?numero=PD-2026-K100&perfil=directivo', null],
  // Y lo que consulta (respuesta de Liber del 26/10/2026): sus grupos, sólo de lectura, y la ficha de uno en curso
  ['grupos-directivo', 'grupos.html?perfil=directivo', null],
  ['grupo-en-curso-directivo', `grupo.html?folio=${datos.grupo.find((g) => g.estado === 'en_curso').folio}&perfil=directivo`, null]
].filter(Boolean);
