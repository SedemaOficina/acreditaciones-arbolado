// MAQUETA (22/12/2026) · bash herramientas/con-servidor.sh node maquetas/capacitacion-examen/capturas.mjs <carpeta>
import { chromium } from 'playwright';
import { readFileSync, mkdirSync } from 'node:fs';
const S = process.argv[2] || 'verificacion/capacitacion-examen'; mkdirSync(S, { recursive: true });
const lee = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const js = lee('./maqueta.js'); const css = lee('./maqueta.css'); const B = 'http://localhost:8765/';
const nav = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
await Promise.all([['1-mis-grupos', 'grupos', 1366], ['2-pasar-lista', 'lista', 1366], ['3-examen-en-curso', 'curso', 1366], ['4-resultados', 'resultados', 1366], ['5-telefono-lista', 'lista', 390], ['6-telefono-examen', 'curso', 390]].map(async ([n, vista, w]) => {
  const c = await nav.newContext({ viewport: { width: w, height: w < 600 ? 844 : 768 }, bypassCSP: true, isMobile: w < 600, timezoneId: 'America/Mexico_City' });
  await c.route('**/*ficticios*.json*', async (r) => { const q = await r.fetch(); const d = await q.json(); d.fecha_corte = '2026-12-11'; await r.fulfill({ response: q, json: d }); });
  const p = await c.newPage(); p.on('pageerror', (e) => console.log('ERROR', n, String(e)));
  await p.goto(`${B}aplicar.html?folio=APD-G-2026-003`); await p.waitForTimeout(1500);
  await p.addStyleTag({ content: css }); await p.evaluate((v) => { window.MQ = { vista: v }; }, vista); await p.addScriptTag({ content: js }); await p.waitForTimeout(700);
  console.log(n, await p.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight]));
  await p.screenshot({ path: `${S}/propuesta-${n}.png` }); await p.screenshot({ path: `${S}/propuesta-${n}-completa.png`, fullPage: true });
}));
await nav.close();
