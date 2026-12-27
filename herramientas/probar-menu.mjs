// MENÚ DE PRUEBAS · pasa con «Siguiente» por todo lo que ofrece (todas las pantallas, todos los casos y el trámite de
// principio a fin), en teléfono y en computadora, como pide el estándar «menu-de-pruebas» (sección 8). Falla si una parada:
//   · no abre la pantalla o la persona que dice; · da un error en la consola; · queda vacía o se sale a lo ancho;
//   · deja la barra fuera de la vista; o si la configuración tiene problemas (MenuPruebas.comprobar los dice en la consola)
//   o hay una página del sitio sin parada.
// El recorrer.mjs del estándar no sirve tal cual aquí: busca [data-accion=siguiente] en toda la página y choca con el
// «Siguiente» de los formularios (propuesta P259).
//
// Uso: node herramientas/probar-menu.mjs <url-base> [carpeta-para-capturas-y-textos]      (npm run probar-menu)
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { navegadorSinGoogle } from './sin-google.mjs';
import { MENU, abreMenu, accionDelMenu, menuListo } from './menu-pruebas.mjs';

const BASE = (process.argv[2] || 'http://localhost:8765/').replace(/\/?$/, '/');
const CARPETA = process.argv[3] || null;
if (CARPETA) mkdirSync(CARPETA, { recursive: true });
const EQUIPOS = [['telefono', 375, 740], ['computadora', 1280, 800]];
const problemas = [];
let vistas = 0;

async function recorre(navegador, [equipo, width, height], n) {
  const contexto = await navegador.newContext({ viewport: { width, height }, locale: 'es-MX', timezoneId: 'America/Mexico_City' });
  const pagina = await contexto.newPage();
  let aqui = 'al abrir';
  const anota = (x) => problemas.push(`${equipo} · ${aqui}: ${x}`);
  pagina.on('pageerror', (e) => anota(e.message));
  pagina.on('console', (m) => { if (m.type() === 'error') anota(m.text().split('\n').slice(0, 6).join(' ')); });
  pagina.on('dialog', (d) => d.accept());
  const menu = pagina.locator('[data-menu-de-pruebas]');
  const lista = async () => { await menu.locator('.barra').waitFor({ timeout: 15000 }); };
  await pagina.goto(`${BASE}index.html`);
  await lista();
  const r = (await pagina.evaluate(() => MenuPruebas.recorridos()))[n];
  const textos = [];
  for (const [j, p] of r.paradas.entries()) {
    aqui = `${r.nombre}, ${j + 1} de ${r.paradas.length} (${p.nombre})`;
    try {
      const carga = pagina.waitForEvent('load', { timeout: 15000 });
      if (j) await menu.locator('[data-accion=siguiente]').click();
      else {
        await menu.locator('[data-accion=menu]').click();
        await menu.locator('dialog').getByRole('button', { name: /^Elegir qué recorrer/ }).click();
        await menu.locator('dialog .lista .opcion').nth(n).click();
      }
      await carga;
      await lista();
      await pagina.waitForFunction((w) => { const e = MenuPruebas.estado(); return e.pantalla === w.pantalla && e.persona === w.persona; }, p, { timeout: 4000 }).catch(() => {});
      await pagina.waitForTimeout(200);
      const ve = await pagina.evaluate(() => {
        const barra = document.querySelector('[data-menu-de-pruebas]').shadowRoot.querySelector('.barra').getBoundingClientRect();
        const nota = document.querySelector('[data-menu-de-pruebas-nota]').shadowRoot.querySelector('.nota');
        const principal = document.querySelector('main');
        return { ...MenuPruebas.estado(), sobra: document.documentElement.scrollWidth - innerWidth, arriba: barra.top, alto: barra.height,
          franja: innerWidth >= 1024 && document.querySelector('[data-sesion-personal]') ? document.querySelector('.entorno-pruebas').getBoundingClientRect().height : 0,
          fallo: /no se pudo abrir/.test(nota.textContent), texto: principal ? principal.innerText.trim() : '', donde: location.pathname.split('/').pop() + location.search };
      });
      vistas++;
      if (ve.fallo) anota('no se pudo abrir');
      if (ve.pantalla !== p.pantalla || ve.persona !== p.persona) anota(`abrió «${ve.pantalla}» como «${ve.persona}»; debía ser «${p.pantalla}» como «${p.persona}»`);
      if (/=(&|$)/.test(ve.donde)) anota(`la dirección quedó sin folio o número: ${ve.donde}`);
      if (!ve.texto) anota('la pantalla quedó vacía');
      if (ve.sobra > 0) anota(`se sale ${ve.sobra} px a lo ancho`);
      if (ve.arriba < 0 || ve.alto < 44 || ve.alto > 70) anota(`la barra no está en su lugar (arriba ${ve.arriba}, alto ${ve.alto})`);
      if (ve.franja > 30) anota(`la franja amarilla ocupa más de un renglón (${ve.franja} px)`);
      textos.push(`## ${p.nombre} [${p.persona}] ${ve.donde}\nPRUEBA: ${p.prueba}\nDEBE: ${p.debe}\n${ve.texto.replace(/\s+/g, ' ').slice(0, 1500)}\n`);
      if (CARPETA) await pagina.screenshot({ path: `${CARPETA}/${equipo}-${r.clave}-${String(j + 1).padStart(2, '0')}.png` });
    } catch (e) { anota(e.message.split('\n')[0]); }
  }
  if (CARPETA) writeFileSync(`${CARPETA}/${equipo}-${r.clave}.txt`, textos.join('\n'));
  await contexto.close();
  return r.paradas;
}

