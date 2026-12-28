/* A qué hora regresar: el periodo programado que se leyó en la última visita (app/sistema.js), si es de hoy y no ha
   terminado; si no, «más tarde». La dirección no cambia cuando el servidor pone esta página, así que «Intentar de nuevo»
   vuelve a pedir la pantalla que se quería abrir; si es del personal, se le habla de usted. */
(function () {
  var b = document.querySelector('button');
  b.hidden = false;
  b.onclick = function () { location.reload(); };
  if (/\/({{del_personal}})\.html$/.test(location.pathname)) {
    var todos = document.querySelectorAll('[data-persona], [data-personal]');
    for (var i = 0; i < todos.length; i++) todos[i].hidden = todos[i].hasAttribute('data-persona');
  }
  try {
    var p = String(localStorage.getItem('apd.mantenimiento') || '').match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})-(\d{2}:\d{2})$/);
    var ahora = new Date().toLocaleString('sv-SE', { timeZone: 'America/Mexico_City' });
    if (p && p[1] === ahora.slice(0, 10) && ahora.slice(11, 16) < p[3]) document.querySelector('[data-cuando]').textContent = 'hoy a las ' + p[3].replace(/^0/, '');
  } catch (e) { /* sin almacenamiento: «más tarde» */ }
})();
