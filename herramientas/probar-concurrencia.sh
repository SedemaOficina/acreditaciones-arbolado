#!/usr/bin/env bash
# PRUEBAS DE CONCURRENCIA de la base apd: dos conexiones de apd_api a la vez, en READ COMMITTED (el aislamiento por
# omisión), sobre copias desechables de la base que deja probar-base.sh con los ficticios.
#
# Cierra los hallazgos E2-01 a E2-03 (auditoría r3, 19/10/2026) y RI-01 a RI-03 y RI-06 (revisión independiente):
# cada regla que consulta otra fila la bloquea (FOR UPDATE, decisión 4 del 19/10/2026), así que la segunda transacción
# espera a la primera, ve lo que hizo y, si ya no corresponde, recibe el error de su regla con su código (apd:...).
#
# Cómo se corre cada escenario: A abre su transacción, ejecuta sus sentencias y la deja abierta unos segundos; B empieza
# después, mientras A sigue abierta, y confirma al final. Después se revisa (como administración) que la base cumple la
# regla escrita y qué recibió B.
#
#   PGHOST=... PGPORT=... PGUSER=postgres bash herramientas/probar-concurrencia.sh [plantilla]
#
# <plantilla> es la base cargada por probar-base.sh (por omisión apd_prueba); no se modifica: cada escenario la copia
# (createdb -T) en <plantilla>_concurrencia y la borra al final. Lo llama probar-base.sh como uno de sus pasos.
# Variables opcionales: ESPERA_A (segundos que A sostiene su transacción, 2.5) y RETRASO_B (cuándo empieza B, 0.8).
# Sale con 1 si algún escenario falla.

set -uo pipefail
plantilla="${1:-apd_prueba}"
case "$plantilla" in
  *prueba*) ;;
  *) echo "Por seguridad, la base debe llevar «prueba» en el nombre: $plantilla" >&2; exit 2 ;;
esac
ESPERA_A="${ESPERA_A:-2.5}"
RETRASO_B="${RETRASO_B:-0.8}"
# El nombre sale de la plantilla: dos corridas sobre plantillas distintas no se pisan (auditoría del 12/12, E2-06)
caso_base="${CASO_BASE:-${plantilla}_concurrencia}"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"; dropdb --if-exists "$caso_base" >/dev/null 2>&1' EXIT
fallas=0
total=0

# Contexto que declara el backend al inicio de cada transacción (local a la transacción)
ctx() {
  echo "SELECT set_config('apd.usuario', '$1', true), set_config('apd.usuario_tipo', 'personal', true), set_config('apd.perfil', 'revision_cotejo', true),
               set_config('apd.procedencia', 'prueba-concurrencia', true), set_config('apd.ahora_simulado', '$2', true);"
}
nueva() { dropdb --if-exists "$caso_base" >/dev/null 2>&1; createdb -T "$plantilla" "$caso_base"; }
q() { psql -X -At -v ON_ERROR_STOP=1 -d "$caso_base" -c "$1"; }
# Preparación del escenario, como apd_api y con todas las reglas
prepara() {
  printf 'BEGIN;\n%s\n%s\nCOMMIT;\n' "$(ctx preparacion "$1")" "$2" \
    | psql -X -q -U apd_api -d "$caso_base" -v ON_ERROR_STOP=1 >/dev/null
}

# par <fecha> <sqlA> <sqlB>: A empieza y sostiene; B empieza RETRASO_B segundos después. Deja $tmp/A.log y $tmp/B.log
par() {
  local fecha=$1 a=$2 b=$3
  printf '\\set ON_ERROR_STOP on\n\\set VERBOSITY verbose\nBEGIN;\n%s\n%s\nSELECT pg_sleep(%s);\nCOMMIT;\n' \
    "$(ctx revisora.a "$fecha")" "$a" "$ESPERA_A" > "$tmp/A.sql"
  printf '\\set ON_ERROR_STOP on\n\\set VERBOSITY verbose\nSELECT pg_sleep(%s);\nBEGIN;\n%s\n%s\nCOMMIT;\n' \
    "$RETRASO_B" "$(ctx revisora.b "$fecha")" "$b" > "$tmp/B.sql"
  ( psql -X -q -U apd_api -d "$caso_base" -f "$tmp/A.sql" > "$tmp/A.log" 2>&1; echo "salida=$?" >> "$tmp/A.log" ) &
  local pa=$!
  ( psql -X -q -U apd_api -d "$caso_base" -f "$tmp/B.sql" > "$tmp/B.log" 2>&1; echo "salida=$?" >> "$tmp/B.log" ) &
  local pb=$!
  wait $pa $pb
}
codigo_de() { grep -o 'HINT:  apd:[a-z_]*' "$1" | head -1 | sed 's/.*apd://'; }
error_de() { grep -m1 -E 'ERROR:' "$1" | sed 's/.*ERROR: *//' | cut -c1-140; }

# verifica <nombre> <esperado de B: ok | código | código1|código2> <consulta que devuelve t si la base cumple la regla>
verifica() {
  local nombre=$1 espera=$2 regla=$3
  total=$((total + 1))
  local sa sb cb bien=1 motivo=''
  sa=$(tail -1 "$tmp/A.log"); sb=$(tail -1 "$tmp/B.log"); cb=$(codigo_de "$tmp/B.log")
  if [ "$sa" != "salida=0" ]; then bien=0; motivo="A falló: $(error_de "$tmp/A.log")"; fi
  if [ "$espera" = ok ]; then
    if [ "$sb" != "salida=0" ]; then bien=0; motivo="$motivo B esperaba terminar bien y recibió: $(error_de "$tmp/B.log") [${cb:-sin código}]"; fi
  elif ! [[ "|$espera|" == *"|$cb|"* ]] || [ -z "$cb" ]; then
    bien=0; motivo="$motivo B esperaba apd:$espera y recibió: $( [ "$sb" = salida=0 ] && echo 'ningún error' || echo "$(error_de "$tmp/B.log") [${cb:-sin código}]")"
  fi
  local r
  r=$(q "$regla" 2>&1)
  if [ "$r" != t ]; then bien=0; motivo="$motivo la base quedó contra la regla: $(q "$4" 2>&1 | tr '\n' ' ')"; fi
  if [ $bien = 1 ]; then
    echo "BIEN  $nombre · B: ${cb:+apd:}${cb:-terminó bien}"
  else
    fallas=$((fallas + 1))
    echo "FALLA $nombre"
    echo "      $motivo"
  fi
}

