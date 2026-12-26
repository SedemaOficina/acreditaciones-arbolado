# Ficha del proyecto · Sistema de Acreditaciones de Poda y Dictaminación

Qué problema resuelve, para quién, cómo se sabrá que funcionó y qué falta para lanzarlo. Se llenó en retrospectiva el
26/12/2026, con el sistema en la versión de prueba 0.162, y se actualiza al cerrar cada etapa. Lo que está entre
corchetes no consta en ningún documento del proyecto y falta confirmarlo.

| Campo | Contenido |
|---|---|
| **Problema** | Según el borrador de lineamientos del área ([`insumos-lineamientos-borrador.txt`](insumos-lineamientos-borrador.txt)), el trámite para obtener o renovar la acreditación se hacía con Kobo ToolBox, correo electrónico y documentos impresos, sin plazos para la revisión ni la cita. La persona dependía del correo para saber cómo iba su trámite. [Falta que el área confirme que así se hacía]. Los lineamientos que ordena la Ley Ambiental de la Ciudad de México (art. 111 y Octavo Transitorio) siguen en anteproyecto |
| **Dueño del proceso** | [Nombre y puesto por confirmar]. Propuesta: la persona titular de la Dirección de Infraestructura Verde, que opera el trámite. Valida el proceso, aprueba los criterios y recibe el sistema |
| **Usuarios** | Personas solicitantes: unas 1,000 solicitudes al año (decisión del 14/10/2026). Personal: seis perfiles; [cuántas personas en cada uno]. Público que verifica acreditaciones: [sin estimar] |
| **Nivel** | A: lo usa la ciudadanía y guarda datos personales. Se le exige todo: ficha, proceso, criterios, auditoría, datos personales, entrega y medición |
| **Plataforma** | Sistema de Información Ambiental (SIA), esquema `apd`. Hoy, versión de prueba con datos ficticios y sin servidor |
| **Indicador de éxito** | Días naturales desde que la persona envía su solicitud hasta que recibe su credencial (I1) |
| **Línea base** | [Sin medir]. Cómo obtenerla, en «Línea base» |
| **Meta a los tres meses** | [Se fija con la línea base]. Mientras tanto, cumplir los plazos ya decididos (I2 a I4) |
| **Fuera de alcance** | Acreditación de supervisor (no la habrá), inscripción hecha por las organizaciones (el trámite es individual) y registro asistido por el personal |
| **Cambios normativos** | Un solo instrumento: los lineamientos, que emite la Secretaría. Lo que se aparta de la NADF-001-RNAT-2015 (numerales 5.4 y 5.5) está señalado en el anteproyecto para la Dirección Jurídica |
| **Estado** | Construcción. Etapas 0 a 2 hechas, salvo la carga del padrón de Kobo (P20, P22) y las revisiones en dispositivos reales (P33 a P36); sigue la etapa 3, el servidor |
| **Versión** | 0.162, de prueba. La primera instalación en el SIA será la 1 |

## Proceso

El trámite tiene siete etapas: cuenta y solicitud, revisión en línea, cotejo documental y pago, grupos, curso y examen,
emisión y entrega, y vigencia y renovación. Los pasos, plazos, estados, permisos y reglas vigentes están en
[`PROCESO-Y-REGLAS.md`](PROCESO-Y-REGLAS.md); aquí no se repiten.

Cinco puntos del proceso propuesto todavía pueden detener a una persona:

| # | Dónde | Qué pasa | Propuesta |
|---|---|---|---|
| 1 | Renovación | Se puede iniciar 30 días naturales antes del vencimiento (R06), pero los plazos completos suman 64: 14 de revisión, 28 para la cita, 15 para asignar grupo y 7 de anticipación al curso. Quien renueva el primer día posible puede pasar unos 34 días sin poder trabajar y, como la tolerancia entre dos acreditaciones de poda es de 30, perder la cuenta de sus dos años para pedir la de dictaminador (R62) | Abrir la renovación 90 días antes, la alternativa que ya prevé P121. Como la vigencia nueva cuenta desde su emisión (R41), habría que contarla desde el vencimiento anterior, para que nadie pierda días por renovar a tiempo |
| 2 | Factura | Sin factura no hay grupo (R21) y cargarla no tiene plazo propio | Fijar un plazo, con responsable y suplente, y avisar en la bandeja cuando se venza |
| 3 | Espera de grupo | Si no se juntan 5 personas, la espera no tiene fin (P240) | Un plazo máximo, después del cual la Secretaría decide con motivo |
| 4 | Corrección de documentos | El plazo de 20 días hábiles se avisa, pero al vencer nada cierra la solicitud (P222) | Cierre automático con aviso |
| 5 | Reposición de la credencial | La revisión del acta no tiene plazo (R64) | El mismo de la revisión documental: 10 días hábiles |

Los 64 días son el tope de los plazos, no una medición: no cuentan correcciones, el curso ni la espera por falta de
personas. Los plazos en días hábiles se pasaron a naturales sin días inhábiles intermedios.

## Indicadores

