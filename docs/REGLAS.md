# Reglas que impone la base

Lo que debe valer siempre vive en la base (`db/apd/03-apd-reglas.sql`), no en la pantalla: así se cumple
aunque alguien escriba sin pasar por la aplicación o por la carga masiva. Cada regla sale de
`docs/DECISIONES.md`. Este documento las resume; el código manda si hubiera diferencia.

## Solicitud

Transiciones admitidas (cualquier otra se rechaza con `transicion_invalida`):

| Desde | Hacia |
|---|---|
| `borrador` | `enviada`, `cancelada` |
| `enviada` | `con_observaciones`, `validada_en_linea`, `rechazada`, `cancelada` (y `concluida_sin_atender` sólo cuando la base convierte unas observaciones que agotaron las oportunidades de corrección: no se escribe a mano) |
| `con_observaciones` | `enviada`, `cancelada`, `concluida_sin_atender` (sólo el sistema) |
| `validada_en_linea` | `lista_para_curso`, `con_observaciones` (el cotejo documental no coincide), `cancelada`, `concluida_sin_atender` (sólo al registrar la cita) |
| `lista_para_curso` | `inscrita`, `cancelada` |
| `inscrita` | `lista_para_curso` (baja o grupo cancelado), `aprobada`, `no_acreditada`, `sin_derecho_examen`, `cancelada` |
| `aprobada` | `acreditada` |

| Paso | Lo mueve | La base exige |
|---|---|---|
| Alta | Persona solicitante | Elegibilidad (abajo). Una sola solicitud activa por persona y tipo de acreditación (`solicitud_activa`, con el folio de la que está en curso; el índice `solicitud_una_activa` queda como última defensa si dos altas llegan a la vez; auditoría «intentar romperlo», bloque 2) |
| → enviada | Persona solicitante | Documentos obligatorios en línea; estudios en los dos tipos (nivel; con licenciatura o posgrado, la carrera; con licenciatura, además, su situación —con posgrado se asume titulada—: `faltan_estudios`); en dictaminador nueva, la experiencia mínima de su perfil (`experiencia_insuficiente`; un perfil que no cumple sí se envía y lo revisa el personal; la renovación no vuelve a pedir la experiencia); en la primera renovación de quien viene de Kobo sin archivos en el sistema, todos los documentos, como una nueva (`faltan_documentos_kobo`); fotografía de frente de la persona; adscripción de la persona, que se copia a la solicitud. La elegibilidad no se vuelve a comprobar |
| → con_observaciones / validada_en_linea | Revisión (con una revisión registrada) | Para validar: todos los documentos aceptados y la cita asignada; en dictaminador, la carrera clasificada (`carrera_sin_clasificar`) y un perfil que cumple (`perfil_no_cumple`). Las observaciones necesitan un texto general o un documento observado. Una sola revisión por vuelta: si otra persona del personal ya la registró, la segunda se rechaza (`revision_ya_registrada`; ver «Dos personas a la vez»). **Máximo de oportunidades para corregir** (ajustes del equipo, 25/10/2026): cada revisión en línea con observaciones es una oportunidad (`apd.correcciones_usadas`); cuando una revisión con observaciones pasa de `oportunidades_correccion` (2), es decir, en la revisión de la segunda corrección siguen las observaciones, la base no regresa la solicitud: la cierra como `concluida_sin_atender`, con `motivo_cierre` «Se agotaron las oportunidades de corrección» (`apd.oportunidades_agotadas`, en `apd.solicitud_cambio`), y queda en la bitácora. La persona puede iniciar otra de inmediato (no ha pagado; ninguna regla de «una solicitud activa» lo impide: la cerrada ya terminó). Que el cotejo documental regrese la solicitud con observaciones no cuenta (no es una revisión; P206) |
| → rechazada | Revisión (revisión con resultado `rechazada`) | Sólo dictaminador cuyo perfil no cumple (`rechazo_sin_causa`): carrera clasificada como no afín, o estudios que el comprobante confirma por debajo del lineamiento. Motivo obligatorio (`rechazo_sin_motivo`), que se copia a `motivo_cierre`. Es final: la persona puede iniciar otra solicitud |
| Clasificar una carrera | Personal (`apd.carrera.grupo`) | Sólo el personal (`clasificacion_sin_permiso`); queda en la bitácora y las solicitudes abiertas con esa carrera recalculan perfil y experiencia mínima |
| → lista_para_curso | Cotejo documental | La factura del pago en PDF, cargada por el personal, con RFC, nombre o razón social y folio fiscal capturados, y la fotografía de la cuenta confirmada por el personal (en la cita no se toma otra, decisión 2026-10-17). Abre el expediente de la persona si es su primer cotejo documental (uno por CURP) y arranca la espera de grupo. Sin factura no hay grupo ni fecha. Además, todos los documentos en línea coincidieron (`documentos_sin_cotejar`) y la cita quedó atendida (`cotejo_sin_cita`). El folio fiscal no se repite en otra solicitud ni en una reposición, tampoco si se capturan a la vez (`folio_fiscal_repetido`, auditoría 2026-12-12, E2-01) |
| Cita de cotejo documental (`apd.cita`) | Personal | La crea la base al validar o al cambiar la cita (el cambio queda en la bitácora); con una cita abierta no se asigna otra (`cita_abierta`), y sólo el personal la asigna (`cita_de_personal`). Se cierra una vez (`cita_cerrada`): atendida, en pausa (con un documento marcado como no coincidente, `cotejo_sin_documento`; sólo ese día, `pausa_vencida`), con observaciones (la solicitud regresa), sin pago, no se presentó (a la segunda, la solicitud se cierra: `inasistencias_cotejo_maximas`) o no era la persona (la solicitud se concluye, art. 36, y la cuenta queda bloqueada; sólo la Secretaría la bloquea, `bloqueo_de_personal`, y la desbloquea la Dirección o la administración con motivo, `desbloqueo_sin_permiso` y `desbloqueo_sin_motivo`; auditoría C8, D4). Si la solicitud se cancela con la cita abierta, la base la cierra como `cancelada`, con el motivo (decisión 8, 2026-10-19); nadie la marca así a mano (`cita_sin_cancelacion`). En pausa la persona sólo carga el documento que no coincidió. `apd.cerrar_pausas_vencidas()` regresa con observaciones las pausas de días anteriores. Lo que pasó en una cita se registra su día, no antes (`cita_futura`), y una cita se da dentro de los `dias_habiles_cita` días hábiles siguientes (20), al validar o al dar una cita nueva: del siguiente día hábil al último del plazo (`cita_fuera_de_plazo`; P205, decisión de Liber del 26/10/2026, que sustituye al límite de 6 meses, `meses_adelanto_cita`), de lunes a viernes (`cita_en_fin_de_semana`) y de `cita_hora_desde` a `cita_hora_hasta` (9:30 a 14:30; `cita_fuera_de_horario`; P69, sesión de trabajo del 23/10/2026), con hasta `citas_por_horario` citas abiertas en cada horario (de prueba, 2; `cita_horario_lleno`; decisión de Liber del 19/12/2026). **Reprogramar** (auditoría C8, D2, 20/12/2026): con la cita por atender y antes de su día, el personal cambia la cita de la solicitud a petición de la persona, con motivo de al menos 10 caracteres (`reprogramar_sin_motivo`) y hasta `reprogramaciones_cita` veces por solicitud (1; `reprogramacion_agotada`); la anterior queda `reprogramada`, con el motivo, y no cuenta como inasistencia. En pausa o el mismo día no se reprograma (`cita_abierta`), y nadie la marca así a mano (`cita_sin_reprogramar`) |
| → inscrita | Al inscribir en un grupo | Ver «Grupos» |
| → aprobada / no_acreditada | Al capturar el examen | El resultado sale de la calificación contra el mínimo del curso |
| → sin_derecho_examen | Al concluir el grupo | Asistencia por debajo del mínimo |
| → acreditada | La base, en cuanto la persona aprueba (`apd.emitir_al_aprobar`) | Con la fecha del examen (`examen.presentado_en`), aunque la calificación se registre o se recalcule después; la credencial queda por entregar (decisión del 29/12/2026). Si la factura es en parcialidades (PPD), se queda en `aprobada`: la emite a mano quien atiende (`perfiles_atienden`), con la fecha del día, cuando Facturación confirma que la institución liquidó |
| → cancelada / concluida_sin_atender | Persona o personal (y la base: dos inasistencias al cotejo documental o las oportunidades de corrección agotadas) | Motivo. Cancela, del personal, sólo quien tiene un perfil de `perfiles_cancelan_solicitud` (`cancelar_sin_permiso`, 24/12/2026). `concluida_sin_atender` no la escribe nadie a mano: la pone la base al registrar la cita o la revisión, o el sistema (`cierre_de_sistema`, 24/12/2026). La persona cancela sólo la suya (`no_es_de_la_persona`) y hasta antes de su cotejo documental (`cancelar_tras_cotejo`); el personal, en cualquier estado abierto, con la causa al inicio del motivo (auditoría C8, D1, 20/12/2026). Si estaba en un grupo, sale de él. Al cancelar, su cita de cotejo documental abierta (por atender o en pausa) queda `cancelada`, con el motivo (decisión 8, 2026-10-19). La base guarda el estado anterior (`estado_antes_cierre`) |
| Reabrir (`rechazada`, `cancelada`, `concluida_sin_atender`, `sin_derecho_examen` → donde estaba) | Dirección o administración (`perfiles_reabren`; si no, `reabrir_sin_permiso`; la persona, `transicion_invalida`) | Auditoría C8, D3 (20/12/2026). Dentro de `dias_habiles_reabrir` días hábiles desde el cierre (10; `reabrir_fuera_de_plazo`), con motivo (`reabrir_sin_motivo`) y origen (cita, soporte o error del personal). Regresa a donde estaba (`apd.destino_reapertura`; otro destino, `reabrir_destino`; sin estado anterior, `reabrir_sin_destino`): la rechazada a revisión, la que quedó sin derecho a examen a la espera de grupo (sale del grupo concluido), la cancelada o concluida al paso en que estaba (con grupo, a la espera). A la cita, con una cita nueva (`reabrir_sin_cita`); cerrada por inasistencias, la última queda `anulada` y no cuenta (sólo así: `inasistencia_anulada`). No se reabre si la persona ya inició otra de esa acreditación (`reabrir_con_otra_activa`). Queda en `apd.correccion` (dato `estado_solicitud`) |
| Regresar el cotejo documental (`lista_para_curso` → `validada_en_linea`) | Dirección o administración (`perfiles_reabren`; `regresar_cotejo_sin_permiso`) | Repaso de la auditoría C8 (23/12/2026). Concluido por error y sin grupo todavía. Con motivo (`regresar_cotejo_sin_motivo`) y una cita nueva (`regresar_cotejo_sin_cita`). La cita anterior queda como atendida; para concluir otra vez se atiende la nueva. Conserva su factura y su antigüedad en la espera. Queda en `apd.correccion` (dato `estado_solicitud`) |
| Quitar la factura (en `lista_para_curso`) | Facturación o administración (`factura_de_facturacion`) | Repaso de la auditoría C8 (23/12/2026). Cargada en la solicitud equivocada y antes de que la persona tenga grupo, con motivo (`quitar_factura_sin_motivo`). Si ya no ampara a nadie queda retirada y su folio fiscal, libre; la de gobierno que ampara a otras sigue valiendo para ellas. Una factura retirada no se vuelve a ligar (`factura_retirada`): se carga otra vez. Queda en `apd.correccion` (dato `factura_quitada`). La pantalla avisa, sin bloquear, si el nombre y el RFC no son los de la persona |
| Calificación recalculada (P07) | Sólo el examen en línea (nadie del personal la escribe: `calificacion_no_se_escribe`) | Cuando se corrige la clave de una pregunta, con las respuestas guardadas y motivo; sólo calificaciones del examen en línea, sin acreditación emitida (`calificacion_emitida`; como se emite al aprobar, en la práctica es la de quien no aprobó o la de quien espera a que su institución liquide) y dentro de `dias_habiles_reabrir` días hábiles desde la captura (`calificacion_fuera_de_plazo`); sólo la calificación (`campo_inmutable`). El resultado se recalcula, aprobada ↔ no acreditada; nadie más lo cambia así (`transicion_invalida`). Queda en `apd.correccion` (dato `calificacion`, `recalculo`) |

