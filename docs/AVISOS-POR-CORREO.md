# Avisos por correo a la persona solicitante

Catálogo de los momentos del trámite en que la plataforma debe escribirle a la persona (y a la Dirección). Depende de
que el SIA tenga un servicio de correo transaccional (P23), condición para lanzar el sistema. En la versión de prueba
cada aviso de esta lista se muestra en «Mis trámites».

Las claves son las de `sitio/app/correos.js`, el contrato (`docs/CONTRATO-API.md`) y la lista viva; `npm run comprobar-documentos`
revisa que sean las mismas. Hasta el 31/12/2026 este catálogo numeraba distinto: los textos anteriores llaman C1 a C2, C2 a C1, C3 a C3
y C4, C4 a C5, A0 a A2, A2 a A3, A3 a A4, «A3 bis» a A5, y A4 a A7 a los que hoy son A6 a A9.

Prioridad:
- **Indispensable**: sin el aviso la persona pierde una cita, un plazo o su trámite.
- **Recomendable**: da certeza o seguridad, pero el trámite no se pierde sin él.

## 1. Cuenta

| # | Momento | Contenido | Prioridad |
|---|---|---|---|
| C1 | Confirmar el correo de una cuenta nueva | Código de invitación del SIA, de 6 números y vigente 72 horas, para crear su contraseña; con eso queda confirmado que el correo es suyo (P252) | Indispensable |
| C2 | Restablecer la contraseña | Código de 6 números, vigente 15 minutos (Liber, 24/12/2026); no hay contraseña temporal del personal (P13, resuelto con P23) | Indispensable |
| C3 | Cambio de contraseña | Que su contraseña cambió, con qué hacer si no fue la persona | Recomendable |
| C4 | Cambio de correo | Aviso al correo anterior, con qué hacer si no fue la persona. Si el correo lo cambió el personal, porque ella ya no podía entrar al suyo, también se avisa al nuevo (P242, 28/12/2026). Cómo se confirma el que ella cambia en «Mi perfil» está sin decidir (P55) | Recomendable |
| C5 | Cuenta bloqueada por intentos fallidos | Hasta cuándo y cómo restablecer la contraseña | Recomendable |
| C6 | Bienvenida | Que su cuenta está lista y que sigue iniciar su solicitud en «Mis trámites» | Recomendable |
| C7 | Cuenta desbloqueada | Que su cuenta está activa otra vez y puede iniciar una solicitud | Indispensable |
| C8 | Dato corregido | Qué dato se corrigió, sin escribir el valor, y qué hacer si no lo pidió. También cuando la Secretaría corrige un error suyo: quitó una factura que no era la de la persona (se le avisará cuando se cargue la correcta) o deshizo la entrega de su credencial (sigue vigente y está por entregar) (23/12/2026) | Recomendable |

## 2. Solicitud y revisión en línea

