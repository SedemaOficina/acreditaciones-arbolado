# Proceso y reglas del trámite

Cómo funciona hoy el trámite de acreditación en la versión de prueba (la del archivo `VERSION`): pasos, plazos, estados, permisos,
requisitos y las reglas R01 a R81. El tablero del proyecto toma de aquí su mapa y sus reglas cortas; una corrección se
hace primero en este documento.

El motivo y la fecha de cada decisión están en `DECISIONES.md`, y lo que impone la base, en `REGLAS.md`. Si hay
diferencia, manda `DECISIONES.md`.

## Pasos

### 1. Cuenta y solicitud

| Paso | Quién | Qué hace | Queda | Regla |
|---|---|---|---|---|
| 1 | Persona solicitante | Crea su cuenta: CURP coherente con su nombre (la fecha de nacimiento y el sexo salen de la CURP) y fotografía de frente | cuenta activa | R01 |
| 2 | Persona solicitante | Envía su solicitud en cuatro pasos (Trámite, Tu perfil, Documentos y Revisión): el aviso dice qué le corresponde y por qué; responde «Tu trabajo» y sus estudios (propuestos de la anterior) y carga documentos; la constancia fiscal sólo si quiere factura con sus datos | borrador → enviada · acuse con resumen | R08 |
| 3 | Sistema y público (automático) | Comprueba al enviar: mayoría de edad, documentos, estudios, experiencia del perfil, fotografía y adscripción | enviada | R57 |

### 2. Revisión en línea

| Paso | Quién | Qué hace | Queda | Regla |
|---|---|---|---|---|
| 4 | Atención de trámites | Revisa documento por documento («Debe coincidir con lo que declaró»; en una reenviada, sólo lo corregido) y valida con la cita, dentro de 20 días hábiles | validada / con observaciones / rechazada | R14 |
| 5 | Persona solicitante | Corrige observaciones: sólo ve y vuelve a cargar los documentos observados (lo aceptado no cambia); 2 oportunidades y 20 días hábiles | con observaciones | R15 |
| 6 | Persona solicitante | Ve en «Mis trámites» su cita y los datos de pago; imprime el acuse y la cita | validada en línea | R49 |

### 3. Cotejo documental y pago

| Paso | Quién | Qué hace | Queda | Regla |
|---|---|---|---|---|
| 7 | Atención de trámites | Atiende la cita: ¿es la persona?, un paso por cada original (sin copias) y pago; si pidió factura a público en general y trae su constancia, la carga ahí y la factura sale a su nombre | por facturar | R54 |
| 8 | Facturación | Carga el PDF y el XML de la factura desde su bandeja; con ella la persona entra sola a la espera de grupo | en espera de grupo | R20 |

### 4. Bandeja y grupos

| Paso | Quién | Qué hace | Queda | Regla |
|---|---|---|---|---|
| 9 | Sistema y público (automático) | Cuenta días de espera y marca prioridad | prioritaria a 15 días | R27 |
| 10 | Atención de trámites | Arma el grupo en «Grupos», en una sola pantalla: la semana libre (a lo más 2 grupos a la vez) y 5 personas o más | en integración | R58 |
| 11 | Coordinador(a) de capacitación | Asigna la persona instructora y confirma el grupo, con 7 días de anticipación | confirmado | R23 |

### 5. Curso y examen

| Paso | Quién | Qué hace | Queda | Regla |
|---|---|---|---|---|
| 12 | Persona solicitante | Ve su grupo confirmado y asiste: de lunes a viernes, de 9:00 a 15:00 | inscrita | R31 |
| 13 | Instructor(a) | Captura la asistencia día por día | en curso | R32 |
| 14 | Instructor(a) | Último día: pasa lista con la foto y abre el examen («Presente» genera el código) | pase de lista | R55 |
| 15 | Persona solicitante | Presenta el examen con su código en Safe Exam Browser: la calificación sale sola. Si aprueba, su acreditación se emite en ese momento, con la fecha del examen | acreditada / no acreditada (aprobada, si su institución todavía debe) | R36, R38 |

### 6. Emisión y entrega

| Paso | Quién | Qué hace | Queda | Regla |
|---|---|---|---|---|
| 16 | Atención de trámites | «Entregar la credencial»: comprueba la identidad, toma la foto, imprime y carga el comprobante firmado (también la administración del sistema) | entregada | R40 |
| 17 | Persona solicitante | Mira su resultado y recoge su credencial el mismo día, en la oficina del Vivero | credencial entregada | R38 |

### 7. Vigencia y renovación

| Paso | Quién | Qué hace | Queda | Regla |
|---|---|---|---|---|
| 18 | Sistema y público (automático) | Calcula la vigencia cada día y habilita «Renovar» | vigente / por vencer | R42 |
| 19 | Sistema y público | Público: verifica el número de la acreditación (Vigente, Vencida, Cancelada o Por iniciar) | consulta sin cuenta | R44 |
| 20 | Persona solicitante | Por pérdida, robo o deterioro, pide la reposición de su credencial; por pérdida o robo, con el acta | acta en revisión | R64 |
| 21 | Atención de trámites | Revisa el acta (por deterioro no hay acta), carga el XML de la factura de la cuota y entrega la credencial repuesta (mismo número y vigencia); por deterioro, recibe la deteriorada | repuesta | R64 |
| 22 | Directivo y administración del sistema | Cancela una acreditación con motivo y fundamento (directivo o administración del sistema) | cancelada | R63 |
| 23 | Persona solicitante | Solicita la renovación | vuelve al paso 2 | R06 |

### Regresos y salidas

- Observaciones: del paso 5 regresa al 4, con 2 oportunidades y 20 días hábiles para corregir; si en la segunda siguen, se cierra y puede iniciar otra de inmediato.
- Grupo cancelado o baja: regresa a la espera (9) con su antigüedad.
- Original que no coincide en el cotejo documental: pausa ese mismo día o regresa con observaciones, sin gastar una oportunidad.
- Cita reprogramada antes de su día, una vez, sin contar como inasistencia (R19).
- Cierre por error del personal: la Dirección o la administración lo reabren con motivo dentro de 10 días hábiles (R78).
- Cancelar la solicitud: la persona hasta su cotejo documental, el personal siempre, escribiendo CANCELAR (R77).
- No es la persona: la solicitud se concluye y la cuenta se bloquea; la desbloquea la Dirección (R79).
- Reprobado o sin derecho a examen: trámite nuevo, con su pago.
- Acreditación cancelada (paso 22): deja de estar vigente, no se renueva y se cancelan su renovación y su reposición en trámite.

## Plazos

| Plazo | Días |
|---|---|
| Revisar la solicitud | 10 días hábiles |
| Corregir observaciones (2 oportunidades) | 20 días hábiles; un día hábil más por cada día de falla del sistema, si vencía ese día (R17) |
| Dar la cita después de validar | 20 días hábiles |
| Reabrir un cierre por error | 10 días hábiles |
| Prioridad en la espera de grupo | 15 días |
| Anticipación para confirmar un grupo | 7 días naturales |

Días hábiles: de lunes a viernes, sin los del calendario de días inhábiles, que llena la administración (R60). Son
parámetros de nivel B (R17).

## Vigencia

Ejemplo de una acreditación emitida el 25/10/2025:

| Desde | Hasta | Situación |
|---|---|---|
| 25/10/2025 | 25/07/2026 | Vigente |
| 26/07/2026 | 24/10/2026 | Por vencer: opera y ya se puede renovar |
| 25/10/2026 | 24/10/2027 | Vencida: no opera, pero se puede renovar |
| 25/10/2027 |  | Se tramita como nueva |

Si la renovada se emite antes de que venza la anterior, su año empieza al día siguiente de ese vencimiento: no se pierden
días. Si la anterior ya venció, cuenta desde la emisión de la nueva (R41). Con el ejemplo:

| La renovada se emite el | Vigente |
|---|---|
| 01/09/2026, a tiempo | Del 25/10/2026 al 24/10/2027. Hasta el 24/10/2026 vale la anterior |
| 10/12/2026, ya vencida | Del 10/12/2026 al 09/12/2027. Del 25/10 al 09/12/2026 no puede trabajar |

La de dictaminador sigue vigente hasta su fecha aunque venza la
de poda, pero para renovarla la poda debe estar vigente (R43). Una cancelada deja de estar vigente ese día y no se
renueva (R63).

## Estados

### Solicitud

| Desde | Puede pasar a |
|---|---|
| `borrador` | enviada · cancelada |
| `enviada` | con observaciones · validada en línea · rechazada (sólo perfil de dictaminador que no cumple) · concluida (se agotaron las 2 oportunidades) · cancelada |
| `con observaciones` | enviada · cancelada · concluida sin atender (vence el plazo para corregir) |
| `validada en línea` | por facturar (cotejo documental concluido con el pago) · con observaciones (un original no coincide) · cancelada · concluida (segunda inasistencia, o no era la persona) |
| `por facturar` | en espera de grupo (Facturación carga la factura) · cancelada. Es «lista para curso» sin factura |
| `en espera de grupo` | inscrita · cancelada |
| `inscrita` | en espera de grupo (baja o cancelación del grupo) · aprobada · no acreditada · sin derecho a examen · cancelada |
| `aprobada` | acreditada: en ese momento o, si su institución de gobierno paga en parcialidades, cuando se confirma que liquidó (no se emite si la acreditación que renueva se canceló) |
| *cerrada por error* | regresa al paso en que estaba si la Dirección o la administración la reabren dentro de 10 días hábiles (R78) |

### Grupo

| Desde | Puede pasar a | Exige |
|---|---|---|
| `en integración` | confirmado · cancelado | Se arma con 5 personas o más y con su semana. Puede tener instructor «Por asignar». Mientras tenga lugares, no se abre otro combinado del mismo curso (R76) |
| `confirmado` | en curso · en integración (una baja lo deja bajo el mínimo) · cancelado | 5 o más inscritos, instructor (lo asigna Capacitación), sede, primer día con 7 días de anticipación, a lo más 2 grupos a la vez; de 9:00 a 15:00 |
| `en curso` | concluido · cancelado | Lo inicia el sistema el primer día del curso (R69) |
| `concluido` | — | Lo cierra el sistema al pasar el último día, con el resultado de todas las personas (R69) |
| `cancelado` | — | Motivo; las personas regresan a la espera |

### Acreditación (se calcula cada día; no se guarda)

