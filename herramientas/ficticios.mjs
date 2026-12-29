// EXPEDIENTES FICTICIOS · genera el guion SQL que recorre el trámite completo, paso a paso y con fechas
// simuladas, como lo haría la aplicación: conectado como apd_api y pasando por todas las reglas de la base.
// Si un dato ficticio viola una regla, la carga falla: los ficticios también prueban la base.
//
// Uso (lo llama herramientas/probar-base.sh):
//   node herramientas/ficticios.mjs > guion.sql
//
// Reglas de los datos ficticios (norma 3 de construir-sistema-nuevo):
//   · inequívocamente falsos y legibles: apellidos Ejemplo, Muestra, Prueba…; correo @ejemplo.local;
//     teléfono de ceros; CURP formadas del nombre ficticio, con entidad NE y homoclave 0 (válidas en formato y coherentes con el nombre); organizaciones «de Prueba»;
//   · todos los estados de la solicitud, del grupo y de la vigencia, al menos una vez;
//   · casos incómodos: nombre larguísimo, nombres repetidos, sin segundo apellido, calificación justo en el
//     mínimo, asistencia insuficiente, grupo cancelado, renovación vencida esperando grupo, dictaminador con
//     la poda vencida.
// Fecha de corte de los ficticios: CORTE, en corte-ficticios.mjs. Identificadores deterministas, para que
// regenerar no cambie los datos.

import { createHash, scryptSync } from 'node:crypto';
import { CORTE } from './corte-ficticios.mjs';
import { cfdiFicticio, folioDe } from './cfdi-ficticio.mjs';
await import('../sitio/formkit/js/validaciones.config.js'); // la regla nombre ↔ CURP del estándar (prefijoCurp), para formar las CURP ficticias

const CORTE_MIGRACION = '2026-08-26';
const sql = [];
const emitir = (s) => sql.push(s.trim().endsWith(';') ? s : s + ';');
const q = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);

