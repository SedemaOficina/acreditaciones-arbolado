// MAQUETA (20/12/2026) · Auditoría C8, bloques C8-A a C8-D, con las decisiones D1-D4 de Liber del 20/12/2026.
// No cambia el sitio: abre las pantallas reales de la versión de prueba y les agrega, en el navegador, lo que se propone
// (botones, avisos y diálogos con las clases reales del estándar). Los botones no hacen nada.
// Uso (desde la raíz del repositorio):  bash herramientas/con-servidor.sh node maquetas/excepciones-c8/capturas.mjs <carpeta>
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const B = 'http://localhost:8765/';
const salida = process.argv[2] || 'verificacion/excepciones-c8';
mkdirSync(salida, { recursive: true });
const nav = await chromium.launch();

const PERSONA = {
  carla: '7f370f11-a19e-4552-af86-dd97e341c2ad', // APD-S-2026-00051, cita asignada (17/12)
  luis: 'f6e48496-1699-4b15-af4a-e4270249e05f', // APD-S-2026-00014, en revisión documental (no ha pagado)
  ana: '5cf5570b-4856-44e0-a28f-a688405c3564', // APD-S-2026-00049, rechazada el 02/12
  fabian: '15839f19-7331-4b9f-a6e3-4d635a887ac1' // APD-S-2026-00054, cerrada por dos inasistencias el 01/12
};

const MARCA = 'outline:3px dashed #B28E5C;outline-offset:6px;border-radius:6px';

async function escena(nombre, url, { persona, ancho = 1366, alto = 900, hacer, recorte = false } = {}) {
  const movil = ancho < 600;
  const c = await nav.newContext({ timezoneId: 'America/Mexico_City', locale: 'es-MX', viewport: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil, reducedMotion: 'reduce' });
  const p = await c.newPage();
  const err = [];
  p.on('pageerror', (e) => err.push(String(e)));
  await p.goto(B + 'index.html');
  await p.evaluate((id) => (id ? localStorage.setItem('apd.sesion', JSON.stringify({ id })) : localStorage.removeItem('apd.sesion')), persona || null);
  await p.goto(B + url);
  await p.waitForTimeout(1200);
  await p.evaluate(() => {
    for (const h of ['formkit/modulos/opciones/opciones.css?v=1.9.1', 'formkit/modulos/modal/modal.css?v=1.9.1']) {
      if (!document.querySelector(`link[href^="${h.split('?')[0]}"]`)) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = h; document.head.append(l); }
    }
    const a = document.createElement('div');
    a.textContent = 'MAQUETA · lo marcado con borde dorado es lo nuevo · los botones no hacen nada';
    a.style.cssText = 'background:#9D2148;color:#fff;font:600 14px/1.4 Roboto,sans-serif;padding:6px 12px;text-align:center';
    document.body.prepend(a);
  });
  if (hacer) await p.evaluate(hacer, MARCA);
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${salida}/${nombre}.png`, fullPage: !recorte });
  if (err.length) console.log(nombre, err.slice(0, 2));
  console.log('ok', nombre);
  await c.close();
}

// Ayudante que corre en la página: un diálogo de confirmación como el de «Cancelar acreditación» (acreditacion.html)
const DIALOGO = `
  window.mqDialogo = ({ titulo, consecuencias, irreversible, campos, si, no, tono, escribe, escrito }) => {
    const d = document.createElement('dialog');
    d.className = 'dialogo dialogo-confirma';
    d.innerHTML = '<form><h2 class="titulo-bloque dialogo-titulo"></h2><p class="dialogo-consecuencias-titulo">Qué pasará:</p><ul class="dialogo-consecuencias"></ul>' +
      (irreversible ? '<p class="dialogo-irreversible">' + irreversible + '</p>' : '') + '<div data-campos></div>' +
      '<div class="acciones dialogo-acciones"><button type="button" class="btn btn-secundario"></button><button type="button" class="btn btn-peligro"></button></div></form>';
    d.querySelector('h2').textContent = titulo;
    for (const t of consecuencias) { const li = document.createElement('li'); li.textContent = t; d.querySelector('ul').append(li); }
    d.querySelector('[data-campos]').innerHTML = campos || '';
    const [b1, b2] = d.querySelectorAll('.dialogo-acciones .btn'); b1.textContent = no; b2.textContent = si; if (tono) b2.className = 'btn ' + tono;
    if (escribe) {
      const c = document.createElement('div');
      c.className = 'campo'; c.style.cssText = 'outline:3px dashed #B28E5C;outline-offset:6px;border-radius:6px;padding:8px';
      c.innerHTML = (window.mqTu ? '<label class="etiqueta" for="mq-conf">Para confirmar, escribe <strong>' : '<label class="etiqueta" for="mq-conf">Para confirmar, escriba <strong>') + escribe + '</strong></label><p class="ayuda">El botón se activa cuando la palabra coincide.</p><input class="control" id="mq-conf" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false">';
      d.querySelector('[data-campos]').append(c);
      const inp = c.querySelector('input'); inp.value = escrito || '';
      const listo = (inp.value || '').trim().toUpperCase() === escribe;
      if (!listo) { b2.setAttribute('aria-disabled', 'true'); b2.style.opacity = '.45'; b2.style.cursor = 'not-allowed'; }
    }
    document.querySelector('main').append(d); d.showModal();
  };
  window.mqFicha = (texto) => [...document.querySelectorAll('article.ficha')].find((f) => f.textContent.includes(texto)) || document.querySelector('article.ficha');
