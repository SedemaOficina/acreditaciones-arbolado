# Contrato entre las pantallas y el servidor (API de `apd`)

Generado por `herramientas/generar-contrato.mjs` (`npm run contrato`) desde `docs/contrato-api.json` y
`herramientas/plantillas/contrato/CONTRATO-API.md`: se edita ahí, no aquí. Versión 0.2 (aprobado), 31/12/2026.

**Qué es.** Lo que cada pantalla le pide al servidor y lo que el servidor le contesta. Es el bloque 1 de la mudanza al SIA:
define la conexión, no construye el servidor. Con esto, las pantallas y el servidor se pueden hacer por separado y embonar.

**Qué abarca.** 104 llamadas: 43 para leer y 61 para guardar. Cubre las pantallas del sitio, sus formularios y las acciones que hoy simula la versión de
prueba. La herramienta lo compara con la base, los formularios y las pantallas en cada prueba de GitHub: si alguno
cambia y el contrato no, la prueba falla y dice qué falta.

**Qué no trae.** Direcciones ni detalles del servidor del SIA. Los límites de la sección 2 son los que propone este sistema. Lo que depende del SIA está en la sección 9.

| Grupo | Llamadas |
|---|---|
| Sin cuenta | 3 |
| Cuenta y entrada de la persona | 6 |
| Trámite de la persona | 18 |
| Archivos | 6 |
| Personal: inicio, revisión y cita de cotejo | 8 |
| Personal: atención a una persona | 7 |
| Personal: grupos y curso | 15 |
| Examen en línea | 11 |
| Personal: credenciales, reposiciones y acreditaciones | 13 |
| Personal: facturación | 4 |
| Personal: material, configuración y catálogos | 13 |

## 1. Cómo se conectan las pantallas

1. **Una lectura por pantalla.** Hoy cada pantalla carga `datos/ficticios.json` completo y elige lo suyo en el navegador. Con
   el servidor, cada una pide un solo paquete con lo que muestra. El paquete conserva la forma de hoy (`{ tabla: [filas] }`,
   con los nombres de la base), para que las funciones que pintan no cambien.
2. **Dos modos en un solo lugar.** `APD.cargar('tramites', { … })` pide a la API o, en la versión de prueba de GitHub Pages,
   lee los datos ficticios. Las pantallas no saben cuál usan, y la versión de prueba sigue viva después de la mudanza.
3. **Una escritura por acción.** Cada botón que guarda tiene su llamada, en una sola transacción: se guarda todo o nada. La
   única excepción es agregar personas a un grupo, que inscribe a quien se puede y dice a quién no y por qué.
4. **La respuesta es lo que quedó,** no lo que se pidió. El folio, el número de expediente y el estado los asigna la base, y la
   pantalla muestra esos.
5. **Las reglas siguen en la base.** El servidor valida la forma, comprueba el permiso y declara quién hace el cambio;
   no repite las reglas de `db/apd/`.

Las rutas de este documento van después de la dirección de la API del proyecto, que define el SIA (sección 9).

## 2. Reglas de toda llamada

### Lo que manda la pantalla

- JSON con la forma del estándar: `{ datos, meta, vio?, archivos? }`. `datos` son los campos del formulario, `meta` lo pone el
  núcleo del estándar, `vio` es lo que la pantalla tenía a la vista al decidir, y `archivos` cita los ya subidos:
  `[{ campo, id }]`.
- Todo lo que guarda lleva la cabecera `Idempotency-Key`. El estándar ya la manda; los botones propios también deben mandarla.
- La clave vale solo para la sesión que la mandó y para esa llamada con ese contenido. La misma clave desde otra sesión es una
  llamada distinta y nunca recibe la respuesta de la primera; desde la misma sesión con otra llamada u otro contenido, 409
  `CLAVE_DISTINTA`. En las llamadas sin sesión, una repetida recibe solo la respuesta general, sin datos de nadie. Se guardan 24 horas.
- El servidor vuelve a validar `datos` con `db/esquemas-formularios/<formulario>.json` y el `validar.mjs` del estándar.
- Fechas `AAAA-MM-DD`; momentos con zona horaria; montos como texto con dos decimales, para no perder centavos.

### Sesión y permiso

- **Persona:** su sesión es la de `apd.sesion_solicitante`, en una cookie que la página no puede leer. **Personal:** su cuenta
  del SIA, con su perfil de este sistema. **Examen:** una sesión propia que solo sirve para ese examen.
- La pantalla manda en `vio.persona` a quién cree que atiende la sesión. Si la sesión ya es de otra cuenta, 409
  `SESION_CAMBIO` y no se guarda nada.
- El permiso se comprueba en dos lugares: el servidor responde solo las rutas del perfil y la base lo vuelve a comprobar.
- Lo que es de otra persona responde 404, igual que lo que no existe. El personal solo recibe los campos de su tarea: por
  ejemplo, el instructor no recibe correos ni teléfonos.
- Una llamada que guarda solo se acepta si viene de las páginas del propio sistema.

### Lo que hace el servidor en cada escritura

1. Abre una transacción y declara el contexto que piden las reglas: `apd.usuario`, `apd.usuario_tipo`, `apd.perfil`,
   `apd.solicitante_id` y, si la ruta lo dice, `apd.motivo`, `apd.fundamento` y `apd.pedida_en`.
2. Bloquea las filas que deciden y las compara con `vio`. Si cambiaron, 409 `CONFLICTO`, con el enlace para volver a abrirlas. Los
   candados se piden siempre en este orden: **solicitud, cita, grupo**. Si son varias solicitudes, por su id, de menor a mayor.
3. Guarda, encola los correos en la misma transacción y confirma. Si algo falla, tampoco sale ningún correo.
4. Contesta con lo que quedó. Una clave repetida recibe la primera respuesta, sin guardar otra vez.
5. Si PostgreSQL cancela la transacción porque se cruzó con otra (`40P01`), la repite completa una sola vez, desde el paso 1. Si
   vuelve a pasar, 409 `CONFLICTO`. Ningún otro error se reintenta.

### Límites

Cada llamada dice cuál le toca. Las cifras son la propuesta de este sistema y se confirman con el SIA (P294): si el SIA
pone un límite más corto, manda el suyo. Al llegar a uno, 429 `DEMASIADOS_INTENTOS` con `Retry-After`; la pantalla conserva lo
escrito y dice cuándo volver a intentar.

| Para | Por conexión | Por cuenta o código | Por sesión | Por qué |
|---|---|---|---|---|
| Verificar una acreditación | 30 por minuto | — | — | Una inspección en campo consulta varias seguidas; nadie necesita recorrer el padrón |
| Crear una cuenta | 10 por hora | 3 por hora con la misma CURP o el mismo correo | — | Desde la red del Vivero se registran varias personas; cada intento manda un correo |
| Escribir un código | 30 cada 15 minutos | 5 por código: al quinto error el código deja de servir y se pide otro | — | Un código de 6 números no admite más intentos |
| Pedir el código de contraseña olvidada | 10 por hora | 3 por hora | — | Cada petición manda un correo |
| Entrar | 100 cada 15 minutos | los de la base: `intentos_maximos` (5) y la pausa que le sigue | — | El de la cuenta ya existe en la base; el de la conexión deja entrar a un grupo completo de 25 personas desde la misma red |
| Guardar algo con la sesión de la persona | — | — | 30 por hora | Un trámite completo usa menos de diez. La base conserva además su tope de solicitudes por día (`solicitudes_por_dia`) |
| Subir un archivo | 30 por hora sin cuenta (la fotografía de «Crea tu cuenta») | — | 60 por hora la persona; 300 por hora el personal; en espera, 20 archivos o 100 MB sin usar por sesión, lo que ocurra primero | Una solicitud lleva hasta 12 archivos de 5 MB y alguno se cambia; cada cuenta nueva puede repetir su fotografía; el personal carga dos archivos por factura y los documentos de cada cita. Lo que nadie usa se borra a las 24 horas |
| Entrar al examen con el código | 100 cada 15 minutos | 5 por código cada 15 minutos | — | Un grupo de hasta 25 personas entra al mismo tiempo desde la misma red |
| Responder, dar señal y entregar el examen | — | — | 120 por minuto | Al volver la conexión se envían juntas las respuestas pendientes; perder una es peor que recibirla dos veces |

En el Vivero, muchas personas comparten la misma conexión: por eso los límites por conexión son amplios y los estrechos van por
cuenta o por código. La conexión es la que informa el servidor web, no la que escriba quien llama en una cabecera. Del personal solo
se cuentan los archivos que sube; sus demás llamadas, y las de solo lectura con sesión, no llevan límite propio.

### Cabeceras de la respuesta

- Todo lo que contesta la API lleva `Cache-Control: no-store`: nada con datos personales se queda guardado en un equipo compartido. La
  excepción es `GET /publico/tramite`, que no lleva datos de nadie.
- Un archivo recibido (documento, fotografía, acta, factura, material) sale con el tipo que se comprobó al recibirlo,
  `X-Content-Type-Options: nosniff` y `Content-Disposition` con un nombre que arma el servidor, no el que traía: `inline` para PDF, JPG y
  PNG; `attachment` para el XML.
- Las páginas y la API llevan las cabeceras de `servidor-web/apd-cabeceras.conf`. `servidor-web/apd.conf` es el fragmento completo
  para el servidor web, por integrar con el SIA (P295).

### Lo que llega tarde

En el Vivero, la asistencia y el pase de lista del examen se guardan en el equipo cuando no hay conexión y se envían al volver
(P218, `sitio/app/cola-envio.js`). Son las mismas llamadas de siempre, con estos cuidados:

- Cada registro lleva su propia `Idempotency-Key`, creada al presionar el botón: reenviarlo no lo duplica.
- `meta.capturado_en` dice la hora en que se marcó; el servidor anota aparte la hora en que llegó. Una hora futura se rechaza.
- El servidor vuelve a aplicar todas las reglas. Si ya hay un registro posterior de la misma persona y día, conserva ese y
  contesta 409 `CONFLICTO`. Lo que no se acepta vuelve con su motivo y la pantalla lo deja a la vista: nunca se descarta en
  silencio.
- Un «No llegó» que llega tarde no quita el «Presente» de quien ya empezó su examen. Si no ha empezado, su código deja de servir.

La sesión puede vencer durante el corte. En esas pantallas no se da por terminada sin conexión, porque no habría cómo volver a
entrar; al volver, se envía lo guardado y se pregunta. Un 401 deja lo pendiente en el equipo hasta que la misma cuenta entre.

El resultado de una cita de cotejo no se envía solo: lo marcado se conserva y quien atiende lo registra con conexión.

### Archivos

1. Al elegirlo, la pantalla sube el archivo con `PUT /archivos/:id`. Queda en espera, ligado a la sesión.
2. Al enviar el formulario se mandan solo los ids. El servidor los registra en la misma transacción y comprueba que sean de esa
   persona.
3. Lo que ningún formulario usó se borra a las 24 horas.

Una solicitud puede llevar 12 archivos de 5 MB. En una sola petición serían 60 MB y un corte obligaría a empezar de nuevo;
así, cada archivo va por su cuenta y solo se repite el que falló. Se descartó guardar un borrador en la base para colgarle los
archivos: gastaría un folio y contaría para el máximo de solicitudes por día aunque nunca se envíe. El borrador sigue en el
navegador de la persona, como hoy.

### Errores

Todo rechazo tiene la misma forma, la que el estándar ya sabe pintar:

```json
{ "codigo": "CITA_HORARIO_LLENO", "mensaje": "Ese horario ya se llenó: …",
  "errores": [{ "campo": "cita_hora", "mensaje": "…" }], "enlace": { "href": "…", "texto": "…" } }
```

- `errores` va si es de un campo; `enlace`, si hay a dónde ir. El código va en mayúsculas: `cita_horario_lleno` de la base sale
  como `CITA_HORARIO_LLENO`.
- El mensaje de una regla de la base se entrega tal cual, porque está escrito para la persona. Cualquier otro mensaje de
  PostgreSQL nunca sale.
- Este contrato usa 400 para los datos por corregir. Sustituye al 422 que pedía `docs/ETAPA-2-PANTALLAS.md`, sección 2e; lo
  demás de esa sección sigue igual.
- La pantalla nunca dice que se guardó sin un 2xx. Sin respuesta, conserva lo escrito y reintenta con la misma clave.

### Correos

La respuesta trae `avisos: [{ clave, caso, a }]`, con la dirección a medias (`fu***@ejemplo.local`): con eso la pantalla dice a dónde se
mandó. Por eso las listas del personal ya no llevan correos. Las claves y los casos son los de
`sitio/app/correos.js` (`T2.pausa` es la clave `T2`, caso `pausa`), y las mismas de `docs/AVISOS-POR-CORREO.md`. Son estos:

`C1` Confirmar el correo (alta de la cuenta o activación del registro anterior) · `C2` Restablecer la contraseña · `C3` Cambio de contraseña · `C4` Cambio de correo · `C5` Entrada bloqueada por intentos fallidos · `C6` Bienvenida · `C7` Cuenta desbloqueada · `C8` Dato corregido · `S1` Solicitud enviada · `S2` Solicitud con observaciones · `S3` Observaciones por vencer · `S4` Solicitud cerrada por no corregir a tiempo · `S5` Documentos validados: cita de cotejo documental · `S6` Solicitud rechazada · `S7` Solicitud cerrada: se agotaron las oportunidades de corrección · `S8` Corrección recibida · `S9` Solicitud cancelada · `S10` Solicitud reabierta · `S11` Plazo para corregir ampliado por falla del sistema · `T1` Un día antes de la cita · `T2` Resultado de la cita · `T3` Cuenta bloqueada por identidad · `T4` Documento correcto recibido · `T5` Cita reprogramada · `F1` Factura disponible · `G1` Grupo asignado · `G2` Cambio o cancelación del grupo, o baja · `G3` Un día antes del curso · `G4` Resultado del examen · `A1` Acreditación entregada · `A2` Se abre la renovación, 90 días antes del vencimiento · `A3` Falta un mes para el vencimiento, 30 días antes · `A4` Una semana antes del vencimiento · `A5` El día que vence · `A6` Vencida, todavía renovable · `A7` Un mes antes de que termine el año para renovar · `A8` Acreditación cancelada · `A9` Reposición de la credencial · `D2` Pausas de cotejo documental vencidas sin retomarse.