function uuid(clave) {
  const h = createHash('sha1').update('apd-ficticio:' + clave).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

// Contraseña de todas las cuentas ficticias: «Prueba-ficticia-2026». scrypt N=2^14, r=8, p=1 (parámetros de acceso).
// [pendiente] copiar el formato exacto de la cadena que usa el esquema acceso del SIA.
function hashContrasena(clave) {
  const sal = createHash('sha256').update('sal:' + clave).digest().subarray(0, 16);
  const h = scryptSync('Prueba-ficticia-2026', sal, 32, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$8$1$${sal.toString('base64url')}$${h.toString('base64url')}`;
}

// ── Contexto: cuándo y quién ─────────────────────────────────────────────
function en(fecha, hora = '10:00') {
  emitir(`SELECT set_config('apd.ahora_simulado', ${q(`${fecha} ${hora}:00-06`)}, false)`);
}
// perfil: el del acceso del SIA (P27), sólo para el personal; lo piden las reglas reservadas a ciertos perfiles (P120)
// La persona solicitante lleva además el id de su cuenta, como lo declarará el backend (P170: reglas de pertenencia)
// Sin decirlo, cada cuenta ficticia del personal entra con el perfil de su trabajo (24/12/2026)
const PERFIL_DE = { 'revision.ficticia': 'revision_cotejo', 'cotejo.ficticio': 'revision_cotejo', 'instructor.ficticio': 'instructor', 'administracion.ficticia': 'administracion', 'emision.ficticia': 'emision' };
function como(usuario, tipo, perfil = tipo === 'personal' ? PERFIL_DE[usuario] || '' : '') {
  const id = tipo === 'solicitante' ? `coalesce((SELECT id::text FROM apd.solicitante WHERE correo = ${q(usuario)}), '')` : `''`;
  emitir(`SELECT set_config('apd.usuario', ${q(usuario)}, false), set_config('apd.usuario_tipo', ${q(tipo)}, false), set_config('apd.procedencia', '192.0.2.10', false), set_config('apd.perfil', ${q(perfil)}, false), set_config('apd.solicitante_id', ${id}, false)`);
}
const REVISION = 'revision.ficticia';
const COTEJO = 'cotejo.ficticio';
// Perfil «facturación» (decisión D5 de Liber, 13/12/2026): carga la factura después de la cita, desde su bandeja
const FACTURACION = 'facturacion.ficticio';
const EMISION = 'emision.ficticia';
const INSTRUCTOR = 'instructor.ficticio';
// Área de Instructores y Capacitación (perfil «capacitación»): asigna la persona instructora y confirma los grupos; quien
// los arma (cotejo) ya no lo hace (ajustes del equipo, 25/10/2026)
const CAPACITACION = 'capacitacion.ficticia';
// Perfil «Directivo» (P201, decisión de Liber del 26/10/2026), distinto de la administración del sistema: cancela
// acreditaciones con la administración (parámetro perfiles_cancelan_acreditacion; el instructor ya no, 15/12/2026)
const DIRECTIVO = 'directivo.ficticio';

// ── Instituciones de adscripción ─────────────────────────────────────────
// Las empresas son ficticias y se agregan aquí; alcaldía y dependencias son del catálogo inicial (04), por su clave.
const ORG = {
  norte:    { tipo: 'privada', nombre: 'Jardines Ejemplo del Norte, S.A. de C.V.' },
  paisajes: { tipo: 'privada', nombre: 'Podas y Paisajes Muestra, Sociedad Cooperativa de Producción de Servicios Ambientales Urbanos' },
  oriente:  { tipo: 'alcaldia', clave: 'iztapalapa', nombre: 'Iztapalapa' },
  energia:  { tipo: 'dependencia_federal', clave: 'cfe', nombre: 'Comisión Federal de Electricidad (CFE)' },
  uni:      { tipo: 'dependencia_cdmx', clave: 'sedema_dgcorenadr', nombre: 'SEDEMA · Dirección General de la Comisión de Recursos Naturales y Desarrollo Rural (DGCORENADR)' }
};
const orgId = (k) => (ORG[k].clave ? `(SELECT id FROM apd.organizacion WHERE clave = ${q(ORG[k].clave)})` : q(uuid('org:' + k)));

// ── Personas ─────────────────────────────────────────────────────────────
const NOMBRES = ['Ana', 'Bruno', 'Carla', 'Diego', 'Elena', 'Fabián', 'Gloria', 'Héctor', 'Irene', 'Jorge', 'Karla',
  'Luis', 'Marta', 'Néstor', 'Olga', 'Pablo', 'Rosa', 'Sergio', 'Teresa', 'Ulises', 'Valeria', 'Wendy', 'Ximena',
  'Yolanda', 'Zacarías'];
const APELLIDOS = ['Ejemplo', 'Muestra', 'Prueba', 'Ficticio', 'Modelo', 'Simulado'];
let consecutivo = 0;
// Dígito verificador de la CURP, como en el Estándar de formularios del SIA
const ALFABETO_CURP = '0123456789ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';
function conDigito(base17) {
  let suma = 0;
  for (let i = 0; i < 17; i++) suma += ALFABETO_CURP.indexOf(base17[i]) * (18 - i);
  return base17 + String((10 - (suma % 10)) % 10);
}

function persona(clave, opciones = {}) {
  const n = consecutivo++;
  const sexo = opciones.sexo || (n % 2 ? 'H' : 'M');
  const p = {
    clave,
    id: uuid('persona:' + clave),
    nombre: opciones.nombre || NOMBRES[n % NOMBRES.length],
    primer: opciones.primer || APELLIDOS[n % APELLIDOS.length],
    segundo: opciones.segundo === null ? null : opciones.segundo || APELLIDOS[(n + 2) % APELLIDOS.length],
    curp: null, // se forma abajo, del nombre ficticio
    correo: `persona${String(n + 1).padStart(2, '0')}@ejemplo.local`,
    telefono: String(n + 1).padStart(10, '0')
  };
  // CURP ficticia que pasa las mismas reglas que una real: se forma del nombre ficticio como lo haría
  // RENAPO (prefijoCurp del estándar, la misma regla del formulario), con fecha de nacimiento ficticia,
  // entidad NE (nacida en el extranjero), homoclave 0 y dígito verificador (apd.curp_valida).
  p.nacimiento = `19${String(70 + (n % 30)).padStart(2, '0')}-${String((n % 12) + 1).padStart(2, '0')}-${String((n % 27) + 1).padStart(2, '0')}`;
  p.curp = conDigito(globalThis.FORMKIT_VALIDACIONES.prefijoCurp({ nombre: p.nombre, primer: p.primer, segundo: p.segundo }, p.nacimiento, sexo, 'NE') + '0');
  return p;
}

function alta(p, fecha) {
  en(fecha, '09:00');
  como(p.correo, 'solicitante');
  // La cuenta ya no pide adscripción (decisión 2026-12-11): se responde en cada solicitud (ver solicitud())
  emitir(`INSERT INTO apd.solicitante (id, curp, nombre, primer_apellido, segundo_apellido, correo, telefono, contrasena_hash)
  VALUES (${q(p.id)}, ${q(p.curp)}, ${q(p.nombre)}, ${q(p.primer)}, ${q(p.segundo)}, ${q(p.correo)}, ${q(p.telefono)}, ${q(hashContrasena(p.clave))})`);
  como(p.correo, 'solicitante'); // ya con su cuenta: el backend declara su id (P170)
  fotografia(p);
}
// Fotografía de frente, obligatoria al crear la cuenta (la carga la persona; se confirma en el cotejo)
function fotografia(p, version = 1) {
  emitir(`INSERT INTO apd.fotografia (id, solicitante_id, archivo_clave, tipo_mime, tamano_bytes, sha256)
  VALUES (${q(uuid(`foto:${p.id}:${version}`))}, ${q(p.id)}, ${q(`ficticio/personas/${p.id}/foto-${version}.jpg`)}, 'image/jpeg', 184320,
    encode(sha256(convert_to(${q(p.id + 'foto' + version)}, 'UTF8')), 'hex'))`);
}

// Persona del padrón migrado: existe sin contraseña hasta que se registra con su CURP
function altaMigrada(p) {
  p.sinActivar = true;
  en(CORTE_MIGRACION, '06:30');
  como('migracion-kobo', 'migracion');
  emitir(`INSERT INTO apd.solicitante (id, curp, nombre, primer_apellido, segundo_apellido, correo, telefono, estado)
  VALUES (${q(p.id)}, ${q(p.curp)}, ${q(p.nombre)}, ${q(p.primer)}, ${q(p.segundo)}, ${q(p.correo)}, ${q(p.telefono)}, 'sin_activar')`);
}
function activar(p, fecha) {
  en(fecha, '08:45');
  como(p.correo, 'solicitante');
  emitir(`UPDATE apd.solicitante SET contrasena_hash = ${q(hashContrasena(p.clave))}, estado = 'activa' WHERE id = ${q(p.id)}`);
  fotografia(p); // el formulario de la cuenta la pide también a quien viene del padrón
  p.sinActivar = false;
}

// Acreditaciones del registro anterior (Kobo), con su número original
let numeroKobo = 100;
function migrar(p, tipo, emitida) {
  const id = uuid(`acred-kobo:${p.clave}:${tipo}:${emitida}`);
  const pref = tipo === 'poda' ? 'PD' : 'DT';
  en(CORTE_MIGRACION, '07:00');
  como('migracion-kobo', 'migracion');
  emitir(`INSERT INTO apd.acreditacion (id, numero, solicitante_id, tipo_acreditacion, emitida_en, origen, folio_origen)
  VALUES (${q(id)}, ${q(`${pref}-${emitida.slice(0, 4)}-K${numeroKobo}`)}, ${q(p.id)}, ${q(tipo)}, ${q(emitida)}, 'kobo', ${q('KOBO-' + numeroKobo)})`);
  numeroKobo++;
  return id;
}

// ── Solicitudes ──────────────────────────────────────────────────────────
function solicitud(clave, p, tipo, modalidad, opciones = {}) {
  const s = { clave, id: uuid('solicitud:' + clave), persona: p, tipo, modalidad, ...opciones };
  if (p.sinActivar) activar(p, opciones.fecha); // la persona del padrón crea su contraseña al solicitar
  en(opciones.fecha, '09:30');
  como(p.correo, 'solicitante');
  // Perfil del dictaminador: nivel, carrera y estatus; la base calcula el perfil y la experiencia mínima
  // En poda se pregunta el nivel y, desde licenciatura, la carrera (dato del padrón); se reparte entre niveles comunes
  const NIVELES_PODA = ['secundaria', 'preparatoria', 'tecnica', 'licenciatura'];
  const nivelPoda = opciones.nivel || NIVELES_PODA[[...clave].reduce((n, ch) => n + ch.charCodeAt(0), 0) % NIVELES_PODA.length];
  const perfil = tipo === 'dictaminador'
    ? { nivel: opciones.nivel || 'licenciatura', carrera: opciones.carrera || 'Biología', estatus: opciones.estatus || 'titulado', anios: opciones.anios ?? 4 }
    : { nivel: nivelPoda, carrera: nivelPoda === 'licenciatura' ? (opciones.carrera || 'Arquitectura de Paisaje') : null, estatus: nivelPoda === 'licenciatura' ? 'titulado' : null, anios: null };
  // Con carrera técnica, su nombre escrito, sin catálogo (decisión 2026-10-17); nombres ficticios de ejemplo
  perfil.tecnica = perfil.nivel === 'tecnica' ? (opciones.tecnica || (tipo === 'dictaminador' ? 'Técnico forestal' : 'Técnico en jardinería')) : null;
  // La adscripción se responde en la solicitud (decisión 2026-12-11). Quien no indica institución sigue con la de su
  // solicitud anterior, como la propone el formulario; la primera vez, independiente
  if (opciones.org) p.org = opciones.org;
  const adscripcion = p.org ? `${q(ORG[p.org].tipo)}, ${orgId(p.org)}` : `'independiente', NULL`;
  // Factura con sus datos fiscales (carga la constancia) o a público en general, sin constancia (decisión 2026-12-11).
  // Casi todos la piden con sus datos; las que llevan sinDatosFiscales prueban el otro camino.
  s.conDatos = !opciones.sinDatosFiscales;
  emitir(`INSERT INTO apd.solicitud (id, solicitante_id, tipo_acreditacion, modalidad, adscripcion, organizacion_id, acreditacion_anterior_id,
    factura_con_datos, nivel_estudios, carrera, carrera_tecnica, estatus_estudios, anios_experiencia)
  VALUES (${q(s.id)}, ${q(p.id)}, ${q(tipo)}, ${q(modalidad)}, ${adscripcion},
    ${q(opciones.anterior)}, ${s.conDatos}, ${q(perfil.nivel)}, ${q(perfil.carrera)}, ${q(perfil.tecnica)}, ${q(perfil.estatus)}, ${perfil.anios ?? 'NULL'})`);
  // Documentos obligatorios que se cargan en línea, tomados del catálogo de la base (fuente única)
  emitir(`INSERT INTO apd.documento (id, solicitud_id, requisito, archivo_clave, nombre_original, tipo_mime, tamano_bytes, sha256)
  SELECT md5('doc' || ${q(s.id)} || rc.requisito)::uuid, ${q(s.id)}, rc.requisito,
         'ficticio/' || ${q(s.id)} || '/' || rc.requisito || '-' || substr(md5(${q(s.id)} || rc.requisito), 1, 10) || '.pdf',
         rc.requisito || '.pdf', 'application/pdf',
         180000 + ('x' || substr(md5(${q(s.id)} || rc.requisito), 1, 5))::bit(20)::int,
         encode(sha256(convert_to(${q(s.id)} || rc.requisito, 'UTF8')), 'hex')
    FROM apd.requisito_curso rc JOIN apd.requisito r ON r.clave = rc.requisito
   WHERE rc.tipo_acreditacion = ${q(tipo)} AND rc.modalidad = ${q(modalidad)}
     AND r.forma = 'documento' AND r.momento = 'en_linea'
     AND (r.condicion IS NULL OR ${s.conDatos})
     -- Primera renovación de quien viene de Kobo (sin archivos en el sistema): todos, como una nueva (decisión 2026-10-18)
     AND (rc.obligatorio OR (${q(modalidad)} = 'renovacion'
          AND (SELECT origen FROM apd.acreditacion WHERE id = ${q(opciones.anterior)}) = 'kobo'
          AND NOT EXISTS (SELECT 1 FROM apd.documento d JOIN apd.solicitud o ON o.id = d.solicitud_id
                           WHERE o.solicitante_id = ${q(p.id)} AND o.id <> ${q(s.id)}))
          -- Solicitud nueva con «si aplica» (dictaminador, P224): los carga quien no tiene uno aceptado en otro trámite
          OR (${q(modalidad)} = 'nueva'
          AND NOT EXISTS (SELECT 1 FROM apd.documento d JOIN apd.solicitud o ON o.id = d.solicitud_id
                           WHERE o.solicitante_id = ${q(p.id)} AND o.id <> ${q(s.id)} AND d.requisito = rc.requisito
                             AND d.vigente AND d.estado = 'aceptado')))`);
  return s;
}

function enviar(s, fecha, hora = '11:00') {
  en(fecha, hora);
  como(s.persona.correo, 'solicitante');
  emitir(`UPDATE apd.solicitud SET estado = 'enviada' WHERE id = ${q(s.id)}`);
}

function observar(s, fecha, requisito, texto) {
  en(fecha, '12:00');
  como(REVISION, 'personal');
  emitir(`UPDATE apd.documento SET estado = 'aceptado', revisado_por = ${q(REVISION)} WHERE solicitud_id = ${q(s.id)} AND vigente AND requisito <> ${q(requisito)}`);
  emitir(`UPDATE apd.documento SET estado = 'con_observacion', observacion = ${q(texto)}, revisado_por = ${q(REVISION)} WHERE solicitud_id = ${q(s.id)} AND vigente AND requisito = ${q(requisito)}`);
  emitir(`INSERT INTO apd.revision (id, solicitud_id, resultado, observacion_general, revisor) VALUES (${q(uuid(`rev:${s.id}:${fecha}`))}, ${q(s.id)}, 'con_observaciones', ${q(texto)}, ${q(REVISION)})`);
}

// v: la versión del documento (la 2 es la primera corrección; otra corrección del mismo documento, la 3)
function recargar(s, fecha, requisito, v = 2) {
  en(fecha, '18:00');
  como(s.persona.correo, 'solicitante');
  emitir(`INSERT INTO apd.documento (id, solicitud_id, requisito, archivo_clave, nombre_original, tipo_mime, tamano_bytes, sha256)
  VALUES (${q(uuid(`doc${v}:${s.id}:${requisito}`))}, ${q(s.id)}, ${q(requisito)}, ${q(`ficticio/${s.id}/${requisito}-v${v}.pdf`)}, ${q(requisito + '-corregido.pdf')}, 'application/pdf', 642118,
    encode(sha256(convert_to(${q(s.id + requisito + 'v' + v)}, 'UTF8')), 'hex'))`);
}

function validar(s, fecha, cita, { reduccion } = {}) {
  en(fecha, '13:00');
  como(REVISION, 'personal');
  emitir(`UPDATE apd.documento SET estado = 'aceptado', revisado_por = ${q(REVISION)} WHERE solicitud_id = ${q(s.id)} AND vigente AND estado <> 'aceptado'`);
  emitir(`UPDATE apd.solicitud SET cita_en = ${q(cita + ' 10:00:00-06')}${reduccion === undefined ? '' : `, reduccion_autorizada = ${reduccion}`} WHERE id = ${q(s.id)}`);
  emitir(`INSERT INTO apd.revision (id, solicitud_id, resultado, revisor) VALUES (${q(uuid(`rev:${s.id}:${fecha}`))}, ${q(s.id)}, 'validada', ${q(REVISION)})`);
}

// Rechazo por perfil de dictaminador que no cumple, con su motivo (decisión 2026-10-16)
function rechazar(s, fecha, texto) {
  en(fecha, '13:30');
  como(REVISION, 'personal');
  emitir(`INSERT INTO apd.revision (id, solicitud_id, resultado, observacion_general, revisor) VALUES (${q(uuid(`rev:${s.id}:${fecha}`))}, ${q(s.id)}, 'rechazada', ${q(texto)}, ${q(REVISION)})`);
}

function cotejar(s, fecha) {
  en(fecha, '10:30');
  como(COTEJO, 'personal');
  // Frente a la persona y su identificación, el personal confirma su fotografía (una vez por persona)
  emitir(`UPDATE apd.fotografia SET estado = 'confirmada' WHERE solicitante_id = ${q(s.persona.id)} AND vigente AND estado = 'pendiente'`);
  // Todo coincidió y el pago está verificado: la cita queda atendida (decisiones 2026-10-17)
  emitir(`UPDATE apd.cita SET resultado = 'atendida' WHERE solicitud_id = ${q(s.id)} AND resultado = 'pendiente'`);
  emitir(`UPDATE apd.solicitud SET estado = 'lista_para_curso' WHERE id = ${q(s.id)}`);
}

// Después de la cita, facturación carga el PDF y el XML de la factura (decisión D5 de Liber, 13/12/2026); la base lee los
// datos del XML. Con datos fiscales, la factura es a nombre de la persona (su RFC ficticio sale de su CURP: las 4 letras y
// la fecha); sin ellos, a público en general con el RFC genérico (decisión 2026-12-11). El total es la cuota que se le
// indicó (apd.solicitud.pago_monto).
function facturar(s, fecha, hora = '16:00', metodo = 'PUE') {
  en(fecha, hora);
  como(FACTURACION, 'personal', 'facturacion');
  emitir(`INSERT INTO apd.documento (id, solicitud_id, requisito, archivo_clave, nombre_original, tipo_mime, tamano_bytes, sha256)
  VALUES (${q(uuid(`factura:${s.id}`))}, ${q(s.id)}, 'factura_pago', ${q(`ficticio/${s.id}/factura.pdf`)}, 'factura.pdf', 'application/pdf', 84211,
    encode(sha256(convert_to(${q(s.id + 'factura')}, 'UTF8')), 'hex'))`);
  const rfc = s.conDatos ? `${s.persona.curp.slice(0, 10)}AB1` : 'XAXX010101000';
  const razon = s.conDatos ? [s.persona.nombre, s.persona.primer, s.persona.segundo].filter(Boolean).join(' ').toUpperCase() : 'PUBLICO EN GENERAL';
  const xml = cfdiFicticio({ folio: folioDe(s.id), rfcReceptor: rfc, nombre: razon, total: '{TOTAL}', fecha: `${fecha}T${hora}:00`, metodo });
  const factura = uuid(`factura-cfdi:${s.id}`);
  emitir(`INSERT INTO apd.factura (id, xml, xml_nombre_original)
    SELECT ${q(factura)}, replace(${q(xml)}, '{TOTAL}', pago_monto::text)::xml, 'factura.xml' FROM apd.solicitud WHERE id = ${q(s.id)}`);
  emitir(`UPDATE apd.solicitud SET factura_id = ${q(factura)} WHERE id = ${q(s.id)}`);
}

// El recorrido completo hasta quedar en espera de grupo
function hastaLista(s, f) {
  enviar(s, f.envio);
  if (f.observacion) {
    observar(s, f.observacion.fecha, f.observacion.requisito, f.observacion.texto);
    recargar(s, f.observacion.recarga, f.observacion.requisito);
    enviar(s, f.observacion.recarga, '19:00');
  }
  validar(s, f.validacion, f.cita);
  cotejar(s, f.cita);
  if (!f.porFacturar) facturar(s, f.cita, '16:00', f.enParcialidades ? 'PPD' : 'PUE');
}

// ── Grupos ───────────────────────────────────────────────────────────────
// Un grupo nace con su semana y con sus personas, en una sola transacción (decisión de Liber del 22/12/2026)
function grupo(clave, tipo, modalidad, fecha, { org = null, personas, inicio, antesDeLaRegla = false }) {
  const g = { clave, id: uuid('grupo:' + clave) };
  en(fecha, '09:00');
  como(COTEJO, 'personal');
  emitir('BEGIN');
  // El guion no va en orden de fecha: un combinado puede encontrar otro abierto que en su fecha no existía
  // («combinado_con_lugares», 17/12/2026). Sólo en el entorno de pruebas
  emitir(`SELECT set_config('apd.historial_previo', 'si', false)`);
  emitir(`INSERT INTO apd.grupo (id, tipo_acreditacion, modalidad, integracion, organizacion_id${inicio ? ', fecha_inicio, hora_entrada' : ''})
  VALUES (${q(g.id)}, ${q(tipo)}, ${q(modalidad)}, ${org ? "'especifico'" : "'combinado'"}, ${org ? orgId(org) : 'NULL'}${inicio ? `, ${q(inicio)}, '09:00'` : ''})`);
  // Un grupo cerrado de antes de la regla «grupo_incompleto» (22/12/2026) se carga como fue
  if (!antesDeLaRegla) emitir(`SELECT set_config('apd.historial_previo', '', false)`);
  for (const s of personas) emitir(`INSERT INTO apd.inscripcion (id, solicitud_id, grupo_id) VALUES (${q(uuid(`insc:${g.id}:${s.id}`))}, ${q(s.id)}, ${q(g.id)})`);
  emitir('COMMIT');
  if (antesDeLaRegla) emitir(`SELECT set_config('apd.historial_previo', '', false)`);
  return g;
}
// La persona sale del grupo y regresa a la espera con su antigüedad
function bajaGrupo(g, s, fecha, motivo) {
  en(fecha, '12:00');
  como(COTEJO, 'personal');
  emitir(`UPDATE apd.inscripcion SET activa = false, motivo_baja = ${q(motivo)} WHERE grupo_id = ${q(g.id)} AND solicitud_id = ${q(s.id)} AND activa`);
}
// Quien arma el grupo (cotejo) lo crea con su semana; el área de Instructores y Capacitación asigna la persona instructora y
// lo confirma (ajustes del equipo, 25/10/2026)
function asignaInstructor(g, fecha, instructor = INSTRUCTOR) {
  en(fecha, '16:30');
  como(CAPACITACION, 'personal', 'capacitacion');
  emitir(`UPDATE apd.grupo SET instructor = ${q(instructor)} WHERE id = ${q(g.id)}`);
}
function programar(g, fecha) {
  asignaInstructor(g, fecha);
  emitir(`UPDATE apd.grupo SET estado = 'confirmado' WHERE id = ${q(g.id)}`);
}
function estadoGrupo(g, fecha, estado, motivo = null) {
  en(fecha, '08:30');
  // Los inicia y los cierra el sistema por fecha (P124); los cancela quien los arma
  if (estado === 'cancelado') como(COTEJO, 'personal');
  else como('tarea-diaria', 'sistema');
  emitir(`UPDATE apd.grupo SET estado = ${q(estado)}${motivo ? `, motivo_cancelacion = ${q(motivo)}` : ''} WHERE id = ${q(g.id)}`);
}
const inscripcionDe = (s) => `(SELECT id FROM apd.inscripcion WHERE solicitud_id = ${q(s.id)} AND activa)`;
function asistencia(lista, dia, fecha, faltan = []) {
  en(fecha, '18:30');
  como(INSTRUCTOR, 'personal');
  for (const s of lista) {
    emitir(`INSERT INTO apd.asistencia (inscripcion_id, dia, asistio, capturada_por) VALUES (${inscripcionDe(s)}, ${dia}, ${faltan.includes(s) ? 'false' : 'true'}, ${q(INSTRUCTOR)})`);
  }
}
function examen(s, fecha, calificacion) {
  en(fecha, '19:00');
  como(INSTRUCTOR, 'personal');
  emitir(`INSERT INTO apd.examen (inscripcion_id, presentado_en, calificacion, capturado_por) VALUES (${inscripcionDe(s)}, ${q(fecha)}, ${calificacion}, ${q(INSTRUCTOR)})`);
}
// La acreditación la emite la base al aprobar, con la fecha del examen (decisión de Liber del 29/12/2026): aquí sólo la entrega
function entregar(s, fecha) {
  en(fecha, '12:00');
  // La entrega la registra quien atiende en el Vivero (perfiles_atienden, 26/12/2026)
  como(EMISION, 'personal', 'revision_cotejo');
  // En el lugar: fotografía para la credencial; luego firma de recibido (el personal carga el comprobante
  // firmado y escaneado) y después marca la entrega
  emitir(`INSERT INTO apd.documento (id, solicitud_id, requisito, archivo_clave, nombre_original, tipo_mime, tamano_bytes, sha256)
  VALUES (${q(uuid(`foto-credencial:${s.id}`))}, ${q(s.id)}, 'foto_credencial', ${q(`ficticio/${s.id}/foto-credencial.jpg`)}, 'foto-credencial.jpg', 'image/jpeg', 210400,
    encode(sha256(convert_to(${q(s.id + 'foto-credencial')}, 'UTF8')), 'hex'))`);
  emitir(`INSERT INTO apd.documento (id, solicitud_id, requisito, archivo_clave, nombre_original, tipo_mime, tamano_bytes, sha256)
  VALUES (${q(uuid(`acuse:${s.id}`))}, ${q(s.id)}, 'acuse_entrega', ${q(`ficticio/${s.id}/acuse-entrega.pdf`)}, 'acuse-entrega.pdf', 'application/pdf', 152300,
    encode(sha256(convert_to(${q(s.id + 'acuse')}, 'UTF8')), 'hex'))`);
  emitir(`UPDATE apd.acreditacion SET entregada_en = ${q(fecha)} WHERE solicitud_id = ${q(s.id)}`);
}
function cerrar(s, fecha, estado, motivo, quien = COTEJO) {
  en(fecha, '17:00');
  como(quien, quien.includes('@') ? 'solicitante' : quien === 'tarea-diaria' ? 'sistema' : 'personal');
  emitir(`UPDATE apd.solicitud SET estado = ${q(estado)}, motivo_cierre = ${q(motivo)} WHERE id = ${q(s.id)}`);
}

// ═════════════════════════════ EL GUION ═════════════════════════════

emitir(`-- Expedientes ficticios generados por herramientas/ficticios.mjs. Corte: ${CORTE}. No se edita a mano.`);
en('2026-08-26', '06:00');
como('migracion-kobo', 'migracion');
for (const [clave, o] of Object.entries(ORG)) {
  if (o.clave) continue; // del catálogo inicial
  emitir(`INSERT INTO apd.organizacion (id, tipo, nombre) VALUES (${q(uuid('org:' + clave))}, ${q(o.tipo)}, ${q(o.nombre)})`);
}

// 0 · Costo de cada curso, capturado por el personal como lo haría al publicarse en la Gaceta Oficial.
//     MONTOS FICTICIOS: los reales los fija la Gaceta. Distintos por curso. Al final del guion sube el de poda
//     nueva y quien ya tenía cita conserva el monto que se le indicó.
const ADMINISTRACION = 'administracion.ficticia';
function costo(tipo, modalidad, monto, desde) {
  en(desde, '08:00');
  como(ADMINISTRACION, 'personal');
  emitir(`SELECT set_config('apd.motivo', 'Publicación del monto en la Gaceta Oficial (ficticia)', false)`);
  emitir(`UPDATE apd.curso SET pago_monto = ${monto}, pago_vigente_desde = ${q(desde)},
    pago_fundamento = 'Monto ficticio de prueba, vigente desde el ${desde.split('-').reverse().join('/')}. El real lo fija la Gaceta Oficial.'
    WHERE tipo_acreditacion = ${q(tipo)} AND modalidad = ${q(modalidad)}`);
  emitir(`SELECT set_config('apd.motivo', '', false)`);
}
costo('poda', 'nueva', 1200, '2026-08-26');
costo('poda', 'renovacion', 800, '2026-08-26');
costo('dictaminador', 'nueva', 1800, '2026-08-26');
costo('dictaminador', 'renovacion', 1000, '2026-08-26');
// Cuota de reposición de la credencial (P140, sesión de trabajo del 23/10/2026). MONTO FICTICIO: el que cita para
// «Reposición de acreditaciones» el Aviso de la Gaceta No. 1548 del 14/02/2025 (P140); el vigente lo confirma Finanzas
en('2026-08-26', '08:00');
como(ADMINISTRACION, 'personal', 'administracion');
emitir(`SELECT set_config('apd.motivo', 'Publicación del monto en la Gaceta Oficial (ficticia)', false)`);
emitir(`UPDATE apd.cuota SET monto = 88.00, vigente_desde = '2026-08-26',
  fundamento = 'Monto ficticio de prueba, vigente desde el 26/08/2026: el que cita el Aviso de la Gaceta Oficial No. 1548 del 14/02/2025 para «Reposición de acreditaciones», por tarjeta (clave 2.5.17.1) [pendiente P140: confirmar el monto vigente con Finanzas].'
  WHERE clave = 'reposicion_credencial'`);
emitir(`SELECT set_config('apd.motivo', '', false)`);
// Reducción de la cuota de los cursos para el personal de la Secretaría (Liber, 29/12/2026): la del año, con su oficio
en('2026-09-25', '09:00');
como('administracion.prueba', 'personal', 'administracion');
emitir(`INSERT INTO apd.reduccion_cuota (porcentaje, vigente_desde, vigente_hasta, oficio)
  VALUES (75, '2026-09-25', '2026-12-31', 'Oficio ficticio SEDEMA/PRUEBA/000/2026, del 25/09/2026')`);

// 1 · Grupo de poda (nueva) combinado y concluido en noviembre: aprobados, uno reprobado, uno sin derecho a examen
const g1 = [];
const orgsG1 = ['norte', null, 'paisajes', null, 'energia', 'norte', null, 'uni', null, 'paisajes'];
for (let i = 0; i < 10; i++) {
  const p = i === 3
    ? persona('g1-' + i, { nombre: 'María de los Ángeles Guadalupe', primer: 'Ejemplo-Muestra', segundo: 'de la Prueba y Ficticio' })
    : i === 6 ? persona('g1-' + i, { nombre: 'Juan', primer: 'Ejemplo', segundo: 'Muestra', sexo: 'H' })
    : persona('g1-' + i);
  alta(p, '2026-09-28');
  const s = solicitud('g1-' + i, p, 'poda', 'nueva', { fecha: '2026-09-28', org: orgsG1[i] });
  hastaLista(s, {
    envio: '2026-09-29',
    observacion: i === 2 || i === 7
      ? { fecha: '2026-10-01', requisito: i === 2 ? 'comprobante_domicilio' : 'identificacion_oficial',
          texto: i === 2 ? 'El comprobante tiene más de tres meses de antigüedad.' : 'La identificación está vencida; carga una vigente.',
          recarga: '2026-10-04' }
      : null,
    validacion: '2026-10-07',
    cita: '2026-10-13'
  });
  g1.push(s);
}
const G1 = grupo('g1', 'poda', 'nueva', '2026-10-15', { personas: g1, inicio: '2026-11-02' });
programar(G1, '2026-10-21');
estadoGrupo(G1, '2026-11-02', 'en_curso');
// Curso de cinco días (lunes a viernes). Una persona falta dos días: 3 de 5, sin derecho a examen.
asistencia(g1, 1, '2026-11-02');
asistencia(g1, 2, '2026-11-03', [g1[9]]);
asistencia(g1, 3, '2026-11-04', [g1[9]]);
asistencia(g1, 4, '2026-11-05', [g1[4]]);
asistencia(g1, 5, '2026-11-06');
// Mínimo 7.0 en poda: una aprueba justo con 7.0 y otra reprueba con 6.8
const calificaciones = [8.5, 9.6, 7.0, 8.4, 6.8, 9.0, 8.2, 8.8, 9.2];
for (let i = 0; i < 9; i++) examen(g1[i], '2026-11-06', calificaciones[i]);
estadoGrupo(G1, '2026-11-07', 'concluido');
for (const i of [0, 1, 2, 5, 6, 8]) entregar(g1[i], '2026-11-17');

// 2 · Padrón migrado de Kobo: renovaciones en todas las situaciones y dictaminadores
const vigenteSola = persona('padron-vigente');          // poda vigente, sin trámite
altaMigrada(vigenteSola);
migrar(vigenteSola, 'poda', '2026-04-15');            // todavía fuera de la ventana de renovación (90 días, 26/12/2026)

const porVencerEnviada = persona('renov-por-vencer');    // vence el 24/10: renovación enviada, por revisar
altaMigrada(porVencerEnviada);
const a1 = migrar(porVencerEnviada, 'poda', '2025-12-20');

const vencidaEspera = persona('renov-vencida-espera', { segundo: null }); // venció en julio: espera grupo desde el 1/09
altaMigrada(vencidaEspera);
const a2 = migrar(vencidaEspera, 'poda', '2025-09-26');

const renovB = persona('renov-b');                       // vence el 30/10
altaMigrada(renovB);
const a3 = migrar(renovB, 'poda', '2025-12-26');

const renovC = persona('renov-c', { nombre: 'Juan', primer: 'Ejemplo', segundo: 'Muestra', sexo: 'H' }); // nombre repetido
altaMigrada(renovC);
const a4 = migrar(renovC, 'poda', '2026-01-01');

const noRenovable = persona('vencida-no-renovable');     // venció hace más de un año: tramita como nueva
altaMigrada(noRenovable);
migrar(noRenovable, 'poda', '2024-07-05');

const dictSinPoda = persona('dictaminador-sin-poda');    // dictaminador vigente por fechas, pero su poda venció
altaMigrada(dictSinPoda);
migrar(dictSinPoda, 'poda', '2025-07-27');
migrar(dictSinPoda, 'dictaminador', '2026-03-20');

const dictRenov = persona('dictaminador-renov');         // dictaminador por vencer, con poda vigente
altaMigrada(dictRenov);
migrar(dictRenov, 'poda', '2026-04-12');
const a5 = migrar(dictRenov, 'dictaminador', '2025-12-25');

// Quien pide la de dictaminador por primera vez tiene la de poda al menos 2 años consecutivos (sesión de trabajo del
// 23/10/2026): el registro anterior trae sus acreditaciones de poda de cada año, renovadas sin corte
const cadenaPoda = (p, ultima) => [-2, -1, 0].forEach((k) => migrar(p, 'poda', `${Number(ultima.slice(0, 4)) + k}${ultima.slice(4)}`));
const dictNuevo1 = persona('dictaminador-nuevo-1');
altaMigrada(dictNuevo1);
cadenaPoda(dictNuevo1, '2026-04-27');
const dictNuevo2 = persona('dictaminador-nuevo-2');
altaMigrada(dictNuevo2);
cadenaPoda(dictNuevo2, '2026-06-15');
const dictObs = persona('dictaminador-observado');
altaMigrada(dictObs);
cadenaPoda(dictObs, '2026-07-06');

// Renovación vencida, en espera desde el 1 de septiembre: prioridad y «vencida en espera»
const sVencida = solicitud('renov-vencida', vencidaEspera, 'poda', 'renovacion', { fecha: '2026-10-20', anterior: a2 });
hastaLista(sVencida, { envio: '2026-10-20', validacion: '2026-10-22', cita: '2026-10-27' });

// Dos renovaciones por vencer que estuvieron en un grupo que se canceló: regresan con su antigüedad
const sRenovB = solicitud('renov-b', renovB, 'poda', 'renovacion', { fecha: '2026-11-26', anterior: a3, org: 'oriente' });
hastaLista(sRenovB, { envio: '2026-11-26', validacion: '2026-11-27', cita: '2026-11-30' });
const sRenovC = solicitud('renov-c', renovC, 'poda', 'renovacion', { fecha: '2026-12-02', anterior: a4 });
hastaLista(sRenovC, { envio: '2026-12-02', validacion: '2026-12-02', cita: '2026-12-03' });
const G3 = grupo('g3', 'poda', 'renovacion', '2026-12-03', { personas: [sVencida, sRenovB, sRenovC], antesDeLaRegla: true });
estadoGrupo(G3, '2026-12-07', 'cancelado', 'No se reunió el cupo mínimo en el plazo previsto; las personas regresan a la bandeja.');

// Renovación por vencer, enviada y sin revisar
const sPorVencer = solicitud('renov-por-vencer', porVencerEnviada, 'poda', 'renovacion', { fecha: '2026-12-07', anterior: a1, org: 'energia' });
enviar(sPorVencer, '2026-12-07');

// Vencida hace más de un año: borrador de solicitud nueva
solicitud('vencida-no-renovable', noRenovable, 'poda', 'nueva', { fecha: '2026-12-08' });

// Dictaminadores
const sDict1 = solicitud('dict-nuevo-1', dictNuevo1, 'dictaminador', 'nueva', { fecha: '2026-11-09', org: 'uni', carrera: 'Ingeniería Forestal', anios: 3 });
hastaLista(sDict1, { envio: '2026-11-09', validacion: '2026-11-12', cita: '2026-11-18' });
const sDict2 = solicitud('dict-nuevo-2', dictNuevo2, 'dictaminador', 'nueva', { fecha: '2026-11-30', nivel: 'tecnica', anios: 7 });
hastaLista(sDict2, { envio: '2026-11-30', validacion: '2026-12-02', cita: '2026-12-04' });
const sDictR = solicitud('dict-renov', dictRenov, 'dictaminador', 'renovacion', { fecha: '2026-11-26', anterior: a5, anios: 6, carrera: 'Agronomía' });
hastaLista(sDictR, { envio: '2026-11-26', validacion: '2026-11-27', cita: '2026-12-01' });
const sDictObs = solicitud('dict-observado', dictObs, 'dictaminador', 'nueva', { fecha: '2026-12-01', estatus: 'concluido', carrera: 'Biología', anios: 5.5 });
enviar(sDictObs, '2026-12-01');
observar(sDictObs, '2026-12-03', 'comprobantes_experiencia', 'Las constancias no indican el periodo ni las funciones realizadas en manejo de arbolado.');
// Del registro anterior, con maestría, pide dictaminador (con su poda desde 2024, sin corte). Hasta el 23/10/2026 lo pedía
// un aprobado del grupo de septiembre, que ya no puede: su poda es de septiembre de 2026 (le faltan los 2 años)
const dictMaestria = persona('dictaminador-maestria');
altaMigrada(dictMaestria);
cadenaPoda(dictMaestria, '2026-07-13');
const sDictG1 = solicitud('dict-g1', dictMaestria, 'dictaminador', 'nueva', { fecha: '2026-12-05', nivel: 'maestria', carrera: 'Ingeniería Ambiental', anios: 5 });
enviar(sDictG1, '2026-12-05');

// 3 · Grupo de poda específico de una alcaldía, en curso (cinco días, de lunes a viernes, desde el 12/10; hasta el
//     23/10/2026 empezaba el martes 13/10, y el curso caía en sábado): días 1 y 2 capturados, una falta; hoy es el día 3
const g4 = [];
for (let i = 0; i < 11; i++) {
  const p = persona('g4-' + i);
  alta(p, '2026-11-16');
  const s = solicitud('g4-' + i, p, 'poda', 'nueva', { fecha: '2026-11-16', org: 'oriente' });
  hastaLista(s, { envio: '2026-11-17', validacion: '2026-11-20', cita: '2026-11-25' });
  g4.push(s);
}
const G4 = grupo('g4', 'poda', 'nueva', '2026-11-26', { org: 'oriente', personas: g4.slice(0, 10), inicio: '2026-12-07' });
programar(G4, '2026-11-27');
estadoGrupo(G4, '2026-12-07', 'en_curso');
asistencia(g4.slice(0, 10), 1, '2026-12-07', [g4[4]]);
asistencia(g4.slice(0, 10), 2, '2026-12-08');
// El undécimo de la alcaldía queda en la bandeja: el grupo específico se llenó con diez por fecha de cita

// 4 · Grupo combinado de poda por confirmar que nació con cinco y quedó por debajo del mínimo (4 de 5) por una baja: hay
//     que completarlo. Otras siguen en la bandeja
const g2 = [];
const orgsG2 = [null, 'paisajes', 'norte', null, 'energia', null];
for (let i = 0; i < 6; i++) {
  const p = persona('g2-' + i);
  alta(p, '2026-11-23');
  const s = solicitud('g2-' + i, p, 'poda', 'nueva', { fecha: '2026-11-23', org: orgsG2[i] });
  hastaLista(s, { envio: '2026-11-23', validacion: '2026-11-26', cita: '2026-12-01' });
  g2.push(s);
}
const G2 = grupo('g2', 'poda', 'nueva', '2026-12-02', { personas: g2.slice(0, 5), inicio: '2026-12-28' });
bajaGrupo(G2, g2[4], '2026-12-04', 'Pidió cambiar de fecha por trabajo.');

// 5 · Bandeja de poda nueva: una particular esperando desde agosto (prioridad) y dos de una empresa
const espera = persona('espera-larga');
alta(espera, '2026-09-30');
const sEspera = solicitud('espera-larga', espera, 'poda', 'nueva', { fecha: '2026-09-30', sinDatosFiscales: true });
hastaLista(sEspera, { envio: '2026-10-01', validacion: '2026-10-05', cita: '2026-10-16' });
for (let i = 0; i < 2; i++) {
  const p = persona('norte-' + i);
  alta(p, '2026-11-30');
  const s = solicitud('norte-' + i, p, 'poda', 'nueva', { fecha: '2026-11-30', org: 'norte' });
  hastaLista(s, { envio: '2026-11-30', validacion: '2026-12-03', cita: '2026-12-08' });
}

// 6 · Etapas tempranas y cierres
const obs = persona('con-observaciones');
alta(obs, '2026-11-27');
const sObs = solicitud('con-observaciones', obs, 'poda', 'nueva', { fecha: '2026-11-27', org: 'paisajes' });
enviar(sObs, '2026-11-27');
observar(sObs, '2026-12-01', 'constancia_situacion_fiscal', 'La constancia de situación fiscal no está actualizada.');

const cita = persona('cita-asignada-1');
alta(cita, '2026-12-01');
const sCita = solicitud('cita-1', cita, 'poda', 'nueva', { fecha: '2026-12-01' });
enviar(sCita, '2026-12-01');
validar(sCita, '2026-12-04', '2026-12-15');
const cita2 = persona('cita-asignada-2');
alta(cita2, '2026-12-02');
const sCita2 = solicitud('cita-2', cita2, 'poda', 'nueva', { fecha: '2026-12-02', org: 'energia' });
enviar(sCita2, '2026-12-02');
validar(sCita2, '2026-12-07', '2026-12-16');

const recien = persona('recien-enviada');
alta(recien, '2026-12-09');
const sRecien = solicitud('recien-enviada', recien, 'poda', 'nueva', { fecha: '2026-12-09' });
enviar(sRecien, '2026-12-09');

const desiste = persona('cancelada');
alta(desiste, '2026-10-27');
const sDesiste = solicitud('cancelada', desiste, 'poda', 'nueva', { fecha: '2026-10-27' });
enviar(sDesiste, '2026-10-27');
validar(sDesiste, '2026-10-29', '2026-11-03');
cerrar(sDesiste, '2026-10-31', 'cancelada', 'La persona desistió del trámite por cambio de empleo.', desiste.correo);

const abandono = persona('sin-atender');
alta(abandono, '2026-09-14');
const sAbandono = solicitud('sin-atender', abandono, 'poda', 'nueva', { fecha: '2026-09-14' });
enviar(sAbandono, '2026-09-15');
observar(sAbandono, '2026-09-17', 'identificacion_oficial', 'La imagen de la identificación no es legible.');
cerrar(sAbandono, '2026-11-18', 'concluida_sin_atender', 'Las observaciones no se atendieron en el plazo [pendiente: plazo de la Dirección].', 'tarea-diaria');

// 7 · Bandeja de revisión documental (etapa 2): una reenviada con su corrección y un dictaminador con licenciatura trunca
const reenvia = persona('reenviada');
alta(reenvia, '2026-11-26');
const sReenvia = solicitud('reenviada', reenvia, 'poda', 'nueva', { fecha: '2026-11-26', org: 'norte' });
enviar(sReenvia, '2026-11-26');
observar(sReenvia, '2026-11-30', 'comprobante_domicilio', 'El comprobante de domicilio tiene más de tres meses de antigüedad.');
recargar(sReenvia, '2026-12-03', 'comprobante_domicilio');
enviar(sReenvia, '2026-12-03', '19:00');

const dictTrunca = persona('dictaminador-trunca');
altaMigrada(dictTrunca);
cadenaPoda(dictTrunca, '2026-04-13');
const sDictTrunca = solicitud('dict-trunca', dictTrunca, 'dictaminador', 'nueva', { fecha: '2026-12-08', estatus: 'trunco', carrera: 'Biología', anios: 6 });
enviar(sDictTrunca, '2026-12-08');

const dictRechazo = persona('dictaminador-rechazado');
altaMigrada(dictRechazo);
cadenaPoda(dictRechazo, '2026-03-16');
const sDictRechazo = solicitud('dict-rechazado', dictRechazo, 'dictaminador', 'nueva', { fecha: '2026-11-27', nivel: 'preparatoria', anios: 9 });
enviar(sDictRechazo, '2026-11-27');
rechazar(sDictRechazo, '2026-12-02', 'Tu comprobante de estudios confirma la preparatoria como último grado. Para la acreditación de dictaminador técnico se requiere al menos carrera técnica, carta de pasante o licenciatura. Puedes iniciar una solicitud nueva si cuentas con otro grado de estudios.');

// 8 · Casos para el menú de pruebas en dos pasos (2026-10-18): un caso por cada situación que la persona puede ver
// Lo que pasó en la cita lo registra el personal (apd.cita_cambio); una cita nueva nace al cambiar cita_en
function citaResultado(s, fecha, hora, resultado, observacion = '') {
  en(fecha, hora);
  como(COTEJO, 'personal');
  emitir(`UPDATE apd.cita SET resultado = ${q(resultado)}, observacion = ${q(observacion)} WHERE solicitud_id = ${q(s.id)} AND resultado = 'pendiente'`);
}
function otraCita(s, fecha, cita, hora = '10:00') {
  en(fecha, '11:30');
  como(COTEJO, 'personal');
  emitir(`UPDATE apd.solicitud SET cita_en = ${q(`${cita} ${hora}:00-06`)} WHERE id = ${q(s.id)}`);
}
function noCoincide(s, fecha, hora, requisito, texto) {
  en(fecha, hora);
  como(COTEJO, 'personal');
  emitir(`UPDATE apd.documento SET estado = 'con_observacion', observacion = ${q(texto)}, revisado_por = ${q(COTEJO)} WHERE solicitud_id = ${q(s.id)} AND vigente AND requisito = ${q(requisito)}`);
}
function conCita(clave, alta_, cita) {
  const p = persona(clave);
  alta(p, alta_);
  const s = solicitud(clave, p, 'poda', 'nueva', { fecha: alta_ });
  enviar(s, alta_);
  validar(s, sumaIso(alta_, 2), cita);
  return s;
}
const sumaIso = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

// No se presentó: cita nueva
const sNoVino = conCita('cita-inasistencia', '2026-11-26', '2026-12-03');
citaResultado(sNoVino, '2026-12-03', '14:00', 'no_se_presento');
otraCita(sNoVino, '2026-12-04', '2026-12-15');
// Sin comprobante de pago: cita nueva con el mismo monto
const sSinPago = conCita('cita-sin-pago', '2026-11-27', '2026-12-04');
citaResultado(sSinPago, '2026-12-04', '10:40', 'sin_pago', 'No presentó el comprobante de pago.');
otraCita(sSinPago, '2026-12-04', '2026-12-17');
// Cita en pausa hoy: un documento no coincidió y la persona puede cargar el correcto
const sPausa = conCita('cita-pausa', '2026-11-30', '2026-12-09');
noCoincide(sPausa, '2026-12-09', '10:20', 'comprobante_domicilio', 'El impreso es de otro mes que el que cargó.');
citaResultado(sPausa, '2026-12-09', '10:25', 'en_pausa', 'El comprobante de domicilio impreso no coincide; lo trae hoy mismo.');
// Pausa de ayer que no se retomó: la pausa venció
const sPausaVieja = conCita('pausa-vencida', '2026-11-30', '2026-12-08');
noCoincide(sPausaVieja, '2026-12-08', '10:20', 'identificacion_oficial', 'La identificación impresa no es la misma que cargó.');
citaResultado(sPausaVieja, '2026-12-08', '10:25', 'en_pausa', 'La identificación impresa no coincide; la trae hoy mismo.');
// Dos inasistencias: la solicitud se cierra sola
const sDosFaltas = conCita('dos-inasistencias', '2026-11-17', '2026-11-24');
citaResultado(sDosFaltas, '2026-11-24', '14:00', 'no_se_presento');
otraCita(sDosFaltas, '2026-11-25', '2026-12-01');
citaResultado(sDosFaltas, '2026-12-01', '14:00', 'no_se_presento');

// Quien está en un grupo por confirmar (caso del menú de pruebas). Las otras cuatro personas y el grupo van al final del
// guion, para no recorrer los folios de las solicitudes que siguen
const personaEnergia = (clave) => {
  const p = persona(clave);
  alta(p, '2026-11-03');
  const s = solicitud(clave, p, 'poda', 'nueva', { fecha: '2026-11-03', org: 'energia' });
  hastaLista(s, { envio: '2026-11-03', validacion: '2026-11-05', cita: '2026-11-10' });
  return s;
};
const sPorConfirmar = personaEnergia('grupo-por-confirmar');

// Aprobada: grupo de cinco días, de lunes a viernes (5 al 9/10), con su examen el viernes. Hasta el 23/10/2026 empezaba el sábado 10/10 y terminaba en la fecha de corte (sábados y domingos ya no hay
// cursos, P151)
const g6 = [];
for (let i = 0; i < 5; i++) {
  const p = persona('g6-' + i);
  alta(p, '2026-10-27');
  const s6 = solicitud('g6-' + i, p, 'poda', 'nueva', { fecha: '2026-10-27', ...(i === 3 ? { org: 'oriente' } : {}) });
  hastaLista(s6, { enParcialidades: i === 3, envio: '2026-10-27', validacion: '2026-10-29', cita: '2026-11-04' });
  g6.push(s6);
}
// Podador con su acreditación por vencer y sin trámite: ve «Renovar». Desde la sesión del 23/10 tiene la poda desde
// 2023, sin cortes: también puede iniciar la de dictaminador («Iniciar una solicitud» queda como secundario, P164)
const porVencer = persona('por-vencer-libre');
altaMigrada(porVencer);
cadenaPoda(porVencer, '2025-12-28');
activar(porVencer, '2026-11-26');
// Del registro anterior, sin cuenta y con la poda por vencer: activa su cuenta y hace su primera renovación con todos
// los documentos (decisión 2026-10-18)
const koboRenueva = persona('kobo-por-renovar');
altaMigrada(koboRenueva);
migrar(koboRenueva, 'poda', '2025-12-15');
// Dictaminador vigente con la poda vencida (R43): no ve «Renovar» en la de dictaminador hasta renovar la de poda
const dictPodaVencida = persona('dict-poda-vencida');
altaMigrada(dictPodaVencida);
migrar(dictPodaVencida, 'poda', '2025-10-27');
migrar(dictPodaVencida, 'dictaminador', '2025-12-23');
activar(dictPodaVencida, '2026-11-10');

// Para pedir la de dictaminador (sesión de trabajo del 23/10/2026), casos del menú de pruebas: con 2 años o más de poda
// sin corte, puede; con un corte (renovó después de la ventana de renovación tardía), la cuenta empieza otra vez y todavía
// no puede, aunque sume más de 2 años; con menos de 2 años, como las personas del grupo de septiembre, tampoco.
const dosAnios = persona('poda-dos-anios');
altaMigrada(dosAnios);
cadenaPoda(dosAnios, '2026-07-27');
activar(dosAnios, '2026-11-30');
const conCorte = persona('poda-con-corte');
altaMigrada(conCorte);
migrar(conCorte, 'poda', '2023-05-01');   // venció el 05/03/2024; la ventana de renovación cerraba el 05/03/2025
migrar(conCorte, 'poda', '2025-06-30');   // nueva, fuera de la ventana: aquí empieza otra vez la cuenta
migrar(conCorte, 'poda', '2026-06-29');
activar(conCorte, '2026-11-30');

// 9 · Cancelación de una acreditación (P120) y reposición de la credencial (P140), sesión de trabajo del 23/10/2026.
// Cancelada: su poda estaría por vencer (vence el 04/11/2026), pero la canceló la Dirección el 03/12 (antes, un instructor; ya no cancela desde el 15/12/2026): no la renueva y
// «Verificar» la muestra cancelada, sin el motivo. El fundamento queda con su marca mientras lo fija la Dirección Jurídica.
const cancelada = persona('acred-cancelada', { nombre: 'Zacarías', primer: 'Simulado', segundo: 'Simulado', sexo: 'H' });
altaMigrada(cancelada);
const aCancelada = migrar(cancelada, 'poda', '2025-12-31');
activar(cancelada, '2026-10-27');
en('2026-12-03', '13:00');
como(DIRECTIVO, 'personal', 'directivo');
emitir(`UPDATE apd.acreditacion SET cancelacion_motivo = 'Se documentó un derribo sin la autorización de la Secretaría en la visita de inspección del 01/12/2026.',
  cancelacion_fundamento = 'Lineamientos para la acreditación de podadores y dictaminadores técnicos, [Art. __, fracc. __] [pendiente P120: lo fija la Dirección Jurídica]'
  WHERE id = ${q(aCancelada)}`);
// Reposición de la credencial: cuatro personas con su poda y su dictaminador vigentes (del registro anterior), una en cada
// paso: acta en revisión, acta con observaciones, acta aceptada (paga y recoge) y credencial repuesta
const ACTA = (p, v = 1) => ({ clave: `ficticio/reposiciones/${p.id}/acta-${v}.pdf`, sha: `encode(sha256(convert_to(${q(p.id + 'acta' + v)}, 'UTF8')), 'hex')` });
function pideReposicion(p, acred, fecha, motivo) {
  en(fecha, '18:30');
  como(p.correo, 'solicitante');
  const a = ACTA(p);
  emitir(`INSERT INTO apd.reposicion (id, acreditacion_id, motivo, acta_archivo_clave, acta_nombre_original, acta_tipo_mime, acta_tamano_bytes, acta_sha256)
  VALUES (${q(uuid('reposicion:' + p.clave))}, ${q(acred)}, ${q(motivo)}, ${q(a.clave)}, 'acta.pdf', 'application/pdf', 248311, ${a.sha})`);
}
function revisaActa(p, fecha, estado, observacion = '') {
  en(fecha, '12:30');
  como(REVISION, 'personal', 'revision_cotejo');
  emitir(`UPDATE apd.reposicion SET estado = ${q(estado)}, observacion = ${q(observacion)} WHERE id = ${q(uuid('reposicion:' + p.clave))}`);
}
const conReposicion = (clave, poda, dict) => {
  const p = persona(clave);
  altaMigrada(p);
  const a = migrar(p, 'poda', poda);
  migrar(p, 'dictaminador', dict);
  activar(p, '2026-11-10');
  return [p, a];
};
const [rSolicitada, aSolicitada] = conReposicion('repos-solicitada', '2026-05-04', '2026-05-18');
pideReposicion(rSolicitada, aSolicitada, '2026-12-08', 'perdida');
const [rObservada, aObservada] = conReposicion('repos-observada', '2026-06-08', '2026-06-22');
pideReposicion(rObservada, aObservada, '2026-12-03', 'robo');
revisaActa(rObservada, '2026-12-04', 'con_observaciones', 'El acta no trae el sello ni la firma de la autoridad que la levantó.');
const [rAceptada, aAceptada] = conReposicion('repos-aceptada', '2026-07-06', '2026-07-20');
pideReposicion(rAceptada, aAceptada, '2026-12-01', 'perdida');
revisaActa(rAceptada, '2026-12-02', 'acta_aceptada');
const [rRepuesta, aRepuesta] = conReposicion('repos-repuesta', '2026-08-03', '2026-08-17');
pideReposicion(rRepuesta, aRepuesta, '2026-11-23', 'robo');
revisaActa(rRepuesta, '2026-11-24', 'acta_aceptada');
{
  // En el Vivero: la factura de la cuota con su XML, a nombre de la persona (RFC ficticio de su CURP, como en el cotejo;
  // bloque 3 de facturación, 13/12/2026)
  en('2026-11-27', '11:00');
  como(REVISION, 'personal', 'revision_cotejo');
  const h = createHash('md5').update('folio-fiscal:reposicion:' + rRepuesta.id).digest('hex').toUpperCase();
  const facturaR = uuid('factura-cfdi:reposicion:' + rRepuesta.clave);
  const xmlR = cfdiFicticio({ folio: `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`,
    rfcReceptor: `${rRepuesta.curp.slice(0, 10)}AB1`, nombre: [rRepuesta.nombre, rRepuesta.primer, rRepuesta.segundo].filter(Boolean).join(' ').toUpperCase(),
    total: '{TOTAL}', fecha: '2026-11-27T11:00:00' });
  emitir(`INSERT INTO apd.factura (id, xml, xml_nombre_original)
    SELECT ${q(facturaR)}, replace(${q(xmlR)}, '{TOTAL}', coalesce(pago_monto, 1)::text)::xml, 'factura.xml' FROM apd.reposicion WHERE id = ${q(uuid('reposicion:' + rRepuesta.clave))}`);
  emitir(`UPDATE apd.reposicion SET estado = 'repuesta', factura_id = ${q(facturaR)}
    WHERE id = ${q(uuid('reposicion:' + rRepuesta.clave))}`);
}

// ── Máximo dos oportunidades para corregir (ajustes del equipo, 25/10/2026) ──────────────────────
// Cada revisión en línea con observaciones da una oportunidad (parámetro oportunidades_correccion = 2). Tres personas de poda:
// con observaciones por segunda vez (su última oportunidad), reenviada con su segunda corrección (la revisión que puede
// cerrarla) y cerrada porque en la revisión de la segunda corrección siguieron las observaciones.
const ultimaOportunidad = persona('ultima-oportunidad');
alta(ultimaOportunidad, '2026-11-09');
const sUltima = solicitud('ultima-oportunidad', ultimaOportunidad, 'poda', 'nueva', { fecha: '2026-11-09' });
enviar(sUltima, '2026-11-09');
observar(sUltima, '2026-11-11', 'comprobante_domicilio', 'El comprobante de domicilio tiene más de tres meses de antigüedad.');
recargar(sUltima, '2026-11-13', 'comprobante_domicilio');
enviar(sUltima, '2026-11-13', '19:00');
observar(sUltima, '2026-11-17', 'comprobante_domicilio', 'El comprobante de domicilio corregido no muestra la fecha de emisión.');

const segundaCorreccion = persona('segunda-correccion');
alta(segundaCorreccion, '2026-11-02');
const sSegunda = solicitud('segunda-correccion', segundaCorreccion, 'poda', 'nueva', { fecha: '2026-11-02' });
enviar(sSegunda, '2026-11-02');
observar(sSegunda, '2026-11-04', 'identificacion_oficial', 'La imagen de la identificación no es legible.');
recargar(sSegunda, '2026-11-06', 'identificacion_oficial');
enviar(sSegunda, '2026-11-06', '19:00');
observar(sSegunda, '2026-11-10', 'identificacion_oficial', 'La identificación corregida está vencida.');
recargar(sSegunda, '2026-11-12', 'identificacion_oficial', 3);
enviar(sSegunda, '2026-11-12', '19:00');

const agotadas = persona('oportunidades-agotadas');
alta(agotadas, '2026-10-26');
const sAgotadas = solicitud('oportunidades-agotadas', agotadas, 'poda', 'nueva', { fecha: '2026-10-26' });
enviar(sAgotadas, '2026-10-26');
observar(sAgotadas, '2026-10-28', 'comprobante_domicilio', 'El comprobante de domicilio no se lee completo.');
recargar(sAgotadas, '2026-10-30', 'comprobante_domicilio');
enviar(sAgotadas, '2026-10-30', '19:00');
observar(sAgotadas, '2026-11-03', 'comprobante_domicilio', 'El comprobante de domicilio corregido tiene más de tres meses de antigüedad.');
recargar(sAgotadas, '2026-11-05', 'comprobante_domicilio', 3);
enviar(sAgotadas, '2026-11-05', '19:00');
// Tercera revisión con observaciones: la base la cierra («Se agotaron las oportunidades de corrección»)
observar(sAgotadas, '2026-11-09', 'comprobante_domicilio', 'El comprobante de domicilio cargado está a nombre de otra persona.');

// ── Material de estudio (decisión 2026-10-18, Liber) ──────────────────────────────────
// No es ficticio: son los documentos de la Secretaría que subió Liber. En la versión de prueba el archivo está en
// sitio/material/ y su clave en el almacén es esa misma ruta. Las páginas de los temas son las del PDF; el temario
// del examen por tema lo confirma la Secretaría (P136).
const MATERIAL = 'cursos.ficticio';
const MATERIALES = [
  { clave: 'norma_poda', orden: 1, archivo: 'NADF-001-RNAT-2015.pdf', paginas: 34, bytes: 384471,
    sha256: '0107f22ec42ed2b563a4db1a8283285624ef6d34ca671ac5cf5ed125afb40001',
    titulo: 'Norma Ambiental NADF-001-RNAT-2015',
    descripcion: 'Los requisitos y las especificaciones técnicas que se cumplen en cada poda, derribo, trasplante y restitución de árboles en la Ciudad de México.',
    edicion: 'Publicada en la Gaceta Oficial de la Ciudad de México el 01/04/2016',
    temas: [
      { titulo: '4. Definiciones', pagina: 4 },
      { titulo: '5. Requisitos técnico-administrativos para la poda, derribo y trasplante', pagina: 7 },
      { titulo: '6. Poda de árboles: causas, tipos y métodos de poda, poda de raíces', pagina: 9 },
      { titulo: '7. Derribo de árboles: alternativas, causas, tipos de derribo, troceo y destoconado', pagina: 16 },
      { titulo: '8. Trasplante de árboles', pagina: 19 },
      { titulo: '9. Restitución de árboles', pagina: 22 },
      { titulo: '10. Equipo, herramienta y maquinaria', pagina: 24 },
      { titulo: '10.4 Equipo, herramienta e instrumentos para la dictaminación', pagina: 25, tipo_acreditacion: 'dictaminador' },
      { titulo: '11. Manejo del material obtenido de la poda y el derribo', pagina: 25 },
      { titulo: 'Anexo 1. Dictamen técnico y lineamientos para el llenado (formato 1)', pagina: 28, tipo_acreditacion: 'dictaminador' },
      { titulo: 'Anexo 2. Dictamen técnico grupal del arbolado (formato 2)', pagina: 32, tipo_acreditacion: 'dictaminador' },
      { titulo: 'Anexo 3. Valoración para la restitución de árboles urbanos', pagina: 34, tipo_acreditacion: 'dictaminador' }
    ] },
  { clave: 'manual_poda', orden: 2, archivo: 'Manual-tecnico-de-poda-2023.pdf', paginas: 160, bytes: 12296235,
    sha256: '7d3f222790f6a9e55c0e286970805fb5c1652a5a682159fec96a3a8999094560',
    titulo: 'Manual técnico de poda',
    descripcion: 'La guía ilustrada de la Secretaría: biología del árbol, técnicas de poda y de corte, derribo, equipo, trasplante, plagas y diagnóstico.',
    edicion: 'Edición 2023',
    temas: [
      { titulo: 'Capítulo 1. Biología del árbol', pagina: 12 },
      { titulo: 'Capítulo 2. Plantación de árboles', pagina: 24 },
      { titulo: 'Capítulo 3. Poda de árboles: desmoche, métodos de poda, tipos y técnicas de corte, compartimentación', pagina: 34 },
      { titulo: 'Capítulo 4. Derribo de árboles', pagina: 64 },
      { titulo: 'Capítulo 5. Equipo para poda y derribo: protección, ascenso y descenso, métodos de trepa', pagina: 76 },
      { titulo: 'Capítulo 6. Trasplante de árboles', pagina: 96 },
      { titulo: 'Capítulo 7. Plagas y enfermedades', pagina: 108 },
      { titulo: 'Capítulo 8. Diagnóstico en especies arbóreas', pagina: 128 },
      { titulo: 'Definiciones', pagina: 154 }
    ] },
  { clave: 'ley_ambiental', orden: 3, archivo: 'Ley-Ambiental-CDMX-2026-07-23.pdf', paginas: 117, bytes: 857028,
    sha256: '903ddf9fef233c680e03bcdf4e8a6ebd91bb1ebe40a0f864880571e3c07d9c4a',
    titulo: 'Ley Ambiental de la Ciudad de México',
    descripcion: 'Lo que la ley dispone sobre áreas verdes y arbolado: quién autoriza, la restitución, la acreditación del dictaminador y las sanciones.',
    edicion: 'Texto vigente; última reforma publicada en la Gaceta Oficial el 23/07/2026',
    temas: [
      { titulo: 'Artículo 7º, fracción VIII: la Secretaría resuelve las acciones de plantación, poda y trasplante', pagina: 12 },
      { titulo: 'Título Segundo, Capítulo III «De las áreas verdes» (artículos 104 a 115)', pagina: 51 },
      { titulo: 'Artículo 109: restitución por derribo', pagina: 53 },
      { titulo: 'Artículo 111: requisitos técnico-administrativos y acreditación del dictaminador técnico', pagina: 54 },
      { titulo: 'Artículo 112: poda, derribo o trasplante en contravención de la ley', pagina: 54 },
      { titulo: 'Título Sexto, Capítulo III «De las sanciones administrativas» (desde el artículo 300)', pagina: 102 }
    ] }
];
en('2026-11-26', '09:30');
como(MATERIAL, 'personal', 'capacitacion');
for (const m of MATERIALES) {
  emitir(`INSERT INTO apd.material_estudio (clave, titulo, descripcion, edicion, tipo_acreditacion, temas, orden, publicado,
    archivo_clave, nombre_archivo, tipo_mime, tamano_bytes, sha256, paginas)
    VALUES (${q(m.clave)}, ${q(m.titulo)}, ${q(m.descripcion)}, ${q(m.edicion)}, NULL, ${q(JSON.stringify(m.temas))}::jsonb, ${m.orden}, true,
    ${q('material/' + m.archivo)}, ${q(m.archivo)}, 'application/pdf', ${m.bytes}, ${q(m.sha256)}, ${m.paginas})`);
}

// ── Personas que hicieron su trámite con ayuda (decisión de Liber del 26/10/2026: sin registro asistido) ──────────
// Quien no sabe leer ni escribir usa el sistema igual que todos, con su propia cuenta, correo y contraseña, y pide ayuda a
// un familiar, a un amigo o al personal de la Secretaría (letreros de ayuda). Estas cuatro eran las cuentas del registro
// asistido del 25/10; quedan como cuentas normales, con correo ficticio. Van al final para no mover los datos de los
// demás; el apellido «Supuesto» las ordena después de todas por CURP.
// Con observaciones
const ayudaObservada = persona('ayuda-observada', { nombre: 'Amalia', primer: 'Supuesto', segundo: 'Ejemplo', sexo: 'M' });
alta(ayudaObservada, '2026-11-09');
const sAyudaObservada = solicitud('ayuda-observada', ayudaObservada, 'poda', 'nueva', { fecha: '2026-11-09', nivel: 'primaria' });
enviar(sAyudaObservada, '2026-11-09', '10:00');
// Hoy vence su plazo: si se registra una falla del sistema de hoy, se le amplía (P277)
observar(sAyudaObservada, '2026-11-11', 'comprobante_domicilio', 'El comprobante de domicilio está a nombre de otra persona y no trae una carta de quien es titular.');
// En revisión documental
const ayudaRevision = persona('ayuda-revision', { nombre: 'Benito', primer: 'Supuesto', segundo: 'Muestra', sexo: 'H' });
alta(ayudaRevision, '2026-12-08');
const sAyudaRevision = solicitud('ayuda-revision', ayudaRevision, 'poda', 'nueva', { fecha: '2026-12-08', nivel: 'ninguna', sinDatosFiscales: true });
enviar(sAyudaRevision, '2026-12-08', '10:00');
// Con su cita de cotejo
const ayudaCita = persona('ayuda-cita', { nombre: 'Cirilo', primer: 'Supuesto', segundo: 'Prueba', sexo: 'H' });
alta(ayudaCita, '2026-11-24');
const sAyudaCita = solicitud('ayuda-cita', ayudaCita, 'poda', 'nueva', { fecha: '2026-11-24', nivel: 'primaria', sinDatosFiscales: true });
enviar(sAyudaCita, '2026-11-24', '10:00');
validar(sAyudaCita, '2026-11-30', '2026-12-16');
// Con observaciones en su identificación
const ayudaIdentificacion = persona('ayuda-identificacion', { nombre: 'Dolores', primer: 'Supuesto', segundo: 'Simulado', sexo: 'M' });
alta(ayudaIdentificacion, '2026-11-06');
const sAyudaIdentificacion = solicitud('ayuda-identificacion', ayudaIdentificacion, 'poda', 'nueva', { fecha: '2026-11-06', nivel: 'secundaria' });
enviar(sAyudaIdentificacion, '2026-11-06', '10:00');
// Su plazo vencía el 08/12/2026, el día de la falla ficticia (al final de este archivo): se amplió a hoy
observar(sAyudaIdentificacion, '2026-11-10', 'identificacion_oficial', 'La identificación oficial está vencida: carga una vigente.');

// Cancelada por el directivo (P201): poda del registro anterior, vigente hasta el 01/03/2027, cancelada el 13/10/2026.
// Va al final para no mover los datos de los demás
const canceladaDirectivo = persona('acred-cancelada-directivo', { nombre: 'Ernesto', primer: 'Supuesto', segundo: 'Ejemplo', sexo: 'H' });
altaMigrada(canceladaDirectivo);
const aCanceladaDirectivo = migrar(canceladaDirectivo, 'poda', '2026-04-27');
activar(canceladaDirectivo, '2026-11-10');
en('2026-12-08', '12:00');
como(DIRECTIVO, 'personal', 'directivo');
emitir(`UPDATE apd.acreditacion SET cancelacion_motivo = 'Se comprobó que prestó su credencial a otra persona para trabajar en el arbolado.',
  cancelacion_fundamento = 'Lineamientos para la acreditación de podadores y dictaminadores técnicos, [Art. __, fracc. __] [pendiente P120: lo fija la Dirección Jurídica]'
  WHERE id = ${q(aCanceladaDirectivo)}`);

// 5 bis · Por facturar (decisión D5 de Liber, 13/12/2026): el pago se verificó ayer en la cita y facturación todavía no
//     carga su factura; no está en la espera de grupo hasta tenerla. Va al final para no mover los datos de los demás
const porFacturar = persona('por-facturar', { nombre: 'Ofelia', primer: 'Supuesto', segundo: 'Factura', sexo: 'M' });
alta(porFacturar, '2026-12-01');
const sPorFacturar = solicitud('por-facturar', porFacturar, 'poda', 'nueva', { fecha: '2026-12-01' });
hastaLista(sPorFacturar, { envio: '2026-12-01', validacion: '2026-12-03', cita: '2026-12-08', porFacturar: true });

// 9 · Excepciones del trámite (decisiones del 20/12/2026: «Corregir un dato», factura en la cita y auditoría C8), para
//     verlas en el sitio de prueba. Van al final para no mover los datos de los demás; el apellido «Supuesto» las ordena
//     después de todas por CURP. El motivo y dónde lo pidió la persona van en el contexto, como los manda la pantalla.
function conMotivo(motivo, pedida = '') {
  emitir(`SELECT set_config('apd.motivo', ${q(motivo)}, false), set_config('apd.pedida_en', ${q(pedida)}, false)`);
}
const sinMotivo = () => emitir(`SELECT set_config('apd.motivo', '', false), set_config('apd.pedida_en', '', false)`);

// La persona cancela en línea con su cita ya asignada (C8-A, D1: hasta antes de su cotejo documental). La cita queda «cancelada»
const cancelaEnLinea = persona('cancela-en-linea', { nombre: 'Fausto', primer: 'Supuesto', segundo: 'Cancela', sexo: 'H' });
alta(cancelaEnLinea, '2026-11-30');
const sCancelaEnLinea = solicitud('cancela-en-linea', cancelaEnLinea, 'poda', 'nueva', { fecha: '2026-11-30' });
enviar(sCancelaEnLinea, '2026-11-30');
validar(sCancelaEnLinea, '2026-12-02', '2026-12-18');
cerrar(sCancelaEnLinea, '2026-12-07', 'cancelada', 'Cancelada por la persona: Me equivoqué de curso; voy a pedir la de dictaminador.', cancelaEnLinea.correo);

// El personal la cancela después del cotejo documental, a petición de la persona (C8-A, D1: el personal siempre, con causa)
const cancelaPersonal = persona('cancela-personal', { nombre: 'Genoveva', primer: 'Supuesto', segundo: 'Retira', sexo: 'M' });
alta(cancelaPersonal, '2026-11-23');
const sCancelaPersonal = solicitud('cancela-personal', cancelaPersonal, 'poda', 'nueva', { fecha: '2026-11-23' });
hastaLista(sCancelaPersonal, { envio: '2026-11-23', validacion: '2026-11-25', cita: '2026-12-02' });
en('2026-12-04', '12:00');
como(COTEJO, 'personal', 'revision_cotejo');
emitir(`UPDATE apd.solicitud SET estado = 'cancelada', motivo_cierre = 'La persona lo pidió: avisó en el Vivero que su empresa ya no le pagará el curso.' WHERE id = ${q(sCancelaPersonal.id)}`);

// Cita reprogramada antes de su día (C8-B, D2): la anterior queda «reprogramada» y no cuenta como inasistencia. Con la cita
// reabierta de abajo, el horario del jueves 17/12 a las 13:30 queda lleno (citas_por_horario = 2, decisión del 19/12/2026)
const reprograma = persona('reprograma-cita', { nombre: 'Hilario', primer: 'Supuesto', segundo: 'Reprograma', sexo: 'H' });
alta(reprograma, '2026-11-30');
const sReprograma = solicitud('reprograma-cita', reprograma, 'poda', 'nueva', { fecha: '2026-11-30' });
enviar(sReprograma, '2026-11-30');
validar(sReprograma, '2026-12-03', '2026-12-11');
en('2026-12-08', '11:00');
como(COTEJO, 'personal', 'revision_cotejo');
conMotivo('Avisó por teléfono que el viernes 11 tiene trabajo en campo.', 'soporte');
emitir(`UPDATE apd.solicitud SET cita_en = '2026-12-17 13:30:00-06' WHERE id = ${q(sReprograma.id)}`);
sinMotivo();

// Concluida por inasistencias que en realidad fue un error de quien atendió: la Dirección la reabre dentro de los 10 días
// hábiles, con motivo, y le da una cita nueva (C8-C, D3). La última inasistencia deja de contar
const reabierta = persona('reabierta', { nombre: 'Inés', primer: 'Supuesto', segundo: 'Reabre', sexo: 'M' });
alta(reabierta, '2026-11-13');
const sReabierta = solicitud('reabierta', reabierta, 'poda', 'nueva', { fecha: '2026-11-13' });
enviar(sReabierta, '2026-11-13');
validar(sReabierta, '2026-11-17', '2026-11-23');
citaResultado(sReabierta, '2026-11-23', '14:00', 'no_se_presento');
otraCita(sReabierta, '2026-11-24', '2026-11-30');
citaResultado(sReabierta, '2026-11-30', '14:00', 'no_se_presento');
en('2026-12-04', '10:00');
como(DIRECTIVO, 'personal', 'directivo');
conMotivo('Sí se presentó el 30/11: quien atendió registró la inasistencia en la solicitud de otra persona.', 'error_personal');
emitir(`UPDATE apd.solicitud SET estado = 'validada_en_linea', cita_en = '2026-12-17 13:30:00-06' WHERE id = ${q(sReabierta.id)}`);
sinMotivo();

// «No es la persona» en el cotejo documental: la solicitud se concluye (art. 36) y la cuenta queda bloqueada (C8-D, D4)
const suplantada = persona('no-es-la-persona', { nombre: 'Julián', primer: 'Supuesto', segundo: 'Bloqueo', sexo: 'H' });
alta(suplantada, '2026-11-24');
const sSuplantada = solicitud('no-es-la-persona', suplantada, 'poda', 'nueva', { fecha: '2026-11-24' });
enviar(sSuplantada, '2026-11-24');
validar(sSuplantada, '2026-11-26', '2026-12-02');
citaResultado(sSuplantada, '2026-12-02', '10:20', 'no_es_la_persona', 'La fotografía de la identificación y la de la cuenta no son de quien se presentó.');

// Otra, ya aclarada: la Dirección desbloqueó la cuenta con motivo (C8-D, D4); la solicitud sigue concluida
const desbloqueada = persona('desbloqueada', { nombre: 'Leticia', primer: 'Supuesto', segundo: 'Desbloqueo', sexo: 'M' });
alta(desbloqueada, '2026-11-19');
const sDesbloqueada = solicitud('desbloqueada', desbloqueada, 'poda', 'nueva', { fecha: '2026-11-19' });
enviar(sDesbloqueada, '2026-11-19');
validar(sDesbloqueada, '2026-11-20', '2026-11-25');
citaResultado(sDesbloqueada, '2026-11-25', '10:20', 'no_es_la_persona', 'Se presentó su hermana con la identificación de la titular.');
en('2026-12-03', '13:00');
como(DIRECTIVO, 'personal', 'directivo');
conMotivo('Se presentó en la Dirección con su identificación original; puede iniciar una solicitud nueva.');
emitir(`UPDATE apd.solicitante SET bloqueo_motivo = NULL, estado = 'activa' WHERE id = ${q(desbloqueada.id)}`);
sinMotivo();

// En su cita de cotejo documental: el personal corrige un apellido mal escrito («Corregir un dato», D1-D2) y, como trae su
// constancia, cambia la factura de público en general a su nombre (factura en la cita, 20/12/2026). Queda por facturar
const corrige = persona('corrige-y-factura', { nombre: 'Mauricio', primer: 'Supuesto', segundo: 'Prueva', sexo: 'H' });
alta(corrige, '2026-11-25');
const sCorrige = solicitud('corrige-y-factura', corrige, 'poda', 'nueva', { fecha: '2026-11-25', sinDatosFiscales: true });
enviar(sCorrige, '2026-11-25');
validar(sCorrige, '2026-11-27', '2026-12-08');
en('2026-12-08', '10:10');
como(COTEJO, 'personal', 'revision_cotejo');
conMotivo('El segundo apellido se escribe con «b», como en su identificación.', 'cita');
emitir(`UPDATE apd.solicitante SET segundo_apellido = 'Prueba' WHERE id = ${q(corrige.id)}`);
sinMotivo();
corrige.segundo = 'Prueba';
conMotivo('Trajo a su cita su constancia de situación fiscal y pidió su factura a su nombre.', 'cita');
emitir(`UPDATE apd.solicitud SET factura_con_datos = true WHERE id = ${q(sCorrige.id)}`);
sinMotivo();
emitir(`INSERT INTO apd.documento (id, solicitud_id, requisito, archivo_clave, nombre_original, tipo_mime, tamano_bytes, sha256)
  VALUES (${q(uuid(`csf-cita:${sCorrige.id}`))}, ${q(sCorrige.id)}, 'constancia_situacion_fiscal', ${q(`ficticio/${sCorrige.id}/constancia-en-cita.pdf`)}, 'constancia.pdf', 'application/pdf', 96512,
    encode(sha256(convert_to(${q(sCorrige.id + 'csf-cita')}, 'UTF8')), 'hex'))`);
sCorrige.conDatos = true;
cotejar(sCorrige, '2026-12-08');

// Grupo propio de una institución de gobierno, completo y por confirmar (APD-G-2026-005): le toca a Capacitación asignar a
// la persona instructora y confirmarlo, a más tardar siete días antes
const g5 = [sPorConfirmar, ...['g5-1', 'g5-2', 'g5-3', 'g5-4'].map(personaEnergia)];
grupo('g5', 'poda', 'nueva', '2026-11-20', { org: 'energia', personas: g5, inicio: '2026-12-21' });

// El curso del caso «aprobó», cerrado (APD-G-2026-006)
const G6 = grupo('g6', 'poda', 'nueva', '2026-11-20', { personas: g6, inicio: '2026-11-30' });
programar(G6, '2026-11-23');
estadoGrupo(G6, '2026-11-30', 'en_curso');
['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'].forEach((f, i) => asistencia(g6, i + 1, f));
function avanzarGrupos(fecha) {
  en(fecha, '00:10');
  como('tarea-diaria', 'sistema');
  emitir('SELECT apd.avanzar_grupos()');
}

// Cuatro personas más en espera del curso de dictaminador, nueva: con las dos de arriba ya alcanza para armar un grupo
for (let i = 0; i < 4; i++) {
  const p = persona('dict-espera-' + i);
  altaMigrada(p);
  cadenaPoda(p, '2026-05-10');
  activar(p, '2026-11-05');
  const s = solicitud('dict-espera-' + i, p, 'dictaminador', 'nueva', { fecha: '2026-11-09', nivel: 'tecnica', anios: 6 });
  hastaLista(s, { envio: '2026-11-09', validacion: '2026-11-12', cita: '2026-11-18' });
}

// Renovaciones de poda ya emitidas, de un grupo cerrado (APD-G-2026-007): la vigencia nueva empieza al día siguiente del
// vencimiento anterior si se emite a tiempo, y el día de la emisión si la anterior ya venció (decisión de Liber del
// 26/12/2026). Van al final para no mover los datos de los demás; «Supuesto» las ordena después de todas por CURP
const g7 = [
  ['Rogelio', 'Renueva', 'H', '2026-01-20'],    // vence el 19/01/2027: renovada a tiempo, con su credencial
  ['Silvia', 'Renueva', 'M', '2026-01-31'],     // vence el 30/01/2027: renovada a tiempo, credencial por recoger
  ['Tomás', 'Vencido', 'H', '2025-11-16'],      // venció el 15/11/2026, antes de la emisión: cuenta desde la emisión
  ['Úrsula', 'Renueva', 'M', '2026-01-10'],
  ['Virgilio', 'Renueva', 'H', '2026-01-12']
].map(([nombre, segundo, sexo, emitida], i) => {
  const p = persona('renovada-' + i, { nombre, primer: 'Supuesto', segundo, sexo });
  altaMigrada(p);
  const anterior = migrar(p, 'poda', emitida);
  const s = solicitud('renovada-' + i, p, 'poda', 'renovacion', { fecha: '2026-11-03', anterior });
  hastaLista(s, { envio: '2026-11-03', validacion: '2026-11-05', cita: '2026-11-10' });
  return s;
});
const G7 = grupo('g7', 'poda', 'renovacion', '2026-11-11', { personas: g7, inicio: '2026-11-20' });
programar(G7, '2026-11-12');
estadoGrupo(G7, '2026-11-20', 'en_curso');
asistencia(g7, 1, '2026-11-20');
g7.forEach((s7) => examen(s7, '2026-11-20', 9));
avanzarGrupos('2026-11-21');
[0, 2, 3, 4].forEach((i) => entregar(g7[i], '2026-12-01'));

// El examen del caso «aprobó» (APD-G-2026-006): va después del de las renovadas para que los números de acreditación sigan el
// orden de las fechas. Con el examen de las cinco personas, el sistema cerró el grupo solo al día siguiente (P124; decisión de
// Liber del 22/12/2026). La cuarta es de una alcaldía que paga en parcialidades: aprobó y espera a que liquide (D8, 13/12/2026)
g6.forEach((s6, i) => examen(s6, '2026-12-04', i === 4 ? 6.5 : 8.5));
avanzarGrupos('2026-12-05');

// Falla del sistema de ayer (P277): amplía un día hábil a quien vencía ese día
en('2026-12-08', '18:30');
como('administracion.prueba', 'personal', 'administracion');
emitir(`INSERT INTO apd.falla_sistema (fecha, motivo) VALUES ('2026-12-08', 'Sin servicio de las 14:00 a las 18:00.')`);

// Personal de la Secretaría con la reducción de su cuota (Liber, 29/12/2026): una por revisar, donde se pregunta si la tiene
// autorizada, y una con su cita y su monto ya reducido
const reduccionRevisar = persona('reduccion-revisar', { nombre: 'Ximena', primer: 'Supuesto', segundo: 'Descuento', sexo: 'M' });
alta(reduccionRevisar, '2026-12-08');
const sReduccionRevisar = solicitud('reduccion-revisar', reduccionRevisar, 'poda', 'nueva', { fecha: '2026-12-08', org: 'uni' });
enviar(sReduccionRevisar, '2026-12-08', '15:00');
const reduccionCita = persona('reduccion-cita', { nombre: 'Yadira', primer: 'Supuesto', segundo: 'Descuento', sexo: 'M' });
alta(reduccionCita, '2026-12-02');
const sReduccionCita = solicitud('reduccion-cita', reduccionCita, 'poda', 'nueva', { fecha: '2026-12-02', org: 'uni' });
enviar(sReduccionCita, '2026-12-02');
validar(sReduccionCita, '2026-12-04', '2026-12-21', { reduccion: true });

en(CORTE, '20:00');
emitir(`SELECT set_config('apd.ahora_simulado', '', false)`);

process.stdout.write(sql.join('\n') + '\n');

// Actualización de costo (ficticia) en la fecha de corte: la poda nueva sube. Quien ya tiene cita conserva el
// monto que se le indicó; quien se valide desde hoy recibe el nuevo.
costo('poda', 'nueva', 1250, CORTE);
