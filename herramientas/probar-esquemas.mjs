// SEGUNDA VALIDACIÓN (servidor): regenera el esquema de cada formulario desde su HTML con la herramienta del
// Estándar de formularios del SIA y comprueba con su validar.mjs que el servidor acepta lo correcto y rechaza
// lo incorrecto, con las mismas reglas que el navegador.
//
// Uso: node herramientas/probar-esquemas.mjs <ruta-a-estandares-sia/formularios>
// Escribe db/esquemas-formularios/<formulario>.json (generados; no se editan a mano).

import { execFileSync } from 'node:child_process';
import { readFileSync, mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const estandar = process.argv[2];
if (!estandar) { console.error('Uso: node herramientas/probar-esquemas.mjs <ruta-a-estandares-sia/formularios>'); process.exit(2); }
const { validaPayload } = await import(pathToFileURL(join(estandar, 'codigo/servidor/validar.mjs')).href);
// Las cruzadas CURP ↔ nombre, apellidos y fecha, y los formatos fecha-dma y folio-fiscal, son del estándar desde la
// 1.1.0–1.3.0: ya no se suman reglas propias. Sí se suman el formato del código de examen (examen en línea) y la
// regla del perfil del dictaminador (mínimo de experiencia, limitesSegun).
await import(pathToFileURL(join(raiz, 'sitio/app/codigo-examen.js')).href);
// Formatos propios «carrera» y «numero-acreditacion» (auditoría «intentar romperlo» 2026-10-18, F1 10 y 12)
await import(pathToFileURL(join(raiz, 'sitio/app/formatos-propios.js')).href);
await import(pathToFileURL(join(raiz, 'sitio/app/perfil-academico.js')).href);
// Textos de usted de las pantallas del personal (desde la 1.3.2 todos viven en «mensajes», P95): el servidor los recibe
// igual, con validaPayload(…, { mensajes })
await import(pathToFileURL(join(raiz, 'sitio/app/mensajes-usted.js')).href);
const PERSONAL = new Set(['revisar', 'cotejo', 'examen-suspender', 'grupo-crear', 'grupo-confirmar', 'grupo-baja', 'grupo-cancelar', 'material', 'config-parametro', 'config-inhabil', 'config-falla', 'config-reduccion', 'config-cupo-curso',
  'acreditacion-cancelar', 'reposicion-acta', 'reposicion-entrega', 'factura', 'factura-quitar', 'entrega-deshacer', 'reposicion-cancelar']);
let ultimo = null;
const cfgEstandar = globalThis.FORMKIT_VALIDACIONES;
const config = { ...cfgEstandar, formatos: { ...cfgEstandar.formatos, ...globalThis.APD_FORMATOS } };

const salida = join(raiz, 'db/esquemas-formularios');
mkdirSync(salida, { recursive: true });
const esquema = {};
// La reposición de la credencial (persona; P140, sesión de trabajo del 23/10/2026)
// El cotejo lleva además el diálogo de BLOQUEAR (auditoría C8, D4), con su propio esquema: sólo su formulario principal
const soloCotejo = join(mkdtempSync(join(tmpdir(), 'cotejo-')), 'cotejo.html');
writeFileSync(soloCotejo, readFileSync(join(raiz, 'sitio/cotejo.html'), 'utf8').replace(/\s*<dialog class="dialogo dialogo-confirma" id="dlg-bloquear"[\s\S]*?<\/dialog>/, ''));
// Las pantallas de entrada las pinta el estándar de acceso (28/12/2026): su esquema sale de una plantilla con los mismos campos
const DE_ACCESO = ['entrar', 'recuperar', 'nueva-contrasena'];
for (const f of ['cuenta', 'entrar', 'recuperar', 'nueva-contrasena', 'solicitud', 'verificar', 'revisar', 'cotejo', 'corregir', 'reposicion']) {
  execFileSync('node', [join(estandar, 'herramientas/esquema-desde-html.mjs'), f === 'cotejo' ? soloCotejo : DE_ACCESO.includes(f) ? join(raiz, 'herramientas/plantillas/acceso', `${f}.html`) : join(raiz, 'sitio', `${f}.html`), join(salida, `${f}.json`)]);
  esquema[f] = JSON.parse(readFileSync(join(salida, `${f}.json`), 'utf8'));
}
// «Mi perfil» tiene un formulario por parte (contacto y fotografía; la adscripción va en la solicitud desde el 2026-12-11): cada uno con su esquema, como
// cada parte se guarda por separado en la API
const perfilHtml = readFileSync(join(raiz, 'sitio/datos.html'), 'utf8');
const temporal = mkdtempSync(join(tmpdir(), 'perfil-'));
for (const parte of ['contacto', 'foto']) {
  const m = perfilHtml.match(new RegExp(`<form id="form-${parte}"[\\s\\S]*?</form>`));
  const html = join(temporal, `${parte}.html`);
  writeFileSync(html, `<!DOCTYPE html><html lang="es-MX"><body>${m[0]}</body></html>`);
  execFileSync('node', [join(estandar, 'herramientas/esquema-desde-html.mjs'), html, join(salida, `perfil-${parte}.json`)]);
  esquema[`perfil-${parte}`] = JSON.parse(readFileSync(join(salida, `perfil-${parte}.json`), 'utf8'));
}
rmSync(join(salida, 'datos.json'), { force: true });
// Examen en línea (entrar con su código; suspender un examen): páginas de un solo formulario, que la herramienta del
// estándar lee completas (desde la 1.3.3 sólo cuenta lo que está dentro del <form>, P90).
for (const [archivo, nombre] of [['examen.html', 'examen-entrar'], ['aplicar.html', 'examen-suspender']]) {
  execFileSync('node', [join(estandar, 'herramientas/esquema-desde-html.mjs'), join(raiz, 'sitio', archivo), join(salida, `${nombre}.json`)]);
  esquema[nombre] = JSON.parse(readFileSync(join(salida, `${nombre}.json`), 'utf8'));
}
// Un grupo (bloque 53): confirmar, dar de baja y cancelar están en la misma página; se toma cada formulario por su id. La
// base revisa además cupos, anticipación, curso y organización (apd.grupo_cambio, apd.inscripcion_alta).
// Crear un grupo (bloque 74): desde el 24/10/2026, el paso a paso de «Grupos» (grupos.html, formulario «armar»; antes
// «Programar un curso», programar.html, formulario «programar»): el curso (paso 1, de la lista de los cuatro), el primer
// día (paso 2, de la semana elegida), el tipo de grupo (paso 3) y el instructor (paso 4), obligatorio sólo para
// confirmar; la hora de entrada no se elige: la API la toma del parámetro curso_hora_entrada (24/10/2026) (la API y la base lo exigen: datos_para_confirmar; «Por asignar» deja el instructor vacío, P92).
// Elegir a las personas es una acción sobre una lista (apd.inscripcion_alta). Programar un grupo que ya existe usa
// grupo-confirmar.
// Material de estudio del personal (auditoría 2026-10-18, A 8.7): un solo formulario para agregar, editar y reemplazar;
// «modo» lo calcula la API por la ruta (alta o cambio), como aquí el caso con `_modo`.
for (const [archivo, id, nombre] of [['grupos.html', 'armar', 'grupo-crear'], ['grupo.html', 'confirmar', 'grupo-confirmar'], ['grupo.html', 'baja', 'grupo-baja'], ['grupo.html', 'cancelar', 'grupo-cancelar'],
  ['material-personal.html', 'form-material', 'material'],
  // Configuración (bloque 3, 13/12/2026): cambiar un valor y agregar un día inhábil. La base revisa además el perfil, el
  // nivel, la forma del valor y el fundamento del nivel B (apd.parametro_cambio, apd.dia_inhabil_cambio).
  ['configuracion.html', 'form-parametro', 'config-parametro'], ['configuracion.html', 'form-inhabil', 'config-inhabil'], ['configuracion.html', 'form-falla', 'config-falla'], ['configuracion.html', 'form-reduccion', 'config-reduccion'], ['configuracion.html', 'form-cupo-curso', 'config-cupo-curso'],
  // Ficha de una acreditación (sesión de trabajo del 23/10/2026): cancelarla (P120), revisar el acta y entregar la credencial
  // repuesta (P140). La base revisa además el perfil, la vigencia y el paso de la reposición (apd.acreditacion_cambio,
  // apd.reposicion_cambio).
  ['acreditacion.html', 'cancelar', 'acreditacion-cancelar'], ['atender-reposicion.html', 'acta', 'reposicion-acta'], ['atender-reposicion.html', 'entrega', 'reposicion-entrega'],
  // «Cargar la factura» (perfil facturación; bloque 3 de facturación, 13/12/2026) y las salidas del repaso de la auditoría C8
  // (23/12/2026): quitarla, deshacer una entrega y cancelar una reposición
  ['factura.html', 'factura', 'factura'], ['factura.html', 'quitar-factura', 'factura-quitar'],
  ['acreditacion.html', 'deshacer-entrega', 'entrega-deshacer'], ['atender-reposicion.html', 'cancelar-reposicion', 'reposicion-cancelar'],
  // Excepciones del trámite (auditoría C8, 20/12/2026): cancelar la solicitud, la persona y el personal. La base revisa
  // además a quién pertenece, hasta cuándo cancela la persona y el estado (apd.solicitud_cambio).
  ['tramites.html', 'cancelar-solicitud', 'solicitud-cancelar'], ['ventanilla.html', 'cancelar-personal', 'solicitud-cancelar-personal'], ['ventanilla.html', 'reprogramar', 'cita-reprogramar'],
  ['ventanilla.html', 'reabrir', 'solicitud-reabrir'], ['ventanilla.html', 'desbloquear', 'cuenta-desbloquear'],
  ['cotejo.html', 'bloquear', 'cita-bloquear']]) {
  const m = readFileSync(join(raiz, 'sitio', archivo), 'utf8').match(new RegExp(`<form id="${id}"[\\s\\S]*?</form>`));
  const html = join(temporal, `${nombre}.html`);
  writeFileSync(html, `<!DOCTYPE html><html lang="es-MX"><body>${m[0]}</body></html>`);
  execFileSync('node', [join(estandar, 'herramientas/esquema-desde-html.mjs'), html, join(salida, `${nombre}.json`)]);
  esquema[nombre] = JSON.parse(readFileSync(join(salida, `${nombre}.json`), 'utf8'));
}

let fallas = 0;
const meta = { trampa: '', ms_en_formulario: 90000, idempotencia: 'prueba' };
const pdf = (n) => ({ nombre: `${n}.pdf`, size: 200000, type: 'application/pdf', campo: n });
// Como lo hará la API: los datos que calcula la página (data-auxiliar) no se reciben; el servidor los calcula con
// validaPayload(…, { auxiliares }) (estándar 1.1.0). `calcula` devuelve todos los de un formulario a partir de lo
// recibido y del contexto que tendrá la API en la base (el caso lo indica en claves que empiezan con «_»):
//   · solicitud: tramite = tipo + modalidad; la modalidad la decide la base por el historial (`_modalidad`); la situación
//     de la licenciatura sólo se pregunta en dictaminador (pedir_situacion; sesión de trabajo del 23/10/2026).
function calcula(form, d, ctx) {
  d = { ...d, ...ctx };
  if (form === 'solicitud') {
    return { tramite: d.tipo ? `${d.tipo}_${d._modalidad || 'nueva'}` : '',
      pedir_situacion: d.tipo === 'dictaminador' && d.nivel_estudios === 'licenciatura' ? 'si' : 'no' };
  }
  // Revisión documental del personal (etapa 2): el servidor calcula los auxiliares con la base (perfil de la
  // solicitud y documentos cargados) y con las decisiones recibidas, igual que app/revisar.js. El caso indica
  // el perfil en `_perfil` y los documentos cargados en `_cargados`.
  if (form === 'revisar') {
    const perfil = d._perfil || 'no_aplica';
    const cargados = d._cargados || [];
    const rechazo = (perfil === 'por_clasificar' && d.clasificacion === 'no_afin') || (perfil === 'no_cumple' && d.comprobante_confirma === 'si');
    d.perfil_revision = perfil;
    // Aceptados en una revisión anterior (`_previos`): no se vuelven a decidir, salvo que llegue su decisión (reabierto)
    const previos = d._previos || [];
    const decide = (k) => !previos.includes(k) || d[`decision_${k}`] !== undefined;
    for (const k of REQUISITOS_EN_LINEA) {
      d[`revisar_${k}`] = !rechazo && cargados.includes(k) ? 'si' : 'no';
      d[`decidir_${k}`] = !rechazo && cargados.includes(k) && decide(k) ? 'si' : 'no';
    }
    const decisiones = cargados.map((k) => (decide(k) ? d[`decision_${k}`] : 'aceptado'));
    const perfilListo = perfil === 'por_clasificar' ? Boolean(d.clasificacion) : perfil === 'no_cumple' ? Boolean(d.comprobante_confirma) : true;
    d.resultado = rechazo ? 'rechazada' : decisiones.includes('con_observacion') ? 'con_observaciones' : decisiones.every(Boolean) && perfilListo ? 'validada' : '';
  }
  // Cotejo presencial (personal): el servidor calcula los auxiliares con la cita (en pausa o no, inasistencias
  // anteriores) y los documentos cargados, igual que app/cotejo.js. El caso indica los documentos cargados en
  // `_cargados`, los que quedaron en pausa en `_pausa` y las inasistencias anteriores en `_inasistencias`.
  if (form === 'cotejo') {
    const cargados = d._cargados || [];
    const pausa = d._pausa || null;
    const inasistencias = d._inasistencias || 0;
    const presente = pausa ? 'si' : d.se_presento;
    const ident = pausa ? 'misma' : d.identidad;
    const conDocs = presente === 'si' && ident !== 'no_es';
    const aCotejar = cargados.filter((k) => !pausa || pausa.includes(k));
    const noCoinciden = aCotejar.filter((k) => d[`coincide_${k}`] === 'no').length;
    d.pedir_llegada = pausa ? 'no' : 'si';
    d.pedir_identidad = presente === 'si' && !pausa ? 'si' : 'no';
    d.pedir_documentos = conDocs ? 'si' : 'no';
    for (const k of REQUISITOS_EN_LINEA) d[`cotejar_${k}`] = conDocs && aCotejar.includes(k) ? 'si' : 'no';
    d.pedir_hoy = conDocs && noCoinciden ? 'si' : 'no';
    d.pedir_pago = conDocs && !noCoinciden ? 'si' : 'no';
    d.resultado = presente === 'no' ? (inasistencias >= 1 ? 'cerrar' : 'no_se_presento')
      : presente !== 'si' ? '' : ident === 'no_es' ? 'no_es_la_persona'
        : noCoinciden ? ({ si: 'pausa', no: 'con_observaciones' }[d.hoy_documento] || '') : ({ si: 'terminado', no: 'otra_cita' }[d.pago] || '');
  }
  // Material de estudio: agregar (nuevo), editar sus datos o reemplazar su archivo; lo decide la ruta de la API (`_modo`)
  if (form === 'material') d.modo = d._modo || 'nuevo';
  // Configuración: la clave y el nivel los pone la página según el valor elegido (`_clave`, `_nivel`)
  if (form === 'config-parametro') { d.nivel = d._nivel || 'A'; d.clave = d._clave || ''; }
  if (form === 'config-cupo-curso') d.curso = d._curso || '';
  if (form === 'config-reduccion') d.modo = d._modo || 'nueva';
  // Corrección del mismo día (persona): sólo los documentos que quedaron en pausa (`_pausa`)
  if (form === 'corregir') {
    const pausa = d._pausa || [];
    for (const k of REQUISITOS_EN_LINEA) d[`cargar_${k}`] = pausa.includes(k) ? 'si' : 'no';
  }
  return d; // las claves que no son datos calculados del esquema no se leen
}
const auxiliaresDe = (form, ctx) => Object.fromEntries(Object.entries(esquema[form].campos || {})
  .filter(([, c]) => c.tipo === 'auxiliar').map(([n]) => [n, (datos) => calcula(form, datos, ctx)[n]]));
// El mínimo de experiencia según el perfil (data-min-segun="experiencia"), con la misma regla de la página
const limitesSegun = { experiencia: (r) => globalThis.APD_PERFIL_ACADEMICO.minimoExperiencia(ficticiosPerfil, r) };
const REQUISITOS_EN_LINEA = ['identificacion_oficial', 'comprobante_domicilio', 'constancia_situacion_fiscal', 'comprobante_estudios', 'curriculum_vitae', 'comprobantes_experiencia'];
// El catálogo cerrado de alcaldías, como lo tendrá la API (el mismo que genera construir-sitio.mjs)
const orgs = JSON.parse(readFileSync(join(raiz, 'datos/ficticios.json'), 'utf8')).organizacion;
const ficticios = JSON.parse(readFileSync(join(raiz, 'datos/ficticios.json'), 'utf8'));
const catalogos = { empresas: { filas: orgs.filter((o) => o.tipo === 'privada').map((o) => o.nombre), fuente: 'apd.organizacion', es_ficticio: true }, carreras: { filas: ficticios.carrera.map((c) => c.nombre), fuente: 'apd.carrera', es_ficticio: true } };
const ficticiosPerfil = ficticios;
// Los archivos llegan sólo en payload.archivos: desde la 1.1.0 el servidor ya no necesita su número en `datos` (P46).
function caso(nombre, form, datos, espera, archivos = []) {
  const ctx = Object.fromEntries(Object.entries(datos).filter(([k]) => k.startsWith('_')));
  const recibido = Object.fromEntries(Object.entries(datos).filter(([k, v]) => !k.startsWith('_') && v !== undefined
    && !(esquema[form].campos[k] && esquema[form].campos[k].tipo === 'archivos')));
  const r = validaPayload({ datos: recibido, archivos, meta }, esquema[form], { config, catalogos, auxiliares: auxiliaresDe(form, ctx), limitesSegun,
    mensajes: PERSONAL.has(form) ? globalThis.APD_MENSAJES_USTED : undefined });
  ultimo = r;
  const campos = r.errores.map((e) => e.campo);
  const ok = espera === true ? r.ok : !r.ok && espera.every((c) => campos.includes(c)) && campos.every((c) => espera.includes(c));
  console.log(`${ok ? 'BIEN' : 'MAL '}  ${nombre}${ok ? '' : ` → ${JSON.stringify([...new Set(campos)])}`}`);
  if (!ok) fallas++;
}

const ALFABETO = '0123456789ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';
const conDigito = (b) => { let s = 0; for (let i = 0; i < 17; i++) s += ALFABETO.indexOf(b[i]) * (18 - i); return b + String((10 - (s % 10)) % 10); };
const curpNadia = conDigito(globalThis.FORMKIT_VALIDACIONES.prefijoCurp({ nombre: 'Nadia', primer: 'Ejemplo', segundo: 'Simulado' }, '1999-12-30', 'M', 'NE') + '0');
const cuenta = { nombre: 'Nadia', primer_apellido: 'Ejemplo', segundo_apellido: 'Simulado', fecha_nacimiento: '30/12/1999', curp: curpNadia, correo: 'nadia@ejemplo.local', correo2: 'nadia@ejemplo.local', telefono: '5500000077', contrasena: 'una frase larga de prueba', contrasena2: 'una frase larga de prueba', aviso: 'si', humano: 'si' };
const foto = (nombre = 'foto.jpg', type = 'image/jpeg') => [{ nombre, size: 180000, type, campo: 'foto' }];
caso('Cuenta completa con su fotografía se acepta', 'cuenta', cuenta, true, foto());
caso('Cuenta sin fotografía de frente se rechaza', 'cuenta', cuenta, ['foto']);
caso('Cuenta con la fotografía en PDF se rechaza', 'cuenta', cuenta, ['foto'], foto('foto.pdf', 'application/pdf'));
caso('Cuenta: CURP con dígito incorrecto y correo sin confirmar se rechazan', 'cuenta', { ...cuenta, curp: curpNadia.slice(0, 17) + ((Number(curpNadia[17]) + 1) % 10), correo2: 'otra@ejemplo.local' }, ['curp', 'correo2'], foto());
caso('Cuenta: una CURP ajena (de otro nombre) se rechaza', 'cuenta', { ...cuenta, nombre: 'Pedro', primer_apellido: 'López' }, ['curp'], foto());
caso('Cuenta: otro segundo apellido se rechaza', 'cuenta', { ...cuenta, segundo_apellido: 'Muestra' }, ['curp'], foto());
const curpUriel = conDigito(globalThis.FORMKIT_VALIDACIONES.prefijoCurp({ nombre: 'Uriel', primer: 'Ejemplo', segundo: '' }, '1988-04-09', 'H', 'NE') + '0');
caso('Cuenta sin segundo apellido se acepta', 'cuenta', { ...cuenta, nombre: 'Uriel', segundo_apellido: '', fecha_nacimiento: '09/04/1988', curp: curpUriel }, true, foto());
caso('Cuenta: dejar vacío el segundo apellido con una CURP que sí lo tiene se rechaza', 'cuenta', { ...cuenta, segundo_apellido: '' }, ['curp'], foto());
caso('Cuenta: otra fecha de nacimiento se rechaza', 'cuenta', { ...cuenta, fecha_nacimiento: '31/12/1999' }, ['curp'], foto());
caso('Cuenta: sin fecha de nacimiento se rechaza', 'cuenta', { ...cuenta, fecha_nacimiento: '' }, ['fecha_nacimiento'], foto());
caso('Cuenta: contraseña corta se rechaza', 'cuenta', { ...cuenta, contrasena: 'corta', contrasena2: 'corta' }, ['contrasena', 'contrasena2'], foto());
caso('Cuenta: sin aviso de privacidad se rechaza', 'cuenta', { ...cuenta, aviso: '' }, ['aviso'], foto());
// La cuenta ya no recibe la adscripción (decisión 2026-12-11): se responde en cada solicitud
caso('Cuenta: la adscripción ya no es un campo de la cuenta', 'cuenta', { ...cuenta, adscrito: 'no' }, ['adscrito'], foto());

// Solicitud: lo obligatorio depende del trámite elegido, con una sola condición por bloque
const docs = (t, lista) => Object.fromEntries(lista.map((r) => [`doc_${t}_${r}`, `${r}.pdf`]));
// «No soy un programa automático» ya no va en la solicitud: se marca al crear la cuenta (decisión 13 a, auditoría
// 2026-10-20, C3-03)
// La adscripción se responde en cada solicitud (decisión 2026-12-11)
const base = { protesta: 'si', aviso: 'si', nivel_estudios: 'preparatoria', adscrito: 'no', factura_datos: 'si' };
const podaNueva = ['identificacion_oficial', 'comprobante_domicilio', 'constancia_situacion_fiscal'];
caso('Solicitud poda nueva con sus 3 documentos se acepta', 'solicitud', { ...base, tipo: 'poda', ...docs('poda_nueva', podaNueva) }, true, podaNueva.map((r) => pdf(`doc_poda_nueva_${r}`)));
// Factura con datos fiscales o a público en general (decisión de Liber del 11/12/2026): la constancia sólo en el primer caso
const sinConstancia = podaNueva.filter((r) => r !== 'constancia_situacion_fiscal');
caso('Solicitud sin decir cómo quiere su factura se rechaza', 'solicitud', { ...base, factura_datos: undefined, tipo: 'poda', ...docs('poda_nueva', sinConstancia) }, ['factura_datos'], sinConstancia.map((r) => pdf(`doc_poda_nueva_${r}`)));
caso('Factura a público en general: se acepta sin la constancia de situación fiscal', 'solicitud', { ...base, factura_datos: 'no', tipo: 'poda', ...docs('poda_nueva', sinConstancia) }, true, sinConstancia.map((r) => pdf(`doc_poda_nueva_${r}`)));
caso('Factura con sus datos fiscales: sin la constancia se rechaza', 'solicitud', { ...base, factura_datos: 'si', tipo: 'poda', ...docs('poda_nueva', sinConstancia) }, ['doc_poda_nueva_constancia_situacion_fiscal'], sinConstancia.map((r) => pdf(`doc_poda_nueva_${r}`)));
caso('Factura a público en general en renovación: no pide nada más', 'solicitud', { ...base, factura_datos: 'no', tipo: 'poda', _modalidad: 'renovacion' }, true);
caso('Solicitud con un documento en JPG se rechaza: sólo PDF', 'solicitud', { ...base, tipo: 'poda', ...docs('poda_nueva', podaNueva) }, ['doc_poda_nueva_comprobante_domicilio'],
  podaNueva.map((r) => (r === 'comprobante_domicilio' ? { nombre: 'domicilio.jpg', size: 200000, type: 'image/jpeg', campo: 'doc_poda_nueva_comprobante_domicilio' } : pdf(`doc_poda_nueva_${r}`))));
// Poda nueva reutiliza identificación y domicilio ya aceptados (ficha D2, 14/12/2026): el formulario no los exige; la base
// los exige con faltan_documentos_previos cuando es la primera vez
caso('Solicitud poda nueva sin documentos pide sólo la constancia (identificación y domicilio, «si aplica»)', 'solicitud', { ...base, tipo: 'poda' }, ['doc_poda_nueva_constancia_situacion_fiscal']);
// Identificación y domicilio se reutilizan de su poda (P224): el formulario no los exige; la base, sólo si no tiene uno aceptado
caso('Solicitud dictaminador nueva sin perfil ni documentos pide perfil y sus 4 documentos propios', 'solicitud', { ...base, nivel_estudios: undefined, tipo: 'dictaminador' },
  ['nivel_estudios', 'anios_experiencia', ...['constancia_situacion_fiscal', 'comprobante_estudios', 'curriculum_vitae', 'comprobantes_experiencia'].map((r) => `doc_dictaminador_nueva_${r}`)]);
caso('Solicitud poda renovación pide sólo la constancia de situación fiscal (lo demás es «si aplica»)', 'solicitud', { ...base, tipo: 'poda', _modalidad: 'renovacion' }, ['doc_poda_renovacion_constancia_situacion_fiscal']);
// Perfil del dictaminador: carrera y situación sólo desde licenciatura
const dictRenov = { ...base, tipo: 'dictaminador', _modalidad: 'renovacion', anios_experiencia: '3', doc_dictaminador_renovacion_constancia_situacion_fiscal: 'c.pdf' };
const csf = [pdf('doc_dictaminador_renovacion_constancia_situacion_fiscal')];
// La experiencia sólo se pide en la primera vez (decisión 2026-10-18): sus casos van con dictaminador nueva
const dictSeis = ['identificacion_oficial', 'comprobante_domicilio', 'constancia_situacion_fiscal', 'comprobante_estudios', 'curriculum_vitae', 'comprobantes_experiencia'];
const dictNueva = { ...base, tipo: 'dictaminador', ...docs('dictaminador_nueva', dictSeis) };
const seisDocs = dictSeis.map((r) => pdf(`doc_dictaminador_nueva_${r}`));
caso('Perfil: licenciatura pide carrera y situación de los estudios', 'solicitud', { ...dictRenov, nivel_estudios: 'licenciatura' }, ['carrera', 'estatus_estudios'], csf);
caso('Perfil: carrera técnica pide cuál, no la carrera ni la situación', 'solicitud', { ...dictRenov, nivel_estudios: 'tecnica', anios_experiencia: '5' }, ['carrera_tecnica'], csf);
caso('Perfil: carrera técnica escrita, sin catálogo, con cinco años se acepta', 'solicitud', { ...dictRenov, nivel_estudios: 'tecnica', carrera_tecnica: 'Técnico forestal', anios_experiencia: '5' }, true, csf);
// Mínimo de experiencia según el perfil (data-min-segun, estándar 1.1.0, P61): el servidor lo calcula con la misma regla
caso('Experiencia: con carrera técnica, tres años se rechazan (se piden cinco)', 'solicitud', { ...dictNueva, nivel_estudios: 'tecnica', carrera_tecnica: 'Técnico forestal', anios_experiencia: '3' }, ['anios_experiencia'], seisDocs);
caso('Experiencia: titulada en Biología, dos años se aceptan', 'solicitud', { ...dictNueva, nivel_estudios: 'licenciatura', carrera: 'Biología', estatus_estudios: 'titulado', anios_experiencia: '2' }, true, seisDocs);
caso('Experiencia fuera de rango se rechaza', 'solicitud', { ...dictNueva, nivel_estudios: 'licenciatura', carrera: 'Biología', estatus_estudios: 'titulado', anios_experiencia: '80' }, ['anios_experiencia'], seisDocs);
// Un dato que calcula la página no se recibe: si el navegador lo manda, el envío se rechaza (estándar 1.1.0)
caso('Solicitud: el curso calculado enviado por el navegador se rechaza', 'solicitud', { ...dictRenov, nivel_estudios: 'tecnica', carrera_tecnica: 'Técnico forestal', anios_experiencia: '5', tramite: 'poda_nueva' }, ['tramite'], csf);
// En poda no se pregunta la situación de la licenciatura (sesión de trabajo del 23/10/2026): sólo la carrera
caso('Poda: licenciatura pide la carrera, no su situación (sesión del 23/10)', 'solicitud', { ...base, tipo: 'poda', _modalidad: 'renovacion', nivel_estudios: 'licenciatura', doc_poda_renovacion_constancia_situacion_fiscal: 'c.pdf' }, ['carrera'], [pdf('doc_poda_renovacion_constancia_situacion_fiscal')]);
caso('Poda: con licenciatura y su carrera se acepta sin la situación (sesión del 23/10)', 'solicitud', { ...base, tipo: 'poda', _modalidad: 'renovacion', nivel_estudios: 'licenciatura', carrera: 'Biología', doc_poda_renovacion_constancia_situacion_fiscal: 'c.pdf' }, true, [pdf('doc_poda_renovacion_constancia_situacion_fiscal')]);
caso('Dictaminador: licenciatura sigue pidiendo su situación (sesión del 23/10)', 'solicitud', { ...dictNueva, nivel_estudios: 'licenciatura', carrera: 'Biología', anios_experiencia: '5' }, ['estatus_estudios'], seisDocs);
caso('Poda: sin nivel de estudios se rechaza', 'solicitud', { ...base, nivel_estudios: undefined, tipo: 'poda', _modalidad: 'renovacion', doc_poda_renovacion_constancia_situacion_fiscal: 'c.pdf' }, ['nivel_estudios'], [pdf('doc_poda_renovacion_constancia_situacion_fiscal')]);
caso('Posgrado: no se pregunta la situación del grado (se asume la licenciatura titulada)', 'solicitud', { ...dictRenov, nivel_estudios: 'doctorado', carrera: 'Biología', anios_experiencia: '2' }, true, csf);
caso('Perfil: una carrera que no está en la lista se acepta (la clasifica la Secretaría)', 'solicitud', { ...dictRenov, nivel_estudios: 'maestria', carrera: 'Gestión Ambiental Urbana', estatus_estudios: 'en_curso', anios_experiencia: '5' }, true, csf);
caso('Perfil: un nivel que no existe se rechaza', 'solicitud', { ...dictRenov, nivel_estudios: 'posdoctorado' }, ['nivel_estudios'], csf);
caso('Solicitud sin la declaración bajo protesta de decir verdad se rechaza', 'solicitud', { ...base, protesta: undefined, tipo: 'poda', _modalidad: 'renovacion', doc_poda_renovacion_constancia_situacion_fiscal: 'c.pdf' }, ['protesta'], [pdf('doc_poda_renovacion_constancia_situacion_fiscal')]);
caso('Solicitud con una acreditación que no existe se rechaza', 'solicitud', { ...base, tipo: 'otra' }, ['tipo']);
caso('Renovación de dictaminador: no vuelve a pedir los años de experiencia', 'solicitud', { ...dictRenov, nivel_estudios: 'tecnica', carrera_tecnica: 'Técnico forestal', anios_experiencia: '' }, true, csf);

// Sin registro asistido (decisión de Liber del 26/10/2026): la solicitud ya no tiene la marca de lectura del personal ni
// el auxiliar «asistido»; la persona siempre hace sus declaraciones
caso('Sin registro asistido: la marca de lectura del personal ya no es un campo de la solicitud', 'solicitud', { ...base, tipo: 'poda', ...docs('poda_nueva', podaNueva), lectura_aceptada: 'si' }, ['lectura_aceptada'], podaNueva.map((r) => pdf(`doc_poda_nueva_${r}`)));

// Adscripción (en la solicitud desde el 2026-12-11; antes en la cuenta y en «Mi perfil»): según el tipo, su pregunta; lo
// que depende de una respuesta se oculta con ella
const conFoto = podaNueva.map((r) => pdf(`doc_poda_nueva_${r}`));
const cta = (extra) => ({ ...base, tipo: 'poda', ...docs('poda_nueva', podaNueva), ...extra });
caso('Solicitud: sin decir si trabaja para alguien se rechaza', 'solicitud', cta({ adscrito: '' }), ['adscrito'], conFoto);
caso('Solicitud: adscrita sin decir el tipo se rechaza', 'solicitud', cta({ adscrito: 'si' }), ['tipo_adscripcion'], conFoto);
caso('Solicitud: empresa sin nombre se rechaza', 'solicitud', cta({ adscrito: 'si', tipo_adscripcion: 'privada' }), ['empresa_nombre'], conFoto);
caso('Solicitud: empresa con su nombre se acepta', 'solicitud', cta({ adscrito: 'si', tipo_adscripcion: 'privada', empresa_nombre: 'Jardines Ejemplo del Norte, S.A. de C.V.' }), true, conFoto);
caso('Solicitud: SEDEMA sin su Dirección General se rechaza', 'solicitud', cta({ adscrito: 'si', tipo_adscripcion: 'dependencia_cdmx', dependencia_cdmx: 'sedema' }), ['direccion_sedema'], conFoto);
caso('Solicitud: SEDEMA con su Dirección General se acepta', 'solicitud', cta({ adscrito: 'si', tipo_adscripcion: 'dependencia_cdmx', dependencia_cdmx: 'sedema', direccion_sedema: 'dgcorenadr' }), true, conFoto);
caso('Solicitud: otra dependencia de la Ciudad sin su nombre se rechaza', 'solicitud', cta({ adscrito: 'si', tipo_adscripcion: 'dependencia_cdmx', dependencia_cdmx: 'otro' }), ['dependencia_cdmx_otra'], conFoto);
caso('Solicitud: una alcaldía fuera del catálogo se rechaza', 'solicitud', cta({ adscrito: 'si', tipo_adscripcion: 'alcaldia', alcaldia: 'Alcaldía Inventada' }), ['alcaldia'], conFoto);
caso('Solicitud: una alcaldía de la lista se acepta', 'solicitud', cta({ adscrito: 'si', tipo_adscripcion: 'alcaldia', alcaldia: 'tlahuac' }), true, conFoto);
caso('Solicitud: institución educativa sin decir cuál se rechaza', 'solicitud', cta({ adscrito: 'si', tipo_adscripcion: 'educativa' }), ['institucion_educativa'], conFoto);
caso('Solicitud: UNAM se acepta', 'solicitud', cta({ adscrito: 'si', tipo_adscripcion: 'educativa', institucion_educativa: 'unam' }), true, conFoto);
caso('Solicitud: Universidad Autónoma Chapingo se acepta (sesión del 23/10)', 'solicitud', cta({ adscrito: 'si', tipo_adscripcion: 'educativa', institucion_educativa: 'chapingo' }), true, conFoto);
caso('Solicitud: otra institución educativa sin su nombre se rechaza', 'solicitud', cta({ adscrito: 'si', tipo_adscripcion: 'educativa', institucion_educativa: 'otro' }), ['institucion_educativa_otra'], conFoto);
caso('Solicitud: la Dirección General «otro» ya no existe y se rechaza', 'solicitud', cta({ adscrito: 'si', tipo_adscripcion: 'dependencia_cdmx', dependencia_cdmx: 'sedema', direccion_sedema: 'otro' }), ['direccion_sedema'], conFoto);
caso('Solicitud: independiente, lo que dependía de la adscripción no cuenta (se descarta)', 'solicitud', cta({ adscrito: 'no', tipo_adscripcion: 'alcaldia', alcaldia: 'Inventada' }), true, conFoto);
const contacto = { correo: 'nadia@ejemplo.local', correo2: 'nadia@ejemplo.local', telefono: '5500000077' };
caso('Mi perfil: contacto completo se acepta', 'perfil-contacto', contacto, true);
caso('Mi perfil: correo y confirmación distintos se rechazan', 'perfil-contacto', { ...contacto, correo2: 'otra@ejemplo.local' }, ['correo2']);
caso('Solicitud: CFE se acepta', 'solicitud', cta({ adscrito: 'si', tipo_adscripcion: 'dependencia_federal', dependencia_federal: 'cfe' }), true, conFoto);
caso('Solicitud: otra dependencia federal sin su nombre se rechaza', 'solicitud', cta({ adscrito: 'si', tipo_adscripcion: 'dependencia_federal', dependencia_federal: 'otro' }), ['dependencia_federal_otra'], conFoto);
caso('Mi perfil: la CURP o el nombre no se cambian aquí (campo no declarado)', 'perfil-contacto', { ...contacto, curp: curpNadia }, ['curp']);
caso('Mi perfil: cambiar la fotografía pide la fotografía', 'perfil-foto', {}, ['foto']);
caso('Mi perfil: una fotografía JPG se acepta', 'perfil-foto', {}, true, foto());

// Revisión documental (personal): validar, observar o rechazar, con lo que cada resultado pide
const PODA = ['identificacion_oficial', 'comprobante_domicilio', 'constancia_situacion_fiscal'];
const DICT = REQUISITOS_EN_LINEA;
const acepta = (lista) => Object.fromEntries(lista.map((k) => [`decision_${k}`, 'aceptado']));
// La fecha de la cita se escribe día/mes/año (formato «fecha-dma», auditoría 2026-10-18, D9)
const cita = { cita_fecha: '21/10/2026', cita_hora: '10:00' };
caso('Revisión: poda con todo aceptado y su cita se valida', 'revisar', { _cargados: PODA, ...acepta(PODA), ...cita }, true);
caso('Revisión: validar sin cita se rechaza', 'revisar', { _cargados: PODA, ...acepta(PODA) }, ['cita_fecha', 'cita_hora']);
caso('Revisión: una fecha de cita que no existe se rechaza', 'revisar', { _cargados: PODA, ...acepta(PODA), ...cita, cita_fecha: '31/02/2026' }, ['cita_fecha']);
{
  const m = (ultimo.errores.find((e) => e.campo === 'cita_fecha') || {}).mensaje || '';
  const ok = /día\/mes\/año/.test(m) && !/\bEscribe\b/.test(m);
  console.log(`${ok ? 'BIEN' : 'MAL '}  Revisión: el servidor pide la fecha como día/mes/año y en usted${ok ? '' : ` → ${m}`}`);
  if (!ok) fallas++;
}
caso('Revisión: una hora que no existe se rechaza', 'revisar', { _cargados: PODA, ...acepta(PODA), ...cita, cita_hora: '25:00' }, ['cita_hora']);
caso('Revisión: una hora fuera de la lista de horarios se rechaza', 'revisar', { _cargados: PODA, ...acepta(PODA), ...cita, cita_hora: '10:15' }, ['cita_hora']);
caso('Revisión: un documento sin decidir se rechaza', 'revisar', { _cargados: PODA, ...acepta(PODA.slice(1)) }, ['decision_identificacion_oficial']);
// 2.ª vuelta (2026-10-18): lo aceptado antes no se vuelve a decidir; sólo lo corregido
caso('Revisión, 2.ª vuelta: con lo corregido aceptado se valida sin volver a decidir lo aceptado antes', 'revisar', { _cargados: PODA, _previos: PODA.slice(1), ...acepta(PODA.slice(0, 1)), ...cita }, true);
caso('Revisión, 2.ª vuelta: lo corregido sigue pidiendo su decisión', 'revisar', { _cargados: PODA, _previos: PODA.slice(1), ...cita }, [`decision_${PODA[0]}`]);
caso('Revisión: observar un documento sin decir qué corregir se rechaza', 'revisar', { _cargados: PODA, ...acepta(PODA), decision_comprobante_domicilio: 'con_observacion' }, ['observacion_comprobante_domicilio']);
caso('Revisión: con una observación no se pide la cita', 'revisar', { _cargados: PODA, ...acepta(PODA), decision_comprobante_domicilio: 'con_observacion', observacion_comprobante_domicilio: 'No se lee completo.' }, true);
caso('Revisión: un documento que no está cargado no se revisa (renovación)', 'revisar', { _cargados: ['constancia_situacion_fiscal'], ...acepta(['constancia_situacion_fiscal']), ...cita }, true);
caso('Revisión: carrera por clasificar sin clasificar se rechaza', 'revisar', { _perfil: 'por_clasificar', _cargados: DICT, ...acepta(DICT), ...cita }, ['clasificacion']);
caso('Revisión: carrera afín con todo aceptado se valida', 'revisar', { _perfil: 'por_clasificar', _cargados: DICT, clasificacion: 'afin', ...acepta(DICT), ...cita }, true);
caso('Revisión: carrera no afín se rechaza sin revisar documentos, pero con motivo', 'revisar', { _perfil: 'por_clasificar', _cargados: DICT, clasificacion: 'no_afin' }, ['motivo_rechazo']);
caso('Revisión: carrera no afín con su motivo se rechaza', 'revisar', { _perfil: 'por_clasificar', _cargados: DICT, clasificacion: 'no_afin', motivo_rechazo: 'La carrera no es afín al manejo del arbolado.' }, true);
caso('Revisión: perfil que no cumple sin decidir con el comprobante se rechaza', 'revisar', { _perfil: 'no_cumple', _cargados: DICT, ...acepta(DICT), ...cita }, ['comprobante_confirma']);
caso('Revisión: el comprobante muestra otro grado → se observa el comprobante', 'revisar', { _perfil: 'no_cumple', _cargados: DICT, comprobante_confirma: 'no', ...acepta(DICT), decision_comprobante_estudios: 'con_observacion', observacion_comprobante_estudios: 'Su comprobante muestra carta de pasante.' }, true);
caso('Revisión: una clasificación que no existe se rechaza', 'revisar', { _perfil: 'por_clasificar', _cargados: DICT, clasificacion: 'principal', ...acepta(DICT), ...cita }, ['clasificacion']);

// Cotejo presencial (personal, decisiones 2026-10-17)
const coinciden = (lista) => Object.fromEntries(lista.map((k) => [`coincide_${k}`, 'si']));
// La factura ya no se carga en la cita (bloque 3 de facturación, decisión D5 de Liber del 13/12/2026): la carga después el
// perfil de facturación, con su PDF y su XML (formulario «factura», abajo)
const xml = (n) => ({ nombre: `${n}.xml`, size: 6000, type: 'text/xml', campo: n });
const llega = { _cargados: PODA, se_presento: 'si', identidad: 'misma' };
caso('Cotejo: todo coincide y el pago → terminado, sin la factura', 'cotejo', { ...llega, ...coinciden(PODA), pago: 'si' }, true);
caso('Cotejo: los datos de la factura no se capturan en la cita: el servidor rechaza un RFC escrito a mano', 'cotejo', { ...llega, ...coinciden(PODA), pago: 'si', factura_rfc: 'XAXX010101000' }, ['factura_rfc']);
caso('Cotejo: un documento sin cotejar se rechaza', 'cotejo', { ...llega, ...coinciden(PODA.slice(1)), pago: 'si' }, ['coincide_identificacion_oficial']);
caso('Cotejo: sin pago pide la cita nueva', 'cotejo', { ...llega, ...coinciden(PODA), pago: 'no' }, ['cita_fecha', 'cita_hora']);
caso('Cotejo: sin pago con su cita nueva se acepta', 'cotejo', { ...llega, ...coinciden(PODA), pago: 'no', ...cita }, true);
caso('Cotejo: un documento que no coincide pide qué no coincide y si lo trae hoy (no el pago)', 'cotejo', { ...llega, ...coinciden(PODA), coincide_comprobante_domicilio: 'no' }, ['diferencia_comprobante_domicilio', 'hoy_documento']);
caso('Cotejo: en pausa con lo que no coincide se acepta', 'cotejo', { ...llega, ...coinciden(PODA), coincide_comprobante_domicilio: 'no', diferencia_comprobante_domicilio: 'Trae un recibo de otro mes.', hoy_documento: 'si' }, true);
caso('Cotejo: retomado, sólo se coteja lo que quedó en pausa', 'cotejo', { _cargados: PODA, _pausa: ['comprobante_domicilio'], coincide_comprobante_domicilio: 'si', pago: 'si' }, true);
caso('Cotejo: retomado, no se pregunta otra vez la llegada ni la identidad', 'cotejo', { _cargados: PODA, _pausa: ['comprobante_domicilio'], pago: 'si' }, ['coincide_comprobante_domicilio']);
caso('Cotejo: no se presentó por primera vez pide la cita nueva', 'cotejo', { _cargados: PODA, se_presento: 'no' }, ['cita_fecha', 'cita_hora']);
caso('Cotejo: a la segunda inasistencia se cierra sin cita nueva', 'cotejo', { _cargados: PODA, _inasistencias: 1, se_presento: 'no' }, true);
caso('Cotejo: en la cita no se toma otra fotografía (la opción no existe)', 'cotejo', { ...llega, identidad: 'otra_foto', ...coinciden(PODA), pago: 'si' }, ['identidad']);
caso('Cotejo: no es la persona pide la nota para la Dirección y no los documentos', 'cotejo', { _cargados: PODA, se_presento: 'si', identidad: 'no_es' }, ['nota_identidad']);
caso('Cotejo: no es la persona, con su nota, se acepta', 'cotejo', { _cargados: PODA, se_presento: 'si', identidad: 'no_es', nota_identidad: 'La identificación muestra a otra persona.' }, true);
caso('Corrección del mismo día: pide sólo el documento en pausa', 'corregir', { _pausa: ['comprobante_domicilio'] }, ['doc_comprobante_domicilio']);
caso('Corrección del mismo día: con el documento se acepta', 'corregir', { _pausa: ['comprobante_domicilio'] }, true, [pdf('doc_comprobante_domicilio')]);
caso('Corrección del mismo día: un documento que no quedó en pausa no se recibe', 'corregir', { _pausa: ['comprobante_domicilio'] }, ['doc_comprobante_domicilio', 'doc_identificacion_oficial'], [pdf('doc_identificacion_oficial')]);

caso('Entrar con CURP y contraseña se acepta', 'entrar', { curp: curpNadia, contrasena: 'x' }, true);
// Contraseña olvidada (27/12/2026). El acceso para personal no lleva esquema: lo comprueba el SIA con sus cuentas
const otra = { curp: curpNadia, codigo: '123 456', nueva: 'una frase larga nueva', otra: 'una frase larga nueva' };
caso('Recuperar: con la CURP se acepta', 'recuperar', { curp: curpNadia }, true);
caso('Recuperar: sin CURP se rechaza', 'recuperar', {}, ['curp']);
caso('Nueva contraseña: el código con espacios se acepta (se normaliza)', 'nueva-contrasena', otra, true);
caso('Nueva contraseña: un código de cinco números se rechaza', 'nueva-contrasena', { ...otra, codigo: '12345' }, ['codigo']);
caso('Nueva contraseña: sin CURP se rechaza', 'nueva-contrasena', { ...otra, curp: '' }, ['curp']);
caso('Nueva contraseña: corta se rechaza', 'nueva-contrasena', { ...otra, nueva: 'corta', otra: 'corta' }, ['nueva']);
caso('Nueva contraseña: las dos distintas se rechazan', 'nueva-contrasena', { ...otra, otra: 'otra frase larga nueva' }, ['otra']);
caso('Verificar con número válido se acepta', 'verificar', { numero: 'PD-2026-0001' }, true);
caso('Verificar sin número se rechaza', 'verificar', {}, ['numero']);
// Con o sin guiones, en minúsculas o con espacios (F1 10): se normaliza a PD-2026-0001
caso('Verificar: el número sin guiones y en minúsculas se acepta (se normaliza)', 'verificar', { numero: 'dt2025k109' }, true);
caso('Verificar: un número con un carácter que no va se rechaza, con el mensaje de la credencial', 'verificar', { numero: 'PD-2026-00$1' }, ['numero']);
{
  const m = (ultimo.errores.find((e) => e.campo === 'numero') || {}).mensaje || '';
  const bien = /credencial/.test(m) && !/acuse|folio/.test(m);
  console.log(`${bien ? 'BIEN' : 'MAL '}  Verificar: el mensaje habla de la credencial («${m}»)`);
  if (!bien) fallas++;
}
// La carrera escrita lleva letras (F1 12): «🌳🌳🌳» o «...» no son una carrera
caso('Solicitud: una carrera de sólo emojis se rechaza', 'solicitud', { ...base, tipo: 'poda', nivel_estudios: 'licenciatura', carrera: '🌳🌳🌳', estatus_estudios: 'titulado', ...docs('poda_nueva', podaNueva) }, ['carrera'], podaNueva.map((r) => pdf(`doc_poda_nueva_${r}`)));
caso('Solicitud: una carrera técnica de sólo puntos se rechaza', 'solicitud', { ...base, tipo: 'poda', nivel_estudios: 'tecnica', carrera_tecnica: '...', ...docs('poda_nueva', podaNueva) }, ['carrera_tecnica'], podaNueva.map((r) => pdf(`doc_poda_nueva_${r}`)));
caso('Solicitud: una carrera escrita que no está en el catálogo se acepta', 'solicitud', { ...base, tipo: 'poda', nivel_estudios: 'licenciatura', carrera: 'Ingeniería en Ciencias Ambientales (UAM)', estatus_estudios: 'titulado', ...docs('poda_nueva', podaNueva) }, true, podaNueva.map((r) => pdf(`doc_poda_nueva_${r}`)));

// Examen en línea (decisiones 2026-10-17, P78): el código es de un solo uso; el servidor revisa además que exista
caso('Examen: un código bien escrito se acepta', 'examen-entrar', { codigo: 'K7MP-3XQ9' }, true);
caso('Examen: el código en minúsculas y sin guion se acepta (se normaliza)', 'examen-entrar', { codigo: 'k7mp3xq9' }, true);
caso('Examen: un código con letras que se confunden (O, I, 0, 1) se rechaza', 'examen-entrar', { codigo: 'K7MO-3XQ1' }, ['codigo']);
caso('Examen: sin código se rechaza', 'examen-entrar', {}, ['codigo']);
caso('Examen: suspender sin motivo se rechaza', 'examen-suspender', {}, ['motivo']);
caso('Examen: suspender con su motivo se acepta', 'examen-suspender', { motivo: 'Consultó su teléfono durante el examen.' }, true);
caso('Grupo: armar un grupo sin curso, tipo de grupo ni primer día se rechaza', 'grupo-crear', {}, ['curso', 'integracion', 'fecha_inicio']);
caso('Grupo: armar un grupo combinado con su curso y su primer día se acepta (por confirmar)', 'grupo-crear', { curso: 'poda-nueva', integracion: 'combinado', fecha_inicio: '02/11/2026' }, true);
caso('Grupo: otra integración se rechaza', 'grupo-crear', { curso: 'poda-nueva', integracion: 'mixto', fecha_inicio: '02/11/2026' }, ['integracion']);
caso('Grupo: un curso fuera de los cuatro se rechaza', 'grupo-crear', { curso: 'poda-intensivo', integracion: 'combinado', fecha_inicio: '02/11/2026' }, ['curso']);
// La hora de entrada no se elige (decisión de Liber del 24/10/2026): el curso es de 9:00 a 15:00 y la API la toma del
// parámetro curso_hora_entrada; el formulario ya no la manda, y si llega se rechaza como campo no declarado
// Quien arma el grupo ya no elige instructor (ajustes del equipo, 25/10/2026): el grupo se crea sin persona instructora; la
// asigna el área de Instructores y Capacitación en la ficha del grupo (grupo-confirmar). Si llega, se rechaza como campo no
// declarado. El grupo propio (específico) sigue siendo una opción del formulario: que sea de gobierno lo exige la base.
caso('Grupo: armar un grupo de una institución (específico) sin persona instructora se acepta (por confirmar)', 'grupo-crear', { curso: 'dictaminador-renovacion', integracion: 'especifico', fecha_inicio: '02/11/2026' }, true);
caso('Grupo: armar enviando una persona instructora se rechaza (la asigna Capacitación)', 'grupo-crear', { curso: 'dictaminador-renovacion', integracion: 'especifico', fecha_inicio: '02/11/2026', instructor: 'instructor.ficticio' }, ['instructor']);
caso('Grupo: armar enviando una hora de entrada se rechaza (la hora es la del curso)', 'grupo-crear', { curso: 'poda-nueva', integracion: 'combinado', fecha_inicio: '02/11/2026', hora_entrada: '09:00' }, ['hora_entrada']);
caso('Grupo: armar con un instructor fuera de la lista se rechaza', 'grupo-crear', { curso: 'poda-nueva', integracion: 'combinado', fecha_inicio: '02/11/2026', instructor: 'otra.persona' }, ['instructor']);
// Capacitación, en la ficha del grupo: asigna o cambia la persona instructora (de la lista) y confirma; la semana es la que
// eligió quien arma el grupo, así que el primer día ya no se manda
const confirma = { instructor: 'instructor.ficticio' };
caso('Grupo: asignar la persona instructora (y confirmar) con una de la lista se acepta', 'grupo-confirmar', confirma, true);
caso('Grupo: confirmar sin instructor se rechaza', 'grupo-confirmar', {}, ['instructor']);
caso('Grupo: asignar una persona instructora fuera de la lista se rechaza', 'grupo-confirmar', { instructor: 'otra.persona' }, ['instructor']);
caso('Grupo: confirmar enviando el primer día se rechaza (la semana la elige quien arma el grupo)', 'grupo-confirmar', { ...confirma, fecha_inicio: '26/10/2026' }, ['fecha_inicio']);
caso('Grupo: confirmar enviando una hora de entrada se rechaza (la hora es la del curso)', 'grupo-confirmar', { ...confirma, hora_entrada: '09:00' }, ['hora_entrada']);
caso('Grupo: dar de baja sin motivo se rechaza', 'grupo-baja', {}, ['motivo']);
caso('Grupo: dar de baja con motivo se acepta', 'grupo-baja', { motivo: 'Pidió cambiar de fecha por trabajo.' }, true);
caso('Grupo: cancelar sin motivo se rechaza', 'grupo-cancelar', {}, ['motivo']);
caso('Grupo: cancelar con motivo se acepta', 'grupo-cancelar', { motivo: 'No se reunió el cupo mínimo en el plazo previsto.' }, true);

// Material de estudio (personal): alta con su PDF, edición de datos sin archivo, reemplazo sólo con el archivo
const material = { titulo: 'Manual técnico de poda', edicion: 'Primera edición, 2026', descripcion: 'La guía de la Secretaría sobre técnicas de poda.', para: 'ambas', publicar: 'si' };
const pdfMaterial = [{ nombre: 'manual.pdf', size: 2000000, type: 'application/pdf', campo: 'archivo' }];
caso('Material: agregar con sus datos y su PDF se acepta', 'material', { _modo: 'nuevo', ...material }, true, pdfMaterial);
caso('Material: agregar sin archivo ni nombre se rechaza', 'material', { _modo: 'nuevo', ...material, titulo: '' }, ['titulo', 'archivo']);
caso('Material: un archivo que no es PDF se rechaza', 'material', { _modo: 'nuevo', ...material }, ['archivo'], [{ nombre: 'manual.docx', size: 20000, type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', campo: 'archivo' }]);
caso('Material: «para» fuera de la lista se rechaza', 'material', { _modo: 'nuevo', ...material, para: 'todas' }, ['para'], pdfMaterial);
caso('Material: editar los datos no pide el archivo', 'material', { _modo: 'editar', titulo: material.titulo, edicion: material.edicion, descripcion: material.descripcion, para: 'poda' }, true);
caso('Material: reemplazar pide sólo el archivo', 'material', { _modo: 'reemplazar' }, ['archivo']);
caso('Configuración: un valor de operación con su motivo se acepta', 'config-parametro', { _clave: 'examen_lugar', _nivel: 'A', valor: 'Aula de cómputo', motivo: 'Obra en el salón' }, true);
caso('Configuración: sin motivo se rechaza', 'config-parametro', { _clave: 'examen_lugar', _nivel: 'A', valor: 'Aula de cómputo', motivo: '' }, ['motivo']);
caso('Configuración: un plazo de los lineamientos sin fundamento se rechaza', 'config-parametro', { _clave: 'dias_alerta_espera', _nivel: 'B', valor: '20', motivo: 'Cambio de prueba' }, ['fundamento']);
caso('Configuración: un plazo de los lineamientos con fundamento se acepta', 'config-parametro', { _clave: 'dias_alerta_espera', _nivel: 'B', valor: '20', motivo: 'Cambio de prueba', fundamento: 'Acuerdo publicado en la Gaceta Oficial' }, true);
caso('Configuración: un día inhábil con fecha y motivo se acepta', 'config-inhabil', { fecha: '18/11/2026', motivo_dia: 'Suspensión de labores' }, true);
caso('Configuración: los cupos de un curso con motivo y fundamento se aceptan', 'config-cupo-curso', { _curso: 'poda/nueva', cupo_minimo: '6', cupo_maximo: '20', motivo_cupo: 'Aula nueva', fundamento_cupo: 'Acuerdo publicado en la Gaceta Oficial' }, true);
caso('Configuración: los cupos de un curso sin fundamento se rechazan', 'config-cupo-curso', { _curso: 'poda/nueva', cupo_minimo: '6', cupo_maximo: '20', motivo_cupo: 'Aula nueva' }, ['fundamento_cupo']);
caso('Configuración: un día inhábil sin fecha se rechaza', 'config-inhabil', { fecha: '', motivo_dia: 'Suspensión de labores' }, ['fecha']);
caso('Configuración: la reducción de un año con su oficio se acepta', 'config-reduccion', { porcentaje: '75', vigente_desde: '04/01/2027', vigente_hasta: '31/12/2027', oficio: 'Oficio de prueba 1' }, true);
caso('Configuración: la reducción sin oficio se rechaza', 'config-reduccion', { porcentaje: '75', vigente_desde: '04/01/2027', vigente_hasta: '31/12/2027', oficio: '' }, ['oficio']);
caso('Configuración: corregir la reducción sin decir el motivo se rechaza', 'config-reduccion', { _modo: 'corregir', porcentaje: '50', vigente_desde: '25/09/2026', vigente_hasta: '31/12/2026', oficio: 'Oficio de prueba 1' }, ['motivo_reduccion']);
caso('Configuración: una falla del sistema con día y motivo se acepta', 'config-falla', { falla_fecha: '09/12/2026', motivo_falla: 'Sin servicio desde las 14:00' }, true);
caso('Configuración: una falla del sistema sin decir qué falló se rechaza', 'config-falla', { falla_fecha: '09/12/2026', motivo_falla: '' }, ['motivo_falla']);
caso('Material: reemplazar con el PDF se acepta', 'material', { _modo: 'reemplazar' }, true, pdfMaterial);

// Cancelación de una acreditación (P120) y reposición de la credencial (P140), sesión de trabajo del 23/10/2026
caso('Cancelación: sin motivo ni fundamento se rechaza', 'acreditacion-cancelar', {}, ['motivo', 'fundamento']);
caso('Cancelación: un motivo de menos de 10 caracteres se rechaza', 'acreditacion-cancelar', { motivo: 'Corto', fundamento: '[Art. __, fracc. __]' }, ['motivo']);
caso('Cancelación: con motivo y fundamento se acepta', 'acreditacion-cancelar', { motivo: 'Se documentó un derribo sin autorización.', fundamento: 'Lineamientos, [Art. __, fracc. __]' }, true);
const acta = [{ nombre: 'acta.pdf', size: 200000, type: 'application/pdf', campo: 'acta' }];
caso('Reposición: sin motivo ni acta se rechaza', 'reposicion', {}, ['motivo']);
caso('Reposición: por robo sin acta se rechaza', 'reposicion', { motivo: 'robo' }, ['acta']);
caso('Reposición: por deterioro sin acta se acepta (C8-07)', 'reposicion', { motivo: 'deterioro' }, true);
caso('Reposición: con motivo y el acta en PDF se acepta', 'reposicion', { motivo: 'perdida' }, true, acta);
caso('Reposición: el acta en foto (JPG) se acepta', 'reposicion', { motivo: 'robo' }, true, [{ nombre: 'acta.jpg', size: 900000, type: 'image/jpeg', campo: 'acta' }]);
caso('Reposición: un acta en Word se rechaza', 'reposicion', { motivo: 'robo' }, ['acta'], [{ nombre: 'acta.docx', size: 20000, type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', campo: 'acta' }]);
caso('Reposición: un acta de más de 5 MB se rechaza', 'reposicion', { motivo: 'robo' }, ['acta'], [{ nombre: 'acta.pdf', size: 6 * 1048576, type: 'application/pdf', campo: 'acta' }]);
caso('Reposición: un motivo fuera de la lista se rechaza', 'reposicion', { motivo: 'extravio' }, ['motivo', 'acta'], acta);
caso('Reposición: aceptar el acta se acepta', 'reposicion-acta', { decision: 'acta_aceptada' }, true);
caso('Reposición: observar el acta sin decir qué corregir se rechaza', 'reposicion-acta', { decision: 'con_observaciones' }, ['observacion']);
caso('Reposición: observar el acta con lo que debe corregir se acepta', 'reposicion-acta', { decision: 'con_observaciones', observacion: 'Falta la hoja de firmas del acta.' }, true);
// La credencial repuesta se entrega con el XML de la factura de la cuota (bloque 3 de facturación, decisión de Liber del
// 13/12/2026): sus datos se leen del XML, ya no se capturan; la base aplica sus reglas (apd.reposicion_cambio, probar-reglas)
caso('Reposición: entregar sin el XML de la factura se rechaza', 'reposicion-entrega', {}, ['factura_xml']);
caso('Reposición: entregar con el XML de la factura se acepta', 'reposicion-entrega', {}, true, [xml('factura_xml')]);
caso('Reposición: la factura en PDF no sirve como XML', 'reposicion-entrega', {}, ['factura_xml'], [pdf('factura_xml')]);
caso('Reposición: los datos de la factura ya no se capturan: el servidor rechaza un RFC escrito a mano', 'reposicion-entrega', { factura_rfc: 'EJEM760707AB1' }, ['factura_rfc'], [xml('factura_xml')]);

// «Cargar la factura» (perfil facturación, decisión D5 de Liber del 13/12/2026): el PDF y el XML; los datos se leen del XML y
// los valida la base (apd.factura_alta, apd.comprobar_factura; probar-reglas)
caso('Factura: el PDF y el XML se aceptan', 'factura', {}, true, [pdf('factura_pago'), xml('factura_xml')]);
caso('Factura: sin el PDF ni el XML se rechaza', 'factura', {}, ['factura_pago', 'factura_xml']);
caso('Factura: sin el XML se rechaza', 'factura', {}, ['factura_xml'], [pdf('factura_pago')]);
caso('Factura: el PDF no sirve como XML', 'factura', {}, ['factura_xml'], [pdf('factura_pago'), pdf('factura_xml')]);
caso('Factura: los datos no se capturan: el servidor rechaza un RFC escrito a mano', 'factura', { factura_rfc: 'XAXX010101000' }, ['factura_rfc'], [pdf('factura_pago'), xml('factura_xml')]);
// Las salidas del repaso de la auditoría C8 (23/12/2026): las tres piden un motivo de al menos 10 caracteres. La base revisa
// además el perfil y el momento
// Confirmación escrita (P234): desde la 1.9.4 el esquema lleva la palabra y el servidor la comprueba
caso('No es la persona: con otra palabra se rechaza', 'cita-bloquear', { confirmacion: 'CANCELAR' }, ['confirmacion']);
caso('No es la persona: con BLOQUEAR se acepta', 'cita-bloquear', { confirmacion: 'BLOQUEAR' }, true);
caso('Cancelar la solicitud: sin la palabra completa se rechaza', 'solicitud-cancelar', { motivo: 'ya_no', confirmacion: 'CANCELA' }, ['confirmacion']);
caso('Cancelar la solicitud: con CANCELAR se acepta', 'solicitud-cancelar', { motivo: 'ya_no', confirmacion: 'CANCELAR' }, true);
for (const [nombre, que] of [['factura-quitar', 'Quitar una factura'], ['entrega-deshacer', 'Deshacer una entrega'], ['reposicion-cancelar', 'Cancelar una reposición']]) {
  caso(`${que}: sin motivo se rechaza`, nombre, {}, ['motivo']);
  caso(`${que}: un motivo de menos de 10 caracteres se rechaza`, nombre, { motivo: 'Corto' }, ['motivo']);
  caso(`${que}: con su motivo se acepta`, nombre, { motivo: 'Se registró en la solicitud de otra persona.' }, true);
}

console.log(fallas ? `\n${fallas} caso(s) fallido(s).` : '\nTodos los casos correctos.');
process.exit(fallas ? 1 : 0);