**Elegibilidad** (al iniciar la solicitud, y otra vez sólo si en borrador cambia el curso o la acreditación a renovar):
- Las dos acreditaciones: `edad_minima` (18) años cumplidos ese día, con la fecha de nacimiento de la CURP
  (`apd.curp_nacimiento`; `menor_de_edad`; P138, sesión de trabajo del 23/10/2026).
- Dictaminador: acreditación de poda vigente ese día.
- Dictaminador por primera vez: la de poda durante al menos `anios_poda_dictaminador` (2) años consecutivos
  (`poda_menos_de_dos_anios`; sesión de trabajo del 23/10/2026). `apd.poda_continua_desde(persona, día)` parte de la poda
  vigente y va hacia atrás: la anterior cuenta si la siguiente empezó (`vigente_desde`) a más tardar `dias_tolerancia_continuidad` (30)
  días naturales después de su vencimiento; si no, ahí hay un corte y la cuenta empieza en la siguiente. Una cancelada
  también corta; si se canceló sólo la renovada que no había empezado, la anterior sigue y se cuenta desde ese día. Con la
  poda vigente nunca devuelve NULL. La renovación de dictaminador sigue pidiendo sólo la poda vigente (P197: definición por confirmar).
- Renovación: la acreditación más reciente de ese tipo, desde 90 días naturales antes de su vencimiento y
  hasta un año después (2026-12-26). La renovada que todavía no empieza no se renueva (`renovacion_anticipada`).
- Nueva: no se admite si la persona ya tiene una de ese tipo vigente o todavía renovable.

## Vigencia de una acreditación

No se guarda: se calcula con la fecha del día (`apd.estado_acreditacion`, `apd.acreditacion_vigente`).

| Estado | Cuándo | ¿Opera? |
|---|---|---|
| `por_iniciar` | Renovada a tiempo: de su emisión al día del vencimiento de la anterior | **No**; vale la anterior |
| `vigente` | De su primer día (`vigente_desde`) a 91 días antes del vencimiento | Sí |
| `por_vencer` | Los 90 días naturales antes del vencimiento y el día del vencimiento (91 días; parámetro `dias_antes_renovacion` = 90) | Sí, y ya puede renovar |
| `vencida_renovable` | Hasta un año después del vencimiento | **No** |
| `vencida_no_renovable` | Después | **No**; tramita como nueva |
| `cancelada` | Desde el día de su cancelación (P120, sesión de trabajo del 23/10/2026) | **No**; no se renueva |

- `vigente_desde` lo pone la base al emitir: el día de la emisión o, si otra del mismo tipo sin cancelar todavía no
  vence, el día siguiente a ese vencimiento (2026-12-26). `vence_en` es el día anterior al aniversario de `vigente_desde`; si
  empieza un 29 de febrero, el 28 de febrero siguiente (2026-10-19).
- Cancelar la anterior cancela también la renovada `por_iniciar`; cancelar sólo ésta deja la anterior hasta su fecha.
- Dictaminador: sigue vigente hasta su propia fecha aunque la de poda venza antes.
- La verificación pública (`apd.verificacion_publica`) sólo muestra número, nombre, tipo, fechas y «Vigente»,
  «Por iniciar» (con `vigente_desde`), «Vencida» o «Cancelada» (con el día de la cancelación, sin el motivo ni el fundamento). La
  vista devuelve `No vigente` para la vencida y la pantalla la llama «Vencida» (decisión del 21/10/2026).

## Cancelación de una acreditación (P120, sesión de trabajo del 23/10/2026)

