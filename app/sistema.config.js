/* =========================================================
   sistema.config.js · Lo propio de este sistema en las páginas de error y avisos: textos, direcciones y cómo se conecta

   La pieza que las pinta (app/sistema.js) no sabe nada de las acreditaciones: todo lo que necesita está aquí, para poder
   usarla en otro sistema cambiando sólo este archivo. t = de tú (la persona); u = de usted (el personal). Lo que va entre
   llaves lo llena la pieza. El inventario de los casos: docs/PAGINAS-DE-ERROR.md.
   ========================================================= */
(function (global) {
  'use strict';
  const pagina = global.location.pathname.split('/').pop() || 'index.html';
  const menu = () => document.querySelector('[data-sesion-personal]');
  const meta = (n) => (document.querySelector(`meta[name="${n}"]`) || {}).content || '';
  const P = () => global.APD_PERSONAL;

  global.SISTEMA_CONFIG = {
    pagina,
    version: meta('sia-version'),
    sede: meta('apd-sede'),
    soporte: meta('apd-soporte'),
    ayudaDelPersonal: 'ayuda.html',
    ayudaDeLaPersona: 'ayuda-tramite.html',
    inicio: menu() ? 'acceso-personal.html' : 'index.html', // también a dónde lleva «Cerrar sesión»
    // El examen lleva sus propias reglas (guarda cada respuesta, tiene su tiempo y su aviso sin internet; app/examen.js): no
    // se le pone encima ningún aviso ni se le cierra la sesión
    aparte: pagina === 'examen.html',
    // Las que sirven aunque no lleguen los datos: no se tapan
    sinDatos: ['index.html', 'entrar.html', 'cuenta.html', 'verificar.html', 'ayuda.html', 'ayuda-tramite.html', 'capacitacion.html', 'perfil-personal.html',
      'acceso-personal.html', 'recuperar.html', 'nueva-contrasena.html', 'pasos-y-requisitos.html'].includes(pagina),
    usted: () => Boolean(menu()) || pagina === 'acceso-personal.html' || (pagina === 'documento.html' && new URLSearchParams(global.location.search).has('perfil')),
    pareceFolio: (f) => APD.pareceClave(f),

    textos: {
      reintenta: { t: 'Intentar de nuevo' },
      ayuda: { t: ['¿Necesitas ayuda?', 'Ve al {sede}.'], u: ['¿Sigue el problema?', ''] },
      registro: { t: ['No encontramos {que} en tu cuenta', 'Revisa que el folio esté completo. Si te llegó por correo, abre el enlace otra vez desde ahí.'], u: ['No se encontró {que}', 'Revise que el folio esté completo o búsquelo en la lista.'] },
      folio: { t: 'Folio que buscaste', u: 'Folio que buscó' },
      permiso: { u: ['Su perfil no abre esta sección', 'Si la necesita para su trabajo, pida el acceso a la administración del sistema.'] },
      falla: { t: ['Algo falló de nuestro lado', 'Lo que ya habías enviado sigue ahí. Espera un minuto e intenta de nuevo.'], u: ['El sistema falló', 'Lo que ya había guardado sigue ahí. Espere un minuto e intente de nuevo. Si continúa, escriba a soporte con estos datos.'] },
      mantenimiento: { t: ['El sistema está en mantenimiento', 'Regresa {cuando}. Si tienes cita, curso o examen hoy, preséntate a la hora que te dimos.'], u: ['El sistema está en mantenimiento', 'Regrese {cuando}.'] },
      internet: { t: ['Sin conexión', 'Revisa tu internet e intenta de nuevo.'], u: ['Sin conexión', 'Revise su internet e intente de nuevo.'] },
      tarda: { t: ['Está tardando más de lo normal', 'Puede ser tu conexión o el sistema. Seguimos intentando.'], u: ['Está tardando más de lo normal', 'Puede ser la conexión o el sistema. Se sigue intentando.'] },
      sesion: { t: ['Tu sesión terminó', 'Entra otra vez y te llevamos a donde estabas.'], u: ['Su sesión terminó', 'Entre otra vez y regresa a donde estaba.'] },
      'sesion-fin': { t: ['Tu sesión terminó', 'Lo que escribiste sigue aquí. Escribe tu contraseña para continuar.'], u: ['Su sesión terminó', 'Lo que escribió sigue aquí. Escriba su contraseña para continuar.'] },
      'sesion-aviso': { t: ['Tu sesión está por cerrarse', ''], u: ['Su sesión está por cerrarse', ''] },
      'sesion-maximo': { t: 'Dura 12 horas como máximo: envía o guarda lo que tengas a medias.', u: 'Dura 12 horas como máximo: guarde lo que tenga a medias.' },
      'clave-falta': { t: 'Escribe tu contraseña.', u: 'Escriba su contraseña.' },
      'clave-mal': { t: 'La contraseña no coincide. Intenta de nuevo.', u: 'La contraseña no coincide. Intente de nuevo.' },
      'clave-falla': { t: 'No se pudo comprobar. Intenta de nuevo.', u: 'No se pudo comprobar. Intente de nuevo.' },
      'mantenimiento-aviso': { t: ['El sistema estará en mantenimiento hoy, de {desde} a {hasta}', 'Termina antes lo que tengas a medias.'], u: ['El sistema estará en mantenimiento hoy, de {desde} a {hasta}', 'Termine antes lo que tenga a medias.'] },
      // Con un formulario a la vista, qué hacer con él; si no, sólo lo que se ve
      'sin-red': { t: ['Sin conexión', pagina === 'solicitud.html' ? 'Puedes seguir escribiendo; envía tu solicitud cuando vuelva.' : 'Puedes seguir escribiendo; envía lo que escribas cuando vuelva.', 'Lo que ves puede no estar al día.'],
        u: ['Sin conexión', pagina === 'revisar.html' ? 'Puede seguir escribiendo; registre la revisión cuando vuelva.' : 'Puede seguir escribiendo; guarde lo que escriba cuando vuelva.', 'Lo que ve puede no estar al día.'] },
      'con-red': { t: ['Volvió la conexión', pagina === 'solicitud.html' ? 'Ya puedes enviar tu solicitud.' : 'Ya puedes enviar.', 'Ya puedes continuar.'],
        u: ['Volvió la conexión', pagina === 'revisar.html' ? 'Ya puede registrar la revisión.' : 'Ya puede guardar.', 'Ya puede continuar.'] },
      reviso: { t: ['Revisando si {que} llegó…', 'Deja abierta esta ventana.'], u: ['Revisando si {que} quedó registrada…', 'Deje abierta esta ventana.'] },
      'no-llego': { t: ['No llegó {que}', 'Lo que escribiste sigue aquí. Envíala otra vez.'], u: ['No quedó registrada {que}', 'Lo que marcó sigue aquí. Regístrela otra vez.'] },
      'no-se-sabe': { t: ['No pudimos revisar si {que} llegó', 'Antes de enviarla otra vez, búscala en «Mis trámites».'], u: ['No se pudo revisar si {que} quedó registrada', 'Antes de registrarla otra vez, búsquela en su lista.'] },
      archivo: { t: ['{documento} no terminó de subir', 'Van {van} de {de} MB. Lo que escribiste sigue aquí.'] },
      version: { t: ['Hay una versión nueva del sistema', 'Actualizar'] }
    },

    /* El menú del personal, si la pantalla todavía no lo pintó (lo hace al recibir los datos): sin él no hay a dónde ir */
    pintaMenu(siempre) {
      const caja = menu();
      if (caja && P() && (siempre || !caja.childElementCount)) P().pintaSesion(caja, null, APD_PERSONAL.perfilDePantalla(pagina));
    },
    /* Si el perfil de quien entró no abre esta pantalla: { nombre, inicio }; si la abre, null */
    perfilSinPermiso() {
      if (!menu() || !P()) return null;
      const perfil = APD_PERSONAL.perfilDePantalla(pagina);
      return P().abrePantalla(perfil, pagina) ? null : { nombre: P().quienEs(perfil).perfil, inicio: P().seccionesDelPerfil(perfil)[0].href };
    },

    /* La sesión (regla del SIGO: una hora sin uso, 12 como máximo). La cuenta la lleva APD; en el SIA, el servidor. El
       personal entra por su propio acceso: siempre vuelve a entrar ahí mismo. */
    sesion: {
      avisa: APD.SESION.aviso,
      aqui: () => Boolean(menu()),
      // En las de entrar, crear la cuenta o recuperar la contraseña todavía no se entra; en las del personal, la prueba no guarda sesión: siempre hay una
      cual() { if (['entrar.html', 'cuenta.html', 'recuperar.html', 'nueva-contrasena.html', 'acceso-personal.html'].includes(pagina)) return null; if (menu()) return 'personal'; const s = APD.leeSesion(); return s && s.id ? String(s.id) : null; },
      queda: () => APD.quedaSesion(menu() ? 'personal' : 'persona'),
      usa: (nueva) => APD.anotaUso(menu() ? 'personal' : 'persona', nueva),
      cierra: () => APD.cierraSesion(),
      entrar: () => APD.direccionDeEntrar(true),
      /* Con qué cuenta se vuelve a entrar. La CURP va casi toda tapada: quien pase frente al equipo no la lee */
      quien(id) {
        if (menu()) return Promise.resolve({ rotulo: 'Usuario', cuenta: P().quienEs(APD_PERSONAL.perfilDePantalla(pagina)).usuario, comprueba: (c) => Promise.resolve(c === APD.CONTRASENA_FICTICIA), entra: () => APD.anotaUso('personal', true) });
        return APD.cargar().then((datos) => {
          const p = datos.solicitante.find((x) => String(x.id) === id) || {};
          const curp = String(p.curp || '');
          return { rotulo: 'CURP', cuenta: `${curp.slice(0, 4)}${'•'.repeat(Math.max(0, curp.length - 6))}${curp.slice(-2)}`, comprueba: (c) => APD.contrasenaCorrecta(curp, c), entra: () => APD.guardaSesion({ id: p.id }) };
        });
      }
    },
    /* Cuándo hay mantenimiento (parámetro mantenimiento_programado: «AAAA-MM-DD HH:MM-HH:MM» o vacío) y qué día es hoy */
    mantenimiento: () => APD.cargar().then((datos) => ({ hoy: APD.hoy(datos), valor: APD.parametroTexto(datos, 'mantenimiento_programado') || '' }))
  };
}(window));
