-- CATÁLOGOS INICIALES DEL ESQUEMA apd. Lo corre quien administra la base, dentro de instalar.sql.
-- Cada valor sale de docs/DECISIONES.md; lo marcado [pendiente] se confirma con la Dirección de
-- Infraestructura Verde antes del primer dato real. Después de instalar, se cambian desde la administración
-- del sistema (con bitácora), no reinstalando.
-- La descripción la lee el personal en «Configuración»: sin claves, fechas de decisiones ni nombres de variables, y sin repetir el
-- valor, que puede cambiar. De dónde salió cada valor está en docs/DECISIONES.md, «Origen de los valores de «Configuración»».

INSERT INTO apd.parametro (clave, valor, descripcion) VALUES
  ('factura_rfc_emisor', '',
   'RFC con el que la Secretaría emite sus facturas. Con un RFC escrito, el sistema rechaza las facturas de cualquier otro emisor; vacío, no lo revisa.'),
  ('dias_antes_renovacion', '90',
   'Días naturales antes del vencimiento desde los que la persona ya puede renovar.'),
  ('meses_despues_renovacion', '12',
   'Meses después del vencimiento en que todavía se puede renovar. Pasado ese plazo, la persona hace un trámite nuevo.'),
  ('dias_alerta_espera', '15',
   'Días que una persona lleva en espera de grupo para que aparezca como prioritaria en «Grupos».'),
  ('tamano_maximo_archivo_bytes', '5242880',
   'Lo más que puede pesar cada documento que carga la persona.'),
  ('tamano_maximo_material_bytes', '31457280',
   'Lo más que puede pesar cada PDF del material de estudio.'),
  ('pago_instrucciones', 'Haz un solo pago por el monto total, con el IVA incluido: en ventanilla del banco, con el número de cuenta, o por transferencia (SPEI), con la CLABE. No se aceptan cheques.',
   'Cómo se paga. La persona lo lee con su cita, junto a los datos de la cuenta.'),
  ('pago_beneficiario', 'G.D.F. Secretaría del Medio Ambiente',
   'A nombre de quién está la cuenta, como lo registra el banco.'),
  ('pago_banco', 'HSBC México',
   'Banco de la cuenta donde se paga.'),
  ('pago_cuenta', '04017582263',
   'Número de cuenta para pagar en la ventanilla del banco.'),
  ('pago_clabe', '021180040175822632',
   'Los 18 dígitos para pagar por transferencia. Si cambia la cuenta, cambie también la CLABE.'),
  ('pago_sucursal_plaza', '0061 y 00001',
   'Claves de la sucursal y de la plaza, por si el banco de la persona las pide.'),
  ('pago_rfc', 'GDF9712054NA',
   'RFC del titular de la cuenta, por si el banco de la persona lo pide al transferir.'),
  ('entrega_lugar', '[pendiente] Si no puedes quedarte el día del examen: días y horario para recoger tu credencial en el Vivero (P10).',
   'Días y horario para recoger la credencial después del día del examen. La persona lo lee en «Mis trámites». Se recoge en la sede.'),
  ('dias_anticipacion_grupo', '7',
   'Días que debe haber, por lo menos, entre confirmar un grupo y el primer día del curso, para que las personas se organicen.'),
  ('dias_habiles_cita', '20',
   'Días hábiles dentro de los que se da la cita de cotejo documental, contados desde el día hábil siguiente a validar la solicitud. También vale al dar una cita nueva.'),
  ('dias_habiles_revision', '10',
   'Días hábiles que tiene la Secretaría para revisar los documentos de una solicitud enviada. La persona lee la fecha límite en «Mis trámites».'),
  ('dias_habiles_correccion', '20',
   'Días hábiles que tiene la persona para corregir lo que se le observó en la revisión. Lee la fecha límite en «Mis trámites».'),
  ('inasistencias_cotejo_maximas', '2',
   'Faltas a la cita de cotejo documental con las que se cierra la solicitud. Antes de llegar a ese número, se da una cita nueva.'),
  ('sede', 'Vivero Nezahualcóyotl',
   'Lugar de la cita de cotejo documental y de la entrega de la credencial.'),
  ('sede_direccion', 'Canal de Chalco s/n, colonia Ciénega Grande, Alcaldía Xochimilco [pendiente: referencias para llegar (puerta de acceso y transporte)].',
   'Dirección de la sede y cómo llegar. La persona la lee con su cita, su grupo y su entrega. Lo que está entre corchetes como pendiente no se le muestra.'),
  ('sede_mapa', '19.2893657,-99.075447',
   'Punto de la sede en el mapa: latitud y longitud, separadas por una coma. Con él se arma el enlace a Google Maps que ve la persona.'),
  ('intentos_maximos', '5',
   'Contraseñas equivocadas seguidas con las que se bloquea la entrada a una cuenta.'),
  ('edad_minima', '18',
   'Años cumplidos que necesita la persona el día de su solicitud. Se calculan con su CURP.'),
  ('anios_poda_dictaminador', '2',
   'Años seguidos con acreditación de poda y derribo que se piden para solicitar por primera vez la de dictaminador técnico.'),
  ('dias_tolerancia_continuidad', '30',
   'Días naturales que pueden pasar entre el vencimiento de una acreditación de poda y el inicio de la siguiente sin perder los años acumulados para la de dictaminador técnico.'),
  ('tope_pausa_min', '30',
   'Lo más que se le repone a una persona si se corta la luz o la red durante el examen. Al pasarlo, su tiempo vuelve a correr y la persona instructora decide si espera o suspende.'),
  ('grupos_simultaneos_maximo', '2',
   'Grupos que puede haber en las mismas fechas, sumando todos los cursos.'),
  ('cita_hora_desde', '09:30',
   'Hora de la primera cita del día, de lunes a viernes. Hay citas cada 30 minutos.'),
  ('cita_hora_hasta', '14:30',
   'Hora de la última cita del día, de lunes a viernes.'),
  ('citas_por_horario', '2',
   'Personas que se pueden citar a la misma hora. Un horario lleno ya no se puede elegir.'),
  ('curso_hora_entrada', '09:00',
   'Hora en que empieza el curso cada día.'),
  ('curso_hora_salida', '15:00',
   'Hora en que termina el curso cada día. La persona la lee con su grupo.'),
  ('curso_lugar', 'Aula de capacitación del Vivero Nezahualcóyotl',
   'Dónde se da el curso. La persona y el personal lo leen con el grupo.'),
  ('examen_lugar', 'Vivero Nezahualcóyotl',
   'Dónde se presenta el examen, el último día del curso. La persona y el personal lo leen con el grupo.'),
  ('examen_hora', '',
   'Hora en que empieza el examen, el último día del curso. Vacía, no se dice una hora aparte de la de entrada.'),
  ('examen_poda_preguntas', '10',
   'Preguntas que contesta cada persona en el examen de poda y derribo, en curso nuevo y en renovación.'),
  ('examen_poda_minutos', '60',
   'Minutos para contestar el examen de poda y derribo. Un examen ya generado conserva los suyos.'),
  ('examen_dictaminador_preguntas', '10',
   'Preguntas que contesta cada persona en el examen de dictaminador técnico, en curso nuevo y en renovación.'),
  ('examen_dictaminador_minutos', '60',
   'Minutos para contestar el examen de dictaminador técnico. Un examen ya generado conserva los suyos.'),
  ('credencial_firmante_nombre', '[pendiente]',
   'Nombre de quien firma las credenciales. La NADF-001-RNAT-2015, numeral 5.5, inciso f), pide que sea la persona titular de la Secretaría; si firma otra, el fundamento debe citar el acuerdo que le delega la facultad. Las credenciales ya emitidas conservan el nombre anterior.'),
  ('credencial_firmante_cargo', '[pendiente]',
   'Cargo que se imprime debajo de la firma. Cámbielo junto con el nombre.'),
  ('cupo_ajuste_maximo', '4',
   'Lugares que se pueden agregar al cupo máximo del curso en un grupo que todavía no se confirma.'),
  ('meses_tope_inicio_grupo', '12',
   'Qué tan lejos puede ponerse el primer día de un grupo. Evita fechas mal escritas.'),
  ('informes_horario', 'de lunes a viernes, de 9:00 a 15:00',
   'Días y horas en que la Secretaría atiende dudas del trámite. La persona lo lee donde se le pide acudir o comunicarse.'),
  ('informes_telefono', '[pendiente P132]',
   'Teléfono para dudas del trámite. Mientras esté pendiente, no se muestra a la persona.'),
  ('informes_correo', '[pendiente P132]',
   'Correo para dudas del trámite. Mientras esté pendiente, no se muestra a la persona.'),
  ('perfiles_cancelan_acreditacion', 'directivo,administracion',
   'Quiénes pueden cancelar una acreditación vigente, con motivo y fundamento.'),
  ('perfiles_grupos_solo_lectura', 'directivo',
   'Quiénes ven los grupos sin poder cambiarlos.'),
  ('perfiles_arman_grupos', 'revision_cotejo,administracion',
   'Quiénes arman, cambian y cancelan los grupos, e inscriben o dan de baja a las personas.'),
  ('perfiles_cancelan_solicitud', 'revision_cotejo,directivo,administracion',
   'Quiénes pueden cancelar la solicitud de una persona, con su causa y su motivo.'),
  ('perfiles_atienden', 'revision_cotejo,administracion',
   'Quiénes revisan los documentos, atienden la cita, entregan la credencial y atienden las reposiciones.'),
  ('solicitudes_por_dia', '5',
   'Solicitudes que una misma persona puede iniciar en un día. Cuentan también las que canceló.'),
  ('perfiles_asignan_instructor', 'capacitacion,administracion',
   'Quiénes asignan o cambian a la persona instructora de un grupo y lo confirman.'),
  ('perfiles_material', 'capacitacion,administracion',
   'Quiénes suben, reemplazan, publican y ocultan el material de estudio.'),
  ('perfiles_corrigen_datos', 'revision_cotejo,administracion',
   'Quiénes corrigen un dato que la persona registró mal, en «Corregir un dato».'),
  ('dias_conservar_foto_anterior', '30',
   'Días naturales que se guarda la fotografía anterior cuando la persona carga otra. Se borra antes si la nueva ya se confirmó.'),
  ('reprogramaciones_cita', '1',
   'Veces que el personal puede cambiar una cita antes de su día, a petición de la persona y con motivo. No cuenta como falta.'),
  ('perfiles_reabren', 'directivo,administracion',
   'Quiénes reabren una solicitud cerrada por error, regresan un cotejo documental, deshacen una entrega y desbloquean una cuenta.'),
  ('dias_habiles_reabrir', '10',
   'Días hábiles, contados desde el cierre, para reabrir una solicitud que se cerró por error. Son también los días para volver a calcular un examen si una pregunta tenía mal la respuesta correcta.'),
  ('oportunidades_correccion', '2',
   'Veces que la persona puede corregir lo observado en la revisión. Si después de la última siguen las observaciones, la solicitud se cierra y puede iniciar otra. No cuenta lo que se observe en la cita de cotejo documental.'),
  ('minutos_bloqueo', '15',
   'Minutos que dura bloqueada la entrada después de llegar al máximo de contraseñas equivocadas.'),
  ('mantenimiento_programado', '',
   'Día y horas en que el sistema se apaga para actualizarlo. Se avisa en todas las pantallas desde una hora antes.');

