/* =========================================================
   pruebas.js · Menú de pruebas (sólo en la versión de prueba)

   Un botón fijo abre un panel con una sola vista a la vez (menú simplificado, decisión de Liber del 11/12/2026,
   maqueta en maquetas/menu-pruebas-simple/; sustituye a la de cinco bloques del 2026-10-16 y al «¿Quién?» /
   «¿En qué momento?» del 2026-10-18):
     · Estás como: quién eres y qué caso es; «Salir». Siempre arriba.
     · En esta pantalla (sólo si algo aplica): «Llenar con datos ficticios», «Ir al paso» con fichas numeradas,
       la casilla «Saltar las preguntas obligatorias» y las acciones propias de la pantalla.
     · ¿Qué quieres probar?: «Ir a una etapa del trámite», en tres pasos numerados (1. etapa, 2. situación,
       3. entrar), y «Entrar como personal de la Secretaría», por papel.
     · Más opciones de prueba (plegado): cómo responde el envío, abrir cualquier pantalla y lo guardado en este
       navegador; al lado, «Empezar de cero».

   Sólo aparece si la página tiene la franja de entorno de pruebas y el
   archivo VERSION es 0.N. Desaparece al pasar al SIA (versión 1): ahí se
   quita este archivo de las páginas, junto con el acceso simulado.
   ========================================================= */
