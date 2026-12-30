# Etapa 2 · Pantallas del personal de la Secretaría

Dice solo lo vigente. Cómo se llegó aquí está en `docs/DECISIONES.md` y en `docs/BITACORA-PROYECTO.md`; lo que falta, en
`docs/PENDIENTES.md`. La versión del sitio es la de `VERSION`; la del Estándar de formularios del SIA, la que dice `LEEME.md`.

Al personal se le habla de usted. Las pantallas se diseñan primero para computadora; la asistencia y el examen se cuidan también
en teléfono. El acceso es simulado mientras no haya cuentas del personal en el SIA (P27): el menú de pruebas entra con cada
perfil. Cada pantalla se aprueba primero como maqueta (`maquetas/`) o con capturas.

## 1. Perfiles y menú

La lista sale de `seccionesDelPerfil`, en `sitio/app/personal.js`. Todos tienen además «Ayuda», «Mi perfil» y «Cerrar sesión».

| Perfil | Clave | Qué ve en su menú |
|---|---|---|
| Atención de trámites | `revision_cotejo` | Revisión documental, Cotejo documental, Grupos, Grupos terminados, Credenciales por entregar, Reposiciones por atender, Consulta de acreditaciones, Consulta de trámites |
| Facturación | `facturacion` | Facturación |
| Coordinador(a) de capacitación | `capacitacion` | Grupos, Grupos terminados, Material de estudio, Configuración |
| Instructor(a) | `instructor` | Mis grupos |
| Directivo | `directivo` | Consulta de acreditaciones, Consulta de trámites, Grupos (solo lectura), Grupos terminados, Configuración |
| Administración del sistema | `administracion` | Lo de Atención de trámites, más Material de estudio, Facturación, Configuración y Catálogos |

Un perfil que abre una sección que no es suya ve «Su perfil no abre esta sección» y conserva su menú
(`PERFILES_DE_PANTALLA`, en `sitio/app/personal.js`; en el SIA, 403). Los demás casos en que algo sale mal están en
`docs/PAGINAS-DE-ERROR.md`.

Quién puede hacer cada cosa lo decide la base con parámetros (`perfiles_arman_grupos`, `perfiles_asignan_instructor`,
`perfiles_cancelan_acreditacion`, `perfiles_cancelan_solicitud`, `perfiles_corrigen_datos`, `perfiles_reabren`,
`perfiles_material`, `perfiles_grupos_solo_lectura`). Las reglas están en `docs/REGLAS.md`, sección «Permisos».

## 1 bis. Pantallas