-- Configuración (decisiones de Liber del 13/12/2026): nombre en pantalla, nivel, apartado y forma de cada parámetro.
-- A, operación: la administración (capacitación, sólo horarios y lugares del curso y del examen). B, plazos y umbrales de
-- los lineamientos: sólo la administración, con el acuerdo de la Gaceta que lo funda. C, no se cambia desde la
-- plataforma: lo cambia una versión nueva. El valor no cambia aquí, así que la regla no pide motivo ni deja bitácora.
-- Los enteros llevan además su mínimo y su máximo (decisión de Liber del 29/12/2026); los tamaños, en bytes.
UPDATE apd.parametro p SET nombre = c.nombre, nivel = c.nivel, tema = c.tema, tipo = c.tipo, minimo = c.minimo, maximo = c.maximo
  FROM (VALUES
  ('curso_hora_entrada', 'Hora de entrada del curso', 'A', 'curso_examen', 'hora', NULL::integer, NULL::integer),
  ('curso_hora_salida', 'Hora de salida del curso', 'A', 'curso_examen', 'hora', NULL, NULL),
  ('curso_lugar', 'Lugar del curso', 'A', 'curso_examen', 'texto', NULL, NULL),
  ('examen_lugar', 'Lugar del examen', 'A', 'curso_examen', 'texto', NULL, NULL),
  ('examen_hora', 'Hora del examen', 'A', 'curso_examen', 'hora_opcional', NULL, NULL),
  ('cita_hora_desde', 'Primera hora de las citas de cotejo documental', 'A', 'cotejo', 'hora', NULL, NULL),
  ('cita_hora_hasta', 'Última hora de las citas de cotejo documental', 'A', 'cotejo', 'hora', NULL, NULL),
  ('citas_por_horario', 'Citas de cotejo documental por horario', 'A', 'cotejo', 'entero', 1, 50),
  ('factura_rfc_emisor', 'RFC de la Secretaría en las facturas', 'A', 'pago', 'rfc_opcional', NULL, NULL),
  ('sede', 'Sede', 'A', 'sede_informes', 'texto', NULL, NULL),
  ('sede_direccion', 'Dirección de la sede', 'A', 'sede_informes', 'texto', NULL, NULL),
  ('sede_mapa', 'Mapa de la sede', 'A', 'sede_informes', 'texto', NULL, NULL),
  ('informes_horario', 'Horario de informes', 'A', 'sede_informes', 'texto', NULL, NULL),
  ('informes_telefono', 'Teléfono de informes', 'A', 'sede_informes', 'texto', NULL, NULL),
  ('informes_correo', 'Correo de informes', 'A', 'sede_informes', 'texto', NULL, NULL),
  ('pago_instrucciones', 'Instrucciones de pago', 'A', 'pago', 'texto', NULL, NULL),
  ('pago_beneficiario', 'Beneficiario de la cuenta para pagar', 'A', 'pago', 'texto', NULL, NULL),
  ('pago_banco', 'Banco para pagar', 'A', 'pago', 'texto', NULL, NULL),
  ('pago_cuenta', 'Número de cuenta para pagar en ventanilla', 'A', 'pago', 'texto', NULL, NULL),
  ('pago_clabe', 'CLABE para pagar por transferencia', 'A', 'pago', 'texto', NULL, NULL),
  ('pago_sucursal_plaza', 'Sucursal y plaza de la cuenta para pagar', 'A', 'pago', 'texto', NULL, NULL),
  ('pago_rfc', 'RFC del beneficiario de la cuenta para pagar', 'A', 'pago', 'texto', NULL, NULL),
  ('entrega_lugar', 'Cuándo se recoge la credencial', 'A', 'credencial', 'texto', NULL, NULL),
  ('tamano_maximo_material_bytes', 'Tamaño máximo del material de estudio', 'A', 'archivos', 'entero', 5242880, 104857600),
  ('meses_tope_inicio_grupo', 'Meses de adelanto para el primer día de un grupo, como máximo', 'A', 'grupos', 'entero', 1, 24),
  ('cupo_ajuste_maximo', 'Lugares extra, como máximo, al ajustar el cupo de un grupo', 'A', 'grupos', 'entero', 0, 10),
  ('credencial_firmante_nombre', 'Nombre de quien firma la credencial', 'B', 'credencial', 'texto', NULL, NULL),
  ('credencial_firmante_cargo', 'Cargo de quien firma la credencial', 'B', 'credencial', 'texto', NULL, NULL),
  ('grupos_simultaneos_maximo', 'Grupos al mismo tiempo, como máximo', 'B', 'grupos', 'entero', 1, 20),
  ('dias_anticipacion_grupo', 'Días de anticipación para confirmar un grupo', 'B', 'grupos', 'entero', 1, 30),
  ('dias_alerta_espera', 'Días de espera para asignar grupo con prioridad', 'B', 'grupos', 'entero', 1, 90),
  ('dias_antes_renovacion', 'Días antes del vencimiento para renovar', 'B', 'plazos', 'entero', 1, 180),
  ('meses_despues_renovacion', 'Meses después del vencimiento para renovar', 'B', 'plazos', 'entero', 1, 24),
  ('dias_habiles_revision', 'Días hábiles para la revisión documental', 'B', 'plazos', 'entero', 1, 60),
  ('dias_habiles_correccion', 'Días hábiles para corregir', 'B', 'plazos', 'entero', 5, 60),
  ('oportunidades_correccion', 'Oportunidades para corregir', 'B', 'plazos', 'entero', 1, 5),
  ('dias_habiles_cita', 'Días hábiles para dar la cita de cotejo documental', 'B', 'plazos', 'entero', 1, 60),
  ('inasistencias_cotejo_maximas', 'Inasistencias a la cita de cotejo documental, como máximo', 'B', 'plazos', 'entero', 1, 5),
  ('reprogramaciones_cita', 'Veces que se reprograma la cita de cotejo documental antes de su día', 'B', 'plazos', 'entero', 0, 5),
  ('perfiles_reabren', 'Perfiles que reabren una solicitud o deshacen un error', 'C', 'sistema', 'lista', NULL, NULL),
  ('dias_habiles_reabrir', 'Días hábiles para reabrir una solicitud', 'B', 'plazos', 'entero', 1, 60),
  ('anios_poda_dictaminador', 'Años con acreditación de poda para pedir la de dictaminador', 'B', 'plazos', 'entero', 1, 5),
  ('dias_tolerancia_continuidad', 'Días sin acreditación de poda sin perder los años acumulados', 'B', 'plazos', 'entero', 0, 90),
  ('tamano_maximo_archivo_bytes', 'Tamaño máximo de un documento de la solicitud', 'B', 'archivos', 'entero', 1048576, 20971520),
  ('dias_conservar_foto_anterior', 'Días que se conserva la fotografía anterior de la cuenta', 'B', 'archivos', 'entero', 1, 180),
  ('tope_pausa_min', 'Minutos que se reponen por un corte de luz o de red, como máximo', 'B', 'examen', 'entero', 0, 120),
  ('examen_poda_preguntas', 'Preguntas del examen de poda y derribo', 'B', 'examen', 'entero', 1, 100),
  ('examen_poda_minutos', 'Minutos del examen de poda y derribo', 'B', 'examen', 'entero', 10, 240),
  ('examen_dictaminador_preguntas', 'Preguntas del examen de dictaminador técnico', 'B', 'examen', 'entero', 1, 100),
  ('examen_dictaminador_minutos', 'Minutos del examen de dictaminador técnico', 'B', 'examen', 'entero', 10, 240),
  ('mantenimiento_programado', 'Mantenimiento programado', 'A', 'mantenimiento', 'periodo_opcional', NULL, NULL),
  ('edad_minima', 'Edad mínima', 'C', 'sistema', 'entero', 18, 30),
  ('intentos_maximos', 'Contraseñas equivocadas antes de bloquear la entrada', 'C', 'sistema', 'entero', 3, 10),
  ('minutos_bloqueo', 'Minutos de bloqueo de la entrada', 'C', 'sistema', 'entero', 1, 1440),
  ('perfiles_cancelan_acreditacion', 'Perfiles que cancelan una acreditación', 'C', 'sistema', 'lista', NULL, NULL),
  ('perfiles_grupos_solo_lectura', 'Perfiles que solo consultan los grupos', 'C', 'sistema', 'lista', NULL, NULL),
  ('perfiles_arman_grupos', 'Perfiles que arman y cancelan los grupos', 'C', 'sistema', 'lista', NULL, NULL),
  ('perfiles_cancelan_solicitud', 'Perfiles que cancelan una solicitud', 'C', 'sistema', 'lista', NULL, NULL),
  ('perfiles_atienden', 'Perfiles que revisan, atienden citas y emiten y entregan credenciales', 'C', 'sistema', 'lista', NULL, NULL),
  ('solicitudes_por_dia', 'Solicitudes que una persona inicia en un día, como máximo', 'C', 'sistema', 'entero', 1, 50),
  ('perfiles_asignan_instructor', 'Perfiles que asignan instructor y confirman grupos', 'C', 'sistema', 'lista', NULL, NULL),
  ('perfiles_material', 'Perfiles que suben y publican el material de estudio', 'C', 'sistema', 'lista', NULL, NULL),
  ('perfiles_corrigen_datos', 'Perfiles que corrigen un dato a petición de la persona', 'C', 'sistema', 'lista', NULL, NULL)
  ) AS c (clave, nombre, nivel, tema, tipo, minimo, maximo)
 WHERE p.clave = c.clave;