| Situación | Cuándo |
|---|---|
| `por iniciar` | Renovada a tiempo, ya emitida: no opera hasta el día siguiente del vencimiento de la anterior (R41) |
| `vigente` | Desde su primer día y hasta 91 días antes del vencimiento |
| `por vencer` | Desde 90 días naturales antes del vencimiento; ya se puede renovar |
| `vencida renovable` | Hasta un año después del vencimiento; no opera |
| `vencida no renovable` | Pasado ese año: se tramita como nueva |
| `cancelada` | Desde el día de su cancelación, con motivo y fundamento (R63) |

### Reposición de la credencial (sólo una abierta por acreditación)

| Desde | Puede pasar a |
|---|---|
| `acta en revisión` | acta aceptada · con observaciones · cancelada |
| `(por deterioro)` | nace en acta aceptada, sin acta ni revisión |
| `con observaciones` | acta en revisión · cancelada |
| `acta aceptada` | repuesta (factura de la cuota cargada; por deterioro, la deteriorada recibida) · cancelada |
| `repuesta` | — (misma acreditación, número y vigencia) |

## Perfiles y permisos

| Perfil | Quién es | Qué hace |
|---|---|---|
| Persona solicitante | Cuenta propia con su CURP; mayor de edad para solicitar | Crea su cuenta, envía su solicitud, corrige observaciones, ve en «Mis trámites» su cita, pago, grupo, resultado y credencial, cancela su solicitud antes de su cotejo documental, presenta el examen con su código, pide la reposición y renueva. |
| Atención de trámites | Personal del Vivero (clave revision_cotejo) | Revisa y valida con cita, atiende el cotejo documental, reprograma la cita, arma los grupos, entrega la credencial, revisa actas de reposición, recibe la credencial deteriorada, corrige el nombre o la CURP y cancela solicitudes con causa. |
| Facturación | Una o dos personas, para la suplencia | Sólo carga la factura del pago (PDF y XML) desde su bandeja, después de la cita. Sin factura la persona no entra a la espera de grupo. |
| Coordinador(a) de capacitación | Instructores y Capacitación (clave capacitacion) | Asigna o cambia la persona instructora, confirma el grupo, ajusta con motivo su cupo y la hora de su examen, y mantiene el material de estudio. |
| Instructor(a) | Personal de la Secretaría (clave instructor) | Sólo sus grupos: asistencia día por día, pase de lista del examen y aplicación del examen. Si conoce un hecho que amerite cancelar, lo informa. |
| Directivo | Distinto de la administración del sistema | Consulta los trámites de una persona, los grupos, las acreditaciones y «Configuración»; no abre las listas donde se atiende un trámite ni «Catálogos». Cancela acreditaciones con motivo y fundamento, reabre un cierre por error, desbloquea una cuenta y cancela solicitudes. |
| Administración del sistema | Puede hacerlo todo | Todo lo anterior, y es la única que cambia la configuración de nivel A y B, los cupos, el calendario de días inhábiles y los catálogos. |
| Público | Sin cuenta | Verifica una acreditación con su número (Vigente, Por iniciar, Vencida o Cancelada). |

● lo hace · ◐ solo consulta o solo una parte · — no tiene acceso.

Esta tabla se comprueba sola: `npm run comprobar-documentos` compara cada celda con las llamadas del contrato, los parámetros de la
base y las pantallas que abre cada perfil. Una fila nueva se liga a sus llamadas en `docs/permisos.json`.

| Acción | Solicitante | Atención de trámites | Facturación | Coordinación de capacitación | Instructor(a) | Directivo | Administración | Público |
|---|---|---|---|---|---|---|---|---|
| Crear su cuenta, enviar y corregir su solicitud, seguirla en «Mis trámites» | ● | — | — | — | — | — | — | — |
| Presentar el examen (con su código, sin cuenta) | ● | — | — | — | — | — | — | — |
| Pedir o cancelar la reposición de su credencial y renovar | ● | — | — | — | — | — | — | — |
| Revisar solicitudes y validarlas con cita | — | ● | — | — | — | — | ● | — |
| Atender la cita de cotejo documental (identidad, originales y pago) | — | ● | — | — | — | — | ● | — |
| Cargar la factura del pago (PDF y XML) y quitar la que se cargó por error | — | — | ● | — | — | — | ● | — |
| Armar grupos, inscribir o dar de baja personas y cancelar un grupo | — | ● | — | ◐ | — | ◐ | ● | — |
| Cambiar la semana de un grupo por confirmar | — | ● | — | ● | — | ◐ | ● | — |
| Asignar instructor, confirmar el grupo y ajustar su cupo y la hora de su examen | — | ◐ | — | ● | — | ◐ | ● | — |
| Capturar asistencia, pasar lista y aplicar el examen (la persona instructora, sólo en sus grupos) | — | — | — | — | ● | — | ● | — |
| Emitir y entregar la credencial | — | ● | — | — | — | — | ● | — |
| Revisar el acta y entregar la credencial repuesta (recibir la deteriorada) | — | ● | — | — | — | — | ● | — |
| Cancelar una acreditación (motivo y fundamento) | — | — | — | — | — | ● | ● | — |
| Cancelar una solicitud (la persona, hasta su cotejo documental; el personal, con causa) | ◐ | ● | — | — | — | ● | ● | — |
| Reprogramar la cita de cotejo documental antes de su día (una vez) | — | ● | — | — | — | ● | ● | — |
| Reabrir un cierre (10 días hábiles), regresar un cotejo documental o deshacer una entrega, por error y con motivo; la calificación nadie la escribe: la recalcula el examen en línea | — | — | — | — | — | ● | ● | — |
| Desbloquear una cuenta bloqueada por identidad (motivo) | — | — | — | — | — | ● | ● | — |
| Corregir un dato que la persona registró mal (nombre, CURP, adscripción o estudios), el correo de quien ya no puede entrar a él (en persona, con su identificación oficial) y, en la cita, la factura a su nombre, con motivo | — | ● | — | — | — | — | ● | — |
| «Consulta de acreditaciones» (padrón y ficha) | — | ● | — | — | — | ● | ● | — |
| «Consulta de trámites» de una persona | — | ● | — | — | — | ● | ● | — |
| Subir, reemplazar y publicar el material de estudio (la persona lo consulta con su trámite en espera de curso o con grupo) | ◐ | — | — | ● | — | — | ● | — |
| Configuración de nivel A (operación) | — | — | — | ◐ | — | ◐ | ● | — |
| Configuración de nivel B (con fundamento de la Gaceta) y cupos de cada curso | — | — | — | ◐ | — | ◐ | ● | — |
| Cambiar el costo de un curso o la cuota de reposición (lo hará la administración, con motivo y publicación; falta su pantalla, P270) | — | — | — | — | — | — | — | — |
| Registrar o corregir la reducción anual de la cuota para el personal de la Secretaría (con su oficio) | — | — | — | ◐ | — | ◐ | ● | — |
| Calendario de días inhábiles | — | — | — | ◐ | — | ◐ | ● | — |
| Registrar un día de falla del sistema, que amplía plazos de corrección | — | — | — | ◐ | — | ◐ | ● | — |
| Catálogos de empresas y carreras: corregir, juntar y ocultar | — | — | — | — | — | — | ● | — |
| Configuración de nivel C (perfiles, bloqueo, edad mínima); la cambia una versión nueva del sistema | — | — | — | ◐ | — | ◐ | ◐ | — |
| Verificar una acreditación | ● | ● | ● | ● | ● | ● | ● | ● |
| Editar o borrar la bitácora | — | — | — | — | — | — | — | — |

## Niveles de la configuración

| Nivel | Qué es | Quién lo cambia | Ejemplos |
|---|---|---|---|
| **A.** Operación | Lo que los lineamientos dejan a la Secretaría dar a conocer en la plataforma | Administración, con motivo. Capacitación, sólo horarios y lugares del curso y del examen | Horario y lugar del curso y del examen, horario de citas y citas por horario, sede e informes, instrucciones de pago, cuándo se recoge la credencial, RFC emisor de las facturas, lugares extra al ajustar un cupo |
| **B.** Plazos y umbrales | Lo que fijan los lineamientos | Sólo administración, con motivo y el acuerdo de la Gaceta que lo funda | Plazos de revisión, corrección, cita y reapertura; 2 oportunidades de corrección; una reprogramación; ventana de renovación; años de poda y 30 días de tolerancia; cupos; preguntas y minutos del examen; quien firma la credencial |
| **C.** No se abre | Reglas de fondo y de seguridad | Nadie desde la plataforma: sólo una versión nueva del sistema | Edad mínima, bloqueo de la cuenta, los perfiles que cancelan, reabren, corrigen datos, asignan instructor o atienden en el Vivero; vigencia de un año y escala de calificación |

Un cambio aplica hacia adelante: cada grupo guarda al crearse su duración, asistencia mínima, calificación mínima y
cupos, y un examen ya generado conserva sus preguntas y minutos. Todo cambio queda en la bitácora con su motivo.

## Requisitos por curso

● obligatorio · ◐ según el caso · — no aplica. «Registro» lo comprueba el sistema en su padrón; no se carga archivo. La
reposición pide aparte el acta (por pérdida o robo; por deterioro, entregar la deteriorada) y la factura de su cuota (R64).

| Requisito | Poda nueva | Poda renovación | Dictaminador nueva | Dictaminador renovación |
|---|---|---|---|---|
| Fotografía de frente (al crear la cuenta; se confirma en el cotejo documental) | ● | ● | ● | ● |
| Mayoría de edad (la calcula el sistema con la CURP; no se carga archivo) | ● | ● | ● | ● |
| Identificación oficial (en las nuevas, la primera vez; después se reutiliza la aceptada en otra solicitud) | ◐ | ◐ | ◐ | ◐ |
| CURP como documento (basta la de la cuenta, P223) | — | — | — | — |
| Comprobante de domicilio (la primera vez; después, sólo si cambió de domicilio) | ◐ | ◐ | ◐ | ◐ |
| Constancia de situación fiscal (opcional: sólo si quiere factura con sus datos; también puede entregarla en la cita de cotejo documental) | ◐ | ◐ | ◐ | ◐ |
| Factura del pago (la carga Facturación después de la cita) | ● | ● | ● | ● |
| Poda a renovar · registro | — | ● | — | — |
| Poda vigente · registro | — | — | ● | ● |
| Poda durante al menos 2 años consecutivos · registro (la corta un hueco de más de 30 días) | — | — | ● | — |
| Dictaminador a renovar · registro | — | — | — | ● |
| Comprobante de estudios | — | — | ● | ◐ |
| Currículum vitae | — | — | ● | ◐ |
| Comprobantes de experiencia | — | — | ● | ◐ |
| Fotografía de la credencial (la toma la Secretaría al entregar) | ● | ● | ● | ● |
| Comprobante de recepción firmado (lo carga la Secretaría al entregar) | ● | ● | ● | ● |

