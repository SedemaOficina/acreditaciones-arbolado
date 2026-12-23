// REVISAR ACOMODOS · recorre todas las pantallas (las mismas de auditar-sitio, estados-sitio.mjs) a 390, 1280 y 1920 px
// y busca acomodos rotos que las otras pruebas no ven (reporte de Liber del 14/12/2026: el aviso del borrador de «Crea tu
// cuenta» repartido en columnas y los círculos de los pasos corridos a un lado):
//   · aviso-partido: un aviso, un párrafo largo o una tarjeta que ocupa su renglón solo pero no lo llena (queda a media
//     columna con hueco al lado), dentro de un acomodo en fila (flex o rejilla);
//   · pasos-corridos: la barra de pasos no queda centrada en su franja, o el círculo no queda centrado sobre su etiqueta;
//   · columna-angosta: un párrafo largo apretado en una columna de menos de 220 px en computadora;
//   · letra-por-letra: un texto que se parte en renglones de una o dos letras;
//   · desborde: algo se sale de la pantalla a los lados;
//   · aviso-cortado: en una rejilla, un aviso más angosto que lo que tiene debajo (reporte de Liber del 19/12/2026).
// Además abre los estados que sólo aparecen al usar la pantalla: el borrador guardado de «Crea tu cuenta» y de la
// solicitud, con la confirmación «¿Descartar…?» abierta.
//
// Uso: bash herramientas/con-servidor.sh node herramientas/revisar-acomodos.mjs [URL] [carpeta de capturas]
//      (npm run acomodos). Sale con 1 si encuentra algo.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { datos, ESTADOS } from './estados-sitio.mjs';
import { navegadorSinGoogle } from './sin-google.mjs';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = (process.argv[2] || 'http://localhost:8765/').replace(/\/?$/, '/');
const SALIDA = process.argv[3] ? resolve(raiz, process.argv[3]) : null;
if (SALIDA) mkdirSync(SALIDA, { recursive: true });
const VISTAS = {
  telefono: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
  escritorio: { viewport: { width: 1280, height: 800 } },
  ancho: { viewport: { width: 1920, height: 1000 } }
};
const SOLO = process.env.SOLO_ESTADO ? new RegExp(process.env.SOLO_ESTADO) : null;

// Estados que aparecen al usar la pantalla (no por dirección): se preparan con una función sobre la página ya cargada
// La persona que puede iniciar una solicitud: la misma de «solicitud-nueva» en estados-sitio.mjs
const nueva = ESTADOS.find(([n]) => n === 'solicitud-nueva');
// Escribe o marca lo primero que haya en el formulario, espera a que el núcleo guarde el borrador, vuelve a cargar y pide
// «Empezar de nuevo» para que salga la confirmación
const borrador = async (page) => {
  // Con la mano de la persona (el núcleo sólo guarda lo que hace ella, isTrusted), como B2 de probar-sitio
  // La solicitud empieza en «Trámite»; estudios en «Tu perfil» (ficha D4, 14/12/2026)
  if (await page.$('#nivel_estudios') && !(await page.isVisible('#nivel_estudios'))) await page.click('#formulario section[data-paso]:not([hidden]) [data-accion="siguiente"]');
  if (await page.$('#nivel_estudios')) { await page.selectOption('#nivel_estudios', 'tecnica'); await page.fill('#carrera_tecnica', 'Técnico en jardinería'); }
  else await page.fill('#nombre', 'Ana');
  await page.waitForTimeout(1500);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  await page.click('[data-franja-borrador] [data-borrador="descartar"]');
  await page.waitForTimeout(200);
};
// La cita de cotejo con el aviso «Es su segunda cita» (reporte de Liber del 19/12/2026): antes del día de la cita y al
// atenderla como si fuera ese día
const segundaCita = datos.solicitud.find((s) => s.estado === 'validada_en_linea' && ((s.inasistencias || 0) > 0
  || (datos.cita || []).some((c) => c.solicitud_id === s.id && c.resultado === 'no_se_presento')));