Por decidir, sin llamada: `F2` Credencial retenida por saldo de la institución (depende de los pagos en parcialidades (P219)) · `D3` Correos que rebotaron (propuesto) · `D4` Pendientes del día (propuesto, opcional) · `D5` Solicitudes por facturar (propuesto).

## 3. Lo que cambia en las pantallas

| Hoy | Con el servidor |
|---|---|
| `APD.cargar()` baja todo | `APD.cargar('<pantalla>', { … })` baja su paquete |
| El menú del personal lee once tablas para sus números | `GET /personal/menu` da los números |
| «Crea tu cuenta» pide la contraseña | La contraseña se crea después de escribir el código (P252; requiere maqueta) |
| «Crea tu cuenta» y «Entra a tu cuenta» usan mensajes de prueba | Usan los de la sección 4, iguales en todos los casos; el detalle va por correo |
| El archivo viaja con el formulario | El archivo sube al elegirlo |
| «Buscar a una persona» filtra en el navegador | Busca en el servidor, y sin texto no muestra a nadie |
| El personal ve la dirección de correo en las listas | Ve la dirección a medias, después de mandarlo |
| Catálogos cuenta los usos leyendo las solicitudes | Recibe solo la cuenta |

## 4. Llamadas

«Bloque» es el de la mudanza en que se construye (sección 8). «Devuelve» y «Responde» citan los conjuntos de campos de la
sección 5.

### Sin cuenta

Lo puede leer cualquiera. No lleva sesión y no devuelve datos de una persona, salvo los de la verificación pública.

#### `GET /publico/tramite`

Requisitos, cuotas y duración de los cuatro cursos. Bloque 2.

- **Quién:** Sin cuenta
- **Pantallas:** `pasos-y-requisitos`, `ayuda-tramite`, `ayuda`
- **Devuelve:** `curso.reglas`, `requisito.publico`, `requisito.curso`, `cuota.vigente`, `parametro.publico`

#### `GET /publico/acreditaciones/:numero`

Si una acreditación está vigente. Bloque 2.

- **Quién:** Sin cuenta
- **Pantallas:** `verificar`
- **Límite:** verificar una acreditación (sección 2)
- **Recibe:** formulario `verificar`
- **Devuelve:** `verificacion`
- El número que no existe responde 404 con el mismo texto que uno mal escrito.

#### `GET /estado`

Que el módulo y su base responden, con la versión instalada. Bloque 2.

- **Quién:** Sin cuenta
- **Devuelve:** `{ version, base: "bien" }`, sin más detalle

### Cuenta y entrada de la persona

Sigue lo que ya usa el SIA para sus cuentas (códigos de 6 números). Ninguna respuesta dice si una CURP o un correo ya tienen cuenta.

#### `POST /cuenta`

Pedir la cuenta: guarda los datos y la fotografía, y manda el código al correo. Bloque 3.

- **Quién:** Sin cuenta
- **Pantallas:** `cuenta`
- **Límite:** crear una cuenta (sección 2)
- **Recibe:** formulario `cuenta`; archivos ya subidos: `foto`
- **Guarda:** `solicitante` (alta) · `fotografia` (alta)
- **Responde:** 202, siempre igual: «Te enviamos un correo para confirmar tu cuenta»
- **Correos:** C1
- **Rechazos propios:** `archivo_grande`
- **Depende de:** P252, P25
- La cuenta nace «sin_activar», sin contraseña. Si la CURP o el correo ya tienen cuenta activa no se guarda nada, la respuesta es la misma y el aviso le llega a la dueña o el dueño de la cuenta. Si la persona está en el registro anterior sin activar, el nombre se compara con ese registro (P14, decidido el 18/10/2026) antes de actualizar sus datos.

#### `POST /cuenta/codigo`

Escribir el código y crear la contraseña. Bloque 3.

- **Quién:** Sin cuenta
- **Pantallas:** `cuenta`, `entrar`
- **Límite:** escribir un código (sección 2)
- **Recibe:** formulario `nueva-contrasena`
- **Guarda:** `solicitante` (cambia contrasena_hash, estado, intentos_fallidos, bloqueada_hasta, debe_cambiar_contrasena) · `sesion_solicitante` (cambia cerrada_en)
- **Responde:** 200 y a «Entra a tu cuenta»; no abre sesión
- **Correos:** C6, C3
- **Depende de:** P252, P25
- Sirve para la cuenta nueva y para la contraseña olvidada. La petición lleva también la CURP, que la pantalla ya trae puesta si el código se acaba de pedir en esa pestaña; no se guarda más allá de ella, por los equipos compartidos, y nunca va en la dirección. El botón del correo llega a `/#codigo`, que abre esta pantalla. La contraseña nueva se revisa antes de gastar el código. Al cambiarla se cierran las demás sesiones. Una cuenta bloqueada por identidad sigue bloqueada.

#### `POST /cuenta/olvide`

Pedir un código porque olvidó su contraseña. Bloque 3.

- **Quién:** Sin cuenta
- **Pantallas:** `entrar`
- **Límite:** pedir el código de contraseña olvidada (sección 2)
- **Recibe:** formulario `recuperar`
- **Responde:** 200, siempre igual, exista o no la cuenta
- **Correos:** C2
- **Depende de:** P25

#### `POST /sesion`

Entrar con CURP y contraseña. Bloque 3.

- **Quién:** Sin cuenta
- **Pantallas:** `entrar`
- **Límite:** entrar (sección 2)
- **Recibe:** formulario `entrar`
- **Guarda:** `sesion_solicitante` (alta)
- **Funciones de la base:** `anotar_intento`, `acceso_correcto`
- **Responde:** La persona de la sesión, y la cookie. `persona.sesion`
- **Correos:** C5
- Toda entrada fallida responde el mismo 401, también con la cuenta bloqueada por intentos: el aviso de bloqueo va por correo.

#### `GET /sesion`

Quién tiene la sesión abierta. Bloque 3.

- **Quién:** Persona solicitante, con su sesión
- **Pantallas:** `index`, `entrar`, `cuenta`
- **Devuelve:** La persona, o 401 `SIN_SESION`. `persona.sesion`

#### `DELETE /sesion`

Salir. Bloque 3.

- **Quién:** Persona solicitante, con su sesión
- **Pantallas:** `tramites`, `datos`, `solicitud`, `documento`
- **Guarda:** `sesion_solicitante` (cambia cerrada_en)
- **Responde:** 204, aunque la sesión ya hubiera vencido

### Trámite de la persona

Todas llevan la cookie de la persona. El servidor busca siempre con el id de la sesión: lo que es de otra persona responde 404, igual que lo que no existe.

#### `GET /mis-tramites`

Todo lo de «Mis trámites». Bloque 4.

- **Quién:** Persona solicitante, con su sesión
- **Pantallas:** `tramites`
- **Devuelve:** `persona.propia`, `solicitud.propia`, `documento.propio`, `cita.propia`, `revision.propia`, `acreditacion.propia`, `reposicion.propia`, `grupo.propio`, `inscripcion.basica`, `asistencia.basica`, `examen.resultado`, `organizacion.nombre`, `requisito.publico`, `cuota.vigente`, `parametro.publico`, `dias.inhabiles`, `ampliacion.propia`, `curso.reglas`, `correccion.propia`, `solicitud.cotejo_pausa`, `solicitud.cita_motivo`, `solicitud.cita_anterior`, `solicitud.reprogramada_motivo`, `solicitud.reabierta_motivo`, `solicitud.espera_liquidacion`, `acreditacion.situacion`, `inscripcion.examen_suspendido`

#### `GET /perfil`

«Mi perfil». Bloque 4.

- **Quién:** Persona solicitante, con su sesión
- **Pantallas:** `datos`
- **Devuelve:** `persona.propia`, `foto.estado`, `solicitud.minima`, `parametro.publico`

#### `PUT /perfil/contacto`

Cambiar el teléfono, o pedir el cambio de correo. Bloque 4.

- **Quién:** Persona solicitante, con su sesión
- **Pantallas:** `datos`
- **Límite:** guardar algo con la sesión de la persona (sección 2)
- **Recibe:** formulario `perfil-contacto`
- **Guarda:** `solicitante` (cambia telefono)
- **Responde:** `persona.propia`
- **Rechazos propios:** `correo_registrado`, `no_es_de_la_persona`
- **Depende de:** P55
- El teléfono cambia al guardar. El correo todavía no: se manda un código al correo nuevo y la cuenta conserva el anterior hasta que la persona lo escribe (`POST /perfil/correo`). Es la propuesta de P55, que falta confirmar. Mientras el SIA no tenga ese tipo de código (hueco «codigo-correo»), con el correo responde 409 y dice cómo pedir el cambio.

#### `POST /perfil/correo`

Confirmar el correo nuevo con el código que llegó a él. Bloque 4.

- **Quién:** Persona solicitante, con su sesión
- **Pantallas:** `datos`
- **Límite:** guardar algo con la sesión de la persona (sección 2)
- **Guarda:** `solicitante` (cambia correo)
- **Responde:** `persona.propia`
- **Rechazos propios:** `correo_registrado`, `no_es_de_la_persona`
- **Depende de:** P55
- Hasta aquí cambia el correo. El código solo sirve para esto: no crea ni restablece una contraseña. Sale un aviso C4 al correo anterior, con un texto propio que se escribe al construirlo. Quedan sin efecto los códigos enviados antes al correo anterior y se cierran las demás sesiones. Quien ya no puede entrar a su correo no usa esta llamada: lo cambia el personal, en persona (P242).

#### `PUT /perfil/foto`

Cambiar la fotografía. Bloque 4.

- **Quién:** Persona solicitante, con su sesión
- **Pantallas:** `datos`
- **Límite:** guardar algo con la sesión de la persona (sección 2)
- **Recibe:** formulario `perfil-foto`; archivos ya subidos: `foto`
- **Guarda:** `fotografia` (alta; baja)
- **Funciones de la base:** `depurar_fotografias`
- **Responde:** `foto.estado`
- **Rechazos propios:** `foto_confirmada`, `archivo_grande`

#### `GET /solicitudes/formulario`

Lo que necesita el formulario de la solicitud: nueva, o con `?folio=` para corregirla. Bloque 4.

- **Quién:** Persona solicitante, con su sesión
- **Pantallas:** `solicitud`
- **Devuelve:** `persona.propia`, `foto.estado`, `solicitud.propia`, `documento.propio`, `cita.propia`, `revision.propia`, `acreditacion.propia`, `requisito.publico`, `requisito.curso`, `organizacion.lista`, `carrera.lista`, `parametro.publico`, `dias.inhabiles`, `curso.reglas`
- De organizaciones y carreras, solo las activas y las juntadas (para reconocer el nombre anterior).

#### `POST /solicitudes`

Enviar una solicitud nueva con sus documentos. Bloque 4.

- **Quién:** Persona solicitante, con su sesión
- **Pantallas:** `solicitud`
- **Límite:** guardar algo con la sesión de la persona (sección 2)
- **Recibe:** formulario `solicitud`; archivos ya subidos: `documento`
- **Guarda:** `organizacion` (alta) · `solicitud` (alta; cambia estado) · `documento` (alta)
- **Responde:** 201 con la solicitud, su folio y su estado. `solicitud.propia`
- **Correos:** S1
- **Rechazos propios:** `solicitud_activa`, `solicitudes_del_dia`, `menor_de_edad`, `sin_poda_vigente`, `poda_menos_de_dos_anios`, `anterior_no_corresponde`, `anterior_no_es_la_ultima`, `renovacion_anticipada`, `renovacion_vencida`, `renovacion_cancelada`, `debe_renovar`, `faltan_estudios`, `falta_perfil`, `experiencia_insuficiente`, `faltan_documentos`, `faltan_documentos_previos`, `faltan_documentos_kobo`, `sin_fotografia`, `sin_adscripcion`, `sin_respuesta_factura`, `formato_no_admitido`, `archivo_grande`
- En una sola transacción: nace el borrador, se registran los documentos y pasa a «enviada». Si algo falla no queda nada, ni se gasta folio.

#### `POST /solicitudes/:folio/reenvio`

Corregir lo observado y volver a enviar. Bloque 4.

- **Quién:** Persona solicitante, con su sesión
- **Pantallas:** `solicitud`
- **Límite:** guardar algo con la sesión de la persona (sección 2)
- **Recibe:** formulario `solicitud`; archivos ya subidos: `documento`
- **Comprueba que no haya cambiado:** solicitud: `estado` y `estado_desde`
- **Guarda:** `solicitud` (cambia adscripcion, organizacion_id, acreditacion_anterior_id, factura_con_datos, nivel_estudios, carrera, carrera_tecnica, estatus_estudios, anios_experiencia, estado) · `documento` (alta)
- **Responde:** `solicitud.propia`
- **Correos:** S8
- **Rechazos propios:** `curso_fijo`, `correccion_solo_observado`, `solicitud_cerrada`, `transicion_invalida`, `carga_fuera_de_turno`, `requisito_ajeno`, `faltan_documentos`, `no_es_de_la_persona`

#### `GET /solicitudes/:folio/correccion`

Qué documento hay que corregir. Bloque 4.

- **Quién:** Persona solicitante, con su sesión
- **Pantallas:** `corregir`
- **Devuelve:** `persona.propia`, `solicitud.propia`, `documento.propio`, `requisito.publico`, `parametro.publico`, `solicitud.cotejo_pausa`, `cita.cierra`

#### `POST /solicitudes/:folio/correccion`

Cargar el documento que no coincidió en la cita, el mismo día. Bloque 4.

- **Quién:** Persona solicitante, con su sesión
- **Pantallas:** `corregir`
- **Límite:** guardar algo con la sesión de la persona (sección 2)
- **Recibe:** formulario `corregir`; archivos ya subidos: `documento`
- **Comprueba que no haya cambiado:** cita: `id`, `resultado` y `pausada_en`
- **Guarda:** `documento` (alta)
- **Responde:** `documento.propio`
- **Correos:** T4
- **Rechazos propios:** `carga_fuera_de_turno`, `requisito_ajeno`, `formato_no_admitido`, `archivo_grande`, `pausa_vencida`, `no_es_de_la_persona`

#### `POST /solicitudes/:folio/cancelacion`

Cancelar su solicitud. Bloque 4.