## Reglas

«Origen»: decisión de la Secretaría, borrador de lineamientos, propuesta al construir o definición pendiente.

### Cuenta y solicitud

**R01.** Toda persona solicitante tiene cuenta propia, que crea ella misma en «Crea tu cuenta», por pasos: quién eres, cómo te avisamos, tu fotografía, tu contraseña y «Revisa y crea». La CURP es el identificador único: no puede haber dos cuentas con la misma CURP. El sistema comprueba que la CURP corresponda a su nombre y sus apellidos (si deja vacío el segundo, la CURP debe llevar X) y su dígito verificador. La fecha de nacimiento y el sexo se toman de la CURP, de sólo lectura. Un correo, una cuenta. La adscripción se responde en cada solicitud (R04). La CURP no se carga como documento: basta la de la cuenta (P223; Ley Nacional para Eliminar Trámites Burocráticos, art. 65). En «Mi perfil» la persona ve sus datos ligados a la CURP (sólo los corrige la Secretaría) y cambia correo, teléfono y, mientras no esté confirmada, su fotografía. La identidad se confirma con la identificación oficial en el cotejo documental.

*Origen: decisión. Vive en: Base · pantalla · servidor. Último cambio: 20/12/2026.*

**R50.** Al crear la cuenta (paso «Tu fotografía») la persona carga una fotografía de frente, obligatoria (JPG o PNG, hasta 5 MB; en el teléfono puede tomarla con la cámara frontal). Se guarda recodificada y sin los datos de ubicación de la imagen. Tiene que verse clara: el día del examen, quien lo aplica la usa para confirmar que es la persona y tomarle asistencia (decisión 2026-10-17, Liber); también sirve para reconocerla en el cotejo documental y el curso. También la carga quien activa una cuenta del registro de Kobo. Sin fotografía no se envía una solicitud. Mientras nadie la confirma, puede cambiarla; la anterior se borra a los 30 días de sustituida o en cuanto se confirma la nueva, lo que ocurra primero (decisión de Liber del 21/12/2026; bloque 181). Para qué sirve: en el cotejo documental el personal confirma contra la identificación oficial que es de quien se presentó, sin tomar otra; sin fotografía confirmada no concluye el cotejo; ya confirmada, la persona sólo la cambia mientras renueva y antes de su cotejo documental, y la nueva se vuelve a confirmar en la cita (P100, Liber, 21/12/2026), y el día del examen se usa para pasar lista. La de la credencial se toma al entregarla. La solicitud no se regresa con observaciones por la fotografía.

*Origen: decisión. Vive en: Base · pantalla · servidor. Último cambio: 21/12/2026.*

**R02.** Corregir un dato (decisiones D1-D3 de Liber, 20/12/2026): si la persona registró mal su nombre, sus apellidos o su CURP, no los cambia ella: lo pide en su cita de cotejo documental o por soporte, y los corrige Atención de trámites o la administración del sistema (parámetro perfiles_corrigen_datos, nivel C), con motivo de al menos 10 caracteres y dónde lo pidió. La base guarda el valor anterior y el nuevo, quién, cuándo y por qué (registro de correcciones y bitácora), y no pide un documento que la Secretaría ya tiene (LNETB, art. 78). Correo y teléfono los cambia la persona en «Mi perfil». Si ya no puede entrar a su correo y por eso no recupera su cuenta, va a la sede o a su cita con su identificación oficial: el mismo personal comprueba su identidad y registra ahí el correo nuevo (28/12/2026, P242); no se hace por teléfono ni por correo. Se avisa al correo anterior y al nuevo (C4), se cierran sus sesiones y ella crea otra contraseña con el código que llega al correo nuevo; el personal nunca ve ni pone la contraseña. Pantalla «Corregir un dato» (21/12/2026): el botón está en la ficha de la persona, en «Consulta de trámites», y en la cita, en «¿Es la persona?» (no cuenta como «No es la persona»); se elige el dato, se escribe el valor correcto, dónde lo pidió y el motivo, y «Así queda» muestra el antes y el después. Una CURP que ya tiene otra cuenta o que no es válida no se guarda. La ficha muestra «Datos corregidos» con cada cambio, y la persona recibe el correo C8 («Corregimos tu nombre/CURP en tu cuenta» o «… en tu solicitud»), que no repite la CURP. La factura a su nombre pedida en la cita (R66) pasa por el mismo registro. Ya enviada la solicitud y antes de que tenga grupo, también se corrigen para quién trabaja (adscripción) y los estudios y la experiencia (bloque 3, P216, Liber, 22/12/2026): si ya tiene grupo, primero se le da de baja del grupo; si la factura ampara a varias personas, la adscripción no se cambia sola; en dictaminador ya revisado, los estudios nuevos tienen que seguir cumpliendo el perfil. Mientras la solicitud tiene observaciones, los corrige la persona. La persona recibe el correo C8 con el folio de la solicitud. Factura ya emitida y credencial con error, en el 4 (P231). Lineamientos 0.15, art. 71 (P230). En «Mi perfil», «Datos de identidad» le dice a la persona qué hacer si un dato está mal: en su cita, decírselo a quien la atiende; antes, acudir a la sede en el horario de informes (P230, Liber, 21/12/2026).

*Origen: decisión. Vive en: Base. Último cambio: 28/12/2026.*

**R03.** Las personas del padrón de Kobo se cargan como cuentas «sin activar», sin contraseña. Se activan cuando la persona se registra con su CURP: además de la comprobación de R01, su nombre completo se compara con el del registro sin acentos y admite una letra distinta (decisión 2026-10-18, P14); si no coincide, acude a la Secretaría, cuyo horario de informes es de lunes a viernes, de 9:00 a 15:00 (decisión 2026-10-23); el teléfono y el correo de contacto siguen pendientes (P132). La identidad se confirma en el cotejo documental.

*Origen: decisión. Vive en: Pantalla · servidor.*

**R04.** Sólo personas físicas y mayores de edad (R61). El trámite es individual. La adscripción es de cada solicitud, no de la cuenta (decisión 2026-12-11): se responde en el primer paso, «Tu trabajo», que propone la de la solicitud anterior y dice de cuál viene; se cambia sólo mientras es borrador, es obligatoria para enviar y después la persona no la cambia, tampoco al corregir observaciones (14/12/2026); si está mal, la corrige el personal a petición suya (R02). Opciones en lista: independiente o el tipo (empresa, consultoría o particular; dependencia de la Ciudad; alcaldía; dependencia federal; institución educativa) con su nombre. Sirve para el bloque y el grupo propio de las instituciones de gobierno (R25) y para la estadística. Pendiente: comprobar en el cotejo documental la adscripción de gobierno (P215).

*Origen: decisión. Vive en: Base. Último cambio: 20/12/2026.*

**R61.** Todas las personas solicitantes deben ser mayores de edad, en las dos acreditaciones (decisión 2026-10-23, P138): 18 años cumplidos el día de la solicitud (parámetro edad_minima). El sistema los calcula con la fecha de nacimiento de la CURP; si aún no los cumple, la acreditación aparece deshabilitada con la fecha desde la que podrá solicitarla, y la base rechaza la solicitud. Crear la cuenta no lo exige.

*Origen: decisión. Vive en: Base · pantalla.*

**R05.** Para dictaminador, nueva o renovación, la persona debe tener la acreditación de poda vigente al iniciar la solicitud; no se vuelve a comprobar al enviarla ni al emitir (decisión 2026-10-14). Para la primera vez se pide además la poda durante al menos dos años consecutivos (R62). Una acreditación de poda cancelada no sirve de requisito (R63).

*Origen: decisión. Vive en: Base.*

**R62.** Dictaminador técnico por primera vez: se necesita la acreditación de poda y derribo durante al menos 2 años consecutivos (decisión 2026-10-23; parámetro anios_poda_dictaminador, nivel B). La continuidad se corta si pasan más de 30 días naturales entre una acreditación de poda y la siguiente (decisión 2026-12-13, art. 18 de los lineamientos; parámetro dias_tolerancia_continuidad, nivel B). Una cancelada corta la cuenta: se empieza otra vez con la acreditación siguiente o, si se canceló sólo la renovada que no había empezado, desde el día de la cancelación, porque la anterior sigue vigente (decisión 2026-12-27). Cada acreditación cuenta desde su primer día de vigencia, no desde su emisión: renovar a tiempo no abre un hueco ni suma dos veces los días (decisión 2026-12-26). Si no cumple, la pantalla dice desde qué fecha podrá solicitarla. La renovación de dictaminador sigue pidiendo sólo la poda vigente.

*Origen: decisión. Vive en: Base · pantalla. Último cambio: 20/12/2026.*

**R06.** Renovación: desde 90 días naturales antes del vencimiento y hasta un año después (decisión 2026-12-26; antes, 30; parámetro dias_antes_renovacion, nivel B). Pasado el año, se tramita como nueva. Igual para poda y para dictaminador. Sólo se renueva la acreditación más reciente. Una acreditación cancelada no se renueva (R63).

*Origen: decisión. Vive en: Base.*

**R07.** No se admite una solicitud nueva si la persona ya tiene una acreditación del mismo tipo vigente o todavía renovable: le corresponde renovar (Liber aceptó la recomendación el 2026-10-18). Una acreditación cancelada hoy no impide una solicitud nueva: si quien tuvo una cancelada puede volver a solicitarla y cuándo lo definen los lineamientos (P120). Una persona inicia hasta 5 solicitudes en un día; lo comprueba la base (Liber, 24/12/2026; parámetro solicitudes_por_dia).

*Origen: decisión. Vive en: Base. Último cambio: 24/12/2026.*

**R08.** Los requisitos de cada curso están en una tabla editable (ver «Requisitos por curso»). Agregar o quitar un documento no requiere programar.

*Origen: propuesta. Vive en: Base.*

