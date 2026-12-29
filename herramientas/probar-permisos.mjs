// QUIÉN PUEDE QUÉ EN LA BASE: cada escritura del trámite, con cada perfil, contra la tabla que está aquí abajo.
// Todas corren COMO apd_api, la cuenta del servicio, y cada una en su propia transacción que se deshace. Falla si algo que
// no debía pasar pasa, si algo permitido se rechaza, o si una tabla que apd_api puede escribir no tiene su renglón: así
// una tabla o un permiso nuevo no entra sin decir quién lo usa (auditoría del 29/12/2026, A1-02).
//
// Uso: node herramientas/probar-permisos.mjs <base>   (con PGHOST, PGPORT y PGUSER de administración)

import { spawnSync } from 'node:child_process';
import { cfdiFicticio } from './cfdi-ficticio.mjs';

const base = process.argv[2];
if (!base || !base.includes('prueba')) {
  console.error('Uso: node herramientas/probar-permisos.mjs <base_de_prueba>');
  process.exit(2);
}
const lit = (v) => `'${String(v).replace(/'/g, "''")}'`;
const AHORA = '2026-12-09 11:00';

// ── Quién escribe ──
const PERSONAL = ['revision_cotejo', 'capacitacion', 'instructor', 'facturacion', 'emision', 'consulta', 'directivo', 'administracion'];
const ATIENDE = ['revision_cotejo', 'administracion'];
const DIRECCION = ['directivo', 'administracion'];
const ADMIN = ['administracion'];
const NADIE = [];
const contexto = (c) => `SELECT ${Object.entries({ usuario: '', usuario_tipo: '', perfil: '', solicitante_id: '', motivo: 'Motivo de la prueba automática', fundamento: 'Acuerdo de prueba, Gaceta Oficial',
  pedida_en: 'cita', identidad_revisada: 'si', ...c }).map(([k, v]) => `set_config('apd.${k}', ${k === 'solicitante_id' && v ? `${v}::text` : lit(v)}, true)`).join(', ')};`;
const contextos = (persona) => [
  ...PERSONAL.map((p) => [p, contexto({ usuario: 'cuenta.prueba', usuario_tipo: 'personal', perfil: p })]),
  ['personal sin perfil', contexto({ usuario: 'cuenta.prueba', usuario_tipo: 'personal' })],
  ['perfil desconocido', contexto({ usuario: 'cuenta.prueba', usuario_tipo: 'personal', perfil: 'otro' })],
  ['personal sin cuenta', contexto({ usuario_tipo: 'personal', perfil: 'administracion' })],
  ['la persona', contexto({ usuario: 'persona@ejemplo.local', usuario_tipo: 'solicitante', solicitante_id: persona })],
  ['otra persona', contexto({ usuario: 'otra@ejemplo.local', usuario_tipo: 'solicitante', solicitante_id: `(SELECT id FROM apd.solicitante WHERE id <> ${persona} ORDER BY curp LIMIT 1)` })],
  ['persona sin identificar', contexto({ usuario: 'persona@ejemplo.local', usuario_tipo: 'solicitante' })],
  ['sistema', contexto({ usuario: 'tarea', usuario_tipo: 'sistema' })],
  ['tipo desconocido', contexto({ usuario: 'cuenta.prueba', usuario_tipo: 'otro', perfil: 'administracion' })],
  ['sin contexto', contexto({})]
];

