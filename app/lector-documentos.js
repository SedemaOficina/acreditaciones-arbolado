/* =========================================================
   lector-documentos.js · Lectura automática de la CURP y de la constancia de situación fiscal (P217)

   Reglas fijas, sin IA ni servicios externos (decisión de Liber del 11/12/2026, plan de validación con OCR e IA):
   la constancia de la CURP que descarga RENAPO y la constancia de situación fiscal que descarga el SAT son PDF que
   traen el texto adentro. pdf.js (el mismo del visor, vendor/pdfjs-dist) saca ese texto en el navegador y aquí se buscan
   los datos por su forma (la CURP, el RFC) o por su etiqueta («Nombre (s):», «Cadena Original Sello:»), nunca por su
   posición en la hoja. Probado el 11/12/2026 con 3 constancias de la CURP y 3 del SAT reales (no se guardan).

   Qué devuelve cada lectura: { requisito, leido, datos, alertas, senales }
     · leido: false si el archivo no trae texto (escaneado o foto) o no se pudo abrir; entonces no hay alertas: lo
       revisa la Secretaría como siempre.
     · alertas: lo que no cuadra con la cuenta, con un texto para la persona (de tú) y otro para el personal.
     · senales: lo que sólo ve el personal («revisar con atención»): el PDF no lo generó el sistema de origen, el RFC no
       está activo en el padrón. Son señales, no pruebas.
   NUNCA bloquea: la persona puede enviar de todos modos y el personal decide (decisión del 11/12/2026). En la etapa 3
   la API repite la lectura al recibir el archivo y la guarda; mientras, «Revisar» y el cotejo la repiten sobre el archivo.

   Se carga en el navegador y en Node (herramientas/probar-lector.mjs prueba las reglas con documentos ficticios).
   ========================================================= */