- La registran el perfil directivo y la administración del sistema: el backend declara el perfil del personal
  (`apd.perfil`) y la base sólo admite los del parámetro `perfiles_cancelan_acreditacion` (`directivo,administracion`, P27).
  La persona instructora ya no cancela y la administración puede hacerlo todo (decisión de Liber del 15/12/2026; antes,
  P201: instructor y directivo). La persona solicitante y los demás perfiles reciben `cancelacion_sin_permiso`.
- Sólo de una acreditación vigente ese día (`cancelacion_no_vigente`), con motivo de al menos 10 caracteres
  (`cancelacion_sin_motivo`) y fundamento (`cancelacion_sin_fundamento`; mientras la Dirección Jurídica fija las causas,
  «[Art. __, fracc. __]»). La base pone el día y quién (`cancelada_en`, `cancelada_por`: la cuenta del servicio no los
  escribe); no se cambia ni se deshace (`acreditacion_ya_cancelada`) y queda en la bitácora con el motivo y el fundamento.
- Una cancelada no es vigente desde ese día (`apd.cancelada_al`), no se renueva (`renovacion_cancelada`), no sirve de
  requisito (la poda del dictaminador: `sin_poda_vigente`), corta la cuenta de los dos años de poda
  (`apd.poda_continua_desde`) y no se entrega (`entrega_de_cancelada`). Al cancelarla, la base cancela su reposición
  abierta y sus renovaciones en trámite, con el motivo; si la renovación estaba aprobada y sin emitir (parcialidades), ya
  no se emite (`renovacion_de_cancelada`). No impide una solicitud nueva: si y cuándo se puede volver a pedir lo fija la Dirección
  Jurídica (P120).

## Reposición de la credencial (P140, sesión de trabajo del 23/10/2026)

| Paso (`apd.reposicion.estado`) | Quién | Qué pide la base |
|---|---|---|
| → `solicitada` | La persona titular (`reposicion_de_la_persona`) | Acreditación vigente (`reposicion_no_vigente`), credencial ya entregada si es del sistema (`reposicion_sin_entrega`), una sola abierta (`reposicion_en_curso`; índice `reposicion_una_abierta`), acta PDF, JPG o PNG de hasta 5 MB (`archivo_grande`). La base nombra el acta (ACTA DE PERDIDA O ROBO_NOMBRE.ext) |
| `solicitada` → `con_observaciones` | Personal de `perfiles_atienden` (`reposicion_de_personal`) | Qué corregir, al menos 10 caracteres (`observaciones_vacias`) |
| `con_observaciones` → `solicitada` | La persona | Otra acta (`acta_sin_cambio`); la bitácora conserva la anterior. El acta no cambia en otro paso (`acta_fuera_de_turno`) |
| `solicitada` → `acta_aceptada` | Personal | Fija el monto de la cuota vigente ese día (`apd.cuota`, clave `reposicion_credencial`); un cambio posterior no lo altera |
| `acta_aceptada` → `repuesta` | Personal, en el Vivero | La factura de la cuota: RFC válido, nombre y folio fiscal que no se repite con otra reposición ni con una solicitud (`sin_factura`, `folio_fiscal_repetido`; la factura no se captura en otro paso: `factura_fuera_de_turno`). La base pone el día y quién. La acreditación no cambia: mismo número, emisión y vigencia |
| abierta → `cancelada` | La persona en «Mis trámites» o el personal en «Atender una reposición», hasta antes de entregarla y con motivo (`reposicion_sin_motivo`); no el directivo ni la persona instructora (`reposicion_solo_consulta`); la base, al cancelar la acreditación | La acreditación sigue igual y se puede pedir otra |

Otro cambio de paso es `transicion_reposicion`; el motivo (pérdida o robo) sólo cambia al corregir el acta. La cuota la
cambia sólo la administración (`cuota_de_personal`), con motivo (`monto_sin_motivo`), su publicación (`monto_sin_fundamento`) y su
fecha de inicio (`cuota_monto_ck`), y queda en la bitácora. El costo de cada curso, igual (`monto_de_personal`; 24/12/2026).

## Reducción anual de la cuota (29/12/2026)

- `apd.reduccion_cuota` guarda una por año: porcentaje de 1 a 99 (`reduccion_porcentaje`), fechas del mismo año
  (`reduccion_vigencia`) y oficio (`reduccion_sin_oficio`). La escribe sólo la administración (`reduccion_de_administracion`).
  No se registra una que ya venció (`reduccion_pasada`), ni una de más allá del año siguiente (`reduccion_muy_lejana`), ni dos del mismo año (`reduccion_repetida`); al corregirla no cambia de
  año (`reduccion_otro_anio`) y pide motivo (`reduccion_sin_motivo`). Todo queda en la bitácora.
- `solicitud.reduccion_autorizada` la marca el personal de `perfiles_atienden` al revisar (`reduccion_fuera_de_turno`), sólo a
  quien declaró que trabaja en la Secretaría (`reduccion_no_aplica`) y con una reducción vigente ese día (`reduccion_sin_vigencia`).
- Al validar, la base guarda en la solicitud la cuota (`pago_cuota`), el porcentaje, el año y lo que se paga (`pago_monto`). La
  factura se compara con `pago_monto`. Una corrección posterior de la reducción no cambia lo ya guardado.
- Si el personal corrige para quién trabaja y ya no es la Secretaría, la base quita la reducción y deja la cuota completa. Con el pago
  ya verificado, lo que pagó no cambia.

## Grupos

Sede única (decisión 2026-10-16): un grupo nuevo toma la sede del parámetro `sede` (Vivero Nezahualcóyotl) si no se indica otra; la cita de cotejo documental y el examen también son ahí (el examen, decisión 2026-12-27); la entrega de la credencial, en la oficina del Vivero (decisión 2026-10-18).

| Paso | La base exige |
|---|---|
| Quién los escribe | Los perfiles de `perfiles_arman_grupos` (atención de trámites y administración) los crean, cambian y cancelan, inscriben y dan de baja. Los de `perfiles_asignan_instructor` los cambian sin cancelarlos ni inscribir. El sistema los inicia y los cierra. Los demás perfiles reciben `grupos_sin_permiso` (24/12/2026) |
| Alta | Nace completo: con su semana (`grupo_sin_semana`) y, al terminar la misma transacción, con las personas del cupo mínimo de su curso, hoy 5 (`grupo_incompleto`; decisión de Liber del 22/12/2026). Las bajas posteriores sí pueden dejarlo por debajo: se queda por confirmar. Curso activo. Copia los cupos vigentes del curso (hoy 5 a 25). El grupo propio de una organización (`especifico`), sólo de una institución de gobierno: dependencias de la Ciudad, Alcaldías y dependencias federales (`apd.es_gobierno`; `grupo_propio_sin_gobierno`); las demás personas van a grupos combinados y no se pide oficio (ajustes del equipo, 25/10/2026). Se crea sin persona instructora: con ella, sólo los perfiles que la asignan (`instructor_sin_permiso`) |
| Primer día | A lo más 12 meses después de hoy, ese día incluido (`apd.hoy() + interval '12 months'`, el mismo cálculo que la pantalla; `inicio_muy_lejano`, decisión 3, 2026-10-19), al crear el grupo y en cada cambio de fecha. Ningún día del curso en sábado ni domingo: el de 5 días va de lunes a viernes (`curso_en_fin_de_semana`; P150 y P151). Como máximo `grupos_simultaneos_maximo` (2) grupos al mismo tiempo, de cualquier curso, contando los activos con fecha (por confirmar, confirmados y en curso; `grupos_simultaneos`, P149), con un candado de la transacción para que dos que programan a la vez no dejen tres. Hora de entrada entre `curso_hora_entrada` (09:00) y antes de `curso_hora_salida` (15:00) (`hora_fuera_de_horario`, P91). Lo revisa `apd.comprobar_fechas_grupo` (sesión de trabajo del 23/10/2026) |
| Dos cursos de la misma persona | Ninguna persona queda en dos grupos activos cuyas fechas se encimen: se comprueba al inscribirla y al fijar o mover la fecha (`apd.curso_encimado`, `persona_en_otro_curso`, 2026-12-30) |
| Inscribir | Grupo en integración o confirmado; solicitud en espera, del mismo curso y, si el grupo es específico, de la misma organización; cupo máximo (el grupo se bloquea mientras se cuenta) |
| Baja | Motivo (`baja_sin_motivo`); no a quien ya presentó examen (`baja_con_examen`). El grupo se bloquea mientras se da: si un grupo confirmado queda por debajo del mínimo, regresa a integración |
| Persona instructora | La asigna o la cambia, hasta concluir el grupo (también durante el curso), sólo el personal con un perfil del parámetro `perfiles_asignan_instructor`: `capacitacion` (área de Instructores y Capacitación) y `administracion` (la Dirección, que ya podía hacerlo todo) (`instructor_sin_permiso`; ajustes del equipo, 25/10/2026). Cada cambio queda en la bitácora (`cambio_instructor`, con la anterior y la nueva). Quien arma los grupos (revisión y cotejo documental) ya no la elige |
| → confirmado | Cupo mínimo, instructor, sede y fecha de inicio. **Sin excepción**. Lo confirman sólo los perfiles de `perfiles_asignan_instructor` (`confirmacion_sin_permiso`; ajustes del equipo, 25/10/2026) |
| → en_curso | Cupo mínimo y que haya llegado la fecha de inicio. Lo hace solo `apd.avanzar_grupos()`, la tarea diaria del sistema (P124, 22/12/2026); ningún perfil lo marca a mano, ni el inicio ni el cierre (`avance_de_sistema`) |
| → concluido | Nadie con asistencia suficiente sin calificación. Lo hace la misma tarea cuando ya pasó el último día y `apd.grupo_por_resolver()` da 0; si falta un resultado, sigue en curso y se cierra el día que se complete. Quien ya no alcanza la asistencia queda sin derecho a examen; no hace falta pasarle lista el día del examen (22/12/2026) |
| → cancelado | Motivo. Las personas regresan a la bandeja con su antigüedad original |

