/* acceso-prueba.js · Versión de prueba: dice en las páginas de entrada con qué contraseña se entra y, como no se manda ningún
   correo, cuál es el código para crear otra. Se quita en la etapa 3 junto con el acceso simulado. */
(function () {
  'use strict';
  const nota = document.querySelector('[data-nota-acceso]');
  if (!nota) return;
  const { el } = APD;
  const mono = (texto) => el('span', { class: 'mono', texto });
  const usted = ACCESO_CONFIG.trato === 'usted';
  async function pinta(pantalla) {
    if (pantalla !== 'codigo') {
      nota.hidden = pantalla === 'olvide';
      if (usted) nota.replaceChildren('El usuario de ejemplo es ', mono('revision.prueba'), ' y su contraseña, ', mono(APD.CONTRASENA_FICTICIA), '. Para entrar con otro perfil, abra el «Menú de pruebas».');
      else nota.replaceChildren('Las personas de ejemplo tienen la contraseña ', mono(APD.CONTRASENA_FICTICIA), '. Para escoger una, abre el «Menú de pruebas».');
      return;
    }
    nota.hidden = false;
    const pedido = window.APD_RECUPERAR();
    const hay = pedido && (await APD.cargarAparte()).solicitante.some((p) => p.curp === pedido.curp && p.estado !== 'sin_activar');
    if (hay) nota.replaceChildren('Versión de prueba, no se manda ningún correo. Tu código es ', mono(pedido.codigo), '.');
    else nota.textContent = pedido ? 'Versión de prueba: esta CURP no tiene cuenta en este navegador, así que no hay código.' : 'Versión de prueba: primero pide un código en «¿Olvidaste tu contraseña?».';
  }
  let actual = ['olvide', 'codigo'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'entrar';
  document.addEventListener('acceso:pantalla', (e) => { actual = e.detail.pantalla; pinta(actual); });
  document.addEventListener('apd:codigo', () => pinta(actual));
  pinta(actual);
}());
