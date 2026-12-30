-- REGLAS DEL ESQUEMA apd. Lo corre quien administra la base, dentro de instalar.sql, después de las tablas.
--
-- Aquí vive lo que debe valer siempre, aunque alguien escriba sin pasar por la aplicación (guía SIA,
-- sección 3): folios, vigencia, estados de la solicitud y del grupo, cupos, asistencia y examen, y la
-- bitácora de cada cambio. Cada regla cita la decisión de docs/DECISIONES.md de donde sale.
--
-- Errores. Toda regla incumplida se levanta con apd.error(codigo, mensaje): el mensaje es para la persona,
-- en español; el código viaja en HINT con el prefijo «apd:» para que el backend responda { codigo, mensaje }.
--
-- Contexto de quien escribe. El backend lo declara al inicio de cada transacción:
--   SELECT set_config('apd.usuario', '<cuenta>', true), set_config('apd.usuario_tipo', 'personal', true),
--          set_config('apd.procedencia', '<dirección>', true);
-- y, cuando una regla pide motivo, set_config('apd.motivo', '<texto>', true). Para el personal declara además su perfil del
-- acceso del SIA (P27: revision_cotejo, instructor, capacitacion, emision, consulta, directivo o administracion) con
-- set_config('apd.perfil', '<perfil>', true): lo piden las reglas reservadas a ciertos perfiles (la cancelación, P120; asignar
-- la persona instructora y confirmar un grupo, del perfil capacitacion: ajustes del equipo, 25/10/2026).
-- Para la persona solicitante declara además el id de su cuenta, set_config('apd.solicitante_id', '<uuid>', true): las
-- reglas de pertenencia (apd.comprobar_pertenencia, P170) lo comparan con la dueña de la fila en todo lo que la persona
-- escribe: su cuenta, su fotografía, sus solicitudes, sus documentos y sus reposiciones (decisión de Liber del 21/12/2026).
-- Lo que lee lo acota la API (sólo pide lo de la sesión).

-- ───────────────────────────── Utilidades ─────────────────────────────

CREATE FUNCTION apd.error(codigo text, mensaje text) RETURNS void
  LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = mensaje, HINT = 'apd:' || codigo;
END $$;
COMMENT ON FUNCTION apd.error(text, text) IS 'Levanta una regla incumplida con su código para el backend (HINT apd:<codigo>).';
-- Pertenencia (P170, auditoría 2026-12-12): la persona solicitante sólo toca lo suyo. Sin el id de su cuenta en el contexto
-- tampoco: la regla no supone a quién pertenece la sesión. Al personal no se le aplica (sus reglas van por perfil).
-- p_sin_sesion: lo que la persona hace antes de entrar (crear su cuenta, entrar, recuperar su contraseña); lo demás pide que
-- el servicio declare quién escribe (29/12/2026).
CREATE FUNCTION apd.comprobar_pertenencia(p_solicitante uuid, p_sin_sesion boolean DEFAULT false) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM apd.comprobar_contexto(p_sin_sesion);
  IF apd.contexto('usuario_tipo') = 'solicitante' AND apd.contexto('solicitante_id') IS DISTINCT FROM p_solicitante::text THEN
    PERFORM apd.error('no_es_de_la_persona', 'Este trámite no es de tu cuenta');
  END IF;
END $$;

CREATE FUNCTION apd.contexto(nombre text) RETURNS text
  LANGUAGE sql STABLE AS $$ SELECT coalesce(current_setting('apd.' || nombre, true), '') $$;

-- El contexto de quien escribe, completo (29/12/2026): un tipo conocido y, del personal, su cuenta. Sin tipo sólo escribe
-- quien instala o administra la base, o el servicio en lo que pasa antes de que la persona entre (p_sin_sesion).
CREATE FUNCTION apd.comprobar_contexto(p_sin_sesion boolean DEFAULT false) RETURNS void LANGUAGE plpgsql AS $$
DECLARE tipo text := apd.contexto('usuario_tipo');
BEGIN
  IF tipo NOT IN ('', 'solicitante', 'personal', 'sistema', 'migracion')
     OR (tipo = 'personal' AND btrim(apd.contexto('usuario')) = '')
     OR (tipo = '' AND NOT p_sin_sesion AND session_user = 'apd_api') THEN
    PERFORM apd.error('contexto_invalido', 'No se sabe quién hace este cambio: vuelva a entrar e inténtelo de nuevo');
  END IF;
END $$;
COMMENT ON FUNCTION apd.comprobar_contexto(boolean) IS 'Exige que el servicio declare quién escribe: un tipo conocido y, del personal, su cuenta.';

-- Número de una serie con ceros a la izquierda; si ya tiene más cifras que el largo, va completo
CREATE FUNCTION apd.con_ceros(n integer, largo integer) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT lpad(n::text, greatest(largo, length(n::text)), '0')
$$;

-- Nombre de un estado como lo lee el personal en pantalla (los de la solicitud, como APD.ESTADOS en sitio/app/apd.js):
-- los mensajes de error no muestran la clave interna (revisión de textos, 2026-10-17).
CREATE FUNCTION apd.nombre_estado(p_estado text) RETURNS text
  LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE p_estado
    WHEN 'borrador' THEN 'Borrador'
    WHEN 'enviada' THEN 'En revisión documental'
    WHEN 'con_observaciones' THEN 'Con observaciones'
    WHEN 'validada_en_linea' THEN 'Cita asignada'
    WHEN 'lista_para_curso' THEN 'En espera de grupo'
    WHEN 'inscrita' THEN 'Con grupo asignado'
    WHEN 'aprobada' THEN 'Aprobada'
    WHEN 'acreditada' THEN 'Acreditación emitida'
    WHEN 'no_acreditada' THEN 'No acreditada'
    WHEN 'sin_derecho_examen' THEN 'Sin derecho a examen'
    WHEN 'cancelada' THEN 'Cancelada'
    WHEN 'concluida_sin_atender' THEN 'Concluida sin atender'
    WHEN 'rechazada' THEN 'Rechazada'
    WHEN 'en_integracion' THEN 'En integración'
    WHEN 'confirmado' THEN 'Confirmado'
    WHEN 'en_curso' THEN 'En curso'
    WHEN 'concluido' THEN 'Concluido'
    WHEN 'cancelado' THEN 'Cancelado'
    WHEN 'pendiente' THEN 'Por atender'
    WHEN 'en_pausa' THEN 'En pausa'
    WHEN 'atendida' THEN 'Atendida'
    WHEN 'sin_pago' THEN 'Sin pago'
    WHEN 'no_se_presento' THEN 'No se presentó'
    WHEN 'reprogramada' THEN 'Reprogramada'
    WHEN 'no_es_la_persona' THEN 'No era la persona'
    WHEN 'solicitada' THEN 'Acta en revisión'
    WHEN 'acta_aceptada' THEN 'Acta aceptada'
    WHEN 'repuesta' THEN 'Credencial repuesta'
    ELSE p_estado
  END $$;
COMMENT ON FUNCTION apd.nombre_estado(text) IS 'Nombre en pantalla de un estado de solicitud, grupo, cita o reposición, para los mensajes de error.';

CREATE FUNCTION apd.parametro_texto(p_clave text) RETURNS text
  LANGUAGE plpgsql STABLE AS $$
DECLARE v text;
BEGIN
  SELECT valor INTO v FROM apd.parametro WHERE clave = p_clave;
  IF v IS NULL THEN
    PERFORM apd.error('parametro_inexistente', format('Falta configurar el parámetro %s del sistema', p_clave));
  END IF;
  RETURN v;
END $$;

-- ¿Quien escribe es del personal con uno de los perfiles de ese parámetro (perfiles_*, separados por coma)? Las reglas
-- nombran a quién sí puede: un perfil que no está en la lista, o ninguno, no pasa (24/12/2026).
CREATE FUNCTION apd.perfil_en(p_parametro text) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT apd.contexto('usuario_tipo') = 'personal' AND apd.contexto('perfil') <> ''
     AND apd.contexto('perfil') = ANY (string_to_array(replace(apd.parametro_texto(p_parametro), ' ', ''), ','))
$$;
COMMENT ON FUNCTION apd.perfil_en(text) IS 'Quien escribe es del personal con uno de los perfiles del parámetro indicado (perfiles_*).';

-- La hora del sistema. En una base de pruebas se puede simular (apd.ahora_simulado) para probar plazos y
-- vigencias con fechas movidas, como pide la guía (sección 8). Si la base es de producción, simular es un
-- error, no algo que se ignore en silencio.
--
-- Qué base es lo dice apd.entorno(), que se instala devolviendo «produccion». Sólo quien administra la base
-- puede reemplazarla (la cuenta del servicio no es dueña de funciones), y sólo una base de pruebas lo hace
-- (herramientas/probar-base.sh). Por eso no es un parámetro de la tabla: la aplicación podría cambiarlo.
CREATE FUNCTION apd.entorno() RETURNS text
  LANGUAGE sql STABLE AS $$ SELECT 'produccion'::text $$;

CREATE FUNCTION apd.ahora() RETURNS timestamptz
  LANGUAGE plpgsql STABLE AS $$
DECLARE simulado text := apd.contexto('ahora_simulado');
BEGIN
  IF simulado = '' THEN
    RETURN now();
  END IF;
  IF apd.entorno() <> 'pruebas' THEN
    PERFORM apd.error('simulacion_prohibida', 'La hora simulada solo existe en una base de pruebas');
  END IF;
  RETURN simulado::timestamptz;
END $$;
COMMENT ON FUNCTION apd.ahora() IS 'now(), o la hora simulada en el entorno de pruebas. Todas las reglas usan esta y no now().';

-- El día en la Ciudad de México, sin importar la zona horaria del servidor (norma 4.5: una columna, un formato).
CREATE FUNCTION apd.hoy() RETURNS date
  LANGUAGE sql STABLE AS $$ SELECT (apd.ahora() AT TIME ZONE 'America/Mexico_City')::date $$;

-- La bitácora la escriben sólo las reglas (D-13 y E2-06, auditoría 2026-10-19): la cuenta del servicio no tiene INSERT
-- sobre apd.bitacora (05-apd-rol-y-permisos.sql). Esta función escribe con los permisos de quien instala (SECURITY
-- DEFINER, con search_path fijo) y sólo cuando la llama un disparador (pg_trigger_depth() > 0): nadie la llama directo
-- para fabricar renglones. Quién, cuándo y desde dónde no son parámetros: los pone apd.bitacora_alta.
CREATE FUNCTION apd.registrar(p_accion text, p_entidad text, p_entidad_id text, p_detalle text DEFAULT '')
  RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = apd, pg_temp AS $$
BEGIN
  IF pg_trigger_depth() = 0 THEN
    PERFORM apd.error('bitacora_directa', 'La bitácora solo la escriben las reglas de la base');
  END IF;
  PERFORM apd.comprobar_contexto(true);
  INSERT INTO apd.bitacora (accion, entidad, entidad_id, detalle)
  VALUES (p_accion, p_entidad, p_entidad_id, coalesce(p_detalle, ''));
END $$;

-- Cada renglón nuevo de la bitácora lleva la fecha de la base y quién y desde dónde según el contexto de la transacción,
-- aunque quien inserta (también la administración) mande otra cosa
CREATE FUNCTION apd.bitacora_alta() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE tipo text := apd.contexto('usuario_tipo');
BEGIN
  NEW.id := gen_random_uuid();
  NEW.fecha := apd.ahora();
  NEW.usuario := apd.contexto('usuario');
  NEW.usuario_tipo := CASE WHEN tipo = '' THEN 'sistema' ELSE tipo END;
  NEW.procedencia := apd.contexto('procedencia');
  RETURN NEW;
END $$;
CREATE TRIGGER bitacora_alta BEFORE INSERT ON apd.bitacora
  FOR EACH ROW EXECUTE FUNCTION apd.bitacora_alta();

-- Las reglas que corren con los permisos de quien instala (SECURITY DEFINER) son sólo de sus tablas: cada una lo comprueba
-- al empezar. Además, la cuenta del servicio no las puede llamar (05-apd-rol-y-permisos.sql).
CREATE FUNCTION apd.comprobar_tabla(p_tabla oid, VARIADIC p_tablas regclass[]) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_tabla <> ALL (p_tablas::oid[]) THEN
    PERFORM apd.error('disparador_ajeno', 'Esta regla es solo de su tabla');
  END IF;
END $$;

-- El texto sin sus acentos, diéresis, cedillas o tildes, sean cuales sean (á, ü, ç, ã, ö): cada letra se separa de su signo y
-- el signo se quita, igual que la pantalla (29/12/2026)
CREATE FUNCTION apd.sin_acentos(t text) RETURNS text
  LANGUAGE sql IMMUTABLE AS $$ SELECT regexp_replace(normalize(t, NFD), '[\u0300-\u036f]', '', 'g') $$;

-- Nombre comparable: sin acentos, minúsculas, sin puntuación y sin espacios dobles («C.F.E.» = «CFE»).
CREATE FUNCTION apd.normalizar(t text) RETURNS text
  LANGUAGE sql IMMUTABLE AS $$
  SELECT trim(regexp_replace(regexp_replace(
           lower(apd.sin_acentos(t)),
           '[^a-z0-9 ]', '', 'g'), '\s+', ' ', 'g'))
$$;

-- Folios y números de expediente: un contador por serie y año, avanzado en un solo paso para que dos altas simultáneas nunca
-- reciban el mismo número. SECURITY DEFINER: la cuenta del servicio no toca folio_contador directamente, y tampoco puede
-- llamar esta función (decisión 6, 2026-10-19: sin EXECUTE): la llaman sólo las reglas que dan de alta solicitudes, grupos
-- y acreditaciones, que corren con los permisos de quien instala (SECURITY DEFINER, search_path fijo).
CREATE FUNCTION apd.siguiente_folio(p_serie text, p_anio smallint) RETURNS integer
  LANGUAGE sql SECURITY DEFINER SET search_path = apd, pg_temp AS $$
  INSERT INTO apd.folio_contador AS f (serie, anio, ultimo) VALUES (p_serie, p_anio, 1)
  ON CONFLICT (serie, anio) DO UPDATE SET ultimo = f.ultimo + 1
  RETURNING ultimo
$$;

-- ───────────────────────────── Parámetros y cursos ─────────────────────────────
-- Editables por la administración (decisión: cupos 10–25 editables). Cada cambio, a la bitácora.

CREATE FUNCTION apd.parametro_cambio() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  perfil text := apd.contexto('perfil');
  motivo text := btrim(apd.contexto('motivo'));
  fundamento text := btrim(apd.contexto('fundamento'));
  par text;
  dia date;
BEGIN
  PERFORM apd.comprobar_contexto();
  -- La clave, el nombre, el nivel, el apartado y la forma los pone la instalación (04); la cuenta del servicio sólo
  -- cambia el valor (05), así que basta revisar el valor
  IF NEW.valor IS NOT DISTINCT FROM OLD.valor THEN
    NEW.actualizado_en := OLD.actualizado_en;
    RETURN NEW;
  END IF;
  -- Niveles de la configuración (decisiones de Liber del 13/12/2026). C: no se cambia desde la plataforma; sólo una
  -- versión nueva del sistema, que corre sin el contexto de una petición (sin usuario_tipo ni perfil). Entre ellos, los
  -- que deciden permisos y el bloqueo de la cuenta (antes sólo de administración, E1-01).
  IF OLD.nivel = 'C' THEN
    IF apd.contexto('usuario_tipo') <> '' OR perfil <> '' THEN
      PERFORM apd.error('parametro_no_editable', 'Este valor no se cambia desde la plataforma: lo cambia una versión nueva del sistema');
    END IF;
  ELSE
    -- A: la administración; capacitación, sólo horarios y lugares del curso y del examen. B: sólo la administración.
    IF apd.contexto('usuario_tipo') <> 'personal'
       OR NOT (perfil = 'administracion' OR (perfil = 'capacitacion' AND OLD.nivel = 'A' AND OLD.tema = 'curso_examen')) THEN
      PERFORM apd.error('parametro_sin_permiso', CASE WHEN OLD.nivel = 'B'
        THEN 'Este plazo de los lineamientos solo lo cambia el perfil de administración'
        ELSE 'Este valor lo cambia el perfil de administración; capacitación, solo los horarios y lugares del curso y del examen' END);
    END IF;
    IF motivo = '' THEN
      PERFORM apd.error('parametro_sin_motivo', 'Escriba el motivo del cambio: queda en el historial');
    END IF;
    IF OLD.nivel = 'B' AND fundamento = '' THEN
      PERFORM apd.error('parametro_sin_fundamento', 'Un plazo o umbral de los lineamientos se cambia con el acuerdo publicado en la Gaceta Oficial que lo funda: escríbalo');
    END IF;
  END IF;
  -- La forma del valor, para que la regla que lo lee no falle
  IF NOT (CASE OLD.tipo
       WHEN 'entero' THEN NEW.valor ~ '^[0-9]{1,9}$'
       WHEN 'hora' THEN NEW.valor ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       WHEN 'hora_opcional' THEN NEW.valor = '' OR NEW.valor ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       WHEN 'rfc_opcional' THEN btrim(NEW.valor) = '' OR apd.rfc_valido(upper(btrim(NEW.valor)))
       WHEN 'periodo_opcional' THEN NEW.valor = '' OR NEW.valor ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2} ([01][0-9]|2[0-3]):[0-5][0-9]-([01][0-9]|2[0-3]):[0-5][0-9]$'
       WHEN 'lista' THEN NEW.valor ~ '^[a-z_]+(,[a-z_]+)*$'
       ELSE btrim(NEW.valor) <> '' END) THEN
    PERFORM apd.error('parametro_forma', format('%s: %s', coalesce(nullif(OLD.nombre, ''), OLD.clave), CASE OLD.tipo
      WHEN 'entero' THEN 'escriba un número entero, sin puntos ni comas'
      WHEN 'hora' THEN 'escriba la hora como HH:MM, de 00:00 a 23:59'
      WHEN 'hora_opcional' THEN 'escriba la hora como HH:MM, o déjela vacía'
      WHEN 'rfc_opcional' THEN 'escriba un RFC válido, o déjelo vacío para no revisarlo'
      WHEN 'periodo_opcional' THEN 'escriba el día y las horas de inicio y de fin, o déjelo vacío'
      WHEN 'lista' THEN 'escriba las claves separadas por coma, sin espacios'
      ELSE 'no puede quedar vacío' END));
  END IF;
  -- Cada número, entre su mínimo y su máximo (apd.parametro.minimo y maximo, 29/12/2026): un error de dedo no cambia el
  -- trámite de todos. Los tamaños se guardan en bytes y se dicen en MB
  IF OLD.tipo = 'entero' AND NEW.valor::integer NOT BETWEEN OLD.minimo AND OLD.maximo THEN
    PERFORM apd.error('parametro_forma', CASE WHEN OLD.clave LIKE '%\_bytes'
      THEN format('%s: entre %s y %s MB', OLD.nombre, OLD.minimo / 1048576, OLD.maximo / 1048576)
      ELSE format('%s: entre %s y %s', OLD.nombre, OLD.minimo, OLD.maximo) END);
  END IF;
  -- El mantenimiento programado (27/12/2026): un solo día, que no haya pasado, y termina después de empezar
  IF OLD.tipo = 'periodo_opcional' AND NEW.valor <> '' THEN
    BEGIN
      dia := left(NEW.valor, 10)::date;
    EXCEPTION WHEN datetime_field_overflow THEN dia := NULL; -- 30 de febrero
    END;
    IF dia IS NULL OR dia < apd.hoy() THEN
      PERFORM apd.error('parametro_forma', format('%s: el día debe ser hoy o uno posterior', OLD.nombre));
    END IF;
    IF substr(NEW.valor, 12, 5) >= substr(NEW.valor, 18, 5) THEN
      PERFORM apd.error('parametro_horas', 'La hora de inicio debe ser anterior a la de fin');
    END IF;
  END IF;
  -- Las horas que van en pareja: la de inicio antes que la de fin
  par := CASE NEW.clave WHEN 'curso_hora_entrada' THEN 'curso_hora_salida' WHEN 'curso_hora_salida' THEN 'curso_hora_entrada'
                        WHEN 'cita_hora_desde' THEN 'cita_hora_hasta' WHEN 'cita_hora_hasta' THEN 'cita_hora_desde' END;
  IF par IS NOT NULL AND (CASE WHEN NEW.clave IN ('curso_hora_entrada', 'cita_hora_desde')
                               THEN NEW.valor::time >= apd.parametro_texto(par)::time
                               ELSE NEW.valor::time <= apd.parametro_texto(par)::time END) THEN
    PERFORM apd.error('parametro_horas', 'La hora de inicio debe ser anterior a la de fin');
  END IF;
  NEW.actualizado_en := apd.ahora();
  NEW.actualizado_por := apd.contexto('usuario');
  PERFORM apd.registrar('cambio_parametro', 'parametro', NEW.clave,
    concat_ws(' · ', format('%s → %s', OLD.valor, NEW.valor), 'Motivo: ' || nullif(motivo, ''), 'Fundamento: ' || nullif(fundamento, '')));
  RETURN NEW;
END $$;
CREATE TRIGGER parametro_cambio BEFORE UPDATE ON apd.parametro
  FOR EACH ROW EXECUTE FUNCTION apd.parametro_cambio();

CREATE FUNCTION apd.curso_cambio() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.actualizado_en := apd.ahora();
  -- Costo del curso (decisión 2026-10-14): lo actualiza la administración, con motivo, cuando la Gaceta
  -- Oficial publica uno nuevo; cada curso tiene el suyo. Queda en la bitácora con la publicación que lo fija. Las solicitudes que
  -- ya tienen cita conservan el monto que se les indicó (apd.solicitud.pago_monto).
  IF (NEW.pago_monto, NEW.pago_fundamento, NEW.pago_vigente_desde)
     IS DISTINCT FROM (OLD.pago_monto, OLD.pago_fundamento, OLD.pago_vigente_desde) THEN
    IF apd.contexto('usuario_tipo') <> 'personal' OR apd.contexto('perfil') <> 'administracion' THEN
      PERFORM apd.error('monto_de_personal', 'El costo del curso solo lo actualiza el perfil de administración');
    END IF;
    IF btrim(apd.contexto('motivo')) = '' THEN
      PERFORM apd.error('monto_sin_motivo', 'Escriba el motivo del cambio: queda en el historial');
    END IF;
    IF btrim(coalesce(NEW.pago_fundamento, '')) = '' THEN
      PERFORM apd.error('monto_sin_fundamento', 'El costo se cambia con la publicación de la Gaceta Oficial que lo fija: escríbala');
    END IF;
    PERFORM apd.registrar('cambio_monto', 'curso', NEW.tipo_acreditacion || '/' || NEW.modalidad,
      format('%s → %s desde %s. %s', coalesce(OLD.pago_monto::text, 'sin monto'), coalesce(NEW.pago_monto::text, 'sin monto'),
             coalesce(NEW.pago_vigente_desde::text, '—'), coalesce(NEW.pago_fundamento, '')));
  END IF;
  -- El nombre, la duración, la asistencia, la calificación mínima, el concepto de pago y si está activo: sólo la
  -- administración, con motivo (decisión de Liber del 29/12/2026)
  IF (NEW.nombre, NEW.dias_duracion, NEW.dias_minimos_asistencia, NEW.calificacion_minima, NEW.pago_concepto, NEW.activo)
     IS DISTINCT FROM (OLD.nombre, OLD.dias_duracion, OLD.dias_minimos_asistencia, OLD.calificacion_minima, OLD.pago_concepto, OLD.activo) THEN
    IF apd.contexto('usuario_tipo') <> 'personal' OR apd.contexto('perfil') <> 'administracion' THEN
      PERFORM apd.error('curso_sin_permiso', 'La duración, la asistencia, la calificación mínima y los demás datos de un curso solo los cambia el perfil de administración');
    END IF;
    IF btrim(apd.contexto('motivo')) = '' THEN
      PERFORM apd.error('curso_sin_motivo', 'Escriba el motivo del cambio: queda en el historial');
    END IF;
  END IF;
  -- Los cupos de cada curso (configuración, bloque 5; decisión de Liber del 13/12/2026: nivel B): sólo la administración,
  -- con motivo y con el acuerdo de la Gaceta que los funda, como un plazo de los lineamientos
  IF (NEW.cupo_minimo, NEW.cupo_maximo) IS DISTINCT FROM (OLD.cupo_minimo, OLD.cupo_maximo) THEN
    IF apd.contexto('usuario_tipo') <> 'personal' OR apd.contexto('perfil') <> 'administracion' THEN
      PERFORM apd.error('cupo_curso_sin_permiso', 'Los cupos de un curso solo los cambia el perfil de administración');
    END IF;
    IF btrim(apd.contexto('motivo')) = '' THEN
      PERFORM apd.error('cupo_curso_sin_motivo', 'Escriba el motivo del cambio: queda en el historial');
    END IF;
    IF btrim(apd.contexto('fundamento')) = '' THEN
      PERFORM apd.error('cupo_curso_sin_fundamento', 'Los cupos se cambian con el acuerdo publicado en la Gaceta Oficial que los funda: escríbalo');
    END IF;
  END IF;
  -- Duración, asistencia, calificación y cupos aplican a los grupos que se creen desde ahora: cada grupo guarda los suyos
  -- al crearse (apd.grupo_alta), así que los ya creados no cambian de reglas a la mitad (configuración, 13/12/2026)
  PERFORM apd.registrar('cambio_curso', 'curso', NEW.tipo_acreditacion || '/' || NEW.modalidad,
    concat_ws(' · ', format('duración %s→%s; asistencia %s→%s; calificación %s→%s; cupo %s-%s→%s-%s; activo %s→%s',
      OLD.dias_duracion, NEW.dias_duracion, OLD.dias_minimos_asistencia, NEW.dias_minimos_asistencia,
      OLD.calificacion_minima, NEW.calificacion_minima, OLD.cupo_minimo, OLD.cupo_maximo,
      NEW.cupo_minimo, NEW.cupo_maximo, OLD.activo, NEW.activo),
      'Motivo: ' || nullif(btrim(apd.contexto('motivo')), ''), 'Fundamento: ' || nullif(btrim(apd.contexto('fundamento')), '')));
  RETURN NEW;
END $$;
CREATE TRIGGER curso_cambio BEFORE UPDATE ON apd.curso
  FOR EACH ROW EXECUTE FUNCTION apd.curso_cambio();

-- Cuotas que no son de un curso (la reposición de la credencial, P140, sesión de trabajo del 23/10/2026): como el costo
-- de cada curso, el monto lo actualiza el personal con la publicación que lo fija y desde cuándo aplica (cambia cada año);
-- queda en la bitácora. Una reposición con el acta ya aceptada conserva el monto que se le indicó (apd.reposicion.pago_monto).
CREATE FUNCTION apd.cuota_cambio() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.actualizado_en := apd.ahora();
  IF (NEW.concepto, NEW.monto, NEW.fundamento, NEW.vigente_desde) IS DISTINCT FROM (OLD.concepto, OLD.monto, OLD.fundamento, OLD.vigente_desde) THEN
    IF apd.contexto('usuario_tipo') <> 'personal' OR apd.contexto('perfil') <> 'administracion' THEN
      PERFORM apd.error('cuota_de_personal', 'La cuota solo la actualiza el perfil de administración');
    END IF;
    IF btrim(apd.contexto('motivo')) = '' THEN
      PERFORM apd.error('monto_sin_motivo', 'Escriba el motivo del cambio: queda en el historial');
    END IF;
    IF btrim(coalesce(NEW.fundamento, '')) = '' THEN
      PERFORM apd.error('monto_sin_fundamento', 'La cuota se cambia con la publicación de la Gaceta Oficial que la fija: escríbala');
    END IF;
    PERFORM apd.registrar('cambio_monto', 'cuota', NEW.clave,
      format('%s → %s desde %s. %s · Motivo: %s', coalesce(OLD.monto::text, 'sin monto'), coalesce(NEW.monto::text, 'sin monto'),
             coalesce(NEW.vigente_desde::text, '—'), coalesce(NEW.fundamento, ''), btrim(apd.contexto('motivo'))));
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER cuota_cambio BEFORE UPDATE ON apd.cuota
  FOR EACH ROW EXECUTE FUNCTION apd.cuota_cambio();

-- Reducción de la cuota de los cursos para el personal de la Secretaría (Liber, 29/12/2026): «es un valor que cambia cada
-- año» y lo autoriza un oficio. La registra la administración, una por año; corregirla pide el motivo y no toca los montos
-- que ya se indicaron (apd.solicitud.pago_monto). Al vencer, sin una nueva, se cobra la cuota completa.
CREATE FUNCTION apd.es_de_la_secretaria(p_organizacion uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM apd.organizacion o WHERE o.id = p_organizacion AND (o.clave = 'sedema' OR o.clave LIKE 'sedema\_%'))
$$;
CREATE FUNCTION apd.reduccion_cuota_cambio() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM apd.comprobar_contexto();
  IF apd.contexto('usuario_tipo') <> 'personal' OR apd.contexto('perfil') <> 'administracion' THEN
    PERFORM apd.error('reduccion_de_administracion', 'La reducción de la cuota la registra el perfil de administración');
  END IF;
  NEW.oficio := btrim(coalesce(NEW.oficio, ''));
  IF NEW.oficio = '' THEN
    PERFORM apd.error('reduccion_sin_oficio', 'Escriba el oficio que autoriza la reducción, con su número y su fecha');
  END IF;
  IF NEW.porcentaje IS NULL OR NEW.porcentaje NOT BETWEEN 1 AND 99 THEN
    PERFORM apd.error('reduccion_porcentaje', 'El porcentaje es un número entero de 1 a 99');
  END IF;
  IF NEW.vigente_desde IS NULL OR NEW.vigente_hasta IS NULL OR NEW.vigente_desde > NEW.vigente_hasta
     OR extract(year FROM NEW.vigente_desde) <> extract(year FROM NEW.vigente_hasta) THEN
    PERFORM apd.error('reduccion_vigencia', 'La vigencia empieza y termina en el mismo año, y el primer día no es posterior al último');
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.anio := extract(year FROM NEW.vigente_desde);
    IF NEW.vigente_hasta < apd.hoy() THEN
      PERFORM apd.error('reduccion_pasada', 'Esa vigencia ya terminó: registre la de este año o la del siguiente');
    END IF;
    -- No se borra ni cambia de año: un año escrito por error quedaría para siempre
    IF NEW.anio > extract(year FROM apd.hoy()) + 1 THEN
      PERFORM apd.error('reduccion_muy_lejana', 'Registre la de este año o la del siguiente');
    END IF;
    IF EXISTS (SELECT 1 FROM apd.reduccion_cuota WHERE anio = NEW.anio) THEN
      PERFORM apd.error('reduccion_repetida', format('La reducción de %s ya está registrada: corríjala', NEW.anio));
    END IF;
  ELSE
    IF NEW.anio <> OLD.anio OR extract(year FROM NEW.vigente_desde) <> OLD.anio THEN
      PERFORM apd.error('reduccion_otro_anio', format('Esta es la reducción de %s: la de otro año se registra aparte', OLD.anio));
    END IF;
    IF (NEW.porcentaje, NEW.vigente_desde, NEW.vigente_hasta, NEW.oficio)
       IS NOT DISTINCT FROM (OLD.porcentaje, OLD.vigente_desde, OLD.vigente_hasta, OLD.oficio) THEN
      RETURN OLD;
    END IF;
    IF btrim(apd.contexto('motivo')) = '' THEN
      PERFORM apd.error('reduccion_sin_motivo', 'Escriba el motivo del cambio: queda en el historial');
    END IF;
  END IF;
  NEW.actualizada_por := apd.contexto('usuario');
  NEW.actualizada_en := apd.ahora();
  PERFORM apd.registrar('reduccion_cuota', 'reduccion_cuota', NEW.anio::text, concat_ws(' · ',
    CASE WHEN TG_OP = 'UPDATE' THEN format('%s %% del %s al %s →', OLD.porcentaje, to_char(OLD.vigente_desde, 'DD/MM/YYYY'), to_char(OLD.vigente_hasta, 'DD/MM/YYYY')) END,
    format('%s %% del %s al %s', NEW.porcentaje, to_char(NEW.vigente_desde, 'DD/MM/YYYY'), to_char(NEW.vigente_hasta, 'DD/MM/YYYY')),
    'Oficio: ' || NEW.oficio, 'Motivo: ' || CASE WHEN TG_OP = 'UPDATE' THEN btrim(apd.contexto('motivo')) END));
  RETURN NEW;
END $$;
CREATE TRIGGER reduccion_cuota_cambio BEFORE INSERT OR UPDATE ON apd.reduccion_cuota
  FOR EACH ROW EXECUTE FUNCTION apd.reduccion_cuota_cambio();

-- Qué pide cada curso (apd.requisito_curso): agregar, quitar o cambiar un requisito cambia lo que se exige a cada
-- solicitud, así que queda en la bitácora con lo que había (E2-04, auditoría 2026-10-19). El disparador se crea en
-- 04-apd-catalogos.sql, después del catálogo inicial, para que la instalación no llene la bitácora.
-- Sólo la administración, con motivo (decisión de Liber del 29/12/2026); igual los datos de cada requisito (apd.requisito).
CREATE FUNCTION apd.requisito_permiso() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF apd.contexto('usuario_tipo') <> 'personal' OR apd.contexto('perfil') <> 'administracion' THEN
    PERFORM apd.error('requisito_sin_permiso', 'Los requisitos de los cursos solo los cambia el perfil de administración');
  END IF;
  IF btrim(apd.contexto('motivo')) = '' THEN
    PERFORM apd.error('requisito_sin_motivo', 'Escriba el motivo del cambio: queda en el historial');
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE FUNCTION apd.requisito_registrar() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE cambios text;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    SELECT string_agg(format('%s «%s» → «%s»', n.key, coalesce(o.value, ''), coalesce(n.value, '')), '; ' ORDER BY n.key) INTO cambios
      FROM jsonb_each_text(to_jsonb(NEW)) n JOIN jsonb_each_text(to_jsonb(OLD)) o USING (key) WHERE n.value IS DISTINCT FROM o.value;
    IF cambios IS NULL THEN RETURN NULL; END IF;
  END IF;
  PERFORM apd.registrar(CASE TG_OP WHEN 'INSERT' THEN 'requisito_agregado' ELSE 'requisito_cambiado' END, 'requisito', NEW.clave,
    concat_ws(' · ', NEW.nombre, cambios, 'Motivo: ' || btrim(apd.contexto('motivo'))));
  RETURN NULL;
END $$;
CREATE FUNCTION apd.requisito_curso_registrar() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r apd.requisito_curso := CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
BEGIN
  PERFORM apd.registrar(CASE TG_OP WHEN 'INSERT' THEN 'requisito_agregado' WHEN 'DELETE' THEN 'requisito_quitado' ELSE 'requisito_cambiado' END,
    'curso', r.tipo_acreditacion || '/' || r.modalidad,
    CASE TG_OP
      WHEN 'INSERT' THEN format('%s · orden %s · %s', NEW.requisito, NEW.orden, CASE WHEN NEW.obligatorio THEN 'obligatorio' ELSE 'si aplica' END)
      WHEN 'DELETE' THEN format('%s · orden %s · %s', OLD.requisito, OLD.orden, CASE WHEN OLD.obligatorio THEN 'obligatorio' ELSE 'si aplica' END)
      ELSE concat_ws('; ', NEW.requisito,
        CASE WHEN NEW.orden IS DISTINCT FROM OLD.orden THEN format('orden %s → %s', OLD.orden, NEW.orden) END,
        CASE WHEN NEW.obligatorio IS DISTINCT FROM OLD.obligatorio THEN format('obligatorio %s → %s', OLD.obligatorio, NEW.obligatorio) END,
        CASE WHEN NEW.nota IS DISTINCT FROM OLD.nota THEN format('nota «%s» → «%s»', OLD.nota, NEW.nota) END)
    END || coalesce(' · Motivo: ' || nullif(btrim(apd.contexto('motivo')), ''), ''));
  RETURN NULL;
END $$;

-- ───────────────────────────── Organizaciones ─────────────────────────────

CREATE FUNCTION apd.organizacion_normalizar() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.nombre := regexp_replace(trim(NEW.nombre), '\s+', ' ', 'g');
  NEW.nombre_normalizado := apd.normalizar(NEW.nombre);
  IF NEW.nombre_normalizado = '' THEN
    PERFORM apd.error('organizacion_sin_nombre', 'La organización necesita un nombre');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER organizacion_normalizar BEFORE INSERT OR UPDATE OF nombre ON apd.organizacion
  FOR EACH ROW EXECUTE FUNCTION apd.organizacion_normalizar();

-- ───────────────────────────── Carreras y perfil del dictaminador ─────────────────────────────

CREATE FUNCTION apd.carrera_normalizar() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.nombre := regexp_replace(trim(NEW.nombre), '\s+', ' ', 'g');
  NEW.nombre_normalizado := apd.normalizar(NEW.nombre);
  IF NEW.nombre_normalizado = '' THEN
    PERFORM apd.error('carrera_sin_nombre', 'La carrera necesita un nombre');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER carrera_normalizar BEFORE INSERT OR UPDATE OF nombre ON apd.carrera
  FOR EACH ROW EXECUTE FUNCTION apd.carrera_normalizar();

-- La Secretaría clasifica en la revisión documental las carreras que escriben las personas (P62, decisión 2026-10-15):
-- sólo quien revisa (perfiles_atienden, 29/12/2026), y queda en la bitácora. Al clasificarla, las solicitudes abiertas con esa carrera recalculan su
-- perfil y su experiencia mínima; las aceptadas (principal, afín o disciplina afín) se sugieren desde entonces.
CREATE FUNCTION apd.carrera_clasificar() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.grupo IS DISTINCT FROM OLD.grupo AND NOT apd.perfil_en('perfiles_atienden') THEN
    PERFORM apd.error('clasificacion_sin_permiso', 'Las carreras las clasifica atención de trámites o la administración del sistema');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER carrera_clasificar BEFORE UPDATE OF grupo ON apd.carrera
  FOR EACH ROW EXECUTE FUNCTION apd.carrera_clasificar();

CREATE FUNCTION apd.carrera_clasificada() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.grupo IS DISTINCT FROM OLD.grupo THEN
    PERFORM apd.registrar('clasificar', 'carrera', NEW.id::text,
      format('%s: %s → %s', NEW.nombre, coalesce(OLD.grupo, 'sin clasificar'), coalesce(NEW.grupo, 'sin clasificar')));
    UPDATE apd.solicitud SET carrera = carrera
     WHERE carrera_id = NEW.id AND estado IN ('borrador', 'enviada', 'con_observaciones');
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER carrera_clasificada AFTER UPDATE OF grupo ON apd.carrera
  FOR EACH ROW EXECUTE FUNCTION apd.carrera_clasificada();

-- ===== Catálogos de empresas y carreras (pantalla «Catálogos», decisión de Liber del 15/12/2026) =====
-- Los catálogos se llenan con lo que escriben las personas. La administración los depura: corrige un nombre, junta dos
-- que son el mismo u oculta uno de la lista (activa). Cada cambio pide el motivo y queda en la bitácora. Las
-- solicitudes no se tocan (sus datos no cambian después de enviarse): un nombre que se deja de usar queda en
-- apd.catalogo_alias y lleva al renglón que lo sustituyó; uno juntado lleva a la que queda (fusionada_en).

-- El renglón vigente de un nombre escrito: el que tiene ese nombre, o al que lleva como nombre anterior, siguiendo
-- las fusiones hasta la que queda. Sin coincidencia, vacío.
CREATE FUNCTION apd.catalogo_destino(p_catalogo text, p_texto text) RETURNS uuid
  LANGUAGE plpgsql STABLE AS $$
DECLARE
  n text := apd.normalizar(coalesce(p_texto, ''));
  r uuid;
  sig uuid;
  vueltas integer := 0;
BEGIN
  IF n = '' THEN RETURN NULL; END IF;
  IF p_catalogo = 'carrera' THEN
    SELECT id INTO r FROM apd.carrera WHERE nombre_normalizado = n;
  ELSE
    SELECT id INTO r FROM apd.organizacion WHERE nombre_normalizado = n;
  END IF;
  IF r IS NULL THEN
    SELECT destino_id INTO r FROM apd.catalogo_alias WHERE catalogo = p_catalogo AND nombre_normalizado = n;
  END IF;
  LOOP
    EXIT WHEN r IS NULL OR vueltas > 20;
    IF p_catalogo = 'carrera' THEN SELECT fusionada_en INTO sig FROM apd.carrera WHERE id = r;
    ELSE SELECT fusionada_en INTO sig FROM apd.organizacion WHERE id = r; END IF;
    EXIT WHEN sig IS NULL;
    r := sig; vueltas := vueltas + 1;
  END LOOP;
  RETURN r;
END $$;
CREATE FUNCTION apd.carrera_de(p_texto text) RETURNS apd.carrera
  LANGUAGE sql STABLE AS $$ SELECT c FROM apd.carrera c WHERE c.id = apd.catalogo_destino('carrera', p_texto) $$;
-- Para la API: la organización que corresponde a un nombre escrito (antes de agregar una nueva)
CREATE FUNCTION apd.organizacion_de(p_texto text) RETURNS apd.organizacion
  LANGUAGE sql STABLE AS $$ SELECT o FROM apd.organizacion o WHERE o.id = apd.catalogo_destino('organizacion', p_texto) $$;

-- Un renglón nuevo (29/12/2026): lo que escribe una persona entra sin clave ni clasificación y a la vista; con ellas, sólo la
-- administración. Queda en la bitácora. Los disparadores se crean en 04-apd-catalogos.sql, después del catálogo inicial.
CREATE FUNCTION apd.catalogo_alta() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r jsonb := to_jsonb(NEW);
BEGIN
  PERFORM apd.comprobar_contexto();
  IF (coalesce(r ->> 'clave', r ->> 'grupo', r ->> 'fusionada_en') IS NOT NULL OR NOT NEW.activa)
     AND NOT (apd.contexto('usuario_tipo') = 'personal' AND apd.contexto('perfil') = 'administracion') THEN
    PERFORM apd.error('catalogo_sin_permiso', 'Los catálogos de empresas y carreras los depura el perfil de administración');
  END IF;
  PERFORM apd.registrar('alta', TG_ARGV[0], NEW.id::text, NEW.nombre);
  RETURN NULL;
END $$;

-- Corregir, juntar u ocultar: sólo la administración, con motivo. Juntar se hace una vez y no se deshace; la que queda
-- es otra del mismo catálogo, vigente; la juntada deja de aparecer. Un nombre corregido no puede ser el de otra.
CREATE FUNCTION apd.catalogo_cambio() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  cat text := TG_ARGV[0];
  n text;
  otra uuid;
  destino_ok boolean;
BEGIN
  IF (NEW.nombre, NEW.activa, NEW.fusionada_en, to_jsonb(NEW) ->> 'tipo')
     IS NOT DISTINCT FROM (OLD.nombre, OLD.activa, OLD.fusionada_en, to_jsonb(OLD) ->> 'tipo') THEN
    RETURN NEW;
  END IF;
  IF apd.contexto('usuario_tipo') <> 'personal' OR apd.contexto('perfil') <> 'administracion' THEN
    PERFORM apd.error('catalogo_sin_permiso', 'Los catálogos de empresas y carreras los depura el perfil de administración');
  END IF;
  IF btrim(apd.contexto('motivo')) = '' THEN
    PERFORM apd.error('catalogo_sin_motivo', 'Escriba el motivo del cambio: queda en el historial');
  END IF;
  IF OLD.fusionada_en IS NOT NULL THEN
    PERFORM apd.error('catalogo_ya_juntada', 'Ya se juntó con otra: los cambios se hacen en la que quedó');
  END IF;
  IF NEW.fusionada_en IS NOT NULL THEN
    IF NEW.nombre IS DISTINCT FROM OLD.nombre THEN
      PERFORM apd.error('catalogo_juntar_y_corregir', 'Junte primero y después corrija el nombre de la que queda');
    END IF;
    IF cat = 'carrera' THEN
      SELECT c.activa AND c.fusionada_en IS NULL INTO destino_ok FROM apd.carrera c WHERE c.id = NEW.fusionada_en;
    ELSE
      SELECT o.activa AND o.fusionada_en IS NULL AND o.tipo = OLD.tipo INTO destino_ok FROM apd.organizacion o WHERE o.id = NEW.fusionada_en;
    END IF;
    IF NOT coalesce(destino_ok, false) THEN
      PERFORM apd.error('catalogo_destino_no_valido', 'Elija una que siga en la lista (y, en las empresas, del mismo tipo)');
    END IF;
    NEW.activa := false;
  END IF;
  IF NEW.nombre IS DISTINCT FROM OLD.nombre THEN
    n := apd.normalizar(regexp_replace(trim(NEW.nombre), '\s+', ' ', 'g'));
    IF cat = 'carrera' THEN SELECT id INTO otra FROM apd.carrera WHERE nombre_normalizado = n AND id <> OLD.id;
    ELSE SELECT id INTO otra FROM apd.organizacion WHERE nombre_normalizado = n AND id <> OLD.id; END IF;
    IF otra IS NULL THEN
      SELECT destino_id INTO otra FROM apd.catalogo_alias WHERE catalogo = cat AND nombre_normalizado = n AND destino_id <> OLD.id;
    END IF;
    IF otra IS NOT NULL THEN
      PERFORM apd.error('catalogo_nombre_en_uso', 'Ese nombre ya lo tiene otra de la lista: si son la misma, júntelas');
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER organizacion_cambio BEFORE UPDATE ON apd.organizacion
  FOR EACH ROW EXECUTE FUNCTION apd.catalogo_cambio('organizacion');
CREATE TRIGGER carrera_cambio BEFORE UPDATE ON apd.carrera
  FOR EACH ROW EXECUTE FUNCTION apd.catalogo_cambio('carrera');

-- Después del cambio: el nombre anterior queda como alias; al juntar, sus alias pasan a la que queda; en carreras, las
-- solicitudes abiertas con la juntada recalculan su perfil con la clasificación de la que queda. Todo, a la bitácora.
-- SECURITY DEFINER: la cuenta del servicio no escribe apd.catalogo_alias directamente.
CREATE FUNCTION apd.catalogo_cambiado() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = apd, pg_temp AS $$
DECLARE
  cat text := TG_ARGV[0];
  motivo text := btrim(apd.contexto('motivo'));
  destino_nombre text;
BEGIN
  PERFORM apd.comprobar_tabla(TG_RELID, 'apd.organizacion', 'apd.carrera');
  IF NEW.nombre_normalizado IS DISTINCT FROM OLD.nombre_normalizado THEN
    DELETE FROM apd.catalogo_alias WHERE catalogo = cat AND nombre_normalizado = NEW.nombre_normalizado;
    INSERT INTO apd.catalogo_alias (catalogo, nombre_normalizado, destino_id) VALUES (cat, OLD.nombre_normalizado, OLD.id)
      ON CONFLICT (catalogo, nombre_normalizado) DO UPDATE SET destino_id = EXCLUDED.destino_id;
  END IF;
  IF NEW.nombre IS DISTINCT FROM OLD.nombre THEN
    PERFORM apd.registrar('corregir_nombre', cat, NEW.id::text, format('%s → %s. Motivo: %s', OLD.nombre, NEW.nombre, motivo));
  END IF;
  IF to_jsonb(NEW) ->> 'tipo' IS DISTINCT FROM to_jsonb(OLD) ->> 'tipo' THEN
    PERFORM apd.registrar('corregir_tipo', cat, NEW.id::text, format('%s: %s → %s. Motivo: %s', NEW.nombre, to_jsonb(OLD) ->> 'tipo', to_jsonb(NEW) ->> 'tipo', motivo));
  END IF;
  IF NEW.fusionada_en IS NOT NULL AND OLD.fusionada_en IS NULL THEN
    UPDATE apd.catalogo_alias SET destino_id = NEW.fusionada_en WHERE catalogo = cat AND destino_id = OLD.id;
    INSERT INTO apd.catalogo_alias (catalogo, nombre_normalizado, destino_id) VALUES (cat, OLD.nombre_normalizado, NEW.fusionada_en)
      ON CONFLICT (catalogo, nombre_normalizado) DO UPDATE SET destino_id = EXCLUDED.destino_id;
    IF cat = 'carrera' THEN
      SELECT nombre INTO destino_nombre FROM apd.carrera WHERE id = NEW.fusionada_en;
      UPDATE apd.solicitud SET carrera = carrera
       WHERE carrera_id = OLD.id AND estado IN ('borrador', 'enviada', 'con_observaciones');
    ELSE
      SELECT nombre INTO destino_nombre FROM apd.organizacion WHERE id = NEW.fusionada_en;
    END IF;
    PERFORM apd.registrar('juntar', cat, OLD.id::text, format('%s → %s. Motivo: %s', OLD.nombre, destino_nombre, motivo));
  ELSIF NEW.activa IS DISTINCT FROM OLD.activa THEN
    PERFORM apd.registrar(CASE WHEN NEW.activa THEN 'mostrar' ELSE 'ocultar' END, cat, NEW.id::text, format('%s. Motivo: %s', NEW.nombre, motivo));
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER organizacion_cambiada AFTER UPDATE OF nombre, tipo, activa, fusionada_en ON apd.organizacion
  FOR EACH ROW EXECUTE FUNCTION apd.catalogo_cambiado('organizacion');
CREATE TRIGGER carrera_cambiada AFTER UPDATE OF nombre, activa, fusionada_en ON apd.carrera
  FOR EACH ROW EXECUTE FUNCTION apd.catalogo_cambiado('carrera');

-- Perfil académico del dictaminador según los lineamientos (decisión 2026-10-15, Liber):
--   a) licenciatura titulada en Biología, Ingeniería Forestal, Ingeniería Agrónoma o carrera afín → 2 años;
--   c) carta de pasante, carrera técnica o disciplina afín → 5 años.
-- «Con licenciatura» es titulada; concluida sin título es carta de pasante. Un posgrado (maestría o doctorado, aun en
-- curso) cuenta como licenciatura titulada en su área, aunque la licenciatura sea de otra (p. ej. Química con
-- maestría en Ciencias Forestales: 2 años) (confirmado por Liber, 2026-10-15). Hasta preparatoria, o licenciatura en
-- curso o trunca: «no_cumple», que no impide enviar; lo resuelve el personal en la revisión documental.
-- Una carrera sin clasificar deja el perfil «por_clasificar»: lo resuelve la Secretaría en la revisión documental.
CREATE FUNCTION apd.perfil_academico(p_nivel text, p_estatus text, p_grupo text) RETURNS text
  LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN p_nivel IS NULL THEN NULL
    WHEN p_nivel IN ('ninguna', 'preescolar', 'primaria', 'secundaria', 'preparatoria') THEN 'no_cumple'
    WHEN p_nivel = 'tecnica' THEN 'tecnica'
    -- La situación del grado sólo se pregunta con licenciatura; con posgrado se asume titulada (decisión 2026-10-18)
    WHEN p_nivel = 'licenciatura' AND p_estatus IS NULL THEN NULL
    WHEN p_nivel = 'licenciatura' AND p_estatus IN ('en_curso', 'trunco') THEN 'no_cumple'
    WHEN p_grupo IS NULL THEN 'por_clasificar'
    WHEN p_grupo = 'no_afin' THEN 'no_cumple'
    WHEN p_nivel = 'licenciatura' AND p_estatus = 'concluido' THEN 'pasante'
    WHEN p_grupo IN ('principal', 'afin') THEN 'licenciatura_afin'
    ELSE 'disciplina_afin'
  END
$$;
CREATE FUNCTION apd.experiencia_minima(p_perfil text) RETURNS numeric
  LANGUAGE sql IMMUTABLE AS $$
  -- Sólo la licenciatura (o posgrado) en carrera principal o afín baja a 2 años; todo lo demás, incluido lo que decide el
  -- personal (por clasificar o no cumple), pide 5 (decisión 2026-10-15, Liber)
  SELECT CASE WHEN p_perfil IS NULL THEN NULL WHEN p_perfil = 'licenciatura_afin' THEN 2 ELSE 5 END::numeric
$$;

-- La base completa los estudios (poda y dictaminador, decisión 2026-10-15): liga la carrera al catálogo (si la escrita
-- no existe, la agrega sin grupo) y, en dictaminador, calcula perfil y experiencia mínima. Lo que no corresponde se
-- descarta: carrera y situación de los estudios sólo con licenciatura, maestría o doctorado (decisión 2026-10-15); el
-- nombre de la carrera técnica, sólo con carrera técnica y sin catálogo (decisión 2026-10-17).
-- Se recalcula en cada cambio, así que una carrera que la Secretaría clasifica después se refleja.
CREATE FUNCTION apd.solicitud_perfil() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE c apd.carrera;
BEGIN
  IF NEW.nivel_estudios IS NULL OR NEW.nivel_estudios NOT IN ('licenciatura', 'maestria', 'doctorado') THEN
    NEW.carrera := NULL;
  END IF;
  -- La situación del grado, sólo con licenciatura: con maestría o doctorado se asume la licenciatura titulada (2026-10-18).
  -- En poda no se pregunta (sesión de trabajo del 23/10/2026): sólo en dictaminador, donde define el perfil.
  IF NEW.nivel_estudios IS DISTINCT FROM 'licenciatura' OR NEW.tipo_acreditacion <> 'dictaminador' THEN NEW.estatus_estudios := NULL; END IF;
  IF NEW.nivel_estudios IS DISTINCT FROM 'tecnica' THEN NEW.carrera_tecnica := NULL; END IF;
  NEW.carrera_tecnica := nullif(regexp_replace(trim(coalesce(NEW.carrera_tecnica, '')), '\s+', ' ', 'g'), '');
  NEW.carrera := nullif(regexp_replace(trim(coalesce(NEW.carrera, '')), '\s+', ' ', 'g'), '');
  NEW.carrera_id := NULL;
  IF NEW.carrera IS NOT NULL THEN
    -- La que corresponde, también por un nombre anterior o una juntada (pantalla «Catálogos», 15/12/2026)
    c := apd.carrera_de(NEW.carrera);
    IF c.id IS NULL THEN
      INSERT INTO apd.carrera (nombre) VALUES (NEW.carrera) RETURNING * INTO c;
    END IF;
    NEW.carrera_id := c.id;
  END IF;
  IF NEW.tipo_acreditacion <> 'dictaminador' THEN
    NEW.perfil_academico := NULL; NEW.experiencia_minima := NULL;
    RETURN NEW;
  END IF;
  NEW.perfil_academico := apd.perfil_academico(NEW.nivel_estudios, NEW.estatus_estudios, c.grupo);
  NEW.experiencia_minima := apd.experiencia_minima(NEW.perfil_academico);
  RETURN NEW;
END $$;
CREATE TRIGGER solicitud_perfil BEFORE INSERT OR UPDATE ON apd.solicitud
  FOR EACH ROW EXECUTE FUNCTION apd.solicitud_perfil();

-- La institución es del tipo de adscripción que la persona eligió (decisiones 2026-10-15). Desde el 2026-12-11 la
-- adscripción es de cada solicitud, no de la cuenta: cambia de un trabajo a otro y se responde en cada trámite.
CREATE FUNCTION apd.comprobar_adscripcion(p_adscripcion text, p_organizacion uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_organizacion IS NOT NULL
     AND (SELECT o.tipo FROM apd.organizacion o WHERE o.id = p_organizacion) IS DISTINCT FROM p_adscripcion THEN
    PERFORM apd.error('adscripcion_no_coincide', 'La institución elegida no es del tipo de adscripción indicado');
  END IF;
END $$;

-- ───────────────────────────── Cuentas de solicitantes ─────────────────────────────

-- Expediente físico: uno por persona (por CURP), para todos sus trámites (decisión 2026-10-14, Liber).
-- Se abre al concluir su primer cotejo presencial, cuando llegan los documentos en papel; los trámites
-- siguientes usan el mismo número. SECURITY DEFINER: la cuenta del servicio no escribe el número.
CREATE FUNCTION apd.asignar_expediente(p_solicitante uuid) RETURNS text
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = apd, pg_temp AS $$
DECLARE
  n text;
  anio smallint := extract(year FROM apd.hoy())::smallint;
BEGIN
  SELECT numero_expediente INTO n FROM apd.solicitante WHERE id = p_solicitante FOR UPDATE;
  IF n IS NULL THEN
    n := 'EXP-' || anio || '-' || apd.con_ceros(apd.siguiente_folio('E', anio), 4);
    UPDATE apd.solicitante SET numero_expediente = n WHERE id = p_solicitante;
    PERFORM apd.registrar('expediente', 'solicitante', p_solicitante::text, 'Se abre el expediente físico ' || n);
  END IF;
  RETURN n;
END $$;

-- Nombre y apellidos en mayúsculas (decisión 2026-10-15, Liber), con acentos, diéresis y Ñ también en una base
-- cuyo idioma no las conozca (upper() depende de la configuración regional del servidor). Espacios repetidos fuera.
CREATE FUNCTION apd.mayusculas(t text) RETURNS text
  LANGUAGE sql IMMUTABLE AS $f$
  SELECT nullif(upper(translate(regexp_replace(trim(t), '\s+', ' ', 'g'), 'áéíóúüñàèìòù', 'ÁÉÍÓÚÜÑÀÈÌÒÙ')), '')
$f$;

-- Nombre con que se guarda un archivo (decisión 2026-10-15, Liber): TIPO DE DOCUMENTO_NOMBRE COMPLETO.ext,
-- p. ej. IDENTIFICACION OFICIAL_ANA EJEMPLO MUESTRA.pdf. Mayúsculas sin acentos (la Ñ se conserva) y sin caracteres que un
-- sistema de archivos no admite. Se fija al cargar: si después se corrige el nombre, el archivo conserva el suyo.
CREATE FUNCTION apd.nombre_de_archivo(p_tipo text, p_persona uuid, p_mime text) RETURNS text
  LANGUAGE sql STABLE AS $f$
  SELECT regexp_replace(
           replace(apd.sin_acentos(replace(upper(translate(p_tipo || '_' || concat_ws(' ', s.nombre, s.primer_apellido, s.segundo_apellido),
                                                           'áéíóúüñ', 'ÁÉÍÓÚÜÑ')), 'Ñ', chr(1))), chr(1), 'Ñ'),
           '[\\/:*?"<>|]', '', 'g')
         || CASE p_mime WHEN 'application/pdf' THEN '.pdf' WHEN 'image/png' THEN '.png' ELSE '.jpg' END
    FROM apd.solicitante s WHERE s.id = p_persona
$f$;

-- Un correo, una cuenta (decisión 2026-10-17, Liber): además de la CURP, el correo no se repite entre cuentas
-- activas. Las personas del registro anterior que aún no crean su cuenta no cuentan: su correo puede ser viejo o
-- compartido; al activarla escriben el suyo. El índice solicitante_correo_uk lo garantiza; esta regla da el mensaje.
CREATE FUNCTION apd.comprobar_correo(p apd.solicitante) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p.estado <> 'sin_activar' AND EXISTS (
       SELECT 1 FROM apd.solicitante o WHERE o.correo = p.correo AND o.id <> p.id AND o.estado <> 'sin_activar') THEN
    PERFORM apd.error('correo_registrado', 'Este correo ya está registrado en otra cuenta');
  END IF;
END $$;

CREATE FUNCTION apd.solicitante_alta() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- La cuenta la crea la propia persona en línea; no hay registro asistido (26/10/2026). Del registro anterior, la migración
  IF apd.contexto('usuario_tipo') = 'personal' THEN
    PERFORM apd.error('correccion_sin_permiso', 'Una cuenta solo la crea la propia persona');
  END IF;
  PERFORM apd.comprobar_contexto(true);
  NEW.nombre := apd.mayusculas(NEW.nombre);
  NEW.primer_apellido := apd.mayusculas(NEW.primer_apellido);
  NEW.segundo_apellido := apd.mayusculas(NEW.segundo_apellido);
  NEW.curp := upper(trim(NEW.curp));
  NEW.correo := lower(trim(NEW.correo));
  NEW.creada_en := apd.ahora();
  NEW.numero_expediente := NULL;  -- se abre en el primer cotejo documental
  PERFORM apd.comprobar_correo(NEW);
  RETURN NEW;
END $$;
CREATE TRIGGER solicitante_alta BEFORE INSERT ON apd.solicitante
  FOR EACH ROW EXECUTE FUNCTION apd.solicitante_alta();

-- «Corregir un dato» (D1-D3 de Liber, 20/12/2026): cuando el personal corrige un dato a petición de la persona, la regla
-- de su tabla llama esta función, que comprueba quién, el motivo y dónde lo pidió (apd.contexto: motivo y pedida_en) y
-- deja un renglón en apd.correccion y otro en la bitácora. Como apd.registrar, corre con los permisos de quien instala y
-- sólo desde un disparador: nadie fabrica correcciones a mano.
CREATE FUNCTION apd.anotar_correccion(p_solicitante uuid, p_solicitud uuid, p_dato text, p_antes text, p_despues text)
  RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = apd, pg_temp AS $$
DECLARE
  d apd.dato_corregible;
  motivo text := trim(apd.contexto('motivo'));
  pedida text := apd.contexto('pedida_en');
BEGIN
  IF pg_trigger_depth() = 0 THEN
    PERFORM apd.error('bitacora_directa', 'La bitácora solo la escriben las reglas de la base');
  END IF;
  SELECT * INTO d FROM apd.dato_corregible WHERE clave = p_dato;
  -- La calificación no se escribe a mano (decisión de Liber del 20/12/2026): sólo el examen en línea la recalcula, con las
  -- respuestas guardadas, cuando se corrige la clave de una pregunta
  IF p_dato = 'calificacion' THEN
    IF apd.contexto('usuario_tipo') <> 'sistema' OR pedida <> 'recalculo' THEN
      PERFORM apd.error('calificacion_no_se_escribe', 'La calificación no se escribe a mano: la recalcula el examen en línea con las respuestas guardadas cuando se corrige la clave de una pregunta');
    END IF;
    IF length(motivo) < 10 THEN
      PERFORM apd.error('correccion_sin_motivo', 'Escriba por qué se corrige (al menos 10 caracteres): queda en el historial');
    END IF;
    INSERT INTO apd.correccion (solicitante_id, solicitud_id, dato, valor_anterior, valor_nuevo, motivo, pedida_en, corregida_por, perfil, corregida_en)
    VALUES (p_solicitante, p_solicitud, p_dato, coalesce(p_antes, ''), coalesce(p_despues, ''), motivo, pedida,
            apd.contexto('usuario'), '', apd.ahora());
    PERFORM apd.registrar('correccion_calificacion', 'solicitud', p_solicitud::text,
      format('Recalculada: %s → %s. Motivo: %s', coalesce(p_antes, ''), coalesce(p_despues, ''), motivo));
    RETURN;
  END IF;
  IF apd.contexto('usuario_tipo') <> 'personal' THEN
    PERFORM apd.error('dato_de_la_secretaria', format('Tu %s solo lo corrige la Secretaría: pídelo en tu cita de cotejo documental o a soporte',
                                                     lower(coalesce(d.nombre, p_dato))));
  END IF;
  IF d.clave IS NULL OR NOT d.activo THEN
    PERFORM apd.error('dato_no_corregible', format('Este dato no se corrige con «Corregir un dato»: %s', p_dato));
  END IF;
  -- Los errores del propio personal (reabrir una solicitud, regresar un cotejo documental o deshacer una entrega;
  -- auditoría C8) los corrige la Dirección o la administración (perfiles_reabren); una factura cargada en la solicitud
  -- equivocada, quien las carga; los demás datos, quien atiende la cita (perfiles_corrigen_datos)
  IF p_dato IN ('estado_solicitud', 'entrega') THEN
    IF NOT apd.contexto('perfil') = ANY (string_to_array(replace(apd.parametro_texto('perfiles_reabren'), ' ', ''), ',')) THEN
      PERFORM apd.error('reabrir_sin_permiso', 'Esto lo corrige la Dirección o la administración');
    END IF;
  ELSIF p_dato = 'factura_quitada' THEN
    IF apd.contexto('perfil') NOT IN ('facturacion', 'administracion') THEN
      PERFORM apd.error('factura_de_facturacion', 'Una factura la quita el perfil de facturación o la administración del sistema');
    END IF;
  ELSIF NOT apd.contexto('perfil') = ANY (string_to_array(replace(apd.parametro_texto('perfiles_corrigen_datos'), ' ', ''), ',')) THEN
    PERFORM apd.error('correccion_sin_permiso', 'Corrige los datos de una persona el personal de revisión y cotejo documental o la administración');
  END IF;
  IF length(motivo) < 10 THEN
    PERFORM apd.error('correccion_sin_motivo', 'Escriba por qué se corrige (al menos 10 caracteres): queda en el historial');
  END IF;
  -- El correo recupera la cuenta (P242): se cambia sólo con la persona presente, nunca por teléfono ni por correo
  IF p_dato = 'correo' THEN
    IF pedida NOT IN ('cita', 'sede') THEN
      PERFORM apd.error('correccion_sin_origen', 'El correo de una cuenta se cambia solo con la persona presente: en su cita o en la oficina');
    END IF;
  ELSIF pedida NOT IN ('cita', 'soporte') AND NOT (pedida = 'error_personal' AND p_dato IN ('estado_solicitud', 'entrega', 'factura_quitada')) THEN
    PERFORM apd.error('correccion_sin_origen', CASE WHEN p_dato IN ('estado_solicitud', 'entrega', 'factura_quitada')
      THEN 'Indique el origen: la persona lo pidió en su cita o por soporte, o fue un error del personal'
      ELSE 'Indique dónde lo pidió la persona: en su cita o por soporte' END);
  END IF;
  INSERT INTO apd.correccion (solicitante_id, solicitud_id, dato, valor_anterior, valor_nuevo, motivo, pedida_en, corregida_por, perfil, corregida_en)
  VALUES (p_solicitante, p_solicitud, p_dato, coalesce(p_antes, ''), coalesce(p_despues, ''), motivo, pedida,
          apd.contexto('usuario'), apd.contexto('perfil'), apd.ahora());
  PERFORM apd.registrar('correccion_' || p_dato, coalesce(d.entidad, 'solicitante'), coalesce(p_solicitud, p_solicitante)::text,
    format('%s → %s. Motivo: %s (pedida en %s%s)', coalesce(p_antes, ''), coalesce(p_despues, ''), motivo, pedida,
           CASE WHEN p_dato = 'correo' THEN '; identificación oficial revisada' ELSE '' END));
END $$;

-- La CURP y el nombre identifican a la persona. Quien solicita no los cambia: si se equivocó, lo pide a la Secretaría en
-- su cita o por soporte, y el personal los corrige con «Corregir un dato» (decisión de cuentas, 2026-10-14; D1-D2,
-- 20/12/2026). Antes de esto, el nombre no tenía control ni rastro.
CREATE FUNCTION apd.solicitante_cambio() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  cambio_estado text := CASE WHEN NEW.estado IS DISTINCT FROM OLD.estado THEN format('%s → %s', OLD.estado, NEW.estado) END;
  bloqueo_antes boolean;
  bloqueo_despues boolean;
  toca_la_entrada boolean := (NEW.estado, NEW.intentos_fallidos, NEW.bloqueada_hasta) IS DISTINCT FROM (OLD.estado, OLD.intentos_fallidos, OLD.bloqueada_hasta);
BEGIN
  -- Pertenencia (P170): la persona solicitante sólo toca lo suyo
  PERFORM apd.comprobar_pertenencia(OLD.id,
    OLD.estado = 'sin_activar' OR (NEW.correo, NEW.telefono) IS NOT DISTINCT FROM (OLD.correo, OLD.telefono));
  -- Bloqueo por intentos fallidos (D-07, auditoría 2026-10-19): al llegar a intentos_maximos, la base bloquea la entrada
  -- minutos_bloqueo minutos (parámetros); mientras dura, más intentos no lo alargan. Poner o quitar un bloqueo vigente, y
  -- cada cambio de estado de la cuenta, quedan en la bitácora (E2-04), en un solo renglón por cambio.
  IF NEW.intentos_fallidos > OLD.intentos_fallidos
     AND NEW.intentos_fallidos >= apd.parametro_texto('intentos_maximos')::integer
     AND (NEW.bloqueada_hasta IS NULL OR NEW.bloqueada_hasta <= apd.ahora()) THEN
    NEW.bloqueada_hasta := apd.ahora() + make_interval(mins => apd.parametro_texto('minutos_bloqueo')::integer);
  END IF;
  bloqueo_antes := OLD.bloqueada_hasta IS NOT NULL AND OLD.bloqueada_hasta > apd.ahora();
  bloqueo_despues := NEW.bloqueada_hasta IS NOT NULL AND NEW.bloqueada_hasta > apd.ahora();
  IF bloqueo_despues AND NEW.bloqueada_hasta IS DISTINCT FROM OLD.bloqueada_hasta THEN
    PERFORM apd.registrar('bloqueo_intentos', 'solicitante', NEW.id::text,
      concat_ws(' · ', format('Entrada bloqueada hasta el %s tras %s intentos fallidos',
                              to_char(NEW.bloqueada_hasta AT TIME ZONE 'America/Mexico_City', 'DD/MM/YYYY HH24:MI'), NEW.intentos_fallidos),
                cambio_estado));
    cambio_estado := NULL;
  ELSIF bloqueo_antes AND NOT bloqueo_despues THEN
    PERFORM apd.registrar('desbloqueo_intentos', 'solicitante', NEW.id::text,
      concat_ws(' · ', format('Se quita el bloqueo por intentos que duraba hasta el %s (intentos: %s → %s)',
                              to_char(OLD.bloqueada_hasta AT TIME ZONE 'America/Mexico_City', 'DD/MM/YYYY HH24:MI'),
                              OLD.intentos_fallidos, NEW.intentos_fallidos),
                cambio_estado, nullif(apd.contexto('motivo'), '')));
    cambio_estado := NULL;
  END IF;
  NEW.nombre := apd.mayusculas(NEW.nombre);
  NEW.primer_apellido := apd.mayusculas(NEW.primer_apellido);
  NEW.segundo_apellido := apd.mayusculas(NEW.segundo_apellido);
  NEW.curp := upper(trim(NEW.curp));
  NEW.correo := lower(trim(NEW.correo));
  IF NEW.correo IS DISTINCT FROM OLD.correo OR (OLD.estado = 'sin_activar' AND NEW.estado <> 'sin_activar') THEN
    PERFORM apd.comprobar_correo(NEW);
  END IF;
  IF NEW.creada_en IS DISTINCT FROM OLD.creada_en THEN
    PERFORM apd.error('campo_inmutable', 'La fecha de alta no se cambia');
  END IF;
  IF OLD.numero_expediente IS NOT NULL AND NEW.numero_expediente IS DISTINCT FROM OLD.numero_expediente THEN
    PERFORM apd.error('expediente_fijo', 'El número de expediente no cambia');
  END IF;
  -- Bloqueo por identidad (cita de cotejo con otra persona, decisión 2026-10-17): lo pone y lo quita la Secretaría
  IF NEW.bloqueo_motivo IS DISTINCT FROM OLD.bloqueo_motivo THEN
    IF apd.contexto('usuario_tipo') <> 'personal' THEN
      PERFORM apd.error('bloqueo_de_personal', 'Solo la Secretaría bloquea o desbloquea una cuenta por identidad');
    END IF;
    -- Se bloquea sólo al registrar en su cita que no es la persona (apd.cita_aplicar), nunca directo (26/12/2026)
    IF NEW.bloqueo_motivo IS NOT NULL AND pg_trigger_depth() < 2 THEN
      PERFORM apd.error('bloqueo_de_personal', 'Una cuenta se bloquea por identidad al registrar en su cita que no es la persona');
    END IF;
    -- Desbloquear (auditoría C8, decisión D4 de Liber del 20/12/2026): la Dirección o la administración (perfiles_reabren),
    -- con motivo, una vez aclarada la identidad
    IF OLD.bloqueo_motivo IS NOT NULL AND NEW.bloqueo_motivo IS NULL THEN
      IF NOT apd.contexto('perfil') = ANY (string_to_array(replace(apd.parametro_texto('perfiles_reabren'), ' ', ''), ',')) THEN
        PERFORM apd.error('desbloqueo_sin_permiso', 'Desbloquea una cuenta la Dirección o la administración');
      END IF;
      IF length(trim(apd.contexto('motivo'))) < 10 THEN
        PERFORM apd.error('desbloqueo_sin_motivo', 'Escriba cómo se aclaró la identidad (al menos 10 caracteres): queda en el historial');
      END IF;
    END IF;
    PERFORM apd.registrar('bloqueo', 'solicitante', NEW.id::text,
      concat_ws(' · ', coalesce(NEW.bloqueo_motivo, 'desbloqueo'), cambio_estado, nullif(apd.contexto('motivo'), '')));
    cambio_estado := NULL;
  END IF;
  IF cambio_estado IS NOT NULL THEN
    PERFORM apd.registrar('estado', 'solicitante', NEW.id::text, concat_ws(' · ', cambio_estado, nullif(apd.contexto('motivo'), '')));
  END IF;
  IF OLD.bloqueo_motivo IS NOT NULL AND NEW.bloqueo_motivo IS NOT NULL AND NEW.estado <> 'bloqueada' THEN
    PERFORM apd.error('bloqueo_por_identidad', 'La cuenta sigue bloqueada mientras la Secretaría aclara la identidad de la persona');
  END IF;
  -- Del personal, el estado de una cuenta, sus intentos de entrada y su bloqueo los cambia sólo la Dirección o la
  -- administración (perfiles_reabren, 26/12/2026); lo que resulta de una cita lo pone la base, y los intentos, la entrada
  IF toca_la_entrada AND apd.contexto('usuario_tipo') = 'personal'
     AND pg_trigger_depth() < 2 AND (apd.contexto('usuario') = '' OR NOT apd.perfil_en('perfiles_reabren')) THEN
    PERFORM apd.error('bloqueo_de_personal', 'El estado y el bloqueo de una cuenta los cambia la Dirección o la administración del sistema');
  END IF;
  IF NEW.curp <> OLD.curp THEN
    IF apd.contexto('usuario_tipo') <> 'personal' OR apd.contexto('motivo') = '' THEN
      PERFORM apd.error('curp_sin_motivo', 'Solo la Secretaría corrige una CURP, y con motivo');
    END IF;
    PERFORM apd.anotar_correccion(NEW.id, NULL, 'curp', OLD.curp, NEW.curp);
  END IF;
  -- El nombre lo captura la persona al crear su cuenta; después sólo lo corrige la Secretaría (antes, sin rastro)
  IF (NEW.nombre, NEW.primer_apellido, NEW.segundo_apellido) IS DISTINCT FROM (OLD.nombre, OLD.primer_apellido, OLD.segundo_apellido) THEN
    PERFORM apd.anotar_correccion(NEW.id, NULL, 'nombre', concat_ws(' ', OLD.nombre, OLD.primer_apellido, OLD.segundo_apellido),
                                  concat_ws(' ', NEW.nombre, NEW.primer_apellido, NEW.segundo_apellido));
  END IF;
  -- El correo y el teléfono los cambia la propia persona en «Mi perfil»: queda quién, cuándo, el anterior y el nuevo
  -- (auditoría C8-09, 23/12/2026). Al correo llegan los avisos y la recuperación de la contraseña: si alguien entra a una
  -- cuenta ajena y lo cambia, así se sabe cuál era.
  -- Ningún perfil del personal cambia la contraseña ni el teléfono de una persona (27/12/2026)
  IF apd.contexto('usuario_tipo') = 'personal'
     AND (NEW.contrasena_hash, NEW.debe_cambiar_contrasena, NEW.telefono)
         IS DISTINCT FROM (OLD.contrasena_hash, OLD.debe_cambiar_contrasena, OLD.telefono) THEN
    PERFORM apd.error('correccion_sin_permiso', 'La contraseña y el teléfono de una cuenta solo los cambia la propia persona');
  END IF;
  -- Una contraseña cambiada queda en la bitácora (nunca la contraseña) y cierra las sesiones abiertas de la cuenta: si
  -- alguien más había entrado, sale (29/12/2026). Al crear la cuenta por primera vez no hay nada que cerrar
  IF OLD.contrasena_hash IS NOT NULL AND NEW.contrasena_hash IS DISTINCT FROM OLD.contrasena_hash THEN
    UPDATE apd.sesion_solicitante SET cerrada_en = apd.ahora() WHERE solicitante_id = NEW.id AND cerrada_en IS NULL;
    PERFORM apd.registrar('contrasena', 'solicitante', NEW.id::text, 'Contraseña cambiada; se cerraron sus sesiones abiertas');
  END IF;
  -- El correo, sólo a quien ya no puede entrar a él (P242): «Corregir un dato», con la persona presente y su identificación
  -- oficial revisada (apd.identidad_revisada). Se cierran las sesiones abiertas de la cuenta; la contraseña la crea ella
  -- con el código que le llega al correo nuevo
  IF NEW.correo IS DISTINCT FROM OLD.correo AND apd.contexto('usuario_tipo') = 'personal' THEN
    IF NOT apd.perfil_en('perfiles_corrigen_datos') THEN
      PERFORM apd.error('correccion_sin_permiso', 'El correo de una cuenta lo cambia atención de trámites o la administración, con la persona presente');
    END IF;
    IF OLD.estado = 'sin_activar' THEN
      PERFORM apd.error('correo_sin_cuenta', 'Todavía no tiene cuenta en línea: al crearla escribe su correo');
    END IF;
    IF OLD.estado <> 'activa' OR OLD.bloqueo_motivo IS NOT NULL THEN
      PERFORM apd.error('correo_cuenta_bloqueada', 'La cuenta está bloqueada o inactiva: primero la activa la Dirección o la administración');
    END IF;
    IF apd.contexto('identidad_revisada') <> 'si' THEN
      PERFORM apd.error('correccion_sin_identidad', 'Compruebe la identidad de la persona con su identificación oficial vigente');
    END IF;
    PERFORM apd.anotar_correccion(NEW.id, NULL, 'correo', OLD.correo, NEW.correo);
    UPDATE apd.sesion_solicitante SET cerrada_en = apd.ahora() WHERE solicitante_id = NEW.id AND cerrada_en IS NULL;
  ELSIF NEW.correo IS DISTINCT FROM OLD.correo THEN
    PERFORM apd.registrar('contacto', 'solicitante', NEW.id::text, format('correo %s → %s', OLD.correo, NEW.correo));
  END IF;
  IF NEW.telefono IS DISTINCT FROM OLD.telefono THEN
    PERFORM apd.registrar('contacto', 'solicitante', NEW.id::text, format('teléfono %s → %s', coalesce(OLD.telefono, '—'), coalesce(NEW.telefono, '—')));
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER solicitante_cambio BEFORE UPDATE ON apd.solicitante
  FOR EACH ROW EXECUTE FUNCTION apd.solicitante_cambio();

-- La sesión de una persona se abre en la entrada en línea, con su contraseña o su código; el personal tiene la suya en el
-- SIA y no abre, ni reabre, la de nadie (27/12/2026)
CREATE FUNCTION apd.sesion_solicitante_escribe() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Pertenencia (P170): la persona solicitante sólo toca lo suyo
  PERFORM apd.comprobar_pertenencia(NEW.solicitante_id, true);
  IF apd.contexto('usuario_tipo') = 'personal' AND (TG_OP = 'INSERT' OR NEW.cerrada_en IS NULL) THEN
    PERFORM apd.error('correccion_sin_permiso', 'La sesión de una cuenta solo la abre la propia persona');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER sesion_solicitante_escribe BEFORE INSERT OR UPDATE ON apd.sesion_solicitante
  FOR EACH ROW EXECUTE FUNCTION apd.sesion_solicitante_escribe();

-- Entrada con CURP y contraseña (D-07). El backend, al comprobar la contraseña, llama una de las dos:
--   · apd.anotar_intento(curp) si no coincide: suma el intento en un solo paso (UPDATE … RETURNING, sin carreras entre
--     dos intentos simultáneos) y devuelve los intentos y hasta cuándo queda bloqueada (NULL si no lo está). Un bloqueo
--     ya vencido empieza la cuenta de nuevo. Una CURP sin cuenta no devuelve nada (el backend da el mensaje general);
--   · apd.acceso_correcto(curp) si coincide: con un bloqueo vigente la rechaza (cuenta_bloqueada_intentos) aunque la
--     contraseña sea correcta; si no, vuelve el contador a 0.
CREATE FUNCTION apd.anotar_intento(p_curp text) RETURNS TABLE (intentos integer, bloqueada_hasta timestamptz)
  LANGUAGE sql AS $$
  UPDATE apd.solicitante s
     SET intentos_fallidos = CASE WHEN s.bloqueada_hasta IS NOT NULL AND s.bloqueada_hasta <= apd.ahora() THEN 1
                                  ELSE least(s.intentos_fallidos + 1, 32000) END,
         bloqueada_hasta = CASE WHEN s.bloqueada_hasta <= apd.ahora() THEN NULL ELSE s.bloqueada_hasta END
   WHERE s.curp = upper(trim(p_curp))
  RETURNING s.intentos_fallidos::integer, s.bloqueada_hasta
$$;
COMMENT ON FUNCTION apd.anotar_intento(text) IS 'Suma un intento de entrada fallido y bloquea al llegar a intentos_maximos (parámetros). Devuelve intentos y fin del bloqueo.';

CREATE FUNCTION apd.acceso_correcto(p_curp text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE hasta timestamptz;
BEGIN
  SELECT s.bloqueada_hasta INTO hasta FROM apd.solicitante s WHERE s.curp = upper(trim(p_curp)) FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF hasta > apd.ahora() THEN
    PERFORM apd.error('cuenta_bloqueada_intentos', format(
      'Por seguridad, tu cuenta está bloqueada por varios intentos fallidos. Vuelve a intentarlo después de las %s',
      to_char(hasta AT TIME ZONE 'America/Mexico_City', 'HH24:MI')));
  END IF;
  UPDATE apd.solicitante s SET intentos_fallidos = 0, bloqueada_hasta = NULL
   WHERE s.curp = upper(trim(p_curp)) AND (s.intentos_fallidos <> 0 OR s.bloqueada_hasta IS NOT NULL);
  RETURN true;
END $$;
COMMENT ON FUNCTION apd.acceso_correcto(text) IS 'Entrada correcta: rechaza si hay un bloqueo por intentos vigente; si no, vuelve el contador a 0.';

-- Fotografía de frente de la persona (decisión 2026-10-14, Liber): obligatoria al crear la cuenta; sirve
-- para reconocerla en el cotejo y el curso, y quien aplica el examen la usa para confirmar su identidad y
-- su asistencia (por eso debe verse clara). La persona la cambia mientras nadie la haya confirmado; en el
-- cotejo el personal la confirma contra la identificación oficial y en la cita no se toma otra (decisión
-- 2026-10-17). La carga del personal (origen cotejo, queda confirmada) se conserva en la base para el caso
-- de actualizar una fotografía ya confirmada, que está por decidir (P100); hoy ninguna pantalla la usa.
-- Una carga nueva sustituye a la anterior; la anterior se borra después (apd.depurar_fotografias, R50).
CREATE FUNCTION apd.fotografia_alta() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE de_personal boolean := apd.contexto('usuario_tipo') = 'personal';
BEGIN
  -- Del personal, sólo la carga quien atiende, a su nombre, porque queda confirmada (perfiles_atienden, 26/12/2026)
  IF de_personal AND (apd.contexto('usuario') = '' OR NOT apd.perfil_en('perfiles_atienden')) THEN
    PERFORM apd.error('foto_de_personal', 'La fotografía la carga, en persona, atención de trámites o la administración del sistema');
  END IF;
  -- Pertenencia (P170): la persona solicitante sólo toca lo suyo
  -- (sin sesión, sólo la primera: la que carga al crear su cuenta)
  PERFORM apd.comprobar_pertenencia(NEW.solicitante_id,
    NOT EXISTS (SELECT 1 FROM apd.fotografia f WHERE f.solicitante_id = NEW.solicitante_id));
  -- Ya confirmada, la persona sólo la cambia mientras renueva, antes de su cotejo documental, donde se vuelve a confirmar
  -- (P100, decisión de Liber del 21/12/2026)
  IF NOT de_personal AND EXISTS (SELECT 1 FROM apd.fotografia f
                                  WHERE f.solicitante_id = NEW.solicitante_id AND f.vigente AND f.estado = 'confirmada')
     AND NOT EXISTS (SELECT 1 FROM apd.solicitud s
                      WHERE s.solicitante_id = NEW.solicitante_id AND s.modalidad = 'renovacion'
                        AND s.estado IN ('borrador', 'enviada', 'con_observaciones', 'validada_en_linea')) THEN
    PERFORM apd.error('foto_confirmada', 'La Secretaría ya confirmó tu fotografía; podrás cambiarla al renovar tu acreditación');
  END IF;
  IF NEW.tamano_bytes > apd.parametro_texto('tamano_maximo_archivo_bytes')::integer THEN
    PERFORM apd.error('archivo_grande', format('El archivo pasa del máximo de %s MB',
      round(apd.parametro_texto('tamano_maximo_archivo_bytes')::numeric / 1048576, 1)));
  END IF;
  UPDATE apd.fotografia SET vigente = false WHERE solicitante_id = NEW.solicitante_id AND vigente;
  NEW.vigente := true;
  NEW.nombre_archivo := apd.nombre_de_archivo('FOTOGRAFIA', NEW.solicitante_id, NEW.tipo_mime);
  NEW.cargada_en := apd.ahora();
  NEW.cargada_por := apd.contexto('usuario');
  IF de_personal THEN
    -- La carga el personal frente a la persona: queda confirmada (hoy sin pantalla; P100)
    NEW.origen := 'cotejo';
    NEW.estado := 'confirmada';
    NEW.confirmada_por := NEW.cargada_por;
    NEW.confirmada_en := NEW.cargada_en;
  ELSE
    NEW.origen := 'en_linea';
    NEW.estado := 'pendiente';
    NEW.confirmada_por := NULL;
    NEW.confirmada_en := NULL;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER fotografia_alta BEFORE INSERT ON apd.fotografia
  FOR EACH ROW EXECUTE FUNCTION apd.fotografia_alta();

CREATE FUNCTION apd.fotografia_cambio() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Pertenencia (P170): la persona solicitante sólo toca lo suyo
  PERFORM apd.comprobar_pertenencia(OLD.solicitante_id, true);
  IF (NEW.solicitante_id, NEW.archivo_clave, NEW.nombre_archivo, NEW.tipo_mime, NEW.tamano_bytes, NEW.sha256, NEW.origen,
      NEW.cargada_en, NEW.cargada_por)
     IS DISTINCT FROM
     (OLD.solicitante_id, OLD.archivo_clave, OLD.nombre_archivo, OLD.tipo_mime, OLD.tamano_bytes, OLD.sha256, OLD.origen,
      OLD.cargada_en, OLD.cargada_por) THEN
    PERFORM apd.error('foto_inmutable', 'Una fotografía cargada no se modifica: se carga una nueva');
  END IF;
  IF NEW.vigente AND NOT OLD.vigente THEN
    PERFORM apd.error('foto_inmutable', 'Una fotografía sustituida no vuelve a ser la vigente');
  END IF;
  -- Deja de ser la vigente sólo al cargar otra (apd.fotografia_alta): la cuenta nunca se queda sin fotografía (29/12/2026)
  IF OLD.vigente AND NOT NEW.vigente AND pg_trigger_depth() < 2 THEN
    PERFORM apd.error('foto_inmutable', 'Una fotografía no se quita: se carga una nueva');
  END IF;
  -- La fecha de sustitución la pone la base, al dejar de ser la vigente; después no se edita
  NEW.sustituida_en := CASE WHEN OLD.vigente AND NOT NEW.vigente THEN apd.ahora() ELSE OLD.sustituida_en END;
  IF NEW.estado IS DISTINCT FROM OLD.estado THEN
    IF OLD.estado = 'confirmada' THEN
      PERFORM apd.error('foto_confirmada', 'Una fotografía confirmada no se desconfirma');
    END IF;
    IF NOT OLD.vigente THEN
      PERFORM apd.error('foto_sustituida', 'Solo se confirma la fotografía vigente');
    END IF;
    -- En la cita: la confirma quien atiende (perfiles_atienden, 26/12/2026)
    IF apd.contexto('usuario') = '' OR NOT apd.perfil_en('perfiles_atienden') THEN
      PERFORM apd.error('foto_de_personal', 'La fotografía la confirma, en persona, atención de trámites o la administración del sistema');
    END IF;
    NEW.confirmada_por := apd.contexto('usuario');
    NEW.confirmada_en := apd.ahora();
    PERFORM apd.registrar('foto_confirmada', 'solicitante', NEW.solicitante_id::text, 'Fotografía confirmada en persona');
  ELSIF (NEW.confirmada_por, NEW.confirmada_en) IS DISTINCT FROM (OLD.confirmada_por, OLD.confirmada_en) THEN
    PERFORM apd.error('foto_inmutable', 'La confirmación de la fotografía no se edita');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER fotografia_cambio BEFORE UPDATE ON apd.fotografia
  FOR EACH ROW EXECUTE FUNCTION apd.fotografia_cambio();

-- La fotografía anterior no se conserva (decisión de Liber del 21/12/2026, marca sobre R50): se borra a los
-- dias_conservar_foto_anterior días de sustituida o en cuanto la persona tiene su fotografía vigente confirmada, lo que
-- ocurra primero. Mientras, sirve para aclarar una suplantación (R47, R48). La vigente nunca se borra.
CREATE FUNCTION apd.foto_anterior_borrable(p_solicitante uuid, p_sustituida_en timestamptz) RETURNS boolean
  LANGUAGE sql STABLE AS $$
  SELECT p_sustituida_en IS NOT NULL AND (
           p_sustituida_en <= apd.ahora() - make_interval(days => apd.parametro_texto('dias_conservar_foto_anterior')::integer)
        OR EXISTS (SELECT 1 FROM apd.fotografia v WHERE v.solicitante_id = p_solicitante AND v.vigente AND v.estado = 'confirmada'))
$$;
COMMENT ON FUNCTION apd.foto_anterior_borrable(uuid, timestamptz) IS 'Una fotografía sustituida ya se puede borrar: pasó el plazo de dias_conservar_foto_anterior o la vigente de la persona ya está confirmada (R50).';

CREATE FUNCTION apd.fotografia_baja() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.vigente THEN
    PERFORM apd.error('foto_vigente', 'La fotografía vigente de la persona no se borra');
  END IF;
  IF NOT apd.foto_anterior_borrable(OLD.solicitante_id, OLD.sustituida_en) THEN
    PERFORM apd.error('foto_en_plazo', format('La fotografía anterior se conserva %s días o hasta que se confirme la nueva',
      apd.parametro_texto('dias_conservar_foto_anterior')));
  END IF;
  PERFORM apd.registrar('foto_anterior_borrada', 'solicitante', OLD.solicitante_id::text,
    format('Fotografía anterior borrada (sustituida el %s)', to_char(OLD.sustituida_en AT TIME ZONE 'America/Mexico_City', 'DD/MM/YYYY')));
  RETURN OLD;
END $$;
CREATE TRIGGER fotografia_baja BEFORE DELETE ON apd.fotografia
  FOR EACH ROW EXECUTE FUNCTION apd.fotografia_baja();

-- La llama el servicio cada día y justo después de confirmar una fotografía. Borra los registros que ya se pueden borrar
-- y devuelve las claves de sus archivos, para que el servicio los borre también del almacén.
CREATE FUNCTION apd.depurar_fotografias() RETURNS TABLE (archivo_clave text)
  LANGUAGE sql VOLATILE AS $$
  DELETE FROM apd.fotografia f
   WHERE NOT f.vigente AND apd.foto_anterior_borrable(f.solicitante_id, f.sustituida_en)
  RETURNING f.archivo_clave
$$;
COMMENT ON FUNCTION apd.depurar_fotografias() IS 'Borra las fotografías anteriores que ya no se conservan (R50) y devuelve las claves de sus archivos para borrarlos del almacén.';

-- ───────────────────────────── Vigencia de acreditaciones ─────────────────────────────
-- Decisiones de vigencia y renovación (2026-10-14):
--   · un año; el último día vigente es el anterior al aniversario. Cuenta desde la emisión, sin efecto retroactivo, salvo en
--     la renovación que se emite antes de que venza la anterior: cuenta desde el día siguiente a ese vencimiento
--     (vigente_desde), para que renovar con tiempo no quite días (decisión de Liber del 26/12/2026);
--   · ventana de renovación: desde dias_antes_renovacion (90 naturales; hasta el 26/12/2026, 30) antes del vencimiento
--     hasta meses_despues_renovacion (12) después; pasado eso, se tramita como nueva;
--   · nadie opera sin acreditación vigente: el estado se CALCULA con la fecha, nunca se guarda;
--   · una cancelada (P120, sesión de trabajo del 23/10/2026) lo está desde el día de su cancelación: no es vigente, no se
--     renueva y no sirve de requisito (la poda del dictaminador, la cuenta de los dos años).

-- ¿Estaba cancelada ese día? (el día de la cancelación, en la Ciudad de México, ya cuenta)
CREATE FUNCTION apd.cancelada_al(p_cancelada_en timestamptz, p_fecha date) RETURNS boolean
  LANGUAGE sql IMMUTABLE AS $$
  SELECT p_cancelada_en IS NOT NULL AND (p_cancelada_en AT TIME ZONE 'America/Mexico_City')::date <= p_fecha
$$;

CREATE FUNCTION apd.estado_acreditacion(p_id uuid, p_fecha date DEFAULT NULL) RETURNS text
  LANGUAGE plpgsql STABLE AS $$
DECLARE
  a      apd.acreditacion;
  f      date := coalesce(p_fecha, apd.hoy());
  antes  integer := apd.parametro_texto('dias_antes_renovacion')::integer;
  meses  integer := apd.parametro_texto('meses_despues_renovacion')::integer;
BEGIN
  SELECT * INTO a FROM apd.acreditacion WHERE id = p_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF f < a.emitida_en THEN RETURN 'no_emitida'; END IF;
  IF apd.cancelada_al(a.cancelada_en, f) THEN RETURN 'cancelada'; END IF;
  IF f < a.vigente_desde THEN RETURN 'por_iniciar'; END IF;   -- renovada a tiempo: empieza al vencer la anterior
  IF f < a.vence_en - antes THEN RETURN 'vigente'; END IF;
  IF f <= a.vence_en THEN RETURN 'por_vencer'; END IF;
  IF f <= a.vence_en + make_interval(months => meses) THEN RETURN 'vencida_renovable'; END IF;
  RETURN 'vencida_no_renovable';
END $$;
COMMENT ON FUNCTION apd.estado_acreditacion(uuid, date) IS
  'por_iniciar (renovada antes de que venciera la anterior: empieza al día siguiente de ese vencimiento), vigente, por_vencer (ya se puede renovar), vencida_renovable, vencida_no_renovable (tramita como nueva), cancelada (P120) o no_emitida. Por fechas y cancelación; para saber si puede operar, apd.acreditacion_vigente().';

-- ¿Tiene la persona una acreditación de poda vigente ese día?
CREATE FUNCTION apd.poda_vigente(p_solicitante uuid, p_fecha date DEFAULT NULL) RETURNS boolean
  LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM apd.acreditacion
     WHERE solicitante_id = p_solicitante AND tipo_acreditacion = 'poda'
       AND coalesce(p_fecha, apd.hoy()) BETWEEN vigente_desde AND vence_en
       AND NOT apd.cancelada_al(cancelada_en, coalesce(p_fecha, apd.hoy())))
$$;

-- Desde cuándo tiene la persona la acreditación de poda sin interrupción, hasta ese día (sesión de trabajo del 23/10/2026:
-- para pedir la de dictaminador hacen falta 2 años consecutivos). Se parte de la acreditación de poda vigente ese día y
-- se va hacia atrás: la anterior cuenta si la siguiente empezó a más tardar dias_tolerancia_continuidad días naturales
-- después de su vencimiento (lineamientos, art. 18, fracc. III: más de [treinta] días es interrupción y la cuenta empieza de
-- nuevo; decisión de Liber del 13/12/2026, antes la ventana de renovación tardía de 12 meses). Una cancelada (P120) corta la cuenta: si era
-- la de ese día, no hay poda vigente; si es una anterior, la cadena empieza después de ella; si se canceló sólo la renovada que
-- no había empezado, la anterior sigue vigente y se cuenta desde el día de la cancelación (26/12/2026). Devuelve el primer día de
-- esa cuenta, o NULL sólo si ese día no tiene la poda vigente.
CREATE FUNCTION apd.poda_continua_desde(p_solicitante uuid, p_fecha date DEFAULT NULL) RETURNS date
  LANGUAGE plpgsql STABLE AS $$
DECLARE
  f date := coalesce(p_fecha, apd.hoy());
  tolerancia integer := apd.parametro_texto('dias_tolerancia_continuidad')::integer;   -- art. 18, decisión del 13/12/2026
  corte date;                                           -- la última cancelación de una de poda, hasta ese día
  desde date;
  a record;
BEGIN
  SELECT max((cancelada_en AT TIME ZONE 'America/Mexico_City')::date) INTO corte FROM apd.acreditacion
   WHERE solicitante_id = p_solicitante AND tipo_acreditacion = 'poda' AND apd.cancelada_al(cancelada_en, f);
  FOR a IN SELECT vigente_desde, vence_en FROM apd.acreditacion
            WHERE solicitante_id = p_solicitante AND tipo_acreditacion = 'poda' AND vigente_desde <= f
              AND NOT apd.cancelada_al(cancelada_en, f)
            ORDER BY vigente_desde DESC LOOP
    IF desde IS NULL THEN
      IF f > a.vence_en THEN RETURN NULL; END IF;       -- la más reciente ya no está vigente
    ELSIF desde > a.vence_en + tolerancia OR corte > a.vence_en THEN
      EXIT;                                             -- corte: más días de los tolerados, o una cancelación entre las dos
    END IF;
    -- Una cancelación mientras ésta valía (la de su renovación, que no había empezado): se cuenta de nuevo desde ese día
    IF corte >= a.vigente_desde THEN RETURN corte; END IF;
    desde := a.vigente_desde;
  END LOOP;
  RETURN desde;
END $$;
COMMENT ON FUNCTION apd.poda_continua_desde(uuid, date) IS
  'Primer día de vigencia de la primera acreditación de poda de la cadena sin cortes que llega a ese día (cada una empieza a más tardar dias_tolerancia_continuidad días naturales después del vencimiento de la anterior; una cancelada corta); NULL sin poda vigente.';

-- ¿Puede operar con esta acreditación ese día? Sólo cuentan sus propias fechas y su cancelación. La de dictaminador
-- sigue vigente hasta su fecha aunque la de poda venza antes (corrección R43, 2026-10-14): la poda
-- vigente se exige sólo al iniciar la solicitud.
CREATE FUNCTION apd.acreditacion_vigente(p_id uuid, p_fecha date DEFAULT NULL) RETURNS boolean
  LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM apd.acreditacion
                  WHERE id = p_id AND coalesce(p_fecha, apd.hoy()) BETWEEN vigente_desde AND vence_en
                    AND NOT apd.cancelada_al(cancelada_en, coalesce(p_fecha, apd.hoy())))
$$;

-- Lo único que ve el público al verificar: sin CURP, sin contacto, sin domicilio; «Vigente», «Por iniciar» (renovada a
-- tiempo: con ella todavía no se trabaja y dice desde qué día; decisión del 26/12/2026), «No vigente» o «Cancelada»
-- (P120, con el día de la cancelación y sin el motivo ni el fundamento). Nunca «en renovación» ni «en trámite», que
-- alguien podría leer como permiso para operar.
CREATE VIEW apd.verificacion_publica AS
  SELECT a.numero,
         concat_ws(' ', s.nombre, s.primer_apellido, s.segundo_apellido) AS nombre,
         CASE a.tipo_acreditacion WHEN 'poda' THEN 'Poda y derribo' ELSE 'Dictaminador técnico' END AS tipo,
         a.emitida_en,
         a.vigente_desde,
         a.vence_en,
         CASE WHEN apd.cancelada_al(a.cancelada_en, apd.hoy()) THEN 'Cancelada'
              WHEN apd.acreditacion_vigente(a.id) THEN 'Vigente'
              WHEN apd.hoy() >= a.emitida_en AND apd.hoy() < a.vigente_desde THEN 'Por iniciar' ELSE 'No vigente' END AS situacion,
         CASE WHEN apd.cancelada_al(a.cancelada_en, apd.hoy()) THEN (a.cancelada_en AT TIME ZONE 'America/Mexico_City')::date END AS cancelada_el
    FROM apd.acreditacion a
    JOIN apd.solicitante s ON s.id = a.solicitante_id;
COMMENT ON VIEW apd.verificacion_publica IS 'Consulta pública por número de acreditación: sólo nombre, tipo, fechas y «Vigente»/«Por iniciar»/«No vigente»/«Cancelada» (con su día, sin motivo).';

-- ───────────────────────────── Acreditaciones ─────────────────────────────

-- SECURITY DEFINER (con search_path fijo): pide el número de la serie a apd.siguiente_folio, que la cuenta del servicio
-- no puede llamar directo (decisión 6, 2026-10-19).
CREATE FUNCTION apd.acreditacion_alta() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = apd, pg_temp AS $$
DECLARE
  s apd.solicitud;
  vence_anterior date;
  del_examen boolean := pg_trigger_depth() > 1;   -- la emite la base al aprobar (apd.emitir_al_aprobar), no una persona
BEGIN
  PERFORM apd.comprobar_tabla(TG_RELID, 'apd.acreditacion');
  -- Una acreditación migrada (registro anterior: Kobo o papel) sólo la da de alta la carga de migración, con su fecha
  -- de emisión real (no futura) y su número original, que nunca tiene la forma de la serie del sistema: así no choca con
  -- una emisión y no detiene la serie (D-01, auditoría 2026-10-19)
  IF NEW.origen <> 'sistema' THEN
    IF apd.contexto('usuario_tipo') <> 'migracion' THEN
      PERFORM apd.error('migracion_sin_permiso', 'Una acreditación del registro anterior solo la da de alta la carga de migración');
    END IF;
    IF NEW.emitida_en IS NULL OR NEW.emitida_en > apd.hoy() THEN
      PERFORM apd.error('migrada_futura', 'Una acreditación migrada conserva su fecha de emisión, que no puede ser posterior a hoy');
    END IF;
    IF NEW.numero ~ '^(PD|DT)-[0-9]{4}-[0-9]{4,}$' THEN
      PERFORM apd.error('migrada_con_serie', 'El número de una acreditación migrada no puede tener la forma de la serie del sistema (PD-AAAA-NNNN o DT-AAAA-NNNN)');
    END IF;
  END IF;
  IF NEW.emitida_en IS NULL THEN NEW.emitida_en := apd.hoy(); END IF;
  -- Las fechas de vigencia las calcula la base; lo que mande quien inserta se ignora
  NEW.vigente_desde := NEW.emitida_en;
  IF NEW.entregada_en IS NOT NULL AND NEW.origen = 'sistema' THEN
    PERFORM apd.error('entrega_al_emitir', 'La entrega se registra después de emitir, cuando la persona la recoge');
  END IF;

  IF NEW.origen = 'sistema' THEN
    -- Nace sin cancelar: se cancela después, con su motivo y su fundamento (apd.acreditacion_cambio; 29/12/2026)
    NEW.cancelada_en := NULL; NEW.cancelada_por := NULL; NEW.cancelacion_motivo := NULL; NEW.cancelacion_fundamento := NULL;
    -- La emite la base en cuanto la persona aprueba (art. 45 de los lineamientos; decisión de Liber del 29/12/2026). A mano,
    -- quien atiende en el Vivero (perfiles_atienden, 26/12/2026), sólo la que esperaba a que una institución de gobierno
    -- liquidara sus parcialidades (D8, 13/12/2026)
    IF NOT del_examen AND (apd.contexto('usuario') = '' OR NOT apd.perfil_en('perfiles_atienden')) THEN
      PERFORM apd.error('captura_de_personal', 'La acreditación la emite atención de trámites o la administración del sistema');
    END IF;
    SELECT * INTO s FROM apd.solicitud WHERE id = NEW.solicitud_id FOR UPDATE;
    IF s.estado <> 'aprobada' THEN
      PERFORM apd.error('solicitud_no_aprobada', 'Solo se emite la acreditación de una solicitud aprobada');
    END IF;
    IF s.solicitante_id <> NEW.solicitante_id OR s.tipo_acreditacion <> NEW.tipo_acreditacion THEN
      PERFORM apd.error('acreditacion_no_corresponde', 'La acreditación no corresponde a la persona o al tipo de la solicitud');
    END IF;
    IF del_examen THEN
      -- Siempre la fecha del examen, aunque la calificación se registre o se recalcule después
      SELECT e.presentado_en INTO NEW.emitida_en FROM apd.examen e JOIN apd.inscripcion i ON i.id = e.inscripcion_id
       WHERE i.solicitud_id = s.id AND i.activa;
    ELSIF NEW.emitida_en <> apd.hoy() THEN
      PERFORM apd.error('emision_con_otra_fecha', 'La acreditación que esperaba la liquidación de la institución se emite con la fecha del día');
    END IF;
    -- La renovación de una acreditación que se canceló mientras se tramitaba no se emite (P120): la cancelación cierra
    -- los trámites abiertos que la renuevan (apd.acreditacion_cancelada); éste es el de una solicitud ya aprobada
    -- Con candado sobre la anterior (auditoría 2026-12-12, E2-03): una cancelación al mismo tiempo espera a la emisión, o
    -- la emisión a ella y ve que se canceló (escenario 14 de probar-concurrencia.sh)
    PERFORM 1 FROM apd.acreditacion x WHERE x.solicitante_id = s.solicitante_id AND x.tipo_acreditacion = s.tipo_acreditacion FOR SHARE;
    -- Renovada a tiempo: empieza al día siguiente del vencimiento de la anterior. Emitida ya vencida la anterior: desde la
    -- emisión, sin efecto retroactivo, aunque la solicitud se haya enviado antes (decisión de Liber del 26/12/2026). Igual
    -- una nueva mientras otra del mismo tipo sigue vigente (se canceló sólo su renovación): nunca valen dos a la vez
    SELECT max(x.vence_en) INTO vence_anterior FROM apd.acreditacion x
     WHERE x.solicitante_id = s.solicitante_id AND x.tipo_acreditacion = s.tipo_acreditacion AND x.cancelada_en IS NULL;
    NEW.vigente_desde := greatest(NEW.emitida_en, vence_anterior + 1);
    IF s.modalidad = 'renovacion' AND EXISTS (SELECT 1 FROM apd.acreditacion x WHERE x.id = s.acreditacion_anterior_id AND x.cancelada_en IS NOT NULL) THEN
      PERFORM apd.error('renovacion_de_cancelada', 'La acreditación que se renovaba fue cancelada: no se emite la renovación');
    END IF;
    -- La poda vigente del dictaminador ya se comprobó al iniciar la solicitud; aquí no se repite (R39).
    -- El número es provisional: Liber definirá el formato del folio de la acreditación [pendiente].
    NEW.numero := (CASE NEW.tipo_acreditacion WHEN 'poda' THEN 'PD' ELSE 'DT' END) || '-'
      || extract(year FROM NEW.emitida_en)::text || '-'
      || apd.con_ceros(apd.siguiente_folio(CASE NEW.tipo_acreditacion WHEN 'poda' THEN 'PD' ELSE 'DT' END,
                                           extract(year FROM NEW.emitida_en)::smallint), 4);
  ELSIF coalesce(trim(NEW.numero), '') = '' THEN
    PERFORM apd.error('migrada_sin_numero', 'Una acreditación migrada conserva el número que ya tenía');
  END IF;
  -- El día anterior al aniversario. La que empieza un 29 de febrero vence el 28 de febrero siguiente (decisión del 19/10/2026)
  NEW.vence_en := (NEW.vigente_desde + interval '1 year')::date
    - CASE WHEN to_char(NEW.vigente_desde, 'MM-DD') = '02-29' THEN 0 ELSE 1 END;
  RETURN NEW;
END $$;
CREATE TRIGGER acreditacion_alta BEFORE INSERT ON apd.acreditacion
  FOR EACH ROW EXECUTE FUNCTION apd.acreditacion_alta();

CREATE FUNCTION apd.acreditacion_emitida() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM apd.registrar(CASE WHEN NEW.origen = 'sistema' THEN 'emision' ELSE 'migracion' END,
    'acreditacion', NEW.id::text,
    format('%s · %s · vigente del %s al %s', NEW.numero, NEW.tipo_acreditacion, NEW.vigente_desde, NEW.vence_en));
  IF NEW.origen = 'sistema' THEN
    UPDATE apd.solicitud SET estado = 'acreditada' WHERE id = NEW.solicitud_id;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER acreditacion_emitida AFTER INSERT ON apd.acreditacion
  FOR EACH ROW EXECUTE FUNCTION apd.acreditacion_emitida();

-- La acreditación nace al aprobar, con la fecha del examen, aunque la credencial se recoja otro día (arts. 11, 45 y 46 de los
-- lineamientos; decisión de Liber del 29/12/2026). La llaman los disparadores del examen. No se emite, y la solicitud se queda
-- aprobada:
--   · si su factura es en parcialidades (PPD, sólo gobierno): hasta que la institución liquide (D8, 13/12/2026). Mientras la
--     base no guarde los pagos (P219, bloque 4), la emite el personal cuando Facturación le confirma la liquidación;
--   · si la acreditación que renovaba se canceló (P120).
CREATE FUNCTION apd.emitir_al_aprobar(p_solicitud uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO apd.acreditacion (solicitante_id, tipo_acreditacion, solicitud_id)
  SELECT s.solicitante_id, s.tipo_acreditacion, s.id FROM apd.solicitud s
   WHERE s.id = p_solicitud AND s.estado = 'aprobada'
     AND NOT EXISTS (SELECT 1 FROM apd.factura f WHERE f.id = s.factura_id AND f.metodo_pago = 'PPD')
     AND NOT EXISTS (SELECT 1 FROM apd.acreditacion x WHERE x.id = s.acreditacion_anterior_id AND s.modalidad = 'renovacion' AND x.cancelada_en IS NOT NULL);
END $$;

-- Una acreditación emitida no se edita: sólo se registra la entrega (y se deshace, si fue un error) y se cancela, una vez (P120).
CREATE FUNCTION apd.acreditacion_cambio() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE falta text;
BEGIN
  -- Cancelación (P120, sesión de trabajo del 23/10/2026): la registran la Dirección y la administración (los perfiles del
  -- parámetro perfiles_cancelan_acreditacion, P27: directivo y administracion; decisión de Liber del 15/12/2026: la persona
  -- instructora ya no cancela y la administración puede todo), con motivo y fundamento; sólo de una acreditación vigente ese día. La
  -- base pone el día y quién; ya no se deshace ni se cambia.
  IF (NEW.cancelada_en, NEW.cancelada_por, NEW.cancelacion_motivo, NEW.cancelacion_fundamento)
     IS DISTINCT FROM (OLD.cancelada_en, OLD.cancelada_por, OLD.cancelacion_motivo, OLD.cancelacion_fundamento) THEN
    IF OLD.cancelada_en IS NOT NULL THEN
      PERFORM apd.error('acreditacion_ya_cancelada', format('La acreditación %s ya está cancelada: la cancelación no se cambia', OLD.numero));
    END IF;
    IF apd.contexto('usuario_tipo') <> 'personal' OR apd.contexto('usuario') = ''
       OR NOT apd.contexto('perfil') = ANY (string_to_array(replace(apd.parametro_texto('perfiles_cancelan_acreditacion'), ' ', ''), ',')) THEN
      PERFORM apd.error('cancelacion_sin_permiso', 'Solo el perfil directivo y la administración del sistema pueden cancelar una acreditación');
    END IF;
    IF length(trim(coalesce(NEW.cancelacion_motivo, ''))) < 10 THEN
      PERFORM apd.error('cancelacion_sin_motivo', 'Escriba el motivo de la cancelación (al menos 10 caracteres)');
    END IF;
    IF trim(coalesce(NEW.cancelacion_fundamento, '')) = '' THEN
      PERFORM apd.error('cancelacion_sin_fundamento', 'Escriba el fundamento de la cancelación');
    END IF;
    -- También la renovada que todavía no empieza (por_iniciar): se puede cancelar antes de que valga
    IF NOT apd.acreditacion_vigente(OLD.id) AND apd.estado_acreditacion(OLD.id) <> 'por_iniciar' THEN
      PERFORM apd.error('cancelacion_no_vigente', format('Solo se cancela una acreditación vigente: la %s ya no lo está', OLD.numero));
    END IF;
    NEW.cancelacion_motivo := trim(NEW.cancelacion_motivo);
    NEW.cancelacion_fundamento := trim(NEW.cancelacion_fundamento);
    NEW.cancelada_en := apd.ahora();
    NEW.cancelada_por := apd.contexto('usuario');
  END IF;
  IF (NEW.numero, NEW.solicitante_id, NEW.tipo_acreditacion, NEW.solicitud_id, NEW.emitida_en, NEW.vigente_desde, NEW.vence_en,
      NEW.origen, NEW.folio_origen)
     IS DISTINCT FROM
     (OLD.numero, OLD.solicitante_id, OLD.tipo_acreditacion, OLD.solicitud_id, OLD.emitida_en, OLD.vigente_desde, OLD.vence_en,
      OLD.origen, OLD.folio_origen) THEN
    PERFORM apd.error('acreditacion_inmutable', 'Una acreditación emitida no se modifica; solo se registra su entrega o su cancelación');
  END IF;
  IF OLD.entregada_en IS NOT NULL AND NEW.entregada_en IS NOT NULL AND NEW.entregada_en <> OLD.entregada_en THEN
    PERFORM apd.error('entrega_ya_registrada', 'La entrega ya está registrada');
  END IF;
  -- Deshacer una entrega registrada por error (auditoría C8-10, 23/12/2026): la Dirección o la administración
  -- (perfiles_reabren), con motivo. La credencial vuelve a estar por entregar, y su fotografía y su comprobante de recepción
  -- dejan de ser los vigentes: al entregarla de verdad se cargan otros. No, si está cancelada o si la persona ya pidió
  -- reponerla (quien pide otra dice que la recibió).
  IF OLD.entregada_en IS NOT NULL AND NEW.entregada_en IS NULL THEN
    IF apd.contexto('usuario_tipo') <> 'personal'
       OR NOT apd.contexto('perfil') = ANY (string_to_array(replace(apd.parametro_texto('perfiles_reabren'), ' ', ''), ',')) THEN
      PERFORM apd.error('deshacer_entrega_sin_permiso', 'Deshace una entrega la Dirección o la administración');
    END IF;
    IF OLD.origen <> 'sistema' THEN
      PERFORM apd.error('entrega_ya_registrada', 'Esta credencial se entregó antes del sistema: su entrega no se deshace aquí');
    END IF;
    IF OLD.cancelada_en IS NOT NULL OR NEW.cancelada_en IS NOT NULL THEN
      PERFORM apd.error('entrega_de_cancelada', 'La acreditación está cancelada: su entrega ya no se cambia');
    END IF;
    IF EXISTS (SELECT 1 FROM apd.reposicion r WHERE r.acreditacion_id = OLD.id AND r.estado <> 'cancelada') THEN
      PERFORM apd.error('entrega_con_reposicion', 'La persona ya pidió reponer esta credencial: su entrega no se deshace');
    END IF;
    IF length(trim(apd.contexto('motivo'))) < 10 THEN
      PERFORM apd.error('deshacer_entrega_sin_motivo', 'Escriba por qué se deshace la entrega (al menos 10 caracteres): queda en el historial');
    END IF;
    UPDATE apd.documento d SET vigente = false
     WHERE d.solicitud_id = OLD.solicitud_id AND d.vigente
       AND d.requisito IN (SELECT r.clave FROM apd.requisito r WHERE r.momento = 'entrega');
    PERFORM apd.anotar_correccion(OLD.solicitante_id, OLD.solicitud_id, 'entrega',
      format('%s entregada el %s', OLD.numero, to_char(OLD.entregada_en, 'DD/MM/YYYY')), 'Por entregar');
  END IF;
  IF NEW.entregada_en IS NOT NULL AND OLD.entregada_en IS NULL THEN
    -- La registra, a su nombre, quien atiende en el Vivero (perfiles_atienden, 26/12/2026)
    IF apd.contexto('usuario') = '' OR NOT apd.perfil_en('perfiles_atienden') THEN
      PERFORM apd.error('carga_de_personal', 'La entrega la registra atención de trámites o la administración del sistema');
    END IF;
    IF OLD.cancelada_en IS NOT NULL THEN
      PERFORM apd.error('entrega_de_cancelada', 'Una acreditación cancelada no se entrega');
    END IF;
    IF NEW.entregada_en > apd.hoy() THEN
      PERFORM apd.error('entrega_futura', 'La entrega no puede registrarse con fecha futura');
    END IF;
    -- Al entregar (decisiones 2026-10-14): se toma en el lugar la fotografía que lleva la credencial y la
    -- persona firma el comprobante de recepción que imprime el sistema; el personal carga los dos antes de
    -- marcar la entrega. Las migradas se entregaron fuera del sistema.
    IF NEW.origen = 'sistema' THEN
      SELECT rc.requisito INTO falta
        FROM apd.solicitud s
        JOIN apd.requisito_curso rc ON rc.tipo_acreditacion = s.tipo_acreditacion AND rc.modalidad = s.modalidad
        JOIN apd.requisito r ON r.clave = rc.requisito
       WHERE s.id = NEW.solicitud_id AND rc.obligatorio AND r.forma = 'documento' AND r.momento = 'entrega'
         AND NOT EXISTS (SELECT 1 FROM apd.documento d WHERE d.solicitud_id = s.id AND d.requisito = rc.requisito AND d.vigente)
       ORDER BY rc.orden LIMIT 1;
      IF falta = 'foto_credencial' THEN
        PERFORM apd.error('sin_foto_credencial', 'Cargue la fotografía tomada para la credencial antes de registrar la entrega');
      ELSIF falta IS NOT NULL THEN
        PERFORM apd.error('sin_acuse_entrega', 'Cargue el comprobante de recepción firmado antes de registrar la entrega');
      END IF;
    END IF;
    PERFORM apd.registrar('entrega', 'acreditacion', NEW.id::text, format('%s entregada el %s', NEW.numero, NEW.entregada_en));
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER acreditacion_cambio BEFORE UPDATE ON apd.acreditacion
  FOR EACH ROW EXECUTE FUNCTION apd.acreditacion_cambio();

-- Lo que sigue a una cancelación (P120): queda en la bitácora con el motivo y el fundamento; la reposición abierta de su
-- credencial se cancela (ya no hay credencial que reponer) y los trámites abiertos que la renuevan se cancelan con el motivo
-- (una cancelada no se renueva; si la solicitud ya está aprobada, la emisión la rechaza: renovacion_de_cancelada). Si la
-- renovación ya se emitió y todavía no empieza, se cancela con el mismo motivo y fundamento: si no, la persona volvería a
-- estar acreditada al vencer la que se le canceló (26/12/2026).
CREATE FUNCTION apd.acreditacion_cancelada() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.cancelada_en IS NULL AND NEW.cancelada_en IS NOT NULL THEN
    PERFORM apd.registrar('cancelacion', 'acreditacion', NEW.id::text,
      format('%s cancelada · motivo: %s · fundamento: %s', NEW.numero, NEW.cancelacion_motivo, NEW.cancelacion_fundamento));
    UPDATE apd.reposicion SET estado = 'cancelada', observacion = 'La acreditación se canceló.'
     WHERE acreditacion_id = NEW.id AND estado IN ('solicitada', 'con_observaciones', 'acta_aceptada');
    UPDATE apd.solicitud SET estado = 'cancelada', motivo_cierre = format('La acreditación %s que se renovaba fue cancelada.', NEW.numero)
     WHERE acreditacion_anterior_id = NEW.id AND modalidad = 'renovacion'
       AND estado NOT IN ('aprobada', 'acreditada', 'no_acreditada', 'sin_derecho_examen', 'cancelada', 'concluida_sin_atender', 'rechazada');
    UPDATE apd.acreditacion r SET cancelacion_motivo = NEW.cancelacion_motivo, cancelacion_fundamento = NEW.cancelacion_fundamento
     WHERE r.solicitante_id = NEW.solicitante_id AND r.tipo_acreditacion = NEW.tipo_acreditacion AND r.id <> NEW.id
       AND r.cancelada_en IS NULL AND r.emitida_en <= apd.hoy() AND r.vigente_desde > apd.hoy();
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER acreditacion_cancelada AFTER UPDATE ON apd.acreditacion
  FOR EACH ROW EXECUTE FUNCTION apd.acreditacion_cancelada();

-- Un folio fiscal ampara un solo pago (auditoría 2026-12-12, E2-01). Desde el bloque 3 de facturación (13/12/2026) toda
-- factura vive en apd.factura, la de una solicitud y la de una reposición: el folio no se repite ahí, y una factura ampara
-- solicitudes o una reposición, nunca las dos (factura_de_otro_pago). Una factura de gobierno puede ser la de varias
-- solicitudes: eso no es repetir el folio, es ligar la misma factura.
-- El candado por folio hace que dos cargas del mismo folio al mismo tiempo se esperen: la segunda ve lo que confirmó la
-- primera (escenario 6 de probar-concurrencia.sh).
CREATE FUNCTION apd.folio_fiscal_repetido(p_folio text, p_factura uuid) RETURNS boolean
  LANGUAGE plpgsql AS $$
BEGIN
  IF p_folio IS NULL THEN RETURN false; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('apd.folio_fiscal'), hashtext(p_folio));
  RETURN EXISTS (SELECT 1 FROM apd.factura WHERE folio_fiscal = p_folio AND id IS DISTINCT FROM p_factura AND retirada_en IS NULL);
END $$;

-- ───────────────────────────── Factura del pago (bloque 2 de facturación) ─────────────────────────────
-- Decisiones de Liber del 11/12/2026: la factura siempre se emite; con los datos fiscales de la persona o a público en
-- general (RFC genérico, una sola persona); sólo la de una institución de gobierno ampara a varias personas, a nombre de
-- la institución; las parcialidades (método PPD), sólo gobierno. El personal carga el XML del CFDI y la base lee de él
-- todos los datos: lo que mande el navegador en esas columnas se ignora. No se corrige ni se borra.
-- El texto de un atributo del XML como se lee: PostgreSQL lo entrega con sus signos escritos en clave («&amp;» por «&»)
CREATE FUNCTION apd.texto_de_xml(x xml) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT replace(replace(replace(replace(replace(coalesce(x::text, ''), '&lt;', '<'), '&gt;', '>'), '&quot;', '"'), '&apos;', ''''), '&amp;', '&')
$$;
CREATE FUNCTION apd.factura_alta() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  ns text[] := ARRAY[ARRAY['cfdi', 'http://www.sat.gob.mx/cfd/4'], ARRAY['tfd', 'http://www.sat.gob.mx/TimbreFiscalDigital']];
  dato text;
BEGIN
  -- Quitarla (apd.factura_retirar): sólo la regla de la solicitud, y nada más cambia
  IF TG_OP = 'UPDATE' AND pg_trigger_depth() > 1 AND OLD.retirada_en IS NULL AND NEW.retirada_en IS NOT NULL
     AND to_jsonb(NEW) - ARRAY['retirada_en', 'retirada_por', 'retiro_motivo'] = to_jsonb(OLD) - ARRAY['retirada_en', 'retirada_por', 'retiro_motivo'] THEN
    RETURN NEW;
  END IF;
  IF TG_OP <> 'INSERT' THEN
    PERFORM apd.error('factura_inmutable', 'La factura no se corrige ni se borra: si estaba mal, cargue la correcta');
  END IF;
  -- La carga facturación o, al reponer una credencial, quien atiende (perfiles_atienden; 29/12/2026)
  IF apd.contexto('usuario_tipo') <> 'personal' OR apd.contexto('usuario') = ''
     OR NOT (apd.contexto('perfil') IN ('facturacion', 'administracion') OR apd.perfil_en('perfiles_atienden')) THEN
    PERFORM apd.error('factura_de_personal', 'La factura la carga facturación, atención de trámites o la administración del sistema');
  END IF;
  -- Sin declaración de tipo de documento: nada de entidades externas
  IF NEW.xml::text ~* '<!DOCTYPE' THEN
    PERFORM apd.error('factura_xml_invalido', 'El archivo no es el XML de una factura (CFDI 4.0)');
  END IF;
  dato := (xpath('/cfdi:Comprobante/@Version', NEW.xml, ns))[1]::text;
  IF dato IS DISTINCT FROM '4.0' THEN
    PERFORM apd.error('factura_xml_invalido', 'El archivo no es el XML de una factura (CFDI 4.0)');
  END IF;
  IF (xpath('/cfdi:Comprobante/@TipoDeComprobante', NEW.xml, ns))[1]::text IS DISTINCT FROM 'I' THEN
    PERFORM apd.error('factura_no_ingreso', 'El XML no es de una factura de ingreso (tipo I): un complemento de pago o una nota de crédito no sirven aquí');
  END IF;
  NEW.folio_fiscal := upper((xpath('//tfd:TimbreFiscalDigital/@UUID', NEW.xml, ns))[1]::text);
  IF NEW.folio_fiscal IS NULL THEN
    PERFORM apd.error('factura_sin_timbre', 'El XML no trae el timbre del SAT (folio fiscal): cargue la factura ya timbrada');
  END IF;
  -- Las cuotas son en pesos: el total de una factura en otra moneda no se compara con ellas (29/12/2026)
  IF (xpath('/cfdi:Comprobante/@Moneda', NEW.xml, ns))[1]::text IS DISTINCT FROM 'MXN' THEN
    PERFORM apd.error('factura_moneda', 'La factura debe estar en pesos mexicanos (moneda MXN)');
  END IF;
  NEW.rfc_emisor := upper(apd.texto_de_xml((xpath('/cfdi:Comprobante/cfdi:Emisor/@Rfc', NEW.xml, ns))[1]));
  -- La factura la emite la Secretaría (decisión de Liber del 13/12/2026): su RFC es un parámetro; vacío, no se revisa
  -- (mientras Finanzas lo confirma)
  IF btrim(apd.parametro_texto('factura_rfc_emisor')) <> '' AND NEW.rfc_emisor <> upper(btrim(apd.parametro_texto('factura_rfc_emisor'))) THEN
    PERFORM apd.error('factura_emisor', format('La factura no la emitió la Secretaría: el XML trae el RFC emisor %s y se espera %s',
      NEW.rfc_emisor, upper(btrim(apd.parametro_texto('factura_rfc_emisor')))));
  END IF;
  NEW.rfc_receptor := upper(apd.texto_de_xml((xpath('/cfdi:Comprobante/cfdi:Receptor/@Rfc', NEW.xml, ns))[1]));
  NEW.nombre_receptor := apd.texto_de_xml((xpath('/cfdi:Comprobante/cfdi:Receptor/@Nombre', NEW.xml, ns))[1]);
  -- El total, sólo cifras y su punto decimal, como lo escribe el SAT
  IF (xpath('/cfdi:Comprobante/@Total', NEW.xml, ns))[1]::text !~ '^[0-9]{1,15}([.][0-9]{1,6})?$' THEN
    PERFORM apd.error('factura_xml_invalido', 'El XML de la factura trae el total o la fecha con otra forma');
  END IF;
  BEGIN
    NEW.total := (xpath('/cfdi:Comprobante/@Total', NEW.xml, ns))[1]::text::numeric;
    NEW.fecha_emision := (xpath('/cfdi:Comprobante/@Fecha', NEW.xml, ns))[1]::text::timestamp;
  EXCEPTION WHEN invalid_text_representation OR invalid_datetime_format OR datetime_field_overflow THEN
    PERFORM apd.error('factura_xml_invalido', 'El XML de la factura trae el total o la fecha con otra forma');
  END;
  NEW.metodo_pago := coalesce((xpath('/cfdi:Comprobante/@MetodoPago', NEW.xml, ns))[1]::text, '');
  NEW.forma_pago := (xpath('/cfdi:Comprobante/@FormaPago', NEW.xml, ns))[1]::text;
  IF NEW.total IS NULL OR NEW.fecha_emision IS NULL THEN
    PERFORM apd.error('factura_xml_invalido', 'El XML de la factura no trae el total o la fecha');
  END IF;
  NEW.xml_sha256 := encode(sha256(convert_to(NEW.xml::text, 'UTF8')), 'hex');
  NEW.registrada_por := apd.contexto('usuario');
  NEW.registrada_en := apd.ahora();
  NEW.retirada_en := NULL; NEW.retirada_por := NULL; NEW.retiro_motivo := NULL;
  -- Un folio fiscal no se repite: con su mensaje, no sólo la restricción única
  IF apd.folio_fiscal_repetido(NEW.folio_fiscal, NEW.id) THEN
    PERFORM apd.error('folio_fiscal_repetido', 'Ese folio fiscal ya está registrado: si es la factura de gobierno de varias personas, elíjala en lugar de cargarla otra vez');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER factura_alta BEFORE INSERT OR UPDATE OR DELETE ON apd.factura
  FOR EACH ROW EXECUTE FUNCTION apd.factura_alta();

CREATE FUNCTION apd.factura_registrar() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM apd.registrar('factura', 'factura', NEW.id::text,
    format('folio fiscal %s · %s · %s · total %s · %s · XML %s (%s)', NEW.folio_fiscal, NEW.rfc_receptor, NEW.nombre_receptor,
           NEW.total, NEW.metodo_pago, NEW.xml_nombre_original, NEW.xml_sha256));
  RETURN NULL;
END $$;
CREATE TRIGGER factura_registrar AFTER INSERT ON apd.factura
  FOR EACH ROW EXECUTE FUNCTION apd.factura_registrar();

-- Quitar una factura cargada en la solicitud equivocada (auditoría C8, caso 2, 23/12/2026). Si ya no ampara a nadie, queda
-- retirada con su motivo y su folio fiscal, libre para cargarla en la solicitud correcta; la de gobierno que ampara a otras
-- personas sigue valiendo para ellas. El PDF deja de ser el vigente en ese expediente. Corre con los permisos de quien
-- instala (la cuenta del servicio no cambia una factura) y sólo desde apd.solicitud_cambio.
CREATE FUNCTION apd.factura_retirar(s apd.solicitud) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = apd, pg_temp AS $$
BEGIN
  IF pg_trigger_depth() = 0 THEN
    PERFORM apd.error('bitacora_directa', 'Esto solo lo hacen las reglas de la base');
  END IF;
  -- El mismo candado que apd.comprobar_factura: nadie liga esta factura mientras se quita
  PERFORM pg_advisory_xact_lock(hashtext('apd.factura'), hashtext(s.factura_id::text));
  UPDATE apd.documento SET vigente = false WHERE solicitud_id = s.id AND requisito = 'factura_pago' AND vigente;
  UPDATE apd.factura f SET retirada_en = apd.ahora(), retirada_por = apd.contexto('usuario'), retiro_motivo = trim(apd.contexto('motivo'))
   WHERE f.id = s.factura_id
     AND NOT EXISTS (SELECT 1 FROM apd.solicitud o WHERE o.factura_id = f.id AND o.id <> s.id);
END $$;

-- Las reglas de la factura frente a la solicitud que ampara (y a las demás que ya ampara)
CREATE FUNCTION apd.comprobar_factura(s apd.solicitud) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  f apd.factura;
  gob boolean := apd.es_gobierno(s.adscripcion);
  otras integer;
  suma numeric;
BEGIN
  -- Dos personas de la misma institución en citas simultáneas: la segunda espera y ve a la primera
  PERFORM pg_advisory_xact_lock(hashtext('apd.factura'), hashtext(s.factura_id::text));
  SELECT * INTO f FROM apd.factura WHERE id = s.factura_id;
  IF f.retirada_en IS NOT NULL THEN
    PERFORM apd.error('factura_retirada', 'Esa factura se quitó: cárguela otra vez en la solicitud que ampara');
  END IF;
  -- La factura de una credencial repuesta no ampara además una solicitud (bloque 3 de facturación)
  IF EXISTS (SELECT 1 FROM apd.reposicion WHERE factura_id = f.id) THEN
    PERFORM apd.error('factura_de_otro_pago', 'Esa factura ya ampara la reposición de una credencial: cargue la del pago de esta solicitud');
  END IF;
  SELECT count(*), coalesce(sum(pago_monto), 0) INTO otras, suma
    FROM apd.solicitud WHERE factura_id = f.id AND id <> s.id;
  IF s.factura_con_datos IS NOT DISTINCT FROM false AND f.rfc_receptor <> 'XAXX010101000' THEN
    PERFORM apd.error('factura_generica', 'La persona pidió su factura a público en general: el RFC de la factura debe ser el genérico XAXX010101000');
  END IF;
  IF otras > 0 AND f.rfc_receptor = 'XAXX010101000' THEN
    PERFORM apd.error('factura_publico_una', 'Una factura a público en general ampara a una sola persona');
  END IF;
  IF otras > 0 AND (NOT gob OR EXISTS (SELECT 1 FROM apd.solicitud o WHERE o.factura_id = f.id AND o.id <> s.id
                                         AND (NOT apd.es_gobierno(o.adscripcion) OR o.organizacion_id IS DISTINCT FROM s.organizacion_id))) THEN
    PERFORM apd.error('factura_compartida', 'Solo una factura de gobierno ampara a varias personas, y todas deben ser de la misma institución');
  END IF;
  IF f.metodo_pago = 'PPD' AND NOT gob THEN
    PERFORM apd.error('factura_ppd', 'Solo las instituciones de gobierno pagan en parcialidades (factura con método PPD)');
  END IF;
  IF f.metodo_pago = 'PUE' AND f.total < suma + coalesce(s.pago_monto, 0) THEN
    PERFORM apd.error('factura_insuficiente', format('El total de la factura (%s) no cubre la cuota de las %s personas que ampararía (%s)',
                                                      f.total, otras + 1, suma + coalesce(s.pago_monto, 0)));
  END IF;
END $$;

-- ───────────────────────────── Reposición de la credencial ─────────────────────────────
-- P140, sesión de trabajo del 23/10/2026: la persona con su acreditación vigente pide la reposición de la credencial por
-- pérdida o robo, con el acta que levantó; el personal revisa el acta (la acepta o le pone observaciones y la persona
-- carga otra); con el acta aceptada, la persona paga la cuota de reposición (apd.cuota) y en el Vivero el personal valida
-- la factura y le entrega la credencial repuesta. La acreditación no cambia: mismo número, misma emisión, misma vigencia.
--   solicitada → acta_aceptada | con_observaciones (personal) → (con observaciones) solicitada, con otra acta (la persona)
--   Por deterioro (art. 15 de los lineamientos; auditoría C8-07, Liber, 21/12/2026) no hay acta: nace en acta_aceptada,
--   con la cuota de hoy, y al entregar la nueva el personal marca que recibió la deteriorada (credencial_devuelta).
--   acta_aceptada → repuesta (personal, con la factura: el XML en apd.factura, desde el bloque 3 de facturación) · cualquiera abierta → cancelada (con motivo; la base, si se
--   cancela la acreditación)
CREATE FUNCTION apd.reposicion_alta() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE a apd.acreditacion;
BEGIN
  IF apd.contexto('usuario_tipo') <> 'solicitante' THEN
    PERFORM apd.error('reposicion_de_la_persona', 'La reposición la pide la persona titular desde «Mis trámites»');
  END IF;
  SELECT * INTO a FROM apd.acreditacion WHERE id = NEW.acreditacion_id FOR UPDATE;
  -- Sólo la titular pide la reposición de su credencial (P170)
  PERFORM apd.comprobar_pertenencia(a.solicitante_id);
  IF NOT apd.acreditacion_vigente(a.id) THEN
    PERFORM apd.error('reposicion_no_vigente', 'Solo se repone la credencial de una acreditación vigente');
  END IF;
  -- Una credencial del sistema que todavía no se recoge no se repone: se recoge (las migradas se entregaron fuera de él)
  IF a.origen = 'sistema' AND a.entregada_en IS NULL THEN
    PERFORM apd.error('reposicion_sin_entrega', 'Tu credencial todavía no se te entrega: recógela en el Vivero');
  END IF;
  IF EXISTS (SELECT 1 FROM apd.reposicion r WHERE r.acreditacion_id = a.id AND r.estado IN ('solicitada', 'con_observaciones', 'acta_aceptada')) THEN
    PERFORM apd.error('reposicion_en_curso', 'Ya pediste la reposición de esta credencial: síguela en «Mis trámites»');
  END IF;
  NEW.observacion := '';
  NEW.solicitada_en := apd.ahora();
  NEW.estado_desde := NEW.solicitada_en;
  NEW.revisada_por := NULL; NEW.revisada_en := NULL; NEW.pago_monto := NULL;
  NEW.factura_id := NULL;
  NEW.repuesta_en := NULL; NEW.repuesta_por := NULL;
  NEW.credencial_devuelta := false;
  IF NEW.motivo = 'deterioro' THEN
    -- Sin acta: no hay nada que revisar; paga la cuota vigente hoy y entrega la deteriorada al recoger la nueva
    IF num_nonnulls(NEW.acta_archivo_clave, NEW.acta_nombre_original, NEW.acta_tipo_mime, NEW.acta_tamano_bytes, NEW.acta_sha256) > 0 THEN
      PERFORM apd.error('deterioro_sin_acta', 'Por deterioro no se carga acta: entregas la credencial deteriorada al recibir la nueva');
    END IF;
    NEW.estado := 'acta_aceptada';
    NEW.pago_monto := (SELECT c.monto FROM apd.cuota c WHERE c.clave = 'reposicion_credencial' AND c.vigente_desde <= apd.hoy());
    NEW.acta_nombre_archivo := '';
    RETURN NEW;
  END IF;
  IF NEW.acta_archivo_clave IS NULL THEN
    PERFORM apd.error('acta_requerida', 'Por pérdida o robo, carga el acta que levantaste');
  END IF;
  IF NEW.acta_tamano_bytes > apd.parametro_texto('tamano_maximo_archivo_bytes')::integer THEN
    PERFORM apd.error('archivo_grande', format('El acta pesa más de %s MB', apd.parametro_texto('tamano_maximo_archivo_bytes')::integer / 1048576));
  END IF;
  NEW.estado := 'solicitada';
  NEW.acta_nombre_archivo := apd.nombre_de_archivo('ACTA DE PERDIDA O ROBO', a.solicitante_id, NEW.acta_tipo_mime);
  RETURN NEW;
END $$;
CREATE TRIGGER reposicion_alta BEFORE INSERT ON apd.reposicion
  FOR EACH ROW EXECUTE FUNCTION apd.reposicion_alta();

CREATE FUNCTION apd.reposicion_cambio() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  tipo text := apd.contexto('usuario_tipo');
  acta_cambia boolean := (NEW.acta_archivo_clave, NEW.acta_nombre_original, NEW.acta_tipo_mime, NEW.acta_tamano_bytes, NEW.acta_sha256)
                         IS DISTINCT FROM (OLD.acta_archivo_clave, OLD.acta_nombre_original, OLD.acta_tipo_mime, OLD.acta_tamano_bytes, OLD.acta_sha256);
  c apd.cuota;
  f apd.factura;
BEGIN
  IF (NEW.id, NEW.acreditacion_id, NEW.solicitada_en) IS DISTINCT FROM (OLD.id, OLD.acreditacion_id, OLD.solicitada_en)
     OR NEW.motivo IS DISTINCT FROM OLD.motivo AND NOT (OLD.estado = 'con_observaciones' AND NEW.estado = 'solicitada') THEN
    PERFORM apd.error('campo_inmutable', 'La acreditación, el motivo y la fecha de la reposición no se cambian');
  END IF;
  -- Al corregir el acta se puede cambiar entre pérdida y robo, nunca a deterioro (no lleva acta)
  IF NEW.motivo = 'deterioro' AND OLD.motivo <> 'deterioro' THEN
    PERFORM apd.error('campo_inmutable', 'Una reposición con acta no pasa a deterioro: cancélala y pide otra');
  END IF;
  -- Lo pone la base
  NEW.estado_desde := OLD.estado_desde; NEW.revisada_por := OLD.revisada_por; NEW.revisada_en := OLD.revisada_en;
  NEW.pago_monto := OLD.pago_monto; NEW.repuesta_en := OLD.repuesta_en; NEW.repuesta_por := OLD.repuesta_por;
  NEW.acta_nombre_archivo := OLD.acta_nombre_archivo;
  -- Lo deteriorado sólo se marca al entregar la nueva
  IF NEW.credencial_devuelta IS DISTINCT FROM OLD.credencial_devuelta AND NOT (OLD.estado = 'acta_aceptada' AND NEW.estado = 'repuesta') THEN
    PERFORM apd.error('devuelta_fuera_de_turno', 'La credencial deteriorada se recibe al entregar la nueva');
  END IF;
  -- Candado sobre la acreditación (decisión 4 del 19/10/2026): una cancelación al mismo tiempo espera a este cambio, o
  -- éste a ella, y la regla ve lo que hizo la otra (escenarios 5b y 5c de probar-concurrencia.sh)
  PERFORM 1 FROM apd.acreditacion WHERE id = NEW.acreditacion_id FOR UPDATE;
  -- La persona sólo cambia el acta o cancela la reposición de su propia credencial (P170)
  PERFORM apd.comprobar_pertenencia((SELECT solicitante_id FROM apd.acreditacion WHERE id = NEW.acreditacion_id));
  IF NEW.estado <> OLD.estado AND NOT (OLD.estado, NEW.estado) IN (('solicitada', 'acta_aceptada'), ('solicitada', 'con_observaciones'), ('con_observaciones', 'solicitada'),
                                      ('acta_aceptada', 'repuesta'), ('solicitada', 'cancelada'), ('con_observaciones', 'cancelada'), ('acta_aceptada', 'cancelada')) THEN
    PERFORM apd.error('transicion_reposicion', format('Este cambio no está permitido: una reposición «%s» no puede pasar a «%s»',
      apd.nombre_estado(OLD.estado), apd.nombre_estado(NEW.estado)));
  END IF;
  -- El acta sólo cambia cuando la persona la corrige; la factura, sólo al entregar la credencial
  IF acta_cambia AND NOT (OLD.estado = 'con_observaciones' AND NEW.estado = 'solicitada') THEN
    PERFORM apd.error('acta_fuera_de_turno', 'El acta solo se cambia cuando tiene observaciones por corregir');
  END IF;
  IF NEW.factura_id IS DISTINCT FROM OLD.factura_id AND NOT (OLD.estado = 'acta_aceptada' AND NEW.estado = 'repuesta') THEN
    PERFORM apd.error('factura_fuera_de_turno', 'La factura se carga al entregar la credencial repuesta');
  END IF;
  IF NEW.estado = OLD.estado THEN
    IF NEW.observacion IS DISTINCT FROM OLD.observacion THEN
      PERFORM apd.error('transicion_reposicion', 'La observación se escribe al revisar el acta');
    END IF;
    RETURN NEW;
  END IF;
  -- Las atienden los perfiles de perfiles_atienden (atención de trámites y administración; por lista de quien sí puede desde
  -- el 26/12/2026): revisan el acta, entregan la credencial repuesta y la cancelan. La persona titular cancela la suya, y la
  -- base, la de una acreditación que se cancela. Los demás perfiles sólo consultan (auditoría 2026-12-12, E1-02; 15/12/2026)
  IF ((NEW.estado IN ('acta_aceptada', 'con_observaciones', 'repuesta') AND tipo = 'personal')
      OR (NEW.estado = 'cancelada' AND tipo <> 'solicitante' AND pg_trigger_depth() < 2))
     AND NOT apd.perfil_en('perfiles_atienden') THEN
    PERFORM apd.error('reposicion_solo_consulta', 'Las reposiciones las atiende atención de trámites o la administración del sistema');
  END IF;
  CASE NEW.estado
    WHEN 'acta_aceptada', 'con_observaciones' THEN
      IF tipo <> 'personal' OR apd.contexto('usuario') = '' THEN
        PERFORM apd.error('reposicion_de_personal', 'El acta la revisa el personal de la Secretaría');
      END IF;
      IF NOT apd.acreditacion_vigente(NEW.acreditacion_id) THEN
        PERFORM apd.error('reposicion_no_vigente', 'Solo se repone la credencial de una acreditación vigente');
      END IF;
      IF NEW.estado = 'con_observaciones' AND length(trim(NEW.observacion)) < 10 THEN
        PERFORM apd.error('observaciones_vacias', 'Escriba qué debe corregir la persona en su acta (al menos 10 caracteres)');
      END IF;
      IF NEW.estado = 'acta_aceptada' THEN
        NEW.observacion := '';
        -- El monto que se le indica: el vigente hoy; un cambio posterior no lo altera
        SELECT * INTO c FROM apd.cuota WHERE clave = 'reposicion_credencial';
        NEW.pago_monto := CASE WHEN c.vigente_desde <= apd.hoy() THEN c.monto END;
      END IF;
      NEW.revisada_por := apd.contexto('usuario');
      NEW.revisada_en := apd.ahora();
    WHEN 'solicitada' THEN
      IF tipo <> 'solicitante' THEN
        PERFORM apd.error('reposicion_de_la_persona', 'El acta corregida la carga la persona titular desde «Mis trámites»');
      END IF;
      IF NOT acta_cambia OR NEW.acta_archivo_clave IS NOT DISTINCT FROM OLD.acta_archivo_clave THEN
        PERFORM apd.error('acta_sin_cambio', 'Carga el acta corregida');
      END IF;
      IF NEW.acta_tamano_bytes > apd.parametro_texto('tamano_maximo_archivo_bytes')::integer THEN
        PERFORM apd.error('archivo_grande', format('El acta pesa más de %s MB', apd.parametro_texto('tamano_maximo_archivo_bytes')::integer / 1048576));
      END IF;
      NEW.observacion := '';
      NEW.acta_nombre_archivo := apd.nombre_de_archivo('ACTA DE PERDIDA O ROBO', (SELECT solicitante_id FROM apd.acreditacion WHERE id = NEW.acreditacion_id), NEW.acta_tipo_mime);
    WHEN 'repuesta' THEN
      IF tipo <> 'personal' OR apd.contexto('usuario') = '' THEN
        PERFORM apd.error('reposicion_de_personal', 'La credencial repuesta la entrega el personal de la Secretaría');
      END IF;
      IF NOT apd.acreditacion_vigente(NEW.acreditacion_id) THEN
        PERFORM apd.error('reposicion_no_vigente', 'Solo se repone la credencial de una acreditación vigente');
      END IF;
      -- La factura con su XML (bloque 3 de facturación, decisión de Liber del 13/12/2026): la base ya leyó de él los datos
      IF NEW.factura_id IS NULL THEN
        PERFORM apd.error('sin_factura', 'Cargue el XML de la factura de la cuota de reposición');
      END IF;
      -- Por deterioro, la nueva sólo se entrega a cambio de la deteriorada (art. 15, fracc. I)
      IF NEW.motivo = 'deterioro' AND NOT NEW.credencial_devuelta THEN
        PERFORM apd.error('sin_credencial_devuelta', 'Reciba la credencial deteriorada antes de entregar la nueva');
      END IF;
      IF NEW.motivo <> 'deterioro' THEN NEW.credencial_devuelta := false; END IF;
      SELECT * INTO f FROM apd.factura WHERE id = NEW.factura_id;
      IF f.retirada_en IS NOT NULL THEN
        PERFORM apd.error('factura_retirada', 'Esa factura se quitó: cárguela otra vez');
      END IF;
      -- Ampara sólo esta reposición: ni otra ni una solicitud (el folio fiscal ya no se repite en apd.factura)
      IF EXISTS (SELECT 1 FROM apd.solicitud WHERE factura_id = f.id)
         OR EXISTS (SELECT 1 FROM apd.reposicion WHERE factura_id = f.id AND id <> NEW.id) THEN
        PERFORM apd.error('factura_de_otro_pago', 'Esa factura ya ampara otro pago: cargue la de la cuota de esta reposición');
      END IF;
      -- La reposición la paga la persona: en una sola exhibición, por la cuota que se le indicó
      IF f.metodo_pago = 'PPD' THEN
        PERFORM apd.error('factura_ppd', 'La cuota de reposición se paga en una sola exhibición (factura con método PUE)');
      END IF;
      IF NEW.pago_monto IS NOT NULL AND f.total < NEW.pago_monto THEN
        PERFORM apd.error('factura_insuficiente', format('El total de la factura (%s) no cubre la cuota de reposición (%s)', f.total, NEW.pago_monto));
      END IF;
      NEW.repuesta_en := apd.hoy();
      NEW.repuesta_por := apd.contexto('usuario');
    WHEN 'cancelada' THEN
      IF length(trim(NEW.observacion)) = 0 THEN
        PERFORM apd.error('reposicion_sin_motivo', 'Diga por qué se cancela la reposición');
      END IF;
  END CASE;
  NEW.estado_desde := apd.ahora();
  RETURN NEW;
END $$;
CREATE TRIGGER reposicion_cambio BEFORE UPDATE ON apd.reposicion
  FOR EACH ROW EXECUTE FUNCTION apd.reposicion_cambio();

CREATE FUNCTION apd.reposicion_registrar() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE n text := (SELECT numero FROM apd.acreditacion WHERE id = NEW.acreditacion_id);
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM apd.registrar('reposicion', 'acreditacion', NEW.acreditacion_id::text,
      CASE WHEN NEW.motivo = 'deterioro' THEN format('%s · reposición pedida por deterioro, sin acta · cuota %s', n, coalesce(NEW.pago_monto::text, 'sin monto'))
        ELSE format('%s · reposición pedida por %s · acta %s (%s)', n, CASE NEW.motivo WHEN 'robo' THEN 'robo' ELSE 'pérdida' END, NEW.acta_archivo_clave, NEW.acta_sha256) END);
  ELSIF NEW.estado <> OLD.estado OR NEW.acta_archivo_clave IS DISTINCT FROM OLD.acta_archivo_clave THEN
    PERFORM apd.registrar('reposicion', 'acreditacion', NEW.acreditacion_id::text,
      concat_ws(' · ', n, format('reposición %s → %s', OLD.estado, NEW.estado),
        CASE WHEN NEW.acta_archivo_clave IS DISTINCT FROM OLD.acta_archivo_clave THEN format('acta %s (%s) en lugar de %s (%s)', NEW.acta_archivo_clave, NEW.acta_sha256, OLD.acta_archivo_clave, OLD.acta_sha256) END,
        nullif(NEW.observacion, ''),
        CASE WHEN NEW.estado = 'acta_aceptada' THEN format('cuota %s', coalesce(NEW.pago_monto::text, 'sin monto')) END,
        CASE WHEN NEW.estado = 'repuesta' THEN format('factura %s; credencial repuesta el %s, mismo número y vigencia',
          coalesce((SELECT format('%s · %s · %s', f.folio_fiscal, f.rfc_receptor, f.nombre_receptor) FROM apd.factura f WHERE f.id = NEW.factura_id), 'sin factura'), NEW.repuesta_en) END,
        CASE WHEN NEW.estado = 'repuesta' AND NEW.credencial_devuelta THEN 'recibió la credencial deteriorada' END));
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER reposicion_registrar AFTER INSERT OR UPDATE ON apd.reposicion
  FOR EACH ROW EXECUTE FUNCTION apd.reposicion_registrar();

-- ───────────────────────────── Solicitudes ─────────────────────────────

-- SECURITY DEFINER (con search_path fijo): el folio sale de apd.siguiente_folio, que la cuenta del servicio no puede
-- llamar directo (decisión 6, 2026-10-19)
CREATE FUNCTION apd.solicitud_alta() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = apd, pg_temp AS $$
DECLARE
  anio smallint := extract(year FROM apd.hoy())::smallint;
  en_curso text;
BEGIN
  PERFORM apd.comprobar_tabla(TG_RELID, 'apd.solicitud');
  -- Pertenencia (P170): la persona solicitante sólo toca lo suyo
  PERFORM apd.comprobar_pertenencia(NEW.solicitante_id);
  -- La solicitud la inicia la propia persona, no el personal ni una tarea a su nombre (decisión de Liber del
  -- 29/12/2026)
  IF apd.contexto('usuario_tipo') IN ('personal', 'sistema') THEN
    PERFORM apd.error('solicitud_de_la_persona', 'La solicitud la inicia y la envía la propia persona, desde su cuenta');
  END IF;
  IF NEW.estado <> 'borrador' THEN
    PERFORM apd.error('alta_fuera_de_borrador', 'Una solicitud nace como borrador');
  END IF;
  PERFORM apd.comprobar_elegibilidad(NEW);
  -- Solicitudes que una persona inicia en un día, como máximo (parámetro solicitudes_por_dia, 24/12/2026)
  IF apd.contexto('usuario_tipo') = 'solicitante' AND (SELECT count(*) FROM apd.solicitud d WHERE d.solicitante_id = NEW.solicitante_id
       AND (d.creada_en AT TIME ZONE 'America/Mexico_City')::date = apd.hoy()) >= apd.parametro_texto('solicitudes_por_dia')::integer THEN
    PERFORM apd.error('solicitudes_del_dia', format('Hoy ya iniciaste %s solicitudes, el máximo por día. Mañana puedes iniciar otra', apd.parametro_texto('solicitudes_por_dia')));
  END IF;
  -- Una sola solicitud activa por persona y tipo de acreditación, con su código y su mensaje (auditoría «intentar
  -- romperlo» 2026-10-18, bloque 2, F1 3: dos pestañas enviaban dos solicitudes de poda). El índice único
  -- solicitud_una_activa sigue como última defensa si dos altas llegan al mismo tiempo (23505); la API responde a los dos
  -- con este mismo mensaje. Va después de la elegibilidad: quien no puede tramitar esa acreditación lo sabe primero.
  SELECT s.folio INTO en_curso FROM apd.solicitud s
   WHERE s.solicitante_id = NEW.solicitante_id AND s.tipo_acreditacion = NEW.tipo_acreditacion
     AND s.estado NOT IN ('acreditada', 'no_acreditada', 'sin_derecho_examen', 'cancelada', 'concluida_sin_atender', 'rechazada')
   LIMIT 1;
  IF en_curso IS NOT NULL THEN
    PERFORM apd.error('solicitud_activa', format('Ya tienes un trámite en curso de esta acreditación (folio %s)', en_curso));
  END IF;
  -- Adscripción (decisión 2026-12-11): es de la solicitud. Si no viene, se propone la de su solicitud anterior
  -- más reciente, para que la persona sólo la confirme o la cambie; la primera vez queda vacía y la responde.
  IF NEW.adscripcion IS NULL THEN
    SELECT a.adscripcion, a.organizacion_id INTO NEW.adscripcion, NEW.organizacion_id
      FROM apd.solicitud a
     WHERE a.solicitante_id = NEW.solicitante_id AND a.adscripcion IS NOT NULL
     ORDER BY a.creada_en DESC LIMIT 1;
  END IF;
  PERFORM apd.comprobar_adscripcion(NEW.adscripcion, NEW.organizacion_id);
  NEW.folio := 'APD-S-' || anio || '-' || apd.con_ceros(apd.siguiente_folio('S', anio), 5);
  NEW.creada_en := apd.ahora();
  NEW.estado_desde := NEW.creada_en;
  NEW.enviada_en := NULL;
  NEW.lista_para_curso_en := NULL;
  NEW.pago_referencia := NULL;
  NEW.pago_monto := NULL;
  NEW.pago_cuota := NULL; NEW.reduccion_autorizada := NULL; NEW.reduccion_anio := NULL; NEW.reduccion_porcentaje := NULL;
  NEW.factura_id := NULL;
  -- Lo que se llena después, con sus propias reglas, nace vacío (29/12/2026); el folio de Kobo, sólo la migración
  NEW.cita_en := NULL;
  NEW.motivo_cierre := NULL;
  NEW.estado_antes_cierre := NULL;
  IF apd.contexto('usuario_tipo') <> 'migracion' THEN NEW.folio_origen := NULL; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER solicitud_alta BEFORE INSERT ON apd.solicitud
  FOR EACH ROW EXECUTE FUNCTION apd.solicitud_alta();

CREATE FUNCTION apd.solicitud_alta_registrar() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM apd.registrar('alta', 'solicitud', NEW.id::text,
    format('%s · %s %s', NEW.folio, NEW.tipo_acreditacion, NEW.modalidad));
  RETURN NULL;
END $$;
CREATE TRIGGER solicitud_alta_registrar AFTER INSERT ON apd.solicitud
  FOR EACH ROW EXECUTE FUNCTION apd.solicitud_alta_registrar();

-- ¿Puede esta persona tramitar este curso hoy? Se comprueba al iniciar la solicitud y, si en borrador
-- cambia el curso o la acreditación a renovar, otra vez en ese momento. No se vuelve a comprobar al enviar
-- ni al emitir (corrección R05 y R39, 2026-10-14).
CREATE FUNCTION apd.comprobar_elegibilidad(s apd.solicitud) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  previa  record;
  estado_anterior text;
  hoy date := apd.hoy();
BEGIN
  -- Mayoría de edad para las dos acreditaciones (P138, sesión de trabajo del 23/10/2026): edad_minima años cumplidos el día
  -- de la solicitud, con la fecha de nacimiento de la CURP
  IF (apd.curp_nacimiento((SELECT curp FROM apd.solicitante WHERE id = s.solicitante_id))
        + make_interval(years => apd.parametro_texto('edad_minima')::integer))::date > hoy THEN
    PERFORM apd.error('menor_de_edad', format('Para solicitar una acreditación necesitas tener %s años cumplidos: según tu CURP, todavía no los tienes',
      apd.parametro_texto('edad_minima')));
  END IF;
  -- Dictaminador: poda vigente al iniciar la solicitud
  IF s.tipo_acreditacion = 'dictaminador' AND NOT apd.poda_vigente(s.solicitante_id, hoy) THEN
    PERFORM apd.error('sin_poda_vigente', 'Para tramitar la acreditación de dictaminador necesitas la de poda y derribo vigente');
  END IF;
  -- Dictaminador por primera vez: la acreditación de poda y derribo durante al menos anios_poda_dictaminador años
  -- consecutivos (sesión de trabajo del 23/10/2026; apd.poda_continua_desde). La renovación de dictaminador sigue pidiendo
  -- sólo la poda vigente.
  IF s.tipo_acreditacion = 'dictaminador' AND s.modalidad = 'nueva'
     -- La misma cuenta que dice el mensaje: el aniversario de quien empezó un 29 de febrero es el 28 (29/12/2026)
     AND (apd.poda_continua_desde(s.solicitante_id, hoy) + make_interval(years => apd.parametro_texto('anios_poda_dictaminador')::integer))::date > hoy THEN
    PERFORM apd.error('poda_menos_de_dos_anios', format(
      'Para la acreditación de dictaminador necesitas tener la de poda y derribo durante al menos %s años consecutivos: tienes la tuya sin interrupción desde el %s, así que podrás solicitarla a partir del %s',
      apd.parametro_texto('anios_poda_dictaminador'),
      to_char(apd.poda_continua_desde(s.solicitante_id, hoy), 'DD/MM/YYYY'),
      to_char((apd.poda_continua_desde(s.solicitante_id, hoy) + make_interval(years => apd.parametro_texto('anios_poda_dictaminador')::integer))::date, 'DD/MM/YYYY')));
  END IF;

  IF s.modalidad = 'renovacion' THEN
    -- La acreditación más reciente de ese tipo, dentro de su ventana
    -- Con candado sobre la acreditación que se renueva (auditoría 2026-12-12, E2-03): si al mismo tiempo se cancela, una
    -- de las dos espera a la otra; la renovación ve la cancelación, o la cancelación cierra la renovación ya confirmada
    -- (escenario 14 de probar-concurrencia.sh)
    SELECT a.solicitante_id, a.tipo_acreditacion, a.emitida_en, a.vence_en INTO previa
      FROM apd.acreditacion a WHERE a.id = s.acreditacion_anterior_id FOR SHARE;
    IF previa.solicitante_id <> s.solicitante_id OR previa.tipo_acreditacion <> s.tipo_acreditacion THEN
      PERFORM apd.error('anterior_no_corresponde', 'La acreditación a renovar no es tuya o no es de este tipo');
    END IF;
    IF EXISTS (SELECT 1 FROM apd.acreditacion a
                WHERE a.solicitante_id = s.solicitante_id AND a.tipo_acreditacion = s.tipo_acreditacion
                  AND a.emitida_en > previa.emitida_en) THEN
      PERFORM apd.error('anterior_no_es_la_ultima', 'Solo se renueva la acreditación más reciente');
    END IF;
    estado_anterior := apd.estado_acreditacion(s.acreditacion_anterior_id, hoy);
    IF estado_anterior IN ('vigente', 'por_iniciar') THEN
      PERFORM apd.error('renovacion_anticipada', format(
        'Tu acreditación todavía no entra en periodo de renovación: podrás renovarla desde el %s',
        to_char(previa.vence_en - apd.parametro_texto('dias_antes_renovacion')::integer, 'DD/MM/YYYY')));
    ELSIF estado_anterior = 'vencida_no_renovable' THEN
      PERFORM apd.error('renovacion_vencida', 'Tu acreditación venció hace más de un año: debes tramitarla como solicitud nueva');
    ELSIF estado_anterior = 'cancelada' THEN
      -- Una cancelada no se renueva (P120). Si puede volver a solicitarla como nueva y cuándo lo fija la Dirección Jurídica
      -- (lineamientos, Cap. X): mientras, una cancelada no impide una solicitud nueva
      PERFORM apd.error('renovacion_cancelada', 'Tu acreditación fue cancelada: no se puede renovar');
    END IF;
  ELSE
    -- Nueva: no si ya tiene una de ese tipo vigente o todavía renovable (deducido de «pasado el año se
    -- tramita como nueva»; [pendiente] confirmar con Liber)
    IF EXISTS (SELECT 1 FROM apd.acreditacion a
                WHERE a.solicitante_id = s.solicitante_id AND a.tipo_acreditacion = s.tipo_acreditacion
                  AND apd.estado_acreditacion(a.id, hoy) IN ('por_iniciar', 'vigente', 'por_vencer', 'vencida_renovable')
                  -- Una que ya se renovó no cuenta: manda la más reciente (si ésa se canceló, puede solicitar como nueva; P120)
                  AND NOT EXISTS (SELECT 1 FROM apd.acreditacion b WHERE b.solicitante_id = a.solicitante_id
                                   AND b.tipo_acreditacion = a.tipo_acreditacion AND b.emitida_en > a.emitida_en)) THEN
      PERFORM apd.error('debe_renovar', 'Ya tienes una acreditación de este tipo vigente o en periodo de renovación: tramita una renovación');
    END IF;
  END IF;
END $$;

-- Al enviar: perfil y documentos obligatorios que se cargan en línea
CREATE FUNCTION apd.comprobar_envio(s apd.solicitud) RETURNS void LANGUAGE plpgsql AS $$
DECLARE faltan text; perfil text;
BEGIN
  -- Estudios: en los dos tipos, el nivel; con licenciatura o posgrado, la carrera; en dictaminador con licenciatura,
  -- además, su situación (con posgrado se asume titulada, 2026-10-18; en poda no se pregunta, sesión del 23/10/2026); con
  -- carrera técnica, cuál (decisión 2026-10-17)
  IF s.nivel_estudios IS NULL
     OR (s.nivel_estudios IN ('licenciatura', 'maestria', 'doctorado') AND coalesce(trim(s.carrera), '') = '')
     OR (s.tipo_acreditacion = 'dictaminador' AND s.nivel_estudios = 'licenciatura' AND s.estatus_estudios IS NULL)
     OR (s.nivel_estudios = 'tecnica' AND coalesce(trim(s.carrera_tecnica), '') = '') THEN
    PERFORM apd.error('faltan_estudios', CASE WHEN s.tipo_acreditacion = 'dictaminador'
      THEN 'Indica tu último nivel de estudios; si es licenciatura o posgrado, tu carrera (y, con licenciatura, su situación); si es carrera técnica, cuál'
      ELSE 'Indica tu último nivel de estudios; si es licenciatura o posgrado, tu carrera; si es carrera técnica, cuál' END);
  END IF;
  -- La experiencia se comprueba en la primera vez; la renovación no la vuelve a pedir (decisión 2026-10-18)
  IF s.tipo_acreditacion = 'dictaminador' AND s.modalidad = 'nueva' THEN
    IF s.anios_experiencia IS NULL THEN
      PERFORM apd.error('falta_perfil', 'Indica tus años de experiencia en manejo de arbolado');
    END IF;
    -- Se calcula aquí, no se lee de la columna: el disparador del perfil corre después que el de cambio
    perfil := apd.perfil_academico(s.nivel_estudios, s.estatus_estudios,
                (apd.carrera_de(s.carrera)).grupo);
    -- Un perfil que no cumple (hasta preparatoria, licenciatura en curso o trunca, carrera no afín) SÍ se envía: lo
    -- revisa y decide el personal en la revisión documental (decisión 2026-10-15, Liber). Con perfil por clasificar o que no
    -- cumple, tener menos años tampoco impide enviar: el mínimo real lo fija la Secretaría al revisar (decisión de Liber del
    -- 14/12/2026). En los perfiles ciertos el mínimo se exige.
    IF perfil NOT IN ('por_clasificar', 'no_cumple') AND s.anios_experiencia < apd.experiencia_minima(perfil) THEN
      PERFORM apd.error('experiencia_insuficiente', format('Tu perfil pide al menos %s años de experiencia en manejo de arbolado', apd.experiencia_minima(perfil)));
    END IF;
  END IF;
  -- La factura siempre se emite: con los datos fiscales de la persona o a público en general. Cuál, lo responde la persona
  -- en la solicitud; la constancia de situación fiscal se pide sólo en el primer caso (decisión de Liber del 2026-12-11)
  IF s.factura_con_datos IS NULL THEN
    PERFORM apd.error('sin_respuesta_factura', 'Indica si quieres tu factura con tus datos fiscales o a público en general');
  END IF;
  SELECT string_agg(r.nombre, ', ' ORDER BY rc.orden) INTO faltan
    FROM apd.requisito_curso rc JOIN apd.requisito r ON r.clave = rc.requisito
   WHERE rc.tipo_acreditacion = s.tipo_acreditacion AND rc.modalidad = s.modalidad
     AND rc.obligatorio AND r.forma = 'documento' AND r.momento = 'en_linea'
     AND (r.condicion IS NULL OR (r.condicion = 'factura_con_datos' AND s.factura_con_datos))
     AND NOT EXISTS (SELECT 1 FROM apd.documento d
                      WHERE d.solicitud_id = s.id AND d.requisito = rc.requisito AND d.vigente);
  IF faltan IS NOT NULL THEN
    PERFORM apd.error('faltan_documentos', 'Faltan documentos: ' || faltan);
  END IF;
  -- Solicitud nueva con documentos «si aplica» (dictaminador: identificación y domicilio, decisión de Liber del 13/12/2026,
  -- P224): se reutiliza el aceptado en otra solicitud de la persona; si no tiene ninguno aceptado, lo carga ahora
  IF s.modalidad = 'nueva' THEN
    SELECT string_agg(r.nombre, ', ' ORDER BY rc.orden) INTO faltan
      FROM apd.requisito_curso rc JOIN apd.requisito r ON r.clave = rc.requisito
     WHERE rc.tipo_acreditacion = s.tipo_acreditacion AND rc.modalidad = s.modalidad
       AND NOT rc.obligatorio AND r.forma = 'documento' AND r.momento = 'en_linea'
       AND NOT EXISTS (SELECT 1 FROM apd.documento d
                        WHERE d.solicitud_id = s.id AND d.requisito = rc.requisito AND d.vigente)
       AND NOT EXISTS (SELECT 1 FROM apd.documento d JOIN apd.solicitud o ON o.id = d.solicitud_id
                        WHERE o.solicitante_id = s.solicitante_id AND o.id <> s.id AND d.requisito = rc.requisito
                          AND d.vigente AND d.estado = 'aceptado');
    IF faltan IS NOT NULL THEN
      PERFORM apd.error('faltan_documentos_previos', 'No tenemos estos documentos de un trámite anterior: cárgalos ahora. Faltan: ' || faltan);
    END IF;
  END IF;
  -- Quien viene del registro anterior (Kobo), que no guardó archivos, en su primera renovación en el sistema carga todos
  -- los documentos, como una solicitud nueva (decisión 2026-10-18): los «si aplica» se vuelven obligatorios
  IF s.modalidad = 'renovacion'
     AND (SELECT origen FROM apd.acreditacion WHERE id = s.acreditacion_anterior_id) = 'kobo'
     AND NOT EXISTS (SELECT 1 FROM apd.documento d JOIN apd.solicitud o ON o.id = d.solicitud_id
                      WHERE o.solicitante_id = s.solicitante_id AND o.id <> s.id) THEN
    SELECT string_agg(r.nombre, ', ' ORDER BY rc.orden) INTO faltan
      FROM apd.requisito_curso rc JOIN apd.requisito r ON r.clave = rc.requisito
     WHERE rc.tipo_acreditacion = s.tipo_acreditacion AND rc.modalidad = s.modalidad
       AND r.forma = 'documento' AND r.momento = 'en_linea'
       AND NOT EXISTS (SELECT 1 FROM apd.documento d
                        WHERE d.solicitud_id = s.id AND d.requisito = rc.requisito AND d.vigente);
    IF faltan IS NOT NULL THEN
      PERFORM apd.error('faltan_documentos_kobo', 'Tu acreditación viene del registro anterior, que no guardó tus documentos: en esta primera renovación cárgalos todos. Faltan: ' || faltan);
    END IF;
  END IF;
END $$;

-- Máquina de estados de la solicitud. Cada transición se comprueba contra los datos, no contra quién la
-- pide: «inscrita» exige una inscripción activa, «aprobada» un examen aprobatorio, etcétera.
-- A dónde regresa una solicitud cerrada si la Dirección la reabre (auditoría C8, D3): la rechazada, a revisión; la que se
-- quedó sin derecho a examen, a la espera de grupo; la cancelada o concluida, al paso en que estaba (si tenía grupo, a la
-- espera: su lugar ya se liberó). Sin estado anterior registrado (cerrada antes de esta regla), no se reabre.
CREATE FUNCTION apd.destino_reapertura(s apd.solicitud) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT CASE
    WHEN s.estado = 'rechazada' THEN 'enviada'
    WHEN s.estado = 'sin_derecho_examen' THEN 'lista_para_curso'
    WHEN s.estado IN ('cancelada', 'concluida_sin_atender') THEN
      CASE WHEN s.estado_antes_cierre IN ('inscrita', 'lista_para_curso') THEN 'lista_para_curso'
           WHEN s.estado_antes_cierre IN ('borrador', 'enviada', 'con_observaciones', 'validada_en_linea') THEN s.estado_antes_cierre END
  END $$;

-- Lo que mueve reabrir, con los permisos de quien instala (la cuenta del servicio no anula citas a mano): la última
-- inasistencia deja de contar si se cerró por inasistencias, y sale del grupo concluido si se quedó sin derecho a examen.
-- Sólo desde apd.solicitud_cambio.
CREATE FUNCTION apd.reabrir_aplicar(s apd.solicitud) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = apd, pg_temp AS $$
BEGIN
  IF pg_trigger_depth() = 0 THEN
    PERFORM apd.error('bitacora_directa', 'Esto solo lo hacen las reglas de la base');
  END IF;
  IF s.estado = 'concluida_sin_atender' AND s.estado_antes_cierre = 'validada_en_linea' THEN
    UPDATE apd.cita SET anulada = true
     WHERE id = (SELECT c.id FROM apd.cita c WHERE c.solicitud_id = s.id AND c.resultado = 'no_se_presento' AND NOT c.anulada
                  ORDER BY c.programada_en DESC LIMIT 1);
  END IF;
  IF s.estado = 'sin_derecho_examen' THEN
    UPDATE apd.inscripcion SET activa = false, motivo_baja = 'Solicitud reabierta: ' || trim(apd.contexto('motivo'))
     WHERE solicitud_id = s.id AND activa;
  END IF;
END $$;

CREATE FUNCTION apd.solicitud_cambio() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  permitidas text[];
  ultima     text;
  curso      apd.curso;
  ins        apd.inscripcion;
  cal        numeric;
  dias       integer;
  perfil_nuevo text;
BEGIN
  -- Pertenencia (P170): la persona solicitante sólo toca lo suyo
  PERFORM apd.comprobar_pertenencia(OLD.solicitante_id);
  IF NEW.folio <> OLD.folio OR NEW.solicitante_id <> OLD.solicitante_id OR NEW.creada_en <> OLD.creada_en THEN
    PERFORM apd.error('campo_inmutable', 'El folio, la persona y la fecha de alta de una solicitud no se cambian');
  END IF;
  -- Mientras la solicitud está en manos de la persona (borrador o por corregir), el personal no la llena ni la envía por
  -- ella; sí la puede cancelar (decisión de Liber del 29/12/2026)
  IF apd.contexto('usuario_tipo') IN ('personal', 'sistema') AND pg_trigger_depth() < 2 AND OLD.estado IN ('borrador', 'con_observaciones')
     AND (NEW.estado = 'enviada'
          OR (NEW.tipo_acreditacion, NEW.modalidad, NEW.acreditacion_anterior_id, NEW.adscripcion, NEW.organizacion_id, NEW.factura_con_datos,
              NEW.nivel_estudios, NEW.carrera, NEW.carrera_tecnica, NEW.estatus_estudios, NEW.anios_experiencia) IS DISTINCT FROM
             (OLD.tipo_acreditacion, OLD.modalidad, OLD.acreditacion_anterior_id, OLD.adscripcion, OLD.organizacion_id, OLD.factura_con_datos,
              OLD.nivel_estudios, OLD.carrera, OLD.carrera_tecnica, OLD.estatus_estudios, OLD.anios_experiencia)) THEN
    PERFORM apd.error('solicitud_de_la_persona', 'La solicitud la inicia y la envía la propia persona, desde su cuenta');
  END IF;
  IF OLD.estado NOT IN ('borrador', 'con_observaciones')
     AND (NEW.tipo_acreditacion, NEW.modalidad, NEW.acreditacion_anterior_id) IS DISTINCT FROM
         (OLD.tipo_acreditacion, OLD.modalidad, OLD.acreditacion_anterior_id) THEN
    PERFORM apd.error('solicitud_cerrada', 'Los datos de la solicitud solo se pueden cambiar mientras es borrador o cuando tiene observaciones por corregir');
  END IF;
  -- La adscripción y los estudios de una solicitud enviada (bloque 3 de «Corregir un dato», 22/12/2026; P216): la persona
  -- ya no los cambia; si se equivocó o cambió de trabajo, lo pide en su cita o por soporte y el personal los corrige
  -- (apd.anotar_correccion, en apd.solicitud_cambio_registrar) antes de que tenga grupo, porque la adscripción decide el
  -- bloque y el grupo propio de gobierno. Con observaciones los corrige la propia persona si se observó su documento
  -- (correccion_solo_observado, abajo); si no, el personal los corrige cuando la reenvíe.
  IF OLD.estado NOT IN ('borrador', 'con_observaciones')
     AND ((NEW.adscripcion, NEW.organizacion_id) IS DISTINCT FROM (OLD.adscripcion, OLD.organizacion_id)
          OR (NEW.nivel_estudios, NEW.carrera, NEW.carrera_tecnica, NEW.estatus_estudios, NEW.anios_experiencia)
             IS DISTINCT FROM (OLD.nivel_estudios, OLD.carrera, OLD.carrera_tecnica, OLD.estatus_estudios, OLD.anios_experiencia)) THEN
    IF apd.contexto('usuario_tipo') = 'personal' THEN
      IF OLD.estado IN ('inscrita', 'aprobada', 'no_acreditada', 'sin_derecho_examen', 'acreditada') THEN
        PERFORM apd.error('correccion_con_grupo', 'Ya tiene grupo: la adscripción y los estudios se corrigen antes de inscribirla. Désela de baja del grupo, corríjalos y vuelva a inscribirla');
      ELSIF OLD.estado NOT IN ('enviada', 'validada_en_linea', 'lista_para_curso') THEN
        PERFORM apd.error('solicitud_cerrada', 'Esta solicitud ya se cerró: sus datos no se corrigen');
      END IF;
      -- Una factura de gobierno que ampara a varias personas es de una sola institución (factura_compartida): mientras no se
      -- quite (apd.factura_retirar), la adscripción de una de ellas no cambia
      IF (NEW.adscripcion, NEW.organizacion_id) IS DISTINCT FROM (OLD.adscripcion, OLD.organizacion_id) AND OLD.factura_id IS NOT NULL
         AND EXISTS (SELECT 1 FROM apd.solicitud o WHERE o.factura_id = OLD.factura_id AND o.id <> OLD.id) THEN
        PERFORM apd.error('correccion_factura_compartida', 'Su factura ampara a otras personas de la misma institución: la adscripción se corrige cuando Facturación quite esa factura de esta solicitud');
      END IF;
      -- Los estudios corregidos, completos como se piden al enviar
      IF (NEW.nivel_estudios, NEW.carrera, NEW.carrera_tecnica, NEW.estatus_estudios, NEW.anios_experiencia)
             IS DISTINCT FROM (OLD.nivel_estudios, OLD.carrera, OLD.carrera_tecnica, OLD.estatus_estudios, OLD.anios_experiencia)
         AND (NEW.nivel_estudios IS NULL
              OR (NEW.nivel_estudios IN ('licenciatura', 'maestria', 'doctorado') AND nullif(trim(coalesce(NEW.carrera, '')), '') IS NULL)
              OR (NEW.nivel_estudios = 'tecnica' AND nullif(trim(coalesce(NEW.carrera_tecnica, '')), '') IS NULL)
              OR (OLD.tipo_acreditacion = 'dictaminador' AND NEW.nivel_estudios = 'licenciatura' AND NEW.estatus_estudios IS NULL)
              OR (OLD.tipo_acreditacion = 'dictaminador' AND OLD.modalidad = 'nueva' AND NEW.anios_experiencia IS NULL)) THEN
        PERFORM apd.error('correccion_estudios_incompletos', 'Faltan datos de los estudios: el nivel, la carrera y, en dictaminador, la situación de la licenciatura y los años de experiencia');
      END IF;
      -- Dictaminador ya revisado: el perfil que se aceptó tiene que seguir cumpliendo con los estudios corregidos; si no, la
      -- corrección necesita otra revisión documental (en «enviada» todavía la decide la revisión)
      IF OLD.tipo_acreditacion = 'dictaminador' AND OLD.estado IN ('validada_en_linea', 'lista_para_curso')
         AND (NEW.nivel_estudios, NEW.carrera, NEW.carrera_tecnica, NEW.estatus_estudios, NEW.anios_experiencia)
             IS DISTINCT FROM (OLD.nivel_estudios, OLD.carrera, OLD.carrera_tecnica, OLD.estatus_estudios, OLD.anios_experiencia) THEN
        perfil_nuevo := apd.perfil_academico(NEW.nivel_estudios, CASE WHEN NEW.nivel_estudios = 'licenciatura' THEN NEW.estatus_estudios END,
                                       (apd.carrera_de(NEW.carrera)).grupo);
        IF perfil_nuevo IS NULL OR perfil_nuevo IN ('por_clasificar', 'no_cumple') THEN
          PERFORM apd.error('correccion_perfil_no_cumple', 'Con esos estudios el perfil de dictaminador queda por clasificar o no cumple: no se corrige aquí. En su cita de cotejo documental, marque su comprobante de estudios y regrésele la solicitud con observaciones; si el cotejo documental ya terminó, la Dirección lo regresa primero a «Cita asignada»');
        END IF;
        IF OLD.modalidad = 'nueva' AND coalesce(NEW.anios_experiencia, 0) < apd.experiencia_minima(perfil_nuevo) THEN
          PERFORM apd.error('correccion_perfil_no_cumple', format('Con esos estudios el perfil pide al menos %s años de experiencia y la solicitud tiene %s: no se corrige aquí. En su cita de cotejo documental, marque su comprobante de estudios y regrésele la solicitud con observaciones; si el cotejo documental ya terminó, la Dirección lo regresa primero a «Cita asignada»',
            apd.experiencia_minima(perfil_nuevo), coalesce(NEW.anios_experiencia::text, '0')));
        END IF;
      END IF;
    ELSE
      PERFORM apd.error('solicitud_cerrada', 'Los datos de la solicitud solo se pueden cambiar mientras es borrador o cuando tiene observaciones por corregir');
    END IF;
  END IF;
  -- La factura, igual, salvo un caso (Liber, 20/12/2026): quien pidió en línea factura a público en general y en su cita
  -- de cotejo documental trae su constancia de situación fiscal. El personal la cambia a su nombre durante la cita abierta
  -- y antes de que haya factura; luego carga la constancia (apd.documento_alta), sin la cual el cotejo no termina.
  IF OLD.estado NOT IN ('borrador', 'con_observaciones') AND NEW.factura_con_datos IS DISTINCT FROM OLD.factura_con_datos
     AND NOT (OLD.estado = 'validada_en_linea' AND OLD.factura_con_datos IS NOT DISTINCT FROM false AND NEW.factura_con_datos
              AND OLD.factura_id IS NULL AND apd.contexto('usuario_tipo') = 'personal'
              AND EXISTS (SELECT 1 FROM apd.cita c WHERE c.solicitud_id = OLD.id AND c.resultado IN ('pendiente', 'en_pausa'))) THEN
    IF OLD.factura_con_datos IS NOT DISTINCT FROM false AND NEW.factura_con_datos THEN
      PERFORM apd.error('factura_fuera_de_cita', 'La factura a su nombre la registra el personal en la cita de cotejo documental, antes de cargar la factura');
    END IF;
    PERFORM apd.error('solicitud_cerrada', 'Los datos de la solicitud solo se pueden cambiar mientras es borrador o cuando tiene observaciones por corregir');
  END IF;
  -- Al corregir, sólo lo observado (Liber, 14/12/2026): con observaciones no cambian la adscripción ni, salvo que se
  -- observara su documento, los estudios (comprobante de estudios, R53) ni la factura (constancia de situación fiscal)
  IF OLD.estado = 'con_observaciones' THEN
    IF (NEW.adscripcion, NEW.organizacion_id) IS DISTINCT FROM (OLD.adscripcion, OLD.organizacion_id) THEN
      PERFORM apd.error('correccion_solo_observado', 'Al corregir solo cambia lo que la Secretaría observó: la adscripción de la solicitud no cambia');
    END IF;
    IF (NEW.nivel_estudios, NEW.carrera, NEW.carrera_tecnica, NEW.estatus_estudios, NEW.anios_experiencia)
       IS DISTINCT FROM (OLD.nivel_estudios, OLD.carrera, OLD.carrera_tecnica, OLD.estatus_estudios, OLD.anios_experiencia)
       AND NOT EXISTS (SELECT 1 FROM apd.documento d WHERE d.solicitud_id = OLD.id AND d.vigente
                         AND d.requisito = 'comprobante_estudios' AND d.estado = 'con_observacion') THEN
      PERFORM apd.error('correccion_solo_observado', 'Al corregir solo cambia lo que la Secretaría observó: los estudios cambian solo si se observó tu comprobante de estudios');
    END IF;
    IF NEW.factura_con_datos IS DISTINCT FROM OLD.factura_con_datos
       AND NOT EXISTS (SELECT 1 FROM apd.documento d WHERE d.solicitud_id = OLD.id AND d.vigente
                         AND d.requisito = 'constancia_situacion_fiscal' AND d.estado = 'con_observacion') THEN
      PERFORM apd.error('correccion_solo_observado', 'Al corregir solo cambia lo que la Secretaría observó: la factura cambia solo si se observó tu constancia de situación fiscal');
    END IF;
  END IF;
  IF (NEW.adscripcion, NEW.organizacion_id) IS DISTINCT FROM (OLD.adscripcion, OLD.organizacion_id) THEN
    -- La adscripción de una solicitud la cambia sólo su dueña (P170, auditoría 2026-12-12) o, ya enviada, el personal
    PERFORM apd.comprobar_pertenencia(OLD.solicitante_id);
    PERFORM apd.comprobar_adscripcion(NEW.adscripcion, NEW.organizacion_id);
  END IF;
  IF OLD.estado <> 'borrador' AND (NEW.tipo_acreditacion, NEW.modalidad) IS DISTINCT FROM (OLD.tipo_acreditacion, OLD.modalidad) THEN
    PERFORM apd.error('curso_fijo', 'El curso de una solicitud enviada no cambia: cancélala en «Mis trámites» (o pídelo a la Secretaría si ya pasaste tu cotejo documental) y crea otra');
  END IF;
  -- Cambiar en borrador el curso o la acreditación a renovar es como iniciar de nuevo
  IF (NEW.tipo_acreditacion, NEW.modalidad, NEW.acreditacion_anterior_id)
     IS DISTINCT FROM (OLD.tipo_acreditacion, OLD.modalidad, OLD.acreditacion_anterior_id) THEN
    PERFORM apd.comprobar_elegibilidad(NEW);
  END IF;
  -- Quien manda las fechas de control y la referencia de pago es la base
  NEW.pago_referencia := OLD.pago_referencia;
  NEW.pago_monto := OLD.pago_monto;
  NEW.pago_cuota := OLD.pago_cuota; NEW.reduccion_anio := OLD.reduccion_anio; NEW.reduccion_porcentaje := OLD.reduccion_porcentaje;
  -- Si tiene autorizada la reducción de cuota lo registra quien revisa sus documentos, antes de darle su cita y su monto
  IF NEW.reduccion_autorizada IS DISTINCT FROM OLD.reduccion_autorizada
     AND (apd.contexto('usuario_tipo') <> 'personal' OR NOT apd.perfil_en('perfiles_atienden')
          OR OLD.estado <> 'enviada' OR OLD.lista_para_curso_en IS NOT NULL) THEN
    PERFORM apd.error('reduccion_fuera_de_turno', 'La reducción de la cuota la registra quien revisa los documentos, antes de dar la cita y de que la persona pague');
  END IF;
  -- Si se corrige para quién trabaja y ya no es la Secretaría, pierde la reducción y paga la cuota completa. Con el pago ya
  -- verificado (lista_para_curso_en o su factura), lo que pagó no cambia
  IF NEW.organizacion_id IS DISTINCT FROM OLD.organizacion_id AND OLD.reduccion_autorizada
     AND OLD.lista_para_curso_en IS NULL AND OLD.factura_id IS NULL AND NOT apd.es_de_la_secretaria(NEW.organizacion_id) THEN
    NEW.reduccion_autorizada := NULL; NEW.reduccion_anio := NULL; NEW.reduccion_porcentaje := NULL;
    NEW.pago_monto := OLD.pago_cuota;
  END IF;
  -- La factura la carga el perfil de facturación después de la cita, con el pago ya verificado y antes del grupo
  -- (decisión D5 de Liber, 13/12/2026), o la administración del sistema, que puede hacerlo todo (Liber, 15/12/2026); una
  -- vez ligada no se cambia: si se cargó en la solicitud equivocada, se quita con motivo mientras la persona no tenga grupo
  -- (apd.factura_retirar; auditoría C8, 23/12/2026) y se carga la correcta. Sus reglas, en apd.comprobar_factura
  IF NEW.factura_id IS DISTINCT FROM OLD.factura_id THEN
    IF apd.contexto('usuario_tipo') <> 'personal' OR apd.contexto('perfil') NOT IN ('facturacion', 'administracion') THEN
      PERFORM apd.error('factura_de_facturacion', 'La factura la carga el perfil de facturación o la administración del sistema');
    END IF;
    IF OLD.estado <> 'lista_para_curso' OR NEW.estado <> OLD.estado OR (OLD.factura_id IS NOT NULL AND NEW.factura_id IS NOT NULL) THEN
      PERFORM apd.error('factura_fuera_de_turno', 'La factura se liga una vez, después de la cita y antes de que la persona tenga grupo');
    END IF;
    IF NEW.factura_id IS NULL THEN
      IF length(trim(apd.contexto('motivo'))) < 10 THEN
        PERFORM apd.error('quitar_factura_sin_motivo', 'Escriba por qué se quita la factura (al menos 10 caracteres): queda en el historial');
      END IF;
      PERFORM apd.factura_retirar(OLD);
      PERFORM apd.anotar_correccion(OLD.solicitante_id, NEW.id, 'factura_quitada',
        (SELECT format('%s, a nombre de %s', f.folio_fiscal, f.nombre_receptor) FROM apd.factura f WHERE f.id = OLD.factura_id), 'Sin factura');
    END IF;
    IF NEW.factura_id IS NOT NULL THEN
      PERFORM apd.comprobar_factura(NEW);
    END IF;
    PERFORM apd.registrar('factura_ligada', 'solicitud', NEW.id::text,
      coalesce((SELECT format('factura %s · %s', f.folio_fiscal, f.rfc_receptor) FROM apd.factura f WHERE f.id = NEW.factura_id), 'sin factura'));
  END IF;
  NEW.enviada_en := OLD.enviada_en;
  NEW.lista_para_curso_en := OLD.lista_para_curso_en;
  NEW.estado_desde := OLD.estado_desde;
  NEW.estado_antes_cierre := OLD.estado_antes_cierre;
  -- La cita de cotejo la asigna el personal. Con la solicitud ya validada, sólo se cambia cuando la cita vigente
  -- se cerró sin cotejo: la persona no se presentó o no trajo el pago (decisiones 2026-10-17)
  IF NEW.cita_en IS DISTINCT FROM OLD.cita_en THEN
    -- Quien atiende los trámites (perfiles_atienden) o, al reprogramar o reabrir, la Dirección (perfiles_reabren; 26/12/2026)
    IF apd.contexto('usuario') = '' OR NOT (apd.perfil_en('perfiles_atienden') OR apd.perfil_en('perfiles_reabren')) THEN
      PERFORM apd.error('cita_de_personal', 'La cita de cotejo documental la asigna atención de trámites, la Dirección o la administración del sistema');
    END IF;
    -- Reprogramar (auditoría C8, decisión D2 de Liber del 20/12/2026): con la cita por atender y antes de su día, el personal
    -- la cambia a petición de la persona, con motivo, hasta reprogramaciones_cita veces por solicitud. La cita anterior se
    -- cierra como «reprogramada» (apd.solicitud_cita) y no cuenta como inasistencia. En pausa o el mismo día, no: se registra
    -- lo que pasó en ella.
    IF OLD.estado = 'validada_en_linea' AND EXISTS (
         SELECT 1 FROM apd.cita c WHERE c.solicitud_id = NEW.id AND c.resultado IN ('pendiente', 'en_pausa')) THEN
      IF NOT EXISTS (SELECT 1 FROM apd.cita c WHERE c.solicitud_id = NEW.id AND c.resultado = 'pendiente'
                       AND (c.programada_en AT TIME ZONE 'America/Mexico_City')::date > apd.hoy()) THEN
        PERFORM apd.error('cita_abierta', 'Registre primero lo que pasó en la cita actual');
      END IF;
      IF (SELECT count(*) FROM apd.cita c WHERE c.solicitud_id = NEW.id AND c.resultado = 'reprogramada')
           >= apd.parametro_texto('reprogramaciones_cita')::integer THEN
        PERFORM apd.error('reprogramacion_agotada', format('La cita ya se reprogramó %s: si no se presenta, registre la inasistencia en su cita',
          CASE apd.parametro_texto('reprogramaciones_cita') WHEN '1' THEN 'una vez' ELSE apd.parametro_texto('reprogramaciones_cita') || ' veces' END));
      END IF;
      IF length(trim(apd.contexto('motivo'))) < 10 THEN
        PERFORM apd.error('reprogramar_sin_motivo', 'Escriba por qué se reprograma la cita (al menos 10 caracteres): queda en el historial');
      END IF;
    END IF;
    -- La cita, dentro de los dias_habiles_cita días hábiles siguientes a la validación o al día en que se da la cita nueva:
    -- del siguiente día hábil al último del plazo (P205, decisión de Liber del 26/10/2026; sustituye al límite de 6 meses,
    -- meses_adelanto_cita, que venía de la auditoría «intentar romperlo» 2026-10-18, F2 M4: se aceptaba el 31/12/9999).
    IF NEW.cita_en IS NOT NULL AND ((NEW.cita_en AT TIME ZONE 'America/Mexico_City')::date <= apd.hoy()
         OR (NEW.cita_en AT TIME ZONE 'America/Mexico_City')::date > apd.suma_dias_habiles(apd.hoy(), apd.parametro_texto('dias_habiles_cita')::integer)) THEN
      PERFORM apd.error('cita_fuera_de_plazo', format('La cita de cotejo documental se da dentro de los %s días hábiles siguientes: del %s al %s',
        apd.parametro_texto('dias_habiles_cita'), to_char(apd.suma_dias_habiles(apd.hoy(), 1), 'DD/MM/YYYY'),
        to_char(apd.suma_dias_habiles(apd.hoy(), apd.parametro_texto('dias_habiles_cita')::integer), 'DD/MM/YYYY')));
    END IF;
    -- Las citas de cotejo son de lunes a viernes, de cita_hora_desde a cita_hora_hasta (sesión de trabajo del 23/10/2026:
    -- 9:30 a 14:30, P69; sábados y domingos inhábiles, P150)
    IF NEW.cita_en IS NOT NULL AND NOT apd.es_habil((NEW.cita_en AT TIME ZONE 'America/Mexico_City')::date) THEN
      PERFORM apd.error('cita_en_fin_de_semana', 'Las citas de cotejo documental son de lunes a viernes, en días hábiles: elija otro día');
    END IF;
    IF NEW.cita_en IS NOT NULL AND ((NEW.cita_en AT TIME ZONE 'America/Mexico_City')::time < apd.parametro_texto('cita_hora_desde')::time
         OR (NEW.cita_en AT TIME ZONE 'America/Mexico_City')::time > apd.parametro_texto('cita_hora_hasta')::time) THEN
      PERFORM apd.error('cita_fuera_de_horario', format('Las citas de cotejo documental son de %s a %s', apd.parametro_texto('cita_hora_desde'), apd.parametro_texto('cita_hora_hasta')));
    END IF;
    -- En cada horario caben citas_por_horario citas abiertas (cupo por horario, decisión de Liber del 19/12/2026; el número
    -- lo confirma el área, P69). El candado por horario evita que dos personas del personal llenen el último lugar a la vez.
    IF NEW.cita_en IS NOT NULL THEN
      PERFORM pg_advisory_xact_lock(hashtext('apd.cita:' || NEW.cita_en::text));
      IF (SELECT count(*) FROM apd.cita c WHERE c.programada_en = NEW.cita_en AND c.resultado IN ('pendiente', 'en_pausa')
            AND c.solicitud_id <> NEW.id) >= apd.parametro_texto('citas_por_horario')::integer THEN
        PERFORM apd.error('cita_horario_lleno', format('Ese horario ya se llenó: caben %s citas por horario. Elija otro', apd.parametro_texto('citas_por_horario')));
      END IF;
    END IF;
  END IF;

  IF NEW.estado = OLD.estado THEN RETURN NEW; END IF;

  -- Calificación corregida (P07; auditoría C8, D3): la regla del examen (apd.examen_corregida) recalcula el resultado,
  -- aprobada ↔ no acreditada, antes de emitir la acreditación. Nadie más lo cambia así.
  IF OLD.estado IN ('aprobada', 'no_acreditada') AND NEW.estado IN ('aprobada', 'no_acreditada') THEN
    IF pg_trigger_depth() < 2 THEN
      PERFORM apd.error('transicion_invalida', 'El resultado del examen cambia solo cuando el examen en línea recalcula la calificación');
    END IF;
    SELECT e.calificacion INTO cal FROM apd.examen e JOIN apd.inscripcion i ON i.id = e.inscripcion_id
     WHERE i.solicitud_id = NEW.id AND i.activa;
    IF (NEW.estado = 'aprobada') <> (cal >= (SELECT g.calificacion_minima FROM apd.inscripcion i JOIN apd.grupo g ON g.id = i.grupo_id
                                              WHERE i.solicitud_id = NEW.id AND i.activa)) THEN
      PERFORM apd.error('resultado_no_corresponde', 'El resultado no corresponde a la calificación');
    END IF;
    NEW.estado_antes_cierre := CASE WHEN NEW.estado = 'no_acreditada' THEN 'inscrita' END;
    NEW.estado_desde := apd.ahora();
    RETURN NEW;
  END IF;

  -- Reabrir (auditoría C8, decisión D3 de Liber del 20/12/2026): una solicitud cerrada por un error del personal (o
  -- cancelada por error) la reabre la Dirección o la administración (perfiles_reabren), con motivo, dentro de los
  -- dias_habiles_reabrir días hábiles siguientes al cierre, y regresa a donde estaba (apd.destino_reapertura). Queda en
  -- «Corregir un dato» (apd.correccion, dato estado_solicitud). Si regresa a «Cita asignada», con una cita nueva; si se
  -- cerró por inasistencias, la última deja de contar; si estaba en un grupo concluido, sale de él y espera otro.
  IF OLD.estado IN ('rechazada', 'cancelada', 'concluida_sin_atender', 'sin_derecho_examen') THEN
    IF apd.contexto('usuario_tipo') <> 'personal' THEN
      PERFORM apd.error('transicion_invalida', format('Este cambio no está permitido: una solicitud «%s» no puede pasar a «%s»', apd.nombre_estado(OLD.estado), apd.nombre_estado(NEW.estado)));
    END IF;
    IF NOT apd.contexto('perfil') = ANY (string_to_array(replace(apd.parametro_texto('perfiles_reabren'), ' ', ''), ',')) THEN
      PERFORM apd.error('reabrir_sin_permiso', 'Reabre una solicitud la Dirección o la administración');
    END IF;
    IF apd.destino_reapertura(OLD) IS NULL THEN
      PERFORM apd.error('reabrir_sin_destino', 'No se sabe en qué paso estaba esta solicitud al cerrarse: no se reabre');
    END IF;
    IF NEW.estado <> apd.destino_reapertura(OLD) THEN
      PERFORM apd.error('reabrir_destino', format('Al reabrirla, la solicitud regresa a «%s»', apd.nombre_estado(apd.destino_reapertura(OLD))));
    END IF;
    IF apd.hoy() > apd.suma_dias_habiles((OLD.estado_desde AT TIME ZONE 'America/Mexico_City')::date, apd.parametro_texto('dias_habiles_reabrir')::integer) THEN
      PERFORM apd.error('reabrir_fuera_de_plazo', format('Se reabre dentro de los %s días hábiles siguientes al cierre: la persona puede iniciar una solicitud nueva',
        apd.parametro_texto('dias_habiles_reabrir')));
    END IF;
    IF length(trim(apd.contexto('motivo'))) < 10 THEN
      PERFORM apd.error('reabrir_sin_motivo', 'Escriba por qué se reabre (al menos 10 caracteres): queda en el historial');
    END IF;
    IF EXISTS (SELECT 1 FROM apd.solicitud o WHERE o.solicitante_id = NEW.solicitante_id AND o.tipo_acreditacion = NEW.tipo_acreditacion
                AND o.id <> NEW.id AND o.estado NOT IN ('aprobada', 'acreditada', 'no_acreditada', 'sin_derecho_examen', 'cancelada', 'concluida_sin_atender', 'rechazada')) THEN
      PERFORM apd.error('reabrir_con_otra_activa', 'La persona ya inició otra solicitud de esa acreditación: siga con ésa');
    END IF;
    IF NEW.estado = 'validada_en_linea' AND (NEW.cita_en IS NULL OR NEW.cita_en IS NOT DISTINCT FROM OLD.cita_en) THEN
      PERFORM apd.error('reabrir_sin_cita', 'Para reabrirla con la cita de cotejo documental, asigne una cita nueva');
    END IF;
    PERFORM apd.reabrir_aplicar(OLD);
    PERFORM apd.anotar_correccion(OLD.solicitante_id, NEW.id, 'estado_solicitud',
      format('%s (%s)', apd.nombre_estado(OLD.estado), OLD.motivo_cierre), apd.nombre_estado(NEW.estado));
    NEW.motivo_cierre := NULL;
    NEW.estado_antes_cierre := NULL;
    NEW.estado_desde := apd.ahora();
    RETURN NEW;
  END IF;

  -- Regresar un cotejo documental concluido por error (auditoría C8, caso 4, 23/12/2026): la Dirección o la administración
  -- (perfiles_reabren), con motivo y una cita nueva, mientras la persona no tenga grupo. La cita anterior queda como
  -- atendida; para concluir otra vez hace falta atender la nueva (cotejo_sin_cita). Conserva su factura y su antigüedad en
  -- la espera. Queda en «Corregir un dato» como reabrir.
  IF OLD.estado = 'lista_para_curso' AND NEW.estado = 'validada_en_linea' THEN
    IF apd.contexto('usuario_tipo') <> 'personal' OR NOT apd.contexto('perfil') = ANY (string_to_array(replace(apd.parametro_texto('perfiles_reabren'), ' ', ''), ',')) THEN
      PERFORM apd.error('regresar_cotejo_sin_permiso', 'Regresa un cotejo documental la Dirección o la administración');
    END IF;
    IF length(trim(apd.contexto('motivo'))) < 10 THEN
      PERFORM apd.error('regresar_cotejo_sin_motivo', 'Escriba por qué se regresa el cotejo documental (al menos 10 caracteres): queda en el historial');
    END IF;
    IF NEW.cita_en IS NULL OR NEW.cita_en IS NOT DISTINCT FROM OLD.cita_en THEN
      PERFORM apd.error('regresar_cotejo_sin_cita', 'Para regresar el cotejo documental, asigne una cita nueva');
    END IF;
    PERFORM apd.anotar_correccion(OLD.solicitante_id, NEW.id, 'estado_solicitud', apd.nombre_estado(OLD.estado), apd.nombre_estado(NEW.estado));
    NEW.estado_desde := apd.ahora();
    RETURN NEW;
  END IF;

  permitidas := CASE OLD.estado
    WHEN 'borrador'          THEN ARRAY['enviada', 'cancelada']
    WHEN 'enviada'           THEN ARRAY['con_observaciones', 'validada_en_linea', 'rechazada', 'cancelada']
    WHEN 'con_observaciones' THEN ARRAY['enviada', 'cancelada', 'concluida_sin_atender']
    WHEN 'validada_en_linea' THEN ARRAY['lista_para_curso', 'con_observaciones', 'cancelada', 'concluida_sin_atender']
    WHEN 'lista_para_curso'  THEN ARRAY['inscrita', 'cancelada']
    WHEN 'inscrita'          THEN ARRAY['lista_para_curso', 'aprobada', 'no_acreditada', 'sin_derecho_examen', 'cancelada']
    WHEN 'aprobada'          THEN ARRAY['acreditada']
    ELSE ARRAY[]::text[]
  END;
  IF NOT NEW.estado = ANY (permitidas) THEN
    PERFORM apd.error('transicion_invalida', format('Este cambio no está permitido: una solicitud «%s» no puede pasar a «%s»', apd.nombre_estado(OLD.estado), apd.nombre_estado(NEW.estado)));
  END IF;

  -- La revisión que corresponde a este turno: registrada desde que la solicitud llegó a su estado actual
  SELECT r.resultado INTO ultima FROM apd.revision r
   WHERE r.solicitud_id = NEW.id AND r.revisada_en >= OLD.estado_desde
   ORDER BY r.revisada_en DESC LIMIT 1;
  SELECT * INTO curso FROM apd.curso c WHERE c.tipo_acreditacion = NEW.tipo_acreditacion AND c.modalidad = NEW.modalidad;
  SELECT * INTO ins FROM apd.inscripcion i WHERE i.solicitud_id = NEW.id AND i.activa;

  CASE NEW.estado
    WHEN 'enviada' THEN
      PERFORM apd.comprobar_envio(NEW);
      -- Sin fotografía de frente no hay a quién reconocer en la cita (decisión 2026-10-14)
      IF NOT EXISTS (SELECT 1 FROM apd.fotografia f WHERE f.solicitante_id = NEW.solicitante_id AND f.vigente) THEN
        PERFORM apd.error('sin_fotografia', 'Carga tu fotografía de frente antes de enviar la solicitud');
      END IF;
      -- La solicitud se va con la adscripción que la persona respondió en ella (decisión 2026-12-11)
      IF NEW.adscripcion IS NULL THEN
        PERFORM apd.error('sin_adscripcion', 'Indica si trabajas para alguna empresa, institución o dependencia');
      END IF;
      IF NEW.enviada_en IS NULL THEN NEW.enviada_en := apd.ahora(); END IF;
    WHEN 'con_observaciones' THEN
      IF OLD.estado = 'enviada' AND ultima IS DISTINCT FROM 'con_observaciones' THEN
        PERFORM apd.error('sin_revision', 'Para enviar observaciones, registre la revisión de la solicitud');
      END IF;
      -- Máximo de oportunidades para corregir (ajustes del equipo, 25/10/2026): si la revisión de la última corrección
      -- vuelve a tener observaciones, la solicitud ya no regresa a la persona: se cierra como concluida sin atender, con
      -- su motivo, y la persona puede iniciar otra de inmediato. Lo hace la base, no quien revisa: así no hay una tercera
      -- vuelta aunque alguien escriba sin pasar por la aplicación. El cotejo con observaciones no cuenta (no es una
      -- revisión: apd.correcciones_usadas).
      IF OLD.estado = 'enviada' AND apd.oportunidades_agotadas(NEW.id) THEN
        NEW.estado := 'concluida_sin_atender';
        NEW.motivo_cierre := 'Se agotaron las oportunidades de corrección';
      END IF;
      IF OLD.estado = 'validada_en_linea' AND apd.contexto('motivo') = '' THEN
        PERFORM apd.error('cotejo_sin_motivo', 'Indique qué no coincidió en el cotejo documental');
      END IF;
      -- …y en qué documento (auditoría C8-08, 23/12/2026): sin uno marcado, la persona no tendría qué corregir
      IF OLD.estado = 'validada_en_linea' AND NOT EXISTS (
           SELECT 1 FROM apd.documento d WHERE d.solicitud_id = NEW.id AND d.vigente AND d.estado = 'con_observacion') THEN
        PERFORM apd.error('cotejo_sin_documento', 'Marque qué documento no coincide y qué no coincide');
      END IF;
    WHEN 'validada_en_linea' THEN
      IF ultima IS DISTINCT FROM 'validada' THEN
        PERFORM apd.error('sin_revision', 'Para validar la solicitud, registre su revisión');
      END IF;
      IF EXISTS (SELECT 1 FROM apd.documento d WHERE d.solicitud_id = NEW.id AND d.vigente AND d.estado <> 'aceptado') THEN
        PERFORM apd.error('documentos_sin_aceptar', 'Para validar, todos los documentos deben estar aceptados');
      END IF;
      IF NEW.cita_en IS NULL THEN
        PERFORM apd.error('sin_cita', 'Para validar hay que asignar la cita de cotejo documental');
      END IF;
      -- Dictaminador: el perfil tiene que estar resuelto. Se calcula aquí porque el disparador del perfil corre
      -- después que éste. Con la carrera sin clasificar, primero se clasifica; si no cumple, se rechaza o se regresa
      -- con observaciones cuando el comprobante muestra otro grado (decisión 2026-10-16, Liber).
      IF NEW.tipo_acreditacion = 'dictaminador' THEN
        CASE apd.perfil_academico(NEW.nivel_estudios, NEW.estatus_estudios,
               (apd.carrera_de(NEW.carrera)).grupo)
          WHEN 'por_clasificar' THEN
            PERFORM apd.error('carrera_sin_clasificar', 'Clasifique la carrera antes de validar la solicitud');
          WHEN 'no_cumple' THEN
            PERFORM apd.error('perfil_no_cumple', 'El perfil no cumple: rechace la solicitud o regrésela con observaciones');
          ELSE NULL;
        END CASE;
      END IF;
      -- Con la cita, la persona recibe los datos para pagar: concepto y monto del curso, y su referencia.
      -- Formato provisional (folio sin guiones) [pendiente: referencia o línea de captura que defina Finanzas].
      IF NEW.pago_referencia IS NULL THEN NEW.pago_referencia := replace(NEW.folio, '-', ''); END IF;
      -- El monto que se le indica es el vigente hoy para su curso; si después cambia, el suyo no
      IF NEW.pago_cuota IS NULL OR NEW.pago_monto IS NULL THEN NEW.pago_cuota := coalesce(NEW.pago_monto, curso.pago_monto); END IF;
      -- Con la reducción autorizada (apd.reduccion_cuota), menos su porcentaje. Quien ya tenía su monto con la reducción lo
      -- conserva aunque la solicitud se revise otra vez después de que venció
      IF coalesce(NEW.reduccion_autorizada, false) AND NEW.reduccion_porcentaje IS NULL THEN
        IF NOT apd.es_de_la_secretaria(NEW.organizacion_id) THEN
          PERFORM apd.error('reduccion_no_aplica', 'La reducción de la cuota es solo para el personal de la Secretaría: revise para quién trabaja la persona');
        END IF;
        SELECT anio, porcentaje INTO NEW.reduccion_anio, NEW.reduccion_porcentaje
          FROM apd.reduccion_cuota WHERE apd.hoy() BETWEEN vigente_desde AND vigente_hasta;
        IF NEW.reduccion_porcentaje IS NULL THEN
          PERFORM apd.error('reduccion_sin_vigencia', 'Hoy no hay una reducción de la cuota vigente: la persona paga la cuota completa');
        END IF;
      ELSIF NOT coalesce(NEW.reduccion_autorizada, false) THEN
        NEW.reduccion_anio := NULL; NEW.reduccion_porcentaje := NULL;
      END IF;
      NEW.pago_monto := round(NEW.pago_cuota * (100 - coalesce(NEW.reduccion_porcentaje, 0)) / 100, 2);
    WHEN 'lista_para_curso' THEN
      IF OLD.estado = 'inscrita' AND ins.id IS NOT NULL THEN
        PERFORM apd.error('sigue_inscrita', 'La solicitud vuelve a la espera de grupo solo si se da de baja del grupo');
      END IF;
      -- Los documentos que se cargan en la cita (la factura ya no: la carga facturación después, decisión D5)
      IF OLD.estado = 'validada_en_linea' AND EXISTS (
           SELECT 1 FROM apd.requisito_curso rc JOIN apd.requisito r ON r.clave = rc.requisito
            WHERE rc.tipo_acreditacion = NEW.tipo_acreditacion AND rc.modalidad = NEW.modalidad
              AND rc.obligatorio AND r.forma = 'documento' AND r.momento = 'cotejo'
              AND NOT EXISTS (SELECT 1 FROM apd.documento d
                               WHERE d.solicitud_id = NEW.id AND d.requisito = rc.requisito AND d.vigente)) THEN
        PERFORM apd.error('sin_factura', 'Cargue los documentos de la cita para concluir el cotejo documental');
      END IF;
      -- En el cotejo el personal confirma que la fotografía es de quien se presentó (en la cita no se toma otra)
      IF OLD.estado = 'validada_en_linea' AND NOT EXISTS (
           SELECT 1 FROM apd.fotografia f WHERE f.solicitante_id = NEW.solicitante_id AND f.vigente AND f.estado = 'confirmada') THEN
        PERFORM apd.error('foto_sin_confirmar', 'Confirme que la fotografía de la cuenta corresponde a la persona para concluir el cotejo documental');
      END IF;
      -- Todos los documentos en línea coincidieron con los que trajo la persona, y la cita quedó atendida
      IF OLD.estado = 'validada_en_linea' AND EXISTS (
           SELECT 1 FROM apd.documento d WHERE d.solicitud_id = NEW.id AND d.vigente AND d.estado <> 'aceptado') THEN
        PERFORM apd.error('documentos_sin_cotejar', 'Todos los documentos deben coincidir con los que trae la persona');
      END IF;
      -- Con factura a su nombre, su constancia de situación fiscal (también si la pidió en la cita, 20/12/2026)
      IF OLD.estado = 'validada_en_linea' AND NEW.factura_con_datos AND NOT EXISTS (
           SELECT 1 FROM apd.documento d WHERE d.solicitud_id = NEW.id AND d.vigente AND d.requisito = 'constancia_situacion_fiscal') THEN
        PERFORM apd.error('sin_constancia', 'Para la factura a su nombre, cargue su constancia de situación fiscal');
      END IF;
      IF OLD.estado = 'validada_en_linea' AND NOT EXISTS (
           SELECT 1 FROM apd.cita c WHERE c.solicitud_id = NEW.id AND c.resultado = 'atendida' AND c.atendida_en >= OLD.estado_desde) THEN
        PERFORM apd.error('cotejo_sin_cita', 'Registre la cita de cotejo documental como atendida para concluir el cotejo documental');
      END IF;
      -- El expediente físico es de la persona: se abre en su primer cotejo y lo usan todos sus trámites (lo abre
      -- apd.solicitud_expediente, después de este disparador)
      -- La espera empieza la primera vez; si regresa de un grupo, conserva su antigüedad
      IF NEW.lista_para_curso_en IS NULL THEN NEW.lista_para_curso_en := apd.ahora(); END IF;
    WHEN 'inscrita' THEN
      IF ins.id IS NULL THEN
        PERFORM apd.error('sin_inscripcion', 'La solicitud queda con grupo asignado solo al agregarla a un grupo');
      END IF;
    WHEN 'aprobada', 'no_acreditada' THEN
      SELECT e.calificacion INTO cal FROM apd.examen e WHERE e.inscripcion_id = ins.id;
      IF cal IS NULL THEN
        PERFORM apd.error('sin_examen', 'El resultado se registra a partir de la calificación del examen');
      END IF;
      IF (NEW.estado = 'aprobada') <> (cal >= (SELECT g.calificacion_minima FROM apd.grupo g WHERE g.id = ins.grupo_id)) THEN
        PERFORM apd.error('resultado_no_corresponde', 'El resultado no corresponde a la calificación');
      END IF;
    WHEN 'sin_derecho_examen' THEN
      -- Lo marca la base al cerrar el grupo (apd.grupo_cambio_aplicar), cuando ya nadie puede asistir más (29/12/2026)
      IF pg_trigger_depth() < 2 OR (SELECT g.estado FROM apd.grupo g WHERE g.id = ins.grupo_id) IS DISTINCT FROM 'concluido' THEN
        PERFORM apd.error('cierre_de_grupo', 'Quien no llega a la asistencia mínima queda sin derecho a examen al cerrarse su grupo: nadie lo marca antes');
      END IF;
      SELECT count(*) INTO dias FROM apd.asistencia a WHERE a.inscripcion_id = ins.id AND a.asistio;
      IF ins.id IS NULL OR dias >= (SELECT g.dias_minimos_asistencia FROM apd.grupo g WHERE g.id = ins.grupo_id) THEN
        PERFORM apd.error('con_derecho_examen', 'La persona tiene la asistencia mínima: le corresponde examen');
      END IF;
    WHEN 'acreditada' THEN
      IF NOT EXISTS (SELECT 1 FROM apd.acreditacion a WHERE a.solicitud_id = NEW.id) THEN
        PERFORM apd.error('sin_acreditacion', 'La solicitud queda como acreditada solo al emitir la acreditación');
      END IF;
    WHEN 'rechazada' THEN
      -- Sólo con una revisión de rechazo, y sólo por perfil de dictaminador que no cumple (decisión 2026-10-16, Liber):
      -- carrera no afín, o estudios que el comprobante confirma por debajo de lo que pide el lineamiento
      IF ultima IS DISTINCT FROM 'rechazada' THEN
        PERFORM apd.error('sin_revision', 'El rechazo se registra con una revisión');
      END IF;
      IF NEW.tipo_acreditacion <> 'dictaminador'
         OR apd.perfil_academico(NEW.nivel_estudios, NEW.estatus_estudios,
              (apd.carrera_de(NEW.carrera)).grupo) IS DISTINCT FROM 'no_cumple' THEN
        PERFORM apd.error('rechazo_sin_causa', 'Solo se rechaza una solicitud de dictaminador cuyo perfil no cumple');
      END IF;
    WHEN 'cancelada' THEN
      -- Quién cancela y hasta cuándo (auditoría C8, decisión D1 de Liber del 20/12/2026; bloque C8-A): la persona, en línea,
      -- sólo la suya y hasta antes de su cotejo documental (antes de presentar su pago); después lo pide en la cita o a
      -- soporte y la cancela el personal, que puede hacerlo en cualquier estado abierto, con la causa en el motivo. El
      -- motivo lo exige la restricción solicitud_cierre_ck.
      IF apd.contexto('usuario_tipo') = 'solicitante' THEN
        PERFORM apd.comprobar_pertenencia(OLD.solicitante_id);
        IF OLD.estado NOT IN ('borrador', 'enviada', 'con_observaciones', 'validada_en_linea') THEN
          PERFORM apd.error('cancelar_tras_cotejo', 'Tu cotejo documental ya terminó: para cancelar tu solicitud, pídelo a la Secretaría o a soporte');
        END IF;
      -- Lo que se cancela en cascada (la acreditación que se renovaba) lo permite la acción que lo provoca
      ELSIF pg_trigger_depth() < 2 AND NOT apd.perfil_en('perfiles_cancelan_solicitud') THEN
        PERFORM apd.error('cancelar_sin_permiso', 'La solicitud la cancelan Atención de trámites, la Dirección o la administración');
      END IF;
    WHEN 'concluida_sin_atender' THEN
      -- La cierra la base, al registrar la cita o la revisión que lo provoca, o el sistema; nadie la escribe a mano: quien
      -- quiere terminarla la cancela. El motivo lo exige la restricción solicitud_cierre_ck
      IF pg_trigger_depth() < 2 AND apd.contexto('usuario_tipo') <> 'sistema' THEN
        PERFORM apd.error('cierre_de_sistema', 'Este cierre lo hace el sistema al registrar la cita o la revisión: para terminar la solicitud, cancélela');
      END IF;
    ELSE
      NULL;
  END CASE;

  -- A dónde regresaría si la reabren (C8-C)
  NEW.estado_antes_cierre := CASE WHEN NEW.estado IN ('cancelada', 'concluida_sin_atender', 'rechazada', 'sin_derecho_examen', 'no_acreditada')
                                  THEN OLD.estado END;
  NEW.estado_desde := apd.ahora();
  RETURN NEW;
END $$;
CREATE TRIGGER solicitud_cambio BEFORE UPDATE ON apd.solicitud
  FOR EACH ROW EXECUTE FUNCTION apd.solicitud_cambio();

-- La adscripción y los estudios como los lee el personal en «Datos corregidos» (bloque 3 de «Corregir un dato», 22/12/2026)
CREATE FUNCTION apd.adscripcion_texto(p_adscripcion text, p_organizacion uuid) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT CASE WHEN p_adscripcion IS NULL THEN 'Sin adscripción' WHEN p_adscripcion = 'independiente' THEN 'Independiente'
    ELSE concat_ws(': ', CASE p_adscripcion WHEN 'privada' THEN 'Empresa, consultoría o particular'
                         WHEN 'dependencia_cdmx' THEN 'Dependencia del Gobierno de la Ciudad de México' WHEN 'alcaldia' THEN 'Alcaldía'
                         WHEN 'dependencia_federal' THEN 'Dependencia del Gobierno Federal' WHEN 'educativa' THEN 'Institución educativa'
                         ELSE p_adscripcion END,
                    (SELECT o.nombre FROM apd.organizacion o WHERE o.id = p_organizacion)) END
$$;
CREATE FUNCTION apd.estudios_texto(s apd.solicitud) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT concat_ws('; ',
    concat_ws(' ', CASE s.nivel_estudios WHEN 'ninguna' THEN 'Sin estudios' WHEN 'preescolar' THEN 'Preescolar' WHEN 'primaria' THEN 'Primaria'
                     WHEN 'secundaria' THEN 'Secundaria' WHEN 'preparatoria' THEN 'Preparatoria o bachillerato' WHEN 'tecnica' THEN 'Carrera técnica'
                     WHEN 'licenciatura' THEN 'Licenciatura' WHEN 'maestria' THEN 'Maestría' WHEN 'doctorado' THEN 'Doctorado' ELSE 'Sin nivel' END,
              CASE WHEN coalesce(s.carrera, s.carrera_tecnica) IS NOT NULL THEN 'en ' || coalesce(s.carrera, s.carrera_tecnica) END,
              CASE s.estatus_estudios WHEN 'en_curso' THEN '(en curso)' WHEN 'trunco' THEN '(trunca)' WHEN 'concluido' THEN '(concluida)'
                     WHEN 'titulado' THEN '(titulada)' END),
    CASE WHEN s.anios_experiencia IS NOT NULL THEN format('%s años de experiencia', trim_scale(s.anios_experiencia)) END)
$$;

CREATE FUNCTION apd.solicitud_cambio_registrar() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE estudios text[] := ARRAY[]::text[];
BEGIN
  -- La cita que asigna o cambia el personal, y lo que la persona corrige de sus estudios después de enviar (E2-04,
  -- auditoría 2026-10-19): sin esto no se reconstruye quién movió la cita ni qué cambió entre dos envíos
  IF NEW.cita_en IS DISTINCT FROM OLD.cita_en THEN
    PERFORM apd.registrar('cita_asignada', 'solicitud', NEW.id::text,
      format('%s → %s', coalesce(to_char(OLD.cita_en AT TIME ZONE 'America/Mexico_City', 'DD/MM/YYYY HH24:MI'), 'sin cita'),
                        coalesce(to_char(NEW.cita_en AT TIME ZONE 'America/Mexico_City', 'DD/MM/YYYY HH24:MI'), 'sin cita')));
  END IF;
  IF NEW.reduccion_porcentaje IS DISTINCT FROM OLD.reduccion_porcentaje THEN
    PERFORM apd.registrar('reduccion_aplicada', 'solicitud', NEW.id::text, CASE WHEN NEW.reduccion_porcentaje IS NULL
      THEN format('sin reducción · monto %s', coalesce(NEW.pago_monto::text, 'sin monto'))
      ELSE format('%s %% de %s · cuota %s · monto %s', NEW.reduccion_porcentaje, NEW.reduccion_anio,
                  coalesce(NEW.pago_cuota::text, 'sin monto'), coalesce(NEW.pago_monto::text, 'sin monto')) END);
  END IF;
  IF OLD.estado <> 'borrador' THEN
    IF NEW.nivel_estudios IS DISTINCT FROM OLD.nivel_estudios THEN
      estudios := estudios || format('nivel %s → %s', coalesce(OLD.nivel_estudios, '—'), coalesce(NEW.nivel_estudios, '—')); END IF;
    IF NEW.carrera IS DISTINCT FROM OLD.carrera THEN
      estudios := estudios || format('carrera %s → %s', coalesce(OLD.carrera, '—'), coalesce(NEW.carrera, '—')); END IF;
    IF NEW.carrera_tecnica IS DISTINCT FROM OLD.carrera_tecnica THEN
      estudios := estudios || format('carrera técnica %s → %s', coalesce(OLD.carrera_tecnica, '—'), coalesce(NEW.carrera_tecnica, '—')); END IF;
    IF NEW.estatus_estudios IS DISTINCT FROM OLD.estatus_estudios THEN
      estudios := estudios || format('situación %s → %s', coalesce(OLD.estatus_estudios, '—'), coalesce(NEW.estatus_estudios, '—')); END IF;
    IF NEW.anios_experiencia IS DISTINCT FROM OLD.anios_experiencia THEN
      estudios := estudios || format('experiencia %s → %s', coalesce(OLD.anios_experiencia::text, '—'), coalesce(NEW.anios_experiencia::text, '—')); END IF;
    IF cardinality(estudios) > 0 THEN
      PERFORM apd.registrar('estudios', 'solicitud', NEW.id::text, array_to_string(estudios, '; '));
    END IF;
    -- Ya enviada, el personal los corrige con «Corregir un dato» (bloque 3, 22/12/2026): con motivo y dónde lo pidió
    IF apd.contexto('usuario_tipo') = 'personal' AND OLD.estado <> 'con_observaciones' THEN
      IF (NEW.adscripcion, NEW.organizacion_id) IS DISTINCT FROM (OLD.adscripcion, OLD.organizacion_id) THEN
        PERFORM apd.anotar_correccion(OLD.solicitante_id, NEW.id, 'adscripcion',
          apd.adscripcion_texto(OLD.adscripcion, OLD.organizacion_id), apd.adscripcion_texto(NEW.adscripcion, NEW.organizacion_id));
      END IF;
      IF cardinality(estudios) > 0 THEN
        PERFORM apd.anotar_correccion(OLD.solicitante_id, NEW.id, 'estudios', apd.estudios_texto(OLD), apd.estudios_texto(NEW));
      END IF;
    END IF;
  END IF;
  IF NEW.factura_con_datos IS DISTINCT FROM OLD.factura_con_datos AND OLD.estado NOT IN ('borrador', 'con_observaciones') THEN
    -- Queda en «Corregir un dato» (bloque 2, 21/12/2026), con el motivo y dónde lo pidió, como el nombre y la CURP
    PERFORM apd.anotar_correccion(OLD.solicitante_id, NEW.id, 'factura', 'A público en general', 'A su nombre');
  END IF;
  IF NEW.estado <> OLD.estado THEN
    PERFORM apd.registrar('estado', 'solicitud', NEW.id::text,
      concat_ws(' · ', format('%s → %s', OLD.estado, NEW.estado), nullif(NEW.motivo_cierre, ''), nullif(apd.contexto('motivo'), '')));
    IF NEW.estado IN ('cancelada') THEN
      -- Al cancelar estando en un grupo, la persona sale del grupo
      UPDATE apd.inscripcion SET activa = false, motivo_baja = 'Solicitud cancelada: ' || NEW.motivo_cierre
       WHERE solicitud_id = NEW.id AND activa;
      -- …y su cita de cotejo abierta (por atender o en pausa) se cierra como «cancelada», con el motivo (decisión 8,
      -- 2026-10-19; hallazgo A2-01): no queda abierta para siempre ni cuenta en la agenda ni en el cupo por horario
      UPDATE apd.cita SET resultado = 'cancelada', observacion = 'Solicitud cancelada: ' || NEW.motivo_cierre
       WHERE solicitud_id = NEW.id AND resultado IN ('pendiente', 'en_pausa');
    END IF;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER solicitud_cambio_registrar AFTER UPDATE ON apd.solicitud
  FOR EACH ROW EXECUTE FUNCTION apd.solicitud_cambio_registrar();

-- El expediente físico es de la persona: se abre al concluir su primer cotejo (validada → lista para curso) y lo usan
-- todos sus trámites. SECURITY DEFINER (con search_path fijo): apd.asignar_expediente no la puede llamar directo la
-- cuenta del servicio (decisión 6, 2026-10-19); se abre sólo por esta regla.
CREATE FUNCTION apd.solicitud_expediente() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = apd, pg_temp AS $$
BEGIN
  PERFORM apd.comprobar_tabla(TG_RELID, 'apd.solicitud');
  IF OLD.estado = 'validada_en_linea' AND NEW.estado = 'lista_para_curso' THEN
    PERFORM apd.asignar_expediente(NEW.solicitante_id);
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER solicitud_expediente AFTER UPDATE ON apd.solicitud
  FOR EACH ROW EXECUTE FUNCTION apd.solicitud_expediente();

-- ───────────────────────────── Citas de cotejo ─────────────────────────────
-- Decisiones 2026-10-17 (Liber). Cada cita queda registrada con lo que pasó en ella:
--   · no se presentó: se le da una cita nueva, una sola vez; a la segunda inasistencia
--     (parámetro inasistencias_cotejo_maximas) la solicitud se cierra como «concluida sin atender»;
--   · sin pago: no se concluye el cotejo; se le da otra cita y conserva el monto que se le indicó;
--   · en pausa: un documento no coincidió y la persona consigue el correcto ese mismo día; lo carga en
--     línea y el personal retoma el cotejo. La pausa sólo dura ese día;
--   · con observaciones: un documento no coincidió y no lo trae ese día: regresa a la persona;
--   · no era la persona: no se atiende, se avisa a la Dirección y la cuenta queda bloqueada;
--   · atendida: todo coincidió y el pago está verificado; la solicitud pasa a la bandeja de grupos.

-- Al validar la solicitud, o al cambiar su cita, nace la cita pendiente
CREATE FUNCTION apd.solicitud_cita() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.estado = 'validada_en_linea' AND NEW.cita_en IS NOT NULL
     AND (OLD.estado <> 'validada_en_linea' OR NEW.cita_en IS DISTINCT FROM OLD.cita_en) THEN
    -- La cita por atender que se cambia antes de su día queda «reprogramada», con el motivo (C8-B; la regla, en
    -- apd.solicitud_cambio)
    UPDATE apd.cita SET resultado = 'reprogramada', observacion = 'Reprogramada: ' || trim(apd.contexto('motivo'))
     WHERE solicitud_id = NEW.id AND resultado = 'pendiente';
    INSERT INTO apd.cita (solicitud_id, programada_en) VALUES (NEW.id, NEW.cita_en);
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER solicitud_cita AFTER UPDATE ON apd.solicitud
  FOR EACH ROW EXECUTE FUNCTION apd.solicitud_cita();

CREATE FUNCTION apd.cita_alta() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE s apd.solicitud;
BEGIN
  SELECT * INTO s FROM apd.solicitud WHERE id = NEW.solicitud_id;
  IF s.estado <> 'validada_en_linea' OR s.cita_en IS DISTINCT FROM NEW.programada_en THEN
    PERFORM apd.error('cita_fuera_de_turno', 'Una cita de cotejo documental solo se crea al asignarla a una solicitud con sus documentos validados');
  END IF;
  NEW.resultado := 'pendiente';
  NEW.observacion := '';
  NEW.pausada_en := NULL;
  NEW.atendida_por := NULL;
  NEW.atendida_en := NULL;
  NEW.creada_en := apd.ahora();
  RETURN NEW;
END $$;
CREATE TRIGGER cita_alta BEFORE INSERT ON apd.cita
  FOR EACH ROW EXECUTE FUNCTION apd.cita_alta();

CREATE FUNCTION apd.pausa_vencida(c apd.cita) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT c.resultado = 'en_pausa' AND (c.pausada_en AT TIME ZONE 'America/Mexico_City')::date < apd.hoy()
$$;
COMMENT ON FUNCTION apd.pausa_vencida(apd.cita) IS 'La cita se quedó en pausa un día anterior: la cierra la tarea diaria (apd.cerrar_pausas_vencidas).';

CREATE FUNCTION apd.cita_cambio() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  dia_pausa date;
BEGIN
  IF (NEW.solicitud_id, NEW.programada_en, NEW.creada_en) IS DISTINCT FROM (OLD.solicitud_id, OLD.programada_en, OLD.creada_en) THEN
    PERFORM apd.error('campo_inmutable', 'La solicitud y la fecha de una cita no cambian: se asigna una cita nueva');
  END IF;
  -- Inasistencia anulada (C8-C): sólo al reabrir la solicitud (apd.reabrir_aplicar), y nada más cambia
  IF NEW.anulada IS DISTINCT FROM OLD.anulada THEN
    IF pg_trigger_depth() < 2 OR NOT NEW.anulada OR OLD.resultado <> 'no_se_presento'
       OR (NEW.resultado, NEW.observacion) IS DISTINCT FROM (OLD.resultado, OLD.observacion) THEN
      PERFORM apd.error('inasistencia_anulada', 'Una inasistencia solo deja de contar al reabrir la solicitud');
    END IF;
    RETURN NEW;
  END IF;
  -- «Cancelada» no lo registra nadie: lo pone la base cuando la solicitud se cancela con la cita abierta (decisión 8,
  -- 2026-10-19), la cancele la persona o el personal
  IF NEW.resultado = 'cancelada' AND OLD.resultado IS DISTINCT FROM 'cancelada' THEN
    IF OLD.resultado NOT IN ('pendiente', 'en_pausa') THEN
      PERFORM apd.error('cita_cerrada', 'Esta cita ya se cerró');
    END IF;
    IF (SELECT estado FROM apd.solicitud WHERE id = NEW.solicitud_id) <> 'cancelada' THEN
      PERFORM apd.error('cita_sin_cancelacion', 'Una cita queda como cancelada solo al cancelar su solicitud');
    END IF;
    NEW.pausada_en := OLD.pausada_en;
    NEW.atendida_por := apd.contexto('usuario');
    NEW.atendida_en := apd.ahora();
    RETURN NEW;
  END IF;
  -- «Reprogramada» tampoco: la pone la base al cambiar la cita por atender antes de su día (C8-B)
  IF NEW.resultado = 'reprogramada' AND OLD.resultado IS DISTINCT FROM 'reprogramada' THEN
    IF OLD.resultado <> 'pendiente' OR (SELECT cita_en FROM apd.solicitud WHERE id = NEW.solicitud_id) IS NOT DISTINCT FROM OLD.programada_en THEN
      PERFORM apd.error('cita_sin_reprogramar', 'Una cita queda como reprogramada solo al cambiar la cita de la solicitud antes de su día');
    END IF;
    NEW.pausada_en := NULL;
    NEW.atendida_por := apd.contexto('usuario');
    NEW.atendida_en := apd.ahora();
    RETURN NEW;
  END IF;
  -- Lo registra quien atiende en el Vivero (perfiles_atienden, 26/12/2026). La tarea diaria solo cierra, con observaciones,
  -- una cita que se quedó en pausa un día anterior (apd.cerrar_pausas_vencidas)
  IF (apd.contexto('usuario') = '' OR NOT apd.perfil_en('perfiles_atienden'))
     AND NOT (apd.contexto('usuario_tipo') = 'sistema' AND NEW.resultado = 'con_observaciones' AND apd.pausa_vencida(OLD)) THEN
    PERFORM apd.error('cita_de_personal', 'Lo que pasó en la cita lo registra atención de trámites o la administración del sistema');
  END IF;
  IF OLD.resultado NOT IN ('pendiente', 'en_pausa') THEN
    PERFORM apd.error('cita_cerrada', 'Esta cita ya se cerró');
  END IF;
  IF NEW.resultado = OLD.resultado THEN
    NEW.pausada_en := OLD.pausada_en;
    NEW.atendida_por := OLD.atendida_por;
    NEW.atendida_en := OLD.atendida_en;
    RETURN NEW;
  END IF;
  -- Lo que pasó en una cita se registra su día, no antes: ni la inasistencia ni el cotejo de una cita que todavía no
  -- llega (auditoría «intentar romperlo» 2026-10-18, F2 A6: se cerraba una solicitud por no presentarse a una cita futura)
  IF (OLD.programada_en AT TIME ZONE 'America/Mexico_City')::date > apd.hoy() THEN
    PERFORM apd.error('cita_futura', format('La cita es el %s: lo que pasó en ella se registra ese día',
      to_char((OLD.programada_en AT TIME ZONE 'America/Mexico_City')::date, 'DD/MM/YYYY')));
  END IF;
  IF NEW.resultado = 'pendiente'
     OR (OLD.resultado = 'en_pausa' AND NEW.resultado IN ('no_se_presento', 'no_es_la_persona')) THEN
    PERFORM apd.error('cita_transicion', format('Este cambio no está permitido: una cita «%s» no puede pasar a «%s»', apd.nombre_estado(OLD.resultado), apd.nombre_estado(NEW.resultado)));
  END IF;
  -- Lo que no coincidió queda marcado en el documento (la persona lo ve) antes de pausar o regresar
  IF NEW.resultado IN ('en_pausa', 'con_observaciones') AND NOT EXISTS (
       SELECT 1 FROM apd.documento d WHERE d.solicitud_id = NEW.solicitud_id AND d.vigente AND d.estado = 'con_observacion') THEN
    PERFORM apd.error('cotejo_sin_documento', 'Marque qué documento no coincide y qué no coincide');
  END IF;
  IF NEW.resultado = 'en_pausa' THEN
    NEW.pausada_en := apd.ahora();
    RETURN NEW;
  END IF;
  -- La pausa sólo dura el día de la cita: al día siguiente sólo se regresa con observaciones
  IF OLD.resultado = 'en_pausa' AND NEW.resultado <> 'con_observaciones' THEN
    dia_pausa := (OLD.pausada_en AT TIME ZONE 'America/Mexico_City')::date;
    IF (apd.ahora() AT TIME ZONE 'America/Mexico_City')::date <> dia_pausa THEN
      PERFORM apd.error('pausa_vencida', 'La pausa solo dura el día de la cita: regrese la solicitud con observaciones');
    END IF;
  END IF;
  NEW.pausada_en := OLD.pausada_en;
  NEW.atendida_por := apd.contexto('usuario');
  NEW.atendida_en := apd.ahora();
  RETURN NEW;
END $$;
CREATE TRIGGER cita_cambio BEFORE UPDATE ON apd.cita
  FOR EACH ROW EXECUTE FUNCTION apd.cita_cambio();

-- Lo que la cita mueve: la solicitud (con observaciones o cerrada) o la cuenta (bloqueada)
CREATE FUNCTION apd.cita_aplicar() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  inasistencias integer;
BEGIN
  IF NEW.resultado = OLD.resultado THEN RETURN NULL; END IF;
  PERFORM apd.registrar('cita', 'solicitud', NEW.solicitud_id::text,
    concat_ws(' · ', format('%s → %s', OLD.resultado, NEW.resultado), nullif(NEW.observacion, '')));
  CASE NEW.resultado
    WHEN 'con_observaciones' THEN
      PERFORM set_config('apd.motivo', 'Cotejo documental: ' || NEW.observacion, true);
      UPDATE apd.solicitud SET estado = 'con_observaciones' WHERE id = NEW.solicitud_id;
    WHEN 'no_se_presento' THEN
      SELECT count(*) INTO inasistencias FROM apd.cita WHERE solicitud_id = NEW.solicitud_id AND resultado = 'no_se_presento' AND NOT anulada;
      IF inasistencias >= apd.parametro_texto('inasistencias_cotejo_maximas')::integer THEN
        UPDATE apd.solicitud SET estado = 'concluida_sin_atender',
               motivo_cierre = format('No se presentó a su cita de cotejo documental %s veces.', inasistencias)
         WHERE id = NEW.solicitud_id;
      END IF;
    WHEN 'no_es_la_persona' THEN
      -- La solicitud se da por concluida (lineamientos, art. 36; auditoría C8, decisión D4 de Liber del 20/12/2026) y la
      -- cuenta queda bloqueada hasta que la Dirección la desbloquee con motivo (apd.solicitante_cambio)
      UPDATE apd.solicitud SET estado = 'concluida_sin_atender',
             motivo_cierre = 'No era la persona en su cita de cotejo documental (lineamientos, art. 36).'
       WHERE id = NEW.solicitud_id;
      UPDATE apd.solicitante SET estado = 'bloqueada', bloqueo_motivo = 'identidad'
       WHERE id = (SELECT solicitante_id FROM apd.solicitud WHERE id = NEW.solicitud_id);
    ELSE
      NULL;
  END CASE;
  RETURN NULL;
END $$;
CREATE TRIGGER cita_aplicar AFTER UPDATE ON apd.cita
  FOR EACH ROW EXECUTE FUNCTION apd.cita_aplicar();

-- Una pausa que no se retomó el día de la cita regresa la solicitud con observaciones. La corre una tarea
-- programada cada noche [pendiente: quién la programa en el SIA]; devuelve cuántas cerró.
CREATE FUNCTION apd.cerrar_pausas_vencidas() RETURNS integer LANGUAGE plpgsql AS $$
DECLARE
  c record;
  n integer := 0;
BEGIN
  FOR c IN SELECT id FROM apd.cita
            WHERE resultado = 'en_pausa'
              AND (pausada_en AT TIME ZONE 'America/Mexico_City')::date < (apd.ahora() AT TIME ZONE 'America/Mexico_City')::date LOOP
    -- Si la persona cargó ese día el documento y nadie retomó la cita, ya no queda ninguno marcado: se marca el que cargó,
    -- para que sepa qué volver a cargar. Sin esto la regla rechazaba el cierre (cotejo_sin_documento) y, con él, el de todas
    -- las pausas de esa noche (repaso de la auditoría C8, 23/12/2026)
    UPDATE apd.documento d SET estado = 'con_observacion', revisado_por = coalesce(nullif(apd.contexto('usuario'), ''), 'sistema'),
           observacion = 'Lo cargaste durante tu cita y ese día ya no se cotejó. Vuelve a cargarlo para que la Secretaría lo revise.'
      FROM apd.cita x
     WHERE x.id = c.id AND d.solicitud_id = x.solicitud_id AND d.vigente AND d.estado = 'pendiente' AND d.cargado_en >= x.pausada_en
       AND NOT EXISTS (SELECT 1 FROM apd.documento o WHERE o.solicitud_id = x.solicitud_id AND o.vigente AND o.estado = 'con_observacion');
    UPDATE apd.cita SET resultado = 'con_observaciones' WHERE id = c.id;
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;

-- ───────────────────────────── Revisión y documentos ─────────────────────────────

-- Dos personas del personal que deciden a la vez la misma solicitud (E2-01, RI-03 y RI-06, auditoría 2026-10-19; decisión 4):
-- la revisión y la decisión sobre un documento bloquean la solicitud (FOR UPDATE) antes de mirar su estado, así que la
-- segunda espera a la primera y ve lo que hizo. Si la solicitud ya no está en su turno porque otra persona registró la
-- revisión de esta vuelta (desde que llegó a su estado actual), el error lo dice con su propio código.
CREATE FUNCTION apd.fuera_de_turno(s apd.solicitud, mensaje text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM apd.revision r WHERE r.solicitud_id = s.id AND r.revisada_en >= s.estado_desde) THEN
    PERFORM apd.error('revision_ya_registrada',
      format('Otra persona del personal ya registró la revisión de esta solicitud («%s»): recargue para ver lo que decidió',
             apd.nombre_estado(s.estado)));
  END IF;
  PERFORM apd.error('revision_fuera_de_turno', mensaje);
END $$;

CREATE FUNCTION apd.revision_alta() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE s apd.solicitud;
BEGIN
  -- La registra, a su nombre, quien atiende los trámites (perfiles_atienden, 26/12/2026)
  IF apd.contexto('usuario') = '' OR NOT apd.perfil_en('perfiles_atienden') THEN
    PERFORM apd.error('captura_de_personal', 'La revisión documental la registra atención de trámites o la administración del sistema');
  END IF;
  NEW.revisor := apd.contexto('usuario');
  SELECT * INTO s FROM apd.solicitud WHERE id = NEW.solicitud_id FOR UPDATE;
  IF s.estado <> 'enviada' THEN
    PERFORM apd.fuera_de_turno(s, 'Solo se revisa una solicitud enviada');
  END IF;
  IF NEW.resultado = 'con_observaciones' AND trim(NEW.observacion_general) = ''
     AND NOT EXISTS (SELECT 1 FROM apd.documento d WHERE d.solicitud_id = NEW.solicitud_id AND d.vigente AND d.estado = 'con_observacion') THEN
    PERFORM apd.error('observaciones_vacias', 'Indique qué debe corregir la persona');
  END IF;
  IF NEW.resultado = 'rechazada' AND trim(NEW.observacion_general) = '' THEN
    PERFORM apd.error('rechazo_sin_motivo', 'Escriba el motivo del rechazo: la persona lo leerá');
  END IF;
  NEW.revisada_en := apd.ahora();
  RETURN NEW;
END $$;
CREATE TRIGGER revision_alta BEFORE INSERT ON apd.revision
  FOR EACH ROW EXECUTE FUNCTION apd.revision_alta();

-- Máximo de oportunidades para corregir (ajustes del equipo, 25/10/2026): cada revisión en línea con observaciones da una
-- oportunidad para corregir. Si la revisión de la última corrección vuelve a tener observaciones, la solicitud se cierra
-- como concluida sin atender, con su motivo; la persona puede iniciar otra de inmediato (no ha pagado). Que el cotejo regrese
-- la solicitud con observaciones (un documento que no coincide) no cuenta: queda en apd.cita, no en apd.revision.
CREATE FUNCTION apd.correcciones_usadas(p_solicitud uuid) RETURNS integer LANGUAGE sql STABLE AS $$
  SELECT count(*)::integer FROM apd.revision r WHERE r.solicitud_id = p_solicitud AND r.resultado = 'con_observaciones'
$$;
COMMENT ON FUNCTION apd.correcciones_usadas(uuid) IS 'Revisiones en línea con observaciones de una solicitud: las oportunidades para corregir que ya recibió (parámetro oportunidades_correccion). El cotejo documental con observaciones no cuenta.';
CREATE FUNCTION apd.oportunidades_agotadas(p_solicitud uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT apd.correcciones_usadas(p_solicitud) > apd.parametro_texto('oportunidades_correccion')::integer
$$;
COMMENT ON FUNCTION apd.oportunidades_agotadas(uuid) IS 'Las observaciones de la revisión en línea pasan de oportunidades_correccion: la solicitud se cierra en lugar de regresar a la persona.';

-- La revisión mueve la solicitud: así no queda una revisión sin efecto ni un estado sin revisión. Con observaciones después
-- de la última oportunidad para corregir, apd.solicitud_cambio la cierra en lugar de regresarla (25/10/2026); esta revisión
-- ya cuenta (disparador AFTER INSERT).
CREATE FUNCTION apd.revision_aplicar() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE apd.solicitud
     SET estado = CASE NEW.resultado WHEN 'validada' THEN 'validada_en_linea' WHEN 'rechazada' THEN 'rechazada'
                                     ELSE 'con_observaciones' END,
         motivo_cierre = CASE NEW.resultado WHEN 'rechazada' THEN NEW.observacion_general ELSE motivo_cierre END
   WHERE id = NEW.solicitud_id AND estado = 'enviada';
  -- Con la solicitud bloqueada en revision_alta no debería pasar; si pasa, la revisión no queda sin efecto
  IF NOT FOUND THEN
    PERFORM apd.error('revision_ya_registrada', 'Otra persona del personal ya registró la revisión de esta solicitud: recargue para ver lo que decidió');
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER revision_aplicar AFTER INSERT ON apd.revision
  FOR EACH ROW EXECUTE FUNCTION apd.revision_aplicar();

-- Dos momentos de carga: en línea, la persona solicitante (en borrador o para atender observaciones); en
-- la cita presencial, el personal de la Secretaría carga lo que se genera ahí, como la factura del pago.
CREATE FUNCTION apd.documento_alta() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  s apd.solicitud;
  momento text;
  formatos text[];
BEGIN
  -- Con candado (29/12/2026): si la solicitud se envía o se revisa al mismo tiempo, la carga espera y ve el estado nuevo.
  -- Primero el documento que sustituye y después la solicitud, en el mismo orden que apd.documento_cambio
  PERFORM 1 FROM apd.documento WHERE solicitud_id = NEW.solicitud_id AND requisito = NEW.requisito AND vigente FOR UPDATE;
  SELECT * INTO s FROM apd.solicitud WHERE id = NEW.solicitud_id FOR UPDATE;
  -- Pertenencia (P170): la persona solicitante sólo toca lo suyo
  PERFORM apd.comprobar_pertenencia(s.solicitante_id);
  SELECT r.momento, r.formatos INTO momento, formatos FROM apd.requisito_curso rc JOIN apd.requisito r ON r.clave = rc.requisito
   WHERE rc.tipo_acreditacion = s.tipo_acreditacion AND rc.modalidad = s.modalidad
     AND rc.requisito = NEW.requisito AND r.forma = 'documento';
  IF momento IS NULL THEN
    PERFORM apd.error('requisito_ajeno', 'Ese documento no se pide para este curso');
  END IF;
  -- …o, con la cita de cotejo en pausa, el documento que no coincidió (decisión 2026-10-17); o la constancia de situación
  -- fiscal que el personal carga en la cita de quien la cambió a su nombre (Liber, 20/12/2026; apd.solicitud_cambio)
  IF NEW.requisito = 'constancia_situacion_fiscal' AND s.estado = 'validada_en_linea' AND s.factura_con_datos
     AND s.factura_id IS NULL AND apd.contexto('usuario_tipo') = 'personal'
     AND EXISTS (SELECT 1 FROM apd.cita c WHERE c.solicitud_id = s.id AND c.resultado IN ('pendiente', 'en_pausa')) THEN
    momento := 'cotejo';
  END IF;
  -- Los documentos en línea los carga la persona, no el personal ni una tarea a su nombre (decisión de Liber del 29/12/2026)
  IF momento = 'en_linea' AND apd.contexto('usuario_tipo') IN ('personal', 'sistema') THEN
    PERFORM apd.error('solicitud_de_la_persona', 'Este documento lo carga la propia persona, desde su cuenta');
  END IF;
  IF momento = 'en_linea' AND s.estado NOT IN ('borrador', 'con_observaciones')
     AND NOT (s.estado = 'validada_en_linea'
              AND EXISTS (SELECT 1 FROM apd.cita c WHERE c.solicitud_id = s.id AND c.resultado = 'en_pausa')
              AND EXISTS (SELECT 1 FROM apd.documento d WHERE d.solicitud_id = s.id AND d.requisito = NEW.requisito
                            AND d.vigente AND d.estado = 'con_observacion')) THEN
    PERFORM apd.error('carga_fuera_de_turno', 'Solo se cargan documentos en borrador, para atender observaciones o el que no coincidió en tu cita');
  END IF;
  -- Al corregir, lo aceptado no se vuelve a cargar (Liber, 14/12/2026)
  IF s.estado = 'con_observaciones' AND EXISTS (SELECT 1 FROM apd.documento d WHERE d.solicitud_id = s.id
       AND d.requisito = NEW.requisito AND d.vigente AND d.estado = 'aceptado') THEN
    PERFORM apd.error('correccion_solo_observado', 'Al corregir solo cambia lo que la Secretaría observó: este documento ya está aceptado');
  END IF;
  IF momento = 'cotejo' AND s.estado <> 'validada_en_linea' THEN
    PERFORM apd.error('carga_fuera_de_turno', 'Este documento se carga en la cita presencial');
  END IF;
  -- La factura la carga el perfil de facturación después de la cita, antes de que la persona tenga grupo (decisión D5
  -- de Liber, 13/12/2026)
  IF momento = 'facturacion' AND (s.estado <> 'lista_para_curso' OR s.factura_id IS NOT NULL) THEN
    PERFORM apd.error('carga_fuera_de_turno', 'La factura se carga después de la cita, mientras la persona espera su factura');
  END IF;
  IF momento = 'facturacion' AND (apd.contexto('usuario_tipo') <> 'personal' OR apd.contexto('perfil') NOT IN ('facturacion', 'administracion')) THEN
    PERFORM apd.error('factura_de_facturacion', 'La factura la carga el perfil de facturación o la administración del sistema');
  END IF;
  -- El comprobante de recepción y la foto de la credencial se cargan cuando la acreditación está emitida
  -- y todavía no se entrega
  IF momento = 'entrega' AND (s.estado <> 'acreditada' OR NOT EXISTS (
       SELECT 1 FROM apd.acreditacion a WHERE a.solicitud_id = s.id AND a.entregada_en IS NULL)) THEN
    PERFORM apd.error('carga_fuera_de_turno', 'Este documento se carga al entregar la acreditación');
  END IF;
  -- Una fotografía sólo se admite como imagen
  IF NOT NEW.tipo_mime = ANY (formatos) THEN
    PERFORM apd.error('formato_no_admitido', 'Ese tipo de archivo no se admite para este documento');
  END IF;
  -- Lo de la cita y lo de la entrega lo carga quien atiende en el Vivero (perfiles_atienden, 26/12/2026)
  IF momento IN ('cotejo', 'entrega') AND NOT apd.perfil_en('perfiles_atienden') THEN
    PERFORM apd.error('carga_de_personal', 'Este documento lo carga atención de trámites o la administración del sistema');
  END IF;
  IF NEW.tamano_bytes > apd.parametro_texto('tamano_maximo_archivo_bytes')::integer THEN
    PERFORM apd.error('archivo_grande', format('El archivo pasa del máximo de %s MB',
      round(apd.parametro_texto('tamano_maximo_archivo_bytes')::numeric / 1048576, 1)));
  END IF;
  -- Se guarda como TIPO DE DOCUMENTO_NOMBRE COMPLETO.ext, sin importar cómo lo nombró quien lo cargó
  NEW.nombre_archivo := apd.nombre_de_archivo(
    (SELECT coalesce(r.nombre_archivo, translate(upper(r.nombre), 'ÁÉÍÓÚÜ', 'AEIOUU')) FROM apd.requisito r WHERE r.clave = NEW.requisito),
    s.solicitante_id, NEW.tipo_mime);
  -- La carga nueva sustituye a la anterior sin borrarla
  UPDATE apd.documento SET vigente = false WHERE solicitud_id = NEW.solicitud_id AND requisito = NEW.requisito AND vigente;
  NEW.vigente := true;
  NEW.observacion := '';
  NEW.cargado_en := apd.ahora();
  NEW.cargado_por := apd.contexto('usuario');
  -- Lo que carga el personal (cita y entrega) ya está revisado; lo que carga la persona espera revisión
  IF momento IN ('cotejo', 'facturacion', 'entrega') THEN
    NEW.estado := 'aceptado';
    NEW.revisado_por := NEW.cargado_por;
    NEW.revisado_en := NEW.cargado_en;
  ELSE
    NEW.estado := 'pendiente';
    NEW.revisado_por := NULL;
    NEW.revisado_en := NULL;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER documento_alta BEFORE INSERT ON apd.documento
  FOR EACH ROW EXECUTE FUNCTION apd.documento_alta();

CREATE FUNCTION apd.documento_cambio() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE s apd.solicitud;
BEGIN
  IF (NEW.solicitud_id, NEW.requisito, NEW.archivo_clave, NEW.nombre_original, NEW.nombre_archivo, NEW.tipo_mime,
      NEW.tamano_bytes, NEW.sha256, NEW.cargado_en)
     IS DISTINCT FROM
     (OLD.solicitud_id, OLD.requisito, OLD.archivo_clave, OLD.nombre_original, OLD.nombre_archivo, OLD.tipo_mime,
      OLD.tamano_bytes, OLD.sha256, OLD.cargado_en) THEN
    PERFORM apd.error('documento_inmutable', 'Un documento cargado no se modifica: se carga uno nuevo');
  END IF;
  IF NEW.vigente AND NOT OLD.vigente THEN
    PERFORM apd.error('documento_inmutable', 'Una carga sustituida no vuelve a ser la vigente');
  END IF;
  -- Una carga deja de ser la vigente sólo por las reglas de la base: al cargar otra, al quitar la factura o al deshacer la
  -- entrega (26/12/2026)
  IF OLD.vigente AND NOT NEW.vigente AND pg_trigger_depth() < 2 THEN
    PERFORM apd.error('documento_inmutable', 'Un documento cargado no se quita: se carga uno nuevo');
  END IF;
  IF (NEW.estado, NEW.observacion, NEW.revisado_por) IS DISTINCT FROM (OLD.estado, OLD.observacion, OLD.revisado_por) THEN
    IF NOT OLD.vigente THEN
      PERFORM apd.error('documento_sustituido', 'Solo se revisa la carga vigente');
    END IF;
    -- Lo decide, a su nombre, quien atiende los trámites (perfiles_atienden, 26/12/2026). La tarea diaria solo marca el que
    -- quedó sin cotejar en una pausa de un día anterior (apd.cerrar_pausas_vencidas)
    IF apd.perfil_en('perfiles_atienden') AND apd.contexto('usuario') <> '' THEN
      IF coalesce(NEW.revisado_por, '') <> '' THEN NEW.revisado_por := apd.contexto('usuario'); END IF;
    ELSIF NOT (apd.contexto('usuario_tipo') = 'sistema' AND OLD.estado = 'pendiente' AND NEW.estado = 'con_observacion'
               AND EXISTS (SELECT 1 FROM apd.cita c WHERE c.solicitud_id = NEW.solicitud_id AND apd.pausa_vencida(c))) THEN
      PERFORM apd.error('captura_de_personal', 'Los documentos los revisa atención de trámites o la administración del sistema');
    END IF;
    -- La solicitud se bloquea mientras se decide el documento (decisión 4, 2026-10-19): una revisión simultánea espera
    SELECT * INTO s FROM apd.solicitud WHERE id = NEW.solicitud_id FOR UPDATE;
    -- En revisión documental, o en el cotejo con la cita abierta: lo que coincide o no con lo que trae la persona
    IF s.estado <> 'enviada'
       AND NOT (s.estado = 'validada_en_linea'
                AND EXISTS (SELECT 1 FROM apd.cita c WHERE c.solicitud_id = NEW.solicitud_id AND c.resultado IN ('pendiente', 'en_pausa'))) THEN
      PERFORM apd.fuera_de_turno(s, 'Solo se revisan documentos de una solicitud enviada o en su cita de cotejo documental');
    END IF;
    IF coalesce(NEW.revisado_por, '') = '' THEN
      PERFORM apd.error('revision_sin_responsable', 'La revisión de un documento registra quién la hizo');
    END IF;
    NEW.revisado_en := apd.ahora();
    -- Cada decisión sobre un documento queda en la bitácora, con lo que había antes (E2-04): revisado_por se sobrescribe
    IF (NEW.estado, NEW.observacion) IS DISTINCT FROM (OLD.estado, OLD.observacion) THEN
      PERFORM apd.registrar('documento', 'solicitud', NEW.solicitud_id::text,
        concat_ws(' · ', format('%s: %s → %s', NEW.requisito, OLD.estado, NEW.estado), nullif(NEW.observacion, ''),
                  CASE WHEN OLD.revisado_por IS NOT NULL THEN 'antes lo decidió ' || OLD.revisado_por END));
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER documento_cambio BEFORE UPDATE ON apd.documento
  FOR EACH ROW EXECUTE FUNCTION apd.documento_cambio();

-- ───────────────────────────── Grupos ─────────────────────────────
-- Decisiones de cursos y grupos (2026-10-14): cupo 5–25 copiado al crear; ningún grupo abre con menos
-- del mínimo; grupos específicos (una organización) o combinados; los cuatro cursos no se mezclan.

-- El primer día de un curso es, a lo más, dentro de un año (decisión 3, 2026-10-19): una fecha pegada como AAAA-MM-DD que
-- la pantalla entiende como el año 6110, o un 2099 escrito de más, no confirma un grupo que no puede empezar (RI-04)
CREATE FUNCTION apd.comprobar_inicio_grupo(p_inicio date) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  meses integer := apd.parametro_texto('meses_tope_inicio_grupo')::integer;   -- configuración, 13/12/2026 (antes fijo en 12)
  tope date := (apd.hoy() + make_interval(months => meses))::date;  -- el mismo cálculo que la pantalla, ese día incluido
BEGIN
  IF p_inicio > tope THEN
    PERFORM apd.error('inicio_muy_lejano', format('El primer día del curso puede ser, a lo más, dentro de %s meses: a más tardar el %s',
      meses, to_char(tope, 'DD/MM/YYYY')));
  END IF;
END $$;

-- Días hábiles (sesión de trabajo del 23/10/2026, P150 y P151): sábados y domingos no se trabaja ni hay cursos; tampoco los
-- días inhábiles que registra la administración en apd.dia_inhabil (lineamientos, art. 7; configuración, 13/12/2026). Lee una
-- tabla: STABLE, no IMMUTABLE (no sirve para índices ni restricciones, y no se usa en ninguno).
CREATE FUNCTION apd.es_habil(p_dia date) RETURNS boolean LANGUAGE sql STABLE PARALLEL SAFE AS $$
  SELECT extract(isodow FROM p_dia) < 6 AND NOT EXISTS (SELECT 1 FROM apd.dia_inhabil d WHERE d.fecha = p_dia AND d.activo)
$$;
COMMENT ON FUNCTION apd.es_habil(date) IS 'De lunes a viernes y sin un día inhábil activo de apd.dia_inhabil (P150; lineamientos, art. 7).';
-- Plazos en días hábiles: el día que resulta de sumar n días hábiles a una fecha (sin contar sábados ni domingos), y
-- cuántos días hábiles hay después de una fecha hasta otra, ésta incluida
CREATE FUNCTION apd.suma_dias_habiles(p_desde date, p_dias integer) RETURNS date LANGUAGE plpgsql STABLE PARALLEL SAFE AS $$
DECLARE d date := p_desde; n integer := 0;
BEGIN
  WHILE n < p_dias LOOP
    d := d + 1;
    IF apd.es_habil(d) THEN n := n + 1; END IF;
  END LOOP;
  RETURN d;
END $$;
CREATE FUNCTION apd.dias_habiles_entre(p_desde date, p_hasta date) RETURNS integer LANGUAGE sql STABLE PARALLEL SAFE AS $$
  SELECT count(*)::integer FROM generate_series(p_desde + 1, p_hasta, interval '1 day') g WHERE apd.es_habil(g::date)
$$;
COMMENT ON FUNCTION apd.suma_dias_habiles(date, integer) IS 'Fecha que resulta de sumar n días hábiles (lunes a viernes, sin días inhábiles) a otra.';
COMMENT ON FUNCTION apd.dias_habiles_entre(date, date) IS 'Días hábiles (lunes a viernes, sin días inhábiles) después de la primera fecha y hasta la segunda, inclusive.';

-- El calendario de días inhábiles lo lleva la administración (configuración, 13/12/2026: nivel A, perfil de administración):
-- quién lo cambió lo pone la base y cada alta o cambio queda en la bitácora. No se borra: se desactiva (activo = false).
CREATE FUNCTION apd.dia_inhabil_cambio() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF apd.contexto('usuario_tipo') <> 'personal' OR apd.contexto('perfil') <> 'administracion' THEN
    PERFORM apd.error('dia_inhabil_de_administracion', 'El calendario de días inhábiles lo lleva el perfil de administración');
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.fecha IS DISTINCT FROM OLD.fecha THEN
    PERFORM apd.error('campo_inmutable', 'La fecha de un día inhábil no cambia: desactívelo y registre la otra');
  END IF;
  NEW.registrado_por := apd.contexto('usuario');
  NEW.actualizado_en := apd.ahora();
  PERFORM apd.registrar('dia_inhabil', 'dia_inhabil', NEW.fecha::text,
    format('%s%s · %s%s', CASE WHEN TG_OP = 'INSERT' THEN 'alta' ELSE 'cambio' END, CASE WHEN NEW.activo THEN '' ELSE ' (desactivado)' END,
           NEW.motivo, coalesce(' · ' || nullif(trim(NEW.fundamento), ''), '')));
  RETURN NEW;
END $$;
CREATE TRIGGER dia_inhabil_cambio BEFORE INSERT OR UPDATE ON apd.dia_inhabil
  FOR EACH ROW EXECUTE FUNCTION apd.dia_inhabil_cambio();

-- Falla del sistema el último día para corregir (P277, decisión de Liber del 28/12/2026): un día hábil más por cada día de
-- falla, sólo a quienes vencían ese día. El día extra es el hábil siguiente al registro, para que la persona lo tenga
-- completo desde que se le avisa. Si ese día también falla y se registra, el plazo vuelve a correrse.
-- Último día para corregir: dias_habiles_correccion después de recibir las observaciones, o el que se amplió por fallas, el
-- que sea mayor: lo que ya se avisó (apd.ampliacion_correccion) no lo acorta un cambio del calendario. Si ese día se declaró
-- inhábil después, es el siguiente hábil.
CREATE FUNCTION apd.limite_correccion(p_solicitud uuid, p_observada_en timestamptz) RETURNS date LANGUAGE sql STABLE PARALLEL SAFE AS $$
  SELECT apd.suma_dias_habiles(greatest(
    apd.suma_dias_habiles((p_observada_en AT TIME ZONE 'America/Mexico_City')::date, apd.parametro_texto('dias_habiles_correccion')::integer),
    (SELECT max(a.limite) FROM apd.ampliacion_correccion a WHERE a.solicitud_id = p_solicitud AND a.observada_en = p_observada_en)) - 1, 1)
$$;
COMMENT ON FUNCTION apd.limite_correccion(uuid, timestamptz) IS 'Último día para corregir las observaciones que esa solicitud recibió en esa fecha, con lo que se amplió por fallas del sistema (P199, P277).';

CREATE FUNCTION apd.falla_sistema_alta() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE s record;
BEGIN
  IF apd.contexto('usuario_tipo') <> 'personal' OR apd.contexto('perfil') <> 'administracion' THEN
    PERFORM apd.error('falla_de_administracion', 'Las fallas del sistema las registra el perfil de administración');
  END IF;
  IF NEW.fecha > apd.hoy() THEN
    PERFORM apd.error('falla_futura', 'La falla se registra el mismo día o después: elija hoy o un día anterior');
  END IF;
  IF NOT apd.es_habil(NEW.fecha) THEN
    PERFORM apd.error('falla_en_inhabil', 'Ese día fue inhábil: ningún plazo vencía');
  END IF;
  NEW.motivo := trim(NEW.motivo);
  NEW.registrada_por := apd.contexto('usuario');
  NEW.registrada_en := apd.ahora();
  NEW.limite_nuevo := apd.suma_dias_habiles(apd.hoy(), 1);
  NEW.solicitudes_ampliadas := 0;
  FOR s IN SELECT id FROM apd.solicitud WHERE estado = 'con_observaciones' AND apd.limite_correccion(id, estado_desde) = NEW.fecha ORDER BY folio LOOP
    NEW.solicitudes_ampliadas := NEW.solicitudes_ampliadas + 1;
    PERFORM apd.registrar('plazo_ampliado', 'solicitud', s.id::text,
      format('corrección: del %s al %s, por falla del sistema', to_char(NEW.fecha, 'DD/MM/YYYY'), to_char(NEW.limite_nuevo, 'DD/MM/YYYY')));
  END LOOP;
  PERFORM apd.registrar('falla_sistema', 'falla_sistema', NEW.fecha::text,
    format('%s · solicitudes ampliadas: %s', NEW.motivo, NEW.solicitudes_ampliadas));
  RETURN NEW;
END $$;
CREATE TRIGGER falla_sistema_alta BEFORE INSERT ON apd.falla_sistema
  FOR EACH ROW EXECUTE FUNCTION apd.falla_sistema_alta();
-- Con la falla ya guardada, a quién se le amplió y hasta cuándo: las mismas solicitudes que contó y anotó el alta.
-- SECURITY DEFINER: la cuenta del servicio no escribe apd.ampliacion_correccion directamente.
CREATE FUNCTION apd.falla_sistema_amplia() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = apd, pg_temp AS $$
BEGIN
  PERFORM apd.comprobar_tabla(TG_RELID, 'apd.falla_sistema');
  INSERT INTO apd.ampliacion_correccion (falla_fecha, solicitud_id, observada_en, limite)
    SELECT NEW.fecha, s.id, s.estado_desde, NEW.limite_nuevo FROM apd.solicitud s
     WHERE s.estado = 'con_observaciones' AND apd.limite_correccion(s.id, s.estado_desde) = NEW.fecha;
  RETURN NULL;
END $$;
CREATE TRIGGER falla_sistema_amplia AFTER INSERT ON apd.falla_sistema
  FOR EACH ROW EXECUTE FUNCTION apd.falla_sistema_amplia();

-- Las fechas de un grupo (sesión de trabajo del 23/10/2026): ningún día del curso cae en sábado ni domingo (el de 5 días
-- va de lunes a viernes, P151); como máximo grupos_simultaneos_maximo grupos al mismo tiempo, de cualquier curso, contando
-- los que tienen fecha y siguen activos (en integración con fecha propuesta, confirmados y en curso; P149); y la hora de
-- entrada dentro del horario del curso (curso_hora_entrada a curso_hora_salida, P91). Un candado de la transacción hace
-- que dos personas que programan a la vez no dejen tres grupos en las mismas fechas.
CREATE FUNCTION apd.comprobar_fechas_grupo(g apd.grupo) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  duracion smallint;
  fin date;
  maximo integer := apd.parametro_texto('grupos_simultaneos_maximo')::integer;
  ocupados integer;
  dia date;
  otros text;
BEGIN
  IF g.fecha_inicio IS NULL THEN RETURN; END IF;
  duracion := g.dias_duracion;  -- la del grupo, copiada del curso al crearlo
  fin := g.fecha_inicio + duracion - 1;
  SELECT min(d::date) INTO dia FROM generate_series(g.fecha_inicio, fin, interval '1 day') d WHERE NOT apd.es_habil(d::date);
  IF dia IS NOT NULL THEN
    PERFORM apd.error('curso_en_fin_de_semana', CASE WHEN duracion > 1
      THEN format('El curso de %s días va de lunes a viernes: el primer día debe ser un lunes (el %s cae en %s)', duracion,
                  to_char(dia, 'DD/MM/YYYY'), CASE extract(isodow FROM dia) WHEN 6 THEN 'sábado' WHEN 7 THEN 'domingo' ELSE 'día inhábil' END)
      ELSE format('No hay cursos en sábado, domingo ni días inhábiles: el %s no se puede', to_char(dia, 'DD/MM/YYYY')) END);
  END IF;
  IF g.hora_entrada IS NOT NULL AND (g.hora_entrada < apd.parametro_texto('curso_hora_entrada')::time
       OR g.hora_entrada >= apd.parametro_texto('curso_hora_salida')::time) THEN
    PERFORM apd.error('hora_fuera_de_horario', format('El curso es de %s a %s: la hora de entrada va en ese horario',
      apd.parametro_texto('curso_hora_entrada'), apd.parametro_texto('curso_hora_salida')));
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('apd.grupo.fechas'));
  -- El día más ocupado del curso: cuántos otros grupos activos tienen clase ese día
  SELECT max(n) INTO ocupados FROM (
    SELECT d, count(o.id) AS n
      FROM generate_series(g.fecha_inicio, fin, interval '1 day') d
      JOIN apd.grupo o ON o.id <> g.id AND o.estado IN ('en_integracion', 'confirmado', 'en_curso') AND o.fecha_inicio IS NOT NULL
       AND d::date BETWEEN o.fecha_inicio
                       AND o.fecha_inicio + o.dias_duracion - 1
     GROUP BY d) x;
  IF coalesce(ocupados, 0) >= maximo THEN
    SELECT string_agg(o.folio, ', ' ORDER BY o.folio) INTO otros FROM apd.grupo o
     WHERE o.id <> g.id AND o.estado IN ('en_integracion', 'confirmado', 'en_curso') AND o.fecha_inicio IS NOT NULL
       AND o.fecha_inicio <= fin
       AND o.fecha_inicio + o.dias_duracion - 1 >= g.fecha_inicio;
    PERFORM apd.error('grupos_simultaneos', format('Puede haber como máximo %s grupos al mismo tiempo y en esas fechas ya hay %s (%s): elija otra semana',
      maximo, ocupados, otros));
  END IF;
END $$;

-- Nadie va a dos cursos a la vez (auditoría 2026-12-29, C7-06): el folio del otro grupo activo de la persona cuyas fechas se
-- enciman con ésas, o nulo. Quien llama bloquea antes a la persona: dos inscripciones a la vez se esperan.
CREATE FUNCTION apd.curso_encimado(p_solicitante uuid, p_grupo uuid, p_inicio date, p_dias integer) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT o.folio
    FROM apd.inscripcion i
    JOIN apd.solicitud s ON s.id = i.solicitud_id
    JOIN apd.grupo o ON o.id = i.grupo_id
   WHERE s.solicitante_id = p_solicitante AND i.activa AND o.id <> p_grupo
     AND o.estado IN ('en_integracion', 'confirmado', 'en_curso') AND o.fecha_inicio IS NOT NULL
     AND o.fecha_inicio <= p_inicio + p_dias - 1 AND p_inicio <= o.fecha_inicio + o.dias_duracion - 1
   ORDER BY o.folio LIMIT 1
$$;
COMMENT ON FUNCTION apd.curso_encimado(uuid, uuid, date, integer) IS 'El otro grupo activo de la persona que se encima con esas fechas (folio), o nulo.';

-- La persona instructora la asigna o la cambia, y el grupo lo confirma, el área de Instructores y Capacitación (perfil
-- «capacitación») o la Dirección (administración), que ya podía hacerlo todo: los perfiles del parámetro
-- perfiles_asignan_instructor. Quien arma los grupos (revisión y cotejo) ya no lo hace (ajustes del equipo, 25/10/2026).
CREATE FUNCTION apd.asigna_instructor() RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT apd.contexto('usuario_tipo') = 'personal'
     AND apd.contexto('perfil') = ANY (string_to_array(replace(apd.parametro_texto('perfiles_asignan_instructor'), ' ', ''), ','))
$$;
COMMENT ON FUNCTION apd.asigna_instructor() IS 'Quien escribe es del personal con un perfil de perfiles_asignan_instructor (capacitación o administración): asigna o cambia la persona instructora y confirma grupos.';

-- Quién escribe grupos e inscripciones (P92 y P201; por lista de quien sí puede desde el 24/12/2026):
--   · los perfiles de perfiles_arman_grupos (atención de trámites y administración) crean, cambian y cancelan un grupo,
--     inscriben y dan de baja;
--   · los de perfiles_asignan_instructor (capacitación y administración) cambian un grupo: persona instructora, semana,
--     cupo, hora del examen y confirmación, cada cosa con su regla en apd.grupo_cambio. No lo cancelan ni inscriben;
--   · sólo el sistema los inicia y los cierra, por fecha (apd.avanzar_grupos);
--   · los de perfiles_grupos_solo_lectura (el directivo) sólo los consultan, y su mensaje se lo dice.
-- Sólo lo que se escribe directamente (pg_trigger_depth() = 1): lo que cambia en cascada de una acción que sí se puede hacer
-- (cancelar una acreditación o una solicitud) sigue su curso.
CREATE FUNCTION apd.grupos_solo_lectura() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  cambia_grupo boolean := TG_TABLE_NAME = 'grupo' AND TG_OP = 'UPDATE';
BEGIN
  IF pg_trigger_depth() > 1 THEN RETURN NEW; END IF;
  IF apd.perfil_en('perfiles_grupos_solo_lectura') THEN
    PERFORM apd.error('grupos_solo_lectura', 'Con su perfil los grupos son de consulta: no se crean, cambian ni confirman');
  END IF;
  -- Iniciar y concluir un grupo es sólo del sistema, por fecha (P124): ningún perfil lo marca
  IF cambia_grupo THEN
    IF NEW.estado IS DISTINCT FROM OLD.estado AND NEW.estado IN ('en_curso', 'concluido') THEN
      IF apd.contexto('usuario_tipo') = 'sistema' THEN RETURN NEW; END IF;
      PERFORM apd.error('avance_de_sistema', 'El inicio y el cierre de los grupos los hace el sistema por fecha');
    END IF;
  END IF;
  IF apd.perfil_en('perfiles_arman_grupos') THEN RETURN NEW; END IF;
  -- Los campos del grupo se leen sólo cuando la tabla es apd.grupo
  IF cambia_grupo THEN
    IF NEW.estado IS NOT DISTINCT FROM OLD.estado OR NEW.estado <> 'cancelado' THEN
      IF apd.asigna_instructor() THEN RETURN NEW; END IF;
    END IF;
  END IF;
  PERFORM apd.error('grupos_sin_permiso', 'Los grupos los arma, cambia y cancela el área de Atención de trámites o la administración');
END $$;
COMMENT ON FUNCTION apd.grupos_solo_lectura() IS 'Sólo escriben grupos e inscripciones los perfiles de perfiles_arman_grupos; los de perfiles_asignan_instructor cambian el grupo sin cancelarlo; sólo el sistema lo inicia y lo cierra (grupos_solo_lectura, grupos_sin_permiso, avance_de_sistema).';
-- Los nombres empiezan con «aa» para correr antes que las demás reglas de cada tabla (PostgreSQL las corre por nombre)
CREATE TRIGGER grupo_aa_solo_lectura BEFORE INSERT OR UPDATE ON apd.grupo
  FOR EACH ROW EXECUTE FUNCTION apd.grupos_solo_lectura();
CREATE TRIGGER inscripcion_aa_solo_lectura BEFORE INSERT OR UPDATE ON apd.inscripcion
  FOR EACH ROW EXECUTE FUNCTION apd.grupos_solo_lectura();

-- SECURITY DEFINER (con search_path fijo): el folio sale de apd.siguiente_folio (decisión 6, 2026-10-19)
CREATE FUNCTION apd.grupo_alta() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = apd, pg_temp AS $$
DECLARE
  c apd.curso;
  anio smallint := extract(year FROM apd.hoy())::smallint;
BEGIN
  PERFORM apd.comprobar_tabla(TG_RELID, 'apd.grupo');
  SELECT * INTO c FROM apd.curso WHERE tipo_acreditacion = NEW.tipo_acreditacion AND modalidad = NEW.modalidad;
  IF NOT c.activo THEN
    PERFORM apd.error('curso_inactivo', 'Este curso no está abriendo grupos');
  END IF;
  -- El grupo propio de una organización, sólo para instituciones de gobierno: dependencias de la Ciudad, Alcaldías y
  -- dependencias federales (apd.es_gobierno). Las demás personas van a grupos combinados; no se pide oficio: el personal
  -- arma el grupo (ajustes del equipo, 25/10/2026)
  IF NEW.integracion = 'especifico'
     AND NOT apd.es_gobierno((SELECT o.tipo FROM apd.organizacion o WHERE o.id = NEW.organizacion_id)) THEN
    PERFORM apd.error('grupo_propio_sin_gobierno', 'Solo las instituciones de gobierno (dependencias de la Ciudad, Alcaldías y dependencias federales) tienen grupo propio: empresas, consultorías, particulares, instituciones educativas e independientes van a grupos combinados');
  END IF;
  -- Primero se completan los grupos abiertos (decisión de Liber del 17/12/2026): no se abre otro grupo combinado de un
  -- curso mientras uno combinado del mismo curso reciba personas y tenga lugares. El grupo propio de una institución de
  -- gobierno sí se abre. Los dos que arman a la vez se forman en fila por curso. En el entorno de pruebas, los grupos
  -- ficticios de antes de la regla se cargan como están (apd.historial_previo, herramientas/ficticios.mjs)
  IF NEW.integracion = 'combinado' AND NOT (apd.entorno() = 'pruebas' AND apd.contexto('historial_previo') = 'si') THEN
    PERFORM pg_advisory_xact_lock(hashtext('apd.grupo.combinado'), hashtext(NEW.tipo_acreditacion || '/' || NEW.modalidad));
    IF EXISTS (SELECT 1 FROM apd.grupo g
               WHERE g.tipo_acreditacion = NEW.tipo_acreditacion AND g.modalidad = NEW.modalidad AND g.integracion = 'combinado'
                 AND (g.estado = 'en_integracion' OR (g.estado = 'confirmado' AND apd.hoy() < g.fecha_inicio))
                 AND (SELECT count(*) FROM apd.inscripcion i WHERE i.grupo_id = g.id AND i.activa) < g.cupo_maximo) THEN
      PERFORM apd.error('combinado_con_lugares', (SELECT format('El grupo combinado %s de este curso todavía tiene lugares: agregue ahí a las personas. Mientras tenga lugares, solo se abre un grupo propio de una institución de gobierno', g.folio)
        FROM apd.grupo g
        WHERE g.tipo_acreditacion = NEW.tipo_acreditacion AND g.modalidad = NEW.modalidad AND g.integracion = 'combinado'
          AND (g.estado = 'en_integracion' OR (g.estado = 'confirmado' AND apd.hoy() < g.fecha_inicio))
          AND (SELECT count(*) FROM apd.inscripcion i WHERE i.grupo_id = g.id AND i.activa) < g.cupo_maximo
        ORDER BY g.folio LIMIT 1));
    END IF;
  END IF;
  -- Quien arma el grupo lo crea sin persona instructora: la asigna el área de Instructores y Capacitación
  IF NEW.instructor IS NOT NULL AND NOT apd.asigna_instructor() THEN
    PERFORM apd.error('instructor_sin_permiso', 'La persona instructora la asigna el área de Instructores y Capacitación: cree el grupo sin ella');
  END IF;
  IF NEW.estado <> 'en_integracion' THEN
    PERFORM apd.error('alta_fuera_de_integracion', 'Un grupo nuevo se crea sin confirmar («En integración»)');
  END IF;
  NEW.cupo_minimo := c.cupo_minimo;
  NEW.cupo_maximo := c.cupo_maximo;
  -- La hora del examen de un grupo sólo se cambia después, como ajuste de un caso con motivo; al crearlo, la general
  NEW.examen_hora := NULL;
  NEW.curso_lugar := NULL;
  NEW.hora_salida := NULL;
  NEW.examen_lugar := NULL;
  -- Las reglas del curso quedan con el grupo (configuración, 13/12/2026): si el curso cambia después, el grupo creado
  -- conserva las suyas, como piden los lineamientos (arts. 8 y 37: el cambio no afecta lo ya notificado). Se copian antes
  -- de comprobar las fechas, que usan la duración del grupo
  NEW.dias_duracion := c.dias_duracion;
  NEW.dias_minimos_asistencia := c.dias_minimos_asistencia;
  NEW.calificacion_minima := c.calificacion_minima;
  PERFORM apd.comprobar_inicio_grupo(NEW.fecha_inicio);
  PERFORM apd.comprobar_fechas_grupo(NEW);
  -- Todos los cursos son en la sede única (Vivero Nezahualcóyotl, decisión 2026-10-16), salvo que se indique otra
  NEW.sede := coalesce(nullif(trim(NEW.sede), ''), apd.parametro_texto('sede'));
  NEW.folio := 'APD-G-' || anio || '-' || apd.con_ceros(apd.siguiente_folio('G', anio), 3);
  NEW.creado_en := apd.ahora();
  NEW.estado_desde := NEW.creado_en;
  RETURN NEW;
END $$;
CREATE TRIGGER grupo_alta BEFORE INSERT ON apd.grupo
  FOR EACH ROW EXECUTE FUNCTION apd.grupo_alta();

CREATE FUNCTION apd.grupo_cambio() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  permitidas text[];
  inscritos  integer;
  pendientes text;
  encimadas  text;
BEGIN
  IF (NEW.folio, NEW.tipo_acreditacion, NEW.modalidad, NEW.integracion, NEW.organizacion_id, NEW.cupo_minimo,
      NEW.dias_duracion, NEW.dias_minimos_asistencia, NEW.calificacion_minima, NEW.creado_en)
     IS DISTINCT FROM
     (OLD.folio, OLD.tipo_acreditacion, OLD.modalidad, OLD.integracion, OLD.organizacion_id, OLD.cupo_minimo,
      OLD.dias_duracion, OLD.dias_minimos_asistencia, OLD.calificacion_minima, OLD.creado_en) THEN
    PERFORM apd.error('campo_inmutable', 'El curso, el tipo de grupo (específico o combinado), el cupo mínimo y las reglas del curso (duración, asistencia y calificación mínimas) no cambian después de crearlo');
  END IF;
  -- Ajustes de un caso (configuración, bloque 4; decisión de Liber del 13/12/2026). El cupo máximo de este grupo: sólo en
  -- integración, con motivo, por el área de Instructores y Capacitación o la administración, entre el cupo mínimo (o las
  -- personas ya inscritas) y el máximo del curso más cupo_ajuste_maximo. El curso no cambia: los demás grupos siguen igual.
  IF NEW.cupo_maximo IS DISTINCT FROM OLD.cupo_maximo THEN
    IF NOT apd.asigna_instructor() THEN
      PERFORM apd.error('ajuste_sin_permiso', 'El cupo de un grupo lo ajusta el área de Instructores y Capacitación o la administración');
    END IF;
    IF OLD.estado <> 'en_integracion' THEN
      PERFORM apd.error('cupo_fuera_de_integracion', 'El cupo solo se ajusta mientras el grupo está en integración');
    END IF;
    IF trim(apd.contexto('motivo')) = '' THEN
      PERFORM apd.error('ajuste_sin_motivo', 'Indique el motivo del ajuste');
    END IF;
    SELECT count(*) INTO inscritos FROM apd.inscripcion WHERE grupo_id = NEW.id AND activa;
    IF NEW.cupo_maximo < greatest(NEW.cupo_minimo, inscritos)
       OR NEW.cupo_maximo > (SELECT c.cupo_maximo FROM apd.curso c WHERE c.tipo_acreditacion = NEW.tipo_acreditacion AND c.modalidad = NEW.modalidad)
                            + apd.parametro_texto('cupo_ajuste_maximo')::integer THEN
      PERFORM apd.error('cupo_fuera_de_rango', format('El cupo de este grupo va de %s a %s personas', greatest(NEW.cupo_minimo, inscritos),
        (SELECT c.cupo_maximo FROM apd.curso c WHERE c.tipo_acreditacion = NEW.tipo_acreditacion AND c.modalidad = NEW.modalidad)
        + apd.parametro_texto('cupo_ajuste_maximo')::integer));
    END IF;
    PERFORM apd.registrar('cambio_cupo', 'grupo', NEW.id::text,
      format('cupo máximo %s → %s · Motivo: %s', OLD.cupo_maximo, NEW.cupo_maximo, apd.contexto('motivo')));
  END IF;
  -- La hora del examen de este grupo (vacía: la general, parámetro examen_hora): con motivo, hasta concluir el grupo, dentro
  -- del horario del curso
  IF NEW.examen_hora IS DISTINCT FROM OLD.examen_hora THEN
    IF NOT apd.asigna_instructor() THEN
      PERFORM apd.error('ajuste_sin_permiso', 'La hora del examen de un grupo la cambia el área de Instructores y Capacitación o la administración');
    END IF;
    IF OLD.estado IN ('concluido', 'cancelado') THEN
      PERFORM apd.error('grupo_cerrado', 'La hora del examen no cambia en un grupo concluido o cancelado');
    END IF;
    IF trim(apd.contexto('motivo')) = '' THEN
      PERFORM apd.error('ajuste_sin_motivo', 'Indique el motivo del ajuste');
    END IF;
    IF NEW.examen_hora IS NOT NULL AND (NEW.examen_hora < apd.parametro_texto('curso_hora_entrada')::time
       OR NEW.examen_hora >= apd.parametro_texto('curso_hora_salida')::time) THEN
      PERFORM apd.error('hora_examen_fuera_de_horario', format('La hora del examen va de las %s a antes de las %s',
        apd.parametro_texto('curso_hora_entrada'), apd.parametro_texto('curso_hora_salida')));
    END IF;
    PERFORM apd.registrar('cambio_hora_examen', 'grupo', NEW.id::text,
      format('hora del examen %s → %s · Motivo: %s', coalesce(to_char(OLD.examen_hora, 'HH24:MI'), 'la general'),
        coalesce(to_char(NEW.examen_hora, 'HH24:MI'), 'la general'), apd.contexto('motivo')));
  END IF;
  IF OLD.estado IN ('en_curso', 'concluido', 'cancelado')
     AND (NEW.sede, NEW.fecha_inicio, NEW.hora_entrada) IS DISTINCT FROM (OLD.sede, OLD.fecha_inicio, OLD.hora_entrada) THEN
    PERFORM apd.error('grupo_cerrado', 'La sede, la fecha y la hora de entrada no cambian una vez iniciado el curso');
  END IF;
  -- El instructor puede variar, también durante el curso (corrección R26); cada día queda quién capturó
  -- la asistencia. Sólo no cambia con el grupo concluido o cancelado.
  IF NEW.instructor IS DISTINCT FROM OLD.instructor THEN
    -- Lo asigna o lo cambia sólo el área de Instructores y Capacitación (o la Dirección), también durante el curso
    -- (ajustes del equipo, 25/10/2026)
    IF NOT apd.asigna_instructor() THEN
      PERFORM apd.error('instructor_sin_permiso', 'La persona instructora la asigna o la cambia el área de Instructores y Capacitación');
    END IF;
    IF OLD.estado IN ('concluido', 'cancelado') THEN
      PERFORM apd.error('grupo_cerrado', 'El instructor no cambia en un grupo concluido o cancelado');
    END IF;
    IF NEW.instructor IS NULL AND OLD.estado <> 'en_integracion' THEN
      PERFORM apd.error('sin_instructor', 'Un grupo confirmado siempre tiene instructor');
    END IF;
    PERFORM apd.registrar('cambio_instructor', 'grupo', NEW.id::text,
      format('%s → %s', coalesce(OLD.instructor, 'sin instructor'), coalesce(NEW.instructor, 'sin instructor')));
  END IF;
  -- Primer día, hora de entrada y sede: con el tope de un año, y cada cambio en la bitácora con lo que había (E2-04)
  IF NEW.fecha_inicio IS DISTINCT FROM OLD.fecha_inicio THEN
    -- El área de Instructores y Capacitación (o la administración) mueve la semana que eligió quien armó el grupo, con motivo
    -- (decisión de Liber del 22/12/2026): el examen es el último día del curso, así que mover su fecha es mover la semana
    IF OLD.fecha_inicio IS NOT NULL AND OLD.estado = 'en_integracion' AND apd.asigna_instructor()
       AND trim(coalesce(apd.contexto('motivo'), '')) = '' THEN
      PERFORM apd.error('ajuste_sin_motivo', 'Indique el motivo del cambio de semana');
    END IF;
    PERFORM apd.comprobar_inicio_grupo(NEW.fecha_inicio);
  END IF;
  -- Al mover la semana, nadie del grupo queda con otro curso en esas fechas (auditoría 2026-12-29, C7-06)
  IF NEW.fecha_inicio IS DISTINCT FROM OLD.fecha_inicio AND NEW.fecha_inicio IS NOT NULL AND NEW.estado IN ('en_integracion', 'confirmado') THEN
    PERFORM 1 FROM apd.solicitante WHERE id IN (SELECT s.solicitante_id FROM apd.inscripcion i JOIN apd.solicitud s ON s.id = i.solicitud_id
      WHERE i.grupo_id = NEW.id AND i.activa) ORDER BY id FOR NO KEY UPDATE;
    SELECT string_agg(format('%s ya tiene el grupo %s', x.folio, x.otro), '; ' ORDER BY x.folio) INTO encimadas FROM (
      SELECT s.folio, apd.curso_encimado(s.solicitante_id, NEW.id, NEW.fecha_inicio, NEW.dias_duracion) AS otro
        FROM apd.inscripcion i JOIN apd.solicitud s ON s.id = i.solicitud_id
       WHERE i.grupo_id = NEW.id AND i.activa) x
     WHERE x.otro IS NOT NULL;
    IF encimadas IS NOT NULL THEN
      PERFORM apd.error('persona_en_otro_curso', format('En esas fechas hay personas con otro curso (%s): elija otra semana', encimadas));
    END IF;
  END IF;
  -- Fines de semana, grupos al mismo tiempo y horario (sesión del 23/10/2026): al fijar o cambiar la fecha o la hora
  IF (NEW.fecha_inicio, NEW.hora_entrada) IS DISTINCT FROM (OLD.fecha_inicio, OLD.hora_entrada)
     AND NEW.estado IN ('en_integracion', 'confirmado') THEN
    PERFORM apd.comprobar_fechas_grupo(NEW);
  END IF;
  IF (NEW.fecha_inicio, NEW.hora_entrada, NEW.sede) IS DISTINCT FROM (OLD.fecha_inicio, OLD.hora_entrada, OLD.sede) THEN
    PERFORM apd.registrar('cambio_programacion', 'grupo', NEW.id::text, concat_ws('; ',
      CASE WHEN NEW.fecha_inicio IS DISTINCT FROM OLD.fecha_inicio THEN format('primer día %s → %s',
        coalesce(to_char(OLD.fecha_inicio, 'DD/MM/YYYY'), 'sin fecha'), coalesce(to_char(NEW.fecha_inicio, 'DD/MM/YYYY'), 'sin fecha')) END,
      CASE WHEN NEW.hora_entrada IS DISTINCT FROM OLD.hora_entrada THEN format('hora %s → %s',
        coalesce(to_char(OLD.hora_entrada, 'HH24:MI'), 'sin hora'), coalesce(to_char(NEW.hora_entrada, 'HH24:MI'), 'sin hora')) END,
      CASE WHEN NEW.sede IS DISTINCT FROM OLD.sede THEN format('sede %s → %s', coalesce(OLD.sede, 'sin sede'), coalesce(NEW.sede, 'sin sede')) END,
      CASE WHEN NEW.fecha_inicio IS DISTINCT FROM OLD.fecha_inicio AND apd.asigna_instructor() AND trim(coalesce(apd.contexto('motivo'), '')) <> ''
        THEN format('Motivo: %s', apd.contexto('motivo')) END));
  END IF;
  NEW.estado_desde := OLD.estado_desde;
  NEW.curso_lugar := OLD.curso_lugar;
  NEW.hora_salida := OLD.hora_salida;
  NEW.examen_lugar := OLD.examen_lugar;
  IF NEW.estado = OLD.estado THEN RETURN NEW; END IF;

  permitidas := CASE OLD.estado
    WHEN 'en_integracion' THEN ARRAY['confirmado', 'cancelado']
    WHEN 'confirmado'     THEN ARRAY['en_curso', 'en_integracion', 'cancelado']
    WHEN 'en_curso'       THEN ARRAY['concluido', 'cancelado']
    ELSE ARRAY[]::text[]
  END;
  IF NOT NEW.estado = ANY (permitidas) THEN
    PERFORM apd.error('transicion_invalida', format('Este cambio no está permitido: un grupo «%s» no puede pasar a «%s»', apd.nombre_estado(OLD.estado), apd.nombre_estado(NEW.estado)));
  END IF;

  -- Confirmar el grupo es del área de Instructores y Capacitación (o de la Dirección): cotejo ya no confirma (ajustes del
  -- equipo, 25/10/2026). Que una baja lo regrese a integración lo hace la base, con quien da la baja.
  IF NEW.estado = 'confirmado' AND OLD.estado = 'en_integracion' AND NOT apd.asigna_instructor() THEN
    PERFORM apd.error('confirmacion_sin_permiso', 'El grupo lo confirma el área de Instructores y Capacitación');
  END IF;

  SELECT count(*) INTO inscritos FROM apd.inscripcion WHERE grupo_id = NEW.id AND activa;

  -- Para confirmar: primer día, hora de entrada (P91) e instructor; la sede es la única (decisión 2026-10-16)
  IF NEW.estado = 'confirmado' AND (NEW.fecha_inicio IS NULL OR NEW.hora_entrada IS NULL OR NEW.instructor IS NULL) THEN
    PERFORM apd.error('datos_para_confirmar', 'Para confirmar el grupo indique el primer día, la hora de entrada y el instructor');
  END IF;
  -- Anticipación (decisión 2026-10-17, Liber): el curso empieza al menos dias_anticipacion_grupo días después de confirmar,
  -- para que la persona se entere y se organice
  IF NEW.estado = 'confirmado' AND OLD.estado = 'en_integracion'
     AND NEW.fecha_inicio < apd.hoy() + apd.parametro_texto('dias_anticipacion_grupo')::integer THEN
    PERFORM apd.error('anticipacion', format('El curso debe empezar al menos %s días después de confirmar el grupo',
      apd.parametro_texto('dias_anticipacion_grupo')));
  END IF;
  IF NEW.estado IN ('confirmado', 'en_curso') AND inscritos < NEW.cupo_minimo THEN
    PERFORM apd.error('cupo_minimo', format('El grupo tiene %s personas y necesita al menos %s', inscritos, NEW.cupo_minimo));
  END IF;
  IF NEW.estado = 'en_curso' AND apd.hoy() < NEW.fecha_inicio THEN
    PERFORM apd.error('antes_de_inicio', 'El curso inicia el ' || to_char(NEW.fecha_inicio, 'DD/MM/YYYY'));
  END IF;
  IF NEW.estado = 'concluido' THEN
    -- Al concluir, nadie queda sin resultado: o tiene examen, o se le marca sin derecho a examen.
    SELECT string_agg(s.folio, ', ') INTO pendientes
      FROM apd.inscripcion i
      JOIN apd.solicitud s ON s.id = i.solicitud_id
     WHERE i.grupo_id = NEW.id AND i.activa
       AND NOT EXISTS (SELECT 1 FROM apd.examen e WHERE e.inscripcion_id = i.id)
       AND (SELECT count(*) FROM apd.asistencia a WHERE a.inscripcion_id = i.id AND a.asistio) >= NEW.dias_minimos_asistencia;
    IF pendientes IS NOT NULL THEN
      PERFORM apd.error('faltan_calificaciones', 'Falta capturar la calificación de: ' || pendientes);
    END IF;
  END IF;
  IF NEW.estado = 'cancelado' AND coalesce(trim(NEW.motivo_cancelacion), '') = '' THEN
    PERFORM apd.error('cancelacion_sin_motivo', 'Indique el motivo de la cancelación');
  END IF;
  -- Al terminar o cancelarse guarda el lugar y las horas que tuvo: hasta ese día valen los de «Configuración»; después, un
  -- cambio ya no altera sus documentos (decisión 2026-12-29)
  IF NEW.estado IN ('concluido', 'cancelado') THEN
    NEW.curso_lugar := coalesce(nullif(trim(apd.parametro_texto('curso_lugar')), ''), NEW.sede, apd.parametro_texto('sede'));
    NEW.hora_salida := apd.parametro_texto('curso_hora_salida')::time;
    NEW.examen_lugar := coalesce(nullif(trim(apd.parametro_texto('examen_lugar')), ''), NEW.sede, apd.parametro_texto('sede'));
    NEW.examen_hora := coalesce(NEW.examen_hora, nullif(trim(apd.parametro_texto('examen_hora')), '')::time);
  END IF;
  NEW.estado_desde := apd.ahora();
  RETURN NEW;
END $$;
CREATE TRIGGER grupo_cambio BEFORE UPDATE ON apd.grupo
  FOR EACH ROW EXECUTE FUNCTION apd.grupo_cambio();

CREATE FUNCTION apd.grupo_cambio_aplicar() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r record;
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM apd.registrar('alta', 'grupo', NEW.id::text,
      format('%s · %s %s · %s · cupo %s-%s', NEW.folio, NEW.tipo_acreditacion, NEW.modalidad, NEW.integracion, NEW.cupo_minimo, NEW.cupo_maximo));
    RETURN NULL;
  END IF;
  IF NEW.estado = OLD.estado THEN RETURN NULL; END IF;
  PERFORM apd.registrar('estado', 'grupo', NEW.id::text,
    concat_ws(' · ', format('%s → %s', OLD.estado, NEW.estado), nullif(NEW.motivo_cancelacion, '')));
  IF NEW.estado = 'cancelado' THEN
    -- Las personas regresan a la bandeja con su antigüedad original (lista_para_curso_en no cambia)
    UPDATE apd.inscripcion SET activa = false, motivo_baja = 'Grupo cancelado: ' || NEW.motivo_cancelacion
     WHERE grupo_id = NEW.id AND activa;
  ELSIF NEW.estado = 'concluido' THEN
    FOR r IN SELECT i.solicitud_id FROM apd.inscripcion i
              WHERE i.grupo_id = NEW.id AND i.activa
                AND NOT EXISTS (SELECT 1 FROM apd.examen e WHERE e.inscripcion_id = i.id) LOOP
      UPDATE apd.solicitud SET estado = 'sin_derecho_examen' WHERE id = r.solicitud_id;
    END LOOP;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER grupo_cambio_aplicar AFTER INSERT OR UPDATE ON apd.grupo
  FOR EACH ROW EXECUTE FUNCTION apd.grupo_cambio_aplicar();

-- Un grupo nace completo (decisión de Liber del 22/12/2026): con su semana y con el mínimo de personas del curso. Antes se
-- creaba incompleto, apartaba una semana y sacaba de la espera a personas de un curso que no juntaba gente. Se comprueba al
-- cerrar la transacción, porque el grupo se guarda antes que sus inscripciones: o entra todo, o nada. Una baja posterior sí
-- lo puede dejar por debajo del mínimo; entonces se completa o se cancela. Exentos, sólo en pruebas, los grupos ficticios de
-- antes de la regla (apd.historial_previo)
CREATE FUNCTION apd.grupo_nace_completo() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  g apd.grupo;
  inscritos integer;
BEGIN
  IF apd.entorno() = 'pruebas' AND apd.contexto('historial_previo') = 'si' THEN RETURN NULL; END IF;
  SELECT * INTO g FROM apd.grupo WHERE id = NEW.id;
  SELECT count(*) INTO inscritos FROM apd.inscripcion WHERE grupo_id = NEW.id AND activa;
  IF inscritos < g.cupo_minimo THEN
    PERFORM apd.error('grupo_incompleto', format('Un grupo se crea con al menos %s personas y éste tendría %s: el curso sigue en espera hasta juntarlas', g.cupo_minimo, inscritos));
  END IF;
  IF g.fecha_inicio IS NULL THEN
    PERFORM apd.error('grupo_sin_semana', 'Un grupo se crea con su semana: elija cuándo es el curso');
  END IF;
  RETURN NULL;
END $$;
COMMENT ON FUNCTION apd.grupo_nace_completo() IS 'Al cerrar la transacción que crea un grupo: tiene su semana y el mínimo de personas del curso (grupo_incompleto, grupo_sin_semana).';
CREATE CONSTRAINT TRIGGER grupo_nace_completo AFTER INSERT ON apd.grupo
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION apd.grupo_nace_completo();

-- Los grupos empiezan y se cierran solos (P124; decisión de Liber del 22/12/2026): nadie los marca. La API llama a
-- apd.avanzar_grupos() cada día, al empezar el día, y puede repetirla sin efecto. Un grupo confirmado pasa a «en curso» el
-- primer día de su curso; uno en curso se cierra («concluido») cuando ya pasó su último día y cada persona tiene su
-- resultado: el examen, o la asistencia sin llegar al mínimo (sin derecho a examen). A quien ya no alcanza el mínimo ni
-- asistiendo el último día no se le pasa lista en el examen: no hace falta ese día (22/12/2026). Si falta capturar
-- algo, sigue en curso y se cierra el día que se complete.
CREATE FUNCTION apd.grupo_por_resolver(p_grupo uuid) RETURNS integer LANGUAGE sql STABLE AS $$
  SELECT count(*)::integer
    FROM apd.inscripcion i JOIN apd.grupo g ON g.id = i.grupo_id
   WHERE i.grupo_id = p_grupo AND i.activa
     AND NOT EXISTS (SELECT 1 FROM apd.examen e WHERE e.inscripcion_id = i.id)
     AND NOT (SELECT count(*) FILTER (WHERE a.dia < g.dias_duracion) = g.dias_duracion - 1
                 AND count(*) FILTER (WHERE a.asistio) + CASE WHEN bool_or(a.dia = g.dias_duracion) THEN 0 ELSE 1 END < g.dias_minimos_asistencia
                FROM apd.asistencia a WHERE a.inscripcion_id = i.id)
$$;
COMMENT ON FUNCTION apd.grupo_por_resolver(uuid) IS 'Cuántas personas del grupo no tienen resultado: ni examen, ni una asistencia que ya no llega al mínimo (con los días anteriores al examen capturados).';
CREATE FUNCTION apd.avanzar_grupos() RETURNS integer LANGUAGE plpgsql AS $$
DECLARE
  g apd.grupo;
  n integer := 0;
BEGIN
  IF apd.contexto('usuario_tipo') <> 'sistema' THEN
    PERFORM apd.error('avance_de_sistema', 'El inicio y el cierre de los grupos los hace el sistema por fecha');
  END IF;
  FOR g IN SELECT * FROM apd.grupo WHERE estado = 'confirmado' AND fecha_inicio <= apd.hoy() ORDER BY folio FOR UPDATE LOOP
    -- Un confirmado siempre tiene el mínimo: una baja que lo deja por debajo lo regresa a integración
    UPDATE apd.grupo SET estado = 'en_curso' WHERE id = g.id;
    n := n + 1;
  END LOOP;
  FOR g IN SELECT * FROM apd.grupo WHERE estado = 'en_curso' AND fecha_inicio + dias_duracion - 1 < apd.hoy() ORDER BY folio FOR UPDATE LOOP
    CONTINUE WHEN apd.grupo_por_resolver(g.id) > 0;
    UPDATE apd.grupo SET estado = 'concluido' WHERE id = g.id;
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;
COMMENT ON FUNCTION apd.avanzar_grupos() IS 'Tarea diaria del sistema (P124): inicia los grupos confirmados el primer día de su curso y cierra los terminados que ya tienen todos sus resultados. Devuelve cuántos cambió.';

-- ───────────────────────────── Inscripciones ─────────────────────────────

CREATE FUNCTION apd.inscripcion_alta() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  g apd.grupo;
  s apd.solicitud;
  inscritos integer;
  otro text;
BEGIN
  -- El grupo se bloquea mientras se cuenta: dos personas del personal no pueden pasar del cupo a la vez
  SELECT * INTO g FROM apd.grupo WHERE id = NEW.grupo_id FOR UPDATE;
  SELECT * INTO s FROM apd.solicitud WHERE id = NEW.solicitud_id FOR UPDATE;
  IF g.estado NOT IN ('en_integracion', 'confirmado') THEN
    PERFORM apd.error('grupo_cerrado', 'El grupo ya no recibe personas');
  END IF;
  -- A un grupo confirmado se agregan personas hasta el día anterior al inicio (decisión 2026-10-17, Liber)
  IF g.estado = 'confirmado' AND apd.hoy() >= g.fecha_inicio THEN
    PERFORM apd.error('grupo_por_iniciar', 'A un grupo confirmado se agregan personas hasta el día anterior al inicio del curso');
  END IF;
  IF s.estado <> 'lista_para_curso' THEN
    PERFORM apd.error('solicitud_no_lista', format('La solicitud %s no se puede agregar: solo se agregan solicitudes con el cotejo documental terminado y sin grupo', s.folio));
  END IF;
  -- El grupo se asigna con la factura ya cargada (decisión D5 de Liber, 13/12/2026)
  IF s.factura_id IS NULL THEN
    PERFORM apd.error('sin_factura_grupo', format('La solicitud %s todavía no tiene su factura: facturación la carga antes de asignarle grupo', s.folio));
  END IF;
  IF (s.tipo_acreditacion, s.modalidad) <> (g.tipo_acreditacion, g.modalidad) THEN
    PERFORM apd.error('otro_curso', format('La solicitud %s es de otro curso', s.folio));
  END IF;
  IF g.integracion = 'especifico' AND s.organizacion_id IS DISTINCT FROM g.organizacion_id THEN
    PERFORM apd.error('otra_organizacion', format('La solicitud %s no es de la organización del grupo', s.folio));
  END IF;
  SELECT count(*) INTO inscritos FROM apd.inscripcion WHERE grupo_id = g.id AND activa;
  IF inscritos >= g.cupo_maximo THEN
    PERFORM apd.error('cupo_maximo', format('El grupo está lleno: %s de %s', inscritos, g.cupo_maximo));
  END IF;
  -- Nadie va a dos cursos a la vez (auditoría 2026-12-29, C7-06). Se bloquea a la persona: otra inscripción suya, a la vez y
  -- en otro grupo, espera y encuentra ésta
  IF g.fecha_inicio IS NOT NULL THEN
    PERFORM 1 FROM apd.solicitante WHERE id = s.solicitante_id FOR NO KEY UPDATE;
    otro := apd.curso_encimado(s.solicitante_id, g.id, g.fecha_inicio, g.dias_duracion);
    IF otro IS NOT NULL THEN
      PERFORM apd.error('persona_en_otro_curso', format('La persona de la solicitud %s ya tiene otro curso en esas fechas: grupo %s', s.folio, otro));
    END IF;
  END IF;
  NEW.activa := true;
  NEW.baja_en := NULL;
  NEW.motivo_baja := NULL;
  NEW.inscrita_en := apd.ahora();
  RETURN NEW;
END $$;
CREATE TRIGGER inscripcion_alta BEFORE INSERT ON apd.inscripcion
  FOR EACH ROW EXECUTE FUNCTION apd.inscripcion_alta();

CREATE FUNCTION apd.inscripcion_cambio() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- El grupo se bloquea antes de dar la baja (decisión 4, 2026-10-19; E2-02 y RI-01): una confirmación o una segunda baja
  -- simultánea espera, y la que llega después cuenta a las personas que de verdad quedan. Sin esto, el grupo quedaba
  -- confirmado por debajo del mínimo. La inscripción misma ya está bloqueada por la sentencia que la cambia, así que un
  -- examen o una asistencia que se capturan a la vez también esperan (E2-03).
  PERFORM 1 FROM apd.grupo WHERE id = NEW.grupo_id FOR UPDATE;
  IF (NEW.solicitud_id, NEW.grupo_id, NEW.inscrita_en) IS DISTINCT FROM (OLD.solicitud_id, OLD.grupo_id, OLD.inscrita_en)
     OR (NEW.activa AND NOT OLD.activa) OR (NOT OLD.activa AND NEW.motivo_baja IS DISTINCT FROM OLD.motivo_baja) THEN
    PERFORM apd.error('inscripcion_inmutable', 'La inscripción a un grupo solo se modifica para dar de baja a la persona');
  END IF;
  IF OLD.activa AND NOT NEW.activa THEN
    IF coalesce(trim(NEW.motivo_baja), '') = '' THEN
      PERFORM apd.error('baja_sin_motivo', 'Indique el motivo de la baja');
    END IF;
    IF EXISTS (SELECT 1 FROM apd.examen WHERE inscripcion_id = NEW.id) THEN
      PERFORM apd.error('baja_con_examen', 'No se da de baja a quien ya presentó examen');
    END IF;
    NEW.baja_en := apd.ahora();
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER inscripcion_cambio BEFORE UPDATE ON apd.inscripcion
  FOR EACH ROW EXECUTE FUNCTION apd.inscripcion_cambio();

CREATE FUNCTION apd.inscripcion_aplicar() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE folio_grupo text := (SELECT folio FROM apd.grupo WHERE id = NEW.grupo_id);
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE apd.solicitud SET estado = 'inscrita' WHERE id = NEW.solicitud_id;
    PERFORM apd.registrar('inscripcion', 'solicitud', NEW.solicitud_id::text, 'Grupo ' || folio_grupo);
  ELSIF OLD.activa AND NOT NEW.activa THEN
    -- Regresa a la bandeja salvo que la baja venga de cancelar la propia solicitud
    UPDATE apd.solicitud SET estado = 'lista_para_curso' WHERE id = NEW.solicitud_id AND estado = 'inscrita';
    PERFORM apd.registrar('baja', 'solicitud', NEW.solicitud_id::text, format('Grupo %s · %s', folio_grupo, NEW.motivo_baja));
    -- Un grupo confirmado que queda por debajo del mínimo regresa a integración (conserva fecha, hora e instructor
    -- como propuesta) y se vuelve a confirmar al completarse (propuesta de Claude, bloque 53)
    UPDATE apd.grupo g SET estado = 'en_integracion'
     WHERE g.id = NEW.grupo_id AND g.estado = 'confirmado'
       AND (SELECT count(*) FROM apd.inscripcion i WHERE i.grupo_id = g.id AND i.activa) < g.cupo_minimo;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER inscripcion_aplicar AFTER INSERT OR UPDATE ON apd.inscripcion
  FOR EACH ROW EXECUTE FUNCTION apd.inscripcion_aplicar();

-- ───────────────────────────── Asistencia y examen ─────────────────────────────

-- La asistencia y la calificación las registra, del personal, la persona instructora de ese grupo o la administración
-- (24/12/2026 la calificación; 26/12/2026 la asistencia)
CREATE FUNCTION apd.lleva_el_grupo(g apd.grupo) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT apd.contexto('usuario_tipo') = 'personal' AND apd.contexto('usuario') <> ''
     AND (apd.contexto('perfil') = 'administracion'
          OR (apd.contexto('perfil') = 'instructor' AND g.instructor IS NOT DISTINCT FROM apd.contexto('usuario')))
$$;
COMMENT ON FUNCTION apd.lleva_el_grupo(apd.grupo) IS 'Quien escribe es la persona instructora de ese grupo o la administración: registra su asistencia y sus calificaciones.';

CREATE FUNCTION apd.asistencia_captura() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  g apd.grupo;
  activa boolean;
  sol uuid;
BEGIN
  -- La inscripción se bloquea mientras se comprueba (decisión 4, 2026-10-19; E2-03): un examen o una baja simultáneos
  -- esperan, y esta captura ve lo que hicieron
  SELECT i.activa, i.solicitud_id INTO activa, sol FROM apd.inscripcion i WHERE i.id = NEW.inscripcion_id FOR UPDATE;
  SELECT gr.* INTO g FROM apd.inscripcion i JOIN apd.grupo gr ON gr.id = i.grupo_id WHERE i.id = NEW.inscripcion_id;
  -- La asistencia la captura, a su propio nombre, la persona instructora de ese grupo o la administración: quien capturó lo
  -- pone la base con la cuenta de la sesión (D-06; 26/12/2026)
  IF NOT apd.lleva_el_grupo(g) THEN
    PERFORM apd.error('captura_de_personal', 'La asistencia la captura la persona instructora del grupo o la administración, con su cuenta');
  END IF;
  NEW.capturada_por := apd.contexto('usuario');
  IF NOT activa THEN
    PERFORM apd.error('inscripcion_inactiva', 'La persona ya no está en el grupo');
  END IF;
  IF g.estado <> 'en_curso' THEN
    PERFORM apd.error('grupo_no_en_curso', 'La asistencia se captura mientras el curso está en marcha');
  END IF;
  IF NEW.dia > g.dias_duracion THEN
    PERFORM apd.error('dia_inexistente', format('El curso dura %s días', g.dias_duracion));
  END IF;
  IF EXISTS (SELECT 1 FROM apd.examen WHERE inscripcion_id = NEW.inscripcion_id) THEN
    PERFORM apd.error('asistencia_cerrada', 'Con el examen capturado, la asistencia ya no cambia');
  END IF;
  IF g.fecha_inicio + (NEW.dia - 1) > apd.hoy() THEN
    PERFORM apd.error('dia_futuro', 'No se captura asistencia de un día que no ha ocurrido');
  END IF;
  NEW.capturada_en := apd.ahora();
  -- Una corrección de asistencia queda en la bitácora con el valor anterior (E2-04)
  IF TG_OP = 'UPDATE' AND (NEW.asistio IS DISTINCT FROM OLD.asistio OR NEW.dia IS DISTINCT FROM OLD.dia
                           OR NEW.inscripcion_id IS DISTINCT FROM OLD.inscripcion_id) THEN
    IF (NEW.dia, NEW.inscripcion_id) IS DISTINCT FROM (OLD.dia, OLD.inscripcion_id) THEN
      PERFORM apd.error('campo_inmutable', 'El día y la persona de una asistencia no cambian');
    END IF;
    PERFORM apd.registrar('asistencia', 'solicitud', sol::text,
      format('Día %s: %s → %s (antes capturó %s)', NEW.dia, CASE WHEN OLD.asistio THEN 'asistió' ELSE 'faltó' END,
             CASE WHEN NEW.asistio THEN 'asistió' ELSE 'faltó' END, OLD.capturada_por));
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER asistencia_captura BEFORE INSERT OR UPDATE ON apd.asistencia
  FOR EACH ROW EXECUTE FUNCTION apd.asistencia_captura();

-- Deshacer el pase de lista (decisión de Liber del 22/12/2026): si quien aplica marcó «Presente» o «No llegó» a la persona
-- equivocada, el renglón del último día se borra y la persona vuelve a quedar por pasar lista. Sólo el último día, con el
-- curso en marcha y sin examen; los demás días se corrigen, no se borran. Que la persona no haya empezado su examen lo
-- comprueba el examen en línea, que además anula su código. Queda en la bitácora con lo que decía y quién lo capturó.
CREATE FUNCTION apd.asistencia_baja() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  g apd.grupo;
  sol uuid;
BEGIN
  -- Mismo bloqueo que la captura (E2-03): un examen simultáneo espera
  SELECT i.solicitud_id INTO sol FROM apd.inscripcion i WHERE i.id = OLD.inscripcion_id FOR UPDATE;
  SELECT gr.* INTO g FROM apd.inscripcion i JOIN apd.grupo gr ON gr.id = i.grupo_id WHERE i.id = OLD.inscripcion_id;
  IF NOT apd.lleva_el_grupo(g) THEN
    PERFORM apd.error('captura_de_personal', 'El pase de lista lo deshace la persona instructora del grupo o la administración, con su cuenta');
  END IF;
  IF g.estado <> 'en_curso' THEN
    PERFORM apd.error('grupo_no_en_curso', 'El pase de lista se deshace mientras el curso está en marcha');
  END IF;
  IF OLD.dia <> g.dias_duracion THEN
    PERFORM apd.error('solo_pase_de_lista', 'Solo se deshace el pase de lista del día del examen; la asistencia de otro día se corrige');
  END IF;
  IF EXISTS (SELECT 1 FROM apd.examen WHERE inscripcion_id = OLD.inscripcion_id) THEN
    PERFORM apd.error('asistencia_cerrada', 'Con el examen capturado, la asistencia ya no cambia');
  END IF;
  PERFORM apd.registrar('asistencia', 'solicitud', sol::text,
    format('Día %s: %s → sin capturar (antes capturó %s)', OLD.dia, CASE WHEN OLD.asistio THEN 'asistió' ELSE 'faltó' END, OLD.capturada_por));
  RETURN OLD;
END $$;
CREATE TRIGGER asistencia_baja BEFORE DELETE ON apd.asistencia
  FOR EACH ROW EXECUTE FUNCTION apd.asistencia_baja();

CREATE FUNCTION apd.examen_captura() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  g apd.grupo;
  activa boolean;
  asistidos integer;
BEGIN
  -- La acreditación que se renueva se bloquea antes que nada: al aprobar se emite la nueva (29/12/2026), y así una cancelación
  -- de la anterior al mismo tiempo espera, o este examen la espera a ella, sin quedar trabados (probar-concurrencia.sh, 7e y 7f)
  PERFORM 1 FROM apd.acreditacion x
    JOIN apd.solicitud s ON s.acreditacion_anterior_id = x.id JOIN apd.inscripcion i ON i.solicitud_id = s.id
   WHERE i.id = NEW.inscripcion_id FOR SHARE OF x;
  -- La inscripción se bloquea mientras se comprueba (decisión 4, 2026-10-19; E2-03 y RI-02): una baja o una corrección de
  -- asistencia simultáneas esperan, y la que llega después ve el examen
  SELECT i.activa INTO activa FROM apd.inscripcion i WHERE i.id = NEW.inscripcion_id FOR UPDATE;
  SELECT gr.* INTO g FROM apd.inscripcion i JOIN apd.grupo gr ON gr.id = i.grupo_id WHERE i.id = NEW.inscripcion_id;
  -- La calificación la registra el examen en línea o, a su propio nombre, la persona instructora de ese grupo o la
  -- administración (D-06; 24/12/2026). El origen lo pone la base según quién la registra.
  IF apd.contexto('usuario_tipo') NOT IN ('personal', 'sistema') OR apd.contexto('usuario') = '' THEN
    PERFORM apd.error('captura_de_personal', 'La calificación la captura el personal de la Secretaría con su cuenta');
  END IF;
  IF apd.contexto('usuario_tipo') = 'personal' AND NOT apd.lleva_el_grupo(g) THEN
    PERFORM apd.error('examen_sin_permiso', 'La calificación la registra el examen en línea, la persona instructora del grupo o la administración');
  END IF;
  NEW.origen := CASE apd.contexto('usuario_tipo') WHEN 'sistema' THEN 'examen_web' ELSE 'captura' END;
  NEW.capturado_por := apd.contexto('usuario');
  IF NOT activa THEN
    PERFORM apd.error('inscripcion_inactiva', 'La persona ya no está en el grupo');
  END IF;
  IF g.estado <> 'en_curso' THEN
    PERFORM apd.error('grupo_no_en_curso', 'La calificación se captura mientras el curso está en marcha');
  END IF;
  SELECT count(*) INTO asistidos FROM apd.asistencia WHERE inscripcion_id = NEW.inscripcion_id AND asistio;
  IF asistidos < g.dias_minimos_asistencia THEN
    PERFORM apd.error('sin_derecho_examen', format('Asistió %s de %s días; se necesitan %s para tener derecho a examen',
      asistidos, g.dias_duracion, g.dias_minimos_asistencia));
  END IF;
  -- El examen es el último día del curso (R36), y la asistencia de ese día se registra al
  -- pasar lista ahí, antes de dar el código (P94, decisión 2026-10-18): sin ese pase de lista no hay examen
  IF NEW.presentado_en <> g.fecha_inicio + (g.dias_duracion - 1) THEN
    PERFORM apd.error('fecha_examen', format('El examen se presenta el último día del curso (%s)', to_char(g.fecha_inicio + (g.dias_duracion - 1), 'DD/MM/YYYY')));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM apd.asistencia WHERE inscripcion_id = NEW.inscripcion_id AND dia = g.dias_duracion AND asistio) THEN
    PERFORM apd.error('sin_pase_de_lista', 'Sin el pase de lista del día del examen no hay examen: primero se registra su asistencia de ese día');
  END IF;
  NEW.capturado_en := apd.ahora();
  RETURN NEW;
END $$;
CREATE TRIGGER examen_captura BEFORE INSERT ON apd.examen
  FOR EACH ROW EXECUTE FUNCTION apd.examen_captura();

CREATE FUNCTION apd.examen_aplicar() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  sol uuid;
  minima numeric;
BEGIN
  SELECT i.solicitud_id, g.calificacion_minima INTO sol, minima
    FROM apd.inscripcion i JOIN apd.grupo g ON g.id = i.grupo_id
   WHERE i.id = NEW.inscripcion_id;
  PERFORM apd.registrar('examen', 'solicitud', sol::text, format('Calificación %s (mínima %s)', NEW.calificacion, minima));
  UPDATE apd.solicitud SET estado = CASE WHEN NEW.calificacion >= minima THEN 'aprobada' ELSE 'no_acreditada' END
   WHERE id = sol;
  PERFORM apd.emitir_al_aprobar(sol);
  RETURN NULL;
END $$;
CREATE TRIGGER examen_aplicar AFTER INSERT ON apd.examen
  FOR EACH ROW EXECUTE FUNCTION apd.examen_aplicar();

-- Recalcular la calificación (P07; auditoría C8; decisión de Liber del 20/12/2026, «Recalcular, sin escribir números»):
-- nadie del personal escribe una calificación. Si una pregunta tenía mal la respuesta correcta, se corrige la clave y el
-- examen en línea (usuario_tipo sistema, origen examen_web) recalcula con las respuestas guardadas y la vuelve a enviar,
-- con motivo, a quien todavía no tiene su acreditación emitida (desde el 29/12/2026 se emite al aprobar: en la práctica, a quien
-- no aprobó) y dentro de los dias_habiles_reabrir días hábiles siguientes a la
-- captura. Queda en «Corregir un dato» (dato calificacion, pedida_en recalculo) y el resultado se recalcula.
CREATE FUNCTION apd.examen_correccion() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE s apd.solicitud;
BEGIN
  IF (NEW.inscripcion_id, NEW.presentado_en, NEW.capturado_por, NEW.origen, NEW.capturado_en)
     IS DISTINCT FROM (OLD.inscripcion_id, OLD.presentado_en, OLD.capturado_por, OLD.origen, OLD.capturado_en) THEN
    PERFORM apd.error('campo_inmutable', 'Del examen solo se corrige la calificación');
  END IF;
  IF NEW.calificacion = OLD.calificacion THEN RETURN NEW; END IF;
  SELECT so.* INTO s FROM apd.solicitud so JOIN apd.inscripcion i ON i.solicitud_id = so.id WHERE i.id = NEW.inscripcion_id FOR UPDATE OF so;
  IF s.estado NOT IN ('aprobada', 'no_acreditada') THEN
    PERFORM apd.error('calificacion_emitida', 'La calificación ya no se corrige: la acreditación ya se emitió');
  END IF;
  IF apd.hoy() > apd.suma_dias_habiles((OLD.capturado_en AT TIME ZONE 'America/Mexico_City')::date, apd.parametro_texto('dias_habiles_reabrir')::integer) THEN
    PERFORM apd.error('calificacion_fuera_de_plazo', format('La calificación se corrige dentro de los %s días hábiles siguientes a su captura',
      apd.parametro_texto('dias_habiles_reabrir')));
  END IF;
  IF apd.contexto('usuario_tipo') <> 'sistema' OR OLD.origen <> 'examen_web' THEN
    PERFORM apd.error('calificacion_no_se_escribe', 'La calificación no se escribe a mano: la recalcula el examen en línea con las respuestas guardadas cuando se corrige la clave de una pregunta');
  END IF;
  PERFORM apd.anotar_correccion(s.solicitante_id, s.id, 'calificacion', OLD.calificacion::text, NEW.calificacion::text);
  RETURN NEW;
END $$;
CREATE TRIGGER examen_correccion BEFORE UPDATE ON apd.examen
  FOR EACH ROW EXECUTE FUNCTION apd.examen_correccion();

CREATE FUNCTION apd.examen_corregida() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  sol uuid;
  minima numeric;
BEGIN
  IF NEW.calificacion = OLD.calificacion THEN RETURN NULL; END IF;
  SELECT i.solicitud_id, g.calificacion_minima INTO sol, minima
    FROM apd.inscripcion i JOIN apd.grupo g ON g.id = i.grupo_id WHERE i.id = NEW.inscripcion_id;
  UPDATE apd.solicitud SET estado = CASE WHEN NEW.calificacion >= minima THEN 'aprobada' ELSE 'no_acreditada' END
   WHERE id = sol AND estado <> CASE WHEN NEW.calificacion >= minima THEN 'aprobada' ELSE 'no_acreditada' END;
  PERFORM apd.emitir_al_aprobar(sol);
  RETURN NULL;
END $$;
CREATE TRIGGER examen_corregida AFTER UPDATE ON apd.examen
  FOR EACH ROW EXECUTE FUNCTION apd.examen_corregida();

-- ───────────────────────────── Bandeja de demanda e indicador ─────────────────────────────
-- Decisiones (2026-10-14): alerta de prioridad a los dias_alerta_espera (31) días; en renovación, la
-- bandeja ordena por vencimiento de la acreditación anterior. El orden lo da la consulta del backend
-- (ORDER BY prioridad DESC, orden_sugerido); aquí van los datos para ordenar y filtrar.

-- ───────────────────────────── Material de estudio ─────────────────────────────
-- Decisión 2026-10-18 (Liber): los documentos para preparar el examen (la norma ambiental, la Ley Ambiental y el
-- manual de poda) los sube el personal; publicados, los ve en su cuenta quien tiene un examen por presentar. Sólo PDF. Una carga nueva del
-- mismo documento sustituye a la anterior sin borrarla y conserva si estaba publicado.
-- Del personal, sólo los perfiles del parámetro perfiles_material: Capacitación y administración (decisión de Liber del
-- 14/12/2026; revisión y cotejo ya no lo sube).

CREATE FUNCTION apd.sube_material() RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT apd.contexto('perfil') = ANY (string_to_array(replace(apd.parametro_texto('perfiles_material'), ' ', ''), ','))
$$;
COMMENT ON FUNCTION apd.sube_material() IS 'El perfil de quien escribe está en perfiles_material (capacitación o administración): sube y publica el material de estudio.';

CREATE FUNCTION apd.material_alta() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  anterior apd.material_estudio;
BEGIN
  IF apd.contexto('usuario_tipo') <> 'personal' THEN
    PERFORM apd.error('carga_de_personal', 'El material de estudio lo carga el personal de la Secretaría');
  END IF;
  IF NOT apd.sube_material() THEN
    PERFORM apd.error('material_de_capacitacion', 'El material de estudio lo suben Capacitación y administración');
  END IF;
  IF NEW.tipo_mime <> 'application/pdf' THEN
    PERFORM apd.error('formato_no_admitido', 'El material de estudio se carga en PDF');
  END IF;
  IF NEW.tamano_bytes > apd.parametro_texto('tamano_maximo_material_bytes')::integer THEN
    PERFORM apd.error('archivo_grande', format('El archivo pasa del máximo de %s MB',
      round(apd.parametro_texto('tamano_maximo_material_bytes')::numeric / 1048576, 1)));
  END IF;
  SELECT * INTO anterior FROM apd.material_estudio WHERE clave = NEW.clave AND vigente;
  IF FOUND THEN
    UPDATE apd.material_estudio SET vigente = false WHERE id = anterior.id;
    NEW.publicado := anterior.publicado;
    PERFORM apd.registrar('material_reemplazado', 'material_estudio', NEW.clave, format('%s → %s', anterior.nombre_archivo, NEW.nombre_archivo));
  ELSE
    PERFORM apd.registrar('material_agregado', 'material_estudio', NEW.clave, NEW.titulo);
  END IF;
  NEW.vigente := true;
  NEW.cargado_en := apd.ahora();
  NEW.cargado_por := apd.contexto('usuario');
  NEW.actualizado_en := NULL;
  NEW.actualizado_por := NULL;
  RETURN NEW;
END $$;
CREATE TRIGGER material_alta BEFORE INSERT ON apd.material_estudio
  FOR EACH ROW EXECUTE FUNCTION apd.material_alta();

CREATE FUNCTION apd.material_cambio() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.id, NEW.clave, NEW.archivo_clave, NEW.nombre_archivo, NEW.tipo_mime, NEW.tamano_bytes, NEW.sha256, NEW.paginas,
      NEW.cargado_en, NEW.cargado_por)
     IS DISTINCT FROM
     (OLD.id, OLD.clave, OLD.archivo_clave, OLD.nombre_archivo, OLD.tipo_mime, OLD.tamano_bytes, OLD.sha256, OLD.paginas,
      OLD.cargado_en, OLD.cargado_por) THEN
    PERFORM apd.error('documento_inmutable', 'Un archivo cargado no se modifica: se carga uno nuevo');
  END IF;
  IF NEW.vigente AND NOT OLD.vigente THEN
    PERFORM apd.error('documento_inmutable', 'Una carga sustituida no vuelve a ser la vigente');
  END IF;
  -- La sustitución (vigente → false) la hace la carga nueva; lo demás lo cambia el personal
  IF (NEW.titulo, NEW.descripcion, NEW.edicion, NEW.tipo_acreditacion, NEW.temas, NEW.orden, NEW.publicado)
     IS DISTINCT FROM
     (OLD.titulo, OLD.descripcion, OLD.edicion, OLD.tipo_acreditacion, OLD.temas, OLD.orden, OLD.publicado) THEN
    IF NOT OLD.vigente THEN
      PERFORM apd.error('documento_sustituido', 'Solo se cambia la carga vigente');
    END IF;
    IF apd.contexto('usuario_tipo') <> 'personal' THEN
      PERFORM apd.error('carga_de_personal', 'El material de estudio lo cambia el personal de la Secretaría');
    END IF;
    IF NOT apd.sube_material() THEN
      PERFORM apd.error('material_de_capacitacion', 'El material de estudio lo cambian Capacitación y administración');
    END IF;
    NEW.actualizado_en := apd.ahora();
    NEW.actualizado_por := apd.contexto('usuario');
    IF NEW.publicado IS DISTINCT FROM OLD.publicado THEN
      PERFORM apd.registrar(CASE WHEN NEW.publicado THEN 'material_publicado' ELSE 'material_oculto' END, 'material_estudio', NEW.clave, NEW.titulo);
    ELSE
      PERFORM apd.registrar('material_editado', 'material_estudio', NEW.clave, NEW.titulo);
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER material_cambio BEFORE UPDATE ON apd.material_estudio
  FOR EACH ROW EXECUTE FUNCTION apd.material_cambio();

-- Lo que se ofrece en «Material de estudio»: sólo lo publicado y vigente. No es público (decisión de Liber del 27/12/2026):
-- la API lo entrega a la persona en sesión con un trámite en espera de curso o con grupo
CREATE VIEW apd.material_publicado AS
  SELECT m.id, m.clave, m.titulo, m.descripcion, m.edicion, m.tipo_acreditacion, m.temas, m.orden,
         m.nombre_archivo, m.archivo_clave, m.tamano_bytes, m.paginas, m.cargado_en
    FROM apd.material_estudio m
   WHERE m.vigente AND m.publicado;
COMMENT ON VIEW apd.material_publicado IS 'Material de estudio publicado y vigente. Lo ve en su cuenta la persona con un trámite en espera de curso o con grupo; nunca sin sesión.';

-- ¿Es una institución de gobierno local (dependencias de la Ciudad de México y alcaldías) o federal? Sale del tipo de la
-- organización en el catálogo (apd.organizacion.tipo): no hace falta otro dato (sesión de trabajo del 23/10/2026).
CREATE FUNCTION apd.es_gobierno(p_tipo text) RETURNS boolean LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT coalesce(p_tipo IN ('dependencia_cdmx', 'alcaldia', 'dependencia_federal'), false)
$$;
COMMENT ON FUNCTION apd.es_gobierno(text) IS 'Gobierno local (dependencia_cdmx, alcaldia) o federal (dependencia_federal): las únicas adscripciones que se agrupan en bloque en la espera y que tienen grupo propio (ajustes del equipo, 25/10/2026).';

CREATE VIEW apd.bandeja_demanda AS
  SELECT s.id AS solicitud_id,
         s.folio,
         s.tipo_acreditacion,
         s.modalidad,
         concat_ws(' ', p.nombre, p.primer_apellido, p.segundo_apellido) AS nombre,
         o.id AS organizacion_id,
         coalesce(o.nombre, CASE s.adscripcion WHEN 'independiente' THEN 'Independiente' ELSE 'Sin adscripción' END) AS organizacion,
         coalesce(o.tipo, s.adscripcion, 'sin_adscripcion') AS organizacion_tipo,
         -- Sólo las instituciones de gobierno local y federal se agrupan en bloque en la espera (sesión de trabajo del
         -- 23/10/2026): las demás van una por una en el orden general. El bloque es su organización; sin bloque, NULL.
         apd.es_gobierno(o.tipo) AS es_gobierno,
         CASE WHEN apd.es_gobierno(o.tipo) THEN o.id END AS bloque,
         s.lista_para_curso_en,
         apd.hoy() - (s.lista_para_curso_en AT TIME ZONE 'America/Mexico_City')::date AS dias_espera,
         a.vence_en AS vence_anterior,
         CASE WHEN a.id IS NULL THEN NULL ELSE a.vence_en - apd.hoy() END AS dias_para_vencer,
         (apd.hoy() - (s.lista_para_curso_en AT TIME ZONE 'America/Mexico_City')::date)
           >= apd.parametro_texto('dias_alerta_espera')::integer AS prioridad,
         CASE WHEN s.modalidad = 'renovacion' THEN a.vence_en
              ELSE (s.lista_para_curso_en AT TIME ZONE 'America/Mexico_City')::date END AS orden_sugerido
    FROM apd.solicitud s
    JOIN apd.solicitante p ON p.id = s.solicitante_id
    LEFT JOIN apd.organizacion o ON o.id = s.organizacion_id
    LEFT JOIN apd.acreditacion a ON a.id = s.acreditacion_anterior_id
   WHERE s.estado = 'lista_para_curso' AND s.factura_id IS NOT NULL;
COMMENT ON VIEW apd.bandeja_demanda IS 'Personas en espera de grupo, ya con su factura (las que esperan factura están en apd.bandeja_facturacion), con días de espera, prioridad (alerta desde dias_alerta_espera), bloque (sólo gobierno local y federal) y, en renovación, días para el vencimiento.';

-- Lo que ve el perfil de facturación (decisión D5 de Liber, 13/12/2026): con el pago verificado en la cita y todavía
-- sin factura; lo más antiguo primero. La factura de gobierno puede amparar a varias personas de la misma institución.
CREATE VIEW apd.bandeja_facturacion AS
  SELECT s.id AS solicitud_id,
         s.folio,
         s.tipo_acreditacion,
         s.modalidad,
         concat_ws(' ', p.nombre, p.primer_apellido, p.segundo_apellido) AS nombre,
         s.factura_con_datos,
         s.pago_monto,
         o.id AS organizacion_id,
         coalesce(o.nombre, CASE s.adscripcion WHEN 'independiente' THEN 'Independiente' ELSE 'Sin adscripción' END) AS organizacion,
         apd.es_gobierno(o.tipo) AS es_gobierno,
         s.lista_para_curso_en AS pago_verificado_en,
         apd.hoy() - (s.lista_para_curso_en AT TIME ZONE 'America/Mexico_City')::date AS dias_por_facturar
    FROM apd.solicitud s
    JOIN apd.solicitante p ON p.id = s.solicitante_id
    LEFT JOIN apd.organizacion o ON o.id = s.organizacion_id
   WHERE s.estado = 'lista_para_curso' AND s.factura_id IS NULL;
COMMENT ON VIEW apd.bandeja_facturacion IS 'Solicitudes con el pago verificado en la cita y sin factura todavía: la bandeja del perfil de facturación (D5, 13/12/2026).';

-- Indicador permanente (decisión 2026-10-14): personas cuya acreditación venció mientras esperan grupo.
CREATE VIEW apd.vencidas_en_espera AS
  SELECT b.* FROM apd.bandeja_demanda b WHERE b.modalidad = 'renovacion' AND b.dias_para_vencer < 0;
COMMENT ON VIEW apd.vencidas_en_espera IS 'Renovaciones en espera de grupo con la acreditación anterior ya vencida: no pueden operar mientras esperan.';
