// probar-tramites.mjs · Trámites completos y encadenados, sin rodeos, en teléfono y computadora. Las otras baterías empiezan
// cada caso de cero; aquí la misma persona hace un trámite tras otro, que es donde fallaba la demostración (revisión del
// 29/12/2026, bloque 1: C7-01, E3-01, C4-01, C4-02, C4-03, C4-06, C4-07 y C8-01, más B3-01).
//
// Uso: npm run probar-tramites                         (sirve sitio/ mientras dura)
//      SOLO=examen,cancelar npm run probar-tramites    (sólo los recorridos cuyo nombre lo contenga)
//      node herramientas/probar-tramites.mjs <url>
// Los recorridos no comparten nada (cada uno con su navegador): corren de cuatro en cuatro.
import * as A from './ayudas-tramites.mjs';

A.sirve(process.argv[2] || 'http://localhost:8765/');
const SOLO = (process.env.SOLO || '').split(',').filter(Boolean);
const ANCHOS = [390, 1280];
const ACUSE = '[data-acuse]:not([hidden])';
const CURP = { olga: 'MOEO740511MNEDJL01', marta: 'PUMM720309MNERDR08', simon: 'SIMP750612HNEMSB03' };
const casos = [];
const caso = (nombre, ancho, corre) => casos.push({ nombre: `${nombre} ${ancho}`, ancho, corre });

/* El texto del acuse (B3-01), sin el renglón que dice cuándo se generó esta copia */
const enAcuse = async (pg, folio) => { await A.va(pg, `documento.html?folio=${folio}&doc=acuse`); return (await A.visto(pg, 'body')).replace(/^Generado por el sistema.*$/m, ''); };
const cambio = (a, b) => { const [x, y] = [a.split('\n'), b.split('\n')]; const i = x.findIndex((l, k) => l !== y[k]); return a === b ? '' : ` (antes «${x[i]}», ahora «${y[i]}»; ${x.length} y ${y.length} renglones)`; };
const grupoDe = (pg, g) => pg.evaluate(async (f) => {
  const d = await APD.cargar(); const x = d.grupo.find((z) => z.folio === f);
  return x ? { estado: x.estado, activas: d.inscripcion.filter((i) => i.grupo_id === x.id && !i.baja_en).length } : null;
}, g);
async function cancela(pg, folio, pid, quien) {
  const motivo = 'Avisó que ya no tomará el curso.';
  if (quien === 'persona') {
    await A.va(pg, 'tramites.html'); await pg.click(`[data-cancelar-solicitud="${folio}"]`);
    await pg.locator('dialog[open] input[name=motivo]').first().check(); await pg.fill('#confirmacion-cancelar', 'CANCELAR');
    await Promise.all([pg.waitForEvent('load'), pg.locator('dialog[open] [data-accion="enviar"]').click()]); // «Mis trámites» se recarga sola
  } else {
    await A.va(pg, `ventanilla.html?persona=${pid}`); await pg.click(`[data-cancelar-solicitud="${folio}"]`);
    await pg.waitForSelector('#dlg-cancelar-personal[open]'); await pg.check('#cancelar-personal input[value="persona_pidio"]', { force: true });
    await pg.fill('#motivo-cancelar', motivo); await pg.fill('#cancelar-personal [name="confirmacion"]', 'CANCELAR');
    await pg.click('#cancelar-personal [data-accion="enviar"]');
  }
  // Sólo con la página completa: a media recarga, APD ya existe y le falta lo que usa
  await pg.waitForFunction(async (f) => document.readyState === 'complete' && (await APD.cargar()).solicitud.find((s) => s.folio === f).estado === 'cancelada', folio);
  await A.quieta(pg);
}

