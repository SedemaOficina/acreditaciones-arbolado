-- CATÁLOGOS INICIALES DEL ESQUEMA apd. Lo corre quien administra la base, dentro de instalar.sql.
-- Cada valor sale de docs/DECISIONES.md; lo marcado [pendiente] se confirma con la Dirección de
-- Infraestructura Verde antes del primer dato real. Después de instalar, se cambian desde la administración
-- del sistema (con bitácora), no reinstalando.

INSERT INTO apd.parametro (clave, valor, descripcion) VALUES
  ('factura_rfc_emisor', '',
   'RFC de la Secretaría como emisora de las facturas: un XML con otro RFC emisor no se registra. Vacío, no se revisa; lo confirma la Secretaría de Administración y Finanzas (decisión de Liber del 13/12/2026).'),
  ('dias_antes_renovacion', '90',
   'Días naturales antes del vencimiento desde los que se puede renovar (decisión de Liber del 26/12/2026; antes 30, decisión 2026-10-14).'),
  ('meses_despues_renovacion', '12',
   'Meses después del vencimiento durante los que todavía se renueva; pasado ese plazo se tramita como nueva (decisión 2026-10-14).'),
  ('dias_alerta_espera', '15',
   'Días de espera sin grupo a partir de los que la solicitud se marca como prioritaria: la Secretaría asigna grupo en 15 días si se completa el cupo mínimo (P143, sesión de trabajo del 23/10/2026; antes 31).'),
  ('tamano_maximo_archivo_bytes', '5242880',
   'Tamaño máximo de cada documento cargado: 5 MB (corrección de Liber al mapa, R12, 2026-10-14).'),
  ('tamano_maximo_material_bytes', '31457280',
   'Tamaño máximo de cada PDF de material de estudio: 30 MB (el manual de poda publicado pesa 11.7 MB; decisión 2026-10-18).'),
  ('pago_instrucciones', 'Haz un solo pago por el monto total, con el IVA incluido: en ventanilla del banco, con el número de cuenta, o por transferencia (SPEI), con la CLABE. No se aceptan cheques.',
   'Cómo pagar los derechos; se muestra a la persona con su cita y su referencia, junto a los datos bancarios (decisión 2026-10-14). Un solo pago: el importe y el IVA ya no se depositan por separado (Liber, 21/12/2026).'),
  ('pago_beneficiario', 'G.D.F. Secretaría del Medio Ambiente',
   'A nombre de quién está la cuenta donde se paga, como lo registra el banco (hoja «Datos para depositar» que entregó Liber el 21/12/2026, P18).'),
  ('pago_banco', 'HSBC México',
   'Banco de la cuenta donde se paga (hoja «Datos para depositar», 21/12/2026, P18).'),
  ('pago_cuenta', '04017582263',
   'Número de cuenta para pagar en ventanilla (hoja «Datos para depositar», 21/12/2026, P18).'),
  ('pago_clabe', '021180040175822632',
   'CLABE de 18 dígitos para pagar por transferencia; contiene el número de cuenta y su último dígito es el verificador (hoja «Datos para depositar», 21/12/2026, P18).'),
  ('pago_sucursal_plaza', '0061 y 00001',
   'Clave de la sucursal y de la plaza de la cuenta, por si el banco de la persona las pide (hoja «Datos para depositar», 21/12/2026, P18).'),
  ('pago_rfc', 'GDF9712054NA',
   'RFC del beneficiario de la cuenta, por si el banco de la persona lo pide al transferir (hoja «Datos para depositar», 21/12/2026, P18). No es el parámetro factura_rfc_emisor: ése lo confirma Finanzas.'),
  ('entrega_lugar', '[pendiente] Si no puedes quedarte el día del examen: días y horario para recoger tu credencial en el Vivero (P10).',
   'Cuándo se recoge la acreditación emitida (el lugar es la sede); se muestra a la persona (decisión 2026-10-14).'),
  ('dias_anticipacion_grupo', '7',
   'Días mínimos entre confirmar un grupo y el primer día del curso, para que la persona se entere y se organice (decisión 2026-10-17, Liber).'),
  ('dias_habiles_cita', '20',
   'Días hábiles (de lunes a viernes) dentro de los que se da la cita de cotejo documental: al validar la solicitud y al dar una cita nueva, del siguiente día hábil a este número de días hábiles después (P205, decisión de Liber del 26/10/2026, como dicen los lineamientos; P02). Sustituye al límite de 6 meses (meses_adelanto_cita).'),
  ('dias_habiles_revision', '10',
   'Días hábiles que tiene la Secretaría para la revisión documental de una solicitud enviada; se le dice a la persona con su fecha (P02, sesión de trabajo del 23/10/2026; P199).'),
  ('dias_habiles_correccion', '20',
   'Días hábiles que tiene la persona para atender las observaciones de la revisión; «Mis trámites» le dice hasta cuándo (P02, sesión de trabajo del 23/10/2026; P199). Todavía no hay tarea que cierre sola la solicitud al vencer (P23).'),
  ('inasistencias_cotejo_maximas', '2',
   'Inasistencias a la cita de cotejo documental con las que la solicitud se cierra como concluida sin atender: a la primera se da una cita nueva, una sola vez (decisión 2026-10-17, Liber).'),
  ('sede', 'Vivero Nezahualcóyotl',
   'Lugar único de la cita de cotejo documental, del curso y de la entrega de acreditaciones (decisión 2026-10-16, Liber).'),
  ('sede_direccion', 'Canal de Chalco s/n, colonia Ciénega Grande, Alcaldía Xochimilco [pendiente: referencias para llegar (puerta de acceso y transporte)].',
   'Dirección de la sede (confirmada por Liber el 2026-10-23) y referencias para llegar; se muestra a la persona con la cita, el grupo y la entrega. Lo marcado [pendiente] no se muestra: la pantalla dice que faltan las referencias.'),
  ('sede_mapa', '19.2893657,-99.075447',
   'Ubicación de la sede en el mapa: «latitud,longitud» en grados decimales (la que confirmó Liber con su enlace de Google Maps). De aquí sale el enlace a Google Maps que lleva la dirección en «Mis trámites»; vacía, la dirección va sin enlace (decisiones 2026-10-23 y 2026-12-27, Liber).'),
  ('intentos_maximos', '5',
   'Intentos de entrada fallidos seguidos con los que la cuenta se bloquea (D-07, auditoría 2026-10-19) [pendiente: confirmar con el esquema acceso del SIA].'),
  ('edad_minima', '18',
   'Años cumplidos que necesita la persona, el día de su solicitud, para las dos acreditaciones; se calculan con la fecha de nacimiento de su CURP (P138, sesión de trabajo del 23/10/2026).'),
  ('anios_poda_dictaminador', '2',
   'Años consecutivos con la acreditación de poda y derribo que se necesitan para solicitar por primera vez la de dictaminador; una renovación emitida dentro de dias_tolerancia_continuidad días después del vencimiento no corta la cuenta (sesión de trabajo del 23/10/2026; art. 18).'),
  ('dias_tolerancia_continuidad', '30',
   'Días naturales entre el vencimiento de una acreditación de poda y la emisión de la siguiente a partir de los que se interrumpe la cuenta de años consecutivos para la de dictaminador (lineamientos, art. 18, fracc. III; decisión de Liber del 13/12/2026: antes se usaba la ventana de 12 meses de renovación tardía).'),
  ('tope_pausa_min', '30',
   'Minutos de tiempo detenido que se le reponen como máximo a una persona durante cortes de luz o de red en el examen; al pasarlos, su tiempo vuelve a correr y el instructor decide si espera o suspende (P214, decisión de Liber del 26/10/2026; antes fijo en el servidor del examen; configuración, 13/12/2026).'),
  ('grupos_simultaneos_maximo', '2',
   'Grupos que puede haber al mismo tiempo, de cualquier curso (P149, sesión de trabajo del 23/10/2026).'),
  ('cita_hora_desde', '09:30',
   'Primera hora de las citas de cotejo documental, de lunes a viernes (P69, sesión de trabajo del 23/10/2026).'),
  ('cita_hora_hasta', '14:30',
   'Última hora de las citas de cotejo documental, de lunes a viernes (P69, sesión de trabajo del 23/10/2026).'),
  ('citas_por_horario', '2',
   'Citas de cotejo documental que caben en cada horario de la lista (de cita_hora_desde a cita_hora_hasta, cada 30 minutos); el horario lleno ya no se puede elegir (decisión de Liber del 19/12/2026; valor de prueba: lo confirma el área, P69).'),
  ('curso_hora_entrada', '09:00',
   'Hora de entrada del curso, todos los días; la primera que se puede elegir para un grupo (P91, sesión de trabajo del 23/10/2026).'),
  ('curso_hora_salida', '15:00',
   'Hora de salida del curso, todos los días; se muestra a la persona con su grupo (P91, sesión de trabajo del 23/10/2026).'),
  ('curso_lugar', 'Aula de capacitación del Vivero Nezahualcóyotl',
   'Dónde se imparte el curso, dentro de la sede; se muestra a la persona y al personal con el grupo (lineamientos, art. 8; configuración, 13/12/2026).'),
  ('examen_lugar', 'Vivero Nezahualcóyotl',
   'Dónde se presenta el examen el último día del curso; se muestra a la persona y al personal con el grupo (lineamientos, arts. 8 y 38; configuración, 13/12/2026).'),
  ('examen_hora', '',
   'Hora a la que empieza el examen el último día del curso, como HH:MM; vacía, no se dice una hora distinta de la de entrada del grupo (lineamientos, arts. 8 y 38; configuración, 13/12/2026).'),
  ('examen_poda_preguntas', '10',
   'Preguntas del examen de poda y derribo (nueva y renovación). Valor de prueba igual al banco ficticio: lo confirma el área técnica con el banco real (decisión 5 de Liber del 13/12/2026: nivel B, administración con aval técnico).'),
  ('examen_poda_minutos', '60',
   'Minutos para contestar el examen de poda y derribo. Valor de prueba: lo confirma el área técnica (decisión 5 de Liber del 13/12/2026). Un examen ya generado conserva los minutos con que se generó.'),
  ('examen_dictaminador_preguntas', '10',
   'Preguntas del examen de dictaminador técnico (nueva y renovación). Valor de prueba igual al banco ficticio: lo confirma el área técnica con el banco real (decisión 5 de Liber del 13/12/2026).'),
  ('examen_dictaminador_minutos', '60',
   'Minutos para contestar el examen de dictaminador técnico. Valor de prueba: lo confirma el área técnica (decisión 5 de Liber del 13/12/2026). Un examen ya generado conserva los minutos con que se generó.'),
  ('credencial_firmante_nombre', '[pendiente]',
   'Nombre de la persona servidora pública que firma las credenciales. La NADF-001-RNAT-2015, numeral 5.5, inciso f), pide el nombre y la firma de la persona titular de la Secretaría; si firma otra persona (Liber, 13/12/2026: la Dirección de Infraestructura Verde), el fundamento debe citar el acuerdo que le delega la facultad. Cada credencial guarda el nombre con que se emitió.'),
  ('credencial_firmante_cargo', '[pendiente]',
   'Cargo de quien firma las credenciales, como se imprime debajo de la firma (NADF-001-RNAT-2015, numeral 5.5, inciso f). Cambia con la persona: se actualiza junto con el nombre.'),
  ('cupo_ajuste_maximo', '4',
   'Lugares que se pueden agregar, como máximo, sobre el cupo máximo del curso al ajustar el cupo de un grupo en integración, con motivo (decisión de Liber del 13/12/2026: «hasta +4, en integración»).'),
  ('meses_tope_inicio_grupo', '12',
   'Meses hacia adelante dentro de los que puede caer el primer día de un grupo (decisión 3 del 19/10/2026, RI-04: evita fechas mal escritas; configuración, 13/12/2026: antes fijo).'),
  ('informes_horario', 'de lunes a viernes, de 9:00 a 15:00',
   'Horario de informes de la Secretaría para aclaraciones del trámite; se muestra a la persona donde se le pide acudir o comunicarse (P132, sesión de trabajo del 23/10/2026).'),
  ('informes_telefono', '[pendiente P132]',
   'Teléfono de informes para aclaraciones del trámite; lo marcado [pendiente] no se muestra (P132; configuración, 13/12/2026).'),
  ('informes_correo', '[pendiente P132]',
   'Correo de informes para aclaraciones del trámite; lo marcado [pendiente] no se muestra (P132; configuración, 13/12/2026).'),
  ('perfiles_cancelan_acreditacion', 'directivo,administracion',
   'Perfiles del personal (acceso del SIA, P27) que pueden cancelar una acreditación vigente, separados por coma: la Dirección (directivo) y la administración, que puede hacerlo todo; la persona instructora ya no cancela (P120 y P201; decisión de Liber del 15/12/2026).'),
  ('perfiles_grupos_solo_lectura', 'directivo',
   'Perfiles del personal (acceso del SIA, P27) que consultan los grupos sin crearlos, cambiarlos, confirmarlos ni inscribir, separados por coma: el directivo (P201, respuesta de Liber del 26/10/2026).'),
  ('perfiles_arman_grupos', 'revision_cotejo,administracion',
   'Perfiles del personal (acceso del SIA, P27) que crean, cambian y cancelan los grupos, inscriben y dan de baja, separados por coma: revisión y cotejo documental, que los arma (P92), y la administración. Capacitación solo cambia lo suyo: persona instructora, semana, cupo, hora del examen y confirmación (24/12/2026).'),
  ('perfiles_cancelan_solicitud', 'revision_cotejo,directivo,administracion',
   'Perfiles del personal (acceso del SIA, P27) que cancelan una solicitud abierta, con su causa, separados por coma: revisión y cotejo documental, la Dirección (directivo) y la administración (auditoría C8, decisión D1 de Liber del 20/12/2026).'),
  ('perfiles_atienden', 'revision_cotejo,administracion',
   'Perfiles del personal (acceso del SIA, P27) que revisan los documentos, registran lo que pasó en la cita, emiten la acreditación, cargan los documentos de la cita y de la entrega, registran la entrega de la credencial y atienden las reposiciones, separados por coma: revisión y cotejo documental, que atiende en el Vivero, y la administración (26/12/2026).'),
  ('solicitudes_por_dia', '5',
   'Solicitudes que una misma persona puede iniciar en un día, como máximo, contando las canceladas (24/12/2026).'),
  ('perfiles_asignan_instructor', 'capacitacion,administracion',
   'Perfiles del personal (acceso del SIA, P27) que asignan o cambian la persona instructora de un grupo y lo confirman, separados por coma: el área de Instructores y Capacitación (capacitación) y la Dirección (administración), que ya podía hacerlo todo. Quien arma los grupos (revisión y cotejo documental) ya no lo hace (ajustes del equipo, 25/10/2026).'),
  ('perfiles_material', 'capacitacion,administracion',
   'Perfiles del personal (acceso del SIA, P27) que suben, reemplazan, editan, publican u ocultan el material de estudio, separados por coma: el área de Instructores y Capacitación (capacitación) y la administración. Revisión y cotejo documental ya no lo hace (decisión de Liber del 14/12/2026; cierra en esto P136).'),
  ('perfiles_corrigen_datos', 'revision_cotejo,administracion',
   'Perfiles del personal (acceso del SIA, P27) que corrigen un dato a petición de la persona («Corregir un dato»), separados por coma: revisión y cotejo documental, que la atiende en la cita, y la administración (decisión D1 de Liber del 20/12/2026).'),
  ('dias_conservar_foto_anterior', '30',
   'Días naturales que se conserva la fotografía anterior de la cuenta después de que la persona carga otra; se borra antes si la nueva ya está confirmada (decisión de Liber del 21/12/2026 sobre R50).'),
  ('reprogramaciones_cita', '1',
   'Veces que el personal puede cambiar la cita de cotejo documental de una solicitud antes de su día, a petición de la persona y con motivo, sin que cuente como inasistencia (auditoría C8, decisión D2 de Liber del 20/12/2026; falta que el art. 35 de los lineamientos lo prevea, P235).'),
  ('perfiles_reabren', 'directivo,administracion',
   'Perfiles del personal (acceso del SIA, P27) que reabren una solicitud cerrada por un error del personal o corrigen una calificación, separados por coma: la Dirección (directivo) y la administración (auditoría C8, decisión D3 de Liber del 20/12/2026).'),
  ('dias_habiles_reabrir', '10',
   'Días hábiles, contados desde el cierre (o desde la captura de la calificación), en que la Dirección puede reabrir una solicitud o corregir una calificación (auditoría C8, decisión D3 de Liber del 20/12/2026; falta que los lineamientos lo prevean, P236).'),
  ('oportunidades_correccion', '2',
   'Veces que la persona puede corregir las observaciones de la revisión en línea. Si en la revisión de la última corrección siguen las observaciones, la solicitud se cierra («Se agotaron las oportunidades de corrección») y la persona puede iniciar una nueva. Que el cotejo documental regrese la solicitud con observaciones no cuenta (ajustes del equipo, 25/10/2026).'),
  ('minutos_bloqueo', '15',
   'Minutos que dura el bloqueo de la entrada al llegar a intentos_maximos; más intentos no lo alargan (D-07, auditoría 2026-10-19) [pendiente: confirmar con el esquema acceso del SIA].'),
  ('mantenimiento_programado', '',
   'Día y horas en que el sistema se apaga para actualizarlo (AAAA-MM-DD HH:MM-HH:MM); vacío, ninguno. Desde una hora antes, todas las pantallas lo avisan, y la página de mantenimiento dice a qué hora regresar (páginas de error, decisión de Liber del 27/12/2026).');