`apd.avanzar_grupos()` la llama la API una vez al día, al empezar el día, con el contexto del sistema (`avance_de_sistema`);
repetirla no tiene efecto.

Cursos: 5 días los nuevos (de lunes a viernes; el quinto, de repaso de conocimientos y examen final) y 1 día las
renovaciones, de 9:00 a 15:00. El instructor puede cambiar hasta concluir el grupo (lo cambia el área de Instructores y
Capacitación, 25/10/2026), con constancia en la bitácora; sede y fecha no cambian una vez iniciado. Cada cambio de primer día, hora de entrada o sede
queda en la bitácora con lo que había.

Asistencia: por día, nunca de un día que no ha ocurrido; la del último día se registra al pasar lista en el examen
(P94); la captura, con su cuenta, la persona instructora de ese grupo o la administración (`captura_de_personal`;
26/12/2026) y quien capturó lo pone la base; una corrección queda
en la bitácora con el valor anterior. El pase de lista del día del examen se deshace (`asistencia_baja`, 22/12/2026) con el
curso en marcha y sin examen capturado; la asistencia de otro día no se borra, se corrige (`solo_pase_de_lista`). Examen: el último día del curso (`fecha_examen`), con el pase de lista de ese día
(`sin_pase_de_lista`) y la asistencia mínima del curso. La calificación la registra el examen en línea o, a su nombre, la persona
instructora de ese grupo o la administración (`examen_sin_permiso`, 24/12/2026);
calificación mínima 7.0 en poda y 8.0 en dictaminador. Una calificación registrada no se modifica
(resultado inapelable). Cada calificación guarda su origen, captura o examen en línea; lo pone la base según quién la registra.

## Días hábiles y espera de grupo (sesión de trabajo del 23/10/2026)

- Sábados, domingos y los días activos de `apd.dia_inhabil` son inhábiles (P150): `apd.es_habil(día)`; los plazos en días hábiles se cuentan con
  `apd.suma_dias_habiles(desde, n)` y `apd.dias_habiles_entre(desde, hasta)`, sin ellos. Ese calendario se
  entrega vacío y sólo lo llena la administración, en «Configuración» (13/12/2026).
- Fallas del sistema (28/12/2026; R17): `apd.falla_sistema` guarda el día y el motivo. La registra sólo la administración
  (`falla_de_administracion`), de hoy o de un día anterior (`falla_futura`) que sea hábil (`falla_en_inhabil`), una vez por día.
  La base pone el plazo nuevo, que es el día hábil siguiente al registro, y cuántas solicitudes amplía; cada una queda en la
  bitácora (`plazo_ampliado`). Una falla registrada no se cambia ni se borra. A quién se le amplió y hasta
  cuándo queda en `apd.ampliacion_correccion`, que sólo escribe la base. El último día para corregir lo da
  `apd.limite_correccion(solicitud, observada_en)`: el mayor entre el día 20 hábil y lo que se amplió. Un cambio posterior
  del calendario no acorta lo que ya se avisó; si el día ampliado se declara inhábil, el plazo pasa al hábil siguiente.
- La espera de grupo es prioritaria desde `dias_alerta_espera` (15) días (P143: la Secretaría asigna grupo en 15 días si se
  completa el cupo mínimo).
- En la espera sólo se agrupan en bloque las instituciones de gobierno local y federal (`apd.es_gobierno(tipo)`:
  `dependencia_cdmx`, `alcaldia` y `dependencia_federal` del catálogo `apd.organizacion`); `apd.bandeja_demanda` trae
  `es_gobierno` y `bloque` (su organización, o vacío). Las demás adscripciones van una por una en el orden general. Desde
  los ajustes del equipo (25/10/2026) sólo ellas tienen grupo propio (`grupo_propio_sin_gobierno`, en «Grupos»).
- En poda no se pregunta ni se guarda la situación de la licenciatura (`estatus_estudios`); en dictaminador sí, porque
  define el perfil.

## Siempre

- **Folios** los asigna la base: `APD-S-AAAA-NNNNN` (solicitud), `EXP-AAAA-NNNN` (expediente físico de la persona,
  en su primer cotejo documental; uno por CURP), referencia de pago (provisional: el folio sin guiones, al validar con cita), `APD-G-AAAA-NNN` (grupo), `PD-AAAA-NNNN` y
  `DT-AAAA-NNNN` (acreditaciones emitidas en el sistema; las migradas conservan el suyo). El de la
  acreditación es provisional: Liber definirá su formato. Los pide sólo la base, al dar de alta: la cuenta del servicio
  no puede llamar `apd.siguiente_folio` ni `apd.asignar_expediente` (decisión 6, 2026-10-19). Un número que pasa del largo
  previsto va completo (`apd.con_ceros`). Una persona inicia hasta `solicitudes_por_dia` (5) solicitudes en un día
  (`solicitudes_del_dia`, 24/12/2026).
- **Acreditaciones migradas** (registro anterior: Kobo o papel; D-01): las da de alta sólo la carga de migración
  (`usuario_tipo = 'migracion'`, `migracion_sin_permiso`), con su fecha de emisión, que no puede ser posterior a hoy
  (`migrada_futura`), y su número original, que nunca tiene la forma de la serie del sistema (`migrada_con_serie`; además,
  la restricción `acreditacion_numero_serie_ck`): así una migrada no choca con la siguiente emisión ni detiene la serie.
- **Nombre y apellidos** se guardan en mayúsculas (`apd.mayusculas`: con acentos, diéresis y Ñ aunque el
  servidor no tenga configuración regional en español), sin espacios de más; el correo, en minúsculas.
