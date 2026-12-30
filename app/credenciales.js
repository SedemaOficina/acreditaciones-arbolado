/* credenciales.js · «Credenciales por entregar» (P203, 13/12/2026; en su propia página desde el 22/12/2026, decisión de Liber):
   quien aprobó el examen y todavía no recibe su credencial. Cada fila abre «Entregar la credencial». La búsqueda sólo filtra
   la vista: no se envía ni va en la dirección (puede llevar un nombre). Lee los datos ficticios y lo registrado en la prueba
   (APD.cargar); en la etapa 3 los da la API del personal. */
(function () {
  'use strict';
  const { el, estado } = APD;
  const P = APD_PERSONAL;
  const $ = (s) => document.querySelector(s);
  const norm = APD.normalizaBusqueda;
  const perfil = P.perfilDePrueba();
  const form = document.getElementById('filtros');
  const buscar = document.getElementById('buscar');
  /* La búsqueda se conserva en esta pestaña al volver con «Atrás» o al recargar, no en la dirección: puede llevar un nombre o una
     CURP (auditoría 2026-12-29, C4-04; como «Facturación») */
  const CLAVE_BUSQUEDA = 'apd.credenciales.buscar';
  try {
    const b = sessionStorage.getItem(CLAVE_BUSQUEDA);
    if (b && ['back_forward', 'reload'].includes((performance.getEntriesByType('navigation')[0] || {}).type)) document.getElementById('buscar').value = b;
  } catch (e) { /* sin almacenamiento */ }
  function guardaBusqueda() {
    const v = document.getElementById('buscar').value;
    try { if (norm(v)) sessionStorage.setItem(CLAVE_BUSQUEDA, v); else sessionStorage.removeItem(CLAVE_BUSQUEDA); } catch (e) { /* sin almacenamiento */ }
  }
  let filtra = () => {};
  form.addEventListener('submit', (e) => { e.preventDefault(); e.stopImmediatePropagation(); filtra(1); }, true);
  FormKit.iniciar(form, {});

  APD.cargar().then((datos) => {
    P.pintaSesion($('[data-sesion-personal]'), 'credenciales', perfil);
    const tabla = $('[data-por-entregar-tabla]');
    const cuenta = $('[data-cuenta-por-entregar]');
    // El directivo no entrega (P201): si llega por la dirección, se le dice a dónde ir
    if (P.soloConsultaReposicion(perfil)) {
      tabla.hidden = true;
      cuenta.textContent = 'Las entrega el personal del Vivero. Para ver una acreditación, vaya a «Consulta de acreditaciones».';
      return;
    }
    const persona = Object.fromEntries(datos.solicitante.map((p) => [p.id, p]));
    const filas = P.credencialesPorEntregar(datos).map(({ s, a, examen }) => {
      const p = persona[s.solicitante_id] || {};
      const quien = APD.nombreCompleto(p);
      const tr = el('tr', { 'data-folio': s.folio }, [
        el('td', { texto: quien }),
        el('td', { texto: a ? `${APD.TIPOS[s.tipo_acreditacion]} · ${a.numero}` : APD.TIPOS[s.tipo_acreditacion] }),
        el('td', { texto: examen ? APD.fechaCorta(examen) : '' }),
        el('td', {}, [estado(a ? 'Por entregar' : 'Su institución debe', a ? 'marcha' : 'pend')]),
        el('td', {}, [el('a', { class: 'btn btn-secundario btn-chico', href: P.conPerfil(`entregar.html?folio=${encodeURIComponent(s.folio)}`, perfil), 'aria-label': a ? `Entregar la credencial de ${quien}` : `Emitir la acreditación de ${quien}`, texto: a ? 'Entregar' : 'Emitir' })])
      ]);
      return { tr, emitida: Boolean(a), texto: norm(`${quien} ${p.curp || ''} ${s.folio} ${a ? `${a.numero} ${a.numero.replace(/-/g, '')}` : ''}`) };
    });
    $('[data-filas-por-entregar]').replaceChildren(...filas.map((f) => f.tr));
    // El módulo tabla copia el encabezado a cada celda para leerla como ficha en teléfono
    tabla.dispatchEvent(new CustomEvent('formkit:tabla'));
    const emitidas = filas.filter((f) => f.emitida).length;
    const todas = filas.length
      ? `${emitidas} por entregar${filas.length > emitidas ? ` y ${APD.plural(filas.length - emitidas, 'espera el pago de su institución', 'esperan el pago de su institución')}` : ''}.`
      : 'No hay credenciales por entregar.';
    let anuncio = null;
    filtra = (espera) => {
      const q = norm(buscar.value);
      guardaBusqueda();
      const ven = filas.filter((f) => !q || f.texto.includes(q));
      for (const f of filas) f.tr.hidden = !ven.includes(f);
      const vacia = tabla.querySelector('[data-tabla-vacia]');
      vacia.hidden = ven.length > 0 || !q;
      vacia.textContent = 'Nadie por recibir su credencial coincide con la búsqueda. Revise lo que escribió.';
      cuenta.textContent = q ? `Se muestran ${ven.length} de ${filas.length}.` : todas;
      clearTimeout(anuncio);
      if (espera) anuncio = setTimeout(() => { $('[data-anuncio]').textContent = cuenta.textContent; }, espera);
    };
    buscar.addEventListener('input', () => filtra(550));
    form.hidden = !filas.length;
    tabla.hidden = !filas.length;
    filtra(0);
  }).catch(() => {
    // Un solo mensaje (auditoría 2026-12-12, B5-01)
    form.hidden = true;
    $('[data-por-entregar-tabla]').hidden = true;
    $('[data-cuenta-por-entregar]').textContent = 'No se pudieron cargar las credenciales por entregar. Intente de nuevo más tarde.';
  });
}());