| Pantalla | Página | Qué hace |
|---|---|---|
| Acceso para personal | `acceso-personal.html` | La página de entrada del estándar de acceso, con usuario y contraseña del SIA; abre el inicio de cada perfil. La contraseña olvidada se pide a soporte. Se llega desde el pie de la portada y al cerrar sesión. Si el SIA ya tiene su pantalla de entrada, el enlace lleva a ella y ésta se quita (P27) |
| Revisión documental | `revision.html` | Solicitudes enviadas, arriba la que más espera, en días hábiles: ámbar si el plazo está por vencer y rojo, atrasada, si ya pasó. Búsqueda y filtros por acreditación, nueva o renovación y revisión. Señala carrera por clasificar, perfil que podría no cumplir y documentos corregidos |
| Revisar una solicitud | `revisar.html?folio=` | Un paso por documento, con el documento al lado y «Qué revisar»; «Perfil», solo en dictaminador; «Resultado» y «Fecha de la cita». En una solicitud reenviada se revisa lo corregido |
| Cotejo documental | `citas.html` | Citas del día, con «Hoy», los siguientes cinco días hábiles e «Ir a una fecha». La búsqueda abarca todos los días |
| Atender una cita | `cotejo.html?folio=` | Pasos: «¿Es la persona?», un paso por documento original, «Pago» y «Resultado». Aquí también se puede pedir la factura a nombre de la persona, con su constancia. Si la pantalla se cierra a la mitad, al volver ofrece seguir donde iba |
| Facturación | `facturacion.html` | «Por facturar», primero las más antiguas, y «Facturadas» |
| Cargar la factura | `factura.html?folio=` | PDF y XML. Se leen los datos del XML y se bloquea lo que la base rechazaría. Al registrarla, la persona pasa a la espera de grupo. Una factura equivocada se puede quitar |
| Grupos | `grupos.html` | Dos tablas: «Personas que esperan grupo» y «Grupos ya armados», con quién sigue en cada uno. «Armar grupo» es una sola pantalla: semana y personas. A Capacitación le salen arriba los que le tocan |
| Un grupo | `grupo.html?folio=` | Los cinco pasos del grupo, «Lo que sigue», sus datos y sus personas. Según el perfil: agregar personas, cambiar la semana, ajustar el cupo, cambiar la hora del examen, asignar a la persona instructora, confirmar, dar de baja o cancelar |
| Grupos terminados | `grupos-terminados.html` | Concluidos y cancelados, con búsqueda, filtros y resultado |
| Mis grupos | `mis-grupos.html` | Entrada de la persona instructora: hoy, lo que falta completar, próximos y terminados |
| Asistencia | `asistencia.html?folio=` | La lista del día. Marca a quien ya no puede faltar o quedó sin derecho a examen. «Corregir otro día» abre los anteriores. Sin conexión, se guarda en el equipo y se envía al volver |
| Aplicación de examen | `aplicar.html?folio=` | Tres momentos: pasar lista, examen y resultados. Sin conexión, el pase de lista se guarda en el equipo; el código sale al volver |
| Credenciales por entregar | `credenciales.html` | Quienes aprobaron y aún no reciben su credencial, y quienes esperan a que su institución de gobierno termine de pagar |
| Entregar la credencial | `entregar.html?folio=` | Identidad y fotografía de la credencial; comprobante firmado y entrega. La que esperaba el pago de su institución se emite aquí |
| Reposiciones por atender | `reposiciones.html` | Actas por revisar, credenciales por entregar y actas con observaciones |
| Atender la reposición | `atender-reposicion.html?numero=` | «Acta» y «Pago y entrega». Por deterioro no hay acta: se recibe la credencial deteriorada |
| Consulta de acreditaciones | `acreditaciones.html` | Todo el padrón, con búsqueda y filtros por acreditación y situación |
| Una acreditación | `acreditacion.html?numero=` | Situación, titular, fechas y entrega. Cancelarla (directivo y administración) pide motivo y fundamento. Una entrega registrada por error se puede deshacer |
| Consulta de trámites | `ventanilla.html` | Busca a una persona y muestra lo que ella ve en «Mis trámites». Según el perfil: corregir un dato (también el correo de quien ya no puede entrar a él), reprogramar la cita, cancelar, reabrir o desbloquear la cuenta |
| Material de estudio | `material-personal.html` | Agregar, editar, reemplazar, publicar u ocultar documentos. Reemplazar no borra el anterior |
| Configuración | `configuracion.html` | Horarios, lugares, plazos, cupos, examen, días inhábiles, fallas del sistema y la reducción anual de la cuota para el personal de la Secretaría. Los valores van en apartados cerrados, con un buscador. El cambio se abre debajo de su valor. Cada perfil cambia solo lo que le toca |
| Catálogos | `catalogos.html` | Corregir, juntar u ocultar empresas y carreras |
| Ayuda | `ayuda.html` | Buscador, qué puede hacer su perfil y con qué pasos, qué hacer si algo se atora, a quién acudir y las palabras del sistema. El manual saldrá ahí cuando exista (P274) |
| Mi perfil | `perfil-personal.html` | Nombre, perfil, usuario y lo que puede hacer |

`capacitacion.html` ya no es una pantalla: lleva a «Grupos». Lo común está en `app/personal.js` y `app/escritorio.js`.

## 2. Reglas de la revisión

- **Dos oportunidades para corregir** (`oportunidades_correccion`). Si en la revisión de la segunda corrección siguen las
  observaciones, la solicitud se cierra como «concluida sin atender» y la persona puede iniciar otra de inmediato.
  Lo que regresa del cotejo documental no cuenta.
- **Carrera por clasificar** (dictaminador): principal o afín, disciplina afín, o no afín, que se rechaza. Cada una pide su
  experiencia mínima.
- **Perfil declarado que no cumple**: si el comprobante lo confirma, se rechaza; si muestra otro grado, se observa y la persona
  lo corrige.
- Cada documento se acepta o se observa, y observar pide decir qué corregir. Con todo aceptado, se valida y se da la cita, a más
  tardar en 20 días hábiles (`dias_habiles_cita`).
- La base vuelve a aplicar todo (`docs/REGLAS.md`).

## 2a. Reglas del cotejo documental

- **No se presenta**: cita nueva una sola vez; a la segunda inasistencia la solicitud se cierra.
- **No es la persona**: no se atiende. Hay que escribir BLOQUEAR; la solicitud se da por concluida y la cuenta queda bloqueada
  hasta que la Dirección lo aclare y la desbloquee.