// ── Sobre qué ──
const SOL = (donde) => `(SELECT id FROM apd.solicitud WHERE ${donde} ORDER BY folio LIMIT 1)`;
const DE = (sol) => `(SELECT solicitante_id FROM apd.solicitud WHERE id = ${sol})`;
const BORRADOR = SOL("estado = 'borrador'");
const ENVIADA = SOL("estado = 'enviada' AND tipo_acreditacion = 'poda'");
const CITA = SOL("estado = 'validada_en_linea' AND enviada_en >= '2026-12-01'");
const POR_FACTURAR = SOL("estado = 'lista_para_curso' AND factura_id IS NULL");
const EN_CURSO = SOL("folio = 'APD-S-2026-00021'");
const INS21 = `(SELECT id FROM apd.inscripcion WHERE solicitud_id = ${EN_CURSO} AND activa)`;
const EN_INTEGRACION = "(SELECT id FROM apd.grupo WHERE folio = 'APD-G-2026-004')";
const INS_INTEGRACION = `(SELECT id FROM apd.inscripcion WHERE grupo_id = ${EN_INTEGRACION} AND activa ORDER BY id LIMIT 1)`;
const RECHAZADA = SOL("folio = 'APD-S-2026-00049'");
const ACTIVA = "(SELECT id FROM apd.solicitante s WHERE estado = 'activa' AND NOT EXISTS (SELECT 1 FROM apd.solicitud x WHERE x.solicitante_id = s.id) ORDER BY curp LIMIT 1)";
const PRIMERA = "(SELECT id FROM apd.solicitante s WHERE estado = 'activa' AND NOT EXISTS (SELECT 1 FROM apd.acreditacion a WHERE a.solicitante_id = s.id) AND NOT EXISTS (SELECT 1 FROM apd.solicitud x WHERE x.solicitante_id = s.id AND x.estado NOT IN ('cancelada', 'concluida_sin_atender', 'rechazada')) ORDER BY curp LIMIT 1)";
const BLOQUEADA = "(SELECT id FROM apd.solicitante WHERE bloqueo_motivo IS NOT NULL ORDER BY curp LIMIT 1)";
const FOTO = "(SELECT id FROM apd.fotografia WHERE vigente AND estado = 'pendiente' ORDER BY id LIMIT 1)";
const DE_FOTO = `(SELECT solicitante_id FROM apd.fotografia WHERE id = ${FOTO})`;
const ACRED = (donde) => `(SELECT id FROM apd.acreditacion a WHERE ${donde} ORDER BY numero LIMIT 1)`;
const DE_ACRED = (a) => `(SELECT solicitante_id FROM apd.acreditacion WHERE id = ${a})`;
const VIGENTE = ACRED("numero = 'PD-2026-K100'");
const ENTREGADA = ACRED("origen = 'sistema' AND entregada_en IS NOT NULL AND cancelada_en IS NULL AND vence_en > '2027-01-01' AND NOT EXISTS (SELECT 1 FROM apd.reposicion r WHERE r.acreditacion_id = a.id)");
const REPOS = "(SELECT id FROM apd.reposicion WHERE estado = 'solicitada' ORDER BY id LIMIT 1)";
const DE_REPOS = `(SELECT a.solicitante_id FROM apd.reposicion r JOIN apd.acreditacion a ON a.id = r.acreditacion_id WHERE r.id = ${REPOS})`;
const H = `repeat('a', 64)`;
const CURSO = "tipo_acreditacion = 'poda' AND modalidad = 'nueva'";
const FACTURA = `INSERT INTO apd.factura (id, xml, xml_nombre_original) VALUES ('00000000-0000-4000-f000-0000000000f1', ${lit(cfdiFicticio({ folio: 'AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE', rfcReceptor: 'XAXX010101000', nombre: 'PUBLICO EN GENERAL', total: '9999.00' }))}::xml, 'factura.xml');`;
const documento = (sol, requisito) => `INSERT INTO apd.documento (solicitud_id, requisito, archivo_clave, nombre_original, tipo_mime, tamano_bytes, sha256) VALUES (${sol}, '${requisito}', 'prueba/' || gen_random_uuid(), 'x.pdf', 'application/pdf', 1000, ${H});`;
const COMO_ADMIN = contexto({ usuario: 'cuenta.prueba', usuario_tipo: 'personal', perfil: 'administracion' });

