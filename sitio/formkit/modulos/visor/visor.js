/* =========================================================
   visor.js · Módulo «visor» · nivel OPCIONAL

   Visor de documentos para quien revisa lo que se cargó: muestra TODAS las
   hojas de un PDF, una debajo de otra, con contador de hoja, acercar y
   alejar, ajustar al ancho, girar y abrir en otra pestaña; también muestra
   imágenes (JPEG, PNG). En computadora (FORMKIT_CONFIG.visor.fijoDesde,
   1024 px) queda fijo junto a lo que se revisa, para decidir viendo el
   documento; en pantallas más chicas se abre a pantalla completa como
   diálogo (Escape cierra y el foco vuelve al botón que lo abrió).

   Usa pdf.js (vendor/pdfjs-dist, sin CDN) y lo carga solo al abrir el
   primer PDF. Si no se puede cargar (por ejemplo, la página se abrió con
   doble clic, sin servidor), muestra el documento con el visor del
   navegador y lo dice.

   Contrato HTML (el visor va junto a lo que se revisa, en .visor-area):
     <div class="visor-area">
       <div>… <button type="button" class="btn-enlace" data-visor-url="docs/ine.pdf"
                 data-visor-titulo="Identificación oficial" data-visor-archivo="ine.pdf">Ver documento</button> …</div>
       <dialog class="visor" data-visor aria-labelledby="visor-titulo">
         <div class="visor-barra">
           <div class="visor-nombre"><h3 class="visor-titulo" id="visor-titulo" data-visor-titulo>Documento</h3>
             <p class="visor-archivo mono solo-lector" data-visor-archivo></p></div>
           <p class="visor-pagina" data-visor-pagina aria-live="off"></p>
           <div class="visor-controles" role="toolbar" aria-label="Herramientas del visor">
             <button type="button" class="visor-icono" data-visor-accion="alejar" aria-label="Alejar" title="Alejar"><svg class="icono" aria-hidden="true"><use href="#i-menos"></use></svg></button>
             <button type="button" class="visor-icono visor-zoom" data-visor-accion="ajustar" aria-label="Ajustar al ancho" title="Ajustar al ancho"><output data-visor-zoom aria-live="off">100 %</output></button>
             <button type="button" class="visor-icono" data-visor-accion="acercar" aria-label="Acercar" title="Acercar"><svg class="icono" aria-hidden="true"><use href="#i-mas"></use></svg></button>
             <button type="button" class="visor-icono" data-visor-accion="girar" aria-label="Girar todas las hojas" title="Girar todas las hojas"><svg class="icono" aria-hidden="true"><use href="#i-girar"></use></svg></button>
             <a class="visor-icono" data-visor-abrir target="_blank" rel="noopener" aria-label="Abrir en otra pestaña, para descargar o imprimir" title="Abrir en otra pestaña"><svg class="icono" aria-hidden="true"><use href="#i-externo"></use></svg></a>
             <button type="button" class="visor-icono visor-cerrar" data-visor-accion="cerrar" aria-label="Cerrar el visor" title="Cerrar"><svg class="icono" aria-hidden="true"><use href="#i-cerrar"></use></svg></button>
           </div>
         </div>
         <div class="aviso visor-aviso" data-visor-aviso hidden></div>
         <div class="visor-hojas" data-visor-hojas role="region" tabindex="0" aria-label="Hojas del documento"></div>
         <p class="visor-nota" data-visor-nota hidden></p>
       </dialog>
     </div>
   Una sola barra oscura sobre el documento, solo con iconos (1.9.2, P227, pedido por SIGO): nombre,
   hoja, alejar y acercar (el «100 %» de en medio ajusta al ancho), girar, abrir en otra pestaña (ahí se descarga o
   imprime) y cerrar (solo en pantalla chica). Cada icono lleva su nombre en aria-label y title.
   La barra de botones con texto anterior a la 1.9.2 sigue funcionando.
   Cada hoja de un PDF trae arriba «Girar esta hoja» (1.9.2): gira solo esa, para el plano o la tabla
   que vino de lado en un documento derecho. «Girar» de la barra gira todas.
   Desde código: FormKit.visor.abre({ url, titulo, archivo, tipo, nota }, boton).
   FormKit.visor.giro() dice cómo quedó: { todas: 0|90|180|270, hojas: { n: grados } }, por ejemplo
   para guardar el PDF derecho; cada giro avisa con el evento «formkit:visor-giro» en el visor.
   Para una imagen sin extensión en la dirección (blob:), data-visor-tipo="image/png".
   ========================================================= */