- **Un documento no coincide**: si la persona consigue el correcto ese día, la cita queda en pausa, lo carga y se retoma solo ese
  documento. Si no, la solicitud regresa con observaciones. La pausa vence ese día (P80).
- **Sin comprobante de pago**: otra cita, con el mismo monto.
- **Todo en orden**: se confirma la fotografía, se abre el expediente si es su primer trámite y la solicitud pasa a facturación.
  Cuando se carga la factura, entra a la espera de grupo.
- **Cotejo documental concluido por error**: la Dirección o la administración lo regresan, con una cita nueva.
- **Cupo por horario**: `citas_por_horario`, con un valor de prueba (P69).

## 2b. Reglas del examen en línea

- El pase de lista del examen registra la asistencia del último día. «Presente» genera el código de la persona.
  «Presente» y «No llegó» se deshacen mientras su examen no empiece. Sin conexión se marca igual y el código sale al volver. A quien no tiene derecho a examen no se le pasa lista.
- La persona entra solo con su código, no con su cuenta. Un código perdido se repone: el anterior deja de servir y el examen
  sigue igual. Se abre en una sola computadora a la vez; el intento en otra se le avisa a quien aplica.
- El orden de preguntas y opciones es distinto por persona y fijo para ella. Cada respuesta se guarda al elegirla. El tiempo
  corre en el servidor; al agotarse se envía lo contestado, y una pregunta sin contestar cuenta como incorrecta.
- La calificación la pone el servidor, con un decimal y sin redondear hacia arriba (P88), y no se modifica.
- Suspender pide motivo. Un examen suspendido sigue con un código nuevo, con sus respuestas y su tiempo.
- El banco de este repositorio es ficticio. El real vive en los archivos privados del Proyecto (P74).
- En la etapa 3 hacen falta en la base: el banco de reactivos, sin exponer la clave; los códigos, con su orden y su tiempo; y las
  respuestas, con su hora. La API del módulo hace lo que hoy simula `app/examen-servidor.js` (P29).
- Sin conexión: si una respuesta o una marca no llega
  al servidor por falta de conexión, se queda en esa computadora (`localStorage`, `apd.examen.pendiente.<código>.<pregunta>`)
  y la persona sigue contestando con una línea tranquila que lo dice. Al volver la conexión (evento `online` y reintentos
  cada 2, 4, 8… hasta 30 segundos) se envía en el orden en que se eligió; lo que el servidor rechaza por sus reglas (se
  acabó el tiempo, examen suspendido o enviado) se descarta. Al volver a entrar con el mismo código en la misma
  computadora (recarga o corte de luz), primero se envía lo pendiente y luego sigue donde se quedó; con un código
  repuesto, lo pendiente del anterior se envía con el nuevo. En otra computadora manda el servidor. «Enviar mis
  respuestas» no se envía con respuestas pendientes: lo explica y reintenta. El tiempo lo lleva el servidor y se detiene
  durante un corte (siguiente punto). En la API, una llamada que no llega responde con motivo `conexion`; en la prueba se
  simula por pestaña (menú de pruebas, «Simular que se va el internet»).
- El reloj se detiene durante un corte: mientras el examen está en curso, la pantalla
  manda al servidor una señal de vida con su código cada 12 segundos. El servidor cuenta el tiempo solo mientras recibe
  señales: con más de 30 segundos sin señal deja de contar desde la última y reanuda al llegar la siguiente; al volver, la
  pantalla primero envía lo pendiente y después la señal. Sin conexión, el reloj de la pantalla se detiene y dice «el tiempo
  de tu examen está detenido»; el tiempo que muestra sale siempre de lo que responde el servidor (si a la pantalla se le
  acaba el tiempo pero el servidor lo tuvo detenido, el examen sigue). En «Aplicación de examen», cada persona sin conexión
  aparece como «Sin conexión desde las HH:MM», con el tiempo que lleva detenido, y el resumen del grupo las cuenta; al
  volver, «Estuvo sin conexión N veces; tiempo detenido: …». Cada pausa queda en la bitácora del examen (inicio, fin,
  duración y lo que detuvo). La pausa acumulada por persona tiene un tope de 30 minutos: al pasarlo, el tiempo vuelve a
  correr y quien aplica ve «Pasó el tope… Decida si espera o suspende el examen» (P214). Los tres valores son parámetros;
  en la prueba, `APD_EXAMEN_API.pruebas.parametros` los cambia y `pruebas.adelantar` adelanta el reloj del servidor. El
  contrato para el servidor del SIA está en `docs/EXAMEN-SEB.md`, sección 5.
