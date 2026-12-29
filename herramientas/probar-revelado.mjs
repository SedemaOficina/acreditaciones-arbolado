// PRUEBAS DEL REVELADO PROGRESIVO (revisión del 11/12/2026, reglas-sedema, interfaz §1): lo que depende de un paso, una
// acción o una elección previa no se ve antes de que se cumpla, y lo que no aplica se oculta en lugar de verse
// deshabilitado. Una prueba por hallazgo de la revisión, en teléfono (390 px) y escritorio (1366 px), más una pasada por las
// pantallas de la auditoría que falla si aparece un control deshabilitado a la vista (salvo las excepciones de abajo).
// Falla también con errores en la consola o excepciones en la página.
//
// Uso:  npm run probar-revelado   (sirve sitio/ mientras dura, herramientas/con-servidor.sh), o con un servidor ya encendido:
//       CHROMIUM=<ruta opcional> node herramientas/probar-revelado.mjs http://localhost:8765/

import { chromium } from 'playwright';
import { navegadorSinGoogle } from './sin-google.mjs';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = (process.argv[2] || 'http://localhost:8765/').replace(/\/?$/, '/');
const datos = JSON.parse(readFileSync(join(raiz, 'datos/ficticios.json'), 'utf8'));

let fallas = 0;
let bien = 0;
const ok = (cond, texto) => { if (cond) { bien += 1; console.log(`BIEN     ${texto}`); } else { fallas += 1; console.log(`FALLA    ${texto}`); } };

const navegador = navegadorSinGoogle(await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}));
const VISTAS = { telefono: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, escritorio: { viewport: { width: 1366, height: 900 } } };

const aPerfil = async (page) => { await page.click('#formulario section[data-paso]:not([hidden]) [data-accion="siguiente"]'); await page.waitForTimeout(300); };
async function abre(vista, ruta, sesion) {
  const ctx = await navegador.newContext(Object.assign({ timezoneId: 'America/Mexico_City' }, VISTAS[vista]));
  if (sesion) await ctx.addInitScript((id) => { try { localStorage.setItem('apd.sesion', JSON.stringify({ id })); } catch (e) { /* sin almacenamiento */ } }, sesion);
  const page = await ctx.newPage();
  page.errores = [];
  page.on('pageerror', (e) => page.errores.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.errores.push(m.text()); });
  await page.goto(BASE + ruta, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  return page;
}
const visible = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].filter((x) => x.checkVisibility()).length, sel);
const cierra = async (page, vista, nombre) => { ok(!page.errores.length, `[${vista}] ${nombre}: sin errores en la consola${page.errores.length ? ` (${page.errores[0]})` : ''}`); await page.context().close(); };

// Casos de los datos ficticios
const unMes = new Date(`${datos.fecha_corte}T12:00:00Z`); unMes.setUTCMonth(unMes.getUTCMonth() + 1);
const sinTramite = datos.solicitante.find((p) => p.estado === 'activa' && !datos.solicitud.some((s) => s.solicitante_id === p.id)
  && !datos.acreditacion.some((a) => a.solicitante_id === p.id && a.tipo_acreditacion === 'poda' && a.vence_en > unMes.toISOString().slice(0, 10)));
const borrador = datos.solicitud.find((s) => s.estado === 'borrador');
const conExamen = new Set((datos.examen || []).map((x) => x.inscripcion_id));
const grupoConExamen = datos.grupo.find((g) => g.estado === 'en_curso' && datos.inscripcion.some((i) => i.grupo_id === g.id && conExamen.has(i.id)));
const grupoSinFecha = datos.grupo.find((g) => g.estado === 'en_integracion' && !g.fecha_inicio);