- **CURP, RFC y correo**: la base rechaza lo mismo que el formulario, con las reglas del Estándar de formularios del
  SIA (A1-01, auditoría 2026-10-19). CURP (`apd.curp_valida`): estructura, fecha de nacimiento real y no futura (el siglo
  lo da el carácter 17: dígito, 1900; letra, 2000), clave de entidad y dígito verificador. RFC de la factura
  (`apd.rfc_valido`): estructura, con Ñ y &, y fecha real. Correo (`apd.correo_valido`): en minúsculas, hasta 120
  caracteres y un dominio que termina en dos letras o más. `probar-reglas.mjs` cruza los dos validadores con los mismos valores.
- **Bitácora**: cada alta y cambio de estado queda con quién, cuándo y desde dónde, y también cada decisión que cambia un
  trámite (E2-04, auditoría 2026-10-19): aceptar u observar un documento (con quién lo había decidido), asignar o cambiar la
  cita, lo que la persona corrige de sus estudios después de enviar, corregir una asistencia (con el valor anterior), cambiar
  el primer día, la hora o la sede de un grupo, cambiar el estado de una cuenta, poner o quitar un bloqueo por intentos y
  agregar, quitar o cambiar un requisito de un curso. No se edita ni se borra (tampoco la administración, mientras no
  apague sus disparadores; ver «Respaldo»). La escriben sólo las reglas: la cuenta del servicio no tiene INSERT sobre ella,
  `apd.registrar` corre con los permisos de quien instala y sólo desde un disparador (`bitacora_directa`), y la fecha, la
  cuenta, el tipo y la procedencia de cada renglón los pone la base con el contexto de la transacción (D-13).
- **Entrada con contraseña** (D-07): `apd.anotar_intento(curp)` suma un intento fallido en un solo paso y, al llegar a
  `intentos_maximos` (parámetro, 5), bloquea la entrada `minutos_bloqueo` minutos (parámetro, 15); más intentos no alargan
  el bloqueo y uno después de un bloqueo vencido empieza de nuevo. `apd.acceso_correcto(curp)` rechaza la entrada con un
  bloqueo vigente (`cuenta_bloqueada_intentos`) y, si no, vuelve el contador a 0. Poner o quitar un bloqueo vigente queda
  en la bitácora.
- **Documentos**: los de la solicitud los carga la persona; los de la cita (la factura en PDF) y los de la
  entrega (la fotografía de la credencial, tomada en el lugar, y el comprobante de recepción firmado) los carga
  el personal y quedan aceptados. Sin los dos no se registra la entrega. Cada requisito dice qué formatos
  admite (`requisito.formatos`): los documentos, sólo PDF; las fotografías, sólo JPG o PNG; hasta 5 MB. Un
  requisito puede llevar el enlace oficial para obtenerlo (`enlace`, `enlace_texto`; hoy, la CURP en gob.mx).
- **Nombre de los archivos** (`apd.nombre_de_archivo`): al cargarse, cada documento y fotografía se guarda como
  `TIPO DE DOCUMENTO_NOMBRE COMPLETO.ext` (el tipo sale de `requisito.nombre_archivo`; si falta, del nombre del
  requisito). El nombre original se conserva en `nombre_original`. Ninguno de los dos se cambia después.
- **Perfil del dictaminador** (`apd.perfil_academico`, `apd.experiencia_minima`): con nivel, situación de los estudios y
  grupo de la carrera (`apd.carrera`) la base calcula el perfil y la experiencia mínima: licenciatura titulada en carrera
  principal o afín, 2 años; carta de pasante, carrera técnica o disciplina afín, 5. Un posgrado cuenta como licenciatura
  titulada en su área aunque la licenciatura sea de otra (p. ej. Química con maestría en Ciencias Forestales: 2 años). La situación del grado sólo se pregunta con licenciatura (decisión 2026-10-18). Hasta preparatoria, licenciatura en curso o trunca, o carrera no afín: «no cumple», que no impide enviar: lo decide el personal en la revisión documental. Lo que decide el personal (por clasificar o no cumple) pide 5 años. En poda se guardan nivel, carrera y situación, sin perfil (no hay estudios mínimos). Una carrera
  escrita que no está en el catálogo se agrega sin grupo («por clasificar»); al clasificarla, el perfil se recalcula.
- **Adscripción**: es de cada solicitud (`solicitud.adscripcion` y `organizacion_id`), no de la cuenta (decisión
  2026-12-11: el trabajo cambia y lo que cuenta es el de cada trámite, con su fecha). Al darse de alta sin adscripción,
  la base propone la de la solicitud anterior más reciente de la persona; se cambia mientras es borrador, es obligatoria
  para enviar (`sin_adscripcion`) y después no se edita (`solicitud_cerrada`). Al corregir observaciones sólo cambia lo
  observado (Liber, 14/12/2026; `correccion_solo_observado`): la adscripción no; los estudios, sólo si se observó el
  comprobante de estudios; la factura, sólo si se observó la constancia; un documento aceptado no se vuelve a cargar. La
  institución es del tipo elegido (`adscripcion_no_coincide`) y no hay institución si es independiente. Tipos: `independiente`, `privada`, `dependencia_cdmx`, `alcaldia`, `dependencia_federal` y
  `educativa` (UNAM en el catálogo; otras se agregan con su nombre).
- **Sexo**: `solicitante.sexo` se calcula de la CURP (columna generada); no se captura. El catálogo trae las 16 alcaldías, SOBSE, SEDEMA
  con sus Direcciones Generales, PAOT y CFE; los nombres escritos se agregan sin duplicar.
- **Fotografía de la persona** (`apd.fotografia`): una vigente por persona, sólo JPG o PNG. La persona la carga
  al crear su cuenta y la cambia mientras nadie la confirme; en el cotejo documental la confirma el personal contra la
  identificación (con su usuario y fecha, en la bitácora); en la cita no se toma otra (decisión 2026-10-17). Ya
  confirmada, la persona sólo la cambia mientras renueva y antes de su cotejo documental (solicitud de renovación en
  borrador, enviada, con observaciones o validada en línea), y la nueva se vuelve a confirmar en la cita (P100, Liber,
  21/12/2026); fuera de eso, `foto_confirmada`. La base aún admite que el personal cargue una, con origen `cotejo`, sin
  pantalla que la use. No se modifica: la nueva sustituye a la anterior, que la base marca con su fecha de sustitución (`sustituida_en`)
  y que se borra, registro y archivo, a los `dias_conservar_foto_anterior` (30) días o en cuanto la nueva está confirmada
  (`apd.depurar_fotografias`, que el servicio corre cada día y tras confirmar; bitácora `foto_anterior_borrada`;
  decisión de Liber del 21/12/2026 sobre R50). La vigente no se borra. Tiene que
  verse clara: el día del examen, quien lo aplica la usa para confirmar que es la persona y tomarle asistencia
  (decisión 2026-10-17).
- **Material de estudio** (`apd.material_estudio`, decisión 2026-10-18): lo carga y lo cambia sólo el personal
  (`carga_de_personal`) con un perfil del parámetro `perfiles_material`: capacitación y administración
  (`material_de_capacitacion`; decisión de Liber del 14/12/2026, revisión y cotejo documental ya no lo sube); sólo PDF, hasta 30 MB (parámetro `tamano_maximo_material_bytes`); una carga vigente por documento
  (`material_estudio_vigente_uk`); el archivo cargado no se modifica (`documento_inmutable`); reemplazar no borra el
  archivo anterior y conserva si estaba publicado; lo publicado y
  vigente sale de `apd.material_publicado`. No es público (decisión de Liber del 27/12/2026): la API lo entrega, lista y
  archivos, sólo a la persona en sesión con un trámite `lista_para_curso` o `inscrita`, y sólo el de esa acreditación.
- **Nada se borra** salvo sesiones vencidas, requisitos de un curso, la fotografía anterior de la cuenta (R50) y el pase de
  lista del día del examen registrado por error, que queda en la bitácora (R55). Un documento nuevo sustituye al anterior sin
  borrarlo.
- **La hora** sale de `apd.ahora()`. Sólo en una base de pruebas se puede simular; en producción, simularla
  es un error. Qué base es lo dice `apd.entorno()`, que sólo quien administra la base puede reemplazar.
