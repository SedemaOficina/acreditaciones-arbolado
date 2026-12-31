// COMPROBAR DOCUMENTOS · Lo que los documentos dicen y se puede comparar con el sistema (auditoría 2026-12-29, bloque 7):
//   1. la tabla de permisos de docs/PROCESO-Y-REGLAS.md, celda por celda, contra el contrato, los parámetros y las pantallas;
//   2. las pantallas que abre cada perfil (personal.js) contra el contrato;
//   3. la lista de avisos por correo, contra el contrato;
//   4. las cabeceras del servidor web, contra la política de las páginas;
//   5. las versiones: ningún documento vigente escribe a mano la del sistema, y la de los Lineamientos va en un solo lugar;
//   6. las licencias: cada componente de terceros está en LICENCIA.md.
// Después se prueba a sí misma: cambia cada celda de la tabla y exige que alguna comprobación falle.
// Tarda menos de un segundo; no abre navegador ni base. Uso: node herramientas/comprobar-documentos.mjs
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const lee = (ruta) => readFileSync(join(raiz, ruta), 'utf8');
const contrato = JSON.parse(lee('docs/contrato-api.json'));
const permisos = JSON.parse(lee('docs/permisos.json'));
const rutas = new Map(contrato.grupos.flatMap((g) => g.rutas).map((r) => [r.id, r]));
const PERSONAL = ['revision_cotejo', 'facturacion', 'capacitacion', 'instructor', 'directivo', 'administracion'];

/* ----- Qué pantallas abre cada perfil: la constante de personal.js, evaluada tal cual ----- */
const personal = lee('sitio/app/personal.js');
const trozo = personal.match(/const TRAMITE = [\s\S]*?const PERFILES_DE_PANTALLA = \{[\s\S]*?\n {2}\};/);
if (!trozo) throw new Error('No se encontró PERFILES_DE_PANTALLA en sitio/app/personal.js');
const PANTALLAS = new Function(`${trozo[0]} return PERFILES_DE_PANTALLA;`)();