-- Cupos 5–25 iguales para los cuatro cursos (corrección R23 y R24, 2026-10-14; antes 10–25).
-- Duración (corrección R31): 5 días la primera vez y 1 día la renovación, en poda y en dictaminador.
-- Asistencia mínima, en días (decisión R33): 4 de 5 en los cursos nuevos y 1 de 1 en renovación.
-- Calificación mínima (segunda corrección R34, 2026-10-14): 7.0 poda, 8.0 dictaminador.
-- Pago de derechos: concepto provisional y monto vacío hasta confirmarlos con la Gaceta Oficial [pendiente].
-- Datos que se corrigen con «Corregir un dato» (D1, 20/12/2026). Bloque 1: los de la cuenta; bloque 2: la factura en la
-- cita; bloque 3: la adscripción y los estudios de una solicitud enviada, antes de que tenga grupo.
INSERT INTO apd.dato_corregible (clave, nombre, entidad, hasta, evidencia) VALUES
  ('curp', 'CURP', 'solicitante', 'En cualquier momento; si ya hay credencial impresa, se repone',
   'La constancia de CURP vigente que presente la persona'),
  ('nombre', 'Nombre y apellidos', 'solicitante', 'En cualquier momento; si ya hay credencial impresa, se repone',
   'La identificación que ya está en su expediente'),
  -- El correo de quien ya no puede entrar a él (P242): sólo en persona, con su identificación oficial
  ('correo', 'Correo de la cuenta', 'solicitante', 'En cualquier momento, con la cuenta activa y la persona presente',
   'Su identificación oficial vigente, que coincida con su nombre, su CURP y la fotografía de su cuenta'),
  -- La factura (bloque 2, 21/12/2026): de público en general a su nombre, en su cita de cotejo documental, antes de que
  -- Facturación la cargue y con su constancia de situación fiscal. Ya emitida, se sustituye (bloque 4, P231)
  ('factura', 'Factura: a su nombre o a público en general', 'solicitud', 'En su cita de cotejo documental, antes de que Facturación cargue la factura',
   'Su constancia de situación fiscal, que carga el personal en la cita'),
  -- Adscripción y estudios (bloque 3, 22/12/2026; P216): de la solicitud, ya enviada y antes de que tenga grupo
  ('adscripcion', 'Adscripción: para quién trabaja', 'solicitud', 'Ya enviada la solicitud y antes de que tenga grupo',
   'Lo que diga la persona; si es de gobierno, su gafete o constancia laboral (P215)'),
  ('estudios', 'Estudios y experiencia', 'solicitud', 'Ya enviada la solicitud y antes de que tenga grupo; en dictaminador ya revisado, solo si el perfil sigue cumpliendo',
   'Su comprobante de estudios y sus comprobantes de experiencia, ya en su expediente'),
  -- Errores del propio personal (auditoría C8, D3): los corrige la Dirección o la administración (perfiles_reabren)
  ('estado_solicitud', 'Estado de la solicitud (reabrir)', 'solicitud', 'Dentro de los dias_habiles_reabrir días hábiles siguientes al cierre; un cotejo documental concluido por error, antes de que tenga grupo',
   'Lo registrado en el historial de la solicitud que muestra el error'),
  ('entrega', 'Entrega de la credencial', 'solicitud', 'Mientras la acreditación no esté cancelada ni se haya pedido reponer su credencial',
   'La fotografía y el comprobante de recepción que se cargaron, o la credencial que sigue en el Vivero'),
  -- Una factura cargada en la solicitud equivocada: la quita quien las carga (facturacion o administracion)
  ('factura_quitada', 'Factura del pago', 'solicitud', 'Antes de que tenga grupo',
   'La factura cargada, que está a nombre de otra persona o de otro pago'),
  -- La calificación no la escribe nadie (decisión de Liber del 20/12/2026): sólo la recalcula el examen en línea con las
  -- respuestas guardadas cuando se corrige la clave de una pregunta
  ('calificacion', 'Calificación del examen (recálculo)', 'solicitud', 'Antes de emitir la acreditación y dentro de los dias_habiles_reabrir días hábiles siguientes a la captura',
   'Las respuestas guardadas en el examen en línea y la pregunta cuya clave se corrigió');