-- Configuración (decisiones de Liber del 13/12/2026): nombre en pantalla, nivel, apartado y forma de cada parámetro.
-- A, operación: la administración (capacitación, sólo horarios y lugares del curso y del examen). B, plazos y umbrales de
-- los lineamientos: sólo la administración, con el acuerdo de la Gaceta que lo funda. C, no se cambia desde la
-- plataforma: lo cambia una versión nueva. El valor no cambia aquí, así que la regla no pide motivo ni deja bitácora.
-- Los enteros llevan además su mínimo y su máximo (29/12/2026; los rangos, por confirmar por Liber); los tamaños, en bytes.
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
  ('factura_rfc_emisor', 'RFC de la Secretaría como emisora de las facturas', 'A', 'cotejo', 'rfc_opcional', NULL, NULL),
  ('sede', 'Sede', 'A', 'sede_informes', 'texto', NULL, NULL),
  ('sede_direccion', 'Dirección de la sede', 'A', 'sede_informes', 'texto', NULL, NULL),
  ('sede_mapa', 'Mapa de la sede', 'A', 'sede_informes', 'texto', NULL, NULL),
  ('informes_horario', 'Horario de informes', 'A', 'sede_informes', 'texto', NULL, NULL),
  ('informes_telefono', 'Teléfono de informes', 'A', 'sede_informes', 'texto', NULL, NULL),
  ('informes_correo', 'Correo de informes', 'A', 'sede_informes', 'texto', NULL, NULL),
  ('pago_instrucciones', 'Instrucciones de pago', 'A', 'sede_informes', 'texto', NULL, NULL),
  ('pago_beneficiario', 'Beneficiario de la cuenta para pagar', 'A', 'sede_informes', 'texto', NULL, NULL),
  ('pago_banco', 'Banco para pagar', 'A', 'sede_informes', 'texto', NULL, NULL),
  ('pago_cuenta', 'Número de cuenta para pagar en ventanilla', 'A', 'sede_informes', 'texto', NULL, NULL),
  ('pago_clabe', 'CLABE para pagar por transferencia', 'A', 'sede_informes', 'texto', NULL, NULL),
  ('pago_sucursal_plaza', 'Sucursal y plaza de la cuenta para pagar', 'A', 'sede_informes', 'texto', NULL, NULL),
  ('pago_rfc', 'RFC del beneficiario de la cuenta para pagar', 'A', 'sede_informes', 'texto', NULL, NULL),
  ('entrega_lugar', 'Lugar de entrega de la credencial', 'A', 'sede_informes', 'texto', NULL, NULL),
  ('tamano_maximo_material_bytes', 'Tamaño máximo del material de estudio', 'A', 'archivos', 'entero', 5242880, 104857600),
  ('meses_tope_inicio_grupo', 'Meses hacia adelante para el primer día de un grupo', 'A', 'grupos', 'entero', 1, 24),
  ('cupo_ajuste_maximo', 'Lugares extra, como máximo, al ajustar el cupo de un grupo', 'A', 'grupos', 'entero', 0, 10),
  ('credencial_firmante_nombre', 'Nombre de quien firma la credencial', 'B', 'sede_informes', 'texto', NULL, NULL),
  ('credencial_firmante_cargo', 'Cargo de quien firma la credencial', 'B', 'sede_informes', 'texto', NULL, NULL),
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
  ('perfiles_reabren', 'Perfiles que reabren una solicitud o corrigen una calificación', 'C', 'sistema', 'lista', NULL, NULL),
  ('dias_habiles_reabrir', 'Días hábiles para reabrir una solicitud o corregir una calificación', 'B', 'plazos', 'entero', 1, 60),
  ('anios_poda_dictaminador', 'Años de poda para la de dictaminador', 'B', 'plazos', 'entero', 1, 5),
  ('dias_tolerancia_continuidad', 'Días naturales que no interrumpen la continuidad de poda', 'B', 'plazos', 'entero', 0, 90),
  ('tamano_maximo_archivo_bytes', 'Tamaño máximo de un documento de la solicitud', 'B', 'archivos', 'entero', 1048576, 20971520),
  ('dias_conservar_foto_anterior', 'Días que se conserva la fotografía anterior de la cuenta', 'B', 'archivos', 'entero', 1, 180),
  ('tope_pausa_min', 'Minutos de tiempo detenido en el examen, como máximo', 'B', 'examen', 'entero', 0, 120),
  ('examen_poda_preguntas', 'Preguntas del examen de poda y derribo', 'B', 'examen', 'entero', 1, 100),
  ('examen_poda_minutos', 'Minutos del examen de poda y derribo', 'B', 'examen', 'entero', 10, 240),
  ('examen_dictaminador_preguntas', 'Preguntas del examen de dictaminador técnico', 'B', 'examen', 'entero', 1, 100),
  ('examen_dictaminador_minutos', 'Minutos del examen de dictaminador técnico', 'B', 'examen', 'entero', 10, 240),
  ('mantenimiento_programado', 'Mantenimiento programado', 'A', 'mantenimiento', 'periodo_opcional', NULL, NULL),
  ('edad_minima', 'Edad mínima', 'C', 'sistema', 'entero', 18, 30),
  ('intentos_maximos', 'Intentos para entrar antes del bloqueo', 'C', 'sistema', 'entero', 3, 10),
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
