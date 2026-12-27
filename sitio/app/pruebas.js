/* =========================================================
   pruebas.js · Ayudas de la versión de prueba que usa el menú (sólo en la versión de prueba)

   El menú es el del estándar (app/menu-de-pruebas.js) y lo de este sistema va en app/pruebas.config.js. Aquí queda lo que
   el menú manda hacer en la página: llenar con datos ficticios, ir a un paso, saltar las preguntas obligatorias, contar
   lo guardado en este navegador y los avisos de la prueba. Lo usa también app/recorrido.js («Hacerlo por mí»).

   Sólo corre si la página tiene la franja de entorno de pruebas. Se quita al pasar al SIA (versión 1), junto con el
   acceso simulado.
   ========================================================= */
(function () {
  'use strict';
  const CLAVE = 'apd.pruebas.sinObligatorias';
  if (!document.querySelector('.entorno-pruebas')) return;

  const lee = () => { try { return window.sessionStorage.getItem(CLAVE) === 'si'; } catch (e) { return false; } };
  // Devuelve si quedó guardado: sin almacenamiento, el menú lo dice en lugar de recargar sin cambio (bloque 3)
  const escribe = (v) => { try { window.sessionStorage.setItem(CLAVE, v ? 'si' : ''); return true; } catch (e) { return false; } };
  const pagina = (location.pathname.split('/').pop() || 'index.html');
  const form = document.querySelector('form[data-formkit]');

  /* Sin obligatorias: se quita la marca ANTES de que arranque el núcleo (este archivo corre antes de
        DOMContentLoaded), así no se pintan asteriscos ni se exige nada. Recargar devuelve el HTML original. */
  const sinObligatorias = lee();
  if (sinObligatorias && form) {
    for (const c of document.querySelectorAll('form [data-requerido]')) c.removeAttribute('data-requerido');
    for (const c of document.querySelectorAll('form [required]')) c.removeAttribute('required');
    // Sin aviso propio: basta la franja de la versión de prueba de arriba (Liber, 14/12/2026)
  }

  /* ----- Utilidades de llenado ----- */
  const avisa = (c) => APD.avisa(c);
  function pon(id, valor) { const c = document.getElementById(id); if (c && !c.readOnly && !c.disabled) { c.value = valor; avisa(c); } }
  function elige(nombre, valor) {
    const r = form.querySelector(`input[name="${nombre}"]${valor ? `[value="${valor}"]` : ''}:not(:disabled)`);
    if (r && !r.checked) { r.checked = true; avisa(r); }
  }
  function marca(nombre) { const c = form.querySelector(`input[name="${nombre}"]`); if (c && !c.checked) { c.checked = true; avisa(c); } }
  function adjunta(campo) {
    const input = campo.querySelector('[data-archivos] > input[type="file"]');
    if (!input || campo.querySelector('.lista-arch li')) return;
    const dt = new DataTransfer();
    dt.items.add(new File(['%PDF-1.4\n% documento ficticio de prueba\n%%EOF\n'], 'documento-ficticio.pdf', { type: 'application/pdf' }));
    input.files = dt.files;
    avisa(input);
  }
  /* Fotografía ficticia: una silueta dibujada en el navegador, 480 × 600 px (no es la foto de nadie). */
  function adjuntaFoto(campo) {
    const input = campo && campo.querySelector('[data-archivos] > input[type="file"]:not([data-entrada-camara])');
    if (!input || campo.querySelector('.lista-arch li')) return;
    const token = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
    const lienzo = document.createElement('canvas');
    lienzo.width = 480; lienzo.height = 600;
    const g = lienzo.getContext('2d');
    g.fillStyle = token('--fondo'); g.fillRect(0, 0, 480, 600);
    g.fillStyle = token('--gris-cl');
    g.beginPath(); g.arc(240, 230, 110, 0, 2 * Math.PI); g.fill();
    g.beginPath(); g.ellipse(240, 600, 200, 190, 0, Math.PI, 2 * Math.PI); g.fill();
    g.fillStyle = token('--guinda'); g.font = '24px sans-serif'; g.textAlign = 'center';
    g.fillText('Fotografía ficticia', 240, 40);
    lienzo.toBlob((blob) => {
      const dt = new DataTransfer();
      dt.items.add(new File([blob], 'foto-ficticia.png', { type: 'image/png' }));
      input.files = dt.files;
      avisa(input);
    }, 'image/png');
  }
  const visible = (e) => e.offsetParent !== null;
  const ALFABETO = '0123456789ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';
  const conDigito = (b) => { let s = 0; for (let i = 0; i < 17; i++) s += ALFABETO.indexOf(b[i]) * (18 - i); return b + String((10 - (s % 10)) % 10); };

  /* Una persona nueva ficticia, con CURP coherente con su nombre y su fecha (misma regla del formulario). */
  function personaNueva() {
    const nombres = ['Nadia', 'Óscar', 'Paula', 'Raúl', 'Sofía', 'Tomás'];
    const n = Math.floor(Math.random() * nombres.length);
    const al = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
    // Fecha al azar: cada persona nueva tiene otra CURP (las cuentas de la prueba se guardan en este navegador)
    const p = { nombre: nombres[n], primer: 'Ejemplo', segundo: 'Simulado', fecha: `${al(1960, 2002)}-${String(al(1, 12)).padStart(2, '0')}-${String(al(1, 28)).padStart(2, '0')}`, sexo: n % 2 ? 'H' : 'M' };
    // Posición 17 de la CURP: un dígito si nació antes de 2000, una letra desde 2000 (la cruzada CURP ↔ fecha lo revisa)
    p.curp = window.FORMKIT_VALIDACIONES ? conDigito(FORMKIT_VALIDACIONES.prefijoCurp({ nombre: p.nombre, primer: p.primer, segundo: p.segundo }, p.fecha, p.sexo, 'NE') + (p.fecha < '2000' ? '0' : 'A')) : '';
    return p;
  }

  /* Correo ficticio propio de cada persona de prueba: un correo, una cuenta (decisión 2026-10-17) */
  const correoDe = (curp) => `prueba.${String(curp).toLowerCase()}@ejemplo.local`;

  /* Cuenta de una persona del registro anterior: sus datos del padrón y lo demás ficticio */
  function llenaMigrada(m) {
    pon('nombre', m.nombre); pon('primer_apellido', m.primer_apellido); pon('segundo_apellido', m.segundo_apellido || '');
    pon('curp', m.curp); // la fecha de nacimiento y el sexo se toman de la CURP (decisión de Liber del 24/10/2026)
    pon('correo', correoDe(m.curp)); pon('correo2', correoDe(m.curp)); pon('telefono', '0000000099');
    pon('contrasena', 'una frase larga de prueba'); pon('contrasena2', 'una frase larga de prueba');
    adjuntaFoto(form.querySelector('[data-campo="foto"]'));
    elige('adscrito', 'no');
    marca('aviso'); marca('humano');
  }
  /* «Entrar» con un caso: llena CURP y contraseña y deja presionar «Entrar» */
  function llenaEntrar(p) {
    pon('curp', p.curp); pon('contrasena', APD.CONTRASENA_FICTICIA);
  }
  /* Contraseña olvidada y acceso para personal (27/12/2026) */
  function llenaAcceso(p) {
    if (pagina === 'recuperar.html') pon('curp', p.curp);
    if (pagina === 'nueva-contrasena.html') { const r = window.APD_RECUPERAR(); pon('curp', r ? r.curp : p.curp); pon('codigo', r ? r.codigo : '000000'); pon('contrasena', 'otra frase larga de prueba'); pon('contrasena2', 'otra frase larga de prueba'); }
    if (pagina === 'acceso-personal.html') { pon('usuario', 'revision.prueba'); pon('contrasena', APD.CONTRASENA_FICTICIA); }
  }

  function llena(datos) {
    if (!form) return 'Esta pantalla no tiene formulario.';
    if (pagina === 'cuenta.html') {
      const p = personaNueva();
      pon('nombre', p.nombre); pon('primer_apellido', p.primer); pon('segundo_apellido', p.segundo);
      pon('curp', p.curp); // la fecha de nacimiento y el sexo se toman de la CURP
      pon('correo', correoDe(p.curp)); pon('correo2', correoDe(p.curp)); pon('telefono', '0000000099');
      pon('contrasena', 'una frase larga de prueba'); pon('contrasena2', 'una frase larga de prueba');
      adjuntaFoto(form.querySelector('[data-campo="foto"]'));
      elige('adscrito', 'no');
    } else if (pagina === 'verificar.html') {
      pon('numero', datos.verificacion_publica[0].numero);
    } else if (pagina === 'solicitud.html') {
      if (!form.querySelector('input[name="tipo"]:checked')) elige('tipo');
      elige('adscrito', 'no'); // «Tu trabajo»: independiente
      pon('nivel_estudios', 'licenciatura'); pon('carrera', 'Biología'); elige('estatus_estudios', 'titulado'); pon('anios_experiencia', '3');
      if (!form.querySelector('input[name="factura_datos"]:checked')) elige('factura_datos', 'si'); // factura a su nombre: pide la constancia
      for (const c of form.querySelectorAll('[data-campo^="doc_"]')) if (visible(c)) adjunta(c);
    }
    marca('protesta'); marca('aviso'); marca('humano');
    return 'Formulario llenado con datos ficticios.';
  }

  /* Avanza hasta el paso pedido pulsando «Continuar»; se detiene si un paso no deja pasar. */
  async function irAlPaso(k) {
    const pasos = Array.from(form.querySelectorAll('section[data-paso]'));
    for (let vuelta = 0; vuelta < pasos.length; vuelta++) {
      const actual = pasos.findIndex((p) => !p.hidden);
      if (actual === k) return '';
      const boton = pasos[actual].querySelector(actual < k ? '[data-accion="siguiente"]' : '[data-accion="atras"]');
      if (!boton) return 'No se pudo cambiar de paso.';
      boton.click();
      await new Promise((r) => setTimeout(r, 120));
      if (pasos.findIndex((p) => !p.hidden) === actual) return 'Un dato no deja avanzar: revisa el mensaje del formulario (o llena con datos ficticios).';
    }
    return '';
  }

  /* Lo guardado en este navegador (auditoría 2026-10-18, C 1.1): lo cuenta archivos-prueba.js, que también lo borra */
  const VACIO = { cuentas: 0, envios: 0, fotos: 0, documentos: 0, borradores: 0, borradorArchivos: 0, perfiles: 0, material: 0, revisiones: 0, cotejos: 0, facturas: 0, grupos: 0, lista: 0, examenes: 0, acreditaciones: 0, otras: 0 };
  function guardado() {
    if (typeof APD_ARCHIVOS_PRUEBA === 'undefined') return Promise.resolve(VACIO);
    return APD_ARCHIVOS_PRUEBA.guardado().catch(() => VACIO);
  }
  const TEXTOS_GUARDADO = [
    ['cuentas', '1 cuenta', 'cuentas'], ['fotos', '1 fotografía de perfil', 'fotografías de perfil'],
    ['perfiles', '1 persona con cambios en «Mi perfil»', 'personas con cambios en «Mi perfil»'],
    ['envios', '1 envío de solicitud con sus documentos', 'envíos de solicitudes con sus documentos'],
    ['documentos', '1 documento cargado aparte', 'documentos cargados aparte'],
    // El borrador con sus archivos, aparte de los envíos (auditoría «intentar romperlo», F4 M6)
    ['borradores', '1 borrador de solicitud', 'borradores de solicitud'],
    ['revisiones', '1 revisión', 'revisiones'], ['cotejos', '1 cita de cotejo documental atendida', 'citas de cotejo documental atendidas'],
    ['facturas', '1 factura cargada', 'facturas cargadas'],
    ['grupos', '1 cambio en grupos o asistencia', 'cambios en grupos o asistencia'],
    ['lista', '1 pase de lista del examen', 'pases de lista del examen'], ['examenes', '1 código de examen', 'códigos de examen'],
    ['material', '1 cambio en el material de estudio', 'cambios en el material de estudio'],
    // Cancelaciones y reposiciones de credencial (sesión de trabajo del 23/10/2026)
    ['acreditaciones', '1 cancelación o paso de una reposición', 'cancelaciones o pasos de reposiciones']
  ];
  function textoGuardado(g) {
    const partes = TEXTOS_GUARDADO.filter(([k]) => g[k]).map(([k, uno, varios]) => (g[k] === 1 ? uno : `${g[k]} ${varios}`)
      + (k === 'borradores' && g.borradorArchivos ? ` con ${g.borradorArchivos === 1 ? '1 archivo' : `${g.borradorArchivos} archivos`}` : ''));
    if (!partes.length && g.otras) partes.push('otros datos de la prueba');
    return partes.length ? `${partes.slice(0, -1).join(', ')}${partes.length > 1 ? ' y ' : ''}${partes[partes.length - 1]}` : 'nada';
  }
  /* Avisos de la prueba bajo la franja, una vez por pantalla (auditoría «intentar romperlo», bloque 3): lo guardado se
     borró por la caducidad de 7 días (F4 B3; sale sólo en la primera pantalla después de borrarse) y los registros
     guardados que no se pudieron leer (F4 A6; sale mientras sigan guardados) */
  const textoDanados = (n) => (n === 1 ? '1 registro guardado no se pudo leer' : `${n} registros guardados no se pudieron leer`);
  function avisosDeLaPrueba(datos) {
    const avisos = [];
    const pon = (clave, titulo, texto) => {
      const c = APD.el('div', { class: 'aviso-prueba', 'data-aviso-prueba': clave });
      APD.pintaAviso(c, 'pend', titulo, texto, false);
      avisos.push(c);
    };
    if (APD.caducada()) pon('caducada', 'Lo guardado en esta prueba se borró', 'Pasaron más de 7 días sin usarla en este navegador: se borró lo que se había hecho y se cerró la sesión. Los casos ficticios siguen en el menú de pruebas.');
    const n = Number(datos.prueba_ignorados) || 0;
    if (n) pon('ignorados', textoDanados(n), 'Se ignoran y lo demás se ve como siempre. «Empezar de cero», en el menú de pruebas, los quita.');
    return avisos;
  }

  window.APD_PRUEBAS = {
    pagina, form, personaNueva, correoDe, llenaMigrada, llenaEntrar, llenaAcceso, irAlPaso, guardado, textoGuardado, avisosDeLaPrueba,
    llena: () => APD.cargar().then((d) => llena(d)),
    sinObligatorias: lee, ponSinObligatorias: escribe
  };
}());