INSERT INTO apd.curso (tipo_acreditacion, modalidad, nombre, dias_duracion, dias_minimos_asistencia, calificacion_minima, cupo_minimo, cupo_maximo, pago_concepto, pago_monto) VALUES
  ('poda',         'nueva',      'Poda y derribo · solicitud nueva',      5, 4, 7.0, 5, 25, 'Acreditación de poda y derribo de arbolado urbano', NULL),
  ('poda',         'renovacion', 'Poda y derribo · renovación',           1, 1, 7.0, 5, 25, 'Renovación de la acreditación de poda y derribo de arbolado urbano', NULL),
  ('dictaminador', 'nueva',      'Dictaminador técnico · solicitud nueva', 5, 4, 8.0, 5, 25, 'Acreditación de dictaminador técnico de arbolado urbano', NULL),
  ('dictaminador', 'renovacion', 'Dictaminador técnico · renovación',      1, 1, 8.0, 5, 25, 'Renovación de la acreditación de dictaminador técnico de arbolado urbano', NULL);

-- Cuota de reposición de la credencial (P140, sesión de trabajo del 23/10/2026): configurable porque cambia cada año. El
-- monto vigente lo confirma Finanzas [pendiente P140]; vacío hasta capturarlo con la publicación que lo fija.
INSERT INTO apd.cuota (clave, concepto, monto) VALUES
  ('reposicion_credencial', 'Reposición de la credencial de acreditación', NULL);

