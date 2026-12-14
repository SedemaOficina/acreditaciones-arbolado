// MAQUETA (14/12/2026) · Capturas del menú lateral sobre las pantallas reales. Uso:
//   python3 -m http.server 8766 &   (desde la raíz del repositorio)
//   node maquetas/menu-lateral/capturas.mjs <carpeta-salida>
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const BASE = 'http://localhost:8766/sitio/';
const MQ = 'http://localhost:8766/maquetas/menu-lateral/';
const salida = process.argv[2] || 'verificacion/menu-lateral';
mkdirSync(salida, { recursive: true });
const nav = await chromium.launch();
async function toma(nombre, url, ancho, alto, { maqueta = true, plegado = false, abrir = false, revisar = false, completa = false } = {}) {
  const movil = ancho < 600;
  const c = await nav.newContext({ timezoneId: 'America/Mexico_City', locale: 'es-MX', viewport: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil, reducedMotion: 'reduce' });
  const p = await c.newPage();
  const err = [];
  p.on('pageerror', (e) => err.push(String(e)));
  await p.goto(BASE + url);
  if (revisar) {
    await p.waitForSelector('[data-filas] tr[data-folio]');
    const folio = await p.getAttribute('[data-filas] tr:first-child', 'data-folio');
    await p.goto(BASE + `revisar.html?folio=${folio}`);
    await p.waitForSelector('#formulario:not([hidden])');
  }
  await p.waitForSelector('[data-sesion-personal] nav a');
  if (maqueta) {
    await p.addStyleTag({ url: MQ + 'lateral.css' });
    await p.evaluate((pl) => { window.MQ_PLEGADO = pl; }, plegado);
    await p.addScriptTag({ url: MQ + 'lateral.js' });
    await p.waitForSelector('.menu-lateral');
    if (abrir) await p.evaluate(() => window.MQ_ABRIR());
  }
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${salida}/${nombre}.png`, fullPage: completa });
  if (err.length) console.log(nombre, err.slice(0, 2));
  await c.close();
  console.log('ok', nombre);
}
const SOLO = process.env.DESDE ? Number(process.env.DESDE) : 0;
const lista = [];
const t = (...a) => lista.push(a);
t('01-antes-administracion-1366', 'revision.html?perfil=administracion', 1366, 768, { maqueta: false });
t('02-administracion-1366', 'revision.html?perfil=administracion', 1366, 768);
t('03-revision-cotejo-1366', 'revision.html', 1366, 768);
t('04-capacitacion-1366', 'capacitacion.html', 1366, 768);
t('05-instructor-1366', 'asistencia.html', 1366, 768);
t('06-directivo-1366', 'acreditaciones.html?perfil=directivo', 1366, 768);
t('07-revisar-plegado-1366', 'revision.html', 1366, 768, { revisar: true, plegado: true });
t('08-revisar-abierto-1366', 'revision.html', 1366, 768, { revisar: true });
t('09-administracion-1920', 'revision.html?perfil=administracion', 1920, 1080);
t('10-antes-administracion-telefono', 'revision.html?perfil=administracion', 390, 844, { maqueta: false });
t('11-administracion-telefono-cerrado', 'revision.html?perfil=administracion', 390, 844);
t('12-administracion-telefono-abierto', 'revision.html?perfil=administracion', 390, 844, { abrir: true });
t('13-instructor-telefono-cerrado', 'asistencia.html', 390, 844);
for (const [i, a] of lista.entries()) if (i + 1 >= SOLO) await toma(...a);
await nav.close();
