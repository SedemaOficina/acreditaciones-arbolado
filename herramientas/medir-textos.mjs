// MEDIR TEXTOS (13/12/2026, Liber: «hay muchos textos que son un estorbo; el chiste es que sea fácil, operativo»).
// Recorre las mismas pantallas que auditar-sitio.mjs (herramientas/estados-sitio.mjs) en teléfono y escritorio y mide
// cuánto texto corrido ve la persona en <main> al abrir cada una: palabras de texto corrido (párrafos, bajadas, ayudas,
// avisos, listas), sin contar etiquetas de campo, botones, opciones, encabezados ni celdas de tabla, que son la parte
// operativa. También mide la altura de la página en pantallas de teléfono. Guarda una captura de página completa.
//
// Uso: bash herramientas/con-servidor.sh node herramientas/medir-textos.mjs http://localhost:8765/ <carpeta>
//   Escribe <carpeta>/textos.json y <carpeta>/capturas/<estado>-<vista>.png. SIN_CAPTURAS=1 sólo mide.
//   COMPARAR=<otra carpeta> agrega a la salida la diferencia contra una medición anterior.
import { chromium } from 'playwright';
import { navegadorSinGoogle } from './sin-google.mjs';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ESTADOS } from './estados-sitio.mjs';

const BASE = (process.argv[2] || 'http://localhost:8765/').replace(/\/?$/, '/');
const SALIDA = resolve(process.argv[3] || 'verificacion/textos');
mkdirSync(join(SALIDA, 'capturas'), { recursive: true });
const VISTAS = { telefono: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, escritorio: { viewport: { width: 1366, height: 900 } } };
const SOLO = process.env.SOLO ? new RegExp(process.env.SOLO) : null;

function mide() {
  const visible = (el) => {
    if (el.checkVisibility && !el.checkVisibility({ contentVisibilityAuto: true, opacityProperty: true, visibilityProperty: true })) return false;
    const b = el.getBoundingClientRect();
    return b.width > 0 && b.height > 0 && !el.closest('[hidden],.solo-lector');
  };
  const palabras = (t) => (String(t).replace(/\s+/g, ' ').trim().match(/[\p{L}\p{N}][\p{L}\p{N}'’.-]*/gu) || []).length;
  const main = document.querySelector('main') || document.body;
  // Texto corrido: bloques de prosa visibles que no son controles, encabezados ni celdas
  const OPERATIVO = 'label,legend,button,select,option,input,textarea,h1,h2,h3,h4,h5,h6,th,td,summary,nav,.tabla,table,[role="tablist"],.chip,.estado,.pasos,.barra-pasos,.solo-lector';
  const bloques = [];
  for (const el of main.querySelectorAll('p,li,dd,small,.bajada,.ayuda,.ayuda-bloque,.aviso-texto,figcaption,blockquote')) {
    if (!visible(el) || el.closest(OPERATIVO)) continue;
    // Sólo el bloque más externo (un <p> dentro de un <li> se cuenta con el <li>)
    if (el.parentElement && el.parentElement.closest('p,li,dd,small,.bajada,.ayuda,.ayuda-bloque,.aviso-texto,figcaption,blockquote') && main.contains(el.parentElement)) continue;
    const t = el.innerText.replace(/\s+/g, ' ').trim();
    const n = palabras(t);
    if (!n) continue;
    const clase = (typeof el.className === 'string' && el.className.trim()) ? `.${el.className.trim().split(/\s+/).join('.')}` : '';
    const dentro = el.closest('.aviso') ? 'aviso' : el.closest('details') ? 'details' : el.closest('fieldset') ? 'fieldset' : '';
    bloques.push({ tag: el.tagName.toLowerCase() + clase, dentro, n, texto: t.slice(0, 220) });
  }
  const corrido = bloques.reduce((a, b) => a + b.n, 0);
  const total = palabras(main.innerText);
  return { corrido, total, alto: document.documentElement.scrollHeight, pantallas: +(document.documentElement.scrollHeight / window.innerHeight).toFixed(1), bloques };
}

const navegador = navegadorSinGoogle(await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}));
const salida = {};
for (const [nombre, ruta, sesion] of ESTADOS) {
  if (SOLO && !SOLO.test(nombre)) continue;
  salida[nombre] = { ruta };
  for (const [vistaNombre, vista] of Object.entries(VISTAS)) {
    const contexto = await navegador.newContext(vista);
    if (sesion) await contexto.addInitScript((id) => { try { localStorage.setItem('apd.sesion', JSON.stringify({ id })); } catch (e) { /* sin almacenamiento */ } }, sesion);
    const page = await contexto.newPage();
    page.on('dialog', (d) => d.dismiss().catch(() => {}));
    await page.goto(BASE + ruta, { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    salida[nombre][vistaNombre] = await page.evaluate(mide);
    if (!process.env.SIN_CAPTURAS) await page.screenshot({ path: join(SALIDA, 'capturas', `${nombre}-${vistaNombre}.png`), fullPage: true });
    await contexto.close();
  }
  const t = salida[nombre].telefono;
  console.log(`${nombre.padEnd(34)} corrido ${String(t.corrido).padStart(4)} · total ${String(t.total).padStart(4)} · ${t.pantallas} pantallas de teléfono`);
}
await navegador.close();
writeFileSync(join(SALIDA, 'textos.json'), JSON.stringify(salida, null, 1) + '\n');

const previo = process.env.COMPARAR && join(resolve(process.env.COMPARAR), 'textos.json');
if (previo && existsSync(previo)) {
  const antes = JSON.parse(readFileSync(previo, 'utf8'));
  let a = 0, d = 0;
  console.log('\nDiferencia en teléfono (texto corrido, palabras · pantallas):');
  for (const [n, v] of Object.entries(salida)) {
    if (!antes[n]) continue;
    a += antes[n].telefono.corrido; d += v.telefono.corrido;
    console.log(`${n.padEnd(34)} ${String(antes[n].telefono.corrido).padStart(4)} → ${String(v.telefono.corrido).padStart(4)} · ${antes[n].telefono.pantallas} → ${v.telefono.pantallas}`);
  }
  console.log(`Total: ${a} → ${d} palabras (${a ? Math.round((1 - d / a) * 100) : 0} % menos)`);
}