INSERT INTO apd.requisito (clave, nombre, descripcion, forma, momento) VALUES
  ('identificacion_oficial', 'Identificación oficial',
   'Vigente y con fotografía: credencial para votar, pasaporte, cartilla militar o cédula profesional.', 'documento', 'en_linea'),
  -- Sin documento de CURP (13/12/2026): la Ley Nacional para Eliminar Trámites Burocráticos (DOF 16/07/2025), art. 65,
  -- tercer párrafo, dice que basta con los 18 caracteres de la CURP, y la cuenta ya los tiene (P223).
  -- Los tres meses valen para el que se carga; el aceptado en un trámite anterior se reutiliza mientras la persona no cambie
  -- de domicilio (decisión de Liber del 14/12/2026: la acreditación dura un año y el aceptado siempre tendría más de tres meses).
  ('comprobante_domicilio', 'Comprobante de domicilio',
   'De luz, agua, telefonía o internet, con antigüedad no mayor a tres meses.', 'documento', 'en_linea'),
  -- La de la persona solicitante, reciente (sesión de trabajo del 23/10/2026, P196): de ella se toman nombre, régimen y
  -- domicilio fiscal para la factura. Sólo si la persona pide factura con sus datos fiscales (condicion, decisión del
  -- 2026-12-11): sin ella, la factura sale a público en general. Cuántos días de antigüedad se aceptan está pendiente (P196): mientras, «del mes en
  -- curso», sin número en la base.
  ('constancia_situacion_fiscal', 'Constancia de situación fiscal',
   'Tuya, como persona solicitante, emitida en el mes en curso. De ella se toman tu nombre, tu régimen y tu domicilio fiscal para la factura del pago. [pendiente P196: cuántos días de antigüedad se aceptan]', 'documento', 'en_linea'),
  ('factura_pago', 'Factura del pago de derechos',
   'La emite la Secretaría después de verificar el pago en la cita presencial. El perfil de facturación carga el PDF y el XML desde su bandeja; los datos se leen del XML. Sin factura no se asigna grupo. Concepto y monto del derecho conforme a la Gaceta Oficial [pendiente].', 'documento', 'facturacion'),
  ('poda_anterior', 'Acreditación de poda y derribo a renovar',
   'El sistema la comprueba en su padrón.', 'registro', 'en_linea'),
  ('poda_vigente', 'Acreditación de poda y derribo vigente',
   'El sistema comprueba en su padrón que esté vigente al iniciar la solicitud.', 'registro', 'en_linea'),
  ('dictaminador_anterior', 'Acreditación de dictaminador a renovar',
   'El sistema la comprueba en su padrón.', 'registro', 'en_linea'),
  ('comprobante_estudios', 'Comprobante de estudios',
   'Según la situación de tus estudios: título o cédula profesional (titulado); carta de pasante o constancia de 100 % de créditos (concluido); certificado o título de carrera técnica. Si son varios documentos, escanéalos todos en un solo PDF.', 'documento', 'en_linea'),
  ('curriculum_vitae', 'Currículum vitae',
   'Actualizado, que demuestre la experiencia en manejo de arbolado de acuerdo con el perfil académico.', 'documento', 'en_linea'),
  ('comprobantes_experiencia', 'Comprobantes de experiencia',
   'Constancias laborales, contratos, informes técnicos, actas, registros o constancias de capacitación que acrediten la experiencia en manejo de arbolado urbano. Escanea todos tus comprobantes en un solo PDF.', 'documento', 'en_linea'),
  ('acuse_entrega', 'Comprobante de recepción firmado',
   'El sistema lo imprime al entregar la credencial; la persona lo firma y el personal carga el PDF escaneado.', 'documento', 'entrega');