`;
const conDialogo = (fn) => new Function('MARCA', DIALOGO + '(' + fn.toString() + ')(MARCA);');

const motivoPersona = `
  <fieldset class="grupo"><legend class="etiqueta">¿Por qué la cancelas?</legend>
    <div class="opciones-lista">
      <label class="opcion-fila"><input class="opcion-fila-input" type="radio" name="m" checked><span><span class="opcion-nombre">Ya no la necesito</span></span></label>
      <label class="opcion-fila"><input class="opcion-fila-input" type="radio" name="m"><span><span class="opcion-nombre">Me equivoqué de curso</span><span class="opcion-desc">Después puedes iniciar la del curso correcto.</span></span></label>
      <label class="opcion-fila"><input class="opcion-fila-input" type="radio" name="m"><span><span class="opcion-nombre">Otro motivo</span></span></label>
    </div></fieldset>`;
const causaPersonal = (pagada) => `
  <fieldset class="grupo"><legend class="etiqueta">Causa</legend>
    <div class="opciones-lista">
      <label class="opcion-fila"><input class="opcion-fila-input" type="radio" name="c" checked><span><span class="opcion-nombre">La persona lo pidió</span><span class="opcion-desc">En su cita, en el Vivero o por soporte.</span></span></label>
      <label class="opcion-fila"><input class="opcion-fila-input" type="radio" name="c"><span><span class="opcion-nombre">Documento falso o alterado</span><span class="opcion-desc">Lineamientos, art. 31. Se avisa a la Dirección.</span></span></label>
      <label class="opcion-fila"><input class="opcion-fila-input" type="radio" name="c"><span><span class="opcion-nombre">Otra causa</span></span></label>
    </div></fieldset>
  <div class="campo"><label class="etiqueta" for="mq-m">Motivo</label><p class="ayuda">Al menos 10 caracteres. La persona lo lee en «Mis trámites».</p><textarea class="control" id="mq-m" rows="3"></textarea></div>
  ${pagada ? '<div class="aviso aviso-advertencia"><div class="aviso-texto"><strong class="aviso-titulo">Ya pagó</strong><p>El pago queda con esta solicitud: no se devuelve ni se usa en otra. [Pendiente: devoluciones, lineamientos art. 53, con Finanzas.]</p></div></div>' : ''}`;

// ═════════ C8-A · Cancelar la solicitud ═════════
const botonPersona = (MARCA) => {
  const f = window.mqFicha('solicitud nueva');
  const p = document.createElement('p');
  p.style.cssText = MARCA + ';padding:8px;margin-top:16px';
  p.innerHTML = '<button type="button" class="btn btn-peligro-contorno">Cancelar esta solicitud</button>';
  f.append(p);
  p.scrollIntoView({ block: 'center' });
};
await escena('A1-persona-boton-cancelar-escritorio', 'tramites.html', { persona: PERSONA.luis, hacer: conDialogo(botonPersona) });
const confirmaPersonaCon = (ESCRITO) => new Function('MARCA', DIALOGO + `window.mqDialogo({ titulo: '¿Cancelar tu solicitud APD-S-2026-00014?', no: 'No, conservarla', si: 'Sí, cancelar mi solicitud', consecuencias: ['Tu trámite termina y la Secretaría deja de revisarlo.', 'Puedes iniciar una solicitud nueva cuando quieras.'], irreversible: 'No se puede deshacer.', campos: ${JSON.stringify(motivoPersona)}, escribe: 'CANCELAR', escrito: ${JSON.stringify(ESCRITO)} });`.replace('window.mqDialogo', 'window.mqTu = true; window.mqDialogo'));
await escena('A2-persona-confirma-cancelar-escritorio', 'tramites.html', { persona: PERSONA.luis, recorte: true, hacer: confirmaPersonaCon('') });
await escena('A2b-persona-confirma-escrito-escritorio', 'tramites.html', { persona: PERSONA.luis, recorte: true, hacer: confirmaPersonaCon('CANCELAR') });
await escena('A3-persona-confirma-cancelar-telefono', 'tramites.html', { persona: PERSONA.luis, ancho: 390, alto: 844, recorte: true, hacer: confirmaPersonaCon('') });
// Ya con cita (pagará en ella): en línea ya no; se pide en la cita o por soporte (D1: la persona hasta pagar)
await escena('A4-persona-con-cita-sin-boton-escritorio', 'tramites.html', { persona: PERSONA.carla, hacer: conDialogo((MARCA) => {
  const f = window.mqFicha('solicitud nueva');
  const p = document.createElement('p');
  p.style.cssText = MARCA + ';padding:8px;margin-top:16px;color:#55585A';
  p.textContent = 'Hasta antes de pagar puedes cancelarla aquí. Ya pagaste o pagarás en tu cita: si quieres cancelarla, pídelo en tu cita o por soporte.';
  p.prepend(Object.assign(document.createElement('button'), { type: 'button', className: 'btn btn-peligro-contorno', textContent: 'Cancelar esta solicitud', style: 'display:block;margin-bottom:8px' }));
  f.append(p); p.scrollIntoView({ block: 'center' });
}) });
// Personal (consulta de trámites)
const accionesPersonal = (botones) => new Function('MARCA', DIALOGO + `
  const f = window.mqFicha('solicitud');
  const d = document.createElement('div');
  d.className = 'acciones'; d.style.cssText = MARCA + ';padding:8px;margin-top:16px;display:flex;flex-wrap:wrap;gap:12px';
  d.innerHTML = ${JSON.stringify(botones)};
  f.append(d); d.scrollIntoView({ block: 'center' });`);
await escena('A5-personal-acciones-escritorio', 'ventanilla.html?persona=' + PERSONA.carla, { hacer: accionesPersonal(
  '<button type="button" class="btn btn-secundario">Reprogramar la cita</button><button type="button" class="btn btn-peligro-contorno">Cancelar la solicitud</button>') });
await escena('A6-personal-confirma-cancelar-escritorio', 'ventanilla.html?persona=' + PERSONA.carla, { recorte: true, hacer: new Function('MARCA', DIALOGO + `window.mqDialogo({ titulo: '¿Cancelar la solicitud APD-S-2026-00051 de CARLA MODELO EJEMPLO?', no: 'Volver sin cambios', si: 'Sí, cancelar la solicitud', consecuencias: ['El trámite termina y se cierra su cita del jueves 17 de diciembre de 2026 a las 10:00.', 'La persona recibe un correo con el motivo y puede iniciar una solicitud nueva.'], irreversible: 'Se puede reabrir dentro de los 10 días hábiles siguientes, por la Dirección o la administración.', campos: ${JSON.stringify(causaPersonal(true))}, escribe: 'CANCELAR' });`) });

// ═════════ C8-B · Reprogramar la cita (personal, una vez) ═════════
const reprograma = `
  <div class="campo"><label class="etiqueta" for="mq-f">Fecha nueva</label><p class="ayuda">De lunes a viernes, dentro de los 20 días hábiles siguientes (del 10/12/2026 al 08/01/2027).</p><input class="control" id="mq-f" type="text" inputmode="numeric" value="21/12/2026"></div>
  <div class="campo"><label class="etiqueta" for="mq-h">Hora</label><p class="ayuda">De 9:30 a 14:30. Los horarios llenos no aparecen.</p><select class="control" id="mq-h"><option>11:00 · 1 lugar libre</option></select></div>
  <div class="campo"><label class="etiqueta" for="mq-r">Motivo</label><p class="ayuda">Por ejemplo: «Avisó por teléfono que ese día tiene trabajo».</p><textarea class="control" id="mq-r" rows="2"></textarea></div>`;
await escena('B1-personal-reprogramar-escritorio', 'ventanilla.html?persona=' + PERSONA.carla, { recorte: true, hacer: new Function('MARCA', DIALOGO + `window.mqDialogo({ titulo: '¿Reprogramar la cita de CARLA MODELO EJEMPLO?', no: 'Volver sin cambios', si: 'Reprogramar la cita', tono: 'btn-primario', consecuencias: ['Su cita del jueves 17 de diciembre de 2026 a las 10:00 se libera y no cuenta como inasistencia.', 'Recibe un correo con la fecha nueva.', 'Sólo se reprograma una vez por solicitud. Si no se presenta a la nueva, cuenta como inasistencia.'], campos: ${JSON.stringify(reprograma)} });`) });
await escena('B2-personal-reprogramar-telefono', 'ventanilla.html?persona=' + PERSONA.carla, { ancho: 390, alto: 844, recorte: true, hacer: new Function('MARCA', DIALOGO + `window.mqDialogo({ titulo: '¿Reprogramar la cita de CARLA MODELO EJEMPLO?', no: 'Volver sin cambios', si: 'Reprogramar la cita', tono: 'btn-primario', consecuencias: ['Su cita del jueves 17 de diciembre de 2026 a las 10:00 se libera y no cuenta como inasistencia.', 'Recibe un correo con la fecha nueva.', 'Sólo se reprograma una vez por solicitud. Si no se presenta a la nueva, cuenta como inasistencia.'], campos: ${JSON.stringify(reprograma)} });`) });
await escena('B3-personal-ya-reprogramada-escritorio', 'ventanilla.html?persona=' + PERSONA.carla, { hacer: accionesPersonal(
  '<p style="margin:0;color:#55585A">La cita ya se reprogramó una vez (el 08/12/2026: «Avisó que ese día tiene trabajo»). Si no se presenta, registre la inasistencia en su cita.</p><button type="button" class="btn btn-peligro-contorno">Cancelar la solicitud</button>') });

// ═════════ C8-C · Reabrir con motivo (Dirección y administración, 10 días hábiles) ═════════
const reabrir = (consecuencias) => new Function('MARCA', DIALOGO + `window.mqDialogo({ titulo: '¿Reabrir la solicitud?', no: 'Volver sin cambios', si: 'Reabrir la solicitud', tono: 'btn-primario', consecuencias: ${JSON.stringify(consecuencias)}, campos: '<div class="campo"><label class="etiqueta" for="mq-x">Motivo</label><p class="ayuda">Qué error se corrige. Queda en el registro de correcciones con su nombre y la fecha.</p><textarea class="control" id="mq-x" rows="3"></textarea></div>' });`);
await escena('C1-directivo-reabrir-boton-escritorio', 'ventanilla.html?perfil=directivo&persona=' + PERSONA.ana, { hacer: accionesPersonal(
  '<button type="button" class="btn btn-secundario">Reabrir la solicitud</button><p style="margin:0;color:#55585A;align-self:center">Sólo si se rechazó por error. Hasta el miércoles 16 de diciembre de 2026.</p>') });
await escena('C2-directivo-reabrir-rechazo-escritorio', 'ventanilla.html?perfil=directivo&persona=' + PERSONA.ana, { recorte: true, hacer: reabrir(
  ['Regresa a «En revisión documental» y la revisa otra persona del personal.', 'Su rechazo del 02/12/2026 queda en el historial, junto con este motivo.', 'La persona recibe un correo.']) });
await escena('C3-directivo-reabrir-inasistencia-escritorio', 'ventanilla.html?perfil=directivo&persona=' + PERSONA.fabian, { recorte: true, hacer: reabrir(
  ['Se anula la segunda inasistencia (registrada por error) y la solicitud regresa a «Cita asignada».', 'Hay que darle una cita nueva.', 'La persona recibe un correo.']) });
await escena('C4-directivo-reabrir-telefono', 'ventanilla.html?perfil=directivo&persona=' + PERSONA.ana, { ancho: 390, alto: 844, recorte: true, hacer: reabrir(
  ['Regresa a «En revisión documental» y la revisa otra persona del personal.', 'Su rechazo del 02/12/2026 queda en el historial, junto con este motivo.', 'La persona recibe un correo.']) });

// ═════════ C8-D · «No es la persona» concluye la solicitud; la Dirección desbloquea ═════════
await escena('D1-cotejo-no-es-la-persona-escritorio', 'cotejo.html?folio=APD-S-2026-00051', { recorte: true, hacer: new Function('MARCA', DIALOGO + `window.mqDialogo({ titulo: '¿No atender a CARLA MODELO EJEMPLO?', no: 'Volver sin cambios', si: 'Sí, no atender y bloquear la cuenta', consecuencias: ['La solicitud APD-S-2026-00051 se concluye sin acreditación (lineamientos, art. 36).', 'La cuenta queda bloqueada: la persona no podrá entrar hasta que la Dirección lo aclare.', 'Se avisa a la Dirección con su nota.'], escribe: 'BLOQUEAR' });`) });
await escena('D2-directivo-desbloquear-escritorio', 'ventanilla.html?perfil=directivo&persona=' + PERSONA.carla, { hacer: new Function('MARCA', DIALOGO + `
  const dl = document.querySelector('main section.tarjeta + section, main dl.datos')?.closest('section') || document.querySelector('main');
  const est = [...document.querySelectorAll('span.estado')].find((s) => s.textContent.includes('Cuenta'));
  if (est) { est.className = 'estado estado-rechazo'; est.textContent = 'Cuenta bloqueada · identidad'; }
  const d = document.createElement('div');
  d.style.cssText = MARCA + ';padding:12px;margin-block:16px';
  d.innerHTML = '<div class="aviso aviso-advertencia"><div class="aviso-texto"><strong class="aviso-titulo">Cuenta bloqueada desde el 17/12/2026</strong><p>En su cita de cotejo documental se registró que no era la persona de la fotografía ni de la identificación. Su solicitud APD-S-2026-00051 se concluyó.</p></div></div><p style="margin-top:12px"><button type="button" class="btn btn-secundario">Desbloquear la cuenta</button></p>';
  (est ? est.closest('section, .tarjeta') : document.querySelector('main')).querySelector('dl.datos').after(d);
  const enCurso = [...document.querySelectorAll('h3.titulo-bloque')].find((h) => h.textContent.includes('Solicitudes en curso'));
  if (enCurso) { const sec = enCurso.closest('section') || enCurso.parentElement; const nota = document.createElement('p'); nota.style.cssText = MARCA + ';padding:8px'; nota.textContent = 'Solicitud APD-S-2026-00051 · Concluida: no era la persona en su cita de cotejo documental (17/12/2026).'; sec.replaceWith(Object.assign(document.createElement('section'), { className: 'seccion' })); document.querySelector('.seccion').append(Object.assign(document.createElement('h3'), { className: 'titulo-bloque', textContent: 'Solicitudes concluidas' }), nota); }
  d.scrollIntoView({ block: 'center' });`) });
await escena('D3-directivo-confirma-desbloqueo-escritorio', 'ventanilla.html?perfil=directivo&persona=' + PERSONA.carla, { recorte: true, hacer: new Function('MARCA', DIALOGO + `window.mqDialogo({ titulo: '¿Desbloquear la cuenta de CARLA MODELO EJEMPLO?', no: 'Volver sin cambios', si: 'Desbloquear la cuenta', tono: 'btn-primario', consecuencias: ['La persona puede volver a entrar.', 'Su solicitud concluida no se reabre: si el bloqueo fue un error, use «Reabrir la solicitud».'], campos: '<div class="campo"><label class="etiqueta" for="mq-d">Cómo se aclaró</label><p class="ayuda">Por ejemplo, el oficio o la comparecencia. Queda en la bitácora con su nombre.</p><textarea class="control" id="mq-d" rows="3"></textarea></div>' });`) });

await nav.close();
