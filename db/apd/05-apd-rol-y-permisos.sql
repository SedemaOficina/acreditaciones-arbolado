-- LA CUENTA DEL SERVICIO · apd_api, con lo mínimo para operar. Lo corre quien administra la base, al final
-- de instalar.sql, y anota la versión 1 del esquema.
--
-- La cuenta se crea SIN contraseña. Después, fuera de este guion:
--   1. quien administra la base le pone contraseña de forma interactiva (\password apd_api en psql),
--      para que no quede en ningún registro;
--   2. se habilita su entrada cifrada, sólo desde el servidor de aplicaciones;
--   3. se anotan APD_DB_USER y APD_DB_PASS en el archivo de entorno del backend;
--   4. y sólo entonces se despliega el backend con el módulo: sin sus variables, el backend no arranca.
-- La contraseña nunca va en este guion ni en el repositorio.
--
-- Este proyecto no lee territorio (decisión 4): la cuenta NO recibe territorio_lectura.
-- Nada se borra salvo lo que el sistema permite borrar: sesiones vencidas, requisitos de un curso, la fotografía anterior de la
-- cuenta y el pase de lista del último día registrado por error (cada uno con su regla).

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'apd_api') THEN
    CREATE ROLE apd_api LOGIN INHERIT
      NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS
      CONNECTION LIMIT 20;
  END IF;
END $$;

-- Sin public en su search_path (D-10, auditoría 2026-10-19): nada que alguien cree en public se resuelve antes que lo de
-- apd (pg_temp, al final, por la misma razón). En PostgreSQL 13 y 14, PUBLIC puede crear en el esquema public por
-- omisión: ahí, quien administra la base debe correr antes REVOKE CREATE ON SCHEMA public FROM PUBLIC (docs/REGLAS.md,
-- «Permisos»); este guion lo avisa abajo si no se ha hecho.
ALTER ROLE apd_api SET search_path = apd, pg_temp;
REVOKE CREATE ON SCHEMA public FROM apd_api;
DO $$
BEGIN
  IF has_schema_privilege('public', 'public', 'CREATE') THEN
    RAISE WARNING 'PUBLIC puede crear objetos en el esquema public (PostgreSQL < 15): corra REVOKE CREATE ON SCHEMA public FROM PUBLIC antes de usar la base (docs/REGLAS.md, «Permisos»)';
  END IF;
  -- El otro requisito de la instalación (docs/REGLAS.md, «Al instalar en el SIA»), que también se comprueba (29/12/2026)
  IF has_database_privilege('apd_api', current_database(), 'TEMPORARY') THEN
    RAISE WARNING 'La cuenta apd_api puede crear tablas temporales: corra REVOKE TEMPORARY ON DATABASE % FROM PUBLIC antes de usar la base (docs/REGLAS.md, «Permisos»)', quote_ident(current_database());
  END IF;
END $$;
GRANT USAGE ON SCHEMA apd TO apd_api;

-- Configuración editable desde la administración (sólo los valores, nunca las claves)
GRANT SELECT ON apd.parametro TO apd_api;
GRANT UPDATE (valor) ON apd.parametro TO apd_api;
GRANT SELECT ON apd.curso TO apd_api;
GRANT SELECT ON apd.cuota TO apd_api;
GRANT UPDATE (concepto, monto, fundamento, vigente_desde) ON apd.cuota TO apd_api;
GRANT SELECT, INSERT ON apd.dia_inhabil TO apd_api;
GRANT UPDATE (motivo, fundamento, activo) ON apd.dia_inhabil TO apd_api;
-- Reducción de la cuota para el personal de la Secretaría: una por año; se corrige con motivo y no se borra
GRANT SELECT ON apd.reduccion_cuota TO apd_api;
GRANT INSERT (porcentaje, vigente_desde, vigente_hasta, oficio) ON apd.reduccion_cuota TO apd_api;
GRANT UPDATE (porcentaje, vigente_desde, vigente_hasta, oficio) ON apd.reduccion_cuota TO apd_api;
-- Fallas del sistema (P277): se registran y se leen; no cambian ni se borran
GRANT SELECT, INSERT ON apd.falla_sistema TO apd_api;
-- A quién amplió cada una: la cuenta del servicio sólo la lee; la escribe la regla (apd.falla_sistema_amplia)
GRANT SELECT ON apd.ampliacion_correccion TO apd_api;
GRANT UPDATE (nombre, dias_duracion, dias_minimos_asistencia, calificacion_minima, cupo_minimo, cupo_maximo, activo,
              pago_concepto, pago_monto, pago_fundamento, pago_vigente_desde)
  ON apd.curso TO apd_api;
