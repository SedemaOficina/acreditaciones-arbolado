// AYUDAS PARA RECORRER TRÁMITES COMPLETOS con las pantallas reales, como lo haría una persona: crear la cuenta, solicitar,
// revisar, cotejar, facturar, armar el grupo, dar el curso, presentar el examen y entregar la credencial. Las usa
// probar-tramites.mjs. Salieron de los guiones con que se revisó la 0.181 (29/12/2026). Sólo datos ficticios.
//
// La dirección del sitio se da una vez: sirve(url).

import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { navegadorSinGoogle } from './sin-google.mjs';
import { cfdiFicticio } from './cfdi-ficticio.mjs';

await import('../sitio/formkit/js/validaciones.config.js');
export const datos = JSON.parse(readFileSync(new URL('../datos/ficticios.json', import.meta.url), 'utf8'));
let BASE = 'http://localhost:8765/';
export const sirve = (url) => { BASE = url.replace(/\/?$/, '/'); };

/* Un navegador por recorrido: teléfono si el ancho es menor de 600. x.errores junta lo que salga en la consola */
export async function abre(ancho = 390, alto = ancho < 600 ? 844 : 900) {
  const navegador = navegadorSinGoogle(await chromium.launch());
  const movil = ancho < 600;
  const contexto = await navegador.newContext({ timezoneId: 'America/Mexico_City', locale: 'es-MX', viewport: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil });
  const pg = await contexto.newPage();
  pg.setDefaultTimeout(9000);
  const errores = [];
  pg.on('pageerror', (e) => errores.push(e.message));
  pg.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errores.push(m.text()); });
  pg.on('dialog', (d) => d.accept().catch(() => {}));
  return { contexto, pg, errores, ancho, cierra: () => navegador.close() };
}
const ALF = '0123456789ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';
const dig = (b) => { let s = 0; for (let i = 0; i < 17; i++) s += ALF.indexOf(b[i]) * (18 - i); return b + String((10 - (s % 10)) % 10); };
export function nueva(nombre, primer, segundo, nac, sexo = 'M') {
  const p = { nombre, primer_apellido: primer, segundo_apellido: segundo, nacimiento: nac };
  p.curp = dig(globalThis.FORMKIT_VALIDACIONES.prefijoCurp({ nombre, primer, segundo }, nac, sexo, 'DF') + '0');
  p.correo = `${p.curp.toLowerCase()}@ejemplo.local`; return p;
}
export const PDF = { name: 'documento.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n% documento ficticio de prueba\n%%EOF\n') };
export function png(an = 400, al = 500, gris = 0x9a) {
  const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)); } return ~c >>> 0; };
  const bl = (t0, d) => { const t = Buffer.from(t0, 'ascii'); const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const c = Buffer.alloc(4); c.writeUInt32BE(crc(Buffer.concat([t, d]))); return Buffer.concat([l, t, d, c]); };
  const h = Buffer.alloc(13); h.writeUInt32BE(an, 0); h.writeUInt32BE(al, 4); h[8] = 8; h[9] = 0;
  const f = Buffer.alloc((an + 1) * al, gris); for (let y = 0; y < al; y++) f[y * (an + 1)] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), bl('IHDR', h), bl('IDAT', deflateSync(f)), bl('IEND', Buffer.alloc(0))]);
}
export const FOTO = { name: 'foto.png', mimeType: 'image/png', buffer: png() };
export const FOTOCRED = { name: 'foto-credencial.png', mimeType: 'image/png', buffer: png(900, 1200) };
export const xml = ({ folio = crypto.randomUUID(), rfc = 'XAXX010101000', nombre = 'PUBLICO EN GENERAL', total = 99999, metodo = 'PUE' } = {}) =>
  ({ name: 'factura.xml', mimeType: 'text/xml', buffer: Buffer.from(cfdiFicticio({ folio: String(folio).toUpperCase(), rfcReceptor: rfc, nombre, total, metodo })) });