- **Quién:** Persona solicitante, con su sesión
- **Pantallas:** `tramites`
- **Límite:** guardar algo con la sesión de la persona (sección 2)
- **Recibe:** formulario `solicitud-cancelar`
- **Comprueba que no haya cambiado:** solicitud: `estado` y `estado_desde`
- **Guarda:** `solicitud` (cambia estado, motivo_cierre)
- **Responde:** `solicitud.propia`
- **Correos:** S9.persona
- **Rechazos propios:** `cancelar_tras_cotejo`, `no_es_de_la_persona`

#### `GET /material`

El material de estudio de su examen. Bloque 4.

- **Quién:** Persona solicitante, con su sesión
- **Pantallas:** `material`
- **Devuelve:** `material.publicado`, `persona.propia`, `solicitud.minima`
- Solo con un trámite en `lista_para_curso` o `inscrita`, y solo el de la acreditación de ese trámite (el de dictaminador incluye el de poda). Sin ese trámite, la lista va vacía.

#### `GET /material/:clave/archivo`

El PDF de un material publicado. Bloque 5.

- **Quién:** Persona solicitante, con su sesión
- **Pantallas:** `material`
- **Devuelve:** El archivo, con su nombre y su tipo. `material.publicado`
- Vuelve a comprobar la sesión y el trámite; si no le toca, responde 404. El archivo no tiene una dirección pública ni se guarda en una caché compartida.

#### `GET /acreditaciones/:numero/reposicion`

Lo que necesita para pedir la reposición de su credencial. Bloque 4.

- **Quién:** Persona solicitante, con su sesión
- **Pantallas:** `reposicion`
- **Devuelve:** `persona.propia`, `acreditacion.propia`, `reposicion.propia`, `cuota.vigente`, `parametro.publico`

#### `POST /acreditaciones/:numero/reposicion`

Pedir la reposición. Bloque 4.

- **Quién:** Persona solicitante, con su sesión
- **Pantallas:** `reposicion`
- **Límite:** guardar algo con la sesión de la persona (sección 2)
- **Recibe:** formulario `reposicion`; archivos ya subidos: `acta`
- **Guarda:** `reposicion` (alta)
- **Responde:** `reposicion.propia`
- **Correos:** A9.recibida, A9.deterioro
- **Rechazos propios:** `reposicion_no_vigente`, `reposicion_sin_entrega`, `reposicion_en_curso`, `deterioro_sin_acta`, `acta_requerida`, `no_es_de_la_persona`

#### `POST /reposiciones/:id/acta`

Cargar el acta corregida. Bloque 4.

- **Quién:** Persona solicitante, con su sesión
- **Pantallas:** `reposicion`
- **Límite:** guardar algo con la sesión de la persona (sección 2)
- **Recibe:** formulario `reposicion`; archivos ya subidos: `acta`
- **Comprueba que no haya cambiado:** reposición: `estado` y `estado_desde`
- **Guarda:** `reposicion` (cambia estado, motivo, acta_archivo_clave, acta_nombre_original, acta_tipo_mime, acta_tamano_bytes, acta_sha256)
- **Responde:** `reposicion.propia`
- **Correos:** A9.corregida
- **Rechazos propios:** `acta_fuera_de_turno`, `acta_sin_cambio`, `transicion_reposicion`, `no_es_de_la_persona`

#### `POST /reposiciones/:id/cancelacion`

Cancelar la reposición que pidió. Bloque 4.

- **Quién:** Persona solicitante, con su sesión
- **Pantallas:** `tramites`
- **Límite:** guardar algo con la sesión de la persona (sección 2)
- **Comprueba que no haya cambiado:** reposición: `estado` y `estado_desde`
- **Guarda:** `reposicion` (cambia estado, observacion)
- **Responde:** `reposicion.propia`
- **Correos:** A9.cancelaste
- **Rechazos propios:** `transicion_reposicion`, `no_es_de_la_persona`
- No pide motivo: el servidor anota que la canceló la persona.

#### `GET /comprobantes/:clase`

Los datos de un comprobante para verlo o imprimirlo, por `?folio=` o `?numero=`. Bloque 4.

- **Quién:** Persona solicitante, con su sesión; Atención de trámites (revisión y cotejo documental); Instructores y Capacitación; Facturación; Dirección; Administración del sistema
- **Pantallas:** `documento`
- **Devuelve:** `persona.renglon`, `solicitud.comprobante`, `acreditacion.renglon`, `factura.renglon`, `grupo.propio`, `inscripcion.basica`, `examen.resultado`, `reposicion.propia`, `cita.propia`, `curso.reglas`, `parametro.publico`
- `clase` es una lista cerrada: las que hoy ofrece «Documentos». La persona solo los suyos; el personal, los de las pantallas de su perfil. La constancia de grupo (`?folio=` del grupo) es solo del personal.

### Archivos

Los archivos se suben antes que el formulario, uno por uno; el formulario solo cita su id. Así ninguna petición pasa de un archivo y un corte no obliga a repetir todo.

#### `PUT /archivos/:id`

Recibir un archivo (documento, fotografía, acta, factura en PDF o XML) en espera de su formulario. Bloque 4.

- **Quién:** Persona solicitante, con su sesión; Sin cuenta; Atención de trámites (revisión y cotejo documental); Instructores y Capacitación; Persona instructora; Facturación; Dirección; Administración del sistema
- **Pantallas:** `cuenta`, `datos`, `solicitud`, `corregir`, `reposicion`, `cotejo`, `entregar`, `atender-reposicion`, `factura`
- **Límite:** subir un archivo (sección 2)
- **Responde:** `{ id, tipo, tamano, sha256 }`
- **Depende de:** P26, P28
- El id lo genera el navegador (UUID). Repetir el mismo id con el mismo contenido responde lo mismo; con otro contenido, 409 `ARCHIVO_DISTINTO`. El tipo se comprueba por el contenido, no por el nombre. A las fotografías se les quita la ubicación. Sin cuenta solo se admite la fotografía de «Crea tu cuenta», con un límite más corto. Lo que ningún formulario cita se borra a las 24 horas.

#### `PUT /archivos/:id/partes/:n`

Recibir una parte de un PDF de material de estudio. Bloque 5.

- **Quién:** Instructores y Capacitación; Administración del sistema (parámetro `perfiles_material`)
- **Pantallas:** `material-personal`
- **Depende de:** P26
- Solo para el material (hasta 30 MB). La última parte lleva el sha256 del archivo completo.

#### `GET /documentos/:id/archivo`

Ver un documento de una solicitud. Bloque 4.

- **Quién:** Persona solicitante, con su sesión; Atención de trámites (revisión y cotejo documental); Facturación; Administración del sistema; Dirección
- **Pantallas:** `solicitud`, `tramites`, `documento`, `revisar`, `cotejo`, `ventanilla`, `factura`, `entregar`
- **Devuelve:** El archivo, para verse en el visor. `documento.propio`
- **Depende de:** P122
- La persona, los suyos. Facturación, solo la constancia de situación fiscal y la factura.

#### `GET /fotografias/:id/archivo`

Ver la fotografía de la cuenta. Bloque 4.

- **Quién:** Persona solicitante, con su sesión; Atención de trámites (revisión y cotejo documental); Persona instructora; Dirección; Administración del sistema
- **Pantallas:** `datos`, `solicitud`, `revisar`, `cotejo`, `aplicar`, `asistencia`, `ventanilla`
- **Devuelve:** `foto.estado`
- El instructor, solo las de las personas de sus grupos.

#### `GET /facturas/:id/xml`

Descargar el XML de la factura. Bloque 5.

- **Quién:** Persona solicitante, con su sesión; Facturación; Administración del sistema
- **Pantallas:** `documento`, `factura`, `tramites`
- **Devuelve:** `factura.renglon`

#### `GET /reposiciones/:id/acta`

Ver el acta de la reposición. Bloque 5.

- **Quién:** Persona solicitante, con su sesión; Atención de trámites (revisión y cotejo documental); Administración del sistema (parámetro `perfiles_atienden`)
- **Pantallas:** `reposicion`, `atender-reposicion`, `tramites`
- **Devuelve:** `reposicion.propia`

### Personal: inicio, revisión y cita de cotejo

Las cuentas del personal son las del SIA. El perfil decide qué rutas responde el servidor; el menú solo refleja lo mismo.

#### `GET /personal/menu`

Quién entró, su perfil y cuántos pendientes hay en cada sección del menú. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Instructores y Capacitación; Persona instructora; Facturación; Dirección; Administración del sistema
- **Pantallas:** todas las del personal
- **Devuelve:** `{ usuario, nombre, perfil, pendientes: { revision, revision_atrasadas, citas, credenciales, reposiciones, grupos, mis_grupos } }`, solo las secciones de su perfil
- **Depende de:** cuentas-personal
- Sustituye a leer once tablas completas en cada pantalla solo para pintar los números del menú.

#### `GET /personal/revision`

Bandeja «Pendientes de revisión documental». Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Administración del sistema (parámetro `perfiles_atienden`)
- **Pantallas:** `revision`
- **Devuelve:** `persona.renglon`, `solicitud.renglon`, `documento.reenvio`, `revision.personal`, `organizacion.nombre`, `parametro.publico`, `dias.inhabiles`, `curso.reglas`
- **Depende de:** P122
- «La está revisando …» sale aquí cuando exista (P122).

#### `GET /personal/revision/:folio`

Una solicitud con todo lo necesario para decidirla. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Administración del sistema (parámetro `perfiles_atienden`)
- **Pantallas:** `revisar`
- **Devuelve:** `persona.atencion`, `foto.estado`, `solicitud.completa`, `documento.revision`, `revision.personal`, `acreditacion.renglon`, `requisito.publico`, `organizacion.nombre`, `carrera.lista`, `cita.personal`, `parametro.publico`, `dias.inhabiles`, `curso.reglas`, `reduccion.vigente`, `solicitud.cotejo_pausa`
- De las citas, solo los horarios ocupados, sin nombres.

#### `POST /personal/revision/:folio`

Registrar la revisión: validar con cita, observar o rechazar. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Administración del sistema (parámetro `perfiles_atienden`)
- **Pantallas:** `revisar`
- **Recibe:** formulario `revisar`
- **Comprueba que no haya cambiado:** solicitud: `estado` y `estado_desde`; ids de los documentos vigentes que se vieron
- **Guarda:** `documento` (cambia estado, observacion, revisado_por) · `carrera` (cambia grupo) · `solicitud` (cambia cita_en, reduccion_autorizada) · `revision` (alta)
- **Responde:** `solicitud.renglon`, `revision.personal`
- **Correos:** S2, S5, S6, S7, S7.con_cita
- **Rechazos propios:** `revision_ya_registrada`, `revision_fuera_de_turno`, `documentos_sin_aceptar`, `sin_cita`, `carrera_sin_clasificar`, `perfil_no_cumple`, `rechazo_sin_causa`, `rechazo_sin_motivo`, `cita_fuera_de_plazo`, `cita_en_fin_de_semana`, `cita_fuera_de_horario`, `cita_horario_lleno`, `documento_sustituido`, `clasificacion_sin_permiso`, `reduccion_no_aplica`, `reduccion_sin_vigencia`, `reduccion_fuera_de_turno`

#### `GET /personal/citas`

Agenda de citas de cotejo documental. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Administración del sistema (parámetro `perfiles_atienden`)
- **Pantallas:** `citas`
- **Devuelve:** `persona.renglon`, `solicitud.renglon`, `cita.personal`, `documento.reenvio`, `parametro.publico`, `dias.inhabiles`, `curso.reglas`, `solicitud.cotejo_pausa`, `cita.cierra`

#### `GET /personal/citas/:folio`

La cita de una persona, con sus documentos. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Administración del sistema (parámetro `perfiles_atienden`)
- **Pantallas:** `cotejo`
- **Devuelve:** `persona.atencion`, `foto.estado`, `solicitud.completa`, `cita.personal`, `documento.revision`, `requisito.publico`, `organizacion.nombre`, `acreditacion.renglon`, `parametro.publico`, `dias.inhabiles`, `curso.reglas`, `solicitud.cotejo_pausa`, `solicitud.cita_motivo`, `solicitud.inasistencias`, `solicitud.cotejo_bloqueado`, `solicitud.factura_en_cita`, `cita.cierra`

#### `POST /personal/citas/:folio/resultado`

Registrar lo que pasó en la cita. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Administración del sistema (parámetro `perfiles_atienden`)
- **Pantallas:** `cotejo`
- **Recibe:** formulario `cotejo`; archivos ya subidos: `constancia_situacion_fiscal`
- **Comprueba que no haya cambiado:** cita: `id`, `resultado` y `pausada_en`
- **Guarda:** `cita` (cambia resultado, observacion) · `documento` (alta; cambia estado, observacion, revisado_por) · `fotografia` (cambia estado) · `solicitud` (cambia estado, cita_en, factura_con_datos)
- **Declara a la base:** `motivo`: lo escrito en la observación · `pedida_en`: cita, si pide la factura a su nombre
- **Responde:** El estado, la cita cerrada, la nueva si la hay y el número de expediente asignado. `solicitud.renglon`, `cita.personal`, `persona.renglon`
- **Correos:** T2.terminado, T2.pausa, T2.con_observaciones, T2.otra_cita, T2.no_se_presento, T2.cerrar
- **Rechazos propios:** `cita_cerrada`, `cita_transicion`, `cita_futura`, `pausa_vencida`, `cotejo_sin_documento`, `cotejo_sin_motivo`, `documentos_sin_cotejar`, `foto_sin_confirmar`, `cotejo_sin_cita`, `sin_constancia`, `factura_fuera_de_cita`, `cita_fuera_de_plazo`, `cita_horario_lleno`
- El resultado lo calcula el servidor con las respuestas, no lo dice la pantalla: atendida, en pausa, con observaciones, sin pago o no se presentó.

#### `POST /personal/citas/:folio/no-es-la-persona`

Quien llegó no es la persona: cierra la solicitud y bloquea la cuenta. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Administración del sistema (parámetro `perfiles_atienden`)
- **Pantallas:** `cotejo`
- **Recibe:** formulario `cita-bloquear`
- **Comprueba que no haya cambiado:** cita: `id` y `resultado`
- **Guarda:** `cita` (cambia resultado, observacion)
- **Responde:** `solicitud.renglon`
- **Correos:** T3
- **Rechazos propios:** `cita_transicion`, `cita_cerrada`