-- Fotografía de la credencial (decisión 2026-10-14, Liber): se toma en el lugar al entregar y es la que
-- se imprime en la credencial. Sólo imagen. No sustituye a la fotografía de la cuenta (apd.fotografia).
INSERT INTO apd.requisito (clave, nombre, descripcion, forma, momento, formatos) VALUES
  ('foto_credencial', 'Fotografía de la credencial',
   'La toma el personal de la Secretaría en el lugar de entrega; es la que se imprime en la credencial. [pendiente] fondo, tamaño y encuadre.',
   'documento', 'entrega', ARRAY['image/jpeg', 'image/png']);

-- Qué pide cada curso (corrección R46, confirmada por Liber el 2026-10-14): en una renovación sólo es
-- obligatorio lo que cambia en cada trámite (la constancia fiscal y la factura del pago); se actualizan los
-- documentos vencidos o que ya no estén vigentes, y los de estudios o experiencia que la persona quiera. Lo demás se carga sólo si la persona lo
-- actualizó o si ya no está vigente (R46): si ya se le acreditó una vez, la Secretaría ya lo revisó. [pendiente] confirmar con Liber que
-- también aplica a identificación y domicilio, y qué pasa con quien viene de Kobo sin archivos.
INSERT INTO apd.requisito_curso (tipo_acreditacion, modalidad, requisito, orden, obligatorio, nota) VALUES
  -- Quien ya tuvo poda (venció hace más de un año) reutiliza la identificación y el domicilio aceptados en un trámite
  -- anterior, como en dictaminador; quien llega por primera vez los carga (la base los pide al enviar,
  -- faltan_documentos_previos). Decisión de Liber del 14/12/2026.
  ('poda', 'nueva',      'identificacion_oficial',      1, false, 'La primera vez se pide; después, solo si cambió o ya no está vigente.'),
  ('poda', 'nueva',      'comprobante_domicilio',       3, false, 'La primera vez se pide; después, solo si cambiaste de domicilio.'),
  ('poda', 'nueva',      'constancia_situacion_fiscal', 4, true, ''),
  ('poda', 'nueva',      'factura_pago',                5, true, ''),
  ('poda', 'renovacion', 'identificacion_oficial',      1, false, 'Solo si cambió o ya no está vigente.'),
  ('poda', 'renovacion', 'comprobante_domicilio',       3, false, 'Solo si cambiaste de domicilio.'),
  ('poda', 'renovacion', 'constancia_situacion_fiscal', 4, true,  ''),
  ('poda', 'renovacion', 'factura_pago',                5, true,  ''),
  ('poda', 'renovacion', 'poda_anterior',               6, true,  ''),
  -- Quien pide dictaminador ya tiene poda vigente: la identificación y el domicilio aceptados en su trámite de poda se
  -- reutilizan; sólo los carga si cambiaron o vencieron (decisión de Liber del 13/12/2026, P224; LNETB art. 78). Si no
  -- tiene ninguno aceptado (viene del registro de Kobo), la base los pide al enviar (faltan_documentos_previos).
  ('dictaminador', 'nueva',      'identificacion_oficial',      1, false, 'Solo si cambió o ya no está vigente.'),
  ('dictaminador', 'nueva',      'comprobante_domicilio',       3, false, 'Solo si cambiaste de domicilio.'),
  ('dictaminador', 'nueva',      'constancia_situacion_fiscal', 4, true,  ''),
  ('dictaminador', 'nueva',      'factura_pago',                5, true,  ''),
  -- Y durante al menos dos años consecutivos (sesión de trabajo del 23/10/2026; parámetro anios_poda_dictaminador)
  ('dictaminador', 'nueva',      'poda_vigente',                6, true,  'Y durante al menos dos años consecutivos.'),
  ('dictaminador', 'nueva',      'comprobante_estudios',        7, true,  ''),
  ('dictaminador', 'nueva',      'curriculum_vitae',            8, true,  ''),
  ('dictaminador', 'nueva',      'comprobantes_experiencia',    9, true,  'Dos años con licenciatura titulada en Biología, Ingeniería Forestal, Ingeniería Agrónoma o carrera afín; cinco con carta de pasante, carrera técnica o disciplina afín.'),
  ('dictaminador', 'renovacion', 'identificacion_oficial',      1, false, 'Solo si cambió o ya no está vigente.'),
  ('dictaminador', 'renovacion', 'comprobante_domicilio',       3, false, 'Solo si cambiaste de domicilio.'),
  ('dictaminador', 'renovacion', 'constancia_situacion_fiscal', 4, true,  ''),
  ('dictaminador', 'renovacion', 'factura_pago',                5, true,  ''),
  ('dictaminador', 'renovacion', 'poda_vigente',                6, true,  ''),
  ('dictaminador', 'renovacion', 'dictaminador_anterior',       7, true,  ''),
  ('dictaminador', 'renovacion', 'comprobante_estudios',        8, false, 'Solo si actualizaste tus estudios.'),
  ('dictaminador', 'renovacion', 'curriculum_vitae',            9, false, 'Solo si actualizaste tu experiencia.'),
  ('dictaminador', 'renovacion', 'comprobantes_experiencia',   10, false, 'Solo si actualizaste tu experiencia.'),
  -- Al entregar (decisiones 2026-10-14): fotografía para la credencial, tomada en el lugar, y firma de recibido
  ('poda', 'nueva',              'foto_credencial',            89, true,  ''),
  ('poda', 'renovacion',         'foto_credencial',            89, true,  ''),
  ('dictaminador', 'nueva',      'foto_credencial',            89, true,  ''),
  ('dictaminador', 'renovacion', 'foto_credencial',            89, true,  ''),
  ('poda', 'nueva',              'acuse_entrega',              90, true,  ''),
  ('poda', 'renovacion',         'acuse_entrega',              90, true,  ''),
  ('dictaminador', 'nueva',      'acuse_entrega',              90, true,  ''),
  ('dictaminador', 'renovacion', 'acuse_entrega',              90, true,  '');

