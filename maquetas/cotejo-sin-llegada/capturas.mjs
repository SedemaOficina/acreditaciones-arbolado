// MAQUETA (16/12/2026) · Cotejo documental sin «¿La persona está aquí?». Uso:
//   python3 -m http.server 8768 &   (raíz de la rama cotejo-sin-llegada)
//   (cd <copia de main> && python3 -m http.server 8767 &)
//   node maquetas/cotejo-sin-llegada/capturas.mjs <carpeta-salida>
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const DESPUES = 'http://localhost:8768/sitio/';
const ANTES = 'http://localhost:8767/sitio/';
const salida = process.argv[2] || 'verificacion/cotejo-sin-llegada';
mkdirSync(salida, { recursive: true });
const nav = await chromium.launch();
async function toma(nombre, base, ancho, alto, { noVino = false } = {}) {
  const movil = ancho < 600;
  const c = await nav.newContext({ timezoneId: 'America/Mexico_City', locale: 'es-MX', viewport: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil, reducedMotion: 'reduce' });
  const p = await c.newPage();
  const err = [];
  p.on('pageerror', (e) => err.push(String(e)));
  await p.goto(base + 'cotejo.html?folio=APD-S-2026-00050');
  await p.click('[data-atender-simulada]');
  await p.waitForSelector('[data-paso-persona]:not([hidden])');
  if (noVino) { await p.click('[data-no-se-presento]'); await p.waitForSelector('[data-paso][data-titulo="Resultado"]:not([hidden])'); }
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${salida}/${nombre}.png`, fullPage: true });
  if (err.length) console.log(nombre, err.slice(0, 2));
  await c.close();
  console.log('ok', nombre);
}
await toma('01-antes-escritorio', ANTES, 1366, 768);
await toma('02-despues-escritorio', DESPUES, 1366, 768);
await toma('03-despues-no-se-presento-escritorio', DESPUES, 1366, 768, { noVino: true });
await toma('04-antes-telefono', ANTES, 390, 844);
await toma('05-despues-telefono', DESPUES, 390, 844);
await nav.close();
