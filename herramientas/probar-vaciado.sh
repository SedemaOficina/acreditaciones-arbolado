#!/usr/bin/env bash
# PRUEBA DEL GUION DE VACIADO (db/apd/vaciar-tras-prueba.sql) sobre una copia de la base de prueba ya cargada con los
# ficticios. Comprueba lo que pide la guía del SIA: sin confirmación (o con otra palabra) no toca nada; la cuenta del
# servicio no lo puede correr; con la confirmación, como quien administra, borra la operación y conserva parámetros y
# catálogos, el disparador de la bitácora queda encendido y la constancia dice lo que borró; y después se puede volver
# a operar (los folios empiezan en 1). Decisión de Liber del 13/12/2026 (auditoría del 12/12, D1-06).
#
#   PGHOST=... PGPORT=... PGUSER=postgres herramientas/probar-vaciado.sh apd_prueba
set -euo pipefail
raiz="$(cd "$(dirname "$0")/.." && pwd)"
origen="${1:-apd_prueba}"
base="${origen}_vaciado"
guion="$raiz/db/apd/vaciar-tras-prueba.sql"
case "$base" in *prueba*) ;; *) echo "La base debe llevar «prueba» en el nombre: $base" >&2; exit 1 ;; esac
dropdb --if-exists "$base"
createdb -T "$origen" "$base"
trap 'dropdb --if-exists "$base"' EXIT

fallas=0; total=0
comprueba() { total=$((total + 1)); if [ "$1" = 0 ]; then echo "BIEN  $2"; else echo "MAL   $2"; fallas=$((fallas + 1)); fi; }
sql() { psql -X -At -v ON_ERROR_STOP=1 -d "$base" -c "$1"; }
huella() {
  sql "SELECT string_agg(format('%s=%s', table_name,
      (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM apd.%I', table_name), false, true, '')))[1]::text), ' ' ORDER BY table_name)
    FROM information_schema.tables WHERE table_schema = 'apd' AND table_type = 'BASE TABLE'"
}
antes="$(huella)"

psql -X -q -d "$base" -f "$guion" >/dev/null 2>&1 && r=1 || r=0
comprueba $([ "$r" = 0 ] && [ "$(huella)" = "$antes" ] && echo 0 || echo 1) "sin -v confirmar sale con error y no toca nada"
psql -X -q -d "$base" -v confirmar=VACIAR -f "$guion" >/dev/null 2>&1 && r=1 || r=0
comprueba $([ "$r" = 0 ] && [ "$(huella)" = "$antes" ] && echo 0 || echo 1) "con otra palabra de confirmación sale con error y no toca nada"
psql -X -q -d "$base" -U apd_api -v confirmar=VACIAR-APD -f "$guion" >/dev/null 2>&1 && r=1 || r=0
comprueba $([ "$r" = 0 ] && [ "$(huella)" = "$antes" ] && echo 0 || echo 1) "la cuenta del servicio (apd_api) no lo puede correr, ni con la confirmación"

# Una tabla que nadie clasificó detiene el guion: no se vacía a medias ni se deja algo sin avisar
sql "CREATE TABLE apd.sin_clasificar (id integer)" >/dev/null
aviso="$(psql -X -q -d "$base" -v confirmar=VACIAR-APD -f "$guion" 2>&1 || true)"
sql "DROP TABLE apd.sin_clasificar" >/dev/null
comprueba $(echo "$aviso" | grep -q 'se vacía o se conserva: sin_clasificar' && [ "$(huella)" = "$antes" ] && echo 0 || echo 1) "con una tabla sin clasificar no vacía nada y dice cuál es"

conserva="SELECT (SELECT count(*) FROM apd.parametro), (SELECT count(*) FROM apd.curso), (SELECT count(*) FROM apd.cuota), (SELECT count(*) FROM apd.reduccion_cuota),
  (SELECT count(*) FROM apd.requisito), (SELECT count(*) FROM apd.requisito_curso), (SELECT count(*) FROM apd.material_estudio),
  (SELECT count(*) FROM apd.organizacion WHERE clave IS NOT NULL), (SELECT count(*) FROM apd.carrera WHERE grupo IS NOT NULL),
  (SELECT count(*) FROM apd.migraciones), (SELECT count(*) FROM apd.bitacora WHERE entidad IN ('curso', 'cuota', 'material_estudio', 'parametro', 'reduccion_cuota', 'requisito', 'requisito_curso'))"
conservaAntes="$(sql "$conserva")"
personas="$(sql "SELECT count(*) FROM apd.solicitante")"
facturas="$(sql "SELECT count(*) FROM apd.factura")"
psql -X -q -d "$base" -v ON_ERROR_STOP=1 -v confirmar=VACIAR-APD -f "$guion" >/dev/null 2>&1 && r=0 || r=1
comprueba $r "con VACIAR-APD, como quien administra, termina sin error"
# Tabla por tabla, no una lista escrita a mano: toda tabla que no esté en «se quedan» debe quedar en 0 (auditoría del
# 29/12/2026, E2-01). Una tabla nueva se agrega aquí sólo si de verdad se conserva
seQuedan=" parametro curso cuota reduccion_cuota requisito requisito_curso material_estudio organizacion carrera catalogo_alias dia_inhabil dato_corregible migraciones bitacora vaciado "
conDatos=""
for renglon in $(huella); do
  case "$seQuedan" in *" ${renglon%=*} "*) ;; *) [ "${renglon#*=}" = 0 ] || conDatos="$conDatos $renglon" ;; esac
