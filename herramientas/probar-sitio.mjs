// PRUEBAS DEL SITIO (etapa 1, pantallas de la persona solicitante) con Playwright, en teléfono (390 px) y
// escritorio (1280 px). Recorre los caminos principales sobre los datos ficticios y falla si:
//   · hay errores en la consola o excepciones en la página;
//   · la página se desborda a lo ancho;
//   · una pantalla no muestra lo que debe (acuse, estados, observaciones, resultado de verificación).
//
// Uso:  node herramientas/probar-sitio.mjs <url-base> [carpeta-de-capturas]
//   p. ej. con `npm run probar-sitio`, que sirve sitio/ mientras dura (herramientas/con-servidor.sh)
//          node herramientas/probar-sitio.mjs http://localhost:8765/ verificacion/capturas
// Requiere `npm install` (Playwright como dependencia de desarrollo) y un Chromium de Playwright.

import { chromium } from 'playwright';
import { navegadorSinGoogle, GOOGLE_BLOQUEO } from './sin-google.mjs';
import { readFileSync, readdirSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { cfdiFicticio } from './cfdi-ficticio.mjs';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
// Zona horaria del navegador fija, la de la Ciudad de México (auditoría 2026-10-19, B8-03): las pruebas no dependen de
// la zona de la máquina. La pasada «fechas» repite «Mis trámites» y «Verificar» en UTC.
const ZONA = 'America/Mexico_City';
const BASE = (process.argv[2] || 'http://localhost:8765/').replace(/\/?$/, '/');
const CAPTURAS = process.argv[3] ? resolve(raiz, process.argv[3]) : null;
if (CAPTURAS) mkdirSync(CAPTURAS, { recursive: true });

const datos = JSON.parse(readFileSync(join(raiz, 'datos/ficticios.json'), 'utf8'));
await import('../sitio/formkit/js/validaciones.config.js'); // la misma regla nombre ↔ CURP del formulario (prefijoCurp)
await import('../sitio/app/casos-prueba.js'); // los casos de prueba del menú (se comprueba que todos encuentran persona)
const ALFABETO = '0123456789ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';
const conDigito = (b) => { let s = 0; for (let i = 0; i < 17; i++) s += ALFABETO.indexOf(b[i]) * (18 - i); return b + String((10 - (s % 10)) % 10); };
// Persona nueva ficticia, con CURP coherente con su nombre y su fecha de nacimiento
const NUEVA = { nombre: 'Nadia', primer_apellido: 'Ejemplo', segundo_apellido: 'Simulado', nacimiento: '1999-12-30' };
NUEVA.curp = conDigito(globalThis.FORMKIT_VALIDACIONES.prefijoCurp({ nombre: NUEVA.nombre, primer: NUEVA.primer_apellido, segundo: NUEVA.segundo_apellido }, NUEVA.nacimiento, 'M', 'NE') + '0');
const otroDigito = (c) => c.slice(0, 17) + String((Number(c[17]) + 1) % 10);
// Fecha de nacimiento de una persona ficticia: está en su CURP (homoclave 0 = nacida antes de 2000)
const dma = (iso) => iso.split('-').reverse().join('/'); // la fecha se escribe día/mes/año (decisión 2026-10-16)
const nacimientoDe = (p) => `19${p.curp.slice(4, 6)}-${p.curp.slice(6, 8)}-${p.curp.slice(8, 10)}`;
const CONTRASENA = 'Prueba-ficticia-2026';
const FINALES = ['acreditada', 'no_acreditada', 'sin_derecho_examen', 'cancelada', 'concluida_sin_atender', 'rechazada'];

// ── Personas para cada camino, elegidas de los datos (no fijadas a mano) ──
const persona = (id) => datos.solicitante.find((p) => p.id === id);
// Persona con cuenta activa cuya solicitud más reciente dice que trabaja para una empresa (la adscripción es de cada
// solicitud desde el 2026-12-11): para «Mi perfil» y para la adscripción que propone una solicitud nueva
const ultimaConAdscripcion = (p) => datos.solicitud.filter((s) => s.solicitante_id === p.id && s.adscripcion)
  .sort((a, b) => String(b.creada_en).localeCompare(String(a.creada_en)))[0];
const CON_ORG = datos.solicitante.find((p) => p.estado === 'activa' && (ultimaConAdscripcion(p) || {}).adscripcion === 'privada');
const conObs = datos.solicitud.find((s) => s.estado === 'con_observaciones');
const ultimaDe = (p, tipo) => datos.acreditacion.filter((a) => a.solicitante_id === p.id && a.tipo_acreditacion === tipo).sort((a, b) => b.emitida_en.localeCompare(a.emitida_en))[0];
const tieneActiva = (p, tipo) => datos.solicitud.some((s) => s.solicitante_id === p.id && s.tipo_acreditacion === tipo && !FINALES.includes(s.estado));
// Del padrón migrado, sin cuenta, con su poda en periodo de renovación: activa su cuenta y renueva
const renovable = datos.solicitante.find((p) => {
  const poda = ultimaDe(p, 'poda');
  return p.estado === 'sin_activar' && poda && ['por_vencer', 'vencida_renovable'].includes(datos.estado_acreditacion[poda.numero]) && !tieneActiva(p, 'poda');
});
// Con poda vigente y sin dictaminador: puede pedir dictaminador nueva. Desde la sesión de trabajo del 23/10/2026, con la
// poda al menos 2 años consecutivos: la cadena sin cortes (cada renovación a más tardar 12 meses después del vencimiento
// de la anterior, como apd.poda_continua_desde) empieza hace 2 años o más
const masMeses = (iso, n) => { const [a, m, d] = iso.split('-').map(Number); const t = a * 12 + m - 1 + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`; };
function podaDesde(p) {
  const podas = datos.acreditacion.filter((a) => a.solicitante_id === p.id && a.tipo_acreditacion === 'poda' && a.emitida_en <= datos.fecha_corte).sort((a, b) => b.emitida_en.localeCompare(a.emitida_en));
  if (!podas.length || podas[0].vence_en < datos.fecha_corte) return null;
  let desde = podas[0].emitida_en;
  for (const a of podas.slice(1)) { if (desde <= masMeses(a.vence_en, 12)) desde = a.emitida_en < desde ? a.emitida_en : desde; else break; }
  return desde;
}
// Una persona activa, sin trámite, que puede iniciar una solicitud: sin la poda vigente por más de un mes (antes de los
// 30 días previos al vencimiento no se renueva). Desde la
// sesión del 23/10 hay personas con la poda vigente que no pueden pedir nada todavía (dos años de poda): la primera por
// CURP (poda-con-corte) sólo ve por qué
const SIN_TRAMITE = datos.solicitante.find((p) => p.estado === 'activa' && !datos.solicitud.some((s) => s.solicitante_id === p.id)
  && !datos.acreditacion.some((a) => a.solicitante_id === p.id && a.tipo_acreditacion === 'poda' && a.vence_en > masMeses(datos.fecha_corte, 1)));
const paraDictaminador = datos.solicitante.find((p) => {
  const poda = ultimaDe(p, 'poda');
  const desde = podaDesde(p);
  // Sin ninguna solicitud de dictaminador (también cerrada: la rechazada es la del caso «Rechazado por perfil»)
  return p.estado === 'activa' && poda && datos.estado_acreditacion[poda.numero] === 'vigente' && desde && desde <= masMeses(datos.fecha_corte, -24)
    && !ultimaDe(p, 'dictaminador') && !datos.solicitud.some((s) => s.solicitante_id === p.id && s.tipo_acreditacion === 'dictaminador');
});
const inscrita = datos.solicitud.find((s) => s.estado === 'inscrita');
// Una cita de cotejo sencilla: una sola cita, pendiente (los casos del menú traen citas nuevas y pausas)
const citaSencilla = (s) => datos.cita.filter((c) => c.solicitud_id === s.id).length === 1 && datos.cita.some((c) => c.solicitud_id === s.id && c.resultado === 'pendiente');
const conCita = datos.solicitud.find((s) => s.estado === 'validada_en_linea' && s.cita_en && citaSencilla(s));
const vigente = datos.verificacion_publica.find((v) => v.situacion === 'Vigente');
const noVigente = datos.verificacion_publica.find((v) => v.situacion !== 'Vigente');

const PDF = { name: 'documento.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n% documento ficticio de prueba\n%%EOF\n') };
// XML de la factura (bloque 2 de facturación): ficticio, a público en general y por más de cualquier cuota, salvo que se
// pida otra cosa. En el cotejo los datos de la factura se leen de él (ya no se capturan)
const xmlFactura = ({ folio = crypto.randomUUID(), rfc = 'XAXX010101000', nombre = 'PUBLICO EN GENERAL', total = 99999, metodo = 'PUE' } = {}) =>
  ({ name: 'factura.xml', mimeType: 'text/xml', buffer: Buffer.from(cfdiFicticio({ folio: String(folio).toUpperCase(), rfcReceptor: rfc, nombre, total, metodo })) });
async function cargaFactura(pg, o) {
  await pg.setInputFiles('[data-campo="factura_xml"] [data-archivos] > input[type="file"]', xmlFactura(o));
  await pg.waitForSelector('[data-campo="factura_xml"] .lista-arch li[data-estado="listo"]');
}
// Lo que el cotejo guarda de la factura leída del XML, para los registros directos (APD_PERSONAL.guardaCotejo)
const datosFactura = (ff) => ({ factura_folio_fiscal: String(ff).toUpperCase(), factura_rfc: 'XAXX010101000', factura_razon_social: 'PUBLICO EN GENERAL', factura_total: 99999, factura_metodo_pago: 'PUE' });
// Fotografía ficticia: un PNG gris de 400 × 500 px (el estándar pide al menos 320 × 240), hecho aquí mismo
function pngFicticio(ancho = 400, alto = 500) {
  const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)); } return ~c >>> 0; };
  const bloque = (tipo, datos) => {
    const t = Buffer.from(tipo, 'ascii'); const l = Buffer.alloc(4); l.writeUInt32BE(datos.length);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(Buffer.concat([t, datos]))); return Buffer.concat([l, t, datos, c]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(ancho, 0); ihdr.writeUInt32BE(alto, 4); ihdr[8] = 8; ihdr[9] = 0;
  const filas = Buffer.alloc((ancho + 1) * alto, 0x9a); for (let y = 0; y < alto; y++) filas[y * (ancho + 1)] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), bloque('IHDR', ihdr), bloque('IDAT', deflateSync(filas)), bloque('IEND', Buffer.alloc(0))]);
}
const FOTO = { name: 'foto-ficticia.png', mimeType: 'image/png', buffer: pngFicticio() };
async function cargaFoto(page) {
  await page.setInputFiles('[data-campo="foto"] [data-archivos] > input[type="file"]:not([data-entrada-camara])', FOTO);
  await page.waitForSelector('[data-campo="foto"] .lista-arch li[data-estado="listo"]');
}

let fallas = 0;
let total = 0;
const bien = (m) => { total++; console.log(`BIEN  ${m}`); };
const mal = (m) => { total++; fallas++; console.log(`MAL   ${m}`); };
const comprueba = (cond, m) => (cond ? bien(m) : mal(m));

// Marca una casilla u opción y comprueba que quedó marcada; si el clic llegó antes de que la pregunta estuviera lista (una
// condición que todavía se está mostrando, en una máquina lenta como la de GitHub), espera y lo intenta otra vez
async function marcar(page, sel, intentos = 4) {
  for (let i = 1; ; i++) {
    try { await page.check(sel, { force: true }); if (await page.isChecked(sel)) return; } catch (e) { if (i >= intentos) throw e; }
    if (i >= intentos) throw new Error(`no quedó marcada: ${sel}`);
    await page.waitForTimeout(250 * i);
  }
}
async function captura(page, nombre) {
  if (CAPTURAS) await page.screenshot({ path: join(CAPTURAS, `${nombre}.png`), fullPage: true });
  await conAire(page, nombre);
}
async function sinDesborde(page, donde) {
  const ok = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  comprueba(ok, `${donde}: sin desborde horizontal`);
  await conAire(page, donde);
}
/* Ningún botón visible pegado al borde de la caja que lo contiene (tarjeta, diálogo, ficha…): al menos 8 px de aire
   (caso que reportó Liber: «Ir a mis trámites» pegado a la orilla del acuse). La caja es el ancestro más cercano con
   borde o sombra. Se excluyen el botón fijo del menú de pruebas y el distintivo de versión. */
async function conAire(page, donde) {
  const pegados = await page.evaluate(() => {
    const MIN = 8;
    const caja = (e) => {
      for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) {
        const c = getComputedStyle(a);
        if (parseFloat(c.borderTopWidth) > 0 && parseFloat(c.borderRightWidth) > 0 && parseFloat(c.borderBottomWidth) > 0 && parseFloat(c.borderLeftWidth) > 0) return a;
        if (c.boxShadow && c.boxShadow !== 'none' && a.tagName !== 'INPUT') return a;
        if (a.tagName === 'DIALOG') return a;
      }
      return null;
    };
    const fuera = [];
    for (const b of document.querySelectorAll('.btn, button')) {
      if (b.closest('.menu-pruebas-boton, #version-sia, .solo-lector') || b.matches('.menu-pruebas-boton')) continue;
      const r = b.getBoundingClientRect();
      if (!r.width || !r.height || getComputedStyle(b).visibility === 'hidden') continue;
      const k = caja(b);
      if (!k) continue;
      const q = k.getBoundingClientRect();
      const c = getComputedStyle(k);
      const izq = r.left - q.left - parseFloat(c.borderLeftWidth), der = q.right - parseFloat(c.borderRightWidth) - r.right;
      const arr = r.top - q.top - parseFloat(c.borderTopWidth), aba = q.bottom - parseFloat(c.borderBottomWidth) - r.bottom;
      // En una caja con desplazamiento propio (el menú de pruebas) lo de arriba y abajo depende del desplazamiento
      const m = k.scrollHeight > k.clientHeight + 1 ? Math.min(izq, der) : Math.min(izq, der, arr, aba);
      if (m < MIN) fuera.push(`«${(b.textContent || b.getAttribute('aria-label') || '').trim().slice(0, 30)}» (${Math.round(m)} px de ${k.className || k.tagName.toLowerCase()})`);
    }
    return [...new Set(fuera)];
  });
  comprueba(pegados.length === 0, `${donde}: botones con aire dentro de su caja${pegados.length ? ': ' + pegados.join('; ') : ''}`);
}
/* Menú de pruebas (decisión de Liber del 11/12/2026): entra con un caso. Del personal, «Entrar como personal» y su tarea;
   de una persona, «Ir a una etapa del trámite»: 1. la etapa, 2. la situación, 3. «Entrar como…» */
async function entraComoCaso(page, clave) {
  if (!(await page.isVisible('dialog.menu-pruebas[open]'))) await page.click('.menu-pruebas-boton');
  if (APD_CASOS_PRUEBA.perfilDe(clave) === 'personal') {
    await page.click('dialog.menu-pruebas [data-tarea="personal"]');
    await page.click(`dialog.menu-pruebas [data-caso="${clave}"]`);
    return;
  }
  await page.click('dialog.menu-pruebas [data-tarea="etapa"]');
  await page.click(`dialog.menu-pruebas [data-etapa="${APD_CASOS_PRUEBA.etapaDe(clave)}"]`);
  await page.check(`#menu-pruebas-caso-${clave}`);
  await page.click('dialog.menu-pruebas [data-entrar]');
}
/* Los casos que ofrece el menú, etapa por etapa y en el personal */
async function casosDelMenu(page) {
  await page.click('.menu-pruebas-boton');
  const claves = [];
  await page.click('dialog.menu-pruebas [data-tarea="etapa"]');
  const etapas = await page.locator('dialog.menu-pruebas [data-etapa]').evaluateAll((l) => l.map((b) => b.dataset.etapa));
  for (const n of etapas) {
    await page.click(`dialog.menu-pruebas [data-etapa="${n}"]`);
    claves.push(...await page.locator('input[name="menu-pruebas-caso"]').evaluateAll((l) => l.map((x) => x.value)));
    await page.click('dialog.menu-pruebas >> text=‹ Cambiar de etapa');
  }
  await page.click('dialog.menu-pruebas >> text=‹ Volver');
  await page.click('dialog.menu-pruebas [data-tarea="personal"]');
  claves.push(...await page.locator('dialog.menu-pruebas [data-caso]').evaluateAll((l) => l.map((b) => b.dataset.caso)));
  return { etapas, claves };
}

async function entra(page, curp) {
  await page.goto(BASE + 'entrar.html');
  await page.fill('#curp', curp);
  await page.fill('#contrasena', CONTRASENA);
  await page.click('[data-accion="enviar"]');
  await page.waitForURL(/tramites\.html/);
  await page.waitForSelector('[data-solicitudes] .ficha, [data-solicitudes] .vacio');
}
/* Abre el cotejo de una cita. Una cita de un día que todavía no llega se atiende ese día (auditoría «intentar romperlo»,
   F2 A6): en la prueba, como la fecha simulada no avanza, se atiende «como si fuera su día» */
async function abreCotejo(page, folio) {
  await page.goto(BASE + `cotejo.html?folio=${folio}`);
  await page.waitForSelector('#formulario:not([hidden]), [data-futura]:not([hidden])');
  if (await page.isVisible('[data-atender-simulada]')) await page.click('[data-atender-simulada]');
  await page.waitForSelector('#formulario:not([hidden])');
}
const pasoVisible = 'section[data-paso]:not([hidden])';
// Paso 1 dividido en «Trámite» y «Tu perfil» (ficha D4, 14/12/2026): la adscripción y los estudios están en el segundo paso.
// Si la solicitud está en «Trámite», pasa a «Tu perfil»; si ya está ahí (o más adelante), no hace nada.
async function aPerfil(page) {
  await page.waitForSelector(pasoVisible);
  await page.waitForFunction(() => document.getElementById('tramite') && document.getElementById('tramite').value, null, { timeout: 5000 }).catch(() => {});
  const titulo = await page.$eval(pasoVisible, (p) => p.dataset.titulo || '');
  if (titulo !== 'Trámite') return;
  await page.click(`${pasoVisible} [data-accion="siguiente"]`);
  await page.waitForFunction(() => document.querySelector('section[data-paso]:not([hidden])')?.dataset.titulo === 'Tu perfil');
}
async function siguiente(page) {
  // La adscripción es obligatoria en el primer paso; donde la prueba no la revisa, se responde «No»
  const sinAdscripcion = await page.$(`${pasoVisible} [data-campo="adscrito"]:not(:has(input:checked))`);
  if (sinAdscripcion) await page.check('input[name="adscrito"][value="no"]', { force: true });
  // Los estudios se preguntan en poda y en dictaminador; donde la prueba no los revisa, preparatoria
  if (await page.isVisible(`${pasoVisible} #nivel_estudios`) && !(await page.inputValue('#nivel_estudios'))) await page.selectOption('#nivel_estudios', 'preparatoria');
  // La factura (decisión 2026-12-11): donde la prueba no la revisa, «a su nombre», con la constancia si aún no la cargó
  if (await page.$(`${pasoVisible} [data-campo="factura_datos"]:not(:has(input:checked))`)) {
    await page.check('input[name="factura_datos"][value="si"]', { force: true });
    for (const c of await page.$$(`${pasoVisible} [data-campo$="_constancia_situacion_fiscal"]`)) {
      if (await c.isVisible() && !(await c.$('.lista-arch li'))) {
        await (await c.$('[data-archivos] > input[type="file"]')).setInputFiles(PDF);
        await c.waitForSelector('.lista-arch li');
      }
    }
  }
  await page.click(`${pasoVisible} [data-accion="siguiente"]`);
}
// Factura con sus datos fiscales (decisión 2026-12-11): si la pregunta está a la vista y sin responder, contesta «Sí», que pide
// la constancia, como hasta ahora
async function respondeFactura(page, valor = 'si') {
  const sinResponder = await page.$$eval(`${pasoVisible} input[name="factura_datos"]`, (els) => els.length > 0 && els[0].offsetParent !== null && !els.some((e) => e.checked));
  if (sinResponder) await page.check(`input[name="factura_datos"][value="${valor}"]`, { force: true });
}
async function cargaObligatorios(page) {
  await respondeFactura(page);
  const nombres = await page.$$eval(`${pasoVisible} [data-campo^="doc_"][data-requerido]`, (els) => els.filter((e) => e.offsetParent !== null).map((e) => e.dataset.campo));
  for (const n of nombres) {
    await page.setInputFiles(`[data-campo="${n}"] [data-archivos] > input[type="file"]`, PDF);
    await page.waitForSelector(`[data-campo="${n}"] .lista-arch li`);
  }
  return nombres.length;
}
// Adscripción (decisiones 2026-10-15; en el primer paso de la solicitud desde el 2026-12-11): cada respuesta abre sólo su
// pregunta, y al cambiarla se oculta lo que dependía de ella. Termina con «No, soy independiente».
async function revisaAdscripcion(page, t) {
  comprueba(!(await page.isVisible('[data-campo="tipo_adscripcion"]')), t('adscripción: el tipo no se pregunta hasta responder «Sí»'));
  comprueba(/independiente/.test(await page.textContent('[data-campo="adscrito"]')), t('adscripción: «No, soy independiente» es una respuesta explícita'));
  await page.check('input[name="adscrito"][value="si"]', { force: true });
  await page.check('input[name="tipo_adscripcion"][value="dependencia_cdmx"]', { force: true });
  await page.check('input[name="dependencia_cdmx"][value="sedema"]', { force: true });
  comprueba(await page.isVisible('[data-campo="direccion_sedema"]') && !(await page.isVisible('[data-campo="alcaldia"]')),
    t('adscripción: SEDEMA pregunta su Dirección General y nada más'));
  comprueba(await page.locator('input[name="direccion_sedema"][value="otro"]').count() === 0, t('adscripción: la Dirección General es una lista cerrada (sin «otra área»)'));
  const direcciones = await page.$$eval('input[name="direccion_sedema"]', (rs) => rs.map((r) => r.value).join(' '));
  comprueba(direcciones === 'dgsanpava dgcorenadr dgeira dgiva dgcpca dgzcfs', t('adscripción: Direcciones Generales en el orden que fijó Liber'));
  await page.check('input[name="tipo_adscripcion"][value="educativa"]', { force: true });
  await page.check('input[name="institucion_educativa"][value="otro"]', { force: true });
  comprueba(await page.isVisible('[data-campo="institucion_educativa_otra"]') && await page.locator('input[name="institucion_educativa"][value="unam"]').count() === 1,
    t('adscripción: institución educativa ofrece la UNAM y, si es otra, pide su nombre'));
  await page.check('input[name="tipo_adscripcion"][value="privada"]', { force: true });
  await page.fill('#empresa_nombre', 'jard');
  await page.waitForTimeout(300);
  const sugeridas = await page.locator('[data-campo="empresa_nombre"] .combo-lista li').count();
  comprueba(sugeridas > 0, t(`adscripción: el nombre de la empresa sugiere las ya registradas (${sugeridas})`));
  await page.check('input[name="tipo_adscripcion"][value="dependencia_cdmx"]', { force: true });
  await page.click(`${pasoVisible} [data-accion="siguiente"]`);
  comprueba(await page.locator('[data-campo="direccion_sedema"] .err:not(:empty)').count() > 0, t('adscripción: sin Dirección General no se pasa del paso'));
  await page.check('input[name="tipo_adscripcion"][value="alcaldia"]', { force: true });
  comprueba(await page.isVisible('[data-campo="alcaldia"]') && !(await page.isVisible('[data-campo="direccion_sedema"]')),
    t('adscripción: al cambiar a alcaldía se oculta la Dirección General y aparece la lista de alcaldías'));
  const alcaldias = await page.$$eval('#alcaldia option[value]:not([value=""])', (os) => os.map((o) => o.textContent));
  comprueba(alcaldias.length === 16 && alcaldias.join('|') === [...alcaldias].sort((x, y) => x.localeCompare(y, 'es')).join('|'),
    t('adscripción: las 16 alcaldías a la vista, en orden alfabético'));
  await page.check('input[name="adscrito"][value="no"]', { force: true });
  comprueba(!(await page.isVisible('[data-campo="alcaldia"]')) && !(await page.isVisible('[data-campo="tipo_adscripcion"]')),
    t('adscripción: con «No» se oculta todo lo que dependía de ella'));
}
// «Crea tu cuenta» va por pasos (decisión de Liber del 24/10/2026): se llena paso por paso con los datos correctos y, si se
// pide otra CURP, se regresa al primer paso a escribirla (regresar no valida); el envío (pulsaEnviar) la revisa. La fecha
// de nacimiento ya no se escribe: se toma de la CURP.
async function llenaCuenta(page, p, curp = p.curp) {
  await page.fill('#nombre', p.nombre);
  await page.fill('#primer_apellido', p.primer_apellido);
  await page.fill('#segundo_apellido', p.segundo_apellido || '');
  await page.fill('#curp', p.curp);
  await sigPaso(page);
  // Un correo, una cuenta: cada persona de la prueba, el suyo
  await page.fill('#correo', `${curp.toLowerCase()}@ejemplo.local`);
  await page.fill('#correo2', `${curp.toLowerCase()}@ejemplo.local`);
  await page.fill('#telefono', '0000000077');
  await sigPaso(page);
  await cargaFoto(page);
  await sigPaso(page);
  await page.fill('#contrasena', 'una frase larga de prueba');
  await page.fill('#contrasena2', 'una frase larga de prueba');
  await marcaCasillas(page);
  await sigPaso(page);
  if (curp !== p.curp) { await alPaso(page, 'Quién eres'); await page.fill('#curp', curp); }
}
// Con marcar(), que vuelve a intentar: en «regresos» la casilla se marcaba mientras la página aún recuperaba el borrador y
// a veces no quedaba («Clicking the checkbox did not change its state», 2 de 10 corridas el 23/10/2026; con la ruta de
// herramientas/sin-google.mjs, Playwright no usa la caché HTTP y las cargas tardan un poco más)
async function marcaCasillas(page) {
  for (const n of ['protesta', 'aviso', 'humano']) if (await page.$(`input[name="${n}"]`)) await marcar(page, `input[name="${n}"]`);
}

async function recorrido(navegador, ancho, alto, sufijo) {
  const contexto = await navegador.newContext({ timezoneId: ZONA, viewport: { width: ancho, height: alto } });
  const page = await contexto.newPage();
  const errores = [];
  page.on('console', (m) => { if (m.type() === 'error') errores.push(`${page.url()} · ${m.text()}`); });
  page.on('pageerror', (e) => errores.push(`${page.url()} · ${e.message}`));
  const t = (m) => `[${sufijo}] ${m}`;

  // Inicio
  await page.goto(BASE + 'index.html');
  await page.waitForSelector('[data-requisitos] details');
  comprueba(await page.locator('[data-requisitos] details').count() === 4, t('inicio: requisitos de los 4 cursos, desde el catálogo'));
  comprueba(/Versión de prueba 0\.\d+/.test(await page.textContent('#version-sia')), t('inicio: versión de prueba visible'));
  await sinDesborde(page, t('inicio'));
  await captura(page, `01-inicio-${sufijo}`);
  // Alta 1 de la auditoría integral: no se indexa y lo guardado caduca a los 7 días sin uso
  comprueba((await page.getAttribute('meta[name="robots"]', 'content')) === 'noindex, nofollow', t('inicio: los buscadores no indexan la prueba'));
  await page.evaluate(() => { localStorage.setItem('apd.perfiles', '{"x":{"telefono":"5500000000"}}'); localStorage.setItem('apd.prueba.ultimo_uso', String(Date.now() - 8 * 864e5)); });
  await page.reload();
  await page.waitForSelector('[data-requisitos] details');
  await page.waitForFunction(() => Number(localStorage.getItem('apd.prueba.ultimo_uso')) > Date.now() - 6e4);
  comprueba(await page.evaluate(() => localStorage.getItem('apd.perfiles') === null), t('lo guardado en el navegador se borra solo a los 7 días sin usar la prueba'));

  // Cuenta nueva, por pasos (decisión de Liber del 24/10/2026): «¿Quién eres?», «¿Cómo te avisamos?», «Tu fotografía»,
  // «Tu contraseña» y «Revisa y crea». Lo que antes se comprobaba al enviar la página entera se comprueba al pasar de paso.
  await page.goto(BASE + 'cuenta.html');
  await page.click(`${pasoVisible} [data-accion="siguiente"]`);
  comprueba(await page.locator('.resumen-errores, [aria-invalid="true"]').count() > 0 && await tituloPaso(page) === 'Quién eres', t('cuenta: «Siguiente» con el paso vacío muestra los errores y no avanza'));
  comprueba(await page.getAttribute('[data-campo="foto"] [data-entrada-camara]', 'capture') === 'user', t('cuenta: en el teléfono la cámara que se abre es la frontal'));
  await page.fill('#nombre', ''); await page.type('#nombre', 'maría josé');
  await page.fill('#primer_apellido', 'peña'); await page.fill('#curp', 'xaxx');
  comprueba(await page.inputValue('#nombre') === 'MARÍA JOSÉ' && await page.inputValue('#primer_apellido') === 'PEÑA' && await page.inputValue('#curp') === 'XAXX',
    t('cuenta: nombre, apellidos y CURP se escriben en mayúsculas al momento'));
  await page.fill('#nombre', NUEVA.nombre); await page.fill('#primer_apellido', NUEVA.primer_apellido); await page.fill('#segundo_apellido', NUEVA.segundo_apellido);
  await page.fill('#curp', NUEVA.curp); await page.press('#curp', 'Tab');
  // El sexo se toma de la CURP y se ve como un dato más, sin el recuadro de dato interno (decisión 2026-10-18)
  comprueba(['Mujer', 'Hombre'].includes(await page.inputValue('#sexo')) && await page.isVisible('#sexo')
    && await page.locator('[data-campo="sexo"] .nota-interna').count() === 0 && !(await page.$eval('[data-campo="sexo"]', (c) => c.hasAttribute('data-interno'))),
    t(`cuenta: el sexo se toma de la CURP y se ve como dato normal, sin recuadro de dato interno (${await page.inputValue('#sexo')})`));
  // La fecha de nacimiento también se toma de la CURP (decisión de Liber del 24/10/2026): de sólo lectura, en día/mes/año
  comprueba(await page.inputValue('#fecha_nacimiento') === dma(NUEVA.nacimiento) && await page.getAttribute('#fecha_nacimiento', 'readonly') !== null,
    t(`cuenta: la fecha de nacimiento se toma de la CURP, de sólo lectura (${await page.inputValue('#fecha_nacimiento')})`));
  await sigPaso(page);
  comprueba(await tituloPaso(page) === 'Cómo te avisamos', t('cuenta: con nombre y CURP correctos pasa a «¿Cómo te avisamos?»'));
  await page.fill('#correo', 'Nadia@Ejemplo.local');
  comprueba(await page.inputValue('#correo') === 'Nadia@Ejemplo.local', t('cuenta: el correo no se pasa a mayúsculas'));
  // La adscripción ya no se pregunta al crear la cuenta (decisión 2026-12-11): va en cada solicitud
  comprueba(await page.locator('[data-campo="adscrito"], [data-campo="tipo_adscripcion"]').count() === 0,
    t('cuenta: ya no pregunta la adscripción (va en cada solicitud)'));
  await page.fill('#correo', `${NUEVA.curp.toLowerCase()}@ejemplo.local`);
  await page.fill('#correo2', `${NUEVA.curp.toLowerCase()}@ejemplo.local`);
  await page.fill('#telefono', '0000000077');
  await sigPaso(page);
  // Sin fotografía no se pasa a la contraseña (antes: no se creaba la cuenta)
  await page.click(`${pasoVisible} [data-accion="siguiente"]`);
  comprueba(((await page.textContent('[data-campo="foto"] .err')) || '').length > 0 && await tituloPaso(page) === 'Tu fotografía', t('cuenta: sin fotografía de frente no se avanza (no se crea la cuenta)'));
  await page.setInputFiles('[data-campo="foto"] [data-archivos] > input[type="file"]:not([data-entrada-camara])', PDF);
  comprueba(await page.locator('[data-campo="foto"] [data-rechazos] *').count() > 0, t('cuenta: una fotografía en PDF se rechaza con su motivo'));
  await cargaFoto(page);
  await sigPaso(page);
  comprueba(/^Escribe otra vez tu contraseña/.test(await page.textContent('label[for="contrasena2"]')), t('cuenta: la segunda contraseña dice «Escribe otra vez tu contraseña»'));
  // «Mostrar» deja ver la contraseña y «Ocultar» la vuelve a tapar (2026-10-17)
  await page.fill('#contrasena', 'una frase larga de prueba');
  await page.click('[data-ver-contrasena][aria-controls="contrasena"]');
  const visible = await page.getAttribute('#contrasena', 'type');
  await page.click('[data-ver-contrasena][aria-controls="contrasena"]');
  comprueba(visible === 'text' && await page.getAttribute('#contrasena', 'type') === 'password' && await page.inputValue('#contrasena') === 'una frase larga de prueba',
    t('cuenta: «Mostrar» deja ver la contraseña y «Ocultar» la tapa'));
  if (ancho >= 760) comprueba(await page.evaluate(() => Math.abs(document.getElementById('contrasena').getBoundingClientRect().top - document.getElementById('contrasena2').getBoundingClientRect().top) < 2),
    t('cuenta: la contraseña y la que se escribe otra vez quedan a la misma altura'));
  await page.goto(BASE + 'cuenta.html');
  // CURP con dígito incorrecto: el formulario la rechaza, igual que la base
  await llenaCuenta(page, NUEVA, otroDigito(NUEVA.curp));
  await pulsaEnviar(page);
  comprueba(await page.getAttribute('#curp', 'aria-invalid') === 'true', t('cuenta: CURP con dígito verificador incorrecto se rechaza'));
  // CURP ajena (de otra persona ficticia) con el nombre propio: no corresponde
  const ajena = datos.solicitante.find((p) => p.estado === 'activa');
  await page.fill('#curp', ajena.curp);
  await pulsaEnviar(page);
  comprueba(await page.getAttribute('#curp', 'aria-invalid') === 'true' && /no corresponde|no coincide/.test(await page.textContent('[data-campo="curp"] .err')),
    t('cuenta: una CURP ajena no corresponde con el nombre y se rechaza'));
  // Segundo apellido vacío con una CURP que sí lo tiene: se le dice que lo escriba (sin preguntarlo)
  await page.fill('#curp', NUEVA.curp);
  await page.fill('#segundo_apellido', '');
  await page.press('#segundo_apellido', 'Tab');
  await pulsaEnviar(page);
  comprueba(/segundo apellido/.test(await page.textContent('[data-campo="curp"] .err')), t('cuenta: segundo apellido vacío con una CURP que sí lo tiene se rechaza con su motivo'));
  await page.fill('#segundo_apellido', NUEVA.segundo_apellido);
  await page.fill('#curp', NUEVA.curp);
  // Un correo, una cuenta (decisión 2026-10-17): el de otra cuenta activa se marca en el campo de correo
  const ajeno = datos.solicitante.find((p) => p.estado === 'activa').correo;
  await alPasoDe(page, '#correo');
  await page.fill('#correo', ajeno);
  await page.fill('#correo2', ajeno);
  await pulsaEnviar(page);
  await page.waitForFunction(() => /ya está registrado/.test(document.querySelector('[data-campo="correo"] .err').textContent));
  comprueba(await page.getAttribute('#correo', 'aria-invalid') === 'true' && /ya está registrado/.test(await page.textContent('[data-estado-envio]')) && await tituloPaso(page) === 'Cómo te avisamos',
    t('cuenta: un correo de otra cuenta se marca en su campo y en el aviso del envío, y se abre su paso'));
  await page.fill('#correo', `${NUEVA.curp.toLowerCase()}@ejemplo.local`);
  await page.fill('#correo2', `${NUEVA.curp.toLowerCase()}@ejemplo.local`);
  await alPaso(page, 'Revisa y crea');
  // Resumen antes de crear: lo que escribió, sin la contraseña
  const resumenCuenta = await page.textContent('[data-resumen-cuenta]');
  comprueba(resumenCuenta.includes(NUEVA.curp) && resumenCuenta.includes(dma(NUEVA.nacimiento)) && resumenCuenta.includes('00 0000 0077') && !resumenCuenta.includes('una frase larga de prueba') && !/Contraseña/.test(resumenCuenta),
    t('cuenta: «Revisa y crea» resume lo escrito (teléfono en grupos) y no lista la contraseña (Liber, 15/12/2026)'));
  // Sin barra de pasos en «Crea tu cuenta» (Liber, 15/12/2026); el resumen no cierra con dos rayas
  comprueba(await page.locator('[data-barra], .pasos-btn').count() === 0 && await page.$eval('[data-resumen-cuenta] .datos-par:last-child', (e) => getComputedStyle(e).borderBottomStyle) === 'none',
    t('cuenta: sin barra de pasos y el último dato del resumen sin raya'));
  await captura(page, `02-cuenta-${sufijo}`);
  await pulsaEnviar(page);
  await page.waitForSelector('[data-acuse]:not([hidden])');
  bien(t('cuenta nueva: acuse visible'));
  comprueba(await page.isHidden('#formulario'), t('cuenta nueva: con el acuse, el formulario ya no se ve'));
  await sinDesborde(page, t('cuenta acuse'));
  await page.click('[data-acuse] a[href="tramites.html"]');
  await page.waitForSelector('[data-solicitudes] .vacio');
  comprueba(await page.isVisible('[data-nueva] a'), t('cuenta nueva: «Iniciar una solicitud» disponible'));
  comprueba(/Solicitudes en curso/.test(await page.textContent('#t-solicitudes')) && await page.isHidden('[data-anteriores-seccion]'),
    t('mis trámites: «Solicitudes en curso»; «Solicitudes anteriores» no aparece si no hay'));

  // Persona nueva: sólo puede pedir poda nueva; dictaminador deshabilitado con su motivo
  await page.click('[data-nueva] a');
  await page.waitForFunction(() => document.querySelector('input[name="tipo"][value="poda"]').checked);
  // Desde la decisión del 11/12/2026 (revelado progresivo) la que no se puede pedir no se muestra; su motivo sí
  comprueba(await page.isDisabled('input[name="tipo"][value="dictaminador"]') && await page.isHidden('label:has(input[name="tipo"][value="dictaminador"])')
    && await page.isVisible('[data-motivo-tipo]'), t('solicitud: sin poda vigente, dictaminador no se muestra y su motivo sí'));
  comprueba(/solicitud nueva/.test(await page.textContent('[data-modalidad-texto]')), t('solicitud: informa que le corresponde una solicitud nueva (no lo pregunta)'));
  // Sin cajas de «dato interno» en la versión de prueba (Liber, 14/12/2026); el curso calculado sigue en el campo oculto
  comprueba(await page.inputValue('#tramite') === 'poda_nueva' && await page.locator('[data-interno], .nota-interna').count() === 0,
    t('solicitud: calcula el curso (poda_nueva) sin mostrar cajas de dato interno'));
  // El aviso de lo que le corresponde va antes de las opciones y dice el motivo concreto (revisión del 14/12/2026)
  comprueba(await page.$eval('[data-modalidad-info]', (a) => Boolean(a.compareDocumentPosition(document.querySelector('[data-campo="tipo"]')) & Node.DOCUMENT_POSITION_FOLLOWING))
    && !/es tu primera vez o tu acreditación anterior/.test(await page.textContent('[data-modalidad-texto]')),
    t('solicitud: el aviso de lo que corresponde va antes de las opciones y dice el motivo concreto'));
  // Primera solicitud: la adscripción se pregunta en «Tu perfil», sin respuesta propuesta (no hay solicitud anterior)
  await aPerfil(page);
  comprueba(!(await page.isChecked('input[name="adscrito"][value="si"]')) && !(await page.isChecked('input[name="adscrito"][value="no"]'))
    && await page.isHidden('[data-adscripcion-propuesta]'), t('solicitud: la primera vez pregunta la adscripción sin proponer nada'));
  await revisaAdscripcion(page, t);
  comprueba(await page.$eval('#nivel_estudios', (e) => e.tagName === 'SELECT' && e.options.length === 10), t('estudios: el nivel es una lista desplegable con 9 niveles'));
  await page.selectOption('#nivel_estudios', 'tecnica');
  comprueba(!(await page.isVisible('[data-campo="carrera"]')) && !(await page.isVisible('[data-campo="estatus_estudios"]')),
    t('estudios: con carrera técnica no se preguntan carrera ni situación'));
  await page.selectOption('#nivel_estudios', 'licenciatura');
  // En poda no se pregunta la situación de la licenciatura (sesión de trabajo del 23/10/2026)
  comprueba(await page.isVisible('[data-campo="carrera"]') && !(await page.isVisible('[data-campo="estatus_estudios"]')) && !(await page.isVisible('[data-campo="anios_experiencia"]')),
    t('poda: con licenciatura pregunta la carrera, sin su situación ni experiencia'));
  await page.fill('#carrera', 'Arquitectura de Paisaje');
  await siguiente(page);
  // P223 (13/12/2026): la CURP ya está en la cuenta; la solicitud no pide su documento (LNETB, art. 65)
  comprueba(!(await page.$('[data-campo="doc_poda_nueva_curp"]')) && !/CURP/.test(await page.textContent(pasoVisible)),
    t('documentos: no se pide la CURP (ya está en la cuenta)'));
  comprueba(await page.getAttribute('[data-campo="doc_poda_nueva_constancia_situacion_fiscal"] .ayuda a', 'href') === 'https://www.gob.mx/sat/articulos/genera-tu-constancia-de-situacion-fiscal-csf',
    t('documentos: la constancia de situación fiscal trae el enlace del SAT para generarla'));
  comprueba(await page.getAttribute('[data-campo="doc_poda_nueva_comprobante_domicilio"]', 'data-extensiones') === 'pdf', t('documentos: sólo se aceptan en PDF'));
  await page.setInputFiles('[data-campo="doc_poda_nueva_comprobante_domicilio"] [data-archivos] > input[type="file"]', FOTO);
  comprueba(await page.locator('[data-campo="doc_poda_nueva_comprobante_domicilio"] [data-rechazos] *').count() > 0, t('documentos: una imagen se rechaza con su motivo'));
  // La factura siempre se emite; la constancia sólo si la pide a su nombre (decisión de Liber del 11/12/2026)
  const csfCampo = '[data-campo="doc_poda_nueva_constancia_situacion_fiscal"]';
  comprueba(await page.isVisible('[data-campo="factura_datos"]') && !(await page.isVisible(csfCampo)),
    t('factura: pregunta si la quiere con sus datos fiscales; la constancia no se pide antes de responder'));
  await page.check('input[name="factura_datos"][value="no"]', { force: true });
  comprueba(!(await page.isVisible(csfCampo)), t('factura: a público en general no pide la constancia de situación fiscal'));
  await page.check('input[name="factura_datos"][value="si"]', { force: true });
  comprueba(await page.isVisible(csfCampo) && !/si aplica/.test(await page.textContent(`${csfCampo} .etiqueta`)),
    t('factura: a su nombre pide la constancia, como obligatoria'));
  const n = await cargaObligatorios(page);
  comprueba(!/Se guardará como|renombrar/.test(await page.textContent(pasoVisible)), t('documentos: no avisa del renombrado al cargar (lo hace el sistema)'));
  comprueba(n === 3, t(`solicitud poda nueva: ${n} documentos obligatorios`));
  // Con el archivo cargado, «Elegir archivo» se oculta; al quitarlo vuelve (caso que reportó Liber, P71)
  const zonaDoc = '[data-campo="doc_poda_nueva_comprobante_domicilio"] .zona-carga';
  comprueba(await page.isHidden(zonaDoc) && await page.isVisible('[data-campo="doc_poda_nueva_comprobante_domicilio"] .lista-arch li'),
    t('documentos: con el archivo cargado ya no se ofrece «Elegir archivo»'));
  await page.click('[data-campo="doc_poda_nueva_comprobante_domicilio"] .arch-quitar');
  // El formato y el tamaño los dice una vez la bajada del paso, no cada zona (auditoría 2026-10-20, C3-02)
  comprueba(await page.isVisible(zonaDoc) && !(await page.$(`${zonaDoc} [data-limite-texto]`)) && /archivos PDF de hasta 5 MB/.test(await page.textContent('[data-paso]:not([hidden]) .bajada')),
    t('documentos: al quitarlo vuelve «Elegir archivo»; «archivos PDF de hasta 5 MB» lo dice una vez la bajada del paso'));
  await page.setInputFiles('[data-campo="doc_poda_nueva_comprobante_domicilio"] [data-archivos] > input[type="file"]', PDF);
  await page.waitForSelector('[data-campo="doc_poda_nueva_comprobante_domicilio"] .lista-arch li[data-estado="listo"]');
  await captura(page, `03-solicitud-documentos-${sufijo}`);
  await siguiente(page);
  await marcaCasillas(page);
  await captura(page, `04-solicitud-revision-${sufijo}`);
  // Estándar 1.8.0 (1.6.2, C3-01): un solo «Editar» por bloque, centrado con su título, aunque el nombre del archivo sea largo
  const desparejos = await page.$$eval('[data-revision-lista] .rev-bloque', (bs) => bs.filter((bq) => {
    const h = bq.querySelector('.rev-rotulo'), b = bq.querySelectorAll('[data-editar]');
    const centro = (x) => { const r = x.getBoundingClientRect(); return r.top + r.height / 2; };
    return !h || b.length !== 1 || Math.abs(centro(b[0]) - centro(h)) > 6;
  }).map((bq) => `${(bq.querySelector('.rev-rotulo') || {}).textContent}: ${bq.querySelectorAll('[data-editar]').length} «Editar»`));
  comprueba(desparejos.length === 0, t(`revisión: un solo «Editar» por bloque, parejo con su título${desparejos.length ? ` (${desparejos.join('; ')})` : ''}`));
  await page.click('[data-accion="enviar"]');
  await page.waitForSelector('[data-acuse]:not([hidden])');
  const folio = await page.textContent('[data-acuse-folio]');
  comprueba(/^APD-S-\d{4}-\d{5}$/.test(folio), t(`solicitud: acuse con folio ${folio}`));
  // El acuse dice el día simulado de la prueba y la hora en 24 horas (auditoría «intentar romperlo», F4 M7)
  const recibido = (await page.textContent('[data-acuse-fecha]')) || '';
  const [ac, mc, dc] = datos.fecha_corte.split('-').map(Number);
  comprueba(recibido.includes(`${dc} de ${['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][mc - 1]} de ${ac}`) && /\b([01]\d|2[0-3]):[0-5]\d\b/.test(recibido) && !/[ap]\.\s?m\./.test(recibido),
    t(`F4 M7: el acuse dice el día simulado y la hora en 24 horas («${recibido.trim()}»)`));
  // Acuse de la solicitud (Liber, 14/12/2026): dice para qué es, avisa del correo, resume lo enviado y se descarga
  comprueba(/^Recibimos tu solicitud de poda y derribo$/.test((await page.textContent('[data-acuse] .titulo-paso')).trim())
    && /^Poda y derribo · solicitud nueva$/.test(await page.textContent('[data-acuse-acreditacion]')),
    t('acuse de la solicitud: dice que es una solicitud nueva de poda'));
  comprueba(await page.isVisible('[data-acuse] [data-correo="S1"] .correo-aviso') && /@/.test(await page.textContent('[data-acuse] [data-correo="S1"] .correo-aviso strong')),
    t('acuse de la solicitud: avisa que el acuse llega a su correo y a qué dirección (S1)'));
  await page.click('[data-acuse] [data-correo="S1"] summary');
  comprueba(new RegExp(`Asunto:?\\s*Recibimos tu solicitud ${folio}`).test(await page.textContent('[data-acuse] [data-correo="S1"] .correo-cabeza')),
    t('acuse de la solicitud: «Ver el correo» muestra el asunto con el folio'));
  comprueba(await page.locator('[data-acuse-resumen]').count() === 0 && !/Lo que enviaste/.test(await page.textContent('[data-acuse]')),
    t('acuse de la solicitud: sin el resumen «Lo que enviaste» (Liber, 15/12/2026)'));
  comprueba(await page.isVisible('[data-acuse-descarga]') && (await page.getAttribute('[data-acuse-descarga]', 'href')).includes(folio),
    t('acuse de la solicitud: ofrece descargar el acuse con su folio'));
  comprueba(/hasta\s*10\s*días hábiles/.test(await page.textContent('[data-acuse]')) && !/P02/.test(await page.textContent('[data-acuse]')),
    t('acuse de la solicitud: el plazo de revisión sale del parámetro (10 días hábiles), sin «pendiente P02»'));
  await captura(page, `05-solicitud-acuse-${sufijo}`);
  await page.click('[data-acuse-descarga]');
  await page.waitForURL(/documento\.html\?doc=acuse/);
  comprueba(await page.waitForFunction((f) => /acuse de recibo/i.test(document.body.textContent) && document.body.textContent.includes(f), folio, { timeout: 5000 }).then(() => true, () => false),
    t('acuse de la solicitud: «Descargar el acuse» abre el acuse con su folio, listo para guardar'));
  await page.goto(BASE + 'tramites.html');
  await page.waitForSelector('[data-solicitudes] .ficha');
  comprueba((await page.textContent('[data-solicitudes]')).includes(folio), t('mis trámites: aparece la solicitud enviada, «En revisión documental»'));
  await page.click('[data-sesion] button');
  await page.waitForURL(/index\.html/);

  // Persona sin segundo apellido: crea su cuenta sin quedar atrapada
  const SIN = { nombre: 'Uriel', primer_apellido: 'Ejemplo', segundo_apellido: '', nacimiento: '1988-04-09' };
  SIN.curp = conDigito(globalThis.FORMKIT_VALIDACIONES.prefijoCurp({ nombre: SIN.nombre, primer: SIN.primer_apellido, segundo: '' }, SIN.nacimiento, 'H', 'NE') + '0');
  await page.goto(BASE + 'cuenta.html');
  await llenaCuenta(page, SIN);
  await pulsaEnviar(page);
  await page.waitForSelector('[data-acuse]:not([hidden])');
  bien(t(`cuenta: persona sin segundo apellido (${SIN.curp}) crea su cuenta`));
  comprueba(await page.locator('[data-acuse] .acuse-acciones .btn-primario').count() === 1, t('cuenta: «Ir a mis trámites» va en las acciones del acuse, con aire'));
  // Mi perfil: la fotografía que cargó al crear la cuenta se ve (versión de prueba, guardada en este navegador)
  await page.goto(BASE + 'datos.html');
  await page.waitForSelector('.perfil-imagen');
  comprueba(await page.evaluate(() => { const i = document.querySelector('.perfil-imagen'); return i.complete && i.naturalWidth > 0; }),
    t('mi perfil: muestra la fotografía que cargó al crear la cuenta'));
  comprueba(await page.locator('[data-vista="adscripcion"], [data-editar="adscripcion"], #form-adscripcion').count() === 0,
    t('mi perfil: ya no tiene adscripción (va en cada solicitud)'));
  await page.click('[data-editar="foto"]');
  await page.setInputFiles('#form-foto [data-archivos] > input[type="file"]:not([data-entrada-camara])', FOTO);
  await page.waitForSelector('#form-foto .lista-arch li[data-estado="listo"]');
  comprueba(await page.isHidden('#form-foto .zona-carga'), t('mi perfil: con la fotografía elegida ya no se ofrece elegir otra'));
  await page.click('#form-foto [data-accion="enviar"]');
  await page.waitForSelector('[data-guardado="foto"]:not([hidden])');
  comprueba(await page.isHidden('#form-foto') && await page.isVisible('.perfil-imagen'), t('mi perfil: cambia la fotografía y la muestra'));
  await captura(page, `16-mi-perfil-foto-${sufijo}`);
  await page.click('[data-sesion] button').catch(() => {});
  await page.goto(BASE + 'index.html');
  await page.evaluate(() => localStorage.clear());

    // Padrón migrado: crea su cuenta con su CURP, ve su historial y renueva
  await page.goto(BASE + 'cuenta.html');
  // P14 (decisión 2026-10-18): el nombre se compara con el registro sin acentos y con una letra de tolerancia
  // Cambia la última letra (y con n = 2 agrega otra): no toca las letras que usa la CURP, que se comprueban antes
  const cambia = (t, n) => t.slice(0, -1) + (t.endsWith('E') ? 'A' : 'E').repeat(n);
  await llenaCuenta(page, Object.assign({}, renovable, { nombre: cambia(renovable.nombre, 2) }), renovable.curp);
  await pulsaEnviar(page);
  await page.waitForFunction(() => /no coincide con el que tiene la Secretaría/.test(document.body.textContent));
  comprueba(await page.isHidden('[data-acuse]') && (await page.getAttribute('#nombre', 'aria-invalid')) === 'true', t('cuenta del padrón migrado: con dos letras distintas en el nombre no se activa y lo marca junto al nombre'));
  await page.fill('#nombre', cambia(renovable.nombre, 1));
  await pulsaEnviar(page);
  // La espera es la prueba: si no llega, se anota la falla con su nombre en vez de detener el guion (A 7.4)
  comprueba(await page.waitForSelector('[data-acuse]:not([hidden])').then(() => true, () => false), t('cuenta del padrón migrado: con una letra distinta en el nombre sí se activa (P14)'));
  comprueba(await page.isVisible('[data-cuenta-historial]'), t('cuenta del padrón migrado: avisa que encontró acreditaciones anteriores'));
  await page.click('[data-acuse] a[href="tramites.html"]');
  await page.waitForSelector('[data-acreditaciones] .ficha');
  await captura(page, `06-tramites-renovacion-${sufijo}`);
  await sinDesborde(page, t('mis trámites'));
  // Rótulo según el caso (auditoría 2026-10-18, D10): «Vence en N días» o «Vencida hace N días», nunca «Para vencer: Venció…»
  comprueba(await page.locator('[data-acreditaciones] .ficha').evaluateAll((fs) => fs.every((f) => /Vence en\s*[\d,]+ días?|Vence el\s*\d{2}\/\d{2}\/\d{4} \(hoy\)|Vencida hace\s*[\d,]+ días?/.test(f.textContent) && !/Para vencer/.test(f.textContent))),
    t('mis trámites: cada acreditación dice cuántos días faltan para vencer (o hace cuántos venció), con el rótulo que corresponde'));
  comprueba(await page.locator('[data-acreditaciones] a', { hasText: 'Renovar' }).count() >= 1, t('mis trámites: botón «Renovar» en la acreditación renovable'));
  await page.locator('[data-acreditaciones] a', { hasText: 'Renovar' }).first().click();
  await page.waitForFunction(() => document.getElementById('tramite').value === 'poda_renovacion');
  comprueba(/^PD-/.test(await page.inputValue('#anterior')) && await page.locator('input#anterior[type="hidden"]').count() === 1,
    t('solicitud renovación: la acreditación anterior va en un dato oculto; el aviso la dice'));
  comprueba(/renovación de tu acreditación PD-/.test(await page.textContent('[data-modalidad-texto]')), t('solicitud renovación: informa qué acreditación renueva'));
  await aPerfil(page);
  await siguiente(page);
  // Decisión 2026-10-18: en su primera renovación, quien viene de Kobo (sin archivos) carga todos los documentos
  comprueba(await page.isVisible('[data-kobo-docs]') && await page.locator('[data-si="tramite=poda_renovacion"] [data-campo^="doc_"][data-requerido]').count() === 3
    && !/si aplica/.test(await page.textContent('[data-campo="doc_poda_renovacion_identificacion_oficial"] .etiqueta')),
    t('primera renovación de quien viene del registro anterior: pide todos los documentos, como una nueva'));
  await cargaObligatorios(page);
  await siguiente(page);
  await marcaCasillas(page);
  await page.click('[data-accion="enviar"]');
  await page.waitForSelector('[data-acuse]:not([hidden])');
  bien(t('solicitud renovación: enviada'));
  await page.click('[data-sesion] button');

  // Dictaminador nueva: perfil y sus documentos
  await entra(page, paraDictaminador.curp);
  await page.goto(BASE + 'solicitud.html?tipo=dictaminador');
  await page.waitForFunction(() => document.getElementById('tramite').value === 'dictaminador_nueva');
  // La barra de pasos 1-2-3 del estándar queda en un renglón (en 0.38 un estilo del proyecto con el mismo nombre la rompió)
  comprueba(await page.evaluate(() => { const l = [...document.querySelectorAll('.pasos .pasos-item')]; return l.length === 4 && new Set(l.map((x) => Math.round(x.getBoundingClientRect().top))).size === 1; }),
    t('solicitud: la barra de pasos 1-2-3-4 queda en un renglón'));
  await aPerfil(page);
  await siguiente(page);
  comprueba(await page.isVisible('[data-campo="anios_experiencia"]'), t('dictaminador: sin perfil no avanza'));
  comprueba(!(await page.isVisible('[data-campo="carrera"]')), t('perfil: la carrera no se pregunta antes del nivel de estudios'));
  await page.selectOption('#nivel_estudios', 'preparatoria');
  comprueba(!(await page.isVisible('[data-campo="carrera"]')) && await page.isVisible('[data-perfil-no-cumple]'),
    t('perfil: con preparatoria no se pregunta carrera y avisa que no cumple el perfil'));
  await page.selectOption('#nivel_estudios', 'tecnica');
  comprueba(/cinco años/.test(await page.textContent('[data-experiencia-minima]')), t('dictaminador: con carrera técnica se piden cinco años'));
  await page.selectOption('#nivel_estudios', 'licenciatura');
  comprueba(await page.isVisible('[data-campo="carrera"]') && await page.isVisible('[data-campo="estatus_estudios"]') && !(await page.isVisible('[data-perfil-no-cumple]')),
    t('perfil: con licenciatura pregunta la carrera y luego su situación'));
  await page.selectOption('#nivel_estudios', 'maestria');
  comprueba(await page.isVisible('[data-campo="carrera"]') && !(await page.isVisible('[data-campo="estatus_estudios"]')),
    t('perfil: con posgrado no se pregunta la situación del grado (se asume la licenciatura titulada)'));
  await page.selectOption('#nivel_estudios', 'licenciatura');
  await page.fill('#carrera', 'Biología');
  await page.check('input[name="estatus_estudios"][value="concluido"]', { force: true });
  comprueba(/cinco años/.test(await page.textContent('[data-experiencia-minima]')), t('perfil: con carta de pasante se piden cinco años'));
  await page.fill('#anios_experiencia', '3');
  await siguiente(page);
  comprueba(await page.locator('[data-campo="anios_experiencia"] .err:not(:empty)').count() > 0, t('perfil: con menos experiencia de la que pide el perfil no avanza'));
  await page.check('input[name="estatus_estudios"][value="titulado"]', { force: true });
  comprueba(/dos años/.test(await page.textContent('[data-experiencia-minima]')), t('perfil: titulado en Biología, dos años'));
  comprueba(!(await page.isVisible('[data-ayuda-posgrado]')), t('carrera: con licenciatura no muestra la indicación del posgrado'));
  await page.selectOption('#nivel_estudios', 'maestria');
  comprueba(await page.isVisible('[data-ayuda-posgrado]'), t('carrera: con maestría pide escribir la carrera del posgrado'));
  await page.fill('#carrera', 'Ciencias Forestales');
  comprueba(/dos años/.test(await page.textContent('[data-experiencia-minima]')), t('perfil: posgrado en un área afín, dos años'));
  await page.selectOption('#nivel_estudios', 'licenciatura');
  await page.fill('#carrera', 'Biología');
  comprueba(/dos años/.test(await page.textContent('[data-experiencia-minima]')), t('perfil: licenciatura titulada en Biología, dos años'));
  await captura(page, `10-dictaminador-perfil-${sufijo}`);
  await siguiente(page);
  const nd = await cargaObligatorios(page);
  // Obligatorios del catálogo, más los «si aplica» que la persona no tiene aceptados de un trámite anterior (P224)
  const suyas = datos.solicitud.filter((s) => s.solicitante_id === paraDictaminador.id).map((s) => s.id);
  const yaTiene = (req) => datos.documento.some((d) => suyas.includes(d.solicitud_id) && d.requisito === req && d.vigente && d.estado === 'aceptado');
  const esperados = datos.requisito_curso.filter((rc) => rc.tipo_acreditacion === 'dictaminador' && rc.modalidad === 'nueva' && (rc.obligatorio || !yaTiene(rc.requisito))
    && datos.requisito.find((r) => r.clave === rc.requisito).forma === 'documento' && datos.requisito.find((r) => r.clave === rc.requisito).momento === 'en_linea').length;
  comprueba(nd === esperados, t(`dictaminador nueva: ${nd} documentos obligatorios (catálogo: ${esperados})`));
  await siguiente(page);
  const rev = await page.textContent('[data-revision-lista]');
  comprueba(/IDENTIFICACION OFICIAL_[A-ZÑ ]+\.pdf/.test(rev) && /Archivo que subiste:/.test(rev), t('revisión: muestra el nombre con que se guarda cada documento y, debajo, el archivo que subió'));
  await marcaCasillas(page);
  await page.click('[data-accion="enviar"]');
  await page.waitForSelector('[data-acuse]:not([hidden])');
  bien(t('dictaminador nueva: enviada'));
  await page.click('[data-sesion] button');

  // Con observaciones: lo que hay que corregir y sólo lo observado es obligatorio
  await entra(page, persona(conObs.solicitante_id).curp);
  comprueba(await page.locator('[data-solicitudes] .aviso').count() > 0, t('mis trámites: observaciones visibles'));
  await page.click(`a[href="solicitud.html?folio=${conObs.folio}"]`);
  await page.waitForFunction(() => document.querySelector('input[name="tipo"]:checked'));
  // D2 (auditoría 2026-10-18): «Corregir y reenviar» abre en «Documentos», con lo observado primero y su observación junto
  // al campo; lo aceptado, plegado y marcado como aceptado. D1: cada documento ya cargado muestra su archivo y «Ver».
  comprueba(await page.waitForFunction(() => { const p = document.querySelector('section[data-paso]:not([hidden])'); return p && /Carga tus documentos/.test(p.textContent); }, null, { timeout: 3000 }).then(() => true, () => false),
    t('corregir: «Corregir y reenviar» abre en el paso de documentos'));
  const orden = await page.$$eval(`${pasoVisible} [data-campo^="doc_"]`, (els) => els.filter((e) => e.offsetParent !== null).map((e) => ({
    observado: e.classList.contains('doc-observado'), junto: Boolean(e.querySelector('.doc-observacion')),
    aceptado: e.classList.contains('doc-aceptado'), plegado: Boolean(e.querySelector('details.doc-reemplazo:not([open]) [data-archivos]')),
    etiqueta: /Aceptado/.test((e.querySelector('.doc-aceptado-estado') || {}).textContent || ''), archivo: Boolean(e.querySelector('.arch-previo .arch-nombre, .doc-observacion a')),
    ver: Boolean(e.querySelector('.arch-previo a[href], .doc-observacion a[href]')) })));
  const nObs = orden.filter((x) => x.observado).length;
  comprueba(nObs > 0 && orden.slice(0, nObs).every((x) => x.observado && x.junto) && orden.slice(nObs).every((x) => x.aceptado ? x.plegado && x.etiqueta : true),
    t('corregir: lo observado va primero, con su observación junto al campo; lo aceptado, plegado y con la etiqueta «Aceptado»'));
  comprueba(orden.every((x) => x.archivo && x.ver), t('corregir: cada documento ya cargado muestra su archivo y «Ver»'));
  comprueba(await page.isVisible('[data-observaciones]'), t('corregir: observaciones arriba de los documentos'));
  const obligatorios = await page.$$eval(`${pasoVisible} [data-campo^="doc_"][data-requerido]`, (els) => els.filter((e) => e.offsetParent !== null).length);
  const observados = datos.documento.filter((d) => d.solicitud_id === conObs.id && d.vigente && d.estado === 'con_observacion').length;
  comprueba(obligatorios === observados, t(`corregir: sólo ${observados} documento(s) observado(s) obligatorio(s)`));
  // Al corregir sólo cambia lo observado (Liber, 14/12/2026): lo aceptado no se ve; sin barra de pasos ni «Atrás» si no
  // se observaron los estudios; la revisión del final lista sólo lo que se corrige
  const solo = await page.evaluate(() => {
    const docs = [...document.querySelectorAll('section[data-paso][data-titulo="Documentos"] [data-campo^="doc_"]')].filter((e) => !e.closest('[hidden]'));
    const vis = (e) => Boolean(e && e.offsetParent !== null);
    return { aceptadosVisibles: docs.filter((e) => e.classList.contains('doc-aceptado') && vis(e)).length,
      visibles: docs.filter(vis).length, barra: vis(document.querySelector('[data-barra]')),
      atras: vis(document.querySelector('section[data-paso][data-titulo="Documentos"] [data-accion="atras"]')),
      factura: vis(document.querySelector('[data-campo="factura_datos"]')) };
  });
  const estudiosObs = datos.documento.some((d) => d.solicitud_id === conObs.id && d.vigente && d.estado === 'con_observacion' && d.requisito === 'comprobante_estudios');
  comprueba(solo.aceptadosVisibles === 0 && solo.visibles === observados, t(`corregir: sólo se ven los ${observados} documento(s) observado(s); lo aceptado no aparece`));
  comprueba(estudiosObs || (!solo.barra && !solo.atras), t('corregir: sin estudios observados no hay barra de pasos ni «Atrás» hacia «Tu perfil»'));
  comprueba(!solo.factura || datos.documento.some((d) => d.solicitud_id === conObs.id && d.vigente && d.estado === 'con_observacion' && d.requisito === 'constancia_situacion_fiscal'),
    t('corregir: la pregunta de la factura no aparece si la constancia no se observó'));
  await captura(page, `07-corregir-${sufijo}`);
  for (const d of datos.documento.filter((x) => x.solicitud_id === conObs.id && x.vigente && x.estado === 'con_observacion')) {
    const campo = `[data-campo="doc_${conObs.tipo_acreditacion}_${conObs.modalidad}_${d.requisito}"]`;
    await page.setInputFiles(`${campo} [data-archivos] > input[type="file"]`, { name: 'corregido.pdf', mimeType: 'application/pdf', buffer: readFileSync(new URL('../datos/documentos/identificacion_oficial.pdf', import.meta.url)) });
    await page.waitForSelector(`${campo} .lista-arch li[data-estado="listo"]`);
  }
  await siguiente(page);
  await page.waitForSelector('[data-revision-lista] .rev-bloque');
  const revCorr = await page.$$eval('[data-revision-lista] .rev-bloque', (bs) => bs.map((b) => ({ r: (b.querySelector('.rev-rotulo') || {}).textContent, n: b.querySelectorAll('dt.rev-dato-etq').length, e: [...b.querySelectorAll('dt.rev-dato-etq')].map((x) => x.textContent) })));
  comprueba(!revCorr.some((b) => b.r === 'Trámite') && (estudiosObs || !revCorr.some((b) => b.r === 'Tu perfil')) && revCorr.some((b) => b.r === 'Documentos' && b.n === observados),
    t(`corregir: la revisión lista sólo lo que se corrige (${JSON.stringify(revCorr)})`));
  await page.click('[data-sesion] button');

  // Inscrita: grupo visible
  await entra(page, persona(inscrita.solicitante_id).curp);
  comprueba((await page.textContent('[data-solicitudes]')).includes('APD-G-'), t('mis trámites: grupo asignado visible'));
  await page.click('[data-sesion] button');

  // Entrar con contraseña equivocada
  await page.goto(BASE + 'entrar.html');
  await page.fill('#curp', paraDictaminador.curp);
  await page.fill('#contrasena', 'otra contraseña');
  await page.click('[data-accion="enviar"]');
  await page.waitForSelector('[data-estado-envio]:not([hidden])');
  comprueba((await page.textContent('[data-estado-envio]')).includes('no coinciden'), t('entrar: error sin decir cuál dato falló'));
  // Versión de prueba: una CURP sin cuenta en este navegador se dice tal cual (las cuentas no se comparten entre navegadores)
  await page.fill('#curp', conDigito(globalThis.FORMKIT_VALIDACIONES.prefijoCurp({ nombre: 'Ximena', primer: 'Ejemplo', segundo: 'Simulado' }, '1990-05-05', 'M', 'NE') + '0'));
  await page.click('[data-accion="enviar"]');
  await page.waitForFunction(() => /en este navegador/.test(document.querySelector('[data-estado-envio]').textContent));
  bien(t('entrar: en la prueba, una CURP sin cuenta en este navegador lo dice'));
  await captura(page, `08-entrar-${sufijo}`);

  // Verificación pública, dos consultas seguidas
  await page.goto(BASE + 'verificar.html');
  await page.fill('#numero', vigente.numero);
  await page.click('[data-accion="enviar"]');
  await page.waitForSelector('[data-verificacion]:not([hidden])');
  comprueba((await page.getAttribute('[data-verificacion]', 'data-tono')) === 'ok', t(`verificar: ${vigente.numero} vigente`));
  // Días para vencer, contados desde hoy (en la prueba, la fecha simulada) (decisión 2026-10-17)
  const faltan = Math.round((new Date(`${vigente.vence_en}T12:00:00-06:00`) - new Date(`${datos.fecha_corte}T12:00:00-06:00`)) / 86400000);
  const esperado = faltan > 1 ? `Vence en${faltan.toLocaleString('es-MX')} días` : faltan === 1 ? 'Vence en1 día' : faltan === 0 ? '(hoy)' : `Vencida hace${-faltan}`;
  comprueba((await page.textContent('[data-verificacion]')).includes(esperado), t(`verificar: dice cuánto falta para vencer (${esperado})`));
  await page.fill('#numero', noVigente.numero);
  await page.click('[data-accion="enviar"]');
  // «Vencida», con la familia gris de «Mis trámites» (decisión de Liber del 21/10, C6-05 a; antes, data-tono «error»)
  await page.waitForFunction(() => document.querySelector('[data-verificacion]').dataset.tono === 'terminado');
  comprueba(/^Vencida$/.test((await page.textContent('.verificacion-situacion')).trim()), t(`verificar: ${noVigente.numero} vencida (segunda consulta sin recargar)`));
  await captura(page, `09-verificar-${sufijo}`);
  await sinDesborde(page, t('verificar'));

  // Mi perfil: lo registrado se ve escrito; «Editar» abre las preguntas de esa parte; guarda y se conserva
  await page.evaluate(() => localStorage.clear());
  await entra(page, CON_ORG.curp);
  await page.goto(BASE + 'datos.html');
  await page.waitForSelector('[data-identidad] .datos');
  comprueba(/Mi perfil/.test(await page.textContent('h2')) && /CURP/.test(await page.textContent('[data-identidad]')) && /Sexo/.test(await page.textContent('[data-identidad] .datos')) && await page.locator('[data-identidad] [data-interno]').count() === 0 && await page.$('#curp') === null,
    t('mi perfil: muestra CURP y sexo sin dejarlos cambiar, el sexo como dato normal'));
  comprueba(!/expediente/i.test(await page.textContent('[data-identidad]')), t('mi perfil: no muestra el número de expediente (decisión 2026-10-18)'));
  comprueba(await page.locator('form.perfil-form:not([hidden])').count() === 0 && /@/.test(await page.textContent('[data-vista="contacto"]'))
    && await page.locator('[data-vista="adscripcion"]').count() === 0,
    t('mi perfil: se ve lo registrado, escrito, sin preguntas a la vista ni adscripción'));
  comprueba(/^[A-ZÁÉÍÓÚÑ]{2}$/.test((await page.textContent('[data-perfil-iniciales]')).trim()), t('mi perfil: sin imagen, la persona ficticia se ve con sus iniciales'));
  await page.click('[data-editar="contacto"]');
  comprueba(await page.isVisible('#form-contacto') && await page.inputValue('#correo') !== '', t('mi perfil: «Editar» abre el contacto con lo vigente'));
  // Un correo, una cuenta: el de otra cuenta activa no se guarda
  const deOtra = datos.solicitante.find((p) => p.estado === 'activa' && p.id !== CON_ORG.id).correo;
  await page.fill('#correo', deOtra);
  await page.fill('#correo2', deOtra);
  await page.click('#form-contacto [data-accion="enviar"]');
  await page.waitForFunction(() => /ya está registrado/.test(document.querySelector('#form-contacto [data-campo="correo"] .err').textContent));
  bien(t('mi perfil: el correo de otra cuenta no se guarda y se marca en su campo'));
  await page.click('#form-contacto [data-cancelar]');
  comprueba(await page.isHidden('#form-contacto') && await page.evaluate(() => document.activeElement.dataset.editar === 'contacto'), t('mi perfil: «Cancelar» cierra sin guardar y regresa a «Editar»'));
  await captura(page, `14-mi-perfil-${sufijo}`);
  await sinDesborde(page, t('mi perfil'));
  await captura(page, `15-mi-perfil-vista-${sufijo}`);
  await page.evaluate(() => localStorage.clear());

  // Fallo de envío simulado
  await page.goto(BASE + 'cuenta.html?simular=error');
  await llenaCuenta(page, NUEVA);
  await pulsaEnviar(page);
  await page.waitForSelector('[data-estado-envio]:not([hidden])');
  bien(t('cuenta: el fallo de envío se avisa y la captura se conserva'));

  // Menú de pruebas (simplificado, 11/12/2026): sin obligatorias se avanza vacío hasta la revisión; se vuelve a activar
  await page.goto(BASE + 'solicitud.html');
  await page.click('.menu-pruebas-boton');
  comprueba(await page.isVisible('dialog.menu-pruebas'), t('menú de pruebas: se abre'));
  comprueba(/Pantalla: [^·]+ · Fase [1-7] de 7: /.test(await page.textContent('.ubicacion-prueba')) && await page.locator('.ubicacion-prueba a[target="_blank"]').count() === 1,
    t('siempre a la vista: la pantalla, la fase del trámite y el enlace al mapa del trámite'));
  comprueba(await page.locator('dialog.menu-pruebas h3').allTextContents().then((l) => l[l.length - 1] === '¿Qué quieres probar?' && l.length <= 2)
    && await page.locator('dialog.menu-pruebas [data-tarea]').count() === 3 && !(await page.isVisible('dialog.menu-pruebas .menu-pruebas-mas-int')),
    t('menú de pruebas: al abrir, «¿Qué quieres probar?» con tres tareas (etapa, personal y recorrido); «Más opciones» plegado'));
  // «Ir a una etapa» en tres pasos numerados (decisión de Liber del 11/12/2026); cada caso encuentra su persona
  // Los casos, en un navegador sin lo que esta prueba ya guardó: la solicitud de dictaminador de arriba se queda en
  // IndexedDB y usó a la única persona con dos años de poda que todavía no la pedía (caso «dict-puede», sesión del 23/10)
  const opcionesCasos = [];
  {
    const cm = await navegador.newContext({ timezoneId: ZONA, viewport: { width: ancho, height: alto } });
    const pm = await cm.newPage();
    await pm.goto(BASE + 'solicitud.html');
    const { etapas, claves } = await casosDelMenu(pm);
    opcionesCasos.push(...claves, ...etapas.map((n) => `etapa:${n}`));
    await cm.close();
  }
  const casosSinPersona = APD_CASOS_PRUEBA.claves().filter((k) => !opcionesCasos.includes(k));
  comprueba(['1', '2', '3', '4', '5', '6', '7', '8'].every((n) => opcionesCasos.includes(`etapa:${n}`)) && !casosSinPersona.length
    && APD_CASOS_PRUEBA.claves().every((k) => APD_CASOS_PRUEBA.perfilDe(k) === 'personal' || APD_CASOS_PRUEBA.etapaDe(k)),
    t(`menú de pruebas: ocho etapas y los ${APD_CASOS_PRUEBA.claves().length} casos encuentran persona en los ficticios${casosSinPersona.length ? ` (faltan: ${casosSinPersona.join(', ')})` : ''}`));
  await page.click('dialog.menu-pruebas >> text=Cerrar');
  await entraComoCaso(page, 'nueva');
  await page.waitForURL(/tramites\.html/);
  await page.goto(BASE + 'solicitud.html');
  await page.click('.menu-pruebas-boton');
  comprueba(/cuenta creada en la prueba/.test(await page.textContent('.menu-pruebas-ahora')), t('menú de pruebas: dice con quién estás (la persona nueva queda como cuenta de la prueba)'));
  await page.check('#menu-pruebas-sin-obligatorias');
  await page.waitForLoadState('load');
  await page.waitForSelector('.menu-pruebas-boton');
  comprueba(await page.locator('form [data-requerido]').count() === 0, t('menú de pruebas: preguntas obligatorias desactivadas'));
  await page.click('.menu-pruebas-boton');
  await page.click('dialog.menu-pruebas .menu-pruebas-pasos [data-paso="4"]');
  await page.waitForSelector('section[data-paso][data-revision]:not([hidden])');
  bien(t('menú de pruebas: salta al paso de revisión sin llenar'));
  await page.click('.menu-pruebas-boton');
  await captura(page, `11-menu-pruebas-${sufijo}`);
  await page.uncheck('#menu-pruebas-sin-obligatorias');
  await page.waitForLoadState('load');
  await page.waitForSelector('.menu-pruebas-boton');
  comprueba(await page.locator('form [data-requerido]').count() > 0, t('menú de pruebas: preguntas obligatorias activadas de nuevo'));
  // Entrar: la caja de personas de ejemplo ya no está; «Llenar con datos ficticios» llena CURP y contraseña de un caso
  await page.goto(BASE + 'entrar.html');
  comprueba(await page.locator('[data-ejemplos], section.pruebas').count() === 0 && /Prueba-ficticia-2026/.test(await page.textContent('.nota-contrasena')),
    t('entrar: sin caja de pruebas; sólo la contraseña de las personas de ejemplo'));
  await page.click('.menu-pruebas-boton');
  await page.click('dialog.menu-pruebas >> text=Llenar con datos ficticios');
  await page.click('dialog.menu-pruebas >> text=Cerrar');
  await page.click('[data-accion="enviar"]');
  await page.waitForURL(/tramites\.html/);
  await page.waitForSelector('[data-solicitudes] .ficha');
  comprueba(/Corrige y reenvía/.test(await page.textContent('[data-solicitudes]')), t('menú de pruebas: en «Entrar», «Llenar con datos ficticios» llena CURP y contraseña de un caso y entra'));
  // Personal: «Entrar como» lleva a la bandeja; ahí no hay «En esta pantalla» (los filtros no se llenan ni se envían)
  await entraComoCaso(page, 'personal');
  await page.waitForURL(/revision\.html/);
  await page.click('.menu-pruebas-boton');
  const bloquesPersonal = await page.locator('dialog.menu-pruebas h3').allTextContents();
  comprueba(!bloquesPersonal.some((b) => b.startsWith('En esta pantalla')) && /personal/.test(await page.textContent('.menu-pruebas-ahora')),
    t('menú de pruebas: en la bandeja del personal no ofrece llenar ni simular el envío'));
  await page.click('dialog.menu-pruebas >> text=Empezar de cero');
  await page.waitForURL(/index\.html|\/$/);
  comprueba(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('apd.') && k !== 'apd.prueba.ultimo_uso').length === 0
    && APD_ARCHIVOS_PRUEBA.guardado().then((g) => !g.cuentas && !g.envios && !g.fotos)), t('menú de pruebas: «Empezar de cero» limpia la sesión y lo guardado'));
  // Del registro anterior: el menú abre «Crea tu cuenta» llenada con su CURP
  await entraComoCaso(page, 'kobo-vigente');
  comprueba(await page.waitForURL(/cuenta\.html\?migrada=/).then(() => page.waitForFunction(() => document.getElementById('curp').value.length === 18)).then(() => true, () => false),
    t('menú de pruebas: un caso del registro anterior abre «Crea tu cuenta» llenada con su CURP'));
  // …y con esa CURP se crea su cuenta (el selector aparte de «Crea tu cuenta» se quitó: decisión de Liber del 11/12/2026)
  comprueba(await page.locator('#menu-pruebas-migrada').count() === 0, t('menú de pruebas: «Crea tu cuenta» ya no trae un selector aparte del registro anterior'));
  // La fotografía está en su paso, todavía oculto («Crea tu cuenta» por pasos, 24/10/2026)
  await page.waitForSelector('[data-campo="foto"] .lista-arch li[data-estado="listo"]', { state: 'attached' });
  await pulsaEnviar(page);
  await page.waitForSelector('[data-acuse]:not([hidden])');
  comprueba(await page.isVisible('[data-cuenta-historial]'), t('menú de pruebas: crea la cuenta de alguien del registro anterior con su CURP'));
  await page.goto(BASE + 'index.html');
  await page.evaluate(() => localStorage.clear());
  await page.goto(BASE + 'cuenta.html');
  await page.click('.menu-pruebas-boton');
  await page.click('dialog.menu-pruebas >> text=Llenar con datos ficticios');
  await page.click('dialog.menu-pruebas >> text=Cerrar');
  await page.waitForSelector('[data-campo="foto"] .lista-arch li[data-estado="listo"]', { state: 'attached' });
  await pulsaEnviar(page);
  await page.waitForSelector('[data-acuse]:not([hidden])');
  bien(t('menú de pruebas: «Llenar con datos ficticios» crea una cuenta válida'));

  // Fichas de «Mis solicitudes»: cada estado muestra lo que le sirve a la persona
  const personaCon = (estado, cond = () => true) => {
    const sol = datos.solicitud.find((x) => x.estado === estado && cond(x));
    return sol && datos.solicitante.find((p) => p.id === sol.solicitante_id && p.estado === 'activa');
  };
  const fichaDe = (texto) => page.locator('[data-solicitudes] .ficha, [data-anteriores] .ficha', { hasText: texto }).first();
  const emitida = personaCon('acreditada', (x) => datos.acreditacion.some((a) => a.solicitud_id === x.id));
  if (emitida) {
    await entra(page, emitida.curp);
    const f = await fichaDe('Acreditación emitida').textContent();
    // Emisión y vencimiento van en su tarjeta de «Mis acreditaciones», con el mismo número rotulado (D25)
    const a = (await page.locator('[data-acreditaciones] .ficha').allTextContents()).join(' ');
    comprueba(/Número de acreditación/.test(f) && !/Emitida el|Vence el/.test(f) && !/Sede|Calificación|Asistencia|Duración/.test(f) && /Número de acreditación/.test(a) && /Emitida el/.test(a),
      t('mis solicitudes: la acreditación emitida muestra su número, sin repetir la vigencia ni los datos del curso'));
    await page.click('[data-sesion] button');
  }
  const conGrupo = personaCon('inscrita', (x) => datos.inscripcion.some((i) => i.solicitud_id === x.id && i.activa && ['confirmado', 'en_curso'].includes(datos.grupo.find((g) => g.id === i.grupo_id).estado)));
  if (conGrupo) {
    await entra(page, conGrupo.curp);
    const ficha = fichaDe('Con grupo asignado');
    const f = await ficha.textContent();
    // Si el curso ya empezó no dice «Preséntate el …» sino en qué día va (auditoría 2026-10-18, D13); siempre, la fecha del examen
    const g = datos.grupo.find((x) => datos.inscripcion.some((i) => i.grupo_id === x.id && i.activa && datos.solicitud.some((s) => s.id === i.solicitud_id && s.solicitante_id === conGrupo.id)));
    const empezo = g && g.fecha_inicio <= datos.fecha_corte;
    comprueba((empezo ? /Tu curso empezó el/.test(f) && /Hoy es el día\s*\d+ de \d+/.test(f) && !/Preséntate el/.test(f) : /Preséntate el/.test(f) && /El curso termina el/.test(f))
      // En el curso de primera vez el último día es «Día 5: repaso de conocimientos y examen final» (sesión del 23/10/2026)
      && /(Examen|examen final)\s*(lunes|martes|miércoles|jueves|viernes|sábado|domingo) \d{1,2} de [a-z]+ de \d{4}/.test(f) && /Lugar del curso/.test(f) && !/Duración|Inicia el/.test(f),
      t(`mis solicitudes: con grupo, dice ${empezo ? 'en qué día del curso va' : 'cuándo presentarse'}, la fecha del examen y dónde`));
    comprueba(/identificación oficial/.test(f) && /examen/.test(f) && /\d\.\d o más/.test(f) && await ficha.locator('ol.secuencia > li').count() >= 4,
      t('mis solicitudes: con grupo, «Qué sigue» dice que lleve la identificación, cuándo es el examen y la calificación mínima'));
    comprueba(/a las \d{1,2}:\d{2}/.test(f) && await ficha.locator('.datos-por-confirmar', { hasText: 'hora de entrada' }).count() === 0, t('mis solicitudes: con grupo confirmado, dice la hora de entrada (apd.grupo.hora_entrada)'));
    await page.click('[data-sesion] button');
  }
  const conCita = personaCon('validada_en_linea', citaSencilla);
  if (conCita) {
    await entra(page, conCita.curp);
    // La dirección de la sede ya no va por confirmar: la confirmó Liber el 23/10/2026 (P68)
    comprueba(await page.locator('[data-solicitudes] .datos-por-confirmar').count() === 3,
      t('mis solicitudes: concepto, monto y referencia del pago se marcan en amarillo, por confirmar; la dirección de la sede ya no'));
    comprueba(/Lugar de la cita\s*Vivero Nezahualcóyotl, Canal de Chalco s\/n, colonia Ciénega Grande, Alcaldía Xochimilco/.test(await page.textContent('[data-solicitudes]')),
      t('mis solicitudes: la cita es en el Vivero Nezahualcóyotl, con su dirección'));
    // D4 (auditoría 2026-10-18): fecha, hora y lugar al principio de la ficha, antes de los datos de pago; el paso con su fecha
    const cita = await page.$eval('[data-solicitudes] .ficha', (fi) => {
      const c = fi.querySelector('.ficha-cita'); const pago = Array.from(fi.querySelectorAll('.aviso')).find((x) => /Datos para tu pago/.test(x.textContent));
      return { antes: Boolean(c && pago && (c.compareDocumentPosition(pago) & Node.DOCUMENT_POSITION_FOLLOWING)), paso: (fi.querySelector('ol.secuencia') || {}).textContent || '' };
    });
    // Con fecha larga: es lo que la persona tiene que recordar (decisión 16 b del 20/10; C5-01)
    comprueba(cita.antes && /Acude a tu cita el (lunes|martes|miércoles|jueves|viernes|sábado|domingo) \d{1,2} de [a-z]+ de \d{4} a las \d{2}:\d{2}/.test(cita.paso), t('mis solicitudes: la cita va antes de los datos de pago y «Acude a tu cita» dice cuándo, con fecha larga'));
    await page.click('[data-sesion] button');
  }
  comprueba(Boolean(emitida && conGrupo && conCita), t('mis solicitudes: hay ficticios para revisar las tres fichas'));

  comprueba(errores.length === 0, t(`sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));
  await contexto.close();

}

// ── Solicitud de la persona: regresos, borrador y documentos ya cargados (auditoría 2026-10-18: B2, B6, B7, B12, B13, D1) ──
// Persona activa sin trámite en curso ni acreditaciones: puede iniciar una solicitud de poda nueva
const libre = datos.solicitante.find((p) => p.estado === 'activa' && !datos.acreditacion.some((a) => a.solicitante_id === p.id)
  && !datos.solicitud.some((s) => s.solicitante_id === p.id && !FINALES.includes(s.estado)));
async function solicitudRegresos(navegador, ancho, alto, sufijo) {
  const contexto = await navegador.newContext({ timezoneId: ZONA, viewport: { width: ancho, height: alto } });
  const page = await contexto.newPage();
  const errores = [];
  page.on('console', (m) => { if (m.type() === 'error') errores.push(`${page.url()} · ${m.text()}`); });
  page.on('pageerror', (e) => errores.push(`${page.url()} · ${e.message}`));
  const t = (m) => `[solicitud ${sufijo}] ${m}`;
  const llega = (re) => page.waitForURL(re, { timeout: 5000 }).then(() => true, () => false);
  const enPaso = (re) => page.waitForFunction((r) => { const p = document.querySelector('section[data-paso]:not([hidden]) .titulo-paso'); return p && new RegExp(r).test(p.textContent); }, re, { timeout: 4000 }).then(() => true, () => false);

  // B7: un enlace con ?folio= sin sesión pasa por «Entrar» y regresa a la misma solicitud, con su folio
  await page.goto(BASE + `solicitud.html?folio=${conObs.folio}`);
  await page.waitForURL(/entrar\.html/);
  comprueba(new URL(page.url()).searchParams.get('volver') === `solicitud.html?folio=${conObs.folio}`, t('B7: «Entrar» conserva la consulta de la pantalla pedida (?folio=)'));
  await page.fill('#curp', persona(conObs.solicitante_id).curp);
  await page.fill('#contrasena', CONTRASENA);
  await page.click('[data-accion="enviar"]');
  comprueba(await llega(new RegExp(`solicitud\\.html\\?folio=${conObs.folio}$`)) && await enPaso('Carga tus documentos'), t('B7: después de entrar llega a la corrección de su solicitud'));
  // Adscripción en la solicitud (decisión 2026-12-11; sustituye a B6, que mandaba a «Mi perfil»): al corregir, trae la que
  // ya tenía la solicitud
  comprueba(await page.isChecked(`input[name="adscrito"][value="${conObs.adscripcion === 'independiente' ? 'no' : 'si'}"]`)
    && await page.locator('a[href^="datos.html?"]').count() === 0,
    t(`solicitud: al corregir, trae la adscripción que ya tenía la solicitud (${conObs.adscripcion}) y ya no manda a «Mi perfil»`));
  // P148 (estándar 1.5.0): lo que la página precarga al continuar una solicitud no crea un borrador; sólo la persona
  await page.waitForTimeout(800);
  comprueba(await page.isHidden('[data-franja-borrador]') && await page.evaluate((f) => !Object.keys(localStorage).some((k) => k.startsWith('apd.borrador.') && k.endsWith(`.${f}`)), conObs.folio),
    t('P148: continuar una solicitud precargada, sin tocar nada, no crea un borrador'));
  // D1: en la revisión, lo ya cargado se dice «Ya cargado», no «No indicado»
  for (const n of await page.$$eval(`${pasoVisible} [data-campo^="doc_"][data-requerido]`, (els) => els.filter((e) => e.offsetParent !== null).map((e) => e.dataset.campo))) {
    await page.setInputFiles(`[data-campo="${n}"] [data-archivos] > input[type="file"]`, PDF);
    await page.waitForSelector(`[data-campo="${n}"] [data-archivos] .lista-arch li[data-estado="listo"]`);
  }
  await page.click(`${pasoVisible} [data-accion="siguiente"]`);
  await page.waitForSelector('section[data-revision]:not([hidden])');
  // Estándar 1.8.0 (1.6.2, C3-01): un bloque por paso con un solo «Editar»; el de los documentos se busca por su título
  const docsRev = await page.$$eval('[data-revision-lista] .rev-bloque', (bs) => (bs.find((b) => b.querySelector('.rev-rotulo').textContent.trim() === 'Documentos') || {}).textContent || '');
  // Desde el 14/12/2026 (al corregir, sólo lo observado) lo aceptado ya no se lista: sólo lo que se vuelve a cargar
  comprueba(!/No indicado|Ya cargado:/.test(docsRev) && docsRev.length > 0,
    t('al corregir, «Revisa antes de enviar» lista sólo los documentos que se vuelven a cargar, sin «No indicado» ni lo ya aceptado'));
  await page.click('[data-sesion] button');

  // B2: «Atrás» del navegador regresa al paso anterior; al recargar, la franja ofrece seguir con lo capturado y los documentos
  await entra(page, libre.curp);
  await page.goto(BASE + 'solicitud.html');
  await page.waitForFunction(() => document.getElementById('tramite').value === 'poda_nueva');
  comprueba(await page.isHidden('[data-franja-borrador]'), t('B2: sin nada capturado no hay borrador que ofrecer'));
  await aPerfil(page);
  await page.selectOption('#nivel_estudios', 'tecnica');
  await page.fill('#carrera_tecnica', 'Técnico en jardinería');
  await page.click(`${pasoVisible} [data-accion="siguiente"]`);
  await respondeFactura(page);
  const campos = await page.$$eval(`${pasoVisible} [data-campo^="doc_"][data-requerido]`, (els) => els.filter((e) => e.offsetParent !== null).map((e) => e.dataset.campo));
  // Con una solicitud anterior aceptada, identificación y domicilio no se piden otra vez (ficha D2, 14/12/2026): se cargan
  // los obligatorios que haya, hasta dos
  const cargados = campos.slice(0, 2);
  for (const n of cargados) {
    await page.setInputFiles(`[data-campo="${n}"] [data-archivos] > input[type="file"]`, PDF);
    await page.waitForSelector(`[data-campo="${n}"] .lista-arch li[data-estado="listo"]`);
  }
  await page.waitForTimeout(1000);
  await page.goBack();
  comprueba(await enPaso('Tu trabajo y tus estudios') && /solicitud\.html/.test(page.url()), t('B2: «Atrás» del navegador regresa al paso anterior, sin salir de la solicitud'));
  await page.goForward();
  comprueba(await enPaso('Carga tus documentos'), t('B2: «Adelante» vuelve al paso de documentos'));
  await page.reload();
  await page.waitForFunction(() => document.getElementById('tramite').value === 'poda_nueva');
  comprueba(await page.isVisible('[data-franja-borrador]'), t('B2: al recargar, la franja ofrece seguir donde iba'));
  // 1.5.1: un solo botón guinda por pantalla; «Recuperar borrador» es secundario
  const recuperar = await page.$eval('[data-borrador="recuperar"]', (b) => ({ texto: b.textContent.trim(), clase: b.className }));
  comprueba(recuperar.texto === 'Recuperar borrador' && /btn-secundario/.test(recuperar.clase) && !/btn-primario/.test(recuperar.clase),
    t(`1.5.1: «Recuperar borrador» es un botón secundario (${recuperar.texto} · ${recuperar.clase})`));
  await page.click('[data-borrador="recuperar"]');
  const recuperados = await page.waitForFunction((n) => document.querySelectorAll('[data-archivos] .lista-arch li[data-estado="listo"]').length === n, cargados.length, { timeout: 5000 }).then(() => true, () => false);
  comprueba(recuperados && cargados.length > 0 && await enPaso('Carga tus documentos') && await page.inputValue('#carrera_tecnica') === 'Técnico en jardinería',
    t(`B2: «Recuperar borrador» recupera el paso, lo escrito y los ${cargados.length} documentos cargados`));
  comprueba(/Borrador recuperado/.test(await page.textContent('[data-borrador-recuperado]')) && await page.isVisible('[data-borrador-recuperado]'),
    t('B2: la recuperación se dice también en pantalla'));
  for (const n of campos.slice(2)) {
    await page.setInputFiles(`[data-campo="${n}"] [data-archivos] > input[type="file"]`, PDF);
    await page.waitForSelector(`[data-campo="${n}"] .lista-arch li[data-estado="listo"]`);
  }
  await page.click(`${pasoVisible} [data-accion="siguiente"]`);
  await page.waitForSelector('section[data-revision]:not([hidden])');
  // B13: después de «Editar», «Continuar» regresa directo a la revisión
  await page.locator('[data-revision-lista] .rev-bloque', { has: page.locator('.rev-rotulo', { hasText: 'Trámite' }) }).locator('[data-editar]').click();
  const boton = await page.textContent(`${pasoVisible} [data-accion="siguiente"]`);
  await page.click(`${pasoVisible} [data-accion="siguiente"]`);
  comprueba(/Volver a la revisión/.test(boton) && await enPaso('Revisa antes de enviar'), t('B13: después de «Editar», «Volver a la revisión» regresa directo, sin recorrer los pasos'));
  await marcaCasillas(page);
  // P148 · el borrador del núcleo recupera la revisión con todos los documentos (proveedor de archivos), pero no las
  // declaraciones: se vuelven a marcar cada vez
  await page.waitForTimeout(1500);
  await page.reload();
  await page.waitForSelector('[data-franja-borrador]:not([hidden])');
  await page.click('[data-borrador="recuperar"]');
  const todos = await page.waitForFunction((n) => document.querySelectorAll('[data-archivos] .lista-arch li[data-estado="listo"]').length === n, campos.length, { timeout: 5000 }).then(() => true, () => false);
  const marcadas = await page.$$eval('input[name="protesta"], input[name="aviso"], input[name="humano"]', (l) => l.filter((c) => c.checked).length);
  comprueba(todos && await enPaso('Revisa antes de enviar') && marcadas === 0,
    t(`P148: el borrador recupera la revisión con los ${campos.length} documentos y sin las declaraciones (${marcadas} marcadas)`));
  await marcaCasillas(page);
  await page.click('[data-accion="enviar"]');
  await page.waitForSelector('[data-acuse]:not([hidden])');
  comprueba(await page.evaluate(() => !Object.keys(localStorage).some((k) => k.startsWith('apd.borrador.') && k.endsWith('.nueva'))), t('B2: al enviar, el borrador se borra'));
  await page.goBack();
  comprueba(await llega(/tramites\.html/), t('B2: «Atrás» desde el acuse lleva a «Mis trámites», no al formulario enviado'));

  // B12: con la sesión abierta, el inicio y «Crea tu cuenta» llevan a «Mis trámites»
  await page.goto(BASE + 'index.html');
  comprueba(await page.waitForSelector('.menu-inicio a[href="tramites.html"]', { timeout: 3000 }).then(() => true, () => false) && await page.locator('.menu-inicio a[href="entrar.html"]').count() === 0,
    t('B12: con sesión, el inicio ofrece «Mis trámites» en lugar de «Crea tu cuenta» y «Entra»'));
  await page.goto(BASE + 'cuenta.html');
  comprueba(await page.waitForSelector('[data-con-sesion]:not([hidden]) a[href="tramites.html"]', { timeout: 3000 }).then(() => true, () => false),
    t('B12: con sesión, «Crea tu cuenta» dice con quién entraste y lleva a «Mis trámites»'));
  comprueba(errores.length === 0, t(`sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));
  await contexto.close();
}

// ── Etapa 2 · pantallas del personal: bandeja y revisión documental (decisiones 2026-10-16) ──
const enviadas = datos.solicitud.filter((s) => s.estado === 'enviada');
const porClasificar = enviadas.find((s) => s.perfil_academico === 'por_clasificar');
const noCumple = enviadas.find((s) => s.perfil_academico === 'no_cumple');
const reenviada = enviadas.find((s) => datos.revision.some((r) => r.solicitud_id === s.id));
const rechazada = datos.solicitud.find((s) => s.estado === 'rechazada');
/* Recorrido completo de la prueba, guardado en el navegador (decisión 2026-10-17): crear una cuenta con fotografía,
   cerrar la pestaña, entrar con SU contraseña en otra, enviar una solicitud de poda nueva con documentos reales y verla
   en la bandeja y en la revisión del personal con todos sus documentos y su fotografía. */
async function recorridoGuardado(navegador) {
  const contexto = await navegador.newContext({ timezoneId: ZONA, viewport: { width: 1440, height: 900 } });
  const t = (m) => `[guardado] ${m}`;
  const errores = [];
  const vigila = (page) => {
    page.on('pageerror', (e) => errores.push(`${page.url()} · ${e.message}`));
    // Lo guardado en el navegador que no se pudo aplicar (archivos-prueba.js lo avisa en la consola)
    page.on('console', (m) => { if (m.type() === 'warning' && /no se pudo aplicar lo guardado/.test(m.text())) errores.push(`${page.url()} · ${m.text()}`); });
    return page;
  };
  const real = { name: 'escaneado.pdf', mimeType: 'application/pdf', buffer: readFileSync(new URL('../datos/documentos/identificacion_oficial.pdf', import.meta.url)) };
  const P = { nombre: 'Rocío', primer_apellido: 'Guardado', segundo_apellido: 'Ejemplo', nacimiento: '1987-03-15' };
  P.curp = conDigito(globalThis.FORMKIT_VALIDACIONES.prefijoCurp({ nombre: P.nombre, primer: P.primer_apellido, segundo: P.segundo_apellido }, P.nacimiento, 'M', 'NE') + '0');
  // 1 · Crea su cuenta y cierra la pestaña
  let page = vigila(await contexto.newPage());
  await page.goto(BASE + 'cuenta.html');
  await llenaCuenta(page, P);
  await pulsaEnviar(page);
  await page.waitForSelector('[data-acuse]:not([hidden])');
  await page.close();
  // 2 · Otra pestaña: la sesión sigue; sale y vuelve a entrar con su propia contraseña
  page = vigila(await contexto.newPage());
  await page.goto(BASE + 'tramites.html');
  await page.waitForSelector('[data-solicitudes] .vacio, [data-solicitudes] .ficha');
  comprueba(/ROCÍO GUARDADO|Rocío Guardado/i.test(await page.textContent('[data-sesion]')), t('la sesión sigue abierta en otra pestaña'));
  await page.click('[data-sesion] button');
  await page.goto(BASE + 'entrar.html');
  await page.fill('#curp', P.curp);
  await page.fill('#contrasena', CONTRASENA);
  await page.click('[data-accion="enviar"]');
  await page.waitForSelector('[data-estado-envio]:not([hidden])');
  bien(t('con la contraseña común de prueba no entra: la cuenta tiene la suya'));
  await page.fill('#contrasena', 'una frase larga de prueba');
  await page.click('[data-accion="enviar"]');
  await page.waitForURL(/tramites\.html/);
  bien(t('vuelve a entrar con la contraseña que puso al crear la cuenta'));
  // 3 · Envía una solicitud de poda nueva con documentos reales
  await page.goto(BASE + 'solicitud.html?tipo=poda');
  await page.waitForFunction(() => document.getElementById('tramite').value === 'poda_nueva');
  await aPerfil(page);
  await page.selectOption('#nivel_estudios', 'tecnica');
  await page.fill('#carrera_tecnica', 'Técnico en jardinería');
  await siguiente(page);
  await respondeFactura(page);
  const campos = await page.$$eval(`${pasoVisible} [data-campo^="doc_"][data-requerido]`, (els) => els.filter((e) => e.offsetParent !== null).map((e) => e.dataset.campo));
  for (const n of campos) {
    await page.setInputFiles(`[data-campo="${n}"] [data-archivos] > input[type="file"]`, real);
    await page.waitForSelector(`[data-campo="${n}"] .lista-arch li[data-estado="listo"]`);
  }
  await siguiente(page);
  await marcaCasillas(page);
  await page.click('[data-accion="enviar"]');
  await page.waitForSelector('[data-acuse]:not([hidden])');
  const folio = (await page.textContent('[data-acuse-folio]')).trim();
  await page.goto(BASE + 'tramites.html');
  await page.waitForSelector('[data-solicitudes] .ficha');
  comprueba((await page.textContent('[data-solicitudes]')).includes(folio), t('«Mis trámites» muestra la solicitud enviada'));
  await page.close();
  // 4 · El personal, en otra pestaña: la ve primero y con todos sus documentos y la fotografía
  page = vigila(await contexto.newPage());
  await page.goto(BASE + 'revision.html');
  await page.waitForSelector(`[data-filas] tr[data-folio="${folio}"]`);
  // Orden sólo por espera (Liber, 15/12/2026): la recién enviada es la más reciente y va al final
  comprueba(await page.getAttribute('[data-filas] tr:last-child', 'data-folio') === folio, t('la solicitud llega a la bandeja del personal, al final (la que menos espera)'));
  await page.goto(BASE + `revisar.html?folio=${folio}`);
  await page.waitForSelector('#formulario:not([hidden])');
  // Por pasos (decisión de Liber del 24/10/2026): un paso por cada documento que cargó, no cuatro fijos
  const docs = (await docsRevision(page)).length;
  comprueba(docs === campos.length, t(`la revisión tiene un paso por cada uno de los ${campos.length} documentos que se cargaron`));
  // Desde 1280 px la fotografía se ve arriba de los pasos (pedido de Liber del 14/12/2026); debajo, en la cabeza
  await page.locator('[data-persona] .perfil-imagen, .persona-lateral .perfil-imagen').filter({ visible: true }).first().waitFor();
  comprueba(await page.evaluate(() => { const i = [...document.querySelectorAll('[data-persona] .perfil-imagen, .persona-lateral .perfil-imagen')].find((x) => x.checkVisibility()); return i.complete && i.naturalWidth > 0; }),
    t('la revisión muestra la fotografía que cargó la persona'));
  // 5 · El personal observa un documento y acepta los demás; la confirmación queda a la vista, sin el visor
  const [primero, ...resto] = campos.map((c) => c.replace(/^doc_poda_nueva_/, ''));
  await decideDoc(page, primero, 'con_observacion', 'No se lee completo: vuelve a escanearlo.');
  for (const k of resto) await decideDoc(page, k, 'aceptado');
  await pulsaEnviar(page);
  await page.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
  comprueba(!(await page.evaluate(() => document.querySelector('[data-visor]').open)) && await page.evaluate(() => document.querySelector('[data-hecho]:not(.pasos-btn)').getBoundingClientRect().top < window.innerHeight),
    t('al registrar, el visor se cierra y la confirmación queda a la vista'));
  await page.goto(BASE + 'revision.html');
  await page.waitForSelector('[data-filas] tr');
  // «Revisadas en esta prueba» se quitó (Liber, 19/12/2026): lo revisado sólo sale de la bandeja
  comprueba(await page.locator(`[data-filas] tr[data-folio="${folio}"]`).count() === 0 && !(await page.$('[data-revisadas]')) && !/Revisadas en esta prueba/.test(await page.textContent('main')),
    t('la revisada sale de la bandeja, que ya no lista «Revisadas en esta prueba»'));
  // 6 · La persona ve sus observaciones en «Mis trámites»
  await page.goto(BASE + 'tramites.html');
  await page.waitForSelector('[data-solicitudes] .ficha');
  const ficha = await page.locator('[data-solicitudes] .ficha', { hasText: folio }).textContent();
  comprueba(/Corrige y reenvía/.test(ficha) && /Lo que debes corregir/.test(ficha) && /vuelve a escanearlo/.test(ficha), t('la persona ve «Corrige y reenvía» y, arriba, qué corregir'));
  // 7 · Corrige y reenvía; el personal la revisa otra vez y la valida con su cita
  await page.goto(BASE + `solicitud.html?folio=${folio}`);
  await page.waitForFunction(() => document.getElementById('tramite').value === 'poda_nueva');
  await siguiente(page);
  await page.setInputFiles(`[data-campo="doc_poda_nueva_${primero}"] [data-archivos] > input[type="file"]`, real);
  await page.waitForSelector(`[data-campo="doc_poda_nueva_${primero}"] .lista-arch li[data-estado="listo"]`);
  await siguiente(page);
  await marcaCasillas(page);
  await page.click('[data-accion="enviar"]');
  await page.waitForSelector('[data-acuse]:not([hidden])');
  await page.goto(BASE + 'revision.html');
  await page.waitForSelector(`[data-filas] tr[data-folio="${folio}"]`);
  comprueba(/Segunda/.test(await page.textContent(`[data-filas] tr[data-folio="${folio}"]`)), t('la reenviada vuelve a la bandeja en su segunda revisión'));
  await page.goto(BASE + `revisar.html?folio=${folio}`);
  await page.waitForSelector('#formulario:not([hidden])');
  // 2.ª vuelta (decisión 2026-10-18): sólo se decide lo corregido; lo aceptado antes se ve, sin pedir decisión
  // Cada documento en su paso: el corregido pide decisión; los aceptados antes lo dicen, sin pedirla
  // (sin pasar de paso: avanzar pediría decidir antes el corregido)
  // Lo aceptado antes ya no es un paso (pedido de Liber del 14/12/2026): no se decide ni se recorre
  const pide = (k) => page.evaluate((x) => document.getElementById(`decidir_${x}`).value === 'si' && Boolean(document.querySelector(`[data-doc="${x}"]`)), k);
  const pidenResto = []; for (const k of resto) pidenResto.push(await pide(k));
  comprueba(await pide(primero) && resto.every(Boolean) && !pidenResto.some(Boolean),
    t('2.ª vuelta: sólo se decide el documento corregido; los aceptados antes no se vuelven a revisar'));
  await decideDoc(page, primero, 'aceptado');
  await alPaso(page, 'Fecha de la cita');
  // Fecha día/mes/año (formato «fecha-dma», D9): el mínimo va en data-min del campo, como AAAA-MM-DD
  const dia = await page.getAttribute('[data-campo="cita_fecha"]', 'data-min');
  // Calendario (Liber, 18/10/2026): el botón abre el calendario del navegador con el mismo mínimo; lo elegido se escribe
  // en dd/mm/aaaa. El calendario nativo no se puede pulsar en la prueba: se elige la fecha en su control.
  await page.click('[data-calendario="cita_fecha"]');
  const nat = page.locator('[data-campo="cita_fecha"] .control-calendario-nativo');
  comprueba(await nat.getAttribute('min') === dia, t('el calendario de la cita toma el mismo mínimo que el campo'));
  await page.keyboard.press('Escape');
  await nat.evaluate((n, v) => { n.value = v; n.dispatchEvent(new Event('change', { bubbles: true })); }, dia);
  comprueba(await page.inputValue('#cita_fecha') === dia.split('-').reverse().join('/'), t('la fecha elegida en el calendario queda en dd/mm/aaaa'));
  await page.check('input[name="cita_hora"][value="12:30"]');
  await pulsaEnviar(page);
  await page.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
  bien(t('la segunda revisión la valida con su cita'));
  // 8 · Cita de cotejo: aparece en la agenda de su día; un documento no coincide y la cita queda en pausa
  await page.goto(BASE + `citas.html?dia=${dia}`);
  await page.waitForSelector(`[data-filas] tr[data-folio="${folio}"]`);
  comprueba(/Por atender/.test(await page.textContent(`[data-filas] tr[data-folio="${folio}"]`)), t('la cita aparece en la agenda de su día, por atender'));
  await page.fill('#buscar', P.curp);
  // Se filtra al dejar de teclear (D4-04): se espera a que la agenda muestre los resultados de todos los días
  await page.waitForFunction(() => /todos los días/.test(document.querySelector('[data-dia]').textContent));
  comprueba(await page.isVisible(`[data-filas] tr[data-folio="${folio}"]`) && /todos los días/.test(await page.textContent('[data-dia]')), t('la búsqueda por CURP la encuentra en todos los días'));
  await abreCotejo(page, folio);
  await page.check('input[name="identidad"][value="misma"]', { force: true });
  await sigPaso(page);
  // Un paso por documento (pedido de Liber del 14/12/2026)
  const aCotejar = await page.$$eval('#formulario [data-doc]', (a) => a.map((x) => x.dataset.doc));
  comprueba(aCotejar.length === campos.length, t(`el cotejo pide los ${campos.length} documentos, uno por paso`));
  const [distinto, ...iguales] = aCotejar;
  await page.check(`input[name="coincide_${distinto}"][value="no"]`, { force: true });
  await page.fill(`#diferencia_${distinto}`, 'Trae una versión distinta de la que cargó.');
  for (const k of iguales) { await sigPaso(page); await page.check(`input[name="coincide_${k}"][value="si"]`, { force: true }); }
  await sigPaso(page);
  comprueba(await tituloPaso(page) === 'Resultado' && !(await page.isVisible('[data-campo="pago"]')), t('con un documento que no coincide no se pregunta por el pago: del último documento se pasa al resultado'));
  await page.check('input[name="hoy_documento"][value="si"]', { force: true });
  comprueba((await page.textContent('[data-accion="enviar"]')).trim() === 'Poner la cita en pausa', t('el botón dice «Poner la cita en pausa»'));
  await page.click('[data-accion="enviar"]');
  await page.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])', { timeout: 8000 }).catch(async (e) => {
    if (process.env.CAPTURA_FALLA) await page.screenshot({ path: process.env.CAPTURA_FALLA, fullPage: true });
    throw e;
  });
  // 9 · La persona ve la pausa, carga el documento correcto y el personal lo ve para retomar
  await page.goto(BASE + 'tramites.html');
  await page.waitForSelector('[data-solicitudes] .ficha');
  const enPausa = await page.locator('[data-solicitudes] .ficha', { hasText: folio }).textContent();
  comprueba(/Cita en pausa/.test(enPausa) && /versión distinta/.test(enPausa), t('la persona ve «Cita en pausa» y qué no coincidió'));
  // Alta 6 de la auditoría integral: al día siguiente, la persona ve que la pausa venció y ya no puede cargar
  const otroDia = (() => { const d = new Date(`${dia}T12:00:00-06:00`); d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10); })();
  await page.route('**/datos/ficticios.json*', async (r) => { const res = await r.fetch(); const j = await res.json(); j.fecha_corte = otroDia; await r.fulfill({ response: res, json: j }); });
  await page.goto(BASE + 'tramites.html');
  await page.waitForSelector('[data-solicitudes] .ficha');
  const vencida = page.locator('[data-solicitudes] .ficha', { hasText: folio });
  comprueba(/La pausa venció/.test(await vencida.textContent()) && await vencida.locator(`a[href^="corregir.html"]`).count() === 0, t('al día siguiente: «La pausa venció», sin «Cargar el documento»'));
  await page.goto(BASE + `corregir.html?folio=${folio}`);
  await page.waitForFunction(() => /venció/.test(document.querySelector('[data-cargando]').textContent));
  comprueba(await page.isHidden('#formulario'), t('al día siguiente, «Cargar el documento» dice que la pausa venció y no deja cargar'));
  await page.unroute('**/datos/ficticios.json*');
  await page.goto(BASE + 'tramites.html');
  await page.waitForSelector('[data-solicitudes] .ficha');
  await page.click(`a[href="corregir.html?folio=${folio}"]`);
  await page.waitForSelector('#formulario:not([hidden])');
  comprueba(await page.$$eval('[data-campo^="doc_"]', (els) => els.filter((e) => e.offsetParent !== null).length) === 1, t('«Cargar el documento correcto» pide sólo el que no coincidió'));
  await page.setInputFiles(`[data-campo="doc_${distinto}"] [data-archivos] > input[type="file"]`, real);
  await page.waitForSelector(`[data-campo="doc_${distinto}"] .lista-arch li[data-estado="listo"]`);
  await page.click('[data-accion="enviar"]');
  await page.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
  await page.goto(BASE + `citas.html?dia=${dia}`);
  await page.waitForSelector(`[data-filas] tr[data-folio="${folio}"]`);
  comprueba(/Documento cargado/.test(await page.textContent(`[data-filas] tr[data-folio="${folio}"]`)), t('la agenda dice «Documento cargado · retomar»'));
  // 10 · Retoma: sólo ese documento; con el pago y la factura, el cotejo termina y se abre el expediente
  await abreCotejo(page, folio);
  // Un paso por documento (pedido de Liber del 14/12/2026): al retomar, el único paso de documento es el que no coincidió
  comprueba(await page.locator('[data-campo="se_presento"], [data-campo="identidad"]').count() === 0 && await page.$eval(pasoVisible, (x) => x.dataset.pasoDoc) === distinto
    && await page.locator('#formulario [data-doc]').count() === 1, t('al retomar sólo se coteja el documento que no coincidió (sin el paso «¿Es la persona?»)'));
  await page.check(`input[name="coincide_${distinto}"][value="si"]`, { force: true });
  await sigPaso(page);
  await page.check('input[name="pago"][value="si"]', { force: true });
  // La factura ya no se carga en la cita (bloque 3 de facturación, decisión D5 de Liber del 13/12/2026): la carga Facturación
  comprueba(await page.locator('[data-campo="factura_pago"], [data-campo="factura_xml"], #factura_rfc').count() === 0, t('cotejo: la factura ya no se carga en la cita'));
  await sigPaso(page);
  // El número lo da el sistema al terminar, no se anticipa al abrir (auditoría «intentar romperlo», F2 A4)
  comprueba(/se abre su expediente físico/.test(await page.textContent('[data-resumen]')) && !(await page.textContent('[data-resumen]')).includes('EXP-'),
    t('el resultado anuncia que se abre el expediente, sin anticipar un número que puede tomar otra ventanilla'));
  await page.click('[data-accion="enviar"]');
  await page.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
  const exp = (await page.textContent('[data-hecho]:not(.pasos-btn)')).match(/EXP-\d{4}-\d{4}/);
  comprueba(Boolean(exp), t(`el cotejo terminado muestra el expediente${exp ? ' ' + exp[0] : ''}`));
  const pasos = await page.$$eval('[data-hecho]:not(.pasos-btn) ol.secuencia > li', (l) => l.map((x) => x.textContent));
  comprueba(pasos.length === 4 && /expediente físico/.test(pasos[0]) && /Facturación/.test(pasos[1]) && /grupo/.test(pasos[2]) && /Qué sigue/.test(await page.textContent('[data-hecho]:not(.pasos-btn)')),
    t('el cotejo terminado dice qué sigue en pasos numerados: el expediente, la factura de Facturación y el grupo'));
  await page.goto(BASE + 'tramites.html');
  await page.waitForSelector('[data-solicitudes] .ficha');
  let lista = await page.locator('[data-solicitudes] .ficha', { hasText: folio }).textContent();
  comprueba(/En espera de curso/.test(lista) && exp && lista.includes(exp[0]) && /emite la factura de tu pago/.test(lista),
    t('la persona ve «En espera de curso», su número de expediente y que la Secretaría emite su factura'));
  // 11 · Facturación: la solicitud está «por facturar»; carga el PDF y el XML, y la persona entra a la espera de grupo
  await page.goto(BASE + 'facturacion.html');
  await page.waitForSelector(`[data-filas] tr[data-folio="${folio}"]`);
  comprueba(/hoy/.test(await page.textContent(`[data-filas] tr[data-folio="${folio}"]`)), t('«Facturación»: la solicitud aparece por facturar, desde hoy'));
  await page.click(`[data-filas] tr[data-folio="${folio}"] a`);
  await page.waitForSelector('#factura:not([hidden])');
  comprueba(await page.locator('#factura_rfc, #factura_razon_social, #factura_folio_fiscal').count() === 0, t('«Cargar la factura»: los datos de la factura no se capturan a mano'));
  await page.setInputFiles('[data-campo="factura_pago"] [data-archivos] > input[type="file"]', real);
  await page.waitForSelector('[data-campo="factura_pago"] .lista-arch li[data-estado="listo"]');
  await cargaFactura(page, { folio: '6f1c2d3e-4a5b-4c6d-8e7f-9a0b1c2d3e4f' });
  await page.waitForSelector('[data-factura-leida]:not([hidden]) .linea-datos');
  comprueba(/XAXX010101000/.test(await page.textContent('[data-factura-leida]')) && /6F1C2D3E-4A5B-4C6D-8E7F-9A0B1C2D3E4F/.test(await page.textContent('[data-factura-leida]'))
    && /una sola exhibición/.test(await page.textContent('[data-factura-leida]')), t('«Cargar la factura»: muestra lo leído del XML (RFC, folio fiscal, total y método de pago)'));
  // El RFC de la Secretaría como emisora es un parámetro (decisión de Liber del 13/12/2026): vacío no se revisa
  const emisor = await page.evaluate(() => {
    const x = { rfc_emisor: 'EKU9003173C9', folio_fiscal: 'X', rfc_receptor: 'XAXX010101000', metodo_pago: 'PUE', total: 99999 };
    const d = (valor) => ({ parametro: [{ clave: 'factura_rfc_emisor', valor }], factura: [], solicitud: [], reposicion: [] });
    return [APD.reglaFactura(d('SMA010101AB1'), {}, x).error || '', APD.reglaFactura(d(''), {}, x).error || ''];
  });
  comprueba(/no la emitió la Secretaría/.test(emisor[0]) && !emisor[1], t('factura: con el RFC de la Secretaría configurado, una factura de otro emisor se rechaza; vacío, no se revisa'));
  await page.click('#factura [data-accion="enviar"]');
  await page.waitForSelector('[data-hecho]:not([hidden])');
  comprueba(/Factura registrada/.test(await page.textContent('[data-hecho]')) && /6F1C2D3E-4A5B-4C6D-8E7F-9A0B1C2D3E4F/.test(await page.textContent('[data-hecho]')), t('«Cargar la factura»: «Factura registrada» con su folio fiscal'));
  await page.goto(BASE + 'facturacion.html');
  await page.waitForSelector('[data-filas-facturadas] tr[data-folio="6F1C2D3E-4A5B-4C6D-8E7F-9A0B1C2D3E4F"]');
  comprueba(await page.locator(`[data-filas] tr[data-folio="${folio}"]`).count() === 0 && (await page.textContent('[data-filas-facturadas] tr[data-folio="6F1C2D3E-4A5B-4C6D-8E7F-9A0B1C2D3E4F"]')).includes(folio),
    t('«Facturación»: ya no está por facturar; la factura aparece entre las cargadas, con la solicitud que ampara'));
  await page.goto(BASE + 'tramites.html');
  await page.waitForSelector('[data-solicitudes] .ficha');
  lista = await page.locator('[data-solicitudes] .ficha', { hasText: folio }).textContent();
  comprueba(/En espera de curso/.test(lista) && !/emite la factura/.test(lista), t('con su factura, la persona ve «En espera de curso» sin el paso de la factura'));
  comprueba(await page.locator('[data-solicitudes] .ficha', { hasText: folio }).locator('ol.secuencia > li').count() === 3, t('«Mis trámites»: lo que sigue después del cotejo va en pasos numerados'));
  await page.goto(BASE + 'datos.html');
  await page.waitForSelector('[data-foto-estado] .estado');
  comprueba(/confirmada/i.test(await page.textContent('[data-foto-estado]')), t('en «Mi perfil» su fotografía queda confirmada'));
  comprueba(errores.length === 0, t(`sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));
  await contexto.close();
}

/* Los otros caminos de la cita de cotejo (decisiones 2026-10-17), sobre las dos citas ficticias: cada uno en su propio
   navegador limpio */
async function caminosCotejo(navegador) {
  const t = (m) => `[cotejo] ${m}`;
  const citas = datos.solicitud.filter((x) => x.estado === 'validada_en_linea' && x.cita_en);
  const [s1] = citas;
  const p1 = persona(s1.solicitante_id);
  const nuevo = async (ancho = 1280) => {
    const c = await navegador.newContext({ timezoneId: ZONA, viewport: { width: ancho, height: 900 } });
    const pg = await c.newPage();
    const errores = [];
    pg.on('pageerror', (e) => errores.push(e.message));
    pg.on('console', (m) => { if (m.type() === 'warning' && /no se pudo aplicar lo guardado/.test(m.text())) errores.push(m.text()); });
    return { c, pg, errores };
  };
  const abre = (pg, folio) => abreCotejo(pg, folio);
  const registra = async (pg) => { await pulsaEnviar(pg); await pg.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])'); };
  // Por pasos: «¿Es la persona?» y un paso por documento (pedido de Liber del 14/12/2026); devuelve los documentos a cotejar
  const llegaYCoteja = async (pg) => {
    await pg.check('input[name="identidad"][value="misma"]', { force: true });
    await sigPaso(pg);
    return pg.$$eval('#formulario [data-doc]', (a) => a.map((x) => x.dataset.doc));
  };

  // B2-01 (decisión 7 de la auditoría del 2026-10-19): el encabezado de cada día de la agenda desglosa por resultado de la
  // cita (apd.cita.resultado), como lo contaría la base: «8 citas: 7 atendidas, 1 no se presentó»
  {
    const { c, pg } = await nuevo();
    const diaMX = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: ZONA });
    const porDia = {};
    for (const x of datos.cita) {
      const d = diaMX(x.programada_en);
      const abierta = ['pendiente', 'en_pausa'].includes(x.resultado);
      // La pausa del día va aparte de «por atender» (auditoría 2026-10-20, C4-08)
      const k = x.resultado === 'en_pausa' && d < datos.fecha_corte ? 'pausa_vencida' : x.resultado === 'en_pausa' ? 'en_pausa' : abierta ? 'pendiente' : x.resultado;
      (porDia[d] ||= {})[k] = (porDia[d][k] || 0) + 1;
    }
    const ORDEN = [['atendida', 'atendida', 'atendidas'], ['no_se_presento', 'no se presentó', 'no se presentaron'], ['sin_pago', 'sin pago', 'sin pago'],
      ['pausa_vencida', 'pausa vencida', 'pausas vencidas'], ['no_es_la_persona', 'no era la persona', 'no eran la persona'],
      ['reprogramada', 'reprogramada', 'reprogramadas'], ['cancelada', 'cancelada', 'canceladas'], ['pendiente', 'por atender', 'por atender'], ['en_pausa', 'en pausa', 'en pausa']];
    let iguales = 0;
    const distintos = [];
    for (const [d, k] of Object.entries(porDia).sort()) {
      const n = Object.values(k).reduce((a, b) => a + b, 0);
      const esperado = `${n === 1 ? '1 cita' : `${n} citas`}: ${ORDEN.filter(([r]) => k[r]).map(([r, uno, varios]) => `${k[r]} ${k[r] === 1 ? uno : varios}`).join(', ')}.`;
      await pg.goto(BASE + `citas.html?dia=${d}`);
      await pg.waitForSelector('[data-filas] tr', { state: 'attached' });
      const leido = ((await pg.textContent('[data-cuenta]')) || '').trim();
      if (leido === esperado) iguales += 1; else distintos.push(`${d}: «${leido}» ≠ «${esperado}»`);
    }
    comprueba(!distintos.length && iguales > 10, t(`el encabezado de cada día (${iguales}) desglosa por resultado, como la base${distintos.length ? ': ' + distintos.join('; ') : ''}`));
    comprueba(/8 citas: 7 atendidas, 1 no se presentó\./.test(((await (async () => { await pg.goto(BASE + 'citas.html?dia=2026-12-01'); await pg.waitForSelector('[data-filas] tr', { state: 'attached' }); return pg.textContent('[data-cuenta]'); })()) || '')),
      t('el 06/10: «8 citas: 7 atendidas, 1 no se presentó» (no «8 atendidas»)'));
    await c.close();
  }
  // Día/mes/año: la fecha de la cita nueva usa el formato «fecha-dma» del estándar (D9)
  // La cita nueva no queda antes de la perdida (F2 A6): el día siguiente al de la cita (en la prueba se atiende «como si
  // fuera su día»)
  const manana = (() => { const d = new Date(`${s1.cita_en.slice(0, 10)}T12:00:00-06:00`); d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10).split('-').reverse().join('/'); })();

  // No se presenta dos veces: cita nueva, y a la segunda la solicitud se cierra (con confirmación)
  let { c, pg, errores } = await nuevo(390);
  await abre(pg, s1.folio);
  await sinDesborde(pg, t('cotejo en teléfono'));
  comprueba(!(await pg.isVisible('[data-campo="se_presento"]')) && await pg.isVisible('[data-campo="identidad"]'), t('el paso abre en «¿Es la misma persona…?», sin «¿La persona está aquí?»'));
  await pg.click('[data-no-se-presento]');
  comprueba(!(await pg.isVisible('[data-campo="identidad"]')), t('si no se presentó no se pregunta la identidad'));
  comprueba(await tituloPaso(pg) === 'Resultado' && await pg.isVisible('#cita_fecha'), t('si no se presentó, de «¿Es la persona?» se pasa al resultado, que sólo pide la cita nueva'));
  await pg.fill('#cita_fecha', manana);
  await pg.check('input[name="cita_hora"][value="09:30"]');
  await registra(pg);
  await entra(pg, p1.curp);
  const f1 = await pg.locator('[data-solicitudes] .ficha', { hasText: s1.folio }).textContent();
  comprueba(/No te presentaste/.test(f1) && /(^|\D)9:30/.test(f1) && !/09:30/.test(f1) && f1.indexOf('No te presentaste') < f1.indexOf('Datos para tu pago') && /Acude a tu cita nueva/.test(f1) && !/\.\./.test(f1),
    t('la persona ve arriba de la ficha que no se presentó y su cita nueva, con la etiqueta «Acude a tu cita nueva» y sin «..»'));
  comprueba(/no pagues otra vez/.test(f1) && !/Paga los derechos e imprime/.test(f1), t('cita nueva: si ya pagó, se le dice que no pague otra vez (alta 3)'));
  await abre(pg, s1.folio);
  comprueba(/No se presentó a su cita/.test(await pg.textContent('[data-antecedente]')), t('la segunda cita avisa la inasistencia anterior'));
  await pg.click('[data-no-se-presento]');
  comprueba((await pg.textContent('[data-accion="enviar"]')).trim() === 'Cerrar la solicitud', t('a la segunda inasistencia el botón es «Cerrar la solicitud»'));
  await pg.click('[data-accion="enviar"]');
  await pg.waitForSelector('dialog[open] .btn-peligro, .modal [data-si], dialog[open]');
  await pg.click('dialog[open] .btn-peligro');
  await pg.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
  await pg.goto(BASE + 'tramites.html');
  await pg.waitForSelector('[data-anteriores] .ficha');
  comprueba(/Cerrada: no te presentaste/.test(await pg.locator('[data-anteriores] .ficha', { hasText: s1.folio }).textContent())
    && await pg.isVisible('#t-anteriores') && await pg.locator('[data-solicitudes] .ficha', { hasText: s1.folio }).count() === 0,
    t('a la segunda inasistencia la persona ve «Cerrada: no te presentaste», en «Solicitudes anteriores»'));
  comprueba(errores.length === 0, t(`inasistencias sin errores${errores.length ? ': ' + errores.join(' | ') : ''}`));
  await c.close();

  // Sin comprobante de pago: otra cita, con el mismo monto
  ({ c, pg, errores } = await nuevo());
  await abre(pg, s1.folio);
  for (const k of await llegaYCoteja(pg)) await coteja(pg, k, 'si');
  await alPaso(pg, 'Pago');
  await pg.check('input[name="pago"][value="no"]', { force: true });
  await sigPaso(pg);
  comprueba((await pg.textContent('[data-accion="enviar"]')).trim() === 'Darle otra cita', t('sin pago, el botón del resultado es «Darle otra cita»'));
  await pg.fill('#cita_fecha', manana);
  await pg.check('input[name="cita_hora"][value="11:00"]');
  await registra(pg);
  await pg.goto(BASE + `citas.html?dia=${s1.cita_en.slice(0, 10)}`);
  // La misma solicitud tiene dos filas: la cita atendida (ese día) y la nueva (otro día)
  await pg.waitForSelector(`[data-filas] tr[data-folio="${s1.folio}"]:not([hidden])`);
  comprueba(/Sin pago/.test(await pg.textContent(`[data-filas] tr[data-folio="${s1.folio}"]:not([hidden])`)), t('la agenda registra la cita como «Sin pago · cita nueva»'));
  await entra(pg, p1.curp);
  const f2 = await pg.locator('[data-solicitudes] .ficha', { hasText: s1.folio }).textContent();
  comprueba(/No presentaste tu comprobante/.test(f2) && /no pagues otra vez/.test(f2) && !/Paga los derechos con los mismos datos/.test(f2), t('sin comprobante: «Si ya pagaste… no pagues otra vez» (alta 3)'));
  comprueba(errores.length === 0, t(`sin errores en la consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
  await c.close();

  // Un documento no coincide y no lo puede traer hoy: regresa con observaciones
  ({ c, pg, errores } = await nuevo());
  await abre(pg, s1.folio);
  const ks = await llegaYCoteja(pg);
  await coteja(pg, ks[0], 'no');
  await pg.fill(`#diferencia_${ks[0]}`, 'El original tiene otra fecha de expedición.');
  for (const k of ks.slice(1)) await coteja(pg, k, 'si');
  await alPaso(pg, 'Resultado');
  await pg.check('input[name="hoy_documento"][value="no"]', { force: true });
  await registra(pg);
  await entra(pg, p1.curp);
  const fPago = await pg.locator('[data-solicitudes] .ficha', { hasText: s1.folio }).textContent();
  comprueba(/Corrige y reenvía/.test(fPago) && /cita de cotejo/.test(fPago) && /otra fecha de expedición/.test(fPago), t('la persona ve que en su cotejo un documento no coincidió'));
  comprueba(errores.length === 0, t(`sin errores en la consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
  await c.close();

  // No es la persona: no se atiende, se confirma y la cuenta queda bloqueada
  ({ c, pg, errores } = await nuevo());
  await abre(pg, s1.folio);
  await pg.check('input[name="identidad"][value="no_es"]', { force: true });
  await pg.fill('#nota_identidad', 'La identificación muestra a otra persona distinta de la fotografía.');
  await sigPaso(pg);
  comprueba(await tituloPaso(pg) === 'Resultado' && await pg.evaluate(() => document.getElementById('pedir_documentos').value === 'no'), t('si no es la persona no se cotejan documentos: se pasa al resultado'));
  await pg.click('#formulario [data-accion="enviar"]');
  // Auditoría C8, D4: se escribe BLOQUEAR; antes de escribirla el botón no hace nada
  await pg.waitForSelector('#dlg-bloquear[open]');
  comprueba(await pg.getAttribute('#bloquear [data-accion="enviar"]', 'aria-disabled') === 'true' && /por concluida/.test(await pg.textContent('#dlg-bloquear')),
    t('«no es la persona» pide escribir BLOQUEAR y dice que la solicitud se concluye'));
  await pg.fill('#confirmacion-bloquear', 'BLOQUEAR');
  await pg.click('#bloquear [data-accion="enviar"]');
  await pg.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
  await pg.goto(BASE + 'entrar.html');
  await pg.fill('#curp', p1.curp);
  await pg.fill('#contrasena', CONTRASENA);
  await pg.click('[data-accion="enviar"]');
  await pg.waitForSelector('[data-estado-envio]:not([hidden])');
  comprueba(/bloqueada/.test(await pg.textContent('[data-estado-envio]')), t('la cuenta queda bloqueada: al entrar se le dice'));
  // C8-D: la solicitud quedó concluida (art. 36) y la Dirección desbloquea la cuenta con motivo
  await pg.goto(BASE + `ventanilla.html?perfil=directivo&persona=${p1.id}`);
  await pg.waitForSelector('[data-desbloquear]');
  comprueba(/art\. 36/.test(await pg.textContent('[data-ficha-tramites]')), t('la solicitud quedó concluida por el art. 36'));
  await pg.click('[data-desbloquear]');
  await pg.waitForSelector('#dlg-desbloquear[open]');
  await pg.fill('#motivo-desbloquear', 'Se presentó en la Dirección con su identificación original.');
  await pg.click('#desbloquear [data-accion="enviar"]');
  await pg.waitForSelector('[data-excepcion-hecha]');
  comprueba(/Se desbloqueó la cuenta/.test(await pg.textContent('[data-excepcion-hecha]')) && await pg.isVisible('[data-ficha] [data-correo="C7"]') && !(await pg.$('[data-desbloquear]')),
    t('la Dirección desbloquea la cuenta con motivo y sale el correo C7'));
  comprueba(errores.length === 0, t(`caminos del cotejo sin errores${errores.length ? ': ' + errores.join(' | ') : ''}`));
  await c.close();
}

async function personal(navegador, ancho, alto, sufijo) {
  const contexto = await navegador.newContext({ timezoneId: ZONA, viewport: { width: ancho, height: alto } });
  const page = await contexto.newPage();
  const errores = [];
  page.on('console', (m) => { if (m.type() === 'error') errores.push(`${page.url()} · ${m.text()}`); });
  page.on('pageerror', (e) => errores.push(`${page.url()} · ${e.message}`));
  const t = (m) => `[${sufijo}] personal: ${m}`;
  comprueba(Boolean(porClasificar && noCumple && reenviada && rechazada), t('hay ficticios de carrera por clasificar, perfil que no cumple, reenviada y rechazada'));
  const visibles = () => page.$$eval('[data-filas] tr:not([hidden])', (f) => f.map((x) => x.dataset.folio));

  // Bandeja
  await page.goto(BASE + 'revision.html');
  await page.waitForSelector('[data-filas] tr');
  const folios = await visibles();
  comprueba(folios.length === enviadas.length, t(`la bandeja muestra las ${enviadas.length} solicitudes enviadas`));
  const orden = [...enviadas].sort((a, b) => a.estado_desde.localeCompare(b.estado_desde)).map((x) => x.folio);
  comprueba(folios.join() === orden.join(), t('la bandeja va de la que más espera a la más reciente'));
  // Sin columna del folio, con «Revisión» y el tipo en insignia (Liber, 21/12/2026)
  const encabezado = await page.textContent('thead');
  comprueba(!/Folio/.test(encabezado) && /Revisión/.test(encabezado) && !/Vuelta/.test(encabezado), t('sin columna del folio y con «Revisión» en vez de «Vuelta»'));
  comprueba(await page.locator('[data-filas] .tipo-acr-poda').count() > 0 && await page.locator('[data-filas] .tipo-acr-dictaminador').count() > 0, t('poda y dictaminador con su insignia'));
  const fila = (f) => page.locator(`[data-filas] tr[data-folio="${f}"]`);
  comprueba(/Carrera por clasificar/.test(await fila(porClasificar.folio).textContent()), t('señala la carrera por clasificar'));
  comprueba(/Podría no cumplir el perfil/.test(await fila(noCumple.folio).textContent()), t('señala el perfil que podría no cumplir'));
  comprueba(/Segunda/.test(await fila(reenviada.folio).textContent()) && !/reenviada/.test(await fila(reenviada.folio).textContent()) && /documento corregido/.test(await fila(reenviada.folio).textContent()), t('señala la reenviada y lo que corrigió'));
  const pB = datos.solicitante.find((x) => x.id === porClasificar.solicitante_id);
  for (const [q, nombre] of [[pB.curp.toLowerCase(), 'CURP'], [porClasificar.folio.slice(-5), 'folio'], [pB.nombre.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(), 'nombre sin acentos']]) {
    await page.fill('#buscar', q);
    comprueba((await visibles()).includes(porClasificar.folio), t(`la búsqueda encuentra por ${nombre}`));
  }
  if (pB.numero_expediente) { await page.fill('#buscar', pB.numero_expediente); comprueba((await visibles()).join() === porClasificar.folio, t('la búsqueda encuentra por número de expediente')); }
  await page.fill('#buscar', 'zzzz');
  comprueba(await page.isVisible('[data-tabla-vacia]'), t('sin coincidencias lo dice'));
  await page.fill('#buscar', '');
  if (ancho < 760) {
    comprueba(!(await page.isVisible('#f_tipo')), t('en teléfono los filtros quedan plegados'));
    await page.click('[data-filtrar]');
  }
  await page.selectOption('#f_tipo', 'dictaminador');
  comprueba((await visibles()).every((f) => datos.solicitud.find((x) => x.folio === f).tipo_acreditacion === 'dictaminador'), t('filtra por acreditación'));
  if (ancho < 760) comprueba(/1 activo/.test(await page.textContent('[data-filtrar]')), t('«Filtrar» dice cuántos filtros están activos'));
  await page.selectOption('#f_tipo', '');
  await page.selectOption('#f_modalidad', 'renovacion');
  comprueba((await visibles()).every((f) => datos.solicitud.find((x) => x.folio === f).modalidad === 'renovacion'), t('filtra renovaciones'));
  await page.selectOption('#f_modalidad', '');
  // «Segunda» y «Tercera» juntas son todas las enviadas con alguna revisión (desde los ajustes del equipo, 25/10/2026, también
  // la de su segunda corrección)
  const revisiones = (s) => datos.revision.filter((r) => r.solicitud_id === s.id).length;
  await page.selectOption('#f_vuelta', 'segunda');
  const segundas = (await visibles()).slice().sort();
  await page.selectOption('#f_vuelta', 'tercera');
  const terceras = (await visibles()).slice().sort();
  await page.selectOption('#f_vuelta', '');
  const reenviadas = enviadas.filter((s) => revisiones(s) > 0).map((s) => s.folio).sort();
  comprueba(segundas.join() === enviadas.filter((s) => revisiones(s) === 1).map((s) => s.folio).sort().join()
    && terceras.join() === enviadas.filter((s) => revisiones(s) >= 2).map((s) => s.folio).sort().join()
    && [...segundas, ...terceras].sort().join() === reenviadas.join() && reenviadas.includes(reenviada.folio), t('filtra por revisión: segunda y tercera'));
  await sinDesborde(page, t('bandeja'));
  await captura(page, `40-personal-bandeja-${sufijo}`);

  // Carrera por clasificar: afín → todo aceptado → validar con cita
  await page.goto(BASE + `revisar.html?folio=${porClasificar.folio}`);
  await page.waitForSelector('#formulario:not([hidden])');
  // Visor (decisión 2026-10-16): todas las hojas; en computadora, fijo a la derecha y abierto de entrada con el comprobante
  // de estudios cuando hay que decidir el perfil (primer paso, «Perfil»); en pantalla chica, a pantalla completa al pedirlo
  const hojasDe = { comprobante_estudios: 2, comprobantes_experiencia: 5, curp: 1 };
  if (ancho >= 1024) {
    await page.waitForSelector('.visor-lienzo');
    comprueba(await page.isVisible('[data-visor]') && await page.textContent('[data-visor-titulo]') === 'Comprobante de estudios'
      && await page.locator('.visor-lienzo').count() === hojasDe.comprobante_estudios, t('el visor abre el comprobante de estudios con todas sus hojas'));
    comprueba(await page.evaluate(() => document.activeElement === document.body), t('abrir el visor no quita el foco'));
    comprueba(await page.textContent('[data-visor-pagina]') === `Hoja 1 de ${hojasDe.comprobante_estudios}`, t('el visor dice en qué hoja va'));
    // El visor del estándar (P67) vuelve a dibujar cada hoja al tamaño del acercamiento: el lienzo crece
    const anchoAntes = await page.evaluate(() => document.querySelector('.visor-lienzo').width);
    await page.click('[data-visor-accion="acercar"]');
    await page.waitForFunction(() => document.querySelector('[data-visor-zoom]').textContent === '125 %');
    await page.waitForFunction((a) => { const l = document.querySelector('.visor-lienzo'); return l && l.width > a * 1.2; }, anchoAntes, { timeout: 5000 }).catch(() => {});
    comprueba(await page.evaluate((a) => document.querySelector('.visor-lienzo').width > a * 1.2, anchoAntes), t('el visor acerca'));
    await captura(page, `43-personal-visor-${sufijo}`);
  } else {
    comprueba(!(await page.isVisible('[data-visor]')), t('en pantalla chica el visor no ocupa lugar hasta pedirlo'));
    await page.click('[data-ver="comprobante_estudios"]');
    await page.waitForSelector('.visor-lienzo');
    comprueba(await page.evaluate(() => document.querySelector('[data-visor]').matches(':modal')), t('en pantalla chica el visor se abre a pantalla completa'));
    await captura(page, `43-personal-visor-${sufijo}`);
    await page.keyboard.press('Escape');
    comprueba(await page.evaluate(() => document.activeElement.dataset.ver === 'comprobante_estudios'), t('al cerrar el visor, el foco vuelve a «Ver el comprobante de estudios»'));
  }
  // Por pasos (decisión de Liber del 24/10/2026): del perfil no se pasa sin decidirlo
  await page.click(`${pasoVisible} [data-accion="siguiente"]`);
  comprueba(await page.locator('[aria-invalid="true"]').count() > 0 && await tituloPaso(page) === 'Perfil', t('avanzar sin decidir el perfil muestra lo que falta'));
  await page.check('input[name="clasificacion"][value="afin"]', { force: true });
  comprueba(/2 años/.test(await page.textContent('[data-minimo]')), t('al clasificar como afín se piden 2 años'));
  await sigPaso(page);
  const primerDoc = (await docsRevision(page))[0];
  comprueba(await tituloPaso(page) !== 'Perfil' && await page.isVisible(`[data-doc="${primerDoc}"] input[name="decision_${primerDoc}"]`), t('«Revisar los documentos» lleva al paso del primer documento'));
  if (ancho >= 1024) {
    await page.waitForFunction((k) => document.querySelector(`[data-doc="${k}"]`).hasAttribute('data-viendo'), primerDoc);
    bien(t('en computadora, al llegar al paso de un documento el visor lo muestra al lado'));
  }
  // Al decir que tiene un problema: sin escribir qué corregir no se avanza (decisión 2026-10-17). Los anteriores se aceptan
  // en su orden: avanzar pide decidir cada paso
  for (const k of (await docsRevision(page)).slice(0, (await docsRevision(page)).indexOf('curriculum_vitae'))) await decideDoc(page, k, 'aceptado');
  await decideDoc(page, 'curriculum_vitae', 'con_observacion');
  await page.click(`${pasoVisible} [data-accion="siguiente"]`);
  comprueba(await tituloPaso(page) === 'Currículum vitae' && await page.getAttribute('#observacion_curriculum_vitae', 'aria-invalid') === 'true', t('al decir que tiene un problema, sin escribir qué corregir no avanza'));
  await page.fill('#observacion_curriculum_vitae', 'Falta la última página del currículum.');
  await sigPaso(page);
  comprueba(await tituloPaso(page) !== 'Currículum vitae', t('con lo que se le dirá escrito, «Siguiente documento» pasa al siguiente'));
  for (const d of datos.documento.filter((x) => x.solicitud_id === porClasificar.id && x.vigente)) await decideDoc(page, d.requisito, 'aceptado');
  comprueba(await page.textContent('[data-accion="enviar"]') === 'Validar y dar la cita', t('con todo aceptado, la acción es validar'));
  await alPaso(page, 'Fecha de la cita');
  await page.fill('#cita_fecha', '16/12/2026');
  // Cupo por horario (Liber, 19/12/2026): el 16/12 a las 10:00 ya hay 2 citas (caben 2): «Lleno» y no se elige
  const cupo = await page.evaluate(() => {
    const de = (h) => document.querySelector(`input[name="cita_hora"][value="${h}"]`);
    const txt = (h) => de(h).closest('label').querySelector('[data-lugares]').textContent;
    return { llenoDes: de('10:00').disabled, lleno: txt('10:00'), libre: txt('10:30'), libreDes: de('10:30').disabled,
      carga: document.querySelector('[data-carga-cita]').textContent, cupo: document.querySelector('[data-cupo-horario]').textContent };
  });
  comprueba(cupo.llenoDes && cupo.lleno === 'Lleno' && !cupo.libreDes && cupo.libre === 'Quedan 2 lugares' && cupo.cupo === '2'
    && /^Ese día hay \d+ citas?; quedan \d+ lugares\.$/.test(cupo.carga),
    t(`cupo por horario: 10:00 lleno y sin elegir, 10:30 con 2 lugares, «${cupo.carga}»`));
  await page.check('input[name="cita_hora"][value="10:30"]');
  await captura(page, `41-personal-validar-${sufijo}`);
  // Tras una captura de página completa, Chromium sin ventana desplaza la página al enfocar: se enfoca antes de pulsar
  await page.focus('[data-accion="enviar"]');
  await page.click('[data-accion="enviar"]');
  await page.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
  comprueba(/Validada: cita el/.test(await page.textContent('[data-hecho]:not(.pasos-btn) .resultado-titulo')) && await page.$eval('[data-hecho]:not(.pasos-btn)', (x) => x.classList.contains('resultado-ok'))
    && /Quedó guardado a las \d{2}:\d{2} · /.test(await page.textContent('[data-hecho]:not(.pasos-btn) .resultado-meta')),
    t('valida y asigna la cita: resultado del estándar en verde, con «Quedó guardado a las HH:MM · quien»'));

  // Perfil que no cumple, opción C: el comprobante muestra otro grado → se observa el comprobante
  await page.goto(BASE + `revisar.html?folio=${noCumple.folio}`);
  await page.waitForSelector('#formulario:not([hidden])');
  await page.check('input[name="comprobante_confirma"][value="no"]', { force: true });
  comprueba(await page.isChecked('input[name="decision_comprobante_estudios"][value="con_observacion"]') && (await page.inputValue('#observacion_comprobante_estudios')).length > 20,
    t('si el comprobante muestra otro grado, se observa el comprobante con un texto propuesto'));
  comprueba(await page.textContent('[data-accion="enviar"]') === 'Enviar las observaciones a la persona', t('con una observación, la acción es enviar las observaciones'));
  // … o lo confirma → rechazo con motivo y confirmación: del perfil se pasa al resultado, sin los documentos
  await page.check('input[name="comprobante_confirma"][value="si"]', { force: true });
  await sigPaso(page);
  comprueba(await page.textContent('[data-accion="enviar"]') === 'Rechazar la solicitud' && await tituloPaso(page) === 'Resultado' && !(await page.isVisible('input[name="decision_identificacion_oficial"]')),
    t('si el comprobante lo confirma, se rechaza sin revisar los documentos (del perfil al resultado)'));
  comprueba(/licenciatura trunca|preparatoria|secundaria|primaria/i.test(await page.inputValue('#motivo_rechazo')), t('el motivo del rechazo viene propuesto'));
  await captura(page, `42-personal-rechazo-${sufijo}`);
  await page.focus('[data-accion="enviar"]');
  await page.click('[data-accion="enviar"]');
  await page.waitForSelector('dialog[role="alertdialog"]');
  await page.click('dialog [data-r="no"]');
  comprueba(await page.isVisible('#formulario'), t('cancelar la confirmación no rechaza'));
  await page.click('[data-accion="enviar"]');
  await page.click('dialog [data-r="si"]');
  await page.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
  comprueba(/Rechazada/.test(await page.textContent('[data-hecho]:not(.pasos-btn) .resultado-titulo')) && await page.$eval('[data-hecho]:not(.pasos-btn)', (x) => x.classList.contains('resultado-rechazo'))
    && (await page.locator('[data-hecho]:not(.pasos-btn) .resultado-motivo').count()) === 1, t('rechaza al confirmar: resultado en rojo con el motivo citado, distinto de la validación'));

  // Reenviada: vueltas anteriores y documento corregido
  await page.goto(BASE + `revisar.html?folio=${reenviada.folio}`);
  await page.waitForSelector('#formulario:not([hidden])');
  comprueba(await page.isVisible('[data-anteriores]') && await page.locator('.doc-corregido').count() >= 1, t('la reenviada muestra la revisión anterior y lo corregido'));
  comprueba(await page.locator('[data-perfil]').count() === 0, t('en poda no hay paso de perfil'));
  // La identificación se aceptó en la 1.ª vuelta: ya no es un paso (pedido de Liber del 14/12/2026); sólo se recorre lo corregido
  comprueba(await page.locator('[data-doc="identificacion_oficial"]').count() === 0 && await page.inputValue('#decidir_identificacion_oficial') === 'no'
    && /Aceptado antes/.test(await page.textContent('[data-resumen-lista]')), t('la reenviada no vuelve a pedir la identificación aceptada antes: no es un paso y el resumen la da por aceptada'));
  const corregido = await page.$eval('#formulario [data-doc]', (a) => a.dataset.doc);
  await alPasoDe(page, `[data-doc="${corregido}"]`);
  await page.check(`input[name="decision_${corregido}"][value="con_observacion"]`, { force: true });
  await page.click(`[data-campo="observacion_${corregido}"] [data-chip-fijo]`);
  comprueba(/\.$/.test(await page.inputValue(`#observacion_${corregido}`)), t('un motivo frecuente se agrega a la observación'));
  await sinDesborde(page, t('revisión'));

  // La bandeja ya no muestra lo revisado en la prueba
  await page.goto(BASE + 'revision.html');
  await page.waitForSelector('[data-filas] tr');
  comprueba(!(await visibles()).includes(porClasificar.folio), t('lo revisado sale de la bandeja en esta pestaña'));

  // La persona ve el rechazo con su motivo
  const pR = datos.solicitante.find((x) => x.id === rechazada.solicitante_id);
  await entra(page, pR.curp);
  const f = await page.locator('[data-anteriores] .ficha', { hasText: 'Rechazada' }).textContent();
  comprueba(/Motivo del rechazo/.test(f) && /solicitud nueva/.test(f), t('«Mis trámites» muestra la solicitud rechazada con su motivo'));

  // Versión de prueba sin servidor: lo que la persona carga en este navegador se ve en la revisión (decisión 2026-10-16).
  // Se envía una solicitud de dictaminador con un PDF real de tres hojas y se revisa con ese mismo archivo.
  const real = { name: 'constancia-escaneada.pdf', mimeType: 'application/pdf', buffer: readFileSync(new URL('../datos/documentos/constancia_situacion_fiscal.pdf', import.meta.url)) };
  await entra(page, paraDictaminador.curp);
  await page.goto(BASE + 'solicitud.html?tipo=dictaminador');
  await page.waitForFunction(() => document.getElementById('tramite').value === 'dictaminador_nueva');
  await aPerfil(page);
  await page.selectOption('#nivel_estudios', 'licenciatura');
  await page.fill('#carrera', 'Biología');
  await page.check('input[name="estatus_estudios"][value="titulado"]', { force: true });
  await page.fill('#anios_experiencia', '3');
  await siguiente(page);
  const campos = await page.$$eval(`${pasoVisible} [data-campo^="doc_"][data-requerido]`, (els) => els.filter((e) => e.offsetParent !== null).map((e) => e.dataset.campo));
  for (const n of campos) {
    await page.setInputFiles(`[data-campo="${n}"] [data-archivos] > input[type="file"]`, real);
    await page.waitForSelector(`[data-campo="${n}"] .lista-arch li`);
  }
  await siguiente(page);
  await marcaCasillas(page);
  await page.click('[data-accion="enviar"]');
  await page.waitForSelector('[data-acuse]:not([hidden])');
  const folioReal = (await page.textContent('[data-acuse-folio]')).trim();
  await page.goto(BASE + 'revision.html');
  await page.waitForSelector(`[data-filas] tr[data-folio="${folioReal}"]`);
  // Sin la señal «Archivos cargados en este navegador» y sin ir primero (Liber, 15/12/2026): orden sólo por espera
  comprueba(!/Archivos cargados en este navegador/.test(await page.textContent(`[data-filas] tr[data-folio="${folioReal}"]`)),
    t('la solicitud enviada en este navegador llega a la bandeja, sin señal de prueba'));
  comprueba(await page.getAttribute('[data-filas] tr:last-child', 'data-folio') === folioReal && !/-\d+ día/.test(await page.textContent(`[data-filas] tr[data-folio="${folioReal}"]`)),
    t('lo enviado en este navegador va al final de la bandeja (la que menos espera) y su espera no sale negativa'));
  await page.goto(BASE + `revisar.html?folio=${folioReal}`);
  await page.waitForSelector('#formulario:not([hidden])');
  await decideDoc(page, 'identificacion_oficial', 'aceptado');
  await alPasoDe(page, '[data-doc="comprobante_domicilio"]');
  // En computadora el visor lo muestra solo al llegar al paso (sin «Ver documento» desde el 14/12/2026); en teléfono, con el botón
  if (await page.isVisible('[data-ver="comprobante_domicilio"]')) await page.click('[data-ver="comprobante_domicilio"]');
  await page.waitForFunction(() => document.querySelectorAll('.visor-lienzo').length === 3);
  const lineaDoc = await page.textContent('[data-doc="comprobante_domicilio"] [data-doc-archivo]');
  comprueba(await page.$eval('[data-visor-nota]', (e) => e.hidden) && /^COMPROBANTE DE DOMICILIO_/.test(lineaDoc.trim()) && !/constancia-escaneada/.test(lineaDoc),
    t('el visor muestra el archivo real que se cargó, con sus tres hojas y sin nota de prueba (Liber, 14/12/2026: basta la franja); la revisión muestra el nombre nuevo, no el original (decisión 2026-10-17)'));
  await captura(page, `44-personal-archivo-real-${sufijo}`);

  comprueba(errores.length === 0, t(`sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));
  await contexto.close();
}

// CHROMIUM: ruta a un Chromium ya instalado, si no coincide con la versión que espera Playwright
// Accesibilidad con axe-core (el del Estándar: AXE=<ruta>/vendor/axe-core/axe.min.js). Sin AXE, se omite y se dice.
/* ── Etapa 2 · grupos y asistencia (bloque 53; planeador por curso desde el bloque 74, 2026-10-18) ──
   Planeador: los cuatro cursos con aria-pressed y el curso en la dirección, el nombre calculado de cada grupo, las
   semanas; agregar a un grupo desde la espera, «Completar con las N que más esperan» y confirmar ahí mismo. Desde la
   ficha del grupo (Grupos con ?grupo=) se completa el grupo sin fecha, se confirma (fecha a 7
   días e instructor; la hora, la del curso) y se da de baja a una persona (regresa a integración con su fecha); un
   grupo de renovación programado sin confirmar se cancela; la persona ve su grupo en «Mis trámites». El instructor
   captura un día de asistencia. */
async function caminosGrupos(navegador, ancho, alto, sufijo) {
  const t = (m) => `[grupos ${sufijo}] ${m}`;
  const c = await navegador.newContext({ timezoneId: ZONA, viewport: { width: ancho, height: alto } });
  const pg = await c.newPage();
  const errores = [];
  pg.on('pageerror', (e) => errores.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /no se pudo aplicar/.test(m.text()))) errores.push(m.text()); });
  const texto = async (sel) => (await pg.textContent(sel)) || '';
  const integracion = datos.grupo.find((g) => g.estado === 'en_integracion');
  const enCurso = datos.grupo.find((g) => g.estado === 'en_curso');

  // ── «Grupos» como paso a paso (opción B1, decisión de Liber del 24/10/2026; antes, el planeador por curso) ──
  const g005 = datos.grupo.find((g) => g.estado === 'en_integracion' && g.fecha_inicio);
  await pg.goto(BASE + 'grupos.html?nuevo=1');
  await listoGrupos(pg);
  const radios = await pg.$$eval('input[name="curso"]', (l) => l.map((r) => r.checked));
  comprueba(radios.length === 4 && radios.every((x) => !x) && await pasoDe(pg) === 1 && await pg.isVisible('#paso-curso'), t('paso 1: los cuatro cursos como opciones del estándar; sin ?curso= ninguno está elegido'));
  comprueba(/3 personas en espera/.test(await texto('[data-espera-curso="poda-renovacion"]')) && /1 ya vencida/.test(await texto('[data-espera-curso="poda-renovacion"]')),
    t('el curso de renovación dice cuántas personas esperan y cuántas tienen la acreditación vencida'));
  await marcar(pg, 'input[name="curso"][value="poda-renovacion"]');
  await siguientePaso(pg);
  await siguientePaso(pg);
  comprueba(/curso=poda-renovacion/.test(pg.url()) && /paso=3/.test(pg.url()) && (await pg.$$('[data-personas] .plan-persona input')).length === 3,
    t('elegir un curso cambia la espera y queda en la dirección (?curso= y ?paso=)'));
  await pg.reload();
  await listoGrupos(pg);
  comprueba(await pg.isChecked('input[name="curso"][value="poda-renovacion"]') && await pasoDe(pg) === 3, t('al recargar se conservan el curso elegido y el paso'));
  await pg.goto(BASE + 'grupos.html?curso=poda-nueva&paso=2');
  await listoGrupos(pg);
  const fila003 = pg.locator('[data-programados] tr[data-grupo="APD-G-2026-003"]');
  comprueba(/Poda nueva · del 7 al 11 de diciembre · Iztapalapa/.test(await fila003.locator('a').first().getAttribute('aria-label')) && (await fila003.locator('a').first().textContent()) === 'APD-G-2026-003'
    && (await fila003.locator('a').first().getAttribute('href')) === 'grupo.html?folio=APD-G-2026-003', t('«Grupos programados»: el folio lleva a su ficha y nombra al grupo por su nombre calculado («Poda nueva · del 7 al 11 de diciembre · Iztapalapa»)'));
  comprueba(/En curso · día 3 de 5/.test(await fila003.textContent()), t('el grupo en curso dice «día X de Y»'));
  comprueba((await pg.$$('.arm-semana')).length >= 4 && /Sin semana/.test(await texto('[data-programados] tr[data-grupo="APD-G-2026-004"]')), t('el calendario muestra las semanas del mes y la tabla, el grupo «Sin semana»'));
  comprueba((await pg.getAttribute('.arm-semana[data-lunes="2026-12-14"] [data-motivo]', 'data-motivo')) === 'anticipacion' && /No disponible\s*Faltan menos de 7 días/.test(await texto('.arm-semana[data-lunes="2026-12-14"] .arm-semana-cabeza'))
    && await pg.locator('.arm-semana-elegir[data-lunes="2026-12-21"]').count() === 1, t('la semana que ya no se puede dice por qué («No disponible · Faltan menos de 7 días»); la libre lleva su botón'));
  await sinDesborde(pg, t('grupos, paso 2'));
  await captura(pg, `grupos-${sufijo}`);
  // Sin elegir a nadie (paso 3 de un grupo nuevo): el error junto a los botones, con el foco ahí, y se señalan las personas
  await siguientePaso(pg);
  const enEsperaPoda = (await pg.$$('[data-personas] .plan-persona input')).length;
  const primeraEspera = await pg.getAttribute('[data-personas] .plan-persona input', 'value');
  await soloA(pg, []);
  await pulsaPaso(pg, 'siguiente');
  await pg.waitForSelector('[data-error-personas] .aviso');
  comprueba(/Elija a quién va/.test(await texto('[data-error-personas]')) && await pg.evaluate(() => document.activeElement && document.activeElement.closest('[data-error-personas]') !== null)
    && (await pg.$$('.plan-persona.falta-marcar')).length > 0 && await pasoDe(pg) === 3, t('sin elegir a nadie: el error sale junto a los botones, con el foco ahí, se señalan las personas y no se avanza'));
  // «Agregar personas» de la fila del grupo del 26 al 30 de octubre: el paso 3 con ese grupo; se agrega a la que más espera
  await aProgramados(pg);
  await Promise.all([pg.waitForNavigation(), pg.click(`[data-programados] tr[data-grupo="${g005.folio}"] a:has-text("Agregar personas")`)]);
  await listoGrupos(pg);
  // Pantalla corta (decisión de Liber del 16/12/2026): sin la barra de cuatro pasos ni el panel «Grupo en preparación»
  comprueba(/grupo=APD-G-2026-005/.test(pg.url()) && await pasoDe(pg) === 3 && (await texto('[data-titulo-vista]')) === 'Agregar personas' && /APD-G-2026-005/.test(await texto('[data-bajada]'))
    && await pg.isHidden('[data-barra]') && await pg.locator('[data-panel-grupo]').count() === 0 && await pg.locator('[data-modo-grupo] a:has-text("Armar un grupo nuevo")').count() === 0,
    t('«Agregar personas» de la tabla abre la pantalla corta de ese grupo: sin barra de pasos, sin panel y sin «Armar un grupo nuevo en su lugar»'));
  await soloA(pg, [primeraEspera]);
  comprueba(/^2 de 25 lugares/.test(await texto('[data-cuenta-personas]')), t('la cuenta del paso 3 suma a las que ya están en el grupo («2 de 25 lugares»)'));
  comprueba((await texto('#paso-personas [data-accion="siguiente"]')) === 'Agregar 1 persona' && await pg.isHidden('#paso-personas [data-accion="atras"]'), t('pantalla corta: un solo botón, «Agregar 1 persona» (dice cuántas; 21/12/2026), sin «Atrás»'));
  await Promise.all([pg.waitForURL(/grupo\.html\?folio=APD-G-2026-005/), pg.click('#paso-personas [data-accion="siguiente"]')]);
  await pg.waitForSelector('[data-hecho]:not(.pasos-btn) .aviso');
  comprueba(/Se agregó 1 persona al grupo/.test(await texto('[data-hecho]:not(.pasos-btn)')) && await pg.isVisible(`[data-filas] tr[data-folio="${primeraEspera}"]`), t('agregar a un grupo desde el paso a paso: aviso en su ficha y la persona ya está en el grupo'));
  await pg.goto(BASE + 'grupos.html?curso=poda-nueva&paso=3');
  await listoGrupos(pg);
  comprueba((await pg.$$('[data-personas] .plan-persona input')).length === enEsperaPoda - 1 && /2 de 25/.test(await texto(`[data-programados] tr[data-grupo="${g005.folio}"]`)), t('la persona sale de la espera y el grupo suma'));
  // Completar hasta el mínimo: «Agregar personas» propone a las que más esperan («Completar con las N» se quitó: agregaba
  // sin enseñar a quién, decisión de Liber del 16/12/2026)
  await aProgramados(pg);
  const filaG5 = `[data-programados] tr[data-grupo="${g005.folio}"]`;
  comprueba(await pg.locator(`${filaG5} :is(a, button)`).filter({ hasText: /^(Agregar personas|Completar|Elegir|Cambiar|Confirmar|Asignar)/ }).count() === 1
    && await pg.locator(`${filaG5} button:has-text("Completar")`).count() === 0, t('cada grupo de la tabla lleva un solo botón, el que sigue («Agregar personas»); ya no hay «Completar con las N»'));
  await Promise.all([pg.waitForNavigation(), pg.click(`${filaG5} a:has-text("Agregar personas")`)]);
  await listoGrupos(pg);
  comprueba(/^5 de 25 lugares/.test(await texto('[data-cuenta-personas]')), t('«Agregar personas» propone a las que más esperan hasta el mínimo («5 de 25 lugares»)'));
  await Promise.all([pg.waitForURL(/grupo\.html\?folio=APD-G-2026-005/), pg.click('#paso-personas [data-accion="siguiente"]')]);
  await pg.waitForSelector('[data-hecho]:not(.pasos-btn) .aviso');
  comprueba(/Se agregaron 3 personas al grupo/.test(await texto('[data-hecho]:not(.pasos-btn)')), t('guardar llena el grupo hasta el mínimo y la ficha lo dice'));
  await pg.goto(BASE + 'grupos.html');
  await listoGrupos(pg);
  await aProgramados(pg);
  // Quien arma los grupos no confirma (ajustes del equipo, 25/10/2026): la fila dice que lo hace Capacitación
  comprueba(/5 de 25/.test(await texto(filaG5)) && await pg.locator(`${filaG5} :is(button, a):has-text("Confirmar")`).count() === 0
    && /Lo hace Capacitación/.test(await texto(filaG5)), t('cotejo no confirma desde la tabla: la fila dice que lo hace Capacitación'));
  // Capacitación lo confirma en la ficha (ya tiene persona instructora: «Confirmar el grupo»)
  await pg.goto(BASE + `grupo.html?folio=${g005.folio}&perfil=capacitacion`);
  await pg.waitForSelector('#confirmar:not([hidden])');
  const llegaC = pg.waitForURL(/hecho=confirmado/);
  await pg.click('#confirmar [data-accion="enviar"]');
  await llegaC;
  await pg.goto(BASE + 'grupos.html?curso=poda-nueva&paso=3');
  await listoGrupos(pg);
  comprueba(/Confirmado/.test(await texto(`[data-programados] tr[data-grupo="${g005.folio}"]`)), t('Capacitación lo confirma en su ficha y la tabla de «Grupos» lo dice confirmado'));
  // La persona ve su grupo por su nombre y su folio en «Mis trámites»
  const solA = datos.solicitud.find((x) => x.folio === primeraEspera);
  await pg.evaluate((id) => localStorage.setItem('apd.sesion', JSON.stringify({ id })), solA.solicitante_id);
  await pg.goto(BASE + 'tramites.html');
  await pg.waitForSelector('[data-solicitudes] .ficha');
  const tramA = await texto('main');
  comprueba(/Poda nueva · del 21 al 25 de diciembre/.test(tramA) && tramA.includes(g005.folio) && tramA.includes(fechaLarga('2026-12-21')), t('«Mis trámites»: el grupo confirmado por su nombre calculado, con su folio y su primer día'));
  await pg.evaluate(() => localStorage.removeItem('apd.sesion'));

  // ── Desde la ficha de un grupo: «Agregar personas de la espera», con el botón de la ficha (auditoría 2026-10-19,
  // R4-14: antes se entraba por espera.html y el enlace real no se recorría) ──
  await pg.goto(BASE + `grupo.html?folio=${integracion.folio}`);
  const agregar = pg.locator('[data-acciones] a', { hasText: /^Agregar personas de la espera \(\d+ en espera\)$/ });
  await agregar.waitFor();
  await Promise.all([pg.waitForURL(/grupos\.html/), agregar.click()]);
  await listoGrupos(pg);
  comprueba(new RegExp(`grupos\\.html\\?grupo=${integracion.folio}&`).test(pg.url()) && /paso=3/.test(pg.url()) && await pasoDe(pg) === 3 && (await texto('[data-titulo-vista]')) === 'Agregar personas' && /APD-G-2026-004/.test(await texto('[data-bajada]'))
    && await pg.$$eval('label:has(input[name="curso"])', (l) => l.filter((x) => x.hidden).length) === 3, t('R4-14: «Agregar personas de la espera» de la ficha abre el paso 3 de Grupos con ese grupo; su curso no cambia (los otros no se muestran)'));
  // Grupos con el grupo y sin paso (antes, la dirección vieja espera.html; se retiró el 13/12/2026)
  await pg.goto(BASE + `grupos.html?curso=poda-nueva&grupo=${integracion.folio}`);
  await listoGrupos(pg);
  comprueba((await texto('[data-titulo-vista]')) === 'Elegir la semana' && await pasoDe(pg) === 2 && (await texto('#paso-semana [data-accion="siguiente"]')) === 'Guardar la semana',
    t('Grupos con ?grupo= y sin paso abre ese grupo en «Elegir la semana» (no tiene semana), con «Guardar la semana»'));
  // «Guardar la semana» sin elegir una: se pide y no se guarda nada (16/12/2026)
  await pg.click('#paso-semana [data-accion="siguiente"]');
  await pg.waitForSelector('[data-cal-estado]:not([hidden])');
  comprueba(/Elija una semana libre/.test(await texto('[data-cal-estado]')) && /grupos\.html/.test(pg.url()), t('«Guardar la semana» sin elegirla: pide una semana libre y no guarda'));
  // Sin semana todavía: «Agregar personas» agrega sin elegirla
  await pg.goto(BASE + `grupos.html?grupo=${integracion.folio}&paso=3`);
  await listoGrupos(pg);
  const primero = await pg.getAttribute('[data-personas] .plan-persona input', 'value');
  await soloA(pg, [primero]);
  await Promise.all([pg.waitForURL(/grupo\.html\?folio=APD-G-2026-004/), pg.click('#paso-personas [data-accion="siguiente"]')]);
  await pg.waitForSelector('[data-filas] tr');
  comprueba(await pg.isVisible(`[data-filas] tr[data-folio="${primero}"]`) && /Poda nueva · sin fecha/.test(await texto('#t-grupo .grupo-nombre')), t('sin elegir semana, la persona elegida queda en el grupo y el grupo sigue sin fecha'));
  comprueba((await texto('#t-grupo .grupo-folio')) === integracion.folio, t('la ficha del grupo se titula con su nombre calculado y su folio en chico'));

  // Confirmar (ajustes del equipo, 25/10/2026): la semana la elige quien arma el grupo, en «Grupos», y el grupo lo confirma
  // Capacitación en su ficha; la ficha ya no tiene el primer día. Quien arma los grupos ve lo que le falta, sin formulario.
  const fechaMas = (n) => { const d = new Date(`${datos.fecha_corte}T12:00:00-06:00`); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10).split('-').reverse().join('/'); };
  const isoMas = (n) => fechaMas(n).split('/').reverse().join('-');
  comprueba(await pg.isVisible('[data-confirmar]') && await pg.isHidden('#confirmar') && /Le falta: la semana/.test(await texto('[data-falta]')) && /[Ll]o confirma el área de Instructores y Capacitación/.test(await texto('[data-confirmar]')),
    t('quien arma los grupos ve en la ficha lo que le falta (la semana) y quién lo confirma, sin formulario'));
  // Con menos de 7 días de anticipación (una semana propuesta a 5 días), Capacitación no lo puede confirmar: sólo asignar
  await pg.evaluate((x) => APD_PERSONAL.guardaGrupo({ tipo: 'proponer', grupo_id: x.id, fecha_inicio: x.inicio, hora_entrada: '09:00', por: 'revision.prueba', perfil: 'revision_cotejo' }), { id: integracion.id, inicio: isoMas(5) });
  await pg.goto(BASE + `grupo.html?folio=${integracion.folio}&perfil=capacitacion`);
  await pg.waitForSelector('#confirmar:not([hidden])');
  comprueba(/otra semana/.test(await texto('[data-falta]')) && (await texto('#confirmar [data-accion="enviar"]')) === 'Asignar la persona instructora' && await pg.isHidden('[data-asignar="solo"]'),
    t('con menos de 7 días de anticipación, Capacitación no lo puede confirmar: le falta otra semana y sólo se ofrece asignar'));
  await captura(pg, `grupos-confirmar-error-${sufijo}`);
  // Quien arma el grupo le da su semana en «Grupos» (paso 2 con ese grupo) y Capacitación lo confirma en su ficha
  await pg.goto(BASE + `grupos.html?grupo=${integracion.folio}&paso=2`);
  await listoGrupos(pg);
  await pg.click('[data-mes="1"]');
  await pg.click(`.arm-semana-elegir[data-lunes="${isoMas(19)}"]`);
  await Promise.all([pg.waitForURL(/grupo\.html\?folio=APD-G-2026-004/), pg.click('#paso-semana [data-accion="siguiente"]')]);
  await pg.waitForSelector('[data-hecho]:not(.pasos-btn) .aviso');
  comprueba(/Se guardaron los cambios del grupo/.test(await texto('[data-hecho]:not(.pasos-btn)')) && /Instructores y Capacitación le asigna la persona instructora y lo confirma/.test(await texto('[data-hecho]:not(.pasos-btn)')),
    t('la semana elegida en «Grupos» queda como propuesta y el aviso dice que Capacitación le asigna la persona instructora y lo confirma'));
  await pg.goto(BASE + `grupo.html?folio=${integracion.folio}&perfil=capacitacion`);
  await pg.waitForSelector('#confirmar:not([hidden])');
  await pg.selectOption('#instructor', 'instructor.ficticio');
  // La espera empieza antes del clic: la página quita «hecho» de la dirección en cuanto carga y la espera llegaba tarde
  const llega1 = pg.waitForURL(/hecho=confirmado/);
  await pg.click('#confirmar [data-accion="enviar"]');
  await llega1;
  await pg.waitForSelector('[data-situacion] .estado');
  // La hora no se elige (decisión del 24/10/2026): el grupo, que no tenía, toma la del parámetro curso_hora_entrada
  const horaGuardada = await pg.evaluate(() => APD.cargar().then((d) => String(d.grupo.find((g) => g.folio === 'APD-G-2026-004').hora_entrada).slice(0, 5)));
  comprueba(/Confirmado/.test(await texto('[data-situacion]')) && /(^|\D)9:00/.test(await texto('[data-datos]')) && horaGuardada === '09:00', t(`el grupo queda confirmado con su hora de entrada, la del curso (${horaGuardada})`));
  await sinDesborde(pg, t('grupo confirmado'));
  await captura(pg, `grupos-confirmado-${sufijo}`);

  // La persona ve su grupo con fecha y hora en «Mis trámites»
  const sol = datos.solicitud.find((x) => x.folio === primero);
  await pg.evaluate((id) => localStorage.setItem('apd.sesion', JSON.stringify({ id })), sol.solicitante_id);
  await pg.goto(BASE + 'tramites.html');
  await pg.waitForSelector('[data-solicitudes] .ficha');
  const tram = await texto('main');
  comprueba(tram.includes(fechaLarga(fechaMas(19))) && /(^|\D)9:00/.test(tram), t('«Mis trámites»: la persona ve el primer día del curso y la hora de entrada'));
  await pg.evaluate(() => localStorage.removeItem('apd.sesion'));

  // Baja: el grupo queda por debajo del mínimo y regresa a integración
  await pg.goto(BASE + `grupo.html?folio=${integracion.folio}`);
  await pg.waitForSelector('[data-filas] tr button');
  await pg.click('[data-filas] tr:first-child button');
  await pg.click('#baja [data-accion="enviar"]');
  await pg.waitForTimeout(200);
  comprueba(await pg.isVisible('#dlg-baja[open]') && !/hecho=/.test(pg.url()), t('dar de baja sin motivo no se guarda'));
  await captura(pg, `grupos-baja-${sufijo}`);
  await pg.fill('#motivo-baja', 'Pidió cambiar de fecha por trabajo.');
  // La espera empieza antes del clic: la página quita «hecho» de la dirección en cuanto carga y la espera llegaba tarde
  const llega2 = pg.waitForURL(/hecho=baja_integracion/);
  await pg.click('#baja [data-accion="enviar"]');
  await llega2.catch(async (e) => {
    console.log('DIAG baja:', pg.url(), '|', await pg.evaluate(() => [document.querySelector('#dlg-baja')?.open, document.querySelector('#baja [data-estado-envio]')?.textContent, document.querySelector('#baja .resumen-errores')?.textContent, document.querySelector('#motivo-baja')?.value].join(' | ')));
    throw e;
  });
  await pg.waitForSelector('[data-situacion] .estado');
  comprueba(/Por confirmar/.test(await texto('[data-situacion]')) && await pg.isVisible('[data-confirmar]'), t('la baja deja al grupo por debajo del mínimo: regresa a integración'));
  // Alta 2 de la auditoría integral: quien sigue en el grupo ya no ve la fecha como segura
  const queda = (await pg.textContent('[data-filas] tr:first-child .mono')).trim();
  const solQueda = datos.solicitud.find((x) => x.folio === queda);
  if (solQueda) {
    await pg.evaluate((id) => localStorage.setItem('apd.sesion', JSON.stringify({ id })), solQueda.solicitante_id);
    await pg.goto(BASE + 'tramites.html');
    await pg.waitForSelector('[data-solicitudes] .ficha');
    const fq = await pg.locator('[data-solicitudes] .ficha', { hasText: queda }).textContent();
    comprueba(!/Preséntate el/.test(fq) && /todavía no está confirmado/.test(fq), t('«Mis trámites»: con el grupo de nuevo por confirmar, la persona ya no ve la fecha como segura'));
    await pg.evaluate(() => localStorage.removeItem('apd.sesion'));
  }

  // Armar un grupo de renovación con toda la espera (menos del mínimo: se crea por confirmar) y cancelarlo
  await pg.goto(BASE + 'grupos.html?curso=poda-renovacion&paso=3');
  await listoGrupos(pg);
  const enEspera = (await pg.$$('[data-personas] .plan-persona input:checked')).length;
  await siguientePaso(pg);
  comprueba(/Se crea por confirmar/.test(await texto('[data-queda]')) && /2 personas más/.test(await texto('[data-queda]')) && await pg.locator('[data-armar="sin-confirmar"]').count() === 0,
    t('paso 4 con 3 personas: dice antes de crearlo que queda por confirmar y qué le falta'));
  await Promise.all([pg.waitForNavigation(), pg.click('[data-armar="crear"]')]);
  await pg.waitForSelector('[data-hecho]:not(.pasos-btn) .aviso');
  comprueba(/Grupo creado, por confirmar: Poda renovación · \d+ de [a-z]+/.test(await texto('[data-hecho]:not(.pasos-btn)')), t('«Crear el grupo» deja el grupo de renovación por confirmar, con su nombre calculado'));
  await pg.click('[data-hecho]:not(.pasos-btn) a:has-text("Ver la ficha del grupo")');
  await pg.waitForSelector('[data-filas] tr');
  comprueba((await pg.$$('[data-filas] tr')).length === enEspera && /Por confirmar/.test(await texto('[data-situacion]')), t('el grupo nuevo tiene a las personas elegidas'));
  await pg.click('[data-acciones] button:has-text("Cancelar el grupo")');
  const dlg = await texto('#dlg-cancelar');
  comprueba(/¿Cancelar el grupo APD-G-\d{4}-\d{3} \(Poda renovación · [^)]+\)\?/.test(dlg) && /No se puede deshacer/.test(dlg) && /Volver sin cambios/.test(dlg) && /Sí, cancelar el grupo/.test(dlg)
    && (await pg.$$eval('#dlg-cancelar .dialogo-consecuencias li', (l) => l.length)) > 0, t('cancelar: el diálogo nombra el grupo, lista las consecuencias y no repite «Cancelar» en sus dos botones'));
  await captura(pg, `grupos-dialogo-cancelar-${sufijo}`);
  await pg.fill('#motivo-cancelar', 'No se reunió el cupo mínimo en el plazo previsto.');
  // La espera empieza antes del clic: la página quita «hecho» de la dirección en cuanto carga y la espera llegaba tarde
  const llega4 = pg.waitForURL(/hecho=cancelado/);
  await pg.click('#cancelar [data-accion="enviar"]');
  await llega4.catch(async (e) => {
    console.log('DIAG cancelar:', pg.url(), '|', await pg.evaluate(() => [document.querySelector('#dlg-cancelar')?.open, document.querySelector('#cancelar [data-estado-envio]')?.textContent, document.querySelector('#cancelar .resumen-errores')?.textContent, document.querySelector('#motivo-cancelar')?.value].join(' | ')));
    throw e;
  });
  await pg.goto(BASE + 'grupos.html?curso=poda-renovacion&paso=3');
  await listoGrupos(pg);
  comprueba((await pg.$$('[data-personas] .plan-persona input')).length === enEspera, t('al cancelar, las personas regresan a la espera'));

  // Asistencia del instructor: no guarda con alguien sin marcar; guarda el día y avisa a quien ya no tiene derecho
  // Hay dos grupos en curso (el del caso «aprobó hoy» termina en la fecha de corte): se abre el que sigue en clases
  const grupoClases = datos.grupo.find((g) => g.estado === 'en_curso' && g.fecha_inicio === '2026-12-07');
  // El último día (examen) no se captura aquí: pedirlo con ?dia=5 no abre su lista (auditoría A 7.1: la comprobación
  // anterior miraba «Corregir otro día», que nunca lo lista)
  await pg.goto(BASE + `asistencia.html?folio=${grupoClases.folio}&dia=5`);
  await pg.waitForSelector('.asistencia-fila');
  const tituloDia5 = await texto('[data-titulo-dia]');
  await pg.goto(BASE + `asistencia.html?folio=${grupoClases.folio}`);
  await pg.waitForSelector('.asistencia-fila');
  // Propuesta A (2026-10-18): la lista del día de hoy; el último día (examen) no se ofrece para capturar
  comprueba(/^Día 3 de 5/.test(await texto('[data-titulo-dia]')) && !/^Día 5\b/.test(tituloDia5) && (await pg.$$('[data-dias] a[href*="dia=5"]')).length === 0
    && (await pg.$$('.asis-marcas .asis-marca')).length > 0,
    t('la lista es la del día de hoy y el examen no se captura aquí (se registra al pasar lista)'));
  // Versión de prueba: el recorrido de todos los días, con el examen que lleva a «Aplicación de examen»
  comprueba(/aplicar\.html/.test(await pg.getAttribute('[data-recorrido-dias] a:last-child', 'href')) && (await pg.$$('[data-recorrido-dias] a, [data-recorrido-dias] strong')).length === 5,
    t('la versión de prueba permite recorrer los cinco días del curso'));
  comprueba((await pg.$$('.asis-marcas')).length === (await pg.$$('.asistencia-fila')).length, t('cada persona muestra su tira de días'));
  await pg.click('[data-guardar]');
  comprueba(await pg.isVisible('[data-falta-marcar]'), t('no se guarda la asistencia con personas sin marcar'));
  await captura(pg, `asistencia-${sufijo}`);
  await pg.click('[data-todas]');
  // Con los datos: una persona que ya faltó el día 1; faltar hoy la deja sin derecho a examen (A 7.2: antes, si no había,
  // la comprobación se saltaba en silencio)
  const insClases = datos.inscripcion.filter((i) => i.grupo_id === grupoClases.id).map((i) => i.id);
  const faltaDia1 = datos.asistencia.find((a) => insClases.includes(a.inscripcion_id) && a.dia === 1 && !a.asistio);
  comprueba(Boolean(faltaDia1), t('los ficticios traen a alguien del grupo en curso que faltó el día 1'));
  const falto = faltaDia1 ? await pg.$(`.asistencia-fila[data-ins="${faltaDia1.inscripcion_id}"]`) : null;
  if (falto) await (await falto.$('input[value="no"]')).check();
  // La espera empieza antes del clic: la página quita «hecho» de la dirección en cuanto carga y la espera llegaba tarde
  const llega5 = pg.waitForURL(/hecho=asistencia/);
  await pg.click('[data-guardar]');
  await llega5;
  await pg.waitForSelector('.asistencia-fila');
  comprueba(/guardada/.test(await texto('[data-hecho]:not(.pasos-btn)')), t('la asistencia del día se guarda'));
  comprueba(/^Día 3 de 5/.test(await texto('[data-titulo-dia]')) && /Seguir con el día 4/.test(await texto('[data-hecho]:not(.pasos-btn)')), t('en la versión de prueba, guardar ofrece seguir con el día siguiente del curso (SOLO=asistencia5)'));
  comprueba(Boolean(falto) && /Sin derecho a examen/.test(await texto(`.asistencia-fila[data-ins="${faltaDia1.inscripcion_id}"]`)), t('quien faltó dos días se marca sin derecho a examen'));
  await sinDesborde(pg, t('asistencia'));
  await captura(pg, `asistencia-guardada-${sufijo}`);
  // La ficha de un grupo concluido conserva la asistencia de conjunto
  await pg.goto(BASE + `grupo.html?folio=${datos.grupo.find((g) => g.estado === 'concluido').folio}`);
  await pg.waitForSelector('[data-conc-filas] tr', { state: 'attached' });
  // Acomodo de escritorio (25/10/2026): en computadora «Asistencia por día» es una pestaña; se abre para verla
  if (await pg.locator('#pt-asistencia').count()) await pg.click('#pt-asistencia');
  await pg.waitForSelector('[data-conc-filas] tr');
  comprueba(/Sin derecho/.test(await texto('[data-concentrado]')), t('la ficha de un grupo concluido muestra la asistencia por día y quién se quedó sin derecho'));
  await sinDesborde(pg, t('grupo concluido con su concentrado'));
  comprueba(enCurso && errores.length === 0, t(`sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));
  await c.close();

  // R4-04 y RI-07 (auditoría 2026-10-19): una propuesta vencida (APD-G-2026-005 al 28/09) y un grupo confirmado cuya semana
  // pasó sin iniciar (APD-G-2026-004 al 05/10) no van como «Sin semana»: su situación lo dice, con «Elegir otra semana»
  const pasados = JSON.parse(JSON.stringify(datos));
  for (const g of pasados.grupo) {
    if (g.folio === 'APD-G-2026-005') g.fecha_inicio = '2026-11-23';
    if (g.folio === 'APD-G-2026-004') Object.assign(g, { estado: 'confirmado', fecha_inicio: '2026-11-30', hora_entrada: '09:00:00', instructor: 'instructor2.ficticio' });
  }
  const c2 = await navegador.newContext({ timezoneId: ZONA, viewport: { width: ancho, height: alto } });
  await c2.route('**/datos/ficticios.json*', (r) => r.fulfill({ body: JSON.stringify(pasados), contentType: 'application/json' }));
  const p2 = await c2.newPage();
  await p2.goto(BASE + 'grupos.html?curso=poda-nueva');
  await listoGrupos(p2);
  const filaDe = async (f) => ((await p2.textContent(`[data-programados] tr[data-grupo="${f}"]`)) || '').replace(/\s+/g, ' ');
  const t005 = await filaDe('APD-G-2026-005');
  const t004 = await filaDe('APD-G-2026-004');
  // La fecha de un grupo confirmado no se cambia: si no inició, se inicia o se cancela (auditoría 2026-12-12, B2-02)
  comprueba(!/Sin semana/.test(t005 + t004) && /Otra semana/.test(t005) && !/Otra semana/.test(t004) && /Iniciarlo o cancelarlo/.test(t004),
    t('un grupo con fecha pasada no va como «Sin semana»: a la propuesta le falta otra semana; al confirmado, iniciarlo o cancelarlo'));
  comprueba(/Propuesta vencida/.test(t005) && !/Completar/.test(t005) && (await p2.getAttribute('[data-programados] tr[data-grupo="APD-G-2026-005"] a:has-text("Elegir otra semana")', 'href')) === 'grupos.html?grupo=APD-G-2026-005&paso=2'
    && /no inició/.test(t004), t('la propuesta vencida lo dice y lleva a «Elegir otra semana» (paso 2 con ese grupo); el confirmado dice que no inició'));
  await sinDesborde(p2, t('su fecha ya pasó'));
  // «Elegir otra semana»: el paso 2 con ese grupo, su semana vencida no queda elegida y se elige otra
  await aProgramados(p2);
  await Promise.all([p2.waitForNavigation(), p2.click('[data-programados] tr[data-grupo="APD-G-2026-005"] a:has-text("Elegir otra semana")')]);
  await listoGrupos(p2);
  comprueba(await pasoDe(p2) === 2 && (await p2.inputValue('#fecha_inicio')) === '' && (await p2.$$('.arm-semana[data-elegida]')).length === 0, t('«Elegir otra semana» abre el paso 2 sin la semana vencida elegida'));
  await c2.close();
}
const APDfecha = (iso) => iso.split('-').reverse().join('/');
/* «Grupos» paso a paso (opción B1, decisión de Liber del 24/10/2026): la página lista (formulario iniciado y tabla de
   grupos programados), el paso actual (1 a 4) y «Siguiente» como lo haría la persona, esperando el paso nuevo */
async function listoGrupos(pg) {
  await pg.waitForSelector('#armar[data-formkit="listo"]', { state: 'attached' });
  await pg.waitForFunction(() => window.FormKit && FormKit.pasos && !/Cargando/.test(document.querySelector('[data-bajada]').textContent));
}
const pasoDe = (pg) => pg.evaluate(() => FormKit.pasos.actual() + 1);
// Acomodo de escritorio, parte B (decisión de Liber del 25/10/2026): desde 1024 px los grupos programados van en su pestaña;
// para usarlos, se abre (en teléfono no hay pestañas: ya están a la vista)
async function aProgramados(pg) {
  // Desde el 14/12/2026 los grupos están en el tablero (grupos.html sin curso ni paso); desde el paso a paso se va ahí
  if (await pg.isHidden('[data-vista-tablero]')) { await pg.goto(BASE + 'grupos.html'); await listoGrupos(pg); }
  // Desde el 17/12/2026 los que reciben personas van arriba, sin pestaña; los demás, en la pestaña «En curso»
  await pg.waitForSelector('#programados', { state: 'attached' });
  if (await pg.isVisible('#pe-en-curso') && (await pg.getAttribute('#pe-en-curso', 'aria-selected')) !== 'true') await pg.click('#pe-en-curso');
}
// Desde el 14/12/2026, con el panel fijo (1024 × 700 o más) «Siguiente» y «Atrás» del paso a paso sólo están en el panel
// «Grupo en preparación»; más chico, abajo del paso
async function pulsaPaso(pg, accion = 'siguiente') {
  const sel = `#armar [data-paso]:not([hidden]) [data-accion="${accion}"]`;
  if (await pg.isVisible(sel)) return pg.click(sel);
  return pg.click(accion === 'atras' ? '[data-panel-atras]' : '[data-panel-siguiente]');
}
async function siguientePaso(pg) {
  const antes = await pasoDe(pg);
  await pulsaPaso(pg, 'siguiente');
  await pg.waitForFunction((a) => FormKit.pasos.actual() + 1 === a + 1, antes);
}
// Deja marcadas en el paso 3 sólo a esas personas (las demás, desmarcadas; también las plegadas)
async function soloA(pg, folios) {
  await pg.evaluate((fs) => { for (const k of document.querySelectorAll('[data-personas] input.plan-casilla[value]')) { const quiere = fs.includes(k.value); if (k.checked !== quiere) k.click(); } }, folios);
}
// Fecha larga, como «Mis trámites» escribe el curso (auditoría 2026-10-20, C2-02; decisión 16 b): «lunes 26 de octubre
// de 2026». Acepta AAAA-MM-DD o DD/MM/AAAA.
const fechaLarga = (f) => {
  const [a, m, d] = /\//.test(f) ? f.split('/').reverse() : f.split('-');
  const dia = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][new Date(Date.UTC(+a, +m - 1, +d, 12)).getUTCDay()];
  return `${dia} ${+d} de ${['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][+m - 1]} de ${a}`;
};

/* ── «Grupos» paso a paso (opción B1 de la maqueta «Grupos: propuestas de rediseño», decisión de Liber del 24/10/2026;
   SOLO=grupos) ──
   Los cuatro pasos sólo con el teclado (barra de pasos con aria-current, el foco al título de cada paso), las reglas del
   calendario en sus motivos (ya pasó, ya empezó, faltan menos de 7 días, ya hay 2 grupos, día inhábil; todas de
   APD_PERSONAL.razonNoInicio), crear un grupo (aviso y fila resaltada), completar uno que ya existe desde la tabla, la
   dirección (?curso=&mes=&semana=&paso=) con «Atrás» y recargar, sin desborde, objetivos de 44 px y axe en cada paso. */
/* ── Grupos según el trámite (reporte de Liber del 13/12/2026; SOLO=grupos o SOLO=tramite) ──
   Al armar el grupo de un trámite (?tramite=FOLIO, el paso 7 del recorrido) sólo se ofrece el curso de ese trámite: si es
   de poda y derribo, no aparecen los de dictaminador. La persona queda marcada y la dirección conserva el trámite. Un folio
   que no existe deja los cuatro cursos y lo dice. Sin la dirección, la pantalla sigue con los cuatro. */
async function gruposSegunTramite(navegador, ancho, alto) {
  const t = (m) => `[grupos según el trámite ${ancho}] ${m}`;
  const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto } });
  const pg = await c.newPage();
  const errores = [];
  pg.on('pageerror', (e) => errores.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
  const visibles = () => pg.evaluate(() => [...document.querySelectorAll('input[name="curso"]')].filter((r) => !r.closest('label').hidden).map((r) => r.value));
  try {
    await pg.goto(BASE + 'grupos.html?nuevo=1');
    await listoGrupos(pg);
    comprueba((await visibles()).length === 4, t('sin trámite en la dirección, se ofrecen los cuatro cursos'));
    // Una persona en espera de cada tipo de curso que tenga a alguien esperando
    const enEspera = await pg.evaluate(async () => {
      const d = await APD.cargar();
      const r = {};
      for (const k of ['poda-nueva', 'poda-renovacion', 'dictaminador-nueva', 'dictaminador-renovacion']) {
        const [ti, m] = APD_PERSONAL.deClave(k);
        const x = APD_PERSONAL.enEspera(d, ti, m)[0];
        if (x) r[k] = x.s.folio;
      }
      return r;
    });
    comprueba(enEspera['poda-nueva'] && Object.keys(enEspera).some((k) => k.startsWith('dictaminador')), t(`hay en espera de poda y de dictaminador para probar (${Object.keys(enEspera).join(', ')})`));
    for (const [k, folio] of Object.entries(enEspera)) {
      await pg.goto(BASE + `grupos.html?tramite=${encodeURIComponent(folio)}`);
      await listoGrupos(pg);
      const v = await visibles();
      const marcada = await pg.evaluate((f) => { const x = document.querySelector(`[data-personas] input.plan-casilla[value="${f}"]`); return Boolean(x && x.checked); }, folio);
      const aviso = ((await pg.textContent('[data-modo-grupo]')) || '').replace(/\s+/g, ' ');
      comprueba(v.length === 1 && v[0] === k && await pg.isChecked(`input[name="curso"][value="${k}"]`) && marcada && aviso.includes(folio) && /Ver los cuatro cursos/.test(aviso),
        t(`trámite ${folio} (${k}): sólo su curso, elegido, la persona marcada y el aviso con «Ver los cuatro cursos» (visibles: ${v.join(', ')})`));
      if (k === 'poda-nueva') {
        await pulsaPaso(pg, 'siguiente');
        await pg.waitForFunction(() => FormKit.pasos.actual() === 1);
        comprueba(/tramite=/.test(pg.url()) && !/curso=/.test(pg.url()), t(`la dirección conserva el trámite al avanzar (${pg.url().split('?')[1]})`));
        await pg.reload();
        await listoGrupos(pg);
        comprueba((await visibles()).join() === k, t('al recargar, sigue sólo el curso del trámite'));
      }
    }
    await pg.goto(BASE + 'grupos.html?tramite=APD-S-2026-99999');
    await listoGrupos(pg);
    comprueba((await visibles()).length === 4 && /No se encontró el trámite APD-S-2026-99999/.test(await pg.textContent('[data-modo-grupo]')), t('un trámite que no existe: lo dice y deja los cuatro cursos'));
    await pg.goto(BASE + 'grupos.html?tramite=%3Cb%3Ex');
    await listoGrupos(pg);
    comprueba(/No se encontró ese trámite/.test(await pg.textContent('[data-modo-grupo]')), t('lo que no tiene forma de folio no se repite en pantalla'));
    comprueba(errores.length === 0, t(`sin errores en consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
  } finally {
    await c.close();
  }
}

/* ── Coherencia de contexto entre pantallas (auditoría C7, 13/12/2026; SOLO=coherencia) ──
   Tras el reporte de Liber sobre «Grupos», se revisaron las demás entradas que llevan un trámite, un curso o un grupo. En
   cada una, con un caso de cada curso que tenga datos, lo que la pantalla ofrece y dice corresponde a ese contexto:
     · «Mis trámites», la revisión documental y la ventanilla nombran el curso del trámite;
     · el material de estudio abierto desde «Mis trámites» es el de la acreditación del trámite, sin preguntar cuál;
     · «Armar un grupo nuevo en su lugar» sólo ofrece el curso del grupo de donde se viene, y lo conserva al avanzar y al
       recargar;
     · un folio que no existe lo dice, sin mostrar una ficha vacía ni un motivo falso. */
async function coherenciaContexto(navegador, ancho, alto) {
  const t = (m) => `[coherencia de contexto ${ancho}] ${m}`;
  const nuevo = async (sesion) => {
    const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto } });
    if (sesion) await c.addInitScript((id) => { try { localStorage.setItem('apd.sesion', JSON.stringify({ id })); } catch (e) { /* sin almacenamiento */ } }, sesion);
    const pg = await c.newPage();
    const errores = [];
    pg.on('pageerror', (e) => errores.push(e.message));
    pg.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    return { c, pg, errores };
  };
  const visible = (pg, txt) => pg.evaluate((x) => [...document.querySelectorAll('main h2, main h3, main h4')].some((e) => e.getClientRects().length && e.textContent.replace(/\s+/g, ' ').includes(x)), txt);
  const base = await nuevo(null);
  const errores = base.errores;
  try {
    await base.pg.goto(BASE + 'revision.html');
    const casos = await base.pg.evaluate(async () => {
      const d = await APD.cargar();
      const r = [];
      for (const [ti, m] of APD_PERSONAL.CURSOS) {
        const s = d.solicitud.find((x) => x.tipo_acreditacion === ti && x.modalidad === m && !['borrador', 'cancelada'].includes(x.estado));
        if (s) r.push({ k: `${ti}-${m}`, folio: s.folio, estado: s.estado, persona: s.solicitante_id, curso: APD.cursoLargo(ti, m), tipo: ti });
      }
      return r;
    });
    comprueba(casos.length === 4, t(`hay un trámite de cada uno de los cuatro cursos (${casos.map((x) => x.k).join(', ')})`));
    for (const x of casos) {
      const etiqueta = x.curso.replace(' · nueva', ' · solicitud nueva');
      // «Mis trámites» de la persona y la ventanilla nombran el curso del trámite
      const p = await nuevo(x.persona);
      await p.pg.goto(BASE + 'tramites.html');
      await p.pg.waitForFunction(() => document.querySelector('main h4'), null, { timeout: 15000 });
      comprueba(await visible(p.pg, etiqueta), t(`${x.folio} (${x.k}): «Mis trámites» nombra «${etiqueta}»`));
      // El enlace al material lleva la acreditación del trámite
      const material = await p.pg.evaluate(() => { const a = [...document.querySelectorAll('a[href^="material.html"]')].find((e) => e.getClientRects().length); return a ? a.getAttribute('href') : null; });
      if (material) comprueba(material.includes(`curso=${x.tipo}`), t(`${x.folio}: el enlace al material lleva la acreditación del trámite (${material})`));
      errores.push(...p.errores);
      await p.c.close();
      await base.pg.goto(BASE + `ventanilla.html?persona=${encodeURIComponent(x.persona)}`);
      await base.pg.waitForFunction(() => document.querySelector('main h4'), null, { timeout: 15000 });
      comprueba(await visible(base.pg, etiqueta), t(`${x.folio}: la ventanilla nombra «${etiqueta}»`));
      if (x.estado === 'enviada') {
        await base.pg.goto(BASE + `revisar.html?folio=${encodeURIComponent(x.folio)}`);
        await base.pg.waitForFunction(() => document.querySelector('main h2:not(#t-mis-grupos)') && /·/.test(document.querySelector('main').textContent), null, { timeout: 15000 });
        comprueba(await visible(base.pg, etiqueta), t(`${x.folio}: la revisión documental nombra «${etiqueta}»`));
      }
    }
    // Material desde «Mis trámites»: sólo el de la acreditación del trámite
    for (const [tipo, otro] of [['poda', 'dictaminador'], ['dictaminador', 'poda']]) {
      await base.pg.goto(BASE + `material.html?curso=${tipo}&desde=tramites`);
      await base.pg.waitForSelector('.material-de-tramite');
      const m = await base.pg.evaluate(() => ({ filtro: document.querySelector('.material-curso').hidden, texto: document.querySelector('.material-de-tramite').textContent, otro: document.querySelector('.material-de-tramite a').getAttribute('href'), resumen: document.querySelector('[data-resumen]').textContent }));
      comprueba(m.filtro && new RegExp(tipo === 'poda' ? 'poda y derribo, la de tu trámite' : 'dictaminador técnico, la de tu trámite').test(m.texto) && m.otro === `material.html?curso=${otro}` && new RegExp(tipo === 'poda' ? '^Poda y derribo' : '^Dictaminador técnico').test(m.resumen),
        t(`material desde «Mis trámites» (${tipo}): sin «¿Qué acreditación preparas?», dice cuál es y enlaza a la otra («${m.texto.trim()}»; ${m.resumen})`));
    }
    await base.pg.goto(BASE + 'material.html');
    await base.pg.waitForSelector('[data-resumen]:not(:empty)');
    comprueba(!(await base.pg.evaluate(() => document.querySelector('.material-curso').hidden)) && await base.pg.locator('.material-de-tramite').count() === 0, t('el material sin trámite sigue preguntando qué acreditación se prepara'));
    // Un grupo que ya existe ya no ofrece «Armar un grupo nuevo en su lugar» (decisión de Liber del 16/12/2026: un grupo
    // nuevo, sólo con «Nuevo grupo»); con ?curso= se preselecciona ese curso y se ven los cuatro
    const cursos = () => base.pg.evaluate(() => [...document.querySelectorAll('input[name="curso"]')].filter((r) => !r.closest('label').hidden).map((r) => r.value));
    await base.pg.goto(BASE + 'grupos.html?grupo=APD-G-2026-004&paso=2');
    await listoGrupos(base.pg);
    comprueba(await base.pg.locator('main a:has-text("en su lugar")').count() === 0, t('un grupo que ya existe no ofrece «Armar un grupo nuevo en su lugar»'));
    await base.pg.goto(BASE + 'grupos.html?curso=poda-nueva');
    await listoGrupos(base.pg);
    comprueba((await cursos()).length === 4 && await base.pg.isChecked('input[name="curso"][value="poda-nueva"]'), t('con ?curso= se preselecciona y se ven los cuatro'));
    // Folios que no existen
    await base.pg.goto(BASE + 'grupo.html?folio=APD-G-2026-999');
    await base.pg.waitForFunction(() => /No se encontró el grupo/.test(document.querySelector('[data-bajada]').textContent));
    comprueba(!(await base.pg.isVisible('#t-personas')), t('la ficha de un grupo que no existe no muestra «Personas del grupo»'));
    await base.pg.goto(BASE + 'asistencia.html?folio=APD-G-2026-999');
    await base.pg.waitForSelector('[data-sin-grupo]:not([hidden])');
    comprueba(/No hay un grupo con el folio APD-G-2026-999/.test(await base.pg.textContent('[data-sin-grupo-texto]')), t('la asistencia de un grupo que no existe lo dice, en lugar de «no está en curso»'));
    comprueba(errores.length === 0, t(`sin errores en consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
  } finally {
    await base.c.close();
  }
}

async function grupoPasoAPaso(navegador, ancho, alto, sufijo) {
  const t = (m) => `[paso a paso ${sufijo}] ${m}`;
  const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto }, isMobile: ancho < 600, hasTouch: ancho < 600, reducedMotion: 'reduce' });
  const pg = await c.newPage();
  const errores = [];
  pg.on('pageerror', (e) => errores.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
  const texto = async (sel) => ((await pg.textContent(sel)) || '').replace(/\s+/g, ' ').trim();
  const axe = process.env.AXE ? readFileSync(process.env.AXE, 'utf8') : null;
  const revisaPaso = async (n) => {
    // Sin desborde, objetivos de 44 px (botones y enlaces del paso y de la tabla) y, con AXE, sin violaciones
    await sinDesborde(pg, t(`paso ${n}`));
    const chicos = await pg.evaluate(() => [...document.querySelectorAll('#armar [data-paso]:not([hidden]) button, #armar [data-paso]:not([hidden]) a, [data-barra] button, [data-programados] button, [data-programados] a, [data-mes]')]
      .filter((e) => e.checkVisibility()).map((e) => [e.textContent.trim().slice(0, 30) || e.getAttribute('aria-label'), Math.round(e.getBoundingClientRect().height), Math.round(e.getBoundingClientRect().width)]).filter(([, h, w]) => h < 44 || w < 44));
    comprueba(!chicos.length, t(`paso ${n}: botones y enlaces de 44 px o más${chicos.length ? ': ' + JSON.stringify(chicos.slice(0, 4)) : ''}`));
    if (axe) {
      // Por el protocolo del navegador: la política de contenido no deja scripts en línea; las mismas reglas que «accesibilidad»
      if (!(await pg.evaluate(() => Boolean(window.axe)))) await pg.evaluate(axe);
      const v = await pg.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations
        .map((x) => `${x.id} (${x.nodes.length}): ${x.nodes.map((m) => m.html.slice(0, 120)).join(' || ')}`));
      comprueba(!v.length, t(`paso ${n}: axe sin violaciones${v.length ? ': ' + v.join(', ') : ''}`));
    } else console.log(`OMITIDO  [paso a paso ${sufijo}] axe: falta AXE=<ruta a axe.min.js del estándar>`);
  };
  const actual = () => pg.evaluate(() => [...document.querySelectorAll('[data-barra] .pasos-btn')].map((b) => b.getAttribute('aria-current')));
  const foco = () => pg.evaluate(() => { const a = document.activeElement; return a ? { titulo: a.matches('[data-paso]:not([hidden]) .titulo-paso'), texto: a.textContent.trim().slice(0, 40), lunes: a.dataset.lunes || '' } : {}; });
  // Tab hasta el primer elemento que cumple (con tope)
  const tabHasta = async (cumple, max = 60) => {
    for (let i = 0; i < max; i++) { await pg.keyboard.press('Tab'); if (await pg.evaluate(cumple)) return true; }
    return false;
  };

  // ── Paso 1, con el teclado: el curso (opción del estándar) e Intro avanza ──
  await pg.goto(BASE + 'grupos.html?nuevo=1');
  await listoGrupos(pg);
  comprueba(JSON.stringify(await actual()) === JSON.stringify(['step', null, null, null]), t('paso 1: la barra de pasos del estándar marca el actual con aria-current="step"'));
  await revisaPaso(1);
  await pg.focus('input[name="curso"][value="poda-nueva"]');
  await pg.keyboard.press('Space');
  await pg.keyboard.press('Enter');
  await pg.waitForFunction(() => FormKit.pasos.actual() === 1);
  const f2 = await foco();
  comprueba(f2.titulo && f2.texto === '¿Qué semana?' && JSON.stringify(await actual()) === JSON.stringify([null, 'step', null, null]) && /curso=poda-nueva/.test(pg.url()) && /paso=2/.test(pg.url()),
    t('paso 1 → 2 con el teclado: el foco va al título «¿Qué semana?», aria-current pasa al paso 2 y la dirección lo guarda'));

  // ── Paso 2: la semana. Cada semana dice «Libre» (con lugares) o «No disponible» y su motivo ──
  const semanas = await pg.$$eval('.arm-semana', (l) => l.map((x) => ({ lunes: x.dataset.lunes, libre: x.dataset.libre, motivo: (x.querySelector('[data-motivo]') || {}).dataset ? x.querySelector('[data-motivo]').dataset.motivo : '',
    texto: x.querySelector('.arm-semana-cabeza').textContent.replace(/\s+/g, ' ').trim(), nombre: (x.querySelector('.arm-semana-elegir') || {}).getAttribute ? x.querySelector('.arm-semana-elegir').getAttribute('aria-label') : '' })));
  const de = (l) => semanas.find((x) => x.lunes === l) || {};
  comprueba(de('2026-11-30').motivo === 'paso' && /No disponible\s*Ya pasó/.test(de('2026-11-30').texto) && de('2026-12-07').motivo === 'empezo' && /No disponible\s*Ya empezó/.test(de('2026-12-07').texto)
    && de('2026-12-14').motivo === 'anticipacion' && /No disponible\s*Faltan menos de 7 días/.test(de('2026-12-14').texto),
    t('paso 2: «No disponible» con su motivo: ya pasó, ya empezó y faltan menos de 7 días'));
  comprueba(/^Semana elegida del 21 al 25 de diciembre de 2026: Cabe 1 grupo más$/.test(de('2026-12-21').nombre) && /Grupo: APD-G-2026-005 \(por confirmar\)/.test(de('2026-12-21').texto),
    t('paso 2: la semana con un grupo dice «Cabe 1 grupo más» en el nombre de su botón y nombra a su grupo'));
  // Los grupos pintados en sus días: su folio el primer día y «Examen» el último; sábado y domingo sombreados; «Hoy»
  if (ancho >= 760) {
    const dias = await pg.evaluate(() => ({ folio: (document.querySelector('.arm-dia[data-fecha="2026-12-07"] .arm-marca[data-grupo="APD-G-2026-003"]') || {}).textContent,
      examen: (document.querySelector('.arm-dia[data-fecha="2026-12-11"] .arm-marca[data-grupo="APD-G-2026-003"]') || {}).textContent,
      situacion: (document.querySelector('.arm-marca[data-grupo="APD-G-2026-005"]') || { getAttribute: () => '' }).getAttribute('data-situacion'), hoy: (document.querySelector('.arm-dia[data-hoy] .arm-hoy') || {}).textContent,
      finde: getComputedStyle(document.querySelector('.arm-dia[data-finde]')).backgroundColor, laborable: getComputedStyle(document.querySelector('.arm-dia:not([data-finde])')).backgroundColor }));
    comprueba(dias.folio === 'G-2026-003' && dias.examen === 'Examen' && dias.situacion === 'en_integracion' && dias.hoy === 'Hoy' && dias.finde !== dias.laborable,
      t(`paso 2 en la rejilla: el grupo pintado con su folio el lunes y «Examen» el viernes, por su situación; «Hoy» marcado y el fin de semana sombreado (${JSON.stringify(dias)})`));
  } else {
    comprueba(await pg.evaluate(() => getComputedStyle(document.querySelector('.arm-semana-dias')).display === 'none' && document.querySelector('.arm-semana-fechas').checkVisibility()),
      t('paso 2 en teléfono: el calendario es una lista de semanas, cada una con sus fechas'));
  }
  await revisaPaso(2);
  // Con el teclado: «Mes siguiente» y luego, con Tab, la primera semana libre de enero; Intro la elige
  await pg.focus('[data-mes="1"]');
  await pg.keyboard.press('Enter');
  await pg.waitForFunction(() => /Enero de 2027/.test(document.querySelector('[data-mes-nombre]').textContent));
  comprueba(/mes=2027-01/.test(pg.url()), t('paso 2: el mes queda en la dirección'));
  await tabHasta(() => document.activeElement.matches('.arm-semana-elegir[aria-pressed="false"]'));
  const libre = await foco();
  const nombreLibre = await pg.evaluate(() => document.activeElement.getAttribute('aria-label'));
  comprueba(/^Elegir la semana del \d+ (de \S+ (de 20\d\d )?)?al \d+ de \S+ de 20\d\d: (Caben 2 grupos|Cabe 1 grupo más)$/.test(nombreLibre), t(`paso 2: el botón de una semana libre dice su nombre completo («${nombreLibre}»)`));
  await pg.keyboard.press('Enter');
  await pg.waitForFunction((l) => document.querySelector(`.arm-semana-elegir[data-lunes="${l}"]`).getAttribute('aria-pressed') === 'true', libre.lunes);
  comprueba(new RegExp(`semana=${libre.lunes}`).test(pg.url()) && (await pg.inputValue('#fecha_inicio')) === APDfecha(libre.lunes) && (await foco()).lunes === libre.lunes,
    t('paso 2: Intro elige la semana, el foco se queda en ella y la dirección guarda la semana'));
  await tabHasta(() => document.activeElement.matches('#paso-semana [data-accion="siguiente"], [data-panel-siguiente]'));
  await pg.keyboard.press('Enter');
  await pg.waitForFunction(() => FormKit.pasos.actual() === 2);
  const f3 = await foco();
  comprueba(f3.titulo && f3.texto === '¿Quiénes van?' && JSON.stringify(await actual()) === JSON.stringify([null, null, 'step', null]), t('paso 2 → 3 con el teclado: el foco va al título «¿Quiénes van?» y aria-current al paso 3'));

  // ── «Atrás» del navegador y recargar ──
  await pg.goBack();
  await pg.waitForFunction(() => FormKit.pasos.actual() === 1);
  const atras = [/paso=2/.test(pg.url()), await pg.inputValue('#fecha_inicio')];
  await pg.goForward();
  await pg.waitForFunction(() => FormKit.pasos.actual() === 2);
  await pg.reload();
  await listoGrupos(pg);
  comprueba(atras[0] && atras[1] === APDfecha(libre.lunes) && await pasoDe(pg) === 3 && (await pg.inputValue('#fecha_inicio')) === APDfecha(libre.lunes) && await pg.isChecked('input[name="curso"][value="poda-nueva"]'),
    t('«Atrás» regresa al paso 2 con la semana elegida; «Adelante» y recargar conservan el paso 3, el curso y la semana'));

  // ── Paso 3: las que más esperan, marcadas hasta el cupo; con el teclado se quita a una ──
  const marcadas = await pg.$$eval('[data-personas] .plan-persona input:checked', (l) => l.length);
  comprueba(marcadas === 6 && /^6 de 25 lugares · se confirma con al menos 5 personas$/.test(await texto('[data-cuenta-personas]')), t('paso 3: se proponen las 6 que esperan, «6 de 25 lugares · se confirma con al menos 5 personas»'));
  await revisaPaso(3);
  await pg.focus('#paso-personas .titulo-paso');
  await tabHasta(() => document.activeElement.matches('.plan-casilla'));
  await pg.keyboard.press('Space');
  comprueba(/^5 de 25 lugares/.test(await texto('[data-cuenta-personas]')), t('paso 3: Espacio quita a una persona y la cuenta lo dice'));
  await tabHasta(() => document.activeElement.matches('#paso-personas [data-accion="siguiente"], [data-panel-siguiente]'), 80);
  await pg.keyboard.press('Enter');
  // Primero se completan los abiertos (decisión de Liber del 17/12/2026; la base: combinado_con_lugares): con APD-G-2026-005,
  // combinado con lugares, otro combinado de poda nueva no pasa del paso 3 y dice dónde agregar a las personas
  await pg.waitForFunction(() => /APD-G-2026-005 todavía tiene 24 lugares libres/.test(document.querySelector('[data-campo="integracion"]').textContent));
  comprueba(await pasoDe(pg) === 3 && /agregue ahí a estas personas/.test(await texto('[data-campo="integracion"]')),
    t('paso 3: con APD-G-2026-005 (combinado, 24 lugares) no se abre otro combinado de poda nueva; dice dónde agregar a las personas'));
  // El resto del paso a paso, con dictaminador nueva (sin grupo combinado que reciba personas), en la misma semana
  await pg.goto(BASE + `grupos.html?curso=dictaminador-nueva&semana=${libre.lunes}&paso=3`);
  await listoGrupos(pg);
  await pg.focus('#paso-personas .titulo-paso');
  await tabHasta(() => document.activeElement.matches('#paso-personas [data-accion="siguiente"], [data-panel-siguiente]'), 80);
  await pg.keyboard.press('Enter');
  await pg.waitForFunction(() => FormKit.pasos.actual() === 3);
  const f4 = await foco();
  comprueba(f4.titulo && f4.texto === 'Revise y confirme' && JSON.stringify(await actual()) === JSON.stringify([null, null, null, 'step']) && /paso=4/.test(pg.url()), t('paso 3 → 4 con el teclado: el foco va a «Revise y confirme» y aria-current al paso 4'));

  // ── Paso 4: resumen y «Crear el grupo». Desde los ajustes del equipo (25/10/2026) quien arma el grupo no elige instructor
  // ni hay «Por asignar»: el grupo se crea por confirmar y la persona instructora la asigna, y lo confirma, el área de
  // Instructores y Capacitación ──
  const resumen = await texto('[data-resumen]');
  comprueba(/Curso\s*Dictaminador técnico · nueva/.test(resumen) && /Semana\s*Del lunes/.test(resumen) && /Horario\s*De 9:00 a 15:00, de lunes a viernes/.test(resumen) && await pg.locator('#hora_entrada').count() === 0 && /Examen final\s*El viernes/.test(resumen) && /Personas\s*2 de 25/.test(resumen)
    && /Persona instructora\s*La asigna el área de Instructores y Capacitación/.test(resumen) && await pg.locator('#instructor').count() === 0,
    t('paso 4: el resumen dice curso, semana, horario (fijo, sin menú de hora), examen y personas; sin elegir instructor ni «Por asignar»: la asigna el área de Instructores y Capacitación'));
  // Textos mínimos (13/12/2026): la bajada que lo repetía se quitó; lo dice «Cómo queda»
  comprueba(/Se crea por confirmar/.test(await texto('[data-queda]')) && /Instructores y Capacitación le asigna la persona instructora y lo confirma/.test(await texto('[data-queda]')),
    t('paso 4: el paso de confirmar dice que el área de Instructores y Capacitación asigna a la persona instructora y confirma el grupo; se crea por confirmar'));
  await revisaPaso(4);
  await pg.focus('[data-armar="crear"]');
  await Promise.all([pg.waitForNavigation(), pg.keyboard.press('Enter')]);
  await pg.waitForSelector('[data-hecho]:not(.pasos-btn) .aviso');
  const nuevo = await pg.evaluate(() => { const f = document.querySelector('[data-programados] tr[data-nuevo]'); return f ? { folio: f.dataset.grupo, texto: f.textContent } : null; });
  comprueba(nuevo && /Recién creado/.test(nuevo.texto) && /Por confirmar/.test(nuevo.texto) && /persona instructora/i.test(nuevo.texto) && /Grupo creado, por confirmar/.test(await texto('[data-hecho]:not(.pasos-btn)')) && await pg.evaluate(() => Boolean(document.activeElement.closest('[data-hecho]:not(.pasos-btn)'))) && await pasoDe(pg) === 1,
    t(`crear: avisa (con el foco ahí), regresa a «Grupos programados» con el grupo nuevo resaltado (${nuevo && nuevo.folio}) y el paso a paso empieza de nuevo`));
  await sinDesborde(pg, t('grupo creado'));

  // ── Un grupo que ya existe desde la tabla (decisión de Liber del 16/12/2026): un solo botón, lo que sigue. Sin semana,
  // «Elegir la semana» (pantalla corta con el calendario); después, «Agregar personas» (pantalla corta con la lista) ──
  const fila4 = '[data-programados] tr[data-grupo="APD-G-2026-004"]';
  comprueba(/Sin semana/.test(await texto(fila4)) && /Semana, 1 persona y persona instructora/.test(await texto(fila4)) && !/hora/i.test(await texto(fila4)), t(`la tabla dice la situación («Sin semana») y lo que le falta al grupo («${await texto(fila4)}»)`));
  comprueba(await pg.locator(`${fila4} button`).count() === 0 && await pg.locator(`${fila4} a.btn`).count() === 1 && (await texto(`${fila4} a.btn`)) === 'Elegir la semana',
    t('sin semana, la fila lleva un solo botón: «Elegir la semana»'));
  await Promise.all([pg.waitForNavigation(), pg.click(`${fila4} a:has-text("Elegir la semana")`)]);
  await listoGrupos(pg);
  comprueba(await pasoDe(pg) === 2 && /grupo=APD-G-2026-004/.test(pg.url()) && (await texto('[data-titulo-vista]')) === 'Elegir la semana' && await pg.isHidden('[data-barra]'),
    t('«Elegir la semana» abre la pantalla corta del calendario de ese grupo, sin la barra de pasos'));
  await pg.click('[data-mes="1"]');
  await pg.click('.arm-semana-elegir[data-lunes="2027-01-25"]');
  await Promise.all([pg.waitForURL(/grupo\.html\?folio=APD-G-2026-004/), pg.click('#paso-semana [data-accion="siguiente"]')]);
  await pg.waitForSelector('[data-hecho]:not(.pasos-btn) .aviso');
  comprueba(await pg.evaluate(() => APD.cargar().then((d) => { const g = d.grupo.find((x) => x.folio === 'APD-G-2026-004'); return g.fecha_inicio === '2027-01-25' && d.inscripcion.filter((i) => i.grupo_id === g.id && i.activa).length === 4; })),
    t('«Guardar la semana» guarda sólo la semana: no agrega a nadie'));
  await pg.goto(BASE + 'grupos.html');
  await listoGrupos(pg);
  await aProgramados(pg);
  comprueba((await texto(`${fila4} a.btn`)) === 'Agregar personas', t('con semana y sin el mínimo, el botón que sigue es «Agregar personas»'));
  await Promise.all([pg.waitForNavigation(), pg.click(`${fila4} a:has-text("Agregar personas")`)]);
  await listoGrupos(pg);
  comprueba(/^5 de 25 lugares/.test(await texto('[data-cuenta-personas]')), t('propone a la que más espera para llegar al mínimo («5 de 25 lugares»)'));
  await Promise.all([pg.waitForURL(/grupo\.html\?folio=APD-G-2026-004/), pg.click('#paso-personas [data-accion="siguiente"]')]);
  await pg.waitForSelector('[data-hecho]:not(.pasos-btn) .aviso');
  // Capacitación, en la ficha: asigna a la persona instructora (libre esas fechas) y confirma
  await pg.goto(BASE + 'grupo.html?folio=APD-G-2026-004&perfil=capacitacion');
  await pg.waitForSelector('#confirmar:not([hidden])');
  await pg.selectOption('#instructor', 'instructor.ficticio');
  const llegaConf = pg.waitForURL(/hecho=confirmado/);
  await pg.click('#confirmar [data-accion="enviar"]');
  await llegaConf;
  await pg.waitForSelector('[data-hecho]:not(.pasos-btn) .aviso');
  const hora004 = await pg.evaluate(() => APD.cargar().then((d) => String(d.grupo.find((g) => g.folio === 'APD-G-2026-004').hora_entrada).slice(0, 5)));
  comprueba(/Grupo confirmado/.test(await texto('[data-hecho]:not(.pasos-btn)')) && /del 25 al 29 de enero de 2027/.test(await texto('#t-grupo .grupo-nombre')) && hora004 === '09:00',
    t(`el grupo que ya existía (sin hora) queda en su semana y Capacitación lo confirma en su ficha, con la hora del curso (${hora004})`));
  comprueba(!errores.length, t(`sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));
  await c.close();

  // ── Las otras reglas del calendario, con datos propios: «Ya hay 2 grupos» (P149, de cualquier curso) y «Día inhábil»
  // (P150; desde el 13/12/2026, el calendario apd.dia_inhabil) ──
  if (ancho >= 1280) {
    const otros = JSON.parse(JSON.stringify(datos));
    const base5 = otros.grupo.find((g) => g.folio === 'APD-G-2026-005');
    otros.grupo.push(Object.assign({}, base5, { id: 'g-prueba-1', folio: 'APD-G-2026-091', fecha_inicio: '2027-01-04', estado: 'confirmado' }),
      Object.assign({}, base5, { id: 'g-prueba-2', folio: 'APD-G-2026-092', tipo_acreditacion: 'dictaminador', fecha_inicio: '2027-01-04', estado: 'en_integracion' }));
    otros.dia_inhabil = [{ fecha: '2027-01-13', motivo: 'Día de prueba', fundamento: null, activo: true }];
    const c2 = await navegador.newContext({ timezoneId: ZONA, viewport: { width: ancho, height: alto } });
    await c2.route('**/datos/ficticios.json*', (r) => r.fulfill({ body: JSON.stringify(otros), contentType: 'application/json' }));
    const p2 = await c2.newPage();
    await p2.goto(BASE + 'grupos.html?curso=poda-nueva&mes=2027-01&paso=2');
    await listoGrupos(p2);
    const r = await p2.evaluate(() => Object.fromEntries([...document.querySelectorAll('.arm-semana')].map((x) => [x.dataset.lunes, [(x.querySelector('[data-motivo]') || { dataset: {} }).dataset.motivo || '', x.querySelector('.arm-semana-cabeza').textContent.replace(/\s+/g, ' ').trim()]])));
    const otro = await p2.evaluate(() => (document.querySelector('.arm-marca[data-grupo="APD-G-2026-092"]') || { dataset: {} }).dataset.situacion);
    comprueba(r['2027-01-04'][0] === 'simultaneos' && /No disponible\s*Ya hay 2 grupos/.test(r['2027-01-04'][1]) && /otro curso/.test(r['2027-01-04'][1]) && otro === 'otro',
      t(`P149: la semana con 2 grupos (uno de otro curso) dice «No disponible · Ya hay 2 grupos» y pinta al de otro curso aparte (${r['2027-01-04'][1]})`));
    comprueba(r['2027-01-11'][0] === 'inhabil' && /No disponible\s*Día inhábil/.test(r['2027-01-11'][1]) && await p2.locator('.arm-dia[data-fecha="2027-01-13"] .arm-inhabil').count() === 1,
      t('P150: la semana con un día inhábil dice «No disponible · Día inhábil» y marca el día'));
    await c2.close();
  }
}

/* ── Armar un grupo en «Grupos» (antes «Programar un curso», propuesta B; desde el 24/10/2026, el paso a paso de la
   opción B1) y «Mis grupos de hoy» (propuesta D), 2026-10-18 ──
   La dirección vieja de «Programar» con cinco personas lleva al paso 3 con ellas; con menos de 5 se crea por confirmar y se
   dice antes; el calendario no deja empezar con menos de 7 días ni con 2 grupos esas fechas, se maneja con el teclado y
   llena el primer día; crear y confirmar. Después, darle semana a un grupo sin fecha que ya existe («Elegir semana»). El
   instructor ve «Mis grupos de hoy» en «Asistencia» y en «Aplicación de examen». */
async function caminosProgramar(navegador, ancho, alto, sufijo) {
  const t = (m) => `[programar ${sufijo}] ${m}`;
  const c = await navegador.newContext({ timezoneId: ZONA, viewport: { width: ancho, height: alto } });
  const pg = await c.newPage();
  const errores = [];
  pg.on('pageerror', (e) => errores.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
  const texto = async (sel) => (await pg.textContent(sel)) || '';
  const sinFecha = datos.grupo.find((g) => g.estado === 'en_integracion' && !g.fecha_inicio);

  // E1-02 (auditoría 2026-10-19): ?grupo= con texto libre no se repite en pantalla; un folio con forma de folio, sí. Desde
  // el 13/12/2026 se retiró programar.html: se prueba directo en Grupos
  await pg.goto(BASE + `grupos.html?paso=2&grupo=${encodeURIComponent('APD-G-2026-999. Llame al 0000000000 para confirmar')}`);
  await listoGrupos(pg);
  const reflejo = await pg.evaluate(() => document.body.innerText);
  await pg.goto(BASE + 'grupos.html?paso=2&grupo=APD-G-2026-999');
  await listoGrupos(pg);
  comprueba(!/Llame al|0000000000/.test(reflejo) && /No se encontró ese grupo/.test(reflejo) && /No se encontró el grupo APD-G-2026-999/.test(await texto('[data-modo-grupo]')),
    t('E1-02: el texto libre de ?grupo= no se repite en pantalla; un folio válido que no existe, sí'));

  // B5-02 (auditoría 2026-10-19): salir con cambios lo advierte el navegador; recargar, «Atrás» y «Adelante» conservan la
  // semana elegida y el paso (van en la dirección)
  {
    const c2 = await navegador.newContext({ timezoneId: ZONA, viewport: { width: ancho, height: alto } });
    const p2 = await c2.newPage();
    const dialogos = [];
    p2.on('dialog', (d) => { dialogos.push(d.type()); d.accept(); });
    await p2.goto(BASE + 'grupos.html?curso=poda-nueva&paso=2');
    await listoGrupos(p2);
    const sinCambios = await p2.evaluate(() => { const ev = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(ev); return ev.defaultPrevented; });
    await p2.click('[data-mes="1"]');
    await p2.click('.arm-semana-elegir[data-lunes="2027-01-11"]');
    await p2.reload();
    await listoGrupos(p2);
    comprueba(!sinCambios && dialogos.includes('beforeunload') && (await p2.inputValue('#fecha_inicio')) === '11/01/2027' && /semana=2027-01-11/.test(p2.url()) && /mes=2027-01/.test(p2.url()),
      t('B5-02: recargar con cambios lo advierte y conserva la semana elegida y su mes; sin cambios no advierte'));
    await p2.goto(BASE + 'grupos.html?curso=poda-nueva&paso=2');
    await listoGrupos(p2);
    await p2.click('[data-mes="1"]');
    await p2.click('.arm-semana-elegir[data-lunes="2027-01-18"]');
    await siguientePaso(p2);
    await p2.goBack();
    await p2.waitForFunction(() => FormKit.pasos.actual() === 1);
    const atras = [await pasoDe(p2), await p2.inputValue('#fecha_inicio'), p2.url()];
    await p2.goForward();
    await p2.waitForFunction(() => FormKit.pasos.actual() === 2);
    comprueba(atras[0] === 2 && atras[1] === '18/01/2027' && /paso=2/.test(atras[2]) && /paso=3/.test(p2.url()) && (await p2.inputValue('#fecha_inicio')) === '18/01/2027',
      t('B5-02: «Atrás» regresa al paso anterior con la semana elegida y «Adelante» vuelve al siguiente'));
    await c2.close();
  }
  // R4-15 (auditoría 2026-10-19): el calendario del curso no lleva el atributo del botón de calendario de los campos de
  // fecha, y su leyenda y sus motivos dicen los días de anticipación del parámetro (aquí 10)
  {
    const diez = JSON.parse(JSON.stringify(datos));
    diez.parametro.find((p) => p.clave === 'dias_anticipacion_grupo').valor = '10';
    const c2 = await navegador.newContext({ timezoneId: ZONA, viewport: { width: ancho, height: alto } });
    await c2.route('**/datos/ficticios.json*', (r) => r.fulfill({ body: JSON.stringify(diez), contentType: 'application/json' }));
    const p2 = await c2.newPage();
    await p2.goto(BASE + 'grupos.html?curso=poda-nueva&paso=2');
    await listoGrupos(p2);
    comprueba(!(await p2.evaluate(() => Boolean(document.querySelector('.arm-semana').closest('[data-calendario]')))) && /menos de 10 días/.test(await p2.textContent('[data-leyenda-no]'))
      && /Faltan menos de 10 días/.test(await p2.textContent('.arm-semana[data-lunes="2026-12-14"]')), t('R4-15: el calendario del curso no es un [data-calendario] y su leyenda y sus motivos toman los días del parámetro'));
    await c2.close();
  }

  // La dirección vieja de «Programar» con personas (?personas=) lleva al paso 3 con ellas marcadas
  await pg.goto(BASE + 'grupos.html?curso=poda-nueva&paso=3');
  await listoGrupos(pg);
  const cinco = (await pg.$$eval('[data-personas] .plan-persona input', (l) => l.map((i) => i.value))).slice(0, 5);
  await pg.goto(BASE + `grupos.html?curso=poda-nueva&personas=${cinco.join(',')}&paso=3`);
  await listoGrupos(pg);
  const marcadas = await pg.$$eval('[data-personas] .plan-persona input:checked', (l) => l.map((i) => i.value));
  comprueba(marcadas.length === 5 && cinco.every((f) => marcadas.includes(f)) && await pasoDe(pg) === 3, t('Grupos con ?personas= abre el paso 3 con las cinco marcadas'));
  // Paso 2: la propuesta es el primer lunes que se puede. Desde la sesión del 23/10 (P149) pueden ir hasta 2 grupos a la
  // vez, de cualquier curso: el 26 de octubre ya tiene uno (APD-G-2026-005) y aun así se puede
  await pg.click('[data-barra] [data-ir="1"]');
  await pg.waitForFunction(() => FormKit.pasos.actual() === 1);
  const elegida = pg.locator('.arm-semana[data-elegida]');
  comprueba((await elegida.getAttribute('data-lunes')) === '2026-12-21' && /Cabe 1 grupo más/.test(await elegida.textContent()) && (await elegida.locator('.arm-marca[data-situacion="elegida"]').count()) === 5
    && (await pg.inputValue('#fecha_inicio')) === '21/12/2026', t('paso 2: propone el primer lunes posible (aunque ya haya un grupo: «Cabe 1 grupo más») y marca los 5 días del grupo nuevo, con el primer día escrito'));
  comprueba(/Elegida/.test(await elegida.locator('.arm-semana-elegir').textContent()) && (await elegida.locator('.arm-semana-elegir').getAttribute('aria-pressed')) === 'true'
    && /^Semana elegida del 21 al 25 de diciembre de 2026: Cabe 1 grupo más$/.test(await elegida.locator('.arm-semana-elegir').getAttribute('aria-label')), t('la semana elegida lo dice, con aria-pressed y su nombre completo'));
  // P150/P151: el curso de 5 días va de lunes a viernes: se elige la semana (sábado y domingo sombreados, sin botón); menos
  // de 7 días no se puede
  comprueba((await pg.$$('.arm-semana[data-lunes="2026-12-21"] .arm-dia[data-finde]')).length === 2 && (await pg.$$('.arm-dia-curso')).length === 0
    && (await pg.getAttribute('.arm-semana[data-lunes="2026-12-14"] [data-motivo]', 'data-motivo')) === 'anticipacion', t('de lunes a viernes: se elige la semana entera, sábado y domingo sombreados; con menos de 7 días, «No disponible»'));
  await pg.click('[data-mes="1"]');
  await pg.click('.arm-semana-elegir[data-lunes="2027-01-04"]');
  comprueba((await pg.getAttribute('.arm-semana-elegir[data-lunes="2027-01-04"]', 'aria-pressed')) === 'true' && (await pg.inputValue('#fecha_inicio')) === '04/01/2027' && /Del 4 al 8 de enero de 2027/.test(await texto('[data-elegida-nombre]')),
    t('tocar «Libre» elige la semana, escribe el primer día y la muestra a la derecha'));
  // Con el teclado: Tab llega al botón de la semana; Intro la elige y el foco se queda en ella
  await pg.focus('.arm-semana-elegir[data-lunes="2027-01-11"]');
  await pg.keyboard.press('Enter');
  comprueba((await pg.inputValue('#fecha_inicio')) === '11/01/2027' && await pg.evaluate(() => document.activeElement && document.activeElement.dataset.lunes) === '2027-01-11'
    && /Elegida la semana del 11 al 15 de enero de 2027/.test(await texto('[data-cal-estado]')), t('con el teclado: Intro elige la semana, el foco se queda en ella y se anuncia'));
  await siguientePaso(pg);
  // Primero se completan los abiertos (decisión de Liber del 17/12/2026): con APD-G-2026-005, combinado con lugares, otro
  // combinado de poda nueva no pasa del paso 3
  await soloA(pg, cinco.slice(0, 2));
  await pulsaPaso(pg);
  await pg.waitForFunction(() => /APD-G-2026-005 todavía tiene/.test(document.querySelector('[data-campo="integracion"]').textContent));
  comprueba(await pasoDe(pg) === 3, t('con APD-G-2026-005 (combinado con lugares), otro combinado de poda nueva no pasa del paso 3'));
  // El resto, con dictaminador nueva (sin combinado que reciba personas) y su mínimo en 2, para probar con sus dos personas
  // el grupo que no llega al mínimo y el que sí
  const dos = JSON.parse(JSON.stringify(datos));
  dos.curso.find((x) => x.tipo_acreditacion === 'dictaminador' && x.modalidad === 'nueva').cupo_minimo = 2;
  await pg.route('**/datos/ficticios.json*', (r) => r.fulfill({ body: JSON.stringify(dos), contentType: 'application/json' }));
  await pg.goto(BASE + 'grupos.html?curso=dictaminador-nueva&semana=2027-01-11&paso=3');
  await listoGrupos(pg);
  const dictaminadoras = await pg.$$eval('[data-personas] .plan-persona input', (l) => l.map((i) => i.value));
  // Paso 3: con menos del mínimo se crea por confirmar, y se dice antes cuántas faltan
  await soloA(pg, dictaminadoras.slice(0, 1));
  await siguientePaso(pg);
  comprueba(/Se crea por confirmar/.test(await texto('[data-queda]')) && /1 persona más/.test(await texto('[data-queda]')) && /del 11 al 15 de enero de 2027/.test(await texto('[data-resumen]')),
    t('paso 4 con 1 persona: el resumen lleva el nombre calculado y dice que se crearía por confirmar, con cuántas faltan'));
  // Paso 4: ya no se propone instructor (ajustes del equipo, 25/10/2026: la asigna Capacitación); la hora no se elige: el
  // horario va en el resumen (24/10/2026)
  comprueba(await pg.locator('#instructor').count() === 0 && /Persona instructora\s*La asigna el área de Instructores y Capacitación/.test(await texto('[data-resumen]')),
    t('paso 4: ya no propone instructor: el resumen dice que la persona instructora la asigna el área de Instructores y Capacitación'));
  comprueba(await pg.locator('#hora_entrada').count() === 0 && /Horario\s*De 9:00 a 15:00, de lunes a viernes/.test(await texto('[data-resumen]')), t('paso 4: sin menú de hora; el resumen dice «Horario: de 9:00 a 15:00, de lunes a viernes»'));
  await sinDesborde(pg, t('grupos, paso 4'));
  await captura(pg, `programar-error-${sufijo}`);
  await pg.click('#paso-confirmar [data-accion="atras"]');
  await pg.waitForFunction(() => FormKit.pasos.actual() === 2);
  await soloA(pg, dictaminadoras);
  await siguientePaso(pg);
  comprueba(/Se crea por confirmar/.test(await texto('[data-queda]')) && /Listo de su parte/.test(await texto('[data-queda]')) && (await texto('[data-armar="crear"]')) === 'Crear el grupo' && await pg.locator('[data-armar="sin-confirmar"]').count() === 0,
    t('con el mínimo de personas y su semana: «Se crea por confirmar» (ya tiene lo que le toca a quien lo arma; lo confirma Capacitación), sin «Crear sin confirmar»'));
  await Promise.all([pg.waitForNavigation(), pg.click('[data-armar="crear"]')]);
  await pg.waitForSelector('[data-hecho]:not(.pasos-btn) .aviso');
  comprueba(/Grupo creado, por confirmar: Dictaminador técnico · nueva · del 11 al 15 de enero de 2027/.test(await texto('[data-hecho]:not(.pasos-btn)')) && /APD-G-2026-007 · 2 personas · entrada a las 9:00/.test(await texto('[data-hecho]:not(.pasos-btn)'))
    && /Instructores y Capacitación le asigna la persona instructora y lo confirma/.test(await texto('[data-hecho]:not(.pasos-btn)'))
    && /Qué sigue/.test(await texto('[data-hecho]:not(.pasos-btn)')) && await pg.evaluate(() => document.activeElement && document.activeElement.closest('[data-hecho]:not(.pasos-btn)') !== null), t('«Crear el grupo»: aviso con el nombre calculado, el folio y «Qué sigue», con el foco ahí'));
  await captura(pg, `programar-hecho-${sufijo}`);
  await pg.reload();
  await listoGrupos(pg);
  comprueba(/Por confirmar/.test(await texto('[data-programados] tr[data-grupo="APD-G-2026-007"]')) && /Persona instructora/.test(await texto('[data-programados] tr[data-grupo="APD-G-2026-007"]'))
    && /Del lunes 11 al viernes 15 de enero de 2027/.test(await texto('[data-programados] tr[data-grupo="APD-G-2026-007"]')) && await pg.isHidden('[data-hecho]:not(.pasos-btn)'),
    t('al recargar, el grupo nuevo está por confirmar en su semana (le falta la persona instructora, de Capacitación) y el aviso no se repite'));
  // Un grupo sin fecha que ya existe: «Elegir la semana» abre la pantalla corta del calendario; después, «Agregar
  // personas» (decisión de Liber del 16/12/2026: cada cosa en su pantalla, sin el paso a paso de cuatro pasos)
  await aProgramados(pg);
  await Promise.all([pg.waitForNavigation(), pg.click(`[data-programados] tr[data-grupo="${sinFecha.folio}"] a:has-text("Elegir la semana")`)]);
  await listoGrupos(pg);
  comprueba(await pasoDe(pg) === 2 && new RegExp(`grupo=${sinFecha.folio}`).test(pg.url()), t('«Elegir la semana» de la tabla abre el calendario de ese grupo'));
  await pg.click('[data-mes="1"]');
  await pg.click('.arm-semana-elegir[data-lunes="2027-01-18"]');
  await Promise.all([pg.waitForURL(/grupo\.html\?folio=/), pg.click('#paso-semana [data-accion="siguiente"]')]);
  await pg.waitForSelector('[data-hecho]:not(.pasos-btn) .aviso');
  comprueba(/Se guardaron los cambios del grupo/.test(await texto('[data-hecho]:not(.pasos-btn)')) && /del 18 al 22 de enero de 2027/.test(await texto('#t-grupo .grupo-nombre')) && (await texto('#t-grupo .grupo-folio')) === sinFecha.folio,
    t('el grupo sin fecha queda programado, con su mismo folio, por confirmar (lo confirma Capacitación)'));
  await pg.goto(BASE + `grupos.html?grupo=${sinFecha.folio}&paso=3`);
  await listoGrupos(pg);
  comprueba(/Ya están en el grupo \(4\)/.test(await texto('[data-ya-estan]')) && await pg.isHidden('[data-campo="integracion"]'), t('agregar personas a un grupo que existe: muestra a quienes ya están y no cambia su tipo'));
  await soloA(pg, []);
  await marcar(pg, '[data-personas] .plan-persona input');
  await Promise.all([pg.waitForURL(/grupo\.html\?folio=/), pg.click('#paso-personas [data-accion="siguiente"]')]);
  await pg.waitForSelector('[data-hecho]:not(.pasos-btn) .aviso');
  comprueba(/Se agregó 1 persona al grupo/.test(await texto('[data-hecho]:not(.pasos-btn)')), t('«Guardar» agrega a la persona elegida y la ficha lo dice'));

  // «Mis grupos de hoy» del instructor: Asistencia y Aplicación de examen sin ?folio=. Desde la sesión del 23/10 (P150 y
  // P151) los cursos de cinco días van de lunes a viernes: al corte (miércoles 14/10) el instructor tiene un solo grupo
  // con clase, en su día 3 (APD-G-2026-003), y las dos pantallas entran directo a él; el viernes 9/10 tuvo el quinto día
  // de APD-G-2026-006 (se ve con la fecha de corte en ese día): «Mis grupos de hoy» con su tarjeta
  for (const [pagina, nombre, sel] of [['asistencia.html', 'Asistencia', '[data-bajada] .grupo-nombre'], ['aplicar.html', 'Aplicación de examen', '[data-grupo] .grupo-nombre']]) {
    await pg.goto(BASE + pagina);
    await pg.waitForSelector(sel);
    comprueba((await texto(sel)) === 'Poda nueva · del 7 al 11 de diciembre · Iztapalapa', t(`${nombre} sin folio: con un solo grupo hoy entra directo a él, por su nombre calculado`));
    await sinDesborde(pg, t(`${nombre} sin folio`));
  }
  {
    const viernes = JSON.parse(JSON.stringify(datos));
    viernes.fecha_corte = '2026-12-04';
    await pg.route('**/datos/ficticios.json*', (r) => r.fulfill({ body: JSON.stringify(viernes), contentType: 'application/json' }));
    await pg.goto(BASE + 'asistencia.html');
    await pg.waitForSelector('.hoy-grupo');
    const tarjetas = await pg.$$eval('.hoy-grupo', (l) => l.map((x) => ({ nombre: x.querySelector('.grupo-nombre').textContent, accion: x.querySelector('a.btn').getAttribute('href'), texto: x.textContent })));
    comprueba(/Mis grupos de hoy/.test(await texto('#t-mis-grupos, #t-sin-grupo')) && tarjetas.length === 1 && tarjetas[0].nombre === 'Poda nueva · del 30 de noviembre al 4 de diciembre' && /aplicar\.html\?folio=APD-G-2026-006/.test(tarjetas[0].accion)
      && /Repaso de conocimientos y examen final hoy/.test(tarjetas[0].texto) && /Pasar lista y aplicar/.test(tarjetas[0].texto),
    t('el quinto día del curso, «Mis grupos de hoy» dice «Repaso de conocimientos y examen final hoy» y lleva a «Pasar lista y aplicar»'));
    comprueba(/Próximos/.test(await texto('main')) && /del 21 al 25 de diciembre/.test(await texto('.hoy-proximos')), t('«Mis grupos de hoy»: «Próximos» con los grupos que vienen'));
    await captura(pg, `mis-grupos-asistencia-${sufijo}`);
    await pg.click('.hoy-grupo a:has-text("Pasar lista y aplicar")');
    await pg.waitForURL(/aplicar\.html\?folio=APD-G-2026-006/);
    await pg.waitForSelector('[data-grupo] .grupo-nombre');
    comprueba(/Poda nueva · del 30 de noviembre al 4 de diciembre/.test(await texto('[data-grupo] .grupo-nombre')), t('«Aplicación de examen» abre el grupo de la tarjeta, con su nombre calculado'));
    await pg.unroute('**/datos/ficticios.json*');
  }
  await pg.goto(BASE + 'asistencia.html?folio=APD-G-2026-003');
  await pg.waitForSelector('.asistencia-fila');
  comprueba((await texto('[data-bajada] .grupo-nombre')) === 'Poda nueva · del 7 al 11 de diciembre · Iztapalapa' && (await texto('[data-bajada] .grupo-folio')) === 'APD-G-2026-003',
    t('«Asistencia» con ?folio= sigue funcionando y nombra al grupo por su nombre calculado'));
  comprueba(errores.length === 0, t(`sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));
  await c.close();
}

// Material de estudio (decisión 2026-10-18): la página pública sin cuenta y la del personal (agregar, ocultar)
async function materialEstudio(navegador, ancho, alto, sufijo) {
  const t = (m) => `[material ${sufijo}] ${m}`;
  // F3-01 (auditoría 2026-10-19): cada PDF que el proyecto abre con pdf.js por su cuenta lleva isEvalSupported: false,
  // como el visor del estándar
  const llamadas = readdirSync(join(raiz, 'sitio/app')).filter((f) => f.endsWith('.js'))
    .flatMap((f) => readFileSync(join(raiz, 'sitio/app', f), 'utf8').split('\n').filter((l) => /getDocument\(/.test(l)).map((l) => [f, l]));
  comprueba(llamadas.length > 0 && llamadas.every(([, l]) => /isEvalSupported: false/.test(l)), t(`F3-01: cada llamada a getDocument( de sitio/app (${llamadas.length}) lleva isEvalSupported: false`));
  const c = await navegador.newContext({ timezoneId: ZONA, viewport: { width: ancho, height: alto } });
  const pg = await c.newPage();
  const errores = [];
  pg.on('pageerror', (e) => errores.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
  const publicos = datos.material_estudio.filter((m) => m.vigente && m.publicado);
  await pg.goto(BASE + 'material.html');
  await pg.waitForSelector('.material-doc');
  comprueba((await pg.$$('.material-doc')).length === publicos.length && /libro cerrado/.test(await pg.textContent('main')),
    t(`la página pública muestra los ${publicos.length} documentos publicados y avisa que el examen es a libro cerrado`));
  const enlaces = await pg.$$eval('.material-archivo a[download]', (as) => as.map((a) => a.getAttribute('href')));
  let descargan = 0;
  for (const h of enlaces) if ((await pg.request.get(BASE + h)).status() === 200) descargan += 1;
  comprueba(enlaces.length === publicos.length && descargan === enlaces.length, t('cada documento se descarga'));
  const resumen = async () => Number(((await pg.textContent('[data-resumen]')) || '').match(/(\d+) apartados/)[1]);
  const poda = await resumen();
  await pg.check('input[name="curso"][value="dictaminador"]');
  comprueba(await resumen() > poda, t('quien prepara dictaminador ve además los apartados de dictaminación'));
  await pg.click('.material-temas summary');
  comprueba(/#page=\d+$/.test(await pg.getAttribute('.material-temas-lista a', 'href')), t('cada apartado abre el PDF en su página'));
  await sinDesborde(pg, t('página pública'));
  await captura(pg, `material-${sufijo}`);

  await pg.goto(BASE + 'material-personal.html');
  await pg.waitForSelector('[data-filas] tr');
  comprueba((await pg.$$('[data-filas] tr')).length === publicos.length, t('el personal ve los documentos con su situación'));
  await pg.click('[data-agregar]');
  await pg.fill('#titulo', 'Guía de prueba');
  await pg.fill('#edicion', 'Edición de prueba');
  await pg.fill('#descripcion', 'Un documento para probar la carga del material.');
  await pg.check('input[name="para"][value="ambas"]');
  await pg.fill('#temas', '2 - Introducción\n90 - Fuera del documento');
  await pg.setInputFiles('[data-campo="archivo"] input[type="file"]', join(raiz, 'sitio/material/NADF-001-RNAT-2015.pdf'));
  await pg.click('[data-guardar]');
  await pg.waitForFunction(() => /página 90/.test(document.querySelector('[data-campo="temas"]').textContent), null, { timeout: 15000 }).catch(() => {});
  const errTemas = (await pg.textContent('[data-campo="temas"]')) || '';
  comprueba(/página 90/.test(errTemas), t('un apartado con una página que no existe en el PDF no se guarda'));
  await pg.fill('#temas', '2 - Introducción\n7 - Requisitos (sólo dictaminador)');
  await pg.click('[data-guardar]');
  await pg.waitForURL(/hecho=nuevo/, { timeout: 20000 });
  await pg.waitForSelector('[data-resultado]:not([hidden])');
  comprueba(/agregado/.test(await pg.textContent('[data-resultado]')), t('agregar un documento muestra el resultado'));
  await captura(pg, `material-personal-${sufijo}`);
  await pg.goto(BASE + 'material.html');
  await pg.waitForSelector('.material-doc');
  comprueba((await pg.$$('.material-doc')).length === publicos.length + 1, t('el documento agregado y publicado aparece en la página pública'));
  await pg.goto(BASE + 'material-personal.html');
  await pg.waitForSelector('[data-filas] tr');
  // C4 (auditoría 2026-10-18): editar, ocultar y publicar el documento agregado combinan con lo guardado, no lo borran
  const guia = () => pg.locator('[data-filas] tr', { hasText: 'Guía de prueba' });
  await guia().locator('[data-accion-material="editar"]').click();
  await pg.fill('#descripcion', 'Descripción editada en la prueba.');
  await pg.click('[data-guardar]');
  await pg.waitForURL(/hecho=editar/, { timeout: 15000 });
  await pg.waitForSelector('[data-resultado]:not([hidden])');
  await guia().locator('[data-accion-material="ocultar"]').click();
  await pg.click('dialog [data-r="si"]');
  await pg.waitForURL(/hecho=oculto/);
  await pg.waitForSelector('[data-resultado]:not([hidden])');
  const renglonGuia = (await guia().innerText()).replace(/\s+/g, ' ');
  comprueba(/Guía de prueba/.test(renglonGuia) && /\d+ págs\./.test(renglonGuia) && !/undefined|Invalid/.test(renglonGuia) && /Sin publicar/.test(renglonGuia),
    t(`C4: editar y ocultar el documento agregado conservan su archivo y sus datos, con su resultado (${renglonGuia.slice(0, 90)})`));
  await guia().locator('[data-accion-material="publicar"]').click();
  await pg.waitForURL(/hecho=publicado/);
  await pg.waitForSelector('[data-resultado]:not([hidden])');
  comprueba(/Publicado/.test(await guia().innerText()), t('C4: publicarlo de nuevo lo deja publicado'));
  // Uno de los ficticios: la edición no se pierde al ocultarlo después
  const ficticio = datos.material_estudio.find((m) => m.vigente && m.publicado && m.clave !== 'ley_ambiental');
  await pg.click(`tr[data-clave-material="${ficticio.clave}"] [data-accion-material="editar"]`);
  await pg.fill('#titulo', `${ficticio.titulo} (editado)`);
  await pg.click('[data-guardar]');
  await pg.waitForURL(/hecho=editar/, { timeout: 15000 });
  await pg.click(`tr[data-clave-material="${ficticio.clave}"] [data-accion-material="ocultar"]`);
  await pg.click('dialog [data-r="si"]');
  await pg.waitForURL(/hecho=oculto/);
  await pg.waitForSelector('[data-resultado]:not([hidden])');
  comprueba((await pg.textContent(`tr[data-clave-material="${ficticio.clave}"]`)).includes('(editado)'), t('C4: editar y después ocultar un documento de los ficticios conserva la edición'));
  await pg.click(`tr[data-clave-material="${ficticio.clave}"] [data-accion-material="publicar"]`);
  await pg.waitForURL(/hecho=publicado/);
  await pg.waitForSelector('[data-filas] tr');
  await pg.click('tr[data-clave-material="ley_ambiental"] [data-accion-material="ocultar"]');
  await pg.click('dialog [data-r="si"]');
  await pg.waitForURL(/hecho=oculto/);
  await pg.goto(BASE + 'material.html');
  await pg.waitForSelector('.material-doc');
  comprueba((await pg.$$('.material-doc')).length === publicos.length && !/Ley Ambiental/.test(await pg.textContent('[data-material]')),
    t('un documento oculto deja de verse en la página pública'));
  comprueba(errores.length === 0, t(`sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));
  await c.close();
}

/* Lo guardado en la versión de prueba llega a los datos como lo dejaría la base (auditoría 2026-10-18, C1, C2 y B5) */
async function persistenciaPrueba(navegador) {
  const t = (m) => `[persistencia] ${m}`;
  const c = await navegador.newContext({ timezoneId: ZONA, viewport: { width: 1280, height: 900 } });
  const pg = await c.newPage();
  const errores = [];
  pg.on('pageerror', (e) => errores.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
  // C1: la corrección de una cita en pausa de una solicitud ficticia llega a la agenda del personal
  const pausa = datos.cita.find((x) => x.resultado === 'en_pausa' && x.programada_en.startsWith(datos.fecha_corte));
  const sp = datos.solicitud.find((s) => s.id === pausa.solicitud_id);
  await pg.goto(BASE + 'index.html');
  await pg.evaluate((id) => localStorage.setItem('apd.sesion', JSON.stringify({ id })), sp.solicitante_id);
  await pg.goto(BASE + `corregir.html?folio=${sp.folio}`);
  await pg.waitForSelector('#formulario:not([hidden])');
  for (const campo of await pg.$$('#formulario [data-campo^="doc_"]')) if (await campo.isVisible()) await (await campo.$('input[type="file"]')).setInputFiles(PDF);
  await pg.click('#formulario [data-accion="enviar"]');
  await pg.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
  await pg.goto(BASE + `citas.html?dia=${datos.fecha_corte}`);
  await pg.waitForSelector('main tr');
  const fila = await pg.locator('tr', { hasText: sp.folio }).first().innerText();
  comprueba(/Documento cargado/.test(fila), t(`C1: la corrección de la cita en pausa de ${sp.folio} llega a la agenda («Documento cargado · retomar»)`));
  // C2: dos reenvíos de una solicitud con observaciones conservan la revisión de en medio. La solicitud ya trae una
  // revisión con observaciones y aquí recibe dos más: desde los ajustes del equipo (25/10/2026) la tercera la cerraría
  // (oportunidades_correccion = 2), así que esta comprobación corre con 3 oportunidades (el cierre se prueba en SOLO=ajustes25)
  await pg.route('**/datos/ficticios.json*', async (r) => { const res = await r.fetch(); const j = await res.json(); j.parametro.find((x) => x.clave === 'oportunidades_correccion').valor = '3'; await r.fulfill({ response: res, json: j }); });
  await pg.goto(BASE + 'revision.html');
  await pg.waitForFunction(() => window.APD_PERSONAL && window.APD_ARCHIVOS_PRUEBA);
  const so = datos.solicitud.find((s) => s.estado === 'con_observaciones' && s.tipo_acreditacion === 'poda');
  const revisionesAntes = datos.revision.filter((r) => r.solicitud_id === so.id).length;
  const r2 = await pg.evaluate(async (F) => {
    const espera = () => new Promise((r) => setTimeout(r, 30));
    const blob = new Blob(['%PDF-1.4\n%%EOF\n'], { type: 'application/pdf' });
    const envio = () => APD_ARCHIVOS_PRUEBA.guardaEnvio({ folio: F, existente: true, estado_desde: new Date().toISOString(), persona: {} },
      [{ requisito: 'comprobante_domicilio', blob, nombre: 'recibo.pdf', tipo: 'application/pdf', size: 16 }]);
    const observa = () => APD_PERSONAL.guardaRevision(F, { resultado: 'con_observaciones', datos: { decision_comprobante_domicilio: 'con_observacion', observacion_comprobante_domicilio: 'No se lee.' }, revisor: 'revision.prueba', en: new Date().toISOString() });
    await envio(); await espera(); observa(); await espera(); await envio(); await espera(); observa(); await espera(); await envio();
    const d = await APD.cargar();
    const s = d.solicitud.find((x) => x.folio === F);
    return { estado: s.estado, revisiones: d.revision.filter((x) => x.solicitud_id === s.id).length, cargas: d.documento.filter((x) => x.solicitud_id === s.id && x.requisito === 'comprobante_domicilio').length };
  }, so.folio);
  comprueba(r2.estado === 'enviada' && r2.revisiones === revisionesAntes + 2 && r2.cargas >= 4,
    t(`C2: con dos reenvíos se conservan las dos revisiones de la prueba y cada carga (${JSON.stringify(r2)})`));
  await pg.unroute('**/datos/ficticios.json*');
  // B5: un grupo confirmado en la prueba se inicia desde el menú de pruebas y ya admite asistencia
  const gi = datos.grupo.find((g) => g.estado === 'en_integracion' && g.fecha_inicio);
  await pg.goto(BASE + `grupo.html?folio=${gi.folio}`);
  await pg.waitForSelector('[data-sesion-personal] a', { state: 'attached' });
  await pg.evaluate(async (folio) => {
    const d = await APD.cargar();
    const g = d.grupo.find((x) => x.folio === folio);
    const n = d.inscripcion.filter((i) => i.grupo_id === g.id && i.activa).length;
    const folios = APD_PERSONAL.enEspera(d, g.tipo_acreditacion, g.modalidad).slice(0, Math.max(0, g.cupo_minimo - n)).map((x) => x.s.folio);
    if (folios.length) await APD_PERSONAL.guardaGrupo({ tipo: 'agregar', grupo_id: g.id, folios, por: 'revision.prueba' });
    await new Promise((r) => setTimeout(r, 20));
    // Lo confirma el área de Instructores y Capacitación (ajustes del equipo, 25/10/2026)
    await APD_PERSONAL.guardaGrupo({ tipo: 'confirmar', grupo_id: g.id, fecha_inicio: APD_PERSONAL.lunesDe(APD.sumaDias(d.fecha_corte, 13)), hora_entrada: '09:00', instructor: 'instructor.ficticio', perfil: 'capacitacion', por: 'capacitacion.prueba' });
  }, gi.folio);
  await pg.reload();
  await pg.click('.menu-pruebas-boton');
  await Promise.all([pg.waitForNavigation(), pg.click('dialog.menu-pruebas button:has-text("Iniciar el curso hoy")')]);
  await pg.goto(BASE + `asistencia.html?folio=${gi.folio}`);
  await pg.waitForLoadState('networkidle');
  // Desde la auditoría del 12/12/2026 (B8-01) el curso iniciado queda de lunes a viernes en la semana de la fecha simulada
  // (miércoles 14/10): empieza el lunes 12 y hoy es su día 3
  const diaHoy = ((await pg.textContent('main')) || '').match(/Día (\d) de (\d)/);
  comprueba(await pg.isHidden('[data-sin-grupo]') && diaHoy && diaHoy[1] === '3' && diaHoy[2] === '5',
    t(`B5: el grupo ${gi.folio} confirmado se inicia en la prueba, de lunes a viernes, y su asistencia se captura (${diaHoy ? diaHoy[0] : 'sin día'})`));
  comprueba(errores.length === 0, t(`sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));
  await c.close();
}

/* ── Auditoría «intentar romperlo» (18/10/2026), bloque 1: errores de lógica que pasarían al sistema real ──
   Una comprobación por hallazgo corregido (F1 = persona, F2 = revisión y cotejo, F3 = grupos y examen, F4 = datos y
   material); cada una habría detectado el error. Cada parte, en su propio navegador limpio. */
const PDF_PROTEGIDO = { name: 'protegido.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n1 0 obj\n<< /Filter /Standard /V 1 /R 2 /O <00> /U <00> /P -4 >>\nendobj\ntrailer\n<< /Root 2 0 R /Encrypt 1 0 R >>\n%%EOF\n') };
const PDF_UNA_HOJA = { name: 'una-hoja.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n') };
const pdfDe = (bytes, nombre) => ({ name: nombre, mimeType: 'application/pdf', buffer: Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(bytes - 9, 0x20)]) });
const sumaDiasIso = (iso, n) => { const d = new Date(`${iso}T12:00:00-06:00`); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
// n días hábiles (de lunes a viernes) después de una fecha, como apd.suma_dias_habiles (P205: la cita de cotejo)
const sumaHabilesIso = (iso, n) => { let d = iso; for (let k = 0; k < n;) { d = sumaDiasIso(d, 1); const w = new Date(`${d}T12:00:00Z`).getUTCDay(); if (w !== 0 && w !== 6) k += 1; } return d; };
const sumaMesesIso = (iso, n) => { const d = new Date(`${iso}T12:00:00-06:00`); d.setMonth(d.getMonth() + n); return d.toISOString().slice(0, 10); };
/* Pega un texto en un control como lo haría el navegador (evento paste con su portapapeles) y devuelve el valor */
const pega = (pg, sel, texto) => pg.evaluate(([q, t]) => {
  const c = document.querySelector(q);
  c.value = '';
  c.focus();
  const dt = new DataTransfer();
  dt.setData('text/plain', t);
  const e = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
  if (c.dispatchEvent(e)) { c.value = t.slice(0, c.maxLength > 0 ? c.maxLength : undefined); c.dispatchEvent(new Event('input', { bubbles: true })); }
  return c.value;
}, [sel, texto]);
const esperaQue = async (pg, fn, arg, ms = 6000) => {
  const fin = Date.now() + ms;
  while (Date.now() < fin) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await new Promise((r) => setTimeout(r, 150)); }
  return false;
};

async function romper(navegador) {
  const t = (m) => `[romper] ${m}`;
  const contexto = async (ancho = 1280, alto = 900) => {
    const c = await navegador.newContext({ viewport: { width: ancho, height: alto } });
    const pg = await c.newPage();
    const errores = [];
    pg.on('pageerror', (e) => errores.push(`${pg.url()} · ${e.message}`));
    pg.on('console', (m) => { if (m.type() === 'error') errores.push(`${pg.url()} · ${m.text()}`); });
    return { c, pg, errores };
  };
  const sesion = (pg, id) => pg.evaluate((x) => localStorage.setItem('apd.sesion', JSON.stringify({ id: x })), id);
  const sinErrores = (errores, que) => comprueba(errores.length === 0, t(`${que}: sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));

  /* ── F1 · persona ── */
  let { c, pg, errores } = await contexto();
  await pg.goto(BASE + 'index.html');
  await sesion(pg, libre.id);
  await pg.goto(BASE + 'solicitud.html');
  await aPerfil(pg);
  // 12 · la carrera escrita lleva letras
  await pg.selectOption('#nivel_estudios', 'licenciatura');
  // En poda no se pregunta la situación de la licenciatura (sesión de trabajo del 23/10/2026)
  if (await pg.isVisible('[data-campo="estatus_estudios"]')) await pg.check('input[name="estatus_estudios"][value="titulado"]', { force: true });
  for (const raro of ['🌳🌳🌳', '...']) {
    await pg.fill('#carrera', raro);
    await pg.keyboard.press('Escape');
    await siguiente(pg);
    const err = (await pg.textContent('[data-campo="carrera"] .err')) || '';
    comprueba(/letras/.test(err) && await pg.isVisible('#nivel_estudios'), t(`F1 12: la carrera «${raro}» no se acepta («${err.trim()}»)`));
  }
  await pg.fill('#carrera', 'Biología');
  await pg.keyboard.press('Escape');
  await siguiente(pg);
  await pg.waitForSelector(`${pasoVisible} [data-campo="doc_poda_nueva_comprobante_domicilio"]`);
  // 13 · con teclado, al quedar cargado el archivo el foco va a su «Quitar», no a <body>
  await pg.focus('[data-campo="doc_poda_nueva_comprobante_domicilio"] .zona-carga');
  await pg.setInputFiles('[data-campo="doc_poda_nueva_comprobante_domicilio"] [data-archivos] > input[type="file"]', PDF);
  await pg.waitForSelector('[data-campo="doc_poda_nueva_comprobante_domicilio"] .lista-arch li[data-estado="listo"]');
  await pg.waitForTimeout(200);
  const foco = await pg.evaluate(() => ({ tag: document.activeElement.tagName, clase: document.activeElement.className, dentro: Boolean(document.activeElement.closest('[data-campo="doc_poda_nueva_comprobante_domicilio"]')) }));
  comprueba(foco.tag !== 'BODY' && /arch-quitar/.test(foco.clase) && foco.dentro, t(`F1 13: después de cargar, el foco queda en «Quitar» del archivo (${foco.tag}.${foco.clase})`));
  // 8 · un PDF con contraseña se rechaza al cargarlo, con su mensaje de tú (desde la 1.9.0 lo rechaza el estándar, P153:
  // queda en la lista del campo como archivo con error, con su motivo y «Quitar»; nunca como listo)
  await pg.setInputFiles('[data-campo="doc_poda_nueva_identificacion_oficial"] [data-archivos] > input[type="file"]', PDF_PROTEGIDO);
  const rechazado = await pg.waitForSelector('[data-campo="doc_poda_nueva_identificacion_oficial"] .lista-arch li[data-estado="error"]', { timeout: 5000 }).then(() => true, () => false);
  const motivo = rechazado ? await pg.textContent('[data-campo="doc_poda_nueva_identificacion_oficial"] .lista-arch li[data-estado="error"]') : '';
  comprueba(rechazado && /contraseña/.test(motivo) && /Guárdalo/.test(motivo) && await pg.locator('[data-campo="doc_poda_nueva_identificacion_oficial"] .lista-arch li[data-estado="listo"]').count() === 0,
    t(`F1 8: un PDF con contraseña se rechaza al cargarlo («${motivo.trim()}»)`));
  // F1 7 y F4 M6 · el borrador guarda el documento aparte, el menú lo cuenta como borrador y «Empezar de nuevo» lo borra
  const folioB = `borrador:${libre.id}:nueva`;
  const guardadoB = await esperaQue(pg, (f) => APD_ARCHIVOS_PRUEBA.documentos(f).then((l) => l.length >= 1), folioB);
  const cuenta = await pg.evaluate(() => APD_ARCHIVOS_PRUEBA.guardado());
  comprueba(guardadoB && cuenta.documentos === 0 && cuenta.borradores === 1 && cuenta.borradorArchivos >= 1,
    t(`F4 M6: los archivos del borrador se cuentan como borrador, no como «documentos cargados aparte» (${JSON.stringify({ d: cuenta.documentos, b: cuenta.borradores, a: cuenta.borradorArchivos })})`));
  await esperaQue(pg, (k) => Boolean(localStorage.getItem(k)), `apd.borrador.solicitud.${libre.id}.nueva`);
  await pg.reload();
  await pg.waitForSelector('[data-franja-borrador]:not([hidden])');
  await pg.click('[data-borrador="descartar"]');
  // 1.5.1 (FRM-42): «Empezar de nuevo» lleva el foco a «Conservar», no al botón que borra, y ése dice «Descartar borrador»
  const foco151 = await pg.evaluate(() => ({ foco: document.activeElement && document.activeElement.dataset.borrador, borra: document.querySelector('[data-borrador="descartar-si"]').textContent.trim() }));
  comprueba(foco151.foco === 'conservar' && foco151.borra === 'Descartar borrador', t(`1.5.1: «Empezar de nuevo» lleva el foco a «Conservar» y el botón que borra dice «Descartar borrador» (${JSON.stringify(foco151)})`));
  await pg.click('[data-borrador="descartar-si"]');
  comprueba(await esperaQue(pg, (f) => APD_ARCHIVOS_PRUEBA.documentos(f).then((l) => l.length === 0), folioB),
    t('F1 7: «Empezar de nuevo» borra también los documentos del borrador'));
  // 5 · el reenvío guarda lo corregido (estudios, experiencia, adscripción) y recalcula el perfil
  const obsDict = datos.solicitud.find((x) => x.estado === 'con_observaciones' && x.tipo_acreditacion === 'dictaminador');
  const borr = datos.solicitud.find((x) => x.estado === 'borrador');
  const alcaldia = datos.organizacion.find((o) => o.tipo === 'alcaldia');
  const r5 = await pg.evaluate(async ([fo, fb, org]) => {
    const A = APD_ARCHIVOS_PRUEBA;
    await A.guardaEnvio({ folio: fo, existente: true, estado_desde: new Date().toISOString(), nivel_estudios: 'maestria', carrera: 'Ciencias Forestales', carrera_tecnica: null,
      estatus_estudios: null, anios_experiencia: 7, adscripcion: 'alcaldia', organizacion_id: org, organizacion_nombre: '' }, []);
    await A.guardaEnvio({ folio: fb, existente: true, estado_desde: new Date().toISOString(), nivel_estudios: 'tecnica', carrera: null, carrera_tecnica: 'Técnico forestal',
      estatus_estudios: null, anios_experiencia: 6, adscripcion: 'independiente', organizacion_id: null, organizacion_nombre: '' }, []);
    const d = await APD.cargar();
    const so = d.solicitud.find((x) => x.folio === fo);
    const sb = d.solicitud.find((x) => x.folio === fb);
    return { o: [so.estado, so.nivel_estudios, so.carrera, so.anios_experiencia, so.perfil_academico, so.experiencia_minima, so.adscripcion, so.organizacion_id === org],
      b: [sb.estado, sb.nivel_estudios, sb.carrera_tecnica, sb.carrera] };
  }, [obsDict.folio, borr.folio, alcaldia.id]);
  comprueba(JSON.stringify(r5.o) === JSON.stringify(['enviada', 'maestria', 'Ciencias Forestales', 7, 'licenciatura_afin', 2, 'alcaldia', true]),
    t(`F1 5: el reenvío guarda estudios, experiencia y adscripción corregidos y recalcula perfil y mínimo (${JSON.stringify(r5.o)})`));
  comprueba(JSON.stringify(r5.b) === JSON.stringify(['enviada', 'tecnica', 'Técnico forestal', null]), t(`F1 5: el borrador enviado guarda lo que se cambió (${JSON.stringify(r5.b)})`));
  sinErrores(errores, 'F1 solicitud');
  await c.close();

  // 6 · «Mi perfil»: «Editar» propone lo último guardado
  ({ c, pg, errores } = await contexto());
  await pg.goto(BASE + 'index.html');
  await sesion(pg, CON_ORG.id);
  await pg.goto(BASE + 'datos.html');
  await pg.waitForSelector('[data-editar="contacto"]');
  const correoNuevo = `nuevo.${Date.now()}@ejemplo.local`;
  await pg.click('[data-editar="contacto"]');
  await pg.waitForSelector('#form-contacto:not([hidden])');
  await pg.fill('#form-contacto #correo', correoNuevo);
  await pg.fill('#form-contacto #correo2', correoNuevo);
  await pg.click('#form-contacto [data-accion="enviar"]');
  await pg.waitForSelector('[data-guardado="contacto"]:not([hidden])');
  await pg.click('[data-editar="contacto"]');
  comprueba(await esperaQue(pg, (v) => document.querySelector('#form-contacto #correo').value === v, correoNuevo), t('F1 6: «Editar» contacto propone el correo recién guardado'));
  await pg.click('#form-contacto [data-cancelar]');
  sinErrores(errores, 'F1 Mi perfil');
  await c.close();

  // Solicitud nueva: propone la adscripción de la solicitud anterior de la persona y dice de cuál viene (decisión 2026-12-11)
  ({ c, pg, errores } = await contexto());
  await pg.goto(BASE + 'index.html');
  const conAnterior = await pg.evaluate(() => APD.cargar().then((d) => {
    const p = d.solicitante.find((x) => x.estado === 'activa' && !['independiente', undefined].includes((APD.adscripcionAnterior(d, x) || {}).adscripcion)
      && Object.values(APD.opciones(d, x, []) || {}).some((o) => o && o.disponible));
    if (!p) return null;
    const a = APD.adscripcionAnterior(d, p);
    return { id: p.id, folio: a.folio, tipo: a.adscripcion };
  }));
  if (!conAnterior) mal('solicitud nueva: no hay en los ficticios una persona con solicitud anterior de una institución que pueda pedir otra');
  else {
    await sesion(pg, conAnterior.id);
    await pg.goto(BASE + 'solicitud.html');
    await pg.waitForSelector('[data-adscripcion-propuesta]:not([hidden])', { state: 'attached' });
    comprueba(await pg.isChecked('input[name="adscrito"][value="si"]') && await pg.isChecked(`input[name="tipo_adscripcion"][value="${conAnterior.tipo}"]`)
      && (await pg.textContent('[data-adscripcion-propuesta]')).includes(conAnterior.folio),
      t(`solicitud nueva: propone la adscripción de su solicitud anterior (${conAnterior.folio}, ${conAnterior.tipo}) y lo dice`));
    await pg.waitForTimeout(800);
    comprueba(await pg.evaluate(() => !Object.keys(localStorage).some((k) => k.startsWith('apd.borrador.solicitud.'))),
      t('solicitud nueva: la adscripción propuesta, sin tocar nada, no crea un borrador'));
  }
  sinErrores(errores, 'solicitud nueva con adscripción propuesta');
  await c.close();

  // 9, 10 y 11 · Verificar y la CURP pegada
  ({ c, pg, errores } = await contexto(390, 844));
  await pg.goto(BASE + 'verificar.html');
  await pg.fill('#numero', vigente.numero);
  await pg.click('[data-accion="enviar"]');
  await pg.waitForSelector('[data-verificacion]:not([hidden])');
  await pg.fill('#numero', 'XX');
  const ocultoAlEscribir = await pg.isHidden('[data-verificacion]');
  await pg.click('[data-accion="enviar"]');
  await pg.waitForTimeout(400);
  comprueba(ocultoAlEscribir && await pg.isHidden('[data-verificacion]'), t('F1 9: el resultado anterior se oculta al escribir otro número y cuando el nuevo no es válido'));
  comprueba(/credencial/.test(await pg.textContent('[data-campo="numero"] .err')), t('F1 10: el mensaje de un número inválido habla de la credencial, no de un folio o un acuse'));
  await pg.fill('#numero', vigente.numero.replace(/-/g, '').toLowerCase());
  await pg.click('[data-accion="enviar"]');
  await pg.waitForSelector('[data-verificacion]:not([hidden])');
  comprueba(/Vigente/.test(await pg.textContent('[data-verificacion]')), t(`F1 10: ${vigente.numero.replace(/-/g, '')} (sin guiones) se encuentra vigente`));
  for (const pagina of ['cuenta.html', 'entrar.html']) {
    await pg.goto(BASE + pagina);
    await pg.waitForSelector('#curp');
    const v = await pega(pg, '#curp', ` ${CON_ORG.curp}`);
    comprueba(v === CON_ORG.curp, t(`F1 11: en ${pagina}, la CURP pegada con un espacio queda completa (${v})`));
  }
  sinErrores(errores, 'F1 verificar y CURP');
  await c.close();

  /* ── F2 · revisión y cotejo ── */
  ({ c, pg, errores } = await contexto());
  const podaEnviada = enviadas.find((x) => x.tipo_acreditacion === 'poda' && !datos.revision.some((r) => r.solicitud_id === x.id));
  await pg.goto(BASE + `revisar.html?folio=${podaEnviada.folio}`);
  await pg.waitForSelector('#formulario:not([hidden])');
  await aceptaTodos(pg); // por pasos: cada documento en el suyo, hasta «Fecha de la cita»
  await pg.waitForSelector('#cita_fecha', { state: 'visible' });
  comprueba(await pega(pg, '#cita_fecha', '2026-12-15') === '15/12/2026', t('F2 A1: la fecha pegada como 2026-12-15 queda 15/12/2026, no 20/02/6102'));
  comprueba(await pega(pg, '#cita_fecha', ' 2026 - 12 - 16 ') === '16/12/2026', t('F2 A1: la fecha pegada como AAAA - MM - DD con espacios queda dd/mm/aaaa'));
  comprueba(await pega(pg, '#cita_fecha', ' 15/12/2026 ') === '15/12/2026', t('F2 B2: la fecha pegada con espacios alrededor queda completa'));
  // Lo que pone de una vez el autocompletado, el dictado o arrastrar texto (sin evento paste) también se acomoda
  for (const v of [' 15/12/2026 ', '2026-12-15']) {
    await pg.fill('#cita_fecha', '');
    await pg.focus('#cita_fecha');
    await pg.keyboard.insertText(v);
    comprueba(await pg.inputValue('#cita_fecha') === '15/12/2026', t(`F2 A1 y B2: «${v}» puesto de una vez queda 15/12/2026 (${await pg.inputValue('#cita_fecha')})`));
  }
  // Desde el 26/10/2026 (P205) el límite es de 20 días hábiles (dias_habiles_cita), ya no de 6 meses
  const max = sumaHabilesIso(datos.fecha_corte, 20);
  comprueba(await pg.getAttribute('[data-campo="cita_fecha"]', 'data-max') === max && (await pg.textContent('[data-cita-hasta]')) === dma(max),
    t(`F2 M4: la fecha de la cita tiene límite superior (${dma(max)}, 20 días hábiles: dias_habiles_cita) y la ayuda lo dice`));
  await pg.fill('#cita_fecha', '31/12/9999');
  await pg.locator('#cita_fecha').blur();
  await pg.click('[data-accion="enviar"]');
  comprueba(/posterior/.test((await pg.textContent('[data-campo="cita_fecha"] .err')) || ''), t('F2 M4: una cita el 31/12/9999 se rechaza con su mensaje'));
  // Desde la sesión del 23/10 (P151): de lunes a viernes, de 9:30 a 14:30
  comprueba(/de lunes a viernes/i.test(await pg.textContent('#ay-cita_fecha')) && /de 9:30 a 14:30/i.test(await pg.textContent('#ay-cita-hora')), t('F2 M4: la ayuda dice los días y el horario de atención (de lunes a viernes, de 9:30 a 14:30)'));
  // B3 · la observación conserva el nombre propio y sus renglones
  const b3 = await pg.evaluate(() => {
    const txt = APD.observacionDe('Comprobante de domicilio', 'Juárez no es tu alcaldía según lo que cargó.\n1) Uno\n2) Dos');
    const ul = document.createElement('ul'); ul.className = 'lista-obs'; const li = document.createElement('li'); ul.append(li); document.body.append(ul);
    const ws = getComputedStyle(li).whiteSpace; ul.remove();
    return { txt, ws, comun: APD.observacionDe('Constancia', 'La constancia no está actualizada') };
  });
  comprueba(b3.txt.startsWith('Comprobante de domicilio: Juárez') && /cargaste/.test(b3.txt) && b3.txt.includes('\n1) Uno') && b3.ws === 'pre-line' && /no está actualizada/.test(b3.comun),
    t(`F2 B3: la observación conserva «Juárez» y sus renglones (${JSON.stringify(b3)})`));
  comprueba(!/tal como lo escriba/.test(await pg.textContent('#formulario')), t('F2 B3: la ayuda ya no promete «tal como lo escriba»'));
  sinErrores(errores, 'F2 revisión');
  await c.close();

  // M3 · la clasificación de la carrera se guarda y recalcula el perfil
  ({ c, pg, errores } = await contexto());
  await pg.goto(BASE + 'revision.html');
  const m3 = await pg.evaluate(async (F) => {
    APD_PERSONAL.guardaRevision(F, { resultado: 'validada', texto: 'Validada', datos: { clasificacion: 'afin', cita_fecha: '2026-12-17', cita_hora: '12:00' }, revisor: 'revision.prueba', en: new Date().toISOString() });
    const d = await APD.cargar();
    const s = d.solicitud.find((x) => x.folio === F);
    const car = d.carrera.find((x) => x.nombre_normalizado === APD_PERFIL_ACADEMICO.normaliza(s.carrera));
    return { estado: s.estado, perfil: s.perfil_academico, minimo: s.experiencia_minima, grupo: car && car.grupo };
  }, porClasificar.folio);
  comprueba(m3.estado === 'validada_en_linea' && m3.perfil !== 'por_clasificar' && m3.grupo === 'afin' && [2, 5].includes(m3.minimo),
    t(`F2 M3: la clasificación de la carrera queda en el catálogo y en el perfil de la solicitud (${JSON.stringify(m3)})`));
  comprueba(errores.length === 0, t(`sin errores en la consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
  await c.close();

  // A6 · una cita que todavía no llega no se atiende; en la prueba, «como si fuera su día»
  ({ c, pg, errores } = await contexto());
  const diaCita = conCita.cita_en.slice(0, 10);
  await pg.goto(BASE + `cotejo.html?folio=${conCita.folio}`);
  await pg.waitForSelector('[data-futura]:not([hidden])');
  comprueba(await pg.isHidden('#formulario') && /atiende ese día/i.test(await pg.textContent('[data-futura]')) && await pg.isVisible('[data-atender-simulada]'),
    t('F2 A6: una cita futura muestra su fecha sin formulario (en la prueba, con «Atenderla como si fuera…»)'));
  const a6 = await pg.evaluate(async ([F, en]) => {
    APD_PERSONAL.guardaCotejo(F, { resultado: 'no_se_presento', datos: { se_presento: 'no', cita_fecha: '2026-12-18', cita_hora: '09:00' }, en: new Date().toISOString(), cita_en: en, atendio: 'revision.prueba' });
    const d = await APD.cargar();
    const s = d.solicitud.find((x) => x.folio === F);
    return { inasistencias: s.inasistencias || 0, abiertas: d.cita.filter((x) => x.solicitud_id === s.id && x.resultado === 'pendiente').length, cita: s.cita_en };
  }, [conCita.folio, conCita.cita_en]);
  comprueba(a6.inasistencias === 0 && a6.abiertas === 1 && a6.cita === conCita.cita_en, t(`F2 A6: una inasistencia registrada antes del día de la cita no se aplica (${JSON.stringify(a6)})`));
  await pg.evaluate(() => localStorage.removeItem('apd.personal.cotejos'));
  await pg.reload();
  await pg.click('[data-atender-simulada]');
  await pg.waitForSelector('#formulario:not([hidden])');
  comprueba(await pg.getAttribute('[data-campo="cita_fecha"]', 'data-min') === sumaHabilesIso(diaCita, 1) && await pg.getAttribute('[data-campo="cita_fecha"]', 'data-max') === sumaHabilesIso(datos.fecha_corte, 20),
    t('F2 A6 y M4: la cita nueva no puede quedar antes de la perdida (desde el día siguiente) ni más allá del límite'));
  await pg.goto(BASE + `citas.html?dia=${diaCita}`);
  await pg.waitForSelector(`[data-filas] tr[data-folio="${conCita.folio}"]`);
  comprueba(/Ver la cita/.test(await pg.textContent(`[data-filas] tr[data-folio="${conCita.folio}"]`)) && !/Atender/.test(await pg.textContent(`[data-filas] tr[data-folio="${conCita.folio}"]`)),
    t('F2 A6: en la agenda, una cita de un día que no llega dice «Ver la cita», no «Atender»'));
  sinErrores(errores, 'F2 cita futura');
  await c.close();

  // A7 y B1 · retomar una pausa sin documento nuevo; la agenda y el cotejo leen lo que la persona carga después
  const pausaCita = datos.cita.find((x) => x.resultado === 'en_pausa' && x.programada_en.startsWith(datos.fecha_corte));
  const sPausa = datos.solicitud.find((x) => x.id === pausaCita.solicitud_id);
  ({ c, pg, errores } = await contexto());
  await pg.goto(BASE + 'revision.html');
  const a7 = await pg.evaluate(async ([F, en, fac]) => {
    const d0 = await APD.cargar();
    const s0 = d0.solicitud.find((x) => x.folio === F);
    const k = s0.cotejo_pausa.docs[0];
    APD_PERSONAL.guardaCotejo(F, { resultado: 'terminado', datos: Object.assign({ [`coincide_${k}`]: 'si', pago: 'si' }, fac),
      en: new Date().toISOString(), cita_en: en, expediente: 'EXP-2026-9999', atendio: 'revision.prueba' });
    const d = await APD.cargar();
    return { k, estado: d.solicitud.find((x) => x.folio === F).estado };
  }, [sPausa.folio, sPausa.cita_en, {}]);
  comprueba(a7.estado === 'validada_en_linea', t(`F2 A7: retomar una pausa sin el documento nuevo no termina el cotejo con el que no coincidió (${a7.estado})`));
  comprueba(errores.length === 0, t(`sin errores en la consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
  await c.close();
  ({ c, pg, errores } = await contexto());
  await pg.goto(BASE + `cotejo.html?folio=${sPausa.folio}`);
  await pg.waitForSelector('#formulario:not([hidden])');
  const radio = `input[name="coincide_${a7.k}"][value="si"]`;
  comprueba(await pg.isDisabled(radio) && await pg.isHidden(`label:has(${radio})`) && await pg.isVisible(`[data-campo="coincide_${a7.k}"] [data-sin-nuevo]`),
    t('F2 A7 (decisión del 11/12/2026): al retomar, «Sí, coincide» no se muestra mientras la persona no carga el documento nuevo, y una nota lo dice'));
  const agenda = await c.newPage();
  await agenda.goto(BASE + `citas.html?dia=${datos.fecha_corte}`);
  await agenda.waitForSelector(`[data-filas] tr[data-folio="${sPausa.folio}"]`);
  const antes = await agenda.textContent(`[data-filas] tr[data-folio="${sPausa.folio}"]`);
  const persona2 = await c.newPage();
  await persona2.goto(BASE + 'index.html');
  await persona2.evaluate(([F, k]) => APD_ARCHIVOS_PRUEBA.guardaDocumento(F, k, { blob: new Blob(['%PDF-1.4\n%%EOF\n'], { type: 'application/pdf' }), nombre: 'nuevo.pdf', tipo: 'application/pdf', size: 16 }, {}), [sPausa.folio, a7.k]);
  comprueba(await esperaQue(pg, (q) => !document.querySelector(q).disabled && document.querySelector(q).closest('label').checkVisibility(), radio), t('F2 A7: el cotejo abierto se entera, sin recargar, de que la persona cargó el documento, y aparece «Sí, coincide»'));
  comprueba(/En pausa/.test(antes) && await esperaQue(agenda, (f) => /Documento cargado/.test(document.querySelector(`[data-filas] tr[data-folio="${f}"]`).textContent), sPausa.folio),
    t('F2 B1: la agenda abierta pasa sola a «Documento cargado · retomar»'));
  sinErrores(errores, 'F2 pausa');
  await c.close();

  /* ── F3 · grupos, programar, asistencia y examen ── */
  const conRuta = async (pg, cambia) => pg.route('**/datos/ficticios.json*', async (r) => { const res = await r.fetch(); const j = await res.json(); cambia(j); await r.fulfill({ response: res, json: j }); });
  ({ c, pg, errores } = await contexto());
  // M3 · un grupo por confirmar lleno se confirma y se le elige semana
  await conRuta(pg, (j) => { const g = j.grupo.find((x) => x.folio === 'APD-G-2026-004'); const n = j.inscripcion.filter((i) => i.grupo_id === g.id && i.activa).length; g.cupo_minimo = 1; g.cupo_maximo = n; });
  await pg.goto(BASE + 'grupos.html?curso=poda-nueva');
  await aProgramados(pg);
  await pg.waitForSelector('[data-programados] tr[data-grupo="APD-G-2026-004"]');
  const lleno = await pg.textContent('[data-programados] tr[data-grupo="APD-G-2026-004"]');
  // Desde los ajustes del equipo (25/10/2026) quien arma los grupos ya no lo confirma: lo dice la fila, sin el botón
  comprueba(!/Confirmar/.test(lleno) && /Elegir la semana/.test(lleno) && /lleno/.test(lleno) && /persona instructora/i.test(lleno),
    t('F3 M3: el grupo por confirmar lleno ofrece «Elegir la semana», con su cupo, y dice que le falta la persona instructora (Capacitación); ya no «Confirmar»'));
  await pg.unroute('**/datos/ficticios.json*');
  // M4 · en un grupo de una organización (o si todas son de la misma) se completa con las que caben, una por una
  const m4 = await pg.evaluate(() => {
    const xs = Array.from({ length: 13 }, (_, i) => ({ s: { folio: `F${i}`, organizacion_id: 'org-1' }, organizacion: 'Org' }));
    return [APD_PERSONAL.lasQueMasEsperan(xs, 2, (y) => y.s.organizacion_id === 'org-1').length, APD_PERSONAL.lasQueMasEsperan(xs, 2).length];
  });
  comprueba(m4[0] === 2 && m4[1] === 2, t(`F3 M4: con 13 de la misma organización y 2 lugares se proponen 2 (${m4.join(', ')})`));
  // B5 · el aviso de un grupo sin fecha dice su folio
  await pg.goto(BASE + 'grupos.html?curso=poda-nueva&hecho=agregadas&a=APD-G-2026-004&n=1');
  await pg.waitForSelector('[data-hecho]:not(.pasos-btn) .aviso');
  comprueba(/APD-G-2026-004/.test(await pg.textContent('[data-hecho]:not(.pasos-btn)')), t('F3 B5: el aviso de un grupo sin fecha lleva su folio'));
  // B6 · un enlace a un grupo que ya no recibe lo dice
  await pg.goto(BASE + 'grupos.html?curso=poda-nueva&grupo=APD-G-2026-001');
  await listoGrupos(pg);
  comprueba(await pg.isVisible('[data-modo-grupo]') && /ya no recibe/.test(await pg.textContent('[data-modo-grupo]')), t('F3 B6: «Ese grupo ya no recibe personas», con su ficha'));
  // B7 · las elegidas se conservan al cambiar de curso y volver
  // (desde el 24/10, en el paso 3 de Grupos: se marcan 2, se cambia de curso en el paso 1 y se regresa)
  await pg.goto(BASE + 'grupos.html?curso=poda-nueva&paso=3');
  await listoGrupos(pg);
  const casillas = await pg.$$eval('[data-personas] input.plan-casilla[value]', (l) => l.map((k) => k.value));
  await soloA(pg, casillas.slice(0, 2));
  await pg.click('[data-barra] [data-ir="0"]');
  await marcar(pg, 'input[name="curso"][value="poda-renovacion"]');
  await marcar(pg, 'input[name="curso"][value="poda-nueva"]');
  await siguientePaso(pg);
  await siguientePaso(pg);
  comprueba(await pg.locator('[data-personas] input.plan-casilla[value]:checked').count() === 2, t('F3 B7: las 2 elegidas siguen marcadas al volver al curso'));
  sinErrores(errores, 'F3 grupos');
  await c.close();

  ({ c, pg, errores } = await contexto());
  // M5 · con ?personas= que ya tienen grupo no se marca a nadie y se dice
  const inscritaF = datos.solicitud.find((x) => x.estado === 'inscrita' && x.tipo_acreditacion === 'poda' && x.modalidad === 'nueva');
  await pg.goto(BASE + `grupos.html?curso=poda-nueva&personas=${inscritaF.folio}&paso=3`);
  await listoGrupos(pg);
  comprueba(await pg.locator('[data-personas] input:checked').count() === 0 && /ya no está en espera/.test(await pg.textContent('[data-propuesta]')),
    t('F3 M5: si las elegidas ya tienen grupo, no se propone a otras y se dice'));
  // B2 · una fecha imposible en la dirección se ignora
  await pg.goto(BASE + 'grupos.html?curso=poda-nueva&semana=2026-13-45&paso=2');
  await listoGrupos(pg);
  comprueba(await pg.isVisible('#armar') && !/No se pud/.test(await pg.textContent('[data-bajada]')) && (await pg.inputValue('#fecha_inicio')) === '21/12/2026', t('F3 B2: con ?semana=2026-13-45 se propone la primera semana posible'));
  // B3 · el primer día ya no se escribe en «Grupos» (sale de la semana elegida: el campo es de sólo lectura); una fecha que
  // no existe escrita en la ficha del grupo se dice al momento
  comprueba(await pg.getAttribute('#fecha_inicio', 'readonly') !== null, t('F3 B3: en «Grupos» el primer día sale de la semana elegida (no se escribe)'));
  // Desde los ajustes del equipo (25/10/2026) la ficha del grupo ya no tiene el primer día: una fecha que no existe se prueba
  // en la otra fecha día/mes/año del personal, la cita de «Revisar»
  await pg.goto(BASE + 'revisar.html?folio=APD-S-2026-00044');
  await pg.waitForSelector('#formulario:not([hidden])');
  await aceptaTodos(pg);
  await pg.fill('#cita_fecha', '29/02/2027');
  await pg.locator('#cita_fecha').blur();
  await pg.waitForFunction(() => document.getElementById('cita_fecha').getAttribute('aria-invalid') === 'true', null, { timeout: 3000 }).catch(() => null);
  comprueba((await pg.getAttribute('#cita_fecha', 'aria-invalid')) === 'true', t('F3 B3: 29/02/2027 escrito en una fecha del personal (la cita de «Revisar») se marca al momento'));
  // B4 · el año en el resumen cuando el curso cruza de año
  await pg.goto(BASE + 'grupos.html?curso=dictaminador-nueva&semana=2027-02-22&paso=4');
  await listoGrupos(pg);
  comprueba(/2027/.test(await pg.textContent('[data-resumen]')), t('F3 B4: el resumen del paso 4 lleva el año cuando el curso cruza de año'));
  // B9 · la persona instructora propuesta en un grupo por confirmar (APD-G-2026-005, del 26 al 30/10) tampoco está libre
  // esas fechas: desde los ajustes del equipo (25/10/2026), en la ficha de Capacitación sólo se eligen las libres
  const folioB9 = await pg.evaluate(() => APD.cargar().then((d) => { const folio = APD_PERSONAL.siguienteFolioGrupo(d); const id = `prueba-grupo:${folio}:b9`;
    return APD_PERSONAL.guardaGrupo({ tipo: 'crear', grupo_id: id, folio, tipo_acreditacion: 'dictaminador', modalidad: 'renovacion', integracion: 'combinado', organizacion_id: null, folios: [], por: 'revision.prueba' })
      .then(() => APD_PERSONAL.guardaGrupo({ tipo: 'proponer', grupo_id: id, fecha_inicio: '2026-12-21', hora_entrada: '09:00', por: 'revision.prueba', perfil: 'revision_cotejo' })).then(() => folio); }));
  await pg.goto(BASE + `grupo.html?folio=${folioB9}&perfil=capacitacion`);
  await pg.waitForSelector('#confirmar:not([hidden])');
  const b9 = await pg.$$eval('#instructor option', (l) => l.filter((o) => o.value).map((o) => [o.value, o.disabled, o.textContent]));
  // Desde la revisión de revelado progresivo (11/12/2026) la ocupada ya no se lista deshabilitada: no se lista, y la ayuda lo cuenta
  comprueba(!b9.some(([v]) => v === 'instructor.ficticio') && b9.some(([v, dis, txt]) => v === 'instructor2.ficticio' && !dis && /libre esas fechas/.test(txt))
    && /Otra tiene otro curso/.test(await pg.textContent('[data-ayuda-instructor]')),
    t('F3 B9: la persona instructora con un grupo por confirmar esas fechas no aparece en la lista y la ayuda lo dice; la libre, sí'));
  // M5 · al crear, recargar no reabre el grupo a medias ni repite el aviso: la dirección regresa al tablero (14/12/2026)
  await pg.goto(BASE + 'grupos.html?curso=dictaminador-nueva&paso=4');
  await listoGrupos(pg);
  await Promise.all([pg.waitForNavigation(), pg.click('[data-armar="crear"]')]);
  await pg.waitForSelector('[data-hecho]:not(.pasos-btn) .aviso');
  comprueba(!/hecho=/.test(pg.url()) && /grupos\.html$/.test(pg.url()) && await pg.isVisible('[data-tablero]') && await pg.isHidden('#panel-armar'), t(`F3 M5: después de crear, la dirección no lleva el aviso y se queda en el tablero (${pg.url().split('/').pop()})`));
  // M7 · la propuesta no dice que el grupo estuvo confirmado
  await pg.goto(BASE + 'grupo.html?folio=APD-G-2026-005');
  await pg.waitForSelector('[data-datos] .datos');
  // (desde los ajustes del equipo, 25/10/2026, la propuesta es la semana: la persona instructora la asigna Capacitación)
  comprueba(/propuesta, todavía sin confirmar/.test(await pg.textContent('[data-datos]')) && !/dejó de estar confirmado/.test(await pg.textContent('[data-datos]')), t('F3 M7: la fecha propuesta se dice «todavía sin confirmar»'));
  sinErrores(errores, 'F3 programar');
  await c.close();

  ({ c, pg, errores } = await contexto(390, 844));
  // M8 · quien ya presentó el examen tiene su fila cerrada
  await pg.goto(BASE + 'asistencia.html?folio=APD-G-2026-006&dia=1');
  await pg.waitForSelector('[data-personas] .asistencia-fila');
  const filas6 = await pg.locator('[data-personas] .asistencia-fila').count();
  comprueba(filas6 > 0 && await pg.locator('[data-personas] .asistencia-fila .opcion-input:disabled').count() === filas6 * 2 && await pg.locator('.asis-cerrada').count() === filas6
    && await pg.locator('[data-personas] .asistencia-fila .opcion:visible').count() === 0 && await pg.locator('.asis-fija').count() === filas6,
    t('F3 M8: con la calificación registrada, la asistencia no se puede cambiar: se ve como dato fijo, sin los botones, y la fila lo dice'));
  // B1 · al corregir un día anterior se vuelve al de hoy, sin «(simulado)»
  await pg.goto(BASE + 'asistencia.html?folio=APD-G-2026-003&dia=1');
  await pg.waitForSelector('[data-todas]');
  // B11 · el botón del menú de pruebas no tapa «Sí» ni «No» (opción corta del estándar desde el bloque 4, C6-09)
  const tapa = await pg.evaluate(() => {
    const b = document.querySelector('.menu-pruebas-boton').getBoundingClientRect();
    return Array.from(document.querySelectorAll('.asistencia-fila .opcion-corta')).some((o) => { const r = o.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && !(r.right < b.left || r.left > b.right || r.bottom < b.top || r.top > b.bottom); });
  });
  comprueba(!tapa, t('F3 B11: en teléfono, el botón del menú de pruebas no tapa «Sí» ni «No» de «¿Asistió?»'));
  await pg.click('[data-todas]');
  await Promise.all([pg.waitForNavigation(), pg.click('[data-guardar]')]);
  await pg.waitForSelector('[data-hecho]:not(.pasos-btn) .aviso');
  const hecho1 = await pg.textContent('[data-hecho]:not(.pasos-btn)');
  // Desde el reporte del 24/10/2026 se queda en el día corregido y ofrece seguir con el siguiente; el de hoy, en «Corregir otro día»
  comprueba(!/simulado/.test(hecho1) && /Seguir con el día 2\b/.test(hecho1) && await pg.locator('[data-dias] a', { hasText: 'Volver al día de hoy (día 3)' }).count() === 1,
    t(`F3 B1: al corregir un día anterior ofrece seguir con el siguiente y volver al de hoy, sin «(simulado)» («${hecho1.trim().slice(0, 120)}»)`));
  // B8 · todas ya presentaron
  await pg.goto(BASE + 'aplicar.html?folio=APD-G-2026-006');
  await pg.waitForSelector('[data-cuenta]');
  await pg.waitForFunction(() => /inscritas/.test(document.querySelector('[data-cuenta]').textContent));
  comprueba(/ya presentaron el examen/.test(await pg.textContent('[data-cuenta]')) && !/0 con derecho/.test(await pg.textContent('[data-cuenta]')), t('F3 B8: «las 5 ya presentaron el examen», no «0 con derecho»'));
  sinErrores(errores, 'F3 asistencia');
  await c.close();
  // M9 · el único grupo de hoy tiene examen: «Mis grupos de hoy» con «Pasar lista y aplicar»
  ({ c, pg, errores } = await contexto());
  // Desde la sesión del 23/10 (P151) el quinto día de APD-G-2026-006 fue el viernes 9/10: la fecha de corte va en ese día
  await conRuta(pg, (j) => { j.fecha_corte = '2026-12-04'; j.grupo.find((x) => x.folio === 'APD-G-2026-003').instructor = 'instructor2.ficticio'; });
  await pg.goto(BASE + 'asistencia.html');
  await pg.waitForSelector('[data-sin-grupo]:not([hidden]), [data-con-grupo]:not([hidden])');
  comprueba(await pg.isVisible('[data-sin-grupo]') && await pg.locator('[data-mis-grupos] a[href="aplicar.html?folio=APD-G-2026-006"]').count() === 1,
    t('F3 M9: con un solo grupo y su examen hoy, «Asistencia» muestra «Pasar lista y aplicar»'));
  // E1-01 (decisión 12 de la auditoría del 2026-10-19): el instructor no abre ni opera, con ?folio=, el grupo de otra persona
  for (const pagina of ['asistencia', 'aplicar']) {
    await pg.goto(BASE + `${pagina}.html?folio=APD-G-2026-003`);
    await pg.waitForSelector('[data-sin-grupo]:not([hidden]), [data-con-grupo]:not([hidden])');
    comprueba(await pg.isVisible('[data-sin-grupo]') && await pg.isHidden('[data-con-grupo]') && /Este grupo lo da otra persona/.test(await pg.textContent('[data-sin-grupo-texto]'))
      && !(await pg.$$eval('main a[href*="APD-G-2026-003"]', (l) => l.length)), t(`E1-01: «${pagina}.html?folio=» de un grupo de otro instructor dice «Este grupo lo da otra persona» y no lo abre ni lo ofrece`));
  }
  comprueba(errores.length === 0, t(`sin errores en la consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
  await c.close();
  // B5-03 (auditoría 2026-10-19): si el banco del examen no carga, un código válido no se da por inexistente
  ({ c, pg, errores } = await contexto());
  await pg.goto(BASE + 'aplicar.html?folio=APD-G-2026-003');
  const presente = pg.locator('[data-accion="presente"]', { hasText: /^Presente$/ }).first();
  const insB5 = await presente.getAttribute('data-ins');
  await presente.click();
  await pg.waitForSelector(`tr[data-ins="${insB5}"] .examen-codigo`);
  const codigoB5 = (await pg.textContent(`tr[data-ins="${insB5}"] .examen-codigo`)).trim();
  await c.route('**/datos/examen-ficticio.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'global.APD_EXAMEN_BANCO = {' }));
  const exB5 = await c.newPage();
  await exB5.goto(BASE + 'examen.html');
  await exB5.fill('#codigo', codigoB5);
  await exB5.click('#entrar [data-accion="enviar"]');
  await exB5.waitForSelector('#entrar [data-estado-envio]:not([hidden])');
  const juntoB5 = await exB5.evaluate(() => document.querySelector('#codigo').closest('[data-campo]').innerText);
  comprueba(!/no existe/.test(juntoB5) && /No se pudo abrir el examen\. Avisa a quien aplica el examen\./.test(await exB5.textContent('#entrar [data-estado-envio]')),
    t('B5-03: sin banco del examen, el código válido no se da por inexistente: «No se pudo abrir el examen. Avisa a quien aplica el examen.»'));
  comprueba(errores.length === 0, t(`sin errores en la consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
  await c.close();
  // B5-04 (auditoría 2026-10-19): un registro null en los datos no tumba las pantallas de grupos
  ({ c, pg, errores } = await contexto());
  await conRuta(pg, (j) => { j.grupo.push(null); j.inscripcion.push(null); });
  const cargaron = [];
  for (const [pagina, sel] of [['grupos.html?curso=poda-nueva', '[data-programados] tr[data-grupo]'], ['grupos.html?curso=poda-nueva&paso=2', '.arm-semana-elegir'], ['aplicar.html?folio=APD-G-2026-003', '[data-con-grupo]:not([hidden])'], ['asistencia.html?folio=APD-G-2026-003', '.asistencia-fila']]) {
    await pg.goto(BASE + pagina);
    // attached: en escritorio los grupos programados van en su pestaña (acomodo de escritorio, parte B, 25/10/2026)
    cargaron.push(await pg.waitForSelector(sel, { timeout: 8000, state: 'attached' }).then(() => true, () => false) && !/No se pud/.test(await pg.textContent('main')));
  }
  comprueba(cargaron.every(Boolean), t(`B5-04: con un grupo y una inscripción null en los datos, Grupos (lista y paso 2), Aplicar y Asistencia cargan (${cargaron.join(', ')})`));
  sinErrores(errores, 'B5-04');
  await c.close();
  // B5-01 (ya corregido en 0.58, F3 B2): sin las tablas de grupos, «Grupos» no deja el paso a paso a medias ni lo envía
  ({ c, pg, errores } = await contexto());
  await conRuta(pg, (j) => { delete j.grupo; delete j.inscripcion; });
  await pg.goto(BASE + 'grupos.html?curso=poda-nueva&paso=2');
  await pg.waitForFunction(() => /No se pudieron cargar/.test(document.querySelector('[data-bajada]').textContent));
  await pg.keyboard.press('Enter');
  await pg.waitForTimeout(300);
  comprueba(await pg.isHidden('#armar') && !(await pg.$$eval('[data-armar], [data-accion="siguiente"]', (l) => l.filter((b) => b.offsetParent).length)) && /grupos\.html\?curso=poda-nueva&paso=2$/.test(pg.url())
    && !(await pg.evaluate(() => localStorage.getItem('apd.personal.grupos'))), t('B5-01: sin datos de grupos, «Grupos» oculta el paso a paso y sus botones, y no envía nada'));
  comprueba(errores.length === 0, t(`sin errores en la consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
  await c.close();

  /* ── F4 · datos, material y menú de pruebas ── */
  ({ c, pg, errores } = await contexto());
  await pg.goto(BASE + 'index.html');
  // M5 · un examen guardado con el banco anterior se ignora; uno del banco vigente sí llega
  const ins003 = datos.inscripcion.find((i) => i.activa && i.grupo_id === datos.grupo.find((g) => g.folio === 'APD-G-2026-003').id);
  const m5 = await pg.evaluate(async (ins) => {
    const ahora = new Date().toISOString();
    localStorage.setItem('apd.examen.lista', JSON.stringify({ [ins]: { presente: true, en: ahora, por: 'instructor.ficticio' } }));
    const reg = (preguntas) => ({ codigo: 'KKKK-KKKK', inscripcion_id: ins, preguntas, respuestas: {}, orden_opciones: {}, generado_en: ahora, iniciado_en: ahora, terminado_en: ahora, calificacion: 9.5 });
    localStorage.setItem('apd.examen.c.KKKK-KKKK', JSON.stringify(reg(['F11', 'F12', 'F13'])));
    const viejo = (await APD.cargar()).examen.some((x) => x.inscripcion_id === ins);
    localStorage.setItem('apd.examen.c.KKKK-KKKK', JSON.stringify(reg(['F01', 'F02', 'F03'])));
    const vigente = (await APD.cargar()).examen.some((x) => x.inscripcion_id === ins);
    localStorage.removeItem('apd.examen.c.KKKK-KKKK');
    localStorage.removeItem('apd.examen.lista');
    return { viejo, vigente };
  }, ins003.id);
  comprueba(!m5.viejo && m5.vigente, t(`F4 M5: un examen del banco anterior no cuenta como calificación registrada; uno del vigente sí (${JSON.stringify(m5)})`));
  // B7 · un material sin páginas ni nombre de archivo no se publica
  const b7 = await pg.evaluate(async () => {
    await APD_ARCHIVOS_PRUEBA.guardaMaterial({ id: 'prueba-viejo', clave: 'material_viejo', titulo: 'Material viejo', publicado: true, blob: new Blob(['%PDF-1.4\n%%EOF\n'], { type: 'application/pdf' }) });
    return (await APD.cargar()).material_estudio.some((m) => m.clave === 'material_viejo');
  });
  comprueba(!b7, t('F4 B7: un material guardado sin páginas ni nombre de archivo no se muestra («undefined páginas»)'));
  // M7 · el acuse de la solicitud: el día simulado, en 24 horas
  const m7 = await pg.evaluate((corte) => new Date(APD_ARCHIVOS_PRUEBA.alCorte({ fecha_corte: corte }, new Date().toISOString())).toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' }), datos.fecha_corte);
  comprueba(m7 === datos.fecha_corte, t(`F4 M7: la fecha del acuse se lleva al día simulado (${m7})`));
  comprueba(errores.length === 0, t(`sin errores en la consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
  await c.close();

  ({ c, pg, errores } = await contexto());
  await pg.goto(BASE + 'material-personal.html');
  await pg.waitForSelector('[data-filas] tr');
  // A7 y B6 · un PDF de 26 MB se acepta (el total es el del parámetro, 30 MB); uno de 30 MB + 1 dice que pasa del máximo
  await pg.click('[data-agregar]');
  await pg.setInputFiles('[data-campo="archivo"] input[type="file"]', pdfDe(26 * 1048576, 'pesa-26mb.pdf'));
  comprueba(await pg.waitForSelector('[data-campo="archivo"] .lista-arch li[data-estado="listo"]', { timeout: 20000 }).then(() => true, () => false),
    t('F4 A7: un PDF de 26 MB se acepta en el material (el total del campo es de 30 MB)'));
  await pg.click('[data-campo="archivo"] .arch-quitar');
  await pg.setInputFiles('[data-campo="archivo"] input[type="file"]', pdfDe(31457281, 'pesa-30mb-mas-1.pdf'));
  await pg.waitForSelector('[data-campo="archivo"] [data-rechazos] .arch-rechazo');
  comprueba(/pasa del máximo de 30 MB/.test(await pg.textContent('[data-campo="archivo"] [data-rechazos]')), t('F4 B6: 30 MB + 1 byte «pasa del máximo de 30 MB»'));
  await pg.click('[data-cancelar]');
  // B4 y B5 · «Qué estudiar»: un apartado repetido y una página de cinco cifras
  const norma = 'tr[data-clave-material="norma_poda"]';
  for (const [temas, re, que] of [['3 - Uno\n3 - Uno', /repite/, 'B4: un apartado repetido se avisa'], ['12345 - Lejos', /cita la página 12345/, 'B5: «12345 - Lejos» dice la página que no existe']]) {
    await pg.click(`${norma} [data-accion-material="editar"]`);
    await pg.fill('#temas', temas);
    await pg.click('[data-guardar]');
    const ok = await pg.waitForFunction((r) => new RegExp(r).test(document.querySelector('[data-campo="temas"]').textContent), re.source, { timeout: 6000 }).then(() => true, () => false);
    comprueba(ok, t(`F4 ${que}`));
    await pg.click('[data-cancelar]');
  }
  // M4 · reemplazar el archivo por uno con menos páginas que los apartados se rechaza
  await pg.click(`${norma} [data-accion-material="reemplazar"]`);
  await pg.setInputFiles('[data-campo="archivo"] input[type="file"]', PDF_UNA_HOJA);
  await pg.waitForSelector('[data-campo="archivo"] .lista-arch li[data-estado="listo"]');
  await pg.click('[data-guardar]');
  comprueba(await pg.waitForFunction(() => /no le caben los apartados/.test(document.querySelector('[data-campo="archivo"]').textContent), null, { timeout: 15000 }).then(() => true, () => false),
    t('F4 M4: un archivo nuevo de 1 página no se acepta si los apartados citan páginas que ya no tendría'));
  sinErrores(errores, 'F4 material');
  await c.close();

  // B1 y B2 · el menú de pruebas dice el caso elegido
  ({ c, pg, errores } = await contexto());
  await pg.goto(BASE + 'index.html');
  await pg.click('.menu-pruebas-boton');
  await pg.waitForSelector('dialog.menu-pruebas[open]');
  await Promise.all([pg.waitForNavigation(), entraComoCaso(pg, 'no-renovable')]);
  await pg.click('.menu-pruebas-boton');
  await pg.waitForSelector('dialog.menu-pruebas[open]');
  comprueba(/Caso: Vencida hace más de un año/.test(await pg.textContent('dialog.menu-pruebas')), t('F4 B1: el menú dice el caso elegido, aunque otro caso use a la misma persona'));
  const kobo = await pg.evaluate(async () => { const d = await APD.cargar(); const c = APD_CASOS_PRUEBA.lista(d).flatMap((g) => g.casos).find((x) => x.clave === 'kobo-vigente'); return c && c.persona.id; });
  await pg.evaluate(() => localStorage.removeItem('apd.sesion'));
  await pg.goto(BASE + `cuenta.html?migrada=${encodeURIComponent(kobo)}`);
  await pg.waitForSelector('#curp');
  await pg.click('.menu-pruebas-boton');
  await pg.waitForSelector('dialog.menu-pruebas[open]');
  comprueba(/Caso: Con su poda vigente/.test(await pg.textContent('dialog.menu-pruebas')), t('F4 B2: en «Crea tu cuenta» del registro anterior, el menú dice el caso'));
  sinErrores(errores, 'F4 menú');
  await c.close();
}

/* ── Auditoría «intentar romperlo», bloque 2: dos pestañas, dos personas a la vez y doble clic ──
   Dos páginas del mismo contexto de Playwright son dos pestañas del mismo navegador (comparten localStorage, IndexedDB y
   el canal apd-prueba). Una comprobación por hallazgo (F1 1 a 4, F2 A2 a A5 y M1, F3 A1, M1, M2, M6 y B10, y el doble
   clic de los botones propios); cada una falla con el código anterior. Cada parte, en su propio navegador limpio. */
async function romperDos(navegador) {
  const t = (m) => `[romper 2] ${m}`;
  const contexto = async (ancho = 1280, alto = 900) => {
    const c = await navegador.newContext({ viewport: { width: ancho, height: alto } });
    // Una violación de la política de contenido cuenta como error de consola (B7-01)
    await c.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP: ${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`)));
    const errores = [];
    const pagina = async (url) => {
      const pg = await c.newPage();
      pg.on('pageerror', (e) => errores.push(`${pg.url()} · ${e.message}`));
      pg.on('console', (m) => { if (m.type() === 'error') errores.push(`${pg.url()} · ${m.text()}`); });
      if (url) await pg.goto(BASE + url);
      return pg;
    };
    return { c, pagina, errores };
  };
  const sinErrores = (errores, que) => comprueba(errores.length === 0, t(`${que}: sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));
  const sesion = (pg, id) => pg.evaluate((x) => (x ? localStorage.setItem('apd.sesion', JSON.stringify({ id: x })) : localStorage.removeItem('apd.sesion')), id);
  const libres = datos.solicitante.filter((p) => p.estado === 'activa' && !datos.acreditacion.some((a) => a.solicitante_id === p.id)
    && !datos.solicitud.some((s) => s.solicitante_id === p.id && !FINALES.includes(s.estado)));
  const aviso = async (pg, sel = '[data-estado-envio]') => (await pg.isVisible(sel) ? (await pg.textContent(sel)).replace(/\s+/g, ' ').trim() : '');
  // Una solicitud nueva de poda llevada hasta la revisión (paso final), sin enviarla
  const hastaRevision = async (pg) => {
    await pg.goto(BASE + 'solicitud.html');
    await aPerfil(pg);
    await pg.selectOption('#nivel_estudios', 'licenciatura');
    await pg.fill('#carrera', 'Biología');
    await pg.keyboard.press('Escape');
    // En poda no se pregunta la situación de la licenciatura (sesión de trabajo del 23/10/2026)
    if (await pg.isVisible('[data-campo="estatus_estudios"]')) await pg.check('input[name="estatus_estudios"][value="titulado"]', { force: true });
    await siguiente(pg);
    await pg.waitForSelector(`${pasoVisible} [data-campo^="doc_"]`);
    await cargaObligatorios(pg);
    await siguiente(pg);
    await marcaCasillas(pg);
  };
  /* Cada parte, aparte: si una se detiene (con el código anterior, por ejemplo), se cuenta como fallida y siguen las demás */
  const parte = async (nombre, fn) => {
    const cx = await contexto();
    try { await fn(cx); } catch (e) { mal(t(`${nombre}: se detuvo: ${e.message.split('\n')[0]}`)); }
    sinErrores(cx.errores, nombre);
    await cx.c.close();
  };
  const envia = async (pg) => {
    await pg.click('[data-accion="enviar"]');
    await pg.waitForSelector('[data-acuse]:not([hidden]), [data-estado-envio]:not([hidden])', { timeout: 8000 }).catch(() => null);
    // El núcleo pinta primero su aviso genérico y la página lo cambia por el rechazo que dio la regla: se espera ése
    await pg.waitForFunction(() => !/^No se pudo enviar\. Lo que capturaste/.test(((document.querySelector('[data-estado-envio]') || {}).textContent || '').trim()), null, { timeout: 3000 }).catch(() => null);
    return { acuse: await pg.isVisible('[data-acuse]:not([hidden])'), aviso: await aviso(pg) };
  };

  /* ── F1 1 · la sesión cambió en otra pestaña (solicitud y «Mi perfil») ── */
  const [A, B, C3] = libres;
  await parte('F1 1 solicitud', async ({ pagina }) => {
    const p1 = await pagina('index.html');
    await sesion(p1, A.id);
    await hastaRevision(p1);
    const p2 = await pagina('index.html');
    await sesion(p2, B.id);
    const r = await envia(p1);
    const deAyB = await p1.evaluate(([a, b]) => APD.cargar().then((d) => d.solicitud.filter((s) => s.de_prueba && [a, b].includes(s.solicitante_id)).length), [A.id, B.id]);
    comprueba(!r.acuse && /Tu sesión cambió en otra pestaña/.test(r.aviso) && await p1.locator('[data-estado-envio] a[href^="entrar.html?volver="]').count() === 1 && deAyB === 0,
      t(`F1 1: con la sesión cambiada en otra pestaña la solicitud no se envía a nombre de otra persona («${r.aviso.slice(0, 90)}», ${deAyB} enviadas)`));
  });
  // F1 2 · sin sesión: tampoco se envía ni se crea una solicitud sin persona
  await parte('F1 2', async ({ pagina }) => {
    const p1 = await pagina('index.html');
    await sesion(p1, A.id);
    await hastaRevision(p1);
    const p2 = await pagina('index.html');
    await sesion(p2, null);
    const r = await envia(p1);
    const sinPersona = await p1.evaluate(() => APD.cargar().then((d) => d.solicitud.filter((s) => s.de_prueba).length));
    // B6-01 (auditoría 2026-10-20): sin sesión dice que terminó y que lo capturado sigue; «otra pestaña», sólo con otra cuenta
    comprueba(!r.acuse && /Tu sesión terminó\. No se envió nada, pero lo que capturaste sigue en este dispositivo/.test(r.aviso) && !/otra pestaña|No se guardó nada/.test(r.aviso) && sinPersona === 0,
      t(`F1 2 y B6-01: sin sesión no se envía la solicitud y el aviso dice que la sesión terminó («${r.aviso.slice(0, 110)}», ${sinPersona} creadas)`));
    // Lo que dice es cierto: por su enlace se vuelve a entrar y la solicitud ofrece recuperar lo capturado
    const entrar = await p1.getAttribute('[data-estado-envio] a[href^="entrar.html?volver="]', 'href');
    await p1.goto(BASE + entrar);
    await sesion(p1, A.id);
    await p1.goto(BASE + decodeURIComponent(entrar.split('volver=')[1]));
    const franja = await p1.waitForSelector('[data-franja-borrador]:not([hidden])', { timeout: 8000 }).then(() => true, () => false);
    comprueba(franja, t('B6-01: al volver a entrar por el enlace del aviso, la solicitud ofrece recuperar lo capturado'));
  });
  // «Mi perfil»: A edita su contacto, B entra en otra pestaña, A guarda → no se guarda en ninguna de las dos cuentas
  await parte('F1 1 Mi perfil', async ({ pagina }) => {
    const p1 = await pagina('index.html');
    const p2 = await pagina('index.html');
    await sesion(p2, A.id);
    await p1.goto(BASE + 'datos.html');
    await p1.waitForSelector('[data-editar="contacto"]');
    await p1.click('[data-editar="contacto"]');
    await p1.waitForSelector('#form-contacto:not([hidden])');
    await p1.fill('#form-contacto #telefono', '5512340000');
    await sesion(p2, B.id);
    await p1.click('#form-contacto [data-accion="enviar"]');
    await p1.waitForSelector('#form-contacto [data-estado-envio]:not([hidden]), [data-guardado="contacto"]:not([hidden])', { timeout: 8000 }).catch(() => null);
    const perfil = await aviso(p1, '#form-contacto [data-estado-envio]');
    const perfiles = await p1.evaluate(() => JSON.parse(localStorage.getItem('apd.perfiles') || '{}'));
    comprueba(/Tu sesión cambió en otra pestaña/.test(perfil) && !perfiles[A.id] && !perfiles[B.id] && await p1.isHidden('[data-guardado="contacto"]'),
      t(`F1 1: «Mi perfil» no se guarda en la cuenta de quien entró en otra pestaña («${perfil.slice(0, 80)}»)`));
  });

  /* ── F1 3 · la misma persona, dos pestañas, la misma acreditación ── */
  await parte('F1 3', async ({ pagina }) => {
    const p1 = await pagina('index.html');
    await sesion(p1, C3.id);
    await hastaRevision(p1);
    const p2 = await pagina();
    await hastaRevision(p2);
    const r1 = await envia(p1);
    const r2 = await envia(p2);
    const activas = await p1.evaluate((id) => APD.cargar().then((d) => d.solicitud.filter((s) => s.solicitante_id === id && s.tipo_acreditacion === 'poda' && !APD.FINALES.includes(s.estado)).length), C3.id);
    comprueba(r1.acuse && !r2.acuse && /trámite en curso/.test(r2.aviso) && activas === 1, t(`F1 3: la segunda pestaña no crea otra solicitud activa del mismo tipo («${r2.aviso.slice(0, 90)}», ${activas} activa)`));
    // La mezcla aplica la misma regla de la base (una activa por persona y tipo; folio único): un envío nuevo guardado
    // directo, y otro con el folio de una solicitud ficticia, no se aplican
    const mez = await p1.evaluate(async ([id, F]) => {
      const A = APD_ARCHIVOS_PRUEBA;
      const d0 = await APD.cargar();
      const p = d0.solicitante.find((x) => x.id === id);
      const ahora = new Date().toISOString();
      await A.guardaEnvio({ folio: 'APD-S-2026-09999', existente: false, tipo_acreditacion: 'poda', modalidad: 'nueva', enviada_en: ahora, estado_desde: ahora, nivel_estudios: 'preparatoria', persona: Object.assign({}, p) }, []);
      const ficticia = d0.solicitud.find((x) => x.folio === F);
      await A.guardaEnvio({ folio: F, existente: false, tipo_acreditacion: 'poda', modalidad: 'nueva', enviada_en: ahora, estado_desde: ahora, nivel_estudios: 'preparatoria', persona: Object.assign({}, p) }, []);
      const d = await APD.cargar();
      return { otra: d.solicitud.some((x) => x.folio === 'APD-S-2026-09999'), igual: d.solicitud.find((x) => x.folio === F).estado === ficticia.estado };
    }, [C3.id, datos.solicitud.find((x) => x.estado === 'lista_para_curso').folio]);
    comprueba(!mez.otra && mez.igual, t(`F1 3: la mezcla no aplica una segunda solicitud activa ni un envío nuevo con el folio de otra (${JSON.stringify(mez)})`));
  });

  /* ── F1 4 · una pestaña vieja de «Corregir y reenviar» no deshace una validación ── */
  const obsPoda = datos.solicitud.find((x) => x.estado === 'con_observaciones' && x.tipo_acreditacion === 'poda');
  await parte('F1 4', async ({ pagina }) => {
    const p1 = await pagina('index.html');
    await sesion(p1, obsPoda.solicitante_id);
    const vieja = await pagina(`solicitud.html?folio=${obsPoda.folio}`);
    await vieja.waitForSelector(`${pasoVisible}`);
    await vieja.waitForFunction(() => /_/.test(document.getElementById('tramite').value));
    // La persona reenvía desde otra pestaña y el personal la valida (como lo guardan solicitud.html y revisar.html)
    await p1.evaluate(async ([F, docs]) => {
      const ahora = new Date().toISOString();
      await APD_ARCHIVOS_PRUEBA.guardaEnvio({ folio: F, existente: true, estado_desde: ahora }, []);
      const datosRev = { cita_fecha: '2026-12-17', cita_hora: '10:00' };
      for (const k of docs) datosRev[`decision_${k}`] = 'aceptado';
      // La revisión, después del reenvío y antes de lo que haga la pestaña vieja (los eventos se aplican en su orden)
      await new Promise((r) => setTimeout(r, 30));
      localStorage.setItem('apd.personal.revisiones', JSON.stringify({ [F]: [{ resultado: 'validada', texto: 'Validada', datos: datosRev, revisor: 'revision.prueba', en: new Date().toISOString() }] }));
      await new Promise((r) => setTimeout(r, 30));
    }, [obsPoda.folio, datos.documento.filter((x) => x.solicitud_id === obsPoda.id && x.vigente).map((x) => x.requisito)]);
    const antes4 = await p1.evaluate((F) => APD.cargar().then((d) => d.solicitud.find((x) => x.folio === F).estado), obsPoda.folio);
    const r4 = await vieja.evaluate(() => new Promise((ok) => {
      window.FORMKIT_OPCIONES.enviar({ datos: { nivel_estudios: 'licenciatura', carrera: 'Biología', estatus_estudios: 'titulado' }, archivos: [] }, { signal: new AbortController().signal })
        .then((x) => ok({ hecho: x && x.folio }), (e) => ok({ codigo: e && (e.codigo || e.message), texto: e && e.texto }));
    }));
    const despues4 = await p1.evaluate((F) => APD.cargar().then((d) => d.solicitud.find((x) => x.folio === F).estado), obsPoda.folio);
    comprueba(antes4 === 'validada_en_linea' && r4.codigo === 'transicion_invalida' && despues4 === 'validada_en_linea',
      t(`F1 4: la pestaña vieja no reenvía una solicitud ya validada (${antes4} → ${despues4}; ${r4.codigo || 'enviada'})`));
    // Y la mezcla, como la base: un reenvío guardado directo sobre una solicitud validada no la regresa a revisión
    const m4 = await p1.evaluate(async (F) => {
      await APD_ARCHIVOS_PRUEBA.guardaEnvio({ folio: F, existente: true, estado_desde: new Date().toISOString() }, []);
      return (await APD.cargar()).solicitud.find((x) => x.folio === F).estado;
    }, obsPoda.folio);
    comprueba(m4 === 'validada_en_linea', t(`F1 4: la mezcla no aplica un reenvío de una solicitud validada (transicion_invalida; ${m4})`));
  });

  /* ── F2 A2 y M1 · dos pestañas de la misma revisión ── */
  const podaEnviada = enviadas.find((x) => x.tipo_acreditacion === 'poda' && !datos.revision.some((rv) => rv.solicitud_id === x.id));
  const docsDe = (pg) => docsRevision(pg); // por pasos: un paso por documento
  const abreRevision = async (pg) => { await pg.goto(BASE + `revisar.html?folio=${podaEnviada.folio}`); await pg.waitForSelector('#formulario:not([hidden])'); };
  const valida = async (pg) => {
    await aceptaTodos(pg);
    await pg.waitForSelector('#cita_fecha', { state: 'visible' });
    await pg.fill('#cita_fecha', dma(await pg.getAttribute('[data-campo="cita_fecha"]', 'data-min')));
    await pg.check('input[name="cita_hora"][value="10:00"]');
  };
  const observa = async (pg) => {
    const [k, ...resto] = await docsDe(pg);
    await decideDoc(pg, k, 'con_observacion', 'El documento no se lee bien: cárgalo otra vez, completo.');
    for (const x of resto) await decideDoc(pg, x, 'aceptado');
    return k;
  };
  const registraRev = async (pg) => {
    await pulsaEnviar(pg);
    await pg.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden]) .resultado, [data-hecho]:not(.pasos-btn):not(:empty), [data-estado-envio]:not([hidden])', { timeout: 8000 }).catch(() => null);
    return { hecho: await pg.isHidden('#formulario'), aviso: await aviso(pg) };
  };
  // A2 · A observa; la persona reenvía con un documento nuevo; B (abierta antes) valida
  await parte('F2 A2', async ({ pagina }) => {
    const ra = await pagina();
    const rb = await pagina();
    await abreRevision(ra);
    await abreRevision(rb);
    const k2 = await observa(ra);
    await registraRev(ra);
    await ra.evaluate(([F, k]) => APD_ARCHIVOS_PRUEBA.guardaEnvio({ folio: F, existente: true, estado_desde: new Date().toISOString() },
      [{ requisito: k, blob: new Blob(['%PDF-1.4\n%%EOF\n'], { type: 'application/pdf' }), nombre: 'nuevo.pdf', tipo: 'application/pdf', size: 16 }]), [podaEnviada.folio, k2]);
    await valida(rb);
    const a2 = await registraRev(rb);
    const s2 = await ra.evaluate(([F, k]) => APD.cargar().then((d) => { const s = d.solicitud.find((x) => x.folio === F); return { estado: s.estado, doc: d.documento.find((x) => x.solicitud_id === s.id && x.vigente && x.requisito === k).estado }; }), [podaEnviada.folio, k2]);
    comprueba(!a2.hecho && /cambió desde que la abrió/.test(a2.aviso) && s2.estado === 'enviada' && s2.doc === 'pendiente',
      t(`F2 A2: la pestaña vieja no valida la 2.ª vuelta con un documento que nadie abrió («${a2.aviso.slice(0, 80)}», ${JSON.stringify(s2)})`));
  });
  // M1 · A valida; B (abierta antes) observa: no anuncia un resultado que no ocurrió y la bandeja dice el que sí
  await parte('F2 M1', async ({ pagina }) => {
    const ma = await pagina();
    const mb = await pagina();
    await abreRevision(ma);
    await abreRevision(mb);
    await valida(ma);
    await registraRev(ma);
    await observa(mb);
    const m1 = await registraRev(mb);
    const bandeja = await pagina('revision.html');
    // La que se aplicó es la validación, no lo último que se guardó (antes se veía en «Revisadas en esta prueba», quitada el 19/12/2026)
    const aplicada = await bandeja.evaluate(() => APD.cargar().then((d) => Object.values(APD_PERSONAL.revisiones(d)).map((r) => r.resultado)));
    comprueba(!m1.hecho && /Ya se registró otra revisión/.test(m1.aviso) && aplicada.includes('validada') && !aplicada.includes('con_observaciones'),
      t(`F2 M1: la pestaña cuya revisión no se aplica lo dice y queda aplicada la validación («${m1.aviso.slice(0, 70)}»)`));
  });

  /* ── F2 A3, A4 y A5 · cotejo en dos pestañas ── */
  const [c42, c43] = ['APD-S-2026-00042', 'APD-S-2026-00043'].map((f) => datos.solicitud.find((x) => x.folio === f));
  const uuid = () => crypto.randomUUID().toUpperCase();
  const registraCita = async (pg) => {
    await pulsaEnviar(pg);
    await pg.waitForSelector('#formulario[hidden], [data-estado-envio]:not([hidden]), .resumen-errores', { timeout: 8000 }).catch(() => null);
    return { hecho: await pg.isHidden('#formulario'), aviso: await aviso(pg), texto: (await pg.textContent('[data-hecho]:not(.pasos-btn)')) || '' };
  };
  // Desde el bloque 3 de facturación (D5, 13/12/2026) el cotejo termina sin factura; Facturación la carga después
  const terminaCotejo = async (pg) => {
    await cotejoHastaPago(pg);
    return registraCita(pg);
  };
  const cargaEnFactura = async (pg, F, folioFiscal) => {
    await pg.goto(BASE + `factura.html?folio=${F}`);
    await pg.waitForSelector('#factura:not([hidden])');
    await pg.setInputFiles('[data-campo="factura_pago"] [data-archivos] > input[type="file"]', PDF);
    await pg.waitForSelector('[data-campo="factura_pago"] .lista-arch li[data-estado="listo"]');
    await cargaFactura(pg, { folio: folioFiscal });
    await pg.click('#factura [data-accion="enviar"]');
    await pg.waitForFunction(() => document.getElementById('factura').hidden || /\S/.test((document.querySelector('[data-campo="factura_xml"] .err') || {}).textContent || '')
      || !document.querySelector('#factura [data-estado-envio]').hidden, null, { timeout: 8000 }).catch(() => null);
    return { hecho: await pg.isHidden('#factura'), err: (await pg.textContent('[data-campo="factura_xml"] .err').catch(() => '')) || '' };
  };
  // La factura guardada directo, sin la pantalla (como la API): lo leído de un XML ficticio a público en general
  const facturaDirecta = (pg, F, ff) => pg.evaluate(async ([f, folioFiscal]) => {
    APD_PERSONAL.guardaFactura(f, { en: new Date().toISOString(), por: 'facturacion.prueba', xml_nombre: 'factura.xml',
      datos: { folio_fiscal: folioFiscal, rfc_emisor: 'EKU9003173C9', rfc_receptor: 'XAXX010101000', nombre_receptor: 'PUBLICO EN GENERAL', total: 99999, metodo_pago: 'PUE', fecha: '2026-12-09T10:30:00' } });
    const d = await APD.cargar();
    return Boolean(d.solicitud.find((x) => x.folio === f).factura_id);
  }, [F, ff]);
  const estadoDe = (pg, F) => pg.evaluate((f) => APD.cargar().then((d) => {
    const s = d.solicitud.find((x) => x.folio === f);
    const citas = d.cita.filter((x) => x.solicitud_id === s.id).map((x) => `${x.programada_en.slice(0, 10)}:${x.resultado}`);
    return { estado: s.estado, inasistencias: s.inasistencias || 0, citas, expediente: (d.solicitante.find((p) => p.id === s.solicitante_id) || {}).numero_expediente || null };
  }), F);
  // C1 · A: no se presentó, cita nueva el 22/10; B (abierta antes): terminar el cotejo
  await parte('F2 A3 C1', async ({ pagina }) => {
    const ca = await pagina();
    const cb = await pagina();
    await abreCotejo(ca, c43.folio);
    await abreCotejo(cb, c43.folio);
    await ca.click('[data-no-se-presento]');
    await alPaso(ca, 'Resultado');
    await ca.fill('#cita_fecha', '17/12/2026');
    await ca.check('input[name="cita_hora"][value="09:30"]');
    await registraCita(ca);
    const c1 = await terminaCotejo(cb);
    const e1 = await estadoDe(ca, c43.folio);
    comprueba(!c1.hecho && /Esta cita ya se registró/.test(c1.aviso) && e1.estado === 'validada_en_linea' && e1.citas.includes('2026-12-17:pendiente'),
      t(`F2 A3: el cotejo de la pestaña vieja no se aplica a la cita nueva que dio la otra («${c1.aviso.slice(0, 60)}», ${JSON.stringify(e1)})`));
  });
  // C2 · A: un documento no coincide, en pausa; B (abierta antes): no se presentó
  await parte('F2 A3 C2', async ({ pagina }) => {
    const ca = await pagina();
    const cb = await pagina();
    await abreCotejo(ca, c43.folio);
    await abreCotejo(cb, c43.folio);
    await marcar(ca, 'input[name="identidad"][value="misma"]');
    const [kNo, ...kSi] = await ca.$$eval('#formulario [data-doc]', (a) => a.map((x) => x.dataset.doc));
    // En el orden de los pasos: no se salta a un paso adelante con uno pendiente
    await coteja(ca, kNo, 'no');
    await ca.fill(`#diferencia_${kNo}`, 'Trae una versión distinta de la que cargó.');
    for (const k of kSi) await coteja(ca, k, 'si');
    await alPaso(ca, 'Resultado');
    await marcar(ca, 'input[name="hoy_documento"][value="si"]');
    await registraCita(ca);
    await cb.click('[data-no-se-presento]');
    await alPaso(cb, 'Resultado');
    await cb.fill('#cita_fecha', '18/12/2026');
    await cb.check('input[name="cita_hora"][value="09:30"]');
    const c2 = await registraCita(cb);
    const e2 = await estadoDe(ca, c43.folio);
    comprueba(!c2.hecho && /Esta cita ya se registró/.test(c2.aviso) && e2.inasistencias === 0 && e2.citas.includes('2026-12-16:en_pausa') && !e2.citas.some((x) => x.startsWith('2026-12-18')),
      t(`F2 A3: una cita en pausa no pasa a «no se presentó» desde otra pestaña (${JSON.stringify(e2)})`));
  });
  // A4 · dos ventanillas terminan a la vez el cotejo de dos personas sin expediente: números distintos
  await parte('F2 A4', async ({ pagina }) => {
    const ca = await pagina();
    const cb = await pagina();
    await abreCotejo(ca, c42.folio);
    await abreCotejo(cb, c43.folio);
    const h42 = await terminaCotejo(ca);
    const h43 = await terminaCotejo(cb);
    const [x42, x43] = [await estadoDe(ca, c42.folio), await estadoDe(ca, c43.folio)];
    comprueba(h42.hecho && h43.hecho && x42.expediente && x43.expediente && x42.expediente !== x43.expediente && h43.texto.includes(x43.expediente) && h42.texto.includes(x42.expediente),
      t(`F2 A4: dos cotejos a la vez dan expedientes distintos y cada pantalla dice el suyo (${x42.expediente}, ${x43.expediente})`));
  });
  // A5 · un folio fiscal ya registrado en otra solicitud no se acepta: junto al campo. Desde el bloque 3 de facturación
  // (D5, 13/12/2026) la factura la carga Facturación después de la cita, en «Cargar la factura»
  await parte('F2 A5', async ({ pagina }) => {
    const ca = await pagina();
    await abreCotejo(ca, c42.folio);
    const t5 = await terminaCotejo(ca);
    comprueba(t5.hecho && (await estadoDe(ca, c42.folio)).estado === 'lista_para_curso', t('F2 A5: el cotejo termina sin la factura'));
    // La factura de otra persona que no es de gobierno (desde el bloque 2 de facturación, la de gobierno sí se comparte)
    const otraFactura = datos.factura.find((f) => datos.solicitud.some((x) => x.factura_id === f.id && !['dependencia_cdmx', 'alcaldia', 'dependencia_federal'].includes(x.adscripcion)));
    const repetido = otraFactura.folio_fiscal;
    const a5 = await cargaEnFactura(ca, c42.folio, repetido.toLowerCase());
    comprueba(!a5.hecho && /ya (está registrado en otro trámite|ampara a otra persona)/.test(a5.err),
      t(`F2 A5: el folio fiscal repetido se rechaza junto al campo («${a5.err.trim()}»)`));
    // Y la mezcla, como la base (folio_fiscal_repetido): una factura guardada directo con ese folio no se liga
    comprueba(!(await facturaDirecta(ca, c42.folio, repetido)), t('F2 A5: la mezcla no liga una factura con un folio fiscal repetido'));
    // Auditoría 2026-12-12, E2-01 y E2-05: tampoco el folio de una credencial repuesta; la reposición sigue repuesta
    const rRep = datos.reposicion.find((r) => r.estado === 'repuesta' && r.factura_id);
    const deReposicion = datos.factura.find((f) => f.id === rRep.factura_id).folio_fiscal;
    const r5 = await cargaEnFactura(ca, c42.folio, deReposicion.toLowerCase());
    comprueba(!r5.hecho && /ya está registrado/.test(r5.err), t(`E2-01: el folio de una credencial repuesta se rechaza en «Cargar la factura» («${r5.err.trim()}»)`));
    const ligada = await facturaDirecta(ca, c42.folio, deReposicion);
    const sigue = await ca.evaluate((id) => APD.cargar().then((d) => d.reposicion.find((r) => r.id === id).estado), rRep.id);
    comprueba(!ligada && sigue === 'repuesta', t(`E2-05: la mezcla no liga esa factura a la solicitud y la reposición sigue repuesta (${sigue})`));
  });

  /* ── F3 A1 y M6 · dos pestañas de «Grupos» (antes «Programar un curso») y doble clic en «Crear el grupo» ── */
  const eventosG = (pg) => pg.evaluate(() => JSON.parse(localStorage.getItem('apd.personal.grupos') || '[]'));
  const gruposPrueba = (pg) => pg.evaluate(() => APD.cargar().then((d) => d.grupo.filter((g) => g.de_prueba).map((g) => ({ folio: g.folio, inicio: g.fecha_inicio, instructor: g.instructor, hora: g.hora_entrada }))));
  await parte('F3 A1', async ({ pagina }) => {
    const pa = await pagina('grupos.html?curso=dictaminador-nueva&paso=4');
    // La segunda, otra semana: desde la sesión del 23/10 (P149) la del 26/10 ya queda con 2 grupos a la vez, y desde la
    // auditoría del 12/12/2026 (C4-01) la prueba también lo aplica a la del 02/11, que ocupa la primera
    const pb = await pagina('grupos.html?curso=dictaminador-nueva&semana=2027-01-04&mes=2027-01&paso=4');
    for (const pg of [pa, pb]) await listoGrupos(pg);
    await Promise.all([pa.waitForNavigation(), pa.click('[data-armar="crear"]')]);
    await pa.waitForSelector('[data-hecho]:not(.pasos-btn) .aviso');
    const deA = (await gruposPrueba(pa))[0];
    await pb.click('[data-armar="crear"]');
    await pb.waitForSelector('[data-hecho]:not(.pasos-btn) .aviso, [data-estado-envio]:not([hidden])');
    const gs = await gruposPrueba(pa);
    const aDespues = gs.find((g) => g.folio === deA.folio);
    // Desde el 17/12/2026 (combinado_con_lugares) la segunda ya no abre otro combinado del curso: el de la primera tiene
    // lugares. No se crea nada, se dice por qué con su folio y el de la primera queda igual
    const textoB = (await pb.textContent('[data-estado-envio]:not([hidden])').catch(() => '')) || '';
    comprueba(gs.length === 1 && JSON.stringify(aDespues) === JSON.stringify(deA) && /ya hay un grupo combinado de este curso con lugares/i.test(textoB) && textoB.includes(deA.folio),
      t(`F3 A1: la segunda pestaña de «Grupos» no sobrescribe el grupo de la primera ni crea uno vacío, y dice por qué (${gs.map((g) => g.folio).join("; ")} · «${textoB.slice(0, 160)}»)`));
    // La mezcla, como la base (grupo_folio_uk): un «crear» con el folio de otro grupo no se aplica, ni lo que lo acompaña
    const mA1 = await pa.evaluate(async () => {
      const en = new Date().toISOString();
      const l = JSON.parse(localStorage.getItem('apd.personal.grupos') || '[]');
      l.push({ tipo: 'crear', grupo_id: 'prueba-grupo:otro', folio: 'APD-G-2026-004', tipo_acreditacion: 'poda', modalidad: 'nueva', integracion: 'combinado', folios: [], por: 'x', en });
      l.push({ tipo: 'proponer', grupo_id: 'prueba-grupo:otro', fecha_inicio: '2027-02-01', hora_entrada: '09:00', instructor: 'instructor2.ficticio', por: 'x', en });
      localStorage.setItem('apd.personal.grupos', JSON.stringify(l));
      const d = await APD.cargar();
      return d.grupo.filter((g) => g.folio === 'APD-G-2026-004').map((g) => g.fecha_inicio);
  });
  comprueba(mA1.length === 1 && mA1[0] === null, t(`F3 A1: la mezcla ignora un «crear» con un folio que ya existe y sus eventos (${JSON.stringify(mA1)})`));
  });
  await parte('F3 M6', async ({ pagina }) => {
    const pd = await pagina('grupos.html?curso=dictaminador-nueva&paso=4');
    await listoGrupos(pd);
    // Desde los ajustes del equipo (25/10/2026) ya no hay «Crear sin confirmar»: «Crear el grupo» siempre lo deja por confirmar
    await Promise.all([pd.waitForNavigation(), pd.dblclick('[data-armar="crear"]')]);
    await pd.waitForSelector('[data-hecho]:not(.pasos-btn) .aviso');
    await pd.waitForTimeout(600);
    const crear = (await eventosG(pd)).filter((e) => e.tipo === 'crear').length;
    comprueba(crear === 1 && /por confirmar/.test(await pd.textContent('[data-hecho]:not(.pasos-btn)')), t(`F3 M6: doble clic en «Crear el grupo» crea un solo grupo, por confirmar (${crear} creaciones)`));
  });

  /* ── F3 M1 y B10 · agregar desde dos pestañas y doble clic en «Guardar» de «Agregar personas» (antes, «Completar») ── */
  await parte('F3 M1', async ({ pagina }) => {
    // Dos pestañas con la misma persona: una la agrega a APD-G-2026-004 y la otra intenta agregarla a APD-G-2026-005
    const ga = await pagina('grupos.html?grupo=APD-G-2026-004&paso=3');
    const gb = await pagina('grupos.html?grupo=APD-G-2026-005&paso=3');
    for (const pg of [ga, gb]) await listoGrupos(pg);
    const folioX = await ga.getAttribute('[data-personas] input.plan-casilla[value]', 'value');
    // Pantalla corta (16/12/2026): «Guardar» guarda desde la lista
    for (const pg of [ga, gb]) await soloA(pg, [folioX]);
    await Promise.all([ga.waitForNavigation(), ga.click('#paso-personas [data-accion="siguiente"]')]);
    await gb.click('#paso-personas [data-accion="siguiente"]');
    await gb.waitForSelector('#armar [data-estado-envio]:not([hidden])', { timeout: 8000 }).catch(() => null);
    const m1g = await aviso(gb, '#armar [data-estado-envio]');
    const en005 = await gb.evaluate(() => APD.cargar().then((d) => d.inscripcion.filter((i) => i.activa && i.grupo_id === d.grupo.find((g) => g.folio === 'APD-G-2026-005').id).length));
    comprueba(/No se agregó a nadie/.test(m1g) && /ya está en/.test(m1g) && /grupos\.html\?grupo=APD-G-2026-005/.test(gb.url()) && en005 === 1,
      t(`F3 M1: si la persona ya tiene grupo, no dice «Se agregó 1 persona»: dice quién no entró y por qué («${m1g.slice(0, 90)}»)`));
  });
  await parte('F3 B10', async ({ pagina }) => {
    const gc = await pagina('grupos.html?grupo=APD-G-2026-005&paso=3');
    await listoGrupos(gc);
    await Promise.all([gc.waitForNavigation(), gc.dblclick('#paso-personas [data-accion="siguiente"]')]);
    await gc.waitForSelector('[data-hecho]:not(.pasos-btn) .aviso');
    const agregar = (await eventosG(gc)).filter((e) => e.tipo === 'agregar').length;
    comprueba(agregar === 1, t(`F3 B10: doble clic en «Guardar» de «Agregar personas» guarda una sola vez (${agregar})`));
  });
  // Doble clic en «Guardar la asistencia» (botón propio): una sola captura
  await parte('asistencia doble clic', async ({ pagina }) => {
    const gc = await pagina();
    await gc.goto(BASE + 'asistencia.html?folio=APD-G-2026-003');
    await gc.waitForSelector('[data-todas]');
    await gc.click('[data-todas]');
    await Promise.all([gc.waitForNavigation(), gc.dblclick('[data-guardar]')]);
    const asis = (await eventosG(gc)).filter((e) => e.tipo === 'asistencia').length;
    comprueba(asis === 1, t(`doble clic en «Guardar la asistencia» guarda una sola vez (${asis})`));
  });

  /* ── F3 M2 · confirmar en una pestaña después de una baja en la otra ── */
  await parte('F3 M2', async ({ pagina }) => {
    const g0 = await pagina('grupos.html?curso=poda-nueva&paso=3');
    await g0.waitForSelector('[data-personas] input.plan-casilla[value]');
    const folioY = await g0.getAttribute('[data-personas] input.plan-casilla[value]', 'value');
    // Quien arma el grupo completa el grupo y le da su semana (un lunes: desde la sesión del 23/10 el curso de cinco días
    // empieza en lunes, P151); desde los ajustes del equipo (25/10/2026) lo confirma Capacitación en la ficha
    await g0.evaluate((f) => APD.cargar().then((d) => { const id = d.grupo.find((g) => g.folio === 'APD-G-2026-004').id;
      return APD_PERSONAL.guardaGrupo({ tipo: 'agregar', grupo_id: id, folios: [f], por: 'revision.prueba' })
        .then(() => APD_PERSONAL.guardaGrupo({ tipo: 'proponer', grupo_id: id, fecha_inicio: '2026-12-28', hora_entrada: '09:00', por: 'revision.prueba', perfil: 'revision_cotejo' })); }), folioY);
    const fa = await pagina('grupo.html?folio=APD-G-2026-004&perfil=capacitacion');
    const fb = await pagina('grupo.html?folio=APD-G-2026-004');
    await fa.waitForSelector('#confirmar:not([hidden])');
    await fb.waitForSelector('[data-filas] button');
    await fb.click('[data-filas] button:has-text("Dar de baja")');
    await fb.fill('#motivo-baja', 'Pidió cambiar de fecha por trabajo.');
    await Promise.all([fb.waitForNavigation(), fb.click('#baja [data-accion="enviar"]')]);
    await fa.selectOption('#instructor', 'instructor.ficticio');
    await fa.click('#confirmar [data-accion="enviar"]');
    await fa.waitForSelector('#confirmar [data-estado-envio]:not([hidden])', { timeout: 8000 }).catch(() => null);
    const m2 = await aviso(fa, '#confirmar [data-estado-envio]');
    const g004 = await fa.evaluate(() => APD.cargar().then((d) => d.grupo.find((g) => g.folio === 'APD-G-2026-004').estado));
    comprueba(/No se confirmó el grupo/.test(m2) && /4 personas y el mínimo es 5/.test(m2) && g004 === 'en_integracion' && /folio=APD-G-2026-004&perfil=capacitacion$/.test(fa.url()) && await fa.inputValue('#instructor') === 'instructor.ficticio',
      t(`F3 M2: no dice «Grupo confirmado» si no se confirmó; dice por qué y conserva lo elegido («${m2.slice(0, 90)}»)`));
  });
}

/* ───── Auditoría «intentar romperlo», bloque 3: guardados que fallan y registros dañados (F4 A1 a A6, A8, M1 a M3, B3) ─────
   El navegador hostil se simula con scripts de inicio (los del frente 4 de la auditoría): localStorage que lanza al leerse
   o en cada método, sin IndexedDB, cuota llena en IndexedDB o en localStorage. Cada comprobación falla con el código del
   bloque 2 (commit 2bd8fd9) y pasa con el del bloque 3. */
const HOSTIL = {
  lsLanza: `(() => { const e = () => { throw new DOMException('The operation is insecure.', 'SecurityError'); };
    Object.defineProperty(window, 'localStorage', { get: e, configurable: true }); })();`,
  lsMetodos: `(() => { const e = () => { throw new DOMException('denied', 'SecurityError'); };
    const falso = { getItem: e, setItem: e, removeItem: e, clear: e, key: e, get length() { e(); } };
    Object.defineProperty(window, 'localStorage', { get: () => falso, configurable: true }); })();`,
  idbNo: `(() => { try { delete window.indexedDB; } catch (e) {} Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true, writable: true }); })();`,
  cuotaIdb: `(() => { const q = () => new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    const put = IDBObjectStore.prototype.put; const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.put = function () { if (window.__cuota) throw q(); return put.apply(this, arguments); };
    IDBObjectStore.prototype.add = function () { if (window.__cuota) throw q(); return add.apply(this, arguments); };
    window.__cuota = true; })();`,
  // Toda escritura nueva en localStorage falla, salvo la sesión y las marcas de la prueba; __cuotaLs la apaga o la prende
  cuotaLs: (prendida = true) => `(() => { const q = () => new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (window.__cuotaLs && this === window.localStorage && !/^apd\\.sesion$|^apd\\.prueba\\./.test(k)) throw q(); return set.call(this, k, v); };
    window.__cuotaLs = ${prendida}; })();`,
  sesion: (id) => `try { localStorage.setItem('apd.sesion', JSON.stringify({ id: ${JSON.stringify(id)} })); } catch (e) {}`
};

async function romperTres(navegador) {
  const t = (m) => `[romper 3] ${m}`;
  const libres = datos.solicitante.filter((p) => p.estado === 'activa' && !datos.acreditacion.some((a) => a.solicitante_id === p.id)
    && !datos.solicitud.some((s) => s.solicitante_id === p.id && !FINALES.includes(s.estado)));
  const texto = async (pg, sel) => (await pg.isVisible(sel) ? (await pg.textContent(sel)).replace(/\s+/g, ' ').trim() : '');
  /* Cada parte en su contexto, con sus scripts de inicio; si una se detiene, cuenta como fallida y siguen las demás */
  const parte = async (nombre, inicio, fn) => {
    const c = await navegador.newContext({ viewport: { width: 1280, height: 900 } });
    for (const s of inicio) await c.addInitScript(s);
    const errores = [];
    const pagina = async (url) => {
      const pg = await c.newPage();
      pg.on('pageerror', (e) => errores.push(`${pg.url()} · ${e.message}`));
      pg.on('console', (m) => { if (m.type() === 'error') errores.push(`${pg.url()} · ${m.text()}`); });
      if (url) await pg.goto(BASE + url);
      return pg;
    };
    try { await fn({ c, pagina }); } catch (e) { mal(t(`${nombre}: se detuvo: ${e.message.split('\n')[0]}`)); }
    comprueba(errores.length === 0, t(`${nombre}: sin errores ni promesas sin atender${errores.length ? ': ' + errores.join(' | ') : ''}`));
    await c.close();
  };
  const hastaRevision = async (pg) => {
    await pg.goto(BASE + 'solicitud.html');
    await aPerfil(pg);
    await pg.selectOption('#nivel_estudios', 'licenciatura');
    await pg.fill('#carrera', 'Biología');
    await pg.keyboard.press('Escape');
    // En poda no se pregunta la situación de la licenciatura (sesión de trabajo del 23/10/2026)
    if (await pg.isVisible('[data-campo="estatus_estudios"]')) await pg.check('input[name="estatus_estudios"][value="titulado"]', { force: true });
    await siguiente(pg);
    await pg.waitForSelector(`${pasoVisible} [data-campo^="doc_"]`);
    await cargaObligatorios(pg);
    await siguiente(pg);
    await marcaCasillas(pg);
  };
  const envia = async (pg, listo = '[data-acuse]:not([hidden])') => {
    await pg.click('[data-accion="enviar"]');
    await pg.waitForSelector(`${listo}, [data-estado-envio]:not([hidden])`, { timeout: 8000 }).catch(() => null);
    return { listo: await pg.isVisible(listo), aviso: await texto(pg, '[data-estado-envio]') };
  };

  /* ── A1 · la solicitud no se guarda: no hay acuse ni folio ── */
  for (const [nombre, hostil, p] of [['sin IndexedDB', HOSTIL.idbNo, libres[0]], ['IndexedDB lleno', HOSTIL.cuotaIdb, libres[1]]]) {
    await parte(`A1 ${nombre}`, [HOSTIL.sesion(p.id), hostil], async ({ pagina }) => {
      const pg = await pagina('index.html');
      await hastaRevision(pg);
      const r = await envia(pg);
      const deP = await pg.evaluate((id) => APD.cargar().then((d) => d.solicitud.filter((s) => s.de_prueba && s.solicitante_id === id).length), p.id);
      comprueba(!r.listo && /No se envió tu solicitud\. Este navegador no permitió guardar tu solicitud de prueba/.test(r.aviso) && deP === 0,
        t(`A1 (${nombre}): la solicitud que no se guardó no da acuse ni folio («${r.aviso.slice(0, 90)}»)`));
    });
  }

  /* ── A2 · la revisión no se guarda (localStorage lleno) ── */
  const podaEnviada = enviadas.find((x) => x.tipo_acreditacion === 'poda' && !datos.revision.some((rv) => rv.solicitud_id === x.id));
  await parte('A2', [HOSTIL.cuotaLs()], async ({ pagina }) => {
    const pg = await pagina(`revisar.html?folio=${podaEnviada.folio}`);
    await pg.waitForSelector('#formulario:not([hidden])');
    await aceptaTodos(pg); // por pasos, hasta «Fecha de la cita»
    await pg.waitForSelector('#cita_fecha', { state: 'visible' });
    await pg.fill('#cita_fecha', dma(await pg.getAttribute('[data-campo="cita_fecha"]', 'data-min')));
    await pg.check('input[name="cita_hora"][value="10:00"]');
    const r = await envia(pg, '#formulario[hidden]');
    const estado = await pg.evaluate((F) => APD.cargar().then((d) => d.solicitud.find((s) => s.folio === F).estado), podaEnviada.folio);
    comprueba(!r.listo && /No se guardó su revisión\. Este navegador no permitió guardar su revisión de prueba/.test(r.aviso) && estado === 'enviada',
      t(`A2: la revisión que no se guardó no dice «Quedó guardado» («${r.aviso.slice(0, 90)}», ${estado})`));
  });

  /* ── A3 · el cotejo no se guarda: localStorage lleno (no se presentó) e IndexedDB lleno (la factura, ahora en «Cargar la factura») ── */
  const registraCita = async (pg) => {
    await pulsaEnviar(pg);
    await pg.waitForSelector('#formulario[hidden], [data-estado-envio]:not([hidden]), .resumen-errores', { timeout: 8000 }).catch(() => null);
    return { hecho: await pg.isHidden('#formulario'), aviso: await texto(pg, '[data-estado-envio]') };
  };
  await parte('A3 localStorage lleno', [HOSTIL.cuotaLs()], async ({ pagina }) => {
    const pg = await pagina();
    await abreCotejo(pg, conCita.folio);
    await pg.click('[data-no-se-presento]');
    await alPaso(pg, 'Resultado');
    await pg.fill('#cita_fecha', dma(await pg.getAttribute('[data-campo="cita_fecha"]', 'data-min')));
    await pg.check('input[name="cita_hora"][value="09:30"]');
    const r = await registraCita(pg);
    const citas = await pg.evaluate((F) => APD.cargar().then((d) => { const s = d.solicitud.find((x) => x.folio === F); return d.cita.filter((x) => x.solicitud_id === s.id && x.resultado === 'pendiente').length; }), conCita.folio);
    comprueba(!r.hecho && /Este navegador no permitió guardar el registro de la cita/.test(r.aviso) && citas === 1,
      t(`A3: «No se presentó» que no se guardó no dice «Quedó guardado» («${r.aviso.slice(0, 90)}»)`));
  });
  // Desde el bloque 3 de facturación (D5) el cotejo ya no guarda archivos: el PDF de la factura lo guarda «Cargar la factura»
  await parte('A3 IndexedDB lleno', [HOSTIL.cuotaIdb], async ({ pagina }) => {
    const sF = datos.solicitud.find((x) => x.estado === 'lista_para_curso' && !x.factura_id);
    const pg = await pagina(`factura.html?folio=${sF.folio}`);
    await pg.waitForSelector('#factura:not([hidden])');
    await pg.setInputFiles('[data-campo="factura_pago"] [data-archivos] > input[type="file"]', PDF);
    await pg.waitForSelector('[data-campo="factura_pago"] .lista-arch li[data-estado="listo"]');
    await cargaFactura(pg);
    await pg.click('#factura [data-accion="enviar"]');
    await pg.waitForSelector('#factura [data-estado-envio]:not([hidden])', { timeout: 8000 }).catch(() => null);
    const aviso = await texto(pg, '#factura [data-estado-envio]');
    const conFactura = await pg.evaluate((F) => APD.cargar().then((d) => Boolean(d.solicitud.find((x) => x.folio === F).factura_id)), sF.folio);
    comprueba(await pg.isVisible('#factura') && /Este navegador no permitió guardar/.test(aviso) && !conFactura,
      t(`A3: la factura cuyo PDF no se guardó no se registra («${aviso.slice(0, 90)}»)`));
  });

  /* ── A4 · el documento correcto de una cita en pausa no se guarda (IndexedDB lleno) ── */
  const pausaCita = datos.cita.find((x) => x.resultado === 'en_pausa' && x.programada_en.startsWith(datos.fecha_corte));
  const sPausa = datos.solicitud.find((x) => x.id === pausaCita.solicitud_id);
  await parte('A4', [HOSTIL.sesion(sPausa.solicitante_id), HOSTIL.cuotaIdb], async ({ pagina }) => {
    const pg = await pagina(`corregir.html?folio=${sPausa.folio}`);
    await pg.waitForSelector('#formulario:not([hidden])');
    for (const campo of await pg.$$('#formulario [data-campo^="doc_"]')) if (await campo.isVisible()) await (await campo.$('input[type="file"]')).setInputFiles(PDF);
    const r = await envia(pg, '[data-hecho]:not(.pasos-btn):not([hidden])');
    comprueba(!r.listo && /Este navegador no permitió guardar tu documento de prueba/.test(r.aviso),
      t(`A4: el documento que no se guardó no dice «Recibimos la corrección de tus documentos» («${r.aviso.slice(0, 90)}»)`));
  });

  /* ── A5 · examen: la respuesta y el envío no se guardan (localStorage se llena a medio examen) ── */
  await parte('A5', [HOSTIL.cuotaLs(false)], async ({ pagina }) => {
    const ap = await pagina('aplicar.html?folio=APD-G-2026-003');
    const boton = ap.locator('[data-accion="presente"]', { hasText: /^Presente$/ }).first();
    const ins = await boton.getAttribute('data-ins');
    await boton.click();
    await ap.waitForSelector(`tr[data-ins="${ins}"] .examen-codigo`);
    const codigo = (await ap.textContent(`tr[data-ins="${ins}"] .examen-codigo`)).trim();
    const ex = await pagina('examen.html');
    await ex.fill('#codigo', codigo);
    await ex.click('#entrar [data-accion="enviar"]');
    await ex.waitForSelector('[data-vista="confirmar"]:not([hidden])');
    await ex.click('[data-ir-vista="instrucciones"]');
    await ex.click('[data-empezar]');
    await ex.waitForSelector('[data-vista="pregunta"]:not([hidden])');
    await ex.evaluate(() => { window.__cuotaLs = true; });
    await ex.check('[data-opciones] input[name="respuesta"] >> nth=0', { force: true });
    await ex.waitForSelector('[data-vista="pregunta"] [data-aviso-falla]:not([hidden]), [data-guardado]:text("Respuesta guardada.")', { timeout: 5000 }).catch(() => null);
    const avisoResp = await texto(ex, '[data-vista="pregunta"] [data-aviso-falla]');
    const guardada = (await ex.textContent('[data-guardado]')).trim();
    const marcada = await ex.isChecked('[data-opciones] input[name="respuesta"] >> nth=0');
    comprueba(/No se pudo guardar tu respuesta: levanta la mano/.test(avisoResp) && guardada !== 'Respuesta guardada.' && !marcada,
      t(`A5: la respuesta que no se guardó no dice «Respuesta guardada.» («${avisoResp.slice(0, 70)}», «${guardada}»)`));
    for (let i = 0; i < 12 && await ex.isHidden('[data-vista="revision"]'); i++) await ex.click('[data-siguiente]');
    await ex.click('[data-enviar]');
    await ex.click('.dialogo-confirma [data-r="si"]');
    await ex.waitForSelector('[data-vista="revision"] [data-aviso-falla]:not([hidden]), [data-vista="resultado"]:not([hidden])', { timeout: 5000 }).catch(() => null);
    const avisoEnvio = await texto(ex, '[data-vista="revision"] [data-aviso-falla]');
    const terminado = await ex.evaluate((cod) => JSON.parse(localStorage.getItem(`apd.examen.c.${cod}`)).terminado_en, codigo);
    comprueba(await ex.isHidden('[data-vista="resultado"]') && /No se pudo enviar tu examen: levanta la mano/.test(avisoEnvio) && terminado === null,
      t(`A5: el examen que no se guardó no muestra un resultado («${avisoEnvio.slice(0, 70)}», terminado_en ${terminado})`));
  });

  /* ── M3 · aplicar el examen con localStorage bloqueado: el pase de lista no se registra y se dice ── */
  await parte('M3', [HOSTIL.lsLanza], async ({ pagina }) => {
    const ap = await pagina('aplicar.html?folio=APD-G-2026-003');
    await ap.locator('[data-accion="presente"]', { hasText: /^Presente$/ }).first().click();
    await ap.waitForSelector('[data-aviso-accion]:not([hidden])', { timeout: 5000 }).catch(() => null);
    const a = await texto(ap, '[data-aviso-accion]');
    comprueba(/No se registró a .+No se registró el pase de lista: este navegador no permitió guardarlo/.test(a), t(`M3: «Presente» que no se guardó lo dice («${a.slice(0, 90)}»)`));
  });

  /* ── A6 · registros dañados: se saltan, lo demás se ve y el aviso lo dice una vez ── */
  const [nuevaA6] = libres.slice(2);
  const otraEnviada = enviadas.find((x) => x.id !== podaEnviada.id);
  const gIntegracion = datos.grupo.find((g) => g.estado === 'en_integracion');
  const FOLIO_A6 = 'APD-S-2026-09990';
  await parte('A6', [], async ({ pagina }) => {
    const pg = await pagina('revision.html');
    await pg.waitForSelector('[data-cuenta]');
    await pg.evaluate(async ([F, p, P2, F3, g]) => {
      const ahora = () => new Date().toISOString();
      const espera = () => new Promise((r) => setTimeout(r, 20));
      // Lo válido: una solicitud enviada en la prueba, una revisión y una fecha propuesta de un grupo
      await APD_ARCHIVOS_PRUEBA.guardaEnvio({ folio: F, existente: false, tipo_acreditacion: 'poda', modalidad: 'nueva', enviada_en: ahora(), estado_desde: ahora(),
        nivel_estudios: 'licenciatura', carrera: 'Biología', estatus_estudios: 'titulado', anios_experiencia: null,
        persona: { id: p.id, nombre: p.nombre, primer_apellido: p.primer_apellido, segundo_apellido: p.segundo_apellido || null, curp: p.curp, correo: p.correo, telefono: p.telefono }, adscripcion: 'independiente', organizacion_id: null, organizacion_nombre: '' }, []);
      APD_PERSONAL.guardaRevision(P2, { resultado: 'con_observaciones', texto: 'Con observaciones', datos: {}, revisor: 'revision.prueba', en: ahora() });
      // Lo dañado: una revisión null, un evento null y otro que no se puede aplicar, un pase de lista null y una solicitud sin persona
      const rev = JSON.parse(localStorage.getItem('apd.personal.revisiones'));
      rev[F3] = null;
      localStorage.setItem('apd.personal.revisiones', JSON.stringify(rev));
      await espera();
      localStorage.setItem('apd.personal.grupos', JSON.stringify([null, { tipo: 'agregar', grupo_id: g, folios: 5, en: ahora() }]));
      await espera();
      APD_PERSONAL.guardaGrupo({ tipo: 'proponer', grupo_id: g, fecha_inicio: '2027-01-25', hora_entrada: '09:00' });
      localStorage.setItem('apd.examen.lista', JSON.stringify({ 'inscripcion-que-no-existe': null }));
      await APD_ARCHIVOS_PRUEBA.guardaEnvio({ folio: 'APD-S-2026-09991', existente: false, tipo_acreditacion: 'poda', modalidad: 'nueva' }, []);
    }, [FOLIO_A6, nuevaA6, podaEnviada.folio, otraEnviada.folio, gIntegracion.id]);
    const r = await pg.evaluate(([F, P2, g]) => APD.cargar().then((d) => ({
      nueva: (d.solicitud.find((s) => s.folio === F) || {}).estado || null,
      revisada: d.solicitud.find((s) => s.folio === P2).estado,
      propuesta: d.grupo.find((x) => x.id === g).fecha_inicio,
      ignorados: d.prueba_ignorados
    })), [FOLIO_A6, podaEnviada.folio, gIntegracion.id]);
    comprueba(r.nueva === 'enviada' && r.revisada === 'con_observaciones' && r.propuesta === '2027-01-25' && r.ignorados === 5,
      t(`A6: con registros dañados, lo demás guardado se sigue viendo y se cuentan los ignorados (${JSON.stringify(r)})`));
    await pg.goto(BASE + 'revision.html');
    await pg.waitForSelector('[data-aviso-prueba="ignorados"]', { timeout: 6000 }).catch(() => null);
    const franja = await texto(pg, '[data-aviso-prueba="ignorados"]');
    const cuenta = await texto(pg, '[data-cuenta]');
    comprueba(/5 registros guardados no se pudieron leer/.test(franja) && /Borrar lo guardado/.test(franja) && await pg.locator('[data-aviso-prueba]').count() === 1,
      t(`A6: bajo la franja, un solo aviso dice cuántos registros no se pudieron leer («${franja.slice(0, 90)}»)`));
    comprueba(!/No se pudieron cargar/.test(cuenta) && await pg.locator(`[data-filas] tr[data-folio="${FOLIO_A6}"]`).count() === 1,
      t(`A6: la bandeja muestra la solicitud enviada en la prueba, sin el mensaje de error («${cuenta.slice(0, 60)}»)`));
    await pg.click('.menu-pruebas-boton');
    await pg.click('dialog.menu-pruebas .menu-pruebas-mas summary');
    const menu = await texto(pg, 'dialog.menu-pruebas [data-guardado]');
    await pg.click('dialog.menu-pruebas >> button:text-is("Borrar lo guardado")');
    await pg.waitForFunction(() => /Se borró/.test(document.querySelector('.menu-pruebas-estado').textContent));
    comprueba(/5 registros guardados no se pudieron leer/.test(menu) && await pg.locator('[data-aviso-prueba="ignorados"]').count() === 0,
      t(`A6: el menú de pruebas también lo dice y «Borrar lo guardado» quita el aviso («${menu.slice(-60)}»)`));
  });
  // La bandeja nunca muestra a la vez el error y la lista
  await parte('A6 bandeja', [], async ({ pagina }) => {
    const pg = await pagina();
    // La bandeja ya pintó la lista cuando falla al contar las citas del día (los indicadores van después de las filas)
    await pg.route('**/app/personal.js*', async (r) => { const res = await r.fetch(); const js = (await res.text()).replace('function citas(datos) {', 'function citas(datos) { if (window.__rompe) throw new Error("rota"); '); await r.fulfill({ response: res, body: js }); });
    await pg.addInitScript(() => { window.__rompe = true; });
    await pg.goto(BASE + 'revision.html');
    await pg.waitForFunction(() => /No se pudieron cargar/.test(document.querySelector('[data-cuenta]').textContent), null, { timeout: 6000 }).catch(() => null);
    const filas = await pg.locator('[data-filas] tr').count();
    comprueba(/No se pudieron cargar/.test(await pg.textContent('[data-cuenta]')) && filas === 0,
      t(`A6: si la bandeja no se puede cargar, dice el error sin la lista (${filas} filas)`));
  });

  /* ── A8 · «Mi perfil»: el contacto (localStorage lleno) y la fotografía (IndexedDB lleno) no se guardan ── */
  await parte('A8 contacto', [HOSTIL.sesion(CON_ORG.id), HOSTIL.cuotaLs()], async ({ pagina }) => {
    const pg = await pagina('datos.html');
    await pg.waitForSelector('[data-editar="contacto"]');
    await pg.click('[data-editar="contacto"]');
    await pg.waitForSelector('#form-contacto:not([hidden])');
    await pg.fill('#form-contacto #telefono', '5512345678');
    await pg.click('#form-contacto [data-accion="enviar"]');
    await pg.waitForSelector('#form-contacto [data-estado-envio]:not([hidden]), [data-guardado="contacto"]:not([hidden])', { timeout: 8000 }).catch(() => null);
    const a = await texto(pg, '#form-contacto [data-estado-envio]');
    comprueba(/No se guardó\. Este navegador no permitió guardar tu contacto/.test(a) && await pg.isHidden('[data-guardado="contacto"]'),
      t(`A8: el contacto que no se guardó no dice «Se guardó tu contacto» («${a.slice(0, 80)}»)`));
  });
  await parte('A8 fotografía', [HOSTIL.sesion(CON_ORG.id), HOSTIL.cuotaIdb], async ({ pagina }) => {
    const pg = await pagina('datos.html');
    await pg.waitForSelector('[data-editar="contacto"]');
    const r = await pg.evaluate(() => APD_PERFIL.guarda('foto', { datos: {}, archivos: [{ campo: 'foto', blob: new Blob(['x'], { type: 'image/png' }), nombre: 'f.png', tipo: 'image/png', size: 1 }] },
      { signal: new AbortController().signal }).then(() => 'guardada', (e) => (e && e.codigo) || 'error'));
    const marca = await pg.evaluate((id) => (JSON.parse(localStorage.getItem('apd.perfiles') || '{}')[id] || {}).foto_nueva || false, CON_ORG.id);
    comprueba(r === 'almacenamiento' && !marca, t(`A8: la fotografía que no se guardó se rechaza y no queda marcada como nueva (${r}, ${marca})`));
  });

  /* ── M1 · la sesión no se guarda: Entrar, «Entrar como» y Crear cuenta lo dicen ── */
  await parte('M1 Entrar', [HOSTIL.lsMetodos], async ({ pagina }) => {
    const pg = await pagina('entrar.html');
    await pg.fill('#curp', CON_ORG.curp);
    await pg.fill('#contrasena', CONTRASENA);
    const r = await envia(pg, 'body.nunca');
    comprueba(/entrar\.html/.test(pg.url()) && /Este navegador no permitió guardar tu sesión de prueba/.test(r.aviso), t(`M1: «Entrar» sin poder guardar la sesión lo dice («${r.aviso.slice(0, 90)}»)`));
  });
  await parte('M1 Entrar como', [HOSTIL.lsMetodos], async ({ pagina }) => {
    const pg = await pagina('index.html');
    await entraComoCaso(pg, 'borrador');
    await pg.waitForTimeout(400);
    const e = await texto(pg, '.menu-pruebas-estado');
    comprueba(/index\.html/.test(pg.url()) && /Este navegador no permitió guardar la sesión de prueba/.test(e), t(`M1: «Entrar como» sin poder guardar la sesión lo dice («${e.slice(0, 80)}»)`));
  });
  await parte('M1 Crear cuenta', [HOSTIL.lsMetodos], async ({ pagina }) => {
    const pg = await pagina('cuenta.html');
    await pg.waitForSelector('#curp');
    await llenaCuenta(pg, NUEVA);
    const r = await envia(pg);
    comprueba(!r.listo && /Tu cuenta de prueba quedó guardada, pero este navegador no permitió guardar tu sesión/.test(r.aviso),
      t(`M1: «Crea tu cuenta» sin poder guardar la sesión no da el acuse («${r.aviso.slice(0, 90)}»)`));
  });

  /* ── M2 · material de estudio sin IndexedDB: ocultar y agregar lo dicen ── */
  await parte('M2', [HOSTIL.idbNo], async ({ pagina }) => {
    const pg = await pagina('material-personal.html');
    await pg.waitForSelector('[data-filas] tr [data-accion-material="ocultar"]');
    await pg.locator('[data-filas] tr [data-accion-material="ocultar"]').first().click();
    await pg.click('dialog [data-r="si"]');
    await pg.waitForSelector('[data-aviso-material]:not([hidden])', { timeout: 5000 }).catch(() => null);
    const a = await texto(pg, '[data-aviso-material]');
    comprueba(/No se guardó.*Este navegador no permitió guardar el cambio de «/.test(a), t(`M2: «Ocultar» sin IndexedDB lo dice («${a.slice(0, 90)}»)`));
    await pg.click('[data-agregar]');
    await pg.fill('#titulo', 'Guía de prueba');
    await pg.fill('#edicion', 'Edición de prueba');
    await pg.fill('#descripcion', 'Un documento para probar la carga del material.');
    await pg.check('input[name="para"][value="ambas"]');
    await pg.fill('#temas', '2 - Introducción');
    await pg.setInputFiles('[data-campo="archivo"] input[type="file"]', join(raiz, 'sitio/material/NADF-001-RNAT-2015.pdf'));
    await pg.click('[data-guardar]');
    await pg.waitForSelector('#form-material [data-estado-envio]:not([hidden])', { timeout: 15000 }).catch(() => null);
    const f = await texto(pg, '#form-material [data-estado-envio]');
    comprueba(/No se guardó\. Este navegador no permitió guardar el documento/.test(f), t(`M2: «Agregar un documento» sin IndexedDB dice que es el navegador («${f.slice(0, 90)}»)`));
  });

  /* ── B3 · lo guardado caducó: se dice una vez ── */
  await parte('B3', [], async ({ pagina }) => {
    const pg = await pagina('revision.html');
    await pg.waitForSelector('[data-cuenta]');
    await pg.evaluate(([id, F]) => {
      localStorage.setItem('apd.sesion', JSON.stringify({ id }));
      APD_PERSONAL.guardaRevision(F, { resultado: 'con_observaciones', texto: 'Con observaciones', datos: {}, revisor: 'revision.prueba', en: new Date().toISOString() });
      localStorage.setItem('apd.prueba.ultimo_uso', String(Date.now() - 8 * 864e5));
    }, [CON_ORG.id, podaEnviada.folio]);
    await pg.goto(BASE + 'tramites.html');
    await pg.waitForURL(/entrar\.html/);
    await pg.waitForSelector('[data-aviso-prueba="caducada"]', { timeout: 6000 }).catch(() => null);
    const a = await texto(pg, '[data-aviso-prueba="caducada"]');
    const queda = await pg.evaluate(() => localStorage.getItem('apd.personal.revisiones'));
    await pg.waitForTimeout(1700);
    await pg.goto(BASE + 'index.html');
    await pg.waitForSelector('.menu-pruebas-boton');
    const otraVez = await pg.locator('[data-aviso-prueba="caducada"]').count();
    comprueba(/Lo guardado en esta prueba se borró/.test(a) && /más de 7 días sin usarla/.test(a) && queda === null && otraVez === 0,
      t(`B3: al caducar lo guardado se dice una vez, en la pantalla a la que se llega («${a.slice(0, 80)}», después ${otraVez})`));
  });
}

/* Fechas (auditoría 2026-10-19): fecha pegada como AAAA-MM-DD en cada campo día/mes/año (R4-01, F2-A1), primer día del
   curso hasta un año después de hoy (decisión 3), plazo de renovación de una acreditación que vence un 29 de febrero
   (B8-01, decisión 11), «hoy mismo» por el día de la Ciudad (B8-02) y «Mis trámites» y «Verificar» con el navegador en
   UTC (B8-03). */
async function fechas(navegador) {
  const t = (m) => `[fechas] ${m}`;
  const nuevo = async ({ zona = ZONA, datosDe } = {}) => {
    const c = await navegador.newContext({ timezoneId: zona, viewport: { width: 1280, height: 900 } });
    await c.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE).origin });
    // datosDe: cambia una copia de los ficticios (como la base los entregaría en otro caso)
    if (datosDe) await c.route('**/datos/ficticios.json*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(datosDe(structuredClone(datos))) }));
    const pg = await c.newPage();
    const errores = [];
    pg.on('pageerror', (e) => errores.push(e.message));
    pg.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    return { c, pg, errores };
  };
  // Pegar con el portapapeles (Ctrl+V) o insertar de golpe (como un autocompletado); se sale del campo
  const pega = async (pg, sel, texto) => {
    await pg.fill(sel, ''); await pg.focus(sel);
    await pg.evaluate((x) => navigator.clipboard.writeText(x), texto); await pg.keyboard.press('Control+V');
    await pg.keyboard.press('Tab'); return pg.inputValue(sel);
  };
  const inserta = async (pg, sel, texto) => { await pg.fill(sel, ''); await pg.focus(sel); await pg.keyboard.insertText(texto); await pg.keyboard.press('Tab'); return pg.inputValue(sel); };
  const errorDe = (pg, campo) => pg.evaluate((c) => ((document.querySelector(`[data-campo="${c}"] .err`) || {}).textContent || '').trim(), campo);
  // Fechas guardadas con un año imposible (grupos y citas)
  const anioImposible = (pg) => pg.evaluate(() => APD.cargar().then((d) => [...d.grupo.map((g) => g.fecha_inicio), ...d.solicitud.map((s) => s.cita_en), ...(d.cita || []).map((x) => x.programada_en)]
    .filter((f) => f && Number(String(f).slice(0, 4)) > 2030)));
  const aceptaTodo = (pg) => aceptaTodos(pg); // por pasos (decisión de Liber del 24/10/2026), hasta «Fecha de la cita»
  const corte = datos.fecha_corte;
  const unAnio = `${corte.slice(8, 10)}/${corte.slice(5, 7)}/${Number(corte.slice(0, 4)) + 1}`; // 14/10/2027 (el corte no es un 29/02)

  // 1 · Revisar: la cita pegada como AAAA-MM-DD
  let { c, pg, errores } = await nuevo();
  const porRevisar = datos.solicitud.find((s) => s.folio === 'APD-S-2026-00044' && s.estado === 'enviada');
  await pg.goto(BASE + `revisar.html?folio=${porRevisar.folio}`);
  await pg.waitForSelector('#formulario:not([hidden])');
  await aceptaTodo(pg);
  comprueba(await pega(pg, '#cita_fecha', '2026-12-28') === '28/12/2026', t('revisar: pegar «2026-12-28» en la cita deja 28/12/2026'));
  comprueba(await pega(pg, '#cita_fecha', ' 2026-12-28 ') === '28/12/2026', t('revisar: también con espacios alrededor'));
  await pg.check('input[name="cita_hora"][value="10:00"]');
  await pg.click('[data-accion="enviar"]');
  await pg.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
  // El resultado es un aviso: la cita con fecha larga (decisión 16 b del 20/10; C5-01)
  comprueba(/cita el lunes 28 de diciembre de 2026 a las 10:00/.test(await pg.textContent('[data-hecho]:not(.pasos-btn)')) && (await anioImposible(pg)).length === 0, t('revisar: la cita queda el lunes 28 de diciembre de 2026, sin años imposibles'));
  comprueba(errores.length === 0, t(`revisar sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));
  await c.close();

  // 2 · Cotejo: la cita nueva (no se presentó), insertada de golpe
  ({ c, pg, errores } = await nuevo());
  await pg.goto(BASE + `cotejo.html?folio=${conCita.folio}`);
  // La cita es de otro día: en la prueba se atiende «como si fuera su día» (romper F2 A6)
  await pg.waitForSelector('[data-atender-simulada]:not([hidden]), #formulario:not([hidden])');
  if (await pg.isVisible('[data-atender-simulada]')) await pg.click('[data-atender-simulada]');
  await pg.waitForSelector('#formulario:not([hidden])');
  await pg.click('[data-no-se-presento]');
  await alPaso(pg, 'Resultado');
  comprueba(await inserta(pg, '#cita_fecha', '2026-12-28') === '28/12/2026', t('cotejo: «2026-12-28» insertado de golpe en la cita nueva deja 28/12/2026'));
  comprueba(await pega(pg, '#cita_fecha', '28.12.2026') === '28/12/2026' && await inserta(pg, '#cita_fecha', '28-12-2026') === '28/12/2026', t('cotejo: dd.mm.aaaa y dd-mm-aaaa también quedan en 28/12/2026'));
  await pg.check('input[name="cita_hora"][value="09:30"]');
  await pg.click('[data-accion="enviar"]');
  await pg.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
  comprueba(/lunes 28 de diciembre de 2026 a las 9:30/.test(await pg.textContent('[data-hecho]:not(.pasos-btn)')) && (await anioImposible(pg)).length === 0, t('cotejo: la cita nueva queda el lunes 28 de diciembre de 2026, sin años imposibles'));
  comprueba(errores.length === 0, t(`cotejo sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));
  await c.close();

  // 3 · «Grupos» (antes «Programar»; con dictaminador nueva, sin combinado abierto: 17/12/2026): el primer día sale de la semana elegida (no se escribe ni se pega: lo pegado y lo
  // escrito se prueba en la ficha del grupo, abajo); fecha a más de un año en ?semana=
  ({ c, pg, errores } = await nuevo());
  await pg.goto(BASE + 'grupos.html?curso=dictaminador-nueva&paso=2');
  await listoGrupos(pg);
  await pg.click('[data-mes="1"]');
  await pg.click('.arm-semana-elegir[data-lunes="2026-12-28"]');
  comprueba(await pg.inputValue('#fecha_inicio') === '28/12/2026' && /Del 28 de diciembre de 2026 al 1 de enero de 2027/.test(await pg.textContent('[data-elegida-nombre]')), t('grupos: elegir la semana deja 28/12/2026 y la semana elegida dice del 28 de diciembre de 2026 al 1 de enero de 2027'));
  await siguientePaso(pg);
  await siguientePaso(pg);
  await Promise.all([pg.waitForNavigation(), pg.click('[data-armar="crear"]')]);
  await pg.waitForSelector('[data-hecho]:not(.pasos-btn) .aviso');
  // Desde los ajustes del equipo (25/10/2026) se crea por confirmar: lo confirma Capacitación
  comprueba(/Grupo creado, por confirmar: Dictaminador técnico · nueva · del 28 de diciembre de 2026 al 1 de enero de 2027/.test(await pg.textContent('[data-hecho]:not(.pasos-btn)')) && (await anioImposible(pg)).length === 0,
    t('grupos: el grupo se crea del 28 de diciembre de 2026 al 1 de enero de 2027 (por confirmar), sin años imposibles'));
  comprueba(errores.length === 0, t(`sin errores en la consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
  await c.close();
  ({ c, pg, errores } = await nuevo());
  await pg.goto(BASE + 'grupos.html?curso=poda-nueva&paso=2');
  await listoGrupos(pg);
  comprueba((await pg.getAttribute('[data-campo="fecha_inicio"]', 'data-max')) === `${Number(corte.slice(0, 4)) + 1}${corte.slice(4)}`,
    t(`grupos: el primer día tiene máximo un año después de hoy (${unAnio})`));
  await pg.goto(BASE + 'grupos.html?curso=poda-nueva&semana=2099-01-05&paso=2');
  await listoGrupos(pg);
  comprueba(await pg.inputValue('#fecha_inicio') === '21/12/2026' && await pg.locator('.arm-semana[data-lunes="2099-01-05"]').count() === 0 && /falta más de un año/.test(await pg.textContent('[data-cal-estado]'))
    && !/2099/.test(await pg.textContent('[data-mes-nombre]')), t('grupos: ?semana=2099-01-05 no se acepta, dice por qué y propone la primera semana posible'));
  comprueba(errores.length === 0, t(`grupos sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));
  await c.close();

  // 4 · Desde los ajustes del equipo (25/10/2026) la ficha del grupo ya no tiene el primer día: la semana la elige quien
  // arma el grupo, en «Grupos», y Capacitación asigna a la persona instructora y lo confirma. Lo que se probaba al escribir,
  // pegar e insertar ese día se prueba en la otra fecha día/mes/año del personal con máximo: la cita de «Revisar»
  // (hasta 20 días hábiles desde el 26/10/2026, P205; antes, meses_adelanto_cita meses)
  ({ c, pg, errores } = await nuevo());
  await pg.goto(BASE + `revisar.html?folio=${porRevisar.folio}`);
  await pg.waitForSelector('#formulario:not([hidden])');
  await aceptaTodo(pg);
  const hastaCita = (await pg.getAttribute('[data-campo="cita_fecha"]', 'data-max')).split('-').reverse().join('/');
  await pg.fill('#cita_fecha', '01/01/2099'); await pg.press('#cita_fecha', 'Tab');
  comprueba((await errorDe(pg, 'cita_fecha')).includes(`posterior al ${hastaCita}`), t(`revisar: 01/01/2099 en la cita da el error «…posterior al ${hastaCita}»`));
  comprueba(await pega(pg, '#cita_fecha', ' 2027-01-04 ') === '04/01/2027', t('revisar: pegar « 2027-01-04 » en la cita deja 04/01/2027'));
  comprueba(await inserta(pg, '#cita_fecha', '2026-12-28') === '28/12/2026', t('revisar: «2026-12-28» insertado de golpe en la cita deja 28/12/2026'));
  comprueba(errores.length === 0, t(`sin errores en la consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
  await c.close();
  // La ficha del grupo: con su semana (la del 2 de noviembre, elegida en «Grupos») y 5 personas, Capacitación lo confirma
  ({ c, pg, errores } = await nuevo());
  await pg.goto(BASE + 'grupos.html?curso=poda-nueva');
  await listoGrupos(pg);
  const g4 = datos.grupo.find((g) => g.folio === 'APD-G-2026-004');
  await pg.evaluate((id) => APD_PERSONAL.guardaGrupo({ tipo: 'agregar', grupo_id: id, folios: ['APD-S-2026-00037'], por: APD_PERSONAL.REVISORA.usuario })
    .then(() => APD_PERSONAL.guardaGrupo({ tipo: 'proponer', grupo_id: id, fecha_inicio: '2026-12-28', hora_entrada: '09:00', por: APD_PERSONAL.REVISORA.usuario, perfil: 'revision_cotejo' })), g4.id);
  await pg.goto(BASE + `grupo.html?folio=${g4.folio}&perfil=capacitacion`);
  await pg.waitForSelector('#confirmar:not([hidden])');
  await pg.selectOption('#instructor', 'instructor2.ficticio');
  await pg.click('#confirmar [data-accion="enviar"]');
  await pg.waitForURL(/hecho=confirmado/);
  await pg.waitForLoadState('networkidle');
  await pg.waitForSelector('[data-situacion] .estado');
  comprueba(await pg.evaluate((f) => APD.cargar().then((d) => { const g = d.grupo.find((x) => x.folio === f); return `${g.estado} ${g.fecha_inicio}`; }), g4.folio) === 'confirmado 2026-12-28'
    && (await anioImposible(pg)).length === 0, t('grupo: Capacitación lo confirma el 28/12/2026, sin años imposibles'));
  comprueba(errores.length === 0, t(`grupo sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));
  await c.close();

  // 5 · Crea tu cuenta: desde la decisión de Liber del 24/10/2026 la fecha de nacimiento no se escribe ni se pega: se toma
  // de la CURP, en día/mes/año (lo de pegar AAAA-MM-DD en una fecha lo comprueban la cita de «Revisar» y la de «Cotejo»)
  ({ c, pg, errores } = await nuevo());
  await pg.goto(BASE + 'cuenta.html');
  await pg.waitForSelector('#fecha_nacimiento');
  await pg.fill('#curp', NUEVA.curp);
  comprueba(await pg.inputValue('#fecha_nacimiento') === dma(NUEVA.nacimiento) && await pg.evaluate(() => document.getElementById('fecha_nacimiento').readOnly) && !(await errorDe(pg, 'fecha_nacimiento')),
    t(`cuenta: la fecha de nacimiento se toma de la CURP en día/mes/año, sin escribirla (${await pg.inputValue('#fecha_nacimiento')})`));
  comprueba(errores.length === 0, t(`sin errores en la consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
  await c.close();

  // 6 · Acreditación que vence un 29 de febrero: se renueva hasta el 28 de febrero del año siguiente, como la base
  for (const zona of [ZONA, 'UTC']) {
    let numero = null;
    let sujeto = null;
    ({ c, pg, errores } = await nuevo({ zona, datosDe: (d) => {
      const a = d.acreditacion.find((x) => x.tipo_acreditacion === 'poda' && d.estado_acreditacion[x.numero] === 'por_vencer'
        && !d.solicitud.some((s) => s.solicitante_id === x.solicitante_id && !FINALES.includes(s.estado)));
      d.fecha_corte = '2028-06-01'; a.emitida_en = '2027-03-01'; a.vence_en = '2028-02-29';
      d.estado_acreditacion[a.numero] = 'vencida_renovable';
      numero = a.numero; sujeto = a.solicitante_id;
      return d;
    } }));
    await pg.goto(BASE + 'index.html');
    await pg.evaluate(() => APD.cargar());
    await pg.evaluate((id) => localStorage.setItem('apd.sesion', JSON.stringify({ id })), sujeto);
    await pg.goto(BASE + 'tramites.html');
    await pg.waitForSelector('.ficha-sigue');
    const ficha = await pg.locator('article.ficha', { hasText: numero }).first().textContent();
    comprueba(/renovarla hasta el 28\/02\/2029/.test(ficha), t(`${zona}: vence el 29/02/2028 → «Puedes renovarla hasta el 28/02/2029»`));
    comprueba(errores.length === 0, t(`sin errores en la consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
    await c.close();
  }

  // 7 · «Recoge tu credencial hoy mismo» sólo si aprobó hoy, en el día de la Ciudad (hoy simulado: 09/12/2026)
  const aprobada = datos.solicitud.find((s) => s.estado === 'aprobada');
  for (const [desde, hoyMismo] of [['2026-12-09T01:30:00Z', false], ['2026-12-10T03:00:00Z', true]]) {
    ({ c, pg, errores } = await nuevo({ zona: 'UTC', datosDe: (d) => { d.solicitud.find((s) => s.id === aprobada.id).estado_desde = desde; return d; } }));
    await pg.goto(BASE + 'index.html');
    await pg.evaluate((id) => localStorage.setItem('apd.sesion', JSON.stringify({ id })), aprobada.solicitante_id);
    await pg.goto(BASE + 'tramites.html');
    await pg.waitForSelector('[data-solicitudes] .ficha');
    const ficha = await pg.locator('[data-solicitudes] .ficha', { hasText: aprobada.folio }).textContent();
    comprueba(/hoy mismo/.test(ficha) === hoyMismo, t(`aprobó ${desde} (${hoyMismo ? '09' : '08'}/12 en la Ciudad): ${hoyMismo ? 'dice' : 'no dice'} «hoy mismo»`));
    comprueba(errores.length === 0, t(`sin errores en la consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
    await c.close();
  }

  // 8 · Con el navegador en UTC, «Mis trámites» y «Verificar» dicen lo mismo que en la Ciudad de México
  const personas = [paraDictaminador, persona(inscrita.solicitante_id), persona(conObs.solicitante_id), persona(conCita.solicitante_id), persona(aprobada.solicitante_id)];
  const vistas = {};
  for (const zona of [ZONA, 'UTC']) {
    ({ c, pg, errores } = await nuevo({ zona }));
    vistas[zona] = [];
    await pg.goto(BASE + 'index.html');
    for (const p of personas) {
      await pg.evaluate((id) => localStorage.setItem('apd.sesion', JSON.stringify({ id })), p.id);
      await pg.goto(BASE + 'tramites.html');
      await pg.waitForSelector('[data-solicitudes] .ficha, [data-solicitudes] .vacio, [data-acreditaciones] .ficha');
      await pg.waitForLoadState('networkidle');
      vistas[zona].push((await pg.textContent('main')).replace(/\s+/g, ' '));
    }
    for (const v of [vigente, noVigente]) {
      await pg.goto(BASE + 'verificar.html');
      await pg.fill('#numero', v.numero);
      await pg.click('[data-accion="enviar"]');
      await pg.waitForSelector('[data-verificacion]:not([hidden])');
      vistas[zona].push((await pg.textContent('[data-verificacion]')).replace(/\s+/g, ' '));
    }
    comprueba(errores.length === 0, t(`${zona}: «Mis trámites» y «Verificar» sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));
    await c.close();
  }
  const distintas = vistas[ZONA].map((v, i) => (v === vistas.UTC[i] ? null : i)).filter((i) => i !== null);
  comprueba(distintas.length === 0, t(`UTC: «Mis trámites» de ${personas.length} personas y «Verificar» de 2 números dicen lo mismo que en la Ciudad de México${distintas.length ? ` (distintas: ${distintas.join(', ')})` : ''}`));
}

// En teléfono y en escritorio (auditoría 2026-10-19, A1-04: antes sólo a 390 px y sin «Corregir un documento»)
async function accesibilidad(navegador, ancho = 390, alto = 844) {
  if (!process.env.AXE) { console.log('OMITIDO  accesibilidad: falta AXE=<ruta a axe.min.js del estándar>'); return; }
  const axe = readFileSync(process.env.AXE, 'utf8');
  // Con movimiento reducido (el estándar anula sus transiciones) y esperando a que terminen las animaciones: axe medía el
  // contraste de una opción recién marcada a media transición de color (falla intermitente en GitHub, 20/10/2026)
  const page = await navegador.newPage({ timezoneId: ZONA, viewport: { width: ancho, height: alto }, reducedMotion: 'reduce' });
  await page.goto(BASE + 'index.html');
  await page.evaluate((id) => localStorage.setItem('apd.sesion', JSON.stringify({ id })), paraDictaminador.id);
  const pantallas = [['index.html'], ['cuenta.html'], ['cuenta.html', 'con errores'], ['entrar.html'], ['tramites.html'], ['datos.html'], ['solicitud.html?tipo=dictaminador'], ['solicitud.html?tipo=dictaminador', 'con errores'], ['verificar.html'],
    ['revision.html'], [`revisar.html?folio=${porClasificar.folio}`], [`revisar.html?folio=${porClasificar.folio}`, 'con errores'], [`revisar.html?folio=${noCumple.folio}`, 'rechazo'], [`revisar.html?folio=${porClasificar.folio}`, 'visor'],
    // «Grupos» paso a paso (24/10/2026): cada paso, el de un día (renovación) y los dos errores (sin curso, sin personas)
    ['grupos.html'], ['grupos.html?nuevo=1', 'sin curso'], ['grupos.html?curso=poda-nueva&paso=2'], ['grupos.html?curso=poda-renovacion&paso=2'], ['grupos.html?curso=poda-nueva&paso=3'],
    ['grupos.html?curso=poda-nueva&paso=3', 'sin personas'], ['grupos.html?curso=dictaminador-nueva&paso=4'], ['grupos.html?grupo=APD-G-2026-004&paso=3'], ['asistencia.html'], ['aplicar.html'], [`grupo.html?folio=${datos.grupo.find((g) => g.estado === 'en_integracion').folio}`], [`grupo.html?folio=${datos.grupo.find((g) => g.estado === 'en_curso').folio}`],
    [`asistencia.html?folio=${datos.grupo.find((g) => g.estado === 'en_curso' && g.fecha_inicio === '2026-12-07').folio}`], [`asistencia.html?folio=${datos.grupo.find((g) => g.estado === 'en_curso' && g.fecha_inicio === '2026-12-07').folio}`, 'sin marcar'],
    ['material.html'], ['material-personal.html'], ['perfil-personal.html'], ['ayuda.html'], ['ayuda.html?perfil=facturacion'], ['citas.html'], [`cotejo.html?folio=${conCita.folio}`], [`cotejo.html?folio=${conCita.folio}`, 'cita futura'], [`cotejo.html?folio=${conCita.folio}`, 'con errores'], [`cotejo.html?folio=${conCita.folio}`, 'factura'],
    ['solicitud.html', 'menú de pruebas'], ['cuenta.html', 'menú de pruebas'], ['entrar.html', 'menú de pruebas'],
    // Catálogos de empresas y carreras (15/12/2026)
    ['catalogos.html']];
  // «Cargar el documento correcto» de una cita en pausa, con la sesión de su persona (al final: cambia la sesión)
  const pausaHoy = datos.cita.find((x) => x.resultado === 'en_pausa' && x.programada_en.startsWith(datos.fecha_corte));
  const sCorregir = datos.solicitud.find((x) => x.id === pausaHoy.solicitud_id);
  pantallas.push([`corregir.html?folio=${sCorregir.folio}`], [`corregir.html?folio=${sCorregir.folio}`, 'con errores']);
  // Cancelación (P120) y reposición de la credencial (P140), sesión del 23/10/2026: las pantallas del personal y las de la
  // persona, con la sesión de quien está en cada paso (tercer elemento)
  const enPaso = (e) => datos.acreditacion.find((a) => a.id === datos.reposicion.find((r) => r.estado === e).acreditacion_id);
  const canc = datos.acreditacion.find((a) => a.cancelada_en);
  pantallas.push(['acreditaciones.html'], ['acreditacion.html?numero=PD-2026-K100&perfil=administracion'], ['acreditacion.html?numero=PD-2026-K100&perfil=administracion', 'diálogo de cancelación'],
    ['acreditacion.html?numero=PD-2026-K100&perfil=administracion', 'cancelación con errores'], [`acreditacion.html?numero=${canc.numero}`],
    [`acreditacion.html?numero=${enPaso('solicitada').numero}`], [`acreditacion.html?numero=${enPaso('solicitada').numero}`, 'acta con errores'],
    [`acreditacion.html?numero=${enPaso('acta_aceptada').numero}`], [`acreditacion.html?numero=${enPaso('acta_aceptada').numero}`, 'entrega con errores'],
    ['verificar.html', 'cancelada'],
    ['tramites.html', null, canc.solicitante_id], ['tramites.html', null, enPaso('con_observaciones').solicitante_id], ['tramites.html', null, enPaso('acta_aceptada').solicitante_id],
    [`reposicion.html?numero=${enPaso('repuesta').numero}`, null, enPaso('repuesta').solicitante_id], [`reposicion.html?numero=${enPaso('repuesta').numero}`, 'con errores', enPaso('repuesta').solicitante_id],
    [`reposicion.html?numero=${enPaso('con_observaciones').numero}`, null, enPaso('con_observaciones').solicitante_id]);
  for (const [url, estado, sesion] of pantallas) {
    if (sesion) await page.evaluate((id) => localStorage.setItem('apd.sesion', JSON.stringify({ id })), sesion);
    if (url.startsWith('corregir.html')) await page.evaluate((id) => localStorage.setItem('apd.sesion', JSON.stringify({ id })), sCorregir.solicitante_id);
    await page.goto(BASE + url);
    if (url.startsWith('corregir.html')) await page.waitForSelector('#formulario:not([hidden])');
    await page.waitForLoadState('networkidle');
    // La cita futura se atiende «como si fuera su día» (F2 A6), salvo cuando se revisa su aviso
    if (url.startsWith('cotejo.html') && estado !== 'cita futura' && await page.isVisible('[data-atender-simulada]')) await page.click('[data-atender-simulada]');
    // «Revisar», «Cita de cotejo» y «Crea tu cuenta» van por pasos (decisión de Liber del 24/10/2026): el rechazo se ve en
    // «Resultado»; los errores, al pulsar «Siguiente» en el primer paso. Cada paso se revisa aparte en SOLO=pasos.
    if (estado === 'rechazo') { await page.check('input[name="comprobante_confirma"][value="si"]'); await sigPaso(page); }
    else if (estado === 'menú de pruebas') { await page.click('.menu-pruebas-boton'); await page.click('dialog.menu-pruebas .menu-pruebas-mas summary'); await page.waitForSelector('dialog.menu-pruebas[open] [data-guardado]'); }
    else if (estado === 'factura') await cotejoHastaPago(page); else if (estado === 'sin marcar') await page.click('[data-guardar]');
    else if (estado === 'sin personas') {
      await soloA(page, []);
      await pulsaPaso(page, 'siguiente');
      await page.waitForSelector('[data-error-personas] .aviso');
    } else if (estado === 'sin curso') {
      await pulsaPaso(page, 'siguiente');
      await page.waitForSelector('#paso-curso .resumen-errores');
    }
    else if (estado === 'visor') {
      // En computadora el botón «Ver documento» va oculto (14/12/2026): el visor sigue al paso; en teléfono se pulsa
      const b = page.locator('[data-ver="comprobante_estudios"]').first();
      if (await b.isVisible()) await b.click(); else await b.evaluate((x) => x.click());
      await page.waitForSelector('.visor-lienzo');
    }
    else if (estado === 'cita futura') await page.waitForSelector('[data-futura]:not([hidden])');
    else if (estado === 'diálogo de cancelación' || estado === 'cancelación con errores') {
      await page.click('button:has-text("Cancelar acreditación")');
      await page.waitForSelector('#dlg-cancelar[open]');
      if (estado === 'cancelación con errores') { await page.click('#dlg-cancelar [data-accion="enviar"]'); await page.waitForSelector('#motivo-cancelar[aria-invalid="true"]'); }
    } else if (estado === 'acta con errores') { await page.click('#acta [data-accion="enviar"]'); await page.waitForSelector('#acta [aria-invalid="true"]'); }
    else if (estado === 'entrega con errores') { await page.click('#entrega [data-accion="enviar"]'); await page.waitForFunction(() => /\S/.test((document.querySelector('#entrega [data-campo="factura_xml"] .err') || {}).textContent || '')); }
    else if (estado === 'cancelada') {
      await page.fill('#numero', canc.numero);
      await page.click('[data-accion="enviar"]');
      await page.waitForSelector('[data-verificacion]:not([hidden])');
    }
    else if (estado) await page.click(/^(solicitud|cuenta|revisar|cotejo)\.html/.test(url) ? `${pasoVisible} [data-accion="siguiente"]` : '[data-accion="enviar"]');
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));
    await page.evaluate(axe); // por el protocolo del navegador: la política de contenido no deja scripts en línea
    // Cada violación con el marcado del elemento, para saber cuál es sin volver a correr. Sin excepciones (la barra fija de
    // elegidas de «Grupos», que pedía cuidar las casillas que quedaban debajo, ya no existe desde el 24/10/2026)
    const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations
      .map((x) => `${x.id} (${x.nodes.length}): ${x.nodes.map((n) => n.html.slice(0, 200)).join(' || ')}`));
    comprueba(v.length === 0, `[accesibilidad ${ancho} px] ${url}${estado ? ' ' + estado : ''}${v.length ? ': ' + v.join(', ') : ''}`);
  }
  await page.close();
}

/* ── Licencias (auditoría 2026-10-19, F3-02; decisión 10) ──
   El repositorio declara su licencia (P167: «Todos los derechos reservados» mientras decide la Secretaría) y cada archivo
   de terceros copiado en sitio/vendor está en el manifiesto con su huella y su licencia, y en LICENCIA.md. */
async function licencias() {
  const t = (m) => `[licencias] ${m}`;
  const { createHash } = await import('node:crypto');
  const lic = readFileSync(join(raiz, 'LICENCIA.md'), 'utf8');
  comprueba(/Todos los derechos reservados/.test(lic) && /P167/.test(lic), t('LICENCIA.md: «Todos los derechos reservados» y el pendiente P167'));
  const m = JSON.parse(readFileSync(join(raiz, 'sitio/vendor/MANIFIESTO.json'), 'utf8'));
  const enDisco = (d) => readdirSync(join(raiz, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? enDisco(`${d}/${e.name}`) : [`${d}/${e.name}`]));
  const archivos = enDisco('sitio/vendor').filter((f) => !f.endsWith('/MANIFIESTO.json')).map((f) => f.slice('sitio/vendor/'.length));
  const declarados = new Map(m.bibliotecas.flatMap((b) => b.archivos.map((a) => [a.ruta, a.sha256])));
  const sin = archivos.filter((f) => !declarados.has(f));
  const distintos = [...declarados].filter(([r, h]) => !archivos.includes(r) || createHash('sha256').update(readFileSync(join(raiz, 'sitio/vendor', r))).digest('hex') !== h).map(([r]) => r);
  comprueba(!sin.length && !distintos.length, t(`sitio/vendor: los ${archivos.length} archivos están en el manifiesto con su huella${sin.length ? '; sin declarar: ' + sin.join(', ') : ''}${distintos.length ? '; huella distinta o falta: ' + distintos.join(', ') : ''}`));
  const faltan = m.bibliotecas.filter((b) => !lic.includes(b.version) || !lic.includes(b.licencia)).map((b) => b.paquete);
  comprueba(!faltan.length, t(`LICENCIA.md lista cada biblioteca copiada con su versión y licencia${faltan.length ? '; faltan: ' + faltan.join(', ') : ''}`));
  const fuentes = readdirSync(join(raiz, 'sitio/formkit/fuentes'));
  comprueba(['Roboto', 'Cabin'].every((f) => fuentes.includes(`${f}-OFL.txt`) && lic.includes(`${f}-OFL.txt`)), t('las fuentes llevan su licencia y LICENCIA.md las lista'));
}

/* ── Política de contenido y de referente (auditoría 2026-10-19, B7-01; decisión 9) ──
   Las 21 páginas declaran la misma CSP estricta (sin 'unsafe-inline' ni 'unsafe-eval') y el referente same-origin,
   antes de cualquier recurso; y en el navegador nada la viola: cada página, el visor de PDF, la foto de la cuenta
   (vista previa y recodificación) y el examen. La genera herramientas/construir-sitio.mjs. */
async function politicaContenido(navegador) {
  const t = (m) => `[csp] ${m}`;
  const paginas = readdirSync(join(raiz, 'sitio')).filter((f) => f.endsWith('.html')).sort();
  const politicas = new Set();
  const malas = [];
  for (const p of paginas) {
    const h = readFileSync(join(raiz, 'sitio', p), 'utf8');
    const m = h.match(/^<!DOCTYPE html>\n<html[^>]*>\n<head>\n<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="([^"]+)">\n<meta name="referrer" content="same-origin">\n/);
    if (!m || (h.match(/Content-Security-Policy/g) || []).length !== 1) { malas.push(p); continue; }
    politicas.add(m[1]);
  }
  // 21 hasta la sesión del 23/10/2026, parte B: más «Acreditaciones», «Una acreditación» y «Reposición de tu credencial»
  // 25 desde los ajustes del equipo (25/10/2026): el inicio de Capacitación (capacitacion.html); 27 con el registro
  // asistido (25/10/2026); 26 sin él (decisión del 26/10/2026): se quita asistido.html y queda ventanilla.html («Consultar
  // un trámite»); 24 desde el 13/12/2026: se retiran espera.html y programar.html (respuesta 5 de Liber); 25 con «Configuración» (configuracion.html, 13/12/2026)
  // y 26 con «Documentos del trámite» (documento.html, 13/12/2026); 27 con «Entregar la credencial» (entregar.html, P203, 13/12/2026); 29 con «Facturación» y «Cargar la factura»
  // (facturacion.html y factura.html, bloque 3 de facturación, 13/12/2026); 30 con «Catálogos» (catalogos.html, 15/12/2026); 31 con «Mi perfil» (perfil-personal.html, 15/12/2026); 32 con «Ayuda» (ayuda.html, 16/12/2026)
  comprueba(paginas.length === 32 && !malas.length, t(`las ${paginas.length} páginas declaran la política y el referente justo después de charset${malas.length ? '; faltan: ' + malas.join(', ') : ''}`));
  /* Sin excepción desde el 21/12/2026: «Mis trámites» ya no lleva el mapa de Google dentro de la página (sólo el enlace a
     Google Maps junto al lugar), así que ninguna página permite marcos (frame-src) */
  const csp = [...politicas][0] || '';
  comprueba(politicas.size === 1 && /script-src 'self';/.test(csp) && /style-src 'self';/.test(csp) && /object-src 'none'/.test(csp) && /base-uri 'none'/.test(csp) && !/unsafe/.test(csp) && !/frame-src/.test(csp),
    t(`una sola política, estricta y sin marcos, en las ${paginas.length} páginas: «${csp}»`));
  const c = await navegador.newContext({ timezoneId: ZONA, viewport: { width: 390, height: 844 } });
  await c.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI || ''}`.trim())); });
  const pg = await c.newPage();
  const enConsola = [];
  pg.on('console', (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) enConsola.push(m.text().slice(0, 140)); });
  const violaciones = async () => (await pg.evaluate(() => window.__csp || [])).concat(enConsola.splice(0));
  const revisa = async (donde) => { const v = await violaciones(); comprueba(!v.length, t(`${donde}: sin violaciones${v.length ? ': ' + [...new Set(v)].slice(0, 3).join(' | ') : ''}`)); };
  await pg.goto(BASE + 'index.html');
  await pg.evaluate((id) => localStorage.setItem('apd.sesion', JSON.stringify({ id })), paraDictaminador.id);
  for (const p of paginas) { await pg.goto(BASE + p); await pg.waitForLoadState('networkidle'); await revisa(p); }
  // El visor de PDF (pdf.js y su worker)
  await pg.goto(BASE + `revisar.html?folio=${porClasificar.folio}`);
  await pg.click('[data-ver="comprobante_estudios"]'); // en el paso «Perfil» (revisión por pasos, 24/10/2026)
  await pg.waitForSelector('.visor-lienzo');
  await pg.waitForTimeout(500);
  await revisa('revisar con el visor de PDF abierto');
  // La foto de la cuenta: vista previa (blob:) y recodificación en lienzo
  await pg.evaluate(() => localStorage.removeItem('apd.sesion'));
  await pg.goto(BASE + 'cuenta.html');
  // La fotografía está en el tercer paso de «Crea tu cuenta» (24/10/2026)
  for (const [id, v] of [['nombre', NUEVA.nombre], ['primer_apellido', NUEVA.primer_apellido], ['segundo_apellido', NUEVA.segundo_apellido], ['curp', NUEVA.curp]]) await pg.fill(`#${id}`, v);
  await sigPaso(pg);
  for (const [id, v] of [['correo', 'csp@ejemplo.local'], ['correo2', 'csp@ejemplo.local'], ['telefono', '5500000077']]) await pg.fill(`#${id}`, v);
  await sigPaso(pg);
  await cargaFoto(pg);
  await revisa('cuenta con la fotografía cargada');
  // «Mis trámites» con cita (sólo el enlace a Google Maps, 21/12/2026): sin violación; un marco de Google se bloquea (frame-src)
  const conCitaId = conCita.solicitante_id;
  await pg.evaluate((id) => localStorage.setItem('apd.sesion', JSON.stringify({ id })), conCitaId);
  await pg.goto(BASE + 'tramites.html');
  await pg.waitForSelector('[data-lugar-sede]');
  await revisa('tramites con el lugar de la cita');
  await pg.goto(BASE + 'index.html');
  await pg.evaluate(() => { const f = document.createElement('iframe'); f.src = 'https://maps.google.com/maps?q=0,0&output=embed'; document.body.append(f); });
  await pg.waitForFunction(() => (window.__csp || []).length > 0, null, { timeout: 5000 }).catch(() => {});
  const bloqueado = (await violaciones()).filter((v) => /frame-src|child-src|default-src/.test(v) && /maps\.google\.com|Refused to frame/.test(v));
  comprueba(bloqueado.length >= 1, t(`index.html (sin la excepción) bloquea un marco de Google: ${bloqueado[0] || 'no lo bloqueó'}`));
  await c.close();
}

/* ── Lugar de la sede (decisión de Liber del 21/12/2026, sustituye el bloque «Dónde es» del 23/10/2026, P68; SOLO=mapa) ──
   «Mis trámites» dice dónde ir en el mismo renglón que lo pide: «Lugar de la cita», «Lugar del curso» y «Dónde recogerla»
   llevan la sede con su dirección, las referencias que falten y un solo enlace «Abrir en Google Maps» a las coordenadas del
   parámetro sede_mapa, que dice que se abre en otra pestaña. Ya no hay bloque «Dónde es», ni mapa dentro de la página, ni
   botón «Ver el mapa»: la página no pide nada a Google. Sin dirección, el lugar va «por confirmar» y sin enlace. Sin
   desborde a 320, 390 y 1280 px y axe sin violaciones. */
async function mapaSede(navegador) {
  const t = (m) => `[mapa] ${m}`;
  const param = (datos.parametro.find((x) => x.clave === 'sede_mapa') || {}).valor || '';
  const [lat, lng] = param.split(',');
  const nombre = (datos.parametro.find((x) => x.clave === 'sede') || {}).valor;
  // La dirección confirmada por Liber el 23/10/2026, sin la marca de las referencias, que siguen pendientes
  const direccion = 'Canal de Chalco s/n, colonia Ciénega Grande, Alcaldía Xochimilco';
  const PENDIENTE = 'Pendiente: referencias para llegar (puerta de acceso y transporte).';
  // A qué va a la sede cada solicitud, calculado aquí desde los datos (no desde la pantalla)
  const entregada = (s) => (datos.acreditacion.find((a) => a.solicitud_id === s.id) || {}).entregada_en;
  const aQueVa = (s) => {
    if (s.estado === 'validada_en_linea' && s.cita_en) return 'cita';
    if (s.estado === 'inscrita') {
      const ins = datos.inscripcion.find((i) => i.solicitud_id === s.id && i.activa);
      const g = ins && datos.grupo.find((x) => x.id === ins.grupo_id);
      return g && g.fecha_inicio && ['confirmado', 'en_curso'].includes(g.estado) ? 'curso' : null;
    }
    if (s.estado === 'aprobada') return 'entrega';
    if (s.estado === 'acreditada' && datos.acreditacion.some((a) => a.solicitud_id === s.id) && !entregada(s)) return 'entrega';
    return null;
  };
  // También va a la entrega quien tiene la reposición de su credencial con el acta aceptada (P140, sesión del 23/10/2026)
  const repone = (p, d) => (d.reposicion || []).filter((r) => r.estado === 'acta_aceptada' && d.acreditacion.some((a) => a.id === r.acreditacion_id && a.solicitante_id === p.id)).length;
  const lugaresDe = (p, d = datos) => d.solicitud.filter((s) => s.solicitante_id === p.id).map(aQueVa).filter(Boolean).concat(Array(repone(p, d)).fill('entrega'));
  const activas = datos.solicitante.filter((p) => p.estado === 'activa');
  const conLugar = (k) => activas.find((p) => { const l = lugaresDe(p); return l.length === 1 && l[0] === k; });
  const sinLugar = activas.find((p) => !lugaresDe(p).length && datos.solicitud.some((s) => s.solicitante_id === p.id));
  const RENGLON = { cita: 'Lugar de la cita', curso: 'Lugar del curso', entrega: 'Dónde recogerla' };

  const nuevo = async (ancho, alto, { sesion, datosDe } = {}) => {
    const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto }, reducedMotion: 'reduce' });
    if (sesion) await c.addInitScript((id) => { try { localStorage.setItem('apd.sesion', JSON.stringify({ id })); } catch (e) { /* sin almacenamiento */ } }, sesion);
    if (datosDe) await c.route('**/datos/ficticios.json*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(datosDe(structuredClone(datos))) }));
    await c.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI || ''}`.trim())); });
    const page = await c.newPage();
    const errores = [];
    const aGoogle = [];
    page.on('pageerror', (e) => errores.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error' || /Content Security Policy|Refused to/i.test(m.text())) errores.push(m.text().slice(0, 160)); });
    page.on('request', (q) => { if (/^https:\/\/(?:[a-z]+\.)?google\.com\//.test(q.url())) aGoogle.push(q.url()); });
    return { c, page, errores, aGoogle };
  };
  const abre = async (page) => {
    await page.goto(BASE + 'tramites.html');
    await page.waitForFunction(() => { const n = document.querySelector('[data-cargando]'); return n && !/Cargando/.test(n.textContent); });
  };
  const lee = (page) => page.evaluate(() => ({
    lugares: [...document.querySelectorAll('[data-lugar-sede]')].map((l) => {
      const a = l.querySelector('[data-mapa-abrir]');
      const r = l.getBoundingClientRect();
      const ficha = l.closest('.ficha');
      return { renglon: l.closest('.datos-par').querySelector('dt').textContent, direccion: l.querySelector('.lugar-direccion').textContent,
        pendiente: (l.querySelector('.datos-nota') || {}).textContent || '', alto: a ? a.getBoundingClientRect().height : 0,
        cabe: ficha ? r.right <= ficha.getBoundingClientRect().right + 0.5 : false,
        enlace: a && { href: a.getAttribute('href'), target: a.getAttribute('target'), rel: a.getAttribute('rel'), texto: a.textContent.replace(/\s+/g, ' ').trim() } };
    }),
    viejo: document.querySelectorAll('iframe, [data-mapa-ver], [data-mapa-sede], #t-donde').length,
    porConfirmar: [...document.querySelectorAll('.datos-por-confirmar')].map((d) => `${d.closest('.datos-par').querySelector('dt').textContent}: ${d.textContent}`),
    csp: (document.querySelector('meta[http-equiv="Content-Security-Policy"]') || {}).content || '', violaciones: window.__csp || [] }));
  const enlaceBueno = (e) => {
    const destino = e && e.href ? new URL(e.href) : null;
    return Boolean(destino && destino.origin === 'https://www.google.com' && destino.pathname === '/maps/search/' && destino.searchParams.get('query') === `${lat},${lng}`
      && destino.searchParams.get('api') === '1' && e.target === '_blank' && /noopener/.test(e.rel || '') && e.texto === 'Abrir en Google Maps (se abre en otra pestaña)');
  };

  // 1. Todas las personas con cuenta, en teléfono: un lugar con su enlace por cada cita, curso o entrega, y nada más
  {
    const { c, page, errores, aGoogle } = await nuevo(390, 844);
    await page.goto(BASE + 'index.html');
    const malas = [];
    const cuenta = { con: 0, sin: 0 };
    for (const p of activas) {
      await page.evaluate((id) => localStorage.setItem('apd.sesion', JSON.stringify({ id })), p.id);
      await abre(page);
      const r = await lee(page);
      const debe = lugaresDe(p).map((k) => RENGLON[k]).sort().join();
      cuenta[debe ? 'con' : 'sin']++;
      if (r.viejo || r.lugares.map((l) => l.renglon).sort().join() !== debe || !r.lugares.every((l) => enlaceBueno(l.enlace))) malas.push(`${p.curp} (${debe || 'nada'}: ${r.lugares.map((l) => l.renglon).join(', ') || 'sin lugar'})`);
    }
    comprueba(!malas.length && cuenta.con >= 3 && cuenta.sin >= 3 && !aGoogle.length && !errores.length,
      t(`las ${activas.length} personas con cuenta: el lugar con Google Maps sólo con cita, curso o entrega, sin «Dónde es» ni mapa en la página (${cuenta.con} con lugar, ${cuenta.sin} sin)${malas.length ? '; mal: ' + malas.slice(0, 4).join(', ') : ''}${errores.length ? '; consola: ' + errores.slice(0, 2).join(' | ') : ''}`));
    await c.close();
  }

  // 2. Cita, curso y entrega, en teléfono y en escritorio: dirección, referencias pendientes, un enlace y nada de Google
  for (const [ancho, alto] of [[320, 700], [390, 844], [1280, 900]]) {
    for (const k of ['cita', 'curso', 'entrega']) {
      const p = conLugar(k);
      if (!p) { mal(t(`no hay en los datos una persona sólo con ${k}`)); continue; }
      const { c, page, errores, aGoogle } = await nuevo(ancho, alto, { sesion: p.id });
      await abre(page);
      const r = await lee(page);
      const l = r.lugares[0] || {};
      const esperado = k === 'entrega' ? `Oficina del ${nombre}, ${direccion}` : `${nombre}, ${direccion}`;
      comprueba(r.lugares.length === 1 && l.renglon === RENGLON[k] && l.direccion === esperado && l.pendiente === PENDIENTE && enlaceBueno(l.enlace) && l.alto >= 44 && l.cabe && !r.viejo,
        t(`${k} a ${ancho} px: «${l.renglon}: ${l.direccion}», «${l.pendiente}» y «${l.enlace && l.enlace.texto}» (${Math.round(l.alto)} px) a ${param}`));
      comprueba(!/frame-src/.test(r.csp) && !aGoogle.length && !r.violaciones.length && !errores.length,
        t(`${k} a ${ancho} px: la página no pide nada a Google y su política no permite marcos${r.violaciones.length || errores.length ? ': ' + [...r.violaciones, ...errores].slice(0, 3).join(' | ') : ''}`));
      await sinDesborde(page, t(`${k} a ${ancho} px`));
      if (k === 'cita' && ancho !== 320) await captura(page, `lugar-cita-${ancho}`);
      await c.close();
    }
  }

  // 3. Cita y curso a la vez (dos solicitudes de la misma persona): cada tarjeta con su lugar y su enlace
  {
    const pCurso = conLugar('curso');
    const sCita = datos.solicitud.find((s) => aQueVa(s) === 'cita' && s.solicitante_id !== pCurso.id);
    const datosDe = (d) => { d.solicitud.find((s) => s.id === sCita.id).solicitante_id = pCurso.id; return d; };
    for (const ancho of [320, 390, 1280]) {
      const { c, page, errores } = await nuevo(ancho, 900, { sesion: pCurso.id, datosDe });
      await abre(page);
      const r = await lee(page);
      const fichas = await page.$$eval('[data-solicitudes] > .ficha', (l) => l.length);
      comprueba(fichas === 2 && r.lugares.map((l) => l.renglon).sort().join() === 'Lugar de la cita,Lugar del curso' && r.lugares.every((l) => enlaceBueno(l.enlace)) && !r.viejo && !errores.length,
        t(`cita y curso a la vez a ${ancho} px: ${fichas} tarjetas, cada una con su lugar y su enlace a Google Maps`));
      await sinDesborde(page, t(`cita y curso a ${ancho} px`));
      await c.close();
    }
  }

  // 4. Sin cita, curso ni entrega no hay lugar ni enlace; con sede_mapa y sede_direccion vacíos, el lugar por confirmar sin enlace
  {
    const { c, page, errores, aGoogle } = await nuevo(390, 844, { sesion: sinLugar.id });
    await abre(page);
    const r = await lee(page);
    comprueba(!r.lugares.length && !r.viejo && !aGoogle.length && !errores.length, t(`sin cita, curso ni entrega (${sinLugar.curp}): sin lugar, sin enlace y sin pedir nada a Google`));
    await c.close();
  }
  {
    const datosDe = (d) => { d.parametro.find((x) => x.clave === 'sede_mapa').valor = ''; d.parametro.find((x) => x.clave === 'sede_direccion').valor = '[pendiente] Dirección.'; return d; };
    const { c, page, errores } = await nuevo(390, 844, { sesion: conLugar('cita').id, datosDe });
    await abre(page);
    const r = await lee(page);
    const linea = r.porConfirmar.find((x) => x.startsWith('Lugar de la cita')) || '';
    comprueba(!r.lugares.length && !r.viejo && linea === `Lugar de la cita: ${nombre}Por confirmar: dirección y referencias para llegar.` && !errores.length,
      t(`con sede_mapa y sede_direccion vacíos: «${linea}», sin enlace`));
    await c.close();
  }

  // 5. axe sobre «Mis trámites» con cita y curso a la vez, en teléfono y en escritorio
  if (process.env.AXE) {
    const axe = readFileSync(process.env.AXE, 'utf8');
    const pCurso = conLugar('curso');
    const sCita = datos.solicitud.find((s) => aQueVa(s) === 'cita' && s.solicitante_id !== pCurso.id);
    const datosDe = (d) => { d.solicitud.find((s) => s.id === sCita.id).solicitante_id = pCurso.id; return d; };
    for (const [ancho, alto] of [[390, 844], [1280, 900]]) {
      const { c, page } = await nuevo(ancho, alto, { sesion: pCurso.id, datosDe });
      await abre(page);
      await page.evaluate(axe);
      const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] }))
        .violations.map((x) => `${x.id} (${x.nodes.length}): ${x.nodes.map((n) => n.html.slice(0, 160)).join(' || ')}`));
      comprueba(!v.length, t(`axe a ${ancho} px con cita y curso: sin violaciones${v.length ? ': ' + v.join(', ') : ''}`));
      await c.close();
    }
  } else console.log('OMITIDO  [mapa] axe: falta AXE=<ruta a axe.min.js del estándar>');
}

/* ── Limpieza del código (auditoría 2026-10-19, R4-07, A4-01 y R4-08) ──
   Sin clases de apd.css que nada usa, sin nombres exportados por APD y APD_PERSONAL que nadie usa fuera de su archivo
   (salvo los que se usan dentro), y las horas y los instructores de grupo.html y grupos.html (antes programar.html) iguales. */
async function limpieza(navegador) {
  const t = (m) => `[limpieza] ${m}`;
  const leer = (r) => readFileSync(join(raiz, r), 'utf8');
  const app = readdirSync(join(raiz, 'sitio/app')).filter((f) => f.endsWith('.js')).map((f) => `sitio/app/${f}`);
  const paginas = readdirSync(join(raiz, 'sitio')).filter((f) => f.endsWith('.html')).map((f) => `sitio/${f}`);
  // Las pantallas, el código del proyecto y el del estándar (que arma parte del marcado), sin vendor
  const estandar = (d) => readdirSync(join(raiz, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === 'vendor' ? [] : estandar(`${d}/${e.name}`)) : e.name.endsWith('.js') ? [`${d}/${e.name}`] : []));
  const fuentes = [...app, ...paginas, ...estandar('sitio/formkit')].map(leer).join('\n');
  const css = leer('sitio/app/apd.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const clases = [...new Set([...css.matchAll(/\.(-?[a-zA-Z_][\w-]*)/g)].map((m) => m[1]))];
  const usada = (c) => new RegExp(`(?<![\\w-])${c}(?![\\w-])`).test(fuentes);
  const sinUso = clases.filter((c) => !usada(c));
  comprueba(!sinUso.length, t(`apd.css sin clases que nada usa${sinUso.length ? ': ' + sinUso.join(', ') : ''}`));
  // Exportados: se usan fuera de su archivo, o están en la lista de los que se usan sólo dentro
  const DENTRO = { APD: ['fechaPegada', 'activa'], APD_PERSONAL: ['proximosDe', 'retiraGrupo'] };
  for (const [archivo, global, alias] of [['sitio/app/apd.js', 'APD', '(?:APD|window\\.APD)'], ['sitio/app/personal.js', 'APD_PERSONAL', '(?:APD_PERSONAL|P)']]) {
    const propio = leer(archivo);
    const m = propio.match(new RegExp(`global\\.${global} = \\{([\\s\\S]*?)\\};`));
    const nombres = m[1].split(',').map((x) => x.trim().split(':')[0].trim()).filter(Boolean);
    const otros = [...app.filter((f) => f !== archivo), ...paginas, ...readdirSync(join(raiz, 'herramientas')).filter((f) => f.endsWith('.mjs')).map((f) => `herramientas/${f}`)].map(leer).join('\n');
    const sinUsoJs = nombres.filter((n) => !DENTRO[global].includes(n) && !new RegExp(`${alias}\\.${n}\\b|\\{[^}]*\\b${n}\\b[^}]*\\}\\s*=\\s*${alias}\\b`).test(otros));
    comprueba(!sinUsoJs.length, t(`${global}: cada nombre exportado se usa fuera de su archivo${sinUsoJs.length ? '; sin uso: ' + sinUsoJs.join(', ') : ''}`));
  }
  // R4-08: las listas cerradas de horas e instructores se quedan en el HTML (de ahí sale el esquema del servidor), pero
  // son las mismas en la ficha del grupo y en «Grupos» (paso 4; antes «Programar»), y los instructores, los de APD_PERSONAL
  const c = await navegador.newContext({ timezoneId: ZONA });
  const pg = await c.newPage();
  // Desde los ajustes del equipo (25/10/2026) la lista de instructores sólo está en la ficha del grupo (la usa el área de
  // Instructores y Capacitación); «Grupos» ya no la tiene. Se compara con los instructores de APD_PERSONAL.
  await pg.goto(BASE + 'grupos.html?curso=dictaminador-nueva&paso=4');
  await pg.waitForSelector('#armar[data-formkit="listo"]', { state: 'attached' });
  const enGrupos = await pg.locator('#instructor').count();
  await pg.goto(BASE + 'grupo.html?folio=APD-G-2026-005&perfil=capacitacion');
  await pg.waitForSelector('#confirmar:not([hidden])');
  const lista = await pg.evaluate(() => [...document.querySelectorAll('#instructor option')].filter((o) => o.value).map((o) => o.value));
  // La hora del curso es fija (decisión de Liber del 24/10/2026): la ficha de un grupo por confirmar la dice como dato
  const horario = await pg.textContent('[data-horario]');
  comprueba(horario === 'Horario: de 9:00 a 15:00, de lunes a viernes.' && await pg.locator('#hora_entrada').count() === 0, t(`ficha del grupo: sin menú de hora y con el horario como dato («${horario}»)`));
  // La ficha agrega al nombre si está libre esas fechas: se compara que cada opción empiece con el nombre de su cuenta
  const nombresIguales = await pg.$$eval('#instructor option', (l) => l.filter((o) => o.value).every((o) => o.textContent.startsWith(APD_PERSONAL.nombreInstructor(o.value))) && l.length > 1);
  const deP = await pg.evaluate(() => APD_PERSONAL.INSTRUCTORES.map((i) => i.usuario));
  comprueba(enGrupos === 0 && JSON.stringify(lista) === JSON.stringify(deP) && nombresIguales,
    t('instructores: sólo en la ficha del grupo (no en «Grupos»), los mismos de APD_PERSONAL.INSTRUCTORES'));
  comprueba(!/const MESES = \[/.test(leer('sitio/app/grupos.js')) && !/nombreCurso/.test(fuentes), t('sin copias de MESES ni de nombreCurso (APD.MESES, APD.cursoLargo)'));
  await c.close();
  await estandarAlDia();
}

// ── Estándar de formularios 1.5.1 (auditoría 2026-10-19, bloque 4): lo que el estándar ya resuelve no se rodea en el
// proyecto (P126, P130, P131, P134, P135, P145, P148) y el proyecto no usa textos que el estándar retiró ──
async function estandarAlDia() {
  const t = (m) => `[estándar 1.5.1] ${m}`;
  const leer = (r) => readFileSync(join(raiz, r), 'utf8');
  const paginas = readdirSync(join(raiz, 'sitio')).filter((f) => f.endsWith('.html'));
  const app = readdirSync(join(raiz, 'sitio/app')).filter((f) => f.endsWith('.js')).map((f) => leer(`sitio/app/${f}`)).join('\n');
  comprueba(/versión 1\.9\.1 del /.test(leer('sitio/formkit/LEEME.md')), t('sitio/formkit es la copia de la 1.9.1 (bloque 165, 19/12/2026)'));
  // P130: el <img> del logotipo dice el tamaño real del archivo (477 × 96), en todas las páginas
  const png = readFileSync(join(raiz, 'sitio/formkit/imagenes/logotipo-sedema.png'));
  const [ancho, alto] = [png.readUInt32BE(16), png.readUInt32BE(20)];
  const malas = paginas.filter((p) => { const m = leer(`sitio/${p}`).match(/<img class="cabecera-logo"[^>]*>/); return !m || !m[0].includes(`width="${ancho}" height="${alto}"`); });
  comprueba(ancho === 477 && alto === 96 && !malas.length, t(`P130: logotipo de ${ancho} × ${alto} y el mismo tamaño en el <img> de las ${paginas.length} páginas${malas.length ? '; distinto en: ' + malas.join(', ') : ''}`));
  // Reglas de apd.css que el estándar ya trae: etiquetas de estado (P126), bajadas (P134), chips fijos (P135), tablas (P145)
  const css = leer('sitio/app/apd.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const sobran = [
    [/(^|\})\s*\.estado\s*\{/, '.estado'], [/\.tabla-bandeja \.estado/, '.tabla-bandeja .estado'], [/\.chip-fijo/, '.chip-fijo'],
    [/\.bajada[^{]*\{[^}]*max-width:\s*none/, '.bajada max-width: none'], [/\.tabla-bandeja \.(tabla-valor|mono|btn|btn-enlace)\b/, '.tabla-bandeja .tabla-valor/.mono/.btn']
  ].filter(([re]) => re.test(css)).map(([, n]) => n);
  comprueba(!sobran.length, t(`apd.css no repite lo que el estándar ya resuelve${sobran.length ? '; sobra: ' + sobran.join(', ') : ''}`));
  // P131 y P134: los avisos son FormKit.aviso y las líneas de datos, .linea-datos (sin APD.aviso ni APD.meta)
  comprueba(!/APD\.aviso\(|APD\.meta\(/.test(app) && !/\n\s*function (aviso|meta)\(/.test(leer('sitio/app/apd.js')), t('P131 y P134: sin APD.aviso ni APD.meta'));
  // P148: el borrador de la solicitud es el del núcleo, con el almacén de la prueba como proveedor de archivos
  comprueba(/borradorArchivos/.test(leer('sitio/app/config-solicitud.js')) && !/localStorage\.setItem/.test(leer('sitio/app/solicitud.js')), t('P148: el borrador de la solicitud es el del núcleo, con proveedor de archivos'));
  // 1.5.1: «sesionExpira» se retiró del estándar; el proyecto no lo define
  comprueba(!/sesionExpira\s*:/.test(leer('sitio/app/mensajes-usted.js')), t('1.5.1: mensajes-usted.js no define «sesionExpira» (retirado)'));
}

/* Una foto JPG como la de un teléfono, con su ubicación en el EXIF (GPS: 19° 25′ N, 99° 8′ W). El navegador hace el JPG
   (canvas) y aquí se le agrega el segmento APP1 «Exif» con un IFD GPS (TIFF big-endian). Es ruido muy comprimido: al
   recodificarla pesa más que la original, el caso en que la 1.4.1 guardaba la original con su ubicación (P127). */
function exifConGps() {
  const b = [];
  const u16 = (n) => b.push((n >> 8) & 255, n & 255);
  const u32 = (n) => { u16(Math.floor(n / 65536)); u16(n % 65536); };
  const racional = (n, d) => { u32(n); u32(d); };
  b.push(0x4D, 0x4D); u16(42); u32(8); // cabecera TIFF; IFD0 en 8
  u16(1); u16(0x8825); u16(4); u32(1); u32(26); u32(0); // IFD0: GPSInfo → IFD GPS en 26
  u16(4); // IFD GPS: latitud N y longitud W, cada una con tres racionales (80 y 104)
  u16(1); u16(2); u32(2); b.push(0x4E, 0, 0, 0);
  u16(2); u16(5); u32(3); u32(80);
  u16(3); u16(2); u32(2); b.push(0x57, 0, 0, 0);
  u16(4); u16(5); u32(3); u32(104);
  u32(0);
  racional(19, 1); racional(25, 1); racional(36, 1);
  racional(99, 1); racional(8, 1); racional(2, 1);
  const tiff = Buffer.from(b);
  const largo = 2 + 6 + tiff.length;
  return Buffer.concat([Buffer.from([0xFF, 0xE1, largo >> 8, largo & 255]), Buffer.from('Exif\0\0', 'latin1'), tiff]);
}
async function jpgConGps(page) {
  const datosUrl = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 400; c.height = 500;
    const x = c.getContext('2d'); const img = x.createImageData(400, 500);
    let semilla = 7; const azar = () => { semilla = (semilla * 1103515245 + 12345) % 2147483648; return semilla % 256; };
    for (let i = 0; i < img.data.length; i += 4) { img.data[i] = azar(); img.data[i + 1] = azar(); img.data[i + 2] = azar(); img.data[i + 3] = 255; }
    x.putImageData(img, 0, 0);
    return c.toDataURL('image/jpeg', 0.08);
  });
  const jpg = Buffer.from(datosUrl.split(',')[1], 'base64');
  return { name: 'foto-telefono.jpg', mimeType: 'image/jpeg', buffer: Buffer.concat([jpg.subarray(0, 2), exifConGps(), jpg.subarray(2)]) };
}
const tieneExif = (bytes) => Buffer.from(bytes).includes(Buffer.from('Exif\0\0', 'latin1'));

// ── Estándar 1.5.1 en pantalla (bloque 4 de la auditoría del 19/10/2026), en teléfono y escritorio: etiquetas de estado
// largas (P126), foto sin ubicación (P127), hora en 24 horas (P128), RFC con Ñ (P129), avisos con pasos y enlaces (P131),
// líneas de datos y bajadas (P134), motivos frecuentes (P135) y tablas (P145) ──
async function estandarPantallas(navegador, ancho, alto, sufijo) {
  const t = (m) => `[estándar 1.5.1 ${sufijo}] ${m}`;
  const c = await navegador.newContext({ timezoneId: ZONA, viewport: { width: ancho, height: alto } });
  const pg = await c.newPage();
  const errores = [];
  pg.on('console', (m) => { if (m.type() === 'error') errores.push(`${pg.url()} · ${m.text()}`); });
  pg.on('pageerror', (e) => errores.push(`${pg.url()} · ${e.message}`));
  // Salir de un formulario a medias (el cotejo) pregunta antes de salir: aquí se sale
  pg.on('dialog', (d) => d.accept().catch(() => {}));
  const escritorio = ancho >= 760;
  // Una etiqueta de estado larga: se parte en renglones en teléfono, sin ensanchar su tarjeta ni la página
  const etiquetaLarga = async (sel, donde) => {
    const r = await pg.evaluate((s) => {
      const e = [...document.querySelectorAll(s)].find((x) => x.offsetParent !== null);
      if (!e) return null;
      const texto = [...e.childNodes].reverse().find((n) => n.nodeType === 3 && n.textContent.trim());
      (texto || e).textContent = 'Confirmado · no inició · la Dirección de Infraestructura Verde lo revisa con el instructor';
      // Dentro de una tabla que se desplaza a lo ancho (.tabla-marco), la fila puede pasar de la orilla: cuenta la orilla del
      // marco, que es lo que se ve (con el menú lateral del 14/12/2026 la tabla empieza 56 px más a la derecha)
      const marco = e.closest('.tabla-marco');
      const caja = (marco && /auto|scroll/.test(getComputedStyle(marco).overflowX) ? marco : null) || e.closest('.plan-grupo, .plan-persona, tr, .tarjeta') || e.parentElement;
      const rects = [...e.getClientRects()];
      return { renglones: Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight || 20)), ancho: e.getBoundingClientRect().width,
        caja: caja.getBoundingClientRect().right, pantalla: document.documentElement.clientWidth, desborde: document.documentElement.scrollWidth > window.innerWidth + 1, rects: rects.length };
    }, sel);
    comprueba(r && !r.desborde && r.caja <= r.pantalla + 1 && (escritorio || r.renglones >= 2),
      t(`P126: en ${donde}, una etiqueta de estado larga ${escritorio ? 'no ensancha su tarjeta' : 'se parte en renglones y no ensancha su tarjeta ni la página'} (${JSON.stringify(r)})`));
  };
  await pg.goto(BASE + 'grupos.html?curso=poda-nueva');
  await aProgramados(pg);
  await pg.waitForSelector('[data-programados] .tabla .estado');
  await etiquetaLarga('[data-programados] .tabla .estado', '«Grupos programados»');
  await captura(pg, `151-grupos-etiqueta-larga-${sufijo}`);
  await pg.goto(BASE + 'grupos.html?curso=poda-nueva&paso=3');
  await pg.waitForSelector('.plan-persona');
  // «En espera» es la espera del paso 3 de «Grupos»; si nadie trae etiqueta, se le pone una a la primera fila
  await pg.evaluate(() => { const f = document.querySelector('.plan-persona'); if (f && !f.querySelector('.estado')) f.querySelector('.plan-persona-nombre, span').after(APD.estado('Prioritaria', 'pend')); });
  await etiquetaLarga('.plan-persona .estado', '«En espera» (paso 3 de «Grupos»)');
  await captura(pg, `151-espera-etiqueta-larga-${sufijo}`);
  // P145 y P126: en la tabla de computadora, botones, folios y etiquetas no se parten
  await pg.goto(BASE + 'revision.html');
  await pg.waitForSelector('[data-filas] tr');
  const tabla = await pg.evaluate(() => {
    const ws = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null).map((e) => getComputedStyle(e).whiteSpace);
    return { mono: ws('.tabla .tipo-acr'), btn: ws('.tabla .btn, .tabla .btn-enlace'), estado: ws('.tabla .estado') };
  });
  const todos = (l, v) => l.length > 0 && l.every((x) => x === v);
  comprueba(escritorio ? todos(tabla.mono, 'nowrap') && todos(tabla.btn, 'nowrap') && todos(tabla.estado, 'nowrap') : tabla.estado.length > 0 && tabla.estado.every((x) => x !== 'nowrap'),
    t(`P145 y P126: en «Pendientes de revisión documental» ${escritorio ? 'insignias, botones y etiquetas no se parten' : 'la etiqueta de la tarjeta sí se parte'} (${JSON.stringify(Object.fromEntries(Object.entries(tabla).map(([k, v]) => [k, [...new Set(v)]])))})`));
  await captura(pg, `151-solicitudes-por-revisar-${sufijo}`);

  // P134: líneas de datos con .linea-datos; cada dato entero, y en un renglón cuando cabe
  const lineas = async (donde) => {
    const r = await pg.evaluate(() => [...document.querySelectorAll('.linea-datos')].filter((e) => e.offsetParent !== null).map((e) => {
      const items = [...e.querySelectorAll('.linea-datos-item')];
      const tops = new Set(items.map((i) => Math.round(i.getBoundingClientRect().top)));
      // Desde la 1.9.0 (P187) cada dato es inline-block: pasa entero al renglón siguiente y sólo se parte por dentro el que
      // no cabe ni en un renglón completo. Partido = ocupa más de un renglón aunque entero cabría en la línea.
      const partidos = items.filter((i) => {
        const alto = i.getBoundingClientRect().height, renglon = parseFloat(getComputedStyle(i).lineHeight) || 20;
        if (alto <= renglon * 1.5) return false;
        const antes = i.style.whiteSpace; i.style.whiteSpace = 'nowrap'; const entero = i.getBoundingClientRect().width; i.style.whiteSpace = antes;
        return entero <= e.clientWidth;
      }).length;
      const r = document.createRange(); r.selectNodeContents(e);
      const necesita = items.reduce((s, i) => s + i.getBoundingClientRect().width, 0) + (items.length - 1) * 12;
      return { items: items.length, renglones: tops.size, partidos, cabe: necesita <= e.getBoundingClientRect().width, texto: e.textContent.trim().slice(0, 60) };
    }));
    const malas = r.filter((x) => x.partidos || (x.cabe && x.renglones > 1));
    comprueba(r.length > 0 && !malas.length, t(`P134: en ${donde}, ${r.length} línea(s) de datos con cada dato entero y en un renglón cuando cabe${malas.length ? '; mal: ' + JSON.stringify(malas) : ''}`));
    return r;
  };
  const porRevisar = datos.solicitud.find((s) => s.estado === 'enviada');
  await pg.goto(BASE + `revisar.html?folio=${porRevisar.folio}`);
  // Desde 1024 px la línea de la cabeza es la corta de la franja de contexto (escritorio, parte A, 25/10/2026); desde 1280 px
  // va debajo de la persona, en la columna de los pasos (sin franja, 19/12/2026)
  await pg.waitForSelector('[data-cabeza] .linea-datos:visible, .persona-lateral-caso .linea-datos:visible');
  await lineas('la revisión documental');
  // P135: motivos frecuentes completos (un renglón cada uno, sin encogerse) y al pasar el cursor sólo cambia el borde
  const doc = await pg.$eval('[data-doc]:not([hidden]) input[value="con_observacion"]', (i) => i.name);
  await marcar(pg, `input[name="${doc}"][value="con_observacion"]`);
  const chip = `[data-campo="${doc.replace('decision_', 'observacion_')}"] .chip-fijo`;
  await pg.waitForSelector(chip);
  const chips = await pg.$$eval(chip, (l) => l.map((b) => { const r = document.createRange(); r.selectNodeContents(b); return { texto: b.textContent.trim(), renglones: new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size, encoge: getComputedStyle(b).flexShrink }; }));
  const antes = await pg.$eval(chip, (b) => [getComputedStyle(b).backgroundColor, getComputedStyle(b).borderColor]);
  await pg.hover(chip);
  await pg.waitForTimeout(250);
  const encima = await pg.$eval(chip, (b) => [getComputedStyle(b).backgroundColor, getComputedStyle(b).borderColor]);
  comprueba(chips.length === 5 && chips.every((x) => x.renglones === 1 && x.encoge === '0') && antes[0] === encima[0] && antes[1] !== encima[1],
    t(`P135: los ${chips.length} motivos frecuentes van completos en un renglón y al pasar el cursor sólo cambia el borde (${JSON.stringify({ largos: chips.filter((x) => x.renglones > 1).map((x) => x.texto), fondo: [antes[0], encima[0]], borde: [antes[1], encima[1]] })})`));
  await pg.mouse.move(0, 0);
  await captura(pg, `151-revision-documental-${sufijo}`);
  await abreCotejo(pg, conCita.folio);
  await lineas('el cotejo');
  // P129: el RFC conserva la Ñ. Desde el bloque 3 de facturación (D5) la factura se carga en «Cargar la factura» y el RFC se
  // lee de su XML: la lectura lo conserva con su Ñ (la base también: probar-reglas)
  const sF = datos.solicitud.find((x) => x.estado === 'lista_para_curso' && !x.factura_id);
  await pg.goto(BASE + `factura.html?folio=${sF.folio}`);
  await pg.waitForSelector('#factura:not([hidden])');
  await lineas('«Cargar la factura»');
  await cargaFactura(pg, { rfc: 'MUÑO800101AB1', nombre: 'MUÑOZ EJEMPLO' });
  await pg.waitForSelector('[data-factura-leida]:not([hidden]) .linea-datos');
  const leida = await pg.textContent('[data-factura-leida]');
  comprueba(leida.includes('MUÑO800101AB1') && !leida.includes('MUNO800101AB1'), t(`P129: un RFC con Ñ se conserva al leer el XML de la factura (${leida.trim().slice(0, 60)})`));
  await pg.$eval('[data-factura-leida]', (e) => e.scrollIntoView({ block: 'center' }));
  await pg.screenshot({ path: CAPTURAS ? join(CAPTURAS, `151-factura-rfc-enie-${sufijo}.png`) : undefined }).catch(() => {});
  await pg.goto(BASE + `citas.html?dia=${conCita.cita_en.slice(0, 10)}`);
  await pg.waitForSelector('[data-filas] tr:not([hidden])');
  await captura(pg, `151-citas-${sufijo}`);
  await pg.goto(BASE + 'grupo.html?folio=APD-G-2026-005');
  await pg.waitForSelector('[data-bajada] .linea-datos');
  await lineas('la ficha del grupo');
  await pg.goto(BASE + 'asistencia.html?folio=APD-G-2026-003');
  await pg.waitForSelector('[data-bajada] .linea-datos');
  await lineas('«Asistencia»');
  await captura(pg, `151-asistencia-${sufijo}`);
  await pg.goto(BASE + 'grupos.html?curso=dictaminador-nueva&paso=4');
  // Desde 1024 px, lo elegido va en el panel «Tu grupo» y la línea de arriba del paso no se ve (acomodo de escritorio,
  // parte B, 25/10/2026): la línea se revisa donde se ve
  if (ancho < 1024) {
    await pg.waitForSelector('[data-eleccion] .linea-datos');
    await lineas('«Grupos» (lo elegido en el paso a paso)');
  } else await pg.waitForSelector('[data-resumen] .datos');
  await captura(pg, `151-grupos-${sufijo}`);

  // P131: avisos con pasos (secuencia numerada) y con enlace, en div.aviso-texto, con el icono de su tono
  const aviso = (sel) => pg.$eval(sel, (a) => ({ cuerpo: a.querySelector('.aviso-texto') && a.querySelector('.aviso-texto').tagName, icono: Boolean(a.querySelector(':scope > svg.icono')),
    pasos: a.querySelectorAll('ol.secuencia > li.secuencia-item').length, enlaces: a.querySelectorAll('.aviso-texto a').length, titulo: (a.querySelector('.aviso-titulo') || {}).textContent }));
  // Desde el 16/12/2026 un grupo que recibe ya no lleva aviso («Completando …»): el de un grupo que ya no recibe, sí
  const terminado = datos.grupo.find((g) => g.estado === 'concluido');
  await pg.goto(BASE + `grupos.html?grupo=${terminado.folio}`);
  await pg.waitForSelector('[data-modo-grupo] .aviso');
  const conEnlace = await aviso('[data-modo-grupo] .aviso');
  comprueba(conEnlace.cuerpo === 'DIV' && conEnlace.icono && conEnlace.enlaces === 1, t(`P131: el aviso «… ya no recibe personas» lleva su enlace en div.aviso-texto, con icono (${JSON.stringify(conEnlace)})`));
  await captura(pg, `151-aviso-con-enlace-${sufijo}`);
  const sinPago = await pg.evaluate(async () => { const d = await APD.cargar(); const s = d.solicitud.find((x) => x.estado === 'validada_en_linea' && x.cita_motivo === 'sin_pago'); return s ? d.solicitante.find((p) => p.id === s.solicitante_id).curp : null; });
  await entra(pg, sinPago);
  const conPasos = await aviso('.aviso:has(ol.secuencia)');
  comprueba(conPasos.cuerpo === 'DIV' && conPasos.icono && conPasos.pasos === 3 && /comprobante de pago/.test(conPasos.titulo), t(`P131: «No presentaste tu comprobante de pago» lleva sus 3 pasos en una secuencia numerada (${JSON.stringify(conPasos)})`));
  await pg.$eval('.aviso:has(ol.secuencia)', (e) => e.scrollIntoView({ block: 'center' }));
  await captura(pg, `151-aviso-con-pasos-${sufijo}`);
  await pg.click('[data-sesion] button');

  // P127 y P128: «Crea tu cuenta» con una foto JPG con su ubicación: se agrega y lo que se guarda no lleva EXIF; el acuse
  // dice la hora en 24 horas
  const foto = await jpgConGps(pg);
  // «Crea tu cuenta» por pasos (decisión de Liber del 24/10/2026)
  await pg.goto(BASE + 'cuenta.html');
  await pg.fill('#nombre', NUEVA.nombre);
  await pg.fill('#primer_apellido', NUEVA.primer_apellido);
  await pg.fill('#segundo_apellido', NUEVA.segundo_apellido);
  await pg.fill('#curp', NUEVA.curp);
  await sigPaso(pg);
  await pg.fill('#correo', `${NUEVA.curp.toLowerCase()}@ejemplo.local`);
  await pg.fill('#correo2', `${NUEVA.curp.toLowerCase()}@ejemplo.local`);
  await pg.fill('#telefono', '0000000077');
  await sigPaso(pg);
  await pg.setInputFiles('[data-campo="foto"] [data-archivos] > input[type="file"]:not([data-entrada-camara])', foto);
  const agregada = await pg.waitForSelector('[data-campo="foto"] .lista-arch li[data-estado="listo"]', { timeout: 8000 }).then(() => true, () => false);
  await captura(pg, `151-cuenta-foto-con-gps-${sufijo}`);
  await sigPaso(pg);
  await pg.fill('#contrasena', 'una frase larga de prueba');
  await pg.fill('#contrasena2', 'una frase larga de prueba');
  await marcaCasillas(pg);
  await pulsaEnviar(pg);
  await pg.waitForSelector('[data-acuse]:not([hidden])');
  const guardada = await pg.evaluate(async (curp) => { const r = await APD_ARCHIVOS_PRUEBA.foto(curp); return r && r.blob ? [...new Uint8Array(await r.blob.arrayBuffer())] : null; }, NUEVA.curp);
  comprueba(tieneExif(foto.buffer) && agregada && guardada && guardada[0] === 0xFF && guardada[1] === 0xD8 && !tieneExif(guardada),
    t(`P127: una foto JPG con su ubicación (EXIF con GPS) se agrega y se guarda como JPG sin EXIF (${guardada ? `${guardada.length} bytes, EXIF: ${tieneExif(guardada) ? 'sí' : 'no'}` : 'no se guardó'})`));
  const recibida = (await pg.textContent('[data-acuse-fecha]')) || '';
  comprueba(/\b([01]\d|2[0-3]):[0-5]\d\b/.test(recibida) && !/[ap]\.\s?m\./.test(recibida), t(`P128: el acuse de «Crea tu cuenta» dice la hora en 24 horas («${recibida.trim()}»)`));
  // La fecha del borrador y del acuse salen de la misma función del núcleo: zona de la Ciudad y 24 horas
  const reloj = await pg.evaluate(() => FormKit.utilidades.fechaHora('2026-10-18T05:27:00Z'));
  comprueba(/17 de octubre de 2026/.test(reloj) && /23:27/.test(reloj) && !/[ap]\.\s?m\./.test(reloj), t(`P128: FormKit.utilidades.fechaHora escribe la hora de la Ciudad en 24 horas («${reloj}»)`));
  await captura(pg, `151-cuenta-acuse-${sufijo}`);
  comprueba(!errores.length, t(`sin errores en la consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
  await c.close();
}

/* ── Foco y accesibilidad (auditoría de seguimiento del 2026-10-20, bloque 1 de su plan de corrección) ──
   Cada prueba repite, en pequeño, el guion del revisor que encontró la falla (docs/auditoria-2026-10-20/guiones/ri y r3).
   Elemento oculto por completo: los cinco puntos (centro y esquinas) caen en algo fijo o pegajoso que no lo contiene. */
const ocultoPorFijo = () => {
  const a = document.activeElement;
  if (!a || a === document.body) return null;
  const fijos = [...document.querySelectorAll('body *')].filter((x) => /fixed|sticky/.test(getComputedStyle(x).position) && !x.contains(a) && x.checkVisibility());
  const r = a.getBoundingClientRect();
  const puntos = [[r.left + r.width / 2, r.top + r.height / 2], [r.left + 1, r.top + 1], [r.right - 1, r.top + 1], [r.left + 1, r.bottom - 1], [r.right - 1, r.bottom - 1]];
  const dentro = puntos.filter(([x, y]) => x >= 0 && y >= 0 && x < innerWidth && y < innerHeight);
  const tapados = dentro.filter(([x, y]) => { const e = document.elementFromPoint(x, y); return e && fijos.some((f) => f.contains(e)); });
  return { total: dentro.length > 0 && tapados.length === dentro.length, tapados: tapados.length, puntos: dentro.length, casilla: a.matches('.plan-casilla') };
};
const dosCuadros = (page) => page.evaluate(() => new Promise((listo) => requestAnimationFrame(() => requestAnimationFrame(listo))));
/* Observador de regiones vivas (el de guiones/ri/gestion-foco.mjs): cada vez que el texto propio de una región viva
   (aria-live, role status/alert/log, <output>) cambia a algo no vacío, se anota con la marca de la acción en curso. Se
   inyecta antes de cargar la página; window.__vivasMarca = n marca la acción n. */
function observadorVivas() {
  const SEL = '[aria-live]:not([aria-live="off"]),[role="status"],[role="alert"],[role="log"],output';
  const ev = (window.__vivas = []);
  window.__vivasMarca = 0;
  const ult = new WeakMap();
  const propio = (r) => {
    let t = '';
    const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, { acceptNode: (n) => (n !== r && n.nodeType === 1 && (n.matches(SEL) || n.hidden || n.getAttribute('aria-hidden') === 'true') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
    for (let n = w.nextNode(); n; n = w.nextNode()) if (n.nodeType === 3) t += n.textContent;
    return t.replace(/\s+/g, ' ').trim();
  };
  const revisa = () => {
    for (const r of document.querySelectorAll(SEL)) {
      const vis = r.checkVisibility() || r.closest('.solo-lector');
      const t = vis && !r.closest('[hidden],[aria-hidden="true"]') ? propio(r) : '';
      const antes = ult.get(r);
      ult.set(r, t);
      if (t && t !== antes) ev.push({ marca: window.__vivasMarca, region: `${r.tagName.toLowerCase()}${[...r.attributes].filter((a) => a.name.startsWith('data-')).slice(0, 1).map((a) => `[${a.name}]`).join('')}${r.getAttribute('role') ? `[role=${r.getAttribute('role')}]` : ''}`, rol: r.getAttribute('role') || '', texto: t });
    }
  };
  let pend = false;
  // Además, cada vez que se escribe en una región viva aunque sea el mismo texto (el registro de anuncios de r3,
  // guiones/r3/teclado-lib.mjs): volver a escribir el mismo texto también lo vuelve a anunciar
  const escritos = (window.__vivasEscritos = []);
  new MutationObserver((registros) => {
    for (const r of registros) {
      if (r.type === 'attributes') continue;
      const n = r.target.nodeType === 1 ? r.target : r.target.parentElement;
      const region = n && n.closest(SEL);
      if (region && !region.closest('[hidden]')) escritos.push({ marca: window.__vivasMarca, region: region.getAttribute('data-mes-nombre') !== null ? 'cal-mes' : [...region.attributes].filter((a) => a.name.startsWith('data-')).map((a) => a.name).join(' '), texto: region.textContent.replace(/\s+/g, ' ').trim() });
    }
    if (pend) return; pend = true; queueMicrotask(() => { pend = false; revisa(); });
  }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'role', 'aria-live', 'open', 'class'] });
}
let marcaVivas = 0;
/* Las pantallas con pestañas (módulo «pestanas» del estándar: «Grupos», el inicio del personal, la ficha del grupo) anuncian
   la pestaña inicial al iniciarse, con el retardo de los anuncios. En una máquina lenta (la verificación de GitHub) ese
   anuncio llegaba después de la marca de la acción que se prueba y se contaba con ella (B4-03, PR #20). Antes de tomar la
   marca se espera a que llegue: con el observador de regiones vivas, a que se escriba «Pestaña …»; sin él, el retardo. Sin
   pestañas no espera nada. */
async function asientaPestanas(page) {
  if (!(await page.$('[data-pestanas]'))) return;
  await page.waitForSelector('[data-pestanas][data-listo]', { state: 'attached', timeout: 15000 }).catch(() => {});
  if (await page.evaluate(() => Array.isArray(window.__vivasEscritos))) {
    await page.waitForFunction(() => window.__vivasEscritos.some((e) => /^Pestaña /.test(e.texto)), null, { timeout: 15000 }).catch(() => {});
  } else {
    await page.waitForTimeout((await page.evaluate(() => FormKit.config.anuncios.retardoMs)) + 300);
  }
}
const nuevaMarca = (page) => page.evaluate((k) => { window.__vivasMarca = k; return k; }, ++marcaVivas);
const anunciosDe = (page, k) => page.evaluate((m) => window.__vivas.filter((e) => e.marca === m), k);
// Espera a que la acción k haya anunciado algo (o a que pase su plazo) y deja correr los retardos de los anuncios
async function anunciosTras(page, k, { minimo = 1, plazo = 4000 } = {}) {
  await page.waitForFunction(([m, n]) => window.__vivas.filter((e) => e.marca === m).length >= n, [k, minimo], { timeout: plazo }).catch(() => {});
  await page.waitForTimeout(400);
  return anunciosDe(page, k);
}
const textosDe = (l) => l.map((e) => `${e.region}: «${e.texto.slice(0, 60)}»`).join(' | ');
const escritosDe = (page, k) => page.evaluate((m) => window.__vivasEscritos.filter((e) => e.marca === m), k);
async function focoAccesibilidad(navegador) {
  const nuevo = async (ancho, alto, sesion) => {
    const movil = ancho < 600;
    const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil });
    if (sesion) await c.addInitScript((id) => { try { localStorage.setItem('apd.sesion', JSON.stringify({ id })); } catch (e) { /* sin almacenamiento */ } }, sesion);
    await c.addInitScript(observadorVivas);
    const page = await c.newPage();
    const errores = [];
    page.on('pageerror', (e) => errores.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    return { c, page, errores };
  };

  // B4-01 (decisión 1a): la barra fija de elegidas ya no existe desde el paso a paso del 24/10/2026 (opción B1): en el paso
  // 3 de «Grupos» nada queda fijo ni pegajoso sobre la lista (la barra de pasos del estándar va sin .barra-fija, P177) y
  // ninguna casilla enfocada con Tab queda debajo de algo fijo (el botón del menú de pruebas)
  for (const [w, h] of [[1440, 900], [1280, 720]]) {
    const { c, page } = await nuevo(w, h);
    await page.goto(BASE + 'grupos.html?curso=poda-nueva&paso=3');
    await listoGrupos(page);
    await dosCuadros(page);
    // El panel «Tu grupo» (acomodo de escritorio, parte B, 25/10/2026) es fijo, pero va al lado de la lista: cuenta lo fijo
    // que cruza la columna de la lista
    const pegajosos = await page.evaluate(() => {
      const l = document.querySelector('[data-personas]').getBoundingClientRect();
      return [...document.querySelectorAll('#contenido *')].filter((x) => /fixed|sticky/.test(getComputedStyle(x).position) && x.checkVisibility())
        .filter((x) => { const r = x.getBoundingClientRect(); return r.left < l.right && r.right > l.left; }).map((x) => x.className);
    });
    comprueba(!pegajosos.length, `[${w}×${h}] B4-01: en el paso 3 de «Grupos» nada queda fijo ni pegajoso sobre la lista${pegajosos.length ? ` (${pegajosos.join(', ')})` : ''}`);
    await page.focus('#paso-personas .titulo-paso');
    let casillas = 0; const ocultas = [];
    for (let k = 0; k < 80; k++) {
      await page.keyboard.press('Tab');
      await dosCuadros(page);
      const m = await page.evaluate(ocultoPorFijo);
      if (await page.evaluate(() => !!document.activeElement.closest('#paso-personas .acciones'))) break;
      if (m && m.casilla) { casillas += 1; if (m.total) ocultas.push(k + 1); }
    }
    comprueba(casillas >= 5 && !ocultas.length, `[${w}×${h}] B4-01: ninguna de las ${casillas} casillas del paso 3 queda debajo de algo fijo al enfocarla con Tab${ocultas.length ? ` (ocultas en las paradas ${ocultas.join(', ')})` : ''}`);
    await c.close();
  }

  // Agenda de citas (decisión de Liber del 16/12/2026): abre en hoy con su etiqueta, «Hoy» inactivo; la franja trae hoy y
  // los cinco días hábiles siguientes con sus citas por atender; un día de la franja lleva a él y «Hoy» regresa; dentro
  // del día, las por atender van antes que las que ya tienen resultado
  {
    const { c, page } = await nuevo(1280, 720);
    await page.goto(BASE + 'citas.html');
    await page.waitForFunction(() => !/Cargando/.test(document.querySelector('[data-cuenta]').textContent));
    const hoy = await page.evaluate(async () => APD.hoy(await APD.cargar()));
    const franja = await page.$$eval('[data-semana] [data-ir-dia]', (a) => a.map((b) => [b.dataset.irDia, b.getAttribute('aria-current'), b.textContent]));
    comprueba(franja.length === 6 && franja[0][0] === hoy && franja[0][1] === 'date' && /^Hoy/.test(franja[0][2])
      && franja.slice(1).every(([d]) => ![0, 6].includes(new Date(`${d}T12:00:00Z`).getUTCDay())),
      'agenda: la franja trae hoy (marcado) y los cinco días hábiles siguientes');
    comprueba(await page.textContent('[data-cuando]') === 'Hoy' && await page.getAttribute('[data-hoy]', 'aria-disabled') === 'true',
      'agenda: abre en hoy, con la etiqueta «Hoy» y el botón «Hoy» inactivo');
    const conCitas = franja.slice(1).find(([, , t]) => /\d+ citas?$/.test(t));
    if (conCitas) {
      await page.click(`[data-semana] [data-ir-dia="${conCitas[0]}"]`);
      comprueba(new URL(page.url()).searchParams.get('dia') === conCitas[0] && await page.getAttribute(`[data-ir-dia="${conCitas[0]}"]`, 'aria-current') === 'date'
        && !(await page.getAttribute('[data-hoy]', 'aria-disabled')), 'agenda: un día de la franja lleva a ese día y activa «Hoy»');
      const n = Number(conCitas[2].match(/(\d+) citas?$/)[1]);
      const porAtender = await page.$$eval('[data-filas] tr:not([hidden]):not(.fila-hecha)', (a) => a.length);
      comprueba(porAtender === n, `agenda: la cuenta de la franja (${n}) es la de citas por atender de ese día (${porAtender})`);
      await page.click('[data-hoy]');
      comprueba(new URL(page.url()).searchParams.get('dia') === hoy, 'agenda: «Hoy» regresa al día actual');
    } else bien('agenda: (sin días con citas en la franja)');
    await page.goto(BASE + 'citas.html?dia=2026-12-01');
    await page.waitForFunction(() => !/Cargando/.test(document.querySelector('[data-cuenta]').textContent));
    const visibles = await page.$$eval('[data-filas] tr:not([hidden])', (a) => a.map((tr) => tr.classList.contains('fila-hecha')));
    const primeraHecha = visibles.indexOf(true);
    comprueba(primeraHecha === -1 || !visibles.slice(primeraHecha).includes(false), 'agenda: en el día, las citas por atender van antes que las que ya tienen resultado');
    await c.close();
  }

  // RI-02: «Día siguiente» de Citas y «Mes anterior/siguiente» de Grupos (paso 2), al llegar a su límite, quedan inactivos sin
  // perder el foco (aria-disabled), y en el límite no hacen nada
  {
    const { c, page } = await nuevo(1280, 720);
    const enfocado = (sel) => page.evaluate((s) => document.activeElement === document.querySelector(s), sel);
    await page.goto(BASE + 'citas.html');
    await page.waitForSelector('[data-filas] tr', { state: 'attached' });
    await page.focus('[data-ir="1"]');
    let pulsaciones = 0;
    while (pulsaciones < 30 && (await page.getAttribute('[data-ir="1"]', 'aria-disabled')) !== 'true') { await page.keyboard.press('Enter'); pulsaciones += 1; }
    const diaFinal = await page.textContent('[data-dia]');
    await page.keyboard.press('Enter');
    comprueba(pulsaciones > 0 && pulsaciones < 30 && await enfocado('[data-ir="1"]') && (await page.textContent('[data-dia]')) === diaFinal && !(await page.$('[data-ir="1"]:disabled')),
      `RI-02: en Citas, «Día siguiente» en el último día queda inactivo con aria-disabled, conserva el foco y no cambia de día (${pulsaciones} pulsaciones)`);
    await page.goto(BASE + 'grupos.html?curso=poda-nueva&paso=2');
    await listoGrupos(page);
    for (const [sel, max] of [['[data-mes="-1"]', 3], ['[data-mes="1"]', 15]]) {
      await page.focus(sel);
      let n = 0;
      while (n < max && (await page.getAttribute(sel, 'aria-disabled')) !== 'true') { await page.keyboard.press('Enter'); n += 1; }
      const mes = await page.textContent('[data-mes-nombre]');
      await page.keyboard.press('Enter');
      comprueba((await page.getAttribute(sel, 'aria-disabled')) === 'true' && await enfocado(sel) && (await page.textContent('[data-mes-nombre]')) === mes,
        `RI-02: en Grupos, «${sel.includes('-1') ? 'Mes anterior' : 'Mes siguiente'}» en su límite (${mes}) queda inactivo, conserva el foco y no cambia de mes`);
    }
    await c.close();
  }

  // RS-01 (falla del estándar, rodeada en app/solicitud.js) y RI-03: al recuperar o descartar el borrador con el teclado
  // el foco no cae en <body> (va al primer campo del paso) y el mensaje se anuncia una sola vez
  const sinTramite = SIN_TRAMITE;
  for (const [w, h] of [[390, 844], [1280, 720]]) {
    for (const accion of ['recuperar', 'descartar']) {
      const { c, page, errores } = await nuevo(w, h, sinTramite.id);
      await page.goto(BASE + 'solicitud.html');
      await aPerfil(page);
      await page.focus('#nivel_estudios');
      await page.keyboard.press('ArrowDown');
      await page.waitForFunction(() => Object.keys(localStorage).some((k) => /borrador/i.test(k)));
      await page.reload();
      await page.waitForSelector('[data-borrador="recuperar"]', { state: 'visible' });
      if (accion === 'descartar') { await page.focus('[data-borrador="descartar"]'); await page.keyboard.press('Enter'); await page.waitForSelector('[data-borrador="descartar-si"]', { state: 'visible' }); }
      const k = await nuevaMarca(page);
      await page.focus(accion === 'recuperar' ? '[data-borrador="recuperar"]' : '[data-borrador="descartar-si"]');
      await page.keyboard.press('Enter');
      await page.waitForSelector('[data-borrador-recuperado]', { state: 'visible' });
      const lista = await anunciosTras(page, k);
      const foco = await page.evaluate(() => { const a = document.activeElement; return a && a !== document.body && a.closest('#formulario') && a.checkVisibility() ? (a.id || a.name) : null; });
      const texto = accion === 'recuperar' ? /Borrador recuperado/ : /Se descartó el borrador/;
      const veces = lista.filter((e) => texto.test(e.texto)).length;
      comprueba(Boolean(foco), `[${w}×${h}] RS-01: al ${accion === 'recuperar' ? 'recuperar' : 'descartar'} el borrador con Intro el foco va al primer campo del paso (${foco || 'quedó en <body>'})`);
      comprueba(veces === 1, `[${w}×${h}] RI-03: «${accion === 'recuperar' ? 'Borrador recuperado' : 'Se descartó el borrador'}» se anuncia una sola vez (${veces}: ${textosDe(lista)})`);
      comprueba(!errores.length, `[${w}×${h}] borrador (${accion}): sin errores en la consola${errores.length ? ': ' + errores.slice(0, 2).join(' | ') : ''}`);
      await c.close();
    }
  }

  // B4-03: «Borrador guardado en este dispositivo.» (núcleo; rodeado en app/solicitud.js) se anuncia sólo la primera vez
  {
    const { c, page } = await nuevo(390, 844, sinTramite.id);
    await page.goto(BASE + 'solicitud.html');
    await aPerfil(page);
    const k = await nuevaMarca(page);
    for (const tecla of ['ArrowDown', 'ArrowDown', 'ArrowUp']) {
      const antes = await page.evaluate(() => localStorage.getItem(Object.keys(localStorage).find((x) => /borrador/i.test(x)) || '') || '');
      await page.focus('#nivel_estudios');
      await page.keyboard.press(tecla);
      // Cada cambio escribe el borrador (con su retardo): se espera a que cambie lo guardado
      await page.waitForFunction((a) => (localStorage.getItem(Object.keys(localStorage).find((x) => /borrador/i.test(x)) || '') || '') !== a, antes);
      await page.waitForSelector('[data-guardado][data-visible]');
    }
    const lista = await anunciosTras(page, k);
    const veces = lista.filter((e) => /Borrador guardado/.test(e.texto)).length + (await escritosDe(page, k)).filter((e) => /Borrador guardado/.test(e.texto) && !/anuncios/.test(e.region)).length;
    comprueba(veces === 1, `B4-03: con tres cambios seguidos, «Borrador guardado» se anuncia una vez (${veces})`);
    await c.close();
  }

  // B4-03: en «Grupos» (paso 2), elegir semanas dentro del mismo mes da un anuncio por semana y no vuelve a anunciar el
  // nombre del mes; «Mes siguiente» sí lo anuncia, una vez
  {
    const { c, page } = await nuevo(1440, 900);
    await page.goto(BASE + 'grupos.html?curso=poda-nueva&semana=2026-12-28&mes=2027-01&paso=2');
    await listoGrupos(page);
    await asientaPestanas(page);
    const k = await nuevaMarca(page);
    for (const l of ['2027-01-04', '2027-01-11']) { await page.focus(`.arm-semana-elegir[data-lunes="${l}"]`); await page.keyboard.press('Enter'); await page.waitForTimeout(150); }
    const lista = await anunciosTras(page, k, { minimo: 2 });
    comprueba(lista.length === 2 && lista.every((e) => /^Elegida la semana/.test(e.texto)) && !lista.some((e) => /Enero de 2027/.test(e.texto)), `B4-03: dos semanas elegidas en enero dan un anuncio cada una y no vuelven a anunciar el mes (${textosDe(lista)})`);
    const m = await nuevaMarca(page);
    await page.click('[data-mes="1"]');
    const mes = await anunciosTras(page, m);
    comprueba(/Febrero de 2027/.test(await page.textContent('[data-mes-nombre]')) && mes.length === 1 && /Febrero de 2027/.test(mes[0].texto), `B4-03: «Mes siguiente» sí cambia y anuncia el mes, una vez (${textosDe(mes)})`);
    await c.close();
  }

  // B4-03: el resumen del cotejo no se vuelve a escribir si no cambió
  {
    const { c, page } = await nuevo(1440, 900);
    await abreCotejo(page, conCita.folio);
    await page.check('input[name="identidad"][value="misma"]');
    await page.waitForFunction(() => document.querySelector('[data-resumen]').textContent.trim() !== '');
    const k = await nuevaMarca(page);
    for (let i = 0; i < 3; i++) await page.evaluate(() => document.querySelector('input[name="identidad"]:checked').dispatchEvent(new Event('change', { bubbles: true })));
    await dosCuadros(page);
    const veces = (await escritosDe(page, k)).filter((e) => e.region.includes('data-resumen')).length;
    comprueba(veces === 0, `B4-03: en el cotejo, recalcular sin cambios no vuelve a escribir el resumen (${veces} veces)`);
    // Por pasos (decisión de Liber del 24/10/2026): un anuncio por acción. Marcar «Sí, es igual» no anuncia nada (lo dice la
    // opción misma) y el foco se queda en ella, a la vista; «Siguiente» da un solo anuncio (el paso) y lleva el foco a su título
    await sigPaso(page);
    // Un paso por documento (pedido de Liber del 14/12/2026): se prueba en el primero
    const docs = await page.$$eval('article.doc-revision', (a) => a.filter((x) => x.checkVisibility()).map((x) => x.dataset.doc));
    const titulos = await page.$$eval('#formulario section[data-paso]', (l) => l.map((x) => x.dataset.titulo));
    const despues = titulos[titulos.indexOf(await tituloPaso(page)) + 1];
    await page.waitForTimeout((await page.evaluate(() => FormKit.config.anuncios.retardoMs)) + 300);
    const malos = [];
    for (const doc of docs) {
      const m = await nuevaMarca(page);
      await page.focus(`input[name="coincide_${doc}"][value="si"]`);
      await page.keyboard.press('Space');
      const lista = await anunciosTras(page, m, { plazo: 1200 });
      const dentro = await page.evaluate(() => { const r = document.activeElement.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; });
      if (lista.length !== 0 || !dentro) malos.push(`${doc}: ${lista.length} (${textosDe(lista)})${dentro ? '' : ', foco fuera de la ventana'}`);
    }
    comprueba(docs.length === 1 && !malos.length, `B4-03: en el cotejo, marcar «Sí, es igual» en ${docs.length} documentos no da anuncios de más y el foco se queda a la vista${malos.length ? ': ' + malos.join(' | ') : ''}`);
    const m = await nuevaMarca(page);
    await page.focus(`${pasoVisible} [data-accion="siguiente"]`);
    await page.keyboard.press('Enter');
    const lista = await anunciosTras(page, m);
    const foco = await page.evaluate(() => document.activeElement.matches('.titulo-paso') && document.activeElement.closest('[data-paso]').dataset.titulo);
    comprueba(lista.length === 1 && new RegExp(`^Paso 3 de ${titulos.length}: ${despues}`).test(lista[0].texto) && foco === despues,
      `B4-03: en el cotejo, «Siguiente» da un anuncio (el paso) y el foco va a su título (${textosDe(lista)}; foco: ${foco})`);
    await c.close();
  }

  // RI-03, RI-04 y RI-06 por pasos (decisión de Liber del 24/10/2026): en «Revisar una solicitud», decidir un documento no
  // anuncia nada (la opción lo dice); «Siguiente documento» da un solo anuncio, el del paso, y el foco va a su título, a la
  // vista; el último lleva a «Resultado» igual
  const enviadaPoda = datos.solicitud.find((s) => s.estado === 'enviada' && s.tipo_acreditacion === 'poda');
  for (const [w, h] of [[1280, 720], [390, 844]]) {
    const { c, page, errores } = await nuevo(w, h);
    await page.goto(BASE + `revisar.html?folio=${enviadaPoda.folio}`);
    await page.waitForSelector('#formulario input[name^="decision_"]');
    // En computadora, la página abre sola el primer documento y el visor anuncia «Cargando el documento…» con retardo:
    // en una máquina lenta (GitHub) ese anuncio de la carga caía dentro de la primera decisión. Se espera a que el
    // visor termine de pintar (hojas con contenido y aviso oculto) y a que pase el retardo de los anuncios.
    if (w >= 760) await page.waitForFunction(() => { const h = document.querySelector('[data-visor-hojas]'); const a = document.querySelector('[data-visor-aviso]'); return h && h.childElementCount > 0 && (!a || a.hidden); }, null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout((await page.evaluate(() => FormKit.config.anuncios.retardoMs)) + 300);
    const docs = await docsRevision(page);
    const malos = [];
    for (const [i, k] of docs.entries()) {
      let m = await nuevaMarca(page);
      await page.focus(`#formulario input[name="decision_${k}"][value="aceptado"]`);
      await page.keyboard.press('Space');
      const alDecidir = await anunciosTras(page, m, { plazo: 1200 });
      m = await nuevaMarca(page);
      await page.focus(`${pasoVisible} [data-accion="siguiente"]`);
      await page.keyboard.press('Enter');
      const lista = await anunciosTras(page, m);
      const ultimo = i === docs.length - 1;
      await page.waitForFunction(() => { const r = document.activeElement.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }, null, { timeout: 4000 }).catch(() => {});
      const foco = await page.evaluate(() => { const a = document.activeElement; const r = a.getBoundingClientRect(); return { titulo: a.matches('.titulo-paso') && !a.closest('[data-paso]').hidden, dentro: r.bottom > 0 && r.top < innerHeight, texto: a.textContent.trim().slice(0, 40) }; });
      const ok = alDecidir.length === 0 && lista.length === 1 && (ultimo ? /: Resultado\.$/.test(lista[0].texto) : /^Paso \d+ de \d+: /.test(lista[0].texto)) && foco.titulo && foco.dentro;
      if (!ok) malos.push(`${k}: ${alDecidir.length} al decidir (${textosDe(alDecidir)}), ${lista.length} al seguir (${textosDe(lista)}), foco en «${foco.texto}»${foco.dentro ? '' : ' fuera de la ventana'}`);
    }
    comprueba(docs.length >= 3 && !malos.length, `[${w}×${h}] RI-03, RI-04 y RI-06: ${docs.length} documentos, un anuncio por paso y el foco en el título que se muestra${malos.length ? ': ' + malos.join(' | ') : ''}`);
    comprueba(!errores.length, `[${w}×${h}] revisión con el teclado: sin errores en la consola${errores.length ? ': ' + errores.slice(0, 2).join(' | ') : ''}`);
    await c.close();
  }

  // RI-04: en Citas, un anuncio por cambio de día (el día con su cuenta) y uno al terminar de escribir la búsqueda
  {
    const { c, page } = await nuevo(1280, 720);
    await page.goto(BASE + 'citas.html');
    await page.waitForSelector('[data-filas] tr', { state: 'attached' });
    await page.waitForFunction(() => !/Cargando/.test(document.querySelector('[data-cuenta]').textContent));
    let k = await nuevaMarca(page);
    await page.focus('[data-ir="1"]');
    await page.keyboard.press('Enter');
    let lista = await anunciosTras(page, k);
    comprueba(lista.length === 1 && /^[A-ZÁÉÍÓÚ][a-záéíóú]+ \d+ de [a-z]+ de \d{4}: /.test(lista[0].texto), `RI-04: en Citas, «Día siguiente» da un anuncio con el día y su cuenta (${textosDe(lista)})`);
    k = await nuevaMarca(page);
    await page.focus('#buscar');
    await page.keyboard.type('ana', { delay: 120 });
    await anunciosTras(page, k, { plazo: 5000 }); // espera los anuncios; se cuentan después de la pausa
    await page.waitForTimeout(800);
    lista = await anunciosDe(page, k);
    comprueba(lista.length === 1 && /coincide/.test(lista[0].texto), `RI-04: en Citas, escribir «ana» da un solo anuncio, al terminar (${lista.length}: ${textosDe(lista)})`);
    await c.close();
  }

  // RI-04: en «Grupos» (paso 3), al cargar no se anuncian la espera ni la cuenta de lugares; marcar o desmarcar a alguien da
  // un anuncio con la cuenta
  {
    const { c, page } = await nuevo(1280, 720);
    await page.goto(BASE + 'grupos.html?curso=poda-nueva&paso=3');
    await listoGrupos(page);
    await page.waitForSelector('.plan-persona input');
    await asientaPestanas(page);
    await dosCuadros(page);
    const alCargar = (await anunciosDe(page, 0)).filter((e) => !/interno|pruebas/.test(e.region));
    comprueba(!alCargar.some((e) => /en espera|elegida|lugares/.test(e.texto)), `RI-04: «Grupos» no anuncia al cargar la espera ni la cuenta de lugares (${textosDe(alCargar) || 'nada'})`);
    const k = await nuevaMarca(page);
    await page.focus('.plan-persona input');
    await page.keyboard.press('Space');
    const lista = await anunciosTras(page, k);
    comprueba(lista.length === 1 && /^\d+ de 25 lugares/.test(lista[0].texto), `RI-04: marcar o desmarcar a una persona anuncia la cuenta («n de 25 lugares») una vez (${textosDe(lista)})`);
    await c.close();
  }

  // RI-08: en teléfono, al cerrar el visor con Escape el foco vuelve al botón y éste ya no dice «En el visor»
  for (const [pagina, listo, normal] of [[`revisar.html?folio=${enviadaPoda.folio}`, '#formulario [data-ver]', 'Ver documento'], [`cotejo.html?folio=${conCita.folio}`, null, 'Ver lo que cargó']]) {
    const { c, page } = await nuevo(390, 844);
    if (listo) { await page.goto(BASE + pagina); await page.waitForSelector(listo); } else {
      await abreCotejo(page, conCita.folio);
      await page.check('input[name="identidad"][value="misma"]');
      await sigPaso(page); // «Ver lo que cargó» está en el paso de cada documento
    }
    const boton = page.locator('#formulario .doc-ver [data-ver]:visible').first();
    await boton.focus();
    await page.keyboard.press('Enter');
    await page.waitForSelector('dialog[data-visor][open]');
    const abierto = (await boton.textContent()).trim();
    await page.keyboard.press('Escape');
    await page.waitForSelector('dialog[data-visor]:not([open])', { state: 'attached' });
    await page.waitForFunction(() => document.activeElement && document.activeElement.matches('[data-ver]'));
    // El texto del botón cambia al cerrarse el visor, que puede llegar después del foco: se espera la condición (si no
    // llega en 5 s, la comprobación falla con lo que haya) (intermitente en la batería completa, bloque 2)
    await page.waitForFunction(() => !/^En el visor/.test(document.activeElement.textContent.trim()) && !document.activeElement.hasAttribute('aria-current'), null, { timeout: 5000 }).catch(() => {});
    const r = await page.evaluate(() => ({ texto: document.activeElement.textContent.trim(), actual: document.activeElement.hasAttribute('aria-current') }));
    comprueba(/^En el visor/.test(abierto) && r.texto.startsWith(normal) && !r.actual,
      `RI-08: en ${pagina.split('.')[0]}, al cerrar el visor en teléfono el botón enfocado vuelve a decir «${normal}» («${r.texto.slice(0, 40)}»${r.actual ? ', con aria-current' : ''})`);
    await c.close();
  }

  // B1-03 (también RI-05 y B4-09): en la versión de prueba la página reserva al pie el lugar del botón «Menú de pruebas»;
  // al recorrer la bandeja con Tab ningún control queda tapado por él en más de un cuarto
  for (const [w, h] of [[1280, 720], [390, 844]]) {
    const { c, page } = await nuevo(w, h);
    await page.goto(BASE + 'revision.html');
    await page.waitForSelector('[data-filas] tr');
    await page.waitForSelector('.menu-pruebas-boton');
    const reserva = await page.evaluate(() => { const b = document.querySelector('.menu-pruebas-boton').getBoundingClientRect(); return { necesita: Math.ceil(innerHeight - b.top), tiene: parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom) || 0 }; });
    let paradas = 0; const tapadas = [];
    for (let k = 0; k < 120; k++) {
      await page.keyboard.press('Tab');
      await dosCuadros(page);
      const m = await page.evaluate(() => {
        const a = document.activeElement;
        if (!a || a === document.body || a.closest('.menu-pruebas-boton, dialog')) return null;
        const r = a.getBoundingClientRect(); const b = document.querySelector('.menu-pruebas-boton').getBoundingClientRect();
        const area = Math.max(0, Math.min(r.right, b.right) - Math.max(r.left, b.left)) * Math.max(0, Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top));
        return { fraccion: r.width * r.height ? area / (r.width * r.height) : 0, texto: (a.getAttribute('aria-label') || a.textContent || '').trim().slice(0, 40), primero: window.__b103 === a, marca: (window.__b103 = window.__b103 || a) };
      });
      if (!m) continue;
      if (m.primero && paradas) break;
      paradas += 1;
      if (m.fraccion > 0.25) tapadas.push(`«${m.texto}» ${Math.round(m.fraccion * 100)} %`);
    }
    comprueba(reserva.tiene >= reserva.necesita && paradas > 10 && !tapadas.length,
      `[${w}×${h}] B1-03: la página reserva ${reserva.tiene} px al pie para el «Menú de pruebas» (ocupa ${reserva.necesita}) y ninguna de ${paradas} paradas queda tapada más de un cuarto${tapadas.length ? ': ' + tapadas.slice(0, 3).join(', ') : ''}`);
    await c.close();
  }

  // B4-05: la sección actual del menú del personal se distingue también sin color (barra a la izquierda y negritas; menú
  // lateral desde el 14/12/2026)
  {
    const { c, page } = await nuevo(1440, 900);
    await page.goto(BASE + 'citas.html');
    await page.waitForSelector('.menu-enlace[aria-current="page"]');
    const r = await page.evaluate(() => {
      const rasgo = (a) => { const cs = getComputedStyle(a); return `${cs.fontWeight} ${cs.boxShadow}`; };
      const actual = document.querySelector('.menu-enlace[aria-current="page"]');
      const otros = [...document.querySelectorAll('.menu-enlace:not([aria-current])')];
      return { actual: actual.querySelector('.menu-nombre').firstChild.textContent, rasgo: rasgo(actual), otros: [...new Set(otros.map(rasgo))] };
    });
    comprueba(r.actual === 'Cotejo documental' && r.otros.length > 0 && !r.otros.includes(r.rasgo), `B4-05: «${r.actual}» lleva aria-current y un rasgo que no es color (${r.rasgo} frente a ${r.otros.join(' | ')})`);
    await c.close();
  }

  // B4-06: con el espaciado de texto de WCAG 1.4.12 a 320 px, revisar, cotejo y grupos no se desbordan a lo ancho
  {
    const espaciado = () => { const h = new CSSStyleSheet(); h.replaceSync('*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}'); document.adoptedStyleSheets = [...document.adoptedStyleSheets, h]; };
    const paginas = [...datos.solicitud.filter((x) => x.estado === 'enviada').map((x) => `revisar.html?folio=${x.folio}`), `cotejo.html?folio=${conCita.folio}`, 'grupos.html?curso=poda-nueva&paso=2', 'grupos.html?curso=poda-renovacion&paso=2', 'grupos.html?curso=dictaminador-nueva&paso=3', 'grupos.html?curso=dictaminador-nueva&paso=4'];
    const anchas = [];
    for (const u of paginas) {
      const { c, page } = await nuevo(320, 700);
      if (u.startsWith('cotejo')) await abreCotejo(page, conCita.folio); else { await page.goto(BASE + u); await page.waitForSelector(u.startsWith('grupos') ? '#armar[data-formkit="listo"]' : '#formulario input[name^="decision_"]', { state: 'attached' }); }
      await page.evaluate(espaciado);
      await dosCuadros(page);
      const ancho = await page.evaluate(() => document.documentElement.scrollWidth);
      if (ancho > 321) anchas.push(`${u.split('?')[0]}${u.includes('folio') ? ' ' + u.split('=')[1] : u.includes('curso') ? ' ' + u.split('?')[1] : ''}: ${ancho} px`);
      await c.close();
    }
    comprueba(!anchas.length, `B4-06: con el espaciado de texto aumentado a 320 px, ${paginas.length} pantallas de revisar, cotejo y grupos sin desborde${anchas.length ? ': ' + anchas.join('; ') : ''}`);
  }

  // B4-07: en «Grupos» y en «Material de estudio» no hay dos enlaces con el mismo nombre que lleven a lugares distintos
  for (const [u, sel, sesion] of [['grupos.html?curso=poda-nueva', '[data-programados] tr[data-grupo]', null], ['material.html', '.material-doc', null]]) {
    const { c, page } = await nuevo(1440, 900, sesion);
    await page.goto(BASE + u);
    // En «Grupos», los enlaces de los grupos programados están en su pestaña (acomodo de escritorio, parte B)
    if (/grupos/.test(u)) await aProgramados(page);
    await page.waitForSelector(sel);
    const repetidos = await page.evaluate(() => {
      const nombre = (a) => (a.getAttribute('aria-label') || a.textContent).replace(/\s+/g, ' ').trim();
      const por = new Map();
      for (const a of document.querySelectorAll('main a[href]')) { if (!a.checkVisibility()) continue; const n = nombre(a); if (!por.has(n)) por.set(n, new Set()); por.get(n).add(a.getAttribute('href') + (a.hasAttribute('download') ? ' (descarga)' : '')); }
      return [...por].filter(([, h]) => h.size > 1).map(([n, h]) => `«${n}» ×${h.size}`);
    });
    comprueba(!repetidos.length, `B4-07: en ${u.split('?')[0]} cada nombre de enlace lleva a un solo lugar${repetidos.length ? ': ' + repetidos.join(', ') : ''}`);
    await c.close();
  }

  // A6-01 (rodeo de FC-1): el marcador de posición de «Crea tu cuenta» llega a 4.5:1 sobre el fondo de solo lectura y el
  // de error
  {
    const { c, page } = await nuevo(390, 844);
    await page.goto(BASE + 'cuenta.html');
    await page.waitForSelector('#sexo');
    // El fondo de error es el de un campo con aria-invalid (lo pone el estándar al validar); aquí se mide sólo el color
    await page.evaluate(() => document.getElementById('fecha_nacimiento').setAttribute('aria-invalid', 'true'));
    const r = await page.evaluate(() => {
      const rgb = (t) => t.match(/[\d.]+/g).slice(0, 3).map(Number);
      const lum = ([R, G, B]) => [R, G, B].map((x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }).reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0);
      const razon = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
      return ['sexo', 'fecha_nacimiento'].map((id) => { const e = document.getElementById(id); const ph = getComputedStyle(e, '::placeholder'); return [id, e.getAttribute('aria-invalid') === 'true' ? 'error' : e.readOnly ? 'solo lectura' : 'campo', +razon(rgb(ph.color), rgb(getComputedStyle(e).backgroundColor)).toFixed(2)]; });
    });
    comprueba(r.every(([, , x]) => x >= 4.5), `A6-01: marcador de posición a 4.5:1 o más (${r.map(([id, f, x]) => `${id}, ${f}: ${x}:1`).join('; ')})`);
    await c.close();
  }
}

/* ── Tareas por pasos (decisión de Liber del 24/10/2026): ayudas ──
   «Revisar una solicitud», «Cita de cotejo» y «Crea tu cuenta» van por pasos (módulo «pasos» del estándar). Lo que antes
   se marcaba en una sola página ahora está en su paso: estas ayudas van al paso que lo contiene con el módulo (que valida
   los pasos intermedios, como «Siguiente»), y «enviar» va al paso del botón y lo pulsa. Las pruebas de SOLO=pasos están
   en pasosTareas(), más abajo. */
// Título del paso que se ve
async function tituloPaso(page) {
  return page.evaluate(() => { const p = document.querySelector('#formulario section[data-paso]:not([hidden])'); return p ? p.dataset.titulo : ''; });
}
// Va al paso con ese título, o al que contiene ese elemento; devuelve si llegó (un paso intermedio con errores lo detiene)
async function alPaso(page, titulo) {
  return page.evaluate((t) => { const i = FormKit.pasos.elementos.findIndex((p) => p.dataset.titulo === t); return i >= 0 && FormKit.pasos.ir(i); }, titulo);
}
async function alPasoDe(page, sel) {
  return page.evaluate((q) => { const i = FormKit.pasos.elementos.findIndex((p) => p.querySelector(q)); return i >= 0 && FormKit.pasos.ir(i); }, sel);
}
// «Siguiente» del paso que se ve; espera a que cambie el paso o a que aparezcan los errores
async function sigPaso(page) {
  const antes = await tituloPaso(page);
  await page.click(`${pasoVisible} [data-accion="siguiente"]`);
  await page.waitForFunction((a) => { const p = document.querySelector('#formulario section[data-paso]:not([hidden])'); return (p && p.dataset.titulo !== a) || (p && p.querySelector('.resumen-errores:not([hidden])')); }, antes);
}
// Enviar: va al paso donde está el botón para registrar o crear y, si llegó, lo pulsa
async function pulsaEnviar(page) {
  await page.evaluate(() => { const b = document.querySelector('#formulario [data-accion="enviar"]'); const i = FormKit.pasos.elementos.findIndex((p) => p.contains(b)); if (i >= 0) FormKit.pasos.ir(i); });
  if (await page.isVisible('#formulario [data-accion="enviar"]')) await page.click('#formulario [data-accion="enviar"]');
}
// Revisión: los documentos que tienen paso, en su orden
async function docsRevision(page) { return page.$$eval('#formulario [data-paso-doc]', (l) => l.map((x) => x.dataset.pasoDoc)); }
// Revisión: decide un documento en su paso («Sí, está bien» = aceptado; «No, tiene un problema» = con_observacion)
async function decideDoc(page, k, dec, texto) {
  await alPasoDe(page, `input[name="decision_${k}"]`);
  await marcar(page, `input[name="decision_${k}"][value="${dec}"]`);
  if (texto !== undefined) await page.fill(`#observacion_${k}`, texto);
}
// Revisión: acepta todos los documentos por decidir y llega a «Fecha de la cita» (o a «Resultado» si no se valida)
async function aceptaTodos(page) {
  for (const k of await docsRevision(page)) if (await page.$(`input[name="decision_${k}"]`) && await page.evaluate((n) => document.getElementById(`decidir_${n}`).value === 'si', k)) await decideDoc(page, k, 'aceptado');
  await alPaso(page, 'Resultado');
  if (await page.evaluate(() => document.getElementById('resultado').value === 'validada')) await alPaso(page, 'Fecha de la cita');
}
// Cotejo: llega la persona, es ella, todos los originales son iguales y el pago (si se pide) queda contestado; termina en
// «Pago» (desde el bloque 3 de facturación la factura la carga Facturación después)
async function cotejoHastaPago(page, pago = 'si') {
  if (await page.$('input[name="se_presento"]')) {
    await marcar(page, 'input[name="identidad"][value="misma"]');
  }
  // Un paso por documento (pedido de Liber del 14/12/2026)
  for (const k of await page.$$eval('#formulario [data-doc]', (a) => a.map((x) => x.dataset.doc))) await coteja(page, k, 'si');
  await alPaso(page, 'Pago');
  if (pago) await marcar(page, `input[name="pago"][value="${pago}"]`);
}
// Cotejo: marca si coincide cada documento (en su paso)
async function coteja(page, k, v) {
  await alPasoDe(page, `input[name="coincide_${k}"]`);
  await marcar(page, `input[name="coincide_${k}"][value="${v}"]`);
}

/* ── Tareas por pasos (decisión de Liber del 24/10/2026; SOLO=pasos) ──
   «Revisar una solicitud», «Cita de cotejo» y «Crea tu cuenta» por pasos, con el módulo «pasos» del estándar 1.5.1. Cada
   flujo completo con el teclado (Tab, Espacio, flechas, Intro y lo que se escribe; los archivos con su selector), en
   320, 390 y 1280 px, y en cada paso: «Paso N de M · Título» a la vista, el foco en el título al llegar, un solo anuncio,
   objetivos de 44 px o más, sin desborde a lo ancho y axe sin violaciones (a 390 y 1280). Los caminos alternos: un
   documento con un problema, no es la persona, un documento que no es igual en el cotejo, la inasistencia, el rechazo por
   perfil, regresar sin perder lo escrito y «Atrás» del navegador con algo sin guardar. */
async function pasosTareas(navegador) {
  const axe = process.env.AXE ? readFileSync(process.env.AXE, 'utf8') : null;
  if (!axe) console.log('OMITIDO  pasos: axe (falta AXE=<ruta a axe.min.js del estándar>)');
  const nuevo = async (ancho, alto = 900) => {
    const movil = ancho < 600;
    const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil, reducedMotion: 'reduce' });
    await c.addInitScript(observadorVivas);
    const pg = await c.newPage();
    const errores = [];
    const dialogos = [];
    pg.on('pageerror', (e) => errores.push(e.message));
    pg.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    pg.on('dialog', (d) => { dialogos.push(d.type()); d.dismiss().catch(() => {}); });
    return { c, pg, errores, dialogos };
  };
  // Teclado: Tab hasta que el foco quede en ese elemento
  const tabHasta = async (pg, sel, max = 80) => {
    for (let i = 0; i < max; i++) {
      if (await pg.evaluate((q) => Boolean(document.activeElement && document.activeElement.matches(q)), sel)) return true;
      await pg.keyboard.press('Tab');
    }
    throw new Error(`con Tab no se llegó a ${sel}`);
  };
  const pulsa = async (pg, sel, tecla = 'Enter') => { await tabHasta(pg, sel); await pg.keyboard.press(tecla); };
  const escribe = async (pg, sel, texto) => { await tabHasta(pg, sel); await pg.keyboard.type(texto); };
  // «Siguiente» con el teclado: un solo anuncio (el del paso) y el foco en el título del paso nuevo, a la vista
  const siguienteTeclado = async (pg, donde, ancho) => {
    const antes = await tituloPaso(pg);
    // Lo que anunció lo escrito antes (p. ej., «Sexo: Mujer, tomado de la CURP») sale antes de la marca; también el de la
    // pestaña inicial, si la pantalla tiene pestañas
    await asientaPestanas(pg);
    await pg.waitForTimeout((await pg.evaluate(() => FormKit.config.anuncios.retardoMs)) + 150);
    const m = await nuevaMarca(pg);
    await pulsa(pg, `${pasoVisible} [data-accion="siguiente"]`);
    await pg.waitForFunction((a) => { const p = document.querySelector('#formulario section[data-paso]:not([hidden])'); return p && p.dataset.titulo !== a; }, antes, { timeout: 5000 });
    // El visor callado por la página (aria-live="off", rodeo de P181) no cuenta: su <output> lo cuenta el observador igual
    const callado = await pg.evaluate(() => { const z = document.querySelector('[data-visor-zoom]'); return Boolean(z && z.getAttribute('aria-live') === 'off'); });
    const lista = (await anunciosTras(pg, m)).filter((e) => !/interno|pruebas/.test(e.region) && !(callado && /^output\[data-visor-zoom\]/.test(e.region)));
    const foco = await pg.evaluate(() => { const a = document.activeElement; const r = a.getBoundingClientRect(); return { titulo: a.matches('.titulo-paso') && Boolean(a.closest('section[data-paso]:not([hidden])')), dentro: r.bottom > 0 && r.top < innerHeight, paso: (a.closest('[data-paso]') || {}).dataset ? a.closest('[data-paso]').dataset.titulo : '' }; });
    comprueba(lista.length === 1 && /^Paso \d+ de \d+: /.test(lista[0].texto) && foco.titulo && foco.dentro,
      `[pasos ${ancho}] ${donde}: «Siguiente» de «${antes}» lleva a «${foco.paso}» con un anuncio y el foco en su título${lista.length === 1 && foco.titulo ? '' : ` (${textosDe(lista)}; foco: ${JSON.stringify(foco)})`}`);
  };
  // Lo que se revisa en cada paso
  const revisaPaso = async (pg, donde, ancho) => {
    const r = await pg.evaluate(() => {
      const paso = document.querySelector('#formulario section[data-paso]:not([hidden])');
      const actual = document.querySelector('[data-barra] [data-paso-actual]');
      const sel = 'button, a, .opcion-fila, .casilla, input:not([type=radio]):not([type=checkbox]):not([type=hidden]):not([type=file]), select, textarea';
      const zona = [...document.querySelectorAll('[data-barra]')].concat(paso ? [paso] : []);
      // Fuera: lo que no es un objetivo (aria-hidden, como el calendario nativo) y los enlaces dentro de un renglón de texto (excepción «en línea» de WCAG 2.5.8)
      const chicos = zona.flatMap((z) => [...z.querySelectorAll(sel)]).filter((e) => e.checkVisibility() && !e.closest('dialog,[data-trampa],.solo-lector,[aria-hidden="true"]') && !(e.matches('a:not(.btn):not(.btn-atras)') && e.closest('p')))
        .map((e) => { const b = e.getBoundingClientRect(); return { e: `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} «${(e.textContent || e.name || '').trim().slice(0, 24)}»`, w: Math.round(b.width), h: Math.round(b.height) }; })
        .filter((x) => x.w < 44 || x.h < 44);
      return { titulo: paso ? paso.dataset.titulo : '', actual: actual && actual.checkVisibility() ? actual.textContent.trim() : '', chicos, ancho: document.documentElement.scrollWidth, ventana: innerWidth };
    });
    // «Crea tu cuenta» va sin barra de pasos (Liber, 15/12/2026): cada paso se reconoce por su título
    if (donde === 'cuenta') comprueba(!r.actual && !(await pg.$('[data-barra]')), `[pasos ${ancho}] ${donde} · ${r.titulo}: sin barra de pasos`);
    else comprueba(new RegExp(`^Paso \\d+ de \\d+ · ${r.titulo.replace(/[?¿]/g, '.')}$`).test(r.actual), `[pasos ${ancho}] ${donde} · ${r.titulo}: «Paso N de M» a la vista («${r.actual}»)`);
    comprueba(!r.chicos.length, `[pasos ${ancho}] ${donde} · ${r.titulo}: objetivos de 44 px o más${r.chicos.length ? ': ' + r.chicos.map((x) => `${x.e} ${x.w}×${x.h}`).join('; ') : ''}`);
    comprueba(r.ancho <= r.ventana + 1, `[pasos ${ancho}] ${donde} · ${r.titulo}: sin desborde a lo ancho (${r.ancho} px)`);
    if (axe && ancho !== 320) {
      // Desde arriba, como las demás pruebas de axe: el botón fijo «Menú de pruebas» (sólo en la versión de prueba) tapa lo
      // que queda en la esquina de abajo de la ventana y axe lo contaría como objetivo tapado
      await pg.evaluate(() => window.scrollTo(0, 0));
      await pg.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));
      if (!(await pg.evaluate(() => Boolean(window.axe)))) await pg.evaluate(axe);
      const v = await pg.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations
        .map((x) => `${x.id} (${x.nodes.length}): ${x.nodes.map((n) => n.html.slice(0, 160)).join(' || ')}`));
      comprueba(!v.length, `[pasos ${ancho}] ${donde} · ${r.titulo}: axe sin violaciones${v.length ? ': ' + v.join(', ') : ''}`);
    }
  };
  const sinErr = (errores, ancho, donde) => comprueba(!errores.length, `[pasos ${ancho}] ${donde}: sin errores en la consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`);
  const poda = datos.solicitud.find((s) => s.estado === 'enviada' && s.tipo_acreditacion === 'poda' && s.modalidad === 'nueva' && !datos.revision.some((r) => r.solicitud_id === s.id));
  const docsPoda = datos.documento.filter((d) => d.solicitud_id === poda.id && d.vigente).length;
  const dict = datos.solicitud.find((s) => s.estado === 'enviada' && s.perfil_academico === 'por_clasificar');
  const [c42] = ['APD-S-2026-00042'].map((f) => datos.solicitud.find((x) => x.folio === f));
  const pausa = datos.cita.find((x) => x.resultado === 'en_pausa' && x.programada_en.startsWith(datos.fecha_corte));
  const sPausa = datos.solicitud.find((x) => x.id === pausa.solicitud_id);

  for (const ancho of [320, 390, 1280]) {
    /* 1 · Revisar: un paso por documento que trae la solicitud; todo bien → resultado → fecha de la cita, con el teclado */
    {
      const { c, pg, errores } = await nuevo(ancho);
      await pg.goto(BASE + `revisar.html?folio=${poda.folio}`);
      await pg.waitForSelector('#formulario:not([hidden])');
      const docs = await docsRevision(pg);
      const pasos = await pg.$$eval('#formulario section[data-paso]', (l) => l.map((x) => x.dataset.titulo));
      comprueba(docs.length === docsPoda && pasos.length === docsPoda + 2 && pasos.slice(-2).join() === 'Resultado,Fecha de la cita',
        `[pasos ${ancho}] revisar: ${docs.length} pasos de documentos (los que trae la solicitud), «Resultado» y «Fecha de la cita» (${pasos.join(' · ')})`);
      for (const k of docs) {
        await revisaPaso(pg, 'revisar', ancho);
        comprueba(await pg.isVisible(`${pasoVisible} legend:text-is("¿El documento está bien?")`) && /Sí, está bien/.test(await pg.textContent(`[data-campo="decision_${k}"]`)) && /No, tiene un problema/.test(await pg.textContent(`[data-campo="decision_${k}"]`)),
          `[pasos ${ancho}] revisar · ${k}: una pregunta, «¿El documento está bien?», con «Sí, está bien» y «No, tiene un problema»`);
        await pulsa(pg, `input[name="decision_${k}"][value="aceptado"]`, 'Space');
        await siguienteTeclado(pg, 'revisar', ancho);
      }
      await revisaPaso(pg, 'revisar', ancho);
      comprueba((await pg.$$('[data-resumen-lista] li')).length === docs.length && /Los \d+ documentos están revisados/.test(await pg.textContent('[data-resumen]')) && await pg.isVisible('[data-si-validada]'),
        `[pasos ${ancho}] revisar · Resultado: el resumen antes de confirmar lista los ${docs.length} documentos y lleva a la fecha de la cita`);
      await siguienteTeclado(pg, 'revisar', ancho);
      await revisaPaso(pg, 'revisar', ancho);
      const min = await pg.getAttribute('[data-campo="cita_fecha"]', 'data-min');
      let dia = min;
      while ([0, 6].includes(new Date(`${dia}T12:00:00Z`).getUTCDay())) dia = new Date(Date.parse(`${dia}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);
      if (ancho === 390) {
        // La escritura guiada del formato «fecha-dma» del estándar (decisión 2026-10-16), que antes se probaba en la fecha
        // de nacimiento de «Crea tu cuenta» (desde el 24/10/2026 se toma de la CURP): se prueba en la fecha de la cita
        const campo = pg.locator('#cita_fecha');
        await campo.fill(''); await campo.pressSequentially('3012');
        const aMedias = await campo.inputValue();
        await campo.pressSequentially('2026');
        comprueba(aMedias === '30/12/' && await campo.inputValue() === '30/12/2026', '[pasos 390] fecha día/mes/año: al teclear, las diagonales se ponen solas (30/12/2026)');
        await campo.fill(''); await campo.pressSequentially('4');
        comprueba(await campo.inputValue() === '04/', '[pasos 390] fecha día/mes/año: un día que empieza con 4 pasa solo al mes (04/)');
        await campo.press('Backspace'); await campo.press('Backspace');
        comprueba(await campo.inputValue() === '0', '[pasos 390] fecha día/mes/año: al borrar no se reacomoda');
        await campo.fill('30112026'); await campo.press('Tab');
        comprueba(await campo.inputValue() === '30/11/2026', '[pasos 390] fecha día/mes/año: «30112026» queda como 30/11/2026');
        await campo.fill('31/02/2027'); await campo.press('Tab');
        comprueba(/fecha real/.test((await pg.textContent('[data-campo="cita_fecha"] .err')) || ''), '[pasos 390] fecha día/mes/año: una fecha que no existe se rechaza');
        comprueba(await pg.getAttribute('#cita_fecha', 'type') === 'text', '[pasos 390] fecha día/mes/año: se escribe (con el calendario como ayuda)');
        await campo.fill('');
        await pg.focus('[data-campo="cita_fecha"] .control-calendario').catch(() => {});
        await pg.evaluate(() => { const h = document.querySelector('#formulario section[data-paso]:not([hidden]) .titulo-paso'); h.focus(); });
      }
      await escribe(pg, '#cita_fecha', dia.split('-').reverse().join(''));
      await tabHasta(pg, 'input[name="cita_hora"]');
      await pg.keyboard.press('ArrowDown'); await pg.keyboard.press('ArrowDown');
      const horaTeclado = await pg.evaluate(() => (document.querySelector('input[name="cita_hora"]:checked') || {}).value || '');
      comprueba(await pg.inputValue('#cita_fecha') === dma(dia) && /^\d\d:\d\d$/.test(horaTeclado), `[pasos ${ancho}] revisar · Fecha de la cita: con el teclado, día hábil ${dma(dia)} y hora ${horaTeclado}`);
      comprueba((await pg.textContent(`${pasoVisible} [data-accion="enviar"]`)).trim() === 'Validar y dar la cita', `[pasos ${ancho}] revisar: el botón con verbo, «Validar y dar la cita», en el último paso`);
      await pulsa(pg, `${pasoVisible} [data-accion="enviar"]`);
      await pg.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
      comprueba(/Validada: cita el/.test(await pg.textContent('[data-hecho]:not(.pasos-btn)')) && await pg.isHidden('[data-con-formulario]'), `[pasos ${ancho}] revisar: con el teclado se valida y se da la cita; la barra de pasos se va`);
      sinErr(errores, ancho, 'revisar');
      await c.close();
    }
    /* 1b · Revisar: un documento con un problema (motivo frecuente y texto), regresar sin perder lo decidido, resumen y
       «Enviar las observaciones a la persona»; «Atrás» del navegador con algo sin registrar avisa */
    {
      const { c, pg, errores, dialogos } = await nuevo(ancho);
      await pg.goto(BASE + `revisar.html?folio=${poda.folio}`);
      await pg.waitForSelector('#formulario:not([hidden])');
      const [k1, k2, ...resto] = await docsRevision(pg);
      await pulsa(pg, `input[name="decision_${k1}"][value="aceptado"]`, 'Space');
      await siguienteTeclado(pg, 'revisar con problema', ancho);
      await tabHasta(pg, `input[name="decision_${k2}"][value="aceptado"]`);
      await pg.keyboard.press('ArrowDown'); // «No, tiene un problema»
      await pulsa(pg, `[data-campo="observacion_${k2}"] .chip-fijo`);
      await escribe(pg, `#observacion_${k2}`, ' Vuelve a escanearlo completo.');
      const texto = await pg.inputValue(`#observacion_${k2}`);
      comprueba(await pg.isChecked(`input[name="decision_${k2}"][value="con_observacion"]`) && /^No se lee completo\. ?Vuelve a escanearlo completo\.$/.test(texto),
        `[pasos ${ancho}] revisar: «No, tiene un problema» abre los motivos frecuentes y lo que se le dirá a la persona («${texto}»)`);
      // Regresar no pierde nada
      await pulsa(pg, `${pasoVisible} [data-accion="atras"]`);
      await pg.waitForFunction((k) => !document.querySelector(`[data-doc="${k}"]`).closest('[data-paso]').hidden, k1);
      comprueba(await pg.isChecked(`input[name="decision_${k1}"][value="aceptado"]`) && await pg.inputValue(`#observacion_${k2}`) === texto, `[pasos ${ancho}] revisar: «Atrás» regresa al documento anterior sin perder lo decidido ni lo escrito`);
      await siguienteTeclado(pg, 'revisar con problema', ancho);
      await siguienteTeclado(pg, 'revisar con problema', ancho);
      for (const k of resto) { await pulsa(pg, `input[name="decision_${k}"][value="aceptado"]`, 'Space'); await siguienteTeclado(pg, 'revisar con problema', ancho); }
      const res = await pg.$$eval('[data-resumen-lista] li', (l) => l.map((x) => x.textContent));
      comprueba(await tituloPaso(pg) === 'Resultado' && res.some((x) => /Tiene un problema/.test(x) && x.includes('Vuelve a escanearlo')) && await pg.isHidden('[data-si-validada]')
        && (await pg.textContent(`${pasoVisible} [data-accion="enviar"]`)).trim() === 'Enviar las observaciones a la persona',
        `[pasos ${ancho}] revisar: con un problema, «Resultado» lo resume con lo que se le dirá y el botón es «Enviar las observaciones a la persona» (sin fecha de la cita)`);
      await revisaPaso(pg, 'revisar con problema', ancho);
      // Estándar 1.8.0 (1.6.2, C4-05): «Atrás» del navegador regresa un paso y no saca de la revisión; «Adelante» vuelve
      await pg.goBack({ timeout: 3000 }).catch(() => {});
      await pg.waitForFunction(() => document.querySelector('section[data-paso]:not([hidden])')?.dataset.titulo !== 'Resultado', null, { timeout: 3000 }).catch(() => {});
      const trasAtras = await tituloPaso(pg);
      await pg.goForward({ timeout: 3000 }).catch(() => {});
      await pg.waitForFunction(() => document.querySelector('section[data-paso]:not([hidden])')?.dataset.titulo === 'Resultado', null, { timeout: 3000 }).catch(() => {});
      comprueba(trasAtras !== 'Resultado' && /revisar\.html/.test(pg.url()) && await tituloPaso(pg) === 'Resultado' && (await pg.$$eval('[data-resumen-lista] li', (l) => l.map((x) => x.textContent))).some((x) => x.includes('Vuelve a escanearlo')),
        `[pasos ${ancho}] revisar: «Atrás» del navegador con la revisión sin registrar regresa un paso sin salir, y «Adelante» vuelve a «Resultado» sin perder nada (${trasAtras})`);
      await pulsa(pg, `${pasoVisible} [data-accion="enviar"]`);
      await pg.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
      comprueba(/Con observaciones: 1 documento regresa/.test(await pg.textContent('[data-hecho]:not(.pasos-btn)')), `[pasos ${ancho}] revisar: con el teclado se envían las observaciones`);
      sinErr(errores, ancho, 'revisar con problema');
      await c.close();
    }
    /* 1c · Revisar un dictaminador: «Perfil» primero; no afín → del perfil al resultado (rechazo, con confirmación) */
    {
      const { c, pg, errores } = await nuevo(ancho);
      await pg.goto(BASE + `revisar.html?folio=${dict.folio}`);
      await pg.waitForSelector('#formulario:not([hidden])');
      const pasos = await pg.$$eval('#formulario section[data-paso]', (l) => l.map((x) => x.dataset.titulo));
      comprueba(pasos[0] === 'Perfil' && pasos.length === datos.documento.filter((d) => d.solicitud_id === dict.id && d.vigente).length + 3, `[pasos ${ancho}] revisar dictaminador: «Perfil», un paso por documento, «Resultado» y «Fecha de la cita» (${pasos.length})`);
      await revisaPaso(pg, 'revisar dictaminador', ancho);
      await tabHasta(pg, 'input[name="clasificacion"]');
      await pg.keyboard.press('ArrowDown'); await pg.keyboard.press('ArrowDown'); // «No afín»
      comprueba(await pg.isChecked('input[name="clasificacion"][value="no_afin"]'), `[pasos ${ancho}] revisar dictaminador: «No afín» con el teclado`);
      await siguienteTeclado(pg, 'revisar dictaminador', ancho);
      comprueba(await tituloPaso(pg) === 'Resultado' && (await pg.inputValue('#motivo_rechazo')).length > 20 && (await pg.textContent(`${pasoVisible} [data-accion="enviar"]`)).trim() === 'Rechazar la solicitud',
        `[pasos ${ancho}] revisar dictaminador: no afín → del perfil al resultado, con el motivo propuesto y «Rechazar la solicitud»`);
      await revisaPaso(pg, 'revisar dictaminador', ancho);
      await pulsa(pg, `${pasoVisible} [data-accion="atras"]`);
      comprueba(await tituloPaso(pg) === 'Perfil', `[pasos ${ancho}] revisar dictaminador: «Atrás» del resultado regresa al perfil (sin pasar por los documentos)`);
      await siguienteTeclado(pg, 'revisar dictaminador', ancho);
      await pulsa(pg, `${pasoVisible} [data-accion="enviar"]`);
      await pg.waitForSelector('dialog[open] [data-r="si"]');
      await pulsa(pg, 'dialog[open] [data-r="si"]');
      await pg.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
      comprueba(/Rechazada/.test(await pg.textContent('[data-hecho]:not(.pasos-btn)')), `[pasos ${ancho}] revisar dictaminador: con el teclado se confirma el rechazo`);
      sinErr(errores, ancho, 'revisar dictaminador');
      await c.close();
    }
    /* 2 · Cita de cotejo: ¿es la persona? → documentos originales → pago → resultado, con el teclado */
    {
      const { c, pg, errores } = await nuevo(ancho);
      await pg.goto(BASE + `cotejo.html?folio=${c42.folio}`);
      await pg.waitForSelector('[data-atender-simulada]:not([hidden])');
      await pulsa(pg, '[data-atender-simulada]');
      await pg.waitForSelector('#formulario:not([hidden])');
      const pasosCotejo = await pg.$$eval('#formulario section[data-paso]', (l) => l.map((x) => (x.dataset.pasoDoc ? 'doc' : x.dataset.titulo)));
      comprueba(pasosCotejo[0] === '¿Es la persona?' && pasosCotejo.slice(-2).join() === 'Pago,Resultado' && pasosCotejo.length > 3 && pasosCotejo.slice(1, -2).every((x) => x === 'doc')
        && await pg.evaluate(() => document.activeElement.matches('.titulo-paso')), `[pasos ${ancho}] cotejo: «¿Es la persona?», un paso por documento, «Pago» y «Resultado»; al atenderla, el foco en el título del primero (${pasosCotejo.join()})`);
      await revisaPaso(pg, 'cotejo', ancho);
      await pulsa(pg, 'input[name="identidad"][value="misma"]', 'Space');
      comprueba(await pg.isVisible('[data-foto-grande]') && /Sí, es la persona/.test(await pg.textContent('[data-campo="identidad"]')), `[pasos ${ancho}] cotejo: «¿Es la persona?» con la fotografía de la cuenta y «Sí, es la persona»`);
      await revisaPaso(pg, 'cotejo', ancho);
      await siguienteTeclado(pg, 'cotejo', ancho);
      // Un paso por documento (pedido de Liber del 14/12/2026): «Sí, es igual» y «Siguiente» en cada uno
      const ks = await pg.$$eval('#formulario [data-doc]', (a) => a.map((x) => x.dataset.doc));
      for (const k of ks) {
        await pulsa(pg, `input[name="coincide_${k}"][value="si"]`, 'Space');
        await revisaPaso(pg, 'cotejo', ancho);
        await siguienteTeclado(pg, 'cotejo', ancho);
      }
      await pulsa(pg, 'input[name="pago"][value="si"]', 'Space');
      await revisaPaso(pg, 'cotejo', ancho);
      await siguienteTeclado(pg, 'cotejo', ancho);
      const res = await pg.$$eval('[data-resumen-lista] li', (l) => l.map((x) => x.textContent));
      comprueba(res.length === ks.length + 2 && /Sí es la persona/.test(res[0]) && res.slice(1, -1).every((x) => /Es igual/.test(x)) && /El pago está bien/.test(res[res.length - 1]) && (await pg.textContent(`${pasoVisible} [data-accion="enviar"]`)).trim() === 'Terminar el cotejo documental',
        `[pasos ${ancho}] cotejo · Resultado: el resumen (persona, cada documento, pago) antes de «Terminar el cotejo»`);
      await revisaPaso(pg, 'cotejo', ancho);
      await pulsa(pg, `${pasoVisible} [data-accion="enviar"]`);
      await pg.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
      comprueba(/Cotejo documental terminado/.test(await pg.textContent('[data-hecho]:not(.pasos-btn)')) && await pg.isHidden('[data-con-formulario]'), `[pasos ${ancho}] cotejo: con el teclado se termina; pasa a la espera de grupo`);
      sinErr(errores, ancho, 'cotejo');
      await c.close();
    }
    /* 2b · Cotejo: no es la persona (se detiene y bloquea, con confirmación); un documento que no es igual (pausa del día);
       la inasistencia; regresar sin perder lo marcado; «Atrás» del navegador */
    {
      const { c, pg, errores, dialogos } = await nuevo(ancho);
      await abreCotejo(pg, c42.folio);
      await tabHasta(pg, 'input[name="identidad"]');
      await pg.keyboard.press('ArrowDown'); // «No es la persona»
      comprueba(await pg.isChecked('input[name="identidad"][value="no_es"]') && /La cita se detiene aquí/.test(await pg.textContent(`${pasoVisible}`)), `[pasos ${ancho}] cotejo: «No es la persona» dice que la cita se detiene`);
      await escribe(pg, '#nota_identidad', 'La identificación es de otra persona.');
      await siguienteTeclado(pg, 'cotejo no es la persona', ancho);
      comprueba(await tituloPaso(pg) === 'Resultado' && (await pg.textContent(`${pasoVisible} [data-accion="enviar"]`)).trim() === 'No atender y bloquear la cuenta', `[pasos ${ancho}] cotejo: no es la persona → del primer paso al resultado, «No atender y avisar a la Dirección»`);
      // Estándar 1.8.0 (1.6.2, C4-05): «Atrás» del navegador regresa al paso de antes («¿Es la persona?»), sin salir de la cita
      await pg.goBack({ timeout: 3000 }).catch(() => {});
      await pg.waitForFunction(() => document.querySelector('section[data-paso]:not([hidden])')?.dataset.titulo !== 'Resultado', null, { timeout: 3000 }).catch(() => {});
      comprueba(/cotejo\.html/.test(pg.url()) && await pg.isVisible('#formulario') && await tituloPaso(pg) === '¿Es la persona?' && await pg.inputValue('#nota_identidad') === 'La identificación es de otra persona.',
        `[pasos ${ancho}] cotejo: «Atrás» del navegador con la cita sin registrar regresa a «¿Es la persona?» sin salir ni perder la nota`);
      // Cambia de idea: sí es; un documento no es igual y lo trae hoy → pausa
      await tabHasta(pg, 'input[name="identidad"]'); await pg.keyboard.press('ArrowUp');
      await siguienteTeclado(pg, 'cotejo con faltante', ancho);
      const [kNo, ...kSi] = await pg.$$eval('#formulario [data-doc]', (a) => a.map((x) => x.dataset.doc));
      await tabHasta(pg, `input[name="coincide_${kNo}"]`); await pg.keyboard.press('ArrowDown'); // «No es igual»
      await escribe(pg, `#diferencia_${kNo}`, 'Trae otra versión del documento.');
      await revisaPaso(pg, 'cotejo con faltante', ancho);
      await siguienteTeclado(pg, 'cotejo con faltante', ancho);
      for (const k of kSi) { await pulsa(pg, `input[name="coincide_${k}"][value="si"]`, 'Space'); await siguienteTeclado(pg, 'cotejo con faltante', ancho); }
      // Del último documento al resultado (sin pago); ahí, si lo trae hoy
      await pulsa(pg, 'input[name="hoy_documento"][value="si"]', 'Space');
      comprueba(await tituloPaso(pg) === 'Resultado' && /no es igual/i.test((await pg.$$eval('[data-resumen-lista] li', (l) => l.map((x) => x.textContent))).join()) && /queda en pausa/.test(await pg.textContent('[data-resumen]'))
        && (await pg.textContent(`${pasoVisible} [data-accion="enviar"]`)).trim() === 'Poner la cita en pausa', `[pasos ${ancho}] cotejo: con un faltante, del último documento al resultado (sin pago): «Poner la cita en pausa»`);
      await pulsa(pg, `${pasoVisible} [data-accion="enviar"]`);
      await pg.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
      comprueba(/En pausa/.test(await pg.textContent('[data-hecho]:not(.pasos-btn)')), `[pasos ${ancho}] cotejo: con el teclado la cita queda en pausa del día`);
      sinErr(errores, ancho, 'cotejo alternos');
      await c.close();
    }
    {
      // Retomar la pausa de hoy: sin «¿Es la persona?»; la inasistencia sigue disponible en otra cita
      const { c, pg, errores } = await nuevo(ancho);
      await pg.goto(BASE + `cotejo.html?folio=${sPausa.folio}`);
      await pg.waitForSelector('#formulario:not([hidden])');
      const pasos = await pg.$$eval('#formulario section[data-paso]', (l) => l.map((x) => x.dataset.titulo));
      const n = pasos.length;
      comprueba(pasos.slice(-2).join() === 'Pago,Resultado' && !pasos.includes('¿Es la persona?') && (await pg.textContent('[data-paso-actual]')).trim() === `Paso 1 de ${n} · ${pasos[0]}`,
        `[pasos ${ancho}] cotejo en pausa: se retoma en el documento que no coincidió (Paso 1 de ${n} · ${pasos[0]}), sin «¿Es la persona?»`);
      await revisaPaso(pg, 'cotejo en pausa', ancho);
      await abreCotejo(pg, c42.folio);
      // «No se presentó» es un botón del paso (pedido de Liber del 16/12/2026): lleva directo a «Resultado»
      await pulsa(pg, '[data-no-se-presento]');
      await pg.waitForFunction(() => document.querySelector('#formulario section[data-paso]:not([hidden])')?.dataset.titulo === 'Resultado');
      comprueba(await tituloPaso(pg) === 'Resultado' && await pg.isVisible('#cita_fecha') && (await pg.textContent(`${pasoVisible} [data-accion="enviar"]`)).trim() === 'Registrar la inasistencia y la cita nueva',
        `[pasos ${ancho}] cotejo: «No se presentó» → resultado con la cita nueva («Registrar la inasistencia y la cita nueva»)`);
      await revisaPaso(pg, 'cotejo inasistencia', ancho);
      sinErr(errores, ancho, 'cotejo en pausa e inasistencia');
      await c.close();
    }
    /* 3 · Crea tu cuenta: ¿quién eres? → ¿cómo te avisamos? → tu fotografía → tu contraseña → revisa y crea, con el teclado */
    {
      const { c, pg, errores, dialogos } = await nuevo(ancho);
      await pg.goto(BASE + 'cuenta.html');
      await pg.waitForSelector('#formulario[data-formkit="listo"]');
      comprueba((await pg.$$eval('#formulario section[data-paso]', (l) => l.map((x) => x.dataset.titulo))).join() === 'Quién eres,Cómo te avisamos,Tu fotografía,Tu contraseña,Revisa y crea',
        `[pasos ${ancho}] cuenta: cinco pasos (quién eres, cómo te avisamos, tu fotografía, tu contraseña, revisa y crea)`);
      await revisaPaso(pg, 'cuenta', ancho);
      await escribe(pg, '#nombre', NUEVA.nombre);
      await escribe(pg, '#primer_apellido', NUEVA.primer_apellido);
      await escribe(pg, '#segundo_apellido', NUEVA.segundo_apellido);
      await escribe(pg, '#curp', NUEVA.curp.toLowerCase());
      await pg.keyboard.press('Tab');
      comprueba(await pg.inputValue('#curp') === NUEVA.curp && await pg.inputValue('#fecha_nacimiento') === dma(NUEVA.nacimiento) && ['Mujer', 'Hombre'].includes(await pg.inputValue('#sexo')),
        `[pasos ${ancho}] cuenta · ¿Quién eres?: con la CURP se sabe la fecha de nacimiento y el sexo, sin escribirlos`);
      await siguienteTeclado(pg, 'cuenta', ancho);
      const correo = `${NUEVA.curp.toLowerCase()}@ejemplo.local`;
      await escribe(pg, '#correo', correo);
      await escribe(pg, '#correo2', 'otro@ejemplo.local');
      await escribe(pg, '#telefono', '5500000077');
      await pulsa(pg, `${pasoVisible} [data-accion="siguiente"]`);
      comprueba(await tituloPaso(pg) === 'Cómo te avisamos' && await pg.getAttribute('#correo2', 'aria-invalid') === 'true', `[pasos ${ancho}] cuenta: el correo escrito dos veces distinto no deja avanzar (mismo mensaje del estándar)`);
      await pg.fill('#correo2', correo);
      await revisaPaso(pg, 'cuenta', ancho);
      await siguienteTeclado(pg, 'cuenta', ancho);
      await cargaFoto(pg);
      await revisaPaso(pg, 'cuenta', ancho);
      await siguienteTeclado(pg, 'cuenta', ancho);
      await escribe(pg, '#contrasena', 'corta');
      await escribe(pg, '#contrasena2', 'corta');
      await pulsa(pg, `${pasoVisible} [data-accion="siguiente"]`);
      comprueba(await tituloPaso(pg) === 'Tu contraseña' && await pg.getAttribute('#contrasena', 'aria-invalid') === 'true', `[pasos ${ancho}] cuenta: una contraseña de menos de 12 caracteres no deja avanzar (las reglas reales)`);
      await pg.fill('#contrasena', ''); await pg.fill('#contrasena2', '');
      await escribe(pg, '#contrasena', 'una frase larga de prueba');
      await escribe(pg, '#contrasena2', 'una frase larga de prueba');
      await pulsa(pg, 'input[name="aviso"]', 'Space');
      await pulsa(pg, 'input[name="humano"]', 'Space');
      await revisaPaso(pg, 'cuenta', ancho);
      await siguienteTeclado(pg, 'cuenta', ancho);
      const resumen = await pg.textContent('[data-resumen-cuenta]');
      comprueba(resumen.includes(NUEVA.curp) && resumen.includes(correo) && resumen.includes(dma(NUEVA.nacimiento)) && /Lista/.test(resumen) && !resumen.includes('una frase larga') && !/independiente|adscripci/i.test(resumen),
        `[pasos ${ancho}] cuenta · Revisa y crea: el resumen con todo lo escrito, sin la contraseña`);
      await revisaPaso(pg, 'cuenta', ancho);
      // Regresar hasta el principio no pierde nada (tampoco la contraseña ni la fotografía, que no van al borrador)
      for (let i = 0; i < 4; i++) { await pulsa(pg, `${pasoVisible} [data-accion="atras"]`); await pg.waitForTimeout(100); }
      const vals = await pg.evaluate(() => ['nombre', 'curp', 'correo', 'telefono', 'contrasena'].map((id) => document.getElementById(id).value));
      comprueba(await tituloPaso(pg) === 'Quién eres' && vals[0] === NUEVA.nombre.toUpperCase() && vals[1] === NUEVA.curp && vals[2] === correo && vals[4] === 'una frase larga de prueba'
        && await pg.locator('[data-campo="foto"] .lista-arch li[data-estado="listo"]').count() === 1, `[pasos ${ancho}] cuenta: con «Atrás» hasta el primer paso no se pierde nada`);
      // «Cambiar» del resumen lleva al campo
      await alPaso(pg, 'Revisa y crea');
      await pulsa(pg, '[data-resumen-cuenta] [data-editar="telefono"]');
      comprueba(await tituloPaso(pg) === 'Cómo te avisamos' && await pg.evaluate(() => document.activeElement.id === 'telefono'), `[pasos ${ancho}] cuenta: «Cambiar» del resumen abre su paso con el foco en el campo`);
      // Estándar 1.8.0 (1.6.2, C4-05): «Atrás» del navegador regresa un paso y no saca de la cuenta escrita
      await pg.goBack({ timeout: 3000 }).catch(() => {});
      await pg.waitForFunction(() => document.querySelector('section[data-paso]:not([hidden])')?.dataset.titulo !== 'Cómo te avisamos', null, { timeout: 3000 }).catch(() => {});
      const trasAtrasCuenta = await tituloPaso(pg);
      comprueba(/cuenta\.html/.test(pg.url()) && await pg.isVisible('#formulario') && trasAtrasCuenta !== 'Cómo te avisamos' && await pg.inputValue('#contrasena') === 'una frase larga de prueba',
        `[pasos ${ancho}] cuenta: «Atrás» del navegador con la cuenta escrita regresa un paso sin salir ni perder nada (${trasAtrasCuenta})`);
      await alPaso(pg, 'Revisa y crea');
      comprueba((await pg.textContent(`${pasoVisible} [data-accion="enviar"]`)).trim() === 'Crear mi cuenta', `[pasos ${ancho}] cuenta: el botón con verbo, «Crear mi cuenta»`);
      await pulsa(pg, `${pasoVisible} [data-accion="enviar"]`);
      await pg.waitForSelector('[data-acuse]:not([hidden])');
      comprueba(await pg.isHidden('#formulario') && await pg.evaluate(() => localStorage.getItem('apd.borrador.cuenta')) === null, `[pasos ${ancho}] cuenta: con el teclado se crea; el acuse sin el formulario y sin borrador`);
      sinErr(errores, ancho, 'cuenta');
      await c.close();
    }
  }
  /* Revisar un dictaminador en teléfono chico: diez pasos; cada uno conserva su objetivo de 44 px y la barra se desplaza
     dentro de sí, no la página */
  {
    const { c, pg } = await nuevo(320, 700);
    await pg.goto(BASE + `revisar.html?folio=${dict.folio}`);
    await pg.waitForSelector('#formulario:not([hidden])');
    const r = await pg.evaluate(() => { const b = [...document.querySelectorAll('[data-barra] .pasos-btn')].map((x) => x.getBoundingClientRect()); const l = document.querySelector('[data-barra] .pasos'); return { n: b.length, min: Math.min(...b.map((x) => Math.min(x.width, x.height))), desplaza: l.scrollWidth > l.clientWidth, pagina: document.documentElement.scrollWidth }; });
    comprueba(r.n === 9 && r.min >= 44 && r.desplaza && r.pagina <= 321, `[pasos 320] revisar dictaminador: ${r.n} pasos de ${Math.round(r.min)} px o más; la barra se desplaza dentro de sí y la página no (${r.pagina} px)`);
    await c.close();
  }
}

/* ── Pantallas encimadas (reporte de Liber del 13/12/2026; SOLO=encimados) ──
   Lo que la auditoría del 12/12 no vio: (1) el aviso «Modo de prueba» sólo aparece con «Sin preguntas obligatorias»
   encendido, y ninguna prueba lo encendía, así que nadie vio la sesión del personal encimada sobre él; (2) un texto que
   se parte letra por letra (una columna de 0 px) no desborda ni se encima, así que la revisión automática no lo detectaba.
   Aquí: las pantallas del personal con el modo encendido, en teléfono y computadora, y un detector de texto letra por
   letra (un texto de 8 letras o más con un renglón por cada dos letras), también en la cita en pausa con y sin visor. */
async function encimados(navegador) {
  const t = (m) => `[encimados] ${m}`;
  const sinErrores = (errores, que) => comprueba(errores.length === 0, t(`${que}: sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));
  const pausa = datos.cita.find((x) => x.resultado === 'en_pausa' && x.programada_en.startsWith(datos.fecha_corte));
  const sPausa = datos.solicitud.find((x) => x.id === pausa.solicitud_id);
  const paginas = ['revision.html', 'revisar.html?folio=APD-S-2026-00062', 'citas.html', `cotejo.html?folio=${sPausa.folio}`, 'grupos.html',
    'material-personal.html', 'acreditaciones.html', 'aplicar.html', 'ventanilla.html'];
  // Textos partidos letra por letra dentro de <main>: cuántos renglones ocupa cada texto visible contra cuántas letras tiene
  const letraPorLetra = (pg) => pg.evaluate(() => {
    const malos = [];
    const recorre = document.createTreeWalker(document.querySelector('main') || document.body, NodeFilter.SHOW_TEXT);
    for (let n = recorre.nextNode(); n; n = recorre.nextNode()) {
      const letras = n.textContent.replace(/\s+/g, '');
      if (letras.length < 8 || !n.parentElement.checkVisibility()) continue;
      const r = document.createRange(); r.selectNodeContents(n);
      const renglones = new Set([...r.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top))).size;
      if (renglones >= letras.length / 2) malos.push(`«${n.textContent.trim().slice(0, 40)}» en ${renglones} renglones`);
    }
    return malos;
  });
  // Desde el 14/12/2026 (Liber: «con que aparezca una vez arriba, basta») el modo ya no pone aviso propio: sólo la franja
  const encima = (pg) => pg.evaluate(() => {
    const a = [...document.querySelectorAll('main .aviso')].find((x) => /Modo de prueba/.test(x.textContent)), s = document.querySelector('[data-sesion-personal]');
    if (!a || !s) return { hay: !!a };
    const ra = a.getBoundingClientRect();
    const tapan = [s, ...s.querySelectorAll('a, button, .sesion-nombre, .sesion-perfil')].filter((e) => {
      const r = e.getBoundingClientRect();
      return r.width && r.height && r.left < ra.right && r.right > ra.left && r.top < ra.bottom && r.bottom > ra.top;
    });
    return { hay: true, tapan: tapan.map((e) => e.textContent.trim().slice(0, 30)) };
  });
  for (const [ancho, alto] of [[390, 844], [1280, 900], [1920, 1000]]) {
    const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto } });
    await c.addInitScript(() => { try { sessionStorage.setItem('apd.pruebas.sinObligatorias', 'si'); } catch (e) { /* sin almacenamiento */ } });
    const pg = await c.newPage();
    const errores = [];
    pg.on('pageerror', (e) => errores.push(String(e)));
    let conAviso = 0;
    for (const p of paginas) {
      await pg.goto(BASE + p);
      await pg.waitForLoadState('networkidle');
      await pg.waitForTimeout(300);
      const r = await encima(pg);
      if (r.hay) conAviso++;
      comprueba(!r.hay, t(`${ancho} px, ${p}: con «Sin preguntas obligatorias» no aparece el aviso «Modo de prueba» (basta la franja de arriba)`));
      const malos = await letraPorLetra(pg);
      comprueba(!malos.length, t(`${ancho} px, ${p}: ningún texto se parte letra por letra${malos.length ? ` (${malos.slice(0, 3).join('; ')})` : ''}`));
    }
    comprueba(conAviso === 0, t(`${ancho} px: ninguna pantalla del personal repite el aviso de la versión de prueba (${conAviso} de ${paginas.length})`));
    // La cita en pausa sin el documento nuevo, con el visor abierto: la columna «Documento» no se queda sin ancho
    await pg.goto(BASE + `cotejo.html?folio=${sPausa.folio}`);
    await pg.waitForSelector('#formulario:not([hidden])');
    const fila = pg.locator('[data-doc]:has([data-sin-nuevo]:not([hidden]))').first();
    const ver = fila.locator('.doc-ver button, .doc-ver a').first();
    if (ancho >= 1024 && await ver.isVisible()) {
      await ver.click();
      await pg.waitForFunction(() => document.querySelector('[data-doc][data-viendo]'));
      await pg.waitForTimeout(300);
      const col = await fila.evaluate((e) => parseFloat(getComputedStyle(e).gridTemplateColumns));
      const malos = await letraPorLetra(pg);
      comprueba(col >= 150 && !malos.length, t(`${ancho} px: en la cita en pausa con el visor abierto, la columna «Documento» mide ${Math.round(col)} px y ningún texto se parte letra por letra${malos.length ? ` (${malos.slice(0, 3).join('; ')})` : ''}`));
    }
    sinErrores(errores, `encimados ${ancho}`);
    await c.close();
  }
}

/* ── Mensajes y continuidad (auditoría de seguimiento 2026-10-20, bloque 2; SOLO=continuidad) ──
   B6-01 (la sesión que terminó), B6-02 («Crea tu cuenta» avisa y recupera), B6-03 («Atrás» tras recuperar el borrador),
   B6-04/D4-03 (la versión escrita en la página), B1-02, B1-04, B1-05, C5-02 a C5-04 y el aviso de Citas (como RI-09). */
async function continuidad(navegador) {
  const t = (m) => `[continuidad] ${m}`;
  const nuevo = async (ancho, alto, sesion) => {
    const movil = ancho < 600;
    const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil });
    if (sesion) await c.addInitScript((id) => { try { if (!sessionStorage.getItem('prueba.sesion')) { localStorage.setItem('apd.sesion', JSON.stringify({ id })); sessionStorage.setItem('prueba.sesion', '1'); } } catch (e) { /* sin almacenamiento */ } }, sesion);
    const page = await c.newPage();
    const errores = [];
    page.on('pageerror', (e) => errores.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    return { c, page, errores };
  };
  const aviso = (pg) => pg.evaluate(() => { const a = document.querySelector('[data-estado-envio]:not([hidden])'); return a ? a.textContent.replace(/\s+/g, ' ').trim() : ''; });

  // B6-01: sin sesión, «Mi perfil» y «Cargar el documento correcto» dicen que la sesión terminó (no «otra pestaña») y, como
  // no tienen borrador, no prometen que lo capturado sigue (la solicitud, que sí lo tiene, se prueba en «romper 2», F1 2)
  {
    const { c, page, errores } = await nuevo(390, 844, CON_ORG.id);
    await page.goto(BASE + 'datos.html');
    await page.waitForSelector('[data-editar="contacto"]');
    await page.click('[data-editar="contacto"]');
    await page.waitForSelector('#form-contacto:not([hidden])');
    await page.fill('#form-contacto #telefono', '5512340000');
    await page.evaluate(() => localStorage.removeItem('apd.sesion'));
    await page.click('#form-contacto [data-accion="enviar"]');
    await page.waitForSelector('#form-contacto [data-estado-envio]:not([hidden]) a[href^="entrar.html?volver="]');
    const texto = await aviso(page);
    comprueba(/Tu sesión terminó\. No se guardó tu cambio: vuelve a entrar y hazlo otra vez/.test(texto) && !/otra pestaña|sigue en este dispositivo/.test(texto) && !errores.length,
      t(`B6-01: «Mi perfil» sin sesión dice que la sesión terminó y que el cambio no se guardó («${texto.slice(0, 100)}»)`));
    await c.close();
  }
  {
    const pausaHoy = datos.cita.find((x) => x.resultado === 'en_pausa' && x.programada_en.startsWith(datos.fecha_corte));
    const sp = datos.solicitud.find((x) => x.id === pausaHoy.solicitud_id);
    const { c, page, errores } = await nuevo(390, 844, sp.solicitante_id);
    await page.goto(BASE + `corregir.html?folio=${sp.folio}`);
    await page.waitForSelector('#formulario:not([hidden])');
    for (const campo of await page.$$('#formulario [data-campo^="doc_"]')) if (await campo.isVisible()) await (await campo.$('input[type="file"]')).setInputFiles(PDF);
    await page.evaluate(() => localStorage.removeItem('apd.sesion'));
    await page.click('#formulario [data-accion="enviar"]');
    await page.waitForSelector('#formulario [data-estado-envio]:not([hidden]) a[href^="entrar.html?volver="]');
    const texto = await aviso(page);
    comprueba(/Tu sesión terminó\. No se cargó nada: vuelve a entrar y carga otra vez/.test(texto) && !/otra pestaña|sigue en este dispositivo/.test(texto) && !errores.length,
      t(`B6-01: «Cargar el documento correcto» sin sesión dice que la sesión terminó y que no se cargó nada («${texto.slice(0, 100)}»)`));
    await c.close();
  }

  // B6-02 (decisión 6, «avisar y recuperar»): «Crea tu cuenta» escrita a mano avisa al recargar y al salir, ofrece
  // recuperar lo escrito sin la contraseña ni la fotografía (que nunca se guardan) y, al crear la cuenta, borra el borrador
  {
    const { c, page, errores } = await nuevo(390, 844);
    const dialogos = [];
    page.on('dialog', (d) => { dialogos.push(d.type()); d.accept().catch(() => {}); });
    await page.goto(BASE + 'index.html');
    await page.goto(BASE + 'cuenta.html');
    await page.waitForSelector('#formulario[data-formkit="listo"]');
    // Por pasos (decisión de Liber del 24/10/2026): la fecha de nacimiento se toma de la CURP; se llega hasta «Tu contraseña»
    const fecha = dma(NUEVA.nacimiento);
    const correo = `prueba.${NUEVA.curp.toLowerCase()}@ejemplo.local`;
    for (const [id, v] of [['nombre', NUEVA.nombre], ['primer_apellido', NUEVA.primer_apellido], ['segundo_apellido', NUEVA.segundo_apellido], ['curp', NUEVA.curp]]) await page.fill(`#${id}`, v);
    await sigPaso(page);
    for (const [id, v] of [['correo', correo], ['correo2', correo], ['telefono', '5512345678']]) await page.fill(`#${id}`, v);
    await sigPaso(page);
    await cargaFoto(page);
    await sigPaso(page);
    for (const [id, v] of [['contrasena', CONTRASENA], ['contrasena2', CONTRASENA]]) await page.fill(`#${id}`, v);
    await marcar(page, 'input[name="aviso"]');
    await page.waitForFunction((curp) => (localStorage.getItem('apd.borrador.cuenta') || '').includes(curp), NUEVA.curp);
    const guardado = await page.evaluate(() => localStorage.getItem('apd.borrador.cuenta'));
    // Desde el estándar 1.8.0 el borrador anota cuántos archivos no guardó (archivosSinGuardar: { foto: 1 }), para avisar
    // al recuperar; eso no es la fotografía. Lo que no debe estar es su contenido ni un campo «foto» con valor.
    const sinArchivos = JSON.stringify({ ...JSON.parse(guardado), archivosSinGuardar: undefined });
    comprueba(!guardado.includes(CONTRASENA) && !/"foto"|data:image/.test(sinArchivos), t('B6-02: el borrador de «Crea tu cuenta» no guarda la contraseña ni la fotografía'));
    await page.reload();
    await page.waitForSelector('[data-franja-borrador]:not([hidden])');
    comprueba(dialogos.includes('beforeunload') && await page.inputValue('#curp') === '', t(`B6-02: recargar con la cuenta escrita avisa antes de salir y ofrece recuperarla (${dialogos.join(', ') || 'sin aviso'})`));
    await page.click('[data-borrador="recuperar"]');
    await page.waitForSelector('[data-borrador-recuperado]:not([hidden])');
    // El borrador recuerda el paso: se vuelve a «Tu contraseña» y el foco va a su primer campo (RS-01)
    await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'contrasena');
    comprueba(await tituloPaso(page) === 'Tu contraseña', t('B6-02: al recuperar, la cuenta vuelve al paso en que se quedó («Tu contraseña»)'));
    const r = await page.evaluate(() => ({ curp: document.getElementById('curp').value, correo: document.getElementById('correo2').value, telefono: document.getElementById('telefono').value, fecha: document.getElementById('fecha_nacimiento').value,
      sexo: document.getElementById('sexo').value, contrasena: document.getElementById('contrasena').value + document.getElementById('contrasena2').value,
      foto: document.querySelectorAll('[data-campo="foto"] .lista-arch li').length, aviso: document.querySelector('input[name="aviso"]').checked, nota: document.querySelector('[data-borrador-recuperado]').textContent }));
    comprueba(r.curp === NUEVA.curp && r.correo === correo && r.telefono === '5512345678' && r.fecha === fecha && r.sexo && !r.contrasena && !r.foto && !r.aviso && /fotografía y tu contraseña/.test(r.nota),
      t(`B6-02: «Recuperar lo que escribiste» trae los datos, sin contraseña, fotografía ni casillas, y lo dice (${JSON.stringify(r).slice(0, 160)})`));
    dialogos.length = 0;
    await page.click('a.btn-atras');
    await page.waitForURL(/index\.html/);
    comprueba(dialogos.includes('beforeunload'), t('B6-02: salir de «Crea tu cuenta» con algo escrito avisa antes de salir'));
    await page.goto(BASE + 'cuenta.html');
    await page.click('[data-borrador="recuperar"]');
    await page.waitForFunction((curp) => document.getElementById('curp').value === curp, NUEVA.curp);
    await alPaso(page, 'Tu fotografía'); // la fotografía no se guarda: se pone otra vez (regresar no pierde lo demás)
    await cargaFoto(page);
    await sigPaso(page);
    await page.fill('#contrasena', CONTRASENA);
    await page.fill('#contrasena2', CONTRASENA);
    await marcar(page, 'input[name="aviso"]');
    await marcar(page, 'input[name="humano"]');
    await pulsaEnviar(page);
    await page.waitForSelector('[data-acuse]:not([hidden])');
    dialogos.length = 0;
    await page.reload();
    await page.waitForSelector('#formulario[data-formkit="listo"]', { state: 'attached' });
    comprueba(await page.evaluate(() => localStorage.getItem('apd.borrador.cuenta')) === null && await page.isHidden('[data-franja-borrador]') && !dialogos.length && !errores.length,
      t('B6-02: al crear la cuenta se borra el borrador; recargar ya no avisa ni ofrece recuperar'));
    await c.close();
  }

  // B6-03: después de recargar en «Documentos», cada «Atrás» cambia de paso o de página, tanto al recuperar el borrador
  // como al descartarlo (antes, el primero o el segundo no hacían nada)
  const sinTramite = SIN_TRAMITE;
  for (const accion of ['recuperar', 'descartar']) {
    const { c, page, errores } = await nuevo(390, 844, sinTramite.id);
    const paso = () => page.evaluate(() => { const x = [...document.querySelectorAll('section[data-paso]')].find((p) => !p.hidden); return x ? x.dataset.titulo : location.pathname.split('/').pop(); });
    await page.goto(BASE + 'tramites.html');
    await page.goto(BASE + 'solicitud.html');
    await aPerfil(page);
    await page.selectOption('#nivel_estudios', 'licenciatura');
    await page.fill('#carrera', 'Biología');
    await page.keyboard.press('Escape');
    // En poda no se pregunta la situación de la licenciatura (sesión de trabajo del 23/10/2026)
    if (await page.isVisible('[data-campo="estatus_estudios"]')) await marcar(page, 'input[name="estatus_estudios"][value="titulado"]');
    await siguiente(page);
    const enDocumentos = () => page.waitForFunction(() => { const x = [...document.querySelectorAll('section[data-paso]')].find((p) => !p.hidden); return x && x.dataset.titulo === 'Documentos'; });
    await enDocumentos();
    await page.waitForFunction(() => Object.keys(localStorage).some((k) => k.startsWith('apd.borrador.solicitud.') && /"paso":2/.test(localStorage.getItem(k))));
    await page.reload();
    await page.waitForSelector('[data-franja-borrador]:not([hidden])');
    if (accion === 'recuperar') {
      await page.click('[data-borrador="recuperar"]');
      await enDocumentos();
    } else {
      await page.click('[data-borrador="descartar"]');
      await page.click('[data-borrador="descartar-si"]');
      await page.waitForSelector('[data-franja-borrador]', { state: 'hidden' });
    }
    const vistos = [await paso()];
    for (let k = 0; k < (accion === 'recuperar' ? 3 : 1); k++) {
      const antes = page.url() + vistos[vistos.length - 1];
      await page.goBack();
      await page.waitForFunction((a) => location.href + ([...document.querySelectorAll('section[data-paso]')].find((p) => !p.hidden) || { dataset: { titulo: location.pathname.split('/').pop() } }).dataset.titulo !== a, antes, { timeout: 5000 }).catch(() => {});
      vistos.push(await paso());
    }
    const esperado = accion === 'recuperar' ? ['Documentos', 'Tu perfil', 'Trámite', 'tramites.html'] : ['Trámite', 'tramites.html'];
    comprueba(JSON.stringify(vistos) === JSON.stringify(esperado) && !errores.length,
      t(`B6-03: al ${accion} el borrador después de recargar, cada «Atrás» cambia de paso o de página (${vistos.join(' → ')})`));
    await c.close();
  }

  // B6-04 y D4-03 (decisión 7a): la versión va escrita en cada página; el distintivo y el menú de pruebas la leen de ahí,
  // ninguna pantalla pide VERSION y, sin red o con VERSION nuevo y la página de antes, se ve la versión de la página
  {
    const version = readFileSync(join(raiz, 'VERSION'), 'utf8').trim();
    const paginas = readdirSync(join(raiz, 'sitio')).filter((f) => f.endsWith('.html'));
    for (const modo of ['sin red', 'VERSION nuevo']) {
      const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: 390, height: 844 } });
      let pedidos = 0;
      await c.route('**/VERSION*', (r) => { pedidos += 1; return modo === 'sin red' ? r.abort('internetdisconnected') : r.fulfill({ body: '0.999\n', contentType: 'text/plain' }); });
      const page = await c.newPage();
      const distintos = [];
      for (const pg of paginas) {
        // Sin sesión, algunas pantallas llevan a «Entrar»: se mira la página en la que se queda
        await page.goto(BASE + pg, { waitUntil: 'networkidle' });
        let r = null;
        for (let i = 0; !r && i < 4; i++) {
          r = await page.waitForFunction(() => /Versión/.test((document.getElementById('version-sia') || {}).textContent || ''))
            .then(() => page.evaluate(() => ({ meta: (document.querySelector('meta[name="sia-version"]') || {}).content, distintivo: document.getElementById('version-sia').textContent })))
            .catch(() => page.waitForLoadState('networkidle').then(() => null));
        }
        r = r || { meta: null, distintivo: 'sin leer' };
        if (r.meta !== version || r.distintivo !== `Versión de prueba ${version}`) distintos.push(`${pg}: ${r.meta} · ${r.distintivo}`);
      }
      await page.goto(BASE + 'index.html');
      const menu = await page.waitForSelector('.menu-pruebas-boton', { timeout: 8000 }).then(() => true, () => false);
      comprueba(!distintos.length && !pedidos && menu, t(`B6-04 y D4-03 (${modo}): las ${paginas.length} pantallas llevan escrita la versión ${version}, la muestran sin pedir VERSION (${pedidos} pedidos) y el menú de pruebas aparece${distintos.length ? `; distintas: ${distintos.join(' | ')}` : ''}`));
      await c.close();
    }
  }
  // C5-02: la persona espera el curso (el personal arma los grupos): en «Mis trámites» no lee «espera de grupo»
  {
    const ins = datos.inscripcion.find((x) => !x.activa && /^Grupo cancelado/.test(x.motivo_baja || '')
      && datos.solicitud.some((s) => s.id === x.solicitud_id && s.estado === 'lista_para_curso' && datos.solicitante.some((p) => p.id === s.solicitante_id && p.estado === 'activa')));
    const s = datos.solicitud.find((x) => x.id === ins.solicitud_id);
    const { c, page, errores } = await nuevo(390, 844, s.solicitante_id);
    await page.goto(BASE + 'tramites.html');
    await page.waitForSelector('text=Tu grupo se canceló');
    const texto = await page.textContent('main');
    comprueba(/Sigues en espera de un curso/.test(texto) && !/espera de grupo/i.test(texto) && !errores.length, t('C5-02: con su grupo cancelado, «Mis trámites» dice «en espera de un curso» y no «espera de grupo»'));
    await c.close();
  }
  // C5-03 y C5-04: en las pantallas del personal la franja de ubicación no habla de tú; «Vence el» con la misma mayúscula
  // que «Vencida el»; ninguna oración con dos «:» (la razón de un día que no se puede va entre paréntesis)
  {
    const { c, page, errores } = await nuevo(1280, 900);
    const dosPuntos = () => page.evaluate(() => {
      const fuera = (n) => n.closest('.ubicacion-prueba, .entorno-pruebas, dialog, script, style, .solo-lector');
      const textos = [...document.querySelectorAll('main p, main li, main span, main [role="alert"], main .aviso-texto')].filter((n) => !fuera(n) && n.childElementCount === 0).map((n) => n.textContent.replace(/\s+/g, ' ').trim());
      return textos.flatMap((x) => x.split(/(?<=[.!?])\s+/)).filter((o) => (o.match(/: /g) || []).length > 1);
    });
    await page.goto(BASE + 'grupos.html?curso=poda-renovacion&paso=3');
    await listoGrupos(page);
    const ubic = await page.waitForSelector('nav.ubicacion-prueba').then((n) => n.getAttribute('aria-label'));
    const espera = await page.$$eval('.plan-persona-espera > *', (xs) => xs.map((x) => x.textContent.trim()));
    const conVence = espera.filter((x) => /^vence el/i.test(x));
    comprueba(ubic === 'Ubicación en el trámite (versión de prueba)', t(`C5-03: la franja de ubicación del personal se llama «${ubic}»`));
    comprueba(conVence.length > 0 && conVence.every((x) => x.startsWith('Vence el')) && espera.some((x) => /^Vencida el/.test(x)),
      t(`C5-04: en la espera de renovación «Vencida el» y «Vence el» llevan la misma mayúscula (${conVence.length} con «Vence el»)`));
    const doblesG = await dosPuntos();
    comprueba(!doblesG.length && /^No disponible: ya pasó, faltan menos de \d+ días o ya hay \d+ grupos$/.test(await page.textContent('[data-leyenda-no]')), t(`C5-04: «Grupos» no tiene oraciones con dos «:» y la leyenda de lo que no está disponible lleva uno solo${doblesG.length ? `: ${doblesG.slice(0, 3).join(' | ')}` : ''}`));
    // Paso 2 del curso de un día: un día que no se puede, tocado, se dice con un solo «:» (la razón va entre paréntesis)
    await page.click('[data-barra] [data-ir="1"]');
    await page.waitForFunction(() => FormKit.pasos.actual() === 1);
    await page.click('.arm-dia-curso[aria-disabled="true"]', { force: true }); // aria-disabled: se toca igual y dice por qué no
    await page.waitForFunction(() => /no se puede: faltan menos de \d+ días \(el curso empieza/.test(document.querySelector('[data-cal-estado]').textContent));
    const dobles = await dosPuntos();
    comprueba(!dobles.length && !errores.length, t(`C5-04: «Grupos» dice por qué un día del curso no se puede sin dos «:» seguidos${dobles.length ? `: ${dobles.slice(0, 3).join(' | ')}` : ''}`));
  }

}

/* ── Tareas y estados del personal (auditoría de seguimiento 2026-10-20, bloque 3; SOLO=tareas) ──
   Con los datos ficticios de siempre; lo que necesita volumen está en herramientas/probar-volumen.mjs. */
async function tareasPersonal(navegador) {
  const t = (m) => `[tareas] ${m}`;
  const nuevo = async (ancho, alto, sesion) => {
    const movil = ancho < 600;
    const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil });
    if (sesion) await c.addInitScript((id) => { try { if (!sessionStorage.getItem('prueba.sesion')) { localStorage.setItem('apd.sesion', JSON.stringify({ id })); sessionStorage.setItem('prueba.sesion', '1'); } } catch (e) { /* sin almacenamiento */ } }, sesion);
    const page = await c.newPage();
    const errores = [];
    page.on('pageerror', (e) => errores.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    return { c, page, errores };
  };

  // C1-04: en una solicitud reenviada, lo que se le pidió corregir está junto al documento corregido; «Revisiones
  // anteriores» queda cerrado (Liber, 22/12/2026: ya no abre desplegado, estorbaba la tarea)
  {
    const { c, page, errores } = await nuevo(1280, 900);
    const reenv = datos.solicitud.find((s) => s.estado === 'enviada' && datos.revision.some((r) => r.solicitud_id === s.id)
      && datos.documento.some((d) => d.solicitud_id === s.id && d.estado === 'con_observacion' && d.observacion));
    const doc = datos.documento.filter((d) => d.solicitud_id === reenv.id && d.estado === 'con_observacion' && d.observacion).pop();
    await page.goto(BASE + `revisar.html?folio=${reenv.folio}`);
    await page.waitForSelector('#formulario:not([hidden])');
    const bloque = await page.textContent(`[data-doc="${doc.requisito}"]`);
    comprueba(!(await page.$eval('[data-anteriores]', (d) => d.open)) && bloque.includes('Corregido para esta revisión') && bloque.includes(`Se le pidió: ${doc.observacion}`) && !errores.length,
      t(`C1-04: ${reenv.folio}, junto al documento corregido «Se le pidió: ${doc.observacion.slice(0, 40)}…» y las revisiones anteriores cerradas`));
    await c.close();
  }

  // C1-07 (decisión 12 a): «Mostrar: Por atender» en «Citas» deja sólo las citas del día sin resultado, queda en la
  // dirección (?ver=por-atender) y sobrevive a recargar. C4-03: la búsqueda sobrevive a «Atrás» y a recargar (en esta
  // pestaña, no en la dirección), y al llegar de nuevo desde el menú la agenda empieza sin búsqueda.
  {
    const { c, page, errores } = await nuevo(1280, 900);
    await page.goto(BASE + 'citas.html');
    await page.waitForSelector('[data-filas] tr', { state: 'attached' });
    const dia = await page.evaluate(() => APD.cargar().then((d) => {
      const por = {};
      for (const x of APD_PERSONAL.citas(d)) { const k = APD_PERSONAL.diaDe(x.en); (por[k] ||= []).push(x.pendiente); }
      // Un día con citas ya cerradas (y, si lo hay, con alguna abierta) y el folio de una cita abierta, para buscarla
      const dias = Object.keys(por).sort();
      const k = dias.find((x) => por[x].some(Boolean) && por[x].some((v) => !v)) || dias.find((x) => por[x].some((v) => !v));
      const abierta = APD_PERSONAL.citas(d).find((x) => x.pendiente);
      return { dia: k, abiertas: por[k].filter(Boolean).length, todas: por[k].length, folio: abierta.s.folio };
    }));
    await page.goto(BASE + `citas.html?dia=${dia.dia}`);
    await page.waitForSelector('[data-filas] tr', { state: 'attached' });
    await page.selectOption('#ver', 'por-atender');
    const filtrada = () => page.waitForFunction(() => /sin resultado|No quedan citas por atender/.test(document.querySelector('[data-cuenta]').textContent));
    await filtrada();
    const vis = () => page.$$eval('[data-filas] tr:not([hidden])', (l) => l.map((tr) => Boolean(tr.querySelector('a'))));
    const conFiltro = await vis();
    comprueba(conFiltro.length === dia.abiertas && conFiltro.every(Boolean) && (dia.abiertas || await page.isVisible('[data-tabla-vacia]')) && /[?&]ver=por-atender/.test(page.url()),
      t(`C1-07: el ${dia.dia}, «Por atender» deja ${conFiltro.length} de ${dia.todas} citas, las que no tienen resultado, y queda en la dirección`));
    await page.reload();
    await filtrada();
    comprueba((await page.inputValue('#ver')) === 'por-atender' && (await vis()).length === dia.abiertas, t('C1-07: al recargar sigue en «Por atender»'));
    await page.selectOption('#ver', '');
    const folio = dia.folio;
    await page.fill('#buscar', folio);
    await page.waitForFunction(() => /coincide/.test(document.querySelector('[data-cuenta]').textContent));
    const cuenta = await page.textContent('[data-cuenta]');
    await page.locator('[data-filas] tr:not([hidden]) a').first().click();
    await page.waitForURL(/cotejo\.html/);
    await page.goBack();
    await page.waitForFunction(() => /coincide/.test(document.querySelector('[data-cuenta]').textContent));
    const atras = [await page.inputValue('#buscar'), await page.textContent('[data-cuenta]')];
    await page.reload();
    await page.waitForFunction(() => /coincide/.test(document.querySelector('[data-cuenta]').textContent));
    const recarga = [await page.inputValue('#buscar'), await page.textContent('[data-cuenta]')];
    comprueba(atras[0] === folio && atras[1] === cuenta && recarga[0] === folio && recarga[1] === cuenta && !page.url().includes(folio),
      t(`C4-03: la búsqueda «${folio}» sigue con «Atrás» y al recargar («${cuenta}»), sin quedar en la dirección`));
    await page.goto(BASE + 'citas.html');
    await page.waitForSelector('[data-filas] tr', { state: 'attached' });
    await page.waitForFunction(() => !/Cargando/.test(document.querySelector('[data-cuenta]').textContent));
    comprueba((await page.inputValue('#buscar')) === '' && !errores.length, t(`C4-03: al llegar de nuevo, la agenda empieza sin búsqueda${errores.length ? `; errores: ${errores[0]}` : ''}`));
    await c.close();
  }

  // C4-01: los filtros de la bandeja quedan en la dirección y sobreviven a «Atrás» y a recargar; «Revisar una solicitud»
  // regresa a la bandeja con ellos. C4-02: la cuenta filtrada dice con qué filtros. En teléfono (filtros plegados) y en
  // escritorio.
  for (const [ancho, alto] of [[390, 844], [1280, 900]]) {
    const { c, page, errores } = await nuevo(ancho, alto);
    const tam = ancho < 600 ? 'teléfono' : 'escritorio';
    await page.goto(BASE + 'revision.html');
    await page.waitForSelector('[data-filas] tr', { state: 'attached' });
    if (await page.isVisible('[data-filtrar]')) await page.click('[data-filtrar]');
    await page.selectOption('#f_tipo', 'poda');
    await page.selectOption('#f_vuelta', 'primera');
    await page.waitForFunction(() => /Se muestran/.test(document.querySelector('[data-cuenta]').textContent));
    const cuenta = (await page.textContent('[data-cuenta]')).trim();
    const n = (await page.$$('[data-filas] tr:not([hidden])')).length;
    comprueba(/[?&]tipo=poda/.test(page.url()) && /[?&]vuelta=primera/.test(page.url()) && /\(Poda y derribo · Primera revisión\)/.test(cuenta),
      t(`C4-01 y C4-02 (${tam}): los filtros van en la dirección y la cuenta los nombra («${cuenta}»)`));
    await Promise.all([page.waitForURL(/revisar\.html/), page.locator('[data-filas] tr:not([hidden]) a').first().click()]);
    await page.waitForLoadState('load');
    const vuelta = await page.getAttribute('a.btn-atras', 'href');
    await page.goBack();
    await page.waitForFunction((x) => document.querySelector('[data-cuenta]').textContent.trim() === x, cuenta);
    const atras = [await page.inputValue('#f_tipo'), await page.inputValue('#f_vuelta'), (await page.$$('[data-filas] tr:not([hidden])')).length];
    await page.reload();
    await page.waitForFunction((x) => document.querySelector('[data-cuenta]').textContent.trim() === x, cuenta);
    const recarga = [await page.inputValue('#f_tipo'), await page.inputValue('#f_vuelta'), (await page.$$('[data-filas] tr:not([hidden])')).length];
    comprueba(atras.join() === `poda,primera,${n}` && recarga.join() === `poda,primera,${n}` && /^revision\.html\?(?=.*tipo=poda)(?=.*vuelta=primera)/.test(vuelta || '') && !errores.length,
      t(`C4-01 (${tam}): con «Atrás» y al recargar siguen los filtros y las ${n} solicitudes; «Solicitudes por revisar» regresa con ellos (${vuelta})`));
    await c.close();
  }

  // C4-05: la bandeja se entera de una revisión registrada en otra pestaña (la fila sale y la cuenta baja)
  {
    const { c, page, errores } = await nuevo(1280, 900);
    await page.goto(BASE + 'revision.html');
    await page.waitForSelector('[data-filas] tr', { state: 'attached' });
    const total = (await page.$$('[data-filas] tr')).length;
    const folio = await page.getAttribute('[data-filas] tr', 'data-folio');
    const otra = await c.newPage();
    await otra.goto(BASE + `revisar.html?folio=${folio}`);
    await otra.waitForSelector('#formulario', { state: 'attached' });
    await otra.evaluate((F) => APD_PERSONAL.guardaRevision(F, { resultado: 'con_observaciones', texto: 'Con observaciones', datos: {}, revisor: 'revision.prueba', en: new Date().toISOString() }), folio);
    await page.bringToFront();
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.waitForFunction((F) => !document.querySelector(`[data-filas] tr[data-folio="${F}"]`), folio, { timeout: 8000 }).catch(() => {});
    const despues = (await page.$$('[data-filas] tr')).length;
    comprueba(despues === total - 1 && new RegExp(`^${total - 1} solicitud`).test((await page.textContent('[data-cuenta]')).trim()) && !errores.length,
      t(`C4-05: revisada en otra pestaña, ${folio} sale de la bandeja (${total} → ${despues}) y la cuenta baja`));
    await c.close();
  }

  // C2-02: «Mis trámites» con grupo confirmado, en 390 × 844: cuándo, a qué hora y dónde, arriba en un recuadro como el de
  // la cita, con la fecha larga, y en la primera pantalla
  {
    const ins = datos.inscripcion.find((i) => i.activa && ['confirmado', 'en_curso'].includes((datos.grupo.find((g) => g.id === i.grupo_id) || {}).estado)
      && (datos.solicitud.find((s) => s.id === i.solicitud_id) || {}).estado === 'inscrita');
    const quien = datos.solicitud.find((s) => s.id === ins.solicitud_id).solicitante_id;
    const { c, page, errores } = await nuevo(390, 844, quien);
    await page.goto(BASE + 'tramites.html');
    await page.waitForSelector('[data-solicitudes] .ficha-cita');
    const r = await page.evaluate(() => {
      const caja = document.querySelector('[data-solicitudes] .ficha-cita');
      const dt = (re) => [...caja.querySelectorAll('dt, .datos-etiqueta')].find((x) => re.test(x.textContent));
      const inicio = dt(/Preséntate el|Tu curso empezó el/);
      const lugar = dt(/Lugar del curso/);
      const sigue = caja.closest('.ficha').querySelector('.ficha-sigue');
      return { valor: inicio ? inicio.nextElementSibling.textContent.trim() : '', lugarY: lugar ? lugar.getBoundingClientRect().bottom + scrollY : 1e9,
        antes: Boolean(sigue) && Boolean(caja.compareDocumentPosition(sigue) & Node.DOCUMENT_POSITION_FOLLOWING), ventana: innerHeight };
    });
    comprueba(/^(lunes|martes|miércoles|jueves|viernes|sábado|domingo) \d{1,2} de [a-z]+ de \d{4}( a las \d{1,2}:\d{2})?$/.test(r.valor) && r.lugarY < r.ventana && r.antes && !errores.length,
      t(`C2-02: con grupo, «${r.valor}» y el lugar en un recuadro antes de «Qué sigue», en la primera pantalla (hasta ${Math.round(r.lugarY)} de ${r.ventana} px)`));
    await c.close();
  }

  // C4-04: las personas elegidas en el planeador de «Grupos» siguen marcadas al recargar; al llegar de nuevo, ninguna
  {
    const { c, page, errores } = await nuevo(1280, 900);
    // (desde el 24/10, en el paso 3 de «Grupos»: al llegar se proponen las que más esperan)
    await page.goto(BASE + 'grupos.html?curso=poda-nueva&paso=3');
    await listoGrupos(page);
    const marcadas = () => page.$$eval('.plan-persona input:checked', (l) => l.map((k) => k.value).sort().join());
    const propuesta = await marcadas();
    const dos = await page.$$eval('.plan-persona input', (l) => l.slice(0, 2).map((k) => k.value));
    await soloA(page, dos);
    const antes = await marcadas();
    await page.reload();
    await listoGrupos(page);
    const recarga = await marcadas();
    await page.goto(BASE + 'grupos.html?curso=poda-nueva&paso=3');
    await listoGrupos(page);
    const nueva = await marcadas();
    comprueba(antes.split(',').length === 2 && recarga === antes && nueva === propuesta && nueva !== antes && !errores.length,
      t(`C4-04: las 2 elegidas siguen al recargar (${recarga}) y al llegar de nuevo vuelve la propuesta de las que más esperan`));
    await c.close();
  }

  // C3-02: en la solicitud y en «Carga el documento correcto», el formato y el tamaño se dicen una vez y no en cada
  // documento. C3-03 (decisión 13 a): la solicitud ya no pide «No soy un programa automático» (sí «Crea tu cuenta»)
  {
    const { c, page, errores } = await nuevo(390, 844, CON_ORG.id);
    await page.goto(BASE + 'solicitud.html');
    await page.waitForSelector('[data-si="tramite=poda_nueva"] [data-campo^="doc_"] .zona-carga', { state: 'attached' });
    await page.waitForLoadState('load');
    const r = await page.evaluate(() => {
      const zonas = [...document.querySelectorAll('[data-campo^="doc_"]')];
      return { zonas: zonas.length, conLimite: zonas.filter((z) => /Formato admitido|Un archivo de hasta/.test(z.textContent)).length,
        bajada: [...document.querySelectorAll('.bajada')].some((b) => /archivos PDF de hasta 5 MB/.test(b.textContent)),
        humano: Boolean(document.querySelector('input[name="humano"]')), trampa: Boolean(document.querySelector('[data-trampa] input[name="sitio_web"]')) };
    });
    const [cuenta, corregir] = await page.evaluate(() => Promise.all(['cuenta.html', 'corregir.html'].map((u) => fetch(u).then((x) => x.text()))));
    comprueba(r.zonas >= 18 && r.conLimite === 0 && r.bajada && !/data-limite-texto/.test(corregir.replace(/<!--[\s\S]*?-->/g, '')) && /Sólo PDF, de hasta 5 MB/.test(corregir),
      t(`C3-02: ninguna de las ${r.zonas} zonas de carga de la solicitud repite el formato; la bajada y «Carga el documento correcto» lo dicen una vez`));
    comprueba(!r.humano && r.trampa && /name="humano"/.test(cuenta) && !errores.length, t('C3-03: la solicitud no pide «No soy un programa automático» (queda la trampa); «Crea tu cuenta» sí'));
    await c.close();
  }

  // C4-06: «Mis trámites» abierta y, en otra pestaña, se entra con otra cuenta (o se sale): la pestaña vieja lo dice y deja
  // de mostrar los trámites de la persona anterior
  for (const salir of [false, true]) {
    const [X, Y] = datos.solicitante.filter((p) => p.estado === 'activa' && datos.solicitud.some((s) => s.solicitante_id === p.id && !FINALES.includes(s.estado)));
    const { c, page, errores } = await nuevo(390, 844, X.id);
    await page.goto(BASE + 'tramites.html');
    await page.waitForSelector('[data-solicitudes] .ficha');
    await page.waitForLoadState('load');
    const otra = await c.newPage();
    await otra.goto(BASE + 'index.html');
    await otra.evaluate((id) => { if (id) localStorage.setItem('apd.sesion', JSON.stringify({ id })); else localStorage.removeItem('apd.sesion'); }, salir ? null : Y.id);
    await page.bringToFront();
    await page.waitForSelector('[data-sesion-cambio]', { timeout: 8000 }).catch(() => {});
    const aviso = (await page.textContent('[data-sesion-cambio]').catch(() => '')) || '';
    comprueba((salir ? /Tu sesión terminó/.test(aviso) : /Tu sesión cambió en otra pestaña/.test(aviso)) && await page.isHidden('[data-solicitudes]') && await page.isVisible('[data-sesion-cambio] a[href^="entrar.html?volver="]') && !errores.length,
      t(`C4-06: ${salir ? 'se salió' : 'se entró con otra cuenta'} en otra pestaña y «Mis trámites» lo dice sin mostrar los trámites de antes («${aviso.replace(/\s+/g, ' ').trim()}»)`));
    await c.close();
  }
}

/* ── Formas de fecha (auditoría de seguimiento 2026-10-20, bloque 6, C5-01; SOLO=fechas) ──
   Decisión de Liber del 20/10 (puntos 16 b y 17 b): fecha larga para lo que se recuerda («martes 20 de octubre de 2026
   a las 10:00», APD.fechaLarga), 20/10/2026 en tablas y datos («20/10/2026 10:00», APD.fechaCorta) y el acuse con la
   fecha larga del estándar. Recorre las 21 pantallas con los casos del menú de pruebas y falla si aparece otra forma
   (el clasificador está en herramientas/formatos-fecha.mjs); antes había 14 formas, hasta 5 en una pantalla. */
async function formatosFecha(navegador) {
  const t = (m) => `[formas de fecha] ${m}`;
  const { clasifica, CASOS_CLASIFICADOR } = await import('./formatos-fecha.mjs');

  // 1 · El clasificador: lo decidido pasa y cada forma vieja de C5-01 se detecta
  const malClasificados = CASOS_CLASIFICADOR.filter(([texto, ok]) => { const r = clasifica(texto); return (r.length > 0 && r.every((x) => x.permitida)) !== ok; });
  comprueba(!malClasificados.length, t(`el clasificador acepta lo decidido y detecta las ${CASOS_CLASIFICADOR.filter((x) => !x[1]).length} formas viejas${malClasificados.length ? ': falla con ' + malClasificados.map((x) => `«${x[0]}»`).join(', ') : ''}`));

  // 2 · Las dos funciones, en tres zonas horarias del navegador: el resultado es siempre el de la Ciudad de México
  const ESPERADO = {
    larga: 'martes 20 de octubre de 2026',
    largaHoraTexto: 'martes 20 de octubre de 2026 a las 9:00',
    medianoche: 'miércoles 21 de octubre de 2026 a las 0:00',
    medianocheCorta: '21/10/2026 0:00',
    cambioDeDia: '20/10/2026 21:30',
    cambioDeDiaLarga: 'martes 20 de octubre de 2026 a las 21:30',
    corta: '20/10/2026',
    cortaSinHoraDeInstante: '20/10/2026',
    anioNuevo: 'viernes 1 de enero de 2027',
    mayuscula: 'Martes 20 de octubre de 2026',
    vacias: ['', '', '', ''],
    hora: '0:00'
  };
  for (const zona of [ZONA, 'UTC', 'Asia/Tokyo']) {
    const c = await navegador.newContext({ timezoneId: zona, locale: 'en-US' });
    const pg = await c.newPage();
    await pg.goto(BASE + 'index.html');
    await pg.waitForFunction(() => window.APD);
    const r = await pg.evaluate(() => (!APD.fechaLarga || !APD.fechaCorta ? {} : {
      larga: APD.fechaLarga('2026-10-20'),
      largaHoraTexto: APD.fechaLarga('2026-10-20', { hora: '09:00:00' }),
      medianoche: APD.fechaLarga('2026-10-21T06:00:00Z', { hora: true }),
      medianocheCorta: APD.fechaCorta('2026-10-21T00:00:00-06:00', { hora: true }),
      cambioDeDia: APD.fechaCorta('2026-10-21T03:30:00Z', { hora: true }),
      cambioDeDiaLarga: APD.fechaLarga('2026-10-21T03:30:00Z', { hora: true }),
      corta: APD.fechaCorta('2026-10-20'),
      cortaSinHoraDeInstante: APD.fechaCorta('2026-10-21T03:30:00Z'),
      anioNuevo: APD.fechaLarga('2027-01-01'),
      mayuscula: APD.fechaLarga('2026-10-20', { mayuscula: true }),
      vacias: [APD.fechaLarga(null), APD.fechaCorta(''), APD.fechaLarga('no es fecha'), APD.fechaCorta(undefined, { hora: true })],
      hora: APD.hora('2026-10-21T06:00:00Z')
    }));
    const distintas = Object.keys(ESPERADO).filter((k) => JSON.stringify(r[k]) !== JSON.stringify(ESPERADO[k]));
    comprueba(!distintas.length, t(`APD.fechaLarga y APD.fechaCorta con el navegador en ${zona}: medianoche «${r.medianoche}», cambio de día «${r.cambioDeDia}», sin hora «${r.larga}» y «${r.corta}»${distintas.length ? ` · distinto: ${distintas.map((k) => `${k} «${r[k]}»`).join(', ')}` : ''}`));
    await c.close();
  }

  // 3 · Recorrido: renglones visibles, bloques ocultos y nombres accesibles, sin lo que sólo existe en la prueba
  const extrae = () => {
    const limpio = (x) => String(x || '').replace(/[ \t ]+/g, ' ').trim();
    const lineas = (x) => String(x || '').split(/\n+/).map(limpio).filter(Boolean);
    const dePrueba = (e) => e.closest('.entorno-pruebas, .ubicacion-prueba, .version-sia, dialog.menu-pruebas, .menu-pruebas-boton');
    const acuse = new Set([...document.querySelectorAll('[data-acuse], .acuse')].flatMap((e) => lineas(e.innerText || e.textContent)));
    const quitar = new Set([...document.querySelectorAll('.entorno-pruebas, .ubicacion-prueba, .version-sia, dialog.menu-pruebas, .menu-pruebas-boton')].flatMap((e) => lineas(e.innerText)));
    const r = new Map();
    for (const l of lineas(document.body.innerText)) if (!quitar.has(l)) r.set(l, acuse.has(l));
    for (const e of document.querySelectorAll('[hidden], dialog:not([open]), template')) {
      if (dePrueba(e) || e.closest('script,style')) continue;
      for (const l of lineas(e.tagName === 'TEMPLATE' ? e.content.textContent : e.textContent)) if (!r.has(l)) r.set(l, acuse.has(l));
    }
    for (const e of document.querySelectorAll('[aria-label],[title],[placeholder],img[alt]')) {
      if (dePrueba(e)) continue;
      for (const a of ['aria-label', 'title', 'placeholder', 'alt']) { const v = e.getAttribute(a); if (v && v.trim()) r.set(limpio(v), false); }
    }
    return [...r].map(([texto, enAcuse]) => ({ texto, acuse: enAcuse }));
  };
  const porPantalla = new Map();
  const anota = (pantalla, estado, renglones) => {
    const p = porPantalla.get(pantalla) || { estados: 0, formas: new Set(), malas: [] };
    p.estados++;
    for (const { texto, acuse } of renglones) {
      if (texto.length > 400) continue;
      for (const x of clasifica(texto, { acuse })) { p.formas.add(x.forma); if (!x.permitida) p.malas.push(`${estado}: ${x.forma} en «${texto.slice(0, 110)}»`); }
    }
    porPantalla.set(pantalla, p);
  };
  const errores = [];
  const visita = async (pantalla, url, { sesion, ancho = 1280, antes } = {}) => {
    const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: 900 }, isMobile: ancho < 600, hasTouch: ancho < 600 });
    if (sesion) await c.addInitScript((id) => { try { localStorage.setItem('apd.sesion', JSON.stringify({ id })); } catch (e) { /* sin almacenamiento */ } }, sesion);
    const pg = await c.newPage();
    pg.on('pageerror', (e) => errores.push(`${url}: ${e.message}`));
    pg.on('dialog', (d) => d.dismiss().catch(() => {}));
    await pg.goto(BASE + url);
    await pg.waitForLoadState('networkidle');
    await pg.waitForFunction(() => !/Cargando/.test((document.querySelector('main') || document.body).innerText), null, { timeout: 8000 }).catch(() => {});
    if (antes) await antes(pg);
    anota(pantalla, url, await pg.evaluate(extrae));
    await c.close();
  };

  // Los casos del menú de pruebas (persona), como los arma el menú
  const c0 = await navegador.newContext({ timezoneId: ZONA });
  const p0 = await c0.newPage();
  await p0.goto(BASE + 'index.html');
  await p0.waitForFunction(() => window.APD && window.APD_CASOS_PRUEBA);
  const casos = await p0.evaluate(() => APD.cargar().then((d) => APD_CASOS_PRUEBA.lista(d).flatMap((g) => g.casos.map((x) => ({ clave: x.clave, persona: x.persona ? x.persona.id : null, migrada: Boolean(x.migrada), pantalla: x.pantalla || null })))));
  await c0.close();
  for (const x of casos) {
    if (x.pantalla || !x.persona) continue;
    if (x.migrada) { await visita('cuenta', `cuenta.html?migrada=${encodeURIComponent(x.persona)}`, { ancho: 390 }); continue; }
    await visita('tramites', 'tramites.html', { sesion: x.persona, ancho: 390 });
    if (/^cita|pausa/.test(x.clave)) await visita('corregir', 'corregir.html', { sesion: x.persona, ancho: 390 });
  }
  // «Cargar el documento correcto» de la cita en pausa de hoy: «En tu cita del martes … a las …»
  const pausaHoy = datos.cita.find((x) => x.resultado === 'en_pausa' && x.programada_en.startsWith(datos.fecha_corte));
  const sPausaHoy = datos.solicitud.find((x) => x.id === pausaHoy.solicitud_id);
  await visita('corregir', `corregir.html?folio=${sPausaHoy.folio}`, { sesion: sPausaHoy.solicitante_id, ancho: 390, antes: (pg) => pg.waitForSelector('#formulario:not([hidden])') });
  // La solicitud: nueva y con observaciones (lo que se pidió corregir, con sus fechas)
  const sinTramite = SIN_TRAMITE;
  await visita('solicitud', 'solicitud.html', { sesion: sinTramite.id, ancho: 390 });
  await visita('solicitud', `solicitud.html?folio=${conObs.folio}`, { sesion: conObs.solicitante_id, ancho: 390 });
  const acreditada = casos.find((x) => x.clave === 'acreditada');
  if (acreditada) await visita('datos', 'datos.html', { sesion: acreditada.persona, ancho: 390 });
  for (const u of ['index.html', 'entrar.html', 'material.html']) await visita(u.replace('.html', ''), u, { ancho: 390 });
  for (const a of [datos.acreditacion.find((x) => x.vence_en > datos.fecha_corte && x.numero), datos.acreditacion.find((x) => x.vence_en < datos.fecha_corte && x.numero)].filter(Boolean)) {
    await visita('verificar', 'verificar.html', { ancho: 390, antes: async (pg) => { await pg.fill('#numero', a.numero); await pg.click('[data-accion="enviar"]'); await pg.waitForSelector('[data-resultado]:not([hidden]), .resultado:not([hidden]), [data-estado-envio]:not([hidden])', { timeout: 8000 }).catch(() => {}); } });
  }
  // El acuse de «Crea tu cuenta», con los datos ficticios del menú: conserva la fecha larga del estándar (decisión 17 b)
  await visita('cuenta (acuse)', 'cuenta.html', { ancho: 390, antes: async (pg) => {
    await pg.click('.menu-pruebas-boton'); await pg.click('dialog.menu-pruebas >> text="Llenar con datos ficticios"');
    await pg.evaluate(() => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); });
    await pg.waitForFunction(() => document.querySelector('#curp') && document.querySelector('#curp').value.length === 18);
    // «Crea tu cuenta» por pasos (24/10/2026): la fotografía ficticia, en su paso, y luego «Crear mi cuenta» en el último
    await pg.waitForSelector('[data-campo="foto"] .lista-arch li[data-estado="listo"]', { state: 'attached' });
    await pulsaEnviar(pg);
    await pg.waitForSelector('[data-acuse]:not([hidden])', { timeout: 15000 });
  } });
  // El personal, con los datos ficticios
  await visita('revision', 'revision.html');
  for (const s of datos.solicitud.filter((x) => x.estado === 'enviada').slice(0, 4)) await visita('revisar', `revisar.html?folio=${s.folio}`);
  await visita('citas', 'citas.html');
  for (const s of datos.solicitud.filter((x) => x.estado === 'validada_en_linea')) await visita('cotejo', `cotejo.html?folio=${s.folio}`);
  for (const curso of ['poda-nueva', 'poda-renovacion', 'dictaminador-nueva', 'dictaminador-renovacion']) {
    // «Grupos» paso a paso (24/10/2026): el calendario (paso 2) y el resumen (paso 4); antes, el planeador y «Programar»
    await visita('grupos', `grupos.html?curso=${curso}&paso=2`);
    await visita('grupos', `grupos.html?curso=${curso}&paso=4`);
  }
  await visita('grupos', 'grupos.html');
  for (const g of datos.grupo) await visita('grupo', `grupo.html?folio=${g.folio}`);
  await visita('asistencia', 'asistencia.html');
  for (const g of datos.grupo.filter((x) => ['en_curso', 'concluido', 'confirmado'].includes(x.estado))) await visita('asistencia', `asistencia.html?folio=${g.folio}`, { ancho: 390 });
  await visita('aplicar', 'aplicar.html');
  for (const g of datos.grupo.filter((x) => ['en_curso', 'concluido'].includes(x.estado))) await visita('aplicar', `aplicar.html?folio=${g.folio}`);
  await visita('material-personal', 'material-personal.html');
  // «Grupos»: la semana elegida en el calendario, el resumen y lo que se dice al elegir (antes, «Programar»)
  await visita('grupos', 'grupos.html?curso=poda-nueva&semana=2026-12-28&mes=2027-01&paso=2', { ancho: 390, antes: (pg) => pg.waitForSelector('.arm-semana-elegir[aria-pressed="true"]') });
  // El examen: pasar lista, entrar con el código y enviar; el resultado dice cuándo se envió
  {
    const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: 1280, height: 900 } });
    const ap = await c.newPage();
    ap.on('dialog', (d) => d.dismiss().catch(() => {}));
    const grupo = datos.grupo.find((g) => g.estado === 'en_curso');
    await ap.goto(BASE + `aplicar.html?folio=${grupo.folio}`);
    await ap.waitForSelector('[data-filas] tr');
    const boton = ap.locator('[data-accion="presente"]', { hasText: /^Presente$/ }).first();
    const ins = await boton.getAttribute('data-ins');
    await boton.click();
    await ap.waitForSelector(`tr[data-ins="${ins}"] .examen-codigo`);
    const codigo = (await ap.textContent(`tr[data-ins="${ins}"] .examen-codigo`)).trim();
    const ex = await c.newPage();
    ex.on('pageerror', (e) => errores.push(`examen: ${e.message}`));
    await ex.goto(BASE + 'examen.html');
    await ex.fill('#codigo', codigo); await ex.click('#entrar [data-accion="enviar"]');
    await ex.waitForSelector('[data-vista="confirmar"]:not([hidden])');
    anota('examen', 'examen · ¿eres tú?', await ex.evaluate(extrae));
    await ex.click('[data-ir-vista="instrucciones"]'); await ex.click('[data-empezar]');
    await ex.waitForSelector('[data-vista="pregunta"]:not([hidden])');
    for (let i = 0; i < 40 && !(await ex.isVisible('[data-vista="revision"]')); i++) {
      await ex.locator('[data-vista="pregunta"]:not([hidden]) [data-opciones] input').first().check();
      await ex.click('[data-siguiente]');
    }
    await ex.click('[data-enviar]'); await ex.click('.dialogo-confirma [data-r="si"]');
    await ex.waitForSelector('[data-vista="resultado"]:not([hidden])');
    anota('examen', 'examen · resultado', await ex.evaluate(extrae));
    await ap.reload(); await ap.waitForSelector('[data-filas] tr');
    anota('aplicar', 'aplicar · tras un examen', await ap.evaluate(extrae));
    await c.close();
  }

  // Una comprobación por pantalla: sólo las formas decididas (el acuse, sólo en el acuse)
  for (const [pantalla, p] of [...porPantalla].sort()) {
    comprueba(!p.malas.length, t(`${pantalla} (${p.estados} ${p.estados === 1 ? 'estado' : 'estados'}): sólo las formas decididas (${[...p.formas].sort().join(', ') || 'sin fechas'})${p.malas.length ? ` · ${p.malas.length} fuera: ${[...new Set(p.malas)].slice(0, 4).join(' | ')}` : ''}`));
  }
  const acuse = porPantalla.get('cuenta (acuse)');
  comprueba(Boolean(acuse) && acuse.formas.has('acuse'), t('el acuse de «Crea tu cuenta» conserva la fecha larga del estándar (FormKit.utilidades.fechaHora, decisión 17 b)'));
  const todas = new Set([...porPantalla.values()].flatMap((p) => [...p.formas]));
  comprueba([...todas].every((f) => ['larga', 'largaHora', 'corta', 'cortaHora', 'acuse', 'grupo', 'semana'].includes(f)) && ['larga', 'largaHora', 'corta', 'cortaHora'].every((f) => todas.has(f)),
    t(`en todo el sitio, sólo las dos formas decididas (con y sin hora), la del acuse, el nombre del grupo y su semana con días (21/12/2026): ${[...todas].sort().join(', ')}`));
  const pantallas = [...porPantalla.keys()].filter((k) => !k.includes('(')).length;
  comprueba(pantallas === 19 && !errores.length, t(`${pantallas} pantallas recorridas, más el acuse, sin errores en la página${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
}

/* ── Sistema visual (auditoría de seguimiento 2026-10-20, bloque 4; SOLO=visual) ──
   C6-02 con P164 (decisión 2): un solo botón principal (relleno guinda) por pantalla en «Grupos», «Programar», «Mis grupos
   de hoy» y «Mis trámites» con la poda por vencer, y ningún principal entre los destinos con «Ninguna elegida» (C2-01).
   C6-01: con colores forzados, lo elegido se distingue. C6-03: lo elegido con el tratamiento del estándar. C6-04
   (decisión 3 a): la espera de 10 días o más, «te toca actuar» en rojo con «N días · atrasada». C6-09 (decisión 4 a):
   «Asistencia» con la opción corta Sí/No del estándar. Decisión 5 b: el motivo de una opción deshabilitada va fuera de
   ella, a contraste normal. A6-02: los días del calendario delimitados a 3:1 o más. */
async function sistemaVisual(navegador) {
  const t = (m) => `[visual] ${m}`;
  const GUINDA = 'rgb(157, 33, 72)';
  const AZUL_CL = 'rgb(238, 243, 250)';
  const AZUL = 'rgb(26, 86, 168)';
  const nuevo = async (ancho, alto, { sesion, forzado = 'none', datosPropios } = {}) => {
    const movil = ancho < 600;
    const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil, forcedColors: forzado });
    if (sesion) await c.addInitScript((id) => { try { if (!sessionStorage.getItem('prueba.sesion')) { localStorage.setItem('apd.sesion', JSON.stringify({ id })); sessionStorage.setItem('prueba.sesion', '1'); } } catch (e) { /* sin almacenamiento */ } }, sesion);
    if (datosPropios) await c.route('**/datos/ficticios.json*', (r) => r.fulfill({ body: JSON.stringify(datosPropios), contentType: 'application/json' }));
    const page = await c.newPage();
    const errores = [];
    page.on('pageerror', (e) => errores.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    return { c, page, errores };
  };
  // Controles visibles con relleno guinda (el aspecto del botón principal), sin «Ir al contenido»
  const guindas = (page) => page.evaluate((g) => [...document.querySelectorAll('a, button, label, summary, [role="button"]')].filter((e) => !e.matches('.salto')
    && e.checkVisibility() && e.getBoundingClientRect().width > 0 && getComputedStyle(e).backgroundColor === g).map((e) => e.textContent.replace(/\s+/g, ' ').trim()), GUINDA);
  const ult = (p, tipo) => datos.acreditacion.filter((a) => a.solicitante_id === p.id && a.tipo_acreditacion === tipo).sort((a, b) => b.emitida_en.localeCompare(a.emitida_en))[0];
  const porVencer = datos.solicitante.find((p) => p.estado === 'activa' && ult(p, 'poda') && datos.estado_acreditacion[ult(p, 'poda').numero] === 'por_vencer'
    && !datos.solicitud.some((s) => s.solicitante_id === p.id));

  // 1. Un principal por pantalla, en teléfono y en escritorio. La pantalla espera a lo que la página pinta.
  const VIERNES_9 = { ...datos, fecha_corte: '2026-12-04' };
  const PANTALLAS = [
    // «Grupos» paso a paso (24/10/2026): el principal es el de cada paso; los de la tabla de grupos son secundarios
    ['Grupos, paso 1', 'grupos.html?nuevo=1', '#paso-curso:not([hidden])', null, 'Siguiente'],
    ['Grupos, paso 2 (renovación)', 'grupos.html?curso=poda-renovacion&paso=2', '#paso-semana:not([hidden]) .arm-dia-curso', null, 'Siguiente'],
    ['Grupos, paso 4', 'grupos.html?curso=dictaminador-nueva&paso=4', '#paso-confirmar:not([hidden])', null, 'Crear el grupo'],
    // El quinto día de APD-G-2026-006 (viernes 9/10): desde la sesión del 23/10 el corte (miércoles) no es día de examen y
    // el instructor tiene un solo grupo hoy. «Aplicación de examen» con un solo grupo entra directo a él (sin «Mis grupos de
    // hoy»), así que ya no va en esta lista
    ['Mis grupos de hoy (asistencia)', 'asistencia.html', '.hoy-grupo', null, 'Pasar lista y aplicar', VIERNES_9],
    ['Mis trámites con la poda por vencer (P164)', 'tramites.html', '[data-acreditaciones] .ficha', porVencer.id, 'Renovar']
  ];
  for (const [ancho, alto] of [[390, 844], [1440, 900]]) {
    for (const [nombre, ruta, listo, sesion, principal, datosPropios] of PANTALLAS) {
      const { c, page, errores } = await nuevo(ancho, alto, { sesion, datosPropios });
      await page.goto(BASE + ruta);
      await page.waitForSelector(listo);
      const g = await guindas(page);
      const extra = ruta.startsWith('grupos') ? await page.evaluate(() => ({ destinos: document.querySelectorAll('[data-programados] .btn-primario').length })) : null;
      comprueba(g.length === 1 && g[0].startsWith(principal) && (!extra || extra.destinos === 0) && !errores.length,
        t(`C6-02: ${nombre} a ${ancho} px, un solo principal: «${g.join('», «')}»${extra ? `; ${extra.destinos} principales en la tabla de grupos (C2-01)` : ''}`));
      await c.close();
    }
  }
  // Con la poda por vencer, «Iniciar una solicitud» sigue a la vista, como secundario (P164)
  {
    const { c, page } = await nuevo(390, 844, { sesion: porVencer.id });
    await page.goto(BASE + 'tramites.html');
    await page.waitForSelector('[data-acreditaciones] .ficha');
    const iniciar = await page.getAttribute('[data-nueva] a', 'class');
    comprueba(await page.isVisible('[data-nueva] a') && /btn-secundario/.test(iniciar) && /btn-primario/.test(await page.getAttribute('[data-acreditaciones] a:has-text("Renovar")', 'class')),
      t('P164: con la poda por vencer, «Renovar» es el principal e «Iniciar una solicitud» queda como secundario'));
    await c.close();
  }

  // 2 y 3. Lo elegido: el tratamiento del estándar y, con colores forzados, distinto de lo no elegido
  const ELEGIDO = [
    // «Grupos» paso a paso (24/10/2026): el curso (opción del estándar), la persona (paso 3; la propuesta viene marcada: se
    // desmarca la primera) y la semana elegida en el calendario (noviembre)
    ['el curso de «Grupos»', 'grupos.html?curso=poda-nueva', '#paso-curso:not([hidden]) .opcion', null, '.arm-cursos .opcion:has(.opcion-input:checked)', '.arm-cursos .opcion:has(.opcion-input:not(:checked))'],
    ['la persona elegida', 'grupos.html?curso=poda-nueva&paso=3', '#paso-personas:not([hidden]) .plan-persona', (pg) => pg.locator('.plan-persona .casilla-input').first().evaluate((e) => e.click()), '.plan-persona:has(.casilla-input:checked)', '.plan-persona:not(:has(.casilla-input:checked))'],
    ['la semana elegida en el calendario', 'grupos.html?curso=poda-nueva&semana=2026-12-28&mes=2027-01&paso=2', '#paso-semana:not([hidden]) .arm-semana-elegir', null, '.arm-semana-elegir[aria-pressed="true"]', '.arm-semana-elegir[aria-pressed="false"]'],
    ['la respuesta de «¿Asistió?»', 'asistencia.html?folio=APD-G-2026-003', '.asistencia-fila', (pg) => marcar(pg, '.asistencia-fila input[value="no"]:enabled'), '.asistencia-fila .opcion:has(.opcion-input:checked)', '.asistencia-fila .opcion:has(.opcion-input:not(:checked):enabled)']
  ];
  const lee = (page, sel) => page.$eval(sel, (e) => { const cs = getComputedStyle(e); return { fondo: cs.backgroundColor, borde: cs.borderTopColor, todo: [cs.backgroundColor, cs.color, cs.borderTopColor, cs.borderTopWidth, `${cs.outlineWidth} ${cs.outlineStyle} ${cs.outlineColor}`, cs.boxShadow].join(' · ') }; });
  for (const forzado of ['none', 'active']) {
    for (const [nombre, ruta, listo, accion, elegido, otro] of ELEGIDO) {
      const { c, page, errores } = await nuevo(1440, 900, { forzado });
      await page.goto(BASE + ruta);
      await page.waitForSelector(listo);
      if (accion) await accion(page);
      await page.waitForFunction((s) => Boolean(document.querySelector(s)), elegido);
      // Las opciones del estándar cambian de color con una transición: se lee al terminar
      await page.evaluate(() => Promise.all(document.getAnimations().map((x) => x.finished.catch(() => {}))));
      const [a, b] = [await lee(page, elegido), await lee(page, otro)];
      if (forzado === 'none') comprueba(a.fondo === AZUL_CL && a.borde === AZUL && !errores.length, t(`C6-03: ${nombre}, con fondo azul claro y borde azul, como lo elegido del estándar (${a.fondo}, ${a.borde})`));
      else comprueba(a.todo !== b.todo, t(`C6-01: con colores forzados se distingue ${nombre} (${a.todo} frente a ${b.todo})`));
      await c.close();
    }
  }

  // 4. Bandeja: una solicitud que espera 15 días lleva la etiqueta de «te toca actuar» en rojo, «15 días · atrasada»
  {
    const propios = JSON.parse(JSON.stringify(datos));
    const s = propios.solicitud.find((x) => x.estado === 'enviada');
    const hace = new Date(`${propios.fecha_corte}T12:00:00-06:00`);
    hace.setDate(hace.getDate() - 15);
    s.estado_desde = `${hace.toISOString().slice(0, 10)}T10:00:00-06:00`;
    const { c, page, errores } = await nuevo(1440, 900, { datosPropios: propios });
    await page.goto(BASE + 'revision.html');
    await page.waitForSelector(`[data-filas] tr[data-folio="${s.folio}"]`, { state: 'attached' });
    const e = await page.$eval(`[data-filas] tr[data-folio="${s.folio}"] .estado`, (x) => ({ texto: x.textContent.trim(), clase: x.className, icono: (x.querySelector('use') || { getAttribute: () => '' }).getAttribute('href'), fondo: getComputedStyle(x).backgroundColor, borde: getComputedStyle(x).borderTopColor }));
    const otras = await page.$$eval('[data-filas] .estado-rechazo', (l) => l.length);
    // Las que llevan 10 días o más en la bandeja: ésta y las de los ficticios que ya esperaban tanto (desde los ajustes del
    // equipo, 25/10/2026, la reenviada con su segunda corrección espera desde el 17/09)
    const diaMx = (iso) => new Date(`${new Date(iso.length === 10 ? `${iso}T12:00:00-06:00` : iso).toLocaleDateString('en-CA', { timeZone: ZONA })}T12:00:00Z`);
    const atrasadas = propios.solicitud.filter((x) => x.estado === 'enviada' && Math.round((diaMx(propios.fecha_corte) - diaMx(x.estado_desde)) / 864e5) >= 10).length;
    comprueba(e.texto === '15 días · atrasada' && /estado-atencion/.test(e.clase) && /alerta/.test(e.icono) && e.fondo === 'rgb(253, 243, 242)' && e.borde === 'rgb(179, 38, 30)' && !otras
      && new RegExp(`${atrasadas} con 10 días o más`).test(await page.textContent('[data-cuenta]')) && !errores.length,
      t(`C6-04: la espera de 15 días dice «${e.texto}», con la etiqueta de «te toca actuar» (${e.icono}) en rojo; ninguna con la de «cerrado sin éxito»`));
    await c.close();
  }

  // 5. «Asistencia»: «¿Asistió?» con la opción corta Sí/No del estándar; «No» elegido no se parece al botón de peligro
  for (const [ancho, alto] of [[390, 844], [1440, 900]]) {
    const { c, page, errores } = await nuevo(ancho, alto);
    await page.goto(BASE + 'asistencia.html?folio=APD-G-2026-003');
    await page.waitForSelector('.asistencia-fila');
    await marcar(page, '.asistencia-fila input[value="no"]:enabled');
    await page.evaluate(() => Promise.all(document.getAnimations().map((x) => x.finished.catch(() => {}))));
    const r = await page.$eval('.asistencia-fila', (f) => {
      const ops = [...f.querySelectorAll('.opciones-cortas > label.opcion.opcion-corta')];
      const no = f.querySelector('.opcion:has(.opcion-input:checked)');
      const a = ops[0].getBoundingClientRect(); const b = ops[1].getBoundingClientRect();
      return { textos: ops.map((o) => o.textContent.trim()), pregunta: f.querySelector('legend').textContent, fondo: getComputedStyle(no).backgroundColor, palomita: getComputedStyle(no.querySelector('.opcion-marca')).display, renglon: Math.abs(a.top - b.top) < 2 };
    });
    comprueba(r.textos.join('/') === 'Sí/No' && /¿Asistió\?$/.test(r.pregunta) && r.fondo === AZUL_CL && r.palomita !== 'none' && r.renglon && !errores.length,
      t(`C6-09: a ${ancho} px, «${r.pregunta}» con Sí/No del estándar en un renglón; «No» elegido en azul claro con palomita (${r.fondo}), no como el botón de peligro`));
    await c.close();
  }

  // 6. Decisión 5 b: la opción deshabilitada lleva su motivo fuera, como ayuda de la pregunta, a 4.5:1 o más, y la opción
  // la nombra en su descripción accesible
  {
    const p = datos.solicitante.find((x) => x.estado === 'activa' && ult(x, 'poda') && ['vencida_renovable', 'vencida_no_renovable'].includes(datos.estado_acreditacion[ult(x, 'poda').numero])
      && !datos.solicitud.some((s) => s.solicitante_id === x.id && !FINALES.includes(s.estado)));
    const { c, page, errores } = await nuevo(390, 844, { sesion: p.id });
    await page.goto(BASE + 'solicitud.html');
    await page.waitForSelector('[data-motivo-tipo]:not([hidden])');
    const r = await page.evaluate(() => {
      const ayuda = document.querySelector('[data-motivo-tipo]');
      const dis = document.querySelector('input[name="tipo"]:disabled');
      const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
      let o = 1; for (let x = ayuda; x; x = x.parentElement) o *= parseFloat(getComputedStyle(x).opacity);
      const col = getComputedStyle(ayuda).color.match(/[\d.]+/g).map(Number).slice(0, 3).map((v) => v * o + 255 * (1 - o));
      return { texto: ayuda.textContent, dentro: Boolean(ayuda.closest('label')), razon: 1.05 / (lum(col) + 0.05), describe: Boolean(dis) && (dis.getAttribute('aria-describedby') || '').split(' ').includes(ayuda.id) };
    });
    comprueba(/Dictaminador técnico: .*poda y derribo/.test(r.texto) && !r.dentro && r.razon >= 4.5 && r.describe && !errores.length,
      t(`decisión 5 b: «${r.texto.slice(0, 60)}…» fuera de la opción, a ${r.razon.toFixed(2)}:1, y en la descripción de la opción`));
    await c.close();
  }

  // 7. A6-02: lo que se elige en el calendario se delimita a 3:1 o más: el día disponible del curso de un día con el borde de
  // un control (--borde, no --linea) y la semana libre con el azul de lo tocable (paso 2 de «Grupos», 24/10/2026)
  {
    const { c, page } = await nuevo(1440, 900);
    await page.goto(BASE + 'grupos.html?curso=poda-renovacion&paso=2');
    await page.waitForSelector('#paso-semana:not([hidden]) .arm-dia-curso');
    const borde = await page.$eval('.arm-dia-curso[aria-pressed="false"]:not([aria-disabled])', (e) => getComputedStyle(e).borderTopColor);
    const semana = await page.$eval('.arm-semana-elegir[aria-pressed="false"]', (e) => getComputedStyle(e).borderTopColor);
    comprueba(borde === 'rgb(135, 139, 142)' && semana === AZUL, t(`A6-02: el día disponible del calendario tiene el borde de un control (${borde}, 3.43:1) y la semana libre, el azul de lo tocable (${semana})`));
    await c.close();
  }

  // 8. Decisión de Liber del 21/10 sobre C6-05 (opción a): «Vencida · puedes renovarla» en ámbar cuando se puede renovar y
  // «Vencida» en gris cuando no; el color dice algo distinto porque el texto también. «Verificar» dice «Vencida» con la
  // familia gris, y para el personal (menú de pruebas de «Crear cuenta») es «puede renovarla».
  {
    const sinTramite = (x) => !datos.solicitud.some((s) => s.solicitante_id === x.id && !FINALES.includes(s.estado));
    const sitPoda = (x) => ult(x, 'poda') && datos.estado_acreditacion[ult(x, 'poda').numero];
    const renovable = datos.solicitante.find((x) => x.estado === 'activa' && sitPoda(x) === 'vencida_renovable' && sinTramite(x));
    const enTramite = datos.solicitante.find((x) => x.estado === 'activa' && sitPoda(x) === 'vencida_renovable' && !sinTramite(x));
    const noRenovable = datos.solicitante.find((x) => x.estado === 'activa' && sitPoda(x) === 'vencida_no_renovable');
    const etiquetas = [];
    for (const p of [renovable, enTramite, noRenovable].filter(Boolean)) {
      const { c, page, errores } = await nuevo(390, 844, { sesion: p.id });
      await page.goto(BASE + 'tramites.html');
      await page.waitForSelector('[data-acreditaciones] .ficha');
      const f = page.locator('[data-acreditaciones] .ficha', { has: page.locator('.ficha-titulo', { hasText: 'Poda y derribo' }) }).first();
      etiquetas.push({ texto: (await f.locator('.estado').textContent()).trim(), clase: await f.locator('.estado').getAttribute('class'),
        icono: await f.locator('.estado use').getAttribute('href'), renovar: await f.locator('a:has-text("Renovar")').count(), errores: errores.length });
      await c.close();
    }
    const [a, b, n] = [etiquetas[0], enTramite ? etiquetas[1] : null, etiquetas[enTramite ? 2 : 1]];
    comprueba(a.texto === 'Vencida · puedes renovarla' && /estado-atencion/.test(a.clase) && a.icono === '#i-alerta' && a.renovar === 1
      && n.texto === 'Vencida' && /estado-terminado/.test(n.clase) && n.icono === '#i-archivo' && !n.renovar
      && (!b || (b.texto === 'Vencida' && /estado-terminado/.test(b.clase) && !b.renovar)) && etiquetas.every((x) => !x.errores),
      t(`decisión del 21/10 (C6-05 a): «Mis trámites» dice «${a.texto}» en ámbar con «Renovar», y «${n.texto}» en gris cuando no se puede renovar${b ? ` (también con la renovación ya en trámite: «${b.texto}»)` : ''}`));
    const { c, page, errores } = await nuevo(390, 844);
    await page.goto(BASE + 'verificar.html');
    await page.fill('#numero', noVigente.numero);
    await page.click('[data-accion="enviar"]');
    await page.waitForSelector('[data-verificacion]:not([hidden])');
    const v = await page.$eval('[data-verificacion]', (x) => { const s = x.querySelector('.verificacion-situacion'); return { tono: x.dataset.tono, texto: s.textContent.trim(), icono: s.querySelector('use').getAttribute('href'), color: getComputedStyle(s).color, borde: getComputedStyle(x).borderTopColor }; });
    comprueba(v.tono === 'terminado' && v.texto === 'Vencida' && v.icono === '#i-archivo' && v.color === 'rgb(43, 45, 46)' && v.borde === 'rgb(135, 139, 142)' && !errores.length,
      t(`decisión del 21/10: «Verificar» dice «${v.texto}» con la familia gris de «Mis trámites» (${v.icono}, texto ${v.color}, borde ${v.borde}), no en rojo`));
    await page.goto(BASE + 'cuenta.html');
    await page.click('.menu-pruebas-boton');
    await page.click('dialog.menu-pruebas [data-tarea="etapa"]');
    await page.click('dialog.menu-pruebas [data-etapa="1"]');
    const ops = await page.$$eval('.menu-pruebas-situacion:has(input[value^="kobo-"]) .menu-pruebas-quien', (l) => l.map((o) => o.textContent));
    // El menú simplificado (11/12/2026) sólo muestra los casos del registro anterior: su vigencia sale con el texto del
    // personal, y para una vencida renovable ese texto es «vencida · puede renovarla»
    const delPersonal = await page.evaluate(() => APD.vigencia('vencida_renovable', { personal: true }).texto);
    comprueba(ops.length >= 2 && ops.every((o) => / · Poda y derribo /.test(o)) && !ops.some((o) => /no vigente|puedes/.test(o)) && /vencida · puede renovarla/i.test(delPersonal),
      t(`decisión del 21/10: para el personal, «${delPersonal}» (menú de pruebas: «${ops.map((o) => o.replace(/^[^·]+· /, '')).join('», «')}»)`));
    await c.close();
  }

  // 9. Decisión de Liber del 21/10 sobre C6-10 (opción c), con el calendario del paso a paso (24/10/2026): en teléfono el
  // calendario es una lista de semanas sin notas en los días (cada semana dice sus fechas) y la semana elegida dice cuándo
  // empieza y cuándo es el examen (fecha larga, sin hora); en escritorio las notas de los días se quedan, a 12 px o más y
  // completas. Ningún texto de «Grupos» a menos de 12 px.
  for (const [ancho, alto, curso] of [[320, 700, 'poda-nueva'], [390, 844, 'poda-nueva'], [390, 844, 'poda-renovacion'], [1440, 900, 'poda-nueva'], [1440, 900, 'poda-renovacion']]) {
    const { c, page, errores } = await nuevo(ancho, alto);
    await page.goto(BASE + `grupos.html?curso=${curso}&paso=2`);
    await page.waitForSelector('#paso-semana:not([hidden]) .arm-semana[data-elegida]');
    const r = await page.evaluate(() => {
      const visibles = (sel) => [...document.querySelectorAll(sel)].filter((e) => e.textContent && e.checkVisibility() && e.getBoundingClientRect().width > 1);
      const chicos = [...document.querySelectorAll('main *')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().width > 1 && [...e.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12);
      return { notas: visibles('.arm-marca').map((e) => ({ t: e.textContent, tam: parseFloat(getComputedStyle(e).fontSize), cabe: e.scrollWidth <= e.clientWidth })),
        fechas: visibles('.arm-semana-fechas').length, linea: document.querySelector('[data-elegida-horario]').textContent,
        lector: document.querySelector('.arm-semana[data-elegida] .arm-semana-elegir').getAttribute('aria-label'),
        chicos: chicos.map((e) => `${e.className} ${getComputedStyle(e).fontSize}`) };
    });
    const telefono = ancho < 760;
    const corto = curso.endsWith('renovacion');
    const linea = corto ? /^El \S+ \d+ de \S+ de \d{4}, de 9:00 a 15:00, con el examen ese mismo día\. Lugar del examen: Salón de cómputo del PILARES Vivero Nezahualcóyotl\.$/
      : /^Del \S+ \d+ de \S+ de \d{4} al \S+ \d+ de \S+ de \d{4}, de 9:00 a 15:00\. El viernes, repaso de conocimientos y examen final\. Lugar del examen: Salón de cómputo del PILARES Vivero Nezahualcóyotl\.$/;
    comprueba((telefono ? !r.notas.length && r.fechas >= 4 : r.notas.length >= (corto ? 1 : 2) && r.notas.every((x) => x.tam >= 12 && x.cabe) && !r.fechas)
      && linea.test(r.linea) && /^Semana elegida del /.test(r.lector) && !r.chicos.length && !errores.length,
    t(`decisión del 21/10 (C6-10 c): «Grupos» (${curso}) a ${ancho} px, ${telefono ? `lista de ${r.fechas} semanas sin notas en los días` : `notas ${r.notas.map((x) => `«${x.t}» ${x.tam} px${x.cabe ? '' : ' cortada'}`).join(', ')}`} y «${r.linea}»; texto a menos de 12 px: ${r.chicos.join(', ') || 'ninguno'}`));
    await c.close();
  }

  // 10. Decisión de Liber del 21/10: en «Asistencia», el botón que marca «Sí» a todas se llama «Todas asistieron»
  {
    const { c, page } = await nuevo(390, 844);
    await page.goto(BASE + 'asistencia.html?folio=APD-G-2026-003');
    await page.waitForSelector('.asistencia-fila');
    const texto = (await page.textContent('[data-todas]')).trim();
    comprueba(texto === 'Todas asistieron', t(`decisión del 21/10: el botón de «Asistencia» dice «${texto}»`));
    await c.close();
  }
}

// D4-01 (auditoría 2026-10-20; decisión 15 b): el archivo de datos que carga cada pantalla no trae la bitácora (ninguna
// pantalla la lee: va aparte, en datos/bitacora-ficticia.json, y no se copia al sitio), se pide con la versión de la página
// (?v=, la de <meta name="sia-version">) y, dentro de la misma versión, la pantalla siguiente no lo vuelve a descargar:
// lo toma de la caché del navegador o lo revalida (304, sólo encabezados). Lo registrado en el navegador de prueba se
// sigue sumando: la persona que entra ve su sesión y sus trámites en la segunda pantalla.
/* ── Carga de los scripts (decisión de Liber del 12/12/2026, auditoría D4-01; SOLO=carga) ──
   Con la política de contenido en una etiqueta meta, Chromium pedía los scripts uno tras otro. Con defer los pide en
   paralelo: con 300 ms de retraso en cada script, todos se piden antes de que llegue el primero. */
async function cargaScripts(navegador) {
  const t = (m) => `[carga] ${m}`;
  const paginas = readdirSync(join(raiz, 'sitio')).filter((f) => f.endsWith('.html'));
  const sinDefer = paginas.flatMap((p) => (readFileSync(join(raiz, 'sitio', p), 'utf8').match(/<script\b[^>]*>/g) || []).filter((x) => !/\sdefer[\s>]/.test(x)).map((x) => `${p}: ${x}`));
  comprueba(sinDefer.length === 0, t(`las ${paginas.length} páginas cargan todos sus scripts con defer${sinDefer.length ? `; sin defer: ${sinDefer.slice(0, 3).join(' | ')}` : ''}`));
  for (const pagina of ['index.html', 'solicitud.html']) {
    const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: 390, height: 844 } });
    const pg = await c.newPage();
    const inicio = [];
    await pg.route('**/*.js*', async (r) => { inicio.push(Date.now()); await new Promise((x) => setTimeout(x, 300)); await r.continue(); });
    const errores = [];
    pg.on('pageerror', (e) => errores.push(e.message));
    await pg.goto(BASE + pagina, { waitUntil: 'domcontentloaded' });
    const propios = (readFileSync(join(raiz, 'sitio', pagina), 'utf8').match(/<script\b/g) || []).length;
    const primeros = inicio.slice(0, propios);
    const abanico = primeros.length ? Math.max(...primeros) - Math.min(...primeros) : Infinity;
    comprueba(primeros.length === propios && abanico < 300, t(`${pagina}: los ${propios} scripts se piden en paralelo (entre el primero y el último, ${abanico} ms; uno tras otro serían ${300 * (propios - 1)} ms o más)`));
    comprueba(errores.length === 0, t(`${pagina}: sin errores en la consola${errores.length ? `: ${errores.join(' | ')}` : ''}`));
    await c.close();
  }
}
async function pesoDatos(navegador) {
  const t = (m) => `[peso] ${m}`;
  const archivo = join(raiz, 'sitio/datos/ficticios.json');
  const enSitio = JSON.parse(readFileSync(archivo, 'utf8'));
  const tablas = Object.keys(enSitio).filter((k) => Array.isArray(enSitio[k]));
  const kb = Math.round(statSync(archivo).size / 1024);
  comprueba(!('bitacora' in enSitio) && tablas.length >= 18 && ['solicitud', 'cita', 'documento', 'grupo'].every((k) => tablas.includes(k)),
    t(`D4-01: el archivo de datos del sitio no trae la bitácora (${tablas.length} tablas, ${kb} KB)`));
  const aparte = join(raiz, 'datos/bitacora-ficticia.json');
  const bit = existsSync(aparte) ? JSON.parse(readFileSync(aparte, 'utf8')).bitacora : null;
  comprueba(Array.isArray(bit) && bit.length > 0 && !existsSync(join(raiz, 'sitio/datos/bitacora-ficticia.json')),
    t(`D4-01: la bitácora va aparte (datos/bitacora-ficticia.json, ${bit ? bit.length : 0} renglones) y no se copia al sitio`));
  const usan = readdirSync(join(raiz, 'sitio/app')).filter((f) => f.endsWith('.js') && /bitacora/.test(readFileSync(join(raiz, 'sitio/app', f), 'utf8')));
  comprueba(!usan.length, t(`D4-01: ninguna pantalla lee la bitácora${usan.length ? ': ' + usan.join(', ') : ''}`));

  // Sin la ruta de herramientas/sin-google.mjs, que apagaría la caché que aquí se mide; Google se bloquea abajo (P68)
  const c = await navegador.newContextConCache({ timezoneId: ZONA, viewport: { width: 390, height: 844 } });
  await c.addInitScript((id) => { try { localStorage.setItem('apd.sesion', JSON.stringify({ id })); } catch (e) { /* sin almacenamiento */ } }, CON_ORG.id);
  const pg = await c.newPage();
  const errores = [];
  pg.on('pageerror', (e) => errores.push(String(e)));
  const cdp = await c.newCDPSession(pg);
  await cdp.send('Network.enable');
  await cdp.send('Network.setBlockedURLs', { urls: GOOGLE_BLOQUEO });
  let pedidas = new Map();
  const deDatos = (u) => /\/datos\/ficticios\.json/.test(u);
  cdp.on('Network.requestWillBeSent', (e) => { if (deDatos(e.request.url)) pedidas.set(e.requestId, { url: e.request.url, estado: 0, cache: false, bytes: 0 }); });
  cdp.on('Network.requestServedFromCache', (e) => { const p = pedidas.get(e.requestId); if (p) p.cache = true; });
  cdp.on('Network.responseReceived', (e) => { const p = pedidas.get(e.requestId); if (p) { p.estado = e.response.status; p.cache = p.cache || Boolean(e.response.fromDiskCache || e.response.fromMemoryCache); } });
  cdp.on('Network.loadingFinished', (e) => { const p = pedidas.get(e.requestId); if (p) { p.bytes = e.encodedDataLength; p.fin = true; } });
  const visita = async (ruta, listo) => {
    pedidas = new Map();
    await pg.goto(BASE + ruta);
    await pg.waitForSelector(listo);
    await pg.waitForFunction(() => document.readyState === 'complete');
    // Que la petición de los datos haya terminado (la página ya pintó con ellos; el aviso de la red llega después)
    for (let i = 0; i < 50 && [...pedidas.values()].some((p) => !p.fin); i++) await pg.waitForTimeout(100);
    return [...pedidas.values()];
  };
  const version = async () => pg.evaluate(() => (document.querySelector('meta[name="sia-version"]') || {}).content || '');
  const primera = await visita('tramites.html', '[data-sesion]:not(:empty)');
  const v = await version();
  const describe = (l) => l.map((p) => `${p.url.replace(BASE, '')} ${p.cache ? 'de la caché' : `${p.estado}, ${(p.bytes / 1024).toFixed(1)} KB`}`).join('; ') || 'ninguna';
  comprueba(v && primera.length === 1 && new URL(primera[0].url).search === `?v=${encodeURIComponent(v)}` && primera[0].estado === 200 && primera[0].bytes > 100 * 1024,
    t(`D4-01: la primera pantalla pide los datos con la versión de la página (${v}): ${describe(primera)}`));
  // La pantalla siguiente (y la misma otra vez), de la misma versión: de la caché o revalidado (304), sin el cuerpo
  for (const ruta of ['datos.html', 'tramites.html']) {
    const otra = await visita(ruta, '[data-sesion]:not(:empty)');
    const sinCuerpo = otra.length <= 1 && otra.every((p) => p.cache || p.estado === 304 || p.bytes < 4096);
    comprueba(sinCuerpo && otra.every((p) => p.url === primera[0].url), t(`D4-01: ${ruta} (misma versión) no vuelve a descargar los datos: ${describe(otra)}`));
  }
  // Lo de este navegador se sigue sumando con los datos de la caché: la sesión y el nombre de la persona
  const nombre = await pg.textContent('[data-sesion]');
  comprueba(nombre.includes(CON_ORG.nombre) && !errores.length, t(`D4-01: con los datos de la caché, «Mis trámites» sigue con la sesión de ${CON_ORG.nombre}${errores.length ? '; errores: ' + errores.slice(0, 2).join(' | ') : ''}`));
  await c.close();
}

/* ── Decisiones de la sesión de trabajo del 23/10/2026, parte A (SOLO=sesion23) ──
   Cada bloque prueba una decisión de Liber del 23/10/2026 (docs/DECISIONES.md), en teléfono y en escritorio cuando la
   pantalla cambia entre los dos. */
async function sesion23(navegador) {
  const t = (m) => `[sesión 23/10] ${m}`;
  // Cada bloque sigue aunque otro se detenga: un error se cuenta como falla de ese bloque y se pasa al siguiente
  const bloque = async (nombre, fn) => { try { await fn(); } catch (e) { comprueba(false, t(`${nombre}: se detuvo (${String(e.message).split('\n')[0]})`)); } };
  const nuevo = async (ancho, alto, sesion) => {
    const movil = ancho < 600;
    const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil });
    if (sesion) await c.addInitScript((id) => { try { if (!sessionStorage.getItem('prueba.sesion')) { localStorage.setItem('apd.sesion', JSON.stringify({ id })); sessionStorage.setItem('prueba.sesion', '1'); } } catch (e) { /* sin almacenamiento */ } }, sesion);
    const page = await c.newPage();
    const errores = [];
    page.on('pageerror', (e) => errores.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    return { c, page, errores };
  };

  // Error 7: en «Revisar» → «Resultado de la revisión» el calendario no dejaba elegir la fecha de la cita. El calendario
  // del navegador, al elegir un día, manda primero «input» y después «change»; el acomodo de fechas pegadas (app/apd.js)
  // tomaba ese «input» del <input type="date"> oculto, le escribía «dd/mm/aaaa» (que un campo de fecha no admite), el
  // valor quedaba vacío y el «change» ya no llegaba. Se elige como lo hace el navegador (input y change), con el ratón y
  // con el teclado (Enter en el botón), en teléfono y en escritorio; también en la ficha del grupo y en el cotejo.
  const eligeEnCalendario = (page, campo, iso) => page.locator(`[data-campo="${campo}"] .control-calendario-nativo`).evaluate((n, v) => {
    n.value = v;
    n.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    n.dispatchEvent(new Event('change', { bubbles: true }));
  }, iso);
  const enviada = datos.solicitud.find((s) => s.estado === 'enviada' && s.tipo_acreditacion === 'poda' && s.modalidad === 'nueva' && !datos.revision.some((r) => r.solicitud_id === s.id));
  for (const [ancho, alto, donde] of [[390, 844, 'teléfono'], [1280, 900, 'escritorio']]) {
    for (const modo of ['ratón', 'teclado']) {
      const { c, page, errores } = await nuevo(ancho, alto);
      await page.goto(BASE + `revisar.html?folio=${enviada.folio}`);
      await page.waitForSelector('#formulario:not([hidden])');
      await aceptaTodos(page); // por pasos (24/10/2026): la fecha es el paso «Fecha de la cita»
      await page.waitForSelector('[data-calendario="cita_fecha"]', { state: 'visible' });
      if (modo === 'ratón') await page.click('[data-calendario="cita_fecha"]');
      else { await page.focus('[data-calendario="cita_fecha"]'); await page.keyboard.press('Enter'); }
      const min = await page.getAttribute('[data-campo="cita_fecha"]', 'data-min');
      // Un día hábil (de lunes a viernes) dentro del rango
      let dia = min;
      while ([0, 6].includes(new Date(`${dia}T12:00:00Z`).getUTCDay())) dia = new Date(Date.parse(`${dia}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);
      await eligeEnCalendario(page, 'cita_fecha', dia);
      comprueba(await page.inputValue('#cita_fecha') === dma(dia) && !errores.length,
        t(`error 7: ${donde}, ${modo}: el día elegido en el calendario de «Fecha de la cita» de la revisión queda escrito (${await page.inputValue('#cita_fecha') || 'vacío'})`));
      await c.close();
    }
  }

  // Nuevo 6: al corregir documentos, la confirmación es la de una corrección. a) Reenviar con lo corregido (solicitud
  // con observaciones): «Recibimos la corrección de tus documentos», con «Corrección recibida el» y los pasos de una
  // corrección; una solicitud nueva sigue diciendo «Recibimos tu solicitud». b) El documento correcto de una cita en
  // pausa (corregir.html): el mismo título y, como pasos, regresar con quien atiende, que revisa lo corregido.
  await bloque('nuevo 6 a', async () => {
    const obsS = datos.solicitud.find((s) => s.estado === 'con_observaciones' && s.tipo_acreditacion === 'poda');
    const { c, page, errores } = await nuevo(390, 844, obsS.solicitante_id);
    await page.goto(BASE + `solicitud.html?folio=${obsS.folio}`);
    await page.waitForSelector('#formulario:not([hidden])');
    for (const campo of await page.$$eval('[data-campo^="doc_"].doc-observado', (l) => l.map((x) => x.dataset.campo))) {
      await page.setInputFiles(`[data-campo="${campo}"] [data-archivos] > input[type="file"]`, PDF);
      await page.waitForSelector(`[data-campo="${campo}"] .lista-arch li[data-estado="listo"]`);
    }
    await siguiente(page);
    await marcaCasillas(page);
    await page.click('[data-accion="enviar"]');
    await page.waitForSelector('[data-acuse]:not([hidden])');
    const acuse = await page.textContent('[data-acuse]');
    comprueba(/Recibimos la corrección de tus documentos/.test(acuse) && !/Recibimos tu solicitud/.test(acuse) && /Corrección recibida el/.test(acuse)
      && /revisa los documentos que corregiste/.test(acuse) && acuse.includes(obsS.folio) && !errores.length,
      t(`nuevo 6: al reenviar ${obsS.folio} con lo corregido, «Recibimos la corrección de tus documentos» y los pasos de una corrección`));
    const html = await page.evaluate(() => fetch('solicitud.html').then((r) => r.text()));
    comprueba(/<h2 class="titulo-paso" tabindex="-1">Recibimos tu solicitud<\/h2>/.test(html), t('nuevo 6: una solicitud nueva sigue diciendo «Recibimos tu solicitud»'));
    await c.close();
  });
  await bloque('nuevo 6 b', async () => {
    const cp = datos.cita.find((x) => x.resultado === 'en_pausa' && x.programada_en.startsWith(datos.fecha_corte));
    const sp = datos.solicitud.find((x) => x.id === cp.solicitud_id);
    const { c, page, errores } = await nuevo(1280, 900, sp.solicitante_id);
    await page.goto(BASE + `corregir.html?folio=${sp.folio}`);
    await page.waitForSelector('#formulario:not([hidden])');
    for (const campo of await page.$$('#formulario [data-campo^="doc_"]')) if (await campo.isVisible()) await (await campo.$('input[type="file"]')).setInputFiles(PDF);
    await page.waitForSelector('#formulario .lista-arch li[data-estado="listo"]');
    await page.click('[data-accion="enviar"]');
    await page.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
    const hecho = await page.textContent('[data-hecho]:not(.pasos-btn)');
    comprueba(/Recibimos la corrección de tus documentos/.test(hecho) && /revisa lo que corregiste/.test(hecho) && !/Listo: ya cargaste/.test(hecho) && !errores.length,
      t(`nuevo 6: en la cita en pausa de ${sp.folio}, «Recibimos la corrección de tus documentos» y que quien atiende revisa lo corregido`));
    await c.close();
  });

  // Persona con sesión y su página, para las pruebas de abajo
  const conSesion = async (persona, url, ancho = 390, alto = 844) => {
    const r = await nuevo(ancho, alto, persona.id);
    await r.page.goto(BASE + url);
    return r;
  };
  const activa = (pred) => datos.solicitante.find((p) => p.estado === 'activa' && pred(p));
  const podasDe = (p) => datos.acreditacion.filter((a) => a.solicitante_id === p.id && a.tipo_acreditacion === 'poda');
  const tieneSol = (p, tipo) => datos.solicitud.some((x) => x.solicitante_id === p.id && (!tipo || x.tipo_acreditacion === tipo));

  // Nuevos 4 y 5 (P196): «Constancia de situación fiscal» de la persona solicitante, reciente («del mes en curso»,
  // provisional y marcado pendiente sólo para el personal), y de ella se toman nombre, régimen y domicilio fiscal. En la
  // solicitud, el inicio, la revisión y el cotejo. P03: el comprobante de domicilio se pide, sin marca de provisional.
  await bloque('nuevos 4 y 5', async () => {
    const html = await (await fetch(BASE + 'solicitud.html')).text();
    const ayuda = (html.match(/id="ay-doc_poda_nueva_constancia_situacion_fiscal">([^<]*)</) || [])[1] || '';
    const domicilio = (html.match(/id="ay-doc_poda_nueva_comprobante_domicilio">([^<]*)</) || [])[1] || '';
    comprueba(/Constancia de situación fiscal<\/span>/.test(html) && /^Tuya, como persona solicitante, emitida en el mes en curso\. De ella se toman tu nombre, tu régimen y tu domicilio fiscal para la factura del pago\.\s*$/.test(ayuda)
      && !/pendiente/i.test(ayuda) && domicilio && !/pendiente|dejar|provisional/i.test(domicilio),
      t(`nuevos 4 y 5 (P196) y P03: la ayuda de la constancia («${ayuda}») y la del comprobante de domicilio, sin marcas`));
    for (const [pagina, sel] of [['revisar.html', '[data-doc="constancia_situacion_fiscal"]'], ['cotejo.html', '[data-doc="constancia_situacion_fiscal"]']]) {
      const h = await (await fetch(BASE + pagina)).text();
      const bloque = h.slice(h.indexOf(sel.slice(1, -1)), h.indexOf(sel.slice(1, -1)) + 1500);
      // En «Revisar», desde el 15/12/2026, la caja «Qué revisar» (nombre y CURP los pone la página; aquí, el mes en curso)
      const ok = pagina === 'revisar.html'
        ? /Constancia de situación fiscal<\/h[234]>/.test(bloque) && /data-que-revisar/.test(bloque) && /Que sea del mes en curso\. <span class="pendiente">\[pendiente P196/.test(bloque)
        : /Constancia de situación fiscal<\/h[234]>/.test(bloque) && /de la persona solicitante y reciente: del mes en curso <span class="pendiente">\[pendiente P196/.test(bloque) && /nombre, su régimen y su domicilio fiscal/.test(bloque);
      comprueba(ok, t(`nuevos 4 y 5: en ${pagina}, la constancia dice al personal que sea del mes en curso (pendiente P196)${pagina === 'cotejo.html' ? ', de la persona solicitante y qué se toma de ella' : ', en «Qué revisar»'}`));
    }
    const { c, page, errores } = await nuevo(1280, 900);
    await page.goto(BASE + 'index.html');
    await page.waitForSelector('[data-requisitos] details');
    const req = await page.textContent('[data-requisitos]');
    comprueba(/Constancia de situación fiscal\. Tuya, como persona solicitante/.test(req) && !/\[pendiente/.test(req) && /Comprobante de domicilio \(si aplica\)\. De luz.*La primera vez se pide; después, sólo si cambiaste de domicilio\./.test(req) && !errores.length,
      t('nuevos 4 y 5 y P03: el inicio lista la constancia de la persona solicitante y el comprobante de domicilio, que se pide la primera vez (ficha D2, 14/12/2026)'));
    await c.close();
  });

  // Nuevo 2: en la solicitud de poda no se pregunta la situación de la licenciatura; en la de dictaminador sí
  await bloque('nuevo 2', async () => {
    const dos = activa((p) => podasDe(p).some((a) => a.emitida_en === '2024-07-27'));
    // Para poda, una persona nueva que crea su cuenta aquí
    const NUEVO = { nombre: 'Rodrigo', primer_apellido: 'Ejemplo', segundo_apellido: 'Podador', nacimiento: '1990-03-12' };
    NUEVO.curp = conDigito(globalThis.FORMKIT_VALIDACIONES.prefijoCurp({ nombre: NUEVO.nombre, primer: NUEVO.primer_apellido, segundo: NUEVO.segundo_apellido }, NUEVO.nacimiento, 'H', 'NE') + '0');
    for (const [persona, tipo, debe] of [[null, 'poda', false], [dos, 'dictaminador', true]]) {
      const { c, page, errores } = persona ? await conSesion(persona, `solicitud.html?tipo=${tipo}`) : await nuevo(390, 844);
      if (!persona) {
        await page.goto(BASE + 'cuenta.html');
        await llenaCuenta(page, NUEVO);
        await pulsaEnviar(page);
        await page.waitForSelector('[data-acuse]:not([hidden])');
        await page.goto(BASE + `solicitud.html?tipo=${tipo}`);
      }
      await page.waitForSelector('#formulario:not([hidden])');
      await page.waitForFunction((t) => document.getElementById('tramite').value === `${t}_nueva`, tipo);
      await aPerfil(page);
      await page.selectOption('#nivel_estudios', 'licenciatura');
      await page.waitForSelector('[data-campo="carrera"]', { state: 'visible' });
      const ve = await page.isVisible('[data-campo="estatus_estudios"]');
      comprueba(ve === debe && (await page.inputValue('#pedir_situacion')) === (debe ? 'si' : 'no') && !errores.length,
        t(`nuevo 2: en ${tipo}, con licenciatura, ${debe ? 'sí' : 'no'} se pregunta «¿En qué situación está tu licenciatura?»`));
      await c.close();
    }
  });

  // Nuevo 3: dictaminador por primera vez, con la poda al menos 2 años consecutivos. Con 2 años, puede; con menos (las del
  // grupo de septiembre de 2026), no; con un corte (renovó fuera de la ventana), la cuenta empieza otra vez y tampoco. Lo
  // dicen la solicitud, «Mis trámites» y el inicio; el menú de pruebas trae un caso de cada uno.
  await bloque('nuevo 3', async () => {
    const dos = activa((p) => podasDe(p).some((a) => a.emitida_en === '2024-07-27'));
    const menos = activa((p) => podasDe(p).length === 1 && podasDe(p)[0].emitida_en === '2026-11-10' && !tieneSol(p, 'dictaminador'));
    const corte = activa((p) => podasDe(p).some((a) => a.emitida_en === '2023-05-01'));
    for (const [persona, puede, texto] of [[dos, true, null], [menos, false, /dos años consecutivos\. Tienes la tuya sin interrupción desde el 10\/11\/2026: podrás solicitarla a partir del 10\/11\/2028/],
      [corte, false, /sin interrupción desde el 30\/06\/2025: podrás solicitarla a partir del 30\/06\/2027/]]) {
      const { c, page, errores } = await conSesion(persona, 'solicitud.html');
      await page.waitForSelector('#formulario:not([hidden]), [data-sin-opciones]:not([hidden])');
      // Sin nada que pedir, el formulario no se muestra (sólo los motivos)
      const habilitada = await page.isVisible('#formulario') && await page.isEnabled('input[name="tipo"][value="dictaminador"]').catch(() => false);
      const motivo = (await page.textContent('[data-motivo-tipo]').catch(() => '')) + (await page.textContent('[data-sin-opciones-motivos]').catch(() => ''));
      comprueba(habilitada === puede && (puede || texto.test(motivo)) && !errores.length,
        t(`nuevo 3: ${persona.nombre} ${persona.primer_apellido}, ${puede ? 'con la poda desde 2024 sin corte, puede pedir dictaminador' : `no puede pedir dictaminador: «${motivo.trim().slice(0, 150)}»${errores.length ? ` errores: ${errores.join(" | ").slice(0, 300)}` : ""}`}`));
      if (!puede) {
        await page.goto(BASE + 'tramites.html');
        await page.waitForSelector('[data-acreditaciones] .aviso');
        comprueba(texto.test(await page.textContent('[data-acreditaciones] .aviso')), t('nuevo 3: «Mis trámites» dice desde cuándo podrá pedir la de dictaminador'));
      }
      await c.close();
    }
    const casos = globalThis.APD_CASOS_PRUEBA;
    comprueba(['dict-puede', 'dict-menos-dos', 'dict-corte'].every((k) => casos.claves().includes(k)), t('nuevo 3: el menú de pruebas trae los casos «con 2 años», «con menos» y «con un corte»'));
    const { c, page } = await nuevo(1280, 900);
    await page.goto(BASE + 'index.html');
    await page.waitForSelector('[data-requisitos] details');
    comprueba(/de poda y derribo durante al menos 2 años consecutivos, y vigente/.test(await page.textContent('#t-renovar + p, .seccion')) || /durante al menos 2 años consecutivos/.test(await page.textContent('main')),
      t('nuevo 3: el inicio lo explica antes de empezar'));
    await c.close();
  });

  // P138: 18 años cumplidos a la fecha de la solicitud, para las dos acreditaciones. Una persona nacida en 2010 crea su
  // cuenta (la CURP es válida), pero no puede solicitar: la solicitud se lo dice, con el día en que los cumple.
  await bloque('P138', async () => {
    const MENOR = { nombre: 'Noemí', primer_apellido: 'Ejemplo', segundo_apellido: 'Menor', nacimiento: '2010-05-05' };
    MENOR.curp = conDigito(globalThis.FORMKIT_VALIDACIONES.prefijoCurp({ nombre: MENOR.nombre, primer: MENOR.primer_apellido, segundo: MENOR.segundo_apellido }, MENOR.nacimiento, 'M', 'NE') + 'A');
    const { c, page, errores } = await nuevo(390, 844);
    await page.goto(BASE + 'cuenta.html');
    await llenaCuenta(page, MENOR);
    await pulsaEnviar(page);
    await page.waitForSelector('[data-acuse]:not([hidden])');
    await page.goto(BASE + 'solicitud.html');
    await page.waitForSelector('[data-sin-opciones]:not([hidden])');
    const motivos = await page.textContent('[data-sin-opciones-motivos]');
    comprueba(/18 años cumplidos para solicitar una acreditación\. Según tu CURP, los cumples el 05\/05\/2028/.test(motivos) && /Poda y derribo/.test(motivos) && /Dictaminador técnico/.test(motivos) && !errores.length,
      t(`P138: con 16 años no se solicita ninguna de las dos («${motivos.trim().slice(0, 120)}…»)`));
    await page.goto(BASE + 'tramites.html');
    await page.waitForSelector('[data-solicitudes] .vacio');
    comprueba(/los cumples el 05\/05\/2028/.test(await page.textContent('[data-solicitudes] .vacio')), t('P138: «Mis trámites» dice desde cuándo podrá solicitar'));
    await c.close();
  });

  // Nuevo 1: la Universidad Autónoma Chapingo en las instituciones educativas (catálogo y adscripción de la solicitud, donde
  // se pregunta desde el 2026-12-11)
  await bloque('Chapingo', async () => {
    const { c, page, errores } = await nuevo(390, 844);
    await page.goto(BASE + 'index.html');
    const mapea = await page.evaluate(() => APD.cargar().then((d) => { const a = APD.adscripcionDe(d, { adscrito: 'si', tipo_adscripcion: 'educativa', institucion_educativa: 'chapingo' }); const o = d.organizacion.find((x) => x.id === a.organizacion_id); return o ? `${o.tipo}:${o.nombre}` : ''; }));
    const html = await (await fetch(BASE + 'solicitud.html')).text();
    comprueba(/value="chapingo"><span><span class="opcion-nombre">Universidad Autónoma Chapingo/.test(html) && mapea === 'educativa:Universidad Autónoma Chapingo' && !errores.length,
      t(`nuevo 1: la solicitud ofrece la Universidad Autónoma Chapingo, del catálogo (${mapea})`));
    await c.close();
  });

  // Horarios (P69, P91, P132): citas de cotejo de 9:30 a 14:30 en la revisión y en el cotejo; el curso de 9:00 a 15:00 (la
  // entrada del grupo y la salida que ve la persona); informes de 9:00 a 15:00 donde se menciona el contacto.
  await bloque('horarios', async () => {
    for (const pagina of ['revisar.html', 'cotejo.html']) {
      const h = await (await fetch(BASE + pagina)).text();
      // La hora es un botón por horario (cupo por horario, 19/12/2026)
      const horas = [...h.matchAll(/name="cita_hora" autocomplete="off" value="(\d\d:\d\d)"/g)].map((m) => m[1]);
      comprueba(horas.join(' ') === '09:30 10:00 10:30 11:00 11:30 12:00 12:30 13:00 13:30 14:00 14:30' && /de lunes a viernes/.test(h),
        t(`P69: en ${pagina} la hora de la cita va de 09:30 a 14:30 (${horas[0]}–${horas[horas.length - 1]}) y la fecha dice «de lunes a viernes»`));
    }
    for (const pagina of ['grupo.html', 'grupos.html']) {
      const h = await (await fetch(BASE + pagina)).text();
      // La hora del curso es fija (decisión de Liber del 24/10/2026): ningún menú para elegirla
      comprueba(!/id="hora_entrada"/.test(h), t(`P91: en ${pagina} no hay menú de hora de entrada (el curso es de 9:00 a 15:00)`));
    }
    const ins = datos.solicitud.find((x) => x.estado === 'inscrita' && datos.inscripcion.some((i) => i.solicitud_id === x.id && i.activa && (datos.grupo.find((g) => g.id === i.grupo_id) || {}).folio === 'APD-G-2026-003'));
    const persona = datos.solicitante.find((p) => p.id === ins.solicitante_id);
    const { c, page, errores } = await conSesion(persona, 'tramites.html');
    await page.waitForSelector('[data-solicitudes] .ficha-cita');
    const caja = await page.textContent('[data-solicitudes] .ficha-cita');
    comprueba(/De 9:00 a 15:00, todos los días del curso/.test(caja) && /Día 5: repaso de conocimientos y examen final/.test(caja) && !errores.length,
      t('P91 y quinto día: «Mis trámites» dice el horario del curso (de 9:00 a 15:00) y que el día 5 es de repaso de conocimientos y examen final'));
    await c.close();
    const perfil = await (await fetch(BASE + 'datos.html')).text();
    comprueba(/Antes de tu cita:<\/strong> acude al .*(<span[^>]*>)?de lunes a viernes, de 9:00 a 15:00/.test(perfil) && /P132/.test(perfil), t('P132 y P230: «Mi perfil» dice a dónde acudir antes de la cita, con el horario de informes (9:00 a 15:00), y el teléfono y el correo siguen pendientes'));
  });

  // P150 y P151: sábados y domingos inhábiles. En la revisión, un sábado como fecha de la cita se dice junto al campo y no
  // se guarda; en «Grupos» (paso 2), el de 5 días se elige por semana (empieza en lunes) y el de un día, de lunes a viernes.
  await bloque('P150 y P151', async () => {
    const { c, page, errores } = await nuevo(1280, 900);
    await page.goto(BASE + `revisar.html?folio=${enviada.folio}`);
    await page.waitForSelector('#formulario:not([hidden])');
    await aceptaTodos(page);
    await page.waitForSelector('#cita_fecha', { state: 'visible' });
    await page.fill('#cita_fecha', '12/12/2026');
    await page.check('input[name="cita_hora"][value="10:00"]');
    await page.click('[data-accion="enviar"]');
    await page.waitForFunction(() => /lunes a viernes/.test((document.querySelector('[data-campo="cita_fecha"] .err') || {}).textContent || ''));
    comprueba(await page.isHidden('[data-hecho]:not(.pasos-btn)') && !errores.length, t('P150: el sábado 12/12/2026 como fecha de la cita se rechaza: «Las citas de cotejo son de lunes a viernes»'));
    await c.close();
    for (const [curso, ok] of [['poda-nueva', (d) => d === 1], ['poda-renovacion', (d) => d >= 1 && d <= 5]]) {
      const r = await nuevo(1280, 900);
      await r.page.goto(BASE + `grupos.html?curso=${curso}&paso=2`);
      await r.page.waitForSelector('#paso-semana:not([hidden]) .arm-semana-elegir');
      // Los días en que puede empezar el curso: el lunes de cada semana libre (5 días) o los días de la semana elegida (1 día)
      const dias = curso === 'poda-nueva' ? await r.page.$$eval('.arm-semana-elegir', (l) => l.map((b) => ({ d: b.dataset.lunes, no: '' })))
        : await r.page.$$eval('.arm-dia-curso', (l) => l.map((b) => ({ d: b.dataset.fecha, no: b.getAttribute('aria-disabled') ? 'no' : '' })));
      // Y la regla de la base que lo decide (APD_PERSONAL.razonNoInicio): un sábado o un martes para el de cinco días, no
      const regla = await r.page.evaluate((k) => APD.cargar().then((d) => ['2027-01-02', '2027-01-05'].map((f) => (APD_PERSONAL.razonNoInicio(d, ...APD_PERSONAL.deClave(k), f) || {}).clave || '')), curso);
      const malos = dias.filter((x) => !ok(new Date(`${x.d}T12:00:00Z`).getUTCDay()));
      comprueba(!malos.length && dias.some((x) => !x.no) && regla[0] === 'fin_de_semana' && (curso === 'poda-nueva' ? regla[1] === 'fin_de_semana' : regla[1] === '') && !r.errores.length,
        t(`P151: en «Grupos» ${curso} sólo ${curso === 'poda-nueva' ? 'los lunes' : 'de lunes a viernes'} se puede empezar (${regla.join(', ')})${malos.length ? `; no cumplen: ${malos.slice(0, 3).map((x) => x.d).join(', ')}` : ''}`));
      await r.c.close();
    }
    comprueba(datos.grupo.filter((g) => g.fecha_inicio).every((g) => {
      const dur = g.dias_duracion;   // la que el grupo guardó al crearse
      for (let k = 0; k < dur; k++) { const w = new Date(Date.parse(`${g.fecha_inicio}T12:00:00Z`) + k * 86400000).getUTCDay(); if (w === 0 || w === 6) return false; }
      return true;
    }), t('P151: ningún grupo ficticio tiene clase en sábado ni domingo'));
  });

  // Quinto día (curso de primera vez): «Repaso de conocimientos y examen final» para el personal (asistencia, ficha del
  // grupo) y para la persona («Mis trámites», arriba). Renovación (un día): «curso y examen», como estaba.
  await bloque('quinto día', async () => {
    const { c, page, errores } = await nuevo(1280, 900);
    await page.goto(BASE + 'asistencia.html?folio=APD-G-2026-003');
    await page.waitForSelector('.asistencia-fila');
    const tira = await page.textContent('main');
    await page.goto(BASE + 'grupo.html?folio=APD-G-2026-003');
    // Acomodo de escritorio (25/10/2026): en computadora «Asistencia por día» va en una pestaña (oculta al abrir)
    await page.waitForSelector('[data-conc-encabezado] th', { state: 'attached' });
    const encabezado = await page.textContent('[data-conc-encabezado]');
    const datosG = await page.textContent('[data-datos]');
    comprueba(/11\/12\/2026 · repaso de conocimientos y examen final/.test(encabezado) && /Último día \(repaso de conocimientos y examen final\)/.test(datosG) && /Hora de salida\s*15:00/.test(datosG) && !errores.length,
      t('quinto día: la ficha del grupo dice «repaso de conocimientos y examen final» en el último día y la salida a las 15:00'));
    comprueba(/Día 5 · 11\/12\/2026 · repaso de conocimientos y examen final/.test(tira), t('quinto día: en «Asistencia», el día 5 dice «repaso de conocimientos y examen final»'));
    const renov = await page.evaluate(() => APD.cargar().then((d) => [APD.diaFinal(APD.curso(d, 'poda', 'renovacion')), APD.diaFinal(APD.curso(d, 'poda', 'nueva'))]));
    comprueba(renov[0] === 'Examen' && renov[1] === 'Repaso de conocimientos y examen final', t('quinto día: sólo en el curso de primera vez; la renovación queda como estaba'));
    await c.close();
  });

  // P149, P143 y gobierno en bloque: como máximo 2 grupos al mismo tiempo (la pantalla, como la base); la espera es
  // prioritaria desde 15 días y la persona lee que se asigna grupo en 15 días si se completa el cupo mínimo; sólo las
  // instituciones de gobierno local y federal se agrupan en bloque.
  await bloque('P149, P143 y bloques', async () => {
    const { c, page, errores } = await nuevo(1280, 900);
    await page.goto(BASE + 'grupos.html?curso=poda-nueva&paso=3');
    await page.waitForSelector('#paso-personas:not([hidden]) [data-personas] .plan-persona');
    const r = await page.evaluate(() => APD.cargar().then((d) => {
      const P = APD_PERSONAL;
      const lunes = '2026-12-21';
      const uno = P.razonNoInicio(d, 'dictaminador', 'nueva', lunes);
      const g = Object.assign({}, d.grupo.find((x) => x.folio === 'APD-G-2026-005'), { id: 'otro-de-prueba', folio: 'APD-G-2026-090', tipo_acreditacion: 'poda', modalidad: 'renovacion', fecha_inicio: '2026-12-23', estado: 'confirmado', dias_duracion: 1, dias_minimos_asistencia: 1 });   // un grupo de renovación guarda 1 día (configuración, 13/12/2026)
      d.grupo.push(g);
      const dos = P.razonNoInicio(d, 'dictaminador', 'nueva', lunes);
      const renovJueves = P.razonNoInicio(d, 'dictaminador', 'renovacion', '2026-12-24');
      // Bloques: dos de la misma alcaldía, juntas; dos de la misma empresa, cada una por su lado
      const alc = d.organizacion.find((o) => o.tipo === 'alcaldia');
      const emp = d.organizacion.find((o) => o.tipo === 'privada');
      const x = (folio, o, gob) => ({ s: { folio, organizacion_id: o.id }, organizacion: o.nombre, gobierno: gob });
      const bloques = P.bloquesEspera([x('A', alc, true), x('B', emp, false), x('C', alc, true), x('D', emp, false)]);
      return { uno: uno && uno.clave, dos: dos && dos.clave, texto: dos && dos.texto, renovJueves: renovJueves && renovJueves.clave,
        bloques: bloques.map((b) => `${b.junta ? 'junta' : 'sola'}:${b.xs.map((y) => y.s.folio).join('')}`).join(' ') };
    }));
    comprueba(r.uno === null && r.dos === 'simultaneos' && /como máximo hay 2 al mismo tiempo/.test(r.texto) && r.renovJueves === null,
      t(`P149: con un grupo esa semana se puede programar otro; con dos, un tercero no («${r.texto}»); otro día de la semana sin dos grupos, sí`));
    comprueba(r.bloques === 'junta:AC sola:B sola:D', t(`gobierno en bloque: dos de la misma alcaldía van juntas y dos de la misma empresa, una por una (${r.bloques})`));
    const privada = datos.organizacion.find((o) => o.tipo === 'privada' && datos.solicitud.filter((x) => x.estado === 'lista_para_curso' && x.tipo_acreditacion === 'poda' && x.modalidad === 'nueva' && x.organizacion_id === o.id).length > 1);
    comprueba(!(await page.$$eval('.plan-bloque-nombre', (l) => l.map((n) => n.textContent))).some((n) => n.startsWith(privada.nombre)) && !errores.length,
      t(`gobierno en bloque: en «Grupos», las de ${privada.nombre} ya no van en un bloque`));
    comprueba(/\d+ esperan? 15 días o más/.test(await page.textContent('[data-espera-curso="poda-nueva"]')), t('P143: «Grupos» (paso 1) cuenta como prioritarias las que esperan 15 días o más'));
    await c.close();
    const espera = datos.solicitud.find((x) => x.estado === 'lista_para_curso' && x.modalidad === 'nueva' && x.tipo_acreditacion === 'poda');
    const persona = datos.solicitante.find((p) => p.id === espera.solicitante_id);
    const r2 = await conSesion(persona, 'tramites.html');
    await r2.page.waitForSelector('[data-solicitudes] .ficha');
    const ficha = await r2.page.textContent('[data-solicitudes]');
    comprueba(/te asigna un grupo del curso en un plazo de 15 días, siempre que se reúnan al menos 5 personas para abrirlo/.test(ficha) && /de lunes a viernes, de 9:00 a 15:00/.test(ficha) && /repaso de conocimientos y examen final/.test(ficha) && !r2.errores.length,
      t('P143: la persona en espera lee que se le asigna grupo en 15 días si se reúne el cupo mínimo, el horario del curso y el quinto día'));
    await r2.c.close();
  });
}

/* ── Cancelación de una acreditación (P120, P49; sesión de trabajo del 23/10/2026, parte B; SOLO=cancelacion) ──
   El perfil directivo (P201) y la administración del sistema (decisión de Liber del 15/12/2026: puede hacerlo todo) cancelan
   una acreditación vigente desde su ficha («Acreditaciones»), con motivo y fundamento en un diálogo de confirmación (foco
   en el motivo, de usted); atención de trámites y la persona instructora (ya no, desde el 15/12/2026) no pueden.
   «Verificar» la muestra «Cancelada» (gris, sin el motivo); la persona la ve en «Mis trámites» cancelada, con el motivo,
   de tú, y sin «Renovar»; una renovación en trámite se cancela. La credencial ya no menciona huella ni antigüedad (P49). */
async function cancelacion(navegador) {
  const t = (m) => `[cancelación] ${m}`;
  const bloque = async (nombre, fn) => { try { await fn(); } catch (e) { comprueba(false, t(`${nombre}: se detuvo (${String(e.message).split('\n')[0]})`)); } };
  const nuevo = async (ancho, alto, sesion) => {
    const movil = ancho < 600;
    const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil });
    if (sesion) await c.addInitScript((id) => { try { localStorage.setItem('apd.sesion', JSON.stringify({ id })); } catch (e) { /* sin almacenamiento */ } }, sesion);
    const page = await c.newPage();
    const errores = [];
    page.on('pageerror', (e) => errores.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    return { c, page, errores };
  };
  const sesionDe = (page, id) => page.evaluate((x) => localStorage.setItem('apd.sesion', JSON.stringify({ id: x })), id);
  const cancelada = datos.acreditacion.find((a) => a.cancelada_en);
  const vigente = datos.acreditacion.find((a) => a.numero === 'PD-2026-K100');
  const conRenovacion = datos.acreditacion.find((a) => datos.solicitud.some((s) => s.acreditacion_anterior_id === a.id && s.estado === 'enviada') && ['vigente', 'por_vencer'].includes(datos.estado_acreditacion[a.numero]));
  const vencida = datos.acreditacion.find((a) => datos.estado_acreditacion[a.numero] === 'vencida_no_renovable');
  const verifica = async (page, numero) => {
    await page.goto(BASE + 'verificar.html');
    await page.fill('#numero', numero);
    await page.click('[data-accion="enviar"]');
    await page.waitForSelector('[data-verificacion]:not([hidden])');
    return { texto: await page.textContent('[data-verificacion]'), tono: await page.getAttribute('[data-verificacion]', 'data-tono') };
  };

  comprueba(datos.estado_acreditacion[cancelada.numero] === 'cancelada' && datos.verificacion_publica.find((v) => v.numero === cancelada.numero).situacion === 'Cancelada'
    && !('cancelacion_motivo' in datos.verificacion_publica[0]), t(`ficticios: ${cancelada.numero} cancelada por un instructor; la vista pública dice «Cancelada» y no trae el motivo`));

  // «Verificar»: «Cancelada» en gris (familia terminado, como «Vencida»), con su día y sin el motivo ni el fundamento
  for (const [ancho, alto, donde] of [[390, 844, 'teléfono'], [1280, 900, 'escritorio']]) {
    await bloque(`verificar ${donde}`, async () => {
      const { c, page, errores } = await nuevo(ancho, alto);
      const v = await verifica(page, cancelada.numero);
      comprueba(/^Cancelada/.test(v.texto.trim()) && v.tono === 'terminado' && /Cancelada el\s*03\/12\/2026/.test(v.texto) && /no se puede trabajar/.test(v.texto)
        && !v.texto.includes(cancelada.cancelacion_motivo.slice(0, 30)) && !/Vigente|Fundamento|Motivo/.test(v.texto) && !errores.length,
        t(`${donde}: «Verificar» muestra ${cancelada.numero} «Cancelada», en gris, con su día y sin el motivo`));
      await sinDesborde(page, t(`verificar cancelada en ${donde}`));
      await c.close();
    });
  }

  // «Mis trámites» de la persona: cancelada, con el motivo y el fundamento, de tú, sin «Renovar» ni reposición
  for (const [ancho, alto, donde] of [[390, 844, 'teléfono'], [1280, 900, 'escritorio']]) {
    await bloque(`mis trámites ${donde}`, async () => {
      const { c, page, errores } = await nuevo(ancho, alto, cancelada.solicitante_id);
      await page.goto(BASE + 'tramites.html');
      await page.waitForSelector('[data-acreditaciones] .ficha');
      const ficha = page.locator('[data-acreditaciones] .ficha', { hasText: cancelada.numero });
      const txt = await ficha.textContent();
      comprueba(await ficha.locator('.estado-terminado', { hasText: 'Cancelada' }).count() === 1 && txt.includes(cancelada.cancelacion_motivo) && /\[Art\. __, fracc\. __\]/.test(txt)
        && !/pendiente P120/.test(txt) && /ya no puedes trabajar con ella y no se puede renovar/.test(txt) && /Cancelada el\s*03\/12\/2026/.test(txt)
        && await ficha.locator('a', { hasText: /Renovar|reposición/ }).count() === 0 && !errores.length,
        t(`${donde}: «Mis trámites» muestra la acreditación cancelada, con el motivo y el fundamento, de tú, sin «Renovar» ni reposición`));
      await sinDesborde(page, t(`mis trámites cancelada en ${donde}`));
      await c.close();
    });
  }

  // Sin permiso: el perfil de revisión y cotejo (el de la prueba por omisión) no ve «Cancelar acreditación»; en una vencida
  // nadie lo ve
  await bloque('sin permiso', async () => {
    const { c, page, errores } = await nuevo(1280, 900);
    await page.goto(BASE + `acreditacion.html?numero=${vigente.numero}`);
    await page.waitForSelector('[data-situacion] .estado');
    comprueba(await page.locator('button', { hasText: 'Cancelar acreditación' }).count() === 0 && /Sólo el perfil directivo y la administración del sistema pueden cancelar una acreditación/.test(await page.textContent('[data-acciones]')) && !errores.length,
      t('perfil de revisión y cotejo: no ve «Cancelar acreditación» y la ficha dice quién puede'));
    // La persona instructora ya no cancela (decisión de Liber del 15/12/2026)
    await page.goto(BASE + `acreditacion.html?numero=${vigente.numero}&perfil=instructor`);
    await page.waitForSelector('[data-situacion] .estado');
    comprueba(await page.locator('button', { hasText: 'Cancelar acreditación' }).count() === 0 && /Sólo el perfil directivo y la administración del sistema/.test(await page.textContent('[data-acciones]')),
      t('instructor(a): ya no ve «Cancelar acreditación» (15/12/2026)'));
    await page.goto(BASE + `acreditacion.html?numero=${vencida.numero}&perfil=administracion`);
    await page.waitForSelector('[data-situacion] .estado');
    comprueba(await page.locator('button', { hasText: 'Cancelar acreditación' }).count() === 0, t(`administración: una vencida (${vencida.numero}) no se cancela`));
    await page.goto(BASE + `acreditacion.html?numero=${cancelada.numero}&perfil=directivo`);
    await page.waitForSelector('[data-situacion] .estado');
    const ficha = await page.textContent('main');
    comprueba(await page.locator('button', { hasText: 'Cancelar acreditación' }).count() === 0 && /Cancelación/.test(ficha) && /Rosa Ejemplo Directiva/.test(ficha) && ficha.includes(cancelada.cancelacion_motivo),
      t('directivo: la cancelada muestra cuándo, quién, el motivo y el fundamento, y ya no se cancela otra vez'));
    await c.close();
  });

  // La administración del sistema cancela una vigente (decisión de Liber del 15/12/2026; antes, la persona instructora): diálogo del estándar, foco en el motivo, motivo y fundamento obligatorios, de usted;
  // luego «Verificar», la ficha y «Mis trámites» la muestran cancelada
  for (const [ancho, alto, donde] of [[390, 844, 'teléfono'], [1280, 900, 'escritorio']]) {
    await bloque(`administración cancela ${donde}`, async () => {
      const { c, page, errores } = await nuevo(ancho, alto);
      await page.goto(BASE + 'acreditaciones.html?perfil=administracion');
      await page.waitForSelector('[data-filas] tr');
      await page.fill('#buscar', vigente.numero);
      await page.waitForFunction((n) => [...document.querySelectorAll('[data-filas] tr')].filter((x) => !x.hidden).length === 1 && document.querySelector('[data-filas] tr:not([hidden])').dataset.numero === n, vigente.numero);
      await page.click(`[data-filas] tr[data-numero="${vigente.numero}"] a`);
      await page.waitForURL(/acreditacion\.html\?numero=.*perfil=administracion/);
      const boton = page.locator('button', { hasText: 'Cancelar acreditación' });
      await boton.click();
      await page.waitForSelector('#dlg-cancelar[open]');
      const dlg = await page.textContent('#dlg-cancelar');
      comprueba(await page.evaluate(() => document.activeElement && document.activeElement.id === 'motivo-cancelar') && /¿Cancelar la acreditación PD-2026-K100/.test(dlg)
        && /«Verificar» la muestra como «Cancelada», sin el motivo/.test(dlg) && /No se puede deshacer/.test(dlg) && /Volver sin cambios/.test(dlg) && /Sí, cancelar la acreditación/.test(dlg),
        t(`${donde}: «Cancelar acreditación» abre el diálogo de confirmación con sus consecuencias y el foco en el motivo`));
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.getElementById('dlg-cancelar').open);
      comprueba(await page.evaluate(() => document.activeElement && document.activeElement.textContent === 'Cancelar acreditación'), t(`${donde}: Escape cierra el diálogo sin cambios y el foco regresa al botón`));
      await boton.click();
      await page.waitForSelector('#dlg-cancelar[open]');
      await page.click('#dlg-cancelar [data-accion="enviar"]');
      await page.waitForSelector('#motivo-cancelar[aria-invalid="true"]');
      comprueba(await page.getAttribute('#fundamento-cancelar', 'aria-invalid') === 'true' && await page.isVisible('#dlg-cancelar[open]'), t(`${donde}: sin motivo ni fundamento no se cancela y los dos se marcan`));
      await page.fill('#motivo-cancelar', 'Corto');
      await page.fill('#fundamento-cancelar', '[Art. __, fracc. __]');
      await page.click('#dlg-cancelar [data-accion="enviar"]');
      await page.waitForTimeout(300);
      comprueba(await page.getAttribute('#motivo-cancelar', 'aria-invalid') === 'true' && await page.isVisible('#dlg-cancelar[open]'), t(`${donde}: un motivo de menos de 10 caracteres no se acepta`));
      await page.fill('#motivo-cancelar', 'Podó sin autorización en la visita de prueba.');
      await page.click('#dlg-cancelar [data-accion="enviar"]');
      await page.waitForURL(/acreditacion\.html\?numero=PD-2026-K100/);
      await page.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
      const ficha = await page.textContent('main');
      comprueba(/Acreditación cancelada/.test(ficha) && await page.locator('[data-situacion] .estado-terminado', { hasText: 'Cancelada' }).count() === 1 && /Alberto Ejemplo Administrador/.test(ficha)
        && /Podó sin autorización/.test(ficha) && await page.locator('button', { hasText: 'Cancelar acreditación' }).count() === 0 && !errores.length,
        t(`${donde}: cancelada por la administración; la ficha dice «Cancelada», quién y el motivo`));
      const v = await verifica(page, vigente.numero);
      comprueba(/^Cancelada/.test(v.texto.trim()) && v.tono === 'terminado' && !/Podó sin autorización/.test(v.texto), t(`${donde}: «Verificar» ya la muestra «Cancelada», sin el motivo`));
      // Su titular la ve cancelada en «Mis trámites» (en la prueba, el mismo navegador)
      const titular = datos.solicitante.find((p) => p.id === vigente.solicitante_id);
      if (titular.estado === 'activa') {
        await sesionDe(page, titular.id);
        await page.goto(BASE + 'tramites.html');
        await page.waitForSelector('[data-acreditaciones] .ficha');
        comprueba(/Podó sin autorización/.test(await page.textContent('[data-acreditaciones]')), t(`${donde}: la persona la ve cancelada en «Mis trámites», con el motivo`));
      }
      await c.close();
    });
  }

  // Un directivo (P201) cancela una acreditación con su renovación en trámite: el diálogo lo dice y la renovación se
  // cancela; la persona no puede renovarla
  await bloque('directivo y renovación', async () => {
    const { c, page, errores } = await nuevo(1280, 900);
    const renov = datos.solicitud.find((s) => s.acreditacion_anterior_id === conRenovacion.id && s.estado === 'enviada');
    await page.goto(BASE + `acreditacion.html?numero=${conRenovacion.numero}&perfil=directivo`);
    await page.click('button:has-text("Cancelar acreditación")');
    await page.waitForSelector('#dlg-cancelar[open]');
    comprueba(new RegExp(`Su renovación en trámite \\(folio ${renov.folio}\\) se cancela`).test(await page.textContent('#dlg-cancelar')), t(`directivo: el diálogo avisa que la renovación ${renov.folio} se cancela`));
    await page.fill('#motivo-cancelar', 'Motivo de la prueba del directivo.');
    await page.fill('#fundamento-cancelar', '[Art. __, fracc. __]');
    await page.click('#dlg-cancelar [data-accion="enviar"]');
    await page.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
    comprueba(/Rosa Ejemplo Directiva/.test(await page.textContent('main')), t('directivo: cancela, y la ficha la registra a su nombre'));
    await page.goto(BASE + 'revision.html');
    await page.waitForLoadState('networkidle');
    comprueba(!(await page.textContent('main')).includes(renov.folio), t(`la renovación ${renov.folio} ya no está por revisar`));
    const p = datos.solicitante.find((x) => x.id === conRenovacion.solicitante_id);
    if (p.estado === 'activa') {
      await sesionDe(page, p.id);
      await page.goto(BASE + 'tramites.html');
      await page.waitForSelector('[data-acreditaciones] .ficha');
      const txt = await page.textContent('main');
      comprueba(/que se renovaba fue cancelada/.test(txt) && await page.locator('[data-acreditaciones] a', { hasText: 'Renovar' }).count() === 0, t('la persona ve su renovación cancelada, con el motivo, y no puede renovar la cancelada'));
    }
    comprueba(!errores.length, t(`directivo: sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));
    await c.close();
  });

  // P49: la credencial dice que puede ser cancelada conforme a los lineamientos y ya no menciona huella ni antigüedad
  await bloque('P49', async () => {
    const { c, page } = await nuevo(390, 844);
    await page.goto(BASE + 'index.html');
    comprueba(/puede ser cancelada conforme a los lineamientos/.test(await page.textContent('main')), t('P49: el inicio dice que la credencial puede ser cancelada conforme a los lineamientos'));
    await c.close();
    const sitio = join(raiz, 'sitio');
    const archivos = readdirSync(sitio).filter((f) => f.endsWith('.html')).map((f) => join(sitio, f)).concat(readdirSync(join(sitio, 'app')).filter((f) => f.endsWith('.js')).map((f) => join(sitio, 'app', f)));
    const con = archivos.filter((f) => /huella digital|huella dactilar|antigüedad consecutiva|años de antigüedad/i.test(readFileSync(f, 'utf8')));
    comprueba(!con.length, t(`P49: ninguna pantalla menciona huella digital ni antigüedad de la credencial${con.length ? ': ' + con.join(', ') : ''}`));
  });
}

/* ── Reposición de la credencial (P140; sesión de trabajo del 23/10/2026, parte B; SOLO=reposicion) ──
   La persona con su acreditación vigente pide la reposición desde «Mis trámites» con el acta (PDF o foto, de hasta 5 MB,
   con el módulo de archivos del estándar); el personal revisa el acta en la ficha de la acreditación (observaciones o la
   acepta) y, en el Vivero, valida la factura de la cuota y marca la credencial repuesta: mismo número y misma vigencia. */
async function reposicionCredencial(navegador) {
  const t = (m) => `[reposición] ${m}`;
  const bloque = async (nombre, fn) => { try { await fn(); } catch (e) { comprueba(false, t(`${nombre}: se detuvo (${String(e.message).split('\n')[0]})`)); } };
  const nuevo = async (ancho, alto, sesion) => {
    const movil = ancho < 600;
    const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil });
    if (sesion) await c.addInitScript((id) => { try { if (!sessionStorage.getItem('prueba.sesion')) { localStorage.setItem('apd.sesion', JSON.stringify({ id })); sessionStorage.setItem('prueba.sesion', '1'); } } catch (e) { /* sin almacenamiento */ } }, sesion);
    const page = await c.newPage();
    const errores = [];
    page.on('pageerror', (e) => errores.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    return { c, page, errores };
  };
  const enEstado = (e) => { const r = datos.reposicion.find((x) => x.estado === e); return datos.acreditacion.find((a) => a.id === r.acreditacion_id); };
  const repuesta = enEstado('repuesta');
  const persona = (a) => datos.solicitante.find((p) => p.id === a.solicitante_id);
  const fichaDe = (page, numero) => page.locator('[data-acreditaciones] .ficha', { hasText: numero });

  comprueba(['solicitada', 'con_observaciones', 'acta_aceptada', 'repuesta'].every((e) => datos.reposicion.some((r) => r.estado === e))
    && datos.cuota.find((c) => c.clave === 'reposicion_credencial').monto === 88 && /pendiente P140/.test(datos.cuota[0].fundamento),
    t('ficticios: una reposición en cada paso y la cuota ficticia de $88.00 marcada por confirmar con Finanzas'));
  const claves = APD_CASOS_PRUEBA.claves();
  comprueba(['repos-puede', 'repos-solicitada', 'repos-observada', 'repos-aceptada', 'repos-repuesta', 'acred-cancelada', 'personal-acreditaciones', 'personal-cancelar-instructor', 'personal-directivo'].every((k) => claves.includes(k)),
    t('menú de pruebas: casos de la reposición (pidió, acta en revisión, con observaciones, aceptada, repuesta), de la cancelada y del personal'));

  // Los ficticios, en «Mis trámites», en teléfono y en escritorio: cada paso con su etiqueta, de tú
  const PASOS = [['solicitada', 'Reposición: acta en revisión', 'estado-proceso', /La Secretaría revisa tu acta/],
    ['con_observaciones', 'Reposición: corrige tu acta', 'estado-atencion', /Tu acta: el acta no trae el sello/],
    ['acta_aceptada', 'Reposición: recoge tu credencial', 'estado-atencion', /Paga la cuota de reposición: \$88\.00/]];
  for (const [ancho, alto, donde] of [[390, 844, 'teléfono'], [1280, 900, 'escritorio']]) {
    for (const [e, etiqueta, clase, texto] of PASOS) {
      await bloque(`${e} ${donde}`, async () => {
        const a = enEstado(e);
        const { c, page, errores } = await nuevo(ancho, alto, a.solicitante_id);
        await page.goto(BASE + 'tramites.html');
        await page.waitForSelector('[data-acreditaciones] .ficha');
        const f = fichaDe(page, a.numero);
        comprueba(await f.locator(`.${clase}`, { hasText: etiqueta }).count() === 1 && texto.test(await f.textContent()) && !errores.length,
          t(`${donde}: «${etiqueta}» en la ficha de ${a.numero}`));
        if (e === 'con_observaciones') comprueba(await f.locator('a.btn-primario', { hasText: 'Cargar el acta corregida' }).count() === 1, t(`${donde}: con observaciones, «Cargar el acta corregida» es la acción principal`));
        if (e === 'acta_aceptada') comprueba(await f.locator('.ficha-reposicion [data-lugar-sede]').count() === 1 && /Dónde recogerla\s*Oficina del Vivero Nezahualcóyotl, Canal de Chalco/.test(await f.locator('.ficha-reposicion').textContent()), t(`${donde}: con el acta aceptada, «Dónde recogerla» con la dirección y Google Maps`));
        comprueba(await f.locator('a', { hasText: 'Pedir la reposición' }).count() === 0, t(`${donde}: con una reposición abierta no se pide otra para ${a.numero}`));
        await sinDesborde(page, t(`mis trámites ${e} en ${donde}`));
        await c.close();
      });
    }
  }

  // Recorrido completo, en teléfono la persona y en escritorio el personal, en el mismo navegador
  await bloque('recorrido', async () => {
    const p = persona(repuesta);
    const antes = { ...repuesta };
    const tel = await nuevo(390, 844, p.id);
    const { page } = tel;
    await page.goto(BASE + 'tramites.html');
    await page.waitForSelector('[data-acreditaciones] .ficha');
    comprueba(/Credencial repuesta el\s*27\/11\/2026/.test(await fichaDe(page, repuesta.numero).textContent()), t('la credencial repuesta en los ficticios dice cuándo se repuso'));
    await fichaDe(page, repuesta.numero).locator('a', { hasText: 'Pedir la reposición de tu credencial' }).click();
    await page.waitForURL(/reposicion\.html\?numero=/);
    await page.waitForSelector('#formulario:not([hidden])');
    const form = await page.textContent('#formulario');
    comprueba(/Pide la reposición de tu credencial/.test(form) && /\$88\.00/.test(form) && /mismo número y la misma vigencia/.test(form) && /PDF, JPG o PNG, hasta 5 MB/.test(form),
      t('teléfono: la reposición dice la cuota, que la nueva lleva el mismo número y vigencia, y los formatos del acta'));
    await page.click('[data-accion="enviar"]');
    await page.waitForSelector('[aria-invalid="true"]');
    comprueba(await page.locator('[data-campo="motivo"] .err').count() > 0, t('teléfono: sin motivo no se pide'));
    // El acta aparece sólo por pérdida o robo; por deterioro, el aviso de que no lleva acta (C8-07, 21/12/2026)
    comprueba(await page.isHidden('[data-campo="acta"]') && await page.isHidden('[data-aviso-deterioro]'), t('teléfono: sin motivo no se ve el acta ni el aviso de deterioro'));
    await marcar(page, 'input[name="motivo"][value="deterioro"]');
    comprueba(await page.isHidden('[data-campo="acta"]') && await page.isVisible('[data-aviso-deterioro]'), t('teléfono: por deterioro no se pide acta y se avisa que entrega la deteriorada'));
    await marcar(page, 'input[name="motivo"][value="robo"]');
    await page.click('[data-accion="enviar"]');
    await page.waitForSelector('[data-campo="acta"][aria-invalid="true"], [data-campo="acta"] .err:not(:empty)');
    comprueba(/obligatori|Elige|Selecciona|Carga/i.test(await page.textContent('[data-campo="acta"]')), t('teléfono: por robo, sin acta no se pide'));
    // Un acta de más de 5 MB se rechaza en la zona de carga (módulo de archivos del estándar)
    await page.setInputFiles('[data-campo="acta"] [data-archivos] > input[type="file"]', { name: 'acta-grande.pdf', mimeType: 'application/pdf', buffer: Buffer.concat([PDF.buffer, Buffer.alloc(5.5 * 1024 * 1024, 32)]) });
    await page.waitForSelector('[data-campo="acta"] [data-rechazos] *');
    comprueba(/pasa del máximo de 5 MB/.test(await page.textContent('[data-campo="acta"] [data-rechazos]')), t('teléfono: un acta de más de 5 MB se rechaza'));
    // En foto (PNG) también se acepta; se queda la última
    await page.setInputFiles('[data-campo="acta"] [data-archivos] > input[type="file"]', FOTO);
    await page.waitForSelector('[data-campo="acta"] .lista-arch li[data-estado="listo"]');
    comprueba(true, t('teléfono: el acta en foto (PNG) se acepta'));
    await marcar(page, 'input[name="motivo"][value="robo"]');
    await page.click('[data-accion="enviar"]');
    await page.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
    comprueba(/Recibimos tu solicitud de reposición/.test(await page.textContent('[data-hecho]:not(.pasos-btn)')) && /La Secretaría revisa tu acta/.test(await page.textContent('[data-hecho]:not(.pasos-btn)')), t('teléfono: «Recibimos tu solicitud de reposición», con qué sigue'));
    await page.goto(BASE + 'tramites.html');
    await page.waitForSelector('[data-acreditaciones] .ficha');
    comprueba(/Reposición: acta en revisión/.test(await fichaDe(page, repuesta.numero).textContent()) && /por robo/.test(await fichaDe(page, repuesta.numero).textContent()), t('teléfono: «Mis trámites» la muestra con el acta en revisión'));

    // El personal, en escritorio (otra pestaña del mismo navegador): observaciones al acta
    const esc = await tel.c.newPage();
    await esc.setViewportSize({ width: 1280, height: 900 });
    const errEsc = [];
    esc.on('pageerror', (e) => errEsc.push(String(e)));
    await esc.goto(BASE + 'acreditaciones.html');
    await esc.waitForSelector(`[data-filas-reposiciones] tr[data-numero="${repuesta.numero}"]`);
    comprueba(/Acta por revisar/.test(await esc.textContent(`[data-filas-reposiciones] tr[data-numero="${repuesta.numero}"]`)), t('escritorio: «Reposiciones por atender» la lista con el acta por revisar'));
    await esc.click(`[data-filas-reposiciones] tr[data-numero="${repuesta.numero}"] a`);
    await esc.waitForSelector('#acta:not([hidden])');
    comprueba(/blob:/.test(await esc.getAttribute('[data-ver-acta]', 'href') || '') || await esc.waitForFunction(() => /^blob:/.test(document.querySelector('[data-ver-acta]').href)).then(() => true, () => false),
      t('escritorio: «Ver el acta» abre la que cargó la persona en este navegador'));
    await esc.click('#acta [data-accion="enviar"]');
    await esc.waitForSelector('#acta [aria-invalid="true"]');
    await marcar(esc, '#acta input[name="decision"][value="con_observaciones"]');
    await esc.fill('#observacion', 'El acta no se lee completa: falta la hoja de firmas.');
    await esc.click('#acta [data-accion="enviar"]');
    await esc.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
    comprueba(/Observaciones del acta registradas/.test(await esc.textContent('[data-hecho]:not(.pasos-btn)')), t('escritorio: sin decidir no se registra; con observaciones, sí'));

    // La persona corrige el acta
    await page.goto(BASE + 'tramites.html');
    await page.waitForSelector('[data-acreditaciones] .ficha');
    const f = fichaDe(page, repuesta.numero);
    comprueba(/Tu acta: el acta no se lee completa: falta la hoja de firmas/.test(await f.textContent()), t('teléfono: la persona lee la observación de su acta, de tú'));
    await f.locator('a', { hasText: 'Cargar el acta corregida' }).click();
    await page.waitForSelector('#formulario:not([hidden])');
    comprueba(/Carga tu acta corregida/.test(await page.textContent('#formulario')) && await page.isChecked('input[name="motivo"][value="robo"]'), t('teléfono: «Carga tu acta corregida», con su motivo'));
    await page.setInputFiles('[data-campo="acta"] [data-archivos] > input[type="file"]', PDF);
    await page.waitForSelector('[data-campo="acta"] .lista-arch li[data-estado="listo"]');
    await page.click('[data-accion="enviar"]');
    await page.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
    comprueba(/Recibimos tu acta corregida/.test(await page.textContent('[data-hecho]:not(.pasos-btn)')), t('teléfono: «Recibimos tu acta corregida»'));

    // El personal la acepta: se fija la cuota vigente
    await esc.goto(BASE + `acreditacion.html?numero=${repuesta.numero}`);
    await esc.waitForSelector('#acta:not([hidden])');
    await marcar(esc, '#acta input[name="decision"][value="acta_aceptada"]');
    await esc.click('#acta [data-accion="enviar"]');
    await esc.waitForFunction(() => /Acta aceptada/.test((document.querySelector('[data-hecho]:not(.pasos-btn):not([hidden])') || {}).textContent || ''));
    await esc.waitForSelector('#entrega:not([hidden])');
    comprueba(/Acta aceptada/.test(await esc.textContent('[data-hecho]:not(.pasos-btn)')) && /Cuota de reposición indicada\s*\$88\.00/.test(await esc.textContent('[data-reposicion-datos]')), t('escritorio: acta aceptada con la cuota de $88.00'));
    await page.goto(BASE + 'tramites.html');
    await page.waitForSelector('[data-acreditaciones] .ficha');
    comprueba(/Reposición: recoge tu credencial/.test(await fichaDe(page, repuesta.numero).textContent()) && /\$88\.00/.test(await fichaDe(page, repuesta.numero).textContent()), t('teléfono: la persona ve cuánto pagar y dónde recoger su credencial'));

    // En el Vivero: la factura con su XML (bloque 3 de facturación, decisión de Liber del 13/12/2026): sus datos se leen del
    // XML, ya no se capturan. Un folio fiscal ya registrado y un total menor a la cuota no se aceptan; la buena, sí
    comprueba(await esc.locator('#factura_rfc, #factura_razon_social, #factura_folio_fiscal').count() === 0, t('escritorio: la entrega ya no pide capturar el RFC, el nombre ni el folio fiscal'));
    const quitaXml = async () => { await esc.click('#entrega [data-campo="factura_xml"] .arch-quitar'); await esc.waitForSelector('#entrega [data-campo="factura_xml"] .lista-arch li', { state: 'detached' }); };
    const rfcP = `${p.curp.slice(0, 10)}AB1`;
    await cargaFactura(esc, { folio: datos.factura[0].folio_fiscal, rfc: rfcP, nombre: APD_NOMBRE(p).toUpperCase(), total: 88 });
    await esc.waitForSelector('#entrega [data-factura-aviso]');
    comprueba(/ya está registrado/.test(await esc.textContent('#entrega [data-factura-leida]')), t('escritorio: al cargar el XML, un folio fiscal ya registrado se avisa antes de enviar'));
    await esc.click('#entrega [data-accion="enviar"]');
    await esc.waitForFunction(() => /\S/.test((document.querySelector('#entrega [data-campo="factura_xml"] .err') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => null);
    comprueba(/ya está registrado/.test(await esc.textContent('#entrega [data-campo="factura_xml"] .err')), t('escritorio: con un folio fiscal ya registrado no se entrega, y se dice junto al campo'));
    await quitaXml();
    await cargaFactura(esc, { folio: '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4e', rfc: rfcP, nombre: APD_NOMBRE(p).toUpperCase(), total: 50 });
    await esc.waitForSelector('#entrega [data-factura-aviso]');
    comprueba(/no cubre la cuota de reposición/.test(await esc.textContent('#entrega [data-factura-leida]')), t('escritorio: una factura por menos de la cuota ($50 de $88) no se acepta'));
    await quitaXml();
    await cargaFactura(esc, { folio: '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d', rfc: rfcP, nombre: APD_NOMBRE(p).toUpperCase(), total: 88 });
    await esc.waitForSelector('#entrega [data-factura-leida]:not([hidden]) .linea-datos');
    comprueba(!(await esc.locator('#entrega [data-factura-aviso]').count()) && (await esc.textContent('#entrega [data-factura-leida]')).includes(rfcP), t('escritorio: con la factura buena se ve lo leído del XML, sin aviso'));
    await esc.click('#entrega [data-accion="enviar"]');
    // La página se vuelve a abrir con su aviso: se espera el de la entrega (el de «Acta aceptada» ya estaba a la vista)
    await esc.waitForFunction(() => /Credencial repuesta/.test((document.querySelector('[data-hecho]:not(.pasos-btn):not([hidden])') || {}).textContent || '') && document.querySelector('[data-reposicion-datos] dl'));
    const ficha = await esc.textContent('main');
    comprueba(/Credencial repuesta/.test(await esc.textContent('[data-hecho]:not(.pasos-btn)')) && /Credencial repuesta el\s*09\/12\/2026/.test(ficha) && /0A1B2C3D-4E5F-4A6B-8C7D-9E0F1A2B3C4D/.test(ficha)
      && ficha.includes(`Número de acreditación${antes.numero}`) && ficha.includes(`Emitida el${dma(antes.emitida_en)}`) && ficha.includes(`Vence el${dma(antes.vence_en)}`) && !errEsc.length,
      t(`escritorio: credencial repuesta con la factura; la acreditación conserva su número, su emisión y su vigencia${errEsc.length ? ': ' + errEsc.join(' | ') : ''}`));
    await page.goto(BASE + 'verificar.html');
    await page.fill('#numero', antes.numero);
    await page.click('[data-accion="enviar"]');
    await page.waitForSelector('[data-verificacion]:not([hidden])');
    comprueba(new RegExp(`Vigente hasta el ${dma(antes.vence_en)}`).test(await page.textContent('[data-verificacion]')), t('«Verificar» la sigue mostrando vigente hasta la misma fecha'));
    comprueba(!tel.errores.length, t(`recorrido sin errores en la consola${tel.errores.length ? ': ' + tel.errores.join(' | ') : ''}`));
    await tel.c.close();
  });

  // Reposición por deterioro (art. 15; auditoría C8-07, Liber, 21/12/2026): sin acta, directo a pagar y recoger; el
  // personal entrega la nueva sólo si recibe la deteriorada
  await bloque('reposición por deterioro', async () => {
    const p = persona(repuesta);
    const tel = await nuevo(390, 844, p.id);
    const { page } = tel;
    await page.goto(BASE + `reposicion.html?numero=${repuesta.numero}`);
    await page.waitForSelector('#formulario:not([hidden])');
    await marcar(page, 'input[name="motivo"][value="deterioro"]');
    await page.click('[data-accion="enviar"]');
    await page.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
    const hecho = await page.textContent('[data-hecho]:not(.pasos-btn)');
    comprueba(/Recibimos tu solicitud de reposición/.test(hecho) && /\$88\.00/.test(hecho) && /credencial deteriorada/.test(hecho) && !/revisa tu acta/.test(hecho),
      t('teléfono: por deterioro, sin acta, dice cuánto pagar y que lleve la deteriorada'));
    await page.goto(BASE + 'tramites.html');
    await page.waitForSelector('[data-acreditaciones] .ficha');
    const f = await fichaDe(page, repuesta.numero).textContent();
    comprueba(/Reposición: recoge tu credencial/.test(f) && /por deterioro/.test(f) && /credencial deteriorada/.test(f), t('teléfono: «Mis trámites» la muestra lista para pagar y recoger'));
    const esc = await tel.c.newPage();
    await esc.setViewportSize({ width: 1280, height: 900 });
    await esc.goto(BASE + `acreditacion.html?numero=${repuesta.numero}`);
    await esc.waitForSelector('#entrega:not([hidden])');
    comprueba(await esc.isHidden('#acta') && await esc.locator('[data-ver-acta]').count() === 0 && /Deterioro/.test(await esc.textContent('[data-reposicion-datos]'))
      && await esc.isVisible('#entrega [data-campo="devuelta"]'), t('escritorio: sin acta que revisar; la entrega pide recibir la deteriorada'));
    const rfcP = `${p.curp.slice(0, 10)}AB1`;
    await cargaFactura(esc, { folio: '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c5f', rfc: rfcP, nombre: APD_NOMBRE(p).toUpperCase(), total: 88 });
    await esc.waitForSelector('#entrega [data-factura-leida]:not([hidden]) .linea-datos');
    await esc.click('#entrega [data-accion="enviar"]');
    await esc.waitForSelector('#entrega [data-campo="devuelta"][aria-invalid="true"], #entrega [data-campo="devuelta"] .err:not(:empty)');
    comprueba(await esc.isVisible('#entrega'), t('escritorio: sin marcar que recibió la deteriorada no se entrega'));
    await marcar(esc, '#entrega input[name="devuelta"]');
    await esc.click('#entrega [data-accion="enviar"]');
    await esc.waitForFunction(() => /Credencial repuesta/.test((document.querySelector('[data-hecho]:not(.pasos-btn):not([hidden])') || {}).textContent || '') && document.querySelector('[data-reposicion-datos] dl'));
    comprueba(/Recibida al entregar la nueva/.test(await esc.textContent('[data-reposicion-datos]')), t('escritorio: repuesta, con la deteriorada recibida'));
    comprueba(!tel.errores.length, t(`deterioro sin errores en la consola${tel.errores.length ? ': ' + tel.errores.join(' | ') : ''}`));
    await tel.c.close();
  });

  // Cancelar una acreditación con su reposición abierta la cancela también (sale de «Reposiciones por atender»)
  await bloque('cancelar con reposición', async () => {
    const a = enEstado('acta_aceptada');
    const { c, page, errores } = await nuevo(1280, 900);
    await page.goto(BASE + `acreditacion.html?numero=${a.numero}&perfil=administracion`);
    await page.click('button:has-text("Cancelar acreditación")');
    await page.waitForSelector('#dlg-cancelar[open]');
    comprueba(/La reposición de su credencial que está en trámite se cancela/.test(await page.textContent('#dlg-cancelar')), t('el diálogo avisa que la reposición en trámite se cancela'));
    await page.fill('#motivo-cancelar', 'Motivo de la prueba con reposición.');
    await page.fill('#fundamento-cancelar', '[Art. __, fracc. __]');
    await page.click('#dlg-cancelar [data-accion="enviar"]');
    await page.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
    comprueba(/Reposición cancelada/.test(await page.textContent('[data-reposicion-situacion]')) && await page.isHidden('#entrega'), t('la reposición queda cancelada y ya no se entrega'));
    await page.goto(BASE + 'acreditaciones.html');
    await page.waitForSelector('[data-cuenta-reposiciones]');
    await page.waitForFunction(() => !/Cargando/.test(document.querySelector('[data-cuenta-reposiciones]').textContent));
    comprueba(await page.locator(`[data-filas-reposiciones] tr[data-numero="${a.numero}"]`).count() === 0 && !errores.length, t('ya no está en «Reposiciones por atender»'));
    await c.close();
  });

  // Una credencial del sistema todavía no entregada no se repone; la de una cancelada, tampoco
  await bloque('no se repone', async () => {
    const sinEntrega = datos.acreditacion.find((a) => a.origen === 'sistema' && !a.entregada_en && persona(a).estado === 'activa');
    const { c, page } = await nuevo(390, 844, sinEntrega.solicitante_id);
    await page.goto(BASE + `reposicion.html?numero=${sinEntrega.numero}`);
    await page.waitForFunction(() => !/Cargando/.test(document.querySelector('[data-cargando]').textContent));
    comprueba(/todavía no se te entrega/.test(await page.textContent('[data-cargando]')) && await page.isHidden('#formulario'), t('una credencial que todavía no se entrega no se repone: se recoge'));
    await c.close();
    const canc = datos.acreditacion.find((a) => a.cancelada_en);
    const r2 = await nuevo(390, 844, canc.solicitante_id);
    await r2.page.goto(BASE + `reposicion.html?numero=${canc.numero}`);
    await r2.page.waitForFunction(() => !/Cargando/.test(document.querySelector('[data-cargando]').textContent));
    comprueba(/no está vigente/.test(await r2.page.textContent('[data-cargando]')), t('la credencial de una acreditación cancelada no se repone'));
    await r2.c.close();
  });
}

/* ── Asistencia día por día hasta el pase de lista del último día (reporte de Liber del 24/10/2026; SOLO=asistencia5) ──
   «Después de que guardo la asistencia del día 4 debería pasar a la asistencia del día 5 y no pasa; además, en el examen,
   que es el mismo día, debería pasar asistencia en el salón de cómputo». Al guardar un día, el aviso trae un botón
   principal con lo que sigue y el foco va a él: el día siguiente o, si el siguiente es el último, «Aplicación de examen»,
   donde el primer paso es el pase de lista de ese día; el pase de lista cuenta como la asistencia del último día en
   «Asistencia» y en la ficha del grupo. Fuera de la prueba, un día que no ha llegado dice cuándo se captura. La
   renovación (curso de un día) va directo a «Aplicar». A 390 y 1280 px, con axe. */
async function asistenciaDia5(navegador) {
  const t = (m) => `[asistencia día 5] ${m}`;
  const bloque = async (nombre, fn) => { try { await fn(); } catch (e) { comprueba(false, t(`${nombre}: se detuvo (${String(e.message).split('\n')[0]})`)); } };
  const axe = process.env.AXE ? readFileSync(process.env.AXE, 'utf8') : null;
  if (!axe) console.log('OMITIDO  asistencia día 5: axe (falta AXE=<ruta a axe.min.js del estándar>)');
  const nuevo = async (ancho, alto) => {
    const movil = ancho < 600;
    const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil });
    const page = await c.newPage();
    const errores = [];
    page.on('pageerror', (e) => errores.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    return { c, page, errores };
  };
  const conRuta = (page, cambia) => page.route('**/datos/ficticios.json*', async (r) => { const res = await r.fetch(); const j = await res.json(); cambia(j); await r.fulfill({ response: res, json: j }); });
  const texto = async (page, sel) => ((await page.textContent(sel)) || '').replace(/\s+/g, ' ').trim();
  const enFoco = (page) => page.evaluate(() => (document.activeElement ? document.activeElement.textContent.replace(/\s+/g, ' ').trim() : ''));
  const revisaAxe = async (page, donde) => {
    await sinDesborde(page, t(donde));
    if (!axe) return;
    await page.evaluate(() => window.scrollTo(0, 0));
    if (!(await page.evaluate(() => Boolean(window.axe)))) await page.evaluate(axe);
    const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations
      .map((x) => `${x.id} (${x.nodes.length}): ${x.nodes.map((n) => n.html.slice(0, 140)).join(' || ')}`));
    comprueba(!v.length, t(`${donde}: axe sin violaciones${v.length ? ': ' + v.join(', ') : ''}`));
  };
  const sinErr = (errores, donde) => comprueba(!errores.length, t(`${donde}: sin errores en la consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
  // Guarda el día en pantalla con «Todas asistieron»
  const guarda = async (page) => {
    await page.waitForSelector('[data-todas]');
    await page.click('[data-todas]');
    const llega = page.waitForURL(/hecho=asistencia/);
    await page.click('[data-guardar]');
    await llega;
    await page.waitForSelector('[data-hecho]:not(.pasos-btn) .aviso');
  };
  const G3 = 'APD-G-2026-003'; // en curso: empezó el lunes 12/10; la fecha simulada (14/10) es su día 3
  const ordenAntes = (page, a, b) => page.evaluate(([x, y]) => {
    const p = document.querySelector(x); const q = document.querySelector(y);
    return Boolean(p && q && (p.compareDocumentPosition(q) & Node.DOCUMENT_POSITION_FOLLOWING));
  }, [a, b]);

  for (const [ancho, alto] of [[390, 844], [1280, 900]]) {
    // Día 1 → «Seguir con el día 2», con el foco en el botón, y lleva a ese día; «Corregir otro día» sigue
    await bloque(`día 1 a ${ancho}`, async () => {
      const { c, page, errores } = await nuevo(ancho, alto);
      await page.goto(BASE + `asistencia.html?folio=${G3}&dia=1`);
      await guarda(page);
      const boton = page.locator('[data-hecho]:not(.pasos-btn) .aviso a.btn.btn-primario');
      comprueba(await boton.count() === 1 && /^Seguir con el día 2\b/.test((await boton.textContent()).trim()) && /guardada/.test(await texto(page, '[data-hecho]:not(.pasos-btn)')),
        t(`${ancho}: al guardar el día 1, el aviso de éxito trae un solo botón principal, «Seguir con el día 2» («${(await texto(page, '[data-hecho]:not(.pasos-btn)')).slice(0, 140)}»)`));
      comprueba(/^Seguir con el día 2\b/.test(await enFoco(page)), t(`${ancho}: el foco va al botón «Seguir con el día 2» («${await enFoco(page)}»)`));
      comprueba(await page.locator('[data-otro-dia]:not([hidden]) summary', { hasText: 'Corregir otro día' }).count() === 1, t(`${ancho}: «Corregir otro día» se mantiene`));
      await revisaAxe(page, `${ancho}: aviso del día 1 guardado`);
      await Promise.all([page.waitForNavigation(), boton.click()]);
      await page.waitForSelector('.asistencia-fila');
      comprueba(/\bdía 2 de 5\b/i.test(await texto(page, '[data-titulo-dia]')) && /[?&]dia=2\b/.test(page.url()), t(`${ancho}: «Seguir con el día 2» lleva a la lista del día 2 («${await texto(page, '[data-titulo-dia]')}»)`));
      sinErr(errores, `${ancho}: día 1 → día 2`);
      await c.close();
    });

    // Día 4 → «Ir al día 5: pase de lista en el salón de cómputo» → «Aplicación de examen», con el pase de lista primero;
    // pasar lista cuenta como la asistencia del día 5 en «Asistencia» y en la ficha del grupo
    await bloque(`día 4 a ${ancho}`, async () => {
      const { c, page, errores } = await nuevo(ancho, alto);
      await page.goto(BASE + `asistencia.html?folio=${G3}&dia=4`);
      await guarda(page);
      const boton = page.locator('[data-hecho]:not(.pasos-btn) .aviso a.btn.btn-primario');
      comprueba(await boton.count() === 1 && (await boton.textContent()).trim() === 'Ir al día 5: pase de lista en el salón de cómputo' && /aplicar\.html\?folio=APD-G-2026-003$/.test(await boton.getAttribute('href')),
        t(`${ancho}: al guardar el día 4, el botón principal es «Ir al día 5: pase de lista en el salón de cómputo» y lleva a «Aplicación de examen»`));
      comprueba(await enFoco(page) === 'Ir al día 5: pase de lista en el salón de cómputo', t(`${ancho}: el foco va a «Ir al día 5…» («${await enFoco(page)}»)`));
      await revisaAxe(page, `${ancho}: aviso del día 4 guardado`);
      await Promise.all([page.waitForNavigation(), boton.click()]);
      await page.waitForSelector('[data-con-grupo]:not([hidden]) [data-filas] tr');
      const primero = await page.evaluate(() => { const h = document.querySelector('[data-con-grupo] h3'); return h ? h.textContent.replace(/\s+/g, ' ').trim() : ''; });
      comprueba(primero === 'Día 5 de 5 · Pase de lista en el salón de cómputo', t(`${ancho}: en «Aplicación de examen», el primer paso es «Día 5 de 5 · Pase de lista en el salón de cómputo» («${primero}»)`));
      const lista = await texto(page, '[data-lista-texto]');
      comprueba(/asistencia del día 5/.test(lista) && /Repaso de conocimientos y examen final/.test(lista), t(`${ancho}: el pase de lista dice que es la asistencia del día 5, el de repaso y examen final («${lista.slice(0, 160)}»)`));
      // Acomodo de escritorio (25/10/2026): desde 1024 px «Imprimir los códigos» va en la franja del pase de lista, arriba
      comprueba(await ordenAntes(page, '#t-pase-lista', '[data-tabla]') && await ordenAntes(page, '[data-tabla]', '#t-el-examen')
        && (ancho >= 1024 ? Boolean(await page.$('[data-franja-accion] [data-imprimir]')) : await ordenAntes(page, '#t-el-examen', '[data-imprimir]')),
        t(`${ancho}: primero el pase de lista (con su lista), después el examen (códigos y pantalla del examen; en computadora, «Imprimir los códigos» en la franja del pase de lista)`));
      await revisaAxe(page, `${ancho}: «Aplicación de examen»`);
      // Pasar lista: una presente y otra que no llegó
      const ins = await page.$$eval('[data-filas] [data-accion="presente"]', (l) => l.map((b) => b.dataset.ins));
      const nombreDe = (id) => page.textContent(`[data-filas] tr[data-ins="${id}"] .examen-nombre`);
      const [si, no] = [ins[0], ins[1]];
      const [nombreSi, nombreNo] = [await nombreDe(si), await nombreDe(no)];
      await page.click(`[data-filas] [data-accion="presente"][data-ins="${si}"]`);
      await page.waitForSelector(`[data-filas] tr[data-ins="${si}"] .examen-codigo`);
      await page.click(`[data-filas] [data-accion="ausente"][data-ins="${no}"]`);
      await page.waitForFunction((id) => /No llegó al examen/.test(document.querySelector(`[data-filas] tr[data-ins="${id}"]`).textContent), no);
      // En «Asistencia»: el día 5 cuenta con el pase de lista
      await page.goto(BASE + `asistencia.html?folio=${G3}`);
      await page.waitForSelector('.asistencia-fila');
      const ult = await texto(page, '[data-ultimo-dia]');
      comprueba(await page.isVisible('[data-ultimo-dia]') && /Día 5/.test(ult) && /1 presente/.test(ult) && /1 no llegó/.test(ult) && /asistencia/.test(ult),
        t(`${ancho}: en «Asistencia», el pase de lista cuenta como la asistencia del día 5 («${ult}»)`));
      // En la ficha del grupo: la columna del último día
      await page.goto(BASE + `grupo.html?folio=${G3}`);
      await page.waitForSelector('[data-conc-filas] tr', { state: 'attached' });
      // Acomodo de escritorio (25/10/2026): en computadora «Asistencia por día» es una pestaña; se abre para verla
      if (await page.locator('#pt-asistencia').count()) await page.click('#pt-asistencia');
      await page.waitForSelector('[data-conc-filas] tr');
      const celda = (nombre) => page.evaluate((n) => {
        const tr = [...document.querySelectorAll('[data-conc-filas] tr')].find((r) => r.cells[0].textContent.trim() === n.trim());
        return tr ? tr.cells[5].textContent.trim() : '';
      }, nombre);
      const [cSi, cNo] = [await celda(nombreSi), await celda(nombreNo)];
      comprueba(/Presente/.test(cSi) && /No llegó/.test(cNo), t(`${ancho}: en la ficha del grupo, el día 5 dice «Presente» y «No llegó» según el pase de lista («${cSi}» · «${cNo}»)`));
      sinErr(errores, `${ancho}: día 4 → aplicar`);
      await c.close();
    });
  }

  // Renovación (curso de un día): el único día es el del examen; «Asistencia» lleva directo a «Aplicar»
  for (const [ancho, alto] of [[390, 844], [1280, 900]]) {
    await bloque(`renovación a ${ancho}`, async () => {
      const { c, page, errores } = await nuevo(ancho, alto);
      await conRuta(page, (j) => { const g = j.grupo.find((x) => x.folio === G3); g.modalidad = 'renovacion'; g.dias_duracion = 1; g.dias_minimos_asistencia = 1; g.fecha_inicio = j.fecha_corte; });   // un grupo de renovación guarda 1 día (configuración, 13/12/2026)
      await page.goto(BASE + `asistencia.html?folio=${G3}`);
      await page.waitForSelector('[data-con-grupo]:not([hidden])');
      const boton = page.locator('[data-ir-aplicar] a.btn.btn-primario');
      comprueba(await boton.count() === 1 && /^Ir al pase de lista en el salón de cómputo/.test((await boton.textContent()).trim()) && /aplicar\.html\?folio=APD-G-2026-003$/.test(await boton.getAttribute('href'))
        && await page.locator('main .btn-primario:visible').count() === 1,
        t(`${ancho}: renovación: «Asistencia» trae un solo botón principal, «Ir al pase de lista en el salón de cómputo» («${await texto(page, '[data-con-grupo]')}»)`.slice(0, 400)));
      await revisaAxe(page, `${ancho}: renovación en «Asistencia»`);
      await Promise.all([page.waitForNavigation(), boton.click()]);
      await page.waitForSelector('[data-con-grupo]:not([hidden]) [data-filas] tr');
      const primero = await page.evaluate(() => document.querySelector('[data-con-grupo] h3').textContent.replace(/\s+/g, ' ').trim());
      comprueba(primero === 'Día 1 de 1 · Pase de lista en el salón de cómputo' && /asistencia del día del curso/.test(await texto(page, '[data-lista-texto]')),
        t(`${ancho}: renovación: en «Aplicar», primero el pase de lista del único día («${primero}» · «${await texto(page, '[data-lista-texto]')}»)`));
      sinErr(errores, `${ancho}: renovación`);
      await c.close();
    });
  }

  // Fuera de la prueba (sin fecha simulada; el reloj del navegador en el miércoles 9/12/2026): el día siguiente que no ha
  // llegado dice cuándo se captura, sin botón; «Aplicar» otro día dice que hoy no hay que pasar lista
  await bloque('fuera de la prueba', async () => {
    const { c, page, errores } = await nuevo(390, 844);
    await c.clock.setFixedTime(new Date('2026-12-09T17:00:00Z'));
    await conRuta(page, (j) => { delete j.fecha_corte; });
    await page.goto(BASE + `asistencia.html?folio=${G3}`);
    await guarda(page);
    const hecho = await texto(page, '[data-hecho]:not(.pasos-btn)');
    comprueba(/El día 4 se captura el jueves 10 de diciembre de 2026/.test(hecho) && await page.locator('[data-hecho]:not(.pasos-btn) a.btn, [data-hecho]:not(.pasos-btn) button').count() === 0,
      t(`fuera de la prueba: al guardar el día 3, el aviso dice «El día 4 se captura el jueves 10 de diciembre de 2026», sin botón («${hecho.slice(0, 160)}»)`));
    await page.goto(BASE + `aplicar.html?folio=${G3}`);
    await page.waitForSelector('[data-con-grupo]:not([hidden])');
    const lista = await texto(page, '[data-lista-texto]');
    comprueba(/^Hoy no hay que pasar lista/.test(lista) && /viernes 11 de diciembre de 2026/.test(lista), t(`fuera de la prueba: «Aplicar» antes del día 5 dice que hoy no hay que pasar lista («${lista}»)`));
    sinErr(errores, 'fuera de la prueba');
    await c.close();
  });
}
/* ── Recorrido del trámite paso a paso (decisión de Liber del 12/12/2026; SOLO=recorrido) ──
   Desde el menú de pruebas, una misma persona recorre los 15 pasos: cuenta, solicitud, revisión documental, «Mis
   trámites», cotejo, factura (Facturación, bloque 3 de facturación), «Mis trámites», grupo, confirmación con instructor, «Mis trámites», asistencia, pase de lista,
   examen, credencial (entrega simulada, P203) y verificación pública. En cada paso: la barra dice el papel; al cambiar
   de papel, el aviso «Ahora eres»; «Siguiente paso» sólo aparece cuando el paso se cumplió; «Hacerlo por mí» lo cumple.
   Al final la acreditación aparece vigente en «Verificar». Sin errores en consola, sin desborde, en teléfono y escritorio. */
async function recorridoTramite(navegador, ancho, alto) {
  const t = (m) => `[recorrido ${ancho}] ${m}`;
  const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto } });
  const pg = await c.newPage();
  const errores = [];
  pg.on('pageerror', (e) => errores.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
  pg.on('dialog', (d) => d.dismiss().catch(() => {}));
  const PAPELES = ['Persona solicitante', 'Persona solicitante', 'Revisión documental', 'Persona solicitante', 'Cotejo documental', 'Facturación', 'Persona solicitante', 'Grupos',
    'Capacitación', 'Persona solicitante', 'Persona instructora', 'Persona instructora', 'Persona solicitante, en el salón de cómputo', 'Persona solicitante', 'Público'];
  try {
    await pg.goto(BASE + 'index.html');
    await pg.click('.menu-pruebas-boton');
    await pg.click('dialog.menu-pruebas [data-tarea="recorrido"]');
    await pg.click('dialog.menu-pruebas [data-curso="poda-nueva"]');
    await pg.waitForURL(/cuenta\.html/);
    await pg.waitForSelector('.recorrido-cambio[open]');
    comprueba(/Ahora eres/.test(await pg.textContent('.recorrido-cambio')), t('al empezar, el aviso «Ahora eres» dice el papel'));
    await pg.click('.recorrido-cambio >> text=Continuar');
    const papeles = [];
    for (let n = 1; n <= 15; n++) {
      await pg.waitForSelector(`[data-recorrido="${n}"]`, { timeout: 15000 });
      if (await pg.isVisible('.recorrido-cambio[open]')) await pg.click('.recorrido-cambio >> text=Continuar');
      const barra = ((await pg.textContent('.recorrido')) || '').replace(/\s+/g, ' ');
      papeles.push((barra.match(/Eres: (.+?) ·/) || [])[1]?.trim());
      if (!(await pg.isVisible('.recorrido-hecho'))) {
        comprueba(await pg.locator('.recorrido >> text=/Siguiente paso/').count() === 0, t(`paso ${n}: sin «Siguiente paso» antes de cumplirlo`));
        if (n === 11 || n === 14) comprueba(await pg.locator('.recorrido .recorrido-simulado').count() === 1, t(`paso ${n}: dice qué se simula («${((await pg.textContent('.recorrido .recorrido-simulado').catch(() => '')) || '').slice(0, 80)}»)`));
        const haz = pg.locator('.recorrido >> text=Hacerlo por mí');
        if (await haz.count()) await haz.click();
      }
      await pg.waitForSelector('.recorrido-hecho', { timeout: 40000 });
      let desborde = await pg.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      let culpable = '';
      if (desborde) {
        // Dice qué se sale y si fue pasajero (la CI es más lenta que una máquina local)
        culpable = await pg.evaluate(() => {
          const d = document.documentElement;
          const nombre = (e) => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}.${[...e.classList].join('.')}`;
          const mas = [...document.querySelectorAll('body *')]
            .map((e) => [e, Math.max(e.getBoundingClientRect().right, e.getBoundingClientRect().left + e.scrollWidth)])
            .sort((a, b) => b[1] - a[1]).slice(0, 4)
            .map(([e, r]) => `${nombre(e)} ${Math.round(r)}px ${getComputedStyle(e).position} «${(e.textContent || '').trim().slice(0, 30)}»`);
          // Las hojas que se salen (sin hijos que también se salgan), sin lo que es sólo para el lector
          const W = window.innerWidth + 1;
          const sale = (e) => e.getBoundingClientRect().right > W && e.checkVisibility() && !e.closest('.solo-lector');
          const hojas = [...document.querySelectorAll('body *')].filter((e) => sale(e) && ![...e.children].some(sale)).slice(0, 5)
            .map((e) => `${nombre(e)} ${Math.round(e.getBoundingClientRect().left)}–${Math.round(e.getBoundingClientRect().right)} ${getComputedStyle(e).position} ${getComputedStyle(e).whiteSpace} «${(e.textContent || '').trim().slice(0, 40)}»`);
          return `scrollWidth ${d.scrollWidth}, innerWidth ${window.innerWidth}, clientWidth ${d.clientWidth}, body ${document.body.scrollWidth}; hojas: ${hojas.join(' | ') || 'ninguna'}; ${mas.join(' | ')}`;
        });
        await pg.waitForTimeout(800);
        desborde = await pg.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
        if (!desborde) console.log(`AVISO ${t(`paso ${n}: desborde pasajero (${culpable})`)}`);
      }
      comprueba(!desborde, t(`paso ${n}: cumplido, sin desborde${desborde ? ` (se sale: ${culpable})` : ''}`));
      if (n < 15) await Promise.all([pg.waitForNavigation(), pg.locator('.recorrido .btn-primario').click()]);
    }
    comprueba(papeles.join('|') === PAPELES.join('|'), t(`la barra dice el papel de cada paso (${papeles.join(', ')})`));
    const verif = ((await pg.textContent('[data-verificacion]')) || '').replace(/\s+/g, ' ');
    comprueba(/Vigente hasta el/.test(verif) && /PD-2026-\d{4}/.test(verif) && /Terminaste el recorrido/.test(await pg.textContent('.recorrido')),
      t(`al final, la acreditación de la persona aparece vigente en «Verificar» y la barra dice que terminó («${verif.slice(0, 80)}»)`));
    // Auditoría 2026-12-12, B8-01: el curso simulado va de lunes a viernes y la acreditación se emite después del examen
    const fechas = await pg.evaluate(async () => {
      const d = await APD.cargar();
      const st = JSON.parse(localStorage.getItem('apd.recorrido'));
      const s = d.solicitud.find((x) => x.folio === st.folio);
      const ins = d.inscripcion.find((i) => i.solicitud_id === s.id && i.activa);
      const g = d.grupo.find((x) => x.id === ins.grupo_id);
      const c = APD.cursoDelGrupo(d, g);
      const dias = Array.from({ length: c.dias_duracion }, (_, i) => APD.sumaDias(g.fecha_inicio, i));
      const finde = dias.filter((x) => [0, 6].includes(new Date(`${x}T12:00:00Z`).getUTCDay()));
      const asistencia = d.asistencia.filter((a) => a.inscripcion_id === ins.id).map((a) => String(a.fecha_dia || a.capturada_en).slice(0, 10));
      const examen = d.examen.find((x) => x.inscripcion_id === ins.id);
      const a = d.acreditacion.find((x) => x.solicitud_id === s.id);
      return { dias, finde, asistencia, examen: examen && examen.presentado_en, emitida: a && a.emitida_en, entregada: a && a.entregada_en };
    });
    comprueba(fechas.finde.length === 0 && fechas.examen === fechas.dias[fechas.dias.length - 1],
      t(`B8-01: ningún día del curso cae en sábado o domingo y el examen es el último día (${fechas.dias.join(', ')}; examen ${fechas.examen})`));
    comprueba(fechas.emitida >= fechas.examen && fechas.entregada >= fechas.examen,
      t(`B8-01: la acreditación se emite y entrega después del examen (examen ${fechas.examen}, emitida ${fechas.emitida})`));
    await Promise.all([pg.waitForNavigation(), pg.click('.recorrido >> text=Terminar el recorrido')]);
    comprueba(await pg.locator('.recorrido').count() === 0 && await pg.evaluate(() => !localStorage.getItem('apd.recorrido')), t('«Terminar el recorrido» quita la barra'));
    comprueba(errores.length === 0, t(`sin errores en consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
  } finally {
    await c.close();
  }
}
/* ── Recorrido con los cuatro cursos (decisión de Liber del 13/12/2026; SOLO=recorrido o SOLO=cuatro) ──
   El menú ofrece los cuatro cursos. Poda y derribo nueva es el recorrido de siempre (recorridoTramite). Los otros tres usan
   una persona ficticia que ya cumple: desde «Entra a tu cuenta» o desde el paso de su trámite. En cada uno, hasta la
   verificación: cada pantalla con contexto nombra el curso del recorrido (auditoría C7), «Grupos» sólo ofrece ese curso,
   el mínimo del grupo se baja sólo si hace falta y lo dice, y la acreditación sale del tipo del curso. */
async function recorridoCuatroCursos(navegador, ancho, alto, cursos) {
  const t = (m) => `[recorrido cuatro cursos ${ancho}] ${m}`;
  for (const curso of cursos) {
    const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto } });
    const pg = await c.newPage();
    const errores = [];
    pg.on('pageerror', (e) => errores.push(e.message));
    pg.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    pg.on('dialog', (d) => d.dismiss().catch(() => {}));
    try {
      await pg.goto(BASE + 'index.html');
      await pg.click('.menu-pruebas-boton');
      await pg.click('dialog.menu-pruebas [data-tarea="recorrido"]');
      const ops = await pg.$$eval('dialog.menu-pruebas [data-curso]', (bs) => bs.map((b) => b.dataset.curso));
      comprueba(ops.join() === 'poda-nueva,poda-renovacion,dictaminador-nueva,dictaminador-renovacion', t(`el menú ofrece los cuatro cursos (${ops.join(', ')})`));
      const nombre = await pg.evaluate((k) => APD.cursoLargo(...k.split('-')), curso);
      const tipo = curso.split('-')[0];
      await Promise.all([pg.waitForNavigation(), pg.click(`dialog.menu-pruebas [data-curso="${curso}"]`)]);
      await pg.waitForSelector('.recorrido-cambio[open]');
      comprueba(((await pg.textContent('.recorrido-cambio')) || '').includes(`Curso: ${nombre}`), t(`${curso}: el aviso al empezar dice el curso`));
      await pg.click('.recorrido-cambio >> text=Continuar');
      const desde = Number(await pg.getAttribute('[data-recorrido]', 'data-recorrido'));
      if (desde > 1) comprueba(await pg.locator('.recorrido >> text=Volver al paso anterior').count() === 0, t(`${curso}: empieza en el paso ${desde} y no ofrece volver antes de él`));
      let minimo = null;
      for (let n = desde; n <= 15; n++) {
        await pg.waitForSelector(`[data-recorrido="${n}"]`, { timeout: 20000 });
        if (await pg.isVisible('.recorrido-cambio[open]')) await pg.click('.recorrido-cambio >> text=Continuar');
        // Lo que la pantalla dice del curso (C7): la revisión, el cotejo y la ficha del grupo nombran el curso del recorrido
        // (15 pasos desde el bloque 3 de facturación: el 6 es Facturación, así que «Grupos» es el 8 y la ficha del grupo, el 9)
        if ([3, 5, 9].includes(n)) {
          await pg.waitForFunction((x) => (document.querySelector('main') || document.body).textContent.includes(x), nombre.replace(' · nueva', ''), { timeout: 15000 }).catch(() => {});
          const txt = ((await pg.textContent('main')) || '').replace(/\s+/g, ' ');
          comprueba(txt.includes(nombre.replace(' · nueva', '')), t(`${curso}, paso ${n}: la pantalla nombra «${nombre}»`));
        }
        if (n === 8) {
          const v = await pg.evaluate(() => [...document.querySelectorAll('input[name="curso"]')].filter((r) => !r.closest('label').hidden).map((r) => r.value));
          comprueba(v.join() === curso, t(`${curso}, paso 8: «Grupos» sólo ofrece ese curso (${v.join(', ')})`));
        }
        if (n === 9) minimo = await pg.locator('.recorrido .recorrido-simulado').textContent().catch(() => null);
        if (!(await pg.isVisible('.recorrido-hecho'))) {
          const haz = pg.locator('.recorrido >> text=Hacerlo por mí');
          if (await haz.count()) await haz.click();
        }
        await pg.waitForSelector('.recorrido-hecho', { timeout: 45000 });
        if (n < 15) await Promise.all([pg.waitForNavigation(), pg.locator('.recorrido .btn-primario').click()]);
      }
      const verif = ((await pg.textContent('[data-verificacion]')) || '').replace(/\s+/g, ' ');
      const fin = ((await pg.textContent('.recorrido')) || '').replace(/\s+/g, ' ');
      comprueba(/Vigente hasta el/.test(verif) && new RegExp(tipo === 'poda' ? 'PD-2026-\\d{4}' : 'DT-2026-\\d{4}').test(verif) && fin.includes(nombre.toLocaleLowerCase('es-MX')),
        t(`${curso}: termina con su acreditación ${tipo === 'poda' ? 'PD' : 'DT'} vigente y la barra nombra el curso («${verif.slice(0, 70)}»)`));
      const g = await pg.evaluate(async () => {
        const d = await APD.cargar(); const st = JSON.parse(localStorage.getItem('apd.recorrido'));
        const gr = d.grupo.find((x) => x.folio === st.grupo);
        const s = d.solicitud.find((x) => x.folio === st.folio);
        return { curso: `${gr.tipo_acreditacion}-${gr.modalidad}`, minimo: gr.cupo_minimo, n: d.inscripcion.filter((i) => i.grupo_id === gr.id).length, sol: `${s.tipo_acreditacion}-${s.modalidad}` };
      });
      comprueba(g.curso === curso && g.sol === curso, t(`${curso}: el grupo y la solicitud son de ese curso (${g.curso}, ${g.sol})`));
      comprueba(g.minimo >= 5 ? !minimo || !/Bajar el mínimo/.test(minimo) : /Bajar el mínimo de este grupo/.test(minimo || ''),
        t(`${curso}: el mínimo del grupo sólo se baja si faltaba gente, y se dice (mínimo ${g.minimo}, ${g.n} inscritas)`));
      comprueba(errores.length === 0, t(`${curso}: sin errores en consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
    } finally {
      await c.close();
    }
  }
}
/* ── Buscador de «Facturación» (Liber, 13/12/2026: con mucho volumen, encontrar a una persona por nombre, CURP o folio) ──
   Filtra «Por facturar» y «Facturadas» (ésta, entre todas las facturas, no sólo las últimas 20); la búsqueda no va en
   la dirección; la cuenta se anuncia al dejar de escribir. A 390 y 1280 px, con axe. SOLO=facturacion */
/* ── Factura a su nombre pedida en la cita (Liber, 20/12/2026; SOLO=factura-cita) ──
   En línea pidió factura a público en general y en su cita de cotejo documental trae su constancia de situación fiscal: en
   «Pago» el personal marca el cambio y carga la constancia; Facturación la ve a su nombre. Quien ya la pidió a su nombre no
   ve la casilla. */
async function facturaEnCita(navegador) {
  const axe = process.env.AXE ? readFileSync(process.env.AXE, 'utf8') : null;
  const datos = JSON.parse(readFileSync(join(raiz, 'sitio/datos/ficticios.json'), 'utf8'));
  const sPublico = datos.solicitud.find((s) => s.estado === 'validada_en_linea' && s.factura_con_datos === false && !s.factura_id);
  const sNombre = datos.solicitud.find((s) => s.estado === 'validada_en_linea' && s.factura_con_datos === true);
  for (const [ancho, alto] of [[390, 844], [1280, 900]]) {
    const t = (m) => `[factura a su nombre en la cita ${ancho}] ${m}`;
    const movil = ancho < 600;
    const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil });
    const page = await c.newPage();
    const errores = [];
    page.on('pageerror', (e) => errores.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    try {
      await abreCotejo(page, sNombre.folio);
      await cotejoHastaPago(page, 'si');
      comprueba(!(await page.isVisible('[data-campo="factura_a_su_nombre"]')), t('quien ya pidió factura a su nombre no ve la casilla'));
      await abreCotejo(page, sPublico.folio);
      await cotejoHastaPago(page, 'si');
      comprueba(await page.isVisible('[data-campo="factura_a_su_nombre"]') && !(await page.isVisible('[data-campo="doc_constancia_situacion_fiscal"]')),
        t('quien pidió público en general ve en «Pago» la casilla, sin pedir todavía la constancia'));
      await marcar(page, 'input[name="factura_a_su_nombre"]');
      comprueba(await page.isVisible('[data-campo="doc_constancia_situacion_fiscal"]'), t('al marcarla aparece la carga de la constancia'));
      await sinDesborde(page, t('paso «Pago» con la constancia'));
      if (axe) {
        await page.evaluate(axe);
        const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((x) => `${x.id} (${x.nodes.length})`));
        comprueba(!v.length, t(`axe sin violaciones${v.length ? ': ' + v.join(', ') : ''}`));
      }
      await captura(page, `factura-en-cita-${ancho}`);
      // Sin la constancia no se registra
      await pulsaEnviar(page);
      await page.waitForTimeout(800);
      comprueba(await page.isHidden('[data-hecho]:not(.pasos-btn)') && await page.isVisible('#formulario'), t('marcada sin la constancia, el cotejo no se registra'));
      await alPaso(page, 'Pago');
      await page.setInputFiles('[data-campo="doc_constancia_situacion_fiscal"] [data-archivos] > input[type="file"]', PDF);
      await page.waitForSelector('[data-campo="doc_constancia_situacion_fiscal"] .lista-arch li[data-estado="listo"]');
      await alPaso(page, 'Resultado');
      comprueba(/Factura\s*A su nombre, con su constancia/.test(await page.textContent('[data-resumen-lista]')), t('el resumen dice «Factura: a su nombre, con su constancia»'));
      await pulsaEnviar(page);
      await page.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
      comprueba(/a su nombre/.test(await page.textContent('[data-hecho]:not(.pasos-btn)')), t('el resultado dice que Facturación la emite a su nombre'));
      await page.goto(BASE + 'facturacion.html');
      await page.waitForSelector(`[data-filas] tr[data-folio="${sPublico.folio}"]`);
      comprueba(/con su constancia, la pidió en la cita/.test(await page.textContent(`[data-filas] tr[data-folio="${sPublico.folio}"]`)), t('en «Facturación» sale a su nombre, «la pidió en la cita»'));
      comprueba(errores.length === 0, t(`sin errores en la consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
    } finally {
      await c.close();
    }
  }
}

/* ── La factura cargada, en «Documentos» (Liber, 21/12/2026: «si carga un PDF de factura real, ahí debería de salir»;
   SOLO=factura-real) ──
   Facturación carga el PDF y el XML; en «Documentos» de la solicitud la persona ve «Factura de la cuota», sin «(muestra)»,
   con las hojas de ese PDF y botones que descargan el PDF y el XML tal cual (el XML: Liber, 22/12/2026). Una factura de
   los ficticios, sin PDF ni XML, sigue como muestra. */
async function facturaEnDocumentos(navegador) {
  const axe = process.env.AXE ? readFileSync(process.env.AXE, 'utf8') : null;
  const datos = JSON.parse(readFileSync(join(raiz, 'sitio/datos/ficticios.json'), 'utf8'));
  const porFacturar = datos.solicitud.filter((s) => s.estado === 'lista_para_curso' && !s.factura_id);
  const ficticia = datos.solicitud.find((s) => s.factura_id);
  for (const [i, [ancho, alto]] of [[390, 844], [1280, 900]].entries()) {
    const t = (m) => `[factura en «Documentos» ${ancho}] ${m}`;
    const movil = ancho < 600;
    const s = porFacturar[i];
    const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil, acceptDownloads: true });
    const page = await c.newPage();
    const errores = [];
    page.on('pageerror', (e) => errores.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    try {
      await page.goto(BASE + `factura.html?folio=${s.folio}`);
      await page.waitForSelector('#factura:not([hidden])');
      await page.setInputFiles('[data-campo="factura_pago"] [data-archivos] > input[type="file"]', PDF_UNA_HOJA);
      await page.waitForSelector('[data-campo="factura_pago"] .lista-arch li[data-estado="listo"]');
      const xml = xmlFactura();
      await page.setInputFiles('[data-campo="factura_xml"] [data-archivos] > input[type="file"]', xml);
      await page.waitForSelector('[data-campo="factura_xml"] .lista-arch li[data-estado="listo"]');
      await page.click('#factura [data-accion="enviar"]');
      await page.waitForSelector('#factura[hidden]', { state: 'attached', timeout: 8000 });
      // La persona, con su sesión
      await page.evaluate((x) => localStorage.setItem('apd.sesion', JSON.stringify({ id: x })), s.solicitante_id);
      await page.goto(BASE + `documento.html?folio=${s.folio}`);
      await page.waitForSelector('[data-indice]:not([hidden])');
      const lista = await page.$$eval('.doc-indice-enlace', (l) => l.map((x) => x.textContent.trim()));
      comprueba(lista.includes('Factura de la cuota') && !lista.some((x) => /muestra/i.test(x)), t(`la lista dice «Factura de la cuota», sin «(muestra)» (${lista.join(' | ')})`));
      await page.goto(BASE + `documento.html?doc=factura&folio=${s.folio}`);
      await page.waitForSelector('img.doc-factura-hoja', { timeout: 15000 }).catch(() => null);
      comprueba(await page.$$eval('img.doc-factura-hoja', (l) => l.length === 1 && l.every((x) => x.complete && x.naturalWidth > 0)), t('muestra la hoja del PDF que cargó Facturación'));
      comprueba(!(await page.$('.doc-hoja.doc-muestra')) && !(await page.isVisible('[data-imprimir]')), t('sin la hoja de muestra ni «Imprimir»'));
      const [bajada] = await Promise.all([page.waitForEvent('download'), page.click('[data-descargar-factura]')]);
      comprueba(/^FACTURA_.+\.pdf$/.test(bajada.suggestedFilename()) && readFileSync(await bajada.path()).equals(PDF_UNA_HOJA.buffer), t(`«Descargar la factura (PDF)» baja ese mismo PDF (${bajada.suggestedFilename()})`));
      // El XML, tal como lo cargó Facturación (Liber, 22/12/2026)
      const [bajadaXml] = await Promise.all([page.waitForEvent('download'), page.click('[data-descargar-xml]')]);
      comprueba(/^FACTURA_.+\.xml$/.test(bajadaXml.suggestedFilename()) && readFileSync(await bajadaXml.path()).equals(xml.buffer), t(`«Descargar el XML» baja ese mismo XML (${bajadaXml.suggestedFilename()})`));
      await sinDesborde(page, t('factura'));
      if (axe) {
        await page.evaluate(axe);
        const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((x) => `${x.id} (${x.nodes.length})`));
        comprueba(!v.length, t(`axe sin violaciones${v.length ? ': ' + v.join(', ') : ''}`));
      }
      await captura(page, `factura-en-documentos-${ancho}`);
      // Una factura de los ficticios no tiene PDF: sigue como muestra
      await page.goto(BASE + `documento.html?folio=${ficticia.folio}&perfil=revision_cotejo`);
      await page.waitForSelector('[data-indice]:not([hidden])');
      comprueba((await page.$$eval('.doc-indice-enlace', (l) => l.map((x) => x.textContent.trim()))).includes('Factura de la cuota (muestra)'), t('una factura sin PDF (ficticios) sigue como «(muestra)»'));
      await page.goto(BASE + `documento.html?doc=factura&folio=${ficticia.folio}&perfil=revision_cotejo`);
      await page.waitForSelector('[data-documento]:not([hidden])');
      comprueba(!(await page.$('[data-descargar-xml]')), t('sin XML guardado (ficticios), no ofrece «Descargar el XML»'));
      comprueba(errores.length === 0, t(`sin errores en la consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
    } finally {
      await c.close();
    }
  }
}

/* ── «Corregir un dato» (D1-D3 de Liber del 20/12/2026; maqueta aprobada el 21/12/2026, bloque 2; SOLO=corregir-dato) ──
   En la ficha de la persona, el personal de atención de trámites corrige el nombre o la CURP con dónde lo pidió y motivo;
   queda en «Datos corregidos» y sale el correo C8. Una CURP de otra cuenta no se guarda. La Dirección no ve el botón. Desde
   la cita de cotejo documental, «¿Es la persona?» lleva al formulario y regresa a la cita. */
async function corregirDato(navegador) {
  const axe = process.env.AXE ? readFileSync(process.env.AXE, 'utf8') : null;
  const datos = JSON.parse(readFileSync(join(raiz, 'sitio/datos/ficticios.json'), 'utf8'));
  const conCita = datos.solicitud.find((s) => s.estado === 'validada_en_linea' && !(datos.correccion || []).some((c) => c.solicitante_id === s.solicitante_id)
    && datos.cita.some((c) => c.solicitud_id === s.id && c.resultado === 'pendiente'));
  const p = datos.solicitante.find((x) => x.id === conCita.solicitante_id);
  const otra = datos.solicitante.find((x) => x.id !== p.id);
  const corregida = datos.correccion.find((c) => c.dato === 'nombre');
  for (const [ancho, alto] of [[390, 844], [1280, 900]]) {
    const t = (m) => `[corregir un dato ${ancho}] ${m}`;
    const movil = ancho < 600;
    const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil });
    const page = await c.newPage();
    const errores = [];
    page.on('pageerror', (e) => errores.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    try {
      // Lo que ya traen los ficticios: la corrección del nombre y la factura en la cita, en «Datos corregidos»
      await page.goto(BASE + `ventanilla.html?persona=${corregida.solicitante_id}`);
      await page.waitForSelector('[data-datos-corregidos]');
      const hist = await page.textContent('[data-datos-corregidos]');
      comprueba(/Nombre y apellidos: .*PRUEVA → .*PRUEBA/.test(hist) && /Factura: A público en general → A su nombre/.test(hist) && /Lo pidió en su cita/.test(hist),
        t('la ficha muestra «Datos corregidos» con el nombre y la factura cambiados en la cita'));
      // La Dirección consulta, pero no corrige
      await page.goto(BASE + `ventanilla.html?perfil=directivo&persona=${p.id}`);
      await page.waitForSelector('[data-ficha]:not([hidden])');
      comprueba(!(await page.$('[data-corregir-abrir]')), t('la Dirección no ve «Corregir un dato»'));
      await page.goto(BASE + `ventanilla.html?persona=${p.id}`);
      await page.waitForSelector('[data-corregir-abrir]');
      await page.click('[data-corregir-abrir]');
      await page.waitForSelector('[data-corregir]:not([hidden])');
      comprueba(await page.isHidden('[data-ficha]') && await page.inputValue('#c-primer') === p.primer_apellido, t('el formulario sustituye la ficha y trae el nombre de hoy'));
      // Una CURP de otra cuenta no se guarda
      await page.check('input[name="dato"][value="curp"]', { force: true });
      await page.fill('#c-curp', otra.curp);
      await page.check('input[name="pedida_en"][value="soporte"]', { force: true });
      await page.fill('#c-motivo', 'Escribió mal su CURP al crear la cuenta.');
      await page.click('#corregir-dato [data-accion="enviar"]');
      await page.waitForFunction(() => /Otra cuenta ya tiene esa CURP/.test(document.querySelector('[data-corregir]').textContent), null, { timeout: 4000 }).catch(() => {});
      comprueba(/Otra cuenta ya tiene esa CURP/.test(await page.textContent('[data-corregir]')) && await page.isHidden('[data-corregido]'), t('una CURP de otra cuenta no se guarda'));
      // El nombre, con motivo corto, no; con motivo, sí
      await page.check('input[name="dato"][value="nombre"]', { force: true });
      await page.fill('#c-primer', `${p.primer_apellido}S`);
      await page.fill('#c-motivo', 'Corto');
      await page.click('#corregir-dato [data-accion="enviar"]');
      await page.waitForTimeout(400);
      comprueba(await page.isHidden('[data-corregido]'), t('con un motivo de menos de 10 caracteres no se corrige'));
      await page.fill('#c-motivo', 'En su identificación el primer apellido termina en S.');
      comprueba(new RegExp(`${p.primer_apellido}S`).test(await page.textContent('[data-asi-queda]')), t('«Así queda» muestra el nombre corregido'));
      await sinDesborde(page, t('formulario'));
      if (axe) {
        await page.evaluate(axe);
        const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((x) => `${x.id} (${x.nodes.length})`));
        comprueba(!v.length, t(`axe sin violaciones${v.length ? ': ' + v.join(', ') : ''}`));
      }
      await captura(page, `corregir-dato-${ancho}`);
      await page.click('#corregir-dato [data-accion="enviar"]');
      await page.waitForSelector('[data-corregido]:not([hidden])');
      comprueba(/Se corrigió el primer apellido/.test(await page.textContent('[data-corregido-titulo]')) && await page.isVisible('[data-corregido] [data-correo="C8"]'),
        t('el resultado dice qué se corrigió y sale el correo C8'));
      await page.click('[data-corregido-volver]');
      await page.waitForSelector('[data-ficha]:not([hidden]) [data-datos-corregidos]');
      comprueba(new RegExp(`${p.primer_apellido}S`).test(await page.textContent('[data-ficha-nombre]')) && /Lo pidió por soporte/.test(await page.textContent('[data-datos-corregidos]')),
        t('la ficha queda con el nombre nuevo y la corrección en «Datos corregidos»'));
      // Desde la cita: el atajo de «¿Es la persona?»
      await abreCotejo(page, conCita.folio);
      comprueba(await page.isVisible('[data-atajo-corregir]'), t('«¿Es la persona?» ofrece «Corregir un dato»'));
      await page.click('[data-corregir-dato]');
      await page.waitForSelector('[data-corregir]:not([hidden])');
      comprueba(/Volver a la cita/.test(await page.textContent('[data-corregir-volver]')), t('desde la cita, el formulario abre directo y regresa a la cita'));
      await page.click('[data-corregir-volver]');
      await page.waitForURL(/cotejo\.html/);
      comprueba(errores.length === 0, t(`sin errores en la consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
    } finally {
      await c.close();
    }
  }
}

/* ── «Corregir un dato», bloque 3 (22/12/2026; P216): la adscripción y los estudios de una solicitud enviada, antes de su
   grupo. Con grupo, las opciones se ven sin poder elegirlas; en dictaminador ya validado, un estudio que ya no cumple avisa
   y no se guarda. SOLO=corregir-dato ── */
async function corregirSolicitud(navegador) {
  const datos = JSON.parse(readFileSync(join(raiz, 'sitio/datos/ficticios.json'), 'utf8'));
  const abiertas = (pid) => datos.solicitud.filter((s) => s.solicitante_id === pid && ['enviada', 'validada_en_linea', 'lista_para_curso'].includes(s.estado));
  // Poda en espera de grupo, independiente y con secundaria; dictaminador validado con licenciatura titulada; poda con grupo
  const espera = datos.solicitud.find((s) => s.estado === 'lista_para_curso' && s.tipo_acreditacion === 'poda' && s.adscripcion === 'independiente'
    && s.nivel_estudios === 'secundaria' && abiertas(s.solicitante_id).length === 1);
  const dict = datos.solicitud.find((s) => s.tipo_acreditacion === 'dictaminador' && s.modalidad === 'nueva' && s.estado === 'lista_para_curso'
    && s.estatus_estudios === 'titulado' && abiertas(s.solicitante_id).length === 1);
  const conGrupo = datos.solicitud.find((s) => s.estado === 'inscrita' && !abiertas(s.solicitante_id).length);
  for (const [ancho, alto] of [[390, 844], [1280, 900]]) {
    const t = (m) => `[corregir adscripción y estudios ${ancho}] ${m}`;
    const movil = ancho < 600;
    const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil });
    const page = await c.newPage();
    const errores = [];
    page.on('pageerror', (e) => errores.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    const abre = async (pid) => {
      await page.goto(BASE + `ventanilla.html?persona=${pid}&corregir=1`);
      await page.waitForSelector('[data-corregir]:not([hidden])');
    };
    try {
      await abre(espera.solicitante_id);
      comprueba(await page.isVisible('[data-opcion-solicitud="adscripcion"]') && await page.isVisible('[data-opcion-solicitud="estudios"]')
        && new RegExp(`Hoy: Independiente · solicitud ${espera.folio}`).test(await page.textContent('[data-hoy="adscripcion"]')),
        t('con una solicitud en espera de grupo se ofrecen la adscripción y los estudios, con lo que tiene hoy'));
      // Adscripción: de independiente a una alcaldía, con su aviso de gobierno
      await page.check('input[name="dato"][value="adscripcion"]', { force: true });
      await page.check('input[name="adscripcion"][value="alcaldia"]', { force: true });
      comprueba(await page.isVisible('#c-institucion') && /Alcaldía/.test(await page.textContent('[data-institucion-etiqueta]'))
        && /gafete o una constancia laboral/.test(await page.textContent('[data-corregir]')), t('al elegir alcaldía pide cuál y avisa que pida su gafete'));
      await page.fill('#c-institucion', 'Atlantida');
      await page.check('input[name="pedida_en"][value="cita"]', { force: true });
      await page.fill('#c-motivo', 'Trabaja en la alcaldía desde noviembre; trajo su gafete.');
      await page.click('#corregir-dato [data-accion="enviar"]');
      await page.waitForTimeout(400);
      comprueba(/16 alcaldías/.test(await page.textContent('[data-corregir]')) && await page.isHidden('[data-corregido]'), t('una alcaldía que no existe no se guarda'));
      await page.fill('#c-institucion', 'Tlalpan');
      comprueba(/Alcaldía: Tlalpan/.test(await page.textContent('[data-asi-queda]')), t('«Así queda» muestra la adscripción nueva'));
      await sinDesborde(page, t('formulario de adscripción'));
      await captura(page, `corregir-adscripcion-${ancho}`);
      await page.click('#corregir-dato [data-accion="enviar"]');
      await page.waitForSelector('[data-corregido]:not([hidden])');
      comprueba(/Se corrigió la adscripción/.test(await page.textContent('[data-corregido-titulo]'))
        && new RegExp(`en tu solicitud ${espera.folio}`).test(await page.textContent('[data-corregido] [data-correo="C8"]')), t('el resultado y el correo C8 dicen la solicitud'));
      await captura(page, `corregir-adscripcion-resultado-${ancho}`);
      // Estudios: de secundaria a preparatoria
      await abre(espera.solicitante_id);
      await page.check('input[name="dato"][value="estudios"]', { force: true });
      comprueba(await page.inputValue('#c-nivel') === 'secundaria' && await page.isHidden('[data-campo="anios_experiencia"]'), t('los estudios traen lo de hoy; en poda no pide experiencia'));
      await page.selectOption('#c-nivel', 'preparatoria');
      await page.check('input[name="pedida_en"][value="soporte"]', { force: true });
      await page.fill('#c-motivo', 'Su certificado de bachillerato lo dice; eligió mal el nivel.');
      await page.click('#corregir-dato [data-accion="enviar"]');
      await page.waitForSelector('[data-corregido]:not([hidden])');
      await page.click('[data-corregido-volver]');
      await page.waitForSelector('[data-ficha]:not([hidden]) [data-datos-corregidos]');
      const hist = await page.textContent('[data-datos-corregidos]');
      comprueba(/Estudios y experiencia: Secundaria → Preparatoria o bachillerato/.test(hist) && /Adscripción: Independiente → Alcaldía: Tlalpan/.test(hist),
        t('«Datos corregidos» guarda la adscripción y los estudios, antes y después'));
      // Dictaminador ya validado: con carta de pasante pide 5 años y no se guarda
      await abre(dict.solicitante_id);
      await page.check('input[name="dato"][value="estudios"]', { force: true });
      comprueba(await page.isVisible('[data-campo="estatus_estudios"]') && await page.isVisible('[data-campo="anios_experiencia"]'), t('en dictaminador nueva pide la situación y la experiencia'));
      await page.check('input[name="estatus_estudios"][value="concluido"]', { force: true });
      comprueba(await page.isVisible('[data-perfil-aviso]') && /otra revisión documental/.test(await page.textContent('[data-perfil-aviso]')), t('un estudio que ya no cumple avisa antes de guardar'));
      await captura(page, `corregir-estudios-dictaminador-${ancho}`);
      await page.check('input[name="pedida_en"][value="cita"]', { force: true });
      await page.fill('#c-motivo', 'Dice que todavía no se titula; trae su carta de pasante.');
      await page.click('#corregir-dato [data-accion="enviar"]');
      await page.waitForTimeout(500);
      comprueba(await page.isHidden('[data-corregido]'), t('en dictaminador validado, un perfil que ya no cumple no se guarda'));
      // Con grupo: se ve por qué no se puede
      await abre(conGrupo.solicitante_id);
      comprueba(await page.isDisabled('input[name="dato"][value="adscripcion"]') && /ya tiene grupo/.test(await page.textContent('[data-hoy="adscripcion"]')),
        t('con grupo, la adscripción se ve sin poder elegirla y dice por qué'));
      comprueba(errores.length === 0, t(`sin errores en la consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
    } finally {
      await c.close();
    }
  }
}

/* ── Excepciones del trámite (auditoría C8, decisiones D1-D4 de Liber del 20/12/2026; SOLO=excepciones) ──
   C8-A: la persona cancela en «Mis trámites» hasta antes de su cotejo documental, escribiendo CANCELAR; después ya no hay
   botón. El personal cancela en «Consulta de trámites» con causa, motivo y CANCELAR. Cada una deja el motivo, cierra la cita
   y muestra el correo S9. */
async function excepcionesC8(navegador) {
  const axe = process.env.AXE ? readFileSync(process.env.AXE, 'utf8') : null;
  const datos = JSON.parse(readFileSync(join(raiz, 'sitio/datos/ficticios.json'), 'utf8'));
  const enRevision = datos.solicitud.find((s) => s.estado === 'enviada');
  const conCita = datos.solicitud.find((s) => s.estado === 'validada_en_linea' && s.solicitante_id !== enRevision.solicitante_id);
  const trasCotejo = datos.solicitud.find((s) => s.estado === 'lista_para_curso' && !datos.solicitud.some((o) => o.solicitante_id === s.solicitante_id && o !== s && !['acreditada', 'cancelada', 'rechazada', 'concluida_sin_atender', 'no_acreditada', 'sin_derecho_examen'].includes(o.estado)));
  // C8-B: una cita por atender después del día de corte (otra persona) y una en pausa
  const citaDe = (s) => datos.cita.filter((x) => x.solicitud_id === s.id);
  const aReprogramar = datos.solicitud.find((s) => s.estado === 'validada_en_linea' && s !== conCita && s.solicitante_id !== conCita.solicitante_id && s.solicitante_id !== enRevision.solicitante_id
    && citaDe(s).length === 1 && citaDe(s)[0].resultado === 'pendiente' && citaDe(s)[0].programada_en.slice(0, 10) > datos.fecha_corte);
  const enPausa = datos.solicitud.find((s) => s.estado === 'validada_en_linea' && citaDe(s).some((x) => x.resultado === 'en_pausa'));
  // C8-C: cerradas dentro del plazo (al 09/12) y una fuera; una no acreditada con su examen del 05/12
  const porFolio = (f) => datos.solicitud.find((s) => s.folio === f);
  const rechazada = porFolio('APD-S-2026-00049');
  const porInasistencias = porFolio('APD-S-2026-00054');
  const fueraDePlazo = porFolio('APD-S-2026-00063');
  const noAcreditada = porFolio('APD-S-2026-00060');
  for (const [ancho, alto] of [[390, 844], [1280, 900]]) {
    const t = (m) => `[excepciones C8 ${ancho}] ${m}`;
    const movil = ancho < 600;
    const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil });
    const page = await c.newPage();
    const errores = [];
    page.on('pageerror', (e) => errores.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    const conAxe = async (que) => {
      if (!axe) return;
      await page.evaluate(axe);
      const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((x) => `${x.id} (${x.nodes.length})`));
      comprueba(!v.length, t(`${que}: axe sin violaciones${v.length ? ': ' + v.join(', ') : ''}`));
    };
    try {
      await page.goto(BASE + 'index.html');
      // La persona después de su cotejo documental: no hay botón, sólo el texto de a quién pedirlo
      await page.evaluate((id) => localStorage.setItem('apd.sesion', JSON.stringify({ id })), trasCotejo.solicitante_id);
      await page.goto(BASE + 'tramites.html');
      await page.waitForSelector(`[data-solicitudes] article[data-folio="${trasCotejo.folio}"]`);
      comprueba(!(await page.$(`[data-cancelar-solicitud="${trasCotejo.folio}"]`)) && /pídelo a la Secretaría/.test(await page.textContent(`article[data-folio="${trasCotejo.folio}"] .ficha-cancelar`)),
        t('después del cotejo documental la persona no tiene botón y se le dice que lo pida a la Secretaría'));
      // La persona en revisión documental: cancela escribiendo CANCELAR
      await page.evaluate((id) => localStorage.setItem('apd.sesion', JSON.stringify({ id })), enRevision.solicitante_id);
      await page.goto(BASE + 'tramites.html');
      await page.waitForSelector(`[data-cancelar-solicitud="${enRevision.folio}"]`);
      await page.click(`[data-cancelar-solicitud="${enRevision.folio}"]`);
      await page.waitForSelector('#dlg-cancelar-solicitud[open]');
      comprueba(await page.getAttribute('#cancelar-solicitud [data-accion="enviar"]', 'aria-disabled') === 'true', t('el botón queda marcado como no disponible hasta escribir CANCELAR'));
      await page.check('#cancelar-solicitud input[value="ya_no"]', { force: true });
      await page.fill('#cancelar-solicitud [name="confirmacion"]', 'CANCELA');
      await page.click('#cancelar-solicitud [data-accion="enviar"]', { force: true });
      await page.waitForTimeout(400);
      comprueba(await page.isVisible('#dlg-cancelar-solicitud[open]') && !(await page.$('[data-cancelada]')), t('con la palabra incompleta el botón no hace nada y no se cancela'));
      await page.fill('#cancelar-solicitud [name="confirmacion"]', 'cancelar');
      comprueba(await page.getAttribute('#cancelar-solicitud [data-accion="enviar"]', 'aria-disabled') === 'false', t('con la palabra (sin importar mayúsculas) el botón se activa'));
      await sinDesborde(page, t('diálogo de la persona'));
      await conAxe('diálogo de la persona');
      await captura(page, `c8-persona-cancela-${ancho}`);
      await page.click('#cancelar-solicitud [data-accion="enviar"]');
      await page.waitForSelector('[data-cancelada]');
      comprueba(/Cancelaste tu solicitud/.test(await page.textContent('[data-cancelada]')) && await page.isVisible('[data-correo="S9"]'), t('la persona ve que canceló y el correo S9'));
      comprueba(/Ya no la necesito/.test(await page.textContent(`[data-anteriores] article[data-folio="${enRevision.folio}"]`)), t('la solicitud pasa a «Solicitudes anteriores» con su motivo'));
      // El personal cancela la de la cita asignada, con causa y motivo
      await page.evaluate(() => localStorage.removeItem('apd.sesion'));
      await page.goto(BASE + `ventanilla.html?persona=${conCita.solicitante_id}`);
      await page.waitForSelector(`[data-cancelar-solicitud="${conCita.folio}"]`);
      await page.click(`[data-cancelar-solicitud="${conCita.folio}"]`);
      await page.waitForSelector('#dlg-cancelar-personal[open]');
      comprueba(/se cierra su cita del/.test(await page.textContent('[data-cancelar-consecuencias]')) && await page.isHidden('[data-ya-pago]'), t('el personal ve que se cierra la cita; antes del cotejo no sale «Ya pagó»'));
      await page.check('#cancelar-personal input[value="persona_pidio"]', { force: true });
      await page.fill('#motivo-cancelar', 'Corto');
      await page.fill('#cancelar-personal [name="confirmacion"]', 'CANCELAR');
      await page.click('#cancelar-personal [data-accion="enviar"]');
      await page.waitForTimeout(400);
      comprueba(await page.isVisible('#dlg-cancelar-personal[open]'), t('con un motivo de menos de 10 caracteres no se cancela'));
      await page.fill('#motivo-cancelar', 'Avisó por teléfono que ya no tomará el curso.');
      await sinDesborde(page, t('diálogo del personal'));
      await conAxe('diálogo del personal');
      await captura(page, `c8-personal-cancela-${ancho}`);
      await page.click('#cancelar-personal [data-accion="enviar"]');
      await page.waitForSelector('[data-excepcion-hecha]');
      comprueba(/La persona lo pidió: Avisó/.test(await page.textContent('[data-excepcion-hecha]')) && await page.isVisible('[data-ficha] [data-correo="S9"]'), t('el personal ve la cancelación con su causa y el correo S9'));
      await page.goto(BASE + 'citas.html');
      await page.waitForTimeout(800);
      comprueba(!(await page.$(`[data-folio="${conCita.folio}"] a[href*="cotejo"]`)), t('su cita ya no está por atender'));
      // Después del cotejo, el personal ve «Ya pagó»
      await page.goto(BASE + `ventanilla.html?persona=${trasCotejo.solicitante_id}`);
      await page.waitForSelector(`[data-cancelar-solicitud="${trasCotejo.folio}"]`);
      await page.click(`[data-cancelar-solicitud="${trasCotejo.folio}"]`);
      comprueba(await page.isVisible('[data-ya-pago]'), t('después del cotejo documental el personal ve «Ya pagó»'));
      await page.click('#dlg-cancelar-personal [data-cierra-dialogo]');
      // C8-B · Reprogramar la cita antes de su día, una vez, con motivo
      await page.goto(BASE + `ventanilla.html?persona=${enPausa.solicitante_id}`);
      await page.waitForSelector(`[data-excepciones="${enPausa.folio}"]`);
      comprueba(!(await page.$(`[data-reprogramar="${enPausa.folio}"]`)), t('una cita en pausa no se reprograma'));
      await page.goto(BASE + `ventanilla.html?persona=${aReprogramar.solicitante_id}`);
      await page.waitForSelector(`[data-reprogramar="${aReprogramar.folio}"]`);
      await page.click(`[data-reprogramar="${aReprogramar.folio}"]`);
      await page.waitForSelector('#dlg-reprogramar[open]');
      comprueba(/una sola vez/.test(await page.textContent('[data-reprogramar-ayuda]')) && await page.getAttribute('#reprogramar [data-accion="enviar"]', 'aria-disabled') !== 'true', t('el diálogo dice que se reprograma una sola vez y no pide palabra'));
      await page.fill('#reprogramar #cita_fecha', '19/12/2026');
      await page.check('#reprogramar input[name="cita_hora"][value="11:00"]', { force: true });
      await page.fill('#motivo-reprogramar', 'Tiene consulta médica ese día.');
      await page.click('#reprogramar [data-accion="enviar"]');
      await page.waitForTimeout(400);
      comprueba(await page.isVisible('#dlg-reprogramar[open]') && /lunes a viernes/.test(await page.textContent('#reprogramar [data-campo="cita_fecha"]')), t('un sábado no se acepta y se dice junto a la fecha'));
      await page.fill('#reprogramar #cita_fecha', '18/12/2026');
      await page.check('#reprogramar input[name="cita_hora"][value="11:00"]', { force: true });
      await page.fill('#motivo-reprogramar', 'Corto');
      await page.click('#reprogramar [data-accion="enviar"]');
      await page.waitForTimeout(400);
      comprueba(await page.isVisible('#dlg-reprogramar[open]'), t('con un motivo de menos de 10 caracteres no se reprograma'));
      await page.fill('#motivo-reprogramar', 'Tiene consulta médica ese día.');
      await sinDesborde(page, t('diálogo de reprogramar'));
      await conAxe('diálogo de reprogramar');
      await captura(page, `c8-reprogramar-${ancho}`);
      await page.click('#reprogramar [data-accion="enviar"]');
      await page.waitForSelector('[data-excepcion-hecha]');
      const hecha = await page.textContent('[data-excepcion-hecha]');
      comprueba(/Se reprogramó la cita/.test(hecha) && /18 de diciembre/.test(hecha) && /consulta médica/.test(hecha) && await page.isVisible('[data-ficha] [data-correo="T5"]'), t('el personal ve la cita nueva con su motivo y el correo T5'));
      comprueba(!(await page.$(`[data-reprogramar="${aReprogramar.folio}"]`)) && /ya se reprogramó una vez/.test(await page.textContent(`[data-reprogramada-ya="${aReprogramar.folio}"]`)), t('después ya no se ofrece y se dice que ya se reprogramó una vez'));
      await page.evaluate((id) => localStorage.setItem('apd.sesion', JSON.stringify({ id })), aReprogramar.solicitante_id);
      await page.goto(BASE + 'tramites.html');
      await page.waitForSelector('[data-cita-reprogramada]');
      const avisoP = await page.textContent('[data-cita-reprogramada]');
      comprueba(/La Secretaría cambió tu cita/.test(avisoP) && /18 de diciembre/.test(avisoP) && /consulta médica/.test(avisoP) && !/No te presentaste/.test(await page.textContent(`article[data-folio="${aReprogramar.folio}"]`)), t('la persona ve su cita nueva y el motivo, sin aviso de inasistencia'));
      await page.evaluate(() => localStorage.removeItem('apd.sesion'));
      // C8-C · Reabrir (Dirección y administración, dentro del plazo, con origen y motivo)
      await page.goto(BASE + `ventanilla.html?persona=${rechazada.solicitante_id}`);
      await page.waitForSelector('[data-ficha]:not([hidden])');
      comprueba(!(await page.$('[data-reabrir]')), t('revisión y cotejo documental no reabre solicitudes'));
      await page.goto(BASE + `ventanilla.html?perfil=directivo&persona=${fueraDePlazo.solicitante_id}`);
      await page.waitForSelector('[data-ficha]:not([hidden])');
      comprueba(!(await page.$(`[data-reabrir="${fueraDePlazo.folio}"]`)), t('pasado el plazo ya no se ofrece reabrir'));
      await page.goto(BASE + `ventanilla.html?perfil=directivo&persona=${rechazada.solicitante_id}`);
      await page.waitForSelector(`[data-reabrir="${rechazada.folio}"]`);
      await page.click(`[data-reabrir="${rechazada.folio}"]`);
      await page.waitForSelector('#dlg-reabrir[open]');
      comprueba(/Regresa a «En revisión documental»/.test(await page.textContent('[data-reabrir-consecuencias]')) && await page.isHidden('[data-reabrir-cita]'), t('reabrir una rechazada dice que regresa a revisión, sin cita'));
      await page.check('#reabrir input[name="origen"][value="error_personal"]', { force: true });
      await page.fill('#motivo-reabrir', 'Se rechazó por error: la carrera sí es afín.');
      await sinDesborde(page, t('diálogo de reabrir'));
      await conAxe('diálogo de reabrir');
      await captura(page, `c8-reabrir-${ancho}`);
      await page.click('#reabrir [data-accion="enviar"]');
      await page.waitForSelector('[data-excepcion-hecha]');
      comprueba(/Se reabrió la solicitud/.test(await page.textContent('[data-excepcion-hecha]')) && await page.isVisible('[data-ficha] [data-correo="S10"]'), t('la Dirección ve la solicitud reabierta y el correo S10'));
      await page.goto(BASE + `ventanilla.html?perfil=directivo&persona=${porInasistencias.solicitante_id}`);
      await page.waitForSelector(`[data-reabrir="${porInasistencias.folio}"]`);
      await page.click(`[data-reabrir="${porInasistencias.folio}"]`);
      await page.waitForSelector('#dlg-reabrir[open]');
      comprueba(await page.isVisible('[data-reabrir-cita]') && /última inasistencia deja de contar/.test(await page.textContent('[data-reabrir-consecuencias]')), t('cerrada por inasistencias: pide cita nueva y dice que la última inasistencia deja de contar'));
      await page.check('#reabrir input[name="origen"][value="error_personal"]', { force: true });
      await page.fill('#nueva_fecha', '18/12/2026');
      await page.check('#reabrir input[name="nueva_hora"][value="12:00"]', { force: true });
      await page.fill('#motivo-reabrir', 'Sí se presentó: la inasistencia se registró por error.');
      await page.click('#reabrir [data-accion="enviar"]');
      await page.waitForSelector('[data-excepcion-hecha]');
      comprueba(/Cita nueva: .*18 de diciembre/.test(await page.textContent('[data-excepcion-hecha]')), t('reabierta con su cita nueva'));
      // La calificación no se escribe a mano (decisión de Liber del 20/12/2026): sin botón ni campo; se explica el recálculo
      await page.goto(BASE + `ventanilla.html?perfil=directivo&persona=${noAcreditada.solicitante_id}`);
      await page.waitForSelector(`[data-calificacion-recalculo="${noAcreditada.folio}"]`);
      comprueba(!(await page.$('[data-corregir-calificacion]')) && !(await page.$('#dlg-calificacion')) && /recalcula con las respuestas guardadas/.test(await page.textContent(`[data-calificacion-recalculo="${noAcreditada.folio}"]`)),
        t('la calificación no se escribe: no hay botón ni campo, y se explica que el examen en línea la recalcula'));
      // El perfil de capacitación no cancela
      await page.goto(BASE + `ventanilla.html?perfil=capacitacion&persona=${trasCotejo.solicitante_id}`);
      await page.waitForTimeout(1000);
      comprueba(!(await page.$('[data-cancelar-solicitud]')), t('capacitación no tiene «Cancelar la solicitud»'));
      comprueba(!errores.length, t(`sin errores en la consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
    } finally {
      await c.close();
    }
  }
}

async function buscadorFacturacion(navegador) {
  const axe = process.env.AXE ? readFileSync(process.env.AXE, 'utf8') : null;
  const datos = JSON.parse(readFileSync(join(raiz, 'sitio/datos/ficticios.json'), 'utf8'));
  const ofelia = datos.solicitante.find((p) => /^ofelia$/i.test(p.nombre) && /^supuesto$/i.test(p.primer_apellido));
  const sOfelia = datos.solicitud.find((s) => s.solicitante_id === ofelia.id);
  const porFacturar = datos.solicitud.filter((s) => s.estado === 'lista_para_curso' && !s.factura_id).length;
  const vieja = datos.factura.slice().sort((x, y) => String(x.registrada_en || '').localeCompare(String(y.registrada_en || '')))[0];
  for (const [ancho, alto] of [[390, 844], [1280, 900]]) {
    const t = (m) => `[buscador de facturación ${ancho}] ${m}`;
    const movil = ancho < 600;
    const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil });
    const page = await c.newPage();
    const errores = [];
    page.on('pageerror', (e) => errores.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    try {
      const visibles = (sel) => page.$$eval(`${sel} tr:not([hidden])`, (l) => l.map((x) => x.dataset.folio));
      const escribe = async (v) => { await page.fill('#buscar', v); await page.waitForTimeout(300); };
      await page.goto(BASE + 'facturacion.html');
      await page.waitForSelector(`[data-filas] tr[data-folio="${sOfelia.folio}"]`);
      comprueba((await visibles('[data-filas]')).length === porFacturar && (await visibles('[data-filas-facturadas]')).length === Math.min(20, datos.factura.length),
        t(`sin búsqueda: las ${porFacturar} por facturar y las últimas ${Math.min(20, datos.factura.length)} facturas`));
      for (const [como, v] of [['nombre sin acentos ni mayúsculas', 'ofelia supuesto'], ['CURP', ofelia.curp.toLowerCase()], ['folio', sOfelia.folio]]) {
        await escribe(v);
        const f = await visibles('[data-filas]');
        comprueba(f.length === 1 && f[0] === sOfelia.folio && /Se muestran 1 de/.test(await page.textContent('[data-cuenta]')), t(`por ${como} («${v}»): sólo ella en «Por facturar», y la cuenta lo dice`));
      }
      comprueba(!new URL(page.url()).search.includes('buscar') && !page.url().includes(sOfelia.folio), t('la búsqueda no queda en la dirección'));
      await page.waitForTimeout(800);
      comprueba(/Por facturar: 1\. Facturadas: 0\./.test(await page.textContent('[data-anuncio]')), t('la cuenta se anuncia al dejar de escribir'));
      await escribe(vieja.folio_fiscal.toLowerCase());
      const ff = await visibles('[data-filas-facturadas]');
      comprueba(ff.length === 1 && ff[0] === vieja.folio_fiscal && (await visibles('[data-filas]')).length === 0 && /Ninguna solicitud por facturar coincide/.test(await page.textContent('[data-por-facturar] [data-tabla-vacia]')),
        t('por folio fiscal: encuentra la factura más antigua (fuera de las últimas 20) y dice que ninguna por facturar coincide'));
      await escribe('zzzz sin coincidencia');
      comprueba(await page.isVisible('[data-facturadas] [data-tabla-vacia]') && /Ninguna factura coincide/.test(await page.textContent('[data-facturadas] [data-tabla-vacia]')), t('sin coincidencias: lo dice en las dos listas'));
      await escribe('');
      comprueba((await visibles('[data-filas]')).length === porFacturar && (await visibles('[data-filas-facturadas]')).length === Math.min(20, datos.factura.length), t('al borrar la búsqueda vuelve todo'));
      await escribe('ofelia');
      await page.reload();
      await page.waitForSelector(`[data-filas] tr[data-folio="${sOfelia.folio}"]`);
      comprueba(await page.inputValue('#buscar') === 'ofelia' && (await visibles('[data-filas]')).length === 1, t('al recargar se conserva la búsqueda en esta pestaña'));
      await page.press('#buscar', 'Enter');
      comprueba(new URL(page.url()).pathname.endsWith('facturacion.html') && !new URL(page.url()).search, t('Enter no envía nada'));
      await sinDesborde(page, t('con búsqueda'));
      if (axe) {
        await page.evaluate(axe);
        const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((x) => `${x.id} (${x.nodes.length})`));
        comprueba(!v.length, t(`axe sin violaciones${v.length ? ': ' + v.join(', ') : ''}`));
      }
      await captura(page, `facturacion-buscador-${ancho}`);
      comprueba(!errores.length, t(`sin errores en la consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
    } finally {
      await c.close();
    }
  }
}
/* ── Recorrido: lo que corrigió la auditoría del 12/12/2026 (bloque 5; SOLO=recorrido) ──
   B5-02 y B5-03 (lo guardado sin forma), B5-04 (almacenamiento bloqueado), B4-01 (la barra no se rehace sin cambio y
   conserva la lista abierta y el foco), B4-03 («Hecho» en una región de estado que ya estaba), C2-01 (aviso fijo abajo
   cuando «Siguiente paso» queda fuera de la vista), B6-01 («Salir» en otra pestaña), E3-04 y C4-03 («Atrás» a «Crea tu
   cuenta»), C5-01 (cada «…» que cita un paso existe en las pantallas) y B8-01 (primer día simulado de lunes a viernes). */
async function recorridoArreglos(navegador, ancho, alto) {
  const t = (m) => `[recorrido arreglos ${ancho}] ${m}`;
  const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto } });
  const pg = await c.newPage();
  const errores = [];
  pg.on('pageerror', (e) => errores.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
  let avisosSalida = 0;
  pg.on('dialog', (d) => { if (d.type() === 'beforeunload') avisosSalida++; d.accept().catch(() => {}); });
  const barraLista = () => pg.waitForSelector('.recorrido [data-recorrido-siguiente], .recorrido .recorrido-que', { timeout: 15000 });
  try {
    // B5-02 y B5-03: lo guardado sin forma se ignora; el paso de texto se vuelve número
    await pg.goto(BASE + 'index.html');
    for (const raro of ['{"paso":16}', '{"paso":0}', '[1,2]', '"texto"', '{"paso":"x"}']) {
      await pg.evaluate((v) => localStorage.setItem('apd.recorrido', v), raro);
      await pg.reload();
      await pg.waitForSelector('.ubicacion-prueba');
      await pg.click('.menu-pruebas-boton');
      const tarea = (await pg.textContent('dialog.menu-pruebas [data-tarea="recorrido"]')) || '';
      comprueba(await pg.locator('.recorrido').count() === 0 && /Recorrer el trámite completo/.test(tarea),
        t(`B5-02: con ${raro} guardado no hay barra, sigue la ubicación y el menú ofrece «Recorrer el trámite completo»`));
      await pg.keyboard.press('Escape');
    }
    await pg.evaluate(() => localStorage.setItem('apd.recorrido', JSON.stringify({ paso: '15', persona: null, folio: null, vistos: {} })));
    await pg.goto(BASE + 'verificar.html');
    await pg.waitForSelector('[data-recorrido="15"]');
    comprueba(await pg.evaluate(() => APD_RECORRIDO.paso() === 15), t('B5-03: un paso guardado como «15» (texto) se lee como el paso 15'));
    await pg.evaluate(() => localStorage.removeItem('apd.recorrido'));
    await pg.reload();
    await pg.waitForSelector('.menu-pruebas-boton');

    // B8-01: el primer día simulado, de lunes a viernes, sin pasar de hoy
    const malos = await pg.evaluate(() => {
      const fallas = [];
      for (let i = 0; i < 14; i++) {
        const hoy = APD.sumaDias('2026-12-07', i);
        for (const n of [1, 3, 5]) {
          const ini = APD_ARCHIVOS_PRUEBA.inicioSimulado(hoy, n);
          const dias = Array.from({ length: n }, (_, k) => APD.sumaDias(ini, k));
          const finde = dias.some((x) => [0, 6].includes(new Date(`${x}T12:00:00Z`).getUTCDay()));
          const habil = ![0, 6].includes(new Date(`${hoy}T12:00:00Z`).getUTCDay());
          if (finde || ini > hoy || (habil && !dias.includes(hoy))) fallas.push(`${hoy}/${n}→${ini}`);
        }
      }
      return fallas;
    });
    comprueba(malos.length === 0, t(`B8-01: el curso iniciado «hoy» cabe de lunes a viernes y, en día hábil, incluye hoy (14 días × 1, 3 y 5 días${malos.length ? ': ' + malos.join(' ') : ''})`));

    // C5-01: cada «…» que citan los 15 pasos existe en alguna pantalla (fuera del propio recorrido)
    const citas = await pg.evaluate(() => {
      const st = { paso: 1, persona: null, folio: 'SOL-PRUEBA', grupo: 'GR-PRUEBA', numero: 'PD-2026-0000', vistos: {} };
      const d = { solicitante: [], solicitud: [], inscripcion: [], grupo: [], examen: [], asistencia: [], acreditacion: [] };
      return APD_RECORRIDO.PASOS.flatMap((p) => [...p.que(st, d).matchAll(/«([^»]+)»/g)].map((m) => m[1]));
    });
    const fuentes = readdirSync(join(raiz, 'sitio')).filter((f) => f.endsWith('.html')).map((f) => join(raiz, 'sitio', f))
      .concat(readdirSync(join(raiz, 'sitio', 'app')).filter((f) => f.endsWith('.js') && f !== 'recorrido.js').map((f) => join(raiz, 'sitio', 'app', f)))
      .map((f) => readFileSync(f, 'utf8')).join('\n');
    const faltan = [...new Set(citas)].filter((x) => !fuentes.includes(x.replace(/…$/, '').trim()));
    comprueba(citas.length >= 10 && faltan.length === 0, t(`C5-01: los ${citas.length} textos citados en los pasos existen en las pantallas${faltan.length ? ` (faltan: ${faltan.join(', ')})` : ''}`));

    // Paso 1 hecho por la pantalla real; «Hecho» se anuncia en la región que ya estaba (B4-03)
    await pg.click('.menu-pruebas-boton');
    await pg.click('dialog.menu-pruebas [data-tarea="recorrido"]');
    await pg.click('dialog.menu-pruebas [data-curso="poda-nueva"]');
    await pg.waitForURL(/cuenta\.html/);
    await pg.waitForSelector('.recorrido-cambio[open]');
    await pg.click('.recorrido-cambio >> text=Continuar');
    await pg.waitForFunction(() => Boolean(document.activeElement && document.activeElement.closest('section.recorrido')), null, { timeout: 2000 }).catch(() => {});
    comprueba(await pg.evaluate(() => Boolean(document.activeElement && document.activeElement.closest('section.recorrido'))), t('B4-02: al cerrar «Ahora eres», el foco queda en la barra del recorrido'));
    await pg.waitForSelector('[data-recorrido="1"] [role="status"]', { state: 'attached' });
    await pg.evaluate(() => { window.__region = document.querySelector('.recorrido [role="status"]'); });
    await pg.click('.recorrido >> text=Hacerlo por mí');
    await pg.waitForSelector('.recorrido-hecho', { timeout: 40000 });
    await pg.waitForFunction(() => /Hecho\./.test(document.querySelector('.recorrido [role="status"]').textContent), null, { timeout: 5000 }).catch(() => {});
    const region = await pg.evaluate(() => ({ misma: document.querySelector('.recorrido [role="status"]') === window.__region,
      n: document.querySelectorAll('.recorrido [role="status"]').length, texto: document.querySelector('.recorrido [role="status"]').textContent,
      hechoSinRol: !document.querySelector('.recorrido-hecho').hasAttribute('role') }));
    comprueba(region.misma && region.n === 1 && /^Hecho\. .*Ya puedes seguir al paso 2/.test(region.texto) && region.hechoSinRol,
      t(`B4-03: «Hecho» llega como cambio de texto de la misma región de estado («${region.texto.slice(0, 70)}»)`));

    // C2-01: con «Siguiente paso» fuera de la vista, el aviso fijo de abajo; con la barra a la vista, se va
    await pg.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await pg.waitForTimeout(300);
    const abajo = await pg.evaluate(() => {
      const b = document.querySelector('.recorrido [data-recorrido-siguiente]').getBoundingClientRect();
      const f = document.querySelector('.recorrido-fijo');
      const r = f && !f.hidden ? f.getBoundingClientRect() : null;
      const menu = document.querySelector('.menu-pruebas-boton').getBoundingClientRect();
      return { fuera: b.bottom < 0 || b.top > innerHeight, visible: Boolean(r) && r.bottom <= innerHeight && r.top >= 0,
        boton: f && f.querySelector('button').textContent, encima: Boolean(r) && r.bottom > menu.top && r.right > menu.left };
    });
    comprueba(!abajo.fuera || (abajo.visible && /Siguiente paso/.test(abajo.boton) && !abajo.encima),
      t(`C2-01: con «Siguiente paso» fuera de la vista, abajo sale «Hecho» con el mismo botón, sin tapar «Menú de pruebas» (fuera de la vista: ${abajo.fuera})`));
    await pg.evaluate(() => window.scrollTo(0, 0));
    await pg.waitForTimeout(300);
    comprueba(await pg.evaluate(() => { const f = document.querySelector('.recorrido-fijo'); return !f || f.hidden; }), t('C2-01: con la barra a la vista, el aviso fijo no está'));
    if (abajo.fuera) {
      await pg.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await pg.waitForSelector('.recorrido-fijo:not([hidden])');
      await Promise.all([pg.waitForNavigation(), pg.click('.recorrido-fijo button')]);
    } else {
      await Promise.all([pg.waitForNavigation(), pg.click('.recorrido [data-recorrido-siguiente]')]);
    }
    await pg.waitForSelector('[data-recorrido="2"]');
    comprueba(/solicitud\.html/.test(pg.url()), t('C2-01: el botón del aviso fijo lleva al paso 2, como el de la barra'));

    // B4-01: un cambio de la página que no cambia la barra no la rehace; la lista sigue abierta y el foco en su lugar
    await pg.evaluate(() => { window.__barra = document.querySelector('.recorrido'); });
    await pg.focus('.recorrido details.recorrido-pasos summary');
    await pg.keyboard.press('Enter');
    await pg.evaluate(() => { const x = document.createElement('div'); document.body.append(x); x.hidden = true; setTimeout(() => { x.hidden = false; }, 50); });
    await pg.waitForTimeout(800);
    const quieta = await pg.evaluate(() => ({ misma: document.querySelector('.recorrido') === window.__barra, abierta: document.querySelector('.recorrido details').open,
      foco: document.activeElement && document.activeElement.tagName }));
    comprueba(quieta.misma && quieta.abierta && quieta.foco === 'SUMMARY', t(`B4-01: un atributo hidden de la página no rehace la barra; la lista sigue abierta y el foco en ella (${JSON.stringify(quieta)})`));

    // E3-04 y C4-03: «Atrás» a «Crea tu cuenta» con la cuenta ya creada
    avisosSalida = 0;
    await pg.goBack();
    await pg.waitForURL(/cuenta\.html/);
    await pg.waitForSelector('[data-con-sesion]:not([hidden])');
    await pg.waitForTimeout(300);
    const atras = await pg.evaluate(() => ({ nombre: (document.getElementById('nombre') || {}).value || '', curp: (document.getElementById('curp') || {}).value || '',
      barra: document.querySelector('.recorrido') ? document.querySelector('.recorrido').textContent : '' }));
    comprueba(!atras.nombre && !atras.curp, t(`E3-04: con «Atrás», «Crea tu cuenta» no queda a medio llenar (nombre «${atras.nombre}»)`));
    comprueba(/Esta pantalla no es la del paso 2/.test(atras.barra), t('C4-03: la barra dice que esa pantalla no es la del paso'));
    await Promise.all([pg.waitForNavigation(), pg.click('.recorrido >> text=Ir a la pantalla de este paso')]);
    comprueba(avisosSalida === 0 && /solicitud\.html/.test(pg.url()), t(`E3-04: salir de «Crea tu cuenta» con la sesión abierta no pide confirmar (${avisosSalida} avisos)`));
    await pg.waitForSelector('[data-recorrido="2"]');

    // B5-04: con el almacenamiento bloqueado, «Volver al paso anterior» no avanza ni cierra la sesión
    const bloqueado = await pg.evaluate(async () => {
      const antes = APD.leeSesion();
      const orig = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) { if (k === 'apd.recorrido') throw new Error('lleno'); return orig.call(this, k, v); };
      [...document.querySelectorAll('.recorrido button')].find((b) => /Volver al paso anterior/.test(b.textContent)).click();
      await new Promise((r) => setTimeout(r, 300));
      Storage.prototype.setItem = orig;
      return { antes: Boolean(antes && antes.id), despues: Boolean(APD.leeSesion() && APD.leeSesion().id), paso: APD_RECORRIDO.paso(),
        url: location.pathname, estado: document.querySelector('.recorrido [role="status"]').textContent };
    });
    comprueba(bloqueado.antes && bloqueado.despues && bloqueado.paso === 2 && /solicitud\.html/.test(bloqueado.url) && bloqueado.estado.length > 0,
      t(`B5-04: con el almacenamiento bloqueado, la sesión sigue abierta, el recorrido no se mueve y se dice («${bloqueado.estado.slice(0, 60)}»)`));

    // B6-01: «Salir» en otra pestaña quita la barra de esta y regresa la ubicación
    const otra = await c.newPage();
    await otra.goto(BASE + 'tramites.html');
    await otra.waitForSelector('.recorrido');
    await Promise.all([otra.waitForNavigation(), otra.click('.recorrido >> text=Salir')]);
    await pg.waitForSelector('.recorrido', { state: 'detached', timeout: 3000 }).catch(() => {});
    comprueba(await pg.locator('.recorrido').count() === 0 && await pg.locator('.ubicacion-prueba').count() === 1,
      t('B6-01: «Salir» en otra pestaña quita la barra de ésta y vuelve la línea de ubicación'));
    await otra.close();
    comprueba(errores.length === 0, t(`sin errores en consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
  } finally {
    await c.close();
  }
}
/* ── Grupos y «Acreditaciones»: lo que corrigió la auditoría del 12/12/2026 (bloque 6; SOLO=bloque6) ──
   C4-01: la prueba aplica «como máximo 2 grupos al mismo tiempo» y «Crear el grupo» revisa la semana con lo guardado más
   reciente; un grupo nuevo que se quedaría sin nadie no se crea. C3-01: «Acreditaciones» de 25 en 25 (propuesta).
   C4-02: la búsqueda vuelve al recargar, con «Atrás» y desde la ficha. B5-01: sin datos, un solo mensaje. */
async function bloque6(navegador, ancho, alto) {
  const t = (m) => `[bloque 6 ${ancho}] ${m}`;
  const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto } });
  const pg = await c.newPage();
  const errores = [];
  pg.on('pageerror', (e) => errores.push(e.message));
  pg.on('dialog', (d) => d.accept().catch(() => {}));
  try {
    // C4-01 en la base simulada: tres grupos en la misma semana, de tres cursos; sólo dos quedan con esa semana
    await pg.goto(BASE + 'grupos.html');
    await listoGrupos(pg);
    const tres = await pg.evaluate(async () => {
      const d = await APD.cargar();
      let lunes = APD_PERSONAL.lunesDe(APD.sumaDias(d.fecha_corte, 21));
      while (APD_PERSONAL.razonNoInicio(d, 'poda', 'renovacion', lunes)) lunes = APD.sumaDias(lunes, 7);
      // Cursos sin combinado abierto: en poda nueva, G-004 y G-005 tienen lugares (combinado_con_lugares, 17/12/2026)
      const cursos = [['poda', 'renovacion'], ['dictaminador', 'nueva'], ['dictaminador', 'renovacion']];
      let k = 0;
      for (const [tipo, modalidad] of cursos) {
        const folio = APD_PERSONAL.siguienteFolioGrupo(await APD.cargar());
        const id = `prueba-grupo:${folio}:tres${k++}`;
        await APD_PERSONAL.guardaGrupo({ tipo: 'crear', grupo_id: id, folio, tipo_acreditacion: tipo, modalidad, integracion: 'combinado', organizacion_id: null, folios: [], por: 'revision.prueba' });
        await APD_PERSONAL.guardaGrupo({ tipo: 'proponer', grupo_id: id, fecha_inicio: lunes, hora_entrada: '09:00', por: 'revision.prueba', perfil: 'revision_cotejo' });
      }
      const d2 = await APD.cargar();
      return { lunes, conSemana: d2.grupo.filter((g) => /:tres\d$/.test(g.id) && g.fecha_inicio === lunes).length };
    });
    comprueba(tres.conSemana === 2, t(`C4-01: de tres grupos propuestos para la semana del ${tres.lunes}, la prueba sólo deja dos con esa semana (${tres.conSemana})`));

    // C4-01 en la pantalla: la semana se ocupa en otra pestaña mientras se arma el grupo → «Crear el grupo» lo rechaza
    await pg.evaluate(() => { localStorage.removeItem('apd.personal.grupos'); });
    await pg.goto(BASE + 'grupos.html?curso=dictaminador-nueva');
    await listoGrupos(pg);
    await siguientePaso(pg).catch(() => {});
    let semana = null;
    for (let m = 0; m < 4 && !semana; m++) {
      semana = await pg.evaluate(() => { const b = [...document.querySelectorAll('.arm-semana-elegir')].find((x) => /Caben 2 grupos/.test(x.getAttribute('aria-label') || '')); return b ? b.dataset.lunes : null; });
      if (!semana) await pg.click('[data-mes="1"]');
    }
    await pg.click(`.arm-semana-elegir[data-lunes="${semana}"]`);
    await siguientePaso(pg);
    const persona = await pg.evaluate(() => { const k = document.querySelector('[data-personas] input.plan-casilla'); if (k && !k.checked) k.click(); return k ? k.value : null; });
    await siguientePaso(pg);
    const otra = await c.newPage();
    await otra.goto(BASE + 'grupos.html');
    await listoGrupos(otra);
    const antes = await otra.evaluate(async (lunes) => {
      for (const [tipo, modalidad, k] of [['poda', 'renovacion', 'a'], ['dictaminador', 'renovacion', 'b']]) {
        const folio = APD_PERSONAL.siguienteFolioGrupo(await APD.cargar());
        const id = `prueba-grupo:${folio}:otra${k}`;
        await APD_PERSONAL.guardaGrupo({ tipo: 'crear', grupo_id: id, folio, tipo_acreditacion: tipo, modalidad, integracion: 'combinado', organizacion_id: null, folios: [], por: 'revision.prueba' });
        await APD_PERSONAL.guardaGrupo({ tipo: 'proponer', grupo_id: id, fecha_inicio: lunes, hora_entrada: '09:00', por: 'revision.prueba', perfil: 'revision_cotejo' });
      }
      return (await APD.cargar()).grupo.length;
    }, semana);
    await pg.click('[data-armar="crear"]');
    await pg.waitForFunction(() => /No se creó el grupo/.test(document.querySelector('main').textContent), null, { timeout: 8000 }).catch(() => {});
    const rechazo = await pg.evaluate(async () => ({ texto: document.querySelector('main').textContent.replace(/\s+/g, ' '), n: (await APD.cargar()).grupo.length, url: location.search }));
    comprueba(/esa semana ya no se puede/i.test(rechazo.texto) && rechazo.n === antes && !/hecho=creado/.test(rechazo.url),
      t(`C4-01: si otra pestaña ocupó la semana, «Crear el grupo» no lo crea y dice por qué (${persona}, semana ${semana}; ${rechazo.n}/${antes} ${rechazo.url} «${(rechazo.texto.match(/No se creó[^«]{0,160}/) || [""])[0]}»)`));

    // C4-01: dos pestañas con la misma persona; la segunda no crea un grupo vacío
    await otra.evaluate(() => localStorage.removeItem('apd.personal.grupos'));
    const prepara = async (p) => {
      await p.goto(BASE + 'grupos.html?curso=dictaminador-nueva');
      await listoGrupos(p);
      await siguientePaso(p).catch(() => {});
      for (let m = 0; m < 4; m++) {
        const l = await p.evaluate(() => { const b = [...document.querySelectorAll('.arm-semana-elegir')].find((x) => /Caben 2 grupos/.test(x.getAttribute('aria-label') || '')); return b ? b.dataset.lunes : null; });
        if (l) { await p.click(`.arm-semana-elegir[data-lunes="${l}"]`); break; }
        await p.click('[data-mes="1"]');
      }
      await siguientePaso(p);
      await soloA(p, [persona]);
      await siguientePaso(p);
    };
    await prepara(pg);
    await prepara(otra);
    await Promise.all([pg.waitForURL(/hecho=creado/), pg.click('[data-armar="crear"]')]);
    const n1 = await otra.evaluate(async () => (await APD.cargar()).grupo.length);
    await otra.click('[data-armar="crear"]');
    await otra.waitForFunction(() => /No se creó el grupo/.test(document.querySelector('main').textContent), null, { timeout: 8000 }).catch(() => {});
    const vacio = await otra.evaluate(async () => ({ texto: document.querySelector('main').textContent.replace(/\s+/g, ' '), n: (await APD.cargar()).grupo.length }));
    // Con el combinado de la primera abierto, la segunda se detiene antes por combinado_con_lugares; las dos razones valen
    comprueba(/no quedó nadie en el grupo|ya hay un grupo combinado de este curso con lugares/i.test(vacio.texto) && vacio.n === n1, t(`C4-01: la segunda pestaña, con la misma persona ya en un grupo, no crea un grupo vacío y lo dice (${vacio.n}/${n1} «${(vacio.texto.match(/No se creó[^«]{0,160}/) || [""])[0]}»)`));
    await otra.close();

    // C3-01 y C4-02: «Acreditaciones» de 25 en 25 y la búsqueda que vuelve
    await pg.evaluate(() => { localStorage.removeItem('apd.personal.grupos'); sessionStorage.clear(); });
    await pg.goto(BASE + 'acreditaciones.html');
    await pg.waitForFunction(() => /en el padrón/.test(document.querySelector('[data-cuenta]').textContent));
    const pag = await pg.evaluate(() => ({ total: document.querySelectorAll('[data-filas] tr').length, vistas: document.querySelectorAll('[data-filas] tr:not([hidden])').length,
      nav: !document.querySelector('[data-paginacion]').hidden }));
    comprueba(pag.total > 25 && pag.vistas === 25 && pag.nav, t(`C3-01: «Acreditaciones» muestra 25 de ${pag.total} y la paginación del estándar`));
    await pg.fill('#buscar', 'PD-2025');
    await pg.waitForFunction(() => /coincid/.test(document.querySelector('[data-cuenta]').textContent));
    const vistasBusqueda = await pg.locator('[data-filas] tr:not([hidden])').count();
    await pg.reload();
    await pg.waitForFunction(() => /coincid/.test(document.querySelector('[data-cuenta]').textContent));
    comprueba(await pg.inputValue('#buscar') === 'PD-2025' && await pg.locator('[data-filas] tr:not([hidden])').count() === vistasBusqueda, t('C4-02: al recargar, la búsqueda y sus resultados siguen'));
    const numero = await pg.getAttribute('[data-filas] tr:not([hidden])', 'data-numero');
    await Promise.all([pg.waitForURL(/acreditacion\.html/), pg.click(`[data-filas] tr[data-numero="${numero}"] a`)]);
    await Promise.all([pg.waitForURL(/acreditaciones\.html/), pg.click('[data-volver]')]);
    await pg.waitForFunction(() => /coincid/.test(document.querySelector('[data-cuenta]').textContent));
    comprueba(await pg.inputValue('#buscar') === 'PD-2025', t('C4-02: con «← Acreditaciones» desde la ficha, la búsqueda sigue'));
    await pg.goBack();
    await pg.goBack();
    await pg.waitForFunction(() => /coincid|padrón/.test(document.querySelector('[data-cuenta]').textContent));
    comprueba(await pg.inputValue('#buscar') === 'PD-2025', t('C4-02: con «Atrás», la búsqueda sigue'));
    await pg.goto(BASE + 'revision.html');
    await pg.goto(BASE + 'acreditaciones.html');
    await pg.waitForFunction(() => /en el padrón/.test(document.querySelector('[data-cuenta]').textContent));
    comprueba(await pg.inputValue('#buscar') === '', t('C4-02: si se llega de otra pantalla, empieza sin búsqueda'));

    // B5-01: sin datos, un solo mensaje y ningún «No hay reposiciones» ni «Cargando»
    for (const modo of ['caido', 'vacio']) {
      await pg.route('**/datos/ficticios.json*', (r) => (modo === 'caido' ? r.abort() : r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })));
      await pg.goto(BASE + 'acreditaciones.html');
      await pg.waitForFunction(() => /No se pudieron cargar/.test(document.querySelector('main').innerText), null, { timeout: 8000 }).catch(() => {});
      const vis = await pg.evaluate(() => document.querySelector('main').innerText);
      comprueba(/No se pudieron cargar las reposiciones ni las acreditaciones/.test(vis) && !/No hay reposiciones|Cargando|Ninguna acreditación coincide/.test(vis),
        t(`B5-01: con los datos ${modo === 'caido' ? 'caídos' : 'vacíos'}, «Acreditaciones» da un solo mensaje`));
      await pg.unroute('**/datos/ficticios.json*');
    }
    comprueba(errores.length === 0, t(`sin errores en consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
  } finally {
    await c.close();
  }
}
/* ── Ajustes del equipo, 25/10/2026 (SOLO=ajustes25) ──
   1 · El grupo propio de una organización, sólo de una institución de gobierno: en el paso 3 de «Grupos» la opción no se
       ofrece donde no aplica y una línea dice por qué; la simulación de la base no crea uno de una empresa.
   2 · Perfil «capacitación»: en el menú de pruebas; su inicio con los grupos que esperan persona instructora o confirmación,
       del más próximo al más lejano; en la ficha asigna o cambia a la persona instructora (sólo las libres esas fechas),
       también durante el curso, y confirma; quien arma los grupos ya no.
   3 · Máximo dos oportunidades para corregir: «Te quedan 2 oportunidades para corregir» y «Esta es tu última oportunidad
       para corregir» en «Mis trámites» y al corregir; lo del cotejo no cuenta; en la revisión de la segunda corrección, el
       aviso desde el inicio y «Cerrar la solicitud» con confirmación y motivo; la persona ve el cierre y una sola acción
       principal, «Iniciar una solicitud nueva», que sí puede usar. Sin desborde y con axe en teléfono y escritorio. */
async function ajustes25(navegador) {
  const t = (m) => `[ajustes 25/10] ${m}`;
  const axe = process.env.AXE ? readFileSync(process.env.AXE, 'utf8') : null;
  const nuevo = async (ancho = 1280, alto = 900, cambia = null) => {
    const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto } });
    if (cambia) await c.route('**/datos/ficticios.json*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(cambia(structuredClone(datos))) }));
    const pg = await c.newPage();
    const errores = [];
    pg.on('pageerror', (e) => errores.push(e.message));
    pg.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    pg.on('dialog', (d) => d.accept().catch(() => {}));
    return { c, pg, errores };
  };
  const texto = async (pg, sel) => ((await pg.textContent(sel)) || '').replace(/\s+/g, ' ').trim();
  const conAxe = async (pg, donde) => {
    if (!axe) { console.log(`OMITIDO  [ajustes 25/10] axe en ${donde}: falta AXE=<ruta a axe.min.js del estándar>`); return; }
    if (!(await pg.evaluate(() => Boolean(window.axe)))) await pg.evaluate(axe);
    const v = await pg.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations
      .map((x) => `${x.id} (${x.nodes.length}): ${x.nodes.map((m) => m.html.slice(0, 100)).join(' || ')}`));
    comprueba(!v.length, t(`${donde}: axe sin violaciones${v.length ? ': ' + v.join(', ') : ''}`));
  };
  const como = (pg, id) => pg.evaluate((x) => localStorage.setItem('apd.sesion', JSON.stringify({ id: x })), id);
  const obsDe = (s) => datos.revision.filter((r) => r.solicitud_id === s.id && r.resultado === 'con_observaciones').length;
  const org = (id) => datos.organizacion.find((o) => o.id === id) || {};

  // ── 1 · Grupo propio sólo de gobierno (paso 3 de «Grupos») ──
  {
    const espera = datos.solicitud.filter((s) => s.estado === 'lista_para_curso' && s.tipo_acreditacion === 'poda' && s.modalidad === 'nueva');
    const empresa = espera.filter((s) => org(s.organizacion_id).tipo === 'privada').map((s) => s.folio);
    const gobierno = espera.filter((s) => ['alcaldia', 'dependencia_cdmx', 'dependencia_federal'].includes(org(s.organizacion_id).tipo));
    const indep = espera.filter((s) => !s.organizacion_id).map((s) => s.folio);
    comprueba(empresa.length >= 1 && gobierno.length >= 1 && indep.length >= 1, t(`ficticios: en la espera de poda nueva hay gente de una empresa (${empresa.length}), de gobierno (${gobierno.length}) e independiente (${indep.length})`));
    for (const [ancho, alto] of [[390, 844], [1280, 900]]) {
      const { c, pg, errores } = await nuevo(ancho, alto);
      await pg.goto(BASE + 'grupos.html?curso=poda-nueva&paso=3');
      await listoGrupos(pg);
      await soloA(pg, [empresa[0]]);
      const nombreEmpresa = org(datos.solicitud.find((s) => s.folio === empresa[0]).organizacion_id).nombre;
      comprueba(await pg.isHidden('[data-opcion-especifico]') && await pg.isVisible('[data-sin-grupo-propio]') && (await texto(pg, '[data-sin-grupo-propio]')).startsWith(`${nombreEmpresa} no es una institución de gobierno`)
        && await pg.isChecked('input[name="integracion"][value="combinado"]'),
        t(`${ancho} px: con gente de una empresa, sin la opción de grupo propio y una línea que dice por qué; el grupo queda combinado`));
      await sinDesborde(pg, t(`${ancho} px: paso 3 con la línea de por qué`));
      await conAxe(pg, `${ancho} px: paso 3 con la línea de por qué`);
      await soloA(pg, [gobierno[0].folio]);
      const nombreGob = org(gobierno[0].organizacion_id).nombre;
      comprueba(await pg.isVisible('[data-opcion-especifico]') && (await texto(pg, '[data-especifico-de]')) === `Sólo de ${nombreGob}` && await pg.isHidden('[data-sin-grupo-propio]'),
        t(`${ancho} px: con gente de una institución de gobierno (${nombreGob}), la opción de grupo propio sí se ofrece`));
      await soloA(pg, [gobierno[0].folio, indep[0]]);
      comprueba(await pg.isHidden('[data-opcion-especifico]') && /varias organizaciones o independientes/.test(await texto(pg, '[data-sin-grupo-propio]')),
        t(`${ancho} px: mezcladas (gobierno e independiente), el grupo es combinado y se dice por qué`));
      comprueba(!errores.length, t(`${ancho} px: grupos sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));
      await c.close();
    }
    // La simulación, como la base (grupo_propio_sin_gobierno): un «crear» de grupo propio de una empresa no se aplica
    const { c, pg } = await nuevo();
    await pg.goto(BASE + 'grupos.html?curso=poda-nueva');
    await listoGrupos(pg);
    const empresaId = datos.solicitud.find((s) => s.folio === empresa[0]).organizacion_id;
    const creado = await pg.evaluate(([oid, f]) => APD.cargar().then((d) => { const folio = APD_PERSONAL.siguienteFolioGrupo(d);
      return APD_PERSONAL.guardaGrupo({ tipo: 'crear', grupo_id: `prueba-grupo:${folio}:empresa`, folio, tipo_acreditacion: 'poda', modalidad: 'nueva', integracion: 'especifico', organizacion_id: oid, folios: [f], por: 'revision.prueba' })
        .then(() => APD.cargar()).then((d2) => d2.grupo.some((g) => g.folio === folio)); }), [empresaId, empresa[0]]);
    comprueba(creado === false, t('la simulación de la base no crea un grupo propio de una empresa (grupo_propio_sin_gobierno)'));
    await c.close();
  }

  // ── 2 · Perfil «capacitación» ──
  {
    const { c, pg, errores } = await nuevo(1280, 900);
    // Dictaminador nueva con mínimo de 2 (sólo hay 2 listas en los ficticios) para confirmar el grupo de abajo
    await c.route('**/datos/ficticios.json*', async (r) => { const res = await r.fetch(); const j = await res.json();
      j.curso.find((x) => x.tipo_acreditacion === 'dictaminador' && x.modalidad === 'nueva').cupo_minimo = 2; await r.fulfill({ response: res, json: j }); });
    // El menú de pruebas: «Personal de la Secretaría» → «Capacitación: asignar instructores y confirmar»
    await pg.goto(BASE + 'revision.html');
    await pg.waitForSelector('.menu-pruebas-boton');
    await pg.click('.menu-pruebas-boton');
    await pg.click('dialog.menu-pruebas [data-tarea="personal"]');
    const opciones = await pg.$$eval('dialog.menu-pruebas [data-caso]', (l) => l.map((o) => o.dataset.caso));
    // Una sola entrada «Grupos» para todos los perfiles (decisión de Liber del 16/12/2026)
    const reciben = '[data-programados="reciben"] tbody tr';
    await Promise.all([pg.waitForURL(/grupos\.html\?perfil=capacitacion/), pg.click('dialog.menu-pruebas [data-caso="personal-capacitacion"]')]);
    await pg.waitForSelector(reciben);
    comprueba(opciones.includes('personal-capacitacion') && /Perfil: coordinador\(a\) de capacitación/.test(await texto(pg, '[data-sesion-personal]'))
      && (await pg.getAttribute('[data-sesion-personal] a[href="grupos.html?perfil=capacitacion"]', 'aria-current')) === 'page'
      && await pg.isHidden('[data-nuevo-grupo]') && await pg.isHidden('.arm-por-asignar'),
      t('menú de pruebas: «Capacitación» entra a «Grupos» con el perfil capacitación, sin «Nuevo grupo» ni las personas por curso'));
    // Del más próximo al más lejano: se agregan dos grupos por confirmar con semana (el 16/11 y el 02/11)
    await pg.evaluate(() => APD.cargar().then(async (d) => {
      // De otros cursos: mientras G-004 y G-005 tengan lugares no se abre otro combinado de poda nueva (combinado_con_lugares)
      for (const [inicio, tipo, modalidad] of [['2027-01-11', 'poda', 'renovacion'], ['2026-12-28', 'dictaminador', 'nueva']]) {
        const d1 = await APD.cargar();
        const folio = APD_PERSONAL.siguienteFolioGrupo(d1);
        const id = `prueba-grupo:${folio}:orden`;
        await APD_PERSONAL.guardaGrupo({ tipo: 'crear', grupo_id: id, folio, tipo_acreditacion: tipo, modalidad, integracion: 'combinado', organizacion_id: null, folios: [], por: 'revision.prueba' });
        await APD_PERSONAL.guardaGrupo({ tipo: 'proponer', grupo_id: id, fecha_inicio: inicio, hora_entrada: '09:00', por: 'revision.prueba', perfil: 'revision_cotejo' });
      }
      return d;
    }));
    await pg.reload();
    await pg.waitForSelector(reciben);
    const orden = await pg.$$eval(reciben, (l) => l.map((x) => x.dataset.grupo));
    comprueba(orden.join() === 'APD-G-2026-005,APD-G-2026-008,APD-G-2026-007,APD-G-2026-004',
      t(`inicio: los grupos que esperan, del más próximo al más lejano y los que no tienen semana al final (${orden.join(', ')})`));
    const confirmados = await pg.$$eval('[data-programados="en-curso"] tbody tr', (l) => l.map((x) => x.dataset.grupo));
    comprueba(confirmados.join() === 'APD-G-2026-006,APD-G-2026-003', t(`«En curso»: los grupos en curso, con su ficha para cambiar a la persona instructora (${confirmados.join(', ')})`));
    await sinDesborde(pg, t('inicio de Capacitación a 1280 px'));
    await conAxe(pg, 'inicio de Capacitación a 1280 px');
    await pg.setViewportSize({ width: 390, height: 844 });
    await sinDesborde(pg, t('inicio de Capacitación a 390 px'));
    await conAxe(pg, 'inicio de Capacitación a 390 px');
    await pg.setViewportSize({ width: 1280, height: 900 });

    // Un grupo completo con su semana: Capacitación le asigna la persona instructora (sin confirmar) y luego lo confirma
    const cinco = datos.solicitud.filter((s) => s.estado === 'lista_para_curso' && s.tipo_acreditacion === 'dictaminador' && s.modalidad === 'nueva' && s.factura_id).map((s) => s.folio);
    await pg.evaluate((fs) => APD.cargar().then((d) => APD_PERSONAL.guardaGrupo({ tipo: 'agregar', grupo_id: d.grupo.find((g) => g.folio === 'APD-G-2026-008').id, folios: fs, por: 'revision.prueba' })), cinco);
    await pg.goto(BASE + 'grupo.html?folio=APD-G-2026-008&perfil=capacitacion');
    await pg.waitForSelector('#confirmar:not([hidden])');
    const ops = await pg.$$eval('#instructor option', (l) => l.filter((o) => o.value).map((o) => [o.value, o.disabled]));
    comprueba((await texto(pg, '#confirmar [data-accion="enviar"]')) === 'Asignar y confirmar el grupo' && await pg.isVisible('[data-asignar="solo"]') && ops.every(([, dis]) => !dis)
      && (await texto(pg, '.btn-atras')).trim() === 'Grupos' && (await pg.getAttribute('.btn-atras', 'href')) === 'grupos.html?perfil=capacitacion',
      t('ficha (Capacitación): con su semana y el mínimo, «Asignar y confirmar el grupo» y «Sólo asignar, sin confirmar»; las dos personas instructoras libres esas fechas'));
    await sinDesborde(pg, t('ficha del grupo de Capacitación a 1280 px'));
    await conAxe(pg, 'ficha del grupo de Capacitación a 1280 px');
    await pg.selectOption('#instructor', 'instructor2.ficticio');
    const llegaI = pg.waitForURL(/hecho=instructor/);
    await pg.click('[data-asignar="solo"]');
    await llegaI;
    await pg.waitForSelector('[data-hecho] .aviso');
    comprueba(/Persona instructora asignada/.test(await texto(pg, '[data-hecho]')) && /Por confirmar/.test(await texto(pg, '[data-situacion]')) && /Instructor Ejemplo Dos/.test(await texto(pg, '[data-datos]')),
      t('«Sólo asignar, sin confirmar»: la persona instructora queda asignada y el grupo sigue por confirmar'));
    // Un enlace guardado a la página de antes («Grupos por confirmar») lleva a «Grupos» con el mismo perfil
    await pg.goto(BASE + 'capacitacion.html');
    await pg.waitForURL(/grupos\.html\?perfil=capacitacion/);
    await pg.waitForSelector(reciben);
    const fila8 = await texto(pg, '[data-programados="reciben"] tr[data-grupo="APD-G-2026-008"]');
    comprueba(/listo para confirmar/.test(fila8) && (await texto(pg, '[data-programados="reciben"] tr[data-grupo="APD-G-2026-008"] a.btn')) === 'Confirmar',
      t(`capacitacion.html lleva a «Grupos»; el grupo con todo dice «listo para confirmar» y su botón es «Confirmar» («${fila8}»)`));
    await pg.click('[data-programados="reciben"] tr[data-grupo="APD-G-2026-008"] a.btn');
    await pg.waitForSelector('#confirmar:not([hidden])');
    comprueba((await texto(pg, '#confirmar [data-accion="enviar"]')) === 'Confirmar el grupo' && (await pg.inputValue('#instructor')) === 'instructor2.ficticio', t('ficha: con la persona instructora ya asignada, «Confirmar el grupo»'));
    const llegaC = pg.waitForURL(/hecho=confirmado/);
    await pg.click('#confirmar [data-accion="enviar"]');
    await llegaC;
    await pg.waitForSelector('[data-situacion] .estado');
    const g8 = await pg.evaluate(() => APD.cargar().then((d) => { const g = d.grupo.find((x) => x.folio === 'APD-G-2026-008'); return `${g.estado} ${g.instructor} ${String(g.hora_entrada).slice(0, 5)}`; }));
    comprueba(g8 === 'confirmado instructor2.ficticio 09:00' && /Confirmado/.test(await texto(pg, '[data-situacion]')), t(`Capacitación confirma el grupo (${g8})`));
    // Cambiar la persona instructora durante el curso (APD-G-2026-003, en curso): sólo Capacitación
    await pg.goto(BASE + 'grupo.html?folio=APD-G-2026-003&perfil=capacitacion#t-confirmar');
    await pg.waitForSelector('#confirmar:not([hidden])');
    comprueba((await texto(pg, '[data-confirmar-titulo]')) === 'Persona instructora' && /durante el curso/.test(await texto(pg, '[data-confirmar-bajada]')) && (await texto(pg, '#confirmar [data-accion="enviar"]')) === 'Cambiar la persona instructora',
      t('ficha de un grupo en curso (Capacitación): «Cambiar la persona instructora», con el cambio en la bitácora'));
    await pg.selectOption('#instructor', 'instructor2.ficticio');
    const llegaX = pg.waitForURL(/hecho=instructor_cambiado/);
    await pg.click('#confirmar [data-accion="enviar"]');
    await llegaX;
    await pg.waitForSelector('[data-hecho] .aviso');
    const g3 = await pg.evaluate(() => APD.cargar().then((d) => { const g = d.grupo.find((x) => x.folio === 'APD-G-2026-003'); return `${g.estado} ${g.instructor}`; }));
    comprueba(/Persona instructora cambiada/.test(await texto(pg, '[data-hecho]')) && g3 === 'en_curso instructor2.ficticio', t(`durante el curso, Capacitación cambia a la persona instructora (${g3})`));
    // Quien arma los grupos ya no asigna ni confirma: en la ficha ve lo que falta y quién lo hace, sin formulario
    await pg.goto(BASE + 'grupo.html?folio=APD-G-2026-005');
    await pg.waitForSelector('[data-confirmar]:not([hidden])');
    comprueba(await pg.isHidden('#confirmar') && /Para confirmar el grupo/.test(await texto(pg, '[data-confirmar]')) && /[Ll]o confirma el área de Instructores y Capacitación/.test(await texto(pg, '[data-confirmar]')),
      t('ficha (quien arma los grupos): sin formulario de persona instructora ni de confirmar; dice que lo hace el área de Instructores y Capacitación'));
    await pg.goto(BASE + 'grupo.html?folio=APD-G-2026-003');
    await pg.waitForSelector('[data-situacion] .estado');
    comprueba(await pg.isHidden('[data-confirmar]'), t('ficha de un grupo en curso (quien arma los grupos): no cambia a la persona instructora'));
    // La simulación, como la base: un «confirmar» o un cambio de persona instructora sin el perfil se ignora
    const sinPerfil = await pg.evaluate(() => APD.cargar().then((d) => { const g = d.grupo.find((x) => x.folio === 'APD-G-2026-005');
      return APD_PERSONAL.guardaGrupo({ tipo: 'instructor', grupo_id: g.id, instructor: 'instructor2.ficticio', perfil: 'revision_cotejo', por: 'revision.prueba' })
        .then(() => APD.cargar()).then((d2) => d2.grupo.find((x) => x.folio === 'APD-G-2026-005').instructor); }));
    comprueba(sinPerfil === 'instructor.ficticio', t(`la simulación de la base no deja a quien arma los grupos cambiar la persona instructora (instructor_sin_permiso; sigue ${sinPerfil})`));
    comprueba(!errores.length, t(`Capacitación sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));
    await c.close();
    // La ficha de Capacitación en teléfono
    const t2 = await nuevo(390, 844);
    await t2.pg.goto(BASE + 'grupo.html?folio=APD-G-2026-005&perfil=capacitacion');
    await t2.pg.waitForSelector('#confirmar:not([hidden])');
    await sinDesborde(t2.pg, t('ficha del grupo de Capacitación a 390 px'));
    await conAxe(t2.pg, 'ficha del grupo de Capacitación a 390 px');
    await t2.c.close();
  }

  // ── 3 · Máximo dos oportunidades para corregir ──
  const conObs1 = datos.solicitud.find((s) => s.estado === 'con_observaciones' && s.tipo_acreditacion === 'poda' && obsDe(s) === 1);
  const ultima = datos.solicitud.find((s) => s.estado === 'con_observaciones' && obsDe(s) === 2);
  const segunda = datos.solicitud.find((s) => s.estado === 'enviada' && obsDe(s) === 2);
  const agotada = datos.solicitud.find((s) => s.estado === 'concluida_sin_atender' && /^Se agotaron las oportunidades de corrección/.test(s.motivo_cierre || ''));
  comprueba(Boolean(conObs1 && ultima && segunda && agotada) && obsDe(agotada) === 3,
    t(`ficticios: con observaciones una vez (${conObs1 && conObs1.folio}) y dos (${ultima && ultima.folio}), reenviada con su segunda corrección (${segunda && segunda.folio}) y cerrada al agotarlas (${agotada && agotada.folio})`));
  for (const [ancho, alto] of [[390, 844], [1280, 900]]) {
    const { c, pg, errores } = await nuevo(ancho, alto);
    await pg.goto(BASE + 'index.html');
    // «Mis trámites»: cuántas oportunidades le quedan
    await como(pg, conObs1.solicitante_id);
    await pg.goto(BASE + 'tramites.html');
    await pg.waitForSelector('[data-solicitudes] .ficha [data-oportunidades]');
    comprueba((await texto(pg, '[data-solicitudes] [data-oportunidades]')) === 'Te quedan 2 oportunidades para corregir.', t(`${ancho} px: «Mis trámites» con observaciones por primera vez: «Te quedan 2 oportunidades para corregir»`));
    await como(pg, ultima.solicitante_id);
    await pg.goto(BASE + 'tramites.html');
    await pg.waitForSelector('[data-solicitudes] .ficha [data-oportunidades]');
    comprueba(/^Esta es tu última oportunidad para corregir\. Si en la revisión siguen las observaciones, tu solicitud se cierra/.test(await texto(pg, '[data-solicitudes] [data-oportunidades]')),
      t(`${ancho} px: «Mis trámites» con observaciones por segunda vez: «Esta es tu última oportunidad para corregir»`));
    await sinDesborde(pg, t(`${ancho} px: «Mis trámites» en su última oportunidad`));
    await conAxe(pg, `${ancho} px: «Mis trámites» en su última oportunidad`);
    // «Corregir documentos» (la solicitud con observaciones): lo mismo, en el aviso de lo que debe corregir
    await pg.goto(BASE + `solicitud.html?folio=${ultima.folio}`);
    await pg.waitForSelector('[data-observaciones]:not([hidden]) [data-oportunidades]');
    comprueba((await texto(pg, '[data-observaciones] [data-oportunidades]')).startsWith('Esta es tu última oportunidad para corregir.'), t(`${ancho} px: al corregir, «Esta es tu última oportunidad para corregir»`));
    await como(pg, conObs1.solicitante_id);
    await pg.goto(BASE + `solicitud.html?folio=${conObs1.folio}`);
    await pg.waitForSelector('[data-observaciones]:not([hidden]) [data-oportunidades]');
    comprueba((await texto(pg, '[data-observaciones] [data-oportunidades]')) === 'Te quedan 2 oportunidades para corregir.', t(`${ancho} px: al corregir, «Te quedan 2 oportunidades para corregir»`));
    // Cerrada al agotarlas (ficticio): el motivo y una sola acción principal, «Iniciar una solicitud nueva»
    await como(pg, agotada.solicitante_id);
    await pg.goto(BASE + 'tramites.html');
    await pg.waitForSelector('[data-anteriores] .ficha');
    const ficha = await texto(pg, '[data-anteriores] .ficha');
    const principales = await pg.$$eval('main .btn-primario', (l) => l.filter((b) => b.checkVisibility()).map((b) => [b.textContent.trim(), b.getAttribute('href')]));
    comprueba(/Cerrada: se agotaron tus oportunidades para corregir/.test(ficha) && /Motivo del cierre\s*Se agotaron las oportunidades de corrección/.test(ficha)
      && principales.length === 1 && principales[0][0] === 'Iniciar una solicitud nueva' && principales[0][1] === 'solicitud.html?tipo=poda' && await pg.isHidden('[data-nueva]'),
      t(`${ancho} px: cerrada al agotar las oportunidades, ve el motivo y una sola acción principal, «Iniciar una solicitud nueva» (${JSON.stringify(principales)})`));
    await sinDesborde(pg, t(`${ancho} px: «Mis trámites» cerrada al agotar las oportunidades`));
    await conAxe(pg, `${ancho} px: «Mis trámites» cerrada al agotar las oportunidades`);
    await Promise.all([pg.waitForURL(/solicitud\.html\?tipo=poda/), pg.click('main .btn-primario:has-text("Iniciar una solicitud nueva")')]);
    await pg.waitForSelector('input[name="tipo"][value="poda"]', { state: 'attached' });
    await pg.waitForFunction(() => document.querySelector('input[name="tipo"][value="poda"]').checked);
    comprueba(!(await pg.isDisabled('input[name="tipo"][value="poda"]')) && !/Ya tienes un trámite en curso/.test(await texto(pg, 'main')),
      t(`${ancho} px: «Iniciar una solicitud nueva» abre la solicitud de poda y ninguna regla de «una solicitud activa» lo impide`));
    comprueba(!errores.length, t(`${ancho} px: la persona sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));
    await c.close();
  }
  // Lo que no coincidió en el cotejo no cuenta: se dice
  {
    const conCitaP = datos.solicitud.find((s) => s.estado === 'validada_en_linea' && s.cita_en && obsDe(s) === 0);
    const { c, pg, errores } = await nuevo(1280, 900, (d) => {
      const s = d.solicitud.find((x) => x.id === conCitaP.id);
      Object.assign(s, { estado: 'con_observaciones', estado_desde: `${d.fecha_corte}T11:00:00-06:00` });
      const doc = d.documento.find((x) => x.solicitud_id === s.id && x.vigente && x.requisito === 'comprobante_domicilio');
      Object.assign(doc, { estado: 'con_observacion', observacion: 'El comprobante de domicilio original no coincide con el cargado.' });
      d.cita = d.cita.filter((x) => x.solicitud_id !== s.id).concat([{ solicitud_id: s.id, programada_en: `${d.fecha_corte}T10:00:00-06:00`, resultado: 'con_observaciones', atendida_en: `${d.fecha_corte}T11:00:00-06:00`, observacion: 'Comprobante de domicilio: no coincide.' }]);
      return d;
    });
    await pg.goto(BASE + 'index.html');
    await como(pg, conCitaP.solicitante_id);
    await pg.goto(BASE + 'tramites.html');
    await pg.waitForSelector('[data-solicitudes] .ficha [data-oportunidades]');
    comprueba((await texto(pg, '[data-solicitudes] [data-oportunidades]')) === 'Corregir lo que no coincidió en tu cita de cotejo documental no cuenta entre tus oportunidades para corregir.' && !errores.length,
      t('lo que no coincidió en el cotejo no cuenta entre las oportunidades para corregir, y se dice'));
    await c.close();
  }
  // El personal: la revisión de la segunda corrección
  for (const [ancho, alto] of [[390, 844], [1280, 900]]) {
    const { c, pg, errores } = await nuevo(ancho, alto);
    await pg.goto(BASE + `revisar.html?folio=${segunda.folio}`);
    await pg.waitForSelector('#formulario:not([hidden])');
    // En computadora, el aviso grande sólo en «Resultado»; en los demás pasos, la etiqueta «Última oportunidad» junto a la
    // persona (Liber, 22/12/2026). En teléfono, el aviso desde el inicio.
    const avisoTexto = (await pg.textContent('[data-ultima-oportunidad]')) || '';
    const aLaVista = ancho < 1024 ? await pg.isVisible('[data-ultima-oportunidad] .aviso')
      : await pg.isHidden('[data-ultima-oportunidad] .aviso') && await pg.locator('.franja-etiqueta', { hasText: 'Última oportunidad' }).first().isVisible();
    comprueba(aLaVista && /Es la revisión de la segunda corrección: la última oportunidad/.test(avisoTexto)
      && /Si algo sigue con observación, la solicitud se cierra \(«Se agotaron las oportunidades de corrección»\)/.test(avisoTexto),
      t(`${ancho} px: «Revisar» avisa desde el inicio que es la revisión de la segunda corrección, la última oportunidad${ancho < 1024 ? '' : ' (etiqueta junto a la persona; el aviso grande, en «Resultado»)'}`));
    await conAxe(pg, `${ancho} px: «Revisar» con el aviso de la última oportunidad`);
    const k = (await docsRevision(pg)).find((x) => !(datos.documento.find((d) => d.solicitud_id === segunda.id && d.vigente && d.requisito === x) || {}).estado || (datos.documento.find((d) => d.solicitud_id === segunda.id && d.vigente && d.requisito === x) || {}).estado === 'pendiente');
    for (const x of await docsRevision(pg)) if (x !== k && await pg.evaluate((n) => document.getElementById(`decidir_${n}`).value === 'si', x)) await decideDoc(pg, x, 'aceptado');
    await decideDoc(pg, k, 'con_observacion', 'Sigue vencida: carga una identificación vigente.');
    await alPaso(pg, 'Resultado');
    const boton = await pg.$eval('#formulario [data-accion="enviar"]', (b) => [b.textContent.trim(), b.className, b.checkVisibility()]);
    comprueba(boton[0] === 'Cerrar la solicitud' && /btn-peligro-contorno/.test(boton[1]) && boton[2] && await pg.isVisible('[data-cierre]') && /Motivo: «Se agotaron las oportunidades de corrección»/.test(await texto(pg, '[data-cierre]'))
      && !/Enviar las observaciones/.test(await texto(pg, '#formulario section[data-paso]:not([hidden])')),
      t(`${ancho} px: con algo observado, la acción principal del resultado es «Cerrar la solicitud» (con su motivo), no regresar con observaciones`));
    await sinDesborde(pg, t(`${ancho} px: «Revisar», resultado que cierra`));
    await conAxe(pg, `${ancho} px: «Revisar», resultado que cierra`);
    await pg.click('#formulario [data-accion="enviar"]');
    await pg.waitForSelector('dialog.dialogo-confirma[open]');
    const dlg = await texto(pg, 'dialog.dialogo-confirma[open]');
    comprueba(dlg.includes(`¿Cerrar la solicitud ${segunda.folio}?`) && /Motivo: Se agotaron las oportunidades de corrección/.test(dlg) && /iniciar una solicitud nueva de inmediato/.test(dlg) && /Sí, cerrar la solicitud/.test(dlg),
      t(`${ancho} px: «Cerrar la solicitud» pide confirmación, con el motivo ya escrito`));
    await pg.click('dialog.dialogo-confirma[open] [data-r="si"]');
    await pg.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
    const despues = await pg.evaluate((f) => APD.cargar().then((d) => { const s = d.solicitud.find((x) => x.folio === f); return `${s.estado} · ${s.motivo_cierre}`; }), segunda.folio);
    comprueba(/Solicitud cerrada: se agotaron las oportunidades de corrección/.test(await texto(pg, '[data-hecho]:not(.pasos-btn)')) && /Cerrada: sin más oportunidades de corrección/.test(await texto(pg, '[data-estado]'))
      && despues === 'concluida_sin_atender · Se agotaron las oportunidades de corrección', t(`${ancho} px: la solicitud queda cerrada con su motivo, como en la base (${despues})`));
    // La persona ve el cierre y puede iniciar otra
    await como(pg, segunda.solicitante_id);
    await pg.goto(BASE + 'tramites.html');
    await pg.waitForSelector('[data-anteriores] .ficha');
    comprueba(/Motivo del cierre\s*Se agotaron las oportunidades de corrección/.test(await texto(pg, '[data-anteriores] .ficha')) && await pg.locator('main .btn-primario:has-text("Iniciar una solicitud nueva")').count() === 1,
      t(`${ancho} px: la persona ve el cierre con su motivo y «Iniciar una solicitud nueva»`));
    comprueba(!errores.length, t(`${ancho} px: revisión de la segunda corrección sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));
    await c.close();
  }
  // Una revisión que no es la última: sin el aviso y con «Enviar las observaciones a la persona»
  {
    const { c, pg } = await nuevo();
    await pg.goto(BASE + `revisar.html?folio=${reenviada.folio}`);
    await pg.waitForSelector('#formulario:not([hidden])');
    // El documento que se vuelve a decidir (el corregido; lo aceptado antes no se decide otra vez)
    const k = (await docsRevision(pg)).find((x) => x) && await pg.evaluate(() => [...document.querySelectorAll('input[id^="decidir_"]')].find((i) => i.value === 'si').id.slice('decidir_'.length));
    await decideDoc(pg, k, 'con_observacion', 'Corrige el documento.');
    await alPaso(pg, 'Resultado');
    comprueba(await pg.isHidden('[data-ultima-oportunidad]') && (await texto(pg, '#formulario [data-accion="enviar"]')) === 'Enviar las observaciones a la persona' && await pg.isHidden('[data-cierre]'),
      t('la segunda revisión (le queda una oportunidad) no avisa del cierre y regresa con observaciones, como siempre'));
    await c.close();
  }
}

/* Perfil «Directivo» (P201, decisión de Liber del 26/10/2026): su inicio es «Acreditaciones» (lista y ficha) con «Cancelar
   acreditación»; no ve la cola de reposiciones ni sus formularios; su cabecera sólo lleva «Acreditaciones»; está en el menú
   de pruebas. Cancela una vigente y la ficha la registra a su nombre. En teléfono y computadora, con axe. */
async function perfilDirectivo(navegador) {
  const t = (m) => `[directivo] ${m}`;
  const revisaAxe = revisaAxe26(t);
  const porCancelar = datos.acreditacion.filter((a) => !a.cancelada_en && datos.estado_acreditacion[a.numero] === 'vigente' && !(datos.reposicion || []).some((r) => r.acreditacion_id === a.id));
  const conRepos = (datos.reposicion || []).find((r) => r.estado === 'solicitada');
  const aRepos = conRepos && datos.acreditacion.find((a) => a.id === conRepos.acreditacion_id);
  const deDirectivo = datos.acreditacion.find((a) => a.cancelada_por === 'directivo.ficticio');
  comprueba(Boolean(deDirectivo) && datos.estado_acreditacion[deDirectivo.numero] === 'cancelada' && (datos.parametro.find((x) => x.clave === 'perfiles_cancelan_acreditacion') || {}).valor === 'directivo,administracion',
    t('ficticios: una acreditación cancelada por directivo.ficticio; perfiles_cancelan_acreditacion = directivo,administracion'));
  for (const [ancho, alto, donde, k] of [[390, 844, 'teléfono', 0], [1280, 900, 'computadora', 1]]) {
    const { c, page, errores } = await contexto26(navegador, ancho, alto);
    try {
      await page.goto(BASE + 'acreditaciones.html?perfil=directivo');
      await page.waitForSelector('[data-filas] tr');
      const enlaces = await page.$$eval('[data-sesion-personal] nav a', (l) => l.map((a) => [(a.querySelector('.menu-nombre')?.firstChild || a).textContent.trim(), a.getAttribute('aria-current')]));
      // En teléfono las secciones están tras el botón «Menú» (menú lateral, 14/12/2026)
      if (ancho < 1024) await page.click('.menu-abrir');
      comprueba(JSON.stringify(enlaces) === JSON.stringify([['Consulta de trámites', null], ['Grupos', null], ['Acreditaciones', 'page'], ['Configuración', null], ['Ayuda', null]])
        && /Rosa Ejemplo Directiva/.test(await texto26(page, '[data-sesion-personal]')) && /Perfil: directivo/.test(await texto26(page, '[data-sesion-personal]'))
        && await page.isVisible('[data-sesion-personal] a[href="ventanilla.html?perfil=directivo"]') && await page.isVisible('[data-sesion-personal] a[href="grupos.html?perfil=directivo"]'),
        t(`${donde}: su inicio es «Acreditaciones»; la cabecera dice «Perfil: directivo» y lleva «Acreditaciones», «Consulta de trámites», «Grupos», «Configuración» (consulta), «Ayuda» y «Cerrar sesión», a la vista`));
      comprueba(await page.isHidden('[data-reposiciones]') && await page.isVisible('[data-acreditaciones-tabla]'), t(`${donde}: ve la lista de acreditaciones y no la cola de reposiciones`));
      await revisaAxe(page, `${donde}, «Acreditaciones»`);
      await sinDesborde(page, t(`${donde}, «Acreditaciones»`));
      // Abre la ficha desde la lista y cancela
      const a = porCancelar[k];
      await page.fill('#buscar', a.numero);
      await page.waitForFunction((n) => [...document.querySelectorAll('[data-filas] tr')].filter((x) => !x.hidden).length === 1 && document.querySelector('[data-filas] tr:not([hidden])').dataset.numero === n, a.numero);
      await page.click(`[data-filas] tr[data-numero="${a.numero}"] a`);
      await page.waitForURL(/acreditacion\.html\?numero=.*perfil=directivo/);
      await page.waitForSelector('[data-situacion] .estado');
      comprueba(await page.getAttribute('[data-volver]', 'href') === 'acreditaciones.html?perfil=directivo', t(`${donde}: la ficha regresa a su lista con su perfil`));
      await page.click('button:has-text("Cancelar acreditación")');
      await page.waitForSelector('#dlg-cancelar[open]');
      comprueba(await page.evaluate(() => document.activeElement && document.activeElement.id === 'motivo-cancelar'), t(`${donde}: «Cancelar acreditación» abre el diálogo con el foco en el motivo`));
      await revisaAxe(page, `${donde}, diálogo de cancelación`);
      await page.fill('#motivo-cancelar', 'Motivo de la prueba del perfil directivo.');
      await page.fill('#fundamento-cancelar', '[Art. __, fracc. __]');
      await page.click('#dlg-cancelar [data-accion="enviar"]');
      await page.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
      const ficha = await texto26(page, 'main');
      comprueba(/Acreditación cancelada/.test(ficha) && /Rosa Ejemplo Directiva/.test(ficha) && /Motivo de la prueba del perfil directivo/.test(ficha)
        && await page.locator('button', { hasText: 'Cancelar acreditación' }).count() === 0,
        t(`${donde}: el directivo cancela ${a.numero}; la ficha la registra a su nombre, con el motivo`));
      // En la ficha de una acreditación con su reposición por revisar: la ve, pero no revisa el acta ni entrega
      if (aRepos) {
        await page.goto(BASE + `acreditacion.html?numero=${aRepos.numero}&perfil=directivo`);
        await page.waitForSelector('[data-reposicion]:not([hidden])');
        comprueba(await page.isHidden('#acta') && await page.isHidden('#entrega'), t(`${donde}: con una reposición por revisar (${aRepos.numero}), la ve pero no revisa el acta ni entrega`));
      }
      // «Consulta de trámites» con su perfil (respuesta de Liber del 26/10/2026)
      await page.goto(BASE + 'ventanilla.html?perfil=directivo');
      await page.waitForSelector('[data-sesion-personal] a', { state: 'attached' });
      const qp = datos.solicitud.find((s) => s.estado === 'con_observaciones');
      await page.fill('#buscar', qp.folio);
      await page.waitForSelector('[data-resultados] .ficha .btn');
      await page.click('[data-resultados] .ficha .btn');
      await page.waitForSelector('[data-ficha]:not([hidden])');
      comprueba(/Perfil: directivo/.test(await texto26(page, '[data-sesion-personal]')) && await page.getAttribute('[data-sesion-personal] a[href="ventanilla.html?perfil=directivo"]', 'aria-current') === 'page'
        && /Solicitudes en curso/.test(await texto26(page, '[data-ficha]')) && !(await page.$('[data-ficha] form, [data-ficha] .ficha-acciones'))
        && (await page.$$eval('[data-ficha] .ficha-excepciones button', (l) => l.map((x) => x.textContent))).every((x) => x === 'Cancelar la solicitud'),
        t(`${donde}: el directivo usa «Consulta de trámites» (busca y ve la ficha, sin acciones de la persona; sólo las excepciones del trámite, C8) con su perfil en la cabecera`));
      await revisaAxe(page, `${donde}, «Consulta de trámites» del directivo`);
      // Los grupos, sólo de lectura: la lista («Grupos», la misma de todos los perfiles, 16/12/2026) y la ficha
      await page.goto(BASE + 'grupos.html?perfil=directivo');
      await page.waitForSelector('[data-programados="reciben"] tbody tr', { state: 'attached' });
      const acc = await page.$$eval('[data-programados] .arm-prog-acciones a, [data-programados] tbody button', (l) => l.map((x) => x.textContent.trim()));
      comprueba(await texto26(page, '#t-grupos') === 'Grupos' && /Sólo consulta/.test(await texto26(page, '[data-bajada]')) && acc.length > 0 && acc.every((x) => x === 'Ver')
        && await page.isHidden('[data-nuevo-grupo]') && await page.isHidden('.arm-por-asignar') && await page.getAttribute('[data-sesion-personal] a[href="grupos.html?perfil=directivo"]', 'aria-current') === 'page',
        t(`${donde}: «Grupos» del directivo: sin «Nuevo grupo» ni personas por asignar, cada fila sólo con «Ver» (${acc.length} filas)`));
      await revisaAxe(page, `${donde}, «Grupos» del directivo`);
      await sinDesborde(page, t(`${donde}, «Grupos» del directivo`));
      for (const g of [datos.grupo.find((x) => x.estado === 'en_integracion'), datos.grupo.find((x) => x.estado === 'en_curso')]) {
        await page.goto(BASE + `grupo.html?folio=${g.folio}&perfil=directivo`);
        await page.waitForSelector('[data-situacion] .estado');
        await page.waitForTimeout(100);
        const escribe = await page.evaluate(() => [...document.querySelectorAll('main form, main button, main a.btn')].filter((e) => e.checkVisibility()
          && !e.closest('.pestanas-lista, .plegable-titulo, [data-visor]') && !e.matches('.btn-atras, .pestana')).map((e) => (e.textContent || e.id).trim().slice(0, 40)));
        comprueba(!escribe.length && await page.getAttribute('.btn-atras', 'href') === 'grupos.html?perfil=directivo',
          t(`${donde}: la ficha del grupo ${g.folio} (${g.estado}) es de consulta: sin formularios ni botones para cambiarlo${escribe.length ? ' · hay: ' + escribe.join(' | ') : ''}; regresa a «Grupos»`));
        await revisaAxe(page, `${donde}, ficha del grupo ${g.estado} del directivo`);
      }
      comprueba(!errores.length, t(`${donde}: sin errores en la consola${errores.length ? ': ' + errores.slice(0, 2).join(' | ') : ''}`));
    } finally { await c.close(); }
  }
  // El menú de pruebas lo ofrece: el caso «Directivo» y la pantalla en «Ir a otra pantalla»
  const cp = readFileSync(join(raiz, 'sitio/app/casos-prueba.js'), 'utf8');
  comprueba(APD_CASOS_PRUEBA.claves().includes('personal-directivo') && /\['personal-directivo', 'Cancelar una acreditación \(directivo\)', [^\n]*'acreditaciones\.html\?perfil=directivo'\]/.test(cp) && !/perfil=administracion/.test(cp),
    t('menú de pruebas: el caso «Cancelar una acreditación (directivo)» abre «Acreditaciones» con su perfil; ya no hay caso de la administración que cancela'));
  const pr = readFileSync(join(raiz, 'sitio/app/pruebas.js'), 'utf8');
  comprueba(/\['Directivo', \[\['acreditaciones\.html\?perfil=directivo'/.test(pr), t('menú de pruebas: «Directivo» en «Abrir cualquier pantalla»'));
}

/* Cita de cotejo dentro de 20 días hábiles (P205, decisión de Liber del 26/10/2026): al validar en «Revisar» y al dar una
   cita nueva en «Cita de cotejo», el calendario va del siguiente día hábil a 20 días hábiles después (dias_habiles_cita),
   sin sábados ni domingos, y la ayuda dice el rango; un día fuera del rango o en fin de semana se marca. Y P199: «Mis
   trámites» dice hasta cuándo corregir y el plazo de la revisión. */
async function citaVeinteDias(navegador) {
  const t = (m) => `[cita en 20 días] ${m}`;
  const revisaAxe = revisaAxe26(t);
  const corte = datos.fecha_corte;
  const desde = sumaHabilesIso(corte, 1);
  const hasta = sumaHabilesIso(corte, 20);
  const fueraDia = sumaHabilesIso(corte, 21);
  const sabado = (() => { let d = sumaDiasIso(corte, 1); while (new Date(`${d}T12:00:00Z`).getUTCDay() !== 6) d = sumaDiasIso(d, 1); return d; })();
  const porRevisarS = datos.solicitud.find((s) => s.estado === 'enviada' && s.tipo_acreditacion === 'poda' && s.modalidad === 'nueva');
  const pausaHoy = datos.cita.find((x) => x.resultado === 'pendiente' && x.programada_en.startsWith(corte));
  const sCita = pausaHoy && datos.solicitud.find((x) => x.id === pausaHoy.solicitud_id && x.estado === 'validada_en_linea');
  const errorDe = (page) => page.evaluate(() => (document.querySelector('[data-campo="cita_fecha"] .err') || {}).textContent || '');
  const prueba = async (page, donde, desdeAqui) => {
    comprueba(await page.getAttribute('[data-campo="cita_fecha"]', 'data-min') === desdeAqui && await page.getAttribute('[data-campo="cita_fecha"]', 'data-max') === hasta,
      t(`${donde}: el calendario va del ${dma(desdeAqui)} al ${dma(hasta)} (20 días hábiles)`));
    comprueba(new RegExp(`de lunes a viernes, dentro de los 20 días hábiles siguientes: del ${dma(desdeAqui)} al ${dma(hasta)}`, 'i').test(await texto26(page, '#ay-cita_fecha')),
      t(`${donde}: la ayuda de la fecha dice el rango («dentro de los 20 días hábiles siguientes: del ${dma(desdeAqui)} al ${dma(hasta)}»)`));
    await page.fill('#cita_fecha', dma(fueraDia)); await page.press('#cita_fecha', 'Tab');
    await page.waitForFunction(() => document.getElementById('cita_fecha').getAttribute('aria-invalid') === 'true', null, { timeout: 3000 }).catch(() => null);
    comprueba(new RegExp(`posterior al ${dma(hasta)}`).test(await errorDe(page)), t(`${donde}: el día 21 hábil (${dma(fueraDia)}) se marca («…posterior al ${dma(hasta)}»)`));
    await page.fill('#cita_fecha', dma(sabado)); await page.press('#cita_fecha', 'Tab');
    await page.waitForFunction(() => /lunes a viernes|sábado|domingo/i.test((document.querySelector('[data-campo="cita_fecha"] .err') || {}).textContent || ''), null, { timeout: 3000 }).catch(() => null);
    comprueba(/lunes a viernes|sábado|domingo/i.test(await errorDe(page)), t(`${donde}: un sábado dentro del plazo (${dma(sabado)}) se marca`));
    await page.fill('#cita_fecha', dma(hasta)); await page.press('#cita_fecha', 'Tab');
    await page.waitForFunction(() => document.getElementById('cita_fecha').getAttribute('aria-invalid') !== 'true', null, { timeout: 3000 }).catch(() => null);
    comprueba(await page.getAttribute('#cita_fecha', 'aria-invalid') !== 'true' && !(await errorDe(page)).trim(), t(`${donde}: el último día del plazo (${dma(hasta)}) se acepta`));
    await revisaAxe(page, donde);
  };
  for (const [ancho, alto, donde] of [[390, 844, '390 px'], [1280, 900, '1280 px']]) {
    const { c, page, errores } = await contexto26(navegador, ancho, alto);
    try {
      await page.goto(BASE + `revisar.html?folio=${porRevisarS.folio}`);
      await page.waitForSelector('#formulario:not([hidden])');
      await aceptaTodos(page);
      await page.waitForSelector('#cita_fecha', { state: 'visible' });
      await prueba(page, `Revisar a ${donde}`, desde);
      if (sCita) {
        await page.goto(BASE + `cotejo.html?folio=${sCita.folio}`);
        await page.waitForSelector('[data-campo="cita_fecha"][data-min]', { state: 'attached' });
        const minC = await page.getAttribute('[data-campo="cita_fecha"]', 'data-min');
        comprueba(minC === desde && await page.getAttribute('[data-campo="cita_fecha"]', 'data-max') === hasta,
          t(`Cita de cotejo a ${donde}: la cita nueva va del ${dma(desde)} al ${dma(hasta)}`));
        comprueba(new RegExp(`dentro de los 20 días hábiles siguientes: del ${dma(desde)} al ${dma(hasta)}`).test(await page.textContent('#ay-cita_fecha')),
          t(`Cita de cotejo a ${donde}: la ayuda dice el rango`));
      }
      comprueba(!errores.length, t(`${donde}: sin errores en la consola${errores.length ? ': ' + errores.slice(0, 2).join(' | ') : ''}`));
    } finally { await c.close(); }
  }
  // P199: «Mis trámites» dice hasta cuándo corregir (20 días hábiles) y el plazo de la revisión (10 días hábiles)
  const conObsS = datos.solicitud.find((s) => s.estado === 'con_observaciones' && datos.solicitante.some((p) => p.id === s.solicitante_id && p.estado === 'activa'));
  const enviadaS = datos.solicitud.find((s) => s.estado === 'enviada' && datos.solicitante.some((p) => p.id === s.solicitante_id && p.estado === 'activa')
    && !datos.solicitud.some((x) => x.solicitante_id === s.solicitante_id && x.id !== s.id && !FINALES.includes(x.estado)));
  const diaMx = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: ZONA });
  for (const [s, que, dias, texto] of [[conObsS, 'con observaciones', 20, 'Corrige a más tardar el'], [enviadaS, 'en revisión', 10, 'a más tardar el']]) {
    const { c, page, errores } = await contexto26(navegador, 390, 844, s.solicitante_id);
    try {
      await page.goto(BASE + 'tramites.html');
      await page.waitForSelector('[data-solicitudes] .ficha');
      const f = await texto26(page, '[data-solicitudes]');
      const limite = dma(sumaHabilesIso(diaMx(s.estado_desde), dias));
      comprueba(f.includes(limite) && f.includes(texto) && !/Fecha por definir|Pendiente \(P02\)/.test(f),
        t(`«Mis trámites» ${que}: «${texto} ${limite}» (${dias} días hábiles), sin «Fecha por definir»`));
      comprueba(!errores.length, t(`«Mis trámites» ${que}: sin errores en la consola`));
    } finally { await c.close(); }
  }
}

/* Letreros de ayuda (decisión de Liber del 26/10/2026): en el inicio, «Crea tu cuenta» (sólo el primer paso), «Entrar», la
   solicitud (paso de documentos, también al corregir), «Cargar el documento correcto» y «Mis trámites»: uno y sólo uno por
   pantalla, aviso neutro del estándar (no de alerta), con la sede, su dirección y el horario de los parámetros, sin
   teléfono (P132); después de la acción principal, que no se mueve (se mide con y sin el letrero, a 390 y 1280 px), salvo en
   «Crea tu cuenta», donde va al principio del primer paso (Liber, 21/12/2026). */
async function letrerosAyuda(navegador) {
  const t = (m) => `[letreros de ayuda] ${m}`;
  const revisaAxe = revisaAxe26(t);
  const sede = (datos.parametro.find((x) => x.clave === 'sede') || {}).valor;
  const horario = (datos.parametro.find((x) => x.clave === 'informes_horario') || {}).valor;
  const conObsS = datos.solicitud.find((s) => s.estado === 'con_observaciones' && datos.solicitante.some((p) => p.id === s.solicitante_id && p.estado === 'activa'));
  const pausaHoy = datos.cita.find((x) => x.resultado === 'en_pausa' && x.programada_en.startsWith(datos.fecha_corte));
  const sPausa = datos.solicitud.find((x) => x.id === pausaHoy.solicitud_id);
  // [pantalla, dirección, sesión, lo que hay que esperar, la acción principal, el título del letrero, 'arriba' si va al principio]
  const PANTALLAS = [
    ['inicio', 'index.html', null, '.menu-inicio', '.menu-inicio .menu-opcion', '¿Necesitas ayuda?'],
    ['Crea tu cuenta (primer paso)', 'cuenta.html', null, '#formulario[data-formkit="listo"] section[data-paso]:not([hidden])', 'section[data-paso]:not([hidden]) [data-accion="siguiente"]', '¿Necesitas ayuda para crear tu cuenta?', 'arriba'],
    ['Entrar', 'entrar.html', null, '#formulario', '[data-accion="enviar"]', '¿Necesitas ayuda para entrar?'],
    ['solicitud al corregir (documentos)', `solicitud.html?folio=${conObsS.folio}`, conObsS.solicitante_id, 'section[data-titulo="Documentos"]:not([hidden])', 'section[data-paso]:not([hidden]) [data-accion="siguiente"]', '¿Necesitas ayuda con tus documentos?'],
    ['Cargar el documento correcto', `corregir.html?folio=${sPausa.folio}`, sPausa.solicitante_id, '#formulario:not([hidden])', '[data-accion="enviar"]', '¿Necesitas ayuda para corregir tu documento?'],
    ['Mis trámites', 'tramites.html', conObsS.solicitante_id, '[data-solicitudes] .ficha', '[data-solicitudes] .btn-primario', '¿Necesitas ayuda con tu trámite?']
  ];
  for (const [ancho, alto, donde] of [[390, 844, '390 px'], [1280, 900, '1280 px']]) {
    for (const [nombre, url, sesion, listo, accion, titulo, arriba] of PANTALLAS) {
      const d = `${nombre} a ${donde}`;
      const { c, page, errores } = await contexto26(navegador, ancho, alto, sesion);
      try {
        await page.goto(BASE + url);
        await page.waitForSelector(listo);
        await page.waitForTimeout(100);
        const r = await page.evaluate(() => {
          const todos = [...document.querySelectorAll('[data-ayuda]')];
          const vis = todos.filter((e) => e.checkVisibility());
          const e = vis[0];
          return { todos: todos.length, visibles: vis.length, clases: e ? e.className : '', texto: e ? e.textContent.replace(/\s+/g, ' ').trim() : '',
            titulo: e ? (e.querySelector('.aviso-titulo') || {}).textContent : '', rol: e ? e.getAttribute('role') : 'x', icono: e ? (e.querySelector('use') || {}).getAttribute('href') : '' };
        });
        comprueba(r.todos === 1 && r.visibles === 1, t(`${d}: el letrero está y sólo una vez (${r.todos} en la página, ${r.visibles} a la vista)`));
        comprueba(r.titulo === titulo && r.clases === 'aviso' && !r.rol && r.icono === '#i-info',
          t(`${d}: «${r.titulo}», aviso neutro del estándar con el ícono de información, sin rol de alerta`));
        comprueba(r.texto.includes('Pídele ayuda a un familiar, a un amigo o al personal de la Secretaría') && r.texto.includes(`o ve al ${sede}`)
          && r.texto.includes('Canal de Chalco s/n') && r.texto.includes(horario) && r.texto.endsWith('.') && !/\d{2}\s?\d{4}\s?\d{4}|tel[eé]fono|pendiente/i.test(r.texto),
          t(`${d}: dice a quién pedir ayuda y que en el Vivero, con su dirección y su horario, le ayudan; de tú y sin teléfono`));
        // En «Crea tu cuenta» va al principio, antes de la primera pregunta (Liber, 21/12/2026); en las demás, después de la
        // acción principal, que no se mueve
        if (arriba) {
          const orden = await page.evaluate(() => { const a = [...document.querySelectorAll('[data-ayuda]')].find((x) => x.checkVisibility()); const p = a.closest('section'); const c = p.querySelector('.campo');
            return { antesDeCampo: !!(a.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING), justoTrasBajada: a.previousElementSibling && a.previousElementSibling.matches('.bajada') }; });
          comprueba(orden.antesDeCampo && orden.justoTrasBajada, t(`${d}: el letrero va al principio, después del título y antes de la primera pregunta`));
        }
        const y = () => page.evaluate((s) => { const e = [...document.querySelectorAll(s)].find((x) => x.checkVisibility()); return e ? Math.round(e.getBoundingClientRect().top + scrollY) : null; }, accion);
        const con = await y();
        const altoLetrero = await page.evaluate(() => { const e = [...document.querySelectorAll('[data-ayuda]')].find((x) => x.checkVisibility()); const h = Math.round(e.getBoundingClientRect().height); e.remove(); return h; });
        const sin = await y();
        if (!arriba) comprueba(con !== null && con === sin, t(`${d}: la acción principal no se mueve por el letrero (${con} px con él, ${sin} px sin él; el letrero mide ${altoLetrero} px)`));
        await page.goto(BASE + url);
        await page.waitForSelector(listo);
        await revisaAxe(page, d);
        await sinDesborde(page, t(d));
        comprueba(!errores.length, t(`${d}: sin errores en la consola${errores.length ? ': ' + errores.slice(0, 2).join(' | ') : ''}`));
      } finally { await c.close(); }
    }
  }
  // Sólo en el primer paso de «Crea tu cuenta» y en el de documentos de la solicitud; en ninguna otra pantalla de la persona
  const enPaso = (archivo) => { const h = readFileSync(join(raiz, 'sitio', archivo), 'utf8'); const i = h.indexOf('data-ayuda>'); const antes = h.slice(0, i); return (antes.match(/data-titulo="([^"]+)"/g) || []).pop() || ''; };
  comprueba(enPaso('cuenta.html') === 'data-titulo="Quién eres"' && enPaso('solicitud.html') === 'data-titulo="Documentos"',
    t('en «Crea tu cuenta» va en el primer paso («Quién eres») y en la solicitud, en el de documentos'));
  const conLetrero = readdirSync(join(raiz, 'sitio')).filter((f) => f.endsWith('.html') && /\sdata-ayuda>/.test(readFileSync(join(raiz, 'sitio', f), 'utf8'))).sort();
  comprueba(conLetrero.join(',') === 'corregir.html,cuenta.html,entrar.html,index.html,solicitud.html,tramites.html', t(`el letrero está justo en las seis pantallas: ${conLetrero.join(', ')}`));
}

/* ── Acomodo de escritorio, parte B (decisión de Liber del 25/10/2026; docs/diseno-escritorio/DIAGNOSTICO.md 4.3 y 4.4;
   SOLO=escritorio-b) ──
   Inicio del personal (bandeja) y «Grupos» (sus cuatro pasos) a 1366 × 768, 1440 × 900 y 1920 × 1080:
     · lo que queda a la vista sin bajar (criterio de aceptación: en el estado inicial, lo que identifica el caso y la acción
       principal; en la bandeja, los indicadores, las pestañas, la búsqueda y el encabezado de la tabla; en «Grupos», el
       panel «Tu grupo» con el curso y su «Siguiente», y el cupo desde «Quiénes van»);
     · lo fijo: las barras (lo fijo a lo ancho, como el encabezado de la tabla) suman 25 % del alto o menos, arriba y a media
       página (criterio de P177); un lateral fijo (el panel) cabe completo en la ventana;
     · sin desborde horizontal y axe sin violaciones;
   y a 390 × 844, que el orden y el alto sigan como antes (versión 0.70, medidos el 25/10/2026) o mejor: sin indicadores,
   sin lista de pestañas ni panel lateral, y las secciones una debajo de otra en el orden de antes. Además, las pestañas con
   el teclado y desde un enlace, la paginación, «Quitar» del panel (que anuncia «n de 25») y sus botones. */
async function escritorioB(navegador) {
  const t = (m) => `[escritorio B] ${m}`;
  const axe = process.env.AXE ? readFileSync(process.env.AXE, 'utf8') : null;
  if (!axe) console.log('OMITIDO  [escritorio B] axe: falta AXE=<ruta a axe.min.js del estándar>');
  const revisaAxe = async (page, que) => {
    if (!axe) return;
    if (!(await page.evaluate(() => Boolean(window.axe)))) await page.evaluate(axe);
    const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations
      .map((x) => `${x.id} (${x.nodes.length}): ${x.nodes.map((n) => n.html.slice(0, 140)).join(' || ')}`));
    comprueba(!v.length, t(`${que}: axe sin violaciones${v.length ? ': ' + v.join(', ') : ''}`));
  };
  // Lo fijo en la ventana: las barras (unión de sus franjas de alto) y los laterales (angostos y altos), sin el menú de pruebas
  const fijo = (page) => page.evaluate(() => {
    const H = innerHeight, W = innerWidth;
    const franjas = [];
    const laterales = [];
    for (const e of document.querySelectorAll('body *')) {
      const pos = getComputedStyle(e).position;
      if (pos !== 'sticky' && pos !== 'fixed') continue;
      if (e.closest('.menu-pruebas-boton, .menu-pruebas, dialog, #version-sia, .menu-personal') || !e.checkVisibility()) continue;
      const r = e.getBoundingClientRect();
      if (r.bottom <= 0 || r.top >= H || !r.width || !r.height) continue;
      if (r.width <= W * 0.4 && r.height > H * 0.25) laterales.push({ arriba: Math.round(r.top), abajo: Math.round(r.bottom), pegado: Math.abs(r.top - parseFloat(getComputedStyle(e).top)) < 1 });
      else franjas.push([Math.max(0, r.top), Math.min(H, r.bottom)]);
    }
    franjas.sort((a, b) => a[0] - b[0]);
    let suma = 0, fin = -1;
    for (const [a, b] of franjas) { if (b <= fin) continue; suma += b - Math.max(a, fin); fin = b; }
    return { barras: suma / H, laterales, H };
  });
  const enVentana = (page, sel) => page.evaluate((s) => {
    const e = [...document.querySelectorAll(s)].find((x) => x.checkVisibility());
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= innerHeight + 0.5 ? true : `${Math.round(r.top)}–${Math.round(r.bottom)} de ${innerHeight}`;
  }, sel);
  const alto = (page) => page.evaluate(() => document.documentElement.scrollHeight / innerHeight);
  // El panel «Grupo en preparación» con «Siguiente», el único a la vista con el panel fijo (14/12/2026)
  const PANEL = ['#t-tu-grupo', '[data-panel-datos] dd', '[data-panel-siguiente]'];
  const PANTALLAS = [
    // Con la cabecera compacta de la parte A (integración), también la primera fila con su «Revisar», a 1366 × 768
    // A 390 px, 5.16 pantallas desde el 26/10/2026 (antes 6.201): sin registro asistido ya no están sus dos entradas ni la
    // lista de avisos por teléfono; queda la entrada «Consulta de trámites»
    ['bandeja', 'revision.html', '[data-filas] tr', ['[data-indicadores]', '#t-bandeja', '#buscar', '.tabla-bandeja thead', '[data-filas] tr:first-child .btn'], 5.16],
    // 13/12/2026 (bloque 8): con el estándar 1.8.0 los cuatro pasos de «Grupos» crecen de 0.03 a 0.06 pantallas en
    // teléfono, con el mismo marcado del proyecto (antes 4.517, 5.70, 5.24 y 5.18)
    ['grupos · 1 El curso', 'grupos.html?curso=poda-nueva&paso=1', '#paso-curso:not([hidden])', PANEL, 4.57],
    // 13/12/2026 (auditoría 2026-12-12, B2-02): los pasos 2 a 4 crecen un renglón en teléfono porque APD-G-2026-006 ya
    // dice «Terminó el 04/12/2026 · falta cerrarlo» en lugar de «En curso · día 5 de 5» (antes 5.675, 5.224 y 5.161)
    // 5.70 → 5.73 (configuración, 13/12/2026): la semana elegida da el lugar del examen completo (parámetro examen_lugar),
    // no sólo «en el PILARES»: un renglón más en teléfono
    // 5.73 → 5.75 (13/12/2026): el lugar del examen completo (configuración) más los estilos del estándar 1.8.0
    // 5.75 → 5.85 y 5.21 → 5.24 (13/12/2026, mundo de prueba al 9/12): el calendario y los nombres de grupo cruzan de mes
    // («del 30 de noviembre al 4 de diciembre») y ocupan un poco más en los pasos 2 y 4
    ['grupos · 2 La semana', 'grupos.html?curso=poda-nueva&paso=2', '#paso-semana:not([hidden]) .arm-semana', PANEL, 5.85],
    ['grupos · 3 Quiénes van', 'grupos.html?curso=poda-nueva&paso=3', '#paso-personas:not([hidden]) .plan-persona', [...PANEL, '[data-panel-cupo]'], 5.29],
    // En el paso 4 el panel no se ve: el resumen del paso ya lo dice todo (14/12/2026)
    ['grupos · 4 Confirmar', 'grupos.html?curso=dictaminador-nueva&paso=4', '#paso-confirmar:not([hidden]) [data-resumen] .datos', ['#paso-confirmar .titulo-paso'], 5.24]
  ];
  for (const [w, h] of [[1366, 768], [1440, 900], [1920, 1080]]) {
    const ctx = await navegador.newContext({ viewport: { width: w, height: h }, locale: 'es-MX', timezoneId: ZONA });
    // El observador de regiones vivas, sólo para esperar el anuncio de la pestaña inicial antes de «Quitar» (asientaPestanas)
    await ctx.addInitScript(observadorVivas);
    const page = await ctx.newPage();
    const errores = [];
    page.on('pageerror', (e) => errores.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    for (const [nombre, url, listo, aLaVista] of PANTALLAS) {
      const d = `${nombre} a ${w} × ${h}`;
      await page.goto(BASE + url);
      await page.waitForSelector(listo);
      await page.waitForTimeout(150);
      const fuera = [];
      for (const sel of aLaVista) { const r = await enVentana(page, sel); if (r !== true) fuera.push(`${sel}: ${r === null ? 'no se ve' : r}`); }
      comprueba(!fuera.length, t(`${d}: a la vista sin bajar (${aLaVista.join(', ')})${fuera.length ? ' · fuera: ' + fuera.join('; ') : ''}`));
      for (const [donde, y] of [['arriba', 0], ['a media página', 0.5]]) {
        await page.evaluate((f) => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * f), y);
        await page.waitForTimeout(50);
        const f = await fijo(page);
        // Un lateral mide a lo más el alto de la ventana; ya pegado arriba, cabe completo
        const mal = f.laterales.filter((l) => l.abajo - l.arriba > f.H + 0.5 || (l.pegado && (l.arriba < 0 || l.abajo > f.H + 0.5)));
        comprueba(f.barras <= 0.25 && !mal.length, t(`${d}, ${donde}: lo fijo a lo ancho ocupa ${Math.round(f.barras * 100)} % del alto (25 % o menos) y el lateral fijo cabe en la ventana${mal.length ? ': ' + JSON.stringify(mal) : ''}`));
      }
      await page.evaluate(() => window.scrollTo(0, 0));
      await sinDesborde(page, t(d));
      await revisaAxe(page, d);
    }
    // Sin pestañas (Liber, 15/12/2026: «Consulta de trámites» está en el menú lateral); los indicadores y la cuenta del título
    if (w === 1440) {
      await page.goto(BASE + 'revision.html');
      await page.waitForSelector('[data-filas] tr');
      const enviadas = datos.solicitud.filter((x) => x.estado === 'enviada').length;
      comprueba(!(await page.$('[role="tablist"]')) && !(await page.$('#panel-consulta')) && await page.isVisible('#t-bandeja')
        && (await page.textContent('#t-bandeja')) === `Pendientes de revisión documental (${enviadas})`,
      t('bandeja: sin pestañas ni «Consulta de trámites»; el título se ve y lleva la cuenta'));
      const ind = (await page.textContent('[data-indicadores]')).replace(/\s+/g, ' ').trim();
      comprueba(new RegExp(`^Por revisar ${enviadas} `).test(ind) && /Citas de hoy \d+ /.test(ind) && !/Avisos por teléfono/.test(ind) && /En espera de grupo \d+ en \d curso/.test(ind),
        t(`bandeja: los indicadores («${ind}»)`));
      comprueba((await page.$$('.indicador-inicio')).length === 3, t('bandeja: tres indicadores (sin «Avisos por teléfono»)'));
      // «Llegó a revisión» es la tercera columna desde que se quitó el folio (Liber, 21/12/2026)
      const orden = await page.$$eval('[data-filas] tr', (trs) => trs.map((tr) => tr.children[2].textContent.split('/').reverse().join('')));
      comprueba(orden.every((x, i) => !i || orden[i - 1] <= x), t('bandeja: de la que más espera a la más reciente, sin excepciones'));
      // «Qué revisar» en cada documento (Liber, 15/12/2026): lo que debe coincidir primero, con el valor en su renglón
      const sol44 = datos.solicitud.find((x) => x.folio === 'APD-S-2026-00044');
      const per44 = datos.solicitante.find((x) => x.id === sol44.solicitante_id);
      await page.goto(BASE + 'revisar.html?folio=APD-S-2026-00044');
      await page.waitForSelector('#formulario:not([hidden])');
      const qr = await page.$eval('[data-doc="identificacion_oficial"] [data-que-revisar]', (e) => ({
        valor: e.querySelector('.que-revisar-dato .que-revisar-valor')?.textContent,
        bloque: getComputedStyle(e.querySelector('.que-revisar-valor')).display,
        items: e.querySelectorAll('li').length }));
      comprueba(qr.valor === [per44.nombre, per44.primer_apellido, per44.segundo_apellido].filter(Boolean).join(' ').toUpperCase() && qr.bloque === 'block' && qr.items === 3 && !(await page.$('.cotejar-con')),
        t(`Revisar: «Qué revisar» de la identificación con el nombre en su renglón y dos reglas (${JSON.stringify(qr)})`));
      const desde = await page.textContent('[data-doc="comprobante_domicilio"] [data-desde-tres-meses]');
      comprueba(/^\d{2}\/\d{2}\/\d{4}$/.test(desde), t(`Revisar: el comprobante de domicilio dice desde qué fecha se acepta (${desde})`));
      comprueba(await page.isHidden('[data-paginacion]'), t('bandeja: con 25 solicitudes o menos no hay paginación'));
      // «Grupos»: «Siguiente» y «Atrás» sólo en el panel (los del paso no se ven), sin lista de elegidas con «Quitar»
      // (14/12/2026); en el paso 4 el panel no se ve y «Crear el grupo» va abajo; marcar en la lista anuncia «n de 25»
      await page.goto(BASE + 'grupos.html?curso=poda-nueva&paso=3');
      await page.waitForSelector('#paso-personas:not([hidden]) .plan-persona');
      await asientaPestanas(page);
      comprueba(await page.isVisible('[data-panel-siguiente]') && await page.isVisible('[data-panel-atras]') && await page.isHidden('#paso-personas [data-accion="siguiente"]')
        && (await page.$$('[data-panel-grupo] [data-quitar]')).length === 0 && /Límite del grupo\s*25/.test(await page.textContent('[data-panel-cupo]')),
      t('grupos: «Siguiente» y «Atrás» sólo en el panel, con el cupo y sin lista de «Quitar»'));
      const folio = await page.getAttribute('.plan-casilla', 'value');
      await page.uncheck(`.plan-casilla[value="${folio}"]`);
      await page.evaluate(() => { document.querySelector('[data-anuncios]').textContent = ''; });
      await page.check(`.plan-casilla[value="${folio}"]`);
      await page.waitForFunction(() => /de 25 lugares/.test((document.querySelector('[data-anuncios]') || {}).textContent || '')).catch(() => {});
      comprueba(/de 25 lugares/.test(await page.textContent('[data-anuncios]')), t('grupos: marcar en la lista anuncia «n de 25»'));
      // Filtro por organización: deja sólo las filas y bloques de esa organización
      const org = await page.$eval('#filtro_org option:nth-child(2)', (o) => o.value);
      await page.selectOption('#filtro_org', org);
      comprueba(await page.$$eval('[data-personas] li[data-org]', (l, o) => l.filter((x) => x.checkVisibility()).every((x) => x.dataset.org === o) && l.some((x) => x.checkVisibility()), org),
        t(`grupos: el filtro por organización deja sólo «${org}»`));
      // Al paso 4, con un curso sin combinado abierto (en poda nueva, G-004 y G-005 tienen lugares: combinado_con_lugares)
      await page.goto(BASE + 'grupos.html?curso=dictaminador-nueva&paso=3');
      await page.waitForSelector('#paso-personas:not([hidden]) .plan-persona');
      await asientaPestanas(page);
      await page.click('[data-panel-siguiente]');
      await page.waitForSelector('#paso-confirmar:not([hidden])');
      comprueba(await page.isHidden('[data-panel-grupo]') && await page.isVisible('#paso-confirmar [data-armar="crear"]') && await page.evaluate(() => document.activeElement.matches('#paso-confirmar .titulo-paso')),
        t('grupos: «Siguiente» del panel lleva al paso 4 con el foco en su título; ahí el panel no se ve y «Crear el grupo» va abajo'));
      // El tablero (14/12/2026; 17/12/2026): primero «Grupos por completar», luego los cuatro cursos, y las pestañas «En curso»
      // y «Terminados»; con lugares libres, «Nuevo grupo» se ve secundario y cada curso con grupo abierto enlaza a ellos
      await page.goto(BASE + 'grupos.html');
      await page.waitForSelector('[data-tablero] .arm-tab');
      const arriba = await page.evaluate(() => document.querySelector('#programados').getBoundingClientRect().top < document.querySelector('.arm-por-asignar').getBoundingClientRect().top);
      comprueba(await page.isHidden('#panel-armar') && (await page.$$('[data-tablero] .arm-tab')).length === 4 && await page.isVisible('[data-programados="reciben"] table') && arriba
        && (await page.textContent('#t-programados')) === 'Grupos por completar' && !(await page.$('#pe-programados')),
        t('grupos: al entrar, «Grupos por completar» con su tabla arriba de los cuatro cursos; el paso a paso no se ve'));
      comprueba(await page.$eval('[data-nuevo-grupo]', (a) => a.classList.contains('btn-secundario') && !a.classList.contains('btn-primario'))
        && /2 grupos de este curso tienen 45 lugares libres: complétalos primero/.test(await page.textContent('[data-tablero-curso="poda-nueva"]'))
        && (await page.getAttribute('[data-tablero-curso="poda-nueva"] a', 'href')) === '#programados',
        t('grupos: con lugares libres, «Nuevo grupo» es secundario y el curso dice «complétalos primero» con enlace a la tabla'));
      await page.click('#pe-en-curso');
      comprueba(await page.isVisible('[data-programados="en-curso"] table') && await page.isVisible('[data-programados="reciben"] table'), t('grupos: la pestaña «En curso» muestra su tabla; «Grupos por completar» sigue arriba'));
      await page.click('#pe-terminados');
      comprueba(await page.isVisible('[data-terminados-lista] li'), t('grupos: la pestaña «Terminados» se ve abierta'));
    }
    comprueba(!errores.length, t(`${w} × ${h}: sin errores en la consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
    await ctx.close();
  }
  // Teléfono: como antes (orden y alto de la versión 0.70, o mejor)
  const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-MX', timezoneId: ZONA, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  for (const [nombre, url, listo, , antes] of PANTALLAS) {
    await page.goto(BASE + url);
    await page.waitForSelector(listo);
    await page.waitForTimeout(150);
    const a = await alto(page);
    const orden = await page.evaluate(() => {
      const y = (s) => { const e = document.querySelector(s); return e && e.checkVisibility() ? e.getBoundingClientRect().top + scrollY : null; };
      const sinEscritorio = ['[data-indicadores]', '.pestanas-lista', '[data-panel-grupo]', '.espera-cabeza', '[data-filtro-org]'].every((s) => y(s) === null);
      if (document.querySelector('#panel-solicitudes')) return sinEscritorio && y('#t-bandeja') < y('#buscar');
      const paso = [...document.querySelectorAll('#armar [data-paso]')].findIndex((s) => !s.hidden) + 1;
      // El paso a paso va en su propia vista (14/12/2026): sin los grupos debajo
      return sinEscritorio && y('#panel-armar') !== null && y('#programados') === null && (paso === 1 || y('[data-eleccion]') < y('#armar'));
    });
    comprueba(a <= antes + 0.02 && orden, t(`${nombre} a 390 px: mide ${a.toFixed(2)} pantallas (antes ${antes}) y conserva su orden, sin lo de escritorio`));
    await sinDesborde(page, t(`${nombre} a 390 px`));
    await revisaAxe(page, `${nombre} a 390 px`);
  }
  await ctx.close();
}

/* ── Decisiones de Liber del 26/10/2026 (SOLO=consulta, SOLO=ayuda, SOLO=directivo, SOLO=cita20) ──
   Sin registro asistido: la ventanilla queda como «Consulta de trámites», consulta general del personal de revisión y
   cotejo; letreros de ayuda para la persona solicitante; perfil «Directivo» (P201) y la cita de cotejo dentro de 20 días
   hábiles (P205). En teléfono (390 px) y computadora (1280 px), con axe, sin desborde y sin errores en la consola. */
const axeDel26 = process.env.AXE ? readFileSync(process.env.AXE, 'utf8') : null;
function revisaAxe26(t) {
  return async (page, que) => {
    if (!axeDel26) return;
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));
    if (!(await page.evaluate(() => Boolean(window.axe)))) await page.evaluate(axeDel26);
    const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations
      .map((x) => `${x.id} (${x.nodes.length}): ${x.nodes.map((n) => n.html.slice(0, 160)).join(' || ')}`));
    comprueba(!v.length, t(`${que}: axe sin violaciones${v.length ? ': ' + v.join(', ') : ''}`));
  };
}
async function contexto26(navegador, ancho, alto, sesion) {
  const movil = ancho < 600;
  const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil, reducedMotion: 'reduce' });
  if (sesion) await c.addInitScript((id) => { try { if (!sessionStorage.getItem('prueba.sesion')) { localStorage.setItem('apd.sesion', JSON.stringify({ id })); sessionStorage.setItem('prueba.sesion', '1'); } } catch (e) { /* sin almacenamiento */ } }, sesion);
  const page = await c.newPage();
  const errores = [];
  page.on('pageerror', (e) => errores.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
  return { c, page, errores };
}
const texto26 = async (page, sel) => ((await page.textContent(sel)) || '').replace(/\s+/g, ' ').trim();

/* «Consulta de trámites» (ventanilla.html): busca por CURP, nombre, folio o expediente; dice en qué va y qué sigue, de tú y
   con lo de «Mis trámites»; sin cuentas asistidas, avisos por teléfono ni carga por el personal. Y que las piezas del
   registro asistido ya no están. */
/* ── Cifras de grupos (auditoría 2026-12-12, bloque 3; SOLO=cifras) ──
   B2-01: una fecha sin hora («2026-09-30») se leía como medianoche UTC y la espera contaba un día menos; con 14, 15 y 16
   días exactos la pantalla debe decir lo mismo que la base (la alerta de dias_alerta_espera empieza en 15).
   B2-02: «Grupos», «Capacitación» y la ficha dicen lo mismo de cada grupo confirmado o en curso, según la fecha. */
async function cifrasGrupos(navegador) {
  const t = (m) => `[cifras de grupos] ${m}`;
  for (const zona of [ZONA, 'UTC']) {
    const c2 = await navegador.newContext({ timezoneId: zona, locale: 'es-MX', viewport: { width: 1280, height: 900 } });
    const pg = await c2.newPage();
    const errores = [];
    pg.on('pageerror', (e) => errores.push(String(e)));
    await pg.goto(BASE + 'grupos.html');
    await pg.waitForFunction(() => window.APD_PERSONAL && window.APD);
    const r = await pg.evaluate(() => ['2026-11-25', '2026-11-24', '2026-11-23', '2026-12-09', '2026-11-25T07:00:00Z', '2026-11-25T23:30:00-06:00']
      .map((d) => APD_PERSONAL.espera(d, '2026-12-09').n));
    comprueba(JSON.stringify(r) === JSON.stringify([14, 15, 16, 0, 14, 14]),
      t(`${zona}: 14, 15 y 16 días exactos al 09/12 (fecha sin hora) y la fecha con hora en la de la Ciudad (${r.join(', ')})`));
    comprueba(errores.length === 0, t(`${zona}: sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));
    await c2.close();
  }
  // Las personas en espera con 14, 15 y 16 días (lista desde el 25, 24 y 23/11, por la mañana; corte 09/12): la alerta
  // del paso 1 y la fila de la espera cuentan lo mismo que la base (bandeja_demanda.dias_espera)
  const borde = JSON.parse(JSON.stringify(datos));
  const enEspera = borde.solicitud.filter((s) => s.estado === 'lista_para_curso' && s.tipo_acreditacion === 'poda' && s.modalidad === 'nueva')
    .sort((a, b) => a.folio.localeCompare(b.folio));
  comprueba(enEspera.length >= 3, t(`hay al menos 3 personas en espera de poda de primera vez (${enEspera.length})`));
  if (enEspera.length >= 3) {
    // Las demás, recientes, para que la alerta cuente sólo a estas
    enEspera.forEach((s) => { s.lista_para_curso_en = s.estado_desde = '2026-12-08T10:30:00-06:00'; });
    ['2026-11-25', '2026-11-24', '2026-11-23'].forEach((f, k) => { enEspera[k].lista_para_curso_en = enEspera[k].estado_desde = `${f}T10:30:00-06:00`; });
    for (const zona of [ZONA, 'UTC']) {
      const c3 = await navegador.newContext({ timezoneId: zona, viewport: { width: 1280, height: 900 } });
      await c3.route('**/datos/ficticios.json*', (x) => x.fulfill({ body: JSON.stringify(borde), contentType: 'application/json' }));
      const p3 = await c3.newPage();
      await p3.goto(BASE + 'grupos.html');
      await listoGrupos(p3);
      const cuenta = await p3.evaluate(async (folios) => {
        const d = await APD.cargar();
        const l = APD_PERSONAL.enEspera(d, 'poda', 'nueva');
        return folios.map((f) => { const x = l.find((y) => y.s.folio === f); return x ? [x.dias, x.prioritaria] : null; });
      }, enEspera.slice(0, 3).map((s) => s.folio));
      const alerta = ((await p3.textContent('[data-espera-curso="poda-nueva"]')) || '').replace(/\s+/g, ' ');
      comprueba(JSON.stringify(cuenta) === JSON.stringify([[14, false], [15, true], [16, true]]) && /2 esperan 15 días o más/.test(alerta),
        t(`${zona}: espera de grupo con 14 días sin alerta; con 15 y 16, prioritarias, y el paso 1 cuenta 2 (${JSON.stringify(cuenta)}; «${alerta}»)`));
      await c3.close();
    }
  }
  // La situación de los grupos: APD-G-2026-006 (del 30/11 al 4/12) sigue «en curso» el 9/12; APD-G-2026-004, confirmado
  // para empezar el 9/12 (su primer día) y, en otra prueba, el 7/12 (ya debió empezar)
  for (const [inicio004, esperado004, falta004] of [['2026-12-09', /Confirmado · empieza hoy/, /—/], ['2026-12-07', /Confirmado · no inició/, /Iniciarlo o cancelarlo/]]) {
    const v = JSON.parse(JSON.stringify(datos));
    Object.assign(v.grupo.find((g) => g.folio === 'APD-G-2026-004'), { estado: 'confirmado', fecha_inicio: inicio004, hora_entrada: '09:00:00', instructor: 'instructor2.ficticio' });
    const c4 = await navegador.newContext({ timezoneId: ZONA, viewport: { width: 1280, height: 900 } });
    await c4.route('**/datos/ficticios.json*', (x) => x.fulfill({ body: JSON.stringify(v), contentType: 'application/json' }));
    const p4 = await c4.newPage();
    const errores = [];
    p4.on('pageerror', (e) => errores.push(String(e)));
    p4.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    const limpio = async (sel) => ((await p4.textContent(sel)) || '').replace(/\s+/g, ' ').trim();
    await p4.goto(BASE + 'grupos.html?curso=poda-nueva');
    await listoGrupos(p4);
    await aProgramados(p4);
    const g006 = await limpio('[data-programados] tr[data-grupo="APD-G-2026-006"]');
    const g004 = await limpio('[data-programados] tr[data-grupo="APD-G-2026-004"]');
    const g003 = await limpio('[data-programados] tr[data-grupo="APD-G-2026-003"]');
    // La misma tabla con el perfil de Capacitación (desde el 16/12/2026 ya no tiene página propia)
    await p4.goto(BASE + 'grupos.html?curso=poda-nueva&perfil=capacitacion');
    await listoGrupos(p4);
    await aProgramados(p4);
    const k006 = await limpio('[data-programados] tr[data-grupo="APD-G-2026-006"]');
    const k004 = await limpio('[data-programados] tr[data-grupo="APD-G-2026-004"]');
    const k003 = await limpio('[data-programados] tr[data-grupo="APD-G-2026-003"]');
    await p4.goto(BASE + 'grupo.html?folio=APD-G-2026-006&perfil=capacitacion');
    await p4.waitForFunction(() => document.querySelector('[data-situacion]') && document.querySelector('[data-situacion]').textContent.trim());
    const f006 = await limpio('[data-situacion]');
    await p4.goto(BASE + 'grupo.html?folio=APD-G-2026-004&perfil=revision');
    await p4.waitForFunction(() => document.querySelector('[data-situacion]') && document.querySelector('[data-situacion]').textContent.trim());
    const f004 = await limpio('[data-situacion]');
    const cuerpo004 = await limpio('main');
    const termino = /Terminó el 04\/12\/2026 · falta cerrarlo/;
    comprueba([g006, k006, f006].every((x) => termino.test(x) && !/día 5 de 5/.test(x)),
      t(`${inicio004}: APD-G-2026-006 dice «Terminó el 04/12/2026 · falta cerrarlo» en «Grupos» (con los dos perfiles) y su ficha («${f006}»)`));
    comprueba([g003, k003].every((x) => /En curso · día 3 de 5/.test(x)), t(`${inicio004}: APD-G-2026-003 (desde el 12/10) dice «En curso · día 3 de 5» en las dos tablas`));
    comprueba([g004, k004, f004].every((x) => esperado004.test(x)) && falta004.test(g004) && !/Otra semana/.test(g004),
      t(`${inicio004}: APD-G-2026-004 confirmado dice lo mismo en las tres pantallas («${f004}»; en «Grupos»: «${g004}»)`));
    comprueba(!/El curso ya empezó/.test(cuerpo004) && /ya no recibe personas: las recibió hasta el 08\/12\/2026|ya no recibe personas: las recibió hasta el 06\/12\/2026/.test(cuerpo004),
      t(`${inicio004}: la ficha del confirmado dice hasta cuándo recibió personas, no «El curso ya empezó»`));
    comprueba(errores.length === 0, t(`${inicio004}: sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));
    await c4.close();
  }
}
/* ── Reglas de la base en la versión de prueba (auditoría 2026-12-12, bloque 4; SOLO=reglas4) ──
   E2-04: la renovación de una acreditación cancelada no se emite, y la verificación pública no la muestra «Vigente». */
async function reglasNavegador(navegador) {
  const t = (m) => `[reglas en el navegador] ${m}`;
  const v = JSON.parse(JSON.stringify(datos));
  const s = v.solicitud.find((x) => x.modalidad === 'renovacion' && x.estado === 'lista_para_curso' && x.acreditacion_anterior_id
    && ['vigente', 'por_vencer'].includes(v.estado_acreditacion[(v.acreditacion.find((a) => a.id === x.acreditacion_anterior_id) || {}).numero]));
  const anterior = s && v.acreditacion.find((a) => a.id === s.acreditacion_anterior_id);
  comprueba(Boolean(s && anterior), t(`hay una renovación con su acreditación anterior vigente (${s && s.folio}, ${anterior && anterior.numero})`));
  if (!s || !anterior) return;
  s.estado = 'aprobada';
  const c = await navegador.newContext({ timezoneId: ZONA, viewport: { width: 1280, height: 900 } });
  await c.route('**/datos/ficticios.json*', (x) => x.fulfill({ body: JSON.stringify(v), contentType: 'application/json' }));
  const pg = await c.newPage();
  const errores = [];
  pg.on('pageerror', (e) => errores.push(String(e)));
  await pg.goto(BASE + 'verificar.html');
  await pg.waitForFunction(() => window.APD && window.APD_ARCHIVOS_PRUEBA);
  const r = await pg.evaluate(async ([folio, numero]) => {
    const A = window.APD_ARCHIVOS_PRUEBA;
    A.guardaEventoAcreditacion({ tipo: 'cancelar', numero, motivo: 'Motivo de la prueba automática.', fundamento: '[Art. __, fracc. __]', perfil: 'directivo', por: 'directivo.ficticio', en: '2026-12-13T10:00:00.000Z' });
    A.guardaEventoAcreditacion({ tipo: 'emitida', folio, por: 'emision.prueba', en: '2026-12-13T10:05:00.000Z' });
    const d = await APD.cargar();
    const sol = d.solicitud.find((x) => x.folio === folio);
    const nuevas = d.acreditacion.filter((a) => a.solicitud_id === sol.id);
    return { estado: sol.estado, emitidas: nuevas.length, anterior: d.estado_acreditacion[numero],
      vigentesNuevas: d.verificacion_publica.filter((x) => x.situacion === 'Vigente' && nuevas.some((a) => a.numero === x.numero)).length };
  }, [s.folio, anterior.numero]);
  comprueba(r.anterior === 'cancelada' && r.emitidas === 0 && r.vigentesNuevas === 0 && r.estado !== 'acreditada',
    t(`E2-04: cancelada la anterior, la renovación aprobada no se emite ni aparece vigente en la verificación (${JSON.stringify(r)})`));
  comprueba(errores.length === 0, t(`sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));
  await c.close();
}
async function consultaTramite(navegador) {
  const t = (m) => `[consultar un trámite] ${m}`;
  const revisaAxe = revisaAxe26(t);
  const conObsP = datos.solicitante.find((p) => p.estado === 'activa' && datos.solicitud.some((s) => s.solicitante_id === p.id && s.estado === 'con_observaciones'));
  const sObs = datos.solicitud.find((s) => s.solicitante_id === conObsP.id && s.estado === 'con_observaciones');
  const conCitaP = datos.solicitante.find((p) => datos.solicitud.some((s) => s.solicitante_id === p.id && s.estado === 'validada_en_linea' && citaSencilla(s)));
  const migrada = datos.solicitante.find((p) => p.estado === 'sin_activar');
  // Auditoría 2026-12-12: una credencial ya entregada, una acreditación del registro anterior sin solicitudes y cuántas
  // personas tienen «EJEMPLO» en el nombre (recálculo propio, sin el código de la pantalla)
  const entregada = datos.acreditacion.find((a) => a.entregada_en && a.estado !== 'cancelada' && a.origen !== 'kobo');
  const kobo = datos.acreditacion.find((a) => a.origen === 'kobo' && a.estado !== 'cancelada' && !datos.solicitud.some((s) => s.solicitante_id === a.solicitante_id));
  const muchos = datos.solicitante.filter((p) => [p.nombre, p.primer_apellido, p.segundo_apellido].join(' ').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes('EJEMPLO')).length;
  comprueba(Boolean(conObsP && sObs && conCitaP && migrada) && !datos.solicitante.some((p) => 'registro_asistido_en' in p || 'activada_en' in p)
    && !('aviso_telefono' in datos) && !datos.solicitud.some((s) => 'capturada_por' in s) && datos.solicitante.every((p) => p.correo),
    t('los ficticios ya no traen cuentas asistidas, avisos por teléfono ni solicitudes capturadas por el personal; toda cuenta tiene correo'));
  for (const [ancho, alto, donde] of [[390, 844, 'teléfono'], [1280, 900, 'computadora']]) {
    const { c, page, errores } = await contexto26(navegador, ancho, alto);
    try {
      // Las piezas del registro asistido ya no existen
      const r = await page.goto(BASE + 'asistido.html');
      comprueba(r && r.status() === 404, t(`${donde}: asistido.html ya no existe (${r && r.status()})`));
      errores.length = 0; // el 404 de esa página no es un error de las pantallas
      await page.goto(BASE + 'ventanilla.html');
      await page.waitForSelector('[data-sesion-personal] a', { state: 'attached' });
      comprueba(await page.title() === 'Consulta de trámites · Personal · Acreditaciones de arbolado urbano' && await texto26(page, '#t-ventanilla') === 'Consulta de trámites'
        && !/asistid|ventanilla/i.test(await texto26(page, 'main')),
        t(`${donde}: la página se llama «Consulta de trámites» y no dice «asistido» ni «ventanilla»`));
      comprueba(await page.getAttribute('[data-sesion-personal] a[href="ventanilla.html"]', 'aria-current') === 'page'
        && await texto26(page, '[data-sesion-personal] a[href="ventanilla.html"]') === 'Consulta de trámites',
        t(`${donde}: la cabecera del personal lleva a «Consulta de trámites» y la marca como la página actual`));
      await revisaAxe(page, `${donde}, sin búsqueda`);
      // Por CURP, por nombre y por folio
      for (const [que, q] of [['CURP', conObsP.curp], ['nombre', `${conObsP.nombre} ${conObsP.primer_apellido}`], ['folio', sObs.folio]]) {
        await page.fill('#buscar', q);
        await page.waitForFunction((n) => [...document.querySelectorAll('[data-resultados] .ficha-titulo')].some((h) => h.textContent.includes(n)), conObsP.nombre);
        bien(t(`${donde}: encuentra a la persona por ${que}`));
      }
      await page.click('[data-resultados] .ficha .btn');
      await page.waitForSelector('[data-ficha]:not([hidden])');
      const f = await texto26(page, '[data-ficha]');
      comprueba(/Cuenta en línea/.test(f) && /Acreditaciones/.test(f) && /Solicitudes en curso/.test(f) && /Corrige/.test(f) && f.includes(conObsP.correo),
        t(`${donde}: la ficha trae sus acreditaciones y sus solicitudes con la tarjeta de «Mis trámites» (qué corregir, de tú) y el correo de la persona`));
      comprueba(!/teléfono pendiente|avisos? por teléfono|Registro asistido|en el Vivero/i.test(f) && !(await page.$('[data-ficha] a[href*="asistida"], [data-ficha] .ficha-acciones')),
        t(`${donde}: sin avisos por teléfono, sin «registro asistido» y sin acciones para cargar por la persona (las excepciones del trámite, C8, van aparte)`));
      comprueba(await page.evaluate(() => document.activeElement && document.activeElement.matches('[data-ficha-nombre]')), t(`${donde}: «Ver su trámite» lleva el foco al nombre de la persona`));
      await revisaAxe(page, `${donde}, con la ficha`);
      await sinDesborde(page, t(`${donde}, con la ficha`));
      // Con cita y del registro anterior
      await page.goto(BASE + `ventanilla.html?persona=${encodeURIComponent(conCitaP.id)}`);
      await page.waitForSelector('[data-ficha]:not([hidden])');
      comprueba(/Cita de cotejo/.test(await texto26(page, '[data-ficha-tramites]')), t(`${donde}: con su cita, dice cuándo es y qué llevar`));
      // Lo mismo que «Mis trámites» (auditoría 2026-12-12, C1-01 y C1-02): la credencial ya entregada no se manda a recoger y
      // la acreditación del registro anterior se ve, aunque no tenga solicitudes
      if (entregada) {
        await page.goto(BASE + `ventanilla.html?persona=${encodeURIComponent(entregada.solicitante_id)}`);
        await page.waitForSelector('[data-ficha]:not([hidden])');
        const fe = await texto26(page, '[data-ficha-tramites]');
        comprueba(/Recogiste tu credencial/.test(fe) && !/Recoge tu credencial en persona/.test(fe) && /Vigente|Por vencer|Vencida/.test(fe),
          t(`${donde}: con la credencial ya entregada dice «Recogiste tu credencial» y muestra su acreditación (C1-01)`));
      }
      await page.goto(BASE + `ventanilla.html?persona=${encodeURIComponent(kobo.solicitante_id)}`);
      await page.waitForSelector('[data-ficha]:not([hidden])');
      const fk = await texto26(page, '[data-ficha-tramites]');
      comprueba(fk.includes(kobo.numero) && /Registro anterior de la Secretaría/.test(fk) && !/No tiene solicitudes\./.test(fk) && !(await page.$('[data-ficha-tramites] .ficha-acciones, [data-ficha-tramites] a.btn, [data-ficha-tramites] button')),
        t(`${donde}: la acreditación del registro anterior se ve en la ficha, sin los botones de la persona (C1-02)`));
      // La búsqueda dice cuántas coinciden aunque se muestren 10 (C1-03), y se conserva al recargar sin ir en la dirección (C4-02, F2-02)
      await page.goto(BASE + 'ventanilla.html');
      await page.fill('#buscar', 'EJEMPLO');
      await page.waitForFunction(() => /coinciden|encontrad/.test(document.querySelector('[data-cuenta]').textContent));
      const cuenta = await texto26(page, '[data-cuenta]');
      const n = Number((cuenta.match(/^(\d+) personas coinciden; se muestran las primeras 10\./) || [])[1]);
      comprueba(n === muchos && await page.locator('[data-resultados] > li').count() === 10 && /APD-S-|Sin solicitudes/.test(await texto26(page, '[data-resultados]')),
        t(`${donde}: «EJEMPLO» dice que coinciden ${muchos} y muestra 10, con folio y estado (C1-03; dice «${cuenta}»)`));
      await page.click('[data-resultados] .ficha .btn');
      await page.waitForSelector('[data-ficha]:not([hidden])');
      const nombreAbierto = await texto26(page, '[data-ficha-nombre]');
      await page.reload();
      await page.waitForSelector('[data-ficha]:not([hidden])');
      comprueba(await page.inputValue('#buscar') === 'EJEMPLO' && await texto26(page, '[data-ficha-nombre]') === nombreAbierto && !/buscar=|EJEMPLO/i.test(page.url()) && /persona=/.test(page.url()),
        t(`${donde}: al recargar siguen la búsqueda y la persona abierta; la búsqueda no va en la dirección (C4-02, F2-02)`));
      await page.goto(BASE + `ventanilla.html?persona=${encodeURIComponent(migrada.id)}`);
      await page.waitForSelector('[data-ficha]:not([hidden])');
      comprueba(/Registro anterior · sin cuenta en línea/.test(await texto26(page, '[data-ficha-datos]')), t(`${donde}: la persona del registro anterior sin activar se dice así`));
      // Su entrada: en el menú del personal (desde el 15/12/2026 ya no es pestaña del inicio)
      await page.goto(BASE + 'revision.html');
      await page.waitForSelector('[data-filas] tr');
      comprueba(Boolean(await page.$('[data-sesion-personal] a[href="ventanilla.html"]')) && !(await page.$('#pe-consulta, #panel-consulta')),
        t(`${donde}: «Consulta de trámites» está en el menú del personal y ya no es pestaña del inicio`));
      comprueba(!/asistid|avisos? por teléfono/i.test(await texto26(page, 'main')), t(`${donde}: el inicio del personal ya no habla del registro asistido ni de avisos por teléfono`));
      comprueba(!errores.length, t(`${donde}: sin errores en la consola${errores.length ? ': ' + errores.slice(0, 2).join(' | ') : ''}`));
    } finally { await c.close(); }
  }
  // La solicitud ya no tiene modo asistido: ni el auxiliar ni la marca de lectura ni la hoja del acuse
  const sol = readFileSync(join(raiz, 'sitio/solicitud.html'), 'utf8');
  comprueba(!/data-asistido|name="asistido"|asistida=|registro-asistido\.js|lectura_aceptada|hoja-acuse/.test(sol), t('solicitud.html ya no tiene el modo asistido, la marca de lectura ni el acuse impreso'));
}

// ── Ajustes del equipo de la Dirección (25/10/2026): carrera que no aparece en el catálogo y duración del curso ──
async function ajustesEquipo(navegador) {
  const t = (m) => `[ajustes del equipo 25/10] ${m}`;
  // Cada bloque sigue aunque otro se detenga: un error se cuenta como falla de ese bloque y se pasa al siguiente
  const bloque = async (nombre, fn) => { try { await fn(); } catch (e) { comprueba(false, t(`${nombre}: se detuvo (${String(e.message).split('\n')[0]})`)); } };
  const nuevo = async (ancho, alto, sesion) => {
    const movil = ancho < 600;
    const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil });
    if (sesion) await c.addInitScript((id) => { try { if (!sessionStorage.getItem('prueba.sesion')) { localStorage.setItem('apd.sesion', JSON.stringify({ id })); sessionStorage.setItem('prueba.sesion', '1'); } } catch (e) { /* sin almacenamiento */ } }, sesion);
    const page = await c.newPage();
    const errores = [];
    page.on('pageerror', (e) => errores.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    return { c, page, errores };
  };

  // Carrera que no aparece en el catálogo: la ayuda y el renglón del combo dicen que se puede escribir completa, como viene
  // en el título o la cédula, y que la Secretaría la revisa. De punta a punta: la persona (en teléfono) la escribe y envía;
  // en «Revisión documental» y en «Revisar una solicitud» (en computadora) llega como «carrera por clasificar», quien
  // revisa la clasifica y la clasificación queda en el catálogo y en el perfil de la solicitud. El acuse dice la duración
  // del curso (punto del quinto día).
  await bloque('carrera escrita', async () => {
    const CARRERA = 'Ingeniería en Arboricultura y Paisaje Urbano';
    const { c, page, errores } = await nuevo(390, 844, paraDictaminador.id);
    await page.goto(BASE + 'solicitud.html?tipo=dictaminador');
    await page.waitForFunction(() => document.getElementById('tramite').value === 'dictaminador_nueva');
    const fuera = await page.evaluate((x) => { const cat = (window.FORMKIT_CATALOGOS || {}).carreras || []; const filas = Array.isArray(cat) ? cat : cat.filas || []; return filas.length > 0 && !filas.some((o) => APD_PERFIL_ACADEMICO.normaliza(o.nombre || o) === APD_PERFIL_ACADEMICO.normaliza(x)); }, CARRERA);
    comprueba(fuera, t('la carrera de la prueba no está en el catálogo de carreras'));
    await aPerfil(page);
    await page.selectOption('#nivel_estudios', 'licenciatura');
    await page.waitForSelector('#carrera', { state: 'visible' });
    const ayuda = (await page.textContent('[data-campo="carrera"] .ayuda')).replace(/\s+/g, ' ');
    comprueba(/Elígela de la lista o, si no aparece, escríbela como viene en tu título o cédula: la Secretaría la revisa\./.test(ayuda), t(`la ayuda de «¿Qué carrera estudiaste?» dice que se puede escribir completa y que la Secretaría la revisa («${ayuda.trim()}»)`));
    await page.click('#carrera');
    await page.keyboard.type(CARRERA);
    // Desde la 1.9.0 (P225) el combo libre ofrece al final «Usar «…»», con el texto de la página
    const renglon = await page.waitForSelector('[data-campo="carrera"] .combo-lista:not([hidden]) .combo-usar').then((n) => n.textContent(), () => '');
    comprueba(renglon === `Usar «${CARRERA}» (no está en la lista; la Secretaría la revisa)`,
      t(`el combo, con una carrera que no está en la lista, dice que puede dejarla así y que la Secretaría la revisa («${renglon}»)`));
    await captura(page, 'ajustes-carrera-escrita-telefono');
    await page.keyboard.press('Escape');
    await page.check('input[name="estatus_estudios"][value="titulado"]', { force: true });
    comprueba(/Dos años si tu carrera es de las que piden los lineamientos o afín; cinco si no\. La Secretaría la revisa con tus documentos\./.test(await page.textContent('[data-experiencia-minima]')), t('con la carrera escrita, la experiencia dice que la Secretaría revisará la carrera'));
    await page.fill('#anios_experiencia', '6');
    await siguiente(page);
    comprueba(await page.inputValue('#carrera') === CARRERA && await tituloPaso(page) !== '' && !(await page.isVisible('[data-campo="carrera"] .err:not(:empty)')), t('la carrera escrita se acepta y el formulario avanza'));
    await cargaObligatorios(page);
    await siguiente(page);
    await marcaCasillas(page);
    await page.click('[data-accion="enviar"]');
    await page.waitForSelector('[data-acuse]:not([hidden])');
    const folio = (await page.textContent('[data-acuse-folio]')).trim();
    const acuse = (await page.textContent('[data-acuse] .secuencia')).replace(/\s+/g, ' ');
    comprueba(/El curso es de 5 días, de lunes a viernes; el día 5 es de repaso de conocimientos y examen final\./.test(acuse), t(`quinto día: el acuse de una solicitud nueva dice que el curso es de 5 días, de lunes a viernes, y qué es el día 5 («${acuse.trim().slice(-140)}»)`));
    // Quien revisa, en computadora
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(BASE + 'revision.html');
    await page.waitForSelector(`[data-filas] tr[data-folio="${folio}"]`);
    comprueba(/Carrera por clasificar/.test(await page.textContent(`[data-filas] tr[data-folio="${folio}"]`)), t(`«Revisión documental»: ${folio}, con la carrera escrita, dice «Carrera por clasificar»`));
    await page.goto(BASE + `revisar.html?folio=${folio}`);
    await page.waitForSelector('#formulario:not([hidden])');
    comprueba(await page.isVisible('[data-si="perfil_revision=por_clasificar"]') && (await page.textContent('[data-carrera-nombre]')).trim() === `«${CARRERA}»`,
      t('«Revisar una solicitud»: la carrera escrita llega por clasificar, con su nombre como la escribió la persona'));
    await page.check('input[name="clasificacion"][value="afin"]', { force: true });
    comprueba(/2 años/.test(await page.textContent('[data-minimo]')), t('al clasificarla como afín se piden 2 años'));
    await aceptaTodos(page);
    await page.waitForSelector('[data-campo="cita_fecha"]', { state: 'visible' });
    let dia = await page.getAttribute('[data-campo="cita_fecha"]', 'data-min');
    while ([0, 6].includes(new Date(`${dia}T12:00:00Z`).getUTCDay())) dia = new Date(Date.parse(`${dia}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);
    await page.fill('#cita_fecha', dma(dia));
    await page.check('input[name="cita_hora"][value="10:00"]');
    await page.focus('[data-accion="enviar"]');
    await page.click('[data-accion="enviar"]');
    await page.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
    const r = await page.evaluate(async (F) => {
      const d = await APD.cargar();
      const s = d.solicitud.find((x) => x.folio === F);
      const car = d.carrera.find((x) => x.nombre_normalizado === APD_PERFIL_ACADEMICO.normaliza(s.carrera));
      return { estado: s.estado, carrera: s.carrera, perfil: s.perfil_academico, minimo: Number(s.experiencia_minima), grupo: car && car.grupo };
    }, folio);
    comprueba(r.estado === 'validada_en_linea' && r.carrera === CARRERA && r.perfil === 'licenciatura_afin' && r.minimo === 2 && r.grupo === 'afin',
      t(`quien revisa clasifica la carrera escrita: queda en el catálogo como afín y la solicitud con su perfil (${JSON.stringify(r)})`));
    comprueba(!errores.length, t(`carrera escrita sin errores en la consola${errores.length ? `: ${errores.join(' | ')}` : ''}`));
    await c.close();
  });

  // Quinto día: la duración (cinco días, de lunes a viernes) y el día 5 de repaso de conocimientos y examen final en el
  // inicio, «Mis trámites» con grupo asignado, la ficha del grupo y la asistencia (el acuse, arriba)
  await bloque('quinto día', async () => {
    const con = datos.solicitud.find((s) => s.folio === 'APD-S-2026-00021');
    for (const [ancho, alto, donde] of [[390, 844, 'teléfono'], [1280, 900, 'escritorio']]) {
      const { c, page, errores } = await nuevo(ancho, alto, con.solicitante_id);
      await page.goto(BASE + 'index.html');
      const inicio = (await page.locator('li', { has: page.locator('[data-duraciones]') }).textContent()).replace(/\s+/g, ' ');
      comprueba(/de 5 días la primera vez/.test(inicio) && /de lunes a viernes/.test(inicio) && /el quinto día es de repaso de conocimientos y examen final/.test(inicio), t(`${donde}: el inicio dice 5 días, de lunes a viernes, y el quinto de repaso y examen final`));
      await page.goto(BASE + 'tramites.html');
      await page.waitForSelector('[data-solicitudes] .ficha');
      const tram = (await page.textContent('[data-solicitudes]')).replace(/\s+/g, ' ');
      comprueba(/Tu curso dura 5 días, de lunes a viernes\./.test(tram) && /Día 5: repaso de conocimientos y examen final/.test(tram), t(`${donde}: «Mis trámites» con grupo asignado dice 5 días, de lunes a viernes, y el día 5`));
      await page.goto(BASE + 'grupo.html?folio=APD-G-2026-003');
      await page.waitForSelector('[data-sesion-personal] a', { state: 'attached' });
      const ficha = (await page.textContent('main')).replace(/\s+/g, ' ');
      comprueba(/Duración\s?5 días, de lunes a viernes/.test(ficha) && /Último día \(repaso de conocimientos y examen final\)/.test(ficha), t(`${donde}: la ficha del grupo dice «Duración: 5 días, de lunes a viernes» y el último día de repaso y examen final`));
      await page.goto(BASE + 'asistencia.html?folio=APD-G-2026-003');
      await page.waitForSelector('[data-bajada] .grupo-bajada-datos');
      const bajada = (await page.textContent('[data-bajada]')).replace(/\s+/g, ' ');
      comprueba(/5 días, de lunes a viernes · del 07\/12\/2026 al 11\/12\/2026/.test(bajada) && /repaso de conocimientos y examen final/i.test(await page.textContent('main')),
        t(`${donde}: la asistencia dice 5 días, de lunes a viernes, y el día 5 de repaso y examen final («${bajada.trim()}»)`));
      await sinDesborde(page, t(`${donde}: asistencia con la duración`));
      comprueba(!errores.length, t(`${donde}: quinto día sin errores en la consola${errores.length ? `: ${errores.join(' | ')}` : ''}`));
      await c.close();
    }
  });
}

/* ── Bloque 7 de la corrección de la auditoría del 12/12/2026 (SOLO=bloque7) ──
   F2-01: lo que llega en la dirección sólo se repite en pantalla si tiene forma de folio o número; un texto libre no.
   E3-02: con el reloj del equipo atrasado, la revisión se registra (antes: «otra revisión al mismo tiempo»). */
async function bloque7(navegador) {
  const t = (m) => `[bloque 7] ${m}`;
  const FALSO = 'Su cuenta fue suspendida llame al 5500000000';
  const q = encodeURIComponent(FALSO);
  const conAcred = datos.acreditacion.find((a) => a.solicitante_id && datos.solicitante.some((p) => p.id === a.solicitante_id));
  const casos = [
    [`reposicion.html?numero=${q}`, conAcred.solicitante_id],
    [`acreditacion.html?numero=${q}&perfil=instructor`, null],
    [`asistencia.html?folio=${q}`, null],
    [`aplicar.html?folio=${q}`, null]
  ];
  for (const [url, sesion] of casos) {
    const { c, page, errores } = await contexto26(navegador, 390, 844, sesion);
    try {
      await page.goto(BASE + url);
      await page.waitForFunction(() => /no trae un (número|folio)/.test(document.body.innerText), null, { timeout: 8000 }).catch(() => null);
      const cuerpo = await page.evaluate(() => document.body.innerText);
      comprueba(!cuerpo.includes(FALSO) && /no trae un (número|folio)/.test(cuerpo), t(`${url.split('?')[0]}: un texto libre en la dirección no se repite en pantalla (F2-01)`));
      comprueba(errores.length === 0, t(`${url.split('?')[0]}: sin errores en la consola${errores.length ? `: ${errores.join(' | ')}` : ''}`));
    } finally { await c.close(); }
  }
  // Un folio con su forma sí se repite (se sigue diciendo cuál no se encontró)
  {
    const { c, page } = await contexto26(navegador, 390, 844);
    try {
      await page.goto(BASE + 'aplicar.html?folio=APD-G-2099-999');
      await page.waitForFunction(() => /APD-G-2099-999/.test(document.body.innerText), null, { timeout: 8000 }).catch(() => null);
      comprueba(/No hay un grupo con el folio APD-G-2099-999/.test(await page.evaluate(() => document.body.innerText)), t('aplicar: un folio con su forma sí se nombra («No hay un grupo con el folio …»)'));
    } finally { await c.close(); }
  }
  // B1-01: el botón fijo «Menú de pruebas» no tapa ningún paso visible de la barra (zoom de 200 % y tableta de 768 px)
  {
    const dict = datos.solicitud.find((x) => x.estado === 'enviada' && x.tipo_acreditacion === 'dictaminador');
    // «Crea tu cuenta» ya no lleva barra de pasos (Liber, 15/12/2026): queda la de «Revisar», la más larga
    for (const [donde, vista, ruta] of [
      ['revisar (10 pasos) a 768 px', { viewport: { width: 768, height: 1024 }, hasTouch: true, isMobile: true }, `revisar.html?folio=${dict.folio}`]]) {
      const c = await navegador.newContext(Object.assign({ timezoneId: ZONA, locale: 'es-MX', reducedMotion: 'reduce' }, vista));
      const page = await c.newPage();
      try {
        await page.goto(BASE + ruta);
        await page.waitForSelector('.menu-pruebas-boton');
        await page.waitForSelector('.pasos-btn');
        await page.waitForTimeout(300);
        const tapa = await page.evaluate(() => {
          const m = document.querySelector('.menu-pruebas-boton').getBoundingClientRect();
          const lista = document.querySelector('ol.pasos');
          const recorta = getComputedStyle(lista).overflowX !== 'visible';
          const ol = recorta ? lista.getBoundingClientRect() : { left: -Infinity, right: Infinity };
          return [...document.querySelectorAll('.pasos-btn')].filter((b) => b.offsetParent).map((b) => {
            const r = b.getBoundingClientRect();
            const izq = Math.max(r.left, ol.left); const der = Math.min(r.right, ol.right);   // lo que se ve dentro de la barra
            return der > izq && der > m.left && izq < m.right && r.bottom > m.top && r.top < m.bottom ? b.textContent.trim().slice(0, 30) : null;
          }).filter(Boolean);
        });
        comprueba(tapa.length === 0, t(`${donde}: el botón «Menú de pruebas» no tapa ningún paso visible (B1-01)${tapa.length ? `: tapa ${tapa.join(', ')}` : ''}`));
      } finally { await c.close(); }
    }
  }
  // E3-02: la persona envía con el reloj al día; después el reloj del equipo se atrasa (01/09/2026, antes del envío) y la
  // revisora valida con cita (guion reloj-cambiado.mjs de la auditoría)
  {
    const { c, page, errores } = await contexto26(navegador, 1280, 900);
    try {
      await page.clock.install({ time: new Date('2026-12-12T12:00:00-06:00') });
      await page.clock.resume();
      await page.goto(BASE + 'entrar.html'); await page.fill('#curp', 'MUFF950802HNESCB08'); await page.fill('#contrasena', CONTRASENA);
      await page.click('[data-accion="enviar"]'); await page.waitForURL(/tramites\.html/);
      const visible = '#formulario section[data-paso]:not([hidden])';
      await page.goto(BASE + 'solicitud.html?tipo=poda');
      await page.waitForFunction(() => document.getElementById('tramite').value === 'poda_nueva');
      await aPerfil(page);
      await page.check('input[name="adscrito"][value="no"]', { force: true }); await page.selectOption('#nivel_estudios', 'preparatoria');
      await page.click(`${visible} [data-accion="siguiente"]`);
      await page.check('input[name="factura_datos"][value="si"]', { force: true });
      for (const k of ['constancia_situacion_fiscal', 'identificacion_oficial', 'comprobante_domicilio']) {
        const campo = `doc_poda_nueva_${k}`;
        await page.setInputFiles(`[data-campo="${campo}"] [data-archivos] > input[type="file"]`, join(raiz, 'verificacion/lector/escaneado.pdf'));
        await page.waitForSelector(`[data-campo="${campo}"] .lista-arch li[data-estado="listo"]`);
      }
      await page.click(`${visible} [data-accion="siguiente"]`);
      for (const n of ['protesta', 'aviso']) if (await page.$(`input[name="${n}"]`)) await page.check(`input[name="${n}"]`, { force: true });
      await page.click('[data-accion="enviar"]'); await page.waitForSelector('[data-acuse]:not([hidden])', { timeout: 15000 });
      const sol = { folio: ((await page.textContent('[data-acuse-folio]')) || '').trim() };
      await page.clock.setSystemTime(new Date('2026-09-01T10:00:00-06:00'));
      await page.goto(BASE + `revisar.html?folio=${sol.folio}`);
      await page.waitForSelector('#formulario:not([hidden])');
      await aceptaTodos(page);
      await page.waitForSelector('#cita_fecha', { state: 'visible' });
      const dia = await page.getAttribute('[data-campo="cita_fecha"]', 'data-min');
      await page.fill('#cita_fecha', dia.split('-').reverse().join('/'));
      await page.check('input[name="cita_hora"]:not(:disabled)').catch(() => null);
      await page.evaluate(() => { const b = document.querySelector('#formulario [data-accion="enviar"]'); const i = FormKit.pasos.elementos.findIndex((p) => p.contains(b)); if (i >= 0) FormKit.pasos.ir(i); });
      await page.click('#formulario [data-accion="enviar"]');
      await page.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden]), .aviso-error, [role="alert"]', { timeout: 8000 }).catch(() => null);
      await page.waitForTimeout(600);
      const quedo = await page.evaluate(async (f) => { const d = await APD.cargar(); const s = d.solicitud.find((x) => x.folio === f); return { estado: s.estado, revisiones: d.revision.filter((r) => r.solicitud_id === s.id).length }; }, sol.folio);
      const msj = await page.evaluate(() => document.body.innerText);
      comprueba(quedo.estado === 'validada_en_linea' && quedo.revisiones >= 1 && !/al mismo tiempo/.test(msj),
        t(`reloj atrasado: la revisión se registra y no se culpa a «otra revisión al mismo tiempo» (E3-02; queda ${quedo.estado}, ${quedo.revisiones} revisión)`));
      comprueba(errores.length === 0, t(`reloj atrasado: sin errores en la consola${errores.length ? `: ${errores.join(' | ')}` : ''}`));
    } finally { await c.close(); }
  }
}

/* ── Escritorio, lo común de las partes A, B y C (integración del 25/10/2026; SOLO=escritorio) ──
   En todas las pantallas del personal, a 1024 × 768, 1366 × 768, 1440 × 900 y 1920 × 1080, al abrir, a media página y al
   final: (1) un solo criterio para el botón «Menú de pruebas»: en computadora, abajo a la izquierda (en teléfono, donde
   estaba: a la derecha, y a la izquierda en «Asistencia», F3 B11); (2) el botón no tapa nada fijo (franja, barra de pasos,
   visor, columna lateral, barra de acciones, encabezado de tabla); (3) lo fijo que va a lo ancho, sumado, no pasa del 25 %
   del alto, y lo fijo que va al lado cabe en la ventana. Las mediciones son las reales, con la cabecera compacta. */
async function escritorioComun(navegador) {
  const { execFileSync } = await import('node:child_process');
  const { mkdtempSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const salida = join(mkdtempSync(join(tmpdir(), 'apd-escritorio-')), 'volumen.json');
  execFileSync('node', [join(raiz, 'herramientas/escenario-volumen.mjs'), join(raiz, 'sitio/datos/ficticios.json'), salida]);
  const vol = readFileSync(salida);
  const dict = porClasificar;
  const enCurso = datos.grupo.find((g) => g.estado === 'en_curso').folio;
  const conPrimer = (datos.grupo.find((g) => g.estado === 'en_integracion' && g.fecha_inicio) || {}).folio;
  // [nombre, dirección, lo que hay que esperar, con el escenario de volumen]
  const PANTALLAS = [
    ['inicio del personal', 'revision.html', '[data-filas] tr', false],
    ['inicio del personal con volumen', 'revision.html', '[data-filas] tr', true],
    ['revisar (poda)', `revisar.html?folio=${enviadas.find((s) => s.tipo_acreditacion === 'poda').folio}`, '#formulario:not([hidden])', false],
    ['revisar (dictaminador, 10 pasos)', `revisar.html?folio=${dict.folio}`, '#formulario:not([hidden])', false],
    ['cita de cotejo', `cotejo.html?folio=${conCita.folio}`, 'cotejo', false],
    ['citas de cotejo', 'citas.html', '[data-filas] tr', false],
    ['grupos, paso 1', 'grupos.html?nuevo=1', 'section[data-paso]:not([hidden])', false],
    ['grupos, paso 3 con volumen', 'grupos.html?curso=poda-nueva&paso=3', '#paso-personas:not([hidden]) .plan-persona', true],
    ['grupos, paso 4', 'grupos.html?curso=dictaminador-nueva&paso=4', 'section[data-paso]:not([hidden])', false],
    ['asistencia (25)', 'asistencia.html?folio=APD-G-2026-020', '.asistencia-fila', true],
    ['aplicar el examen (25)', 'aplicar.html?folio=APD-G-2026-020', '[data-filas] tr', true],
    ['ficha del grupo (25)', 'grupo.html?folio=APD-G-2026-020', '[data-filas] tr', true],
    ['ficha del grupo (capacitación)', `grupo.html?folio=${conPrimer}&perfil=capacitacion`, '[data-filas] tr', false],
    ['ficha del grupo en curso', `grupo.html?folio=${enCurso}`, '[data-filas] tr', false],
    ['grupos (capacitación)', 'grupos.html?perfil=capacitacion', '[data-sesion-personal] a', false],
    ['acreditaciones', 'acreditaciones.html', '[data-sesion-personal] a', false],
    ['material del personal', 'material-personal.html', '[data-sesion-personal] a', false],
    ['configuración', 'configuracion.html', '[data-sesion-personal] a', false],
    ['catálogos', 'catalogos.html', '[data-sesion-personal] a', false],
    ['facturación', 'facturacion.html', '[data-sesion-personal] a', false],
    ['cargar la factura', `factura.html?folio=${(datos.solicitud.find((x) => x.estado === 'lista_para_curso' && !x.factura_id) || {}).folio}`, '#factura:not([hidden])', false],
    ['consultar un trámite', 'ventanilla.html', '[data-sesion-personal] a', false]
  ];
  /* Lo fijo es lo que en ese momento está pegado: fixed, o sticky en su lugar de pegado (una pieza sticky que todavía va con
     la página, como la columna de la persona al abrir la cita, es contenido, y para el contenido la página reserva el lugar
     del botón con scroll-padding, B1-03). El botón «tapa» una pieza si cae sobre lo que ella muestra (texto, controles,
     imágenes, el documento del visor), no sobre su relleno: la barra de acciones le reserva su lugar a la izquierda. Lo
     fijo «a lo ancho» es lo que pasa del 60 % del ancho y las piezas bajas (≤ 25 % del alto) que forman banda, como las
     celdas de la franja del pase de lista o del encabezado de una tabla; lo angosto y alto es una columna lateral. */
  const mide = (pg) => pg.evaluate(() => {
    const boton = document.querySelector('.menu-pruebas-boton');
    const rb = boton ? boton.getBoundingClientRect() : null;
    const pegada = (e) => {
      const cs = getComputedStyle(e);
      if (cs.position === 'fixed') return true;
      if (cs.position !== 'sticky') return false;
      const b = e.getBoundingClientRect();
      return (cs.top !== 'auto' && Math.abs(b.top - parseFloat(cs.top)) < 1.5) || (cs.bottom !== 'auto' && Math.abs(innerHeight - b.bottom - parseFloat(cs.bottom)) < 1.5);
    };
    const piezas = [...document.querySelectorAll('body *')].filter((e) => {
      if (e.closest('.menu-pruebas-boton') || !e.checkVisibility() || !pegada(e)) return false;
      const b = e.getBoundingClientRect();
      return b.width > 0 && b.height > 0 && b.bottom > 0 && b.top < innerHeight;
    }).filter((e, _, l) => !l.some((o) => o !== e && o.contains(e)));
    const nombre = (e) => `${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : ''}`;
    const cruza = (r) => rb && r.width > 0 && r.height > 0 && r.left < rb.right - 1 && rb.left < r.right - 1 && r.top < rb.bottom - 1 && rb.top < r.bottom - 1;
    const tapa = piezas.filter((e) => {
      const hojas = [...e.querySelectorAll('*')].filter((x) => (!x.children.length || x.matches('button, a, input, select, textarea, img, svg, canvas, iframe, embed, object, label')) && x.checkVisibility());
      // Lo que queda oculto por el desplazamiento de su contenedor (la columna del menú con overflow) no se ve: se recorta
      const visible = (x) => {
        let r = x.getBoundingClientRect();
        for (let a = x.parentElement; a && a !== document.body; a = a.parentElement) {
          if (getComputedStyle(a).overflowY === 'visible') continue;
          const c = a.getBoundingClientRect();
          r = new DOMRect(Math.max(r.left, c.left), Math.max(r.top, c.top), Math.min(r.right, c.right) - Math.max(r.left, c.left), Math.min(r.bottom, c.bottom) - Math.max(r.top, c.top));
          if (a === e) break;
        }
        return r;
      };
      return hojas.length ? hojas.some((x) => cruza(visible(x))) : cruza(e.getBoundingClientRect());
    }).map(nombre);
    const banda = (e) => { const b = e.getBoundingClientRect(); return b.width > innerWidth * 0.6 || b.height <= innerHeight * 0.25; };
    const tramos = piezas.filter(banda).map((e) => { const b = e.getBoundingClientRect(); return [Math.max(0, b.top), Math.min(innerHeight, b.bottom)]; }).sort((a, b) => a[0] - b[0]);
    let suma = 0; let fin = -1;
    for (const [a, b] of tramos) { if (b <= fin) continue; suma += b - Math.max(a, fin); fin = b; }
    const altas = piezas.filter((e) => !banda(e) && e.getBoundingClientRect().height > innerHeight + 1).map(nombre);
    return { boton: rb ? { izquierda: rb.left < innerWidth / 2, fijo: getComputedStyle(boton).position === 'fixed' } : null, tapa, suma: Math.round(suma), alto: innerHeight, altas, piezas: piezas.map(nombre).slice(0, 8) };
  });
  for (const [ancho, alto] of [[1024, 768], [1366, 768], [1440, 900], [1920, 1080], [390, 844]]) {
    const t = (m) => `[escritorio ${ancho}×${alto}] ${m}`;
    const movil = ancho < 600;
    const malas = { lugar: [], tapa: [], fijo: [], alto: [] };
    let revisadas = 0;
    const errores = [];
    for (const [nombre, url, listo, conVol] of PANTALLAS) {
      const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil, reducedMotion: 'reduce' });
      if (conVol) await c.route('**/datos/ficticios.json*', (r) => r.fulfill({ body: vol, contentType: 'application/json' }));
      const pg = await c.newPage();
      pg.on('pageerror', (e) => errores.push(`${nombre}: ${e.message}`));
      if (listo === 'cotejo') await abreCotejo(pg, conCita.folio);
      else { await pg.goto(BASE + url); await pg.waitForSelector(listo, { state: 'attached', timeout: 15000 }); }
      await pg.waitForSelector('.menu-pruebas-boton');
      await pg.waitForTimeout(400);
      for (const donde of ['al abrir', 'a media página', 'al final']) {
        await pg.evaluate((d) => window.scrollTo(0, d === 'al abrir' ? 0 : d === 'al final' ? document.documentElement.scrollHeight : (document.documentElement.scrollHeight - innerHeight) / 2), donde);
        await dosCuadros(pg);
        const m = await mide(pg);
        revisadas += 1;
        // En teléfono, donde estaba: a la izquierda sólo en «Asistencia» (F3 B11)
        const izquierda = movil ? nombre.startsWith('asistencia') : true;
        if (!m.boton || !m.boton.fijo || m.boton.izquierda !== izquierda) malas.lugar.push(`${nombre} (${donde}): ${JSON.stringify(m.boton)}`);
        if (!movil && m.tapa.length) malas.tapa.push(`${nombre} (${donde}): tapa ${m.tapa.join(', ')}`);
        if (!movil && m.suma > m.alto * 0.25) malas.fijo.push(`${nombre} (${donde}): ${m.suma} de ${m.alto} px [${m.piezas.join(', ')}]`);
        if (!movil && m.altas.length) malas.alto.push(`${nombre} (${donde}): ${m.altas.join(', ')}`);
      }
      await c.close();
    }
    const lugar = movil ? 'a la derecha, como antes (a la izquierda en «Asistencia», F3 B11)' : 'abajo a la izquierda';
    comprueba(!malas.lugar.length, t(`el botón «Menú de pruebas» va ${lugar} en las ${PANTALLAS.length} pantallas del personal (${revisadas} posiciones)${malas.lugar.length ? ': ' + malas.lugar.slice(0, 3).join(' · ') : ''}`));
    if (movil) { comprueba(!errores.length, t(`sin errores${errores.length ? ': ' + errores.slice(0, 2).join(' | ') : ''}`)); continue; }
    comprueba(!malas.tapa.length, t(`el botón «Menú de pruebas» no tapa nada fijo, al abrir, a media página ni al final${malas.tapa.length ? ': ' + malas.tapa.slice(0, 3).join(' · ') : ''}`));
    comprueba(!malas.fijo.length, t(`lo fijo que va a lo ancho, sumado, no pasa del 25 % del alto (${Math.round(alto * 0.25)} px) en ninguna pantalla ni posición${malas.fijo.length ? ': ' + malas.fijo.slice(0, 3).join(' · ') : ''}`));
    comprueba(!malas.alto.length && !errores.length, t(`lo fijo que va al lado cabe en la ventana${malas.alto.length ? ': ' + malas.alto.slice(0, 3).join(' · ') : ''}${errores.length ? ' · errores: ' + errores.slice(0, 2).join(' | ') : ''}`));
  }
}

/* ── Escritorio, parte A (decisión de Liber del 25/10/2026; docs/diseno-escritorio/DIAGNOSTICO.md, regla general 2, 4.1 y
   4.2; SOLO=escritorio-a) ──
   La cabecera compacta del personal, «Revisar una solicitud» y «Cita de cotejo» en 1366 × 768, 1440 × 900 y 1920 × 1080:
   en el estado inicial de cada paso la franja (o la columna de la persona) y el botón principal se ven sin bajar; lo fijo
   que ocupa el ancho no pasa del 25 % del alto; sin desborde a lo ancho; el visor queda debajo de la franja y no 32 px
   debajo de una barra (E4); el foco va al título del paso y no queda tapado; axe sin violaciones. A 390 px, el orden y el
   alto son los de la versión 0.70 (si una pantalla crece a propósito, se actualiza ALTO_390 con la razón).
   Excepción conocida: el paso «Perfil» de un dictaminador con la carrera por clasificar (dato, aviso y tres opciones con su
   descripción) mide 1.1 a 1.4 pantallas; ahí se comprueba que la franja y la pregunta empiezan en la primera. */
async function escritorioA(navegador) {
  const axe = process.env.AXE ? readFileSync(process.env.AXE, 'utf8') : null;
  if (!axe) console.log('OMITIDO  [escritorio A] axe: falta AXE=<ruta a axe.min.js del estándar>');
  const poda = enviadas.find((s) => s.tipo_acreditacion === 'poda' && s.modalidad === 'renovacion' && !datos.revision.some((r) => r.solicitud_id === s.id));
  const dict = porClasificar;
  const reenviada = enviadas.find((s) => datos.revision.some((r) => r.solicitud_id === s.id));
  // Alto de la página a 390 px en la versión 0.70 (antes del acomodo de escritorio): no debe crecer
  // Altos medidos en la 0.70 en esta máquina. En la verificación de GitHub la tipografía mide distinto (hasta ≈ 9 % más),
  // así que se admite un 10 %: lo que asegura que a 390 px nada de escritorio se aplica es la revisión de piezas y orden.
  // El cotejo abre ya con la fotografía y la identidad, sin «¿La persona está aquí?» (bloque 155, 16/12/2026): 2249 px
  const ALTO_390 = { [poda.folio]: 2589, [dict.folio]: 2810, [reenviada.folio]: 3114, cotejo: 2249 };
  const TOLERANCIA_390 = 1.10;
  const nuevo = async (ancho, alto) => {
    const movil = ancho < 600;
    const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil, reducedMotion: 'reduce' });
    const pg = await c.newPage();
    const errores = [];
    pg.on('pageerror', (e) => errores.push(e.message));
    pg.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    return { c, pg, errores };
  };
  // Lo que se ve sin bajar en el estado del paso, lo fijo que ocupa el ancho y el desborde
  const mide = (pg) => pg.evaluate(() => {
    const vis = (e) => e && e.checkVisibility() && e.getBoundingClientRect().width > 0;
    const paso = document.querySelector('#formulario section[data-paso]:not([hidden])');
    const boton = paso && [...paso.querySelectorAll('.acciones .btn-primario, .acciones .btn-peligro-contorno')].find(vis);
    // Desde 1280 px, con los pasos a la vista, no hay franja (19/12/2026): el contexto (persona, solicitud y folio) va en la
    // columna de los pasos, arriba
    const franjaArriba = document.querySelector('[data-franja]');
    const sinFranja = !vis(franjaArriba);
    const franja = sinFranja ? document.querySelector('.persona-lateral') : franjaArriba;
    const rf = franja.getBoundingClientRect();
    const bandas = [...document.querySelectorAll('body *')].filter((e) => vis(e) && /sticky|fixed/.test(getComputedStyle(e).position) && e.getBoundingClientRect().width > innerWidth / 2);
    const visor = document.querySelector('[data-visor]');
    return {
      paso: paso ? paso.dataset.titulo : '', boton: boton ? Math.round(boton.getBoundingClientRect().bottom) : null, botonTexto: boton ? boton.textContent.trim() : '',
      franja: { arriba: Math.round(rf.top), abajo: Math.round(rf.bottom), alto: Math.round(rf.height), texto: franja.textContent.replace(/\s+/g, ' '), sinFranja },
      fijo: Math.round(bandas.reduce((s, e) => s + e.getBoundingClientRect().height, 0)), alto: innerHeight,
      desborde: document.documentElement.scrollWidth > innerWidth + 1,
      visor: visor && visor.open ? Math.round(visor.getBoundingClientRect().top) : null,
      lateral: (() => { const a = document.querySelector('[data-resumen-lateral]'); return a && vis(a) ? a.querySelectorAll('li').length : 0; })()
    };
  });
  const axeSin = async (pg) => {
    if (!axe) return [];
    if (!(await pg.evaluate(() => Boolean(window.axe)))) await pg.evaluate(axe);
    return pg.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations
      .map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`));
  };
  const siguiente = async (pg) => {
    const antes = await tituloPaso(pg);
    await pg.click(`${pasoVisible} [data-accion="siguiente"]`);
    await pg.waitForFunction((a) => { const p = document.querySelector('#formulario section[data-paso]:not([hidden])'); return p && p.dataset.titulo !== a; }, antes, { timeout: 5000 });
    await dosCuadros(pg);
  };

  for (const [ancho, alto] of [[1366, 768], [1440, 900], [1920, 1080]]) {
    const t = (m) => `[escritorio A ${ancho}×${alto}] ${m}`;
    // 1 · Cabecera compacta en todas las pantallas del personal
    {
      const { c, pg, errores } = await nuevo(ancho, alto);
      const malas = [];
      for (const url of ['revision.html', 'revisar.html?folio=' + poda.folio, 'citas.html', 'cotejo.html?folio=' + conCita.folio, 'grupos.html', `grupo.html?folio=${datos.grupo.find((g) => g.estado === 'en_curso').folio}`,
        'asistencia.html', 'aplicar.html', 'grupos.html?perfil=capacitacion', 'acreditaciones.html', 'acreditacion.html?numero=PD-2026-K100', 'material-personal.html', 'ventanilla.html', 'configuracion.html', 'catalogos.html', 'facturacion.html',
        // El menú más largo: el de administración (revisión del menú, 14/12/2026)
        'revision.html?perfil=administracion']) {
        await pg.goto(BASE + url);
        await pg.waitForSelector('[data-sesion-personal] a', { state: 'attached' });
        const m = await pg.evaluate(() => {
          const r = (q) => document.querySelector(q).getBoundingClientRect();
          const cab = r('.cabecera'); const ses = r('[data-sesion-personal]'); const tit = r('.cabecera-titulo'); const logo = r('.cabecera-logo');
          const franjas = [...document.querySelectorAll('.entorno-pruebas, .ubicacion-prueba')].map((e) => Math.round(e.getBoundingClientRect().height));
          // Desde el 14/12/2026 el menú va en la columna lateral, debajo de la cabecera y a la izquierda del contenido
          const main = r('main');
          return { cab: Math.round(cab.height), dentro: logo.bottom <= cab.bottom && tit.bottom <= cab.bottom && ses.top >= cab.bottom - 1,
            choca: document.querySelector('[data-sesion-personal]').classList.contains('menu-simple') ? ses.bottom > main.top + 1 : ses.width > 0 && ses.right > main.left + 1, franjas, desborde: document.documentElement.scrollWidth > innerWidth + 1 };
        });
        if (m.cab > 88 || !m.dentro || m.choca || m.desborde || m.franjas.some((h) => h > 30)) malas.push(`${url}: ${JSON.stringify(m)}`);
      }
      comprueba(!malas.length && !errores.length, t(`cabecera compacta en 14 pantallas del personal: logotipo y título en una banda de 88 px o menos y el menú lateral debajo, a la izquierda del contenido sin encimarse, y cada franja de prueba en un renglón${malas.length ? ': ' + malas.slice(0, 3).join(' · ') : ''}${errores.length ? ' · errores: ' + errores.slice(0, 2).join(' | ') : ''}`));
      await c.close();
    }

    // 2 · Revisar una solicitud: cada paso de una renovación de poda y los documentos de un dictaminador
    for (const s of [poda, dict]) {
      const { c, pg, errores } = await nuevo(ancho, alto);
      await pg.goto(BASE + `revisar.html?folio=${s.folio}`);
      await pg.waitForSelector('#formulario:not([hidden])');
      await dosCuadros(pg);
      const persona = APD_NOMBRE(datos.solicitante.find((p) => p.id === s.solicitante_id));
      const fuera = [];
      for (let i = 0; i < 12; i++) {
        const m = await mide(pg);
        const exento = m.paso === 'Perfil' && s.perfil_academico === 'por_clasificar';
        const enVista = m.franja.arriba >= 0 && m.franja.abajo <= alto && (m.franja.sinFranja || m.franja.alto <= 80) && m.franja.texto.includes(persona) && m.franja.texto.includes(s.folio);
        // En «Resultado» la lista de cada documento va en la tarjeta: con muchos documentos el botón puede quedar abajo
        const botonVisto = m.boton !== null && (m.boton <= alto || m.paso === 'Resultado');
        if (!enVista || (!botonVisto && !exento) || m.fijo > alto * 0.25 || m.desborde) fuera.push(`${m.paso}: ${JSON.stringify({ franja: m.franja.abajo, boton: m.boton, fijo: m.fijo, desborde: m.desborde })}`);
        if (exento) {
          const pregunta = await pg.evaluate(() => Math.round(document.querySelector('[data-campo="clasificacion"]').getBoundingClientRect().top));
          if (pregunta > alto) fuera.push(`Perfil: la pregunta empieza en ${pregunta}`);
        }
        // Visor debajo de la franja (E4) y con el documento del paso
        if (!m.franja.sinFranja && m.visor !== null && m.visor < m.franja.abajo) fuera.push(`${m.paso}: el visor (${m.visor}) bajo la franja (${m.franja.abajo})`);
        // «Así queda la revisión»: sólo en la tarjeta de «Resultado» (Liber, 14/12/2026); en «Fecha de la cita» ya no se repite (15/12/2026)
        if (m.paso === 'Fecha de la cita' && (m.lateral || await pg.getByText('Así queda la revisión', { exact: true }).first().isVisible())) fuera.push(`${m.paso}: repite «Así queda la revisión»`);
        if (m.paso === 'Resultado' && (m.lateral || !(await pg.locator(`${pasoVisible} [data-resumen-lista] li`).first().isVisible()))) fuera.push('Resultado: la lista no está en la tarjeta del paso');
        // Lo que pide el paso, para avanzar por el camino feliz
        for (const r of await pg.$$(`${pasoVisible} input[value="aceptado"], ${pasoVisible} input[name="clasificacion"][value="afin"]`)) if (await r.isVisible()) await r.check({ force: true });
        if (m.paso === 'Fecha de la cita' || !(await pg.isVisible(`${pasoVisible} [data-accion="siguiente"]`))) break;
        await siguiente(pg);
        const foco = await pg.evaluate(ocultoPorFijo);
        const enTitulo = await pg.evaluate(() => document.activeElement.matches('.titulo-paso'));
        if (!enTitulo || (foco && foco.tapados)) fuera.push(`${await tituloPaso(pg)}: foco ${enTitulo ? 'tapado' : 'fuera del título'}`);
      }
      comprueba(!fuera.length && !errores.length, t(`Revisar ${s.tipo_acreditacion} ${s.folio}: en cada paso la franja (≤ 80 px, con nombre y folio) y el botón principal a la vista sin bajar, lo fijo ≤ 25 %, sin desborde, el visor debajo de la franja, el foco en el título sin tapar y el resumen al lado en «Resultado» y «Fecha de la cita»${fuera.length ? ': ' + fuera.slice(0, 3).join(' · ') : ''}${errores.length ? ' · errores: ' + errores.slice(0, 2).join(' | ') : ''}`));
      await c.close();
    }
    // Pasos verticales desde 1280, la franja fija al bajar, sin «Datos de la persona» (21/12/2026), «Revisiones anteriores» en la columna de la persona (22/12/2026) y axe
    {
      const { c, pg, errores } = await nuevo(ancho, alto);
      await pg.goto(BASE + `revisar.html?folio=${reenviada.folio}`);
      await pg.waitForSelector('#formulario:not([hidden])');
      await dosCuadros(pg);
      const r = await pg.evaluate(() => {
        const pasos = [...document.querySelectorAll('[data-barra] .pasos-btn')].map((b) => b.getBoundingClientRect());
        const ant = document.querySelector('[data-anteriores]');
        return { vertical: pasos.length > 1 && pasos[1].top > pasos[0].bottom - 1 && Math.abs(pasos[1].left - pasos[0].left) < 2, actual: document.querySelectorAll('[data-barra] [aria-current="step"]').length,
          // «Revisiones anteriores» en la columna de la persona, cerrado y sin tarjeta (Liber, 22/12/2026)
          anterioresEnDecision: Boolean(ant.closest('.persona-lateral-caso')) && !ant.open && !ant.classList.contains('tarjeta') };
      });
      // Se baja lo que pide la franja para pegarse arriba más un poco: el visor sigue debajo de ella (al final del área de
      // trabajo el visor sube con la página, como todo lo fijo)
      await pg.evaluate(() => window.scrollTo(0, document.querySelector('[data-franja]').getBoundingClientRect().top + scrollY + 40));
      await dosCuadros(pg);
      const fija = await pg.evaluate(() => {
        const f = document.querySelector('[data-franja]').getBoundingClientRect(); const v = document.querySelector('[data-visor]').getBoundingClientRect(); const a = document.querySelector('[data-area-trabajo]').getBoundingClientRect();
        return { franja: Math.round(f.top), visor: Math.round(v.top), bajo: Math.round(f.bottom), alFinal: Math.abs(v.bottom - a.bottom) < 2,
          // Lo que pide la hoja: el visor se pega debajo de la franja, no a 12 px del borde (E4)
          pegado: parseFloat(getComputedStyle(document.querySelector('[data-visor]')).top) >= f.height };
      });
      await pg.evaluate(() => window.scrollTo(0, 0));
      const sinPlegable = await pg.locator('.franja-datos').count() === 0 && await pg.locator('.ficha-persona').first().isHidden();
      const v = await axeSin(pg);
      comprueba(r.vertical && r.actual === 1 && r.anterioresEnDecision && fija.franja === 0 && fija.pegado && (fija.visor >= fija.bajo || fija.alFinal) && sinPlegable && !v.length && !errores.length,
        t(`Revisar: pasos en barra vertical con aria-current="step", «Revisiones anteriores» cerrado en la columna de la persona, al bajar la franja queda arriba y el visor debajo (${fija.visor} ≥ ${fija.bajo}), sin «Datos de la persona», axe sin violaciones${v.length ? ': ' + v.join(', ') : ''}${errores.length ? ' · errores: ' + errores.slice(0, 2).join(' | ') : ''}`));
      await c.close();
    }

    // 3 · Cita de cotejo: los cuatro pasos por el camino feliz
    {
      const { c, pg, errores } = await nuevo(ancho, alto);
      await abreCotejo(pg, conCita.folio);
      await pg.evaluate(() => window.scrollTo(0, 0));
      await dosCuadros(pg);
      const persona = APD_NOMBRE(datos.solicitante.find((p) => p.id === conCita.solicitante_id));
      const fuera = [];
      // Patrón único de verificación (13/12/2026): desde 1280 px, el mismo marco que «Revisar»: la persona en la franja de arriba
      // (≤ 80 px) y la barra de pasos vertical en su columna, a la izquierda del formulario (antes iba en la columna de la persona)
      const columna = await pg.evaluate(() => { const f = document.querySelector('[data-franja]').getBoundingClientRect(); const b = document.querySelector('[data-con-formulario]'); const fo = document.getElementById('formulario').getBoundingClientRect(); const r = b.getBoundingClientRect();
        return { franja: Math.round(f.height), barra: !document.querySelector('[data-franja] [data-barra]') && r.right <= fo.left + 1 && r.top >= f.bottom - 1 }; });
      for (let i = 0; i < 10; i++) {
        const m = await mide(pg);
        const caso = m.franja.arriba >= 0 && m.franja.arriba < alto / 2 && m.franja.texto.includes(persona) && m.franja.texto.includes(conCita.folio);
        if (!caso || m.boton === null || m.boton > alto || m.fijo > alto * 0.25 || m.desborde) fuera.push(`${m.paso}: ${JSON.stringify({ franja: m.franja.arriba, boton: m.boton, fijo: m.fijo, desborde: m.desborde })}`);
        if (m.paso === '¿Es la persona?') { await pg.check('input[name="identidad"][value="misma"]', { force: true }); }
        const kDoc = await pg.$eval(pasoVisible, (x) => x.dataset.pasoDoc || '');
        if (kDoc) {
          // Un paso por documento (pedido de Liber del 14/12/2026): su grupo nombrado, el visor con ese documento en
          // computadora y, con «No es igual», la observación debajo de la pregunta
          const grupos = await pg.getByRole('group', { name: '¿El original es igual al que cargó?' }).count();
          await pg.check(`input[name="coincide_${kDoc}"][value="no"]`, { force: true });
          const debajo = await pg.evaluate((q) => { const g = document.querySelector(`[data-doc="${q}"] .grupo`).getBoundingClientRect(); const d = document.getElementById(`diferencia_${q}`).getBoundingClientRect(); return d.top > g.bottom; }, kDoc);
          const enVisor = ancho < 1024 || await pg.evaluate((q) => document.querySelector('[data-visor]').open && document.querySelector(`[data-doc="${q}"]`).hasAttribute('data-viendo'), kDoc);
          if (grupos !== 1 || !debajo || !enVisor) fuera.push(`documento ${kDoc}: ${JSON.stringify({ grupos, debajo, enVisor })}`);
          await pg.check(`input[name="coincide_${kDoc}"][value="si"]`, { force: true });
        }
        if (m.paso === 'Pago') {
          await pg.check('input[name="pago"][value="si"]', { force: true });
          const p3 = await pg.evaluate(() => { const l = document.querySelector('[data-pago-linea] .linea-datos'); return { items: l && l.checkVisibility() ? l.querySelectorAll('.linea-datos-item').length : 0, ficha: document.querySelector('[data-pago-datos]').checkVisibility(), fila: true }; });
          if (p3.items !== 3 || p3.ficha || !p3.fila) fuera.push(`pago: ${JSON.stringify(p3)}`);
        }
        if (m.paso === 'Resultado') break;
        await siguiente(pg);
        const foco = await pg.evaluate(ocultoPorFijo);
        if (!(await pg.evaluate(() => document.activeElement.matches('.titulo-paso'))) || (foco && foco.tapados)) fuera.push(`${await tituloPaso(pg)}: foco`);
      }
      const v = await axeSin(pg);
      const columnaBien = ancho < 1280 || (columna.franja <= 80 && columna.barra);
      comprueba(!fuera.length && columnaBien && !v.length && !errores.length, t(`Cita de cotejo: en cada paso la persona (nombre y folio) y el botón principal a la vista, lo fijo ≤ 25 %, sin desborde; un paso por documento con su grupo nombrado, el documento en el visor y la observación debajo de la pregunta; el pago en una línea de datos y RFC | nombre en un renglón${ancho >= 1280 ? `; la persona en la franja de arriba (${columna.franja} px) y la barra de pasos a la izquierda del formulario` : ''}; axe${fuera.length ? ': ' + fuera.slice(0, 3).join(' · ') : ''}${v.length ? ' · axe: ' + v.join(', ') : ''}${errores.length ? ' · errores: ' + errores.slice(0, 2).join(' | ') : ''}`));
      await c.close();
    }
  }

  // 4 · De 1024 a 1279 px: la franja arriba, decisión | visor y la barra de pasos horizontal sin quedar fija (cotejo incluido)
  {
    const t = (m) => `[escritorio A 1024×768] ${m}`;
    const { c, pg, errores } = await nuevo(1024, 768);
    await pg.goto(BASE + `revisar.html?folio=${poda.folio}`);
    await pg.waitForSelector('#formulario:not([hidden])');
    await dosCuadros(pg);
    const r = await mide(pg);
    const h = await pg.evaluate(() => { const b = [...document.querySelectorAll('[data-barra] .pasos-btn')].map((x) => Math.round(x.getBoundingClientRect().top)); return { horizontal: new Set(b).size === 1, fija: getComputedStyle(document.querySelector('[data-con-formulario]')).position }; });
    await abreCotejo(pg, conCita.folio);
    await pg.evaluate(() => window.scrollTo(0, 0));
    const m = await mide(pg);
    // A 1024 px el botón principal puede quedar un poco abajo (la barra de pasos horizontal ocupa su renglón): se anota, no se exige
    comprueba(r.franja.alto <= 80 && h.horizontal && h.fija === 'static' && !r.desborde && m.franja.alto <= 80 && m.boton <= 768 && !m.desborde && !errores.length,
      t(`Revisar y cita de cotejo: franja de ${r.franja.alto} y ${m.franja.alto} px, barra de pasos horizontal y no fija, sin desborde; botón principal de Revisar en ${r.boton} px y del cotejo en ${m.boton} px${errores.length ? ' · errores: ' + errores.slice(0, 2).join(' | ') : ''}`));
    await c.close();
  }

  // 5 · A 390 px, como en la versión 0.70: mismo orden, mismo alto, nada fijo nuevo, lo de escritorio no se ve
  {
    const t = (m) => `[escritorio A 390×844] ${m}`;
    const { c, pg, errores } = await nuevo(390, 844);
    const malas = [];
    const revisa = (clave) => pg.evaluate(() => {
      const visibles = [...document.querySelectorAll('.franja-quien, .franja-caso, .franja-etiqueta, .franja-datos, .franja-hechos, .resumen-lateral, .persona-lateral, .pago-linea')].filter((e) => e.checkVisibility());
      const orden = ['[data-cabeza]', '[data-con-formulario]', '#formulario'].map((q) => document.querySelector(q).getBoundingClientRect().top);
      const ficha = document.querySelector('[data-cabeza] .persona-con-foto .datos');
      return { alto: document.documentElement.scrollHeight, visibles: visibles.map((e) => e.className), orden: orden[0] < orden[1] && orden[1] < orden[2],
        ficha: Boolean(ficha && ficha.checkVisibility()), franjaFija: getComputedStyle(document.querySelector('[data-franja]')).position !== 'static' };
    }).then((x) => ({ clave, ...x }));
    for (const s of [poda, dict, reenviada]) {
      await pg.goto(BASE + `revisar.html?folio=${s.folio}`);
      await pg.waitForSelector('#formulario:not([hidden])');
      await pg.waitForTimeout(800);
      const x = await revisa(s.folio);
      if (x.alto > ALTO_390[s.folio] * TOLERANCIA_390 || x.visibles.length || !x.orden || !x.ficha || x.franjaFija) malas.push(JSON.stringify(x));
    }
    await abreCotejo(pg, conCita.folio);
    await pg.waitForTimeout(800);
    const x = await revisa('cotejo');
    if (x.alto > ALTO_390.cotejo * TOLERANCIA_390 || x.visibles.length || !x.orden || !x.ficha || x.franjaFija) malas.push(JSON.stringify(x));
    const cab = await pg.evaluate(() => { const s = document.querySelector('[data-sesion-personal]').getBoundingClientRect(); return s.top >= document.querySelector('.cabecera').getBoundingClientRect().bottom; });
    comprueba(!malas.length && cab && !errores.length, t(`Revisar (3 solicitudes) y cita de cotejo como en la 0.70: mismo alto o menos, la cabeza antes de la barra de pasos y del formulario, la ficha en la cabeza, sin franja fija ni piezas de escritorio, y la sesión debajo de la cabecera${malas.length ? ': ' + malas.join(' · ') : ''}${errores.length ? ' · errores: ' + errores.slice(0, 2).join(' | ') : ''}`));
    await c.close();
  }

  // 6 · Bajo la foto, sólo lo que se usa al revisar (Liber, 21/12/2026): sin número de expediente, adscripción, grado de
  // estudios ni contacto; a la vista, la poda vigente del dictaminador y la acreditación que renueva. En teléfono, en la ficha
  // de la cabeza; en computadora, debajo de la solicitud.
  const renov = enviadas.find((s) => s.acreditacion_anterior_id);
  for (const [ancho, alto] of [[390, 844], [1440, 900]]) {
    const t = (m) => `[escritorio A ${ancho}×${alto}] ${m}`;
    const { c, pg, errores } = await nuevo(ancho, alto);
    const lee = async (s) => {
      await pg.goto(BASE + `revisar.html?folio=${s.folio}`);
      await pg.waitForSelector('#formulario:not([hidden])');
      return pg.evaluate(() => ({
        etiquetas: [...document.querySelectorAll('[data-persona] .datos-par')].map((x) => x.querySelector('dt').textContent.trim()),
        hechos: [...document.querySelectorAll('.franja-hechos, [data-persona] .datos')].filter((e) => e.checkVisibility()).map((e) => e.textContent).join(' ')
      }));
    };
    const sobran = ['Número de expediente', 'Adscripción', 'Último grado de estudios', 'Contacto'];
    const malos = [];
    for (const s of [poda, dict, renov].filter(Boolean)) {
      const x = await lee(s);
      if (x.etiquetas.some((e) => sobran.includes(e))) malos.push(`${s.folio}: ${x.etiquetas.join(', ')}`);
      if (s === dict && !/Poda y derribo|vigente hasta|vencida el/.test(x.hechos)) malos.push(`${s.folio}: sin la poda vigente`);
      if (s === renov && !/vence el/.test(x.hechos)) malos.push(`${s.folio}: sin la acreditación que renueva`);
    }
    comprueba(Boolean(renov) && !malos.length && !errores.length, t(`bajo la foto sólo lo que se usa: sin expediente, adscripción, grado ni contacto; con la poda vigente y lo que renueva${malos.length ? ': ' + malos.join(' · ') : ''}${errores.length ? ' · errores: ' + errores.slice(0, 2).join(' | ') : ''}`));
    await c.close();
  }
}
/* ── Acomodo de escritorio, parte C (decisión de Liber del 25/10/2026; SOLO=escritorio-c) ──
   Asistencia, Aplicación de examen y la ficha del grupo (docs/diseno-escritorio/DIAGNOSTICO.md, 4.5, 4.6 y 4.9), con el
   escenario de volumen del proyecto (un grupo de 25 en su día 3) y, para el pase de lista, ese mismo grupo en su día 5.
   A 1366 × 768, 1440 × 900 y 1920 × 1080 comprueba: lo que queda a la vista sin bajar (los datos que identifican el caso y
   la acción principal), que lo fijo no pase del 25 % del alto, que no haya desborde horizontal y axe; y lo propio de cada
   pantalla (asistencia en renglones compactos, barra fija con «Guardar», franja fija con la cuenta e «Imprimir los códigos», una
   persona por renglón con su fotografía de 96 px, pestañas del estándar, panel lateral). A 390 px, que nada de eso aplique:
   el orden y la altura de antes. A 1440 × 650, que nada quede fijo (sólo desde 700 px de alto).
   «A la vista» se mide en la posición real, con la cabecera compacta del personal (parte A) y las dos franjas de la versión
   de prueba; lo fijo, tal cual. */
async function escritorioC(navegador) {
  const t = (m) => `[escritorio C] ${m}`;
  const bloque = async (nombre, fn) => { try { await fn(); } catch (e) { comprueba(false, t(`${nombre}: se detuvo (${String(e.message).split('\n')[0]})`)); } };
  const axe = process.env.AXE ? readFileSync(process.env.AXE, 'utf8') : null;
  if (!axe) console.log('OMITIDO  [escritorio C] axe: falta AXE=<ruta a axe.min.js del estándar>');
  const { execFileSync } = await import('node:child_process');
  const { mkdtempSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const salida = join(mkdtempSync(join(tmpdir(), 'apd-escritorio-c-')), 'volumen.json');
  execFileSync('node', [join(raiz, 'herramientas/escenario-volumen.mjs'), join(raiz, 'sitio/datos/ficticios.json'), salida]);
  const vol = JSON.parse(readFileSync(salida, 'utf8'));
  const G25 = 'APD-G-2026-020';
  const g25 = vol.grupo.find((g) => g.folio === G25);
  // El mismo grupo en su día 5: el corte pasa al viernes y los días 3 y 4 quedan capturados (asistieron)
  const examen = JSON.parse(JSON.stringify(vol));
  examen.fecha_corte = APD_SUMA_DIAS(g25.fecha_inicio, 4);
  for (const i of examen.inscripcion.filter((x) => x.grupo_id === g25.id && x.activa)) {
    for (const dia of [3, 4]) examen.asistencia.push({ dia, asistio: true, capturada_en: `${APD_SUMA_DIAS(g25.fecha_inicio, dia - 1)}T18:30:00-06:00`, capturada_por: g25.instructor, inscripcion_id: i.id });
  }
  const CAPACITACION = (datos.grupo.find((g) => g.estado === 'en_integracion' && g.fecha_inicio) || {}).folio;
  const nuevo = async (ancho, alto, cuerpo) => {
    const movil = ancho < 600;
    const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil, reducedMotion: 'reduce' });
    if (cuerpo) await c.route('**/datos/ficticios.json*', (r) => r.fulfill({ body: JSON.stringify(cuerpo), contentType: 'application/json' }));
    const page = await c.newPage();
    const errores = [];
    page.on('pageerror', (e) => errores.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    return { c, page, errores };
  };
  const sinErr = (errores, donde) => comprueba(!errores.length, t(`${donde}: sin errores en la consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
  const revisaAxe = async (page, donde) => {
    if (!axe) return;
    if (!(await page.evaluate(() => Boolean(window.axe)))) await page.evaluate(axe);
    const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations
      .map((x) => `${x.id} (${x.nodes.length}): ${x.nodes.map((n) => n.html.slice(0, 140)).join(' || ')}`));
    comprueba(!v.length, t(`${donde}: axe sin violaciones${v.length ? ': ' + v.join(', ') : ''}`));
  };
  /* Posición real de cada selector al abrir, sin desplazar la página: [selector, fin, inicio] en la ventana. Desde la
     integración de las partes A, B y C (25/10/2026) la cabecera compacta del personal es la de verdad; antes, en la rama de
     la parte C, se tomaba desde el final de la sesión como si la cabecera midiera 88 px. */
  const aLaVista = (page, selectores) => page.evaluate((sels) => {
    window.scrollTo(0, 0);
    return sels.map((s) => {
      const e = document.querySelector(s);
      if (!e || !e.getClientRects().length) return [s, null];
      const b = e.getBoundingClientRect();
      return [s, Math.round(b.bottom), Math.round(b.top)];
    });
  }, selectores);
  const revisaVista = async (page, selectores, donde) => {
    const alto = page.viewportSize().height;
    for (const [s, fin, inicio] of await aLaVista(page, selectores)) comprueba(fin !== null && inicio >= 0 && fin <= alto, t(`${donde}: «${s}» a la vista sin bajar (${inicio}–${fin} de ${alto} px)`));
  };
  // Lo fijo que está en la ventana (sin el botón del menú de pruebas): suma de altos y si cada pieza cabe
  const fijo = (page) => page.evaluate(() => {
    const piezas = [...document.querySelectorAll('body *')].filter((e) => {
      const p = getComputedStyle(e).position;
      // El menú lateral del personal (14/12/2026) es una columna al lado del contenido: no lo cubre
      if (!['sticky', 'fixed'].includes(p) || e.closest('.menu-pruebas-boton, dialog, .menu-personal')) return false;
      const b = e.getBoundingClientRect();
      return b.height > 0 && b.bottom > 0 && b.top < innerHeight;
    }).filter((e, _, l) => !l.some((o) => o !== e && o.contains(e)));
    // Las piezas de una misma banda (celdas de la misma fila) cuentan una vez: se suma la unión de sus intervalos verticales
    const tramos = piezas.map((e) => { const b = e.getBoundingClientRect(); return [Math.max(0, b.top), Math.min(innerHeight, b.bottom)]; }).sort((a, b) => a[0] - b[0]);
    let suma = 0; let fin = -1;
    for (const [a, b] of tramos) { if (b <= fin) continue; suma += b - Math.max(a, fin); fin = b; }
    return { suma: Math.round(suma), alto: innerHeight, piezas: piezas.map((e) => e.className || e.tagName).slice(0, 6) };
  });
  const revisaFijo = async (page, donde, minimo = 0) => {
    const f = await fijo(page);
    comprueba(f.suma <= f.alto * 0.25 && f.suma >= minimo, t(`${donde}: lo fijo mide ${f.suma} px de ${f.alto} (≤ 25 %${minimo ? `, y está` : ''}) [${f.piezas.join(', ')}]`));
  };
  const enVentana = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const b = e.getBoundingClientRect(); return b.height > 0 && b.top >= 0 && b.bottom <= innerHeight; }, sel);
  const aMitad = (page) => page.evaluate(() => { window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) / 2); });
  const pantallas = (page) => page.evaluate(() => +(document.documentElement.scrollHeight / innerHeight).toFixed(2));
  const encima = (page, a, b) => page.evaluate(([a, b]) => {
    const x = document.querySelector(a); if (!x) return false;
    const r = x.getBoundingClientRect();
    return [...document.querySelectorAll(b)].some((y) => { const q = y.getBoundingClientRect(); return q.width && r.left < q.right && q.left < r.right && r.top < q.bottom && q.top < r.bottom; });
  }, [a, b]);

  for (const [ancho, alto] of [[1366, 768], [1440, 900], [1920, 1080]]) {
    const d = `${ancho}×${alto}`;
    /* ── Asistencia: grupo de 25 en su día 3 ── */
    await bloque(`asistencia ${d}`, async () => {
      const { c, page, errores } = await nuevo(ancho, alto, vol);
      await page.goto(BASE + `asistencia.html?folio=${G25}`);
      await page.waitForSelector('.asistencia-fila img[src^="blob:"], .asistencia-fila img[src^="data:image"]', { state: 'attached' }).catch(() => null);
      await page.waitForTimeout(300);
      // La franja: el día, el grupo, la regla y la leyenda en dos renglones (alto de una sola pieza)
      const franja = await page.evaluate(() => { const f = document.querySelector('.franja-dia'); const r = f.getBoundingClientRect(); const h = document.querySelector('[data-titulo-dia]').getBoundingClientRect(); const reg = document.querySelector('[data-regla]').getBoundingClientRect(); return { alto: Math.round(r.height), juntos: Math.abs(h.top - reg.top) < h.height }; });
      comprueba(franja.juntos && franja.alto <= 120, t(`${d}: la franja del día lleva el día, el grupo, la regla y la leyenda en dos o tres renglones (${franja.alto} px; la regla junto al día)`));
      await revisaVista(page, ['[data-titulo-dia]', '[data-guardar]', '[data-todas]', '[data-totales]'], `asistencia ${d}`);
      // Una persona por renglón, como el pase de lista (cambio de Liber del 25/10/2026, 14:54: ya no en rejilla), en orden
      // alfabético; renglón compacto con la fotografía de 64 × 80 y «¿Asistió? Sí / No» a la derecha, en el mismo renglón
      const filas = await page.evaluate(() => {
        const f = [...document.querySelectorAll('.asistencia-fila')];
        const cajas = f.map((x) => x.getBoundingClientRect());
        const unaColumna = cajas.every((b, i) => !i || (b.top >= cajas[i - 1].bottom - 1 && Math.abs(b.left - cajas[0].left) < 1));
        const derecha = f.every((x) => { const q = x.querySelector('.asis-quien').getBoundingClientRect(); const o = x.querySelector('.asis-opciones').getBoundingClientRect(); return o.left >= q.right && o.top < q.bottom && q.top < o.bottom; });
        const foto = document.querySelector('.asistencia-foto').getBoundingClientRect();
        return { n: f.length, unaColumna, derecha, alto: Math.max(...cajas.map((b) => Math.round(b.height))), foto: [Math.round(foto.width), Math.round(foto.height)] };
      });
      comprueba(filas.n === 25 && filas.unaColumna, t(`${d}: las 25 personas hacia abajo, una por renglón, en una sola columna`));
      comprueba(filas.foto[0] === 64 && filas.foto[1] === 80 && filas.alto <= 100, t(`${d}: renglón compacto (${filas.alto} px como máximo) con la fotografía de 64 × 80 (${filas.foto.join(' × ')})`));
      comprueba(filas.derecha, t(`${d}: «¿Asistió? Sí / No» a la derecha de cada persona, en su mismo renglón`));
      // «¿Asistió? Sí / No» conserva sus controles y su nombre accesible
      const primera = (await page.textContent('.asistencia-fila .asis-nombre')).trim();
      comprueba(await page.getByRole('group', { name: `${primera}, día 3: ¿Asistió?` }).count() === 1 && await page.getByRole('radio', { name: 'Sí' }).count() === 25,
        t(`${d}: «¿Asistió?» sigue siendo el grupo de Sí y No de cada persona, con su nombre («${primera}, día 3: ¿Asistió?»)`));
      const pantallasAsis = await pantallas(page);
      console.log(`INFO  [escritorio C] ${d}: asistencia de 25 mide ${pantallasAsis} pantallas (antes 3.75 a 1440 × 900)`);
      // Barra fija abajo: totales y los dos botones siempre a la vista, también a media lista; el menú de pruebas no la tapa
      await aMitad(page);
      comprueba(await enVentana(page, '[data-guardar]') && await enVentana(page, '[data-todas]') && await enVentana(page, '[data-totales]'),
        t(`${d}: a media lista, «Guardar la asistencia del día 3», «Todas asistieron» y los totales siguen a la vista (barra fija abajo)`));
      await revisaFijo(page, `asistencia ${d}, a media lista`, 40);
      comprueba(!(await encima(page, '.menu-pruebas-boton', '.barra-acciones-fija .asis-totales, .barra-acciones-fija .btn')), t(`${d}: el botón «Menú de pruebas» no tapa los totales ni los botones de la barra`));
      // Marcar a una persona actualiza los totales de la barra
      await page.locator('.asistencia-fila').nth(10).locator('input[value="no"]').check({ force: true });
      comprueba(/^0 asistieron · 1 faltó · 24 sin marcar$/.test((await page.textContent('[data-totales]')).trim()), t(`${d}: los totales de la barra cambian al marcar («${(await page.textContent('[data-totales]')).trim()}»)`));
      await sinDesborde(page, t(`asistencia ${d}`));
      await page.evaluate(() => window.scrollTo(0, 0));
      await revisaAxe(page, `asistencia ${d}`);
      sinErr(errores, `asistencia ${d}`);
      await c.close();
    });

    /* ── Aplicación de examen: el mismo grupo en su día 5 ── */
    await bloque(`aplicar ${d}`, async () => {
      const { c, page, errores } = await nuevo(ancho, alto, examen);
      await page.goto(BASE + `aplicar.html?folio=${G25}`);
      await page.waitForSelector('[data-filas] tr .examen-foto-boton img');
      await page.waitForTimeout(300);
      comprueba(await page.locator('[data-grupo] .aviso').count() === 0, t(`${d}: el día del examen, con los días capturados, no hay avisos del grupo`));
      // Los datos del grupo en una línea de datos (uno o dos renglones), no en cinco
      const datosAlto = await page.evaluate(() => Math.round(document.querySelector('.grupo-en-linea > .datos').getBoundingClientRect().height));
      // ≤ 100 px desde el 15/12/2026: con el menú plegado de 72 px (antes 56) y la letra de la CI, a 1366 px caben en tres renglones
      comprueba(datosAlto <= 100, t(`${d}: los cinco datos del grupo en una línea de datos (${datosAlto} px; antes ≈ 240)`));
      // Franja: título y cuenta corta a la vista; «Imprimir los códigos» va en ella, pero sin presentes no se ve (revelado
      // progresivo, 11/12/2026: aparece con la primera persona presente; se revisa a la vista más abajo, a media lista)
      await revisaVista(page, ['#t-pase-lista', '[data-cuenta-corta]'], `aplicar ${d}`);
      comprueba(await page.evaluate(() => Boolean(document.querySelector('[data-franja-accion] [data-imprimir]'))) && await page.isHidden('[data-imprimir]'),
        t(`${d}: «Imprimir los códigos» va en la franja de arriba y, sin presentes, no se ve`));
      const corta = async () => (await page.textContent('[data-cuenta-corta]')).replace(/\s+/g, ' ').trim();
      comprueba(/^0 presentes · 0 no llegaron · \d+ por pasar lista · de \d+ con derecho$/.test(await corta()), t(`${d}: la cuenta corta de la franja («${await corta()}»)`));
      // Una persona por renglón, con su fotografía de 96 px (no más chica: es la verificación de identidad)
      const filas = await page.evaluate(() => {
        const f = [...document.querySelectorAll('[data-filas] tr')];
        const tops = f.map((x) => Math.round(x.getBoundingClientRect().top));
        const fotos = [...document.querySelectorAll('[data-filas] .examen-foto-lista')].map((x) => Math.round(x.getBoundingClientRect().width));
        const altos = f.map((x) => Math.round(x.getBoundingClientRect().height));
        return { n: f.length, unoPorRenglon: new Set(tops).size === f.length, fotoMin: Math.min(...fotos), altoMax: Math.max(...altos) };
      });
      comprueba(filas.n === 25 && filas.unoPorRenglon, t(`${d}: las 25 personas una por renglón, en una sola columna`));
      comprueba(filas.fotoMin >= 96 && filas.altoMax <= 150, t(`${d}: renglones compactos (${filas.altoMax} px como máximo; antes ≈ 160) con la fotografía de ${filas.fotoMin} px`));
      comprueba(await page.locator('[data-filas] tr', { hasText: 'Sin derecho a examen' }).count() > 0, t(`${d}: «Sin derecho a examen» se ve en su renglón`));
      // Presente: el código grande en su renglón y la cuenta corta lo cuenta
      for (const n of [1, 2]) {
        await page.locator('[data-filas] [data-accion="presente"]').first().click();
        await page.waitForFunction((k) => document.querySelectorAll('[data-filas] .examen-codigo').length === k, n);
      }
      const codigo = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('[data-filas] .examen-codigo')).fontSize));
      comprueba(codigo >= 20, t(`${d}: ya presente, su código va grande (${codigo} px)`));
      comprueba(/^2 presentes · /.test(await corta()), t(`${d}: la cuenta corta cuenta a las presentes («${await corta()}»)`));
      console.log(`INFO  [escritorio C] ${d}: aplicar el examen con 25 mide ${await pantallas(page)} pantallas (antes 6.47 a 1440 × 900)`);
      // A media lista la franja sigue arriba, y no pasa del 25 %
      await aMitad(page);
      comprueba(await enVentana(page, '#t-pase-lista') && await enVentana(page, '[data-cuenta-corta]') && await enVentana(page, '[data-imprimir]'),
        t(`${d}: a media lista, el título, la cuenta e «Imprimir los códigos» siguen a la vista (franja fija arriba)`));
      await revisaFijo(page, `aplicar ${d}, a media lista`, 40);
      await sinDesborde(page, t(`aplicar ${d}`));
      await page.evaluate(() => window.scrollTo(0, 0));
      await revisaAxe(page, `aplicar ${d}`);
      sinErr(errores, `aplicar ${d}`);
      await c.close();
    });

    /* ── Aplicación de examen fuera de su día: los dos avisos en una sola fila ── */
    await bloque(`aplicar con avisos ${d}`, async () => {
      const { c, page, errores } = await nuevo(ancho, alto, vol);
      await page.goto(BASE + `aplicar.html?folio=${G25}`);
      await page.waitForSelector('[data-grupo] .aviso');
      const tops = await page.$$eval('.avisos-grupo > .aviso', (l) => l.map((x) => Math.round(x.getBoundingClientRect().top)));
      comprueba(tops.length === 2 && tops[0] === tops[1], t(`${d}: los dos avisos del grupo en una sola fila`));
      await sinDesborde(page, t(`aplicar con avisos ${d}`));
      sinErr(errores, `aplicar con avisos ${d}`);
      await c.close();
    });

    /* ── Ficha del grupo en curso (25 personas) ── */
    await bloque(`ficha del grupo ${d}`, async () => {
      const { c, page, errores } = await nuevo(ancho, alto, vol);
      await page.goto(BASE + `grupo.html?folio=${G25}`);
      await page.waitForSelector('[data-pestanas][data-listo]');
      await revisaVista(page, ['#t-grupo', '[data-situacion] .estado', '[data-cupo-texto]', '[role="tab"]'], `ficha ${d}`);
      const cab = await page.evaluate(() => {
        const ti = document.querySelector('#t-grupo').getBoundingClientRect();
        const cu = document.querySelector('[data-cupo]').getBoundingClientRect();
        const pares = [...document.querySelectorAll('[data-datos] .datos-par')].map((x) => Math.round(x.getBoundingClientRect().top));
        return { derecha: cu.left > ti.right && cu.top < ti.bottom, columnas: pares.filter((v) => v === pares[0]).length };
      });
      comprueba(cab.derecha, t(`${d}: el cupo va a la derecha de la cabeza`));
      comprueba(cab.columnas === 3, t(`${d}: los datos del curso en una rejilla de 3 columnas (${cab.columnas})`));
      // Pestañas del estándar: «Personas del grupo» abierta; «Asistencia por día» con el teclado (flecha derecha)
      const tabs = page.getByRole('tab');
      comprueba(await tabs.count() === 2 && (await tabs.nth(0).textContent()).trim() === 'Personas del grupo' && (await tabs.nth(1).textContent()).trim() === 'Asistencia por día'
        && await tabs.nth(0).getAttribute('aria-selected') === 'true' && await page.isVisible('[data-filas] tr') && !(await page.isVisible('[data-conc-filas] tr')),
        t(`${d}: «Personas del grupo» y «Asistencia por día» como pestañas; abre en «Personas del grupo»`));
      await tabs.nth(0).focus();
      await page.keyboard.press('ArrowRight');
      comprueba(await tabs.nth(1).getAttribute('aria-selected') === 'true' && await page.isVisible('[data-conc-filas] tr') && !(await page.isVisible('[data-filas] tr'))
        && await page.evaluate(() => document.activeElement && document.activeElement.id === 'pt-asistencia'),
        t(`${d}: con la flecha derecha se abre «Asistencia por día», con el foco en su pestaña`));
      comprueba(await page.locator('[data-conc-filas] tr').count() === 25 && await page.locator('[data-filas] tr').count() === 25, t(`${d}: las dos vistas conservan a las 25 personas`));
      console.log(`INFO  [escritorio C] ${d}: ficha del grupo de 25 mide ${await pantallas(page)} pantallas (antes 4.19 a 1440 × 900)`);
      await revisaFijo(page, `ficha ${d}`);
      await sinDesborde(page, t(`ficha ${d}`));
      await revisaAxe(page, `ficha ${d}`);
      sinErr(errores, `ficha ${d}`);
      await c.close();
    });

    /* ── Ficha del grupo con el perfil de Capacitación: el panel en una columna lateral ── */
    await bloque(`ficha de capacitación ${d}`, async () => {
      const { c, page, errores } = await nuevo(ancho, alto);
      await page.goto(BASE + `grupo.html?folio=${CAPACITACION}&perfil=capacitacion`);
      await page.waitForSelector('#confirmar[data-formkit="listo"]');
      const lado = await page.evaluate(() => {
        const g = document.querySelector('section[aria-labelledby="t-grupo"]').getBoundingClientRect();
        const p = document.querySelector('[data-confirmar]').getBoundingClientRect();
        return p.left >= g.right && Math.abs(p.top - g.top) < 2;
      });
      comprueba(lado, t(`${d}: «Persona instructora y confirmación» va en una columna lateral, junto a la ficha`));
      await revisaVista(page, ['#t-grupo', '#t-confirmar', '[data-asignar="principal"]'], `ficha de capacitación ${d}`);
      await sinDesborde(page, t(`ficha de capacitación ${d}`));
      await revisaAxe(page, `ficha de capacitación ${d}`);
      sinErr(errores, `ficha de capacitación ${d}`);
      await c.close();
    });
  }

  /* ── Menos de 700 px de alto: nada fijo ── */
  await bloque('1440 × 650', async () => {
    for (const [url, cuerpo, sel] of [[`asistencia.html?folio=${G25}`, vol, '.asistencia-fila'], [`aplicar.html?folio=${G25}`, examen, '[data-filas] tr']]) {
      const { c, page } = await nuevo(1440, 650, cuerpo);
      await page.goto(BASE + url);
      await page.waitForSelector(sel);
      await aMitad(page);
      const f = await fijo(page);
      comprueba(f.suma === 0, t(`1440 × 650, ${url.split('?')[0]}: con menos de 700 px de alto nada queda fijo (${f.suma} px)`));
      await c.close();
    }
  });

  /* ── Teléfono (390 px): nada del acomodo de escritorio; el orden y el alto de antes ── */
  await bloque('390 px', async () => {
    const { c, page, errores } = await nuevo(390, 844, vol);
    await page.goto(BASE + `asistencia.html?folio=${G25}`);
    await page.waitForSelector('.asistencia-fila');
    const asis = await page.evaluate(() => ({
      rejilla: getComputedStyle(document.querySelector('.personas-renglon')).display, barra: getComputedStyle(document.querySelector('.barra-acciones-fija')).position,
      franja: getComputedStyle(document.querySelector('.franja-dia')).display, foto: Math.round(document.querySelector('.asistencia-foto').getBoundingClientRect().width),
      orden: ['[data-titulo-dia]', '[data-bajada]', '[data-regla]', '[data-leyenda]', '.asistencia-fila', '[data-guardar]'].map((s) => document.querySelector(s).getBoundingClientRect().top)
    }));
    comprueba(asis.rejilla === 'block' && asis.barra === 'static' && asis.franja === 'block' && asis.foto === 44 && asis.orden.every((v, i) => !i || v > asis.orden[i - 1]),
      t('390 px: «Asistencia» como antes (lista de una columna con la fotografía de 44 px, sin barra fija; día, grupo, regla, leyenda, lista y «Guardar» en ese orden)'));
    comprueba(await pantallas(page) <= 6.7 * 1.10, t(`390 px: «Asistencia» con 25 no crece (${await pantallas(page)} pantallas; antes 6.7, con 10 % de margen por la tipografía de cada máquina)`));
    await page.goto(BASE + `aplicar.html?folio=${G25}`);
    await page.waitForSelector('[data-filas] tr');
    const apl = await page.evaluate(() => ({
      imprimir: Boolean(document.querySelector('.examen-herramientas [data-imprimir]')), corta: getComputedStyle(document.querySelector('[data-cuenta-corta]')).display,
      sticky: getComputedStyle(document.querySelector('#t-pase-lista')).position, datos: getComputedStyle(document.querySelector('.grupo-en-linea > .datos')).display
    }));
    comprueba(apl.imprimir && apl.corta === 'none' && apl.sticky === 'static' && apl.datos === 'grid', t('390 px: «Aplicación de examen» como antes («Imprimir los códigos» después de los pasos del examen, sin franja fija ni cuenta corta, datos en ficha)'));
    comprueba(await pantallas(page) <= 15.43 * 1.10, t(`390 px: «Aplicación de examen» con 25 no crece (${await pantallas(page)} pantallas; antes 15.43, con 10 % de margen por la tipografía de cada máquina)`));
    await page.goto(BASE + `grupo.html?folio=${G25}`);
    await page.waitForSelector('[data-conc-filas] tr');
    comprueba(await page.locator('[data-pestanas]').count() === 0 && await page.isVisible('[data-filas] tr') && await page.isVisible('[data-conc-filas] tr'),
      t('390 px: la ficha del grupo sin pestañas, con «Personas del grupo» y «Asistencia por día» una debajo de otra'));
    comprueba(await pantallas(page) <= 15.11 * 1.10, t(`390 px: la ficha del grupo con 25 no crece (${await pantallas(page)} pantallas; antes 15.11, con 10 % de margen por la tipografía de cada máquina)`));
    await revisaAxe(page, '390 px: ficha del grupo');
    sinErr(errores, '390 px');
    await c.close();
  });
}
// Fecha ISO más n días (sin depender de la zona de la máquina)
function APD_SUMA_DIAS(iso, n) { const f = new Date(`${iso}T12:00:00Z`); f.setUTCDate(f.getUTCDate() + n); return f.toISOString().slice(0, 10); }

const APD_NOMBRE = (p) => [p.nombre, p.primer_apellido, p.segundo_apellido].filter(Boolean).join(' ').toUpperCase();

// El mapa de Google de «Mis trámites» (P68) se contesta con una página mínima: herramientas/sin-google.mjs
const navegador = navegadorSinGoogle(await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}));
// Cada parte corre aunque otra se detenga (auditoría 2026-10-19, A1-02): antes, la primera parte que se detenía
// terminaba la batería y las siguientes no corrían. La parte detenida cuenta como falla.
const detenidas = [];
async function parte(nombre, fn) {
  try { await fn(); } catch (e) {
    detenidas.push(nombre);
    mal(`[${nombre}] la parte se detuvo: ${String(e.message || e).split('\n')[0]}`);
    if (process.env.PILA) console.error(e.stack);
  }
}
/* ── Configuración, bloque 1 (13/12/2026; SOLO=configuracion) ──
   El grupo guarda los cupos, la duración, la asistencia y la calificación mínima de su curso al crearse (apd.grupo). Si la
   Secretaría cambia después el curso, el grupo ya creado conserva los suyos (lineamientos, arts. 8 y 37). Se simula el cambio
   del curso en los datos que recibe la pantalla (3 días, los 3 obligatorios, 9.0, cupo 2 a 4) y se revisa un grupo en curso. */
async function configuracionBloque1(navegador) {
  const t = (m) => `[configuración 1] ${m}`;
  const g = datos.grupo.find((x) => x.folio === 'APD-G-2026-003');
  comprueba(datos.grupo.every((x) => x.dias_duracion >= 1 && x.dias_minimos_asistencia >= 1 && x.calificacion_minima != null),
    t('cada grupo de los datos trae la duración, la asistencia y la calificación mínima que guardó al crearse'));
  for (const [ancho, alto] of [[390, 844], [1280, 900]]) {
    const { c, page, errores } = await contexto26(navegador, ancho, alto);
    try {
      await page.route(/datos\/ficticios\.json/, async (ruta) => {
        const r = await ruta.fetch();
        const d = await r.json();
        for (const k of d.curso) if (k.tipo_acreditacion === 'poda' && k.modalidad === 'nueva') Object.assign(k, { dias_duracion: 3, dias_minimos_asistencia: 3, calificacion_minima: 9, cupo_minimo: 2, cupo_maximo: 4 });
        await ruta.fulfill({ response: r, json: d });
      });
      await page.goto(BASE + `grupo.html?folio=${g.folio}&perfil=capacitacion`);
      await page.waitForFunction(() => /Duración/.test(document.body.innerText), null, { timeout: 8000 }).catch(() => null);
      const ficha = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ');
      comprueba(/Duración 5 días/.test(ficha), t(`${ancho} px: con el curso cambiado a 3 días, la ficha del grupo en curso sigue diciendo 5 días`));
      const reglas = await page.evaluate(async (folio) => {
        const d = await APD.cargar();
        const gr = d.grupo.find((x) => x.folio === folio);
        const r = APD.cursoDelGrupo(d, gr); const k = APD.curso(d, gr.tipo_acreditacion, gr.modalidad);
        return [r.dias_duracion, r.dias_minimos_asistencia, Number(r.calificacion_minima), r.cupo_maximo, k.dias_duracion, APD.ultimoDia(d, gr)];
      }, g.folio);
      comprueba(reglas.slice(0, 5).join() === '5,4,7,25,3' && reglas[5] === APD_SUMA(g.fecha_inicio, 4),
        t(`${ancho} px: APD.cursoDelGrupo da las del grupo (5 días, 4 de asistencia, 7.0, cupo 25) aunque el curso diga 3; el examen sigue el día 5 (${reglas.join(', ')})`));
      await page.goto(BASE + `asistencia.html?folio=${g.folio}&perfil=instructor`);
      await page.waitForFunction(() => /se necesitan/.test(document.body.innerText), null, { timeout: 8000 }).catch(() => null);
      const asis = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ');
      comprueba(/se necesitan 4 de 5 días/.test(asis), t(`${ancho} px: la asistencia del grupo en curso sigue pidiendo 4 de 5 días`));
      comprueba(errores.length === 0, t(`${ancho} px: sin errores en la consola${errores.length ? `: ${errores.join(' | ')}` : ''}`));
    } finally { await c.close(); }
  }
}
/* Configuración, bloque 2 (13/12/2026): lugar y hora del examen, lugar del curso, teléfono y correo de informes, tope de
   meses para empezar un grupo, tolerancia de la continuidad de poda (art. 18) y calendario de días inhábiles salen de la
   base: se cambian en los datos y las pantallas los siguen, sin tocar el código. */
async function configuracionBloque2(navegador) {
  const t = (m) => `[configuración 2] ${m}`;
  const g = datos.grupo.find((x) => x.folio === 'APD-G-2026-003');
  const claves = ['curso_lugar', 'examen_lugar', 'examen_hora', 'informes_telefono', 'informes_correo', 'meses_tope_inicio_grupo', 'dias_tolerancia_continuidad'];
  comprueba(claves.every((k) => datos.parametro.some((p) => p.clave === k)) && Array.isArray(datos.dia_inhabil),
    t('los datos traen los siete parámetros nuevos y el calendario de días inhábiles (vacío)'));
  const cambia = { curso_lugar: 'Salón de prueba del Vivero', examen_lugar: 'Aula de cómputo de prueba', examen_hora: '10:30',
    informes_telefono: '55 0000 0000', informes_correo: 'informes@ejemplo.local', meses_tope_inicio_grupo: '3', dias_tolerancia_continuidad: '45' };
  for (const [ancho, alto] of [[390, 844], [1280, 900]]) {
    const { c, page, errores } = await contexto26(navegador, ancho, alto);
    try {
      await page.route(/datos\/ficticios\.json/, async (ruta) => {
        const r = await ruta.fetch();
        const d = await r.json();
        for (const p of d.parametro) if (p.clave in cambia) p.valor = cambia[p.clave];
        d.dia_inhabil = [{ fecha: '2027-01-13', motivo: 'Día de prueba', fundamento: null, activo: true },
          { fecha: '2027-01-20', motivo: 'Desactivado', fundamento: null, activo: false }];
        await ruta.fulfill({ response: r, json: d });
      });
      await page.goto(BASE + 'index.html');
      await page.waitForFunction(() => /ejemplo\.local/.test(document.body.innerText), null, { timeout: 8000 }).catch(() => null);
      const inicio = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ');
      comprueba(/9:00 a 15:00 \(teléfono 55 0000 0000, correo informes@ejemplo\.local\)\./.test(inicio),
        t(`${ancho} px: la ayuda de inicio da el teléfono y el correo de informes en cuanto dejan de estar pendientes`));
      comprueba(/a más tardar 45 días naturales después de que venza/.test(inicio), t(`${ancho} px: inicio explica la continuidad de poda con el parámetro (45 días)`));
      const reglas = await page.evaluate(() => APD.cargar().then((d) => {
        const ac = (id, emitida, vence) => ({ id, solicitante_id: 'p', tipo_acreditacion: 'poda', emitida_en: emitida, vence_en: vence });
        const podas = { acreditacion: [ac('a1', '2023-01-10', '2024-01-10'), ac('a2', '2024-02-20', '2025-02-20')] };
        const con = (dias) => APD.podaContinuaDesde(Object.assign({}, podas, { parametro: [{ clave: 'dias_tolerancia_continuidad', valor: String(dias) }] }), { id: 'p' }, '2024-06-01');
        return [APD.esHabil('2027-01-13'), APD.esHabil('2027-01-20'), APD.esHabil('2027-01-14'), APD.diasInhabiles().join(), con(30), con(45),
          APD.lugarExamen(d), APD.lugarCurso(d), APD.horaExamen(d), APD.informes(d)];
      }));
      comprueba(reglas[0] === false && reglas[1] === true && reglas[2] === true && reglas[3] === '2027-01-13',
        t(`${ancho} px: el día activo del calendario es inhábil; el desactivado y los demás de lunes a viernes, hábiles (${reglas.slice(0, 4).join(', ')})`));
      comprueba(reglas[4] === '2024-02-20' && reglas[5] === '2023-01-10',
        t(`${ancho} px: art. 18: emitida 41 días después del vencimiento, corta la cuenta con 30 de tolerancia y no con 45 (${reglas[4]}, ${reglas[5]})`));
      comprueba(reglas[6] === 'Aula de cómputo de prueba' && reglas[7] === 'Salón de prueba del Vivero' && reglas[8] === '10:30'
        && reglas[9] === 'de lunes a viernes, de 9:00 a 15:00; teléfono 55 0000 0000, correo informes@ejemplo.local',
        t(`${ancho} px: lugar del examen, del curso, hora del examen e informes salen de los parámetros (${reglas.slice(6).join(' | ')})`));
      await page.goto(BASE + `grupo.html?folio=${g.folio}&perfil=capacitacion`);
      await page.waitForFunction(() => /Lugar del examen/.test(document.body.innerText), null, { timeout: 8000 }).catch(() => null);
      const ficha = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ');
      comprueba(/Lugar del curso:? Salón de prueba del Vivero/.test(ficha) && /Lugar del examen:? Aula de cómputo de prueba, a las 10:30/.test(ficha) && !/PILARES/.test(ficha),
        t(`${ancho} px: la ficha del grupo da el lugar del curso y el lugar y la hora del examen de los parámetros`));
      const razones = await page.evaluate(() => APD.cargar().then((d) => {
        const P = window.APD_PERSONAL;
        const r1 = P.razonNoInicio(d, 'poda', 'nueva', '2027-01-11');
        const r2 = P.razonNoInicio(d, 'poda', 'nueva', APD.sumaDias(P.ultimoDiaPosible(d), 7));
        return [r1 && r1.clave, r1 && r1.texto, r2 && r2.clave, r2 && r2.texto, P.ultimoDiaPosible(d) === APD.sumaMeses(APD.hoy(d), 3)];
      }));
      comprueba(razones[0] === 'inhabil' && /13\/01\/2027 es día inhábil \(Día de prueba\)/.test(razones[1]),
        t(`${ancho} px: una semana con un día del calendario no se puede, con su motivo (${razones[1]})`));
      comprueba(razones[2] === 'lejana' && /falta más de 3 meses/.test(razones[3]) && razones[4] === true,
        t(`${ancho} px: el tope para empezar un grupo sale del parámetro (3 meses: ${razones[3]})`));
      comprueba(errores.length === 0, t(`${ancho} px: sin errores en la consola${errores.length ? `: ${errores.join(' | ')}` : ''}`));
    } finally { await c.close(); }
  }
}
/* Configuración, bloque 3 (13/12/2026): la pantalla «Configuración». La administración cambia un valor con su motivo y
   las demás pantallas lo usan; un plazo de los lineamientos pide el fundamento; capacitación sólo cambia lo del curso y
   del examen; el nivel C sólo se consulta; el calendario de días inhábiles se llena y se desactiva; axe sin fallas. */
async function configuracionBloque3(navegador) {
  const t = (m) => `[configuración 3] ${m}`;
  for (const [ancho, alto] of [[390, 844], [1280, 900]]) {
    const { c, page, errores } = await contexto26(navegador, ancho, alto);
    try {
      await page.goto(BASE + 'configuracion.html');
      await page.waitForSelector('[data-cambiar="examen_lugar"]');
      const vista = await page.evaluate(() => ({
        temas: [...document.querySelectorAll('[data-tema]')].map((x) => x.dataset.tema),
        cambiar: document.querySelectorAll('[data-cambiar]').length,
        c: [...document.querySelectorAll('[data-tema="sistema"] [data-cambiar]')].length,
        editor: document.querySelector('[data-editor]').hidden,
        menu: [...document.querySelectorAll('[data-sesion-personal] a')].map((a) => (a.querySelector('.menu-nombre')?.firstChild || a).textContent.trim()),
        actual: (document.querySelector('[data-sesion-personal] a[aria-current="page"] .menu-nombre')?.firstChild || {}).textContent?.trim()
      }));
      comprueba(vista.temas.length === 8 && vista.cambiar === 49 && vista.c === 0 && vista.editor && vista.menu.includes('Configuración') && vista.actual === 'Configuración',
        t(`${ancho} px: administración ve los 8 apartados y puede cambiar 49 valores (con los datos de la cuenta para pagar, el RFC emisor de la factura, los días que se guarda la fotografía anterior, las citas de cotejo por horario, las reprogramaciones de la cita, los días para reabrir, las preguntas y minutos de los dos exámenes y quien firma la credencial); los de sólo consulta no tienen «Cambiar»; el formulario nace oculto (${vista.temas.length}, ${vista.cambiar}, ${vista.c})`));
      if (process.env.AXE) {
        // Por el protocolo del navegador (la política de contenido no deja scripts en línea), las reglas de «accesibilidad»
        if (!(await page.evaluate(() => Boolean(window.axe)))) await page.evaluate(readFileSync(process.env.AXE, 'utf8'));
        const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations
          .map((x) => `${x.id} (${x.nodes.length}): ${x.nodes.map((m) => m.html.slice(0, 100)).join(' || ')}`));
        comprueba(!v.length, t(`${ancho} px: axe sin fallas${v.length ? `: ${v.join(', ')}` : ''}`));
      }
      // Un valor de operación, con su motivo
      await page.click('[data-cambiar="examen_lugar"]');
      await page.fill('#valor', 'Aula de cómputo de prueba');
      await page.click('#form-parametro [data-accion="enviar"]');
      await page.waitForTimeout(300);
      const sinMotivo = await page.evaluate(() => document.querySelector('#form-parametro').innerText.replace(/\s+/g, ' '));
      comprueba(/Motivo del cambio/.test(sinMotivo) && /Complete «Motivo del cambio»/.test(sinMotivo), t(`${ancho} px: sin motivo no se guarda y lo dice`));
      await page.fill('#motivo', 'El salón de cómputo estará en obra');
      await Promise.all([page.waitForNavigation(), page.click('#form-parametro [data-accion="enviar"]')]);
      await page.waitForSelector('[data-resultado]:not([hidden])');
      const tras = await page.evaluate(() => [document.querySelector('[data-resultado]').innerText.replace(/\s+/g, ' '),
        document.querySelector('[data-valor="examen_lugar"]').textContent, document.querySelector('[data-clave="examen_lugar"] .config-valor-cambio').textContent]);
      comprueba(/«Lugar del examen» cambiado/.test(tras[0]) && tras[1] === 'Aula de cómputo de prueba' && /Motivo: El salón de cómputo estará en obra/.test(tras[2]) && /Alberto Ejemplo Administrador/.test(tras[2]) && /09\/12\/2026/.test(tras[2]),
        t(`${ancho} px: el cambio se guarda, se ve el valor nuevo y el historial dice quién y por qué (${tras[2]})`));
      await page.goto(BASE + `grupo.html?folio=APD-G-2026-003&perfil=capacitacion`);
      await page.waitForFunction(() => /Lugar del examen/.test(document.body.innerText), null, { timeout: 8000 }).catch(() => null);
      comprueba(/Lugar del examen:? Aula de cómputo de prueba/.test((await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ')), t(`${ancho} px: la ficha del grupo ya usa el lugar nuevo`));
      // Un plazo de los lineamientos: pide el fundamento (revelado progresivo) y un valor mal escrito no pasa
      await page.goto(BASE + 'configuracion.html');
      await page.waitForSelector('[data-cambiar="dias_alerta_espera"]');
      const fundOculto = await page.evaluate(() => document.querySelector('[data-campo="fundamento"]').offsetParent === null);
      await page.click('[data-cambiar="dias_alerta_espera"]');
      const fundVisible = await page.evaluate(() => document.querySelector('[data-campo="fundamento"]').offsetParent !== null);
      await page.fill('#valor', 'veinte'); await page.fill('#motivo', 'Más tiempo para juntar el cupo');
      await page.fill('#fundamento', 'Acuerdo de prueba publicado en la Gaceta Oficial');
      await page.click('#form-parametro [data-accion="enviar"]');
      await page.waitForTimeout(300);
      const mal = await page.evaluate(() => document.querySelector('#form-parametro').innerText.replace(/\s+/g, ' '));
      await page.fill('#valor', '20');
      await Promise.all([page.waitForNavigation(), page.click('#form-parametro [data-accion="enviar"]')]);
      await page.waitForSelector('[data-resultado]:not([hidden])');
      const b = await page.evaluate(() => document.querySelector('[data-clave="dias_alerta_espera"] .config-valor-cambio').textContent);
      comprueba(fundOculto && fundVisible && /número entero/.test(mal) && /Fundamento: Acuerdo de prueba publicado/.test(b),
        t(`${ancho} px: un plazo de los lineamientos pide el fundamento (oculto hasta elegirlo), rechaza «veinte» y guarda 20 con su fundamento`));
      // El calendario: agregar un día y desactivarlo
      await page.click('[data-inhabil-agregar]');
      await page.fill('#fecha', '16/01/2027'); await page.fill('#motivo_dia', 'Día de prueba');
      await page.click('#form-inhabil [data-accion="enviar"]');
      await page.waitForTimeout(300);
      const sabado = await page.evaluate(() => document.querySelector('#form-inhabil').innerText.replace(/\s+/g, ' '));
      await page.fill('#fecha', '13/01/2027');
      await Promise.all([page.waitForNavigation(), page.click('#form-inhabil [data-accion="enviar"]')]);
      await page.waitForSelector('[data-resultado]:not([hidden])');
      const dia = await page.evaluate(() => [document.querySelector('[data-inhabiles-cuenta]').textContent, APD.esHabil('2027-01-13')]);
      await page.click('[data-dia="2027-01-13"]');
      await Promise.all([page.waitForNavigation(), page.click('dialog[open] [data-r="si"]')]);
      await page.waitForSelector('[data-resultado]:not([hidden])');
      const quitado = await page.evaluate(() => [document.querySelector('[data-inhabiles-cuenta]').textContent, APD.esHabil('2027-01-13')]);
      comprueba(/lunes a viernes/.test(sabado) && /1 día inhábil/.test(dia[0]) && dia[1] === false && /Ninguno/.test(quitado[0]) && quitado[1] === true,
        t(`${ancho} px: el sábado no se acepta; el 18/11 se agrega como inhábil y, al desactivarlo, vuelve a ser hábil`));
      // Capacitación: sólo lo del curso y del examen; el directivo, sólo consulta
      await page.goto(BASE + 'configuracion.html?perfil=capacitacion');
      await page.waitForSelector('[data-cuenta]:not(:empty)');
      const cap = await page.evaluate(() => [[...document.querySelectorAll('[data-cambiar]')].map((x) => x.dataset.cambiar).sort().join(), document.querySelector('[data-inhabil-agregar-marco]').hidden]);
      await page.goto(BASE + 'configuracion.html?perfil=directivo');
      await page.waitForSelector('[data-cuenta]:not(:empty)');
      const dir = await page.evaluate(() => [document.querySelectorAll('[data-cambiar]').length, document.querySelector('[data-cuenta]').textContent]);
      comprueba(cap[0] === 'curso_hora_entrada,curso_hora_salida,curso_lugar,examen_hora,examen_lugar' && cap[1] && dir[0] === 0 && /sólo puede consultarlos/.test(dir[1]),
        t(`${ancho} px: capacitación sólo cambia los 5 valores del curso y del examen, sin el calendario; el directivo sólo consulta (${cap[0]})`));
      if (ancho === 390) await captura(page, 'configuracion-directivo-telefono');
      comprueba(errores.length === 0, t(`${ancho} px: sin errores en la consola${errores.length ? `: ${errores.join(' | ')}` : ''}`));
    } finally { await c.close(); }
  }
}
/* ── Configuración, bloque 4 (SOLO=configuracion4): ajustes de un caso (decisión de Liber del 13/12/2026). En la ficha del
   grupo, Capacitación ajusta el cupo de un grupo en integración (hasta el del curso + cupo_ajuste_maximo, sin bajar del
   mínimo ni de las inscritas) y la hora del examen de un grupo, con motivo; quien arma los grupos y el directivo no ven
   los botones. */
async function configuracionBloque4(navegador) {
  const t = (m) => `[configuración 4] ${m}`;
  for (const [ancho, alto] of [[390, 844], [1280, 900]]) {
    const { c, page, errores } = await contexto26(navegador, ancho, alto);
    const botones = () => page.evaluate(() => [...document.querySelectorAll('[data-acciones] button')].map((b) => b.textContent.trim()));
    try {
      await page.goto(BASE + 'grupo.html?folio=APD-G-2026-004&perfil=capacitacion');
      await page.waitForFunction(() => document.querySelector('[data-cupo-texto]')?.textContent);
      const b0 = await botones();
      const cerrados = await page.evaluate(() => !document.querySelector('#dlg-cupo').open && !document.querySelector('#dlg-hora-examen').open);
      comprueba(b0.includes('Ajustar el cupo') && b0.includes('Cambiar la hora del examen') && cerrados,
        t(`${ancho} px: Capacitación ve «Ajustar el cupo» y «Cambiar la hora del examen» en un grupo en integración; los diálogos nacen cerrados (${b0.join(', ')})`));
      await page.click('[data-acciones] button:text-is("Ajustar el cupo")');
      const ops = await page.evaluate(() => [...document.querySelectorAll('#cupo-maximo option')].map((o) => o.value).filter(Boolean));
      comprueba(ops[0] === '5' && ops[ops.length - 1] === '29' && ops.length === 25, t(`${ancho} px: el cupo va de 5 (mínimo; tiene 4) a 29 (25 del curso + 4) (${ops[0]}–${ops[ops.length - 1]})`));
      if (process.env.AXE) {
        if (!(await page.evaluate(() => Boolean(window.axe)))) await page.evaluate(readFileSync(process.env.AXE, 'utf8'));
        const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations
          .map((x) => `${x.id} (${x.nodes.length}): ${x.nodes.map((m) => m.html.slice(0, 100)).join(' || ')}`));
        comprueba(!v.length, t(`${ancho} px: axe sin fallas con el diálogo del cupo abierto${v.length ? `: ${v.join(', ')}` : ''}`));
      }
      if (ancho === 390) await captura(page, 'configuracion-ajuste-cupo-telefono');
      await page.selectOption('#cupo-maximo', '29');
      await page.click('#ajuste-cupo [data-accion="enviar"]');
      await page.waitForTimeout(300);
      const sinMotivo = await page.evaluate(() => document.querySelector('#ajuste-cupo').innerText.replace(/\s+/g, ' '));
      comprueba(/Complete «Motivo»/.test(sinMotivo), t(`${ancho} px: sin motivo no se guarda el cupo y lo dice`));
      await page.fill('#motivo-cupo', 'La alcaldía pidió que su gente vaya junta');
      await Promise.all([page.waitForNavigation(), page.click('#ajuste-cupo [data-accion="enviar"]')]);
      await page.waitForFunction(() => /Cupo del grupo ajustado/.test(document.body.innerText), null, { timeout: 8000 }).catch(() => null);
      const tras = await page.evaluate(() => [document.body.innerText.replace(/\s+/g, ' '), document.querySelector('[data-cupo-texto]').textContent]);
      comprueba(/Cupo del grupo ajustado/.test(tras[0]) && /de 29 personas/.test(tras[1]), t(`${ancho} px: el cupo se guarda y la ficha dice «${tras[1].slice(0, 40)}»`));
      // La hora del examen de un grupo en curso
      await page.goto(BASE + 'grupo.html?folio=APD-G-2026-003&perfil=capacitacion');
      await page.waitForFunction(() => /Lugar del examen/.test(document.body.innerText), null, { timeout: 8000 }).catch(() => null);
      const b1 = await botones();
      await page.click('[data-acciones] button:text-is("Cambiar la hora del examen")');
      const horas = await page.evaluate(() => [...document.querySelectorAll('#examen-hora option')].map((o) => o.value).filter(Boolean));
      comprueba(!b1.includes('Ajustar el cupo') && horas[0] === 'general' && horas[1] === '09:00' && horas[horas.length - 1] === '14:30',
        t(`${ancho} px: en curso ya no se ajusta el cupo; la hora va de la general y las 9:00 a las 14:30 (${horas.length} opciones)`));
      if (ancho === 390) await captura(page, 'configuracion-ajuste-hora-telefono');
      await page.selectOption('#examen-hora', '11:30');
      await page.fill('#motivo-hora', 'El salón de cómputo está ocupado temprano');
      await Promise.all([page.waitForNavigation(), page.click('#ajuste-hora-examen [data-accion="enviar"]')]);
      await page.waitForFunction(() => /Hora del examen cambiada/.test(document.body.innerText), null, { timeout: 8000 }).catch(() => null);
      const hora = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ');
      comprueba(/Hora del examen cambiada/.test(hora) && /a las 11:30 \(hora de este grupo\)/.test(hora), t(`${ancho} px: la hora se guarda y la ficha dice «a las 11:30 (hora de este grupo)»`));
      if (ancho === 1280) await captura(page, 'configuracion-ajuste-hora-escritorio');
      // Quien arma los grupos y el directivo: sin ajustes
      await page.goto(BASE + 'grupo.html?folio=APD-G-2026-004');
      await page.waitForFunction(() => document.querySelector('[data-cupo-texto]')?.textContent);
      const arma = await botones();
      await page.goto(BASE + 'grupo.html?folio=APD-G-2026-004&perfil=directivo');
      await page.waitForFunction(() => document.querySelector('[data-cupo-texto]')?.textContent);
      const dir = await botones();
      comprueba(!arma.includes('Ajustar el cupo') && !arma.includes('Cambiar la hora del examen') && !dir.includes('Ajustar el cupo') && !dir.includes('Cambiar la hora del examen'),
        t(`${ancho} px: quien arma los grupos y el directivo no ven los ajustes (${arma.join(', ')} · ${dir.join(', ') || 'ninguno'})`));
      comprueba(errores.length === 0, t(`${ancho} px: sin errores en la consola${errores.length ? `: ${errores.join(' | ')}` : ''}`));
    } finally { await c.close(); }
  }
}
/* ── Configuración, bloque 5 (SOLO=configuracion5): los cupos de cada curso y las preguntas y minutos del examen (tarjeta
   del 13/12/2026: «Sí, en un bloque 5»). Nivel B: sólo la administración, con motivo y fundamento. */
async function configuracionBloque5(navegador) {
  const t = (m) => `[configuración 5] ${m}`;
  for (const [ancho, alto] of [[390, 844], [1280, 900]]) {
    const { c, page, errores } = await contexto26(navegador, ancho, alto);
    try {
      await page.goto(BASE + 'configuracion.html');
      await page.waitForSelector('[data-cambiar-cupo="poda/nueva"]');
      const vista = await page.evaluate(() => ({
        cursos: [...document.querySelectorAll('[data-curso]')].map((x) => x.dataset.curso),
        texto: document.querySelector('[data-cupo-curso="poda/nueva"]').textContent,
        examen: [...document.querySelectorAll('[data-tema="examen"] [data-cambiar]')].map((b) => b.dataset.cambiar).sort().join(),
        oculto: document.querySelector('[data-editor-cupo]').hidden,
        firma: document.querySelector('[data-tema="sede_informes"] [data-firma-credencial]')?.textContent || ''
      }));
      comprueba(/^Falta el nombre o el cargo de quien firma/.test(vista.firma),
        t(`${ancho} px: con nombre y cargo pendientes, «Sede e informes» dice que falta quien firma la credencial`));
      comprueba(vista.cursos.length === 4 && vista.texto === 'De 5 a 25 personas' && vista.oculto
        && vista.examen === 'examen_dictaminador_minutos,examen_dictaminador_preguntas,examen_poda_minutos,examen_poda_preguntas,tope_pausa_min',
        t(`${ancho} px: los 4 cursos con sus cupos; el examen con preguntas y minutos de cada uno; el formulario nace oculto (${vista.examen})`));
      await page.click('[data-cambiar-cupo="poda/nueva"]');
      if (process.env.AXE) {
        if (!(await page.evaluate(() => Boolean(window.axe)))) await page.evaluate(readFileSync(process.env.AXE, 'utf8'));
        const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations
          .map((x) => `${x.id} (${x.nodes.length}): ${x.nodes.map((m) => m.html.slice(0, 100)).join(' || ')}`));
        comprueba(!v.length, t(`${ancho} px: axe sin fallas con el formulario de cupos abierto${v.length ? `: ${v.join(', ')}` : ''}`));
      }
      await page.fill('#cupo_minimo', '6');
      await page.fill('#cupo_maximo', '4');
      await page.fill('#motivo_cupo', 'El aula nueva recibe a más personas');
      await page.click('#form-cupo-curso [data-accion="enviar"]');
      await page.waitForTimeout(300);
      const sinFund = await page.evaluate(() => document.querySelector('#form-cupo-curso').innerText.replace(/\s+/g, ' '));
      comprueba(/Complete «Fundamento»/.test(sinFund), t(`${ancho} px: sin fundamento no se guardan los cupos y lo dice`));
      await page.fill('#fundamento_cupo', 'Acuerdo de prueba publicado en la Gaceta Oficial');
      await page.click('#form-cupo-curso [data-accion="enviar"]');
      await page.waitForTimeout(300);
      const alReves = await page.evaluate(() => document.querySelector('#form-cupo-curso').innerText.replace(/\s+/g, ' '));
      comprueba(/no puede ser menor que el mínimo/.test(alReves), t(`${ancho} px: un máximo menor que el mínimo no se acepta`));
      await page.fill('#cupo_maximo', '20');
      await Promise.all([page.waitForNavigation(), page.click('#form-cupo-curso [data-accion="enviar"]')]);
      await page.waitForSelector('[data-resultado]:not([hidden])');
      const tras = await page.evaluate(() => [document.querySelector('[data-resultado]').innerText.replace(/\s+/g, ' '),
        document.querySelector('[data-cupo-curso="poda/nueva"]').textContent, document.querySelector('[data-curso="poda/nueva"] .config-valor-cambio').textContent]);
      comprueba(/Cupos de Poda y derribo · nueva cambiados/.test(tras[0]) && tras[1] === 'De 6 a 20 personas' && /Motivo: El aula nueva/.test(tras[2]) && /Fundamento: Acuerdo de prueba/.test(tras[2]),
        t(`${ancho} px: los cupos se guardan, se ven y el historial dice el motivo y el fundamento (${tras[1]})`));
      if (ancho === 390) await captura(page, 'configuracion-cupos-curso-telefono');
      // El grupo ya creado conserva su cupo; un grupo nuevo usaría el del curso
      const cupos = await page.evaluate(() => APD.cargar().then((d) => [d.grupo.find((g) => g.folio === 'APD-G-2026-004').cupo_maximo, APD.curso(d, 'poda', 'nueva').cupo_maximo]));
      comprueba(cupos[0] === 25 && cupos[1] === 20, t(`${ancho} px: el grupo ya creado conserva 25; el curso dice 20 para los nuevos`));
      // Minutos del examen de poda
      await page.click('[data-cambiar="examen_poda_minutos"]');
      await page.fill('#valor', '90');
      await page.fill('#motivo', 'El área técnica pide más tiempo');
      await page.fill('#fundamento', 'Acuerdo de prueba publicado en la Gaceta Oficial');
      await Promise.all([page.waitForNavigation(), page.click('#form-parametro [data-accion="enviar"]')]);
      await page.waitForSelector('[data-resultado]:not([hidden])');
      const ex = await page.evaluate(() => APD.cargar().then((d) => APD.examenDe(d, 'poda')));
      comprueba(ex.minutos === 90 && ex.preguntas === 10, t(`${ancho} px: el examen de poda queda en 90 minutos y 10 preguntas`));
      // Capacitación y el directivo no cambian los cupos
      await page.goto(BASE + 'configuracion.html?perfil=capacitacion');
      await page.waitForSelector('[data-curso]');
      const cap = await page.evaluate(() => document.querySelectorAll('[data-cambiar-cupo]').length);
      comprueba(cap === 0, t(`${ancho} px: capacitación ve los cupos pero no los cambia`));
      comprueba(errores.length === 0, t(`${ancho} px: sin errores en la consola${errores.length ? `: ${errores.join(' | ')}` : ''}`));
    } finally { await c.close(); }
  }
}
const APD_SUMA = (f, n) => new Date(Date.parse(`${f}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/* ── Documentos del trámite (13/12/2026; SOLO=documentos) ──
   La credencial de una acreditación del sistema sale con su número, el código QR y, mientras los parámetros
   credencial_firmante_nombre y credencial_firmante_cargo sigan «[pendiente]» o no existan, el marcador visible del nombre
   de la persona titular (decisión de Liber del 13/12/2026). Con los dos llenos, la credencial los usa (el cargo cambia, así
   que no se fija en el código). En teléfono y computadora, sin desborde y sin errores en la consola. */
async function documentosTramite(navegador) {
  const t = (m) => `[documentos] ${m}`;
  const a = datos.acreditacion.find((x) => x.origen === 'sistema' && !x.cancelada_en);
  for (const [ancho, alto] of [[390, 844], [1280, 900]]) {
    const { c, page, errores } = await contexto26(navegador, ancho, alto);
    try {
      await page.goto(BASE + `documento.html?doc=credencial&numero=${a.numero}&perfil=revision_cotejo`);
      await page.waitForSelector('.cred-titular');
      const tit = await texto26(page, '.cred-titular');
      comprueba(/\[nombre de la persona titular\]/.test(tit) && await page.locator('.cred-anverso').count() === 1 && (await texto26(page, '.cred-anverso')).includes(a.numero),
        t(`${ancho} px: la credencial ${a.numero} sale con su número y, sin firmante en los parámetros, el marcador visible («${tit}»)`));
      await sinDesborde(page, t(`credencial a ${ancho} px`));
      await page.route(/datos\/ficticios\.json/, async (ruta) => {
        const r = await ruta.fetch(); const d = await r.json();
        d.parametro = d.parametro.filter((p) => !/^credencial_firmante_/.test(p.clave)).concat(
          [{ clave: 'credencial_firmante_nombre', valor: 'Fulana de Tal' }, { clave: 'credencial_firmante_cargo', valor: 'Cargo de prueba' }]);
        await ruta.fulfill({ response: r, json: d });
      });
      await page.reload();
      await page.waitForSelector('.cred-titular');
      const tit2 = await texto26(page, '.cred-titular');
      comprueba(/Fulana de Tal/.test(tit2) && /Cargo de prueba/.test(tit2) && !/pendiente/.test(tit2), t(`${ancho} px: con los dos parámetros llenos, la credencial dice el nombre y el cargo de quien firma («${tit2}»)`));
      comprueba(!errores.length, t(`${ancho} px: sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));
    } finally { await c.close(); }
  }
}

/* ── Dónde pagar (P18, Liber 21/12/2026; SOLO=pago) ──
   «Mis trámites» (cita y reposición por pagar) y el documento de la cita dicen los datos de la cuenta y un solo pago con el
   IVA incluido. La CLABE cuadra con su dígito verificador y contiene la cuenta: un número mal copiado mandaría el pago a
   otra parte. Sin los parámetros, «Pendiente». */
async function dondePagar(navegador) {
  const t = (m) => `[pago] ${m}`;
  const v = (k) => (datos.parametro.find((x) => x.clave === k) || {}).valor || '';
  const clabe = v('pago_clabe');
  const suma = [...clabe.slice(0, 17)].reduce((n, x, i) => n + (Number(x) * [3, 7, 1][i % 3]) % 10, 0);
  comprueba(/^\d{18}$/.test(clabe) && (10 - (suma % 10)) % 10 === Number(clabe[17]) && clabe.slice(6, 17) === v('pago_cuenta'), t(`la CLABE ${clabe} cuadra con su dígito verificador y con la cuenta ${v('pago_cuenta')}`));
  const sol = datos.solicitud.find((s) => s.estado === 'validada_en_linea' && s.cita_en && !s.cotejo_pausa && datos.solicitante.some((p) => p.id === s.solicitante_id && p.estado === 'activa'));
  const cita = { id: sol.solicitante_id };
  const rep = datos.reposicion.find((r) => r.estado === 'acta_aceptada');
  const duena = datos.acreditacion.find((a) => a.id === rep.acreditacion_id).solicitante_id;
  const valores = ['pago_instrucciones', 'pago_beneficiario', 'pago_banco', 'pago_cuenta', 'pago_clabe', 'pago_sucursal_plaza', 'pago_rfc'].map(v);
  const completo = (x) => valores.every((y) => y && x.includes(y)) && /un solo pago/.test(x) && /IVA incluido/.test(x) && /No se aceptan cheques/.test(x) && !/Pendiente: banco/.test(x);
  for (const [ancho, alto] of [[320, 700], [390, 844], [1280, 900]]) {
    for (const [que, id, url, donde] of [['cita', cita.id, 'tramites.html', '[data-solicitudes]'], ['reposición', duena, 'tramites.html', '.ficha-reposicion'],
      ['documento de la cita', cita.id, `documento.html?doc=cita&folio=${sol.folio}`, '.doc-hoja']]) {
      const { c, page, errores } = await contexto26(navegador, ancho, alto);
      try {
        await c.addInitScript((x) => localStorage.setItem('apd.sesion', JSON.stringify({ id: x })), id);
        await page.goto(BASE + url);
        await page.waitForFunction((s) => /CLABE/.test((document.querySelector(s) || {}).textContent || ''), donde, { timeout: 5000 }).catch(() => {});
        comprueba(completo(await texto26(page, donde)), t(`${que} a ${ancho} px: cuenta completa y un solo pago con el IVA incluido`));
        await sinDesborde(page, t(`${que} a ${ancho} px`));
        if (ancho !== 320) await captura(page, `pago-${que.split(' ')[0].replace('ó', 'o')}-${ancho}`);
        comprueba(!errores.length, t(`${que} a ${ancho} px: sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));
      } finally { await c.close(); }
    }
  }
  const { c, page } = await contexto26(navegador, 390, 844);
  try {
    await page.route(/datos\/ficticios\.json/, async (ruta) => {
      const r = await ruta.fetch(); const d = await r.json();
      d.parametro = d.parametro.filter((p) => !/^pago_/.test(p.clave));
      await ruta.fulfill({ response: r, json: d });
    });
    await c.addInitScript((x) => localStorage.setItem('apd.sesion', JSON.stringify({ id: x })), cita.id);
    await page.goto(BASE + 'tramites.html');
    await page.waitForSelector('[data-solicitudes] .ficha');
    comprueba(/Pendiente: banco y cuenta/.test(await texto26(page, '[data-solicitudes]')) && !await page.locator('[data-cuenta-pago]').count(), t('sin los datos de la cuenta, dice que están pendientes'));
  } finally { await c.close(); }
}

/* ── Entregar la credencial (P203, decisión de Liber del 13/12/2026; SOLO=entrega) ──
   «Acreditaciones» lista las credenciales por entregar (aprobadas sin emitir y emitidas sin entregar). «Entregar la
   credencial» va por partes (revelado progresivo): comprobar la identidad y emitir; tomar la fotografía; imprimir y cargar el
   comprobante firmado; registrar la entrega. La credencial impresa lleva la fotografía tomada. El directivo sólo consulta.
   En teléfono (390 px) y computadora (1280 px), con axe, sin desborde y sin errores en la consola. */
async function entregaCredencial(navegador, ancho, alto) {
  const t = (m) => `[entrega ${ancho}] ${m}`;
  const axe = revisaAxe26(t);
  const FOTO_CRED = { name: 'foto-credencial.png', mimeType: 'image/png', buffer: pngFicticio(900, 1200) };
  const visibles = (page) => page.$$eval('[data-parte]', (l) => l.filter((x) => !x.hidden).map((x) => x.dataset.parte).join());
  const aprobada = datos.solicitud.find((s) => s.estado === 'aprobada' && !datos.acreditacion.some((a) => a.solicitud_id === s.id));
  comprueba(Boolean(aprobada), t('ficticios: hay al menos una solicitud aprobada sin acreditación emitida'));
  if (!aprobada) return;
  const { c, page, errores } = await contexto26(navegador, ancho, alto);
  try {
    await page.goto(BASE + 'acreditaciones.html');
    await page.waitForSelector('[data-filas-por-entregar] tr');
    const filas = await page.locator('[data-filas-por-entregar] tr').count();
    const cuenta = await texto26(page, '[data-cuenta-por-entregar]');
    const n = (cuenta.match(/\d+/g) || []).reduce((x, y) => x + Number(y), 0);
    comprueba(filas > 0 && n === filas && /por emitir/.test(cuenta), t(`«Acreditaciones» lista ${filas} credenciales por entregar y la cuenta coincide («${cuenta}»)`));
    await sinDesborde(page, t('lista por entregar'));
    await axe(page, 'lista por entregar');

    await page.click(`[data-filas-por-entregar] tr[data-folio="${aprobada.folio}"] a`);
    await page.waitForSelector('[data-parte="emitir"]:not([hidden])');
    comprueba(await visibles(page) === 'emitir', t('al llegar sólo se ve «Comprobar la identidad y emitir»; la fotografía y el comprobante aún no'));
    await page.click('#emitir [data-accion="enviar"]');
    await page.waitForTimeout(300);
    comprueba(!/hecho=emitida/.test(page.url()) && await visibles(page) === 'emitir', t('sin marcar la comprobación de identidad no se emite'));
    await sinDesborde(page, t('emitir'));
    await axe(page, 'emitir');
    await page.check('#emitir input[name="identidad"]', { force: true });
    await Promise.all([page.waitForURL(/entregar\.html/), page.click('#emitir [data-accion="enviar"]')]);
    await page.waitForSelector('[data-parte="foto"]:not([hidden])');
    const persona = await texto26(page, '[data-persona]');
    const numero = (persona.match(/PD-\d{4}-\d{4}/) || [])[0];
    comprueba(Boolean(numero) && /Acreditación emitida/.test(await texto26(page, '[data-hecho]')) && !(await visibles(page)).includes('comprobante'),
      t(`al emitir sale el número (${numero}) y aparece la fotografía; el comprobante todavía no`));
    await page.setInputFiles('#foto input[type="file"]', FOTO_CRED);
    await Promise.all([page.waitForURL(/entregar\.html/), page.click('#foto [data-accion="enviar"]')]);
    await page.waitForSelector('[data-parte="comprobante"]:not([hidden])');
    comprueba(await page.locator('[data-imprimir] a[href*="doc=credencial"]').count() === 1 && await page.locator('[data-imprimir] a[href*="doc=recepcion"]').count() === 1,
      t('con la fotografía guardada aparecen «Imprimir la credencial», «Imprimir el comprobante» y la carga del comprobante firmado'));
    await sinDesborde(page, t('comprobante'));
    await axe(page, 'comprobante');
    await page.setInputFiles('#comprobante input[type="file"]', PDF);
    await Promise.all([page.waitForURL(/entregar\.html/), page.click('#comprobante [data-accion="enviar"]')]);
    await page.waitForSelector('[data-parte="entregada"]:not([hidden])');
    const entregada = await texto26(page, '[data-parte="entregada"]');
    comprueba(/09\/12\/2026/.test(entregada) && entregada.includes(numero) && await visibles(page) === 'entregada', t(`queda registrada la entrega el 09/12/2026 y sólo se ve el resumen («${entregada.slice(0, 90)}…»)`));
    await sinDesborde(page, t('entregada'));
    await axe(page, 'entregada');
    const d = await page.evaluate(async (num) => { const x = await APD.cargar(); const a = x.acreditacion.find((y) => y.numero === num); return { entregada: a && a.entregada_en, docs: x.documento.filter((y) => y.vigente && y.solicitud_id === a.solicitud_id && ['foto_credencial', 'acuse_entrega'].includes(y.requisito)).map((y) => y.requisito).sort().join() }; }, numero);
    comprueba(Boolean(d.entregada) && d.docs === 'acuse_entrega,foto_credencial', t(`los datos guardan entregada_en y los dos documentos de la entrega (${d.docs})`));

    await page.goto(BASE + `documento.html?doc=credencial&numero=${numero}&perfil=revision_cotejo`);
    await page.waitForSelector('.cred-foto');
    comprueba(await page.locator('.cred-foto[src^="blob:"]').count() === 1, t('la credencial impresa lleva la fotografía tomada en la entrega'));
    await page.goto(BASE + 'acreditaciones.html');
    await page.waitForSelector('[data-filas-por-entregar] tr');
    comprueba(await page.locator(`[data-filas-por-entregar] tr[data-folio="${aprobada.folio}"]`).count() === 0, t('ya entregada, sale de «Credenciales por entregar»'));

    // El directivo sólo consulta: sin la lista por entregar y sin formularios en la pantalla
    await page.goto(BASE + 'acreditaciones.html?perfil=directivo');
    await page.waitForSelector('[data-filas] tr');
    comprueba(await page.locator('[data-por-entregar]:not([hidden])').count() === 0, t('el directivo no ve «Credenciales por entregar»'));
    const otra = datos.solicitud.find((s) => s.estado === 'aprobada' && s.folio !== aprobada.folio && !datos.acreditacion.some((a) => a.solicitud_id === s.id));
    if (otra) {
      await page.goto(BASE + `entregar.html?folio=${otra.folio}&perfil=directivo`);
      await page.waitForSelector('[data-persona]');
      await page.waitForTimeout(300);
      comprueba(await page.locator('form:visible').count() === 0, t('en «Entregar la credencial» el directivo no tiene formularios'));
    }
    comprueba(!errores.length, t(`sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));
  } finally { await c.close(); }
}

/* ── Catálogos de empresas y carreras (decisión de Liber del 15/12/2026; SOLO=catalogos) ──
   La administración corrige un nombre, junta dos que son la misma y oculta o vuelve a mostrar, con motivo; los demás
   perfiles sólo consultan. Juntar no cambia las solicitudes: se cuentan con la que queda y el nombre juntado lleva a ella;
   la solicitud deja de sugerir la juntada y la oculta. Un nombre corregido no puede ser el de otra. */
async function catalogosPantalla(navegador) {
  for (const [ancho, alto] of [[390, 844], [1280, 900]]) {
    const t = (m) => `[catálogos ${ancho} px] ${m}`;
    const { c, page, errores } = await contexto26(navegador, ancho, alto);
    try {
      await page.goto(BASE + 'catalogos.html');
      await page.waitForSelector('[data-catalogo="carrera"] li[data-id]');
      const carrera = (nombre) => page.locator('[data-catalogo="carrera"] li[data-id]', { has: page.locator('.config-valor-nombre', { hasText: new RegExp(`^${nombre}$`) }) });
      const empresas = await page.locator('[data-catalogo="organizacion"] li[data-id]').count();
      comprueba(empresas === datos.organizacion.filter((o) => o.tipo === 'privada').length && await page.locator('[data-catalogo="carrera"] li[data-id]').count() === datos.carrera.length,
        t('lista las empresas (tipo privada) y todas las carreras'));
      // Cuántas solicitudes tiene cada carrera, contadas en los datos (cambian al agregar casos a ficticios.mjs)
      const solicitudesDe = (nombre) => { const k = datos.carrera.find((x) => x.nombre === nombre); return datos.solicitud.filter((x) => x.carrera_id === k.id).length; };
      const nPaisaje = solicitudesDe('Arquitectura de Paisaje');
      const nBiologia = solicitudesDe('Biología');
      comprueba(new RegExp(`\\b${nPaisaje} solicitudes`).test(await carrera('Arquitectura de Paisaje').innerText()) && /Sin clasificar/.test(await carrera('Arquitectura de Paisaje').innerText()),
        t('cada carrera dice cuántas solicitudes la tienen y si falta clasificarla'));
      await sinDesborde(page, t('sin desborde'));
      // Buscar sin acentos
      await page.fill('#buscar', 'agronoma');
      comprueba(await page.locator('[data-catalogo] li[data-id]:not([hidden])').count() === 1, t('buscar sin acentos deja sólo lo que coincide'));
      await page.fill('#buscar', '');
      // Corregir: un nombre de otra no se acepta
      await carrera('Ingeniería Ambiental').getByRole('button', { name: /Corregir el nombre/ }).click();
      await page.fill('#nombre', 'BIOLOGIA');
      await page.fill('#motivo', 'Prueba de choque.');
      await page.click('[data-editor-boton]');
      await page.waitForFunction(() => /ya lo tiene «Biología»/.test(document.querySelector('#form-catalogo').innerText), null, { timeout: 5000 }).catch(() => null);
      comprueba(/ya lo tiene «Biología»: si son la misma, júntelas/.test(await page.locator('#form-catalogo').innerText()), t('corregir al nombre de otra se rechaza y propone juntarlas'));
      await page.fill('#nombre', 'Ingeniería en Medio Ambiente');
      await page.fill('#motivo', 'Nombre oficial de la carrera.');
      await page.click('[data-editor-boton]');
      await page.waitForSelector('[data-resultado]:not([hidden])');
      comprueba(/Nombre corregido: «Ingeniería en Medio Ambiente»/.test(await page.locator('[data-resultado]').innerText()), t('corregir el nombre lo confirma'));
      comprueba(/También se escribió: Ingeniería Ambiental/.test(await carrera('Ingeniería en Medio Ambiente').innerText())
        && /Motivo: Nombre oficial de la carrera\./.test(await carrera('Ingeniería en Medio Ambiente').innerText()), t('el renglón guarda el nombre anterior y el motivo'));
      // Juntar: la juntada sale de la lista y sus solicitudes se cuentan con la que queda
      await carrera('Arquitectura de Paisaje').getByRole('button', { name: /Juntar con otra/ }).click();
      await page.click('[data-editor-boton]');
      await page.waitForFunction(() => /Elija una opción en «¿Con cuál se junta\?»/.test(document.querySelector('#form-catalogo').innerText), null, { timeout: 5000 }).catch(() => null);
      comprueba(/Elija una opción en «¿Con cuál se junta\?»/.test(await page.locator('#form-catalogo').innerText()), t('juntar sin elegir con cuál se rechaza'));
      await page.selectOption('#destino', { label: 'Biología' });
      await page.fill('#motivo', 'Prueba de juntar.');
      await page.click('[data-editor-boton]');
      await page.waitForFunction(() => /quedó junto con «Biología»/.test((document.querySelector('[data-resultado]') || {}).innerText || ''), null, { timeout: 8000 }).catch(() => null);
      comprueba(/quedó junto con «Biología»/.test(await page.locator('[data-resultado]').innerText()) && await carrera('Arquitectura de Paisaje').count() === 0
        && new RegExp(`\\b${nPaisaje + nBiologia} solicitudes`).test(await carrera('Biología').innerText()), t('juntar la quita de la lista y suma sus solicitudes a la que queda'));
      // Ocultar y la solicitud
      await carrera('Agronomía').getByRole('button', { name: /Ocultar de la lista/ }).click();
      await page.fill('#motivo', 'Prueba de ocultar.');
      await page.click('[data-editor-boton]');
      await page.waitForFunction(() => /ya no aparece en la lista/.test((document.querySelector('[data-resultado]') || {}).innerText || ''), null, { timeout: 8000 }).catch(() => null);
      comprueba(/Oculta/.test(await carrera('Agronomía').innerText()) && await carrera('Agronomía').getByRole('button', { name: /Volver a mostrar/ }).count() === 1,
        t('ocultar la marca y ofrece volver a mostrarla'));
      const sugeridas = await page.evaluate(async () => {
        const d = await APD.cargar();
        return [APD_PERFIL_ACADEMICO.destinoDe(d, 'carrera', 'arquitectura de paisaje').nombre, d.carrera.filter((x) => x.activa && !x.fusionada_en).map((x) => x.nombre).join('|')];
      });
      comprueba(sugeridas[0] === 'Biología' && !/Agronomía|Arquitectura/.test(sugeridas[1]), t(`el nombre juntado lleva a la que queda y las listas ya no tienen la juntada ni la oculta (${sugeridas.join(' · ')})`));
      comprueba(errores.length === 0, t(`sin errores en la consola${errores.length ? `: ${errores.join(' | ')}` : ''}`));
    } finally { await c.close(); }
  }
  // Los demás perfiles sólo consultan
  const { c, page } = await contexto26(navegador, 1280, 900);
  try {
    await page.goto(BASE + 'catalogos.html?perfil=directivo');
    await page.waitForSelector('[data-catalogo="carrera"] li[data-id]');
    comprueba(await page.locator('[data-accion-catalogo]').count() === 0 && /sólo puede consultarlos/.test(await page.locator('[data-cuenta]').innerText()),
      '[catálogos] el perfil directivo sólo consulta: sin botones para cambiar');
  } finally { await c.close(); }
}

/* ── Menú del personal por perfil (revisión de Liber del 14/12/2026; SOLO=menu) ──
   Cada perfil ve sólo sus opciones, en el orden de su trabajo, y cada enlace conserva el perfil: la administración ya no
   se vuelve «revisión y cotejo» al entrar a «Revisión documental», «Citas de cotejo», «Grupos» o «Material de estudio», y
   tiene «Confirmar grupos» (perfiles_asignan_instructor). «Material de estudio» es de Capacitación y
   administración (perfiles_material, decisión de Liber del 14/12/2026): revisión y cotejo no lo ve y, si abre la pantalla,
   se le dice a quién le toca. Se prueba siguiendo cada enlace del menú. */
const MENU_ESPERADO = {
  // «Ayuda» al final, en todos los perfiles (bloque 1B, 16/12/2026; en columna, grupo «Sistema»)
  // Menú lateral por categorías (decisión de Liber del 14/12/2026): Trámites, Capacitación, Acreditaciones, Facturación y
  // Administración, con los nombres completos
  revision_cotejo: ['revision.html', ['Revisión documental', 'Cotejo documental', 'Consulta de trámites', 'Grupos', 'Acreditaciones', 'Ayuda']],
  // Una sola entrada «Grupos» para todos los perfiles (decisión de Liber del 16/12/2026)
  administracion: ['revision.html?perfil=administracion', ['Revisión documental', 'Cotejo documental', 'Consulta de trámites', 'Grupos', 'Material de estudio', 'Acreditaciones', 'Facturación', 'Configuración', 'Catálogos', 'Ayuda']],
  capacitacion: ['grupos.html?perfil=capacitacion', ['Grupos', 'Material de estudio', 'Configuración', 'Ayuda']],
  instructor: ['asistencia.html', ['Asistencia', 'Aplicación de examen', 'Ayuda']],
  directivo: ['acreditaciones.html?perfil=directivo', ['Consulta de trámites', 'Grupos', 'Acreditaciones', 'Configuración', 'Ayuda']],
  facturacion: ['facturacion.html', ['Facturación', 'Ayuda']]
};
/* Menú lateral del personal (decisiones de Liber del 14/12/2026; SOLO=menu): en computadora, columna a la izquierda del
   contenido, por categorías, con iconos y globitos de lo pendiente; se pliega a una barra de iconos y lo recuerda; en
   Revisar, Cotejo, Factura y Entregar empieza plegado; facturación (una sección) sin columna. En teléfono, botón «Menú»
   que despliega la lista y Escape la cierra. */
/* ── Sin franja al registrar (reporte de Liber del 20/12/2026; SOLO=franja): desde 1280 px, «Revisar una solicitud» y
   «Cita de cotejo documental» ya no tenían franja arriba mientras se ven los pasos (19/12/2026), pero al registrar regresaba
   con el regreso, la persona, el folio, el estado y «Datos de la persona». Ahora el resultado queda solo, con su regreso; de
   1024 a 1279 px la franja sigue (ahí es el contexto de todo el trabajo). ── */
async function sinFranjaAlRegistrar(navegador, ancho, alto) {
  const t = (m) => `[sin franja al registrar ${ancho}] ${m}`;
  const conFranja = ancho < 1280;
  const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto } });
  const pg = await c.newPage();
  const errores = [];
  pg.on('pageerror', (e) => errores.push(e.message));
  const mira = () => pg.evaluate(() => {
    const franja = document.querySelector('[data-franja]');
    const hecho = document.querySelector('section[data-resultado]');
    return { franja: franja.checkVisibility(), arriba: Math.round(hecho.getBoundingClientRect().top - document.querySelector('main').getBoundingClientRect().top),
      regreso: [...hecho.querySelectorAll('a')].some((a) => a.checkVisibility() && /revision\.html|citas\.html/.test(a.getAttribute('href'))) };
  });
  try {
    // Revisar: acepta todo y da la cita
    await pg.goto(BASE + 'revisar.html?folio=APD-S-2026-00044');
    await pg.waitForSelector('#formulario:not([hidden])');
    await aceptaTodos(pg);
    await pg.fill('#cita_fecha', '28/12/2026');
    await pg.check('input[name="cita_hora"][value="10:00"]');
    await pg.click('[data-accion="enviar"]');
    await pg.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
    const r = await mira();
    comprueba(r.franja === conFranja && r.regreso && (conFranja || r.arriba < 60),
      t(`Revisar: al registrar, ${conFranja ? 'la franja sigue arriba' : 'no regresa la franja y el resultado queda hasta arriba'}, con su regreso (${JSON.stringify(r)})`));
    // Cotejo: no se presentó y cita nueva
    await pg.goto(BASE + `cotejo.html?folio=${conCita.folio}`);
    await pg.waitForSelector('[data-atender-simulada]:not([hidden]), #formulario:not([hidden])');
    if (await pg.isVisible('[data-atender-simulada]')) await pg.click('[data-atender-simulada]');
    await pg.waitForSelector('#formulario:not([hidden])');
    await pg.click('[data-no-se-presento]');
    await alPaso(pg, 'Resultado');
    await pg.fill('#cita_fecha', '28/12/2026');
    await pg.check('input[name="cita_hora"][value="09:30"]');
    await pg.click('[data-accion="enviar"]');
    await pg.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
    const k = await mira();
    comprueba(k.franja === conFranja && k.regreso && (conFranja || k.arriba < 60),
      t(`cotejo documental: al registrar, ${conFranja ? 'la franja sigue arriba' : 'no regresa la franja y el resultado queda hasta arriba'}, con su regreso (${JSON.stringify(k)})`));
    comprueba(!errores.length, t(`sin errores en la consola${errores.length ? ': ' + errores.slice(0, 2).join(' | ') : ''}`));
  } finally { await c.close(); }
}
/* ── Menú lateral sin encimados (reporte de Liber del 19/12/2026): al plegar y desplegar, nada de la página queda encima
   de la columna ni de su flechita. Antes la franja fija de Revisar y del cotejo (z-barra, igual que la columna abierta
   encima) tapaba el menú abierto entre 1024 y 1599 px. Se revisa con la página bajada, en varias pantallas. ── */
async function menuSinEncimados(navegador, ancho, alto) {
  const t = (m) => `[menú sin encimados ${ancho}] ${m}`;
  const paginas = ['revision.html', 'revisar.html?folio=APD-S-2026-00062', 'revisar.html?folio=APD-S-2026-00050', 'citas.html', 'grupos.html',
    'acreditaciones.html', 'configuracion.html?perfil=administracion', 'capacitacion.html?perfil=capacitacion'];
  const c = await navegador.newContext({ timezoneId: ZONA, locale: 'es-MX', viewport: { width: ancho, height: alto } });
  const pg = await c.newPage();
  try {
    for (const pagina of paginas) {
      await pg.goto(BASE + pagina);
      await pg.waitForSelector('.menu-plegar', { state: 'attached' });
      await pg.mouse.wheel(0, 400);
      await pg.waitForTimeout(300);
      const malos = [];
      for (let vez = 0; vez < 3; vez++) {
        const r = await pg.evaluate(() => {
          const menu = document.querySelector('.menu-personal');
          const boton = menu.querySelector('.menu-plegar');
          const m = menu.getBoundingClientRect();
          const arriba = Math.max(m.top, 0) + 4;
          const abajo = Math.min(m.bottom, innerHeight) - 4;
          const fuera = [];
          for (let y = arriba; y < abajo; y += 40) for (let x = m.left + 4; x < m.right - 4; x += 24) {
            const e = document.elementFromPoint(x, y);
            if (e && !menu.contains(e) && !e.closest('.menu-pruebas-boton, .menu-tip')) fuera.push(`${e.tagName.toLowerCase()}.${[...e.classList].join('.')}`);
          }
          const b = boton.getBoundingClientRect();
          const enBoton = document.elementFromPoint(b.left + b.width * 0.8, b.top + b.height / 2);
          return { modo: menu.closest('.marco-personal').dataset.menu, fuera: [...new Set(fuera)], boton: Boolean(enBoton && enBoton.closest('.menu-plegar')) };
        });
        if (r.fuera.length || !r.boton) malos.push(`${r.modo}: ${r.boton ? '' : 'la flechita queda tapada; '}${r.fuera.slice(0, 3).join(', ')}`);
        await pg.click('.menu-plegar');
        await pg.waitForTimeout(400);
      }
      comprueba(!malos.length, t(`${pagina}: al plegar y desplegar, nada de la página queda encima del menú${malos.length ? ` (${malos.join(' | ')})` : ''}`));
    }
  } finally { await c.close(); }
}

async function menuLateral(navegador, ancho, alto) {
  const t = (m) => `[menú lateral ${ancho}] ${m}`;
  const revisaAxe = revisaAxe26(t);
  const { c, page, errores } = await contexto26(navegador, ancho, alto);
  const estado = () => page.evaluate(() => {
    const m = document.querySelector('[data-sesion-personal]');
    const r = (e) => e.getBoundingClientRect();
    const sec = m.querySelector('.menu-secciones');
    const ancho = (e) => Math.round(r(e).width);
    const cifras = Object.fromEntries([...m.querySelectorAll('.menu-enlace[data-seccion]')].filter((a) => a.querySelector('.menu-cifra'))
      .map((a) => [a.dataset.seccion, a.querySelector('.menu-cifra').firstChild.textContent.trim()]));
    return {
      fuera: !m.closest('main'), antes: Boolean(m.compareDocumentPosition(document.querySelector('main')) & Node.DOCUMENT_POSITION_FOLLOWING),
      columna: ancho(m), izquierda: r(m).right <= r(document.querySelector('main')).left + 1 && r(m).top < r(document.querySelector('main')).bottom,
      visible: getComputedStyle(sec).display !== 'none' && r(sec).height > 0,
      plegado: m.dataset.plegado, abierto: m.dataset.abierto,
      titulos: [...m.querySelectorAll('.menu-grupo-titulo')].map((x) => x.textContent.trim()),
      iconos: [...m.querySelectorAll('.menu-enlace')].every((a) => a.querySelector('svg.menu-icono[aria-hidden="true"]')),
      cifras, urgente: Boolean(m.querySelector('.menu-enlace[data-seccion="revision"] .menu-cifra-urgente')),
      lector: m.querySelector('.menu-enlace[data-seccion="revision"] .menu-cifra .solo-lector')?.textContent.trim() || '',
      aviso: (() => { const x = m.querySelector('.menu-enlace[data-seccion="revision"] .menu-nombre .menu-aviso'); return x ? { texto: x.textContent.trim(), oculto: x.getAttribute('aria-hidden') } : null; })(),
      tipRevision: m.querySelector('.menu-enlace[data-seccion="revision"]')?.dataset.tip || '',
      plegarExp: m.querySelector('.menu-plegar')?.getAttribute('aria-expanded'), abrirExp: m.querySelector('.menu-abrir')?.getAttribute('aria-expanded'),
      desborde: document.documentElement.scrollWidth > innerWidth + 1
    };
  });
  const espera = async (url) => { await page.goto(BASE + url); await page.waitForSelector('[data-sesion-personal] .menu-cifra', { state: 'attached' }); };
  try {
    await espera('revision.html?perfil=administracion');
    let e = await estado();
    comprueba(e.fuera && e.antes, t('el menú va fuera de <main> y antes (el salto «Ir al contenido» lo brinca)'));
    comprueba(JSON.stringify(e.titulos) === JSON.stringify(['Trámites', 'Capacitación', 'Acreditaciones', 'Facturación', 'Administración', 'Sistema']) && e.iconos,
      t(`administración: categorías ${e.titulos.join(', ')}, y cada sección con su icono decorativo`));
    comprueba(Number(e.cifras.revision) > 0 && Number(e.cifras.grupos) > 0 && !('acreditaciones' in e.cifras) && !('configuracion' in e.cifras)
      && e.urgente && /^por revisar, \d+ atrasadas?$/.test(e.lector),
      t(`globitos sólo donde hay trabajo (${JSON.stringify(e.cifras)}); el de revisión en ámbar fuerte por la atrasada y el lector oye «${e.lector}»`));
    // Bloque 2 de la barra lateral (Liber, 16/12/2026): «N atrasadas» a la vista bajo el nombre, oculto al lector (ya lo oye
    // en el globito), y el tooltip sigue diciendo sólo el nombre de la sección
    comprueba(e.aviso && /^\d+ atrasadas?$/.test(e.aviso.texto) && e.aviso.oculto === 'true' && e.tipRevision === 'Revisión documental',
      t(`bajo «Revisión documental» se lee «${e.aviso?.texto}», oculto al lector, y el tooltip dice «${e.tipRevision}»`));
    const izquierdaMain = () => page.evaluate(() => Math.round(document.querySelector('main').getBoundingClientRect().left));
    if (ancho >= 1600) {
      // Bloque 4 de la barra lateral (Liber, 17/12/2026): la columna vuelve al ancho base, 264 px (antes 336, un renglón por nombre)
      comprueba(e.visible && e.izquierda && e.columna >= 256 && e.columna <= 272 && e.plegado === 'false' && e.plegarExp === 'true',
        t(`bandeja: columna de ${e.columna} px a la izquierda del contenido, abierta`));
      await page.click('.menu-plegar');
      await page.waitForTimeout(400);
      e = await estado();
      comprueba(e.plegado === 'true' && e.columna <= 76 && e.plegarExp === 'false' && e.izquierda, t(`«Ocultar menú» la pliega a ${e.columna} px`));
      const enfoque = await page.evaluate(() => document.activeElement?.classList.contains('menu-plegar'));
      comprueba(enfoque, t('el foco se queda en el botón de plegar'));
      await espera('citas.html?perfil=administracion');
      e = await estado();
      comprueba(e.plegado === 'true', t('se recuerda plegado al cambiar de bandeja'));
      await page.click('.menu-plegar');
      await espera('revisar.html?folio=' + (await page.evaluate(() => APD.cargar().then((d) => d.solicitud.find((x) => x.estado === 'enviada').folio))));
      e = await estado();
      comprueba(e.plegado === 'true' && e.columna <= 76, t('«Revisar una solicitud» empieza con el menú plegado'));
      await page.click('.menu-plegar');
      await page.reload();
      await page.waitForSelector('[data-sesion-personal] .menu-plegar');
      e = await estado();
      comprueba(e.plegado === 'false', t('en las pantallas de trabajo se recuerda si se abrió'));
    } else if (ancho >= 1024) {
      // Entre 1024 y 1599 px: empieza plegada; al abrirla va encima del contenido, que no se mueve; Escape o un clic fuera la pliegan
      const antes = await izquierdaMain();
      comprueba(e.plegado === 'true' && e.columna <= 76 && e.izquierda && !e.desborde, t(`bandeja: empieza plegada (${e.columna} px) y nada se desborda`));
      await page.click('.menu-plegar');
      await page.waitForTimeout(400);
      e = await estado();
      comprueba(e.plegado === 'false' && e.columna >= 240 && await izquierdaMain() === antes && !e.desborde,
        t(`al abrirla (${e.columna} px) va encima: el contenido no se mueve (${antes} px)`));
      await page.keyboard.press('Escape');
      e = await estado();
      const vuelve = await page.evaluate(() => document.activeElement?.classList.contains('menu-plegar'));
      comprueba(e.plegado === 'true' && vuelve, t('Escape la pliega y el foco queda en «Mostrar menú»'));
      await page.click('.menu-plegar');
      await page.mouse.click(ancho - 40, alto - 40);
      e = await estado();
      comprueba(e.plegado === 'true', t('un clic fuera la pliega'));
      await espera('citas.html?perfil=administracion');
      e = await estado();
      comprueba(e.plegado === 'true', t('al cambiar de pantalla vuelve a empezar plegada'));
      await page.goto(BASE + 'facturacion.html');
      await page.waitForSelector('[data-sesion-personal] a');
      const f = await page.evaluate(() => {
        const m = document.querySelector('[data-sesion-personal]'); const main = document.querySelector('main').getBoundingClientRect();
        return { simple: m.classList.contains('menu-simple'), arriba: m.getBoundingClientRect().bottom <= main.top + 1, plegar: !m.querySelector('.menu-plegar') };
      });
      comprueba(f.simple && f.arriba && f.plegar, t('facturación (una sola sección): sin columna, un renglón arriba del contenido'));
    } else {
      comprueba(!e.visible && e.abrirExp === 'false' && !e.desborde, t('teléfono: las secciones esperan tras el botón «Menú»'));
      await page.click('.menu-abrir');
      e = await estado();
      comprueba(e.visible && e.abrirExp === 'true' && !e.desborde, t('«Menú» despliega la lista en la página, sin desbordar'));
      await revisaAxe(page, 'menú abierto en teléfono');
      await page.focus('.menu-enlace[data-seccion="citas"]');
      await page.keyboard.press('Escape');
      e = await estado();
      const vuelve = await page.evaluate(() => document.activeElement?.classList.contains('menu-abrir'));
      comprueba(!e.visible && e.abrirExp === 'false' && vuelve, t('Escape cierra la lista y el foco regresa a «Menú»'));
    }
    await espera('revision.html');
    await revisaAxe(page, 'bandeja de revisión con el menú');
    comprueba(!errores.length, t(`sin errores en la consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
  } finally { await c.close(); }
}
async function menuPorPerfil(navegador, ancho, alto) {
  const t = (m) => `[menú por perfil ${ancho}] ${m}`;
  const { c, page, errores } = await contexto26(navegador, ancho, alto);
  const menu = () => page.evaluate(() => ({
    perfil: document.querySelector('[data-sesion-personal] .sesion-perfil')?.textContent.trim(),
    enlaces: [...document.querySelectorAll('[data-sesion-personal] nav a')].map((a) => [(a.querySelector('.menu-nombre')?.firstChild || a).textContent.trim(), a.getAttribute('href')])
  }));
  try {
    for (const [perfil, [entrada, esperado]] of Object.entries(MENU_ESPERADO)) {
      await page.goto(BASE + entrada);
      await page.waitForSelector('[data-sesion-personal] nav a', { state: 'attached' });
      const inicio = await menu();
      comprueba(JSON.stringify(inicio.enlaces.map(([x]) => x)) === JSON.stringify(esperado),
        t(`${perfil}: su menú es ${esperado.join(', ')} (${inicio.enlaces.map(([x]) => x).join(', ')})`));
      // Cuenta de quien entró (pedido de Liber del 15/12/2026): el icono de usuario abre «Mi perfil», con su tooltip, y
      // «Cerrar sesión» va junto al nombre, fuera de la lista de secciones
      const cuenta = await page.evaluate(() => {
        const m = document.querySelector('[data-sesion-personal]');
        const a = m.querySelector('a.menu-avatar');
        return { href: a && a.getAttribute('href'), nombre: a && a.getAttribute('aria-label'), sinRepetir: Boolean(a) && !a.hasAttribute('aria-describedby') && !a.querySelector('.solo-lector') && ![...m.querySelectorAll('.menu-cuenta-accion')].some((x) => x.hasAttribute('title')),
          salir: [...m.querySelectorAll('.menu-cuenta-acciones a')].map((x) => x.textContent.trim()), botonPerfil: [...m.querySelectorAll('a')].some((x) => x !== a && /Mi perfil/.test(x.textContent)) };
      });
      comprueba(/^perfil-personal\.html/.test(cuenta.href || '') && cuenta.nombre === 'Mi perfil' && cuenta.sinRepetir && JSON.stringify(cuenta.salir) === '["Cerrar sesión"]' && !cuenta.botonPerfil,
        t(`${perfil}: el icono de usuario abre «Mi perfil» (su nombre, sólo en aria-label: sin descripción ni title que lo repitan; bloque 3, 16/12/2026) y «Cerrar sesión» va junto al nombre (${JSON.stringify(cuenta)})`));
      // Cada enlace (salvo «Cerrar sesión») abre una pantalla con el mismo perfil y el mismo menú
      for (const [nombre, href] of inicio.enlaces.filter(([x]) => x !== 'Cerrar sesión')) {
        await page.goto(BASE + href);
        await page.waitForSelector('[data-sesion-personal] nav a', { state: 'attached' });
        const ahi = await menu();
        comprueba(ahi.perfil === inicio.perfil && JSON.stringify(ahi.enlaces.map(([x]) => x)) === JSON.stringify(esperado),
          t(`${perfil}: «${nombre}» (${href}) conserva el perfil y el menú (${ahi.perfil})`));
      }
    }
    // «Ayuda» (bloque 1B de la barra lateral, 16/12/2026): una línea por cada sección del menú del perfil, sin «Ayuda», y
    // «Soporte» con el correo que dio Liber (17/12/2026); facturación sigue sin columna, con «Ayuda» como segundo enlace de su renglón
    for (const [perfil, [, esperado]] of Object.entries(MENU_ESPERADO)) {
      await page.goto(BASE + `ayuda.html?perfil=${perfil}`);
      await page.waitForSelector('[data-secciones] dt');
      const a = await page.evaluate(() => ({
        secciones: [...document.querySelectorAll('[data-secciones] dt')].map((x) => x.textContent.trim()),
        lineas: [...document.querySelectorAll('[data-secciones] dd')].map((x) => x.textContent.trim()),
        enlaces: [...document.querySelectorAll('[data-secciones] dt a')].map((x) => x.getAttribute('href')),
        menu: [...document.querySelectorAll('[data-sesion-personal] nav a')].map((x) => [(x.querySelector('.menu-nombre')?.firstChild || x).textContent.trim(), x.getAttribute('href')]),
        actual: document.querySelector('[data-sesion-personal] a[aria-current="page"]')?.dataset.seccion,
        soporte: document.querySelector('.ayuda-soporte')?.textContent.replace(/\s+/g, ' ').trim(), correo: document.querySelector('.ayuda-soporte a')?.getAttribute('href'),
        grupo: [...document.querySelectorAll('[data-sesion-personal] .menu-grupo-titulo')].map((x) => x.textContent.trim()).pop() || ''
      }));
      const sinAyuda = esperado.filter((x) => x !== 'Ayuda');
      comprueba(JSON.stringify(a.secciones) === JSON.stringify(sinAyuda) && a.lineas.length === sinAyuda.length && a.lineas.every((x) => x.length > 20)
        && JSON.stringify(a.enlaces) === JSON.stringify(a.menu.filter(([x]) => x !== 'Ayuda').map(([, h]) => h)) && a.actual === 'ayuda'
        && a.soporte === 'Si algo no funciona o tiene una duda sobre la plataforma, escriba a soporte.sedema.cdmx@gmail.com.' && a.correo === 'mailto:soporte.sedema.cdmx@gmail.com' && (perfil === 'facturacion' || a.grupo === 'Sistema'),
        t(`${perfil}: «Ayuda» describe ${a.secciones.join(', ')} con los enlaces del menú, va en «${a.grupo || 'el renglón'}» y «Soporte» con el correo de soporte`));
    }
    await page.goto(BASE + 'facturacion.html');
    await page.waitForSelector('[data-sesion-personal] nav a', { state: 'attached' });
    const fact = await page.evaluate(() => ({ simple: document.querySelector('[data-sesion-personal]').classList.contains('menu-simple'),
      columna: Boolean(document.querySelector('[data-sesion-personal] .menu-plegar')), marco: document.querySelector('.marco-personal')?.dataset.menu,
      enlaces: [...document.querySelectorAll('[data-sesion-personal] nav a')].map((x) => x.textContent.trim()) }));
    comprueba(fact.simple && !fact.columna && fact.marco === 'simple' && JSON.stringify(fact.enlaces) === '["Facturación","Ayuda"]',
      t(`facturación: sin columna, con «Ayuda» como segundo enlace del renglón (${JSON.stringify(fact)})`));
    await page.goto(BASE + 'material-personal.html?perfil=revision_cotejo');
    await page.waitForSelector('#t-sin-material');
    comprueba(!(await page.$('#form-material')) && /Capacitación y administración/.test(await texto26(page, '#contenido')),
      t('revisión y cotejo: «Material de estudio» del personal dice a quién le toca y no ofrece cambios'));
    comprueba(!errores.length, t(`sin errores en la consola${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`));
  } finally { await c.close(); }
}

// SOLO=guardado corre sólo el recorrido guardado y los caminos del cotejo; SOLO=grupos, sólo grupos y asistencia (para depurar)
const solo = process.env.SOLO || '';
const toca = (...nombres) => !solo || nombres.includes(solo);
try {
  if (toca('limpieza')) await parte('limpieza', () => limpieza(navegador));
  if (toca('limpieza', 'licencias')) await parte('licencias', () => licencias());
  if (toca('csp')) await parte('política de contenido', () => politicaContenido(navegador));
  if (toca('peso')) await parte('peso de los datos', () => pesoDatos(navegador));
  if (toca('carga')) await parte('carga de los scripts', () => cargaScripts(navegador));
  if (toca('pago')) await parte('dónde pagar', () => dondePagar(navegador));
  if (toca('mapa')) await parte('mapa de la sede', () => mapaSede(navegador));
  // SOLO=principal: sólo los recorridos de la persona y del personal (para depurar)
  if (!solo || solo === 'principal') {
    await parte('recorrido en teléfono', () => recorrido(navegador, 390, 844, 'telefono'));
    await parte('recorrido en escritorio', () => recorrido(navegador, 1280, 900, 'escritorio'));
    await parte('personal en teléfono', () => personal(navegador, 390, 844, 'telefono'));
    await parte('personal en escritorio', () => personal(navegador, 1440, 900, 'escritorio'));
  }
  if (toca('solicitud')) {
    await parte('solicitud: regresos en teléfono', () => solicitudRegresos(navegador, 390, 844, 'telefono'));
    await parte('solicitud: regresos en escritorio', () => solicitudRegresos(navegador, 1280, 900, 'escritorio'));
  }
  if (toca('guardado')) {
    await parte('recorrido guardado', () => recorridoGuardado(navegador));
    await parte('caminos del cotejo', () => caminosCotejo(navegador));
  }
  // «Grupos» paso a paso (decisión del 24/10/2026): los cuatro pasos con el teclado, el calendario, crear, completar, la
  // dirección y axe, a 320, 390 y 1280 px (SOLO=grupos con lo demás de grupos; SOLO=pasoapaso, sólo esto)
  if (toca('grupos', 'pasoapaso')) {
    await parte('grupos paso a paso a 320 px', () => grupoPasoAPaso(navegador, 320, 700, '320'));
    await parte('grupos paso a paso a 390 px', () => grupoPasoAPaso(navegador, 390, 844, '390'));
    await parte('grupos paso a paso a 1280 px', () => grupoPasoAPaso(navegador, 1280, 900, '1280'));
  }
  if (toca('grupos', 'tramite', 'coherencia')) {
    await parte('coherencia de contexto en teléfono', () => coherenciaContexto(navegador, 390, 844));
    await parte('coherencia de contexto en escritorio', () => coherenciaContexto(navegador, 1280, 900));
  }
  if (toca('grupos', 'tramite')) {
    await parte('grupos según el trámite en teléfono', () => gruposSegunTramite(navegador, 390, 844));
    await parte('grupos según el trámite en escritorio', () => gruposSegunTramite(navegador, 1280, 900));
  }
  if (toca('grupos')) {
    await parte('grupos en teléfono', () => caminosGrupos(navegador, 390, 844, 'telefono'));
    await parte('grupos en escritorio', () => caminosGrupos(navegador, 1280, 900, 'escritorio'));
    await parte('programar en teléfono', () => caminosProgramar(navegador, 390, 844, 'telefono'));
    await parte('programar en escritorio', () => caminosProgramar(navegador, 1440, 900, 'escritorio'));
  }
  if (toca('menu')) {
    await parte('menú por perfil en teléfono', () => menuPorPerfil(navegador, 390, 844));
    await parte('menú por perfil en escritorio', () => menuPorPerfil(navegador, 1280, 900));
    await parte('menú lateral en teléfono', () => menuLateral(navegador, 390, 844));
    // A 1024 px, el ancho más angosto con columna: la bandeja no se desborda (una tabla ensanchaba la página, 17/12/2026)
    await parte('menú lateral a 1024', () => menuLateral(navegador, 1024, 768));
    await parte('menú lateral en escritorio', () => menuLateral(navegador, 1280, 900));
    await parte('menú lateral en pantalla grande', () => menuLateral(navegador, 1920, 1080));
    await parte('menú sin encimados a 1024', () => menuSinEncimados(navegador, 1024, 768));
    await parte('menú sin encimados a 1280', () => menuSinEncimados(navegador, 1280, 900));
    await parte('menú sin encimados a 1680', () => menuSinEncimados(navegador, 1680, 1000));
  }
  if (toca('franja')) {
    await parte('sin franja al registrar a 1100', () => sinFranjaAlRegistrar(navegador, 1100, 800));
    await parte('sin franja al registrar a 1440', () => sinFranjaAlRegistrar(navegador, 1440, 900));
  }
  if (toca('material')) {
    await parte('material en teléfono', () => materialEstudio(navegador, 390, 844, 'telefono'));
    await parte('material en escritorio', () => materialEstudio(navegador, 1280, 900, 'escritorio'));
  }
  if (toca('persistencia')) await parte('persistencia', () => persistenciaPrueba(navegador));
  if (toca('romper')) await parte('romper', () => romper(navegador));
  if (toca('romper', 'romper2')) await parte('romper 2', () => romperDos(navegador));
  if (toca('romper', 'romper3')) await parte('romper 3', () => romperTres(navegador));
  if (toca('fechas')) await parte('fechas', () => fechas(navegador));
  if (toca('fechas')) await parte('formas de fecha', () => formatosFecha(navegador));
  if (toca('estandar')) {
    await parte('estándar en teléfono', () => estandarPantallas(navegador, 390, 844, 'telefono'));
    await parte('estándar en escritorio', () => estandarPantallas(navegador, 1280, 900, 'escritorio'));
  }
  if (toca('foco')) await parte('foco y accesibilidad', () => focoAccesibilidad(navegador));
  if (toca('continuidad')) await parte('mensajes y continuidad', () => continuidad(navegador));
  if (toca('encimados')) await parte('pantallas encimadas', () => encimados(navegador));
  if (toca('tareas')) await parte('tareas y estados del personal', () => tareasPersonal(navegador));
  if (toca('visual')) await parte('sistema visual', () => sistemaVisual(navegador));
  if (toca('sesion23')) await parte('sesión del 23/10', () => sesion23(navegador));
  // Ajustes del equipo de la Dirección (25/10/2026): carrera escrita de punta a punta y duración del curso
  if (toca('ajustes')) await parte('ajustes del equipo', () => ajustesEquipo(navegador));
  if (toca('cancelacion')) await parte('cancelación de acreditaciones', () => cancelacion(navegador));
  if (toca('reposicion')) await parte('reposición de credenciales', () => reposicionCredencial(navegador));
  if (toca('facturacion')) await parte('buscador de facturación', () => buscadorFacturacion(navegador));
  if (toca('facturacion', 'factura-cita')) await parte('factura a su nombre en la cita', () => facturaEnCita(navegador));
  if (toca('facturacion', 'factura-real')) await parte('la factura cargada en «Documentos»', () => facturaEnDocumentos(navegador));
  if (toca('excepciones')) await parte('excepciones del trámite (C8)', () => excepcionesC8(navegador));
  if (toca('excepciones', 'corregir-dato')) await parte('corregir un dato', () => corregirDato(navegador));
  if (toca('excepciones', 'corregir-dato')) await parte('corregir adscripción y estudios', () => corregirSolicitud(navegador));
  if (toca('pasos')) await parte('tareas por pasos', () => pasosTareas(navegador));
  // Asistencia día por día hasta el pase de lista del último día (reporte de Liber del 24/10/2026)
  if (toca('asistencia5')) await parte('asistencia hasta el día 5', () => asistenciaDia5(navegador));
  // Ajustes del equipo, 25/10/2026: grupo propio sólo de gobierno, perfil Capacitación y dos oportunidades para corregir
  if (toca('ajustes25')) await parte('ajustes del equipo 25/10', () => ajustes25(navegador));
  // Recorrido del trámite paso a paso, los 15 pasos (decisión de Liber del 12/12/2026)
  // Auditoría del 12/12/2026, bloque 6: grupos simultáneos, «Acreditaciones» paginada, búsqueda que vuelve y sin datos
  if (toca('bloque6')) {
    await parte('bloque 6 en teléfono', () => bloque6(navegador, 390, 844));
    await parte('bloque 6 en escritorio', () => bloque6(navegador, 1280, 900));
  }
  if (toca('recorrido')) {
    await parte('recorrido en teléfono', () => recorridoTramite(navegador, 390, 844));
    await parte('recorrido en escritorio', () => recorridoTramite(navegador, 1280, 900));
    await parte('recorrido: arreglos de la auditoría del 12/12 en teléfono', () => recorridoArreglos(navegador, 390, 844));
    await parte('recorrido: arreglos de la auditoría del 12/12 en escritorio', () => recorridoArreglos(navegador, 1280, 900));
  }
  if (toca('recorrido', 'cuatro')) {
    await parte('recorrido con los cuatro cursos en escritorio', () => recorridoCuatroCursos(navegador, 1280, 900, ['poda-renovacion', 'dictaminador-nueva', 'dictaminador-renovacion']));
    await parte('recorrido con los cuatro cursos en teléfono', () => recorridoCuatroCursos(navegador, 390, 844, ['dictaminador-nueva']));
  }
  // Decisiones de Liber del 26/10/2026: sin registro asistido («Consulta de trámites»), letreros de ayuda, perfil
  // «Directivo» y la cita de cotejo dentro de 20 días hábiles
  if (toca('consulta')) await parte('consultar un trámite', () => consultaTramite(navegador));
  // Auditoría 2026-12-12, bloque 3: días de espera en los umbrales y la situación de los grupos según la fecha
  if (toca('cifras')) await parte('cifras de grupos', () => cifrasGrupos(navegador));
  // Auditoría 2026-12-12, bloque 4: la versión de prueba rechaza lo mismo que la base
  if (toca('reglas4')) await parte('reglas de la base en el navegador', () => reglasNavegador(navegador));
  if (toca('ayuda')) await parte('letreros de ayuda', () => letrerosAyuda(navegador));
  if (toca('directivo')) await parte('perfil directivo', () => perfilDirectivo(navegador));
  if (toca('cita20')) await parte('cita en 20 días hábiles', () => citaVeinteDias(navegador));
  // Acomodo de escritorio, lo común de las tres partes (integración del 25/10/2026): el botón «Menú de pruebas» y lo fijo
  if (toca('escritorio')) await parte('escritorio, lo común', () => escritorioComun(navegador));
  // Acomodo de escritorio, parte A (decisión de Liber del 25/10/2026): cabecera compacta, Revisar y Cita de cotejo
  if (toca('escritorio-a')) await parte('escritorio, parte A', () => escritorioA(navegador));
  // Acomodo de escritorio, parte B (decisión de Liber del 25/10/2026): inicio del personal y «Grupos»
  if (toca('escritorio-b')) await parte('escritorio, parte B', () => escritorioB(navegador));
  // Acomodo de escritorio, parte C (25/10/2026): asistencia, aplicar el examen y ficha del grupo desde 1024 px
  if (toca('escritorio-c')) await parte('escritorio C', () => escritorioC(navegador));
  // Corrección de la auditoría del 12/12/2026, bloque 7: texto libre en la dirección y reloj atrasado
  if (toca('bloque7')) await parte('bloque 7 de la auditoría', () => bloque7(navegador));
  // Configuración, bloque 1 (13/12/2026): el grupo conserva las reglas que guardó al crearse aunque cambie el curso
  if (toca('configuracion')) await parte('configuración, bloque 1', () => configuracionBloque1(navegador));
  if (toca('configuracion', 'configuracion2')) await parte('configuración, bloque 2', () => configuracionBloque2(navegador));
  if (toca('configuracion', 'configuracion3')) await parte('configuración, bloque 3', () => configuracionBloque3(navegador));
  if (toca('configuracion', 'configuracion4')) await parte('configuración, bloque 4', () => configuracionBloque4(navegador));
  if (toca('configuracion', 'configuracion5')) await parte('configuración, bloque 5', () => configuracionBloque5(navegador));
  // Catálogos de empresas y carreras (15/12/2026)
  if (toca('catalogos')) await parte('catálogos de empresas y carreras', () => catalogosPantalla(navegador));
  // Documentos del trámite (13/12/2026): la credencial y quién la firma
  if (toca('documentos')) await parte('documentos del trámite', () => documentosTramite(navegador));
  // Entregar la credencial (P203, 13/12/2026): lista, emisión, fotografía, comprobante y entrega
  if (toca('entrega')) {
    await parte('entregar la credencial en teléfono', () => entregaCredencial(navegador, 390, 844));
    await parte('entregar la credencial en escritorio', () => entregaCredencial(navegador, 1280, 900));
  }
  if (toca('accesibilidad')) {
    await parte('accesibilidad en teléfono', () => accesibilidad(navegador, 390, 844));
    await parte('accesibilidad en escritorio', () => accesibilidad(navegador, 1280, 900));
  }
} finally {
  await navegador.close();
}
console.log(`\n${total} comprobaciones${detenidas.length ? `; partes detenidas: ${detenidas.join(', ')}` : ''}.`);
console.log(fallas ? `${fallas} comprobación(es) fallida(s).` : 'Todas las comprobaciones correctas.');
process.exit(fallas ? 1 : 0);
