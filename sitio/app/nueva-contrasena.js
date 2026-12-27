/* nueva-contrasena.js · «Crea otra contraseña»: enseña el formulario sólo si en esta pestaña se pidió un código.

   Versión de prueba: como no se manda ningún correo, aquí mismo se dice el código. Esa nota se quita en la etapa 3. */
(function () {
  'use strict';
  const pedido = window.APD_RECUPERAR();
  document.getElementById('formulario').hidden = !pedido;
  document.querySelector('[data-sin-codigo]').hidden = Boolean(pedido);
  if (!pedido) return;
  APD.cargar().then((datos) => {
    const nota = document.querySelector('[data-codigo-ficticio]');
    const hay = datos.solicitante.some((p) => p.curp === pedido.curp && p.estado !== 'sin_activar');
    if (hay) nota.append('Versión de prueba, no se manda ningún correo. Tu código es ', APD.el('span', { class: 'mono', texto: pedido.codigo }), '.');
    else nota.textContent = 'Versión de prueba: esta CURP no tiene cuenta en este navegador, así que no hay código.';
    nota.hidden = false;
  });
}());