// ── Los cuatro cursos, de la solicitud a la verificación pública. Dictaminador renovación va después de renovar la poda, con la
//    misma persona y en el mismo navegador: dos trámites seguidos ──
// Safari, al enviar desde abajo de la página, da el foco sin ir hasta ahí (formularios 1.10.3): se imita para que la prueba lo vea
const comoSafari = () => { if (window.comoSafari) return; window.comoSafari = true; const foco = HTMLElement.prototype.focus; HTMLElement.prototype.focus = function () { foco.call(this, { preventScroll: true }); }; };
async function curso(x, bien, clave, { cuenta, url, fecha = '16/12/2026' }) {
  const { pg } = x;
  const [tipo, modalidad] = clave.split('-');
  const p = cuenta;
  const nombre = [p.nombre, p.primer_apellido, p.segundo_apellido].join(' ').toUpperCase();
  const { folio } = await A.solicita(pg, { url: url || `solicitud.html?tipo=${tipo}`, tipo, factura: modalidad === 'nueva' ? 'si' : 'no', nivel: 'licenciatura', carrera: 'Biología', alPaso: () => pg.evaluate(comoSafari) });
  bien(/^APD-S-/.test(folio || ''), `${clave}: la solicitud se recibe y da folio (${folio})`);
  await pg.waitForTimeout(400);
  bien(await pg.evaluate(() => { const t = document.activeElement, r = t.getBoundingClientRect(); return /^Recibimos tu solicitud/.test(t.textContent) && r.top >= 0 && r.bottom <= innerHeight; }), `${clave}: al enviar, «Recibimos tu solicitud» queda a la vista y con el foco, aunque el navegador no vaya solo`);
  const acuse = await enAcuse(pg, folio);
  await A.revisa(pg, folio, { fecha }); await A.coteja(pg, folio); await A.factura(pg, folio);
  if (clave !== 'poda-nueva') await A.cupo(pg, `${tipo}/${modalidad}`, 1);
  let g = 'APD-G-2026-004';
  if (clave === 'poda-nueva') await A.agrega(pg, g); else g = await A.arma(pg, { curso: clave, lunes: '2027-01-18' });
  await A.confirma(pg, g); await A.inicia(pg, g);
  if (modalidad === 'nueva') await A.asistencia(pg, g, 4);
  const codigo = (await A.pasaLista(pg, g, [nombre]))[nombre];
  const { res } = await A.examen(pg, codigo);
  bien(/aprob/i.test(res), `${clave}: presenta el examen y aprueba`);
  // Al aprobar ya está emitida, con la fecha del examen y sin entregar (decisión de Liber del 29/12/2026). Lo que pasa después
  // la encuentra emitida: una cancelación la cancela y no se emite otra; una entrega sin sus documentos no la cambia
  const emitidas = (tipoEvento) => pg.evaluate(async ([f, t]) => {
    const lee = async () => {
      const d = await APD.cargar(); const s = d.solicitud.find((y) => y.folio === f);
      const ins = d.inscripcion.filter((i) => i.solicitud_id === s.id).map((i) => i.id);
      return { estado: s.estado, ignorados: d.prueba_ignorados || 0, examen: (d.examen.find((e) => ins.includes(e.inscripcion_id)) || {}).presentado_en, perfil: APD.perfilesCancelan(d)[0],
        suyas: d.acreditacion.filter((y) => y.solicitud_id === s.id).map((y) => ({ numero: y.numero, emitida: y.emitida_en, entregada: y.entregada_en, situacion: APD.situacion(d, y) })) };
    };
    const antes = await lee();
    if (!t || !antes.suyas[0]) return antes;
    const ev = APD_ARCHIVOS_PRUEBA.guardaEventoAcreditacion({ tipo: t, numero: antes.suyas[0].numero, motivo: 'Cancelación de la prueba', fundamento: 'Fundamento ficticio', perfil: antes.perfil, por: 'Prueba' });
    const despues = await lee();
    APD_ARCHIVOS_PRUEBA.retiraEventoAcreditacion(ev.en);
    return despues;
  }, [folio, tipoEvento]);
  const al = await emitidas();
  const una = al.suyas[0] || {};
  bien(al.estado === 'acreditada' && al.suyas.length === 1 && una.emitida === al.examen && !una.entregada, `${clave}: al aprobar ya está emitida, con la fecha del examen y sin entregar (${JSON.stringify(al)})`);
  const cancelada = await emitidas('cancelar');
  bien(cancelada.suyas.length === 1 && cancelada.suyas[0].numero === una.numero && cancelada.suyas[0].situacion === 'cancelada', `${clave}: una cancelación posterior la encuentra emitida y no se emite otra`);
  const incompleta = await emitidas('entregada');
  bien(JSON.stringify(incompleta.suyas) === JSON.stringify(al.suyas), `${clave}: una entrega sin fotografía ni comprobante no la cambia`);
  let numero;
  try { numero = await A.entrega(pg, folio); } catch (e) { bien(false, `${clave}: la entrega no se registró (${((await A.visto(pg)).match(/No se registr[^\n]*/) || [e.message])[0].slice(0, 160)})`); return; }
  bien(true, `${clave}: «Entrega registrada» (${numero})`);
  const fin = (await emitidas()).suyas[0] || {};
  bien(numero === una.numero && fin.emitida === una.emitida && fin.entregada >= fin.emitida, `${clave}: la entrega conserva su número y su fecha de emisión, y nunca queda antes (${JSON.stringify(fin)})`);
  const v = await A.verifica(pg, numero);
  bien(v.includes(numero) && v.toUpperCase().includes(nombre) && /Vigente/.test(v), `${clave}: «Verifica una acreditación» la da por vigente`);
  const despues = await enAcuse(pg, folio);
  bien(despues === acuse, `${clave}: al terminar, el acuse de la solicitud es igual al del día en que se envió${cambio(acuse, despues)}`);
}
const ficticia = (curp) => A.datos.solicitante.find((s) => s.curp === curp);
for (const ancho of ANCHOS) {
  caso('curso poda-nueva', ancho, async (x, bien) => {
    const p = A.nueva('Rebeca', 'Ejemplo', 'Simulada', '1990-05-14');
    await A.creaCuenta(x.pg, p);
    await curso(x, bien, 'poda-nueva', { cuenta: p, url: 'solicitud.html' });
  });
  caso('curso dictaminador-nueva', ancho, async (x, bien) => {
    await A.entra(x.pg, CURP.simon);
    await curso(x, bien, 'dictaminador-nueva', { cuenta: ficticia(CURP.simon) });
  });
  caso('curso poda-renovacion y dictaminador-renovacion', ancho, async (x, bien) => {
    await A.entra(x.pg, CURP.olga);
    await curso(x, bien, 'poda-renovacion', { cuenta: ficticia(CURP.olga) });
    await curso(x, bien, 'dictaminador-renovacion', { cuenta: ficticia(CURP.olga), fecha: '17/12/2026' });
  });

  // ── C7-01: el acuse de la solicitud anterior ya no tapa la siguiente; al recargar sí vuelve, completo ──
  caso('dos solicitudes', ancho, async (x, bien) => {
    const { pg } = x;
    await A.entra(pg, CURP.marta);
    const una = await A.solicita(pg, { url: 'solicitud.html?tipo=poda', tipo: 'poda', nivel: 'licenciatura' });
    const antes = await A.visto(pg, ACUSE);
    await pg.reload(); await A.quieta(pg);
    const recargado = await pg.isVisible(ACUSE) ? await A.visto(pg, ACUSE) : '';
    bien(recargado.includes(una.folio) && /Descarga/.test(recargado) && antes.split('\n').every((l) => recargado.includes(l)), 'al recargar, el acuse vuelve completo');
    await A.va(pg, 'tramites.html');
    await pg.locator('main a[href*="solicitud.html"]:visible').last().click(); await A.quieta(pg);
    bien(!(await pg.isVisible(ACUSE)) && await pg.isVisible(A.paso), 'con una solicitud enviada, «Iniciar una solicitud» abre el formulario de la otra acreditación');
    const otra = await A.solicita(pg, { url: 'solicitud.html?tipo=dictaminador', tipo: 'dictaminador', nivel: 'licenciatura' });
    bien(otra.folio && otra.folio !== una.folio, `la segunda solicitud tiene su propio folio (${una.folio} y ${otra.folio})`);
  });

  // ── C4-03 y C7-01: cancelar y volver a solicitar ──
  for (const quien of ['persona', 'personal']) {
    caso(`cancelar (${quien}) y otra solicitud`, ancho, async (x, bien) => {
      const { pg } = x;
      await A.entra(pg, CURP.marta);
      const { folio } = await A.solicita(pg, { url: 'solicitud.html?tipo=poda', tipo: 'poda' });
      const { pid } = await A.estado(pg, folio);
      await cancela(pg, folio, pid, quien);
      await A.va(pg, 'solicitud.html?tipo=poda');
      bien(!(await pg.isVisible(ACUSE)), 'después de cancelar, el acuse de la cancelada no tapa el formulario');
      const otra = await A.solicita(pg, { url: 'solicitud.html?tipo=poda', tipo: 'poda' }).catch(async () => ({ folio: null, dice: ((await A.visto(pg)).match(/No se envió[^\n]*/) || ['sin acuse'])[0] }));
      bien(otra.folio && otra.folio !== folio, `la solicitud nueva se recibe con otro folio (${otra.folio || otra.dice})`);
      bien((await A.estado(pg, folio)).estado === 'cancelada', 'la primera sigue cancelada');
    });
  }

  // ── C7-01 (segunda corrección del mismo día), C4-07 (el aviso de una cita vieja) y B3-01 (el acuse después de corregir) ──
  caso('corregir dos veces y tres citas', ancho, async (x, bien) => {
    const { pg } = x;
    await A.entra(pg, CURP.marta);
    const { folio } = await A.solicita(pg, { url: 'solicitud.html?tipo=poda', tipo: 'poda' });
    const acuse = await enAcuse(pg, folio);
    await A.va(pg, `revisar.html?folio=${folio}`);
    const doc = await pg.$eval('#formulario [data-paso-doc]', (e) => e.dataset.pasoDoc);
    const campo = `[data-campo$="_${doc}"]:visible`; // el del curso que se pidió
    const corrige = async () => {
      await A.va(pg, `solicitud.html?folio=${folio}`);
      const abre = !(await pg.isVisible(ACUSE)) && await pg.isVisible(`${A.paso} ${campo}`);
      if (!abre) return false;
      await pg.setInputFiles(`${A.paso} ${campo} [data-archivos] > input[type="file"]`, A.PDF);
      await pg.waitForSelector(`${A.paso} ${campo} .lista-arch li[data-estado="listo"]`);
      for (let i = 0; i < 4 && !(await pg.isVisible(`${A.paso} [data-accion="enviar"]`)); i++) await A.sig(pg);
      for (const n of ['protesta', 'aviso', 'humano']) if (await pg.isVisible(`${A.paso} [data-campo="${n}"]`).catch(() => false)) await A.marca(pg, `input[name="${n}"]`);
      await pg.click(`${A.paso} [data-accion="enviar"]`); await pg.waitForSelector(ACUSE);
      return true;
    };
    const observa = { obs: { [doc]: 'No se alcanza a leer: cárgalo completo y legible.' } };
    await A.revisa(pg, folio, observa); bien(await corrige(), 'la primera corrección se abre y se envía');
    await A.revisa(pg, folio, observa); const segunda = await corrige();
    bien(segunda, 'la segunda corrección del mismo día se abre: el acuse de la primera no la tapa');
    if (!segunda) return;
    const corregido = await enAcuse(pg, folio);
    bien(corregido === acuse, `después de corregir dos veces, el acuse de la solicitud no cambió${cambio(acuse, corregido)}`);
    await A.revisa(pg, folio, { fecha: '16/12/2026' });
    // Cita 1: sin comprobante de pago
    const otraCita = async (fecha) => { await A.irPasoDe(pg, '#cita_fecha'); await pg.fill('#cita_fecha', fecha); await pg.keyboard.press('Tab'); await pg.waitForTimeout(150); await A.marca(pg, 'input[name="cita_hora"]:not(:disabled) >> nth=0'); };
    await A.coteja(pg, folio, { pago: 'no', antes: () => otraCita('17/12/2026') });
    const aviso = async () => { await A.va(pg, 'tramites.html'); return /No presentaste tu comprobante/.test(await A.visto(pg, `[data-folio="${folio}"]`)); };
    bien(await aviso(), 'sin comprobante de pago, «Mis trámites» lo dice');
    // Cita 2: con un documento que no coincide; la persona lo corrige y se valida de nuevo
    await A.abreCita(pg, folio);
    const cotejado = await pg.$eval('#formulario [data-doc]', (e) => e.dataset.doc);
    await A.coteja(pg, folio, { no: { [cotejado]: 'El original tiene otra fecha de expedición.' }, antes: async () => { await A.irPaso(pg, 'Resultado'); await A.marca(pg, 'input[name="hoy_documento"][value="no"]'); } });
    await A.va(pg, `solicitud.html?folio=${folio}`);
    if (cotejado === doc) bien(await corrige(), 'corrige lo que no coincidió en la cita');
    await A.revisa(pg, folio, { fecha: '18/12/2026' });
    bien(!(await aviso()), 'en la cita 3 ya no dice «No presentaste tu comprobante de pago»');
  });

  // ── C4-02: cancelar a una persona no desaparece el grupo recién armado ──
  caso('cancelar en un grupo', ancho, async (x, bien) => {
    const { pg } = x;
    await A.va(pg, 'grupos.html?curso=dictaminador-nueva'); await A.listoGrupos(pg);
    const espera = await pg.$$eval('[data-personas] input.plan-casilla[value]', (l) => l.map((z) => z.value));
    const g = await A.arma(pg, { curso: 'dictaminador-nueva', folios: espera.slice(0, 5), lunes: '2027-01-18' });
    await A.confirma(pg, g);
    const lleno = await grupoDe(pg, g);
    bien(lleno && lleno.estado === 'confirmado' && lleno.activas === 5, 'el grupo se confirma con cinco personas');
    await cancela(pg, espera[0], (await A.estado(pg, espera[0])).pid, 'personal');
    const queda = await grupoDe(pg, g);
    bien(queda && queda.estado === 'en_integracion' && queda.activas === 4, `al cancelar una solicitud, el grupo queda por confirmar con cuatro (${JSON.stringify(queda)})`);
    bien((await A.estado(pg, espera[1])).estado !== 'en_espera_grupo', 'sus compañeras siguen en el grupo');
    await A.va(pg, `grupo.html?folio=${g}`);
    bien(/Por confirmar/.test(await A.visto(pg)), 'la pantalla del grupo dice «Por confirmar»');
  });

  // ── C4-06: el horario de las 9:30 se llena, en las tres pantallas que dan cita ──
  caso('horario de las 9:30', ancho, async (x, bien) => {
    const { pg } = x;
    const enviadas = A.datos.solicitud.filter((s) => s.estado === 'enviada' && s.tipo_acreditacion === 'poda' && s.modalidad === 'nueva').map((s) => s.folio);
    const conCita = A.datos.solicitud.filter((s) => s.estado === 'validada_en_linea' && s.cita_en > A.datos.fecha_corte).map((s) => s);
    for (const f of enviadas.slice(0, 2)) await A.revisa(pg, f, { fecha: '18/12/2026', hora: '09:30' });
    const lleno = async (raiz) => {
      await pg.fill(`${raiz} #cita_fecha`, '18/12/2026'); await pg.keyboard.press('Tab'); await pg.waitForTimeout(200);
      return pg.$eval(`${raiz} input[name="cita_hora"][value="09:30"]`, (e) => e.disabled && /Lleno/.test(e.closest('label').textContent));
    };
    await A.revisa(pg, enviadas[2], { fecha: '18/12/2026', antes: async () => bien(await lleno('#formulario'), 'revisión documental: con dos citas, las 9:30 dicen «Lleno» y no se pueden elegir') }).catch(() => {});
    await A.va(pg, `ventanilla.html?persona=${conCita[0].solicitante_id}`); await pg.click(`[data-reprogramar="${conCita[0].folio}"]`); await pg.waitForSelector('#dlg-reprogramar[open]');
    bien(await lleno('#reprogramar'), 'reprogramar la cita: las 9:30 dicen «Lleno»');
    await A.abreCita(pg, conCita[1].folio); await A.marca(pg, 'input[name="identidad"][value="misma"]');
    for (const k of await pg.$$eval('#formulario [data-doc]', (l) => l.map((e) => e.dataset.doc))) { await A.irPasoDe(pg, `input[name="coincide_${k}"]`); await A.marca(pg, `input[name="coincide_${k}"][value="si"]`); }
    await A.irPaso(pg, 'Pago'); await A.marca(pg, 'input[name="pago"][value="no"]'); await A.irPasoDe(pg, '#cita_fecha');
    bien(await lleno('#formulario'), 'cita nueva por falta de pago: las 9:30 dicen «Lleno»');
  });

  // ── C8-01: el nombre corregido llega a «Verifica una acreditación» ──
  caso('nombre corregido', ancho, async (x, bien) => {
    const { pg } = x;
    const a = A.datos.acreditacion.find((z) => A.datos.estado_acreditacion[z.numero] === 'vigente' && A.datos.solicitante.find((p) => p.id === z.solicitante_id).estado === 'activa');
    await A.va(pg, `ventanilla.html?persona=${a.solicitante_id}&corregir=1`); await pg.waitForSelector('[data-corregir]:not([hidden])');
    await A.marca(pg, 'input[name="dato"][value="nombre"]'); await pg.fill('#c-primer', 'CORREGIDEZ');
    await A.marca(pg, 'input[name="pedida_en"][value="soporte"]'); await pg.fill('#c-motivo', 'Su identificación dice otro primer apellido.');
    await pg.click('#corregir-dato [data-accion="enviar"]'); await pg.waitForSelector('[data-corregido]:not([hidden])');
    bien(/CORREGIDEZ/.test(await A.verifica(pg, a.numero)), `la consulta pública de ${a.numero} dice el nombre corregido`);
  });
}

