/* =========================================================
   menu-de-pruebas.js · Menú de pruebas · v1.3

   Barra y menú para probar un sistema con usuarios y casos ficticios.
   Un solo archivo, sin dependencias. Copia generada por herramientas/construir-sitio.mjs
   (cambia sólo cómo pone sus estilos, por la política de contenido). No se edita aquí: lo
   propio del proyecto va en su archivo de configuración (README.md).

   · Solo existe en versiones de prueba (0.N). Con otra versión no aparece.
   · Vive en un shadow DOM: sus estilos no tocan los del sistema ni al revés.
     Toma los tokens del Estándar de formularios si la página los trae.
   · No da permisos: elige con qué datos ficticios se abre cada pantalla.

   También se carga en Node: MenuPruebas.comprobar() revisa la configuración.
   ========================================================= */
globalThis.MenuPruebas = (() => {
  'use strict';

  const ESTILOS = `
  :host{display:contents;
    --_guinda:var(--guinda,#9D2148);--_texto:var(--texto,#2B2D2E);--_gris:var(--gris,#55585A);--_blanco:var(--blanco,#fff);
    --_fondo:var(--fondo,#F4F5F6);--_borde:var(--borde,#878B8E);--_linea:var(--linea,#DCDEE0);--_azul:var(--azul,#1A56A8);--_azul-cl:var(--azul-cl,#EEF3FA);
    --_foco:var(--foco,#1A73C7);--_pend:var(--pend,#8A5200);--_pend-bg:var(--pend-bg,#FFF3CD);--_pend-txt:var(--pend-txt,#6B4A00);
    --_error:var(--error,#B3261E);--_error-osc:var(--error-txt,#8C1D18);--_velo:var(--velo,rgba(0,0,0,.55));
    --_titulo:var(--fuente-titulo,'Cabin','Roboto',Arial,sans-serif);--_cuerpo:var(--fuente-cuerpo,'Roboto',-apple-system,'Segoe UI',Arial,sans-serif);
    --_toque:44px;--_radio:6px}
  *,*::before,*::after{box-sizing:border-box}
  [hidden]{display:none!important}
  p,h2,h3,ul{margin:0;padding:0}
  ul{list-style:none}
  button,select,input{font:inherit;color:inherit}
  .barra,.nota,dialog{font:400 14px/1.45 var(--_cuerpo);color:var(--_texto);text-align:start}

  .barra{position:sticky;top:0;z-index:110;display:flex;align-items:center;gap:8px;padding:6px max(12px,env(safe-area-inset-left));background:var(--_pend-bg);border-bottom:2px dashed var(--_pend)}
  .barra[popover]{position:fixed;inset:0 0 auto;width:100%;max-width:none;height:auto;margin:0;border-width:0 0 2px;overflow:visible}
  .version{flex:none;font-weight:700;color:var(--_pend-txt)}
  .donde{position:relative;flex:1 1 0;min-width:0;max-width:460px}
  .donde select{width:100%;min-height:var(--_toque);padding:4px 8px;border:1px solid var(--_borde);border-radius:var(--_radio);background:var(--_blanco);text-overflow:ellipsis;cursor:pointer}
  .hueco{flex:1 1 0;display:none}

  .nota{display:flex;flex-wrap:wrap;gap:2px 20px;padding:8px max(12px,env(safe-area-inset-left));background:var(--_pend-bg);border-bottom:1px solid var(--_pend)}
  .nota b{font-weight:700}
  .version-movil{display:none;flex-basis:100%;font-weight:700;color:var(--_pend-txt)}
  .activo{flex-basis:100%;display:flex;flex-wrap:wrap;align-items:center;gap:8px;color:var(--_pend-txt);font-weight:700}

  .boton{display:inline-flex;align-items:center;justify-content:center;gap:6px;flex:none;min-height:var(--_toque);min-width:var(--_toque);padding:4px 12px;border:1px solid var(--_borde);border-radius:var(--_radio);background:var(--_blanco);font-weight:500;cursor:pointer}
  .boton:hover{border-color:var(--_azul);background:var(--_azul-cl)}
  .boton svg{flex:none;width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
  .principal{background:var(--_pend-txt);border-color:var(--_pend-txt);color:var(--_blanco)}
  .principal:hover{background:var(--_pend);border-color:var(--_pend)}
  .peligro{background:var(--_error);border-color:var(--_error);color:var(--_blanco)}
  .peligro:hover{background:var(--_error-osc);border-color:var(--_error-osc)}
  :focus-visible{outline:3px solid var(--_foco);outline-offset:2px}

  dialog{width:min(100% - 24px,600px);max-height:calc(100dvh - 24px);padding:0;border:2px dashed var(--_pend);border-radius:10px;background:var(--_blanco);overflow:auto;overscroll-behavior:contain}
  dialog::backdrop{background:rgba(0,0,0,.55)}
  .cabeza{position:sticky;top:0;z-index:1;display:flex;align-items:center;gap:8px;padding:12px 16px;background:var(--_blanco);border-bottom:1px solid var(--_linea)}
  h2{flex:1;font:700 20px/1.2 var(--_titulo);color:var(--_guinda)}
  h2:focus{outline:none}
  h3{font:600 16px/1.2 var(--_titulo)}
  .cuerpo{display:grid;gap:20px;padding:16px}
  .cuerpo section,.cuerpo fieldset,.grupo{display:grid;gap:8px;min-width:0}
  fieldset{margin:0;padding:0;border:0}
  legend{padding:0 0 8px;font-weight:700}
  .ahora{padding:12px;border-radius:10px;background:var(--_fondo)}
  .chico{display:block;font-size:13px;color:var(--_gris);font-weight:400}
  .fila{display:flex;flex-wrap:wrap;gap:8px}
  .lista{display:grid;gap:8px}
  .opcion{display:block;width:100%;min-height:var(--_toque);padding:10px 12px;border:1px solid var(--_borde);border-radius:var(--_radio);background:var(--_blanco);text-align:start;cursor:pointer}
  .opcion:hover{border-color:var(--_azul);background:var(--_azul-cl)}
  .opcion[aria-current="true"]{border-color:var(--_azul);background:var(--_azul-cl);box-shadow:inset 4px 0 0 var(--_azul)}
  .opcion strong{display:block;font-size:16px;font-weight:700}
  .casilla{display:flex;align-items:flex-start;gap:10px;min-height:var(--_toque);padding:10px 0;cursor:pointer}
  .casilla input{flex:none;width:20px;height:20px;margin:0;accent-color:var(--_azul)}
  .buscar{display:grid;gap:4px;font-weight:700}
  .buscar input{width:100%;min-height:var(--_toque);padding:8px 12px;border:1px solid var(--_borde);border-radius:var(--_radio);background:var(--_blanco);font-size:16px;font-weight:400}
  summary{display:flex;align-items:center;justify-content:space-between;min-height:var(--_toque);padding:4px 12px;border:1px solid var(--_borde);border-radius:var(--_radio);background:var(--_blanco);font-weight:700;cursor:pointer;list-style:none}
  summary::-webkit-details-marker{display:none}
  summary::after{content:"";width:9px;height:9px;margin-inline-end:4px;border:solid currentColor;border-width:0 2px 2px 0;transform:rotate(45deg)}
  details[open]>summary::after{transform:rotate(225deg)}
  details>div{display:grid;gap:16px;padding-top:16px}
  .solo-lector{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}

  @media (max-width:759px){
    .version,.paso-txt{display:none}
    .barra{gap:6px;padding-inline:8px}
    .barra .boton{padding-inline:8px}
    .donde select{font-size:16px}
    .menu-largo{display:none}
    .version-movil{display:block}
  }
  @media (min-width:760px){.hueco{display:block}}
  @media print{.barra,.nota{display:none}}
  `;

  const hoja = (css) => { const h = new CSSStyleSheet(); h.replaceSync(css); return h; };

  const TRAZOS = { atras: 'M15 18l-6-6 6-6', sigue: 'M9 18l6-6-6-6', cerrar: 'M6 6l12 12M18 6L6 18' };

  /* ---------- Utilidades ---------- */

  function icono(cual) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const trazo = document.createElementNS(NS, 'path');
    trazo.setAttribute('d', TRAZOS[cual]);
    svg.append(trazo);
    return svg;
  }

  /* Crea un elemento. Los textos entran siempre como texto, nunca como HTML. */
  function el(etiqueta, atributos, ...hijos) {
    const e = document.createElement(etiqueta);
    for (const [k, v] of Object.entries(atributos || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'al') for (const [evento, f] of Object.entries(v)) e.addEventListener(evento, f);
      else if (k === 'style') e.style.cssText = v;
      else if (k in e && typeof v !== 'string') e[k] = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    e.append(...hijos.flat().filter((x) => x !== null && x !== undefined && x !== false));
    return e;
  }

  const sinAcentos = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const lista = (x) => (Array.isArray(x) ? x : []);
  const esDePrueba = (version) => /^0\.\d+/.test(String(version || ''));

  function agrupa(elementos, clave) {
    const grupos = new Map();
    for (const x of elementos) {
      const g = clave(x);
      if (!grupos.has(g)) grupos.set(g, []);
      grupos.get(g).push(x);
    }
    return [...grupos];
  }

  /* ---------- Recorridos: todo lo que se puede ver, en orden ---------- */

  /* Dos salen solos de la configuración (todas las pantallas y todos los casos); los del proyecto
     se agregan. Cada parada trae su persona y sus datos: se puede llegar a ella sin haber hecho la anterior. */
  function armaRecorridos(c) {
    const pantallas = lista(c.pantallas); const casos = lista(c.casos);
    const persona = (clave) => lista(c.personas).find((p) => p.clave === clave);
    const papel = (clave) => (persona(clave) || {}).papel || 'Otras';
    const completa = (p) => {
      const caso = casos.find((x) => x.clave === p.caso);
      const pantalla = p.pantalla || (caso || {}).pantalla;
      const deLista = pantallas.find((x) => x.clave === pantalla) || {};
      const quien = p.persona || (caso || deLista).persona;
      return {
        nombre: p.nombre || (caso || deLista).nombre, persona: quien, pantalla, caso: p.caso || null,
        prueba: p.prueba || (caso || deLista).prueba || '', debe: p.debe || (caso || deLista).debe || '',
        grupo: p.grupo || papel(quien)
      };
    };
    const todos = [];
    if (pantallas.length) {
      todos.push({ clave: 'pantallas', nombre: 'Todas las pantallas', nota: 'Una por una, agrupadas por quién las usa.', auto: true,
        paradas: pantallas.map((p) => completa({ ...p, pantalla: p.clave })) });
    }
    if (casos.length) {
      todos.push({ clave: 'casos', nombre: 'Todos los casos', nota: 'Cada situación, con los datos listos.', auto: true,
        paradas: casos.map((x) => completa({ caso: x.clave, grupo: x.etapa })) });
    }
    return todos.concat(lista(c.recorridos).map((r) => ({ clave: r.clave, nombre: r.nombre, nota: r.nota || '', enOrden: true,
      paradas: lista(r.paradas).map(completa) })));
  }

  /* ---------- Comprobación de la configuración ---------- */

  /* Devuelve la lista de problemas; vacía si todo está bien. Se corre en las pruebas de cada proyecto. */
  function comprobar(c) {
    const mal = [];
    const claves = (nombre) => {
      const vistas = new Set();
      for (const x of lista(c[nombre])) {
        if (!x.clave) mal.push(`${nombre}: hay un elemento sin clave.`);
        else if (vistas.has(x.clave)) mal.push(`${nombre}: la clave «${x.clave}» se repite.`);
        if (!x.nombre) mal.push(`${nombre}: «${x.clave}» no tiene nombre.`);
        vistas.add(x.clave);
      }
      return vistas;
    };
    const personas = claves('personas'); const pantallas = claves('pantallas'); const casos = claves('casos');
    claves('recorridos'); claves('respuestas'); claves('opciones');
    if (!personas.size) mal.push('personas: falta al menos una.');
    if (!pantallas.size) mal.push('pantallas: falta al menos una.');
    if (typeof c.abrir !== 'function') mal.push('abrir: falta la función que abre cada pantalla.');
    if (c.guardado && typeof c.reiniciar !== 'function') mal.push('reiniciar: falta la función que vuelve a los datos de ejemplo.');
    const existe = (donde, x) => {
      if (x.persona && !personas.has(x.persona)) mal.push(`${donde}: la persona «${x.persona}» no existe.`);
      if (x.pantalla && !pantallas.has(x.pantalla)) mal.push(`${donde}: la pantalla «${x.pantalla}» no existe.`);
      if (x.caso && !casos.has(x.caso)) mal.push(`${donde}: el caso «${x.caso}» no existe.`);
    };
    for (const p of lista(c.personas)) {
      if (!p.papel) mal.push(`personas: «${p.clave}» no dice su papel.`);
      existe(`personas «${p.clave}»`, { pantalla: p.pantalla });
      if (!p.pantalla && !lista(c.pantallas).some((x) => x.persona === p.clave)) mal.push(`personas: «${p.clave}» no tiene ninguna pantalla.`);
    }
    for (const p of lista(c.pantallas)) {
      if (!p.persona) mal.push(`pantallas: «${p.clave}» no dice quién la usa.`);
      if (!p.prueba) mal.push(`pantallas: «${p.clave}» no dice qué probar.`);
      existe(`pantallas «${p.clave}»`, p);
    }
    for (const x of lista(c.casos)) {
      for (const k of ['etapa', 'persona', 'pantalla', 'prueba', 'debe']) if (!x[k]) mal.push(`casos: a «${x.clave}» le falta «${k}».`);
      existe(`casos «${x.clave}»`, { persona: x.persona, pantalla: x.pantalla });
    }
    for (const r of lista(c.recorridos)) {
      if (['pantallas', 'casos'].includes(r.clave)) mal.push(`recorridos: la clave «${r.clave}» está reservada.`);
      if (!lista(r.paradas).length) mal.push(`recorridos: «${r.clave}» no tiene paradas.`);
      lista(r.paradas).forEach((p, i) => {
        if (!p.pantalla && !p.caso) mal.push(`recorridos «${r.clave}»: la parada ${i + 1} no dice pantalla ni caso.`);
        existe(`recorridos «${r.clave}», parada ${i + 1}`, p);
      });
    }
    return mal;
  }

  /* ---------- El menú ---------- */

  let vivo = null;

  function monta(c) {
    const ALMACEN = `menu-pruebas:${c.sistema || 'sistema'}`;
    const recorridos = armaRecorridos(c);
    const respuestas = lista(c.respuestas);
    const persona = (clave) => lista(c.personas).find((p) => p.clave === clave) || { nombre: 'Sin persona', papel: '' };
    const recorrido = () => recorridos.find((r) => r.clave === e.recorrido) || recorridos[0];
    const parada = () => recorrido().paradas[e.lugar] || recorrido().paradas[0];

    /* Lo elegido se recuerda al recargar o cambiar de página, solo en esta pestaña. */
    let e = { recorrido: recorridos[0].clave, lugar: 0, fuera: false, respuesta: (respuestas[0] || {}).clave || 'normal', opciones: {} };
    const inicial = parada();
    Object.assign(e, { persona: inicial.persona, pantalla: inicial.pantalla, caso: inicial.caso });
    const deInicio = JSON.stringify(e);
    let foco = null;
    /* Recuadros modales del sistema que están abiertos, en el orden en que se abrieron. */
    const recuadros = new Map(); let vez = 0;
    try {
      const antes = JSON.parse(sessionStorage.getItem(ALMACEN) || 'null');
      const sirve = antes && recorridos.some((r) => r.clave === antes.recorrido && r.paradas[antes.lugar])
        && lista(c.personas).some((p) => p.clave === antes.persona) && lista(c.pantallas).some((p) => p.clave === antes.pantalla);
      if (sirve) { foco = antes.foco && Date.now() - antes.foco.en < 10000 ? antes.foco.boton : null; delete antes.foco; e = { ...e, ...antes }; }
    } catch (err) { /* sin almacén o con datos dañados: se empieza en la primera pantalla */ }
    const guarda = (extra) => { try { sessionStorage.setItem(ALMACEN, JSON.stringify({ ...e, ...extra })); } catch (err) { /* sin almacén: dura hasta recargar */ } };

    const estado = () => ({ persona: e.persona, datosPersona: persona(e.persona), pantalla: e.pantalla, caso: e.caso, respuesta: e.respuesta, opciones: { ...e.opciones } });

    /* --- Piezas --- */
    /* La barra y el renglón de contexto van aparte: con un recuadro abierto, la barra se muda a él y el renglón se queda. */
    const host = el('div', { 'data-menu-de-pruebas': '' });
    const raizS = host.attachShadow({ mode: 'open' });
    const hostNota = el('div', { 'data-menu-de-pruebas-nota': '' });
    const anterior = el('button', { type: 'button', class: 'boton', 'data-accion': 'anterior', 'aria-label': 'Anterior', al: { click: () => mueve(-1, 'anterior') } }, icono('atras'), el('span', { class: 'paso-txt' }, 'Anterior'));
    const siguiente = el('button', { type: 'button', class: 'boton', 'data-accion': 'siguiente', 'aria-label': 'Siguiente', al: { click: () => mueve(1, 'siguiente') } }, el('span', { class: 'paso-txt' }, 'Siguiente'), icono('sigue'));
    const donde = el('select', { 'aria-label': 'Ir a', al: { change: () => ve({ lugar: Number(donde.value) }) } });
    const abreMenu = el('button', { type: 'button', class: 'boton principal', 'data-accion': 'menu', 'aria-label': 'Menú de pruebas', 'aria-haspopup': 'dialog', al: { click: () => { pinta('inicio'); dialogo.showModal(); } } }, el('span', {}, 'Menú', el('span', { class: 'menu-largo' }, ' de pruebas')));
    const barra = el('div', { class: 'barra' }, el('span', { class: 'version' }, `Versión de prueba ${c.version}`), anterior, el('div', { class: 'donde' }, donde), siguiente, el('span', { class: 'hueco' }), abreMenu);
    const nota = el('div', { class: 'nota' });
    const aviso = el('p', { class: 'solo-lector', role: 'status' });
    const titulo = el('h2', { id: 'mp-titulo', tabindex: '-1' });
    const volver = el('button', { type: 'button', class: 'boton', 'data-accion': 'volver', al: { click: () => pinta('inicio', true) } }, icono('atras'), 'Volver');
    const cuerpo = el('div', { class: 'cuerpo' });
    const dialogo = el('dialog', { 'aria-labelledby': 'mp-titulo', al: { click: (ev) => { if (ev.target === dialogo) dialogo.close(); } } },
      el('div', { class: 'cabeza' }, volver, titulo, el('button', { type: 'button', class: 'boton', 'aria-label': 'Cerrar', 'data-accion': 'cerrar', al: { click: () => dialogo.close() } }, icono('cerrar'))), cuerpo);
    raizS.adoptedStyleSheets = [hoja(ESTILOS)];
    raizS.append(el('section', { 'aria-label': 'Barra de pruebas', style: 'display:contents' }, barra, aviso), dialogo);
    hostNota.attachShadow({ mode: 'open' }).adoptedStyleSheets = [hoja(ESTILOS)];
    hostNota.shadowRoot.append(el('section', { 'aria-label': 'Qué probar aquí', style: 'display:contents' }, nota));

    /* --- Barra --- */
    function pintaBarra() {
      const r = recorrido(); const p = parada(); const quien = persona(e.persona);
      let grupo = null; let destino = donde;
      donde.replaceChildren();
      if (e.fuera) donde.append(el('option', { value: '', selected: true, disabled: true }, 'Otra pantalla'));
      r.paradas.forEach((x, i) => {
        if (!r.enOrden && x.grupo !== grupo) { grupo = x.grupo; destino = el('optgroup', { label: grupo }); donde.append(destino); }
        destino.append(el('option', { value: String(i), selected: !e.fuera && i === e.lugar }, `${i + 1}/${r.paradas.length} · ${x.nombre}`));
      });
      const cosas = [el('p', { class: 'version-movil' }, `Versión de prueba ${c.version}`), el('p', {}, 'Estás como ', el('b', {}, quien.nombre), quien.papel && quien.papel !== quien.nombre ? ` · ${quien.papel}` : '')];
      if (!e.fuera && p.prueba) cosas.push(el('p', {}, el('b', {}, 'Qué probar: '), p.prueba));
      if (!e.fuera && p.debe) cosas.push(el('p', {}, el('b', {}, 'Debe pasar: '), p.debe));
      const encendido = [];
      if (respuestas.length && e.respuesta !== respuestas[0].clave) encendido.push((respuestas.find((x) => x.clave === e.respuesta) || {}).nombre);
      for (const o of lista(c.opciones)) if (e.opciones[o.clave]) encendido.push(o.nombre);
      if (encendido.length) {
        cosas.push(el('p', { class: 'activo' }, `Encendido: ${encendido.join(' · ')}`,
          el('button', { type: 'button', class: 'boton', 'data-accion': 'apagar', al: { click: () => { apaga(); abreMenu.focus(); } } }, 'Apagar')));
      }
      nota.replaceChildren(...cosas);
    }

    /* --- Moverse --- */
    function mueve(cuanto, boton) {
      const n = recorrido().paradas.length;
      ve({ lugar: (e.lugar + cuanto + n) % n }, boton);
    }

    /* Único lugar que cambia de pantalla. `boton` dice a cuál regresa el foco, también si la página se recarga. */
    async function ve(cambio, boton) {
      const antes = e; const abiertosAntes = new Map(recuadros);
      e = { ...e, fuera: false, ...cambio };
      const p = parada();
      Object.assign(e, { persona: cambio.persona || p.persona, pantalla: p.pantalla, caso: p.caso });
      guarda({ foco: boton ? { boton, en: Date.now() } : null });
      if (dialogo.open) dialogo.close();
      if (!(await aplica())) { e = antes; guarda(); pintaBarra(); return; }
      cierraRecuadros(abiertosAntes);
      aviso.textContent = `${p.nombre}. Estás como ${persona(e.persona).nombre}.`;
      if (boton) ({ anterior, siguiente })[boton].focus({ preventScroll: true });
    }

    /* Devuelve false si el sistema no quiso moverse: abrir() responde false cuando la persona prefirió quedarse. */
    async function aplica() {
      pintaBarra();
      try { return (await c.abrir(estado())) !== false; } catch (err) {
        console.error('Menú de pruebas: no se pudo abrir', e.pantalla, err);
        nota.append(el('p', { class: 'activo' }, 'Esta pantalla no se pudo abrir.'));
        return true;
      }
    }

    /* Si alCambiar() responde false, la persona prefirió quedarse: el ajuste vuelve a como estaba. */
    async function cambiaAjuste(cambio) {
      const antes = { respuesta: e.respuesta, opciones: e.opciones };
      Object.assign(e, cambio); guarda(); pintaBarra();
      if (typeof c.alCambiar !== 'function' || (await c.alCambiar(estado())) !== false) return;
      Object.assign(e, antes); guarda(); pintaBarra();
      for (const i of cuerpo.querySelectorAll('[data-opcion]')) i.checked = Boolean(e.opciones[i.dataset.opcion]);
      for (const i of cuerpo.querySelectorAll('[name=respuesta]')) i.checked = i.value === e.respuesta;
    }
    function apaga() { cambiaAjuste({ respuesta: (respuestas[0] || {}).clave || 'normal', opciones: {} }); }

    function entraComo(p) {
      const pantallas = recorridos.find((r) => r.clave === 'pantallas').paradas;
      const lugar = pantallas.findIndex((x) => (p.pantalla ? x.pantalla === p.pantalla : x.persona === p.clave));
      ve({ recorrido: 'pantallas', lugar: Math.max(lugar, 0), persona: p.clave });
    }

    /* --- Menú: una vista a la vez --- */
    function opcion(texto, detalle, alElegir, actual) {
      return el('li', {}, el('button', { type: 'button', class: 'opcion', 'aria-current': actual ? 'true' : null, al: { click: alElegir } },
        el('strong', {}, texto), detalle.filter(Boolean).map((d) => el('span', { class: 'chico' }, d))));
    }
    const enGrupos = (grupos) => grupos.map(([nombre, items]) => el('section', { class: 'grupo' }, el('h3', {}, nombre), el('ul', { class: 'lista' }, items)));

    const VISTAS = {
      inicio() {
        titulo.textContent = 'Menú de pruebas';
        const quien = persona(e.persona); const caso = lista(c.casos).find((x) => x.clave === e.caso);
        const aqui = lista(typeof c.acciones === 'function' ? c.acciones(estado()) : []);
        const propias = lista(c.opciones).filter((o) => lista(o.pantallas).includes(e.pantalla));
        const generales = lista(c.opciones).filter((o) => !lista(o.pantallas).length);
        const partes = [el('div', { class: 'ahora' }, el('p', {}, 'Estás como ', el('b', {}, quien.nombre)), el('span', { class: 'chico' }, [quien.papel, caso && caso.nombre].filter(Boolean).join(' · ')),
          /* También aquí: con un recuadro abierto, el renglón de contexto queda detrás. */
          !e.fuera && parada().prueba ? el('p', {}, el('b', {}, 'Qué probar: '), parada().prueba) : null, !e.fuera && parada().debe ? el('p', {}, el('b', {}, 'Debe pasar: '), parada().debe) : null)];
        if (aqui.length || propias.length) {
          partes.push(el('section', {}, el('h3', {}, 'En esta pantalla'),
            aqui.length ? el('div', { class: 'fila' }, aqui.map(([texto, hace]) => el('button', { type: 'button', class: 'boton', al: { click: async () => { dialogo.close(); await hace(estado()); aviso.textContent = `${texto}: listo.`; } } }, texto))) : null,
            propias.map(casilla)));
        }
        partes.push(el('section', {}, el('h3', {}, '¿Qué quieres probar?'), el('ul', { class: 'lista' },
          lista(c.personas).length > 1 ? opcion('Entrar como otra persona', ['Ver lo que ve cada quien.'], () => pinta('personas', true)) : null,
          lista(c.casos).length ? opcion('Ir a un caso', ['Una situación con los datos listos.'], () => pinta('casos', true)) : null,
          recorridos.length > 1 ? opcion('Elegir qué recorrer', [`Ahora: ${recorrido().nombre}. «Siguiente» avanza en ese orden.`], () => pinta('recorridos', true)) : null)));
        const mas = [];
        if (respuestas.length > 1) {
          mas.push(el('fieldset', {}, el('legend', {}, 'Cómo responde el sistema'), respuestas.map((r) => el('label', { class: 'casilla' },
            el('input', { type: 'radio', name: 'respuesta', value: r.clave, checked: r.clave === e.respuesta, al: { change: () => cambiaAjuste({ respuesta: r.clave }) } }),
            el('span', {}, r.nombre, r.nota ? el('span', { class: 'chico' }, r.nota) : null)))));
        }
        if (generales.length) mas.push(el('div', {}, generales.map(casilla)));
        if (typeof c.reiniciar === 'function') mas.push(el('div', {}, el('button', { type: 'button', class: 'boton', 'data-accion': 'reiniciar', al: { click: () => pinta('reiniciar', true) } }, 'Empezar de cero')));
        if (mas.length) partes.push(el('details', {}, el('summary', {}, 'Más opciones de prueba'), el('div', {}, mas)));
        return partes;
      },
      personas() {
        titulo.textContent = 'Entrar como otra persona';
        return enGrupos(agrupa(lista(c.personas), (p) => p.papel).map(([g, ps]) => [g, ps.map((p) => opcion(p.nombre, [p.nota], () => entraComo(p), p.clave === e.persona))]));
      },
      casos() {
        titulo.textContent = 'Ir a un caso';
        const casos = lista(c.casos); const caja = el('div', { class: 'cuerpo', style: 'padding:0' }); const cuantos = el('p', { class: 'chico', role: 'status' });
        const muestra = (texto) => {
          const quedan = casos.filter((x) => sinAcentos([x.nombre, x.etapa, x.prueba, persona(x.persona).nombre, persona(x.persona).papel].join(' ')).includes(sinAcentos(texto.trim())));
          caja.replaceChildren(...enGrupos(agrupa(quedan, (x) => x.etapa).map(([g, xs]) => [g, xs.map((x) => opcion(x.nombre, [`Como ${persona(x.persona).nombre} · ${persona(x.persona).papel}`, x.prueba],
            () => ve({ recorrido: 'casos', lugar: casos.indexOf(x) }), x.clave === e.caso))])));
          cuantos.textContent = texto.trim() ? (quedan.length ? `${quedan.length} de ${casos.length} casos` : 'Ningún caso coincide. Prueba con otra palabra.') : '';
        };
        muestra('');
        /* El buscador sale cuando la lista ya no se ve de un vistazo. */
        const buscar = casos.length > 8 ? el('label', { class: 'buscar' }, 'Buscar un caso', el('input', { type: 'search', autocomplete: 'off', al: { input: (ev) => muestra(ev.target.value) } })) : null;
        return [buscar, buscar ? cuantos : null, caja];
      },
      recorridos() {
        titulo.textContent = 'Elegir qué recorrer';
        return [el('ul', { class: 'lista' }, recorridos.map((r) => opcion(r.nombre, [`${r.paradas.length} ${r.paradas.length === 1 ? 'parada' : 'paradas'}. ${r.nota}`], () => ve({ recorrido: r.clave, lugar: 0 }), r.clave === e.recorrido)))];
      },
      reiniciar() {
        titulo.textContent = '¿Empezar de cero?';
        return [el('p', {}, (typeof c.guardado === 'function' && c.guardado()) || 'Se borra lo que capturaste en esta prueba y vuelven los datos de ejemplo.'),
          el('div', { class: 'fila' }, el('button', { type: 'button', class: 'boton', al: { click: () => pinta('inicio', true) } }, 'Conservar lo capturado'),
            el('button', { type: 'button', class: 'boton peligro', 'data-accion': 'reiniciar-si', al: { click: async () => { dialogo.close(); await c.reiniciar(); e = JSON.parse(deInicio); await ve({ lugar: 0 }); aviso.textContent = 'Listo: volvieron los datos de ejemplo.'; } } }, 'Empezar de cero'))];
      }
    };

    function casilla(o) {
      return el('label', { class: 'casilla' }, el('input', { type: 'checkbox', 'data-opcion': o.clave, checked: Boolean(e.opciones[o.clave]), al: { change: (ev) => cambiaAjuste({ opciones: { ...e.opciones, [o.clave]: ev.target.checked } }) } }),
        el('span', {}, o.nombre, o.nota ? el('span', { class: 'chico' }, o.nota) : null));
    }

    function pinta(vista, conFoco) {
      const partes = VISTAS[vista]();
      volver.hidden = vista === 'inicio';
      cuerpo.replaceChildren(...partes.filter(Boolean));
      dialogo.scrollTop = 0;
      if (conFoco) titulo.focus();
    }

    /* --- Poner en la página --- */
    const lugar = (c.donde && document.querySelector(c.donde)) || document.body;
    lugar.prepend(host, hostNota);
    pintaBarra();

    /* --- Recuadros del sistema ---
       Con un dialog modal abierto, el navegador deja inerte todo lo demás. Para que «Siguiente» se pueda usar, la barra
       se muda dentro del recuadro de encima, en su propia capa, y regresa al cerrarse. Su lugar en la página se conserva. */
    const reserva = el('div', { 'data-menu-de-pruebas-reserva': '' });
    const MARCA = 'data-menu-de-pruebas-recuadro';
    function atiendeRecuadros(registros) {
      for (const { type, target } of registros || []) if (type === 'attributes' && target.matches('dialog')) { recuadros.delete(target); if (target.open) recuadros.set(target, ++vez); }
      for (const d of document.querySelectorAll('dialog[open]')) if (!recuadros.has(d)) recuadros.set(d, ++vez);
      for (const d of [...recuadros.keys()]) if (!d.isConnected || !d.matches(':modal')) { recuadros.delete(d); d.removeAttribute(MARCA); }
      const encima = [...recuadros.keys()].pop() || null;
      if (encima ? host.parentNode === encima : host.isConnected && !barra.hasAttribute('popover')) return;
      if (dialogo.open) dialogo.close(); // un menú abierto no se puede mudar con la barra
      const enfocado = raizS.activeElement;
      if (encima) {
        if (!reserva.isConnected) { reserva.style.height = `${barra.offsetHeight}px`; hostNota.before(reserva); }
        encima.append(host); encima.setAttribute(MARCA, '');
        barra.setAttribute('popover', 'manual'); if (barra.showPopover) barra.showPopover();
      } else {
        barra.removeAttribute('popover');
        if (hostNota.isConnected) hostNota.before(host); else lugar.prepend(host, hostNota);
        reserva.remove();
      }
      if (enfocado) enfocado.focus({ preventScroll: true });
    }
    /* Al pasar a otra parada se cierran los recuadros de la anterior. El que abrir() abrió de nuevo es de la parada nueva y se queda. */
    function cierraRecuadros(deAntes) {
      atiendeRecuadros(vigia.takeRecords());
      for (const [d, v] of deAntes) if (recuadros.get(d) === v) d.close();
      atiendeRecuadros(vigia.takeRecords());
    }
    const vigia = new MutationObserver(atiendeRecuadros);
    vigia.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] });
    /* Lo que el sistema tiene fijo arriba baja lo que mide la barra: la barra lateral (--sb-arriba) y la barra de
       pasos (.barra-fija) de los estándares, solas; lo demás, según `empuja`. Se hace aquí para que el sistema no guarde nada de la prueba en sus estilos. */
    const html = document.documentElement;
    const lateral = getComputedStyle(html).getPropertyValue('--sb-arriba').trim();
    const fijos = ['.barra-fija', c.empuja].filter(Boolean).join(',');
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, hoja(`${fijos}{top:var(--alto-menu-pruebas)!important}
      dialog[${MARCA}]{top:var(--alto-menu-pruebas)!important;max-height:calc(100dvh - var(--alto-menu-pruebas) - 16px)!important}`)];
    const mide = () => {
      if (!barra.offsetHeight) return;
      const alto = `${Math.ceil(barra.getBoundingClientRect().height)}px`;
      html.style.setProperty('--alto-menu-pruebas', alto);
      if (lateral) html.style.setProperty('--sb-arriba', `calc(${lateral} + ${alto})`);
      html.style.scrollPaddingTop = '';
      const propio = getComputedStyle(html).scrollPaddingTop;
      html.style.scrollPaddingTop = `calc(${propio === 'auto' ? '0px' : propio} + ${alto})`;
    };
    mide();
    new ResizeObserver(mide).observe(barra);
    atiendeRecuadros();
    if (foco && ({ anterior, siguiente })[foco]) { ({ anterior, siguiente })[foco].focus({ preventScroll: true }); guarda(); }

    return {
      estado,
      recorridos: () => recorridos.map((r) => ({ clave: r.clave, nombre: r.nombre, paradas: r.paradas.map((p) => ({ ...p })) })),
      /* El sistema avisa que se cambió de pantalla, o de persona, sin el menú, para que «Siguiente» siga desde ahí.
         En un caso o en un recorrido del proyecto la parada no cambia: moverse es parte de probarla. */
      estoyEn(pantalla, quien) {
        const otra = quien && quien !== e.persona && lista(c.personas).some((p) => p.clave === quien);
        if (pantalla === e.pantalla && !e.fuera && !otra) return;
        e.pantalla = pantalla;
        if (otra) e.persona = quien;
        if (recorrido().clave === 'pantallas') {
          const ps = recorrido().paradas; const papel = persona(e.persona).papel;
          let i = ps.findIndex((x) => x.pantalla === pantalla && x.persona === e.persona);
          if (i < 0) i = ps.findIndex((x) => x.pantalla === pantalla && persona(x.persona).papel === papel);
          e.fuera = i < 0; if (i >= 0) e.lugar = i;
        }
        guarda(); pintaBarra();
      }
    };
  }

  /* ---------- Lo que usa el proyecto ---------- */
  const NADA = { persona: null, datosPersona: null, pantalla: null, caso: null, respuesta: 'normal', opciones: {} };
  return {
    comprobar, armaRecorridos, esDePrueba,
    /* Pone la barra y devuelve con qué persona, pantalla y caso arrancar; null si no es versión de prueba. */
    iniciar(configuracion) {
      const meta = document.querySelector('meta[name="sia-version"]');
      const version = configuracion.version || (meta && meta.content);
      if (vivo || !esDePrueba(version)) return vivo ? vivo.estado() : null;
      const mal = comprobar(configuracion);
      if (mal.length) console.error(`Menú de pruebas: la configuración tiene ${mal.length} problema(s).\n- ${mal.join('\n- ')}`);
      if (!lista(configuracion.pantallas).length || typeof configuracion.abrir !== 'function') return null;
      /* Con el objeto original de base, `personas` puede ser un get: las cuentas que se crean en la prueba aparecen solas. */
      vivo = monta(Object.create(configuracion, { version: { value: version } }));
      return vivo.estado();
    },
    estado: () => (vivo ? vivo.estado() : { ...NADA }),
    /* Para las pruebas: todo lo que se puede recorrer; vacío si no hay barra. */
    recorridos: () => (vivo ? vivo.recorridos() : []),
    estoyEn: (pantalla, persona) => { if (vivo) vivo.estoyEn(pantalla, persona); }
  };
})();