# ─────────────── 1 · Dos revisoras deciden a la vez la misma solicitud (APD-S-2026-00044, enviada) ───────────────
F1='2026-12-09 13:00-06'
SOL="(SELECT id FROM apd.solicitud WHERE folio = 'APD-S-2026-00044')"
ACEPTA="UPDATE apd.documento SET estado = 'aceptado', revisado_por = current_setting('apd.usuario') WHERE solicitud_id = $SOL AND vigente;"
CITA() { echo "UPDATE apd.solicitud SET cita_en = '$1' WHERE id = $SOL;"; }
VALIDA="INSERT INTO apd.revision (solicitud_id, resultado, revisor) VALUES ($SOL, 'validada', current_setting('apd.usuario'));"
OBSDOC="UPDATE apd.documento SET estado = 'con_observacion', observacion = 'La identificación está vencida.', revisado_por = current_setting('apd.usuario') WHERE solicitud_id = $SOL AND requisito = 'identificacion_oficial' AND vigente;"
OBSDOC_DOM="UPDATE apd.documento SET estado = 'con_observacion', observacion = 'El comprobante de domicilio no se lee.', revisado_por = current_setting('apd.usuario') WHERE solicitud_id = $SOL AND requisito = 'comprobante_domicilio' AND vigente;"
ACEPTA_DOM="UPDATE apd.documento SET estado = 'aceptado', observacion = '', revisado_por = current_setting('apd.usuario') WHERE solicitud_id = $SOL AND requisito = 'comprobante_domicilio' AND vigente;"
OBSREV="INSERT INTO apd.revision (solicitud_id, resultado, revisor) VALUES ($SOL, 'con_observaciones', current_setting('apd.usuario'));"
OBSREV_TXT="INSERT INTO apd.revision (solicitud_id, resultado, observacion_general, revisor) VALUES ($SOL, 'con_observaciones', 'Corrige la identificación.', current_setting('apd.usuario'));"
MOTIVO="SELECT set_config('apd.motivo', 'Revisión documental: identificación vencida', true);"
# La regla: una sola revisión en la vuelta; lo que dice la revisión es el estado de la solicitud; validada con todos sus
# documentos aceptados por quien validó y una cita abierta; con observaciones con texto o documento observado; ninguna
# cita abierta fuera de «Cita asignada»
REGLA_REV="SELECT (SELECT count(*) FROM apd.revision r WHERE r.solicitud_id = s.id) <= 1
   AND NOT EXISTS (SELECT 1 FROM apd.revision r WHERE r.solicitud_id = s.id
                    AND CASE r.resultado WHEN 'validada' THEN 'validada_en_linea' ELSE r.resultado END <> s.estado)
   AND (s.estado <> 'validada_en_linea' OR (
          NOT EXISTS (SELECT 1 FROM apd.documento d WHERE d.solicitud_id = s.id AND d.vigente
                       AND (d.estado <> 'aceptado' OR d.revisado_por IS DISTINCT FROM (SELECT r.revisor FROM apd.revision r WHERE r.solicitud_id = s.id)))
          AND (SELECT count(*) FROM apd.cita c WHERE c.solicitud_id = s.id AND c.resultado IN ('pendiente', 'en_pausa')) = 1))
   AND (s.estado <> 'con_observaciones'
        OR EXISTS (SELECT 1 FROM apd.revision r WHERE r.solicitud_id = s.id AND trim(r.observacion_general) <> '')
        OR EXISTS (SELECT 1 FROM apd.documento d WHERE d.solicitud_id = s.id AND d.vigente AND d.estado = 'con_observacion'))
   AND (s.estado = 'validada_en_linea' OR NOT EXISTS (SELECT 1 FROM apd.cita c WHERE c.solicitud_id = s.id AND c.resultado IN ('pendiente', 'en_pausa')))
  FROM apd.solicitud s WHERE s.folio = 'APD-S-2026-00044'"
MIRA_REV="SELECT 'estado=' || s.estado || ' revisiones=' || coalesce((SELECT string_agg(resultado || '/' || revisor, ',') FROM apd.revision r WHERE r.solicitud_id = s.id), '-')
   || ' docs=' || (SELECT string_agg(requisito || ':' || estado || '/' || coalesce(revisado_por, ''), ',' ORDER BY requisito) FROM apd.documento d WHERE d.solicitud_id = s.id AND d.vigente)
   || ' citas_abiertas=' || (SELECT count(*) FROM apd.cita c WHERE c.solicitud_id = s.id AND c.resultado IN ('pendiente', 'en_pausa'))
  FROM apd.solicitud s WHERE s.folio = 'APD-S-2026-00044'"