**R09.** Una persona tiene a lo más una solicitud activa por tipo de acreditación. La base lo dice con su propio mensaje: «Ya tienes un trámite en curso de esta acreditación (folio …)» (decisión 2026-10-19).

*Origen: decisión. Vive en: Base.*

**R10.** Estudios en las dos acreditaciones: último nivel y, con licenciatura o posgrado, la carrera (sugiere las ya aceptadas; una que no está en el catálogo se escribe y la clasifica la Secretaría); con carrera técnica, cuál. La solicitud nueva propone los estudios de la anterior (13/12/2026). La situación de la licenciatura se pregunta sólo en dictaminador. En poda son dato estadístico. Dictaminador nueva: además, años de experiencia comprobable; la renovación no los vuelve a pedir. Licenciatura titulada en carrera afín, 2 años; carta de pasante, carrera técnica o disciplina afín, 5. Con carrera por clasificar o con un perfil que no cumple (preparatoria o menos, licenciatura en curso o trunca), menos años es un aviso, no un bloqueo: la solicitud se envía y la decide la revisión documental (ficha D3, 14/12/2026). Estudios y experiencia van en el paso «Tu perfil».

*Origen: decisión. Vive en: Base · revisión. Último cambio: 20/12/2026.*

**R11.** No se piden constancias de capacitación por separado (decisión 2026-10-15): basta con los comprobantes de experiencia, entre los que pueden ir. Comprobante de estudios y comprobantes de experiencia van cada uno en un solo PDF.

*Origen: decisión. Vive en: Revisión.*

**R12.** Documentos sólo en PDF, de hasta 5 MB cada uno; las fotografías, en imagen. Un PDF con contraseña o protección se rechaza al cargarlo y al enviar (decisión 2026-10-18). La CURP trae el enlace oficial para obtenerla (gob.mx/curp). Cada archivo se guarda como TIPO DE DOCUMENTO_NOMBRE COMPLETO (por ejemplo CURP_ANA EJEMPLO MUESTRA.pdf); el nombre original se conserva aparte. Una carga nueva sustituye a la anterior sin borrarla.

*Origen: decisión. Vive en: Base.*

**R66.** Constancia de situación fiscal: opcional (decisión 2026-12-11, tras la entrevista con facturación). En el paso de documentos la persona dice si quiere su factura con sus datos fiscales (carga su constancia, de ella y vigente) o a público en general (sin constancia, RFC genérico XAXX010101000). Es obligatorio responder para enviar y no cambia después del envío, salvo que la revisión observe la constancia o que, habiendo pedido público en general, la persona traiga su constancia a la cita de cotejo documental: el personal marca en «Pago» que ahora la quiere a su nombre y carga la constancia, que queda aceptada; sin ella el cotejo documental no termina (Liber, 20/12/2026). Sólo con la cita abierta y antes de que haya factura. Al cargarla, el sistema la lee en el navegador y avisa, sin bloquear, si el nombre no es el de la cuenta o si no es del mes en curso. Antigüedad aceptada: pendiente (P196).

*Origen: decisión. Vive en: Base · pantalla. Último cambio: 20/12/2026.*

**R57.** Al enviar, la base exige la mayoría de edad (R61), en dictaminador nueva los dos años con la poda (R62), los documentos obligatorios en línea (y la identificación y el domicilio si no hay unos aceptados antes), los estudios, la fotografía y la adscripción. La experiencia mínima la exige sólo con un perfil ya clasificado (2 o 5 años); con carrera por clasificar o perfil que no cumple, la pantalla avisa y la base no rechaza (ficha D3, 14/12/2026). Un perfil que podría no cumplir se envía: lo decide la revisión documental.

*Origen: decisión. Vive en: Base · pantalla · servidor. Último cambio: 20/12/2026.*

**R13.** Comprobante de domicilio: se pide en la solicitud y la revisión documental lo acepta u observa (decisión 2026-10-23). Se carga la primera vez; después, sólo si la persona cambió de domicilio (ficha D1, 14/12/2026): el que la Secretaría aceptó en otra solicitud suya se reutiliza aunque tenga más de tres meses. Vale en los cuatro cursos: poda nueva (ficha D2, 14/12/2026), dictaminador nueva (P224) y las renovaciones. Si no tiene uno aceptado (primera vez o viene de Kobo), lo carga, y la base lo comprueba al enviar. De luz, agua, telefonía o internet; el que se carga, con antigüedad no mayor a tres meses.

*Origen: decisión. Vive en: Base · pantalla. Último cambio: 20/12/2026.*

**R74.** Acuse de la solicitud (14/12/2026): al enviar, la pantalla dice «Recibimos tu solicitud de poda y derribo» (o de dictaminador técnico, y «de renovación de» cuando aplica) con el folio, la fecha y hora en 24 horas y la acreditación con su modalidad; avisa que el acuse y el resumen de lo enviado llegan a su correo y a qué dirección (correo S1); muestra los pasos que siguen, con el plazo de revisión de hasta 10 días hábiles (R17), y ofrece «Descargar el acuse», el mismo de «Documentos de esta solicitud». Llevar este acuse al resto de la plataforma está por decidir.

*Origen: decisión. Vive en: Pantalla · correo. Último cambio: 20/12/2026.*

### Revisión en línea

**R14.** La revisión es documento por documento y por pasos: en dictaminador, primero el perfil; después un paso por documento con «¿El documento está bien?» (aceptado o con observación, y la observación siempre dice qué corregir); al final, el resultado y, sólo si todo está bien, la fecha de la cita (de lunes a viernes, dentro de los 20 días hábiles siguientes). En una revisión de solicitud reenviada sólo hay paso para lo que la persona corrigió: lo aceptado antes cuenta como aceptado y no se vuelve a recorrer (14/12/2026). Queda registrado quién revisó. Para validar, todos los documentos deben estar aceptados.

*Origen: decisión. Vive en: Base · pantalla. Último cambio: 21/12/2026.*

**R15.** Con observaciones, la persona sólo ve y sólo vuelve a cargar los documentos observados; lo aceptado no aparece ni se vuelve a cargar, y su trabajo, sus estudios y la respuesta de la factura quedan como los envió, salvo que se observe el comprobante de estudios (se abren los estudios, R53) o la constancia (se abre la pregunta de la factura). La base lo exige (ficha «Sólo los documentos observados», 14/12/2026). La confirmación dice «Recibimos la corrección de tus documentos». Tiene como máximo 2 oportunidades para corregir (decisión 2026-10-25; parámetro oportunidades_correccion, nivel B) y ve cuántas le quedan. Si en la revisión de la segunda corrección siguen las observaciones, la solicitud se cierra con motivo y la persona puede iniciar otra de inmediato (todavía no ha pagado). El cotejo documental que regresa con observaciones no gasta una oportunidad (P206). El plazo se dice «Corrige a más tardar el …» y es de 20 días hábiles (R17).

*Origen: decisión. Vive en: Base · pantalla. Último cambio: 20/12/2026.*

**R52.** Bandeja de revisión del personal (lista, en usted): de la que más espera a la más reciente, en días hábiles: en ámbar desde 3 días hábiles antes de que venza el plazo de revisión (R17) y atrasada, en rojo, al pasarlo (P199, 29/12/2026); búsqueda por nombre, CURP, folio o expediente; filtros por acreditación, modalidad y revisión (primera, segunda o tercera). Señala carrera por clasificar, perfil que podría no cumplir y documentos corregidos. Al revisar, la caja «Qué revisar» de cada documento y un visor compacto (alejar, acercar, girar y la hoja en una cápsula; «Abrir en otra pestaña» junto al título). Quien revisa ve lo que el sistema leyó de la constancia, como aviso. Antes de enviar, «Así queda la revisión» dice lo decidido en cada documento y lo que se le dirá a la persona (14/12/2026). Los plazos están en R17.

*Origen: decisión. Vive en: Pantalla. Último cambio: 29/12/2026.*

**R53.** Dictaminador: si la carrera no está clasificada, quien revisa la clasifica (afín: 2 años; disciplina afín: 5; no afín: se rechaza). La clasificación queda en el catálogo de carreras y recalcula el perfil de las solicitudes abiertas con esa carrera (decisión 2026-10-18). Si el perfil declarado no cumple (hasta preparatoria, licenciatura en curso o trunca), decide con el comprobante de estudios: si lo confirma, se rechaza; si muestra otro grado, se observa el comprobante para que la persona corrija su grado. El rechazo lleva motivo obligatorio, que la persona lee en «Mis trámites», se confirma antes de registrarse y es final; la persona puede iniciar otra solicitud. Sólo se rechaza por perfil.

*Origen: decisión. Vive en: Base · pantalla.*

**R17.** Plazos, en días hábiles (decisión 2026-10-23): 10 para revisar, 20 para corregir observaciones y la cita dentro de los 20 siguientes a la validación (P205, 26/10; si la cita se reprograma, desde el día en que se da la nueva). Son parámetros de nivel B (dias_habiles_revision, dias_habiles_correccion, dias_habiles_cita): sólo administración los cambia, con el acuerdo de la Gaceta. Los días hábiles excluyen sábados, domingos y los del calendario de días inhábiles (R60). Si el sistema falla el último día para corregir, el plazo se amplía un día hábil por cada día de falla (decisión de Liber del 28/12/2026, P277): la administración registra en «Configuración» el día y el motivo; la ampliación se aplica sola a quienes vencían ese día, se ve en «Mis trámites» y se avisa por correo (S11). El plazo nuevo es el día hábil siguiente al del registro, para que la persona tenga un día completo desde que se le avisa. Se registra la falla de hoy o de un día hábil anterior, una vez por día, y no se cambia ni se borra. Un cambio posterior del calendario no acorta el plazo que ya se avisó; si el día nuevo se declara inhábil, pasa al hábil siguiente. Sólo se amplían las solicitudes que siguen con observaciones: cuando exista la tarea que cierra las vencidas, una falla registrada tarde no alcanzará a las ya cerradas (se define con P222). La base todavía no cierra sola una solicitud cuyo plazo de corrección venció, y la prórroga de ese plazo a una sola persona queda pendiente (P222).

*Origen: decisión. Vive en: Base (la ampliación por falla; el cierre, por aplicar) · pantalla · correo. Último cambio: 28/12/2026.*

