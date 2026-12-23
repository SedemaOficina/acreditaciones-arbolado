// MAQUETA (22/12/2026) · Capturas sobre las pantallas reales. Uso, desde la raíz del repositorio:
//   bash herramientas/con-servidor.sh node maquetas/menu-acreditaciones/capturas.mjs <carpeta-salida>
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const BASE = 'http://localhost:8765/';
const salida = process.argv[2] || 'verificacion/menu-acreditaciones';
mkdirSync(salida, { recursive: true });
const guion = readFileSync(new URL('./maqueta.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('./maqueta.css', import.meta.url), 'utf8');
const hoja = join(mkdtempSync(join(tmpdir(), 'acta-')), 'acta');
execFileSync('pdftoppm', ['-png', '-r', '110', '-singlefile', 'sitio/datos/documentos/acta_reposicion.pdf', hoja]);
const acta = `data:image/png;base64,${readFileSync(`${hoja}.png`).toString('base64')}`;
const nav = await chromium.launch();
const PC = [1700, 900]; const TEL = [390, 844];
const L = 'acreditaciones.html'; const E = 'entregar.html?folio=APD-S-2026-00004';
const tomas = [
  ['01-credenciales-por-entregar', L, PC, { vista: 'entregar' }],
  ['02-reposiciones-por-atender', L, PC, { vista: 'reposiciones' }],
  ['03-consulta-de-acreditaciones', L, PC, { vista: 'consulta' }],
  ['04-menu-administracion', `${L}?perfil=administracion`, [1700, 1100], { vista: 'entregar' }],
  ['05-directivo', `${L}?perfil=directivo`, PC, { vista: 'consulta', directivo: true }],
  ['06-entregar-fotografia', E, PC, { vista: 'credencial', paso: 1 }],
  ['07-entregar-comprobante', E, PC, { vista: 'credencial', paso: 2 }],
  ['08-reposicion-acta', 'acreditacion.html?numero=PD-2026-K141', PC, { vista: 'acta' }],
  ['12-entregar-1366', E, [1366, 768], { vista: 'credencial', paso: 1 }],
  ['09-telefono-menu', L, TEL, { vista: 'entregar' }, true],
  ['10-telefono-credenciales', L, TEL, { vista: 'entregar' }],
  ['11-telefono-entregar', E, TEL, { vista: 'credencial', paso: 1 }]
];
for (const [nombre, url, [width, height], mq, abrir] of tomas) {
  const c = await nav.newContext({ viewport: { width, height }, locale: 'es-MX', timezoneId: 'America/Mexico_City', isMobile: width < 600, bypassCSP: true });
  const p = await c.newPage();
  p.on('pageerror', (e) => console.log('ERROR', nombre, String(e)));
  await p.goto(BASE + url);
  await p.waitForSelector('.menu-enlace[data-seccion="acreditaciones"]', { state: 'attached' });
  await p.waitForTimeout(700);
  const cifras = await p.evaluate(() => APD.cargar().then((d) => ({
    entregar: d.solicitud.filter((s) => { const a = d.acreditacion.find((x) => x.solicitud_id === s.id && x.origen === 'sistema'); return a ? !a.entregada_en && !a.cancelada_en : s.estado === 'aprobada'; }).length,
    reposiciones: d.reposicion.filter((r) => ['solicitada', 'acta_aceptada'].includes(r.estado)).length })));
  // Las hojas de «Cotejo documental» que estas pantallas todavía no cargan, antes de apd.css
  await p.evaluate(() => Promise.all(['pasos', 'visor', 'acordeon'].map((m) => new Promise((ok) => {
    const l = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `formkit/modulos/${m}/${m}.css`, onload: ok, onerror: ok });
    document.querySelector('link[href^="app/apd.css"]').before(l);
  }))));
  await p.addStyleTag({ content: css });
  await p.evaluate((m) => { window.MQ = m; }, { ...mq, cifras, acta });
  await p.addScriptTag({ content: guion });
  if (abrir) await p.click('.menu-abrir');
  await p.waitForTimeout(400);
  const sobra = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await p.screenshot({ path: `${salida}/${nombre}.png` });
  console.log(nombre, JSON.stringify(cifras), sobra > 0 ? `DESBORDA ${sobra}` : 'ok');
  await c.close();
}
await nav.close();
