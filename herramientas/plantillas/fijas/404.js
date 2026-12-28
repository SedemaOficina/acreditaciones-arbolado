/* La dirección que no existe puede tener cualquier profundidad: los enlaces se arman desde la raíz del sistema. En GitHub
   Pages es la primera carpeta; en otro servidor, la carpeta desde la que se abrió la pantalla anterior o la raíz. Y si se
   llegó desde una pantalla del personal, se le habla de usted. */
(function () {
  var raiz = /\.github\.io$/.test(location.hostname) ? '/' + location.pathname.split('/')[1] + '/' : '/';
  var antes = document.referrer.indexOf(location.origin + '/') === 0 ? document.referrer.split(/[?#]/)[0] : '';
  if (antes && !/\.github\.io$/.test(location.hostname)) raiz = antes.slice(location.origin.length).replace(/[^\/]*$/, '');
  var enlaces = document.querySelectorAll('.lado a:not([href^="mailto:"])');
  var perfil = (document.referrer.match(/[?&]perfil=([a-z_]+)/) || [])[1];
  for (var i = 0; i < enlaces.length; i++) enlaces[i].href = raiz + enlaces[i].getAttribute('href') + (perfil && !/index|verificar|ayuda-tramite/.test(enlaces[i].href) ? '?perfil=' + perfil : '');
  var DEL_PERSONAL = /\/({{del_personal}})\.html$/;
  if (!DEL_PERSONAL.test(antes)) return;
  document.querySelector('[data-persona]').hidden = true;
  document.querySelector('[data-personal]').hidden = false;
})();