done
comprueba $([ -z "$conDatos" ] && echo 0 || echo 1) "la operación queda en 0, comparando todas las tablas del esquema (quedan:${conDatos:- ninguna})"
sueltas="$(sql "SELECT (SELECT count(*) FROM apd.organizacion WHERE clave IS NULL) + (SELECT count(*) FROM apd.carrera WHERE grupo IS NULL)")"
comprueba $(( sueltas == 0 ? 0 : 1 )) "del catálogo se borraron las instituciones y carreras que escribieron las personas (quedan $sueltas)"
conservaDespues="$(sql "$conserva")"
comprueba $([ "$conservaAntes" = "$conservaDespues" ] && echo 0 || echo 1) "conserva parámetros, cursos, cuotas, reducción, requisitos, material, catálogos con clave o clasificados, migraciones y su bitácora ($conservaDespues)"
huerfanos="$(sql "SELECT count(*) FROM apd.bitacora WHERE entidad NOT IN ('curso', 'cuota', 'material_estudio', 'parametro', 'reduccion_cuota', 'requisito', 'requisito_curso', 'dia_inhabil', 'organizacion', 'carrera')")"
comprueba $(( huerfanos == 0 ? 0 : 1 )) "de la bitácora se borró lo que hablaba de la operación ($huerfanos renglones quedan)"
encendido="$(sql "SELECT tgenabled FROM pg_trigger WHERE tgname = 'bitacora_inmutable'")"
comprueba $([ "$encendido" = O ] && echo 0 || echo 1) "el disparador de la bitácora queda encendido ($encendido)"
constancia="$(sql "SELECT (registros->>'solicitante')::int = $personas AND (registros->>'factura')::int = $facturas AND $facturas > 0 AND renglones_bitacora > 0 AND hecho_por = current_user FROM apd.vaciado")"
comprueba $([ "$constancia" = t ] && echo 0 || echo 1) "la constancia (apd.vaciado) dice cuántas personas, facturas y renglones de la bitácora borró y quién"
lee="$(psql -X -At -d "$base" -U apd_api -c 'SELECT count(*) FROM apd.vaciado' 2>&1 || true)"
comprueba $(echo "$lee" | grep -q 'permiso\|permission' && echo 0 || echo 1) "la cuenta del servicio no lee la constancia"
borra="$(psql -X -At -d "$base" -c "DELETE FROM apd.bitacora" 2>&1 || true)"
comprueba $(echo "$borra" | grep -q 'no se edita ni se borra' && echo 0 || echo 1) "después, la bitácora vuelve a no dejarse borrar"
# Se puede volver a operar: una cuenta y una solicitud nuevas, y el folio empieza en 1
folio="$(psql -X -q -At -v ON_ERROR_STOP=1 -d "$base" -U apd_api -c "
  INSERT INTO apd.solicitante (id, curp, nombre, primer_apellido, correo, telefono, contrasena_hash)
  VALUES ('00000000-0000-4000-a000-0000000000f1', 'XAXX991231HNEXXX09', 'Fulana', 'De Tal', 'fulana@ejemplo.local', '0000000000', 'x');
  SELECT set_config('apd.usuario_tipo', 'solicitante', true), set_config('apd.solicitante_id', '00000000-0000-4000-a000-0000000000f1', true);
  INSERT INTO apd.solicitud (solicitante_id, tipo_acreditacion, modalidad, adscripcion, nivel_estudios)
  VALUES ('00000000-0000-4000-a000-0000000000f1', 'poda', 'nueva', 'independiente', 'preparatoria') RETURNING folio" 2>&1 | tail -1)"
comprueba $(echo "$folio" | grep -qE -- '-0*1$' && echo 0 || echo 1) "después se puede volver a operar y el primer folio es el 1 ($folio)"

echo
if [ "$fallas" = 0 ]; then echo "Vaciado: $total de $total comprobaciones correctas."; else echo "Vaciado: $fallas de $total comprobaciones fallidas."; exit 1; fi
