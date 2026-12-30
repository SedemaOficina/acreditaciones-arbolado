/* asistencia.js · «Asistencia» (instructor, etapa 2). ?folio=APD-G-… opcional; ?dia=N para corregir un día anterior.
   Propuesta A, elegida por Liber el 2026-10-18: una sola lista, la del día. Por persona: su fotografía, su nombre, una
   tira de marcas hasta el día en pantalla (asistió, faltó, sin marcar, sin capturar) y «¿Asistió?» Sí/No (opción corta del estándar, decisión 4 a del 20/10).
   La etiqueta sólo aparece cuando hay riesgo («Ya no puede faltar», «Sin derecho a examen»); abajo, una línea con lo
   marcado y «Guardar». Corregir otro día es la excepción: va en «Corregir otro día». La vista de todos los días está en la
   ficha del grupo (P.pintaConcentrado).
   Sin folio, lleva a «Mis grupos», donde se elige el grupo (decisión de Liber del 22/12/2026). Los días que ya pasaron se capturan y se
   pueden corregir mientras el curso siga; los que no han ocurrido no se capturan (como la base, apd.asistencia_captura).
   El último día es el del examen: su asistencia se registra al pasar lista («Aplicación de examen»),
   no aquí (P94). Al guardar un día, el aviso trae lo que sigue como un paso a paso: «Seguir con el día N» o, antes del
   último, «Ir al día 5: pase de lista del examen» (reporte de Liber del 24/10/2026). No se guarda un día con alguien sin marcar. Asistencia mínima del curso: R33 y R35.
   ACCESO SIMULADO: perfil ficticio «instructor» (P27). En la prueba se guarda en «apd.personal.grupos»; un día que aún no
   llega (sólo la prueba lo permite) va marcado «simulada», porque la base lo rechaza (dia_futuro; auditoría C 3.4). */