### Personal: atención a una persona

«Buscar a una persona» y las correcciones con motivo.

#### `GET /personal/personas`

Buscar por `?buscar=`: CURP, nombre, folio, expediente o número de acreditación. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Dirección; Administración del sistema
- **Pantallas:** `ventanilla`
- **Devuelve:** Hasta 20 renglones y si hay más. `persona.renglon`, `solicitud.minima`, `acreditacion.renglon`
- Sin texto que buscar no devuelve a nadie: no hay lista completa de personas.

#### `GET /personal/personas/:id`

La ficha de una persona, con todos sus trámites. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Dirección; Administración del sistema
- **Pantallas:** `ventanilla`
- **Devuelve:** `persona.atencion`, `foto.estado`, `solicitud.completa`, `cita.personal`, `documento.revision`, `revision.personal`, `acreditacion.completa`, `reposicion.personal`, `grupo.completo`, `inscripcion.completa`, `asistencia.basica`, `examen.resultado`, `correccion.renglon`, `dato.corregible`, `carrera.lista`, `organizacion.lista`, `requisito.publico`, `parametro.publico`, `dias.inhabiles`, `curso.reglas`, `solicitud.cotejo_pausa`, `solicitud.cita_motivo`, `solicitud.cita_anterior`, `solicitud.reprogramada_motivo`, `solicitud.reabierta_motivo`, `solicitud.inasistencias`, `solicitud.organizacion_nombre`, `cita.cierra`

#### `POST /personal/personas/:id/correcciones`

«Corregir un dato»: CURP, nombre, correo, adscripción, estudios o factura. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Administración del sistema (parámetro `perfiles_corrigen_datos`)
- **Pantallas:** `ventanilla`
- **Comprueba que no haya cambiado:** el valor anterior del dato
- **Guarda:** `solicitante` (cambia curp, nombre, primer_apellido, segundo_apellido, correo) · `sesion_solicitante` (cambia cerrada_en) · `organizacion` (alta) · `solicitud` (cambia adscripcion, organizacion_id, nivel_estudios, carrera, carrera_tecnica, estatus_estudios, anios_experiencia, factura_con_datos)
- **Declara a la base:** `motivo`: obligatorio, al menos 10 caracteres · `pedida_en`: cita, soporte o error_personal; el correo, cita o sede · `identidad_revisada`: `si`, sólo al cambiar el correo: el personal comprobó la identidad con la identificación oficial
- **Responde:** `correccion.renglon`, `persona.atencion`
- **Correos:** C8.cuenta, C8.solicitud, C4.nuevo, C4.anterior
- **Rechazos propios:** `correccion_sin_motivo`, `correccion_sin_origen`, `correccion_sin_permiso`, `correccion_sin_identidad`, `correo_registrado`, `correo_cuenta_bloqueada`, `correo_sin_cuenta`, `dato_no_corregible`, `curp_sin_motivo`, `correccion_con_grupo`, `correccion_factura_compartida`, `correccion_estudios_incompletos`, `correccion_perfil_no_cumple`, `catalogo_destino_no_valido`
- El formulario no tiene todavía su esquema en `db/esquemas-formularios/`: se genera al construir la ruta. El correo (P242) se cambia sólo con la persona presente: el servidor cierra sus sesiones, deja sin efecto los códigos ya enviados al correo anterior y avisa a los dos; el aviso al anterior no dice cuál es el nuevo. No toca la contraseña.

#### `POST /personal/solicitudes/:folio/cancelacion`

Cancelar la solicitud de una persona. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Dirección; Administración del sistema (parámetro `perfiles_cancelan_solicitud`)
- **Pantallas:** `ventanilla`
- **Recibe:** formulario `solicitud-cancelar-personal`
- **Comprueba que no haya cambiado:** solicitud: `estado` y `estado_desde`
- **Guarda:** `solicitud` (cambia estado, motivo_cierre)
- **Responde:** `solicitud.renglon`
- **Correos:** S9.personal
- **Rechazos propios:** `cancelar_sin_permiso`

#### `POST /personal/solicitudes/:folio/cita`

Cambiar la cita antes de su día. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Dirección; Administración del sistema (parámetro `perfiles_atienden` y `perfiles_reabren`)
- **Pantallas:** `ventanilla`
- **Recibe:** formulario `cita-reprogramar`
- **Comprueba que no haya cambiado:** cita: `id` y `programada_en`
- **Guarda:** `solicitud` (cambia cita_en)
- **Declara a la base:** `motivo`: obligatorio
- **Responde:** `solicitud.renglon`, `cita.personal`
- **Correos:** T5
- **Rechazos propios:** `reprogramacion_agotada`, `reprogramar_sin_motivo`, `cita_abierta`, `cita_fuera_de_plazo`, `cita_en_fin_de_semana`, `cita_fuera_de_horario`, `cita_horario_lleno`

#### `POST /personal/solicitudes/:folio/reapertura`

Reabrir una solicitud cerrada por error, o regresar su cotejo documental. Bloque 5.

- **Quién:** Dirección; Administración del sistema (parámetro `perfiles_reabren`)
- **Pantallas:** `ventanilla`
- **Recibe:** formulario `solicitud-reabrir`
- **Comprueba que no haya cambiado:** solicitud: `estado` y `estado_desde`
- **Guarda:** `solicitud` (cambia estado, cita_en)
- **Declara a la base:** `motivo`: obligatorio · `pedida_en`: cita, soporte o error_personal
- **Responde:** `solicitud.renglon`, `cita.personal`
- **Correos:** S10.reabierta, S10.cotejo
- **Rechazos propios:** `reabrir_sin_permiso`, `reabrir_sin_destino`, `reabrir_destino`, `reabrir_fuera_de_plazo`, `reabrir_sin_motivo`, `reabrir_con_otra_activa`, `reabrir_sin_cita`, `regresar_cotejo_sin_permiso`, `regresar_cotejo_sin_motivo`, `regresar_cotejo_sin_cita`

#### `POST /personal/personas/:id/desbloqueo`

Desbloquear una cuenta después de aclarar la identidad. Bloque 5.

- **Quién:** Dirección; Administración del sistema (parámetro `perfiles_reabren`)
- **Pantallas:** `ventanilla`
- **Recibe:** formulario `cuenta-desbloquear`
- **Guarda:** `solicitante` (cambia estado, bloqueo_motivo)
- **Declara a la base:** `motivo`: obligatorio
- **Responde:** `persona.atencion`
- **Correos:** C7
- **Rechazos propios:** `desbloqueo_sin_permiso`, `desbloqueo_sin_motivo`, `bloqueo_de_personal`

### Personal: grupos y curso

Quién arma, quién asigna a la persona instructora y quién solo consulta lo dicen los parámetros de perfiles; la base lo vuelve a comprobar.

#### `GET /personal/grupos`

Espera, grupos por confirmar y próximos. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Instructores y Capacitación; Dirección; Administración del sistema
- **Pantallas:** `grupos`
- **Devuelve:** `persona.renglon`, `solicitud.renglon`, `grupo.completo`, `inscripcion.completa`, `organizacion.nombre`, `parametro.publico`, `dias.inhabiles`, `curso.reglas`
- La espera es `apd.bandeja_demanda`. Solo grupos sin terminar.

#### `POST /personal/grupos`

Crear un grupo con su semana y sus personas. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Administración del sistema (parámetro `perfiles_arman_grupos`)
- **Pantallas:** `grupos`
- **Recibe:** formulario `grupo-crear`
- **Guarda:** `grupo` (alta) · `inscripcion` (alta)
- **Responde:** `grupo.completo`, `inscripcion.completa`
- **Rechazos propios:** `grupo_incompleto`, `grupo_sin_semana`, `cupo_maximo`, `solicitud_no_lista`, `sin_factura_grupo`, `otro_curso`, `persona_en_otro_curso`, `otra_organizacion`, `grupo_propio_sin_gobierno`, `combinado_con_lugares`, `inicio_muy_lejano`, `curso_en_fin_de_semana`, `grupos_simultaneos`, `curso_inactivo`, `grupos_sin_permiso`, `grupos_solo_lectura`, `instructor_sin_permiso`
- Recibe además los folios elegidos. Todo o nada: si una persona ya no puede entrar, no se crea el grupo y se dice quién y por qué. Inscribe en orden de `solicitante_id`: así dos altas a la vez no se traban. La hora de entrada sale del parámetro.

#### `GET /personal/grupos/:folio`

La ficha de un grupo. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Instructores y Capacitación; Dirección; Administración del sistema; Persona instructora
- **Pantallas:** `grupo`, `asistencia`, `aplicar`
- **Devuelve:** `persona.renglon`, `solicitud.renglon`, `grupo.completo`, `inscripcion.completa`, `organizacion.nombre`, `parametro.publico`, `dias.inhabiles`, `curso.reglas`, `asistencia.basica`, `examen.resultado`, `inscripcion.examen_suspendido`
- El instructor, solo los suyos y sin la espera.

#### `POST /personal/grupos/:folio/personas`

Agregar personas a un grupo. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Administración del sistema (parámetro `perfiles_arman_grupos`)
- **Pantallas:** `grupos`, `grupo`
- **Comprueba que no haya cambiado:** grupo: `estado` y `estado_desde`
- **Guarda:** `inscripcion` (alta)
- **Responde:** `{ inscritas: [folio], rechazadas: [{ folio, codigo, mensaje }] }`. `inscripcion.completa`
- **Correos:** G1
- **Rechazos propios:** `cupo_maximo`, `solicitud_no_lista`, `sin_factura_grupo`, `otro_curso`, `persona_en_otro_curso`, `otra_organizacion`, `grupo_por_iniciar`, `grupo_cerrado`, `grupos_sin_permiso`
- Es la única escritura que puede quedar a medias a propósito: inscribe a quien se puede y dice a quién no y por qué (un punto de guardado por persona). Si no entró nadie, 409.

#### `POST /personal/inscripciones/:id/baja`

Dar de baja a una persona del grupo. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Administración del sistema (parámetro `perfiles_arman_grupos`)
- **Pantallas:** `grupo`
- **Recibe:** formulario `grupo-baja`
- **Guarda:** `inscripcion` (cambia activa, motivo_baja)
- **Responde:** También el estado del grupo: por debajo del mínimo regresa a «En integración». `grupo.completo`, `inscripcion.completa`
- **Correos:** G2.baja
- **Rechazos propios:** `baja_sin_motivo`, `baja_con_examen`, `grupos_sin_permiso`

#### `PUT /personal/grupos/:folio/semana`

Cambiar la semana de un grupo por confirmar. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Instructores y Capacitación; Administración del sistema (parámetro `perfiles_arman_grupos` y `perfiles_asignan_instructor`)
- **Pantallas:** `grupos`
- **Comprueba que no haya cambiado:** grupo: `estado` y `fecha_inicio`
- **Guarda:** `grupo` (cambia fecha_inicio, hora_entrada)
- **Declara a la base:** `motivo`: obligatorio si la cambia Capacitación o administración
- **Responde:** `grupo.completo`
- **Rechazos propios:** `ajuste_sin_motivo`, `inicio_muy_lejano`, `curso_en_fin_de_semana`, `grupos_simultaneos`, `persona_en_otro_curso`, `hora_fuera_de_horario`

#### `PUT /personal/grupos/:folio/instructor`

Asignar o cambiar a la persona instructora. Bloque 5.

- **Quién:** Instructores y Capacitación; Administración del sistema (parámetro `perfiles_asignan_instructor`)
- **Pantallas:** `grupo`
- **Comprueba que no haya cambiado:** grupo: `estado` e `instructor`
- **Guarda:** `grupo` (cambia instructor)
- **Responde:** `grupo.completo`
- **Rechazos propios:** `instructor_sin_permiso`, `sin_instructor`, `grupo_cerrado`
- **Depende de:** cuentas-personal
- `instructor` es el usuario del SIA. La lista de personas instructoras sale de las cuentas con ese perfil.

#### `POST /personal/grupos/:folio/confirmacion`

Confirmar el grupo. Bloque 5.

- **Quién:** Instructores y Capacitación; Administración del sistema (parámetro `perfiles_asignan_instructor`)
- **Pantallas:** `grupo`
- **Recibe:** formulario `grupo-confirmar`
- **Comprueba que no haya cambiado:** grupo: `estado` y `estado_desde`
- **Guarda:** `grupo` (cambia instructor, estado)
- **Responde:** `grupo.completo`
- **Correos:** G1
- **Rechazos propios:** `confirmacion_sin_permiso`, `datos_para_confirmar`, `anticipacion`, `cupo_minimo`, `grupos_simultaneos`, `sin_instructor`

#### `POST /personal/grupos/:folio/cancelacion`

Cancelar el grupo: sus personas regresan a la espera. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Administración del sistema (parámetro `perfiles_arman_grupos`)
- **Pantallas:** `grupo`
- **Recibe:** formulario `grupo-cancelar`
- **Comprueba que no haya cambiado:** grupo: `estado` y `estado_desde`
- **Guarda:** `grupo` (cambia estado, motivo_cancelacion)
- **Responde:** `grupo.completo`
- **Correos:** G2.cancelado
- **Rechazos propios:** `grupos_sin_permiso`, `transicion_invalida`

#### `PUT /personal/grupos/:folio/cupo`

Ajustar el cupo de un grupo, con motivo. Bloque 5.

- **Quién:** Instructores y Capacitación; Administración del sistema (parámetro `perfiles_asignan_instructor`)
- **Pantallas:** `grupo`
- **Comprueba que no haya cambiado:** grupo: `estado` y `cupo_maximo`
- **Guarda:** `grupo` (cambia cupo_maximo)
- **Declara a la base:** `motivo`: obligatorio
- **Responde:** `grupo.completo`
- **Rechazos propios:** `ajuste_sin_permiso`, `cupo_fuera_de_integracion`, `ajuste_sin_motivo`, `cupo_fuera_de_rango`

#### `PUT /personal/grupos/:folio/hora-examen`

Cambiar la hora del examen de un grupo, con motivo. Bloque 5.