// [tabla:operación, qué, quién puede, la persona dueña, la escritura, { antes: preparación como administración, fecha }]
const LA = 'la persona', ANTES_DE_ENTRAR = ['la persona', 'sistema', 'sin contexto'];
const acciones = [
  ['solicitante:insert', 'Crear una cuenta', [...ANTES_DE_ENTRAR, 'otra persona', 'persona sin identificar'], ACTIVA,
    `INSERT INTO apd.solicitante (curp, nombre, primer_apellido, correo, telefono, contrasena_hash) VALUES ('CURP_NUEVA', 'Caso', 'Supuesto', 'caso@ejemplo.local', '0000000098', 'x');`],
  ['solicitante:update', 'Cambiar la contraseña', ANTES_DE_ENTRAR, ACTIVA, `UPDATE apd.solicitante SET contrasena_hash = 'y' WHERE id = ${ACTIVA};`],
  ['solicitante:update', 'Cambiar el correo', [LA, 'sistema', ...ATIENDE], ACTIVA, `UPDATE apd.solicitante SET correo = 'cambio@ejemplo.local' WHERE id = ${ACTIVA};`],
  ['solicitante:update', 'Cambiar el teléfono', [LA, 'sistema'], ACTIVA, `UPDATE apd.solicitante SET telefono = '0000000097' WHERE id = ${ACTIVA};`],
  ['solicitante:update', 'Corregir el nombre', ATIENDE, ACTIVA, `UPDATE apd.solicitante SET nombre = 'OTRO' WHERE id = ${ACTIVA};`],
  ['solicitante:update', 'Quitar el bloqueo por identidad', DIRECCION, BLOQUEADA, `UPDATE apd.solicitante SET estado = 'activa', bloqueo_motivo = NULL WHERE id = ${BLOQUEADA};`],
  ['sesion_solicitante:insert', 'Abrir la sesión de una cuenta', ANTES_DE_ENTRAR, ACTIVA, `INSERT INTO apd.sesion_solicitante (solicitante_id, testigo_sha256, vence_en) VALUES (${ACTIVA}, ${H}, now() + interval '1 hour');`],
  ['fotografia:insert', 'Cambiar la fotografía', [LA, 'sistema', ...ATIENDE], DE_FOTO, `INSERT INTO apd.fotografia (solicitante_id, archivo_clave, tipo_mime, tamano_bytes, sha256) VALUES (${DE_FOTO}, 'prueba/f', 'image/jpeg', 1000, ${H});`],
  ['fotografia:update', 'Confirmar la fotografía', ATIENDE, DE_FOTO, `UPDATE apd.fotografia SET estado = 'confirmada' WHERE id = ${FOTO};`],
  ['fotografia:update', 'Quitar la fotografía vigente', NADIE, DE_FOTO, `UPDATE apd.fotografia SET vigente = false WHERE id = ${FOTO};`],
  ['solicitud:insert', 'Iniciar una solicitud', [LA], PRIMERA, `INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad) VALUES (${PRIMERA}, 'poda', 'nueva');`],
  ['solicitud:update', 'Llenar un borrador', [LA], DE(BORRADOR), `UPDATE apd.solicitud SET nivel_estudios = 'secundaria' WHERE id = ${BORRADOR};`],
  ['documento:insert', 'Cargar un documento en línea', [LA], DE(BORRADOR), documento(BORRADOR, 'identificacion_oficial')],
  ['documento:update', 'Aceptar un documento', ATIENDE, DE(ENVIADA), `UPDATE apd.documento SET estado = 'aceptado', revisado_por = 'x' WHERE id = (SELECT id FROM apd.documento WHERE solicitud_id = ${ENVIADA} AND vigente AND estado = 'pendiente' ORDER BY requisito LIMIT 1);`],
  ['revision:insert', 'Registrar la revisión', ATIENDE, DE(ENVIADA), `INSERT INTO apd.revision (solicitud_id, resultado, observacion_general, revisor) VALUES (${ENVIADA}, 'con_observaciones', 'Prueba', 'x');`],
  ['solicitud:update', 'Reprogramar la cita', [...ATIENDE, 'directivo'], DE(CITA), `UPDATE apd.solicitud SET cita_en = '2026-12-21 10:30-06' WHERE id = ${CITA};`],
  ['cita:update', 'Registrar qué pasó en la cita', ATIENDE, DE(CITA), `UPDATE apd.cita SET resultado = 'no_se_presento' WHERE solicitud_id = ${CITA} AND resultado = 'pendiente';`, { fecha: '2026-12-15 10:30' }],
  ['cita:insert', 'Dar una cita aparte de la solicitud', NADIE, DE(ENVIADA), `INSERT INTO apd.cita (solicitud_id, programada_en) VALUES (${ENVIADA}, '2026-12-16 10:30-06');`],
  ['solicitud:update', 'Cancelar una solicitud en revisión', [LA, 'directivo', ...ATIENDE], DE(ENVIADA), `UPDATE apd.solicitud SET estado = 'cancelada', motivo_cierre = 'Prueba' WHERE id = ${ENVIADA};`],
  ['solicitud:update', 'Reabrir una solicitud cerrada', DIRECCION, DE(RECHAZADA), `UPDATE apd.solicitud SET estado = 'enviada' WHERE id = ${RECHAZADA};`],
  ['factura:insert', 'Cargar una factura', ['facturacion', ...ATIENDE], ACTIVA, FACTURA],
  ['solicitud:update', 'Ligar la factura a una solicitud', ['facturacion', 'administracion'], DE(POR_FACTURAR), `UPDATE apd.solicitud SET factura_id = '00000000-0000-4000-f000-0000000000f1' WHERE id = ${POR_FACTURAR};`, { antes: FACTURA }],
  ['grupo:insert', 'Armar un grupo', ATIENDE, ACTIVA, `INSERT INTO apd.grupo (tipo_acreditacion, modalidad, integracion, hora_entrada) VALUES ('dictaminador', 'renovacion', 'combinado', '09:00');`],
  ['grupo:update', 'Asignar a la persona instructora', ['capacitacion', 'administracion'], ACTIVA, `UPDATE apd.grupo SET instructor = 'otra.cuenta' WHERE id = ${EN_INTEGRACION};`],
  ['inscripcion:insert', 'Inscribir en un grupo', ATIENDE, ACTIVA, `INSERT INTO apd.inscripcion (solicitud_id, grupo_id) SELECT b.solicitud_id, g.id FROM apd.bandeja_demanda b, apd.grupo g WHERE g.id = ${EN_INTEGRACION} AND b.tipo_acreditacion = g.tipo_acreditacion AND b.modalidad = g.modalidad ORDER BY b.folio LIMIT 1;`],
  ['inscripcion:update', 'Dar de baja del grupo', ATIENDE, ACTIVA, `UPDATE apd.inscripcion SET activa = false, motivo_baja = 'Prueba' WHERE id = ${INS_INTEGRACION};`],
  ['asistencia:insert', 'Pasar lista', ADMIN, DE(EN_CURSO), `INSERT INTO apd.asistencia (inscripcion_id, dia, asistio, capturada_por) VALUES (${INS21}, 3, true, 'x');`],
  ['asistencia:update', 'Corregir el pase de lista', ADMIN, DE(EN_CURSO), `UPDATE apd.asistencia SET asistio = NOT asistio WHERE inscripcion_id = ${INS21} AND dia = 1;`],
  ['asistencia:delete', 'Deshacer el pase de lista del día del examen', ADMIN, DE(EN_CURSO), `DELETE FROM apd.asistencia WHERE inscripcion_id = ${INS21} AND dia = 5;`,
    { fecha: '2026-12-11 10:00', antes: `INSERT INTO apd.asistencia (inscripcion_id, dia, asistio, capturada_por) SELECT ${INS21}, d, true, 'x' FROM generate_series(3, 5) d;` }],
  ['examen:insert', 'Registrar una calificación', [...ADMIN, 'sistema'], DE(EN_CURSO), `INSERT INTO apd.examen (inscripcion_id, presentado_en, calificacion, capturado_por, origen) VALUES (${INS21}, '2026-12-11', 9, 'x', CASE apd.contexto('usuario_tipo') WHEN 'sistema' THEN 'examen_web' ELSE 'captura' END);`,
    { fecha: '2026-12-11 19:00', antes: `INSERT INTO apd.asistencia (inscripcion_id, dia, asistio, capturada_por) SELECT ${INS21}, d, true, 'x' FROM generate_series(3, 5) d;` }],
  ['acreditacion:insert', 'Emitir a mano una acreditación', ATIENDE, DE(SOL("estado = 'aprobada'")), `INSERT INTO apd.acreditacion (solicitante_id, tipo_acreditacion, solicitud_id) SELECT solicitante_id, tipo_acreditacion, id FROM apd.solicitud WHERE id = ${SOL("estado = 'aprobada'")};`],
  ['acreditacion:update', 'Cancelar una acreditación', DIRECCION, DE_ACRED(VIGENTE), `UPDATE apd.acreditacion SET cancelacion_motivo = 'Motivo de la prueba', cancelacion_fundamento = 'Fundamento de la prueba' WHERE id = ${VIGENTE};`],
  ['reposicion:insert', 'Pedir la reposición de una credencial', [LA], DE_ACRED(ENTREGADA), `INSERT INTO apd.reposicion (acreditacion_id, motivo) VALUES (${ENTREGADA}, 'deterioro');`],
  ['reposicion:update', 'Aceptar el acta de una reposición', ATIENDE, DE_REPOS, `UPDATE apd.reposicion SET estado = 'acta_aceptada' WHERE id = ${REPOS};`],
  ['material_estudio:insert', 'Agregar material de estudio', ['capacitacion', 'administracion'], ACTIVA, `INSERT INTO apd.material_estudio (clave, titulo, descripcion, edicion, archivo_clave, nombre_archivo, tipo_mime, tamano_bytes, sha256, paginas) VALUES ('prueba', 'Prueba', 'Para la prueba.', '2026', 'prueba/m', 'm.pdf', 'application/pdf', 1000, ${H}, 1);`],
  ['parametro:update', 'Cambiar un horario del curso', ['capacitacion', 'administracion'], ACTIVA, "UPDATE apd.parametro SET valor = '15:30' WHERE clave = 'curso_hora_salida';"],
  ['parametro:update', 'Cambiar un plazo de los lineamientos', ADMIN, ACTIVA, "UPDATE apd.parametro SET valor = '5' WHERE clave = 'dias_habiles_reabrir';"],
  ['parametro:update', 'Cambiar qué perfiles atienden', NADIE, ACTIVA, "UPDATE apd.parametro SET valor = 'consulta' WHERE clave = 'perfiles_atienden';"],
  ['curso:update', 'Cambiar la calificación mínima', ADMIN, ACTIVA, `UPDATE apd.curso SET calificacion_minima = 6 WHERE ${CURSO};`],
  ['curso:update', 'Cambiar la asistencia mínima', ADMIN, ACTIVA, `UPDATE apd.curso SET dias_minimos_asistencia = 3 WHERE ${CURSO};`],
  ['curso:update', 'Cambiar el costo del curso', ADMIN, ACTIVA, `UPDATE apd.curso SET pago_monto = 1 WHERE ${CURSO};`],
  ['curso:update', 'Cerrar un curso', ADMIN, ACTIVA, `UPDATE apd.curso SET activo = false WHERE ${CURSO};`],
  ['cuota:update', 'Cambiar la cuota de la reposición', ADMIN, ACTIVA, 'UPDATE apd.cuota SET monto = 1;'],
  ['reduccion_cuota:insert', 'Registrar la reducción de la cuota de un año', ADMIN, ACTIVA, "INSERT INTO apd.reduccion_cuota (porcentaje, vigente_desde, vigente_hasta, oficio) VALUES (50, '2027-01-01', '2027-12-31', 'Oficio de prueba');"],
  ['reduccion_cuota:update', 'Corregir la reducción de la cuota', ADMIN, ACTIVA, "UPDATE apd.reduccion_cuota SET porcentaje = 40 WHERE anio = 2027;",
    { antes: "INSERT INTO apd.reduccion_cuota (porcentaje, vigente_desde, vigente_hasta, oficio) VALUES (50, '2027-01-01', '2027-12-31', 'Oficio de prueba');" }],
  ['solicitud:update', 'Marcar que la persona tiene autorizada la reducción', ATIENDE, DE(ENVIADA), `UPDATE apd.solicitud SET reduccion_autorizada = true WHERE id = ${ENVIADA};`],
  ['requisito:insert', 'Agregar un requisito', ADMIN, ACTIVA, `INSERT INTO apd.requisito (clave, nombre, forma, momento) VALUES ('prueba', 'Prueba', 'documento', 'en_linea');`],
  ['requisito:update', 'Cambiar un requisito', ADMIN, ACTIVA, "UPDATE apd.requisito SET descripcion = 'Otra' WHERE clave = 'identificacion_oficial';"],
  ['requisito_curso:insert', 'Pedir un requisito en un curso', ADMIN, ACTIVA, `INSERT INTO apd.requisito_curso (tipo_acreditacion, modalidad, requisito, orden, obligatorio) SELECT 'poda', 'nueva', clave, 90, false FROM apd.requisito r WHERE NOT EXISTS (SELECT 1 FROM apd.requisito_curso c WHERE c.${CURSO.replace(' AND ', ' AND c.')} AND c.requisito = r.clave) ORDER BY clave LIMIT 1;`],
  ['requisito_curso:update', 'Hacer opcional un requisito', ADMIN, ACTIVA, `UPDATE apd.requisito_curso SET obligatorio = NOT obligatorio WHERE ${CURSO} AND requisito = 'comprobante_domicilio';`],
  ['requisito_curso:delete', 'Quitar un requisito de un curso', ADMIN, ACTIVA, `DELETE FROM apd.requisito_curso WHERE ${CURSO} AND requisito = 'comprobante_domicilio';`],
  ['organizacion:insert', 'Escribir una empresa que no está', [...PERSONAL, 'personal sin perfil', 'perfil desconocido', LA, 'otra persona', 'persona sin identificar', 'sistema'], ACTIVA, "INSERT INTO apd.organizacion (nombre, tipo) VALUES ('Empresa de la prueba', 'privada');"],
  ['organizacion:insert', 'Agregar una institución con clave', ADMIN, ACTIVA, "INSERT INTO apd.organizacion (nombre, tipo, clave) VALUES ('Institución de la prueba', 'privada', 'prueba');"],
  ['organizacion:update', 'Corregir el nombre de una empresa', ADMIN, ACTIVA, "UPDATE apd.organizacion SET nombre = 'Otra empresa' WHERE id = (SELECT id FROM apd.organizacion WHERE activa AND tipo = 'privada' ORDER BY nombre LIMIT 1);"],
  ['carrera:insert', 'Agregar una carrera ya clasificada', ADMIN, ACTIVA, "INSERT INTO apd.carrera (nombre, grupo) VALUES ('Carrera de la prueba', 'afin');"],
  ['carrera:update', 'Clasificar una carrera', ATIENDE, ACTIVA, "UPDATE apd.carrera SET grupo = 'afin' WHERE nombre = 'Ingeniería Ambiental';"],
  ['dia_inhabil:insert', 'Declarar un día inhábil', ADMIN, ACTIVA, "INSERT INTO apd.dia_inhabil (fecha, motivo) VALUES ('2027-01-12', 'Prueba');"],
  ['falla_sistema:insert', 'Registrar una falla del sistema', ADMIN, ACTIVA, "INSERT INTO apd.falla_sistema (fecha, motivo) VALUES ('2026-12-09', 'Prueba');"]
];
// Lo que apd_api puede hacer y no lleva renglón propio, con su porqué
const SIN_RENGLON = {
  'sesion_solicitante:update': 'cerrar una sesión: probar-reglas',
  'sesion_solicitante:delete': 'la limpieza de sesiones vencidas: probar-reglas',
  'fotografia:delete': 'la limpieza de fotografías sustituidas: probar-reglas',
  'examen:update': 'el recálculo: probar-reglas',
  'material_estudio:update': 'retirar un material: probar-reglas',
  'dia_inhabil:update': 'corregir el motivo de un día inhábil: probar-reglas'
};

