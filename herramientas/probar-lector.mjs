// PRUEBA de la lectura automática de la constancia de situación fiscal (P217, sitio/app/lector-documentos.js).
// La CURP ya no se carga como documento (P223); su constancia sólo sirve aquí como archivo equivocado.
// Lee con el mismo pdf.js del sitio (sitio/vendor/pdfjs-dist) los documentos ficticios de verificacion/lector/
// (herramientas/documentos-lectura.py) y comprueba qué alertas y señales da cada uno.
// Con --sitio (y la versión de prueba servida, como hace herramientas/con-servidor.sh) recorre además las pantallas: la
// persona carga su constancia y ve los avisos; el personal ve la lectura en «Revisar» y, en «Cargar la factura»
// (Facturación, después del cotejo), el RFC de la factura leído de su XML y comparado con el de la constancia. En teléfono y en escritorio, con capturas en verificacion/capturas/.
// Uso: node herramientas/probar-lector.mjs [--sitio [http://localhost:8765/]]
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { cfdiFicticio } from './cfdi-ficticio.mjs';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const pdfjs = await import(pathToFileURL(join(raiz, 'sitio/vendor/pdfjs-dist/pdf.min.mjs')).href);
pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(join(raiz, 'sitio/vendor/pdfjs-dist/pdf.worker.min.mjs')).href;
await import(pathToFileURL(join(raiz, 'sitio/app/lector-documentos.js')).href);
const L = globalThis.APD_LECTOR;
const dir = join(raiz, 'verificacion/lector');
const persona = JSON.parse(readFileSync(join(dir, 'personas.json'), 'utf8')).una;
const HOY = '2026-10-14';

// Igual que en el navegador (lector-documentos.js, textoDe)
async function lee(archivo) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(join(dir, archivo))), isEvalSupported: false, verbosity: 0 }).promise;
  let texto = '';
  for (let i = 1; i <= doc.numPages; i++) {
    const c = await (await doc.getPage(i)).getTextContent();
    for (const it of c.items) texto += (it.str || '') + (it.hasEOL ? '\n' : ' ');
    texto += '\n';
  }
  const meta = await doc.getMetadata();
  await doc.destroy();
  return { texto, info: { productor: meta.info.Producer || '', creador: meta.info.Creator || '' } };
}

// [archivo, requisito, leído, alertas esperadas, señales esperadas]
const CASOS = [
  ['constancia-coincide.pdf', 'constancia_situacion_fiscal', true, [], []],
  ['constancia-vieja.pdf', 'constancia_situacion_fiscal', true, ['fuera_del_mes'], []],
  ['constancia-otra-persona.pdf', 'constancia_situacion_fiscal', true, ['curp_distinta', 'nombre_distinto'], ['estatus']],
  ['curp-coincide.pdf', 'constancia_situacion_fiscal', true, ['no_corresponde'], []],
  // Un requisito que no se lee (la CURP ya no se carga como documento, P223): sin lectura ni alertas
  ['curp-coincide.pdf', 'curp', false, [], []],
  ['escaneado.pdf', 'constancia_situacion_fiscal', false, [], []]
];

