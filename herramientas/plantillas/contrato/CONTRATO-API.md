# Contrato entre las pantallas y el servidor (API de `apd`)

Generado por `herramientas/generar-contrato.mjs` (`npm run contrato`) desde `docs/contrato-api.json` y
`herramientas/plantillas/contrato/CONTRATO-API.md`: se edita ahí, no aquí. Versión {{VERSION}}.

**Qué es.** Lo que cada pantalla le pide al servidor y lo que el servidor le contesta. Es el bloque 1 de la mudanza al SIA:
define la conexión, no construye el servidor. Con esto, las pantallas y el servidor se pueden hacer por separado y embonar.

**Qué abarca.** {{CUENTAS}}. Cubre las pantallas del sitio, sus formularios y las acciones que hoy simula la versión de
prueba. La herramienta lo compara con la base, los formularios y las pantallas en cada prueba de GitHub: si alguno
cambia y el contrato no, la prueba falla y dice qué falta.

**Qué no trae.** Direcciones ni detalles del servidor del SIA. Los límites de la sección 2 son los que propone este sistema. Lo que depende del SIA está en la sección 9.

{{INDICE}}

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

{{LIMITES}}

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

{{CORREOS}}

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

{{RUTAS}}

## 5. Campos que salen

Cada conjunto es lo más que una llamada puede devolver de esa tabla. Ampliar uno es una decisión: aquí se ve a quién le llega.

{{VISTAS}}

**Nunca salen por la API:** {{NUNCA}}. El XML de una factura solo sale en su propia descarga.

Datos que hoy calcula la versión de prueba y que calculará el servidor:

{{DERIVADOS}}

## 6. Errores

### Del servidor

{{ERRORES_API}}

### De las reglas de la base, con su estado

Están los códigos de `db/apd/03-apd-reglas.sql`. Los de 500 significan que el servidor llamó mal a la base: la persona recibe
`ERROR_INTERNO` y el detalle queda en el registro. `cuenta_bloqueada_intentos` sale como `CREDENCIALES_INVALIDAS` y
`no_es_de_la_persona` como `NO_EXISTE`. En «Crea tu cuenta», `correo_registrado` no sale: la respuesta es la de siempre.

{{ERRORES_BASE}}

## 7. Tareas programadas y lo que se agrega

{{TAREAS}}

Lo que se agrega en cada bloque, con su pendiente. No se construye aquí.

{{HUECOS}}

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
