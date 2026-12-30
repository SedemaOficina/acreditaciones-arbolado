/* =========================================================
   acceso.config.js · Lo propio de este sistema en el estándar de acceso (sitio/acceso/, copia de estandares-sia)

   Lo leen la página de entrada (acceso.js: entrar.html de la persona y acceso-personal.html del personal) y las pantallas de
   adentro (sesion.js). La contraseña conserva los 12 caracteres de este sistema: el estándar propone 10 y la regla común la
   confirma el SIA (P252). Debe ser la misma que en «Crea tu cuenta» y que en el servidor.

   SIMULACIÓN: «servidor» contesta como lo hará el SIA, con los datos ficticios y lo guardado en este navegador. No protege nada.
   En la etapa 3 se quita y contesta la API (docs/CONTRATO-API.md): compara contra la contraseña derivada, limita los intentos,
   manda los correos y abre la sesión con una cookie segura.
   ========================================================= */
(function (global) {
  'use strict';
  const A = global.AVISOS_CONFIG;
  const pagina = global.location.pathname.split('/').pop() || 'index.html';
  const usted = A.trato === 'usted';
  const P = () => global.APD_PERSONAL;
  const enLaEntrada = Boolean(document.querySelector('[data-acceso]'));
  const de = usted ? 'personal' : 'persona';
  // Dónde empieza cada perfil: el mismo inicio que en el menú de pruebas
  const INICIO = { revision_cotejo: 'revision.html', administracion: 'revision.html?perfil=administracion', capacitacion: 'grupos.html?perfil=capacitacion',
    instructor: 'mis-grupos.html', directivo: 'acreditaciones.html?perfil=directivo', facturacion: 'facturacion.html' };
  global.APD_INICIO = INICIO;

  /* ----- El servidor simulado ----- */
  const rechaza = (mensaje, campo) => Object.assign(new Error(mensaje), { errores: [campo ? { campo, mensaje } : { mensaje }] });
  const sinSesion = () => Object.assign(new Error('simulada'), { respuesta: 401 });
  const textos = () => global.Acceso.TEXTOS[A.trato];

  /* El código pedido en este navegador y todavía vigente, o null; el vencido se borra. Se guarda aquí sólo porque el correo es
     simulado: en el SIA la CURP no se guarda, por los equipos compartidos */
  const CLAVE_CODIGO = 'apd.recuperar';
  global.APD_RECUPERAR = () => {
    try {
      const r = JSON.parse(global.localStorage.getItem(CLAVE_CODIGO));
      if (r && Date.now() < r.vence) return r;
      global.localStorage.removeItem(CLAVE_CODIGO);
    } catch (e) { /* sin almacenamiento */ }
    return null;
  };

  async function entraPersona({ curp, contrasena }) {
    const datos = await APD.cargarAparte();
    const p = datos.solicitante.find((x) => x.curp === curp);
    if (p && p.estado === 'sin_activar') throw rechaza('Esta CURP tiene acreditaciones anteriores, pero todavía no tiene cuenta. Crea tu cuenta con ella para verlas.');
    // Sólo en la versión de prueba (2026-10-17): si la CURP no tiene cuenta en ESTE navegador se dice, porque las cuentas de la
    // prueba no se comparten entre navegadores. En el SIA el mensaje es siempre el general, para no revelar quién tiene cuenta
    if (!p) throw rechaza('No hay una cuenta con esta CURP en este navegador. Versión de prueba: cada cuenta se guarda solo en el navegador y en la dirección donde la creaste. Si la creaste en otro lado, créala de nuevo aquí.');
    if (!(await APD.contrasenaCorrecta(curp, contrasena))) throw rechaza('La CURP o la contraseña no coinciden. Revisa ambas e intenta de nuevo.');
    // Cuenta bloqueada en el cotejo: no era la persona de la fotografía (decisión 2026-10-17). Sólo se dice a quien ya dio la
    // contraseña correcta, con a dónde ir para aclararlo (P79, Liber, 21/12/2026)
    if (p.estado === 'bloqueada') {
      throw rechaza(`Tu cuenta está bloqueada: en tu cita de cotejo documental no se pudo confirmar tu identidad. Para aclararlo, preséntate con tu identificación oficial en el ${APD.sede(datos).nombre}, ${APD.informes(datos)}.`);
    }
    if (!APD.guardaSesion({ id: p.id })) throw rechaza(APD.textoNoGuardo('tu sesión de prueba'));
    return {};
  }
  function entraPersonal({ usuario, contrasena }) {
    const quien = String(usuario || '').trim().toLowerCase();
    const perfil = Object.keys(INICIO).find((p) => P().PERFILES[p].usuario === quien);
    if (!perfil || contrasena !== APD.CONTRASENA_FICTICIA) throw rechaza('El usuario o la contraseña no coinciden. Revise ambos e intente de nuevo.');
    APD.anotaUso('personal', true);
    return { perfil };
  }
  async function guardaContrasena({ curp, codigo, nueva }) {
    const pedido = global.APD_RECUPERAR();
    const datos = await APD.cargarAparte();
    const p = pedido && pedido.curp === curp && datos.solicitante.find((x) => x.curp === curp && x.estado !== 'sin_activar');
    // Un solo mensaje: no dice si falló el código, si venció, si es de otra CURP o si no hay cuenta
    if (!p || pedido.codigo !== codigo) throw rechaza('El código no es correcto o ya venció. Revísalo o pide otro.', 'codigo');
    const G = global.APD_ARCHIVOS_PRUEBA;
    const antes = await G.cuenta(p.curp);
    await G.guardaCuenta({ curp: p.curp, id: p.id, persona: antes ? antes.persona : {}, contrasena: nueva });
    global.localStorage.removeItem(CLAVE_CODIGO);
    return {};
  }
  function pideCodigo({ curp }) {
    const codigo = String(global.crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
    try { global.localStorage.setItem(CLAVE_CODIGO, JSON.stringify({ curp, codigo, vence: Date.now() + 15 * 60000 })); } catch (e) { throw rechaza(APD.textoNoGuardo('el código de prueba')); }
    document.dispatchEvent(new Event('apd:codigo'));
    return {};
  }

  /* La sesión: de quién es y cuánto le queda. Las pantallas del personal no guardan sesión en la prueba (cada una abre con el perfil
     de su dirección): al abrir una empieza otra si la anterior terminó */
  let abrio = false;
  async function sesion(metodo) {
    let cuenta;
    if (usted) {
      cuenta = P().quienEs(P().perfilDePantalla(pagina)).usuario;
      if (!abrio && metodo === 'POST' && APD.quedaSesion(de).ms <= 0) APD.anotaUso(de, true);
    } else {
      const s = APD.leeSesion();
      const p = s && (await APD.cargarAparte()).solicitante.find((x) => x.id === s.id);
      if (!p) throw sinSesion();
      cuenta = p.curp;
    }
    abrio = true;
    /* Sin conexión, en las pantallas que resisten un corte (app/cola-envio.js), la sesión no se da por terminada: no habría a
       dónde ir ni cómo volver a entrar, y se perdería la pantalla. Al volver la conexión se pregunta (P218). En la etapa 3 se
       conserva esta respuesta: también cuando la petición sale y nadie contesta */
    if (global.APD_COLA && !global.APD_COLA.hayRed()) {
      if (metodo === 'POST' && APD.quedaSesion(de).ms > 0) APD.anotaUso(de);
      return { cuenta, quedaSegundos: 3600, maximo: false };
    }
    if (APD.quedaSesion(de).ms <= 0) throw sinSesion();
    if (metodo === 'POST') APD.anotaUso(de);
    const { ms, maximo } = APD.quedaSesion(de);
    return { cuenta, quedaSegundos: ms / 1000, maximo };
  }

  async function contesta(ruta, datos, metodo) {
    if (ruta === 'sesion') return sesion(metodo);
    if (ruta === 'salir') { if (!usted) APD.cierraSesion(); return {}; }
    if (enLaEntrada) {
      // Cómo responde el envío simulado: ?simular= o lo elegido en el menú de pruebas
      const modo = new URLSearchParams(global.location.search).get('simular') || (global.MenuPruebas && global.MenuPruebas.estado().respuesta);
      await new Promise((ya) => setTimeout(ya, modo === 'lento' ? 20000 : 400));
      if (modo === 'limite') throw rechaza(textos().muchos);
      if (modo === 'error') throw rechaza(textos().ocupado);
    }
    if (ruta === 'olvide') return pideCodigo(datos);
    if (ruta === 'codigo') return guardaContrasena(datos);
    if (ruta === 'entrar') {
      try { return await (usted ? entraPersonal(datos) : entraPersona(datos)); } catch (e) {
        // Dentro del sistema, la ventana sólo pide la contraseña: su propio texto dice que no coincide
        throw !enLaEntrada && e.errores ? sinSesion() : e;
      }
    }
    throw new Error(`La prueba no contesta «${ruta}»`);
  }
  /* Como una petición de verdad, se detiene si la página ya no la espera */
  const servidor = (ruta, datos, { metodo = 'POST', signal } = {}) => Promise.race([contesta(ruta, datos, metodo),
    new Promise((_, no) => { if (signal) signal.addEventListener('abort', () => no(new Error('plazo'))); })]);

  /* ----- A dónde se va al entrar: a la pantalla que pidió la sesión, sólo si es de este sitio (y, del personal, si su perfil la
     abre); si no, al inicio de cada quien ----- */
  function alEntrar(r) {
    const volver = APD.destinoPropio(new URLSearchParams(global.location.search).get('volver'));
    if (!usted) { global.location.href = volver || 'tramites.html'; return; }
    const suya = volver && global.APD_PERSONAL.perfilDeDireccion(volver) === r.perfil;
    global.location.href = suya ? volver : INICIO[r.perfil];
  }

  global.ACCESO_CONFIG = {
    nombre: A.nombre,
    trato: A.trato,
    cuenta: usted ? 'usuario' : 'curp',
    correo: !usted, // el personal usa su cuenta del SIA: su contraseña no se cambia aquí (P27)
    pagina: usted ? 'acceso-personal.html' : 'entrar.html',
    inicio: usted ? 'revision.html' : 'tramites.html',
    logo: { src: 'formkit/imagenes/logotipo-sedema.png', alt: 'Gobierno de la Ciudad de México · Secretaría del Medio Ambiente' },
    ilustracion: 'imagenes/portada-arbolado.svg',
    ...(usted ? { sinCuenta: 'Pídala a soporte.' } : { crearCuenta: { texto: 'Créala aquí', href: 'cuenta.html' } }),
    soporte: A.soporte,
    contrasena: { minimo: 12, letrasYNumeros: false, sinCuenta: false },
    codigo: { minutos: 15 },
    textos: usted ? { entrar: 'Acceso para personal' } : {
      // Quien no lee ni escribe puede pedir ayuda a alguien (decisión de Liber del 26/10/2026)
      acude: 'Pídesela a un familiar o a un amigo, o ve al',
      // Con la salida de quien ya no puede abrir su correo (P242); la dirección y el horario van abajo, en «¿Necesitas ayuda?»
      olvideBajada: 'Te llegará un código al correo de tu cuenta para crear una contraseña nueva. Si ya no usas ese correo, ve al Vivero con tu identificación oficial.'
    },
    sesion: { aparte: A.aparte },
    servidor,
    alEntrar
  };
}(window));