/* ----- 1. La tabla de permisos ----- */
function tablaDePermisos(md) {
  const seccion = md.split('\n## Perfiles y permisos\n')[1].split('\n## ')[0];
  const lineas = seccion.split('\n').filter((l) => l.startsWith('|'));
  const desde = lineas.findIndex((l) => /^\| Acción \|/.test(l));
  const celdas = (l) => l.split('|').slice(1, -1).map((x) => x.trim());
  return { encabezado: celdas(lineas[desde]), filas: lineas.slice(desde + 2).map(celdas) };
}
/* Lo que debe decir una celda: ● si el perfil hace la acción, ◐ si solo una parte o solo la ve, — si nada */
function celdaDebida(f, perfil) {
  const puede = (id) => {
    const q = rutas.get(id).quien;
    if (q.includes(perfil)) return !(perfil === 'publico' && f.de_la_persona);
    // Lo que no pide cuenta lo hace cualquiera; lo que la persona hace antes de entrar cuenta como suyo
    if (f.de_la_persona) return perfil === 'persona' && (q.includes('publico') || q.includes('examen'));
    return q.includes('publico');
  };
  if ((f.hace || []).some(puede) && !(f.no_hace || {})[perfil]) return (f.parcial || {})[perfil] ? '◐' : '●';
  return (f.consulta || []).some(puede) ? '◐' : '—';
}
function revisaTabla(md) {
  const fallas = [];
  const { encabezado, filas } = tablaDePermisos(md);
  const columnas = encabezado.slice(1);
  if (columnas.join() !== Object.keys(permisos.columnas).join()) fallas.push(`columnas: la tabla dice ${columnas.join(', ')}`);
  const usadas = new Set();
  for (const celdas of filas) {
    const suyas = permisos.filas.filter((f) => celdas[0].startsWith(f.fila));
    if (suyas.length !== 1) { fallas.push(`«${celdas[0]}»: ${suyas.length ? 'le corresponden varias filas' : 'no está'} en docs/permisos.json`); continue; }
    const f = suyas[0];
    if (usadas.has(f)) fallas.push(`«${f.fila}»: aparece dos veces en la tabla`);
    usadas.add(f);
    if (celdas.length !== encabezado.length) { fallas.push(`«${f.fila}»: tiene ${celdas.length} celdas y son ${encabezado.length}`); continue; }
    columnas.forEach((c, i) => {
      const debe = celdaDebida(f, permisos.columnas[c]);
      if (celdas[i + 1] !== debe) fallas.push(`«${f.fila}», ${c}: la tabla dice ${celdas[i + 1]} y el sistema, ${debe}`);
    });
  }
  for (const f of permisos.filas) if (!usadas.has(f)) fallas.push(`«${f.fila}»: está en docs/permisos.json y no en la tabla`);
  return fallas;
}
/* Que la liga entre la tabla y el contrato esté completa y no esconda diferencias */
function revisaLiga() {
  const fallas = [];
  const pendientes = JSON.parse(lee('docs/pendientes.json')).pendientes.map((p) => p.id);
  const permisosSql = lee('db/apd/05-apd-rol-y-permisos.sql').replace(/--[^\n]*/g, '');
  const enFila = new Set();
  for (const f of permisos.filas) {
    const mal = (que) => fallas.push(`permisos.json, «${f.fila}»: ${que}`);
    for (const id of [...(f.hace || []), ...(f.consulta || [])]) { if (rutas.has(id)) enFila.add(id); else mal(`la llamada ${id} no existe`); }
    if ([...(f.hace || []), ...(f.consulta || [])].some((id) => !rutas.has(id))) continue;
    for (const id of f.consulta || []) if (rutas.get(id).metodo !== 'GET') mal(`${id} guarda: no es solo consulta`);
    // Las llamadas de una misma acción las hacen los mismos perfiles; si no, la fila junta dos acciones distintas
    const quienes = (f.hace || []).map((id) => rutas.get(id).quien.filter((q) => PERSONAL.includes(q) && !(f.no_hace || {})[q]).sort().join()).filter(Boolean);
    if (new Set(quienes).size > 1) mal(`sus llamadas no las hacen los mismos perfiles (${[...new Set(quienes)].join(' / ')}): sepárela`);
    for (const p of [...Object.keys(f.parcial || {}), ...Object.keys(f.no_hace || {})]) if (!(f.hace || []).some((id) => rutas.get(id).quien.includes(p))) mal(`la excepción de «${p}» ya no hace falta`);
    if (f.falta && !pendientes.includes(f.falta)) mal(`${f.falta} ya no está pendiente: ligue la fila a su llamada`);
    for (const t of f.nadie || []) for (const m of permisosSql.matchAll(/GRANT\s+([^;]+?)\s+ON\s+([^;]+?)\s+TO apd_api;/g)) {
      if (new RegExp(`apd\\.${t}\\b`).test(m[2]) && /UPDATE|DELETE/.test(m[1])) mal(`la cuenta del servicio puede cambiar o borrar apd.${t}`);
    }
    if (!f.hace && !f.consulta && !f.falta && !f.nadie) mal('no está ligada a nada');
  }
  for (const id of rutas.keys()) if (!enFila.has(id) && !permisos.fuera[id]) fallas.push(`la llamada ${id} no está en ninguna fila de la tabla de permisos (docs/permisos.json)`);
  for (const id of Object.keys(permisos.fuera)) if (!rutas.has(id) || enFila.has(id)) fallas.push(`permisos.json, «fuera»: ${id} ${rutas.has(id) ? 'sí está en una fila' : 'no existe'}`);
  return fallas;
}

/* ----- 2. Las pantallas de cada perfil ----- */
function revisaPantallas(pantallas) {
  const fallas = [];
  for (const [pagina, perfiles] of Object.entries(pantallas)) {
    const clave = pagina.replace('.html', '');
    const suyas = [...rutas.values()].filter((r) => r.id !== 'sia-menu' && (r.pantallas || []).includes(clave) && r.quien.some((q) => PERSONAL.includes(q)));
    // Abre la pantalla quien puede leer su paquete: la llamada que la llena
    const lectura = suyas.filter((r) => r.metodo === 'GET' && !r.id.startsWith('arc-'));
    const contratoDice = new Set(lectura.flatMap((r) => (r.pantallas[0] === clave || lectura.length === 1 ? r.quien : [])).filter((q) => PERSONAL.includes(q)));
    const aviso = permisos.solo_aviso[pagina] || {};
    for (const p of perfiles) if (!contratoDice.has(p) && !aviso[p]) fallas.push(`${pagina}: personal.js deja entrar a ${p} y el contrato no le da su contenido`);
    for (const p of contratoDice) if (!perfiles.includes(p)) fallas.push(`${pagina}: el contrato le da su contenido a ${p} y personal.js no lo deja entrar`);
    for (const p of Object.keys(aviso)) if (!perfiles.includes(p) || contratoDice.has(p)) fallas.push(`${pagina}: el aviso para ${p} ya no hace falta en permisos.json`);
  }
  // Y cada acción del personal tiene al menos una pantalla que ese perfil abre
  for (const r of rutas.values()) for (const q of r.quien.filter((x) => PERSONAL.includes(x))) {
    if (r.id === 'arc-subir' || r.id === 'doc-ver' || !r.pantallas) continue;
    const abre = r.pantallas.some((p) => !pantallas[`${p}.html`] || pantallas[`${p}.html`].includes(q));
    if (!abre) fallas.push(`${r.id}: ${q} puede hacerlo y no abre ninguna de sus pantallas (${r.pantallas.join(', ')})`);
  }
  return fallas;
}

