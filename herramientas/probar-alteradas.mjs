// ¿LAS PRUEBAS NOTAN UNA REGLA CAMBIADA? Altera una regla a la vez en una copia de la base de prueba (un día de más, un peso
// de menos, una persona de más) y corre probar-reglas sobre ella: cada alteración debe hacer fallar por lo menos un caso.
// No es parte de probar-base (tarda alrededor de un minuto): se corre al cambiar una regla con una frontera.
//
// Uso: node herramientas/probar-alteradas.mjs <base>   (una base de prueba ya cargada; con PGHOST, PGPORT y PGUSER)

import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const base = process.argv[2];
if (!base || !base.includes('prueba')) {
  console.error('Uso: node herramientas/probar-alteradas.mjs <base_de_prueba>');
  process.exit(2);
}
const REGLAS = fileURLToPath(new URL('./probar-reglas.mjs', import.meta.url));

// [función, lo que dice, lo que diría, qué cambia]
const ALTERADAS = [
  ['acreditacion_alta', "NEW.vigente_desde + interval '1 year')::date", "NEW.vigente_desde + interval '1 year' + interval '1 day')::date", 'un día más de vigencia'],
  ['estado_acreditacion', 'a.vence_en + make_interval(months => meses)', 'a.vence_en + make_interval(months => meses) - 1', 'renovar: un día menos después del vencimiento'],
  ['poda_continua_desde', 'a.vence_en + tolerancia', 'a.vence_en + tolerancia + 1', 'continuidad de la poda: un día más'],
  ['poda_continua_desde', 'a.vence_en + tolerancia', 'a.vence_en + tolerancia - 1', 'continuidad de la poda: un día menos'],
  ['comprobar_elegibilidad', "anios_poda_dictaminador')::integer))::date > hoy THEN", "anios_poda_dictaminador')::integer))::date > hoy + 1 THEN", 'dictaminador: un día antes de los 2 años'],
  ['comprobar_inicio_grupo', 'make_interval(months => meses)', 'make_interval(months => meses + 1)', 'inicio del grupo: un mes más'],
  ['inscripcion_alta', 'inscritos >= g.cupo_maximo', 'inscritos > g.cupo_maximo', 'cupo: una persona más'],
  ['solicitud_cambio', ">= apd.parametro_texto('citas_por_horario')::integer", "> apd.parametro_texto('citas_por_horario')::integer", 'citas: una más por horario'],
  ['solicitud_cambio', "OLD.estado_desde AT TIME ZONE 'America/Mexico_City'", "OLD.estado_desde AT TIME ZONE 'UTC'", 'reabrir: el plazo en otra hora'],
  ['comprobar_fechas_grupo', 'coalesce(ocupados, 0) >= maximo', 'coalesce(ocupados, 0) > maximo', 'un grupo más a la vez'],
  ['pausa_vencida', '< apd.hoy()', '<= apd.hoy()', 'la pausa vence un día antes'],
  ['comprobar_factura', 'f.total < suma', 'f.total < suma - 1', 'factura de un peso menos que la cuota'],
  ['grupo_por_resolver', '< g.dias_minimos_asistencia', '<= g.dias_minimos_asistencia', 'asistencia mínima: un día más'],
  ['acreditacion_vigente', 'vigente_desde AND vence_en', 'vigente_desde AND vence_en - 1', 'no vigente en su último día'],
  ['falla_sistema_alta', 'apd.suma_dias_habiles(apd.hoy(), 1)', 'apd.suma_dias_habiles(apd.hoy(), 2)', 'falla del sistema: amplía un día más'],
  // Las del bloque 3 (29/12/2026)
  ['parametro_cambio', 'NOT BETWEEN OLD.minimo AND OLD.maximo', 'NOT BETWEEN OLD.minimo - 1 AND OLD.maximo', 'configuración: uno menos que el mínimo'],
  ['parametro_cambio', 'NOT BETWEEN OLD.minimo AND OLD.maximo', 'NOT BETWEEN OLD.minimo AND OLD.maximo + 1', 'configuración: uno más que el máximo'],
  ['solicitud_cambio', "IN ('personal', 'sistema')", "IN ('sistema')", 'el personal envía por la persona'],
  ['curso_cambio', "apd.contexto('perfil') <> 'administracion' THEN\n      PERFORM apd.error('curso_sin_permiso'", "false THEN\n      PERFORM apd.error('curso_sin_permiso'", 'cualquier perfil cambia la calificación mínima']
];

const psql = (bd, sql) => spawnSync('psql', ['-X', '-q', '-At', '-d', bd, '-v', 'ON_ERROR_STOP=1'], { input: sql, encoding: 'utf8', maxBuffer: 1 << 28 });
const corre = (bd) => new Promise((listo) => {
  const p = spawn('node', [REGLAS, bd]); let salida = '';
  // Basta el primer caso que falla: no hace falta terminar los demás
  p.stdout.on('data', (d) => { salida += d; if (/^FALLA .*\n/m.test(salida)) p.kill(); });
  p.on('close', () => listo({ falla: (salida.match(/^FALLA (.*)\n/m) || [])[1], termino: /casos correctos/.test(salida) }));
});
const cola = ALTERADAS.map((a, i) => [i, a]);
const salidas = [];
async function trabaja(n) {
  const bd = `${base}_alterada_${n}`;
  for (let sig = cola.shift(); sig; sig = cola.shift()) {
    const [i, [funcion, dice, diria, que]] = sig;
    spawnSync('dropdb', ['--if-exists', bd], { stdio: 'ignore' });
    const copia = spawnSync('createdb', ['-T', base, bd], { encoding: 'utf8' });
    if (copia.status) { salidas[i] = [false, `${que}: no se pudo copiar la base (${copia.stderr.trim()})`]; continue; }
    const definicion = psql(bd, `SELECT pg_get_functiondef(oid) FROM pg_proc WHERE proname = '${funcion}' AND pronamespace = 'apd'::regnamespace`).stdout;
    if (!definicion.includes(dice)) { salidas[i] = [false, `${que}: apd.${funcion} ya no dice «${dice}»; ponga al día esta lista`]; continue; }
    const cambio = psql(bd, definicion.replaceAll(dice, () => diria));
    if (cambio.status) { salidas[i] = [false, `${que}: ${cambio.stderr.trim().slice(0, 200)}`]; continue; }
    const { falla, termino } = await corre(bd);
    salidas[i] = [Boolean(falla), `${que} (apd.${funcion}): ${falla ? `lo nota «${falla}»` : termino ? 'ningún caso lo nota' : 'probar-reglas no terminó'}`];
  }
  spawnSync('dropdb', ['--if-exists', bd], { stdio: 'ignore' });
}
// Sin alterar nada, todo pasa: si no, no se sabría qué nota cada alteración
const sinAlterar = await corre(base);
if (sinAlterar.falla || !sinAlterar.termino) { console.error(`Antes de alterar nada, probar-reglas ya falla: ${sinAlterar.falla || 'no terminó'}`); process.exit(1); }
await Promise.all([1, 2, 3, 4].map(trabaja));
salidas.forEach(([bien, texto]) => console.log(`${bien ? 'BIEN ' : 'FALLA'} ${texto}`));
const bien = salidas.filter(([b]) => b).length;
console.log(`\n${bien} de ${salidas.length} alteraciones detectadas.`);
process.exit(bien === salidas.length ? 0 : 1);