-- Desde aquí, agregar, quitar o cambiar un requisito de un curso queda en la bitácora (E2-04; la función está en
-- 03-apd-reglas.sql). Se crea después del catálogo inicial para que la instalación no llene la bitácora.
CREATE TRIGGER requisito_curso_registrar AFTER INSERT OR UPDATE OR DELETE ON apd.requisito_curso
  FOR EACH ROW EXECUTE FUNCTION apd.requisito_curso_registrar();

-- Instituciones que el formulario ofrece por nombre (decisión 2026-10-15, Liber): las dependencias de la Ciudad
-- y federales de la lista, y las 16 alcaldías de la Ciudad de México. Las demás las agrega la base cuando una
-- persona escribe un nombre nuevo («Otra» o el nombre de su empresa). La clave es la que manda el formulario. En la
-- SEDEMA se registra la Dirección General (sedema_<siglas>), de una lista cerrada.
INSERT INTO apd.organizacion (tipo, clave, nombre) VALUES
  ('dependencia_cdmx',    'sobse',  'Secretaría de Obras y Servicios (SOBSE)'),
  ('dependencia_cdmx',    'sedema', 'Secretaría del Medio Ambiente (SEDEMA)'),
  ('dependencia_cdmx',    'sedema_dgeira', 'SEDEMA · Dirección General de Evaluación de Impacto y Regulación Ambiental (DGEIRA)'),
  ('dependencia_cdmx',    'sedema_dgzcfs', 'SEDEMA · Dirección General de los Centros de Conservación de Vida Silvestre'),
  ('dependencia_cdmx',    'sedema_dgsanpava', 'SEDEMA · Dirección General del Sistema de Áreas Naturales Protegidas y Áreas de Valor Ambiental (DGSANPAVA)'),
  ('dependencia_cdmx',    'sedema_dgcpca', 'SEDEMA · Dirección General de Coordinación de Políticas y Cultura Ambiental (DGCPCA)'),
  ('dependencia_cdmx',    'sedema_dgiva', 'SEDEMA · Dirección General de Vigilancia Ambiental (DGIVA)'),
  ('dependencia_cdmx',    'sedema_dgcorenadr', 'SEDEMA · Dirección General de la Comisión de Recursos Naturales y Desarrollo Rural (DGCORENADR)'),
  ('dependencia_cdmx',    'paot',   'Procuraduría Ambiental y del Ordenamiento Territorial (PAOT)'),
  ('dependencia_federal', 'cfe',    'Comisión Federal de Electricidad (CFE)'),
  ('educativa',           'unam',   'Universidad Nacional Autónoma de México (UNAM)'),
  ('educativa',           'chapingo', 'Universidad Autónoma Chapingo'),   -- sesión de trabajo del 23/10/2026
  ('alcaldia', 'alvaro_obregon',      'Álvaro Obregón'),
  ('alcaldia', 'azcapotzalco',        'Azcapotzalco'),
  ('alcaldia', 'benito_juarez',       'Benito Juárez'),
  ('alcaldia', 'coyoacan',            'Coyoacán'),
  ('alcaldia', 'cuajimalpa',          'Cuajimalpa de Morelos'),
  ('alcaldia', 'cuauhtemoc',          'Cuauhtémoc'),
  ('alcaldia', 'gustavo_a_madero',    'Gustavo A. Madero'),
  ('alcaldia', 'iztacalco',           'Iztacalco'),
  ('alcaldia', 'iztapalapa',          'Iztapalapa'),
  ('alcaldia', 'magdalena_contreras', 'La Magdalena Contreras'),
  ('alcaldia', 'miguel_hidalgo',      'Miguel Hidalgo'),
  ('alcaldia', 'milpa_alta',          'Milpa Alta'),
  ('alcaldia', 'tlahuac',             'Tláhuac'),
  ('alcaldia', 'tlalpan',             'Tlalpan'),
  ('alcaldia', 'venustiano_carranza', 'Venustiano Carranza'),
  ('alcaldia', 'xochimilco',          'Xochimilco');