| # | Momento | Contenido | Prioridad |
|---|---|---|---|
| S1 | Solicitud enviada | Acuse con folio, acreditación y fecha | Recomendable |
| S2 | Solicitud con observaciones | Qué corregir en cada documento y hasta cuándo (plazo, P02), y cuántas oportunidades le quedan para corregir: «Te quedan 2 oportunidades para corregir» o «Esta es tu última oportunidad para corregir: si en la revisión siguen las observaciones, tu solicitud se cierra» (parámetro `oportunidades_correccion`, ajustes del equipo del 25/10/2026) | Indispensable |
| S3 | Observaciones por vencer | Recordatorio antes de que venza el plazo para corregir | Recomendable |
| S4 | Solicitud cerrada por no corregir a tiempo | Que su solicitud se cerró porque no corrigió las observaciones dentro del plazo, y que puede iniciar una nueva | Indispensable |
| S5 | Documentos validados: cita de cotejo documental | Cita de cotejo documental (día, hora, lugar y cómo llegar), qué llevar y datos para pagar (concepto, monto, referencia) | Indispensable |
| S6 | Solicitud rechazada | Motivo, tal como lo escribió quien revisó | Indispensable |
| S7 | Solicitud cerrada: se agotaron las oportunidades de corrección (ajustes del equipo, 25/10/2026) | Que en la revisión de su última corrección siguieron las observaciones y su solicitud se cerró, con el motivo «Se agotaron las oportunidades de corrección» y lo que seguía observado; que puede iniciar una solicitud nueva de inmediato, con el enlace para iniciarla. Si nunca tuvo cita de cotejo documental, que no pagó nada; si la tuvo, a dónde acudir con su comprobante si ya pagó (29/12/2026; qué procede con ese pago, P233) | Indispensable |
| S8 | Corrección recibida | Folio, que se revisa sólo lo corregido y qué sigue | Recomendable |
| S9 | Solicitud cancelada | Folio y fecha, y que puede iniciar otra; si la canceló la Secretaría, que el motivo está en «Mis trámites» | Indispensable |
| S10 | Solicitud reabierta | Folio y, si se le dio, su cita nueva. También cuando se regresó su cotejo documental por un error del personal: cita nueva, conserva su lugar y no paga otra vez (23/12/2026) | Indispensable |
| S11 | Plazo para corregir ampliado por falla del sistema (Liber, 28/12/2026) | Que el sistema falló el día en que vencía su plazo, y hasta cuándo tiene ahora para corregir y volver a enviar su solicitud (R17) | Indispensable |

## 3. Cita de cotejo documental

| # | Momento | Contenido | Prioridad |
|---|---|---|---|
| T1 | Un día antes de la cita | Recordatorio con hora, lugar, documentos impresos, comprobante de pago e identificación | Recomendable |
| T2 | **Resultado de la cita** | Según lo que pasó: cotejo documental terminado, con el número de su expediente físico y que el siguiente paso es que la Secretaría le asigne un grupo del curso; cita en pausa, qué documento cargar hoy y dónde (la pausa termina ese mismo día); regresó con observaciones, qué corregir en línea y hasta cuándo, y que si no, se cierra (29/12/2026); sin pago o sin presentarse, su cita nueva; solicitud cerrada por segunda inasistencia | Indispensable |
| T3 | Cuenta bloqueada por identidad | Que la cuenta está bloqueada mientras la Secretaría aclara el caso, y que para aclararlo se presente con su identificación oficial en la sede, en el horario de informes (P79, Liber, 21/12/2026). No se le dice qué observó el personal | Indispensable |
| T4 | Documento correcto recibido | Que regrese ese mismo día con quien la atiende para terminar el cotejo documental | Recomendable |
| T5 | Cita reprogramada | Fecha de la cita anterior, día, hora y lugar de la nueva, y qué llevar | Indispensable |
| F1 | Factura disponible | Que su factura está en «Mis trámites» y que sigue la asignación de su grupo | Recomendable |

## 4. Grupo, curso y examen

| # | Momento | Contenido | Prioridad |
|---|---|---|---|
| G1 | Grupo asignado | Se envía al confirmar el grupo, al menos 7 días antes del curso, o al agregar a la persona a un grupo ya confirmado: fechas del curso, hora de entrada, sede y asistencia mínima, y que el material de estudio está en «Mis trámites» | Indispensable |
| G2 | Cambio o cancelación del grupo, o baja | Qué cambió y qué sigue: vuelve a esperar grupo y conserva su lugar por antigüedad. Si la baja es con el curso en marcha, que tomará el curso completo con otro grupo (repaso de la auditoría C8, 23/12/2026). Si cambia el lugar del curso o del examen en «Configuración», el lugar nuevo a quienes ya tienen grupo confirmado o en curso (29/12/2026) | Indispensable |
| G3 | Un día antes del curso | Recordatorio | Recomendable |
| G4 | Resultado del examen | Si aprobó, si no alcanzó la calificación mínima o si no tuvo derecho a examen por faltas, con su calificación y asistencia; si aprobó, que recoge su credencial ese mismo día en la oficina del Vivero Nezahualcóyotl o, si su institución paga en parcialidades, que su acreditación espera a que termine de pagar | Recomendable (se le dice el mismo día en la sede) |