**R18.** Avisos a la persona: en «Mis trámites» ve en todo momento su estado y qué sigue: observaciones, cita y datos de pago, grupo, asistencia y calificación, y cuándo y dónde recoger su credencial. Cada cierre de paso muestra en pantalla el correo que se le envía; los avisos por correo están en la lista de correos de la plataforma (43). El sistema no se lanza sin correo (decisión del 17/10/2026, P23). El SIA ya tiene servicio de correo; falta acordar que cubra los avisos del trámite. Lugar: Vivero Nezahualcóyotl, Canal de Chalco s/n, colonia Ciénega Grande, Alcaldía Xochimilco; con cita, curso o credencial por recoger, «Mis trámites» muestra la dirección junto a la cita; al pulsarla se abre en Google Maps. Faltan las referencias para llegar (P68) y qué pasa con quien no puede quedarse a recoger su credencial (P10).

*Origen: pendiente. Vive en: Pantalla · SIA. Último cambio: 28/12/2026.*

**R49.** Al validar y asignar la cita, el sistema da a la persona los datos para pagar: concepto, monto, referencia e instrucciones. Paga antes de la cita y presenta el comprobante en el cotejo documental. El monto es distinto para cada curso (poda nueva, poda renovación, dictaminador nueva, dictaminador renovación) y es configurable: lo actualiza sólo la administración, con motivo y sin programar, cuando la Gaceta Oficial publica uno nuevo, con la publicación y la fecha desde la que aplica; queda en la bitácora (decisión 2026-10-14). Quien ya tiene cita conserva el monto que se le indicó. Montos vigentes: pendientes (P16; hoy ficticios); lo que se paga sería una «cuota», no un «derecho» (P144). Referencia provisional (el folio sin guiones) hasta que Finanzas defina la referencia o línea de captura (P17). Se hace un solo pago por el monto total, con el IVA incluido, en ventanilla o por transferencia a la cuenta de la Secretaría que está en «Configuración»; no se aceptan cheques (P18, Liber, 21/12/2026). La persona guarda esos datos como imagen o los imprime desde «Mis trámites», para llevarlos a la ventanilla; no llevan su nombre ni su CURP (Liber, 22/12/2026).

*Origen: decisión. Vive en: Base · pantalla. Último cambio: 24/12/2026.*

**R81.** Reducción de la cuota para el personal de la Secretaría (decisión de Liber, 29/12/2026). Cambia cada año, con el oficio que la autoriza: la administración registra en «Configuración» el porcentaje, las fechas y el oficio, una por año y sin pasar a otro, la de este año o la del siguiente. Al validar la solicitud de quien declaró que trabaja en la Secretaría, quien revisa marca si ya tiene autorizada la reducción, y el sistema calcula lo que paga. Factura, datos de pago y cotejo documental usan ese monto. Sin una reducción vigente se cobra la cuota completa. Quien ya tiene cita conserva el monto que se le indicó, aunque la reducción se corrija o venza; si se corrige para quién trabaja y ya no es la Secretaría, pierde la reducción mientras no haya pagado. «Configuración» recuerda registrar la del año siguiente desde 30 días antes de que venza. La de 2026 es de 75 %, del 25/09 al 31/12/2026 (Gaceta Oficial No. 1954, del 25/09/2026).

*Origen: decisión. Vive en: Base · pantalla. Último cambio: 29/12/2026.*

**R16.** Se juntó con R14. Decía: Para validar, todos los documentos deben estar aceptados y debe asignarse la cita de cotejo documental. En la revisión por pasos, la fecha de la cita sólo se pide si todo está bien; la cita es de lunes a viernes, de 9:30 a 14:30 (R60).

### Cotejo documental y pago

**R19.** En la cita, la persona muestra los originales de los documentos que cargó; no lleva copias impresas: el expediente usa los PDF de la plataforma (decisión 2026-12-13, P224; cambia el art. 33, fracc. II, de los lineamientos). Si un original no coincide, no se da por válido: puede cargar el correcto ese mismo día y la cita queda en pausa y se retoma; si no, regresa con observaciones, sin gastar una oportunidad de corrección, y tras otra revisión recibe otra cita. Si la persona avisa antes, el personal reprograma la cita antes de su día, una vez por solicitud (parámetro reprogramaciones_cita, nivel B), con motivo, y no cuenta como inasistencia (decisión D2, 20/12/2026; lineamientos 0.15, art. 35; correo T5). Si no se presenta, una sola cita nueva; a la segunda inasistencia, se cierra (lineamientos, art. 35). Sin pago, otra cita con el mismo monto. La cita nueva se da dentro de 20 días hábiles desde el día en que se asigna. Si no es la persona, quien atiende escribe BLOQUEAR para confirmar: la solicitud se concluye (lineamientos, art. 36) y la cuenta se bloquea; la desbloquea la Dirección (R79). Cada cita queda registrada con lo que pasó en ella.

*Origen: decisión. Vive en: Base · pantalla. Último cambio: 20/12/2026.*

**R54.** «Cotejo documental», las citas del personal (en usted): agenda del día por hora con la situación de cada cita y búsqueda en todos los días. Las citas son de lunes a viernes, de 9:30 a 14:30, y en cada horario caben 2 citas (parámetros de nivel A; el cupo lo confirma el área, P69). La agenda va de un día al anterior o siguiente con citas, o a cualquier fecha con «Ir a una fecha» (14/12/2026). La cita se atiende por pasos: ¿es la persona? (contra la identificación oficial), un paso por cada original (¿es igual al que cargó?; si no, qué no es igual), pago (si pidió factura a público en general, la casilla «Ahora quiere su factura a su nombre» con la carga de su constancia, 20/12/2026) y resultado, que resume cada documento (14/12/2026). La cita no pide la factura: con el pago verificado termina y la solicitud queda «por facturar» hasta que Facturación la cargue (R20). «Revisar» y «Cita de cotejo documental» comparten un solo acomodo: desde 1280 px, pasos (con la fotografía, nombre, CURP y adscripción arriba), decisión y visor en tres columnas; el visor muestra el documento del paso, sin botón «Ver documento».

*Origen: decisión. Vive en: Pantalla · base. Último cambio: 20/12/2026.*

**R20.** La factura del pago la cargan el perfil «Facturación» (decisión D5, 2026-12-13) y la administración del sistema (15/12/2026), desde la bandeja de Facturación, después de la cita, una vez y sólo mientras la persona espera su factura. Carga el PDF y el XML (CFDI 4.0): el RFC (conserva la Ñ), el nombre, el folio fiscal, el total, la fecha y el método de pago no se capturan: los lee la base del XML. El folio fiscal no se repite entre solicitudes y reposiciones. El RFC emisor debe ser el del parámetro factura_rfc_emisor (vacío hasta que Finanzas lo confirme). Si el RFC de la factura no es el de la constancia, sólo se avisa. Una factura de gobierno puede amparar a varias personas de la misma institución. Si la factura está a nombre de otra persona, la pantalla lo avisa sin bloquear. Una factura cargada en la solicitud equivocada la quitan Facturación o la administración, con motivo y antes de que la persona tenga grupo; su folio fiscal queda libre (Liber, 23/12/2026). La persona no carga la factura.

*Origen: decisión. Vive en: Base. Último cambio: 23/12/2026.*

**R21.** Con la documentación cotejada y el pago verificado concluye el cotejo documental y la solicitud queda «por facturar» (es «lista para curso» sin factura, no un estado aparte). Cuando Facturación carga la factura, entra sola a la espera de grupo; sin factura no hay grupo ni inscripción (sin_factura_grupo). El expediente físico es de la persona: uno por CURP, EXP-AAAA-NNNN, que la base asigna al terminar su primer cotejo documental. Si una institución de gobierno debe saldo de sus parcialidades, la acreditación no se emite hasta liquidar (D8).

*Origen: decisión. Vive en: Base. Último cambio: 20/12/2026.*

**R79.** Suplantación (decisión D4 de Liber, 20/12/2026): si en el cotejo documental no es la persona, la solicitud se concluye con el motivo «No era la persona…» (lineamientos, art. 36) y la cuenta se bloquea (correo T3, que no dice qué se observó y le pide presentarse con su identificación oficial en la sede, en el horario de informes, para aclararlo). A la Dirección no se le manda aviso (P79, Liber, 21/12/2026). Sólo el directivo o la administración (perfiles_reabren) desbloquean la cuenta, en «Consulta de trámites», con motivo de al menos 10 caracteres; queda en la bitácora y sale el correo C7. Después puede iniciar una solicitud nueva.

*Origen: decisión. Vive en: Base · pantalla · correo. Último cambio: 21/12/2026.*

**R51.** Se juntó con R50. Decía: La fotografía de la cuenta sirve para identificar el perfil, comprobar en la cita que es la misma persona y, el día del examen, confirmar su identidad al pasar lista; la de la credencial se toma el día del examen (decisión 2026-10-17, Liber). En la cita, el personal confirma contra la identificación oficial que la fotografía de la cuenta es de quien se presentó; en la cita no se toma otra (decisión 2026-10-17, Liber). Sin fotografía confirmada no concluye el cotejo documental. Ya confirmada, la persona no la cambia; cómo se actualiza: pendiente (P100). Tiene que verse clara. La solicitud no se regresa con observaciones por la fotografía.

### Bandeja y grupos

**R22.** Cuatro cursos separados que nunca se mezclan en un grupo: poda nueva, poda renovación, dictaminador nueva y dictaminador renovación.

*Origen: decisión. Vive en: Base.*

**R23.** Cupo de 5 a 25 personas en los cuatro cursos, editable (nivel B). Cada grupo copia el cupo vigente al crearse y lo conserva. Un grupo sólo se arma completo: con 5 personas o más y con su semana (Liber, 22/12/2026); la base rechaza uno con menos (grupo_incompleto) o sin semana (grupo_sin_semana). Ninguno se confirma ni inicia con menos de 5 ni pasa de 25; el cupo de un grupo por confirmar sólo se ajusta como dice R73. Qué hacer con un curso que no junta 5 personas: pendiente (P240).

*Origen: decisión. Vive en: Base. Último cambio: 22/12/2026.*

**R25.** Grupo específico (sólo personas de una organización) o combinado, con cualquier mezcla: por ejemplo, 20 de CFE, 3 de una alcaldía y 1 independiente. Si una organización no llega a 5, sus personas van a un grupo combinado. Nadie pasa del cupo máximo, aunque dos personas inscriban al mismo tiempo (decisión 2026-10-17, Liber). En la espera, sólo las instituciones de gobierno local (dependencias de la Ciudad y alcaldías) y federal se agrupan en bloque; empresas, particulares e instituciones educativas van una por una en el orden general (decisión 2026-10-23). Una persona no va a dos cursos en las mismas fechas: no se inscribe ni se mueve la semana de un grupo si se enciman (persona_en_otro_curso; decisión 2026-12-30, Liber, P292).