- **Errores**: cada regla incumplida trae un mensaje para la persona y un código (`HINT apd:<codigo>`) para
  que el backend responda `{ codigo, mensaje }`.

## Dos personas a la vez (decisión 4, 2026-10-19)

Cada regla que consulta otra fila la bloquea (`FOR UPDATE`) antes de mirarla, así que la segunda transacción espera a la
primera, ve lo que hizo y, si ya no corresponde, recibe el error de su regla con su código:

| Quién bloquea | Qué | Para que no pase |
|---|---|---|
| La revisión (`revision_alta`) y la decisión sobre un documento (`documento_cambio`) | La solicitud | Dos revisiones en la misma vuelta, una revisión que regresa una solicitud ya validada, observaciones sin nada que corregir (`revision_ya_registrada`, `observaciones_vacias`) |
| La baja de una inscripción (`inscripcion_cambio`) | El grupo | Un grupo confirmado por debajo del mínimo (`cupo_minimo`, o el grupo regresa a integración) |
| La inscripción (`inscripcion_alta`) | El grupo, la solicitud y la persona | Pasar del cupo máximo; la misma solicitud en dos grupos; la misma persona en dos cursos en las mismas fechas (`persona_en_otro_curso`, 2026-12-30) |
| Fijar o cambiar la fecha de un grupo (`apd.comprobar_fechas_grupo`, sesión de trabajo del 23/10/2026) | Un candado de la transacción (`pg_advisory_xact_lock`) | Tres grupos al mismo tiempo cuando dos personas programan a la vez (`grupos_simultaneos`, P149) |
| La asistencia (`asistencia_captura`) y el examen (`examen_captura`) | La inscripción | Examen de quien se dio de baja o sin el pase de lista del día del examen (`baja_con_examen`, `inscripcion_inactiva`, `asistencia_cerrada`, `sin_pase_de_lista`) |
| Pedir y cambiar una reposición (`reposicion_alta`, `reposicion_cambio`; sesión de trabajo del 23/10/2026) | La acreditación | Dos reposiciones abiertas de la misma credencial (`reposicion_en_curso`); una credencial repuesta después de cancelada su acreditación (la cancelación cancela la reposición abierta) |

| Capturar un folio fiscal en el cotejo documental o en la entrega de la credencial repuesta (`apd.folio_fiscal_repetido`; auditoría 2026-12-12, E2-01) | Un candado por folio (`pg_advisory_xact_lock`) | La misma factura en una solicitud y en una reposición (`folio_fiscal_repetido`) |
| Iniciar una renovación (`apd.comprobar_elegibilidad`) y emitirla (`acreditacion_alta`; E2-03) | La acreditación que se renueva (`FOR SHARE`) | Una renovación viva de una acreditación cancelada al mismo tiempo (`renovacion_cancelada`, `renovacion_de_cancelada`, o la cancelación cierra la renovación) |

`herramientas/probar-concurrencia.sh` lo comprueba con dos conexiones de la cuenta del servicio a la vez (35 comprobaciones).

Para el backend: si una transacción de revisión cambia la cita antes que los documentos y otra decide un documento al
mismo tiempo, PostgreSQL puede encontrar un interbloqueo y abortar una de las dos (`40P01`, sin código `apd:`); la base
queda bien, pero la persona del personal debe recibir «La solicitud cambió: recargue». Se evita empezando cada
transacción que decide sobre una solicitud con `SELECT 1 FROM apd.solicitud WHERE id = $1 FOR UPDATE`. Regla para toda
escritura, que recoge el contrato (`docs/CONTRATO-API.md`, sección 2): los candados se piden siempre en el orden solicitud,
cita, grupo; ante `40P01` se reintenta una vez la transacción completa y, si vuelve a pasar, se contesta 409 `CONFLICTO`.

## Corregir un dato (decisiones D1-D3 de Liber del 20/12/2026)

Cuando la persona registró algo mal y lo pide al personal (en su cita de cotejo documental o por soporte), lo corrige el
personal con una sola acción. La regla de cada tabla llama `apd.anotar_correccion`, que exige:

- personal (`dato_de_la_secretaria` si lo intenta la persona) con un perfil de `perfiles_corrigen_datos`
  (`correccion_sin_permiso`; hoy revisión y cotejo documental y administración);
- un dato activo del catálogo `apd.dato_corregible` (`dato_no_corregible`);
- motivo de al menos 10 caracteres (`correccion_sin_motivo`) y dónde lo pidió, `cita` o `soporte` (`correccion_sin_origen`);
  el correo de la cuenta, `cita` o `sede` (en la oficina, sin cita), nunca por soporte.

Deja un renglón en `apd.correccion` (antes, después, motivo, dónde, quién, perfil, cuándo) y otro en la bitácora
(`correccion_<dato>`). Sólo la escriben las reglas: la cuenta del servicio la lee. Datos activos: `curp` (además
`curp_sin_motivo`) y `nombre` (nombre y apellidos), y desde el bloque 180 `factura` (de público en general a su nombre,
sólo en la cita abierta y antes de que haya factura; la pantalla del cotejo manda un motivo fijo). El teléfono no
es una corrección: lo cambia la persona. El correo también lo cambia ella, salvo el caso siguiente. Cada cambio suyo queda en la
bitácora con el dato anterior y el nuevo (`contacto`; repaso de la auditoría C8, 23/12/2026).

**El correo de quien ya no puede entrar a él** (dato `correo`; P242, 28/12/2026). Es la única excepción a «la cuenta la maneja
sólo la propia persona». Lo cambian los perfiles de `perfiles_corrigen_datos`, con la persona presente:

- la transacción dice que se comprobó su identidad con su identificación oficial, `SET LOCAL apd.identidad_revisada = 'si'`
  (`correccion_sin_identidad`); la bitácora lo anota junto al motivo;
- la cuenta está activa: bloqueada, primero la desbloquea quien puede (`correo_cuenta_bloqueada`); sin activar, no hay cuenta que
  recuperar (`correo_sin_cuenta`);
- el correo no es el de otra cuenta (`correo_registrado`).

Al cambiarlo se cierran las sesiones abiertas de esa cuenta. La contraseña no cambia ni la ve el personal: la persona crea otra en
«¿Olvidaste tu contraseña?», con el código que llega al correo nuevo. Salen dos avisos C4, al correo nuevo y al anterior; el del
anterior no dice cuál es el nuevo. El servidor, además, deja sin efecto los códigos ya enviados al correo anterior.

Errores del propio personal (origen `error_personal`; repaso de la auditoría C8, 23/12/2026): además de reabrir, regresar un
cotejo documental y quitar una factura (ver «Solicitud»), **deshacer una entrega** de credencial (dato `entrega`): la
Dirección o la administración (`deshacer_entrega_sin_permiso`), con motivo (`deshacer_entrega_sin_motivo`); no si la
credencial se entregó antes del sistema (`entrega_ya_registrada`), la acreditación está cancelada (`entrega_de_cancelada`) o
la persona ya pidió reponerla (`entrega_con_reposicion`). La credencial vuelve a estar por entregar; su fotografía y su
comprobante dejan de ser los vigentes y al entregarla se cargan otros.

En pantalla (bloque 180): «Corregir un dato» en la ficha de la persona de «Consulta de trámites» y el atajo desde
«¿Es la persona?» del cotejo documental. La CURP nueva debe tener la forma de una CURP y no tenerla otra cuenta
(`solicitante_curp_uk`). La persona recibe el correo C8 «Dato corregido» (sin la CURP completa).

Adscripción y estudios (bloque 192, 22/12/2026; P216): datos `adscripcion` y `estudios`, de la solicitud. Ya enviada, la
persona no los cambia (`solicitud_cerrada`); el personal los corrige en `enviada`, `validada_en_linea` y
`lista_para_curso`. Con grupo, no (`correccion_con_grupo`: se le da de baja, se corrige y se vuelve a inscribir); cerrada,
tampoco. Con observaciones los corrige la persona sólo si se observó su documento (`correccion_solo_observado`). Los
estudios corregidos van completos (`correccion_estudios_incompletos`); en dictaminador ya validado, el perfil corregido
debe seguir cumpliendo con los años declarados (`correccion_perfil_no_cumple`: en su cita se marca su comprobante de estudios y se regresa con observaciones). Una factura de
gobierno que ampara a varias impide cambiar la adscripción de una hasta que Facturación la quite de esa solicitud (`correccion_factura_compartida`). La pantalla recuerda
pedir el gafete o la constancia laboral si la adscripción es de gobierno (P215). Correo C8 con el folio de la solicitud.

