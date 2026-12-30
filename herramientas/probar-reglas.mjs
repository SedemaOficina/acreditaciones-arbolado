// PRUEBAS DE REGLAS Y PERMISOS de la base apd, sobre una base de pruebas ya cargada con los ficticios.
// Cada caso corre en su propia transacción que se deshace al final (ROLLBACK): ningún caso afecta a otro.
// Casi todos corren COMO apd_api, la cuenta del servicio: los huecos se esconden en el perfil de menos
// privilegios, no en el de administración (norma 7.5).
//
// Uso: node herramientas/probar-reglas.mjs <base>   (con PGHOST, PGPORT y PGUSER de administración)
//
// Un caso espera:
//   · 'ok'                    — corre sin error (las afirmaciones van con ASSERT dentro de un DO);
//   · { codigo: 'x' }         — una regla de la base, apd.error('x', …);
//   · { sqlstate: '42501' }   — un error de PostgreSQL: 42501 permiso, 23505 duplicado, 23514 restricción.

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { cfdiFicticio } from './cfdi-ficticio.mjs';

const base = process.argv[2];
if (!base || !base.includes('prueba')) {
  console.error('Uso: node herramientas/probar-reglas.mjs <base_de_prueba>');
  process.exit(2);
}

// Atajos de consulta: los casos buscan los datos por su situación, no por folio
const PERSONA_VIGENTE = `(SELECT solicitante_id FROM apd.acreditacion WHERE numero = 'PD-2026-K100')`;
const ACRED_POR_VENCER = `(SELECT id FROM apd.acreditacion WHERE numero = 'PD-2025-K101')`;
const ACRED_NO_RENOVABLE = `(SELECT id FROM apd.acreditacion WHERE numero = 'PD-2024-K105')`;
const PERSONA_NO_RENOVABLE = `(SELECT solicitante_id FROM apd.acreditacion WHERE numero = 'PD-2024-K105')`;
const DICT_SIN_PODA = `(SELECT id FROM apd.acreditacion WHERE numero = 'DT-2026-K107')`;
// El grupo en integración de los ficticios originales, por su folio: fijo aunque el caso le cambie la fecha o el estado
// (el de «grupo-por-confirmar», de una institución de gobierno, también está en integración)
const GRUPO_INTEGRACION = `(SELECT id FROM apd.grupo WHERE folio = 'APD-G-2026-004')`;
// El grupo de la alcaldía (APD-G-2026-003), en curso desde el lunes 12/10: hay otro en curso, el del caso «aprobó», sin concluir
const GRUPO_EN_CURSO = `(SELECT id FROM apd.grupo WHERE folio = 'APD-G-2026-003')`;
// Quién registra una calificación (24/12/2026) y la asistencia (26/12/2026): la administración (o la persona instructora del grupo), a mano, o el sistema
// de examen; después, el contexto vuelve al de los casos
const CALIFICA = `SELECT set_config('apd.perfil', 'administracion', true);`;
const VUELVE_A_ATENCION = `SELECT set_config('apd.perfil', 'revision_cotejo', true);`;
const CALIFICA_SISTEMA = `SELECT set_config('apd.usuario', 'sistema-examen', true), set_config('apd.usuario_tipo', 'sistema', true), set_config('apd.perfil', '', true);`;
const DEJA_DE_CALIFICAR = `SELECT set_config('apd.usuario', 'prueba.automatica', true), set_config('apd.usuario_tipo', 'personal', true), set_config('apd.perfil', 'revision_cotejo', true);`;
/* Dos calificaciones del examen en línea (7.0 y 6.9) el último día del grupo en curso, para el recálculo */
const EXAMEN_WEB = `
     ${CALIFICA} INSERT INTO apd.asistencia (inscripcion_id, dia, asistio, capturada_por)
     SELECT i.id, d, true, 'i' FROM apd.inscripcion i, generate_series(3, 5) d WHERE i.grupo_id = ${GRUPO_EN_CURSO} AND i.activa; ${VUELVE_A_ATENCION}
     CREATE TEMP TABLE dos AS SELECT i.id, row_number() OVER (ORDER BY i.id) AS n FROM apd.inscripcion i
      WHERE i.grupo_id = ${GRUPO_EN_CURSO} AND i.activa
        AND (SELECT count(*) FROM apd.asistencia a WHERE a.inscripcion_id = i.id AND a.asistio) = 5 LIMIT 2;
     ${CALIFICA_SISTEMA}
     INSERT INTO apd.examen (inscripcion_id, presentado_en, calificacion, capturado_por, origen)
     SELECT id, '2026-12-11', CASE n WHEN 1 THEN 7.0 ELSE 6.9 END, 'sistema-examen', 'examen_web' FROM dos;
     ${DEJA_DE_CALIFICAR}`;
const BORRADOR = `(SELECT id FROM apd.solicitud WHERE estado = 'borrador' LIMIT 1)`;
const ENVIADA = `(SELECT id FROM apd.solicitud WHERE estado = 'enviada' ORDER BY folio LIMIT 1)`;
const DICT_OBS = `(SELECT id FROM apd.solicitud WHERE estado = 'con_observaciones' AND tipo_acreditacion = 'dictaminador' ORDER BY folio LIMIT 1)`;
// Al corregir sólo cambia lo observado (Liber, 14/12/2026): los casos que corrigen los estudios de DICT_OBS parten de su
// comprobante de estudios observado, como en la revisión real (R53)
const ESTUDIOS_OBSERVADOS = `
     -- La preparación ocurre un minuto antes del caso: así su revisión no cuenta como la de la vuelta que el caso prueba
     SELECT set_config('apd.prueba_ahora_previo', apd.contexto('ahora_simulado'), true);
     SELECT set_config('apd.ahora_simulado', (apd.ahora() - interval '1 minute')::text, true);
     SELECT set_config('apd.usuario_tipo', 'solicitante', true),
            set_config('apd.solicitante_id', (SELECT solicitante_id::text FROM apd.solicitud WHERE folio = 'APD-S-2026-00019'), true);
     INSERT INTO apd.documento (solicitud_id, requisito, archivo_clave, nombre_original, tipo_mime, tamano_bytes, sha256)
     VALUES ((SELECT id FROM apd.solicitud WHERE folio = 'APD-S-2026-00019'), 'comprobantes_experiencia', 'prueba/' || gen_random_uuid(), 'x.pdf', 'application/pdf', 1000, repeat('b', 64));
     UPDATE apd.solicitud SET estado = 'enviada' WHERE folio = 'APD-S-2026-00019';
     SELECT set_config('apd.usuario_tipo', 'personal', true);
     UPDATE apd.documento SET estado = 'aceptado', revisado_por = 'prueba.automatica'
      WHERE solicitud_id = (SELECT id FROM apd.solicitud WHERE folio = 'APD-S-2026-00019') AND vigente AND requisito <> 'comprobante_estudios';
     UPDATE apd.documento SET estado = 'con_observacion', observacion = 'Prueba: el comprobante muestra otro grado.', revisado_por = 'prueba.automatica'
      WHERE solicitud_id = (SELECT id FROM apd.solicitud WHERE folio = 'APD-S-2026-00019') AND vigente AND requisito = 'comprobante_estudios';
     INSERT INTO apd.revision (solicitud_id, resultado, revisor)
     SELECT id, 'con_observaciones', 'prueba.automatica' FROM apd.solicitud WHERE folio = 'APD-S-2026-00019';
     SELECT set_config('apd.ahora_simulado', current_setting('apd.prueba_ahora_previo'), true);`;
const POR_CLASIFICAR = `(SELECT id FROM apd.solicitud WHERE estado = 'enviada' AND perfil_academico = 'por_clasificar' ORDER BY folio LIMIT 1)`;
const PODA_ENVIADA = `(SELECT id FROM apd.solicitud WHERE estado = 'enviada' AND tipo_acreditacion = 'poda' ORDER BY folio LIMIT 1)`;
// Deja la solicitud lista para validar: documentos aceptados y cita
const LISTA_PARA_VALIDAR = (sol) => `
     UPDATE apd.documento SET estado = 'aceptado', revisado_por = 'prueba.automatica' WHERE solicitud_id = ${sol} AND vigente;
     UPDATE apd.solicitud SET cita_en = '2026-12-16 10:30-06' WHERE id = ${sol};`;
// La solicitud de dictaminador con observaciones, corregida a licenciatura trunca y reenviada por la persona
const TRUNCA_ENVIADA = `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true);
     UPDATE apd.solicitud SET nivel_estudios = 'licenciatura', estatus_estudios = 'trunco', carrera = 'Biología' WHERE id = ${DICT_OBS};
     UPDATE apd.solicitud SET estado = 'enviada' WHERE id = ${DICT_OBS};
     SELECT set_config('apd.usuario_tipo', 'personal', true);
     CREATE TEMP TABLE caso AS SELECT id FROM apd.solicitud WHERE estado = 'enviada' AND perfil_academico = 'no_cumple' ORDER BY folio LIMIT 1;`;
const LISTA_DICT = `(SELECT solicitud_id FROM apd.bandeja_demanda WHERE tipo_acreditacion = 'dictaminador' ORDER BY folio LIMIT 1)`;
/* La misma persona con dos solicitudes listas: una ya va al grupo de poda del 28/12 y la otra, de dictaminación, espera grupo;
   deja en dos_cursos la segunda y crea su grupo con esa fecha de inicio (C7-06) */
const DOS_CURSOS = (inicio) => `
     CREATE TEMP TABLE dos_cursos AS SELECT ${LISTA_DICT} AS id;
     SET LOCAL session_replication_role = replica;
     UPDATE apd.solicitud SET solicitante_id = (SELECT s.solicitante_id FROM apd.inscripcion i JOIN apd.solicitud s ON s.id = i.solicitud_id
       WHERE i.grupo_id = ${GRUPO_INTEGRACION} AND i.activa ORDER BY s.folio LIMIT 1) WHERE id = (SELECT id FROM dos_cursos);
     SET LOCAL session_replication_role = origin;
     INSERT INTO apd.grupo (id, tipo_acreditacion, modalidad, integracion, fecha_inicio)
     SELECT '00000000-0000-4000-a000-000000000016', tipo_acreditacion, modalidad, 'combinado', '${inicio}' FROM apd.solicitud WHERE id = (SELECT id FROM dos_cursos);`;
const DOC_PEQUENO = (sol, req, tam = 1000) =>
  `INSERT INTO apd.documento (solicitud_id, requisito, archivo_clave, nombre_original, tipo_mime, tamano_bytes, sha256)
   VALUES (${sol}, '${req}', 'prueba/' || gen_random_uuid(), 'x.pdf', 'application/pdf', ${tam}, repeat('a', 64));`;

// Factura del pago (bloque 2 de facturación): el personal carga el XML del CFDI y la base lee sus datos. El total, si no
// se da, es la cuota que se le indicó a la solicitud (o 1, si no tiene).
const xmlFactura = (o) => cfdiFicticio({ folio: 'AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE', rfcReceptor: 'XAXX010101000', nombre: 'PUBLICO EN GENERAL', total: '{TOTAL}', ...o });
const FACTURA_ALTA = (sol, { id = '00000000-0000-4000-f000-000000000001', total, folioSql, xml, ...o } = {}) =>
  `INSERT INTO apd.factura (id, xml, xml_nombre_original)
   SELECT '${id}', replace(replace(${q(xml ?? xmlFactura(folioSql ? { ...o, folio: '{FOLIO}' } : o))}, '{TOTAL}', ${total ? q(String(total)) : 'greatest(coalesce(pago_monto, 0), 1)::text'}),
                           '{FOLIO}', ${folioSql || "''"})::xml, 'factura.xml'
     FROM apd.solicitud WHERE id = ${sol};`;
// La factura de la cuota de una reposición (bloque 3 de facturación): el personal carga su XML al entregar la credencial
const FACTURA_REPOS = ({ id = '00000000-0000-4000-f000-000000000101', folio = 'ABCDEF01-2345-4678-9ABC-DEF012345678', total = '9999', ...o } = {}) =>
  `INSERT INTO apd.factura (id, xml, xml_nombre_original)
   VALUES ('${id}', ${q(xmlFactura({ folio, total, rfcReceptor: 'EJEM760707AB1', nombre: 'PERSONA EJEMPLO', ...o }))}::xml, 'factura.xml');`;
const REPONE = (donde = "estado = 'acta_aceptada'", id = '00000000-0000-4000-f000-000000000101') =>
  `UPDATE apd.reposicion SET estado = 'repuesta', factura_id = '${id}' WHERE ${donde};`;
// La factura la liga el perfil de facturación, después de la cita (decisión D5, 13/12/2026)
const COMO_FACTURACION = `SELECT set_config('apd.perfil', 'facturacion', true);`;
// La solicitud por facturar de los ficticios: con el pago verificado en la cita y sin factura todavía
const POR_FACTURAR = `(SELECT id FROM apd.solicitud WHERE estado = 'lista_para_curso' AND factura_id IS NULL ORDER BY folio LIMIT 1)`;
const FACTURA = (sol, o = {}) => `${FACTURA_ALTA(sol, o)}
   ${COMO_FACTURACION}
   UPDATE apd.solicitud SET factura_id = '${o.id || '00000000-0000-4000-f000-000000000001'}' WHERE id = ${sol};`;

// Dos solicitudes por facturar (con el cotejo terminado y sin factura), de la misma alcaldía (se preparan sin reglas, como
// administración, y se dejan en la tabla temporal g). Quien la usa vuelve a encender las reglas antes de lo que prueba.
const GOBIERNO_2 = `CREATE TEMP TABLE g AS SELECT id, folio FROM apd.solicitud WHERE estado = 'validada_en_linea' ORDER BY folio LIMIT 2;
     SET LOCAL session_replication_role = replica;
     UPDATE apd.solicitud SET adscripcion = 'alcaldia', organizacion_id = (SELECT id FROM apd.organizacion WHERE clave = 'tlalpan'),
            factura_con_datos = true, pago_monto = coalesce(pago_monto, 1500), estado = 'lista_para_curso', lista_para_curso_en = now()
      WHERE id IN (SELECT id FROM g);`;

const FOTO_DOC = (sol, mime = 'image/jpeg') =>
  `INSERT INTO apd.documento (solicitud_id, requisito, archivo_clave, nombre_original, tipo_mime, tamano_bytes, sha256)
   VALUES (${sol}, 'foto_credencial', 'prueba/' || gen_random_uuid(), 'f.jpg', '${mime}', 1000, repeat('b', 64));`;
const FOTO = (persona, mime = 'image/jpeg') =>
  `INSERT INTO apd.fotografia (solicitante_id, archivo_clave, tipo_mime, tamano_bytes, sha256)
   VALUES (${persona}, 'prueba/' || gen_random_uuid(), '${mime}', 1000, repeat('c', 64));`;
// Cita de cotejo: la primera solicitud validada (su cita es el 20/10/2026 a las 10:00)
// La solicitud con cita de los ficticios originales (enviada desde el 06/10); los casos del menú de pruebas, enviados
// antes, ya traen otras citas. Fija: no depende de lo que el caso le haga a la cita.
const CITA_SOL = `(SELECT id FROM apd.solicitud WHERE estado = 'validada_en_linea' AND enviada_en >= '2026-12-01' ORDER BY folio LIMIT 1)`;
// Lo que pasó en una cita se registra su día (cita_futura): los casos que la atienden corren el día de la cita
const DIA_CITA = '2026-12-15 10:30';
const NO_SE_PRESENTO = `UPDATE apd.cita SET resultado = 'no_se_presento' WHERE solicitud_id = ${CITA_SOL} AND resultado = 'pendiente';`;
// El comprobante de domicilio no coincide y la persona lo trae ese día: se marca el documento y la cita queda en pausa
const PAUSA_DOC = `
     UPDATE apd.documento SET estado = 'con_observacion', observacion = 'Trae un recibo de otro mes.', revisado_por = 'prueba.automatica'
      WHERE solicitud_id = ${CITA_SOL} AND requisito = 'comprobante_domicilio' AND vigente;
     UPDATE apd.cita SET resultado = 'en_pausa', observacion = 'Comprobante de domicilio: trae otro recibo.' WHERE solicitud_id = ${CITA_SOL} AND resultado = 'pendiente';`;
// La solicitud con cita de cotejo abierta, como si en línea hubiera pedido factura a público en general (sin constancia)
const PUBLICO_EN_CITA = `
     CREATE TEMP TABLE s AS SELECT id, solicitante_id FROM apd.solicitud WHERE id = ${CITA_SOL};
     SET LOCAL session_replication_role = replica;
     UPDATE apd.solicitud SET factura_con_datos = false WHERE id = (SELECT id FROM s);
     UPDATE apd.documento SET vigente = false WHERE solicitud_id = (SELECT id FROM s) AND requisito = 'constancia_situacion_fiscal';
     SET LOCAL session_replication_role = origin;`;
const CONSTANCIA_EN_CITA = `
     INSERT INTO apd.documento (solicitud_id, requisito, archivo_clave, nombre_original, tipo_mime, tamano_bytes, sha256)
     VALUES ((SELECT id FROM s), 'constancia_situacion_fiscal', 'prueba/' || gen_random_uuid(), 'csf.pdf', 'application/pdf', 1000, repeat('a', 64));`;
const COTEJO_PERSONA = `(SELECT solicitante_id FROM apd.solicitud WHERE estado = 'validada_en_linea' ORDER BY folio LIMIT 1)`;
const COMO = (tipo, usuario = 'prueba.automatica') => `SELECT set_config('apd.usuario', '${usuario}', true), set_config('apd.usuario_tipo', '${tipo}', true);`;
// La solicitud la inicia, la llena y la envía la propia persona, y ella carga sus documentos (decisión de Liber del 29/12/2026)
const LA_PERSONA = (persona) => `SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', (${persona})::text, true);`;
const DUENA_DE = (sol) => LA_PERSONA(`(SELECT solicitante_id FROM apd.solicitud WHERE id = ${sol})`);
const SOL61 = `(SELECT id FROM apd.solicitud WHERE folio = 'APD-S-2026-00061')`;
/* Cambia un curso o un requisito como la administración, con motivo, y deja el contexto como estaba */
const COMO_ADMINISTRACION = `SELECT set_config('apd.perfil', 'administracion', true), set_config('apd.motivo', 'Prueba automática', true);`;
const DEJA_ADMINISTRACION = `SELECT set_config('apd.perfil', 'revision_cotejo', true), set_config('apd.motivo', '', true);`;
// La cuenta la crea la propia persona en línea, antes de entrar: la sesión no tiene tipo (27/12/2026)
const EN_LINEA = `SELECT set_config('apd.usuario_tipo', '', true);`;
// Una persona nueva sin fotografía, con una solicitud de poda nueva y todos sus documentos en línea
const SIN_FOTO = `
     ${EN_LINEA}
     INSERT INTO apd.solicitante (id, curp, nombre, primer_apellido, correo, telefono, contrasena_hash)
     VALUES ('00000000-0000-4000-a000-000000000011', 'XAXX991231HNEXXX09', 'Caso', 'Prueba', 'caso@ejemplo.local', '0000000099', 'x');
     ${LA_PERSONA("'00000000-0000-4000-a000-000000000011'")}
     INSERT INTO apd.solicitud (id, solicitante_id, tipo_acreditacion, modalidad, adscripcion, factura_con_datos, nivel_estudios)
     VALUES ('00000000-0000-4000-a000-000000000012', '00000000-0000-4000-a000-000000000011', 'poda', 'nueva', 'independiente', true, 'preparatoria');
     INSERT INTO apd.documento (solicitud_id, requisito, archivo_clave, nombre_original, tipo_mime, tamano_bytes, sha256)
     SELECT '00000000-0000-4000-a000-000000000012', rc.requisito, 'prueba/' || gen_random_uuid(), 'x.pdf', 'application/pdf', 1000, repeat('a', 64)
       FROM apd.requisito_curso rc JOIN apd.requisito r ON r.clave = rc.requisito
      WHERE rc.tipo_acreditacion = 'poda' AND rc.modalidad = 'nueva' AND (rc.obligatorio OR rc.requisito IN ('identificacion_oficial', 'comprobante_domicilio')) AND r.forma = 'documento' AND r.momento = 'en_linea';`;

const MATERIAL_NUEVO = (clave, mime = 'application/pdf', tam = 1000) =>
  `INSERT INTO apd.material_estudio (clave, titulo, descripcion, edicion, archivo_clave, nombre_archivo, tipo_mime, tamano_bytes, sha256, paginas)
   VALUES ('${clave}', 'Documento de prueba', 'Para probar las reglas del material de estudio.', 'Edición de prueba',
           'prueba/' || gen_random_uuid(), 'prueba.pdf', '${mime}', ${tam}, repeat('d', 64), 3);`;

// ── Para los casos de las correcciones del 19/10/2026 ──
const q = (v) => `'${String(v).replace(/'/g, "''")}'`;
// CURP de 17 caracteres + su dígito verificador, como el Estándar (para probar sólo la fecha)
const ALFABETO_CURP = '0123456789ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';
const curpCon = (b) => { let s = 0; for (let i = 0; i < 17; i++) s += ALFABETO_CURP.indexOf(b[i]) * (18 - i); return b + String((10 - (s % 10)) % 10); };
const S44 = `(SELECT id FROM apd.solicitud WHERE folio = 'APD-S-2026-00044')`;
const G5 = `(SELECT id FROM apd.grupo WHERE folio = 'APD-G-2026-005')`;
// La inscripción activa de APD-S-2026-00021 (grupo de la alcaldía, en curso desde el lunes 12/10, con los días 1 y 2
// capturados; antes del 23/10/2026 empezaba el martes 13) y su asistencia de los días 3 a 5
const INS21 = `(SELECT i.id FROM apd.inscripcion i JOIN apd.solicitud s ON s.id = i.solicitud_id WHERE s.folio = 'APD-S-2026-00021' AND i.activa)`;
const ASISTE21 = `${CALIFICA} INSERT INTO apd.asistencia (inscripcion_id, dia, asistio, capturada_por) SELECT ${INS21}, d, true, 'x' FROM generate_series(3, 5) d; ${VUELVE_A_ATENCION}`;
// Un grupo nuevo de dictaminador con las primeras n personas en espera (hay seis en los ficticios)
const NUEVO = '00000000-0000-4000-a000-000000000091';
const GRUPO_DICT = (n, inicio = '2027-01-11') => `
     INSERT INTO apd.grupo (id, tipo_acreditacion, modalidad, integracion, fecha_inicio, hora_entrada)
     VALUES ('${NUEVO}', 'dictaminador', 'nueva', 'combinado', ${inicio ? q(inicio) : 'NULL'}, '09:00');
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id) SELECT solicitud_id, '${NUEVO}' FROM apd.bandeja_demanda
      WHERE tipo_acreditacion = 'dictaminador' AND modalidad = 'nueva' ORDER BY folio LIMIT ${n};`;
const SIN_ACRED = `(SELECT s.id FROM apd.solicitante s WHERE NOT EXISTS (SELECT 1 FROM apd.acreditacion a WHERE a.solicitante_id = s.id) ORDER BY s.curp LIMIT 1)`;
const ACTIVA = `(SELECT id FROM apd.solicitante WHERE estado = 'activa' ORDER BY curp LIMIT 1)`;
// ── Cancelación (P120) y reposición (P140), sesión de trabajo del 23/10/2026 ──
// Perfil del personal en el acceso del SIA (P27), como lo declara el backend
// «Corregir un dato» (D1-D3, 20/12/2026): perfil, motivo y dónde lo pidió la persona
const CORRIGE = (perfil, pedida) => `SELECT set_config('apd.perfil', '${perfil}', true), set_config('apd.motivo', 'Error de captura comprobado con la identificación', true), set_config('apd.pedida_en', '${pedida}', true);`;
/* La casilla de identidad al cambiar el correo (P242) */
const IDENTIDAD = `SELECT set_config('apd.identidad_revisada', 'si', true);`;
/* Recálculo del examen en línea (decisión de Liber del 20/12/2026): lo hace el sistema de examen, no una persona */
const RECALCULA = `SELECT set_config('apd.usuario', 'sistema-examen', true), set_config('apd.usuario_tipo', 'sistema', true), set_config('apd.perfil', '', true),
  set_config('apd.motivo', 'Se corrigió la respuesta correcta de la pregunta 7 del banco', true), set_config('apd.pedida_en', 'recalculo', true);`;
/* Una credencial entregada en el sistema, con su fotografía y su comprobante, en la tabla temporal a */
const ENTREGADA = `
     CREATE TEMP TABLE a AS SELECT id, solicitud_id, solicitante_id FROM apd.acreditacion WHERE origen = 'sistema' AND entregada_en IS NULL AND cancelada_en IS NULL LIMIT 1;
     ${FOTO_DOC('(SELECT solicitud_id FROM a)')}
     ${DOC_PEQUENO('(SELECT solicitud_id FROM a)', 'acuse_entrega')}
     UPDATE apd.acreditacion SET entregada_en = apd.hoy() WHERE id = (SELECT id FROM a);`;
/* Una credencial por entregar; y con su fotografía y su comprobante ya cargados, en la tabla temporal a */
const POR_ENTREGAR = "origen = 'sistema' AND entregada_en IS NULL AND cancelada_en IS NULL";
const LISTA_PARA_ENTREGAR = `
     CREATE TEMP TABLE a AS SELECT id, solicitud_id FROM apd.acreditacion WHERE ${POR_ENTREGAR} LIMIT 1;
     ${FOTO_DOC('(SELECT solicitud_id FROM a)')}
     ${DOC_PEQUENO('(SELECT solicitud_id FROM a)', 'acuse_entrega')}`;
// Emite la acreditación de una solicitud aprobada, que queda en la tabla temporal ap
const EMITE_APROBADA = `
     CREATE TEMP TABLE ap AS SELECT s.* FROM apd.solicitud s WHERE s.estado = 'aprobada' ORDER BY s.folio LIMIT 1;
     INSERT INTO apd.acreditacion (solicitante_id, tipo_acreditacion, solicitud_id) SELECT solicitante_id, tipo_acreditacion, id FROM ap;`;
const PERFIL = (perfil) => `SELECT set_config('apd.perfil', '${perfil}', true);`;
/* Cambia un parámetro como lo haría la pantalla «Configuración» (decisiones del 13/12/2026): la administración, con motivo
   y, en los del nivel B, con el fundamento; después deja el contexto como estaba (sin perfil) */
const CAMBIA = (clave, valor, fundamento = 'Acuerdo de prueba, Gaceta Oficial') => `
     SELECT set_config('apd.perfil', 'administracion', true), set_config('apd.motivo', 'Prueba automática', true), set_config('apd.fundamento', '${fundamento}', true);
     UPDATE apd.parametro SET valor = '${valor}' WHERE clave = '${clave}';
     SELECT set_config('apd.perfil', 'revision_cotejo', true), set_config('apd.motivo', '', true), set_config('apd.fundamento', '', true);`;
// Reducción anual de la cuota para el personal de la Secretaría (Liber, 29/12/2026): la registrada del año, la solicitud de
// los ficticios que la espera y la que ya la tiene con su cita
const REDUCCION = (desde, hasta, porcentaje = 75, oficio = 'Oficio de prueba') =>
  `INSERT INTO apd.reduccion_cuota (porcentaje, vigente_desde, vigente_hasta, oficio) VALUES (${porcentaje}, '${desde}', '${hasta}', '${oficio}');`;
const CON_REDUCCION = `(SELECT id FROM apd.solicitud WHERE reduccion_porcentaje IS NOT NULL ORDER BY folio LIMIT 1)`;
const POR_REDUCIR = `(SELECT id FROM apd.solicitud WHERE folio = 'APD-S-2026-00089')`;
const VALIDA_REDUCCION = (autorizada, cita = '2026-12-16 10:30-06', sol = POR_REDUCIR) => `
     UPDATE apd.documento SET estado = 'aceptado', revisado_por = 'prueba.automatica' WHERE solicitud_id = ${sol} AND vigente AND estado <> 'aceptado';
     UPDATE apd.solicitud SET cita_en = '${cita}', reduccion_autorizada = ${autorizada} WHERE id = ${sol};
     INSERT INTO apd.revision (solicitud_id, resultado, revisor) VALUES (${sol}, 'validada', 'prueba.automatica');`;
/* Cambia los cupos de un curso como la pantalla «Configuración» (bloque 5, nivel B): administración, motivo y fundamento */
const CUPOS_CURSO = (tipo, modalidad, min, max) => `
     SELECT set_config('apd.usuario_tipo', 'personal', true), set_config('apd.perfil', 'administracion', true),
            set_config('apd.motivo', 'Prueba automática', true), set_config('apd.fundamento', 'Acuerdo de prueba, Gaceta Oficial', true);
     UPDATE apd.curso SET cupo_minimo = ${min}, cupo_maximo = ${max} WHERE tipo_acreditacion = '${tipo}' AND modalidad = '${modalidad}';
     SELECT set_config('apd.perfil', 'revision_cotejo', true), set_config('apd.motivo', '', true), set_config('apd.fundamento', '', true);`;
// PD-2026-K100: poda vigente del registro anterior, sin trámite (vence el 14/04/2027; se renueva desde el 14/01/2027)
const ACRED_VIGENTE = `(SELECT id FROM apd.acreditacion WHERE numero = 'PD-2026-K100')`;
// Renovada a tiempo (26/12/2026): la anterior vence el 19/01/2027 y la nueva, ya emitida, empieza el 20/01/2027
const RENOVADA = `(SELECT id FROM apd.acreditacion WHERE vigente_desde = '2027-01-20')`;
const RENOVADA_ANTERIOR = `(SELECT id FROM apd.acreditacion WHERE vence_en = '2027-01-19')`;
const RENOVADA_PERSONA = `(SELECT solicitante_id FROM apd.acreditacion WHERE vigente_desde = '2027-01-20')`;
const ACRED_CANCELADA = `(SELECT id FROM apd.acreditacion WHERE cancelada_en IS NOT NULL ORDER BY numero LIMIT 1)`;
// La acreditación de la reposición ficticia en ese paso
const REPOS = (estado) => `(SELECT acreditacion_id FROM apd.reposicion WHERE estado = '${estado}' ORDER BY solicitada_en LIMIT 1)`;
// La persona dueña de una acreditación, como la declara el backend en apd.solicitante_id (P170, auditoría 2026-12-12)
const DUENA = (acred) => `SELECT set_config('apd.solicitante_id', (SELECT solicitante_id::text FROM apd.acreditacion WHERE id = ${acred}), true);`;
const REPOSICION = (acred, tam = 1000) =>
  `${DUENA(acred)}
   INSERT INTO apd.reposicion (acreditacion_id, motivo, acta_archivo_clave, acta_nombre_original, acta_tipo_mime, acta_tamano_bytes, acta_sha256)
   VALUES (${acred}, 'perdida', 'prueba/' || gen_random_uuid(), 'acta.pdf', 'application/pdf', ${tam}, repeat('f', 64));`;
// Por deterioro, sin acta (art. 15; auditoría C8-07, 21/12/2026)
const REPOSICION_DET = (acred, columnas = '', valores = '') =>
  `${DUENA(acred)}
   INSERT INTO apd.reposicion (acreditacion_id, motivo${columnas}) VALUES (${acred}, 'deterioro'${valores});`;
// Bitácora: cuántos renglones deja una acción (E2-04)
const B0 = `CREATE TEMP TABLE b0 AS SELECT count(*) AS n FROM apd.bitacora;`;
const MAS = (n, accion) => `DO $$ BEGIN ASSERT (SELECT count(*) FROM apd.bitacora) = (SELECT n FROM b0) + ${n};${accion ? ` ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = '${accion}' AND usuario = 'prueba.automatica');` : ''} END $$;`;
// Cinco intentos de entrada fallidos de la primera cuenta activa (D-07), con lo que devolvió cada uno
const INTENTOS5 = `CREATE TEMP TABLE r (n integer, intentos integer, bloqueada_hasta timestamptz);
     DO $$ BEGIN FOR k IN 1..5 LOOP
       INSERT INTO r SELECT k, a.* FROM apd.anotar_intento((SELECT curp FROM apd.solicitante WHERE estado = 'activa' ORDER BY curp LIMIT 1)) a;
     END LOOP; END $$;`;

// Una CURP que no tiene cuenta en los ficticios (casos de alta de una cuenta)
const CURP_NUEVA = curpCon('SUEX800101HNESPJ0');

// Una cuenta activa que puede iniciar su primera solicitud de poda
const PUEDE_INICIAR = `(SELECT id FROM apd.solicitante s WHERE estado = 'activa' AND NOT EXISTS (SELECT 1 FROM apd.acreditacion a WHERE a.solicitante_id = s.id)
  AND NOT EXISTS (SELECT 1 FROM apd.solicitud x WHERE x.solicitante_id = s.id AND x.estado NOT IN ('cancelada', 'concluida_sin_atender', 'rechazada')) ORDER BY curp LIMIT 1)`;
// La persona con poda sin corte desde el 27/07/2024 inicia una solicitud de dictaminador
const PODA_2024 = `(SELECT solicitante_id FROM apd.acreditacion WHERE tipo_acreditacion = 'poda' AND emitida_en = '2024-07-27')`;
const INICIA = (persona) => `
     ${LA_PERSONA(persona)}
     INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad, nivel_estudios, carrera, estatus_estudios, anios_experiencia)
     VALUES (${persona}, 'dictaminador', 'nueva', 'licenciatura', 'Biología', 'titulado', 3);`;
const INICIA_DICTAMINADOR = INICIA(PODA_2024);
// Otra con su primera acreditación un 29 de febrero y la siguiente sin corte
const PODA_BISIESTA = `
     CREATE TEMP TABLE b AS SELECT ${SIN_ACRED} AS id;
     ${COMO('migracion')}
     INSERT INTO apd.acreditacion (numero, solicitante_id, tipo_acreditacion, origen, emitida_en)
     SELECT v.numero, b.id, 'poda', 'kobo', v.fecha::date FROM b, (VALUES ('PRUEBA-1', '2024-02-29'), ('PRUEBA-2', '2025-03-01')) v (numero, fecha);
     ${INICIA('(SELECT id FROM b)')}`;
// Cierra una solicitud a las 19:00 (ya es el día siguiente en hora universal) y la reabre n días después del límite
const REABRE_AL_DIA = (n) => `
     CREATE TEMP TABLE c AS SELECT ${ENVIADA} AS id, apd.hoy() AS dia;
     ${CORRIGE('directivo', 'error_personal')}
     UPDATE apd.solicitud SET estado = 'cancelada', motivo_cierre = 'Prueba automática' WHERE id = (SELECT id FROM c);
     SELECT set_config('apd.ahora_simulado', (apd.suma_dias_habiles((SELECT dia FROM c), apd.parametro_texto('dias_habiles_reabrir')::integer) + ${n})::text || ' 10:00:00-06', true);
     UPDATE apd.solicitud SET estado = 'enviada' WHERE id = (SELECT id FROM c);`;

const casos = [
  // ── Vigencia con fechas movidas (PD-2025-K101 se emitió el 20/12/2025 y vence el 19/12/2026) ──
  ['Vigente el día anterior a la ventana', 'ok', null, `DO $$ BEGIN
     ASSERT apd.estado_acreditacion(${ACRED_POR_VENCER}, '2026-09-19') = 'vigente'; END $$;`],
  ['Se puede renovar desde 90 días naturales antes del vencimiento (26/12/2026)', 'ok', null, `DO $$ BEGIN
     ASSERT apd.estado_acreditacion(${ACRED_POR_VENCER}, '2026-09-20') = 'por_vencer';
     ASSERT (SELECT valor FROM apd.parametro WHERE clave = 'dias_antes_renovacion') = '90'; END $$;`],
  ['El día del vencimiento todavía es vigente y opera', 'ok', null, `DO $$ BEGIN
     ASSERT apd.estado_acreditacion(${ACRED_POR_VENCER}, '2026-12-19') = 'por_vencer';
     ASSERT apd.acreditacion_vigente(${ACRED_POR_VENCER}, '2026-12-19'); END $$;`],
  ['Al día siguiente del vencimiento ya no opera, pero se renueva', 'ok', null, `DO $$ BEGIN
     ASSERT apd.estado_acreditacion(${ACRED_POR_VENCER}, '2026-12-20') = 'vencida_renovable';
     ASSERT NOT apd.acreditacion_vigente(${ACRED_POR_VENCER}, '2026-12-20'); END $$;`],
  ['Se renueva hasta un año después del vencimiento, inclusive', 'ok', null, `DO $$ BEGIN
     ASSERT apd.estado_acreditacion(${ACRED_POR_VENCER}, '2027-12-19') = 'vencida_renovable';
     ASSERT apd.estado_acreditacion(${ACRED_POR_VENCER}, '2027-12-20') = 'vencida_no_renovable'; END $$;`],
  ['La verificación pública dice «No vigente» al día siguiente del vencimiento', 'ok', '2026-12-20 09:00', `DO $$ BEGIN
     ASSERT (SELECT situacion FROM apd.verificacion_publica WHERE numero = 'PD-2025-K101') = 'No vigente'; END $$;`],
  ['La verificación pública no expone CURP ni contacto', 'ok', null, `DO $$ BEGIN
     ASSERT (SELECT array_agg(column_name::text ORDER BY ordinal_position) FROM information_schema.columns
              WHERE table_schema = 'apd' AND table_name = 'verificacion_publica')
            = ARRAY['numero', 'nombre', 'tipo', 'emitida_en', 'vigente_desde', 'vence_en', 'situacion', 'cancelada_el']; END $$;`],
  ['El dictaminador sigue vigente hasta su fecha aunque su poda haya vencido (R43)', 'ok', null, `DO $$ BEGIN
     ASSERT apd.acreditacion_vigente(${DICT_SIN_PODA});
     ASSERT (SELECT situacion FROM apd.verificacion_publica WHERE numero = 'DT-2026-K107') = 'Vigente'; END $$;`],

  // ── Elegibilidad al tramitar ──
  ['Renovar antes de la ventana se rechaza', { codigo: 'renovacion_anticipada' }, '2026-12-09 10:00', `
     ${LA_PERSONA(PERSONA_VIGENTE)}
     INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad, acreditacion_anterior_id)
     VALUES (${PERSONA_VIGENTE}, 'poda', 'renovacion', (SELECT id FROM apd.acreditacion WHERE numero = 'PD-2026-K100'));`],
  ['La misma renovación se acepta desde el primer día de la ventana', 'ok', '2027-01-14 10:00', `
     ${LA_PERSONA(PERSONA_VIGENTE)}
     INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad, acreditacion_anterior_id)
     VALUES (${PERSONA_VIGENTE}, 'poda', 'renovacion', (SELECT id FROM apd.acreditacion WHERE numero = 'PD-2026-K100'));`],
  ['Primera renovación de quien viene de Kobo: sin todos los documentos no se envía (decisión 2026-10-18)', { codigo: 'faltan_documentos_kobo' }, '2027-01-14 10:00', `
     ${LA_PERSONA(PERSONA_VIGENTE)}
     INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad, acreditacion_anterior_id, factura_con_datos, nivel_estudios)
     VALUES (${PERSONA_VIGENTE}, 'poda', 'renovacion', (SELECT id FROM apd.acreditacion WHERE numero = 'PD-2026-K100'), true, 'preparatoria');
     CREATE TEMP TABLE s AS SELECT id FROM apd.solicitud
      WHERE acreditacion_anterior_id = (SELECT id FROM apd.acreditacion WHERE numero = 'PD-2026-K100') AND estado = 'borrador';
     ${DOC_PEQUENO('(SELECT id FROM s)', 'constancia_situacion_fiscal')}
     UPDATE apd.solicitud SET estado = 'enviada' WHERE id = (SELECT id FROM s);`],
  ['Renovar una vencida hace más de un año se rechaza: va como nueva', { codigo: 'renovacion_vencida' }, null, `
     ${LA_PERSONA(PERSONA_NO_RENOVABLE)}
     INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad, acreditacion_anterior_id)
     VALUES (${PERSONA_NO_RENOVABLE}, 'poda', 'renovacion', ${ACRED_NO_RENOVABLE});`],
  ['Pedir una nueva teniendo una vigente se rechaza: debe renovar', { codigo: 'debe_renovar' }, null, `
     ${LA_PERSONA(PERSONA_VIGENTE)}
     INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad) VALUES (${PERSONA_VIGENTE}, 'poda', 'nueva');`],
  ['Dictaminador sin poda vigente se rechaza', { codigo: 'sin_poda_vigente' }, null, `
     ${LA_PERSONA(PERSONA_NO_RENOVABLE)}
     INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad, nivel_estudios, carrera, estatus_estudios, anios_experiencia)
     VALUES (${PERSONA_NO_RENOVABLE}, 'dictaminador', 'nueva', 'licenciatura', 'Biología', 'titulado', 3);`],
  // Con su código y su mensaje (bloque 2 de la auditoría «intentar romperlo», F1 3); el índice único queda como última defensa
  ['Una persona no tiene dos solicitudes activas del mismo tipo', { codigo: 'solicitud_activa' }, null, `
     ${DUENA_DE(BORRADOR)}
     INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad)
     SELECT solicitante_id, 'poda', 'nueva' FROM apd.solicitud WHERE id = ${BORRADOR};`],
  ['No se envía con documentos faltantes', { codigo: 'faltan_documentos' }, null, `
     ${EN_LINEA}
     INSERT INTO apd.solicitante (id, curp, nombre, primer_apellido, correo, telefono, contrasena_hash)
     VALUES ('00000000-0000-4000-a000-000000000001', 'XAXX991231HNEXXX09', 'Caso', 'Prueba', 'caso@ejemplo.local', '0000000099', 'x');
     ${LA_PERSONA("'00000000-0000-4000-a000-000000000001'")}
     INSERT INTO apd.solicitud (id, solicitante_id, tipo_acreditacion, modalidad, factura_con_datos, nivel_estudios)
     VALUES ('00000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000001', 'poda', 'nueva', true, 'preparatoria');
     UPDATE apd.solicitud SET estado = 'enviada' WHERE id = '00000000-0000-4000-a000-000000000002';`],
  ['Sin factura no se asigna grupo (D5)', { codigo: 'sin_factura_grupo' }, null, `
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id) VALUES (${POR_FACTURAR}, ${GRUPO_INTEGRACION});`],
  ['La espera de grupo no lista a quien todavía no tiene factura; la bandeja de facturación sí', 'ok', null, `DO $$ BEGIN
     ASSERT NOT EXISTS (SELECT 1 FROM apd.bandeja_demanda WHERE solicitud_id = ${POR_FACTURAR});
     ASSERT EXISTS (SELECT 1 FROM apd.bandeja_facturacion WHERE solicitud_id = ${POR_FACTURAR} AND dias_por_facturar >= 0); END $$;`],
  ['La persona solicitante no carga la factura: la carga facturación', { codigo: 'factura_de_facturacion' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', ((SELECT solicitante_id FROM apd.solicitud WHERE id = ${POR_FACTURAR}))::text, true);
     ${DOC_PEQUENO(POR_FACTURAR, 'factura_pago')}`],
  ['El personal de la cita ya no carga la factura: la carga facturación', { codigo: 'factura_de_facturacion' }, null, `
     ${DOC_PEQUENO(POR_FACTURAR, 'factura_pago')}`],
  ['Sólo se aceptan los formatos del requisito (PDF, JPG o PNG)', { codigo: 'formato_no_admitido' }, null, `
     ${COMO_FACTURACION}
     INSERT INTO apd.documento (solicitud_id, requisito, archivo_clave, nombre_original, tipo_mime, tamano_bytes, sha256)
     VALUES (${POR_FACTURAR}, 'factura_pago', 'prueba/x', 'x.xml', 'application/xml', 1000, repeat('a', 64));`],
  ['La factura no se carga en la cita: después, desde la bandeja de facturación', { codigo: 'carga_fuera_de_turno' }, null, `
     ${COMO_FACTURACION}
     ${DOC_PEQUENO("(SELECT id FROM apd.solicitud WHERE estado = 'validada_en_linea' ORDER BY folio LIMIT 1)", 'factura_pago')}`],
  ['La persona solicitante no liga la factura a su solicitud', { codigo: 'factura_de_facturacion' }, null, `
     ${FACTURA_ALTA(POR_FACTURAR)}
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', ((SELECT solicitante_id FROM apd.solicitud WHERE id = ${POR_FACTURAR} LIMIT 1))::text, true);
     UPDATE apd.solicitud SET factura_id = '00000000-0000-4000-f000-000000000001' WHERE id = ${POR_FACTURAR};`],
  ['La factura no se liga en la cita: el pago se verifica primero', { codigo: 'factura_fuera_de_turno' }, null, `
     ${FACTURA("(SELECT id FROM apd.solicitud WHERE estado = 'validada_en_linea' ORDER BY folio LIMIT 1)")}`],
  ['Una factura ligada no se cambia por otra: primero se quita, con motivo', { codigo: 'factura_fuera_de_turno' }, null, `
     ${FACTURA(POR_FACTURAR)}
     UPDATE apd.solicitud SET factura_id = (SELECT id FROM apd.factura WHERE id <> '00000000-0000-4000-f000-000000000001' LIMIT 1) WHERE factura_id = '00000000-0000-4000-f000-000000000001';`],
  ['Facturación carga la factura de quien tiene el pago verificado y pasa a la espera de grupo', 'ok', null, `
     CREATE TEMP TABLE s AS SELECT id FROM apd.solicitud WHERE id = ${POR_FACTURAR};
     ${COMO_FACTURACION}
     ${DOC_PEQUENO('(SELECT id FROM s)', 'factura_pago')}
     ${FACTURA('(SELECT id FROM s)')}
     DO $$ BEGIN
       ASSERT (SELECT cargado_por = 'prueba.automatica' AND estado = 'aceptado' FROM apd.documento
                WHERE solicitud_id = (SELECT id FROM s) AND requisito = 'factura_pago' AND vigente);
       ASSERT EXISTS (SELECT 1 FROM apd.bandeja_demanda WHERE solicitud_id = (SELECT id FROM s));
       ASSERT NOT EXISTS (SELECT 1 FROM apd.bandeja_facturacion WHERE solicitud_id = (SELECT id FROM s)); END $$;`],
  // La administración del sistema puede hacerlo todo (decisión de Liber del 15/12/2026): también carga la factura
  ['La administración del sistema también carga la factura y la persona pasa a la espera de grupo', 'ok', null, `
     CREATE TEMP TABLE s AS SELECT id FROM apd.solicitud WHERE id = ${POR_FACTURAR};
     ${PERFIL('administracion')}
     ${DOC_PEQUENO('(SELECT id FROM s)', 'factura_pago')}
     ${FACTURA_ALTA('(SELECT id FROM s)')}
     ${PERFIL('administracion')}
     UPDATE apd.solicitud SET factura_id = '00000000-0000-4000-f000-000000000001' WHERE id = (SELECT id FROM s);
     DO $$ BEGIN ASSERT EXISTS (SELECT 1 FROM apd.bandeja_demanda WHERE solicitud_id = (SELECT id FROM s)); END $$;`],
  ['La persona solicitante no carga facturas', { codigo: 'factura_de_personal' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true);
     ${FACTURA_ALTA("(SELECT id FROM apd.solicitud WHERE estado = 'validada_en_linea' ORDER BY folio LIMIT 1)")}`],
  ['Un folio fiscal no se repite en dos facturas', { codigo: 'folio_fiscal_repetido' }, null, `
     ${FACTURA_ALTA("(SELECT id FROM apd.solicitud WHERE estado = 'validada_en_linea' ORDER BY folio LIMIT 1)", { folioSql: '(SELECT folio_fiscal FROM apd.factura ORDER BY folio_fiscal LIMIT 1)' })}`],
  ['Nombre y apellidos se guardan en mayúsculas, con acentos y Ñ', 'ok', null, `
     ${EN_LINEA}
     INSERT INTO apd.solicitante (id, curp, nombre, primer_apellido, segundo_apellido, correo, telefono, contrasena_hash)
     VALUES ('00000000-0000-4000-a000-000000000021', 'XAXX991231HNEXXX09', '  maría   josé ', 'peña', 'güemes', 'Caso@Ejemplo.local', '0000000099', 'x');
     ${COMO('personal')}
     DO $$ BEGIN ASSERT (SELECT (nombre, primer_apellido, segundo_apellido, correo) = ('MARÍA JOSÉ', 'PEÑA', 'GÜEMES', 'caso@ejemplo.local')
                          FROM apd.solicitante WHERE id = '00000000-0000-4000-a000-000000000021'); END $$;
     ${CORRIGE('revision_cotejo', 'soporte')}
     UPDATE apd.solicitante SET segundo_apellido = '' WHERE id = '00000000-0000-4000-a000-000000000021';
     DO $$ BEGIN ASSERT (SELECT segundo_apellido IS NULL FROM apd.solicitante WHERE id = '00000000-0000-4000-a000-000000000021'); END $$;`],
  ['Cada archivo se guarda como TIPO DE DOCUMENTO_NOMBRE COMPLETO, sin acentos y con Ñ', 'ok', null, `
     ${EN_LINEA}
     INSERT INTO apd.solicitante (id, curp, nombre, primer_apellido, segundo_apellido, correo, telefono, contrasena_hash)
     VALUES ('00000000-0000-4000-a000-000000000031', 'XAXX991231HNEXXX09', 'maría josé', 'peña', 'güemes', 'caso@ejemplo.local', '0000000099', 'x');
     ${LA_PERSONA("'00000000-0000-4000-a000-000000000031'")}
     INSERT INTO apd.solicitud (id, solicitante_id, tipo_acreditacion, modalidad, nivel_estudios)
     VALUES ('00000000-0000-4000-a000-000000000032', '00000000-0000-4000-a000-000000000031', 'poda', 'nueva', 'preparatoria');
     INSERT INTO apd.documento (solicitud_id, requisito, archivo_clave, nombre_original, tipo_mime, tamano_bytes, sha256)
     VALUES ('00000000-0000-4000-a000-000000000032', 'comprobante_domicilio', 'prueba/domicilio', 'escaneo 0042 final.PDF', 'application/pdf', 1000, repeat('a', 64)),
            ('00000000-0000-4000-a000-000000000032', 'identificacion_oficial', 'prueba/ine', 'INE escaneada.pdf', 'application/pdf', 1000, repeat('a', 64));
     ${FOTO("'00000000-0000-4000-a000-000000000031'", 'image/png')}
     DO $$ BEGIN
       ASSERT (SELECT nombre_archivo FROM apd.documento WHERE archivo_clave = 'prueba/domicilio') = 'COMPROBANTE DE DOMICILIO_MARIA JOSE PEÑA GUEMES.pdf';
       ASSERT (SELECT nombre_archivo FROM apd.documento WHERE archivo_clave = 'prueba/ine') = 'IDENTIFICACION OFICIAL_MARIA JOSE PEÑA GUEMES.pdf';
       ASSERT (SELECT nombre_original FROM apd.documento WHERE archivo_clave = 'prueba/domicilio') = 'escaneo 0042 final.PDF';
       ASSERT (SELECT nombre_archivo FROM apd.fotografia WHERE solicitante_id = '00000000-0000-4000-a000-000000000031') = 'FOTOGRAFIA_MARIA JOSE PEÑA GUEMES.png';
     END $$;`],
  ['Los documentos que carga la persona sólo se aceptan en PDF', { codigo: 'formato_no_admitido' }, null, `
     ${DUENA_DE(BORRADOR)}
     INSERT INTO apd.documento (solicitud_id, requisito, archivo_clave, nombre_original, tipo_mime, tamano_bytes, sha256)
     VALUES (${BORRADOR}, 'comprobante_domicilio', 'prueba/foto-domicilio', 'recibo.jpg', 'image/jpeg', 1000, repeat('a', 64));`],
  // P223 (13/12/2026): la CURP no se carga como documento; basta con sus 18 caracteres, que ya están en la cuenta
  ['Ningún curso pide el documento de la CURP', 'ok', null, `DO $$ BEGIN
     ASSERT NOT EXISTS (SELECT 1 FROM apd.requisito WHERE clave = 'curp');
     ASSERT NOT EXISTS (SELECT 1 FROM apd.requisito_curso WHERE requisito = 'curp'); END $$;`],
  ['La constancia de situación fiscal trae el enlace del SAT para generarla', 'ok', null, `DO $$ BEGIN
     ASSERT (SELECT enlace = 'https://www.gob.mx/sat/articulos/genera-tu-constancia-de-situacion-fiscal-csf' FROM apd.requisito WHERE clave = 'constancia_situacion_fiscal'); END $$;`],
  ['El nombre con que se guardó un archivo no se cambia', { sqlstate: '42501' }, null, `
     UPDATE apd.documento SET nombre_archivo = 'otro.pdf' WHERE solicitud_id = ${BORRADOR};`],
  // ── Fotografía de frente de la persona (decisión 2026-10-14) ──
  ['Sin fotografía de frente no se envía la solicitud', { codigo: 'sin_fotografia' }, null, `${SIN_FOTO}
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', ((SELECT solicitante_id FROM apd.solicitud WHERE id = '00000000-0000-4000-a000-000000000012' LIMIT 1))::text, true);
     UPDATE apd.solicitud SET estado = 'enviada' WHERE id = '00000000-0000-4000-a000-000000000012';`],
  ['Con su fotografía la solicitud se envía y la foto queda por confirmar', 'ok', null, `${SIN_FOTO}
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', '00000000-0000-4000-a000-000000000011', true);
     ${FOTO("'00000000-0000-4000-a000-000000000011'")}
     UPDATE apd.solicitud SET estado = 'enviada' WHERE id = '00000000-0000-4000-a000-000000000012';
     DO $$ BEGIN ASSERT (SELECT origen = 'en_linea' AND estado = 'pendiente' AND confirmada_por IS NULL FROM apd.fotografia
                          WHERE solicitante_id = '00000000-0000-4000-a000-000000000011' AND vigente); END $$;`],
  ['La fotografía sólo se admite como imagen', { sqlstate: '23514' }, null, FOTO(COTEJO_PERSONA, 'application/pdf')],
  ['Mientras nadie la confirma, la persona cambia su foto y la anterior queda guardada (hasta su depuración)', 'ok', null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', (${COTEJO_PERSONA})::text, true);
     ${FOTO(COTEJO_PERSONA)}
     DO $$ BEGIN
       ASSERT (SELECT count(*) FROM apd.fotografia WHERE solicitante_id = ${COTEJO_PERSONA} AND vigente) = 1;
       ASSERT (SELECT count(*) FROM apd.fotografia WHERE solicitante_id = ${COTEJO_PERSONA} AND NOT vigente) >= 1;
     END $$;`],
  // La fotografía anterior no se conserva (Liber, 21/12/2026, sobre R50): se borra a los 30 días o al confirmarse la nueva
  ['Al cambiar su foto, la base anota cuándo se sustituyó la anterior', 'ok', null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', (${COTEJO_PERSONA})::text, true);
     ${FOTO(COTEJO_PERSONA)}
     ${FOTO(COTEJO_PERSONA)}
     DO $$ BEGIN
       ASSERT (SELECT count(*) FROM apd.fotografia WHERE solicitante_id = ${COTEJO_PERSONA} AND NOT vigente AND sustituida_en = apd.ahora()) >= 1;
       ASSERT (SELECT sustituida_en IS NULL FROM apd.fotografia WHERE solicitante_id = ${COTEJO_PERSONA} AND vigente);
     END $$;`],
  ['La fecha de sustitución no se escribe a mano', { sqlstate: '42501' }, null, `
     UPDATE apd.fotografia SET sustituida_en = now() WHERE solicitante_id = ${COTEJO_PERSONA} AND vigente;`],
  ['La fotografía vigente no se borra', { codigo: 'foto_vigente' }, null, `
     DELETE FROM apd.fotografia WHERE solicitante_id = ${COTEJO_PERSONA} AND vigente;`],
  ['Antes de 30 días y sin confirmar la nueva, la anterior se conserva', { codigo: 'foto_en_plazo' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', (${COTEJO_PERSONA})::text, true);
     ${FOTO(COTEJO_PERSONA)}
     ${FOTO(COTEJO_PERSONA)}
     SELECT set_config('apd.usuario_tipo', 'personal', true);
     DELETE FROM apd.fotografia WHERE solicitante_id = ${COTEJO_PERSONA} AND NOT vigente AND sustituida_en = apd.ahora();`],
  ['Pasados 30 días, la depuración borra la anterior, deja la vigente y lo anota en la bitácora', 'ok', null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', (${COTEJO_PERSONA})::text, true);
     ${FOTO(COTEJO_PERSONA)}
     ${FOTO(COTEJO_PERSONA)}
     CREATE TEMP TABLE anterior AS SELECT archivo_clave FROM apd.fotografia WHERE solicitante_id = ${COTEJO_PERSONA} AND NOT vigente AND sustituida_en = apd.ahora();
     SELECT set_config('apd.ahora_simulado', (apd.ahora() + interval '29 days')::text, true);
     DO $$ BEGIN ASSERT NOT EXISTS (SELECT 1 FROM apd.depurar_fotografias() d JOIN anterior a USING (archivo_clave)); END $$;
     SELECT set_config('apd.ahora_simulado', (apd.ahora() + interval '1 day')::text, true);
     CREATE TEMP TABLE borradas AS SELECT * FROM apd.depurar_fotografias();
     DO $$ BEGIN
       ASSERT (SELECT count(*) FROM borradas JOIN anterior USING (archivo_clave)) = (SELECT count(*) FROM anterior);
       ASSERT NOT EXISTS (SELECT 1 FROM apd.fotografia f JOIN anterior USING (archivo_clave));
       ASSERT (SELECT count(*) FROM apd.fotografia WHERE solicitante_id = ${COTEJO_PERSONA} AND vigente) = 1;
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'foto_anterior_borrada' AND entidad_id = (${COTEJO_PERSONA})::text);
     END $$;`],
  ['Confirmada la nueva, la depuración borra las anteriores el mismo día', 'ok', null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', (${COTEJO_PERSONA})::text, true);
     ${FOTO(COTEJO_PERSONA)}
     SELECT set_config('apd.usuario_tipo', 'personal', true);
     UPDATE apd.fotografia SET estado = 'confirmada' WHERE solicitante_id = ${COTEJO_PERSONA} AND vigente;
     SELECT count(*) FROM apd.depurar_fotografias();
     DO $$ BEGIN
       ASSERT NOT EXISTS (SELECT 1 FROM apd.fotografia WHERE solicitante_id = ${COTEJO_PERSONA} AND NOT vigente);
       ASSERT (SELECT estado = 'confirmada' FROM apd.fotografia WHERE solicitante_id = ${COTEJO_PERSONA} AND vigente);
     END $$;`],
  // Pertenencia en todo lo que escribe la persona (P170, decisión de Liber del 21/12/2026)
  ['Pertenencia: la persona no carga la fotografía de otra cuenta', { codigo: 'no_es_de_la_persona' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', ${PERSONA_VIGENTE}::text, true);
     ${FOTO(COTEJO_PERSONA)}`],
  ['Pertenencia: la persona no carga documentos en la solicitud de otra', { codigo: 'no_es_de_la_persona' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', ${PERSONA_VIGENTE}::text, true);
     ${DOC_PEQUENO(BORRADOR, 'comprobante_domicilio')}`],
  ['Pertenencia: la persona no envía ni cambia la solicitud de otra', { codigo: 'no_es_de_la_persona' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', ${PERSONA_VIGENTE}::text, true);
     UPDATE apd.solicitud SET estado = 'enviada' WHERE id = ${BORRADOR};`],
  ['Pertenencia: la persona no abre una solicitud a nombre de otra', { codigo: 'no_es_de_la_persona' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', ${PERSONA_VIGENTE}::text, true);
     INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad, nivel_estudios) VALUES (${COTEJO_PERSONA}, 'poda', 'nueva', 'secundaria');`],
  ['Pertenencia: la persona no cambia el correo de otra cuenta', { codigo: 'no_es_de_la_persona' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', ${PERSONA_VIGENTE}::text, true);
     UPDATE apd.solicitante SET telefono = '5512345678' WHERE id = ${COTEJO_PERSONA};`],
  ['Pertenencia: sin el id de su cuenta en la sesión, la persona no escribe', { codigo: 'no_es_de_la_persona' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', '', true);
     ${FOTO(COTEJO_PERSONA)}`],
  // P100 (Liber, 21/12/2026): ya confirmada, la cambia mientras renueva, antes de su cotejo documental
  ['Al renovar, antes de su cotejo documental, la persona cambia su fotografía confirmada y queda por confirmar', 'ok', null, `
     CREATE TEMP TABLE r AS SELECT solicitante_id AS id FROM apd.solicitud
      WHERE modalidad = 'renovacion' AND estado IN ('borrador', 'enviada', 'con_observaciones', 'validada_en_linea') ORDER BY folio LIMIT 1;
     UPDATE apd.fotografia SET estado = 'confirmada' WHERE solicitante_id = (SELECT id FROM r) AND vigente AND estado = 'pendiente';
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', (SELECT id::text FROM r), true);
     ${FOTO('(SELECT id FROM r)')}
     DO $$ BEGIN ASSERT (SELECT estado = 'pendiente' AND origen = 'en_linea' FROM apd.fotografia WHERE solicitante_id = (SELECT id FROM r) AND vigente); END $$;`],
  ['La persona no confirma su propia fotografía', { codigo: 'foto_de_personal' }, null, `
     ${LA_PERSONA(COTEJO_PERSONA)}
     UPDATE apd.fotografia SET estado = 'confirmada' WHERE solicitante_id = ${COTEJO_PERSONA} AND vigente;`],
  ['Una fotografía no se cambia: se carga otra', { sqlstate: '42501' }, null, `
     UPDATE apd.fotografia SET archivo_clave = 'otra' WHERE solicitante_id = ${COTEJO_PERSONA} AND vigente;`],
  ['Sin fotografía confirmada no se concluye el cotejo', { codigo: 'foto_sin_confirmar' }, null, `
     UPDATE apd.solicitud SET estado = 'lista_para_curso' WHERE id = (SELECT id FROM apd.solicitud WHERE estado = 'validada_en_linea' ORDER BY folio LIMIT 1);`],
  ['Confirmada en el cotejo, la persona ya no cambia su foto', { codigo: 'foto_confirmada' }, null, `
     UPDATE apd.fotografia SET estado = 'confirmada' WHERE solicitante_id = ${COTEJO_PERSONA} AND vigente;
     DO $$ BEGIN ASSERT (SELECT confirmada_por = 'prueba.automatica' AND confirmada_en IS NOT NULL FROM apd.fotografia
                          WHERE solicitante_id = ${COTEJO_PERSONA} AND vigente); END $$;
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', (${COTEJO_PERSONA})::text, true);
     ${FOTO(COTEJO_PERSONA)}`],
  ['Con la foto tomada en el cotejo la cita concluye sin factura: queda por facturar y la persona recibe su expediente consecutivo', 'ok', DIA_CITA, `
     ${FOTO(COTEJO_PERSONA)}
     DO $$ BEGIN ASSERT (SELECT origen = 'cotejo' AND estado = 'confirmada' FROM apd.fotografia
                          WHERE solicitante_id = ${COTEJO_PERSONA} AND vigente); END $$;
     CREATE TEMP TABLE s AS SELECT id, solicitante_id FROM apd.solicitud WHERE estado = 'validada_en_linea' ORDER BY folio LIMIT 1;
     DO $$ BEGIN ASSERT (SELECT numero_expediente IS NULL FROM apd.solicitante WHERE id = (SELECT solicitante_id FROM s)); END $$;
     UPDATE apd.cita SET resultado = 'atendida' WHERE solicitud_id = (SELECT id FROM s) AND resultado = 'pendiente';
     UPDATE apd.solicitud SET estado = 'lista_para_curso' WHERE id = (SELECT id FROM s);
     DO $$ BEGIN
       ASSERT (SELECT numero_expediente FROM apd.solicitante WHERE id = (SELECT solicitante_id FROM s))
            = (SELECT 'EXP-2026-' || lpad((count(*))::text, 4, '0') FROM apd.solicitante WHERE numero_expediente IS NOT NULL);
       ASSERT EXISTS (SELECT 1 FROM apd.bandeja_facturacion WHERE solicitud_id = (SELECT id FROM s));
       ASSERT NOT EXISTS (SELECT 1 FROM apd.bandeja_demanda WHERE solicitud_id = (SELECT id FROM s));
     END $$;`],
  // ── Un correo, una cuenta (decisión 2026-10-17) ──
  ['Una cuenta nueva con el correo de otra cuenta activa se rechaza', { codigo: 'correo_registrado' }, null, `
     ${EN_LINEA}
     INSERT INTO apd.solicitante (curp, nombre, primer_apellido, correo, telefono, contrasena_hash)
     VALUES ('XAXX991231HNEXXX09', 'Caso', 'Prueba', (SELECT correo FROM apd.solicitante WHERE estado = 'activa' ORDER BY curp LIMIT 1),
             '0000000099', 'x');`],
  ['El correo se compara sin importar mayúsculas', { codigo: 'correo_registrado' }, null, `
     ${EN_LINEA}
     INSERT INTO apd.solicitante (curp, nombre, primer_apellido, correo, telefono, contrasena_hash)
     VALUES ('XAXX991231HNEXXX09', 'Caso', 'Prueba', upper((SELECT correo FROM apd.solicitante WHERE estado = 'activa' ORDER BY curp LIMIT 1)),
             '0000000099', 'x');`],
  ['Cambiar el correo al de otra cuenta activa se rechaza', { codigo: 'correo_registrado' }, null, `
     UPDATE apd.solicitante SET correo = (SELECT correo FROM apd.solicitante WHERE estado = 'activa' ORDER BY curp LIMIT 1)
      WHERE id = (SELECT id FROM apd.solicitante WHERE estado = 'activa' ORDER BY curp OFFSET 1 LIMIT 1);`],
  ['Activar una cuenta del registro anterior con el correo de otra cuenta activa se rechaza', { codigo: 'correo_registrado' }, null, `
     UPDATE apd.solicitante SET estado = 'activa', contrasena_hash = 'x',
            correo = (SELECT correo FROM apd.solicitante WHERE estado = 'activa' ORDER BY curp LIMIT 1)
      WHERE id = (SELECT id FROM apd.solicitante WHERE estado = 'sin_activar' ORDER BY curp LIMIT 1);`],
  ['Dos personas del registro anterior sin activar pueden compartir correo', 'ok', null, `
     ${COMO('migracion')}
     UPDATE apd.solicitante SET correo = (SELECT correo FROM apd.solicitante WHERE estado = 'sin_activar' ORDER BY curp LIMIT 1)
      WHERE id = (SELECT id FROM apd.solicitante WHERE estado = 'sin_activar' ORDER BY curp OFFSET 1 LIMIT 1);`],
  // ── Citas de cotejo (decisiones 2026-10-17) ──
  ['Al validar, la base crea la cita pendiente en la fecha asignada', 'ok', null, `DO $$ BEGIN
     ASSERT (SELECT count(*) FROM apd.solicitud s WHERE s.estado = 'validada_en_linea'
              AND NOT EXISTS (SELECT 1 FROM apd.cita c WHERE c.solicitud_id = s.id AND c.resultado IN ('pendiente', 'en_pausa') AND c.programada_en = s.cita_en)) = 0; END $$;`],
  ['Primera inasistencia: se le da una cita nueva', 'ok', DIA_CITA, `
     ${NO_SE_PRESENTO}
     UPDATE apd.solicitud SET cita_en = '2026-12-23 10:00-06' WHERE id = ${CITA_SOL};
     DO $$ BEGIN
       ASSERT (SELECT estado FROM apd.solicitud WHERE id = ${CITA_SOL}) = 'validada_en_linea';
       ASSERT (SELECT count(*) FROM apd.cita WHERE solicitud_id = ${CITA_SOL} AND resultado = 'pendiente' AND programada_en = '2026-12-23 10:00-06') = 1;
     END $$;`],
  ['Segunda inasistencia: la solicitud se cierra como concluida sin atender', 'ok', DIA_CITA, `
     CREATE TEMP TABLE s AS SELECT ${CITA_SOL} AS id;
     ${NO_SE_PRESENTO}
     UPDATE apd.solicitud SET cita_en = '2026-12-23 10:00-06' WHERE id = (SELECT id FROM s);
     SELECT set_config('apd.ahora_simulado', '2026-12-23 18:00:00-06', true);
     UPDATE apd.cita SET resultado = 'no_se_presento' WHERE solicitud_id = (SELECT id FROM s) AND resultado = 'pendiente';
     DO $$ BEGIN ASSERT (SELECT estado = 'concluida_sin_atender' AND motivo_cierre LIKE 'No se presentó a su cita de cotejo documental 2 veces%' FROM apd.solicitud WHERE id = (SELECT id FROM s)); END $$;`],
  ['Con la cita en pausa no se cambia la cita (ni con motivo: C8-B sólo reprograma la cita por atender)', { codigo: 'cita_abierta' }, DIA_CITA, `
     ${PAUSA_DOC}
     SELECT set_config('apd.motivo', 'Avisó por teléfono que ese día tiene trabajo.', true);
     UPDATE apd.solicitud SET cita_en = '2026-12-23 10:00-06' WHERE id = ${CITA_SOL};`],
  ['La persona no cambia su cita', { codigo: 'cita_de_personal' }, DIA_CITA, `
     ${NO_SE_PRESENTO}
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', ((SELECT solicitante_id FROM apd.solicitud WHERE id = ${CITA_SOL} LIMIT 1))::text, true);
     UPDATE apd.solicitud SET cita_en = '2026-12-23 10:00-06' WHERE id = ${CITA_SOL};`],
  ['Sin pago: otra cita, con el mismo monto', 'ok', DIA_CITA, `
     CREATE TEMP TABLE s AS SELECT id, pago_monto, pago_referencia FROM apd.solicitud WHERE id = ${CITA_SOL};
     UPDATE apd.cita SET resultado = 'sin_pago' WHERE solicitud_id = (SELECT id FROM s) AND resultado = 'pendiente';
     UPDATE apd.solicitud SET cita_en = '2026-12-23 10:00-06' WHERE id = (SELECT id FROM s);
     DO $$ BEGIN ASSERT (SELECT x.pago_monto IS NOT DISTINCT FROM s.pago_monto AND x.pago_referencia = s.pago_referencia
                          FROM apd.solicitud x JOIN s ON s.id = x.id); END $$;`],
  ['La persona no registra lo que pasó en su cita', { codigo: 'cita_de_personal' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true);
     UPDATE apd.cita SET resultado = 'atendida' WHERE solicitud_id = ${CITA_SOL} AND resultado = 'pendiente';`],
  ['Pausar sin marcar qué documento no coincide se rechaza', { codigo: 'cotejo_sin_documento' }, DIA_CITA, `
     UPDATE apd.cita SET resultado = 'en_pausa', observacion = 'El comprobante de domicilio no coincide.' WHERE solicitud_id = ${CITA_SOL} AND resultado = 'pendiente';`],
  ['En pausa, la persona carga el mismo día el documento que no coincidió y el cotejo se retoma', 'ok', '2026-12-15 10:30', `
     CREATE TEMP TABLE s AS SELECT ${CITA_SOL} AS id;
     ${PAUSA_DOC}
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', ((SELECT solicitante_id FROM apd.solicitud WHERE id = (SELECT id FROM s)))::text, true);
     ${DOC_PEQUENO('(SELECT id FROM s)', 'comprobante_domicilio')}
     SELECT set_config('apd.usuario_tipo', 'personal', true);
     UPDATE apd.documento SET estado = 'aceptado', revisado_por = 'prueba.automatica' WHERE solicitud_id = (SELECT id FROM s) AND requisito = 'comprobante_domicilio' AND vigente;
     UPDATE apd.cita SET resultado = 'atendida' WHERE solicitud_id = (SELECT id FROM s) AND resultado = 'en_pausa';
     DO $$ BEGIN ASSERT (SELECT count(*) FROM apd.documento WHERE solicitud_id = (SELECT id FROM s) AND requisito = 'comprobante_domicilio') = 2;
                  ASSERT (SELECT atendida_por = 'prueba.automatica' AND pausada_en IS NOT NULL FROM apd.cita WHERE solicitud_id = (SELECT id FROM s) AND resultado = 'atendida'); END $$;`],
  ['En pausa, sólo se carga el documento que no coincidió', { codigo: 'carga_fuera_de_turno' }, '2026-12-15 10:30', `
     ${PAUSA_DOC}
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', ((SELECT solicitante_id FROM apd.solicitud WHERE id = ${CITA_SOL}))::text, true);
     ${DOC_PEQUENO(CITA_SOL, 'identificacion_oficial')}`],
  ['La pausa no se retoma al día siguiente', { codigo: 'pausa_vencida' }, '2026-12-15 10:30', `
     ${PAUSA_DOC}
     SELECT set_config('apd.ahora_simulado', '2026-12-16 10:00:00-06', true);
     UPDATE apd.cita SET resultado = 'atendida' WHERE solicitud_id = ${CITA_SOL} AND resultado = 'en_pausa';`],
  ['Una pausa que no se retomó el día de la cita regresa con observaciones', 'ok', '2026-12-15 10:30', `
     CREATE TEMP TABLE s AS SELECT ${CITA_SOL} AS id;
     ${PAUSA_DOC}
     SELECT set_config('apd.ahora_simulado', '2026-12-16 08:00:00-06', true);
     -- también cierra la pausa vencida de los casos de prueba («pausa-vencida»)
     DO $$ BEGIN ASSERT apd.cerrar_pausas_vencidas() >= 1;
                  ASSERT (SELECT estado FROM apd.solicitud WHERE id = (SELECT id FROM s)) = 'con_observaciones'; END $$;`],
  ['Un documento que no coincide y no se trae hoy regresa con observaciones', 'ok', DIA_CITA, `
     CREATE TEMP TABLE s AS SELECT ${CITA_SOL} AS id;
     UPDATE apd.documento SET estado = 'con_observacion', observacion = 'El original tiene otra fecha.', revisado_por = 'prueba.automatica'
      WHERE solicitud_id = (SELECT id FROM s) AND requisito = 'comprobante_domicilio' AND vigente;
     UPDATE apd.cita SET resultado = 'con_observaciones', observacion = 'Comprobante de domicilio: el original tiene otra fecha.' WHERE solicitud_id = (SELECT id FROM s) AND resultado = 'pendiente';
     DO $$ BEGIN ASSERT (SELECT estado FROM apd.solicitud WHERE id = (SELECT id FROM s)) = 'con_observaciones'; END $$;`],
  ['No era la persona: no se atiende y la cuenta queda bloqueada', 'ok', DIA_CITA, `
     CREATE TEMP TABLE s AS SELECT id, solicitante_id FROM apd.solicitud WHERE id = ${CITA_SOL};
     UPDATE apd.cita SET resultado = 'no_es_la_persona', observacion = 'La identificación es de otra persona.' WHERE solicitud_id = (SELECT id FROM s) AND resultado = 'pendiente';
     DO $$ BEGIN ASSERT (SELECT estado = 'bloqueada' AND bloqueo_motivo = 'identidad' FROM apd.solicitante WHERE id = (SELECT solicitante_id FROM s)); END $$;`],
  ['No era la persona: sin lo que observó se rechaza', { sqlstate: '23514' }, DIA_CITA, `
     UPDATE apd.cita SET resultado = 'no_es_la_persona' WHERE solicitud_id = ${CITA_SOL} AND resultado = 'pendiente';`],
  ['La persona no se desbloquea a sí misma', { codigo: 'bloqueo_de_personal' }, DIA_CITA, `
     CREATE TEMP TABLE s AS SELECT id, solicitante_id FROM apd.solicitud WHERE id = ${CITA_SOL};
     UPDATE apd.cita SET resultado = 'no_es_la_persona', observacion = 'La identificación es de otra persona.' WHERE solicitud_id = (SELECT id FROM s) AND resultado = 'pendiente';
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', ((SELECT id FROM apd.solicitante WHERE id = (SELECT solicitante_id FROM s) LIMIT 1))::text, true);
     UPDATE apd.solicitante SET bloqueo_motivo = NULL, estado = 'activa' WHERE id = (SELECT solicitante_id FROM s);`],
  ['Bloqueada por identidad, la cuenta no se reactiva sin quitar el bloqueo', { codigo: 'bloqueo_por_identidad' }, DIA_CITA, `
     CREATE TEMP TABLE s AS SELECT id, solicitante_id FROM apd.solicitud WHERE id = ${CITA_SOL};
     UPDATE apd.cita SET resultado = 'no_es_la_persona', observacion = 'La identificación es de otra persona.' WHERE solicitud_id = (SELECT id FROM s) AND resultado = 'pendiente';
     UPDATE apd.solicitante SET estado = 'activa' WHERE id = (SELECT solicitante_id FROM s);`],
  // Auditoría C8, D4 (20/12/2026): «no es la persona» concluye la solicitud (art. 36) y la Dirección desbloquea con motivo
  ['No era la persona: la solicitud se concluye (art. 36)', 'ok', DIA_CITA, `
     CREATE TEMP TABLE s AS SELECT id, solicitante_id FROM apd.solicitud WHERE id = ${CITA_SOL};
     UPDATE apd.cita SET resultado = 'no_es_la_persona', observacion = 'La identificación es de otra persona.' WHERE solicitud_id = (SELECT id FROM s) AND resultado = 'pendiente';
     DO $$ BEGIN ASSERT (SELECT estado = 'concluida_sin_atender' AND motivo_cierre LIKE 'No era la persona%art. 36%' AND estado_antes_cierre = 'validada_en_linea'
                         FROM apd.solicitud WHERE id = (SELECT id FROM s)); END $$;`],
  ['La Dirección desbloquea la cuenta con motivo y queda en la bitácora', 'ok', DIA_CITA, `
     CREATE TEMP TABLE s AS SELECT id, solicitante_id FROM apd.solicitud WHERE id = ${CITA_SOL};
     UPDATE apd.cita SET resultado = 'no_es_la_persona', observacion = 'La identificación es de otra persona.' WHERE solicitud_id = (SELECT id FROM s) AND resultado = 'pendiente';
     SELECT set_config('apd.perfil', 'directivo', true), set_config('apd.motivo', 'Se presentó con su identificación original en la Dirección', true);
     UPDATE apd.solicitante SET bloqueo_motivo = NULL, estado = 'activa' WHERE id = (SELECT solicitante_id FROM s);
     DO $$ BEGIN ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'bloqueo' AND detalle LIKE 'desbloqueo%identificación original%'); END $$;`],
  ['Quien atiende el cotejo documental no desbloquea la cuenta', { codigo: 'desbloqueo_sin_permiso' }, DIA_CITA, `
     CREATE TEMP TABLE s AS SELECT id, solicitante_id FROM apd.solicitud WHERE id = ${CITA_SOL};
     UPDATE apd.cita SET resultado = 'no_es_la_persona', observacion = 'La identificación es de otra persona.' WHERE solicitud_id = (SELECT id FROM s) AND resultado = 'pendiente';
     SELECT set_config('apd.perfil', 'revision_cotejo', true), set_config('apd.motivo', 'Se presentó con su identificación original', true);
     UPDATE apd.solicitante SET bloqueo_motivo = NULL, estado = 'activa' WHERE id = (SELECT solicitante_id FROM s);`],
  ['Sin motivo la Dirección no desbloquea la cuenta', { codigo: 'desbloqueo_sin_motivo' }, DIA_CITA, `
     CREATE TEMP TABLE s AS SELECT id, solicitante_id FROM apd.solicitud WHERE id = ${CITA_SOL};
     UPDATE apd.cita SET resultado = 'no_es_la_persona', observacion = 'La identificación es de otra persona.' WHERE solicitud_id = (SELECT id FROM s) AND resultado = 'pendiente';
     SELECT set_config('apd.perfil', 'directivo', true), set_config('apd.motivo', 'Ya', true);
     UPDATE apd.solicitante SET bloqueo_motivo = NULL, estado = 'activa' WHERE id = (SELECT solicitante_id FROM s);`],
  ['Una cita cerrada no se reabre', { codigo: 'cita_cerrada' }, DIA_CITA, `
     ${NO_SE_PRESENTO}
     UPDATE apd.cita SET resultado = 'atendida' WHERE solicitud_id = ${CITA_SOL} AND resultado = 'no_se_presento';`],
  ['Sin la cita atendida no se concluye el cotejo', { codigo: 'cotejo_sin_cita' }, null, `
     CREATE TEMP TABLE s AS SELECT id, solicitante_id FROM apd.solicitud WHERE id = ${CITA_SOL};
     UPDATE apd.fotografia SET estado = 'confirmada' WHERE solicitante_id = (SELECT solicitante_id FROM s) AND vigente AND estado = 'pendiente';
     UPDATE apd.solicitud SET estado = 'lista_para_curso' WHERE id = (SELECT id FROM s);`],
  ['La cuenta no borra citas', { sqlstate: '42501' }, null, `DELETE FROM apd.cita;`],
  ['La cuenta no cambia la fecha de una cita: se asigna otra', { sqlstate: '42501' }, null, `UPDATE apd.cita SET programada_en = now();`],
  // Como administración: la cuenta del servicio ya no llama asignar_expediente (decisión 6, 2026-10-19); lo abre la regla del cotejo
  // Su segundo trámite es la renovación de su poda (la de dictaminador ya no: pide 2 años de poda, sesión del 23/10/2026)
  ['Un segundo trámite de la misma persona usa su mismo expediente', 'ok', '2027-10-27 10:00', `
     CREATE TEMP TABLE p AS SELECT s.solicitante_id, pe.numero_expediente, a.id AS acreditacion
       FROM apd.solicitud s JOIN apd.solicitante pe ON pe.id = s.solicitante_id JOIN apd.acreditacion a ON a.solicitud_id = s.id
      WHERE s.estado = 'acreditada' AND s.tipo_acreditacion = 'poda'
      ORDER BY s.folio LIMIT 1;
     CREATE TEMP TABLE c AS SELECT count(*) AS n FROM apd.solicitante WHERE numero_expediente IS NOT NULL;
     ${LA_PERSONA('(SELECT solicitante_id FROM p)')}
     INSERT INTO apd.solicitud (id, solicitante_id, tipo_acreditacion, modalidad, acreditacion_anterior_id, nivel_estudios)
     VALUES ('00000000-0000-4000-a000-000000000009', (SELECT solicitante_id FROM p), 'poda', 'renovacion', (SELECT acreditacion FROM p), 'preparatoria');
     SELECT apd.asignar_expediente((SELECT solicitante_id FROM p));
     DO $$ BEGIN
       ASSERT (SELECT numero_expediente FROM apd.solicitante WHERE id = (SELECT solicitante_id FROM p)) = (SELECT numero_expediente FROM p);
       ASSERT (SELECT count(*) FROM apd.solicitante WHERE numero_expediente IS NOT NULL) = (SELECT n FROM c);
     END $$;`, 'admin'],
  ['El número de expediente no se cambia', { sqlstate: '42501' }, null, `
     UPDATE apd.solicitante SET numero_expediente = 'X' WHERE numero_expediente IS NOT NULL;`],
  ['Al validar con cita, la solicitud recibe su referencia de pago', 'ok', null, `DO $$ BEGIN
     ASSERT NOT EXISTS (SELECT 1 FROM apd.solicitud WHERE estado = 'validada_en_linea' AND pago_referencia IS NULL);
     ASSERT (SELECT bool_and(pago_referencia = replace(folio, '-', '')) FROM apd.solicitud WHERE pago_referencia IS NOT NULL);
     ASSERT NOT EXISTS (SELECT 1 FROM apd.solicitud WHERE estado IN ('borrador', 'enviada') AND pago_referencia IS NOT NULL); END $$;`],
  ['Cada curso tiene su propio costo', 'ok', null, `DO $$ BEGIN
     ASSERT (SELECT count(DISTINCT pago_monto) FROM apd.curso) = 4; END $$;`],
  ['La administración actualiza el costo con la publicación que lo fija, y queda en la bitácora', 'ok', null, `
     SELECT set_config('apd.usuario_tipo', 'personal', true);
     SELECT set_config('apd.perfil', 'administracion', true), set_config('apd.motivo', 'Prueba automática', true);
     UPDATE apd.curso SET pago_monto = 2000, pago_vigente_desde = apd.hoy(), pago_fundamento = 'Gaceta de prueba'
      WHERE tipo_acreditacion = 'dictaminador' AND modalidad = 'nueva';
     DO $$ BEGIN ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'cambio_monto' AND detalle LIKE '%→ 2000.00%Gaceta de prueba%'); END $$;`],
  ['Un costo sin la publicación que lo fija se rechaza', { codigo: 'monto_sin_fundamento' }, null, `
     SELECT set_config('apd.usuario_tipo', 'personal', true);
     SELECT set_config('apd.perfil', 'administracion', true), set_config('apd.motivo', 'Prueba automática', true);
     UPDATE apd.curso SET pago_monto = 2000, pago_fundamento = '' WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva';`],
  ['La persona solicitante no cambia el costo', { codigo: 'monto_de_personal' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true);
     UPDATE apd.curso SET pago_monto = 1 WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva';`],
  ['Quien ya tiene cita conserva el monto que se le indicó, aunque cambie el costo', 'ok', null, `
     SELECT set_config('apd.usuario_tipo', 'personal', true);
     CREATE TEMP TABLE antes AS SELECT id, pago_monto FROM apd.solicitud WHERE pago_monto IS NOT NULL;
     SELECT set_config('apd.perfil', 'administracion', true), set_config('apd.motivo', 'Prueba automática', true);
     UPDATE apd.curso SET pago_monto = pago_monto + 500;
     DO $$ BEGIN
       ASSERT NOT EXISTS (SELECT 1 FROM apd.solicitud s JOIN antes a ON a.id = s.id WHERE s.pago_monto <> a.pago_monto);
       ASSERT EXISTS (SELECT 1 FROM apd.solicitud s JOIN apd.curso c USING (tipo_acreditacion, modalidad)
                       WHERE s.estado = 'validada_en_linea' AND s.pago_monto <> c.pago_monto);
     END $$;`],
  ['La referencia de pago no la escribe la cuenta del servicio', { sqlstate: '42501' }, null, `
     UPDATE apd.solicitud SET pago_referencia = 'X' WHERE estado = 'validada_en_linea';`],
  ['Un salto de estado no previsto se rechaza', { codigo: 'transicion_invalida' }, null, `
     UPDATE apd.solicitud SET estado = 'aprobada' WHERE id = ${BORRADOR};`],
  ['El folio no se cambia', { sqlstate: '42501' }, null, `
     UPDATE apd.solicitud SET folio = 'X' WHERE id = ${BORRADOR};`],

  // ── Documentos ──
  ['Un archivo de más de 5 MB se rechaza', { codigo: 'archivo_grande' }, null, `${DUENA_DE(BORRADOR)}${DOC_PEQUENO(BORRADOR, 'comprobante_domicilio', 5242881)}`],
  ['Un archivo de 5 MB exactos se acepta', 'ok', null, `${DUENA_DE(BORRADOR)}${DOC_PEQUENO(BORRADOR, 'comprobante_domicilio', 5242880)}`],
  ['No se cargan documentos en una solicitud enviada', { codigo: 'carga_fuera_de_turno' }, null, `${DUENA_DE(ENVIADA)}${DOC_PEQUENO(ENVIADA, 'comprobante_domicilio')}`],
  ['La revisión de un documento registra quién la hizo', { codigo: 'revision_sin_responsable' }, null, `
     UPDATE apd.documento SET estado = 'aceptado' WHERE solicitud_id = ${ENVIADA} AND vigente;`],

  // ── Grupos y cupos ──
  ['Un grupo no se confirma por debajo del mínimo (4 de 5)', { codigo: 'cupo_minimo' }, '2026-12-15 10:00', `
     ${PERFIL('capacitacion')}
     UPDATE apd.grupo SET instructor = 'i', sede = 's', fecha_inicio = '2026-12-28', hora_entrada = '09:00' WHERE id = ${GRUPO_INTEGRACION};
     UPDATE apd.grupo SET estado = 'confirmado' WHERE id = ${GRUPO_INTEGRACION};`],
  ['Un grupo nuevo copia los cupos vigentes del curso, y nunca pasa del máximo', { codigo: 'cupo_maximo' }, null, `
     ${CUPOS_CURSO('dictaminador', 'nueva', 1, 1)}
     INSERT INTO apd.grupo (id, tipo_acreditacion, modalidad, integracion) VALUES ('00000000-0000-4000-a000-000000000010', 'dictaminador', 'nueva', 'combinado');
     DO $$ BEGIN ASSERT (SELECT cupo_maximo FROM apd.grupo WHERE id = '00000000-0000-4000-a000-000000000010') = 1; END $$;
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id) SELECT solicitud_id, '00000000-0000-4000-a000-000000000010'
       FROM apd.bandeja_demanda WHERE tipo_acreditacion = 'dictaminador' AND modalidad = 'nueva' ORDER BY folio LIMIT 2;`],
  ['Un grupo nuevo es en la sede única, el Vivero Nezahualcóyotl (decisión 2026-10-16)', 'ok', null, `
     INSERT INTO apd.grupo (id, tipo_acreditacion, modalidad, integracion) VALUES ('00000000-0000-4000-a000-000000000013', 'dictaminador', 'nueva', 'combinado');
     DO $$ BEGIN ASSERT (SELECT sede FROM apd.grupo WHERE id = '00000000-0000-4000-a000-000000000013') = 'Vivero Nezahualcóyotl'; END $$;`],
  ['Los cupos de un grupo creado no cambian', { sqlstate: '42501' }, null, `
     UPDATE apd.grupo SET cupo_minimo = 1 WHERE id = ${GRUPO_INTEGRACION};`],
  // Configuración (13/12/2026): las reglas del curso quedan con el grupo al crearlo; un cambio del curso aplica a los grupos
  // nuevos y no a los ya creados (lineamientos, arts. 8 y 37)
  ['Un grupo nuevo copia la duración, la asistencia y la calificación del curso; los ya creados conservan las suyas', 'ok', null, `
     ${COMO_ADMINISTRACION}
     UPDATE apd.curso SET dias_duracion = 3, dias_minimos_asistencia = 2, calificacion_minima = 9 WHERE modalidad = 'nueva';
     ${DEJA_ADMINISTRACION}
     INSERT INTO apd.grupo (id, tipo_acreditacion, modalidad, integracion) VALUES ('00000000-0000-4000-a000-000000000014', 'dictaminador', 'nueva', 'combinado');
     DO $$ BEGIN
       ASSERT (SELECT (dias_duracion, dias_minimos_asistencia, calificacion_minima) FROM apd.grupo WHERE id = '00000000-0000-4000-a000-000000000014')
            = (3::smallint, 2::smallint, 9.0::numeric(3,1));
       ASSERT (SELECT (dias_duracion, dias_minimos_asistencia, calificacion_minima) FROM apd.grupo WHERE id = ${GRUPO_INTEGRACION})
            = (5::smallint, 4::smallint, 7.0::numeric(3,1));
     END $$;`],
  ['Las reglas de un grupo creado no cambian', { sqlstate: '42501' }, null, `
     UPDATE apd.grupo SET calificacion_minima = 6 WHERE id = ${GRUPO_INTEGRACION};`],
  ['Cambiar el curso con un grupo en marcha no le cambia el día del examen, la asistencia ni la calificación mínima', 'ok', '2026-12-11 20:00', `
     -- Con las del curso nuevo (3 días, los 3 obligatorios, 9.0), el examen del 11/12 sería el día 5 de un curso de 3, nadie
     -- tendría derecho y un 8 reprobaría. El grupo conserva las suyas: 5 días, 4 de asistencia y 7.0
     ${COMO_ADMINISTRACION}
     UPDATE apd.curso SET dias_duracion = 3, dias_minimos_asistencia = 3, calificacion_minima = 9 WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva';
     ${DEJA_ADMINISTRACION}
     ${CALIFICA} INSERT INTO apd.asistencia (inscripcion_id, dia, asistio, capturada_por)
     SELECT i.id, d, true, 'i' FROM apd.inscripcion i, generate_series(3, 5) d WHERE i.grupo_id = ${GRUPO_EN_CURSO} AND i.activa; ${VUELVE_A_ATENCION}
     CREATE TEMP TABLE caso AS SELECT i.id, i.solicitud_id FROM apd.inscripcion i
      WHERE i.grupo_id = ${GRUPO_EN_CURSO} AND i.activa
        AND (SELECT count(*) FROM apd.asistencia a WHERE a.inscripcion_id = i.id AND a.asistio) = 4 LIMIT 1;
     ${CALIFICA}
     INSERT INTO apd.examen (inscripcion_id, presentado_en, calificacion, capturado_por) SELECT id, '2026-12-11', 8, 'i' FROM caso;
     ${DEJA_DE_CALIFICAR}
     DO $$ BEGIN
       ASSERT (SELECT count(*) FROM caso) = 1;
       ASSERT (SELECT estado FROM apd.solicitud WHERE id = (SELECT solicitud_id FROM caso)) = 'acreditada';
     END $$;`],
  ['No se inscribe a alguien de otro curso', { codigo: 'otro_curso' }, null, `
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id) VALUES (${LISTA_DICT}, ${GRUPO_INTEGRACION});`],
  ['Un grupo específico sólo admite a su organización', { codigo: 'otra_organizacion' }, null, `
     INSERT INTO apd.grupo (id, tipo_acreditacion, modalidad, integracion, organizacion_id)
     VALUES ('00000000-0000-4000-a000-000000000011', 'poda', 'nueva', 'especifico', (SELECT id FROM apd.organizacion WHERE clave = 'iztapalapa'));
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id)
     SELECT solicitud_id, '00000000-0000-4000-a000-000000000011' FROM apd.bandeja_demanda
      WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva' AND organizacion LIKE 'Jardines%' LIMIT 1;`],
  // Nadie va a dos cursos a la vez (auditoría 2026-12-29, C7-06): la solicitud de dictaminación pasa a ser de una persona del grupo
  // de poda del 28/12
  ['No se inscribe a quien ya tiene otro curso en esas fechas', { codigo: 'persona_en_otro_curso' }, null, `
     ${DOS_CURSOS('2026-12-28')}
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id) SELECT id, '00000000-0000-4000-a000-000000000016' FROM dos_cursos;`, 'admin'],
  ['Con los cursos en semanas distintas, sí se inscribe', 'ok', null, `
     ${DOS_CURSOS('2027-01-04')}
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id) SELECT id, '00000000-0000-4000-a000-000000000016' FROM dos_cursos;`, 'admin'],
  ['La semana del grupo no se mueve si encima dos cursos de la misma persona', { codigo: 'persona_en_otro_curso' }, null, `
     ${DOS_CURSOS('2027-01-04')}
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id) SELECT id, '00000000-0000-4000-a000-000000000016' FROM dos_cursos;
     UPDATE apd.grupo SET fecha_inicio = '2026-12-28' WHERE id = '00000000-0000-4000-a000-000000000016';`, 'admin'],
  ['Un grupo en curso ya no recibe personas', { codigo: 'grupo_cerrado' }, null, `
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id)
     SELECT solicitud_id, ${GRUPO_EN_CURSO} FROM apd.bandeja_demanda WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva' LIMIT 1;`],
  ['Al cancelar un grupo, las personas regresan a la bandeja con su antigüedad', 'ok', null, `
     CREATE TEMP TABLE antes AS SELECT s.id, s.lista_para_curso_en FROM apd.solicitud s
       JOIN apd.inscripcion i ON i.solicitud_id = s.id AND i.activa WHERE i.grupo_id = ${GRUPO_INTEGRACION};
     UPDATE apd.grupo SET estado = 'cancelado', motivo_cancelacion = 'Prueba' WHERE id = ${GRUPO_INTEGRACION};
     DO $$ BEGIN
       ASSERT (SELECT count(*) FROM antes) = 4;
       ASSERT NOT EXISTS (SELECT 1 FROM antes a JOIN apd.solicitud s ON s.id = a.id
                           WHERE s.estado <> 'lista_para_curso' OR s.lista_para_curso_en <> a.lista_para_curso_en);
     END $$;`],
  // Decisiones 2026-10-17 (Liber): grupos combinados con cualquier mezcla; 7 días de anticipación; agregar personas a un
  // grupo confirmado hasta el día anterior al inicio
  ['Un grupo combinado admite cualquier mezcla de organizaciones e independientes', 'ok', '2026-12-15 10:00', `
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id)
     SELECT solicitud_id, ${GRUPO_INTEGRACION} FROM apd.bandeja_demanda
      WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva' AND organizacion IN ('Independiente', 'Comisión Federal de Electricidad (CFE)')
         OR (tipo_acreditacion = 'poda' AND modalidad = 'nueva' AND organizacion LIKE 'Jardines%');
     DO $$ BEGIN ASSERT (SELECT count(DISTINCT coalesce(s.organizacion_id::text, 'independiente')) FROM apd.inscripcion i
                          JOIN apd.solicitud s ON s.id = i.solicitud_id WHERE i.grupo_id = ${GRUPO_INTEGRACION} AND i.activa) >= 3; END $$;`],
  ['Un grupo no se confirma con menos de 7 días de anticipación', { codigo: 'anticipacion' }, '2026-12-15 10:00', `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba', true);
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id)
     SELECT solicitud_id, ${GRUPO_INTEGRACION} FROM apd.bandeja_demanda WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva' ORDER BY folio LIMIT 1;
     SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.grupo SET instructor = 'i', fecha_inicio = '2026-12-21', hora_entrada = '09:00' WHERE id = ${GRUPO_INTEGRACION};
     UPDATE apd.grupo SET estado = 'confirmado' WHERE id = ${GRUPO_INTEGRACION};`],
  ['Con 5 personas y 7 días de anticipación el grupo se confirma, y recibe personas hasta el día anterior', 'ok', '2026-12-15 10:00', `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba', true);
     CREATE TEMP TABLE g AS SELECT ${GRUPO_INTEGRACION} AS id;
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id)
     SELECT solicitud_id, (SELECT id FROM g) FROM apd.bandeja_demanda WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva' ORDER BY folio LIMIT 1;
     UPDATE apd.grupo SET instructor = 'i', fecha_inicio = '2026-12-28', hora_entrada = '09:00' WHERE id = (SELECT id FROM g);
     UPDATE apd.grupo SET estado = 'confirmado' WHERE id = (SELECT id FROM g);
     SELECT set_config('apd.ahora_simulado', '2026-12-27 18:00:00-06', true);
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id)
     SELECT solicitud_id, (SELECT id FROM g) FROM apd.bandeja_demanda WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva' ORDER BY folio LIMIT 1;`],
  ['El día que empieza el curso ya no se agregan personas al grupo confirmado', { codigo: 'grupo_por_iniciar' }, '2026-12-15 10:00', `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba', true);
     CREATE TEMP TABLE g AS SELECT ${GRUPO_INTEGRACION} AS id;
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id)
     SELECT solicitud_id, (SELECT id FROM g) FROM apd.bandeja_demanda WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva' ORDER BY folio LIMIT 1;
     UPDATE apd.grupo SET instructor = 'i', fecha_inicio = '2026-12-28', hora_entrada = '09:00' WHERE id = (SELECT id FROM g);
     UPDATE apd.grupo SET estado = 'confirmado' WHERE id = (SELECT id FROM g);
     SELECT set_config('apd.ahora_simulado', '2026-12-28 08:00:00-06', true);
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id)
     SELECT solicitud_id, (SELECT id FROM g) FROM apd.bandeja_demanda WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva' ORDER BY folio LIMIT 1;`],
  ['Un grupo no se confirma sin hora de entrada (P91)', { codigo: 'datos_para_confirmar' }, '2026-12-15 10:00', `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba', true);
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id)
     SELECT solicitud_id, ${GRUPO_INTEGRACION} FROM apd.bandeja_demanda WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva' ORDER BY folio LIMIT 1;
     UPDATE apd.grupo SET instructor = 'i', fecha_inicio = '2026-12-28', hora_entrada = NULL WHERE id = ${GRUPO_INTEGRACION};
     UPDATE apd.grupo SET estado = 'confirmado' WHERE id = ${GRUPO_INTEGRACION};`],
  ['Una baja que deja al grupo confirmado por debajo del mínimo lo regresa a integración, con su fecha', 'ok', '2026-12-15 10:00', `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba', true);
     CREATE TEMP TABLE g AS SELECT ${GRUPO_INTEGRACION} AS id;
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id)
     SELECT solicitud_id, (SELECT id FROM g) FROM apd.bandeja_demanda WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva' ORDER BY folio LIMIT 1;
     UPDATE apd.grupo SET instructor = 'i', fecha_inicio = '2026-12-28', hora_entrada = '09:00' WHERE id = (SELECT id FROM g);
     UPDATE apd.grupo SET estado = 'confirmado' WHERE id = (SELECT id FROM g);
     UPDATE apd.inscripcion SET activa = false, motivo_baja = 'Prueba' WHERE id = (SELECT id FROM apd.inscripcion WHERE grupo_id = (SELECT id FROM g) AND activa LIMIT 1);
     DO $$ BEGIN
       ASSERT (SELECT estado FROM apd.grupo WHERE id = (SELECT id FROM g)) = 'en_integracion';
       ASSERT (SELECT fecha_inicio FROM apd.grupo WHERE id = (SELECT id FROM g)) = '2026-12-28';
     END $$;`],
  // El lugar y las horas del grupo cerrado (decisión 2026-12-29): los que tuvo; el grupo que sigue toma los de «Configuración»
  ['El grupo que se cierra guarda su lugar y sus horas; un cambio posterior no los toca', 'ok', null, `
     ${CAMBIA('curso_lugar', 'Salón de prueba')} ${CAMBIA('examen_hora', '10:30')}
     UPDATE apd.grupo SET estado = 'cancelado', motivo_cancelacion = 'Prueba' WHERE id = ${GRUPO_INTEGRACION};
     ${CAMBIA('curso_lugar', 'Otro salón de prueba')} ${CAMBIA('examen_hora', '11:00')}
     DO $$ BEGIN
       ASSERT (SELECT (curso_lugar, hora_salida, examen_lugar, examen_hora) FROM apd.grupo WHERE id = ${GRUPO_INTEGRACION})
            = ('Salón de prueba'::text, '15:00'::time, 'Vivero Nezahualcóyotl'::text, '10:30'::time);
       ASSERT (SELECT (curso_lugar IS NULL) AND (examen_lugar IS NULL) FROM apd.grupo WHERE id = ${GRUPO_EN_CURSO});
       ASSERT (SELECT bool_and(curso_lugar = 'Aula de capacitación del Vivero Nezahualcóyotl') FROM apd.grupo WHERE estado = 'concluido');
     END $$;`],
  ['El lugar que guardó un grupo no lo cambia la API', { sqlstate: '42501' }, null, `
     UPDATE apd.grupo SET curso_lugar = 'Otro' WHERE estado = 'concluido';`],
  ['Cancelar un grupo exige motivo', { codigo: 'cancelacion_sin_motivo' }, null, `
     UPDATE apd.grupo SET estado = 'cancelado' WHERE id = ${GRUPO_INTEGRACION};`],

  // ── Asistencia y examen (grupo en curso desde el lunes 12/10; una persona faltó el día 1) ──
  ['No se captura asistencia de un día que no ha ocurrido', { codigo: 'dia_futuro' }, '2026-12-09 10:00', `
     ${CALIFICA} INSERT INTO apd.asistencia (inscripcion_id, dia, asistio, capturada_por)
     SELECT id, 4, true, 'i' FROM apd.inscripcion WHERE grupo_id = ${GRUPO_EN_CURSO} AND activa LIMIT 1; ${VUELVE_A_ATENCION}`],
  ['Sin la asistencia mínima no hay examen', { codigo: 'sin_derecho_examen' }, '2026-12-10 19:00', `
     ${CALIFICA}
     INSERT INTO apd.examen (inscripcion_id, presentado_en, calificacion, capturado_por)
     SELECT i.id, '2026-12-10', 9, 'i' FROM apd.inscripcion i
      WHERE i.grupo_id = ${GRUPO_EN_CURSO} AND i.activa
        AND EXISTS (SELECT 1 FROM apd.asistencia a WHERE a.inscripcion_id = i.id AND NOT a.asistio) LIMIT 1;
     ${DEJA_DE_CALIFICAR}`],
  ['Sin el pase de lista del día del examen no hay examen (P94)', { codigo: 'sin_pase_de_lista' }, '2026-12-11 20:00', `
     ${CALIFICA} INSERT INTO apd.asistencia (inscripcion_id, dia, asistio, capturada_por)
     SELECT i.id, d, true, 'i' FROM apd.inscripcion i, generate_series(3, 4) d WHERE i.grupo_id = ${GRUPO_EN_CURSO} AND i.activa; ${VUELVE_A_ATENCION}
     ${CALIFICA}
     INSERT INTO apd.examen (inscripcion_id, presentado_en, calificacion, capturado_por)
     SELECT i.id, '2026-12-11', 9, 'i' FROM apd.inscripcion i
      WHERE i.grupo_id = ${GRUPO_EN_CURSO} AND i.activa
        AND (SELECT count(*) FROM apd.asistencia a WHERE a.inscripcion_id = i.id AND a.asistio) = 4 LIMIT 1;
     ${DEJA_DE_CALIFICAR}`],
  ['El examen se presenta el último día del curso', { codigo: 'fecha_examen' }, '2026-12-11 20:00', `
     ${CALIFICA} INSERT INTO apd.asistencia (inscripcion_id, dia, asistio, capturada_por)
     SELECT i.id, d, true, 'i' FROM apd.inscripcion i, generate_series(3, 5) d WHERE i.grupo_id = ${GRUPO_EN_CURSO} AND i.activa; ${VUELVE_A_ATENCION}
     ${CALIFICA}
     INSERT INTO apd.examen (inscripcion_id, presentado_en, calificacion, capturado_por)
     SELECT i.id, '2026-12-10', 9, 'i' FROM apd.inscripcion i
      WHERE i.grupo_id = ${GRUPO_EN_CURSO} AND i.activa
        AND (SELECT count(*) FROM apd.asistencia a WHERE a.inscripcion_id = i.id AND a.asistio) = 5 LIMIT 1;
     ${DEJA_DE_CALIFICAR}`],
  // Deshacer el pase de lista (22/12/2026): sólo el del día del examen, sin examen capturado y con su renglón en la bitácora
  ['Deshacer el pase de lista: la persona vuelve a quedar por pasar lista, con lo que decía en la bitácora', 'ok', '2026-12-11 12:00', `${B0}
     ${CALIFICA} INSERT INTO apd.asistencia (inscripcion_id, dia, asistio, capturada_por) VALUES (${INS21}, 5, true, 'x'); ${VUELVE_A_ATENCION}
     ${CALIFICA} DELETE FROM apd.asistencia WHERE dia = 5 AND inscripcion_id = ${INS21}; ${VUELVE_A_ATENCION}
     ${MAS(1, 'asistencia')}
     DO $$ BEGIN
       ASSERT NOT EXISTS (SELECT 1 FROM apd.asistencia WHERE dia = 5 AND inscripcion_id = ${INS21});
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'asistencia' AND detalle LIKE 'Día 5: asistió → sin capturar%');
     END $$;
     ${CALIFICA} INSERT INTO apd.asistencia (inscripcion_id, dia, asistio, capturada_por) VALUES (${INS21}, 5, false, 'x'); ${VUELVE_A_ATENCION}`],
  ['La asistencia de otro día no se borra: se corrige', { codigo: 'solo_pase_de_lista' }, '2026-12-11 12:00', `
     ${CALIFICA} DELETE FROM apd.asistencia WHERE dia = 1 AND inscripcion_id = ${INS21}; ${VUELVE_A_ATENCION}`],
  ['Con el examen capturado, el pase de lista ya no se deshace', { codigo: 'asistencia_cerrada' }, '2026-12-11 20:00', `
     ${ASISTE21}
     ${CALIFICA}
     INSERT INTO apd.examen (inscripcion_id, presentado_en, calificacion, capturado_por) VALUES (${INS21}, '2026-12-11', 9, 'i');
     ${DEJA_DE_CALIFICAR}
     ${CALIFICA} DELETE FROM apd.asistencia WHERE dia = 5 AND inscripcion_id = ${INS21}; ${VUELVE_A_ATENCION}`],
  ['El pase de lista de un grupo concluido no se deshace', { codigo: 'grupo_no_en_curso' }, '2026-12-09 10:00', `
     ${CALIFICA} DELETE FROM apd.asistencia a USING apd.inscripcion i, apd.grupo g
      WHERE i.id = a.inscripcion_id AND g.id = i.grupo_id AND g.estado = 'concluido' AND a.dia = g.dias_duracion; ${VUELVE_A_ATENCION}`],
  ['La persona no deshace el pase de lista', { codigo: 'captura_de_personal' }, '2026-12-11 12:00', `
     ${CALIFICA} INSERT INTO apd.asistencia (inscripcion_id, dia, asistio, capturada_por) VALUES (${INS21}, 5, true, 'x'); ${VUELVE_A_ATENCION}
     SET LOCAL apd.usuario_tipo = 'solicitante';
     ${CALIFICA} DELETE FROM apd.asistencia WHERE dia = 5 AND inscripcion_id = ${INS21}; ${VUELVE_A_ATENCION}`],
  ['No se concluye un grupo con calificaciones pendientes', { codigo: 'faltan_calificaciones' }, '2026-12-11 20:00', `
     ${CALIFICA} INSERT INTO apd.asistencia (inscripcion_id, dia, asistio, capturada_por)
     SELECT i.id, d, true, 'i' FROM apd.inscripcion i, generate_series(3, 5) d WHERE i.grupo_id = ${GRUPO_EN_CURSO} AND i.activa; ${VUELVE_A_ATENCION}
     ${COMO('sistema', 'tarea-diaria')} ${PERFIL('')}
     UPDATE apd.grupo SET estado = 'concluido' WHERE id = ${GRUPO_EN_CURSO};`],
  ['Recorrido completo: cinco días, examen, conclusión, emisión y verificación', 'ok', '2026-12-11 20:00', `
     CREATE TEMP TABLE g AS SELECT ${GRUPO_EN_CURSO} AS id; -- el grupo deja de estar «en curso» a la mitad del caso
     -- quien faltó el día 1 falta también el día 2: 3 de 5, sin derecho a examen; los demás asisten todo
     ${CALIFICA} INSERT INTO apd.asistencia (inscripcion_id, dia, asistio, capturada_por)
     SELECT i.id, d, NOT (d = 3 AND EXISTS (SELECT 1 FROM apd.asistencia a WHERE a.inscripcion_id = i.id AND NOT a.asistio)), 'otro.instructor'
       FROM apd.inscripcion i, generate_series(3, 5) d WHERE i.grupo_id = (SELECT id FROM g) AND i.activa; ${VUELVE_A_ATENCION}
     ${CALIFICA}
     INSERT INTO apd.examen (inscripcion_id, presentado_en, calificacion, capturado_por)
     SELECT i.id, '2026-12-11', 8, 'i' FROM apd.inscripcion i
      WHERE i.grupo_id = (SELECT id FROM g) AND i.activa
        AND (SELECT count(*) FROM apd.asistencia a WHERE a.inscripcion_id = i.id AND a.asistio) >= 4;
     ${DEJA_DE_CALIFICAR}
     ${COMO('sistema', 'tarea-diaria')} ${PERFIL('')}
     UPDATE apd.grupo SET estado = 'concluido' WHERE id = (SELECT id FROM g);
     ${DEJA_DE_CALIFICAR}
     DO $$ BEGIN
       ASSERT (SELECT count(*) FROM apd.solicitud s JOIN apd.inscripcion i ON i.solicitud_id = s.id
                WHERE i.grupo_id = (SELECT id FROM g) AND s.estado = 'acreditada') = 9;
       ASSERT (SELECT count(*) FROM apd.solicitud s JOIN apd.inscripcion i ON i.solicitud_id = s.id
                WHERE i.grupo_id = (SELECT id FROM g) AND s.estado = 'sin_derecho_examen') = 1;
       ASSERT (SELECT bool_and(situacion = 'Vigente' AND vence_en = '2027-12-10') FROM apd.verificacion_publica
                WHERE emitida_en = '2026-12-11');
     END $$;`],
  ['Con 7.0 se aprueba poda; con 6.9 no (R34)', 'ok', '2026-12-11 20:00', `
     CREATE TEMP TABLE g AS SELECT ${GRUPO_EN_CURSO} AS id;
     ${CALIFICA} INSERT INTO apd.asistencia (inscripcion_id, dia, asistio, capturada_por)
     SELECT i.id, d, true, 'i' FROM apd.inscripcion i, generate_series(3, 5) d WHERE i.grupo_id = (SELECT id FROM g) AND i.activa; ${VUELVE_A_ATENCION}
     CREATE TEMP TABLE dos AS SELECT i.id, row_number() OVER (ORDER BY i.id) AS n FROM apd.inscripcion i
      WHERE i.grupo_id = (SELECT id FROM g) AND i.activa
        AND (SELECT count(*) FROM apd.asistencia a WHERE a.inscripcion_id = i.id AND a.asistio) = 5 LIMIT 2;
     ${CALIFICA_SISTEMA}
     INSERT INTO apd.examen (inscripcion_id, presentado_en, calificacion, capturado_por, origen)
     SELECT id, '2026-12-11', CASE n WHEN 1 THEN 7.0 ELSE 6.9 END, 'sistema-examen', 'examen_web' FROM dos;
     ${DEJA_DE_CALIFICAR}
     DO $$ BEGIN
       ASSERT (SELECT s.estado FROM apd.solicitud s JOIN apd.inscripcion i ON i.solicitud_id = s.id JOIN dos ON dos.id = i.id WHERE n = 1) = 'acreditada';
       ASSERT (SELECT s.estado FROM apd.solicitud s JOIN apd.inscripcion i ON i.solicitud_id = s.id JOIN dos ON dos.id = i.id WHERE n = 2) = 'no_acreditada';
     END $$;`],
  // La acreditación nace al aprobar, con la fecha del examen (arts. 11, 45 y 46; decisión de Liber del 29/12/2026)
  ['Al aprobar se emite sola: fecha del examen aunque la calificación se registre días después, un año y en «Verificar», sin entregar', 'ok', '2026-12-11 20:00', `
     CREATE TEMP TABLE g AS SELECT ${GRUPO_EN_CURSO} AS id;
     ${CALIFICA} INSERT INTO apd.asistencia (inscripcion_id, dia, asistio, capturada_por)
     SELECT i.id, d, true, 'i' FROM apd.inscripcion i, generate_series(3, 5) d WHERE i.grupo_id = (SELECT id FROM g) AND i.activa; ${VUELVE_A_ATENCION}
     CREATE TEMP TABLE dos AS SELECT i.id, i.solicitud_id, row_number() OVER (ORDER BY i.id) AS n FROM apd.inscripcion i
      WHERE i.grupo_id = (SELECT id FROM g) AND i.activa
        AND (SELECT count(*) FROM apd.asistencia a WHERE a.inscripcion_id = i.id AND a.asistio) = 5 LIMIT 2;
     SELECT set_config('apd.ahora_simulado', '2026-12-14 10:00-06', true);
     ${CALIFICA_SISTEMA}
     INSERT INTO apd.examen (inscripcion_id, presentado_en, calificacion, capturado_por, origen)
     SELECT id, '2026-12-11', CASE n WHEN 1 THEN 9 ELSE 5 END, 'sistema-examen', 'examen_web' FROM dos;
     ${DEJA_DE_CALIFICAR}
     DO $$ BEGIN
       ASSERT (SELECT a.emitida_en = '2026-12-11' AND a.vigente_desde = '2026-12-11' AND a.vence_en = '2027-12-10' AND a.entregada_en IS NULL
                 AND v.situacion = 'Vigente' AND v.emitida_en = '2026-12-11'
                 FROM apd.acreditacion a JOIN dos ON dos.solicitud_id = a.solicitud_id AND n = 1 JOIN apd.verificacion_publica v ON v.numero = a.numero);
       ASSERT NOT EXISTS (SELECT 1 FROM apd.acreditacion a JOIN dos ON dos.solicitud_id = a.solicitud_id AND n = 2);
     END $$;`],
  ['Toda acreditación del sistema lleva la fecha de su examen', 'ok', null, `DO $$ BEGIN
     ASSERT (SELECT count(*) > 0 AND bool_and(a.emitida_en = e.presentado_en) FROM apd.acreditacion a
               JOIN apd.inscripcion i ON i.solicitud_id = a.solicitud_id AND i.activa JOIN apd.examen e ON e.inscripcion_id = i.id WHERE a.origen = 'sistema'); END $$;`],
  ['Con la factura en parcialidades (gobierno) no se emite al aprobar; al liquidar la emite el personal, con la fecha de ese día', 'ok', '2026-12-09 12:00', `
     DO $$ BEGIN
       ASSERT (SELECT s.estado = 'aprobada' AND f.metodo_pago = 'PPD' FROM apd.solicitud s JOIN apd.factura f ON f.id = s.factura_id WHERE s.folio = 'APD-S-2026-00059');
       ASSERT NOT EXISTS (SELECT 1 FROM apd.acreditacion a JOIN apd.solicitud s ON s.id = a.solicitud_id WHERE s.folio = 'APD-S-2026-00059');
     END $$;
     ${PERFIL('revision_cotejo')}
     ${EMITE_APROBADA}
     DO $$ BEGIN ASSERT (SELECT emitida_en = '2026-12-09' AND vence_en = '2027-12-08' FROM apd.acreditacion WHERE solicitud_id = (SELECT id FROM ap)); END $$;`],
  ['Si la acreditación que renovaba se canceló, un recálculo que aprueba no la emite ni falla', 'ok', '2026-11-23 10:00', `
     CREATE TEMP TABLE x AS SELECT i.id AS ins, s.id AS sol, a.id AS acr, s.acreditacion_anterior_id AS ant FROM apd.acreditacion a
       JOIN apd.solicitud s ON s.id = a.solicitud_id JOIN apd.inscripcion i ON i.solicitud_id = s.id AND i.activa WHERE a.id = ${RENOVADA};
     SET LOCAL session_replication_role = replica;
     DELETE FROM apd.acreditacion WHERE id = (SELECT acr FROM x);
     UPDATE apd.examen SET calificacion = 6, origen = 'examen_web' WHERE inscripcion_id = (SELECT ins FROM x);
     UPDATE apd.solicitud SET estado = 'no_acreditada' WHERE id = (SELECT sol FROM x);
     UPDATE apd.acreditacion SET cancelada_en = now(), cancelada_por = 'x', cancelacion_motivo = 'Motivo de la prueba.', cancelacion_fundamento = 'x' WHERE id = (SELECT ant FROM x);
     SET LOCAL session_replication_role = origin;
     ${RECALCULA}
     UPDATE apd.examen SET calificacion = 9 WHERE inscripcion_id = (SELECT ins FROM x);
     DO $$ BEGIN
       ASSERT (SELECT estado FROM apd.solicitud WHERE id = (SELECT sol FROM x)) = 'aprobada';
       ASSERT NOT EXISTS (SELECT 1 FROM apd.acreditacion WHERE solicitud_id = (SELECT sol FROM x)); END $$;`, 'admin'],
  // Recalcular la calificación (P07; decisión de Liber del 20/12/2026, «Recalcular, sin escribir números»): nadie del
  // personal la escribe; sólo el examen en línea la recalcula con las respuestas guardadas, con motivo y dentro del plazo
  ['Con la acreditación emitida la calificación ya no se recalcula', { codigo: 'calificacion_emitida' }, null, `
     ${RECALCULA}
     UPDATE apd.examen SET calificacion = 10 WHERE inscripcion_id IN (SELECT i.id FROM apd.inscripcion i JOIN apd.solicitud s ON s.id = i.solicitud_id WHERE s.estado = 'acreditada');`],
  ['La Dirección no escribe una calificación: la recalcula el examen en línea', { codigo: 'calificacion_no_se_escribe' }, '2026-12-09 10:00', `
     ${CORRIGE('directivo', 'error_personal')}
     UPDATE apd.examen SET calificacion = 8.5 WHERE inscripcion_id = (SELECT i.id FROM apd.inscripcion i JOIN apd.solicitud s ON s.id = i.solicitud_id WHERE s.folio = 'APD-S-2026-00060' AND i.activa);`],
  ['La administración tampoco escribe una calificación', { codigo: 'calificacion_no_se_escribe' }, '2026-12-09 10:00', `
     ${CORRIGE('administracion', 'error_personal')}
     UPDATE apd.examen SET calificacion = 8.5 WHERE inscripcion_id = (SELECT i.id FROM apd.inscripcion i JOIN apd.solicitud s ON s.id = i.solicitud_id WHERE s.folio = 'APD-S-2026-00060' AND i.activa);`],
  ['Una calificación capturada a mano no se recalcula', { codigo: 'calificacion_no_se_escribe' }, '2026-12-09 10:00', `
     ${RECALCULA}
     UPDATE apd.examen SET calificacion = 8.5 WHERE inscripcion_id = (SELECT i.id FROM apd.inscripcion i JOIN apd.solicitud s ON s.id = i.solicitud_id WHERE s.folio = 'APD-S-2026-00060' AND i.activa);`],
  ['El examen en línea recalcula con la clave corregida: el resultado cambia y queda en «Corregir un dato»', 'ok', '2026-12-11 20:00', `
     ${EXAMEN_WEB}
     ${RECALCULA}
     UPDATE apd.examen SET calificacion = 7.5 WHERE inscripcion_id = (SELECT id FROM dos WHERE n = 2);
     DO $$ BEGIN
       ASSERT (SELECT s.estado FROM apd.solicitud s JOIN apd.inscripcion i ON i.solicitud_id = s.id JOIN dos ON dos.id = i.id WHERE n = 2) = 'acreditada';
       ASSERT (SELECT a.emitida_en = '2026-12-11' FROM apd.acreditacion a JOIN apd.inscripcion i ON i.solicitud_id = a.solicitud_id JOIN dos ON dos.id = i.id WHERE n = 2);
       ASSERT EXISTS (SELECT 1 FROM apd.correccion WHERE dato = 'calificacion' AND valor_anterior = '6.9' AND valor_nuevo = '7.5' AND pedida_en = 'recalculo' AND corregida_por = 'sistema-examen');
     END $$;`],
  ['El recálculo pide motivo', { codigo: 'correccion_sin_motivo' }, '2026-12-11 20:00', `
     ${EXAMEN_WEB}
     ${RECALCULA}
     SELECT set_config('apd.motivo', 'corta', true);
     UPDATE apd.examen SET calificacion = 7.5 WHERE inscripcion_id = (SELECT id FROM dos WHERE n = 2);`],
  ['Pasado el plazo la calificación ya no se recalcula', { codigo: 'calificacion_fuera_de_plazo' }, '2026-12-11 20:00', `
     ${EXAMEN_WEB}
     SELECT set_config('apd.ahora_simulado', '2027-01-15 10:00', true);
     ${RECALCULA}
     UPDATE apd.examen SET calificacion = 7.5 WHERE inscripcion_id = (SELECT id FROM dos WHERE n = 2);`],
  ['Del examen sólo se corrige la calificación', { codigo: 'campo_inmutable' }, '2026-12-09 10:00', `
     UPDATE apd.examen SET presentado_en = presentado_en - 1 WHERE inscripcion_id = (SELECT i.id FROM apd.inscripcion i JOIN apd.solicitud s ON s.id = i.solicitud_id WHERE s.folio = 'APD-S-2026-00060' AND i.activa);`, 'admin'],
  ['El resultado del examen no se cambia sin recalcular la calificación', { codigo: 'transicion_invalida' }, '2026-12-09 10:00', `
     UPDATE apd.solicitud SET estado = 'aprobada' WHERE folio = 'APD-S-2026-00060';`, 'admin'],
  // ── Salidas para lo que se registró por error (repaso de la auditoría C8, 23/12/2026) ──
  // Deshacer una entrega de credencial (C8-10)
  ['La Dirección deshace una entrega registrada por error: vuelve a estar por entregar y pide otra fotografía y otro comprobante', 'ok', null, `
     ${ENTREGADA}
     ${CORRIGE('directivo', 'error_personal')}
     UPDATE apd.acreditacion SET entregada_en = NULL WHERE id = (SELECT id FROM a);
     DO $$ BEGIN
       ASSERT (SELECT entregada_en IS NULL FROM apd.acreditacion WHERE id = (SELECT id FROM a));
       ASSERT (SELECT count(*) FROM apd.correccion WHERE dato = 'entrega' AND solicitud_id = (SELECT solicitud_id FROM a) AND valor_nuevo = 'Por entregar' AND perfil = 'directivo') = 1;
       ASSERT (SELECT count(*) FROM apd.documento WHERE solicitud_id = (SELECT solicitud_id FROM a) AND requisito IN ('foto_credencial', 'acuse_entrega') AND NOT vigente) = 2;
       ASSERT NOT EXISTS (SELECT 1 FROM apd.documento WHERE solicitud_id = (SELECT solicitud_id FROM a) AND requisito IN ('foto_credencial', 'acuse_entrega') AND vigente);
     END $$;
     ${PERFIL('revision_cotejo')}
     ${FOTO_DOC('(SELECT solicitud_id FROM a)')}
     ${DOC_PEQUENO('(SELECT solicitud_id FROM a)', 'acuse_entrega')}
     UPDATE apd.acreditacion SET entregada_en = apd.hoy() WHERE id = (SELECT id FROM a);
     DO $$ BEGIN ASSERT (SELECT entregada_en IS NOT NULL FROM apd.acreditacion WHERE id = (SELECT id FROM a)); END $$;`],
  ['Deshecha la entrega, no se vuelve a registrar con la fotografía anterior', { codigo: 'sin_foto_credencial' }, null, `
     ${ENTREGADA}
     ${CORRIGE('administracion', 'error_personal')}
     UPDATE apd.acreditacion SET entregada_en = NULL WHERE id = (SELECT id FROM a);
     UPDATE apd.acreditacion SET entregada_en = apd.hoy() WHERE id = (SELECT id FROM a);`],
  ['Quien entrega no deshace la entrega', { codigo: 'deshacer_entrega_sin_permiso' }, null, `
     ${ENTREGADA}
     ${CORRIGE('revision_cotejo', 'error_personal')}
     UPDATE apd.acreditacion SET entregada_en = NULL WHERE id = (SELECT id FROM a);`],
  ['Una entrega no se deshace sin motivo', { codigo: 'deshacer_entrega_sin_motivo' }, null, `
     ${ENTREGADA}
     ${CORRIGE('directivo', 'error_personal')}
     SELECT set_config('apd.motivo', 'Error', true);
     UPDATE apd.acreditacion SET entregada_en = NULL WHERE id = (SELECT id FROM a);`],
  ['Una entrega no se deshace si la persona ya pidió reponer la credencial', { codigo: 'entrega_con_reposicion' }, null, `
     ${ENTREGADA}
     SELECT set_config('apd.usuario_tipo', 'solicitante', true);
     ${REPOSICION_DET('(SELECT id FROM a)')}
     SELECT set_config('apd.usuario_tipo', 'personal', true);
     ${CORRIGE('directivo', 'error_personal')}
     UPDATE apd.acreditacion SET entregada_en = NULL WHERE id = (SELECT id FROM a);`],
  // Correo y teléfono en la bitácora (C8-09)
  ['El cambio de correo y el de teléfono quedan en la bitácora, con el anterior y el nuevo', 'ok', null, `
     CREATE TEMP TABLE p AS SELECT id, correo FROM apd.solicitante WHERE estado = 'activa' ORDER BY curp LIMIT 1;
     ${COMO('solicitante')} SELECT set_config('apd.solicitante_id', (SELECT id::text FROM p), true);
     ${B0}
     UPDATE apd.solicitante SET correo = 'correo.nuevo@ejemplo.local', telefono = '0000000077' WHERE id = (SELECT id FROM p);
     ${MAS(2, 'contacto')}
     DO $$ BEGIN ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'contacto' AND entidad_id = (SELECT id::text FROM p) AND detalle = format('correo %s → correo.nuevo@ejemplo.local', (SELECT correo FROM p))); END $$;`],
  // Quitar una factura cargada en la solicitud equivocada (caso 2)
  ['Facturación quita una factura equivocada: la solicitud vuelve a estar por facturar y el folio fiscal queda libre', 'ok', null, `
     CREATE TEMP TABLE s AS SELECT id FROM apd.solicitud WHERE id = ${POR_FACTURAR};
     ${COMO_FACTURACION}
     ${DOC_PEQUENO('(SELECT id FROM s)', 'factura_pago')}
     ${FACTURA('(SELECT id FROM s)')}
     ${CORRIGE('facturacion', 'error_personal')}
     UPDATE apd.solicitud SET factura_id = NULL WHERE id = (SELECT id FROM s);
     DO $$ BEGIN
       ASSERT (SELECT factura_id IS NULL AND estado = 'lista_para_curso' FROM apd.solicitud WHERE id = (SELECT id FROM s));
       ASSERT (SELECT retirada_en IS NOT NULL AND retirada_por = 'prueba.automatica' AND length(retiro_motivo) >= 10 FROM apd.factura WHERE id = '00000000-0000-4000-f000-000000000001');
       ASSERT (SELECT count(*) FROM apd.correccion WHERE dato = 'factura_quitada' AND solicitud_id = (SELECT id FROM s) AND valor_nuevo = 'Sin factura') = 1;
       ASSERT NOT EXISTS (SELECT 1 FROM apd.documento WHERE solicitud_id = (SELECT id FROM s) AND requisito = 'factura_pago' AND vigente);
     END $$;
     ${FACTURA('(SELECT id FROM s)', { id: '00000000-0000-4000-f000-000000000002' })}
     DO $$ BEGIN ASSERT (SELECT count(*) FROM apd.factura WHERE folio_fiscal = (SELECT folio_fiscal FROM apd.factura WHERE id = '00000000-0000-4000-f000-000000000001')) = 2; END $$;`],
  ['Una factura no se quita sin motivo', { codigo: 'quitar_factura_sin_motivo' }, null, `
     ${FACTURA(POR_FACTURAR)}
     UPDATE apd.solicitud SET factura_id = NULL WHERE factura_id = '00000000-0000-4000-f000-000000000001';`],
  ['Quien revisa no quita una factura', { codigo: 'factura_de_facturacion' }, null, `
     ${FACTURA(POR_FACTURAR)}
     ${CORRIGE('revision_cotejo', 'error_personal')}
     UPDATE apd.solicitud SET factura_id = NULL WHERE factura_id = '00000000-0000-4000-f000-000000000001';`],
  ['Con grupo, la factura ya no se quita', { codigo: 'factura_fuera_de_turno' }, null, `
     ${CORRIGE('facturacion', 'error_personal')}
     UPDATE apd.solicitud SET factura_id = NULL WHERE id = (SELECT id FROM apd.solicitud WHERE estado = 'inscrita' AND factura_id IS NOT NULL ORDER BY folio LIMIT 1);`],
  ['Una factura quitada no se vuelve a ligar', { codigo: 'factura_retirada' }, null, `
     CREATE TEMP TABLE s AS SELECT id FROM apd.solicitud WHERE id = ${POR_FACTURAR};
     ${FACTURA('(SELECT id FROM s)')}
     ${CORRIGE('facturacion', 'error_personal')}
     UPDATE apd.solicitud SET factura_id = NULL WHERE id = (SELECT id FROM s);
     UPDATE apd.solicitud SET factura_id = '00000000-0000-4000-f000-000000000001' WHERE id = (SELECT id FROM s);`],
  ['Una factura no se quita directamente de su tabla', { codigo: 'factura_inmutable' }, null, `
     UPDATE apd.factura SET retirada_en = now(), retirada_por = 'x', retiro_motivo = 'Quitada a mano, sin la regla' WHERE id = (SELECT id FROM apd.factura LIMIT 1);`, 'admin'],
  ['La factura de gobierno que ampara a varias personas se quita sólo de una y sigue valiendo para las demás', 'ok', null, `
     ${GOBIERNO_2}
     SET LOCAL session_replication_role = origin;
     ${COMO_FACTURACION}
     ${FACTURA_ALTA('(SELECT id FROM g ORDER BY folio LIMIT 1)', { total: 999999, rfcReceptor: 'EJEM760707AB1', nombre: 'ALCALDIA EJEMPLO' })}
     UPDATE apd.solicitud SET factura_id = '00000000-0000-4000-f000-000000000001' WHERE id = (SELECT id FROM g ORDER BY folio LIMIT 1);
     UPDATE apd.solicitud SET factura_id = '00000000-0000-4000-f000-000000000001' WHERE id = (SELECT id FROM g ORDER BY folio DESC LIMIT 1);
     ${CORRIGE('facturacion', 'error_personal')}
     UPDATE apd.solicitud SET factura_id = NULL WHERE id = (SELECT id FROM g ORDER BY folio LIMIT 1);
     DO $$ BEGIN
       ASSERT (SELECT retirada_en IS NULL FROM apd.factura WHERE id = '00000000-0000-4000-f000-000000000001');
       ASSERT (SELECT count(*) FROM apd.solicitud WHERE factura_id = '00000000-0000-4000-f000-000000000001') = 1;
     END $$;`, 'admin'],
  // Regresar un cotejo documental concluido por error (caso 4)
  ['La Dirección regresa un cotejo documental concluido por error a «Cita asignada», con una cita nueva', 'ok', '2026-12-09 10:00', `
     CREATE TEMP TABLE s AS SELECT id, lista_para_curso_en FROM apd.solicitud WHERE id = ${POR_FACTURAR};
     ${CORRIGE('directivo', 'error_personal')}
     UPDATE apd.solicitud SET estado = 'validada_en_linea', cita_en = '2026-12-14 10:00-06' WHERE id = (SELECT id FROM s);
     DO $$ BEGIN
       ASSERT (SELECT estado = 'validada_en_linea' AND lista_para_curso_en = (SELECT lista_para_curso_en FROM s) FROM apd.solicitud WHERE id = (SELECT id FROM s));
       ASSERT (SELECT count(*) FROM apd.cita WHERE solicitud_id = (SELECT id FROM s) AND resultado = 'pendiente') = 1;
       ASSERT EXISTS (SELECT 1 FROM apd.correccion WHERE dato = 'estado_solicitud' AND solicitud_id = (SELECT id FROM s) AND pedida_en = 'error_personal');
     END $$;
     -- El cotejo se repite completo: la cita anterior no sirve para concluirlo otra vez
     SELECT set_config('apd.ahora_simulado', '2026-12-14 10:00-06', true);
     ${PERFIL('revision_cotejo')}
     UPDATE apd.cita SET resultado = 'atendida' WHERE solicitud_id = (SELECT id FROM s) AND resultado = 'pendiente';
     UPDATE apd.solicitud SET estado = 'lista_para_curso' WHERE id = (SELECT id FROM s);`],
  ['Regresado el cotejo documental, sin atender la cita nueva no se concluye', { codigo: 'cotejo_sin_cita' }, '2026-12-09 10:00', `
     CREATE TEMP TABLE s AS SELECT id FROM apd.solicitud WHERE id = ${POR_FACTURAR};
     ${CORRIGE('directivo', 'error_personal')}
     UPDATE apd.solicitud SET estado = 'validada_en_linea', cita_en = '2026-12-14 10:00-06' WHERE id = (SELECT id FROM s);
     UPDATE apd.solicitud SET estado = 'lista_para_curso' WHERE id = (SELECT id FROM s);`],
  ['Quien coteja no regresa un cotejo documental concluido', { codigo: 'regresar_cotejo_sin_permiso' }, '2026-12-09 10:00', `
     ${CORRIGE('revision_cotejo', 'error_personal')}
     UPDATE apd.solicitud SET estado = 'validada_en_linea', cita_en = '2026-12-14 10:00-06' WHERE id = ${POR_FACTURAR};`],
  ['Un cotejo documental no se regresa sin motivo', { codigo: 'regresar_cotejo_sin_motivo' }, '2026-12-09 10:00', `
     ${CORRIGE('directivo', 'error_personal')}
     SELECT set_config('apd.motivo', 'Error', true);
     UPDATE apd.solicitud SET estado = 'validada_en_linea', cita_en = '2026-12-14 10:00-06' WHERE id = ${POR_FACTURAR};`],
  ['Un cotejo documental se regresa con una cita nueva', { codigo: 'regresar_cotejo_sin_cita' }, '2026-12-09 10:00', `
     ${CORRIGE('directivo', 'error_personal')}
     UPDATE apd.solicitud SET estado = 'validada_en_linea' WHERE id = ${POR_FACTURAR};`],
  ['Con grupo, el cotejo documental ya no se regresa', { codigo: 'transicion_invalida' }, '2026-12-09 10:00', `
     ${CORRIGE('directivo', 'error_personal')}
     UPDATE apd.solicitud SET estado = 'validada_en_linea', cita_en = '2026-12-14 10:00-06' WHERE id = (SELECT id FROM apd.solicitud WHERE estado = 'inscrita' ORDER BY folio LIMIT 1);`],
  // Cancelar una reposición (caso 6)
  ['La persona cancela la reposición que pidió, con motivo', 'ok', '2026-12-09 12:00', `
     ${COMO('solicitante', 'persona@ejemplo.local')} ${DUENA(REPOS('solicitada'))}
     CREATE TEMP TABLE r AS SELECT id FROM apd.reposicion WHERE estado = 'solicitada' ORDER BY solicitada_en LIMIT 1;
     UPDATE apd.reposicion SET estado = 'cancelada', observacion = 'Cancelada por la persona: la encontró.' WHERE id = (SELECT id FROM r);
     DO $$ BEGIN ASSERT (SELECT estado = 'cancelada' FROM apd.reposicion WHERE id = (SELECT id FROM r)); END $$;`],
  ['El perfil directivo tampoco cancela una reposición', { codigo: 'reposicion_solo_consulta' }, '2026-12-09 12:00', `
     ${PERFIL('directivo')}
     UPDATE apd.reposicion SET estado = 'cancelada', observacion = 'Cancelada a petición de la persona.' WHERE estado = 'solicitada';`],
  // Una pausa cuyo documento ya cargó la persona y nadie retomó
  ['Una pausa con el documento ya cargado que no se retomó no detiene el cierre de la noche', 'ok', '2026-12-15 10:30', `
     CREATE TEMP TABLE s AS SELECT ${CITA_SOL} AS id;
     ${PAUSA_DOC}
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', ((SELECT solicitante_id FROM apd.solicitud WHERE id = (SELECT id FROM s)))::text, true);
     ${DOC_PEQUENO('(SELECT id FROM s)', 'comprobante_domicilio')}
     SELECT set_config('apd.usuario_tipo', 'personal', true);
     SELECT set_config('apd.ahora_simulado', '2026-12-16 08:00:00-06', true);
     DO $$ BEGIN
       PERFORM apd.cerrar_pausas_vencidas();
       ASSERT (SELECT estado FROM apd.solicitud WHERE id = (SELECT id FROM s)) = 'con_observaciones';
       ASSERT (SELECT estado = 'con_observacion' AND observacion LIKE 'Lo cargaste durante tu cita%' FROM apd.documento
                WHERE solicitud_id = (SELECT id FROM s) AND requisito = 'comprobante_domicilio' AND vigente);
     END $$;`],
  // Reabrir una solicitud cerrada por un error del personal (auditoría C8, D3, 20/12/2026)
  ['La Dirección reabre una rechazada por error: regresa a revisión y queda en «Corregir un dato»', 'ok', '2026-12-09 10:00', `
     ${CORRIGE('directivo', 'error_personal')}
     UPDATE apd.solicitud SET estado = 'enviada' WHERE folio = 'APD-S-2026-00049';
     DO $$ BEGIN
       ASSERT (SELECT estado = 'enviada' AND motivo_cierre IS NULL AND estado_antes_cierre IS NULL FROM apd.solicitud WHERE folio = 'APD-S-2026-00049');
       ASSERT EXISTS (SELECT 1 FROM apd.correccion WHERE dato = 'estado_solicitud' AND valor_anterior LIKE 'Rechazada (%' AND valor_nuevo = 'En revisión documental' AND pedida_en = 'error_personal');
     END $$;`],
  ['Quien revisa no reabre una solicitud', { codigo: 'reabrir_sin_permiso' }, '2026-12-09 10:00', `
     ${CORRIGE('revision_cotejo', 'error_personal')}
     UPDATE apd.solicitud SET estado = 'enviada' WHERE folio = 'APD-S-2026-00049';`],
  ['La persona no reabre su solicitud', { codigo: 'transicion_invalida' }, '2026-12-09 10:00', `
     ${COMO('solicitante')}
     SELECT set_config('apd.solicitante_id', ((SELECT solicitante_id FROM apd.solicitud WHERE folio = 'APD-S-2026-00049' LIMIT 1))::text, true);
     UPDATE apd.solicitud SET estado = 'enviada' WHERE folio = 'APD-S-2026-00049';`],
  ['Al reabrir, la solicitud regresa a donde estaba', { codigo: 'reabrir_destino' }, '2026-12-09 10:00', `
     ${CORRIGE('directivo', 'error_personal')}
     UPDATE apd.solicitud SET estado = 'validada_en_linea', cita_en = '2026-12-14 10:00-06' WHERE folio = 'APD-S-2026-00049';`],
  ['Sin motivo no se reabre', { codigo: 'reabrir_sin_motivo' }, '2026-12-09 10:00', `
     ${CORRIGE('directivo', 'error_personal')}
     SELECT set_config('apd.motivo', 'Error', true);
     UPDATE apd.solicitud SET estado = 'enviada' WHERE folio = 'APD-S-2026-00049';`],
  ['Pasados los días hábiles del plazo ya no se reabre', { codigo: 'reabrir_fuera_de_plazo' }, '2026-12-09 10:00', `
     ${CORRIGE('directivo', 'error_personal')}
     UPDATE apd.solicitud SET estado = 'enviada' WHERE folio = 'APD-S-2026-00063';`],
  ['Cerrada por oportunidades agotadas, dentro del plazo regresa a revisión', 'ok', '2026-11-12 10:00', `
     ${CORRIGE('administracion', 'error_personal')}
     UPDATE apd.solicitud SET estado = 'enviada' WHERE folio = 'APD-S-2026-00063';`],
  ['Cerrada por inasistencias, se reabre con una cita nueva', { codigo: 'reabrir_sin_cita' }, '2026-12-09 10:00', `
     ${CORRIGE('directivo', 'error_personal')}
     UPDATE apd.solicitud SET estado = 'validada_en_linea' WHERE folio = 'APD-S-2026-00054';`],
  ['Reabierta por inasistencias, la última deja de contar y nace la cita nueva', 'ok', '2026-12-09 10:00', `
     ${CORRIGE('directivo', 'error_personal')}
     UPDATE apd.solicitud SET estado = 'validada_en_linea', cita_en = '2026-12-14 10:00-06' WHERE folio = 'APD-S-2026-00054';
     DO $$ BEGIN
       ASSERT (SELECT count(*) FROM apd.cita c JOIN apd.solicitud s ON s.id = c.solicitud_id WHERE s.folio = 'APD-S-2026-00054' AND c.anulada) = 1;
       ASSERT (SELECT count(*) FROM apd.cita c JOIN apd.solicitud s ON s.id = c.solicitud_id WHERE s.folio = 'APD-S-2026-00054' AND c.resultado = 'no_se_presento' AND NOT c.anulada)
              < (SELECT valor::integer FROM apd.parametro WHERE clave = 'inasistencias_cotejo_maximas');
       ASSERT EXISTS (SELECT 1 FROM apd.cita c JOIN apd.solicitud s ON s.id = c.solicitud_id WHERE s.folio = 'APD-S-2026-00054' AND c.resultado = 'pendiente');
     END $$;`],
  ['Una inasistencia no se anula a mano', { codigo: 'inasistencia_anulada' }, '2026-12-09 10:00', `
     UPDATE apd.cita SET anulada = true WHERE resultado = 'no_se_presento';`, 'admin'],
  ['Sin derecho a examen por un error de asistencia, regresa a la espera de grupo y sale del grupo concluido', 'ok', '2026-11-10 10:00', `
     ${CORRIGE('directivo', 'error_personal')}
     UPDATE apd.solicitud SET estado = 'lista_para_curso' WHERE folio = 'APD-S-2026-00010';
     DO $$ BEGIN ASSERT NOT EXISTS (SELECT 1 FROM apd.inscripcion i JOIN apd.solicitud s ON s.id = i.solicitud_id WHERE s.folio = 'APD-S-2026-00010' AND i.activa); END $$;`],
  ['Si la persona ya inició otra solicitud de esa acreditación, no se reabre', { codigo: 'reabrir_con_otra_activa' }, '2026-12-09 10:00', `
     ${LA_PERSONA(`(SELECT solicitante_id FROM apd.solicitud WHERE folio = 'APD-S-2026-00049')`)}
     INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad, adscripcion, factura_con_datos, nivel_estudios)
     SELECT solicitante_id, tipo_acreditacion, modalidad, 'independiente', true, nivel_estudios FROM apd.solicitud WHERE folio = 'APD-S-2026-00049';
     ${COMO('personal')} ${CORRIGE('directivo', 'error_personal')}
     UPDATE apd.solicitud SET estado = 'enviada' WHERE folio = 'APD-S-2026-00049';`],
  ['El instructor puede cambiar durante el curso (lo cambia Capacitación) y queda en la bitácora (R26)', 'ok', null, `
     ${PERFIL('capacitacion')}
     UPDATE apd.grupo SET instructor = 'instructor.suplente' WHERE id = ${GRUPO_EN_CURSO};
     DO $$ BEGIN ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'cambio_instructor' AND detalle LIKE '%instructor.suplente'); END $$;`],
  ['La sede no cambia con el curso iniciado', { codigo: 'grupo_cerrado' }, null, `
     UPDATE apd.grupo SET sede = 'Otra' WHERE id = ${GRUPO_EN_CURSO};`],
  ['Cupo de 5 a 25 en los cuatro cursos (R23 y R24)', 'ok', null, `DO $$ BEGIN
     ASSERT (SELECT bool_and(cupo_minimo = 5 AND cupo_maximo = 25) FROM apd.curso); END $$;`],
  ['El curso de renovación dura un día', 'ok', null, `DO $$ BEGIN
     ASSERT (SELECT bool_and(dias_duracion = 1 AND dias_minimos_asistencia = 1) FROM apd.curso WHERE modalidad = 'renovacion');
     ASSERT (SELECT bool_and(dias_duracion = 5) FROM apd.curso WHERE modalidad = 'nueva'); END $$;`],
  ['En una renovación sólo son obligatorios la constancia fiscal y el pago (R46)', 'ok', null, `DO $$ BEGIN
     ASSERT (SELECT array_agg(requisito ORDER BY requisito) FROM apd.requisito_curso rc JOIN apd.requisito r ON r.clave = rc.requisito
              WHERE modalidad = 'renovacion' AND tipo_acreditacion = 'dictaminador' AND obligatorio AND forma = 'documento'
                AND momento IN ('en_linea', 'cotejo', 'facturacion'))
            = ARRAY['constancia_situacion_fiscal', 'factura_pago']; END $$;`],
  ['La poda vigente se exige al iniciar, no al enviar (R05)', 'ok', '2027-07-27 10:00', `
     -- La solicitud de dictaminador con observaciones se inició con poda vigente (vence el 05/07/2027).
     -- Se reenvía el 1/06/2027, con la poda ya vencida: el envío se acepta.
     CREATE TEMP TABLE s AS SELECT id FROM apd.solicitud WHERE estado = 'con_observaciones' AND tipo_acreditacion = 'dictaminador';
     DO $$ BEGIN ASSERT NOT apd.poda_vigente((SELECT solicitante_id FROM apd.solicitud WHERE id = (SELECT id FROM s))); END $$;
     ${DUENA_DE('(SELECT id FROM s)')}
     ${DOC_PEQUENO('(SELECT id FROM s)', 'comprobantes_experiencia')}
     UPDATE apd.solicitud SET estado = 'enviada' WHERE id = (SELECT id FROM s);`],
  ['No se emite la acreditación de una solicitud no aprobada', { codigo: 'solicitud_no_aprobada' }, null, `
     INSERT INTO apd.acreditacion (solicitante_id, tipo_acreditacion, solicitud_id)
     SELECT solicitante_id, 'poda', id FROM apd.solicitud WHERE id = ${BORRADOR};`],
  ['Una acreditación emitida no se modifica', { sqlstate: '42501' }, null, `
     UPDATE apd.acreditacion SET vence_en = vence_en + 30 WHERE numero = 'PD-2026-0001';`],
  ['Sin la fotografía de la credencial no se registra la entrega', { codigo: 'sin_foto_credencial' }, null, `
     UPDATE apd.acreditacion SET entregada_en = apd.hoy() WHERE origen = 'sistema' AND entregada_en IS NULL AND numero LIKE 'PD-2026-%';`],
  ['La fotografía de la credencial sólo se admite como imagen', { codigo: 'formato_no_admitido' }, null,
     FOTO_DOC("(SELECT solicitud_id FROM apd.acreditacion WHERE origen = 'sistema' AND entregada_en IS NULL LIMIT 1)", 'application/pdf')],
  ['Con la foto pero sin comprobante de recepción firmado no se registra la entrega', { codigo: 'sin_acuse_entrega' }, null, `
     CREATE TEMP TABLE a AS SELECT id, solicitud_id FROM apd.acreditacion WHERE origen = 'sistema' AND entregada_en IS NULL LIMIT 1;
     ${FOTO_DOC("(SELECT solicitud_id FROM a)")}
     UPDATE apd.acreditacion SET entregada_en = apd.hoy() WHERE id = (SELECT id FROM a);`],
  ['La persona solicitante no carga el comprobante de recepción', { codigo: 'carga_de_personal' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', ((SELECT solicitante_id FROM apd.solicitud WHERE id = (SELECT solicitud_id FROM apd.acreditacion WHERE origen = 'sistema' AND entregada_en IS NULL LIMIT 1)))::text, true);
     ${DOC_PEQUENO("(SELECT solicitud_id FROM apd.acreditacion WHERE origen = 'sistema' AND entregada_en IS NULL LIMIT 1)", 'acuse_entrega')}`],
  ['Con la foto de la credencial y el comprobante firmado se registra la entrega', 'ok', null, `
     CREATE TEMP TABLE a AS SELECT id, solicitud_id FROM apd.acreditacion WHERE origen = 'sistema' AND entregada_en IS NULL LIMIT 1;
     ${FOTO_DOC("(SELECT solicitud_id FROM a)")}
     ${DOC_PEQUENO("(SELECT solicitud_id FROM a)", 'acuse_entrega')}
     UPDATE apd.acreditacion SET entregada_en = apd.hoy() WHERE id = (SELECT id FROM a);
     DO $$ BEGIN ASSERT (SELECT entregada_en IS NOT NULL FROM apd.acreditacion WHERE id = (SELECT id FROM a)); END $$;`],
  ['La entrega se registra una sola vez', { codigo: 'entrega_ya_registrada' }, null, `
     UPDATE apd.acreditacion SET entregada_en = '2026-11-26' WHERE entregada_en IS NOT NULL AND numero LIKE 'PD-2026-%';`],

  // ── Cuentas ──
  ['No hay dos cuentas con la misma CURP', { sqlstate: '23505' }, null, `
     ${EN_LINEA}
     INSERT INTO apd.solicitante (curp, nombre, primer_apellido, correo, telefono, contrasena_hash)
     SELECT curp, 'Otra', 'Persona', 'otra@ejemplo.local', '0000000098', 'x' FROM apd.solicitante LIMIT 1;`],
  ['Una CURP con formato inválido se rechaza', { sqlstate: '23514' }, null, `
     ${EN_LINEA}
     INSERT INTO apd.solicitante (curp, nombre, primer_apellido, correo, telefono, contrasena_hash)
     VALUES ('ABC123', 'Otra', 'Persona', 'otra@ejemplo.local', '0000000098', 'x');`],
  ['Una CURP con dígito verificador incorrecto se rechaza, igual que en el formulario', { sqlstate: '23514' }, null, `
     ${EN_LINEA}
     INSERT INTO apd.solicitante (curp, nombre, primer_apellido, correo, telefono, contrasena_hash)
     VALUES ('XAXX991231HNEXXX01', 'Otra', 'Persona', 'otra@ejemplo.local', '0000000098', 'x');`],
  ['La persona no corrige su propia CURP', { codigo: 'curp_sin_motivo' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', ((SELECT id FROM apd.solicitante WHERE id = ${PERSONA_VIGENTE} LIMIT 1))::text, true);
     UPDATE apd.solicitante SET curp = 'XAXX991230HNEXXX08' WHERE id = ${PERSONA_VIGENTE};`],
  ['La Secretaría corrige una CURP con motivo, y queda en la bitácora y en el registro de correcciones', 'ok', null, `
     ${CORRIGE('revision_cotejo', 'cita')}
     UPDATE apd.solicitante SET curp = 'XAXX991230HNEXXX08' WHERE id = ${PERSONA_VIGENTE};
     DO $$ BEGIN ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'correccion_curp' AND detalle LIKE '%Error de captura%');
     ASSERT (SELECT count(*) FROM apd.correccion WHERE dato = 'curp' AND valor_nuevo = 'XAXX991230HNEXXX08' AND pedida_en = 'cita'
               AND corregida_por = 'prueba.automatica' AND perfil = 'revision_cotejo' AND solicitante_id = ${PERSONA_VIGENTE}) = 1; END $$;`],
  // «Corregir un dato» (D1-D3 de Liber, 20/12/2026): el nombre ya no se cambia sin control ni rastro
  ['La persona no corrige su propio nombre: lo pide a la Secretaría', { codigo: 'dato_de_la_secretaria' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', (${PERSONA_VIGENTE})::text, true);
     UPDATE apd.solicitante SET primer_apellido = 'OTRO' WHERE id = ${PERSONA_VIGENTE};`],
  ['La Secretaría corrige un nombre sin motivo: no se puede', { codigo: 'correccion_sin_motivo' }, null, `
     SELECT set_config('apd.perfil', 'revision_cotejo', true), set_config('apd.pedida_en', 'soporte', true);
     UPDATE apd.solicitante SET primer_apellido = 'OTRO' WHERE id = ${PERSONA_VIGENTE};`],
  ['La Secretaría corrige un nombre sin decir dónde lo pidió la persona: no se puede', { codigo: 'correccion_sin_origen' }, null, `
     SELECT set_config('apd.perfil', 'revision_cotejo', true), set_config('apd.motivo', 'Error de captura en el apellido', true);
     UPDATE apd.solicitante SET primer_apellido = 'OTRO' WHERE id = ${PERSONA_VIGENTE};`],
  ['Un perfil que no está en perfiles_corrigen_datos no corrige nombres', { codigo: 'correccion_sin_permiso' }, null, `
     ${CORRIGE('facturacion', 'soporte')}
     UPDATE apd.solicitante SET primer_apellido = 'OTRO' WHERE id = ${PERSONA_VIGENTE};`],
  ['La Secretaría corrige un nombre con motivo: queda antes y después, en mayúsculas', 'ok', null, `
     ${CORRIGE('administracion', 'soporte')}
     UPDATE apd.solicitante SET primer_apellido = 'gonzález' WHERE id = ${PERSONA_VIGENTE};
     DO $$ BEGIN ASSERT (SELECT valor_nuevo LIKE '%GONZÁLEZ%' AND valor_anterior <> valor_nuevo AND pedida_en = 'soporte'
                           FROM apd.correccion WHERE dato = 'nombre' AND solicitante_id = ${PERSONA_VIGENTE});
     ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'correccion_nombre' AND entidad_id = (${PERSONA_VIGENTE})::text); END $$;`],
  ['Cambiar el correo o el teléfono no es una corrección: no pide motivo ni deja renglón', 'ok', null, `
     CREATE TEMP TABLE antes AS SELECT count(*) AS n FROM apd.correccion;
     ${COMO('solicitante')} SELECT set_config('apd.solicitante_id', ${PERSONA_VIGENTE}::text, true);
     UPDATE apd.solicitante SET telefono = '5512345678' WHERE id = ${PERSONA_VIGENTE};
     DO $$ BEGIN ASSERT (SELECT count(*) FROM apd.correccion) = (SELECT n FROM antes); END $$;`],
  ['La cuenta del servicio no escribe correcciones a mano ni llama la función', { sqlstate: '42501' }, null, `
     INSERT INTO apd.correccion (solicitante_id, dato, motivo, pedida_en, corregida_por)
     VALUES (${PERSONA_VIGENTE}, 'nombre', 'Prueba de escritura directa', 'cita', 'x');`],
  ['La función de correcciones no se llama directo, sólo desde una regla', { codigo: 'bitacora_directa' }, null, `
     SELECT apd.anotar_correccion(${PERSONA_VIGENTE}, NULL, 'nombre', 'a', 'b');`],
  ['Un dato del catálogo que todavía no está activo no se corrige', { codigo: 'dato_no_corregible' }, null, `
     ${CORRIGE('revision_cotejo', 'cita')}
     UPDATE apd.dato_corregible SET activo = false WHERE clave = 'nombre';
     UPDATE apd.solicitante SET primer_apellido = 'OTRO' WHERE id = ${PERSONA_VIGENTE};`, 'postgres'],
  // Adscripción en cada solicitud (decisión 2026-12-11): ya no es dato de la cuenta
  ['La institución es del tipo de adscripción elegido', { codigo: 'adscripcion_no_coincide' }, null, `
     ${DUENA_DE(BORRADOR)}
     UPDATE apd.solicitud SET adscripcion = 'alcaldia', organizacion_id = (SELECT id FROM apd.organizacion WHERE clave = 'cfe') WHERE id = ${BORRADOR};`],
  ['Quien dice estar adscrita lleva su institución; la independiente no', { sqlstate: '23514' }, null, `
     ${DUENA_DE(BORRADOR)}
     UPDATE apd.solicitud SET adscripcion = 'privada', organizacion_id = NULL WHERE id = ${BORRADOR};`],
  ['La persona cambia la adscripción de su solicitud mientras es borrador', 'ok', null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', (SELECT solicitante_id::text FROM apd.solicitud WHERE id = ${BORRADOR}), true);
     UPDATE apd.solicitud SET adscripcion = 'alcaldia', organizacion_id = (SELECT id FROM apd.organizacion WHERE clave = 'tlalpan') WHERE id = ${BORRADOR};
     DO $$ BEGIN ASSERT (SELECT adscripcion = 'alcaldia' FROM apd.solicitud WHERE id = ${BORRADOR}); END $$;`],
  ['La cuenta ya no guarda adscripción: no tiene sus columnas', 'ok', null, `DO $$ BEGIN
     ASSERT NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'apd' AND table_name = 'solicitante'
                         AND column_name IN ('adscripcion', 'organizacion_id')); END $$;`],
  // Perfil del dictaminador (decisión 2026-10-15): nivel, carrera y estatus; la base calcula perfil y experiencia mínima
  ['Licenciatura titulada en una carrera principal pide 2 años (la carrera se liga al catálogo)', 'ok', null, `
     ${DUENA_DE(DICT_OBS)}
     UPDATE apd.solicitud SET nivel_estudios = 'licenciatura', estatus_estudios = 'titulado', carrera = 'biologia' WHERE id = ${DICT_OBS};
     DO $$ BEGIN ASSERT (SELECT perfil_academico = 'licenciatura_afin' AND experiencia_minima = 2
                                AND carrera_id = (SELECT id FROM apd.carrera WHERE nombre = 'Biología')
                           FROM apd.solicitud WHERE estado = 'con_observaciones' AND tipo_acreditacion = 'dictaminador' ORDER BY folio LIMIT 1); END $$;`],
  ['Con carta de pasante se piden 5 años: con menos no se envía', { codigo: 'experiencia_insuficiente' }, null, `
     ${DUENA_DE(DICT_OBS)}
     UPDATE apd.solicitud SET nivel_estudios = 'licenciatura', estatus_estudios = 'concluido', carrera = 'Biología', anios_experiencia = 3 WHERE id = ${DICT_OBS};
     UPDATE apd.solicitud SET estado = 'enviada' WHERE id = ${DICT_OBS};`],
  // Decisión de Liber del 14/12/2026: con carrera por clasificar o perfil que no cumple, menos años no impiden enviar
  ['Carrera por clasificar con 3 años se envía: el mínimo lo fija la Secretaría al revisar', 'ok', null, `
     ${DUENA_DE(DICT_OBS)}
     UPDATE apd.solicitud SET nivel_estudios = 'licenciatura', estatus_estudios = 'titulado', carrera = 'Arboricultura Urbana Aplicada', anios_experiencia = 3 WHERE id = ${DICT_OBS};
     UPDATE apd.solicitud SET estado = 'enviada' WHERE id = ${DICT_OBS};
     DO $$ BEGIN ASSERT EXISTS (SELECT 1 FROM apd.solicitud WHERE tipo_acreditacion = 'dictaminador' AND perfil_academico = 'por_clasificar'
                                  AND anios_experiencia = 3 AND estado = 'enviada'); END $$;`],
  // Al corregir sólo cambia lo observado (Liber, 14/12/2026). APD-S-2026-00061: poda con el domicilio observado y lo
  // demás aceptado; APD-S-2026-00041: con la constancia de situación fiscal observada
  ['Al corregir no cambia la adscripción', { codigo: 'correccion_solo_observado' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', (SELECT solicitante_id::text FROM apd.solicitud WHERE folio = 'APD-S-2026-00041'), true);
     UPDATE apd.solicitud SET adscripcion = 'independiente', organizacion_id = NULL WHERE folio = 'APD-S-2026-00041';`],
  ['Al corregir no cambian los estudios si no se observó el comprobante de estudios', { codigo: 'correccion_solo_observado' }, null, `
     ${DUENA_DE(SOL61)}
     UPDATE apd.solicitud SET nivel_estudios = 'preparatoria', carrera_tecnica = NULL WHERE folio = 'APD-S-2026-00061';`],
  ['Al corregir, con el comprobante de estudios observado, sí cambian los estudios', 'ok', null, `
     ${ESTUDIOS_OBSERVADOS}
     ${DUENA_DE(DICT_OBS)}
     UPDATE apd.solicitud SET nivel_estudios = 'maestria', estatus_estudios = 'titulado', carrera = 'Ciencias Forestales' WHERE id = ${DICT_OBS};`],
  ['Al corregir no cambia la factura si no se observó la constancia', { codigo: 'correccion_solo_observado' }, null, `
     ${DUENA_DE(SOL61)}
     UPDATE apd.solicitud SET factura_con_datos = false WHERE folio = 'APD-S-2026-00061';`],
  ['Al corregir, con la constancia observada, la factura puede pasar a público en general', 'ok', null, `
     ${DUENA_DE(`(SELECT id FROM apd.solicitud WHERE folio = 'APD-S-2026-00041')`)}
     UPDATE apd.solicitud SET factura_con_datos = false WHERE folio = 'APD-S-2026-00041';`],
  ['Al corregir no se vuelve a cargar un documento aceptado', { codigo: 'correccion_solo_observado' }, null, `${DUENA_DE(SOL61)}${DOC_PEQUENO(`(SELECT id FROM apd.solicitud WHERE folio = 'APD-S-2026-00061')`, 'identificacion_oficial')}`],
  ['Al corregir se carga el documento observado', 'ok', null, `${DUENA_DE(SOL61)}${DOC_PEQUENO(`(SELECT id FROM apd.solicitud WHERE folio = 'APD-S-2026-00061')`, 'comprobante_domicilio')}`],
  ['Licenciatura trunca queda «no cumple», pero se envía: la revisa el personal', 'ok', null, `
     ${DUENA_DE(DICT_OBS)}
     UPDATE apd.solicitud SET nivel_estudios = 'licenciatura', estatus_estudios = 'trunco', carrera = 'Biología' WHERE id = ${DICT_OBS};
     UPDATE apd.solicitud SET estado = 'enviada' WHERE id = ${DICT_OBS};
     DO $$ BEGIN ASSERT (SELECT perfil_academico = 'no_cumple' AND estado = 'enviada' FROM apd.solicitud WHERE folio =
       (SELECT folio FROM apd.solicitud WHERE tipo_acreditacion = 'dictaminador' AND perfil_academico = 'no_cumple' ORDER BY folio LIMIT 1)); END $$;`],
  ['Licenciatura no afín con maestría en un área afín pide 2 años', 'ok', null, `
     ${DUENA_DE(DICT_OBS)}
     UPDATE apd.solicitud SET nivel_estudios = 'maestria', estatus_estudios = 'titulado', carrera = 'Ciencias Forestales' WHERE id = ${DICT_OBS};
     DO $$ BEGIN ASSERT (SELECT perfil_academico = 'licenciatura_afin' AND experiencia_minima = 2
                           FROM apd.solicitud WHERE estado = 'con_observaciones' AND tipo_acreditacion = 'dictaminador' ORDER BY folio LIMIT 1); END $$;`],
  ['Con preparatoria no se guardan carrera ni situación, y no cumple el perfil', 'ok', null, `
     ${DUENA_DE(DICT_OBS)}
     UPDATE apd.solicitud SET nivel_estudios = 'preparatoria', estatus_estudios = 'titulado', carrera = 'Biología' WHERE id = ${DICT_OBS};
     DO $$ BEGIN ASSERT (SELECT carrera IS NULL AND estatus_estudios IS NULL AND perfil_academico = 'no_cumple' AND experiencia_minima = 5
                           FROM apd.solicitud WHERE estado = 'con_observaciones' AND tipo_acreditacion = 'dictaminador' ORDER BY folio LIMIT 1); END $$;`],
  ['Poda: se guardan nivel y carrera, sin la situación de la licenciatura (sesión del 23/10/2026) ni perfil', 'ok', null, `
     ${DUENA_DE(BORRADOR)}
     UPDATE apd.solicitud SET nivel_estudios = 'licenciatura', carrera = 'Biología', estatus_estudios = 'titulado' WHERE id = ${BORRADOR};
     DO $$ BEGIN ASSERT (SELECT nivel_estudios = 'licenciatura' AND carrera = 'Biología' AND carrera_id IS NOT NULL
                                AND estatus_estudios IS NULL AND perfil_academico IS NULL
                           FROM apd.solicitud WHERE estado = 'borrador' LIMIT 1); END $$;`],
  ['Con licenciatura, sin la situación de los estudios no se envía', { codigo: 'faltan_estudios' }, null, `
     ${DUENA_DE(DICT_OBS)}
     UPDATE apd.solicitud SET nivel_estudios = 'licenciatura', carrera = 'Biología', estatus_estudios = NULL WHERE id = ${DICT_OBS};
     UPDATE apd.solicitud SET estado = 'enviada' WHERE id = ${DICT_OBS};`],
  ['Sin nivel de estudios no se envía (poda y dictaminador)', { codigo: 'faltan_estudios' }, null, `
     ${DUENA_DE(DICT_OBS)}
     UPDATE apd.solicitud SET nivel_estudios = NULL WHERE id = ${DICT_OBS};
     UPDATE apd.solicitud SET estado = 'enviada' WHERE id = ${DICT_OBS};`],
  ['Con carrera técnica, sin decir cuál no se envía', { codigo: 'faltan_estudios' }, null, `
     ${DUENA_DE(DICT_OBS)}
     UPDATE apd.solicitud SET nivel_estudios = 'tecnica', carrera_tecnica = '  ' WHERE id = ${DICT_OBS};
     UPDATE apd.solicitud SET estado = 'enviada' WHERE id = ${DICT_OBS};`],
  ['La carrera técnica se escribe sin catálogo y se descarta con otro nivel', 'ok', null, `
     ${DUENA_DE(DICT_OBS)}
     UPDATE apd.solicitud SET nivel_estudios = 'tecnica', carrera_tecnica = 'Técnico  en jardinería' WHERE id = ${DICT_OBS};
     DO $$ BEGIN ASSERT (SELECT carrera_tecnica = 'Técnico en jardinería' AND carrera IS NULL AND carrera_id IS NULL
                           FROM apd.solicitud WHERE estado = 'con_observaciones' AND tipo_acreditacion = 'dictaminador' ORDER BY folio LIMIT 1); END $$;
     DO $$ BEGIN ASSERT NOT EXISTS (SELECT 1 FROM apd.carrera WHERE nombre ILIKE 'Técnico%'); END $$;
     UPDATE apd.solicitud SET nivel_estudios = 'preparatoria' WHERE id = ${DICT_OBS};
     DO $$ BEGIN ASSERT (SELECT carrera_tecnica IS NULL
                           FROM apd.solicitud WHERE estado = 'con_observaciones' AND tipo_acreditacion = 'dictaminador' ORDER BY folio LIMIT 1); END $$;`],
  ['Carrera técnica pide 5 años', 'ok', null, `
     ${DUENA_DE(DICT_OBS)}
     UPDATE apd.solicitud SET nivel_estudios = 'tecnica', carrera_tecnica = 'Técnico forestal' WHERE id = ${DICT_OBS};
     DO $$ BEGIN ASSERT (SELECT perfil_academico = 'tecnica' AND experiencia_minima = 5
                           FROM apd.solicitud WHERE estado = 'con_observaciones' AND tipo_acreditacion = 'dictaminador' ORDER BY folio LIMIT 1); END $$;`],
  ['Una carrera escrita nueva se agrega sin grupo; al clasificarla la Secretaría, el perfil se actualiza', 'ok', null, `
     ${DUENA_DE(DICT_OBS)}
     UPDATE apd.solicitud SET nivel_estudios = 'licenciatura', estatus_estudios = 'titulado', carrera = 'Gestión  Ambiental Urbana' WHERE id = ${DICT_OBS};
     DO $$ BEGIN ASSERT (SELECT s.perfil_academico = 'por_clasificar' AND s.experiencia_minima = 5 AND c.grupo IS NULL AND c.nombre = 'Gestión Ambiental Urbana'
                           FROM apd.solicitud s JOIN apd.carrera c ON c.id = s.carrera_id
                          WHERE s.estado = 'con_observaciones' AND s.tipo_acreditacion = 'dictaminador' ORDER BY s.folio LIMIT 1); END $$;
     ${COMO('personal')}
     UPDATE apd.carrera SET grupo = 'disciplina_afin' WHERE nombre = 'Gestión Ambiental Urbana';
     ${DUENA_DE(DICT_OBS)}
     UPDATE apd.solicitud SET anios_experiencia = anios_experiencia WHERE id = ${DICT_OBS};
     DO $$ BEGIN ASSERT (SELECT perfil_academico = 'disciplina_afin' AND experiencia_minima = 5
                           FROM apd.solicitud WHERE estado = 'con_observaciones' AND tipo_acreditacion = 'dictaminador' ORDER BY folio LIMIT 1); END $$;`],
  ['Un posgrado cuenta como licenciatura titulada en su carrera', 'ok', null, `
     ${DUENA_DE(DICT_OBS)}
     UPDATE apd.solicitud SET nivel_estudios = 'maestria', estatus_estudios = 'en_curso', carrera = 'Ingeniería Forestal' WHERE id = ${DICT_OBS};
     DO $$ BEGIN ASSERT (SELECT perfil_academico = 'licenciatura_afin' AND experiencia_minima = 2
                           FROM apd.solicitud WHERE estado = 'con_observaciones' AND tipo_acreditacion = 'dictaminador' ORDER BY folio LIMIT 1); END $$;`],
  // Revisión documental del dictaminador (decisiones 2026-10-16): clasificar la carrera, validar, rechazar
  ['Con la carrera sin clasificar no se valida', { codigo: 'carrera_sin_clasificar' }, '2026-12-09 19:00', `${LISTA_PARA_VALIDAR(POR_CLASIFICAR)}
     INSERT INTO apd.revision (solicitud_id, resultado, revisor) VALUES (${POR_CLASIFICAR}, 'validada', 'prueba.automatica');`],
  ['La persona solicitante no clasifica carreras', { codigo: 'clasificacion_sin_permiso' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true);
     UPDATE apd.carrera SET grupo = 'afin' WHERE nombre = 'Ingeniería Ambiental';`],
  ['Al clasificar la carrera como afín, la solicitud pide 2 años, se valida y queda en la bitácora', 'ok', '2026-12-09 19:00', `
     CREATE TEMP TABLE caso AS SELECT ${POR_CLASIFICAR} AS id;
     UPDATE apd.carrera SET grupo = 'afin' WHERE nombre = 'Ingeniería Ambiental';
     DO $$ BEGIN
       ASSERT (SELECT perfil_academico = 'licenciatura_afin' AND experiencia_minima = 2 FROM apd.solicitud WHERE id = (SELECT id FROM caso));
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'clasificar' AND detalle = 'Ingeniería Ambiental: sin clasificar → afin'); END $$;
     ${LISTA_PARA_VALIDAR('(SELECT id FROM caso)')}
     INSERT INTO apd.revision (solicitud_id, resultado, revisor) SELECT id, 'validada', 'prueba.automatica' FROM caso;
     DO $$ BEGIN ASSERT (SELECT estado = 'validada_en_linea' FROM apd.solicitud WHERE id = (SELECT id FROM caso)); END $$;`],
  ['Carrera clasificada como no afín: se rechaza con su motivo, que lee la persona', 'ok', null, `
     CREATE TEMP TABLE caso AS SELECT ${POR_CLASIFICAR} AS id;
     UPDATE apd.carrera SET grupo = 'no_afin' WHERE nombre = 'Ingeniería Ambiental';
     INSERT INTO apd.revision (solicitud_id, resultado, observacion_general, revisor)
       SELECT id, 'rechazada', 'La carrera no es afín al manejo del arbolado.', 'prueba.automatica' FROM caso;
     DO $$ BEGIN
       ASSERT (SELECT estado = 'rechazada' AND motivo_cierre = 'La carrera no es afín al manejo del arbolado.' FROM apd.solicitud WHERE id = (SELECT id FROM caso));
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'estado' AND detalle LIKE 'enviada → rechazada%'); END $$;`],
  ['Un rechazo sin motivo no se registra', { codigo: 'rechazo_sin_motivo' }, null, `
     UPDATE apd.carrera SET grupo = 'no_afin' WHERE nombre = 'Ingeniería Ambiental';
     INSERT INTO apd.revision (solicitud_id, resultado, revisor) VALUES (${POR_CLASIFICAR}, 'rechazada', 'prueba.automatica');`],
  ['Una solicitud cuyo perfil cumple no se rechaza', { codigo: 'rechazo_sin_causa' }, null, `
     INSERT INTO apd.revision (solicitud_id, resultado, observacion_general, revisor) VALUES (${PODA_ENVIADA}, 'rechazada', 'x', 'prueba.automatica');`],
  ['Con la carrera sin clasificar tampoco se rechaza: primero se clasifica', { codigo: 'rechazo_sin_causa' }, null, `
     INSERT INTO apd.revision (solicitud_id, resultado, observacion_general, revisor) VALUES (${POR_CLASIFICAR}, 'rechazada', 'x', 'prueba.automatica');`],
  ['Licenciatura trunca confirmada por el comprobante: no se valida', { codigo: 'perfil_no_cumple' }, '2026-12-09 19:00', `${TRUNCA_ENVIADA}
     ${LISTA_PARA_VALIDAR('(SELECT id FROM caso)')}
     INSERT INTO apd.revision (solicitud_id, resultado, revisor) SELECT id, 'validada', 'prueba.automatica' FROM caso;`],
  ['Licenciatura trunca confirmada por el comprobante: se rechaza, y la persona puede iniciar otra solicitud', 'ok', null, `${TRUNCA_ENVIADA}
     INSERT INTO apd.revision (solicitud_id, resultado, observacion_general, revisor)
       SELECT id, 'rechazada', 'El comprobante confirma que la licenciatura no se concluyó.', 'prueba.automatica' FROM caso;
     SELECT set_config('apd.usuario_tipo', 'solicitante', true);
     INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad)
       SELECT solicitante_id, 'dictaminador', 'nueva' FROM apd.solicitud WHERE id = (SELECT id FROM caso);`],
  // Desde el 14/12/2026 al corregir sólo cambia lo observado: la revisión observa el comprobante de estudios (preparación
  // ESTUDIOS_OBSERVADOS) y entonces la persona corrige su grado
  ['El comprobante muestra otro grado: regresa con observaciones y la persona corrige sus estudios', 'ok', null, `${ESTUDIOS_OBSERVADOS}
     SELECT set_config('apd.usuario_tipo', 'solicitante', true);
     UPDATE apd.solicitud SET nivel_estudios = 'licenciatura', carrera = 'Biología', estatus_estudios = 'concluido' WHERE folio = 'APD-S-2026-00019';
     DO $$ BEGIN ASSERT (SELECT estado = 'con_observaciones' AND perfil_academico = 'pasante' AND experiencia_minima = 5
                           FROM apd.solicitud WHERE folio = 'APD-S-2026-00019'); END $$;`],
  ['Una persona de la UNAM queda adscrita a una institución educativa', 'ok', null, `
     ${DUENA_DE(BORRADOR)}
     UPDATE apd.solicitud SET adscripcion = 'educativa', organizacion_id = (SELECT id FROM apd.organizacion WHERE clave = 'unam') WHERE id = ${BORRADOR};`],
  ['Una institución educativa nueva se registra con su tipo', 'ok', null, `
     INSERT INTO apd.organizacion (tipo, nombre) VALUES ('educativa', 'Universidad Ejemplo del Valle');`],
  ['El sexo se toma de la CURP', 'ok', null, `DO $$ BEGIN
     ASSERT (SELECT bool_and(sexo = substr(curp, 11, 1)) FROM apd.solicitante); END $$;`],
  ['Sin adscripción no se envía la solicitud', { codigo: 'sin_adscripcion' }, null, `${SIN_FOTO}
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', '00000000-0000-4000-a000-000000000011', true);
     ${FOTO("'00000000-0000-4000-a000-000000000011'")}
     UPDATE apd.solicitud SET adscripcion = NULL WHERE id = '00000000-0000-4000-a000-000000000012';
     UPDATE apd.solicitud SET estado = 'enviada' WHERE id = '00000000-0000-4000-a000-000000000012';`],
  ['La solicitud se envía con la adscripción que respondió en ella', 'ok', null, `${SIN_FOTO}
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', '00000000-0000-4000-a000-000000000011', true);
     ${FOTO("'00000000-0000-4000-a000-000000000011'")}
     UPDATE apd.solicitud SET adscripcion = 'alcaldia', organizacion_id = (SELECT id FROM apd.organizacion WHERE clave = 'tlalpan') WHERE id = '00000000-0000-4000-a000-000000000012';
     UPDATE apd.solicitud SET estado = 'enviada' WHERE id = '00000000-0000-4000-a000-000000000012';
     DO $$ BEGIN ASSERT (SELECT adscripcion = 'alcaldia' FROM apd.solicitud WHERE id = '00000000-0000-4000-a000-000000000012'); END $$;`],
  // Factura con datos fiscales o a público en general; la constancia sólo en el primer caso (decisión de Liber del 2026-12-11)
  ['Sin decir cómo quiere su factura no se envía la solicitud', { codigo: 'sin_respuesta_factura' }, null, `${SIN_FOTO}
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', ('00000000-0000-4000-a000-000000000011')::text, true);
     ${FOTO("'00000000-0000-4000-a000-000000000011'")}
     UPDATE apd.solicitud SET factura_con_datos = NULL WHERE id = '00000000-0000-4000-a000-000000000012';
     UPDATE apd.solicitud SET estado = 'enviada' WHERE id = '00000000-0000-4000-a000-000000000012';`],
  ['Factura a público en general: se envía sin la constancia de situación fiscal', 'ok', null, `
     ${EN_LINEA}
     INSERT INTO apd.solicitante (id, curp, nombre, primer_apellido, correo, telefono, contrasena_hash)
     VALUES ('00000000-0000-4000-a000-000000000241', 'XAXX991231HNEXXX09', 'Caso', 'Prueba', 'caso@ejemplo.local', '0000000099', 'x');
     ${LA_PERSONA("'00000000-0000-4000-a000-000000000241'")}
     INSERT INTO apd.solicitud (id, solicitante_id, tipo_acreditacion, modalidad, adscripcion, factura_con_datos, nivel_estudios)
     VALUES ('00000000-0000-4000-a000-000000000242', '00000000-0000-4000-a000-000000000241', 'poda', 'nueva', 'independiente', false, 'preparatoria');
     INSERT INTO apd.documento (solicitud_id, requisito, archivo_clave, nombre_original, tipo_mime, tamano_bytes, sha256)
     SELECT '00000000-0000-4000-a000-000000000242', rc.requisito, 'prueba/' || gen_random_uuid(), 'x.pdf', 'application/pdf', 1000, repeat('a', 64)
       FROM apd.requisito_curso rc JOIN apd.requisito r ON r.clave = rc.requisito
      WHERE rc.tipo_acreditacion = 'poda' AND rc.modalidad = 'nueva' AND (rc.obligatorio OR rc.requisito IN ('identificacion_oficial', 'comprobante_domicilio')) AND r.forma = 'documento' AND r.momento = 'en_linea'
        AND r.clave <> 'constancia_situacion_fiscal';
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', ('00000000-0000-4000-a000-000000000241')::text, true);
     ${FOTO("'00000000-0000-4000-a000-000000000241'")}
     UPDATE apd.solicitud SET estado = 'enviada' WHERE id = '00000000-0000-4000-a000-000000000242';
     DO $$ BEGIN ASSERT (SELECT estado = 'enviada' FROM apd.solicitud WHERE id = '00000000-0000-4000-a000-000000000242'); END $$;`],
  ['Factura con sus datos fiscales: sin la constancia no se envía', { codigo: 'faltan_documentos', mensaje: 'Faltan documentos: Constancia de situación fiscal' }, null, `
     ${EN_LINEA}
     INSERT INTO apd.solicitante (id, curp, nombre, primer_apellido, correo, telefono, contrasena_hash)
     VALUES ('00000000-0000-4000-a000-000000000243', 'XAXX991231HNEXXX09', 'Caso', 'Prueba', 'caso@ejemplo.local', '0000000099', 'x');
     ${LA_PERSONA("'00000000-0000-4000-a000-000000000243'")}
     INSERT INTO apd.solicitud (id, solicitante_id, tipo_acreditacion, modalidad, adscripcion, factura_con_datos, nivel_estudios)
     VALUES ('00000000-0000-4000-a000-000000000244', '00000000-0000-4000-a000-000000000243', 'poda', 'nueva', 'independiente', true, 'preparatoria');
     INSERT INTO apd.documento (solicitud_id, requisito, archivo_clave, nombre_original, tipo_mime, tamano_bytes, sha256)
     SELECT '00000000-0000-4000-a000-000000000244', rc.requisito, 'prueba/' || gen_random_uuid(), 'x.pdf', 'application/pdf', 1000, repeat('a', 64)
       FROM apd.requisito_curso rc JOIN apd.requisito r ON r.clave = rc.requisito
      WHERE rc.tipo_acreditacion = 'poda' AND rc.modalidad = 'nueva' AND (rc.obligatorio OR rc.requisito IN ('identificacion_oficial', 'comprobante_domicilio')) AND r.forma = 'documento' AND r.momento = 'en_linea'
        AND r.clave <> 'constancia_situacion_fiscal';
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', ('00000000-0000-4000-a000-000000000243')::text, true);
     ${FOTO("'00000000-0000-4000-a000-000000000243'")}
     UPDATE apd.solicitud SET estado = 'enviada' WHERE id = '00000000-0000-4000-a000-000000000244';`],
  ['Factura a público en general: un RFC que no es el genérico se rechaza', { codigo: 'factura_generica' }, null, `
     CREATE TEMP TABLE g AS SELECT id FROM apd.solicitud WHERE factura_con_datos = false AND estado = 'validada_en_linea' ORDER BY folio LIMIT 1;
     SET LOCAL session_replication_role = replica;
     UPDATE apd.solicitud SET estado = 'lista_para_curso', lista_para_curso_en = now() WHERE id IN (SELECT id FROM g);
     SET LOCAL session_replication_role = origin;
     ${FACTURA('(SELECT id FROM g)', { rfcReceptor: 'EJE010110AB1', nombre: 'EMPRESA EJEMPLO' })}`, 'admin'],
  ['Factura a público en general: el RFC genérico XAXX010101000 se acepta', 'ok', null, `
     CREATE TEMP TABLE g AS SELECT id FROM apd.solicitud WHERE factura_con_datos = false AND estado = 'validada_en_linea' ORDER BY folio LIMIT 1;
     SET LOCAL session_replication_role = replica;
     UPDATE apd.solicitud SET estado = 'lista_para_curso', lista_para_curso_en = now() WHERE id IN (SELECT id FROM g);
     SET LOCAL session_replication_role = origin;
     ${FACTURA('(SELECT id FROM g)')}
     DO $$ BEGIN ASSERT EXISTS (SELECT 1 FROM apd.solicitud s JOIN apd.factura f ON f.id = s.factura_id
                                 WHERE s.id = (SELECT id FROM g) AND f.rfc_receptor = 'XAXX010101000'); END $$;`, 'admin'],
  // ── Bloque 2 de facturación: la factura es un registro propio; la base lee el XML (decisiones 2026-12-11) ──
  ['Factura: la base lee del XML el folio, el receptor, el total, la fecha y el método', 'ok', null, `
     ${FACTURA_ALTA("(SELECT id FROM apd.solicitud WHERE estado = 'validada_en_linea' ORDER BY folio LIMIT 1)", { total: '1234.50', fecha: '2026-12-09T10:31:00', metodo: 'PUE', forma: '01', folio: 'abcdef01-2345-4678-9abc-def012345699' })}
     DO $$ BEGIN ASSERT (SELECT folio_fiscal = 'ABCDEF01-2345-4678-9ABC-DEF012345699' AND rfc_emisor = 'EKU9003173C9' AND rfc_receptor = 'XAXX010101000'
                                AND nombre_receptor = 'PUBLICO EN GENERAL' AND total = 1234.50 AND fecha_emision = '2026-12-09 10:31' AND metodo_pago = 'PUE'
                                AND forma_pago = '01' AND xml_sha256 ~ '^[0-9a-f]{64}$' AND registrada_por = 'prueba.automatica'
                           FROM apd.factura WHERE id = '00000000-0000-4000-f000-000000000001');
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'factura' AND detalle LIKE 'folio fiscal ABCDEF01-%'); END $$;`],
  ['Factura: el navegador no manda los datos que se leen del XML', { sqlstate: '42501' }, null, `
     INSERT INTO apd.factura (xml, xml_nombre_original, rfc_receptor) VALUES (${q(xmlFactura({ total: '100.00' }))}::xml, 'f.xml', 'EJE010110AB1');`],
  ['Factura: un XML que no es CFDI 4.0 se rechaza', { codigo: 'factura_xml_invalido' }, null, `
     ${FACTURA_ALTA("(SELECT id FROM apd.solicitud WHERE estado = 'validada_en_linea' ORDER BY folio LIMIT 1)", { version: '3.3' })}`],
  ['Factura: un XML con declaración de tipo de documento se rechaza', { codigo: 'factura_xml_invalido' }, null, `
     ${FACTURA_ALTA("(SELECT id FROM apd.solicitud WHERE estado = 'validada_en_linea' ORDER BY folio LIMIT 1)", { xml: xmlFactura({}).replace('<cfdi:Comprobante', '<!DOCTYPE cfdi:Comprobante>\n<cfdi:Comprobante') })}`],
  ['Factura: un complemento de pago (tipo P) no es la factura del pago', { codigo: 'factura_no_ingreso' }, null, `
     ${FACTURA_ALTA("(SELECT id FROM apd.solicitud WHERE estado = 'validada_en_linea' ORDER BY folio LIMIT 1)", { tipo: 'P' })}`],
  ['Factura: sin el timbre del SAT no se acepta', { codigo: 'factura_sin_timbre' }, null, `
     ${FACTURA_ALTA("(SELECT id FROM apd.solicitud WHERE estado = 'validada_en_linea' ORDER BY folio LIMIT 1)", { timbre: false })}`],
  ['Factura: con el RFC de la Secretaría configurado, una factura de otro emisor se rechaza', { codigo: 'factura_emisor' }, null, `
     ${CAMBIA('factura_rfc_emisor', 'SMA010101AB1')}
     ${FACTURA_ALTA("(SELECT id FROM apd.solicitud WHERE estado = 'validada_en_linea' ORDER BY folio LIMIT 1)")}`, 'admin'],
  ['Factura: con el RFC de la Secretaría configurado, su propia factura se registra', 'ok', null, `
     ${CAMBIA('factura_rfc_emisor', 'eku9003173c9 ')}
     ${FACTURA_ALTA("(SELECT id FROM apd.solicitud WHERE estado = 'validada_en_linea' ORDER BY folio LIMIT 1)")}`, 'admin'],
  ['Factura: no se corrige', { codigo: 'factura_inmutable' }, null, `
     ${FACTURA_ALTA("(SELECT id FROM apd.solicitud WHERE estado = 'validada_en_linea' ORDER BY folio LIMIT 1)")}
     UPDATE apd.factura SET forma_pago = '01';`, 'admin'],
  ['Factura: la cuenta del servicio no la borra', { sqlstate: '42501' }, null, `DELETE FROM apd.factura;`],
  ['Factura: con pago en una sola exhibición, un total menor a la cuota se rechaza', { codigo: 'factura_insuficiente' }, null, `
     ${FACTURA(POR_FACTURAR, { total: '1.00' })}`],
  ['Factura: en parcialidades (PPD) sólo gobierno', { codigo: 'factura_ppd' }, null, `
     ${FACTURA(POR_FACTURAR, { metodo: 'PPD', forma: '99' })}`],
  ['Factura: la de público en general ampara a una sola persona', { codigo: 'factura_publico_una' }, null, `
     ${GOBIERNO_2}
     SET LOCAL session_replication_role = origin;
     ${FACTURA('(SELECT id FROM g ORDER BY folio LIMIT 1)', { total: '99999.00' })}
     UPDATE apd.solicitud SET factura_id = '00000000-0000-4000-f000-000000000001' WHERE id = (SELECT id FROM g ORDER BY folio DESC LIMIT 1);`, 'admin'],
  ['Factura: la de una empresa no ampara a dos personas', { codigo: 'factura_compartida' }, null, `
     ${GOBIERNO_2}
     UPDATE apd.solicitud SET adscripcion = 'privada' WHERE id = (SELECT id FROM g ORDER BY folio DESC LIMIT 1);
     SET LOCAL session_replication_role = origin;
     ${FACTURA('(SELECT id FROM g ORDER BY folio LIMIT 1)', { total: '99999.00', rfcReceptor: 'EJE010110AB1', nombre: 'ALCALDIA EJEMPLO' })}
     UPDATE apd.solicitud SET factura_id = '00000000-0000-4000-f000-000000000001' WHERE id = (SELECT id FROM g ORDER BY folio DESC LIMIT 1);`, 'admin'],
  ['Factura: la de gobierno no ampara a personas de otra institución', { codigo: 'factura_compartida' }, null, `
     ${GOBIERNO_2}
     UPDATE apd.solicitud SET organizacion_id = (SELECT id FROM apd.organizacion WHERE tipo = 'alcaldia' AND clave <> 'tlalpan' ORDER BY clave LIMIT 1)
      WHERE id = (SELECT id FROM g ORDER BY folio DESC LIMIT 1);
     SET LOCAL session_replication_role = origin;
     ${FACTURA('(SELECT id FROM g ORDER BY folio LIMIT 1)', { total: '99999.00', rfcReceptor: 'EJE010110AB1', nombre: 'ALCALDIA EJEMPLO' })}
     UPDATE apd.solicitud SET factura_id = '00000000-0000-4000-f000-000000000001' WHERE id = (SELECT id FROM g ORDER BY folio DESC LIMIT 1);`, 'admin'],
  ['Factura: la de gobierno ampara a dos personas de la misma institución, en parcialidades, y su total cubre las dos cuotas', 'ok', null, `
     ${GOBIERNO_2}
     SET LOCAL session_replication_role = origin;
     ${FACTURA('(SELECT id FROM g ORDER BY folio LIMIT 1)', { metodo: 'PPD', forma: '99', rfcReceptor: 'EJE010110AB1', nombre: 'ALCALDIA EJEMPLO' })}
     UPDATE apd.solicitud SET factura_id = '00000000-0000-4000-f000-000000000001' WHERE id = (SELECT id FROM g ORDER BY folio DESC LIMIT 1);
     DO $$ BEGIN ASSERT (SELECT count(*) FROM apd.solicitud WHERE factura_id = '00000000-0000-4000-f000-000000000001') = 2; END $$;`, 'admin'],
  ['Factura: la de gobierno en una sola exhibición no alcanza para una persona más', { codigo: 'factura_insuficiente' }, null, `
     ${GOBIERNO_2}
     SET LOCAL session_replication_role = origin;
     ${FACTURA('(SELECT id FROM g ORDER BY folio LIMIT 1)', { rfcReceptor: 'EJE010110AB1', nombre: 'ALCALDIA EJEMPLO' })}
     UPDATE apd.solicitud SET factura_id = '00000000-0000-4000-f000-000000000001' WHERE id = (SELECT id FROM g ORDER BY folio DESC LIMIT 1);`, 'admin'],
  ['Una vez enviada, cómo quiere su factura ya no cambia', { codigo: 'solicitud_cerrada' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', ((SELECT solicitante_id FROM apd.solicitud WHERE id = (SELECT id FROM apd.solicitud WHERE estado = 'enviada' AND factura_con_datos ORDER BY folio LIMIT 1) LIMIT 1))::text, true);
     UPDATE apd.solicitud SET factura_con_datos = false
      WHERE id = (SELECT id FROM apd.solicitud WHERE estado = 'enviada' AND factura_con_datos ORDER BY folio LIMIT 1);`],
  ['Una vez enviada, la adscripción de la solicitud ya no cambia', { codigo: 'solicitud_cerrada' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', (SELECT solicitante_id FROM apd.solicitud WHERE estado = 'enviada' AND adscripcion = 'independiente' ORDER BY folio LIMIT 1)::text, true);
     UPDATE apd.solicitud SET adscripcion = 'alcaldia', organizacion_id = (SELECT id FROM apd.organizacion WHERE clave = 'tlalpan')
      WHERE id = (SELECT id FROM apd.solicitud WHERE estado = 'enviada' AND adscripcion = 'independiente' ORDER BY folio LIMIT 1);`],
  ['Una solicitud nueva propone la adscripción de la anterior de la persona', 'ok', null, `${SIN_FOTO}
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', '00000000-0000-4000-a000-000000000011', true);
     UPDATE apd.solicitud SET adscripcion = 'alcaldia', organizacion_id = (SELECT id FROM apd.organizacion WHERE clave = 'tlalpan') WHERE id = '00000000-0000-4000-a000-000000000012';
     UPDATE apd.solicitud SET estado = 'cancelada', motivo_cierre = 'Cancelada por la persona' WHERE id = '00000000-0000-4000-a000-000000000012';
     INSERT INTO apd.solicitud (id, solicitante_id, tipo_acreditacion, modalidad, nivel_estudios)
     VALUES ('00000000-0000-4000-a000-000000000013', '00000000-0000-4000-a000-000000000011', 'poda', 'nueva', 'preparatoria');
     DO $$ BEGIN ASSERT (SELECT adscripcion = 'alcaldia' AND organizacion_id = (SELECT id FROM apd.organizacion WHERE clave = 'tlalpan')
                           FROM apd.solicitud WHERE id = '00000000-0000-4000-a000-000000000013'); END $$;`],
  ['La misma institución escrita distinto no se duplica', { sqlstate: '23505' }, null, `
     INSERT INTO apd.organizacion (tipo, nombre) VALUES ('dependencia_federal', 'COMISION federal  de ELECTRICIDAD (cfe).');`],

  // ── Permisos de la cuenta del servicio y bitácora ──
  ['La cuenta no edita la bitácora', { sqlstate: '42501' }, null, `UPDATE apd.bitacora SET detalle = 'x';`],
  ['La cuenta no borra la bitácora', { sqlstate: '42501' }, null, `DELETE FROM apd.bitacora;`],
  ['La cuenta no borra solicitudes', { sqlstate: '42501' }, null, `DELETE FROM apd.solicitud;`],
  ['La cuenta no borra acreditaciones', { sqlstate: '42501' }, null, `DELETE FROM apd.acreditacion;`],
  ['La cuenta no toca los folios', { sqlstate: '42501' }, null, `UPDATE apd.folio_contador SET ultimo = 0;`],
  ['La cuenta no crea tablas en su esquema', { sqlstate: '42501' }, null, `CREATE TABLE apd.otra (x int);`],
  ['La cuenta no crea tablas en public', { sqlstate: '42501' }, null, `CREATE TABLE public.otra (x int);`],
  ['La cuenta no anota migraciones', { sqlstate: '42501' }, null, `INSERT INTO apd.migraciones VALUES (2, 'x');`],
  ['La cuenta no cambia qué base es (no puede simular la fecha en producción)', { sqlstate: '42501' }, null, `
     CREATE OR REPLACE FUNCTION apd.entorno() RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'pruebas'::text $$;`],
  // ── Material de estudio (decisión 2026-10-18) ──
  ['El material de estudio publicado: tres documentos vigentes', 'ok', null, `DO $$ BEGIN
     ASSERT (SELECT count(*) FROM apd.material_publicado) = 3; END $$;`],
  ['Una persona solicitante no sube material de estudio', { codigo: 'carga_de_personal' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true);
     ${MATERIAL_NUEVO('prueba_material')}`],
  // Lo suben Capacitación y administración (perfiles_material; decisión de Liber del 14/12/2026)
  ['Revisión y cotejo no sube material de estudio', { codigo: 'material_de_capacitacion' }, null, `${PERFIL('revision_cotejo')} ${MATERIAL_NUEVO('prueba_material')}`],
  ['Sin perfil del parámetro tampoco se publica u oculta el material', { codigo: 'material_de_capacitacion' }, null, `${PERFIL('directivo')}
     UPDATE apd.material_estudio SET publicado = false WHERE clave = 'ley_ambiental' AND vigente;`],
  ['La administración sube material de estudio', 'ok', null, `${PERFIL('administracion')} ${MATERIAL_NUEVO('prueba_material')}`],
  ['El material de estudio sólo se carga en PDF', { codigo: 'formato_no_admitido' }, null, `${PERFIL('capacitacion')} ${MATERIAL_NUEVO('prueba_material', 'image/jpeg')}`],
  ['El material de estudio no pasa del máximo de 30 MB', { codigo: 'archivo_grande' }, null, `${PERFIL('capacitacion')} ${MATERIAL_NUEVO('prueba_material', 'application/pdf', 40000000)}`],
  ['Reemplazar el archivo deja la carga anterior sin borrar y conserva la publicación', 'ok', null, `
     ${PERFIL('capacitacion')}
     ${MATERIAL_NUEVO('norma_poda')}
     DO $$ BEGIN
       ASSERT (SELECT count(*) FROM apd.material_estudio WHERE clave = 'norma_poda') = 2;
       ASSERT (SELECT count(*) FROM apd.material_estudio WHERE clave = 'norma_poda' AND vigente) = 1;
       ASSERT (SELECT publicado FROM apd.material_estudio WHERE clave = 'norma_poda' AND vigente);
       ASSERT (SELECT nombre_archivo FROM apd.material_publicado WHERE clave = 'norma_poda') = 'prueba.pdf';
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'material_reemplazado' AND entidad_id = 'norma_poda'); END $$;`],
  ['La cuenta no cambia el archivo de un material cargado (no tiene permiso sobre esas columnas)', { sqlstate: '42501' }, null, `
     UPDATE apd.material_estudio SET sha256 = repeat('e', 64) WHERE clave = 'manual_poda' AND vigente;`],
  ['Ni la administración cambia el archivo de un material cargado', { codigo: 'documento_inmutable' }, null, `
     SELECT set_config('apd.usuario_tipo', 'personal', true);
     UPDATE apd.material_estudio SET sha256 = repeat('e', 64) WHERE clave = 'manual_poda' AND vigente;`, 'admin'],
  ['Ocultar un documento lo quita de lo publicado y deja constancia', 'ok', null, `
     ${PERFIL('capacitacion')}
     UPDATE apd.material_estudio SET publicado = false WHERE clave = 'ley_ambiental' AND vigente;
     DO $$ BEGIN
       ASSERT NOT EXISTS (SELECT 1 FROM apd.material_publicado WHERE clave = 'ley_ambiental');
       ASSERT (SELECT actualizado_por FROM apd.material_estudio WHERE clave = 'ley_ambiental' AND vigente) = 'prueba.automatica';
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'material_oculto' AND entidad_id = 'ley_ambiental'); END $$;`],
  ['Ningún permiso directo fuera de su esquema', 'ok', null, `DO $$ BEGIN
     ASSERT (SELECT count(*) FROM information_schema.role_table_grants WHERE grantee = 'apd_api' AND table_schema <> 'apd') = 0; END $$;`],
  ['Cada cambio de estado deja constancia en la bitácora', 'ok', null, `DO $$ BEGIN
     ASSERT (SELECT count(*) FROM apd.solicitud s WHERE s.estado <> 'borrador'
              AND NOT EXISTS (SELECT 1 FROM apd.bitacora b WHERE b.entidad_id = s.id::text AND b.accion = 'estado')) = 0; END $$;`],
  ['Ni la administración edita la bitácora', { codigo: null, mensaje: 'no se edita ni se borra' }, null,
     `UPDATE apd.bitacora SET detalle = 'x';`, 'admin'],
  // Auditoría «intentar romperlo» 2026-10-18, F2 A6 y M4
  ['Una cita que todavía no llega no se registra: ni la inasistencia', { codigo: 'cita_futura' }, '2026-12-09 18:00', `
     ${NO_SE_PRESENTO}`],
  ['Una cita que todavía no llega no se atiende antes de su día', { codigo: 'cita_futura' }, '2026-12-14 09:00', `
     UPDATE apd.cita SET resultado = 'no_es_la_persona', observacion = 'La identificación es de otra persona.' WHERE solicitud_id = ${CITA_SOL} AND resultado = 'pendiente';`],
  ['El día de la cita sí se registra la inasistencia', 'ok', '2026-12-15 18:00', `
     ${NO_SE_PRESENTO}
     DO $$ BEGIN ASSERT EXISTS (SELECT 1 FROM apd.cita WHERE solicitud_id = ${CITA_SOL} AND resultado = 'no_se_presento'); END $$;`],
  // P205 (decisión de Liber del 26/10/2026): la cita, dentro de los 20 días hábiles siguientes (dias_habiles_cita), del
  // siguiente día hábil al último del plazo; ya no hasta 6 meses. Con hoy martes 20/10/2026: del 21/10 al 17/11
  ['Cita nueva: el día 21 hábil (13/01/2027) ya no se acepta (P205)', { codigo: 'cita_fuera_de_plazo' }, DIA_CITA, `
     ${NO_SE_PRESENTO}
     UPDATE apd.solicitud SET cita_en = '2027-01-13 10:00-06' WHERE id = ${CITA_SOL};`],
  ['Cita nueva: el día 20 hábil (12/01/2027) se acepta (P205)', 'ok', DIA_CITA, `
     ${NO_SE_PRESENTO}
     UPDATE apd.solicitud SET cita_en = '2027-01-12 10:00-06' WHERE id = ${CITA_SOL};`],
  ['Cita nueva: el mismo día ya no se da; desde el siguiente día hábil (P205)', { codigo: 'cita_fuera_de_plazo' }, DIA_CITA, `
     ${NO_SE_PRESENTO}
     UPDATE apd.solicitud SET cita_en = '2026-12-15 14:00-06' WHERE id = ${CITA_SOL};`],
  // Cita reprogramada (respuesta de Liber del 26/10/2026): los 20 días hábiles se cuentan desde el día en que se da la cita
  // nueva, no desde la validación. La de CITA_SOL se validó el 06/10 o después: contado desde ahí, el 17/11 ya no cabría
  ['Cita reprogramada: el plazo cuenta desde que se da la nueva cita, no desde la validación (respuesta de Liber del 26/10)', 'ok', DIA_CITA, `
     ${NO_SE_PRESENTO}
     DO $$ BEGIN ASSERT apd.suma_dias_habiles((SELECT (min(fecha) AT TIME ZONE 'America/Mexico_City')::date FROM apd.bitacora
                          WHERE entidad_id = ${CITA_SOL}::text AND accion = 'estado' AND detalle LIKE 'enviada → validada_en_linea%'), 20) < '2027-01-12'; END $$;
     UPDATE apd.solicitud SET cita_en = '2027-01-12 10:00-06' WHERE id = ${CITA_SOL};`],
  ['Cita nueva: el siguiente día hábil (16/12/2026) se acepta (P205)', 'ok', DIA_CITA, `
     ${NO_SE_PRESENTO}
     UPDATE apd.solicitud SET cita_en = '2026-12-16 09:30-06' WHERE id = ${CITA_SOL};`],
  ['Cita: el mensaje dice el plazo con sus fechas (P205)', { mensaje: 'dentro de los 20 días hábiles siguientes: del 16/12/2026 al 12/01/2027' }, DIA_CITA, `
     ${NO_SE_PRESENTO}
     UPDATE apd.solicitud SET cita_en = '2027-06-15 10:00-06' WHERE id = ${CITA_SOL};`],
  ['Al validar en «Revisar» (miércoles 09/12/2026, 19:00): el día 21 hábil (07/01/2027) se rechaza (P205)', { codigo: 'cita_fuera_de_plazo' }, '2026-12-09 19:00', `
     UPDATE apd.documento SET estado = 'aceptado', revisado_por = 'prueba.automatica' WHERE solicitud_id = ${S44} AND vigente;
     UPDATE apd.solicitud SET cita_en = '2027-01-07 10:00-06' WHERE id = ${S44};
     INSERT INTO apd.revision (solicitud_id, resultado, revisor) VALUES (${S44}, 'validada', 'prueba.automatica');`],
  ['Al validar en «Revisar»: el día 20 hábil (06/01/2027) se acepta y se valida (P205)', 'ok', '2026-12-09 19:00', `
     UPDATE apd.documento SET estado = 'aceptado', revisado_por = 'prueba.automatica' WHERE solicitud_id = ${S44} AND vigente;
     UPDATE apd.solicitud SET cita_en = '2027-01-06 10:00-06' WHERE id = ${S44};
     INSERT INTO apd.revision (solicitud_id, resultado, revisor) VALUES (${S44}, 'validada', 'prueba.automatica');
     DO $$ BEGIN ASSERT (SELECT estado = 'validada_en_linea' FROM apd.solicitud WHERE id = ${S44}); END $$;`],
  ['El plazo de la cita es un parámetro editable y su cambio queda en la bitácora (P205)', 'ok', '2026-12-09 19:00', `${B0}
     ${CAMBIA('dias_habiles_cita', '21')}
     ${MAS(1, 'cambio_parametro')}
     UPDATE apd.documento SET estado = 'aceptado', revisado_por = 'prueba.automatica' WHERE solicitud_id = ${S44} AND vigente;
     UPDATE apd.solicitud SET cita_en = '2027-01-07 10:00-06' WHERE id = ${S44};
     DO $$ BEGIN ASSERT (SELECT valor FROM apd.parametro WHERE clave = 'dias_habiles_cita') = '21'
       AND EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'cambio_parametro' AND entidad_id = 'dias_habiles_cita' AND detalle = '20 → 21 · Motivo: Prueba automática · Fundamento: Acuerdo de prueba, Gaceta Oficial'); END $$;`],
  ['Plazos de P02 como parámetros: 20 días hábiles para la cita, 10 para revisar y 20 para corregir; ya no meses_adelanto_cita (P205, P199)', 'ok', null, `DO $$ BEGIN
     ASSERT (SELECT valor FROM apd.parametro WHERE clave = 'dias_habiles_cita') = '20';
     ASSERT (SELECT valor FROM apd.parametro WHERE clave = 'dias_habiles_revision') = '10';
     ASSERT (SELECT valor FROM apd.parametro WHERE clave = 'dias_habiles_correccion') = '20';
     ASSERT NOT EXISTS (SELECT 1 FROM apd.parametro WHERE clave = 'meses_adelanto_cita'); END $$;`],
  ['En una base de producción, simular la fecha es un error', { codigo: 'simulacion_prohibida' }, '2026-12-15 10:00', `
     CREATE OR REPLACE FUNCTION apd.entorno() RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'produccion'::text $$;
     SELECT apd.hoy();`, 'admin'],

  // ═══════════════ Correcciones de la auditoría del 19/10/2026 (bloque 2, base) ═══════════════
  // ── E2-04 · Cada decisión que cambia un trámite deja su renglón en la bitácora (las 11 acciones de r3/base-5) ──
  ['Bitácora · aceptar un documento en la revisión deja un renglón (E2-04)', 'ok', null, `${B0}
     UPDATE apd.documento SET estado = 'aceptado', revisado_por = 'prueba.automatica' WHERE solicitud_id = ${S44} AND requisito = 'comprobante_domicilio' AND vigente;
     ${MAS(1, 'documento')}`],
  ['Bitácora · observar un documento deja un renglón (E2-04)', 'ok', null, `${B0}
     UPDATE apd.documento SET estado = 'con_observacion', observacion = 'Ilegible', revisado_por = 'prueba.automatica' WHERE solicitud_id = ${S44} AND requisito = 'comprobante_domicilio' AND vigente;
     ${MAS(1, 'documento')}`],
  ['Bitácora · corregir la asistencia de un día deja un renglón con el valor anterior (E2-04)', 'ok', '2026-12-09 10:00', `${B0}
     ${CALIFICA} UPDATE apd.asistencia SET asistio = false, capturada_por = 'prueba.automatica' WHERE dia = 1 AND inscripcion_id = ${INS21}; ${VUELVE_A_ATENCION}
     ${MAS(1, 'asistencia')}
     DO $$ BEGIN ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'asistencia' AND usuario = 'prueba.automatica' AND detalle LIKE 'Día 1: % → faltó%'); END $$;`],
  ['Bitácora · mover la fecha y la hora de un grupo por confirmar deja un renglón (E2-04)', 'ok', '2026-12-09 10:00', `${B0}
     UPDATE apd.grupo SET fecha_inicio = '2027-01-25', hora_entrada = '10:00' WHERE id = ${GRUPO_INTEGRACION};
     ${MAS(1, 'cambio_programacion')}`],
  ['Bitácora · cambiar la cita de una solicitud deja un renglón (E2-04)', 'ok', '2026-12-09 19:00', `${B0}
     UPDATE apd.solicitud SET cita_en = '2026-12-28 10:00-06' WHERE id = ${S44};
     ${MAS(1, 'cita_asignada')}`],
  ['Bitácora · lo que la persona corrige de sus estudios después de enviar deja un renglón (E2-04)', 'ok', null, `${B0}
     SELECT set_config('apd.usuario_tipo', 'solicitante', true);
     UPDATE apd.solicitud SET nivel_estudios = 'maestria', carrera = 'Ciencias Forestales', anios_experiencia = 7 WHERE id = ${DICT_OBS};
     ${MAS(1, 'estudios')}`],
  ['Bitácora · quitar un requisito de un curso deja un renglón (E2-04)', 'ok', null, `${B0}
     ${COMO_ADMINISTRACION}
     DELETE FROM apd.requisito_curso WHERE ctid = (SELECT ctid FROM apd.requisito_curso WHERE NOT obligatorio LIMIT 1);
     ${MAS(1, 'requisito_quitado')}`],
  ['Bitácora · hacer opcional un requisito obligatorio deja un renglón (E2-04)', 'ok', null, `${B0}
     ${COMO_ADMINISTRACION}
     UPDATE apd.requisito_curso SET obligatorio = false WHERE ctid = (SELECT ctid FROM apd.requisito_curso WHERE obligatorio LIMIT 1);
     ${MAS(1, 'requisito_cambiado')}`],
  ['Bitácora · bloquear una cuenta por intentos deja un renglón (E2-04)', 'ok', null, `${B0}
     ${PERFIL('administracion')}
     UPDATE apd.solicitante SET estado = 'bloqueada', bloqueada_hasta = now() + interval '15 minutes', intentos_fallidos = 5
      WHERE id = (SELECT solicitante_id FROM apd.solicitud WHERE id = ${S44});
     ${MAS(1, 'bloqueo_intentos')}`],
  ['Bitácora · dar de baja una cuenta deja un renglón (E2-04)', 'ok', null, `${B0}
     ${PERFIL('administracion')}
     UPDATE apd.solicitante SET estado = 'inactiva' WHERE id = (SELECT solicitante_id FROM apd.solicitud WHERE id = ${S44});
     ${MAS(1, 'estado')}`],
  ['Bitácora · validar en línea deja un renglón por cada decisión: 3 documentos, la cita y el estado (E2-04)', 'ok', '2026-12-09 19:00', `${B0}
     UPDATE apd.documento SET estado = 'aceptado', revisado_por = 'prueba.automatica' WHERE solicitud_id = ${S44} AND vigente;
     UPDATE apd.solicitud SET cita_en = '2026-12-16 10:30-06' WHERE id = ${S44};
     INSERT INTO apd.revision (solicitud_id, resultado, revisor) VALUES (${S44}, 'validada', 'prueba.automatica');
     ${MAS(5)}`],

  // ── D-13 y E2-06 · La bitácora la escriben sólo las reglas ──
  ['La cuenta del servicio no escribe renglones de bitácora directo (D-13)', { sqlstate: '42501' }, null, `
     INSERT INTO apd.bitacora (accion, entidad, entidad_id, detalle) VALUES ('emision', 'acreditacion', 'x', 'renglón directo');`],
  ['Ni llamando apd.registrar fuera de una regla (D-13)', { codigo: 'bitacora_directa' }, null, `
     SELECT apd.registrar('estado', 'solicitud', 'x', 'renglón directo');`],
  ['Si se permite, la fecha y la cuenta no se pueden escoger (D-13)', 'ok', null, `
     DO $$ BEGIN
       BEGIN
         INSERT INTO apd.bitacora (fecha, usuario, usuario_tipo, accion, entidad, entidad_id, detalle)
         VALUES ('2025-02-26 09:00-06', 'otra.persona', 'migracion', 'emision', 'acreditacion', 'x', 'renglón inventado');
       EXCEPTION WHEN insufficient_privilege OR raise_exception THEN RETURN; END;
       ASSERT NOT EXISTS (SELECT 1 FROM apd.bitacora WHERE detalle = 'renglón inventado' AND (fecha < now() - interval '1 minute' OR usuario = 'otra.persona'));
     END $$;`],
  ['Aun la administración: fecha, cuenta, tipo y procedencia de un renglón los pone la base (D-13)', 'ok', '2026-12-09 10:00', `
     SELECT set_config('apd.procedencia', '192.0.2.99', true);
     INSERT INTO apd.bitacora (fecha, usuario, usuario_tipo, procedencia, accion, entidad, entidad_id, detalle)
     VALUES ('2025-02-26 09:00-06', 'otra.persona', 'migracion', '10.0.0.1', 'emision', 'acreditacion', 'x', 'renglón inventado');
     DO $$ BEGIN ASSERT (SELECT (fecha, usuario, usuario_tipo, procedencia) = ('2026-12-09 10:00-06'::timestamptz, 'prueba.automatica', 'personal', '192.0.2.99')
                          FROM apd.bitacora WHERE detalle = 'renglón inventado'); END $$;`, 'admin'],
  ['apd.registrar corre con search_path fijo y los permisos de quien instala', 'ok', null, `DO $$ BEGIN
     ASSERT (SELECT prosecdef AND proconfig @> ARRAY['search_path=apd, pg_temp'] FROM pg_proc WHERE oid = 'apd.registrar(text, text, text, text)'::regprocedure); END $$;`],
  ['Toda función del esquema que corre con los permisos de quien instala tiene search_path fijo', 'ok', null, `DO $$ BEGIN
     ASSERT NOT EXISTS (SELECT 1 FROM pg_proc WHERE pronamespace = 'apd'::regnamespace AND prosecdef
                         AND NOT coalesce(proconfig @> ARRAY['search_path=apd, pg_temp'], false));
     -- 9: sin registro asistido (decisión del 26/10/2026) ya no está apd.avisar_por_telefono; + apd.catalogo_cambiado (Catálogos, 15/12/2026);
     -- + apd.anotar_correccion («Corregir un dato», 20/12/2026); + apd.reabrir_aplicar (auditoría C8, 20/12/2026);
     -- + apd.factura_retirar (auditoría C8, 23/12/2026); + apd.falla_sistema_amplia (P277, 28/12/2026)
     ASSERT (SELECT count(*) FROM pg_proc WHERE pronamespace = 'apd'::regnamespace AND prosecdef) = 12; END $$;`],

  // ── E2-07 · Decisión 6: la cuenta del servicio no pide folios ni abre expedientes directamente ──
  ['La cuenta del servicio no pide folios directamente (E2-07)', { sqlstate: '42501' }, null, `SELECT apd.siguiente_folio('PD', 2026::smallint);`],
  ['La cuenta del servicio no abre expedientes directamente (E2-07)', { sqlstate: '42501' }, null, `
     SELECT apd.asignar_expediente((SELECT id FROM apd.solicitante WHERE numero_expediente IS NULL AND estado = 'activa' ORDER BY curp LIMIT 1));`],
  ['Las altas siguen recibiendo su folio sin huecos: solicitud y grupo (E2-07)', 'ok', '2026-12-09 10:00', `
     INSERT INTO apd.grupo (id, tipo_acreditacion, modalidad, integracion) VALUES ('00000000-0000-4000-a000-000000000051', 'dictaminador', 'nueva', 'combinado');
     DO $$ BEGIN ASSERT (SELECT folio FROM apd.grupo WHERE id = '00000000-0000-4000-a000-000000000051')
                      = 'APD-G-2026-' || lpad((SELECT count(*) FROM apd.grupo WHERE folio LIKE 'APD-G-2026-%')::text, 3, '0'); END $$;`],

  // ── Decisión 3 · El primer día de un curso: a lo más dentro de un año ──
  ['El primer día de un grupo no pasa de 12 meses desde hoy: con hoy 09/12/2026, el 10/12/2027 se rechaza (decisión 3)', { codigo: 'inicio_muy_lejano' }, '2026-12-09 10:00', `
     UPDATE apd.grupo SET fecha_inicio = '2027-12-10' WHERE id = ${GRUPO_INTEGRACION};`],
  // Con un lunes justo a los 12 meses: el curso de 5 días empieza en lunes (sesión del 23/10/2026)
  ['El primer día puede ser justo a los 12 meses: con hoy 13/12/2026, el lunes 13/12/2027 pasa (decisión 3)', 'ok', '2026-12-13 10:00', `
     UPDATE apd.grupo SET fecha_inicio = '2027-12-13' WHERE id = ${GRUPO_INTEGRACION};`],
  ['Un grupo nuevo con el primer día en el año 6110 (fecha pegada) se rechaza (decisión 3)', { codigo: 'inicio_muy_lejano' }, '2026-12-09 10:00', `
     INSERT INTO apd.grupo (tipo_acreditacion, modalidad, integracion, fecha_inicio) VALUES ('dictaminador', 'nueva', 'combinado', '6110-02-20');`],

  // ── A2-01 · Decisión 8: al cancelar, la cita abierta queda «cancelada» ──
  ['Al cancelar con la cita por atender, la cita queda «cancelada» con el motivo y en la bitácora (decisión 8)', 'ok', null, `
     CREATE TEMP TABLE s AS SELECT ${CITA_SOL} AS id;
     UPDATE apd.solicitud SET estado = 'cancelada', motivo_cierre = 'La persona desistió.' WHERE id = (SELECT id FROM s);
     DO $$ BEGIN
       ASSERT NOT EXISTS (SELECT 1 FROM apd.cita WHERE solicitud_id = (SELECT id FROM s) AND resultado IN ('pendiente', 'en_pausa'));
       ASSERT (SELECT observacion = 'Solicitud cancelada: La persona desistió.' AND atendida_en IS NOT NULL FROM apd.cita
                WHERE solicitud_id = (SELECT id FROM s) AND resultado = 'cancelada');
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE entidad_id = (SELECT id FROM s)::text AND accion = 'cita' AND detalle LIKE 'pendiente → cancelada%');
     END $$;`],
  ['También la cita en pausa, aunque cancele la persona (decisión 8)', 'ok', '2026-12-15 10:30', `
     CREATE TEMP TABLE s AS SELECT ${CITA_SOL} AS id;
     ${PAUSA_DOC}
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', (SELECT solicitante_id::text FROM apd.solicitud WHERE id = (SELECT id FROM s)), true);
     UPDATE apd.solicitud SET estado = 'cancelada', motivo_cierre = 'Ya no puede asistir.' WHERE id = (SELECT id FROM s);
     DO $$ BEGIN ASSERT (SELECT resultado = 'cancelada' AND pausada_en IS NOT NULL FROM apd.cita
                          WHERE solicitud_id = (SELECT id FROM s) ORDER BY creada_en DESC LIMIT 1); END $$;`],
  // ── C8-A · Cancelar la solicitud (auditoría C8, decisión D1 de Liber del 20/12/2026) ──
  ['C8-A: la persona cancela en línea su solicitud en revisión, con su motivo en la bitácora', 'ok', null, `
     CREATE TEMP TABLE s AS SELECT ${ENVIADA} AS id;
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', (SELECT solicitante_id::text FROM apd.solicitud WHERE id = (SELECT id FROM s)), true);
     UPDATE apd.solicitud SET estado = 'cancelada', motivo_cierre = 'Cancelada por la persona: Ya no la necesito.' WHERE id = (SELECT id FROM s);
     DO $$ BEGIN
       ASSERT (SELECT estado = 'cancelada' FROM apd.solicitud WHERE id = (SELECT id FROM s));
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE entidad_id = (SELECT id FROM s)::text AND detalle LIKE '%Ya no la necesito%');
     END $$;`],
  ['C8-A: la persona cancela también con su cita asignada, antes del cotejo documental', 'ok', null, `
     CREATE TEMP TABLE s AS SELECT ${CITA_SOL} AS id;
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', (SELECT solicitante_id::text FROM apd.solicitud WHERE id = (SELECT id FROM s)), true);
     UPDATE apd.solicitud SET estado = 'cancelada', motivo_cierre = 'Cancelada por la persona: Me equivoqué de curso.' WHERE id = (SELECT id FROM s);
     DO $$ BEGIN ASSERT (SELECT resultado = 'cancelada' FROM apd.cita WHERE solicitud_id = (SELECT id FROM s) ORDER BY creada_en DESC LIMIT 1); END $$;`],
  ['C8-A: la persona no cancela la solicitud de otra cuenta (P170)', { codigo: 'no_es_de_la_persona' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', gen_random_uuid()::text, true);
     UPDATE apd.solicitud SET estado = 'cancelada', motivo_cierre = 'Cancelada por la persona: Otro motivo.' WHERE id = ${ENVIADA};`],
  ['C8-A: sin el id de su cuenta, la persona tampoco cancela (P170)', { codigo: 'no_es_de_la_persona' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true);
     UPDATE apd.solicitud SET estado = 'cancelada', motivo_cierre = 'Cancelada por la persona: Otro motivo.' WHERE id = ${ENVIADA};`],
  ['C8-A: después del cotejo documental la persona ya no cancela en línea', { codigo: 'cancelar_tras_cotejo' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', (SELECT solicitante_id::text FROM apd.solicitud WHERE id = ${POR_FACTURAR}), true);
     UPDATE apd.solicitud SET estado = 'cancelada', motivo_cierre = 'Cancelada por la persona: Ya no la necesito.' WHERE id = ${POR_FACTURAR};`],
  ['C8-A: el personal cancela después del cotejo documental, con la causa en el motivo', 'ok', null, `
     CREATE TEMP TABLE s AS SELECT ${POR_FACTURAR} AS id;
     UPDATE apd.solicitud SET estado = 'cancelada', motivo_cierre = 'La persona lo pidió: avisó en el Vivero que ya no tomará el curso.' WHERE id = (SELECT id FROM s);
     DO $$ BEGIN ASSERT (SELECT estado = 'cancelada' AND motivo_cierre LIKE 'La persona lo pidió:%' FROM apd.solicitud WHERE id = (SELECT id FROM s)); END $$;`],
  ['C8-A: el personal cancela una solicitud con grupo y la persona sale del grupo', 'ok', null, `
     CREATE TEMP TABLE s AS SELECT i.solicitud_id AS id FROM apd.inscripcion i JOIN apd.solicitud x ON x.id = i.solicitud_id WHERE i.activa AND x.estado = 'inscrita' ORDER BY x.folio LIMIT 1;
     UPDATE apd.solicitud SET estado = 'cancelada', motivo_cierre = 'Documento falso o alterado (lineamientos, art. 31): la identificación no corresponde.' WHERE id = (SELECT id FROM s);
     DO $$ BEGIN ASSERT NOT EXISTS (SELECT 1 FROM apd.inscripcion WHERE solicitud_id = (SELECT id FROM s) AND activa); END $$;`],
  // ── C8-B · Reprogramar la cita (auditoría C8, decisión D2 de Liber del 20/12/2026) ──
  ['C8-B: el personal reprograma la cita antes de su día, con motivo; la anterior queda «reprogramada» y no cuenta', 'ok', '2026-12-09 10:00', `
     CREATE TEMP TABLE s AS SELECT ${CITA_SOL} AS id;
     SELECT set_config('apd.motivo', 'Avisó por teléfono que ese día tiene trabajo.', true);
     UPDATE apd.solicitud SET cita_en = '2026-12-17 12:30-06' WHERE id = (SELECT id FROM s);
     DO $$ BEGIN
       ASSERT (SELECT count(*) FROM apd.cita WHERE solicitud_id = (SELECT id FROM s) AND resultado = 'reprogramada' AND observacion LIKE 'Reprogramada: Avisó%') = 1;
       ASSERT (SELECT count(*) FROM apd.cita WHERE solicitud_id = (SELECT id FROM s) AND resultado = 'pendiente' AND programada_en = '2026-12-17 12:30-06') = 1;
       ASSERT NOT EXISTS (SELECT 1 FROM apd.cita WHERE solicitud_id = (SELECT id FROM s) AND resultado = 'no_se_presento');
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE entidad_id = (SELECT id FROM s)::text AND accion = 'cita' AND detalle LIKE 'pendiente → reprogramada%');
     END $$;`],
  ['C8-B: sólo se reprograma una vez por solicitud (reprogramaciones_cita)', { codigo: 'reprogramacion_agotada' }, '2026-12-09 10:00', `
     SELECT set_config('apd.motivo', 'Avisó por teléfono que ese día tiene trabajo.', true);
     UPDATE apd.solicitud SET cita_en = '2026-12-17 12:30-06' WHERE id = ${CITA_SOL};
     UPDATE apd.solicitud SET cita_en = '2026-12-18 12:30-06' WHERE id = ${CITA_SOL};`],
  ['C8-B: sin motivo no se reprograma', { codigo: 'reprogramar_sin_motivo' }, '2026-12-09 10:00', `
     UPDATE apd.solicitud SET cita_en = '2026-12-17 12:30-06' WHERE id = ${CITA_SOL};`],
  ['C8-B: el día de la cita ya no se reprograma: se registra lo que pasó', { codigo: 'cita_abierta' }, '2026-12-15 09:00', `
     SELECT set_config('apd.motivo', 'Avisó por teléfono que ese día tiene trabajo.', true);
     UPDATE apd.solicitud SET cita_en = '2026-12-17 12:30-06' WHERE id = ${CITA_SOL};`],
  ['C8-B: la persona no reprograma su cita', { codigo: 'cita_de_personal' }, '2026-12-09 10:00', `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', ((SELECT solicitante_id FROM apd.solicitud WHERE id = ${CITA_SOL} LIMIT 1))::text, true), set_config('apd.motivo', 'Ese día tengo trabajo, gracias.', true);
     UPDATE apd.solicitud SET cita_en = '2026-12-17 12:30-06' WHERE id = ${CITA_SOL};`],
  ['C8-B: nadie marca una cita como «reprogramada» a mano', { codigo: 'cita_sin_reprogramar' }, '2026-12-09 10:00', `
     UPDATE apd.cita SET resultado = 'reprogramada', observacion = 'x' WHERE solicitud_id = ${CITA_SOL} AND resultado = 'pendiente';`],
  ['APD-S-2026-00045 (cancelada) tiene su cita «cancelada», con el motivo (decisión 8)', 'ok', null, `DO $$ BEGIN
     ASSERT (SELECT bool_and(c.resultado = 'cancelada' AND c.observacion LIKE 'Solicitud cancelada: %') FROM apd.cita c
              JOIN apd.solicitud s ON s.id = c.solicitud_id WHERE s.folio = 'APD-S-2026-00045'); END $$;`],
  ['Ninguna cita queda abierta en una solicitud sin cita asignada (A2-01)', 'ok', null, `DO $$ BEGIN
     ASSERT NOT EXISTS (SELECT 1 FROM apd.cita c JOIN apd.solicitud s ON s.id = c.solicitud_id
                         WHERE c.resultado IN ('pendiente', 'en_pausa') AND s.estado <> 'validada_en_linea'); END $$;`],
  ['Una cita no se marca «cancelada» a mano (decisión 8)', { codigo: 'cita_sin_cancelacion' }, null, `
     UPDATE apd.cita SET resultado = 'cancelada', observacion = 'x' WHERE solicitud_id = ${CITA_SOL} AND resultado = 'pendiente';`],

  // ── D-01 · Acreditaciones migradas (pruebas 1 a 4 de r2 y la restricción) ──
  ['D-01 · Una sesión de solicitante no da de alta una acreditación migrada', { codigo: 'migracion_sin_permiso' }, null, `
     ${COMO('solicitante')}
     INSERT INTO apd.acreditacion (numero, solicitante_id, tipo_acreditacion, emitida_en, origen)
     VALUES ('PD-2025-K900', ${SIN_ACRED}, 'poda', '2026-01-26', 'kobo');`],
  ['D-01 · El personal tampoco: la migración es sólo de la cuenta de migración', { codigo: 'migracion_sin_permiso' }, null, `
     INSERT INTO apd.acreditacion (numero, solicitante_id, tipo_acreditacion, emitida_en, origen)
     VALUES ('PD-2025-K901', ${SIN_ACRED}, 'poda', '2026-01-26', 'papel');`],
  ['D-01 · Una migrada no usa la serie del sistema (PD-AAAA-NNNN): chocaría con la siguiente emisión', { codigo: 'migrada_con_serie' }, null, `
     ${COMO('migracion')}
     INSERT INTO apd.acreditacion (numero, solicitante_id, tipo_acreditacion, emitida_en, origen)
     VALUES ('PD-2026-0009', ${SIN_ACRED}, 'poda', '2026-11-26', 'kobo');`],
  ['D-01 · Una migrada no se emite en el futuro', { codigo: 'migrada_futura' }, '2026-12-12 10:00', `
     ${COMO('migracion')}
     INSERT INTO apd.acreditacion (numero, solicitante_id, tipo_acreditacion, emitida_en, origen)
     VALUES ('PD-2026-K902', ${SIN_ACRED}, 'dictaminador', '2027-01-26', 'kobo');`],
  ['D-01 · La carga de migración da de alta una con su número original y su fecha', 'ok', '2026-12-12 10:00', `
     ${COMO('migracion')}
     INSERT INTO apd.acreditacion (numero, solicitante_id, tipo_acreditacion, emitida_en, origen)
     VALUES ('PD-2025-K903', ${SIN_ACRED}, 'poda', '2026-01-26', 'kobo');
     DO $$ BEGIN ASSERT (SELECT vence_en = '2027-01-25' FROM apd.acreditacion WHERE numero = 'PD-2025-K903'); END $$;`],
  ['D-01 · Aun sin disparadores (administración), una migrada con la forma de la serie la rechaza la restricción', { sqlstate: '23514' }, null, `
     SET LOCAL session_replication_role = replica;
     INSERT INTO apd.acreditacion (numero, solicitante_id, tipo_acreditacion, emitida_en, vigente_desde, vence_en, origen)
     VALUES ('PD-2026-0999', ${SIN_ACRED}, 'poda', '2026-11-26', '2026-11-26', '2027-11-25', 'kobo');`, 'admin'],
  ['Una migrada sin número se rechaza', { codigo: 'migrada_sin_numero' }, null, `
     ${COMO('migracion')}
     INSERT INTO apd.acreditacion (numero, solicitante_id, tipo_acreditacion, emitida_en, origen)
     VALUES ('  ', ${SIN_ACRED}, 'poda', '2026-01-26', 'kobo');`],

  // ── D-07 · Bloqueo por intentos fallidos ──
  ['D-07 · Existe el parámetro del número de intentos y del tiempo de bloqueo', 'ok', null, `DO $$ BEGIN
     ASSERT (SELECT count(*) FROM apd.parametro WHERE clave ~ '(intento|bloqueo)') >= 2;
     ASSERT (SELECT valor FROM apd.parametro WHERE clave = 'intentos_maximos') = '5';
     ASSERT (SELECT valor FROM apd.parametro WHERE clave = 'minutos_bloqueo') = '15'; END $$;`],
  ['D-07 · Al llegar al máximo de intentos la base pone bloqueada_hasta', 'ok', null, `
     ${COMO('sistema')}
     UPDATE apd.solicitante SET intentos_fallidos = 5 WHERE id = ${ACTIVA};
     DO $$ BEGIN ASSERT (SELECT bloqueada_hasta > apd.ahora() FROM apd.solicitante WHERE id = (SELECT id FROM apd.solicitante WHERE estado = 'activa' ORDER BY curp LIMIT 1)); END $$;`],
  ['D-07 · Quitar un bloqueo vigente deja constancia en la bitácora', 'ok', null, `
     ${COMO('sistema')}
     UPDATE apd.solicitante SET intentos_fallidos = 5, bloqueada_hasta = now() + interval '15 minutes' WHERE id = ${ACTIVA};
     UPDATE apd.solicitante SET intentos_fallidos = 0, bloqueada_hasta = NULL WHERE id = ${ACTIVA};
     DO $$ BEGIN ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE entidad_id = (SELECT id::text FROM apd.solicitante WHERE estado = 'activa' ORDER BY curp LIMIT 1)
                                 AND accion = 'desbloqueo_intentos'); END $$;`],
  ['D-07 · Cinco intentos fallidos con apd.anotar_intento bloquean la entrada 15 minutos', 'ok', '2026-12-09 10:00', `
     ${COMO('sistema')}
     ${INTENTOS5}
     DO $$ BEGIN
       ASSERT (SELECT intentos FROM r WHERE n = 4) = 4 AND (SELECT bloqueada_hasta FROM r WHERE n = 4) IS NULL;
       ASSERT (SELECT intentos FROM r WHERE n = 5) = 5;
       ASSERT (SELECT bloqueada_hasta FROM r WHERE n = 5) = '2026-12-09 10:15-06';
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'bloqueo_intentos' AND usuario = 'prueba.automatica');
     END $$;`],
  ['D-07 · Más intentos durante el bloqueo no lo alargan', 'ok', '2026-12-09 10:00', `
     ${COMO('sistema')}
     ${INTENTOS5}
     SELECT set_config('apd.ahora_simulado', '2026-12-09 10:10:00-06', true);
     DO $$ BEGIN ASSERT (SELECT bloqueada_hasta FROM apd.anotar_intento((SELECT curp FROM apd.solicitante WHERE estado = 'activa' ORDER BY curp LIMIT 1)))
                      = '2026-12-09 10:15-06'; END $$;`],
  ['D-07 · Con el bloqueo vigente, ni la contraseña correcta entra', { codigo: 'cuenta_bloqueada_intentos' }, '2026-12-09 10:00', `
     ${COMO('sistema')}
     ${INTENTOS5}
     SELECT apd.acceso_correcto((SELECT curp FROM apd.solicitante WHERE id = ${ACTIVA}));`],
  ['D-07 · Pasado el bloqueo, el acceso correcto vuelve el contador a 0', 'ok', '2026-12-09 10:00', `
     ${COMO('sistema')}
     ${INTENTOS5}
     SELECT set_config('apd.ahora_simulado', '2026-12-09 10:16:00-06', true);
     DO $$ BEGIN ASSERT apd.acceso_correcto((SELECT curp FROM apd.solicitante WHERE estado = 'activa' ORDER BY curp LIMIT 1));
                  ASSERT (SELECT intentos_fallidos = 0 AND bloqueada_hasta IS NULL FROM apd.solicitante WHERE estado = 'activa' ORDER BY curp LIMIT 1); END $$;`],
  ['D-07 · Un intento después de un bloqueo vencido empieza la cuenta de nuevo', 'ok', '2026-12-09 10:00', `
     ${COMO('sistema')}
     ${INTENTOS5}
     SELECT set_config('apd.ahora_simulado', '2026-12-09 10:20:00-06', true);
     DO $$ BEGIN ASSERT (SELECT intentos = 1 AND bloqueada_hasta IS NULL FROM apd.anotar_intento((SELECT curp FROM apd.solicitante WHERE estado = 'activa' ORDER BY curp LIMIT 1))); END $$;`],
  ['D-07 · Un intento con una CURP sin cuenta no devuelve nada', 'ok', null, `DO $$ BEGIN
     ASSERT NOT EXISTS (SELECT 1 FROM apd.anotar_intento('XAXX991231HNEXXX09')); END $$;`],

  // ── D-10 · public fuera del search_path de la cuenta ──
  ['D-10 · El search_path de apd_api no incluye public', 'ok', null, `DO $$ BEGIN
     ASSERT current_setting('search_path') !~ 'public'; END $$;`],
  // La prueba 13 de r2 concede CREATE a PUBLIC (como PostgreSQL 13-14 de fábrica) y espera 42501: eso sólo se cumple con
  // el REVOKE que hace la administración (docs/REGLAS.md, «Permisos»). Aquí se comprueba que en esta base nadie puede crear en public.
  ['D-10 · Ni la cuenta ni PUBLIC pueden crear en public (en PostgreSQL 13-14, tras el REVOKE de REGLAS.md)', 'ok', null, `DO $$ BEGIN
     ASSERT NOT has_schema_privilege('apd_api', 'public', 'CREATE');
     ASSERT NOT has_schema_privilege('public', 'public', 'CREATE'); END $$;`, 'admin'],

  // ── D-06 · Lo que se puede en la base: quién captura asistencia y examen ──
  // Pendiente (D-06, fuera de la base): la pertenencia de la fila a la persona de la sesión (contexto apd.solicitante_id o
  // RLS) y que las tablas con datos de personas tengan seguridad por renglón; se resuelve con el backend en la etapa 3.
  ['D-06 · La asistencia la captura una sesión de personal, no de solicitante', { codigo: 'captura_de_personal' }, '2026-12-09 10:00', `
     ${COMO('solicitante', 'instructor.ficticio')}
     ${CALIFICA} INSERT INTO apd.asistencia (inscripcion_id, dia, asistio, capturada_por)
     SELECT i.id, 3, true, 'otra.persona' FROM apd.inscripcion i JOIN apd.grupo g ON g.id = i.grupo_id
      WHERE g.estado = 'en_curso' AND i.activa
        AND NOT EXISTS (SELECT 1 FROM apd.asistencia a WHERE a.inscripcion_id = i.id AND a.dia = 3) LIMIT 1; ${VUELVE_A_ATENCION}`],
  ['D-06 · Quien captura la asistencia queda como la cuenta de la sesión (capturada_por = apd.usuario)', 'ok', '2026-12-09 10:00', `
     ${COMO('personal', 'instructor.ficticio')}
     ${CALIFICA} INSERT INTO apd.asistencia (inscripcion_id, dia, asistio, capturada_por)
     SELECT i.id, 3, true, 'otra.persona' FROM apd.inscripcion i JOIN apd.grupo g ON g.id = i.grupo_id
      WHERE g.estado = 'en_curso' AND i.activa
        AND NOT EXISTS (SELECT 1 FROM apd.asistencia a WHERE a.inscripcion_id = i.id AND a.dia = 3) LIMIT 1; ${VUELVE_A_ATENCION}
     DO $$ BEGIN ASSERT NOT EXISTS (SELECT 1 FROM apd.asistencia WHERE capturada_por = 'otra.persona'); END $$;`],
  ['D-06 · La calificación la captura una sesión de personal, a su propio nombre', { codigo: 'captura_de_personal' }, '2026-12-11 10:00', `
     ${ASISTE21}
     SELECT set_config('apd.usuario_tipo', 'solicitante', true);
     ${CALIFICA}
     INSERT INTO apd.examen (inscripcion_id, presentado_en, calificacion, capturado_por) VALUES (${INS21}, '2026-12-11', 9, 'otra.persona');
     ${DEJA_DE_CALIFICAR}`],
  ['D-06 · Quien captura la calificación queda como la cuenta de la sesión', 'ok', '2026-12-11 10:00', `
     ${ASISTE21}
     ${CALIFICA}
     INSERT INTO apd.examen (inscripcion_id, presentado_en, calificacion, capturado_por) VALUES (${INS21}, '2026-12-11', 9, 'otra.persona');
     ${DEJA_DE_CALIFICAR}
     DO $$ BEGIN ASSERT (SELECT capturado_por FROM apd.examen WHERE calificacion = 9 AND presentado_en = '2026-12-11') = 'prueba.automatica'; END $$;`],

  // ── E2-01 a E2-03 en secuencia (con dos conexiones: herramientas/probar-concurrencia.sh) ──
  ['Una segunda revisión de la misma vuelta se rechaza: ya la registró otra persona (E2-01)', { codigo: 'revision_ya_registrada' }, '2026-12-09 19:00', `
     ${LISTA_PARA_VALIDAR(S44)}
     INSERT INTO apd.revision (solicitud_id, resultado, revisor) VALUES (${S44}, 'validada', 'prueba.automatica');
     INSERT INTO apd.revision (solicitud_id, resultado, observacion_general, revisor) VALUES (${S44}, 'con_observaciones', 'Otra revisión.', 'otra.revisora');`],
  ['Un documento ya decidido en esta vuelta no se vuelve a revisar (E2-01)', { codigo: 'revision_ya_registrada' }, null, `
     INSERT INTO apd.revision (solicitud_id, resultado, observacion_general, revisor) VALUES (${S44}, 'con_observaciones', 'Corrige el comprobante de domicilio.', 'prueba.automatica');
     UPDATE apd.documento SET estado = 'aceptado', revisado_por = 'otra.revisora' WHERE solicitud_id = ${S44} AND requisito = 'comprobante_domicilio' AND vigente;`],
  ['Una solicitud que no está enviada no se revisa', { codigo: 'revision_fuera_de_turno' }, null, `
     INSERT INTO apd.revision (solicitud_id, resultado, revisor) VALUES (${BORRADOR}, 'validada', 'prueba.automatica');`],
  ['Los documentos de una solicitud en espera de grupo ya no se revisan', { codigo: 'revision_fuera_de_turno' }, null, `
     UPDATE apd.documento SET estado = 'con_observacion', observacion = 'x', revisado_por = 'prueba.automatica'
      WHERE ctid = (SELECT d.ctid FROM apd.documento d JOIN apd.solicitud s ON s.id = d.solicitud_id
                     WHERE s.estado = 'lista_para_curso' AND d.vigente ORDER BY s.folio LIMIT 1);`],
  ['Las observaciones necesitan un texto general o un documento observado', { codigo: 'observaciones_vacias' }, null, `
     INSERT INTO apd.revision (solicitud_id, resultado, revisor) VALUES (${S44}, 'con_observaciones', 'prueba.automatica');`],
  ['No se da de baja a quien ya presentó examen (E2-03)', { codigo: 'baja_con_examen' }, '2026-12-11 10:00', `
     ${ASISTE21}
     ${CALIFICA}
     INSERT INTO apd.examen (inscripcion_id, presentado_en, calificacion, capturado_por) VALUES (${INS21}, '2026-12-11', 9, 'x');
     ${DEJA_DE_CALIFICAR}
     UPDATE apd.inscripcion SET activa = false, motivo_baja = 'Baja solicitada' WHERE id = (SELECT inscripcion_id FROM apd.examen WHERE calificacion = 9 AND presentado_en = '2026-12-11');`],
  ['Con el examen capturado, la asistencia ya no cambia (E2-03)', { codigo: 'asistencia_cerrada' }, '2026-12-11 10:00', `
     ${ASISTE21}
     ${CALIFICA}
     INSERT INTO apd.examen (inscripcion_id, presentado_en, calificacion, capturado_por) VALUES (${INS21}, '2026-12-11', 9, 'x');
     ${DEJA_DE_CALIFICAR}
     ${CALIFICA} UPDATE apd.asistencia SET asistio = false WHERE dia = 5 AND inscripcion_id = (SELECT inscripcion_id FROM apd.examen WHERE calificacion = 9 AND presentado_en = '2026-12-11'); ${VUELVE_A_ATENCION}`],
  ['Una inscripción dada de baja no recibe calificación', { codigo: 'inscripcion_inactiva' }, '2026-12-11 10:00', `
     ${ASISTE21}
     CREATE TEMP TABLE i AS SELECT ${INS21} AS id;
     UPDATE apd.inscripcion SET activa = false, motivo_baja = 'Baja solicitada' WHERE id = (SELECT id FROM i);
     ${CALIFICA}
     INSERT INTO apd.examen (inscripcion_id, presentado_en, calificacion, capturado_por) VALUES ((SELECT id FROM i), '2026-12-11', 9, 'x');
     ${DEJA_DE_CALIFICAR}`],
  ['Una baja necesita motivo', { codigo: 'baja_sin_motivo' }, null, `
     UPDATE apd.inscripcion SET activa = false WHERE id = (SELECT id FROM apd.inscripcion WHERE grupo_id = ${GRUPO_INTEGRACION} AND activa LIMIT 1);`],
  ['Una inscripción dada de baja no se reactiva', { codigo: 'inscripcion_inmutable' }, null, `
     UPDATE apd.inscripcion SET activa = true WHERE ctid = (SELECT ctid FROM apd.inscripcion WHERE NOT activa LIMIT 1);`],

  // ── A1-03 · Un caso por cada regla con código que no tenía ninguno ──
  ['Ni la administración cambia la fecha de alta de una cuenta', { codigo: 'campo_inmutable' }, null, `
     UPDATE apd.solicitante SET creada_en = creada_en - interval '1 day' WHERE id = ${ACTIVA};`, 'admin'],
  // D1-06 (decisión de Liber del 13/12/2026): sin bandera de dato de prueba; la prueba en el servidor se vacía con
  // db/apd/vaciar-tras-prueba.sql
  ['La base no tiene la marca es_ficticio en ninguna tabla (D1-06)', 'ok', null, `DO $$ BEGIN
     ASSERT NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'apd' AND column_name = 'es_ficticio'),
       'queda una columna es_ficticio';
   END $$;`],
  ['Ni la administración cambia el número de expediente', { codigo: 'expediente_fijo' }, null, `
     UPDATE apd.solicitante SET numero_expediente = 'EXP-2026-9999' WHERE id = (SELECT id FROM apd.solicitante WHERE numero_expediente IS NOT NULL ORDER BY curp LIMIT 1);`, 'admin'],
  ['Ni la administración modifica una acreditación emitida', { codigo: 'acreditacion_inmutable' }, null, `
     UPDATE apd.acreditacion SET vence_en = vence_en + 30 WHERE numero = 'PD-2026-0001';`, 'admin'],
  ['Para pasar a observaciones hay que registrar la revisión', { codigo: 'sin_revision' }, null, `
     UPDATE apd.solicitud SET estado = 'con_observaciones' WHERE id = ${S44};`],
  ['Validar sin todos los documentos aceptados se rechaza', { codigo: 'documentos_sin_aceptar' }, '2026-12-09 19:00', `
     UPDATE apd.solicitud SET cita_en = '2026-12-16 10:30-06' WHERE id = ${S44};
     INSERT INTO apd.revision (solicitud_id, resultado, revisor) VALUES (${S44}, 'validada', 'prueba.automatica');`],
  ['Validar sin cita de cotejo se rechaza', { codigo: 'sin_cita' }, null, `
     UPDATE apd.documento SET estado = 'aceptado', revisado_por = 'prueba.automatica' WHERE solicitud_id = ${S44} AND vigente;
     INSERT INTO apd.revision (solicitud_id, resultado, revisor) VALUES (${S44}, 'validada', 'prueba.automatica');`],
  ['La persona no cambia los estudios de una solicitud enviada', { codigo: 'solicitud_cerrada' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', (SELECT solicitante_id::text FROM apd.solicitud WHERE id = ${S44}), true);
     UPDATE apd.solicitud SET nivel_estudios = 'secundaria' WHERE id = ${S44};`],
  ['La persona no cambia la adscripción de una solicitud enviada', { codigo: 'solicitud_cerrada' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', (SELECT solicitante_id::text FROM apd.solicitud WHERE id = ${S44}), true);
     UPDATE apd.solicitud SET adscripcion = 'alcaldia', organizacion_id = (SELECT id FROM apd.organizacion WHERE clave = 'tlalpan') WHERE id = ${S44};`],
  // «Corregir un dato», bloque 3 (22/12/2026; P216): adscripción y estudios de una solicitud enviada, antes de su grupo
  ['El personal corrige la adscripción de una solicitud enviada, con motivo: queda antes y después', 'ok', null, `
     ${CORRIGE('revision_cotejo', 'soporte')}
     UPDATE apd.solicitud SET adscripcion = 'alcaldia', organizacion_id = (SELECT id FROM apd.organizacion WHERE clave = 'tlalpan') WHERE id = ${S44};
     DO $$ BEGIN ASSERT (SELECT valor_anterior = 'Independiente' AND valor_nuevo LIKE 'Alcaldía: %' AND pedida_en = 'soporte' AND perfil = 'revision_cotejo'
                           FROM apd.correccion WHERE dato = 'adscripcion' AND solicitud_id = ${S44});
     ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'correccion_adscripcion' AND entidad_id = (${S44})::text); END $$;`],
  ['El personal corrige los estudios de una solicitud en espera de grupo: queda antes y después', 'ok', null, `
     ${CORRIGE('administracion', 'cita')}
     UPDATE apd.solicitud SET nivel_estudios = 'preparatoria' WHERE folio = 'APD-S-2026-00038';
     DO $$ BEGIN ASSERT (SELECT valor_anterior = 'Secundaria' AND valor_nuevo = 'Preparatoria o bachillerato'
                           FROM apd.correccion WHERE dato = 'estudios' AND solicitud_id = (SELECT id FROM apd.solicitud WHERE folio = 'APD-S-2026-00038')); END $$;`],
  ['Sin motivo, el personal no corrige la adscripción', { codigo: 'correccion_sin_motivo' }, null, `
     SELECT set_config('apd.perfil', 'revision_cotejo', true), set_config('apd.pedida_en', 'cita', true);
     UPDATE apd.solicitud SET adscripcion = 'alcaldia', organizacion_id = (SELECT id FROM apd.organizacion WHERE clave = 'tlalpan') WHERE id = ${S44};`],
  ['Facturación no corrige los estudios de una solicitud', { codigo: 'correccion_sin_permiso' }, null, `
     ${CORRIGE('facturacion', 'soporte')}
     UPDATE apd.solicitud SET nivel_estudios = 'preparatoria' WHERE folio = 'APD-S-2026-00038';`],
  ['Con grupo, la adscripción ya no se corrige: primero se le da de baja', { codigo: 'correccion_con_grupo' }, null, `
     ${CORRIGE('revision_cotejo', 'cita')}
     UPDATE apd.solicitud SET adscripcion = 'independiente', organizacion_id = NULL WHERE folio = 'APD-S-2026-00021';`],
  ['Una solicitud cerrada no se corrige', { codigo: 'solicitud_cerrada' }, null, `
     ${CORRIGE('revision_cotejo', 'soporte')}
     UPDATE apd.solicitud SET nivel_estudios = 'primaria' WHERE id = (SELECT id FROM apd.solicitud WHERE estado = 'cancelada' ORDER BY folio LIMIT 1);`],
  ['Los estudios corregidos van completos: con licenciatura, la carrera', { codigo: 'correccion_estudios_incompletos' }, null, `
     ${CORRIGE('revision_cotejo', 'cita')}
     UPDATE apd.solicitud SET nivel_estudios = 'licenciatura', carrera = NULL WHERE folio = 'APD-S-2026-00038';`],
  ['Dictaminador ya validado: un estudio corregido que pide más experiencia de la que tiene necesita otra revisión', { codigo: 'correccion_perfil_no_cumple' }, null, `
     ${CORRIGE('revision_cotejo', 'cita')}
     UPDATE apd.solicitud SET estatus_estudios = 'concluido' WHERE folio = 'APD-S-2026-00016';`],
  ['Dictaminador ya validado: con otra carrera afín el perfil sigue cumpliendo y se corrige', 'ok', null, `
     ${CORRIGE('revision_cotejo', 'cita')}
     UPDATE apd.solicitud SET carrera = 'Biología' WHERE folio = 'APD-S-2026-00016';
     DO $$ BEGIN ASSERT (SELECT perfil_academico = 'licenciatura_afin' AND experiencia_minima = 2 FROM apd.solicitud WHERE folio = 'APD-S-2026-00016');
     ASSERT (SELECT valor_nuevo LIKE '%Biología%' FROM apd.correccion WHERE dato = 'estudios'
               AND solicitud_id = (SELECT id FROM apd.solicitud WHERE folio = 'APD-S-2026-00016')); END $$;`],
  ['Una factura de gobierno que ampara a varias: la adscripción de una no se corrige', { codigo: 'correccion_factura_compartida' }, null, `
     SET LOCAL session_replication_role = replica;
     UPDATE apd.solicitud SET factura_id = (SELECT factura_id FROM apd.solicitud WHERE folio = 'APD-S-2026-00012') WHERE folio = 'APD-S-2026-00031';
     SET LOCAL session_replication_role = origin;
     ${CORRIGE('revision_cotejo', 'cita')}
     UPDATE apd.solicitud SET adscripcion = 'independiente', organizacion_id = NULL WHERE folio = 'APD-S-2026-00012';`, 'postgres'],
  ['El curso de una solicitud enviada no cambia', { codigo: 'curso_fijo' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true);
     UPDATE apd.solicitud SET modalidad = 'renovacion' WHERE id = ${DICT_OBS};`],
  ['Dictaminador nueva sin años de experiencia no se envía', { codigo: 'falta_perfil' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true);
     UPDATE apd.solicitud SET anios_experiencia = NULL WHERE id = ${DICT_OBS};
     UPDATE apd.solicitud SET estado = 'enviada' WHERE id = ${DICT_OBS};`],
  ['Una solicitud nace como borrador', { codigo: 'alta_fuera_de_borrador' }, null, `
     ${LA_PERSONA(SIN_ACRED)}
     INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad, estado) VALUES (${SIN_ACRED}, 'poda', 'nueva', 'enviada');`],
  ['La acreditación a renovar es de la persona', { codigo: 'anterior_no_corresponde' }, '2026-12-15 10:00', `
     ${LA_PERSONA(PERSONA_VIGENTE)}
     INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad, acreditacion_anterior_id)
     VALUES (${PERSONA_VIGENTE}, 'poda', 'renovacion', ${ACRED_POR_VENCER});`],
  ['Sólo se renueva la acreditación más reciente', { codigo: 'anterior_no_es_la_ultima' }, '2026-12-15 10:00', `
     ${COMO('migracion')}
     INSERT INTO apd.acreditacion (id, numero, solicitante_id, tipo_acreditacion, emitida_en, origen)
     VALUES ('00000000-0000-4000-a000-000000000052', 'PD-2024-K999', ${PERSONA_VIGENTE}, 'poda', '2025-01-15', 'kobo');
     ${COMO('solicitante')}
     SELECT set_config('apd.solicitante_id', (${PERSONA_VIGENTE})::text, true);
     INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad, acreditacion_anterior_id)
     VALUES (${PERSONA_VIGENTE}, 'poda', 'renovacion', '00000000-0000-4000-a000-000000000052');`],
  ['Con la cita validada, pasar a observaciones exige decir qué no coincidió', { codigo: 'cotejo_sin_motivo' }, null, `
     UPDATE apd.solicitud SET estado = 'con_observaciones' WHERE id = ${CITA_SOL};`],
  ['…y marcar el documento: sin él, la persona no tendría qué corregir (C8-08)', { codigo: 'cotejo_sin_documento' }, null, `
     SELECT set_config('apd.motivo', 'No coincide un documento.', true);
     UPDATE apd.solicitud SET estado = 'con_observaciones' WHERE id = ${CITA_SOL};`],
  ['Una cita sólo nace al asignarla a una solicitud validada', { codigo: 'cita_fuera_de_turno' }, null, `
     INSERT INTO apd.cita (solicitud_id, programada_en) VALUES (${S44}, '2026-12-16 10:00-06');`],
  ['Una cita en pausa no regresa a «Por atender»', { codigo: 'cita_transicion' }, '2026-12-15 10:30', `
     ${PAUSA_DOC}
     UPDATE apd.cita SET resultado = 'pendiente' WHERE solicitud_id = ${CITA_SOL} AND resultado = 'en_pausa';`],
  ['Con un documento que no coincidió no se concluye el cotejo', { codigo: 'documentos_sin_cotejar' }, '2026-12-15 10:30', `
     CREATE TEMP TABLE s AS SELECT id, solicitante_id FROM apd.solicitud WHERE id = ${CITA_SOL};
     UPDATE apd.fotografia SET estado = 'confirmada' WHERE solicitante_id = (SELECT solicitante_id FROM s) AND vigente AND estado = 'pendiente';
     UPDATE apd.documento SET estado = 'con_observacion', observacion = 'No coincide.', revisado_por = 'prueba.automatica'
      WHERE solicitud_id = (SELECT id FROM s) AND requisito = 'comprobante_domicilio' AND vigente;
     UPDATE apd.cita SET resultado = 'atendida' WHERE solicitud_id = (SELECT id FROM s) AND resultado = 'pendiente';
     UPDATE apd.solicitud SET estado = 'lista_para_curso' WHERE id = (SELECT id FROM s);`],
  // ── Factura a su nombre pedida en la cita (Liber, 20/12/2026): pidió público en general en línea y trae su constancia ──
  ['En la cita, el personal cambia la factura a su nombre, carga la constancia y el cotejo termina', 'ok', DIA_CITA, `
     ${PUBLICO_EN_CITA}
     ${CORRIGE('revision_cotejo', 'cita')}
     UPDATE apd.solicitud SET factura_con_datos = true WHERE id = (SELECT id FROM s);
     ${CONSTANCIA_EN_CITA}
     DO $$ BEGIN ASSERT (SELECT estado = 'aceptado' AND cargado_por = 'prueba.automatica' FROM apd.documento
                          WHERE solicitud_id = (SELECT id FROM s) AND requisito = 'constancia_situacion_fiscal' AND vigente);
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'correccion_factura' AND entidad_id = (SELECT id FROM s)::text);
       ASSERT (SELECT valor_anterior = 'A público en general' AND valor_nuevo = 'A su nombre' AND pedida_en = 'cita'
                 FROM apd.correccion WHERE solicitud_id = (SELECT id FROM s) AND dato = 'factura'); END $$;
     UPDATE apd.fotografia SET estado = 'confirmada' WHERE solicitante_id = (SELECT solicitante_id FROM s) AND vigente AND estado = 'pendiente';
     UPDATE apd.cita SET resultado = 'atendida' WHERE solicitud_id = (SELECT id FROM s) AND resultado = 'pendiente';
     UPDATE apd.solicitud SET estado = 'lista_para_curso' WHERE id = (SELECT id FROM s);
     DO $$ BEGIN ASSERT (SELECT estado = 'lista_para_curso' AND factura_con_datos FROM apd.solicitud WHERE id = (SELECT id FROM s)); END $$;`, 'admin'],
  // «Corregir un dato» (bloque 2, 21/12/2026): el cambio de la factura queda en el historial, con motivo y quién
  ['En la cita, la factura a su nombre sin motivo no se cambia', { codigo: 'correccion_sin_motivo' }, DIA_CITA, `
     ${PUBLICO_EN_CITA}
     SELECT set_config('apd.perfil', 'revision_cotejo', true), set_config('apd.pedida_en', 'cita', true);
     UPDATE apd.solicitud SET factura_con_datos = true WHERE id = (SELECT id FROM s);`, 'admin'],
  ['Facturación no cambia la factura a su nombre en la cita', { codigo: 'correccion_sin_permiso' }, DIA_CITA, `
     ${PUBLICO_EN_CITA}
     ${CORRIGE('facturacion', 'cita')}
     UPDATE apd.solicitud SET factura_con_datos = true WHERE id = (SELECT id FROM s);`, 'admin'],
  ['En la cita, la factura a su nombre sin su constancia no termina el cotejo', { codigo: 'sin_constancia' }, DIA_CITA, `
     ${PUBLICO_EN_CITA}
     ${CORRIGE('revision_cotejo', 'cita')}
     UPDATE apd.solicitud SET factura_con_datos = true WHERE id = (SELECT id FROM s);
     UPDATE apd.fotografia SET estado = 'confirmada' WHERE solicitante_id = (SELECT solicitante_id FROM s) AND vigente AND estado = 'pendiente';
     UPDATE apd.cita SET resultado = 'atendida' WHERE solicitud_id = (SELECT id FROM s) AND resultado = 'pendiente';
     UPDATE apd.solicitud SET estado = 'lista_para_curso' WHERE id = (SELECT id FROM s);`, 'admin'],
  ['La persona no cambia su factura a su nombre después de enviar, ni con la cita abierta', { codigo: 'factura_fuera_de_cita' }, null, `
     ${PUBLICO_EN_CITA}
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', ((SELECT solicitante_id FROM apd.solicitud WHERE id = (SELECT id FROM s) LIMIT 1))::text, true);
     UPDATE apd.solicitud SET factura_con_datos = true WHERE id = (SELECT id FROM s);`, 'admin'],
  ['Después de la cita, el personal tampoco cambia la factura a su nombre', { codigo: 'factura_fuera_de_cita' }, null, `
     CREATE TEMP TABLE g AS SELECT id FROM apd.solicitud WHERE factura_con_datos = false AND estado = 'validada_en_linea' ORDER BY folio LIMIT 1;
     SET LOCAL session_replication_role = replica;
     UPDATE apd.solicitud SET estado = 'lista_para_curso', lista_para_curso_en = now() WHERE id IN (SELECT id FROM g);
     SET LOCAL session_replication_role = origin;
     UPDATE apd.solicitud SET factura_con_datos = true WHERE id = (SELECT id FROM g);`, 'admin'],
  ['De factura a su nombre no se regresa a público en general en la cita', { codigo: 'solicitud_cerrada' }, null, `
     UPDATE apd.solicitud SET factura_con_datos = false
      WHERE id = (SELECT s.id FROM apd.solicitud s WHERE s.estado = 'validada_en_linea' AND s.factura_con_datos
                    AND EXISTS (SELECT 1 FROM apd.cita c WHERE c.solicitud_id = s.id AND c.resultado = 'pendiente') ORDER BY s.folio LIMIT 1);`, 'admin'],
  ['En la cita, sin cambiar antes la factura a su nombre, el personal no carga la constancia', { codigo: 'solicitud_de_la_persona' }, null, `
     ${PUBLICO_EN_CITA}
     ${CONSTANCIA_EN_CITA}`, 'admin'],
  ['Sólo con una inscripción activa la solicitud queda con grupo', { codigo: 'sin_inscripcion' }, null, `
     UPDATE apd.solicitud SET estado = 'inscrita' WHERE id = (SELECT solicitud_id FROM apd.bandeja_demanda ORDER BY folio LIMIT 1);`],
  ['Quien sigue en su grupo no regresa a la espera', { codigo: 'sigue_inscrita' }, null, `
     UPDATE apd.solicitud SET estado = 'lista_para_curso' WHERE id = (SELECT id FROM apd.solicitud WHERE folio = 'APD-S-2026-00021');`],
  ['Sin calificación no hay resultado', { codigo: 'sin_examen' }, null, `
     UPDATE apd.solicitud SET estado = 'aprobada' WHERE id = (SELECT id FROM apd.solicitud WHERE folio = 'APD-S-2026-00021');`],
  ['El resultado sale de la calificación', { codigo: 'resultado_no_corresponde' }, '2026-12-11 10:00', `
     ${ASISTE21}
     SET LOCAL session_replication_role = replica;
     ${CALIFICA}
     INSERT INTO apd.examen (inscripcion_id, presentado_en, calificacion, capturado_por) VALUES (${INS21}, '2026-12-11', 9, 'x');
     ${DEJA_DE_CALIFICAR}
     SET LOCAL session_replication_role = origin;
     UPDATE apd.solicitud SET estado = 'no_acreditada' WHERE id = (SELECT id FROM apd.solicitud WHERE folio = 'APD-S-2026-00021');`, 'admin'],
  ['Con la asistencia mínima no se marca «sin derecho a examen»', { codigo: 'cierre_de_grupo' }, '2026-12-11 10:00', `
     ${ASISTE21}
     UPDATE apd.solicitud SET estado = 'sin_derecho_examen' WHERE id = (SELECT id FROM apd.solicitud WHERE folio = 'APD-S-2026-00021');`],
  ['Sin acreditación emitida la solicitud no queda como acreditada', { codigo: 'sin_acreditacion' }, null, `
     UPDATE apd.solicitud SET estado = 'acreditada' WHERE id = (SELECT id FROM apd.solicitud WHERE estado = 'aprobada' ORDER BY folio LIMIT 1);`],
  ['La acreditación corresponde a la persona de la solicitud', { codigo: 'acreditacion_no_corresponde' }, '2026-12-11 10:00', `
     INSERT INTO apd.acreditacion (solicitante_id, tipo_acreditacion, solicitud_id)
     SELECT ${SIN_ACRED}, 'poda', id FROM apd.solicitud WHERE estado = 'aprobada' ORDER BY folio LIMIT 1;`],
  ['La que esperaba la liquidación se emite con la fecha del día', { codigo: 'emision_con_otra_fecha' }, '2026-12-11 10:00', `
     INSERT INTO apd.acreditacion (solicitante_id, tipo_acreditacion, solicitud_id, emitida_en)
     SELECT solicitante_id, 'poda', id, '2026-02-26' FROM apd.solicitud WHERE estado = 'aprobada' ORDER BY folio LIMIT 1;`],
  ['La entrega no se registra al emitir', { codigo: 'entrega_al_emitir' }, '2026-12-11 10:00', `
     INSERT INTO apd.acreditacion (solicitante_id, tipo_acreditacion, solicitud_id, entregada_en)
     SELECT solicitante_id, 'poda', id, '2026-12-11' FROM apd.solicitud WHERE estado = 'aprobada' ORDER BY folio LIMIT 1;`],
  ['La entrega no se registra con fecha futura', { codigo: 'entrega_futura' }, null, `
     UPDATE apd.acreditacion SET entregada_en = apd.hoy() + 5 WHERE origen = 'sistema' AND entregada_en IS NULL AND numero LIKE 'PD-2026-%';`],
  ['Un curso inactivo no abre grupos', { codigo: 'curso_inactivo' }, null, `
     ${COMO_ADMINISTRACION}
     UPDATE apd.curso SET activo = false WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva';
     ${DEJA_ADMINISTRACION}
     INSERT INTO apd.grupo (tipo_acreditacion, modalidad, integracion) VALUES ('poda', 'nueva', 'combinado');`],
  ['Un grupo nuevo nace en integración', { codigo: 'alta_fuera_de_integracion' }, null, `
     INSERT INTO apd.grupo (tipo_acreditacion, modalidad, integracion, estado) VALUES ('dictaminador', 'nueva', 'combinado', 'confirmado');`],
  ['Un grupo confirmado siempre tiene instructor', { codigo: 'sin_instructor' }, null, `
     ${PERFIL('capacitacion')}
     UPDATE apd.grupo SET instructor = NULL WHERE id = ${GRUPO_EN_CURSO};`],
  ['El curso no empieza antes de su primer día', { codigo: 'antes_de_inicio' }, '2026-12-09 10:00', `
     ${PERFIL('capacitacion')}
     UPDATE apd.grupo SET instructor = 'i', estado = 'confirmado' WHERE id = ${G5};
     ${COMO('sistema', 'tarea-diaria')} ${PERFIL('')}
     UPDATE apd.grupo SET estado = 'en_curso' WHERE id = ${G5};`],
  // Un grupo nace completo y empieza y se cierra solo (decisiones de Liber del 22/12/2026; P124). La restricción se comprueba
  // al cerrar la transacción; aquí se adelanta con SET CONSTRAINTS porque cada caso se deshace
  ['Un grupo no se crea con menos personas que el mínimo del curso', { codigo: 'grupo_incompleto' }, '2026-12-09 10:00', `
     ${GRUPO_DICT(4)}
     SET CONSTRAINTS ALL IMMEDIATE;`],
  ['Un grupo no se crea vacío', { codigo: 'grupo_incompleto' }, '2026-12-09 10:00', `
     ${GRUPO_DICT(0)}
     SET CONSTRAINTS ALL IMMEDIATE;`],
  ['Un grupo no se crea sin su semana, aunque junte a las personas', { codigo: 'grupo_sin_semana' }, '2026-12-09 10:00', `
     ${GRUPO_DICT(5, null)}
     SET CONSTRAINTS ALL IMMEDIATE;`],
  ['Un grupo se crea con cinco personas y su semana', 'ok', '2026-12-09 10:00', `
     ${GRUPO_DICT(5)}
     SET CONSTRAINTS ALL IMMEDIATE;
     DO $$ BEGIN ASSERT (SELECT count(*) FROM apd.inscripcion WHERE grupo_id = '${NUEVO}' AND activa) = 5; END $$;`],
  ['Una baja posterior sí puede dejar al grupo por debajo del mínimo', 'ok', '2026-12-09 10:00', `
     ${GRUPO_DICT(5)}
     SET CONSTRAINTS ALL IMMEDIATE;
     UPDATE apd.inscripcion SET activa = false, motivo_baja = 'Prueba' WHERE id = (SELECT id FROM apd.inscripcion WHERE grupo_id = '${NUEVO}' LIMIT 1);
     DO $$ BEGIN ASSERT (SELECT estado FROM apd.grupo WHERE id = '${NUEVO}') = 'en_integracion'; END $$;`],
  ['El inicio y el cierre automáticos los hace el sistema, no una persona', { codigo: 'avance_de_sistema' }, '2026-12-21 00:10', `SELECT apd.avanzar_grupos();`],
  ['Un grupo confirmado empieza solo el primer día de su curso, no antes, y repetir la tarea no cambia nada', 'ok', '2026-12-09 10:00', `
     ${PERFIL('capacitacion')}
     UPDATE apd.grupo SET instructor = 'i', estado = 'confirmado' WHERE id = ${G5};
     ${COMO('sistema', 'tarea-diaria')}
     SELECT set_config('apd.ahora_simulado', '2026-12-20 23:50:00-06', true);
     SELECT apd.avanzar_grupos();
     DO $$ BEGIN ASSERT (SELECT estado FROM apd.grupo WHERE id = ${G5}) = 'confirmado'; END $$;
     SELECT set_config('apd.ahora_simulado', '2026-12-21 00:10:00-06', true);
     DO $$ BEGIN
       ASSERT apd.avanzar_grupos() = 1;
       ASSERT (SELECT estado FROM apd.grupo WHERE id = ${G5}) = 'en_curso';
       ASSERT apd.avanzar_grupos() = 0; END $$;`],
  ['Un grupo sin confirmar no empieza solo', 'ok', '2026-12-21 00:10', `
     ${COMO('sistema', 'tarea-diaria')}
     SELECT apd.avanzar_grupos();
     DO $$ BEGIN ASSERT (SELECT estado FROM apd.grupo WHERE id = ${G5}) = 'en_integracion'; END $$;`],
  ['Un curso terminado con resultados por capturar sigue en curso; con todos, se cierra solo al día siguiente', 'ok', '2026-12-11 18:00', `
     ${CALIFICA} INSERT INTO apd.asistencia (inscripcion_id, dia, asistio, capturada_por)
     SELECT i.id, d, NOT (i.id = ${INS21} AND d IN (3, 4)), 'i' FROM apd.inscripcion i, generate_series(3, 5) d WHERE i.grupo_id = ${GRUPO_EN_CURSO} AND i.activa
     ON CONFLICT DO NOTHING; ${VUELVE_A_ATENCION}
     CREATE TEMP TABLE faltan AS SELECT i.id FROM apd.inscripcion i
      WHERE i.grupo_id = ${GRUPO_EN_CURSO} AND i.activa AND (SELECT count(*) FROM apd.asistencia a WHERE a.inscripcion_id = i.id AND a.asistio) >= 4;
     ${CALIFICA}
     INSERT INTO apd.examen (inscripcion_id, presentado_en, calificacion, capturado_por) SELECT id, '2026-12-11', 8, 'i' FROM faltan OFFSET 1;
     ${DEJA_DE_CALIFICAR}
     DO $$ BEGIN ASSERT apd.grupo_por_resolver(${GRUPO_EN_CURSO}) = 1; END $$;
     ${COMO('sistema', 'tarea-diaria')}
     SELECT set_config('apd.ahora_simulado', '2026-12-12 00:10:00-06', true);
     SELECT apd.avanzar_grupos();
     DO $$ BEGIN ASSERT (SELECT estado FROM apd.grupo WHERE id = ${GRUPO_EN_CURSO}) = 'en_curso'; END $$;
     ${COMO('personal')}
     ${CALIFICA}
     INSERT INTO apd.examen (inscripcion_id, presentado_en, calificacion, capturado_por)
     SELECT id, '2026-12-11', 9, 'i' FROM faltan WHERE NOT EXISTS (SELECT 1 FROM apd.examen e WHERE e.inscripcion_id = faltan.id);
     ${DEJA_DE_CALIFICAR}
     ${COMO('sistema', 'tarea-diaria')}
     SELECT apd.avanzar_grupos();
     DO $$ BEGIN ASSERT (SELECT estado FROM apd.grupo WHERE id = ${GRUPO_EN_CURSO}) = 'concluido'; END $$;`],
  // A quien ya no alcanza el mínimo ni asistiendo el último día no se le pasa lista en el examen (22/12/2026): su grupo se cierra igual
  ['Sin derecho a examen y sin pase de lista el último día: el grupo se cierra y la persona queda sin derecho a examen', 'ok', '2026-12-11 18:00', `
     ${CALIFICA} INSERT INTO apd.asistencia (inscripcion_id, dia, asistio, capturada_por)
     SELECT i.id, d, i.id <> ${INS21}, 'i' FROM apd.inscripcion i, generate_series(3, 5) d WHERE i.grupo_id = ${GRUPO_EN_CURSO} AND i.activa AND NOT (i.id = ${INS21} AND d = 5); ${VUELVE_A_ATENCION}
     CREATE TEMP TABLE con AS SELECT i.id FROM apd.inscripcion i
      WHERE i.grupo_id = ${GRUPO_EN_CURSO} AND i.activa AND (SELECT count(*) FROM apd.asistencia a WHERE a.inscripcion_id = i.id AND a.asistio) >= 4;
     ${CALIFICA}
     INSERT INTO apd.examen (inscripcion_id, presentado_en, calificacion, capturado_por) SELECT id, '2026-12-11', 8, 'i' FROM con;
     ${DEJA_DE_CALIFICAR}
     DO $$ BEGIN ASSERT apd.grupo_por_resolver(${GRUPO_EN_CURSO}) = 0; END $$;
     CREATE TEMP TABLE g21 AS SELECT ${GRUPO_EN_CURSO} AS id;
     ${COMO('sistema', 'tarea-diaria')}
     SELECT set_config('apd.ahora_simulado', '2026-12-12 00:10:00-06', true);
     SELECT apd.avanzar_grupos();
     DO $$ BEGIN
       ASSERT (SELECT estado FROM apd.grupo WHERE id = (SELECT id FROM g21)) = 'concluido';
       ASSERT (SELECT estado FROM apd.solicitud WHERE folio = 'APD-S-2026-00021') = 'sin_derecho_examen'; END $$;`],
  ['Sólo se agregan solicitudes en espera de grupo', { codigo: 'solicitud_no_lista' }, null, `
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id) VALUES (${BORRADOR}, ${GRUPO_INTEGRACION});`],
  ['La asistencia se captura mientras el curso está en marcha', { codigo: 'grupo_no_en_curso' }, '2026-12-09 10:00', `
     ${CALIFICA} INSERT INTO apd.asistencia (inscripcion_id, dia, asistio, capturada_por)
     SELECT id, 1, true, 'x' FROM apd.inscripcion WHERE grupo_id = ${G5} AND activa LIMIT 1; ${VUELVE_A_ATENCION}`],
  ['No se captura asistencia de un día que el curso no tiene', { codigo: 'dia_inexistente' }, '2026-12-15 10:00', `
     ${CALIFICA} INSERT INTO apd.asistencia (inscripcion_id, dia, asistio, capturada_por) VALUES (${INS21}, 6, true, 'x'); ${VUELVE_A_ATENCION}`],
  ['Ese documento no se pide para ese curso', { codigo: 'requisito_ajeno' }, null, DOC_PEQUENO(BORRADOR, 'comprobante_estudios')],
  ['Una carga sustituida no se revisa', { codigo: 'documento_sustituido' }, null, `
     UPDATE apd.documento SET estado = 'aceptado', revisado_por = 'prueba.automatica'
      WHERE ctid = (SELECT ctid FROM apd.documento WHERE NOT vigente ORDER BY cargado_en LIMIT 1);`],
  ['Una fotografía sustituida no vuelve a ser la vigente', { codigo: 'foto_inmutable' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', (${COTEJO_PERSONA})::text, true);
     ${FOTO(COTEJO_PERSONA)}
     UPDATE apd.fotografia SET vigente = true WHERE solicitante_id = ${COTEJO_PERSONA} AND NOT vigente;`],
  ['Sólo se confirma la fotografía vigente', { codigo: 'foto_sustituida' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', (${COTEJO_PERSONA})::text, true);
     ${FOTO(COTEJO_PERSONA)}
     SELECT set_config('apd.usuario_tipo', 'personal', true);
     UPDATE apd.fotografia SET estado = 'confirmada' WHERE solicitante_id = ${COTEJO_PERSONA} AND NOT vigente AND estado = 'pendiente';`],
  ['Una institución necesita nombre', { codigo: 'organizacion_sin_nombre' }, null, `
     INSERT INTO apd.organizacion (tipo, nombre) VALUES ('privada', ' ... ');`],
  ['Una carrera necesita nombre', { codigo: 'carrera_sin_nombre' }, null, `
     INSERT INTO apd.carrera (nombre) VALUES (' -- ');`],
  ['Un parámetro que falta da su propio error', { codigo: 'parametro_inexistente' }, null, `
     SELECT apd.parametro_texto('no_existe');`],

  // ── A1-01 · La base rechaza lo mismo que el formulario (además del cruce de abajo) ──
  ['CURP con fecha imposible: la base la rechaza (A1-01)', { sqlstate: '23514' }, null, `
     ${CORRIGE('revision_cotejo', 'cita')}
     UPDATE apd.solicitante SET curp = ${q(curpCon('EEMJ761307HNEJSN0'))} WHERE id = ${ACTIVA};`],
  ['CURP con nacimiento en el futuro: la base la rechaza (A1-01)', { sqlstate: '23514' }, null, `
     ${EN_LINEA}
     INSERT INTO apd.solicitante (curp, nombre, primer_apellido, correo, telefono, contrasena_hash)
     VALUES (${q(curpCon('EEMJ300707HNEJSNA'))}, 'Caso', 'Prueba', 'caso@ejemplo.local', '0000000099', 'x');`],
  ['Correo de más de 120 caracteres: la base lo rechaza (A1-01)', { sqlstate: '23514' }, null, `
     ${COMO('sistema')}
     UPDATE apd.solicitante SET correo = repeat('a', 120) || '@ejemplo.mx' WHERE id = ${ACTIVA};`],
  ['Correo con terminación de una letra: la base lo rechaza (A1-01)', { sqlstate: '23514' }, null, `
     ${COMO('sistema')}
     UPDATE apd.solicitante SET correo = 'persona@ejemplo.c' WHERE id = ${ACTIVA};`],
  ['RFC con fecha imposible: la base lo rechaza (A1-01)', { sqlstate: '23514' }, null, `
     ${FACTURA_ALTA(CITA_SOL, { rfcReceptor: 'EJE011310AB1', nombre: 'EMPRESA EJEMPLO' })}`],
  ['RFC con Ñ: la base lo conserva (P129)', 'ok', null, `
     ${FACTURA_ALTA(CITA_SOL, { rfcReceptor: 'ÑEJE010110AB1', nombre: 'EMPRESA EJEMPLO' })}
     DO $$ BEGIN ASSERT (SELECT rfc_receptor FROM apd.factura WHERE rfc_receptor LIKE 'Ñ%') = 'ÑEJE010110AB1'; END $$;`],

  // ── Sesión de trabajo del 23/10/2026 (parte A) ──
  // Mayoría de edad (P138): 18 años cumplidos el día de la solicitud, con la fecha de nacimiento de la CURP
  ['Mayoría de edad: quien cumple 18 años mañana no solicita hoy (P138)', { codigo: 'menor_de_edad' }, '2026-12-09 10:00', `
     ${EN_LINEA}
     INSERT INTO apd.solicitante (id, curp, nombre, primer_apellido, correo, telefono, contrasena_hash)
     VALUES ('00000000-0000-4000-a000-000000000231', ${q(curpCon('EEMJ081210HNEJSNA'))}, 'Caso', 'Prueba', 'caso@ejemplo.local', '0000000099', 'x');
     ${LA_PERSONA("'00000000-0000-4000-a000-000000000231'")}
     INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad, nivel_estudios)
     VALUES ('00000000-0000-4000-a000-000000000231', 'poda', 'nueva', 'preparatoria');`],
  ['Mayoría de edad: quien cumple 18 años hoy sí solicita (P138)', 'ok', '2026-12-09 10:00', `
     ${EN_LINEA}
     INSERT INTO apd.solicitante (id, curp, nombre, primer_apellido, correo, telefono, contrasena_hash)
     VALUES ('00000000-0000-4000-a000-000000000232', ${q(curpCon('EEMJ081209HNEJSNA'))}, 'Caso', 'Prueba', 'caso@ejemplo.local', '0000000099', 'x');
     ${LA_PERSONA("'00000000-0000-4000-a000-000000000232'")}
     INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad, nivel_estudios)
     VALUES ('00000000-0000-4000-a000-000000000232', 'poda', 'nueva', 'preparatoria');
     DO $$ BEGIN ASSERT apd.curp_nacimiento(${q(curpCon('EEMJ081209HNEJSNA'))}) = '2008-12-09';
       ASSERT apd.curp_nacimiento(${q(curpCon('EEMJ760707HNEJSN0'))}) = '1976-07-07'; END $$;`],
  ['Todas las personas ficticias son mayores de edad (P138)', 'ok', null, `DO $$ BEGIN
     ASSERT NOT EXISTS (SELECT 1 FROM apd.solicitante WHERE (apd.curp_nacimiento(curp) + interval '18 years')::date > apd.hoy()); END $$;`],
  // Dictaminador por primera vez: la poda durante al menos 2 años consecutivos
  ['Dictaminador: con la poda 2 años o más sin corte, se solicita (sesión del 23/10)', 'ok', '2026-12-09 10:00', `
     ${LA_PERSONA(`(SELECT solicitante_id FROM apd.acreditacion WHERE tipo_acreditacion = 'poda' AND emitida_en = '2024-07-27')`)}
     INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad, nivel_estudios, carrera, estatus_estudios, anios_experiencia)
     VALUES ((SELECT solicitante_id FROM apd.acreditacion WHERE tipo_acreditacion = 'poda' AND emitida_en = '2024-07-27'), 'dictaminador', 'nueva', 'licenciatura', 'Biología', 'titulado', 3);
     DO $$ BEGIN ASSERT apd.poda_continua_desde((SELECT solicitante_id FROM apd.acreditacion WHERE tipo_acreditacion = 'poda' AND emitida_en = '2024-07-27')) = '2024-07-27'; END $$;`],
  // P224 (decisión de Liber del 13/12/2026): en dictaminador nueva, identificación y domicilio se reutilizan de su poda;
  // quien no tiene ninguno aceptado (viene de Kobo) los carga
  ['Dictaminador: sin identificación ni domicilio aceptados antes (viene de Kobo), se piden al enviar (P224)', { codigo: 'faltan_documentos_previos', mensaje: 'No tenemos estos documentos de un trámite anterior: cárgalos ahora. Faltan: Identificación oficial, Comprobante de domicilio' }, '2026-12-09 10:00', `
     ${LA_PERSONA(`(SELECT solicitante_id FROM apd.acreditacion WHERE tipo_acreditacion = 'poda' AND emitida_en = '2024-07-27')`)}
     CREATE TEMP TABLE s AS SELECT gen_random_uuid() AS id;
     INSERT INTO apd.solicitud (id, solicitante_id, tipo_acreditacion, modalidad, nivel_estudios, carrera, estatus_estudios, anios_experiencia, factura_con_datos, adscripcion)
     SELECT (SELECT id FROM s), (SELECT solicitante_id FROM apd.acreditacion WHERE tipo_acreditacion = 'poda' AND emitida_en = '2024-07-27'), 'dictaminador', 'nueva', 'licenciatura', 'Biología', 'titulado', 3, false, 'independiente';
     ${FOTO("(SELECT solicitante_id FROM apd.acreditacion WHERE tipo_acreditacion = 'poda' AND emitida_en = '2024-07-27')")}
     ${['comprobante_estudios', 'curriculum_vitae', 'comprobantes_experiencia'].map((r) => DOC_PEQUENO('(SELECT id FROM s)', r)).join('\n')}
     UPDATE apd.solicitud SET estado = 'enviada' WHERE id = (SELECT id FROM s);`],
  ['Dictaminador: quien viene de Kobo y los carga, envía (P224)', 'ok', '2026-12-09 10:00', `
     ${LA_PERSONA(`(SELECT solicitante_id FROM apd.acreditacion WHERE tipo_acreditacion = 'poda' AND emitida_en = '2024-07-27')`)}
     CREATE TEMP TABLE s AS SELECT gen_random_uuid() AS id;
     INSERT INTO apd.solicitud (id, solicitante_id, tipo_acreditacion, modalidad, nivel_estudios, carrera, estatus_estudios, anios_experiencia, factura_con_datos, adscripcion)
     SELECT (SELECT id FROM s), (SELECT solicitante_id FROM apd.acreditacion WHERE tipo_acreditacion = 'poda' AND emitida_en = '2024-07-27'), 'dictaminador', 'nueva', 'licenciatura', 'Biología', 'titulado', 3, false, 'independiente';
     ${FOTO("(SELECT solicitante_id FROM apd.acreditacion WHERE tipo_acreditacion = 'poda' AND emitida_en = '2024-07-27')")}
     ${['comprobante_estudios', 'curriculum_vitae', 'comprobantes_experiencia', 'identificacion_oficial', 'comprobante_domicilio'].map((r) => DOC_PEQUENO('(SELECT id FROM s)', r)).join('\n')}
     UPDATE apd.solicitud SET estado = 'enviada' WHERE id = (SELECT id FROM s);`],
  ['Dictaminador: con la poda desde hace menos de 2 años no se solicita (sesión del 23/10)', { codigo: 'poda_menos_de_dos_anios' }, '2026-12-09 10:00', `
     ${LA_PERSONA(`(SELECT solicitante_id FROM apd.acreditacion WHERE origen = 'sistema' AND tipo_acreditacion = 'poda' AND emitida_en = '2026-11-06' ORDER BY numero LIMIT 1)`)}
     INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad, nivel_estudios, carrera, estatus_estudios, anios_experiencia)
     VALUES ((SELECT solicitante_id FROM apd.acreditacion WHERE origen = 'sistema' AND tipo_acreditacion = 'poda' AND emitida_en = '2026-11-06' ORDER BY numero LIMIT 1), 'dictaminador', 'nueva', 'licenciatura', 'Biología', 'titulado', 3);`],
  ['Dictaminador: un corte (renovó fuera de la ventana) vuelve a empezar la cuenta (sesión del 23/10)', { codigo: 'poda_menos_de_dos_anios' }, '2026-12-09 10:00', `
     ${LA_PERSONA(`(SELECT solicitante_id FROM apd.acreditacion WHERE emitida_en = '2023-05-01')`)}
     DO $$ BEGIN ASSERT apd.poda_continua_desde((SELECT solicitante_id FROM apd.acreditacion WHERE emitida_en = '2023-05-01')) = '2025-06-30'; END $$;
     INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad, nivel_estudios, carrera, estatus_estudios, anios_experiencia)
     VALUES ((SELECT solicitante_id FROM apd.acreditacion WHERE emitida_en = '2023-05-01'), 'dictaminador', 'nueva', 'licenciatura', 'Biología', 'titulado', 3);`],
  // Art. 18, fracc. III (decisión de Liber del 13/12/2026): más de dias_tolerancia_continuidad (30) días naturales entre el
  // vencimiento de una y la emisión de la siguiente interrumpen la cuenta; antes, la ventana de 12 meses de renovación tardía
  ['Dictaminador: la siguiente poda emitida hasta 30 días naturales después del vencimiento no corta la cuenta (art. 18)', 'ok', '2026-12-09 10:00', `
     SELECT set_config('apd.usuario_tipo', 'migracion', true);
     CREATE TEMP TABLE p AS SELECT ${SIN_ACRED} AS id;
     -- vence el 29/10/2024; la siguiente, el 28/11/2024 (día 30); vence el 27/11/2025 y la siguiente es del 15/12/2025 (día 18)
     INSERT INTO apd.acreditacion (numero, solicitante_id, tipo_acreditacion, emitida_en, origen)
     VALUES ('PD-2023-K950', (SELECT id FROM p), 'poda', '2023-10-30', 'kobo'), ('PD-2024-K951', (SELECT id FROM p), 'poda', '2024-11-28', 'kobo'),
            ('PD-2025-K952', (SELECT id FROM p), 'poda', '2025-12-15', 'kobo');
     DO $$ BEGIN ASSERT apd.poda_continua_desde((SELECT id FROM p)) = '2023-10-30';
       ASSERT (SELECT valor FROM apd.parametro WHERE clave = 'dias_tolerancia_continuidad') = '30';
       ASSERT apd.poda_continua_desde((SELECT id FROM p), '2024-11-15') IS NULL; END $$;`],
  ['Dictaminador: con 31 días naturales o más entre una poda y la siguiente, la cuenta vuelve a empezar (art. 18)', 'ok', '2026-12-09 10:00', `
     SELECT set_config('apd.usuario_tipo', 'migracion', true);
     CREATE TEMP TABLE p AS SELECT ${SIN_ACRED} AS id;
     -- vence el 29/10/2024 y la siguiente es del 29/11/2024 (día 31): antes, dentro de la ventana de 12 meses, no cortaba
     INSERT INTO apd.acreditacion (numero, solicitante_id, tipo_acreditacion, emitida_en, origen)
     VALUES ('PD-2023-K953', (SELECT id FROM p), 'poda', '2023-10-30', 'kobo'), ('PD-2024-K954', (SELECT id FROM p), 'poda', '2024-11-29', 'kobo');
     DO $$ BEGIN ASSERT apd.poda_continua_desde((SELECT id FROM p), '2025-03-07') = '2024-11-29'; END $$;`],
  // En poda no se pregunta la situación de la licenciatura: la base no la guarda; en dictaminador sigue
  ['Poda: la situación de la licenciatura no se guarda ni se pide (sesión del 23/10)', 'ok', null, `
     ${EN_LINEA}
     INSERT INTO apd.solicitante (id, curp, nombre, primer_apellido, correo, telefono, contrasena_hash)
     VALUES ('00000000-0000-4000-a000-000000000233', 'XAXX991231HNEXXX09', 'Caso', 'Prueba', 'caso@ejemplo.local', '0000000099', 'x');
     ${LA_PERSONA("'00000000-0000-4000-a000-000000000233'")}
     INSERT INTO apd.solicitud (id, solicitante_id, tipo_acreditacion, modalidad, adscripcion, factura_con_datos, nivel_estudios, carrera, estatus_estudios)
     VALUES ('00000000-0000-4000-a000-000000000234', '00000000-0000-4000-a000-000000000233', 'poda', 'nueva', 'independiente', true, 'licenciatura', 'Arquitectura de Paisaje', 'trunco');
     DO $$ BEGIN ASSERT (SELECT estatus_estudios IS NULL AND carrera = 'Arquitectura de Paisaje' FROM apd.solicitud WHERE id = '00000000-0000-4000-a000-000000000234');
       ASSERT NOT EXISTS (SELECT 1 FROM apd.solicitud WHERE tipo_acreditacion = 'poda' AND estatus_estudios IS NOT NULL); END $$;
     INSERT INTO apd.documento (solicitud_id, requisito, archivo_clave, nombre_original, tipo_mime, tamano_bytes, sha256)
     SELECT '00000000-0000-4000-a000-000000000234', rc.requisito, 'prueba/' || gen_random_uuid(), 'x.pdf', 'application/pdf', 1000, repeat('a', 64)
       FROM apd.requisito_curso rc JOIN apd.requisito r ON r.clave = rc.requisito
      WHERE rc.tipo_acreditacion = 'poda' AND rc.modalidad = 'nueva' AND (rc.obligatorio OR rc.requisito IN ('identificacion_oficial', 'comprobante_domicilio')) AND r.forma = 'documento' AND r.momento = 'en_linea';
     ${FOTO("'00000000-0000-4000-a000-000000000233'")}
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', ((SELECT solicitante_id FROM apd.solicitud WHERE id = '00000000-0000-4000-a000-000000000234' LIMIT 1))::text, true);
     UPDATE apd.solicitud SET estado = 'enviada' WHERE id = '00000000-0000-4000-a000-000000000234';`],
  // Fines de semana (P150, P151): ni cursos ni citas en sábado o domingo; plazos en días hábiles
  ['Curso de 5 días que empieza en martes (cae en sábado) se rechaza (P151)', { codigo: 'curso_en_fin_de_semana' }, '2026-12-09 10:00', `
     UPDATE apd.grupo SET fecha_inicio = '2026-12-22' WHERE id = ${GRUPO_INTEGRACION};`],
  ['Curso de 5 días que empieza en lunes se acepta; el de renovación (1 día), cualquier día de lunes a viernes (P151)', 'ok', '2026-12-09 10:00', `
     UPDATE apd.grupo SET fecha_inicio = '2026-12-28' WHERE id = ${GRUPO_INTEGRACION};
     INSERT INTO apd.grupo (tipo_acreditacion, modalidad, integracion, fecha_inicio) VALUES ('poda', 'renovacion', 'combinado', '2026-12-30');`],
  ['Curso de renovación en sábado se rechaza (P151)', { codigo: 'curso_en_fin_de_semana' }, '2026-12-09 10:00', `
     INSERT INTO apd.grupo (tipo_acreditacion, modalidad, integracion, fecha_inicio) VALUES ('poda', 'renovacion', 'combinado', '2027-01-02');`],
  ['Hora de entrada fuera del horario del curso (9:00 a 15:00) se rechaza (P91)', { codigo: 'hora_fuera_de_horario' }, '2026-12-09 10:00', `
     UPDATE apd.grupo SET fecha_inicio = '2026-12-28', hora_entrada = '08:00' WHERE id = ${GRUPO_INTEGRACION};`],
  ['Cita de cotejo en sábado se rechaza (P150)', { codigo: 'cita_en_fin_de_semana' }, '2026-12-09 10:00', `
     UPDATE apd.solicitud SET cita_en = '2026-12-19 10:00-06' WHERE id = ${ENVIADA};`],
  ['Cita de cotejo a las 15:00 se rechaza: son de 9:30 a 14:30 (P69)', { codigo: 'cita_fuera_de_horario' }, '2026-12-09 10:00', `
     UPDATE apd.solicitud SET cita_en = '2026-12-18 15:00-06' WHERE id = ${ENVIADA};`],
  ['Cita de cotejo a las 9:30 y a las 14:30 de un viernes se aceptan (P69)', 'ok', '2026-12-09 10:00', `
     UPDATE apd.solicitud SET cita_en = '2026-12-18 09:30-06' WHERE id = ${ENVIADA};
     UPDATE apd.solicitud SET cita_en = '2026-12-18 14:30-06' WHERE id = ${ENVIADA};`],
  // Cupo por horario (decisión de Liber del 19/12/2026): el martes 15/12/2026 a las 10:00 ya hay 2 citas abiertas
  ['Cita de cotejo en un horario lleno se rechaza: caben 2 por horario', { codigo: 'cita_horario_lleno' }, '2026-12-09 10:00', `
     UPDATE apd.solicitud SET cita_en = '2026-12-15 10:00-06' WHERE id = ${ENVIADA};`],
  ['Cita de cotejo en un horario con un lugar se acepta (17/12/2026, 10:00: hay 1)', 'ok', '2026-12-09 10:00', `
     UPDATE apd.solicitud SET cita_en = '2026-12-17 10:00-06' WHERE id = ${ENVIADA};`],
  ['Con 1 cita por horario, ese mismo horario ya está lleno', { codigo: 'cita_horario_lleno' }, '2026-12-09 10:00', `
     ${CAMBIA('citas_por_horario', '1')}
     UPDATE apd.solicitud SET cita_en = '2026-12-17 10:00-06' WHERE id = ${ENVIADA};`],
  ['Citas por horario: 0 no se acepta (no se podría dar ninguna cita)', { codigo: 'parametro_forma' }, '2026-12-09 10:00', `
     ${CAMBIA('citas_por_horario', '0')}`],
  ['Plazos en días hábiles: no cuentan sábados ni domingos (P150)', 'ok', null, `DO $$ BEGIN
     ASSERT apd.suma_dias_habiles('2026-12-09', 10) = '2026-12-23';
     ASSERT apd.suma_dias_habiles('2026-12-11', 1) = '2026-12-14';
     ASSERT apd.dias_habiles_entre('2026-12-11', '2026-12-14') = 1;
     ASSERT NOT EXISTS (SELECT 1 FROM apd.grupo g, generate_series(g.fecha_inicio, g.fecha_inicio + g.dias_duracion - 1, interval '1 day') d
                         WHERE g.fecha_inicio IS NOT NULL AND NOT apd.es_habil(d::date));
     ASSERT NOT EXISTS (SELECT 1 FROM apd.cita WHERE NOT apd.es_habil((programada_en AT TIME ZONE 'America/Mexico_City')::date)); END $$;`],
  // Grupos al mismo tiempo (P149): como máximo 2, de cualquier curso
  ['Un segundo grupo en la misma semana se acepta; un tercero no (P149)', { codigo: 'grupos_simultaneos' }, '2026-12-09 10:00', `
     INSERT INTO apd.grupo (tipo_acreditacion, modalidad, integracion, fecha_inicio) VALUES ('dictaminador', 'nueva', 'combinado', '2026-12-21');
     INSERT INTO apd.grupo (tipo_acreditacion, modalidad, integracion, fecha_inicio) VALUES ('poda', 'renovacion', 'combinado', '2026-12-23');`],
  ['Dos grupos al mismo tiempo sí, y uno que no se encima con los dos también (P149)', 'ok', '2026-12-09 10:00', `
     INSERT INTO apd.grupo (tipo_acreditacion, modalidad, integracion, fecha_inicio) VALUES ('poda', 'renovacion', 'combinado', '2026-12-23');
     INSERT INTO apd.grupo (tipo_acreditacion, modalidad, integracion, fecha_inicio) VALUES ('dictaminador', 'renovacion', 'combinado', '2026-12-29');
     DO $$ BEGIN ASSERT (SELECT valor FROM apd.parametro WHERE clave = 'grupos_simultaneos_maximo') = '2'; END $$;`],
  // Calendario de días inhábiles (configuración, 13/12/2026; lineamientos, art. 7; P150): lo lleva la administración
  ['Un día inhábil registrado no cuenta en los plazos en días hábiles ni admite citas de cotejo', { codigo: 'cita_en_fin_de_semana' }, '2026-12-09 10:00', `
     ${COMO('personal')} ${PERFIL('administracion')}
     INSERT INTO apd.dia_inhabil (fecha, motivo, fundamento) VALUES ('2026-12-17', 'Prueba automática', 'Gaceta de prueba');
     DO $$ BEGIN
       ASSERT apd.suma_dias_habiles('2026-12-16', 1) = '2026-12-18';
       ASSERT apd.dias_habiles_entre('2026-12-16', '2026-12-18') = 1;
       ASSERT (SELECT registrado_por FROM apd.dia_inhabil WHERE fecha = '2026-12-17') = 'prueba.automatica';
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'dia_inhabil' AND entidad_id = '2026-12-17');
     END $$;
     UPDATE apd.solicitud SET cita_en = '2026-12-17 10:00-06' WHERE id = ${ENVIADA};`],
  ['Un curso no se programa en una semana con un día inhábil', { codigo: 'curso_en_fin_de_semana' }, '2026-12-09 10:00', `
     ${COMO('personal')} ${PERFIL('administracion')}
     INSERT INTO apd.dia_inhabil (fecha, motivo) VALUES ('2026-12-30', 'Prueba automática');
     INSERT INTO apd.grupo (tipo_acreditacion, modalidad, integracion, fecha_inicio) VALUES ('dictaminador', 'nueva', 'combinado', '2026-12-28');`],
  ['Un día inhábil desactivado vuelve a ser hábil, y el cambio queda en la bitácora', 'ok', '2026-12-09 10:00', `
     ${COMO('personal')} ${PERFIL('administracion')}
     INSERT INTO apd.dia_inhabil (fecha, motivo) VALUES ('2026-12-17', 'Prueba automática');
     UPDATE apd.dia_inhabil SET activo = false WHERE fecha = '2026-12-17';
     DO $$ BEGIN ASSERT apd.es_habil('2026-12-17');
       ASSERT (SELECT count(*) FROM apd.bitacora WHERE accion = 'dia_inhabil' AND entidad_id = '2026-12-17') = 2; END $$;`],
  ['El calendario de días inhábiles sólo lo cambia el perfil de administración', { codigo: 'dia_inhabil_de_administracion' }, null, `
     ${COMO('personal')} ${PERFIL('capacitacion')}
     INSERT INTO apd.dia_inhabil (fecha, motivo) VALUES ('2026-12-17', 'Prueba automática');`],
  ['Un sábado o domingo no se registra como día inhábil (ya lo es)', { sqlstate: '23514' }, null, `
     ${COMO('personal')} ${PERFIL('administracion')}
     INSERT INTO apd.dia_inhabil (fecha, motivo) VALUES ('2026-12-19', 'Prueba automática');`],
  ['Un día inhábil no se borra: se desactiva', { sqlstate: '42501' }, null, `
     DELETE FROM apd.dia_inhabil;`],
  // Falla del sistema el último día para corregir (P277, 28/12/2026): un día hábil más, sólo a quien vencía ese día
  ['Con la falla registrada el mismo día, quien vencía ese día tiene el hábil siguiente; los demás conservan su plazo', 'ok', '2026-12-09 18:00', `
     ${COMO('personal')} ${PERFIL('administracion')}
     DO $$ DECLARE vencian integer := (SELECT count(*) FROM apd.solicitud WHERE estado = 'con_observaciones' AND apd.limite_correccion(id, estado_desde) = '2026-12-09');
     otros text := (SELECT string_agg(folio || apd.limite_correccion(id, estado_desde), ',' ORDER BY folio) FROM apd.solicitud WHERE estado = 'con_observaciones' AND apd.limite_correccion(id, estado_desde) <> '2026-12-09');
     BEGIN
       ASSERT vencian = 2, vencian::text;
       INSERT INTO apd.falla_sistema (fecha, motivo, solicitudes_ampliadas, registrada_por, limite_nuevo) VALUES ('2026-12-09', ' Prueba automática ', 99, 'otra', '2027-12-31');
       ASSERT (SELECT (motivo, limite_nuevo, solicitudes_ampliadas, registrada_por) = ('Prueba automática', date '2026-12-10', 2, 'prueba.automatica') FROM apd.falla_sistema WHERE fecha = '2026-12-09');
       ASSERT (SELECT count(*) FROM apd.solicitud WHERE estado = 'con_observaciones' AND apd.limite_correccion(id, estado_desde) = '2026-12-10') = 2;
       ASSERT otros = (SELECT string_agg(folio || apd.limite_correccion(id, estado_desde), ',' ORDER BY folio) FROM apd.solicitud WHERE estado = 'con_observaciones' AND apd.limite_correccion(id, estado_desde) <> '2026-12-10');
       ASSERT (SELECT count(*) FROM apd.bitacora WHERE accion = 'plazo_ampliado' AND detalle LIKE '%del 09/12/2026 al 10/12/2026%') = 2;
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'falla_sistema' AND entidad_id = '2026-12-09');
     END $$;`],
  ['Dos días seguidos de falla amplían dos días hábiles', 'ok', '2026-12-09 18:00', `
     ${COMO('personal')} ${PERFIL('administracion')}
     INSERT INTO apd.falla_sistema (fecha, motivo) VALUES ('2026-12-09', 'Prueba automática');
     SELECT set_config('apd.ahora_simulado', '2026-12-10 18:00-06', true);
     INSERT INTO apd.falla_sistema (fecha, motivo) VALUES ('2026-12-10', 'Prueba automática');
     DO $$ BEGIN ASSERT (SELECT apd.limite_correccion(id, estado_desde) FROM apd.solicitud WHERE folio = 'APD-S-2026-00064') = '2026-12-11', 'dos fallas'; END $$;`],
  ['Una falla registrada días después da el hábil siguiente al registro, no uno que ya pasó', 'ok', '2026-12-16 10:00', `
     ${COMO('personal')} ${PERFIL('administracion')}
     INSERT INTO apd.falla_sistema (fecha, motivo) VALUES ('2026-12-09', 'Prueba automática');
     DO $$ BEGIN ASSERT (SELECT apd.limite_correccion(id, estado_desde) FROM apd.solicitud WHERE folio = 'APD-S-2026-00064') = '2026-12-17'; END $$;`],
  ['Si el día ampliado se declara inhábil, el plazo pasa al hábil siguiente, y una falla de ese otro día lo amplía otra vez', 'ok', '2026-12-09 18:00', `
     ${COMO('personal')} ${PERFIL('administracion')}
     INSERT INTO apd.falla_sistema (fecha, motivo) VALUES ('2026-12-09', 'Prueba automática');
     INSERT INTO apd.dia_inhabil (fecha, motivo) VALUES ('2026-12-10', 'Prueba automática');
     DO $$ BEGIN ASSERT (SELECT apd.limite_correccion(id, estado_desde) FROM apd.solicitud WHERE folio = 'APD-S-2026-00064') = '2026-12-11'; END $$;
     SELECT set_config('apd.ahora_simulado', '2026-12-11 18:00-06', true);
     INSERT INTO apd.falla_sistema (fecha, motivo) VALUES ('2026-12-11', 'Prueba automática');
     DO $$ BEGIN ASSERT (SELECT apd.limite_correccion(id, estado_desde) FROM apd.solicitud WHERE folio = 'APD-S-2026-00064') = '2026-12-14'; END $$;`],
  ['Declarar inhábil el propio día de la falla no acorta el plazo que ya se avisó', 'ok', '2026-12-16 10:00', `
     ${COMO('personal')} ${PERFIL('administracion')}
     INSERT INTO apd.falla_sistema (fecha, motivo) VALUES ('2026-12-09', 'Prueba automática');
     INSERT INTO apd.dia_inhabil (fecha, motivo) VALUES ('2026-12-09', 'Prueba automática');
     DO $$ BEGIN ASSERT (SELECT apd.limite_correccion(id, estado_desde) FROM apd.solicitud WHERE folio = 'APD-S-2026-00064') = '2026-12-17'; END $$;`],
  ['A quién se le amplió el plazo sólo lo escribe la base', { sqlstate: '42501' }, null, `
     UPDATE apd.ampliacion_correccion SET limite = '2027-12-31';`],
  ['Las fallas del sistema sólo las registra el perfil de administración', { codigo: 'falla_de_administracion' }, '2026-12-09 18:00', `
     ${COMO('personal')} ${PERFIL('directivo')}
     INSERT INTO apd.falla_sistema (fecha, motivo) VALUES ('2026-12-09', 'Prueba automática');`],
  ['Una falla de mañana no se registra', { codigo: 'falla_futura' }, '2026-12-09 18:00', `
     ${COMO('personal')} ${PERFIL('administracion')}
     INSERT INTO apd.falla_sistema (fecha, motivo) VALUES ('2026-12-10', 'Prueba automática');`],
  ['Una falla en sábado no se registra: ningún plazo vencía', { codigo: 'falla_en_inhabil' }, '2026-12-09 18:00', `
     ${COMO('personal')} ${PERFIL('administracion')}
     INSERT INTO apd.falla_sistema (fecha, motivo) VALUES ('2026-12-05', 'Prueba automática');`],
  ['La misma falla no se registra dos veces', { sqlstate: '23505' }, '2026-12-09 18:00', `
     ${COMO('personal')} ${PERFIL('administracion')}
     INSERT INTO apd.falla_sistema (fecha, motivo) VALUES ('2026-12-08', 'Prueba automática');`],
  // Reducción anual de la cuota para el personal de la Secretaría (Liber, 29/12/2026)
  ['Reducción: la del año siguiente se registra con su oficio; el año y quién la registró los pone la base', 'ok', '2026-12-09 10:00', `
     ${COMO('personal')} ${PERFIL('administracion')}
     ${REDUCCION('2027-01-04', '2027-12-31', 50, ' Oficio 1 ')}
     DO $$ BEGIN
       ASSERT (SELECT (anio, porcentaje, oficio, actualizada_por) = (2027::smallint, 50::smallint, 'Oficio 1', 'prueba.automatica') FROM apd.reduccion_cuota WHERE anio = 2027);
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'reduccion_cuota' AND entidad_id = '2027' AND detalle = '50 % del 04/01/2027 al 31/12/2027 · Oficio: Oficio 1');
     END $$;`],
  ['Reducción: sólo la registra el perfil de administración', { codigo: 'reduccion_de_administracion' }, '2026-12-09 10:00', `
     ${COMO('personal')} ${PERFIL('revision_cotejo')} ${REDUCCION('2027-01-04', '2027-12-31')}`],
  ['Reducción: sin oficio no se registra', { codigo: 'reduccion_sin_oficio' }, '2026-12-09 10:00', `
     ${COMO('personal')} ${PERFIL('administracion')} ${REDUCCION('2027-01-04', '2027-12-31', 75, '  ')}`],
  ['Reducción: el 100 % no es una reducción', { codigo: 'reduccion_porcentaje' }, '2026-12-09 10:00', `
     ${COMO('personal')} ${PERFIL('administracion')} ${REDUCCION('2027-01-04', '2027-12-31', 100)}`],
  ['Reducción: la vigencia no pasa de un año a otro', { codigo: 'reduccion_vigencia' }, '2026-12-09 10:00', `
     ${COMO('personal')} ${PERFIL('administracion')} ${REDUCCION('2027-01-04', '2028-01-31')}`],
  ['Reducción: una vigencia que ya terminó no se registra', { codigo: 'reduccion_pasada' }, '2026-12-09 10:00', `
     ${COMO('personal')} ${PERFIL('administracion')} ${REDUCCION('2025-01-04', '2025-12-31')}`],
  ['Reducción: una por año', { codigo: 'reduccion_repetida' }, '2026-12-09 10:00', `
     ${COMO('personal')} ${PERFIL('administracion')} ${REDUCCION('2026-12-10', '2026-12-31')}`],
  ['Reducción: la de dentro de dos años no se registra', { codigo: 'reduccion_muy_lejana' }, '2026-12-09 10:00', `
     ${COMO('personal')} ${PERFIL('administracion')} ${REDUCCION('2028-01-04', '2028-12-31')}`],
  ['Reducción: quien deja de ser personal de la Secretaría la pierde y paga la cuota completa', 'ok', '2026-12-09 10:00', `
     ${COMO('personal')} ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba automática: trabaja en otra parte', true), set_config('apd.pedida_en', 'cita', true);
     UPDATE apd.solicitud SET adscripcion = 'alcaldia', organizacion_id = (SELECT id FROM apd.organizacion WHERE clave = 'tlalpan') WHERE id = (SELECT id FROM apd.solicitud WHERE folio = 'APD-S-2026-00090');
     DO $$ BEGIN
       ASSERT (SELECT pago_monto = 1200 AND pago_cuota = 1200 AND reduccion_porcentaje IS NULL AND reduccion_anio IS NULL AND reduccion_autorizada IS NULL FROM apd.solicitud WHERE folio = 'APD-S-2026-00090');
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'reduccion_aplicada' AND detalle = 'sin reducción · monto 1200.00');
     END $$;`],
  ['Reducción: con el pago ya verificado, dejar de ser personal de la Secretaría no cambia lo que pagó', 'ok', '2026-12-09 10:00', `
     SET LOCAL session_replication_role = replica;
     UPDATE apd.solicitud SET lista_para_curso_en = now() WHERE folio = 'APD-S-2026-00090';
     SET LOCAL session_replication_role = origin;
     ${COMO('personal')} ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba automática: trabaja en otra parte', true), set_config('apd.pedida_en', 'cita', true);
     UPDATE apd.solicitud SET adscripcion = 'alcaldia', organizacion_id = (SELECT id FROM apd.organizacion WHERE clave = 'tlalpan') WHERE folio = 'APD-S-2026-00090';
     DO $$ BEGIN ASSERT (SELECT pago_monto = 300 AND reduccion_porcentaje = 75 FROM apd.solicitud WHERE folio = 'APD-S-2026-00090'); END $$;`, 'postgres'],
  ['Reducción: corregirla pide el motivo', { codigo: 'reduccion_sin_motivo' }, '2026-12-09 10:00', `
     ${COMO('personal')} ${PERFIL('administracion')} UPDATE apd.reduccion_cuota SET porcentaje = 50 WHERE anio = 2026;`],
  ['Reducción: la de un año no se convierte en la de otro', { codigo: 'reduccion_otro_anio' }, '2026-12-09 10:00', `
     ${COMO('personal')} ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba automática', true);
     UPDATE apd.reduccion_cuota SET vigente_desde = '2027-01-04', vigente_hasta = '2027-12-31' WHERE anio = 2026;`],
  ['Reducción: no se borra', { sqlstate: '42501' }, null, `DELETE FROM apd.reduccion_cuota;`],
  ['Reducción: corregirla no cambia el monto que ya se indicó', 'ok', '2026-12-09 10:00', `
     ${COMO('personal')} ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba automática', true);
     UPDATE apd.reduccion_cuota SET porcentaje = 50 WHERE anio = 2026;
     DO $$ BEGIN ASSERT (SELECT (pago_cuota, reduccion_porcentaje, pago_monto) = (1200, 75::smallint, 300) FROM apd.solicitud WHERE id = ${CON_REDUCCION}); END $$;`],
  ['Reducción autorizada: al validar, la persona recibe la cuota menos el porcentaje', 'ok', '2026-12-09 10:00', `
     ${COMO('personal')} ${PERFIL('revision_cotejo')} ${VALIDA_REDUCCION(true)}
     DO $$ BEGIN
       ASSERT (SELECT (estado, pago_cuota, reduccion_anio, reduccion_porcentaje, pago_monto) = ('validada_en_linea', 1200, 2026::smallint, 75::smallint, 300) FROM apd.solicitud WHERE id = ${POR_REDUCIR});
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'reduccion_aplicada' AND detalle = '75 % de 2026 · cuota 1200.00 · monto 300.00');
     END $$;`],
  ['Reducción no autorizada: la cuota completa', 'ok', '2026-12-09 10:00', `
     ${COMO('personal')} ${PERFIL('revision_cotejo')} ${VALIDA_REDUCCION(false)}
     DO $$ BEGIN ASSERT (SELECT pago_monto = 1200 AND pago_cuota = 1200 AND reduccion_porcentaje IS NULL AND NOT reduccion_autorizada FROM apd.solicitud WHERE id = ${POR_REDUCIR}); END $$;`],
  ['Reducción: el monto y el porcentaje no los escribe el personal', { sqlstate: '42501' }, '2026-12-09 10:00', `
     ${COMO('personal')} UPDATE apd.solicitud SET reduccion_porcentaje = 99 WHERE id = ${CON_REDUCCION};`],
  ['Reducción vencida y sin una nueva: no se aplica', { codigo: 'reduccion_sin_vigencia' }, '2027-01-08 10:00', `
     ${COMO('personal')} ${PERFIL('revision_cotejo')} ${VALIDA_REDUCCION(true, '2027-01-14 10:30-06')}`],
  ['Reducción: quien no es personal de la Secretaría paga la cuota completa', { codigo: 'reduccion_no_aplica' }, '2026-12-09 19:00', `
     ${COMO('personal')} ${PERFIL('revision_cotejo')} ${VALIDA_REDUCCION(true, '2026-12-16 10:30-06', S44)}`],
  ['Reducción: la persona solicitante no se la pone', { codigo: 'reduccion_fuera_de_turno' }, '2026-12-09 10:00', `
     ${COMO('solicitante')} SELECT set_config('apd.solicitante_id', (SELECT solicitante_id::text FROM apd.solicitud WHERE id = ${POR_REDUCIR}), true);
     UPDATE apd.solicitud SET reduccion_autorizada = true WHERE id = ${POR_REDUCIR};`],
  ['Reducción: con la cita ya dada, no cambia', { codigo: 'reduccion_fuera_de_turno' }, '2026-12-09 10:00', `
     ${COMO('personal')} ${PERFIL('revision_cotejo')} UPDATE apd.solicitud SET reduccion_autorizada = false WHERE id = ${CON_REDUCCION};`],
  ['Reducción: quien ya tenía su monto reducido lo conserva si se revisa otra vez cuando ya venció', 'ok', '2027-01-08 10:00', `
     SET LOCAL session_replication_role = replica;
     UPDATE apd.solicitud SET estado = 'enviada', cita_en = NULL WHERE id = ${CON_REDUCCION};
     UPDATE apd.cita SET resultado = 'sin_pago', atendida_en = now(), atendida_por = 'x' WHERE solicitud_id = ${CON_REDUCCION};
     SET LOCAL session_replication_role = origin;
     ${COMO('personal')} ${PERFIL('revision_cotejo')} ${VALIDA_REDUCCION(true, '2027-01-14 10:30-06', CON_REDUCCION)}
     DO $$ BEGIN ASSERT (SELECT (estado, reduccion_anio, pago_monto) = ('validada_en_linea', 2026::smallint, 300) FROM apd.solicitud WHERE id = ${CON_REDUCCION}); END $$;`, 'postgres'],
  ['Una falla registrada no se cambia', { sqlstate: '42501' }, null, `
     UPDATE apd.falla_sistema SET motivo = 'Otro';`],
  ['El tope para el primer día de un grupo sale de meses_tope_inicio_grupo (configuración, 13/12/2026)', { codigo: 'inicio_muy_lejano' }, '2026-12-09 10:00', `
     ${CAMBIA('meses_tope_inicio_grupo', '3')}
     INSERT INTO apd.grupo (tipo_acreditacion, modalidad, integracion, fecha_inicio) VALUES ('poda', 'renovacion', 'combinado', '2027-04-12');`],
  // Espera de grupo: 15 días (P143) y bloques sólo de gobierno local y federal
  ['La espera es prioritaria desde 15 días (P143)', 'ok', null, `DO $$ BEGIN
     ASSERT (SELECT valor FROM apd.parametro WHERE clave = 'dias_alerta_espera') = '15';
     ASSERT NOT EXISTS (SELECT 1 FROM apd.bandeja_demanda WHERE prioridad <> (dias_espera >= 15)); END $$;`],
  ['En la espera sólo se agrupan en bloque las instituciones de gobierno local y federal (sesión del 23/10)', 'ok', null, `DO $$ BEGIN
     ASSERT EXISTS (SELECT 1 FROM apd.bandeja_demanda WHERE organizacion_tipo = 'privada');
     ASSERT NOT EXISTS (SELECT 1 FROM apd.bandeja_demanda WHERE organizacion_tipo NOT IN ('dependencia_cdmx', 'alcaldia', 'dependencia_federal') AND bloque IS NOT NULL);
     ASSERT NOT EXISTS (SELECT 1 FROM apd.bandeja_demanda WHERE organizacion_tipo IN ('dependencia_cdmx', 'alcaldia', 'dependencia_federal') AND bloque IS DISTINCT FROM organizacion_id);
     ASSERT apd.es_gobierno('alcaldia') AND apd.es_gobierno('dependencia_federal') AND apd.es_gobierno('dependencia_cdmx');
     ASSERT NOT apd.es_gobierno('privada') AND NOT apd.es_gobierno('educativa') AND NOT apd.es_gobierno(NULL); END $$;`],
  // Catálogo
  ['La Universidad Autónoma Chapingo está en las instituciones educativas (sesión del 23/10)', 'ok', null, `DO $$ BEGIN
     ASSERT (SELECT tipo FROM apd.organizacion WHERE clave = 'chapingo' AND activa) = 'educativa'; END $$;`],
  ['Constancia de situación fiscal de la persona solicitante y comprobante de domicilio sin marca de provisional (P196, P03)', 'ok', null, `DO $$ BEGIN
     ASSERT (SELECT nombre FROM apd.requisito WHERE clave = 'constancia_situacion_fiscal') = 'Constancia de situación fiscal';
     ASSERT (SELECT descripcion LIKE 'Tuya, como persona solicitante%régimen%domicilio fiscal%[pendiente P196%' FROM apd.requisito WHERE clave = 'constancia_situacion_fiscal');
     ASSERT (SELECT descripcion NOT LIKE '%pendiente%' AND activo FROM apd.requisito WHERE clave = 'comprobante_domicilio');
     -- En dictaminador nueva (P224) y en poda nueva (14/12/2026) se reutiliza el aceptado en otro trámite; la primera vez la
     -- base lo pide al enviar (faltan_documentos_previos)
     ASSERT NOT (SELECT bool_or(obligatorio) FROM apd.requisito_curso WHERE requisito = 'comprobante_domicilio' AND modalidad = 'nueva'); END $$;`],
  // Montos (P16): cada concepto con su monto, su publicación y su fecha de inicio, editable sin programar
  ['Cada curso tiene su monto con la publicación que lo fija y desde cuándo aplica (P16)', 'ok', null, `DO $$ BEGIN
     ASSERT (SELECT count(*) FROM apd.curso WHERE pago_monto > 0 AND coalesce(trim(pago_fundamento), '') <> '' AND pago_vigente_desde IS NOT NULL) = 4; END $$;`],

  // ── Vigencia de la renovada (decisión de Liber del 26/12/2026): a tiempo, desde el vencimiento anterior; vencida, desde la emisión ──
  ['Renovada a tiempo: su vigencia empieza al día siguiente del vencimiento anterior y dura un año (26/12/2026)', 'ok', '2026-12-09 12:00', `DO $$ BEGIN
     ASSERT (SELECT emitida_en = '2026-11-20' AND vigente_desde = '2027-01-20' AND vence_en = '2028-01-19' FROM apd.acreditacion WHERE id = ${RENOVADA});
     ASSERT apd.estado_acreditacion(${RENOVADA}) = 'por_iniciar' AND NOT apd.acreditacion_vigente(${RENOVADA});
     ASSERT apd.estado_acreditacion(${RENOVADA_ANTERIOR}) = 'por_vencer' AND apd.acreditacion_vigente(${RENOVADA_ANTERIOR});
     -- Ni un día sin acreditación ni dos vigentes el mismo día
     ASSERT apd.acreditacion_vigente(${RENOVADA_ANTERIOR}, '2027-01-19') AND NOT apd.acreditacion_vigente(${RENOVADA}, '2027-01-19');
     ASSERT apd.acreditacion_vigente(${RENOVADA}, '2027-01-20') AND NOT apd.acreditacion_vigente(${RENOVADA_ANTERIOR}, '2027-01-20');
     ASSERT apd.estado_acreditacion(${RENOVADA}, '2026-11-19') = 'no_emitida'; END $$;`],
  ['Renovada ya vencida la anterior: su vigencia cuenta desde la emisión (26/12/2026)', 'ok', '2026-12-09 12:00', `DO $$ BEGIN
     ASSERT (SELECT n.emitida_en = '2026-11-20' AND n.vigente_desde = '2026-11-20' AND n.vence_en = '2027-11-19' FROM apd.acreditacion n
              JOIN apd.solicitud s ON s.id = n.solicitud_id JOIN apd.acreditacion v ON v.id = s.acreditacion_anterior_id
             WHERE v.vence_en = '2026-11-15'); END $$;`],
  ['«Verificar» dice «Por iniciar» de la renovada que todavía no empieza, y «Vigente» de la anterior (26/12/2026)', 'ok', '2026-12-09 12:00', `DO $$ BEGIN
     ASSERT (SELECT situacion = 'Por iniciar' AND vigente_desde = '2027-01-20' FROM apd.verificacion_publica WHERE numero = (SELECT numero FROM apd.acreditacion WHERE id = ${RENOVADA}));
     ASSERT (SELECT situacion = 'Vigente' FROM apd.verificacion_publica WHERE numero = (SELECT numero FROM apd.acreditacion WHERE id = ${RENOVADA_ANTERIOR})); END $$;`],
  ['Renovada a tiempo: la continuidad de la poda sigue sin corte y no se cuenta dos veces (R62)', 'ok', '2026-12-09 12:00', `DO $$ BEGIN
     ASSERT apd.poda_continua_desde(${RENOVADA_PERSONA}) = '2026-01-20';
     ASSERT apd.poda_vigente(${RENOVADA_PERSONA}) AND apd.poda_vigente(${RENOVADA_PERSONA}, '2027-01-20');
     ASSERT apd.poda_continua_desde(${RENOVADA_PERSONA}, '2027-06-01') = '2026-01-20'; END $$;`],
  ['La renovada que todavía no empieza no se renueva otra vez', { codigo: 'renovacion_anticipada' }, '2026-12-09 12:00', `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', ${RENOVADA_PERSONA}::text, true);
     INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad, acreditacion_anterior_id) VALUES (${RENOVADA_PERSONA}, 'poda', 'renovacion', ${RENOVADA});`],
  ['La que ya se renovó no se renueva por segunda vez', { codigo: 'anterior_no_es_la_ultima' }, '2026-12-09 12:00', `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', ${RENOVADA_PERSONA}::text, true);
     INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad, acreditacion_anterior_id) VALUES (${RENOVADA_PERSONA}, 'poda', 'renovacion', ${RENOVADA_ANTERIOR});`],
  ['Con una renovada por iniciar no se pide una nueva', { codigo: 'debe_renovar' }, '2026-12-09 12:00', `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', ${RENOVADA_PERSONA}::text, true);
     INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad, nivel_estudios) VALUES (${RENOVADA_PERSONA}, 'poda', 'nueva', 'preparatoria');`],
  ['Cancelar la vigente cancela también su renovación ya emitida que todavía no empieza, con el mismo motivo (P120, 26/12/2026)', 'ok', '2026-12-09 12:00', `
     ${PERFIL('directivo')} ${B0}
     UPDATE apd.acreditacion SET cancelacion_motivo = 'Motivo de la prueba automática.', cancelacion_fundamento = '[Art. __, fracc. __]' WHERE id = ${RENOVADA_ANTERIOR};
     DO $$ BEGIN
       ASSERT apd.estado_acreditacion(${RENOVADA_ANTERIOR}) = 'cancelada' AND apd.estado_acreditacion(${RENOVADA}) = 'cancelada';
       ASSERT (SELECT cancelacion_motivo = 'Motivo de la prueba automática.' AND cancelada_por = 'prueba.automatica' FROM apd.acreditacion WHERE id = ${RENOVADA});
       ASSERT NOT apd.poda_vigente(${RENOVADA_PERSONA}, '2027-02-01'); END $$; ${MAS(2, 'cancelacion')}`],
  ['Cancelar sólo la renovada que todavía no empieza deja vigente la anterior hasta su fecha, y luego puede pedir una nueva', 'ok', '2026-12-09 12:00', `
     ${PERFIL('directivo')}
     UPDATE apd.acreditacion SET cancelacion_motivo = 'Motivo de la prueba automática.', cancelacion_fundamento = '[Art. __, fracc. __]' WHERE id = ${RENOVADA};
     DO $$ BEGIN ASSERT apd.estado_acreditacion(${RENOVADA}) = 'cancelada' AND apd.acreditacion_vigente(${RENOVADA_ANTERIOR}); END $$;
     SELECT set_config('apd.ahora_simulado', '2027-02-01 12:00-06', true), set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', ${RENOVADA_PERSONA}::text, true);
     INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad, nivel_estudios) VALUES (${RENOVADA_PERSONA}, 'poda', 'nueva', 'preparatoria');`],
  // Revisión independiente del 26/12/2026: cancelada sólo la renovada, la poda anterior sigue vigente y la cuenta nunca queda en NULL
  ['Cancelada sólo la renovada: una nueva emitida antes empieza al vencer la anterior, y los dos años se cuentan desde la cancelación (art. 18)', 'ok', '2026-12-09 12:00', `
     ${PERFIL('directivo')}
     UPDATE apd.acreditacion SET cancelacion_motivo = 'Motivo de la prueba automática.', cancelacion_fundamento = '[Art. __, fracc. __]' WHERE id = ${RENOVADA};
     CREATE TEMP TABLE quien AS SELECT ${RENOVADA_PERSONA} AS id;
     DO $$ BEGIN
       ASSERT apd.poda_continua_desde((SELECT id FROM quien)) = '2026-12-09';
       ASSERT apd.poda_continua_desde((SELECT id FROM quien), '2027-01-19') = '2026-12-09';
       ASSERT apd.poda_continua_desde((SELECT id FROM quien), '2027-01-20') IS NULL AND NOT apd.poda_vigente((SELECT id FROM quien), '2027-01-20'); END $$;
     -- Una solicitud nueva aprobada, puesta a mano: aquí sólo se prueba la emisión
     SET LOCAL session_replication_role = replica;
     INSERT INTO apd.solicitud (id, folio, solicitante_id, tipo_acreditacion, modalidad, estado, nivel_estudios, pago_referencia)
       SELECT '00000000-0000-4000-8000-00000000a145', 'APD-S-2026-09145', id, 'poda', 'nueva', 'aprobada', 'preparatoria', 'PRUEBA-A145' FROM quien;
     SET LOCAL session_replication_role = origin;
     SELECT set_config('apd.ahora_simulado', '2027-01-15 12:00-06', true);
     ${PERFIL('revision_cotejo')}
     INSERT INTO apd.acreditacion (solicitante_id, tipo_acreditacion, solicitud_id) SELECT id, 'poda', '00000000-0000-4000-8000-00000000a145' FROM quien;
     ${PERFIL('directivo')}
     DO $$ DECLARE n uuid := (SELECT id FROM apd.acreditacion WHERE solicitud_id = '00000000-0000-4000-8000-00000000a145'); dia date; BEGIN
       ASSERT (SELECT emitida_en = '2027-01-15' AND vigente_desde = '2027-01-20' AND vence_en = '2028-01-19' FROM apd.acreditacion WHERE id = n);
       -- Cada día, una sola vigente; y mientras hay poda vigente, la misma cuenta antes y después de la fecha en que empezaría la cancelada
       FOR dia IN SELECT d::date FROM generate_series('2026-12-09'::date, '2028-01-19'::date, '1 day') d LOOP
         ASSERT (SELECT count(*) FROM apd.acreditacion WHERE solicitante_id = (SELECT id FROM quien) AND apd.acreditacion_vigente(id, dia)) = 1, dia::text;
         ASSERT apd.poda_continua_desde((SELECT id FROM quien), dia) = '2026-12-09', dia::text;
       END LOOP;
     END $$;
     -- Y si después se cancela la vigente, también la nueva que no ha empezado
     UPDATE apd.acreditacion SET cancelacion_motivo = 'Motivo de la prueba automática.', cancelacion_fundamento = '[Art. __, fracc. __]'
      WHERE solicitante_id = (SELECT id FROM quien) AND vence_en = '2027-01-19';
     DO $$ BEGIN ASSERT apd.estado_acreditacion((SELECT id FROM apd.acreditacion WHERE solicitud_id = '00000000-0000-4000-8000-00000000a145')) = 'cancelada'; END $$;`, 'admin'],
  ['La que empieza un 29 de febrero vence el 28 de febrero siguiente; la del día 28 y la del 1 de marzo, el día anterior al aniversario (R41)', 'ok', '2028-03-01 12:00', `
     SELECT set_config('apd.usuario_tipo', 'migracion', true);
     INSERT INTO apd.acreditacion (numero, solicitante_id, tipo_acreditacion, emitida_en, origen)
       SELECT 'BISIESTO-' || d, ${SIN_ACRED}, 'poda', d::date, 'kobo' FROM unnest(ARRAY['2028-02-28', '2028-02-29', '2028-03-01']) d;
     DO $$ BEGIN
       ASSERT (SELECT vence_en FROM apd.acreditacion WHERE numero = 'BISIESTO-2028-02-28') = '2029-02-27';
       ASSERT (SELECT vence_en FROM apd.acreditacion WHERE numero = 'BISIESTO-2028-02-29') = '2029-02-28';
       ASSERT (SELECT vence_en FROM apd.acreditacion WHERE numero = 'BISIESTO-2028-03-01') = '2029-02-28'; END $$;`],
  ['La credencial de la renovada que todavía no empieza no se repone', { codigo: 'reposicion_no_vigente' }, '2026-12-09 12:00', `
     ${COMO('solicitante', 'persona@ejemplo.local')} ${REPOSICION(RENOVADA)}`],

  // ── Cancelación de una acreditación (P120, sesión de trabajo del 23/10/2026): instructores y directivos, con motivo y
  //    fundamento; una cancelada no es vigente, no se renueva ni sirve de requisito. Desde el 15/12/2026 (Liber) cancelan
  //    el directivo y la administración del sistema; la persona instructora ya no ──
  ['Cancelación: la administración cancela una acreditación vigente con motivo y fundamento; la base pone quién y cuándo, y queda en la bitácora (P120)', 'ok', '2026-12-09 12:00', `
     ${PERFIL('administracion')} ${B0}
     UPDATE apd.acreditacion SET cancelacion_motivo = '  Motivo de la prueba automática.  ', cancelacion_fundamento = '[Art. __, fracc. __]' WHERE id = ${ACRED_VIGENTE};
     DO $$ BEGIN
       ASSERT (SELECT cancelada_por = 'prueba.automatica' AND cancelada_en = '2026-12-09 12:00-06' AND cancelacion_motivo = 'Motivo de la prueba automática.'
                 FROM apd.acreditacion WHERE id = ${ACRED_VIGENTE});
       ASSERT apd.estado_acreditacion(${ACRED_VIGENTE}) = 'cancelada' AND NOT apd.acreditacion_vigente(${ACRED_VIGENTE});
       ASSERT apd.acreditacion_vigente(${ACRED_VIGENTE}, '2026-12-08') AND apd.estado_acreditacion(${ACRED_VIGENTE}, '2026-12-08') = 'vigente';
     END $$; ${MAS(1, 'cancelacion')}`],
  // P201 (26/10/2026) y decisión de Liber del 15/12/2026: cancelan el perfil «directivo» y la administración; la persona instructora ya no
  ['Cancelación: el perfil directivo cancela una acreditación vigente; la base pone quién y cuándo (P201, P120)', 'ok', '2026-12-09 12:00', `
     ${PERFIL('directivo')} ${B0}
     UPDATE apd.acreditacion SET cancelacion_motivo = 'Motivo de la prueba automática.', cancelacion_fundamento = '[Art. __, fracc. __]' WHERE id = ${ACRED_VIGENTE};
     DO $$ BEGIN ASSERT (SELECT cancelada_por = 'prueba.automatica' AND cancelada_en = '2026-12-09 12:00-06' FROM apd.acreditacion WHERE id = ${ACRED_VIGENTE}); END $$;
     ${MAS(1, 'cancelacion')}`],
  ['Cancelación: la persona instructora ya no cancela (15/12/2026)', { codigo: 'cancelacion_sin_permiso' }, '2026-12-09 12:00', `
     ${PERFIL('instructor')}
     UPDATE apd.acreditacion SET cancelacion_motivo = 'Motivo de la prueba automática.', cancelacion_fundamento = '[Art. __, fracc. __]' WHERE id = ${ACRED_VIGENTE};`],
  ['Cancelación: la persona instructora tampoco cancela una acreditación por vencer (15/12/2026)', { codigo: 'cancelacion_sin_permiso' }, '2026-12-09 12:00', `
     ${PERFIL('instructor')}
     UPDATE apd.acreditacion SET cancelacion_motivo = 'Motivo de la prueba automática.', cancelacion_fundamento = '[Art. __, fracc. __]' WHERE id = ${ACRED_POR_VENCER};`],
  ['Cancelación: el directivo no cancela una vencida (las mismas reglas que la administración)', { codigo: 'cancelacion_no_vigente' }, '2026-12-09 12:00', `
     ${PERFIL('directivo')}
     UPDATE apd.acreditacion SET cancelacion_motivo = 'Motivo de la prueba automática.', cancelacion_fundamento = '[Art. __, fracc. __]' WHERE id = ${ACRED_NO_RENOVABLE};`],
  ['Cancelación: el directivo no cambia una cancelación ya hecha', { codigo: 'acreditacion_ya_cancelada' }, '2026-12-09 12:00', `
     ${PERFIL('directivo')}
     UPDATE apd.acreditacion SET cancelacion_motivo = 'Otro motivo de la prueba automática.' WHERE id = ${ACRED_CANCELADA};`],
  ['Cancelación: un perfil sin permiso (revisión y cotejo) no cancela (P120, P27)', { codigo: 'cancelacion_sin_permiso' }, '2026-12-09 12:00', `
     ${PERFIL('revision_cotejo')}
     UPDATE apd.acreditacion SET cancelacion_motivo = 'Motivo de la prueba automática.', cancelacion_fundamento = '[Art. __, fracc. __]' WHERE id = ${ACRED_VIGENTE};`],
  ['Cancelación: el personal sin perfil declarado no cancela (P120)', { codigo: 'cancelacion_sin_permiso' }, '2026-12-09 12:00', `
     UPDATE apd.acreditacion SET cancelacion_motivo = 'Motivo de la prueba automática.', cancelacion_fundamento = '[Art. __, fracc. __]' WHERE id = ${ACRED_VIGENTE};`],
  ['Cancelación: la persona solicitante no cancela, aunque declare un perfil (P120)', { codigo: 'cancelacion_sin_permiso' }, '2026-12-09 12:00', `
     ${COMO('solicitante', 'persona@ejemplo.local')} ${PERFIL('administracion')}
     UPDATE apd.acreditacion SET cancelacion_motivo = 'Motivo de la prueba automática.', cancelacion_fundamento = '[Art. __, fracc. __]' WHERE id = ${ACRED_VIGENTE};`],
  ['Cancelación sin motivo (menos de 10 caracteres) se rechaza (P120)', { codigo: 'cancelacion_sin_motivo' }, '2026-12-09 12:00', `
     ${PERFIL('administracion')}
     UPDATE apd.acreditacion SET cancelacion_motivo = 'Corto', cancelacion_fundamento = '[Art. __, fracc. __]' WHERE id = ${ACRED_VIGENTE};`],
  ['Cancelación sin fundamento se rechaza (P120)', { codigo: 'cancelacion_sin_fundamento' }, '2026-12-09 12:00', `
     ${PERFIL('administracion')}
     UPDATE apd.acreditacion SET cancelacion_motivo = 'Motivo de la prueba automática.', cancelacion_fundamento = '  ' WHERE id = ${ACRED_VIGENTE};`],
  ['Cancelación de una acreditación vencida se rechaza: sólo se cancela una vigente (P120)', { codigo: 'cancelacion_no_vigente' }, '2026-12-09 12:00', `
     ${PERFIL('administracion')}
     UPDATE apd.acreditacion SET cancelacion_motivo = 'Motivo de la prueba automática.', cancelacion_fundamento = '[Art. __, fracc. __]' WHERE id = ${ACRED_NO_RENOVABLE};`],
  ['Una cancelación no se cambia ni se deshace (P120)', { codigo: 'acreditacion_ya_cancelada' }, '2026-12-09 12:00', `
     ${PERFIL('administracion')}
     UPDATE apd.acreditacion SET cancelacion_motivo = NULL, cancelacion_fundamento = NULL WHERE id = ${ACRED_CANCELADA};`],
  ['La fecha y quién canceló no los escribe la cuenta del servicio (P120)', { sqlstate: '42501' }, null, `
     UPDATE apd.acreditacion SET cancelada_en = now(), cancelada_por = 'otra' WHERE id = ${ACRED_VIGENTE};`],
  ['La ficticia cancelada: «Verificar» dice «Cancelada» con su día y sin el motivo ni el fundamento (P120)', 'ok', '2026-12-09 12:00', `DO $$ BEGIN
     ASSERT (SELECT situacion = 'Cancelada' AND cancelada_el = '2026-12-03' FROM apd.verificacion_publica WHERE numero = (SELECT numero FROM apd.acreditacion WHERE id = ${ACRED_CANCELADA}));
     ASSERT NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'apd' AND table_name = 'verificacion_publica'
                         AND (column_name LIKE '%motivo%' OR column_name LIKE '%fundamento%' OR column_name LIKE '%por'));
     ASSERT (SELECT count(*) FROM apd.verificacion_publica WHERE situacion = 'Cancelada') = (SELECT count(*) FROM apd.acreditacion WHERE cancelada_en IS NOT NULL);
     ASSERT (SELECT cancelada_por = 'directivo.ficticio' FROM apd.acreditacion WHERE id = ${ACRED_CANCELADA}); END $$;`],
  ['No se renueva una cancelada, aunque esté en su ventana de renovación (P120)', { codigo: 'renovacion_cancelada' }, '2026-12-09 12:00', `
     ${COMO('solicitante', 'persona@ejemplo.local')}
     SELECT set_config('apd.solicitante_id', ((SELECT solicitante_id FROM apd.acreditacion WHERE id = ${ACRED_CANCELADA}))::text, true);
     INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad, acreditacion_anterior_id)
     VALUES ((SELECT solicitante_id FROM apd.acreditacion WHERE id = ${ACRED_CANCELADA}), 'poda', 'renovacion', ${ACRED_CANCELADA});`],
  ['Una cancelada no impide una solicitud nueva (si y cuándo puede volver a pedirla lo fija la Dirección Jurídica, P120)', 'ok', '2026-12-09 12:00', `
     ${COMO('solicitante', 'persona@ejemplo.local')}
     SELECT set_config('apd.solicitante_id', ((SELECT solicitante_id FROM apd.acreditacion WHERE id = ${ACRED_CANCELADA}))::text, true);
     INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad, nivel_estudios)
     VALUES ((SELECT solicitante_id FROM apd.acreditacion WHERE id = ${ACRED_CANCELADA}), 'poda', 'nueva', 'preparatoria');`],
  ['Una poda cancelada no sirve de requisito para la de dictaminador (P120)', { codigo: 'sin_poda_vigente' }, '2026-12-09 12:00', `
     ${COMO('solicitante', 'persona@ejemplo.local')}
     SELECT set_config('apd.solicitante_id', ((SELECT solicitante_id FROM apd.acreditacion WHERE id = ${ACRED_CANCELADA}))::text, true);
     INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad, nivel_estudios)
     VALUES ((SELECT solicitante_id FROM apd.acreditacion WHERE id = ${ACRED_CANCELADA}), 'dictaminador', 'nueva', 'licenciatura');`],
  ['Una cancelada corta la cuenta de los dos años de poda para pedir la de dictaminador (P120, sesión del 23/10)', 'ok', '2026-12-09 12:00', `
     CREATE TEMP TABLE p AS SELECT solicitante_id AS id FROM apd.acreditacion WHERE tipo_acreditacion = 'poda' AND emitida_en = '2025-07-13' ORDER BY numero LIMIT 1;
     DO $$ BEGIN ASSERT apd.poda_continua_desde((SELECT id FROM p)) = '2024-07-13'; END $$;
     -- La del 18/05/2025 se cancela mientras estaba vigente (01/06/2025); la de 2026 sigue vigente
     SELECT set_config('apd.ahora_simulado', '2025-07-27 10:00-06', true); ${PERFIL('administracion')}
     UPDATE apd.acreditacion SET cancelacion_motivo = 'Motivo de la prueba automática.', cancelacion_fundamento = '[Art. __, fracc. __]'
      WHERE solicitante_id = (SELECT id FROM p) AND emitida_en = '2025-07-13';
     SELECT set_config('apd.ahora_simulado', '2026-12-09 12:00-06', true);
     DO $$ BEGIN
       ASSERT apd.poda_vigente((SELECT id FROM p));
       ASSERT apd.poda_continua_desde((SELECT id FROM p)) = '2026-07-13';
       ASSERT apd.poda_continua_desde((SELECT id FROM p), '2025-07-15') = '2024-07-13'; END $$;`],
  ['Con una cancelada en la cadena, la de dictaminador no se pide hasta juntar dos años después de ella (P120, sesión del 23/10)', { codigo: 'poda_menos_de_dos_anios' }, '2026-12-09 12:00', `
     CREATE TEMP TABLE p AS SELECT solicitante_id AS id FROM apd.acreditacion WHERE tipo_acreditacion = 'poda' AND emitida_en = '2026-07-27' ORDER BY numero LIMIT 1;
     SELECT set_config('apd.ahora_simulado', '2025-08-26 10:00-06', true); ${PERFIL('administracion')}
     UPDATE apd.acreditacion SET cancelacion_motivo = 'Motivo de la prueba automática.', cancelacion_fundamento = '[Art. __, fracc. __]'
      WHERE solicitante_id = (SELECT id FROM p) AND emitida_en = '2025-07-27';
     SELECT set_config('apd.ahora_simulado', '2026-12-09 12:00-06', true); ${COMO('solicitante', 'persona@ejemplo.local')}
     SELECT set_config('apd.solicitante_id', ((SELECT id FROM p))::text, true);
     INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad, nivel_estudios) VALUES ((SELECT id FROM p), 'dictaminador', 'nueva', 'licenciatura');`],
  ['La cancelación cierra la renovación que estaba en trámite, con el motivo (P120)', 'ok', '2026-12-09 12:00', `
     ${PERFIL('administracion')}
     UPDATE apd.acreditacion SET cancelacion_motivo = 'Motivo de la prueba automática.', cancelacion_fundamento = '[Art. __, fracc. __]' WHERE id = ${ACRED_POR_VENCER};
     DO $$ BEGIN
       ASSERT (SELECT bool_and(estado = 'cancelada' AND motivo_cierre LIKE '%que se renovaba fue cancelada.') FROM apd.solicitud WHERE acreditacion_anterior_id = ${ACRED_POR_VENCER});
       ASSERT EXISTS (SELECT 1 FROM apd.solicitud WHERE acreditacion_anterior_id = ${ACRED_POR_VENCER}); END $$;`],
  ['No se emite la renovación aprobada de una acreditación que se canceló (P120)', { codigo: 'renovacion_de_cancelada' }, '2026-12-09 12:00', `
     SET LOCAL session_replication_role = replica;
     UPDATE apd.solicitud SET estado = 'aprobada' WHERE id = (SELECT id FROM apd.solicitud WHERE modalidad = 'renovacion' AND estado = 'lista_para_curso' AND tipo_acreditacion = 'dictaminador' ORDER BY folio LIMIT 1);
     UPDATE apd.acreditacion SET cancelada_en = now(), cancelada_por = 'x', cancelacion_motivo = 'Motivo de la prueba.', cancelacion_fundamento = 'x'
      WHERE id = (SELECT acreditacion_anterior_id FROM apd.solicitud WHERE modalidad = 'renovacion' AND estado = 'aprobada' AND tipo_acreditacion = 'dictaminador');
     SET LOCAL session_replication_role = origin;
     INSERT INTO apd.acreditacion (solicitante_id, tipo_acreditacion, solicitud_id)
     SELECT solicitante_id, 'dictaminador', id FROM apd.solicitud WHERE modalidad = 'renovacion' AND estado = 'aprobada' AND tipo_acreditacion = 'dictaminador';`, 'admin'],
  ['Una acreditación cancelada no se entrega (P120)', { codigo: 'entrega_de_cancelada' }, '2026-12-09 12:00', `
     CREATE TEMP TABLE a AS SELECT id FROM apd.acreditacion WHERE origen = 'sistema' AND entregada_en IS NULL ORDER BY numero LIMIT 1;
     ${PERFIL('administracion')}
     UPDATE apd.acreditacion SET cancelacion_motivo = 'Motivo de la prueba automática.', cancelacion_fundamento = '[Art. __, fracc. __]' WHERE id = (SELECT id FROM a);
     ${FOTO_DOC(`(SELECT solicitud_id FROM apd.acreditacion WHERE id = (SELECT id FROM a))`)}
     UPDATE apd.acreditacion SET entregada_en = '2026-12-09' WHERE id = (SELECT id FROM a);`],
  ['Las dos ficticias canceladas por el directivo: la base anotó su cuenta (directivo.ficticio) y la bitácora, con su perfil (P201)', 'ok', null, `DO $$ BEGIN
     ASSERT (SELECT count(*) FROM apd.acreditacion WHERE cancelada_por = 'directivo.ficticio' AND cancelada_en IS NOT NULL) = 2;
     ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'cancelacion' AND usuario = 'directivo.ficticio'); END $$;`],
  // Directivo y grupos (respuesta de Liber del 26/10/2026): los consulta, sin crearlos, cambiarlos, confirmarlos ni inscribir
  ['Directivo: no crea un grupo (sólo lectura)', { codigo: 'grupos_solo_lectura' }, '2026-12-09 10:00', `
     ${PERFIL('directivo')}
     INSERT INTO apd.grupo (tipo_acreditacion, modalidad, integracion) VALUES ('poda', 'nueva', 'combinado');`],
  ['Directivo: no cambia la semana de un grupo (sólo lectura)', { codigo: 'grupos_solo_lectura' }, '2026-12-09 10:00', `
     ${PERFIL('directivo')}
     UPDATE apd.grupo SET fecha_inicio = '2026-12-28' WHERE id = ${GRUPO_INTEGRACION};`],
  ['Directivo: no confirma un grupo (sólo lectura)', { codigo: 'grupos_solo_lectura' }, '2026-12-09 10:00', `
     ${PERFIL('directivo')}
     UPDATE apd.grupo SET estado = 'confirmado' WHERE id = ${GRUPO_INTEGRACION};`],
  ['Directivo: no inscribe ni da de baja (sólo lectura)', { codigo: 'grupos_solo_lectura' }, '2026-12-09 10:00', `
     ${PERFIL('directivo')}
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id) SELECT solicitud_id, ${GRUPO_INTEGRACION}
       FROM apd.bandeja_demanda WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva' ORDER BY folio LIMIT 1;`],
  ['Directivo: sí lee los grupos, sus inscripciones y la bandeja', 'ok', null, `
     ${PERFIL('directivo')}
     DO $$ BEGIN ASSERT (SELECT count(*) FROM apd.grupo) > 0 AND (SELECT count(*) FROM apd.inscripcion) > 0 AND (SELECT count(*) FROM apd.bandeja_demanda) > 0; END $$;`],
  ['Los grupos siguen abiertos para quien los arma (revisión y cotejo): el candado es sólo del directivo', 'ok', '2026-12-09 10:00', `
     ${PERFIL('revision_cotejo')}
     UPDATE apd.grupo SET fecha_inicio = '2026-12-28' WHERE id = ${GRUPO_INTEGRACION};`],
  ['Parámetro perfiles_grupos_solo_lectura = directivo', 'ok', null, `DO $$ BEGIN
     ASSERT (SELECT valor FROM apd.parametro WHERE clave = 'perfiles_grupos_solo_lectura') = 'directivo'; END $$;`],
  ['Pueden cancelar los perfiles directivo y administración (P120, P201; Liber, 15/12/2026)', 'ok', null, `DO $$ BEGIN
     ASSERT (SELECT valor FROM apd.parametro WHERE clave = 'perfiles_cancelan_acreditacion') = 'directivo,administracion'; END $$;`],

  // ── Reposición de la credencial (P140, sesión de trabajo del 23/10/2026) ──
  ['Reposición: la persona pide la de su credencial vigente con el acta; la base pone el estado, el nombre del acta y la bitácora (P140)', 'ok', '2026-12-09 12:00', `
     ${COMO('solicitante', 'persona@ejemplo.local')} ${B0}
     ${REPOSICION(ACRED_VIGENTE)}
     DO $$ BEGIN
       ASSERT (SELECT estado = 'solicitada' AND acta_nombre_archivo LIKE 'ACTA DE PERDIDA O ROBO\\_%.pdf' AND solicitada_en = '2026-12-09 12:00-06' AND revisada_por IS NULL
                 FROM apd.reposicion WHERE acreditacion_id = ${ACRED_VIGENTE});
       ASSERT (SELECT count(*) FROM apd.bitacora) = (SELECT n FROM b0) + 1; END $$;`],
  ['Reposición: el personal no la pide por la persona (P140)', { codigo: 'reposicion_de_la_persona' }, '2026-12-09 12:00', REPOSICION(ACRED_VIGENTE)],
  ['Reposición de la credencial de una acreditación cancelada se rechaza (P140)', { codigo: 'reposicion_no_vigente' }, '2026-12-09 12:00', `
     ${COMO('solicitante', 'persona@ejemplo.local')} ${REPOSICION(ACRED_CANCELADA)}`],
  ['Reposición de una credencial del sistema que todavía no se entrega se rechaza (P140)', { codigo: 'reposicion_sin_entrega' }, '2026-12-09 12:00', `
     ${COMO('solicitante', 'persona@ejemplo.local')} ${REPOSICION(`(SELECT id FROM apd.acreditacion WHERE origen = 'sistema' AND entregada_en IS NULL ORDER BY numero LIMIT 1)`)}`],
  ['Reposición: una sola abierta por credencial (P140)', { codigo: 'reposicion_en_curso' }, '2026-12-09 12:00', `
     ${COMO('solicitante', 'persona@ejemplo.local')} ${REPOSICION(REPOS('solicitada'))}`],
  ['Reposición: un acta de más de 5 MB se rechaza (P140)', { codigo: 'archivo_grande' }, '2026-12-09 12:00', `
     ${COMO('solicitante', 'persona@ejemplo.local')} ${REPOSICION(ACRED_VIGENTE, 5242881)}`],
  ['Reposición: el personal acepta el acta y se fija la cuota vigente; un cambio de cuota posterior no la altera (P140)', 'ok', '2026-12-09 12:00', `
     ${PERFIL('revision_cotejo')}
     CREATE TEMP TABLE a AS SELECT ${REPOS('solicitada')} AS id;
     UPDATE apd.reposicion SET estado = 'acta_aceptada' WHERE acreditacion_id = (SELECT id FROM a);
     SELECT set_config('apd.perfil', 'administracion', true), set_config('apd.motivo', 'Prueba automática', true);
     UPDATE apd.cuota SET monto = 95.00, vigente_desde = '2026-12-09', fundamento = 'Publicación de prueba.' WHERE clave = 'reposicion_credencial';
     DO $$ BEGIN
       ASSERT (SELECT pago_monto = 88.00 AND revisada_por = 'prueba.automatica' AND revisada_en = '2026-12-09 12:00-06' FROM apd.reposicion WHERE acreditacion_id = (SELECT id FROM a));
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'cambio_monto' AND entidad = 'cuota' AND detalle LIKE '88.00 → 95.00%'); END $$;`],
  // ── Reposición por deterioro, sin acta (art. 15 de los lineamientos; auditoría C8-07, Liber, 21/12/2026) ──
  ['C8-07 · Reposición por deterioro: sin acta, nace lista para pagar y recoger con la cuota de hoy, y queda en la bitácora', 'ok', '2026-12-09 12:00', `
     ${COMO('solicitante', 'persona@ejemplo.local')} ${B0}
     ${REPOSICION_DET(ACRED_VIGENTE)}
     DO $$ BEGIN
       ASSERT (SELECT estado = 'acta_aceptada' AND pago_monto = 88.00 AND acta_archivo_clave IS NULL AND acta_nombre_archivo = '' AND revisada_por IS NULL
                 AND NOT credencial_devuelta FROM apd.reposicion WHERE acreditacion_id = ${ACRED_VIGENTE});
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'reposicion' AND detalle LIKE '%por deterioro, sin acta · cuota 88.00');
       ASSERT (SELECT count(*) FROM apd.bitacora) = (SELECT n FROM b0) + 1; END $$;`],
  ['C8-07 · Reposición por deterioro con acta se rechaza', { codigo: 'deterioro_sin_acta' }, '2026-12-09 12:00', `
     ${COMO('solicitante', 'persona@ejemplo.local')}
     ${REPOSICION_DET(ACRED_VIGENTE, ', acta_archivo_clave, acta_nombre_original, acta_tipo_mime, acta_tamano_bytes, acta_sha256', ", 'prueba/x.pdf', 'acta.pdf', 'application/pdf', 1000, repeat('f', 64)")}`],
  ['C8-07 · Reposición por pérdida sin acta se rechaza', { codigo: 'acta_requerida' }, '2026-12-09 12:00', `
     ${COMO('solicitante', 'persona@ejemplo.local')} ${DUENA(ACRED_VIGENTE)}
     INSERT INTO apd.reposicion (acreditacion_id, motivo) VALUES (${ACRED_VIGENTE}, 'perdida');`],
  ['C8-07 · Reposición por deterioro: sin recibir la deteriorada no se entrega la nueva', { codigo: 'sin_credencial_devuelta' }, '2026-12-09 12:00', `
     ${COMO('solicitante', 'persona@ejemplo.local')} ${REPOSICION_DET(ACRED_VIGENTE)}
     ${COMO('personal', 'prueba.automatica')} ${PERFIL('revision_cotejo')}
     ${FACTURA_REPOS()}
     ${REPONE(`acreditacion_id = ${ACRED_VIGENTE} AND motivo = 'deterioro'`)}`],
  ['C8-07 · Reposición por deterioro: repuesta con la factura y la deteriorada recibida; queda en la bitácora', 'ok', '2026-12-09 12:00', `
     ${COMO('solicitante', 'persona@ejemplo.local')} ${REPOSICION_DET(ACRED_VIGENTE)}
     ${COMO('personal', 'prueba.automatica')} ${PERFIL('revision_cotejo')}
     ${FACTURA_REPOS()}
     UPDATE apd.reposicion SET estado = 'repuesta', factura_id = '00000000-0000-4000-f000-000000000101', credencial_devuelta = true
      WHERE acreditacion_id = ${ACRED_VIGENTE} AND motivo = 'deterioro';
     DO $$ BEGIN
       ASSERT (SELECT estado = 'repuesta' AND credencial_devuelta AND repuesta_en = '2026-12-09' FROM apd.reposicion WHERE acreditacion_id = ${ACRED_VIGENTE});
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'reposicion' AND detalle LIKE '%recibió la credencial deteriorada'); END $$;`],
  ['C8-07 · Reposición: la deteriorada no se marca recibida fuera de la entrega', { codigo: 'devuelta_fuera_de_turno' }, '2026-12-09 12:00', `
     UPDATE apd.reposicion SET credencial_devuelta = true WHERE estado = 'acta_aceptada';`],
  ['C8-07 · Reposición: al corregir el acta no se cambia a deterioro', { codigo: 'campo_inmutable' }, '2026-12-09 12:00', `
     ${COMO('solicitante', 'persona@ejemplo.local')} ${DUENA(REPOS('con_observaciones'))}
     UPDATE apd.reposicion SET estado = 'solicitada', motivo = 'deterioro', acta_archivo_clave = 'prueba/acta-corregida.pdf' WHERE estado = 'con_observaciones';`],
  ['C8-07 · A1-02 · Reposición por deterioro con acta se rechaza (reposicion_acta_ck)', { sqlstate: '23514' }, null, `
     SET LOCAL session_replication_role = replica;
     UPDATE apd.reposicion SET motivo = 'deterioro' WHERE acreditacion_id = ${REPOS('solicitada')};`, 'admin'],
  ['C8-07 · A1-02 · Reposición por pérdida repuesta no lleva credencial devuelta (reposicion_devuelta_ck)', { sqlstate: '23514' }, null, `
     SET LOCAL session_replication_role = replica;
     UPDATE apd.reposicion SET credencial_devuelta = true WHERE acreditacion_id = ${REPOS('repuesta')};`, 'admin'],
  // Restricciones de la tabla, aun sin disparadores (auditoría del 12/12/2026, A1-02): la última defensa si una regla falla
  ['A1-02 · Reposición: el acta sólo como PDF, JPG o PNG (reposicion_mime_ck)', { sqlstate: '23514' }, null, `
     SET LOCAL session_replication_role = replica;
     UPDATE apd.reposicion SET acta_tipo_mime = 'text/plain' WHERE acreditacion_id = ${REPOS('solicitada')};`, 'admin'],
  ['A1-02 · Reposición: un acta de 0 bytes se rechaza (reposicion_tamano_ck)', { sqlstate: '23514' }, null, `
     SET LOCAL session_replication_role = replica;
     UPDATE apd.reposicion SET acta_tamano_bytes = 0 WHERE acreditacion_id = ${REPOS('solicitada')};`, 'admin'],
  ['A1-02 · Reposición: la huella del acta va en hexadecimal de 64 (reposicion_sha256_ck)', { sqlstate: '23514' }, null, `
     SET LOCAL session_replication_role = replica;
     UPDATE apd.reposicion SET acta_sha256 = 'no-es-una-huella' WHERE acreditacion_id = ${REPOS('solicitada')};`, 'admin'],
  ['A1-02 · Reposición: el motivo sólo es pérdida, robo o deterioro (reposicion_motivo_ck)', { sqlstate: '23514' }, null, `
     SET LOCAL session_replication_role = replica;
     UPDATE apd.reposicion SET motivo = 'extravio' WHERE acreditacion_id = ${REPOS('solicitada')};`, 'admin'],
  ['A1-02 · Reposición: repuesta sin su factura se rechaza (reposicion_repuesta_ck)', { sqlstate: '23514' }, null, `
     SET LOCAL session_replication_role = replica;
     UPDATE apd.reposicion SET factura_id = NULL WHERE acreditacion_id = ${REPOS('repuesta')};`, 'admin'],
  ['A1-02 · Reposición: dos reposiciones no comparten factura (reposicion_factura_uk)', { sqlstate: '23505' }, null, `
     SET LOCAL session_replication_role = replica;
     UPDATE apd.reposicion SET factura_id = (SELECT factura_id FROM apd.reposicion WHERE acreditacion_id = ${REPOS('repuesta')})
      WHERE acreditacion_id = ${REPOS('solicitada')};`, 'admin'],
  ['A1-02 · Reposición: revisada sin quién ni cuándo se rechaza (reposicion_revisada_ck)', { sqlstate: '23514' }, null, `
     SET LOCAL session_replication_role = replica;
     UPDATE apd.reposicion SET revisada_por = NULL WHERE acreditacion_id = ${REPOS('acta_aceptada')};`, 'admin'],
  ['A1-02 · Reposición: dos reposiciones no comparten el archivo del acta (reposicion_acta_uk)', { sqlstate: '23505' }, null, `
     SET LOCAL session_replication_role = replica;
     UPDATE apd.reposicion SET acta_archivo_clave = (SELECT acta_archivo_clave FROM apd.reposicion WHERE estado = 'repuesta') WHERE acreditacion_id = ${REPOS('solicitada')};`, 'admin'],
  ['A1-02 · Acreditación del sistema con un número fuera de la serie se rechaza (acreditacion_numero_serie_ck)', { sqlstate: '23514' }, null, `
     SET LOCAL session_replication_role = replica;
     UPDATE apd.acreditacion SET numero = 'PD-2026-K999' WHERE id = (SELECT id FROM apd.acreditacion WHERE origen = 'sistema' ORDER BY numero LIMIT 1);`, 'admin'],
  ['A1-02 · Cancelación sin motivo ni fundamento se rechaza (acreditacion_cancelacion_ck)', { sqlstate: '23514' }, null, `
     SET LOCAL session_replication_role = replica;
     UPDATE apd.acreditacion SET cancelada_en = now(), cancelada_por = 'prueba.automatica' WHERE id = ${ACRED_VIGENTE};`, 'admin'],
  ['Reposición: la persona no revisa su propia acta (P140)', { codigo: 'reposicion_de_personal' }, '2026-12-09 12:00', `
     ${COMO('solicitante', 'persona@ejemplo.local')} ${DUENA(REPOS('solicitada'))}
     UPDATE apd.reposicion SET estado = 'acta_aceptada' WHERE acreditacion_id = ${REPOS('solicitada')};`],
  ['Reposición: observar el acta sin decir qué corregir se rechaza (P140)', { codigo: 'observaciones_vacias' }, '2026-12-09 12:00', `
     UPDATE apd.reposicion SET estado = 'con_observaciones', observacion = 'Corrige' WHERE acreditacion_id = ${REPOS('solicitada')};`],
  ['Reposición: con observaciones, la persona carga otra acta y vuelve a revisión; la bitácora conserva la anterior (P140)', 'ok', '2026-12-09 12:00', `
     ${COMO('solicitante', 'persona@ejemplo.local')} ${DUENA(REPOS('con_observaciones'))}
     CREATE TEMP TABLE antes AS SELECT acta_archivo_clave FROM apd.reposicion WHERE estado = 'con_observaciones';
     UPDATE apd.reposicion SET estado = 'solicitada', motivo = 'robo', acta_archivo_clave = 'prueba/acta-corregida.pdf', acta_nombre_original = 'acta2.pdf', acta_sha256 = repeat('e', 64)
      WHERE estado = 'con_observaciones';
     DO $$ BEGIN
       ASSERT (SELECT observacion = '' FROM apd.reposicion WHERE acta_archivo_clave = 'prueba/acta-corregida.pdf');
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'reposicion' AND detalle LIKE '%con_observaciones → solicitada%en lugar de ' || (SELECT acta_archivo_clave FROM antes) || '%'); END $$;`],
  ['Reposición: volver a revisión sin cargar otra acta se rechaza (P140)', { codigo: 'acta_sin_cambio' }, '2026-12-09 12:00', `
     ${COMO('solicitante', 'persona@ejemplo.local')} ${DUENA(REPOS('con_observaciones'))}
     UPDATE apd.reposicion SET estado = 'solicitada' WHERE estado = 'con_observaciones';`],
  ['Reposición: el acta no se cambia si no tiene observaciones (P140)', { codigo: 'acta_fuera_de_turno' }, '2026-12-09 12:00', `
     ${COMO('solicitante', 'persona@ejemplo.local')} ${DUENA(REPOS('solicitada'))}
     UPDATE apd.reposicion SET acta_archivo_clave = 'prueba/otra.pdf' WHERE acreditacion_id = ${REPOS('solicitada')};`],
  ['Reposición: credencial repuesta con la factura; la acreditación conserva número, emisión y vigencia (P140)', 'ok', '2026-12-09 12:00', `
     CREATE TEMP TABLE a0 AS SELECT a.* FROM apd.acreditacion a WHERE id = ${REPOS('acta_aceptada')};
     CREATE TEMP TABLE n0 AS SELECT count(*) AS n FROM apd.acreditacion;
     ${FACTURA_REPOS({ folio: 'abcdef01-2345-4678-9abc-def012345678' })}
     ${REPONE()}
     DO $$ BEGIN
       ASSERT (SELECT r.repuesta_en = '2026-12-09' AND r.repuesta_por = 'prueba.automatica' AND f.rfc_receptor = 'EJEM760707AB1' AND f.folio_fiscal = 'ABCDEF01-2345-4678-9ABC-DEF012345678'
                 FROM apd.reposicion r JOIN apd.factura f ON f.id = r.factura_id WHERE r.acreditacion_id = (SELECT id FROM a0) AND r.estado = 'repuesta');
       ASSERT (SELECT (a.numero, a.emitida_en, a.vence_en, a.entregada_en, a.solicitud_id) IS NOT DISTINCT FROM (a0.numero, a0.emitida_en, a0.vence_en, a0.entregada_en, a0.solicitud_id)
                 FROM apd.acreditacion a, a0 WHERE a.id = a0.id);
       ASSERT (SELECT count(*) FROM apd.acreditacion) = (SELECT n FROM n0);
       ASSERT apd.estado_acreditacion((SELECT id FROM a0)) = 'vigente';
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'reposicion' AND entidad_id = (SELECT id FROM a0)::text AND detalle LIKE '%mismo número y vigencia'); END $$;`],
  // P129 (estándar 1.4.2): el RFC conserva su Ñ; desde el bloque 3 de facturación ya no se captura: se lee del XML
  ['Reposición: el RFC con Ñ del XML de la factura se guarda con su Ñ (P129)', 'ok', '2026-12-09 12:00', `
     ${FACTURA_REPOS({ rfcReceptor: 'MUÑO800101AB1' })}
     ${REPONE()}
     DO $$ BEGIN ASSERT (SELECT rfc_receptor FROM apd.factura WHERE id = '00000000-0000-4000-f000-000000000101') = 'MUÑO800101AB1'; END $$;`],
  ['Reposición: sin su factura no se marca repuesta (P140)', { codigo: 'sin_factura' }, '2026-12-09 12:00', `
     UPDATE apd.reposicion SET estado = 'repuesta' WHERE estado = 'acta_aceptada';`],
  ['Reposición: la factura de una solicitud no ampara una reposición (bloque 3 de facturación)', { codigo: 'factura_de_otro_pago' }, '2026-12-09 12:00', `
     UPDATE apd.reposicion SET estado = 'repuesta', factura_id = (SELECT factura_id FROM apd.solicitud WHERE factura_id IS NOT NULL ORDER BY folio LIMIT 1) WHERE estado = 'acta_aceptada';`],
  ['Reposición: la factura de otra reposición no se usa otra vez (bloque 3 de facturación)', { codigo: 'factura_de_otro_pago' }, '2026-12-09 12:00', `
     UPDATE apd.reposicion SET estado = 'repuesta', factura_id = (SELECT factura_id FROM apd.reposicion WHERE estado = 'repuesta' LIMIT 1) WHERE estado = 'acta_aceptada';`],
  ['Reposición: la cuota se paga en una sola exhibición, no en parcialidades (bloque 3 de facturación)', { codigo: 'factura_ppd' }, '2026-12-09 12:00', `
     ${FACTURA_REPOS({ metodo: 'PPD' })}
     ${REPONE()}`],
  ['Reposición: una factura por menos de la cuota no la cubre (bloque 3 de facturación)', { codigo: 'factura_insuficiente' }, '2026-12-09 12:00', `
     ${FACTURA_REPOS({ total: '0.50' })}
     ${REPONE()}`],
  ['Reposición: la factura no se liga antes de aceptar el acta (P140)', { codigo: 'factura_fuera_de_turno' }, '2026-12-09 12:00', `
     ${FACTURA_REPOS()}
     UPDATE apd.reposicion SET factura_id = '00000000-0000-4000-f000-000000000101' WHERE acreditacion_id = ${REPOS('solicitada')};`],
  ['Reposición: del acta en revisión no se pasa directo a repuesta (P140)', { codigo: 'transicion_reposicion' }, '2026-12-09 12:00', `
     ${FACTURA_REPOS()}
     ${REPONE(`acreditacion_id = ${REPOS('solicitada')}`)}`],
  ['Reposición: una repuesta ya no cambia de estado (P140)', { codigo: 'transicion_reposicion' }, '2026-12-09 12:00', `
     UPDATE apd.reposicion SET estado = 'cancelada', observacion = 'Motivo de la prueba.' WHERE estado = 'repuesta';`],
  ['Reposición: cancelarla sin decir por qué se rechaza (P140)', { codigo: 'reposicion_sin_motivo' }, '2026-12-09 12:00', `
     ${COMO('solicitante', 'persona@ejemplo.local')} ${DUENA(REPOS('solicitada'))}
     UPDATE apd.reposicion SET estado = 'cancelada' WHERE acreditacion_id = ${REPOS('solicitada')};`],
  // Auditoría 2026-12-12, bloque 4: pertenencia (P170), folio fiscal en los dos sentidos (E2-01), perfil directivo (E1-02)
  ['Pertenencia: la persona no pide la reposición de la credencial de otra (P170)', { codigo: 'no_es_de_la_persona' }, '2026-12-09 12:00', `
     ${COMO('solicitante', 'persona@ejemplo.local')}
     ${REPOSICION(ACRED_VIGENTE).replace(DUENA(ACRED_VIGENTE), `SELECT set_config('apd.solicitante_id', (SELECT id::text FROM apd.solicitante WHERE id <> ${PERSONA_VIGENTE} ORDER BY curp LIMIT 1), true);`)}`],
  ['Pertenencia: sin el id de su cuenta en el contexto, la persona no pide la reposición (P170)', { codigo: 'no_es_de_la_persona' }, '2026-12-09 12:00', `
     ${COMO('solicitante', 'persona@ejemplo.local')} ${REPOSICION(ACRED_VIGENTE).replace(DUENA(ACRED_VIGENTE), '')}`],
  ['Pertenencia: la persona no cancela la reposición de otra (P170)', { codigo: 'no_es_de_la_persona' }, '2026-12-09 12:00', `
     ${COMO('solicitante', 'persona@ejemplo.local')}
     SELECT set_config('apd.solicitante_id', (SELECT id::text FROM apd.solicitante WHERE id <> (SELECT solicitante_id FROM apd.acreditacion WHERE id = ${REPOS('solicitada')}) ORDER BY curp LIMIT 1), true);
     UPDATE apd.reposicion SET estado = 'cancelada', observacion = 'Ya no la necesito.' WHERE acreditacion_id = ${REPOS('solicitada')};`],
  ['Pertenencia: la persona no cambia la adscripción de la solicitud de otra (P170)', { codigo: 'no_es_de_la_persona' }, null, `
     SELECT set_config('apd.usuario_tipo', 'solicitante', true),
            set_config('apd.solicitante_id', (SELECT id::text FROM apd.solicitante WHERE id <> (SELECT solicitante_id FROM apd.solicitud WHERE id = ${BORRADOR}) ORDER BY curp LIMIT 1), true);
     UPDATE apd.solicitud SET adscripcion = 'alcaldia', organizacion_id = (SELECT id FROM apd.organizacion WHERE clave = 'tlalpan') WHERE id = ${BORRADOR};`],
  ['Folio fiscal: una solicitud no repite el de una reposición (E2-01)', { codigo: 'folio_fiscal_repetido' }, '2026-12-09 12:00', `
     ${FACTURA_REPOS({ folio: 'ABCDEF01-2345-4678-9ABC-DEF0123456AA' })}
     ${REPONE()}
     ${FACTURA_ALTA("(SELECT id FROM apd.solicitud WHERE estado = 'validada_en_linea' ORDER BY folio LIMIT 1)", { folio: 'ABCDEF01-2345-4678-9ABC-DEF0123456AA' })}`],
  ['Reposición: el perfil directivo no revisa el acta (E1-02)', { codigo: 'reposicion_solo_consulta' }, '2026-12-09 12:00', `
     ${PERFIL('directivo')}
     UPDATE apd.reposicion SET estado = 'acta_aceptada' WHERE acreditacion_id = ${REPOS('solicitada')};`],
  ['Reposición: la persona instructora tampoco revisa el acta (Liber, 15/12/2026)', { codigo: 'reposicion_solo_consulta' }, '2026-12-09 12:00', `
     ${PERFIL('instructor')}
     UPDATE apd.reposicion SET estado = 'acta_aceptada' WHERE acreditacion_id = ${REPOS('solicitada')};`],
  ['Reposición: el perfil directivo no entrega la credencial repuesta (E1-02)', { codigo: 'reposicion_solo_consulta' }, '2026-12-09 12:00', `
     ${FACTURA_REPOS({ folio: 'ABCDEF01-2345-4678-9ABC-DEF0123456BB' })}
     ${PERFIL('directivo')}
     ${REPONE()}`],
  ['Reposición: el perfil de revisión y cotejo sí revisa el acta (E1-02)', 'ok', '2026-12-09 12:00', `
     ${PERFIL('revision_cotejo')}
     UPDATE apd.reposicion SET estado = 'acta_aceptada' WHERE acreditacion_id = ${REPOS('solicitada')};`],
  // E1-01 y configuración (13/12/2026): los que deciden permisos y el bloqueo de la cuenta son del nivel C: nadie los
  // cambia desde la plataforma, tampoco la administración; sólo una versión nueva, sin el contexto de una petición
  ['Parámetros de permisos: un perfil que no es de administración no los cambia (E1-01)', { codigo: 'parametro_no_editable' }, null, `
     ${PERFIL('instructor')}
     UPDATE apd.parametro SET valor = 'instructor,directivo,consulta' WHERE clave = 'perfiles_cancelan_acreditacion';`],
  ['Parámetros de permisos: sin perfil tampoco (E1-01)', { codigo: 'parametro_no_editable' }, null, `
     UPDATE apd.parametro SET valor = '50' WHERE clave = 'intentos_maximos';`],
  ['Parámetros de permisos: la persona solicitante no los cambia, aunque diga ser de administración (E1-01)', { codigo: 'parametro_no_editable' }, null, `
     ${COMO('solicitante', 'persona@ejemplo.local')} ${PERFIL('administracion')}
     UPDATE apd.parametro SET valor = '0' WHERE clave = 'minutos_bloqueo';`],
  ['Configuración, nivel C: la administración tampoco cambia los permisos desde la plataforma', { codigo: 'parametro_no_editable' }, null, `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.parametro SET valor = 'directivo,consulta' WHERE clave = 'perfiles_grupos_solo_lectura';`],
  ['Configuración, nivel C: una versión nueva (sin contexto de petición) sí lo cambia, con su renglón en la bitácora', 'ok', null, `
     SELECT set_config('apd.usuario_tipo', '', true), set_config('apd.usuario', '', true), set_config('apd.perfil', '', true);
     UPDATE apd.parametro SET valor = 'directivo,consulta' WHERE clave = 'perfiles_grupos_solo_lectura';
     DO $$ BEGIN ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'cambio_parametro' AND entidad_id = 'perfiles_grupos_solo_lectura'); END $$;`, 'postgres'],
  ['Configuración, nivel B: un perfil que no es de administración no cambia un plazo de los lineamientos', { codigo: 'parametro_sin_permiso' }, null, `
     ${PERFIL('revision_cotejo')} SELECT set_config('apd.motivo', 'Prueba', true), set_config('apd.fundamento', 'Gaceta', true);
     UPDATE apd.parametro SET valor = '16' WHERE clave = 'dias_alerta_espera';`],
  ['Configuración, nivel B: la administración sin el fundamento de la Gaceta no lo cambia', { codigo: 'parametro_sin_fundamento' }, null, `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.parametro SET valor = '16' WHERE clave = 'dias_alerta_espera';`],
  ['Configuración, nivel A: sin motivo no se cambia', { codigo: 'parametro_sin_motivo' }, null, `
     ${PERFIL('administracion')}
     UPDATE apd.parametro SET valor = 'Aula de prueba' WHERE clave = 'curso_lugar';`],
  ['Configuración, nivel A: capacitación cambia el lugar del examen, con motivo, y queda quién y por qué', 'ok', '2026-12-09 10:00', `
     ${PERFIL('capacitacion')} SELECT set_config('apd.motivo', 'Obra en el salón', true);
     UPDATE apd.parametro SET valor = 'Aula de prueba' WHERE clave = 'examen_lugar';
     DO $$ BEGIN ASSERT (SELECT actualizado_por = 'prueba.automatica' FROM apd.parametro WHERE clave = 'examen_lugar');
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'cambio_parametro' AND entidad_id = 'examen_lugar'
                      AND detalle = 'Vivero Nezahualcóyotl → Aula de prueba · Motivo: Obra en el salón'); END $$;`],
  ['Configuración, nivel A: capacitación no cambia lo que no es del curso ni del examen (informes)', { codigo: 'parametro_sin_permiso' }, null, `
     ${PERFIL('capacitacion')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.parametro SET valor = '55 0000 0000' WHERE clave = 'informes_telefono';`],
  ['Configuración: una hora mal escrita no se acepta', { codigo: 'parametro_forma' }, null, `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.parametro SET valor = '9:00' WHERE clave = 'curso_hora_entrada';`],
  ['Configuración: un número con letras no se acepta', { codigo: 'parametro_forma' }, null, `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.parametro SET valor = '12 meses' WHERE clave = 'meses_tope_inicio_grupo';`],
  ['Configuración: la entrada del curso no puede quedar después de la salida', { codigo: 'parametro_horas' }, null, `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.parametro SET valor = '16:00' WHERE clave = 'curso_hora_entrada';`],
  ['Configuración: la hora del examen puede quedar vacía', 'ok', null, `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.parametro SET valor = '10:30' WHERE clave = 'examen_hora';
     UPDATE apd.parametro SET valor = '' WHERE clave = 'examen_hora';`],
  // Mantenimiento programado (páginas de error, 27/12/2026)
  ['Configuración: la administración programa un mantenimiento y lo quita', 'ok', null, `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.parametro SET valor = apd.hoy()::text || ' 18:00-19:00' WHERE clave = 'mantenimiento_programado';
     UPDATE apd.parametro SET valor = '' WHERE clave = 'mantenimiento_programado';`],
  ['Configuración: un mantenimiento de un día que ya pasó no se programa', { codigo: 'parametro_forma' }, null, `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.parametro SET valor = (apd.hoy() - 1)::text || ' 18:00-19:00' WHERE clave = 'mantenimiento_programado';`],
  ['Configuración: un mantenimiento con una fecha que no existe no se programa', { codigo: 'parametro_forma' }, null, `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.parametro SET valor = '2099-02-30 18:00-19:00' WHERE clave = 'mantenimiento_programado';`],
  ['Configuración: un mantenimiento termina después de empezar', { codigo: 'parametro_horas' }, null, `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.parametro SET valor = apd.hoy()::text || ' 19:00-18:00' WHERE clave = 'mantenimiento_programado';`],
  ['Configuración: capacitación no programa un mantenimiento', { codigo: 'parametro_sin_permiso' }, null, `
     ${PERFIL('capacitacion')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.parametro SET valor = apd.hoy()::text || ' 18:00-19:00' WHERE clave = 'mantenimiento_programado';`],
  ['Configuración: cada parámetro tiene nombre, nivel, apartado y forma, y su valor actual cumple la forma', 'ok', null, `DO $$ BEGIN
     ASSERT NOT EXISTS (SELECT 1 FROM apd.parametro WHERE nombre = '' OR tema = 'otros');
     ASSERT NOT EXISTS (SELECT 1 FROM apd.parametro WHERE NOT CASE tipo WHEN 'entero' THEN valor ~ '^[0-9]{1,9}$'
       WHEN 'hora' THEN valor ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' WHEN 'hora_opcional' THEN valor = '' OR valor ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       WHEN 'rfc_opcional' THEN btrim(valor) = '' OR apd.rfc_valido(upper(btrim(valor))) WHEN 'periodo_opcional' THEN valor = ''
       WHEN 'lista' THEN valor ~ '^[a-z_]+(,[a-z_]+)*$' ELSE btrim(valor) <> '' END); END $$;`],
  ['Configuración: la cuenta del servicio sólo cambia el valor, no el nivel', { sqlstate: '42501' }, null, `
     UPDATE apd.parametro SET nivel = 'A' WHERE clave = 'edad_minima';`],
  // Cupos de cada curso y examen (configuración, bloque 5; decisiones de Liber del 13/12/2026)
  ['Cursos: la administración cambia los cupos con motivo y fundamento; queda en la bitácora', 'ok', null, `
     ${B0} ${CUPOS_CURSO('dictaminador', 'nueva', 6, 20)}
     ${MAS(1, 'cambio_curso')}
     DO $$ BEGIN
       ASSERT (SELECT cupo_minimo = 6 AND cupo_maximo = 20 FROM apd.curso WHERE tipo_acreditacion = 'dictaminador' AND modalidad = 'nueva');
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'cambio_curso' AND detalle LIKE '%cupo 5-25→6-20%Motivo: Prueba automática · Fundamento: Acuerdo de prueba%');
     END $$;`],
  ['Cursos: capacitación no cambia los cupos de un curso', { codigo: 'cupo_curso_sin_permiso' }, null, `
     ${PERFIL('capacitacion')} SELECT set_config('apd.motivo', 'Prueba', true), set_config('apd.fundamento', 'Gaceta', true);
     UPDATE apd.curso SET cupo_maximo = 20 WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva';`],
  ['Cursos: sin motivo no cambian los cupos', { codigo: 'cupo_curso_sin_motivo' }, null, `
     ${PERFIL('administracion')} SELECT set_config('apd.fundamento', 'Gaceta', true);
     UPDATE apd.curso SET cupo_maximo = 20 WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva';`],
  ['Cursos: sin fundamento no cambian los cupos', { codigo: 'cupo_curso_sin_fundamento' }, null, `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.curso SET cupo_maximo = 20 WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva';`],
  ['Cursos: el cupo mínimo no pasa del máximo', { sqlstate: '23514' }, null, `
     ${CUPOS_CURSO('poda', 'nueva', 26, 25)}`],
  ['Cursos: los grupos ya creados conservan su cupo al cambiar el del curso', 'ok', null, `
     ${CUPOS_CURSO('poda', 'nueva', 5, 20)}
     DO $$ BEGIN ASSERT (SELECT cupo_maximo FROM apd.grupo WHERE id = ${GRUPO_INTEGRACION}) = 25; END $$;`],
  ['Examen: preguntas y minutos de cada examen son del nivel B', 'ok', null, `DO $$ BEGIN
     ASSERT (SELECT count(*) FROM apd.parametro WHERE clave IN ('examen_poda_preguntas', 'examen_poda_minutos', 'examen_dictaminador_preguntas', 'examen_dictaminador_minutos')
             AND nivel = 'B' AND tema = 'examen' AND tipo = 'entero') = 4; END $$;`],
  ['Examen: la administración cambia los minutos con motivo y fundamento', 'ok', null, `
     ${CAMBIA('examen_poda_minutos', '90')}
     DO $$ BEGIN ASSERT (SELECT valor FROM apd.parametro WHERE clave = 'examen_poda_minutos') = '90'; END $$;`],
  ['Examen: los minutos van de 10 a 240', { codigo: 'parametro_forma' }, null, `
     ${CAMBIA('examen_dictaminador_minutos', '5')}`],
  ['Examen: el examen lleva al menos 1 pregunta', { codigo: 'parametro_forma' }, null, `
     ${CAMBIA('examen_poda_preguntas', '0')}`],
  ['Credencial: quien firma (nombre y cargo) es del nivel B y cambia con motivo y fundamento', 'ok', null, `
     ${CAMBIA('credencial_firmante_nombre', 'Fulana de Tal Ejemplo', 'Nombramiento de prueba')}
     ${CAMBIA('credencial_firmante_cargo', 'Directora de prueba', 'Acuerdo delegatorio de prueba')}
     DO $$ BEGIN
       ASSERT (SELECT count(*) FROM apd.parametro WHERE clave LIKE 'credencial_firmante_%' AND nivel = 'B') = 2;
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'cambio_parametro' AND entidad_id = 'credencial_firmante_cargo' AND detalle LIKE '%Fundamento: Acuerdo delegatorio de prueba');
     END $$;`],
  ['Credencial: sin fundamento no cambia quien firma', { codigo: 'parametro_sin_fundamento' }, null, `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Cambio de titular', true);
     UPDATE apd.parametro SET valor = 'Otra Persona Ejemplo' WHERE clave = 'credencial_firmante_nombre';`],
  ['Examen: capacitación no cambia las preguntas del examen', { codigo: 'parametro_sin_permiso' }, null, `
     ${PERFIL('capacitacion')} SELECT set_config('apd.motivo', 'Prueba', true), set_config('apd.fundamento', 'Gaceta', true);
     UPDATE apd.parametro SET valor = '20' WHERE clave = 'examen_poda_preguntas';`],
  // Ajustes de un caso (configuración, bloque 4; decisión de Liber del 13/12/2026: cupo «hasta +4, en integración»)
  ['Ajuste: el parámetro cupo_ajuste_maximo es 4 y es del nivel A', 'ok', null, `DO $$ BEGIN
     ASSERT (SELECT valor = '4' AND nivel = 'A' AND tema = 'grupos' AND tipo = 'entero' FROM apd.parametro WHERE clave = 'cupo_ajuste_maximo'); END $$;`],
  ['Ajuste: Capacitación sube el cupo de un grupo en integración a 29 (25 + 4), con motivo; queda en la bitácora y el curso no cambia', 'ok', null, `
     ${PERFIL('capacitacion')} SELECT set_config('apd.motivo', 'Cinco personas de la alcaldía', true); ${B0}
     UPDATE apd.grupo SET cupo_maximo = 29 WHERE id = ${GRUPO_INTEGRACION};
     ${MAS(1, 'cambio_cupo')}
     DO $$ BEGIN
       ASSERT (SELECT cupo_maximo FROM apd.grupo WHERE id = ${GRUPO_INTEGRACION}) = 29;
       ASSERT (SELECT c.cupo_maximo FROM apd.curso c JOIN apd.grupo g ON g.tipo_acreditacion = c.tipo_acreditacion AND g.modalidad = c.modalidad WHERE g.id = ${GRUPO_INTEGRACION}) = 25;
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'cambio_cupo' AND detalle = 'cupo máximo 25 → 29 · Motivo: Cinco personas de la alcaldía');
     END $$;`],
  ['Ajuste: el cupo no pasa del máximo del curso más 4', { codigo: 'cupo_fuera_de_rango' }, null, `
     ${PERFIL('capacitacion')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.grupo SET cupo_maximo = 30 WHERE id = ${GRUPO_INTEGRACION};`],
  ['Ajuste: el cupo no baja de las personas ya inscritas', { codigo: 'cupo_fuera_de_rango' }, '2026-12-15 10:00', `
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id)
     SELECT solicitud_id, ${GRUPO_INTEGRACION} FROM apd.bandeja_demanda WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva' ORDER BY folio LIMIT 6;
     ${PERFIL('capacitacion')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.grupo SET cupo_maximo = (SELECT count(*) - 1 FROM apd.inscripcion WHERE grupo_id = ${GRUPO_INTEGRACION} AND activa) WHERE id = ${GRUPO_INTEGRACION};`],
  ['Ajuste: el cupo no baja del mínimo', { codigo: 'cupo_fuera_de_rango' }, null, `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.grupo SET cupo_maximo = 4 WHERE id = ${GRUPO_INTEGRACION};`],
  ['Ajuste: bajar el cupo, con motivo, también se puede', 'ok', null, `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'El salón es más chico', true);
     UPDATE apd.grupo SET cupo_maximo = 20 WHERE id = ${GRUPO_INTEGRACION};`],
  ['Ajuste: sin motivo no se ajusta el cupo', { codigo: 'ajuste_sin_motivo' }, null, `
     ${PERFIL('capacitacion')} SELECT set_config('apd.motivo', '   ', true);
     UPDATE apd.grupo SET cupo_maximo = 27 WHERE id = ${GRUPO_INTEGRACION};`],
  ['Ajuste: quien arma los grupos (cotejo) no ajusta el cupo', { codigo: 'ajuste_sin_permiso' }, null, `
     ${PERFIL('revision_cotejo')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.grupo SET cupo_maximo = 27 WHERE id = ${GRUPO_INTEGRACION};`],
  ['Ajuste: el cupo de un grupo en curso ya no cambia', { codigo: 'cupo_fuera_de_integracion' }, null, `
     ${PERFIL('capacitacion')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.grupo SET cupo_maximo = 27 WHERE id = ${GRUPO_EN_CURSO};`],
  ['Ajuste: el cupo mínimo sigue sin cambiar', { codigo: 'campo_inmutable' }, null, `
     ${PERFIL('capacitacion')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.grupo SET cupo_minimo = 3 WHERE id = ${GRUPO_INTEGRACION};`, 'postgres'],
  ['Ajuste: con el cupo bajado a 5 el grupo se llena; al subirlo a 6, con motivo, recibe a una persona más', 'ok', '2026-12-15 10:00', `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.grupo SET cupo_maximo = 5 WHERE id = ${GRUPO_INTEGRACION};
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id)
     SELECT solicitud_id, ${GRUPO_INTEGRACION} FROM apd.bandeja_demanda WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva' ORDER BY folio
      LIMIT 5 - (SELECT count(*) FROM apd.inscripcion WHERE grupo_id = ${GRUPO_INTEGRACION} AND activa);
     UPDATE apd.grupo SET cupo_maximo = 6 WHERE id = ${GRUPO_INTEGRACION};
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id)
     SELECT solicitud_id, ${GRUPO_INTEGRACION} FROM apd.bandeja_demanda WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva' ORDER BY folio LIMIT 1;
     DO $$ BEGIN ASSERT (SELECT count(*) FROM apd.inscripcion WHERE grupo_id = ${GRUPO_INTEGRACION} AND activa) = 6; END $$;`],
  ['Ajuste: con el cupo en 5 y el grupo lleno, la sexta persona no entra', { codigo: 'cupo_maximo' }, '2026-12-15 10:00', `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.grupo SET cupo_maximo = 5 WHERE id = ${GRUPO_INTEGRACION};
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id)
     SELECT solicitud_id, ${GRUPO_INTEGRACION} FROM apd.bandeja_demanda WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva' ORDER BY folio
      LIMIT 5 - (SELECT count(*) FROM apd.inscripcion WHERE grupo_id = ${GRUPO_INTEGRACION} AND activa);
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id)
     SELECT solicitud_id, ${GRUPO_INTEGRACION} FROM apd.bandeja_demanda WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva' ORDER BY folio LIMIT 1;`],
  ['Ajuste: la hora del examen de un grupo en curso se cambia con motivo y queda en la bitácora', 'ok', null, `
     ${PERFIL('capacitacion')} SELECT set_config('apd.motivo', 'Corte de luz en el salón de cómputo', true); ${B0}
     UPDATE apd.grupo SET examen_hora = '11:30' WHERE id = ${GRUPO_EN_CURSO};
     UPDATE apd.grupo SET examen_hora = NULL WHERE id = ${GRUPO_EN_CURSO};
     ${MAS(2, 'cambio_hora_examen')}
     DO $$ BEGIN
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'cambio_hora_examen' AND detalle = 'hora del examen la general → 11:30 · Motivo: Corte de luz en el salón de cómputo');
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'cambio_hora_examen' AND detalle LIKE 'hora del examen 11:30 → la general%');
     END $$;`],
  ['Ajuste: Capacitación mueve la semana de un grupo por confirmar, con motivo, y queda en la bitácora', 'ok', '2026-12-09 10:00', `
     ${PERFIL('capacitacion')} SELECT set_config('apd.motivo', 'El salón de cómputo está ocupado ese viernes', true); ${B0}
     UPDATE apd.grupo SET fecha_inicio = '2027-01-25' WHERE id = ${GRUPO_INTEGRACION};
     ${MAS(1, 'cambio_programacion')}
     DO $$ BEGIN
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'cambio_programacion' AND detalle LIKE '%→ 25/01/2027; Motivo: El salón de cómputo está ocupado ese viernes');
     END $$;`],
  ['Ajuste: Capacitación no mueve la semana sin motivo', { codigo: 'ajuste_sin_motivo' }, '2026-12-09 10:00', `
     ${PERFIL('capacitacion')}
     UPDATE apd.grupo SET fecha_inicio = '2027-01-25' WHERE id = ${GRUPO_INTEGRACION};`],
  ['Ajuste: quien arma los grupos cambia la semana sin motivo', 'ok', '2026-12-09 10:00', `
     ${PERFIL('revision_cotejo')}
     UPDATE apd.grupo SET fecha_inicio = '2027-01-25' WHERE id = ${GRUPO_INTEGRACION};`],
  ['Ajuste: la hora del examen va dentro del horario del curso', { codigo: 'hora_examen_fuera_de_horario' }, null, `
     ${PERFIL('capacitacion')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.grupo SET examen_hora = '15:00' WHERE id = ${GRUPO_EN_CURSO};`],
  ['Ajuste: sin motivo no cambia la hora del examen', { codigo: 'ajuste_sin_motivo' }, null, `
     ${PERFIL('capacitacion')}
     UPDATE apd.grupo SET examen_hora = '10:00' WHERE id = ${GRUPO_EN_CURSO};`],
  ['Ajuste: un instructor no cambia la hora del examen', { codigo: 'grupos_sin_permiso' }, null, `
     ${PERFIL('instructor')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.grupo SET examen_hora = '10:00' WHERE id = ${GRUPO_EN_CURSO};`],
  ['Ajuste: la hora del examen de un grupo concluido ya no cambia', { codigo: 'grupo_cerrado' }, null, `
     ${PERFIL('capacitacion')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.grupo SET examen_hora = '10:00' WHERE id = (SELECT id FROM apd.grupo WHERE estado = 'concluido' ORDER BY folio LIMIT 1);`],
  ['Ajuste: un grupo nuevo nace con la hora del examen general (vacía)', 'ok', null, `
     INSERT INTO apd.grupo (id, tipo_acreditacion, modalidad, integracion, examen_hora) VALUES ('00000000-0000-4000-a000-000000000011', 'dictaminador', 'nueva', 'combinado', '12:00');
     DO $$ BEGIN ASSERT (SELECT examen_hora IS NULL FROM apd.grupo WHERE id = '00000000-0000-4000-a000-000000000011'); END $$;`],
  ['Reposición: el motivo (pérdida o robo) sólo cambia al corregir el acta (P140)', { codigo: 'campo_inmutable' }, '2026-12-09 12:00', `
     UPDATE apd.reposicion SET motivo = 'robo' WHERE acreditacion_id = ${REPOS('solicitada')};`],
  ['Reposición: la acreditación y la fecha de la solicitud no las escribe la cuenta del servicio (P140)', { sqlstate: '42501' }, '2026-12-09 12:00', `
     UPDATE apd.reposicion SET acreditacion_id = ${ACRED_VIGENTE}, solicitada_en = now() WHERE acreditacion_id = ${REPOS('solicitada')};`],
  ['Reposición: nadie la borra (P140)', { sqlstate: '42501' }, null, `DELETE FROM apd.reposicion;`],
  ['Cancelar la acreditación cancela la reposición abierta de su credencial (P120, P140)', 'ok', '2026-12-09 12:00', `
     CREATE TEMP TABLE a AS SELECT ${REPOS('acta_aceptada')} AS id;
     ${PERFIL('administracion')}
     UPDATE apd.acreditacion SET cancelacion_motivo = 'Motivo de la prueba automática.', cancelacion_fundamento = '[Art. __, fracc. __]' WHERE id = (SELECT id FROM a);
     DO $$ BEGIN ASSERT (SELECT estado = 'cancelada' AND observacion = 'La acreditación se canceló.' FROM apd.reposicion WHERE acreditacion_id = (SELECT id FROM a)); END $$;`],
  ['Cuota de reposición: la persona no la cambia (P140)', { codigo: 'cuota_de_personal' }, null, `
     ${COMO('solicitante', 'persona@ejemplo.local')}
     UPDATE apd.cuota SET monto = 1 WHERE clave = 'reposicion_credencial';`],
  ['Cuota de reposición: un monto sin la publicación que lo fija se rechaza (P140)', { codigo: 'monto_sin_fundamento' }, null, `
     SELECT set_config('apd.perfil', 'administracion', true), set_config('apd.motivo', 'Prueba automática', true);
     UPDATE apd.cuota SET monto = 90, fundamento = NULL WHERE clave = 'reposicion_credencial';`],
  ['Cuota de reposición: monto ficticio de $88.00 con su publicación, su fecha y la marca de confirmarlo con Finanzas (P140)', 'ok', null, `DO $$ BEGIN
     ASSERT (SELECT monto = 88.00 AND vigente_desde = '2026-08-26' AND fundamento LIKE '%No. 1548 del 14/02/2025%[pendiente P140%Finanzas]%' FROM apd.cuota WHERE clave = 'reposicion_credencial');
     ASSERT (SELECT array_agg(estado ORDER BY estado) FROM apd.reposicion) = ARRAY['acta_aceptada', 'con_observaciones', 'repuesta', 'solicitada']; END $$;`],

  // ── Primero se completan los grupos abiertos (decisión de Liber del 17/12/2026) ──
  ['Con un combinado de poda nueva que recibe personas y tiene lugares, no se abre otro combinado de ese curso (17/12/2026)', { codigo: 'combinado_con_lugares' }, '2026-12-09 10:00', `
     INSERT INTO apd.grupo (tipo_acreditacion, modalidad, integracion) VALUES ('poda', 'nueva', 'combinado');`],
  ['Con un combinado de poda nueva con lugares, el grupo propio de una institución de gobierno sí se abre, y otro curso también (17/12/2026)', 'ok', '2026-12-09 10:00', `
     INSERT INTO apd.grupo (tipo_acreditacion, modalidad, integracion, organizacion_id) SELECT 'poda', 'nueva', 'especifico', id FROM apd.organizacion WHERE clave = 'coyoacan';
     INSERT INTO apd.grupo (tipo_acreditacion, modalidad, integracion) VALUES ('dictaminador', 'nueva', 'combinado');
     DO $$ BEGIN ASSERT (SELECT count(*) FROM apd.grupo WHERE tipo_acreditacion = 'dictaminador' AND modalidad = 'nueva') = 1; END $$;`],
  ['Con el combinado de dictaminador nueva sin lugares (lleno), sí se abre otro combinado de ese curso (17/12/2026)', 'ok', '2026-12-09 10:00', `
     ${CUPOS_CURSO('dictaminador', 'nueva', 1, 1)}
     INSERT INTO apd.grupo (id, tipo_acreditacion, modalidad, integracion) VALUES ('00000000-0000-4000-a000-000000000071', 'dictaminador', 'nueva', 'combinado');
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id) SELECT solicitud_id, '00000000-0000-4000-a000-000000000071'
       FROM apd.bandeja_demanda WHERE tipo_acreditacion = 'dictaminador' AND modalidad = 'nueva' ORDER BY folio LIMIT 1;
     INSERT INTO apd.grupo (tipo_acreditacion, modalidad, integracion) VALUES ('dictaminador', 'nueva', 'combinado');`],

  // ── Ajustes del equipo, 25/10/2026 ──
  // 1 · Grupo propio de una organización sólo para instituciones de gobierno; las demás van a grupos combinados
  ['Grupo propio: una empresa no tiene grupo propio, va a un grupo combinado (ajustes del equipo, 25/10/2026)', { codigo: 'grupo_propio_sin_gobierno' }, null, `
     INSERT INTO apd.grupo (tipo_acreditacion, modalidad, integracion, organizacion_id)
     VALUES ('poda', 'nueva', 'especifico', (SELECT id FROM apd.organizacion WHERE tipo = 'privada' AND nombre LIKE 'Jardines%'));`],
  ['Grupo propio: una institución educativa tampoco (ajustes del equipo, 25/10/2026)', { codigo: 'grupo_propio_sin_gobierno' }, null, `
     INSERT INTO apd.grupo (tipo_acreditacion, modalidad, integracion, organizacion_id)
     VALUES ('poda', 'nueva', 'especifico', (SELECT id FROM apd.organizacion WHERE clave = 'unam'));`],
  ['Grupo propio: una dependencia federal, una de la Ciudad y una Alcaldía sí lo tienen (ajustes del equipo, 25/10/2026)', 'ok', null, `
     INSERT INTO apd.grupo (tipo_acreditacion, modalidad, integracion, organizacion_id)
     SELECT 'dictaminador', 'nueva', 'especifico', id FROM apd.organizacion WHERE clave IN ('cfe', 'sedema_dgcorenadr', 'coyoacan');
     DO $$ BEGIN ASSERT (SELECT count(*) FROM apd.grupo WHERE tipo_acreditacion = 'dictaminador' AND integracion = 'especifico') = 3; END $$;`],
  ['Grupo propio: una empresa sigue entrando a un grupo combinado (ajustes del equipo, 25/10/2026)', 'ok', '2026-12-15 10:00', `
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id)
     SELECT solicitud_id, ${GRUPO_INTEGRACION} FROM apd.bandeja_demanda
      WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva' AND organizacion_tipo = 'privada' ORDER BY folio LIMIT 1;
     DO $$ BEGIN ASSERT (SELECT count(*) FROM apd.inscripcion i JOIN apd.solicitud s ON s.id = i.solicitud_id
                          JOIN apd.organizacion o ON o.id = s.organizacion_id WHERE i.grupo_id = ${GRUPO_INTEGRACION} AND i.activa AND o.tipo = 'privada') >= 1; END $$;`],
  // 2 · Perfil «capacitación»: asigna o cambia la persona instructora y confirma el grupo; cotejo ya no
  ['Capacitación: los perfiles que asignan instructor y confirman son capacitación y administración (parámetro editable)', 'ok', null, `DO $$ BEGIN
     ASSERT (SELECT valor FROM apd.parametro WHERE clave = 'perfiles_asignan_instructor') = 'capacitacion,administracion'; END $$;`],
  ['Capacitación: quien arma los grupos (cotejo) crea el grupo sin persona instructora; con ella se rechaza', { codigo: 'instructor_sin_permiso' }, null, `
     ${PERFIL('revision_cotejo')}
     INSERT INTO apd.grupo (tipo_acreditacion, modalidad, integracion, instructor) VALUES ('dictaminador', 'nueva', 'combinado', 'instructor.ficticio');`],
  ['Capacitación: cotejo no asigna la persona instructora a un grupo', { codigo: 'instructor_sin_permiso' }, null, `
     ${PERFIL('revision_cotejo')}
     UPDATE apd.grupo SET instructor = 'instructor.ficticio' WHERE id = ${GRUPO_INTEGRACION};`],
  ['Capacitación: un instructor tampoco se asigna un grupo', { codigo: 'grupos_sin_permiso' }, null, `
     ${PERFIL('instructor')}
     UPDATE apd.grupo SET instructor = 'instructor.ficticio' WHERE id = ${GRUPO_INTEGRACION};`],
  ['Capacitación: cotejo elige la semana, pero no confirma el grupo', { codigo: 'confirmacion_sin_permiso' }, '2026-12-15 10:00', `
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id)
     SELECT solicitud_id, ${GRUPO_INTEGRACION} FROM apd.bandeja_demanda WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva' ORDER BY folio LIMIT 1;
     ${PERFIL('revision_cotejo')}
     UPDATE apd.grupo SET fecha_inicio = '2026-12-28', hora_entrada = '09:00' WHERE id = ${GRUPO_INTEGRACION};
     ${PERFIL('capacitacion')}
     UPDATE apd.grupo SET instructor = 'instructor.ficticio' WHERE id = ${GRUPO_INTEGRACION};
     ${PERFIL('revision_cotejo')}
     UPDATE apd.grupo SET estado = 'confirmado' WHERE id = ${GRUPO_INTEGRACION};`],
  ['Capacitación: asigna la persona instructora y confirma el grupo; las dos cosas quedan en la bitácora a su nombre', 'ok', '2026-12-15 10:00', `
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id)
     SELECT solicitud_id, ${GRUPO_INTEGRACION} FROM apd.bandeja_demanda WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva' ORDER BY folio LIMIT 1;
     UPDATE apd.grupo SET fecha_inicio = '2026-12-28', hora_entrada = '09:00' WHERE id = ${GRUPO_INTEGRACION};
     ${PERFIL('capacitacion')} ${B0}
     UPDATE apd.grupo SET instructor = 'instructor2.ficticio' WHERE id = ${GRUPO_INTEGRACION};
     UPDATE apd.grupo SET estado = 'confirmado' WHERE id = ${GRUPO_INTEGRACION};
     ${MAS(2)}
     DO $$ BEGIN
       ASSERT (SELECT estado = 'confirmado' AND instructor = 'instructor2.ficticio' FROM apd.grupo WHERE id = ${GRUPO_INTEGRACION});
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'cambio_instructor' AND usuario = 'prueba.automatica' AND detalle = 'sin instructor → instructor2.ficticio');
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'estado' AND entidad = 'grupo' AND usuario = 'prueba.automatica' AND detalle LIKE 'en_integracion → confirmado%');
     END $$;`],
  ['Capacitación: la Dirección (administración), que ya podía hacerlo todo, también asigna y confirma', 'ok', '2026-12-15 10:00', `
     INSERT INTO apd.inscripcion (solicitud_id, grupo_id)
     SELECT solicitud_id, ${GRUPO_INTEGRACION} FROM apd.bandeja_demanda WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva' ORDER BY folio LIMIT 1;
     ${PERFIL('administracion')}
     UPDATE apd.grupo SET instructor = 'instructor.ficticio', fecha_inicio = '2026-12-28', hora_entrada = '09:00' WHERE id = ${GRUPO_INTEGRACION};
     UPDATE apd.grupo SET estado = 'confirmado' WHERE id = ${GRUPO_INTEGRACION};`],
  ['Capacitación: cotejo no cambia la persona instructora durante el curso', { codigo: 'instructor_sin_permiso' }, null, `
     ${PERFIL('revision_cotejo')}
     UPDATE apd.grupo SET instructor = 'instructor.suplente' WHERE id = ${GRUPO_EN_CURSO};`],
  ['Capacitación: en los ficticios, la persona instructora de cada grupo la asignó Capacitación', 'ok', null, `DO $$ BEGIN
     ASSERT NOT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'cambio_instructor' AND usuario <> 'capacitacion.ficticia');
     ASSERT (SELECT count(*) FROM apd.bitacora WHERE accion = 'cambio_instructor') >= 3; END $$;`, 'postgres'],
  // 3 · Máximo dos oportunidades para corregir (parámetro oportunidades_correccion)
  ['Oportunidades: el parámetro oportunidades_correccion es 2, se edita y su cambio queda en la bitácora', 'ok', null, `
     DO $$ BEGIN ASSERT (SELECT valor FROM apd.parametro WHERE clave = 'oportunidades_correccion') = '2'; END $$;
     ${B0}
     ${CAMBIA('oportunidades_correccion', '3')}
     ${MAS(1, 'cambio_parametro')}`],
  ['Oportunidades: cada revisión en línea con observaciones cuenta una (ficticios: 1, 2 y 2 antes de la tercera revisión)', 'ok', null, `DO $$ BEGIN
     ASSERT (SELECT apd.correcciones_usadas(id) FROM apd.solicitud WHERE estado = 'con_observaciones' AND tipo_acreditacion = 'poda' ORDER BY folio LIMIT 1) = 1;
     ASSERT EXISTS (SELECT 1 FROM apd.solicitud WHERE estado = 'con_observaciones' AND apd.correcciones_usadas(id) = 2);
     ASSERT EXISTS (SELECT 1 FROM apd.solicitud WHERE estado = 'enviada' AND apd.correcciones_usadas(id) = 2); END $$;`],
  ['Oportunidades: con observaciones en la revisión de la segunda corrección, la solicitud se cierra con su motivo y queda en la bitácora', 'ok', '2026-12-09 12:00', `
     CREATE TEMP TABLE s AS SELECT id FROM apd.solicitud WHERE estado = 'enviada' AND apd.correcciones_usadas(id) = 2 ORDER BY folio LIMIT 1;
     UPDATE apd.documento SET estado = 'con_observacion', observacion = 'Sigue sin corregirse.', revisado_por = 'prueba.automatica'
      WHERE solicitud_id = (SELECT id FROM s) AND vigente AND estado = 'pendiente';
     INSERT INTO apd.revision (solicitud_id, resultado, observacion_general, revisor) VALUES ((SELECT id FROM s), 'con_observaciones', '', 'prueba.automatica');
     DO $$ BEGIN
       ASSERT (SELECT estado = 'concluida_sin_atender' AND motivo_cierre = 'Se agotaron las oportunidades de corrección' FROM apd.solicitud WHERE id = (SELECT id FROM s));
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE entidad_id = (SELECT id FROM s)::text AND accion = 'estado' AND detalle LIKE 'enviada → concluida_sin_atender%');
     END $$;`],
  ['Oportunidades: en esa misma revisión, si todo está bien, se valida', 'ok', '2026-12-09 12:00', `
     CREATE TEMP TABLE s AS SELECT id FROM apd.solicitud WHERE estado = 'enviada' AND apd.correcciones_usadas(id) = 2 ORDER BY folio LIMIT 1;
     ${LISTA_PARA_VALIDAR('(SELECT id FROM s)')}
     INSERT INTO apd.revision (solicitud_id, resultado, revisor) VALUES ((SELECT id FROM s), 'validada', 'prueba.automatica');
     DO $$ BEGIN ASSERT (SELECT estado FROM apd.solicitud WHERE id = (SELECT id FROM s)) = 'validada_en_linea'; END $$;`],
  ['Oportunidades: con 3 oportunidades (parámetro), la misma revisión regresa la solicitud con observaciones', 'ok', '2026-12-09 12:00', `
     ${CAMBIA('oportunidades_correccion', '3')}
     CREATE TEMP TABLE s AS SELECT id FROM apd.solicitud WHERE estado = 'enviada' AND apd.correcciones_usadas(id) = 2 ORDER BY folio LIMIT 1;
     UPDATE apd.documento SET estado = 'con_observacion', observacion = 'Sigue sin corregirse.', revisado_por = 'prueba.automatica'
      WHERE solicitud_id = (SELECT id FROM s) AND vigente AND estado = 'pendiente';
     INSERT INTO apd.revision (solicitud_id, resultado, observacion_general, revisor) VALUES ((SELECT id FROM s), 'con_observaciones', '', 'prueba.automatica');
     DO $$ BEGIN ASSERT (SELECT estado FROM apd.solicitud WHERE id = (SELECT id FROM s)) = 'con_observaciones'; END $$;`],
  ['Oportunidades: la base no deja cerrar a mano una solicitud enviada como concluida sin atender', { codigo: 'transicion_invalida' }, null, `
     UPDATE apd.solicitud SET estado = 'concluida_sin_atender', motivo_cierre = 'Se agotaron las oportunidades de corrección' WHERE id = ${PODA_ENVIADA};`],
  ['Oportunidades: el cotejo que regresa la solicitud con observaciones no cuenta como oportunidad', 'ok', DIA_CITA, `
     CREATE TEMP TABLE s AS SELECT ${CITA_SOL} AS id, apd.correcciones_usadas(${CITA_SOL}) AS n;
     UPDATE apd.documento SET estado = 'con_observacion', observacion = 'El comprobante de domicilio original no coincide con el cargado.', revisado_por = 'prueba.automatica'
      WHERE solicitud_id = (SELECT id FROM s) AND requisito = 'comprobante_domicilio' AND vigente;
     UPDATE apd.cita SET resultado = 'con_observaciones', observacion = 'Comprobante de domicilio: no coincide.' WHERE solicitud_id = (SELECT id FROM s) AND resultado = 'pendiente';
     DO $$ BEGIN
       ASSERT (SELECT estado FROM apd.solicitud WHERE id = (SELECT id FROM s)) = 'con_observaciones';
       ASSERT apd.correcciones_usadas((SELECT id FROM s)) = (SELECT n FROM s);
     END $$;`],
  ['Oportunidades: la persona de una solicitud cerrada así inicia otra de inmediato (ninguna regla de «una solicitud activa» lo impide)', 'ok', '2026-12-09 12:00', `
     CREATE TEMP TABLE p AS SELECT solicitante_id AS id, (SELECT correo FROM apd.solicitante WHERE id = solicitante_id) AS correo
       FROM apd.solicitud WHERE motivo_cierre = 'Se agotaron las oportunidades de corrección' AND estado = 'concluida_sin_atender' LIMIT 1;
     SELECT set_config('apd.usuario', (SELECT correo FROM p), true), set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', (SELECT id::text FROM p), true);
     INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad, nivel_estudios) VALUES ((SELECT id FROM p), 'poda', 'nueva', 'secundaria');
     DO $$ BEGIN ASSERT (SELECT count(*) FROM apd.solicitud WHERE solicitante_id = (SELECT id FROM p) AND estado = 'borrador') = 1; END $$;`],
  // ── Catálogos de empresas y carreras (pantalla «Catálogos», decisión de Liber del 15/12/2026) ──
  ['Catálogos: un perfil que no es de administración no corrige un nombre', { codigo: 'catalogo_sin_permiso' }, null, `
     ${PERFIL('revision_cotejo')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.carrera SET nombre = 'Biologia General' WHERE nombre = 'Biología';`],
  ['Catálogos: sin motivo no se corrige un nombre', { codigo: 'catalogo_sin_motivo' }, null, `
     ${PERFIL('administracion')}
     UPDATE apd.carrera SET nombre = 'Biología General' WHERE nombre = 'Biología';`],
  ['Catálogos: un nombre corregido no puede ser el de otra (se juntan)', { codigo: 'catalogo_nombre_en_uso' }, null, `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.carrera SET nombre = 'agronomia' WHERE nombre = 'Biología';`],
  ['Catálogos: corregir un nombre deja el anterior como alias; quien lo vuelve a escribir llega a la corregida, sin duplicar', 'ok', '2026-12-09 10:00', `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Ortografía', true);
     UPDATE apd.carrera SET nombre = 'Ingeniería en Ambiental' WHERE nombre = 'Ingeniería Ambiental';
     DO $$ BEGIN
       ASSERT (SELECT nombre_normalizado = 'ingenieria en ambiental' FROM apd.carrera WHERE nombre = 'Ingeniería en Ambiental');
       ASSERT (apd.carrera_de('ingenieria  AMBIENTAL')).nombre = 'Ingeniería en Ambiental';
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'corregir_nombre' AND entidad = 'carrera' AND detalle LIKE 'Ingeniería Ambiental → Ingeniería en Ambiental. Motivo: Ortografía');
     END $$;
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', ((SELECT solicitante_id FROM apd.solicitud WHERE id = ${BORRADOR} LIMIT 1))::text, true);
     UPDATE apd.solicitud SET nivel_estudios = 'licenciatura', carrera = 'Ingenieria Ambiental' WHERE id = ${BORRADOR};
     DO $$ BEGIN ASSERT (SELECT carrera_id = (SELECT id FROM apd.carrera WHERE nombre = 'Ingeniería en Ambiental') FROM apd.solicitud WHERE id = ${BORRADOR});
       ASSERT (SELECT count(*) FROM apd.carrera WHERE nombre_normalizado LIKE 'ingenieria%ambiental') = 1; END $$;`],
  ['Catálogos: juntar una carrera con otra la saca de la lista y su nombre lleva a la que queda, con su clasificación', 'ok', '2026-12-09 10:00', `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Es la misma carrera', true);
     UPDATE apd.carrera SET fusionada_en = (SELECT id FROM apd.carrera WHERE nombre = 'Agronomía') WHERE nombre = 'Ingeniería Agrónoma';
     DO $$ BEGIN
       ASSERT (SELECT NOT activa FROM apd.carrera WHERE nombre = 'Ingeniería Agrónoma');
       ASSERT (apd.carrera_de('Ingenieria Agronoma')).nombre = 'Agronomía';
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'juntar' AND entidad = 'carrera' AND detalle LIKE 'Ingeniería Agrónoma → Agronomía. Motivo: Es la misma carrera');
     END $$;`],
  ['Catálogos: una ya juntada no se vuelve a cambiar (los cambios van en la que quedó)', { codigo: 'catalogo_ya_juntada' }, null, `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.carrera SET fusionada_en = (SELECT id FROM apd.carrera WHERE nombre = 'Agronomía') WHERE nombre = 'Ingeniería Agrónoma';
     UPDATE apd.carrera SET activa = true, fusionada_en = NULL WHERE nombre = 'Ingeniería Agrónoma';`],
  ['Catálogos: no se junta y corrige el nombre a la vez', { codigo: 'catalogo_juntar_y_corregir' }, null, `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.carrera SET nombre = 'Otra cosa', fusionada_en = (SELECT id FROM apd.carrera WHERE nombre = 'Agronomía') WHERE nombre = 'Ingeniería Agrónoma';`],
  ['Catálogos: no se junta con una oculta', { codigo: 'catalogo_destino_no_valido' }, null, `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.carrera SET activa = false WHERE nombre = 'Agronomía';
     UPDATE apd.carrera SET fusionada_en = (SELECT id FROM apd.carrera WHERE nombre = 'Agronomía') WHERE nombre = 'Ingeniería Agrónoma';`],
  ['Catálogos: ocultar una empresa queda en la bitácora; juntarla con otra empresa también', 'ok', '2026-12-09 10:00', `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Depuración', true);
     UPDATE apd.organizacion SET activa = false WHERE nombre = 'Jardines Ejemplo del Norte, S.A. de C.V.';
     UPDATE apd.organizacion SET activa = true WHERE nombre = 'Jardines Ejemplo del Norte, S.A. de C.V.';
     UPDATE apd.organizacion SET fusionada_en = (SELECT id FROM apd.organizacion WHERE nombre LIKE 'Podas y Paisajes Muestra%')
      WHERE nombre = 'Jardines Ejemplo del Norte, S.A. de C.V.';
     DO $$ BEGIN
       ASSERT (SELECT count(*) FROM apd.bitacora WHERE entidad = 'organizacion' AND accion IN ('ocultar', 'mostrar', 'juntar')) = 3;
       ASSERT (apd.organizacion_de('jardines ejemplo del norte sa de cv')).nombre LIKE 'Podas y Paisajes Muestra%';
     END $$;`],
  ['Catálogos: la cuenta del servicio no escribe los nombres anteriores directamente', { sqlstate: '42501' }, null, `
     INSERT INTO apd.catalogo_alias (catalogo, nombre_normalizado, destino_id) VALUES ('carrera', 'x', gen_random_uuid());`],
  // ── Sin registro asistido (decisión de Liber del 26/10/2026): toda cuenta tiene correo y contraseña ──
  ['Sin registro asistido: una cuenta activa sin contraseña se rechaza (solicitante_contrasena_ck)', { sqlstate: '23514' }, '2026-12-09 10:00', `
     ${COMO('solicitante', 'persona@ejemplo.local')}
     INSERT INTO apd.solicitante (curp, nombre, primer_apellido, correo, telefono)
     VALUES ('${CURP_NUEVA}', 'Caso', 'Supuesto', 'caso-sin-contrasena@ejemplo.local', '0000000098');`],
  ['Sin registro asistido: una cuenta sin correo se rechaza (el correo es obligatorio)', { sqlstate: '23502' }, '2026-12-09 10:00', `
     ${COMO('solicitante', 'persona@ejemplo.local')}
     INSERT INTO apd.solicitante (curp, nombre, primer_apellido, correo, telefono, contrasena_hash)
     VALUES ('${CURP_NUEVA}', 'Caso', 'Supuesto', NULL, '0000000098', 'x');`],
  // ── Permisos por perfil (24/12/2026): cada regla nombra a quién sí puede ──
  ...['revision_cotejo', 'capacitacion', 'directivo', 'facturacion', 'consulta', ''].map((p) => [`El costo de un curso no lo cambia «${p || 'sin perfil'}»`, { codigo: 'monto_de_personal' }, null, `
     ${PERFIL(p)} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.curso SET pago_monto = 1, pago_fundamento = 'Gaceta de prueba' WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva';`]),
  ['El costo de un curso pide motivo', { codigo: 'monto_sin_motivo' }, null, `
     ${PERFIL('administracion')}
     UPDATE apd.curso SET pago_monto = 1, pago_fundamento = 'Gaceta de prueba' WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva';`],
  ['La cuota de reposición sólo la cambia la administración', { codigo: 'cuota_de_personal' }, null, `
     ${PERFIL('facturacion')} SELECT set_config('apd.motivo', 'Prueba', true);
     UPDATE apd.cuota SET monto = 1 WHERE clave = 'reposicion_credencial';`],
  ['La cuota de reposición pide motivo', { codigo: 'monto_sin_motivo' }, null, `
     ${PERFIL('administracion')}
     UPDATE apd.cuota SET monto = 1 WHERE clave = 'reposicion_credencial';`],
  ...[['revision_cotejo'], ['capacitacion'], ['directivo'], ['facturacion'], ['consulta'], [''], ['instructor', 'otra.instructora']].map(([p, u]) => [`Una calificación no la registra «${p || 'sin perfil'}»${u ? ' de otro grupo' : ''}`, { codigo: 'examen_sin_permiso' }, '2026-12-11 10:00', `
     ${ASISTE21}
     SELECT set_config('apd.usuario', '${u || 'prueba.automatica'}', true); ${PERFIL(p)}
     INSERT INTO apd.examen (inscripcion_id, presentado_en, calificacion, capturado_por) VALUES (${INS21}, '2026-12-11', 9, 'x');`]),
  ['La persona instructora del grupo registra la calificación, y el origen lo pone la base', 'ok', '2026-12-11 10:00', `
     ${ASISTE21}
     SELECT set_config('apd.usuario', (SELECT instructor FROM apd.grupo WHERE id = ${GRUPO_EN_CURSO}), true); ${PERFIL('instructor')}
     INSERT INTO apd.examen (inscripcion_id, presentado_en, calificacion, capturado_por, origen) VALUES (${INS21}, '2026-12-11', 9, 'x', 'examen_web');
     DO $$ BEGIN ASSERT (SELECT origen = 'captura' AND capturado_por = apd.contexto('usuario') FROM apd.examen WHERE calificacion = 9 AND presentado_en = '2026-12-11'); END $$;`],
  ['La calificación del examen en línea queda con su origen', 'ok', '2026-12-11 10:00', `
     ${ASISTE21}
     ${CALIFICA_SISTEMA}
     INSERT INTO apd.examen (inscripcion_id, presentado_en, calificacion, capturado_por) VALUES (${INS21}, '2026-12-11', 9, 'x');
     DO $$ BEGIN ASSERT (SELECT origen = 'examen_web' FROM apd.examen WHERE calificacion = 9 AND presentado_en = '2026-12-11'); END $$;`],
  ...['capacitacion', 'instructor', 'facturacion', 'emision', 'consulta', ''].flatMap((p) => [
    [`Un grupo no lo cancela «${p || 'sin perfil'}»`, { codigo: 'grupos_sin_permiso' }, '2026-12-09 10:00', `
     ${PERFIL(p)}
     UPDATE apd.grupo SET estado = 'cancelado', motivo_cancelacion = 'Prueba' WHERE id = ${GRUPO_INTEGRACION};`],
    [`A una persona no la da de baja de su grupo «${p || 'sin perfil'}»`, { codigo: 'grupos_sin_permiso' }, '2026-12-09 10:00', `
     ${PERFIL(p)}
     UPDATE apd.inscripcion SET activa = false, motivo_baja = 'Prueba' WHERE grupo_id = ${GRUPO_INTEGRACION} AND activa;`]
  ]),
  ['Un grupo no lo cambia la persona solicitante', { codigo: 'grupos_sin_permiso' }, '2026-12-09 10:00', `
     ${COMO('solicitante', 'persona@ejemplo.local')}
     UPDATE apd.grupo SET estado = 'cancelado', motivo_cancelacion = 'Prueba' WHERE id = ${GRUPO_INTEGRACION};`],
  ...['revision_cotejo', 'capacitacion', 'administracion'].flatMap((p) => [
    [`Un grupo no lo inicia «${p}»`, { codigo: 'avance_de_sistema' }, '2026-12-14 10:00', `
     ${PERFIL(p)}
     UPDATE apd.grupo SET estado = 'en_curso' WHERE id = ${GRUPO_INTEGRACION};`],
    [`Un grupo no lo concluye «${p}»`, { codigo: 'avance_de_sistema' }, '2026-12-14 10:00', `
     ${PERFIL(p)}
     UPDATE apd.grupo SET estado = 'concluido' WHERE id = ${GRUPO_EN_CURSO};`]
  ]),
  ['El sistema inicia y cierra grupos, pero no los cancela', { codigo: 'grupos_sin_permiso' }, '2026-12-09 10:00', `
     ${COMO('sistema', 'tarea-diaria')} ${PERFIL('')}
     UPDATE apd.grupo SET estado = 'cancelado', motivo_cancelacion = 'Prueba' WHERE id = ${GRUPO_INTEGRACION};`],
  ['Un grupo lo cancela quien los arma', 'ok', '2026-12-09 10:00', `
     CREATE TEMP TABLE g AS SELECT ${GRUPO_INTEGRACION} AS id;
     UPDATE apd.grupo SET estado = 'cancelado', motivo_cancelacion = 'Prueba' WHERE id = (SELECT id FROM g);
     DO $$ BEGIN ASSERT NOT EXISTS (SELECT 1 FROM apd.inscripcion WHERE grupo_id = (SELECT id FROM g) AND activa); END $$;`],
  ...['capacitacion', 'instructor', 'facturacion', 'emision', 'consulta', ''].map((p) => [`Una solicitud no la cancela «${p || 'sin perfil'}»`, { codigo: 'cancelar_sin_permiso' }, null, `
     ${PERFIL(p)}
     UPDATE apd.solicitud SET estado = 'cancelada', motivo_cierre = 'Prueba' WHERE id = ${ENVIADA};`]),
  ...['revision_cotejo', 'directivo', 'administracion', 'capacitacion', 'instructor', 'facturacion', 'emision', 'consulta', ''].flatMap((p) =>
    ['validada_en_linea', 'con_observaciones'].map((e) => [`Una solicitud «${e}» no la da por concluida sin atender «${p || 'sin perfil'}»`, { codigo: 'cierre_de_sistema' }, null, `
     ${PERFIL(p)}
     UPDATE apd.solicitud SET estado = 'concluida_sin_atender', motivo_cierre = 'Prueba' WHERE id = (SELECT id FROM apd.solicitud WHERE estado = '${e}' ORDER BY folio LIMIT 1);`])),
  ['La persona no da por concluida sin atender su solicitud: la cancela', { codigo: 'cierre_de_sistema' }, null, `
     CREATE TEMP TABLE s AS SELECT id, solicitante_id FROM apd.solicitud WHERE estado = 'validada_en_linea' ORDER BY folio LIMIT 1;
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', (SELECT solicitante_id::text FROM s), true);
     UPDATE apd.solicitud SET estado = 'concluida_sin_atender', motivo_cierre = 'Prueba' WHERE id = (SELECT id FROM s);`],
  ...['directivo', 'administracion'].map((p) => [`Una solicitud la cancela «${p}» y su grupo se actualiza solo`, 'ok', '2026-12-09 10:00', `
     ${PERFIL(p)}
     CREATE TEMP TABLE i AS SELECT id, solicitud_id FROM apd.inscripcion WHERE grupo_id = ${GRUPO_INTEGRACION} AND activa LIMIT 1;
     UPDATE apd.solicitud SET estado = 'cancelada', motivo_cierre = 'Prueba' WHERE id = (SELECT solicitud_id FROM i);
     DO $$ BEGIN ASSERT (SELECT NOT activa FROM apd.inscripcion WHERE id = (SELECT id FROM i)); END $$;`]),
  ['Una persona inicia hasta 5 solicitudes en un día; la sexta espera al día siguiente', { codigo: 'solicitudes_del_dia' }, '2026-12-09 10:00', `
     ${SIN_FOTO}
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', '00000000-0000-4000-a000-000000000011', true);
     DO $$ BEGIN
       FOR k IN 1..5 LOOP
         UPDATE apd.solicitud SET estado = 'cancelada', motivo_cierre = 'Cancelada por la persona: Otro motivo.' WHERE solicitante_id = '00000000-0000-4000-a000-000000000011' AND estado = 'borrador';
         INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad) VALUES ('00000000-0000-4000-a000-000000000011', 'poda', 'nueva');
       END LOOP; END $$;`],
  ['Los folios van completos aunque pasen del largo previsto', 'ok', null, `
     DO $$ BEGIN
       ASSERT apd.con_ceros(7, 5) = '00007' AND apd.con_ceros(99999, 5) = '99999' AND apd.con_ceros(100000, 5) = '100000';
       ASSERT apd.con_ceros(10000, 4) = '10000' AND apd.con_ceros(1000, 3) = '1000'; END $$;`],
  ['La solicitud 100,000 del año recibe su folio completo, y la acreditación 10,000 cabe en su número', 'ok', '2026-12-09 10:00', `
     UPDATE apd.folio_contador SET ultimo = 99999 WHERE serie = 'S' AND anio = 2026;
     SELECT set_config('apd.usuario_tipo', 'personal', true);
     ${SIN_FOTO}
     DO $$ BEGIN
       ASSERT (SELECT folio FROM apd.solicitud WHERE id = '00000000-0000-4000-a000-000000000012') = 'APD-S-2026-100000';
       ASSERT (SELECT pg_get_constraintdef(oid) LIKE '%{4,}%' FROM pg_constraint WHERE conname = 'acreditacion_numero_serie_ck'); END $$;`, 'postgres'],
  ['Las funciones que corren con los permisos de quien instala no son de todos, y la cuenta del servicio sólo llama las que usan sus reglas', 'ok', null, `DO $$ BEGIN
     ASSERT NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.pronamespace = 'apd'::regnamespace AND p.prosecdef
                         AND EXISTS (SELECT 1 FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a WHERE a.grantee = 0));
     ASSERT (SELECT array_agg(p.proname::text ORDER BY p.proname) FROM pg_proc p WHERE p.pronamespace = 'apd'::regnamespace AND p.prosecdef
              AND has_function_privilege('apd_api', p.oid, 'EXECUTE')) = ARRAY['anotar_correccion', 'factura_retirar', 'reabrir_aplicar', 'registrar']; END $$;`],
  ['La cuenta del servicio no pone una de esas reglas en una tabla suya', { sqlstate: '42501' }, null, `
     CREATE TEMP TABLE ajena (estado text, solicitante_id uuid);
     CREATE TRIGGER t AFTER UPDATE ON ajena FOR EACH ROW EXECUTE FUNCTION apd.solicitud_expediente();`],
  ...['solicitud_expediente', 'solicitud_alta', 'acreditacion_alta', 'grupo_alta', 'catalogo_cambiado', 'falla_sistema_amplia'].map((f) => [`«${f}» sólo corre en su tabla`, { codigo: 'disparador_ajeno' }, null, `
     CREATE TEMP TABLE ajena (estado text);
     CREATE TRIGGER t BEFORE INSERT ON ajena FOR EACH ROW EXECUTE FUNCTION apd.${f}();
     INSERT INTO ajena VALUES ('x');`, 'postgres']),
  ['Sin registro asistido: la base ya no tiene sus columnas, la tabla de avisos por teléfono, sus funciones ni su parámetro', 'ok', null, `DO $$ BEGIN
     ASSERT NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'apd'
                         AND ((table_name = 'solicitante' AND column_name IN ('registro_asistido_por', 'registro_asistido_en', 'activada_en'))
                           OR (table_name = 'solicitud' AND column_name = 'capturada_por')));
     ASSERT to_regclass('apd.aviso_telefono') IS NULL AND to_regclass('apd.avisos_telefono_pendientes') IS NULL;
     ASSERT NOT EXISTS (SELECT 1 FROM pg_proc WHERE pronamespace = 'apd'::regnamespace
                         AND proname IN ('avisar_por_telefono', 'es_asistida', 'asistida_sin_activar', 'comprobar_lectura', 'comprobar_perfil_asistido'));
     ASSERT NOT EXISTS (SELECT 1 FROM apd.parametro WHERE clave = 'perfiles_registro_asistido');
     ASSERT NOT EXISTS (SELECT 1 FROM apd.fotografia WHERE origen NOT IN ('en_linea', 'cotejo')); END $$;`],

  // ── Quién atiende en el Vivero: citas, entrega y reposición (perfiles_atienden, 26/12/2026) ──
  ...['capacitacion', 'directivo', 'instructor', 'facturacion', 'emision', 'consulta', ''].flatMap((p) => {
    const quien = p || 'sin perfil';
    return [
      ...['acta_aceptada', 'con_observaciones', 'cancelada'].map((e) => [`Una reposición no la pasa a «${e}» «${quien}»`, { codigo: 'reposicion_solo_consulta' }, '2026-12-09 12:00', `
     ${PERFIL(p)}
     UPDATE apd.reposicion SET estado = '${e}', observacion = 'Prueba automática' WHERE acreditacion_id = ${REPOS('solicitada')};`]),
      [`Una credencial repuesta no la entrega «${quien}»`, { codigo: 'reposicion_solo_consulta' }, '2026-12-09 12:00', `
     ${FACTURA_REPOS()}
     ${PERFIL(p)}
     ${REPONE()}`],
      [`La fotografía de la credencial no la carga «${quien}»`, { codigo: 'carga_de_personal' }, null, `
     CREATE TEMP TABLE a AS SELECT solicitud_id FROM apd.acreditacion WHERE ${POR_ENTREGAR} LIMIT 1;
     ${PERFIL(p)}
     ${FOTO_DOC('(SELECT solicitud_id FROM a)')}`],
      [`El comprobante de recepción no lo carga «${quien}»`, { codigo: 'carga_de_personal' }, null, `
     CREATE TEMP TABLE a AS SELECT solicitud_id FROM apd.acreditacion WHERE ${POR_ENTREGAR} LIMIT 1;
     ${PERFIL(p)}
     ${DOC_PEQUENO('(SELECT solicitud_id FROM a)', 'acuse_entrega')}`],
      [`La entrega de una credencial no la registra «${quien}»`, { codigo: 'carga_de_personal' }, null, `
     ${LISTA_PARA_ENTREGAR}
     ${PERFIL(p)}
     UPDATE apd.acreditacion SET entregada_en = apd.hoy() WHERE id = (SELECT id FROM a);`]
    ];
  }),
  ...[['revision_cotejo', 'ok'], ['administracion', 'ok'], ...['capacitacion', 'directivo', 'instructor', 'facturacion', 'emision', 'consulta', ''].map((p) => [p, { codigo: 'carga_de_personal' }])].map(([p, espera]) =>
    [`La constancia de la cita ${espera === 'ok' ? 'la' : 'no la'} carga «${p || 'sin perfil'}»`, espera, null, `
     ${PUBLICO_EN_CITA}
     ${CORRIGE('revision_cotejo', 'cita')}
     UPDATE apd.solicitud SET factura_con_datos = true WHERE id = (SELECT id FROM s);
     ${PERFIL(p)}
     ${CONSTANCIA_EN_CITA}`, 'admin']),
  ...['solicitante', 'sistema', 'migracion', ''].map((tipo) => [`La entrega de una credencial no la registra una sesión «${tipo || 'sin tipo'}»`, { codigo: 'carga_de_personal' }, null, `
     ${LISTA_PARA_ENTREGAR}
     SELECT set_config('apd.usuario_tipo', '${tipo}', true);
     UPDATE apd.acreditacion SET entregada_en = apd.hoy() WHERE id = (SELECT id FROM a);`]),
  ['La entrega de una credencial pide la cuenta de quien la registra', { codigo: 'carga_de_personal' }, null, `
     ${LISTA_PARA_ENTREGAR}
     SELECT set_config('apd.usuario', '', true);
     UPDATE apd.acreditacion SET entregada_en = apd.hoy() WHERE id = (SELECT id FROM a);`],
  ['Una reposición no la cancela una sesión sin tipo', { codigo: 'contexto_invalido' }, '2026-12-09 12:00', `
     SELECT set_config('apd.usuario_tipo', '', true);
     UPDATE apd.reposicion SET estado = 'cancelada', observacion = 'Prueba automática' WHERE acreditacion_id = ${REPOS('solicitada')};`],
  ...['revision_cotejo', 'administracion'].flatMap((p) => [
    [`La credencial la entrega «${p}», con su fotografía y su comprobante`, 'ok', null, `
     ${PERFIL(p)}
     ${ENTREGADA}
     DO $$ BEGIN ASSERT (SELECT entregada_en = apd.hoy() FROM apd.acreditacion WHERE id = (SELECT id FROM a)); END $$;`],
    [`La reposición la atiende «${p}»: acepta el acta y entrega la credencial repuesta`, 'ok', '2026-12-09 12:00', `
     ${PERFIL(p)}
     UPDATE apd.reposicion SET estado = 'acta_aceptada' WHERE acreditacion_id = ${REPOS('solicitada')};
     ${FACTURA_REPOS()}
     ${REPONE(`id = (SELECT id FROM apd.reposicion WHERE estado = 'acta_aceptada' ORDER BY solicitada_en LIMIT 1)`)}`]
  ]),
  ...['revision_cotejo', 'administracion', 'consulta', ''].map((p) => [`La fotografía y el comprobante de una credencial entregada no los quita «${p || 'sin perfil'}»`, { codigo: 'documento_inmutable' }, null, `
     ${ENTREGADA}
     ${PERFIL(p)}
     UPDATE apd.documento SET vigente = false WHERE solicitud_id = (SELECT solicitud_id FROM a) AND requisito IN ('foto_credencial', 'acuse_entrega') AND vigente;`]),
  ['Al cancelar la acreditación, la Dirección cancela también su reposición abierta', 'ok', '2026-12-09 12:00', `
     CREATE TEMP TABLE r AS SELECT id, acreditacion_id FROM apd.reposicion WHERE estado = 'solicitada' ORDER BY solicitada_en LIMIT 1;
     ${PERFIL('directivo')}
     UPDATE apd.acreditacion SET cancelacion_motivo = 'Prueba de cancelación', cancelacion_fundamento = 'Prueba' WHERE id = (SELECT acreditacion_id FROM r);
     DO $$ BEGIN ASSERT (SELECT estado = 'cancelada' FROM apd.reposicion WHERE id = (SELECT id FROM r)); END $$;`],

  // ── La asistencia, sólo de quien lleva el grupo (26/12/2026) ──
  ...[['revision_cotejo'], ['capacitacion'], ['directivo'], ['facturacion'], ['consulta'], [''], ['instructor', 'otra.instructora']].flatMap(([p, u]) => {
    const quien = `«${p || 'sin perfil'}»${u ? ' de otro grupo' : ''}`;
    const entra = `SELECT set_config('apd.usuario', '${u || 'prueba.automatica'}', true); ${PERFIL(p)}`;
    return [
      [`La asistencia no la captura ${quien}`, { codigo: 'captura_de_personal' }, '2026-12-09 10:00', `
     ${entra}
     INSERT INTO apd.asistencia (inscripcion_id, dia, asistio, capturada_por) VALUES (${INS21}, 3, true, 'x');`],
      [`La asistencia no la corrige ${quien}`, { codigo: 'captura_de_personal' }, '2026-12-09 10:00', `
     ${entra}
     UPDATE apd.asistencia SET asistio = false WHERE dia = 1 AND inscripcion_id = ${INS21};`],
      [`El pase de lista no lo deshace ${quien}`, { codigo: 'captura_de_personal' }, '2026-12-11 10:00', `
     ${ASISTE21}
     ${entra}
     DELETE FROM apd.asistencia WHERE dia = 5 AND inscripcion_id = ${INS21};`]
    ];
  }),
  ['La persona instructora del grupo captura, corrige y deshace el pase de lista, a su nombre', 'ok', '2026-12-11 10:00', `
     SELECT set_config('apd.usuario', (SELECT instructor FROM apd.grupo WHERE id = ${GRUPO_EN_CURSO}), true); ${PERFIL('instructor')}
     INSERT INTO apd.asistencia (inscripcion_id, dia, asistio, capturada_por) VALUES (${INS21}, 5, true, 'x');
     UPDATE apd.asistencia SET asistio = false WHERE dia = 5 AND inscripcion_id = ${INS21};
     DO $$ BEGIN ASSERT (SELECT capturada_por = apd.contexto('usuario') AND NOT asistio FROM apd.asistencia WHERE dia = 5 AND inscripcion_id = ${INS21}); END $$;
     DELETE FROM apd.asistencia WHERE dia = 5 AND inscripcion_id = ${INS21};
     DO $$ BEGIN ASSERT NOT EXISTS (SELECT 1 FROM apd.asistencia WHERE dia = 5 AND inscripcion_id = ${INS21}); END $$;`],

  // ── Revisión, cita y emisión, solo de quien atiende los trámites (perfiles_atienden, 26/12/2026) ──
  ...[...['capacitacion', 'directivo', 'instructor', 'facturacion', 'emision', 'consulta', ''].map((p) => [`«${p || 'sin perfil'}»`, PERFIL(p)]),
    ...['solicitante', 'sistema', 'migracion', ''].map((t) => [`una sesión «${t || 'sin tipo'}»`, `SELECT set_config('apd.usuario_tipo', '${t}', true);`]),
    ['una sesión sin cuenta', `SELECT set_config('apd.usuario', '', true);`]
  ].flatMap(([quien, entra]) => [
    ...['validada', 'con_observaciones', 'rechazada'].map((r) => [`La revisión «${r}» no la registra ${quien}`, { codigo: 'captura_de_personal' }, null, `
     ${entra}
     INSERT INTO apd.revision (solicitud_id, resultado, observacion_general, revisor) VALUES (${PODA_ENVIADA}, '${r}', 'Prueba automática', 'otra.cuenta');`]),
    ...['aceptado', 'con_observacion'].map((e) => [`Un documento no lo pasa a «${e}» ${quien}`, { codigo: 'captura_de_personal' }, null, `
     ${entra}
     UPDATE apd.documento SET estado = '${e}', observacion = ${e === 'aceptado' ? 'NULL' : `'Prueba automática'`}, revisado_por = 'otra.cuenta'
      WHERE id = (SELECT id FROM apd.documento WHERE solicitud_id = ${PODA_ENVIADA} AND vigente AND estado = 'pendiente' LIMIT 1);`]),
    ...['atendida', 'no_se_presento', 'no_es_la_persona'].map((r) => [`Una cita no la pasa a «${r}» ${quien}`, { codigo: 'cita_de_personal' }, DIA_CITA, `
     ${entra}
     UPDATE apd.cita SET resultado = '${r}', observacion = 'Prueba automática' WHERE solicitud_id = ${CITA_SOL} AND resultado = 'pendiente';`]),
    ...['en_pausa', 'con_observaciones'].map((r) => [`Una cita con un documento marcado no la pasa a «${r}» ${quien}`, { codigo: 'cita_de_personal' }, DIA_CITA, `
     UPDATE apd.documento SET estado = 'con_observacion', observacion = 'Prueba automática', revisado_por = 'x'
      WHERE solicitud_id = ${CITA_SOL} AND requisito = 'comprobante_domicilio' AND vigente;
     ${entra}
     UPDATE apd.cita SET resultado = '${r}', observacion = 'Prueba automática' WHERE solicitud_id = ${CITA_SOL} AND resultado = 'pendiente';`]),
    [`La fotografía no la confirma ${quien}`, { codigo: quien.includes('solicitante') ? 'no_es_de_la_persona' : quien === 'una sesión sin cuenta' ? 'contexto_invalido' : 'foto_de_personal' }, null, `
     ${entra}
     UPDATE apd.fotografia SET estado = 'confirmada' WHERE solicitante_id = ${COTEJO_PERSONA} AND vigente;`],
    [`La acreditación no la emite ${quien}`, { codigo: 'captura_de_personal' }, '2026-12-11 10:00', `
     ${entra}
     ${EMITE_APROBADA}`]
  ]),
  ...['revision_cotejo', 'administracion'].flatMap((p) => [
    [`Los documentos y la revisión los registra «${p}», siempre a su nombre`, 'ok', null, `
     CREATE TEMP TABLE s AS SELECT ${PODA_ENVIADA} AS id;
     ${PERFIL(p)}
     UPDATE apd.documento SET estado = 'aceptado', revisado_por = 'otra.cuenta' WHERE solicitud_id = (SELECT id FROM s) AND vigente AND estado = 'pendiente';
     INSERT INTO apd.revision (solicitud_id, resultado, observacion_general, revisor) VALUES ((SELECT id FROM s), 'con_observaciones', 'Prueba automática', 'otra.cuenta');
     DO $$ BEGIN
       ASSERT NOT EXISTS (SELECT 1 FROM apd.documento WHERE solicitud_id = (SELECT id FROM s) AND vigente AND revisado_por = 'otra.cuenta');
       ASSERT EXISTS (SELECT 1 FROM apd.revision WHERE solicitud_id = (SELECT id FROM s) AND resultado = 'con_observaciones' AND revisor = 'prueba.automatica');
       ASSERT NOT EXISTS (SELECT 1 FROM apd.revision WHERE revisor = 'otra.cuenta');
     END $$;`],
    [`La inasistencia a la cita la registra «${p}»`, 'ok', DIA_CITA, `
     ${PERFIL(p)}
     ${NO_SE_PRESENTO}`],
    [`La acreditación la emite «${p}»`, 'ok', '2026-12-11 10:00', `
     ${PERFIL(p)}
     ${EMITE_APROBADA}
     DO $$ BEGIN ASSERT (SELECT count(*) FROM apd.acreditacion WHERE solicitud_id = (SELECT id FROM ap)) = 1; END $$;`]
  ]),
  ...[...['capacitacion', 'directivo', 'instructor', 'facturacion', 'emision', 'consulta', ''].map((p) => [`«${p || 'sin perfil'}»`, PERFIL(p)]),
    ['una sesión sin cuenta', `SELECT set_config('apd.usuario', '', true);`]
  ].map(([quien, entra]) => [`Una fotografía nueva no la carga ${quien}`, { codigo: 'foto_de_personal' }, null, `
     ${entra}
     ${FOTO(COTEJO_PERSONA)}`]),
  ...['revision_cotejo', 'administracion'].map((p) => [`Una fotografía nueva la carga «${p}» y queda confirmada a su nombre`, 'ok', null, `
     ${PERFIL(p)}
     ${FOTO(COTEJO_PERSONA)}
     DO $$ BEGIN ASSERT (SELECT estado = 'confirmada' AND confirmada_por = 'prueba.automatica' FROM apd.fotografia WHERE solicitante_id = ${COTEJO_PERSONA} AND vigente); END $$;`]),
  ['La tarea diaria cierra las pausas vencidas, con el documento marcado o ya vuelto a cargar', 'ok', '2026-12-15 10:30', `
     CREATE TEMP TABLE s AS SELECT ${CITA_SOL} AS id;
     ${PAUSA_DOC}
     SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', ((SELECT solicitante_id FROM apd.solicitud WHERE id = (SELECT id FROM s)))::text, true);
     ${DOC_PEQUENO('(SELECT id FROM s)', 'comprobante_domicilio')}
     SELECT set_config('apd.usuario_tipo', 'sistema', true), set_config('apd.usuario', 'tarea-diaria', true), set_config('apd.perfil', '', true);
     SELECT set_config('apd.ahora_simulado', '2026-12-16 08:00:00-06', true);
     DO $$ BEGIN
       ASSERT apd.cerrar_pausas_vencidas() >= 1;
       ASSERT (SELECT estado FROM apd.solicitud WHERE id = (SELECT id FROM s)) = 'con_observaciones';
       ASSERT (SELECT estado = 'con_observacion' AND revisado_por = 'tarea-diaria' FROM apd.documento
                WHERE solicitud_id = (SELECT id FROM s) AND requisito = 'comprobante_domicilio' AND vigente);
       ASSERT NOT EXISTS (SELECT 1 FROM apd.cita c WHERE apd.pausa_vencida(c));
     END $$;`],
  ['La tarea diaria no cierra una pausa del mismo día', { codigo: 'cita_de_personal' }, '2026-12-15 10:30', `
     ${PAUSA_DOC}
     SELECT set_config('apd.usuario_tipo', 'sistema', true), set_config('apd.usuario', 'tarea-diaria', true), set_config('apd.perfil', '', true);
     UPDATE apd.cita SET resultado = 'con_observaciones' WHERE solicitud_id = ${CITA_SOL} AND resultado = 'en_pausa';`],
  ['La tarea diaria no acepta un documento de una pausa vencida', { codigo: 'captura_de_personal' }, '2026-12-15 10:30', `
     ${PAUSA_DOC}
     SELECT set_config('apd.usuario_tipo', 'sistema', true), set_config('apd.usuario', 'tarea-diaria', true), set_config('apd.perfil', '', true);
     SELECT set_config('apd.ahora_simulado', '2026-12-16 08:00:00-06', true);
     UPDATE apd.documento SET estado = 'aceptado', observacion = NULL WHERE solicitud_id = ${CITA_SOL} AND requisito = 'comprobante_domicilio' AND vigente;`],

  // ── Reprogramar una cita y bloquear una cuenta, solo de quien le toca (26/12/2026) ──
  ...[...['capacitacion', 'instructor', 'facturacion', 'emision', 'consulta', ''].map((p) => [`«${p || 'sin perfil'}»`, PERFIL(p)]),
    ['una sesión «sistema»', `SELECT set_config('apd.usuario_tipo', 'sistema', true);`],
    ['una sesión sin cuenta', `SELECT set_config('apd.usuario', '', true);`]
  ].flatMap(([quien, entra]) => [
    [`Una cita no la reprograma ${quien}`, { codigo: quien === 'una sesión sin cuenta' ? 'contexto_invalido' : 'cita_de_personal' }, '2026-12-09 10:00', `
     ${entra} SELECT set_config('apd.motivo', 'Avisó que ese día no puede', true);
     UPDATE apd.solicitud SET cita_en = '2026-12-16 10:30-06' WHERE id = ${CITA_SOL};`],
    [`La cita de una solicitud en revisión no la asigna ${quien}`, { codigo: quien === 'una sesión sin cuenta' ? 'contexto_invalido' : 'cita_de_personal' }, '2026-12-09 10:00', `
     ${entra}
     UPDATE apd.solicitud SET cita_en = '2026-12-16 10:30-06' WHERE id = ${PODA_ENVIADA};`]
  ]),
  ...['revision_cotejo', 'directivo', 'administracion'].map((p) => [`La cita la reprograma «${p}», con motivo`, 'ok', '2026-12-09 10:00', `
     CREATE TEMP TABLE s AS SELECT ${CITA_SOL} AS id;
     ${PERFIL(p)} SELECT set_config('apd.motivo', 'Avisó que ese día no puede', true);
     UPDATE apd.solicitud SET cita_en = '2026-12-16 10:30-06' WHERE id = (SELECT id FROM s);
     DO $$ BEGIN ASSERT (SELECT count(*) FROM apd.cita WHERE solicitud_id = (SELECT id FROM s) AND resultado = 'reprogramada') = 1; END $$;`]),
  ...['revision_cotejo', 'capacitacion', 'directivo', 'instructor', 'facturacion', 'emision', 'consulta', 'administracion', ''].map((p) => [
    `Una cuenta no la bloquea por identidad, fuera de su cita, «${p || 'sin perfil'}»`, { codigo: 'bloqueo_de_personal' }, null, `
     ${PERFIL(p)}
     UPDATE apd.solicitante SET estado = 'bloqueada', bloqueo_motivo = 'identidad' WHERE id = ${ACTIVA};`]),
  ...['revision_cotejo', 'capacitacion', 'instructor', 'facturacion', 'emision', 'consulta', ''].flatMap((p) => [
    ...['bloqueada', 'inactiva'].map((e) => [`Una cuenta no la pasa a «${e}» «${p || 'sin perfil'}»`, { codigo: 'bloqueo_de_personal' }, null, `
     ${PERFIL(p)}
     UPDATE apd.solicitante SET estado = '${e}' WHERE id = ${ACTIVA};`]),
    [`La entrada de una cuenta no la bloquea a mano «${p || 'sin perfil'}»`, { codigo: 'bloqueo_de_personal' }, null, `
     ${PERFIL(p)}
     UPDATE apd.solicitante SET bloqueada_hasta = now() + interval '10 years' WHERE id = ${ACTIVA};`],
    [`Los intentos de entrada de una cuenta no los escribe «${p || 'sin perfil'}»`, { codigo: 'bloqueo_de_personal' }, null, `
     ${PERFIL(p)}
     UPDATE apd.solicitante SET intentos_fallidos = 50 WHERE id = ${ACTIVA};`],
    [`Un bloqueo por intentos no lo quita «${p || 'sin perfil'}»`, { codigo: 'bloqueo_de_personal' }, null, `
     CREATE TEMP TABLE c AS SELECT ${ACTIVA} AS id;
     ${COMO('sistema')}
     UPDATE apd.solicitante SET intentos_fallidos = 5 WHERE id = (SELECT id FROM c);
     ${COMO('personal')} ${PERFIL(p)}
     UPDATE apd.solicitante SET intentos_fallidos = 0, bloqueada_hasta = NULL WHERE id = (SELECT id FROM c);`]
  ]),
  ...['directivo', 'administracion'].map((p) => [`Un bloqueo por intentos lo quita «${p}»`, 'ok', null, `
     CREATE TEMP TABLE c AS SELECT ${ACTIVA} AS id;
     ${COMO('sistema')}
     UPDATE apd.solicitante SET intentos_fallidos = 5 WHERE id = (SELECT id FROM c);
     ${COMO('personal')} ${PERFIL(p)}
     UPDATE apd.solicitante SET intentos_fallidos = 0, bloqueada_hasta = NULL WHERE id = (SELECT id FROM c);
     DO $$ BEGIN ASSERT (SELECT bloqueada_hasta IS NULL FROM apd.solicitante WHERE id = (SELECT id FROM c)); END $$;`]),
  ...['', 'sistema'].map((tipo) => [`La entrada en línea cuenta los intentos, bloquea y vuelve a cero con una sesión «${tipo || 'sin tipo'}»`, 'ok', '2026-12-09 10:00', `
     SELECT set_config('apd.usuario', '', true), set_config('apd.usuario_tipo', '${tipo}', true), set_config('apd.perfil', '', true);
     CREATE TEMP TABLE c AS SELECT id, curp FROM apd.solicitante WHERE id = ${ACTIVA};
     ${INTENTOS5}
     DO $$ BEGIN ASSERT (SELECT bloqueada_hasta > apd.ahora() FROM apd.solicitante WHERE id = (SELECT id FROM c)); END $$;
     SELECT set_config('apd.ahora_simulado', '2026-12-09 10:16:00-06', true);
     DO $$ BEGIN
       ASSERT apd.acceso_correcto((SELECT curp FROM c));
       ASSERT (SELECT intentos_fallidos = 0 AND bloqueada_hasta IS NULL FROM apd.solicitante WHERE id = (SELECT id FROM c));
     END $$;`]),
  ...['revision_cotejo', 'administracion'].map((p) => [`Al registrar que no es la persona, «${p}» deja la cuenta bloqueada`, 'ok', DIA_CITA, `
     CREATE TEMP TABLE s AS SELECT id, solicitante_id FROM apd.solicitud WHERE id = ${CITA_SOL};
     ${PERFIL(p)}
     UPDATE apd.cita SET resultado = 'no_es_la_persona', observacion = 'La identificación es de otra persona.' WHERE solicitud_id = (SELECT id FROM s) AND resultado = 'pendiente';
     DO $$ BEGIN ASSERT (SELECT estado = 'bloqueada' AND bloqueo_motivo = 'identidad' FROM apd.solicitante WHERE id = (SELECT solicitante_id FROM s)); END $$;`]),

  // ── La contraseña, el teléfono y la sesión de una cuenta, solo de la propia persona (27/12/2026); el correo, además, con
  //    «Corregir un dato» (P242), con la identidad revisada ──
  ...['revision_cotejo', 'capacitacion', 'directivo', 'instructor', 'facturacion', 'emision', 'consulta', 'administracion', ''].flatMap((p) => [
    ...[['La contraseña', `contrasena_hash = 'x'`], ['El aviso de contraseña temporal', 'debe_cambiar_contrasena = true'],
      ...(['revision_cotejo', 'administracion'].includes(p) ? [] : [['El correo', `correo = 'otra.persona@ejemplo.local'`]]), ['El teléfono', `telefono = '0000000077'`]
    ].map(([dato, cambio]) => [`${dato} de una cuenta no se cambia desde el perfil «${p || 'sin perfil'}»`, { codigo: 'correccion_sin_permiso' }, null, `
     ${PERFIL(p)} SELECT set_config('apd.motivo', 'Lo pidió la persona en su cita', true), set_config('apd.pedida_en', 'cita', true);
     UPDATE apd.solicitante SET ${cambio} WHERE id = ${ACTIVA};`]),
    [`La sesión de una cuenta no la abre «${p || 'sin perfil'}»`, { codigo: 'correccion_sin_permiso' }, null, `
     ${PERFIL(p)}
     INSERT INTO apd.sesion_solicitante (solicitante_id, testigo_sha256, vence_en) VALUES (${ACTIVA}, repeat('a', 64), now() + interval '1 hour');`]
  ]),
  ...['revision_cotejo', 'capacitacion', 'directivo', 'instructor', 'facturacion', 'emision', 'consulta', 'administracion', ''].map((p) => [
    `Una cuenta nueva no la crea «${p || 'sin perfil'}»`, { codigo: 'correccion_sin_permiso' }, null, `
     ${PERFIL(p)}
     INSERT INTO apd.solicitante (curp, nombre, primer_apellido, correo, telefono, contrasena_hash)
     VALUES ('${CURP_NUEVA}', 'Caso', 'Supuesto', 'caso@ejemplo.local', '0000000098', 'x');`]),
  ['Pertenencia: la persona no abre una sesión a nombre de otra', { codigo: 'no_es_de_la_persona' }, null, `
     ${COMO('solicitante')} SELECT set_config('apd.solicitante_id', ${PERSONA_VIGENTE}::text, true);
     INSERT INTO apd.sesion_solicitante (solicitante_id, testigo_sha256, vence_en) VALUES (${COTEJO_PERSONA}, repeat('a', 64), now() + interval '1 hour');`],
  ['La persona abre una sesión de su cuenta', 'ok', null, `
     ${COMO('solicitante')} SELECT set_config('apd.solicitante_id', ${COTEJO_PERSONA}::text, true);
     INSERT INTO apd.sesion_solicitante (solicitante_id, testigo_sha256, vence_en) VALUES (${COTEJO_PERSONA}, repeat('a', 64), now() + interval '1 hour');`],
  ['Una sesión cerrada no la reabre el personal, pero sí puede cerrarla', { codigo: 'correccion_sin_permiso' }, null, `
     SELECT set_config('apd.usuario_tipo', '', true);
     INSERT INTO apd.sesion_solicitante (solicitante_id, testigo_sha256, vence_en) VALUES (${ACTIVA}, repeat('a', 64), now() + interval '1 hour');
     ${COMO('personal')}
     UPDATE apd.sesion_solicitante SET cerrada_en = now() WHERE testigo_sha256 = repeat('a', 64);
     DO $$ BEGIN ASSERT (SELECT cerrada_en IS NOT NULL FROM apd.sesion_solicitante WHERE testigo_sha256 = repeat('a', 64)); END $$;
     UPDATE apd.sesion_solicitante SET cerrada_en = NULL WHERE testigo_sha256 = repeat('a', 64);`],
  // ── El correo de quien ya no puede entrar a él (P242): atención de trámites o administración, con la persona presente ──
  ...['revision_cotejo', 'administracion'].flatMap((perfil) => ['cita', 'sede'].map((donde) => [
    `«${perfil}» cambia el correo con la persona presente (${donde}): queda el registro y se cierran sus sesiones`, 'ok', null, `
     CREATE TEMP TABLE p AS SELECT id, correo, contrasena_hash, telefono FROM apd.solicitante WHERE id = ${ACTIVA};
     SELECT set_config('apd.usuario_tipo', '', true);
     INSERT INTO apd.sesion_solicitante (solicitante_id, testigo_sha256, vence_en) VALUES ((SELECT id FROM p), repeat('a', 64), now() + interval '1 hour');
     ${COMO('personal')} ${CORRIGE(perfil, donde)} ${IDENTIDAD}
     UPDATE apd.solicitante SET correo = ' Correo.NUEVO@ejemplo.local ' WHERE id = (SELECT id FROM p);
     DO $$ BEGIN
       ASSERT (SELECT s.correo = 'correo.nuevo@ejemplo.local' AND s.contrasena_hash IS NOT DISTINCT FROM p.contrasena_hash AND s.telefono IS NOT DISTINCT FROM p.telefono
                 FROM apd.solicitante s JOIN p USING (id));
       ASSERT (SELECT count(*) FROM apd.correccion c JOIN p ON p.id = c.solicitante_id WHERE c.dato = 'correo' AND c.valor_anterior = p.correo
                 AND c.valor_nuevo = 'correo.nuevo@ejemplo.local' AND c.pedida_en = '${donde}' AND c.perfil = '${perfil}' AND c.corregida_por <> '') = 1;
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'correccion_correo' AND entidad_id = (SELECT id::text FROM p) AND detalle LIKE '%identificación oficial revisada%');
       ASSERT NOT EXISTS (SELECT 1 FROM apd.sesion_solicitante WHERE solicitante_id = (SELECT id FROM p) AND cerrada_en IS NULL);
     END $$;`])),
  ['El correo no se cambia sin comprobar la identidad', { codigo: 'correccion_sin_identidad' }, null, `
     ${COMO('personal')} ${CORRIGE('revision_cotejo', 'sede')}
     UPDATE apd.solicitante SET correo = 'correo.nuevo@ejemplo.local' WHERE id = ${ACTIVA};`],
  ['El correo no se cambia por soporte (teléfono o correo)', { codigo: 'correccion_sin_origen' }, null, `
     ${COMO('personal')} ${CORRIGE('revision_cotejo', 'soporte')} ${IDENTIDAD}
     UPDATE apd.solicitante SET correo = 'correo.nuevo@ejemplo.local' WHERE id = ${ACTIVA};`],
  ['El correo no se cambia sin motivo', { codigo: 'correccion_sin_motivo' }, null, `
     ${COMO('personal')} ${CORRIGE('revision_cotejo', 'sede')} ${IDENTIDAD} SELECT set_config('apd.motivo', 'Corto', true);
     UPDATE apd.solicitante SET correo = 'correo.nuevo@ejemplo.local' WHERE id = ${ACTIVA};`],
  ['Junto con el correo, el personal no pone la contraseña', { codigo: 'correccion_sin_permiso' }, null, `
     ${COMO('personal')} ${CORRIGE('administracion', 'sede')} ${IDENTIDAD}
     UPDATE apd.solicitante SET correo = 'correo.nuevo@ejemplo.local', contrasena_hash = 'x' WHERE id = ${ACTIVA};`],
  ['El personal tampoco pone el correo de otra cuenta activa', { codigo: 'correo_registrado' }, null, `
     ${COMO('personal')} ${CORRIGE('revision_cotejo', 'sede')} ${IDENTIDAD}
     UPDATE apd.solicitante SET correo = (SELECT correo FROM apd.solicitante WHERE estado = 'activa' AND id <> ${ACTIVA} ORDER BY curp LIMIT 1) WHERE id = ${ACTIVA};`],
  ['El correo de una cuenta bloqueada no se cambia: primero se desbloquea', { codigo: 'correo_cuenta_bloqueada' }, null, `
     CREATE TEMP TABLE p AS SELECT ${ACTIVA} AS id;
     SELECT set_config('apd.usuario_tipo', 'sistema', true);
     UPDATE apd.solicitante SET estado = 'bloqueada' WHERE id = (SELECT id FROM p);
     ${COMO('personal')} ${CORRIGE('administracion', 'sede')} ${IDENTIDAD}
     UPDATE apd.solicitante SET correo = 'correo.nuevo@ejemplo.local' WHERE id = (SELECT id FROM p);`],
  ['A quien todavía no tiene cuenta no se le cambia el correo', { codigo: 'correo_sin_cuenta' }, null, `
     ${COMO('personal')} ${CORRIGE('revision_cotejo', 'sede')} ${IDENTIDAD}
     UPDATE apd.solicitante SET correo = 'correo.nuevo@ejemplo.local' WHERE id = (SELECT id FROM apd.solicitante WHERE estado = 'sin_activar' ORDER BY curp LIMIT 1);`],
  ['«En la oficina» (sede) sólo vale para el correo: un nombre no', { codigo: 'correccion_sin_origen' }, null, `
     ${COMO('personal')} ${CORRIGE('revision_cotejo', 'sede')} ${IDENTIDAD}
     UPDATE apd.solicitante SET primer_apellido = 'OTRO' WHERE id = ${ACTIVA};`],
  ['La persona cambia su contraseña, su correo y su teléfono', 'ok', null, `
     CREATE TEMP TABLE p AS SELECT ${ACTIVA} AS id;
     ${COMO('solicitante')} SELECT set_config('apd.solicitante_id', (SELECT id::text FROM p), true);
     UPDATE apd.solicitante SET contrasena_hash = 'x', correo = 'correo.nuevo@ejemplo.local', telefono = '0000000077' WHERE id = (SELECT id FROM p);
     DO $$ BEGIN ASSERT (SELECT contrasena_hash = 'x' AND correo = 'correo.nuevo@ejemplo.local' AND telefono = '0000000077' FROM apd.solicitante WHERE id = (SELECT id FROM p)); END $$;`],
  ...['', 'sistema'].map((tipo) => [`La entrada en línea pone la contraseña y abre la sesión con una sesión «${tipo || 'sin tipo'}»`, 'ok', null, `
     CREATE TEMP TABLE p AS SELECT ${ACTIVA} AS id;
     SELECT set_config('apd.usuario', '', true), set_config('apd.usuario_tipo', '${tipo}', true), set_config('apd.perfil', '', true);
     UPDATE apd.solicitante SET contrasena_hash = 'x', debe_cambiar_contrasena = false WHERE id = (SELECT id FROM p);
     INSERT INTO apd.sesion_solicitante (solicitante_id, testigo_sha256, vence_en) VALUES ((SELECT id FROM p), repeat('a', 64), now() + interval '1 hour');`]),
  // ── Correcciones de la auditoría del 29/12/2026, bloque 3 ──
  ['Dictaminador: un día antes de cumplir los 2 años de poda no se solicita', { codigo: 'poda_menos_de_dos_anios' }, '2026-07-26 10:00', INICIA_DICTAMINADOR],
  ['Dictaminador: el día en que cumple los 2 años de poda, sí', 'ok', '2026-07-27 10:00', INICIA_DICTAMINADOR],
  ['Dictaminador, con poda desde un 29 de febrero: el 27 de febrero todavía no', { codigo: 'poda_menos_de_dos_anios' }, '2026-02-27 10:00', PODA_BISIESTA],
  ['Dictaminador, con poda desde un 29 de febrero: cumple los 2 años el 28 de febrero', 'ok', '2026-02-28 10:00', PODA_BISIESTA],
  ['Reabrir: el último día hábil del plazo, contado desde el día del cierre en la Ciudad de México', 'ok', '2026-12-09 19:00', REABRE_AL_DIA(0)],
  ['Reabrir: al día siguiente ya no, aunque se haya cerrado de noche', { codigo: 'reabrir_fuera_de_plazo' }, '2026-12-09 19:00', REABRE_AL_DIA(1)],
  ['Factura: un centavo menos que la cuota no alcanza', { codigo: 'factura_insuficiente' }, null, FACTURA(POR_FACTURAR).replace('greatest(coalesce(pago_monto, 0), 1)::text', '(pago_monto - 0.01)::text')],
  ['Factura: el total exacto de la cuota alcanza', 'ok', null, FACTURA(POR_FACTURAR)],
  ['Quien todavía llega justo a la asistencia mínima cuenta entre los que faltan de resultado', 'ok', '2026-12-10 19:00', `
     ${CALIFICA} INSERT INTO apd.asistencia (inscripcion_id, dia, asistio, capturada_por)
     SELECT i.id, d, true, 'i' FROM apd.inscripcion i, generate_series(3, 4) d WHERE i.grupo_id = ${GRUPO_EN_CURSO} AND i.activa; ${VUELVE_A_ATENCION}
     DO $$ BEGIN
       ASSERT EXISTS (SELECT 1 FROM apd.inscripcion i JOIN apd.grupo g ON g.id = i.grupo_id WHERE g.id = ${GRUPO_EN_CURSO} AND i.activa
                         AND (SELECT count(*) FROM apd.asistencia a WHERE a.inscripcion_id = i.id AND a.asistio) + 1 = g.dias_minimos_asistencia);
       ASSERT apd.grupo_por_resolver(${GRUPO_EN_CURSO}) = (SELECT count(*) FROM apd.inscripcion WHERE grupo_id = ${GRUPO_EN_CURSO} AND activa);
     END $$;`],

  // Solo la persona inicia, llena y envía su solicitud (decisión de Liber del 29/12/2026)
  ...[['El personal', COMO('personal')], ['La administración', PERFIL('administracion')], ['Una tarea del sistema', COMO('sistema')]].flatMap(([quien, entra]) => [
    [`${quien} no inicia una solicitud`, { codigo: 'solicitud_de_la_persona' }, null, `
     ${entra} INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad) VALUES (${SIN_ACRED}, 'poda', 'nueva');`],
    [`${quien} no llena un borrador`, { codigo: 'solicitud_de_la_persona' }, null, `
     ${entra} UPDATE apd.solicitud SET nivel_estudios = 'primaria' WHERE id = ${BORRADOR};`],
    [`${quien} no envía un borrador`, { codigo: 'solicitud_de_la_persona' }, null, `
     ${entra} UPDATE apd.solicitud SET estado = 'enviada' WHERE id = ${BORRADOR};`],
    [`${quien} no reenvía una corrección`, { codigo: 'solicitud_de_la_persona' }, null, `
     ${entra} UPDATE apd.solicitud SET estado = 'enviada' WHERE id = ${SOL61};`],
    [`${quien} no carga un documento en línea`, { codigo: 'solicitud_de_la_persona' }, null, `
     ${entra} ${DOC_PEQUENO(BORRADOR, 'identificacion_oficial')}`]
  ]),

  // Quién escribe: el servicio siempre lo declara (29/12/2026)
  ...[['Sin decir quién escribe', COMO('', '')], ['Con un tipo que no existe', COMO('otro')], ['Del personal, sin su cuenta', COMO('personal', '')]].flatMap(([quien, entra]) => [
    [`${quien} no se cambia una solicitud`, { codigo: 'contexto_invalido' }, null, `
     ${entra} UPDATE apd.solicitud SET estado = 'cancelada', motivo_cierre = 'Prueba' WHERE id = ${ENVIADA};`],
    [`${quien} no se agrega una empresa`, { codigo: 'contexto_invalido' }, null, `
     ${entra} INSERT INTO apd.organizacion (nombre, tipo) VALUES ('Empresa de la prueba', 'privada');`],
    [`${quien} no se cambia un valor de «Configuración»`, { codigo: 'contexto_invalido' }, null, `
     ${entra} UPDATE apd.parametro SET valor = '7' WHERE clave = 'dias_habiles_revision';`]
  ]),
  ['Sin decir quién escribe no se cambia el correo de una cuenta activa', { codigo: 'contexto_invalido' }, null, `
     ${COMO('', '')} UPDATE apd.solicitante SET correo = 'cambio@ejemplo.local' WHERE id = ${ACTIVA};`],
  ['Una cuenta no se crea con un tipo que no existe', { codigo: 'contexto_invalido' }, null, `
     ${COMO('otro')}
     INSERT INTO apd.solicitante (curp, nombre, primer_apellido, correo, telefono, contrasena_hash)
     VALUES ('${CURP_NUEVA}', 'Caso', 'Supuesto', 'caso@ejemplo.local', '0000000098', 'x');`],

  // Cursos, requisitos y catálogos: solo la administración (decisión de Liber del 29/12/2026)
  ...['revision_cotejo', 'capacitacion', 'directivo'].flatMap((p) => [
    ...['calificacion_minima = 6', 'dias_minimos_asistencia = 3', 'dias_duracion = 4, dias_minimos_asistencia = 3', "pago_concepto = 'Otro'", "nombre = 'Otro'", 'activo = false'].map((cambio) =>
      [`Un curso no lo cambia «${p}» (${cambio.split(' =')[0]})`, { codigo: 'curso_sin_permiso' }, null, `
     ${PERFIL(p)} SELECT set_config('apd.motivo', 'Prueba automática', true); UPDATE apd.curso SET ${cambio} WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva';`]),
    ...[['no agrega un requisito', `INSERT INTO apd.requisito (clave, nombre, forma, momento) VALUES ('prueba', 'Prueba', 'documento', 'en_linea');`],
      ['no cambia un requisito', `UPDATE apd.requisito SET descripcion = 'Otra' WHERE clave = 'identificacion_oficial';`],
      ['no quita un requisito de un curso', `DELETE FROM apd.requisito_curso WHERE requisito = 'comprobante_domicilio';`]].map(([que, sql]) =>
      [`«${p}» ${que}`, { codigo: 'requisito_sin_permiso' }, null, `${PERFIL(p)} SELECT set_config('apd.motivo', 'Prueba automática', true); ${sql}`])
  ]),
  ['La calificación mínima no se cambia sin motivo', { codigo: 'curso_sin_motivo' }, null, `
     ${PERFIL('administracion')} UPDATE apd.curso SET calificacion_minima = 6 WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva';`],
  ['Un requisito no se cambia sin motivo', { codigo: 'requisito_sin_motivo' }, null, `
     ${PERFIL('administracion')} UPDATE apd.requisito SET descripcion = 'Otra' WHERE clave = 'identificacion_oficial';`],
  ['La administración cambia la calificación mínima y un requisito, con motivo, y queda en la bitácora', 'ok', null, `
     ${COMO_ADMINISTRACION}
     UPDATE apd.curso SET calificacion_minima = 6 WHERE tipo_acreditacion = 'poda' AND modalidad = 'nueva';
     UPDATE apd.requisito SET descripcion = 'Otra' WHERE clave = 'identificacion_oficial';
     DO $$ BEGIN
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'cambio_curso' AND entidad_id = 'poda/nueva' AND detalle LIKE '%Motivo: Prueba automática%');
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'requisito_cambiado' AND entidad = 'requisito' AND entidad_id = 'identificacion_oficial' AND detalle LIKE '%«Otra»%Motivo: Prueba automática');
     END $$;`],
  ['Una empresa que escribe la persona entra a la lista y queda en la bitácora', 'ok', null, `
     ${LA_PERSONA(SIN_ACRED)} INSERT INTO apd.organizacion (nombre, tipo) VALUES ('Empresa de la prueba', 'privada');
     DO $$ BEGIN ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'alta' AND entidad = 'organizacion' AND detalle = 'Empresa de la prueba'); END $$;`],
  ['Una institución con clave solo la agrega la administración', { codigo: 'catalogo_sin_permiso' }, null, `
     INSERT INTO apd.organizacion (nombre, tipo, clave) VALUES ('Institución de la prueba', 'privada', 'prueba');`],
  ['Una carrera ya clasificada solo la agrega la administración', { codigo: 'catalogo_sin_permiso' }, null, `
     ${LA_PERSONA(SIN_ACRED)} INSERT INTO apd.carrera (nombre, grupo) VALUES ('Carrera de la prueba', 'afin');`],
  ['El tipo de una empresa solo lo corrige la administración', { codigo: 'catalogo_sin_permiso' }, null, `
     UPDATE apd.organizacion SET tipo = 'alcaldia' WHERE id = (SELECT id FROM apd.organizacion WHERE activa AND tipo = 'privada' ORDER BY nombre LIMIT 1);`],
  ['El cambio de tipo de una empresa queda en la bitácora', 'ok', null, `
     ${COMO_ADMINISTRACION}
     UPDATE apd.organizacion SET tipo = 'educativa' WHERE id = (SELECT id FROM apd.organizacion WHERE activa AND tipo = 'privada' ORDER BY nombre LIMIT 1);
     DO $$ BEGIN ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'corregir_tipo' AND detalle LIKE '%privada → educativa. Motivo: Prueba automática'); END $$;`],
  ['Una carrera no la clasifica un perfil que no atiende trámites', { codigo: 'clasificacion_sin_permiso' }, null, `
     ${PERFIL('capacitacion')} UPDATE apd.carrera SET grupo = 'afin' WHERE nombre = 'Ingeniería Ambiental';`],

  // Configuración: cada número, entre su mínimo y su máximo
  ['Configuración: cada número tiene su mínimo y su máximo, y fuera de ellos no se guarda', 'ok', null, `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba automática', true), set_config('apd.fundamento', 'Acuerdo de prueba', true);
     DO $$ DECLARE p record; v bigint; pista text; probados integer := 0; BEGIN
       FOR p IN SELECT * FROM apd.parametro WHERE tipo = 'entero' LOOP
         ASSERT p.minimo IS NOT NULL AND p.maximo IS NOT NULL AND p.valor::bigint BETWEEN p.minimo AND p.maximo, p.clave;
         CONTINUE WHEN p.nivel = 'C';
         FOREACH v IN ARRAY ARRAY[p.minimo - 1, p.maximo + 1] LOOP
           BEGIN
             UPDATE apd.parametro SET valor = v::text WHERE clave = p.clave;
             pista := 'se guardó';
           EXCEPTION WHEN raise_exception THEN GET STACKED DIAGNOSTICS pista = PG_EXCEPTION_HINT; END;
           ASSERT pista = 'apd:parametro_forma', p.clave || ' = ' || v || ': ' || pista;
         END LOOP;
         UPDATE apd.parametro SET valor = p.minimo::text WHERE clave = p.clave;
         UPDATE apd.parametro SET valor = p.maximo::text WHERE clave = p.clave;
         probados := probados + 1;
       END LOOP;
       ASSERT probados >= 20, 'solo se probaron ' || probados;
     END $$;`],
  ['Configuración: un tamaño fuera de su rango se dice en MB', { mensaje: 'entre 1 y 20 MB' }, null, `
     ${PERFIL('administracion')} SELECT set_config('apd.motivo', 'Prueba automática', true), set_config('apd.fundamento', 'Acuerdo de prueba', true);
     UPDATE apd.parametro SET valor = '5' WHERE clave = 'tamano_maximo_archivo_bytes';`],

  // Factura
  ['Factura: solo en pesos mexicanos', { codigo: 'factura_moneda' }, null, FACTURA_ALTA(CITA_SOL, { xml: xmlFactura({}).replace('Moneda="MXN"', 'Moneda="USD"') })],
  ...['1e4', 'NaN', '-1.00', '1,500.00', ''].map((total) => [`Factura: un total escrito «${total}» no se acepta`, { codigo: 'factura_xml_invalido' }, null, FACTURA_ALTA(CITA_SOL, { xml: xmlFactura({}).replaceAll('{TOTAL}', total) })]),
  ['Factura: un RFC y un nombre con «&» se guardan como son', 'ok', null, `
     ${FACTURA_ALTA(CITA_SOL, { rfcReceptor: 'E&E010101AB1', nombre: 'EJEMPLO & EJEMPLO SA' })}
     DO $$ BEGIN ASSERT (SELECT rfc_receptor = 'E&E010101AB1' AND nombre_receptor = 'EJEMPLO & EJEMPLO SA' FROM apd.factura WHERE id = '00000000-0000-4000-f000-000000000001'); END $$;`],
  ...['capacitacion', 'instructor', 'consulta', 'emision'].map((p) => [`Factura: no la carga «${p}»`, { codigo: 'factura_de_personal' }, null, `${PERFIL(p)} ${FACTURA_ALTA(CITA_SOL)}`]),

  // Cuenta y fotografía
  ['Al cambiar la contraseña se cierran las sesiones abiertas y queda en la bitácora', 'ok', null, `
     CREATE TEMP TABLE p AS SELECT ${ACTIVA} AS id;
     ${LA_PERSONA('(SELECT id FROM p)')}
     INSERT INTO apd.sesion_solicitante (solicitante_id, testigo_sha256, vence_en) VALUES ((SELECT id FROM p), repeat('a', 64), now() + interval '1 hour');
     UPDATE apd.solicitante SET contrasena_hash = 'otra' WHERE id = (SELECT id FROM p);
     DO $$ BEGIN
       ASSERT NOT EXISTS (SELECT 1 FROM apd.sesion_solicitante WHERE solicitante_id = (SELECT id FROM p) AND cerrada_en IS NULL);
       ASSERT EXISTS (SELECT 1 FROM apd.bitacora WHERE accion = 'contrasena' AND entidad_id = (SELECT id::text FROM p) AND detalle NOT LIKE '%otra%');
     END $$;`],
  ['La fotografía vigente no se quita: se carga otra', { codigo: 'foto_inmutable' }, null, `
     CREATE TEMP TABLE f AS SELECT id, solicitante_id FROM apd.fotografia WHERE vigente AND estado = 'pendiente' ORDER BY id LIMIT 1;
     ${LA_PERSONA('(SELECT solicitante_id FROM f)')}
     UPDATE apd.fotografia SET vigente = false WHERE id = (SELECT id FROM f);`],

  // Lo que se llena después nace vacío, aunque se mande al dar de alta
  ['Una solicitud nace sin lo que registra después la Secretaría', 'ok', null, `
     ${LA_PERSONA(PUEDE_INICIAR)}
     INSERT INTO apd.solicitud (id, solicitante_id, tipo_acreditacion, modalidad, motivo_cierre, pago_monto, cita_en)
     VALUES ('00000000-0000-4000-a000-0000000000b3', ${PUEDE_INICIAR}, 'poda', 'nueva', 'Prueba', 1, '2026-12-16 10:30-06');
     DO $$ BEGIN ASSERT (SELECT motivo_cierre IS NULL AND pago_monto IS NULL AND cita_en IS NULL FROM apd.solicitud WHERE id = '00000000-0000-4000-a000-0000000000b3'); END $$;`]
];

let fallas = 0;
for (const [nombre, espera, fecha, cuerpo, quien = 'apd_api'] of casos) {
  const guion = [
    '\\set ON_ERROR_STOP on',
    '\\set VERBOSITY verbose',
    'BEGIN;',
    `SELECT set_config('apd.usuario', 'prueba.automatica', true), set_config('apd.usuario_tipo', 'personal', true), set_config('apd.perfil', 'revision_cotejo', true)${fecha ? `, set_config('apd.ahora_simulado', '${fecha}:00-06', true)` : ''};`,
    cuerpo.includes(DICT_OBS) && !nombre.startsWith('Al corregir') ? ESTUDIOS_OBSERVADOS : '',
    cuerpo,
    'ROLLBACK;'
  ].join('\n');
  const args = ['-X', '-q', '-d', base];
  if (quien === 'apd_api') args.push('-U', 'apd_api');
  const r = spawnSync('psql', args, { input: guion, encoding: 'utf8' });
  const err = r.stderr || '';
  const estado = (err.match(/ERROR:\s+([0-9A-Z]{5}):/) || [])[1];
  const codigo = (err.match(/HINT:\s+apd:(\w+)/) || [])[1];
  let bien;
  if (espera === 'ok') bien = r.status === 0 && !estado;
  else if (espera.codigo) bien = codigo === espera.codigo;
  else if (espera.sqlstate) bien = estado === espera.sqlstate;
  else if (espera.mensaje) bien = err.includes(espera.mensaje);
  if (!bien) fallas++;
  const esperado = espera === 'ok' ? 'sin error' : espera.codigo || espera.sqlstate || espera.mensaje;
  console.log(`${bien ? 'BIEN ' : 'FALLA'} ${nombre}${bien ? '' : `\n      esperaba: ${esperado}\n      obtuvo:   ${(err.split('\n').find((l) => l.startsWith('ERROR')) || 'sin error').trim()}${codigo ? ' [' + codigo + ']' : ''}`}`);
}
let total = casos.length;
const informa = (bien, nombre, detalle = '') => {
  total++;
  if (!bien) fallas++;
  console.log(`${bien ? 'BIEN ' : 'FALLA'} ${nombre}${bien || !detalle ? '' : `\n      ${detalle}`}`);
};

// ── A1-01 · La base rechaza lo mismo que el formulario: el validador del Estándar (el mismo del formulario y de su
// validación en el servidor, validaciones.config.js) contra las funciones que usan las restricciones de la base ──
await import('../sitio/formkit/js/validaciones.config.js');
await import('../sitio/app/perfil-academico.js');
const FORMATOS = globalThis.FORMKIT_VALIDACIONES.FORMATOS || globalThis.FORMKIT_VALIDACIONES.formatos;
const BASE_DE = { curp: 'apd.curp_valida', rfc: 'apd.rfc_valido', correo: 'apd.correo_valido' };
const cruces = [
  ['curp', 'CURP correcta', curpCon('EEMJ760707HNEJSN0')],
  ['curp', 'CURP con mes 13 (fecha imposible)', curpCon('EEMJ761307HNEJSN0')],
  ['curp', 'CURP con 30 de febrero', curpCon('EEMJ760230HNEJSN0')],
  ['curp', 'CURP del 29 de febrero de un año bisiesto (1976)', curpCon('EEMJ760229HNEJSN0')],
  ['curp', 'CURP del 29 de febrero de un año no bisiesto (1977)', curpCon('EEMJ770229HNEJSN0')],
  ['curp', 'CURP con nacimiento en el futuro (2030: carácter 17 letra)', curpCon('EEMJ300707HNEJSNA')],
  ['curp', 'CURP del siglo 2000 (2005: carácter 17 letra)', curpCon('EEMJ050707HNEJSNA')],
  ['curp', 'CURP con dígito verificador equivocado', curpCon('EEMJ760707HNEJSN0').slice(0, 17) + '9'],
  ['rfc', 'RFC con fecha imposible (mes 13)', 'EJE011310AB1'],
  ['rfc', 'RFC con Ñ', 'ÑEJE010110AB1'],
  ['rfc', 'RFC de persona física', 'EJEM760707AB1'],
  ['rfc', 'RFC del 29 de febrero de 2000', 'EJE000229AB1'],
  ['correo', 'correo con dominio de una letra final', 'a@b.c'],
  ['correo', 'correo de 130 caracteres', 'a'.repeat(119) + '@ejemplo.mx'],
  ['correo', 'correo de 120 caracteres exactos', 'a'.repeat(109) + '@ejemplo.mx'],
  ['correo', 'correo con dos letras al final', 'persona@ejemplo.mx'],
  ['correo', 'correo sin arroba', 'persona.ejemplo.mx'],
  ['correo', 'correo con un emoji antes de la arroba', 'ana🌳@ejemplo.mx'],
  ['correo', 'correo con dos puntos seguidos', 'a..b@ejemplo.mx'],
  ['correo', 'correo que empieza con punto', '.a@ejemplo.mx'],
  ['correo', 'correo con el dominio con dos puntos seguidos', 'a@ejemplo..mx'],
  ['correo', 'correo con signos permitidos', "o'brien+arbol_1@sub-dominio.ejemplo.mx"],
  ['correo', 'correo con acento y Ñ', 'muñóz@ejemplo.mx'],
  ['rfc', 'RFC con &', 'E&E010101AB1']
];
const consulta = cruces.map(([fmt, , crudo], i) => {
  const f = FORMATOS[fmt];
  const v = f.normaliza ? f.normaliza(crudo) : crudo;
  cruces[i].push(v);
  return `SELECT ${i}, ${BASE_DE[fmt]}(${q(v)});`;
}).join('\n');
const rc = spawnSync('psql', ['-X', '-q', '-At', '-F', '|', '-d', base, '-U', 'apd_api', '-v', 'ON_ERROR_STOP=1'], { input: consulta, encoding: 'utf8' });
const enBase = Object.fromEntries((rc.stdout || '').trim().split('\n').filter(Boolean).map((l) => l.split('|')));
for (const [i, [fmt, nombre, , v]] of cruces.entries()) {
  // El correo, como en las pantallas: el formato del estándar y lo que le suma el proyecto (APD.afinaCorreo)
  const form = FORMATOS[fmt].valida(v, fmt === 'correo' ? { maxlength: 120 } : {}) || (fmt === 'correo' && !globalThis.APD_PERFIL_ACADEMICO.correoPosible(v)) ? 'rechaza' : 'acepta';
  const bd = enBase[i] === 't' ? 'acepta' : enBase[i] === 'f' ? 'rechaza' : `sin respuesta (${(rc.stderr || '').trim().slice(0, 80)})`;
  informa(form === bd, `Cruce formulario ↔ base (A1-01) · ${nombre}: el formulario ${form}`, `la base ${bd}`);
}
// El nombre de una empresa o una carrera se compara igual en el sitio y en la base, también con letras de otros idiomas
// (29/12/2026): si no, la lista tendría repetidas
const NOMBRES = ['MARÍA ÑANDÚ', 'José Müller', "D'Ávila", 'ÇELIK', 'Jörg', 'François', 'O’Brien', 'Ângela', 'Björn Å', 'Ana-Luz', 'Nuñez ìò', 'João', 'Produção', 'ß', 'Ma. del Ñ/X',
  'Ing. en Agronomía (Fitotecnia)', 'Biología — UNAM', 'Lic.  Biología', 'CIENCIAS  AMBIENTALES', 'Diseño gráfico', 'Química/Fármaco', 'Arquitectura_Paisaje', 'niňo', '½ carrera', 'C.F.E.', 'Ingeniería\u0301a'];
const rn = spawnSync('psql', ['-X', '-q', '-At', '-d', base, '-U', 'apd_api', '-v', 'ON_ERROR_STOP=1'], { input: NOMBRES.map((n) => `SELECT apd.normalizar(${q(n)});`).join('\n'), encoding: 'utf8' });
const enLaBase = rn.stdout.replace(/\n$/, '').split('\n');
const distintos = NOMBRES.filter((n, i) => globalThis.APD_PERFIL_ACADEMICO.normaliza(n) !== enLaBase[i]);
informa(rn.status === 0 && !distintos.length, `Un nombre se compara igual en el sitio y en la base (${NOMBRES.length} muestras)`, `distintos: ${distintos.join(', ')}`);
// …y las restricciones de la base usan esas mismas funciones
const rd = spawnSync('psql', ['-X', '-q', '-At', '-d', base, '-c',
  `SELECT string_agg(pg_get_constraintdef(oid), ' ') FROM pg_constraint WHERE conname IN ('solicitante_curp_ck', 'solicitante_correo_ck', 'factura_rfc_receptor_ck')`], { encoding: 'utf8' });
informa(['curp_valida(', 'correo_valido(', 'rfc_valido('].every((f) => (rd.stdout || '').includes(f)),
  'Las restricciones de CURP, correo y RFC usan las funciones del cruce', (rd.stdout || rd.stderr || '').trim().slice(0, 200));

// ── A1-03 · Cada regla con código tiene un caso que la provoca. Las que todavía no lo tienen se anotan aquí con su
// porqué; una regla nueva sin caso hace fallar la prueba. Cuentan también los casos de probar-concurrencia.sh. ──
const SIN_CASO_ANOTADAS = {
  // Sólo una solicitud cerrada antes de que la base guardara su estado anterior (estado_antes_cierre, C8-C): en la base de
  // prueba todas pasan por las reglas y lo tienen
  reabrir_sin_destino: 'sin solicitudes cerradas antes de la regla',
  // Última defensa: a esta marca sólo llega el cierre del grupo, que antes exige la calificación de quien asistió
  // (faltan_calificaciones); marcarla a mano se rechaza con cierre_de_grupo
  con_derecho_examen: 'el cierre del grupo ya lo impide antes'
};
const reglas = readFileSync(new URL('../db/apd/03-apd-reglas.sql', import.meta.url), 'utf8');
const concurrencia = readFileSync(new URL('./probar-concurrencia.sh', import.meta.url), 'utf8');
const codigos = [...new Set([...reglas.matchAll(/apd\.error\('([a-z_]+)'/g)].map((m) => m[1]))].sort();
const conCaso = new Set(casos.filter(([, e]) => e && e.codigo).map(([, e]) => e.codigo));
for (const m of concurrencia.matchAll(/^verifica "[^"]*" "?([a-z_|]+)"?/gm)) m[1].split('|').forEach((c) => conCaso.add(c));
const sinCaso = codigos.filter((c) => !conCaso.has(c));
const nuevosSinCaso = sinCaso.filter((c) => !(c in SIN_CASO_ANOTADAS));
const yaConCaso = Object.keys(SIN_CASO_ANOTADAS).filter((c) => conCaso.has(c) || !codigos.includes(c));
informa(!nuevosSinCaso.length && !yaConCaso.length,
  `Cada regla con código tiene un caso (${codigos.length} códigos; sin caso, anotados: ${sinCaso.length ? sinCaso.join(', ') : 'ninguno'})`,
  [nuevosSinCaso.length ? `sin caso y sin anotar: ${nuevosSinCaso.join(', ')}` : '', yaConCaso.length ? `ya no van en SIN_CASO_ANOTADAS: ${yaConCaso.join(', ')}` : ''].filter(Boolean).join('; '));

console.log(`\n${total - fallas} de ${total} casos correctos.`);
process.exit(fallas ? 1 : 0);
