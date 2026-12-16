/* capacitacion.js · Antes, inicio del área de Instructores y Capacitación («Grupos por confirmar»). Desde la decisión de
   Liber del 16/12/2026 hay una sola entrada «Grupos» para todos los perfiles: ahí Capacitación asigna a la persona
   instructora y confirma, y el directivo consulta. Un enlace guardado a esta página lleva a «Grupos» con el mismo perfil. */
(function () {
  'use strict';
  const perfil = APD_PERSONAL.perfilDePrueba('capacitacion');
  location.replace(`grupos.html?perfil=${perfil}`);
}());