## Sin registro asistido (decisión de Liber del 26/10/2026)

Quien no sabe leer ni escribir usa el sistema igual que todos, con su propia cuenta, correo y contraseña, y puede pedir
ayuda (letreros de ayuda en las pantallas de la persona). El registro asistido del 25/10/2026 se quitó completo: la cuenta
sin contraseña y con correo opcional, las marcas «se le leyó», la captura de la solicitud por el personal
(`capturada_por`), la activación posterior, los avisos por teléfono (`apd.aviso_telefono`) y el parámetro
`perfiles_registro_asistido`. Las restricciones de la cuenta volvieron a su forma anterior: sin contraseña sólo una cuenta
del padrón migrado sin activar (`solicitante_contrasena_ck`), y toda cuenta tiene correo. Como no se usó con datos reales,
basta con que `instalar.sql` deje la base sin esas piezas (no hay migración).

## Plazos de P02 (P199 y P205, decisión de Liber del 26/10/2026)

Parámetros editables (su cambio queda en la bitácora, `cambio_parametro`), en días hábiles de lunes a viernes
(`apd.suma_dias_habiles`), sin los del calendario de días inhábiles:

| Parámetro | Valor | Uso |
|---|---|---|
| `dias_habiles_cita` | 20 | La cita de cotejo documental, al validar y al dar una cita nueva: del siguiente día hábil al día 20 hábil (`cita_fuera_de_plazo`); el calendario de «Revisar» y de «Cita de cotejo documental» y su ayuda dicen el rango |
| `dias_habiles_revision` | 10 | «Mis trámites» dice hasta cuándo se revisa una solicitud enviada; la bandeja de revisión la marca en ámbar desde 3 días hábiles antes de que venza y atrasada al pasarlo |
| `dias_habiles_correccion` | 20 | «Mis trámites» dice «Corrige a más tardar el …», con la ampliación si ese día falló el sistema (`apd.limite_correccion`); todavía no hay tarea que cierre la solicitud al vencer (P23) |

La bandeja cuenta igual que `apd.dias_habiles_entre`: el día en que llegó la solicitud no cuenta, y los sábados, domingos y días inhábiles tampoco (P199, 29/12/2026).

## Permisos

Los perfiles del personal (acceso del SIA, P27) los declara el backend en `apd.perfil`: `revision_cotejo`, `instructor`,
`capacitacion` (área de Instructores y Capacitación, ajustes del equipo del 25/10/2026), `facturacion`,
`directivo` (P201, 26/10/2026) y `administracion`. Las reglas reservadas a ciertos perfiles los leen de parámetros
editables: cancelar una acreditación (`perfiles_cancelan_acreditacion`: directivo y administración, 15/12/2026), consultar los grupos sin
escribirlos (`perfiles_grupos_solo_lectura`: directivo; `grupos_solo_lectura` al crear, cambiar, confirmar o inscribir;
respuesta de Liber del 26/10/2026) y asignar o cambiar la persona instructora y confirmar un
grupo (`perfiles_asignan_instructor`: capacitación y administración). Desde el 24/12/2026, también
armar y cancelar grupos (`perfiles_arman_grupos`: atención de trámites y administración) y cancelar una solicitud
(`perfiles_cancelan_solicitud`: atención de trámites, directivo y administración). Desde el 26/12/2026, revisar
los documentos y registrar la revisión, registrar lo que pasó en la cita y cargar o confirmar la fotografía, emitir la acreditación que esperaba el pago,
cargar los documentos de la cita y de la entrega, registrar la entrega de la credencial y atender las reposiciones
(`perfiles_atienden`: atención de trámites y administración; `captura_de_personal`, `cita_de_personal`, `foto_de_personal`,
`carga_de_personal`, `reposicion_solo_consulta`). La revisión queda a nombre de la cuenta en sesión, y la tarea diaria sólo
cierra las citas que se quedaron en pausa un día anterior (`apd.cerrar_pausas_vencidas`). La cita de
cotejo la asignan y reprograman esos dos perfiles y la Dirección (`perfiles_reabren`; `cita_de_personal`). Una cuenta se bloquea
por identidad sólo al registrar en su cita que no es la persona; su estado y el bloqueo de su entrada los cambia la Dirección o la administración
(`perfiles_reabren`; `bloqueo_de_personal`). La contraseña,
el correo, el teléfono y la sesión de una cuenta son sólo de la propia persona, que también crea su cuenta: ningún perfil del personal lo hace por ella
(27/12/2026; `correccion_sin_permiso`), salvo el correo de quien ya no puede entrar a él (28/12/2026; ver «Corregir un dato»). La asistencia y la calificación las registra
la persona instructora de ese grupo o la administración (`apd.lleva_el_grupo`). Las reglas nombran a quién sí puede: un perfil
fuera de la lista, o ninguno, no pasa (`apd.perfil_en`). Quien no está en la lista recibe `cancelar_sin_permiso`,
`grupos_sin_permiso`, `cancelacion_sin_permiso`, `instructor_sin_permiso` o `confirmacion_sin_permiso`.

`mantenimiento_programado` va vacío o con la forma `AAAA-MM-DD HH:MM-HH:MM`, en un día de hoy en adelante y con la hora final
posterior a la inicial (27/12/2026; R80). Solo avisa en las pantallas.

Esos parámetros, y los del bloqueo de la cuenta (`intentos_maximos`, `minutos_bloqueo`), son de nivel C: nadie los cambia
desde la plataforma (`parametro_no_editable`). El perfil directivo consulta las
reposiciones pero no revisa el acta ni entrega la credencial repuesta (`reposicion_solo_consulta`, E1-02).

**La calificación mínima, los requisitos y los catálogos** los cambia sólo la administración (decisión de Liber del
29/12/2026): los datos de un curso (`curso_sin_permiso`), los requisitos y a qué cursos aplican (`requisito_sin_permiso`) y los
catálogos, siempre con motivo (`curso_sin_motivo`, `requisito_sin_motivo`). Atención de trámites sigue clasificando carreras.

**La solicitud es de la persona** (decisión de Liber del 29/12/2026): sólo ella la inicia, la llena, carga sus documentos y la
envía; el personal y el sistema no lo hacen a su nombre (`solicitud_de_la_persona`). Sin derecho a examen por inasistencias lo
pone el cierre del grupo, no una persona (`cierre_de_grupo`).

**Quién escribe.** Un cambio que no dice quién lo hace, o lo dice con un tipo que no existe, no se guarda
(`contexto_invalido`, 29/12/2026).

**Mínimos y máximos** (decisión de Liber del 29/12/2026): cada número de «Configuración» tiene en `apd.parametro` su
`minimo` y su `maximo`, que la base comprueba (`parametro_forma`) y la pantalla dice antes de guardar. Los tamaños se escriben en MB.

**Pertenencia (P170).** Para la persona solicitante, el backend declara además el id de su cuenta en
`apd.solicitante_id`. Todo lo que ella escribe lo toca sólo su dueña: su cuenta, su fotografía, sus solicitudes (alta y
cambios, también la adscripción y la cancelación), sus documentos y sus reposiciones; con otra cuenta, o sin el id,
`no_es_de_la_persona` (decisión de Liber del 21/12/2026, bloque 183). Lo que lee lo acota la API (P159).