- **Quién:** Instructores y Capacitación; Administración del sistema (parámetro `perfiles_asignan_instructor`)
- **Pantallas:** `grupo`
- **Comprueba que no haya cambiado:** grupo: `estado` y `examen_hora`
- **Guarda:** `grupo` (cambia examen_hora)
- **Declara a la base:** `motivo`: obligatorio
- **Responde:** `grupo.completo`
- **Correos:** G2.hora
- **Rechazos propios:** `ajuste_sin_permiso`, `ajuste_sin_motivo`, `grupo_cerrado`, `hora_examen_fuera_de_horario`

#### `GET /personal/grupos-terminados`

Grupos concluidos y cancelados. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Instructores y Capacitación; Dirección; Administración del sistema
- **Pantallas:** `grupos-terminados`
- **Devuelve:** `persona.nombre`, `solicitud.minima`, `grupo.completo`, `inscripcion.basica`, `examen.resultado`, `organizacion.nombre`
- Por páginas, con `?buscar=`, `?tipo=` y `?desde=`.

#### `GET /personal/mis-grupos`

Los grupos de la persona instructora. Bloque 5.

- **Quién:** Persona instructora; Administración del sistema
- **Pantallas:** `mis-grupos`
- **Devuelve:** `grupo.completo`, `inscripcion.basica`, `asistencia.basica`, `examen.resultado`, `organizacion.nombre`, `curso.reglas`, `parametro.publico`

#### `GET /personal/grupos/:folio/asistencia`

La lista de un grupo para capturar la asistencia. Bloque 5.

- **Quién:** Persona instructora; Administración del sistema
- **Pantallas:** `asistencia`
- **Devuelve:** `persona.renglon`, `foto.estado`, `solicitud.minima`, `grupo.completo`, `inscripcion.basica`, `asistencia.basica`, `examen.resultado`, `organizacion.nombre`, `curso.reglas`, `parametro.publico`, `inscripcion.examen_suspendido`
- El instructor, solo los suyos. Sin correo ni teléfono.

#### `PUT /personal/grupos/:folio/asistencia/:dia`

Guardar la asistencia de un día. Bloque 5.

- **Quién:** Persona instructora; Administración del sistema
- **Pantallas:** `asistencia`
- **Comprueba que no haya cambiado:** asistencia de ese día: `asistio` y `capturada_por` de cada inscripción
- **Guarda:** `asistencia` (alta; cambia asistio, capturada_por)
- **Responde:** La lista como quedó y a quién ya no se le puede cambiar. `asistencia.basica`
- **Rechazos propios:** `captura_de_personal`, `inscripcion_inactiva`, `grupo_no_en_curso`, `dia_inexistente`, `dia_futuro`, `asistencia_cerrada`
- El instructor, solo los suyos; la administración, cualquiera. Si otra persona ya guardó ese día algo distinto, 409 `CONFLICTO` con la lista que quedó: la pantalla deja conservarla o guardar la propia. Puede llegar tarde, si se marcó sin conexión: sección 1, «Lo que llega tarde».

### Examen en línea

Detalle del reloj, las pausas y el recálculo: `docs/EXAMEN-SEB.md`, secciones 4 a 7. Aquí, solo las llamadas. Depende de tablas que la base todavía no tiene (hueco «examen»).

#### `GET /personal/grupos/:folio/examen`

«Aplicar el examen»: quién llegó, su código y su avance. Bloque 6.

- **Quién:** Persona instructora; Administración del sistema
- **Pantallas:** `aplicar`
- **Devuelve:** Además, por persona: situación, avance, tiempo restante y pausas. `persona.renglon`, `foto.estado`, `solicitud.minima`, `grupo.completo`, `inscripcion.basica`, `asistencia.basica`, `examen.resultado`, `organizacion.nombre`, `curso.reglas`, `parametro.publico`
- **Depende de:** P29

#### `PUT /personal/inscripciones/:id/llegada`

Pase de lista del día del examen: «Presente» da su código; «No llegó» registra la falta. Bloque 6.

- **Quién:** Persona instructora; Administración del sistema
- **Pantallas:** `aplicar`
- **Guarda:** `asistencia` (alta; cambia asistio, capturada_por)
- **Rechazos propios:** `captura_de_personal`, `grupo_no_en_curso`, `asistencia_cerrada`, `inscripcion_inactiva`, `sin_derecho_examen`
- **Depende de:** P29
- Puede llegar tarde, si se marcó sin conexión: el código se da al llegar. Sección 1, «Lo que llega tarde».

#### `DELETE /personal/inscripciones/:id/llegada`

Deshacer el pase de lista, si no ha empezado su examen. Bloque 6.

- **Quién:** Persona instructora; Administración del sistema
- **Pantallas:** `aplicar`
- **Guarda:** `asistencia` (baja)
- **Rechazos propios:** `solo_pase_de_lista`, `asistencia_cerrada`
- **Depende de:** P29

#### `POST /personal/inscripciones/:id/suspension`

Suspender el examen de una persona, con motivo. Bloque 6.

- **Quién:** Persona instructora; Administración del sistema
- **Pantallas:** `aplicar`
- **Recibe:** formulario `examen-suspender`
- **Depende de:** P29

#### `POST /personal/inscripciones/:id/codigo`

Dar otro código a quien se le suspendió o cambió de computadora. Bloque 6.

- **Quién:** Persona instructora; Administración del sistema
- **Pantallas:** `aplicar`
- **Depende de:** P29

#### `POST /examen/sesion`

Entrar al examen con su código. Bloque 6.

- **Quién:** Sin cuenta
- **Pantallas:** `examen`
- **Límite:** entrar al examen con el código (sección 2)
- **Recibe:** formulario `examen-entrar`
- **Responde:** Nombre de la persona, curso, minutos y número de preguntas; abre la sesión del examen
- **Depende de:** P29
- La sesión del examen es propia y corta: no da acceso a la cuenta de la persona.

#### `POST /examen/inicio`

Empezar: corre el tiempo y llegan las preguntas, sin las respuestas correctas. Bloque 6.

- **Quién:** Quien presenta el examen, con su código
- **Pantallas:** `examen`
- **Límite:** responder, dar señal y entregar el examen (sección 2)
- **Depende de:** P29

#### `GET /examen`

Cómo va: preguntas, lo contestado y el tiempo que queda. Bloque 6.

- **Quién:** Quien presenta el examen, con su código
- **Pantallas:** `examen`
- **Depende de:** P29

#### `PUT /examen/respuestas/:pregunta`

Guardar una respuesta o su marca «Revisar después». Bloque 6.

- **Quién:** Quien presenta el examen, con su código
- **Pantallas:** `examen`
- **Límite:** responder, dar señal y entregar el examen (sección 2)
- **Depende de:** P29, P161
- Mientras el servidor no confirme, la pantalla no la da por guardada.

#### `POST /examen/senal`

Señal de que sigue conectada; cierra la pausa si la había. Bloque 6.

- **Quién:** Quien presenta el examen, con su código
- **Pantallas:** `examen`
- **Límite:** responder, dar señal y entregar el examen (sección 2)
- **Responde:** `{ situacion, restante_ms, senal_cada_ms, pausa }`
- **Depende de:** P29

#### `POST /examen/envio`

Entregar el examen. Bloque 6.

- **Quién:** Quien presenta el examen, con su código
- **Pantallas:** `examen`
- **Límite:** responder, dar señal y entregar el examen (sección 2)
- **Guarda:** `examen` (alta)
- **Declara a la base:** `usuario_tipo`: sistema · `usuario`: la cuenta del examen en línea
- **Responde:** `examen.resultado`, `solicitud.espera_liquidacion`
- **Correos:** G4
- **Rechazos propios:** `sin_derecho_examen`, `fecha_examen`, `sin_pase_de_lista`, `examen_sin_permiso`
- **Depende de:** P29, P161
- La calificación la calcula el servidor. Si aprueba, la base emite la acreditación con la fecha del examen, sin otra llamada; con parcialidades, queda aprobada. Al entregar se borra la sesión del examen.

### Personal: credenciales, reposiciones y acreditaciones

Entregar la credencial, reponerla y consultar o cancelar una acreditación.

#### `GET /personal/credenciales`

Credenciales por entregar y las que esperan a que la institución de gobierno liquide. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Administración del sistema (parámetro `perfiles_atienden`)
- **Pantallas:** `credenciales`
- **Devuelve:** `persona.renglon`, `solicitud.renglon`, `acreditacion.renglon`, `grupo.completo`, `inscripcion.basica`, `examen.resultado`, `documento.reenvio`, `parametro.publico`, `solicitud.espera_liquidacion`

#### `GET /personal/credenciales/:folio`

Entregar la credencial de una persona. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Administración del sistema (parámetro `perfiles_atienden`)
- **Pantallas:** `entregar`
- **Devuelve:** `persona.atencion`, `foto.estado`, `solicitud.renglon`, `acreditacion.renglon`, `examen.resultado`, `inscripcion.basica`, `grupo.completo`, `documento.revision`, `parametro.publico`, `dias.inhabiles`, `curso.reglas`, `acreditacion.entrega_deshecha_en`, `solicitud.espera_liquidacion`

#### `POST /personal/credenciales/:folio/emision`

Emitir la acreditación que esperaba a que la institución de gobierno liquidara. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Administración del sistema (parámetro `perfiles_atienden`)
- **Pantallas:** `entregar`
- **Comprueba que no haya cambiado:** solicitud: `estado` y `estado_desde`
- **Guarda:** `acreditacion` (alta)
- **Responde:** 201 con el número que asignó la base. `acreditacion.renglon`
- **Rechazos propios:** `solicitud_no_aprobada`, `renovacion_de_cancelada`
- Sólo con parcialidades (factura PPD), cuando Facturación confirma que se liquidaron, y con la fecha del día. Las demás las emite la base al registrar el examen aprobado.

#### `POST /personal/credenciales/:folio/entrega`

Registrar la entrega con la fotografía de la credencial y el comprobante firmado. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Administración del sistema (parámetro `perfiles_atienden`)
- **Pantallas:** `entregar`
- **Recibe:** archivos ya subidos: `foto_credencial`, `acuse_entrega`
- **Guarda:** `documento` (alta) · `acreditacion` (cambia entregada_en)
- **Responde:** `acreditacion.renglon`
- **Correos:** A1
- **Rechazos propios:** `sin_foto_credencial`, `sin_acuse_entrega`, `entrega_ya_registrada`, `entrega_futura`, `entrega_de_cancelada`, `carga_de_personal`
- La fotografía se guarda antes, con `PUT /archivos/:id`; las dos entran con la entrega.

#### `GET /personal/acreditaciones`

Consulta de acreditaciones, por páginas. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Dirección; Administración del sistema
- **Pantallas:** `acreditaciones`
- **Devuelve:** `persona.renglon`, `acreditacion.renglon`, `parametro.publico`, `acreditacion.situacion`
- Con `?buscar=`, `?tipo=`, `?situacion=` y `?desde=`; 50 por página.

#### `GET /personal/acreditaciones/:numero`

Una acreditación, con su historia. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Dirección; Administración del sistema
- **Pantallas:** `acreditacion`
- **Devuelve:** `persona.atencion`, `solicitud.minima`, `acreditacion.completa`, `reposicion.personal`, `factura.renglon`, `correccion.renglon`, `parametro.publico`, `acreditacion.situacion`, `acreditacion.entrega_deshecha_en`

#### `POST /personal/acreditaciones/:numero/cancelacion`

Cancelar una acreditación, con motivo y fundamento. Bloque 5.

- **Quién:** Dirección; Administración del sistema (parámetro `perfiles_cancelan_acreditacion`)
- **Pantallas:** `acreditacion`
- **Recibe:** formulario `acreditacion-cancelar`
- **Guarda:** `acreditacion` (cambia cancelacion_motivo, cancelacion_fundamento)
- **Responde:** `acreditacion.completa`
- **Correos:** A8, A8.renovada
- **Rechazos propios:** `cancelacion_sin_permiso`, `cancelacion_sin_motivo`, `cancelacion_sin_fundamento`, `cancelacion_no_vigente`, `acreditacion_ya_cancelada`

#### `POST /personal/acreditaciones/:numero/deshacer-entrega`

Deshacer una entrega registrada por error. Bloque 5.

- **Quién:** Dirección; Administración del sistema (parámetro `perfiles_reabren`)
- **Pantallas:** `acreditacion`
- **Recibe:** formulario `entrega-deshacer`
- **Comprueba que no haya cambiado:** acreditación: `entregada_en`
- **Guarda:** `acreditacion` (cambia entregada_en)
- **Declara a la base:** `motivo`: obligatorio
- **Responde:** `acreditacion.completa`
- **Correos:** C8.entrega
- **Rechazos propios:** `deshacer_entrega_sin_permiso`, `deshacer_entrega_sin_motivo`, `entrega_de_cancelada`, `entrega_con_reposicion`

#### `GET /personal/reposiciones`

Reposiciones por atender. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Administración del sistema (parámetro `perfiles_atienden`)
- **Pantallas:** `reposiciones`
- **Devuelve:** `persona.nombre`, `acreditacion.renglon`, `reposicion.personal`, `parametro.publico`

#### `GET /personal/reposiciones/:id`

Una reposición. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Administración del sistema (parámetro `perfiles_atienden`)
- **Pantallas:** `atender-reposicion`
- **Devuelve:** `persona.atencion`, `acreditacion.renglon`, `reposicion.personal`, `factura.renglon`, `cuota.vigente`, `parametro.publico`

#### `POST /personal/reposiciones/:id/revision`

Aceptar el acta o decir qué debe corregir. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Administración del sistema (parámetro `perfiles_atienden`)
- **Pantallas:** `atender-reposicion`
- **Recibe:** formulario `reposicion-acta`
- **Comprueba que no haya cambiado:** reposición: `estado` y `estado_desde`
- **Guarda:** `reposicion` (cambia estado, observacion)
- **Responde:** `reposicion.personal`
- **Correos:** A9.con_observaciones, A9.acta_aceptada
- **Rechazos propios:** `reposicion_de_personal`, `reposicion_solo_consulta`, `observaciones_vacias`, `transicion_reposicion`

#### `POST /personal/reposiciones/:id/entrega`