(function () {
  'use strict';
  const { el, estado, fechaLarga, fechaCorta } = APD;
  const P = APD_PERSONAL;
  const G = window.APD_EXAMEN_GRUPO;
  const COLA = APD_COLA;
  const $ = (s, r) => (r || document).querySelector(s);
  const plural = APD.plural;
  const params = new URLSearchParams(location.search);
  /* Fechas (decisión 16 b, 20/10/2026): el día del curso en el título y en los avisos, con fecha larga («martes 13 de
     octubre de 2026»); en las listas y los enlaces de días, dd/mm/aaaa. Sin «13/10» sin año (C5-01). */

  // La captura la persona instructora en sus grupos o la administración en cualquiera (R32; 26/12/2026)
  const perfil = P.perfilQueLleva();
  const YO = P.quienEs(perfil).usuario;
  const suPagina = (folio, dia, pagina = 'asistencia') => P.enlaceDelPerfil(`${pagina}.html?folio=${encodeURIComponent(folio)}${dia ? `&dia=${dia}` : ''}`, perfil);

  // Sin grupo, se elige en «Mis grupos» (decisión de Liber del 22/12/2026)
  if (!params.get('folio')) { location.replace(perfil === 'instructor' ? 'mis-grupos.html' : P.enlaceDelPerfil('grupos.html', perfil)); return; }

  // Lo que haya quedado sin enviar por un corte se envía antes de leer los datos (P218)
  COLA.muestra($('[data-cola]'));
  APD.cargar().then(() => COLA.envia()).then(() => APD.cargar()).then((datos) => {
    P.pintaSesion($('[data-sesion-personal]'), perfil === 'instructor' ? 'mis-grupos' : 'grupos', perfil);
    if (perfil !== 'instructor') {
      // La administración llega desde la ficha del grupo y ahí regresa
      $('.btn-atras').href = P.fichaGrupo(params.get('folio') || '', perfil);
      $('.btn-atras').lastChild.textContent = 'Volver al grupo';
      $('[data-sin-grupo] a.btn').href = P.enlaceDelPerfil('grupos.html', perfil);
      $('[data-sin-grupo] a.btn').textContent = 'Ir a «Grupos»';
    }
    const hoy = APD.hoy(datos);
    const pedido = params.get('folio');
    // El instructor sólo abre y opera sus propios grupos, también con ?folio= (decisión 12 de la auditoría del 2026-10-19,
    // Liber; E1-01). En el SIA, la API lo vuelve a comparar con la cuenta de la sesión.
    const enCurso = datos.grupo.find((g) => g.estado === 'en_curso' && g.folio === pedido) || null;
    const g0 = P.llevaElGrupo(enCurso, perfil, YO) ? enCurso : null;
    if (!g0) {
      // El que no existe y el de otra persona contestan lo mismo; uno suyo que no está en curso, por qué (27/12/2026)
      const suyo = datos.grupo.find((x) => x.folio === pedido && P.llevaElGrupo(x, perfil, YO));
      if (!suyo) { APD_AVISOS.noEncontrado({ que: 'ese grupo', folio: pedido, hacer: [perfil === 'instructor' ? ['Ir a «Mis grupos»', 'mis-grupos.html'] : ['Ir a «Grupos»', P.enlaceDelPerfil('grupos.html', perfil)]] }); return; }
      $('[data-sin-grupo]').hidden = false;
      $('[data-sin-grupo-texto]').textContent = `El grupo ${pedido} no está en curso: la asistencia se captura solo mientras el curso está en marcha.`;
      return;
    }
    const x = P.grupo(datos, g0);
    const { g, c } = x;
    $('[data-con-grupo]').hidden = false;
    document.title = `Asistencia · ${x.calculado} · ${g.folio} · Personal · Acreditaciones de arbolado urbano`;
    const permitidas = c.dias_duracion - c.dias_minimos_asistencia;
    const ultimoDia = c.dias_duracion;
    // El grupo por su nombre calculado y su folio en chico (propuesta D, 2026-10-18)
    // Con la duración, de lunes a viernes (ajustes del equipo, 25/10/2026: duración y quinto día)
    // Sin el rango de fechas: el nombre del grupo ya lleva sus días (P190; decisión de Liber del 22/12/2026)
    // (un dato aparte: cada dato de la línea pasa entero al renglón siguiente, P134)
    $('[data-bajada]').replaceChildren(APD.grupoTitulo(g, datos), APD.lineaDatos([x.nombre,
      c.dias_duracion > 1 ? `${c.dias_duracion} días, de lunes a viernes` : null,
      plural(x.n, 'persona', 'personas')].filter(Boolean), 'grupo-bajada-datos'));
    $('[data-regla]').textContent = permitidas > 0
      ? `Para el examen se necesitan ${c.dias_minimos_asistencia} de ${c.dias_duracion} días: cada persona puede faltar ${permitidas === 1 ? '1' : permitidas}.`
      : `Para el examen se necesita asistir ${c.dias_duracion === 1 ? 'al día del curso' : `los ${c.dias_duracion} días`}.`;

    /* Personas del grupo, con su fotografía para reconocerlas */
    const persona = Object.fromEntries(datos.solicitante.map((p) => [p.id, p]));
    const sols = Object.fromEntries(datos.solicitud.map((s) => [s.id, s]));
    const personas = x.inscritas.map((i) => {
      const s = sols[i.solicitud_id] || {};
      const p = persona[s.solicitante_id] || {};
      return { i, s, p, quien: APD.nombreCompleto(p) };
    }).sort((a, b) => a.quien.localeCompare(b.quien, 'es'));
    const capturada = (insId, dia) => { const a = datos.asistencia.find((r) => r.inscripcion_id === insId && r.dia === dia); return a ? a.asistio : null; };
    // Quien ya tiene su calificación registrada ya no cambia su asistencia: la base lo rechaza (asistencia_cerrada; F3 M8)
    const cerrada = (f) => (datos.examen || []).some((x) => x.inscripcion_id === f.i.id);

    /* Días: se capturan del primero al penúltimo, sólo los que ya ocurrieron. Sin ?dia, el de hoy */
    const diaDe = (n) => APD.sumaDias(g.fecha_inicio, n - 1);
    // Versión de prueba (hay fecha simulada): se puede recorrer el curso completo, también los días que aún no llegan
    // (pedido de Liber, 2026-10-18). En el SIA sólo se capturan los días ya ocurridos.
    const prueba = Boolean(datos.fecha_corte);
    const capturables = [];
    for (let n = 1; n < ultimoDia; n++) if (diaDe(n) <= hoy || prueba) capturables.push(n);
    const listo = (n) => personas.length && personas.every((f) => capturada(f.i.id, n) !== null);
    const deHoy = capturables.find((n) => diaDe(n) === hoy) || null;
    const pedidoDia = Number(params.get('dia'));
    const pendiente = capturables.find((n) => diaDe(n) <= hoy && !listo(n));
    const dia = capturables.includes(pedidoDia) ? pedidoDia : deHoy || pendiente || capturables[capturables.length - 1] || null;
    const examenHoy = diaDe(ultimoDia) === hoy;

    /* Días anteriores sin capturar: la base los cuenta como falta (auditoría de tareas, A1) */
    const sinCapturar = capturables.filter((n) => diaDe(n) < hoy && !listo(n) && n !== dia);
    const avisos = [];
    if (sinCapturar.length) {
      const dias = sinCapturar.map((n) => `${n} (${fechaLarga(diaDe(n))})`);
      const lista = dias.length > 1 ? `los días ${dias.slice(0, -1).join(', ')} y ${dias[dias.length - 1]}` : `el día ${dias[0]}`;
      // Es un estado de la página, no una alerta (auditoría 2026-10-20, RI-09): se ve igual, pero sin role="alert", que lo
      // hacía sonar en cada carga y cortaba la confirmación «Asistencia del día N guardada». FormKit.aviso da el rol por el
      // tono y no tiene uno de bloqueo sin anuncio (nota del revisor independiente sobre el estándar, informe-ri, sección 4).
      // Con un enlace a cada día que falta (auditoría 2026-10-20, C1-05): «Corregir otro día» queda plegado y abajo
      const enlaces = sinCapturar.flatMap((n, i) => [i ? document.createTextNode(' · ') : null,
        el('a', { href: suPagina(g.folio, n), texto: `Capturar el día ${n} (${fechaLarga(diaDe(n))})` })]).filter(Boolean);
      const falta = FormKit.aviso(el('div', { class: 'aviso' }), { tono: 'bloqueo', titulo: `Falta capturar ${lista}`,
        texto: el('p', {}, [document.createTextNode('Un día sin capturar cuenta como falta para todas las personas del grupo: podrían quedarse sin derecho a examen. '), ...enlaces]) });
      falta.removeAttribute('role');
      avisos.push(falta);
    }
    $('[data-avisos]').replaceChildren(...avisos);
    /* El último día: su asistencia es el pase de lista del examen, en «Aplicación de examen» (P94). Se dice aquí
       cuando es hoy y, si ya se pasó lista, cuánto quedó: cuenta como la asistencia de ese día (reporte de Liber del
       24/10/2026). La renovación (curso de un día) sólo tiene ese día: se va directo a «Aplicar» con un botón. */
    const aplicarHref = suPagina(g.folio, null, 'aplicar');
    const nombreFinal = APD.diaFinal(c) === 'Examen' ? 'examen' : APD.diaFinal(c).toLowerCase();
    const enLista = personas.map((f) => capturada(f.i.id, ultimoDia)).filter((v) => v !== null);
    const notas = [];
    if (examenHoy) notas.push(ultimoDia === 1 ? 'Hoy es el curso y el examen: la asistencia de hoy se registra al pasar lista en «Aplicación de examen».'
      : `Hoy es el día ${ultimoDia}, ${nombreFinal}: la asistencia de hoy se registra al pasar lista en «Aplicación de examen».`);
    if (enLista.length) {
      const si = enLista.filter(Boolean).length;
      const no = enLista.length - si;
      const partes = [`${si} ${si === 1 ? 'presente' : 'presentes'}`].concat(no ? [`${no} no ${no === 1 ? 'llegó' : 'llegaron'}`] : [])
        .concat(personas.length - enLista.length ? [`${personas.length - enLista.length} por pasar lista`] : []);
      notas.push(`Día ${ultimoDia}${ultimoDia > 1 ? `, ${nombreFinal}` : ''}: la lista del examen cuenta como la asistencia de ese día (${partes.slice(0, -1).join(', ')}${partes.length > 1 ? ' y ' : ''}${partes[partes.length - 1]}).`);
    }
    if (notas.length) {
      $('[data-ultimo-dia]').hidden = false;
      $('[data-ultimo-dia]').textContent = notas.join(' ');
    }
    // Ir al pase de lista: botón principal si no hay lista que capturar aquí (renovación); secundario el día del examen de un
    // curso de varios días, junto a la lista de un día anterior (un solo botón principal por pantalla, C6-02)
    if (examenHoy || (prueba && ultimoDia === 1)) {
      $('[data-ir-aplicar]').hidden = false;
      $('[data-ir-aplicar]').replaceChildren(el('a', { class: `btn ${ultimoDia === 1 ? 'btn-primario' : 'btn-secundario'}`, href: aplicarHref }, [
        document.createTextNode(ultimoDia === 1 ? 'Ir al pase de lista del examen' : `Ir al día ${ultimoDia}: pase de lista del examen`), APD.icono('flecha-der')]));
    }

    /* Corregir otro día: los días ya ocurridos, salvo el que está en pantalla */
    const otros = capturables.filter((n) => n !== dia && diaDe(n) <= hoy);
    $('[data-otro-dia]').hidden = !otros.length;
    $('[data-dias]').replaceChildren(...otros.map((n) => el('li', {}, [
      el('a', { href: suPagina(g.folio, n), texto: `Día ${n} · ${fechaCorta(diaDe(n))}` }),
      document.createTextNode(listo(n) ? ' · capturado' : ' · sin capturar')
    ])));
    if (dia && dia !== deHoy && deHoy) {
      $('[data-dias]').prepend(el('li', {}, [el('a', { href: suPagina(g.folio), texto: `Volver al día de hoy (día ${deHoy})` })]));
    }

    /* Versión de prueba: recorrer todos los días del curso, el examen incluido */
    if (prueba) {
      const enlaces = [];
      for (let n = 1; n <= ultimoDia; n++) {
        const examen = n === ultimoDia;
        const texto = `Día ${n} · ${fechaCorta(diaDe(n))}${examen ? ` · ${APD.diaFinal(c).toLowerCase()}${listo(n) ? ' · lista pasada' : ''}` : listo(n) ? ' · capturado' : ''}`;
        const href = examen ? suPagina(g.folio, null, 'aplicar') : suPagina(g.folio, n);
        enlaces.push(n === dia ? el('strong', { 'aria-current': 'page', texto }) : el('a', { href, texto }));
      }
      $('[data-recorrido]').hidden = false;
      $('[data-recorrido-dias]').replaceChildren(...enlaces.flatMap((e, i) => (i ? [document.createTextNode(' · '), e] : [e])));
    }

    /* Hecho: aviso tras guardar, con lo que sigue como un paso a paso (reporte de Liber del 24/10/2026): el día siguiente
       si ya ocurrió (o en la versión de prueba) o, si el siguiente es el último, su pase de lista en «Aplicación de examen»;
       un botón principal y el foco en él. Fuera de la prueba, un día que todavía no llega dice cuándo se captura. */
    function loQueSigue(n) {
      const m = n + 1;
      const llego = diaDe(m) <= hoy || prueba;
      if (m >= ultimoDia) {
        return llego ? { boton: [aplicarHref, `Ir al día ${ultimoDia}: pase de lista del examen`] }
          : { texto: `El día ${ultimoDia} (${nombreFinal}) es el ${fechaLarga(diaDe(ultimoDia))}: ese día se pasa lista en «Aplicación de examen».` };
      }
      // El día de hoy, sin ?dia (F3 B1: al corregir un día anterior se vuelve al de hoy, sin «(simulado)»)
      if (llego) return { boton: [m === deHoy ? suPagina(g.folio) : suPagina(g.folio, m), `Seguir con el día ${m}${m === deHoy ? ' (hoy)' : ''}`] };
      return { texto: `El día ${m} se captura el ${fechaLarga(diaDe(m))}.` };
    }
    if (params.get('hecho') === 'asistencia' && dia) {
      const n = Number(params.get('guardado') || params.get('dia'));
      const asistieron = personas.filter((f) => capturada(f.i.id, n) === true).length;
      const noEntraron = Number(params.get('cerradas')) || 0;
      const sigue = loQueSigue(n);
      const cuerpo = [el('p', { id: 'hecho-texto', texto: `${plural(asistieron, 'persona asistió', 'personas asistieron')} y ${plural(personas.length - asistieron, 'faltó', 'faltaron')}. Puede corregirla mientras siga el curso.${noEntraron ? ` ${noEntraron === 1 ? 'A 1 persona no se le cambió' : `A ${noEntraron} personas no se les cambió`}: ya presentó el examen.` : ''}${sigue.texto ? ` ${sigue.texto}` : ''}` })];
      if (sigue.boton) {
        cuerpo.push(el('div', { class: 'acciones acciones-izq' }, [el('a', { class: 'btn btn-primario', href: sigue.boton[0], 'data-siguiente': '', 'aria-describedby': 'hecho-titulo hecho-texto' },
          [document.createTextNode(sigue.boton[1]), APD.icono('flecha-der')])]));
      }
      const aviso = APD.pintaAviso($('[data-hecho]'), 'ok', `Asistencia del día ${n} guardada`, cuerpo, !sigue.boton);
      const titulo = aviso.querySelector('.aviso-titulo');
      if (titulo) titulo.id = 'hecho-titulo';
      if (sigue.boton) aviso.querySelector('[data-siguiente]').focus();
      params.delete('hecho');
      params.delete('guardado');
      params.delete('cerradas');
      history.replaceState(null, '', `${location.pathname}?${params.toString()}`);
    }

    if (!dia) {
      $('[data-titulo-dia]').textContent = examenHoy || (prueba && ultimoDia === 1) ? `Día ${ultimoDia} de ${ultimoDia} · ${APD.diaFinal(c).toLowerCase()}` : 'Todavía no hay días por capturar';
      if (!examenHoy) {
        $('[data-ultimo-dia]').hidden = false;
        $('[data-ultimo-dia]').textContent = [`El curso empieza el ${fechaLarga(g.fecha_inicio)}.${prueba && ultimoDia === 1 ? ' Versión de prueba: puede pasar lista desde ahora para probar.' : ''}`].concat(notas).join(' ');
      }
      // Sin lista que capturar aquí, la leyenda de las marcas sobra
      $('[data-leyenda]').hidden = true;
      $('[data-acciones]').hidden = true;
      return;
    }
    const corrige = dia !== deHoy;
    const futuro = diaDe(dia) > hoy;
    $('[data-titulo-dia]').textContent = `${corrige && !futuro ? 'Corregir el día' : 'Día'} ${dia} de ${ultimoDia} · ${fechaLarga(diaDe(dia))}${futuro ? ' (simulado)' : ''}`;
    $('[data-guardar]').textContent = `Guardar la asistencia del día ${dia}`;

    /* Faltas de la persona con lo marcado ahora en pantalla */
    const marcado = (f) => { const r = document.querySelector(`[data-personas] input[name="a-${CSS.escape(f.i.id)}"]:checked`); return r ? r.value : ''; };
    const faltasDe = (f, hoyMarca) => {
      let faltas = 0;
      for (let n = 1; n < ultimoDia; n++) if (n === dia ? hoyMarca === 'no' : capturada(f.i.id, n) === false) faltas += 1;
      return faltas;
    };
    // La tira llega hasta el día en pantalla (o hasta hoy, si se corrige uno anterior): sin días por venir ni examen
    // (decisión de Liber, 2026-10-18). ✓ verde asistió, ✗ rojo faltó, aro punteado: el día en pantalla sin marcar,
    // «?»: un día anterior sin capturar. Cada marca lleva su texto para el lector de pantalla.
    const hasta = Math.min(ultimoDia - 1, Math.max(dia, capturables.filter((n) => diaDe(n) <= hoy).pop() || 0));
    function marcas(f, hoyMarca) {
      const lista = [];
      const texto = [];
      for (let n = 1; n <= hasta; n++) {
        const v = n === dia ? (hoyMarca === 'si' ? true : hoyMarca === 'no' ? false : null) : capturada(f.i.id, n);
        const [clase, signo, que] = v === true ? ['asis-si', '✓', 'asistió'] : v === false ? ['asis-no', '✗', 'faltó']
          : n === dia ? ['asis-hoy', '', 'sin marcar'] : ['asis-sin', '?', 'sin capturar'];
        lista.push(el('span', { class: `asis-marca ${clase}`, 'aria-hidden': 'true', title: `Día ${n}: ${que}`, texto: signo }));
        texto.push(`día ${n} ${que}`);
      }
      return [...lista, el('span', { class: 'solo-lector', texto: `${texto.join(', ')}.` })];
    }
    function pintaFila(fila, f) {
      // Se lee de la fila: al pintarla por primera vez todavía no está en la página
      const r = fila.querySelector('input:checked');
      const m = r ? r.value : '';
      const faltas = faltasDe(f, m);
      fila.querySelector('[data-marcas]').replaceChildren(...marcas(f, m));
      const riesgo = cerrada(f) ? null : faltas > permitidas ? estado('Sin derecho a examen', 'error') : faltas === permitidas && faltas ? estado('Ya no puede faltar', 'pend') : null;
      fila.querySelector('[data-aviso]').replaceChildren(...(riesgo ? [riesgo] : []));
      pintaTotales();
    }
    function pintaTotales() {
      const marcas = personas.map(marcado);
      const si = marcas.filter((v) => v === 'si').length;
      const no = marcas.filter((v) => v === 'no').length;
      const partes = [`${si} ${si === 1 ? 'asistió' : 'asistieron'}`, `${no} ${no === 1 ? 'faltó' : 'faltaron'}`];
      if (personas.length - si - no) partes.push(`${personas.length - si - no} sin marcar`);
      $('[data-totales]').textContent = partes.join(' · ');
      return partes.join(' · ');
    }

    /* A quién falta marcar, después de intentar guardar. El aviso enlaza a las primeras cinco (con 25 taparía la lista) y se
       pone al día al marcar; en su fila, el error se lee y va ligado a «Sí» y «No». */
    const filaDe = (f) => document.querySelector(`[data-ins="${CSS.escape(f.i.id)}"]`);
    function senala(fila, falta) {
      fila.classList.toggle('falta-marcar', falta);
      const error = fila.querySelector('[data-falta]');
      if (!error) return;
      error.hidden = !falta;
      for (const r of fila.querySelectorAll('input')) {
        if (falta) { r.setAttribute('aria-invalid', 'true'); r.setAttribute('aria-describedby', error.id); } else { r.removeAttribute('aria-invalid'); r.removeAttribute('aria-describedby'); }
      }
    }
    function pintaFaltan() {
      const lista = $('[data-faltan]');
      if (!lista) return;
      const faltan = personas.filter((f) => filaDe(f).classList.contains('falta-marcar'));
      if (!faltan.length) { $('[data-falta-marcar]').hidden = true; $('[data-falta-marcar]').replaceChildren(); return; }
      lista.replaceChildren(el('span', { texto: `Falta marcar «Sí» o «No» a ${plural(faltan.length, 'persona', 'personas')}:` }), ...faltan.slice(0, 5).map((f) => {
        const enlace = el('a', { href: `#a-${f.i.id}-si`, texto: f.quien });
        enlace.addEventListener('click', (e) => { e.preventDefault(); filaDe(f).scrollIntoView({ block: 'center' }); document.getElementById(`a-${f.i.id}-si`).focus({ preventScroll: true }); });
        return enlace;
      }), ...(faltan.length > 5 ? [el('span', { texto: `y ${faltan.length - 5} más` })] : []));
    }

    /* Lo marcado queda en este equipo mientras no se guarde (P218): si se va la luz o se recarga, sigue aquí. Lo que ya se
       guardó y espera la conexión también se ve marcado. Si después se guardó otra lista de ese día, vale ésa. */
    const claveDia = `asistencia:${g.id}:${dia}`;
    const claveMarcas = `apd.marcas.${YO}.${claveDia}`;
    const borraMarcas = () => { try { localStorage.removeItem(claveMarcas); } catch (e) { /* sin almacenamiento: no quedó nada */ } };
    function guardaMarcas() {
      const l = Object.fromEntries(personas.filter((f) => !cerrada(f) && marcado(f)).map((f) => [f.i.id, marcado(f) === 'si']));
      try { localStorage.setItem(claveMarcas, JSON.stringify({ en: new Date().toISOString(), lista: l })); } catch (e) { /* sin almacenamiento: el navegador advierte al salir */ }
    }
    function marcasDelEquipo() {
      let m = null;
      try { m = JSON.parse(localStorage.getItem(claveMarcas)); } catch (e) { /* dañado o sin almacenamiento */ }
      if (!m || !m.en || !m.lista) return null;
      const otra = COLA.ultimaDelDia(g.id, dia);
      if (otra && otra.en > m.en) { borraMarcas(); return null; }
      return m;
    }
    // Lo que había guardado al abrir la página: al guardar se compara con lo que haya entonces
    const visto = Object.fromEntries(personas.map((f) => [f.i.id, capturada(f.i.id, dia)]));
    const enEspera = COLA.pendiente(claveDia);
    const delEquipo = marcasDelEquipo();
    const delDia = Object.assign({}, enEspera ? enEspera.evento.lista : {}, delEquipo ? delEquipo.lista : {});

    $('[data-personas]').replaceChildren(...personas.map((f) => {
      const valor = f.i.id in delDia && !cerrada(f) ? delDia[f.i.id] : capturada(f.i.id, dia);
      const nombre = `a-${f.i.id}`;
      const fija = cerrada(f);
      // «¿Asistió?» Sí/No: la opción corta del estándar (módulo opciones), con su palomita (decisión 4 a, C6-09)
      // Quien ya presentó el examen: su respuesta como dato fijo, sin los botones (revelado progresivo, 11/12/2026: antes se
      // veían deshabilitados). Los botones se quedan ocultos y marcados para que la tira y los totales la sigan contando.
      const opcion = (v, etq) => el('label', { class: 'opcion opcion-corta', hidden: fija ? '' : null }, [
        el('input', { class: 'opcion-input', type: 'radio', id: `${nombre}-${v}`, name: nombre, value: v, autocomplete: 'off', checked: valor === (v === 'si'), disabled: fija }),
        el('span', { class: 'opcion-nombre' }, [APD.icono('palomita', 'icono opcion-marca'), document.createTextNode(etq)])]);
      const foto = el('img', { class: 'asistencia-foto', alt: `Fotografía de ${f.quien}`, src: 'data:,' });
      G.fotoDe(f.p.curp, f.quien).then((url) => { foto.src = url; });
      const fila = el('div', { class: 'asistencia-fila', 'data-ins': f.i.id }, [
        foto,
        el('div', { class: 'asis-quien' }, [
          el('p', { class: 'asis-nombre', texto: f.quien }),
          // La etiqueta de riesgo va en el mismo renglón que la tira, para no alargar la fila (pedido de Liber, 2026-10-18)
          el('p', { class: 'asis-historia' }, [el('span', { class: 'asis-marcas', 'data-marcas': '' }), el('span', { class: 'asis-riesgo', 'data-aviso': '' })]),
          fija ? null : el('p', { class: 'err', id: `err-${f.i.id}`, 'data-falta': '', 'data-nivel': 'error', hidden: '' }, [APD.icono('error', 'icono err-icono'), el('span', { texto: 'Error: falta marcar' })]),
          fija ? el('p', { class: 'asis-cerrada', texto: 'Ya presentó el examen: su asistencia ya no cambia.' }) : null
        ]),
        el('fieldset', { class: 'asis-opciones' }, [
          el('legend', { class: 'asis-pregunta' }, [el('span', { class: 'solo-lector', texto: `${f.quien}, día ${dia}: ` }), document.createTextNode('¿Asistió?')]),
          el('div', { class: 'opciones-cortas' }, [opcion('si', 'Sí'), opcion('no', 'No')]),
          fija ? el('p', { class: 'asis-fija', texto: valor === true ? 'Asistió' : valor === false ? 'No asistió' : 'Sin marcar' }) : null
        ])
      ]);
      pintaFila(fila, f);
      // Lo que se marca cambia la tira y la etiqueta al momento
      // Los totales se ven siempre, pero se anuncian sólo cuando la persona marca a alguien (B4-03): al cargar un día nuevo
      // no suenan «0 asistieron…» encima de la confirmación de lo guardado; «Todas asistieron» dice lo suyo (nombre del botón: decisión de Liber del 21/10)
      fila.addEventListener('change', (e) => { pintaFila(fila, f); senala(fila, false); pintaFaltan(); if (e.isTrusted) { sinGuardar = true; guardaMarcas(); FormKit.anuncia(pintaTotales()); } });
      return fila;
    }));
    pintaTotales();

    /* Recargar o salir con marcas sin guardar las pierde: el navegador lo advierte (auditoría 2026-10-18, B9) */
    let sinGuardar = Boolean(delEquipo);
    window.addEventListener('beforeunload', (e) => { if (sinGuardar) { e.preventDefault(); e.returnValue = ''; } });

    if (delEquipo) {
      const quitar = el('button', { type: 'button', class: 'btn btn-secundario', texto: 'Quitar estas marcas' });
      quitar.addEventListener('click', () => { borraMarcas(); sinGuardar = false; location.reload(); });
      APD.avisoQuieto($('[data-marcas-equipo]'), { tono: 'advertencia', titulo: `Siguen aquí las marcas de las ${APD.hora(delEquipo.en)}`, texto: [el('p', { texto: 'No se habían guardado. Revíselas y guarde.' }), quitar] });
      $('[data-marcas-equipo]').hidden = false;
    }

    $('[data-todas]').addEventListener('click', () => {
      sinGuardar = true;
      for (const r of document.querySelectorAll('[data-personas] input[value="si"]:not(:disabled)')) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); }
      guardaMarcas();
      // Lo que antes sólo oía el lector de pantalla también se ve (hallazgo P117)
      APD.pintaAviso($('[data-falta-marcar]'), 'info', `${plural(personas.length, 'persona marcada', 'personas marcadas')} con «Sí»`, 'Cambie a «No» a quien no vino y guarde.', true);
    });
    $('[data-guardar]').addEventListener('click', () => {
      const lista = {};
      const sinMarcar = [];
      let cerradas = 0;
      for (const f of personas) {
        const v = marcado(f);
        // Quien ya presentó el examen no va en la lista: la base no lo cambiaría (asistencia_cerrada)
        if (cerrada(f)) { if (v && (v === 'si') !== capturada(f.i.id, dia)) cerradas += 1; continue; }
        if (v) lista[f.i.id] = v === 'si'; else sinMarcar.push(f);
      }
      const aviso = $('[data-falta-marcar]');
      if (sinMarcar.length) {
        // El error queda junto al botón, con el foco ahí; cada persona sin marcar lleva su error escrito en su fila y su
        // enlace en el aviso (auditoría 2026-12-26, B4-01: antes sólo las distinguía el color)
        for (const f of sinMarcar) { const fila = filaDe(f); if (fila) senala(fila, true); }
        APD.pintaAviso(aviso, 'error', 'No se guardó la asistencia', [el('p', { class: 'faltan-nombres', 'data-faltan': '' })], true);
        pintaFaltan();
        return;
      }
      // Deshabilitado mientras guarda: un doble clic no guarda dos veces (auditoría «intentar romperlo», bloque 2)
      const libera = APD.ocupa($('[data-guardar]'));
      if (!libera) return;
      // Un día que aún no llega sólo se captura en la prueba: va marcado «simulada» (C 3.4)
      const evento = Object.assign({ tipo: 'asistencia', grupo_id: g.id, dia, lista, vio: Object.fromEntries(Object.keys(lista).map((id) => [id, visto[id]])), por: YO }, futuro ? { simulada: true, fecha_dia: diaDe(dia) } : {});
      COLA.guarda({ tipo: 'asistencia', clave: claveDia, titulo: `Asistencia del día ${dia}, grupo ${g.folio}`, evento }).then(({ espera }) => {
        sinGuardar = false;
        borraMarcas();
        // Sin conexión no se cambia de página: no se podría volver a abrir. Al enviarse, sigue como siempre (apd:cola)
        if (espera) { libera(); aviso.hidden = true; aviso.replaceChildren(); $('[data-marcas-equipo]').hidden = true; COLA.enfoca(); return; }
        // Se queda en el día guardado, con lo que sigue en el aviso (botón «Seguir con el día N» o «Ir al día 5…»; reporte
        // de Liber del 24/10/2026). Antes, la prueba pasaba sola al día siguiente y del día 4 no se seguía al pase de lista.
        guardada(cerradas);
      }).catch((e) => {
        libera();
        if (e && e.conflicto) { pintaConflicto(aviso, e.conflicto, lista); return; }
        APD.pintaAviso(aviso, 'error', 'No se pudo guardar la asistencia', e && e.noProcede ? `${e.motivo.charAt(0).toUpperCase()}${e.motivo.slice(1)}.` : 'Lo marcado sigue aquí; intente de nuevo.', true);
      });
    });
    /* Otra persona guardó este día mientras se marcaba (auditoría 2026-12-29, E3-03): se dice quién, a qué hora y en quiénes no
       coincide, y no se guarda nada hasta decidir. Lo marcado sigue en la lista. */
    const A_LA_VISTA = 5;
    function pintaConflicto(aviso, { otra, distintas, datos: d1 }, lista) {
      const de = (v) => (v === true ? 'Sí' : v === false ? 'No' : 'sin marcar');
      const ahora = (id) => { const a = d1.asistencia.find((r) => r.inscripcion_id === id && r.dia === dia); return a ? a.asistio : null; };
      const filas = personas.filter((f) => distintas.includes(f.i.id)).map((f, i) => el('li', { hidden: i >= A_LA_VISTA ? '' : null,
        texto: `${f.quien}: está guardado «${de(ahora(f.i.id))}» y usted marcó «${de(lista[f.i.id])}».` }));
      const mia = el('button', { type: 'button', class: 'btn btn-secundario', 'data-guardar-mia': '', texto: 'Guardar la mía' });
      // Ya vio lo que hay: lo suyo lo sustituye. Si alguien vuelve a guardar mientras tanto, se le avisa otra vez
      mia.addEventListener('click', () => { for (const f of personas) visto[f.i.id] = ahora(f.i.id); $('[data-guardar]').click(); });
      const queda = el('button', { type: 'button', class: 'btn btn-secundario', 'data-dejar-guardada': '', texto: 'Dejar la que está' });
      queda.addEventListener('click', () => { borraMarcas(); sinGuardar = false; location.replace(suPagina(g.folio, dia)); });
      const hijos = [el('p', { texto: `${otra ? `La guardó ${COLA.quienGuardo(otra).replace(/,$/, '')} a las ${APD.hora(otra.en)}` : 'Cambió mientras usted marcaba'}. No coincide en ${plural(distintas.length, 'persona', 'personas')}:` }), el('ul', { class: 'cola-lista' }, filas)];
      if (filas.length > A_LA_VISTA) {
        const mas = el('button', { type: 'button', class: 'btn-enlace', texto: `Ver las ${filas.length}` });
        mas.addEventListener('click', () => { filas.forEach((x) => { x.hidden = false; }); mas.remove(); filas[A_LA_VISTA].tabIndex = -1; filas[A_LA_VISTA].focus(); });
        hijos.push(el('p', {}, [mas]));
      }
      hijos.push(el('div', { class: 'acciones-grupo' }, [mia, queda]));
      APD.pintaAviso(aviso, 'advertencia', 'No se guardó: otra persona ya guardó este día', hijos, true);
    }
    function guardada(cerradas) {
      const extra = cerradas ? `&cerradas=${cerradas}` : '';
      location.href = P.conHecho(`${suPagina(g.folio, dia)}&hecho=asistencia&guardado=${dia}${extra}`);
    }
    // Volvió la conexión y se envió la de este día: sigue como si se acabara de guardar, salvo que ya se esté cambiando algo
    document.addEventListener('apd:cola', (e) => {
      const enviada = e.detail.enviados.find((i) => i.clave === claveDia);
      if (!enviada) return;
      if (sinGuardar) Object.assign(visto, enviada.evento.lista); else guardada(0);
    });
    // Menú de pruebas, «En esta pantalla»
    window.APD_PRUEBAS_AQUI = COLA.accionesDePrueba;
  }).catch(() => {
    $('[data-sin-grupo]').hidden = false;
    $('[data-sin-grupo-texto]').textContent = 'No se pudo cargar la asistencia. Intente de nuevo más tarde.';
  });
}());
