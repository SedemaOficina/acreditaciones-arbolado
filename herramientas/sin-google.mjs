// EL MAPA DE GOOGLE EN LAS PRUEBAS (decisión de Liber del 23/10/2026, P68). «Mis trámites» lleva un mapa de Google
// dentro de la página (un marco de maps.google.com). En las pruebas no se llama a Google: aquí la red está cerrada (la
// petición fallaría) y en la verificación de GitHub el mapa real tardaría, cambiaría las capturas y escribiría en la
// consola. Cada contexto del navegador contesta las peticiones a Google con una página mínima, la misma siempre.
//
// Uso: import { navegadorSinGoogle } from './sin-google.mjs';  navegadorSinGoogle(await chromium.launch(…));
//   desde ahí, navegador.newContext() y navegador.newPage() ya traen la página mínima en lugar de Google.

export const GOOGLE = /^https:\/\/(?:www|maps)\.google\.com\//;
// La página mínima: sin scripts ni recursos externos; dice que es de prueba para que no se confunda en una captura
export const PAGINA_MAPA = '<!DOCTYPE html><html lang="es-MX"><head><meta charset="utf-8"><title>Mapa de prueba</title></head>'
  + '<body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#e8edef;color:#55585a;font:16px/1.4 sans-serif;text-align:center">'
  + '<p data-mapa-prueba>Mapa de Google<br>(en las pruebas, una página mínima)</p></body></html>';

export const GOOGLE_BLOQUEO = ['https://maps.google.com/*', 'https://www.google.com/*'];

export async function sinGoogle(contexto) {
  await contexto.route(GOOGLE, (r) => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGINA_MAPA }));
}

// P220 · RUIDO DEL VISOR DEL ESTÁNDAR 1.8.0. Desde la 1.8.0 el visor cierra con destroy() la carga del PDF anterior al
// abrir otro; si la carga todavía bajaba el archivo, el hilo de pdf.js lanza «Worker was terminated» y el navegador lo
// cuenta como error de la página (3 de 3 al aceptar documentos seguidos en «Revisar», 13/12/2026). No se pierde nada:
// ese documento ya se cerró a propósito, y el hilo no es del proyecto, así que no se puede atender desde aquí. Sólo ese
// mensaje exacto se deja fuera de los errores de las pruebas; el arreglo de fondo queda pedido al estándar (P220).
export const RUIDO_VISOR = /^Worker was terminated$/;
export function sinRuidoDelVisor(pagina) {
  const on = pagina.on.bind(pagina);
  pagina.on = (evento, f) => on(evento, evento === 'pageerror' ? (e) => { if (!RUIDO_VISOR.test(e.message)) f(e); } : f);
  return pagina;
}

export function navegadorSinGoogle(navegador) {
  const nuevoContexto = navegador.newContext.bind(navegador);
  const nuevaPagina = navegador.newPage.bind(navegador);
  navegador.newContext = async (opciones) => {
    const c = await nuevoContexto(opciones);
    await sinGoogle(c);
    const pagina = c.newPage.bind(c);
    c.newPage = async () => sinRuidoDelVisor(await pagina());
    return c;
  };
  // Con una ruta, Playwright apaga la caché HTTP del contexto. La prueba que mide la caché (SOLO=peso) usa este, sin ruta,
  // y bloquea a Google por el protocolo del navegador (Network.setBlockedURLs, con GOOGLE_BLOQUEO), que no la apaga.
  navegador.newContextConCache = nuevoContexto;
  navegador.newPage = async (opciones) => { const p = await nuevaPagina(opciones); await sinGoogle(p.context()); return sinRuidoDelVisor(p); };
  return navegador;
}