Entregar la credencial repuesta con su factura. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Administración del sistema (parámetro `perfiles_atienden`)
- **Pantallas:** `atender-reposicion`
- **Recibe:** formulario `reposicion-entrega`; archivos ya subidos: `factura_xml`
- **Comprueba que no haya cambiado:** reposición: `estado` y `estado_desde`
- **Guarda:** `factura` (alta) · `reposicion` (cambia estado, factura_id, credencial_devuelta)
- **Responde:** `reposicion.personal`
- **Correos:** A9.repuesta
- **Rechazos propios:** `sin_factura`, `sin_credencial_devuelta`, `factura_xml_invalido`, `factura_no_ingreso`, `factura_moneda`, `factura_sin_timbre`, `factura_emisor`, `folio_fiscal_repetido`, `factura_de_personal`, `devuelta_fuera_de_turno`

#### `POST /personal/reposiciones/:id/cancelacion`

Cancelar una reposición. Bloque 5.

- **Quién:** Atención de trámites (revisión y cotejo documental); Administración del sistema (parámetro `perfiles_atienden`)
- **Pantallas:** `atender-reposicion`
- **Recibe:** formulario `reposicion-cancelar`
- **Comprueba que no haya cambiado:** reposición: `estado` y `estado_desde`
- **Guarda:** `reposicion` (cambia estado, observacion)
- **Responde:** `reposicion.personal`
- **Correos:** A9.cancelada
- **Rechazos propios:** `reposicion_sin_motivo`, `transicion_reposicion`, `reposicion_solo_consulta`

### Personal: facturación

El XML se lee en la base; la pantalla solo adelanta lo que verá.

#### `GET /personal/facturacion`

Solicitudes por facturar y facturas ya cargadas. Bloque 5.

- **Quién:** Facturación; Administración del sistema
- **Pantallas:** `facturacion`
- **Devuelve:** `persona.renglon`, `solicitud.facturacion`, `factura.renglon`, `organizacion.nombre`, `acreditacion.renglon`, `reposicion.personal`, `solicitud.factura_en_cita`
- Lo pendiente es `apd.bandeja_facturacion`; lo cargado, por páginas.

#### `GET /personal/facturacion/:folio`

Una solicitud para cargarle su factura. Bloque 5.

- **Quién:** Facturación; Administración del sistema
- **Pantallas:** `factura`
- **Devuelve:** `persona.atencion`, `solicitud.completa`, `documento.revision`, `factura.renglon`, `organizacion.nombre`, `correccion.renglon`, `curso.reglas`, `parametro.publico`, `solicitud.factura_en_cita`
- De los documentos, solo la constancia de situación fiscal y la factura. Con las facturas de gobierno que todavía pueden amparar a esta persona.

#### `POST /personal/facturacion/:folio`

Cargar la factura (PDF y XML), o usar una de gobierno ya cargada. Bloque 5.

- **Quién:** Facturación; Administración del sistema
- **Pantallas:** `factura`
- **Recibe:** formulario `factura`; archivos ya subidos: `factura_pago`, `factura_xml`
- **Comprueba que no haya cambiado:** solicitud: `estado` y `factura_id`
- **Guarda:** `factura` (alta) · `documento` (alta) · `solicitud` (cambia factura_id)
- **Responde:** `factura.renglon`, `solicitud.renglon`
- **Correos:** F1
- **Rechazos propios:** `factura_xml_invalido`, `factura_no_ingreso`, `factura_moneda`, `factura_sin_timbre`, `factura_emisor`, `folio_fiscal_repetido`, `factura_retirada`, `factura_de_otro_pago`, `factura_generica`, `factura_publico_una`, `factura_compartida`, `factura_ppd`, `factura_insuficiente`, `factura_de_personal`

#### `POST /personal/facturacion/:folio/retiro`

Quitar una factura cargada por error. Bloque 5.

- **Quién:** Facturación; Administración del sistema
- **Pantallas:** `factura`
- **Recibe:** formulario `factura-quitar`
- **Comprueba que no haya cambiado:** solicitud: `factura_id`
- **Guarda:** `solicitud` (cambia factura_id)
- **Declara a la base:** `motivo`: obligatorio · `pedida_en`: error_personal
- **Responde:** `solicitud.renglon`
- **Correos:** C8.factura
- **Rechazos propios:** `factura_de_facturacion`, `quitar_factura_sin_motivo`

### Personal: material, configuración y catálogos

Todo cambio lleva motivo y queda en la bitácora con el valor anterior.

#### `GET /personal/material`

Material de estudio, publicado o no. Bloque 5.

- **Quién:** Instructores y Capacitación; Administración del sistema (parámetro `perfiles_material`)
- **Pantallas:** `material-personal`
- **Devuelve:** `material.personal`, `parametro.publico`

#### `POST /personal/material`

Agregar un material o reemplazar su archivo. Bloque 5.

- **Quién:** Instructores y Capacitación; Administración del sistema (parámetro `perfiles_material`)
- **Pantallas:** `material-personal`
- **Recibe:** formulario `material`; archivos ya subidos: `archivo`
- **Guarda:** `material_estudio` (alta)
- **Responde:** `material.personal`
- **Rechazos propios:** `material_de_capacitacion`, `archivo_grande`, `formato_no_admitido`

#### `PUT /personal/material/:id`

Editar sus datos, publicarlo o retirarlo. Bloque 5.

- **Quién:** Instructores y Capacitación; Administración del sistema (parámetro `perfiles_material`)
- **Pantallas:** `material-personal`
- **Recibe:** formulario `material`
- **Guarda:** `material_estudio` (cambia titulo, descripcion, edicion, tipo_acreditacion, temas, orden, publicado, vigente)
- **Responde:** `material.personal`
- **Rechazos propios:** `material_de_capacitacion`

#### `GET /personal/material/:id/archivo`

Ver un material sin publicar. Bloque 5.

- **Quién:** Instructores y Capacitación; Administración del sistema (parámetro `perfiles_material`)
- **Pantallas:** `material-personal`
- **Devuelve:** `material.personal`

#### `GET /personal/configuracion`

Los valores de operación, con su último cambio. Bloque 5.

- **Quién:** Instructores y Capacitación; Dirección; Administración del sistema
- **Pantallas:** `configuracion`
- **Devuelve:** `parametro.configuracion`, `curso.configuracion`, `cuota.vigente`, `reduccion.configuracion`, `dias.configuracion`, `falla.configuracion`, `configuracion_historial`
- Quién cambia cada valor lo dicen sus niveles; quien no lo cambia, lo lee.

#### `PUT /personal/configuracion/parametros/:clave`

Cambiar un valor. Bloque 5.

- **Quién:** Instructores y Capacitación; Administración del sistema
- **Pantallas:** `configuracion`
- **Recibe:** formulario `config-parametro`
- **Comprueba que no haya cambiado:** parámetro: `valor`
- **Guarda:** `parametro` (cambia valor)
- **Declara a la base:** `motivo`: obligatorio · `fundamento`: obligatorio en los plazos y umbrales de los lineamientos
- **Responde:** `parametro.configuracion`
- **Correos:** G2.lugar
- **Rechazos propios:** `parametro_no_editable`, `parametro_sin_permiso`, `parametro_sin_motivo`, `parametro_sin_fundamento`, `parametro_forma`, `parametro_horas`
- Capacitación cambia solo los horarios y lugares del curso y del examen. El lugar nuevo del curso o del examen se avisa a quienes tienen grupo confirmado o en curso.

#### `PUT /personal/configuracion/cursos/:tipo/:modalidad/cupos`

Cambiar los cupos de un curso. Bloque 5.

- **Quién:** Administración del sistema
- **Pantallas:** `configuracion`
- **Recibe:** formulario `config-cupo-curso`
- **Comprueba que no haya cambiado:** curso: `cupo_minimo` y `cupo_maximo`
- **Guarda:** `curso` (cambia cupo_minimo, cupo_maximo)
- **Declara a la base:** `motivo`: obligatorio · `fundamento`: obligatorio
- **Responde:** `curso.configuracion`
- **Rechazos propios:** `cupo_curso_sin_permiso`, `cupo_curso_sin_motivo`, `cupo_curso_sin_fundamento`

#### `PUT /personal/configuracion/dias-inhabiles/:fecha`

Agregar un día inhábil, o quitarlo (`activo: false`). Bloque 5.

- **Quién:** Administración del sistema
- **Pantallas:** `configuracion`
- **Recibe:** formulario `config-inhabil`
- **Comprueba que no haya cambiado:** día: si era inhábil
- **Guarda:** `dia_inhabil` (alta; cambia motivo, fundamento, activo)
- **Responde:** Además, las citas por atender y los grupos activos que ya había ese día, para moverlos. `dias.configuracion`
- **Rechazos propios:** `dia_inhabil_de_administracion`

#### `PUT /personal/configuracion/reducciones/:anio`

Registrar la reducción de la cuota de un año para el personal de la Secretaría, o corregirla con su motivo. Bloque 5.

- **Quién:** Administración del sistema
- **Pantallas:** `configuracion`
- **Recibe:** formulario `config-reduccion`
- **Comprueba que no haya cambiado:** reducción: `porcentaje`, `vigente_desde`, `vigente_hasta` y `oficio`
- **Guarda:** `reduccion_cuota` (alta; cambia porcentaje, vigente_desde, vigente_hasta, oficio)
- **Declara a la base:** `motivo`: obligatorio al corregir
- **Responde:** `reduccion.configuracion`
- **Rechazos propios:** `reduccion_de_administracion`, `reduccion_sin_oficio`, `reduccion_porcentaje`, `reduccion_vigencia`, `reduccion_pasada`, `reduccion_muy_lejana`, `reduccion_repetida`, `reduccion_otro_anio`, `reduccion_sin_motivo`

#### `GET /personal/configuracion/fallas/:fecha/alcance`

A cuántas personas ampliaría el plazo una falla de ese día, y hasta cuándo. Bloque 5.

- **Quién:** Administración del sistema
- **Pantallas:** `configuracion`
- **Devuelve:** Además, cuántas solicitudes vencían ese día y la fecha nueva; sin datos de personas. `falla.configuracion`

#### `POST /personal/configuracion/fallas`

Registrar un día de falla del sistema: amplía el plazo para corregir de quienes vencían ese día y les avisa. Bloque 5.

- **Quién:** Administración del sistema
- **Pantallas:** `configuracion`
- **Recibe:** formulario `config-falla`
- **Guarda:** `falla_sistema` (alta)
- **Responde:** `falla.configuracion`
- **Correos:** S11
- **Rechazos propios:** `falla_de_administracion`, `falla_futura`, `falla_en_inhabil`

#### `GET /personal/catalogos`

Empresas y carreras, con cuántas solicitudes las usan. Bloque 5.

- **Quién:** Administración del sistema
- **Pantallas:** `catalogos`
- **Devuelve:** Además, cuántas solicitudes usan cada una; sin datos de personas. `organizacion.lista`, `carrera.lista`, `configuracion_historial`

#### `PUT /personal/catalogos/:catalogo/:id`

Corregir el nombre, juntar con otra, clasificar u ocultar. Bloque 5.

- **Quién:** Administración del sistema
- **Pantallas:** `catalogos`
- **Comprueba que no haya cambiado:** `nombre`, `activa` y `fusionada_en`
- **Guarda:** `organizacion` (cambia tipo, nombre, activa, fusionada_en) · `carrera` (cambia nombre, grupo, activa, fusionada_en)
- **Declara a la base:** `motivo`: obligatorio
- **Responde:** `organizacion.lista`, `carrera.lista`
- **Rechazos propios:** `catalogo_sin_permiso`, `catalogo_sin_motivo`, `catalogo_ya_juntada`, `catalogo_juntar_y_corregir`, `catalogo_destino_no_valido`, `catalogo_nombre_en_uso`, `organizacion_sin_nombre`, `carrera_sin_nombre`

## 5. Campos que salen

Cada conjunto es lo más que una llamada puede devolver de esa tabla. Ampliar uno es una decisión: aquí se ve a quién le llega.

