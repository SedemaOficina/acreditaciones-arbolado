// CONTRATO DE LA API · una sola fuente (docs/contrato-api.json) para docs/CONTRATO-API.md, la que se lee.
// Antes de escribir comprueba el contrato contra la base, los formularios y las pantallas: si alguna cambia y el contrato
// no, se detiene y dice qué falta.
// Uso: node herramientas/generar-contrato.mjs [--verificar]
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const lee = (ruta) => readFileSync(join(raiz, ruta), 'utf8');
const c = JSON.parse(lee('docs/contrato-api.json'));
const rutas = c.grupos.flatMap((g) => g.rutas);
const fallas = [];
const falla = (donde, que) => fallas.push(`${donde}: ${que}`);

/* ----- Lo que hay en la base, los formularios, las pantallas y los avisos ----- */
const columnas = new Map(JSON.parse(lee('db/esquema.json')).tablas.map((t) => [t.nombre, new Set(t.columnas.map((x) => x.nombre))]));
const reglas = lee('db/apd/03-apd-reglas.sql');
const sinComentarios = (sql) => sql.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '');
const reglasLimpias = sinComentarios(reglas);
const codigosBase = new Set([...reglasLimpias.matchAll(/apd\.error\(\s*'([a-z_0-9]+)'/g)].map((m) => m[1]));
const funciones = new Set([...reglasLimpias.matchAll(/CREATE FUNCTION apd\.([a-z_0-9]+)\(/g)].map((m) => m[1]));
for (const m of reglasLimpias.matchAll(/CREATE VIEW apd\.([a-z_]+)\s*(?:\(([^)]*)\))?\s*AS([\s\S]*?);/g)) columnas.set(m[1], { vista: true, has: (campo) => new RegExp(`\\b${campo}\\b`).test(m[2] || m[3]) });

// Permisos de apd_api: permiso[tabla][INSERT|UPDATE|DELETE|SELECT] = true (la tabla completa) o el conjunto de columnas
const permiso = {};
for (const m of sinComentarios(lee('db/apd/05-apd-rol-y-permisos.sql')).matchAll(/GRANT\s+([^;]+?)\s+ON\s+((?:apd\.\w+(?:,\s*)?)+)\s+TO apd_api;/g)) {
  for (const tabla of m[2].split(',').map((t) => t.trim().replace('apd.', ''))) {
    const p = permiso[tabla] || (permiso[tabla] = {});
    for (const a of m[1].matchAll(/(SELECT|INSERT|UPDATE|DELETE)\s*(?:\(([^)]*)\))?/g)) p[a[1]] = a[2] ? new Set(a[2].split(',').map((x) => x.trim())) : true;
  }
}
const parametros = new Map([...lee('db/apd/04-apd-catalogos.sql').matchAll(/\(\s*'(perfiles_[a-z_]+)',\s*'([a-z_,]+)'/g)].map((m) => [m[1], m[2].split(',')]));
const formularios = new Set(readdirSync(join(raiz, 'db/esquemas-formularios')).map((f) => f.replace('.json', '')));
const pantallas = new Set(readdirSync(join(raiz, 'sitio')).filter((f) => f.endsWith('.html')).map((f) => f.replace('.html', '')));
// Los correos que pintan las pantallas: su nombre y, si tienen varias versiones, sus casos («T2.pausa»)
const correosJs = lee('sitio/app/correos.js');
const nombresCorreo = new Map([...(correosJs.match(/NOMBRES = \{([\s\S]*?)\n  \};/) || ['', ''])[1].matchAll(/^\s+([A-Z]\d+): '([^']+)'/gm)].map((m) => [m[1], m[2]]));
const textosCorreo = new Set([...(correosJs.match(/TEXTOS = \{([\s\S]*?)\n  \};/) || ['', ''])[1].matchAll(/^\s+'?([A-Z]\d+(?:\.[a-z_]+)?)'?: \(/gm)].map((m) => m[1]));
// Lo que cada pantalla trae: qué acciones manda y qué correos enseña (sin el menú de pruebas ni los archivos comunes;
// «Buscar a una persona» usa las tarjetas de «Mis trámites» sin sus botones)
const COMUNES = new Set(['archivos-prueba', 'casos-prueba', 'correos', 'pruebas', 'pruebas.config', 'recorrido']);
const porPantalla = new Map(readdirSync(join(raiz, 'sitio')).filter((f) => f.endsWith('.html')).map((f) => {
  const guiones = [...new Set([...lee(`sitio/${f}`).matchAll(/src="app\/([a-z.-]+)\.js/g)].map((m) => m[1]))].filter((g) => !COMUNES.has(g) && !(f === 'ventanilla.html' && g === 'tramites')).map((g) => lee(`sitio/app/${g}.js`));
  const lineas = guiones.join('\n').split('\n').filter((l) => /clave: |[^a-zA-Z]correo\(/.test(l)).join('\n');
  return [f.replace('.html', ''), { acciones: new Set(guiones.flatMap((t) => [...t.matchAll(/\{[^{}]*?\btipo: '([a-z_]+)'/g)].map((m) => m[1]))), correos: new Set([...lineas.matchAll(/'([A-Z]\d+)'/g)].map((m) => m[1])) }];
}));
const accionesPrueba = new Set([...lee('sitio/app/archivos-prueba.js').matchAll(/\b[ex]\.tipo === '([a-z_]+)'|^\s+case '(acta|acta_corregida|cancelar_reposicion|deshacer_entrega|entregada|repuesta|reposicion)':/gm)].map((m) => m[1] || m[2]));

/* ----- Comprobaciones ----- */
const NUNCA = ['contrasena_hash', 'testigo_sha256', 'archivo_clave', 'acta_archivo_clave', 'sha256', 'acta_sha256', 'xml_sha256', 'intentos_fallidos', 'bloqueada_hasta', 'xml'];
const repetidos = (lista, que) => { const v = new Set(); for (const x of lista) { if (v.has(x)) falla(x, `${que} repetida`); v.add(x); } };
repetidos(rutas.map((r) => r.id), 'ruta');
repetidos(rutas.map((r) => `${r.metodo} ${r.ruta.replace(/:\w+/g, ':x')}`), 'dirección');
for (const [nombre, v] of Object.entries(c.vistas)) {
  const tabla = columnas.get(v.tabla);
  if (!tabla) { falla(nombre, `la tabla ${v.tabla} no existe`); continue; }
  for (const campo of v.campos) {
    if (!tabla.has(campo)) falla(nombre, `${v.tabla} no tiene «${campo}»`);
    if (NUNCA.includes(campo)) falla(nombre, `«${campo}» nunca sale por la API`);
  }
  if (!permiso[v.tabla] || !permiso[v.tabla].SELECT) falla(nombre, `apd_api no lee ${v.tabla}`);
  if (!rutas.some((r) => (r.lee || []).includes(nombre))) falla(nombre, 'ninguna ruta la usa');
}
const estadoDe = new Map(Object.entries(c.errores_base).flatMap(([estado, lista]) => lista.map((x) => [x, estado])));
if (estadoDe.size !== Object.values(c.errores_base).flat().length) falla('errores_base', 'hay un código con dos estados');
for (const x of codigosBase) if (!estadoDe.has(x)) falla('errores_base', `falta decir con qué estado sale «${x}»`);
for (const x of estadoDe.keys()) if (!codigosBase.has(x)) falla('errores_base', `«${x}» ya no existe en la base`);
const huecos = new Set(c.huecos.map((h) => h.id));
const pendientes = JSON.parse(lee('docs/pendientes.json'));
const idsPendientes = new Set([...pendientes.pendientes, ...pendientes.resueltos].map((p) => p.id));
for (const h of c.huecos) if (!idsPendientes.has(h.pendiente)) falla(`hueco ${h.id}`, `el pendiente ${h.pendiente} no existe`);
const clave = (a) => a.split('.')[0];
const revisaCorreo = (donde, a) => {
  if (!c.correos[clave(a)]) falla(donde, `el correo ${a} no existe`);
  else if (textosCorreo.size && nombresCorreo.has(clave(a)) && !textosCorreo.has(a)) falla(donde, `correos.js no tiene el caso ${a}`);
};
for (const r of rutas) {
  const mal = (que) => falla(r.id, que);
  if (!['GET', 'POST', 'PUT', 'DELETE'].includes(r.metodo)) mal(`método ${r.metodo}`);
  if (r.metodo === 'GET' && (r.escribe || r.vio || r.accion)) mal('un GET no cambia nada');
  if (!r.bloque) mal('falta en qué bloque se construye');
  for (const q of r.quien) if (!c.perfiles[q]) mal(`perfil ${q} desconocido`);
  for (const p of r.pantallas || []) if (!pantallas.has(p)) mal(`la pantalla ${p} no existe`);
  for (const f of r.formulario || []) if (!formularios.has(f)) mal(`el formulario ${f} no existe`);
  for (const v of r.lee || []) if (!c.vistas[v]) mal(`conjunto de campos ${v} desconocido`);
  for (const d of r.derivados || []) if (!c.derivados[d]) mal(`dato calculado ${d} desconocido`);
  for (const f of r.funciones || []) if (!funciones.has(f)) mal(`la función ${f} no existe`);
  for (const a of r.avisos || []) revisaCorreo(r.id, a);
  for (const e of r.errores || []) {
    if (!codigosBase.has(e)) mal(`el código ${e} no existe en la base`);
    else if (estadoDe.get(e) === '500') mal(`${e} es una falla del servidor, no una respuesta para la persona`);
  }
  for (const [tabla, ops] of Object.entries(r.escribe || {})) {
    if (!columnas.has(tabla)) { mal(`la tabla ${tabla} no existe`); continue; }
    for (const [op, sql] of [['alta', 'INSERT'], ['cambio', 'UPDATE'], ['baja', 'DELETE']]) {
      if (!ops[op]) continue;
      const p = (permiso[tabla] || {})[sql];
      if (!p) { mal(`apd_api no tiene ${sql} en ${tabla}`); continue; }
      for (const campo of ops[op] === true ? [] : ops[op]) {
        if (!columnas.get(tabla).has(campo)) mal(`${tabla} no tiene «${campo}»`);
        else if (p !== true && !p.has(campo)) mal(`apd_api no puede ${sql} ${tabla}.${campo}`);
      }
    }
  }
}
// Permisos: quién hace una llamada es lo que dicen sus parámetros de la base (con dos, los de cualquiera), y ningún parámetro
// de perfiles se queda sin comparar. El de solo consulta no da permiso: sus perfiles leen los grupos y no guardan nada en ellos
const PERFILES_PERSONAL = ['revision_cotejo', 'facturacion', 'capacitacion', 'instructor', 'directivo', 'administracion'];
const SOLO_LECTURA = 'perfiles_grupos_solo_lectura';
const permisosDe = (r) => [r.permiso || []].flat();
function revisaPermisos(params) {
  const f = [];
  for (const r of rutas) {
    const nombres = permisosDe(r);
    if (!nombres.length) continue;
    const faltan = nombres.filter((n) => !params.has(n));
    if (faltan.length) { f.push([r.id, `el parámetro ${faltan.join(', ')} no existe`]); continue; }
    const lista = [...new Set(nombres.flatMap((n) => params.get(n)))].sort();
    const personal = r.quien.filter((q) => PERFILES_PERSONAL.includes(q)).sort();
    if (lista.join() !== personal.join()) f.push([r.id, `${nombres.join(' y ')} dice ${lista.join(', ')} y la ruta ${personal.join(', ')}`]);
  }
  for (const n of params.keys()) if (n !== SOLO_LECTURA && !rutas.some((r) => permisosDe(r).includes(n))) f.push([n, 'ninguna ruta lo usa: agréguelo en «permiso» de las que dependen de él']);
  const deGrupos = rutas.filter((r) => r.id.startsWith('gru-'));
  const guardan = new Set(deGrupos.filter((r) => r.metodo !== 'GET').flatMap((r) => r.quien));
  const soloLeen = [...new Set(deGrupos.filter((r) => r.metodo === 'GET').flatMap((r) => r.quien))].filter((q) => !guardan.has(q)).sort();
  if (soloLeen.join() !== [...(params.get(SOLO_LECTURA) || [])].sort().join()) f.push([SOLO_LECTURA, `en las rutas de grupos solo leen: ${soloLeen.join(', ')}`]);
  return f;
}
const permisosMal = revisaPermisos(parametros);
for (const f of permisosMal) falla(...f);
// Y se prueba a sí misma: agregar o quitar un perfil en cualquier parámetro, o un parámetro nuevo, tiene que notarse
if (!permisosMal.length) for (const [n, lista] of parametros) for (const p of PERFILES_PERSONAL) {
  const otra = lista.includes(p) ? lista.filter((x) => x !== p) : lista.concat(p);
  if (!revisaPermisos(new Map(parametros).set(n, otra)).length) falla(n, `la comprobación no nota ${lista.includes(p) ? 'quitar' : 'agregar'} «${p}»`);
}
if (!revisaPermisos(new Map(parametros).set('perfiles_de_prueba', ['directivo'])).length) falla('permisos', 'la comprobación no nota un parámetro nuevo');
// Límites: toda llamada que guarda sin ser del personal dice el suyo; salir nunca se limita
const SIN_LIMITE = new Set(['cta-salir']);
for (const r of rutas) {
  if (r.limite && !c.limites[r.limite]) falla(r.id, `el límite «${r.limite}» no existe`);
  if (r.metodo !== 'GET' && !r.limite && !SIN_LIMITE.has(r.id) && r.quien.some((q) => ['publico', 'persona', 'examen'].includes(q))) falla(r.id, 'falta su límite');
}
for (const [id, l] of Object.entries(c.limites)) {
  if (!rutas.some((r) => r.limite === id)) falla(`límite ${id}`, 'ninguna ruta lo usa');
  if (!/\d/.test([l.conexion, l.cuenta, l.sesion].join(' '))) falla(`límite ${id}`, 'falta la cifra');
}
const usados = (campo) => new Set(rutas.flatMap((r) => r[campo] || []));
// Las dos páginas fijas las sirve el servidor web sin pasar por la API (docs/PAGINAS-DE-ERROR.md)
const FIJAS = new Set(['404', 'mantenimiento']);
for (const p of pantallas) if (!FIJAS.has(p) && !usados('pantallas').has(p)) falla(`${p}.html`, 'ninguna ruta la atiende');
for (const f of formularios) if (!usados('formulario').has(f)) falla(`formulario ${f}`, 'ninguna ruta lo recibe');
for (const d of Object.keys(c.derivados)) if (!usados('derivados').has(d)) falla(d, 'ninguna ruta lo usa');
const acciones = usados('accion');
for (const a of accionesPrueba) if (!acciones.has(a) && !c.solo_prueba[a]) falla(`acción «${a}» de la versión de prueba`, 'ninguna ruta la hace');
for (const a of [...acciones, ...Object.keys(c.solo_prueba)]) if (!accionesPrueba.has(a)) falla(`acción «${a}»`, 'ya no existe en la versión de prueba');
for (const t of c.tareas) {
  if (t.funcion && !funciones.has(t.funcion)) falla(t.id, `la función ${t.funcion} no existe`);
  if (t.hueco && !huecos.has(t.hueco)) falla(t.id, `hueco ${t.hueco} desconocido`);
  for (const a of t.avisos) revisaCorreo(t.id, a);
}
const conAviso = new Set([...usados('avisos'), ...c.tareas.flatMap((t) => t.avisos)]);
const clavesConAviso = new Set([...conAviso].map(clave));
for (const a of Object.keys(c.correos)) if (!clavesConAviso.has(a) && !c.correos_por_decidir[a]) falla(`correo ${a}`, 'nada lo manda');
for (const a of textosCorreo) if (!conAviso.has(a)) falla(`correo ${a}`, 'nada lo manda');
for (const [a, nombre] of nombresCorreo) if (c.correos[a] !== nombre) falla(`correo ${a}`, `correos.js lo llama «${nombre}»`);
for (const [p, { acciones: hace, correos }] of porPantalla) {
  const suyas = rutas.filter((r) => (r.pantallas || []).includes(p));
  for (const a of hace) if (accionesPrueba.has(a) && !c.solo_prueba[a] && !suyas.some((r) => (r.accion || []).includes(a))) falla(`${p}.html`, `ninguna de sus rutas hace «${a}»`);
  for (const a of correos) if (nombresCorreo.has(a) && !suyas.some((r) => (r.avisos || []).some((x) => clave(x) === a))) falla(`${p}.html`, `enseña el correo ${a} y ninguna de sus rutas lo manda`);
}
if (fallas.length) {
  console.error(`El contrato de la API no coincide con el proyecto (${fallas.length}):\n${fallas.map((f) => `  · ${f}`).join('\n')}`);
  process.exit(1);
}

/* ----- El documento ----- */
const celda = (t) => String(t).replace(/\|/g, '\\|');
const cod = (t) => `\`${t}\``;
const lista = (xs) => (xs || []).map(cod).join(', ');
const detalle = (r) => {
  const l = [];
  const pon = (nombre, texto) => { if (texto) l.push(`- **${nombre}:** ${texto}`); };
  pon('Quién', r.quien.map((q) => c.perfiles[q]).join('; ') + (r.permiso ? ` (parámetro ${permisosDe(r).map(cod).join(' y ')})` : ''));
  pon('Pantallas', r.id === 'sia-menu' ? 'todas las del personal' : lista(r.pantallas));
  pon('Límite', r.limite && `${c.limites[r.limite].que.toLowerCase()} (sección 2)`);
  pon('Recibe', [r.formulario && `formulario ${lista(r.formulario)}`, r.archivos && `archivos ya subidos: ${lista(r.archivos)}`].filter(Boolean).join('; '));
  pon('Comprueba que no haya cambiado', r.vio);
  pon('Guarda', Object.entries(r.escribe || {}).map(([t, o]) => `${cod(t)} (${[o.alta && 'alta', o.cambio && `cambia ${o.cambio.join(', ')}`, o.baja && 'baja'].filter(Boolean).join('; ')})`).join(' · '));
  pon('Declara a la base', Object.entries(r.contexto || {}).map(([k, v]) => `${cod(k)}: ${v}`).join(' · '));
  pon('Funciones de la base', lista(r.funciones));
  pon(r.metodo === 'GET' ? 'Devuelve' : 'Responde', [r.responde, lista([...(r.lee || []), ...(r.derivados || [])])].filter(Boolean).join('. '));
  pon('Correos', (r.avisos || []).join(', '));
  pon('Rechazos propios', lista(r.errores));
  pon('Depende de', (r.depende || []).join(', '));
  if (r.nota) l.push(`- ${r.nota}`);
  return l.join('\n');
};
const partes = {
  VERSION: `${c.version} (${c.estado}), ${c.actualizado.split('-').reverse().join('/')}`,
  CUENTAS: `${rutas.length} llamadas: ${rutas.filter((r) => r.metodo === 'GET').length} para leer y ${rutas.filter((r) => r.metodo !== 'GET').length} para guardar`,
  INDICE: `| Grupo | Llamadas |\n|---|---|\n${c.grupos.map((g) => `| ${g.nombre} | ${g.rutas.length} |`).join('\n')}`,
  RUTAS: c.grupos.map((g) => `### ${g.nombre}\n\n${g.nota}\n\n${g.rutas.map((r) => `#### ${cod(`${r.metodo} ${r.ruta}`)}\n\n${r.que}. Bloque ${r.bloque}.\n\n${detalle(r)}`).join('\n\n')}`).join('\n\n'),
  VISTAS: `| Conjunto | Tabla | Campos |\n|---|---|---|\n${Object.entries(c.vistas).map(([n, v]) => `| ${cod(n)} | ${cod(v.tabla)} | ${v.campos.join(', ')}${v.nota ? `. *${celda(v.nota)}*` : ''} |`).join('\n')}`,
  DERIVADOS: `| Dato | De dónde sale |\n|---|---|\n${Object.entries(c.derivados).map(([n, t]) => `| ${cod(n)} | ${celda(t)} |`).join('\n')}`,
  LIMITES: `| Para | Por conexión | Por cuenta o código | Por sesión | Por qué |\n|---|---|---|---|---|\n${Object.values(c.limites).map((l) => `| ${l.que} | ${l.conexion || '—'} | ${l.cuenta || '—'} | ${[l.sesion, l.espera && `en espera, ${l.espera}`].filter(Boolean).join('; ') || '—'} | ${l.porque} |`).join('\n')}`,
  NUNCA: lista(NUNCA),
  ERRORES_API: `| Estado | Código | Cuándo |\n|---|---|---|\n${c.errores_api.map(([e, k, t]) => `| ${e} | ${cod(k)} | ${celda(t)} |`).join('\n')}`,
  ERRORES_BASE: Object.entries(c.errores_base).map(([e, l]) => `- **${e}** (${l.length}): ${lista(l)}`).join('\n'),
  TAREAS: `| Qué | Cuándo | Función de la base | Correos |\n|---|---|---|---|\n${c.tareas.map((t) => `| ${t.que} | ${t.cuando} | ${t.funcion ? cod(`apd.${t.funcion}()`) : `Se agrega (hueco «${t.hueco}»)`} | ${t.avisos.join(', ') || '—'} |`).join('\n')}`,
  CORREOS: `${Object.entries(c.correos).filter(([a]) => !c.correos_por_decidir[a]).map(([a, n]) => `${cod(a)} ${n}`).join(' · ')}.\n\nPor decidir, sin llamada: ${Object.entries(c.correos_por_decidir).map(([a, t]) => `${cod(a)} ${c.correos[a]} (${t.toLowerCase().replace(/p219/, 'P219')})`).join(' · ')}.`,
  HUECOS: `| Hueco | Qué se agrega | Para qué | Bloque | Pendiente |\n|---|---|---|---|---|\n${c.huecos.map((h) => `| ${cod(h.id)} | ${celda(h.que)} | ${celda(h.porque)} | ${h.bloque} | ${h.pendiente} |`).join('\n')}`
};
const md = lee('herramientas/plantillas/contrato/CONTRATO-API.md').replace(/\{\{([A-Z_]+)\}\}/g, (_, k) => {
  if (!(k in partes)) throw new Error(`La plantilla pide {{${k}}} y no existe`);
  return partes[k];
});
const salida = join(raiz, 'docs/CONTRATO-API.md');
if (process.argv.includes('--verificar')) {
  if (readFileSync(salida, 'utf8') !== md) { console.error('docs/CONTRATO-API.md no está al día: corra «npm run contrato»'); process.exit(1); }
  console.log(`Contrato de la API al día y completo: ${partes.CUENTAS}; ${codigosBase.size} códigos de la base con su estado.`);
} else {
  writeFileSync(salida, md);
  console.log(`docs/CONTRATO-API.md: ${partes.CUENTAS}.`);
}