export const limpia = (t) => String(t || '').replace(/[ \t\u00a0]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
/* Texto visible de la zona principal */
export const visto = async (pg, sel = 'main') => limpia(await pg.evaluate((s) => { const m = document.querySelector(s) || document.body; return m.innerText; }, sel));
export const quieta = async (pg) => { await pg.waitForLoadState('load').catch(() => {}); await pg.waitForFunction(() => { const c = document.querySelector('[data-cargando]'); return !c || c.hidden || c.offsetParent === null; }, null, { timeout: 8000 }).catch(() => {}); await pg.waitForTimeout(250); };
export async function va(pg, url) { await pg.goto(BASE + url); await quieta(pg); }
export const sesion = (pg, id) => pg.evaluate((x) => (x ? localStorage.setItem('apd.sesion', JSON.stringify({ id: x })) : localStorage.removeItem('apd.sesion')), id);
export const estado = (pg, folio) => pg.evaluate(async (f) => { const d = await APD.cargar(); const s = d.solicitud.find((x) => x.folio === f); return s && { id: s.id, estado: s.estado, factura: s.factura_id, tipo: s.tipo_acreditacion, mod: s.modalidad, cierre: s.motivo_cierre, cita: s.cita_en, pid: s.solicitante_id }; }, folio);
export const paso = 'section[data-paso]:not([hidden])';
export async function marca(pg, sel) { for (let i = 0; i < 4; i++) { try { await pg.check(sel, { force: true, timeout: 3000 }); if (await pg.isChecked(sel)) return; } catch (e) { if (i === 3) throw e; } await pg.waitForTimeout(250); } throw new Error('no marcó ' + sel); }
export const titulo = (pg) => pg.evaluate(() => document.querySelector('#formulario section[data-paso]:not([hidden])')?.dataset.titulo || '');
export async function sig(pg) {
  const a = await titulo(pg);
  await pg.click(`${paso} [data-accion="siguiente"]`);
  await pg.waitForFunction((x) => { const p = document.querySelector('#formulario section[data-paso]:not([hidden])'); return (p && p.dataset.titulo !== x) || (p && p.querySelector('.resumen-errores:not([hidden])')); }, a, { timeout: 5000 }).catch(() => {});
  const b = await titulo(pg);
  if (a === b) throw new Error(`no avanza de «${a}»: ` + limpia(await pg.evaluate(() => [...document.querySelectorAll('.err:not(:empty), .resumen-errores:not([hidden])')].map((x) => x.innerText).join(' | '))).slice(0, 400));
}
export const irPaso = (pg, t) => pg.evaluate((x) => { const i = FormKit.pasos.elementos.findIndex((p) => p.dataset.titulo === x); return i >= 0 && FormKit.pasos.ir(i); }, t);
export const irPasoDe = (pg, q) => pg.evaluate((x) => { const i = FormKit.pasos.elementos.findIndex((p) => p.querySelector(x)); return i >= 0 && FormKit.pasos.ir(i); }, q);
export async function envia(pg) { await pg.evaluate(() => { const b = document.querySelector('#formulario [data-accion="enviar"]'); const i = FormKit.pasos.elementos.findIndex((p) => p.contains(b)); if (i >= 0) FormKit.pasos.ir(i); }); await pg.click('#formulario [data-accion="enviar"]'); }

/* ── La persona ── */
export async function creaCuenta(pg, p, contrasena = 'una frase larga de prueba') {
  await va(pg, 'cuenta.html'); await pg.waitForSelector('#nombre');
  await pg.fill('#nombre', p.nombre); await pg.fill('#primer_apellido', p.primer_apellido); await pg.fill('#segundo_apellido', p.segundo_apellido || ''); await pg.fill('#curp', p.curp);
  await sig(pg); await pg.fill('#correo', p.correo); await pg.fill('#correo2', p.correo); await pg.fill('#telefono', '5500000077');
  await sig(pg); await pg.setInputFiles('[data-campo="foto"] [data-archivos] > input[type="file"]:not([data-entrada-camara])', FOTO); await pg.waitForSelector('[data-campo="foto"] .lista-arch li[data-estado="listo"]');
  await sig(pg); await pg.fill('#contrasena', contrasena); await pg.fill('#contrasena2', contrasena);
  for (const n of ['protesta', 'aviso', 'humano']) if (await pg.$(`input[name="${n}"]`)) await marca(pg, `input[name="${n}"]`);
  await sig(pg); await pg.click('#formulario [data-accion="enviar"]'); await pg.waitForSelector('[data-acuse]:not([hidden])');
}
export async function entra(pg, curp, contrasena = 'Prueba-ficticia-2026', espera = true) {
  await va(pg, 'entrar.html'); await pg.waitForSelector('#acceso-form-entrar[data-formkit="listo"]');
  await pg.fill('#entrar-curp', curp); await pg.fill('#entrar-contrasena', contrasena); await pg.click('#acceso-form-entrar [data-accion="enviar"]');
  if (espera) { await pg.waitForURL(/tramites\.html/); await quieta(pg); }
}
/* Solicitud completa por sus pasos. o: { tipo, factura:'si'|'no', nivel, estatus, carrera, anios, alPaso(titulo) } */
export async function solicita(pg, o = {}) {
  await va(pg, o.url || 'solicitud.html'); await pg.waitForSelector(paso);
  const vistos = [];
  for (let v = 0; v < 8; v++) {
    const t = await titulo(pg); vistos.push(t); await pg.waitForTimeout(200);
    if (t === 'Trámite' && o.tipo) { const s = `input[name="tipo_acreditacion"][value="${o.tipo}"]`; if (await pg.$(s) && !(await pg.isChecked(s))) await marca(pg, s); }
    if (await pg.$(`${paso} [data-campo="adscrito"]`)) {
      if (o.adscribe) await o.adscribe(pg); else if (!(await pg.$(`${paso} [data-campo="adscrito"] input:checked`))) await marca(pg, 'input[name="adscrito"][value="no"]');
      if (await pg.isVisible('#nivel_estudios') && !(await pg.inputValue('#nivel_estudios'))) await pg.selectOption('#nivel_estudios', o.nivel || 'preparatoria');
      if (await pg.isVisible('input[name="estatus_estudios"]') && !(await pg.$('input[name="estatus_estudios"]:checked'))) await marca(pg, `input[name="estatus_estudios"][value="${o.estatus || 'titulado'}"]`);
      if (await pg.isVisible('#carrera') && !(await pg.inputValue('#carrera'))) { await pg.fill('#carrera', o.carrera || 'Biología'); await pg.keyboard.press('Tab'); }
      if (await pg.isVisible('#anios_experiencia') && !(await pg.inputValue('#anios_experiencia'))) await pg.fill('#anios_experiencia', String(o.anios || 6));
    }
    if (await pg.$(`${paso} input[name="factura_datos"]`) && await pg.evaluate((q) => { const r = [...document.querySelectorAll(q)]; return r.some((x) => x.closest('[data-campo]').offsetParent) && !r.some((x) => x.checked); }, `${paso} input[name="factura_datos"]`)) await marca(pg, `input[name="factura_datos"][value="${o.factura || 'no'}"]`);
    await pg.waitForTimeout(150);
    for (const n of await pg.$$eval(`${paso} [data-campo^="doc_"]`, (l) => l.filter((e) => e.offsetParent && !e.querySelector('.lista-arch li')).map((e) => e.dataset.campo))) {
      if (o.salta && o.salta.includes(n)) continue;
      await pg.setInputFiles(`[data-campo="${n}"] [data-archivos] > input[type="file"]`, PDF); await pg.waitForSelector(`[data-campo="${n}"] .lista-arch li`);
    }
    if (o.alPaso) await o.alPaso(t);
    for (const n of ['protesta', 'aviso', 'humano']) if (await pg.isVisible(`${paso} [data-campo="${n}"]`).catch(() => false)) await marca(pg, `input[name="${n}"]`);
    if (await pg.isVisible(`${paso} [data-accion="enviar"]`)) { await pg.click(`${paso} [data-accion="enviar"]`); break; }
    await sig(pg);
  }
  await pg.waitForSelector('[data-acuse]:not([hidden])');
  const f = (await visto(pg)).match(/APD-S-\d{4}-\d{5}/);
  return { folio: f && f[0], vistos };
}
/* ── Atención de trámites ── */
export async function revisa(pg, folio, o = {}) { // o.obs = {requisito: texto}; o.fecha, o.hora
  await va(pg, `revisar.html?folio=${folio}`); await pg.waitForSelector('#formulario:not([hidden])');
  for (const k of await pg.$$eval('#formulario [data-paso-doc]', (l) => l.map((x) => x.dataset.pasoDoc))) {
    if (!(await pg.evaluate((n) => { const e = document.getElementById(`decidir_${n}`); return !e || e.value === 'si'; }, k))) continue;
    await irPasoDe(pg, `input[name="decision_${k}"]`); const mal = o.obs && o.obs[k];
    await marca(pg, `input[name="decision_${k}"][value="${mal ? 'con_observacion' : 'aceptado'}"]`); if (mal) await pg.fill(`#observacion_${k}`, mal);
  }
  if (await pg.$('#formulario [data-perfil]:not([hidden])')) { await irPaso(pg, 'Perfil'); await pg.waitForTimeout(150); if (await pg.isVisible('[data-campo="clasificacion"]').catch(() => false)) await marca(pg, `input[name="clasificacion"][value="${o.clasifica || 'afin'}"]`); }
  await irPaso(pg, 'Resultado'); await pg.waitForTimeout(150);
  if (o.alResultado) await o.alResultado(pg);
  const res = await pg.evaluate(() => document.getElementById('resultado').value);
  if (res === 'validada') { await irPaso(pg, 'Fecha de la cita'); await pg.fill('#cita_fecha', o.fecha || '16/12/2026'); await pg.keyboard.press('Tab'); await pg.waitForTimeout(150); const hs = await pg.$$eval('input[name="cita_hora"]:not(:disabled)', (l) => l.map((e) => e.value)); const h = o.hora && hs.includes(o.hora) ? o.hora : hs[0]; await marca(pg, `input[name="cita_hora"][value="${h}"]`); }
  if (o.antes) await o.antes(pg);
  await envia(pg); await pg.waitForSelector('#formulario[hidden]', { state: 'attached' }); await pg.waitForTimeout(250); return res;
}
export async function abreCita(pg, folio) { await va(pg, `cotejo.html?folio=${folio}`); await pg.waitForSelector('#formulario:not([hidden]), [data-futura]:not([hidden])'); if (await pg.isVisible('[data-atender-simulada]')) await pg.click('[data-atender-simulada]'); await pg.waitForSelector('#formulario:not([hidden])'); }
export async function coteja(pg, folio, o = {}) { // o.no={doc:texto}; o.pago
  await abreCita(pg, folio); await marca(pg, 'input[name="identidad"][value="misma"]');
  for (const k of await pg.$$eval('#formulario [data-doc]', (a) => a.map((x) => x.dataset.doc))) { await irPasoDe(pg, `input[name="coincide_${k}"]`); const no = o.no && o.no[k]; await marca(pg, `input[name="coincide_${k}"][value="${no ? 'no' : 'si'}"]`); if (no) await pg.fill(`#diferencia_${k}`, no); }
  if (!o.no) { await irPaso(pg, 'Pago'); if (await pg.isVisible('[data-campo="pago"]').catch(() => false)) await marca(pg, `input[name="pago"][value="${o.pago || 'si'}"]`); }
  if (o.antes) await o.antes(pg);
  await envia(pg); await pg.waitForSelector('#formulario[hidden]', { state: 'attached' }); await pg.waitForTimeout(250);
}
/* ── Facturación ── */
export async function factura(pg, folio, o = {}) {
  await va(pg, `factura.html?folio=${folio}`); await pg.waitForSelector('#factura:not([hidden])');
  await pg.setInputFiles('[data-campo="factura_pago"] [data-archivos] > input[type="file"]', PDF); await pg.setInputFiles('[data-campo="factura_xml"] [data-archivos] > input[type="file"]', xml(o));
  await pg.waitForSelector('[data-campo="factura_xml"] .lista-arch li[data-estado="listo"]'); await pg.waitForTimeout(400);
  if (o.antes) await o.antes(pg);
  await pg.click('#factura [data-accion="enviar"]'); await pg.waitForSelector('#factura[hidden]', { state: 'attached', timeout: o.espera || 9000 }); await pg.waitForTimeout(250);
}
export async function accionMenu(pg, texto) {
  const B = '[data-menu-de-pruebas] [data-accion="menu"]', M = '[data-menu-de-pruebas] dialog';
  await pg.locator(B).waitFor(); if (!(await pg.isVisible(M))) await pg.click(B); await pg.locator(M).waitFor();
  await pg.locator(M).getByRole('button', { name: texto, exact: true }).click();
}
/* ── Grupos: arma (o agrega) desde el trámite, con las pantallas ── */
export async function listoGrupos(pg) { await pg.waitForFunction(() => { const b = document.querySelector('[data-bajada]'); const a = document.querySelector('#armar'); return Boolean(b && a) && !/Cargando/.test(b.textContent) && (a.hidden || a.closest('[hidden]') || a.dataset.formkit === 'listo'); }); await pg.waitForTimeout(200); }
export async function soloA(pg, folios) { await pg.evaluate((fs) => { for (const k of document.querySelectorAll('[data-personas] input.plan-casilla[value]')) if (k.checked !== fs.includes(k.value)) k.click(); }, folios); }
export async function arma(pg, o) { // o.curso='poda-nueva', o.folios (o todas), o.lunes
  await va(pg, `grupos.html?curso=${o.curso}`); await listoGrupos(pg);
  if (o.lunes) { if (!(await pg.$(`.gr-semana[data-lunes="${o.lunes}"]`))) { await pg.click('[data-otra-semana] > summary'); for (let i = 0; i < 4 && !(await pg.$(`.arm-semana-elegir[data-lunes="${o.lunes}"]`)); i++) { await pg.click('[data-mes="1"]'); await pg.waitForTimeout(200); } await pg.click(`.arm-semana-elegir[data-lunes="${o.lunes}"]`); } else if ((await pg.getAttribute(`.gr-semana[data-lunes="${o.lunes}"]`, 'aria-pressed')) !== 'true') await pg.click(`.gr-semana[data-lunes="${o.lunes}"]`); }
  if (o.folios) await soloA(pg, o.folios); await pg.waitForTimeout(150); if (o.antes) await o.antes(pg);
  await Promise.all([pg.waitForURL(/grupo\.html/), pg.click('#armar [data-armar]')]); await pg.waitForSelector('[data-hecho] .aviso');
  return new URL(pg.url()).searchParams.get('folio');
}
export async function agrega(pg, folioGrupo, folios) { await va(pg, `grupos.html?grupo=${folioGrupo}&paso=3`); await listoGrupos(pg); if (folios) await soloA(pg, folios); await pg.waitForTimeout(150); await Promise.all([pg.waitForURL(/grupo\.html/), pg.click('#armar [data-armar]')]); await pg.waitForSelector('[data-hecho] .aviso'); }
export async function confirma(pg, g, instructor = 'instructor.ficticio') { await va(pg, `grupo.html?folio=${g}&perfil=capacitacion`); await pg.waitForSelector('#confirmar:not([hidden])'); const op = await pg.$$eval('#instructor option', (l) => l.map((x) => [x.value, x.textContent])); await pg.selectOption('#instructor', op.some((x) => x[0] === instructor) ? instructor : op.find((x) => x[0])[0]); await pg.click('#confirmar [data-asignar="principal"]'); await pg.waitForFunction(() => /confirm/i.test(document.querySelector('[data-hecho]').textContent)); return op; }
/* El curso empieza «hoy»: acción de la prueba (la fecha simulada no avanza) */
export async function inicia(pg, g) { await va(pg, `grupo.html?folio=${g}`); await accionMenu(pg, 'Iniciar el curso hoy (simulado)'); await pg.waitForTimeout(1200); await quieta(pg); }
/* faltan: { dia: [nombres] } */
export async function asistencia(pg, g, dias, faltan = {}) {
  for (let d = 1; d <= dias; d++) { await va(pg, `asistencia.html?folio=${g}&dia=${d}&perfil=instructor`); await pg.waitForSelector('[data-todas]'); await pg.click('[data-todas]');
    for (const n of faltan[d] || []) { const f = pg.locator('.asistencia-fila', { hasText: n }); await f.locator('input[value="no"], [data-valor="no"]').first().check({ force: true }).catch(async () => { await f.getByText(/Faltó|No asistió/).first().click(); }); }
    await Promise.all([pg.waitForURL(/hecho=asistencia/), pg.click('[data-guardar]')]); await pg.waitForSelector('[data-hecho]:not(.pasos-btn) .aviso'); }
}
export async function pasaLista(pg, g, nombres) { // devuelve {nombre: codigo}
  await va(pg, `aplicar.html?folio=${g}&perfil=instructor`); await pg.waitForSelector('[data-filas] li'); const r = {};
  for (const n of nombres) { const li = pg.locator('[data-filas] li', { hasText: n }); await li.locator('[data-accion="presente"]').click(); await li.locator('.examen-codigo').waitFor(); r[n] = limpia(await li.locator('.examen-codigo').textContent()); }
  return r;
}
export async function empieza(pg, codigo) { // entra con el código y llega a la primera pregunta
  await va(pg, 'examen.html'); await pg.fill('#codigo', codigo); await pg.click('#entrar [data-accion="enviar"]'); await pg.waitForSelector('[data-vista="confirmar"]:not([hidden])');
  await pg.click('[data-ir-vista="instrucciones"]'); await pg.click('[data-empezar]'); await pg.waitForSelector('[data-vista="pregunta"]:not([hidden])');
}
export async function examen(pg, codigo, como = 'bien') { // contesta con el banco ficticio y envía
  await empieza(pg, codigo);
  await pg.evaluate(([c, q]) => APD_EXAMEN_API.pruebas.contestar(c, q), [codigo, como]); await pg.reload(); await pg.waitForSelector('[data-vista="pregunta"]:not([hidden])');
  await pg.click('[data-siguiente]'); await pg.waitForSelector('[data-vista="revision"]:not([hidden])'); await pg.click('[data-enviar]');
  await pg.waitForTimeout(600); // «Sí» no responde el primer medio segundo (E3-01)
  await pg.click('.dialogo-confirma [data-r="si"]'); await pg.waitForSelector('[data-vista="resultado"]:not([hidden])');
  const res = await visto(pg); await pg.click('[data-vista="resultado"] [data-salir]'); return { res };
}
export async function entrega(pg, folio) { await va(pg, `entregar.html?folio=${folio}`); await pg.waitForSelector('[data-parte="emitir"]:not([hidden])'); await marca(pg, '#emitir input[name="identidad"]'); await Promise.all([pg.waitForURL(/entregar/), pg.click('#emitir [data-accion="enviar"]')]); await pg.waitForSelector('[data-parte="foto"]:not([hidden])'); const num = (await visto(pg)).match(/(PD|DT)-\d{4}-\d{4}/)[0];
  await pg.setInputFiles('#foto input[type="file"]', FOTOCRED); await Promise.all([pg.waitForNavigation(), pg.click('#foto [data-accion="enviar"]')]); await pg.waitForSelector('[data-parte="comprobante"]:not([hidden])'); await pg.setInputFiles('#comprobante input[type="file"]', PDF); await Promise.all([pg.waitForNavigation(), pg.click('#comprobante [data-accion="enviar"]')]); await pg.waitForSelector('[data-parte="entregada"]:not([hidden])'); return num; }
export async function verifica(pg, num) { await va(pg, 'verificar.html'); await pg.fill('#numero', num); await pg.click('#formulario [data-accion="enviar"]'); await pg.waitForSelector('[data-verificacion]:not([hidden])'); return visto(pg, '[data-verificacion]'); }
export async function cupo(pg, curso, min, max = 25) { await va(pg, 'configuracion.html'); await pg.click(`[data-cambiar-cupo="${curso}"]`); await pg.fill('#cupo_minimo', String(min)); await pg.fill('#cupo_maximo', String(max)); await pg.fill('#motivo_cupo', 'Cupo menor para recorrer el curso en la prueba'); await pg.fill('#fundamento_cupo', 'Acuerdo de prueba en la Gaceta'); await Promise.all([pg.waitForNavigation(), pg.click('#form-cupo-curso [data-accion="enviar"]')]); await pg.waitForSelector('[data-resultado]:not([hidden])'); }