I1 es el principal. Los demás dicen en qué parte del trámite se gana o se pierde el tiempo. Se reportan por curso, con la
mediana y el número de casos: un curso de 5 días y uno de 1 no se promedian juntos.

| # | Indicador | Cómo se calcula (esquema `apd`) | Meta |
|---|---|---|---|
| I1 | Días del trámite completo | `acreditacion.entregada_en` − `solicitud.enviada_en` | [Con la línea base] |
| I2 | Solicitudes con primera revisión en plazo | Primera `revision.revisada_en` dentro de 10 días hábiles de `solicitud.enviada_en` | Todas (R17) |
| I3 | Citas en plazo | Primera `cita.programada_en` dentro de 20 días hábiles de la validación | Todas (R17) |
| I4 | Personas con grupo en 15 días | `inscripcion.inscrita_en` − `solicitud.lista_para_curso_en`; aparte, los casos sin cupo mínimo | Todas las que tengan cupo (R27) |
| I5 | Días sin poder trabajar al renovar | Emisión de la renovada − `vence_en` de la anterior, si es mayor que cero | [Con la línea base] |
| I6 | Solicitudes devueltas con observaciones | Solicitudes cuya primera `revision` tuvo observaciones, entre las revisadas | [Con la línea base] |
| I7 | Días para cargar la factura | `factura.registrada_en` − `solicitud.lista_para_curso_en` | [Falta fijar el plazo] |
| I8 | Horas de personal por trámite | No se puede calcular: la base guarda cuándo terminó una revisión, no cuándo empezó | [Falta registrarlo] |

- **I1 se parte en dos:** los días que el trámite está en manos de la Secretaría y los que está en manos de la persona
  (con observaciones). Los cambios de estado de la bitácora permiten separarlos.
- **I8** requiere guardar la hora en que se abre una revisión y una cita. Conviene agregarlo en la etapa 3, antes del
  primer dato real; después ya no se recupera.
- El porcentaje de personas aprobadas se consulta, pero no lleva meta: presionaría para aprobar.
- Ninguna pantalla muestra estos indicadores todavía; están previstos en las etapas 4 a 6.

## Línea base

Todavía no hay ninguna medición del trámite anterior. Se toma antes de lanzar y se hace así:

1. De los registros del último año, tomar 20 trámites terminados, 5 de cada curso, elegidos al azar. Si un curso tiene
   menos, todos.
2. Anotar de cada uno cinco fechas: envío, primera respuesta, cita, curso y entrega de la credencial. Lo que no conste se
   deja vacío, no se estima.
3. Si no consta la entrega, comparar sólo hasta el curso, tanto antes como después, y decirlo en el reporte.
4. Preguntar a quien opera el trámite cuántas horas le toma cada caso y marcar la respuesta como estimada.

| Indicador | Antes | Casos | Fecha de la medición | Al mes | A los tres meses |
|---|---|---|---|---|---|
| I1 Días del trámite completo | [ ] | [ ] | [ ] | [ ] | [ ] |
| I5 Días sin poder trabajar al renovar | [ ] | [ ] | [ ] | [ ] | [ ] |
| I6 Solicitudes devueltas con observaciones | [ ] | [ ] | [ ] | [ ] | [ ] |
| I8 Horas de personal por trámite (estimadas) | [ ] | [ ] | [ ] | [ ] | [ ] |
| Trámites al mes | [ ] | [ ] | [ ] | [ ] | [ ] |

La muestra se trabaja fuera de este repositorio, sin nombres ni CURP; aquí sólo entran los resultados.

## Qué falta para lanzar

Los criterios de aceptación, con su prueba y su estado, están en [`CRITERIOS.md`](CRITERIOS.md). Además de los
diez puntos que debe tener un sistema institucional, se incluyen el registro del trámite y el archivo:

| Punto | Estado |
|---|---|
| Ficha con dueño, indicador y línea base | Parcial: faltan el dueño y la medición |
| Proceso documentado y simplificado | Parcial: documentado; falta que lo valide el dueño |
| Criterios de aceptación aprobados | Parcial: escritos; falta aprobarlos |
| Auditoría sin hallazgos críticos abiertos | Parcial: se repite sobre el servidor, en la etapa 3 |
| Pruebas que se pueden repetir | Cumple: corren solas en GitHub con cada cambio |
| Datos personales | No cumple: aviso de privacidad, inventario y fotografías (P31, P32, P50) |
| Registro del trámite | Sin resolver: confirmar con la ADIP si debe inscribirse o actualizarse en su registro de trámites y servicios |
| Archivo y conservación | Sin resolver: a qué serie documental pertenece cada documento y cuánto tiempo se conserva; si se abre expediente físico está en P229 |
| Manual de operación | No cumple: se hace cuando las pantallas estén estables |
| Versión visible y bitácora de cambios | Cumple |
| Respaldo y recuperación | Parcial: probado en la base de prueba; falta en el servidor |
| Acta de entrega y responsable con nombre | No cumple: va al entregar |

## Historial

| Fecha | Versión | Qué cambió | Resultado del indicador |
|---|---|---|---|
| 26/12/2026 | 0.162 | Primera ficha, en retrospectiva | Sin línea base |