echo "== 1 · Revisión documental con dos revisoras"
nueva; par "$F1" "$ACEPTA $(CITA '2026-12-16 10:30-06') $VALIDA" "$OBSDOC $OBSREV"
verifica "1a · A valida; B observa un documento y registra observaciones" revision_ya_registrada "$REGLA_REV" "$MIRA_REV"
nueva; par "$F1" "$ACEPTA $(CITA '2026-12-16 10:30-06') $VALIDA" "$ACEPTA $(CITA '2026-12-17 12:00-06') $VALIDA"
# Desde C8-B (20/12/2026) cambiar la cita por atender antes de su día es reprogramarla: sin motivo, B queda en reprogramar_sin_motivo
verifica "1b · Las dos validan, con citas distintas (documentos → cita → revisión)" "cita_abierta|reprogramar_sin_motivo|revision_ya_registrada" "$REGLA_REV" "$MIRA_REV"
nueva; par "$F1" "$ACEPTA $(CITA '2026-12-16 10:30-06') $VALIDA" "$ACEPTA $(CITA '2026-12-16 10:30-06') $VALIDA"
verifica "1c · Las dos validan con la misma cita" revision_ya_registrada "$REGLA_REV" "$MIRA_REV"
nueva; par "$F1" "$ACEPTA $(CITA '2026-12-16 10:30-06') $VALIDA" "$VALIDA $ACEPTA $(CITA '2026-12-16 10:30-06')"
verifica "1d · B registra la revisión antes que los documentos (las dos validan)" revision_ya_registrada "$REGLA_REV" "$MIRA_REV"
nueva; par "$F1" "$ACEPTA $(CITA '2026-12-16 10:30-06') $VALIDA" "$OBSREV_TXT $OBSDOC"
verifica "1e · A valida; B, revisión primero, con observaciones" revision_ya_registrada "$REGLA_REV" "$MIRA_REV"
nueva; par "$F1" "$ACEPTA $(CITA '2026-12-16 10:30-06') $VALIDA" "$MOTIVO $OBSREV_TXT $OBSDOC"
verifica "1f · Igual que 1e, con motivo declarado" revision_ya_registrada "$REGLA_REV" "$MIRA_REV"
nueva; par "$F1" "$OBSDOC $OBSREV" "$VALIDA $ACEPTA $(CITA '2026-12-16 10:30-06')"
verifica "1g · A observa; B valida (revisión primero)" revision_ya_registrada "$REGLA_REV" "$MIRA_REV"
nueva; par "$F1" "$ACEPTA $(CITA '2026-12-16 10:30-06') $VALIDA" "$MOTIVO $OBSREV_TXT"
verifica "1h · A valida; B sólo escribe observaciones generales (con motivo)" revision_ya_registrada "$REGLA_REV" "$MIRA_REV"
# Cupo por horario (decisión de Liber del 19/12/2026): el 17/12/2026 a las 10:00 queda un lugar (caben 2). A valida
# 00044 en ese horario; B da a otra solicitud la misma hora. El candado por horario hace que B espere y vea el lugar ocupado
SOL2="(SELECT id FROM apd.solicitud WHERE estado = 'enviada' AND folio <> 'APD-S-2026-00044' ORDER BY folio LIMIT 1)"
REGLA_CUPO="SELECT count(*) <= (SELECT valor::integer FROM apd.parametro WHERE clave = 'citas_por_horario') FROM apd.cita WHERE programada_en = '2026-12-17 10:00-06' AND resultado IN ('pendiente', 'en_pausa')"
MIRA_CUPO="SELECT 'citas_abiertas_17_10h=' || count(*) FROM apd.cita WHERE programada_en = '2026-12-17 10:00-06' AND resultado IN ('pendiente', 'en_pausa')"
nueva; par "$F1" "$ACEPTA $(CITA '2026-12-17 10:00-06') $VALIDA" "UPDATE apd.solicitud SET cita_en = '2026-12-17 10:00-06' WHERE id = $SOL2;"
verifica "1j · A y B toman a la vez el último lugar de un horario (cupo por horario)" cita_horario_lleno "$REGLA_CUPO" "$MIRA_CUPO"
# Independiente RI-03: con el comprobante de domicilio observado, una lo acepta y la otra envía observaciones apoyada en ella
DOM_OBS="UPDATE apd.documento SET estado = 'con_observacion', observacion = 'El comprobante de domicilio no se lee.', revisado_por = 'preparacion' WHERE solicitud_id = $SOL AND requisito = 'comprobante_domicilio' AND vigente;"
nueva; prepara "$F1" "$DOM_OBS"; par "$F1" "$ACEPTA_DOM" "$OBSREV"
verifica "1i · A acepta el comprobante observado; B envía observaciones sin texto (RI-03)" observaciones_vacias "$REGLA_REV" "$MIRA_REV"
nueva; prepara "$F1" "$DOM_OBS"; par "$F1" "$OBSREV" "$ACEPTA_DOM"
verifica "1j · A envía observaciones apoyada en el comprobante; B lo acepta (RI-03)" revision_ya_registrada "$REGLA_REV" "$MIRA_REV"
# Independiente RI-06: dos revisiones con observaciones en la misma vuelta
nueva; par "$F1" "$OBSREV_TXT" "$OBSDOC_DOM $OBSREV"
verifica "1k · Las dos envían observaciones (RI-06)" revision_ya_registrada "$REGLA_REV" "$MIRA_REV"

# ─────────────── 2 · Grupos: cupos y bajas ───────────────
F2='2026-12-09 10:00-06'
G4="(SELECT id FROM apd.grupo WHERE folio = 'APD-G-2026-004')"
G5="(SELECT id FROM apd.grupo WHERE folio = 'APD-G-2026-005')"
S() { echo "(SELECT id FROM apd.solicitud WHERE folio = 'APD-S-2026-$1')"; }
REGLA_GRUPOS="SELECT NOT EXISTS (SELECT 1 FROM apd.grupo g WHERE (g.estado IN ('confirmado', 'en_curso')
                                  AND (SELECT count(*) FROM apd.inscripcion i WHERE i.grupo_id = g.id AND i.activa) < g.cupo_minimo)
                                  OR (SELECT count(*) FROM apd.inscripcion i WHERE i.grupo_id = g.id AND i.activa) > g.cupo_maximo)
   AND NOT EXISTS (SELECT solicitud_id FROM apd.inscripcion WHERE activa GROUP BY solicitud_id HAVING count(*) > 1)"
MIRA_GRUPOS="SELECT string_agg(g.folio || ':' || g.estado || ':' || (SELECT count(*) FROM apd.inscripcion i WHERE i.grupo_id = g.id AND i.activa) || '/' || g.cupo_minimo || '-' || g.cupo_maximo, ' ' ORDER BY g.folio) FROM apd.grupo g"
echo "== 2 · Grupos"
# Cupo máximo: un grupo de poda renovación con cupo 1 a 2 (se baja el cupo del curso sólo para crearlo) y una persona
# Los cupos de un curso los cambia la administración con motivo y fundamento (configuración, bloque 5)
CUPO2="SELECT set_config('apd.usuario_tipo', 'personal', true), set_config('apd.perfil', 'administracion', true),
         set_config('apd.motivo', 'Prueba de concurrencia', true), set_config('apd.fundamento', 'Acuerdo de prueba', true);
  UPDATE apd.curso SET cupo_minimo = 1, cupo_maximo = 2 WHERE tipo_acreditacion = 'poda' AND modalidad = 'renovacion';
  INSERT INTO apd.grupo (id, tipo_acreditacion, modalidad, integracion, fecha_inicio) VALUES ('00000000-0000-4000-d000-000000000001', 'poda', 'renovacion', 'combinado', '2027-01-13');
  UPDATE apd.curso SET cupo_minimo = 5, cupo_maximo = 25 WHERE tipo_acreditacion = 'poda' AND modalidad = 'renovacion';
  SELECT set_config('apd.perfil', 'revision_cotejo', true);
  INSERT INTO apd.inscripcion (solicitud_id, grupo_id) VALUES ($(S 00011), '00000000-0000-4000-d000-000000000001');"
