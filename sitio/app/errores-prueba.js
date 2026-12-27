/* =========================================================
   errores-prueba.js · Simula los casos de las páginas de error (sólo en la versión de prueba; se quita al pasar al SIA)

   Con ?error=<caso> en la dirección, que pone el menú de pruebas. Donde se puede, provoca la falla (la petición de los datos
   contesta con error, no llega o tarda; la sesión queda por vencer; se va el internet) para que salga lo mismo que saldría
   en el uso. Sólo se muestran, sin provocarse: «archivo» y «otra», porque en la prueba nada se sube y nadie más revisa;
   «navegador»; y las dos páginas que pone el servidor (404.html y mantenimiento.html), que se ven dentro de la pantalla para
   no perder el menú. Al abrir se quita de la dirección: «Intentar de nuevo» abre la pantalla ya sin la falla.
   Va entre sistema.config.js y sistema.js: así puede callar los avisos de carga del menú, que lee los datos aparte.
   ========================================================= */
(function (global) {
  'use strict';
  const url = new URL(global.location.href);
  const caso = url.searchParams.get('error');
  if (!caso) return;
  url.searchParams.delete('error');
  global.history.replaceState(null, '', url);
  const lee = APD.cargar;
  const main = () => document.getElementById('contenido');
  /* La página recibe la falla; el menú de pruebas, los datos. Lo que avisa la lectura del menú no llega a sistema.js */
  let calla = true;
  document.addEventListener('sistema:carga', (e) => { if (calla && !e.detail.simulada) e.stopImmediatePropagation(); });
  const avisa = (estado, error) => document.dispatchEvent(new CustomEvent('sistema:carga', { detail: { estado, error, simulada: true } }));
  const cargaFalsa = (hace) => {
    global.APD_PRUEBA_DATOS = lee;
    let una = null; // una sola vez, como la petición de verdad
    APD.cargar = () => una || (una = hace());
  };
  const cargaFalla = (error) => cargaFalsa(() => { avisa('pide'); return new Promise((_, no) => setTimeout(() => { avisa('falla', error); no(error); }, 300)); });
  const alListo = (hace) => { calla = false; document.addEventListener('DOMContentLoaded', () => lee().then(() => setTimeout(hace, 400))); };
  // La sesión de esta pantalla se usó por última vez hace «min» minutos
  const usadaHace = (min) => alListo(() => {
    const clave = document.querySelector('[data-sesion-personal]') ? 'apd.uso.personal' : 'apd.uso';
    const t = Date.now() - min * 60000 + 1000;
    try { global.localStorage.setItem(clave, JSON.stringify({ usada: t, desde: t })); } catch (e) { /* sin almacenamiento: no se ve el caso */ }
  });
  const algoAMedias = () => { const c = document.querySelector('main form input[type="radio"], main form input[type="text"], main form textarea'); if (c) { if (c.type === 'radio') c.checked = true; else c.value = c.value || 'Prueba'; c.dispatchEvent(new Event('sistema:toca')); } };
  const formulario = () => document.querySelector('main form:not([hidden])') || document.querySelector('main form');
  const hora = (min) => new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(Date.now() + min * 60000));
  const SIMULA = {
    falla: () => cargaFalla(Object.assign(new Error('simulada'), { respuesta: 500 })),
    internet: () => cargaFalla(new TypeError('simulada')),
    tarda: () => cargaFalsa(() => { avisa('pide'); return new Promise((ok) => setTimeout(ok, 20000)).then(lee).then((d) => { avisa('lista'); return d; }); }),
    // La consulta falla cuando la página ya abrió; el menú ya leyó los datos
    verificar: () => alListo(() => { APD.cargar = () => Promise.reject(new Error('simulada')); }),
    navegador: () => { calla = false; document.addEventListener('DOMContentLoaded', () => global.dispatchEvent(new Event('sistema:navegador-viejo'))); },
    'sesion-aviso': () => usadaHace(58),
    'sesion-fin': () => { usadaHace(60); alListo(algoAMedias); },
    'sin-red': () => alListo(() => global.dispatchEvent(new Event('offline'))),
    'con-red': () => alListo(() => { global.dispatchEvent(new Event('offline')); setTimeout(() => global.dispatchEvent(new Event('online')), 4000); }),
    // Empieza en 40 minutos y dura una hora, con el reloj de la Ciudad de México
    'mantenimiento-aviso': () => {
      calla = false;
      const deVerdad = global.SISTEMA_CONFIG.mantenimiento;
      global.SISTEMA_CONFIG.mantenimiento = () => deVerdad().then(({ hoy }) => ({ hoy, valor: `${hoy} ${hora(100) > hora(40) ? `${hora(40)}-${hora(100)}` : `${hora(0)}-23:59`}`, prueba: true }));
    },
    version: () => {
      const pide = global.fetch.bind(global);
      global.fetch = (que, op) => (que === 'VERSION' ? Promise.resolve(new Response('0.999')) : pide(que, op));
      alListo(() => global.dispatchEvent(new Event('sistema:pregunta-version')));
    },
    // El aviso sale junto al botón de enviar, en el último paso: aquí se trae al paso que está a la vista
    reviso: () => alListo(() => {
      const f = formulario();
      f.prepend(f.querySelector('[data-estado-envio]'));
      global.SISTEMA.revisaSiLlego(new Error('plazo'), f, { que: 'tu solicitud', comprueba: () => new Promise((ok) => setTimeout(() => ok(false), 3000)), llego() {} });
      f.querySelector('[data-estado-envio]').scrollIntoView({ block: 'center' });
    }),
    archivo: () => alListo(() => global.SISTEMA.noTerminoDeSubir(formulario(), { documento: 'Tu comprobante de estudios', van: 3 * 1048576, de: 5 * 1048576, continua() {} })),
    otra: () => alListo(() => global.SISTEMA.yaLaAtendio({ titulo: 'Zutano de Tal ya revisó esta solicitud', texto: 'La validó a las 10:42. Lo que marcó aquí no se guardó.',
      hacer: [['Ver la solicitud', 'ventanilla.html'], ['Volver a pendientes', 'revision.html']] }))
  };
  const fija = caso.match(/^fija-(404|mantenimiento)\.html$/);
  if (fija) {
    calla = false;
    document.addEventListener('DOMContentLoaded', () => {
      const marco = document.createElement('iframe');
      marco.src = `${fija[1]}.html`;
      marco.title = 'La página como la pone el servidor';
      marco.className = 'prueba-marco';
      const caja = document.createElement('section');
      caja.className = 'sis';
      const nota = document.createElement('p');
      nota.className = 'texto-gris';
      nota.textContent = fija[1] === '404' ? 'Así sale cuando la dirección no existe:' : 'Así sale cuando el sistema está apagado:';
      caja.append(nota, marco);
      main().dataset.sistema = 'fija';
      main().prepend(caja);
    });
  } else if (Object.prototype.hasOwnProperty.call(SIMULA, caso)) SIMULA[caso]();
}(window));