(function () {
  'use strict';
  const CLAVE = 'apd.pruebas.sinObligatorias';
  const esPrueba = Boolean(document.querySelector('.entorno-pruebas'));
  if (!esPrueba) return;

  /* 0. Datos internos ([data-interno]): lo que calcula el sistema y va a la base no lo ve la persona; aquí se
        muestra en amarillo con su nota y, si es un campo oculto, con su valor al momento. */
  document.documentElement.classList.add('modo-pruebas');
  function refrescaInternos() {
    for (const o of document.querySelectorAll('[data-interno-valor]')) {
      const calculado = o.closest('[data-interno-texto]');
      if (calculado) { const v = calculado.dataset.internoTexto || '(faltan respuestas)'; if (o.textContent !== v) o.textContent = v; continue; }
      const i = o.closest('[data-interno]').querySelector('input[type="hidden"]');
      const v = i && i.value ? i.value : '(vacío)';
      if (o.textContent !== v) o.textContent = v; // sin cambio no se toca: el observador no se vuelve a disparar
    }
  }
  function marcaInternos() {
    for (const caja of document.querySelectorAll('[data-interno]')) {
      if (caja.querySelector(':scope > .nota-interna')) continue;
      if (caja.querySelector('input[type="hidden"]') || caja.hasAttribute('data-interno-texto')) {
        caja.prepend(APD.el('p', { class: 'etiqueta', texto: caja.dataset.internoEtiqueta || caja.dataset.campo || 'Dato interno' }));
        caja.append(APD.el('output', { class: 'interno-valor', 'data-interno-valor': '' }));
      }
      caja.append(APD.el('p', { class: 'nota-interna', texto: `Sólo en la versión de prueba; en producción no se muestra. ${caja.dataset.interno}` }));
    }
    refrescaInternos();
  }
  let pendiente = 0;
  new MutationObserver(() => { clearTimeout(pendiente); pendiente = setTimeout(marcaInternos, 50); })
    .observe(document.documentElement, { childList: true, subtree: true });
  for (const ev of ['input', 'change']) document.addEventListener(ev, () => setTimeout(refrescaInternos));
  document.addEventListener('DOMContentLoaded', marcaInternos);

  const lee = () => { try { return window.sessionStorage.getItem(CLAVE) === 'si'; } catch (e) { return false; } };
  // Devuelve si quedó guardado: sin almacenamiento, el menú lo dice en lugar de recargar sin cambio (bloque 3)
  const escribe = (v) => { try { window.sessionStorage.setItem(CLAVE, v ? 'si' : ''); return true; } catch (e) { return false; } };
  const pagina = (location.pathname.split('/').pop() || 'index.html');
  const form = document.querySelector('form[data-formkit]');

  /* 1. Sin obligatorias: se quita la marca ANTES de que arranque el núcleo (este archivo corre antes de
        DOMContentLoaded), así no se pintan asteriscos ni se exige nada. Recargar devuelve el HTML original. */
  const sinObligatorias = lee();
  if (sinObligatorias && form) {
    for (const c of document.querySelectorAll('form [data-requerido]')) c.removeAttribute('data-requerido');
    for (const c of document.querySelectorAll('form [required]')) c.removeAttribute('required');
    for (const l of document.querySelectorAll('.leyenda-oblig')) l.hidden = true;
    const main = document.querySelector('main');
    const avisoPrueba = APD.el('p', { class: 'aviso aviso-advertencia', role: 'status' }, [APD.icono('alerta'), APD.el('span', { class: 'aviso-texto', texto: 'Modo de prueba: las preguntas obligatorias están desactivadas. Los formatos y las comprobaciones de la CURP siguen activos.' })]);
    /* En las pantallas del personal el aviso va DESPUÉS de la sesión: en computadora la sesión sube a la banda de la
       cabecera con un margen negativo, y si el aviso iba antes, la sesión subía sobre el aviso y lo tapaba (13/12/2026) */
    const sesionPersonal = main && main.querySelector(':scope > [data-sesion-personal]');
    if (sesionPersonal) sesionPersonal.after(avisoPrueba);
    else if (main) main.prepend(avisoPrueba);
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
    return `Formulario llenado con la CURP de ${APD.nombreCompleto(m)}. Avanza con «Siguiente» y presiona «Crear mi cuenta» para ver cómo se activa.`;
  }
  /* «Entrar» con un caso: llena CURP y contraseña y deja presionar «Entrar» */
  function llenaEntrar(p) {
    pon('curp', p.curp); pon('contrasena', APD.CONTRASENA_FICTICIA);
    return `CURP y contraseña de ${APD.nombreCompleto(p)}. Presiona «Entrar».`;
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

  /* El recorrido del trámite (app/recorrido.js) llena con lo mismo que «Llenar con datos ficticios» */
  window.APD_PRUEBAS = { llena: () => APD.cargar().then((d) => llena(d)) };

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

  /* ----- El panel ----- */
  const { el } = APD;
  const PANTALLAS = [
    ['Público', [['index.html', 'Inicio'], ['verificar.html', 'Verificar una acreditación'], ['material.html', 'Material de estudio']]],
    ['Persona solicitante', [['cuenta.html', 'Crear cuenta'], ['entrar.html', 'Entrar'], ['tramites.html', 'Mis trámites'], ['datos.html', 'Mi perfil'], ['solicitud.html', 'Solicitud']]],
    ['Personal', [['revision.html', 'Solicitudes por revisar'], ['citas.html', 'Citas de cotejo'], ['grupos.html', 'Grupos (armar un grupo)'], ['material-personal.html', 'Material de estudio (personal)'],
      // Consulta general del trámite de una persona (sin registro asistido, decisión del 26/10/2026)
      ['ventanilla.html', 'Consultar un trámite']]],
    ['Instructor', [['asistencia.html', 'Asistencia'], ['aplicar.html', 'Aplicar el examen']]],
    // Perfil «capacitación» (ajustes del equipo, 25/10/2026): asigna instructores y confirma los grupos
    ['Instructores y Capacitación', [['capacitacion.html', 'Grupos por asignar y confirmar']]],
    // Perfil «Facturación» (bloque 3 de facturación, 13/12/2026): carga la factura después de la cita
    ['Facturación', [['facturacion.html', 'Por facturar']]],
    // Perfil «Directivo» (P201, decisión de Liber del 26/10/2026): su inicio es «Acreditaciones», con «Cancelar acreditación»
    ['Directivo', [['acreditaciones.html?perfil=directivo', 'Acreditaciones (cancelar)'], ['ventanilla.html?perfil=directivo', 'Consultar un trámite (directivo)'],
      ['capacitacion.html?perfil=directivo', 'Grupos (consulta del directivo)']]],
    // Configuración (bloque 3, 13/12/2026): la administración del sistema; capacitación, sólo horarios y lugares
    ['Administración del sistema', [['configuracion.html', 'Configuración'], ['configuracion.html?perfil=capacitacion', 'Configuración (capacitación)']]],
    ['Salón de cómputo', [['examen.html', 'Examen en línea']]]
  ];
  const NOMBRES = Object.assign({ 'revisar.html': 'Revisar una solicitud', 'cotejo.html': 'Atender una cita de cotejo', 'corregir.html': 'Cargar el documento correcto', 'grupo.html': 'Un grupo', 'acreditaciones.html': 'Acreditaciones', 'acreditacion.html': 'Una acreditación', 'factura.html': 'Cargar una factura', 'entregar.html': 'Entregar la credencial' }, Object.fromEntries(PANTALLAS.flatMap(([, l]) => l)));
  const DEL_PERSONAL = ['revision.html', 'revisar.html', 'citas.html', 'cotejo.html', 'grupos.html', 'grupo.html', 'asistencia.html', 'aplicar.html', 'material-personal.html', 'capacitacion.html', 'ventanilla.html', 'configuracion.html', 'facturacion.html', 'factura.html'];
  const LLENA = ['cuenta.html', 'solicitud.html', 'verificar.html'];           // «Llenar con datos ficticios»
  const ENVIO = ['cuenta.html', 'datos.html', 'entrar.html', 'solicitud.html']; // aceptan ?simular= (config-*.js)
  /* Mapa del trámite («Quién hace qué, fase por fase»): siempre a la mano para ubicarse (decisión 2026-10-17) */
  const MAPA = 'https://claude.ai/artifact/UzM6bcm2uZz6rKMwLTKrzc';
  const FASES = ['Cuenta y solicitud', 'Revisión en línea', 'Cotejo y pago', 'Bandeja y grupos', 'Curso y examen', 'Emisión y entrega', 'Vigencia y renovación'];
  const FASE_PANTALLA = { 'index.html': 1, 'cuenta.html': 1, 'ventanilla.html': 1, 'entrar.html': 1, 'datos.html': 1, 'solicitud.html': 1, 'revision.html': 2, 'revisar.html': 2, 'citas.html': 3, 'cotejo.html': 3, 'corregir.html': 3, 'facturacion.html': 3, 'factura.html': 3, 'grupos.html': 4, 'grupo.html': 4, 'capacitacion.html': 4, 'asistencia.html': 5, 'aplicar.html': 5, 'examen.html': 5, 'material.html': 5, 'material-personal.html': 5, 'verificar.html': 7,
    'acreditaciones.html': 7, 'acreditacion.html': 7, 'reposicion.html': 7, 'entregar.html': 6 };
  const FASE_ESTADO = { borrador: 1, enviada: 2, con_observaciones: 2, rechazada: 2, cancelada: 1, concluida_sin_atender: 2, validada_en_linea: 3,
    lista_para_curso: 4, inscrita: 4, aprobada: 5, no_acreditada: 5, sin_derecho_examen: 5, acreditada: 6 };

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
    ['revisiones', '1 revisión', 'revisiones'], ['cotejos', '1 cita de cotejo atendida', 'citas de cotejo atendidas'],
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
  /* El caso de «Entrar como» elegido en esta pestaña (sessionStorage; «Borrar lo guardado» lo quita con lo de la pestaña) */
  const CASO = 'apd.prueba.caso';
  const hayGuardado = (g) => Object.values(g).some((n) => n > 0);

  function panel(datos) {
    const dialogo = el('dialog', { class: 'menu-pruebas', 'aria-labelledby': 'menu-pruebas-titulo' });
    const estado = el('p', { class: 'menu-pruebas-estado', role: 'status' });
    const di = (t) => { estado.textContent = t; };
    const seccion = (titulo, hijos) => el('section', { class: 'menu-pruebas-seccion' }, [el('h3', { class: 'menu-pruebas-subtitulo', texto: titulo }), ...hijos.filter(Boolean)]);
    const boton = (texto, accion, clase = 'btn btn-secundario') => { const b = el('button', { type: 'button', class: clase, texto }); b.addEventListener('click', accion); return b; };
    const acciones = (...b) => el('div', { class: 'menu-pruebas-acciones' }, b.filter(Boolean));
    const ayuda = (texto) => el('p', { class: 'menu-pruebas-ayuda', texto });
    const rotulo = (texto) => el('p', { class: 'menu-pruebas-rotulo', texto });
    const TONO_NUM = { ok: 'menu-pruebas-num menu-pruebas-num-ok', pend: 'menu-pruebas-num menu-pruebas-num-pend' };
    const num = (n, tono) => el('span', { class: TONO_NUM[tono] || 'menu-pruebas-num', 'aria-hidden': 'true', texto: String(n) });
    /* Una tarea: tarjeta que se toca completa (título, ayuda y flecha) */
    const tarea = (n, titulo, texto, accion, extra, datosAttr) => {
      const b = el('button', Object.assign({ type: 'button', class: 'menu-pruebas-tarea' }, datosAttr || {}), [
        n == null ? el('span', {}) : num(n),
        el('span', {}, [el('strong', { texto: titulo }), texto ? el('span', { class: 'menu-pruebas-ayuda', texto }) : null].filter(Boolean)),
        el('span', { class: 'menu-pruebas-flecha', 'aria-hidden': 'true', texto: extra || '›' })
      ]);
      b.addEventListener('click', accion);
      return el('li', {}, [b]);
    };
    const tareas = (lis) => el('ul', { class: 'menu-pruebas-tareas' }, lis);
    const etapas = APD_CASOS_PRUEBA.porEtapa(datos);
    const papeles = APD_CASOS_PRUEBA.personal(datos);
    const casos = APD_CASOS_PRUEBA.lista(datos).flatMap((g) => g.casos);

    /* Estás como */
    const sesion = APD.leeSesion();
    const enPersonal = DEL_PERSONAL.includes(pagina);
    const persona = sesion && sesion.id ? datos.solicitante.find((p) => p.id === sesion.id) : null;
    // El caso elegido se recuerda en esta pestaña: dos casos pueden usar a la misma persona y el menú decía el primero
    // (auditoría «intentar romperlo», F4 B1); en «Crea tu cuenta» de una persona del registro anterior, el caso sale de
    // ?migrada= (F4 B2)
    const casoGuardado = (() => { try { return sessionStorage.getItem(CASO); } catch (e) { return null; } })();
    const elegido = casos.find((c) => c.clave === casoGuardado);
    const migrada = pagina === 'cuenta.html' ? new URLSearchParams(location.search).get('migrada') : null;
    const actual = enPersonal ? ((pagina === 'grupo.html' && new URLSearchParams(location.search).get('perfil') === 'capacitacion' ? casos.find((c) => c.clave === 'personal-capacitacion') : null)
      || casos.find((c) => c.pantalla && c.pantalla.split('?')[0] === pagina) || casos.find((c) => c.clave === 'personal'))
      : persona ? (elegido && elegido.persona && !elegido.migrada && elegido.persona.id === persona.id ? elegido : casos.find((c) => c.persona && !c.migrada && c.persona.id === persona.id))
        : migrada ? casos.find((c) => c.migrada && c.persona && c.persona.id === migrada) || null : null;
    // Perfil «capacitación»: su inicio y la ficha de un grupo con ?perfil=capacitacion (ajustes del equipo, 25/10/2026)
    const capacitacion = pagina === 'capacitacion.html' || (pagina === 'grupo.html' && new URLSearchParams(location.search).get('perfil') === 'capacitacion');
    const quien = capacitacion ? `${typeof APD_PERSONAL !== 'undefined' ? APD_PERSONAL.CAPACITACION.nombre : 'Patricia Ejemplo Capacitadora'} · personal, Instructores y Capacitación (asigna a la persona instructora y confirma el grupo)`
      : ['aplicar.html', 'asistencia.html'].includes(pagina) ? `Laura Ejemplo Instructora · personal, instructor (${pagina === 'aplicar.html' ? 'aplica el examen' : 'captura la asistencia'})`
      : pagina === 'examen.html' ? 'persona en el salón de cómputo (entra con su código, sin cuenta)'
      // Configuración (bloque 3): con el perfil de la dirección (administración si no se dice)
      : pagina === 'configuracion.html' && typeof APD_PERSONAL !== 'undefined'
        ? ((q) => `${q.nombre} · personal, ${q.perfil.toLowerCase()} (configuración del sistema)`)(APD_PERSONAL.quienEs(APD_PERSONAL.perfilDePrueba('administracion')))
      : ['facturacion.html', 'factura.html'].includes(pagina) ? `${typeof APD_PERSONAL !== 'undefined' ? APD_PERSONAL.FACTURACION.nombre : 'Sofía Ejemplo Facturadora'} · personal, Facturación (carga las facturas)`
      : enPersonal ? `${APD_PERSONAL_NOMBRE()} · personal, ${['citas.html', 'cotejo.html'].includes(pagina) ? 'citas de cotejo' : ['grupos.html', 'grupo.html'].includes(pagina) ? 'grupos del curso' : pagina === 'material-personal.html' ? 'material de estudio' : pagina === 'ventanilla.html' ? 'consulta de trámites' : 'revisión documental'}`
      : persona ? `${APD.nombreCompleto(persona)} · persona solicitante${persona.de_prueba ? ' (cuenta creada en la prueba)' : ''}` : 'nadie (sin sesión)';
    const etapaActual = actual && !enPersonal ? APD_CASOS_PRUEBA.etapaDe(actual.clave) : null;
    const ahora = el('div', { class: 'menu-pruebas-ahora' }, [
      el('div', { class: 'menu-pruebas-fila' }, [
        el('p', {}, [el('strong', { texto: 'Estás como: ' }), document.createTextNode(quien)]),
        enPersonal || sesion ? boton('Salir', () => { APD.cierraSesion(); location.href = 'index.html'; }, 'btn-enlace') : null
      ].filter(Boolean)),
      actual && actual.clave !== 'personal' ? ayuda(`Caso: ${actual.texto}${etapaActual ? ` (etapa ${etapaActual}, ${etapas[etapaActual - 1].titulo})` : ''}.`) : null
    ].filter(Boolean));

    /* Entrar con un caso: la sesión de su persona, su pantalla o «Crea tu cuenta» llenada con su CURP */
    function entra(c) {
      try { sessionStorage.setItem(CASO, c.clave); } catch (e) { /* sin almacenamiento: el menú dice el primer caso de la persona */ }
      if (c.pantalla) { location.href = c.pantalla; return; }
      // Del registro anterior, sin cuenta: «Crea tu cuenta» llenada con su CURP
      if (c.migrada) { APD.cierraSesion(); location.href = `cuenta.html?migrada=${encodeURIComponent(c.persona.id)}`; return; }
      // Si el navegador no deja guardar la sesión, se dice: «Mis trámites» mandaría a «Entrar» sin decir por qué (F4 M1)
      if (c.clave !== 'nueva') { if (!APD.guardaSesion({ id: c.persona.id })) { di(APD.textoNoGuardo('la sesión de prueba')); return; } location.href = 'tramites.html'; return; }
      // Persona nueva: se le crea una cuenta de prueba (con la contraseña común de prueba), guardada en este navegador.
      // Sin la regla de la CURP (validaciones.config.js) no hay CURP y no se crea (A 8.3)
      const n = personaNueva();
      if (!n.curp) { di('En esta pantalla no se puede crear la persona nueva: ve a «Inicio» y vuelve a intentarlo.'); return; }
      const id = `prueba:${n.curp}`;
      APD_ARCHIVOS_PRUEBA.guardaCuenta({ curp: n.curp, id, contrasena: APD.CONTRASENA_FICTICIA,
        persona: { nombre: n.nombre.toLocaleUpperCase('es-MX'), primer_apellido: n.primer.toLocaleUpperCase('es-MX'), segundo_apellido: n.segundo.toLocaleUpperCase('es-MX'),
          sexo: n.sexo, correo: correoDe(n.curp), telefono: '0000000099' } })
        .then(() => { if (!APD.guardaSesion({ id })) return di(APD.textoNoGuardo('la sesión de prueba')); location.href = 'tramites.html'; return null; },
          () => di(APD.textoNoGuardo('la persona nueva')));
    }

    /* ── Vistas: una a la vez dentro del diálogo (revelado progresivo) ── */
    const vista = el('div', { class: 'menu-pruebas-vista' });
    const muestra = (hijos, foco) => {
      vista.replaceChildren(...hijos.filter(Boolean));
      di('');
      const f = foco ? vista.querySelector(foco) : null;
      (f || vista.querySelector('h3, button')).focus({ preventScroll: true });
      dialogo.scrollTop = 0;
    };
    const barra = (k) => el('ol', { class: 'menu-pruebas-barra', 'aria-label': 'Pasos para ir a una etapa' }, ['Etapa', 'Situación', 'Entrar'].map((t, i) =>
      el('li', { 'aria-current': i === k ? 'step' : null }, [num(i + 1, i < k ? 'ok' : i === k ? '' : 'pend'), document.createTextNode(t)])));
    const titulo = (texto) => el('h3', { class: 'menu-pruebas-subtitulo', tabindex: '-1', texto });

    /* Paso 1: la etapa */
    function vistaEtapas() {
      muestra([
        boton('‹ Volver', vistaInicio, 'btn-enlace menu-pruebas-volver'),
        barra(0),
        el('section', { class: 'menu-pruebas-seccion' }, [
          titulo('1. ¿A qué etapa del trámite quieres ir?'),
          ayuda('Son las mismas fases de la franja de arriba de cada pantalla.'),
          tareas(etapas.filter((e) => e.casos.length).map((e) => tarea(e.n, e.titulo, null, () => vistaSituaciones(e),
            `${e.casos.length === 1 ? '1 situación' : `${e.casos.length} situaciones`} ›`, { 'data-etapa': String(e.n), 'aria-current': e.n === etapaActual ? 'true' : null })))
        ])
      ], 'h3');
    }
    /* Pasos 2 y 3: la situación y entrar */
    const textoEntrar = (c) => (c.clave === 'nueva' ? 'Entrar como persona nueva' : c.migrada ? `Crear la cuenta de ${APD.nombreCompleto(c.persona)}` : `Entrar como ${APD.nombreCompleto(c.persona)}`);
    const ayudaEntrar = (c) => (c.clave === 'nueva' ? 'Crea una cuenta de prueba y te lleva a «Mis trámites».' : c.migrada ? 'Abre «Crea tu cuenta» llenada con su CURP: al crearla se ven sus acreditaciones anteriores.' : 'Te lleva a «Mis trámites» con su sesión abierta.');
    function vistaSituaciones(e) {
      const inicial = e.casos.find((c) => actual && c.clave === actual.clave) || e.casos[0];
      const entrar = boton('', () => {
        const marcado = vista.querySelector('input[name="menu-pruebas-caso"]:checked');
        const c = marcado && e.casos.find((x) => x.clave === marcado.value);
        if (!c) { di('Elige una situación.'); return; }
        entra(c);
      }, 'btn btn-primario');
      entrar.setAttribute('data-entrar', '');
      const nota = ayuda('');
      const pinta = (c) => { entrar.textContent = textoEntrar(c); nota.textContent = ayudaEntrar(c); };
      const opciones = e.casos.map((c) => {
        const r = el('input', { type: 'radio', name: 'menu-pruebas-caso', value: c.clave, id: `menu-pruebas-caso-${c.clave}`, checked: c === inicial ? '' : null });
        r.addEventListener('change', () => pinta(c));
        // Del registro anterior: cómo están sus acreditaciones, como las ve el personal
        const acs = c.migrada ? APD.acreditacionesDe(datos, c.persona).map((a) => `${APD.TIPOS[a.tipo_acreditacion]} ${APD.vigencia(APD.situacion(datos, a), { personal: true }).texto.toLowerCase()}`).join('; ') : '';
        return el('label', { class: 'menu-pruebas-situacion', for: r.id }, [r,
          el('span', { class: 'menu-pruebas-situacion-texto' }, [
            el('strong', { texto: c.texto }),
            el('span', { class: 'menu-pruebas-quien' }, [el('span', { class: 'menu-pruebas-tipo', texto: c.tipo }),
              document.createTextNode(c.persona ? ` ${APD.nombreCompleto(c.persona)}${acs ? ` · ${acs}` : ''}` : ' Se crea al entrar')]),
            el('span', { class: 'menu-pruebas-ayuda', texto: `Qué puedes probar: ${c.prueba}` })
          ])]);
      });
      pinta(inicial);
      muestra([
        boton('‹ Cambiar de etapa', vistaEtapas, 'btn-enlace menu-pruebas-volver'),
        barra(1),
        el('section', { class: 'menu-pruebas-seccion' }, [
          titulo(`2. Etapa ${e.n}, ${e.titulo}: ¿qué situación?`),
          el('fieldset', { class: 'menu-pruebas-situaciones' }, [el('legend', { class: 'solo-lector', texto: 'Situación' }), ...opciones])
        ]),
        el('section', { class: 'menu-pruebas-seccion' }, [el('h3', { class: 'menu-pruebas-subtitulo', texto: '3. Entrar' }), acciones(entrar), nota])
      ], 'h3');
    }
    /* El personal, por papel: un toque y entra */
    function vistaPersonal() {
      muestra([
        boton('‹ Volver', vistaInicio, 'btn-enlace menu-pruebas-volver'),
        el('section', { class: 'menu-pruebas-seccion' }, [
          titulo('¿Qué tarea del personal quieres probar?'),
          ayuda('Cada una abre su pantalla con el perfil que le toca.'),
          ...papeles.map((g) => el('div', { class: 'menu-pruebas-papel' }, [
            el('h4', { class: 'menu-pruebas-grupo', texto: g.grupo }),
            tareas(g.casos.map((c) => tarea(null, c.texto, c.prueba, () => entra(c), null, { 'data-caso': c.clave, 'aria-current': actual && actual.clave === c.clave ? 'true' : null })))
          ]))
        ])
      ], 'h3');
    }

    /* El recorrido con cada uno de los cuatro cursos (decisión de Liber del 13/12/2026) */
    function vistaRecorrido() {
      const ops = window.APD_RECORRIDO.opciones(datos);
      muestra([
        boton('‹ Volver', vistaInicio, 'btn-enlace menu-pruebas-volver'),
        el('section', { class: 'menu-pruebas-seccion' }, [
          titulo('¿Con qué curso recorres el trámite?'),
          ayuda('Poda y derribo nueva empieza creando una cuenta. Los otros cursos usan una persona ficticia que ya cumple lo que piden.'),
          tareas(ops.map((o) => tarea(null, o.nombre, o.desde, o.disponible ? () => { if (!window.APD_RECORRIDO.empieza(o.curso, datos)) di(APD.textoNoGuardo('el recorrido')); } : null, null,
            { 'data-curso': o.curso, 'aria-disabled': o.disponible ? null : 'true' })))
        ])
      ], 'h3');
    }

    /* Inicio: en esta pantalla y ¿qué quieres probar? */
    const aqui = [];
    if (form && (LLENA.includes(pagina) || pagina === 'entrar.html')) {
      aqui.push(acciones(boton('Llenar con datos ficticios', () => {
        if (pagina !== 'entrar.html') { di(llena(datos)); return; }
        // «Entrar»: CURP y contraseña de una persona con trámite, para probar la pantalla misma
        const c = casos.find((x) => x.clave === 'obs-poda') || casos.find((x) => x.persona && !x.migrada);
        di(llenaEntrar(c.persona));
      }, 'btn btn-primario')));
    }
    /* Un grupo confirmado (grupo.html): la fecha simulada no avanza, así que nunca llegaría a su primer día. Aquí se
       inicia en la semana de hoy, de lunes a viernes, como lo permitiría la base (archivos-prueba.js, evento «iniciar»;
       auditoría 2026-10-18, B5; auditoría 2026-12-12, B8-01). */
    if (pagina === 'grupo.html' && typeof APD_PERSONAL !== 'undefined') {
      const folio = new URLSearchParams(location.search).get('folio');
      const g = datos.grupo.find((x) => x.folio === folio);
      if (g && g.estado === 'confirmado') {
        const c = APD.cursoDelGrupo(datos, g);
        const desde = APD_ARCHIVOS_PRUEBA.inicioSimulado(datos.fecha_corte, c ? c.dias_duracion : 1);
        aqui.push(acciones(boton('Iniciar el curso hoy (simulado)', (e) => {
          // Un doble clic no lo guarda dos veces (auditoría «intentar romperlo», bloque 2)
          const libera = APD.ocupa(e.currentTarget);
          if (!libera) return;
          APD_PERSONAL.guardaGrupo({ tipo: 'iniciar', grupo_id: g.id, por: APD_PERSONAL.REVISORA.usuario })
            .then(() => { location.href = `grupo.html?folio=${encodeURIComponent(g.folio)}`; }, () => { libera(); di('No se pudo guardar en este navegador.'); });
        })), ayuda(`El grupo pasa a «En curso» en la semana de hoy (${APD.fechaCorta(datos.fecha_corte)}): su primer día queda el ${APD.fechaCorta(desde)} en lugar del ${APD.fechaCorta(g.fecha_inicio)}, de lunes a viernes, para capturar la asistencia y aplicar el examen. En el sistema, el curso empieza en la fecha confirmada.`));
      }
    }
    /* Acciones propias de una pantalla (examen.html, aplicar.html): [texto, función async que devuelve el aviso] */
    if (typeof window.APD_PRUEBAS_AQUI === 'function') {
      aqui.push(acciones(...window.APD_PRUEBAS_AQUI(datos).map(([texto, hace]) => boton(texto, () => {
        Promise.resolve().then(hace).then((m) => di(m || 'Listo.'), () => di('No se pudo hacer en este navegador.'));
      }))));
    }
    if (form && form.querySelector('section[data-paso]')) {
      const pasos = Array.from(form.querySelectorAll('section[data-paso]'));
      const enCurso = pasos.findIndex((p) => !p.hidden);
      aqui.push(rotulo('Ir al paso'), el('ul', { class: 'menu-pruebas-pasos' }, pasos.map((p, k) => {
        const b = el('button', { type: 'button', 'data-paso': String(k + 1), 'aria-current': k === enCurso ? 'step' : null, 'aria-label': `Paso ${k + 1}: ${p.dataset.titulo}` },
          [num(k + 1, k === enCurso ? '' : 'pend'), document.createTextNode(p.dataset.titulo)]);
        b.addEventListener('click', async () => { const m = await irAlPaso(k); if (m) di(m); else dialogo.close(); });
        return el('li', {}, [b]);
      })));
    }
    /* Preguntas obligatorias: casilla, sólo donde hay preguntas obligatorias (o ya se saltaron) */
    const conRequeridas = Boolean(form && form.querySelector('[data-requerido], [required]'));
    if (conRequeridas || sinObligatorias) {
      const casilla = el('input', { type: 'checkbox', id: 'menu-pruebas-sin-obligatorias', checked: sinObligatorias ? '' : null });
      casilla.addEventListener('change', () => {
        if (!escribe(casilla.checked)) { casilla.checked = !casilla.checked; di(APD.textoNoGuardo('este ajuste')); return; }
        location.reload();
      });
      aqui.push(el('div', { class: 'menu-pruebas-casilla' }, [casilla, el('label', { for: casilla.id }, [
        document.createTextNode('Saltar las preguntas obligatorias'),
        el('span', { class: 'menu-pruebas-ayuda', texto: 'Sólo en esta pestaña. Los formatos y la CURP se siguen revisando.' })])]));
    }

    /* Más opciones (plegado): cómo responde el envío, cualquier pantalla y lo guardado */
    const mas = [];
    if (form && ENVIO.includes(pagina)) {
      const modo = new URLSearchParams(location.search).get('simular') || '';
      const url = (m) => { const u = new URL(location.href); if (m) u.searchParams.set('simular', m); else u.searchParams.delete('simular'); return u.pathname.split('/').pop() + u.search; };
      mas.push(el('div', {}, [rotulo('Cómo responde el envío de esta pantalla'), el('ul', { class: 'menu-pruebas-envio' }, [
        ['Normal', ''], ['Falla', 'error'], ['Límite de envíos', 'limite'], ['Lento', 'lento']
      ].map(([t, m]) => el('li', {}, [el('a', { href: url(m), texto: t, 'aria-current': m === modo ? 'true' : null })])))]));
    }
    mas.push(el('div', {}, [rotulo('Abrir cualquier pantalla'), el('div', { class: 'menu-pruebas-grupos' }, PANTALLAS.map(([grupo, lista]) => el('div', {}, [
      el('h4', { class: 'menu-pruebas-grupo', texto: grupo }),
      el('ul', { class: 'menu-pruebas-lista' }, lista.map(([h, t]) => el('li', {}, [el('a', { href: h, texto: t, 'aria-current': h.split('?')[0] === pagina ? 'page' : null })])))
    ])))]));
    const cuenta = el('p', {}, [el('strong', { texto: 'Guardado en este navegador: ' }), el('span', { 'data-guardado': '', texto: '…' })]);
    // Registros guardados que la mezcla no pudo leer (auditoría «intentar romperlo», F4 A6): se dicen aquí y bajo la franja
    let danados = Number(datos.prueba_ignorados) || 0;
    const borrar = boton('Borrar lo guardado', () => {
      if (typeof APD_ARCHIVOS_PRUEBA === 'undefined') return;
      // Una sola lista de borrado (C 1.2). Si la sesión era de una cuenta creada en la prueba, se cierra (C 1.4)
      const antes = APD.leeSesion();
      APD_ARCHIVOS_PRUEBA.borraTodo().then(() => {
        const cerrada = antes && !APD.leeSesion();
        di(cerrada ? 'Se borró lo guardado en este navegador y se cerró la sesión de la cuenta creada en la prueba.' : 'Se borró lo guardado en este navegador.');
        danados = 0;
        for (const a of document.querySelectorAll('[data-aviso-prueba="ignorados"]')) a.remove();
        pintaGuardado();
      }, () => di('No se pudo borrar.'));
    });
    function pintaGuardado() {
      guardado().then((g) => {
        cuenta.querySelector('[data-guardado]').textContent = textoGuardado(g) + (danados ? `; ${textoDanados(danados).toLocaleLowerCase('es-MX')}` : '');
        borrar.hidden = !hayGuardado(g) && !danados;
      });
    }
    pintaGuardado();
    mas.push(el('div', { class: 'menu-pruebas-ajuste' }, [cuenta, ayuda('Queda en este navegador aunque lo cierres.'), acciones(borrar)]));
    const empezar = boton('Empezar de cero', () => {
      const A = typeof APD_ARCHIVOS_PRUEBA === 'undefined' ? null : APD_ARCHIVOS_PRUEBA;
      const docs = A ? A.borraTodo() : Promise.resolve();
      if (A) A.borraPestana();
      APD.cierraSesion();
      docs.catch(() => {}).then(() => { location.href = 'index.html'; });
    }, 'btn-enlace');
    // El desplegable se crea una vez y conserva si está abierto al volver al inicio
    const masOpciones = el('details', { class: 'menu-pruebas-mas' }, [el('summary', { texto: 'Más opciones de prueba' }), el('div', { class: 'menu-pruebas-mas-int' }, mas)]);
    const pie = el('div', { class: 'menu-pruebas-pie' }, [masOpciones, empezar,
      ayuda('«Empezar de cero» cierra la sesión, borra lo guardado, vuelve a pedir las preguntas obligatorias y te lleva al inicio.')]);

    const textoEtapa = etapaActual ? `Ahora: etapa ${etapaActual}, ${etapas[etapaActual - 1].titulo}.` : `Entra como una persona ficticia en el momento que elijas: ${etapas.reduce((n, e) => n + e.casos.length, 0)} situaciones en ${etapas.filter((e) => e.casos.length).length} etapas.`;
    function vistaInicio() {
      muestra([
        aqui.length ? seccion(`En esta pantalla: ${NOMBRES[pagina] || 'esta pantalla'}`, aqui) : null,
        seccion('¿Qué quieres probar?', [tareas([
          tarea(null, 'Ir a una etapa del trámite', textoEtapa, vistaEtapas, null, { 'data-tarea': 'etapa' }),
          tarea(null, 'Entrar como personal de la Secretaría', 'Revisión, cotejo, grupos, instructor, directivo.', vistaPersonal, null, { 'data-tarea': 'personal' }),
          // Recorrido del trámite con una sola persona, paso por paso (pedido de Liber del 12/12/2026; app/recorrido.js)
          typeof window.APD_RECORRIDO === 'undefined' ? null : window.APD_RECORRIDO.activo()
            ? tarea(null, `Seguir el recorrido del trámite (paso ${window.APD_RECORRIDO.paso()} de ${window.APD_RECORRIDO.total})`, 'La barra de arriba dice qué papel tienes y qué hacer. «Salir», en la barra, lo termina.', () => dialogo.close(), null, { 'data-tarea': 'recorrido' })
            : tarea(null, 'Recorrer el trámite completo', 'Con una sola persona, de crear la cuenta a verificar su acreditación, en 15 pasos: en cada uno eres quien le toca (la persona, la revisión, el cotejo, facturación, la persona instructora…). Eliges el curso.', vistaRecorrido, null, { 'data-tarea': 'recorrido' })
        ].filter(Boolean))]),
        pie
      ]);
    }

    dialogo.append(
      el('div', { class: 'menu-pruebas-cabeza' }, [
        el('h2', { class: 'titulo-bloque', id: 'menu-pruebas-titulo', texto: 'Menú de pruebas' }),
        boton('Cerrar', () => dialogo.close(), 'btn-enlace')
      ]),
      ahora, vista, estado
    );
    vistaInicio();
    // Al abrir de nuevo, siempre en el inicio
    dialogo.addEventListener('close', () => { if (vista.querySelector('.menu-pruebas-volver')) vistaInicio(); });
    return dialogo;
  }

  /* Nombre de quien revisa: el perfil ficticio del personal (personal.js sólo se carga en sus pantallas) */
  function APD_PERSONAL_NOMBRE() { return typeof APD_PERSONAL !== 'undefined' ? APD_PERSONAL.REVISORA.nombre : 'María Ejemplo Revisora'; }
  /* Ubicación siempre a la vista (decisión 2026-10-17): bajo la franja de la versión de prueba, la pantalla, la fase del
     trámite (en «Mis trámites», la de la solicitud más reciente de la persona) y el enlace al mapa del trámite */
  function ubicacion(datos) {
    let n = FASE_PANTALLA[pagina] || 0;
    if (pagina === 'tramites.html') {
      const persona = APD.personaDeSesion(datos);
      const s = persona ? APD.solicitudesDe(datos, persona)[0] : null;
      n = s ? FASE_ESTADO[s.estado] || 1 : 1;
    }
    const nombre = NOMBRES[pagina] || pagina;
    return el('nav', { class: 'ubicacion-prueba', 'aria-label': 'Ubicación en el trámite (versión de prueba)' }, [
      el('p', { class: 'ubicacion-prueba-int' }, [
        el('strong', { texto: `Pantalla: ${nombre}` }),
        n ? document.createTextNode(` · Fase ${n} de 7: ${FASES[n - 1]} · `) : document.createTextNode(' · '),
        // En el examen, sin enlace: Safe Exam Browser no abre pestañas nuevas ni sitios fuera del dominio del examen
        // (ajustes del equipo, 25/10/2026: compatibilidad con Safe Exam Browser)
        pagina === 'examen.html' ? document.createTextNode('El mapa del trámite se consulta fuera del examen.')
          : el('a', { href: MAPA, target: '_blank', rel: 'noopener' }, [document.createTextNode('Ver el mapa del trámite: quién hace qué, fase por fase'),
            el('span', { class: 'solo-lector', texto: ' (se abre en otra pestaña)' })])
      ])
    ]);
  }

  /* Avisos de la prueba bajo la franja, una vez por pantalla (auditoría «intentar romperlo», bloque 3): lo guardado se
     borró por la caducidad de 7 días (F4 B3; sale sólo en la primera pantalla después de borrarse) y los registros
     guardados que no se pudieron leer (F4 A6; sale mientras sigan guardados) */
  const textoDanados = (n) => (n === 1 ? '1 registro guardado no se pudo leer' : `${n} registros guardados no se pudieron leer`);
  function avisosDeLaPrueba(datos) {
    const avisos = [];
    const pon = (clave, titulo, texto) => {
      const c = el('div', { class: 'aviso-prueba', 'data-aviso-prueba': clave });
      APD.pintaAviso(c, 'pend', titulo, texto, false);
      avisos.push(c);
    };
    if (APD.caducada()) pon('caducada', 'Lo guardado en esta prueba se borró', 'Pasaron más de 7 días sin usarla en este navegador: se borró lo que se había hecho y se cerró la sesión. Los casos ficticios siguen en el menú de pruebas.');
    const n = Number(datos.prueba_ignorados) || 0;
    if (n) pon('ignorados', textoDanados(n), 'Se ignoran y lo demás se ve como siempre. «Borrar lo guardado», en el menú de pruebas, los quita.');
    return avisos;
  }

  /* Sólo en la versión de prueba (0.N): la versión escrita en la página al construirla, la misma que muestra el
     distintivo (auditoría 2026-10-20, B6-04 y D4-03: se pedía VERSION aparte, dos veces por pantalla) */
  function monta() {
    const v = (document.querySelector('meta[name="sia-version"]') || {}).content || '';
    if (!/^0\./.test(v.trim())) return;
    APD.cargar().then((datos) => {
      const dialogo = panel(datos);
      // Caso del registro anterior elegido en el menú: «Crea tu cuenta» llega llenada con su CURP
      const migrada = new URLSearchParams(location.search).get('migrada');
      const m = migrada && pagina === 'cuenta.html' && form ? APD_CASOS_PRUEBA.migradas(datos).find((x) => x.id === migrada) : null;
      if (m) setTimeout(() => { const aviso = llenaMigrada(m); const e = dialogo.querySelector('.menu-pruebas-estado'); if (e) e.textContent = aviso; }, 300);
      const franja = document.querySelector('.entorno-pruebas');
      // Con el recorrido del trámite en curso, su barra ocupa el lugar de la ubicación (app/recorrido.js). La ubicación se
      // pone igual, oculta, para volver si el recorrido termina en otra pestaña; un recorrido guardado sin forma no cuenta
      // (auditoría 2026-12-12, B5-02 y B6-01)
      const enRecorrido = window.APD_RECORRIDO ? window.APD_RECORRIDO.activo()
        : (() => { try { return Boolean(localStorage.getItem('apd.recorrido')); } catch (e) { return false; } })();
      const ubic = ubicacion(datos);
      if (enRecorrido || document.querySelector('.recorrido')) ubic.hidden = true;
      if (franja) franja.after(ubic, ...avisosDeLaPrueba(datos));
      const abre = el('button', { type: 'button', class: 'btn btn-secundario menu-pruebas-boton', 'aria-haspopup': 'dialog', texto: 'Menú de pruebas' });
      abre.addEventListener('click', () => dialogo.showModal());
      const pie = document.querySelector('footer') || document.body;
      pie.append(abre, dialogo);
      // B1-01 (auditoría del 12/12): la barra de pasos reserva a la derecha lo que de verdad ocupa el botón fijo, medido
      // (con zoom o con letra más grande, el botón es más ancho que la reserva fija de antes)
      const reserva = () => {
        const r = abre.getBoundingClientRect();
        if (r.width) document.documentElement.style.setProperty('--reserva-menu-pruebas', `${Math.ceil(window.innerWidth - r.left) + 8}px`);
      };
      reserva();
      window.addEventListener('resize', reserva);
      if (window.ResizeObserver) new ResizeObserver(reserva).observe(abre);
    }).catch(() => { /* sin datos: no hay menú */ });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', monta); else monta();
}());
