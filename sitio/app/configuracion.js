/* configuracion.js · «Configuración» del personal (bloque 3 de la configuración; decisiones de Liber del 13/12/2026).
   Los parámetros de la base por apartado, con su nivel:
   - A, operación: los cambia la administración; capacitación, sólo horarios y lugares del curso y del examen;
   - B, plazos y umbrales de los lineamientos: sólo la administración, con el acuerdo de la Gaceta que lo funda;
   - C, sólo consulta: los cambia una versión nueva del sistema.
   Cambiar pide el valor nuevo y el motivo (y el fundamento en el B); la base revisa lo mismo (apd.parametro_cambio) y lo
   deja en la bitácora, de donde sale el historial. El calendario de días inhábiles lo llena sólo la administración
   (apd.dia_inhabil_cambio), y también registra las fallas del sistema, que amplían un día hábil el plazo para corregir de
   quienes vencían ese día (P277; apd.falla_sistema_alta), y la reducción anual de la cuota para el personal de la Secretaría,
   con el oficio que la autoriza (apd.reduccion_cuota_cambio; Liber, 29/12/2026). Un cambio aplica hacia adelante: los grupos ya creados conservan sus reglas (bloque 113).
   ACCESO SIMULADO (P27): el perfil sale de ?perfil= (administración si no se dice). En la prueba los cambios se guardan
   en este navegador (archivos-prueba.js, apd.personal.configuracion) y APD.cargar los aplica con las reglas de la base. */
