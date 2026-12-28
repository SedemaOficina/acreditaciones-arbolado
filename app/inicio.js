/* inicio.js · Portada de dos caminos (decisión de Liber del 27/12/2026). Con la sesión abierta (B12), el primer camino ya no
   ofrece entrar ni crear la cuenta: dice con quién entraste y lleva a «Mis trámites». */
(function () {
  'use strict';
  // El botón del correo con el código llega a …/#codigo, como en los demás sistemas del SIA
  if (location.hash === '#codigo') location.replace('nueva-contrasena.html');
  const { el } = APD;

  APD.cargar().then((datos) => {
    const p = APD.personaDeSesion(datos);
    const camino = document.querySelector('[data-camino-tramite]');
    if (!p || !camino) return;
    camino.querySelector('.camino-titulo').textContent = 'Mis trámites';
    camino.querySelector('[data-camino-texto]').textContent = `Entraste como ${APD.nombreCompleto(p)}. Consulta en qué va tu trámite o inicia uno.`;
    camino.querySelector('[data-camino-acciones]').replaceChildren(el('a', { class: 'btn btn-primario', href: 'tramites.html', texto: 'Ir a mis trámites' }));
  }).catch(() => { /* Sin datos, la portada se queda como está: sus enlaces no dependen de ellos */ });
}());