// ── B3-01: en una solicitud terminada de los datos ficticios, el acuse sólo lista lo cargado hasta el envío ──
caso('acuse de una solicitud terminada', 1280, async (x, bien) => {
  const { pg } = x;
  for (const folio of ['APD-S-2026-00001', 'APD-S-2026-00059']) {
    const s = A.datos.solicitud.find((z) => z.folio === folio);
    await A.va(pg, 'entrar.html'); await A.sesion(pg, s.solicitante_id);
    const t = await enAcuse(pg, folio);
    const enviados = A.datos.documento.filter((d) => d.solicitud_id === s.id && Date.parse(d.cargado_en) <= Date.parse(s.enviada_en));
    const renglones = await pg.$$eval('main table tbody tr, .doc-hoja table tbody tr', (l) => new Set(l).size);
    bien(enviados.length > 0 && !/Factura|Comprobante de recepción|Fotografía de la credencial/i.test(t.split(/Documentos enviados/i)[1] || 'Factura'), `${folio}: el acuse no lista la factura, la fotografía de la credencial ni el comprobante de recepción (${renglones} renglones)`);
  }
});

// ── E3-01: el doble clic en «Enviar mis respuestas» deja la ventana abierta y el examen sin enviar, en siete tamaños ──
for (const [ancho, alto] of [[1280, 900], [1440, 900], [390, 844], [1366, 768], [1280, 720], [1024, 768], [1920, 1080]]) {
  casos.push({ nombre: `examen doble clic ${ancho}×${alto}`, ancho, alto, corre: async (x, bien) => {
    const { pg } = x;
    await A.va(pg, 'aplicar.html?folio=APD-G-2026-003&perfil=instructor');
    const li = pg.locator('[data-filas] li').filter({ has: pg.locator('[data-accion="presente"]') }).first();
    const ins = await li.getAttribute('data-ins'); await li.locator('[data-accion="presente"]').click();
    const codigo = A.limpia(await pg.textContent(`li[data-ins="${ins}"] .examen-codigo`));
    await A.empieza(pg, codigo);
    for (let i = 0; i < 60 && !(await pg.isVisible('[data-vista="revision"]')); i++) { await pg.click('[data-siguiente]'); await pg.waitForTimeout(60); }
    const boton = pg.locator('[data-enviar]');
    const donde = async () => { await boton.scrollIntoViewIfNeeded(); await pg.waitForTimeout(200); const r = await boton.boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
    const abierta = () => pg.evaluate(() => Boolean(document.querySelector('dialog.dialogo-confirma[open]')) && document.querySelector('[data-vista="resultado"]').hidden);
    await pg.mouse.dblclick(...await donde(), { delay: 40 }); await pg.waitForTimeout(700);
    bien(await abierta(), 'el doble clic deja la ventana abierta y el examen sin enviar');
    if (!(await abierta())) return;
    await pg.click('.dialogo-confirma [data-r="no"]'); await pg.waitForSelector('.dialogo-confirma', { state: 'detached' });
    const [cx, cy] = await donde(); await pg.mouse.click(cx, cy); await pg.waitForTimeout(180); await pg.mouse.click(cx, cy); await pg.waitForTimeout(700);
    bien(await abierta(), 'dos clics seguidos tampoco lo envían');
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
    await boton.focus(); await pg.keyboard.press('Enter'); await pg.waitForTimeout(600);
    await pg.focus('.dialogo-confirma [data-r="si"]'); await pg.keyboard.press('Enter');
    bien(await pg.waitForSelector('[data-vista="resultado"]:not([hidden])').then(() => true, () => false), 'leída la ventana, «Sí, enviar mis respuestas» lo envía, también con el teclado');
  } });
}

// ── Corre de cuatro en cuatro ──
let total = 0; let mal = 0;
const fila = casos.filter((c) => !SOLO.length || SOLO.some((s) => c.nombre.includes(s)));
if (!fila.length) { console.log('MAL  ningún recorrido coincide con SOLO'); process.exit(1); }
const inicio = Date.now();
await Promise.all(Array.from({ length: Number(process.env.A_LA_VEZ || 4) }, async () => {
  for (let c = fila.shift(); c; c = fila.shift()) {
    const x = await A.abre(c.ancho, c.alto); const t = Date.now(); const dice = [];
    const bien = (b, texto) => { total++; if (!b) mal++; dice.push(`${b ? 'bien' : 'MAL '} ${c.nombre} · ${texto}`); };
    try { await c.corre(x, bien); bien(!x.errores.length, `sin errores en la consola${x.errores.length ? ': ' + x.errores.slice(0, 3).join(' | ') : ''}`); }
    catch (e) { bien(false, `se detuvo en ${x.pg.url().replace(/^.*\//, '')}: ${e.message.split('\n').slice(0, 3).join(' ').slice(0, 300)}`); }
    await x.cierra();
    console.log(dice.join('\n') + `\n     (${Math.round((Date.now() - t) / 1000)} s)`);
  }
}));
console.log(`\nprobar-tramites: ${total - mal} de ${total} comprobaciones bien, ${mal} mal, en ${Math.round((Date.now() - inicio) / 1000)} s`);
process.exit(mal ? 1 : 0);
