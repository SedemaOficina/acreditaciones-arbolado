// MAQUETA (16/12/2026) · Capturas de la agenda de citas de cotejo documental, antes y después. Uso:
//   python3 -m http.server 8766 &                      (desde la raíz de la rama agenda-citas)
//   (cd <copia de main> && python3 -m http.server 8767 &)   (para las capturas «antes»)
//   node maquetas/agenda-citas/capturas.mjs <carpeta-salida>
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const DESPUES = 'http://localhost:8766/sitio/';
const ANTES = 'http://localhost:8767/sitio/';
const salida = process.argv[2] || 'verificacion/agenda-citas';
mkdirSync(salida, { recursive: true });
const nav = await chromium.launch();
async function toma(nombre, base, url, ancho, alto, { corte = null, clic = null, completa = true } = {}) {
  const movil = ancho < 600;
  const c = await nav.newContext({ timezoneId: 'America/Mexico_City', locale: 'es-MX', viewport: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil, reducedMotion: 'reduce' });
  const p = await c.newPage();
  const err = [];
  p.on('pageerror', (e) => err.push(String(e)));
  // Otro «hoy» simulado (sólo para mostrar el aviso de citas de días anteriores sin registrar)
  if (corte) await p.route('**/datos/ficticios.json*', async (r) => { const res = await r.fetch(); const j = await res.json(); j.fecha_corte = corte; await r.fulfill({ response: res, json: j }); });
  await p.goto(base + url);
  await p.waitForFunction(() => !/Cargando/.test(document.querySelector('[data-cuenta]').textContent));
  if (clic) await p.click(clic);
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${salida}/${nombre}.png`, fullPage: completa });
  if (err.length) console.log(nombre, err.slice(0, 2));
  await c.close();
  console.log('ok', nombre);
}
await toma('01-antes-escritorio', ANTES, 'citas.html', 1366, 768);
await toma('02-despues-hoy-escritorio', DESPUES, 'citas.html', 1366, 768);
await toma('03-despues-martes15-escritorio', DESPUES, 'citas.html', 1366, 768, { clic: '[data-ir-dia="2026-12-15"]' });
await toma('04-despues-dia-pasado-escritorio', DESPUES, 'citas.html?dia=2026-12-08', 1366, 768);
await toma('05-despues-aviso-pendientes-escritorio', DESPUES, 'citas.html', 1366, 768, { corte: '2026-12-16' });
await toma('06-antes-telefono', ANTES, 'citas.html', 390, 844);
await toma('07-despues-hoy-telefono', DESPUES, 'citas.html', 390, 844);
await toma('08-despues-aviso-pendientes-telefono', DESPUES, 'citas.html', 390, 844, { corte: '2026-12-16' });
await nav.close();