*Origen: decisión. Vive en: Base · pantalla.*

**R56.** El curso empieza al menos 7 días naturales después de confirmar el grupo (parámetro dias_anticipacion_grupo, editable y en la bitácora; la lista y la ficha no ofrecen confirmar si ya no se cumple; número confirmado el 2026-10-23). A un grupo confirmado se agregan personas hasta el día anterior al inicio del curso, sin pasar de 25 (decisión 2026-10-17, Liber). El primer día es, a más tardar, un año después de hoy (decisión 2026-10-19).

*Origen: decisión. Vive en: Base. Último cambio: 22/12/2026.*

**R59.** Como máximo 2 grupos al mismo tiempo, de cualquier curso (decisión 2026-10-23, P149; parámetro grupos_simultaneos_maximo). En «Armar grupo», cada semana dice «Libre» con los lugares que le quedan (de 2) o «No disponible» y su motivo; la ficha del grupo y la base no aceptan un tercero en las mismas fechas.

*Origen: decisión. Vive en: Base · pantalla. Último cambio: 22/12/2026.*

**R26.** Sede única: el Vivero Nezahualcóyotl, Canal de Chalco s/n, colonia Ciénega Grande, Alcaldía Xochimilco. La cita de cotejo documental, el curso y el examen, en el Vivero (el examen, por decisión del 2026-12-27); la entrega, en su oficina. Lugar y horarios son parámetros de nivel A: curso_lugar, curso_hora_entrada y curso_hora_salida (9:00 a 15:00), examen_lugar y examen_hora (vacía: el examen es el último día del curso sin hora aparte). El lugar que se guarda vale también para los grupos que no han terminado, y se avisa por correo a quienes ya tienen grupo (2026-12-29). Al terminar o cancelarse, el grupo guarda el lugar y las horas que tuvo, y un cambio posterior ya no altera sus documentos. Los cambia administración o Capacitación; Capacitación puede además fijar con motivo la hora del examen de un grupo. Instructor, sede y primer día son obligatorios para confirmar.

*Origen: decisión. Vive en: Base · pantalla. Último cambio: 20/12/2026.*

**R27.** Prioridad desde los 15 días de espera: la Secretaría asigna grupo en un plazo de 15 días, siempre que se complete el cupo mínimo para abrirlo (decisión 2026-10-23, P143; parámetro dias_alerta_espera). En renovaciones, la espera ordena por fecha de vencimiento, primero las vencidas (decisión 2026-10-20).

*Origen: decisión. Vive en: Base · pantalla.*

**R28.** Indicador permanente de acreditaciones vencidas en espera de grupo: personas que no pueden trabajar mientras esperan. En «Grupos», cada curso de renovación dice cuántas vencidas esperan.

*Origen: propuesta. Vive en: Base · pantalla. Último cambio: 22/12/2026.*

**R29.** Cancelar un grupo y dar de baja a una persona exigen motivo; las personas regresan a la espera con su antigüedad original. Si las bajas dejan a un grupo por debajo del mínimo, queda «Por confirmar» y la ficha dice cuántas personas faltan y hasta cuándo; conserva su fecha e instructor como propuesta. Si ya no quedan 7 días, la ficha pide otra semana (P125 sigue abierto). La baja voluntaria antes del inicio todavía no existe (P142). La baja no se puede después del examen. Con el curso en marcha también se da de baja, con motivo, a quien ya no va a seguir, mientras no tenga resultado: conserva su antigüedad y toma el curso completo con otro grupo (Liber, 23/12/2026).

*Origen: propuesta. Vive en: Base · pantalla. Último cambio: 23/12/2026.*

**R58.** «Grupos» del personal (en usted), una sola entrada para todos los perfiles (Liber, 22/12/2026). La pantalla tiene dos partes: las personas que esperan, por curso, con lo que se puede hacer en cada uno (armar un grupo, agregarlas a uno abierto o cuántas faltan para 5), y los grupos, cada uno una vez, con quién sigue; lo que le toca a cada perfil va primero. Los concluidos y los cancelados van en «Grupos terminados», su propia página del menú, sólo de consulta, con búsqueda y cuántas personas aprobaron o por qué se canceló (Liber, 22/12/2026). «Armar grupo» es una sola pantalla: la semana, en un calendario por mes, y las personas, con todas las que caben ya marcadas (si no caben todas, las que más esperan); se arma con un botón. «Agregar personas» y «Cambiar la semana» son pantallas cortas; en la primera también van marcadas todas las que caben. Mientras el grupo está por confirmar, Capacitación y la administración también cambian la semana, con motivo, y ven quién puede dar el curso esas fechas (Liber, 22/12/2026); la fecha del examen no se mueve aparte: es el último día del curso. Confirmado, la semana ya no cambia. La ficha del grupo dice en qué va (Armado, Por confirmar, Confirmado, En curso, Concluido) con quién hace cada paso y qué pasa en él; abre con «Lo que sigue» y su botón, y debajo deja a la vista las demás acciones. Arman Atención de trámites y la administración; asignan instructor y confirman Capacitación y la administración (parámetro perfiles_asignan_instructor, nivel C). Desde «Mis trámites» o el recorrido, «Grupos» sólo ofrece el curso del trámite. El directivo ve los grupos sólo de lectura.

*Origen: decisión. Vive en: Pantalla · base. Último cambio: 22/12/2026.*

**R76.** Primero se completan los grupos abiertos (decisión de Liber del 17/12/2026): mientras un grupo combinado de un curso reciba personas (en integración, o confirmado sin empezar) y tenga lugares, no se abre otro combinado del mismo curso; las personas se agregan a ese grupo. Cada curso se cuenta aparte (poda nueva, poda renovación, dictaminador nueva, dictaminador renovación). Sí se abre, aunque haya lugares, el grupo propio de una institución de gobierno (R25; las empresas no tienen grupo propio). La base lo rechaza (combinado_con_lugares), también si dos personas arman a la vez; la pantalla, en ese curso, ofrece agregar las personas al grupo abierto en lugar de armar otro.

*Origen: decisión. Vive en: Base · pantalla. Último cambio: 22/12/2026.*

**R73.** Ajustes de un caso en la ficha del grupo (13/12/2026), con motivo y en la bitácora, por Capacitación o administración: el cupo, sólo mientras está por confirmar, entre el mínimo (o las inscritas) y el máximo del curso más 4 (parámetro cupo_ajuste_maximo, nivel A); y la hora del examen de ese grupo, hasta concluirlo y dentro del horario del curso. El curso y los demás grupos no cambian.

*Origen: decisión. Vive en: Base · pantalla. Último cambio: 22/12/2026.*

**R24.** Se juntó con R23. Decía: Ningún grupo se confirma ni inicia con menos de 5 personas, ni pasa de 25. Sin excepción.

**R30.** Se juntó con R29. Decía: Dar de baja a una persona de un grupo exige motivo y no se puede después del examen.

### Curso y examen

**R31.** Duración: 5 días la primera vez y 1 día la renovación, en poda y en dictaminador (decisión 2026-10-14), siempre en días hábiles consecutivos: el curso de 5 días va de lunes a viernes y empieza en lunes; el de un día, de lunes a viernes (decisión 2026-10-23). En el curso de primera vez, el quinto día es de repaso de conocimientos y examen final (decisión 2026-10-23).

*Origen: decisión. Vive en: Base · pantalla.*

**R32.** El instructor, personal de la Secretaría, captura la asistencia día por día en «Asistencia», a la que entra desde «Mis grupos»: la lista del día con la fotografía de cada persona, «¿Asistió?» Sí o No y «Todas asistieron» (decisiones 2026-10-18 y 2026-10-21). La registra sólo la persona instructora de ese grupo o la administración del sistema (decisión 2026-12-26). Nunca de un día que no ha ocurrido; se corrige mientras el curso siga, y quien ya tiene su calificación no cambia su asistencia. Al guardar un día, el botón principal lleva al siguiente («Seguir con el día N») y, al guardar el penúltimo, al pase de lista del último día en «Aplicación de examen» (decisión 2026-10-24). El último día se registra al pasar lista el día del examen (P94, decisión 2026-10-18): la base no acepta un examen sin ese pase de lista ni fuera del último día; en la renovación, de un solo día, la asistencia es el propio pase de lista. Avisa a quién no puede faltar más y a quién no le alcanza para el examen; la vista de conjunto, día por día, está en la ficha del grupo. Si otra persona ya guardó ese día algo distinto, no se encima: la pantalla dice quién, a qué hora y en qué no coincide, y quien captura deja la que está o guarda la suya (2026-12-30).

*Origen: decisión. Vive en: Base · pantalla. Último cambio: 26/12/2026.*

**R34.** Calificación mínima: 7.0 en poda y 8.0 en dictaminador. El resultado sale solo de la calificación del examen escrito: la evaluación técnica (práctica) del instructor se desarrollará después (decisión 2026-10-23, P83), y entonces se define cómo se combina con el escrito. Redondeo: un decimal, sin redondear hacia arriba (P88).

*Origen: decisión. Vive en: Base.*

**R35.** Asistencia mínima para presentar el examen, en días: 4 de 5 en los cursos nuevos (permite una falta) y 1 de 1 en la renovación. Sin la asistencia mínima, el sistema no permite el examen. Quien reprueba o se queda sin derecho a examen hace un trámite nuevo y repite todo el proceso, incluido el pago.

*Origen: decisión. Vive en: Base. Último cambio: 21/12/2026.*

**R36.** El examen en línea se presenta el último día del curso en las instalaciones del Vivero Nezahualcóyotl (decisión 2026-12-27, Liber), con Safe Exam Browser, y registra la calificación en esta base de forma automática. La calificación la registra el examen en línea o, a su nombre, la persona instructora de ese grupo o la administración; el origen lo anota la base (Liber, 24/12/2026). Safe Exam Browser todavía no está en el sistema: al revisar las computadoras hay que comprobar que se pueda instalar y preparar su configuración para que sólo abra el examen del sistema (P75). El espacio del Vivero y las computadoras útiles frente al cupo de 25 también están pendientes (P75, P77).