La cuenta del servicio (`apd_api`) tiene lo mínimo para operar (`05-apd-rol-y-permisos.sql`): no borra salvo sesiones,
requisitos de un curso, la fotografía anterior y un pase de lista del último día, no escribe la bitácora, no pide folios ni abre expedientes, no crea objetos y su `search_path` es
`apd, pg_temp`, sin `public` (D-10): nada que alguien cree en `public` se resuelve antes que lo del esquema. De las funciones
que corren con los permisos de quien instala sólo puede llamar las cuatro que usan sus reglas (`registrar`,
`anotar_correccion`, `factura_retirar` y `reabrir_aplicar`), y sólo desde un disparador; las demás son de su tabla
(`disparador_ajeno`). Al agregar una función así, se le quita el permiso a PUBLIC: `probar-reglas.mjs` lo comprueba.

**Al instalar en el SIA** (24/12/2026): el esquema es de una cuenta propia, sin entrada (NOLOGIN) y sin permisos de
administración del servidor; no se instala con `postgres`. Es requisito que quien administra la base corra además
`REVOKE TEMPORARY ON DATABASE … FROM PUBLIC;`; si otro proyecto de la misma base usa tablas temporales, ese permiso se le da
sólo a su cuenta (`GRANT TEMPORARY ON DATABASE … TO …`).

**En PostgreSQL 13 y 14**, PUBLIC puede crear objetos en el esquema `public` por omisión (desde la 15 ya no). Ahí, quien
administra la base debe correr, antes de usarla, `REVOKE CREATE ON SCHEMA public FROM PUBLIC;` (si el SIA lo acepta para
toda la base; si no, exigir PostgreSQL 15 o mayor). La instalación lo avisa (WARNING) si no se ha hecho.

## Respaldo (decisión 5, 2026-10-19)

1. El respaldo se toma con `pg_dump -Fc` (formato propio, no texto editable) y, al tomarlo, se calcula su huella
   (`sha256sum respaldo.dump > respaldo.dump.sha256`).
2. **La huella se guarda aparte del respaldo**: en otro lugar y con otro responsable que el respaldo mismo. Quien pueda
   cambiar el respaldo no debe poder cambiar su huella.
3. Antes de restaurar se comprueba la huella (`sha256sum -c`): si no coincide, el respaldo no se usa.
4. **Restauración de prueba, una vez al mes**: el respaldo más reciente se restaura en otra base (nunca sobre la de
   producción), con `pg_restore --exit-on-error`, y se comprueba que cada tabla tiene los mismos renglones que la original
   en el momento del respaldo, que la huella de la bitácora es la misma, que los disparadores siguen activos y que
   `probar-reglas.mjs` pasa completo sobre la restaurada. El resultado se anota en la bitácora del proyecto.
5. `herramientas/probar-base.sh` hace todo esto en cada corrida (paso 7), con la huella en otra carpeta.

**Lo que ese respaldo no trae.** `pg_dump` guarda el esquema y los datos, no las cuentas del servidor (`apd_api`)
ni lo que se le quitó a PUBLIC sobre la base. Los permisos sobre las tablas sí vienen, pero solo se restauran si la cuenta ya existe. En un
servidor nuevo, quien administra la base lo hace en este orden (`05-apd-rol-y-permisos.sql` no sirve para el primer paso, porque
necesita el esquema ya creado):

1. Antes de restaurar, crea la cuenta con lo mismo que dice ese guion, y le pone contraseña con `\password apd_api`. Crea también la
   cuenta dueña del esquema, si no existe, con el mismo nombre:

   ```sql
   CREATE ROLE apd_api LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 20;
   ALTER ROLE apd_api SET search_path = apd, pg_temp;
   ```

2. Restaura con `pg_restore --exit-on-error`. Con eso quedan el esquema, los datos y los permisos de la cuenta.
3. Después de restaurar, repite lo de la instalación: `REVOKE TEMPORARY ON DATABASE … FROM PUBLIC;` y, en PostgreSQL 13 y 14,
   `REVOKE CREATE ON SCHEMA public FROM PUBLIC;`.
4. Comprueba, conectado como `apd_api`, que `SHOW search_path` dice `apd, pg_temp` y que `CREATE TEMP TABLE x (y int)` se rechaza.

**Los archivos** (documentos, fotografías, actas de reposición y material de estudio) viven fuera de la base, que solo guarda su
clave y su huella. Por eso (auditoría 2026-12-29):

1. Los archivos se respaldan completos y con la misma frecuencia que la base. Dónde y cada cuándo lo acuerda el SIA (P28; pregunta
   13 de `docs/DECISIONES-SIA.md`).
2. Los dos respaldos son del mismo momento: primero la base y enseguida los archivos. Así no falta ninguno de los que la base
   nombra; si sobra uno recién llegado, no hace daño. Se guardan y se restauran como pareja, con la misma fecha.
3. Un archivo que la base todavía nombra no se borra del almacén. El que se borra (una fotografía sustituida, uno que ningún formulario usó)
   se quita después de tomar el respaldo del día.
4. La restauración de prueba de cada mes incluye los archivos y se da por buena cuando cada renglón de esta lista tiene su
   archivo con la misma suma:

   ```sql
   SELECT 'documento' AS tabla, id, archivo_clave AS clave, sha256 FROM apd.documento
   UNION ALL SELECT 'fotografia', id, archivo_clave, sha256 FROM apd.fotografia
   UNION ALL SELECT 'reposicion', id, acta_archivo_clave, acta_sha256 FROM apd.reposicion WHERE acta_archivo_clave IS NOT NULL
   UNION ALL SELECT 'material_estudio', id, archivo_clave, sha256 FROM apd.material_estudio
   ORDER BY 1, 2;
   ```

   Un archivo que falta o cuya suma no coincide se anota con su tabla y su id. El XML de las facturas está en la base y su suma la
   comprueba ella (`xml_sha256`).

La cadena de huellas dentro de la bitácora, para notar un renglón alterado aun sin respaldo, queda para antes de usar datos
reales (decisión 5). Mientras, quien es dueño del esquema puede apagar los disparadores de la bitácora: esa cuenta no debe
ser de uso diario y sus cambios de estructura deben quedar registrados en el servidor (`log_statement = 'ddl'`).

## Cómo se prueba

`herramientas/probar-base.sh` instala todo en una base desechable, carga los expedientes ficticios como la
cuenta del servicio (pasando por cada regla) y corre `herramientas/probar-reglas.mjs`: casos con fechas movidas,
cupos, permisos y bitácora, un caso por cada regla con código (salvo las anotadas en el guion, con su porqué) y el
cruce de CURP, RFC y correo con el validador del formulario; después, `herramientas/probar-permisos.mjs` (la tabla de quién
puede hacer cada escritura: cada una, con cada perfil), `herramientas/probar-concurrencia.sh` (dos
conexiones a la vez) y el respaldo con su restauración de prueba (resultados de la última corrida:
`docs/BITACORA-PROYECTO.md`).

`herramientas/probar-alteradas.mjs` comprueba las pruebas mismas: cambia una regla a la vez en una copia de la base y exige que
alguna prueba falle. Se corre al cambiar reglas o sus pruebas (poco más de un minuto), no en cada corrida.

Las pantallas se prueban aparte (`herramientas/probar-sitio.mjs`, `herramientas/probar-esquemas.mjs` y
`herramientas/probar-examen.mjs`); ver `docs/ETAPA-1-PANTALLAS.md` y `docs/ETAPA-2-PANTALLAS.md`.

**Un correo, una cuenta** (decisión 2026-10-17): al crear una cuenta, activar una del registro anterior o cambiar el
correo, la base rechaza el de otra cuenta activa (`correo_registrado`; índice `solicitante_correo_uk`, sólo entre cuentas
que no están `sin_activar`). La pantalla lo marca en el campo de correo.

**Grupos** (decisiones 2026-10-17): un grupo combinado admite cualquier mezcla de organizaciones e independientes; se
confirma con al menos 7 días de anticipación al primer día (`anticipacion`, parámetro `dias_anticipacion_grupo`); a un
grupo confirmado se agregan personas hasta el día anterior al inicio (`grupo_por_iniciar`), sin pasar del máximo.