- Lectura en voz alta: «Escuchar la pregunta» lee la pregunta y sus opciones con su
  letra; cada opción tiene su «Escuchar»; «Detener la lectura» la detiene y cambiar de pregunta también. Lee además las
  instrucciones de «Entra a tu examen» y de «Antes de empezar» y la pregunta «¿Eres tú?». Usa `speechSynthesis` con una
  voz `es-MX` o, si no hay, cualquier `es-*`, un poco más despacio (0.85). Sin síntesis de voz o sin voz en español no hay
  botones, y quien aplica ve «Esta computadora no puede leer en voz alta» en la fila de la persona.
- Safe Exam Browser y el contrato con el servidor: `docs/EXAMEN-SEB.md`.

## 2c. Reglas de grupos y asistencia

- Los cuatro cursos nunca se mezclan. Un grupo se arma con 5 personas o más, y con su semana; admite hasta 25. Capacitación
  puede ajustar el cupo de un grupo por confirmar (`cupo_ajuste_maximo`).
- El curso empieza al menos 7 días después de confirmarlo y hay como máximo 2 grupos al mismo tiempo, en días hábiles.
- El grupo propio es solo de instituciones de gobierno. Las demás personas van a grupos combinados, y se llena el que tenga
  lugar antes de abrir otro del mismo curso.
- Atención de trámites arma el grupo. Capacitación asigna a la persona instructora y lo confirma; también puede cambiar la
  semana, con motivo. La administración puede hacer ambas cosas.
- A un grupo confirmado se agregan personas hasta el día anterior al inicio. Dar de baja y cancelar piden motivo, y las personas
  regresan a la espera con su antigüedad. Si queda por debajo del mínimo, vuelve a «Por confirmar».
- El grupo empieza solo el primer día y se cierra solo cuando todas las personas tienen su resultado.
- La asistencia se captura solo en días que ya ocurrieron y se corrige mientras no haya examen.
- El nombre se calcula, por ejemplo «Poda nueva · del 7 al 11 de diciembre · Iztapalapa» (`APD.nombreGrupo`). El folio no cambia.
- La base lo vuelve a aplicar: `apd.grupo_cambio`, `apd.inscripcion_alta`, `apd.inscripcion_cambio` y `apd.asistencia_captura`.

## 2d. Avisos y confirmaciones

- El desenlace de cada acción usa el módulo `resultado` del estándar; los avisos, `FormKit.aviso`; las confirmaciones,
  `FormKit.confirma`. Lo que pide motivo usa su propio diálogo, con `FormKit.abreDialogo`.
- Lo que no se deshace pide escribir la palabra: CANCELAR para cancelar una solicitud y BLOQUEAR para «no es la persona».
- Las etiquetas de estado salen de `APD.estado` y `APD.estadoSolicitud`; «Qué sigue», de `APD.sigueEn`.
- El correo que manda cada acción se puede ver en pantalla. La lista está en `docs/AVISOS-POR-CORREO.md`.

## 2e. Dos pestañas, dos personas a la vez y doble clic: lo que la API de la etapa 3 debe garantizar

La versión de prueba ya se comporta así (`app/archivos-prueba.js` aplica las reglas de la base al mezclar; cada pantalla
vuelve a leer antes de guardar y comprueba después). La API tiene que dar lo mismo, porque la pantalla ya no supone nada:

- **Sesión.** Todo guardado a nombre de la persona lleva la persona que la página espera (`solicitante_id` con que se
  cargó). La API la compara con la de la cookie: sin sesión, 401; otra persona, 409 `sesion_cambio`; en los dos casos no
  guarda nada. Lo mismo el personal con su usuario del SIA (en la prueba no hay sesión del personal que cambie).
- **Versión de lo que se decide.** Cada decisión del personal lleva sobre qué la tomó y la API la rechaza con 409 si ya
  cambió, sin guardar nada:
  - revisión: la solicitud (`estado` y `estado_desde`, o una versión) y los documentos vigentes que se vieron (id de cada
    carga): si la persona reenvió o ya hay otra revisión, 409 `conflicto` («La solicitud cambió desde que la abrió»);
  - cotejo documental: la cita (`id` o `programada_en`), su resultado de partida (pendiente o en pausa) y, al retomar, `pausada_en`:
    409 `cita_cerrada` o `cita_transicion` (una cita en pausa no pasa a «no se presentó» ni a «no era la persona»);
  - grupos: el grupo y su estado; confirmar vuelve a revisar cupo mínimo, anticipación y datos (`apd.grupo_cambio`).