*Origen: decisión. Vive en: Base · API del examen. Último cambio: 24/12/2026.*

**R37.** El resultado es inapelable: nadie modifica a mano una calificación registrada. Sólo se recalcula si la clave de una pregunta estaba mal (R78).

*Origen: decisión. Vive en: Base.*

**R55.** Examen en línea (por ahora sólo la interfaz, con un examen de prueba de preguntas ficticias; el banco real lo da el área técnica): «Aplicación de examen» va en tres momentos, uno a la vez: Pasar lista, Examen y Resultados (Liber, 22/12/2026). La persona instructora pasa lista con la fotografía, que se amplía, y la identificación oficial; «Presente» genera su código y registra la asistencia de ese día. «Presente» y «No llegó» se deshacen mientras la persona no empiece su examen: el código se anula, la asistencia de ese día se borra y queda en la bitácora. Un examen suspendido sigue con un código nuevo, con sus respuestas y el tiempo que le quedaba (Liber, 23/12/2026). En Examen, primero sale quien pide atención. Se entra sólo con ese código de un solo uso, no con la cuenta. Un código se abre en una sola computadora a la vez. El orden de preguntas y opciones es distinto por persona; cada respuesta se guarda al elegirla. El tiempo lo lleva el servidor y se detiene mientras la computadora no tiene conexión, hasta 30 minutos por persona (parámetro tope_pausa_min, nivel B); quien aplica ve quién está sin conexión. Hay lectura en voz alta de preguntas y opciones. Preguntas y minutos por examen: parámetros de nivel B (10 y 60 de prueba). Calificación: aciertos entre preguntas por 10, con un decimal y sin redondear hacia arriba.

*Origen: decisión. Vive en: Base · API · pantalla. Último cambio: 23/12/2026.*

**R69.** El instructor es quien aplica el examen (decisión 2026-10-18) y sólo abre y opera sus propios grupos: uno ajeno dice «Este grupo lo da otra persona» (decisión 2026-10-19). Su menú tiene una sola entrada de trabajo, «Mis grupos» (Liber, 22/12/2026): los de hoy, los que les falta algo, los próximos y los terminados; desde cada grupo se pasa a su asistencia o a su examen. Los grupos empiezan y se cierran solos, sin que nadie lo marque (P124, Liber, 22/12/2026): «en curso» el primer día y «concluido» cuando ya pasó el último día y todas las personas tienen su resultado; quien no alcanza la asistencia mínima no detiene el cierre. Si falta alguno, dice «Terminó · faltan resultados». Qué resultado tiene quien cumple la asistencia y falta al examen lo define la Dirección: pendiente (P241).

*Origen: decisión. Vive en: Pantalla · base. Último cambio: 23/12/2026.*

**R70.** Material de estudio: tres documentos de la Secretaría que se suben al sistema, no enlaces: la NADF-001-RNAT-2015, el Manual técnico de poda (2023) y la Ley Ambiental de la Ciudad de México. No es público (decisión 2026-12-27; sustituye la página pública del 2026-10-18): lo ve en su cuenta quien tiene un trámite en espera de curso o con grupo, desde que termina su cotejo documental hasta que se registra su resultado, y sólo el de la acreditación de ese trámite. Se abre desde «Mis trámites». Los suben, reemplazan, publican u ocultan Capacitación y administración (decisión 2026-12-14; parámetro perfiles_material, nivel C; la base rechaza a otro perfil); sólo PDF, hasta 30 MB. El examen es a libro cerrado: el material se consulta antes, nunca durante. Pendiente: el temario por tema y quién mantiene el banco de práctica (P136); el manual tiene cuota por ejemplar y se queda publicado mientras se confirma con el área (P168).

*Origen: decisión. Vive en: Pantalla · base. Último cambio: 20/12/2026.*

**R33.** Se juntó con R35. Decía: Asistencia mínima para examen, en días: 4 de 5 en los cursos nuevos (permite una falta) y 1 de 1 en renovación.

**R67.** Se juntó con R36. Decía: El examen se presenta con Safe Exam Browser en las computadoras del salón de cómputo del PILARES (decisión 2026-10-23). Todavía no está en el sistema: en la visita técnica al salón hay que revisar que se pueda instalar y preparar su configuración para que sólo abra el examen del sistema (P75). El uso del salón en las fechas de examen y las computadoras útiles frente al cupo de 25 también están pendientes (P76, P77).

### Emisión y entrega

**R38.** La acreditación se emite sola en cuanto la persona aprueba, con la fecha del examen, aunque recoja su credencial otro día (decisión de Liber del 29/12/2026; arts. 11, 45 y 46 de los lineamientos; sustituye la del 14/10/2026). El folio se conserva como PD-AAAA-NNNN y DT-AAAA-NNNN. Las migradas conservan su número. No se emite la renovación de una acreditación que se canceló (R63), ni la de una persona cuya institución de gobierno debe saldo de sus parcialidades: la emite atención de trámites o la administración del sistema cuando Facturación confirma que liquidó, con la fecha de ese día (D8, 13/12/2026; confirmada el 29/12/2026). Es la única excepción.

*Origen: decisión. Vive en: Base. Último cambio: 29/12/2026.*

**R40.** Quien aprueba recoge su credencial el mismo día del examen, en la oficina del Vivero. La pantalla «Entregar la credencial» (P203), desde «Credenciales por entregar» en el menú: comprueba la identidad con la identificación oficial y toma la fotografía de la credencial (no es la de la cuenta); imprime la credencial y el comprobante de recepción, carga el comprobante firmado y registra la entrega. Sin la foto y el comprobante no se registra. La usan atención de trámites y la administración del sistema; el directivo ve la credencial en la ficha de la acreditación y la persona instructora no la ve (decisiones del 15/12 y del 22/12/2026). La credencial de prueba muestra el marcador «[nombre de la persona titular]» hasta que se confirme quién firma (parámetros de nivel B; NADF-001, num. 5.5). Una entrega registrada por error la deshacen el directivo o la administración, con motivo: la credencial vuelve a estar por entregar y se toman otra fotografía y otro comprobante (Liber, 23/12/2026). Pendiente: el equipo de foto e impresión en el Vivero y quien no puede quedarse (P10).

*Origen: decisión. Vive en: Base · administración. Último cambio: 29/12/2026.*

**R65.** La credencial no lleva huella digital ni año de antigüedad, y dice que puede ser cancelada conforme a los lineamientos (decisión 2026-10-23, P49). Se aparta del numeral 5.5 de la NADF-001-RNAT-2015; los lineamientos lo señalan para la Dirección Jurídica. El sistema no recaba huella ni calcula antigüedad. La credencial que imprime (R40) es de prueba: su diseño (fondo, encuadre y tamaño de la foto, datos impresos, firmas, fundamento, logotipos y la leyenda) sigue pendiente (P49).

*Origen: decisión. Vive en: Diseño · lineamientos.*

**R39.** Se juntó con R05. Decía: Al emitir la de dictaminador no se vuelve a comprobar la poda: se comprobó al iniciar la solicitud.

### Vigencia y renovación

**R41.** Vigencia de un año. En una nueva, desde la emisión, que es el día del examen (R38). En una renovación emitida antes de que venza la anterior o ese mismo día, desde el día siguiente a ese vencimiento, para no perder días; igual una nueva que se emite mientras otra del mismo tipo sigue vigente (se canceló sólo su renovación). Si la anterior ya venció el día de la emisión, desde la emisión: el tiempo que estuvo vencida no se recupera (decisión 2026-12-26; sustituye la del 2026-10-14). Las dos coexisten: hasta su último día vale la anterior y al siguiente la nueva, nunca las dos a la vez. El último día vigente es el anterior al aniversario (emitida el 25/10/2025, vigente hasta el 24/10/2026); la que empieza un 29 de febrero vence el 28 de febrero del año siguiente (decisión 2026-10-19).

*Origen: decisión. Vive en: Base · pantalla. Último cambio: 29/12/2026.*

**R42.** Nadie opera sin acreditación vigente. El estado se calcula con la fecha de cada día y con la cancelación, si la hubo (R63); nunca se guarda ni se actualiza a mano.

*Origen: decisión. Vive en: Base.*

**R43.** Si la poda de un dictaminador vence, su acreditación de dictaminador sigue vigente hasta su propia fecha (decisión 2026-10-14; P133). Para renovar la de dictaminador, la de poda debe estar vigente: si venció, se renueva antes o se tramita de nuevo. La diferencia con el numeral 5.4 de la NADF queda anotada para la Dirección Jurídica.

*Origen: decisión. Vive en: Base.*

**R44.** Verificación pública sin cuenta: número (con o sin guiones), nombre, tipo, fechas, cuántos días faltan para vencer y la situación: «Vigente hasta el …», «Vencida» en gris (decisión 2026-10-21), «Todavía no empieza: vigente desde el …» en una renovada a tiempo, con la indicación de verificar la anterior, o «Cancelada», con el día de su cancelación y sin el motivo (decisión 2026-10-23). Sin fotografía (decisión 2026-10-19): quien verifica la compara con la credencial física. Nunca CURP ni contacto, y nunca «en trámite».

*Origen: decisión. Vive en: Base · pantalla.*

**R46.** En una renovación se actualizan los documentos vencidos o que ya no estén vigentes y los de estudios o experiencia que la persona quiera actualizar; la identificación, sólo si cambió o ya no está vigente, y el comprobante de domicilio, sólo si cambió de domicilio (R13). Lo mismo en las solicitudes nuevas de poda (ficha D2, 14/12/2026) y de dictaminador (P224) cuando ya hay una aceptada. La CURP no se carga (P223). La constancia fiscal es opcional (R66) y la factura, siempre. En dictaminador, con la poda vigente (R43). Quien viene de Kobo sin archivos en el sistema, en su primera renovación carga todos los documentos.

*Origen: decisión. Vive en: Base. Último cambio: 20/12/2026.*