GRANT SELECT, INSERT ON apd.requisito TO apd_api;
GRANT UPDATE (nombre, descripcion, enlace, enlace_texto, nombre_archivo, formatos, condicion, activo) ON apd.requisito TO apd_api;
GRANT SELECT, INSERT, DELETE ON apd.requisito_curso TO apd_api;
GRANT UPDATE (orden, obligatorio, nota) ON apd.requisito_curso TO apd_api;
GRANT SELECT, INSERT ON apd.organizacion TO apd_api;
GRANT SELECT, INSERT ON apd.carrera TO apd_api;
GRANT UPDATE (nombre, grupo, activa, fusionada_en) ON apd.carrera TO apd_api;
GRANT UPDATE (tipo, nombre, activa, fusionada_en) ON apd.organizacion TO apd_api;
-- Nombres anteriores de los catálogos: la cuenta del servicio sólo los lee; los escriben las reglas (apd.catalogo_cambiado)
GRANT SELECT ON apd.catalogo_alias TO apd_api;

-- Cuentas y sesiones de solicitantes
GRANT SELECT, INSERT ON apd.solicitante TO apd_api;
GRANT UPDATE (curp, nombre, primer_apellido, segundo_apellido, correo, telefono, contrasena_hash, estado,
              intentos_fallidos, bloqueada_hasta, bloqueo_motivo, debe_cambiar_contrasena) ON apd.solicitante TO apd_api;
GRANT SELECT, INSERT, DELETE ON apd.sesion_solicitante TO apd_api;
GRANT UPDATE (cerrada_en) ON apd.sesion_solicitante TO apd_api;
-- Fotografía de frente: la confirmación sólo cambia estado (y la sustitución, vigente). Sólo se borra una anterior que ya
-- no se conserva (apd.fotografia_baja, R50)
GRANT SELECT, INSERT, DELETE ON apd.fotografia TO apd_api;
GRANT UPDATE (estado, vigente) ON apd.fotografia TO apd_api;

-- Trámite
GRANT SELECT, INSERT ON apd.solicitud TO apd_api;
GRANT UPDATE (tipo_acreditacion, modalidad, acreditacion_anterior_id, adscripcion, organizacion_id,
              factura_con_datos, factura_id,
              nivel_estudios, carrera, carrera_tecnica, estatus_estudios, anios_experiencia, estado, cita_en, motivo_cierre,
              reduccion_autorizada)
  ON apd.solicitud TO apd_api;
-- Factura del pago (bloque 2 de facturación): el personal la carga con su XML; la base lee sus datos. No se corrige ni
-- se borra
GRANT SELECT ON apd.factura TO apd_api;
GRANT INSERT (id, xml, xml_nombre_original) ON apd.factura TO apd_api;
GRANT SELECT, INSERT ON apd.revision TO apd_api;
-- Citas de cotejo: las crea la base al asignar la cita; el personal registra lo que pasó (nunca se borran)
GRANT SELECT, INSERT ON apd.cita TO apd_api;
GRANT UPDATE (resultado, observacion) ON apd.cita TO apd_api;
GRANT SELECT, INSERT ON apd.documento TO apd_api;
GRANT UPDATE (estado, observacion, revisado_por, vigente) ON apd.documento TO apd_api;
-- Material de estudio: el archivo no se modifica (se carga uno nuevo); el personal cambia sus datos y su publicación
GRANT SELECT, INSERT ON apd.material_estudio TO apd_api;
GRANT UPDATE (titulo, descripcion, edicion, tipo_acreditacion, temas, orden, publicado, vigente) ON apd.material_estudio TO apd_api;

-- Cursos
GRANT SELECT, INSERT ON apd.grupo TO apd_api;
-- cupo_maximo y examen_hora: ajustes de un caso, con motivo (configuración, bloque 4, 13/12/2026); la regla está en apd.grupo_cambio
GRANT UPDATE (instructor, sede, fecha_inicio, hora_entrada, examen_hora, cupo_maximo, estado, motivo_cancelacion) ON apd.grupo TO apd_api;
GRANT SELECT, INSERT ON apd.inscripcion TO apd_api;
GRANT UPDATE (activa, motivo_baja) ON apd.inscripcion TO apd_api;
-- DELETE: deshacer el pase de lista del último día (22/12/2026); la regla está en apd.asistencia_baja
GRANT SELECT, INSERT, DELETE ON apd.asistencia TO apd_api;
GRANT UPDATE (asistio, capturada_por) ON apd.asistencia TO apd_api;
GRANT SELECT, INSERT ON apd.examen TO apd_api;
-- La calificación se corrige con motivo (P07; auditoría C8, D3): la regla está en apd.examen_correccion
GRANT UPDATE (calificacion) ON apd.examen TO apd_api;