GC="'00000000-0000-4000-d000-000000000001'"
nueva; prepara "$F2" "$CUPO2"
par "$F2" "INSERT INTO apd.inscripcion (solicitud_id, grupo_id) VALUES ($(S 00012), $GC);" "INSERT INTO apd.inscripcion (solicitud_id, grupo_id) VALUES ($(S 00013), $GC);"
verifica "2a · Dos inscripciones a la vez al último lugar" cupo_maximo "$REGLA_GRUPOS" "$MIRA_GRUPOS"
nueva
par "$F2" "INSERT INTO apd.inscripcion (solicitud_id, grupo_id) VALUES ($(S 00040), $G4);" "INSERT INTO apd.inscripcion (solicitud_id, grupo_id) VALUES ($(S 00040), $G5);"
verifica "2b · La misma solicitud a dos grupos a la vez" solicitud_no_lista "$REGLA_GRUPOS" "$MIRA_GRUPOS"
# Cupo mínimo: APD-G-2026-005 (por confirmar, de una institución de gobierno) tiene 5 personas; se le asigna instructor
CINCO="SELECT set_config('apd.perfil', 'capacitacion', true); UPDATE apd.grupo SET instructor = 'instructor.ficticio' WHERE id = $G5; SELECT set_config('apd.perfil', 'revision_cotejo', true);"
# Confirma el área de Instructores y Capacitación (perfil «capacitación»; ajustes del equipo, 25/10/2026)
CONFIRMA="SELECT set_config('apd.perfil', 'capacitacion', true); UPDATE apd.grupo SET estado = 'confirmado' WHERE id = $G5;"
# La primera o la segunda persona del grupo
BAJA() { echo "UPDATE apd.inscripcion SET activa = false, motivo_baja = 'Pidió otra fecha' WHERE activa AND id = (SELECT i.id FROM apd.inscripcion i JOIN apd.solicitud s ON s.id = i.solicitud_id WHERE i.grupo_id = $G5 ORDER BY s.folio OFFSET $1 - 1 LIMIT 1);"; }
nueva; prepara "$F2" "$CINCO"; par "$F2" "$CONFIRMA" "$(BAJA 1)"
verifica "2c · A confirma el grupo de 5; B da de baja a una persona (el grupo regresa a integración)" ok "$REGLA_GRUPOS" "$MIRA_GRUPOS"
nueva; prepara "$F2" "$CINCO"; par "$F2" "$(BAJA 1)" "$CONFIRMA"
verifica "2d · A da de baja a una persona; B confirma el grupo" cupo_minimo "$REGLA_GRUPOS" "$MIRA_GRUPOS"
nueva; prepara "$F2" "$CINCO INSERT INTO apd.inscripcion (solicitud_id, grupo_id) VALUES ($(S 00036), $G5); $CONFIRMA"
par "$F2" "$(BAJA 1)" "$(BAJA 2)"
verifica "2e · Dos bajas a la vez en un grupo confirmado de 6 (RI-01)" ok "$REGLA_GRUPOS" "$MIRA_GRUPOS"
# Sesión de trabajo del 23/10/2026 (P149): como máximo 2 grupos al mismo tiempo. APD-G-2026-005 ya tiene la semana del
# 26/10; dos personas crean a la vez otro grupo esa semana: sin el candado de apd.comprobar_fechas_grupo, cada una contaría
# un solo grupo y quedarían tres. La segunda es de poda renovación: otro combinado de poda nueva lo impide antes la regla
# combinado_con_lugares (17/12/2026)
# Un grupo nace con su mínimo de personas (22/12/2026): el curso baja aquí su mínimo a 1 para crearlos con quien espera
MINIMO1="SELECT set_config('apd.usuario_tipo', 'personal', true), set_config('apd.perfil', 'administracion', true),
         set_config('apd.motivo', 'Prueba de concurrencia', true), set_config('apd.fundamento', 'Acuerdo de prueba', true);
  UPDATE apd.curso SET cupo_minimo = 1 WHERE tipo_acreditacion || '_' || modalidad IN ('dictaminador_nueva', 'poda_renovacion');
  SELECT set_config('apd.perfil', 'revision_cotejo', true);"
OTRO_GRUPO() { echo "INSERT INTO apd.grupo (id, tipo_acreditacion, modalidad, integracion, fecha_inicio) VALUES ('$3', '$1', '$2', 'combinado', '2026-12-21');
  INSERT INTO apd.inscripcion (solicitud_id, grupo_id) SELECT solicitud_id, '$3' FROM apd.bandeja_demanda WHERE tipo_acreditacion = '$1' AND modalidad = '$2' ORDER BY folio LIMIT 1;"; }
REGLA_SIMULTANEOS="SELECT NOT EXISTS (SELECT 1 FROM generate_series('2026-11-26'::date, '2027-02-25'::date, interval '1 day') d
   WHERE (SELECT count(*) FROM apd.grupo g JOIN apd.curso c USING (tipo_acreditacion, modalidad)
           WHERE g.estado IN ('en_integracion', 'confirmado', 'en_curso') AND g.fecha_inicio IS NOT NULL
             AND d::date BETWEEN g.fecha_inicio AND g.fecha_inicio + c.dias_duracion - 1) > 2)"
MIRA_SIMULTANEOS="SELECT string_agg(folio || ':' || estado || ':' || coalesce(fecha_inicio::text, '-'), ' ' ORDER BY folio) FROM apd.grupo WHERE fecha_inicio >= '2026-12-14'"
nueva; prepara "$F2" "$MINIMO1"
par "$F2" "$(OTRO_GRUPO dictaminador nueva 00000000-0000-4000-d000-000000000002)" "$(OTRO_GRUPO poda renovacion 00000000-0000-4000-d000-000000000003)"
verifica "2f · Dos personas crean a la vez otro grupo en una semana que ya tiene uno (P149)" grupos_simultaneos "$REGLA_SIMULTANEOS" "$MIRA_SIMULTANEOS"