(function (global) {
  'use strict';
  /* Acercamientos: la hoja de estilos da el ancho de cada uno (data-zoom), sin estilos en línea. */
  const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];
  const AJUSTAR = 2; /* 100 %: la hoja al ancho del visor */
  /* pdf.js se busca en vendor/pdfjs-dist/, junto a la carpeta que contiene
     modulos/: codigo/ en el estándar (formularios/vendor/) o una copia del
     estándar (<carpeta>/formkit/ → <carpeta>/vendor/); con dist/formkit.js, junto a
     dist/. Si está en otro lugar, FORMKIT_CONFIG.visor.pdfjs. */
  const src = document.currentScript && document.currentScript.src;
  const raiz = src && src.match(/^(.*\/)(?:modulos\/visor\/visor|formkit)\.js(?:\?.*)?$/);
  const PDFJS_JUNTO = raiz ? new URL('../vendor/pdfjs-dist/', raiz[1]).href : '';

  let listo = false;
  let pdfjs = null;
  let d, hojas, aviso, contador, ancho, cfg, M;
  let estado = { doc: null, imagen: false, url: '', zoom: AJUSTAR, giro: 0, giros: {}, tarea: 0 };
  let origen = null;
  let observador = null;

  const base = () => { const r = cfg.visor.pdfjs || PDFJS_JUNTO || 'vendor/pdfjs-dist/'; return new URL(r.endsWith('/') ? r : `${r}/`, document.baseURI).href; };
  /* Aviso con el icono de su tono (FRM-39), pintado por el núcleo. */
  const di = (texto) => { if (!texto) { aviso.hidden = true; return; } aviso = FormKit.aviso(aviso, { tono: 'advertencia', texto }); };
  const hoja = (n, total) => FormKit.utilidades.plantilla(M.visorHoja, { n, total });
  const esImagen = (tipo, nombre) => /^image\//.test(tipo || '') || /\.(jpe?g|png|webp|gif)(\?.*)?$/i.test(nombre || '');

  function carga() {
    if (pdfjs) return Promise.resolve(pdfjs);
    return import(new URL('pdf.min.mjs', base()).href).then((m) => {
      m.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', base()).href;
      pdfjs = m;
      return m;
    });
  }

  /* Cierra una carga de pdf.js cuando termina, bien o mal (P220). */
  function cierra(carga) {
    const fin = () => carga.destroy().catch(() => {});
    carga.promise.then(fin, fin);
  }

  /* Repintar a pedido (acercar, girar, cambiar el ancho) no deja una promesa rechazada sin atender:
     si el documento se cerró a medio pintar, no pasa nada; si falla el que se ve, se dice. */
  function repinta() {
    const doc = estado.doc;
    pinta().catch(() => { if (doc && estado.doc === doc) di(M.visorError); });
  }

  /* Pinta todas las hojas al ancho disponible por el acercamiento elegido. */
  async function pinta() {
    const tarea = ++estado.tarea;
    const factor = ZOOMS[estado.zoom];
    d.querySelector('[data-visor-zoom]').textContent = `${Math.round(factor * 100)} %`;
    if (estado.imagen) {
      hojas.dataset.zoom = String(Math.round(factor * 100));
      const img = hojas.querySelector('img');
      if (img) img.dataset.giro = String(estado.giro);
      return;
    }
    const doc = estado.doc;
    if (!doc) return;
    const disponible = Math.max(hojas.clientWidth - 2 * parseFloat(getComputedStyle(hojas).paddingLeft || 0), 1);
    const dpr = global.devicePixelRatio || 1;
    const figuras = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const pagina = await doc.getPage(n);
      if (tarea !== estado.tarea) return; /* llegó otro documento u otro acercamiento */
      const giro = (pagina.rotate + estado.giro + (estado.giros[n] || 0)) % 360;
      const medida = pagina.getViewport({ scale: 1, rotation: giro });
      const vista = pagina.getViewport({ scale: ((disponible * factor) / medida.width) * dpr, rotation: giro });
      const lienzo = document.createElement('canvas');
      lienzo.width = Math.floor(vista.width);
      lienzo.height = Math.floor(vista.height);
      lienzo.className = 'visor-lienzo';
      lienzo.setAttribute('role', 'img');
      lienzo.setAttribute('aria-label', hoja(n, doc.numPages));
      const fig = document.createElement('figure');
      fig.className = 'visor-hoja-pdf';
      fig.dataset.hoja = String(n);
      /* Sin pie «Hoja n de total»: ya lo dice el contador de la barra, y repetido debajo
         de la hoja confundía. Al lector se lo dice el nombre del lienzo. */
      fig.append(lienzo);
      /* Girar solo esta hoja (P226): icono arriba de la hoja, sin taparla (P227, P246); su nombre dice cuál. */
      const gira = document.createElement('button');
      gira.type = 'button';
      gira.className = 'visor-icono visor-girar-hoja';
      gira.dataset.visorGirarHoja = String(n);
      gira.title = M.visorGirarHoja;
      gira.setAttribute('aria-label', FormKit.config.plantilla(M.visorGirarHojaNombre, { n }));
      gira.innerHTML = '<svg class="icono" aria-hidden="true"><use href="#i-girar"></use></svg>';
      fig.append(gira);
      figuras.push(fig);
      await pagina.render({ canvasContext: lienzo.getContext('2d'), viewport: vista }).promise;
    }
    if (tarea !== estado.tarea) return;
    hojas.replaceChildren(...figuras);
    hojas.dataset.zoom = String(Math.round(factor * 100));
    observa();
  }

  /* Contador: la hoja que más se ve. */
  function observa() {
    if (observador) observador.disconnect();
    const visibles = new Map();
    observador = new IntersectionObserver((entradas) => {
      if (!estado.doc) return;
      for (const e of entradas) visibles.set(e.target.dataset.hoja, e.intersectionRatio);
      const [h] = [...visibles.entries()].sort((a, b) => b[1] - a[1])[0] || ['1'];
      contador.textContent = hoja(h, estado.doc.numPages);
    }, { root: hojas, threshold: [0, 0.25, 0.5, 0.75, 1] });
    for (const f of hojas.querySelectorAll('figure')) observador.observe(f);
    contador.textContent = hoja(1, estado.doc.numPages);
  }

  /* En computadora queda abierto junto a lo que se revisa sin quitarle el foco a quien revisa (show() lo movería). */
  function abreDialogo() {
    if (ancho.matches) { if (!d.open) d.setAttribute('open', ''); } else if (!d.open) d.showModal();
  }

  /* Si pdf.js no se pudo cargar, el documento se muestra con el visor del navegador (RODEO-05). */
  function enNavegador(url, titulo) {
    const marco = document.createElement('iframe');
    marco.className = 'visor-marco';
    marco.src = url;
    marco.title = titulo;
    hojas.replaceChildren(marco);
    di(M.visorNavegador);
  }

  async function abre({ url, titulo = '', archivo = '', tipo = '', nota = '' }, boton) {
    if (!prepara()) return;
    titulo = titulo || M.visorDocumento;
    origen = boton || null;
    d.querySelector('[data-visor-titulo]').textContent = titulo;
    d.querySelector('[data-visor-archivo]').textContent = archivo;
    d.querySelector('[data-visor-abrir]').href = url;
    const n = d.querySelector('[data-visor-nota]');
    if (n) { n.textContent = nota; n.hidden = !nota; }
    abreDialogo();
    if (url === estado.url && (estado.doc || estado.imagen)) return;
    if (observador) observador.disconnect();
    /* El documento anterior se cierra, con su hilo de pdf.js: abrir varios no los deja vivos. Si su
       carga sigue en curso, se cierra cuando termine: cerrarla a media carga dejaba «Worker was
       terminated» como error de la página (P220). */
    if (estado.carga) cierra(estado.carga);
    estado = { doc: null, carga: null, imagen: false, url, zoom: AJUSTAR, giro: 0, giros: {}, tarea: estado.tarea + 1 };
    hojas.replaceChildren();
    contador.textContent = '';
    if (esImagen(tipo, archivo || url)) {
      estado.imagen = true;
      const img = document.createElement('img');
      img.className = 'visor-lienzo visor-imagen';
      img.alt = titulo;
      /* Una imagen que no existe o está dañada no deja el visor en blanco: se dice, como con un PDF. */
      img.addEventListener('error', () => { if (estado.url !== url) return; img.hidden = true; di(M.visorError); });
      img.src = url;
      hojas.replaceChildren(img);
      di('');
      repinta();
      return;
    }
    di(M.visorCargando);
    let m;
    try { m = await carga(); } catch (e) {
      /* Para quien programa: dónde se buscó pdf.js y cómo indicar otra carpeta. */
      console.warn(`FormKit: no se pudo cargar pdf.js desde ${base()}; indica su carpeta en FORMKIT_CONFIG.visor.pdfjs.`);
      if (estado.url === url) enNavegador(url, titulo);
      return;
    }
    try {
      const tarea = m.getDocument({ url, standardFontDataUrl: new URL('standard_fonts/', base()).href, isEvalSupported: false });
      estado.carga = tarea;
      const doc = await tarea.promise;
      if (estado.url !== url) return;
      estado.doc = doc;
      di('');
      await pinta();
    } catch (e) {
      if (estado.url === url) di(M.visorError);
    }
  }

  function giro() { return { todas: estado.giro, hojas: Object.fromEntries(Object.entries(estado.giros).filter(([, g]) => g)) }; }
  function avisaGiro() { d.dispatchEvent(new CustomEvent('formkit:visor-giro', { bubbles: true, detail: giro() })); }

  function prepara() {
    if (listo) return Boolean(d);
    listo = true;
    d = document.querySelector('[data-visor]');
    if (!d) return false;
    cfg = FormKit.config;
    M = cfg.mensajes;
    hojas = d.querySelector('[data-visor-hojas]');
    /* La zona de hojas se enfoca para desplazarla con el teclado: como región, su nombre se lee. */
    if (!hojas.hasAttribute('role')) hojas.setAttribute('role', 'region');
    aviso = d.querySelector('[data-visor-aviso]');
    contador = d.querySelector('[data-visor-pagina]');
    /* El acercamiento y la hoja no se anuncian cada vez que carga un documento (P181): solo se
       anuncia el acercamiento que pide la persona. <output> es región viva por omisión. */
    for (const el of [d.querySelector('[data-visor-zoom]'), contador]) if (el) el.setAttribute('aria-live', 'off');
    ancho = global.matchMedia(cfg.visor.fijoDesde);

    /* Botones que abren un documento, en cualquier parte de la página. */
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-visor-url]');
      if (!b) return;
      e.preventDefault();
      abre({ url: b.dataset.visorUrl, titulo: b.dataset.visorTitulo || b.textContent.trim(), archivo: b.dataset.visorArchivo || '', tipo: b.dataset.visorTipo || '' }, b);
    });
    /* Barra del visor. */
    d.addEventListener('click', (e) => {
      const h = e.target.closest('[data-visor-girar-hoja]');
      if (h && estado.doc) {
        const n = Number(h.dataset.visorGirarHoja);
        estado.giros[n] = ((estado.giros[n] || 0) + 90) % 360;
        const foco = n;
        pinta().then(() => { const otro = hojas.querySelector(`[data-visor-girar-hoja="${foco}"]`); if (otro) otro.focus(); }).catch(() => di(M.visorError));
        avisaGiro();
        return;
      }
      const b = e.target.closest('[data-visor-accion]');
      if (!b) return;
      const a = b.dataset.visorAccion;
      if (a === 'cerrar') { d.close(); return; }
      if (!estado.doc && !estado.imagen) return;
      if (a === 'acercar') estado.zoom = Math.min(estado.zoom + 1, ZOOMS.length - 1);
      if (a === 'alejar') estado.zoom = Math.max(estado.zoom - 1, 0);
      if (a === 'ajustar') estado.zoom = AJUSTAR;
      if (a === 'girar') { estado.giro = (estado.giro + 90) % 360; avisaGiro(); }
      repinta();
      if (a !== 'girar') FormKit.anuncia(FormKit.config.plantilla(M.visorZoom, { zoom: `${Math.round(ZOOMS[estado.zoom] * 100)} %` }));
    });
    d.addEventListener('close', () => { if (origen && origen.focus) origen.focus(); });
    /* Al pasar de computadora a pantalla chica (o al revés), el visor cambia de forma. */
    ancho.addEventListener('change', () => { if (d.open) { d.close(); abreDialogo(); } });
    let espera = 0;
    global.addEventListener('resize', () => { clearTimeout(espera); espera = setTimeout(() => { if (d.open && estado.doc) repinta(); }, cfg.visor.retardoMs); });
    return true;
  }

  FormKit.registra('visor', { selector: '[data-visor],[data-visor-url]', fueraDelFormulario: true, iniciar() { prepara(); } });
  document.addEventListener('DOMContentLoaded', prepara);
  /* documento(): el PDF que se ve (de pdf.js), para el módulo «ocr» y quien necesite volver a pintar una hoja. */
  FormKit.visor = { abre, giro, documento: () => estado.doc, enComputadora: () => prepara() && ancho.matches };
}(window));