/* ----- 3. Avisos por correo ----- */
function revisaAvisos(md) {
  const fallas = [];
  const claves = [...md.matchAll(/^\| ([A-Z]\d+(?: bis)?) \|/gm)].map((m) => m[1]);
  for (const c of claves) if (!contrato.correos[c]) fallas.push(`AVISOS-POR-CORREO.md: ${c} no existe en el contrato`);
  for (const c of new Set(claves.filter((x, i) => claves.indexOf(x) !== i))) fallas.push(`AVISOS-POR-CORREO.md: ${c} está dos veces`);
  for (const c of Object.keys(contrato.correos)) if (!claves.includes(c) && !contrato.correos_por_decidir[c]) fallas.push(`AVISOS-POR-CORREO.md: falta ${c} (${contrato.correos[c]})`);
  return fallas;
}

/* ----- 4. Cabeceras del servidor web ----- */
const politicaDe = (texto) => (texto.match(/Content-Security-Policy"?\s+(?:content=)?"([^"]+)"/) || [])[1];
function revisaCabeceras(normal, errores, conf) {
  const fallas = [];
  const paginas = readdirSync(join(raiz, 'sitio')).filter((f) => f.endsWith('.html'));
  const DE_ERROR = ['404.html', 'mantenimiento.html'];
  for (const f of paginas.filter((x) => !DE_ERROR.includes(x))) if (`${politicaDe(lee(`sitio/${f}`))}; frame-ancestors 'self'` !== politicaDe(normal)) fallas.push(`apd-cabeceras.conf: su política no es la de sitio/${f}`);
  // La cabecera de las páginas de error admite todo lo que admiten las dos
  const partes = (p) => new Map(p.split('; ').map((d) => [d.split(' ')[0], d.split(' ').slice(1)]));
  const cabecera = partes(politicaDe(errores));
  for (const f of DE_ERROR) for (const [directiva, valores] of partes(politicaDe(lee(`sitio/${f}`)))) for (const v of valores) {
    if (!(cabecera.get(directiva) || []).includes(v)) fallas.push(`apd-cabeceras-errores.conf: falta ${v} en ${directiva}, que usa sitio/${f}`);
  }
  const referente = (lee('sitio/index.html').match(/<meta name="referrer" content="([^"]+)"/) || [])[1];
  for (const [nombre, texto] of [['apd-cabeceras.conf', normal], ['apd-cabeceras-errores.conf', errores]]) {
    const directivas = texto.replace(/^\s*#.*$/gm, '');
    for (const c of ['X-Frame-Options "SAMEORIGIN"', 'X-Content-Type-Options "nosniff"', `Referrer-Policy "${referente}"`, 'Permissions-Policy "']) if (!directivas.includes(`add_header ${c}`)) fallas.push(`${nombre}: falta ${c}`);
    if (/Strict-Transport-Security/.test(directivas)) fallas.push(`${nombre}: Strict-Transport-Security lo decide el SIA`);
  }
  const limpio = conf.replace(/#.*$/gm, '');
  const ubicaciones = [...limpio.matchAll(/location\s+([^{]+)\{([^{}]*)/g)];
  for (const [, donde, cuerpo] of ubicaciones) if (!/include \S+apd-cabeceras(-errores)?\.conf;/.test(cuerpo)) fallas.push(`apd.conf: «location ${donde.trim()}» no incluye las cabeceras`);
  if (/add_header/.test(limpio)) fallas.push('apd.conf: un add_header suelto quita las demás cabeceras; va en apd-cabeceras.conf');
  return fallas;
}

/* ----- 5. Versiones ----- */
function revisaVersiones() {
  const fallas = [];
  for (const [ruta, hasta] of [['docs/PROCESO-Y-REGLAS.md'], ['docs/CRITERIOS.md'], ['docs/FICHA.md', '\n## Historial'], ['docs/DECISIONES-SIA.md'], ['docs/REGLAS.md']]) {
    lee(ruta).split(hasta || '\0')[0].split('\n').forEach((l, i) => {
      // «Se llenó … con el sistema en la versión de prueba 0.N» es la fecha de la ficha, no la versión de hoy
      if (/versión(?:\*\*)?(?: actual)?(?: de prueba)?[ |:]+0\.\d+/i.test(l) && !/en la versión de prueba 0\.\d+, y se actualiza/.test(l)) fallas.push(`${ruta}:${i + 1}: escribe la versión a mano; diga «la del archivo VERSION»`);
    });
  }
  const documentos = lee('sitio/app/documentos.js');
  const una = documentos.match(/const LINEAMIENTOS = '(0\.\d+)';/);
  if (!una) fallas.push('documentos.js: falta la constante LINEAMIENTOS');
  else if (/\b(?:anteproyecto|versión de trabajo) 0\.\d+/.test(documentos)) fallas.push('documentos.js: la versión de los Lineamientos solo se escribe en LINEAMIENTOS');
  return fallas;
}

/* ----- 6. Licencias ----- */
function revisaLicencias(md) {
  const fallas = [];
  const desarrollo = JSON.parse(lee('package.json')).devDependencies;
  for (const [nombre, version] of Object.entries(desarrollo)) if (!new RegExp(`^\\| ${nombre} \\| ${version.replace(/\./g, '\\.')} \\|`, 'im').test(md)) fallas.push(`LICENCIA.md: falta ${nombre} ${version}`);
  for (const carpeta of readdirSync(join(raiz, 'sitio/terceros'))) {
    const leeme = `sitio/terceros/${carpeta}/LEEME.md`;
    const version = existsSync(join(raiz, leeme)) && (lee(leeme).match(/^# \S+ (\S+)/) || [])[1];
    if (!version) fallas.push(`${leeme}: falta, o no dice la versión en su título`);
    else if (!new RegExp(`^\\| ${carpeta} \\| ${version.replace(/\./g, '\\.')} \\|`, 'm').test(md)) fallas.push(`LICENCIA.md: falta ${carpeta} ${version}`);
  }
  for (const carpeta of readdirSync(join(raiz, 'sitio/vendor'), { withFileTypes: true }).filter((d) => d.isDirectory())) if (!md.includes(`sitio/vendor/${carpeta.name}/`)) fallas.push(`LICENCIA.md: falta sitio/vendor/${carpeta.name}`);
  return fallas;
}

/* ----- Todo, y la prueba de la propia comprobación ----- */
const proceso = lee('docs/PROCESO-Y-REGLAS.md');
const web = ['apd-cabeceras.conf', 'apd-cabeceras-errores.conf', 'apd.conf'].map((f) => lee(`servidor-web/${f}`));
const fallas = [...revisaLiga()];
if (!fallas.length) fallas.push(...revisaTabla(proceso));
fallas.push(...revisaPantallas(PANTALLAS), ...revisaAvisos(lee('docs/AVISOS-POR-CORREO.md')), ...revisaCabeceras(...web), ...revisaVersiones(), ...revisaLicencias(lee('LICENCIA.md')));
if (fallas.length) {
  console.error(`Los documentos no coinciden con el sistema (${fallas.length}):\n${fallas.map((f) => `FALLA  ${f}`).join('\n')}`);
  process.exit(1);
}

const noVio = [];
let cambios = 0;
const tabla = tablaDePermisos(proceso);
for (const celdas of tabla.filas) {
  const linea = `| ${celdas.join(' | ')} |`;
  if (!proceso.includes(linea)) { noVio.push(`no se pudo cambiar «${celdas[0]}»`); continue; }
  for (let i = 1; i < celdas.length; i += 1) for (const otra of ['●', '◐', '—'].filter((x) => x !== celdas[i])) {
    cambios += 1;
    if (!revisaTabla(proceso.replace(linea, `| ${celdas.map((x, k) => (k === i ? otra : x)).join(' | ')} |`)).length) noVio.push(`«${celdas[0]}», ${tabla.encabezado[i]}: ${otra}`);
  }
  cambios += 1;
  if (!revisaTabla(proceso.replace(`${linea}\n`, '')).length) noVio.push(`quitar «${celdas[0]}»`);
}
for (const [pagina, perfiles] of Object.entries(PANTALLAS)) for (const p of PERSONAL) {
  cambios += 1;
  const otros = perfiles.includes(p) ? perfiles.filter((x) => x !== p) : perfiles.concat(p);
  if (!revisaPantallas({ ...PANTALLAS, [pagina]: otros }).length) noVio.push(`${pagina}, ${p}: ${perfiles.includes(p) ? 'quitarlo' : 'agregarlo'}`);
}
if (noVio.length) {
  console.error(`La comprobación no nota estos cambios (${noVio.length} de ${cambios}):\n${noVio.map((f) => `FALLA  ${f}`).join('\n')}`);
  process.exit(1);
}
console.log(`Documentos al día: ${tabla.filas.length} permisos por ${tabla.encabezado.length - 1} perfiles, ${Object.keys(PANTALLAS).length} pantallas del personal, avisos, cabeceras, versiones y licencias. La comprobación notó los ${cambios} cambios puestos a propósito.`);