| Conjunto | Tabla | Campos |
|---|---|---|
| `persona.sesion` | `solicitante` | id, nombre, primer_apellido, segundo_apellido, estado |
| `persona.propia` | `solicitante` | id, curp, nombre, primer_apellido, segundo_apellido, sexo, correo, telefono, numero_expediente, estado |
| `persona.renglon` | `solicitante` | id, curp, nombre, primer_apellido, segundo_apellido, numero_expediente. *Para listas del personal: sin correo ni teléfono* |
| `persona.nombre` | `solicitante` | id, nombre, primer_apellido, segundo_apellido. *Para listas donde la CURP no hace falta* |
| `persona.atencion` | `solicitante` | id, curp, nombre, primer_apellido, segundo_apellido, correo, telefono, numero_expediente, estado, bloqueo_motivo. *Solo en la ficha de una persona, para atenderla* |
| `foto.estado` | `fotografia` | id, solicitante_id, estado, vigente, cargada_en, confirmada_en |
| `solicitud.propia` | `solicitud` | id, folio, solicitante_id, tipo_acreditacion, modalidad, adscripcion, organizacion_id, acreditacion_anterior_id, factura_con_datos, factura_id, nivel_estudios, carrera, carrera_tecnica, estatus_estudios, anios_experiencia, estado, estado_desde, creada_en, enviada_en, cita_en, pago_monto, pago_cuota, reduccion_porcentaje, pago_referencia, lista_para_curso_en, motivo_cierre |
| `solicitud.renglon` | `solicitud` | id, folio, solicitante_id, tipo_acreditacion, modalidad, adscripcion, organizacion_id, acreditacion_anterior_id, perfil_academico, factura_id, estado, estado_desde, enviada_en, cita_en, lista_para_curso_en |
| `solicitud.minima` | `solicitud` | id, folio, solicitante_id, tipo_acreditacion, modalidad, estado |
| `solicitud.comprobante` | `solicitud` | id, folio, solicitante_id, tipo_acreditacion, modalidad, estado, enviada_en, cita_en, pago_monto, pago_cuota, reduccion_porcentaje, pago_referencia, lista_para_curso_en, factura_id |
| `solicitud.facturacion` | `solicitud` | id, folio, solicitante_id, tipo_acreditacion, modalidad, adscripcion, organizacion_id, factura_con_datos, factura_id, pago_monto, pago_cuota, reduccion_porcentaje, estado, lista_para_curso_en |
| `solicitud.completa` | `solicitud` | id, folio, solicitante_id, tipo_acreditacion, modalidad, adscripcion, organizacion_id, acreditacion_anterior_id, factura_con_datos, factura_id, nivel_estudios, carrera, carrera_id, carrera_tecnica, estatus_estudios, perfil_academico, experiencia_minima, anios_experiencia, estado, estado_desde, creada_en, enviada_en, cita_en, pago_monto, pago_cuota, reduccion_porcentaje, reduccion_autorizada, reduccion_anio, pago_referencia, lista_para_curso_en, motivo_cierre, estado_antes_cierre, folio_origen |
| `documento.propio` | `documento` | id, solicitud_id, requisito, nombre_original, nombre_archivo, tipo_mime, tamano_bytes, estado, observacion, vigente, cargado_en |
| `documento.revision` | `documento` | id, solicitud_id, requisito, nombre_original, nombre_archivo, tipo_mime, tamano_bytes, estado, observacion, vigente, cargado_en, cargado_por, revisado_por, revisado_en |
| `documento.reenvio` | `documento` | solicitud_id, requisito, cargado_en, vigente. *Para saber en la bandeja quién ya corrigió* |
| `cita.propia` | `cita` | id, solicitud_id, programada_en, resultado, pausada_en, atendida_en, anulada |
| `cita.personal` | `cita` | id, solicitud_id, programada_en, resultado, observacion, pausada_en, atendida_por, atendida_en, anulada |
| `revision.propia` | `revision` | id, solicitud_id, resultado, observacion_general, revisada_en |
| `revision.personal` | `revision` | id, solicitud_id, resultado, observacion_general, revisor, revisada_en |
| `acreditacion.propia` | `acreditacion` | id, numero, solicitante_id, solicitud_id, tipo_acreditacion, emitida_en, vigente_desde, vence_en, entregada_en, cancelada_en, cancelacion_motivo, cancelacion_fundamento, origen |
| `acreditacion.renglon` | `acreditacion` | id, numero, solicitante_id, solicitud_id, tipo_acreditacion, emitida_en, vigente_desde, vence_en, entregada_en, cancelada_en, origen |
| `acreditacion.completa` | `acreditacion` | id, numero, solicitante_id, solicitud_id, tipo_acreditacion, emitida_en, vigente_desde, vence_en, entregada_en, cancelada_en, cancelacion_motivo, cancelacion_fundamento, cancelada_por, origen, folio_origen |
| `reposicion.propia` | `reposicion` | id, acreditacion_id, motivo, acta_nombre_original, acta_nombre_archivo, estado, estado_desde, observacion, solicitada_en, pago_monto, factura_id, repuesta_en |
| `reposicion.personal` | `reposicion` | id, acreditacion_id, motivo, acta_nombre_original, acta_nombre_archivo, acta_tipo_mime, acta_tamano_bytes, estado, estado_desde, observacion, solicitada_en, revisada_por, revisada_en, pago_monto, factura_id, repuesta_en, repuesta_por, credencial_devuelta |
| `factura.renglon` | `factura` | id, folio_fiscal, rfc_emisor, rfc_receptor, nombre_receptor, total, fecha_emision, metodo_pago, registrada_en |
| `grupo.propio` | `grupo` | id, folio, tipo_acreditacion, modalidad, integracion, organizacion_id, dias_duracion, dias_minimos_asistencia, calificacion_minima, sede, fecha_inicio, hora_entrada, examen_hora, curso_lugar, hora_salida, examen_lugar, estado, motivo_cancelacion |
| `grupo.completo` | `grupo` | id, folio, tipo_acreditacion, modalidad, integracion, organizacion_id, cupo_minimo, cupo_maximo, dias_duracion, dias_minimos_asistencia, calificacion_minima, instructor, sede, fecha_inicio, hora_entrada, examen_hora, curso_lugar, hora_salida, examen_lugar, estado, estado_desde, motivo_cancelacion, creado_en |
| `inscripcion.basica` | `inscripcion` | id, solicitud_id, grupo_id, activa, motivo_baja |
| `inscripcion.completa` | `inscripcion` | id, solicitud_id, grupo_id, activa, inscrita_en, baja_en, motivo_baja |
| `asistencia.basica` | `asistencia` | inscripcion_id, dia, asistio |
| `examen.resultado` | `examen` | inscripcion_id, presentado_en, calificacion |
| `curso.reglas` | `curso` | tipo_acreditacion, modalidad, nombre, dias_duracion, dias_minimos_asistencia, calificacion_minima, cupo_minimo, cupo_maximo, pago_concepto, pago_monto, pago_fundamento, pago_vigente_desde, activo |
| `curso.configuracion` | `curso` | tipo_acreditacion, modalidad, nombre, dias_duracion, dias_minimos_asistencia, calificacion_minima, cupo_minimo, cupo_maximo, pago_concepto, pago_monto, pago_fundamento, pago_vigente_desde, activo, actualizado_en |
| `cuota.vigente` | `cuota` | clave, concepto, monto, fundamento, vigente_desde |
| `requisito.publico` | `requisito` | clave, nombre, descripcion, forma, momento, enlace, enlace_texto, nombre_archivo, formatos, condicion, activo |
| `requisito.curso` | `requisito_curso` | tipo_acreditacion, modalidad, requisito, orden, obligatorio, nota |
| `organizacion.lista` | `organizacion` | id, tipo, clave, nombre, nombre_normalizado, activa, fusionada_en |
| `organizacion.nombre` | `organizacion` | id, tipo, nombre |
| `carrera.lista` | `carrera` | id, nombre, nombre_normalizado, grupo, activa, fusionada_en |
| `parametro.publico` | `parametro` | clave, valor. *Solo las claves que usa la pantalla. A la persona nunca le llegan las que empiezan con «perfiles_», «intentos_maximos» ni «factura_rfc_emisor»* |
| `parametro.configuracion` | `parametro` | clave, valor, descripcion, nombre, nivel, tema, tipo, actualizado_en, actualizado_por |
| `dias.inhabiles` | `dia_inhabil` | fecha, motivo, activo |
| `dias.configuracion` | `dia_inhabil` | fecha, motivo, fundamento, activo, registrado_por, actualizado_en |
| `ampliacion.propia` | `ampliacion_correccion` | falla_fecha, solicitud_id, observada_en, limite. *Hasta cuándo corrige quien vencía el día de una falla del sistema (P277)* |
| `reduccion.vigente` | `reduccion_cuota` | anio, porcentaje, vigente_desde, vigente_hasta. *La reducción anual de la cuota para el personal de la Secretaría que está vigente hoy, si la hay* |
| `reduccion.configuracion` | `reduccion_cuota` | anio, porcentaje, vigente_desde, vigente_hasta, oficio, actualizada_por, actualizada_en |
| `falla.configuracion` | `falla_sistema` | fecha, motivo, limite_nuevo, solicitudes_ampliadas, registrada_por, registrada_en |
| `correccion.propia` | `correccion` | solicitud_id, dato, corregida_en. *Solo qué se corrigió y cuándo* |
| `correccion.renglon` | `correccion` | id, solicitante_id, solicitud_id, dato, valor_anterior, valor_nuevo, motivo, pedida_en, corregida_por, perfil, corregida_en |
| `dato.corregible` | `dato_corregible` | clave, nombre, entidad, hasta, evidencia, activo |
| `material.personal` | `material_estudio` | id, clave, titulo, descripcion, edicion, tipo_acreditacion, temas, orden, publicado, nombre_archivo, tamano_bytes, paginas, vigente, cargado_en |
| `material.publicado` | `material_publicado` | id, clave, titulo, descripcion, edicion, tipo_acreditacion, temas, orden, nombre_archivo, tamano_bytes, paginas, cargado_en |
| `verificacion` | `verificacion_publica` | numero, nombre, tipo, emitida_en, vigente_desde, vence_en, situacion, cancelada_el |

**Nunca salen por la API:** `contrasena_hash`, `testigo_sha256`, `archivo_clave`, `acta_archivo_clave`, `sha256`, `acta_sha256`, `xml_sha256`, `intentos_fallidos`, `bloqueada_hasta`, `xml`. El XML de una factura solo sale en su propia descarga.

Datos que hoy calcula la versión de prueba y que calculará el servidor:

| Dato | De dónde sale |
|---|---|
| `solicitud.cotejo_pausa` | Datos de la pausa del día: sale de la cita con resultado «en_pausa» y de sus documentos con observación |
| `solicitud.cita_motivo` | Por qué hay una cita nueva: sale del resultado de la última cita cerrada (no se presentó, sin pago) |
| `solicitud.cita_anterior` | Fecha de la cita que se reprogramó: sale de la cita con resultado «reprogramada» |
| `solicitud.reprogramada_motivo` | Sale de la observación de la cita reprogramada |
| `solicitud.reabierta_motivo` | Sale de la corrección «estado_solicitud» más reciente |
| `solicitud.inasistencias` | Cuántas citas «no_se_presento» sin anular tiene la solicitud |
| `solicitud.cotejo_bloqueado` | Verdadero si la cuenta quedó bloqueada por identidad en esa cita |
| `solicitud.factura_en_cita` | Verdadero si pidió la factura a su nombre en la cita: sale de la corrección «factura» |
| `solicitud.organizacion_nombre` | Nombre de la organización de la solicitud |
| `cita.cierra` | Hora de fin de la pausa: el final del día en que se puso (`cita.pausada_en`), no el de la cita |
| `inscripcion.examen_suspendido` | Motivo y hora de la suspensión del examen, mientras no se dé otro código: sale de su registro de examen |
| `solicitud.espera_liquidacion` | La solicitud está aprobada y su factura es en parcialidades (PPD): la acreditación espera a que la institución de gobierno liquide |
| `acreditacion.entrega_deshecha_en` | Sale de la corrección «entrega» más reciente |
| `acreditacion.situacion` | Vigente, por vencer, vencida o cancelada: `apd.estado_acreditacion` |
| `configuracion_historial` | Renglones de la bitácora de parámetros, cupos, días inhábiles y catálogos: `en, entidad, id, accion, antes, destino, motivo, fundamento, por` |

## 6. Errores

### Del servidor

| Estado | Código | Cuándo |
|---|---|---|
| 400 | `JSON_INVALIDO` | El cuerpo no se puede leer |
| 400 | `DATOS_INVALIDOS` | Uno o más campos no pasan la segunda validación; `errores` dice cuáles |
| 400 | `CODIGO_INVALIDO` | El código no es, ya se usó o ya venció: un solo mensaje para los tres |
| 400 | `TIPO_NO_ADMITIDO` | El contenido del archivo no es del tipo que se pide |
| 401 | `SIN_SESION` | No hay sesión, o venció |
| 401 | `CREDENCIALES_INVALIDAS` | Toda entrada fallida |
| 403 | `SIN_PERMISO` | El perfil no tiene esta ruta |
| 404 | `NO_EXISTE` | No existe, o es de otra persona |
| 409 | `SESION_CAMBIO` | La página se abrió con otra cuenta |
| 409 | `CONFLICTO` | Lo que se decidía cambió desde que se abrió, o dos cambios se cruzaron y el reintento tampoco pudo guardar |
| 409 | `REPETIDO` | Ya existe, y no hay un código de la base que lo diga mejor |
| 409 | `CLAVE_DISTINTA` | La misma `Idempotency-Key` llega de la misma sesión con otra llamada u otro contenido |
| 409 | `ARCHIVO_DISTINTO` | Ese id ya tiene otro contenido |
| 409 | `ARCHIVO_FALTANTE` | El formulario cita un archivo que no llegó o ya se borró |
| 409 | `EXAMEN_CERRADO` | El examen ya se entregó, se suspendió o se acabó el tiempo |
| 413 | `MUY_GRANDE` | La petición o el archivo pasan del máximo |
| 429 | `DEMASIADOS_INTENTOS` | Se llegó a un límite de la sección 2; la cabecera `Retry-After` dice en cuántos segundos se puede volver a intentar |
| 500 | `ERROR_INTERNO` | Falla del sistema; el detalle queda en el registro del servidor |
| 503 | `SIN_SERVICIO` | La base no responde |

### De las reglas de la base, con su estado

Están los códigos de `db/apd/03-apd-reglas.sql`. Los de 500 significan que el servidor llamó mal a la base: la persona recibe
`ERROR_INTERNO` y el detalle queda en el registro. `cuenta_bloqueada_intentos` sale como `CREDENCIALES_INVALIDAS` y
`no_es_de_la_persona` como `NO_EXISTE`. En «Crea tu cuenta», `correo_registrado` no sale: la respuesta es la de siempre.