const psql = (entrada, usuario) => spawnSync('psql', ['-X', '-q', '-At', '-F', '\t', '-v', 'ON_ERROR_STOP=1', ...(usuario ? ['-U', usuario] : []), '-d', base], { input: entrada, encoding: 'utf8', maxBuffer: 1 << 28 });
const curp = psql("SELECT c FROM (SELECT 'SUEX800101HNESPJ0' || g AS c FROM generate_series(0, 9) g) t WHERE apd.curp_valida(c);").stdout.trim();

// Cada caso: la preparación como administración, el contexto y la escritura, que deja escrito qué pasó
const casos = acciones.flatMap(([llave, que, quien, persona, sql, { antes = '', fecha = AHORA } = {}]) =>
  contextos(persona).map(([nombre, ctx]) => ({ llave, que, nombre, puede: quien.includes(nombre), guion: `
BEGIN;
SELECT set_config('apd.ahora_simulado', '${fecha}:00-06', true);
${antes ? `${COMO_ADMIN}\n${antes}` : ''}
${ctx}
DO $caso$ DECLARE n bigint; pista text; BEGIN
  ${sql.replace('CURP_NUEVA', curp)}
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM set_config('prueba.salida', CASE WHEN n > 0 THEN 'sí' ELSE 'nada' END, true);
EXCEPTION WHEN OTHERS THEN
  GET STACKED DIAGNOSTICS pista = PG_EXCEPTION_HINT;
  PERFORM set_config('prueba.salida', CASE WHEN pista LIKE 'apd:%' OR SQLSTATE = '42501' THEN 'no' ELSE 'error ' || SQLSTATE || ' ' || SQLERRM END || ' ' || coalesce(pista, ''), true);
END $caso$;
SELECT '@@', current_setting('prueba.salida');
ROLLBACK;` })));
const r = psql(casos.map((c) => c.guion).join('\n'), 'apd_api');
if (r.status) { console.error(r.stderr.slice(0, 2000)); process.exit(1); }
const salidas = r.stdout.split('\n').filter((l) => l.startsWith('@@\t')).map((l) => l.slice(3));
if (salidas.length !== casos.length) { console.error(`Se esperaban ${casos.length} respuestas y hubo ${salidas.length}`); process.exit(1); }