let fallas = 0;
const igual = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
for (const [archivo, req, leido, alertas, senales] of CASOS) {
  const { texto, info } = await lee(archivo);
  const r = L.revisa(req, texto, info, persona, HOY);
  const ok = r.leido === leido && igual(r.alertas.map((a) => a.clave), alertas) && igual(r.senales.map((s) => s.clave), senales);
  if (!ok) fallas++;
  console.log(`${ok ? 'bien ' : 'FALLA'} ${archivo} como ${req}: leído ${r.leido}, alertas [${r.alertas.map((a) => a.clave)}], señales [${r.senales.map((s) => s.clave)}]`);
}
// Lo que se toma de la constancia para la factura
{
  const { texto, info } = await lee('constancia-coincide.pdf');
  const d = L.revisa('constancia_situacion_fiscal', texto, info, persona, HOY).datos;
  const ok = d.rfc === `${persona.curp.slice(0, 10)}AB1` && d.codigo_postal === '00000' && d.regimenes.length === 1 && d.emitida === '2026-10-14' && d.estatus === 'ACTIVO';
  if (!ok) fallas++;
  console.log(`${ok ? 'bien ' : 'FALLA'} datos de la factura: RFC ${d.rfc}, C.P. ${d.codigo_postal}, régimen «${d.regimenes.join('; ')}», emitida ${d.emitida}`);
}
// E3-03 (auditoría del 12/12): una fecha que no existe (mes 13) no se toma como fecha de emisión
{
  const { texto, info } = await lee('constancia-coincide.pdf');
  const malo = texto.replace(/(Cadena Original Sello:\s*\|\|)\d{4}\/\d{2}\/\d{2}/, '$12026/13/14');
  const d = L.revisa('constancia_situacion_fiscal', malo, info, persona, HOY).datos;
  const ok = malo !== texto && d.emitida !== '2026-13-14' && !/-13-/.test(String(d.emitida));
  if (!ok) fallas++;
  console.log(`${ok ? 'bien ' : 'FALLA'} fecha con mes 13 en el sello: no se toma como fecha (emitida ${d.emitida})`);
}
// C5-02 (auditoría del 12/12): las fechas que escribe el lector, en las formas decididas (herramientas/formatos-fecha.mjs)
{
  const { fueraDeLoDecidido } = await import(pathToFileURL(join(raiz, 'herramientas/formatos-fecha.mjs')).href);
  const { texto, info } = await lee('constancia-vieja.pdf');
  const r = L.revisa('constancia_situacion_fiscal', texto, info, persona, HOY);
  const renglones = r.alertas.flatMap((a) => [a.persona, a.personal]).filter(Boolean).map((t) => ({ texto: t }));
  const malas = fueraDeLoDecidido(renglones);
  const ok = renglones.length >= 2 && malas.length === 0;
  if (!ok) fallas++;
  console.log(`${ok ? 'bien ' : 'FALLA'} fechas del lector en las formas decididas${malas.length ? `: ${malas.map((m) => m.forma).join(', ')}` : ''}`);
}
// Reglas puras
{
  const ok = L.normaliza('José Peña  Núñez') === L.normaliza('JOSE PENA NUNEZ');
  if (!ok) fallas++;
  console.log(`${ok ? 'bien ' : 'FALLA'} nombres sin acentos ni Ñ se comparan iguales`);
}

