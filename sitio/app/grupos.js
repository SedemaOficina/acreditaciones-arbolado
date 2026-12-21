/* grupos.js · «Grupos» como paso a paso (personal, etapa 2; opción B1 de la maqueta «Grupos: propuestas de rediseño»,
   decisión de Liber del 24/10/2026). Un solo camino para armar un grupo; sustituye al planeador por curso y a «Programar
   un curso» (programar.html, que sólo traía aquí, se retiró el 13/12/2026).
     1. El curso: los cuatro cursos como opciones del estándar, cada uno con cuántas personas esperan y una nota
        (prioritarias desde dias_alerta_espera días, vencidas en renovación, si falta gente para un grupo o para cuántos
        alcanza).
     2. La semana: calendario por mes (de este mes a tres más) con la columna «Semana»: «Libre» con los lugares que quedan
        (de grupos_simultaneos_maximo) y un botón para elegirla, o «No disponible» y su motivo (ya pasó, ya empezó, faltan
        menos de dias_anticipacion_grupo días, ya hay 2 grupos, día inhábil). Los grupos existentes se pintan en sus días
        (color por situación) con su folio el primer día y «Examen» el último; sábado y domingo sombreados; «Hoy» marcado.
        Todas las reglas salen de APD_PERSONAL (razonNoInicio, delDia, primerDiaPosible, diasInhabiles: P149, P150, P151),
        como la base (apd.comprobar_fechas_grupo). El curso de un día (renovación) elige además el día dentro de la semana.
        En teléfono, el calendario es una lista de semanas.
     3. Quiénes van: la espera del curso con las que más esperan ya marcadas hasta el cupo (P.lasQueMasEsperan: prioridad
        desde 15 días, renovación por vencimiento con vencidas primero, bloques sólo de gobierno local y federal); las
        propuestas a la vista y el resto plegado (C3-01, decisión del 20/10). El grupo propio de una organización, sólo de
        una institución de gobierno (ajustes del equipo, 25/10/2026): para las demás, la opción no se ofrece y se dice por qué.
     4. Confirmar: el resumen (con el horario, fijo: la hora de entrada no se elige y el grupo la toma del parámetro
        curso_hora_entrada; decisión de Liber del 24/10/2026) y quién sigue: «Crear el grupo» lo crea por confirmar, sin
        persona instructora; la asigna, y confirma el grupo, el área de Instructores y Capacitación (ajustes del equipo,
        25/10/2026), y lo dice antes con lo que le falta.
   Grupos programados: una tabla por curso (folio con enlace a su ficha, semana, personas, situación y lo que falta) con
   «Completar con las N que más esperan», «Elegir semana» o «Cambiar la semana» (abre el paso 2 con ese grupo) y «Agregar
   personas» (paso 3); «Grupos que ya terminaron», plegado. Confirmar ya no es de aquí: lo hace Capacitación en la ficha.
   La dirección guarda ?curso=&mes=&semana=&paso= (y ?grupo= con un grupo que ya existe): «Atrás» regresa al paso
   anterior y recargar conserva el paso. Lo guardado son los eventos de siempre (APD_PERSONAL.guardaGrupoComprobado:
   crear, agregar, proponer); la base lo vuelve a aplicar todo (apd.grupo_alta, apd.inscripcion_alta,
   apd.grupo_cambio). En la etapa 3 los datos los da la API del personal. */