# Dos grupos distintos inscriben a la vez a la misma persona, en la misma semana (auditoría 2026-12-29, C7-06): el candado sobre la
# persona hace que B espere y encuentre el curso que A le dio
DOS="SET session_replication_role = replica;
  UPDATE apd.solicitud SET solicitante_id = (SELECT solicitante_id FROM apd.solicitud WHERE folio = 'APD-S-2026-00036') WHERE folio = 'APD-S-2026-00016';
  INSERT INTO apd.grupo (id, folio, tipo_acreditacion, modalidad, integracion, fecha_inicio, dias_duracion, dias_minimos_asistencia, calificacion_minima, cupo_minimo, cupo_maximo)
  SELECT '00000000-0000-4000-d000-000000000004', 'APD-G-2026-904', 'dictaminador', 'nueva', 'combinado', '2026-12-28', dias_duracion, dias_minimos_asistencia, calificacion_minima, cupo_minimo, cupo_maximo
    FROM apd.grupo WHERE folio = 'APD-G-2026-004';
  RESET session_replication_role;"
INSCRIBE() { echo "INSERT INTO apd.inscripcion (solicitud_id, grupo_id) SELECT s.id, g.id FROM apd.solicitud s, apd.grupo g WHERE s.folio = '$1' AND g.folio = '$2';"; }
REGLA_DOS="SELECT count(*) = 1 FROM apd.inscripcion i JOIN apd.solicitud s ON s.id = i.solicitud_id WHERE i.activa AND s.folio IN ('APD-S-2026-00036', 'APD-S-2026-00016')"
MIRA_DOS="SELECT s.folio || '/' || g.folio FROM apd.inscripcion i JOIN apd.solicitud s ON s.id = i.solicitud_id JOIN apd.grupo g ON g.id = i.grupo_id WHERE i.activa AND s.folio IN ('APD-S-2026-00036', 'APD-S-2026-00016')"
nueva; q "$DOS" >/dev/null
par "$F2" "$(INSCRIBE APD-S-2026-00036 APD-G-2026-004)" "$(INSCRIBE APD-S-2026-00016 APD-G-2026-904)"
verifica "2g · A y B dan a la vez a la misma persona dos cursos en las mismas fechas (C7-06)" persona_en_otro_curso "$REGLA_DOS" "$MIRA_DOS"

# ─────────────── 4 · Examen frente a baja y frente a corrección de asistencia (APD-S-2026-00021, grupo 003) ───────────────
# El grupo 003 va del lunes 12 al viernes 16/10 (sesión del 23/10/2026: de lunes a viernes), con los días 1 y 2 capturados
F4='2026-12-11 10:00-06'
INS="(SELECT i.id FROM apd.inscripcion i JOIN apd.solicitud s ON s.id = i.solicitud_id WHERE s.folio = 'APD-S-2026-00021' AND i.activa)"
ASISTE="SELECT set_config('apd.perfil', 'administracion', true); INSERT INTO apd.asistencia (inscripcion_id, dia, asistio, capturada_por) SELECT $INS, d, true, 'preparacion' FROM generate_series(3, 5) d; SELECT set_config('apd.perfil', 'revision_cotejo', true);"
# La calificación la registra la persona instructora del grupo o la administración (24/12/2026)
EXAMEN="SELECT set_config('apd.perfil', 'administracion', true); INSERT INTO apd.examen (inscripcion_id, presentado_en, calificacion, capturado_por) VALUES ($INS, '2026-12-11', 9.0, current_setting('apd.usuario')); SELECT set_config('apd.perfil', 'revision_cotejo', true);"
BAJA21="UPDATE apd.inscripcion SET activa = false, motivo_baja = 'Baja solicitada' WHERE id = $INS;"
FALTA="SELECT set_config('apd.perfil', 'administracion', true); UPDATE apd.asistencia SET asistio = false, capturada_por = current_setting('apd.usuario') WHERE inscripcion_id = $INS AND dia = 5; SELECT set_config('apd.perfil', 'revision_cotejo', true);"
REGLA_EXAMEN="SELECT NOT EXISTS (SELECT 1 FROM apd.examen e JOIN apd.inscripcion i ON i.id = e.inscripcion_id
                         JOIN apd.grupo g ON g.id = i.grupo_id JOIN apd.curso c ON (c.tipo_acreditacion, c.modalidad) = (g.tipo_acreditacion, g.modalidad)
                        WHERE NOT i.activa
                           OR NOT EXISTS (SELECT 1 FROM apd.asistencia a WHERE a.inscripcion_id = i.id AND a.dia = c.dias_duracion AND a.asistio)
                           OR (SELECT count(*) FROM apd.asistencia a WHERE a.inscripcion_id = i.id AND a.asistio) < c.dias_minimos_asistencia)"
MIRA_EXAMEN="SELECT 'activa=' || i.activa || ' examen=' || coalesce((SELECT calificacion::text FROM apd.examen e WHERE e.inscripcion_id = i.id), '-')
   || ' asistidos=' || (SELECT count(*) FROM apd.asistencia a WHERE a.inscripcion_id = i.id AND a.asistio) || ' solicitud=' || s.estado
  FROM apd.inscripcion i JOIN apd.solicitud s ON s.id = i.solicitud_id WHERE s.folio = 'APD-S-2026-00021' ORDER BY i.inscrita_en DESC LIMIT 1"
echo "== 4 · Examen, baja y asistencia"
nueva; prepara "$F4" "$ASISTE"; par "$F4" "$EXAMEN" "$BAJA21"
verifica "4a · A captura el examen; B da de baja a la persona" baja_con_examen "$REGLA_EXAMEN" "$MIRA_EXAMEN"
nueva; prepara "$F4" "$ASISTE"; par "$F4" "$BAJA21" "$EXAMEN"
verifica "4b · A da de baja a la persona; B captura el examen" inscripcion_inactiva "$REGLA_EXAMEN" "$MIRA_EXAMEN"
nueva; prepara "$F4" "$ASISTE"; par "$F4" "$EXAMEN" "$FALTA"
verifica "4c · A captura el examen; B corrige el día del examen a «faltó»" asistencia_cerrada "$REGLA_EXAMEN" "$MIRA_EXAMEN"
nueva; prepara "$F4" "$ASISTE"; par "$F4" "$FALTA" "$EXAMEN"
verifica "4d · A corrige el día del examen a «faltó»; B captura el examen" sin_pase_de_lista "$REGLA_EXAMEN" "$MIRA_EXAMEN"

