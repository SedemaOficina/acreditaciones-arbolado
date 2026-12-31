# Criterios de aceptación · Sistema de Acreditaciones de Poda y Dictaminación

Lo que el sistema debe lograr para darse por terminado. Lo que no esté aquí es propuesta para la versión siguiente. Las
reglas (R) están en [`PROCESO-Y-REGLAS.md`](PROCESO-Y-REGLAS.md) y los pendientes (P), en [`PENDIENTES.md`](PENDIENTES.md).

**Estado:**

- **En prueba:** funciona en la versión de prueba (la del archivo `VERSION`), con datos ficticios, y una prueba automática lo comprueba. Pasa a
  «Cumple» cuando se repita en el SIA con el servidor.
- **Parcial:** una parte está en prueba; se dice qué falta.
- **Falta:** no está construido o depende de una decisión.

Ninguno está todavía en «Cumple», porque no hay servidor. Hoy: 14 en prueba, 10 parciales y 6 por hacer.

## Persona solicitante

| # | Dado… | Cuando… | Entonces… | Regla | Prueba | Estado |
|---|---|---|---|---|---|---|
| CA-01 | una persona sin cuenta | se registra con una CURP que no es suya, mal escrita o ya registrada | el sistema no crea la cuenta y dice por qué | R01 | Base: «No hay dos cuentas con la misma CURP» | En prueba |
| CA-02 | una persona que se registra | escribe su correo | confirma que es suyo con un código antes de usar la cuenta | P252 | — | Falta: servidor y correo (P23) |
| CA-03 | una persona con cuenta | envía su solicitud completa | recibe folio y acuse, y sabe en cuántos días le responden | R57, R74 | Base: «No se envía con documentos faltantes» | En prueba |
| CA-04 | una solicitud a medio llenar | se cierra o se recarga la página | puede seguir donde iba, con lo escrito y sus documentos | — | Sitio: «al recargar, la franja ofrece seguir donde iba» | En prueba |
| CA-05 | una solicitud con observaciones | la persona corrige | sólo vuelve a cargar lo observado, y ve hasta cuándo y cuántas oportunidades le quedan | R15 | Base: «Al corregir no se vuelve a cargar un documento aceptado» | Parcial: al vencer el plazo nada cierra la solicitud (P222) |
| CA-06 | una persona que renueva | sus documentos aceptados siguen vigentes | no los vuelve a cargar | R13, R46 | Base: «Primera renovación de quien viene de Kobo: sin todos los documentos no se envía», que sólo comprueba el caso contrario | Parcial: falta una prueba que envíe una renovación sin volver a cargar lo aceptado |
| CA-07 | una solicitud en cualquier etapa | la persona entra a «Mis trámites» | ve en qué va y qué sigue, sin preguntar | R18 | Sitio: «orden de "Mis trámites"», con todas las personas ficticias | En prueba |
| CA-08 | un cambio en su trámite | ocurre | le llega un correo con el enlace a su trámite y sin datos personales | R18 | — | Falta: servidor y autorización del SIA (P23) |
| CA-09 | una persona que olvidó su contraseña o ya no tiene su correo | quiere entrar | recupera su cuenta: con un código a su correo o, si ya no puede entrar a él, en persona y con su identificación oficial | R02 | Base: «El correo de quien ya no puede entrar a él»; sitio: `SOLO=corregir-correo` | Parcial: falta el servidor que manda el código (P23) |
| CA-10 | una persona con un teléfono común, un lector de pantalla o poca experiencia | hace el trámite completo | lo termina sin ayuda técnica | R68 | Accesibilidad automática en cada cambio | Parcial: falta probar con personas y equipos reales (P33 a P36) |

## Personal de la Secretaría