**R63.** Cancelación de una acreditación (P120): la cancelan el directivo y la administración del sistema (decisión del 15/12/2026; parámetro perfiles_cancelan_acreditacion = directivo,administracion, nivel C); la persona instructora no cancela: informa los hechos. Según el anteproyecto de lineamientos (0.13 en adelante), sólo los cargos directivos determinan la cancelación y quien administra la plataforma la registra. Desde la ficha en «Consulta de acreditaciones», con motivo (al menos 10 caracteres) y fundamento, en un diálogo de confirmación; la base guarda el día, quién, el motivo y el fundamento. Una cancelada deja de estar vigente desde ese día, no se renueva, no sirve de requisito y cancela su renovación y la reposición en trámite; también cancela su renovación ya emitida que todavía no empieza, con el mismo motivo y fundamento (si se cancela sólo la que no ha empezado, la anterior sigue vigente hasta su fecha, y así lo dicen «Mis trámites» y el correo); cancelar y renovar a la vez no deja viva la renovación (E2-03). «Verificar» la muestra «Cancelada». La versión de prueba genera la resolución de cancelación como modelo para la Dirección Jurídica. Pendiente con Jurídica: causas, audiencia, notificación y si puede volver a solicitar (P120).

*Origen: decisión. Vive en: Base · pantalla. Último cambio: 20/12/2026.*

**R64.** Reposición de la credencial (P140, art. 15): la persona con su acreditación vigente y su credencial entregada la pide desde «Mis trámites», por pérdida, robo o deterioro. Por pérdida o robo sube el acta (PDF o foto, hasta 5 MB) y el personal la revisa en «Reposiciones por atender»: la acepta o le pone observaciones. Por deterioro (rota, borrosa o ya no se lee; decisión del 21/12/2026) no hay acta ni revisión: la reposición nace con el acta aceptada y la cuota del día. Con el acta aceptada, la persona paga la cuota y el personal carga el XML de su factura (una sola exhibición que cubra la cuota) y marca la credencial repuesta: mismo número y vigencia. Por deterioro, el personal sólo entrega la nueva si marca «Recibí la credencial deteriorada»; la base lo exige (credencial_devuelta). El directivo sólo las consulta, en la ficha de la acreditación, y la persona instructora no las atiende, también en la base (E1-02 y reposicion_solo_consulta). La reposición se cancela hasta antes de la entrega: la persona en «Mis trámites» o el personal, con motivo; la acreditación sigue igual y se puede pedir otra (Liber, 23/12/2026). La cuota es configurable con su publicación y fecha de inicio. Pendientes: el monto vigente (Finanzas); qué se hace con la credencial deteriorada recibida y si el desgaste normal paga la cuota completa (P237).

*Origen: decisión. Vive en: Base · pantalla. Último cambio: 23/12/2026.*

**R45.** Se juntó con R41. Decía: La acreditación renovada cuenta su año desde su propia emisión, sin efecto retroactivo. Sustituida el 2026-12-26.

### En todo el trámite

**R47.** Cada cambio de estado queda en una bitácora con quién, cuándo y desde dónde. Nadie la edita ni la borra, tampoco la administración. Antes de usar datos reales, la bitácora se sella en cadena (decisión 2026-10-19, P169).

*Origen: propuesta. Vive en: Base.*

**R48.** Nada se borra salvo sesiones vencidas, requisitos de un curso, la fotografía anterior de la cuenta (R50) y el pase de lista del día del examen registrado por error, que queda en la bitácora (R55). Los documentos sustituidos se conservan.

*Origen: propuesta. Vive en: Base.*

**R60.** Días y horarios: se trabaja de lunes a viernes. Citas de cotejo documental de 9:30 a 14:30, cada 30 minutos, con cupo por horario (citas_por_horario, nivel A, 2 de prueba; decisión de Liber del 19/12/2026): al dar la cita, cada horario dice cuántos lugares le quedan, el lleno no se elige y la base lo rechaza (cita_horario_lleno). Curso de 9:00 a 15:00, informes de 9:00 a 15:00 (teléfono y correo de informes: parámetros de nivel A que no se muestran mientras digan «[pendiente P132]»). Calendario de días inhábiles (decisión 2026-12-13): se entrega vacío y sólo lo llena administración, con motivo y, si lo hay, fundamento; un día se desactiva, no se borra. Mientras esté vacío, sólo sábado y domingo son inhábiles. Los festivos oficiales no se cargan de antemano.

*Origen: decisión. Vive en: Base · pantalla. Último cambio: 20/12/2026.*

**R68.** Tareas por pasos (decisión 2026-10-24): «Crea tu cuenta», «Revisar una solicitud» y «Cita de cotejo documental» van una pregunta por pantalla, con «Paso N de M», botones con verbo y un resumen antes de confirmar, para personal y solicitantes de cualquier escolaridad. Las listas y agendas (bandeja de revisión, citas del día, padrón de acreditaciones, «Mis trámites») siguen como listas. «Armar grupo» es una sola pantalla (22/12/2026).

*Origen: decisión. Vive en: Pantalla. Último cambio: 22/12/2026.*

**R71.** Perfiles del personal (P27), con los nombres que se leen en pantalla (decisión del 15/12/2026): Atención de trámites, Facturación, Coordinador(a) de capacitación, Instructor(a), Directivo y Administración del sistema (claves revision_cotejo, facturacion, capacitacion, instructor, directivo y administracion). Lo que puede hacer cada uno está en la sección «Perfiles y permisos» de este documento. Las listas de perfiles son parámetros de nivel C. Al pasar al SIA, los perfiles los da el acceso del SIA. Arman, cambian y cancelan grupos, e inscriben y dan de baja, Atención de trámites y la administración; cancelan una solicitud, Atención de trámites, el directivo y la administración; cambia costos y la cuota de reposición sólo la administración. Iniciar y concluir un grupo, sólo el sistema (Liber, 24/12/2026). La solicitud la inicia, la llena y la envía sólo la propia persona: el personal no lo hace a su nombre (Liber, 29/12/2026).

*Origen: decisión. Vive en: Base · pantalla. Último cambio: 29/12/2026.*

**R72.** Configuración desde la plataforma (decisiones del 13/12/2026), pantalla «Configuración», en tres niveles: A, operación; B, plazos y umbrales, con el acuerdo de la Gaceta que los funda; C, no se abre. Qué incluye cada nivel y quién lo cambia está en la tabla «Niveles de la configuración» de este documento. Cada número tiene un mínimo y un máximo, que la pantalla dice y la base comprueba (Liber, 29/12/2026). La calificación mínima, la duración y la asistencia de cada curso, los requisitos y los catálogos los cambia sólo la administración, con motivo (Liber, 29/12/2026). Todo cambio aplica hacia adelante y queda en la bitácora con su motivo. Los valores van por apartado, cerrados al abrir la pantalla, con un buscador; cada uno explica en «Qué es» para qué sirve, sin claves internas (30/12/2026).

*Origen: decisión. Vive en: Base · pantalla. Último cambio: 29/12/2026.*

**R75.** Catálogos de empresas y carreras (decisión 2026-12-15), pantalla «Catálogos» del menú de administración: las empresas, consultorías y personas físicas y las carreras que escriben las personas se depuran ahí. Administración corrige el nombre, junta dos que son la misma u oculta una de la lista (y la vuelve a mostrar), siempre con motivo, que queda en la bitácora; ningún otro perfil abre esta pantalla. Las solicitudes ya enviadas no cambian: la juntada se oculta y su nombre lleva a la que queda, con la que se cuentan y clasifican sus solicitudes; el nombre anterior de una corregida también lleva a ella. Un nombre corregido no puede ser el de otra. La solicitud sugiere sólo las vigentes. Pendiente: el catálogo inicial de empresas desde las facturas históricas (P226).

*Origen: decisión. Vive en: Base · pantalla. Último cambio: 20/12/2026.*

**R77.** Cancelar la solicitud (decisión D1 de Liber, 20/12/2026): la persona la cancela en «Mis trámites» mientras no haya tenido su cotejo documental; el personal (Atención de trámites, directivo y administración) la cancela siempre, en «Consulta de trámites», con causa. Las dos piden motivo y escribir CANCELAR para confirmar, porque no se deshace. Se cierra su cita o sale de su grupo, si tenía, y puede iniciar otra solicitud de inmediato. Si ya pagó, la pantalla avisa que el pago no se traslada a otra solicitud; la devolución la define Finanzas (lineamientos 0.15, arts. 31 y 53; P232, P233). Queda en la bitácora; correo S9. «Concluida sin atender» no la marca nadie a mano: la pone la base al registrar la cita o la revisión, o el sistema (Liber, 24/12/2026).

*Origen: decisión. Vive en: Base · pantalla · correo. Último cambio: 24/12/2026.*

**R78.** Reabrir con motivo y corregir la calificación (decisión D3 de Liber, 20/12/2026; P07): si el personal cerró una solicitud por error (rechazada, cancelada, concluida sin atender o sin derecho a examen), el directivo o la administración (parámetro perfiles_reabren, nivel C) la reabren en «Consulta de trámites» dentro de 10 días hábiles del cierre (dias_habiles_reabrir, nivel B), con motivo y dónde se pidió. La solicitud regresa al paso en que estaba; la inasistencia anulada deja de contar y, si vuelve a la cita, se le da fecha nueva. Un cotejo documental concluido por error también se regresa, con motivo y cita nueva, mientras la persona no tenga grupo; conserva su antigüedad (Liber, 23/12/2026). La calificación no la escribe nadie del personal (decisión de Liber del 20/12/2026): si una pregunta del examen tenía mal la respuesta correcta, se corrige la clave y el examen en línea recalcula con las respuestas guardadas, con motivo y dentro de los mismos 10 días hábiles. Si con eso aprueba, se emite con la fecha de su examen. La calificación de una acreditación ya emitida no se recalcula, y como se emite al aprobar (R38), el recálculo sirve en la práctica a quien no aprobó (lineamientos, art. 42). Si falla el equipo durante el examen, se suspende y se da un código nuevo, sin perder respuestas ni tiempo. No se reabre si ya tiene otra solicitud activa del mismo curso. Todo pasa por el registro de «Corregir un dato» (R02); correo S10. Lineamientos 0.15, art. 31, párrafo cuarto (P236).

*Origen: decisión. Vive en: Base · pantalla · correo. Último cambio: 29/12/2026.*

**R80.** Sesión y mantenimiento (decisión de Liber del 27/12/2026): la sesión se cierra a la hora sin uso y a las 12 horas como máximo, con aviso dos minutos antes; lo escrito no se pierde. El examen en línea no lleva esta regla. La administración programa el mantenimiento en «Configuración» (parámetro mantenimiento_programado, nivel A) y las pantallas lo avisan desde una hora antes. Si el sistema falla el último día para corregir documentos, el plazo se amplía (R17).

*Origen: decisión. Vive en: Base · pantalla. Último cambio: 28/12/2026.*