const atender = async (page) => { if (await page.isVisible('[data-atender-simulada]')) { await page.click('[data-atender-simulada]'); await page.waitForTimeout(400); } };
const INTERACTIVOS = [
  ['cuenta-borrador-descartar', 'cuenta.html', null, borrador],
  nueva && ['solicitud-borrador-descartar', 'solicitud.html', nueva[2], borrador],
  segundaCita && ['cotejo-segunda-cita', `cotejo.html?folio=${segundaCita.folio}`, null, async () => {}],
  segundaCita && ['cotejo-segunda-cita-atender', `cotejo.html?folio=${segundaCita.folio}`, null, atender]
].filter(Boolean);

function revisa() {
  const r = [];
  const visible = (el) => {
    if (!el.getClientRects().length) return false;
    // Lo de un plegable cerrado no se ve aunque tenga caja (Chrome lo deja en ::details-content)
    for (let x = el.parentElement; x; x = x.parentElement) if (x.tagName === 'DETAILS' && !x.open && !el.closest('summary')) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0;
  };
  const nombre = (el) => {
    const c = typeof el.className === 'string' && el.className ? `.${el.className.trim().split(/\s+/).join('.')}` : '';
    const t = (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    return `${el.tagName.toLowerCase()}${c} «${t}»`;
  };
  const anchoUtil = (el) => { const cs = getComputedStyle(el); const b = el.getBoundingClientRect(); return b.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth); };
  const vw = document.documentElement.clientWidth;

  // 1 · Aviso partido: un hijo de un acomodo en fila que está solo en su renglón y deja hueco al lado: una caja (aviso,
  //     tarjeta) que no llena el renglón, o un texto que se parte en renglones teniendo lugar al lado
  const BLOQUES = '.aviso, .tarjeta, .franja-texto, .bajada, .ayuda-bloque, .resultado, .acuse, p, ul, ol, dl, table, .campo, fieldset, section, article';
  for (const p of document.querySelectorAll('body *')) {
    if (!visible(p)) continue;
    const cs = getComputedStyle(p);
    const fila = (cs.display.includes('flex') && !cs.flexDirection.startsWith('column')) || cs.display.includes('grid');
    if (!fila) continue;
    const hijos = [...p.children].filter((h) => visible(h) && getComputedStyle(h).position !== 'absolute' && getComputedStyle(h).position !== 'fixed');
    if (hijos.length < 2) continue;
    const util = anchoUtil(p);
    if (util < 300) continue;
    for (const h of hijos) {
      if (!h.matches(BLOQUES)) continue;
      const texto = (h.textContent || '').replace(/\s+/g, ' ').trim();
      if (texto.length < 40 && !h.matches('.aviso, .tarjeta')) continue;
      const b = h.getBoundingClientRect();
      const juntos = hijos.filter((o) => o !== h && (() => { const c = o.getBoundingClientRect(); return Math.min(c.bottom, b.bottom) - Math.max(c.top, b.top) > 4; })());
      if (juntos.length) continue;
      // Sólo si su texto se parte en renglones teniendo lugar al lado (lo que cabe en un renglón y se queda corto está bien)
      const antes = h.getAttribute('style'); h.style.cssText += ';position:absolute;width:max-content;max-width:none;flex:none'; const natural = h.getBoundingClientRect().width; if (antes === null) h.removeAttribute('style'); else h.setAttribute('style', antes);
      const hcs = getComputedStyle(h);
      const caja = hcs.backgroundColor !== 'rgba(0, 0, 0, 0)' || parseFloat(hcs.borderLeftWidth) > 0 || parseFloat(hcs.borderTopWidth) > 0 || hcs.boxShadow !== 'none';
      // Un texto suelto que cabe en un renglón y se queda corto está bien; una caja (aviso, tarjeta) a media fila, no
      if (!caja && natural <= b.width + 2) continue;
      if (b.width < util * 0.9 && util - b.width > 100) r.push(['aviso-partido', `${nombre(h)} ocupa ${Math.round(b.width)} de ${Math.round(util)} px de su renglón, solo (en ${nombre(p).slice(0, 70)})`]);
    }
  }

  // 2 · Pasos corridos
  for (const nav of document.querySelectorAll('.pasos')) {
    if (!visible(nav)) continue;
    const vertical = getComputedStyle(nav.parentElement).flexDirection === 'column' && [...nav.querySelectorAll('.pasos-item')].every((i, k, a) => k === 0 || i.getBoundingClientRect().top > a[k - 1].getBoundingClientRect().top + 4);
    if (!vertical) {
      const barra = nav.closest('.barra-fija') || nav.parentElement;
      const items = [...nav.querySelectorAll('.pasos-item')].filter(visible);
      if (items.length) {
        const izq = items[0].getBoundingClientRect().left, der = items[items.length - 1].getBoundingClientRect().right;
        const bb = barra.getBoundingClientRect();
        const centro = (izq + der) / 2, centroBarra = (bb.left + bb.right) / 2;
        if (nav.scrollWidth <= nav.clientWidth + 1 && Math.abs(centro - centroBarra) > 12) r.push(['pasos-corridos', `la barra de pasos queda ${Math.round(centro - centroBarra)} px fuera del centro de su franja (${Math.round(bb.width)} px de ancho)`]);
        const actual = barra.querySelector('.pasos-actual');
        if (actual && visible(actual) && nav.scrollWidth <= nav.clientWidth + 1) {
          const range = document.createRange(); range.selectNodeContents(actual); const t = range.getBoundingClientRect();
          if (getComputedStyle(actual).textAlign === 'center' && Math.abs((t.left + t.right) / 2 - centro) > 12) r.push(['pasos-corridos', `«${actual.textContent.trim()}» queda ${Math.round((t.left + t.right) / 2 - centro)} px fuera del centro de los círculos`]);
        }
      }
      for (const btn of nav.querySelectorAll('.pasos-btn')) {
        const bol = btn.querySelector('.pasos-bolita'), etq = btn.querySelector('.pasos-etq');
        if (!bol || !etq || !visible(bol) || !visible(etq)) continue;
        const range = document.createRange(); range.selectNodeContents(etq); const t = range.getBoundingClientRect(); const c = bol.getBoundingClientRect();
        const d = (t.left + t.right) / 2 - (c.left + c.right) / 2;
        if (Math.abs(d) > 3) r.push(['pasos-corridos', `el círculo «${bol.textContent.trim()}» queda ${Math.round(d)} px fuera del centro de su etiqueta «${etq.textContent.trim()}»`]);
      }
    }
  }

  // 3 · Columna angosta (sólo computadora)
  if (vw >= 1024) {
    for (const el of document.querySelectorAll('p, li, dd, td, .aviso-texto')) {
      if (!visible(el)) continue;
      // Si el elemento se compone sólo de renglones propios (hijos en bloque, sin texto suelto), se mide el más largo: varios
      // renglones cortos no son un párrafo apretado (los pasos del grupo: nombre, fecha y qué pasa; bloque 200)
      const limpia = (n) => (n.textContent || '').replace(/\s+/g, ' ').trim();
      const hijos = [...el.childNodes].filter((n) => limpia(n));
      const enRenglones = hijos.length > 1 && hijos.every((n) => n.nodeType === 1 && getComputedStyle(n).display === 'block');
      const texto = enRenglones ? hijos.map(limpia).sort((x, y) => y.length - x.length)[0] : limpia(el);
      if (texto.length < 90) continue;
      const b = el.getBoundingClientRect();
      if (b.width < 220 && !el.closest('.pasos, .barra-fija, nav, .visor, [role=dialog], .modal, .menu-pruebas, .tabla, table')) r.push(['columna-angosta', `${nombre(el)}: ${texto.length} letras en ${Math.round(b.width)} px de ancho`]);
    }
  }

  // 4 · Letra por letra
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n.textContent.trim();
    if (t.length < 6 || !n.parentElement || !visible(n.parentElement)) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    const rects = [...range.getClientRects()].filter((x) => x.width > 0);
    if (rects.length >= 4 && rects.length >= t.length / 3 && rects.every((x) => x.width < 30)) r.push(['letra-por-letra', `«${t.slice(0, 40)}» en ${rects.length} renglones (${nombre(n.parentElement).slice(0, 60)})`]);
  }

  // 6 · Aviso cortado (reporte de Liber del 19/12/2026): en una rejilla, un aviso que empieza donde empieza lo que tiene
  //     debajo pero termina mucho antes (los avisos de la cita a media columna sobre un formulario a todo lo ancho)
  for (const p of document.querySelectorAll('body *')) {
    if (!visible(p) || !getComputedStyle(p).display.includes('grid')) continue;
    // Los hijos de un envoltorio con display: contents (.visor-area) también son celdas de la rejilla
    const celdas = (el) => [...el.children].flatMap((h) => (getComputedStyle(h).display === 'contents' ? celdas(h) : [h]));
    const hijos = celdas(p).filter((h) => visible(h) && !['absolute', 'fixed'].includes(getComputedStyle(h).position));
    for (const a of hijos) {
      const aviso = a.matches('.aviso') ? a : [...a.querySelectorAll('.aviso')].find(visible);
      if (!aviso) continue;
      const ba = a.getBoundingClientRect();
      // Lo de abajo: lo que empieza en su mismo borde izquierdo o, si el aviso está solo en su renglón, lo que le queda debajo
      const solo = !hijos.some((o) => o !== a && Math.min(o.getBoundingClientRect().bottom, ba.bottom) - Math.max(o.getBoundingClientRect().top, ba.top) > 4);
      const debajo = hijos.filter((o) => { const c = o.getBoundingClientRect(); return o !== a && c.top >= ba.bottom - 2 && (Math.abs(c.left - ba.left) < 3 || (solo && c.left < ba.right && c.right > ba.left)); })
        .sort((x, y) => x.getBoundingClientRect().top - y.getBoundingClientRect().top)[0];
      if (!debajo) continue;
      const bd = debajo.getBoundingClientRect();
      if (bd.right - ba.right > 100 || ba.left - bd.left > 100) r.push(['aviso-cortado', `${nombre(aviso).slice(0, 70)} mide ${Math.round(ba.width)} px y lo de abajo, ${Math.round(bd.width)} px (${nombre(debajo).slice(0, 50)})`]);
    }
  }

  // 5 · Desborde horizontal
  const de = document.documentElement;
  if (de.scrollWidth > de.clientWidth + 1) {
    let peor = null;
    for (const el of document.querySelectorAll('body *')) { if (!visible(el)) continue; const b = el.getBoundingClientRect(); if (b.right > de.clientWidth + 1 && (!peor || b.right > peor[1])) peor = [el, b.right]; }
    r.push(['desborde', `la página mide ${de.scrollWidth} px en una pantalla de ${de.clientWidth}${peor ? `; lo más ancho: ${nombre(peor[0])}` : ''}`]);
  }
  return r;
}