# ─────────────── 5 · Reposición de la credencial y cancelación (P120, P140; sesión de trabajo del 23/10/2026) ───────────────
# a) La persona pide la reposición desde dos pestañas a la vez: sólo una queda abierta (candado sobre la acreditación en
#    apd.reposicion_alta; el índice reposicion_una_abierta es la última defensa)
# b) La administración cancela la acreditación mientras el personal entrega la credencial repuesta: o se entrega antes de la
#    cancelación o la reposición queda cancelada, nunca repuesta después de cancelada (candado sobre la acreditación en
#    apd.reposicion_cambio)
F5='2026-12-09 12:00-06'
K100="(SELECT id FROM apd.acreditacion WHERE numero = 'PD-2026-K100')"
PIDE="SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', (SELECT solicitante_id::text FROM apd.acreditacion WHERE id = $K100), true);
  INSERT INTO apd.reposicion (acreditacion_id, motivo, acta_archivo_clave, acta_nombre_original, acta_tipo_mime, acta_tamano_bytes, acta_sha256)
  VALUES ($K100, 'perdida', 'prueba/' || gen_random_uuid(), 'acta.pdf', 'application/pdf', 1000, repeat('f', 64));"
ACEPTADA="(SELECT acreditacion_id FROM apd.reposicion WHERE estado = 'acta_aceptada' ORDER BY solicitada_en LIMIT 1)"
CANCELA="SELECT set_config('apd.perfil', 'administracion', true);
  UPDATE apd.acreditacion SET cancelacion_motivo = 'Motivo de la prueba de concurrencia.', cancelacion_fundamento = '[Art. __, fracc. __]' WHERE id = $ACEPTADA;"
# La factura de la cuota se carga con su XML al entregar (bloque 3 de facturación, 13/12/2026)
xml_de() { node --input-type=module -e "import { cfdiFicticio } from '$(cd "$(dirname "$0")" && pwd)/cfdi-ficticio.mjs'; process.stdout.write(cfdiFicticio({ folio: '$1', rfcReceptor: '$2', nombre: '$3', total: 9999 }).replace(/'/g, \"''\"))"; }
XML_REPOS=$(xml_de 'ABCDEF01-2345-4678-9ABC-DEF012345678' 'EJEM760707AB1' 'PERSONA EJEMPLO')
REPONE="INSERT INTO apd.factura (id, xml, xml_nombre_original) VALUES ('00000000-0000-4000-f000-000000000101', '$XML_REPOS'::xml, 'factura.xml');
  UPDATE apd.reposicion SET estado = 'repuesta', factura_id = '00000000-0000-4000-f000-000000000101' WHERE estado = 'acta_aceptada';"
REGLA_REPOS="SELECT NOT EXISTS (SELECT 1 FROM apd.reposicion r GROUP BY acreditacion_id HAVING count(*) FILTER (WHERE estado IN ('solicitada', 'con_observaciones', 'acta_aceptada')) > 1)
  AND NOT EXISTS (SELECT 1 FROM apd.reposicion r JOIN apd.acreditacion a ON a.id = r.acreditacion_id
                   WHERE r.estado = 'repuesta' AND a.cancelada_en IS NOT NULL AND r.estado_desde > a.cancelada_en)
  AND NOT EXISTS (SELECT 1 FROM apd.reposicion r JOIN apd.acreditacion a ON a.id = r.acreditacion_id
                   WHERE r.estado IN ('solicitada', 'con_observaciones', 'acta_aceptada') AND a.cancelada_en IS NOT NULL)"
MIRA_REPOS="SELECT string_agg(a.numero || ':' || r.estado || ':' || coalesce(a.cancelada_en::text, 'sin cancelar'), ' ' ORDER BY a.numero) FROM apd.reposicion r JOIN apd.acreditacion a ON a.id = r.acreditacion_id"
echo "== 5 · Reposición y cancelación"
nueva; par "$F5" "$PIDE" "$PIDE"
verifica "5a · La persona pide la reposición desde dos pestañas a la vez (P140)" reposicion_en_curso "$REGLA_REPOS" "$MIRA_REPOS"
nueva; par "$F5" "$CANCELA" "$REPONE"
verifica "5b · A cancela la acreditación; B entrega la credencial repuesta (P120, P140)" ok "$REGLA_REPOS" "$MIRA_REPOS"
nueva; par "$F5" "$REPONE" "$CANCELA"
verifica "5c · A entrega la credencial repuesta; B cancela la acreditación (P120, P140)" ok "$REGLA_REPOS" "$MIRA_REPOS"


# ─────────────── 6 · Un folio fiscal en una solicitud y en una reposición a la vez (auditoría 2026-12-12, E2-01) ───────────────
# Facturación carga la factura de una solicitud y, en el Vivero, el personal carga la de una credencial repuesta con el
# mismo folio: el candado por folio (apd.folio_fiscal_repetido) hace que la segunda espere y vea la primera, en cualquier
# orden. Desde el bloque 3 de facturación las dos viven en apd.factura, con el XML que se carga
FOLIO='ABCDEF01-2345-4678-9ABC-DEF0123456CC'
XML_FOLIO=$(xml_de "$FOLIO" 'XAXX010101000' 'PUBLICO EN GENERAL')
EN_SOLICITUD="INSERT INTO apd.factura (xml, xml_nombre_original) VALUES ('$XML_FOLIO'::xml, 'factura.xml');"
EN_REPOSICION="INSERT INTO apd.factura (id, xml, xml_nombre_original) VALUES ('00000000-0000-4000-f000-000000000102', '$XML_FOLIO'::xml, 'factura.xml');
  UPDATE apd.reposicion SET estado = 'repuesta', factura_id = '00000000-0000-4000-f000-000000000102' WHERE estado = 'acta_aceptada';"
REGLA_FOLIO="SELECT (SELECT count(*) FROM apd.factura WHERE folio_fiscal = '$FOLIO') = 1
  AND NOT EXISTS (SELECT 1 FROM apd.reposicion WHERE estado = 'repuesta' AND factura_id IS NULL)"