for (const vista of Object.keys(VISTAS)) {
  /* Hallazgo 4 · Aplicación de examen: el examen, después del pase de lista */
  let page = await abre(vista, 'aplicar.html?folio=APD-G-2026-003');
  const abiertos = () => page.$$eval('[data-momentos] [data-ir]', (l) => l.map((b) => b.dataset.ir).join(','));
  ok(await abiertos() === 'lista', `[${vista}] aplicar el examen: sin presentes sólo se abre «Pasar lista»`);
  ok(await visible(page, '[data-imprimir]') === 0, `[${vista}] aplicar el examen: sin presentes no se ve «Imprimir los códigos»`);
  ok(await visible(page, '.examen-progreso, [data-cifras], [data-sigue]') === 0, `[${vista}] aplicar el examen: al pasar lista no se ven avances ni resultados`);
  await page.locator('[data-accion="presente"]').first().click();
  // La respuesta simulada tarda 300 ms justos: se espera el código, no un tiempo fijo
  await page.locator('.examen-codigo').first().waitFor({ timeout: 5000 }).catch(() => {});
  ok(await abiertos() === 'lista,examen' && await visible(page, '[data-imprimir]') === 1,
    `[${vista}] aplicar el examen: con la primera persona presente se abre «Examen» y aparece «Imprimir los códigos»`);
  await cierra(page, vista, 'aplicar el examen');

  /* Hallazgo 3 · Solicitud: «Tu trabajo» y «Tus estudios», al elegir la acreditación */
  const conDos = [];
  for (const p of datos.solicitante.filter((x) => x.estado === 'activa' && !datos.solicitud.some((s) => s.solicitante_id === x.id && ['borrador', 'enviada', 'con_observaciones', 'validada_en_linea', 'inscrita'].includes(s.estado)))) {
    page = await abre(vista, 'solicitud.html', p.id);
    if (await page.locator('section[data-titulo="Trámite"]').isVisible() && await page.locator('input[name="tipo"]:not(:disabled)').count() === 2) { conDos.push(page); break; }
    await page.context().close();
  }
  ok(conDos.length === 1, `[${vista}] solicitud: hay una persona ficticia que puede pedir las dos acreditaciones`);
  if (conDos.length) {
    page = conDos[0];
    ok(await visible(page, '[data-campo="adscrito"], [data-campo="nivel_estudios"]') === 0, `[${vista}] solicitud: sin elegir la acreditación no se ven «Tu trabajo» ni «Tus estudios»`);
    await page.locator('label:has(input[name="tipo"][value="poda"])').click();
    await page.waitForTimeout(200);
    // «Tu trabajo» y «Tus estudios» van en el paso «Tu perfil» (ficha D4, 14/12/2026)
    await aPerfil(page);
    ok(await visible(page, '[data-campo="adscrito"]') === 1 && await visible(page, '[data-campo="nivel_estudios"]') === 1, `[${vista}] solicitud: al elegir la acreditación y continuar aparecen «Tu trabajo» y «Tus estudios»`);
    await cierra(page, vista, 'solicitud con dos acreditaciones');
  }
  if (sinTramite) {
    page = await abre(vista, 'solicitud.html', sinTramite.id);
    // Con una sola acreditación disponible ya viene elegida: las preguntas siguientes se ven de entrada
    if (await page.locator('input[name="tipo"]:checked').count()) {
      ok(await visible(page, '[data-motivo-tipo]') === 1, `[${vista}] solicitud: con una sola acreditación disponible, ya elegida, dice por qué`);
    }
    /* Hallazgo 1 (decisión de Liber del 11/12/2026): la acreditación que no se puede pedir no se muestra; su motivo sí */
    ok(await visible(page, '[data-campo="tipo"] label') === 1 && await visible(page, '[data-motivo-tipo]') === 1,
      `[${vista}] solicitud: la acreditación que no se puede pedir no se muestra, y su motivo sí`);
    await cierra(page, vista, 'solicitud con una acreditación');
  }

  /* Hallazgo 2 · Solicitud continuada: sólo la acreditación de la solicitud */
  if (borrador) {
    page = await abre(vista, `solicitud.html?folio=${borrador.folio}`, borrador.solicitante_id);
    ok(await visible(page, '[data-campo="tipo"] label') === 1, `[${vista}] solicitud continuada: sólo se ve la acreditación de la solicitud`);
    await aPerfil(page);
    ok(await visible(page, '[data-campo="adscrito"]') === 1, `[${vista}] solicitud continuada: «Tu trabajo» se ve al continuar, con la acreditación ya elegida`);
    await cierra(page, vista, 'solicitud continuada');
  }

  /* Hallazgo 6 · Grupos, grupo que ya existe: sólo su curso */
  if (grupoSinFecha) {
    page = await abre(vista, `grupos.html?grupo=${grupoSinFecha.folio}&paso=1`);
    ok(await visible(page, 'label:has(input[name="curso"])') === 1, `[${vista}] grupos, grupo que ya existe: en «El curso» sólo se ve el suyo`);
    await cierra(page, vista, 'grupos, grupo que ya existe');
  }

  /* Hallazgo 7 · Ficha del grupo: ninguna persona instructora deshabilitada en la lista */
  for (const g of datos.grupo.filter((x) => ['en_integracion', 'en_curso'].includes(x.estado) && x.fecha_inicio).slice(0, 2)) {
    page = await abre(vista, `grupo.html?folio=${g.folio}&perfil=capacitacion`);
    ok(await page.locator('#instructor option:disabled').count() === 0, `[${vista}] ficha del grupo ${g.folio}: la lista de personas instructoras no tiene opciones deshabilitadas`);
    await cierra(page, vista, `ficha del grupo ${g.folio}`);
  }

  /* Hallazgo 8 · Asistencia: quien ya presentó el examen, como dato fijo */
  if (grupoConExamen) {
    page = await abre(vista, `asistencia.html?folio=${grupoConExamen.folio}`);
    ok(await page.evaluate(() => [...document.querySelectorAll('[data-personas] input:disabled')].filter((x) => x.closest('label').checkVisibility()).length) === 0,
      `[${vista}] asistencia: quien ya presentó el examen no tiene «¿Asistió?» deshabilitado a la vista`);
    ok(await visible(page, '.asis-fija') > 0, `[${vista}] asistencia: quien ya presentó el examen muestra su asistencia como dato fijo`);
    await cierra(page, vista, 'asistencia con examen presentado');
  }
}

