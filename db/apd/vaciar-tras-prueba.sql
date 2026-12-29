-- VACIAR EL SERVIDOR DESPUÉS DE LA PRUEBA EN EL DEFINITIVO · Acreditaciones de poda y dictaminación (esquema apd).
-- El SIA no tiene un ambiente de pruebas aparte: se prueba en el servidor definitivo con datos ficticios y después se
-- deja en blanco con este guion, sin bandera de «es prueba» en las tablas (guía del SIA vigente; decisión de Liber del
-- 13/12/2026, auditoría del 12/12, D1-06). Se corre UNA vez, como quien administra la base (la dueña de las tablas),
-- después de sacar un respaldo:
--
--   psql -d <base> -v ON_ERROR_STOP=on -v confirmar=VACIAR-APD -f vaciar-tras-prueba.sql
--
-- No va en instalar.sql ni por el mecanismo con que el SIA aplica los guiones (que no pasa variables).
-- Sin la confirmación no toca nada. Va en una sola transacción: o se vacía todo o nada.
--
-- Borra la operación: personas, fotografías, sesiones, solicitudes, revisiones, citas, documentos, grupos,
-- inscripciones, asistencia, exámenes, facturas, acreditaciones, reposiciones y los contadores de folios (los folios vuelven a
-- empezar en 1); del catálogo, sólo las instituciones y carreras que escribieron las personas (sin clave o sin
-- clasificar); de la bitácora, sólo lo que habla de lo borrado.
-- Conserva: parámetros, cursos, cuotas, la reducción anual, requisitos, el material de estudio, las instituciones con clave, las carreras
-- clasificadas, el registro de migraciones y la bitácora de los catálogos.
-- Toda tabla del esquema está en una de dos listas, la que se vacía o la que se conserva: si aparece una sin clasificar, el
-- guion se detiene sin vaciar nada (auditoría del 29/12/2026, E2-01: la tabla de facturas no estaba en ninguna).
-- La constancia queda en apd.vaciado (no en la bitácora, que sólo guarda la operación real).
--
-- Sin sello de datos: hoy ningún cliente guarda operaciones para mandarlas después (operar sin internet, P218, quedó
-- para después). Si eso cambia, este guion debe agregar el sello ordenado en el tiempo de la guía del SIA.
--
-- Los archivos en disco (fotografías, documentos, facturas, actas) no los borra la base: su carpeta se vacía en ese mismo momento.
-- Prueba: herramientas/probar-vaciado.sh (la corre herramientas/probar-base.sh).

\set ON_ERROR_STOP on
\if :{?confirmar}
\else
  -- Sale con error: con \echo y \quit saldría con 0 y se podría tomar por un vaciado hecho
  DO $$ BEGIN RAISE EXCEPTION 'No se vació nada: falta -v confirmar=VACIAR-APD'; END $$;
  \quit
\endif
BEGIN;
-- La confirmación vale sólo dentro de esta transacción
SELECT set_config('apd.confirmar_vaciado', :'confirmar', true);

DO $$
DECLARE
  -- De las hijas a las madres; TRUNCATE de todas juntas resuelve las llaves que se cruzan (solicitud y acreditación)
  operacion text[] := ARRAY['correccion', 'examen', 'asistencia', 'inscripcion', 'documento', 'revision', 'cita', 'reposicion',
                            'sesion_solicitante', 'fotografia', 'grupo', 'solicitud', 'acreditacion', 'solicitante',
                            'folio_contador', 'ampliacion_correccion', 'falla_sistema', 'factura'];
  -- Lo que se queda. De organizacion, carrera, catalogo_alias y bitacora se borra más abajo sólo lo que nació de la operación
  conserva text[] := ARRAY['parametro', 'curso', 'cuota', 'reduccion_cuota', 'requisito', 'requisito_curso', 'material_estudio', 'organizacion',
                           'carrera', 'catalogo_alias', 'dia_inhabil', 'dato_corregible', 'migraciones', 'bitacora', 'vaciado'];
  sin_clasificar text;
  t text;
  n bigint;
  registros jsonb := '{}';
  n_bitacora integer;
