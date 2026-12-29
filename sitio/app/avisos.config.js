/* =========================================================
   avisos.config.js · Lo propio de este sistema en el estándar de errores y avisos (sitio/errores-y-avisos/, copia de estandares-sia)

   El estándar pone las páginas, los avisos y sus textos; aquí sólo van el nombre, el trato, el soporte y dos textos propios. Las
   dos páginas que pone el servidor (404.html y mantenimiento.html) las arma herramientas/construir-sitio.mjs con estos mismos
   datos. Inventario de los casos: docs/PAGINAS-DE-ERROR.md.
   ========================================================= */
(function (global) {
  'use strict';
  const pagina = global.location.pathname.split('/').pop() || 'index.html';
  const meta = (n) => (document.querySelector(`meta[name="${n}"]`) || {}).content || '';
  // De usted, al personal: las pantallas con su menú, su acceso y los documentos que abre con su perfil
  const usted = Boolean(document.querySelector('[data-sesion-personal]')) || pagina === 'acceso-personal.html'
    || (pagina === 'documento.html' && new URLSearchParams(global.location.search).has('perfil'));
  const hoyReal = () => new Date().toLocaleString('sv-SE', { timeZone: 'America/Mexico_City' }).slice(0, 10);

  global.AVISOS_CONFIG = {
    nombre: 'Acreditaciones de arbolado urbano',
    clave: 'apd',
    version: meta('sia-version'),
    urlVersion: 'VERSION',
    trato: usted ? 'usted' : 'tu',
    inicio: usted ? 'acceso-personal.html' : 'index.html',
    // La sede con su dirección y su horario salen de los parámetros de la base (construir-sitio.mjs los escribe en <meta>)
    soporte: usted ? { correo: meta('apd-soporte') } : { lugar: meta('apd-sede'), horario: meta('apd-horario') },
    ayuda: usted ? 'ayuda.html' : 'ayuda-tramite.html',
    datosParaSoporte: usted,
    // El examen lleva sus propias reglas (guarda cada respuesta, tiene su tiempo y su aviso sin internet; app/examen.js): no se le
    // pone encima ningún aviso ni se le cierra la sesión
    aparte: pagina === 'examen.html',
    pareceFolio: (f) => APD.pareceClave(f),
    /* Parámetro mantenimiento_programado: «AAAA-MM-DD HH:MM-HH:MM» o vacío. La prueba corre con una fecha simulada y el estándar,
       con la del reloj: el mantenimiento de «hoy» se pasa a hoy de verdad. Al pasar al SIA, queda el valor tal cual. */
    mantenimiento: () => APD.cargarAparte().then((datos) => String(APD.parametroTexto(datos, 'mantenimiento_programado') || '').replace(APD.hoy(datos), hoyReal())),
    /* Lo que resiste un corte en el Vivero (P218, app/cola-envio.js y app/cotejo.js) lo dice en lugar del texto general */
    textos: usted ? ({
      'asistencia.html': { 'sin-red': ['Sin conexión', 'Siga marcando y guarde: se envía solo cuando vuelva.', 'Siga marcando y guarde: se envía solo cuando vuelva.'] },
      'aplicar.html': { 'sin-red': ['Sin conexión', 'Siga pasando lista: se envía solo cuando vuelva.', 'Siga pasando lista: se envía solo cuando vuelva.'] },
      'cotejo.html': { 'sin-red': ['Sin conexión', 'Siga con la cita: lo que capture queda en este equipo. Regístrela cuando vuelva.', 'Lo que ve puede no estar al día.'] }
    })[pagina] || {} : {
      acude: 'Ve al',
      mantenimiento: ['El sistema está en mantenimiento', 'Regresa {cuando}. Si tienes cita, curso o examen hoy, preséntate a la hora que te dimos.']
    }
  };
}(window));