## 5. Acreditación y vigencia

| # | Momento | Contenido | Prioridad |
|---|---|---|---|
| A1 | Acreditación entregada | Número, vigencia y enlace a la verificación pública | Recomendable |
| A2 | Se abre la renovación: 90 días antes del vencimiento | Que ya puede renovar, con el enlace para iniciar; que la nueva empieza cuando termina la actual y no pierde días (P121, decisión del 26/12/2026) | Indispensable |
| A3 | 30 días antes del vencimiento, si no ha iniciado su renovación | Recordatorio, con el enlace para iniciar la renovación | Indispensable |
| A4 | Por vencer: una semana antes | Recordatorio | Recomendable |
| A5 | El día que vence | Que desde hoy no puede ejercerla y que puede renovar hasta un año después, con el enlace para iniciar la renovación (P121) | Recomendable (propuesta) |
| A6 | Vencida, todavía renovable | Que puede renovar hasta un año después del vencimiento | Recomendable |
| A7 | Un mes antes de que termine el año para renovar | Que después tendrá que tramitar una nueva | Recomendable |
| A8 | Acreditación cancelada (P120, sesión del 23/10/2026) | Que la Secretaría canceló su acreditación, desde cuándo, el motivo y el fundamento, y que ya no puede trabajar con ella ni renovarla; si tenía una renovación o una reposición en trámite, que se cancelaron. Si se canceló sólo la renovada que no había empezado, que la anterior sigue vigente y hasta cuándo (26/12/2026). Cómo se notifica y la garantía de audiencia los fija la Dirección Jurídica (P120) | Indispensable |
| A9 | Reposición de la credencial (P140, sesión del 23/10/2026) | Según el paso: el acta tiene observaciones (qué corregir); el acta se aceptó (la cuota y dónde recoger la credencial); la credencial se repuso (el mismo número y la misma vigencia); se canceló la reposición (el motivo, que su acreditación sigue vigente y que puede pedir otra; 23/12/2026) | Indispensable (observaciones y acta aceptada); recomendable (repuesta) |

## 6. Al personal y a la Dirección

| # | Momento | A quién | Prioridad |
|---|---|---|---|
| D2 | Pausas que vencieron sin retomarse | Personal de cotejo, resumen diario (P80) | Recomendable |

## 7. Sin avisos por teléfono (decisión de Liber del 26/10/2026)

Se quitó el registro asistido y, con él, la sección 7 de los
avisos por teléfono (y el aviso S7 por teléfono). Toda persona tiene su cuenta y su correo y recibe estos avisos por
correo; el aviso S7 por correo se queda.

## Reglas para todos los correos

- Remitente institucional único y una plantilla con la identidad gráfica de la Secretaría.
- Sin datos sensibles en el cuerpo: folio, situación del trámite y fechas sí; CURP completa, documentos o fotografías, no. El detalle se
  consulta entrando a «Mis trámites».
- Reglas del SIA (24/12/2026): cada aviso es un texto corto con enlace, sin datos personales en el cuerpo y sin adjuntos. Los
  avisos que no son de cuentas los autoriza antes el SIA (P23). Revisados el 26/12/2026: tampoco llevan número de acreditación ni de
  expediente, calificación, motivos, observaciones, montos ni cuenta. Los textos de los que se ven en pantalla están en `sitio/app/correos.js`. Donde
  las tablas de arriba digan que un correo lleva ese detalle, manda esta regla: el detalle se ve en «Mis trámites».
- Cada correo enlaza a «Mis trámites»; nunca pide contraseñas ni datos.
- Cada envío queda registrado en el sistema: a quién, cuándo, qué aviso y si rebotó.
- Si un correo rebota, se marca en la cuenta para que el personal lo vea y pida uno nuevo.

## Lanzamiento

Decisión de Liber (2026-10-17): **el sistema no se lanza hasta que el SIA tenga servicio de correo transaccional** (P23).
No se construyen sustitutos (comprobante imprimible ni archivo de calendario). En la versión de prueba, cada aviso de esta
lista se ve en «Mis trámites».
