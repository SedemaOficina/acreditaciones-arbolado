/* nueva-contrasena.js · «Crea otra contraseña»: si el código se acaba de pedir en este navegador, pone la CURP.

   Versión de prueba: como no se manda ningún correo, aquí mismo se dice el código. Esa nota se quita en la etapa 3. */
(function () {
  'use strict';
  const pedido = window.APD_RECUPERAR();
  const curp = document.getElementById('curp');
  if (pedido && !curp.value) curp.value = pedido.curp;
  APD.cargar().then((datos) => {
    const nota = document.querySelector('[data-codigo-ficticio]');
    const hay = pedido && datos.solicitante.some((p) => p.curp === pedido.curp && p.estado !== 'sin_activar');
    if (hay) nota.append('Versión de prueba, no se manda ningún correo. Tu código es ', APD.el('span', { class: 'mono', texto: pedido.codigo }), '.');
    else nota.textContent = pedido ? 'Versión de prueba: esta CURP no tiene cuenta en este navegador, así que no hay código.' : 'Versión de prueba: primero pide un código en «Recupera tu contraseña».';
    nota.hidden = false;
  });
}());