/* Lo que dicen dos paradas del trámite se puede hacer: la cita se atiende desde cero (no una ya cotejada) y la factura
   ficticia del menú se lee y se registra */
async function cumple(navegador) {
  const pagina = await navegador.newPage({ viewport: { width: 375, height: 740 } });
  const anota = (x) => problemas.push(`Un trámite de principio a fin: ${x}`);
  try {
    await pagina.goto(`${BASE}index.html`);
    await menuListo(pagina);
    const paradas = await pagina.evaluate(() => MenuPruebas.recorridos().find((r) => r.clave === 'tramite').paradas);
    for (const clave of ['cotejo', 'factura']) {
      await abreMenu(pagina);
      await pagina.locator(MENU).getByRole('button', { name: /^Elegir qué recorrer/ }).click();
      await pagina.locator(`${MENU} .lista .opcion`).nth(2).click();
      await pagina.waitForURL(/cuenta\.html/);
      await menuListo(pagina);
      await pagina.locator('[data-menu-de-pruebas] .barra select').selectOption({ index: paradas.findIndex((p) => p.pantalla === clave) });
      await pagina.waitForURL(new RegExp(`${clave}\\.html`));
      if (clave === 'cotejo') {
        await pagina.click('[data-atender-simulada]');
        if (!(await pagina.locator('form [data-paso]').first().locator('input[type="radio"]').count())) anota('la cita no empieza por comprobar a la persona');
        if (/coincidió|pausa/i.test(await pagina.locator('main').innerText())) anota('la cita ya estaba cotejada en parte');
      } else {
        await accionDelMenu(pagina, 'Cargar una factura ficticia');
        await pagina.locator('main').getByText('Leído del XML').waitFor();
        await pagina.click('#factura [data-accion="enviar"]');
        await pagina.locator('#factura').waitFor({ state: 'hidden' });
      }
    }
  } catch (e) { anota(e.message.split('\n').slice(0, 4).join(' ')); }
  await pagina.close();
}

const navegador = navegadorSinGoogle(await chromium.launch());
try {
  const tareas = EQUIPOS.flatMap((e) => [0, 1, 2].map((n) => recorre(navegador, e, n)));
  await Promise.all(tareas);
  await cumple(navegador);
  // Toda página del sitio tiene su parada: una pantalla nueva entra al menú en el mismo cambio (capacitacion.html sólo
  // manda a «Grupos» con el perfil de Capacitación)
  const pagina = await navegador.newPage();
  await pagina.goto(`${BASE}app/pruebas.config.js`);
  const config = await pagina.evaluate(() => document.body.innerText);
  for (const f of readdirSync(new URL('../sitio/', import.meta.url)).filter((x) => x.endsWith('.html') && x !== 'capacitacion.html')) {
    if (!new RegExp(`['\`](?:fija-)?${f.replace('.', '\\.')}[?'\`]`).test(config.split('const archivoDe')[0])) problemas.push(`${f}: no tiene parada en el menú de pruebas (app/pruebas.config.js)`);
  }
} finally { await navegador.close(); }
for (const x of problemas) console.log(`MAL  ${x}`);
console.log(`${vistas} paradas vistas; ${problemas.length ? `${problemas.length} problema(s)` : 'todas correctas'}.`);
process.exit(problemas.length ? 1 : 0);