/* Pasada general: ningún control deshabilitado a la vista. Excepciones: los días del calendario de «Grupos» y sus flechas
   en el primer o último mes (un calendario necesita la cuadrícula completa; el motivo va en el nombre de cada día), y los
   botones ocupados mientras guardan (decisión del 19/10/2026), que aquí no se presionan. También «Anterior» y «Siguiente»
   de la paginación del estándar (módulo paginacion) en la primera o la última página: es del componente compartido, no
   se parcha en la copia (auditoría 2026-12-12, C3-01; se anota para el equipo del estándar). */
const EXCEPCION = '.arm-dia-curso, .arm-semana, [data-mes], [data-flechas], .paginacion';
const pasada = ['index.html', 'pasos-y-requisitos.html', 'acceso-personal.html', 'cuenta.html', 'entrar.html', 'entrar.html#olvide', 'entrar.html#codigo', 'verificar.html', 'examen.html', 'mis-grupos.html', 'aplicar.html?folio=APD-G-2026-003', 'revision.html', 'citas.html', 'grupos.html',
  'asistencia.html?folio=APD-G-2026-003', 'ayuda-tramite.html', 'material-personal.html', 'acreditaciones.html', 'credenciales.html', 'reposiciones.html', 'grupos.html?perfil=capacitacion', 'grupos-terminados.html', 'ventanilla.html', 'configuracion.html', 'catalogos.html', 'perfil-personal.html', 'ayuda.html',
  ...datos.grupo.filter((g) => g.estado !== 'cancelado').map((g) => `grupo.html?folio=${g.folio}&perfil=capacitacion`)];
for (const ruta of pasada) {
  const page = await abre('telefono', ruta);
  const des = await page.evaluate((exc) => [...document.querySelectorAll('input:disabled, select:disabled, textarea:disabled, button:disabled, [aria-disabled="true"], option:disabled')]
    .filter((x) => !x.closest(exc) && (x.tagName === 'OPTION' ? x.value && x.closest('select').checkVisibility() : (x.closest('label') || x).checkVisibility()))
    .map((x) => (x.closest('label') || x).textContent.replace(/\s+/g, ' ').trim().slice(0, 50)), EXCEPCION);
  ok(!des.length, `[telefono] ${ruta}: ningún control deshabilitado a la vista${des.length ? ` (${des.join(' | ')})` : ''}`);
  await page.context().close();
}

await navegador.close();
console.log(`\n${bien} bien, ${fallas} ${fallas === 1 ? 'falla' : 'fallas'}`);
process.exit(fallas ? 1 : 0);
