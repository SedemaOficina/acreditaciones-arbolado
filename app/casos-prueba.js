/* casos-prueba.js · Casos de prueba con nombre (sólo en la versión de prueba)

   El menú de pruebas (app/pruebas.config.js, con el estándar «menu-de-pruebas») los ofrece en «Ir a un caso», agrupados
   por etapa: las fases del trámite, más los trámites cerrados y, al final, el personal por papel. Cada caso dice qué
   probar y qué debe pasar (DEBE, abajo). Cada caso busca en los datos ficticios la primera persona que lo cumple (sin repetir
   persona entre casos); si ninguna lo cumple, el caso no se ofrece. Así la lista se mantiene sola cuando cambian los
   ficticios (herramientas/ficticios.mjs, que trae una persona para cada caso).

   Tipos de caso: con persona (entra con su sesión a «Mis trámites»), «nueva» (crea una cuenta de prueba), del
   registro anterior (abre «Crea tu cuenta» llenada con su CURP) y del personal (abre la pantalla de su papel).

   Se carga en el navegador y en Node (herramientas/probar-sitio.mjs comprueba que todos los casos encuentran
   persona). Se quita en la etapa 3 junto con el acceso simulado. */
(function (global) {
  'use strict';
  const A = () => global.APD;

  /* Ayudas para las condiciones: s = la solicitud más reciente; acs = sus acreditaciones */
  const sit = (d, a) => (a ? A().situacion(d, a) : null);
  const de = (acs, tipo) => acs.find((a) => a.tipo_acreditacion === tipo);
  const activa = (d, p) => A().solicitudesDe(d, p).some((x) => !A().FINALES.includes(x.estado));
  const grupoDe = (d, s) => {
    const i = s && d.inscripcion.find((x) => x.solicitud_id === s.id && x.activa);
    return i ? d.grupo.find((g) => g.id === i.grupo_id) : null;
  };
  const acredDe = (d, s) => (s ? d.acreditacion.find((a) => a.solicitud_id === s.id) : null);
  function vueltas(d, s) { return d.revision.filter((r) => r.solicitud_id === s.id).length; }

  /* [perfil, nombre, [[etapa, [[clave, texto, qué se puede probar, condición(persona, solicitud, acreditaciones, datos)]]]]] */
  const PERFILES = [
    ['nueva', 'Persona nueva', [
      ['Sin cuenta todavía', [
        ['nueva', 'Persona nueva, sin trámites', 'Crear la cuenta paso por paso y hacer una solicitud desde cero.', null]
      ]]
    ]],
    ['poda', 'Podador (poda y derribo)', [
      ['Solicitud en revisión', [
        ['borrador', 'Borrador sin enviar', 'Retomar una solicitud guardada.', (p, s) => s && s.estado === 'borrador'],
        ['enviada', 'Enviada, en revisión documental', 'Ver qué ve la persona mientras se revisa.',
          (p, s, acs, d) => s && s.estado === 'enviada' && s.modalidad !== 'renovacion' && s.tipo_acreditacion === 'poda' && vueltas(d, s) === 0],
        ['reenviada', 'Reenviada con correcciones (2.ª vuelta)', 'Ver la solicitud que vuelve a revisión con lo corregido.',
          (p, s, acs, d) => s && s.estado === 'enviada' && vueltas(d, s) > 0 && !A().revisionDeLaUltima(d, s)],
        // Máximo dos oportunidades para corregir (ajustes del equipo, 25/10/2026)
        ['obs-poda', 'Con observaciones', 'Corregir los documentos con observaciones y reenviar; ver «Te quedan 2 oportunidades para corregir».',
          (p, s, acs, d) => s && s.estado === 'con_observaciones' && s.tipo_acreditacion === 'poda' && !(A().oportunidades(d, s) || {}).ultima && !A().ampliacionCorreccion(d, s)],
        ['obs-ultima', 'Con observaciones por segunda vez: su última oportunidad', 'Ver «Esta es tu última oportunidad para corregir» en «Mis trámites» y al corregir.',
          (p, s, acs, d) => s && (A().oportunidades(d, s) || {}).ultima],
        ['obs-ampliada', 'Con observaciones y el plazo ampliado por una falla del sistema', 'Ver por qué cambió su fecha límite.',
          (p, s, acs, d) => A().ampliacionCorreccion(d, s)],
        ['reenviada-ultima', 'Reenviada con su segunda corrección', 'Ver la solicitud en su última revisión: si siguen las observaciones, se cierra.',
          (p, s, acs, d) => A().revisionDeLaUltima(d, s)]
      ]],
      ['Cita de cotejo documental', [
        ['cita', 'Cita de cotejo documental asignada', 'Ver la fecha, el lugar y los datos de pago.',
          (p, s) => s && s.estado === 'validada_en_linea' && !s.cita_motivo && !s.cotejo_pausa],
        ['cita-reduccion', 'Cita con la cuota reducida (personal de la Secretaría)', 'Ver el monto a pagar con la reducción del año ya descontada.',
          (p, s) => s && s.estado === 'validada_en_linea' && Boolean(s.reduccion_porcentaje)],
        ['cita-inasistencia', 'Cita nueva: no se presentó a la primera', 'Ver el aviso de la cita nueva y que no pague dos veces.',
          (p, s) => s && s.estado === 'validada_en_linea' && s.cita_motivo === 'inasistencia'],
        ['cita-sin-pago', 'Cita nueva: no llevó el comprobante de pago', 'Ver los pasos: si ya pagó, llevar ese comprobante.',
          (p, s) => s && s.estado === 'validada_en_linea' && s.cita_motivo === 'sin_pago'],
        ['cita-pausa', 'Cita en pausa hoy: un documento no coincidió', 'Cargar el documento correcto y ver la cita lista para retomar.',
          (p, s, acs, d) => s && s.cotejo_pausa && !A().pausaVencida(d, s)],
        ['pausa-vencida', 'La pausa venció (era de otro día)', 'Ver que ya no se puede cargar: la solicitud regresa con observaciones.',
          (p, s, acs, d) => s && A().pausaVencida(d, s)]
      ]],
      ['Curso', [
        ['espera', 'En espera de curso', 'Ver qué sigue después del cotejo documental: que se le asigne un grupo del curso.',
          (p, s, acs, d) => s && s.estado === 'lista_para_curso' && s.modalidad !== 'renovacion' && s.tipo_acreditacion === 'poda' && !/^Grupo cancelado/.test((d.inscripcion.filter((i) => i.solicitud_id === s.id).pop() || {}).motivo_baja || '')],
        ['grupo-cancelado', 'Su grupo se canceló: de vuelta en espera', 'Ver el aviso de grupo cancelado y que conserva su antigüedad.',
          (p, s, acs, d) => s && s.estado === 'lista_para_curso' && /^Grupo cancelado/.test((d.inscripcion.filter((i) => i.solicitud_id === s.id).pop() || {}).motivo_baja || '')],
        ['grupo-por-confirmar', 'Con grupo todavía por confirmar', 'Ver que la fecha propuesta no se da como segura.',
          (p, s, acs, d) => s && s.estado === 'inscrita' && (grupoDe(d, s) || {}).estado === 'en_integracion'],
        ['grupo', 'Con grupo confirmado', 'Ver las fechas del curso, qué llevar y la calificación mínima.',
          (p, s, acs, d) => s && s.estado === 'inscrita' && ['confirmado', 'en_curso'].includes((grupoDe(d, s) || {}).estado)],
        // El grupo del caso va del lunes 5 al viernes 9/10 (sesión de trabajo del 23/10/2026: de lunes a viernes): ya no es «hoy»
        ['aprobada', 'Aprobó, pero su institución todavía debe', 'Ver que su acreditación espera a que la institución termine de pagar.', (p, s) => s && s.estado === 'aprobada']
      ]],
      ['Acreditación', [
        ['por-recoger', 'Aprobó: acreditación emitida, credencial por recoger', 'Ver cuándo y dónde recogerla.',
          (p, s, acs, d) => s && s.estado === 'acreditada' && !(acredDe(d, s) || {}).entregada_en],
        ['acreditada', 'Acreditación emitida y credencial entregada', 'Ver la acreditación vigente y la solicitud entre las anteriores.',
          (p, s, acs, d) => s && s.estado === 'acreditada' && Boolean((acredDe(d, s) || {}).entregada_en) && !activa(d, p)],
        ['por-vencer', 'Acreditación por vencer, sin trámite', 'Ver «Renovar» y cuántos días faltan.',
          (p, s, acs, d) => sit(d, de(acs, 'poda')) === 'por_vencer' && !activa(d, p)],
        // Renovada a tiempo (decisión de Liber del 26/12/2026): la vigente y la que empieza cuando ésta vence
        ['renovada', 'Renovada a tiempo: la nueva todavía no empieza', 'Ver las dos acreditaciones: con cuál se trabaja hoy y desde cuándo vale la nueva.',
          (p, s, acs, d) => acs.some((a) => sit(d, a) === 'por_iniciar' && a.entregada_en)],
        ['renov-enviada', 'Renovación enviada, en revisión', 'Ver una renovación mientras se revisa.',
          (p, s) => s && s.modalidad === 'renovacion' && s.tipo_acreditacion === 'poda' && s.estado === 'enviada'],
        ['renov-espera', 'Renovación con cotejo documental terminado, en espera de curso', 'Ver una renovación que ya pasó el cotejo documental.',
          (p, s) => s && s.modalidad === 'renovacion' && s.estado === 'lista_para_curso' && s.tipo_acreditacion === 'poda'],
        ['no-renovable', 'Vencida hace más de un año', 'Ver que ya no se renueva: se tramita como solicitud nueva.',
          (p, s, acs, d) => sit(d, de(acs, 'poda')) === 'vencida_no_renovable'],
        // Cancelada por la Secretaría (P120, sesión de trabajo del 23/10/2026)
        ['acred-cancelada', 'Acreditación cancelada por la Secretaría', 'Ver que ya no está vigente, el motivo y el fundamento, y que no aparece «Renovar».',
          (p, s, acs, d) => acs.some((a) => sit(d, a) === 'cancelada')]
      ]],
      /* Reposición de la credencial por pérdida o robo (P140, sesión de trabajo del 23/10/2026) */
      ['Reposición de la credencial', [
        ['repos-puede', 'Credencial vigente: pedir su reposición', 'Pedir la reposición por pérdida o robo, con el acta que levantó.',
          (p, s, acs, d) => !activa(d, p) && acs.some((a) => !A().porQueNoReponer(d, a)) && !acs.some((a) => A().reposicionesDe(d, a).length)],
        ['repos-solicitada', 'Pidió la reposición: acta en revisión', 'Ver que la Secretaría revisa su acta.',
          (p, s, acs, d) => acs.some((a) => (A().reposicionAbierta(d, a) || {}).estado === 'solicitada')],
        ['repos-observada', 'Reposición con observaciones en el acta', 'Ver qué corregir y cargar el acta corregida.',
          (p, s, acs, d) => acs.some((a) => (A().reposicionAbierta(d, a) || {}).estado === 'con_observaciones')],
        ['repos-aceptada', 'Acta aceptada: pagar y recoger la credencial', 'Ver la cuota de reposición y dónde recoger la credencial.',
          (p, s, acs, d) => acs.some((a) => (A().reposicionAbierta(d, a) || {}).estado === 'acta_aceptada')],
        ['repos-repuesta', 'Credencial repuesta', 'Ver la fecha de la reposición: la acreditación conserva su número y su vigencia.',
          (p, s, acs, d) => acs.some((a) => (A().reposicionesDe(d, a)[0] || {}).estado === 'repuesta')]
      ]],
      ['Terminada sin acreditación', [
        ['no-acreditada', 'No acreditada (calificación menor a la mínima)', 'Ver el resultado del examen.', (p, s) => s && s.estado === 'no_acreditada'],
        ['sin-examen', 'Sin derecho a examen (asistencia insuficiente)', 'Ver el resultado por asistencia.', (p, s) => s && s.estado === 'sin_derecho_examen'],
        ['dos-inasistencias', 'Cerrada: no se presentó dos veces a la cita', 'Ver el cierre por inasistencias y que puede iniciar otra.',
          (p, s) => s && A().cerradaPorInasistencia(s)],
        ['sin-atender', 'Cerrada por no corregir a tiempo', 'Ver la solicitud que se cerró porque venció el plazo para corregir.',
          (p, s) => s && s.estado === 'concluida_sin_atender' && !A().cerradaPorInasistencia(s) && !A().cerradaSinOportunidades(s)],
        ['sin-oportunidades', 'Cerrada: se agotaron las oportunidades de corrección', 'Ver el motivo del cierre y una sola acción: «Iniciar una solicitud nueva».',
          (p, s) => A().cerradaSinOportunidades(s)],
        ['cancelada', 'Cancelada por la persona', 'Ver una solicitud cancelada.', (p, s) => s && s.estado === 'cancelada']
      ]]
    ]],
    ['dictaminador', 'Dictaminador técnico', [
      /* Antes de empezar (sesión de trabajo del 23/10/2026): para pedirla por primera vez hace falta la poda durante al menos
         dos años consecutivos (APD.podaContinuaDesde, como apd.poda_continua_desde) */
      ['Antes de empezar: dos años de poda', [
        ['dict-puede', 'Con la poda dos años o más, sin corte', 'Ver que puede iniciar la solicitud de dictaminador.',
          (p, s, acs, d) => !de(acs, 'dictaminador') && !d.solicitud.some((x) => x.solicitante_id === p.id && x.tipo_acreditacion === 'dictaminador') && A().opciones(d, p, []).dictaminador.disponible],
        ['dict-menos-dos', 'Con la poda desde hace menos de dos años', 'Ver por qué todavía no puede pedirla y desde cuándo podrá.',
          (p, s, acs, d) => acs.filter((a) => a.tipo_acreditacion === 'poda').length === 1 && A().opciones(d, p, []).dictaminador.clave === 'dos_anios'],
        ['dict-corte', 'Con un corte en su poda (renovó fuera de plazo)', 'Ver que la cuenta de los dos años empezó otra vez.',
          (p, s, acs, d) => acs.filter((a) => a.tipo_acreditacion === 'poda').length > 1 && A().opciones(d, p, []).dictaminador.clave === 'dos_anios']
      ]],
      ['Solicitud', [
        ['obs-dict', 'Con observaciones', 'Corregir las observaciones de una solicitud de dictaminador.',
          (p, s) => s && s.estado === 'con_observaciones' && s.tipo_acreditacion === 'dictaminador'],
        ['perfil', 'Podría no cumplir el perfil, en revisión', 'Ver el aviso de perfil; en la revisión, decidir con el comprobante de estudios.',
          (p, s) => s && s.estado === 'enviada' && s.perfil_academico === 'no_cumple'],
        ['rechazada', 'Rechazado por perfil', 'Leer el motivo del rechazo.', (p, s) => s && s.estado === 'rechazada']
      ]],
      ['Vigencia y renovación', [
        ['dict-renov', 'Renovación de dictaminador', 'Ver la renovación de dictaminador con la poda vigente (sin años de experiencia).',
          (p, s) => s && s.modalidad === 'renovacion' && s.tipo_acreditacion === 'dictaminador'],
        ['dict-poda-vencida', 'Dictaminador por vencer con la poda vencida', 'Ver por qué no aparece «Renovar»: primero se renueva la de poda (R43).',
          (p, s, acs, d) => ['vigente', 'por_vencer'].includes(sit(d, de(acs, 'dictaminador'))) && ['vencida_renovable', 'vencida_no_renovable'].includes(sit(d, de(acs, 'poda'))) && !activa(d, p)]
      ]]
    ]],
    ['kobo', 'Del registro anterior (Kobo), sin cuenta', [
      ['Activar la cuenta', [
        ['kobo-vigente', 'Con su poda vigente', 'Crear la cuenta con su CURP y ver sus acreditaciones anteriores.',
          (p, s, acs, d) => p.estado === 'sin_activar' && sit(d, de(acs, 'poda')) === 'vigente' && !de(acs, 'dictaminador')],
        ['kobo-renovar', 'Para renovar (primera renovación en el sistema)', 'Crear la cuenta y renovar: carga todos los documentos, como una nueva.',
          (p, s, acs, d) => p.estado === 'sin_activar' && acs.some((a) => ['por_vencer', 'vencida_renovable'].includes(sit(d, a)))]
      ]]
    ]],
    /* Personal, por papel (menú simplificado, decisión de Liber del 11/12/2026): cada caso abre su pantalla con su perfil */
    ['personal', 'Personal de la Secretaría', [
      ['Atención de trámites', [
        ['personal', 'Revisar solicitudes', 'Revisar las solicitudes enviadas, un documento a la vez: validar con cita, observar o rechazar.', null, 'revision.html'],
        // La revisión de la segunda corrección (ajustes del equipo, 25/10/2026): es la última oportunidad de la persona
        ['personal-ultima-revision', 'Revisar una segunda corrección', 'Su última oportunidad: si algo sigue con observación, «Cerrar la solicitud».', null, 'revisar.html?folio=APD-S-2026-00062'],
        // Reducción anual de la cuota (Liber, 29/12/2026): la confirma quien revisa
        ['personal-reduccion', 'Revisar a personal de la Secretaría (reducción de cuota)', 'Aceptar sus documentos y contestar si tiene autorizada la reducción.', null, 'revisar.html?folio=APD-S-2026-00089'],
        ['personal-citas', 'Atender citas de cotejo documental', '¿Es la persona?, documentos originales, pago, resultado (pausa, inasistencia). La factura la carga Facturación después.', null, 'citas.html'],
        // Perfil «Facturación» (bloque 3 de facturación, decisión D5 de Liber, 13/12/2026)
        ['personal-facturacion', 'Cargar la factura de un pago', 'Perfil «Facturación»: la persona que ya pasó su cita espera su factura; cargar el PDF y el XML. Sin factura no entra a la espera de grupo.', null, 'facturacion.html'],
        ['personal-ventanilla', 'Consulta de trámites', 'Buscar a una persona por CURP, nombre o folio y ver en qué va su trámite.', null, 'ventanilla.html']
      ]],
      ['Grupos y capacitación', [
        // «Grupos» (rediseño del 22/12/2026): se arma desde el renglón del curso, en una sola pantalla
        ['personal-grupos', 'Armar un grupo', 'Desde el curso con 5 personas o más en espera: la semana y quiénes van; lo confirma Capacitación.', null, 'grupos.html'],
        ['personal-programar', 'Completar un grupo', 'A un grupo por confirmar le salió una persona y le falta 1: agregar a quien más espera.', null, 'grupos.html?grupo=APD-G-2026-004&paso=3'],
        // Perfil «capacitación» (ajustes del equipo, 25/10/2026): asigna la persona instructora y confirma el grupo
        ['personal-capacitacion', 'Asignar instructores y confirmar grupos', 'Perfil «Capacitación»: asignar persona instructora (solo las libres esas fechas) y confirmar el grupo con el mínimo.', null, 'grupos.html?perfil=capacitacion'],
        ['personal-material', 'Subir el material de estudio', 'Subir, reemplazar, publicar u ocultar los documentos para el examen.', null, 'material-personal.html'],
        // Configuración (bloque 3, 13/12/2026)
        ['personal-configuracion', 'Cambiar horarios, lugares y plazos', 'Perfil «Administración»: el valor nuevo con su motivo; los plazos de los lineamientos, con el acuerdo de la Gaceta. Días inhábiles y reducción de cuota del año.', null, 'configuracion.html']
      ]],
      ['Instructor(a)', [
        ['personal-asistencia', 'Capturar la asistencia', 'La asistencia de cada día del curso.', null, 'mis-grupos.html'],
        ['personal-examen', 'Aplicación de examen', 'Pasar lista el último día (cuenta como asistencia), seguir el examen y ver los resultados.', null, 'aplicar.html?folio=APD-G-2026-003'],
        // Cancelaban instructores y directivos (P120); desde el 15/12/2026, sólo la Dirección y la administración
        ['personal-cancelar-instructor', 'Consultar acreditaciones (instructor)', 'Entrar a una sección que no es de su perfil.', null, 'acreditaciones.html?perfil=instructor']
      ]],
      // Perfil «Directivo» (P201, decisión de Liber del 26/10/2026), distinto de la administración del sistema
      ['Directivo', [
        ['personal-directivo', 'Cancelar una acreditación (directivo)', 'Consultar las acreditaciones y cancelar una vigente, con motivo y fundamento.', null, 'acreditaciones.html?perfil=directivo'],
        ['personal-directivo-grupos', 'Consultar los grupos (directivo)', 'Ver los grupos y su ficha, solo de lectura.', null, 'grupos.html?perfil=directivo']
      ]],
      // Reposición de credenciales (P140, sesión de trabajo del 23/10/2026)
      ['Acreditaciones', [
        ['personal-acreditaciones', 'Reponer una credencial', 'Revisar el acta y entregar la credencial repuesta con la factura de la cuota.', null, 'reposiciones.html']
      ]]
    ]]
  ];

  /* Qué debe pasar en cada caso (estándar del menú de pruebas, sección 4): lo que se ve al llegar, con las palabras de la
     pantalla. Un caso nuevo sin su «debe» lo marca MenuPruebas.comprobar() en la consola y en las pruebas. */
  const DEBE = {
    nueva: '«Mis trámites» dice que no tiene solicitudes y ofrece «Iniciar una solicitud».',
    borrador: 'La solicitud sale como «Borrador», con «Continuar solicitud».',
    enviada: 'Dice «En revisión documental» y la fecha límite de la Secretaría.',
    reenviada: 'Dice «Segunda revisión» y qué documento corrigió.',
    'obs-poda': 'Dice qué corregir, hasta cuándo y «Te quedan 2 oportunidades para corregir».',
    'obs-ultima': 'Dice «Esta es tu última oportunidad para corregir» y qué pasa si siguen las observaciones.',
    'obs-ampliada': 'Dice «Se amplió tu plazo para corregir», el día de la falla y la fecha nueva.',
    'reenviada-ultima': 'Dice «Tercera revisión» y qué documento corrigió.',
    cita: 'Dice el día, la hora y el lugar de la cita, con los datos para pagar.',
    'cita-reduccion': 'En los datos para pagar, el monto ya reducido y de qué cuota se descontó.',
    'cita-inasistencia': 'Dice que no se presentó, la cita nueva y que lleve el comprobante si ya pagó.',
    'cita-sin-pago': 'Dice que no presentó su comprobante, la cita nueva y que no pague otra vez.',
    'cita-pausa': 'Dice qué documento no coincidió y ofrece cargar el correcto hoy mismo.',
    'pausa-vencida': 'Dice «La pausa venció» y que la solicitud regresa con observaciones; ya no deja cargar.',
    espera: 'Dice que espera grupo y qué sigue; todavía no hay fecha.',
    'grupo-cancelado': 'Dice que su grupo se canceló y que está otra vez en espera, sin perder su antigüedad.',
    'grupo-por-confirmar': 'Dice «Grupo por confirmar» y que la fecha propuesta puede cambiar.',
    grupo: 'Dice las fechas, el horario y el lugar del curso, y qué día es el examen.',
    aprobada: 'Dice «Aprobada», su calificación y que su acreditación espera el pago de su institución.',
    'por-recoger': 'Dice «Acreditación emitida», su calificación y dónde recoger la credencial.',
    acreditada: 'La acreditación sale «Vigente» y la solicitud, entre las anteriores.',
    'por-vencer': 'Dice «Vigente · por vencer», cuántos días faltan y ofrece «Renovar».',
    renovada: 'La primera dice «Vigente · ya renovada» y hasta cuándo se usa; la segunda, «Renovación por iniciar» y desde qué día.',
    'renov-enviada': 'La renovación sale «En revisión documental» junto a la acreditación por vencer.',
    'renov-espera': 'La renovación espera grupo; el curso es de un día y ese día es el examen.',
    'no-renovable': 'Dice que venció hace más de un año y no aparece «Renovar».',
    'acred-cancelada': 'Dice «Cancelada», el motivo y el fundamento; no aparece «Renovar».',
    'repos-puede': 'La credencial vigente ofrece «Pedir la reposición de tu credencial».',
    'repos-solicitada': 'Dice «Reposición: acta en revisión» y la fecha en que la pidió.',
    'repos-observada': 'Dice qué le falta al acta y ofrece «Cargar el acta corregida».',
    'repos-aceptada': 'Dice cuánto pagar y dónde recoger la credencial.',
    'repos-repuesta': 'Dice la fecha de la reposición; el número y la vigencia son los mismos.',
    'no-acreditada': 'Dice «No acreditada», su calificación y la mínima.',
    'sin-examen': 'Dice «Sin derecho a examen», su asistencia y la mínima.',
    'dos-inasistencias': 'Dice «Cerrada: no te presentaste» y que puede iniciar otra.',
    'sin-atender': 'Dice «Cerrada: no se corrigió a tiempo» y que puede iniciar otra.',
    'sin-oportunidades': 'Dice que se agotaron las oportunidades y ofrece «Iniciar una solicitud nueva».',
    cancelada: 'Dice «Cancelada» y el motivo.',
    'dict-puede': 'Ofrece «Iniciar una solicitud», con la de dictaminador disponible.',
    'dict-menos-dos': 'Dice que necesita dos años de poda y la fecha desde la que podrá pedirla.',
    'dict-corte': 'La cuenta de los dos años empieza en la acreditación posterior al corte y dice desde cuándo podrá.',
    'obs-dict': 'Dice qué corregir de los comprobantes de experiencia y hasta cuándo.',
    perfil: 'La persona ve su solicitud «En revisión documental»; el perfil lo decide quien revisa.',
    rechazada: 'Dice «Rechazada» y el motivo completo.',
    'dict-renov': 'La renovación de dictaminador va en curso y la poda sigue vigente.',
    'dict-poda-vencida': 'La de dictaminador no ofrece «Renovar» y dice que primero renueve la de poda.',
    'kobo-vigente': '«Crea tu cuenta» llega llenada; al crearla se ven sus acreditaciones anteriores.',
    'kobo-renovar': '«Crea tu cuenta» llega llenada; al crearla, su acreditación ofrece «Renovar».',
    personal: 'Arriba, las que llevan más días; cada una abre su revisión.',
    'personal-ultima-revision': 'Dice «Tercera revisión» y «Última oportunidad»; con una observación, la solicitud se cierra.',
    'personal-reduccion': 'En «Resultado» pregunta por la reducción y dice cuánto pagaría con y sin ella.',
    'personal-citas': 'Las citas de hoy, con «Atender» o «Retomar».',
    'personal-facturacion': 'Las personas con su pago verificado; al cargar la factura pasan a esperar grupo.',
    'personal-ventanilla': 'Al buscar, sale lo mismo que la persona ve en «Mis trámites».',
    'personal-grupos': 'Cuántas personas esperan por curso y si ya alcanza para armar un grupo.',
    'personal-programar': 'Las personas que esperan salen marcadas y el grupo llega al mínimo.',
    'personal-capacitacion': '«Le toca a usted»: el grupo que falta confirmar, con su fecha límite.',
    'personal-material': 'Los documentos publicados, con editar, reemplazar y ocultar.',
    'personal-configuracion': 'Los valores por apartado; cada cambio pide su motivo.',
    'personal-asistencia': 'Su grupo en curso, con «Pasar asistencia» del día que toca.',
    'personal-examen': 'Tres momentos: pasar lista, examen y resultados.',
    'personal-cancelar-instructor': 'Dice que su perfil no abre esta sección y lleva a su inicio.',
    'personal-directivo': 'Al abrir una vigente aparece «Cancelar acreditación», que pide motivo y fundamento.',
    'personal-directivo-grupos': 'Dice «Solo consulta» y no hay acciones para cambiar un grupo.',
    'personal-acreditaciones': 'Las reposiciones, con lo que sigue en cada una: revisar el acta o entregar.'
  };

  /* Las 7 fases del trámite (la franja «Fase N de 7»), más los trámites cerrados (decisión de Liber del
     11/12/2026). Cada caso de una persona va en una sola etapa, en este orden. */
  const ETAPAS = [
    ['Cuenta y solicitud', ['nueva', 'kobo-vigente', 'kobo-renovar', 'borrador', 'dict-puede', 'dict-menos-dos', 'dict-corte']],
    ['Revisión en línea', ['enviada', 'reenviada', 'obs-poda', 'obs-ultima', 'obs-ampliada', 'reenviada-ultima', 'obs-dict', 'perfil', 'rechazada', 'renov-enviada']],
    ['Cotejo documental y pago', ['cita', 'cita-reduccion', 'cita-inasistencia', 'cita-sin-pago', 'cita-pausa', 'pausa-vencida']],
    ['Bandeja y grupos', ['espera', 'grupo-cancelado', 'grupo-por-confirmar', 'grupo', 'renov-espera']],
    ['Curso y examen', ['aprobada', 'no-acreditada', 'sin-examen']],
    ['Emisión y entrega', ['por-recoger', 'acreditada']],
    ['Vigencia y renovación (incluye reposición)', ['por-vencer', 'renovada', 'no-renovable', 'acred-cancelada', 'dict-renov', 'dict-poda-vencida',
      'repos-puede', 'repos-solicitada', 'repos-observada', 'repos-aceptada', 'repos-repuesta']],
    ['Trámites cerrados sin acreditación', ['dos-inasistencias', 'sin-atender', 'sin-oportunidades', 'cancelada']]
  ];
  const TIPO = { nueva: 'Nueva', poda: 'Poda', dictaminador: 'Dictaminador', kobo: 'Registro anterior' };
  const ETAPA_DE = Object.fromEntries(ETAPAS.flatMap(([, claves], i) => claves.map((k) => [k, i + 1])));

  /* → [{ perfil, perfilTexto, grupo, casos: [{ clave, texto, prueba, debe, persona?, pantalla?, migrada? }] }] */
  function lista(datos) {
    const usadas = new Set();
    const activas = datos.solicitante.filter((x) => x.estado === 'activa');
    const sinCuenta = datos.solicitante.filter((x) => x.estado === 'sin_activar');
    const grupos = [];
    for (const [perfil, perfilTexto, etapas] of PERFILES) {
      for (const [grupo, casos] of etapas) {
        const hallados = casos.map(([clave, texto, prueba, cumple, pantalla]) => {
          const debe = DEBE[clave];
          if (!cumple) return { clave, texto, prueba, debe, pantalla };
          const sirve = (x) => cumple(x, A().solicitudesDe(datos, x)[0], A().acreditacionesDe(datos, x), datos);
          const fuente = perfil === 'kobo' ? sinCuenta : activas;
          // De preferencia una persona que no se use en otro caso; si sólo hay una, se repite
          const p = fuente.find((x) => !usadas.has(x.id) && sirve(x)) || fuente.find(sirve);
          if (!p) return null;
          usadas.add(p.id);
          return perfil === 'kobo' ? { clave, texto, prueba, debe, persona: p, migrada: true } : { clave, texto, prueba, debe, persona: p };
        }).filter(Boolean);
        if (hallados.length) grupos.push({ perfil, perfilTexto, grupo, casos: hallados });
      }
    }
    return grupos;
  }
  /* Personas del registro anterior, todavía sin cuenta: se prueban creando la cuenta con su CURP */
  function migradas(datos) { return datos.solicitante.filter((x) => x.estado === 'sin_activar'); }
  const PERFIL_DE = Object.fromEntries(PERFILES.flatMap(([perfil, , etapas]) => etapas.flatMap(([, casos]) => casos.map(([k]) => [k, perfil]))));

  /* → [{ n, titulo, casos: [{ …caso, tipo }] }]: las 8 etapas con los casos que encontraron persona */
  function porEtapa(datos) {
    const casos = lista(datos).filter((g) => g.perfil !== 'personal').flatMap((g) => g.casos.map((c) => Object.assign({ tipo: TIPO[g.perfil] }, c)));
    return ETAPAS.map(([titulo, claves], i) => ({ n: i + 1, titulo, casos: claves.map((k) => casos.find((c) => c.clave === k)).filter(Boolean) }));
  }
  /* → [{ grupo, casos }]: el personal, por papel */
  function personal(datos) { return lista(datos).filter((g) => g.perfil === 'personal'); }

  global.APD_CASOS_PRUEBA = {
    lista, migradas, porEtapa, personal,
    etapas: () => ETAPAS.map(([titulo]) => titulo),
    etapaDe: (clave) => ETAPA_DE[clave] || null,
    perfiles: () => PERFILES.map(([clave, texto]) => ({ clave, texto })),
    perfilDe: (clave) => PERFIL_DE[clave] || null,
    claves: () => Object.keys(PERFIL_DE)
  };
}(typeof window !== 'undefined' ? window : globalThis));