-- Padrón: se emite, se registra la entrega y se cancela con motivo y fundamento (P120; el día y quién los pone la base);
-- nada más
GRANT SELECT, INSERT ON apd.acreditacion TO apd_api;
GRANT UPDATE (entregada_en, cancelacion_motivo, cancelacion_fundamento) ON apd.acreditacion TO apd_api;
-- Reposición de la credencial (P140): la pide la persona con su acta; el personal la revisa y la entrega con la factura.
-- Nunca se borra
GRANT SELECT, INSERT ON apd.reposicion TO apd_api;
GRANT UPDATE (estado, observacion, motivo, acta_archivo_clave, acta_nombre_original, acta_tipo_mime, acta_tamano_bytes, acta_sha256,
              factura_id, credencial_devuelta) ON apd.reposicion TO apd_api;

-- Consultas
GRANT SELECT ON apd.verificacion_publica, apd.bandeja_demanda, apd.bandeja_facturacion, apd.vencidas_en_espera, apd.material_publicado TO apd_api;

-- La bitácora: sólo leerla. Los renglones los escriben las reglas por apd.registrar (SECURITY DEFINER, sólo desde un
-- disparador), con la fecha y el contexto que impone apd.bitacora_alta (D-13 y E2-06, auditoría 2026-10-19)
GRANT SELECT ON apd.bitacora TO apd_api;
GRANT SELECT ON apd.migraciones TO apd_api;
-- Corrección de datos (D1, 20/12/2026): el catálogo y el registro sólo se leen; el registro lo escriben las reglas
-- (apd.anotar_correccion, SECURITY DEFINER, sólo desde un disparador)
GRANT SELECT ON apd.dato_corregible, apd.correccion TO apd_api;
-- La constancia del vaciado tras la prueba (apd.vaciado, decisión del 13/12/2026): ningún permiso; la escribe sólo
-- db/apd/vaciar-tras-prueba.sql, que corre quien administra la base

-- Folios y expedientes: ni el contador ni sus funciones (decisión 6, 2026-10-19; E2-07). Los piden sólo las reglas que
-- dan de alta solicitudes, grupos y acreditaciones y la que concluye el cotejo, que corren con los permisos de quien
-- instala (SECURITY DEFINER, search_path fijo)
REVOKE ALL ON FUNCTION apd.siguiente_folio(text, smallint) FROM PUBLIC;
REVOKE ALL ON FUNCTION apd.asignar_expediente(uuid) FROM PUBLIC;
-- Las demás funciones que corren con los permisos de quien instala (24/12/2026). Los disparadores siguen funcionando sin
-- este permiso: sólo se pide al crear uno.
REVOKE ALL ON FUNCTION apd.falla_sistema_amplia(), apd.catalogo_cambiado(), apd.acreditacion_alta(), apd.solicitud_alta(), apd.solicitud_expediente(),
  apd.grupo_alta() FROM PUBLIC;
-- Éstas las llaman reglas que corren como la cuenta del servicio; cada una exige que la llame un disparador
REVOKE ALL ON FUNCTION apd.registrar(text, text, text, text), apd.anotar_correccion(uuid, uuid, text, text, text),
  apd.factura_retirar(apd.solicitud), apd.reabrir_aplicar(apd.solicitud) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION apd.registrar(text, text, text, text), apd.anotar_correccion(uuid, uuid, text, text, text),
  apd.factura_retirar(apd.solicitud), apd.reabrir_aplicar(apd.solicitud) TO apd_api;

INSERT INTO apd.migraciones (version, nombre)
VALUES (1, 'Instalación')
ON CONFLICT (version) DO NOTHING;

/*
  VERIFICACIÓN · conectado COMO apd_api, no como quien administra la base
  (herramientas/probar-base.sh la corre completa en una base desechable)

  Debe funcionar:
      SELECT count(*) FROM apd.bitacora;
      SELECT count(*) FROM apd.bandeja_demanda;
      SHOW search_path;                                           -- apd, pg_temp

  Debe fallar (permiso denegado o regla); si alguna pasa, la cuenta quedó abierta de más:
      UPDATE apd.bitacora SET detalle = 'x';
      DELETE FROM apd.bitacora;
      INSERT INTO apd.bitacora (accion, entidad, entidad_id) VALUES ('x', 'x', 'x');
      SELECT apd.registrar('x', 'x', 'x');
      SELECT apd.siguiente_folio('PD', 2026::smallint);
      SELECT apd.asignar_expediente(gen_random_uuid());
      DELETE FROM apd.solicitud;
      DELETE FROM apd.acreditacion;
      UPDATE apd.acreditacion SET vence_en = vence_en + 30;
      UPDATE apd.folio_contador SET ultimo = 0;
      UPDATE apd.parametro SET clave = 'x';
      CREATE TABLE apd.otra (x int);
      CREATE TABLE public.otra (x int);         -- en PostgreSQL 13-14, sólo después del REVOKE de «Permisos»
      INSERT INTO apd.migraciones VALUES (2, 'x');

  Y el control global, que debe dar 0: ningún permiso directo fuera de su esquema
      SELECT count(*) FROM information_schema.role_table_grants
       WHERE grantee = 'apd_api' AND table_schema <> 'apd';
*/