- **400** (92): `acta_requerida`, `acta_sin_cambio`, `adscripcion_no_coincide`, `ajuste_sin_motivo`, `anticipacion`, `archivo_grande`, `baja_sin_motivo`, `cancelacion_sin_fundamento`, `cancelacion_sin_motivo`, `carrera_sin_nombre`, `catalogo_destino_no_valido`, `catalogo_juntar_y_corregir`, `catalogo_sin_motivo`, `cita_en_fin_de_semana`, `cita_fuera_de_horario`, `cita_fuera_de_plazo`, `correccion_estudios_incompletos`, `correccion_sin_identidad`, `correccion_sin_motivo`, `correccion_sin_origen`, `cotejo_sin_documento`, `cotejo_sin_motivo`, `cupo_curso_sin_fundamento`, `cupo_curso_sin_motivo`, `cupo_fuera_de_rango`, `curp_sin_motivo`, `curso_en_fin_de_semana`, `curso_sin_motivo`, `dato_no_corregible`, `datos_para_confirmar`, `desbloqueo_sin_motivo`, `deshacer_entrega_sin_motivo`, `deterioro_sin_acta`, `dia_inexistente`, `entrega_futura`, `experiencia_insuficiente`, `factura_emisor`, `factura_generica`, `factura_insuficiente`, `factura_moneda`, `factura_no_ingreso`, `factura_ppd`, `factura_sin_timbre`, `factura_xml_invalido`, `falla_en_inhabil`, `falla_futura`, `falta_perfil`, `faltan_documentos`, `faltan_documentos_kobo`, `faltan_documentos_previos`, `faltan_estudios`, `folio_fiscal_repetido`, `formato_no_admitido`, `grupo_incompleto`, `grupo_sin_semana`, `hora_examen_fuera_de_horario`, `hora_fuera_de_horario`, `inicio_muy_lejano`, `menor_de_edad`, `monto_sin_fundamento`, `monto_sin_motivo`, `observaciones_vacias`, `organizacion_sin_nombre`, `parametro_forma`, `parametro_horas`, `parametro_sin_fundamento`, `parametro_sin_motivo`, `quitar_factura_sin_motivo`, `reabrir_sin_cita`, `reabrir_sin_motivo`, `rechazo_sin_motivo`, `reduccion_muy_lejana`, `reduccion_otro_anio`, `reduccion_pasada`, `reduccion_porcentaje`, `reduccion_sin_motivo`, `reduccion_sin_oficio`, `reduccion_vigencia`, `regresar_cotejo_sin_cita`, `regresar_cotejo_sin_motivo`, `reposicion_sin_motivo`, `reprogramar_sin_motivo`, `requisito_ajeno`, `requisito_sin_motivo`, `sin_acuse_entrega`, `sin_adscripcion`, `sin_cita`, `sin_constancia`, `sin_credencial_devuelta`, `sin_factura`, `sin_foto_credencial`, `sin_respuesta_factura`
- **401** (1): `cuenta_bloqueada_intentos`
- **403** (41): `ajuste_sin_permiso`, `avance_de_sistema`, `bloqueo_de_personal`, `cancelacion_sin_permiso`, `cancelar_sin_permiso`, `captura_de_personal`, `carga_de_personal`, `catalogo_sin_permiso`, `cierre_de_grupo`, `cierre_de_sistema`, `cita_de_personal`, `clasificacion_sin_permiso`, `confirmacion_sin_permiso`, `correccion_sin_permiso`, `cuota_de_personal`, `cupo_curso_sin_permiso`, `curso_sin_permiso`, `dato_de_la_secretaria`, `desbloqueo_sin_permiso`, `deshacer_entrega_sin_permiso`, `dia_inhabil_de_administracion`, `examen_sin_permiso`, `factura_de_facturacion`, `factura_de_personal`, `falla_de_administracion`, `foto_de_personal`, `grupos_sin_permiso`, `grupos_solo_lectura`, `instructor_sin_permiso`, `material_de_capacitacion`, `monto_de_personal`, `parametro_no_editable`, `parametro_sin_permiso`, `reabrir_sin_permiso`, `reduccion_de_administracion`, `regresar_cotejo_sin_permiso`, `reposicion_de_la_persona`, `reposicion_de_personal`, `reposicion_solo_consulta`, `requisito_sin_permiso`, `solicitud_de_la_persona`
- **404** (1): `no_es_de_la_persona`
- **409** (102): `acreditacion_ya_cancelada`, `acta_fuera_de_turno`, `anterior_no_corresponde`, `anterior_no_es_la_ultima`, `antes_de_inicio`, `asistencia_cerrada`, `baja_con_examen`, `bloqueo_por_identidad`, `calificacion_emitida`, `calificacion_fuera_de_plazo`, `cancelacion_no_vigente`, `cancelar_tras_cotejo`, `carga_fuera_de_turno`, `carrera_sin_clasificar`, `catalogo_nombre_en_uso`, `catalogo_ya_juntada`, `cita_abierta`, `cita_cerrada`, `cita_futura`, `cita_horario_lleno`, `cita_transicion`, `combinado_con_lugares`, `con_derecho_examen`, `correccion_con_grupo`, `correccion_factura_compartida`, `correccion_perfil_no_cumple`, `correccion_solo_observado`, `correo_cuenta_bloqueada`, `correo_registrado`, `correo_sin_cuenta`, `cotejo_sin_cita`, `cupo_fuera_de_integracion`, `cupo_maximo`, `cupo_minimo`, `curso_fijo`, `curso_inactivo`, `debe_renovar`, `devuelta_fuera_de_turno`, `dia_futuro`, `documento_sustituido`, `documentos_sin_aceptar`, `documentos_sin_cotejar`, `entrega_con_reposicion`, `entrega_de_cancelada`, `entrega_ya_registrada`, `factura_compartida`, `factura_de_otro_pago`, `factura_fuera_de_cita`, `factura_fuera_de_turno`, `factura_publico_una`, `factura_retirada`, `faltan_calificaciones`, `fecha_examen`, `foto_confirmada`, `foto_sin_confirmar`, `foto_sustituida`, `grupo_cerrado`, `grupo_no_en_curso`, `grupo_por_iniciar`, `grupo_propio_sin_gobierno`, `grupos_simultaneos`, `inscripcion_inactiva`, `otra_organizacion`, `otro_curso`, `pausa_vencida`, `perfil_no_cumple`, `persona_en_otro_curso`, `poda_menos_de_dos_anios`, `reabrir_con_otra_activa`, `reabrir_destino`, `reabrir_fuera_de_plazo`, `reabrir_sin_destino`, `rechazo_sin_causa`, `reduccion_fuera_de_turno`, `reduccion_no_aplica`, `reduccion_repetida`, `reduccion_sin_vigencia`, `renovacion_anticipada`, `renovacion_cancelada`, `renovacion_de_cancelada`, `renovacion_vencida`, `reposicion_en_curso`, `reposicion_no_vigente`, `reposicion_sin_entrega`, `reprogramacion_agotada`, `revision_fuera_de_turno`, `revision_ya_registrada`, `sigue_inscrita`, `sin_derecho_examen`, `sin_factura_grupo`, `sin_fotografia`, `sin_instructor`, `sin_pase_de_lista`, `sin_poda_vigente`, `solicitud_activa`, `solicitud_cerrada`, `solicitud_no_aprobada`, `solicitud_no_lista`, `solicitudes_del_dia`, `solo_pase_de_lista`, `transicion_invalida`, `transicion_reposicion`
- **500** (34): `acreditacion_inmutable`, `acreditacion_no_corresponde`, `alta_fuera_de_borrador`, `alta_fuera_de_integracion`, `bitacora_directa`, `calificacion_no_se_escribe`, `campo_inmutable`, `cita_fuera_de_turno`, `cita_sin_cancelacion`, `cita_sin_reprogramar`, `contexto_invalido`, `disparador_ajeno`, `documento_inmutable`, `emision_con_otra_fecha`, `entrega_al_emitir`, `expediente_fijo`, `factura_inmutable`, `foto_en_plazo`, `foto_inmutable`, `foto_vigente`, `inasistencia_anulada`, `inscripcion_inmutable`, `migracion_sin_permiso`, `migrada_con_serie`, `migrada_futura`, `migrada_sin_numero`, `parametro_inexistente`, `resultado_no_corresponde`, `revision_sin_responsable`, `simulacion_prohibida`, `sin_acreditacion`, `sin_examen`, `sin_inscripcion`, `sin_revision`

## 7. Tareas programadas y lo que se agrega

| Qué | Cuándo | Función de la base | Correos |
|---|---|---|---|
| Cerrar las pausas de cotejo que nadie retomó | cada noche | `apd.cerrar_pausas_vencidas()` | T2.con_observaciones, D2 |
| Empezar y concluir los grupos por fecha | cada madrugada | `apd.avanzar_grupos()` | G4 |
| Borrar las fotografías sustituidas | cada noche | `apd.depurar_fotografias()` | — |
| Cerrar lo que no se corrigió a tiempo | cada noche | Se agrega (hueco «cierre-correccion») | S4 |
| Encolar recordatorios y avisos de vencimiento | cada mañana | Se agrega (hueco «avisos-programados») | S3, T1, G3, A2, A3, A4, A5, A6, A7 |
| Borrar archivos que ningún formulario citó, claves de repetición y sesiones vencidas | cada noche | Se agrega (hueco «archivos-en-espera») | — |
| Borrar las cuentas nuevas cuyo correo nadie confirmó en 7 días (propuesta, P294) | cada noche | Se agrega (hueco «cuentas-sin-confirmar») | — |
| Recalcular calificaciones cuando se corrige la respuesta de una pregunta | a pedido | Se agrega (hueco «examen») | G4 |

Lo que se agrega en cada bloque, con su pendiente. No se construye aquí.

| Hueco | Qué se agrega | Para qué | Bloque | Pendiente |
|---|---|---|---|---|
| `archivos-en-espera` | Tabla de archivos recibidos | Ligar cada archivo con su sesión y su formulario, con su tamaño y su huella | 4 | P264 |
| `repeticion` | Tabla de claves de repetición (`Idempotency-Key`) | Contestar un reintento con la primera respuesta | 2 | P264 |
| `codigos` | Tabla de códigos de cuenta de `apd`, con la forma del módulo común del SIA | Guardar los códigos de las cuentas de este sistema | 3 | P265 |
| `codigo-correo` | Un tipo de código para confirmar un correo nuevo, que no sirva para crear ni restablecer la contraseña | Que la propia persona cambie su correo en «Mi perfil», si se confirma P55 | 3 | P55 |
| `cuentas-sin-confirmar` | Marca de cuenta por confirmar, y función que borra las que nadie confirmó | No conservar datos de quien no terminó su registro. Es una propuesta por aprobar: hoy ninguna cuenta se borra (R48). Nunca borra una cuenta del registro anterior ni una con algún trámite | 3 | P294 |
| `limites` | Conteo de peticiones por conexión, por cuenta y por sesión, y de archivos en espera | Aplicar los límites de la sección 2, con el módulo común del SIA si lo permite | 2 | P294 |
| `aviso-cuenta-existente` | Correo para quien ya tiene cuenta | Avisarle a su dueño cuando alguien pide una cuenta con sus datos. Se agrega a la lista de correos y a la autorización que se pide al SIA | 3 | P252 |
| `sesion-renovar` | Permiso para anotar el último uso de `sesion_solicitante` | Aplicar el cierre por falta de uso ya decidido | 3 | P253 |
| `la-revisa` | «La está revisando …» en la solicitud | Decir en la bandeja quién tiene abierta cada solicitud | 5 | P122 |
| `cierre-correccion` | Función que cierra la solicitud al vencer el plazo para corregir | Correrla cada noche, si la Dirección lo decide | 5 | P222 |
| `avisos-programados` | Registro de los avisos por fecha ya enviados | Mandar cada recordatorio una sola vez | 5 | P266 |
| `examen` | Tablas del examen en línea: banco de preguntas, códigos, respuestas, pausas y sus tres parámetros | Aplicar el examen desde el servidor | 6 | P267 |
| `esquemas` | Esquema de validación de «Corregir un dato», cupo y hora del examen de un grupo, catálogos, y fotografía y comprobante de la entrega | Generar de ahí la segunda validación, como en los demás formularios | 5 | P268 |
| `consultas-de-datos` | Registro de consultas de datos personales | Sumar las consultas a la bitácora de cambios | 5 | P269 |
| `costos` | Pantalla y llamada para cambiar los costos y las cuotas | La administración los cambia con motivo y publicación, como dice `docs/PROCESO-Y-REGLAS.md` | 5 | P270 |

## 8. En qué orden se construye y cómo se comprueba

| Bloque | Qué queda funcionando |
|---|---|
| 2. Esqueleto | El módulo en el SIA, su conexión a la base, los errores, la clave de repetición y las llamadas sin cuenta |
| 3. Cuentas | Crear la cuenta, entrar, salir y contraseña olvidada |
| 4. Trámite de la persona | Archivos, solicitud, correcciones, cancelar, reposición y «Mis trámites» |
| 5. Personal | Todas las pantallas del personal, salvo el examen |
| 6. Examen en línea | Códigos, preguntas, reloj y calificación |

De los bloques 2 a 5, los números son los del plan de mudanza; ahí el 6 es la carga del registro de Kobo, que no usa la API. El
examen puede ir en paralelo desde que termine el 5.

Cada bloque se da por bueno cuando:

- las pruebas del sitio pasan igual en los dos modos, con los mismos datos ficticios;
- por cada llamada se prueba sin sesión, con otra persona, con otro perfil, dos veces la misma clave y con algo que cambió
  mientras tanto;
- un código que la base agregue tiene su estado aquí (lo comprueba la herramienta).

## 9. Lo que falta que conteste el SIA

| Tema | Qué se necesita saber | Mientras tanto |
|---|---|---|
| Dirección | Dónde se publica la aplicación y bajo qué ruta va su API | Las rutas son relativas |
| Siglas | Si `apd` está libre | Se usa `apd` |
| Cuentas del personal (`cuentas-personal`) | Cómo se registran los seis perfiles de este sistema en las cuentas del SIA, cómo pide la API la cuenta y el perfil de quien entró, y de dónde sale la lista de personas instructoras | Seis perfiles, con los nombres de la sección 4 |
| Contraseña olvidada del personal | Si el SIA la va a tener o la restablece quien administra | No se ofrece en pantalla |
| Cuenta nueva (P25, P252) | Si la propia persona puede pedir el código de invitación | Se diseñó así |
| Límites (P294) | Si su módulo común cuenta por conexión, cuenta y sesión, y si las cifras de la sección 2 son compatibles con las suyas | Se marcan en cada llamada |
| Servidor web (P295) | Que integre el fragmento de `servidor-web/` y si alguna cabecera choca con las suyas | Fragmento escrito y probado con las pantallas |
| Correos | Permiso para que `apd` los encole, autorización de los que no son de cuentas y máximo por día | Se marcan en cada llamada |
| Archivos (P26, P28) | Máximo por petición, y espacio y carpeta para 10 a 20 GB al año | 5 MB por archivo; el material, por partes |
| Tareas programadas (P80) | Cómo se corren cada noche | Funciones listas en la base, salvo los huecos |
| Examen en línea (P29) | Si escribe la calificación por esta API | Se diseñó así |
| Revisión de archivos | Si hay antivirus para lo que llega de fuera | Tipo por contenido y lista corta de formatos |

## 10. Decisiones de Liber que toca este contrato

| Tema | Cómo está | Qué dice el contrato |
|---|---|---|
| Quién cambia el correo de una cuenta (P55) | Falta que lo confirme | Propuesta: lo cambia la persona y surte efecto al confirmarlo con un código que llega al correo nuevo, como dicen «Mi perfil» y los lineamientos (art. 71). Mientras el SIA no tenga ese código, solo cambia su teléfono. El correo de quien ya no puede entrar a él lo cambia el personal, con la persona presente (P242, 28/12/2026) |
| Contraseña después del código (P252) | Sigue lo que usa el SIA (24/12/2026); falta la confirmación del SIA y la maqueta de «Crea tu cuenta» | Se diseñó así |
