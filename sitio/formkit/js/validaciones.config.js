/* =========================================================
   validaciones.config.js · Estándar de formularios del SIA (SEDEMA)

   ÚNICO lugar donde viven los patrones, las longitudes, los límites, los
   mensajes y las validaciones cruzadas. formkit.core.js los lee en el
   navegador; codigo/servidor/validar.mjs los lee en Node para la segunda
   validación obligatoria. Así el navegador y el servidor no pueden decir
   cosas distintas (FRM-11).

   Reglas de redacción de cada validador:
     · normaliza(v) devuelve el dato limpio que se valida Y se conserva;
     · valida(v, a) recibe el dato ya normalizado y los atributos del campo
       (min, max, step, minlength, maxlength…) y devuelve '' o el mensaje;
     · el mensaje dice qué pasó y qué hacer, con ejemplo cuando ayuda;
     · se rechaza solo lo inválido con certeza (FRM-26): una validación
       estricta excluye a personas reales.

   Es un script sin dependencias que expone la configuración como global
   (globalThis.FORMKIT_VALIDACIONES) en el navegador y en Node, y además
   como módulo CommonJS cuando se carga con require.
   ========================================================= */
(function (raiz, fabrica) {
  const cfg = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = cfg;
  raiz.FORMKIT_VALIDACIONES = cfg;
}(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function () {
  'use strict';

  /* ---------- Utilidades compartidas ---------- */
  /* Caracteres de control y que no se ven (espacio de ancho cero, marca de orden): no son parte de un dato. */
  const INVISIBLES = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200D\u2060\uFEFF]/g;
  const recorta = (v) => String(v ?? '').replace(INVISIBLES, '').replace(/\s+/g, ' ').trim();
  /* Los dígitos de ancho completo (５５) cuentan como dígitos: no se borran en silencio. */
  const soloDigitos = (v) => String(v ?? '').normalize('NFKC').replace(/\D/g, '');
  /* Formatos de archivo para leerlos: en mayúsculas y sin repetir JPEG (jpg y jpeg son el mismo). */
  const formatosArchivo = (exts) => [...new Set((exts || []).map((e) => String(e).trim().toUpperCase()).map((e) => (e === 'JPG' ? 'JPEG' : e)))].join(', ');
  const sinAcentos = (v) => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '');
  /* La Ñ es letra, no acento: el RFC la admite y no se cambia por N. */
  const sinAcentosSalvoEnie = (v) => [...String(v ?? '').normalize('NFC')].map((c) => (c === 'Ñ' || c === 'ñ' ? c : sinAcentos(c))).join('');
  const esFechaReal = (a, m, d) => { const f = new Date(Date.UTC(a, m - 1, d)); return f.getUTCFullYear() === a && f.getUTCMonth() === m - 1 && f.getUTCDate() === d; };

  /* Fecha escrita como día/mes/año (formato «fecha-dma»): 23/07/1985,
     23-07-1985, 23.07.1985, 23 07 1985 o 23071985; también AAAA-MM-DD, que es
     lo que pone el autocompletado del navegador. Una fecha escrita no pasa de
     20 caracteres, y el separador no se traslapa con los espacios de alrededor:
     un texto largo no frena la página ni el servidor. */
  function partesDma(v) {
    const t = String(v || '').trim();
    if (t.length > 20) return null;
    let m = t.match(/^(\d{1,2})(?:\s*[/.\-]\s*|\s+)(\d{1,2})(?:\s*[/.\-]\s*|\s+)(\d{4})$/) || t.match(/^(\d{2})(\d{2})(\d{4})$/);
    if (m) return { d: Number(m[1]), m: Number(m[2]), a: Number(m[3]) };
    m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? { d: Number(m[3]), m: Number(m[2]), a: Number(m[1]) } : null;
  }
  const dosCifras = (n) => String(n).padStart(2, '0');
  /* Número con comas de miles: 1,500 · 12,345 · 1,234.50. */
  const CON_MILES = /^-?\d{1,3}(,\d{3})+(\.\d+)?$/;
  /* «23/07/1985» → «1985-07-23»; '' si no es una fecha real. */
  const isoDeDma = (v) => { const p = partesDma(v); return p && esFechaReal(p.a, p.m, p.d) ? `${String(p.a).padStart(4, '0')}-${dosCifras(p.m)}-${dosCifras(p.d)}` : ''; };
  /* «1985-07-23» → «23/07/1985». */
  const dmaDeIso = (iso) => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
  /* ¿El PDF tiene contraseña? (P153) Su diccionario /Encrypt va en el tráiler o en el flujo de
     referencias cruzadas: se busca en los bytes, como texto latino. El mismo código corre en el
     navegador al cargar y en el servidor sobre los bytes recibidos (validar.mjs lo exporta). */
  function pdfCifrado(bytes) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    let t = '';
    for (let i = 0; i < b.length; i += 0x8000) t += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return /\/Encrypt\s*(?:\d+\s+\d+\s+R|<<)/.test(t);
  }
  /* Una fecha pegada (P152): sin espacios, «2026-10-21», « 2026 - 10 - 21 », «2026/10/21» o «21-10-2026» quedan como
     «21/10/2026»; lo que no se reconoce como fecha completa pasa sin espacios a la escritura guiada. */
  function limpiaFechaPegada(v) {
    const t = String(v ?? '').replace(/\s/g, '');
    const dos = (n) => n.padStart(2, '0');
    let m = t.match(/^(\d{4})[/.\-](\d{1,2})[/.\-](\d{1,2})$/);
    if (m) return `${dos(m[3])}/${dos(m[2])}/${m[1]}`;
    m = t.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/);
    if (m) return `${dos(m[1])}/${dos(m[2])}/${m[3]}`;
    return t;
  }
  /* Escritura guiada, sin calendario: al completar el día pasa al mes y al
     completar el mes pasa al año, poniendo las diagonales. Un primer dígito
     que no puede empezar un día de dos cifras (4 a 9) o un mes (2 a 9) se
     completa con cero: «4» → «04/». Una diagonal, punto, guion o espacio tras
     un solo dígito también lo cierra: «3/» → «03/». */
  function guiaFechaDma(texto) {
    const seg = ['', '', ''];
    const cerrado = [false, false];
    let i = 0;
    for (const c of String(texto)) {
      if (/\d/.test(c)) {
        if (i < 2 && cerrado[i]) i++;
        if (i === 2) { if (seg[2].length < 4) seg[2] += c; continue; }
        seg[i] += c;
        if (seg[i].length === 1 && Number(c) > (i === 0 ? 3 : 1)) seg[i] = `0${c}`;
        if (seg[i].length === 2) cerrado[i] = true;
      } else if (/[/.\- ]/.test(c) && i < 2 && seg[i].length === 1) {
        seg[i] = `0${seg[i]}`; cerrado[i] = true;
      }
    }
    return seg[0] + (cerrado[0] ? '/' : '') + seg[1] + (cerrado[1] ? '/' : '') + seg[2];
  }
  const hoyISO = () => {
    /* La fecha de «hoy» se toma en la zona horaria de la Ciudad de México,
       no en la del dispositivo: una persona que captura desde otro huso no
       debe ver una fecha distinta a la del acuse. */
    const p = new Intl.DateTimeFormat('en-CA', { timeZone: CONFIG.fechas.zonaHoraria, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    const g = (t) => p.find((x) => x.type === t).value;
    return `${g('year')}-${g('month')}-${g('day')}`;
  };
  const ahoraHM = () => {
    const p = new Intl.DateTimeFormat('es-MX', { timeZone: CONFIG.fechas.zonaHoraria, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
    const g = (t) => p.find((x) => x.type === t).value;
    return `${g('hour')}:${g('minute')}`;
  };
  /* Horas de una lista (módulo fecha, P237): cada «cada» minutos desde «desde» hasta «hasta», en HH:MM. La usan el
     navegador para llenar el <select data-hora-cada> y esquema-desde-html para que el servidor admita las mismas. */
  const horasCada = (cada, desde = '00:00', hasta = '23:59') => {
    const min = (t) => { const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(t || '').trim()); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; };
    const paso = Math.floor(Number(cada)), ini = min(desde), fin = min(hasta);
    if (!(paso >= 1 && paso <= 720) || Number.isNaN(ini) || Number.isNaN(fin) || fin < ini) return [];
    const r = [];
    for (let t = ini; t <= fin; t += paso) r.push(`${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`);
    return r;
  };
  const edadEn = (nacISO, refISO) => {
    const [a, m, d] = nacISO.split('-').map(Number); const [ra, rm, rd] = refISO.split('-').map(Number);
    let e = ra - a; if (rm < m || (rm === m && rd < d)) e--; return e;
  };
  const plantilla = (t, v = {}) => String(t).replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? ''));

  /* ---------- Texto legible: forma, no sentido ----------
     Rechaza el tecleo al azar; no juzga ortografía ni contenido. Los umbrales
     de ESTA prueba se publican; los de la protección en servidor, no. */
  const TEXTO_LEGIBLE = { minPalabras: 6, minLetras: 25, vocalMin: 0.28, vocalMax: 0.68, repeticion: 4, palabraMax: 24, sinVocalDesde: 5 };
  function pareceTexto(x) {
    const L = TEXTO_LEGIBLE;
    x = String(x || '').trim();
    const palabras = x.split(/\s+/).filter((p) => p.length > 1);
    if (palabras.length < L.minPalabras) return false;
    const letras = x.toLowerCase().replace(/[^a-záéíóúüñ]/g, '');
    if (letras.length < L.minLetras) return false;
    const proporcion = (letras.match(/[aeiouáéíóúü]/g) || []).length / letras.length;
    if (proporcion < L.vocalMin || proporcion > L.vocalMax) return false;
    if (new RegExp(`(.)\\1{${L.repeticion - 1},}`).test(x)) return false;
    if (palabras.some((p) => p.length > L.palabraMax)) return false;
    return !palabras.some((p) => { const s = p.toLowerCase().replace(/[^a-záéíóúüñ]/g, ''); return s.length >= L.sinVocalDesde && !/[aeiouáéíóúü]/.test(s); });
  }

  /* ---------- CURP ----------
     Estructura de referencia, A CONFIRMAR en la documentación oficial del
     emisor (RENAPO) antes de liberar un formulario que la exija [Fuente: __]:
       1-4 iniciales · 5-10 fecha AAMMDD · 11 sexo · 12-13 entidad ·
       14-16 consonantes internas · 17 diferenciador de siglo (dígito hasta
       1999, letra desde 2000) · 18 dígito verificador.
     Un formato correcto no prueba que exista ni que sea de la persona. */
  const CURP = {
    largo: 18,
    re: /^[A-Z][AEIOUX][A-Z]{2}\d{6}[HMX][A-Z]{2}[B-DF-HJ-NP-TV-Z]{3}[0-9A-Z]\d$/,
    entidades: ['AS', 'BC', 'BS', 'CC', 'CL', 'CM', 'CS', 'CH', 'DF', 'DG', 'GT', 'GR', 'HG', 'JC', 'MC', 'MN', 'MS', 'NT', 'NL', 'OC', 'PL', 'QT', 'QR', 'SP', 'SL', 'SR', 'TC', 'TS', 'TL', 'VZ', 'YN', 'ZS', 'NE'],
    verificarDigito: true,
    alfabeto: '0123456789ABCDEFGHIJKLMNÑOPQRSTUVWXYZ'
  };
  function fechaDeCurp(curp) {
    const aa = Number(curp.slice(4, 6)), mm = Number(curp.slice(6, 8)), dd = Number(curp.slice(8, 10));
    const siglo = /\d/.test(curp[16]) ? 1900 : 2000;
    const a = siglo + aa;
    return esFechaReal(a, mm, dd) ? `${a}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}` : '';
  }
  function digitoCurp(curp) {
    let suma = 0;
    for (let i = 0; i < 17; i++) suma += CURP.alfabeto.indexOf(curp[i]) * (18 - i);
    return String((10 - (suma % 10)) % 10);
  }

  /* ---------- CURP contra nombre y apellidos ----------
     Reglas de formación de las letras, simplificadas, A CONFIRMAR con el
     instructivo del emisor (RENAPO) [Fuente: __]:
       1 inicial del primer apellido · 2 su primera vocal interna ·
       3 inicial del segundo apellido (X si no hay) · 4 inicial del nombre ·
       14, 15 y 16 primera consonante interna del primer apellido, del segundo
       (X si no hay) y del nombre.
     Se omiten las partículas (DE, DEL, LA, LOS, Y, MC, VAN…); en un nombre
     compuesto que empieza con MARÍA o JOSÉ cuenta el segundo; la Ñ cuenta
     como X; si las cuatro primeras letras forman una palabra altisonante, la
     segunda cambia por X.
     Límite: comprueba que la CURP y el nombre sean coherentes entre sí, no
     que la CURP exista ni que sea de quien la escribe. */
  const CURP_NOMBRE = {
    particulas: ['DA', 'DAS', 'DE', 'DEL', 'DER', 'DI', 'DIE', 'DD', 'EL', 'LA', 'LAS', 'LE', 'LES', 'LOS', 'MAC', 'MC', 'VAN', 'VON', 'Y'],
    nombresComunes: ['MARIA', 'MA', 'MX', 'M', 'JOSE', 'J'],
    altisonantes: ['BACA', 'BAKA', 'BUEI', 'BUEY', 'CACA', 'CACO', 'CAGA', 'CAGO', 'CAKA', 'CAKO', 'COGE', 'COGI',
      'COJA', 'COJE', 'COJI', 'COJO', 'COLA', 'CULO', 'FALO', 'FETO', 'GETA', 'GUEI', 'GUEY', 'JETA', 'JOTO', 'KACA', 'KACO',
      'KAGA', 'KAGO', 'KAKA', 'KAKO', 'KOGE', 'KOGI', 'KOJA', 'KOJE', 'KOJI', 'KOJO', 'KOLA', 'KULO', 'LILO', 'LOCA', 'LOCO',
      'LOKA', 'LOKO', 'MAME', 'MAMO', 'MEAR', 'MEAS', 'MEON', 'MIAR', 'MION', 'MOCO', 'MOKO', 'MULA', 'MULO', 'NACA', 'NACO',
      'PEDA', 'PEDO', 'PENE', 'PIPI', 'PITO', 'POPO', 'PUTA', 'PUTO', 'QULO', 'RATA', 'ROBA', 'ROBE', 'ROBO', 'RUIN', 'SENO',
      'TETA', 'VACA', 'VAGA', 'VAGO', 'VAKA', 'VUEI', 'VUEY', 'WUEI', 'WUEY'],
    vocales: 'AEIOU'
  };
  /* Mayúsculas y sin acentos (la Ñ se conserva para tratarla aparte); solo letras y espacios. */
  function letrasDeNombre(t) {
    return String(t || '').toUpperCase()
      .replace(/Ñ/g, '\u0001').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\u0001/g, 'Ñ')
      .replace(/[^A-ZÑ ]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  /* La palabra que cuenta: la primera que no es partícula; en el nombre, la que sigue a MARÍA o JOSÉ. */
  function palabraDeCurp(t, esNombre) {
    let p = letrasDeNombre(t).split(' ').filter((w) => w && !CURP_NOMBRE.particulas.includes(w));
    if (esNombre && p.length > 1 && CURP_NOMBRE.nombresComunes.includes(p[0])) p = p.slice(1);
    return p[0] || '';
  }
  const letraDeCurp = (c) => (!c || c === 'Ñ' ? 'X' : c);
  const vocalInterna = (p) => letraDeCurp([...p.slice(1)].find((c) => CURP_NOMBRE.vocales.includes(c)));
  const consonanteInterna = (p) => letraDeCurp([...p.slice(1)].find((c) => !CURP_NOMBRE.vocales.includes(c)));
  /* Las letras que la CURP debe tener según el nombre; null si falta el nombre o el primer apellido. */
  function letrasDeCurp({ nombre, primer, segundo }) {
    const n = palabraDeCurp(nombre, true), a1 = palabraDeCurp(primer), a2 = palabraDeCurp(segundo);
    if (!n || !a1) return null;
    return {
      p1: letraDeCurp(a1[0]), p2: vocalInterna(a1), p3: a2 ? letraDeCurp(a2[0]) : 'X', p4: letraDeCurp(n[0]),
      p14: consonanteInterna(a1), p15: a2 ? consonanteInterna(a2) : 'X', p16: consonanteInterna(n)
    };
  }
  /* Las 16 primeras posiciones de una CURP coherente con los datos (sin diferenciador ni dígito): para armar datos ficticios de prueba. */
  function prefijoCurp(datos, fechaISO, sexo, entidad) {
    const e = letrasDeCurp(datos);
    let cuatro = e.p1 + e.p2 + e.p3 + e.p4;
    if (CURP_NOMBRE.altisonantes.includes(cuatro)) cuatro = `${cuatro[0]}X${cuatro.slice(2)}`;
    return cuatro + fechaISO.slice(2, 4) + fechaISO.slice(5, 7) + fechaISO.slice(8, 10) + sexo + entidad + e.p14 + e.p15 + e.p16;
  }

  /* ---------- Formatos por tipo de dato ---------- */
  /* Cada formato y cada cruzada reciben la configuración del formulario
     (cfg: la base fusionada con FORMKIT_CONFIG en el navegador; la del
     servidor en validar.mjs). Sus textos viven en cfg.mensajes, así que un
     formulario los cambia sin tocar este archivo (por ejemplo, a «usted»), y
     sus límites (ámbito, CURP) se leen de cfg, no de la base. */
  const FORMATOS = {
    nombre: {
      descripcion: 'Nombre o apellido de persona',
      inputmode: 'text', autocomplete: 'given-name',
      /* El apóstrofo tipográfico (’ ‘ ʼ, el que pone el teclado del iPhone) y el acento suelto
         cuentan como apóstrofo: «D’Angelo» se guarda como «D'Angelo». */
      normaliza: (v) => recorta(v).replace(/[\u2018\u2019\u02BC\u00B4`]/g, "'"),
      valida: (v, a = {}, cfg = CONFIG) => {
        const M = cfg.mensajes;
        if (!/^[\p{L}\p{M}' .\-]+$/u.test(v)) return M.fmtNombre;
        if (v.length > (a.maxlength || 80)) return plantilla(M.fmtNombreLargo, { max: a.maxlength || 80 });
        return '';
      }
    },
    correo: {
      descripcion: 'Correo electrónico',
      inputmode: 'email', autocomplete: 'email',
      dominiosFrecuentes: ['gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com', 'icloud.com', 'live.com.mx', 'hotmail.es'],
      normaliza: (v) => recorta(v).toLowerCase(),
      valida: (v, a = {}, cfg = CONFIG) => {
        const M = cfg.mensajes;
        if (v.length > (a.maxlength || 120)) return plantilla(M.fmtCorreoLargo, { max: a.maxlength || 120 });
        /* Un espacio dentro del correo no se quita en silencio: «ana lopez@…» puede no ser «analopez@…». */
        if (/\s/.test(v)) return M.fmtCorreoEspacios;
        const partes = v.split('@');
        if (partes.length !== 2 || !partes[0] || !partes[1]) return M.fmtCorreoArroba;
        /* Antes de la arroba: sin comas ni signos que un correo no lleva, y sin un punto al principio, al final o dos seguidos. */
        if (/[,;:<>()[\]\\"]/.test(partes[0]) || /^\.|\.$|\.\./.test(partes[0])) return M.fmtCorreoUsuario;
        /* Después: nombres separados por un punto (letras, números y guiones), sin puntos seguidos, y al final al menos dos letras. */
        if (!/^[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?(?:\.[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?)*\.(?:\p{L}{2,}|xn--[a-z0-9-]+)$/u.test(partes[1])) return M.fmtCorreoDominio;
        return '';
      },
      /* Sugerencia sin bloqueo para errores de dedo frecuentes («gmial.com»). */
      sugiere: (v, cfg = CONFIG) => {
        const dom = (v.split('@')[1] || '').toLowerCase();
        if (!dom || FORMATOS.correo.dominiosFrecuentes.includes(dom)) return '';
        const cerca = FORMATOS.correo.dominiosFrecuentes.find((d) => distancia(d, dom) === 1);
        return cerca ? plantilla(cfg.mensajes.fmtCorreoSugerencia, { correo: `${v.split('@')[0]}@${cerca}` }) : '';
      }
    },
    telefono: {
      descripcion: 'Teléfono de México: diez dígitos',
      inputmode: 'tel', autocomplete: 'tel-national',
      /* Se aceptan espacios, guiones y paréntesis al escribir. Se retira lo que
         antes se marcaba y ya no forma parte del número: la lada del país (+52 o
         52), el 1 que seguía al 52 en los celulares («+52 1 55…»), y el 044, 045
         o 01 de las llamadas desde un fijo. Diez dígitos se dejan como están
         aunque empiecen con 52. La regla de diez dígitos es la de México y debe
         confirmarse con el plan de numeración vigente [Fuente: __]. */
      normaliza: (v) => {
        const d = soloDigitos(v);
        if (d.length === 12 && (d.startsWith('52') || d.startsWith('01'))) return d.slice(2);
        if (d.length === 13 && (d.startsWith('521') || d.startsWith('044') || d.startsWith('045'))) return d.slice(3);
        return d;
      },
      valida: (v, a = {}, cfg = CONFIG) => (/^\d{10}$/.test(v) ? '' : cfg.mensajes.fmtTelefono)
    },
    cp: {
      descripcion: 'Código postal: cinco dígitos, se conserva como texto',
      inputmode: 'numeric', autocomplete: 'postal-code',
      normaliza: (v) => soloDigitos(v),
      /* Con data-ambito="nacional" en el campo se acepta cualquier código del
         país (domicilio fuera de la Ciudad); si no, solo los del ámbito. */
      valida: (v, a = {}, cfg = CONFIG) => {
        if (!/^\d{5}$/.test(v)) return cfg.mensajes.fmtCp;
        const am = a.ambito === 'nacional' ? null : cfg.ambito && cfg.ambito.cp;
        if (am && (v < am.min || v > am.max)) return am.mensaje;
        return '';
      }
    },
    curp: {
      descripcion: 'CURP: 18 caracteres',
      inputmode: 'text', autocomplete: 'off',
      normaliza: (v) => sinAcentos(recorta(v)).toUpperCase().replace(/\s/g, ''),
      /* Lo pegado se limpia antes de medir el largo (P155): «PUEF 900515 HDFRJL04» o con guiones cabe en 18. */
      limpiaPegado: (v) => sinAcentos(v).toUpperCase().replace(/[\s.\-]/g, ''),
      valida: (v, a = {}, cfg = CONFIG) => {
        const M = cfg.mensajes, C = cfg.curp || CURP;
        if (v.length !== C.largo) return plantilla(M.fmtCurpLargo, { largo: C.largo, n: v.length });
        if (!C.re.test(v)) return M.fmtCurpEstructura;
        if (!fechaDeCurp(v)) return M.fmtCurpFecha;
        if (fechaDeCurp(v) > hoyISO()) return M.fmtCurpFutura;
        if (!C.entidades.includes(v.slice(11, 13))) return M.fmtCurpEntidad;
        if (C.verificarDigito && digitoCurp(v) !== v[17]) return M.fmtCurpDigito;
        return '';
      },
      /* Datos derivables para mostrarlos en solo lectura (minimización). */
      deriva: (v) => ({ fechaNacimiento: fechaDeCurp(v), sexo: v[10], entidad: v.slice(11, 13) })
    },
    rfc: {
      descripcion: 'RFC: 12 caracteres (persona moral) o 13 (persona física). Estructura a confirmar con el emisor [Fuente: __]',
      inputmode: 'text', autocomplete: 'off',
      normaliza: (v) => sinAcentosSalvoEnie(recorta(v)).toUpperCase().replace(/[\s-]/g, ''),
      limpiaPegado: (v) => sinAcentosSalvoEnie(v).toUpperCase().replace(/[\s.\-]/g, ''),
      valida: (v, a = {}, cfg = CONFIG) => {
        if (!/^([A-ZÑ&]{3,4})(\d{6})([A-Z0-9]{3})$/.test(v)) return cfg.mensajes.fmtRfc;
        const aa = Number(v.slice(-9, -7)), mm = Number(v.slice(-7, -5)), dd = Number(v.slice(-5, -3));
        if (!esFechaReal(2000 + aa, mm, dd) && !esFechaReal(1900 + aa, mm, dd)) return cfg.mensajes.fmtRfcFecha;
        return '';
      }
    },
    numero: {
      descripcion: 'Número entero o decimal con mínimo, máximo y paso configurables en el campo',
      inputmode: 'decimal', autocomplete: 'off',
      /* Una coma se toma como punto decimal («12,5» → 12.5), salvo que agrupe miles
         («1,500», «12,345.50»): eso no se adivina, se pide escribirlo sin comas. */
      normaliza: (v) => { const t = recorta(v).replace(/\s/g, ''); return CON_MILES.test(t) ? t : t.replace(',', '.'); },
      valida: (v, a = {}, cfg = CONFIG) => {
        const M = cfg.mensajes;
        if (CON_MILES.test(v)) return plantilla(M.fmtNumeroMiles, { numero: v.replace(/,/g, '') });
        if (!/^-?\d+(\.\d+)?$/.test(v)) return M.fmtNumero;
        /* data-enteros: conteos (árboles, personas, parcialidades). */
        if (a.enteros !== undefined && !/^-?\d+$/.test(v)) return M.fmtNumeroEntero;
        const n = Number(v);
        /* El paso cuenta desde el mínimo, como en HTML; con tolerancia de redondeo para pasos decimales. */
        const paso = a.step && a.step !== 'any' ? Number(a.step) : 0;
        if (paso > 0) {
          const k = (n - (a.min !== undefined && a.min !== '' ? Number(a.min) : 0)) / paso;
          if (Math.abs(k - Math.round(k)) > 1e-9) return paso === 1 ? M.fmtNumeroEntero : plantilla(M.fmtNumeroPaso, { paso: a.step });
        }
        if (a.min !== undefined && a.min !== '' && n < Number(a.min)) return plantilla(M.fmtNumeroMin, { min: a.min });
        if (a.max !== undefined && a.max !== '' && n > Number(a.max)) return plantilla(M.fmtNumeroMax, { max: a.max });
        return '';
      }
    },
    fecha: {
      descripcion: 'Fecha real con límites configurables: se guarda como AAAA-MM-DD y la persona la ve como día/mes/año',
      inputmode: 'numeric', autocomplete: 'off',
      /* Escrita como día/mes/año («15/03/2026», en un campo de texto o en el servidor) se guarda como AAAA-MM-DD. */
      normaliza: (v) => { const t = recorta(v); return isoDeDma(t) || t; },
      valida: (v, a = {}, cfg = CONFIG) => {
        const M = cfg.mensajes;
        const m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (!m || !esFechaReal(Number(m[1]), Number(m[2]), Number(m[3]))) return M.fmtFecha;
        if (a.max && v > a.max) return a.max === hoyISO() ? M.fmtFechaFutura : plantilla(M.fmtFechaMax, { fecha: dmaDeIso(a.max) || a.max });
        if (a.min && v < a.min) return plantilla(M.fmtFechaMin, { fecha: dmaDeIso(a.min) || a.min });
        /* Sin otro límite que lo diga, un año de 1900 a 2100: «0100» o «9999» son errores de dedo, no fechas. */
        if (Number(m[1]) < 1900 || Number(m[1]) > 2100) return M.fmtFechaAnio;
        return '';
      }
    },
    'fecha-dma': {
      descripcion: 'Fecha real escrita como día/mes/año (DD/MM/AAAA), sin calendario; para la fecha de nacimiento',
      inputmode: 'numeric', autocomplete: 'off',
      normaliza: (v) => { const iso = isoDeDma(v); return iso ? dmaDeIso(iso) : recorta(v); },
      limpiaPegado: limpiaFechaPegada,
      valida: (v, a = {}, cfg = CONFIG) => {
        const M = cfg.mensajes;
        const iso = isoDeDma(v);
        /* «23/07/85»: el año de dos cifras no se adivina; se pide completo. */
        if (!iso && /^\d{1,2}\s*[/.\- ]\s*\d{1,2}\s*[/.\- ]\s*\d{2}$/.test(v)) return M.fmtFechaDmaAnio;
        if (!iso) return M.fmtFechaDma;
        if (Number(iso.slice(0, 4)) < 1900) return M.fmtFechaDmaAnio;
        /* En el navegador llega data-no-futura; en el servidor, max ya resuelto a hoy. */
        const max = a.max || (a.noFutura !== undefined ? hoyISO() : '');
        if (max && iso > max) return max === hoyISO() ? M.fmtFechaFutura : plantilla(M.fmtFechaMax, { fecha: dmaDeIso(max) });
        if (a.min && iso < a.min) return plantilla(M.fmtFechaMin, { fecha: dmaDeIso(a.min) });
        /* Sin otro límite que lo diga, el año llega hasta 2100: «9999» es un error de dedo. */
        if (Number(iso.slice(0, 4)) > 2100) return M.fmtFechaDmaAnio;
        return '';
      }
    },
    hora: {
      descripcion: 'Hora en formato de 24 horas',
      inputmode: 'numeric', autocomplete: 'off',
      normaliza: (v) => recorta(v),
      valida: (v, a = {}, cfg = CONFIG) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? '' : cfg.mensajes.fmtHora)
    },
    texto: {
      descripcion: 'Texto libre con longitud mínima y máxima; neutraliza marcado y caracteres de control',
      inputmode: 'text', autocomplete: 'off',
      normaliza: (v) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim(),
      valida: (v, a = {}, cfg = CONFIG) => {
        const M = cfg.mensajes;
        if (a.minlength && v.length < Number(a.minlength)) return plantilla(M.fmtTextoMin, { min: a.minlength, n: v.length });
        if (a.maxlength && v.length > Number(a.maxlength)) return plantilla(M.fmtTextoMax, { max: a.maxlength, n: v.length });
        if (a.legible !== undefined && !pareceTexto(v)) return M.fmtTextoLegible;
        return '';
      }
    },
    coordenadas: {
      descripcion: 'Latitud y longitud dentro del rectángulo envolvente configurado',
      inputmode: 'decimal', autocomplete: 'off',
      normaliza: (v) => recorta(v).replace(/\s/g, ''),
      valida: (v, a = {}, cfg = CONFIG) => {
        const m = v.match(/^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/);
        if (!m) return cfg.mensajes.fmtCoordenadas;
        const lat = Number(m[1]), lon = Number(m[2]);
        if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return cfg.mensajes.fmtCoordenadasRango;
        const b = cfg.ambito && cfg.ambito.coordenadas;
        if (b && (lat < b.latMin || lat > b.latMax || lon < b.lonMin || lon > b.lonMax)) return b.mensaje;
        return '';
      }
    },
    folio: {
      descripcion: 'Folio o clave alfanumérica con guiones',
      inputmode: 'text', autocomplete: 'off',
      normaliza: (v) => recorta(v).toUpperCase().replace(/\s/g, ''),
      valida: (v, a = {}, cfg = CONFIG) => (/^[A-Z0-9][A-Z0-9-]{2,}$/.test(v) && v.length <= (a.maxlength || 40) ? '' : cfg.mensajes.fmtFolio)
    },
    /* Folio fiscal (UUID) de una factura: 32 dígitos hexadecimales en grupos
       8-4-4-4-12, 36 caracteres. Se acepta en minúsculas y sin guiones, y se
       guarda en mayúsculas con ellos. Comprueba la forma, no que la factura exista. */
    'folio-fiscal': {
      descripcion: 'Folio fiscal (UUID) de una factura: 32 dígitos hexadecimales en grupos 8-4-4-4-12',
      inputmode: 'text', autocomplete: 'off',
      normaliza: (v) => {
        const t = recorta(v).toUpperCase().replace(/\s/g, '');
        const solo = t.replace(/-/g, '');
        return /^[0-9A-F]{32}$/.test(solo) ? `${solo.slice(0, 8)}-${solo.slice(8, 12)}-${solo.slice(12, 16)}-${solo.slice(16, 20)}-${solo.slice(20)}` : t;
      },
      limpiaPegado: (v) => CONFIG.formatos['folio-fiscal'].normaliza(v),
      valida: (v, a = {}, cfg = CONFIG) => (/^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/.test(v) ? '' : cfg.mensajes.fmtFolioFiscal)
    },
    /* Confirmación escrita de algo que no se deshace (P240): data-palabra="CANCELAR". Minúsculas y
       espacios alrededor no cuentan. No es un dato: el sistema la comprueba y la descarta. */
    palabra: {
      descripcion: 'Palabra que se escribe para confirmar algo que no se deshace (data-palabra)',
      inputmode: 'text', autocomplete: 'off',
      normaliza: (v) => recorta(v).toLocaleUpperCase('es-MX'),
      valida: (v, a = {}, cfg = CONFIG) => {
        const palabra = recorta(a.palabra || '').toLocaleUpperCase('es-MX');
        return palabra && v === palabra ? '' : plantilla(cfg.mensajes.fmtPalabra, { palabra });
      }
    },
    contrasena: {
      descripcion: 'Contraseña: sin límite máximo restrictivo ni bloqueo del pegado',
      inputmode: 'text', autocomplete: 'new-password',
      normaliza: (v) => String(v ?? ''),
      valida: (v, a = {}, cfg = CONFIG) => {
        const min = Number(a.minlength || 12);
        if (v.length < min) return plantilla(cfg.mensajes.fmtContrasenaMin, { min });
        if (a.maxlength && v.length > Number(a.maxlength)) return plantilla(cfg.mensajes.fmtContrasenaMax, { max: a.maxlength });
        return '';
      }
    },
    'codigo-correo': {
      descripcion: 'Código de 6 números que llega por correo; se acepta con espacios o guion',
      inputmode: 'numeric', autocomplete: 'one-time-code',
      normaliza: (v) => String(v ?? '').replace(/[\s-]/g, ''),
      valida: (v, a = {}, cfg = CONFIG) => (/^\d{6}$/.test(v) ? '' : cfg.mensajes.fmtCodigoCorreo)
    }
  };

  /* Distancia de edición acotada a 1 para sugerir dominios de correo. */
  function distancia(a, b) {
    if (a === b) return 0;
    if (Math.abs(a.length - b.length) > 1) return 2;
    let i = 0, j = 0, d = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      d++; if (d > 1) return 2;
      if (a.length > b.length) i++; else if (b.length > a.length) j++; else { if (a[i + 1] === b[j] && a[i] === b[j + 1]) { i += 2; j += 2; } else { i++; j++; } }
    }
    return d + (a.length - i) + (b.length - j);
  }

  /* ---------- Validaciones cruzadas ----------
     Reciben los valores ya normalizados de los campos que relacionan y
     devuelven '' o el mensaje. Nunca corren hasta que ambos campos tengan
     valor y hayan pasado su validación individual. `bloquea` indica si por
     omisión impide continuar; el campo puede degradarlo a advertencia. */
  const CRUZADAS = {
    'curp-fecha': {
      descripcion: 'La fecha de nacimiento coincide con la contenida en la CURP',
      campos: ['curp', 'fecha'], bloquea: true,
      /* La fecha puede venir como AAAA-MM-DD (formato «fecha») o DD/MM/AAAA («fecha-dma»). */
      valida: ({ curp, fecha }, a = {}, cfg = CONFIG) => (fechaDeCurp(curp) === (isoDeDma(fecha) || fecha) ? '' : cfg.mensajes.czCurpFecha)
    },
    'curp-sexo': {
      descripcion: 'El sexo declarado coincide con la posición 11 de la CURP',
      campos: ['curp', 'sexo'], bloquea: false,
      valida: ({ curp, sexo }, a = {}, cfg = CONFIG) => (!sexo || curp[10] === String(sexo).toUpperCase()[0] ? '' : cfg.mensajes.czCurpSexo)
    },
    'curp-entidad': {
      descripcion: 'La entidad de nacimiento coincide con las posiciones 12 y 13 de la CURP',
      campos: ['curp', 'entidad'], bloquea: false,
      valida: ({ curp, entidad }, a = {}, cfg = CONFIG) => (!entidad || curp.slice(11, 13) === String(entidad).toUpperCase() ? '' : cfg.mensajes.czCurpEntidad)
    },
    /* La CURP y el nombre son coherentes (no prueba que la CURP exista). */
    'curp-nombre': {
      descripcion: 'Las letras de la CURP corresponden al nombre y al primer apellido (posiciones 1, 2, 4, 14 y 16)',
      campos: ['curp', 'nombre', 'primer'], bloquea: true,
      valida: ({ curp, nombre, primer }, a = {}, cfg = CONFIG) => {
        const e = letrasDeCurp({ nombre, primer, segundo: '' });
        if (!e) return '';
        /* La posición 3 viene de la propia CURP: así se reconoce la palabra altisonante sin pedir el segundo apellido. */
        const p2 = CURP_NOMBRE.altisonantes.includes(e.p1 + e.p2 + curp[2] + e.p4) ? 'X' : e.p2;
        return curp[0] === e.p1 && curp[1] === p2 && curp[3] === e.p4 && curp[13] === e.p14 && curp[15] === e.p16 ? '' : cfg.mensajes.curpNombre;
      }
    },
    /* El segundo apellido es opcional: sin él, la CURP lleva X en las posiciones 3 y 15. */
    'curp-segundo-apellido': {
      descripcion: 'Las letras de la CURP corresponden al segundo apellido (posiciones 3 y 15); sin segundo apellido, la CURP lleva X en las dos',
      campos: ['curp', 'segundo'], opcionales: ['segundo'], bloquea: true,
      valida: ({ curp, segundo }, a = {}, cfg = CONFIG) => {
        const a2 = palabraDeCurp(segundo);
        if (!a2) return curp[2] === 'X' && curp[14] === 'X' ? '' : cfg.mensajes.curpSinSegundo;
        return curp[2] === letraDeCurp(a2[0]) && curp[14] === consonanteInterna(a2) ? '' : cfg.mensajes.curpNombre;
      }
    },
    'rango-fechas': {
      descripcion: 'La fecha final no es anterior a la inicial',
      campos: ['inicio', 'fin'], bloquea: true,
      /* Se comparan como AAAA-MM-DD aunque se escriban día/mes/año («fecha-dma»). */
      valida: ({ inicio, fin }, a = {}, cfg = CONFIG) => ((isoDeDma(fin) || fin) >= (isoDeDma(inicio) || inicio) ? '' : cfg.mensajes.czRangoFechas)
    },
    'rango-horas': {
      descripcion: 'La hora final es posterior a la inicial cuando es el mismo día',
      campos: ['inicio', 'fin'], bloquea: true,
      valida: ({ inicio, fin }, a = {}, cfg = CONFIG) => (fin > inicio ? '' : cfg.mensajes.czRangoHoras)
    },
    'igual': {
      descripcion: 'Confirmación idéntica al original (correo, contraseña)',
      campos: ['original', 'confirmacion'], bloquea: true,
      valida: ({ original, confirmacion }, a = {}, cfg = CONFIG) => (original === confirmacion ? '' : cfg.mensajes.czIgual)
    },
    'edad': {
      descripcion: 'Edad calculada dentro de la mínima y máxima que exige el formulario',
      campos: ['fecha'], bloquea: true,
      valida: ({ fecha }, a = {}, cfg = CONFIG) => {
        /* La fecha llega como AAAA-MM-DD o, con «fecha-dma», como día/mes/año. */
        const iso = isoDeDma(fecha);
        if (!iso) return '';
        const e = edadEn(iso, hoyISO());
        if (a.edadMin !== undefined && e < Number(a.edadMin)) return plantilla(cfg.mensajes.edadMinima, { edad: a.edadMin });
        if (a.edadMax !== undefined && e > Number(a.edadMax)) return plantilla(cfg.mensajes.edadMaxima, { edad: a.edadMax });
        return '';
      }
    },
    'edad-calculada': {
      descripcion: 'La edad es la que sale de la fecha de nacimiento (para un campo de edad que se calcula; el servidor no la acepta de otra)',
      campos: ['fecha', 'edad'], bloquea: true,
      valida: ({ fecha, edad }, a = {}, cfg = CONFIG) => {
        const iso = isoDeDma(fecha);
        if (!iso) return '';
        return String(edadEn(iso, hoyISO())) === String(Number(edad)) ? '' : cfg.mensajes.czEdadCalculada;
      }
    },
    'cp-colonia': {
      descripcion: 'El código postal pertenece a la alcaldía y colonia elegidas (advertencia, no bloqueo)',
      campos: ['cp', 'colonia'], bloquea: false,
      valida: ({ cp, colonia }, a = {}, cfg = CONFIG) => {
        const cat = a.catalogo || [];
        if (!cat.length) return '';
        const ok = cat.some((fila) => fila.cp === cp && fila.colonia === colonia);
        return ok ? '' : cfg.mensajes.czCpColonia;
      }
    }
  };

  /* «curp-fecha-dma»: el mismo cruce, para los formularios que piden la fecha como día/mes/año. */
  CRUZADAS['curp-fecha-dma'] = { ...CRUZADAS['curp-fecha'], descripcion: 'La fecha de nacimiento (día/mes/año) coincide con la contenida en la CURP' };

  /* ---------- Archivos ---------- */
  const ARCHIVOS = {
    extensiones: ['jpg', 'jpeg', 'png', 'pdf'],
    mb: 8,                 /* máximo por archivo, medido después de optimizar */
    mbTotal: 25,
    max: 5,
    minBytes: 1,           /* un archivo vacío se rechaza */
    /* Firmas (primeros bytes) por tipo real: la extensión se falsifica.
       El servidor repite esta comprobación. */
    firmas: {
      jpg: [[0xFF, 0xD8, 0xFF]], jpeg: [[0xFF, 0xD8, 0xFF]],
      png: [[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]],
      pdf: [[0x25, 0x50, 0x44, 0x46]],
      webp: [[0x52, 0x49, 0x46, 0x46]],
      gif: [[0x47, 0x49, 0x46, 0x38]],
      heic: [[0x00, 0x00, 0x00]] /* HEIC lleva «ftyp» en el byte 4; se comprueba aparte */
    },
    /* topePrevio: una foto que pesa más de tantas veces el máximo no se lee (P166): leerla entera
       podía trabar el teléfono antes de saber que no cabría ni optimizada. */
    optimiza: { tipos: ['jpg', 'jpeg', 'png', 'webp'], lado: 2048, calidad: 0.82, topePrevio: 4 },
    imagen: { anchoMin: 320, altoMin: 240 },
    conservarExif: false,  /* decisión C6: la ubicación de la foto viaja solo si el formulario la pide y la persona lo sabe */
    nombreMax: 120
  };

  /* ---------- Configuración ---------- */
  const CONFIG = {
    version: '1.10.3',
    idioma: 'es-MX',
    /* horas24: el reloj de las fechas que se muestran (acuse, borrador, resultado); false, con a.m. y p.m. */
    fechas: { zonaHoraria: 'America/Mexico_City', horas24: true },
    /* Ámbito territorial. `cp` restringe el rango; `coordenadas` el
       rectángulo envolvente. Un formulario de alcance nacional pone null. */
    ambito: {
      cp: { min: '01000', max: '16999', mensaje: 'Ese código postal no es de la Ciudad de México: los de la Ciudad van del 01000 al 16999.' },
      coordenadas: { latMin: 19.05, latMax: 19.6, lonMin: -99.37, lonMax: -98.94, mensaje: 'El punto queda fuera de la Ciudad de México. Revisa las coordenadas.' }
    },
    textoLegible: TEXTO_LEGIBLE,
    curp: CURP,
    formatos: FORMATOS,
    cruzadas: CRUZADAS,
    archivos: ARCHIVOS,
    borrador: { ttlDias: 14, retardoMs: 600, visibleMs: 2500 },
    envio: { timeoutMs: 15000 },
    /* Cuánto se queda a la vista el éxito del aviso «trabajando» antes de quitarse solo. */
    trabajando: { exitoMs: 2500 },
    /* El acuse (folio y fecha, sin datos de la persona) se guarda en el dispositivo
       y se vuelve a mostrar si la persona recarga la página durante estas horas. */
    acuse: { horasVisible: 24 },
    anuncios: { retardoMs: 50 },
    combo: { maxResultados: 8 },
    /* Módulo «mas-usadas»: cuántas opciones van arriba, desde cuántos usos cuenta una y qué tan larga debe ser la lista. */
    masUsadas: { max: 3, minUsos: 2, minOpciones: 8 },
    chips: { max: 5, clave: 'sia-chips' },
    /* Visor de documentos: dónde está pdf.js (vacío: vendor/pdfjs-dist/ junto
       al paquete), desde qué ancho queda fijo junto a lo que se revisa en lugar
       de abrirse a pantalla completa, y la espera para repintar al cambiar el tamaño. */
    visor: { pdfjs: '', fijoDesde: '(min-width: 1024px)', retardoMs: 250 },
    /* Módulo «ocr»: rutas de tesseract.js, su núcleo y el modelo de idioma, si no están en vendor/ junto al estándar; resolución del reconocimiento. */
    ocr: { tesseract: '', nucleo: '', idiomas: '', idioma: 'spa', ppp: 300 },
    mensajes: {
      prefijoError: 'Error:',
      obligatorioTexto: 'Completa «{etiqueta}».',
      obligatorioOpcion: 'Elige una opción en «{etiqueta}».',
      obligatorioCasilla: 'Marca la casilla «{etiqueta}» para continuar.',
      obligatorioArchivos: 'Agrega al menos un archivo en «{etiqueta}».',
      obligatorioOtro: 'Escribe cuál es la otra opción en «{etiqueta}».',
      minimoOpciones: 'Elige al menos {min} opciones en «{etiqueta}».',
      maximoOpciones: 'Elige como máximo {max} opciones en «{etiqueta}».',
      soloLista: 'Elige una opción de la lista en «{etiqueta}».',
      repiteOpcion: '«{texto}» ya está en la lista: elige esa opción.',
      edadMinima: 'Se requiere una edad mínima de {edad} años.',
      edadMaxima: 'La edad máxima es de {edad} años.',
      curpNombre: 'La CURP no corresponde con el nombre y los apellidos que escribiste. Escríbelos tal como aparecen en tu CURP.',
      curpSinSegundo: 'Tu CURP indica que tienes segundo apellido. Escríbelo tal como aparece en tu CURP.',
      /* Formatos (fmt…) y cruzadas (cz…): un formulario que habla de usted los cambia aquí. */
      fmtNombre: 'Escribe solo letras, espacios, apóstrofe, guion o punto. Ejemplo: María José',
      fmtNombreLargo: 'El nombre es demasiado largo: usa hasta {max} caracteres.',
      fmtCorreoLargo: 'El correo es demasiado largo: usa hasta {max} caracteres.',
      fmtCorreoArroba: 'El correo necesita una sola arroba, con texto antes y después. Ejemplo: nombre@dominio.mx',
      fmtCorreoDominio: 'Revisa lo que va después de la arroba: nombres separados por un punto, sin puntos seguidos. Ejemplo: nombre@dominio.mx',
      fmtCorreoUsuario: 'Revisa lo que va antes de la arroba: sin comas ni espacios, y sin un punto al principio, al final o dos seguidos. Ejemplo: nombre.apellido@dominio.mx',
      fmtCorreoEspacios: 'El correo no lleva espacios: revísalo y quítalos. Ejemplo: nombre@dominio.mx',
      fmtCorreoSugerencia: '¿Quisiste escribir {correo}?',
      fmtTelefono: 'Escribe 10 dígitos, sin lada internacional. Ejemplo: 5512345678',
      fmtCp: 'El código postal lleva 5 dígitos. Ejemplo: 01000',
      fmtCurpLargo: 'La CURP tiene {largo} caracteres; escribiste {n}.',
      fmtCurpEstructura: 'La CURP no tiene la estructura esperada. Revísala tal como aparece en tu documento.',
      fmtCurpFecha: 'La fecha dentro de la CURP (posiciones 5 a 10) no es una fecha real. Revísala.',
      fmtCurpFutura: 'La fecha de nacimiento dentro de la CURP está en el futuro. Revísala.',
      fmtCurpEntidad: 'La entidad de nacimiento dentro de la CURP (posiciones 12 y 13) no corresponde a ninguna clave. Revísala.',
      fmtCurpDigito: 'El último carácter de la CURP no coincide con el resto. Revisa que la hayas copiado completa y sin cambiar letras por números.',
      fmtRfc: 'El RFC lleva 3 o 4 letras, 6 dígitos de fecha y 3 caracteres finales. Ejemplo: XAXX010101000',
      fmtRfcFecha: 'La fecha dentro del RFC no es una fecha real. Revísala.',
      fmtNumero: 'Escribe solo números; para decimales usa punto. Ejemplo: 12.5',
      fmtNumeroMiles: 'Escribe el número sin comas, por ejemplo {numero}.',
      fmtNumeroEntero: 'Escribe un número entero, sin decimales.',
      fmtNumeroPaso: 'Usa múltiplos de {paso}.',
      fmtNumeroMin: 'El valor mínimo es {min}.',
      fmtNumeroMax: 'El valor máximo es {max}.',
      fmtFecha: 'Escribe una fecha real como día/mes/año. Ejemplo: 15/03/2026',
      fmtFechaAnio: 'Revisa el año: escribe una fecha entre 1900 y 2100.',
      fmtFechaDma: 'Escribe una fecha real como día/mes/año. Ejemplo: 23/07/1985',
      fmtFechaDmaAnio: 'Revisa el año: escribe los cuatro dígitos, entre 1900 y 2100. Ejemplo: 1985',
      fmtFechaFutura: 'La fecha no puede ser posterior a hoy.',
      fmtFechaMax: 'La fecha no puede ser posterior al {fecha}.',
      fmtFechaMin: 'La fecha no puede ser anterior al {fecha}.',
      fmtHora: 'Escribe la hora en formato de 24 horas, HH:MM. Ejemplo: 14:30',
      fmtTextoMin: 'Escribe al menos {min} caracteres; van {n}.',
      fmtTextoMax: 'Usa hasta {max} caracteres; van {n}.',
      fmtTextoLegible: 'Descríbelo con tus palabras, en una o dos frases completas.',
      fmtCoordenadas: 'Escribe latitud y longitud separadas por coma. Ejemplo: 19.4326,-99.1332',
      fmtCoordenadasRango: 'Las coordenadas están fuera de rango: la latitud va de -90 a 90 y la longitud de -180 a 180.',
      fmtFolio: 'Escribe el folio tal como aparece en tu acuse, con letras, números y guiones.',
      fmtPalabra: 'Escribe {palabra} para confirmar.',
      fmtFolioFiscal: 'El folio fiscal tiene 36 caracteres: números y letras de la A a la F, en grupos de 8, 4, 4, 4 y 12 separados por guiones. Cópialo como aparece en la factura.',
      fmtContrasenaMin: 'La contraseña necesita al menos {min} caracteres. Una frase larga es más segura que una palabra con símbolos.',
      fmtCodigoCorreo: 'El código tiene 6 números. Escríbelo como llegó en el correo.',
      fmtContrasenaMax: 'La contraseña admite hasta {max} caracteres.',
      czCurpFecha: 'La fecha de nacimiento no coincide con la CURP. Revisa que ambos datos estén correctos.',
      czCurpSexo: 'El sexo indicado no coincide con el de la CURP. Revisa ambos datos.',
      czCurpEntidad: 'La entidad de nacimiento no coincide con la de la CURP. Revisa ambos datos.',
      czRangoFechas: 'La fecha final no puede ser anterior a la fecha inicial.',
      czEdadCalculada: 'La edad no corresponde a la fecha de nacimiento.',
      czRangoHoras: 'La hora final debe ser posterior a la hora inicial.',
      czIgual: 'Los dos valores no coinciden. Escríbelos igual en ambos campos.',
      czCpColonia: 'El código postal no corresponde a la colonia elegida según el catálogo. Revisa ambos datos; si son correctos, puedes continuar.',
      minimoCaracteres: 'Escribe al menos {min} caracteres en «{etiqueta}»; van {n}.',
      maximoCaracteres: 'Usa hasta {max} caracteres en «{etiqueta}».',
      advertencia: 'Advertencia:',
      resumenUno: 'Para continuar, revisa 1 respuesta.',
      resumenVarios: 'Para continuar, revisa {n} respuestas.',
      resumenServidorUno: 'No se pudo enviar: revisa 1 respuesta.',
      resumenServidorVarios: 'No se pudo enviar: revisa {n} respuestas.',
      resumenContexto: '{contexto}: {mensaje}',
      confirmaTitulo: '¿Confirmas?',
      confirmaSi: 'Confirmar',
      confirmaNo: 'Volver sin cambios',
      dialogoCerrar: 'Cerrar',
      avisoQuitar: 'Quitar aviso',
      confirmaConsecuencias: 'Qué pasará:',
      confirmaIrreversible: 'No se puede deshacer.',
      palabraEtiqueta: 'Para confirmar, escribe {palabra}',
      palabraAyuda: 'El botón se activa cuando la palabra coincide.',
      resultadoHora: 'Quedó guardado a las {hora}',
      resultadoFechaHora: 'Quedó guardado el {fecha} a las {hora}',
      resultadoMotivo: 'Motivo',
      resultadoQueSigue: 'Qué sigue',
      descargaPreparando: 'Preparando el archivo…',
      descargaLista: 'Descarga iniciada.',
      descargaError: 'No se pudo preparar el archivo. Intenta de nuevo.',
      pasoAnuncio: 'Paso {n} de {total}: {titulo}.',
      pasoTexto: 'Paso {n} de {total}',
      pasoHecho: 'Hecho',
      pasoActual: 'En curso',
      pasoPendiente: 'Pendiente',
      pasoError: 'Con errores',
      palabraObligatorio: 'obligatorio',
      contrasenaMostrar: 'Mostrar contraseña',
      palabraSi: 'Sí',
      palabraNo: 'No',
      sinValor: 'No indicado',
      editar: 'Editar',
      hoy: 'Hoy',
      ahora: 'Ahora',
      copiado: 'Copiado al portapapeles.',
      copiarFallo: 'No se pudo copiar. Selecciona el texto y cópialo a mano.',
      compartirFallo: 'Tu navegador no permite compartir desde aquí.',
      borradorGuardado: 'Borrador guardado en este dispositivo.',
      enviando: 'Enviando…',
      envioError: 'No se pudo enviar. Lo que capturaste sigue aquí; intenta de nuevo.',
      envioTimeout: 'El envío tardó demasiado y se detuvo. Lo que capturaste sigue aquí; intenta de nuevo.',
      envioLimite: 'Por ahora no se reciben más envíos desde este dispositivo. Lo que capturaste no se perdió; intenta más tarde.',
      envioRecibido: 'Tu envío se recibió. No lo envíes de nuevo.',
      envioRecibidoFolio: 'Tu envío se recibió con el folio {folio}. Guárdalo; no lo envíes de nuevo.',
      borradorSinAlmacen: 'Este equipo no permite guardar el borrador: si cierras la página antes de enviar, lo que capturaste se pierde.',
      borradorDescartarTitulo: '¿Descartar el borrador?',
      borradorDescartarTexto: 'Se borra lo que capturaste en este dispositivo y no se puede deshacer.',
      borradorDescartarSi: 'Descartar borrador',
      acuseSinFolio: 'No llegó el folio. Guarda esta pantalla como constancia de tu envío.',
      archOptimizando: 'Optimizando…',
      /* Lo elegido todavía no sube (FRM-52): en una captura interna que guarda, FORMKIT_CONFIG.mensajes lo cambia a «al guardar». */
      archOptimizada: 'Se subirá al enviar · {peso} · optimizada',
      archPeso: 'Se subirá al enviar · {peso}',
      archQuitar: 'Quitar archivo {nombre}',
      archRechazoTitulo: 'No se agregó «{nombre}»:',
      archRechazoMax: 'solo se admiten {max} archivos.',
      archRechazoMaxUno: 'solo se admite un archivo.',
      archRechazoTipo: 'ese tipo de archivo no se admite. Los formatos son {formatos}.',
      archRechazoFirma: 'el contenido del archivo no corresponde a su extensión. Elige el archivo original.',
      archRechazoContrasena: 'el PDF tiene contraseña y nadie podría abrirlo. Guárdalo sin contraseña y vuelve a cargarlo.',
      archRechazoPeso: 'pesa {peso} y el máximo es {mb} MB. Reduce su tamaño o elige otro.',
      archRechazoFotoEnorme: 'pesa {peso}, demasiado para procesarla (el máximo es {mb} MB). Elige otra foto o redúcela antes.',
      archMasDe: 'más de {mb} MB',
      archFalloAlEnviar: 'No se agregó «{nombre}»: {motivo} Revísalo antes de enviar.',
      archProveedorFallo: 'No se pudieron recuperar los archivos que habías agregado. Agrégalos de nuevo.',
      archRechazoTotal: 'con él se superan los {mb} MB en total.',
      archRechazoVacio: 'el archivo está vacío.',
      archRechazoDuplicado: 'ya agregaste ese mismo archivo.',
      archRechazoDimension: 'la imagen es demasiado pequeña (mínimo {ancho} × {alto} píxeles).',
      archRechazoOptimizada: 'aun optimizada pesa {peso} y el máximo es {mb} MB.',
      archLimite: '{admitidos}: {formatos}. Hasta {max} archivos de {mb} MB cada uno.',
      archLimiteUno: '{admitidos}: {formatos}. Un archivo de hasta {mb} MB.',
      archFormatos: 'Formatos admitidos',
      archFormato: 'Formato admitido',
      archLleno: 'Ya agregaste los {max} archivos. Para cambiar uno, quítalo.',
      archLlenoUno: 'Ya agregaste el archivo. Para cambiarlo, quítalo.',
      archAgregado: 'Se agregó {nombre}.',
      archQuitado: 'Se quitó {nombre}.',
      archReintentar: 'Reintentar',
      comboUno: 'Un resultado disponible.',
      comboVarios: '{n} resultados disponibles.',
      comboNinguno: 'Sin resultados para «{texto}».',
      comboLibre: 'No está en la lista: se guarda como lo escribiste.',
      comboUsar: 'Usar «{texto}» (no está en la lista)',
      masUsadas: 'Las más usadas',
      masUsadasTodas: 'Toda la lista',
      masUsadasAnuncio: 'Al inicio: {grupo}.',
      comboSinLista: 'La lista no cargó: escribe el nombre como lo conoces. Se revisará al recibir tu envío.',
      tablaOrdenada: 'Ordenado por {columna}, {sentido}.',
      tablaAscendente: 'ascendente',
      tablaDescendente: 'descendente',
      tablaOrdenadaVista: 'Ordenado: {vista}.',
      /* Cambios sin guardar (módulo «cambios», FRM-89). */
      cambiosTexto: 'Hay cambios sin guardar. Si cierras, se pierden.',
      cambiosSeguir: 'Seguir editando',
      cambiosCerrar: 'Cerrar sin guardar',
      /* Aviso al centro mientras una operación tarda (módulo «trabajando», FRM-90). */
      trabajandoTexto: 'Trabajando…',
      trabajandoDetalle: 'No cierres esta ventana.',
      trabajandoListo: 'Listo.',
      trabajandoQuitar: 'Se cierra solo o con un clic.',
      cascadaEspera: 'Primero elige {padre}.',
      cascadaReiniciada: 'Se reinició «{etiqueta}» porque cambió «{padre}».',
      cascadaSinCatalogo: 'No se pudo cargar la lista; escribe el dato a mano.',
      paginacionRango: 'Mostrando {desde}–{hasta} de {total}',
      paginacionPagina: 'Página {n} de {total}',
      paginacionAnuncio: 'Página {n} de {total} cargada.',
      filaQuitar: 'Quitar fila {n}',
      filaAgregar: 'Agregar otro',
      filaConfirma: '¿Quitar esta fila? Tiene datos capturados.',
      repetibleMin: 'Agrega al menos {min} elementos en «{etiqueta}».',
      repetibleMax: 'Como máximo se admiten {max} elementos en «{etiqueta}».',
      mapaPunto: 'Punto marcado: {lat}, {lon}.',
      mapaFuera: 'El punto queda fuera de la Ciudad de México. Muévelo o escribe la dirección.',
      chipsBorrar: 'Borrar historial',
      chipsQuitar: 'Quitar {texto} de las sugerencias',
      chipsFijos: 'Respuestas frecuentes para {etiqueta}',
      chipsFijosContexto: '{nombre}, {contexto}',
      chipsFijosOrden: '{n} de {total}',
      chipsAgregado: 'Se agregó: {texto}',
      visorCargando: 'Cargando el documento…',
      visorError: 'No se pudo mostrar el documento aquí. Ábrelo en otra pestaña con el botón de la barra.',
      visorNavegador: 'Se muestra con el visor del navegador. Si no lo ves completo, ábrelo en otra pestaña con el botón de la barra.',
      visorHoja: 'Hoja {n} de {total}',
      visorGirarHoja: 'Girar esta hoja',
      visorGirarHojaNombre: 'Girar la hoja {n}',
      visorZoom: 'Acercamiento: {zoom}.',
      ocrBoton: 'Copiar texto de una zona',
      ocrBotonNombre: 'Copiar texto de una zona de la hoja',
      ocrInstruccion: 'Dibuja un recuadro sobre el texto que quieres copiar.',
      ocrTodaLaHoja: 'Toda la hoja {n}',
      ocrCancelar: 'Cancelar',
      ocrTitulo: 'Texto reconocido',
      ocrEtiqueta: 'Texto reconocido, para revisar y copiar',
      ocrRevisa: 'Revísalo antes de pegarlo: con sellos, firmas o letra a mano se equivoca.',
      ocrCopiar: 'Copiar texto',
      ocrOtraZona: 'Otra zona',
      ocrCerrar: 'Cerrar',
      ocrPreparandoZona: 'Preparando la zona…',
      ocrPreparando: 'Preparando el reconocimiento de texto (solo la primera vez)…',
      ocrLeyendo: 'Leyendo el texto…',
      ocrLeyendoAvance: 'Leyendo el texto… {n} %',
      ocrListo: 'Listo. Puedes corregirlo aquí antes de copiar.',
      ocrSinTexto: 'No se encontró texto en esa zona. Prueba con un recuadro más grande o con «Toda la hoja».',
      ocrError: 'No se pudo reconocer el texto en este equipo. Captúralo a mano; lo que llevas no se pierde.',
      ocrCopiado: 'Copiado. Pégalo en el campo con Ctrl+V.',
      ocrCopiaManual: 'El texto quedó seleccionado: cópialo con Ctrl+C.',
      /* Textos de los módulos que antes estaban escritos en su código: así también se cambian aquí. */
      archRechazoProceso: 'no se pudo procesar el archivo. Intenta de nuevo.',
      copiarBoton: 'Copiado',
      copiarBotonFallo: 'No se pudo copiar',
      enlaceNuevaPestana: '(se abre en otra pestaña)',
      descargaBoton: 'Preparando…',
      enlaceMapaSin: 'Ese texto no trae coordenadas. Pega el enlace completo de Google Maps (el que empieza con google.com/maps) o escribe las coordenadas.',
      enlaceMapaCorto: 'Los enlaces cortos de Google Maps no traen las coordenadas. Ábrelo en Google Maps: en el celular, mantén presionado el punto y copia los números que aparecen; en la computadora, haz clic derecho sobre el punto. Pégalos en «Coordenadas».',
      enlaceMapaCentro: 'Ese enlace marca el centro de la pantalla, no un punto: se tomaron las coordenadas {coordenadas}. Revisa que sea el lugar.',
      enlaceMapaTomadas: 'Coordenadas tomadas del enlace: {coordenadas}.',
      enlaceMapaOrden: 'se acomodaron latitud y longitud',
      enlaceMapaSigno: 'se agregó el signo menos a la longitud, que en la Ciudad siempre es negativa',
      enlaceMapaAnuncio: 'Coordenadas: {coordenadas}{notas}.',
      conjuncion: ' y ',
      fechaEdadCalculada: '{etiqueta}: {edad} años, según la fecha de nacimiento.',
      fechaAtajos: 'Atajos de periodo',
      fechaUltimos: 'Últimos {n} días',
      horaElige: 'Elige la hora',
      horaFueraDeLista: 'La hora actual no está en la lista: elige la más cercana.',
      sugerencia: 'Sugerencia: revísala.',
      fechaPeriodo: 'Periodo: del {desde} al {hasta}',
      curpDerivado: '{etiqueta}: {valor}, según la CURP.',
      sexoH: 'Hombre',
      sexoM: 'Mujer',
      sexoX: 'No binario',
      cascadaCpTomado: '{etiqueta}: {valor}, según el catálogo. Puedes corregirlo.',
      cascadaTomadaCp: '{etiqueta}: {valor}, según el código postal.',
      chipsHistorial: 'Usados antes en {etiqueta}',
      chipsQuitada: 'Sugerencia quitada.',
      chipsBorrado: 'Historial borrado.',
      mapaGestoTactil: 'Usa dos dedos para mover el mapa',
      mapaGestoRueda: 'Usa Ctrl + rueda para acercar',
      mapaGestoRuedaMac: 'Usa ⌘ + rueda para acercar',
      mapaSinBase: 'Sin mapa base configurado: puedes colocar y mover el punto igual, o escribir la dirección.',
      mapaMarcador: 'Punto marcado; arrástralo para moverlo',
      mapaConfirmar: 'Confirmar punto',
      mapaConfirmado: 'Punto confirmado',
      mapaSinConfirmar: 'sin confirmar: no se envía',
      mapaSinUbicacion: 'No se pudo obtener tu ubicación. Toca el mapa o escribe la dirección.',
      cargando: 'Cargando…',
      repetibleAgregado: 'Se agregó {etiqueta} {n}.',
      repetibleQuitado: 'Fila {n} quitada.',
      pestanaAnuncio: 'Pestaña {nombre}',
      paginacionAnterior: 'Anterior',
      paginacionSiguiente: 'Siguiente',
      paginacionMas: 'Cargar más',
      paginacionActual: 'Página {n}, actual',
      compartido: 'Compartido.',
      borradorRecuperado: 'Borrador recuperado en este dispositivo.',
      fechaHora: '{fecha} a las {hora}',
      borradorNoGuardar: 'Nada se guarda en este equipo mientras esta pestaña siga abierta. Si la cierras antes de enviar, lo que capturaste se pierde.',
      borradorRecuperadoPaso: 'Sigues en el paso {n} de {total}: «{titulo}».',
      borradorRecuperadoFalta: 'Por seguridad esto no se guarda en el equipo; vuelve a llenarlo: {campos}.',
      borradorArchivosFalta: 'Los archivos no se guardan en el equipo; vuelve a agregarlos en «{campos}».',
      borradorDescartado: 'Se descartó el borrador: el formulario empieza vacío.',
      borradorOtraPestana: 'Este formulario también está abierto en otra pestaña o ventana. Usa solo una: lo que se guarda en una reemplaza el borrador de la otra.',
      borradorEnviadoOtraPestana: 'Este formulario ya se envió desde otra pestaña o ventana, y aquí ya no se guarda el borrador. Si lo envías también desde aquí, llegará dos veces.',
      acuseCompartir: 'Folio: {folio}. Recibido el {fecha}.',
      cascadaElige: 'Elige una opción',
      copiarTexto: 'Copiar',
      paginacionPorPagina: 'Por página',
      pasosBarra: 'Avance del formulario',
      progresoPorCiento: '{n} por ciento',
      visorDocumento: 'Documento',
      mapaAcercar: 'Acercar',
      mapaAlejar: 'Alejar',
      mapaAproximada: 'Tu ubicación es aproximada (unos {metros} m a la redonda): revisa que el punto esté en el sitio y muévelo si hace falta.'
    }
  };

  return Object.assign(CONFIG, { pareceTexto, fechaDeCurp, digitoCurp, letrasDeCurp, prefijoCurp, isoDeDma, dmaDeIso, limpiaFechaPegada, pdfCifrado, guiaFechaDma, hoyISO, ahoraHM, horasCada, edadEn, plantilla, recorta, soloDigitos, distancia, formatosArchivo });
}));