(function (global) {
  'use strict';

  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const REQUISITOS = ['curp', 'constancia_situacion_fiscal'];
  const PATRON_CURP = /\b([A-Z][AEIOUX][A-Z]{2}\d{6}[HMX][A-Z]{2}[B-DF-HJ-NP-TV-Z]{3}[A-Z0-9]\d)\b/g;
  const PATRON_RFC = /[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}/;

  /* ----- Ayudas puras ----- */
  // Para comparar nombres: mayúsculas, sin acentos ni diéresis (la Ñ queda como N en los dos lados), sin signos
  const normaliza = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
  const nombreCompleto = (p) => [p.nombre, p.primer_apellido, p.segundo_apellido].filter(Boolean).join(' ');
  // Dígito verificador de la CURP (RENAPO): los 17 primeros caracteres con su peso, módulo 10
  const DIC = '0123456789ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';
  function curpConDigitoValido(c) {
    if (!c || c.length !== 18) return false;
    let s = 0;
    for (let i = 0; i < 17; i++) { const v = DIC.indexOf(c[i]); if (v < 0) return false; s += v * (18 - i); }
    return String((10 - (s % 10)) % 10) === c[17];
  }
  // «11 de diciembre de 2026» o «11 DE DICIEMBRE DE 2026» → 2026-12-11
  function fechaEnTexto(t) {
    const m = String(t || '').match(/(\d{1,2})\s+de\s+([a-záéíóú]+)\s+de\s+(\d{4})/i);
    if (!m) return null;
    const mes = MESES.indexOf(normaliza(m[2]).toLowerCase()) + 1;
    return mes ? fechaValida(m[3], mes, m[1]) : null;
  }
  // E3-03: sólo una fecha que existe (sin mes 13 ni 31 de febrero); si no, como si no viniera
  function fechaValida(a, m, d) {
    const iso = `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const f = new Date(`${iso}T12:00:00Z`);
    return !Number.isNaN(f.getTime()) && f.toISOString().slice(0, 10) === iso ? iso : null;
  }
  // Las dos formas de fecha decididas (DECISIONES, 20/10; auditoría del 12/12, C5-02), las mismas de APD.fechaLarga y
  // APD.fechaCorta: aquí sin APD, porque el lector también corre fuera del navegador (herramientas/probar-lector.mjs)
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const fechaLegible = (iso) => { if (!iso) return ''; const [a, m, d] = iso.split('-'); return `${DIAS[new Date(Date.UTC(+a, +m - 1, +d, 12)).getUTCDay()]} ${Number(d)} de ${MESES[Number(m) - 1]} de ${a}`; };
  const fechaDato = (iso) => { if (!iso) return ''; const [a, m, d] = iso.split('-'); return `${d}/${m}/${a}`; };
  const valorDe = (texto, etiqueta) => { const m = texto.match(new RegExp(`${etiqueta}[ \\t]*([^\\n]*)`)); return m ? m[1].replace(/\s{2,}.*$/, '').trim() : ''; };

  /* ----- CURP (constancia de RENAPO) ----- */
  function leeCurp(texto, info = {}) {
    const curps = [...new Set((texto.match(PATRON_CURP) || []))];
    const es = /Clave [ÚU]nica de Registro de Poblaci[óo]n/i.test(texto) && curps.length > 0;
    return {
      es,
      curps,
      certificada: /CURP Certificada/i.test(texto),
      emitida: fechaEnTexto((texto.match(/Ciudad de M[ée]xico,? a ([^\n]+)/i) || [])[1]),
      origen: /JasperReports/i.test(info.creador || '') || /iText/i.test(info.productor || '')
    };
  }
  function revisaCurp(texto, info, persona) {
    const d = leeCurp(texto, info);
    const alertas = [];
    const senales = [];
    if (!d.es) {
      alertas.push({ clave: 'no_corresponde', persona: 'Este archivo no parece la constancia de tu CURP. Descárgala en gob.mx/curp y cárgala aquí.', personal: 'El archivo no parece una constancia de la CURP: no se encontró la clave ni el encabezado de RENAPO.' });
      return { datos: d, alertas, senales };
    }
    const propia = persona.curp && d.curps.includes(persona.curp);
    const curp = propia ? persona.curp : d.curps[0];
    d.curp = curp;
    if (!curpConDigitoValido(curp)) alertas.push({ clave: 'curp_digito', persona: `La CURP de este documento (${curp}) no es válida: su último carácter no corresponde. Revisa que sea la constancia que descargaste de gob.mx.`, personal: `La CURP del documento (${curp}) tiene el dígito verificador incorrecto.` });
    if (persona.curp && !propia) alertas.push({ clave: 'curp_distinta', persona: `La CURP de este documento (${curp}) no es la de tu cuenta (${persona.curp}).`, personal: `La CURP del documento (${curp}) no es la de la cuenta (${persona.curp}).` });
    const nombre = normaliza(nombreCompleto(persona));
    d.nombre_coincide = Boolean(nombre) && ` ${normaliza(texto)} `.includes(` ${nombre} `);
    if (nombre && !d.nombre_coincide) alertas.push({ clave: 'nombre_distinto', persona: `El nombre de este documento no es el de tu cuenta (${nombreCompleto(persona)}).`, personal: `El nombre de la cuenta (${nombreCompleto(persona)}) no aparece en el documento.` });
    if (!d.origen) senales.push({ clave: 'origen_distinto', personal: 'El PDF no lo generó el sistema de RENAPO (pudo guardarse o editarse con otro programa). Es una señal, no una prueba: compáralo con atención.' });
    return { datos: d, alertas, senales };
  }

  /* ----- Constancia de situación fiscal (SAT) ----- */
  function leeConstancia(texto, info = {}) {
    const rfc = (valorDe(texto, 'RFC:').match(PATRON_RFC) || [])[0] || '';
    const curp = ((valorDe(texto, 'CURP:').match(PATRON_CURP)) || [])[0] || '';
    const sello = texto.match(/Cadena Original Sello:\s*\|\|(\d{4})\/(\d{2})\/(\d{2})/);
    const emitida = sello ? fechaValida(sello[1], sello[2], sello[3]) : fechaEnTexto((texto.match(/Lugar y Fecha de Emisi[óo]n\s*\n?([^\n]+)/i) || [])[1]);
    // Regímenes: los renglones con fecha de inicio entre «Regímenes:» y la sección siguiente
    const seccion = (texto.split(/Reg[íi]menes:/i)[1] || '').split(/Obligaciones:|Sus datos personales/i)[0];
    const regimenes = seccion.split('\n').map((l) => l.match(/^\s*(.+?)\s+\d{2}\/\d{2}\/\d{4}/)).filter(Boolean).map((m) => m[1].trim()).filter((r) => !/^R[ée]gimen\s+Fecha/i.test(r));
    const razon = valorDe(texto, 'Denominaci[óo]n\\s*/\\s*Raz[óo]n Social:');
    return {
      es: /CONSTANCIA DE SITUACI[ÓO]N FISCAL/i.test(texto) && Boolean(rfc),
      rfc,
      curp,
      nombre: valorDe(texto, 'Nombre \\(s\\):'),
      primer_apellido: valorDe(texto, 'Primer Apellido:'),
      segundo_apellido: valorDe(texto, 'Segundo Apellido:'),
      razon_social: razon,
      persona_moral: Boolean(razon) || rfc.length === 12,
      codigo_postal: (valorDe(texto, 'C[óo]digo Postal:').match(/\d{5}/) || [])[0] || '',
      estatus: valorDe(texto, 'Estatus en el padr[óo]n:').split(/\s/)[0] || '',
      regimenes,
      id_cif: (texto.match(/idCIF:\s*(\d+)/) || [])[1] || '',
      emitida,
      origen: /Oracle XML Publisher/i.test(info.productor || '')
    };
  }
  function revisaConstancia(texto, info, persona, hoy) {
    const d = leeConstancia(texto, info);
    const alertas = [];
    const senales = [];
    if (!d.es) {
      alertas.push({ clave: 'no_corresponde', persona: 'Este archivo no parece una constancia de situación fiscal del SAT. Descárgala en sat.gob.mx y cárgala aquí.', personal: 'El archivo no parece una constancia de situación fiscal: no se encontró el título ni el RFC.' });
      return { datos: d, alertas, senales };
    }
    if (d.persona_moral) {
      alertas.push({ clave: 'persona_moral', persona: 'Esta constancia es de una empresa o institución. Se pide la tuya, como persona.', personal: `La constancia es de una persona moral (RFC ${d.rfc}); se pide la de la persona solicitante.` });
    } else {
      if (persona.curp && d.curp && d.curp !== persona.curp) alertas.push({ clave: 'curp_distinta', persona: `La CURP de esta constancia (${d.curp}) no es la de tu cuenta (${persona.curp}).`, personal: `La CURP de la constancia (${d.curp}) no es la de la cuenta (${persona.curp}).` });
      const igual = (a, b) => normaliza(a) === normaliza(b);
      d.nombre_coincide = igual(d.nombre, persona.nombre) && igual(d.primer_apellido, persona.primer_apellido) && igual(d.segundo_apellido, persona.segundo_apellido || '');
      if (!d.nombre_coincide) alertas.push({ clave: 'nombre_distinto', persona: `El nombre de esta constancia no es el de tu cuenta (${nombreCompleto(persona)}).`, personal: `El nombre de la constancia (${[d.nombre, d.primer_apellido, d.segundo_apellido].filter(Boolean).join(' ')}) no es el de la cuenta (${nombreCompleto(persona)}).` });
    }
    // Del mes en curso (requisito actual; cuántos días se aceptan está pendiente, P196)
    if (d.emitida && hoy && d.emitida.slice(0, 7) !== hoy.slice(0, 7)) {
      alertas.push({ clave: 'fuera_del_mes', persona: `Esta constancia es del ${fechaLegible(d.emitida)}. Se pide una emitida en el mes en curso: descárgala de nuevo en sat.gob.mx.`, personal: `La constancia se emitió el ${fechaDato(d.emitida)}; se pide del mes en curso.` });
    }
    if (d.estatus && d.estatus.toUpperCase() !== 'ACTIVO') senales.push({ clave: 'estatus', personal: `El RFC aparece como «${d.estatus}» en el padrón del SAT.` });
    if (!d.origen) senales.push({ clave: 'origen_distinto', personal: 'El PDF no lo generó el sistema del SAT (pudo guardarse o editarse con otro programa). Es una señal, no una prueba: compárala con atención.' });
    return { datos: d, alertas, senales };
  }

  /* Revisa un texto ya extraído. info: { productor, creador }. persona: la cuenta. hoy: AAAA-MM-DD. */
  function revisa(requisito, texto, info, persona, hoy) {
    const limpio = String(texto || '');
    if (limpio.replace(/\s/g, '').length < 80) return { requisito, leido: false, datos: {}, alertas: [], senales: [] };
    const r = requisito === 'curp' ? revisaCurp(limpio, info || {}, persona || {}) : revisaConstancia(limpio, info || {}, persona || {}, hoy);
    return Object.assign({ requisito, leido: true }, r);
  }

  /* ----- En el navegador: el texto del PDF con pdf.js ----- */
  let pdfjs = null;
  function carga() {
    if (pdfjs) return Promise.resolve(pdfjs);
    const base = new URL('vendor/pdfjs-dist/', global.document.baseURI).href;
    return import(new URL('pdf.min.mjs', base).href).then((m) => {
      m.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', base).href;
      pdfjs = m;
      return m;
    });
  }
  // Texto de todas las hojas, renglón por renglón, y los datos de quién generó el PDF
  async function textoDe(m, datos) {
    const doc = await m.getDocument({ data: datos, isEvalSupported: false }).promise;
    try {
      let texto = '';
      for (let i = 1; i <= Math.min(doc.numPages, 10); i++) {
        const c = await (await doc.getPage(i)).getTextContent();
        for (const it of c.items) texto += (it.str || '') + (it.hasEOL ? '\n' : ' ');
        texto += '\n';
      }
      const meta = await doc.getMetadata().catch(() => ({ info: {} }));
      return { texto, info: { productor: (meta.info && meta.info.Producer) || '', creador: (meta.info && meta.info.Creator) || '' } };
    } finally { doc.destroy(); }
  }
  /* fuente: un Blob o una dirección. Nunca rechaza: si no se puede leer, leido: false. */
  async function analiza(requisito, fuente, persona, hoy) {
    try {
      const m = await carga();
      const buf = fuente instanceof Blob ? await fuente.arrayBuffer() : await (await fetch(fuente)).arrayBuffer();
      const { texto, info } = await textoDe(m, new Uint8Array(buf));
      return revisa(requisito, texto, info, persona, hoy);
    } catch (e) {
      return { requisito, leido: false, datos: {}, alertas: [], senales: [], error: true };
    }
  }

  /* ----- Al cargar, en la solicitud y en la corrección: un aviso bajo el archivo ----- */
  const requisitoDe = (campo) => REQUISITOS.find((r) => campo.dataset.campo.endsWith(`_${r}`) || campo.dataset.campo === r);
  function pintaAviso(campo, r) {
    let lugar = campo.querySelector(':scope > [data-lectura]');
    if (!lugar) { lugar = global.document.createElement('div'); lugar.dataset.lectura = ''; lugar.className = 'lectura-doc'; campo.querySelector('[data-archivos]').after(lugar); }
    if (!r) { lugar.hidden = true; lugar.replaceChildren(); return; }
    lugar.hidden = false;
    const F = global.FormKit;
    if (!r.leido) {
      F.aviso(lugar, { tono: 'neutro', texto: 'No pudimos leer el texto de este archivo (parece escaneado o una foto). No pasa nada: lo revisa la Secretaría. Si tienes el PDF que descargaste del sitio oficial, mejor carga ese.' });
    } else if (r.alertas.length) {
      F.aviso(lugar, { tono: 'advertencia', titulo: 'Revisa este documento antes de enviar', texto: r.alertas.map((a) => a.persona).concat('Si es el documento correcto, puedes enviarlo así: la Secretaría lo revisa.') });
    } else {
      F.aviso(lugar, { tono: 'ok', texto: requisitoDe(campo) === 'curp' ? 'Leímos tu CURP y tu nombre: coinciden con tu cuenta.' : 'Leímos tu constancia: tu RFC, tu nombre y la fecha están en orden.' });
    }
  }
  const vistos = new WeakMap();
  /* persona: la cuenta. hoy: AAAA-MM-DD (APD.hoy(datos)). */
  function vigila(form, persona, hoy) {
    for (const campo of form.querySelectorAll('[data-campo]')) {
      const requisito = requisitoDe(campo);
      const zona = campo.querySelector('[data-archivos]');
      if (!requisito || !zona) continue;
      const revisa1 = () => {
        const F = global.FormKit;
        const lista = F && F.archivos ? F.archivos.de(campo).filter((a) => a.estado !== 'error') : [];
        const a = lista[lista.length - 1];
        if (!a || !a.blob) { vistos.delete(campo); pintaAviso(campo, null); return; }
        if (vistos.get(campo) === a.blob || a.estado !== 'listo') return;
        vistos.set(campo, a.blob);
        analiza(requisito, a.blob, persona, hoy).then((r) => { if (vistos.get(campo) === a.blob) pintaAviso(campo, r); });
      };
      new MutationObserver(revisa1).observe(zona.querySelector('.lista-arch') || zona, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-estado'] });
    }
  }

  /* ----- Para el personal («Revisar» y el cotejo): un recuadro fijo, sin anunciarse al abrir la página ----- */
  function recuadroPersonal(r) {
    const doc = global.document;
    const APD = global.APD;
    const nodo = (tag, clase, texto) => { const n = doc.createElement(tag); if (clase) n.className = clase; if (texto) n.textContent = texto; return n; };
    const caja = nodo('div', 'aviso lectura-revision');
    caja.dataset.lecturaRevision = '';
    const cuerpo = nodo('div', 'aviso-texto');
    let tono = 'info';
    if (!r.leido) {
      cuerpo.append(nodo('p', '', 'Lectura automática: el archivo no trae texto (escaneado o foto). Revíselo como siempre.'));
    } else {
      const avisos = r.alertas.map((a) => a.personal).concat(r.senales.map((s) => s.personal));
      if (avisos.length) {
        tono = 'alerta';
        caja.classList.add('aviso-advertencia');
        cuerpo.append(nodo('strong', 'aviso-titulo', 'Lectura automática: revise con atención'));
        const ul = nodo('ul');
        for (const t of avisos) ul.append(nodo('li', '', t));
        cuerpo.append(ul);
      } else {
        tono = 'ok';
        caja.classList.add('aviso-ok');
        cuerpo.append(nodo('p', '', r.requisito === 'curp' ? 'Lectura automática: la CURP y el nombre coinciden con la cuenta.' : 'Lectura automática: el RFC, la CURP, el nombre y la fecha están en orden.'));
      }
      const d = r.datos;
      const linea = r.requisito === 'curp'
        ? [d.curp && `CURP ${d.curp}`, d.emitida && `emitida el ${fechaDato(d.emitida)}`]
        : [d.rfc && `RFC ${d.rfc}`, d.regimenes && d.regimenes.length && d.regimenes.join('; '), d.codigo_postal && `C.P. ${d.codigo_postal}`, d.emitida && `emitida el ${fechaDato(d.emitida)}`];
      const datos = linea.filter(Boolean);
      if (datos.length) cuerpo.append(nodo('p', 'lectura-datos texto-gris', datos.join(' · ')));
      cuerpo.append(nodo('p', 'texto-gris', 'Es un apoyo: la decisión es de quien revisa.'));
    }
    caja.append(APD && APD.icono ? APD.icono(tono, 'icono') : '', cuerpo);
    return caja;
  }

  global.APD_LECTOR = {
    recuadroPersonal, REQUISITOS, revisa, analiza, vigila, normaliza, curpConDigitoValido, fechaLegible, leeCurp, leeConstancia };
}(typeof window !== 'undefined' ? window : globalThis));