- **Transiciones.** Las de la base (`docs/REGLAS.md`): un reenvío solo desde `borrador` o `con_observaciones`
  (`transicion_invalida`); una carga solo en su turno (`carga_fuera_de_turno`).
- **Unicidad y números que asigna la base.** Una solicitud activa por persona y tipo (`solicitud_activa`; el 23505 del
  índice `solicitud_una_activa`, si dos altas llegan a la vez, se responde con el mismo mensaje); folio de solicitud y de
  grupo (`apd.siguiente_folio`) y número de expediente (`apd.asignar_expediente`, al terminar el cotejo documental): la API devuelve
  el asignado y la pantalla solo muestra ése, nunca uno calculado al abrir; folio fiscal único (`folio_fiscal_repetido`;
  en «Cargar la factura» y en la credencial repuesta, 400 (antes 422; manda `docs/CONTRATO-API.md`) con `errores: [{ campo: 'factura_xml', mensaje }]`, porque el
  folio se lee del XML de la factura), que el núcleo pinta junto al campo.
- **La respuesta es lo que quedó.** La API responde con el estado resultante y la pantalla dice eso, no lo que pidió:
  agregar a un grupo devuelve a quién inscribió y a quién no, con su razón (`solicitud_no_lista`, `cupo_maximo`,
  `otra_organizacion`, `grupo_cerrado`); confirmar devuelve el estado del grupo; el cotejo documental, el expediente asignado.
- **Doble clic e idempotencia.** Los formularios del estándar mandan `Idempotency-Key` (la misma mientras no se logre
  enviar); los botones propios que guardan también deben mandarla, y la API responde a un repetido con la primera
  respuesta. La pantalla, además, deshabilita el botón mientras guarda (`APD.ocupa`).
- **Forma del rechazo.** `{ codigo, mensaje, errores?: [{ campo, mensaje }] }`; la pantalla lo pinta en su aviso de envío
  con un enlace para volver a abrir lo que cambió (`APD.rechazo` y `APD.muestraRechazo` en la prueba).

## 2f. Escritorio

- Desde 1024 px, el menú va en una columna a la izquierda, con el estándar de barra lateral del SIA: abierta desde 1280 px,
  contraída de 1024 a 1279 y en las pantallas de trabajo (Revisar, Cotejo, Factura, Entregar, Reposición y las de un grupo).
  Lo que cada quien elige se recuerda. Contraída, se abre encima al pasar el ratón. Debajo de 1024 px, el menú va arriba.
- «Revisar una solicitud» y la cita de cotejo documental muestran el documento al lado con el módulo `visor` del estándar. En
  pantallas chicas se abre a pantalla completa.
- Lo fijo en pantalla nunca pasa del 25 % del alto. Los estilos están en `sitio/app/apd.css`, sección «Escritorio», y su
  diagnóstico en `docs/diseno-escritorio/`.

## 3. Formularios y servidor

- Los formularios que dependen de datos arrancan a mano (`data-formkit="manual"`) cuando la página ya calculó sus datos
  auxiliares. El servidor los calcula por su cuenta con `validaPayload(…, { auxiliares })`.
- Los bloques de documentos de `revisar.html`, `cotejo.html` y `corregir.html` los genera `herramientas/construir-sitio.mjs`
  desde el catálogo de requisitos. No se editan a mano.
- Cada formulario tiene su esquema en `db/esquemas-formularios/`, generado del HTML; `npm run probar-esquemas` los prueba.
- Elegir personas de la espera y capturar la asistencia son acciones sobre listas, no formularios: las revisa la base.
- Los textos del estándar se ven en usted con `app/mensajes-usted.js`.

## 4. Lo que falta

Todo está en `docs/PENDIENTES.md`. Lo que más pesa para estas pantallas:

- Cuentas y perfiles del personal en el SIA (P27) y la carga del padrón de Kobo (P20 y P22).
- Citas por horario y duración (P69) y cierre nocturno de pausas (P80).
- Banco de dictaminador técnico (P74), regla con la práctica (P83), redondeo (P88) y tiempo adicional (P89).
- Entrega el mismo día del examen (P10), cancelación (P120) y cuota y horario de la reposición (P140).