MIRA_FOLIO="SELECT 'facturas=' || (SELECT count(*) FROM apd.factura WHERE folio_fiscal = '$FOLIO') || ' reposiciones=' || (SELECT count(*) FROM apd.reposicion r JOIN apd.factura f ON f.id = r.factura_id WHERE f.folio_fiscal = '$FOLIO')"
echo "== 6 · Folio fiscal entre solicitud y reposición"
nueva; par "$F5" "$EN_SOLICITUD" "$EN_REPOSICION"
verifica "6a · A, facturación, carga la factura; B carga la misma en la reposición (E2-01)" folio_fiscal_repetido "$REGLA_FOLIO" "$MIRA_FOLIO"
nueva; par "$F5" "$EN_REPOSICION" "$EN_SOLICITUD"
verifica "6b · A carga la factura en la reposición; B, facturación, carga la misma (E2-01)" folio_fiscal_repetido "$REGLA_FOLIO" "$MIRA_FOLIO"

# ─────────────── 7 · Cancelar una acreditación mientras se renueva (auditoría 2026-12-12, E2-03) ───────────────
# a y b) La persona inicia la renovación de PD-2025-K130 (por vencer) mientras la administración la cancela: o la renovación
#   ve la cancelación, o la cancelación cierra la renovación ya confirmada (candado sobre la acreditación en
#   apd.comprobar_elegibilidad)
# c y d) El personal emite la renovación ya aprobada mientras se cancela la anterior: la emisión ve la cancelación, o se
#   emite antes y la cancelación llega después (candado sobre la anterior en la emisión)
# e y f) Lo mismo cuando la emite la base al aprobar el examen (29/12/2026): sin quedar trabadas una con otra
K130="(SELECT id FROM apd.acreditacion WHERE numero = 'PD-2025-K130')"
RENUEVA="SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', (SELECT solicitante_id::text FROM apd.acreditacion WHERE id = $K130), true);
  INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad, acreditacion_anterior_id)
  VALUES ((SELECT solicitante_id FROM apd.acreditacion WHERE id = $K130), 'poda', 'renovacion', $K130);"
CANCELA_DE() { echo "SELECT set_config('apd.perfil', 'administracion', true);
  UPDATE apd.acreditacion SET cancelacion_motivo = 'Motivo de la prueba de concurrencia.', cancelacion_fundamento = '[Art. __, fracc. __]' WHERE id = $1;"; }
REGLA_RENUEVA="SELECT NOT EXISTS (SELECT 1 FROM apd.solicitud s JOIN apd.acreditacion a ON a.id = s.acreditacion_anterior_id
   WHERE a.cancelada_en IS NOT NULL AND s.modalidad = 'renovacion' AND s.estado NOT IN ('cancelada', 'concluida_sin_atender', 'rechazada', 'acreditada', 'no_acreditada', 'sin_derecho_examen'))"
MIRA_RENUEVA="SELECT 'K130 cancelada=' || (SELECT cancelada_en IS NOT NULL FROM apd.acreditacion WHERE id = $K130) || ' renovaciones=' || coalesce((SELECT string_agg(estado, ',') FROM apd.solicitud WHERE acreditacion_anterior_id = $K130), '-')"
APROBADA="(SELECT id FROM apd.solicitud WHERE modalidad = 'renovacion' AND estado = 'aprobada' AND tipo_acreditacion = 'dictaminador' ORDER BY folio LIMIT 1)"
ANTERIOR="(SELECT acreditacion_anterior_id FROM apd.solicitud WHERE id = $APROBADA)"
EMITE="SELECT set_config('apd.usuario', 'emision.ficticia', true);
  INSERT INTO apd.acreditacion (solicitante_id, tipo_acreditacion, solicitud_id) SELECT solicitante_id, tipo_acreditacion, id FROM apd.solicitud WHERE id = $APROBADA;"
aprueba() { q "SET session_replication_role = replica; UPDATE apd.solicitud SET estado = 'aprobada' WHERE id = (SELECT id FROM apd.solicitud WHERE modalidad = 'renovacion' AND estado = 'lista_para_curso' AND tipo_acreditacion = 'dictaminador' ORDER BY folio LIMIT 1);" >/dev/null; }
REGLA_EMITE="SELECT NOT EXISTS (SELECT 1 FROM apd.acreditacion n JOIN apd.solicitud s ON s.id = n.solicitud_id JOIN apd.acreditacion a ON a.id = s.acreditacion_anterior_id
   WHERE s.modalidad = 'renovacion' AND a.cancelada_en IS NOT NULL
     AND (SELECT min(b.fecha) FROM apd.bitacora b WHERE b.accion = 'cancelacion' AND b.entidad_id = a.id::text)
       < (SELECT min(b.fecha) FROM apd.bitacora b WHERE b.entidad = 'acreditacion' AND b.entidad_id = n.id::text))"
MIRA_EMITE="SELECT 'anterior cancelada=' || coalesce((SELECT (cancelada_en IS NOT NULL)::text FROM apd.acreditacion WHERE id = (SELECT acreditacion_anterior_id FROM apd.solicitud WHERE modalidad = 'renovacion' AND tipo_acreditacion = 'dictaminador' AND estado IN ('aprobada', 'acreditada') LIMIT 1)), '-')
   || ' emitidas=' || (SELECT count(*) FROM apd.acreditacion n JOIN apd.solicitud s ON s.id = n.solicitud_id WHERE s.modalidad = 'renovacion' AND s.tipo_acreditacion = 'dictaminador')"