| # | Dado… | Cuando… | Entonces… | Regla | Prueba | Estado |
|---|---|---|---|---|---|---|
| CA-11 | una solicitud enviada | el personal la revisa | no puede validarla sin aceptar todos los documentos y dar la cita, dentro de 20 días hábiles | R14, R17 | Base: «Validar sin cita de cotejo se rechaza» | En prueba |
| CA-12 | una solicitud que pasó de 10 días hábiles sin revisar | el personal abre su bandeja | la ve marcada como atrasada | R17 | Sitio: «la bandeja cuenta días hábiles» | En prueba |
| CA-13 | la cita de cotejo documental | quien llega no es la persona, o un original no coincide | el cotejo no concluye y el sistema indica qué sigue | R19, R79 | Base: «No era la persona: no se atiende y la cuenta queda bloqueada» | En prueba |
| CA-14 | un pago verificado | Facturación carga el XML | los datos se leen solos, un folio fiscal no se repite y la persona pasa a la espera de grupo | R20 | Base: «Un folio fiscal no se repite en dos facturas» | Parcial: falta el RFC emisor y los montos vigentes (P16, P17, P19) |
| CA-15 | personas en espera | se arma un grupo | lleva de 5 a 25 personas y su semana, aunque dos personas del personal inscriban a la vez | R23, R25 | Base: «Un grupo no se confirma por debajo del mínimo (4 de 5)» y concurrencia | En prueba |
| CA-16 | un curso en marcha | alguien no cumple la asistencia mínima | no puede presentar el examen | R35 | Base: «Sin la asistencia mínima no hay examen» | En prueba |
| CA-17 | el día del examen | la persona lo presenta en el Vivero | la calificación sale sola y nadie la escribe a mano | R36, R37 | Base: «La administración tampoco escribe una calificación» | Parcial: faltan el banco de dictaminador y el espacio y las computadoras del examen (P74, P75 y P77) |
| CA-18 | un corte de internet o de luz durante el examen | vuelve la conexión | la persona sigue donde iba, sin perder respuestas; el reloj se detiene hasta 30 minutos | R36 | Examen: «sin señal, el reloj no avanza en el servidor» | En prueba |
| CA-19 | una persona aprobada | se le entrega su credencial | se registra con su foto y su comprobante firmado, el mismo día del examen | R40 | Base: «Con la foto pero sin comprobante de recepción firmado no se registra la entrega» | Parcial: faltan el diseño, la firma y el equipo (P10, P49) |
| CA-20 | un cierre, una factura, un cotejo o una entrega registrados por error | se corrigen | queda el motivo, quién lo hizo y el dato anterior | R02, R78 | Base: «Sin motivo no se reabre» | En prueba |
| CA-21 | el Vivero sin internet o sin luz | hay citas, curso o entrega ese día | el personal sigue atendiendo y no se pierde nada | P218 | Sitio: `SOLO=sin-internet` | Parcial: resisten el examen, la asistencia, el pase de lista y la cita de cotejo documental. Faltan la red y la energía de respaldo, el protocolo en papel y la entrega de la credencial |

## Vigencia, consulta y control

| # | Dado… | Cuando… | Entonces… | Regla | Prueba | Estado |
|---|---|---|---|---|---|---|
| CA-22 | una acreditación | cualquiera consulta su número, sin cuenta | ve si está vigente, vencida o cancelada, sin CURP ni datos de contacto | R44 | Base: «La verificación pública no expone CURP ni contacto» | En prueba |
| CA-23 | una acreditación | llega su vencimiento | deja de estar vigente sola y se puede renovar hasta un año después | R06, R42 | Base: «Al día siguiente del vencimiento ya no opera, pero se renueva» | En prueba |
| CA-24 | una causa de cancelación | el directivo cancela | exige motivo y fundamento, y ya no se renueva | R63 | Sitio: «cancelación de acreditaciones» | Parcial: causas, audiencia y notificación por definir (P120) |
| CA-25 | un perfil del personal | intenta algo que no le toca | la base lo rechaza, no sólo la pantalla | R71 | Base: «Quien revisa no reabre una solicitud» | Parcial: falta ligar los perfiles con las cuentas del SIA (P27) |
| CA-26 | cualquier cambio de estado | ocurre | queda quién y cuándo, y nadie lo edita ni lo borra | R47 | Base: «Ni la administración edita la bitácora» | Parcial: falta sellarla en cadena antes de usar datos reales (P169) |
| CA-27 | un respaldo | se restaura en otra base | tiene los mismos datos y la misma huella | — | Base: paso 7 de `probar-base` | En prueba |
| CA-28 | las acreditaciones del registro de Kobo | se cargan | conservan su número y su vigencia, y la persona activa su cuenta | R03 | — | Falta: archivo de muestra (P20, P22) |
| CA-29 | una persona que da sus datos | crea su cuenta o envía su solicitud | lee antes el aviso de privacidad aprobado | P31 | — | Falta: aprobación de la Unidad de Transparencia |
| CA-30 | la operación de un mes | la Secretaría la consulta | ve los indicadores de la [ficha](FICHA.md) sin pedir un reporte | — | — | Falta: previsto en las etapas 4 a 6 |

«Base» es `npm run probar-base`; «Sitio», `npm run probar-sitio`; «Examen», `npm run probar-examen`. Además, siempre
aplican los criterios de calidad del SIA y del Estándar de formularios.

## Aprobación

| Rol | Nombre y puesto | Fecha |
|---|---|---|
| Dueño del proceso | [Nombre], titular de la Dirección de Infraestructura Verde | |
| Quien construye | Liber Saltijeral | |