const navegador = navegadorSinGoogle(await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}));
const hallazgos = [];
let pantallas = 0;
const todos = [...ESTADOS.map(([n, ruta, sesion]) => [n, ruta, sesion, null]), ...INTERACTIVOS];
for (const [vistaNombre, vista] of Object.entries(VISTAS)) {
  for (const [nombre, ruta, sesion, prepara] of todos) {
    if (SOLO && !SOLO.test(nombre)) continue;
    const contexto = await navegador.newContext(vista);
    if (sesion) await contexto.addInitScript((id) => { try { localStorage.setItem('apd.sesion', JSON.stringify({ id })); } catch (e) { /* sin almacenamiento */ } }, sesion);
    const page = await contexto.newPage();
    page.on('dialog', (d) => d.accept().catch(() => {}));
    try {
      await page.goto(BASE + ruta, { waitUntil: 'networkidle' });
      await page.waitForTimeout(500);
      if (prepara) await prepara(page);
      pantallas++;
      const vistos = new Set();
      for (const [tipo, detalle] of await page.evaluate(revisa)) {
        const k = tipo + detalle; if (vistos.has(k)) continue; vistos.add(k);
        hallazgos.push({ estado: nombre, vista: vistaNombre, tipo, detalle });
      }
      if (SALIDA) await page.screenshot({ path: join(SALIDA, `${nombre}-${vistaNombre}.png`), fullPage: true });
    } catch (e) {
      hallazgos.push({ estado: nombre, vista: vistaNombre, tipo: 'no-se-pudo-revisar', detalle: e.message.split('\n')[0] });
    }
    await contexto.close();
  }
}
await navegador.close();

for (const h of hallazgos) console.log(`MAL [${h.tipo}] ${h.estado} · ${h.vista}: ${h.detalle}`);
console.log(`\n${pantallas} pantallas revisadas (${todos.length} estados × ${Object.keys(VISTAS).length} anchos); ${hallazgos.length} acomodos por revisar.`);
if (SALIDA) writeFileSync(join(SALIDA, 'hallazgos.json'), JSON.stringify(hallazgos, null, 1));
process.exit(hallazgos.length ? 1 : 0);