(function () {
  'use strict';
  const { el, estado, fechaCorta } = APD;
  const P = APD_PERSONAL;
  const A = window.APD_ARCHIVOS_PRUEBA;
  const $ = (s, r) => (r || document).querySelector(s);
  const params = new URLSearchParams(location.search);
  const perfil = P.perfilDePrueba('administracion');
  const quien = P.quienEs(perfil);
  const TEMAS = [
    ['curso_examen', 'Curso y examen', 'Los horarios y los lugares. Capacitación también los cambia.'],
    ['cotejo', 'Citas de cotejo documental', 'El horario en que se dan las citas.'],
    ['sede_informes', 'Sede e informes', 'Lo que la persona lee para llegar y para pedir informes.'],
    ['pago', 'Pago y factura', 'La cuenta donde se paga y quién emite la factura.'],
    ['credencial', 'Credencial', 'Quién la firma y cuándo se recoge.'],
    ['grupos', 'Grupos', 'Cuándo puede empezar un grupo y cuántos van a la vez.'],
    ['plazos', 'Plazos de los lineamientos', 'Se cambian con el acuerdo publicado en la Gaceta Oficial.'],
    ['examen', 'Preguntas y minutos del examen', 'Se cambian con el aval del área técnica y el acuerdo publicado en la Gaceta Oficial.'],
    ['mantenimiento', 'Mantenimiento', 'Cuándo se apaga el sistema para actualizarlo.'],
    ['archivos', 'Archivos', 'Cuánto pueden pesar y cuánto se guardan.'],
    ['sistema', 'Solo consulta', 'Permisos, seguridad y requisitos de ley. Los cambia una versión nueva del sistema.']
  ];

  /* Cómo saldrá la firma en la credencial: con nombre y cargo, o pendiente mientras falte alguno */
  function firmaEnCredencial(d) {
    const f = APD.firmante(d);
    return el('p', { class: 'ayuda-bloque', 'data-firma-credencial': '', texto: f
      ? `La credencial sale firmada por ${f.nombre}, ${f.cargo}.`
      : 'Falta el nombre o el cargo de quien firma la credencial: no se puede emitir con firma hasta que estén los dos.' });
  }

  /* El valor como lo lee una persona: una hora como H:MM, los bytes en MB, lo vacío y lo pendiente dicho con palabras */
  function legible(p) {
    const v = String(p.valor == null ? '' : p.valor);
    if (p.tipo === 'hora_opcional' && !v) return 'Sin hora aparte';
    if (p.tipo === 'rfc_opcional' && !String(v).trim()) return 'Sin revisar';
    if (p.tipo === 'periodo_opcional') { const m = v.match(/^(\S{10}) (\S{5})-(\S{5})$/); return m ? `${fechaCorta(m[1])}, de ${m[2].replace(/^0/, '')} a ${m[3].replace(/^0/, '')}` : 'Ninguno'; }
    if (porCompletar(p)) return 'Pendiente';
    if (p.tipo === 'hora' || p.tipo === 'hora_opcional') return v.replace(/^0(\d):/, '$1:');
    if (/_bytes$/.test(p.clave)) return APD.tamano(Number(v));
    // Los perfiles, por su nombre y no por su clave (auditoría 2026-12-29, C5-04)
    if (p.tipo === 'lista') return v.split(',').map((x) => (P.PERFILES[x.trim()] || { perfil: x.trim() }).perfil).join(', ');
    return APD.limpia(v);
  }
  /* Lo que le falta a un valor: '' si está completo; si no, qué falta («referencias para llegar») */
  const falta = (p) => { const m = String(p.valor == null ? '' : p.valor).match(/\[pendiente:?\s*([^\]]*)\]/i); return m ? m[1].trim() || 'el valor' : ''; };
  const porCompletar = (p) => /^\[pendiente/i.test(String(p.valor));
  const reduccionTexto = (r) => `${r.porcentaje} %, del ${fechaCorta(r.vigente_desde)} al ${fechaCorta(r.vigente_hasta)}`;
  const ultimoCambio = (datos, entidad, id) => (datos.configuracion_historial || []).filter((h) => h.entidad === entidad && h.id === id);
  const nombreDe = (usuario) => (Object.values(P.PERFILES || {}).find((x) => x.usuario === usuario) || {}).nombre || usuario;

  /* Lo que un grupo no guarda y se lee siempre de aquí: cambia también para los grupos ya creados */
  const VIVOS = ['curso_lugar', 'curso_hora_salida', 'examen_lugar', 'examen_hora'];
  const TOMAN_NUEVO = 'Aplica desde hoy, también a los grupos que no han terminado.';

  APD.cargar().then((datos) => {
    P.pintaSesion($('[data-sesion-personal]'), 'configuracion', perfil);
    const parametros = (datos.parametro || []).filter((p) => p.tema);
    const editables = parametros.filter((p) => !APD.puedeCambiar(p, perfil));
    // El directivo y los demás perfiles sólo consultan (plan, §6)
    $('[data-cuenta]').textContent = !editables.length ? 'Con su perfil solo puede consultarlos.'
      : perfil === 'administracion' ? 'Puede cambiar todos, menos los de «Solo consulta».'
        : 'Con su perfil puede cambiar los horarios y lugares del curso y del examen; los demás, solo consultarlos.';

    /* Lo que un día inhábil deja por mover: sus citas y sus grupos, con su enlace (auditoría 2026-12-29, C8-02) */
    function pintaPorMover(dia) {
      const { citas, grupos } = P.loDelDia(datos, dia);
      if (!citas.length && !grupos.length) return false;
      const enlace = (href, texto) => el('a', { href: P.conPerfil(href, perfil), texto });
      APD.avisoQuieto($('[data-por-mover]'), { tono: 'advertencia', titulo: `El ${fechaCorta(dia)} ya tenía citas o cursos: hay que moverlos`, texto: el('ul', { class: 'cola-lista' }, [
        citas.length ? el('li', {}, [enlace(`citas.html?dia=${dia}`, `${APD.plural(citas.length, 'cita', 'citas')} de cotejo documental`), document.createTextNode(`: ${citas.length === 1 ? 'reprográmela' : 'reprográmelas'} en «Consulta de trámites».`)]) : null,
        ...grupos.map((g) => el('li', {}, [enlace(P.fichaGrupo(g.folio, perfil), `Grupo ${g.folio}`), document.createTextNode(`, ${APD.nombreGrupo(g, datos)}: ${g.estado === 'en_integracion' ? 'cambie su semana' : g.estado === 'confirmado' ? 'está confirmado: acuerde con Capacitación cómo moverlo' : 'está en curso: avise a su persona instructora'}.`)]))
      ].filter(Boolean)) });
      return true;
    }

    /* Lo que se acaba de hacer (después de guardar, la página se vuelve a cargar con ?hecho) */
    const hecho = params.get('hecho');
    const [claveHecha, cursoHecho] = [params.get('clave'), params.get('curso')]; // para abrir su apartado al final
    if (hecho) {
      const p = parametros.find((x) => x.clave === params.get('clave'));
      const cc = hecho === 'cupo_curso' ? (datos.curso || []).find((x) => `${x.tipo_acreditacion}/${x.modalidad}` === params.get('curso')) : null;
      const RES = cc ? [`Cupos de ${APD.cursoLargo(cc.tipo_acreditacion, cc.modalidad)} cambiados`, `Ahora: de ${cc.cupo_minimo} a ${cc.cupo_maximo} personas. Aplica a los grupos que se creen desde hoy; los ya creados conservan su cupo.`]
        : hecho === 'parametro' && p && VIVOS.includes(p.clave) ? [`«${p.nombre}» cambiado`, `Ahora: ${legible(p)}. ${TOMAN_NUEVO}`]
        : hecho === 'parametro' && p ? [`«${p.nombre}» cambiado`, `Ahora: ${legible(p)}. Aplica desde hoy; los grupos ya creados conservan sus reglas y las citas ya dadas, su hora.`]
        : hecho === 'inhabil' ? [`${fechaCorta(params.get('fecha'))} agregado como día inhábil`, 'Ya no cuenta en los plazos en días hábiles, ni para citas ni para cursos.']
          : hecho === 'desactivado' ? [`${fechaCorta(params.get('fecha'))} vuelve a ser hábil`, 'Cuenta otra vez en los plazos en días hábiles.'] : null;
      if (RES) FormKit.resultado($('[data-resultado]'), { tono: 'ok', titulo: RES[0], texto: RES[1], quien: quien.nombre });
      if (RES && hecho === 'inhabil') pintaPorMover(params.get('fecha'));
      const rc = hecho === 'reduccion' && (datos.reduccion_cuota || []).find((x) => String(x.anio) === params.get('clave'));
      if (rc) FormKit.resultado($('[data-resultado]'), { tono: 'ok', titulo: `Reducción de ${rc.anio} guardada`, quien: quien.nombre, texto: `Ahora: ${reduccionTexto(rc)}. Los montos que ya se indicaron no cambian.` });
      /* El lugar nuevo se les avisa a quienes ya tienen grupo confirmado o en curso (decisión 7 a de la auditoría del
         29/12/2026): antes el personal leía uno y la persona otro */
      const que = hecho === 'parametro' && { curso_lugar: 'curso', examen_lugar: 'examen' }[params.get('clave')];
      if (que) {
        const grupos = new Set(datos.grupo.filter((g) => ['confirmado', 'en_curso'].includes(g.estado)).map((g) => g.id));
        const suyas = new Set(datos.inscripcion.filter((i) => i.activa && grupos.has(i.grupo_id)).map((i) => i.solicitud_id));
        const quienes = datos.solicitud.filter((s) => suyas.has(s.id) && s.estado === 'inscrita');
        if (quienes.length) {
          APD_CORREO.muestra($('[data-resultado]'), { clave: 'G2', caso: 'lugar', para: 'personal', datos: { que, enSede: APD.enLaSede(datos, que === 'curso' ? APD.lugarCurso(datos) : APD.lugarExamen(datos)), lugar: que === 'curso' ? APD.lugarCurso(datos) : APD.lugarExamen(datos) },
            a: quienes.map((s) => APD_CORREO.de(datos.solicitante.find((x) => x.id === s.solicitante_id))) });
        }
      }
      const dia = params.get('fecha');
      const fallo = hecho === 'falla' && (datos.falla_sistema || []).find((x) => APD.diaDe(x.fecha) === dia);
      if (fallo) {
        const avisadas = datos.solicitud.filter((s) => (APD.ampliacionCorreccion(datos, s) || { dias: [] }).dias.includes(dia));
        const limite = avisadas.length ? APD.fechaLarga(APD.limiteCorreccion(datos, avisadas[0])) : '';
        FormKit.resultado($('[data-resultado]'), { tono: 'ok', titulo: `Falla del ${fechaCorta(dia)} registrada`, quien: quien.nombre,
          texto: avisadas.length ? `${avisadas.length === 1 ? '1 persona tiene' : `${avisadas.length} personas tienen`} ahora hasta el ${limite} para corregir.` : 'A nadie se le vencía el plazo ese día: ninguna fecha cambió.' });
        if (avisadas.length) {
          APD_CORREO.muestra($('[data-resultado]'), { clave: 'S11', para: 'personal', datos: { fecha: fechaCorta(dia), limite },
            a: avisadas.map((s) => APD_CORREO.de(datos.solicitante.find((p) => p.id === s.solicitante_id))) });
        }
      }
      ['hecho', 'clave', 'fecha', 'curso'].forEach((k) => params.delete(k));
      history.replaceState(null, '', `${location.pathname}${params.toString() ? `?${params}` : ''}`);
    }

    /* Los apartados: cada valor con para qué sirve, su nivel, su último cambio y, si el perfil puede, «Cambiar» */
    const porClave = Object.fromEntries(parametros.map((p) => [p.clave, p]));
    $('[data-temas]').replaceChildren(...TEMAS.map(([tema, titulo, bajada]) => {
      const lista = parametros.filter((p) => p.tema === tema);
      if (!lista.length) return document.createComment(` ${tema}: sin valores `);
      const pendientes = lista.filter((p) => falta(p)).length;
      return el('details', { class: 'tarjeta plegable config-grupo', 'data-grupo-config': '', 'data-tema': tema }, [
        el('summary', { class: 'plegable-titulo' }, [el('h2', { class: 'titulo-paso', texto: titulo }), document.createTextNode(' '),
          el('span', { class: 'config-grupo-cuenta', texto: `${APD.plural(lista.length, 'valor', 'valores')}${pendientes ? ` · ${pendientes} por completar` : ''}` })]),
        el('p', { class: 'bajada', texto: bajada }),
        tema === 'credencial' ? firmaEnCredencial(datos) : document.createComment(' sin firma '),
        el('ul', { class: 'lista-config' }, lista.map((p) => {
          const cambios = ultimoCambio(datos, 'parametro', p.clave);
          const ultimo = cambios[cambios.length - 1];
          const puede = !APD.puedeCambiar(p, perfil);
          return el('li', { class: 'config-valor', 'data-clave': p.clave }, [
            el('div', { class: 'config-valor-cabeza' }, [
              el('span', { class: 'config-valor-nombre', texto: p.nombre }),
              p.nivel === 'B' ? el('span', { class: 'config-nivel', texto: 'Lineamientos: con acuerdo de la Gaceta' }) : null
            ]),
            el('p', { class: 'config-valor-actual', 'data-valor': p.clave, texto: legible(p) }),
            falta(p) && !porCompletar(p) ? el('p', { class: 'config-valor-desc', 'data-falta': '', texto: `Falta: ${falta(p)}.` }) : null,
            // Textos mínimos (13/12/2026): la descripción, plegada. Se escribe para el personal en db/apd/04 (C5-04) y cada
            // «Qué es» dice de qué valor es a quien usa lector de pantalla (B4-01)
            el('details', { class: 'config-valor-mas' }, [el('summary', {}, ['Qué es', el('span', { class: 'solo-lector', texto: `: ${p.nombre}` })]),
              el('p', { class: 'config-valor-desc', texto: p.descripcion })]),
            el('p', { class: 'config-valor-cambio', hidden: !(ultimo || p.actualizado_por) }, [document.createTextNode(ultimo
              ? `Último cambio: ${fechaCorta(ultimo.en)}, ${nombreDe(ultimo.por)}. Motivo: ${ultimo.motivo}${ultimo.fundamento ? ` Fundamento: ${ultimo.fundamento}` : ''}`
              : p.actualizado_por ? `Último cambio: ${fechaCorta(p.actualizado_en)}, ${nombreDe(p.actualizado_por)}.` : '')]),
            puede ? el('button', { type: 'button', class: 'btn-enlace', 'data-cambiar': p.clave, 'aria-label': `Cambiar: ${p.nombre}`, texto: 'Cambiar' }) : null
          ]);
        }))
      ]);
    }));

    /* Los cupos de cada curso (bloque 5, nivel B): los ven todos; los cambia la administración con motivo y fundamento */
    const admin = perfil === 'administracion';
    const cursos = (datos.curso || []).slice().sort((a, b) => P.CURSOS.findIndex(([t, m]) => t === a.tipo_acreditacion && m === a.modalidad)
      - P.CURSOS.findIndex(([t, m]) => t === b.tipo_acreditacion && m === b.modalidad));
    const idCurso = (c) => `${c.tipo_acreditacion}/${c.modalidad}`;
    $('[data-cupos-cursos]').hidden = !cursos.length;
    $('[data-cupos-cursos] [data-cuenta-grupo]').textContent = APD.plural(cursos.length, 'curso', 'cursos');
    $('[data-cursos]').replaceChildren(...cursos.map((c) => {
      const cambios = ultimoCambio(datos, 'curso', idCurso(c));
      const ultimo = cambios[cambios.length - 1];
      const nombre = APD.cursoLargo(c.tipo_acreditacion, c.modalidad);
      return el('li', { class: 'config-valor', 'data-curso': idCurso(c) }, [
        el('div', { class: 'config-valor-cabeza' }, [
          el('span', { class: 'config-valor-nombre', texto: nombre }),
          el('span', { class: 'config-nivel', texto: 'Lineamientos: con acuerdo de la Gaceta' })
        ]),
        el('p', { class: 'config-valor-actual', 'data-cupo-curso': idCurso(c), texto: `De ${c.cupo_minimo} a ${c.cupo_maximo} personas` }),
        el('p', { class: 'config-valor-cambio', texto: ultimo
          ? `Último cambio: ${fechaCorta(ultimo.en)}, ${nombreDe(ultimo.por)}. Motivo: ${ultimo.motivo} Fundamento: ${ultimo.fundamento}`
          : '', hidden: !ultimo }),
        admin ? el('button', { type: 'button', class: 'btn-enlace', 'data-cambiar-cupo': idCurso(c), 'aria-label': `Cambiar los cupos: ${nombre}`, texto: 'Cambiar' }) : null
      ]);
    }));

    /* La reducción anual de la cuota para el personal de la Secretaría: la ven todos; la registra la administración. La
       de un año anterior ya no se corrige; la de este año sí, aunque haya vencido. Un mes antes de que venza, sin la del año siguiente, lo recuerda */
    const reducciones = (datos.reduccion_cuota || []).slice().sort((a, b) => b.anio - a.anio);
    const hoy = APD.hoy(datos);
    const vigente = APD.reduccionVigente(datos);
    $('[data-reduccion-cuota]').hidden = false;
    $('[data-reduccion-cuota] [data-cuenta-grupo]').textContent = vigente ? `${vigente.porcentaje} % vigente` : 'Ninguna vigente';
    $('[data-reducciones]').hidden = !reducciones.length;
    const vence = vigente && APD.diaDe(vigente.vigente_hasta);
    const recuerda = !vigente ? 'Hoy no hay una vigente: el personal de la Secretaría paga la cuota completa.'
      : vence <= APD.sumaDias(hoy, 30) && !reducciones.some((x) => x.anio > vigente.anio) ? `Vence el ${APD.fechaLarga(vence)}. Después se cobra la cuota completa, hasta que registre la de ${vigente.anio + 1}.` : '';
    if (recuerda) $('[data-reduccion-aviso]').replaceChildren(FormKit.aviso(el('div', { class: 'aviso' }), { tono: 'atencion', texto: recuerda }));
    $('[data-reducciones]').replaceChildren(...reducciones.map((x) => {
      const cambios = ultimoCambio(datos, 'reduccion_cuota', String(x.anio));
      const ultimo = cambios[cambios.length - 1];
      const vencida = APD.diaDe(x.vigente_hasta) < hoy;
      return el('li', { class: 'config-valor', 'data-anio': String(x.anio) }, [
        el('div', { class: 'config-valor-cabeza' }, [el('span', { class: 'config-valor-nombre', texto: String(x.anio) }),
          x === vigente ? estado('Vigente', 'ok') : vencida ? estado('Vencida', 'cerrado') : estado('Por iniciar', 'pend')]),
        el('p', { class: 'config-valor-actual', texto: reduccionTexto(x) }),
        el('p', { class: 'config-valor-desc', texto: x.oficio }),
        el('p', { class: 'config-valor-cambio', texto: `${ultimo ? 'Último cambio' : 'Registrada'}: ${fechaCorta(x.actualizada_en)}, ${nombreDe(x.actualizada_por)}.${ultimo ? ` Motivo: ${ultimo.motivo}` : ''}` }),
        admin && x.anio >= Number(hoy.slice(0, 4)) ? el('button', { type: 'button', class: 'btn-enlace', 'data-corregir-reduccion': String(x.anio), 'aria-label': `Corregir la reducción de ${x.anio}`, texto: 'Corregir' }) : null
      ]);
    }));
    $('[data-reduccion-agregar-marco]').hidden = !admin;

    /* El calendario de días inhábiles: lo ven todos; lo llena y lo desactiva la administración */
    const dias = (datos.dia_inhabil || []).slice().sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
    const activos = dias.filter((x) => x.activo !== false);
    $('[data-calendario-inhabiles]').hidden = false;
    $('[data-calendario-inhabiles] [data-cuenta-grupo]').textContent = activos.length ? APD.plural(activos.length, 'día', 'días') : 'Ninguno';
    $('[data-inhabiles-cuenta]').textContent = activos.length
      ? `${activos.length === 1 ? '1 día inhábil' : `${activos.length} días inhábiles`} además de sábado y domingo.`
      : 'Ninguno por ahora: solo sábado y domingo son inhábiles.';
    $('[data-inhabiles]').replaceChildren(...dias.map((x) => el('li', { class: 'config-valor', 'data-fecha': String(x.fecha).slice(0, 10) }, [
      el('div', { class: 'config-valor-cabeza' }, [
        el('span', { class: 'config-valor-nombre', texto: APD.fechaLarga(x.fecha, { mayuscula: true }) }),
        x.activo === false ? estado('Desactivado', 'cerrado') : estado('Inhábil', 'pend')
      ]),
      el('p', { class: 'config-valor-desc', texto: `${x.motivo}${x.fundamento ? `. Fundamento: ${x.fundamento}` : ''}` }),
      admin ? el('button', { type: 'button', class: 'btn-enlace', 'data-dia': String(x.fecha).slice(0, 10), 'data-activo': x.activo === false ? 'no' : 'si',
        'aria-label': `${x.activo === false ? 'Volver a marcar como inhábil' : 'Desactivar'}: ${fechaCorta(x.fecha)}`, texto: x.activo === false ? 'Volver a marcar como inhábil' : 'Desactivar' }) : null
    ])));
    $('[data-inhabiles]').hidden = !dias.length;
    $('[data-inhabil-agregar-marco]').hidden = !admin;

    /* Las fallas del sistema: las ven todos; las registra la administración. No se cambian: ya se avisó el plazo nuevo */
    const fallas = (datos.falla_sistema || []).slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    $('[data-fallas-sistema]').hidden = false;
    $('[data-fallas-sistema] [data-cuenta-grupo]').textContent = fallas.length ? APD.plural(fallas.length, 'registrada', 'registradas') : 'Ninguna';
    $('[data-fallas-ninguna]').hidden = Boolean(fallas.length);
    $('[data-fallas]').hidden = !fallas.length;
    $('[data-fallas]').replaceChildren(...fallas.map((x) => el('li', { class: 'config-valor', 'data-falla': APD.diaDe(x.fecha) }, [
      el('div', { class: 'config-valor-cabeza' }, [el('span', { class: 'config-valor-nombre', texto: APD.fechaLarga(x.fecha, { mayuscula: true }) })]),
      el('p', { class: 'config-valor-desc', texto: x.motivo }),
      el('p', { class: 'config-valor-desc', texto: x.solicitudes_ampliadas
        ? `Se amplió el plazo a ${x.solicitudes_ampliadas === 1 ? '1 persona' : `${x.solicitudes_ampliadas} personas`}, hasta el ${fechaCorta(x.limite_nuevo)}.` : 'A nadie se le vencía el plazo ese día.' }),
      el('p', { class: 'config-valor-cambio', texto: `Registrada el ${fechaCorta(x.registrada_en)}, ${nombreDe(x.registrada_por)}.` })
    ])));
    $('[data-falla-agregar-marco]').hidden = !admin;

    /* Los apartados se abren cerrados, salvo el que se acaba de cambiar, el único que Capacitación cambia y, para la
       administración, la reducción por vencer. El buscador abre los que tienen lo buscado (nombre, valor, descripción o título
       del apartado); al borrarlo, quedan como estaban (auditoría 2026-12-29, C3-01) */
    const grupos = [...document.querySelectorAll('[data-grupo-config]')].filter((g) => !g.hidden);
    const abreGrupoDe = (x) => { const g = x && x.closest('[data-grupo-config]'); if (g) g.open = true; };
    if (perfil === 'capacitacion') abreGrupoDe($('[data-tema="curso_examen"]'));
    if (admin && recuerda) abreGrupoDe($('[data-reduccion-cuota]'));
    if (hecho) {
      abreGrupoDe({ parametro: () => document.querySelector(`[data-clave="${CSS.escape(claveHecha || '')}"]`), cupo_curso: () => document.querySelector(`[data-curso="${CSS.escape(cursoHecho || '')}"]`),
        reduccion: () => $('[data-reducciones]'), inhabil: () => $('[data-inhabiles]'), desactivado: () => $('[data-inhabiles]'), falla: () => $('[data-fallas]') }[hecho]?.());
    }
    const llano = (t) => ` ${APD.normalizaBusqueda(t).replace(/[^A-Z0-9]+/g, ' ').trim()}`;
    const indice = grupos.map((g) => ({ g, titulo: llano([$('h2', g), $('.bajada', g)].map((x) => x.textContent).join(' ')),
      filas: [...g.querySelectorAll('.config-valor')].map((li) => ({ li, texto: llano([...li.children].map((x) => x.textContent).join(' ')) })) }));
    let estaban = null; // cuáles estaban abiertos antes de buscar
    $('#filtros').hidden = false;
    $('#filtros').addEventListener('submit', (e) => e.preventDefault());
    $('#buscar').addEventListener('input', (e) => {
      // Cada palabra, por su inicio y sin acentos ni plural: «cita» no encuentra «capacitación». «De», «del» o «la» no cuentan
      const todas = llano(e.target.value).trim().split(' ').filter(Boolean);
      const conSentido = todas.filter((w) => !/^(DE|DEL|LA|LAS|EL|LOS|Y|O|A|AL|EN|PARA|POR|CON|QUE|UN|UNA)$/.test(w));
      const palabras = (conSentido.length ? conSentido : todas).map((w) => (w.length > 3 ? w.replace(/S$/, '') : w));
      const esta = (texto) => palabras.every((w) => texto.includes(` ${w}`));
      if (palabras.length && !estaban) estaban = new Set(grupos.filter((g) => g.open));
      let n = 0;
      for (const { g, titulo, filas } of indice) {
        const porTitulo = esta(titulo);
        let coinciden = 0;
        for (const { li, texto } of filas) {
          // El valor que se está cambiando no se esconde, pero solo cuenta si coincide
          const coincide = porTitulo || esta(texto);
          li.hidden = !(coincide || li.querySelector('.config-editor:not([hidden])'));
          if (coincide) coinciden += 1;
        }
        const editando = Boolean(g.querySelector('.config-editor:not([hidden])'));
        g.hidden = !(porTitulo || coinciden || editando);
        g.open = palabras.length ? !g.hidden : editando || Boolean(estaban ? estaban.has(g) : g.open);
        n += coinciden || (porTitulo ? 1 : 0);
      }
      if (!palabras.length) estaban = null;
      $('[data-encontrados]').textContent = !palabras.length ? '' : n ? APD.plural(n, 'resultado', 'resultados') : 'Ningún valor coincide. Pruebe con otra palabra.';
    });

    const noGuardo = (que) => () => Promise.reject(APD.noGuardo('No se guardó', que, 'usted'));
    const falla = (campo, mensaje) => Promise.reject(Object.assign(new Error(mensaje), { errores: [{ campo, mensaje }] }));
    /* Guarda el evento y comprueba que la regla lo aplicó (nunca un éxito falso); si no, lo retira y dice por qué */
    // La prueba vive en la fecha simulada (fecha_corte): lo hecho hoy se registra ese día, a la hora real (con milésimas:
    // la hora identifica el cambio para retirarlo si la regla no lo aplicó)
    const ahora = () => { const n = new Date(); return `${datos.fecha_corte}T${n.toLocaleTimeString('en-GB', { timeZone: 'America/Mexico_City', hour12: false })}.${String(n.getMilliseconds()).padStart(3, '0')}-06:00`; };
    /* Dos personas a la vez (auditoría 2026-12-29, E3-04): antes de guardar se vuelve a leer y, si lo que se veía ya cambió, no se
       guarda y se dice quién lo cambió y qué dice ahora. Lo escrito sigue ahí: guardar otra vez ya es a sabiendas. de(datos) da el
       valor que se compara; dice(valor), cómo se lee; pon(datos), lo que el formulario toma como visto. */
    function sigueIgual({ entidad, id, de, dice, pon, vio, quiere }) {
      return APD.cargar().then((d1) => {
        const ahora1 = de(d1);
        if (JSON.stringify(ahora1) === JSON.stringify(vio)) return null;
        const h = ultimoCambio(d1, entidad, id).pop();
        const [por, en] = h ? [h.por, h.en] : [ahora1 && ahora1.actualizada_por, ahora1 && ahora1.actualizada_en];
        pon(d1);
        const autor = por ? `${por === quien.usuario ? 'Usted lo cambió en otra ventana' : `Lo cambió ${nombreDe(por)}`} el ${fechaCorta(en, { hora: true })}. ` : '';
        // Ya quedó como lo quería: no hay nada que volver a guardar
        if (quiere !== undefined && ahora1 === quiere) return Promise.reject(APD.rechazo(`No hizo falta guardarlo: ya ${dice(ahora1)}`, `${autor}Recargue la página para verlo en la lista.`, null, 'conflicto'));
        return Promise.reject(APD.rechazo('No se guardó: cambió mientras usted lo editaba', `${autor}Ahora dice: ${dice(ahora1)}. Si de todos modos quiere el suyo, guarde otra vez.`, null, 'conflicto'));
      });
    }
    function guardaYComprueba(evento, aplicado, que, visto) {
      return (visto ? sigueIgual(visto) : Promise.resolve()).then(() => guardaEvento(evento, aplicado, que));
    }
    function guardaEvento(evento, aplicado, que) {
      const ev = A.guardaEventoConfiguracion(Object.assign({ perfil, por: quien.usuario, en: ahora() }, evento));
      if (!ev) return noGuardo(que)();
      return APD.cargar().then((d) => {
        if (aplicado(d)) return true;
        A.retiraEventoConfiguracion(ev.en);
        return Promise.reject(APD.noGuardo('No se guardó', que, 'usted'));
      });
    }

    /* Un formulario abierto a la vez, debajo de lo que cambia (repaso del 25/12/2026): antes salía al final de la página, lejos
       del valor. Mientras está abierto, su botón no se ve; al cancelar regresa, con el foco */
    const EDITORES = ['[data-editor]', '[data-editor-cupo]', '[data-editor-reduccion]', '[data-editor-inhabil]', '[data-editor-falla]'].map((s) => $(s));
    let botonAbierto = null;
    /* Lo escrito sin guardar (P257), con el módulo «cambios» del estándar: compara el formulario con como se abrió. Al salir de
       la página pregunta el navegador (data-cambios); al abrir otro valor, este recuadro. «Cancelar» descarta sin preguntar */
    let nombreAbierto = '';
    let ultimoCampo = null;
    EDITORES.forEach((x) => x.addEventListener('focusin', (e) => { if (e.target.matches('input, select, textarea')) ultimoCampo = e.target; }));
    const alDia = (f) => FormKit.cambios.huella(f);
    const sinGuardar = () => EDITORES.some((x) => !x.hidden && FormKit.cambios.hay($('form', x)));
    function siSeDescarta(boton, sigue) {
      if (!sinGuardar()) { sigue(); return; }
      FormKit.confirma(boton, { titulo: '¿Descartar el cambio?', texto: `No ha guardado lo que escribió en «${nombreAbierto}».`,
        si: 'Descartar cambio', no: 'Seguir editando', peligro: true }).then((si) => {
        if (si) { sigue(); return; }
        if (ultimoCampo) { abreGrupoDe(ultimoCampo); ultimoCampo.focus({ preventScroll: true }); ultimoCampo.scrollIntoView({ block: 'center' }); }
      });
    }
    function cierraEditor(conFoco) {
      EDITORES.forEach((x) => { x.hidden = true; alDia($('form', x)); });
      ultimoCampo = null;
      const b = botonAbierto;
      botonAbierto = null;
      if (!b) return;
      b.hidden = false;
      if (conFoco) { b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest' }); }
    }
    function abreEditor(editor, boton, lugar, nombre) {
      cierraEditor(); // toma la huella con los valores que se acaban de poner
      nombreAbierto = nombre;
      lugar.append(editor);
      editor.hidden = false;
      boton.hidden = true;
      botonAbierto = boton;
      const titulo = $('h3', editor);
      titulo.setAttribute('tabindex', '-1');
      titulo.focus({ preventScroll: true });
      lugar.scrollIntoView({ block: 'start' });
    }

    /* Cambiar un valor */
    const form = $('#form-parametro');
    let actual = null;
    const ponValor = (id, v) => { const c = document.getElementById(id); c.value = v; c.dispatchEvent(new Event('input', { bubbles: true })); };
    const AYUDA = {
      entero: 'Un número entero, sin puntos ni comas.',
      hora: 'Como HH:MM, en 24 horas. Ejemplo: 09:00.',
      hora_opcional: 'Como HH:MM, en 24 horas, o vacía si no hay una hora aparte. Ejemplo: 10:30.',
      rfc_opcional: 'El RFC de la Secretaría, de 12 caracteres; vacío, no se revisa el emisor de la factura.',
      lista: 'Las claves separadas por coma, sin espacios.',
      texto: 'Como lo leerá la persona.'
    };
    function abre(p, boton) {
      actual = p;
      ponValor('clave', p.clave); ponValor('nivel', p.nivel);
      // El mantenimiento se escribe en tres campos: día, de y a
      const periodo = p.tipo === 'periodo_opcional';
      const m = periodo ? String(p.valor).match(/^(\d{4})-(\d{2})-(\d{2}) (\S{5})-(\S{5})$/) : null;
      ponValor('forma', periodo ? 'periodo' : 'valor');
      ponValor('mant_dia', m ? `${m[3]}/${m[2]}/${m[1]}` : ''); ponValor('mant_desde', m ? m[4] : ''); ponValor('mant_hasta', m ? m[5] : '');
      // Un tamaño se escribe en MB y se guarda en bytes
      ponValor('valor', APD.enMB(p) ? String(Number(p.valor) / 1048576) : porCompletar(p) ? '' : p.valor); ponValor('motivo', ''); ponValor('fundamento', '');
      $('[data-editor-titulo]').textContent = `Cambiar «${p.nombre}»`;
      $('[data-editor-bajada]').textContent = `${VIVOS.includes(p.clave) ? TOMAN_NUEVO : p.tema === 'curso_examen' || p.tema === 'grupos' ? 'Aplica a los grupos que se creen desde hoy; los ya creados conservan sus reglas.' : 'Aplica desde que lo guarde.'}`;
      $('[data-valor-etiqueta]').textContent = p.tipo.startsWith('hora') ? 'Hora nueva' : APD.enMB(p) ? 'Tamaño nuevo, en MB' : 'Valor nuevo';
      $('[data-valor-ayuda]').textContent = ['curso_lugar', 'examen_lugar'].includes(p.clave) ? 'Como lo leerá la persona. Si no es en el Vivero, escriba también la dirección.' : p.tipo === 'entero' && APD.rangoDe(p) ? `Un número entero, ${APD.rangoDe(p)}.` : AYUDA[p.tipo] || AYUDA.texto;
      const control = document.getElementById('valor');
      control.inputMode = p.tipo === 'entero' || p.tipo.startsWith('hora') ? 'numeric' : 'text';
      control.closest('.campo').toggleAttribute('data-requerido', !p.tipo.endsWith('_opcional'));
      abreEditor($('[data-editor]'), boton, boton.closest('.config-valor'), p.nombre);
    }
    $('[data-temas]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-cambiar]');
      if (b && porClave[b.dataset.cambiar]) siSeDescarta(b, () => abre(porClave[b.dataset.cambiar], b));
    });
    $('[data-cancelar]').addEventListener('click', () => cierraEditor(true));
    FormKit.iniciar(form, {
      enviar(payload) {
        const d = payload.datos;
        const p = actual;
        const suyo = (x) => (x.parametro || []).find((y) => y.clave === p.clave) || p;
        let valor = String(d.valor || '').trim();
        const lugar = p.tipo === 'periodo_opcional' ? 'mant_dia' : 'valor';
        if (p.tipo === 'periodo_opcional') {
          const [dia, desde, hasta] = [d.mant_dia, d.mant_desde, d.mant_hasta].map((x) => String(x || '').trim());
          if (!dia && (desde || hasta)) return falla('mant_dia', 'Escriba el día, o deje vacíos los tres para quitarlo.');
          if (dia && !desde) return falla('mant_desde', 'Escriba a qué hora empieza.');
          if (dia && !hasta) return falla('mant_hasta', 'Escriba a qué hora termina.');
          const iso = dia && /^\d{4}-\d{2}-\d{2}$/.test(dia) ? dia : (dia && window.FORMKIT_VALIDACIONES && FORMKIT_VALIDACIONES.isoDeDma(dia)) || '';
          if (dia && !iso) return falla('mant_dia', 'Escriba la fecha como dd/mm/aaaa.');
          valor = dia ? `${iso} ${desde.padStart(5, '0')}-${hasta.padStart(5, '0')}` : '';
          if (dia && desde.padStart(5, '0') >= hasta.padStart(5, '0')) return falla('mant_hasta', 'Debe ser después de la hora en que empieza.');
        }
        const porQue = APD.puedeCambiar(p, perfil);
        if (porQue) return falla(lugar, porQue);
        if (APD.enMB(p) && /^\d{1,3}$/.test(valor)) valor = String(Number(valor) * 1048576);
        if (valor === p.valor) return falla(lugar, 'Es el mismo valor que ya tiene: escriba el nuevo.');
        const problema = APD.problemaDeValor(datos, p, valor);
        if (problema) return falla(lugar, problema);
        return guardaYComprueba({ tipo: 'parametro', clave: p.clave, valor, motivo: String(d.motivo || '').trim(), fundamento: String(d.fundamento || '').trim() },
          (x) => APD.parametroTexto(x, p.clave) === valor, `el cambio de «${p.nombre}»`,
          { entidad: 'parametro', id: p.clave, vio: p.valor, de: (x) => suyo(x).valor, dice: (v) => legible(Object.assign({}, p, { valor: v })), pon: (x) => { actual = suyo(x); } }).then(() => ({ clave: p.clave }));
      },
      alFallar(e) { APD.muestraRechazo(e, form); },
      // Estándar 1.8.0 (B5-05): alEnviar recibe un objeto; un texto llegaría como {}
      alEnviar(r) { alDia(form); location.href = P.conHecho(`configuracion.html?${perfil !== 'administracion' ? `perfil=${perfil}&` : ''}hecho=parametro&clave=${encodeURIComponent(r.clave)}`); }
    });

    /* Cambiar los cupos de un curso (administración) */
    if (!admin) return;
    const formCupo = $('#form-cupo-curso');
    let cursoActual = null;
    $('[data-cursos]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-cambiar-cupo]');
      const c = b && cursos.find((x) => idCurso(x) === b.dataset.cambiarCupo);
      if (c) siSeDescarta(b, () => abreCupo(c, b));
    });
    function abreCupo(c, b) {
      cursoActual = c;
      ponValor('curso', idCurso(c)); ponValor('cupo_minimo', String(c.cupo_minimo)); ponValor('cupo_maximo', String(c.cupo_maximo));
      ponValor('motivo_cupo', ''); ponValor('fundamento_cupo', '');
      $('[data-cupo-extra]').textContent = String(APD.parametro(datos, 'cupo_ajuste_maximo'));
      $('[data-cupo-titulo]').textContent = `Cambiar los cupos de ${APD.cursoLargo(c.tipo_acreditacion, c.modalidad)}`;
      $('[data-cupo-bajada]').textContent = `Aplica a los grupos que se creen desde que lo guarde; los ya creados conservan su cupo.`;
      abreEditor($('[data-editor-cupo]'), b, b.closest('.config-valor'), `Cupos de ${APD.cursoLargo(c.tipo_acreditacion, c.modalidad)}`);
    }
    $('[data-cancelar-cupo]').addEventListener('click', () => cierraEditor(true));
    FormKit.iniciar(formCupo, {
      enviar(payload) {
        const d = payload.datos;
        const c = cursoActual;
        const suyo = (x) => (x.curso || []).find((y) => idCurso(y) === idCurso(c)) || c;
        const entero = (v) => (/^\d{1,3}$/.test(String(v || '').trim()) ? Number(v) : NaN);
        const min = entero(d.cupo_minimo);
        const max = entero(d.cupo_maximo);
        if (!(min >= 1)) return falla('cupo_minimo', 'Escriba un número entero de 1 en adelante, sin puntos ni comas.');
        if (!(max >= 1)) return falla('cupo_maximo', 'Escriba un número entero, sin puntos ni comas.');
        if (max < min) return falla('cupo_maximo', `El máximo no puede ser menor que el mínimo (${min}).`);
        if (min === c.cupo_minimo && max === c.cupo_maximo) return falla('cupo_maximo', 'Son los mismos cupos que ya tiene: escriba los nuevos.');
        return guardaYComprueba({ tipo: 'curso_cupo', tipo_acreditacion: c.tipo_acreditacion, modalidad: c.modalidad, cupo_minimo: min, cupo_maximo: max,
          motivo: String(d.motivo_cupo || '').trim(), fundamento: String(d.fundamento_cupo || '').trim() },
          (x) => (x.curso || []).some((y) => y.tipo_acreditacion === c.tipo_acreditacion && y.modalidad === c.modalidad && y.cupo_minimo === min && y.cupo_maximo === max),
          `los cupos de ${APD.cursoLargo(c.tipo_acreditacion, c.modalidad)}`,
          { entidad: 'curso', id: idCurso(c), vio: [c.cupo_minimo, c.cupo_maximo], de: (x) => [suyo(x).cupo_minimo, suyo(x).cupo_maximo], dice: (v) => `de ${v[0]} a ${v[1]} personas`, pon: (x) => { cursoActual = suyo(x); } }).then(() => ({ curso: idCurso(c) }));
      },
      alFallar(e) { APD.muestraRechazo(e, formCupo); },
      alEnviar(r) { alDia(formCupo); location.href = P.conHecho(`configuracion.html?hecho=cupo_curso&curso=${encodeURIComponent(r.curso)}`); }
    });

    /* Registrar la reducción de un año o corregir la registrada (administración) */
    const formReduccion = $('#form-reduccion');
    const dmaDe = (iso) => APD.diaDe(iso).split('-').reverse().join('/');
    const agregaReduccion = $('[data-reduccion-agregar]');
    const reduccionVista = Object.fromEntries((datos.reduccion_cuota || []).map((r) => [r.anio, r]));
    let anioAbierto = null; // el que se corrige; null al registrar uno nuevo
    function abreReduccion(r, boton, lugar) {
      anioAbierto = r ? r.anio : null;
      ponValor('modo', r ? 'corregir' : 'nueva');
      ponValor('porcentaje', r ? String(r.porcentaje) : '');
      ponValor('vigente_desde', r ? dmaDe(r.vigente_desde) : ''); ponValor('vigente_hasta', r ? dmaDe(r.vigente_hasta) : '');
      ponValor('oficio', r ? r.oficio : ''); ponValor('motivo_reduccion', '');
      const titulo = r ? `Corregir la reducción de ${r.anio}` : 'Registrar la reducción de otro año';
      $('[data-reduccion-titulo]').textContent = titulo;
      abreEditor($('[data-editor-reduccion]'), boton, lugar, titulo);
    }
    agregaReduccion.addEventListener('click', () => siSeDescarta(agregaReduccion, () => abreReduccion(null, agregaReduccion, $('[data-reduccion-agregar-marco]'))));
    $('[data-reducciones]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-corregir-reduccion]');
      if (b) siSeDescarta(b, () => abreReduccion(reducciones.find((x) => String(x.anio) === b.dataset.corregirReduccion), b, b.closest('.config-valor')));
    });
    $('[data-cancelar-reduccion]').addEventListener('click', () => cierraEditor(true));
    FormKit.iniciar(formReduccion, {
      enviar(payload) {
        const d = payload.datos;
        const anio = anioAbierto;
        const iso = (v) => (window.FORMKIT_VALIDACIONES && FORMKIT_VALIDACIONES.isoDeDma(v)) || '';
        const r = { porcentaje: /^\d{1,2}$/.test(String(d.porcentaje || '').trim()) ? Number(d.porcentaje) : NaN, vigente_desde: iso(d.vigente_desde), vigente_hasta: iso(d.vigente_hasta), oficio: String(d.oficio || '').trim() };
        const regla = APD.reglaReduccion(datos, r, anio);
        if (regla.error) return falla(regla.campo, regla.error);
        const igual = (x) => x.anio === regla.anio && x.porcentaje === r.porcentaje && APD.diaDe(x.vigente_desde) === r.vigente_desde && APD.diaDe(x.vigente_hasta) === r.vigente_hasta && x.oficio === r.oficio;
        if (reducciones.some(igual)) return falla('porcentaje', 'No cambió ningún dato: corrija lo que haga falta o cancele.');
        return guardaYComprueba(Object.assign({ tipo: 'reduccion_cuota', motivo: String(d.motivo_reduccion || '').trim() }, r, anio ? { anio } : {}),
          (x) => (x.reduccion_cuota || []).some(igual), `la reducción de ${regla.anio}`,
          { entidad: 'reduccion_cuota', id: String(regla.anio), vio: reduccionVista[regla.anio] || null, de: (x) => (x.reduccion_cuota || []).find((y) => y.anio === regla.anio) || null,
            dice: (v) => (v ? reduccionTexto(v) : 'sin reducción registrada'), pon: (x) => { const y = (x.reduccion_cuota || []).find((z) => z.anio === regla.anio); reduccionVista[regla.anio] = y; if (y) { anioAbierto = y.anio; ponValor('modo', 'corregir'); } } }).then(() => ({ anio: regla.anio }));
      },
      alFallar(e) { APD.muestraRechazo(e, formReduccion); },
      alEnviar(r) { alDia(formReduccion); location.href = P.conHecho(`configuracion.html?hecho=reduccion&clave=${r.anio}`); }
    });

    /* Agregar, desactivar o volver a marcar un día inhábil (administración) */
    const formDia = $('#form-inhabil');
    const agregaInhabil = $('[data-inhabil-agregar]');
    agregaInhabil.addEventListener('click', () => siSeDescarta(agregaInhabil, () => {
      ['fecha', 'motivo_dia', 'fundamento_dia'].forEach((k) => ponValor(k, ''));
      abreEditor($('[data-editor-inhabil]'), agregaInhabil, $('[data-inhabil-agregar-marco]'), 'Agregar un día inhábil');
    }));
    $('[data-cancelar-inhabil]').addEventListener('click', () => cierraEditor(true));
    const vuelveDia = (que, fecha) => { location.href = P.conHecho(`configuracion.html?hecho=${que}&fecha=${fecha}`); };
    const inhabil = (d, fecha) => { const x = (d.dia_inhabil || []).find((y) => String(y.fecha).slice(0, 10) === fecha); return x ? x.activo !== false : null; };
    const diaVisto = {};
    const verDia = (fecha, quiere) => ({ entidad: 'dia_inhabil', id: fecha, quiere, vio: fecha in diaVisto ? diaVisto[fecha] : inhabil(datos, fecha), de: (x) => inhabil(x, fecha),
      dice: (v) => (v ? 'es inhábil' : v === false ? 'es hábil, porque se desactivó' : 'es hábil'), pon: (x) => { diaVisto[fecha] = inhabil(x, fecha); } });
    $('[data-inhabiles]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-dia]');
      if (!b) return;
      const fecha = b.dataset.dia;
      const activar = b.dataset.activo === 'no';
      const hacer = () => {
        cierraEditor(); // al guardar, la página se vuelve a cargar: lo escrito en otro formulario ya se aceptó descartar
        const libera = APD.ocupa(b);
        guardaYComprueba({ tipo: 'dia_inhabil', fecha, activo: activar, motivo: '' },
          (x) => (x.dia_inhabil || []).some((y) => String(y.fecha).slice(0, 10) === fecha && (y.activo !== false) === activar), `el cambio del ${fechaCorta(fecha)}`, verDia(fecha, activar))
          .then(() => vuelveDia(activar ? 'inhabil' : 'desactivado', fecha), (err) => {
            libera();
            APD.pintaAviso($('[data-aviso-configuracion]'), 'error', 'No se guardó', err.message || APD.textoNoGuardo(`el cambio del ${fechaCorta(fecha)}`, 'usted'), true);
          });
      };
      if (activar) { siSeDescarta(b, hacer); return; }
      // Desactivar devuelve el día a los plazos: se confirma (módulo modal del estándar)
      FormKit.confirma(b, {
        titulo: `¿El ${fechaCorta(fecha)} vuelve a ser hábil?`,
        consecuencias: ['Cuenta otra vez en los plazos en días hábiles y se pueden dar citas y cursos ese día.', 'Queda en la lista como desactivado: puede volver a marcarlo como inhábil.',
          sinGuardar() && `Se descarta lo que escribió sin guardar en «${nombreAbierto}».`],
        si: 'Sí, vuelve a ser hábil'
      }).then((si) => { if (si) hacer(); });
    });
    FormKit.iniciar(formDia, {
      enviar(payload) {
        const d = payload.datos;
        const iso = (window.FORMKIT_VALIDACIONES && FORMKIT_VALIDACIONES.isoDeDma(d.fecha)) || '';
        if (!iso) return falla('fecha', 'Escriba la fecha como dd/mm/aaaa.');
        const dia = new Date(`${iso}T12:00:00Z`).getUTCDay();
        if (dia === 0 || dia === 6) return falla('fecha', 'Sábado y domingo ya son inhábiles: elija un día de lunes a viernes.');
        const ya = (datos.dia_inhabil || []).find((x) => String(x.fecha).slice(0, 10) === iso);
        if (ya && ya.activo !== false) return falla('fecha', 'Ese día ya es inhábil.');
        return guardaYComprueba({ tipo: 'dia_inhabil', fecha: iso, activo: true, motivo: String(d.motivo_dia || '').trim(), fundamento: String(d.fundamento_dia || '').trim() },
          (x) => (x.dia_inhabil || []).some((y) => String(y.fecha).slice(0, 10) === iso && y.activo !== false), `el día ${fechaCorta(iso)}`, verDia(iso, true)).then(() => ({ iso }));
      },
      alFallar(e) { APD.muestraRechazo(e, formDia); },
      alEnviar(r) { alDia(formDia); vuelveDia('inhabil', r.iso); }
    });

    /* Registrar una falla del sistema (administración). Con la fecha escrita, dice a cuántas personas amplía y hasta cuándo */
    const formFalla = $('#form-falla');
    const isoDe = (v) => (window.FORMKIT_VALIDACIONES && FORMKIT_VALIDACIONES.isoDeDma(v)) || '';
    const alcance = $('[data-alcance]');
    const pintaAlcance = () => {
      const iso = isoDe(document.getElementById('falla_fecha').value);
      const a = iso && APD.alcanceFalla(datos, iso);
      if (!a || a.error) { alcance.replaceChildren(); return; }
      const k = a.solicitudes.length;
      const texto = k ? `${k === 1 ? '1 persona tenía' : `${k} personas tenían`} ese día como el último para corregir. Se ${k === 1 ? 'le' : 'les'} amplía hasta el ${APD.fechaLarga(a.limite)} y se ${k === 1 ? 'le' : 'les'} avisa por correo.`
        : 'A nadie se le vencía el plazo ese día: la falla queda registrada y ninguna fecha cambia.';
      // Sólo si cambió: así el lector de pantalla no lo repite con cada tecla
      if (alcance.textContent !== texto) alcance.replaceChildren(FormKit.aviso(el('div', { class: 'aviso' }), { tono: 'neutro', texto }));
    };
    ['input', 'change'].forEach((ev) => formFalla.addEventListener(ev, pintaAlcance));
    const agregaFalla = $('[data-falla-agregar]');
    agregaFalla.addEventListener('click', () => siSeDescarta(agregaFalla, () => {
      ['falla_fecha', 'motivo_falla'].forEach((k) => ponValor(k, ''));
      abreEditor($('[data-editor-falla]'), agregaFalla, $('[data-falla-agregar-marco]'), 'Registrar una falla');
    }));
    $('[data-cancelar-falla]').addEventListener('click', () => cierraEditor(true));
    FormKit.iniciar(formFalla, {
      enviar(payload) {
        const d = payload.datos;
        const iso = isoDe(d.falla_fecha);
        if (!iso) return falla('falla_fecha', 'Escriba la fecha como dd/mm/aaaa.');
        const a = APD.alcanceFalla(datos, iso);
        if (a.error) return falla('falla_fecha', a.error);
        return guardaYComprueba({ tipo: 'falla_sistema', fecha: iso, motivo: String(d.motivo_falla || '').trim(), limite_nuevo: a.limite, ampliadas: a.solicitudes.map((s) => ({ id: s.id, observada_en: s.estado_desde })) },
          (x) => (x.falla_sistema || []).some((y) => APD.diaDe(y.fecha) === iso), `la falla del ${fechaCorta(iso)}`).then(() => ({ iso }));
      },
      alFallar(e) { APD.muestraRechazo(e, formFalla); },
      alEnviar(r) { alDia(formFalla); vuelveDia('falla', r.iso); }
    });
  }).catch(() => {
    $('[data-cuenta]').textContent = 'No se pudo cargar la configuración. Intente de nuevo más tarde.';
  });
}());
