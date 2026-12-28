/* =========================================================
   errores-prueba.js · Simula los casos de las páginas de error (sólo en la versión de prueba; se quita al pasar al SIA)

   Con ?error=<caso> en la dirección, que pone el menú de pruebas. Donde se puede, provoca la falla (la petición de los datos
   contesta con error, no llega o tarda; la sesión queda por vencer; se va el internet) para que salga lo mismo que saldría
   en el uso. Sólo se muestran, sin provocarse: «archivo» y «otra», porque en la prueba nada se sube y nadie más revisa;
   «navegador»; y las dos páginas que pone el servidor (404.html y mantenimiento.html), que se ven dentro de la pantalla para
   no perder el menú. Al abrir se quita de la dirección: «Intentar de nuevo» abre la pantalla ya sin la falla.
   ========================================================= */
(function (global) {
  'use strict';
  const url = new URL(global.location.href);
  const caso = url.searchParams.get('error');
  if (!caso) return;
  url.searchParams.delete('error');
  global.history.replaceState(null, '', url);
  const main = () => document.getElementById('contenido');
  const espera = (ms) => new Promise((ya) => setTimeout(ya, ms));
  const alListo = (hace) => document.addEventListener('DOMContentLoaded', () => APD.cargarAparte().then(() => setTimeout(hace, 400)));
  // La falla la recibe la página; el menú de pruebas lee los datos aparte
  const cargaFalla = (marca) => { global.APD_PRUEBA_CARGA = () => espera(300).then(() => { throw Object.assign(new Error('simulada'), marca); }); };
  // La sesión se usó por última vez hace «min» minutos
  const usadaHace = (min) => {
    const clave = document.querySelector('[data-sesion-personal]') ? 'apd.uso.personal' : 'apd.uso';
    const t = Date.now() - min * 60000 + 1000;
    try { global.localStorage.setItem(clave, JSON.stringify({ usada: t, desde: t })); } catch (e) { /* sin almacenamiento: no se ve el caso */ }
    global.APD_SESION.pregunta();
  };
  const alAbrirSesion = (hace) => alListo(() => global.APD_SESION && global.APD_SESION.lista.then(hace));
  function algoAMedias() {
    const c = [...main().querySelectorAll('form input[type="radio"], form input[type="text"], form textarea')].find((x) => x.offsetParent && !x.disabled);
    if (!c) return;
    c.focus();
    if (c.type === 'radio') c.checked = true; else c.value = c.value || 'Prueba';
    c.dispatchEvent(new Event('input', { bubbles: true }));
  }
  const formulario = () => document.querySelector('main form:not([hidden])') || document.querySelector('main form');
  const hora = (min) => new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(Date.now() + min * 60000));
  const hoy = () => new Date().toLocaleString('sv-SE', { timeZone: 'America/Mexico_City' }).slice(0, 10);
  const A = () => global.APD_AVISOS;
  const SIMULA = {
    falla: () => cargaFalla({ respuesta: 500 }),
    internet: () => cargaFalla({ sinRespuesta: true }),
    tarda: () => { global.APD_PRUEBA_CARGA = (trae) => espera(20000).then(trae); },
    // La consulta falla una vez, cuando la página ya abrió
    verificar: () => alListo(() => { const lee = APD.cargar; APD.cargar = () => { APD.cargar = lee; return Promise.reject(new Error('simulada')); }; }),
    navegador: () => document.addEventListener('DOMContentLoaded', () => global.ARRANQUE_VIEJO()),
    'sesion-aviso': () => alAbrirSesion(() => usadaHace(58)),
    'sesion-fin': () => alAbrirSesion(() => { algoAMedias(); usadaHace(60); }),
    'sin-red': () => alListo(() => global.dispatchEvent(new Event('offline'))),
    'con-red': () => alListo(() => { global.dispatchEvent(new Event('offline')); setTimeout(() => global.dispatchEvent(new Event('online')), 4000); }),
    // Empieza en 40 minutos y dura una hora, con el reloj de la Ciudad de México; el simulado no se recuerda
    'mantenimiento-aviso': () => alListo(() => {
      A().programaMantenimiento(`${hoy()} ${hora(100) > hora(40) ? `${hora(40)}-${hora(100)}` : `${hora(0)}-23:59`}`);
      try { global.localStorage.removeItem('apd.mantenimiento'); } catch (e) { /* sin almacenamiento */ }
    }),
    version: () => {
      const pide = global.fetch.bind(global);
      global.fetch = (que, op) => (que === 'VERSION' ? Promise.resolve(new Response('0.999')) : pide(que, op));
      alListo(() => A().revisaVersion(true));
    },
    // El aviso sale junto al botón de enviar, en el último paso: aquí se trae al paso que está a la vista
    reviso: () => alListo(() => {
      const f = formulario();
      f.prepend(f.querySelector('[data-estado-envio]'));
      A().revisaSiLlego(new Error('plazo'), f, { que: 'tu solicitud', donde: '«Mis trámites»', comprueba: () => espera(3000).then(() => false), llego() {} });
      f.querySelector('[data-estado-envio]').scrollIntoView({ block: 'center' });
    }),
    archivo: () => alListo(() => A().noTerminoDeSubir(formulario(), { documento: 'Tu comprobante de estudios', van: 3 * 1048576, de: 5 * 1048576, continua() {} })),
    otra: () => alListo(() => A().yaLoAtendio({ titulo: 'Zutano de Tal ya revisó esta solicitud', texto: 'La validó a las 10:42. Lo que marcó aquí no se guardó.',
      hacer: [['Ver la solicitud', 'ventanilla.html'], ['Volver a pendientes', 'revision.html']] }))
  };
  const fija = caso.match(/^fija-(404|mantenimiento)\.html$/);
  if (fija) {
    document.addEventListener('DOMContentLoaded', () => {
      const marco = APD.el('iframe', { src: `${fija[1]}.html`, title: 'La página como la pone el servidor', class: 'prueba-marco' });
      const caja = APD.el('section', { class: 'sis' }, [APD.el('p', { class: 'texto-gris', texto: fija[1] === '404' ? 'Así sale cuando la dirección no existe:' : 'Así sale cuando el sistema está apagado:' }), marco]);
      // Encima de todo: los datos de la pantalla siguen llegando debajo
      APD.cargar().catch(() => {}).then(() => { main().dataset.sistema = 'fija'; main().prepend(caja); });
    });
  } else if (Object.prototype.hasOwnProperty.call(SIMULA, caso)) SIMULA[caso]();
}(window));
