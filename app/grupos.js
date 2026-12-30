/* grupos.js · «Grupos» (personal, etapa 2). Rediseño de todo el módulo, decisiones de Liber del 22/12/2026 («Módulo de grupos:
   análisis integral y rediseño»): un grupo se arma sólo con el mínimo de personas (5), en una sola pantalla, y empieza y se
   cierra solo. Sustituye al paso a paso de cuatro pasos (24/10/2026), al botón «Nuevo grupo» (14/12/2026), a «Grupos por
   completar» (17/12/2026) y al aviso «¿Seguro que quiere armar un grupo nuevo?» (21/12/2026).
     Tablero (la dirección sola):
       Dos tablas; en cada una, nueva y renovación van juntas bajo su acreditación, que dice cuántas personas o grupos tiene.
       · «Personas que esperan grupo», para quien los arma: un renglón por curso con lo único que se puede hacer con ellas:
          «Armar grupo» si alcanza el mínimo, «Agregar al grupo» si un combinado del curso tiene lugares (mientras los tenga
          no se abre otro: combinado_con_lugares) o cuántas faltan. La gente de una institución de gobierno que ya tiene su
          grupo, o que alcanza para uno, lleva su enlace debajo.
       · «Grupos ya armados»: cada grupo una vez, con su situación, hasta cuándo se confirma o recibe, y la acción de este
          perfil o quién sigue. Lo que le toca a este perfil va primero. Los que ya terminaron van en
          «Grupos terminados» (grupos-terminados.html).
       Qué sigue y a quién le toca lo dice APD_PERSONAL (siguePara, esperaDeCurso): lo mismo en la ficha y en el menú.
     «Armar grupo» (?curso=, ?tramite=; ?de= para el grupo propio de una institución): la semana (las tres primeras que se
       pueden y, plegado, el calendario) y las personas, ya marcadas las que más esperan. Un botón lo crea.
     Pantallas cortas de un grupo que ya existe (?grupo=): «Agregar personas» (paso=3) y «Cambiar la semana» (paso=2).
   Las reglas de fechas salen de APD_PERSONAL (razonNoInicio, delDia, primerDiaPosible, diasInhabiles: P149, P150, P151), como
   la base (apd.comprobar_fechas_grupo). La persona instructora y la confirmación son de Capacitación, en la ficha.
   Lo guardado son los eventos de siempre (guardaGrupoComprobado: crear, agregar, proponer); la base lo vuelve a revisar todo
   (apd.grupo_alta, apd.grupo_nace_completo, apd.inscripcion_alta, apd.grupo_cambio). En la etapa 3 los datos los da la API. */