-- Carreras para la pregunta «¿Qué carrera estudiaste?» (decisión 2026-10-15, Liber). No hay catálogo de carreras afines:
-- la carrera es un campo abierto y el personal la valida en la revisión documental. El catálogo empieza con las que
-- nombran los lineamientos («principal»; Agronomía es la misma carrera que Ingeniería Agrónoma) y crece con las que la
-- Secretaría acepta de manera explícita (afin o disciplina_afin). Sólo las aceptadas se sugieren al escribir; las
-- escritas por las personas entran sin grupo hasta que se clasifican.
INSERT INTO apd.carrera (nombre, grupo) VALUES
  ('Biología',                         'principal'),
  ('Ingeniería Forestal',              'principal'),
  ('Ingeniería Agrónoma',              'principal'),
  ('Agronomía',                        'principal'),
  ('Ciencias Forestales',              'afin');      -- posgrado afín (ejemplo de Liber, 2026-10-15)

-- Cómo se nombra el archivo guardado de cada documento (decisión 2026-10-15, Liber): TIPO DE DOCUMENTO_NOMBRE
-- COMPLETO, p. ej. IDENTIFICACION OFICIAL_ANA EJEMPLO MUESTRA.pdf. Un requisito nuevo sin este dato usa su nombre en mayúsculas.
UPDATE apd.requisito SET nombre_archivo = v.nombre_archivo
  FROM (VALUES ('identificacion_oficial',      'IDENTIFICACION OFICIAL'),
               ('comprobante_domicilio',       'COMPROBANTE DE DOMICILIO'),
               ('constancia_situacion_fiscal', 'CONSTANCIA DE SITUACION FISCAL'),
               ('factura_pago',                'FACTURA'),
               ('comprobante_estudios',        'COMPROBANTE DE ESTUDIOS'),
               ('curriculum_vitae',            'CURRICULUM VITAE'),
               ('comprobantes_experiencia',    'COMPROBANTES DE EXPERIENCIA'),
               ('foto_credencial',             'FOTOGRAFIA CREDENCIAL'),
               ('acuse_entrega',               'COMPROBANTE DE RECEPCION')) AS v (clave, nombre_archivo)
 WHERE apd.requisito.clave = v.clave;

-- Los documentos que carga la persona al solicitar, sólo en PDF (decisión 2026-10-15, Liber). Las fotografías siguen
-- siendo imagen y la factura y el comprobante de recepción ya eran PDF.
UPDATE apd.requisito SET formatos = ARRAY['application/pdf'] WHERE forma = 'documento' AND momento = 'en_linea';
UPDATE apd.requisito SET formatos = ARRAY['application/pdf'] WHERE clave IN ('factura_pago', 'acuse_entrega');
-- La constancia de situación fiscal sólo se pide a quien quiere factura con sus datos fiscales (decisión del 2026-12-11)
UPDATE apd.requisito SET condicion = 'factura_con_datos' WHERE clave = 'constancia_situacion_fiscal';

-- Dónde se obtiene un documento (decisión 2026-10-15, Liber). El enlace a gob.mx/curp queda sólo en «Crea tu cuenta»:
-- la CURP ya no se carga como documento (P223).
-- La constancia de situación fiscal se genera en el portal del SAT (decisión de Liber, 25/10/2026): para quien no la tiene.
UPDATE apd.requisito SET enlace = 'https://www.gob.mx/sat/articulos/genera-tu-constancia-de-situacion-fiscal-csf',
       enlace_texto = 'Cómo generar tu constancia de situación fiscal en el SAT'
 WHERE clave = 'constancia_situacion_fiscal';

-- Desde aquí, quién cambia los requisitos y quién agrega un renglón a los catálogos (29/12/2026; las funciones están en
-- 03-apd-reglas.sql). Al final, para que la instalación cargue su catálogo inicial sin contexto ni bitácora.
CREATE TRIGGER requisito_permiso BEFORE INSERT OR UPDATE OR DELETE ON apd.requisito
  FOR EACH ROW EXECUTE FUNCTION apd.requisito_permiso();
CREATE TRIGGER requisito_registrar AFTER INSERT OR UPDATE ON apd.requisito
  FOR EACH ROW EXECUTE FUNCTION apd.requisito_registrar();
CREATE TRIGGER requisito_curso_permiso BEFORE INSERT OR UPDATE OR DELETE ON apd.requisito_curso
  FOR EACH ROW EXECUTE FUNCTION apd.requisito_permiso();
CREATE TRIGGER organizacion_alta AFTER INSERT ON apd.organizacion
  FOR EACH ROW EXECUTE FUNCTION apd.catalogo_alta('organizacion');
CREATE TRIGGER carrera_alta AFTER INSERT ON apd.carrera
  FOR EACH ROW EXECUTE FUNCTION apd.catalogo_alta('carrera');