// ----- Las pantallas (--sitio) -----
const iSitio = process.argv.indexOf('--sitio');
if (iSitio > 0) {
  const BASE = (process.argv[iSitio + 1] || 'http://localhost:8765/').replace(/\/?$/, '/');
  const CAPTURAS = join(raiz, 'verificacion/capturas');
  const { chromium } = await import('playwright');
  const nav = await chromium.launch();
  const paso = '#formulario section[data-paso]:not([hidden])';
  const marca = (ok, texto) => { if (!ok) fallas++; console.log(`${ok ? 'bien ' : 'FALLA'} ${texto}`); };
  const irA = (page, sel) => page.evaluate((q) => { const i = FormKit.pasos.elementos.findIndex((x) => x.querySelector(q)); return i >= 0 && FormKit.pasos.ir(i); }, sel);
  const irTitulo = (page, t) => page.evaluate((x) => { const i = FormKit.pasos.elementos.findIndex((p) => p.dataset.titulo === x); return i >= 0 && FormKit.pasos.ir(i); }, t);
  for (const [nombre, vista] of [['telefono', { width: 390, height: 844 }], ['escritorio', { width: 1366, height: 900 }]]) {
    const contexto = await nav.newContext({ timezoneId: 'America/Mexico_City', viewport: vista });
    const page = await contexto.newPage();
    const errores = [];
    page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    page.on('pageerror', (e) => errores.push(e.message));
    const t = (x) => `${nombre}: ${x}`;
    await page.goto(BASE + 'entrar.html');
    await page.evaluate(() => { localStorage.clear(); indexedDB.deleteDatabase('apd-prueba'); });
    await page.goto(BASE + 'entrar.html');
    await page.waitForSelector('#acceso-form-entrar[data-formkit="listo"]');
    await page.fill('#entrar-curp', persona.curp);
    await page.fill('#entrar-contrasena', 'Prueba-ficticia-2026');
    await page.click('#acceso-form-entrar [data-accion="enviar"]');
    await page.waitForURL(/tramites\.html/);
    // 1 · La persona carga sus documentos y ve los avisos
    await page.goto(BASE + 'solicitud.html?tipo=poda');
    await page.waitForFunction(() => document.getElementById('tramite').value === 'poda_nueva');
    // «Trámite» → «Tu perfil» (ficha D4, 14/12/2026)
    await page.click(`${paso} [data-accion="siguiente"]`);
    await page.waitForSelector(`${paso} #nivel_estudios`);
    if (await page.$(`${paso} [data-campo="adscrito"]`)) await page.check('input[name="adscrito"][value="no"]', { force: true });
    await page.selectOption('#nivel_estudios', 'preparatoria');
    await page.click(`${paso} [data-accion="siguiente"]`);
    const aviso = async (campo, archivo) => {
      const sel = `[data-campo="${campo}"]`;
      if (await page.isVisible(`${sel} .arch-quitar`)) await page.click(`${sel} .arch-quitar`);
      await page.setInputFiles(`${sel} [data-archivos] > input[type="file"]`, join(dir, archivo));
      await page.waitForSelector(`${sel} [data-lectura]:not([hidden]) .aviso`, { timeout: 10000 });
      await page.waitForFunction(([s, a]) => document.querySelector(`${s} .arch-nombre`) && document.querySelector(`${s} .arch-nombre`).textContent.includes(a), [sel, archivo]);
      await page.waitForTimeout(200);
      return page.$eval(`${sel} [data-lectura] .aviso`, (e) => ({ clase: e.className, texto: e.textContent.replace(/\s+/g, ' ').trim() }));
    };
    marca(!(await page.$('[data-campo="doc_poda_nueva_curp"]')), t('la solicitud ya no pide el documento de la CURP (P223)'));
    // Desde el bloque 1 de facturación la constancia es opcional: se pide si la persona quiere su factura con sus datos
    await page.check('input[name="factura_datos"][value="si"]', { force: true });
    let a = await aviso('doc_poda_nueva_constancia_situacion_fiscal', 'constancia-otra-persona.pdf');
    marca(/aviso-advertencia/.test(a.clase) && /no es la de tu cuenta/.test(a.texto) && /puedes enviarlo así/.test(a.texto), t('constancia de otra persona: avisa, sin bloquear'));
    await page.locator('[data-campo="doc_poda_nueva_constancia_situacion_fiscal"] [data-lectura]').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await page.screenshot({ path: join(CAPTURAS, `lector-01-aviso-${nombre}.png`) });
    a = await aviso('doc_poda_nueva_constancia_situacion_fiscal', 'constancia-coincide.pdf');
    // La fecha del sitio de prueba no es la de la constancia ficticia (puede avisar del mes): aquí cuenta que no avise de la persona
    marca(!/no es (la|el) de tu cuenta/.test(a.texto) && /aviso-(ok|advertencia)/.test(a.clase), t('constancia propia: no avisa de otra CURP ni de otro nombre (el nombre con acento se compara sin él)'));
    a = await aviso('doc_poda_nueva_constancia_situacion_fiscal', 'escaneado.pdf');
    marca(!/aviso-advertencia|aviso-ok/.test(a.clase) && /No pudimos leer/.test(a.texto), t('archivo sin texto: «no pudimos leer», lo revisa la Secretaría'));
    a = await aviso('doc_poda_nueva_constancia_situacion_fiscal', 'constancia-vieja.pdf');
    marca(/aviso-advertencia/.test(a.clase) && /4 de noviembre de 2024/.test(a.texto), t('constancia vieja: dice de qué fecha es y que se pide del mes en curso'));
    // Se envía así, con la constancia vieja: el aviso no bloquea
    for (const c of ['doc_poda_nueva_identificacion_oficial', 'doc_poda_nueva_comprobante_domicilio']) {
      await page.setInputFiles(`[data-campo="${c}"] [data-archivos] > input[type="file"]`, join(dir, 'escaneado.pdf'));
      await page.waitForSelector(`[data-campo="${c}"] .lista-arch li[data-estado="listo"]`);
      marca(!(await page.$(`[data-campo="${c}"] [data-lectura]`)), t(`${c.replace('doc_poda_nueva_', '')}: no se lee (sólo la constancia)`));
    }
    await page.click(`${paso} [data-accion="siguiente"]`);
    for (const n of ['protesta', 'aviso']) if (await page.$(`input[name="${n}"]`)) await page.check(`input[name="${n}"]`, { force: true });
    await page.click('[data-accion="enviar"]');
    await page.waitForSelector('[data-acuse]:not([hidden])');
    marca(true, t('se envía con la constancia vieja: el aviso no bloquea'));
    const folio = (await page.textContent('[data-acuse-folio]')).trim();
    // 2 · El personal ve la lectura en «Revisar»
    await page.goto(BASE + `revisar.html?folio=${folio}`);
    await page.waitForSelector('#formulario:not([hidden])');
    await page.waitForSelector('[data-doc="constancia_situacion_fiscal"] [data-lectura-revision]', { state: 'attached', timeout: 10000 });
    const rev = (k) => page.$eval(`[data-doc="${k}"] [data-lectura-revision]`, (e) => ({ clase: e.className, texto: e.textContent.replace(/\s+/g, ' ').trim() }));
    const rf = await rev('constancia_situacion_fiscal');
    marca(/aviso-advertencia/.test(rf.clase) && /mes en curso/.test(rf.texto) && /CURP [A-Z0-9]{18}/.test(rf.texto) && /emitida el/.test(rf.texto) && !/Régimen|C\.P\.|· RFC|^RFC /.test(rf.texto) && /Nombre .+ · CURP/.test(rf.texto) && /la decisión es de quien revisa/.test(rf.texto), t('«Revisar»: la constancia vieja se señala, sólo con nombre, CURP y fecha (sin RFC, régimen ni código postal; Liber, 15/12/2026) y «la decisión es de quien revisa»'));
    marca(!(await page.$('[data-doc="curp"]')), t('«Revisar»: no hay paso de CURP (P223)'));
    marca(!(await page.$('[data-doc="identificacion_oficial"] [data-lectura-revision]')), t('«Revisar»: la identificación no lleva lectura'));
    // Se va al paso de la constancia, como lo haría quien revisa
    await irA(page, 'input[name="decision_constancia_situacion_fiscal"]');
    await page.waitForTimeout(300);
    const caja = page.locator('[data-doc="constancia_situacion_fiscal"] [data-lectura-revision]');
    if (await caja.isVisible()) await caja.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await page.screenshot({ path: join(CAPTURAS, `lector-02-revisar-${nombre}.png`) });
    // Se acepta todo y se da la cita, para ir al cotejo
    for (const k of await page.$$eval('#formulario [data-paso-doc]', (l) => l.map((x) => x.dataset.pasoDoc))) {
      await irA(page, `input[name="decision_${k}"]`);
      await page.check(`input[name="decision_${k}"][value="aceptado"]`, { force: true });
    }
    await irTitulo(page, 'Fecha de la cita');
    const dia = await page.getAttribute('[data-campo="cita_fecha"]', 'data-min');
    await page.fill('#cita_fecha', dia.split('-').reverse().join('/'));
    await page.check('input[name="cita_hora"][value="12:30"]');
    await page.evaluate(() => { const b = document.querySelector('#formulario [data-accion="enviar"]'); const i = FormKit.pasos.elementos.findIndex((p) => p.contains(b)); if (i >= 0) FormKit.pasos.ir(i); });
    await page.click('#formulario [data-accion="enviar"]');
    await page.waitForSelector('[data-hecho]:not(.pasos-btn):not([hidden])');
    // 3 · Cotejo, y después Facturación: la factura se lee de su XML y su RFC se compara con el de la constancia (desde el
    // bloque 3 de facturación, D5, la carga Facturación en «Cargar la factura»)
    await page.goto(BASE + `cotejo.html?folio=${folio}`);
    await page.waitForSelector('#formulario:not([hidden]), [data-futura]:not([hidden])');
    if (await page.isVisible('[data-atender-simulada]')) await page.click('[data-atender-simulada]');
    await page.waitForSelector('#formulario:not([hidden])');
    // Se recorren los pasos como lo haría el personal, hasta terminar el cotejo
    const sig = async () => { await page.click('#formulario section[data-paso]:not([hidden]) [data-accion="siguiente"]'); await page.waitForTimeout(300); };
    await page.check('input[name="identidad"][value="misma"]', { force: true });
    await sig();
    // Un paso por documento (14/12/2026): se coteja cada uno y se pasa al siguiente
    for (const k of await page.$$eval('#formulario [data-paso-doc]', (l) => l.map((x) => x.dataset.pasoDoc))) {
      await page.check(`input[name="coincide_${k}"][value="si"]`, { force: true });
      await sig();
    }
    await page.check('input[name="pago"][value="si"]', { force: true });
    await sig();
    await page.click('#formulario [data-accion="enviar"]');
    await page.waitForSelector('#formulario[hidden]', { state: 'attached' });
    await page.goto(BASE + `factura.html?folio=${folio}`);
    await page.waitForSelector('#factura:not([hidden])');
    const xml = (rfc, nombre, folio) => ({ name: 'factura.xml', mimeType: 'text/xml', buffer: Buffer.from(cfdiFicticio({ folio, rfcReceptor: rfc, nombre, total: 99999 })) });
    const rfcPersona = `${persona.curp.slice(0, 10)}AB1`;
    await page.setInputFiles('[data-campo="factura_xml"] [data-archivos] > input[type="file"]', xml(rfcPersona, 'FABIAN MUESTRA FICTICIO', '0A1B2C3D-0000-4000-8000-00000000AA01'));
    await page.waitForSelector('[data-factura-leida]:not([hidden]) .linea-datos');
    await page.waitForTimeout(1500);
    const leida = await page.textContent('[data-factura-leida]');
    marca(leida.includes(rfcPersona) && leida.includes('FABIAN MUESTRA FICTICIO') && !/no es el de la constancia/.test(leida), t(`factura: lee la factura del XML y su RFC coincide con la constancia (${leida.trim().slice(0, 90)})`));
    await page.click('[data-campo="factura_xml"] .arch-quitar');
    await page.waitForSelector('[data-factura-leida]', { state: 'hidden' });
    await page.setInputFiles('[data-campo="factura_xml"] [data-archivos] > input[type="file"]', xml('EJE010110AB1', 'OTRA PERSONA', '0A1B2C3D-0000-4000-8000-00000000AA02'));
    await page.waitForFunction(() => /no es el de la constancia/.test(document.querySelector('[data-factura-leida]').textContent), null, { timeout: 10000 }).catch(() => {});
    marca(/no es el de la constancia de situación fiscal que cargó la persona \(/.test(await page.textContent('[data-factura-leida]')), t('factura: avisa si el RFC de la factura no es el de la constancia'));
    await page.locator('[data-factura-leida]').scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(CAPTURAS, `lector-03-factura-${nombre}.png`) });
    marca(errores.length === 0, t(`sin errores en la consola${errores.length ? ': ' + errores.join(' | ') : ''}`));
    await contexto.close();
  }
  await nav.close();
}
console.log(fallas ? `\n${fallas} falla(s)` : '\nLectura automática: todo bien');
process.exit(fallas ? 1 : 0);