(function () {
  'use strict';
  /* Fechas (decisión 16 b, 20/10/2026): el día de hoy, la semana elegida y lo que sigue, con fecha larga; la tabla y los
     plazos, dd/mm/aaaa. El nombre de una semana o de un grupo («del 2 al 6 de noviembre») es el nombre calculado del
     grupo (APD.nombreGrupo, decisión del 18/10). */
  const { el, estado, fechaLarga, fechaCorta } = APD;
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
       grupos (crear, agregar personas, semana); Capacitación asigna a la persona instructora y confirma; la administración
       hace las dos cosas; el directivo sólo consulta. Cada grupo lleva un solo botón, el de lo que le sigue para ese perfil. */
    const perfil = P.perfilDePrueba();
    P.pintaSesion($('[data-sesion-personal]'), 'grupos', perfil);
    const soloLectura = P.gruposSoloLectura(datos, perfil);
    const arma = !soloLectura && ['revision_cotejo', 'administracion'].includes(perfil);
    const asigna = !soloLectura && P.asignaInstructor(datos, perfil);
    const conP = (href) => P.conPerfil(href, perfil);
    const ficha = (folio) => P.fichaGrupo(folio, perfil);
    const hoy = APD.hoy(datos);
    const curso0 = datos.curso[0] || {};
    $('[data-bajada]').textContent = `Hoy es ${fechaLarga(hoy)}.${soloLectura ? ' Sólo consulta.' : ''}`;
    const anticipacion = APD.parametro(datos, 'dias_anticipacion_grupo') || 7;
    const maxSimultaneos = APD.parametro(datos, 'grupos_simultaneos_maximo') || 2;
    const horaEntrada = APD.parametroTexto(datos, 'curso_hora_entrada') || '09:00';
    const horaSalida = APD.parametroTexto(datos, 'curso_hora_salida') || '15:00';
    const hm = (t) => String(t).replace(/^0/, '');
    const minimo = P.primerDiaPosible(datos);
    const maximo = P.ultimoDiaPosible(datos);
    const inhabiles = new Set(P.diasInhabiles(datos));
    const todos = P.grupos(datos);
    /* ----- La vista (decisión de Liber del 14/12/2026): el tablero al entrar; el paso a paso con «Nuevo grupo» o cuando la
       dirección trae un curso, un grupo, un trámite o un paso. Lo que se acaba de hacer (?hecho=) se ve en el tablero. ----- */
    // Quien no arma grupos (Capacitación, el directivo) ve siempre el tablero
    const armando = arma && !params.get('hecho') && ['nuevo', 'curso', 'grupo', 'tramite', 'paso', 'semana'].some((k) => params.has(k));
    $('[data-vista-armar]').hidden = !armando;
    $('[data-vista-tablero]').hidden = armando;
    $('[data-nuevo-grupo]').hidden = armando || !arma;
    $('[data-nuevo-grupo]').href = conP('grupos.html?nuevo=1');
    $('[data-volver]').hidden = !armando;
    $('[data-volver]').href = conP('grupos.html');
    // Las personas por asignar, por curso, sólo para quien arma los grupos
    $('.arm-por-asignar').hidden = !arma;
    $('[data-leyenda-no]').textContent = `No disponible: ya pasó, faltan menos de ${anticipacion} días o ya hay ${maxSimultaneos} grupos`;

    /* ----- Un grupo que ya existe (?grupo=): completarlo o darle semana ----- */
    const pedido = params.get('grupo');
    const gPedido = pedido ? datos.grupo.find((g) => g.folio === pedido) : null;
    const xPedido = gPedido ? P.grupo(datos, gPedido) : null;
    // Se completa o se programa uno por confirmar, o se le agregan personas a uno confirmado que todavía recibe
    const gExistente = xPedido && (gPedido.estado === 'en_integracion' || xPedido.recibe) ? gPedido : null;
    const xG = gExistente ? xPedido : null;
    const confirmadoYa = Boolean(gExistente && gExistente.estado === 'confirmado');
    const excepto = gExistente ? gExistente.id : null;
    const modo = $('[data-modo-grupo]');
    if (pedido && !gPedido) {
      // Lo que trae la dirección no se repite en pantalla: sólo un folio con forma de folio (auditoría 2026-10-19, E1-02)
      APD.pintaAviso(modo, 'info', `No se encontró ${/^APD-G-\d{4}-\d{3}$/.test(pedido) ? `el grupo ${pedido}` : 'ese grupo'}`, 'Puede armar un grupo nuevo aquí o buscar el grupo en «Grupos programados».');
    } else if (gPedido && !gExistente) {
      // Un enlace guardado a un grupo que ya no recibe (concluido, en curso, lleno): se dice, con su ficha (F3 B6)
      APD.pintaAviso(modo, 'info', `«${xPedido.calculado}» ya no recibe personas`,
        `Su situación es «${xPedido.situacion.texto}»${xPedido.lugar <= 0 ? ' y está lleno' : ''}. Puede armar otro grupo del curso aquí.`);
      $('.aviso-texto', modo).append(el('p', {}, [el('a', { href: ficha(gPedido.folio), texto: 'Ver la ficha del grupo' })]));
    }
    /* ----- Pantalla corta de un grupo que ya existe (decisión de Liber del 16/12/2026): «Agregar personas» (?paso=3) sólo
       con la lista y «Guardar»; «Cambiar la semana» (?paso=2) sólo con el calendario y «Guardar la semana». Sin la barra de
       cuatro pasos ni el panel «Grupo en preparación»: no parece que se arma un grupo nuevo. ----- */
    let panelFuera = null;
    const corto = gExistente ? ((Number(params.get('paso')) || (gExistente.fecha_inicio || confirmadoYa ? 3 : 2)) === 2 && !confirmadoYa ? 'semana' : 'personas') : null;
    if (corto) {
      $('[data-titulo-vista]').textContent = corto === 'personas' ? 'Agregar personas' : gExistente.fecha_inicio ? 'Cambiar la semana' : 'Elegir la semana';
      // En «Agregar personas» la cuenta va en el medidor del cupo (21/12/2026); al elegir la semana, aquí
      $('[data-bajada]').textContent = `${xG.calculado} · ${gExistente.folio}${corto === 'personas' ? '' : ` · ${plural(xG.n, 'persona', 'personas')} de ${gExistente.cupo_maximo}`}${confirmadoYa ? ' · confirmado' : ''}`;
      $('[data-barra]').hidden = true;
      // Fuera el panel: su «Siguiente» y su «Atrás» son del paso a paso (la columna lateral lo mostraría aunque esté oculto)
      panelFuera = $('[data-panel-grupo]');
      panelFuera.remove();
      $('#panel-armar').classList.remove('con-lateral');
      $('#panel-armar').classList.add('arm-corto');
      const volver = $('[data-volver]');
      volver.href = ficha(gExistente.folio);
      volver.lastChild.textContent = 'Volver al grupo';
      const enPaso = $(corto === 'personas' ? '#paso-personas' : '#paso-semana');
      $('[data-accion="atras"]', enPaso).hidden = true;
      $('[data-accion="siguiente"]', enPaso).textContent = corto === 'personas' ? 'Agregar al grupo' : 'Guardar la semana';
      // El título del paso: en «Agregar personas» la lista es la espera del curso, no «¿Quiénes van?» (21/12/2026)
      if (corto === 'personas') $('.titulo-paso', enPaso).textContent = 'Personas en espera de este curso';
    } else if (armando) {
      $('[data-titulo-vista]').textContent = 'Nuevo grupo';
    }
    if (armando) document.title = `${$('[data-titulo-vista]').textContent} · ${document.title}`;

    /* ----- El trámite de una persona (?tramite=FOLIO), reporte de Liber del 13/12/2026 -----
       Quien llega a armar el grupo de un trámite (el paso 7 del recorrido) sólo ve el curso de ese trámite: si es de poda
       y derribo nueva, no se ofrece armar grupos de dictaminador ni de renovación. La persona queda marcada entre las
       propuestas. «Ver los cuatro cursos» regresa a la pantalla de siempre. */
    const pedidoTramite = !pedido ? params.get('tramite') : null;
    const sTramite = pedidoTramite ? datos.solicitud.find((s) => s.folio === pedidoTramite) : null;
    const claveTramite = sTramite ? P.claveCurso(sTramite.tipo_acreditacion, sTramite.modalidad) : null;
    const enEsperaTramite = sTramite ? P.enEspera(datos, sTramite.tipo_acreditacion, sTramite.modalidad).find((x) => x.s.folio === sTramite.folio) || null : null;
    if (pedidoTramite && !sTramite) {
      // Como con ?grupo=: sólo se repite un folio con forma de folio (auditoría 2026-10-19, E1-02)
      APD.pintaAviso(modo, 'info', `No se encontró ${/^APD-S-\d{4}-\d{5}$/.test(pedidoTramite) ? `el trámite ${pedidoTramite}` : 'ese trámite'}`, 'Puede armar un grupo de cualquiera de los cuatro cursos.');
    } else if (sTramite) {
      const persona = datos.solicitante.find((p) => p.id === sTramite.solicitante_id);
      const nombre = persona ? APD.nombreCompleto(persona) : sTramite.folio;
      APD.pintaAviso(modo, 'info', `Grupo para el trámite ${sTramite.folio} · ${APD.cursoLargo(sTramite.tipo_acreditacion, sTramite.modalidad)}`,
        enEsperaTramite ? `Sólo se ofrece el curso de ese trámite. La persona que lo pidió, ${nombre}, queda marcada entre las propuestas.`
          : `Sólo se ofrece el curso de ese trámite. La persona que lo pidió, ${nombre}, ya no está en espera de curso.`);
      $('.aviso-texto', modo).append(el('p', {}, [el('a', { href: 'grupos.html', texto: 'Ver los cuatro cursos' })]));
    }

    /* ----- Estado del paso a paso (lo que guarda la dirección) ----- */
    const form = $('#armar');
    const mesDe = (d) => String(d).slice(0, 7);
    const mesMas = (m, n) => APD.sumaMeses(`${m}-01`, n).slice(0, 7);
    let clave = gExistente ? P.claveCurso(gExistente.tipo_acreditacion, gExistente.modalidad)
      : claveTramite || (P.deClave(params.get('curso')) ? params.get('curso') : gPedido ? P.claveCurso(gPedido.tipo_acreditacion, gPedido.modalidad) : null);
    let inicio = null; // primer día del curso elegido (AAAA-MM-DD)
    let mes = null; // AAAA-MM del calendario
    let paso = 1;
    // Mientras se restaura el paso de la dirección o de «Atrás», el cambio de paso no agrega una entrada al historial
    // Lo elegido a mano sin guardar: salir lo advierte el navegador (auditoría 2026-10-19, B5-02)
    let sinGuardar = false;
    const curso = () => (clave ? P.deClave(clave) : null);
    // Un grupo que ya existe, con los cupos y las reglas que guardó al crearse; uno nuevo, con los del curso hoy
    const c = () => (gExistente ? APD.cursoDelGrupo(datos, gExistente) : clave ? APD.curso(datos, ...curso()) : null);
    const dur = () => (c() ? c().dias_duracion : 5);
    const finDe = (d) => APD.sumaDias(d, dur() - 1);
    const razon = (d) => (clave ? P.razonNoInicio(datos, ...curso(), d, excepto) : null);
    const mesMin = mesDe(hoy);
    const mesMax = () => [mesMas(mesMin, MESES_ADELANTE), gExistente && gExistente.fecha_inicio ? mesDe(gExistente.fecha_inicio) : ''].sort().pop();
    const mesValido = (m) => /^\d{4}-\d{2}$/.test(m || '') && m >= mesMin && m <= mesMax();
    // El primer día que se puede elegir: un lunes en el de cinco días; en el de un día, el primero de la semana que se pueda
    function primerElegible() {
      if (!clave) return null;
      for (let l = P.lunesDe(minimo), k = 0; k < 6 * (MESES_ADELANTE + 1); k++, l = APD.sumaDias(l, 7)) {
        const d = diaElegible(l);
        if (d && mesDe(d) <= mesMax()) return d;
      }
      return null;
    }
    // El día en que empezaría el curso esa semana (el lunes, o el primer día posible en el de un día), o null
    function diaElegible(lunes) {
      if (dur() > 1) return lunes > hoy && !razon(lunes) ? lunes : null;
      for (let i = 0; i < 5; i++) { const d = APD.sumaDias(lunes, i); if (d > hoy && !razon(d)) return d; }
      return null;
    }

    /* ----- Leer la dirección ----- */
    const semanaPedida = params.get('semana') || '';
    const fechaReal = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && V() && V().isoDeDma(V().dmaDeIso(d)) === d;
    let avisoSemana = '';
    if (clave) {
      if (fechaReal(semanaPedida)) {
        const r = razon(semanaPedida);
        // Una semana guardada en la dirección que ya no se puede: se dice y se propone otra (auditoría 2026-10-19, B5-02)
        if (r) avisoSemana = `El ${fechaLarga(semanaPedida)} no se puede: ${r.texto}. Elija otra semana.`;
        else if (mesDe(semanaPedida) > mesMax()) avisoSemana = `El ${fechaLarga(semanaPedida)} queda fuera del calendario (hasta ${APD.MESES[Number(mesMax().slice(5)) - 1]} de ${mesMax().slice(0, 4)}). Elija otra semana.`;
        else inicio = semanaPedida;
      }
      // Un grupo que ya existe conserva su semana si todavía se puede
      if (!inicio && !avisoSemana && gExistente && gExistente.fecha_inicio && (confirmadoYa || !razon(gExistente.fecha_inicio))) inicio = gExistente.fecha_inicio;
      // Un grupo nuevo empieza con la primera semana que se puede (el sistema propone; usted ajusta). Un grupo que ya
      // existe sin semana sigue sin ella hasta que se elija: completarlo no le pone una semana sin que se vea
      if (!inicio && !gExistente) inicio = primerElegible();
    }
    mes = mesValido(params.get('mes')) ? params.get('mes') : mesDe(inicio || hoy);
    if (!mesValido(mes)) mes = mesMin;

    /* ----- Paso 1 · el curso ----- */
    const radios = $$('input[name="curso"]', form);
    for (const r of radios) {
      const [t, m] = P.deClave(r.value);
      const lista = P.enEspera(datos, t, m);
      const cc = APD.curso(datos, t, m);
      const prio = lista.filter((x) => x.prioritaria).length;
      const venc = lista.filter((x) => x.vencida).length;
      /* Prioritarias (desde dias_alerta_espera días, P143), vencidas (renovación) y cuántos grupos nuevos alcanzan, como
         la cuenta del planeador (auditoría 2026-10-20, C1-01; M7): los completos de cupo_maximo y uno más si lo que sobra
         llega al mínimo */
      const nuevos = Math.floor(lista.length / cc.cupo_maximo) + (lista.length % cc.cupo_maximo >= cc.cupo_minimo ? 1 : 0);
      const notas = [
        prio ? `${plural(prio, 'espera', 'esperan')} ${APD.parametro(datos, 'dias_alerta_espera') || 15} días o más` : '',
        venc ? plural(venc, 'ya vencida', 'ya vencidas') : '',
        !lista.length ? 'Nadie espera por ahora' : lista.length < cc.cupo_minimo ? `Falta gente para un grupo (mínimo ${cc.cupo_minimo})`
          : `Alcanza para ${nuevos === 1 ? 'un grupo nuevo' : `${nuevos} grupos nuevos`} de hasta ${cc.cupo_maximo}`
      ].filter(Boolean);
      $(`[data-espera-curso="${r.value}"]`).replaceChildren(el('span', { class: 'arm-curso-espera', texto: plural(lista.length, 'persona en espera', 'personas en espera') }),
        el('span', { class: 'arm-curso-nota', texto: notas.join(' · ') }));
      r.checked = r.value === clave;
      // El curso de un grupo que ya existe no cambia
      // (revelado progresivo, 11/12/2026: los otros cursos no se muestran, en lugar de verse deshabilitados)
      // Lo mismo con el trámite de una persona: sólo su curso (reporte de Liber del 13/12/2026)
      if (gExistente || claveTramite) r.closest('label').hidden = r.value !== clave;
    }
    form.addEventListener('change', (e) => {
      if (e.target.name !== 'curso' || e.target.value === clave) return;
      clave = e.target.value;
      inicio = primerElegible();
      mes = mesDe(inicio || hoy);
      construyePersonas(false);
      pintaTodo();
      recuerda(false);
    });

    /* ----- Paso 2 · la semana ----- */
    const estadoCal = $('[data-cal-estado]');
    const diga = (texto) => FormKit.anuncia(texto, { visible: estadoCal });
    const fi = $('#fecha_inicio');
    // Un grupo que ya existe puede seguir sin semana (se completa con personas sin elegirla todavía)
    if (gExistente && !gExistente.fecha_inicio) $('[data-campo="fecha_inicio"]').removeAttribute('data-requerido');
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
        const r = dur() > 1 ? razon(lunes) : habiles.map(razon).reverse().find(Boolean);
        motivo = r ? { clave: r.clave, corto: motivoCorto(r), texto: r.texto } : { clave: 'otro', corto: 'No se puede' };
      }
      // Lugares libres: el máximo de grupos a la vez menos los del día más ocupado (de cinco días) o del día más libre
      // que se pueda (de un día)
      const ocupados = habiles.filter((d) => d > hoy && (dur() > 1 || !razon(d))).map((d) => P.delDia(datos, d, excepto).length);
      const libres = motivo ? 0 : Math.max(0, maxSimultaneos - (dur() > 1 ? Math.max(0, ...ocupados) : Math.min(...ocupados)));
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
              // El curso de un día: su examen es ese mismo día (lo dice la semana elegida, a la derecha)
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
      for (const [b, si] of [[$('[data-mes="-1"]'), mes <= mesMin], [$('[data-mes="1"]'), mes >= mesMax()]]) {
        if (si) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
      }
    }
    function pintaElegida() {
      const cc = c();
      if (!cc) return;
      const final = APD.diaFinal(cc).toLowerCase();
      $('[data-bajada-semana]').textContent = confirmadoYa ? `${APD.cursoLargo(...curso())} · el grupo ya está confirmado: su semana no cambia aquí.`
        : `${APD.cursoLargo(...curso())} · ${dur() > 1 ? `lunes a viernes, de ${hm(horaEntrada)} a ${hm(horaSalida)}` : `un día, de ${hm(horaEntrada)} a ${hm(horaSalida)}`}.`;
      // De cinco días, el nombre del grupo («Del 2 al 6 de noviembre»); de un día, la fecha larga del día
      $('[data-elegida-nombre]').textContent = !inicio ? (gExistente ? 'Sin semana todavía' : 'Ninguna todavía') : dur() > 1 ? nombreSemana(inicio) : fechaLarga(inicio, { mayuscula: true });
      $('[data-elegida-horario]').textContent = !inicio ? (gExistente ? 'Toque «Libre» en la semana que quiere, o siga sin semana: el grupo la conserva como está.' : 'Toque «Libre» en la semana que quiere.')
        : dur() > 1 ? `Del ${fechaLarga(inicio)} al ${fechaLarga(finDe(inicio))}, de ${hm(horaEntrada)} a ${hm(horaSalida)}. El viernes, ${final}. Lugar del examen: ${APD.lugarExamen(datos)}.`
          : `El ${fechaLarga(inicio)}, de ${hm(horaEntrada)} a ${hm(horaSalida)}, con el examen ese mismo día. Lugar del examen: ${APD.lugarExamen(datos)}.`;
      fi.value = inicio ? V().dmaDeIso(inicio) : '';
      // El curso de un día: el día dentro de la semana elegida (de lunes a viernes; el que no se puede dice por qué)
      const caja = $('[data-dias-curso]');
      caja.hidden = !(inicio && dur() === 1);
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
    function eligeSemana(d, porPersona) {
      const r = d <= hoy ? { texto: 'ya pasó' } : razon(d);
      if (r) { diga(`El ${fechaLarga(d)} no se puede: ${r.texto}.`); return false; }
      inicio = d;
      if (porPersona) sinGuardar = true;
      if (mesDe(P.lunesDe(d)) !== mes && mesDe(d) !== mes) mes = mesDe(d);
      $('[data-campo="fecha_inicio"] .err')?.remove();
      fi.removeAttribute('aria-invalid');
      pintaTodo();
      recuerda(false);
      // Lo elegido ya se ve en el calendario (y en el panel o en «Semana elegida»): sólo se anuncia, no se repite en pantalla
      // debajo del calendario (decisión de Liber del 14/12/2026)
      const dicho = dur() > 1 ? `Elegida la semana ${minus(nombreSemana(d))}: del ${fechaLarga(d)} al ${fechaLarga(finDe(d))}.` : `Elegido el ${fechaLarga(d)}, con su examen.`;
      estadoCal.textContent = dicho;
      estadoCal.hidden = true;
      FormKit.anuncia(dicho);
      return true;
    }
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
        recuerda(false);
        FormKit.anuncia($('[data-mes-nombre]').textContent);
      });
    }

    /* ----- Paso 3 · quiénes van ----- */
    let filas = [];
    let propuestas = new Set();
    const CLAVE_ELEGIDAS = 'apd.grupos.armar';
    // Las elegidas se conservan en esta pestaña al recargar o al volver con «Atrás» aunque el navegador vuelva a cargar
    // la página (auditoría 2026-10-20, C4-04); al llegar de nuevo se empieza con la propuesta
    let guardadas = null;
    try {
      if (['reload', 'back_forward'].includes((performance.getEntriesByType('navigation')[0] || {}).type)) guardadas = JSON.parse(sessionStorage.getItem(CLAVE_ELEGIDAS) || 'null');
      else sessionStorage.removeItem(CLAVE_ELEGIDAS);
    } catch (e) { /* sin almacenamiento: sólo en memoria */ }
    /* Las elegidas de cada curso se conservan al cambiar de curso y volver (auditoría «intentar romperlo», F3 B7) */
    const elegidasDe = new Map();
    if (guardadas && guardadas.porCurso && guardadas.grupo === (gExistente ? gExistente.folio : '')) {
      for (const [k, v] of Object.entries(guardadas.porCurso)) if (Array.isArray(v)) elegidasDe.set(k, new Set(v));
    }
    const guardaElegidas = () => {
      if (clave) elegidasDe.set(clave, new Set(elegidas().map((x) => x.s.folio)));
      try { sessionStorage.setItem(CLAVE_ELEGIDAS, JSON.stringify({ grupo: gExistente ? gExistente.folio : '', porCurso: Object.fromEntries([...elegidasDe].map(([k, v]) => [k, [...v]])) })); } catch (e) { /* sin almacenamiento */ }
    };
    const pedidas = (params.get('personas') || '').split(',').map((f) => f.trim()).filter(Boolean);
    const propia = gExistente && gExistente.integracion === 'especifico' ? gExistente.organizacion_id : null;
    const esperaDe = () => (clave ? P.enEspera(datos, ...curso()).filter((x) => !propia || x.s.organizacion_id === propia) : []);
    const elegidas = () => filas.filter((f) => f.k.checked).map((f) => f.x);
    const total = () => (xG ? xG.n : 0) + elegidas().length;
    /* Lo que dice «Agregar personas» arriba de la lista (21/12/2026): los lugares que le quedan al grupo, si caben todas
       las que esperan y por qué hay personas ya marcadas */
    function textoAgregar(enEspera) {
      const lugares = xG.lugar;
      const caben = enEspera <= lugares ? `${enEspera === 1 ? 'Cabe la persona que espera' : `Caben las ${enEspera} personas que esperan`}.`
        : `Esperan ${enEspera} personas y caben ${lugares}.`;
      const marcadas = propuestas.size
        ? ` Ya ${propuestas.size === 1 ? 'está marcada la que más espera' : `están marcadas las ${propuestas.size} que más esperan`}, para llegar al mínimo de ${xG.g.cupo_minimo}: marque a quien más quiera agregar o desmarque a quien no vaya.`
        : ' Marque a quien quiera agregar.';
      // Los lugares que quedan los dice el medidor de arriba; aquí, si caben todas y por qué hay marcadas
      return `${caben}${marcadas}`.trim();
    }
    function construyePersonas(desdeDireccion) {
      filas = [];
      const cc = c();
      if (!cc) { $('[data-personas]').replaceChildren(); return; }
      const espera = esperaDe();
      const renov = curso()[1] === 'renovacion';
      const deUrl = desdeDireccion ? espera.filter((x) => pedidas.includes(x.s.folio)) : [];
      const yaNo = desdeDireccion ? pedidas.length - deUrl.length : 0;
      const falta = xG ? Math.max(0, xG.g.cupo_minimo - xG.n) : 0;
      const recordadas = elegidasDe.get(clave) || null;
      const propuesta = pedidas.length && desdeDireccion ? deUrl
        : xG ? (falta ? P.lasQueMasEsperan(espera, Math.min(falta, xG.lugar), propia ? () => true : null) : [])
          : enEsperaTramite && P.claveCurso(...curso()) === claveTramite
            // La persona del trámite va siempre entre las propuestas, y con ella las que más esperan hasta el cupo
            ? [enEsperaTramite, ...P.lasQueMasEsperan(espera.filter((x) => x.s.folio !== enEsperaTramite.s.folio), cc.cupo_maximo - 1)]
            : P.lasQueMasEsperan(espera, cc.cupo_maximo);
      propuestas = new Set(propuesta.map((x) => x.s.folio));
      const marcadas = recordadas || propuestas;
      if (renov) $('[data-ayuda-personas]').textContent = `Si hay más de ${cc.cupo_maximo}, entran primero las que ya vencieron y después las que vencen antes, con las de una misma institución de gobierno juntas; el resto sigue en espera para otra semana.`;
      else $('[data-ayuda-personas]').textContent = `Si hay más de ${cc.cupo_maximo}, entran las que más esperan y las de una misma institución de gobierno van juntas; el resto sigue en espera para otra semana.`;
      // Si alguna de las que llegaron en la dirección ya no espera (ya tiene grupo), se dice y no se propone a nadie más
      // (auditoría «intentar romperlo», F3 M5)
      $('[data-propuesta]').textContent = yaNo
        ? `${yaNo === pedidas.length ? (yaNo === 1 ? 'La persona elegida ya no está en espera: ya tiene grupo.' : `Las ${yaNo} personas elegidas ya no están en espera: ya tienen grupo.`)
          : `${yaNo} de las ${pedidas.length} personas elegidas ya no ${yaNo === 1 ? 'está' : 'están'} en espera: ya ${yaNo === 1 ? 'tiene' : 'tienen'} grupo. Quedan marcadas las demás.`} No se propone a nadie más: marque a quien quiera agregar.`
        : !espera.length ? (propia ? 'Nadie de esa organización espera en este curso.' : 'Nadie espera en este curso por ahora.')
          // «Agregar personas» con el lenguaje de agregar (pedido de Liber del 21/12/2026): cuántos lugares le quedan, si
          // caben todas y quiénes ya van marcadas
          : xG ? textoAgregar(espera.length)
            // En renovación, primero las que ya vencieron (decisión 11 b, auditoría 2026-10-20, C1-03)
            : renov ? `Se proponen hasta ${cc.cupo_maximo}, primero las que ya vencieron. Quite o agregue a quien haga falta.`
              : `Se proponen ${propuestas.size === 1 ? 'la persona que más espera' : `las ${propuestas.size} personas que más esperan`}. Quite o agregue a quien haga falta.`;
      const ya = $('[data-ya-estan]');
      ya.hidden = !xG;
      if (xG) {
        const persona = Object.fromEntries(datos.solicitante.map((p) => [p.id, p]));
        const sols = Object.fromEntries(datos.solicitud.map((s) => [s.id, s]));
        ya.replaceChildren(el('p', { class: 'prog-ya-titulo', texto: xG.n ? `Ya están en el grupo (${xG.n}):` : 'El grupo todavía no tiene personas.' }),
          xG.n ? el('ul', { class: 'prog-ya' }, xG.inscritas.map((i) => el('li', { texto: APD.nombreCompleto(persona[(sols[i.solicitud_id] || {}).solicitante_id] || {}) }))) : null);
      }
      // El tipo de grupo (específico o combinado) no cambia después de crearlo
      $('[data-campo="integracion"]').hidden = Boolean(gExistente);
      // La fila de cada persona y el bloque de su organización, los de APD_PERSONAL (R4-08)
      const fila = (x, conOrg) => {
        const k = el('input', { class: 'casilla-input plan-casilla', type: 'checkbox', value: x.s.folio, checked: marcadas.has(x.s.folio) });
        filas.push({ x, k });
        // El folio, columna de la tabla compacta de escritorio (en teléfono no se ve: la fila queda como antes)
        const f = P.filaEspera(x, k, conOrg);
        f.append(el('span', { class: 'plan-persona-folio mono', texto: x.s.folio }));
        return f;
      };
      const orgDe = (x) => x.organizacion || 'Independiente';
      /* «Su grupo» de cada organización (decisión 2 de la auditoría del 2026-10-19, Liber; DECISIONES, 17/10), como lo decía
         el planeador: si ya tiene un grupo propio de este curso que recibe personas, se dice cuál y cuántas le faltan; si
         no, si alcanzan para uno propio. Al armar un grupo nuevo (al completar uno, ya se sabe a cuál van). */
      const reciben = gExistente ? [] : todos.filter((y) => y.recibe && y.g.integracion === 'especifico' && P.claveCurso(y.g.tipo_acreditacion, y.g.modalidad) === clave);
      const suGrupoDe = (org) => (org ? reciben.find((y) => y.g.organizacion_id === org) || null : null);
      const textoSuGrupo = (y) => {
        const f = y.g.cupo_minimo - y.n;
        return `Su grupo ${y.g.folio}: ${y.n} de ${y.g.cupo_maximo}${f > 0 ? `, le ${f === 1 ? 'falta 1' : `faltan ${f}`} para el mínimo` : `, caben ${y.lugar}`}`;
      };
      const situacionBloque = (b) => {
        if (gExistente) return null;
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
        refleja();
        return el('li', { 'data-org': orgDe(b.xs[0]), 'data-gobierno': '' }, [bloque]);
      });
      /* Las propuestas a la vista; las demás, plegadas en «Ver las otras N personas en espera» (antes «Cambiar a quiénes
         van», que no se entendía: pedido de Liber del 21/12/2026; decisión de Liber
         sobre C3-01, auditoría 2026-10-20: la lista de 66 ocupaba 12.4 pantallas en teléfono). Un bloque con alguna
         propuesta va completo a la vista. Sin propuesta, todas a la vista. */
      const conMarca = (li) => [...li.querySelectorAll('.plan-casilla[value]')].some((k) => marcadas.has(k.value));
      const aLaVista = marcadas.size ? items.filter(conMarca) : items;
      const resto = items.filter((li) => !aLaVista.includes(li));
      const nResto = resto.reduce((n, li) => n + li.querySelectorAll('.plan-casilla[value]').length, 0);
      const plegadas = resto.length ? el('li', {}, [el('details', { class: 'plegable', 'data-mas-espera': '' }, [
        el('summary', { class: 'plegable-titulo', texto: nResto === 1 ? 'Ver a la otra persona en espera' : `Ver a las otras ${nResto} personas en espera` }),
        el('div', { class: 'plegable-cuerpo' }, [el('ul', { class: 'prog-personas', 'aria-label': `Las otras ${nResto} personas en espera` }, resto)])
      ])]) : null;
      $('[data-personas]').replaceChildren(...(items.length ? [...aLaVista, plegadas].filter(Boolean) : []));
      $('[data-error-personas]').hidden = true;
      preparaFiltroOrg(items);
    }
    /* Filtro por institución de gobierno (escritorio, DIAGNOSTICO 4.4; revisado por Liber el 21/12/2026: sólo una
       institución de gobierno tiene grupo propio): sirve para juntar a su gente al armar un grupo nuevo. Oculta a las
       demás personas, también las plegadas en «Ver a las otras … en espera», que se despliega mientras el filtro está puesto.
       No cambia a quién se eligió. Al agregar personas a un grupo que ya existe no se ofrece (su tipo ya está fijo), ni
       si nadie de una institución de gobierno espera. */
    // autocomplete off: filtra la vista; el navegador no tiene un valor que proponer
    const filtroOrg = el('select', { class: 'control control-select', id: 'filtro_org', autocomplete: 'off' });
    $('[data-filtro-org]').append(el('label', { class: 'etiqueta', for: 'filtro_org', texto: 'Institución de gobierno' }), el('div', { class: 'select' }, [filtroOrg]));
    function preparaFiltroOrg(items) {
      const orgs = gExistente ? [] : [...new Set(items.filter((li) => li.dataset.gobierno !== undefined).map((li) => li.dataset.org))].sort((a, b) => a.localeCompare(b, 'es'));
      const antes = filtroOrg.value;
      filtroOrg.replaceChildren(el('option', { value: '', texto: 'Todas las personas' }), ...orgs.map((o) => el('option', { value: o, texto: o })));
      filtroOrg.value = orgs.includes(antes) ? antes : '';
      $('[data-filtro-org]').hidden = !orgs.length;
      aplicaFiltroOrg();
    }
    function aplicaFiltroOrg() {
      const org = filtroOrg.value;
      for (const li of $$('[data-personas] li[data-org]')) li.hidden = Boolean(org) && li.dataset.org !== org;
      const mas = $('[data-mas-espera]');
      if (mas && org) mas.open = true;
    }
    filtroOrg.addEventListener('change', (e) => { e.stopPropagation(); aplicaFiltroOrg(); });
    function cambioPersonas(porPersona) {
      if (porPersona) sinGuardar = true;
      guardaElegidas();
      pintaCuenta(porPersona);
      pintaIntegracion();
      pintaSuGrupo();
      pintaEleccion();
      pintaResumen();
      pintaPanel();
      if (elegidas().length) $('[data-error-personas]').hidden = true;
    }
    $('[data-personas]').addEventListener('change', (e) => cambioPersonas(e.isTrusted));
    function pintaCuenta(anuncia) {
      const cc = c();
      if (!cc) return;
      const n = total();
      const nuevas = elegidas().length;
      // En «Agregar personas», cuántas se agregan y el botón lo repite («Agregar 4 personas»; 21/12/2026)
      const texto = corto === 'personas'
        ? `${n} de ${cc.cupo_maximo} lugares · ${nuevas ? `se ${nuevas === 1 ? 'agrega 1 persona' : `agregan ${nuevas} personas`}` : 'no se agrega a nadie todavía'}${n > cc.cupo_maximo ? ` · sobran ${n - cc.cupo_maximo}` : ''}`
        : `${n} de ${cc.cupo_maximo} lugares · se confirma con al menos ${cc.cupo_minimo} personas${n > cc.cupo_maximo ? ` · sobran ${n - cc.cupo_maximo}` : ''}`;
      if (corto === 'personas') $('#paso-personas [data-accion="siguiente"]').textContent = nuevas ? `Agregar ${plural(nuevas, 'persona', 'personas')}` : 'Agregar al grupo';
      $('[data-cuenta-personas]').textContent = texto;
      $('[data-cupo-paso]').replaceChildren(medidorCupo(n, cc.cupo_minimo, cc.cupo_maximo, xG ? xG.n : null));
      // Se anuncia sólo cuando quien arma el grupo marca o desmarca, no al pintar (auditoría 2026-10-20, RI-04)
      if (anuncia) FormKit.anuncia(texto);
    }
    /* El cupo a la vista (decisión de Liber del 21/12/2026: «que quede claro cuánto es el límite, cuánto el mínimo y
       cuántos llevo»): tres cifras y una barra que se llena, con la raya del mínimo. Ámbar mientras no llega al mínimo,
       verde desde el mínimo, rojo si pasa del límite. La barra es sólo para la vista: las cifras y la línea de abajo dicen
       lo mismo al lector. */
    // ya: las que ya están en el grupo (en «Agregar personas»): se ven aparte de las que se agregan, en la cifra y en la barra
    function medidorCupo(n, minimo, maximo, ya = null) {
      const tono = n > maximo ? 'error' : n >= minimo ? 'ok' : 'pend';
      const falta = minimo - n;
      const libres = maximo - n;
      const linea = n > maximo ? `Pasa del límite: sobran ${n - maximo}.`
        : falta > 0 ? `${falta === 1 ? 'Falta 1 persona' : `Faltan ${falta} personas`} para el mínimo.`
          : libres === 0 ? 'Llega al mínimo y el grupo queda lleno.'
            : `Llega al mínimo · ${plural(libres, 'lugar libre', 'lugares libres')}.`;
      const conYa = ya !== null;
      const lineaTxt = conYa ? `${n - ya ? `Con ${n - ya === 1 ? 'ella' : 'ellas'}, el grupo queda con ${n} de ${maximo}. ` : ''}${linea}` : linea;
      const pct = (v) => `${Math.min(100, Math.round((v / maximo) * 100))}%`;
      const lleno = el('span', { class: 'cupo-medidor-lleno' });
      lleno.style.width = pct(n);
      const previo = conYa ? el('span', { class: 'cupo-medidor-previo' }) : null;
      if (previo) previo.style.width = pct(ya);
      const raya = el('span', { class: 'cupo-medidor-minimo' });
      raya.style.left = pct(minimo);
      return el('div', { class: 'cupo-medidor', 'data-tono': tono }, [
        el('dl', { class: 'cupo-medidor-cifras' }, (conYa ? [['Ya en el grupo', ya], ['Se agregan', n - ya]] : [['Van', n]])
          .concat([['Mínimo para confirmar', minimo], ['Límite del grupo', maximo]])
          .map(([dt, dd]) => el('div', {}, [el('dt', { texto: dt }), el('dd', { texto: String(dd) })]))),
        el('div', { class: 'cupo-medidor-barra', 'aria-hidden': 'true' }, [lleno, previo, raya]),
        el('p', { class: 'cupo-medidor-linea', texto: lineaTxt })
      ]);
    }
    /* Tipo de grupo: «Sólo de …» dice de cuál, si todas las elegidas son de la misma organización registrada. El grupo
       propio de una organización, sólo de una institución de gobierno: dependencias de la Ciudad, Alcaldías y dependencias
       federales (la base: grupo_propio_sin_gobierno; ajustes del equipo, 25/10/2026). Empresas, consultorías, particulares,
       instituciones educativas e independientes van siempre a grupos combinados: donde no aplica, la opción no se ofrece y
       una línea dice por qué. No se pide oficio: el personal arma el grupo. */
    const orgDeElegidas = () => { const o = [...new Set(elegidas().map((x) => x.s.organizacion_id || null))]; return o.length === 1 && o[0] ? o[0] : null; };
    const deGobierno = (org) => Boolean(org) && elegidas().some((x) => x.s.organizacion_id === org && x.gobierno);
    const integracion = () => (gExistente ? gExistente.integracion : (($('input[name="integracion"]:checked', form) || {}).value || 'combinado'));
    function pintaIntegracion() {
      if (gExistente || !clave) return;
      const org = orgDeElegidas();
      const nombre = org ? (elegidas()[0] || {}).organizacion : '';
      const gob = deGobierno(org);
      const opcion = $('[data-opcion-especifico]');
      const porque = $('[data-sin-grupo-propio]');
      opcion.hidden = !gob;
      porque.hidden = gob || !elegidas().length;
      if (!gob) {
        // Sin la opción, el grupo es combinado
        const comb = $('input[name="integracion"][value="combinado"]', form);
        if (!comb.checked) { comb.checked = true; APD.avisa(comb); }
        porque.textContent = org
          ? `${nombre} no es una institución de gobierno: su gente va a un grupo combinado.`
          : 'El grupo es combinado: las elegidas son de varias organizaciones o independientes.';
        return;
      }
      $('[data-especifico-de]').textContent = `Sólo de ${nombre}`;
      const suyo = suGrupo();
      $('[data-especifico-desc]').textContent = `Recibe únicamente a la gente de ${nombre}.${total() < c().cupo_minimo ? ` Para confirmarlo se necesitan ${c().cupo_minimo} de esa institución.` : ''}${suyo ? ` Ya tiene su grupo ${suyo.g.folio}, que recibe personas.` : ''}`;
    }
    /* «Su grupo» (decisión 2 de la auditoría del 2026-10-19, Liber; auditoría de tareas, M3): si todas las elegidas son de
       una organización que ya tiene un grupo propio de este curso que recibe personas, se dice y se ofrece agregarlas ahí;
       crear otro de esa organización pide confirmación (con dos grupos, ninguno llega al mínimo) */
    const suGrupo = () => {
      const org = gExistente ? null : orgDeElegidas();
      return org ? todos.find((x) => x.recibe && x.g.integracion === 'especifico' && P.claveCurso(x.g.tipo_acreditacion, x.g.modalidad) === clave && x.g.organizacion_id === org) || null : null;
    };
    const cajaSuGrupo = $('[data-su-grupo]');
    const activasEn = (d, gid) => new Set(d.inscripcion.filter((i) => i.grupo_id === gid && i.activa).map((i) => (d.solicitud.find((s) => s.id === i.solicitud_id) || {}).folio));
    function pintaSuGrupo() {
      const suyo = suGrupo();
      if (!suyo) { cajaSuGrupo.hidden = true; cajaSuGrupo.replaceChildren(); return; }
      const nombre = (elegidas()[0] || {}).organizacion;
      const falta = suyo.g.cupo_minimo - suyo.n;
      APD.pintaAviso(cajaSuGrupo, 'info', `${nombre} ya tiene su grupo`,
        `El grupo ${suyo.g.folio} tiene ${suyo.n} de ${suyo.g.cupo_maximo}${falta > 0 ? `, le ${falta === 1 ? 'falta 1' : `faltan ${falta}`} para el mínimo` : ''} y recibe personas. Conviene agregarlas ahí: con dos grupos de la misma organización, ninguno llega al mínimo.`);
      const b = el('button', { type: 'button', class: 'btn btn-secundario', texto: `Agregarlas a ${suyo.g.folio}` });
      b.addEventListener('click', () => agregaASuGrupo(suyo, b));
      $('.aviso-texto', cajaSuGrupo).append(el('p', {}, [b]));
    }
    /* Agregar a un grupo como lo haría la API (F3 M1 y B10): se guarda, se vuelve a leer y se cuenta a quién inscribió de
       verdad la base; si no entró nadie, no queda nada guardado y se dice por qué. Resuelve con { n, no }. Lo usa «Agregarlas a su grupo». */
    function agrega(g, folios) {
      let entraron = [];
      return P.guardaGrupoComprobado({
        eventos: () => ({ tipo: 'agregar', grupo_id: g.id, folios, por: P.REVISORA.usuario }),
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
        location.href = `${ficha(suyo.g.folio)}&hecho=agregadas&n=${n}${no.length ? `&no=${no.map(encodeURIComponent).join(',')}` : ''}`;
      }).catch((e) => {
        libera();
        APD.pintaAviso(cajaSuGrupo, 'error', `No se agregó a nadie a «${suyo.calculado}»`, e && e.motivo ? `${mayus(e.motivo.replace(/^No se agregó a nadie: /, ''))}. Vuelva a cargar la página para ver la espera de ahora.` : 'No se pudo guardar; intente de nuevo.', true);
      });
    }

    /* ----- Paso 4 · confirmar ----- */
    /* Quien arma el grupo ya no elige instructor ni confirma (ajustes del equipo, 25/10/2026): el grupo se crea o se guarda
       por confirmar, sin persona instructora; la asigna, y confirma el grupo, el área de Instructores y Capacitación en la
       ficha del grupo. Lo que le falta para confirmarse, como lo pediría la base (apd.grupo_cambio: datos_para_confirmar). */
    function faltaParaConfirmar() {
      const cc = c();
      const falta = [];
      const n = total();
      if (!inicio) falta.push('la semana');
      else if (razon(inicio)) falta.push('otra semana');
      if (n < cc.cupo_minimo) falta.push(cc.cupo_minimo - n === 1 ? '1 persona más' : `${cc.cupo_minimo - n} personas más`);
      return falta;
    }
    function pintaResumen() {
      const cc = c();
      if (!cc) return;
      const n = total();
      const fin = inicio ? finDe(inicio) : null;
      const borrador = { tipo_acreditacion: curso()[0], modalidad: curso()[1], fecha_inicio: inicio, integracion: integracion(), organizacion_id: integracion() === 'especifico' ? (gExistente ? gExistente.organizacion_id : orgDeElegidas()) : null };
      const titulo = el('span', { class: 'grupo-titulo' }, [el('span', { class: 'grupo-nombre', texto: APD.nombreGrupo(borrador, datos) }),
        el('span', { class: 'grupo-folio mono', texto: gExistente ? gExistente.folio : `${P.siguienteFolioGrupo(datos)} (lo asigna el sistema al guardar)` })]);
      $('[data-resumen]').replaceChildren(separa(APD.datosLista([
        ['Grupo', titulo],
        ['Curso', APD.cursoLargo(...curso())],
        ['Semana', inicio ? (dur() > 1 ? `Del ${fechaLarga(inicio)} al ${fechaLarga(fin)}` : `El ${fechaLarga(inicio)}`) : 'Sin elegir'],
        // La hora es fija (decisión de Liber del 24/10/2026): se muestra como dato, no se elige
        ['Horario', `De ${hm(horaEntrada)} a ${hm(horaSalida)}${dur() > 1 ? ', de lunes a viernes' : ''}`],
        ['Lugar del curso', APD.lugarCurso(datos)],
        [APD.diaFinal(cc) === 'Examen' ? 'Examen' : 'Examen final', inicio ? `El ${fechaLarga(fin)} · ${APD.lugarExamen(datos)}` : `El último día del curso · ${APD.lugarExamen(datos)}`],
        ['Personas', `${n} de ${cc.cupo_maximo}${xG && elegidas().length ? ` (${plural(elegidas().length, 'nueva', 'nuevas')})` : ''}${n > cc.cupo_maximo ? ` · sobran ${n - cc.cupo_maximo}` : ''}`],
        ['Tipo de grupo', gExistente ? xG.integracion : integracion() === 'especifico' ? `Sólo de ${(elegidas()[0] || {}).organizacion || 'una institución de gobierno'}` : 'Combinado'],
        ['Persona instructora', gExistente && gExistente.instructor ? P.nombreInstructor(gExistente.instructor) : 'La asigna el área de Instructores y Capacitación']
      ])));
      // Cómo queda al guardarlo: siempre por confirmar (lo confirma Capacitación) y, si le falta algo, qué
      const falta = confirmadoYa ? [] : faltaParaConfirmar();
      const queda = $('[data-queda]');
      const crear = $('[data-armar="crear"]');
      if (confirmadoYa) {
        queda.replaceChildren(estado('Ya está confirmado', 'ok'), el('p', { texto: 'Las personas que agregue verán en «Mis trámites» la fecha, la hora y el lugar.' }));
        crear.textContent = 'Agregar al grupo';
      } else {
        const capacitacion = gExistente && gExistente.instructor ? 'el área de Instructores y Capacitación lo confirma' : 'el área de Instructores y Capacitación le asigna la persona instructora y lo confirma';
        queda.replaceChildren(estado(gExistente ? 'Sigue por confirmar' : 'Se crea por confirmar', 'pend'),
          el('p', { texto: falta.length
            ? `Le falta: ${y(falta)}; después, ${capacitacion}.`
            : `Listo de su parte: ahora ${capacitacion}.` }));
        crear.textContent = gExistente ? 'Guardar los cambios' : 'Crear el grupo';
      }
    }

    /* ----- Lo elegido hasta ahora y el resumen de cada paso hecho ----- */
    function pintaEleccion() {
      const caja = $('[data-eleccion]');
      const partes = [clave ? APD.cursoLargo(...curso()) : '', paso > 2 && inicio ? nombreSemana(inicio) : '', paso > 3 ? plural(total(), 'persona', 'personas') : ''].filter(Boolean);
      caja.hidden = paso === 1 || !partes.length;
      caja.replaceChildren(...(caja.hidden ? [] : [APD.lineaDatos(partes)]));
    }
    /* ----- Paso 1: los grupos del curso elegido que todavía reciben personas (decisión de Liber del 14/12/2026: se avisa y
       se ofrece llenarlos antes de abrir otro, sin impedir el grupo nuevo). No aplica al completar un grupo que ya existe. */
    function pintaAbiertos() {
      const caja = $('[data-abiertos]');
      // El que está más cerca del mínimo, primero: es el que conviene llenar (16/12/2026)
      const faltan = (x) => Math.max(0, x.g.cupo_minimo - x.n);
      const lista = clave && !gExistente ? abiertosDe(...curso()).sort((a, b) => faltan(a) - faltan(b)) : [];
      caja.hidden = !lista.length;
      caja.replaceChildren();
      if (!lista.length) return;
      // Con un combinado con lugares no se abre otro combinado (decisión de Liber del 17/12/2026; la base:
      // combinado_con_lugares): sólo el grupo propio de una institución de gobierno
      const comb = lista.some((x) => x.g.integracion === 'combinado');
      FormKit.aviso(caja, comb ? { tono: 'advertencia',
        titulo: 'Primero complete el grupo combinado de este curso',
        texto: [el('p', { texto: 'Mientras tenga lugares no se abre otro grupo combinado: agregue ahí a las personas. Sólo puede abrir un grupo propio de una institución de gobierno.' }),
          el('ul', { class: 'arm-tab-abiertos' }, lista.map((x) => itemAbierto(x)))] } : { tono: 'neutro',
        titulo: lista.length === 1 ? 'Ya hay un grupo de este curso que recibe personas' : `Ya hay ${lista.length} grupos de este curso que reciben personas`,
        texto: [el('p', { texto: 'Antes de abrir uno nuevo, conviene llenarlos. Si de todos modos necesita otro, toque «Siguiente».' }),
          el('ul', { class: 'arm-tab-abiertos' }, lista.map((x) => itemAbierto(x)))] });
    }
    // El combinado del curso que todavía recibe personas y tiene lugares (el primero por fecha), si hay
    const combinadoAbierto = () => (clave && !gExistente ? abiertosDe(...curso()).find((x) => x.g.integracion === 'combinado') || null : null);
    function pintaTodo() {
      pintaAbiertos();
      if (!clave) { pintaPanel(); return; }
      pintaCalendario();
      pintaElegida();
      pintaCuenta(false);
      pintaIntegracion();
      pintaSuGrupo();
      pintaResumen();
      pintaEleccion();
      pintaPanel();
    }

    /* ----- Panel «Grupo en preparación» (escritorio, DIAGNOSTICO 4.4): lo elegido, el cupo y los botones del paso, que
       pulsan los de abajo del paso (hacen y revisan lo mismo). Con el panel fijo, los de abajo no se ven: un solo lugar
       para «Siguiente» (app/apd.css; decisión de Liber del 14/12/2026). Sin lista de elegidas: repetía las casillas. ----- */
    const panel = panelFuera || $('[data-panel-grupo]');
    function pintaPanel() {
      const cc = c();
      const pares = [['Curso', clave ? APD.cursoLargo(...curso()) : 'Sin elegir']];
      if (clave) {
        pares.push(['Semana', inicio ? (dur() > 1 ? APD.semanaLarga(inicio, finDe(inicio), { mayuscula: true }) : fechaLarga(inicio, { mayuscula: true })) : (gExistente ? 'Sin semana todavía' : 'Sin elegir')]);
        pares.push(['Horario', `De ${hm(horaEntrada)} a ${hm(horaSalida)}${dur() > 1 ? ', de lunes a viernes' : ''}`]);
        if (paso >= 3) pares.push(['Tipo de grupo', gExistente ? xG.integracion : integracion() === 'especifico' ? `Sólo de ${(elegidas()[0] || {}).organizacion || 'una institución de gobierno'}` : 'Combinado']);
      }
      $('[data-panel-datos]', panel).replaceChildren(...pares.flatMap(([etq, valor]) => [el('dt', { texto: etq }), el('dd', { texto: valor })]));
      // El cupo y las elegidas, desde «Quiénes van»
      const conPersonas = Boolean(cc) && paso >= 3;
      const cupo = $('[data-panel-cupo]', panel);
      cupo.hidden = !conPersonas;
      if (conPersonas) {
        cupo.replaceChildren(medidorCupo(total(), cc.cupo_minimo, cc.cupo_maximo));
      }
      // Los botones: los del paso que se ve
      const actual = pasos[paso - 1];
      const real = actual && actual.querySelector('[data-accion="siguiente"], [data-accion="enviar"]');
      $('[data-panel-siguiente]', panel).textContent = real ? real.textContent : 'Siguiente';
      $('[data-panel-atras]', panel).hidden = paso === 1;
    }

    $('[data-panel-siguiente]', panel).addEventListener('click', () => {
      const b = pasos[paso - 1] && pasos[paso - 1].querySelector('[data-accion="siguiente"], [data-accion="enviar"]');
      if (b) b.click();
    });
    $('[data-panel-atras]', panel).addEventListener('click', () => {
      const b = pasos[paso - 1] && pasos[paso - 1].querySelector('[data-accion="atras"]');
      if (b) b.click();
    });

    /* ----- La dirección: ?curso=&mes=&semana=&paso= (y ?grupo=) ----- */
    function direccion() {
      const q = new URLSearchParams();
      if (gExistente) q.set('grupo', gExistente.folio);
      else if (sTramite) q.set('tramite', sTramite.folio);
      else if (clave) q.set('curso', clave);
      if (clave && mes) q.set('mes', mes);
      if (clave && inicio) q.set('semana', inicio);
      q.set('paso', String(paso));
      return `${location.pathname}?${q.toString()}`;
    }
    // La entrada del historial de cada paso la pone el estándar (1.6.2, C4-05: «Atrás» del navegador regresa un paso);
    // aquí sólo se escribe la dirección de esa entrada, sin quitarle lo que guardó el estándar
    function recuerda() {
      // En el tablero la dirección se queda como está (sin ?paso=): recargar sigue en el tablero
      if (!armando) return;
      const url = direccion();
      if (url === `${location.pathname}${location.search}`) return;
      history.replaceState({ ...(history.state && typeof history.state === 'object' ? history.state : {}), paso }, '', url);
    }

    /* ----- Lo que impide pasar de un paso al siguiente (además de lo que valida el estándar) ----- */
    const pasos = $$('[data-paso]', form);
    function impide(i) {
      if (i === 1) {
        if (!inicio && !(gExistente && !gExistente.fecha_inicio)) return { campo: 'fecha_inicio', mensaje: 'Elija una semana libre en el calendario: toque «Libre» en la semana que quiere.' };
        const r = !confirmadoYa && inicio && razon(inicio);
        if (r) return { campo: 'fecha_inicio', mensaje: `Esa semana ya no se puede: ${r.texto}. Elija otra.` };
      }
      if (i === 2) {
        const cc = c();
        const n = total();
        if (!gExistente && n < 1) return { aviso: ['Elija a quién va', 'Marque la casilla junto al nombre de al menos una persona. El grupo se confirma con al menos 5.'] };
        if (confirmadoYa && !elegidas().length) return { aviso: ['Elija a quién agregar', 'Marque la casilla junto al nombre de cada persona que quiere agregar al grupo.'] };
        if (n > cc.cupo_maximo) return { aviso: ['Eligió más personas de las que caben', `Un grupo recibe hasta ${cc.cupo_maximo}; ${xG ? `ya tiene ${xG.n} y ` : ''}eligió ${elegidas().length}. Quite ${plural(n - cc.cupo_maximo, 'persona', 'personas')}.`] };
        if (integracion() === 'especifico' && !gExistente && !deGobierno(orgDeElegidas())) return { campo: 'integracion', mensaje: 'Un grupo propio es sólo de una institución de gobierno, con toda su gente. Elija «Combinado» o quite a quien no sea de esa institución.' };
        const ab = integracion() === 'combinado' && combinadoAbierto();
        if (ab) return { campo: 'integracion', mensaje: `El grupo combinado ${ab.g.folio} todavía tiene ${plural(ab.lugar, 'lugar libre', 'lugares libres')}: agregue ahí a estas personas. Mientras tenga lugares, sólo se abre un grupo propio de una institución de gobierno.` };
      }
      return null;
    }
    function muestraImpide(i, f) {
      if (f.aviso) {
        const caja = $('[data-error-personas]');
        if (!elegidas().length) for (const x of filas) x.k.closest('.plan-persona').classList.add('falta-marcar');
        APD.pintaAviso(caja, 'error', f.aviso[0], f.aviso[1], true);
        return;
      }
      // La semana: el campo del primer día no se ve (lo llena el calendario), así que el mensaje va junto al calendario
      if (f.campo === 'fecha_inicio') { diga(f.mensaje); estadoCal.tabIndex = -1; estadoCal.focus(); return; }
      inst.marcaError(f.campo, f.mensaje);
      inst.ctx.muestraResumen(pasos[i], [f]);
    }
    // Antes que el módulo pasos (fase de captura): «Siguiente» y la barra revisan lo de cada paso que se deja atrás
    function antesDeAvanzar(e, destino) {
      const actual = FormKit.pasos.actual();
      if (destino <= actual) return;
      for (let i = actual; i < destino; i++) {
        const f = impide(i);
        if (!f) continue;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (i !== actual) FormKit.pasos.ir(i);
        muestraImpide(i, f);
        return;
      }
    }
    form.addEventListener('click', (e) => {
      const b = e.target.closest('[data-accion="siguiente"]');
      if (!b || !form.contains(b)) return;
      // Pantalla corta: «Guardar» revisa el paso y guarda sin pasar por «Confirmar» (16/12/2026)
      if (corto) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const i = FormKit.pasos.actual();
        // «Guardar la semana» sin semana elegida no guarda nada: se pide (un grupo sin semana puede seguir así sólo al
        // agregar personas)
        const f = corto === 'semana' && !inicio ? { campo: 'fecha_inicio', mensaje: 'Elija una semana libre en el calendario: toque «Libre» en la semana que quiere.' } : impide(i);
        if (f) { muestraImpide(i, f); return; }
        // Cambiar la semana no agrega a nadie: las propuestas del paso 3 no se guardan
        if (corto === 'semana') for (const x of filas) x.k.checked = false;
        // El estándar sólo envía desde el último paso: se pasa a «Confirmar» sin foco ni historial (si algo falta al
        // guardar, ahí se ve qué) y se guarda
        FormKit.pasos.ir(pasos.length - 1, { foco: false, historial: false });
        $('[data-armar="crear"]').click();
        return;
      }
      antesDeAvanzar(e, FormKit.pasos.actual() + 1);
    }, true);
    $('[data-barra]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-ir]');
      if (b) antesDeAvanzar(e, Number(b.dataset.ir));
    }, true);
    for (const x of document.querySelectorAll('.falta-marcar')) x.classList.remove('falta-marcar');

    /* ----- Guardar ----- */
    let accion = 'crear';
    // Salir a mitad pierde lo elegido: el navegador lo advierte mientras haya algo sin guardar (auditoría 2026-10-19, B5-02)
    window.addEventListener('beforeunload', (e) => { if (sinGuardar) { e.preventDefault(); e.returnValue = ''; } });
    const botones = $$('[data-armar]');
    // Cada botón dice qué acción guarda. Mientras guarda, ninguno vuelve a guardar: desde la 1.9.0 el estándar ocupa los dos
    // (P157, F3 M6); esta guarda en captura queda porque aquí además se elige la acción antes de enviar
    for (const b of botones) b.addEventListener('click', (e) => { if (b.getAttribute('aria-disabled') === 'true') { e.preventDefault(); e.stopImmediatePropagation(); return; } accion = b.dataset.armar; }, true);
    const avisoFalta = $('[data-falta]');
    const inst = FormKit.iniciar(form, {
      enviar(payload) {
        avisoFalta.hidden = true;
        const d = payload.datos;
        const ini = (V().isoDeDma(d.fecha_inicio || '') || d.fecha_inicio || inicio || null);
        const cc = c();
        const n = total();
        const falta = [];
        const r = !confirmadoYa && ini && razon(ini);
        if (r) { inst.marcaError('fecha_inicio', `Esa semana no se puede: ${r.texto}.`); falta.push(`otra semana: ${r.texto}`); }
        if (!gExistente && n < 1) falta.push('al menos una persona');
        if (confirmadoYa && !elegidas().length) falta.push('al menos una persona que agregar');
        if (n > cc.cupo_maximo) falta.push(`quitar ${plural(n - cc.cupo_maximo, 'persona', 'personas')}: el grupo recibe hasta ${cc.cupo_maximo}`);
        const esp = integracion() === 'especifico' && !gExistente;
        if (esp && !deGobierno(orgDeElegidas())) falta.push('que todas las elegidas sean de la misma institución de gobierno, o un grupo combinado');
        if (falta.length) {
          avisoFalta.hidden = false;
          avisoFalta.replaceChildren();
          FormKit.aviso(avisoFalta, { tono: 'bloqueo', titulo: gExistente ? 'No se guardó el grupo' : 'No se creó el grupo',
            texto: [el('p', { texto: 'Falta:' }), el('ul', { class: 'lista-obs' }, falta.map((t) => el('li', { texto: mayus(t) })))], foco: true });
          return Promise.resolve({ rechazado: true });
        }
        const libera = APD.ocupa(botones.filter((b) => !b.matches('[data-accion="enviar"]')));
        // Un segundo grupo de una organización que ya tiene el suyo: se pregunta antes (decisión 2, 2026-10-19)
        const suyo = esp ? suGrupo() : null;
        const sigue = !suyo ? Promise.resolve(true) : FormKit.confirma(botones.find((b) => b.dataset.armar === accion) || botones[0], {
          titulo: `¿Crear otro grupo de ${(elegidas()[0] || {}).organizacion}?`,
          consecuencias: [`Ya tiene el grupo ${suyo.g.folio}, con ${suyo.n} de ${suyo.g.cupo_maximo}, que recibe personas.`,
            `Con dos grupos de la misma organización, ninguno llega al mínimo. Para agregarlas a ese grupo, elija «No» y use «Agregarlas a ${suyo.g.folio}» en el paso 3.`],
          si: 'Sí, crear otro grupo', no: 'No' });
        // La hora de entrada es la del curso (parámetro curso_hora_entrada; decisión de Liber del 24/10/2026)
        return sigue.then((si) => (si ? guarda({ ini, hora: String(horaEntrada).slice(0, 5), tipoGrupo: integracion() }) : { rechazado: true }))
          .finally(() => { if (libera) libera(); });
      },
      alEnviar(r) { if (r && r.rechazado) return; termina(r); },
      alFallar(err) { if (APD.muestraRechazo(err, form)) return; const a = $('[data-estado-envio] .aviso-texto', form); if (err && err.mensaje && a) a.textContent = err.mensaje; }
    });
    // Pestañas desde 1024 px (app/escritorio.js): «Ya terminaron» se ve abierto en su pestaña
    const pes = APD_ESCRITORIO.pestanas($('[data-pestanas]'), { alCambiar: (t, en) => { if (en && t.id === 'pe-terminados') $('[data-terminados]').open = true; } });

    /* Los eventos de siempre, en orden (la base hace lo mismo en una transacción), como lo haría la API (auditoría «intentar
       romperlo», F3 A1): el folio de un grupo nuevo se calcula al guardar, con lo guardado más reciente, y la creación
       lleva un id propio; después se lee lo que quedó. */
    function guarda({ ini, hora, tipoGrupo }) {
      const folios = elegidas().map((x) => x.s.folio);
      const por = P.REVISORA.usuario;
      let id = gExistente ? gExistente.id : null;
      return P.guardaGrupoComprobado({
        // Un grupo que ya existe: sigue como estaba (otra pestaña pudo confirmarlo o cancelarlo)
        antes: (d1) => {
          // La semana se vuelve a revisar con lo guardado más reciente (auditoría 2026-12-12, C4-01): otra pestaña pudo
          // ocuparla mientras se elegían las personas
          const r = !confirmadoYa && ini ? P.razonNoInicio(d1, ...curso(), ini, gExistente ? gExistente.id : undefined) : null;
          if (r) return `esa semana ya no se puede: ${r.texto}`;
          // Otra pestaña pudo abrir un combinado del curso mientras tanto (la base: combinado_con_lugares; 17/12/2026)
          if (!gExistente && tipoGrupo === 'combinado') {
            const [t, m] = curso();
            const ab = P.grupos(d1).find((x) => x.g.tipo_acreditacion === t && x.g.modalidad === m && x.g.integracion === 'combinado' && recibePersonas(x) && x.lugar > 0);
            if (ab) return `ya hay un grupo combinado de este curso con lugares, ${ab.g.folio}: agregue ahí a las personas`;
          }
          if (!gExistente) return null;
          const g1 = d1.grupo.find((x) => x.id === gExistente.id);
          return !g1 ? 'el grupo ya no existe' : g1.estado !== gExistente.estado ? `el grupo ya está «${P.grupo(d1, g1).situacion.texto}»` : null;
        },
        eventos: (d1) => {
          const lista = [];
          if (gExistente) { if (folios.length) lista.push({ tipo: 'agregar', grupo_id: id, folios, por }); } else {
            const folio = P.siguienteFolioGrupo(d1);
            id = `prueba-grupo:${folio}:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
            lista.push({ tipo: 'crear', grupo_id: id, folio, tipo_acreditacion: curso()[0], modalidad: curso()[1], integracion: tipoGrupo, organizacion_id: tipoGrupo === 'especifico' ? orgDeElegidas() : null, folios, por });
          }
          // Sin semana (un grupo que ya existe y sigue sin ella) no se propone nada: sólo se agregan personas. La persona
          // instructora y la confirmación son del área de Instructores y Capacitación (25/10/2026)
          if (!confirmadoYa && ini) lista.push({ tipo: 'proponer', grupo_id: id, fecha_inicio: ini, hora_entrada: hora, por, perfil: 'revision_cotejo' });
          return lista;
        },
        comprueba: (d2, d1) => {
          const g = d2.grupo.find((x) => x.id === id);
          if (!g) return 'otra pestaña creó un grupo con el mismo folio al mismo tiempo';
          // A un grupo que ya existe: si no entró nadie de las elegidas, no se guarda nada y se dice quién y por qué (F3 M1)
          if (gExistente && folios.length) {
            const antes = activasEn(d1, id);
            if (!folios.some((f) => activasEn(d2, id).has(f) && !antes.has(f))) return `No se agregó a nadie: ${porQueNoEntraron(d2, g, folios)}`;
          }
          // Un grupo nuevo sin nadie (otra pestaña les dio grupo al mismo tiempo) no se crea (C4-01)
          if (!gExistente && !folios.some((f) => activasEn(d2, id).has(f))) return `no quedó nadie en el grupo: ${porQueNoEntraron(d2, g, folios)}`;
          if (!ini || confirmadoYa || g.fecha_inicio === ini) return null;
          const r = P.razonNoInicio(d2, ...curso(), ini, id);
          return r ? `esa semana ya no se puede: ${r.texto}` : 'la fecha propuesta no se guardó';
        }
      }).then(({ datos: d2, antes: d1 }) => {
        const g = d2.grupo.find((x) => x.id === id);
        // Las elegidas que de verdad entraron (otra pestaña pudo darles grupo en ese momento): el aviso lo dice
        const previas = activasEn(d1, id);
        const dentro = activasEn(d2, id);
        return { g, entraron: folios.filter((f) => dentro.has(f) && !previas.has(f)), fuera: folios.filter((f) => !dentro.has(f)) };
      }, (e) => Promise.reject(e && e.motivo ? APD.rechazo(gExistente ? 'No se guardó el grupo' : 'No se creó el grupo',
        `${mayus(e.motivo)}. No se guardó nada; lo que eligió sigue aquí.`,
        { href: location.pathname.split('/').pop() + location.search, texto: 'Volver a cargar «Grupos»' }, 'conflicto') : e));
    }
    // Al terminar: un grupo nuevo regresa a «Grupos programados» con su aviso y su fila resaltada; uno que ya existía, a su
    // ficha. Recargar o volver con «Atrás» no repite lo guardado.
    function termina({ g, entraron, fuera }) {
      sinGuardar = false;
      try { sessionStorage.removeItem(CLAVE_ELEGIDAS); } catch (e) { /* sin almacenamiento */ }
      const no = fuera.length ? `&no=${fuera.map(encodeURIComponent).join(',')}` : '';
      if (!gExistente) { location.replace(conP(`grupos.html?curso=${clave}&hecho=creado&a=${encodeURIComponent(g.folio)}${no}`)); return; }
      const hecho = entraron.length && (confirmadoYa || (g.fecha_inicio || null) === (gExistente.fecha_inicio || null)) ? 'agregadas' : 'propuesto';
      location.replace(`${ficha(g.folio)}&hecho=${hecho}&n=${entraron.length}${no}`);
    }

    /* ----- Arranque del paso a paso ----- */
    construyePersonas(true);
    // El paso de la dirección, sin pasar de lo que ya se puede (sin curso, el 1; sin semana, el 2; …)
    const pedidoPaso = Number(params.get('paso')) || (gExistente ? (gExistente.fecha_inicio || confirmadoYa ? 3 : 2) : clave && params.get('semana') ? 2 : 1);
    let alcanza = 1;
    if (clave) { alcanza = 2; if (!impide(1)) { alcanza = 3; if (!impide(2)) alcanza = 4; } }
    paso = Math.max(1, Math.min(4, pedidoPaso, alcanza));
    pintaTodo();
    if (avisoSemana) diga(avisoSemana);
    form.addEventListener('formkit:paso', (e) => {
      const nuevo = e.detail.indice + 1;
      const cambia = nuevo !== paso;
      paso = nuevo;
      pintaEleccion();
      if (paso === 4) pintaResumen();
      pintaPanel();
      if (cambia) recuerda();
    });
    // El paso de la dirección al cargar (o al recargar), en la misma entrada del historial: se avanza con las reglas de
    // «Continuar» y se detiene en el primer paso que le falte algo
    if (paso > 1) {
      const pide = paso;
      let i = 1;
      while (i < pide && !impide(i - 1)) i++;
      FormKit.pasos.ir(i - 1, { historial: false });
      history.replaceState({ ...(history.state && typeof history.state === 'object' ? history.state : {}), formkitPaso: FormKit.pasos.actual() }, '');
    }
    recuerda();

    /* ----- Todos los grupos (decisión de Liber del 14/12/2026): «Reciben personas» (por confirmar y confirmados que todavía
       reciben), «En curso» (también los que terminaron y falta cerrar, y los confirmados que ya no reciben) y «Terminados»,
       con el curso en su columna ----- */
    pintaTablero();
    pintaProgramados();
    avisoHecho();
    preparaAvisoNuevo();

    /* ----- «¿Seguro que quiere armar un grupo nuevo?» (pedido de Liber del 21/12/2026) -----
       Al tocar «Nuevo grupo» en el tablero, si un curso tiene personas listas para grupo y grupos que todavía las reciben
       con lugares libres, se dicen esos grupos con sus lugares, cuántas de las que esperan caben y su botón para
       agregarlas. «Sí, armar un grupo nuevo» sigue al paso a paso; «Volver sin cambios» cierra. Sin esos grupos, «Nuevo
       grupo» abre el paso a paso directo. */
    function preparaAvisoNuevo() {
      const boton = $('[data-nuevo-grupo]');
      const dlg = $('#dlg-nuevo-grupo');
      if (!arma || armando || !dlg) return;
      const conLugar = P.CURSOS.flatMap(([t, m]) => {
        const esperan = P.enEspera(datos, t, m).length;
        return esperan ? abiertosDe(t, m).map((x) => ({ x, esperan })) : [];
      });
      if (!conLugar.length) return;
      const libres = conLugar.reduce((n, { x }) => n + x.lugar, 0);
      $('[data-dlg-nuevo-texto]', dlg).textContent = conLugar.length === 1
        ? `Todavía tiene un grupo con ${plural(libres, 'lugar libre', 'lugares libres')} para personas que esperan grupo:`
        : `Todavía tiene ${conLugar.length} grupos con ${plural(libres, 'lugar libre', 'lugares libres')} para personas que esperan grupo:`;
      $('[data-dlg-nuevo-lista]', dlg).replaceChildren(...conLugar.map(({ x, esperan }) => {
        const { g } = x;
        const caben = Math.min(esperan, x.lugar);
        const sig = siguienteDe(x);
        return el('li', { 'data-grupo': g.folio }, [
          el('p', { class: 'arm-dlg-grupo' }, [el('span', { class: 'mono', texto: g.folio }), ` · ${APD.cursoLargo(g.tipo_acreditacion, g.modalidad)}`]),
          el('p', { class: 'arm-dlg-datos', texto: `${semanaDe(g)} · ${x.n} de ${g.cupo_maximo} · ${plural(x.lugar, 'lugar libre', 'lugares libres')}` }),
          el('p', { class: 'arm-dlg-caben', texto: esperan <= x.lugar
            ? `${esperan === 1 ? 'Cabe la persona' : `Caben las ${esperan} personas`} de este curso que esperan grupo.`
            : `Caben ${caben} de las ${esperan} personas de este curso que esperan grupo.` }),
          el('a', { class: 'btn btn-secundario btn-chico', href: sig.href, 'aria-label': `${sig.texto}: ${x.calculado} · ${g.folio}`, texto: sig.texto })
        ]);
      }));
      // Con un combinado con lugares, en su curso sólo se abre un grupo propio de una institución de gobierno (17/12/2026)
      const comb = conLugar.some(({ x }) => x.g.integracion === 'combinado');
      const nota = $('[data-dlg-nuevo-nota]', dlg);
      nota.hidden = !comb;
      nota.textContent = 'Mientras un grupo combinado tenga lugares, en su curso sólo se puede abrir un grupo propio de una institución de gobierno.';
      $('[data-dlg-nuevo-si]', dlg).href = boton.href;
      boton.addEventListener('click', (e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
        e.preventDefault();
        if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
        // El foco, en la salida segura («Volver sin cambios»), como en FormKit.confirma
        $('[data-cierra-dialogo]', dlg).focus();
      });
    }

    function tabla(lista, rotulo) {
      return el('div', { class: 'tabla-marco', 'data-tabla': '', 'data-clave': 'grupo' }, [
        el('table', { class: 'tabla tabla-bandeja arm-tabla' }, [
          el('caption', { class: 'solo-lector', texto: rotulo }),
          el('thead', {}, [el('tr', {}, ['Grupo', 'Semana', 'Personas', 'Situación', 'Lo que falta'].map((h) => el('th', { scope: 'col', texto: h }))
            .concat([el('th', { scope: 'col', texto: 'Lo que sigue' })]))]),
          el('tbody', {}, lista.map((x) => filaProgramado(x)))
        ])
      ]);
    }
    function pintaProgramados() {
      const porFecha = (a, b) => String(a.g.fecha_inicio || '9999').localeCompare(String(b.g.fecha_inicio || '9999')) || a.g.folio.localeCompare(b.g.folio);
      const activos = todos.filter((x) => ACTIVOS.includes(x.g.estado)).sort(porFecha);
      const reciben = activos.filter(recibePersonas);
      const enCurso = activos.filter((x) => !recibePersonas(x));
      // Arriba de todo, los que reciben personas (decisión de Liber del 17/12/2026): se completan antes de abrir otro grupo
      if (!arma) {
        $('[data-titulo-reciben]').textContent = 'Grupos que reciben personas';
        $('[data-bajada-reciben]').textContent = 'Por confirmar y confirmados que todavía reciben personas, con sus lugares libres.';
      }
      const conLugar = reciben.filter((x) => x.lugar > 0);
      $('[data-bajada-reciben]').hidden = arma && !conLugar.length;
      // Mientras un grupo tenga lugares, «Nuevo grupo» se ve secundario: lo primero es completarlo
      $('[data-nuevo-grupo]').classList.toggle('btn-primario', !conLugar.length);
      $('[data-nuevo-grupo]').classList.toggle('btn-secundario', Boolean(conLugar.length));
      $('[data-programados="reciben"]').replaceChildren(reciben.length ? tabla(reciben, 'Grupos que reciben personas')
        : el('p', { class: 'texto-gris', texto: arma ? 'Ningún grupo recibe personas por ahora. Use «Nuevo grupo».' : 'Ningún grupo recibe personas por ahora.' }));
      const tEnCurso = $('#pe-en-curso');
      tEnCurso.textContent = `${tEnCurso.dataset.pestanaCuenta} (${enCurso.length})`;
      $('[data-programados="en-curso"]').replaceChildren(enCurso.length ? tabla(enCurso, 'Grupos en curso') : el('p', { class: 'texto-gris', texto: 'Ningún grupo está en curso.' }));
      if (FormKit.tabla && FormKit.tabla.inicia) FormKit.tabla.inicia();
      for (const m of $$('[data-programados] [data-tabla]')) m.dispatchEvent(new CustomEvent('formkit:tabla'));

      /* Grupos que ya terminaron: concluidos y cancelados, de los cuatro cursos */
      const hechos = todos.filter((x) => ['concluido', 'cancelado'].includes(x.g.estado));
      $('[data-terminados]').hidden = !hechos.length;
      $('[data-sin-terminados]').hidden = Boolean(hechos.length);
      const tabT = $('#pe-terminados');
      tabT.textContent = `${tabT.dataset.pestanaCuenta} (${hechos.length})`;
      $('[data-terminados-titulo]').textContent = `Grupos que ya terminaron · ${hechos.length}`;
      $('[data-terminados-lista]').replaceChildren(...hechos.map((x) => el('li', { class: 'plan-terminado', 'data-grupo': x.g.folio }, [
        APD.grupoTitulo(x.g, datos), estado(x.situacion.texto, x.situacion.tono),
        el('a', { class: 'btn-enlace', href: ficha(x.g.folio), 'aria-label': `Ver el grupo ${x.calculado} · ${x.g.folio}`, texto: 'Ver' })
      ])));
    }

    /* ----- El tablero por curso (decisión de Liber del 14/12/2026): quién está lista para grupo (con factura), quién espera
       su factura (sin ella no entra a un grupo: decisión D5 del 13/12/2026) y qué grupos del curso todavía reciben
       personas, con sus lugares libres y lo que sigue ----- */
    function pintaTablero() {
      const alerta = APD.parametro(datos, 'dias_alerta_espera') || 15;
      $('[data-tablero]').replaceChildren(...P.CURSOS.map(([t, m]) => {
        const k = P.claveCurso(t, m);
        const cc = APD.curso(datos, t, m);
        const lista = P.enEspera(datos, t, m);
        const sinFactura = datos.solicitud.filter((s) => s.estado === 'lista_para_curso' && !s.factura_id && s.tipo_acreditacion === t && s.modalidad === m).length;
        const larga = lista.length ? Math.max(...lista.map((x) => x.dias)) : 0;
        const abiertos = abiertosDe(t, m);
        const id = `t-tab-${k}`;
        const cifras = [['Listas para grupo', String(lista.length)], ['Esperan su factura', String(sinFactura)]];
        if (lista.length) cifras.push(['Espera más larga', plural(larga, 'día', 'días')]);
        const hijos = [el('h4', { class: 'arm-tab-curso', id, texto: APD.cursoLargo(t, m) }),
          el('dl', { class: 'arm-tab-cifras' }, cifras.map(([dt, dd]) => el('div', { 'data-cifra': dt === 'Espera más larga' && larga >= alerta ? 'alerta' : null }, [el('dt', { texto: dt }), el('dd', { texto: dd })])))];
        // Sólo las personas (decisión de Liber del 16/12/2026): los grupos salen una vez, en «Grupos por completar» u «Otros grupos», y se crean
        // con «Nuevo grupo»
        const falta = cc.cupo_minimo - lista.length;
        const libres = abiertos.reduce((n, x) => n + x.lugar, 0);
        hijos.push(abiertos.length
          ? el('p', { class: 'arm-tab-nota' }, [`${abiertos.length === 1 ? '1 grupo de este curso tiene' : `${abiertos.length} grupos de este curso tienen`} ${plural(libres, 'lugar libre', 'lugares libres')}: `,
            el('a', { href: '#programados', texto: abiertos.length === 1 ? 'complétalo primero' : 'complétalos primero' }), '.'])
          : el('p', { class: 'arm-tab-nota', texto: `Ningún grupo recibe personas.${falta > 0 ? ` ${falta === 1 ? 'Falta 1 persona' : `Faltan ${falta} personas`} para el mínimo de un grupo (${cc.cupo_minimo}).` : ''}` }));
        return el('section', { class: 'tarjeta arm-tab', 'aria-labelledby': id, 'data-tablero-curso': k }, hijos);
      }));
    }
    // Un grupo que todavía recibe personas: por confirmar (con o sin semana) o confirmado antes de empezar, con lugar
    function recibePersonas(x) { return x.g.estado === 'en_integracion' || x.recibe; }
    function abiertosDe(t, m) {
      return todos.filter((x) => x.g.tipo_acreditacion === t && x.g.modalidad === m && recibePersonas(x) && x.lugar > 0)
        .sort((a, b) => String(a.g.fecha_inicio || '9999').localeCompare(String(b.g.fecha_inicio || '9999')) || a.g.folio.localeCompare(b.g.folio));
    }
    // Lo que sigue con un grupo que recibe: elegir su semana si no tiene o ya pasó; si no, agregar personas
    function siguienteDe(x) {
      const { g } = x;
      const pasada = Boolean(g.fecha_inicio) && g.fecha_inicio <= hoy;
      if (g.estado === 'en_integracion' && (!g.fecha_inicio || pasada)) return { texto: pasada ? 'Elegir otra semana' : 'Elegir la semana', href: conP(`grupos.html?grupo=${encodeURIComponent(g.folio)}&paso=2`) };
      return { texto: 'Agregar personas', href: conP(`grupos.html?grupo=${encodeURIComponent(g.folio)}&paso=3`) };
    }
    /* La semana de un grupo con sus días (decisión de Liber del 21/12/2026): «Del lunes 21 al viernes 25 de diciembre de
       2026»; el de un día, «El martes 22 de diciembre de 2026» */
    function semanaDe(g) {
      if (!g.fecha_inicio) return 'Sin semana';
      const fin = APD.ultimoDia(datos, g);
      return fin && fin !== g.fecha_inicio ? APD.semanaLarga(g.fecha_inicio, fin, { mayuscula: true }) : `El ${fechaLarga(g.fecha_inicio)}`;
    }
    function itemAbierto(x) {
      const { g } = x;
      const semana = semanaDe(g);
      const faltaMin = g.cupo_minimo - x.n;
      const sit = g.estado === 'en_integracion' ? (faltaMin > 0 ? `Por confirmar · ${faltaMin === 1 ? 'falta 1' : `faltan ${faltaMin}`}` : 'Por confirmar') : x.situacion.texto;
      const sig = siguienteDe(x);
      return el('li', { 'data-grupo': g.folio }, [
        el('span', { class: 'arm-tab-grupo' }, [el('a', { class: 'mono', href: ficha(g.folio), 'aria-label': `${g.folio}: ver la ficha de ${x.calculado}`, texto: g.folio }),
          el('span', { texto: `${semana} · ${g.integracion === 'especifico' ? x.integracion.replace('De una organización · ', '') : 'Combinado'}` })]),
        el('span', { class: 'arm-tab-libres', texto: plural(x.lugar, 'lugar libre', 'lugares libres') }),
        estado(sit, g.estado === 'en_integracion' ? 'pend' : x.situacion.tono),
        el('a', { href: sig.href, 'aria-label': `${sig.texto}: ${x.calculado} · ${g.folio}`, texto: sig.texto })
      ]);
    }

    /* La fila de un grupo: folio con su ficha, semana, personas, situación, lo que falta y sus acciones */
    function filaProgramado(x) {
      const { g } = x;
      const integra = g.estado === 'en_integracion';
      // Con fecha, pero ya pasó: una propuesta que nadie confirmó o un grupo confirmado que no inició (P124; R4-04 y RI-07)
      const pasada = Boolean(g.fecha_inicio) && g.estado !== 'en_curso' && g.fecha_inicio <= hoy;
      // Confirmados y en curso: la situación según la fecha, la misma de la ficha (B2-02)
      const situacion = pasada && integra ? estado('Propuesta vencida', 'pend')
        : integra && !g.fecha_inicio ? estado('Sin semana', 'pend') : estado(x.situacion.texto, x.situacion.tono);
      const faltaMin = g.cupo_minimo - x.n;
      const falta = [];
      if (integra) {
        if (!g.fecha_inicio) falta.push('semana'); else if (pasada) falta.push('otra semana');
        if (faltaMin > 0) falta.push(faltaMin === 1 ? '1 persona' : `${faltaMin} personas`);
        // La persona instructora y la confirmación son del área de Instructores y Capacitación (25/10/2026)
        if (!g.instructor) falta.push('persona instructora');
      }
      // Un grupo confirmado que no inició ya no espera semana ni confirmación: se inicia o se cancela (B2-02)
      const noInicio = g.estado === 'confirmado' && g.fecha_inicio < hoy;
      const textoFalta = noInicio ? 'Iniciarlo o cancelarlo' : !integra ? '—' : falta.length ? mayus(y(falta)) : 'Nada: listo para confirmar';
      const nombre = `${x.calculado} · ${g.folio}`;
      /* Lo que sigue (decisión de Liber del 16/12/2026): un solo botón por grupo, el primero que le toca a este perfil, en el
         orden del trámite: la semana y las personas (quien arma los grupos), la persona instructora (Capacitación, con
         semana) y confirmar (Capacitación, sin nada pendiente). Si no le toca nada, «Ver» y quién sigue. */
      const enGrupos = (n) => conP(`grupos.html?grupo=${encodeURIComponent(g.folio)}&paso=${n}`);
      let sigue = null;
      let quien = '';
      if (integra) {
        const sinSemana = !g.fecha_inicio || pasada;
        if (sinSemana && arma) sigue = { texto: pasada ? 'Elegir otra semana' : 'Elegir la semana', href: enGrupos(2) };
        else if (faltaMin > 0 && x.lugar > 0 && arma && !sinSemana) sigue = { texto: 'Agregar personas', href: enGrupos(3) };
        else if (!sinSemana && !g.instructor && asigna) sigue = { texto: 'Asignar instructor', href: `${ficha(g.folio)}#t-confirmar` };
        else if (!falta.length && asigna) sigue = { texto: 'Confirmar', href: `${ficha(g.folio)}#t-confirmar`, principal: true };
        else if (faltaMin > 0 && arma) sigue = { texto: 'Agregar personas', href: enGrupos(3) };
        if (!sigue) quien = sinSemana || faltaMin > 0 ? 'Lo hace Atención de trámites' : 'Lo hace Capacitación';
      } else if (x.recibe && x.lugar > 0 && arma) sigue = { texto: 'Agregar personas', href: enGrupos(3) };
      if (soloLectura) quien = '';
      const accion = sigue
        ? el('a', { class: `btn ${sigue.principal ? 'btn-primario' : 'btn-secundario'} btn-chico`, href: sigue.href, 'aria-label': `${sigue.texto}: ${nombre}`, texto: sigue.texto })
        : el('a', { class: 'btn-enlace', href: ficha(g.folio), 'aria-label': `Ver el grupo ${nombre}`, texto: 'Ver' });
      const acciones = [accion].concat(quien ? [el('span', { class: 'arm-prog-quien texto-gris', texto: quien })] : []);
      const semana = semanaDe(g);
      return el('tr', { 'data-grupo': g.folio, 'data-situacion': g.estado }, [
        el('td', {}, [el('a', { class: 'btn-enlace mono', href: ficha(g.folio), 'aria-label': `${g.folio}: ver la ficha de ${x.calculado}`, texto: g.folio }),
          // El curso, debajo del folio con su tipo de grupo: la tabla junta los cuatro cursos (14/12/2026) sin una columna más
          el('span', { class: 'arm-prog-tipo', texto: `${APD.cursoLargo(g.tipo_acreditacion, g.modalidad)} · ${g.integracion === 'especifico' ? x.integracion.replace('De una organización · ', '') : 'Combinado'}` })]),
        el('td', { texto: semana }),
        el('td', { texto: `${x.n} de ${g.cupo_maximo}${x.lugar <= 0 ? ' · lleno' : recibePersonas(x) ? ` · ${plural(x.lugar, 'libre', 'libres')}` : ''}` }),
        el('td', {}, [situacion]),
        el('td', { texto: textoFalta }),
        el('td', { 'data-etiqueta-oculta': '' }, [el('div', { class: 'arm-prog-acciones' }, acciones)])
      ]);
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
      if (!z.recibe) return [quien, `el grupo ya no recibe personas («${z.situacion.texto}»)`];
      if (g.integracion === 'especifico' && (s.organizacion_id || null) !== g.organizacion_id) return [quien, 'no es de la organización del grupo'];
      return [quien, 'no se pudo agregar'];
    }
    function porQueNoEntraron(d, g, folios) {
      const porRazon = new Map();
      for (const f of folios) { const [quien, r] = porQueNo(d, g, f); porRazon.set(r, (porRazon.get(r) || []).concat([quien])); }
      return [...porRazon].map(([r, quienes]) => `${quienes.join(', ')}: ${r}`).join('; ');
    }
    /* ----- Aviso de lo que se acaba de hacer (llega en la dirección): crear, completar, confirmar ----- */
    function avisoHecho() {
      const hecho = params.get('hecho');
      const g = datos.grupo.find((z) => z.folio === params.get('a'));
      if (!hecho || !g) return;
      const x = P.grupo(datos, g);
      const n = Number(params.get('n')) || 0;
      const no = (params.get('no') || '').split(',').filter(Boolean);
      const enlace = el('p', {}, [el('a', { href: ficha(g.folio), texto: 'Ver la ficha del grupo' })]);
      // Sin fecha, dos grupos se llaman igual: el aviso lleva el folio (auditoría «intentar romperlo», F3 B5)
      const cual = g.fecha_inicio ? x.calculado : `${x.calculado} · ${g.folio}`;
      const falta = g.cupo_minimo - x.n;
      let aviso = null;
      if (hecho === 'creado') {
        const quedo = g.estado === 'confirmado';
        const noEntraron = no.length ? ` ${no.length === 1 ? '1 de las que eligió no entró' : `${no.length} de las que eligió no entraron`}: ${porQueNoEntraron(datos, g, no)}.` : '';
        const linea = `${g.folio} · ${plural(x.n, 'persona', 'personas')}${g.hora_entrada ? ` · entrada a las ${APD.hhmm(g.hora_entrada)}` : ''}.${noEntraron}`;
        const sigue = [];
        if (quedo) {
          sigue.push('Cada persona ve en «Mis trámites» las fechas, la hora de entrada y dónde presentarse.',
            `El grupo sigue recibiendo personas hasta el ${fechaCorta(APD.sumaDias(g.fecha_inicio, -1))}, sin pasar de ${g.cupo_maximo}.`,
            `A partir del ${fechaLarga(g.fecha_inicio)}, el instructor pasa asistencia cada día y aplica el examen el último. Lugar del examen: ${APD.lugarExamen(datos)}.`);
        } else {
          if (falta > 0) sigue.push(`Complete al menos ${g.cupo_minimo} personas (${falta === 1 ? 'falta 1' : `faltan ${falta}`}).`);
          if (!g.fecha_inicio) sigue.push('Elija su semana en el calendario.');
          sigue.push(`El área de Instructores y Capacitación le asigna la persona instructora y lo confirma; el curso empieza al menos ${anticipacion} días después de confirmarlo.`);
        }
        aviso = { tono: quedo && !no.length ? 'ok' : 'advertencia', titulo: `${quedo ? 'Grupo creado y confirmado' : 'Grupo creado, por confirmar'}: ${x.calculado}`,
          texto: [el('p', { texto: `${linea}${quedo ? '' : ' La fecha queda como propuesta: las personas todavía no la ven como segura.'}` }), enlace, APD.tituloPasos()], pasos: sigue };
      } else if (hecho === 'agregadas') {
        // n: las que de verdad entraron (lo leído después de guardar); no: las que no, con su razón (F3 M1)
        const resto = falta > 0 ? `Le ${falta === 1 ? 'falta 1' : `faltan ${falta}`} para el mínimo de ${g.cupo_minimo}.`
          : g.estado === 'en_integracion' ? 'Ya tiene el mínimo: lo confirma el área de Instructores y Capacitación.' : `Tiene ${plural(x.n, 'persona', 'personas')}.`;
        aviso = { tono: no.length ? 'advertencia' : 'ok', titulo: `${n === 1 ? 'Se agregó 1 persona' : `Se agregaron ${n} personas`} a «${cual}»`,
          texto: [el('p', { texto: no.length ? `${no.length === 1 ? '1 de las que eligió no entró' : `${no.length} de las que eligió no entraron`}. ${porQueNoEntraron(datos, g, no)}. ${resto}` : resto }), enlace] };
      }
      if (!aviso) return;
      const caja = $('[data-hecho]');
      // El grupo recién creado o cambiado recibe personas (arriba) o está en «En curso» (su pestaña se abre)
      const filaHecha = $(`[data-programados] tr[data-grupo="${CSS.escape(g.folio)}"]`);
      if (filaHecha) pes.muestra(filaHecha);
      caja.hidden = false;
      caja.replaceChildren();
      FormKit.aviso(caja, Object.assign(aviso, { foco: true }));
      // La fila del grupo, resaltada (con «Recién creado» o «Recién cambiado» para quien no ve el color)
      const fila = $(`[data-programados] tr[data-grupo="${CSS.escape(g.folio)}"]`);
      if (fila) {
        fila.setAttribute('data-nuevo', '');
        const celda = fila.querySelector('td');
        (celda.querySelector('.tabla-valor') || celda).append(el('span', { class: 'arm-prog-nuevo', texto: hecho === 'creado' ? 'Recién creado' : 'Recién cambiado' }));
      }
      // Que recargar la página no repita el aviso
      history.replaceState({ ...(history.state && typeof history.state === 'object' ? history.state : {}), paso }, '', location.pathname);
    }
  }).catch(() => {
    $('[data-bajada]').textContent = 'No se pudieron cargar los grupos. Intente de nuevo más tarde.';
    // Sin datos, el paso a paso no se queda a medias con sus botones activos (F3 B2)
    $('#armar').hidden = true;
  });
}());
