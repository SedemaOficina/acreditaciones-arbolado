/* ventanilla.js · «Consultar un trámite» del personal de revisión y cotejo (sin registro asistido, decisión de Liber del
   26/10/2026)

   Busca a una persona por CURP, nombre, folio de solicitud o número de expediente, y muestra en qué va cada trámite y qué
   sigue con las mismas tarjetas de «Mis trámites» (de tú), para decírselo a la persona cuando pregunta en el Vivero o por
   otro medio. Es sólo una consulta: el personal no carga nada por la persona; ella corrige y
   envía en línea, con su propia cuenta. Era la ventanilla del registro asistido (25/10/2026), sin las cuentas asistidas,
   los avisos por teléfono ni la captura por el personal. ?persona=<id> abre con la ficha de esa persona; la búsqueda no
   va en la dirección (F2-02). Lee los datos ficticios; en la etapa 3 los da la API del personal. */
(function () {
  'use strict';
  const { el } = APD;
  const $ = (s) => document.querySelector(s);
  const form = document.getElementById('buscar-persona');
  form.addEventListener('submit', (e) => { e.preventDefault(); e.stopImmediatePropagation(); }, true);
  FormKit.iniciar(form, {});
  const entrada = document.getElementById('buscar');
  const norm = APD.normalizaBusqueda;

  function coincide(datos, p, q) {
    if (!q) return false;
    const folios = datos.solicitud.filter((s) => s.solicitante_id === p.id).map((s) => s.folio);
    const campos = [APD.nombreCompleto(p), p.curp, p.numero_expediente, ...folios].map(norm);
    return campos.some((c) => c && c.includes(q));
  }
  /* Cuántas se muestran a la vez: con más, se dice cuántas coinciden y cómo afinar (auditoría 2026-12-12, C1-03: se
     cortaba en 10 y decía «10 personas encontradas» con 98) */
  const MAXIMO = 10;
  function buscar(datos) {
    const q = norm(entrada.value);
    const lista = $('[data-resultados]');
    if (q.length < 3) { APD.escribe($('[data-cuenta]'), 'Escriba al menos 3 caracteres para buscar.'); lista.hidden = true; lista.replaceChildren(); return []; }
    const todas = datos.solicitante.filter((p) => coincide(datos, p, q));
    const halladas = todas.slice(0, MAXIMO);
    APD.escribe($('[data-cuenta]'), !todas.length ? 'Nadie coincide con la búsqueda. Revise lo que escribió.'
      : todas.length > MAXIMO ? `${todas.length} personas coinciden; se muestran las primeras ${MAXIMO}. Escriba la CURP, el folio o más letras del nombre para encontrarla.`
        : `${APD.plural(todas.length, 'persona encontrada', 'personas encontradas')}.`);
    lista.replaceChildren(...halladas.map((p) => {
      const b = el('button', { type: 'button', class: 'btn btn-secundario' }, [document.createTextNode('Ver su trámite'), el('span', { class: 'solo-lector', texto: `: ${APD.nombreCompleto(p)}` })]);
      b.addEventListener('click', () => ficha(datos, p, true));
      // El folio y el estado de su solicitud más reciente, para distinguir entre personas con el mismo nombre (C1-03)
      const s = APD.solicitudesDe(datos, p)[0];
      return el('li', { class: 'ficha' }, [
        el('div', { class: 'ficha-cabeza' }, [el('h3', { class: 'ficha-titulo', texto: APD.nombreCompleto(p) }), cuentaDe(p)]),
        APD.lineaDatos([p.curp, s ? s.folio : 'Sin solicitudes', p.telefono ? `Teléfono ${APD.telefonoTexto(p.telefono)}` : null]),
        s ? el('p', {}, [document.createTextNode('Su solicitud más reciente: '), APD.estadoSolicitud(s, true)]) : null,
        el('div', { class: 'ficha-acciones' }, [b])
      ]);
    }));
    lista.hidden = !halladas.length;
    return halladas;
  }
  /* Qué cuenta tiene: en línea, bloqueada o del registro anterior sin activar */
  function cuentaDe(p) {
    if (p.estado === 'sin_activar') return APD.estado('Registro anterior · sin cuenta en línea', 'cerrado');
    if (p.estado === 'bloqueada') return APD.estado('Cuenta bloqueada', 'error');
    return APD.estado('Cuenta en línea', 'ok');
  }

  /* ----- Lo que la persona ve en «Mis trámites» (auditoría 2026-12-12, C1-01, C1-02 y C1-04) -----
     Las tarjetas son las mismas de «Mis trámites» (APD_TRAMITES, tramites.js): sus acreditaciones (vigencia, renovación,
     cancelación y reposición) y sus solicitudes, con «qué sigue» escrito para ella. Antes la ventanilla armaba su propio
     texto con el estado de la solicitud y mandaba, por ejemplo, a recoger una credencial ya entregada. Los botones y
     enlaces de la persona (corregir, renovar, pedir la reposición) se quitan: los usa ella con su cuenta. */
  function paraElPersonal(tarjeta) {
    for (const n of tarjeta.querySelectorAll('.ficha-acciones, a.btn, a.btn-enlace, button, [data-nueva-tras-cierre]')) n.remove();
    return tarjeta;
  }
  // Los mismos bloques y en el mismo orden que «Mis trámites»: lo que avanza, lo que ya tiene y lo que terminó
  function grupo(titulo, tarjetas, vacio) {
    return el('section', { class: 'seccion' }, [
      el('h3', { class: 'titulo-bloque', texto: titulo }),
      el('div', { class: 'seccion' }, tarjetas.length ? tarjetas.map(paraElPersonal) : [el('p', { class: 'vacio', texto: vacio })])
    ]);
  }
  function ficha(datos, p, enfoca) {
    const caja = $('[data-ficha]');
    $('[data-ficha-nombre]').textContent = APD.nombreCompleto(p);
    $('[data-ficha-datos]').replaceChildren(el('p', {}, [cuentaDe(p)]), APD.datosLista([
      ['CURP', p.curp], ['Teléfono', APD.telefonoTexto(p.telefono)], ['Correo electrónico', p.correo || ''],
      ['Expediente', p.numero_expediente || '']
    ]));
    const sols = APD_TRAMITES.solicitudes(datos, p);
    $('[data-ficha-tramites]').replaceChildren(
      grupo('Solicitudes en curso', sols.enCurso, 'No tiene solicitudes en curso.'),
      grupo('Acreditaciones', APD_TRAMITES.acreditaciones(datos, p), 'No tiene acreditaciones.'),
      ...(sols.anteriores.length ? [grupo('Solicitudes anteriores', sols.anteriores, '')] : []));
    caja.hidden = false;
    // La persona abierta queda en la dirección (?persona=, un identificador interno, no un dato personal): con «Atrás» o al
    // recargar sigue abierta (C4-02)
    const url = new URL(location.href);
    if (url.searchParams.get('persona') !== p.id) { url.searchParams.set('persona', p.id); history.replaceState(null, '', url); }
    if (enfoca) $('[data-ficha-nombre]').focus();
  }

  /* La búsqueda se conserva en esta pestaña (sessionStorage), no en la dirección: lleva un nombre o una CURP, que no deben
     quedar en el historial ni en el registro del servidor (auditoría 2026-10-20, C4-03; 2026-12-12, F2-02 y C4-02) */
  const CLAVE_BUSQUEDA = 'apd.ventanilla.buscar';
  function guardaBusqueda() {
    try { if (norm(entrada.value)) sessionStorage.setItem(CLAVE_BUSQUEDA, entrada.value); else sessionStorage.removeItem(CLAVE_BUSQUEDA); } catch (e) { /* sin almacenamiento */ }
  }

  APD.cargar().then((datos) => {
    // El perfil de la prueba (?perfil=): revisión y cotejo o, para consultar, el directivo (respuesta de Liber del 26/10/2026)
    APD_PERSONAL.pintaSesion($('[data-sesion-personal]'), 'ventanilla', APD_PERSONAL.perfilDePrueba());
    const u = new URLSearchParams(location.search);
    // Sólo al volver con «Atrás» o al recargar; si se llega de nuevo (desde el menú), la consulta empieza sin búsqueda
    const nav = (performance.getEntriesByType('navigation')[0] || {}).type;
    try { const b = sessionStorage.getItem(CLAVE_BUSQUEDA); if (b && ['back_forward', 'reload'].includes(nav)) { entrada.value = b; APD.avisa(entrada); } } catch (e) { /* sin almacenamiento */ }
    buscar(datos);
    const porId = u.get('persona') && datos.solicitante.find((p) => p.id === u.get('persona'));
    if (porId) ficha(datos, porId, false);
    let t = 0;
    entrada.addEventListener('input', () => {
      guardaBusqueda();
      clearTimeout(t);
      t = setTimeout(() => APD.cargar().then((d) => { buscar(d); })
        .catch(() => APD.escribe($('[data-cuenta]'), 'No se pudo cargar la información. Recargue la página.')), 150);
    });
  }).catch(() => APD.escribe($('[data-cuenta]'), 'No se pudo cargar la información. Recargue la página.'));
}());