let fallas = 0;
casos.forEach((c, i) => {
  const paso = salidas[i] === 'sí';
  if (paso === c.puede && (paso || salidas[i].startsWith('no'))) return;
  fallas++;
  console.log(`FALLA ${c.que} (${c.llave}), «${c.nombre}»: ${c.puede ? 'debía pasar' : 'debía rechazarse'} y la base respondió: ${salidas[i]}`);
});

// Toda escritura que apd_api tiene concedida, con su renglón
const concedidas = psql(`SELECT c.relname || ':' || lower(p.op) FROM pg_class c, (VALUES ('INSERT'), ('UPDATE'), ('DELETE')) p (op)
  WHERE c.relnamespace = 'apd'::regnamespace AND c.relkind IN ('r', 'p')
    AND CASE p.op WHEN 'DELETE' THEN has_table_privilege('apd_api', c.oid, 'DELETE') ELSE has_any_column_privilege('apd_api', c.oid, p.op) END ORDER BY 1;`).stdout.trim().split('\n');
const conRenglon = new Set(acciones.map(([llave]) => llave));
const faltan = concedidas.filter((l) => !conRenglon.has(l) && !(l in SIN_RENGLON));
const sobran = [...conRenglon, ...Object.keys(SIN_RENGLON)].filter((l) => !concedidas.includes(l));
if (faltan.length) { fallas++; console.log(`FALLA Escrituras concedidas a apd_api sin renglón que diga quién las hace: ${faltan.join(', ')}`); }
if (sobran.length) { fallas++; console.log(`FALLA Renglones de escrituras que apd_api ya no tiene: ${sobran.join(', ')}`); }

console.log(`Permisos: ${acciones.length} escrituras × ${contextos(ACTIVA).length} contextos = ${casos.length} casos; ${fallas ? `${fallas} con falla` : 'todos como dice la tabla'}; ${concedidas.length} escrituras concedidas, todas con quién las hace${faltan.length ? ' menos las anotadas' : ''}.`);
process.exit(fallas ? 1 : 0);