(function () {
  'use strict';
  const { el, estado, fechaLarga } = APD;
  const P = APD_PERSONAL;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const plural = APD.plural;
  const mayus = (t) => t.charAt(0).toLocaleUpperCase('es-MX') + t.slice(1);
  const minus = (t) => t.charAt(0).toLocaleLowerCase('es-MX') + t.slice(1);
  const params = new URLSearchParams(location.search);
  const V = () => window.FORMKIT_VALIDACIONES;
  /* Un espacio entre las piezas de un bloque (rótulo y dato, nombre y folio): no se ve (son bloques), pero el texto del
     paso que está oculto se lee con sus palabras separadas («Grupo Poda nueva · del 2 al 6 de noviembre APD-G-…») */
  const separa = (raiz) => {
    for (const e of [raiz, ...raiz.querySelectorAll('*')]) {
      for (const h of [...e.children].slice(1)) if (!(h.previousSibling && h.previousSibling.nodeType === 3)) h.before(document.createTextNode(' '));
    }
    return raiz;
  };
  // «lunes 14 de diciembre», sin el año: los plazos de estas pantallas son de los próximos meses
  const ACTIVOS = ['en_integracion', 'confirmado', 'en_curso'];
  // El calendario va de este mes a tres más (decisión del 24/10/2026)
  const MESES_ADELANTE = 3;
  // «a, b y c»; «e» antes de «i» o «hi» («1 persona e instructor»)
  const y = (lista) => {
    if (lista.length < 2) return lista[0] || '';
    const ultimo = lista[lista.length - 1];
    return `${lista.slice(0, -1).join(', ')} ${/^h?i(?![aeouáéóú])/i.test(ultimo) ? 'e' : 'y'} ${ultimo}`;
  };

  APD.cargar().then((datos) => {
    /* Una sola entrada «Grupos» para todos los perfiles (decisión de Liber del 16/12/2026): Atención de trámites arma los
       grupos; Capacitación asigna a la persona instructora y confirma; la administración hace las dos cosas; el directivo sólo
       consulta. */
    const perfil = P.perfilDePrueba();
    P.pintaSesion($('[data-sesion-personal]'), 'grupos', perfil);
    const soloLectura = P.gruposSoloLectura(datos, perfil);
    const arma = P.armaGrupos(datos, perfil);
    // Capacitación y la administración mueven la semana de un grupo por confirmar, con motivo (decisión de Liber del 22/12/2026)
    const asigna = !soloLectura && P.asignaInstructor(datos, perfil);
    const conP = (href) => P.conPerfil(href, perfil);
    const ficha = (folio) => P.fichaGrupo(folio, perfil);
    const hoy = APD.hoy(datos);
    $('[data-bajada]').textContent = `Hoy es ${fechaLarga(hoy)}.${soloLectura ? ' Solo consulta.' : ''}`;
    const anticipacion = APD.parametro(datos, 'dias_anticipacion_grupo') || 7;
    const maxSimultaneos = APD.parametro(datos, 'grupos_simultaneos_maximo') || 2;
    const horaEntrada = APD.parametroTexto(datos, 'curso_hora_entrada') || '09:00';
    const horaSalida = APD.parametroTexto(datos, 'curso_hora_salida') || '15:00';
    const hm = (t) => String(t).replace(/^0/, '');
    const minimo = P.primerDiaPosible(datos);
    const maximo = P.ultimoDiaPosible(datos);
    const inhabiles = new Set(P.diasInhabiles(datos));
    const todos = P.grupos(datos);

    /* ----- La vista: el tablero, armar un grupo del curso que trae la dirección, o una pantalla corta de un grupo ----- */
    const aviso = $('[data-aviso-vista]');
    const pedido = arma || (asigna && params.get('paso') === '2') ? params.get('grupo') : null;
    const gPedido = pedido ? datos.grupo.find((g) => g.folio === pedido) : null;
    const xPedido = gPedido ? P.grupo(datos, gPedido) : null;
    // Se completa o se cambia de semana uno por confirmar, o se le agregan personas a uno confirmado que todavía recibe
    const gExistente = xPedido && (gPedido.estado === 'en_integracion' || (arma && xPedido.recibe)) ? gPedido : null;
    const xG = gExistente ? xPedido : null;
    const confirmadoYa = Boolean(gExistente && gExistente.estado === 'confirmado');
    const excepto = gExistente ? gExistente.id : null;
    /* El trámite de una persona (?tramite=FOLIO; reporte de Liber del 13/12/2026): el curso es el de ese trámite y la persona
       queda marcada */
    const pedidoTramite = arma && !pedido ? params.get('tramite') : null;
    const sTramite = pedidoTramite ? datos.solicitud.find((s) => s.folio === pedidoTramite) : null;
    const claveTramite = sTramite ? P.claveCurso(sTramite.tipo_acreditacion, sTramite.modalidad) : null;
    const enEsperaTramite = sTramite ? P.enEspera(datos, sTramite.tipo_acreditacion, sTramite.modalidad).find((x) => x.s.folio === sTramite.folio) || null : null;
    if (pedido && !gPedido) {
      // Lo que trae la dirección no se repite en pantalla: sólo un folio con forma de folio (auditoría 2026-10-19, E1-02)
      APD.pintaAviso(aviso, 'info', `No se encontró ${/^APD-G-\d{4}-\d{3,}$/.test(pedido) ? `el grupo ${pedido}` : 'ese grupo'}`, 'Búsquelo en «Grupos».');
    } else if (gPedido && !gExistente) {
      // Un enlace guardado a un grupo que ya no recibe (cerrado, en curso, lleno): se dice, con su ficha (F3 B6)
      APD.pintaAviso(aviso, 'info', `«${xPedido.calculado}» ya no ${arma ? 'recibe personas' : 'cambia de semana'}`, `Su situación es «${xPedido.situacion.texto}»${arma && xPedido.lugar <= 0 ? ' y está lleno' : ''}.`);
      $('.aviso-texto', aviso).append(el('p', {}, [el('a', { href: ficha(gPedido.folio), texto: 'Ver la ficha del grupo' })]));
    } else if (pedidoTramite && !sTramite) {
      APD.pintaAviso(aviso, 'info', `No se encontró ${/^APD-S-\d{4}-\d{5,}$/.test(pedidoTramite) ? `el trámite ${pedidoTramite}` : 'ese trámite'}`, 'Elija el curso en «Personas que esperan grupo».');
    }
    const clave = gExistente ? P.claveCurso(gExistente.tipo_acreditacion, gExistente.modalidad)
      : claveTramite || (arma && !pedido && P.deClave(params.get('curso')) ? params.get('curso') : null);
    const curso = () => (clave ? P.deClave(clave) : null);
    if (sTramite && !enEsperaTramite) {
      const persona = datos.solicitante.find((p) => p.id === sTramite.solicitante_id);
      APD.pintaAviso(aviso, 'info', `${persona ? APD.nombreCompleto(persona) : 'La persona'} ya no está en espera de grupo`, `Su trámite es ${sTramite.folio}, de ${APD.cursoLargo(...curso())}.`);
    }
    // Lo que se puede hacer con las personas de ese curso; de: el grupo propio de una institución de gobierno (?de=)
    const info = clave && !gExistente ? P.esperaDeCurso(datos, ...curso()) : null;
    const propio = info ? info.propios.find((p) => p.org === params.get('de')) || null : null;
    const vista = !clave ? 'tablero' : gExistente ? (params.get('paso') === '2' && !confirmadoYa ? 'semana' : 'personas') : 'armar';
    const corto = gExistente ? vista : null;
    const pideMotivo = corto === 'semana' && asigna && Boolean(gExistente.fecha_inicio);
    $('[data-vista-tablero]').hidden = vista !== 'tablero';
    $('[data-vista-armar]').hidden = vista === 'tablero';
    $('[data-volver]').hidden = vista === 'tablero';
    $('[data-volver]').href = conP('grupos.html');
    if (vista === 'tablero') { pintaTablero(); return; }

    const titulo = vista === 'armar' ? 'Armar grupo' : vista === 'personas' ? 'Agregar personas' : gExistente.fecha_inicio ? 'Cambiar la semana' : 'Elegir la semana';
    $('[data-titulo-vista]').textContent = titulo;
    document.title = `${titulo} · ${document.title}`;
    const form = $('#armar');
    // Un grupo que ya existe, con los cupos y las reglas que guardó al crearse; uno nuevo, con los del curso hoy
    const cc = gExistente ? APD.cursoDelGrupo(datos, gExistente) : info.c;
    const dur = cc.dias_duracion;
    if (corto) {
      $('[data-bajada]').textContent = `${xG.calculado} · ${gExistente.folio}${corto === 'personas' ? '' : ` · ${plural(xG.n, 'persona', 'personas')} de ${gExistente.cupo_maximo}`}${confirmadoYa ? ' · confirmado' : ''}`;
      const volver = $('[data-volver]');
      volver.href = ficha(gExistente.folio);
      volver.lastChild.textContent = 'Volver al grupo';
    } else {
      $('[data-bajada]').textContent = `${APD.cursoLargo(...curso())}${propio ? ` · solo para ${propio.nombre}` : ''}. ${dur > 1 ? `${mayus(['', '', 'dos', 'tres', 'cuatro', 'cinco'][dur] || String(dur))} días, de lunes a viernes` : 'Un día'}, de ${hm(horaEntrada)} a ${hm(horaSalida)}.`;
      if (!sePuedeArmar()) return;
    }
    form.hidden = false;
    $('#paso-semana').hidden = corto === 'personas';
    $('#paso-personas').hidden = corto === 'semana';
    // Con una sola sección a la vista, su botón va al pie de ella, no en una caja aparte (Liber, 22/12/2026)
    if (corto) {
      const pie = $('.gr-pie');
      pie.classList.remove('tarjeta');
      $(corto === 'semana' ? '#paso-semana' : '#paso-personas').append($('#armar [data-estado-envio]'), pie);
    }

    /* Lo que impide armar un grupo de este curso, dicho antes de mostrar el formulario (revelado progresivo): el combinado que
       tiene lugares, el grupo que ya tiene esa institución o que faltan personas */
    function sePuedeArmar() {
      const lleva = (x) => {
        const personas = enEsperaTramite ? `&personas=${encodeURIComponent(enEsperaTramite.s.folio)}` : '';
        return el('p', {}, [el('a', { class: 'btn btn-primario', href: conP(`grupos.html?grupo=${encodeURIComponent(x.g.folio)}&paso=3${personas}`), texto: 'Agregar a ese grupo' })]);
      };
      const dice = (tono, tituloAviso, texto, x) => {
        APD.pintaAviso(aviso, tono, tituloAviso, texto);
        if (x) $('.aviso-texto', aviso).append(lleva(x));
        $('[data-vista-armar]').hidden = true;
        return false;
      };
      const cual = (x) => `${x.g.folio}, ${minus(semanaDe(x.g))}, tiene ${x.n} de ${x.g.cupo_maximo} personas.`;
      if (sTramite && !enEsperaTramite) { $('[data-vista-armar]').hidden = true; return false; }
      if (propio) return propio.grupo ? dice('info', `${propio.nombre} ya tiene su grupo con lugares`, cual(propio.grupo), propio.grupo) : true;
      if (info.abierto) return dice('info', 'Este curso ya tiene un grupo con lugares', `${cual(info.abierto)} Mientras tenga lugares no se arma otro.`, info.abierto);
      if (info.falta) {
        return dice('info', info.lista.length ? `${info.falta === 1 ? 'Falta 1 persona' : `Faltan ${info.falta} personas`} para armar un grupo` : 'Nadie espera grupo en este curso',
          `Un grupo se arma con ${cc.cupo_minimo} personas o más.${info.lista.length ? ` ${info.lista.length === 1 ? 'Espera 1' : `Esperan ${info.lista.length}`}: conserva${info.lista.length === 1 ? '' : 'n'} su lugar por antigüedad.` : ''}`);
      }
      return true;
    }
    /* La semana de un grupo con sus días (decisión de Liber del 21/12/2026): «Del lunes 21 al viernes 25 de diciembre de
       2026»; el de un día, «El martes 22 de diciembre de 2026» */
    function semanaDe(g) {
      if (!g.fecha_inicio) return 'Sin semana';
      const fin = APD.ultimoDia(datos, g);
      return fin && fin !== g.fecha_inicio ? APD.semanaLarga(g.fecha_inicio, fin, { mayuscula: true }) : `El ${fechaLarga(g.fecha_inicio)}`;
    }

    /* ----- Lo elegido ----- */
    const mesDe = (d) => String(d).slice(0, 7);
    const mesMas = (m, n) => APD.sumaMeses(`${m}-01`, n).slice(0, 7);
    let inicio = null; // primer día del curso elegido (AAAA-MM-DD)
    // Lo elegido a mano sin guardar: salir lo advierte el navegador (auditoría 2026-10-19, B5-02)
    let sinGuardar = false;
    const finDe = (d) => APD.sumaDias(d, dur - 1);
    const razon = (d) => P.razonNoInicio(datos, ...curso(), d, excepto);
    const mesMin = mesDe(hoy);
    const mesMax = [mesMas(mesMin, MESES_ADELANTE), gExistente && gExistente.fecha_inicio ? mesDe(gExistente.fecha_inicio) : ''].sort().pop();
    const mesValido = (m) => /^\d{4}-\d{2}$/.test(m || '') && m >= mesMin && m <= mesMax;
    // El día en que empezaría el curso esa semana (el lunes, o el primer día posible en el de un día), o null
    function diaElegible(lunes) {
      if (dur > 1) return lunes > hoy && !razon(lunes) ? lunes : null;
      for (let i = 0; i < 5; i++) { const d = APD.sumaDias(lunes, i); if (d > hoy && !razon(d)) return d; }
      return null;
    }
    // Las tres primeras semanas que se pueden: cubren casi todos los casos sin abrir el calendario (22/12/2026)
    const primeras = [];
    for (let l = P.lunesDe(minimo), k = 0; k < 6 * (MESES_ADELANTE + 1) && primeras.length < 3; k++, l = APD.sumaDias(l, 7)) {
      const d = diaElegible(l);
      if (d && mesDe(d) <= mesMax) primeras.push(d);
    }

    /* ----- Leer la dirección ----- */
    const semanaPedida = params.get('semana') || '';
    const fechaReal = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && V() && V().isoDeDma(V().dmaDeIso(d)) === d;
    let avisoSemana = '';
    if (fechaReal(semanaPedida)) {
      const r = razon(semanaPedida);
      // Una semana guardada en la dirección que ya no se puede: se dice y, en un grupo nuevo, queda elegida la primera que sí
      // (auditoría 2026-10-19, B5-02)
      const otra = gExistente || !primeras.length ? 'Elija otra semana.' : 'Quedó elegida la primera que sí se puede.';
      if (r) avisoSemana = `El ${fechaLarga(semanaPedida)} no se puede: ${r.texto}. ${otra}`;
      else if (mesDe(semanaPedida) > mesMax) avisoSemana = `El ${fechaLarga(semanaPedida)} queda fuera del calendario (hasta ${APD.MESES[Number(mesMax.slice(5)) - 1]} de ${mesMax.slice(0, 4)}). ${otra}`;
      else inicio = semanaPedida;
    }
    // Un grupo que ya existe conserva su semana si todavía se puede; uno nuevo empieza con la primera semana que se puede
    if (!inicio && !avisoSemana && gExistente && gExistente.fecha_inicio && (confirmadoYa || !razon(gExistente.fecha_inicio))) inicio = gExistente.fecha_inicio;
    if (!inicio && !gExistente) inicio = primeras[0] || null;
    let mes = mesValido(params.get('mes')) ? params.get('mes') : mesDe(inicio || primeras[0] || hoy);
    if (!mesValido(mes)) mes = mesMin;
    for (const r of $$('input[name="curso"]', form)) r.checked = r.value === clave;

    /* ----- La semana ----- */
    const estadoCal = $('[data-cal-estado]');
    const diga = (texto) => FormKit.anuncia(texto, { visible: estadoCal });
    const fi = $('#fecha_inicio');
    // La semana que falta se pide junto a las semanas (impide), no como el campo que la guarda, que no se ve; al agregar
    // personas no se pide
    $('[data-campo="fecha_inicio"]').removeAttribute('data-requerido');
    $('[data-leyenda-no]').textContent = `No disponible: ya pasó, faltan menos de ${anticipacion} días${gExistente ? ',' : ' o'} ya hay ${maxSimultaneos} grupos${gExistente ? ' o alguien del grupo ya tiene curso' : ''}`;
    $('[data-campo="fecha_inicio"]').dataset.min = minimo;
    $('[data-campo="fecha_inicio"]').dataset.max = maximo;
    // El nombre de la semana: el del grupo que se armaría (APD.nombreGrupo, «Del 2 al 6 de noviembre»)
    const nombreSemana = (d) => APD.nombreGrupo({ tipo_acreditacion: curso()[0], modalidad: curso()[1], fecha_inicio: d, integracion: 'combinado' }, datos, { sinCurso: true });
    const nombreDeLaSemana = (lunes) => APD.nombreGrupo({ tipo_acreditacion: 'poda', modalidad: 'nueva', fecha_inicio: lunes, integracion: 'combinado' }, datos, { sinCurso: true });
    // Los grupos que se pintan en un día: los activos de cualquier curso (cuentan para el máximo) y los concluidos del curso
    const delCalendario = datos.grupo.filter((g) => g.id !== excepto && g.fecha_inicio && (ACTIVOS.includes(g.estado) || g.estado === 'concluido'));
    const pintadosEn = (d) => delCalendario.filter((g) => g.fecha_inicio <= d && d <= APD.ultimoDia(datos, g)
      && (ACTIVOS.includes(g.estado) || P.claveCurso(g.tipo_acreditacion, g.modalidad) === clave));
    const SITUACION_DIA = { en_integracion: 'por confirmar', confirmado: 'confirmado', en_curso: 'en curso', concluido: 'ya terminó' };
    /* Por qué no se puede una semana, en pocas palabras (la columna «Semana»), con la razón completa de la regla */
    function motivoCorto(r) {
      if (!r) return '';
      if (r.clave === 'anticipacion') return `Faltan menos de ${anticipacion} días`;
      if (r.clave === 'simultaneos') return `Ya hay ${maxSimultaneos} grupos`;
      if (r.clave === 'inhabil') return 'Día inhábil';
      if (r.clave === 'persona') return 'Alguien ya tiene curso';
      // «Falta más de un año» (o de los meses del parámetro meses_tope_inicio_grupo)
      if (r.clave === 'lejana') { const x = r.texto.split(' (')[0]; return x.charAt(0).toUpperCase() + x.slice(1); }
      return 'Sábado o domingo';
    }
    function semanaInfo(lunes) {
      const viernes = APD.sumaDias(lunes, 4);
      const habiles = [0, 1, 2, 3, 4].map((i) => APD.sumaDias(lunes, i));
      let motivo = null;
      if (viernes < hoy) motivo = { clave: 'paso', corto: 'Ya pasó' };
      else if (lunes <= hoy) motivo = { clave: 'empezo', corto: 'Ya empezó' };
      else if (!diaElegible(lunes)) {
        // De cinco días, la regla del lunes; de un día, la del último día hábil de la semana (todos están bloqueados)
        const r = dur > 1 ? razon(lunes) : habiles.map(razon).reverse().find(Boolean);
        motivo = r ? { clave: r.clave, corto: motivoCorto(r), texto: r.texto } : { clave: 'otro', corto: 'No se puede' };
      }
      // Lugares libres: el máximo de grupos a la vez menos los del día más ocupado (de cinco días) o del día más libre
      // que se pueda (de un día)
      const ocupados = habiles.filter((d) => d > hoy && (dur > 1 || !razon(d))).map((d) => P.delDia(datos, d, excepto).length);
      const libres = motivo ? 0 : Math.max(0, maxSimultaneos - (dur > 1 ? Math.max(0, ...ocupados) : Math.min(...ocupados)));
      return { lunes, viernes, motivo, libres };
    }
    // Cuántos grupos más caben esa semana (antes «1 lugar libre de 2», que se leía como lugares para personas; 14/12/2026)
    const lugaresTexto = (n) => (n === 1 ? 'Cabe 1 grupo más' : `Caben ${n} grupos`);

    function pintaCalendario() {
      const [a, m] = mes.split('-').map(Number);
      APD.escribe($('[data-mes-nombre]'), `${mayus(APD.MESES[m - 1])} de ${a}`);
      const primero = `${mes}-01`;
      const ultimo = APD.sumaDias(`${mesMas(mes, 1)}-01`, -1);
      const lunesElegido = inicio ? P.lunesDe(inicio) : null;
      const items = [];
      for (let lunes = P.lunesDe(primero); lunes <= ultimo; lunes = APD.sumaDias(lunes, 7)) {
        const info = semanaInfo(lunes);
        const elegida = lunes === lunesElegido;
        // Con su año, también el de este año («Elegir la semana del 2 al 6 de noviembre de 2026»); el nombre del grupo lo
        // lleva sólo si es otro (APD.nombreGrupo)
        const nombre = /\d{4}$/.test(nombreDeLaSemana(lunes)) ? nombreDeLaSemana(lunes) : `${nombreDeLaSemana(lunes)} de ${info.viernes.slice(0, 4)}`;
        const grupos = [...new Set([0, 1, 2, 3, 4].flatMap((i) => pintadosEn(APD.sumaDias(lunes, i))))];
        const delCurso = (g) => P.claveCurso(g.tipo_acreditacion, g.modalidad) === clave;
        const cuales = grupos.map((g) => `${g.folio} (${delCurso(g) ? SITUACION_DIA[g.estado] : `otro curso, ${SITUACION_DIA[g.estado]}`})`);
        // La columna «Semana»: sus fechas (visibles en teléfono), libre con su botón o no disponible con su motivo, y sus grupos
        // Las fechas y los grupos de la semana: para el lector de pantalla siempre (.solo-lector) y, a la vista, sólo en
        // teléfono (en la rejilla se ven en sus días)
        const cabeza = [el('span', { class: 'solo-lector', texto: `Semana ${minus(nombre)}.` }), el('span', { class: 'arm-semana-fechas', 'aria-hidden': 'true', texto: `Semana ${minus(nombre)}` })];
        if (!info.motivo) {
          const libreTxt = lugaresTexto(info.libres);
          const b = el('button', { type: 'button', class: 'arm-semana-elegir', 'data-lunes': lunes, 'aria-pressed': String(elegida),
            'aria-label': `${elegida ? 'Semana elegida' : 'Elegir la semana'} ${minus(nombre)}: ${libreTxt}` }, [
            el('span', { class: 'arm-semana-estado' }, [APD.icono('palomita', 'icono icono-sm arm-semana-marca'), document.createTextNode(elegida ? 'Elegida' : 'Libre')]),
            el('span', { class: 'arm-semana-lugares', texto: libreTxt })]);
          cabeza.push(b);
        } else {
          cabeza.push(el('p', { class: 'arm-semana-no', 'data-motivo': info.motivo.clave }, [
            el('span', { class: 'arm-semana-estado', texto: 'No disponible' }),
            el('span', { class: 'arm-semana-lugares', texto: info.motivo.corto })]));
        }
        if (cuales.length) {
          const grupos = `${cuales.length === 1 ? 'Grupo' : 'Grupos'}: ${y(cuales)}`;
          cabeza.push(el('span', { class: 'solo-lector', texto: `${grupos}.` }), el('p', { class: 'arm-semana-grupos', 'aria-hidden': 'true', texto: grupos }));
        }
        const dias = [];
        for (let i = 0; i < 7; i++) {
          const d = APD.sumaDias(lunes, i);
          const finde = i >= 5;
          const marcas = [];
          if (!finde) {
            for (const g of pintadosEn(d)) {
              const otro = !delCurso(g);
              const fin = APD.ultimoDia(datos, g);
              const texto = d === g.fecha_inicio ? g.folio.replace(/^APD-/, '') : d === fin ? 'Examen' : '';
              marcas.push(el('span', { class: 'arm-marca', 'data-situacion': otro ? 'otro' : g.estado, 'data-grupo': g.folio, texto }));
            }
            if (inicio && d >= inicio && d <= finDe(inicio)) {
              const nuevo = gExistente ? gExistente.folio.replace(/^APD-/, '') : 'Nuevo grupo';
              marcas.push(el('span', { class: 'arm-marca', 'data-situacion': 'elegida', texto: d === inicio ? nuevo : d === finDe(inicio) ? 'Examen' : '' }));
            }
          }
          if (d === hoy) marcas.push(el('span', { class: 'arm-hoy', texto: 'Hoy' }));
          if (inhabiles.has(d)) marcas.push(el('span', { class: 'arm-inhabil', texto: 'Inhábil' }));
          dias.push(el('div', { class: 'arm-dia', 'data-fecha': d, 'data-fuera': mesDe(d) !== mes ? 'si' : null, 'data-finde': finde ? 'si' : null, 'data-hoy': d === hoy ? 'si' : null }, [
            el('span', { class: 'arm-dia-num', texto: String(Number(d.slice(8))) }), ...marcas]));
        }
        items.push(separa(el('li', { class: 'arm-semana', 'data-lunes': lunes, 'data-libre': info.motivo ? 'no' : 'si', 'data-elegida': elegida ? 'si' : null }, [
          el('div', { class: 'arm-semana-cabeza' }, cabeza),
          el('div', { class: 'arm-semana-dias', 'aria-hidden': 'true' }, dias)
        ])));
      }
      $('[data-semanas]').replaceChildren(...items);
      // En el primer mes y en el último el botón queda inactivo con aria-disabled, no con disabled: conserva el foco
      // (auditoría 2026-10-20, RI-02)
      for (const [b, si] of [[$('[data-mes="-1"]'), mes <= mesMin], [$('[data-mes="1"]'), mes >= mesMax]]) {
        if (si) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
      }
    }
    function pintaElegida() {
      // Al agregar personas no se elige semana
      if (corto === 'personas') return;
      // Las primeras que se pueden y, si se eligió otra en el calendario, también ésa
      const otra = inicio && !primeras.some((d) => P.lunesDe(d) === P.lunesDe(inicio)) ? [inicio] : [];
      $('[data-primeras]').replaceChildren(...[...primeras, ...otra].map((d) => {
        const elegida = Boolean(inicio) && P.lunesDe(inicio) === P.lunesDe(d);
        const dia = elegida ? inicio : d;
        return el('button', { type: 'button', class: 'gr-semana', 'data-lunes': P.lunesDe(d), 'data-fecha': d, 'aria-pressed': String(elegida) }, [
          el('span', { class: 'gr-semana-nombre' }, [APD.icono('palomita', 'icono icono-sm gr-semana-marca'), document.createTextNode(nombreDeLaSemana(P.lunesDe(d)))]),
          el('span', { class: 'gr-semana-plazo', texto: ` Se confirma a más tardar el ${fechaLarga(APD.sumaDias(dia, -anticipacion))}` })]);
      }));
      const final = APD.diaFinal(cc).toLowerCase();
      $('[data-elegida-horario]').textContent = !inicio ? (primeras.length ? 'Elija una semana.' : 'No hay semanas libres en los próximos meses.')
        : dur > 1 ? `${APD.semanaLarga(inicio, finDe(inicio), { mayuscula: true })}. El viernes, ${final} (${APD.lugarExamen(datos)}).`
          : `El ${fechaLarga(inicio)}, con el examen ese mismo día (${APD.lugarExamen(datos)}).`;
      fi.value = inicio ? V().dmaDeIso(inicio) : '';
      pintaLibres();
      // El motivo se pide cuando ya se eligió otra semana (revelado progresivo)
      $('[data-campo="motivo"]').hidden = !(pideMotivo && inicio && inicio !== gExistente.fecha_inicio);
      // El curso de un día: el día dentro de la semana elegida (de lunes a viernes; el que no se puede dice por qué)
      const caja = $('[data-dias-curso]');
      caja.hidden = !(inicio && dur === 1);
      if (!caja.hidden) {
        const lunes = P.lunesDe(inicio);
        const botones = [0, 1, 2, 3, 4].map((i) => {
          const d = APD.sumaDias(lunes, i);
          const r = d <= hoy ? { texto: 'ya pasó' } : razon(d);
          return el('button', { type: 'button', class: 'arm-dia-curso', 'data-fecha': d, 'aria-pressed': String(d === inicio), 'aria-disabled': r ? 'true' : null,
            'aria-label': `${mayus(fechaLarga(d))}${r ? `: no se puede, ${r.texto}` : d === inicio ? ': día elegido' : ''}` }, [
            el('span', { class: 'arm-dia-curso-nombre', 'aria-hidden': 'true', texto: `${['Lun', 'Mar', 'Mié', 'Jue', 'Vie'][i]} ${Number(d.slice(8))}` })]);
        });
        caja.replaceChildren(el('p', { class: 'arm-dias-titulo', id: 'arm-dias-titulo', texto: '¿Qué día?' }), el('div', { class: 'arm-dias-lista', role: 'group', 'aria-labelledby': 'arm-dias-titulo' }, botones));
      }
    }
    /* Quién puede dar el curso esa semana: a quien asigna le sirve antes de mover el grupo */
    function pintaLibres() {
      const caja = $('[data-libres]');
      caja.hidden = !(asigna && corto === 'semana' && inicio);
      if (caja.hidden) return;
      const libres = P.INSTRUCTORES.filter((i) => !P.ocupado(datos, i.usuario, inicio, finDe(inicio), excepto).length);
      const asignada = gExistente.instructor;
      caja.textContent = `${libres.length ? `${libres.length === 1 ? 'Puede' : 'Pueden'} darlo esas fechas: ${y(libres.map((i) => i.nombre))}.` : 'Ninguna persona instructora está libre esas fechas.'}${
        asignada && !libres.some((i) => i.usuario === asignada) ? ` ${P.nombreInstructor(asignada)}, la asignada ahora, tiene otro curso.` : ''}`;
    }
    function eligeSemana(d, porPersona) {
      const r = d <= hoy ? { texto: 'ya pasó' } : razon(d);
      if (r) { diga(`El ${fechaLarga(d)} no se puede: ${r.texto}.`); return false; }
      inicio = d;
      if (porPersona) sinGuardar = true;
      if (corto !== 'semana') pintaEncimadas();
      if (mesDe(P.lunesDe(d)) !== mes && mesDe(d) !== mes) mes = mesDe(d);
      $('[data-campo="fecha_inicio"] .err')?.remove();
      fi.removeAttribute('aria-invalid');
      pintaTodo();
      recuerda();
      // Lo elegido ya se ve marcado: sólo se anuncia, no se repite en pantalla (decisión de Liber del 14/12/2026)
      const dicho = dur > 1 ? `Elegida la semana ${minus(nombreSemana(d))}: del ${fechaLarga(d)} al ${fechaLarga(finDe(d))}.` : `Elegido el ${fechaLarga(d)}, con su examen.`;
      estadoCal.textContent = dicho;
      estadoCal.hidden = true;
      FormKit.anuncia(dicho);
      return true;
    }
    $('[data-primeras]').addEventListener('click', (e) => {
      const b = e.target.closest('.gr-semana');
      if (!b) return;
      const { lunes } = b.dataset;
      eligeSemana(inicio && P.lunesDe(inicio) === lunes ? inicio : b.dataset.fecha, e.isTrusted);
      $(`.gr-semana[data-lunes="${lunes}"]`)?.focus();
    });
    $('[data-semanas]').addEventListener('click', (e) => {
      const b = e.target.closest('.arm-semana-elegir');
      if (!b) return;
      const lunes = b.dataset.lunes;
      // En el de un día, el día de la semana que ya estaba elegido se conserva si se vuelve a tocar la semana
      eligeSemana(inicio && P.lunesDe(inicio) === lunes ? inicio : diaElegible(lunes), e.isTrusted);
      const otro = $(`.arm-semana-elegir[data-lunes="${lunes}"]`);
      if (otro) otro.focus();
    });
    $('[data-dias-curso]').addEventListener('click', (e) => {
      const b = e.target.closest('.arm-dia-curso');
      if (!b) return;
      if (eligeSemana(b.dataset.fecha, e.isTrusted)) { const otro = $(`.arm-dia-curso[data-fecha="${b.dataset.fecha}"]`); if (otro) otro.focus(); }
    });
    for (const b of $$('[data-mes]')) {
      b.addEventListener('click', () => {
        if (b.getAttribute('aria-disabled') === 'true') return;
        mes = mesMas(mes, Number(b.dataset.mes));
        pintaCalendario();
        recuerda();
        FormKit.anuncia($('[data-mes-nombre]').textContent);
      });
    }

    /* ----- Las personas ----- */
    let filas = [];
    let propuestas = new Set();
    let reflejan = [];
    let conTexto = false;
    const CLAVE_ELEGIDAS = 'apd.grupos.armar';
    // Las elegidas se conservan en esta pestaña al recargar o al volver con «Atrás» aunque el navegador vuelva a cargar
    // la página (auditoría 2026-10-20, C4-04); al llegar de nuevo se empieza con la propuesta
    let guardadas = null;
    try {
      if (['reload', 'back_forward'].includes((performance.getEntriesByType('navigation')[0] || {}).type)) guardadas = JSON.parse(sessionStorage.getItem(CLAVE_ELEGIDAS) || 'null');
      else sessionStorage.removeItem(CLAVE_ELEGIDAS);
    } catch (e) { /* sin almacenamiento: sólo en memoria */ }
    // Cada grupo o curso (y cada institución) guarda las suyas
    const claveElegidas = [gExistente ? gExistente.folio : clave, propio ? propio.org : ''].join('|');
    const recordadas = guardadas && guardadas.de === claveElegidas && Array.isArray(guardadas.folios) ? new Set(guardadas.folios) : null;
    const guardaElegidas = () => {
      try { sessionStorage.setItem(CLAVE_ELEGIDAS, JSON.stringify({ de: claveElegidas, folios: elegidas().map((x) => x.s.folio) })); } catch (e) { /* sin almacenamiento */ }
    };
    const pedidas = (params.get('personas') || '').split(',').map((f) => f.trim()).filter(Boolean);
    const propia = propio ? propio.org : gExistente && gExistente.integracion === 'especifico' ? gExistente.organizacion_id : null;
    const esperaDe = () => P.enEspera(datos, ...curso()).filter((x) => !propia || x.s.organizacion_id === propia);
    const elegidas = () => filas.filter((f) => f.k.checked).map((f) => f.x);
    const total = () => (xG ? xG.n : 0) + elegidas().length;
    const SI_NO_INCLUYE = 'Si no quiere incluir a alguien en este grupo, quite su palomita.';
    /* Lo que dice «Agregar personas» arriba de la lista: van marcadas todas las que caben, como al armar un grupo (reporte
       de Liber del 22/12/2026: sólo salía marcada una, la que hacía falta para el mínimo, y no se entendía por qué) */
    function textoAgregar(enEspera, van, encimadas) {
      const lugares = xG.lugar;
      const renov = curso()[1] === 'renovacion';
      const quite = SI_NO_INCLUYE;
      if (encimadas) {
        const caben = van === 0 ? 'Marque a quien quiera agregar.' : van === 1 ? 'Ya está marcada 1.' : `Ya están marcadas ${van}.`;
        return `${enEspera === 1 ? 'Espera 1 persona' : `Esperan ${enEspera} personas`} y ${encimadas === 1 ? 'una ya tiene' : `${encimadas} ya tienen`} otro curso esas fechas. ${encimadas === enEspera ? 'No hay a quién agregar.' : lugares < enEspera - encimadas ? `${lugares === 1 ? 'Cabe 1' : `Caben ${lugares}`}. ${caben}` : caben}`;
      }
      if (pedidas.length) return `Ya ${van === 1 ? 'está marcada la persona que eligió' : `están marcadas las ${van} personas que eligió`}. ${enEspera > van ? 'Marque a quien más quiera agregar.' : quite}`;
      if (enEspera <= lugares) return enEspera === 1 ? `Cabe la persona que espera y ya está marcada. ${quite}` : `Caben las ${enEspera} personas que esperan y ya están marcadas. ${quite}`;
      return `Esperan ${enEspera} personas y ${lugares === 1 ? 'cabe 1' : `caben ${lugares}`}. ${van
        ? `Ya ${van === 1 ? 'está marcada' : `están marcadas ${van}`}${renov ? ', primero las que ya vencieron' : van === 1 ? ', de las que más esperan' : ', las que más esperan'}. Quite o agregue a quien haga falta.`
        : 'Marque a quien quiera agregar.'}`;
    }
    /* Quien ya tiene otro curso en esas fechas no se propone ni se puede marcar, y se dice cuál (auditoría 2026-12-29, C7-06; la base:
       persona_en_otro_curso). Cambia con la semana elegida */
    const encimado = (x) => { const d = gExistente && corto === 'personas' ? gExistente.fecha_inicio : inicio; return d ? APD.cursoEncimado(datos, x.s.solicitante_id, d, finDe(d), excepto) : null; };
    function textoVan(total, van, encimadas) {
      if (encimadas) return `${van === 1 ? 'Va 1' : `Van ${van}`} de las ${total} que esperan; ${encimadas === 1 ? 'una ya tiene' : `${encimadas} ya tienen`} otro curso esas fechas. ${SI_NO_INCLUYE}`;
      if (van === total) return `${van === 1 ? 'Va la persona que espera' : `Van las ${van} personas que esperan`}. ${SI_NO_INCLUYE}`;
      // En renovación, primero las que ya vencieron (decisión 11 b, auditoría 2026-10-20, C1-03)
      return `Van ${van} de las ${total} que esperan${curso()[1] === 'renovacion' ? ', primero las que ya vencieron' : ', las que más esperan'}. Quite o agregue a quien haga falta.`;
    }
    const textoPropuesta = (...a) => (xG ? textoAgregar(...a) : textoVan(...a));
    function pintaEncimadas() {
      let cambio = false;
      for (const f of filas) {
        const otro = encimado(f.x);
        if (Boolean(otro) !== f.k.disabled) cambio = true;
        if (otro && f.k.checked) { f.k.checked = false; f.quitada = true; }
        if (!otro && f.quitada) { f.k.checked = true; f.quitada = false; }
        f.k.disabled = Boolean(otro);
        f.otro.hidden = !otro;
        f.otro.replaceChildren(...(otro ? [estado(`Ya tiene curso esas fechas: grupo ${otro.folio}`, 'pend')] : []));
      }
      if (!cambio) return;
      for (const r of reflejan) r();
      const no = filas.filter((f) => f.k.disabled);
      if (conTexto) $('[data-propuesta]').textContent = textoPropuesta(filas.length, [...propuestas].filter((x) => !no.some((f) => f.x.s.folio === x)).length, no.length);
    }
    function construyePersonas() {
      filas = [];
      reflejan = [];
      const espera = esperaDe();
      const libres = espera.filter((x) => !encimado(x));
      const renov = curso()[1] === 'renovacion';
      const deUrl = espera.filter((x) => pedidas.includes(x.s.folio));
      const yaNo = pedidas.length - deUrl.length;
      const propuesta = pedidas.length ? deUrl.filter((x) => libres.includes(x))
        : xG ? P.lasQueMasEsperan(libres, Math.max(0, xG.lugar), propia ? () => true : null)
          : enEsperaTramite
            // La persona del trámite va siempre entre las propuestas, y con ella las que más esperan hasta el cupo
            ? [enEsperaTramite, ...P.lasQueMasEsperan(libres.filter((x) => x.s.folio !== enEsperaTramite.s.folio), cc.cupo_maximo - 1)]
            : P.lasQueMasEsperan(libres, cc.cupo_maximo, propia ? () => true : null);
      propuestas = new Set(propuesta.map((x) => x.s.folio));
      const marcadas = recordadas || propuestas;
      // A quién se deja para después, sólo si no caben todas
      $('[data-ayuda-personas]').hidden = espera.length <= cc.cupo_maximo;
      $('[data-ayuda-personas]').textContent = `Entran ${renov ? 'primero las que ya vencieron y después las que vencen antes' : 'las que más esperan'}, con las de una misma institución de gobierno juntas; el resto sigue en espera.`;
      // Si alguna de las que llegaron en la dirección ya no espera (ya tiene grupo), se dice y no se propone a nadie más
      // (auditoría «intentar romperlo», F3 M5)
      $('[data-propuesta]').textContent = yaNo
        ? `${yaNo === pedidas.length ? (yaNo === 1 ? 'La persona elegida ya no está en espera: ya tiene grupo.' : `Las ${yaNo} personas elegidas ya no están en espera: ya tienen grupo.`)
          : `${yaNo} de las ${pedidas.length} personas elegidas ya no ${yaNo === 1 ? 'está' : 'están'} en espera: ya ${yaNo === 1 ? 'tiene' : 'tienen'} grupo. Quedan marcadas las demás.`} No se propone a nadie más: marque a quien quiera agregar.`
        : !espera.length ? (propia ? 'Nadie de esa organización espera en este curso.' : 'Nadie espera en este curso por ahora.')
          // «Agregar personas» con el lenguaje de agregar (pedido de Liber del 21/12/2026): cuántos lugares le quedan, si
          // caben todas y quiénes ya van marcadas
          : textoPropuesta(espera.length, propuestas.size, espera.length - libres.length);
      conTexto = !yaNo && Boolean(espera.length);
      const ya = $('[data-ya-estan]');
      ya.hidden = !xG;
      if (xG) {
        const persona = Object.fromEntries(datos.solicitante.map((p) => [p.id, p]));
        const sols = Object.fromEntries(datos.solicitud.map((s) => [s.id, s]));
        ya.replaceChildren(el('p', { class: 'prog-ya-titulo', texto: xG.n ? `Ya están en el grupo (${xG.n}):` : 'El grupo todavía no tiene personas.' }),
          xG.n ? el('ul', { class: 'prog-ya' }, xG.inscritas.map((i) => el('li', { texto: APD.nombreCompleto(persona[(sols[i.solicitud_id] || {}).solicitante_id] || {}) }))) : null);
      }
      // La fila de cada persona y el bloque de su organización, los de APD_PERSONAL (R4-08)
      const fila = (x, conOrg) => {
        const k = el('input', { class: 'casilla-input plan-casilla', type: 'checkbox', value: x.s.folio, checked: marcadas.has(x.s.folio) });
        const otro = el('span', { class: 'plan-persona-curso', 'data-otro-curso': '', hidden: '' });
        filas.push({ x, k, otro });
        // El folio, columna de la tabla compacta de escritorio (en teléfono no se ve: la fila queda como antes)
        const f = P.filaEspera(x, k, conOrg);
        f.append(el('span', { class: 'plan-persona-folio mono', texto: x.s.folio }), otro);
        return f;
      };
      const orgDe = (x) => x.organizacion || 'Independiente';
      /* «Su grupo» de cada organización (decisión 2 de la auditoría del 2026-10-19, Liber; DECISIONES, 17/10), como lo decía
         el planeador: si ya tiene un grupo propio de este curso que recibe personas, se dice cuál y cuántas le faltan; si
         no, si alcanzan para uno propio. Al armar un grupo nuevo (al completar uno, ya se sabe a cuál van). */
      const reciben = gExistente || propio ? [] : todos.filter((y) => y.recibe && y.g.integracion === 'especifico' && P.claveCurso(y.g.tipo_acreditacion, y.g.modalidad) === clave);
      const suGrupoDe = (org) => (org ? reciben.find((y) => y.g.organizacion_id === org) || null : null);
      const textoSuGrupo = (y) => {
        const f = y.g.cupo_minimo - y.n;
        return `Su grupo ${y.g.folio}: ${y.n} de ${y.g.cupo_maximo}${f > 0 ? `, le ${f === 1 ? 'falta 1' : `faltan ${f}`} para el mínimo` : `, caben ${y.lugar}`}`;
      };
      const situacionBloque = (b) => {
        if (gExistente || propio) return null;
        const suyo = suGrupoDe(b.clave);
        if (suyo) return estado(textoSuGrupo(suyo), suyo.n < suyo.g.cupo_minimo ? 'pend' : 'ok');
        const f = cc.cupo_minimo - b.xs.length;
        return f <= 0 ? estado('Alcanza para un grupo propio', 'ok')
          : el('span', { class: 'plan-bloque-grupo', texto: `${f === 1 ? 'Falta 1' : `Faltan ${f}`} para un grupo propio de ${cc.cupo_minimo}; o van a un grupo combinado` });
      };
      const items = P.bloquesEspera(espera).map((b, i) => {
        if (!b.junta) {
          // Sola de su organización, pero con su grupo: también se dice
          const una = fila(b.xs[0], true);
          const suyo = suGrupoDe(b.xs[0].s.organizacion_id);
          if (suyo) una.append(el('span', { class: 'plan-persona-org' }, [estado(textoSuGrupo(suyo), suyo.n < suyo.g.cupo_minimo ? 'pend' : 'ok')]));
          return el('li', { 'data-org': orgDe(b.xs[0]), 'data-gobierno': b.xs[0].gobierno && b.xs[0].s.organizacion_id ? '' : null }, [una]);
        }
        const propias = b.xs.map((x) => fila(x, false));
        const { bloque, refleja } = P.bloqueEspera(b, `pb-${i}`, propias, filas.filter((f) => b.xs.includes(f.x)).map((f) => f.k), situacionBloque(b), () => cambioPersonas(true));
        reflejan.push(refleja);
        refleja();
        return el('li', { 'data-org': orgDe(b.xs[0]), 'data-gobierno': '' }, [bloque]);
      });
      /* Si las que esperan caben en un grupo (hasta 25), todas a la vista, en su orden de espera (reporte de Liber del
         22/12/2026: las demás «ni se ven»). Si son más, las propuestas a la vista y las demás plegadas en «Ver a las otras N
         personas en espera» (pedido de Liber del 21/12/2026; decisión de Liber sobre C3-01, auditoría 2026-10-20: la lista de
         66 ocupaba 12.4 pantallas en teléfono). Un bloque con alguna propuesta va completo a la vista */
      const conMarca = (li) => [...li.querySelectorAll('.plan-casilla[value]')].some((k) => marcadas.has(k.value));
      const aLaVista = marcadas.size && espera.length > cc.cupo_maximo ? items.filter(conMarca) : items;
      const resto = items.filter((li) => !aLaVista.includes(li));
      const nResto = resto.reduce((n, li) => n + li.querySelectorAll('.plan-casilla[value]').length, 0);
      const plegadas = resto.length ? el('li', {}, [el('details', { class: 'plegable', 'data-mas-espera': '' }, [
        el('summary', { class: 'plegable-titulo', texto: nResto === 1 ? 'Ver a la otra persona en espera' : `Ver a las otras ${nResto} personas en espera` }),
        el('div', { class: 'plegable-cuerpo' }, [el('ul', { class: 'prog-personas', 'aria-label': `Las otras ${nResto} personas en espera` }, resto)])
      ])]) : null;
      $('[data-personas]').replaceChildren(...(items.length ? [...aLaVista, plegadas].filter(Boolean) : []));
      $('[data-error-personas]').hidden = true;
      pintaEncimadas();
    }
    function cambioPersonas(porPersona) {
      if (porPersona) sinGuardar = true;
      guardaElegidas();
      pintaCuenta(porPersona);
      pintaIntegracion();
      pintaSuGrupo();
      if (elegidas().length) $('[data-error-personas]').hidden = true;
    }
    $('[data-personas]').addEventListener('change', (e) => cambioPersonas(e.isTrusted));
    function pintaCuenta(anuncia) {
      const n = total();
      const nuevas = elegidas().length;
      // El botón dice cuántas («Armar grupo con 6 personas», «Agregar 4 personas»; 21 y 22/12/2026)
      const texto = corto === 'personas'
        ? `${n} de ${cc.cupo_maximo} lugares · ${nuevas ? `se ${nuevas === 1 ? 'agrega 1 persona' : `agregan ${nuevas} personas`}` : 'no se agrega a nadie todavía'}${n > cc.cupo_maximo ? ` · sobran ${n - cc.cupo_maximo}` : ''}`
        : `${n} de ${cc.cupo_maximo} lugares · se arma con al menos ${cc.cupo_minimo} personas${n > cc.cupo_maximo ? ` · sobran ${n - cc.cupo_maximo}` : ''}`;
      $('[data-armar]').textContent = corto === 'semana' ? 'Guardar la semana' : corto ? (nuevas ? `Agregar ${plural(nuevas, 'persona', 'personas')}` : 'Agregar al grupo')
        : nuevas ? `Armar grupo con ${plural(nuevas, 'persona', 'personas')}` : 'Armar grupo';
      $('[data-cupo-paso]').replaceChildren(P.medidorCupo(n, cc.cupo_minimo, cc.cupo_maximo, { ya: xG ? xG.n : null }));
      // Se anuncia sólo cuando quien arma el grupo marca o desmarca, no al pintar (auditoría 2026-10-20, RI-04)
      if (anuncia) FormKit.anuncia(texto);
    }
    /* Tipo de grupo: «Sólo de …» dice de cuál, si todas las elegidas son de la misma organización registrada. El grupo
       propio de una organización, sólo de una institución de gobierno: dependencias de la Ciudad, Alcaldías y dependencias
       federales (la base: grupo_propio_sin_gobierno; ajustes del equipo, 25/10/2026). */
    const orgDeElegidas = () => { const o = [...new Set(elegidas().map((x) => x.s.organizacion_id || null))]; return o.length === 1 && o[0] ? o[0] : null; };
    const deGobierno = (org) => Boolean(org) && elegidas().some((x) => x.s.organizacion_id === org && x.gobierno);
    const integracion = () => (gExistente ? gExistente.integracion : propio ? 'especifico' : (($('input[name="integracion"]:checked', form) || {}).value || 'combinado'));
    /* El tipo de grupo sólo se pregunta cuando de verdad hay dos opciones: todas las elegidas son de una misma institución de
       gobierno (revelado progresivo, 22/12/2026). Si no, es combinado; con ?de=, propio de esa institución. */
    function pintaIntegracion() {
      const org = orgDeElegidas();
      const pregunta = !gExistente && !propio && deGobierno(org);
      $('[data-campo="integracion"]').hidden = !pregunta;
      if (!pregunta) {
        const comb = $('input[name="integracion"][value="combinado"]', form);
        if (!comb.checked) { comb.checked = true; APD.avisa(comb); }
        return;
      }
      const nombre = (elegidas()[0] || {}).organizacion;
      $('[data-especifico-de]').textContent = `Solo de ${nombre}`;
      const suyo = suGrupo();
      $('[data-especifico-desc]').textContent = `Recibe únicamente a la gente de ${nombre}.${suyo ? ` Ya tiene su grupo ${suyo.g.folio}, que recibe personas.` : ''}`;
    }
    /* «Su grupo» (decisión 2 de la auditoría del 2026-10-19, Liber; auditoría de tareas, M3): si todas las elegidas son de
       una organización que ya tiene un grupo propio de este curso que recibe personas, se dice y se ofrece agregarlas ahí;
       crear otro de esa organización pide confirmación (con dos grupos, ninguno llega al mínimo) */
    const suGrupo = () => {
      const org = gExistente || propio ? null : orgDeElegidas();
      return org ? todos.find((x) => x.recibe && x.g.integracion === 'especifico' && P.claveCurso(x.g.tipo_acreditacion, x.g.modalidad) === clave && x.g.organizacion_id === org) || null : null;
    };
    const cajaSuGrupo = $('[data-su-grupo]');
    const activasEn = (d, gid) => new Set(d.inscripcion.filter((i) => i.grupo_id === gid && i.activa).map((i) => (d.solicitud.find((s) => s.id === i.solicitud_id) || {}).folio));
    function pintaSuGrupo() {
      const suyo = suGrupo();
      if (!suyo) { cajaSuGrupo.hidden = true; cajaSuGrupo.replaceChildren(); return; }
      const nombre = (elegidas()[0] || {}).organizacion;
      const falta = suyo.g.cupo_minimo - suyo.n;
      // Sale al marcar a la persona: no se le quita la lista de enfrente
      cajaSuGrupo.hidden = false;
      cajaSuGrupo.replaceChildren();
      APD.avisoQuieto(cajaSuGrupo, { titulo: `${nombre} ya tiene su grupo`,
        texto: `El grupo ${suyo.g.folio} tiene ${suyo.n} de ${suyo.g.cupo_maximo}${falta > 0 ? `, le ${falta === 1 ? 'falta 1' : `faltan ${falta}`} para el mínimo` : ''} y recibe personas. Conviene agregarlas ahí: con dos grupos de la misma organización, ninguno llega al mínimo.` });
      const b = el('button', { type: 'button', class: 'btn btn-secundario', texto: `Agregarlas a ${suyo.g.folio}` });
      b.addEventListener('click', () => agregaASuGrupo(suyo, b));
      $('.aviso-texto', cajaSuGrupo).append(el('p', {}, [b]));
    }
    /* Agregar a un grupo como lo haría la API (F3 M1 y B10): se guarda, se vuelve a leer y se cuenta a quién inscribió de
       verdad la base; si no entró nadie, no queda nada guardado y se dice por qué. Resuelve con { n, no }. Lo usa «Agregarlas a su grupo». */
    function agrega(g, folios) {
      let entraron = [];
      return P.guardaGrupoComprobado({
        eventos: () => ({ tipo: 'agregar', grupo_id: g.id, folios, perfil, por: P.REVISORA.usuario }),
        comprueba(d2, d1) {
          const antes = activasEn(d1, g.id);
          const ahora = activasEn(d2, g.id);
          entraron = folios.filter((f) => ahora.has(f) && !antes.has(f));
          return entraron.length ? null : `No se agregó a nadie: ${porQueNoEntraron(d2, d2.grupo.find((z) => z.id === g.id) || g, folios)}`;
        }
      }).then(() => ({ n: entraron.length, no: folios.filter((f) => !entraron.includes(f)) }));
    }
    function agregaASuGrupo(suyo, boton) {
      const folios = elegidas().map((x) => x.s.folio);
      if (folios.length > suyo.lugar) {
        APD.pintaAviso(cajaSuGrupo, 'error', 'Eligió más personas de las que caben', `«${suyo.calculado}» tiene lugar para ${plural(suyo.lugar, 'persona', 'personas')}; eligió ${folios.length}.`, true);
        return;
      }
      const libera = APD.ocupa(boton);
      if (!libera) return;
      agrega(suyo.g, folios).then(({ n, no }) => {
        sinGuardar = false;
        location.href = P.conHecho(`${ficha(suyo.g.folio)}&hecho=agregadas&n=${n}${no.length ? `&no=${no.map(encodeURIComponent).join(',')}` : ''}`);
      }).catch((e) => {
        libera();
        APD.pintaAviso(cajaSuGrupo, 'error', `No se agregó a nadie a «${suyo.calculado}»`, e && e.motivo ? `${mayus(e.motivo.replace(/^No se agregó a nadie: /, ''))}. Vuelva a cargar la página para ver la espera de ahora.` : 'No se pudo guardar; intente de nuevo.', true);
      });
    }

    function pintaTodo() {
      pintaCalendario();
      pintaElegida();
      pintaCuenta(false);
      pintaIntegracion();
      pintaSuGrupo();
    }

    /* ----- La dirección: ?curso= (o ?tramite=, ?grupo=) con la semana y el mes: recargar conserva lo elegido ----- */
    function recuerda() {
      const q = new URLSearchParams(location.search);
      if (inicio) q.set('semana', inicio);
      q.set('mes', mes);
      history.replaceState(history.state, '', `${location.pathname}?${q.toString()}`);
    }

    /* ----- Guardar ----- */
    window.addEventListener('beforeunload', (e) => { if (sinGuardar) { e.preventDefault(); e.returnValue = ''; } });
    // Lo que falta, dicho junto a lo que falta: la semana arriba, las personas en su lista. true si algo impide guardar
    function impide() {
      const cajaP = $('[data-error-personas]');
      cajaP.hidden = true;
      if (corto !== 'personas') {
        const r = inicio && razon(inicio);
        if (!inicio || r) {
          estadoCal.tabIndex = -1;
          diga(r ? `Esa semana ya no se puede: ${r.texto}. Elija otra.` : 'Elija una semana.');
          estadoCal.focus();
          return true;
        }
      }
      if (pideMotivo && inicio === gExistente.fecha_inicio) {
        estadoCal.tabIndex = -1;
        diga('Es la semana que ya tiene el grupo: elija otra.');
        estadoCal.focus();
        return true;
      }
      if (corto === 'semana') return false;
      const n = total();
      const nuevas = elegidas().length;
      const pide = (t, texto) => { APD.pintaAviso(cajaP, 'error', t, texto, true); return true; };
      if (gExistente && !nuevas) return pide('Elija a quién agregar', 'Marque la casilla junto al nombre de cada persona que quiere agregar al grupo.');
      if (n > cc.cupo_maximo) return pide('Eligió más personas de las que caben', `Un grupo recibe hasta ${cc.cupo_maximo}; ${xG ? `ya tiene ${xG.n} y ` : ''}eligió ${nuevas}. Quite ${plural(n - cc.cupo_maximo, 'persona', 'personas')}.`);
      // Un grupo nace con el mínimo (la base: grupo_incompleto; decisión de Liber del 22/12/2026)
      if (!gExistente && n < cc.cupo_minimo) return pide(`Un grupo se arma con ${cc.cupo_minimo} personas o más`, `Eligió ${nuevas}: marque ${plural(cc.cupo_minimo - n, 'persona más', 'personas más')}.`);
      return false;
    }
    const boton = $('[data-armar]');
    if (pideMotivo) $('[data-campo="motivo"]').setAttribute('data-requerido', '');
    FormKit.iniciar(form, {
      enviar() {
        if (impide()) return Promise.resolve({ rechazado: true });
        // Un segundo grupo de una institución que ya tiene el suyo: se pregunta antes (decisión 2, 2026-10-19)
        const suyo = !gExistente && integracion() === 'especifico' ? suGrupo() : null;
        const sigue = !suyo ? Promise.resolve(true) : FormKit.confirma(boton, {
          titulo: `¿Crear otro grupo de ${(elegidas()[0] || {}).organizacion}?`,
          consecuencias: [`Ya tiene el grupo ${suyo.g.folio}, con ${suyo.n} de ${suyo.g.cupo_maximo}, que recibe personas.`,
            `Para agregarlas a ese grupo, elija «No» y use «Agregarlas a ${suyo.g.folio}».`],
          si: 'Sí, crear otro grupo', no: 'No' });
        return sigue.then((si) => (si ? guarda() : { rechazado: true }));
      },
      alEnviar(r) { if (r && r.rechazado) return; termina(r); },
      alFallar(err) { if (APD.muestraRechazo(err, form)) return; const a = $('[data-estado-envio] .aviso-texto', form); if (err && err.mensaje && a) a.textContent = err.mensaje; }
    });

    /* Los eventos de siempre, en orden (la base hace lo mismo en una transacción), como lo haría la API (auditoría «intentar
       romperlo», F3 A1): el folio de un grupo nuevo se calcula al guardar, con lo guardado más reciente, y la creación
       lleva un id propio; después se lee lo que quedó. */
    function guarda() {
      const folios = corto === 'semana' ? [] : elegidas().map((x) => x.s.folio);
      const por = P.REVISORA.usuario;
      const tipoGrupo = integracion();
      // La hora de entrada es la del curso (parámetro curso_hora_entrada; decisión de Liber del 24/10/2026)
      const hora = String(horaEntrada).slice(0, 5);
      let id = gExistente ? gExistente.id : null;
      return P.guardaGrupoComprobado({
        antes: (d1) => {
          // La semana se vuelve a revisar con lo guardado más reciente (auditoría 2026-12-12, C4-01): otra pestaña pudo
          // ocuparla mientras se elegían las personas
          const r = corto !== 'personas' ? P.razonNoInicio(d1, ...curso(), inicio, id || undefined) : null;
          if (r) return `esa semana ya no se puede: ${r.texto}`;
          if (gExistente) {
            // Sigue como estaba (otra pestaña pudo confirmarlo o cancelarlo)
            const g1 = d1.grupo.find((x) => x.id === id);
            return !g1 ? 'el grupo ya no existe' : g1.estado !== gExistente.estado ? `el grupo ya está «${P.grupo(d1, g1).situacion.texto}»` : null;
          }
          // Otra pestaña pudo abrir un combinado del curso mientras tanto (la base: combinado_con_lugares; 17/12/2026)
          const ab = tipoGrupo === 'combinado' ? P.esperaDeCurso(d1, ...curso()).abierto : null;
          return ab ? `ya hay un grupo combinado de este curso con lugares, ${ab.g.folio}: agregue ahí a las personas` : null;
        },
        eventos: (d1) => {
          if (corto === 'semana') return [{ tipo: 'proponer', grupo_id: id, fecha_inicio: inicio, hora_entrada: hora, por: arma ? por : P.quienEs(perfil).usuario, perfil, motivo: pideMotivo ? $('#motivo-semana').value.trim() : null }];
          if (gExistente) return [{ tipo: 'agregar', grupo_id: id, folios, perfil, por }];
          const folio = P.siguienteFolioGrupo(d1);
          id = `prueba-grupo:${folio}:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
          return [{ tipo: 'crear', grupo_id: id, folio, tipo_acreditacion: curso()[0], modalidad: curso()[1], integracion: tipoGrupo,
            organizacion_id: tipoGrupo === 'especifico' ? orgDeElegidas() : null, folios, fecha_inicio: inicio, hora_entrada: hora, perfil, por }];
        },
        comprueba: (d2, d1) => {
          const g = d2.grupo.find((x) => x.id === id);
          if (!g) {
            // Otra pestaña les dio grupo a algunas mientras tanto y ya no alcanza el mínimo, o tomó el mismo folio
            const fuera = folios.filter((f) => !P.enEspera(d1, ...curso()).some((x) => x.s.folio === f));
            return fuera.length ? `ya no alcanzan las ${cc.cupo_minimo} personas: ${porQueNoEntraron(d1, { id: null, cupo_maximo: cc.cupo_maximo }, fuera)}` : 'otra pestaña creó un grupo con el mismo folio al mismo tiempo';
          }
          if (corto === 'semana') return g.fecha_inicio === inicio ? null : 'la semana no se guardó';
          if (!gExistente) return null;
          // Si no entró nadie de las elegidas, no se guarda nada y se dice quién y por qué (F3 M1)
          const antes = activasEn(d1, id);
          return folios.some((f) => activasEn(d2, id).has(f) && !antes.has(f)) ? null : `No se agregó a nadie: ${porQueNoEntraron(d2, g, folios)}`;
        }
      }).then(({ datos: d2, antes: d1 }) => {
        // Las elegidas que de verdad entraron (otra pestaña pudo darles grupo en ese momento): el aviso lo dice
        const previas = activasEn(d1, id);
        const dentro = activasEn(d2, id);
        return { g: d2.grupo.find((x) => x.id === id), entraron: folios.filter((f) => dentro.has(f) && !previas.has(f)), fuera: folios.filter((f) => !dentro.has(f)) };
      }, (e) => Promise.reject(e && e.motivo ? APD.rechazo(gExistente ? 'No se guardó el grupo' : 'No se armó el grupo',
        `${mayus(e.motivo)}. No se guardó nada; lo que eligió sigue aquí.`,
        { href: location.pathname.split('/').pop() + location.search, texto: 'Volver a cargar «Grupos»' }, 'conflicto') : e));
    }
    // Al terminar, la ficha del grupo: ahí se ve en qué va y qué sigue. Recargar o volver con «Atrás» no repite lo guardado.
    function termina({ g, entraron, fuera }) {
      sinGuardar = false;
      try { sessionStorage.removeItem(CLAVE_ELEGIDAS); } catch (e) { /* sin almacenamiento */ }
      const hecho = !gExistente ? 'creado' : corto === 'semana' ? 'semana' : 'agregadas';
      location.replace(P.conHecho(`${ficha(g.folio)}&hecho=${hecho}&n=${entraron.length}${fuera.length ? `&no=${fuera.map(encodeURIComponent).join(',')}` : ''}`));
    }

    construyePersonas();
    // Elegir otra semana es abrir el calendario cuando ninguna de las primeras sirve
    if (!primeras.length) $('[data-otra-semana]').open = true;
    $('[data-despues]').textContent = corto === 'personas' ? (confirmadoYa ? 'El grupo ya está confirmado: las personas que agregue ven en «Mis trámites» la fecha, la hora y el lugar.' : '')
      : !arma ? 'Después, confirme el grupo en su ficha.' : `Después, Capacitación ${gExistente && gExistente.instructor ? 'lo confirma' : 'asigna a la persona instructora y lo confirma'}.`;
    $('[data-despues]').hidden = !$('[data-despues]').textContent;
    pintaTodo();
    if (avisoSemana) diga(avisoSemana);

    /* ----- El tablero: dos tablas, con nueva y renovación juntas bajo su acreditación (decisión de Liber del 22/12/2026) ----- */
    function pintaTablero() {
      if (arma) pintaEspera();
      $('[data-espera]').hidden = !arma;
      const porFecha = (a, b) => String(a.g.fecha_inicio || '').localeCompare(String(b.g.fecha_inicio || '')) || a.g.folio.localeCompare(b.g.folio);
      const activos = todos.filter((x) => ACTIVOS.includes(x.g.estado)).sort(porFecha);
      // Lo que le toca a este perfil, primero (22/12/2026)
      const mios = activos.filter((x) => P.leTocaGrupo(datos, x, perfil));
      const demas = activos.filter((x) => !mios.includes(x));
      $('[data-le-toca]').hidden = !mios.length;
      $('[data-titulo-le-toca]').textContent = `Le toca a usted (${mios.length})`;
      pintaGrupos($('[data-grupos-mios]'), mios, false);
      $('[data-titulo-grupos]').textContent = mios.length ? 'Los demás grupos ya armados' : 'Grupos ya armados';
      $('[data-bajada-grupos]').hidden = !demas.length;
      // Con grupos arriba, en «Le toca a usted», aquí no se dice que una acreditación no tiene ninguno
      pintaGrupos($('[data-grupos]'), demas, !mios.length);
      $('[data-grupos]').parentElement.hidden = !demas.length;
      $('[data-sin-grupos]').hidden = demas.length > 0;
      $('[data-sin-grupos]').textContent = mios.length ? 'No hay otros grupos abiertos.' : 'No hay grupos abiertos.';
    }
    function modalidad(m) { return m === 'renovacion' ? 'Renovación' : 'Nueva'; }
    // Las fechas en corto, como en la maqueta que aprobó Liber; con el día de la semana, en la ficha
    function fechasDe(g) { return g.fecha_inicio ? mayus(APD.rangoFechas(g.fecha_inicio, APD.ultimoDia(datos, g), hoy.slice(0, 4))) : 'Sin semana'; }
    /* Una parte de la tabla por acreditación: su encabezado con cuántas personas o grupos, y sus renglones */
    function pintaTabla(tabla, partes) {
      const columnas = $$('thead th', tabla).length;
      $$('tbody', tabla).forEach((b) => b.remove());
      tabla.append(...partes.map((p) => el('tbody', { 'data-acreditacion': p.tipo }, [
        el('tr', { class: 'gr-acreditacion' }, [el('th', { scope: 'rowgroup', colspan: String(columnas) }, [APD.TIPOS[p.tipo], ' ', el('span', { class: 'gr-dato', texto: p.cuantos })])]),
        ...p.filas])));
      tabla.parentElement.dispatchEvent(new CustomEvent('formkit:tabla'));
    }
    function pintaGrupos(tabla, lista, conVacias) {
      pintaTabla(tabla, Object.keys(APD.TIPOS).map((tipo) => ({ tipo, suyos: lista.filter((x) => x.g.tipo_acreditacion === tipo) })).filter((p) => conVacias || p.suyos.length)
        .map((p) => ({ tipo: p.tipo, cuantos: p.suyos.length ? plural(p.suyos.length, 'grupo', 'grupos') : 'ningún grupo abierto', filas: p.suyos.map(filaGrupo) })));
    }
    /* Un renglón por curso con lo único que se puede hacer con quienes esperan (P.esperaDeCurso) */
    function pintaEspera() {
      const alerta = APD.parametro(datos, 'dias_alerta_espera') || 15;
      const cursos = P.CURSOS.map(([t, m]) => P.esperaDeCurso(datos, t, m));
      const minimos = [...new Set(cursos.map((x) => x.c.cupo_minimo))];
      $('[data-bajada-espera]').textContent = `Ya pueden tomar el curso. ${minimos.length === 1 ? `Un grupo se arma con ${minimos[0]} personas o más del mismo curso.` : 'Un grupo se arma con el mínimo de personas de su curso.'}`;
      const fila = (x) => {
        const nombre = APD.cursoLargo(x.tipo, x.modalidad);
        const n = x.lista.length;
        const larga = n ? Math.max(...x.lista.map((z) => z.dias)) : 0;
        const vencidas = x.lista.filter((z) => z.vencida).length;
        const g = x.accion === 'agregar' ? x.abierto.g : null;
        const situacion = !n ? 'Nadie espera por ahora'
          : g ? [n <= x.abierto.lugar ? `Cabe${n === 1 ? '' : 'n'} en el grupo ` : `Caben ${x.abierto.lugar} en el grupo `, el('span', { class: 'mono', texto: g.folio })]
            : x.accion === 'armar' ? 'Ya se puede armar un grupo' : `${x.falta === 1 ? 'Falta 1 persona' : `Faltan ${x.falta} personas`} para armar un grupo`;
        const accion = x.accion === 'armar' ? el('a', { class: 'btn btn-primario', href: conP(`grupos.html?curso=${P.claveCurso(x.tipo, x.modalidad)}`), 'aria-label': `Armar grupo: ${nombre}`, texto: 'Armar grupo' })
          : g ? el('a', { class: 'btn btn-secundario', href: conP(`grupos.html?grupo=${encodeURIComponent(g.folio)}&paso=3`), 'aria-label': `Agregar al grupo: ${nombre}, ${g.folio}`, texto: 'Agregar al grupo' }) : null;
        // La gente de una institución de gobierno: a su grupo, o a uno propio si alcanza
        const propios = x.propios.map((p) => el('p', { class: 'gr-propio' }, [p.grupo
          ? el('a', { href: conP(`grupos.html?grupo=${encodeURIComponent(p.grupo.g.folio)}&paso=3`) }, [el('span', {}, [`Agregar a ${plural(p.n, 'persona', 'personas')} de ${p.nombre} a su grupo `, el('span', { class: 'sin-corte', texto: p.grupo.g.folio })])])
          : el('a', { href: conP(`grupos.html?curso=${P.claveCurso(x.tipo, x.modalidad)}&de=${encodeURIComponent(p.org)}`), texto: `Armar un grupo solo de ${p.nombre} (${p.n} personas)` })]));
        return separa(el('tr', { class: 'gr-fila', 'data-curso': P.claveCurso(x.tipo, x.modalidad), 'data-accion-curso': x.accion || 'ninguna' }, [
          el('td', { class: 'gr-nombre', texto: modalidad(x.modalidad) }),
          el('td', {}, [el('span', { class: 'gr-numero', texto: String(n) })]),
          el('td', {}, n ? [el('p', { class: larga >= alerta ? 'gr-alerta' : null, texto: plural(larga, 'día', 'días') }), vencidas ? el('p', { class: 'gr-dato', texto: plural(vencidas, 'ya vencida', 'ya vencidas') }) : null] : []),
          el('td', {}, [el('p', { class: x.accion ? 'gr-nombre' : null }, [].concat(situacion)),
            g ? el('p', { class: 'gr-dato', texto: `${fechasDe(g)} · ${x.abierto.n} de ${g.cupo_maximo} personas` }) : null, ...propios]),
          el('td', { class: 'gr-accion' }, accion ? [accion] : [])
        ]));
      };
      pintaTabla($('[data-cursos]'), Object.keys(APD.TIPOS).map((tipo) => {
        const suyos = cursos.filter((x) => x.tipo === tipo);
        const n = suyos.reduce((t, x) => t + x.lista.length, 0);
        return { tipo, cuantos: n ? plural(n, 'persona', 'personas') : 'nadie espera', filas: suyos.map(fila) };
      }));
      const esperanFactura = cursos.filter((x) => x.sinFactura).map((x) => `${plural(x.sinFactura, 'persona', 'personas')} de ${APD.cursoLargo(x.tipo, x.modalidad)}`);
      $('[data-sin-factura]').hidden = !esperanFactura.length;
      $('[data-sin-factura]').textContent = `Además, ${y(esperanFactura)} todavía no ${cursos.reduce((s, x) => s + x.sinFactura, 0) === 1 ? 'entra' : 'entran'}: falta su factura.`;
    }
    /* Un grupo, una vez: cuál es, cuándo, con cuántas personas, en qué va, y la acción de este perfil o quién sigue, con su plazo */
    function filaGrupo(x) {
      const { g } = x;
      const s = P.siguePara(datos, x);
      const nombre = `${x.calculado} · ${g.folio}`;
      const hayQuien = arma && s.clave === 'personas' && P.esperaDeCurso(datos, g.tipo_acreditacion, g.modalidad).lista.some((z) => g.integracion !== 'especifico' || z.s.organizacion_id === g.organizacion_id);
      let plazo = '';
      let quien;
      if (s.clave === 'semana') plazo = g.fecha_inicio ? (s.razon.clave === 'anticipacion' ? `Se podía confirmar hasta el ${fechaLarga(s.limite)}` : `Su semana ya no se puede: ${s.razon.texto}`) : 'No tiene semana';
      else if (s.limite) plazo = `${s.faltan && !hayQuien ? `${s.faltan === 1 ? 'Falta 1 persona' : `Faltan ${s.faltan} personas`} · a` : 'A'} más tardar el ${fechaLarga(s.limite)}`;
      else if (g.estado === 'confirmado') plazo = x.recibe ? `Recibe personas hasta el ${fechaLarga(APD.sumaDias(g.fecha_inicio, -1))}` : 'Lleno';
      else if (s.pendientes) plazo = `De ${plural(s.pendientes, 'persona', 'personas')}; con ellos se cierra solo`;
      if (g.estado === 'confirmado') quien = `Empieza el ${fechaLarga(g.fecha_inicio)}`;
      else if (s.quien === 'instructor') quien = `${s.pendientes ? 'Los captura' : 'Lo lleva'} ${g.instructor ? P.nombreInstructor(g.instructor) : 'la persona instructora'}`;
      else if (s.clave === 'personas') quien = hayQuien ? `Agregar ${plural(s.faltan, 'persona', 'personas')} o más, arriba en su curso` : arma ? 'Nadie más espera por ahora' : 'Lo completa Atención de trámites';
      else quien = s.quien === 'arma' ? 'Lo hace Atención de trámites' : 'Lo confirma Capacitación';
      const destino = s.clave === 'semana' ? conP(`grupos.html?grupo=${encodeURIComponent(g.folio)}&paso=2`) : `${ficha(g.folio)}#t-confirmar`;
      const leToca = P.leTocaGrupo(datos, x, perfil);
      return separa(el('tr', { class: 'gr-fila', 'data-grupo': g.folio, 'data-situacion': g.estado }, [
        el('td', {}, [el('p', { class: 'gr-nombre' }, [el('a', { class: 'mono', href: ficha(g.folio), 'aria-label': `${g.folio}: ver la ficha de ${x.calculado}`, texto: g.folio })]),
          el('p', { class: 'gr-dato', texto: g.integracion === 'especifico' ? x.integracion.replace('De una organización · ', '') : 'Combinado' })]),
        el('td', { texto: modalidad(g.modalidad) }),
        el('td', { texto: fechasDe(g) }),
        el('td', {}, [el('strong', { texto: String(x.n) }), ` de ${g.cupo_maximo}`]),
        el('td', {}, [estado(x.situacion.texto, x.situacion.tono)]),
        el('td', {}, [leToca
          ? el('a', { class: 'btn btn-primario', href: destino, 'aria-label': `${s.texto}: ${nombre}`, texto: s.texto })
          : soloLectura && !g.instructor ? null : el('p', { texto: quien }), plazo ? el('p', { class: 'gr-dato', texto: plazo }) : null])
      ]));
    }

    /* Por qué una persona no entró a un grupo, con lo guardado de ahora (como lo diría la API) */
    function porQueNo(d, g, folio) {
      const s = d.solicitud.find((z) => z.folio === folio);
      const quien = s ? APD.nombreCompleto(d.solicitante.find((p) => p.id === s.solicitante_id) || {}) : folio;
      if (!s) return [quien, 'ya no existe'];
      const ins = d.inscripcion.find((i) => i.solicitud_id === s.id && i.activa);
      const otro = ins && d.grupo.find((z) => z.id === ins.grupo_id);
      if (otro && otro.id === g.id) return [quien, 'ya estaba en el grupo'];
      if (otro) return [quien, `ya está en «${APD.nombreGrupo(otro, d)}» (${otro.folio})`];
      if (s.estado !== 'lista_para_curso') return [quien, `ya no está en espera («${APD.nombrePersonal(s.estado)}»)`];
      if (!s.factura_id) return [quien, 'todavía no tiene su factura'];
      const z = P.grupo(d, g);
      if (z.n >= g.cupo_maximo) return [quien, `el grupo se llenó (${z.n} de ${g.cupo_maximo})`];
      const enc = g.fecha_inicio && APD.cursoEncimado(d, s.solicitante_id, g.fecha_inicio, APD.ultimoDia(d, g), g.id);
      if (enc) return [quien, `ya tiene otro curso en esas fechas (${enc.folio})`];
      if (!z.recibe) return [quien, `el grupo ya no recibe personas («${z.situacion.texto}»)`];
      if (g.integracion === 'especifico' && (s.organizacion_id || null) !== g.organizacion_id) return [quien, 'no es de la organización del grupo'];
      return [quien, 'no se pudo agregar'];
    }
    function porQueNoEntraron(d, g, folios) {
      const porRazon = new Map();
      for (const f of folios) { const [quien, r] = porQueNo(d, g, f); porRazon.set(r, (porRazon.get(r) || []).concat([quien])); }
      return [...porRazon].map(([r, quienes]) => `${quienes.join(', ')}: ${r}`).join('; ');
    }
  }).catch(() => {
    $('[data-bajada]').textContent = 'No se pudieron cargar los grupos. Intente de nuevo más tarde.';
    // Sin datos, el formulario no se queda a medias con su botón activo (F3 B2)
    $('#armar').hidden = true;
  });
}());