echo "== 7 · Cancelar y renovar a la vez"
nueva; par "$F5" "$(CANCELA_DE "$K130")" "$RENUEVA"
verifica "7a · A cancela PD-2025-K130; B, la persona, inicia su renovación (E2-03)" renovacion_cancelada "$REGLA_RENUEVA" "$MIRA_RENUEVA"
nueva; par "$F5" "$RENUEVA" "$(CANCELA_DE "$K130")"
verifica "7b · A, la persona, inicia la renovación; B cancela PD-2025-K130 (E2-03)" ok "$REGLA_RENUEVA" "$MIRA_RENUEVA"
nueva; aprueba; par "$F5" "$(CANCELA_DE "$ANTERIOR")" "$EMITE"
verifica "7c · A cancela la anterior; B emite la renovación aprobada (E2-03)" renovacion_de_cancelada "$REGLA_EMITE" "$MIRA_EMITE"
nueva; aprueba; par "$F5" "$EMITE" "$(CANCELA_DE "$ANTERIOR")"
verifica "7d · A emite la renovación aprobada; B cancela la anterior (E2-03)" ok "$REGLA_EMITE" "$MIRA_EMITE"
# Una renovación a punto de presentar su examen: la de dictaminador en espera, puesta en un grupo en curso cuyo último día es hoy
presenta() { q "SET session_replication_role = replica;
  WITH s AS (SELECT id, tipo_acreditacion, modalidad FROM apd.solicitud WHERE modalidad = 'renovacion' AND estado = 'lista_para_curso' AND tipo_acreditacion = 'dictaminador' ORDER BY folio LIMIT 1),
  g AS (INSERT INTO apd.grupo (id, folio, tipo_acreditacion, modalidad, integracion, estado, fecha_inicio, hora_entrada, instructor, cupo_minimo, cupo_maximo, dias_duracion, dias_minimos_asistencia, calificacion_minima, sede)
        SELECT '00000000-0000-4000-a000-0000000000e7', 'APD-G-2026-997', tipo_acreditacion, modalidad, 'combinado', 'en_curso', '${F5:0:10}', '09:00', 'instructor.ficticio', 1, 25, 1, 1, 8, 'Vivero Nezahualcóyotl' FROM s RETURNING id),
  i AS (INSERT INTO apd.inscripcion (id, solicitud_id, grupo_id, activa) SELECT '00000000-0000-4000-a000-0000000000e8', s.id, g.id, true FROM s, g RETURNING id),
  a AS (INSERT INTO apd.asistencia (inscripcion_id, dia, asistio, capturada_por) SELECT id, 1, true, 'instructor.ficticio' FROM i)
  UPDATE apd.solicitud SET estado = 'inscrita' WHERE id = (SELECT id FROM s);" >/dev/null; }
EXAMINADA="(SELECT solicitud_id FROM apd.inscripcion WHERE id = '00000000-0000-4000-a000-0000000000e8')"
EXAMEN="SELECT set_config('apd.usuario', 'sistema-examen', true), set_config('apd.usuario_tipo', 'sistema', true), set_config('apd.perfil', '', true);
  INSERT INTO apd.examen (inscripcion_id, presentado_en, calificacion, capturado_por, origen) VALUES ('00000000-0000-4000-a000-0000000000e8', apd.hoy(), 9, 'sistema-examen', 'examen_web');"
nueva; presenta; par "$F5" "$(CANCELA_DE "(SELECT acreditacion_anterior_id FROM apd.solicitud WHERE id = $EXAMINADA)")" "$EXAMEN"
verifica "7e · A cancela la anterior; B envía el examen que la renueva (29/12/2026)" inscripcion_inactiva "$REGLA_EMITE" "$MIRA_EMITE"
nueva; presenta; par "$F5" "$EXAMEN" "$(CANCELA_DE "(SELECT acreditacion_anterior_id FROM apd.solicitud WHERE id = $EXAMINADA)")"
verifica "7f · A envía el examen y se emite la renovación; B cancela la anterior (29/12/2026)" ok "$REGLA_EMITE" "$MIRA_EMITE"

# ─────────────── 8 · Cargar un documento mientras la solicitud se envía (auditoría del 29/12/2026, E2-03) ───────────────
# La persona reenvía APD-S-2026-00061, ya corregida, y otra pestaña suya carga otro archivo: la carga espera y se rechaza,
# porque la solicitud ya está en revisión; o entra antes y se envía con ella. Nunca llega un documento después del envío
CORRIGE61="(SELECT id FROM apd.solicitud WHERE folio = 'APD-S-2026-00061')"
PERSONA61="SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', (SELECT solicitante_id::text FROM apd.solicitud WHERE id = $CORRIGE61), true);"
CARGA61() { echo "$PERSONA61 INSERT INTO apd.documento (solicitud_id, requisito, archivo_clave, nombre_original, tipo_mime, tamano_bytes, sha256)
  SELECT solicitud_id, requisito, 'prueba/' || gen_random_uuid(), 'x.pdf', 'application/pdf', 1000, repeat('$1', 64) FROM apd.documento
   WHERE solicitud_id = $CORRIGE61 AND vigente AND (estado = 'con_observacion' OR sha256 = repeat('a', 64));"; }
ENVIA61="$PERSONA61 UPDATE apd.solicitud SET estado = 'enviada' WHERE id = $CORRIGE61;"
REGLA_CARGA="SELECT s.estado = 'enviada' AND NOT EXISTS (SELECT 1 FROM apd.documento d WHERE d.solicitud_id = s.id AND d.vigente AND d.estado = 'con_observacion')
   AND (SELECT count(*) FROM apd.documento d WHERE d.solicitud_id = s.id AND d.sha256 = repeat('b', 64)) = NNN FROM apd.solicitud s WHERE s.folio = 'APD-S-2026-00061'"
MIRA_CARGA="SELECT s.estado || ' cargas=' || (SELECT string_agg(left(d.sha256, 1) || ':' || d.vigente, ' ') FROM apd.documento d WHERE d.solicitud_id = s.id) FROM apd.solicitud s WHERE s.folio = 'APD-S-2026-00061'"
echo "== 8 · Cargar un documento mientras la solicitud se envía"
nueva; prepara "$F1" "$(CARGA61 a)"; par "$F1" "$ENVIA61" "$(CARGA61 b)"
verifica "8a · A, la persona, reenvía; B, otra pestaña suya, carga otro archivo (29/12/2026)" carga_fuera_de_turno "${REGLA_CARGA/NNN/0}" "$MIRA_CARGA"
nueva; prepara "$F1" "$(CARGA61 a)"; par "$F1" "$(CARGA61 b)" "$ENVIA61"
verifica "8b · A carga otro archivo; B reenvía con él (29/12/2026)" ok "${REGLA_CARGA/NNN/1}" "$MIRA_CARGA"

echo
echo "$((total - fallas)) de $total escenarios de concurrencia correctos."
[ "$fallas" -eq 0 ]
