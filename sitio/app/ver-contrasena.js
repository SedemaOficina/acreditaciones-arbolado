/* ver-contrasena.js · Casilla «Mostrar contraseña», debajo del campo (Liber, 27/12/2026)

   Sustituye al botón «Mostrar» que el estándar pone dentro del campo: el campo lleva data-sin-mostrar y data-mostrar dice
   qué campos deja ver la casilla. La casilla la pone este archivo porque no es un dato del formulario: no tiene nombre, no
   viaja con el envío ni entra en el esquema del servidor. Al enviar, lo escrito se vuelve a tapar. */
(function () {
  'use strict';
  for (const lugar of document.querySelectorAll('[data-mostrar]')) {
    const campos = lugar.dataset.mostrar.split(' ').map((id) => document.getElementById(id));
    const casilla = APD.el('input', { class: 'casilla-input', type: 'checkbox', autocomplete: 'off', 'data-ver-contrasenas': '', 'aria-controls': lugar.dataset.mostrar });
    lugar.prepend(APD.el('label', { class: 'casilla' }, [casilla, APD.el('span', { class: 'casilla-texto', texto: 'Mostrar contraseña' })]));
    const aplica = () => { for (const c of campos) c.type = casilla.checked ? 'text' : 'password'; };
    casilla.addEventListener('change', aplica);
    casilla.form.addEventListener('submit', () => { casilla.checked = false; aplica(); });
  }
}());