BEGIN
  IF current_setting('apd.confirmar_vaciado', true) IS DISTINCT FROM 'VACIAR-APD' THEN
    RAISE EXCEPTION 'No se vació nada: la confirmación debe ser exactamente VACIAR-APD';
  END IF;

  SELECT string_agg(c.relname, ', ' ORDER BY c.relname) INTO sin_clasificar FROM pg_class c
   WHERE c.relnamespace = 'apd'::regnamespace AND c.relkind IN ('r', 'p') AND c.relname <> ALL (operacion || conserva);
  IF sin_clasificar IS NOT NULL THEN
    RAISE EXCEPTION 'No se vació nada: falta decir si se vacía o se conserva: %', sin_clasificar;
  END IF;

  FOREACH t IN ARRAY operacion LOOP
    EXECUTE format('SELECT count(*) FROM apd.%I', t) INTO n;
    registros := registros || jsonb_build_object(t, n);
  END LOOP;
  SELECT count(*) INTO n FROM apd.organizacion WHERE clave IS NULL;
  registros := registros || jsonb_build_object('organizacion', n);
  SELECT count(*) INTO n FROM apd.carrera WHERE grupo IS NULL;
  registros := registros || jsonb_build_object('carrera', n);

  -- TRUNCATE no dispara las reglas por renglón de cada tabla (que impiden borrar lo emitido): sólo la dueña puede
  EXECUTE 'TRUNCATE ' || (SELECT string_agg(format('apd.%I', x), ', ') FROM unnest(operacion) x);
  -- Lo que se conserva y estaba juntado con algo que se borra deja de apuntarle (pantalla «Catálogos», 15/12/2026); las
  -- reglas de los catálogos piden el perfil de administración y no se deshace una fusión: se apagan sólo aquí
  ALTER TABLE apd.organizacion DISABLE TRIGGER organizacion_cambio;
  ALTER TABLE apd.organizacion DISABLE TRIGGER organizacion_cambiada;
  ALTER TABLE apd.carrera DISABLE TRIGGER carrera_cambio;
  ALTER TABLE apd.carrera DISABLE TRIGGER carrera_cambiada;
  UPDATE apd.organizacion o SET fusionada_en = NULL
   WHERE o.clave IS NOT NULL AND o.fusionada_en IN (SELECT x.id FROM apd.organizacion x WHERE x.clave IS NULL);
  UPDATE apd.carrera c SET fusionada_en = NULL
   WHERE c.grupo IS NOT NULL AND c.fusionada_en IN (SELECT x.id FROM apd.carrera x WHERE x.grupo IS NULL);
  ALTER TABLE apd.organizacion ENABLE TRIGGER organizacion_cambio;
  ALTER TABLE apd.organizacion ENABLE TRIGGER organizacion_cambiada;
  ALTER TABLE apd.carrera ENABLE TRIGGER carrera_cambio;
  ALTER TABLE apd.carrera ENABLE TRIGGER carrera_cambiada;
  DELETE FROM apd.organizacion o WHERE o.clave IS NULL;
  DELETE FROM apd.carrera c WHERE c.grupo IS NULL;
  -- Los nombres anteriores que llevaban a lo borrado
  DELETE FROM apd.catalogo_alias a
   WHERE (a.catalogo = 'organizacion' AND NOT EXISTS (SELECT 1 FROM apd.organizacion o WHERE o.id = a.destino_id))
      OR (a.catalogo = 'carrera' AND NOT EXISTS (SELECT 1 FROM apd.carrera c WHERE c.id = a.destino_id));

  -- El disparador de inmutabilidad de la bitácora se apaga sólo dentro de esta transacción. Sólo la dueña de la tabla
  -- puede: la cuenta del servicio, no
  ALTER TABLE apd.bitacora DISABLE TRIGGER bitacora_inmutable;
  DELETE FROM apd.bitacora b
   WHERE b.entidad IN ('solicitante', 'fotografia', 'sesion_solicitante', 'solicitud', 'revision', 'cita', 'documento',
                       'grupo', 'inscripcion', 'asistencia', 'examen', 'acreditacion', 'reposicion', 'falla_sistema', 'factura')
      OR (b.entidad = 'organizacion' AND NOT EXISTS (SELECT 1 FROM apd.organizacion o WHERE o.id::text = b.entidad_id))
      OR (b.entidad = 'carrera' AND NOT EXISTS (SELECT 1 FROM apd.carrera c WHERE c.id::text = b.entidad_id));
  GET DIAGNOSTICS n_bitacora = ROW_COUNT;
  ALTER TABLE apd.bitacora ENABLE TRIGGER bitacora_inmutable;

  INSERT INTO apd.vaciado (registros, renglones_bitacora) VALUES (registros, n_bitacora);
  RAISE NOTICE 'Vaciado: % y % renglones de la bitácora. Los parámetros y los catálogos siguen.', registros, n_bitacora;
END $$;

COMMIT;

-- Lo que debe quedar: la operación en 0 y la constancia
SELECT (SELECT count(*) FROM apd.solicitud) AS solicitudes, (SELECT count(*) FROM apd.solicitante) AS personas,
       (SELECT renglones_bitacora FROM apd.vaciado ORDER BY hecho_en DESC LIMIT 1) AS bitacora_borrada;
