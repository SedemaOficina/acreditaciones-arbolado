# Bitácora del proyecto

Un renglón por bloque cerrado: qué se hizo, qué se verificó, qué se eliminó y por qué.

## 2026-10-14 · Bloque 1 · Apertura del proyecto (etapa 0)

**Hecho**
- Guía del SIA copiada; nueve decisiones del SIA y registro de decisiones del trámite con la fecha de cada una.
- Modelo de datos en `db/esquema.json` (16 tablas) con generador de SQL y documentación.
- Esquema `apd`: reglas en la base (estados de solicitud y grupo, vigencia calculada, cupos, asistencia,
  examen, folios, bitácora inmutable), catálogos iniciales y cuenta `apd_api` con permisos por columna.
- 47 personas ficticias que recorren el trámite completo como `apd_api`, con fechas simuladas.

**Verificado** en PostgreSQL 16, base desechable:
- Instalación completa en una transacción, sin errores.
- Carga de los ficticios como `apd_api`: cada paso pasó por las reglas.
- 54 de 54 pruebas de reglas y permisos, incluidas fechas movidas en cada límite de vigencia.
- Exportación reproducible: dos corridas producen el mismo `datos/ficticios.json` (misma suma sha256).
- La exportación no contiene contraseñas ni su resumen.

**Decisiones de diseño tomadas en el bloque** (no contradicen decisiones de Liber; se le informan):
- El proyecto no usa PostGIS ni `territorio`: la cuenta no recibe `territorio_lectura` (mínimo privilegio).
- Las personas del padrón de Kobo se migran como cuentas «sin activar», sin contraseña; se activan al
  registrarse con su CURP. [pendiente] cómo se comprueba que quien activa es la titular.
- Qué base es (producción o pruebas) lo dice la función `apd.entorno()`, no un parámetro: la aplicación
  podría cambiar un parámetro y simular la fecha en producción.
- Una solicitud nueva se rechaza si la persona tiene una acreditación del mismo tipo vigente o renovable.
  Deducido de «pasado el año se tramita como nueva». [pendiente] confirmar.
- La corrección de una calificación capturada por error no tiene camino todavía (el examen no se edita).
  [pendiente] definir el procedimiento con constancia.

**Eliminado**: el parámetro `entorno` de la tabla de parámetros, sustituido por `apd.entorno()` (motivo arriba).

## 2026-10-14 · Bloque 2 · Correcciones de la validación del mapa del trámite

Liber marcó 46 de las 48 reglas en el mapa del trámite: 25 correctas, 11 por corregir y 10 con duda.

**Corregido en la base**
- Cursos: 5 días los nuevos y 1 día las renovaciones; asistencia mínima provisional 4 de 5 y 1 de 1.
- Calificación mínima de poda: 8.0 (antes 7.0).
- La poda vigente del dictaminador se exige sólo al iniciar la solicitud; ya no al enviar ni al emitir.
- La acreditación de dictaminador sigue vigente hasta su fecha aunque venza la de poda.
- El instructor puede cambiar durante el curso, con constancia en la bitácora.
- La calificación guarda su origen (captura o examen en línea), para el examen en salón de cómputo.
- Documentos de hasta 5 MB. En renovaciones sólo son obligatorios la constancia fiscal y el pago.

**Verificado**: instalación limpia, ficticios regenerados como `apd_api`, 61 de 61 pruebas.

**Eliminado**: el parámetro `dictaminador_sigue_a_poda` y su lógica (la decisión R43 lo dejó sin uso); la
comprobación de poda vigente al enviar y al emitir.

## 2026-10-14 · Bloque 3 · Cierre de la etapa 0

- Confirmado: se mantiene la cita presencial de cotejo y pago (la Secretaría necesita expedientes físicos).
- Confirmada la asistencia mínima: 4 de 5 y 1 de 1 (ya estaba así en la base; sólo cambia el comentario).
- Sigue pendiente qué documentos carga en su primera renovación quien viene de Kobo sin archivos.
- Etapa 0 cerrada. Los pendientes abiertos no bloquean la etapa 1, que trabaja con datos ficticios.

## 2026-10-14 · Bloque 4 · Factura y número de expediente

- La factura del pago la emite la Secretaría en la cita y la carga su personal.
  La persona solicitante no puede cargarla. Sin factura, la solicitud no entra a la bandeja: no hay grupo ni fecha.
- Número de expediente físico `EXP-AAAA-NNNN` asignado por la base al concluir el cotejo, consecutivo y sin huecos.
- Cada documento registra quién lo cargó.

**Verificado**: 66 de 66 pruebas.

**Eliminado**: los campos `rfc_factura` y `razon_social_factura` (los datos fiscales están en la constancia y en
la factura; capturarlos era duplicar un dato personal sin uso propio) y el requisito «Pago de derechos»,
sustituido por la factura.

## 2026-10-14 · Bloque 5 · Segunda ronda de correcciones del mapa

Diez marcas nuevas de Liber; tres cambian decisiones del mismo día (se registran como sustituidas):
- Cupo de grupos: 5 a 25 (antes 10 a 25).
- Calificación mínima: 7.0 poda y 8.0 dictaminador (antes 8.0 y 9.0).
- Factura: sólo PDF; el personal vuelve a capturar RFC y razón social, más el folio fiscal (único).

Además: constancias de capacitación obligatorias en dictaminador nueva; en renovación se recarga lo que ya no
esté vigente; la corrección de CURP se verifica contra el documento.

**Verificado**: 70 de 70 pruebas.

**Eliminado**: el requisito «Factura (XML)» y el formato XML.

## 2026-10-14 · Bloque 6 · Etapa 1: pantallas de la persona solicitante

- Seis pantallas en `sitio/` con el Estándar de formularios del SIA v1.0.0 (copiado sin cambios): inicio,
  crear cuenta, entrar, mis trámites, solicitud por pasos y verificación pública. Datos ficticios; envío y
  acceso simulados. Detalle, configuración, validación en el servidor y lista de cierre en `docs/ETAPA-1-PANTALLAS.md`.
- La base valida la CURP con las mismas tres capas que el formulario (`apd.curp_valida`); CURP ficticias
  regeneradas en formato válido. Contraseña ficticia de 12 o más caracteres.
- Acreditación y modalidad en un solo campo `tramite`, para que el esquema del servidor aplique las mismas
  condiciones que el navegador.
- Seis hallazgos del estándar documentados para reportarlos a su repositorio.

**Verificado** (emulación en Chromium, 390 y 1280 px): 72 comprobaciones del sitio, axe-core sin hallazgos en
8 pantallas, 46 campos auditados, 13 casos de validación en el servidor, 71 de 71 pruebas de la base.
**Pendiente**: dispositivos y lectores de pantalla reales, Firefox y Safari.

**Eliminado**: los campos separados `tipo` y `modalidad` del formulario (sustituidos por `tramite`); la
contraseña ficticia `Prueba-2026`; las CURP ficticias con clave `PRUEB`.

## 2026-10-14 · Bloque 7 · Observaciones de Liber: expediente, pago, entrega, CURP y menú de pruebas

- **Expediente por persona**: una CURP, un expediente, para todos sus trámites; se abre en el primer cotejo
  (`apd.asignar_expediente`, SECURITY DEFINER). Se retiró de la solicitud.
- **Datos de pago** al validar con cita: concepto y monto por curso (monto pendiente de la Gaceta), referencia
  provisional (folio sin guiones) e instrucciones (pendientes de Finanzas). Se ven en «Mis trámites».
- **Firma de recibido**: requisito «Acuse de entrega firmado» (momento `entrega`), cargado por el personal; sin
  él la base no registra la entrega.
- **Cuenta**: se pide la fecha de nacimiento y la CURP se comprueba contra nombre, apellidos y fecha
  (`sitio/app/curp-nombre.js`, la misma regla en navegador y servidor). Las CURP ficticias se forman ahora del
  nombre ficticio. Activar una cuenta de Kobo exige además el nombre del registro.
- **Avisos**: «Mis trámites» dice el resultado del examen y cuándo y dónde recoger la acreditación.
- **Menú de pruebas** en todas las pantallas (sólo versión 0.N): entrar como cualquier persona ficticia,
  desactivar las obligatorias, llenar con datos ficticios, saltar de paso, simular fallos.
- Confirmados sin cambio: RFC lo captura el personal; factura → bandeja (no inscripción automática); 7/8;
  cupos 5–25; documentos de renovación.
- Mapa del trámite actualizado (versión 6): R01, R03, R18, R20, R21, R35, R40, R46 y la nueva R49.

**Verificado**: 77 de 77 pruebas de la base; 18 casos de validación en el servidor; 86 comprobaciones del sitio
en teléfono y escritorio, con accesibilidad (axe) sin hallazgos.

**Eliminado**: `solicitud.numero_expediente` y su restricción (pasa a `solicitante`); las CURP ficticias `XAXX…`.

## 2026-10-14 · Bloque 8 · Segundo apellido, CURP al momento, costo por curso y documento de pendientes

- **Sin segundo apellido**: la cuenta pregunta «¿Tienes segundo apellido?»; con «No», la CURP debe llevar X en
  las posiciones 3 y 15 (cruzada `curp-sin-segundo-apellido`). Nadie queda atrapado ni sin comprobar.
- **CURP que no marcaba error** (reporte de Liber, con la CURP escrita antes que la fecha): `app/cuenta.js`
  vuelve a validar la CURP al cambiar nombre, apellidos, fecha o la respuesta del segundo apellido.
- **Costo por curso configurable**: `curso.pago_monto` con `pago_fundamento` (publicación de la Gaceta) y
  `pago_vigente_desde`; sólo el personal lo cambia y queda en la bitácora. La solicitud guarda el monto que se
  le indicó al darle cita (`solicitud.pago_monto`). Montos ficticios distintos por curso y un cambio en la
  fecha de corte para mostrar que quien ya tenía cita conserva el suyo.
- **`docs/PENDIENTES.md`**: 45 pendientes numerados por responsable, y los resueltos.

**Verificado**: 82 de 82 pruebas de la base; 21 casos en el servidor; 92 comprobaciones del sitio.

## 2026-10-14 · Bloque 9 · Tablero de pendientes

- Los pendientes pasan a una sola fuente, `docs/pendientes.json`, con una recomendación en cada uno.
  `herramientas/generar-pendientes.mjs` genera `docs/PENDIENTES.md` y la página del tablero.
- Tablero «Pendientes del sistema» (artefacto privado de Liber): por pendiente, «Acepto la recomendación»,
  «Decido otra cosa», «Tengo duda» o «Ya está resuelto», con su respuesta; además, agregar pendientes nuevos.
  Las marcas viven en el guardado del artefacto (`pendientes_marcas`, `pendientes_nuevos`); al aplicarlas se
  actualiza `docs/pendientes.json` y se vuelve a generar todo.

**Verificado**: el tablero sin desborde a 390 y 1280 px, claro y oscuro, sin errores; una escritura, lectura y
borrado de prueba en su guardado.

## 2026-10-14 · Bloque 10 · Menos preguntas: segundo apellido y tipo de trámite

- Se quitó «¿Tienes segundo apellido?»: si el campo queda vacío, la CURP debe llevar X en su lugar. Lo indica
  un campo auxiliar que calcula la página (`sin_segundo_apellido`) y que el servidor calcula por su cuenta.
- La solicitud pregunta sólo la acreditación (poda y derribo o dictaminador técnico). Nueva o renovación se
  informa según el historial. El curso que corresponde va en el campo auxiliar `tramite`.
- Módulo propio `app/auxiliar.js` (contrato de módulos del estándar): el núcleo no lee controles ocultos.

**Verificado**: 21 casos en el servidor; 92 comprobaciones del sitio, accesibilidad sin hallazgos.

**Eliminado**: la pregunta «¿Tienes segundo apellido?» y la cruzada sobre su respuesta; el campo de cuatro
opciones «Trámite».

## 2026-10-14 · Bloque 11 · Versión de prueba dentro de Claude

- `herramientas/construir-artefacto.mjs` arma desde `sitio/` una copia para publicarse como artefacto «Acreditaciones
  de arbolado» (la página principal abre `inicio.html`, porque el artefacto reserva `index.html`). Se vuelve a
  publicar cada vez que se publica GitHub Pages.

## 2026-10-14 · Bloque 12 · Fotografía de la persona y credencial

- «Crea tu cuenta» pide una fotografía de frente, obligatoria (JPG o PNG, 5 MB; en el teléfono abre la cámara
  frontal). Sirve para reconocer a la persona en el cotejo, el curso y el examen.
- Base: tabla `apd.fotografia` (una vigente por persona; las anteriores se conservan). Sin fotografía no se
  envía una solicitud; sin fotografía confirmada por el personal no se concluye el cotejo; en el cotejo el
  personal puede tomar una nueva, que queda confirmada; ya confirmada, la persona no la cambia.
- Entrega: credencial y comprobante de recepción. Nuevo requisito `foto_credencial` (momento «entrega», sólo
  imagen), tomada en el lugar; con el comprobante firmado, condición para registrar la entrega. El requisito
  `acuse_entrega` se llama ahora «Comprobante de recepción firmado».
- Cada requisito declara sus formatos (`apd.requisito.formatos`); la base rechaza un formato no admitido.
- Textos: inicio, aviso de privacidad, cita (llevar identificación para confirmar la fotografía) y entrega.
- Menú de pruebas: «Llenar con datos ficticios» adjunta una fotografía ficticia dibujada en el navegador.
- Dos hallazgos para el estándar: `validar.mjs` y los campos de archivos (P46) y `aria-required` en la zona de
  carga (P47).

**Verificado**: 92 de 92 pruebas de la base; 23 casos en el servidor; 98 comprobaciones del sitio,
accesibilidad sin hallazgos; 50 campos correctos en el auditor.

## 2026-10-15 · Bloque 13 · Mayúsculas en la cuenta

- «Crea tu cuenta» escribe en mayúsculas el nombre, los apellidos y la CURP mientras la persona teclea,
  conservando el cursor (`app/cuenta.js`). Correo y contraseña no cambian.
- La base los guarda igual: `apd.mayusculas()` en el alta y en cada cambio de la persona, con acentos y Ñ
  aunque la configuración regional del servidor no sea española. Los datos ficticios quedan en mayúsculas.
- Documento aparte para corregir el Estándar de formularios: «Fallas del Estándar de formularios del SIA»
  (13 hallazgos, con dónde están, cómo se reproducen y qué corregir).

**Verificado**: 93 de 93 pruebas de la base; 23 casos en el servidor; 102 comprobaciones del sitio,
accesibilidad sin hallazgos.

## 2026-10-15 · Bloque 14 · Adscripción y nombre de los archivos

- «Organización con la que trabajas» se sustituye por la adscripción: Sí/No, tipo (empresa, consultoría o
  particular; dependencia de la Ciudad; alcaldía; dependencia federal) y la pregunta de cada tipo, con
  Dirección General si es la SEDEMA. «Otra» con su nombre en cada lista (módulo `otro` del estándar).
- Base: `solicitud.adscripcion`; `organizacion.tipo` con los cuatro tipos y `organizacion.clave`; catálogo inicial
  con las 16 alcaldías, SOBSE, SEDEMA y sus seis Direcciones Generales, PAOT y CFE. La institución debe ser del
  tipo elegido (`adscripcion_no_coincide`).
- Cada archivo se guarda como TIPO DE DOCUMENTO_NOMBRE COMPLETO.ext (`apd.nombre_de_archivo`), también la
  fotografía; el nombre original se conserva. La pantalla de documentos lo avisa con el nombre de la persona.
- Hallazgo para el estándar: las condiciones no se encadenan entre campos hermanos en el navegador (P52).

**Verificado**: 98 de 98 pruebas de la base; 33 casos en el servidor; 114 comprobaciones del sitio,
accesibilidad sin hallazgos; 59 campos correctos en el auditor.

## 2026-10-15 · Bloque 15 · «Mis datos», sexo y adscripción de la persona

- Pantalla nueva `datos.html` («Mis datos», enlazada en la cabecera de sesión): datos ligados a la CURP de sólo
  lectura y, editables, correo, teléfono, adscripción y la fotografía mientras no esté confirmada.
- La adscripción pasa a la persona: se pide al crear la cuenta y se cambia en «Mis datos»; la solicitud ya no la
  pregunta, muestra con cuál se enviará. «No, soy independiente» es explícito. Un solo fragmento
  (`herramientas/plantillas/adscripcion.html`) lo inserta `construir-sitio.mjs` en las dos pantallas.
- Sexo: se toma de la CURP (campo de sólo lectura en la cuenta; columna generada `solicitante.sexo` en la base).
- Base: `solicitante.adscripcion` y `organizacion_id` (obligatoria en cuentas activas; bitácora en cada cambio);
  la solicitud la copia al alta y al envío y la API ya no la edita.

**Verificado**: 102 de 102 pruebas de la base; 35 casos en el servidor; 131 comprobaciones del sitio,
accesibilidad sin hallazgos (también en «Mis datos»); 74 campos correctos en el auditor.

## 2026-10-15 · Bloque 16 · Documentos sólo en PDF y enlace a la CURP

- Lo que carga la persona en la solicitud se acepta sólo en PDF: `requisito.formatos` en la base, `data-extensiones`
  generado de ahí y la configuración del formulario. La pantalla sugiere convertir una foto con el escáner del
  teléfono. Las fotografías siguen siendo imagen.
- Enlace oficial para obtener la CURP (gob.mx/curp) en el requisito (columnas `enlace` y `enlace_texto`), en la
  lista de requisitos del inicio y en el campo CURP de «Crea tu cuenta»; se abre en otra pestaña y lo dice.

**Verificado**: 104 de 104 pruebas de la base; 36 casos en el servidor; 137 comprobaciones del sitio,
accesibilidad sin hallazgos.

## 2026-10-15 · Bloque 17 · Preguntas de opción como lista

- Se compararon cuatro estilos (tarjetas en rejilla, lista con botón de opción visible, botón de opción clásico
  y lista desplegable) en una página de prueba con los estilos reales. Liber eligió la lista (`opciones-lista` del
  estándar): una opción por renglón, con el círculo visible, en todas las preguntas, también el Sí/No.
- `app/apd.css` agrega el estado deshabilitado que esa variante no trae (P56).

**Verificado**: 137 comprobaciones del sitio, accesibilidad sin hallazgos; auditor de CSS y de campos correctos.

## 2026-10-15 · Bloque 18 · Datos internos y número de versión por publicación

- `data-interno`: el sexo (cuenta y «Mis datos») y los auxiliares `sin_segundo_apellido` y `tramite` no se muestran
  a la persona. En la versión de prueba (`app/pruebas.js` pone `.modo-pruebas`) salen en un recuadro amarillo
  con su nota («en producción no se muestra…») y, los auxiliares, con su valor al momento.
- `herramientas/nueva-version.mjs`, llamado por `publicar-sitio.sh`: sube 0.N → 0.N+1, actualiza el `?v=` de las
  páginas y anota en `docs/VERSIONES.md` el número, la fecha y qué cambió. La 0.2 es la primera con este esquema.

**Verificado**: 141 comprobaciones del sitio (también que en producción el sexo queda oculto), accesibilidad sin
hallazgos; auditor de CSS y de campos correctos.

## 2026-10-15 · Bloque 19 · Sólo los datos internos que se guardan

- «Sin segundo apellido» deja de mostrarse en la versión de prueba: no se guarda en la base. En amarillo quedan sólo
  los calculados que sí se guardan: el sexo y el curso que corresponde.

## 2026-10-15 · Bloque 20 · Adscripción ampliada y fichas de «Mis solicitudes»

- Adscripción: tipo «Institución educativa» (UNAM u otra con su nombre; `educativa` en la base y UNAM en el
  catálogo); el nombre de la empresa es un `combo` con las registradas que admite nombres nuevos; la Dirección General
  de la SEDEMA ya no tiene «otra área»; la alcaldía es una lista desplegable con las 16 en orden alfabético (el valor
  es la clave del catálogo). «Escríbela de nuevo» pasa a «Confirma tu contraseña».
- Documentos: en la versión de prueba, cada archivo cargado dice en amarillo «Se guardará como: CURP_…pdf», el
  mismo cálculo que `apd.nombre_de_archivo`.
- «Mis solicitudes»: «En revisión documental»; «Folio de la solicitud» y «Folio de la acreditación»; con grupo,
  «Preséntate el», «El curso termina el» y sede (sin duración ni folio de grupo al frente); acreditación emitida,
  folio, inicio y fin de vigencia, sin datos del curso; concepto, monto, referencia y hora de entrada «por confirmar»
  en amarillo.

**Verificado**: 106 casos de la base, esquemas del servidor, comprobaciones del sitio y accesibilidad sin hallazgos;
auditor de CSS y de campos correctos.

## 2026-10-15 · Bloque 21 · Perfil del dictaminador, nombres de archivo e identificadores

- Perfil en tres preguntas: último nivel de estudios; desde licenciatura, carrera (combo abierto con `apd.carrera`) y
  situación de los estudios. La base calcula `perfil_academico` y `experiencia_minima` (`apd.perfil_academico`) y, al
  enviar, rechaza `perfil_no_cumple` y `experiencia_insuficiente`. El navegador hace el mismo cálculo
  (`APD.perfilAcademico`): fija el mínimo del campo de experiencia, dice cuántos años se piden y avisa si no cumple. En
  pruebas, el perfil calculado se ve en amarillo.
- Nombres de archivo: la persona ve «Se guardará como: CURP_…pdf» bajo cada archivo y, en la revisión, el nombre nuevo
  con el archivo original debajo (`APD.nombreDeArchivo`, mismo cálculo que `apd.nombre_de_archivo`).
- «Número de expediente», «Número de acreditación» y «Fecha en que enviaste la solicitud».
- Hallazgo del estándar P61 (mínimo que depende de otra respuesta), anotado en el documento de fallas.

**Verificado**: 113 casos de la base, esquemas del servidor, comprobaciones del sitio y accesibilidad sin hallazgos;
auditor de CSS y de campos correctos.

## 2026-10-15 · Bloque 22 · Estudios también en poda

- «Tus estudios» en las dos acreditaciones: nivel y, desde licenciatura, carrera. En dictaminador, además, la situación
  del último grado (también en carrera técnica: en curso o trunca no cumple). La base pide nivel y carrera al enviar
  (`faltan_estudios`) y en poda no guarda situación ni perfil.
- La situación de los estudios tiene una sola condición (tipo = dictaminador): con dos condiciones anidadas el esquema
  del servidor sólo leía la más cercana y la exigía en poda (P38). Con nivel «ninguno», la base la descarta.

**Verificado**: 116 casos de la base, esquemas del servidor, comprobaciones del sitio y accesibilidad sin hallazgos;
auditor de CSS y de campos correctos.

## 2026-10-15 · Bloque 23 · Nivel en lista desplegable y situación del grado en los dos tipos

- El nivel de estudios es una lista desplegable (sin autocompletado). Carrera y situación del grado se preguntan sólo
  con licenciatura, maestría o doctorado, en poda y en dictaminador, y son obligatorias (`faltan_estudios`).
- Carrera técnica vuelve a no pedir situación: cuenta como «carrera técnica» (5 años).
- Ayudas: en poda los estudios son estadísticos; en dictaminador, requisito con la experiencia del apartado académico.

**Verificado**: 116 casos de la base, esquemas del servidor, comprobaciones del sitio y accesibilidad sin hallazgos;
auditor de CSS y de campos correctos.
- Sin catálogo de carreras afines (Liber): la carrera es abierta y la valida el personal; el catálogo inicial trae sólo las
  cuatro que nombran los lineamientos y la lista sugiere sólo las aceptadas. P59 resuelto; P62 (pantalla para
  clasificar carreras) para la etapa 2.
- Sin aviso de renombrado en los documentos (ni la nota ni «Se guardará como»); el nombre nuevo queda sólo en la revisión.
- Casilla obligatoria «Manifiesto bajo protesta de decir verdad…» antes del aviso de privacidad.

## 2026-10-15 · Bloque 24 · Sin constancias de capacitación; un solo PDF por requisito

- Fuera el requisito «Constancias de capacitación especializada» (dictaminador nueva y renovación): basta con los
  comprobantes de experiencia. Dictaminador nueva queda con 7 documentos.
- Comprobante de estudios y comprobantes de experiencia piden escanear todos los documentos en un solo PDF.
- Se quita de la ayuda del nivel de estudios la nota sobre poda y dictaminador.

## 2026-10-15 · Bloque 25 · Reglas del perfil confirmadas

- Posgrado en un área afín cuenta aunque la licenciatura sea de otra: «Ciencias Forestales» entra al catálogo como afín y
  la ayuda de la carrera pide escribir la del posgrado.
- Un perfil que no cumple ya no impide enviar: la base deja de rechazar con `perfil_no_cumple` y el formulario advierte
  (en ámbar) que la Secretaría lo revisará. P60 resuelto.
- Lo que decide el personal (carrera por clasificar o no cumple) pide 5 años de experiencia; sólo carrera principal o
  afín baja a 2. La indicación de escribir la carrera del posgrado sólo aparece con maestría o doctorado.

## 2026-10-15 · Bloque 26 · Inventario de textos para revisión

- `herramientas/inventario-textos.mjs` saca de las páginas (sin ejecutar scripts) cada texto visible con su pantalla,
  sección, tipo y la condición en que aparece; `herramientas/inventario-textos.py` le suma los textos que pintan los
  scripts según perfil y estado (lista curada), los mensajes de la base (`apd.error`) y los del Estándar que el
  sistema usa, y escribe `docs/textos/inventario-textos.xlsx` (hoja «Textos» con columnas para la corrección y el
  estado, y «Cómo revisar» con el avance por pantalla). `npm run textos` lo regenera.
- Primera versión: 528 textos de la versión de prueba 0.11. Señalado: inicio dice «en PDF o en foto» (sólo se acepta
  PDF) y cuatro textos de estado que nunca se muestran.

## 2026-10-16 · Bloque 27 · Estilo de los formularios

- Revisión de estilo de «Crea tu cuenta» con capturas antes y después (artefacto «Revisión de estilo»); aprobada por Liber.
- Cuenta: secciones Tus datos, Contacto, Tu adscripción, Contraseña y Antes de crear tu cuenta; nombre y apellidos en
  `.fila-3`, fecha y CURP en `.fila`; una ayuda por bloque; CURP sin ícono de ayuda; introducción más corta (−13 % de
  alto en escritorio). Adscripción (cuenta y Mis datos): Sí/No en línea. Solicitud: acreditación y situación de los
  estudios en línea; nivel de estudios con ancho medio. Entrar: tarjeta angosta.
- `app/apd.css`: `.ayuda-bloque`, `.opciones-en-linea`, `.control-medio`, `.tarjeta-angosta`, con tokens del estándar.
- Documento de fallas del estándar: sección «Segunda tanda» (P61 y S2-1 a S2-4).

**Verificado**: esquemas del servidor, comprobaciones del sitio y accesibilidad sin hallazgos; auditor de CSS y de
campos correctos.
- Adscripción: las opciones de «¿De qué tipo es?», dependencia de la Ciudad, dependencia federal e institución educativa
  en dos columnas (`.opciones-en-linea`); las preguntas siguen una debajo de otra porque dependen de la anterior. La lista
  de Direcciones Generales queda una por renglón por sus nombres largos.

## 2026-10-16 · Bloque 28 · Etapa 2: revisión documental del personal

- Maqueta aprobada por Liber (artefacto «Maqueta · Revisión documental», `maquetas/etapa2-revision/`) con sus ajustes:
  búsqueda y filtros, «Folio de la solicitud», filtros plegados en teléfono, rechazo de la carrera no afín y opción C.
- Base: estado `rechazada` (solicitud) y resultado `rechazada` (revisión) con motivo obligatorio; sólo por perfil de
  dictaminador que no cumple. No se valida con la carrera sin clasificar ni con un perfil que no cumple. La clasificación
  de carreras es del personal, queda en la bitácora y recalcula las solicitudes abiertas (P62). 10 casos nuevos de
  reglas (127).
- Ficticios: una solicitud reenviada con su corrección, un dictaminador con licenciatura trunca y uno rechazado.
- Sitio: `revision.html` (bandeja, con el módulo tabla del estándar) y `revisar.html` (revisión), en usted, con acceso
  simulado del personal (`app/personal.js`). La revisión es un formulario del estándar: los documentos y sus decisiones se
  generan del catálogo (`construir-sitio.mjs`), con auxiliares `perfil_revision`, `revisar_<requisito>` y `resultado`
  (una sola condición por campo, P38). Rechazar pide confirmación (`FormKit.confirma`). «Mis trámites» muestra la
  solicitud rechazada con su motivo.
- Esquema del servidor de la revisión con 14 casos (61 en total); 265 comprobaciones del sitio, con accesibilidad de
  la bandeja, la revisión, la revisión con errores y el rechazo.

## 2026-10-16 · Bloque 29 · Visor de documentos de la revisión

- Pedido de Liber: ver todas las hojas del documento al revisar; el módulo del personal se usa casi siempre en computadora.
- `app/visor.js` con pdf.js 4.10.38 (`pdfjs-dist` fijado en package.json; `construir-sitio.mjs` copia la biblioteca, su
  trabajador y las fuentes estándar a `sitio/vendor/pdfjs/`, sin CDN). Todas las hojas una debajo de otra, «Hoja N de M»,
  acercar/alejar, ajustar al ancho, girar y abrir en otra pestaña. En computadora (≥1024 px) queda fijo a la derecha y abre
  de entrada el primer documento sin quitar el foco; en pantalla chica es un diálogo a pantalla completa (Escape devuelve
  el foco a «Ver documento»). El documento que se ve se señala en la lista.
- `herramientas/documentos-ficticios.py`: un PDF ficticio por requisito, de 1 a 5 hojas (`datos/documentos/`).
- 273 comprobaciones del sitio (8 nuevas del visor) y accesibilidad con el visor abierto, sin hallazgos.

## 2026-10-16 · Bloque 30 · Sede única: Vivero Nezahualcóyotl

- Decisión de Liber: la cita, el curso y la entrega son siempre en el Vivero Nezahualcóyotl.
- Base: parámetros `sede` y `sede_direccion` (la dirección queda «[pendiente]»); `entrega_lugar` sólo guarda días y horario;
  un grupo nuevo toma la sede sola (caso de reglas nuevo, 128).
- Revisión: se quitó la lista «Lugar de la cita»; la pantalla dice que la cita es en el Vivero. «Mis trámites»: lugar de la
  cita, sede del curso y dónde recoger la acreditación, con la dirección en amarillo «por confirmar».
- Esquema del servidor sin `cita_sede`; 275 comprobaciones del sitio.

## 2026-10-16 · Bloque 31 · Avanzar al siguiente documento al aceptar

- Pedido de Liber: al aceptar un documento, el visor cambia al siguiente. `app/revisar.js` busca el siguiente documento sin
  decidir (y vuelve al principio si quedó alguno atrás), lo abre en el visor en computadora, lo trae a la vista en la lista
  y lo anuncia al lector de pantalla; con todo decidido, baja al resultado. No mueve el foco ni avanza al observar, ni con
  las marcas que pone la página (opción C). Comprobación nueva en el sitio (276).

## 2026-10-16 · Bloque 32 · Documentos reales en la prueba, sin servidor

- Pedido de Liber: cargar un documento real en la prueba y verlo en la revisión aunque no haya servidor.
- `app/archivos-prueba.js` (IndexedDB, sólo en este navegador): al enviar o reenviar una solicitud se guardan sus archivos y
  un resumen (persona, estudios, curso). `APD_PERSONAL.datosConPrueba` los suma a los ficticios con la forma de la base: una
  solicitud nueva entra a la bandeja como enviada; un reenvío vuelve a revisión con lo corregido como carga vigente.
- Revisión: el visor abre el archivo real (enlace del navegador) con su nombre original; la nota dice si es el archivo
  cargado o el ficticio. Solicitud: aviso en el paso de documentos. Menú de pruebas: «Borrar los documentos de prueba».
- Comprobación de punta a punta en teléfono y escritorio: se envía un dictaminador con un PDF de tres hojas, llega a la
  bandeja señalado y el visor lo muestra (280 comprobaciones).

## 2026-10-16 · Bloque 33 · Fecha de nacimiento escrita, sin calendario

- Pedido de Liber: la fecha de nacimiento se escribe sin abrir calendario.
- Formato propio `fecha-dma` (`app/fecha-dma.js`): acepta día/mes/año con `/`, `-`, `.` o espacio, o los ocho dígitos
  juntos, y lo deja como 23/07/1985; exige fecha real, no posterior a hoy (hora de la Ciudad de México) y año desde 1900.
  Cruzada `curp-fecha-dma` contra la fecha de la CURP. Campo de texto con teclado numérico y `autocomplete="bday"`.
- Se carga en el navegador y en Node: el esquema del servidor valida igual. La API (etapa 3) la convierte a fecha
  (`APD_FECHA.iso`) antes de guardarla. Hallazgo del estándar: P70.
- Comprobaciones nuevas: el campo ya no es de calendario, «30121999» queda «30/12/1999», «31/02/1999» se rechaza (286).

## 2026-10-16 · Bloque 34 · Comprobante de domicilio

- Decisión de Liber: al emitir los lineamientos no se pide el comprobante de domicilio (no se utiliza); hoy la norma lo
  exige, así que el sistema lo sigue pidiendo. P03, DECISIONES (corrección 13) y mapa (R13) actualizados.

## 2026-10-16 · Bloque 35 · Fecha de nacimiento con escritura guiada

- Liber: el campo de fecha del navegador estaba bien por cómo se escribía (dd/mm/aaaa, pasando solo al mes y al año);
  lo que sobraba era el calendario.
- `app/fecha-dma.js`: escritura guiada en el navegador. Al completar el día o el mes pone la diagonal y pasa al siguiente;
  un primer dígito que no puede iniciar un día (4 a 9) o un mes (2 a 9) se completa con cero; una diagonal tras un solo
  dígito lo cierra. Al borrar o al editar en medio no reacomoda nada. Funciona igual en teléfono (teclado numérico, sin
  diagonal) y en computadora. El campo muestra «dd/mm/aaaa» como guía; la etiqueta y la ayuda siguen aparte.
- Comprobaciones nuevas: «3012» + «1999» tecleados dan 30/12/1999; «4» da 04/; borrar no reacomoda.

## 2026-10-16 · Bloque 36 · Menú de pruebas reorganizado

- Liber: el menú repetía cosas y confundía. Maqueta (`maquetas/menu-pruebas/`) con lo que confundía y la propuesta;
  aprobada.
- `app/pruebas.js` en cinco bloques: estás como · en esta pantalla · entrar como · ir a otra pantalla · ajustes de la
  prueba. «En esta pantalla» sólo ofrece lo que aplica (la bandeja del personal ya no ofrece llenar ni simular el envío).
- `app/casos-prueba.js`: 20 casos con nombre en cinco grupos, más el personal; cada uno busca su persona en los ficticios.
  Lo usan «Entrar como» y, en «Entrar», «Llenar CURP y contraseña».
- «Entrar» pierde la caja de personas de ejemplo (`app/entrar.js` sólo pone la contraseña). Las CURP del registro anterior
  pasan al menú de «Crear cuenta»: «Llenar con su CURP».
- «Empezar de cero»: cierra la sesión, borra lo guardado en la pestaña (`apd.*`) y en IndexedDB, y lleva al inicio.
- `archivos-prueba.js` y `casos-prueba.js` se cargan en todas las páginas, junto a `pruebas.js`.
- Comprobaciones nuevas: orden de los bloques, todos los casos con persona, entrar con un caso desde «Entrar», el personal
  sin «En esta pantalla», «Empezar de cero», cuenta del registro anterior desde el menú; axe con el menú abierto en tres
  pantallas (311 comprobaciones).

## 2026-10-17 · Bloque 37 · Mi perfil, carrera técnica, carga de archivos y botones

- Direcciones Generales de la SEDEMA en el orden de Liber (fragmento `herramientas/plantillas/adscripcion.html`).
- Carrera técnica: campo `carrera_tecnica` (texto libre, obligatorio con nivel técnico). Base: columna nueva, la regla
  `solicitud_perfil` la limpia y la descarta con otro nivel, `comprobar_envio` la exige, permiso de actualización y
  `solicitud_cerrada` la protegen; no entra a `apd.carrera` (130 casos de reglas). Ficticios con «Técnico en jardinería» y
  «Técnico forestal». Revisión del personal la muestra como carrera.
- Ayuda de «¿Qué carrera estudiaste?»: sólo «Al escribir te sugerimos las ya registradas».
- «Mi perfil» (`datos.html`, `app/datos.js`, `app/config-datos.js`): cabeza con fotografía (o iniciales), nombre y estado de la
  fotografía; datos de identidad de sólo lectura; contacto y adscripción escritos, cada uno con «Editar» que abre su
  formulario (`form-contacto`, `form-adscripcion`, `form-foto`, arranque manual); «Cancelar»; al guardar, la vista se
  actualiza y lo dice. Esquemas del servidor por parte: `perfil-contacto.json`, `perfil-adscripcion.json`, `perfil-foto.json`.
  La fotografía de la cuenta se guarda en IndexedDB (`archivos-prueba.js`, almacén `fotos`) y se ve en el perfil.
- Carga de archivos (`app/archivos-lleno.js`): con el máximo cargado se oculta «Elegir archivo»; «Un archivo de hasta 5 MB».
  Hallazgo P71.
- Botones: comprobación automática de aire en cada captura de `probar-sitio.mjs`; acuses con `.acuse-acciones` y relleno
  lateral; «Editar» parejo en la revisión antes de enviar. Hallazgo P72.
- Bandeja: lo enviado en este navegador va primero y con la fecha simulada.

## 2026-10-17 · Bloque 38 · Mostrar la contraseña

- Pedido de Liber: botón para ver la contraseña. `app/ver-contrasena.js`: «Mostrar» / «Ocultar» dentro del campo
  (aria-pressed, nombre accesible), en «Crear cuenta» y «Entrar»; al enviar se vuelve a ocultar. El envoltorio
  `.contrasena-caja` ocupa el renglón del control para que contraseña y confirmación sigan a la misma altura.
  Hallazgo del estándar: P73. Comprobaciones nuevas en el sitio.
- «Mi perfil»: la adscripción se lee en un renglón a todo lo ancho, directo: «Eres independiente.» o «Alcaldía: Tlalpan.».

## 2026-10-17 · Bloque 39 · Días para vencer y recorrido de prueba guardado en el navegador

- Días para vencer: `APD.hoy`, `APD.diasParaVencer` y `APD.textoVence` (apd.js). «Mis trámites» y la verificación
  pública dicen «Faltan N días», «Vence hoy» o «Venció hace N días». En la prueba, hoy = fecha simulada (fecha_corte);
  con la API, el día real.
- Pedido de Liber: que el recorrido completo de la prueba se guarde aunque sea en el navegador. Antes la sesión y la
  cuenta nueva vivían en la pestaña (sessionStorage) y se perdían al abrir otra.
  - `app/archivos-prueba.js`: almacenes nuevos `cuentas` (por CURP; la contraseña sólo como resumen SHA-256) y cambios de
    perfil (localStorage `apd.perfiles`); `mezcla(datos)` suma cuentas, perfiles, solicitudes y documentos a los ficticios.
  - `APD.cargar()` aplica la mezcla en cada llamada: todas las pantallas ven lo mismo. Sesión y revisiones en localStorage.
  - «Crear cuenta» guarda la cuenta; «Entrar» acepta su propia contraseña; «Mi perfil» guarda por persona; la solicitud
    ya no se guarda en la sesión (folio con lo ya guardado) y conserva la acreditación que renueva.
  - Menú de pruebas: «Persona nueva» crea una cuenta de prueba; «Lo guardado» cuenta cuentas, solicitudes, fotografías y
    revisiones; «Empezar de cero» borra también localStorage.
  - Revisión del personal: fotografía de la persona junto a sus datos; en renovaciones, aviso de que sólo la constancia
    fiscal es obligatoria (duda de Liber: «sólo aparece la constancia»).
- Prueba nueva de punta a punta en otras pestañas: crear cuenta con foto, volver a entrar con su contraseña, enviar con
  documentos reales y verla primero en la bandeja, con sus 4 documentos y su fotografía.

## 2026-10-17 · Bloque 40 · Revisión: seguir después de observar y el resultado llega a la persona

- «Listo, ir al siguiente» bajo cada observación (generado en `construir-sitio.mjs`); `revisar.js` comparte `avanza()` con
  el avance al aceptar; sin observación escrita, enfoca el texto y lo anuncia.
- Al registrar, el visor se cierra y la confirmación se trae a la vista (antes quedaba hasta abajo, debajo del visor).
- `archivos-prueba.js` (`mezcla`) aplica las revisiones guardadas: estado, documentos aceptados u observados con su texto,
  cita o motivo de rechazo, y un registro en `revision` (la vuelta cuenta). Si la persona reenvía después, sigue enviada.
  El tiempo real se comprime al pasar de la fecha simulada para conservar el orden envío → revisión → reenvío.
- Bandeja: sólo lo que está enviado; «Revisadas en esta prueba» con su resultado y su estado actual.
- Prueba de punta a punta ampliada: el personal observa un documento, registra, la revisada sale de la bandeja y la
  persona ve «Con observaciones» con qué corregir (411 comprobaciones).

## 2026-10-17 · Bloque 41 · Ubicarse en el trámite; fotografía y entrega el día del examen

- Menú de pruebas: «Fase N de 7» de la pantalla (en «Mis trámites», según la solicitud de la persona) y enlace al mapa del
  trámite («quién hace qué, fase por fase»), en otra pestaña.
- Decisiones de Liber: la fotografía del perfil sólo identifica y sirve para comprobar en el cotejo que es la misma persona;
  la credencial se entrega el mismo día del examen (calificación al momento en computadora) y ahí se toma su fotografía.
  Inicio, mapa (R34, R40, R51, pasos 14 y 16), P10 y la maqueta de cotejo actualizados.
- Maqueta de cotejo: tabla con el módulo «tabla» del estándar; «¿Es la misma persona de la fotografía?»; quinta propuesta
  para decidir (si no es la persona).

## 2026-10-17 · Bloque 42 · Ubicación siempre a la vista y decisiones del cotejo

- Pedido de Liber: la ubicación no en el menú sino siempre en pantalla. `pruebas.js` pone bajo la franja de la versión de
  prueba «Pantalla · Fase N de 7 · Ver el mapa del trámite» (sólo en la versión de prueba).
- Decisiones del cotejo (aprobadas con la maqueta): inasistencia → una cita nueva, a la segunda se cierra; sin pago → otra
  cita con el mismo monto; documento que no coincide → pausa para cargar el correcto ese día, o con observaciones; no es la
  persona → no se atiende y se bloquea la cuenta; un solo perfil «revisión y cotejo» (P27).

## 2026-10-17 · Bloque 43 · Citas de cotejo

- Personal: «Citas de cotejo» (`citas.html`): agenda por día con su situación, día anterior y siguiente, búsqueda por
  nombre, CURP, folio o expediente en todos los días. «Atender una cita de cotejo» (`cotejo.html`): llegada, identidad y
  fotografía (confirmar, tomar otra o no es la persona), cotejo de cada documento contra lo que cargó (visor a la derecha),
  pago y factura (PDF, RFC, razón social y folio fiscal). La acción principal cambia con el resultado; cerrar la solicitud
  y no atender piden confirmación. Al terminar: expediente y «Atender la siguiente».
- Persona: «Cita en pausa» en «Mis trámites» con lo que no coincidió y «Cargar el documento correcto» (`corregir.html`),
  que pide sólo ese documento; avisos de cita nueva (inasistencia o sin pago) y de cierre por segunda inasistencia; al
  entrar, aviso de cuenta bloqueada.
- Prueba guardada: el recorrido completo en el navegador, en el orden en que pasó (envíos, revisiones, citas,
  correcciones): `archivos-prueba.js` lo aplica como línea de tiempo. Las revisiones guardan su historial (una solicitud
  reenviada se vuelve a revisar). Perfil ficticio «revisión y cotejo».
- Base: tabla `apd.cita`, columna `solicitante.bloqueo_motivo`, parámetro `inasistencias_cotejo_maximas`, reglas de la cita
  (pausa del mismo día, inasistencias, bloqueo), carga en pausa y `apd.cerrar_pausas_vencidas()`. 151 casos de reglas.
- Formato propio `folio-fiscal` (UUID de la factura). Esquemas `cotejo.json` y `corregir.json` con 19 casos.
- Hallazgo del estándar: `esquema-desde-html` sólo lee condiciones en `div[data-si]`; en una `section` el servidor no
  la ve (se envolvieron en `div`).
- Pendientes nuevos: P79 (aviso a la Dirección y desbloqueo) y P80 (tarea nocturna de pausas).
- Correcciones: la persona al azar del menú de pruebas nacida desde 2000 llevaba un dígito en la posición 17 de su CURP
  (ahora una letra; la prueba fallaba de vez en cuando); si lo guardado en el navegador no se puede aplicar, queda un aviso
  en la consola y las pruebas lo detectan.

## 2026-10-17 · Bloque 44 · «Mi contraseña está mal» en la prueba

- Reporte de Liber: creó su cuenta y al entrar le dijo que la CURP o la contraseña no coinciden. El código funciona (se
  reprodujo crear y entrar con una contraseña de 12 dígitos en el mismo navegador): las cuentas de la prueba se guardan
  sólo en el navegador y la dirección donde se crean, y el sitio publicado y la vista dentro de Claude son lugares
  distintos.
- Entrar (sólo en la prueba): si la CURP no tiene cuenta en ese navegador, lo dice y explica por qué; con contraseña
  equivocada el mensaje sigue siendo el general (en el SIA siempre es el general).
- Crear cuenta: si el navegador no deja guardarla (modo privado, almacenamiento bloqueado), lo avisa en lugar de dar la
  cuenta por creada.

## 2026-10-17 · Bloque 45 · Un correo, una cuenta; sin fotografía nueva en la cita; avisos por correo

- Pedido de Liber: el correo no se repite. «Crear cuenta» y «Mi perfil» rechazan el de otra cuenta activa y lo marcan en
  el campo (APD.correoEnUso, APD.pintaErrores); la base, con `apd.comprobar_correo` (`correo_registrado`) y el índice
  `solicitante_correo_uk`. Las personas de prueba tienen cada una su correo ficticio. 156 casos de reglas.
- Pedido de Liber: en el cotejo se quita «Es la misma persona, pero no se le reconoce en la fotografía» (tomar otra
  fotografía). Quedan «Sí, es la misma persona» y «No es la persona». «Mis trámites» ya no dice que ahí le toman otra.
- Liber descubrió que sin correo transaccional la única forma de enterarse de la cita es entrar a su perfil: catálogo de
  avisos en `docs/AVISOS-POR-CORREO.md` (incluido el resultado de la cita), ligado a P23.
- «Mi perfil»: «Cancelar» después de un envío fallido no respondía al primer clic (el aviso del núcleo se ocultaba y el
  botón subía): P87. Pendiente P86: actualizar al estándar 1.1.0, que pinta los errores del servidor.

## 2026-10-17 · Bloque 46 · Prototipo del examen en línea (PILARES)

- Pedido de Liber: prototipo del examen en línea para el salón de cómputo del PILARES Vivero Nezahualcóyotl (el curso,
  en el aula del Vivero; el examen, a unos metros). Insumo: el cuadernillo de poda de entonces, ya reemplazado por el
  vigente (bloque 54); el banco con clave queda fuera del repositorio (P85).
- Persona (`examen.html`, sin cuenta): código de un solo uso → ¿eres tú? → instrucciones → una pregunta por pantalla con
  reloj, avance, mapa y marca para revisar → revisar y enviar (confirmación) → calificación y qué sigue (aprobado: la
  credencial ese día; no aprobado: solicitud nueva). Recargar o cambiar de computadora vuelve al examen; tiempo agotado
  envía solo; suspensión y código repuesto se ven al momento.
- Quien aplica (`aplicar.html`, perfil simulado «instructor»): asistencia y derecho a examen, generar códigos, avance al
  momento, reponer código, suspender con motivo (formulario del estándar en un diálogo) e imprimir papeletas.
- Servidor simulado (`app/examen-servidor.js`) con las reglas de la API: orden por persona con semilla, respuestas al
  elegirlas, tiempo en el servidor, calificación sin redondear hacia arriba, la página sin la clave. Banco ficticio de
  24 preguntas sobre el propio trámite, con opciones de largo parecido y una pregunta con imágenes.
- Menú de pruebas: acciones propias por pantalla (`window.APD_PRUEBAS_AQUI`): usar el código de alguien del grupo,
  contestar todas bien o para no aprobar, dejar 1 minuto; generar todos los códigos y simular que todos envían. Cuenta y
  borra los códigos de examen guardados.
- Pruebas: `herramientas/probar-examen.mjs` (45 comprobaciones en teléfono y escritorio, con axe); `probar-sitio`
  sin cambios en sus resultados; esquemas `examen-entrar.json` y `examen-suspender.json` con 6 casos (generados con
  `estandares-sia/formularios`; el resto de los esquemas sigue con su versión). Auditor de CSS del estándar sin
  hallazgos en `app/examen.css`.
- Pendientes nuevos: P88 (redondeo), P89 (tiempo adicional por fallas), P90 (hallazgo de `esquema-desde-html`); P78
  construido, por aprobar.

## 2026-10-17 · Bloque 47 · Lanzamiento con correo; maqueta de grupos y asistencia

- Decisión de Liber: el sistema no se lanza hasta tener servicio de correo transaccional (P23 bloquea el lanzamiento); no
  se construye el comprobante imprimible de la cita.
- Maqueta `maquetas/etapa2-grupos/` (artefacto «Maqueta · Grupos y asistencia»): espera por curso con prioridad y
  vencidas, personas en espera con selección para un grupo, armar y confirmar un grupo (mínimo 5, máximo 25, fecha,
  hora de entrada, instructor, lugar fijo), asistencia por día del instructor. Cinco puntos para decidir.

## 2026-10-17 · Bloque 48 · Decisiones de grupos

- Liber: grupos combinados con cualquier mezcla (20 de CFE, 3 de una alcaldía y 1 independiente); agregar personas a un
  grupo confirmado hasta el día anterior al inicio; el curso empieza al menos 7 días después de confirmar.
- Base: parámetro `dias_anticipacion_grupo` (7), reglas `anticipacion` y `grupo_por_iniciar`. 160 casos de reglas.
- Por preguntar al área: horario del curso (P91) y quién arma los grupos (P92). Maqueta actualizada.

## 2026-10-17 · Bloque 49 · Pase de lista con fotografía en el examen

- Pregunta de Liber: el instructor debe pasar lista y ver las fotos en el salón de cómputo; ¿por qué un código y no la
  cuenta? Se explicó (verificación presencial, computadoras compartidas, contraseñas olvidadas sin correo) y aprobó.
- «Aplicar el examen»: la lista muestra la fotografía de cada persona (ficticias: silueta dibujada en el navegador) y
  la asistencia de los días anteriores; «Presente» registra la asistencia del último día y genera el código en el mismo
  paso; «No llegó» y, si llega, «Llegó: marcar presente». Sin derecho a examen, sin botones. Resumen con cuántas faltan
  por pasar lista y cuántas no llegaron.
- «¿Eres tú?» con la fotografía de la persona.
- Un código en una sola computadora a la vez: cada pantalla avisa que sigue abierta cada 3 segundos; otra computadora
  no entra mientras la primera siga activa (12 segundos) y el intento se le muestra a quien aplica; si la computadora
  falla, se sigue en otra.
- Servidor simulado: un registro por código en el navegador y la señal de pantalla abierta aparte, para que dos
  pestañas no se pisen lo guardado (se detectó en la prueba: una pantalla abierta borraba lo que enviaba otra).
- Pruebas: `probar-examen.mjs` 54 comprobaciones (pase de lista, llegada tarde, foto, código en otra computadora,
  computadora que falla), con axe.

## 2026-10-17 · Bloque 50 · Estándar de formularios 1.3.1

- **El sitio usa el Estándar de formularios del SIA 1.3.1** (`SedemaOficina/estandares-sia`, carpeta `formularios/`;
  antes la copia 1.0.0). `construir-sitio.mjs` copia además los módulos `visor`, `version`, `chips` y `fecha`, y pdf.js
  4.10.38 del propio estándar (`sitio/vendor/pdfjs-dist/`; se quitó `pdfjs-dist` de `package.json`). La hoja del
  distintivo de versión es el módulo `version`.
- Se quitaron las soluciones provisionales: `app/auxiliar.js` (datos calculados como `<input type="hidden" data-auxiliar>`),
  `curp-nombre.js` y el campo `sin_segundo_apellido` (cruzadas `curp-nombre` y `curp-segundo-apellido` del estándar),
  `fecha-dma.js` (formato y escritura guiada del estándar, módulo `fecha`), `folio-fiscal.js`, `archivos-lleno.js`,
  `ver-contrasena.js` (el núcleo pone «Mostrar» dentro del campo), `visor.js` (`FormKit.visor.abre`), `APD.pintaErrores`
  (P86), el ajuste de `aria-required` (P47), el de «Cancelar» en «Mi perfil» (P87), la revalidación de la CURP (P44) y
  las reglas de `apd.css` que ya trae el estándar (P56, P71, P72, P73, S2-1, S2-2 y el visor).
- Mínimo de experiencia según el perfil con `data-min-segun="experiencia"` (P61): la regla pasó a
  `app/perfil-academico.js`, sin navegador, para que la use también el servidor (`limitesSegun`).
- Motivos frecuentes de la revisión con `data-chips-fijos` (P65). Textos del estándar en usted para el personal
  (`app/config-usted.js`): mensajes, visor y los formatos fecha, hora, RFC, número y folio fiscal.
- `probar-esquemas.mjs` sin el relleno de archivos (P46), con `auxiliares` y `limitesSegun`: ahora el servidor también
  rechaza menos experiencia de la que pide el perfil y un dato calculado que mande el navegador. 93 casos.
- Fotografía de la cuenta (Liber): la ayuda dice que tiene que verse clara porque quien aplica el examen la usa para
  confirmar que es la persona y tomarle asistencia.
- Pruebas: `probar-sitio.mjs` 452 de 452 con axe; `probar-examen.mjs` 53 de 53 con axe; `probar-esquemas.mjs` 93 de
  93; `auditor-css` sobre `apd.css`: 0 hallazgos; `auditar-campos`: 8 formularios correctos; guion de ficticios igual al
  anterior. Revisadas en teléfono y escritorio: cuenta (fecha, fotografía, contraseña),
  revisión (motivos frecuentes y visor), cotejo (visor y folio fiscal).
- Hallazgos nuevos para el estándar: P95 (mensajes de formatos y de longitud mínima fuera de «mensajes»), P96 (ruta de
  pdf.js con los módulos en otra carpeta), P97 (nombre del grupo de motivos frecuentes) y P98 (dos «Mostrar» con el
  mismo nombre accesible).

## 2026-10-17 · Bloque 51 · Examen sobre el estándar 1.3.1; «Aplicar el examen» en usted

- `aplicar.html` carga `app/config-usted.js` después de `validaciones.config.js`: los textos del estándar salen en usted
  («Complete «Motivo».»); `examen.html` sigue en tú, porque la usa la persona.
- `probar-examen.mjs` con axe sobre la versión 0.32 (estándar 1.3.1): 54 comprobaciones correctas, sin fallas.

## 2026-10-17 · Bloque 52 · Auditoría completa

Pedida por Liber antes de seguir con la etapa 2. Informe: `docs/AUDITORIA-2026-10-17.md`.
- Herramienta nueva `herramientas/auditar-sitio.mjs` (`npm run auditar`): recorre 20 estados en teléfono y escritorio y
  revisa consola, recursos, enlaces y anclas, ids, referencias ARIA, desborde, textos recortados, elementos encimados,
  objetivos táctiles, controles de menos de 44 px, elementos con `hidden` que se ven, y presiona cada botón visible para
  comprobar que hace algo. Revisión visual independiente de las 40 capturas, y de pendientes, mapa y documentación
  contra el código y la base.
- Corregido en el sitio:
  - combo abierto al retomar un borrador (`APD.avisa`, P99);
  - dato interno del curso calculado, con su prueba;
  - nombre global repetido (`APD_PERFIL_ACADEMICO`);
  - caja vacía en «Verificar» (`.resultado[hidden]`);
  - flecha del desplegable fuera de su caja;
  - encabezado y pie alineados con el contenido, y un solo ancho para las pantallas del personal (P102);
  - pie al fondo en páginas cortas; distintivo de versión sin tapar el pie;
  - línea de las filas de tabla bajo la columna de acciones (P103);
  - celda vacía sin «—» en «Aplicar el examen»;
  - avisos de pago espaciados; «Corregir y reenviar» como acción principal; motivo del rechazo como aviso;
  - recordatorio de observaciones en el paso 1; entrega el mismo día en «Mis trámites»;
  - folios y códigos de ejemplo que no se parten; datos alineados arriba;
  - textos que el personal propone a la persona, en tú; visor arriba del menú de pruebas;
  - catálogos con fuente y corte (P37).
- Base: mensajes de fotografía (en la cita no se toma otra), usted al personal, «Mi perfil», cupo 5–25, ejemplo de
  nombre de archivo ficticio; los ids de catálogos ya no cambian en cada exportación.
- Pendientes:
  - resueltos P13, P78 y P101 (Liber aprobó el funcionamiento del examen); P57 se unió a P91 y P48 a P10;
  - nuevos P99, P102, P103 y P104 (estándar) y P100 (actualizar una fotografía confirmada);
  - el tablero distingue «antes del lanzamiento».
- Mapa: reglas de grupos del 17/10 (R25, R56), envío (R57), lanzamiento con correo, entrega, fotografía, P94; examen
  aprobado (R55).
- Documentación al día: LEEME, DECISIONES, REGLAS, DECISIONES-SIA, ETAPA-1, ETAPA-2, AVISOS-POR-CORREO.
- Sin uso, fuera: dos reglas CSS, dos hojas viejas del distintivo de versión, cuatro capturas viejas, una comprobación
  sin efecto.
- Pendiente de Liber: quitar su correo personal del historial del repositorio público (requiere reescribir el
  historial y su permiso explícito).

## 2026-10-17 · Bloque 53 · Un solo examen de poda

- Liber: el examen de poda y derribo es el mismo para solicitud nueva y renovación; enviará el cuadernillo vigente para
  capturarlo en el banco de reactivos (P74, P84 actualizados).
- Banco ficticio: `examenes.poda` (uno solo) y `examenDe(tipo, modalidad)`, que busca primero el de la modalidad y luego
  el del tipo; lo usan el servidor simulado y «Aplicar el examen». `probar-examen.mjs` sin fallas.

## 2026-10-17 · Bloque 54 · Cuadernillo vigente de poda y ejercicios de caso

- Liber envió el cuadernillo vigente de poda y derribo («EVALUACION_PODADORES_2025»), el único que vale: se borró todo lo
  del cuadernillo anterior (banco, imágenes y archivos de trabajo, fuera del repositorio). Dictaminador también tiene un
  solo examen para nueva y renovación.
- Banco de reactivos (fuera del repositorio, P85): 52 reactivos, 40 de opción múltiple y 3 ejercicios de valoración y
  restitución con 4 reactivos cada uno; 60 minutos. Lo que falta confirmar de la clave, en los archivos privados del
  Proyecto (P84 y P105).
- Examen en línea: soporte para casos (enunciado y tablas compartidos por varias preguntas, que salen juntas y en orden;
  la tabla va como datos, no como imagen) y para opciones de orden fijo y de cinco opciones. Banco ficticio con un caso
  (FC1); el examen de poda se aplica completo, como el cuadernillo; dictaminador, un solo examen con valores de prueba.
- `probar-examen.mjs`: el caso va seguido y en orden, opciones de orden fijo, tabla con etiquetas en teléfono y axe en la
  pregunta del caso; 63 comprobaciones, 0 fallas. Auditor de CSS sin hallazgos.

## 2026-10-17 · Bloque 55 · Grupos y asistencia; textos claros para el personal

(Hecho en paralelo a los bloques 53 y 54 del otro chat; los hallazgos se renumeraron P109 a P112 porque P105 ya era del examen.)

- Pantallas nuevas del personal, según la maqueta aprobada (`maquetas/etapa2-grupos/`):
  - «Grupos» (`grupos.html`): la espera de los cuatro cursos (prioritarias, renovaciones con la acreditación vencida,
    si alcanza para un grupo y el grupo que se está armando) y los grupos con tipo, cupo, inicio, instructor y situación;
  - «En espera» de un curso (`espera.html`): elegir personas y agregarlas a un grupo que recibe, o crear un grupo nuevo
    (de una organización o combinado);
  - un grupo (`grupo.html`): personas, dar de baja y cancelar con motivo, confirmar con primer día (7 días de
    anticipación), hora de entrada e instructor;
  - «Asistencia» (`asistencia.html`, perfil simulado «instructor»): un botón por día, «Asistió» o «Faltó» con la
    fotografía de cada persona, corrección mientras el curso siga, aviso de quién ya no puede faltar o ya no tiene
    derecho a examen; el último día se registra al pasar lista en el examen (P94, opción recomendada mientras Liber
    decide). «Aplicar el examen» usa la misma cabecera del instructor.
- En la prueba, lo hecho se guarda en el navegador («apd.personal.grupos») y `app/archivos-prueba.js` lo aplica como la
  base; «Mis trámites» muestra el grupo confirmado con fecha y hora de entrada, y «Aplicar el examen» usa la asistencia
  capturada.
- Base: `apd.grupo.hora_entrada` (obligatoria para confirmar, P91); confirmar exige primer día, hora e instructor
  (`datos_para_confirmar`); una baja que deja a un grupo confirmado por debajo del mínimo lo regresa a integración con su
  fecha (propuesta de Claude). 162 casos de reglas.
- Liber: la hora de la cita de cotejo y la de entrada del curso se eligen de una lista cerrada de 24 horas, sin texto
  libre; los horarios son de prueba hasta que el área los defina (P69, P91). La revisión del personal ya no muestra el
  nombre del archivo original (queda en la base para aclaraciones).
- Liber: los textos no deben usar nombres de estados del sistema («pasa a "En espera de grupo"») sino decir qué pasa y
  qué sigue. Revisión de todos los textos de las pantallas, de los mensajes de la base (nueva `apd.nombre_estado` para
  los cambios no permitidos) y de `docs/AVISOS-POR-CORREO.md`: «expediente físico», «el siguiente paso es asignarle un
  grupo del curso», «Por confirmar» en lugar de «En integración», «De una organización» en lugar de «Específico»,
  «Queda registrado en el sistema» en lugar de «Queda en la bitácora». El inventario de textos (`docs/textos/`) no se
  regeneró: espera las correcciones de Liber.
- Formularios del estándar: crear, confirmar, dar de baja y cancelar (esquemas `grupo-*.json`, 10 casos nuevos; 104 en
  total). Arrancan a mano después de pintar la página (`data-formkit="manual"`), igual que «Suspender el examen».
- Pruebas: `probar-sitio.mjs` 522 de 522 con axe (grupos, espera, grupo, asistencia en teléfono y escritorio);
  `probar-examen.mjs` 53 de 53 con axe; `probar-esquemas.mjs` 104; `probar-base` 162; auditor de CSS sin hallazgos;
  `auditar-campos` 166 campos en 12 archivos; `npm run auditar` 25 estados × 2 tamaños, 138 botones, sólo los dos
  encimados conocidos del menú de pruebas.
- Hallazgos nuevos para el estándar: P110 (el módulo tabla sólo se inicia con un formulario), P111 (un formulario
  iniciado dos veces) y P112 (el límite de una fecha en AAAA-MM-DD).
- Pendientes: P109 (quitar el correo personal de Liber del historial, espera su autorización); P94 y P100 siguen para
  decisión de Liber.

## 2026-10-17 · Bloque 56 · Avisos y confirmaciones

- Liber: las confirmaciones, ventanas, letreros y etiquetas no dejaban claro si algo se aceptó, se rechazó o salió bien,
  en parte porque el estándar no distingue esos casos. Revisión de 131 momentos de todas las pantallas y propuesta
  «Avisos y confirmaciones del trámite»; Liber la aprobó completa («aplica todo») y pidió llevar al estándar lo que sirva.
- `app/apd.js`: `pintaDesenlace`, `confirma`, `aviso`, `pintaAviso`, `estado` con familias e icono, `estadoSolicitud`,
  `nombrePersonal`; la hora se escribe en 24 horas («a.m..» ya no sale). `app/apd.css`: desenlace, confirmación,
  `.btn-peligro` relleno, filas que faltan por marcar, etiqueta «Código nuevo».
- Pantallas: revisar, cotejo, corregir, grupos, espera, grupo, asistencia, aplicar, examen, «Mis trámites», datos,
  verificar y entrar (detalle en `docs/ETAPA-2-PANTALLAS.md`, §2d). La cruzada de la CURP en «Crear cuenta» se ordena
  nombre → segundo apellido → fecha, para que una CURP con otra fecha no dé el mensaje del segundo apellido.
- Pruebas: `probar-sitio.mjs` 526 de 526 con axe; `probar-examen.mjs` 63 de 63 con axe; `probar-esquemas.mjs` sin
  errores; auditor de CSS sin hallazgos; `auditar-campos` 166 campos; `npm run auditar` sólo los dos encimados conocidos
  del menú de pruebas. 234 capturas antes y después revisadas a ojo.
- Hallazgos nuevos para el estándar (también en el documento de fallas del estándar): P113 (no hay pieza de desenlace y
  `FormKit.confirma` no distingue gravedad), P114 (`.btn-peligro` sólo de contorno), P115 (el aviso no tiene título),
  P116 (el resumen de errores habla de «campos» y repite etiquetas sin contexto), P117 (`FormKit.anuncia` permite
  mensajes que no se ven) y P118 (no hay módulo de etiquetas de estado).

## 2026-10-17 · Bloque 57 · «Qué sigue» en pasos; espera agrupada por adscripción

- Liber: los cierres que encadenan varias acciones («Abra el expediente físico… El siguiente paso es asignarle un
  grupo… La persona ve su número…») se leen mejor como pasos numerados. Nuevo `APD.sigueEn` (texto del hecho y lista
  `ol.pasos` bajo «Qué sigue»), que usan `APD.aviso`, `APD.pintaDesenlace` (opción `pasos`) y la ficha de «Mis
  trámites». Aplicado donde había dos o más acciones en orden (detalle en `docs/ETAPA-2-PANTALLAS.md`, §2d). En el
  cotejo terminado se quitó el dato «Siguiente paso», que repetía el paso 2; con la cita sin pago, la ficha ya no repite
  los pasos del aviso.
- Liber: «En espera» agrupada por adscripción. Un bloque por adscripción con su cuenta, «Alcanza para un grupo propio»
  o cuántas faltan, y una casilla para elegirlas a todas (marca intermedia si sólo algunas). La columna «Adscripción»
  pasa a ser el título del bloque. En teléfono el título del bloque no es tarjeta.
- Corrección: la espera salía en «-1 días» con solicitudes enviadas en el navegador, que llevan la fecha real (posterior
  a la simulada). `APD_PERSONAL.espera` y `enEspera` ya no dan días negativos.
- Pruebas: `probar-sitio.mjs` 534 de 534 con axe (8 nuevas: agrupación, cuenta por bloque, casilla del bloque, días no
  negativos, pasos del cotejo terminado y de «Mis trámites»); `probar-examen.mjs` 63 de 63; esquemas sin errores; auditor
  de CSS sin hallazgos; `auditar-campos` 171 campos en 18 archivos; `npm run auditar` sólo los dos encimados conocidos.
- Hallazgo nuevo para el estándar: P119 (la secuencia numerada de «qué sigue» sólo existe dentro del acuse).
- Recomendaciones de mejora: Liber pidió registrar dos como pendientes: P120 (suspensión y revocación de una
  acreditación, para la Dirección con la Dirección Jurídica) y P121 (avisos de renovación por correo a los 90 y 30 días
  y el día que vence; el de 90 días choca con la ventana de renovación de 30 días y queda como preaviso sin enlace
  mientras Liber decide). Los avisos A0 y A3 bis se agregaron como propuesta a `docs/AVISOS-POR-CORREO.md`.

## 2026-10-17 · Bloque 58 · Auditoría de tareas de las pantallas del personal

- Liber pidió revisar las pantallas del personal con tres métodos (una pregunta de trabajo por pantalla, cada regla
  visible donde se aplica y volúmenes reales) y entregar hallazgos antes de cambiar nada. Resultado en
  `docs/AUDITORIA-TAREAS-2026-10-17.md`: 5 de prioridad alta, 11 media y 8 baja, cada uno comprobado en el código.
  Escenario de volumen y guion de capturas en `docs/auditoria-tareas/`. No se cambió código del sitio.
- Decisión que queda para Liber (A4): si la cuenta de inasistencias a la cita de cotejo se reinicia cuando la solicitud
  se vuelve a validar.

## 2026-10-17 · Bloque 59 · Correcciones de la auditoría de tareas

- Liber: «adelante corrige». Corregidos los hallazgos A1, A2, A3, A5 y M1 a M10, y los bajos que no dependían de nada
  (detalle y estado de cada uno en `docs/AUDITORIA-TAREAS-2026-10-17.md`).
- A4: Liber lo deja pendiente (P123). Mientras, la pantalla del cotejo cuenta las inasistencias como la base (todas las de
  la solicitud, con el parámetro `inasistencias_cotejo_maximas`) y la prueba ya no las reinicia al validar de nuevo.
- M11 (dos revisoras con la misma solicitud) queda para la etapa 3 (P122).
- Base: un folio fiscal repetido da `folio_fiscal_repetido` con su mensaje (antes, sólo la restricción única); 162 casos.
- Nueva prueba `herramientas/probar-volumen.mjs` (`npm run volumen`): genera el escenario de volumen (ahora también con un
  grupo con un día sin capturar, tres citas atrasadas y una pausa vencida) y comprueba cada corrección en teléfono y
  escritorio, sin errores ni tablas ensanchadas.
- Pruebas: `probar-sitio.mjs` 534 de 534 con axe; `probar-examen.mjs` 63 de 63; `probar-volumen.mjs` 50 de 50;
  esquemas sin errores; `probar-base` 162; auditor de CSS sin hallazgos; `auditar-campos` 171 campos.
- Liber aceptó declarar las pantallas del personal «para computadora»: primero escritorio; en teléfono sólo que funcionen
  (DECISIONES, Alcance). No se bloquea el teléfono. Asistencia, examen y todas las pantallas de la persona se cuidan en ambos.

## 2026-10-17 · Bloque 60 · Auditoría integral

- Liber: «realiza auditoría de todo». Cinco frentes: pantallas de la persona, coherencia entre documentos, código y base,
  textos, seguridad y datos personales, y pruebas y peso. Resumen priorizado en `docs/AUDITORIA-INTEGRAL-2026-10-17.md`
  (11 hallazgos altos); detalle en `docs/auditoria-integral/`. El informe de seguridad describe puntos débiles de la
  base y no va en este repositorio público: está en los documentos del proyecto.
- Errores míos que la auditoría encontró y se corrigieron de inmediato: la barra de pasos 1-2-3 de la solicitud
  (0.40; los «Qué sigue» de 0.38 usaban el nombre de estilo del módulo de pasos del estándar) y la palabra «null» en las
  ventanas de confirmación (0.41; desde 0.37). Pruebas nuevas para los dos; `probar-volumen` revisa además que ninguna
  pantalla muestre «null», «undefined» o «NaN».
- Aviso a Liber: borrar en sus navegadores lo que cargó con datos reales en la prueba (el sitio comparte dirección con
  los demás sitios de SedemaOficina en GitHub Pages).
- Pendiente nuevo: P124 (quién pasa un grupo a «en curso» y a «concluido»). El resto espera la aprobación de Liber.
- 2026-10-18 · Respuestas de Liber a las preguntas de la auditoría integral (DECISIONES, «Decisiones del 2026-10-18»):
  P94, P123 y P14 resueltos; P125 nuevo (grupo que vuelve a integración y los 7 días). Sigue la actualización al
  estándar de formularios 1.4.1 y después las correcciones de la auditoría.

## 2026-10-18 · Bloque 61 · Estándar de formularios 1.4.1

- Instrucción del proyecto: pasar del estándar 1.3.1 al 1.4.1 y resolver P90, P95–P99, P102–P104 y P110–P119.
  Copia regenerada con los módulos nuevos `resultado` y `estado`.
- Parte A (hasta la 1.3.4): `probar-esquemas` ya no extrae el `<form>` (P90); los textos de usted pasan a
  `app/mensajes-usted.js` y al servidor con `validaPayload(…, { mensajes })`, y se quitó `app/config-usted.js` (P95,
  P112); sin `visor.pdfjs` (P96); `data-chips-etiqueta` con el nombre de cada documento (P97); sin el cierre de la lista
  en `APD.avisa` (P99); sin las reglas propias de cabecera, pie y tabla (P102–P104); «Grupos» sin `data-etiqueta` a
  mano y con `formkit:tabla` al repintar (P110).
- Parte B (1.4.0 y 1.4.1): `FormKit.confirma` con consecuencias en lugar de `APD.confirma`, y el módulo `resultado` en
  lugar de `APD.pintaDesenlace` en la revisión documental, el cotejo y la corrección (P113); `.btn-peligro-contorno` en
  los botones que abren una confirmación (P114); avisos con título (P115); `data-contexto` en cada documento para el
  resumen de errores (P116); etiquetas de estado en las cinco familias del estándar (P118) y «qué sigue» en
  `ol.secuencia` (P119). Cada anuncio ya tenía su texto a la vista (P117).
- Hallazgos nuevos para el estándar: P126 (la etiqueta de estado no se corta y ensancha su tarjeta en teléfono; se
  corrige en `apd.css`) y P131 (`FormKit.aviso` sólo recibe texto: los avisos con pasos o enlaces se siguen armando en
  el proyecto). De la auditoría integral: P127 (EXIF de la fotografía), P128 (hora del acuse en 12 horas), P129 (la Ñ
  del RFC) y P130 (peso del logotipo).
- Pruebas: `probar-sitio` 538 (con axe), `probar-examen` 63, `probar-volumen`, `probar-esquemas` y `probar-base`
  correctas; auditor de CSS sin hallazgos. Una corrida de `probar-sitio` se detuvo por tiempo al dar de baja en un
  grupo; la siguiente pasó completa. Las herramientas de prueba aceptan ya una ruta absoluta para las capturas.
- Documento de fallas del estándar: los diecinueve hallazgos pasan a «Hallazgos resueltos» con su versión; versión del
  estándar que usa el proyecto: 1.4.1.

## 2026-10-18 · Bloque 62 · Correcciones de la auditoría integral

- **Alta 1:** todas las páginas con `noindex`; la franja de prueba dice «usa datos inventados, nunca los tuyos»; aviso
  en «Crea tu cuenta» y en los documentos de la solicitud; lo guardado en el navegador se borra solo a los 7 días sin
  usar la prueba (`APD_ARCHIVOS_PRUEBA.caduca`, antes de leer los datos).
- **«Mis trámites»:** la fecha del curso sólo con el grupo confirmado (alta 2); en una cita nueva, «si ya pagaste, no
  pagues otra vez» (alta 3); el cierre por dos inasistencias se lee del motivo que guarda la base y la prueba escribe
  el mismo (alta 5); la pausa vencida se ve del lado de la persona y «Cargar el documento» ya no deja cargar (alta 6);
  «Corrige y reenvía» dice que hay un plazo y que lo que corrige está arriba (alta 10); con grupo, «Qué sigue» dice que
  lleve la identificación oficial, cuándo es el examen y la calificación mínima (alta 11); credencial en la oficina del
  Vivero; los mismos rótulos de fechas que «Mis acreditaciones»; «Lugar del curso».
- **P94:** la base exige que el examen sea el último día del curso (`fecha_examen`) y que exista el pase de lista de
  ese día (`sin_pase_de_lista`); en la prueba, el pase de lista del examen cuenta como asistencia del último día.
- **P14:** al activar una cuenta del registro anterior, el nombre completo se compara sin acentos y admite una letra
  distinta; el error se marca junto al nombre. Falta un medio de contacto: P132.
- **Decisiones del 18/10:** la situación del grado sólo con licenciatura (formulario, base y perfil); la renovación de
  dictaminador ya no pide los años de experiencia; la primera renovación de quien viene de Kobo sin archivos pide todos
  los documentos (página y base, `faltan_documentos_kobo`; los ficticios se regeneraron con esos documentos). El sexo ya
  era dato interno: sólo se ve en la versión de prueba, con su nota.
- **Textos:** «Las preguntas con * son obligatorias»; inicio «en PDF»; «Entrar» sin el pendiente P13, ya resuelto;
  acuse de la cuenta sin «Entra con tu CURP»; monto de prueba con fecha día/mes/año; tres mensajes de la base al
  personal en usted; sin primera persona del plural en dos textos.
- Copia del sitio reconstruida con los datos ficticios nuevos (documentos de la renovación de Kobo, situación del grado). Corregido en el camino: `APD.cargar` leía el módulo de la prueba antes de que se cargara y las cuentas nuevas
  perdían la sesión (lo encontró `probar-sitio`).
- Pruebas: `probar-sitio` 558 (con axe; 20 nuevas), `probar-examen` 63, `probar-volumen`, `probar-esquemas` (3 casos
  nuevos) y `probar-base` 165 (3 nuevos), todas correctas.

## 2026-10-18 · Bloque 63 · «Mi perfil» y «Mis trámites» más claros

- **«Mi perfil»:** sin el número de expediente (es de la carpeta física y ya se ve en «Mis trámites»); el sexo se ve
  como un dato más, de sólo lectura, también en «Crea tu cuenta» (ya no en el recuadro amarillo de dato interno: así
  lo pidió Liber); la adscripción con rótulo y valor, cada dato en su renglón («Tipo», «Nombre o razón social»,
  «Alcaldía», «Dependencia», «Dirección General»), igual en la solicitud y en las fichas del personal; texto nuevo:
  «Puedes cambiarla cuando quieras: tus siguientes solicitudes se envían con la nueva…».
- **«Mis trámites»** en tres bloques: «Solicitudes en curso», «Mis acreditaciones» y «Solicitudes anteriores» (sólo si
  hay). La etiqueta de la persona dice «En espera de curso»; el personal sigue viendo «En espera de grupo».
- Un dictaminador por renovar con la poda vencida ya ve por qué no aparece «Renovar»: renovar primero la de poda.
- **Cotejo:** la ayuda del folio fiscal dice que también se llama UUID (Identificador Universalmente Único).
- Corregido en el camino: `.seccion` tapaba el atributo `hidden` (regla `.seccion[hidden]`).
- `probar-sitio` deja en la consola el estado del diálogo si «Dar de baja» vuelve a fallar por tiempo (falló dos veces
  en el día y no se ha podido reproducir).
- Pruebas: `probar-sitio` 559 (con axe), `probar-examen`, `probar-volumen` y `probar-esquemas`, correctas.

## 2026-10-18 · Bloque 64 · Menú de pruebas en dos pasos y casos para todo

- **Menú de pruebas:** «¿Quién?» (persona nueva · podador · dictaminador · del registro anterior, sin cuenta · personal
  de la Secretaría) y «¿En qué momento?», con los casos de ese perfil agrupados por etapa y lo que se puede probar. Un
  caso del registro anterior abre «Crea tu cuenta» llenada con su CURP; uno del personal abre la pantalla de su papel
  (revisión documental, citas de cotejo, grupos, instructor: asistencia y aplicar el examen).
- **38 casos** (antes 20). Nuevos en los datos ficticios: cita nueva por no presentarse, cita nueva sin comprobante de
  pago, cita en pausa hoy, pausa vencida, cerrada por dos inasistencias, grupo por confirmar con fecha propuesta,
  aprobó el examen hoy (grupo de cinco que termina en la fecha de corte), por vencer sin trámite, dictaminador por
  vencer con la poda vencida y una persona del registro anterior por renovar.
- **Lo que guarda la base y leen las pantallas:** `APD.cargar` saca de las citas (`apd.cita`) la cita nueva y su
  motivo, la pausa y las inasistencias (parte del contrato de la API de la alta 5).
- «Mis trámites»: «Grupo por confirmar» como etiqueta; en una cita en pausa ya no se muestran los datos de pago.
- **Rótulo contra ayuda (en toda la plataforma):** los rótulos de los datos van en versalitas, más chicos y oscuros; las
  ayudas siguen en minúsculas, gris claro, bajo el título de su sección y separadas de los datos; más aire entre datos.
- Pruebas: `probar-reglas` con referencias fijas (los casos nuevos movían «la primera cita» y «el grupo en
  integración»); `probar-examen` abre el grupo de diez personas por su folio. `probar-sitio` 561 (con axe),
  `probar-examen` 63, `probar-volumen`, `probar-esquemas`, `probar-base` 165, auditor de CSS: correctos.

## 2026-10-18 · Bloque 64 bis · Cuadernillo de poda corregido y cotejado con la norma

- Liber: basta con fijar en el ejercicio el valor de la unidad (no se actualiza cada año) y las cuestiones de formato las
  corrige la Oficina, sin esperar al área técnica. Envió la NADF-001-RNAT-2015 y el Manual Técnico de Poda (2023).
- Versión corregida del cuadernillo (fuera del repositorio, P85): correcciones de formato y ortografía, con su registro de
  cambios.
- Cotejo con la norma y el manual: el resultado, en los archivos privados del Proyecto (P84 y P105).

## 2026-10-18 · Bloque 65 · La 2.ª revisión sólo pide lo corregido

- Liber: en una 2.ª revisión en la que sólo se pidió corregir un documento, no tiene sentido volver a revisar todos.
  Ahora los documentos aceptados en una revisión anterior y sin cambios se ven con «Aceptado antes» y la nota «Se
  aceptó en una revisión anterior y la persona no lo cambió», sin pedir decisión; cuentan como aceptados para validar.
  Quien revisa puede reabrir cualquiera con «Revisarlo de nuevo». El visor abre el primero por decidir.
- La regla del servidor es la misma (`decidir_<requisito>`, auxiliar nuevo): lo aceptado antes no se vuelve a decidir
  salvo que llegue su decisión. Dos casos nuevos en `probar-esquemas`; `probar-sitio` 564 (con axe).

## 2026-10-18 · Bloque 66 · Datos como ficha (opción B)

- Liber: el rótulo y el dato seguían viéndose casi iguales. Se le mostraron tres opciones (página aparte, con la ficha
  de una solicitud) y eligió la B: cada dato en su renglón con una línea fina entre renglones, el rótulo en una
  columna, gris claro y sin negritas, y el dato en otra, en tinta y peso medio; en teléfono, el rótulo arriba del dato.
  Se aplica en todas las pantallas que usan `APD.datosLista` («Mi perfil», «Mis trámites», revisión, cotejo, grupos,
  datos de pago). Quedan fuera de este cambio los rótulos de los formularios, que son del estándar.
- Pruebas: `probar-sitio` 564 (con axe), `probar-examen` 63, `probar-volumen` y auditor de CSS, correctos.

## 2026-10-18 · Bloque 67 · Renglones completos, chips y concentrado de asistencia

- Liber: en varias pantallas la línea bajo el título pasaba al segundo renglón con espacio de sobra («reenviada con
  correcciones…», solicitudes por revisar, citas de cotejo). Causa: el estándar limita `.bajada` y `.ayuda-bloque` a
  70 caracteres. El proyecto quita el límite y arma las líneas de datos con `APD.meta` (cada segmento no se parte; en
  teléfono, cada uno baja completo). Hallazgo del estándar P134.
- Liber: los chips de motivos frecuentes se veían mal. Causa: el estándar los limita a 240 px y los encoge (el motivo
  largo se partía dentro de la píldora) y su paso del cursor es igual a «elegido». El proyecto: `flex-shrink: 0`,
  `max-width: 100%` y el paso del cursor sólo marca el borde. Hallazgo del estándar P135.
- Liber: la asistencia por día tiene sentido porque se pasa lista, pero hace falta verla en conjunto. Nuevo
  `APD_PERSONAL.pintaConcentrado`: tabla con una fila por persona y una columna por día (Asistió / Faltó / Sin
  capturar / Hoy / Por venir; el día del examen, Presente / No llegó), días asistidos y situación ante el examen
  (Con derecho, Ya no puede faltar, Sin derecho, Lo presentó). Está al pie de «Asistencia» y en la ficha del grupo en
  curso o concluido (el registro queda después del curso).
- Pruebas: `probar-sitio` 572 (con axe; nuevas: concentrado tras guardar y en un grupo concluido), `probar-examen` 57,
  `probar-volumen` y auditor de CSS, correctos.

## 2026-10-18 · Bloque 68 · Material de estudio

- Liber: antes del examen debe haber material para estudiar. Recomendación dada (guía por temas, regla de alcance,
  práctica, resultado por tema); Liber decidió el material: la norma ambiental, el manual de poda y la Ley Ambiental,
  documentos de la Secretaría que se suben al sistema, no enlaces; el examen es a libro cerrado.
- Base: tabla `apd.material_estudio` (clave del documento, datos, apartados en `temas` con su página del PDF,
  publicado, archivo en el almacén; una carga vigente por documento), reglas `material_alta` y `material_cambio`
  (sólo personal, sólo PDF, máximo por parámetro `tamano_maximo_material_bytes` = 30 MB, el archivo no se modifica,
  reemplazar conserva la publicación, todo a la bitácora) y vista pública `apd.material_publico`. Siete casos nuevos
  en `probar-reglas`.
- Sitio: `material.html` (pública, tú): los documentos publicados con su edición, abrir y descargar, y «Qué estudiar»
  con enlace a la página del PDF; filtro poda / dictaminador (el dictaminador ve además los formatos de dictamen).
  Enlaces desde el inicio y desde «Mis trámites». `material-personal.html` (usted): agregar, editar datos y
  apartados, reemplazar archivo, publicar y ocultar (con confirmación); las páginas se cuentan con pdf.js y un
  apartado que cita una página inexistente no se guarda.
- Archivos en `sitio/material/`. El manual se publica en una copia optimizada (12 MB en lugar de 18 MB: imágenes
  recomprimidas, mismo texto y páginas) para teléfono y para el artefacto; queda en P136 si se usa el original.
- Apartados por documento: propuesta tomada de los índices (páginas del PDF verificadas); el temario del examen lo
  confirma la Secretaría (P136).
- Pruebas: `probar-base` y `probar-reglas` 173, `probar-sitio` 602 (con axe; 13 nuevas de material), `probar-examen`
  57, `probar-esquemas`, `probar-volumen` y auditor de CSS, correctos.

## 2026-10-18 · Bloque 69 · Asistencia: lista del día (propuesta A)

- Liber: la pantalla de asistencia tenía demasiado (botones por día, avisos por persona, concentrado con etiquetas).
  Se le mostraron la pantalla actual y dos propuestas lado a lado (lienzo «Asistencia: propuestas»); eligió la A.
- «Asistencia»: título con el día («Día 2 de 5 · miércoles 14/10»), regla de faltas permitidas y leyenda de la tira
  de puntos; una fila por persona con fotografía, nombre, puntos (asistió, faltó, hoy, sin capturar, por venir,
  examen; con su texto para el lector de pantalla) y los dos botones; etiqueta sólo con riesgo; «3 asistieron · 1
  faltó · 1 sin marcar» junto a «Guardar»; «Corregir otro día» con los días anteriores (y «Volver al día de hoy»).
  Un día anterior sin capturar se sigue avisando arriba. El día del examen sólo dice que la asistencia se registra
  al pasar lista. Con 10 personas, en teléfono la pantalla pasa de 7 351 px a unos 2 300 px.
- Ficha del grupo: «Asistencia por día» con ✓ (gris) y ✗ (negritas), «Sin capturar» con su texto, y sólo «Sin
  derecho» en color; la falta del día del examen ya no cuenta para el derecho a examen.
- Pruebas: `probar-sitio` 602 (con axe; las de asistencia, actualizadas a la lista del día), `probar-examen` 57,
  `probar-volumen` y auditor de CSS, correctos.

## 2026-10-18 · Bloque 70 · Cruce con el anteproyecto de lineamientos

- Liber pidió trabajar los lineamientos que ordena la Ley Ambiental (art. 111, párrafo segundo: los del dictaminador técnico y los de la supervisión y ejecución de los trabajos; el Octavo Transitorio fija el plazo de los del dictaminador; la NADF-001-RNAT-2015, 5.1, prevé los lineamientos de las acreditaciones correspondientes). Se redactó el anteproyecto (versión de trabajo 0.4) en otro chat del Proyecto; por ser este repositorio público,
  el texto queda fuera y aquí sólo va el cruce (`docs/DECISIONES.md`, «Lineamientos»).
- `docs/pendientes.json`: campo `lineamientos` (qué artículo del anteproyecto toca cada pendiente) en 44 pendientes;
  recomendaciones actualizadas en P02, P03, P04, P11, P16, P19, P49, P100, P120 y P121; P133 resuelto; nuevos P137 a
  P144 (firma, huella y antigüedad en la credencial; mayoría de edad; aceptación de notificaciones electrónicas;
  reposición de la credencial; catálogo público de carreras; baja voluntaria de un grupo; espera máxima de grupo;
  «cuota» en lugar de «pago de derechos»).
- `herramientas/generar-pendientes.mjs` y la plantilla del tablero muestran la columna o el recuadro «Lineamientos».
- Sin cambios en el sitio ni en la base: la versión de prueba sigue en 0.50.

## 2026-10-18 · Bloque 71 · Asistencia: ✓/✗ y recorrido de prueba (0.51 y 0.52)

- Ajuste (Liber): la tira usa ✓ verde y ✗ rojo; se quitan los días por venir y el aro del examen (el punto gris
  parecía otra cosa). En la versión de prueba vuelve el recorrido de todos los días: una franja «Versión de prueba:
  recorrer el curso día por día» con los cinco días (los que aún no llegan se capturan como «simulado»; el del examen
  abre «Aplicar el examen»). `probar-sitio` 604, `probar-volumen` y auditor de CSS, correctos.
- Ajuste (Liber): en la versión de prueba, guardar la asistencia lleva al día siguiente del curso («Sigue el día 3
  (simulado)»); al guardar el penúltimo día, el aviso ofrece ir a «Aplicar el examen». En el SIA, guardar se queda en
  el día. La etiqueta de riesgo va en el renglón de la tira (no alarga la fila; en teléfono, si no cabe, baja completa
  en un renglón) y la franja del recorrido de prueba ya no queda pegada a los botones. `probar-sitio` 606, correctas.

## 2026-10-18 · Bloque 72 · Auditoría completa y correcciones (0.53)

- Liber pidió una auditoría para dejar todo limpio. Cinco frentes revisados por separado y sin cambiar nada
  (código, botones y pasos, datos, interfaz, documentos); después, tres equipos de corrección con archivos asignados
  (datos y prueba; pantallas de la persona; pantallas del personal, herramientas y limpieza). Resumen, lo corregido y
  lo que queda abierto: `docs/AUDITORIA-2026-10-18.md`. Los informes completos, en los documentos del proyecto.
- Lo más importante: persistencia de la versión de prueba (pausa ficticia, revisiones en reenvíos, examen en línea,
  material), borrador e historial en la solicitud, corrección que abre en lo observado, cita al principio de la ficha,
  fechas dd/mm/aaaa del estándar, familias de estado, tablas que ya no parten palabras, código sin uso fuera,
  capturas fuera del historial.
- Pruebas: `probar-sitio` 658 (con axe), `probar-examen` 73, `probar-volumen`, `probar-esquemas` 118, `probar-base` y
  `probar-reglas` 173, auditor de CSS, esquema y pendientes al día, `auditar-sitio` (56 pantallas, 153 botones).

## 2026-10-18 · Bloque 73 · Sin supervisor, examen de prueba de 10 preguntas y calendario en las fechas

- Decisión definitiva de Liber: no habrá perfil ni acreditación de supervisor. Se quitó de las decisiones abiertas y de
  los documentos del proyecto (anteproyecto de lineamientos, registro de reforma de la Norma, banco del examen propuesto).
- Examen en línea: por ahora sólo la interfaz, con 10 preguntas ficticias de opción múltiple; el examen real y su
  página se construyen después. Se quitaron casos, tablas y opciones con imagen del prototipo.
- Fecha de la cita (revisión y cotejo) y primer día del curso: además de escribirla, se elige en el calendario del
  navegador, que la escribe en dd/mm/aaaa (app/apd.js). La fecha de nacimiento sigue sin calendario.
- Pruebas: `probar-sitio` 660 (con axe; incluye el calendario de la cita), `probar-examen` 74, `probar-esquemas`.

## 2026-10-18 · Bloque 74 · Grupos como planeador por curso, «Programar un curso» y nombre calculado del grupo

- Liber aprobó tres propuestas del lienzo «Grupos» (A, B y D); la C (calendario del Vivero con todos los cursos) queda
  para después.
- **A · Planeador por curso** (`grupos.html?curso=…`, `app/grupos.js`): fecha de hoy, «Programar un curso» y los cuatro
  cursos con `aria-pressed` (cuántas esperan, cuántas vencidas; el curso en la dirección). «En espera · N» con las de una
  misma organización juntas y la barra de elegidas (fija en computadora) con un botón por grupo que recibe y «A un curso
  nuevo…». «Próximas semanas»: esta semana y siete más, cada grupo con su cupo de 25 lugares, «Completar con las N que
  más esperan» (por bloques completos de organización), «Confirmar el grupo» (con `FormKit.confirma` si ya tiene fecha
  a tiempo, hora e instructor; si no, en la ficha), «Elegir semana» / «Cambiar la semana» y «Ver a las personas»; la
  semana libre lleva «Programar un curso esta semana» y la que no se puede lo explica en una línea. «Sin fecha» y
  «Grupos que ya terminaron». `espera.html` ya sólo redirige a Grupos con el mismo curso (y `?grupo=`, que sigue
  sirviendo para «Agregar personas de la espera» desde la ficha).
- **B · Programar un curso** (`programar.html`, `app/programar.js`, nueva): calendario accesible del mes (botones con
  `aria-pressed`, razón en el nombre de los días que no se pueden, flechas/Inicio/Fin/RePág/AvPág), el campo «Primer día
  del curso» sincronizado, instructor (libre u ocupado esas fechas) y hora, personas propuestas y tipo de grupo; «Así
  quedaría»; «Crear y confirmar el grupo» dice qué falta y «Guardar sin confirmar» deja la fecha como propuesta. También
  programa un grupo por confirmar que ya existe (`?grupo=`). Evento nuevo de la prueba `proponer` (fecha, hora e
  instructor de un grupo en integración; la base ya lo admite). Días inhábiles: lugar listo (`dias_inhabiles`), sin
  fechas inventadas.
- **D · Nombre calculado** (`APD.nombreGrupo`, `APD.grupoTitulo`, `APD.cursoCorto`, `APD.cursoLargo`): «Poda nueva · del
  13 al 17 de octubre · Iztapalapa», con el folio en chico debajo, en Grupos, la ficha, «Asistencia», «Aplicar el
  examen» (y papeletas) y «Mis trámites» (grupo confirmado). «Asistencia» y «Aplicar el examen» sin `?folio=` abren en
  «Mis grupos de hoy» (`APD_PERSONAL.pintaMisGrupos`) con «Próximos».
- Menú de pruebas: «Programar un curso» en «Ir a otra pantalla» y caso «Personal · Programar un curso»; `auditar-sitio`,
  `capturas-volumen` y `probar-volumen` al día; esquema `grupo-crear.json` ahora del formulario «programar».
- Pruebas: `SOLO=grupos probar-sitio` 172 correctas; `probar-sitio` completo 744 (con axe, incluidas Grupos, Programar,
  Programar con error y «Mis grupos de hoy»); `probar-examen` 74; `probar-esquemas` 120; `probar-volumen` 52; auditor de
  CSS del estándar sin hallazgos en `apd.css` y `examen.css`; `auditar-sitio` 60 pantallas y 201 botones, con los mismos
  3 hallazgos que ya tenía (visor junto al menú de pruebas en revisar y cotejo; «Ir al contenido» en corregir), ninguno
  de las pantallas nuevas.
- Queda por decidir: si dos grupos del mismo curso pueden coincidir en fechas (el calendario no lo deja; la ficha del
  grupo y la base sí).

## 2026-10-18 · Bloque 75 · Auditoría «intentar romperlo» · bloque 1

- Liber aprobó corregir el bloque 1 de la auditoría «intentar romperlo» (`docs/AUDITORIA-2026-10-18-romper.md`): los
  errores de lógica que pasarían al sistema real. Quedan para los bloques 2 (dos pestañas, dos personas, doble clic) y 3
  (guardados que fallan sin avisar) los hallazgos que les tocan. El estándar sigue en la 1.4.1 (`sitio/formkit/` sin
  cambios): lo que es suyo se rodea en `app/` y queda dicho en el código como hallazgo para el estándar.
- **Persona (F1 5 a 13):** el reenvío guarda estudios, experiencia y adscripción corregidos y recalcula el perfil
  (`archivos-prueba.js`, evento «envio»); «Mi perfil» propone lo último guardado; «Empezar de nuevo» y el envío borran los
  documentos del borrador (`borraDocumentos`); un PDF con `/Encrypt` se rechaza al cargarlo y al enviar
  (`APD.pdfConContrasena`); «Verificar» oculta el resultado anterior y acepta el número con o sin guiones (formato propio
  `numero-acreditacion`, `app/formatos-propios.js`); la CURP pegada con espacio ya no se corta (`maxlength` 24 y limpieza
  al pegar); la carrera lleva letras (formato propio `carrera`; el combo libre del estándar no aplicaba `data-formato`:
  `APD.formatoEnCombos`); el foco vuelve al «Quitar» del archivo recién cargado.
- **Revisión y cotejo (F2 A1, A6, A7, M2 a M4, B1 a B3):** lo pegado en una fecha (AAAA-MM-DD, con espacios o guiones),
  una CURP, un RFC o un folio fiscal se limpia antes de la escritura guiada y del `maxlength` (`app/apd.js`, fase de
  captura); la cita de un día que no llega no se atiende ni registra su inasistencia (en la prueba, «Atenderla como si
  fuera su día»; en la agenda, «Ver la cita»); la cita nueva va desde el día siguiente a la perdida y hasta 6 meses
  (parámetro nuevo `meses_adelanto_cita`); al retomar una pausa, «Sí, coincide» queda deshabilitado sin el documento nuevo
  y la página vuelve a leer lo cargado (al volver a ella, por `storage` o por el canal `apd-prueba` de IndexedDB, y al
  registrar); la mezcla no termina un cotejo con un documento que no coincidió; la clasificación de la carrera queda en
  el catálogo y recalcula el perfil; la agenda se actualiza sola; las observaciones conservan nombres propios y
  renglones, y la ayuda ya no promete «tal como lo escriba».
- **Grupos y examen (F3 M3 a M5, M7 a M9, B1 a B9, B11):** el grupo por confirmar lleno se confirma y se le elige semana;
  se completa una por una en un grupo de una organización; «Programar» no propone a otras si las elegidas ya tienen grupo
  y al guardar la dirección pasa a la ficha; textos de fecha propuesta neutros; la asistencia de quien ya presentó el
  examen queda cerrada; con un solo grupo de hoy con examen, «Mis grupos de hoy»; corregir un día anterior vuelve al de
  hoy sin «(simulado)»; `?semana=` imposible se ignora; fecha imposible avisada al momento; el año en «Así quedaría»;
  folio en el aviso de un grupo sin fecha; aviso de un grupo que ya no recibe; las elegidas se conservan por curso;
  «las 5 ya presentaron»; «tiene propuesto»; un código de examen enviado no muestra el resultado en otra computadora; el
  menú de pruebas pasa a la izquierda en «Asistencia».
- **Datos y material (F4 A7, M4 a M7, B1, B2, B4 a B7):** el total del campo de material es el del parámetro (30 MB); un
  reemplazo con menos páginas que los apartados se rechaza (y la página pública no ofrece páginas que no existen);
  apartados repetidos y páginas de cinco cifras; «pasa del máximo de 30 MB»; un examen de otro banco se ignora en todas
  las pantallas (`PREGUNTAS_BANCO`); los archivos del borrador se cuentan como borrador; el acuse con la fecha simulada y
  24 horas (`idioma: 'es-MX-u-hc-h23'`); el menú recuerda el caso elegido y lee `?migrada=`; un material incompleto no se
  muestra.
- Base: reglas `cita_futura` (lo que pasó en una cita se registra su día) y `cita_lejana` (hasta `meses_adelanto_cita`
  meses), parámetro nuevo en `04-apd-catalogos.sql` y en los ficticios exportados. Los casos de reglas que atienden la
  cita del 20/10 ahora corren ese día (`DIA_CITA`); 5 casos nuevos.
- Pruebas: `probar-sitio` 822 (antes 744; nueva sección `romper`, 75, al menos una comprobación por hallazgo); `probar-examen`
  76; `probar-esquemas` 128; `probar-base` y `probar-reglas` 178; auditor de CSS sin hallazgos. Los guiones
  de reproducción de los revisores se volvieron a correr: ya no ocurre ninguno de los hallazgos corregidos (los guiones que
  atendían una cita futura o subían el PDF protegido ahora se detienen ahí, que es la corrección; con la cita «como si
  fuera su día» se confirmaron los demás).
- Decisiones nuevas en `docs/DECISIONES.md` («Decisiones del 2026-10-18 (auditoría «intentar romperlo», bloque 1)»).

## 2026-10-19 · Bloque 76 · Auditoría «intentar romperlo» · bloque 2 (dos pestañas, dos personas a la vez y doble clic)

- Liber aprobó corregir el bloque 2 de `docs/AUDITORIA-2026-10-18-romper.md`. En el sistema la base y la API detienen
  casi todo esto; la versión de prueba ahora se comporta igual: la mezcla aplica a cada evento las reglas de la base en
  el momento en que pasó, cada pantalla vuelve a leer lo guardado justo antes de guardar y, si el cambio ya no procede,
  no lo guarda y lo dice con el mensaje que daría la API; después de guardar comprueba que se aplicó y, si no, lo retira
  y lo dice. Nunca un éxito falso. El estándar sigue en la 1.4.1 (`sitio/formkit/` sin cambios).
- **Común (`app/apd.js`):** `APD.rechazo` (el rechazo de la API: título, texto, enlace, código y errores por campo),
  `APD.muestraRechazo` (lo pinta en el aviso de envío en lugar del «No se pudo enviar» general), `APD.sesionCambio` (la
  sesión con que se abrió la página contra la de ahora) y `APD.ocupa` (un botón propio deshabilitado mientras guarda).
- **Persona (F1 1 a 4):** la solicitud, «Mi perfil» y «Cargar el documento correcto» no guardan si la sesión cambió o se
  cerró en otra pestaña («Tu sesión cambió en otra pestaña…», con «Vuelve a entrar con tu cuenta»); el envío vuelve a
  revisar la elegibilidad (una sola activa por tipo) y que una solicitud que se continúa siga en borrador o con
  observaciones; el folio se calcula al guardar y nunca repite uno que exista. En la mezcla: sin persona no hay
  solicitud; una solicitud nueva no se aplica si la persona tenía otra activa de ese tipo en ese momento o no es
  elegible; un envío nuevo con un folio que ya existe no se toma como reenvío; un reenvío sólo desde borrador o con
  observaciones, y sus archivos van con él (si se rechaza, tampoco quedan). «Mis trámites» no guarda nada.
- **Revisión y cotejo (F2 A2 a A5, M1):** la revisión guarda la vuelta que se abrió (hora real del envío) y la pantalla
  la compara con la de ahora: si la persona reenvió u otra pestaña ya revisó, no se guarda; la bandeja y «Ya registró la
  revisión…» enseñan la revisión que se aplicó (`APD_PERSONAL.revisiones(datos)`). El cotejo guarda la cita y la
  situación de partida (pendiente o en pausa, y la pausa): otra cita, una pausa o una cita cerrada lo detienen, en la
  pantalla y en la mezcla; una cita en pausa no pasa a «no se presentó» ni a «no era la persona». El expediente lo asigna
  la mezcla al terminar, consecutivo, y la pantalla muestra el que quedó (ya no lo anticipa al abrir). Un folio fiscal
  repetido se rechaza junto al campo y en la mezcla.
- **Grupos (F3 A1, M1, M2, M6, B10):** `APD_PERSONAL.guardaGrupoComprobado` (lee, guarda y comprueba; si no se aplicó,
  retira los eventos y rechaza con el motivo). «Programar» calcula el folio al guardar y le da a cada creación un id
  propio; la mezcla ignora un «crear» con un folio que ya existe y lo que lo acompaña. Agregar dice cuántas entraron de
  verdad y quién no, por qué; confirmar, dar de baja y cancelar dicen por qué no se hizo («el grupo tiene 4 personas y
  el mínimo es 5») y conservan lo escrito. Deshabilitados mientras guardan: «Guardar sin confirmar», «Al curso…»,
  «Completar…», «Confirmar el grupo», «Guardar la asistencia», «Publicar», «Ocultar» e «Iniciar el curso hoy».
- **Personal y sesión:** en la prueba no hay sesión del personal que cambie (perfil fijo); queda como contrato de la
  etapa 3 (`docs/ETAPA-2-PANTALLAS.md`, sección 2e).
- **Base:** regla `solicitud_activa` en `apd.solicitud_alta` (con el folio de la que está en curso, después de la
  elegibilidad); el índice `solicitud_una_activa` queda como última defensa. `probar-reglas`: el caso de dos solicitudes
  activas espera ahora ese código.
- **Bloque 3 sin tocar:** con el almacenamiento bloqueado o lleno, el envío de la solicitud sigue como antes (si no se
  pudo guardar, no se comprueba después); la comprobación posterior sólo corre cuando sí se guardó.
- Pruebas: `probar-sitio` 860 (antes 822; sección nueva `romperDos`, 38, `SOLO=romper2`: dos páginas del mismo contexto
  como dos pestañas, una comprobación por hallazgo; las 21 de hallazgos fallan con el código del commit c7281d3 y pasan
  con éste); `probar-examen` 76; `probar-esquemas` 128; `probar-base` y `probar-reglas` 178; auditor de CSS sin hallazgos
  (`apd.css`, `examen.css`). Cambió una comprobación existente: el cotejo ya no anuncia el número de expediente antes de
  terminar. Los guiones de los revisores (f1 t3b, t3c, t10; f2 03, 06, 07, 14; f3 t04, t05, t06, t26) se volvieron a
  correr en una copia (`scratchpad/auditoria-romper-bloque2/`, con `corre.sh`): ya no ocurre ninguno de los hallazgos.
  Los de f2 se adaptaron a «Atenderla como si fuera su día» y a que la pestaña con lo no guardado advierte al salir.
- Decisiones nuevas en `docs/DECISIONES.md` («Decisiones del 2026-10-19 (auditoría «intentar romperlo», bloque 2)»);
  contrato de la API en `docs/ETAPA-2-PANTALLAS.md` (2e); `docs/REGLAS.md` nombra `solicitud_activa`.

## 2026-10-19 · Bloque 77 · Auditoría «intentar romperlo» · bloque 3 (guardados que fallan y registros dañados)

- Liber aprobó corregir el bloque 3 de `docs/AUDITORIA-2026-10-18-romper.md` (F4 A1 a A6, A8, M1 a M3 y B3). Sólo afecta
  a la versión de prueba, que guarda todo en el navegador: con el almacenamiento bloqueado, lleno o en modo privado, las
  pantallas decían «Quedó guardado» o daban acuse y nada quedaba; un solo registro dañado hacía que todas vieran sólo los
  ficticios. Ahora nunca se da por guardado lo que no se guardó, y un registro dañado se salta sin llevarse lo demás. El
  estándar sigue en la 1.4.1 (`sitio/formkit/` sin cambios). Nada de lo hecho en los bloques 1 y 2 se repitió: el bloque
  2 ya evitaba el éxito falso de la revisión y del cotejo, pero con un mensaje equivocado («Otra revisión… al mismo
  tiempo»); ahora dicen que fue el navegador.
- **Común (`app/apd.js`):** `APD.textoNoGuardo(qué, trato)` y `APD.noGuardo(título, qué, trato)` (rechazo con código
  `almacenamiento` para `APD.muestraRechazo`): «Este navegador no permitió guardar … (puede estar en modo privado o con el
  almacenamiento bloqueado o lleno). Prueba / Pruebe en una ventana normal o en otro navegador.», el texto de «Crea tu
  cuenta», que ahora lo usa también. `APD.caducada()`: la marca de que lo guardado caducó (B3).
- **Persona:** la solicitud no da acuse ni folio si no se guardó (A1, `config-solicitud.js`); «Mi perfil» rechaza si no
  guardó el contacto, la adscripción o la fotografía, y la marca de fotografía nueva va después de la fotografía (A8,
  `config-datos.js`); «Cargar el documento correcto» guarda todos los documentos o ninguno (A4, `corregir.js`); «Entrar» y
  «Crea tu cuenta» dicen cuando no se pudo guardar la sesión (M1, `config-entrar.js`, `config-cuenta.js`).
- **Personal:** la revisión (A2, `revisar.js`) y el cotejo (A3, `cotejo.js`: la factura y la cita, o nada) dicen «No se
  guardó…» con el texto del navegador; el material de estudio avisa al ocultar o publicar y el formulario rechaza con
  mensaje, sin promesas sin atender (M2, `material-personal.js` y un aviso nuevo en `material-personal.html`).
- **Examen (A5, M3):** el servidor simulado (`examen-servidor.js`) rechaza con motivo `almacenamiento` si no escribió:
  responder, marcar, empezar, enviar, generar y reponer el código, suspender, pasar lista y el cierre por tiempo (si no se
  guarda, el examen sigue sin tiempo y sin aceptar respuestas). `examen.js` regresa la opción a la guardada y dice «No se
  pudo guardar tu respuesta: levanta la mano…»; si el envío no se guardó, no muestra resultado y se queda en la revisión
  (con el tiempo agotado, el reloj se detiene y «Enviar mis respuestas» lo vuelve a intentar). Avisos nuevos en
  `examen.html` (`data-aviso-falla`). `aplicar.js` muestra el rechazo de «Presente», «No llegó» y «Reponer código».
- **Registros dañados (A6, `archivos-prueba.js`):** la mezcla salta lo que no tiene forma de registro (vacío, sin persona
  en una solicitud de la prueba, sin hora, sin CURP) y aplica cada folio y cada evento de grupos por su cuenta: si uno
  falla, queda como estaba antes de él y siguen los demás. Cuenta los ignorados en `prueba_ignorados` (también en el
  material); el conteo del menú ya no falla con un registro vacío. `pruebas.js` pone bajo la franja un solo aviso («N
  registros guardados no se pudieron leer… «Borrar lo guardado»… los quita») y lo repite en «Guardado en este navegador»;
  «Borrar lo guardado» lo quita. `revision.js` ya no muestra el error junto con la lista.
- **Caducidad (B3):** `APD.cargar` ya no descarta `vencida`: marca la pestaña (sessionStorage, y en memoria si está
  bloqueado) y la primera pantalla a la que se llega dice una vez «Lo guardado en esta prueba se borró. Pasaron más de 7
  días sin usarla…». Estilo nuevo `.aviso-prueba` en `apd.css`.
- **Menú de pruebas:** «Entrar como», la persona nueva y el ajuste de preguntas obligatorias dicen cuando el navegador no
  guardó la sesión o el ajuste.
- Pruebas: `probar-sitio` 899 (antes 860; sección nueva `romperTres`, 39, `SOLO=romper3`: el navegador hostil con los
  scripts de inicio del frente 4 —localStorage que lanza o con cuota llena, sin IndexedDB o lleno, registros vacíos—; las
  22 de hallazgos fallan con el código del commit 2bd8fd9, servido desde una copia con `git archive`, y pasan con éste;
  las otras 17 comprueban que no queden errores ni promesas sin atender); `probar-examen` 76; `probar-esquemas` 128; auditor
  de CSS sin hallazgos (`apd.css`, `examen.css`). La base no cambió (`probar-base` y `probar-reglas` no aplican). Los
  guiones del frente 4 que reproducían estos hallazgos (02, 03, 04, 05, 06, 07, 12 y 13) se volvieron a correr en una copia
  (`scratchpad/auditoria-romper-bloque3/f4/`, con `corre.sh`): ya no ocurre ninguno. La solicitud, la revisión, el cotejo,
  la carga del documento correcto, «Mi perfil», «Entrar», «Crea tu cuenta», el material, el examen y el pase de lista dicen
  que el navegador no lo guardó, también con la cuota llena de verdad; con un registro dañado se siguen viendo la solicitud
  enviada y la revisión válidas; al caducar se dice una vez. Se adaptaron: 04 y la parte de caducidad de 07 (`07b-caduca.mjs`)
  a «Atenderla como si fuera su día» y a que el aviso va fuera de `<main>`, 03 a que la opción vuelve a la guardada y a que
  no hay resultado, y 02 y 12 para leer los avisos nuevos. La parte A de 07 no se volvió a correr (depende del cotejo de una
  cita futura, bloque 1).
- Decisiones nuevas en `docs/DECISIONES.md` («Decisiones del 2026-10-19 (auditoría «intentar romperlo», bloque 3)»);
  hallazgos marcados en `docs/AUDITORIA-2026-10-18-romper.md` («Estado de las correcciones») y en
  `docs/auditoria-romper/F4-datos-navegador.md` («Estado»).

## 2026-10-19 · Bloque 78 · Auditoría profesional (0.55)

- Pedida por Liber. En solo lectura, sobre el commit f58d284: seis revisores en paralelo (pruebas y datos, seguridad,
  robustez e integridad de la base, documentos y código, cotejo normativo, fechas), un revisor independiente para los
  frentes con altos y el auditor principal. Alcance aprobado: lo que no depende del estándar; pantallas, accesibilidad
  y textos, después de actualizar al estándar 1.5.1.
- Resultado: 55 hallazgos nuevos (0 críticos, 5 altos, 16 medios, 29 bajos, 5 informativos). Informe público:
  `docs/AUDITORIA-2026-10-19.md`; la parte sensible (seguridad de la base y cotejo del anteproyecto) está en los
  documentos del Proyecto. Huellas del repositorio iguales antes y después.
- Liber respondió las 15 preguntas (DECISIONES, «Decisiones del 2026-10-19») y aprobó corregir los bloques 1 y 2.
  Pendientes nuevos P162 a P170; P03, P16, P122, P140 y P152 al día.

## 2026-10-19 · Bloque 79 · Correcciones de la auditoría: fechas (bloque 1)

- Fecha pegada o insertada de golpe (AAAA-MM-DD, AAAA/MM/DD, dd-mm-aaaa, dd.mm.aaaa, con espacios) en los cinco campos
  de fecha: `app/apd.js` la deja en dd/mm/aaaa antes de la escritura guiada del estándar (R4-01, F2-A1, solución
  provisional de P152). La fecha de nacimiento también fallaba («1985-07-23» → 19/08/5072).
- Primer día del curso: máximo hoy + 12 meses, ese día incluido, en Programar, la ficha del grupo y `?semana=`
  (decisión 3).
- `sumaMeses` calcula como la base: 29/02/2028 + 12 meses = 28/02/2029 (B8-01, decisión 11). «Recoge tu credencial
  hoy mismo» por el día de la Ciudad de México (B8-02).
- Pruebas: zona horaria fija en `probar-sitio` y `probar-examen`, con una pasada en UTC (B8-03); pasada nueva
  `SOLO=fechas` con 28 comprobaciones (18 fallaban con el código anterior).

## 2026-10-19 · Bloque 80 · Correcciones de la auditoría: base de datos (bloque 2)

- Dos personas a la vez: `FOR UPDATE` en revisión, decisión de documentos, baja, asistencia y examen; código nuevo
  `apd:revision_ya_registrada` (E2-01 a E2-03; decisión 4). `herramientas/probar-concurrencia.sh` (paso 6 de
  `probar-base`): 20 escenarios, antes 3 bien, ahora 20. El arnés del revisor independiente: 291 órdenes, 0 violaciones.
  En algunos órdenes PostgreSQL resuelve un interbloqueo abortando una transacción (40P01): REGLAS dice cómo debe
  responder el backend.
- Tope del primer día del grupo en la base (`inicio_muy_lejano`); cita «cancelada» al cancelar la solicitud (A2-01,
  decisión 8; «Citas de cotejo» la muestra); CURP, RFC y correo con las mismas reglas que el formulario (A1-01).
- Bitácora: registra las 10 acciones que faltaban (E2-04); `apd_api` ya no escribe en ella y fecha, usuario y
  procedencia los pone la base (D-13). `apd_api` ya no pide folios ni abre expedientes directamente (E2-07, decisión 6).
  Acreditaciones migradas sólo con `usuario_tipo = 'migracion'`, fecha no futura y número fuera de la serie (D-01).
  Bloqueo por intentos (`intentos_maximos`, `minutos_bloqueo`, `apd.anotar_intento`; D-07). `search_path` sin
  `public` (D-10). Índices de la bandeja y del historial (D2-01). Respaldo con huella aparte y restauración de prueba:
  paso 7 de `probar-base` (decisión 5).
- `probar-reglas`: 173 → 298 casos; códigos de error sin caso, de 49 a 1 (`sin_adscripcion`, inalcanzable). De las 15
  pruebas de seguridad de la auditoría pasan 12: queda la pertenencia de la fila a la persona (D-06, P163) y la prueba
  de `public` en PostgreSQL 13-14, que se resuelve en la instalación (REGLAS).
- Integrado sobre «intentar romperlo» 1 a 3 (bloques 75 a 77, que se hicieron en paralelo): la fecha pegada queda con
  la solución de esos bloques; pendientes renumerados P162 a P170. Pruebas al cierre: `probar-base` 303 de 303,
  concurrencia 20 de 20, restauración 303 de 303; `probar-esquemas` 128; `probar-sitio` 927 (con axe); `probar-examen`
  79; `probar-volumen` 52; `auditar-sitio` 60 pantallas y 201 botones, sin avisos nuevos. Versión de prueba 0.57.

## 2026-10-19 · Bloque 81 · Correcciones de la auditoría: Grupos y personal (bloque 3)

- «Grupos»: cada organización vuelve a decir «Su grupo APD-G-…: N de 25, le faltan M para el mínimo» (o si alcanzan para
  uno propio); «Programar un curso» avisa y ofrece «Agregarlas a APD-G-…», y crear un segundo grupo de esa organización
  pide confirmación (R4-03, decisión 2). Sección nueva «Su fecha ya pasó»: «Propuesta vencida» con «Elegir otra semana»
  y «Confirmado · no inició» (R4-04, RI-07).
- «Citas de cotejo» desglosa su encabezado: atendidas, no se presentaron, sin pago, pausa vencida y canceladas
  («8 citas: 7 atendidas, 1 no se presentó»; B2-01, decisión 7).
- El instructor sólo abre sus grupos: con un grupo ajeno, también por `?folio=`, «Asistencia» y «Aplicar el examen» dicen
  «Este grupo lo da otra persona» (E1-01, decisión 12).
- «Programar»: sólo repite el folio de `?grupo=` si tiene la forma de un folio (E1-02); avisa antes de salir con cambios
  y guarda la semana en la dirección (B5-02); sin datos no deja botones activos (B5-01, ya corregido en 0.58; prueba
  nueva). Examen sin banco: «No se pudo abrir el examen. Avisa a quien aplica el examen.» (B5-03). Un registro dañado en
  los datos ya no tumba las pantallas de grupos (B5-04). pdf.js con `isEvalSupported: false` en el material (F3-01).
- Limpieza: código y 17 clases CSS sin uso fuera; una sola fila de persona y de bloque de organización para Grupos y
  Programar; `APD.cursoLargo` y `APD.MESES` sin copias; `data-calendario-curso` y la leyenda de anticipación del
  parámetro (R4-07, R4-08, R4-15). Las listas de horas e instructores se quedan en el HTML porque de ahí sale el esquema
  del servidor; una prueba nueva (`SOLO=limpieza`) comprueba que coinciden con `APD_PERSONAL`. La prueba de «Agregar
  personas de la espera» ya pulsa el botón real de la ficha (R4-14).
- Pruebas: `probar-base` 303 de 303, concurrencia 20 de 20, restauración correcta; `probar-esquemas` 128;
  `probar-sitio` 960 (con axe; 33 nuevas); `probar-examen` 79; `probar-volumen` 64 (12 nuevas).

## 2026-10-19 · Bloque 82 · Estándar de formularios 1.5.1 y documentos (bloques 4 y 5 de la auditoría)

- El sitio pasa del Estándar de formularios 1.4.1 al **1.5.1** (decisión de Liber; incluye la 1.4.4 que pedía la
  instrucción del proyecto). Copia regenerada con `construir-sitio`; logotipo de 477 × 96 (27 KB) y el `<img>` de las 21
  páginas con su tamaño real (P130).
- Se quitan las soluciones provisionales que el estándar ya resolvió: en `apd.css`, las reglas de `.estado`,
  `.tabla-bandeja` (`.estado`, `.tabla-valor`, `.mono`, `.btn`, `.btn-enlace`), el `max-width: none` de `.bajada` y
  `.ayuda-bloque` y las de `.chip-fijo` (P126, P134, P135, P145); `APD.aviso`, sustituido por `FormKit.aviso` con pasos
  y enlaces (P131; «Mis trámites», el inicio y «Material de estudio» cargan el núcleo para sus avisos); `APD.meta`,
  sustituido por `.linea-datos` (`APD.lineaDatos`, P134); el idioma `es-MX-u-hc-h23` que forzaba las 24 horas del
  acuse (P128); y el borrador propio de la solicitud: ahora es el del núcleo, que empieza con el primer gesto de la
  persona, con el almacén de la prueba como proveedor de archivos (P148). Lo propio del trámite se queda en
  `solicitud.js`: la franja se ofrece cuando la solicitud está lista, las declaraciones se vuelven a marcar, y al llegar
  los documentos se recalculan el curso, la experiencia y la revisión. Hallazgo de paso: en la 0.59, los documentos
  cargados después de recuperar un borrador no entraban en él (se recuperaban 2 de 4); con el del núcleo, los 4.
- Franja del borrador con los textos de la 1.5.1: «Recuperar borrador» (secundario), «Empezar de nuevo» con el foco en
  «Conservar» y «Descartar borrador». `mensajes-usted.js` ya no define `sesionExpira` (retirado) y pone en usted
  `archRechazoProceso`; los demás textos nuevos que se ven en el personal no se dirigen a nadie.
- Comprobado con la 1.5.1: una foto JPG con GPS en «Crea tu cuenta» se agrega y se guarda recodificada y sin EXIF (en
  la 0.59, una muy comprimida se guardaba con su ubicación) (P127); el RFC con Ñ se conserva en el cotejo y en el
  servidor (con la 1.4.1 se guardaba con N) (P129); el visor y los rótulos de la tabla, sin cambios que hacer (P146,
  P147). P152 sigue sin resolverse en la 1.5.1: la solución de `app/apd.js` se queda y sus pruebas (fechas y
  «romperlo») pasan. Auditor de CSS del estándar sobre `apd.css` y `examen.css`: 0 hallazgos.
- Documentos (bloque 5): P126 a P131, P134, P135 y P145 a P148 resueltos en `pendientes.json`; versión 1.5.1 en LEEME,
  ETAPA-1, ETAPA-2 y DECISIONES (fila nueva; la de la 1.4.1, sustituida); filas del calendario del personal y del
  examen de prueba de 10 preguntas (R4-06); P124 en lugar de P92 (R4-09); «esta semana y siete más» (R4-10);
  `dias_inhabiles`, parámetro previsto que no existe (R4-11); ETAPA-2 al día con el planeador y con los hallazgos del
  estándar abiertos, P152 a P158 y P166 (R4-12); el manual publicado pesa 11.7 MB (D3-01); «por vencer» son 31 días,
  como la base (REGLAS); cada «Anexo 1» dice de qué documento es (G1-03).
- `auditar-sitio` acepta el aviso «¿salir sin guardar?» al recargar una pantalla: desde la 0.59 se detenía en
  «Programar un curso» (ERR_ABORTED).
- Pruebas: `probar-base` 303 de 303, concurrencia 20 de 20, restauración correcta; `probar-esquemas` 131 (3 nuevas);
  `probar-sitio` 1029 (con axe; 69 nuevas, `SOLO=estandar` entre ellas); `probar-examen` 79; `probar-volumen` 64;
  `auditar-sitio` 60 pantallas y 201 botones, con los mismos 2 hallazgos que la 0.59 (un enlace del visor bajo el botón
  del menú de pruebas y «Ir al contenido» en «Corregir»).

## 2026-10-19 · Bloque 83 · Pruebas y repositorio (bloque 6 de la auditoría)

- **Las baterías siguen después de una falla (A1-02).** `probar-sitio` corre cada parte en `parte()` y `probar-volumen`
  en `paso()`: una parte que se detiene cuenta como falla y las demás corren; al final se dice cuántas comprobaciones
  hubo y qué partes se detuvieron. Con una falla provocada al principio de «Programar», la 0.60 corría 667
  comprobaciones del sitio y 0 de volumen; ahora, 1043 y 60.
- **Más cobertura (A1-04).** axe revisa las 36 pantallas a 390 y a 1280 px, con «Cargar el documento correcto» y su
  versión con errores; volumen revisa «Programar» con toda la espera (66 personas, propone 25).
- **Verificación en GitHub (A1-05, decisión 13).** `.github/workflows/pruebas.yml`, en cada push y PR: la base en un
  PostgreSQL 16 desechable (`probar-base` y que los ficticios regenerados sean los guardados) y el sitio con el estándar
  1.5.1 del repositorio público (`sitio/` igual a lo que construye el generador, pendientes y esquemas al día,
  `probar-sitio` con axe, `probar-examen` y `probar-volumen`). Las fallas salen como anotaciones del commit
  (`herramientas/en-github.sh`). No publica.
- **Ficticios estables (A3-01).** El `id` del material de estudio se deriva de su clave y su archivo, como el de los
  catálogos: dos instalaciones dan el mismo `datos/ficticios.json`, y un «Ocultar» hecho en el navegador de prueba ya
  no se pierde al republicar. `probar-base` dice si el archivo cambió respecto al guardado.
- **Política de contenido (B7-01, decisión 9).** `construir-sitio` pone en las 21 páginas, justo después de `charset`,
  la misma CSP estricta (`default-src 'self'`, sin `unsafe-inline` ni `unsafe-eval`; `blob:` para vistas previas y el
  visor; `object-src 'none'`, `base-uri 'none'`) y `referrer` `same-origin`. Prueba nueva `SOLO=csp`: la política en
  las 21, y ninguna violación en las 21 pantallas, el visor de PDF y la foto de la cuenta; en «romperlo 2» una
  violación cuenta como error de consola. En el SIA va como encabezado, con `frame-ancestors 'none'`.
- **Hallazgo de paso, corregido.** Con la CSP, la solicitud abierta en una segunda pestaña se detenía: los datos
  llegaban antes de que el estándar iniciara el formulario y `FormKit.pasos` no existía todavía. Era una carrera real
  (con la API pasaría igual con una respuesta rápida): `APD.cargar` ya no entrega los datos antes de que la página
  termine de cargar. axe se inyecta por el protocolo del navegador, porque la CSP no deja scripts en línea.
- **Licencia (F3-02, decisión 10).** `LICENCIA.md`: «Todos los derechos reservados» mientras la Secretaría decide la
  licencia (P167), con los datos ficticios, la identidad institucional y las licencias de terceros (pdf.js y sus fuentes,
  Roboto, Cabin; Playwright y axe-core sólo en pruebas). `construir-sitio` copia del estándar el manifiesto de lo que
  está en `sitio/vendor` (`MANIFIESTO.json`, con huella sha256); prueba nueva `SOLO=licencias`.
- Pruebas: `probar-base` 303 de 303, concurrencia 20 de 20, restauración correcta, dos instalaciones con el mismo
  archivo; `probar-esquemas` 131; `probar-sitio` 1096 (con axe; 67 nuevas); `probar-examen` 79; `probar-volumen` 68;
  `auditar-sitio` con los mismos 2 hallazgos que la 0.59.

## 2026-10-20 · Bloque 84 · Revisión de accesibilidad estable y visor (P171)

- Publicada la 0.61 (bloque 6). En GitHub, la corrida del commit de fusión del PR #4 falló una vez en axe: contraste de
  una opción recién marcada en «Revisar» (rechazo), medido a media transición de color; la del commit de la 0.61 y las
  anteriores pasaron. axe corre ahora con movimiento reducido (el estándar anula sus transiciones) y después de que
  terminan las animaciones, en `probar-sitio` y en `probar-examen`; cada violación sale con el marcado del elemento.
- Con la pantalla ya asentada, axe vio un hallazgo real del estándar: el visor 1.5.1 arma `div.visor-hojas` con
  `aria-label` y sin rol (aria-prohibited-attr, cotejo con la factura en escritorio). Solución provisional en
  `app/apd.js`: `role="region"` en las páginas con visor. Registrado para el estándar como P171.

## 2026-10-20 · Bloque 85 · Anteproyecto de lineamientos 0.5 (bloque 7 de la auditoría)

- El anteproyecto pasa a la versión de trabajo 0.5. Su texto no está en este repositorio, que es público: vive en el
  Proyecto de Claude (`claude/ANTEPROYECTO-LINEAMIENTOS-v0.5.md` y `claude/lineamientos/`).
- Liber aportó los textos vigentes que faltaban (Ley Orgánica del Poder Ejecutivo, Reglamento Interior, Código Fiscal,
  Código Penal para el Distrito Federal, Ley de Procedimiento Administrativo y la Ley de Protección de Datos Personales
  en Posesión de Sujetos Obligados publicada el 13/07/2026, que abrogó la de 2018). Todas las citas se cotejaron contra
  ellos, con una revisión independiente; ya no quedan huecos «[Art. __]».
- Corregidos G1-06, G1-07 y G1-09 de la auditoría del 19/10. Decisiones de Liber (DECISIONES, Lineamientos): se ratifica
  P133 y se cita sólo el art. 190 del Reglamento Interior.
- Impacto en el sistema: P172 (la notificación electrónica surte efectos cuando la persona confirma su recepción, con un
  máximo de tres días hábiles, y si no, estrado electrónico; art. 82 de la Ley de Procedimiento Administrativo) y, en
  P137, el consentimiento para la huella digital, que es dato sensible. P31, P50 y P139 citan las leyes vigentes. El
  campo `lineamientos` de los pendientes pasa a la versión 0.5 (los números de artículo no cambian).

## 2026-10-20 · Bloque 86 · Auditoría de seguimiento: pantallas, accesibilidad, textos y peso

- Última parte de la auditoría del 19/10 (lo que se pospuso hasta tener el estándar 1.5.1): A6, B1, B4 completa, B6,
  C1 a C6 y D4, sobre `d58c611`. Cinco revisores en paralelo y uno independiente, en solo lectura (huellas sin cambios).
- Resultado (`docs/AUDITORIA-2026-10-20.md`): 0 críticos, 1 alto (B4-01: en «Grupos», la barra fija tapa la casilla
  enfocada), 16 medios, 45 bajos, 5 informativos y 13 fallas del estándar sin clave. axe sin violaciones en más de 1,000
  corridas; todo se puede hacer con teclado; 0 enlaces rotos; un solo trato por público.
- Informes de cada revisor y guiones para repetirla en `docs/auditoria-2026-10-20/`. Nada se corrigió: el plan va en
  bloques y espera las decisiones del dueño.

## 2026-10-20 · Bloque 87 · Correcciones de la auditoría de seguimiento: foco, accesibilidad, mensajes y continuidad

- Bloques 1 y 2 del plan de `docs/AUDITORIA-2026-10-20.md` (sección 11), aprobados por Liber. Cada hallazgo con la
  misma prueba antes (falla) y después (pasa), y una prueba permanente.
- **Foco y accesibilidad.** B4-01 (el único alto): en «Grupos», la barra de elegidas reserva su alto
  (`scroll-padding-bottom` medido con `ResizeObserver`) y deja de ser fija si pasa de un cuarto de la ventana; con
  volumen, las casillas tapadas al recorrer con Tab bajan de 56, 75 y 75 a 0 en 1440, 1280 y 1024. RI-02 (los botones de
  día y mes conservan el foco en su límite), RI-06 y RI-08 (foco y texto del visor en Revisar y el cotejo), RI-09 y
  Citas (avisos que ya no son alerta en cada carga), B4-03, RI-03 y RI-04 (un anuncio por acción: de 31 pasos con más
  de uno a 3, que son del estándar), B1-03 (reserva del menú de pruebas), B4-05 (sección actual subrayada), B4-06
  (espaciado de texto de 1.4.12 sin desborde a 320 px), B4-07 (enlaces con nombres distintos) y A6-01 (marcador de
  posición a 4.71:1 o más).
- **Mensajes y continuidad.** B6-01 («Tu sesión terminó…», con el texto adaptado en las dos pantallas sin borrador),
  B6-02 («Crea tu cuenta» avisa antes de salir y recupera lo escrito, sin contraseña ni fotografía; excepción a FRM-43,
  P189), B6-03 («Atrás» después de recargar), B6-04 y D4-03 (la versión va escrita en cada página como
  `<meta name="sia-version">`: 0 descargas de `VERSION`, antes 48), B1-02, B1-04, B1-05 y C5-02 a C5-04.
- **Estándar.** Las 13 fallas sin clave de la sección 9 y tres más que salieron al corregir quedan como P173 a P188;
  los rodeos en `sitio/app/` citan su número.
- Pruebas: `probar-sitio` 1154 (con axe; 58 nuevas, partes `SOLO=foco` y `SOLO=continuidad`), `probar-examen` 79,
  `probar-volumen` 82 (14 nuevas), `auditar-sitio` con los mismos 2 avisos en 65 pantallas (antes 60),
  `probar-esquemas` 131. Evidencia de cada corrección fuera del repositorio, con el auditor.

## 2026-10-20 · Bloque 88 · Correcciones de la auditoría de seguimiento: tareas del personal y fechas

- Publicada la 0.62 (bloques 1 y 2). Bloques 3 y 6 del plan de `docs/AUDITORIA-2026-10-20.md`, aprobados por Liber,
  con la misma prueba antes y después y una prueba permanente por hallazgo.
- **Tareas y estados del personal (bloque 3).** El planeador vuelve a decir cuántas personas esperan 31 días o más y
  cuántos grupos alcanzan (C1-01); la foto del pase de lista es una miniatura que se amplía (C1-02); «Programar» y
  «Completar» proponen primero a todas las vencidas (C1-03); las revisiones anteriores se ven abiertas, el aviso de día
  sin capturar lleva a ese día y los grupos de mismo nombre se distinguen (C1-04 a C1-06); «Por atender» en «Citas»
  (C1-07); fecha, hora y lugar del curso en la tarjeta de «Mis trámites» (C2-02); filtros de la bandeja en la dirección,
  la cuenta dice qué filtros, búsqueda y elegidas que persisten en la pestaña, avisos entre pestañas y cuentas
  correctas (C4-01 a C4-08); «Programar» abre con las propuestas y el resto plegado (C3-01, decidido hoy); el formato de
  los documentos se dice una vez (C3-02) y la solicitud ya no pide «No soy un programa automático» (C3-03).
- **Fechas (bloque 6, C5-01).** Dos funciones, `APD.fechaLarga` y `APD.fechaCorta`, en la hora de la Ciudad, en las 19
  pantallas que escriben fechas; se quitaron siete copias locales. El detector de la auditoría pasa de 13 formas y 298
  renglones fuera de lo decidido a 0. El acuse conserva la fecha del estándar (P184).
- Decisiones nuevas en DECISIONES; P190 (rango repetido en «Asistencia»).
- Pruebas: `probar-sitio` 1199 (partes `SOLO=tareas` y `SOLO=fechas`), `probar-examen` 79, `probar-volumen` 106,
  `auditar-sitio` con los mismos 2 avisos en 65 pantallas, `probar-esquemas` 131 (`solicitud.json` sin la casilla).

## 2026-10-21 · Bloque 89 · Correcciones de la auditoría de seguimiento: sistema visual

- Publicada la 0.63 (bloques 3 y 6). Bloque 4 del plan de `docs/AUDITORIA-2026-10-20.md`, con las decisiones de Liber
  del 20/10 y del 21/10.
- **Un botón principal por pantalla** (C6-02, P164, lo que quedaba de C2-01), con la tabla confirmada por Liber.
- **Lo elegido** con el tratamiento del estándar en curso, persona, días, «¿Asistió?» y visor (C6-03), visible con
  colores forzados (C6-01). **Bandeja:** desde 10 días, «te toca actuar» en rojo con «N días · atrasada» (C6-04).
  **Asistencia:** Sí/No del estándar y «Todas asistieron» (C6-09). **Opción deshabilitada:** su motivo fuera de la opción,
  a 5.14:1 (decisión 5 b). **«No vigente»:** dos textos y dos colores (C6-05). **Calendario:** sin nota en la celda en
  teléfono; ya no queda texto a 10.2 px (C6-10). Bajos: avisos con su ícono (C6-08), borde del calendario a 3.43:1
  (A6-02), plegables del estándar (C6-06), de 41 a 33 aspectos de botón (C6-07), medidas a tokens (A6-03).
- Pendientes nuevos: P191 y P192 (propuestas al estándar), P193 (plegable del examen) y P194 (estructura de `apd.css`).
- Pruebas: `probar-sitio` 1234 (parte `SOLO=visual`, 35), `probar-examen` 79, `probar-volumen` 106, `auditar-sitio`
  con los mismos 2 avisos en 65 pantallas, `probar-esquemas` 131.

## 2026-10-22 · Bloque 90 · Correcciones de la auditoría de seguimiento: peso (parte aprobada del bloque 5)

- Publicada la 0.64 (bloque 4). Del bloque 5 se hizo lo que no espera el teléfono real: D4-01 y D4-04. D4-02 (scripts
  con `defer`) espera P33, como decidió Liber.
- **D4-01.** La bitácora de los datos ficticios va aparte (`datos/bitacora-ficticia.json`, fuera del sitio): ninguna
  pantalla la leía. El archivo que carga cada pantalla baja de 760 a 494 KB (84 a 69 KB comprimido) y se pide con
  `?v=<versión>` y caché normal: dentro de la misma versión ya no se vuelve a descargar (antes, 761 KB en cada pantalla).
  `probar-base` y la verificación de GitHub comparan los dos archivos con los guardados.
- **D4-04.** La búsqueda de «Citas» ya no reescribe las 127 filas ni vuelve a preparar las 762 celdas en cada tecla y
  filtra tras 150 ms sin teclear: la peor tecla con volumen pasa de 184 a 232 ms a 32 a 40 ms con procesador 4×.
- **Presupuesto** (decisión del 20/10): el personal cumple; la persona aún no del todo (P195).
- Pruebas: `probar-sitio` 1241 (parte nueva «peso»), `probar-examen` 79, `probar-volumen` 109, `probar-base` 303,
  `probar-esquemas` 131, `auditar-sitio` con los mismos 2 avisos en 65 pantallas.

## 2026-10-23 · Bloque 91 · Sesión de trabajo del 23/10: decisiones del área aplicadas al sistema

- Publicadas la 0.65 (peso) y la 0.66 (mapa de Google del Vivero en «Mis trámites», con la dirección confirmada).
- Notas de la sesión de trabajo del 23/10 capturadas en el tablero de pendientes; Liber las toma como respuestas (P03:
  sí se pide el comprobante de domicilio; P49: credencial sin huella ni antigüedad aunque se aparte de la NADF; P92 sigue
  pendiente). Decisiones en DECISIONES (2026-10-23); 11 pendientes resueltos y P196 y P197 nuevos.
- **Parte A.** Corregido el calendario de la fecha de la cita en «Revisar» (el campo se vaciaba al elegir el día).
  «Recibimos la corrección de tus documentos». «Constancia de situación fiscal» de la persona solicitante (P196). La
  solicitud de poda no pregunta la licenciatura. Dictaminador: 2 años consecutivos de poda (P197). Mayoría de edad.
  Universidad Autónoma Chapingo. Citas de 9:30 a 14:30, curso de 9:00 a 15:00, informes de 9:00 a 15:00, de lunes a
  viernes; cursos que empiezan en lunes; quinto día de repaso y examen final; máximo 2 grupos a la vez; prioridad desde
  15 días; sólo gobierno local y federal en bloque.
- **Parte B.** Cancelación de la acreditación por instructores y administración, con motivo y fundamento, en la base,
  una pantalla nueva del personal («Acreditaciones» y su ficha), «Mis trámites» y «Verificar». Reposición de la
  credencial: la persona carga el acta, el personal la revisa y valida la factura; misma acreditación, folio y vigencia;
  cuota configurable (P140). La barra de «Grupos» ya no deja asomar casillas fuera de ella (0 de 456 tamaños).
- Anteproyecto de lineamientos 0.6 y registro de reforma de la NADF actualizados en el Proyecto (fuera del repositorio).
- Pruebas: `probar-base` 372 (concurrencia 24), `probar-esquemas` 149, `probar-sitio` 1458, `probar-examen` 79,
  `probar-volumen` 111, `auditar-sitio` con los mismos 2 avisos en 85 pantallas.

## 2026-10-24 · Bloque 92 · «Grupos» por pasos (opción B1)

- Publicada la 0.67 (sesión del 23/10). Liber vio que «Grupos» no dejaba ver dónde se arma un grupo ni qué fechas están
  libres. Se hicieron maquetas («Grupos: propuestas de rediseño») y eligió la B1: un paso a paso con calendario.
- «Grupos» y «Programar un curso» quedan en un solo camino: el curso, la semana (calendario por mes con la columna
  «Semana»: «Libre» con sus lugares o «No disponible» y su motivo, y los grupos existentes en sus días), quiénes van (las
  que más esperan, con sus bloques) y confirmar. Los grupos programados, en una tabla con lo que le falta a cada uno y
  sus acciones; «Programar un curso» redirige y conserva sus parámetros. La dirección guarda el paso.
- Pruebas: `probar-sitio` 1599 (parte `SOLO=grupos`), `probar-volumen` 119 (112 en espera y 40 grupos),
  `probar-esquemas` 151, `probar-examen` 79, `auditar-sitio` con los mismos 2 avisos en 89 pantallas.

## 2026-10-24 · Bloque 93 · Revisar, cotejo y «Crea tu cuenta» por pasos

- Liber pidió que las tareas se hagan por pasos para que las entienda cualquier persona, de cualquier escolaridad. Se
  hicieron maquetas («Pantallas por pasos: propuestas») y las aprobó.
- **Revisar una solicitud:** perfil (sólo dictaminador), un paso por cada documento con «¿El documento está bien?»,
  resultado y fecha de la cita sólo si todo está bien. **Cita de cotejo:** ¿es la persona?, documentos originales, pago y
  factura, resultado. **Crea tu cuenta:** quién eres, cómo te avisamos, tu fotografía, tu contraseña, revisa y crea; la
  fecha de nacimiento y el sexo salen de la CURP. Con el módulo de pasos del estándar; la base no cambia.
- Se une con «Grupos» por pasos (bloque 92). Pruebas: parte nueva `SOLO=pasos` en `probar-sitio`.

## 2026-10-24 · Bloque 94 · Horario fijo y asistencia hasta el pase de lista

- Publicada la 0.68 (tareas por pasos). Liber probó la versión publicada y reportó dos cosas.
- **Horario fijo.** El curso es de 9:00 a 15:00 (parámetros): en «Grupos» y en la ficha del grupo ya no hay menú de hora
  de entrada; se muestra el horario y el grupo la toma del parámetro. Lo que le falta a un grupo ya no incluye «hora».
- **Asistencia día por día.** Al guardar un día, un botón principal lleva al siguiente («Seguir con el día N+1») y, al
  guardar el penúltimo, al pase de lista del último día en «Aplicar el examen», que ahora empieza por «Día 5 de 5 · Pase
  de lista en el salón de cómputo». «Asistencia» muestra la lista del último día; en la renovación hay un solo botón.
- Pruebas: `probar-sitio` con las partes `SOLO=asistencia5`, `probar-esquemas` 151 (sin `hora_entrada`).

## 2026-10-25 · Bloque 95 · Ajustes de la revisión con el equipo

- Documento «Solicitud de ajustes al Sistema de Acreditación de Podadores y Dictaminadores» (revisión de Liber con el equipo).
  Ya estaban en la 0.69: dos años de poda para dictaminador, «Recibimos la corrección de tus documentos», el calendario de la
  cita, el quinto día y el código del examen. Decisiones del 25/10 en `docs/DECISIONES.md`.
- **Examen y carrera (parte A):** lectura en voz alta de preguntas y opciones; las respuestas esperan la conexión en la
  computadora; compatibilidad con Safe Exam Browser (`docs/EXAMEN-SEB.md`); la carrera que no está en el catálogo se escribe
  y la ayuda lo dice; la duración del curso completa en acuse, «Mis trámites», ficha del grupo y asistencia.
- **Grupos y correcciones (parte B):** grupo propio sólo de gobierno, sin oficio (P202); perfil «Capacitación» que asigna
  instructor y confirma (P92); dos oportunidades para corregir, con cierre y aviso S7 (P206 por confirmar).
- **Registro asistido (parte C):** cuenta sin contraseña y correo opcional creada por revisión y cotejo, marcas de lectura y
  aceptación, captura de la solicitud, ventanilla, avisos por teléfono y activación posterior (P207 a P213).
- **Reloj del examen:** se detiene durante un corte (señal de vida cada 12 s, pausa tras 30 s sin señal, tope de 30 min
  acumulados, P214); quien aplica ve «Sin conexión desde…»; contrato para el SIA en `docs/EXAMEN-SEB.md`.
- Lineamientos 0.7 (Proyecto): atención asistida (art. 6), dos oportunidades (art. 30), evaluación con código, voz alta y
  reloj detenido (arts. 40 y 41), grupos en bloque (art. 37).
- Pruebas: probar-base 439, probar-sitio 2377, probar-examen 180, probar-volumen 123, probar-esquemas 167, auditar-sitio 111
  pantallas (2 avisos, el conocido de «Ir al contenido» en la corrección, también en modo asistido).

## 2026-10-25 · Bloque 96 · Acomodo de escritorio

- Liber pidió (25/10) que, como el sistema se usará en escritorio, no haya scrolls interminables y lo que se necesita siempre
  esté a la vista. Diagnóstico con mediciones de 17 pantallas en `docs/diseno-escritorio/DIAGNOSTICO.md`; maqueta
  «Escritorio: propuestas de acomodo»; decisión del 25/10 en DECISIONES.
- Hecho en tres partes y unificado en `apd.css` (sección «Escritorio», propuestas al estándar E1 a E22) y `app/escritorio.js`:
  - **Cabecera compacta del personal** (de 365 a 166 px) desde 1024 px.
  - **Revisar una solicitud:** franja fija con la persona; desde 1280 px pasos verticales | decisión | visor; de 2.4 a 1.5
    pantallas por paso; «Así queda la revisión» en la columna del visor en el resultado.
  - **Cita de cotejo:** columna fija con la foto y los pasos; originales en filas; de 2.9 a 1.45 pantallas.
  - **Inicio del personal:** indicadores, pestañas (módulos `pestanas` y `paginacion` del estándar), paginación de 25; con
    volumen, de 6.5 a 2.4 pantallas.
  - **Grupos:** panel fijo «Tu grupo» con cupo y «Siguiente»; pestañas para programados y terminados.
  - **Asistencia y pase de lista** en lista hacia abajo (pedido de Liber), con totales y «Guardar» o la cuenta e «Imprimir los
    códigos» fijos; **ficha del grupo** con datos en columnas y pestañas.
- En teléfono (menos de 1024 px) todo queda como antes. Corregido «Contacto: null» en Revisar para el registro asistido sin
  correo.
- Pruebas: probar-sitio 2735 (partes nuevas `escritorio`, `escritorio-a`, `-b` y `-c`), examen 180, volumen 138, esquemas
  167, auditar-sitio 111 pantallas con los 2 avisos conocidos. Quedan Citas de cotejo y Acreditaciones.

## 2026-10-26 · Bloque 97 · Sin registro asistido, letreros de ayuda, perfil directivo y cita en 20 días hábiles

- Liber decidió (26/10) que la única diferencia para quien no sabe leer o escribir sean letreros de ayuda: sin cuentas sin
  contraseña, sin captura por el personal y sin avisos por teléfono. Decisiones del 26/10 en DECISIONES.
- **Registro asistido, fuera** de la base y de las pantallas (cuenta sin contraseña, marcas de lectura, captura, acuse
  impreso, avisos por teléfono, su parámetro y permisos). La ventanilla queda como **«Consultar un trámite»** del personal:
  busca por CURP, nombre o folio y dice en qué va el trámite y qué sigue. Los ficticios asistidos son cuentas normales.
- **Letreros «¿Necesitas ayuda?»** en inicio, «Crea tu cuenta», entrar, solicitud, correcciones y «Mis trámites»: un solo
  fragmento con la sede, dirección y horario de los parámetros, después de la acción principal.
- **Perfil «Directivo» (P201):** cancela acreditaciones junto con el instructor; la administración ya no.
- **Cita de cotejo dentro de 20 días hábiles (P205)**, parámetro editable; sin el límite de 6 meses. Plazos de 10 días para
  revisar y 20 para corregir como parámetros; «Mis trámites» dice hasta cuándo (P199, en parte).
- Pendientes resueltos: P201, P205, P206, P214 y P207 a P213.
- Pruebas: probar-base 408 (salen 49 casos del registro asistido y los 6 meses; entran 18), probar-sitio 2783 (partes nuevas
  `consulta`, `ayuda`, `directivo`, `cita20`), examen 180, volumen 138, esquemas 155, auditar-sitio 109 pantallas con el
  aviso conocido.
- Respuestas de Liber (26/10, en DECISIONES): el directivo también usa «Consultar un trámite» y ve los grupos sólo de
  lectura (parámetro `perfiles_grupos_solo_lectura`, regla `grupos_solo_lectura`); la cita reprogramada cuenta sus 20 días
  hábiles desde que se da (prueba que lo fija); sólo sábados y domingos son inhábiles; «Corrige a más tardar el …». Prueba
  intermitente B4-03 del PR #20 resuelta (se espera el anuncio de la pestaña inicial antes de la marca). probar-base 416,
  probar-sitio 2803 (directivo 45), auditar-sitio 113 pantallas con el aviso conocido.

## 2026-12-11 · Bloque 98 · La adscripción pasa de la cuenta a cada solicitud

- Liber pidió (11/12) sacar la adscripción de «Crea tu cuenta»: el trabajo de una persona cambia y en el registro metía
  ruido. Análisis: todo lo que decide con ella (bloque y grupo propio de gobierno, inscripción, demanda) ya leía la copia de
  la solicitud; la del perfil sólo servía para proponerla. Eligió la opción A: preguntarla en cada solicitud.
- **Base:** `solicitante` ya no tiene `adscripcion` ni `organizacion_id` (ni sus restricciones, índice, bitácora y
  permisos). `solicitud_alta` propone la de la solicitud anterior; se comprueba al crear y al cambiar; se cambia mientras es
  borrador o tiene observaciones; sin ella no se envía (`sin_adscripcion`).
- **Pantallas:** «Crea tu cuenta» y «Mi perfil» sin adscripción (sale el `?volver=` que mandaba de la solicitud a «Mi
  perfil»). La solicitud pregunta «Tu trabajo» en el paso 1 con el fragmento de siempre, propone la anterior y dice de qué
  folio viene. `APD.llenaAdscripcion` y `APD.adscripcionAnterior` en `apd.js`. Sale `.perfil-valor`, que nada usaba.
- **Esquemas del servidor:** sale `perfil-adscripcion.json`; la cuenta ya no la acepta y la solicitud la exige.
- **Prueba fechada:** el caso «Un grupo no se confirma por debajo del mínimo (4 de 5)» fallaba en main desde que pasó el
  02/11/2026; ahora usa una fecha simulada fija.
- Pendientes nuevos P215 (comprobar en el cotejo la adscripción de gobierno) y P216 (cambio de trabajo después de enviar).
  Decisión en DECISIONES; la del 15/10 queda sustituida. Anteproyecto de lineamientos a la versión 0.10 (arts. 5, 23, 27 y
  71), fuera del repositorio.

## 2026-12-11 · Bloque 99 · Lectura automática de la CURP y de la constancia de situación fiscal (P217, en parte)

- A pedido de Liber, primer paso del plan de validación de documentos (sin IA): `sitio/app/lector-documentos.js` lee el texto
  del PDF con el pdf.js del visor y aplica reglas fijas. CURP de RENAPO: CURP, dígito verificador, nombre (se compara sin
  acentos) y fecha de emisión. Constancia del SAT: RFC, CURP, nombre, código postal, régimen, estatus y fecha del sello.
- Solicitud y corrección: aviso al cargar (bien, revísalo o no se pudo leer), que nunca bloquea. «Revisar»: recuadro con lo
  leído y «la decisión es de quien revisa». Cotejo: RFC y nombre de la factura prellenados con la constancia.
- Documentos ficticios con el mismo formato que los reales (`herramientas/documentos-lectura.py`, en `verificacion/lector/`);
  los reales que se probaron no entran al repositorio. Prueba nueva `npm run probar-lector` (14 casos de reglas y 26 de
  pantalla en teléfono y escritorio), también en GitHub Actions.
- Sigue en P217: PDF que abra y sin contraseña, fechas del comprobante y de la identificación, hora de apertura de la
  revisión y repetir la lectura en el servidor del SIA.

## 2026-12-11 · Bloque 100 · Menú de pruebas más simple

- Liber (11/12): el menú de pruebas confundía al equipo, con muchas opciones y sin forma clara de entrar a una etapa. En el
  teléfono medía unos 2 500 px y tenía dos caminos para lo mismo (registro anterior en «Crea tu cuenta» y en «Entrar
  como»; CURP y contraseña en «Entrar»). Pidió numerar los pasos y aprobó la maqueta (`maquetas/menu-pruebas-simple/`).
- **`app/pruebas.js`:** una vista a la vez. Inicio: «Estás como», «En esta pantalla» (llenar, «Ir al paso» con fichas
  numeradas, casilla «Saltar las preguntas obligatorias»), «¿Qué quieres probar?» y el pie con «Más opciones de prueba»
  plegado y «Empezar de cero». «Ir a una etapa del trámite» en tres pasos numerados (etapa, situación, entrar) y
  «Entrar como personal» por papel. Salen los selectores `#menu-pruebas-perfil`, `#menu-pruebas-persona`,
  `#menu-pruebas-migrada` y `#menu-pruebas-llenar`, y `selectCasos`.
- **`app/casos-prueba.js`:** `ETAPAS` (cada caso de una persona en una sola etapa), `porEtapa`, `personal`, `etapaDe`; el
  personal, regrupado por papel con verbos.
- **Pruebas:** `probar-sitio.mjs` usa `entraComoCaso` y `casosDelMenu`; comprueba las ocho etapas y que los 59 casos
  encuentran persona.

## 2026-12-11 · Bloque 101 · Revelado progresivo en todas las pantallas

- Liber pidió (11/12) revisar todas las pantallas contra la regla de revelado progresivo: lo que depende de un paso no se
  ve antes, y lo que no aplica se oculta en lugar de deshabilitarse. Se recorrieron los 56 estados de `auditar-sitio` en
  teléfono y escritorio, con un sondeo de controles deshabilitados a la vista. Hubo 9 hallazgos (lista con capturas en los
  documentos del Proyecto).
- **Corregidos:** en «Aplicar el examen», «Avance», los pasos del examen e «Imprimir los códigos» aparecen con la primera
  persona presente. En la solicitud, la acreditación que no se puede pedir no se muestra (su motivo sí); al continuar sólo
  se ve la suya; «Tu trabajo» y «Tus estudios» aparecen al elegir la acreditación (esquema del servidor regenerado). En
  el cotejo retomado, «Sí, es igual» no se muestra hasta que llega el documento nuevo, con una nota. En «Grupos», un grupo
  que ya existe muestra sólo su curso. En la ficha del grupo sólo se listan las personas instructoras libres, y la ayuda
  dice cuántas tienen otro curso. En «Asistencia», quien ya presentó el examen muestra su asistencia como dato fijo.
- **Queda para facturación:** la entrega de la credencial repuesta pide la factura de entrada; se encadena (identificación
  → factura → datos) en el rediseño de facturación.
- **Excepciones que se quedan:** los días del calendario de «Grupos» y las flechas de mes y de día en su límite
  (`aria-disabled`, con el motivo en el nombre), y los botones ocupados mientras guardan.
- Decisiones en DECISIONES: sustituye la del 14/10 y ajusta la del 18/10 (F2 A7).
- Pruebas: `npm run probar-revelado`, nueva, con una prueba por hallazgo y una pasada que falla si aparece un control
  deshabilitado a la vista. probar-sitio al día con el comportamiento nuevo (6 comprobaciones que esperaban lo
  deshabilitado). probar-examen 169, probar-esquemas en verde.
## 2026-12-12 · Bloque 102 · Recorrido del trámite paso a paso (bloque 1: motor y pasos 1 a 6)

- Liber (12/12): al probar no sabía qué paso seguía ni con qué papel. Pidió recorrer la plataforma como una sola persona
  que hace de solicitante, revisora, cotejo, etc., con «Siguiente paso» y el papel señalado en pantalla. Eligió camino
  normal primero y aprobó la maqueta (`maquetas/recorrido/`).
- **`app/recorrido.js` (nuevo):** estado en `localStorage` `apd.recorrido`; tabla de 14 pasos (papel, pantalla, sesión,
  cuándo se cumple, «Hacerlo por mí»); barra bajo la franja, aviso «Ahora eres» al cambiar de papel, lista plegable de
  los 14 pasos. Los pasos 1 a 6 están completos; 7 a 14, «próximamente».
- **`app/pruebas.js`:** tarea «Recorrer el trámite completo» (o «Seguir el recorrido»); `APD_PRUEBAS.llena` para que el
  recorrido llene con datos ficticios; la solicitud ficticia responde «No» en la adscripción; la línea de ubicación no
  se pinta mientras hay recorrido. Las 24 páginas que cargan `pruebas.js` cargan también `recorrido.js`.
- **`app/apd.css`:** estilos de la barra y del aviso (de la maqueta).
- **Pruebas:** `SOLO=recorrido` (30 comprobaciones, teléfono y escritorio): los seis pasos con «Hacerlo por mí», papel de
  cada paso, sin «Siguiente paso» antes de cumplir, sin desborde ni errores; el menú ahora tiene tres tareas.

## 2026-12-12 · Bloque 103 · Recorrido del trámite paso a paso (bloque 2: pasos 7 a 14)

- Liber (12/12): «Adelante» con los pasos 7 a 14.
- **`app/recorrido.js`:** pasos 7 (Grupos: crea el grupo en una semana sin otros grupos, con la persona marcada), 8
  (Capacitación: asigna a Laura Ejemplo Instructora y confirma), 9 («Mis trámites»), 10 (Instructor: asistencia de los
  días 1 a 4; «Empezar el curso como si fuera ese día»), 11 (pase de lista y código), 12 (Salón de cómputo: el examen),
  13 (resultado y «Simular la entrega de la credencial», P203) y 14 (Público: «Verificar»). Cada paso se da por cumplido
  leyendo los datos; si toma otro camino (otra persona instructora, sin derecho a examen, no llegó, no aprobó) lo dice.
  Lo simulado va en un botón con su nota (`extra`), que sustituye a la nota fija del cotejo. Sin «próximamente».
- **`app/archivos-prueba.js`:** evento «emitida» en `apd.acreditaciones` (sólo de una solicitud aprobada sin
  acreditación): número consecutivo PD/DT-AAAA-NNNN, vigente un año, entregada ese día, en `verificacion_publica`, y la
  solicitud pasa a «acreditada».
- **`app/pruebas.js`:** la tarea dice «de crear la cuenta a verificar su acreditación, en 14 pasos».
- **Pruebas:** `SOLO=recorrido` recorre los 14 pasos en teléfono y escritorio (64 comprobaciones).
- Lo que se nota al probar: «Empezar el curso como si fuera ese día» mueve el primer día a la fecha simulada (miércoles
  14/10), así que el examen cae en domingo; es el mismo comportamiento del menú de pruebas desde octubre.

## 2026-12-12 · Bloque 104 · «Consultar un trámite» dice lo mismo que «Mis trámites» (auditoría 2026-12-12, bloque 2)

- Liber (12/12): corregir los bloques 1 a 4 del plan de la auditoría del 12/12/2026 (informe en los documentos del
  Proyecto, `auditoria-2026-12-12/`). Este es el bloque 2: C1-01 a C1-04, C4-02 (en esta pantalla) y F2-02.
- **`app/tramites.js`:** presta sus tarjetas (`APD_TRAMITES.acreditaciones` y `.solicitudes`) y sólo arma «Mis
  trámites» si la página tiene `[data-acreditaciones]`. La separación «en curso» y «anteriores» queda en una función.
- **`app/ventanilla.js` y `ventanilla.html`:** la ficha muestra las mismas tarjetas que ve la persona, en el mismo orden
  (solicitudes en curso, acreditaciones con su vigencia, cancelación y reposición, solicitudes anteriores), sin sus
  botones ni enlaces. Se quita el texto propio de «Qué decirle», que mandaba a recoger credenciales ya entregadas o
  canceladas, a pagar a quien ya pagó, y no mostraba acreditaciones (persona del registro anterior: «No tiene
  solicitudes»). La búsqueda dice cuántas coinciden aunque muestre 10 («29 personas coinciden; se muestran las primeras
  10…») y cada resultado lleva el folio y el estado de su solicitud más reciente. La búsqueda se guarda en la pestaña
  (`sessionStorage`), no en la dirección (ya no se lee `?buscar=`); la persona abierta va en `?persona=`. La búsqueda al
  teclear avisa si no carga.
- **Pruebas:** `SOLO=consulta` 46 (antes 34): credencial entregada, acreditación del registro anterior, cuenta con más de
  10 coincidencias y recarga. Las nuevas fallan en la 0.78 (5 fallas y la parte detenida) y pasan ahora. `SOLO=directivo`
  45, con la ficha nueva.

## 2026-12-13 · Bloque 105 · Cifras de «Grupos»: días de espera y situación de los grupos (auditoría 2026-12-12, bloque 3)

- Liber (12/12): corregir los bloques 1 a 4 del plan de la auditoría del 12/12/2026 (informe en los documentos del
  Proyecto, `auditoria-2026-12-12/`). Este es el bloque 3: B2-01 y B2-02. B2-03 («Alcanza para» con 26 a 29 personas)
  queda para decisión de Liber.
- **B2-01 · `app/personal.js`, `dias()`:** una fecha sin hora (la fecha de corte, «2026-10-14») se leía como medianoche
  UTC, que en la Ciudad es el día anterior, y la espera salía con un día menos: la prioridad «desde 15 días» (P143) se
  aplicaba desde el día 16 y la pantalla no coincidía con la base (`bandeja_demanda.dias_espera`). Ahora una fecha sin
  hora se toma tal cual; una con hora se pasa a la de la Ciudad, como antes.
- **B2-02 · situación de los grupos según la fecha:** una sola función (`situacionPorFecha`, dentro de `P.grupo`) para
  «Grupos», «Capacitación» y la ficha del grupo. Mientras nadie pase los grupos a «en curso» ni a «concluido» (P124):
  - en curso, después de su último día: «Terminó el 09/10/2026 · falta cerrarlo» (antes seguía «En curso · día 5 de 5»);
  - confirmado, su primer día: «Confirmado · empieza hoy» (antes «Grupos» decía «no inició», «Capacitación»
    «Confirmado» y la ficha «El curso ya empezó»);
  - confirmado, después del primer día: «Confirmado · no inició», y en «Lo que falta», «Iniciarlo o cancelarlo» (antes
    «Otra semana», aunque la fecha de un grupo confirmado no se cambia);
  - la ficha de un confirmado que ya no recibe personas dice hasta cuándo las recibió.
- **Pruebas:** parte nueva `SOLO=cifras` (17): 14, 15 y 16 días exactos en las dos zonas horarias, la alerta del paso 1
  y la fila de la espera, y las tres pantallas con APD-G-2026-006, 003 y 004 (confirmado el 14/10 y el 12/10). Fallan 10
  en la 0.78 y pasan ahora. Se ajusta la comprobación de R4-04 y RI-07: al confirmado vencido ya no le falta «otra
  semana».

## 2026-12-13 · Bloque 106 · Reglas de la base y su espejo en la versión de prueba (auditoría 2026-12-12, bloque 4)

- Liber (12/12): corregir los bloques 1 a 4 del plan de la auditoría del 12/12/2026. Este es el bloque 4: E2-01, E2-03,
  E2-04, E2-05, E1-01, E1-02 y P170 en lo nuevo. D2-02 (hora de entrada) espera su decisión.
- **E2-01 · folio fiscal:** `apd.folio_fiscal_repetido` revisa solicitudes y reposiciones con un candado por folio; lo
  usan el cotejo y la entrega de la credencial repuesta. Antes, la solicitud no revisaba las reposiciones, y con dos
  conexiones pasaba en los dos órdenes.
- **E2-03 · cancelar mientras se renueva:** iniciar la renovación (`apd.comprobar_elegibilidad`) y emitirla bloquean la
  acreditación anterior (`FOR SHARE`). La segunda operación espera a la primera y ve lo que hizo.
- **E1-01:** los parámetros `perfiles_*`, `intentos_maximos` y `minutos_bloqueo` sólo los cambia el perfil de
  administración (`parametro_de_administracion`).
- **E1-02:** el perfil directivo no revisa el acta ni entrega la credencial repuesta (`reposicion_solo_consulta`), como
  ya decía la pantalla.
- **P170 en lo nuevo:** `apd.comprobar_pertenencia` compara la dueña con `apd.solicitante_id`, que el backend declara
  para la persona solicitante; lo piden la reposición y la adscripción de la solicitud (`no_es_de_la_persona`).
  `ficticios.mjs` declara el id al cargar los ficticios.
- **Versión de prueba:** no emite la renovación de una acreditación cancelada (E2-04) y el cotejo rechaza el folio de una
  credencial repuesta, en la pantalla y en la mezcla (E2-05).
- **Pruebas:** `probar-reglas` 432 (antes 419; las 13 nuevas fallan en la 0.78); `probar-concurrencia` 30 escenarios
  (antes 24; 6a, 6b, 7a, 7b y 7c fallan en la 0.78); `SOLO=reglas4` (3) y 2 comprobaciones nuevas en `SOLO=romper2`.
  Regenerar los ficticios no cambia `datos/`.

## 2026-12-12 · Bloque 107 · Corrección de la auditoría del 12/12/2026, bloque 5: recorrido del trámite

- Liber (12/12): corregir los bloques de la auditoría sin detenerse a preguntar; lo que cambia una pantalla va como
  propuesta en el PR, con capturas de antes y después. B8-01 aplica su decisión del 12/12 (el recorrido respeta lunes a
  viernes y la acreditación sale después del examen), que el bloque 4 (PR #27) registra en DECISIONES.md.
- **`app/recorrido.js`:**
  - B5-02 y B5-03: lo guardado sólo vale con un paso entero de 1 a 14 («4» de texto se vuelve 4); lo demás se ignora y
    el menú vuelve a ofrecer «Recorrer el trámite completo».
  - B5-04: se guarda el recorrido antes de cambiar la sesión; si no se pudo guardar, la sesión no se toca.
  - B4-01: la barra sólo se sustituye si cambió lo que dice; si cambia, «Ver los 14 pasos» sigue abierta y el foco
    vuelve al mismo control o a «Siguiente paso».
  - B4-03: una sola región de estado pasa de una barra a otra; «Hecho… Ya puedes seguir al paso N» llega como cambio
    de su texto.
  - B6-01: sin recorrido guardado («Salir» en otra pestaña) la barra se quita y vuelve la línea de ubicación; sus
    botones ya no actúan.
  - C2-01 (propuesta de pantalla, decide Liber): con el paso cumplido y «Siguiente paso» fuera de la vista, abajo sale
    un aviso fijo «Hecho · paso N de 14» con el mismo botón, encima de «Menú de pruebas». Capturas en
    `auditoria-2026-12-12/correccion/bloque5/` del Proyecto.
  - C5-01: el paso 3 cita los botones reales («Sí, está bien», «Validar y dar la cita»).
  - C3-02: el paso 5 ya no repite el botón de la pantalla; la nota lo nombra.
  - C4-03: fuera de la pantalla del paso, la barra lo dice («Esta pantalla no es la del paso N»).
  - B4-02: al cerrar «Ahora eres», el foco va a la barra (a su botón principal) y no a <body>.
  - C5-05: «Persona instructora» en lugar de «Instructor»; «Persona solicitante, en el salón de cómputo» en el examen.
    El nombre del grupo («Dictaminación nueva») queda para la lista de decisiones.
- **`app/archivos-prueba.js`:** B8-01: `inicioSimulado(hoy, días)` da el primer día del curso «iniciado hoy» dentro de
  lunes a viernes (hoy si cabe; con cinco días, el lunes; en fin de semana, el curso de esa semana). La emisión simulada
  nunca queda antes del examen: se fecha el día del examen si éste es posterior a la fecha de la prueba.
- **`app/pruebas.js`:** la ayuda de «Iniciar el curso hoy (simulado)» dice el primer día que queda; la ubicación se pone
  siempre (oculta durante el recorrido) para volver si el recorrido termina en otra pestaña.
- **`app/cuenta.js`:** E3-04: con «Atrás» a «Crea tu cuenta» y la sesión abierta, se limpia lo que devolvió el navegador
  y salir no pide confirmar.
- **Pruebas:** `SOLO=recorrido` suma `recorridoArreglos` en teléfono y escritorio (B5-02 a B5-04, B4-01, B4-03, C2-01,
  B6-01, E3-04, C4-03, C5-01 y la tabla de 14 días × 1, 3 y 5 días de B8-01) y, al final del recorrido completo, que
  ningún día del curso cae en fin de semana y que la acreditación sale después del examen: 108 comprobaciones (con B4-02). Con
  `sitio/` de la 0.78, 8 fallan y las dos partes nuevas se detienen. La parte «persistencia» esperaba «Día 1 de» al
  iniciar el curso; ahora el curso empieza el lunes de la semana simulada y espera «Día 3 de 5». Corrida completa de
  `probar-sitio`: 2,906 comprobaciones, con esa única falla ya ajustada (`SOLO=persistencia` en verde); `probar-revelado`
  70 y `volumen` 138, sin fallas.
- Queda fuera, para la lista de decisiones: el nombre del grupo de dictaminación (C5-05).

## 2026-12-12 · Bloque 108 · Corrección de la auditoría del 12/12/2026, bloque 6: Grupos y «Acreditaciones»

- Liber (12/12): corregir sin detenerse; lo que cambia una pantalla va como propuesta en el PR, con antes y después.
- **C4-01 · `app/archivos-prueba.js`:** la prueba aplica las fechas de un grupo como `apd.comprobar_fechas_grupo` al
  proponer y al confirmar: ningún día en sábado o domingo y como máximo `grupos_simultaneos_maximo` grupos activos con
  clase el mismo día. El evento «iniciar» (sólo de la prueba) no se revisa.
- **C4-01 · `app/grupos.js`:** «Crear el grupo» vuelve a revisar la semana con lo guardado más reciente («Esa semana ya
  no se puede: …»), y un grupo nuevo en el que no quedó nadie (otra pestaña les dio grupo) no se crea y se dice por qué.
- **C3-01 (propuesta de pantalla, decide Liber) · `acreditaciones.html` y `app/acreditaciones.js`:** el padrón va de 25
  en 25 con el módulo `paginacion` del estándar, como «Solicitudes por revisar». Con los 58 ficticios pasa de 21.6 a 10.8
  pantallas en teléfono y de 5.3 a 3.1 en escritorio; la otra opción de la auditoría (la lista sólo al buscar, con
  filtro por situación) va a la lista de decisiones. Capturas en `auditoria-2026-12-12/correccion/bloque6/` del Proyecto.
- **C4-02 · `app/acreditaciones.js`:** la búsqueda y la página se guardan en la pestaña (no en la dirección: puede llevar
  una CURP) y vuelven al recargar, con «Atrás» y con «← Acreditaciones» desde la ficha; desde otra pantalla empieza sin
  búsqueda.
- **B5-01 · `app/acreditaciones.js`:** sin datos (servidor caído o vacío), un solo mensaje «No se pudieron cargar las
  reposiciones ni las acreditaciones», sin tablas ni «No hay reposiciones por atender».
- **Pruebas:** parte nueva `SOLO=bloque6` en teléfono y escritorio: 22 comprobaciones; con `sitio/` de la 0.78, 6 fallan
  y las dos partes se detienen. La parte «persistencia» confirmaba un curso de 5 días en jueves, que la prueba ya no
  acepta: ahora lo confirma en lunes. La parte «romper 2» (F3 A1) esperaba que la segunda pestaña creara su grupo aunque
  sus personas ya estuvieran en el de la primera, que es justo el grupo vacío de C4-01: ahora espera que no lo cree y
  diga por qué. Corrida completa de `probar-sitio`: 2,885 comprobaciones con esa única falla, ya ajustada
  (`SOLO=romper2` 39 de 39); `volumen` sin fallas. `probar-revelado` marcó «Anterior» deshabilitado en la primera
  página: es del módulo `paginacion` del estándar (no se parcha en la copia), así que entra a sus excepciones con su
  motivo y se anota para el equipo del estándar (regla de la casa: ocultar en lugar de deshabilitar).

## 2026-12-13 · Bloque 109 · Corrección de la auditoría del 12/12/2026, bloque 7: documentos y pruebas

- Liber (12/12): corregir sin detenerse; lo que pide una decisión suya se deja fuera y se anota para la lista final.
- **Documentos (D1-01 a D1-10):**
  - `db/esquema.json`: `cancelada_por` dice «instructor o directivo»; `npm run esquema` regenera `02-apd-tablas.sql` y
    `MODELO-DE-DATOS.md`.
  - `docs/pendientes.json`: P124 aclara que sólo la prueba simula «en curso»; P27 son siete perfiles (con directivo);
    P150 pasa a resueltos (decisión del 26/10); `aplicado_hasta` al 27/10. PENDIENTES y tablero regenerados.
  - ETAPA-1 y ETAPA-2: la acreditación que no se puede pedir «no se muestra» (decisión del 11/12); la lectura automática
    de P217 en «Documentos», «Revisar» y el cotejo; «4. Lo que falta» apunta a PENDIENTES y al tablero, con la lista
    correcta de los 27 pendientes del estándar. El panel de escritorio de «Grupos» se llama «Grupo en preparación».
  - `LEEME.md`: el estándar se baja con `--branch formularios-v1.5.1`; lista `probar-lector` y `probar-revelado` y lo
    que corre GitHub; «80 personas». `.github/workflows/pruebas.yml` corre también `probar-revelado`.
  - Comentarios de `apd.js` y `personal.js`: los días inhábiles son sábado y domingo (sin festivos).
  - `docs/APRENDIZAJES.md` (nuevo, D1-10): siete aprendizajes **propuestos**, que esperan el sí de Liber uno por uno.
  - D1-09 ya quedó en el bloque 5 (PR #28). C1-05 (doble punto en el rechazo de la ventanilla) desaparece con el bloque 2
    (PR #25), que rehízo ese texto.
- **Pruebas que no revisaban (A1-02, A1-03, E2-06):**
  - `probar-reglas.mjs`: 11 casos nuevos, uno por restricción de `apd.reposicion` y `apd.acreditacion` que no tenía
    prueba, sin disparadores (`session_replication_role = replica`), para que la restricción sea la última defensa. Se
    comprobó a mano que cada uno cae en su restricción y no en otra.
  - `probar-sitio.mjs`: en 13 lugares se juntaban los errores de la consola y no se revisaban; ahora cada uno lo comprueba
    («sin errores en la consola»). ESLint `no-useless-assignment` queda en 0.
  - `probar-concurrencia.sh`: la base de cada escenario se llama `<plantilla>_concurrencia`; dos corridas sobre plantillas
    distintas ya no se pisan.
- **Pantallas y versión de prueba:**
  - **F2-01:** reposición, acreditación, asistencia y aplicar el examen repetían en pantalla el texto libre de la dirección.
    `APD.pareceClave` deja pasar sólo un folio o número con su forma (PD-2026-0001, DT-2025-K109, APD-G-2026-001); si no,
    «El enlace no trae un número de acreditación (o folio de grupo) válido».
  - **B1-01:** la barra de pasos reserva lo que mide de verdad el botón «Menú de pruebas» (`--reserva-menu-pruebas`, desde
    `pruebas.js`) desde 600 px; una barra de diez pasos se desplaza dentro de la barra, como en teléfono.
  - **B8-02:** el acuse de «Crea tu cuenta» lleva la hora del día simulado (`APD_ARCHIVOS_PRUEBA.alCorte`).
  - **E3-02:** con el reloj del equipo atrasado, la revisión se registra un milisegundo después del envío que revisa (antes
    no se aplicaba y el aviso culpaba a «otra revisión al mismo tiempo»).
  - **E3-03:** el lector sólo toma una fecha que existe (sin mes 13 ni 31 de febrero).
  - **C5:** el lector escribe las fechas en las dos formas decididas (larga para la persona, dd/mm/aaaa para el personal);
    «Te proponemos lo que respondiste en tu solicitud …»; la franja dice «Pantalla: Acreditaciones» y «Una acreditación».
- **Fuera de este bloque (decide Liber):** horas «09:00» frente a «9:00» (C5-04), el nombre del grupo de dictaminación
  (C5-05), D2-02 (hora de entrada) y B2-03 (26 a 29 personas).
- **Pruebas:** parte nueva `SOLO=bloque7` (13 comprobaciones; con `sitio/` de la 0.78 fallan 7: F2-01 en las cuatro
  pantallas, E3-02 y B1-01 en las dos vistas); `probar-lector` con dos casos nuevos (mes 13 y formas de fecha), que fallan
  sin el cambio.
- **Corrida del 13/12:** `probar-sitio` 2,892 comprobaciones sin fallas; `probar-base` 430 casos y 24 escenarios de
  concurrencia; `probar-revelado` 70; `volumen` 138; `probar-lector` 58 (con las pantallas); `verificar-esquema` y
  `generar-pendientes --verificar` al día. Estas cifras son de esta rama sola: al unir los bloques 2 a 6 cambian, y quien
  una vuelve a correr todo y `npm run pendientes`.

## 2026-12-13 · Bloque 110 · Peso y mapa: `defer` en los scripts y «Ver el mapa» (auditoría del 12/12, D4-01 y B7-01)

- Liber (12/12 y 13/12): `defer` ya en la versión de prueba (la política como cabecera, en el SIA) y el mapa de Google sólo
  al pulsar «Ver el mapa»; en un bloque corto antes del estándar 1.8.0. Sus respuestas del 13/12, en DECISIONES.
- **D4-01 · `herramientas/construir-sitio.mjs`:** pone `defer` a cada `<script src>` de las 26 páginas (idempotente). Con
  la política en una etiqueta meta, Chromium pedía los scripts uno tras otro; con 300 ms de retraso por script, entre el
  primero y el último pasaban 2.8 s en «Inicio» y 6.8 s en la solicitud; ahora, 3 y 4 ms (todos a la vez).
- **B7-01 · `app/tramites.js`:** «Dónde es» ya no trae el marco de Google: trae «Ver el mapa» y la línea «si lo abres,
  Google recibe los datos de tu conexión». Al pulsarlo se pide el marco (sin referente) y el foco pasa a él. «Abrir en
  Google Maps» sigue igual.
- **Pruebas:** parte nueva `SOLO=carga` (las 26 páginas con `defer` y los scripts pedidos en paralelo en «Inicio» y la
  solicitud; con la 0.78, las dos de tiempo fallan). `SOLO=mapa` comprueba que antes de «Ver el mapa» no hay marco ni
  petición a Google y que el foco pasa al mapa; `SOLO=csp` abre el mapa con el botón. Mapa 67, CSP 33, carga 5, sin fallas.

## 2026-12-13 · Bloque 111 · Respuestas de Liber del 13/12 a la lista de la auditoría (preguntas 5, 8, 9 y 10)

- **Pregunta 5 · Retirar «En espera» y «Programar un curso» sueltos:** `sitio/espera.html`, `sitio/programar.html`,
  `app/espera.js` y `app/programar.js` salen del sitio (siguen en el historial). Sus usos pasan a «Grupos» (paso 2 y 3);
  se limpiaron las referencias en `pruebas.js`, `personal.js`, `grupos.js`, `grupos.html`, `archivos-prueba.js`,
  `auditar-sitio.mjs`, `probar-sitio`, `probar-volumen` y ETAPA-2.
- **Pregunta 8 · Nombre del grupo de dictaminación:** «Dictaminador técnico · nueva», igual que el curso (`APD.cursoCorto`).
- **Pregunta 9 · Horas sin cero:** todo lo que se lee dice «9:00» (`APD.sinCero` en `horaPedida`, `hora` y `hhmm`; las
  opciones de hora de revisar y cotejo). Lo que se guarda sigue en HH:MM.
- **Pregunta 10 · ESLint:** `eslint.config.mjs` con 12 reglas que sólo señalan errores reales, `npm run lint` y un paso en
  GitHub después de `npm ci`. Lo que encontró: seis asignaciones sin uso en `archivos-prueba.js`, un `catch` vacío con
  variable en `examen-servidor.js` y una variable sin declarar en `auditar-sitio.mjs`.
- **Pruebas:** `probar-sitio` 3,001 y `volumen` 136 sin fallas, `probar-revelado` 70 (las expectativas pasan a «9:00» y a 24 páginas; lo guardado sigue en «09:00», también al confirmar un grupo en su ficha); `npm run lint` sin errores;
  `verificar-esquema`, `probar-esquemas`, `probar-lector` y `generar-pendientes --verificar` al día.

## 2026-12-13 · Bloque 113 · Configuración, bloque 1: el grupo guarda las reglas de su curso

- Liber (13/12) pidió que el personal pueda ajustar desde la plataforma las reglas del día a día. El inventario
  (`planes/PLAN-CONFIGURACION-PARAMETROS.md`, en los documentos del Proyecto) encontró que la duración del curso, la
  asistencia mínima y la calificación mínima se leían en vivo de `apd.curso`: cambiarlas con un grupo en marcha le movía
  el día del examen, quién tenía derecho a presentarlo y quién aprobaba, contra los arts. 8 y 37 de los lineamientos.
  Liber decidió los tres niveles de la configuración y empezar por esto al unirse los PR #25 a #31.
- **Base:** `apd.grupo` tiene `dias_duracion`, `dias_minimos_asistencia` y `calificacion_minima` (con sus restricciones),
  que `apd.grupo_alta` copia del curso al crearlo, antes de comprobar las fechas, igual que los cupos; no cambian después
  (`campo_inmutable` y sin permiso de UPDATE para `apd_api`). Leen las del grupo: las fechas y los grupos simultáneos
  (`apd.comprobar_fechas_grupo`), la asistencia, la captura del examen, su resultado, la conclusión del grupo y el resultado
  de la solicitud. `apd.curso_cambio` lo explica en un comentario. `db/esquema.json` → `npm run esquema`.
- **Pantallas:** `APD.cursoDelGrupo(datos, g)` da el curso con los cupos y las reglas que guardó el grupo; lo usan la ficha
  y la asistencia del grupo, aplicar el examen, «Mis trámites», «Grupos» al completar uno existente, la regla de inicio de
  un grupo existente (`razonNoInicio`), `APD.ultimoDia`, el recorrido, el menú de pruebas y la versión de prueba
  (`archivos-prueba.js`, que también copia las reglas al crear un grupo). Un grupo nuevo sigue tomando las del curso hoy.
- **Pruebas:** `probar-reglas` con tres casos nuevos (un grupo nuevo copia; las reglas de un grupo creado no cambian;
  cambiar el curso con un grupo en marcha no le cambia examen, asistencia ni calificación), que fallan con la base
  anterior; el de los días hábiles lee la duración del grupo. `probar-sitio` con la parte `SOLO=configuracion` (9
  comprobaciones, teléfono y escritorio, con el curso cambiado a 3 días en los datos): falla sin el cambio.
- **Ficticios:** regenerados; sólo agregan los tres campos a cada grupo.

## 2026-12-13 · Bloque 119 · Pantallas encimadas: aviso de modo de prueba y tabla del cotejo

- Liber (13/12) mandó dos capturas de la 0.78 en escritorio, perfil de revisión y cotejo.
- **Menú del personal encima del aviso «Modo de prueba» (`app/pruebas.js`):** el aviso se ponía al principio de `<main>`,
  antes de la sesión del personal. En computadora la sesión sube a la banda de la cabecera con un margen negativo
  (`.pagina > .personal-sesion`), así que subía sobre el aviso y no sobre la cabecera. Ahora el aviso va después de la
  sesión cuando la hay; en las demás pantallas sigue al principio de `<main>`. En teléfono el aviso queda debajo del
  nombre y las secciones.
- **Columna «Documento» de la cita de cotejo letra por letra (`app/apd.css`):** la fila era `minmax(0, 1fr) auto auto`.
  Las columnas `auto` crecen hasta el ancho de su contenido en un renglón antes de repartir el `1fr`; en una cita en
  pausa la nota «"Sí, es igual" aparece cuando…» de la columna de opciones medía casi todo el renglón y la columna del
  documento se quedaba en 0 px (con el visor abierto, siempre). Ahora esa columna no baja de 192 px (o del 40 % de la
  fila) y la nota se parte en renglones. La etiqueta «Todavía no carga el nuevo» se parte como pide el P126 del estándar.
- **Verificación:** capturas de antes y después en teléfono (390), escritorio (1280) y escritorio ancho (1920), con y sin
  visor; con el visor a 1280 px la columna pasó de 0 px a 187 px. `npm run probar-sitio` completo: 2,608 comprobaciones correctas (sin axe en este entorno).
- **Por qué no lo vio la auditoría del 12/12 y prueba nueva (`SOLO=encimados`, 62 comprobaciones):** ninguna prueba
  encendía «Sin preguntas obligatorias», y un texto letra por letra no desborda ni se encima. La prueba nueva abre nueve
  pantallas del personal con el modo encendido a 390, 1280 y 1920 px; revisa que la sesión no tape el aviso y que ningún
  texto de 8 letras o más ocupe un renglón por cada dos letras; en la cita en pausa abre el visor y mide la columna
  «Documento». Con el código anterior fallan 20 (las nueve pantallas en computadora y la columna en 0 px); con el arreglo
  pasan todas.

## 2026-12-13 · Bloque 114 · Facturación, bloque 1: constancia de situación fiscal opcional; factura siempre

- Liber (11/12, tras su entrevista con facturación): la constancia de situación fiscal no es obligatoria; sin ella, la
  factura sale a público en general (RFC genérico XAXX010101000). La factura se emite siempre. El 13/12 pidió empezar el
  plan de facturación (PLAN-FACTURACION.md, en el Proyecto): éste es su bloque 1. Modifica la decisión del 14/10/2026.
- **Base:** `requisito.condicion` (sólo `factura_con_datos`) y `solicitud.factura_con_datos`; `comprobar_envio` pide la
  respuesta (`sin_respuesta_factura`) y exige la constancia sólo con factura a su nombre; con público en general el RFC de
  la factura sólo puede ser el genérico (`solicitud_factura_generica_ck`); la respuesta se cambia sólo en borrador o con
  observaciones. Permisos, catálogo (la constancia queda condicionada) y ficticios (tres solicitudes a público en general).
  `probar-reglas`: 6 casos nuevos.
- **Pantallas:** la solicitud pregunta «¿Quieres tu factura con tus datos fiscales?» antes de los documentos; la constancia
  nace oculta y aparece sólo con «Sí, a mi nombre» (`construir-sitio.mjs` pone el `data-si`). El cotejo prellena el RFC
  genérico y «PUBLICO EN GENERAL», lo explica, y no deja terminar con otro RFC. La versión de prueba guarda y copia la
  respuesta en el reenvío; el menú de pruebas contesta «Sí».
- **Pruebas:** `probar-esquemas` (4 casos nuevos), `probar-sitio` (la pregunta, la constancia oculta y visible).
- Pendientes: P196 anotado; P219 nuevo con los bloques 2 a 6 de facturación (P218 es de la PR #24). Lineamientos a la
  0.12 fuera del repositorio (requisitos, factura, alcance del pago, anexos).

## 2026-12-13 · Bloque 115 · Configuración, bloque 2: parámetros nuevos y calendario de días inhábiles

- Liber dijo «Si» al bloque 2 del plan de configuración y, en tarjeta, «Sí, calendario vacío» (matiza la decisión del
  26/10/2026 de no cargar festivos; P150 lo registra).
- **Base:** ocho parámetros nuevos en `04-apd-catalogos.sql`: `curso_lugar`, `examen_lugar`, `examen_hora` (vacía),
  `informes_telefono` e `informes_correo` («[pendiente P132]»), `meses_tope_inicio_grupo` (12) y
  `dias_tolerancia_continuidad` (30) y `tope_pausa_min` (30, P214; el examen de prueba sigue con el mismo valor fijo). Tabla `apd.dia_inhabil` (fecha, motivo, fundamento, activo; sólo de lunes a viernes),
  vacía; `apd_api` inserta y cambia motivo, fundamento y activo, no borra. La regla `apd.dia_inhabil_cambio` la deja sólo a
  administración, no cambia la fecha y escribe la bitácora. `apd.es_habil` excluye los días activos, así que los plazos en
  días hábiles, la cita de cotejo y la semana del curso los respetan. `apd.comprobar_inicio_grupo` lee el tope de meses;
  `apd.poda_continua_desde` corta la continuidad con más de 30 días naturales (art. 18; antes, la ventana de 12 meses).
- **Pantallas:** `APD.cargar` llena en cualquier pantalla `[data-param]`, `[data-param-texto]`, `[data-informes-contacto]` y
  `[data-sin-informes]`; `APD.lugarCurso`, `lugarExamen`, `horaExamen`, `informes` y `esHabil` (con el calendario) los
  usan la ficha del grupo, «Grupos», «Mis grupos de hoy», aplicar el examen, «Mis trámites» y los mensajes de la cuenta. El
  letrero de ayuda (`herramientas/plantillas/ayuda.html`) y «Mis datos» dan el teléfono y el correo en cuanto dejan de estar
  pendientes. El calendario de «Grupos» marca el día inhábil con su motivo y el tope con los meses del parámetro. Inicio
  explica la continuidad de poda con los días del parámetro. `inicio.js` ya no llena los parámetros por su cuenta.
- **Pruebas:** `probar-reglas` con dos casos del art. 18 (30 días no corta; 31 sí) en lugar del de la ventana, y siete del
  calendario y del tope. `probar-sitio` con la parte `SOLO=configuracion2` (19 comprobaciones, teléfono y escritorio, con
  los parámetros cambiados en los datos); la prueba de P150 usa el calendario y las del texto de «Grupos», el lugar
  completo del examen.
- **Ficticios:** regenerados; agregan los ocho parámetros y `dia_inhabil: []`.

## 2026-12-13 · Bloque 116 · Configuración, bloque 3: la pantalla «Configuración»

- Liber se fue a dormir y pidió seguir con los bloques del plan, cada uno en su PR, sin unir ni publicar.
- **Base:** `apd.parametro` gana `nombre`, `nivel` (A, B, C), `tema` (apartado de la pantalla), `tipo` (entero, hora,
  hora_opcional, texto, lista) y `actualizado_por`; `04-apd-catalogos.sql` clasifica los 37 parámetros. `apd_api` sigue
  cambiando sólo `valor`. `apd.parametro_cambio`: nivel C rechazado desde la plataforma (`parametro_no_editable`);
  A y B con perfil (`parametro_sin_permiso`), motivo (`parametro_sin_motivo`) y, en el B, fundamento
  (`parametro_sin_fundamento`); forma (`parametro_forma`) y horas en pareja (`parametro_horas`). La bitácora guarda
  «antes → después · Motivo · Fundamento». Sustituye la regla `parametro_de_administracion` (E1-01).
- **Pantalla:** `configuracion.html` y `app/configuracion.js`: los ocho apartados; cada valor con su valor vigente, para qué
  sirve, su último cambio y «Cambiar» si el perfil puede; un formulario (FormKit) para el valor nuevo, el motivo y, en el
  nivel B, el fundamento (revelado progresivo); el calendario de días inhábiles (agregar, desactivar y volver a marcar,
  sólo administración). Dos valores por renglón desde 1024 px. En el menú del personal para administración, capacitación
  (lo suyo) y el directivo (consulta). En el menú de pruebas, «Administración del sistema».
- **Versión de prueba:** `archivos-prueba.js` guarda los cambios en `apd.personal.configuracion` y `conConfiguracion` los
  aplica con las reglas de la base (`APD.puedeCambiar`, `APD.problemaDeValor`) antes de la mezcla, con su historial.
  `APD.cargar` aplica el calendario y llena los textos con la configuración ya aplicada.
- **Pruebas:** `probar-reglas` 465 (once casos nuevos de la configuración; los de E1-01 esperan ahora
  `parametro_no_editable`; los que cambiaban un plazo lo hacen como administración con motivo y fundamento).
  `probar-esquemas` con los formularios `config-parametro` y `config-inhabil` (seis casos). `probar-sitio` con la parte
  `SOLO=configuracion3` (19 comprobaciones, con axe). La página entra a las listas de revelado, auditoría y escritorio.
- **Fuera de este bloque:** los cupos de cada curso y las cuotas (ya editables en la base, sin pantalla), las preguntas
  y minutos del examen como parámetros (viven en el banco ficticio) y los ajustes de un caso (bloque 4).

## 2026-12-13 · Bloque 117 · Configuración, bloque 4: ajustes de un caso en la ficha del grupo

- Sigue la petición de Liber de seguir con los bloques del plan, cada uno en su PR, sin unir ni publicar.
- **Base:** parámetro `cupo_ajuste_maximo` (4, nivel A, grupos) y columna `apd.grupo.examen_hora` (vacía: la general).
  `apd.grupo_cambio` deja cambiar `cupo_maximo` (sale de la tupla inmutable; `cupo_minimo` sigue fijo) sólo en
  integración (`cupo_fuera_de_integracion`), con motivo (`ajuste_sin_motivo`), por quien asigna instructor
  (`ajuste_sin_permiso`) y entre el mínimo o las inscritas y el máximo del curso + 4 (`cupo_fuera_de_rango`); y
  `examen_hora` hasta concluir (`grupo_cerrado`), con motivo, dentro del horario del curso
  (`hora_examen_fuera_de_horario`). Bitácora `cambio_cupo` y `cambio_hora_examen` con el motivo. `apd_api` gana
  UPDATE de esas dos columnas. `apd.grupo_alta` deja `examen_hora` vacía.
- **Pantalla:** en `grupo.html`, para capacitación y administración, «Ajustar el cupo» (en integración) y «Cambiar la
  hora del examen» (hasta concluir), antes de «Cancelar el grupo»; cada uno abre un diálogo del estándar con una lista
  de lo que la base acepta y el motivo. La ficha dice «a las 11:30 (hora de este grupo)» y «Mis trámites» usa la hora
  del grupo (`APD.horaExamen(datos, g)`). El prototipo aplica los eventos `cupo` y `hora_examen` con las mismas reglas.
- **Pruebas:** `probar-reglas` 483 (17 casos nuevos), concurrencia 30; `probar-sitio` con la parte `SOLO=configuracion4`
  (con axe); la de la pantalla «Configuración» cuenta ahora 32 valores que cambia la administración.
- **Fuera:** la prórroga del plazo de corrección (la base aún no cierra solas las solicitudes vencidas: sin regla que
  prorrogar) y los cupos y cuotas de cada curso en pantalla. Quedan para decidir con Liber.

## 2026-12-13 · Bloque 112 · Sin bandera de dato de prueba: guion de vaciado (auditoría del 12/12, D1-06)

- Liber (13/12, respuesta 2): quitar `es_ficticio`, que la guía vigente del SIA prohíbe, y pasar a un guion de vaciado
  antes de la etapa 3.
- **Base:** sale `es_ficticio` de `organizacion`, `carrera`, `solicitante`, `acreditacion`, `reposicion`, `solicitud` y
  `grupo` (en `db/esquema.json`, regenerados `02-apd-tablas.sql` y MODELO); las reglas que lo cuidaban ya no lo
  nombran (`03-apd-reglas.sql`: alta de carrera, inmutables de cuenta, acreditación, reposición, solicitud y grupo, y la
  vista `bandeja_demanda`). Tabla nueva `apd.vaciado` para la constancia, sin permisos para `apd_api`.
- **`db/apd/vaciar-tras-prueba.sql`** (de la plantilla de la guía): se corre una vez como quien administra, con
  `-v confirmar=VACIAR-APD`; sin ella no toca nada. En una transacción: vacía la operación y los contadores de folios,
  borra sólo las instituciones sin clave y las carreras sin clasificar, y de la bitácora sólo lo que hablaba de lo
  borrado (con su disparador apagado sólo dentro de la transacción); deja la constancia. Sin sello de datos, porque hoy
  ningún cliente guarda operaciones para mandarlas después (P218 quedó para después); si eso cambia, se agrega.
- **Ficticios y pruebas:** `ficticios.mjs`, `escenario-volumen.mjs`, `archivos-prueba.js` y `probar-reglas` sin la
  columna; el caso «la administración no cambia la marca» pasa a «no cambia la fecha de alta», y uno nuevo comprueba
  que no queda ninguna columna `es_ficticio`. Prueba nueva `herramientas/probar-vaciado.sh` (paso 8 de 9 de
  `probar-base`, sobre una copia), 12 comprobaciones: sin confirmación o con otra palabra no toca nada, `apd_api` no lo
  puede correr, borra y conserva lo debido, el disparador queda encendido, la constancia dice qué borró, `apd_api` no la
  lee y después el primer folio es el 1. `datos/ficticios.json` regenerado (sólo sale la columna). Corrida (sobre la 0.79): base 447
  casos y 30 escenarios, vaciado 12, `probar-sitio` 2,988 y `volumen` 138 sin fallas.
- **Documentos:** LEEME («Datos ficticios»), la copia de la guía del SIA y los permisos. El aviso de datos ficticios de
  los catálogos del formulario (`sitio/datos/catalogos.js`, convención del estándar) no es la columna y se queda.

## 2026-12-13 · Bloque 121 · Corrección de la auditoría del 12/12/2026, bloque 8: Estándar de formularios 1.8.0

- Liber (13/12, respuesta 1 de la lista) aprobó subir al estándar 1.8.0 en un bloque propio, después de unir los PR #25 a
  #31 y del bloque corto de peso y mapa. No se publica: la publicación la decide Liber.
- **Copia del estándar:** `sitio/formkit/` construido con la 1.8.0 (commit `0deb341` de `estandares-sia`, sin etiqueta).
  GitHub (`.github/workflows/pruebas.yml`) y el LEEME usan ese mismo commit.
- **Lo que cambió en el estándar y tocó al proyecto:**
  - el módulo de pasos ya deja cada paso en el historial (C4-05): `solicitud.js` y `grupos.js` quitan su propia maquinaria
    de historial y sólo abren un paso al cargar sin agregar entrada (`irAlCargar`; en «Grupos», `recuerda()` sólo
    reemplaza la entrada y conserva el estado del estándar);
  - el borrador se suscribe con `ctx.alBorrador({ restaura, escribe… })`: la solicitud pasó ahí lo que hacía al recuperar;
  - la revisión va en un bloque por paso con un solo «Editar»: `revisionConNombres` busca cada documento por su etiqueta;
  - el acuse se guarda 24 horas en el navegador: «Crea tu cuenta» lo borra al abrir, para que una cuenta nueva no muestre
    el acuse de la anterior (se conserva lo de E3-04 y C4-03).
- **Rodeos:** se quita el de P171 (el visor ya le pone rol a la caja de hojas). Se queda el de la fecha pegada (P152): la
  1.8.0 acomoda «2026-10-20», pero no « 2026 - 10 - 21 ». Dos fallas nuevas de la 1.8.0, registradas para el equipo del
  estándar: P220 («Worker was terminated» del visor al cambiar de documento rápido; no se puede atender desde el
  proyecto y sólo las pruebas dejan fuera ese mensaje exacto, en `sin-google.mjs`) y P221 (al recargar con borrador, un
  «Atrás» repetía el paso; rodeo `rodeaHistorialDelBorrador` en `solicitud.js`).
- **Envío del acta de reposición:** la 1.8.0 (B5-05) entrega a `alEnviar` un `{}` cuando la respuesta no es un objeto;
  la revisión del acta devolvía la decisión como texto y la página volvía a `acreditacion.html?hecho=[object Object]` sin
  terminar. Ahora devuelve `{ decision }` (`acreditacion.js`). Los demás formularios ya respondían con objetos.
- **«Atrás» del navegador en los pasos:** con la 1.8.0 regresa un paso en «Revisar», el cotejo y «Crea tu cuenta» en lugar
  de salir de la página; las pruebas que esperaban el aviso de salir revisan ahora que regresa sin perder nada.
- **Pruebas:** `probar-sitio` ajustada a la revisión por bloques (documentos por el título de su bloque, un «Editar» por
  bloque centrado con su título), a la copia 1.8.0 y al borrador que anota `archivosSinGuardar` (B6-02 revisa que no
  vaya la fotografía, no la palabra), y las medidas de «Grupos» en teléfono a las de la 1.8.0 (crecen de 0.03 a 0.06
  pantallas con el mismo marcado). Pendientes: P171 a resueltos, P152 actualizado, P220 y P221 nuevos.

## 2026-12-13 · Bloque 118 · Facturación, bloque 2: la factura es un registro propio y se lee de su XML

- Plan de facturación (PLAN-FACTURACION.md, en el Proyecto), bloque 2. Liber decidió el 13/12 D5 (facturación sube PDF y
  XML después, desde su bandeja), D6 (no se migra la carpeta local) y D8 (con saldo de gobierno no se emite la
  acreditación hasta liquidar). Liber pidió seguir trabajando sin unir ni publicar. El número de bloque salta: 114 es el bloque 1
  de facturación y 115 a 117 los tomaron las ramas de configuración.
- **Base:** tabla `factura` (XML del CFDI 4.0, folio fiscal único, emisor, receptor, total, fecha, método y forma de pago);
  un disparador relee el XML en el servidor (xpath con los espacios de nombres del SAT) y rechaza lo que no es comprobante
  de ingreso timbrado (`factura_xml_invalido`, `factura_no_ingreso`, `factura_sin_timbre`), DOCTYPE incluido; la factura
  no se cambia ni se borra (`factura_inmutable`). `solicitud.factura_id` sustituye a `factura_rfc`,
  `factura_razon_social` y `factura_folio_fiscal`. `comprobar_factura`: genérico sin datos (`factura_generica`), una
  persona por factura a público en general (`factura_publico_una`), varias sólo si todas son de gobierno y de la misma
  institución (`factura_compartida`), PPD sólo gobierno (`factura_ppd`), PUE que cubre la cuota de todas
  (`factura_insuficiente`). Concluir el cotejo pide la factura ligada. `probar-reglas` 465/465, concurrencia 30/30.
- **Pantallas:** el cotejo pide el PDF y el XML de la factura; lo leído (`lector-cfdi.js`) se muestra en una línea de
  datos con las mismas reglas que la base (`APD.reglaFactura`), avisa si el RFC no es el de la constancia y bloquea lo
  que la base rechazaría. Sin captura manual de RFC, nombre ni folio. La lectura vigila la lista de archivos de FormKit,
  como el lector de documentos (el control se vacía al tomar el archivo). Versión de prueba, recorrido del trámite y
  ficticios con CFDI ficticios (emisor RFC de pruebas del SAT, «DATO FICTICIO SIN VALIDEZ FISCAL»).
- **Pruebas:** `probar-esquemas` (cotejo con PDF y XML; la captura del RFC se rechaza), `probar-sitio` (las que capturaban
  la factura la cargan como XML; P129 con Ñ en la lectura), `probar-lector` 58 (la constancia opcional y el aviso del
  RFC distinto). Se quitó `.fila-escritorio`, que sólo usaban los campos que se fueron.
- Pendiente P219: quedan la factura de la credencial repuesta con XML, comprobar que el emisor es la Secretaría y los
  bloques 3 a 6. Sin cambio en los lineamientos (detalle operativo).
- **Respuestas de Liber a las fichas (13/12):** el RFC emisor se compara con el parámetro nuevo `factura_rfc_emisor`
  (`factura_emisor`; vacío no se revisa, hasta que Finanzas confirme el RFC), también en el espejo `APD.reglaFactura`;
  la credencial repuesta lleva XML en el bloque 3; el RFC distinto de la constancia sólo avisa. `probar-reglas` 470/470.

## 2026-12-13 · Bloque 122 · Integración: se unen #29, #34, #35, #36, #37, #38, #40 y #41

- Liber (13/12, «puedes unir lo que falta» y «publica también»). Se unieron en este orden: #29, #34, #35 a #40 (bloques 2 a
  4 de configuración), #37, #41 y #36. El #39 (mundo de prueba al 9/12) queda para después: mueve todas las fechas 8
  semanas y debe volver a aplicarse sobre las pruebas nuevas de configuración y facturación.
- Numeración de la bitácora: los bloques que chocaban se renumeraron. Pantallas encimadas, de 110 a 119; mundo de prueba,
  de 114 a 120 (cuando se una); estándar 1.8.0, de 116 a 121.
- Ajustes de la unión:
  - `factura_rfc_emisor` (facturación) queda en el nivel A de la configuración, apartado del cotejo, con una forma nueva,
    `rfc_opcional` (vacío, no se revisa el emisor; si no, un RFC válido), en la base, la versión de prueba y la pantalla;
  - la tabla `apd.factura` nace sin `es_ficticio` (D1-06);
  - las pruebas del RFC emisor cambian el parámetro como la administración, con motivo;
  - la pantalla «Configuración» responde a `alEnviar` con un objeto (la 1.8.0 convierte un texto en `{}`, B5-05), igual que
    el acta de reposición del bloque 121;
  - las medidas de «Grupos · 2» (5.75 pantallas) y los 33 valores que cambia la administración.
- Pruebas: base 508/508 y 30/30, vaciado bien, sitio completo (3,119 más las partes corregidas), examen 180, volumen 136,
  revelado 71, lector, esquemas y lint en verde.

## 2026-12-13 · Bloque 123 · Configuración, bloque 5: cupos de cada curso y preguntas y minutos del examen

- Liber eligió en tarjeta «Sí, en un bloque 5» y confirmó «Sí, nivel C cerrado»; dejó pendiente la prórroga de la corrección (P222).
- **Base:** `apd.curso_cambio` pide, para cambiar `cupo_minimo` o `cupo_maximo`, perfil de administración
  (`cupo_curso_sin_permiso`), motivo (`cupo_curso_sin_motivo`) y fundamento (`cupo_curso_sin_fundamento`); la bitácora
  `cambio_curso` los guarda. Cuatro parámetros del nivel B en el apartado del examen: preguntas y minutos de poda y de
  dictaminador (10 y 60, de prueba); `apd.parametro_cambio` exige al menos 1 pregunta y de 10 a 240 minutos.
- **Pantalla:** «Configuración» suma «Cupos de cada curso» (los cuatro cursos con su cupo e historial; «Cambiar» sólo para
  administración, con mínimo, máximo, motivo y fundamento) y el apartado «Examen» muestra preguntas y minutos.
  `APD.examenDe(datos, tipo)` los lee; el pase de lista genera el código con ellos (`examen-grupo.js`,
  `examen-servidor.js`) y «Aplicar el examen» los muestra. En la prueba no pasan de las 10 preguntas del banco ficticio.
- **Pruebas:** `probar-reglas` 519 (casos de cupos y examen); concurrencia 30 (el escenario de cupo cambia el curso como
  administración); `probar-esquemas` con `config-cupo-curso`; `probar-sitio` con `SOLO=configuracion5`; la administración
  cambia 37 valores.
- **Quien firma la credencial:** `credencial_firmante_nombre` y `credencial_firmante_cargo` (nivel B, «[pendiente]»);
  `APD.firmante(datos)` da { nombre, cargo } o null mientras falten. Los lee la pantalla de emitir la credencial (P203,
  otro hilo). La NADF-001, num. 5.5 f), pide a la persona titular de la Secretaría: si firma otra, citar el acuerdo
  delegatorio. Las cuentas del personal siguen en el acceso del SIA (P27). «Configuración», en «Sede e informes», dice
  con quién sale firmada la credencial o que falta el nombre o el cargo.
- **Fuera:** duración, asistencia y calificación mínima de cada curso siguen sin pantalla (se cambian en la base con
  bitácora, sin pedir perfil ni motivo): proponerlas como nivel B si Liber lo quiere.

## 2026-12-13 · Bloque 124 · «Grupos» sólo ofrece el curso del trámite (PR #42)

- Reporte de Liber (13/12): en el paso 7 del recorrido («Arma un grupo con ella»), «Grupos» ofrecía los cuatro cursos
  aunque el trámite fuera de poda y derribo; la indicación decía siempre «poda y derribo nueva». Liber pidió que la
  pantalla tenga lógica con el trámite de inicio.
- `grupos.html?tramite=FOLIO`: fija el curso de ese trámite y oculta los otros tres (como al completar un grupo que ya
  existe), marca a la persona entre las propuestas (con las que más esperan hasta el cupo) y avisa «Grupo para el trámite
  … · curso», con «Ver los cuatro cursos». La dirección conserva el trámite al avanzar y al recargar. Un folio que no
  existe lo dice y deja los cuatro cursos; lo que no tiene forma de folio no se repite (E1-02).
- El recorrido abre esa dirección y su indicación nombra el curso real del trámite. Sin `tramite=`, «Grupos» sigue con
  los cuatro cursos.
- Numeración: el 123 lo usa el PR #43 (configuración de cursos y examen).
- Pruebas: nueva SOLO=tramite (22), recorrido 108, grupos 336, lint; CI en verde.

## 2026-12-13 · Bloque 120 · Mundo de prueba al 9/12/2026 y documentos del trámite para el ensayo

Liber (13/12/2026): los datos de prueba se sentían atrasados (citas de octubre con el calendario en diciembre) y quería
un ensayo de punta a punta en el que viera salir los documentos, «todos los documentos».

- **Fecha del mundo de prueba (decisión de Liber, tarjeta del 13/12):** `CORTE` pasa de 2026-10-14 a 2026-12-09, ocho
  semanas exactas, para conservar los días de la semana (curso y examen de lunes a viernes, citas en día hábil). Se movieron
  56 días todas las fechas de `ficticios.mjs` y las de las pruebas que dependen de ellas (`probar-reglas.mjs`,
  `probar-concurrencia.sh`, `probar-sitio.mjs`), en sus tres formas (2026-10-14, 14/10/2026 y «del 12 al 16 de octubre»).
  No se tocaron las fechas de decisiones, auditorías ni publicaciones (Gaceta, Norma), ni las pruebas de formato de
  fecha, que usan fechas propias. Dos números del registro anterior cambian de año porque su emisión pasa a 2026:
  PD-2025-K100 → PD-2026-K100 y PD-2025-K104 → PD-2026-K104. Las citas pendientes quedan del 15 al 17/12 y el grupo por
  confirmar, del 21 al 25/12. Para volver a ponerlo al día basta repetir lo mismo con otro múltiplo de 7.
- **APD-G-2026-006 se queda «en curso»:** parecía un estado que no cuadraba (examen presentado y todas las
  calificaciones), pero es el grupo que terminó y nadie ha cerrado («Terminó el … · falta cerrarlo», P124); las pruebas
  de asistencia cerrada y del examen del quinto día dependen de él. No se cambia.
- **Documentos del trámite (`documento.html`, `app/documentos.js`, `app/documentos.css`):** 12 documentos con membrete,
  la franja «Versión de prueba · sin validez oficial» y «Imprimir o guardar como PDF»: acuse de la solicitud,
  observaciones, rechazo o cierre, cita de cotejo con los datos de pago, factura (muestra: la real la emite el sistema de
  facturación y el personal carga su PDF), aviso del grupo, resultado de la evaluación, credencial (art. 14 y Anexo 3 del
  anteproyecto 0.11, tamaño tarjeta, con código QR), comprobante de recepción (art. 46), resolución de cancelación (modelo
  para la Dirección Jurídica), lista de asistencia y carátula del expediente (estas dos, sólo del personal). La persona
  ve sólo los de sus trámites. Citas verificadas contra el texto vigente: art. 111 de la Ley Ambiental de la Ciudad de
  México y numeral 5.5 de la NADF-001-RNAT-2015; el nombre de la persona titular queda como pendiente visible.
- **Código QR:** qrcode-generator 2.0.4 (MIT, npm) en `sitio/terceros/` (fuera de `sitio/vendor/`, que reescribe
  `construir-sitio.mjs`). El código abre `verificar.html?numero=…`, que ahora verifica solo con el número de la dirección;
  se comprobó leyendo el código de la captura con jsQR.
- **Enlaces:** «Documentos de esta solicitud» y «Credencial y comprobante de recepción» en «Mis trámites»; «Documentos de
  la acreditación» y «Lista de asistencia para imprimir» en las fichas del personal; los pasos 6 y 14 del recorrido los
  mencionan.
- **Datos reales en el ensayo:** el recorrido guarda todo en el navegador (nada sube al repositorio ni a GitHub Pages) y
  caduca a los 7 días; los documentos salen con lo que se capture ahí. No se agregan datos reales a `ficticios.mjs`.
- **Pendientes para Liber (sin resolver aquí):** el nombre de la persona titular que firma la credencial; P203 (pantalla
  del personal para emitir y entregar la credencial: hoy el recorrido la simula); la redacción final de las leyendas de la
  credencial y del modelo de cancelación con la Dirección Jurídica.
- **Verificado** (rebasado sobre la 0.80, main cef1db4; antes de la 0.79 se había hecho lo mismo): `probar-base` 508 de 508
  casos, 30 de 30 escenarios, respaldo y vaciado; `probar-sitio` 3,138 comprobaciones con axe-core 4.13.0, correctas salvo
  una del visor de PDF (`RenderingCancelledException` en la consola de «Revisar» en escritorio) que no se repitió al volver a
  correr esa parte (421 de 421; como P220, intermitente); `probar-revelado` 71, `probar-examen` 169, `volumen` 136,
  `probar-lector`, `probar-esquemas`, `lint` y pendientes sin fallas. Capturas de los 12 documentos a 1280 y 390 px sin
  errores en la consola ni desborde; la credencial y la cita salen en PDF de una hoja.
- **Ajustes de las pruebas:** las fechas escritas dentro de expresiones (`16\/10\/2026`) y el reloj fijo de «fuera de la
  prueba»; las pruebas de formato de fecha conservan sus fechas propias; el clasificador de formas de fecha reconoce el
  nombre del grupo aunque el texto de la celda siga pegado («…4 de diciembreAPD-G-…»); los pasos 2 y 4 de «Grupos» en
  teléfono miden 5.85 y 5.24 pantallas (antes 5.75 y 5.21) porque los nombres de grupo cruzan de mes; «Lista de asistencia
  para imprimir» no aparece en la ficha de sólo consulta del directivo.
- **Quién firma la credencial (13/12/2026):** Liber: probablemente la persona titular de la Dirección de Infraestructura
  Verde, pero el cargo cambia. La credencial lee `credencial_firmante_nombre` y `credencial_firmante_cargo` (los agrega
  la PR #43 de configuración, nivel B, con «[pendiente]»; si existe `APD.firmante`, lo usa). Mientras alguno siga
  pendiente o no exista, el cargo de la NADF-001-RNAT-2015 (num. 5.5) y el marcador visible. Prueba `SOLO=documentos`
  (10). Queda propuesto que cada credencial guarde el nombre y el cargo con que se emitió.
- **Al rebasar sobre la 0.80** se movieron también 8 semanas las pruebas nuevas de configuración y facturación
  (`probar-reglas`: el calendario de días inhábiles, el tope de meses, la continuidad del art. 18, la lectura del XML de la
  factura, los ajustes de cupo; `probar-sitio`: el calendario de la configuración). Las fechas de la continuidad del
  art. 18 se movieron todas juntas para conservar los 30 y 31 días entre una poda y la siguiente.
- **Verificado** (sobre la 0.79, main ac4e0f6): `probar-base` 446 de 446 casos, 30 de 30 escenarios y la exportación
  igual a la guardada; `probar-sitio` 3,011 comprobaciones con axe-core 4.13.0, todas correctas; `probar-revelado` 70,
  `probar-examen` 180, `volumen` 136 (sus fechas también se movieron 8 semanas), `probar-lector` y `lint` sin fallas.
  Capturas de los 12 documentos a 1280 y 390 px sin errores en la consola ni desborde; la credencial y la cita salen en
  PDF de una hoja. Ajustes de las pruebas: las fechas escritas dentro de expresiones (`16\/10\/2026`) y el reloj fijo de
  «fuera de la prueba»; las pruebas de formato de fecha conservan sus fechas propias; el clasificador de formas de fecha
  reconoce el nombre del grupo aunque el texto de la celda siga pegado («…4 de diciembreAPD-G-…»); el paso 2 de «Grupos»
  en teléfono mide 5.79 pantallas (antes 5.70) porque los nombres de grupo cruzan de mes; «Lista de asistencia para
  imprimir» no aparece en la ficha de sólo consulta del directivo.

## 2026-12-13 · Bloque 125 · Entregar la credencial (P203)

Liber (13/12/2026, tarjeta «¿Hacemos ya la pantalla para emitir y entregar la credencial?»): «Sí, en otro PR». Claude
recomendaba esperar al estándar 1.8.0; Liber prefirió hacerla ya. Rama `entregar-credencial`, sobre la #39 (mundo de prueba
al 9/12/2026 y documentos del trámite). Bloque 125: 123 es del PR #43 y 124 del #42.

- **«Entregar la credencial» (`entregar.html`, `app/entregar.js`, `app/config-entregar.js`):** el día del examen, a quien
  aprobó (decisiones del 14/10 y del 17/10/2026). Cada parte aparece cuando se cumple la anterior: (1) comprobar la
  identidad con la identificación oficial (casilla obligatoria) y emitir; (2) tomar la fotografía de la credencial (JPG o
  PNG, hasta 5 MB); (3) imprimir la credencial, que ya lleva esa fotografía, y el comprobante de recepción; cargar el
  comprobante firmado; (4) queda el resumen de la entrega. Si la persona no aprobó, la acreditación está cancelada o ya
  se entregó, la pantalla lo dice y no ofrece formularios. El directivo sólo consulta (P201).
- **De dónde se llega:** «Acreditaciones» → «Credenciales por entregar» (aprobadas por emitir y emitidas por entregar,
  por fecha de examen; oculta para el directivo) y «Entregar la credencial» en la ficha de una acreditación del sistema
  aún no entregada.
- **Versión de prueba (`archivos-prueba.js`):** eventos «emitir» (emite sin entregar) y «entregada» (exige la fotografía y
  el comprobante guardados en este navegador con el folio `entrega:<número>`, no antes del día de emisión). Son las mismas
  reglas que ya tenía la base (`entrega_al_emitir`, `sin_foto_credencial`, `sin_acuse_entrega`); el evento «emitida» del
  recorrido (emite y entrega de un golpe) se queda como atajo del paso 14, que ahora remite a esta pantalla.
- **Queda para después:** con la facturación unida (#34), no entregar mientras haya saldo de parcialidades (decisión del
  11/12/2026). El nombre de la persona titular de la credencial sigue como marcador visible (decisión del 13/12).
- **Verificado:** `SOLO=entrega` 50 comprobaciones (teléfono y escritorio, con axe, sin desborde, sin errores en la
  consola); la política de contenido cuenta 26 páginas.

## 2026-12-13 · Bloque 126 · Coherencia de contexto entre pantallas (PR #44)

- Pedido de Liber (13/12), tras el reporte de «Grupos» (bloque 124): verificar que no se repita en otras pantallas. Se aplicó
  la auditoría nueva C7 (coherencia de contexto entre pantallas): 14 pasos del recorrido, 74 enlaces con contexto y 13
  direcciones con folios que no existen, con un caso de cada curso. Informe en los documentos del Proyecto
  (coherencia-2026-12-13/).
- Corregido: el material de estudio desde «Mis trámites» es el de la acreditación del trámite, con enlace a la otra
  (C7-02); «Armar un grupo nuevo en su lugar» sólo ofrece el curso de ese grupo (`?curso=X&fijo=1`, C7-03); la asistencia
  de un folio que no existe lo dice (C7-04); la ficha de un grupo que no existe no muestra la tabla vacía (C7-05).
- Pruebas: nueva SOLO=coherencia (46); sitio completo 2,945, todas correctas.

## 2026-12-13 · Bloque 127 · El recorrido del trámite con los cuatro cursos

- Decisión de Liber (13/12, ficha de la revisión de coherencia de contexto, C7-06): el recorrido de 14 pasos debe poder
  hacerse con los cuatro cursos, no sólo con poda y derribo nueva.
- Menú de pruebas: «Recorrer el trámite completo» pregunta el curso. Poda y derribo nueva empieza creando la cuenta, como
  antes. Los otros tres no pueden empezar con una persona recién creada (dictaminador pide dos años de poda; renovar pide
  una acreditación): el recorrido toma una persona ficticia que ya cumple. Si alguna puede iniciar la solicitud, empieza en
  «Entra a tu cuenta» (CURP y contraseña de prueba); si no, la que va más atrás en un trámite de ese curso (en revisión,
  con cita o en espera de curso), desde ese paso, sin «Volver al paso anterior» antes de él. Con los datos de prueba (al 9/12/2026):
  poda renovación y dictaminador nueva desde el paso 1; dictaminador renovación desde el paso 7.
- Cada paso dice el curso: el aviso al empezar, «Envía tu solicitud» (abre la solicitud con la acreditación elegida),
  «Grupos» (sólo ese curso) y el cierre. Un curso de un día (renovación) no pide asistencia antes del examen.
- «Hacerlo por mí» aprende el paso «Perfil» de la revisión de dictaminador (una carrera sin clasificar, como afín; si no
  cumple el perfil, lo dice y no sigue).
- Cupo mínimo: los cursos con poca gente en espera no juntan el mínimo para confirmar. El paso 8 lo dice y ofrece «Bajar el
  mínimo de este grupo a N», sólo en la prueba (evento `minimo_prueba` de archivos-prueba.js, como «iniciar»; la base no lo
  tiene). Sólo baja hasta las personas que ya tiene el grupo y sólo en integración.
- Pruebas: nueva SOLO=cuatro (los tres cursos nuevos de punta a punta en escritorio y dictaminador nueva en teléfono:
  menú, curso en cada pantalla, «Grupos» con un curso, grupo y solicitud del curso, acreditación PD o DT vigente, mínimo
  sólo si hacía falta); SOLO=recorrido 147, todas correctas.

## 2026-12-13 · Bloque 128 · Visor de documentos compacto

- Pedido de Liber (13/12, con captura de «Revisar una solicitud»): la barra del visor (−, 100 %, +, «Ajustar al ancho»,
  «Girar», «Abrir en otra pestaña») ocupaba dos renglones encima del documento y estorbaba.
- revisar.html y cotejo.html: sin «Ajustar al ancho» (el visor ya abre al 100 %, que es el ancho, y alejar o acercar
  regresan a él); alejar, acercar, girar y «Hoja N de M» en una cápsula encima de las hojas, arriba al centro (abajo
  quedaba fuera de la ventana mientras el visor no se fija); «Abrir en otra pestaña» como icono junto al título, con su
  nombre para el lector de pantalla. Botones de 44 px con 8 px de aire en la cápsula. El JS del módulo «visor» del
  estándar 1.8.0 no cambia: los mismos `data-visor-accion`.
- apd.css: `.visor-icono`, `.visor-marco-hojas`, `.visor-flotante`, `.visor-separa`.
- Pruebas: probar-sitio completo, 3,018 comprobaciones, todas correctas.
- Queda decidir (ficha del 13/12) el acomodo único de «Revisar una solicitud» y «Cita de cotejo» (rama patron-revision).
## 2026-12-13 · Bloque 129 · No pedir dos veces lo que ya se tiene: sin documento de CURP (P223)

- Liber (13/12) creó una cuenta, inició poda y la solicitud le volvió a pedir la CURP, esta vez como PDF. Pidió revisar
  toda la plataforma para no pedir nada dos veces.
- Fundamento: Ley Nacional para Eliminar Trámites Burocráticos (DOF 16/07/2025), art. 65, tercer párrafo («bastará que las
  personas proporcionen los 18 caracteres alfanuméricos que integran su CURP») y art. 78 (no requerir documentación
  digital que ya se tiene). Aplica a las dependencias de la Ciudad (art. 3, fracc. XXXIV).
- Base: sin el requisito `curp` ni sus cuatro renglones de `requisito_curso`, ni su enlace ni su nombre de archivo. Prueba
  nueva «Ningún curso pide el documento de la CURP». Las pruebas que usaban la CURP como documento de ejemplo usan el
  comprobante de domicilio. Poda nueva queda con 3 documentos y dictaminador nueva con 6.
- Sitio: lo generado del catálogo (solicitud, revisión, cotejo, corrección del mismo día y requisitos del inicio) ya no la
  tiene. La lectura automática queda sólo para la constancia de situación fiscal. Sin `datos/documentos/curp.pdf`.
- Estudios: la solicitud nueva propone los de la solicitud anterior y dice de cuál vienen, como la adscripción.
- Revisión de toda la plataforma: la cuenta pide correo y contraseña dos veces sólo para confirmarlos; la renovación ya
  pide sólo lo que cambió; la corrección sólo lo observado; Mi perfil no repite nada. Quedan dos duplicidades que cambian
  requisitos de los lineamientos, en fichas para Liber: las copias impresas de cada documento en la cita de cotejo (art. 33,
  fracc. II) y volver a cargar identificación y domicilio en dictaminador cuando ya se aceptaron en poda (Anexo 1).
- Lineamientos: falta quitar la CURP como documento del Anexo 1.

## 2026-12-13 · Bloque 130 · Textos mínimos en toda la plataforma (PR #50)

- Liber (13/12): «en toda la plataforma hay muchos textos que son un estorbo; el chiste es que sea fácil, operativo».
- Herramienta nueva `herramientas/medir-textos.mjs`: mide el texto corrido visible al abrir 57 pantallas en teléfono y
  escritorio (bajadas, ayudas, avisos y listas; no etiquetas, botones ni tablas). La lista de pantallas sale a
  `herramientas/estados-sitio.mjs`, compartida con `auditar-sitio.mjs`.
- Teléfono: 11,232 → 8,233 palabras (27 % menos) en la primera pasada; después, revisar, cotejo (sin la franja, los pasos
  ni el visor, en la rama patron-revision), solicitud, aplicar el examen y el letrero de ayuda.
- Criterios: fuera las bajadas que describen la pantalla y lo repetido (quién confirma un grupo se decía tres veces); ayudas
  de un renglón; se conserva, más corto, lo legal o decidido (edad mínima, plazos de renovación, dictaminador, P49, quinto
  día de repaso y examen, mapa de Google, pendientes, «los mismos documentos, impresos» mientras Liber decide el cotejo).
- Letrero «¿Necesitas ayuda?»: de ~50 a ~30 palabras; conserva familiar, amigo, personal de la Secretaría y Vivero
  (decisión del 26/10/2026).
- Configuración: la descripción de cada valor, plegada en «Qué es»; ya no se escribe «Sin cambios desde la instalación».
- Pruebas: probar-sitio 3,039 sin fallas (17 comprobaciones ajustadas a los textos nuevos); probar-revelado 71.
  Inventario y capturas en la carpeta del Proyecto textos-minimos-2026-12-13/.

## 2026-12-13 · Bloque 131 · Facturación, bloque 3: perfil «Facturación», su bandeja y la credencial repuesta con XML

- Plan de facturación (PLAN-FACTURACION.md, en el Proyecto), bloque 3, con las decisiones de Liber del 13/12 (D5: la
  factura se carga después de la cita, desde la bandeja de facturación; «Sí, en el bloque 3»: la credencial repuesta con
  XML). Liber: «haz los PRs y publica». Bloque 131: 125 a 130 son de `entregar-credencial`, la coherencia de contexto
  (#44) `recorrido-cuatro-cursos` (#46), el visor compacto (#49) la CURP sin documento (#48) y los textos mínimos (#50).
- **Base:** el momento nuevo `facturacion` en los requisitos; `factura_pago` pasa a ese momento. Sólo el perfil
  `facturacion` carga el PDF y liga la factura (`factura_de_facturacion`), una vez y sólo con la solicitud lista para
  curso y sin factura (`carga_fuera_de_turno`, `factura_fuera_de_turno`). Concluir el cotejo ya no pide factura.
  «Por facturar» = `lista_para_curso` sin `factura_id` (sin estado nuevo). `bandeja_demanda` deja fuera a quien no tiene
  factura e `inscripcion_alta` la exige (`sin_factura_grupo`). Vista nueva `apd.bandeja_facturacion`.
  `reposicion.factura_id` (a `apd.factura`, única) sustituye a `factura_rfc`, `factura_razon_social` y
  `factura_folio_fiscal`; al entregar se pide la factura (`sin_factura`), una sola exhibición (`factura_ppd`), que cubra
  la cuota (`factura_insuficiente`) y que no ampare otro pago (`factura_de_otro_pago`, también al ligarla a una
  solicitud). `folio_fiscal_repetido` ya sólo mira `apd.factura`. Ficticios: una persona «por facturar» al final
  (Ofelia Supuesto Factura) y la credencial repuesta con su CFDI ficticio. `probar-reglas` 516/516 (P129: la Ñ del RFC
  leído del XML se guarda), concurrencia 30/30 (el escenario 6 carga el mismo folio en una solicitud y en una reposición).
- **Pantallas:** el cotejo pierde la sección de la factura (el paso se llama «Pago») y su resultado dice que sigue
  Facturación. Nuevas `facturacion.html` («Por facturar» y «Facturadas») y `factura.html` (PDF y XML, lo leído en una
  línea de datos, las reglas de `APD.reglaFactura`), con perfil ficticio «Sofía Ejemplo Facturadora» en el menú de
  pruebas y en «Entrar como personal». La entrega de la credencial repuesta pide el XML y muestra lo leído
  (`APD.reglaFacturaReposicion`). «Mis trámites» añade «La Secretaría emite la factura de tu pago» mientras no está.
  «Grupos» y la espera no ofrecen a quien no tiene factura. Recorrido del trámite: 15 pasos (el 6, Facturación).
  La versión de prueba guarda las facturas en `apd.personal.facturas` y las cuenta en «Lo guardado».
- **Pruebas:** `probar-esquemas` (el cotejo sin factura; `factura` con 5 casos; la entrega con el XML), `probar-sitio`
  (el cotejo termina sin factura y Facturación la carga; F2 A5 y E2-01/E2-05 en «Cargar la factura»; A3 con IndexedDB
  lleno en «Cargar la factura»; P129 en «Cargar la factura»; la entrega de la credencial repuesta con XML: folio
  repetido, total menor a la cuota y la buena; el recorrido en 15 pasos; 27 páginas), `probar-lector` (el aviso del RFC
  distinto, ahora en «Cargar la factura»).
- Pendiente P219: quedan las parcialidades con complementos de pago (4), el folio del trámite en la factura (5) y la
  consulta ante el SAT (6), y que Finanzas confirme el RFC emisor. Sin cambio en los lineamientos (detalle operativo).
- **Al poner al día con la 0.81** (mundo de prueba al 9/12/2026, «Entregar la credencial», bloque 5 de configuración): la
  persona «por facturar» y las fechas de las pruebas nuevas se movieron 8 semanas; la política de contenido cuenta 29
  páginas; la hoja «Factura de la cuota (muestra)» de los documentos del trámite lee la factura ligada (`factura_id`) en
  lugar de los campos que la solicitud ya no tiene, por lo que vuelve a aparecer. `probar-base` 529 de 529 y 30 de 30; `volumen` cuenta en espera sólo a quien ya tiene factura (136). Con la 0.82 (#46, recorrido con los cuatro cursos), su prueba cuenta 15 pasos: «Grupos» es el 8 y la ficha del grupo, el 9.

## 2026-12-13 · Bloque 132 · Cotejo sólo con originales y documentos de poda reutilizados en dictaminador (P224)

- Decisiones de Liber (13/12, fichas de la revisión «no pedir dos veces»): «Sólo originales, sin copias» y «Sólo si
  cambiaron, como renovación».
- Cotejo: con textos cortos: inicio, solicitud (bajada de documentos y «Qué sigue»), «Mis trámites» (cita en pausa y cita
  nueva sin pago), el documento de la cita («Lleva a tu cita») y la corrección del mismo día dicen «originales, sin
  copias». El comprobante de pago no cambia.
- Dictaminador nueva: identificación oficial y comprobante de domicilio pasan a «si aplica» («Sólo si cambió o ya no
  está vigente»). La solicitud dice de qué solicitud se toman («Ya tenemos el de tu solicitud …»); a quien no tiene uno
  aceptado (viene de Kobo) se le vuelven obligatorios. La base lo comprueba al enviar: regla nueva
  `faltan_documentos_previos`, con sus dos casos; los ficticios los cargan sólo si no hay uno aceptado.
- P224 (Dirección): llevar al anteproyecto el Anexo 1 y el art. 33, fracc. II, junto con la CURP de P223.

## 2026-12-13 · Bloque 133 · Un solo acomodo para verificar a la persona

- Pedido de Liber (13/12): «Revisar una solicitud» llevaba la ficha arriba y la «Cita de cotejo», desde 1280 px, en una
  columna a la izquierda con la barra de pasos debajo (en 1366 px los pasos quedaban bajo el pliegue). Pidió un solo estilo,
  pensado para verificar los datos de la persona contra sus documentos. Eligió en ficha «Persona arriba + Debe coincidir».
- cotejo.js y apd.css: el cotejo usa el marco de «Revisar»: la franja de la persona arriba (≤ 80 px) y la ficha en «Datos
  de la persona» desde 1024 px; desde 1280 px, pasos | formulario (7fr) | visor (5fr). Se quitan la columna de la persona,
  `--ancho-persona-cotejo` y la marca `data-adscripcion`. La fotografía grande sigue en el paso «¿Es la persona?».
- revisar.js y apd.css: «Debe coincidir con lo que declaró» (`.cotejar-con`) junto a cada documento: nombre en la
  identificación, la constancia (con la CURP) y el currículum; el grado en el comprobante de estudios; los años en los de
  experiencia. El domicilio no se pide, así que su comprobante no lleva línea. En computadora el nombre y el peso del archivo
  no se repiten (los dice el visor) y la línea va junto a «En el visor».
- cotejo.html: el paso «Documentos originales» sin bajada (el título dice qué comparar y cada diferencia dice que se le
  mostrará a la persona); así «Ver el pago» sigue a la vista en 1366 × 768.
- Pruebas: la de escritorio A del cotejo comprueba el marco nuevo (franja ≤ 80 px y pasos a la izquierda del formulario)
  en lugar de la columna con la fotografía de 120 × 150.
- Corrección (14/12): en la 0.88 la línea «Debe coincidir» era una `.linea-datos` y, para no desbordar a 320 px (B4-06), partía
  el nombre, lo que rompía P134 (cada dato entero). Ahora no es línea de datos: sus datos (`.cotejar-dato`) sí se parten.
  Suite completa: 3,053 comprobaciones, todas correctas.

## 2026-12-14 · Bloque 134 · Textos mínimos en Revisar y Cita de cotejo

- Sigue del bloque 130, una vez unido el acomodo único de Revisar y Cita de cotejo (#52).
- Número de expediente sin explicación larga («Se abre en su primer cotejo»); aviso de la última oportunidad sólo con lo
  que pasa si algo sigue observado; cita futura sin la lista de lo que no se registra; nota de prueba en una línea.
- La ayuda de cada documento en Revisar ya no empieza con «Lo que pide el requisito:» (construir-sitio.mjs).
- Pruebas: probar-sitio completo sin fallas propias; sobre la 0.89 (#54 corrige P134), estándar 55, principal 421 y ajustes 25/10 77 sin fallas.

## 2026-12-14 · Bloque 135 · Sin repetir: «la Secretaría», el asterisco y la versión de prueba

- Pedidos de Liber (14/12): la tarjeta «En revisión documental» de «Mis trámites» decía tres veces «la Secretaría» y la
  bajada repetía el primer paso; quitar en todas las pantallas «Las preguntas con * son obligatorias»; y quitar los avisos
  amarillos de modo de prueba, porque basta la franja de arriba. Decisiones en DECISIONES.md (14/12).
- apd.js y tramites.js: en revisión, tres pasos sin bajada (el plazo en el primero; «Si algo falta, te indica por correo
  electrónico qué corregir»; «Si todo está completo, te asigna una cita de cotejo»). En espera de curso, el aviso del grupo
  cancelado ya no repite que se asigna otro y el material de estudio va sin «de la Secretaría»; sin factura, «Después te
  asigna un grupo». Reposición aceptada: «Tu acta está aceptada» y «Ahí validan tu factura y te entregan tu credencial».
- `.leyenda-oblig` fuera de 13 pantallas y de los pasos de Revisar (construir-sitio.mjs); fuera su manejo en revisar.js,
  cotejo.js y pruebas.js. Propuesta para el estándar: plantilla por pasos sin la leyenda (o con ella opcional).
- pruebas.js sin el aviso «Modo de prueba»; cuenta y solicitud sin «usa datos inventados»; sin las notas «se guarda sólo en
  este navegador» (corregir, reposición, cotejo, revisar, entregar), sin la nota del acta en la ficha de la acreditación ni la
  del visor. La contraseña de ejemplo, el recorrido de días de la asistencia y «Atenderla como si fuera el…» se quedan sin
  recuadro amarillo; `.nota-prueba` sale de apd.css.
- Pruebas: SOLO=encimados ahora comprueba que ninguna pantalla repite el aviso; el visor del archivo cargado, sin nota.

## 2026-12-13 · Bloque 136 · Buscador en la bandeja de «Facturación»

Liber (13/12/2026): con un volumen grande, las personas que facturan necesitan buscar por CURP o por nombre; la bandeja
sólo mostraba la lista de las que faltan.

- `facturacion.html` y `app/facturacion.js`: campo «Buscar» (nombre, CURP, folio APD-S-… o folio fiscal; sin acentos ni
  mayúsculas, con `APD.normalizaBusqueda`) que filtra «Por facturar» y «Facturadas». Sin búsqueda, «Facturadas» sigue
  con las 20 últimas; con búsqueda, busca entre todas. Cada lista dice cuántas coinciden y, si ninguna, lo dice con la
  búsqueda. Como «Citas de cotejo»: Enter no envía, la búsqueda no va en la dirección y se conserva en la pestaña al
  volver o recargar; la cuenta se anuncia una vez al dejar de escribir.
- Pruebas: `SOLO=facturacion` (32: nombre, CURP, folio y folio fiscal fuera de las últimas 20, sin coincidencias, borrar,
  recargar, Enter, desborde y axe a 390 y 1280 px).

## 2026-12-14 · Bloque 137 · Acomodos rotos en toda la plataforma

- Reporte de Liber (14/12, captura de «Crea tu cuenta» con un borrador guardado): el aviso del borrador se repartía en
  columnas (texto a la izquierda, botones a la derecha y la confirmación «¿Descartar…?» abajo a media columna) y los
  círculos de los pasos quedaban corridos. Pidió revisar toda la plataforma, en teléfono y escritorio, por fallas parecidas.
- Herramienta nueva, `herramientas/revisar-acomodos.mjs` (`npm run acomodos`, también en la verificación de GitHub): recorre
  las 59 pantallas de `estados-sitio.mjs` más el borrador guardado de la cuenta y de la solicitud con la confirmación abierta,
  a 390, 1280 y 1920 px. Marca una caja (aviso, tarjeta) sola en su renglón que no lo llena, un texto que se parte teniendo
  lugar al lado, la barra de pasos fuera del centro de su franja o un círculo fuera del centro de su etiqueta, un párrafo
  largo en menos de 220 px, texto letra por letra y desborde a los lados. Lo de un plegable cerrado no cuenta. Con la 0.89
  encontró 12; después, ninguno. Se revisaron además a ojo las capturas de escritorio de todas las pantallas.
- Correcciones (sólo apd.css):
  - Franja del borrador (cuenta y solicitud): el texto en su renglón, los botones debajo y la confirmación a todo lo ancho.
  - Barra de pasos con el «Menú de pruebas»: la reserva para el botón va a los dos lados; sólo a la derecha corría 71 px a la
    izquierda los círculos y «Paso N de M» en «Crea tu cuenta».
  - Cita de cotejo que todavía no es hoy: la tarjeta ocupa el ancho de la franja; se quedaba sola en la columna de en medio
    de la rejilla de tres, con las otras dos vacías.
  - Configuración: un valor por renglón, con «Cambiar» a la derecha; en dos columnas se emparejaban valores sin relación
    («Lugar del curso» junto a «Hora del examen»).
  - «Grupos», paso «Confirmar»: el resumen en una lista; en dos columnas cada valor se partía en tres o cuatro renglones.
  - Ficha del grupo: los datos en hasta tres columnas según el ancho real de la tarjeta (con la columna lateral eran tres de
    200 px y el texto largo se apretaba).
  - Un título de bloque al principio de su tarjeta ya no lleva el filete ni el aire de arriba (raya corta en «Contacto» de
    «Mi perfil», hueco arriba en la cita futura del cotejo).

## 2026-12-14 · Bloque 138 · Entrada única y textos de «Crea tu cuenta»

- Pedido de Liber (14/12): revisar los textos de «Crea tu cuenta» y explorar una sola entrada, como la de Google, en lugar
  de las dos tarjetas del inicio. Se le entregó la lista de todos los letreros de la pantalla (documento aparte) y una
  maqueta (`maquetas/entrada-unica`); escogió la entrada única.
- Inicio: el formulario para entrar va a la vista, con el mismo envío que `entrar.html` (`config-entrar.js` y el módulo
  identificadores), y abajo «¿Es tu primera vez? Necesitas tu CURP y un correo» con «Crear cuenta». Con la sesión abierta
  el bloque se oculta y el inicio ofrece «Mis trámites» (B12). Estilos `.entrada*` en apd.css.
- «Crea tu cuenta»: bajada de «¿Cómo te avisamos?», «te reconoceremos» (también en «Mi perfil») y la ayuda y el error de
  la contraseña sin «frase» (`config-cuenta.js` sustituye `fmtContrasenaMin`). «Revisa tus datos» muestra la fotografía en
  miniatura (antes decía «Lista»). «Escribe otra vez tu correo» sigue sin autocompletado: Liber lo dejó así a propósito.

## 2026-12-14 · Bloque 139 · Revisión de la pantalla de solicitud

- Liber pidió revisar la solicitud que sigue a crear la cuenta, con sus cuatro cursos y sus reglas. Se armó un documento de
  revisión (Claude Doc «Solicitud de acreditación: tipos, requisitos, reglas y letreros») con los cursos lado a lado,
  quién puede pedir qué y con qué letrero, lo que pregunta el paso 1, los documentos por curso y todos los letreros.
- Cambios que pidió en la revisión (sitio y catálogo):
  - Sin cajas de «dato interno» en la versión de prueba: fuera el recuadro amarillo del curso calculado y del perfil
    académico (app/pruebas.js, apd.css, solicitud.html, solicitud.js). Los datos se siguen calculando igual.
  - La Dirección General de Zoológicos y Conservación de la Fauna Silvestre se llama ahora Dirección General de los Centros
    de Conservación de Vida Silvestre (plantilla de adscripción, apd.organizacion, ficticios). La clave `sedema_dgzcfs` y el
    valor `dgzcfs` no cambian.
  - El aviso de lo que le corresponde va antes de las opciones y dice el motivo concreto (primera de ese tipo; cuál venció y
    cuándo; cuál fue cancelada; en renovación, cuál y cuándo vence). «Acreditación que renuevas» pasa a dato calculado
    oculto (data-auxiliar): ya no se repite en un campo bloqueado. El esquema del formulario y sus casos se pusieron al día.
  - «¿Quieres la factura con tus datos fiscales?» y su ayuda sin repetir «tu».
  - Carrera: la ayuda dice primero que se puede escribir. Se registra P225 para el estándar (fila «Usar lo que escribiste»).
  - Acuse: «La Secretaría revisa tus documentos en un plazo de hasta 10 días hábiles» (parámetro dias_habiles_revision; el
    «Pendiente (P02)» seguía visible aunque P02 se resolvió el 23/10/2026).
- Fichas que decidió Liber (todas con la opción recomendada):
  - D1: el comprobante de domicilio se vuelve a cargar sólo si cambió («Sólo si cambiaste de domicilio.»).
  - D2: poda nueva reutiliza identificación y domicilio aceptados antes (como dictaminador, P224); la primera vez se piden
    («La primera vez se pide; después, sólo si…»). apd.requisito_curso los deja en «si aplica» y la base los exige con
    faltan_documentos_previos cuando no hay solicitud anterior aceptada.
  - D3: con carrera por clasificar o perfil que no cumple, la experiencia corta es aviso: experiencia_insuficiente sólo
    aplica a perfiles clasificados (03-apd-reglas.sql); perfil-academico.js no exige mínimo en esos perfiles.
  - D4: la solicitud va en cuatro pasos («Trámite», «Tu perfil», «Documentos», «Revisión»).
- Acuse de la solicitud: título y dato «Acreditación» con el trámite, aviso del correo S1 con la dirección, «Lo que enviaste»
  (copia de la revisión sin «Editar») y «Descargar el acuse» (documento.html?doc=acuse&folio=). Se engancha con el alEnviar
  de la página, que el módulo del acuse encadena (con el módulo cargado, el núcleo no lanza formkit:enviado).
- Pruebas: base 532/532 (con el caso «carrera por clasificar con 3 años se envía»), esquemas en verde, sitio con los
  recorridos ajustados al paso nuevo (helper aPerfil) y casos nuevos del acuse.

## 2026-12-14 · Bloque 140 · Pantallas de verificación del personal: persona arriba de los pasos y cotejo por documento

- Pedidos de Liber del 14/12 en el hilo de la pantalla de revisión (capturas de «Revisar una solicitud», «Así queda la
  revisión», «Citas de cotejo» y «Cita de cotejo»):
  - Desde 1280 px, la persona (fotografía, nombre, CURP y adscripción) en la columna de los pasos, arriba de «Paso N de M»
    (`APD_PERSONAL.personaLateral`, en Revisar y en Cotejo); la franja ya no la repite mientras se ven los pasos.
  - El visor sin el nombre del archivo; sin «Ver documento», «Ver lo que cargó» ni «En el visor» en computadora (el visor
    cambia solo con el paso; en teléfono el botón sigue). El documento del paso ya no se marca con el borde guinda.
  - «Así queda la revisión» en la tarjeta del paso, con lo elegido en cada documento y «Le diremos: …»; en Cotejo, igual.
  - Reenviada: lo aceptado antes y sin cambios ya no es un paso.
  - Cita de cotejo con un paso por documento (generado en `construir-sitio.mjs`), con el mismo acomodo y las mismas columnas
    que Revisar; «¿Puede conseguir hoy el documento?» pasa a «Resultado». Se quitó la tabla compacta de originales.
  - «Citas de cotejo»: «Ir a una fecha» con el calendario del navegador; las flechas van al día con citas más cercano.
  - Ayuda de la fecha de la cita sin «Día, mes y año».
- Lo de que la persona sólo vea y corrija lo observado (lado de la solicitud) lo toma el hilo de la solicitud.
- Pruebas del sitio ajustadas a los pasos por documento del cotejo y a la reenviada.

## 2026-12-14 · Bloque 141 · Al corregir, sólo lo observado

- Liber pidió, desde la revisión del personal, que al corregir sólo se pueda cambiar lo que está mal y, de ser posible, que
  sólo eso salga en pantalla. Eligió en ficha «Sólo los documentos observados».
- Sitio (app/solicitud.js, soloLoObservado): con observaciones se ocultan los documentos aceptados, la pregunta de la
  factura (salvo constancia observada) y «Tu perfil» completo (salvo comprobante de estudios observado: entonces sólo los
  estudios); sin barra de pasos ni «Atrás» cuando no hay perfil que corregir; la revisión final lista sólo lo que cambia.
  Se ocultan con clase y no con `hidden`, para que lo aceptado siga viajando en el envío.
- Base (03-apd-reglas.sql): `correccion_solo_observado` impide, con observaciones, cambiar la adscripción, cambiar los
  estudios sin el comprobante de estudios observado, cambiar la respuesta de la factura sin la constancia observada, y
  cargar otra vez un documento aceptado. Cambia la decisión del 11/12/2026 (adscripción editable con observaciones).
- Pruebas: 7 casos nuevos «Al corregir…»; los que corrigen estudios parten de una preparación que observa el comprobante de
  estudios un minuto antes del caso (ESTUDIOS_OBSERVADOS). Base 539/539.
- De paso: la revisión del final (y «Lo que enviaste» del acuse) listaba los datos auxiliares con su nombre interno
  («anterior», «pedir_situacion»): el módulo de revisión del estándar no salta `data-auxiliar`. La página los quita
  (revisionConNombres) y una prueba lo vigila; conviene llevarlo al estándar.

## 2026-12-14 · Bloque 142 · El correo de cada cierre de paso, en pantalla

- Liber pidió (desde la captura del acuse de la solicitud) llevar a toda la plataforma lo que ya hacía el acuse de la 0.96:
  que cada pantalla que cierra un paso diga que llega un correo, a qué dirección y qué dice, para revisarlo en pantalla
  antes de que exista el servicio de correo.
- `app/correos.js` (nuevo, `APD_CORREO.muestra`): el aviso («Te enviamos un correo con esto a …» en la pantalla de la
  persona; «Se envió un correo con esto a …» en la del personal) y, plegado, «Ver el correo» con Para, Asunto, el texto
  y el pie, más la nota de que en la versión de prueba no sale y su clave en la lista de correos.
- Pantallas y correos: solicitud (S1; S8 al reenviar corregida), «Crea tu cuenta» (C6), cargar el documento correcto en la
  pausa del cotejo (T4), reposición (A9: solicitud o acta corregida recibida), resultado del examen (G4), revisión documental
  (S5, S2, S6, S7), cita de cotejo (T2 en cada caso; T3 si no era la persona), factura (F1, a cada persona que ampara),
  grupo (G1 al confirmar y al agregar a un grupo confirmado; G2 al cambiar la hora del examen, al cancelar y en una baja),
  entrega de la credencial (A1), acreditación (A8 al cancelar; A9 en cada paso de la reposición).
- Fuera: «Mi perfil» (C3 y C4 piden confirmar con código, que la versión de prueba no tiene) y «Entrar» (C2, sin
  restablecer contraseña en la versión de prueba); D1 a la Dirección sigue sin buzón (P79).
- La lista de correos de la plataforma (documentos del Proyecto) pasa a 38 correos: S8 y T4 propuestos; A9 suma el paso.

## 2026-12-14 · Bloque 143 · Menú del personal por perfil

- Liber pidió revisar el menú del personal: con «revisión y cotejo» veía «Grupos» y «Material de estudio» y creía que no le
  tocaban. Se comparó el menú (personal.js, pintaSesion) con las reglas por perfil de la base y la matriz del Mapa.
- Fichas: el material de estudio pasa a Capacitación y administración (parámetro nuevo `perfiles_material`, nivel C; la
  base rechaza a otro perfil con `material_de_capacitacion`); los grupos los sigue armando revisión y cotejo (P92).
- Error encontrado: «Revisión documental», «Citas de cotejo», «Grupos», «Material de estudio», «Revisar» y «Cotejo» no
  leían `?perfil=` y sus enlaces no lo llevaban, así que la administración se volvía «revisión y cotejo» al seguir su menú.
  pintaSesion toma ahora el perfil de la prueba cuando la pantalla no lo da, y cada enlace del menú lo conserva. La
  administración gana «Grupos por asignar y confirmar» (ya asignaba instructor).
- «Material de estudio» del personal entra con Capacitación (su predeterminado) y, con un perfil que no sube material, dice
  a quién le toca sin ofrecer cambios. Menú de pruebas: la pantalla pasa al grupo «Instructores y Capacitación».
- Pruebas: SOLO=menu (cada perfil, su menú, y cada enlace conserva perfil y menú, a 390 y 1280 px); base, 3 casos nuevos
  del material y los existentes con perfil de Capacitación.
- Queda: las acciones de la administración en «Revisar», «Cotejo» y «Grupos» se registran todavía a nombre de la revisora
  ficticia (sólo en la prueba; en el SIA el usuario lo da el acceso).

## 2026-12-14 · Bloque 144 · «Grupos» ordenado: tablero por curso y «Nuevo grupo»

- Liber sintió «Grupos» repetido y confuso (captura del paso 2): «Siguiente» en el panel y abajo del paso, la semana
  elegida dicha cuatro veces, no se veía cómo crear un grupo ni qué grupos tenían lugares libres. Revisión completa con
  capturas y maqueta (`maquetas/grupos-ordenados/`); eligió en fichas el tablero por curso con «Nuevo grupo» y avisar
  (sin impedir) cuando ya hay un grupo del curso que recibe personas.
- Regla de la factura verificada: la base rechaza la inscripción sin factura (`sin_factura_grupo`) y la espera sólo
  cuenta a quien ya la tiene (`APD_PERSONAL.enEspera`). Lo que faltaba era verlo: el tablero cuenta «Esperan su factura».
- Sitio (`grupos.html`, `app/grupos.js`, `app/apd.css`):
  - Dos vistas que decide la dirección: el tablero (sin parámetros o con `?hecho=`) y el paso a paso (`?nuevo=1`,
    `?curso=`, `?grupo=`, `?tramite=`, `?paso=`). En el tablero la dirección no se reescribe con `?paso=`.
  - Tablero: tarjeta por curso (listas para grupo, esperan su factura, espera más larga, grupos que reciben con lugares
    libres y su siguiente acción, «Nuevo grupo de este curso»); pestañas «Reciben personas», «En curso» y «Terminados»
    (desde 1024 px), con el curso debajo del folio y los lugares libres en «Personas».
  - Paso 1: aviso con los grupos del curso que reciben personas. Paso 2: sin el campo del primer día (viaja oculto) ni la
    línea «Elegida la semana…» (sólo se anuncia); «Cabe 1 grupo más» / «Caben 2 grupos». Con el panel fijo, «Siguiente»
    y «Atrás» sólo en el panel (los de abajo del paso no se ven; con 66 en espera el botón sigue a la vista); sin lista de
    elegidas con «Quitar»; el panel no se ve en el paso 4 y «Crear el grupo» va abajo.
- Pruebas: `aProgramados` va al tablero si se está en el paso a paso; `pulsaPaso` usa el botón del panel cuando el del
  paso no se ve; los pasos se abren con `?nuevo=1`; escritorio B revisa el botón único y las tres pestañas; textos de la columna «Semana» al día.

## 2026-12-14 · Bloque 145 · Menú lateral del personal por perfil

- Liber pidió evaluar un menú lateral «como muchas páginas modernas» con las opciones de cada perfil, y después iconos,
  globitos de conteo y agrupar por categorías o fases. Evaluación y maqueta sobre las pantallas reales
  (`maquetas/menu-lateral/`); eligió en fichas: lateral con «Menú» en teléfono, por categorías, plegado en las pantallas
  de trabajo.
- Sitio:
  - 17 pantallas del personal: el contenedor del menú sale de `<main>` y va antes, como `<aside aria-label="Sesión del
    personal">`, dentro de `.marco-personal` (dos columnas desde 1024 px). El salto «Ir al contenido» lo brinca.
  - `app/personal.js`, `pintaSesion`: mismas secciones por perfil, agrupadas (`CATEGORIAS_MENU`), con icono de trazo
    (`ICONOS_MENU`, decorativos) y nombres completos («Grupos por asignar y confirmar», «Material de estudio»); botón
    «Menú» (teléfono, `aria-expanded`, Escape cierra y regresa el foco) y «Ocultar menú» (computadora; se recuerda en
    `apd.personal.menu`, aparte para las pantallas de trabajo, que empiezan plegadas). Globitos con `pendientesMenu`
    (las mismas cuentas que los indicadores). El marco lee el estado en `data-menu` (con `:has()` Chromium no recalculaba
    la rejilla al plegar).
  - `app/apd.css`: estilos del menú; se quita el acomodo E5 de la sesión en la cabecera (margen negativo, causa del
    encimado del 13/12) y la regla que escondía «Consultar un trámite» en teléfono. La columna reserva abajo el lugar del
    «Menú de pruebas»; la barra del recorrido se corre a la derecha de la columna.
  - `app/material-personal.js`: el aviso sin material ya no mete el menú dentro de `<main>`.
- Ajustes al probar en todos los anchos:
  - Entre 1024 y 1599 px la columna empieza plegada y, al abrirla, va encima del contenido sin moverlo (Escape, un clic
    fuera o cambiar de pantalla la pliegan; no se recuerda). Desde 1600 px abierta empuja el contenido y se recuerda.
    Motivo: `.pagina-amplia` mide hasta 1568 px; con la columna abierta a 1280–1440 px la tabla de la bandeja de revisión
    desbordaba la página, el calendario de «Grupos» cortaba sus notas y los datos del grupo en «Aplicar el examen» pasaban
    a tres renglones. Con la columna plegada, el contenido empieza donde empezaba y crece a la derecha.
  - También empiezan plegadas las pantallas con su propia columna lateral: el paso a paso de «Grupos» y la ficha del grupo.
  - Con menos de 700 px de alto la columna no queda fija (regla del proyecto: nada fijo en pantallas bajas).
  - Las categorías son grupos (`role="group"`), no regiones: «Acreditaciones» repetía el nombre de una región (axe,
    landmark-unique). `<main>` dentro del marco: `width: 100%` y `min-inline-size: 0`.
  - `app/apd.js`, línea de datos (P187): el ancho disponible se medía restando dos veces el margen izquierdo; una línea que
    empieza más adentro (la cita de cotejo, ya con la columna) marcaba sus datos para partirse. Ahora se mide hasta el
    margen derecho de la página.
  - «Menú de pruebas» en «Asistencia», más angosto que la columna de la fotografía: no queda sobre «Sí» ni «No».
- De paso, lo que main ya traía en rojo desde la 0.99 (47 fallas en GitHub): los títulos del paso a paso de «Grupos» pasan
  de h4 a h3 (y el mes del calendario de h5 a h4) por el orden de encabezados (axe, heading-order); las 3 de «recorrido 390,
  sin desborde» ya no salen.
- Pruebas: `SOLO=menu` suma «menú lateral» a 390, 1280 y 1920 (fuera de `<main>`, categorías, iconos, globitos y su texto,
  plegar y recordar desde 1600 px, encima y sin mover el contenido a 1280, Revisar empieza plegado, facturación sin
  columna, «Menú» y Escape, axe). Se pusieron al día B4-05 (rasgo de la sección actual), encimados, cabecera compacta,
  directivo y configuración (orden y nombres del menú), «lo fijo» (la columna no cubre el contenido), P126 en una tabla
  que se desplaza (cuenta la orilla del marco) y la espera del menú (`state: 'attached'`).
- Resultado local: probar-sitio 3,506 comprobaciones; las 23 que fallaron se corrigieron y sus partes pasaron al volver a
  correrlas; acomodos (177 pantallas, 0), examen (180), revelado (71), lector y volumen (136) en verde.

## 2026-12-15 · Bloque 146 · «Crea tu cuenta» sin barra de pasos ni contraseña en el resumen

- Pedido de Liber (15/12/2026, con capturas): quitar la contraseña de «Revisa tus datos», mejoras generales a esa
  pantalla, quitar la barra de pasos de «Crea tu cuenta» y la bajada del primer paso de la solicitud.
- `cuenta.html`: sin `[data-barra]` ni su contenedor fijo; el módulo «pasos» funciona igual sin barra.
- `app/cuenta.js`: el resumen ya no lista la contraseña; el teléfono va con `APD.telefonoTexto`. Al recuperar o descartar
  el borrador se veían dos mensajes (la nota de arriba y el recuadro del núcleo, «Se descartó el borrador: el formulario
  empieza vacío.»): se queda sólo la nota.
- `app/apd.css`: el último dato del resumen sin raya inferior (con la de los botones se veían dos rayas y un hueco).
- `solicitud.html` / `app/solicitud.js`: la bajada del paso «Trámite» empieza vacía y oculta; sólo se llena y se ve al
  continuar o corregir una solicitud.
- `solicitud.html`, textos (fichas de Liber): bajada de «Documentos», «Sólo se aceptan archivos PDF de hasta 5 MB, un
  archivo por documento.»; el bloque «Tu factura» pasa a «Facturación» con la pregunta «¿A nombre de quién sale tu
  factura?» y una descripción en cada opción.
- `app/apd.css`: «Ya agregaste el archivo. Para cambiarlo, quítalo.» (`.arch-lleno` del módulo archivos) ya no se ve; el
  lector de pantalla lo sigue oyendo.
- `app/solicitud.js`, revisión de la solicitud: en «Archivo que subiste: …» el nombre del archivo original va en cursivas
  (Liber, 15/12/2026).
- Acuse de la solicitud sin «Lo que enviaste» (`solicitud.html`, `app/solicitud.js`; se quitan sus reglas de `app/apd.css`); el
  aviso del correo va antes de «Qué sigue».
- P226 (nuevo): catálogo de empresas a partir de las facturas históricas, sin personas físicas.
- P227 (nuevo): preguntar al área si en la cita de cotejo bastan los originales o también se piden copias.
- Pruebas: «Revisa y crea» comprueba el teléfono en grupos, que no aparezca «Contraseña», que no haya barra y que el
  último dato no lleve raya; el acuse comprueba que el formulario ya no se ve (antes, la barra).

## 2026-12-15 · Bloque 147 · Pantalla «Catálogos»: depurar empresas y carreras

- Pregunta de Liber (15/12/2026): cómo ir limpiando con el tiempo los catálogos abiertos de empresa y carrera (ortografía,
  espacios, repetidas). La base ya normalizaba (espacios, acentos, mayúsculas) pero no había dónde corregir, juntar ni
  ocultar. Ficha: «Hacerla ya, en otra rama».
- Base (`db/esquema.json` → `02-apd-tablas.sql`): `fusionada_en` en `apd.organizacion` y `apd.carrera` (la juntada no
  puede estar activa ni apuntarse a sí misma) y tabla `apd.catalogo_alias` (nombre normalizado → la que queda).
- Reglas (`03-apd-reglas.sql`): `apd.catalogo_destino`, `apd.carrera_de`, `apd.organizacion_de` (nombre, alias y
  `fusionada_en`); `apd.catalogo_cambio` (antes: sólo administración y con motivo; una juntada no cambia; se junta con una
  vigente del mismo catálogo y tipo; el nombre corregido no puede ser de otra) y `apd.catalogo_cambiado` (después, SECURITY
  DEFINER: alias, reapunta alias al juntar, vuelve a clasificar las solicitudes abiertas por carrera y deja la bitácora:
  corregir_nombre, juntar, ocultar, mostrar). `solicitud_perfil` usa `apd.carrera_de`. Permisos y vaciado al día.
- `probar-reglas`: diez casos «Catálogos:»; las funciones SECURITY DEFINER pasan de 7 a 8. `probar-base`: 552 de 552.
- Sitio: `catalogos.html` y `app/catalogos.js` (lista con solicitudes, «Sin clasificar», otros nombres y último cambio;
  buscar sin acentos; un formulario para los cuatro cambios); en el menú de Administración. `archivos-prueba.js` aplica los
  cambios con las mismas reglas; `perfil-academico.js` (`destinoDe`) y `apd.js` resuelven por alias y juntada; la solicitud
  ya no sugiere las ocultas ni las juntadas.
- Pruebas: parte `SOLO=catalogos` (teléfono y escritorio, y el directivo sólo consulta), menú de administración con
  «Catálogos», y la pantalla en las listas de escritorio, accesibilidad, revelado y estados.
## 2026-12-15 · Bloque 148 · «Cotejo» se llama «cotejo documental» en toda la plataforma

- Pedido de Liber (15/12/2026): donde diga «citas de cotejo», «Citas de cotejo documental»; donde diga sólo «cotejo»,
  «cotejo documental», en toda la plataforma.
- Se cambió todo texto que se ve: menú del personal, títulos y agenda de «Citas de cotejo documental», «Atender una cita
  de cotejo documental», «Terminar el cotejo documental», avisos y resultados de la cita, «Mis trámites», solicitud,
  datos de la cuenta, facturación, recorrido y menú de pruebas, correos (S5, T2 y la pausa), el documento imprimible
  «CITA DE COTEJO DOCUMENTAL», el nombre visible del perfil («Revisión y cotejo documental»), los mensajes de error de la
  base (`03-apd-reglas.sql`), el motivo de cierre por inasistencias y el nombre y la descripción de los parámetros
  (`04-apd-catalogos.sql`). «Cotejo de documentos» pasa a «cotejo documental» (sin repetir «documentos»).
- No cambian las claves internas (`cotejo.html`, `config-cotejo.js`, `revision_cotejo`, `cotejo_pausa`, momento y sección
  `cotejo`, `inasistencias_cotejo_maximas`), los `data-uso`, los comentarios ni el verbo «cotejar».
- Documentación viva al día: `docs/AVISOS-POR-CORREO.md` (S5, sección 3 y T2), `docs/DECISIONES.md`, `docs/pendientes.json`
  (32 textos; `PENDIENTES.md` y el tablero regenerados), `LEEME.md`, `docs/ETAPA-1-PANTALLAS.md`, `docs/ETAPA-2-PANTALLAS.md`,
  `docs/REGLAS.md` y `docs/DECISIONES-SIA.md`. La bitácora, las auditorías y las decisiones anteriores no se reescriben (registro); `datos/ficticios.json`,
  `datos/bitacora-ficticia.json` y `db/esquemas-formularios/` regenerados.
- Pruebas: las que buscaban el texto anterior se pusieron al día (mapa de la sede, menú por perfil, B4-05, pasos del
  cotejo, ajustes 25/10, recorrido y el cierre por segunda inasistencia en la base). Base 542/542; probar-sitio 3,227
  (las 46 que buscaban el texto viejo pasan al volver a correr sus partes); revelado 71, examen 169, lector, esquemas y
  acomodos (177 pantallas, 0) en verde.

## 2026-12-15 · Bloque 149 · Funciones y nombres de los perfiles del personal

- Liber pidió revisar qué hace cada perfil y cómo se llama. Inventario de los seis perfiles (menú, acciones, parámetros
  `perfiles_*`) y fichas con recomendación.
- Decisiones de Liber (15/12/2026):
  - La persona instructora ya no cancela acreditaciones. `perfiles_cancelan_acreditacion` = `directivo,administracion`
    (antes `instructor,directivo`, P201).
  - La administración del sistema puede hacerlo todo: además de lo que ya hacía, cancela acreditaciones y carga facturas
    (la base acepta `facturacion` o `administracion` en `factura_de_facturacion`; su menú suma «Facturación»).
  - Nombres que se leen en «Perfil:» y en el menú de pruebas: Atención de trámites (antes «Revisión y cotejo documental», bloque 148),
    Instructor(a), Coordinador(a) de capacitación (antes «Capacitación»), Directivo, Administración del sistema y
    Facturación. Las claves internas (`revision_cotejo`, `instructor`, `capacitacion`, …) no cambian.
- Datos ficticios: la acreditación cancelada el 03/12 la cancela ahora el directivo (antes un instructor).
- `facturacion.html` y `factura.html` leen `?perfil=` y lo conservan en sus enlaces.
- Pruebas: base (casos de cancelación con administración, instructor rechazado, administración carga factura) y
  concurrencia (5b, 5c, 7a-7d cancelan con administración); sitio (cancelación, directivo, menú por perfil y lateral).
- Ficha 3 (15/12/2026, 17:20 UTC): Liber eligió quitarle «Acreditaciones» a Instructor(a). Su menú queda en Asistencia y
  Aplicar el examen; en las pantallas de acreditaciones la persona instructora sólo consulta, como el directivo
  (`soloConsultaReposicion`), y la base rechaza que revise actas o entregue credenciales repuestas
  (`reposicion_solo_consulta`).
- Documentos al día: pendientes (P120 y P201), anteproyecto de lineamientos 0.13 (art. de quién determina la
  cancelación: sólo cargos directivos; la persona que administra la Plataforma la registra; las instructoras informan los
  hechos), DECISIONES y Mapa del trámite.
- Aviso del correo en pantalla: la dirección se parte en teléfono (`.correo-aviso strong`); a 390 px ensanchaba la página
  2 px en la CI («recorrido», pasos 3, 5 y 6).

## 2026-12-15 · Bloque 150 · Cuenta al final del menú del personal y «Mi perfil»

- Pedidos de Liber (15/12/2026), con maquetas por perfil antes de unir: icono de usuario junto al nombre, «Salir» y
  «Mi perfil»; después, sin botón «Mi perfil» (lo abre el icono), cuenta al final de la columna, sin botones con borde,
  textos en un renglón, flecha para plegar y menú plegado más ordenado. «Adelante» para unir y publicar.
- `app/personal.js` (`pintaSesion`): la cuenta (`.menu-pie-cuenta`: `a.menu-avatar` a `perfil-personal.html`, nombre,
  perfil y «Salir» como renglón) va al final; el «Salir» de la lista de secciones se quita. La columna mide
  `calc(100vh - arriba)` medido por JS para que la cuenta siempre se vea. `tooltipsMenu`: un solo globito de ayuda
  (`.menu-tip`, fijo) para el icono de usuario, la flecha y las secciones con el menú plegado; dice sólo el nombre.
  `pintaPendientesMenu` guarda el nombre sin la cifra en `data-tip`.
- `app/apd.css`: columna de 336 px sin cortes de renglón; flecha circular en el borde (`.menu-plegar`, fija); plegado de
  72 px con globitos pequeños y separadores entre grupos.
- `perfil-personal.html` y `app/perfil-personal.js` (nuevos): «Mi perfil», sólo consulta, con lo que puede hacer cada
  perfil. Si cambian las funciones de un perfil, actualizar la lista `PUEDE`.
- Pruebas: «Salir» ya no está en las listas de secciones; se comprueba la cuenta (icono a «Mi perfil», globito, sólo
  «Salir» como acción) y los nuevos anchos (abierto 320–350 px, plegado ≤ 76 px). La página nueva entra en accesibilidad,
  revelado y estados.

## 2026-12-15 · Bloque 151 · Bandeja «Solicitudes por revisar» y «Qué revisar» en cada documento

- Observaciones de Liber (15/12/2026, con captura de la bandeja): el buscador ofrecía buscar por expediente, que en este
  paso aún no existe; «1 documento corregido» salía como texto suelto y las demás señales como etiqueta; la recién enviada
  salía primero aunque el orden debe ser por espera; «Consultar un trámite» ya está en el menú lateral.
- `revision.html`: sin la lista de pestañas ni el panel «Consultar un trámite»; el título «Solicitudes por revisar (N)» se ve
  y lleva la cuenta (`app/revision.js`, `cuentaTitulo`). Ayuda del buscador: «Nombre, CURP o folio (APD-S-…)».
- `app/personal.js`: `porRevisar` ordena sólo por la fecha en que llegó a revisión (y por folio si empatan); `senales` da
  a «documentos corregidos» el tono informativo y ya no agrega «Archivos cargados en este navegador».
- «Documentos corregidos» sin el reloj (`senales` marca `sin-icono`; `app/revision.js` lo quita).
- `revisar.html`: la ayuda gris de cada documento pasa a una caja «Qué revisar» (`[data-que-revisar]`, lista); `app/revisar.js`
  le antepone lo que debe coincidir (`cotejarCon`), con el valor en su renglón, y calcula la fecha desde la que el
  comprobante de domicilio no pasa de tres meses (`[data-desde-tres-meses]`). Se retira la caja `.cotejar-con`.
- `app/lector-documentos.js` (`recuadroPersonal`): la línea de lo leído dice nombre, CURP y fecha de emisión; ya no RFC,
  régimen ni código postal; el mensaje sin avisos dice «el nombre, la CURP y la fecha coinciden».
- `app/apd.css`: desde 1280 px la persona va centrada arriba de los pasos, con la fotografía de 120 px; columnas de pasos
  264 px y decisión 456 px; las columnas de pasos y de la decisión se estiran hasta el borde de abajo del visor (también
  en el cotejo, que comparte el acomodo).
- Respuesta a Liber sobre las vueltas: `oportunidades_correccion` = 2 (Configuración), 20 días hábiles para cada corrección
  (`dias_habiles_correccion`): hasta tres vueltas; si en la tercera siguen las observaciones, la solicitud se cierra («Se
  agotaron las oportunidades de corrección»). Que el cotejo la regrese no gasta oportunidad.
- Pruebas: la recién enviada llega al final de la bandeja, sin señal de prueba; la bandeja no tiene pestañas, el título
  lleva la cuenta y las filas van en orden de llegada.

## 2026-12-15 · Bloque 152 · «Fecha de la cita» sin «Así queda la revisión» al lado

Pedido de Liber (15/12/2026, sobre maqueta): en «Revisar una solicitud», el paso «Fecha de la cita» repetía al lado la lista
«Así queda la revisión», que ya se vio en «Resultado».

- `revisar.html`: se retira la columna `aside.resumen-lateral` (`[data-resumen-lateral]`).
- `app/revisar.js`: la lista se pinta sólo en la tarjeta de «Resultado»; se retira `muestraResumenLateral`.
- `app/apd.css`: se retiran las reglas de `.resumen-lateral`; sin documento en el visor, el formulario ocupa también esa
  columna (en la cita, a todo lo ancho, como en «Resultado»).
- Prueba (escritorio A): en «Fecha de la cita» no aparece «Así queda la revisión»; en «Resultado» la lista sigue en la tarjeta.
- Limpieza: el bloque 151 subió por error un enlace `node_modules` al repositorio; se quita y `.gitignore` pasa de
  `node_modules/` a `node_modules` para que tampoco entre un enlace.
- Mapa del trámite, lista de correos y lineamientos sin cambios (sólo pantalla).

## 2026-12-16 · Bloque 153 · Barra lateral, bloque 1 de la migración al estándar: nombres y «Cerrar sesión»

Pedido de Liber (16/12/2026), primer bloque de la migración de la barra lateral del personal al estándar nuevo de SEDEMA,
en la rama `barra-lateral-estandar` (sin unir ni publicar hasta que él lo diga). Sólo texto y un color.

- `app/personal.js` (`pintaSesion`): «Aplicar el examen» → «Aplicación de examen»; «Consultar un trámite» → «Consulta de
  trámites» (directivo y perfil general); «Citas de cotejo documental» → «Cotejo documental»; «Grupos por asignar y
  confirmar» → «Grupos por confirmar» (capacitación y administración) y, en el directivo, «Grupos» → «Grupos por
  confirmar»; «Salir» → «Cerrar sesión» en la cuenta y en sus comentarios. Claves (`aplicar`, `ventanilla`, `citas`,
  `capacitacion`, `menu-cuenta-salir`, `salir`) sin cambio.
- `app/apd.css`: `.menu-cuenta-accion` de guinda a `var(--texto)` y su icono a `var(--gris)`, como las secciones. Los
  comentarios del menú que decían «Salir» dicen «Cerrar sesión». Tamaños e insignias sin cambio.
- Las pantallas se llaman como su entrada del menú (título de la pestaña y título visible): `aplicar.html`,
  `ventanilla.html`, `capacitacion.html` y `citas.html`; «← Cotejo documental» en `cotejo.html`; el regreso de la ficha del
  grupo para Capacitación (`grupo.js`); «Cerrar sesión» en `perfil-personal.html`. Textos que nombran esas pantallas:
  `asistencia.js` y `asistencia.html` (pase de lista en «Aplicación de examen»), `recorrido.js`, `revisar.js`, menú de pruebas
  (`pruebas.js`, `casos-prueba.js`) y comentarios de `revision.js`, `ventanilla.js`, `tramites.js` y `aplicar.js`.
- Se quedan igual a propósito: el botón de acción «Aplicar el examen» de la ficha del grupo (`grupo.js`, es un verbo de
  acción, no el nombre del menú); el «Salir» del menú de pruebas y del recorrido (salen del modo de prueba, no de la
  sesión) y el de las personas solicitantes (`apd.js`) y del examen; los registros históricos (bitácora, decisiones
  anteriores, auditorías, diagnóstico de escritorio) y los comentarios de sección de `apd.css`.
- Resultados (local, con axe y el estándar 1.8.0 fijado en la CI): lint, construir-sitio y probar-esquemas en verde;
  probar-sitio 3,551/3,551; revelado 73/73; acomodos 183 pantallas, 0; examen 180; volumen 136; lector, todo bien. El
  auditor da los mismos 421 hallazgos que `main` (comparado uno por uno; sólo cambia el nombre de la sección del
  directivo): son previos a este bloque y casi todos del menú plegado (texto oculto a la vista, flecha de 32 px).
- Pruebas: `probar-sitio.mjs` (menús esperados por perfil, directivo con «Grupos por confirmar», cuenta con
  «Cerrar sesión», título de «Consulta de trámites», B4-05 con «Cotejo documental», regreso de la ficha a «Grupos por
  confirmar» y los rótulos), `inventario-textos.mjs` y `.py`, `estados-sitio.mjs`, `probar-revelado.mjs`,
  `probar-volumen.mjs`. `docs/ETAPA-2-PANTALLAS.md`: nombres de las pantallas en la tabla.
- Mapa del trámite, lista de correos y lineamientos: sin cambios en este bloque (no se publica). Al publicar, revisar los
  nombres de pantalla del Mapa. `docs/textos/` (inventario generado) no se regeneró aquí: ya venía atrasado de bloques
  anteriores y regenerarlo mezclaría esos cambios con éste.
- Ajuste de Liber (16/12/2026, después de ver el primer diff): «Cotejo documental» en lugar de «Citas de cotejo» (respeta
  la decisión del 15/12 y hace par con «Revisión documental») y «Grupos por confirmar» en lugar de «Asignación de grupos»
  (nombra el estado: sirve a Capacitación y al directivo). La leyenda de la tabla de citas y el grupo de horario de
  Configuración siguen diciendo «Citas de cotejo documental»: describen citas, no nombran la pantalla.
## 2026-12-16 · Bloque 154 · Agenda de citas con «Hoy» y próximos días

Pedido de Liber (16/12/2026, sobre maqueta): la pantalla de citas de cotejo documental se queda como agenda del día (no una
tabla con todas las citas), con lo que le faltaba para operar y planear.

- `citas.html`: botón «Hoy» entre «Día siguiente» e «Ir a una fecha» (inactivo con `aria-disabled` si ya se ve hoy);
  etiqueta «Hoy», «Mañana», «Ayer» o «Día pasado» junto a la fecha; franja `nav[data-semana]` con hoy y los cinco días
  hábiles siguientes, cada uno con sus citas por atender (también los días sin citas, para que se vea el hueco).
- `app/citas.js`: dentro de cada día, primero las citas por atender y abajo, atenuadas, las que ya tienen resultado; el
  aviso de citas de días anteriores sin registrar sube arriba de la franja.
- `app/apd.css`: franja de botones compactos de dos renglones (44 px de alto como mínimo); en teléfono, la franja en tres
  columnas y los botones del día dos y dos. Los botones del día usan `.btn-chico` (Liber: «están muy grandes»).
- Por qué la agenda abría en el 15/12: en la versión de prueba «hoy» es la fecha simulada (09/12); el día visto queda en
  la dirección (`?dia=`), y volver de «Ver la cita» lleva al día de esa cita. «Hoy» regresa al día actual.
- Pruebas (foco y accesibilidad): franja con hoy y cinco días hábiles, «Hoy» inactivo al abrir y activo en otro día, la
  cuenta de la franja coincide con las por atender del día, «Hoy» regresa y el orden por atender primero.
- Capturas: `maquetas/agenda-citas/capturas.mjs` (antes y después, teléfono y escritorio).
- Mapa del trámite, lista de correos y lineamientos sin cambios (sólo pantalla).
## 2026-12-16 · Bloque 155 · Cotejo sin «¿La persona está aquí?»

Pedido de Liber (16/12/2026, sobre maqueta): en «¿Es la persona?» sobraba la primera pregunta; basta «¿Es la misma persona
de la fotografía y de la identificación?».

- `cotejo.html`: el campo `se_presento` se queda oculto y con «sí» de entrada (el esquema no cambia); el paso abre en la
  fotografía y la pregunta de identidad. «No se presentó» pasa a ser un botón secundario del paso, junto a «Cotejar los
  documentos».
- `app/cotejo.js`: el botón marca la inasistencia y lleva a «Resultado» (cita nueva o cierre, como antes); «Atrás» desde
  «Resultado» vuelve a contar a la persona como presente.
- Acomodo: «Sí, es la persona» y «No es la persona» van lado a lado (como la pregunta de llegada) y, de 1024 a 1279 px, la
  fotografía es algo menor, para que el botón del paso siga a la vista a 768 px de alto. A 390 px el paso mide 2,249 px
  (nuevo punto de comparación de la prueba «como en la 0.70»).
- Pruebas: dejan de marcar «Sí, está aquí»; la inasistencia se registra con el botón (también con el teclado). Se agrega
  que el paso abre sin la pregunta de llegada. `app/recorrido.js` y `probar-lector` tampoco la marcan.
- Capturas: `maquetas/cotejo-sin-llegada/capturas.mjs`.
- Mapa del trámite, lista de correos y lineamientos sin cambios (sólo pantalla; las reglas de inasistencia no cambian).

## 2026-12-16 · Bloque 156 · Barra lateral, bloque 2 de la migración al estándar: colores de las insignias

Pedido de Liber (16/12/2026), en la rama `barra-lateral-estandar`; Liber pidió unirlo y publicarlo en la ficha del 16/12/2026. Nombres,
tamaños y «Ayuda» sin cambio.

- `app/apd.css`: `.menu-cifra` en ámbar de pendiente (fondo y borde `--pend-bg`, número `--pend-txt`);
  `.menu-cifra-urgente` en `--pend` con número blanco (antes guinda); en la columna plegada, la insignia no urgente pasa de
  gris con número blanco a `--pend-bg` con `--pend-txt`, y su borde de 2 px pasa de blanco a `--pend` (ficha de Liber del
  16/12/2026: con el borde blanco la forma quedaba en 1.11:1). Nueva `.menu-aviso` después de
  `.menu-nombre` (bloque, `--t-xs`, negritas, `--pend`). Comentario del globito al día.
- `app/personal.js`: `pendientesMenu` agrega a la fila `revision` un cuarto elemento, el aviso visible («N atrasadas» o
  vacío); `pintaPendientesMenu` toma el nombre de la sección del primer nodo de texto de `.menu-nombre` para `data-tip`,
  quita un `.menu-aviso` previo y, si hay aviso, agrega `<span class="menu-aviso" aria-hidden="true">` al final de
  `.menu-nombre`. El lector ya lo oye en el texto oculto del globito.
- Contraste medido en pantalla con Playwright (colores calculados): `--pend-txt`/`--pend-bg` 7.28:1; blanco/`--pend`
  6.39:1; `--pend`/blanco 6.39:1; `--pend`/`--guinda-cl` 5.73:1; plegada, número 7.28:1 y urgente 6.39:1; con el borde blanco pedido,
  la forma de la insignia plegada no urgente quedaba en 1.11:1 contra él y contra la columna; con el borde `--pend` que
  eligió Liber, el borde contra la columna da 6.39:1 y el relleno contra el borde 5.77:1. `pares-contraste.json` es del estándar, no de este proyecto: no se agregó.
- Pruebas: `probar-sitio.mjs` comprueba el aviso («N atrasadas», oculto al lector, tooltip sólo con el nombre) y lee el
  nombre de la sección del primer nodo de texto donde antes tomaba todo `.menu-nombre`. Resultados (local, con axe):
  lint en verde; probar-sitio 3,554/3,554; revelado 73/73; acomodos 183 pantallas, 0; volumen 136. Auditor: los mismos
  421 hallazgos que `main` (378 texto recortado, 36 controles de menos de 44 px, 6 botones sin efecto, 1 encimado).
- Mapa del trámite, lista de correos y lineamientos: sin cambios (sólo color y un aviso del menú).

## 2026-12-17 · Bloque 157 · «Grupos» en un solo lugar

Pedido de Liber (16/12/2026): el módulo de grupos era confuso (botones repetidos, restos de versiones, no se sabía por
dónde empezar). Análisis en el hilo («ANALISIS-GRUPOS-2026-12-16.md» en los archivos del proyecto), cuatro fichas con
recomendación (elegidas las cuatro recomendadas) y maqueta sobre las pantallas reales aprobada («sí, así me gusta»).

- **Una sola entrada «Grupos»** para todos los perfiles (`personal.js`, `pintaSesion`): Capacitación y el directivo ya no
  entran a «Grupos por confirmar»; la administración ya no tiene dos entradas. El globito cuenta, para Capacitación, los
  grupos por asignar o confirmar. `capacitacion.js` sólo lleva a `grupos.html?perfil=` (un enlace guardado sigue
  funcionando). Nuevo `APD_PERSONAL.conPerfil(href, perfil)`.
- **`grupos.html` según el perfil** (`grupos.js`): quien arma (revisión y cotejo, administración) ve las personas por curso,
  «Nuevo grupo» y la tabla; Capacitación y el directivo, sólo la tabla, y nunca el paso a paso. Las tarjetas por curso
  sólo cuentan personas; sin la lista de grupos ni «Nuevo grupo de este curso». La tabla lleva la columna «Lo que sigue»
  con **un solo botón**: «Elegir la semana», «Agregar personas», «Asignar instructor», «Confirmar» o «Ver» con quién sigue.
  Se quita «Completar con las N que más esperan» (y su `irConAviso`; `agrega` se queda para «Agregarlas a su grupo»).
- **Pantalla corta** para un grupo que ya existe (`?grupo=…&paso=3` «Agregar personas»; `&paso=2` «Elegir/Cambiar la
  semana»): sin barra de pasos ni panel «Grupo en preparación» (`.arm-corto` en `apd.css`), «Guardar» o «Guardar la
  semana» guardan desde ahí (pasan a «Confirmar» sin foco y envían). «Guardar la semana» sin elegirla la pide; al cambiar
  la semana no se agrega a nadie. Se quitan «Armar un grupo nuevo en su lugar» y la dirección `?fijo=1`.
- **Los enlaces conservan `?perfil=`** (fichas, «Nuevo grupo», «Volver», tras crear o guardar, y el regreso de la ficha):
  la administración ya no se vuelve revisión y cotejo al abrir una ficha desde «Grupos».
- El aviso del paso 1 de «Nuevo grupo» ordena los grupos abiertos del que está más cerca del mínimo al más lejano.
- Pruebas (`probar-sitio.mjs`): paso a paso, caminos de grupos, coherencia de contexto, programar, «romper» F3 M1/M3/B10,
  P131, menú por perfil y menú de pruebas, `probar-volumen` (un solo botón por grupo), ajustes del 25/10 (Capacitación), cifras de grupos y perfil directivo, adaptados
  a lo anterior; `estados-sitio`, `probar-revelado` e `inventario-textos` apuntan a `grupos.html?perfil=`. `capacitacion.html`
  queda como página que lleva a «Grupos» (sin tablas). Para el directivo, la bajada de «Grupos» dice «Sólo consulta».
  `DECISIONES.md` y `ETAPA-2-PANTALLAS.md` al día.
- Mapa del trámite: Capacitación y el directivo entran a «Grupos» (perfiles y pantallas). Lista de correos, pendientes y
  lineamientos sin cambios (no cambia quién hace qué, sólo dónde se hace).

## 2026-12-16 · Bloque 158 · Barra lateral, bloque 1B de la migración al estándar: «Ayuda»

Pedido de Liber (16/12/2026), en la rama `barra-lateral-estandar` (sin PR ni publicar hasta que él lo diga).

- Primero, sin cambiar comportamiento: la lista de secciones de `pintaSesion` pasa a una función pura,
  `seccionesDelPerfil(perfil)` (`app/personal.js`), con `enlaceDelPerfil(href, perfil)` para conservar el perfil de la
  prueba en los enlaces (también el de «Mi perfil»). Las pruebas del sitio sobre ese cambio solo: 3,559/3,560; la única falla, de limpieza, era la
  función exportada que todavía no usaba nadie (la usa «Ayuda»).
- `ICONOS_MENU.ayuda` (interrogación en un círculo) y `CATEGORIAS_MENU` con `['Sistema', ['ayuda']]` al final.
  `pintaSesion` decide si hay columna con las secciones del perfil sin «Ayuda» y pinta `todas` (las del perfil más
  «Ayuda»): en columna, «Ayuda» va en el grupo «Sistema»; en facturación sigue el renglón sin columna, con «Ayuda» como
  segundo enlace.
- `sitio/ayuda.html` + `app/ayuda.js`, con el marco de las pantallas del personal: título «Ayuda» (h2 `titulo-paso`,
  como las demás: el h1 de todas es el nombre del sitio), una línea por sección del perfil con su enlace y en el orden
  del menú (`seccionesDelPerfil`, `CATEGORIAS_MENU` y `descripcionDe`, que lee `DESCRIPCIONES_MENU`), y «Soporte» con
  «[contacto de soporte: __]», sin datos inventados. Las descripciones se escribieron comprobando cada pantalla (título,
  bajada y lo que hace cada perfil en ella); «Grupos», «Acreditaciones» y «Configuración» llevan una línea por perfil.
- Pruebas: menú por perfil con «Ayuda» al final y, en «Ayuda», las secciones del menú con sus enlaces, el grupo
  «Sistema», «Soporte» sin datos y facturación sin columna; categorías de administración con «Sistema»; 32 páginas en la
  política de contenido; `ayuda.html` en axe, en los estados del auditor y en revelado. Resultados (local, con axe): lint en verde; probar-sitio
  3,589/3,591 en la corrida completa, con las 2 del directivo que esperaban su menú sin «Ayuda» ya ajustadas (SOLO=directivo
  45/45; SOLO=menu 136/136 después del último cambio); revelado 74/74; acomodos 189 pantallas, 0; volumen 136. Auditor:
  fuera de «Ayuda», los mismos hallazgos previos más 72 del mismo patrón del menú plegado («Sistema» y «Ayuda» ocultos a
  la vista en cada pantalla); en «Ayuda», además de ese patrón, los enlaces de las secciones medían 19 px de alto
  (objetivo chico): ahora miden 44 px.
- Pendiente: a quién pide soporte el personal (teléfono, correo o área). Mapa del trámite, lista de correos y
  lineamientos sin cambios (no cambia quién hace qué).

## 2026-12-17 · Bloque 159 · Barra lateral, bloque 3 de la migración al estándar: tamaños y repeticiones

Pedido de Liber (17/12/2026), en la rama `barra-lateral-estandar` (sin PR ni publicar hasta que él lo diga). Sin
cambios de nombres, colores ni anchos.

- `app/apd.css`: la flechita para plegar y mostrar el menú (computadora) pasa de `--e-7` (32 px) a `--objetivo-min`
  (44 px) de ancho y alto, centrada en el borde: abierta en `calc(var(--ancho-menu) - var(--objetivo-min) / 2)` y
  plegada en `calc(var(--ancho-menu-plegado) - var(--objetivo-min) / 2)`. La primera sección plegada empieza en
  `calc(var(--e-5) + var(--objetivo-min) + var(--e-2))` para no quedar debajo. Se quita la regla que bajaba a 40 px
  (`--e-8`) el icono de «Mi perfil» con el menú plegado: queda en 44 × 44.
- `app/personal.js`: «Cerrar sesión» ya no lleva `title` (repetía su texto) y «Mi perfil» se nombra sólo con
  `aria-label` (fuera `aria-describedby` y el texto oculto `menu-tip-perfil`, que decían lo mismo). El globo que se ve
  al pasar el cursor o llegar con el teclado sigue saliendo en los dos (lo arma `tooltipsMenu` con el `aria-label` o el
  texto del enlace).
- Mediciones (Playwright, 15 pantallas del personal y varios perfiles, a 1024, 1280 y 1700 px, abierta y plegada):
  todos los enlaces y botones de la barra miden 44 × 44 px o más. Flechita: abierta de x 314 a 358 (borde en 336),
  plegada de 46 a 90 (borde en 68), siempre en y 166–210. No tapa ningún texto, icono ni insignia de la barra. Sobre la
  pantalla: plegada y abierta a 1700 px no tapa nada; abierta entre 1024 y 1599 px (la columna va encima del contenido)
  sale 22 px sobre el contenido junto al borde (antes 16), donde la columna abierta ya tapa lo demás.
- Pruebas: la del menú por perfil comprueba que «Mi perfil» no tenga descripción ni texto oculto repetidos y que
  «Cerrar sesión» no lleve `title`. Resultados (local, con axe): lint en verde; probar-sitio 3,591/3,591; revelado
  74/74; acomodos 189 pantallas, 0.
- Auditor, comparado con el de la 0.113 corrido el mismo día: 468 hallazgos contra 505; la diferencia son los 37
  «control de menos de 44 px de alto» de la flechita (medía 32 × 32), que ya no salen. Ningún hallazgo nuevo.
- Mapa del trámite, lista de correos, pendientes y lineamientos sin cambios (sólo tamaños de la barra).

## 2026-12-17 · Bloque 160 · Barra lateral, bloque 4 de la migración al estándar: ancho de la barra

Pedido de Liber (17/12/2026), en la rama `barra-lateral-estandar` (sin PR ni publicar hasta que él lo diga). Sin
cambios de nombres, colores ni tamaños de controles.

- `app/apd.css`: se borra el bloque «Textos del menú en un solo renglón» del 15/12/2026 (`--ancho-menu` a
  `calc(var(--e-11) * 3.5)`, 336 px, y `white-space: nowrap` en `.menu-nombre`, `.sesion-nombre`, `.sesion-perfil` y
  `.menu-cuenta-texto`; estaba en las líneas 1485–1488, no en 605–608). La columna abierta queda en el valor base,
  `calc(var(--e-11) * 2.75)` = 264 px. Plegada, `--ancho-menu-plegado` pasa de `calc(var(--e-9) + var(--e-5))` (68 px,
  aunque el comentario decía 72) a `calc(var(--e-9) + var(--e-6))` = 72 px, y el comentario lo dice.
- Mediciones (Playwright, administración, 9 pantallas con columna, a 1024, 1280 y 1700 px, abierta y plegada): la
  columna mide 264 px abierta y 72 plegada en todas; ningún texto de la barra se corta, lleva puntos suspensivos ni se
  sale de la columna. Pasan a dos renglones (abierta): «Revisión documental» (con su globito y «1 atrasada»), «Alberto
  Ejemplo Administrador» y «Perfil: administración del sistema». En los demás perfiles, a 1280: revisión y cotejo,
  «Revisión documental»; Capacitación, su nombre y «Perfil: coordinador(a) de capacitación»; instructor y directivo,
  ninguno. Antes, con 336 px, ninguno. La flechita sigue centrada en el borde (abierta 242–286, plegada 50–94) sin tapar
  textos de la barra.
- A 390 px no cambia nada (esas reglas sólo valían desde 1024): menú desplegado sin desborde ni textos recortados.
  Tablas de bandeja a 1280 (empiezan plegadas): 1065 px de ancho (antes 1069), sin desborde ni celdas recortadas.
  Previo, no de este bloque: a 1024 px la tabla de «Solicitudes por revisar» ya desbordaba la página (1041 px; ahora
  1045 por los 4 px de la columna plegada).
- Pruebas: la del menú lateral a 1920 px espera la columna abierta entre 256 y 272 px (antes 320–350). Resultados
  (local, con axe): lint en verde; probar-sitio 3,589/3,591 en la corrida completa: una, la del ancho, ya ajustada
  (SOLO=menu 136/136), y otra, `RenderingCancelledException` del visor en «Revisar», la intermitente ya conocida
  (SOLO=principal 447/447 al repetir); revelado 74/74; acomodos 189 pantallas, 0.
- Auditor: los mismos 468 hallazgos que la 0.114 (comparados uno por uno: ninguno nuevo ni ninguno menos).
- Mapa del trámite, lista de correos, pendientes y lineamientos sin cambios (sólo el ancho de la barra).

## 2026-12-17 · Bloque 161 · Contacto de soporte en «Ayuda» y bandeja sin desborde a 1024 px

Pedido de Liber (17/12/2026), después del bloque 4 de la barra lateral.

- «Ayuda» → «Soporte»: el marcador «[contacto de soporte: __]» se cambia por el correo que dio Liber,
  soporte.sedema.cdmx@gmail.com, como enlace de correo («Si algo no funciona o tiene una duda sobre la plataforma,
  escriba a …»). La prueba de «Ayuda» por perfil comprueba ese texto y el enlace.
- A 1024 px, «Solicitudes por revisar» ensanchaba la página a 1045 px (1041 antes del bloque 4). La tabla sí se
  desplazaba dentro de su marco (`.tabla-marco`, `overflow-x: auto`, del módulo de tabla del estándar), pero un texto
  sólo para el lector dentro de una celda (posición absoluta) se medía contra la página y quedaba fuera del marco. En
  `app/apd.css`, `.tabla-marco { position: relative; }`: ese texto se queda dentro y se recorta con la tabla. Revisadas
  16 pantallas del personal a 1024, 1100, 1280, 1440 y 1700 px: ninguna se desborda. Nueva parte de pruebas, «menú
  lateral a 1024», que sin el arreglo falla (la bandeja «empieza plegada y nada se desborda»).
- Para el estándar: el módulo de tabla (`formkit/modulos/tabla/tabla.css`) no da `position: relative` a `.tabla-marco`;
  cualquier proyecto con textos sólo para el lector en celdas de una tabla desplazable puede ensanchar su página.
- Resultados (local, con axe, sobre la 0.115): lint en verde; probar-sitio 3,603/3,603; revelado 74/74; acomodos 189
  pantallas, 0; auditor: los mismos 468 hallazgos que la 0.115, ninguno nuevo. Mapa del trámite, lista de correos,
  pendientes y lineamientos sin cambios.
## 2026-12-17 · Bloque 162 · «Grupos»: completar antes de abrir

- Liber: en «Grupos» no quedaba claro si ya había grupos abiertos que necesitan personas, «que sería lo primero antes de
  abrir un nuevo grupo». En la 0.114 los grupos que reciben personas estaban hasta abajo, en una pestaña, y lo más
  visible era «Nuevo grupo». Eligió en ficha «Arriba y Nuevo grupo secundario».
- `grupos.html`: «Grupos por completar» (`#programados`, sin pestaña) va primero; luego los cuatro cursos; luego «Otros
  grupos» con las pestañas «En curso» y «Terminados». Para Capacitación y el directivo, el título es «Grupos que reciben
  personas».
- `grupos.js`: «Nuevo grupo» cambia a `btn-secundario` mientras haya un grupo con lugares; la tarjeta de cada curso dice
  «N grupos de este curso tienen X lugares libres: complétalos primero» con enlace a la tabla. El aviso de lo recién
  hecho abre la pestaña sólo si el grupo está en «En curso».
- Pruebas: `aProgramados` ya no busca la pestaña «Reciben personas»; escritorio B revisa el orden, el botón secundario y
  el enlace del curso. SOLO=grupos 386, escritorio-b 108, menu 132 en verde.
- Mapa del trámite sin cambios (sólo pantalla).

## 2026-12-17 · Bloque 163 · No se abre otro grupo combinado mientras uno del curso tenga lugares

- Liber: «¿no sería bueno que no te deje armar otro grupo si todavía hay espacios en un grupo ya abierto?», por tipo de
  curso. Eligió en ficha «Impedir, salvo de organización», precisando que sólo las dependencias de gobierno tienen grupo
  propio (ya era la regla `grupo_propio_sin_gobierno` del 25/10/2026). Cambia la decisión del 14/12 sólo entre combinados.
- Base (`db/apd/03-apd-reglas.sql`, `apd.grupo_alta`): regla `combinado_con_lugares`, con candado por curso para dos que
  arman a la vez. Los grupos ficticios son de antes de la regla (poda nueva conserva APD-G-2026-004 y 005 abiertos): se
  cargan con `apd.historial_previo`, sólo en el entorno de pruebas (`herramientas/ficticios.mjs`).
- Simulación (`archivos-prueba.js`): el «crear» de un combinado con otro abierto del curso no se aplica, como la base.
- Pantalla (`grupos.js`): en el paso 1, aviso «Primero complete el grupo combinado de este curso» con los grupos abiertos;
  en el paso 3, «Combinado» no pasa y dice el folio y los lugares libres; al guardar, si otra pestaña abrió el combinado
  mientras tanto, lo dice con su folio.
- Pruebas: reglas 557 (3 casos nuevos: se rechaza, gobierno y otro curso sí, lleno sí), concurrencia 30 (2f con poda
  renovación). En el sitio, los recorridos que creaban otro combinado de poda nueva prueban ahora el alto y siguen con
  dictaminador nueva (paso a paso, programar, fechas, F3 A1/M5/M6, vistas del paso 4, Capacitación, bloque 6, escritorio B).
- Recorrido del trámite (`recorrido.js`), paso 8 «Ponla en un grupo»: si el curso tiene un combinado con lugares, pide
  «Agregar personas» en ese grupo (el de semana más próxima) y «Hacerlo por mí» lo hace; si no, se arma uno como antes.
- Mapa del trámite: regla nueva.

## 2026-12-18 · Bloque 164 · Hallazgos del estándar revisados contra la 1.8.0 y propuesta para la 1.9.0

- Liber pidió poner el proyecto al día con el estándar. Ya lo estaba: usa formularios 1.8.0 (`0deb341`, bloque 122), la
  última versión; `construir-sitio` sobre el estándar de hoy (`1b080db`, sólo suma `barra-lateral/`) no cambia nada.
- Los 29 hallazgos del grupo «Estándar de formularios» se revisaron contra el código de la 1.8.0 (casi todos se habían
  visto por última vez en la 1.5.1). Ya resueltos y pasados a «Resueltos»: P177, P179, P180, P183, P184 y P185. Resueltos
  en parte, con nota en su pendiente: P152 (ya la tenía), P154, P157, P158, P174 y P182. Siguen abiertos 15 y quedan 2
  propuestas de pieza nueva (P191, P192).
- Ningún rodeo se quita: el de P179 (foco al primer campo en `app/cuenta.js` y `app/solicitud.js`) sigue haciendo falta
  porque «Crea tu cuenta» oculta el aviso del núcleo (15/12) y la solicitud prefiere el primer campo; sólo se corrigieron
  sus comentarios. P177/P180 y P184 tienen criterios propios del proyecto (sin `.barra-fija`, dos formas de fecha).
- Liber eligió en ficha «Cerrar los 6 y empezar la 1.9.0»: la propuesta queda en `docs/PROPUESTA-ESTANDAR-1.9.0.md`
  (bloques A, B y C); el bloque A se hace en `estandares-sia`.
- Sin cambio de pantalla ni de versión de prueba. Mapa del trámite, correos, DECISIONES y lineamientos sin cambios.

## 2026-12-19 · Bloque 165 · Estándar de formularios 1.9.1: la propuesta del proyecto, ya en el estándar

- Liber dijo «si» a seguir con el bloque C de la propuesta y unir el PR #3 de `estandares-sia`. El estándar quedó en la
  1.9.0 (bloques A, B y C, `9ba2254`) y, al adoptarla aquí, salieron dos fallas que se corrigieron en la 1.9.1 (PR #4,
  `2b74058`): el servidor aplicaba otro total que el navegador a un campo de un archivo (P154) y «Atrás» tras descartar
  el borrador después de recargar no cambiaba nada (P221, la prueba B6-03 lo detectó).
- `sitio/formkit/` es la copia de la 1.9.1; GitHub la construye con el commit `2b74058` (LEEME y `pruebas.yml`).
- Rodeos quitados: el pegado de CURP, RFC, folio fiscal y fecha (`app/apd.js`; el autocompletado de la fecha se queda),
  el PDF con contraseña al cargar (el envío simulado lo sigue repitiendo), `APD.formatoEnCombos`, el ResizeObserver de la
  línea de datos y su regla, el silencio del visor en `revisar.js` y `cotejo.js`, el anuncio único de «Borrador guardado»
  y el rodeo del historial en `solicitud.js`, el marcador de posición, `.tabla-marco` y la etiqueta atrasada en
  `app/apd.css`, `data-total-mb` en material de estudio y el filtro de «Worker was terminated» de las pruebas (P220: el
  sitio completo sin filtro no lo registró).
- Textos: «numero-acreditacion» declara su `limpiaPegado`; el PDF con contraseña conserva su mensaje (tú y usted); la
  carrera que no está en la lista dice «Usar «…» (no está en la lista; la Secretaría la revisa)» (comboUsar, P225).
- Pruebas ajustadas: copia 1.9.1, PDF con contraseña en la lista del campo, P134 con la línea de datos nueva y el combo
  de la carrera.
- Pendientes: 21 a «Resueltos» (P152, P154-P158, P166, P173-P176, P178, P181, P182, P186-P188, P191, P220, P221, P225).
  P153 queda por el foco al cargar un archivo; P192 queda como adoptar `.btn-compacto` (cambio de pantalla, con capturas).
- Cambio de pantalla: Roboto semi negrita en 600 (antes se pintaba en 700), bajadas a 16 px y el combo de la carrera.
  Capturas antes y después en `/mnt/project-files/estandar-1.9.0/capturas/`. Mapa del trámite, correos y lineamientos
  sin cambios.

## 2026-12-19 · Bloque 166 · Revisar y Cotejo sin franja arriba; «¿Qué debe corregir?»

Pedido de Liber (19/12/2026, fichas y capturas): la franja de arriba repetía lo que ya está en el menú (el regreso) o lo
que siempre dice lo mismo mientras se revisa (el estado); y la ayuda de la observación no se entendía.

- `app/personal.js`: `franjaEnColumna(lado, nodos)`. Desde 1280 px y con la barra de pasos a la vista, mueve a la columna
  de los pasos (`.persona-lateral-caso`, debajo de la persona) la cabeza de la solicitud, la etiqueta de la última
  oportunidad y «Datos de la persona»; al ocultarse la barra (al registrar) o debajo de 1280 px, los regresa a la franja.
- `app/revisar.js` y `app/cotejo.js`: lo llaman con `personaLateral`.
- `app/apd.css`: con la barra a la vista, desde 1280 px la franja no se muestra, `--alto-franja` vale 0 y la rejilla queda
  sin su renglón; estilos de `.persona-lateral-caso` (centrado, datos con la etiqueta arriba, plegable en la columna).
  Motivos frecuentes de 32 px desde 1024 px con mouse (`hover: hover`).
- `herramientas/construir-sitio.mjs`: «¿Qué debe corregir?» y ayuda con ejemplo por documento (`EJEMPLO_OBSERVACION`).
- Fecha de la cita (Revisar y cotejo): pendiente P228 en amarillo junto a la regla de días y plazo; sin la línea de la
  sede; `pintaCargaCitas` dice «Ese día todavía no hay citas» o «Ese día hay N citas; a las HH:MM, ninguna|N».
  Explicado a Liber que hoy no hay cupo por horario (P69 abierto); ficha de cómo controlarlo.
- Pruebas: escritorio A toma como contexto la columna de la persona cuando no hay franja; motivos más bajos con
  `.chips-fijos > .chip` (no repite la regla del estándar, sólo cambia la altura en computadora).
- Mapa del trámite, lista de correos y lineamientos sin cambios (sólo pantalla).

## 2026-12-19 · Bloque 167 · Avisos de la cita a todo lo ancho

Reporte de Liber (19/12/2026, captura de «Es su segunda cita»): en varias pantallas el recuadro amarillo del aviso se
veía cortado, a media columna, sobre un formulario a todo lo ancho.

- Causa: desde 1024 px los avisos de la cita (`.avisos-escritorio`: segunda cita, pausa, última oportunidad, revisiones
  anteriores) van en la celda `notas` de la rejilla de «Revisar una solicitud» y «Cita de cotejo documental», que es la
  columna de la decisión. Cuando no hay documento en el visor (paso «¿Es la persona?», cita que todavía no es hoy), el
  formulario y la cita futura ocupaban también la columna del visor (regla general 11), pero los avisos no.
- `app/apd.css`: sin visor abierto, los avisos van al mismo ancho que lo que tienen debajo: de 1024 a 1279 px, toda la
  fila (también la cita futura y «Cargando…», que se quedaban en la primera columna); desde 1280 px, de la decisión al
  borde derecho, y toda la fila con la cita futura. Con el visor abierto siguen en la columna de la decisión.
- `herramientas/revisar-acomodos.mjs` (`npm run acomodos`): revisión nueva «aviso-cortado» (en una rejilla, un aviso más
  angosto que lo que tiene debajo; cuenta las celdas dentro de `display: contents`) y dos estados nuevos, la cita con
  «Es su segunda cita» antes del día y al atenderla. Con el CSS anterior encuentra 4; con el nuevo, 0 en 195 pantallas.
- Mapa del trámite, lista de correos y lineamientos sin cambios (sólo pantalla).

## 2026-12-19 · Bloque 168 · El menú lateral ya no queda debajo de la página

Reporte de Liber (19/12/2026): al plegar y desplegar el menú lateral, cosas de la pantalla principal se veían encima,
como si el menú quedara atrás.

- Causa: entre 1024 y 1599 px la columna abierta va encima del contenido con `z-index: var(--z-barra)`, el mismo de lo
  fijo de la página (`.franja-fija` de «Revisar una solicitud» y de la cita de cotejo, `.barra-acciones-fija`). Al ir
  después en el documento, la franja quedaba encima del menú abierto y tapaba la flechita de plegar (no se podía hacer
  clic). En las demás pantallas la columna, fija con `position: sticky`, quedaba en el nivel 0.
- `app/apd.css`: la columna del menú (en todos sus modos) va en `z-barra + 1`, por encima de lo fijo de la página; el
  botón «Menú de pruebas», que se pone sobre el pie de la columna, en `z-barra + 2`. Los diálogos siguen arriba.
- `herramientas/probar-sitio.mjs` (`SOLO=menu`): parte nueva «menú sin encimados» a 1024, 1280 y 1680 px: en 8
  pantallas del personal, con la página bajada, pliega y despliega tres veces y revisa con `elementFromPoint` que nada de
  la página quede encima de la columna ni de la flechita. Con el CSS anterior se detiene (la flechita no recibe el clic).
- Mapa del trámite, lista de correos y lineamientos sin cambios (sólo pantalla).

## 2026-12-19 · Bloque 169 · Cupo por horario en las citas de cotejo documental

Decisión de Liber (19/12/2026, ficha «¿Cómo controlamos cuántas citas de cotejo caben?», opción «Cupo por horario», y
visto bueno de las maquetas): hasta ahora la plataforma sólo decía cuántas citas había ese día; ahora controla el cupo.

- Base (`db/apd/04-apd-catalogos.sql`): parámetro nuevo `citas_por_horario` = 2 (nivel A, apartado «cotejo», entero),
  «Citas de cotejo documental por horario». `db/apd/03-apd-reglas.sql`: el valor va de 1 a 50 (`parametro_forma`); al
  fijar `cita_en`, con un candado por horario (`pg_advisory_xact_lock`), se cuentan las citas abiertas de ese horario de
  otras solicitudes y, si ya están todas, `cita_horario_lleno`.
- `sitio/revisar.html` y `sitio/cotejo.html`: la hora deja de ser una lista desplegable y pasa a opciones del estándar
  (`.opcion-corta`, un botón por horario, en `.opciones-horario`), debajo de la fecha; la ayuda dice cuántas caben y el
  pendiente P69 en amarillo.
- `app/personal.js`: `cargaCitas` cuenta por horario; `pintaCargaCitas` escribe «Quedan N lugares | Queda 1 lugar |
  Lleno» en cada botón, desactiva los llenos (y quita la marca si la hora elegida se llena al cambiar el día) y dice
  «Ese día hay N citas; quedan M lugares». `motivoHoraLlena` lo revisa otra vez al guardar con lo guardado de ahora
  (`app/revisar.js`, `app/cotejo.js`). `app/apd.js`: «Configuración» rechaza 0 o más de 50. `app/recorrido.js`: el
  recorrido elige el primer horario con lugar.
- Pruebas: `probar-reglas` +4 casos (horario lleno, con un lugar, con cupo 1, valor 0); `probar-concurrencia` +1
  escenario (dos personas toman a la vez el último lugar: la segunda recibe `cita_horario_lleno`); los casos que usaban
  el 16/12 a las 10:00 (ya lleno en los ficticios) pasan a las 10:30; `probar-sitio`, `probar-lector` y
  `probar-volumen` eligen la hora con el botón; `probar-sitio` comprueba los lugares y el horario lleno.
- `docs/pendientes.json`: P69 queda sólo para confirmar con el área el número y la duración. `docs/REGLAS.md`: la regla.
- Mapa del trámite: regla de la cita con el cupo. Lista de correos y lineamientos sin cambios (el cupo es operación; los
  lineamientos no fijan horarios).

## 2026-12-19 · Bloque 170 · Bandeja sin «Revisadas en esta prueba»

Pregunta de Liber (19/12/2026, captura): para qué es la lista «Revisadas en esta prueba». Era una ayuda de la versión de
prueba (2026-10-17) para seguir lo revisado en ese navegador; repetía «Consulta de trámites», su pendiente en amarillo ya
había caducado (la entrega de la credencial existe desde la 0.81) y una revisión guardada por otro camino salía «cita el ·»
sin fecha. Eligió quitarla (ficha, opción recomendada).

- `sitio/revision.html` y `app/revision.js`: fuera el bloque y su código; la bandeja sólo lista lo que falta revisar.
- Pruebas: «guardado» comprueba que la revisada sale y que ya no hay lista; F2 M1 lee la revisión aplicada de los datos;
  A6 rompe el conteo de citas (va después de pintar las filas) en lugar de la lista quitada.
- Mapa del trámite, lista de correos y lineamientos sin cambios (sólo pantalla).
## 2026-12-20 · Bloque 171 · «Corregir un dato», bloque 1: registro común en la base

Pregunta de Liber (20/12/2026): qué pasa si alguien registra algo, se equivoca y pide al personal cambiarlo, como la
factura; si debe estar en otras partes o como una acción consolidada. Análisis en el doc «Corrección de datos a petición
de la persona»; Liber eligió en fichas D1 (una sola acción), D2 (lo pide en la cita o por soporte) y D3 (factura emitida
y credencial con error, en el bloque 4).

- `db/esquema.json` (y lo generado): tablas nuevas `apd.dato_corregible` (catálogo: qué dato, dónde vive, hasta cuándo,
  qué evidencia) y `apd.correccion` (antes, después, motivo, `pedida_en` cita o soporte, quién, perfil, cuándo).
- `03-apd-reglas.sql`: `apd.anotar_correccion` (SECURITY DEFINER, search_path fijo, sólo desde un disparador) comprueba
  personal, perfil de `perfiles_corrigen_datos`, dato activo, motivo y origen, y escribe el registro y la bitácora. La
  CURP pasa por ella; el nombre y los apellidos, que antes cambiaban sin control ni rastro, también.
- `04-apd-catalogos.sql`: parámetro `perfiles_corrigen_datos` (nivel C: `revision_cotejo,administracion`) y los dos datos
  activos, `curp` y `nombre`. `05`: la cuenta del servicio sólo lee el catálogo y el registro. El vaciado tras la prueba
  borra también `apd.correccion`.
- `herramientas/probar-reglas.mjs`: 9 casos nuevos (la persona no corrige su nombre; sin motivo, sin origen o con otro
  perfil no se puede; con motivo queda antes y después; correo y teléfono no son corrección; nadie escribe el registro a
  mano; dato inactivo) y tres casos existentes que ya corrigen con perfil, motivo y origen.
- Sin cambios de pantalla: «Corregir un dato» se muestra primero en maqueta (bloque 2). Pendientes nuevos P230
  (lineamientos) y P231 (Facturación). Mapa del trámite: regla nueva de quién corrige nombre y CURP. Lista de correos sin
  cambios (el correo a la persona llega con la pantalla).

## 2026-12-20 · Bloque 172 · Factura a su nombre pedida en la cita

Pregunta de Liber (20/12/2026): si en línea marcó que no quería factura a su nombre y en la cita dice que sí y trae su
constancia de situación fiscal, ¿el personal puede hacer algo? No podía: enviada la solicitud, `solicitud_cerrada`
bloqueaba `factura_con_datos` y Facturación sólo habría podido cargar una factura con el RFC genérico
(`factura_generica`). Liber eligió en ficha que el personal cargue la constancia en la cita.

- Base (`03-apd-reglas.sql`): `apd.solicitud_cambio` deja pasar `factura_con_datos` de false a true sólo al personal, con
  la solicitud validada, la cita de cotejo abierta (por atender o en pausa) y sin factura; cualquier otro cambio a su
  nombre después de enviar es `factura_fuera_de_cita` y el regreso a público en general sigue en `solicitud_cerrada`. Al
  terminar el cotejo, con factura a su nombre hace falta la constancia vigente (`sin_constancia`). `apd.documento_alta`
  trata esa constancia como documento de la cita: la carga el personal y queda aceptada. La bitácora registra
  `factura_a_su_nombre`. Seis casos nuevos en `probar-reglas.mjs` (567 de 567).
- Pantalla (`cotejo.html`, `app/cotejo.js`): en «Pago», sólo si pidió público en general y no hay factura (auxiliar
  `ofrecer_factura_nombre`), la casilla «Ahora quiere su factura a su nombre»; al marcarla, la carga de la constancia
  (obligatoria). El resumen de «Resultado» dice «Factura: a su nombre, con su constancia» y el resultado le dice al
  personal que Facturación la emite a su nombre. En la versión de prueba la constancia se guarda antes que el registro de
  la cita y se retira si la cita no se aplica (`app/archivos-prueba.js`); «Facturación» y «Cargar factura» dicen que la
  pidió en la cita.
- `herramientas/probar-sitio.mjs` (`SOLO=factura-cita`): parte nueva a 390 y 1280 px (casilla sólo para público en
  general, sin constancia no se registra, resumen, resultado, bandeja de Facturación, sin desborde y axe).
- Mapa del trámite: la fase del cotejo documental dice que ahí se puede pedir la factura a su nombre. Lista de correos y
  lineamientos sin cambios.

## 2026-12-20 · Bloque 173 · Cancelar la solicitud (auditoría C8, C8-A)

La auditoría C8 «Excepciones del trámite» (informe en los documentos del Proyecto, excepciones-2026-12-20) encontró que
nadie podía cancelar una solicitud desde una pantalla (C8-01): la base lo permitía a cualquiera, sin comprobar a quién
pertenecía ni hasta cuándo. Liber eligió D1 (la persona hasta antes de su cotejo documental; el personal siempre, con
causa), aprobó las maquetas con confirmación escrita y pidió programar los cuatro bloques.

- Base (`03-apd-reglas.sql`): al pasar a `cancelada`, la persona sólo cancela la suya (`apd.comprobar_pertenencia`,
  P170) y sólo en borrador, en revisión, con observaciones o con cita asignada (`cancelar_tras_cotejo`). El personal sigue
  pudiendo en cualquier estado abierto. El mensaje de `curso_fijo` ya dice dónde cancelar. Siete casos nuevos en
  `probar-reglas.mjs` y uno ajustado (la persona cancela en pausa con el id de su cuenta): 583 de 583.
- Pantallas: «Mis trámites» (`tramites.html`, `app/tramites.js`) tiene «Cancelar esta solicitud» al pie de cada solicitud
  que todavía puede cancelar; el diálogo pide el motivo (lista corta u «Otro») y escribir CANCELAR. Después del cotejo, en
  su lugar dice que lo pida a la Secretaría. «Consulta de trámites» (`ventanilla.html`, `app/ventanilla.js`) tiene
  «Cancelar la solicitud» para revisión y cotejo documental, la Dirección y la administración, con causa, motivo de al menos
  10 caracteres, aviso «Ya pagó» después del cotejo y CANCELAR. Las dos muestran el correo S9.
- `app/excepciones.js` (nuevo): guardar y comprobar las excepciones (`apd.tramite.excepciones` en la prueba) y el diálogo
  con confirmación escrita (botón con `aria-disabled` hasta que la palabra coincide; el núcleo del estándar ya lo respeta).
  La mezcla (`app/archivos-prueba.js`) aplica `cancelar_solicitud` como la base: cierra la cita y saca del grupo.
- `herramientas/probar-sitio.mjs` (`SOLO=excepciones`): 19 comprobaciones a 390 y 1280 px, con axe. Esquemas nuevos
  `solicitud-cancelar` y `solicitud-cancelar-personal`.
- Pendientes nuevos: P232 (lineamientos), P233 (pago de una cancelada, Finanzas), P234 (confirmación escrita al estándar).
  Correo nuevo S9 «Solicitud cancelada». Mapa del trámite: quién cancela y hasta cuándo.

## 2026-12-20 · Bloque 174 · Reprogramar la cita de cotejo documental (auditoría C8, C8-B)

La auditoría C8 encontró que una cita no se podía mover antes de su día (C8-02): si la persona avisaba que no podía ir,
había que esperar, marcar la inasistencia (que cuenta para el máximo de dos) y darle otra. Liber eligió D2: el personal
la reprograma antes del día, una vez por solicitud, sin que cuente como inasistencia.

- Base: resultado nuevo `reprogramada` en `apd.cita` (`db/esquema.json`, `cita_resultado_ck` y `cita_observacion_ck`;
  `02-apd-tablas.sql` y `MODELO-DE-DATOS.md` regenerados). Al cambiar `cita_en` con la cita abierta, `apd.solicitud_cambio`
  exige una cita por atender de un día posterior a hoy (`cita_abierta`), motivo de al menos 10 caracteres en el contexto
  (`reprogramar_sin_motivo`) y que no se haya agotado el parámetro nuevo `reprogramaciones_cita` (1, nivel B;
  `reprogramacion_agotada`). `apd.solicitud_cita` cierra la anterior como «Reprogramada: motivo» antes de crear la nueva, y
  `apd.cita_cambio` no deja marcarla así a mano (`cita_sin_reprogramar`). Seis casos nuevos y uno reescrito en
  `probar-reglas.mjs` (589 de 589); concurrencia 31 de 31 (1b acepta el código nuevo).
- Pantallas: «Consulta de trámites» tiene «Reprogramar la cita» en la solicitud con cita por atender antes de su día, con
  fecha, hora (con los lugares de cada horario) y motivo, sin palabra de confirmación (se deshace dando otra fecha).
  Después dice que ya se reprogramó una vez. La persona ve en «Mis trámites» «La Secretaría cambió tu cita del …» con la
  cita nueva y el motivo, sin el aviso de inasistencia. La agenda nombra la anterior «Reprogramada · cita nueva».
- Prueba: la mezcla aplica el evento `reprogramar` con las mismas reglas (día hábil, plazo, cupo del horario).
  `SOLO=excepciones` pasa de 19 a 29 comprobaciones por ancho. Esquema nuevo `cita-reprogramar`.
- Pendiente nuevo: P235 (art. 35 de los lineamientos). Correo nuevo T5 «Cita reprogramada».

## 2026-12-20 · Bloque 175 · Reabrir una solicitud y corregir la calificación (auditoría C8, C8-C)

La auditoría C8 encontró que los errores del personal que cierran una solicitud (rechazo, inasistencia, cancelación,
asistencia, calificación) no tenían salida (C8-03, P07). Liber eligió D3: reabren la Dirección y la administración, con
motivo, dentro de 10 días hábiles, por «Corregir un dato».

- Base: columna `solicitud.estado_antes_cierre` (la pone la base al cerrar) y `cita.anulada`. `apd.destino_reapertura`
  dice a dónde regresa; `apd.solicitud_cambio` exige perfil (`perfiles_reabren`), plazo (`dias_habiles_reabrir`), motivo,
  destino, cita nueva si regresa a la cita y que no haya otra solicitud activa de esa acreditación. `apd.reabrir_aplicar`
  (con los permisos de quien instala) anula la última inasistencia o saca del grupo concluido. Calificación:
  `apd.examen_correccion` y `apd.examen_corregida` (permiso de cambiar sólo `calificacion`). Todo queda en
  `apd.correccion` (datos `estado_solicitud` y `calificacion`; origen nuevo `error_personal`).
- Pantallas: «Consulta de trámites» tiene «Reabrir la solicitud» (con fecha y hora si regresa a la cita) y «Corregir la
  calificación» para la Dirección y la administración, dentro del plazo. Correo S10.
- Resuelve P07. Pendiente nuevo: P236 (lineamientos).

## 2026-12-20 · Bloque 176 · «No es la persona» concluye la solicitud y la Dirección desbloquea (auditoría C8, C8-D)

C8-04: al marcar «no es la persona» la solicitud seguía validada y el desbloqueo no tenía pantalla. Liber eligió D4.

- Base: `apd.cita_aplicar` concluye la solicitud con el motivo del art. 36 y bloquea la cuenta; `apd.solicitante_cambio`
  pide perfil (`desbloqueo_sin_permiso`) y motivo (`desbloqueo_sin_motivo`) para desbloquear.
- Pantallas: en el cotejo documental, «no es la persona» se confirma escribiendo BLOQUEAR (Liber, 20/12/2026). En «Consulta
  de trámites», «Desbloquear la cuenta» con motivo para la Dirección y la administración (correo C7). «Mis trámites»
  dice que la solicitud se concluyó.
- probar-base: 610 de 610 casos; concurrencia 31 de 31. `SOLO=excepciones` y los caminos del cotejo cubren las pantallas.

## 2026-12-20 · Bloque 177 · Sin franja también al registrar (Revisar y cotejo documental)

Liber reportó con captura que, al terminar un cotejo documental, la franja de arriba (regreso «Cotejo documental», la
persona, el folio y la cita, «Atendida» y «Datos de la persona») volvía a salir, aunque el 19/12 se había quitado. Era el
diseño de la 0.120: la franja sólo se ocultaba mientras la barra de pasos estaba a la vista y, al registrar, regresaba con
el estado nuevo.

- `app/apd.css`: desde 1280 px, con la tarjeta del resultado a la vista (`[data-resultado]:not([hidden])`), la franja no se
  muestra y `--alto-franja` vale 0. Aplica igual a «Revisar una solicitud». De 1024 a 1279 px no cambia.
- `app/personal.js`: el comentario de `franjaEnColumna` dice el comportamiento nuevo.
- Prueba nueva `SOLO=franja` (registra de verdad en Revisar y en el cotejo, a 1100 y 1440 px): a 1440 no hay franja, el
  resultado queda hasta arriba y conserva su regreso; a 1100 la franja sigue. Sin el cambio, las dos de 1440 fallan.

## 2026-12-20 · Bloque 178 · La calificación no se escribe a mano: la recalcula el examen en línea

- Liber (ficha, 20/12/2026 15:52 UTC): con el examen automatizado, que el personal escriba una calificación abre una
  puerta. Eligió «Recalcular, sin escribir números». Sustituye la parte de calificación del bloque 175.
- Base: `apd.examen_correccion` rechaza cualquier cambio de calificación que no venga del examen en línea
  (`usuario_tipo` sistema, origen `examen_web`): `calificacion_no_se_escribe`. Siguen el plazo y la emisión.
  `apd.anotar_correccion` registra el recálculo con `pedida_en = recalculo` (nuevo valor del CHECK de `apd.correccion`).
- Pantalla: se quitó «Corregir la calificación» de «Consulta de trámites»; la tarjeta dice que el examen en línea la
  recalcula con las respuestas guardadas. El contrato para el servidor real va en docs/EXAMEN-SEB.md, sección 6.
- Reponer el examen por falla del equipo ya existía (suspender y código nuevo, sin perder respuestas ni tiempo).
- probar-base: 613 de 613; concurrencia 31 de 31. `SOLO=excepciones` 78 de 78.

## 2026-12-20 · Bloque 179 · Datos de prueba con las excepciones del trámite y lineamientos 0.15

Liber pidió que lineamientos, artefactos y datos de prueba contemplen las últimas actualizaciones y todos los casos.

- Datos ficticios: bloque «9 · Excepciones del trámite» en `herramientas/ficticios.mjs`, siete personas de apellido
  «Supuesto»: cancela en línea antes de su cita; el personal cancela a petición de la persona; cita reprogramada antes del
  día; solicitud reabierta por error del personal tras dos inasistencias; «no es la persona» (solicitud concluida y cuenta
  bloqueada); cuenta desbloqueada por la Dirección con motivo; y corrección del apellido en la cita con factura a su nombre
  y constancia cargada por el personal. La reprogramada y la reabierta llenan el horario del 17/12 a las 13:30.
- `probar-reglas`: «Cambiar el correo o el teléfono no es una corrección» compara el número de correcciones antes y
  después, porque los datos ficticios ya traen una.
- Pendientes: campo `lineamientos` de P224, P227-P233, P235 y P236 apunta a la versión de trabajo 0.15 (fuera del repositorio).
  La 0.15 mete los cambios dentro de los artículos existentes (31, 33, 35, 36, 42, 52, 71) para no recorrer la numeración.
- Agenda de citas: el encabezado del día cuenta aparte «reprogramada» (C8-B), como ya contaba «no era la persona».
- probar-base: 613 de 613 casos (sobre la 0.130).

## 2026-12-21 · Bloque 180 · «Corregir un dato» en pantalla (bloque 2)

Liber aprobó la maqueta de «Corregir un dato» (10 capturas, teléfono y escritorio) y el atajo en «¿Es la persona?» del
cotejo documental (fichas del 21/12/2026).

- «Consulta de trámites» (`ventanilla.html`, `app/ventanilla.js`): bajo los datos de la persona, «Corregir un dato» para
  `perfiles_corrigen_datos` (la Dirección consulta, no corrige). El formulario sustituye la ficha: qué dato está mal
  (nombre o apellidos, CURP, factura), el dato corregido, dónde lo pidió (cita o soporte), motivo y «Así queda». El
  resultado dice qué cambió («Se corrigió el primer apellido») y muestra el correo C8 «Dato corregido». La ficha guarda
  «Datos corregidos» con todo `apd.correccion` (también reapertura y recálculo). Una CURP de otra cuenta no se guarda.
- Cotejo documental: atajo en «¿Es la persona?» (`?corregir=1&cita=FOLIO`), que regresa a la cita.
- Base: la factura a su nombre pedida en la cita pasa por `apd.anotar_correccion` (dato `factura` en `apd.dato_corregible`;
  bitácora `correccion_factura` en lugar de `factura_a_su_nombre`). Dos casos nuevos (sin motivo, Facturación sin
  permiso). La exportación de los ficticios trae `dato_corregible` y `correccion`.
- Prueba: `apd.tramite.correcciones` en este navegador; la mezcla aplica nombre y CURP con las reglas de la base y anota
  también la factura en la cita y la reapertura. `SOLO=corregir-dato` (28 comprobaciones).
- Lista de correos: C8 «Dato corregido» (propuesto). Anteproyecto 0.15 sin cambios: el art. 71 ya lo dice.
- probar-base: 615 de 615 casos.

## 2026-12-21 · Bloque 181 · Reposición de la credencial por deterioro (C8-07)

Liber aprobó que la plataforma reponga la credencial por deterioro, como prevé el art. 15 de los lineamientos; hasta hoy
sólo se reponía por pérdida o robo (hallazgo C8-07 de la auditoría C8). Maqueta aprobada el 21/12/2026.

- Base (modelo en `db/esquema.json`, reglas en 03): `apd.reposicion.motivo` admite `deterioro`; el acta queda vacía por deterioro y obligatoria por pérdida o robo
  (`reposicion_acta_ck`, `deterioro_sin_acta`, `acta_requerida`). Por deterioro `apd.reposicion_alta` la da de alta en
  `acta_aceptada`, con la cuota del día y sin revisión (`reposicion_revisada_ck` lo admite). Columna nueva
  `credencial_devuelta`: el personal la marca al entregar la nueva; sin ella no se repone (`sin_credencial_devuelta`) y
  fuera de la entrega no se toca (`devuelta_fuera_de_turno`). Al corregir un acta no se cambia a deterioro. La bitácora
  dice «por deterioro, sin acta · cuota» y «recibió la credencial deteriorada».
- Pantallas: «Reposición de tu credencial» con la opción «Está deteriorada» (el acta sólo aparece por pérdida o robo, y
  por deterioro un aviso de que entrega la deteriorada); «Mis trámites» le pide llevarla; en la ficha de la acreditación
  no hay acta que revisar y la entrega pide «Recibí la credencial deteriorada». Correo A9 con su variante por deterioro.
- Abre P237 (destino de la credencial recibida y cuota por desgaste normal). La reposición por error en los datos sigue en
  el bloque 4 de «Corregir un dato».
- probar-base: 622 de 622 casos (9 nuevos C8-07). `SOLO=reposicion`: 67 de 67 (bloque nuevo «reposición por deterioro»).

## 2026-12-21 · Bloque 182 · La fotografía anterior de la cuenta se borra a los 30 días o al confirmarse la nueva (R50)

Liber marcó R50 en el mapa del trámite («las fotos anteriores se borran, no se conservan»; 14/12/2026) y, en la ficha
del 21/12/2026, eligió «Borrarlas a los 30 días» para no perder la evidencia ante una suplantación (R47, R48, P50).

- Base: `apd.fotografia.sustituida_en` (la pone la base al dejar de ser la vigente; check con `vigente`); parámetro
  `dias_conservar_foto_anterior` = 30 (nivel B, tema archivos); `apd.foto_anterior_borrable`, disparador
  `fotografia_baja` (la vigente no se borra: `foto_vigente`; antes del plazo y sin la nueva confirmada: `foto_en_plazo`;
  bitácora `foto_anterior_borrada`) y `apd.depurar_fotografias()`, que borra y devuelve las claves del almacén para que
  el servicio borre también los archivos (al pasar al SIA: correrla cada día y después de confirmar una fotografía).
  `apd_api` recibe DELETE sobre `apd.fotografia`, acotado por el disparador.
- Pruebas: seis casos nuevos (fecha de sustitución, no se escribe a mano, la vigente no se borra, se conserva en plazo,
  se borra a los 30 días con bitácora, se borra al confirmar la nueva).
- Configuración: el apartado «Archivos» dice que ahí va también cuántos días se guarda la fotografía anterior.
- Pendientes: P50 (aviso de privacidad) y su nota de lineamientos (falta que el art. 72 del anteproyecto 0.15 lo diga);
  la marca de R50 pasa a resueltos. Tablero del proyecto: R50 con el texto nuevo; la marca queda «ya aplicada».
- Lista de correos: sin cambios (no se avisa a la persona).
- probar-base: 630 de 630 casos. probar-sitio: 3,486 comprobaciones (antes del rebase; tras él, `SOLO=configuracion` y `SOLO=reposicion`).

## 2026-12-21 · Bloque 183 · Pertenencia en toda la base (P170) y lo decidido de P55 y P122

Liber respondió desde el tablero del proyecto: acepta las recomendaciones de P55, P122 y P170.

- Base: `apd.comprobar_pertenencia` también en `solicitante_cambio`, `fotografia_alta`, `solicitud_alta`,
  `solicitud_cambio` y `documento_alta`. La persona solicitante sólo escribe en lo suyo; sin `apd.solicitante_id` en la
  sesión tampoco. Al personal no se le aplica (sus reglas van por perfil).
- Ficticios: al crear la cuenta, el contexto se vuelve a declarar con el id nuevo (como hará el backend).
- Pruebas: 32 casos que actuaban como solicitante sin declarar su id ahora lo declaran; seis casos nuevos de pertenencia
  (foto, documento, enviar, abrir a nombre de otra, cambiar otra cuenta, sin id).
- P55 y P122 quedan abiertos con la decisión anotada: se construyen en la etapa 3 (correo y API). P170 pasa a resueltos.
- Sin cambios de pantalla, correos ni lineamientos.
- probar-base: 636 de 636 casos.

## 2026-12-21 · Bloque 184 · «Pendientes de revisión documental» y lo que va bajo la foto en Revisar

Liber pidió revisar la bandeja de revisión documental y los datos bajo la foto de «Revisar una solicitud». Vio maquetas y
eligió en fichas (título, folio, datos bajo la foto).

- Bandeja (`revision.html`, `app/revision.js`): título «Pendientes de revisión documental (N)», frase «Ordenadas por días de
  espera: arriba, la que lleva más tiempo.», sin columna del folio (se sigue buscando por él), insignia por tipo de
  acreditación (`APD_PERSONAL.insigniaTipo`, `.tipo-acr` en `app/apd.css`) y «Revisión» con Primera/Segunda/Tercera en la
  columna y en el filtro (valores `primera`, `segunda`, `tercera`; la cuenta dice «Primera revisión»).
- `APD_PERSONAL.vuelta`: `ordinal`, `texto` (con «· última» en la revisión de la última oportunidad) y `filtro`.
- Revisar (`app/revisar.js`): sin el plegable «Datos de la persona»; la ficha sólo lleva nombre, CURP y, si aplica, la
  acreditación que renueva o la poda vigente; en computadora estos dos van a la vista en `.franja-hechos`; la nota de la
  renovación va con los avisos arriba de la decisión. Sin adscripción bajo el nombre.
- Regreso de Revisar y menú de pruebas con el nombre nuevo.
- Pruebas: bandeja (sin folio, insignias, filtro por segunda y tercera), escritorio A (sin plegable; bajo la foto sólo lo que
  se usa) y escritorio B (columna de la fecha).
- Sin cambios en la base, correos ni lineamientos.

## 2026-12-21 · Bloque 185 · «¿Quién eres?» sin «Una cuenta por persona», ayuda al principio y «Revisa antes de enviar» más clara

Liber pidió borrar «Una cuenta por persona» de la pantalla «¿Quién eres?» de «Crea tu cuenta» y que «¿Necesitas ayuda
para crear tu cuenta?» vaya al principio.

- Pantalla: la bajada queda «Escribe tus datos como vienen en tu CURP.» (sitio/cuenta.html). La regla de una cuenta
  por CURP no cambia: la base la sigue rechazando y el aviso de CURP repetida sigue igual.
- El letrero de ayuda sube al principio del primer paso, después del título y antes de «Nombre o nombres». Las otras
  cinco pantallas con letrero no cambian. probar-sitio (letreros de ayuda): en «Crea tu cuenta» comprueba que va al
  principio en lugar de que «Siguiente» no se mueva.
- Solicitud, «Revisa antes de enviar»: fuera «“Editar” te lleva al campo.» (Liber); la bajada queda «Después de enviar
  ya no podrás cambiar tus documentos. Si alguno tiene un error, la Secretaría te avisará para que lo corrijas.»
- Revisión (módulo revision del estándar): el título de cada sección va en una franja con fondo guinda claro y rótulo
  guinda en negritas (app/apd.css). Hallazgo del estándar 1.9.1 registrado como P238, propuesta para su siguiente versión.
- Sin cambios de reglas, correos, lineamientos ni tablero.

## 2026-12-21 · Bloque 186 · La factura que cargó Facturación, en «Documentos»

Liber, 21/12/2026: en «Documentos» de la solicitud salía «Factura de la cuota (muestra)» aunque Facturación ya hubiera
cargado el PDF de la factura; «si carga un PDF de factura real, ahí debería de salir».

- `documentos.js`: si hay PDF de la factura (el último `factura_pago` cargado en cualquiera de las solicitudes que ampara
  la factura, para la de gobierno), la lista dice «Factura de la cuota» y el documento muestra ese PDF hoja por hoja
  (pdf.js del visor, como imágenes: la política de seguridad de la página no admite `<object>` ni marcos de `blob:`), con
  el folio fiscal y a nombre de quién. «Imprimir o guardar como PDF» se cambia por «Descargar la factura (PDF)», que baja
  el archivo tal cual con el nombre `FACTURA_<NOMBRE>.pdf`. Si pdf.js no carga, queda el botón y se dice.
- Sin PDF (las facturas de los ficticios) sigue la hoja de muestra con lo leído del XML, y su título lo dice: «(muestra)».
- `documentos.css`: hojas a lo ancho de la hoja carta; al imprimir sólo salen las hojas, una por página.
- Pruebas: `SOLO=factura-real` (390 y 1280 px, con axe): carga PDF y XML en «Cargar la factura», la persona ve el título
  sin «(muestra)», la hoja del PDF, sin muestra ni «Imprimir», y la descarga es el mismo archivo; una factura de los
  ficticios sigue como muestra.
- Pendiente a la vista: el correo F1 dice «en PDF y XML», pero el XML todavía no se guarda como archivo ni se ofrece en
  «Documentos» (sólo lo leído de él).
- Sin cambios de base, reglas, correos ni lineamientos; el tablero del proyecto no cambia.

## 2026-12-21 · Bloque 187 · «Grupos»: aviso antes de armar uno nuevo, semana con su día y «Agregar personas» más clara

Pedidos de Liber del 21/12/2026 sobre «Grupos» (con capturas del tablero y de «Agregar personas»).

- **Aviso al tocar «Nuevo grupo»:** si un curso tiene personas listas para grupo y grupos que todavía las reciben con
  lugares libres, sale «¿Seguro que quiere armar un grupo nuevo?» con cada grupo (folio, curso, semana, cuántas tiene,
  lugares libres y cuántas de las que esperan caben) y su botón («Agregar personas» o «Elegir la semana»).
  «Sí, armar un grupo nuevo» sigue al paso a paso; «Volver sin cambios» cierra y recibe el foco. Si hay un combinado
  con lugares, una nota recuerda que en su curso sólo se abre un grupo propio de una institución de gobierno. El aviso
  del paso 1 (14/12 y 17/12) se queda: es el del curso ya elegido. Sin esos grupos, «Nuevo grupo» abre directo.
- **Semana con su día:** en las tablas de «Grupos», en el aviso y en el panel «Grupo en preparación», «Del lunes 21 al
  viernes 25 de diciembre de 2026» (`APD.semanaLarga`); el curso de un día, «El martes 22 de diciembre de 2026». Nueva
  forma permitida «semana» en `herramientas/formatos-fecha.mjs`, con dos casos del clasificador. El nombre del grupo
  («Poda nueva · del 21 al 25 de diciembre», decisión 18/10) no cambia.
- **Medidor del cupo:** cifras grandes (van, mínimo para confirmar, límite del grupo) y una barra que se llena con la raya
  del mínimo: ámbar sin el mínimo, verde desde el mínimo, rojo si pasa del límite, y una línea con lo que falta o sobra.
  En «Agregar personas», «Ya en el grupo» y «Se agregan» por separado, y la barra marca a las que ya estaban. Con el
  panel a la vista (grupo nuevo en escritorio) va sólo en el panel.
- **«Agregar personas» con el lenguaje de agregar:** el paso se titula «Personas en espera de este curso»; arriba, el
  medidor y quiénes ya están; el texto dice si caben todas las que esperan y por qué hay personas marcadas; el plegable
  «Cambiar a quiénes van (N más en espera)» pasa a «Ver a las otras N personas en espera» (también al armar uno nuevo);
  abajo, «5 de 25 lugares · se agregan 4 personas» y el botón dice cuántas: «Agregar 4 personas» (antes «Guardar»). La
  bajada ya no repite «1 persona de 25».
- **Filtro de la espera:** «Organización» pasa a «Institución de gobierno» y sólo lista instituciones de gobierno (las
  únicas con grupo propio); sólo al armar un grupo nuevo; al agregar personas a uno que ya existe no se ofrece.
- Pruebas ajustadas: botón «Agregar 1 persona», semana del grupo nuevo con su día, cupo del panel por «Límite del
  grupo» y el plegable en `probar-volumen`.
- Sin cambios de base, correos ni lineamientos. Mapa del trámite sin cambios (no cambian pasos, reglas ni perfiles).

## 2026-12-21 · Bloque 188 · El lugar va junto a la cita: sin «Dónde es» ni mapa dentro de la página

Liber, con capturas de «Mis trámites» de una persona con cita de cotejo documental: el bloque «Dónde es» repetía lo que
ya dice «Lugar de la cita» y tenía dos botones («Ver el mapa» y «Abrir en Google Maps»). Pidió dejar en el lugar de la
cita la dirección, las referencias para llegar y el enlace a Google Maps, y nada más.

- Pantalla (`tramites.js`, `lugarDato`): «Lugar de la cita», «Lugar del curso» y «Dónde recogerla» llevan la sede con
  su dirección, «Pendiente: referencias para llegar…» mientras sigan pendientes y un solo enlace «Abrir en Google Maps»
  (otra pestaña, 44 px). Lo mismo, para no perder el dato, en la reposición con el acta aceptada y al aprobar el examen
  («Dónde recogerla»), que antes sólo lo decía «Dónde es». Sin dirección, el lugar va «por confirmar» y sin enlace.
- Se quitan el bloque «Dónde es» (`tramites.html`), el botón «Ver el mapa», el marco de Google, `.mapa-sede` y la
  excepción `frame-src` de la política de contenido (`construir-sitio.mjs`): ninguna página carga nada de Google.
- Pruebas: `SOLO=mapa` reescrita (lugar con dirección, referencias y enlace por cada cita, curso o entrega, en 320, 390 y
  1280 px; cita y curso a la vez; sin lugar; sede sin dirección; axe); `SOLO=csp` sin excepción; `SOLO=reposicion`
  busca «Dónde recogerla».
- Pendientes: P68 y P31 (el aviso de privacidad ya no necesita hablar del mapa). DECISIONES: la del 23/10/2026 queda
  sustituida. Lista de correos sin cambios. Mapa del trámite: sólo pantalla.
- probar-sitio: 3,777 comprobaciones en verde; acomodos: 195 pantallas, 0 por revisar.

## 2026-12-21 · Bloque 189 · Pantallas de confirmación al día con lo decidido

Liber pidió revisar todas las pantallas de confirmación (cierres de paso) contra la versión vigente (0.134). Se
revisaron las de la persona (cuenta, solicitud, corrección de la solicitud, documento corregido en la pausa del cotejo,
reposición, examen, cancelación) y las del personal (revisión, cotejo documental), con sus correos y los documentos
imprimibles que acompañan. Se corrigen los textos que contradecían una decisión ya tomada:

- Documento corregido en la pausa del cotejo (`corregir.js`): ya no pide imprimir lo cargado. La cita es sólo con
  originales y el expediente usa los PDF de la Plataforma (P224, 13/12/2026); quien atiende lo revisa contra el original.
- Documento «Cita de cotejo documental y datos para el pago» (`documentos.js`): decía que en la cita se emite la factura.
  Facturación la emite después y se avisa por correo (D5, 13/12/2026), como ya dicen «Mis trámites» y el correo T2.
- Acuse de la solicitud y de su corrección: el paso de la cita dice que llegan los datos para pagar y que se lleva la
  identificación oficial, como el documento de la cita, el correo S5 y «Mis trámites».
- Resultado «Validada» de la revisión: la persona acude con su identificación oficial, los originales y su comprobante.
- Fichas de Liber del mismo día: los títulos que reciben el foco por programa ya no se enmarcan en azul
  (`app/apd.css`, propuesta al estándar P239), y el documento de la cita y el correo S5 avisan a quien pidió factura a
  público en general que, si ahora la quiere a su nombre, lleve su constancia de situación fiscal.
- Sin cambios de reglas, estados ni perfiles (tablero del proyecto sin cambios). Lista de correos: S5 con la constancia.

## 2026-12-21 · Bloque 190 · Respuestas del tablero en pantalla: P79, P100 y P230

Liber respondió desde el tablero del proyecto y aprobó las maquetas (teléfono y escritorio) el 21/12/2026.

- P79, no es la persona en el cotejo documental: ya no se avisa a la Dirección (sale D1 de `correos.js` y de la lista).
  El botón dice «No atender y bloquear la cuenta»; la confirmación dice que la cuenta queda bloqueada hasta que la
  Dirección aclare su identidad y la desbloquee. El correo T3 y el aviso al entrar le dicen a la persona que se presente
  con su identificación oficial en la sede, en el horario de informes. Fuera las marcas «Pendiente (P79)».
- P100, fotografía nueva al renovar: `fotografia_alta` deja cambiar la fotografía confirmada mientras haya una
  renovación en borrador, enviada, con observaciones o validada en línea; la nueva queda por confirmar. En «Mi perfil»
  vuelve «Cambiar fotografía» con su nota (`APD.renovacionAntesDeCotejo`) y la solicitud de renovación lo recuerda en
  «Revisa y envía». Caso nuevo en probar-reglas.
- P230, dato mal registrado: en «Mi perfil», «Datos de identidad» explica qué hacer (en la cita, a quien la atiende;
  antes, en la sede en horario de informes; aviso por correo al corregirse). El art. 71 del anteproyecto queda como está.
- Estándar: `nucleo.css` 1.9.1 pone `.ayuda` en `grid-row: 2` en cualquier rejilla con subgrid, no sólo en `.fila`; el
  proyecto lo acota en `.perfil-quien` (hallazgo para la siguiente versión del estándar).
- P79, P100 y P230 pasan a resueltos.

## 2026-12-21 · Bloque 191 · Datos bancarios para pagar (P18)

Liber entregó la hoja «Datos para depositar» y aclaró que ya no se divide el importe y el IVA.

- Base: seis parámetros nuevos (`pago_beneficiario`, `pago_banco`, `pago_cuenta`, `pago_clabe`, `pago_sucursal_plaza`,
  `pago_rfc`), nivel A en «Sede e informes»; `pago_instrucciones` deja de estar pendiente y pide un solo pago por el monto
  total, con el IVA incluido. Ficticios regenerados.
- Pantallas: `APD.pago` los reúne; se ven en «Mis trámites» (cita y reposición por pagar), en el documento de la cita y en
  los correos S5 y A9 (`APD_CORREO.dondePagar`).
- Comprobado: la CLABE cuadra con su dígito verificador y contiene la cuenta. El monto, el concepto y la referencia siguen
  por confirmar (P16, P17, P19) y los montos siguen siendo ficticios. El RFC de la cuenta no se usa como RFC emisor (P219).
- Ficha de Liber del mismo día: se agrega «No se aceptan cheques»; no se pide mandar el comprobante al correo de la hoja.
- Pruebas: `SOLO=pago` nueva (44 comprobaciones); «Configuración» pasa de 43 a 49 valores que cambia la administración;
  `probar-base` completa en verde.

## 2026-12-22 · Bloque 192 · «Corregir un dato»: adscripción y estudios (bloque 3, P216)

Liber respondió «3 SI» a seguir con la adscripción y los estudios.

- Base: `apd.solicitud_cambio` deja al personal corregir adscripción y estudios de una solicitud enviada, validada o en
  espera de grupo; nuevos códigos `correccion_con_grupo`, `correccion_estudios_incompletos`,
  `correccion_perfil_no_cumple` y `correccion_factura_compartida`. `apd.solicitud_cambio_registrar` anota la corrección
  (`apd.adscripcion_texto`, `apd.estudios_texto`). Dos datos nuevos en `apd.dato_corregible`. Ficticios regenerados.
- Pantalla: dos opciones nuevas en «Corregir un dato» (con la solicitud que se corrige; con grupo se ven sin poder
  elegirlas), tipo e institución con su lista, estudios con lo de hoy, aviso de gafete para gobierno y aviso de perfil que
  ya no cumple. Correo C8 con el folio. En la versión de prueba, `archivos-prueba.js` aplica la corrección.
- Pruebas: 11 casos nuevos en `probar-base` (648/648); `SOLO=corregir-dato` con `corregirSolicitud` (62 comprobaciones).
  P216 pasa a resueltos.

## 2026-12-22 · Bloque 193 · El XML de la factura, para descargar en «Documentos»

Liber, 22/12/2026: «sí, agrega el XML». El correo F1 dice que la factura está «en PDF y XML» en «Documentos», pero sólo se
ofrecía el PDF; el XML es el comprobante fiscal que pide la contabilidad de una empresa.

- `factura.js`: al registrar la factura, el XML que cargó Facturación se guarda tal cual con el registro (en la base ya
  es `apd.factura.xml`); antes sólo se leía.
- `archivos-prueba.js`: la factura de la prueba lleva ese `xml`, como la fila de `apd.factura`.
- `documentos.js`: junto a «Descargar la factura (PDF)», «Descargar el XML», que baja el archivo tal cual con el nombre
  `FACTURA_<NOMBRE>.xml`. Las facturas de los ficticios no traen el XML: no se ofrece.
- Pruebas: `SOLO=factura-real` comprueba que la descarga es el mismo XML que se cargó y que sin XML no aparece el botón.
- Sin cambios de base, reglas, correos (F1 ya lo decía) ni lineamientos.

## 2026-12-22 · Bloque 194 · «Revisiones anteriores» en la columna de la persona

Liber reportó que en Revisar (tercera revisión) «Revisiones anteriores» era muy grande y le quitaba el foco al siguiente
paso. Vio maquetas y eligió la opción A.

- `app/revisar.js`: «Revisiones anteriores» se coloca desde 1280 px en `.persona-lateral-caso` (debajo de «Última
  oportunidad»), de 1024 a 1279 px con los avisos de escritorio y en teléfono en su lugar; sin la clase `tarjeta` en
  computadora; ya no se abre solo en una reenviada. El aviso de la última oportunidad lleva `data-fuera-de-resultado`
  fuera de «Resultado» y en computadora no se ve ahí.
- `app/apd.css`: estilo compacto en la columna y en los avisos; regla del aviso fuera de «Resultado».
- Pruebas: C1-04 (cerrado), ajustes del 25/10 (etiqueta junto a la persona y aviso en «Resultado»), escritorio A (en la
  columna, cerrado y sin tarjeta).
- Sin cambios en base, correos, lineamientos ni tablero (sólo pantalla). El número 192 lo tiene otro bloque en curso.

## 2026-12-22 · Bloque 195 · Rediseño del módulo de grupos

Liber pidió un análisis integral de crear, aprobar, llenar y asignar personas a grupos, «porque está muy confuso, tanto en
pantalla como en proceso». Causa de fondo: se podían crear grupos incompletos, y de ahí salían las pantallas y avisos para
completarlos. Eligió las tres opciones recomendadas (DECISIONES, 22/12/2026).

- Base: un grupo nace con su semana y con el mínimo de su curso (`grupo_sin_semana`, `grupo_incompleto`, revisado al cerrar
  la transacción); `apd.avanzar_grupos()` inicia y cierra los grupos (P124) y `apd.grupo_por_resolver()` cuenta a quienes no
  tienen resultado. Ficticios regenerados: ningún grupo sin semana, un solo combinado con lugares por curso y APD-G-2026-006
  cerrado.
- `grupos.html`: tablero con las personas que esperan por curso (con lo que se puede hacer en cada uno) y los grupos, cada uno
  una vez, con quién sigue; lo que le toca a cada perfil, primero; los terminados, plegados. «Armar grupo» en una pantalla con
  un botón; «Agregar personas» y «Cambiar la semana», pantallas cortas.
- `grupo.html`: en qué va el grupo, «Lo que sigue» con su botón, los datos, las personas y «Más acciones». El horario y los
  lugares ya no se repiten en el formulario de Capacitación.
- Fallas corregidas: la lista ya no ofrece confirmar lo que la ficha rechaza por los 7 días; el número del menú cuenta sólo lo
  que le toca a cada perfil; las acciones de quien arma no salen a otros perfiles.
- El recorrido y el escenario de volumen usan las reglas nuevas; se retiran las pruebas del paso a paso y del panel.
- Pendientes: P124 resuelto; nuevos P240 (cursos que no juntan 5) y P241 (cumple la asistencia y falta al examen). P125 sigue
  abierto: la ficha pide otra semana si ya no quedan 7 días.
- Correos: sin cambios (el grupo se avisa al confirmarse, como antes). Lineamientos (arts. 37 y 38) y tablero, al publicar.

## 2026-12-22 · Bloque 196 · «Agregar personas»: todas las que caben, marcadas y a la vista

Reporte de Liber al probar la 0.146: «Agregar a ese grupo» llevaba a una pantalla con una sola persona marcada, sin que se
entendiera por qué, y las otras 4 plegadas en «Ver a las otras 4 personas en espera». Causa: sólo se proponía a las que
faltaban para el mínimo del grupo (4 de 5: una).

- `app/grupos.js`: se propone a todas las que caben en el grupo, como al armar uno nuevo; la lista sólo se pliega si esperan
  más de 25; el texto dice cuántas esperan, cuántas caben y cuáles van marcadas. Desde un trámite, sigue marcada sólo esa
  persona, y el texto lo dice.
- Pruebas: grupos, trámite, una acción principal por pantalla y volumen.
- Sin cambios en base, correos, lineamientos ni tablero.

## 2026-12-22 · Bloque 197 · Capacitación cambia la semana de un grupo por confirmar

Pregunta de Liber: ¿qué pasa si Capacitación recibe un grupo por confirmar y quiere cambiar la fecha del examen? Sólo podía
cambiar la hora; la semana era de Atención de trámites y había que pedírselo por fuera del sistema. En la ficha de decisión
eligió que Capacitación cambie la semana.

- `grupo.html`: «Lo que sigue» dice cuándo es el examen y ofrece «Cambiar la semana». Si la semana ya no se puede, Capacitación
  también elige otra.
- `grupos.html`: la misma pantalla corta de la semana; para Capacitación y la administración dice quién puede dar el curso esas
  fechas y, al elegir otra semana, pide el motivo. Capacitación sigue sin agregar personas ni armar grupos.
- Base: `apd.grupo_cambio` exige el motivo (`ajuste_sin_motivo`) a quien asigna instructor cuando mueve la semana de un grupo
  en integración y lo deja en la bitácora. Tres casos nuevos.
- Pruebas: `SOLO=semana` (20), grupos, coherencia, menú, esquemas y base.
- Lineamientos (arts. 37 y 38) y tablero, por revisar con este cambio. Correos, sin cambios.
- Falla encontrada por la revisión automática (intermitente, también en main): con el equipo o la red lentos, `APD.cargar`
  entregaba los datos antes de que corrieran los scripts de abajo y «Mis trámites» podía salir sin «Cancelar esta
  solicitud». `app/apd.js` ahora espera a que la página termine de cargar; prueba nueva en `SOLO=fechas`.

## 2026-12-22 · Bloque 198 · El tablero de «Grupos», en dos tablas

Reporte de Liber: «2. Grupos» no decía de qué grupos se trataba, y pidió juntar nueva y renovación de cada acreditación, quizá en
una tabla. Vio dos maquetas antes de tocar código y eligió «A. Dos tablas».

- `grupos.html`: «Personas que esperan grupo» y «Grupos ya armados», con el módulo «tabla» del estándar (en teléfono, cada
  renglón es una tarjeta). Un renglón encabeza cada acreditación con cuántas personas o grupos tiene. Capacitación ve igual «Le
  toca a usted» y «Los demás grupos ya armados».
- Los cursos van siempre en el mismo orden. «Agregar a ese grupo» pasa a «Agregar al grupo»: el renglón ya dice cuál.
- Se quitan los renglones en rejilla (`.gr-lista` y sus columnas).
- Pruebas: grupos, volumen, escritorio, visual, menú, recorridos, directivo, cifras y acomodos, al día con las tablas.
- Reglas, base, correos y lineamientos, sin cambios.

## 2026-12-22 · Bloque 199 · «Grupos terminados», en su propia página

Petición de Liber: que «Ver los grupos que ya terminaron» fuera una página aparte, desde el menú lateral. Vio la maqueta y eligió
«Página propia en el menú».

- `grupos-terminados.html` y `app/grupos-terminados.js`: concluidos y cancelados, del más reciente al más antiguo, con búsqueda
  (folio, organización o persona), filtros por curso y por cómo terminó, y páginas de 25. La búsqueda no va en la dirección:
  puede llevar un nombre.
- Menú y «Ayuda»: «Grupos terminados» debajo de «Grupos», para los mismos perfiles, sin cifra.
- `grupo.html`: la ficha de un grupo terminado regresa a la página nueva. «Cerrado» pasa a «Concluido», la misma palabra en
  las dos pantallas.
- Se quita de `grupos.html` la lista plegada, con sus estilos (`.plan-terminado`, `.plan-terminados-lista`).
- Pruebas: `SOLO=terminados` nueva; grupos, menú, directivo, volumen (40 terminados, en dos páginas), política de seguridad,
  revelado y acomodos, al día con la página.
- Reglas, base, correos y lineamientos, sin cambios.

## 2026-12-22 · Bloque 200 · Ficha del grupo y «Agregar personas», más claras

Reportes de Liber con capturas: los pasos no decían quién confirma; «Lista de asistencia» y «Cancelar el grupo» no se veían, plegados
al final; la barra de lugares llevaba dos verdes que no se distinguían, y «Agregar» quedaba en otra caja. Vio las pantallas y eligió
«Sí, publícalos».

- `grupo.html` y `app/grupo.js`: cada paso lleva quién lo hace y qué pasa; las otras acciones, a la vista debajo de «Lo que sigue»;
  cambiar a la persona instructora, plegado junto a los datos. Se quita «Más acciones».
- `app/grupos.js`: la barra distingue con gris y dorado, y con su cuadrito junto a cada cifra, a las que ya están y a las que se
  agregan; en «Agregar personas» y «Cambiar la semana» el botón va al pie de la misma caja.
- Los textos de los pasos caben en dos renglones y «Lo que sigue» lleva menos hueco: a 1366 × 768 el botón de confirmar queda a la
  vista sin bajar. En teléfono la ficha no se alarga: las acciones van de dos en dos cuando caben, «Lo que sigue» ya no repite que el
  grupo se cierra solo (lo dice el paso) y los cuatro días de «Asistencia por día» caben en un renglón con cualquier tipografía.
- Pruebas: grupos, semana, trámite, coherencia, ajustes, configuración, foco, encimados, escritorio y volumen.
- `revisar-acomodos.mjs`: «columna-angosta» sumaba los renglones de cada paso (nombre, fecha y qué pasa) como un solo párrafo. Ahora
  mide el renglón más largo, con el mismo límite (90 letras en menos de 220 px); con un renglón largo de prueba sigue avisando.
- Reglas, base, correos y lineamientos, sin cambios.

## 2026-12-22 · Bloque 201 · Los datos para pagar, para llevarlos a la ventanilla

Petición de Liber: un botón para imprimir o guardar en imagen los datos bancarios y darlos en la ventanilla del banco.

- `app/pago.js` nuevo: «Guardar como imagen» dibuja en el navegador un PNG de 1080 px de ancho y lo descarga; «Imprimir» abre
  `documento.html?doc=pago` y la ventana de impresión, una sola vez. Van debajo de la cuenta en «Mis trámites», en la cita y en
  la reposición de la credencial; sin los datos de la cuenta, no aparecen.
- Documento nuevo «Datos para tu pago» en la lista de documentos del trámite. Sin nombre ni CURP.
- `documentos.css`: los botones de la barra de un documento quedan de la misma altura (el margen del estándar los desigualaba).
- Pruebas: `SOLO=pago`, con la descarga, la hoja y la impresión en teléfono y computadora.
- Reglas, base, correos y lineamientos, sin cambios.

## 2026-12-22 · Bloque 202 · «Mis trámites», en el orden en que se usa

Petición de Liber: revisar qué secciones aparecen en «Mis trámites» y en qué orden, y que la ayuda se vea al abrir. Se revisaron
17 situaciones del trámite en teléfono y computadora; vio capturas de antes y después y eligió todo el orden propuesto.

- `tramites.html`: el letrero de ayuda, bajo el título. En teléfono baja la cita unos 200 px: es el costo de verla primero.
- `app/tramites.js`: folio bajo el nombre del curso; plazo para corregir (con fecha larga) y «Dónde recogerla», en recuadro
  arriba; pagar, paso 1 de la cita; el motivo de un cierre y el botón, junto a los pasos; la reposición en marcha, antes de los
  datos de la acreditación. Las secciones vacías no salen y las acreditaciones sustituidas se pliegan (módulo «acordeón»).
- «Consulta de trámites» usa las mismas tarjetas: cambia su orden, no se pliega nada.
- Pruebas: `SOLO=orden` nueva (todas las personas, a 390 y 1280 px); ayuda, plazo para corregir y esperas de carga, al día.
  La que pide el curso en la primera pantalla del teléfono (C2-02) se mide sin las franjas de la versión de prueba: con ellas,
  el lugar del curso queda unos 95 px abajo.
- Reglas, base, correos, tablero y lineamientos, sin cambios.

## 2026-12-22 · Bloque 203 · «Acreditaciones», en tres entradas del menú, y entregar y reponer con el diseño de cotejo

Petición de Liber: «Acreditaciones» juntaba tres cosas independientes y «Entregar la credencial» se veía atrasada y encimada.
Vio la maqueta (`maquetas/menu-acreditaciones/`) y eligió «Sí, menú y pantallas».

- `credenciales.html` y `reposiciones.html`, nuevas, con la lista que estaba en `acreditaciones.html`; la de credenciales, con
  búsqueda. `acreditaciones.html` queda como «Consulta de acreditaciones», con filtros por acreditación y situación, que se
  conservan al recargar o volver de la ficha. La búsqueda no va en la dirección: puede llevar un nombre o una CURP.
- Menú: tres entradas con su icono, su globito (la misma función que llena la lista) y su descripción en «Ayuda».
- `entregar.html`: la persona y tres pasos (Identidad, Fotografía, Comprobante y entrega) en la columna, uno a la vista. Con la
  fotografía guardada se ve en el tercero, con «Tomar otra».
- `atender-reposicion.html`, nueva: el acta y la entrega con el XML salen de la ficha de la acreditación (`acreditacion.html`),
  que enlaza aquí. El acta se ve al lado en computadora.
- `personal.js`: `columnaDeTrabajo` pinta la columna de las dos pantallas; `eventosDeAcreditacion`, guardar y comprobar.
- Causa de lo encimado: `.grupo-cabeza` no tenía margen abajo.
- Pruebas: entrega, reposición, cancelación, directivo, menú, política de seguridad, continuidad, revelado y esquemas, al día.
- Reglas, base, correos y lineamientos, sin cambios. El paso de la fotografía queda igual hasta tener la cámara (Liber,
  22/12/2026).

## 2026-12-22 · Bloque 204 · «Mis grupos» y «Aplicación de examen» en tres momentos

Pregunta de Liber: no se habían revisado las pantallas de la persona instructora ni las del examen. Vio la revisión y la
maqueta (`maquetas/capacitacion-examen/`) y eligió «Sí, todo».

- `mis-grupos.html`, nueva: única entrada del menú de la persona instructora (antes, «Asistencia» y «Aplicación de examen», con
  lo mismo repetido). Hoy, «Le falta algo», «Próximos» y «Terminados». Sin folio, las otras dos llevan aquí.
- `aplicar.html`: pasar lista, examen y resultados, uno a la vez. La lista deja de ser tabla. La fotografía pasa de 96 a 44 px y
  se sigue ampliando a 320 (cambia la decisión 14 a del 20/10/2026, C1-02): con 25 personas, de 15 pantallas a menos de 7 en
  teléfono.
- «Deshacer» en el pase de lista mientras la persona no empiece: el código se anula y la asistencia de ese día se borra
  (`apd.asistencia_baja`; `DELETE` sobre `apd.asistencia`).
- Fallas corregidas: el grupo desaparecía de las pantallas del instructor al día siguiente del examen aunque faltaran
  resultados; «Presente» no se corregía; un código sin empezar sólo se cerraba suspendiendo; un aviso hablaba de la entrega
  como algo por venir.
- Falla encontrada al probar, desde el bloque 195: un grupo con alguien sin derecho a examen no se cerraba nunca, porque a esa
  persona no se le pasa lista el último día y la regla pedía todos sus días. `apd.grupo_por_resolver` ya no lo pide a quien no
  alcanza el mínimo ni asistiendo ese día.
- P241 sigue con la Dirección: a quien no llegó no se le asigna resultado; «Mis grupos» lo dice y no lo cuenta como tarea.
- `examen.html`: encabezado bajo, para que «Siguiente» se vea a 1366 × 768. `material.html`: el examen es a libro cerrado.
- P190 y P198, resueltos.

## 2026-12-23 · Bloque 205 · Salidas para los atorones (repaso de la auditoría C8)

Pregunta de Liber: si alguien queda atrapado en algún punto o si un error no se puede corregir. La auditoría C8 se repitió sobre
la 0.155; de sus fichas eligió «Sí, los dos primeros bloques».

- Examen suspendido: «Código nuevo» en «Aplicación de examen». Lo decía `docs/EXAMEN-SEB.md` y no estaba en pantalla, y el grupo
  no se cerraba. La suspensión detiene el tiempo.
- «Dar de baja» con el curso en marcha, mientras la persona no tenga resultado. Es la salida provisional que daba P241.
- «Cancelar la reposición» en «Mis trámites» y en «Atender una reposición».
- «Deshacer la entrega» en la ficha de la acreditación (Dirección y administración).
- «Cargar la factura» avisa si el nombre y el RFC no son los de la persona, y «Quitar esta factura» libera su folio fiscal.
- «Regresar el cotejo documental» en «Consulta de trámites», con cita nueva (Dirección y administración).
- La base exige un documento marcado para regresar la solicitud desde la cita (`cotejo_sin_documento`).
- Cambios de correo y teléfono, en la bitácora (`contacto`).
- Falla encontrada al probar: si la persona cargaba su documento durante la pausa y nadie retomaba la cita, el cierre nocturno se
  detenía para todas las pausas de esa noche. Corregida en `apd.cerrar_pausas_vencidas`.
- Pruebas permanentes: `SOLO=salidas` en `probar-sitio`, el código nuevo de un suspendido en `probar-examen`, tres esquemas nuevos
  y las reglas de la base (689).
- Se anotan P242 a P245: correo sin acceso, examen que no se puede aplicar, falta mal marcada con el grupo cerrado y renovación
  con la acreditación anterior cancelada.

## 2026-12-23 · Bloque 206 · Estándar de formularios 1.9.3

Sube de la 1.9.1 a la 1.9.3 (`e0825ab`), según su CHANGELOG. Los números P222 a P237 de ese CHANGELOG son del estándar, no los
de este proyecto.

- `sitio/formkit/` es la copia de la 1.9.3; `pruebas.yml` y LEEME usan el mismo commit.
- Rodeos quitados: la barra flotante del visor en `revisar.html`, `cotejo.html` y `atender-reposicion.html`, con sus estilos
  (P227 del estándar), y la regla que ponía «¿Descartar…?» a todo lo ancho (P228 del estándar).
- Llega sin tocar nada: girar una sola hoja, ✕ en los diálogos con sus botones fijos abajo, el primer clic después de corregir
  un error ya no se pierde y el nombre completo del botón para elegir archivos.
- `APD.abreDialogo`: los diálogos que abre la página llevan el foco a su primer dato y no a la ✕.
- Rodeos nuevos, propuestos al estándar: «Girar esta hoja» arriba de la hoja (P246), nombre del documento sin cortar (P247) y
  botones fijos que no tapan el campo enfocado (P248). También P249 y P250.
- No se adoptan, porque ninguna pantalla los necesita hoy: los módulos «ocr» y «sugerencia», la hora en lista y los botones
  suaves por color.
- Comparación de todas las pantallas de `estados-sitio.mjs` antes y después, a 390 y 1366 px: al abrirlas sólo cambian las que
  muestran el visor.
- Pruebas: versión de la copia, piezas del estándar sin repetir, diálogos con `APD.abreDialogo`, y ✕ y campo libre en «Cancelar
  acreditación».
- Las 55 partes de las pruebas del sitio, examen, volumen, lector, revelado y acomodos, en verde. «nuevo 3» de la sesión del
  23/10 fallaba de vez en cuando, también con la 1.9.1, porque medía antes de que llegaran los datos: ahora los espera.
- Base, correos, lineamientos y tablero, sin cambios.

## 2026-12-24 · Bloque 207 · Estándar de formularios 1.9.4

Sube de la 1.9.3 a la 1.9.4 (`62d091f`), según su CHANGELOG, y quita los rodeos que el estándar ya resuelve.

- `sitio/formkit/` es la copia de la 1.9.4; `pruebas.yml` y LEEME usan el mismo commit.
- `app/apd.css`: sin las reglas de la franja de la revisión (P238), los títulos sin recuadro (P239), la barra y las hojas del
  visor (P246 y P247), los botones fijos de los diálogos (P248) y la ayuda de «Mi perfil» (P250).
- `app/apd.js`: sin `APD.abreDialogo` (P249; ahora `FormKit.abreDialogo`, con el foco en el primer dato) ni `vigilaFocoArchivos`
  (P153).
- `app/excepciones.js`: la confirmación escrita es la del estándar (P234; allá es P240), con sus textos de usted en
  `mensajes-usted.js`. Los tres esquemas del servidor llevan la palabra y la comprueban.
- Cambia a la vista: pulsar el botón antes de escribir la palabra dice «Escribe CANCELAR para confirmar.» y lleva al campo.
- Comparación de las 65 pantallas de `estados-sitio.mjs`, a 390 y 1280 px, con la 1.9.3: las 130 imágenes son idénticas.
- Diálogos con formulario, recorridos con Tab a 320, 390 y 1280 px: ningún campo queda tapado por los botones.
- Hallazgo nuevo para el estándar: P251 (el diálogo salta al tocar una opción que apenas asoma; ya pasaba con la 1.9.3).
- Pruebas: versión de la copia, sin rodeos del proyecto, mensaje de la confirmación escrita de tú y de usted, y cuatro casos
  del servidor con la palabra. Las 55 partes del sitio, examen,
  volumen, lector, revelado y acomodos, en verde.
- Base, correos, lineamientos y mapa del trámite, sin cambios.

## 2026-12-24 · Bloque 208 · Notas del examen, en los archivos privados

- Las notas de trabajo sobre los exámenes viven en los archivos privados del Proyecto.
- Sólo documentos: el sitio, la base, los correos y los lineamientos no cambian.

## 2026-12-24 · Bloque 209 · Permisos por perfil en la base

Las reglas nombran a quién sí puede, en lugar de a quién no. Liber lo pidió en la ficha del 24/12/2026.

- Costo de cada curso y cuota de reposición: sólo la administración, con motivo y publicación.
- Calificación: el examen en línea, la persona instructora de ese grupo o la administración. El origen lo pone la base.
- Grupos e inscripciones: los perfiles de `perfiles_arman_grupos`; Capacitación cambia lo suyo; sólo el sistema inicia y cierra.
- Cancelar una solicitud: los perfiles de `perfiles_cancelan_solicitud` (D1 del 20/12/2026). Las pantallas usan los dos parámetros.
  «Concluida sin atender» sólo la pone la base al registrar la cita o la revisión, o el sistema.
- Folios: un número que pasa del largo previsto va completo. Una persona inicia hasta 5 solicitudes en un día
  (lo comprueba la base; el sitio de prueba no lo aplica).
- Permisos de las funciones de la base: la cuenta del servicio sólo llama las que usan sus reglas. REGLAS dice con qué cuenta se
  instala en el SIA.
- Los ficticios entran con el perfil de su trabajo, y el inicio y el cierre de los grupos los registra el sistema.
- Pendiente nuevo: P252, crear la cuenta confirmando el correo.
- Pantallas a la vista, correos y lineamientos, sin cambios.

## 2026-12-24 · Bloque 210 · Los correos de cuenta llevan un código

Decisión de Liber del 24/12/2026, para seguir lo que el SIA ya usa. Sustituye el enlace de un solo uso del 17/10/2026.

- Cuenta nueva: el código de invitación del SIA, de 6 números y vigente 72 horas (P252). Contraseña olvidada: 6 números, vigente
  15 minutos (P13).
- `index.html` y `entrar.html`: «te llegará un código a tu correo para crear otra». Es el único cambio a la vista.
- El cambio de correo queda sin decidir (P55). P30, resuelto: el formato de la contraseña es el que ya usan los ficticios.
- Reglas del SIA para los avisos, en `docs/AVISOS-POR-CORREO.md` (P23): los que no son de cuentas los autoriza antes el SIA.
- Base y lineamientos, sin cambios. Lista de correos, al día.

## 2026-12-25 · Bloque 211 · Estándar de formularios 1.9.7

Sube de la 1.9.4 a la 1.9.7 (`cabdd60`), según su CHANGELOG, y corrige lo de formularios que encontró el repaso del 25/12/2026.

- `sitio/formkit/` es la copia de la 1.9.7; `pruebas.yml` y LEEME usan el mismo commit.
- Barra de pasos: la del estándar y la vertical de «Revisar» y «Cotejo documental» (`personal.js`, `apd.css`) dicen el estado
  debajo del título.
- Los 11 campos que señalaba `auditar-campos.mjs` (cuenta, datos, solicitud y ventanilla), corregidos: 244 campos en 37
  archivos, sin hallazgos. El auditor corre en las pruebas de GitHub.
- Avisos (FRM-40): foco al aviso que responde a una acción (examen suspendido, asistencia, datos, excepciones, borradores);
  la lectura de documentos y el tiempo del examen, siempre a la vista y sin quitar el cursor; las fallas se quedan hasta
  quitarlas. `APD.avisoQuieto` pinta los avisos que son parte de la pantalla sin moverla (P254).
- `apd.css` y `documentos.css`: sin `!important` ni colores sueltos. La credencial se ve e imprime igual.
- «solo» sin acento en los textos a la vista, los mensajes de la base y los ficticios.
- Las reglas de la base no cambian, sólo la ortografía de sus mensajes. Lineamientos, correos y mapa del trámite, sin cambios.

## 2026-12-25 · Bloque 212 · Menú lateral al estándar 1.6 y «Configuración» junto a su valor

Parte B del repaso contra las skills, que Liber eligió el 25/12/2026.

- `personal.js` (pintaSesion): abierto desde 1280 px, contraído de 1024 a 1279 y en las pantallas de trabajo; lo elegido se
  recuerda por ancho y tipo de pantalla (`bandeja`, `trabajo` y sus `-angosta`). Contraído, el ratón lo abre encima a los 200 ms
  y se cierra 300 ms después de salir; Escape lo cierra. Solo lo abre un ratón que se mueve, y se cierra si el teclado lleva el
  foco a la página: con el ratón quieto sobre la columna tapaba las casillas de «Armar grupo» que se recorren con Tab.
  Los nombres de la flechita son los del estándar.
- La flechita no abre el menú al pasar sobre ella: en la referencia del estándar el botón se mueve antes del clic (P255).
- Las secciones se desplazan dentro de la columna y la actual queda a la vista. Se quita la excepción de menos de 700 px de alto:
  una portátil común tiene unos 650 y, con el menú abierto, la columna dejaba su ancho vacío al bajar.
- La bandeja de revisión se cortaba 47 px a 1280 con el menú abierto: hasta 1439 px lleva menos aire entre columnas y,
  hasta 1365 px, la modalidad debajo del tipo.
- `configuracion.html` y `configuracion.js`: el formulario se abre debajo de su valor; ya no repite el valor actual.
- Pruebas: SOLO=menu cambia al comportamiento nuevo (ratón, flechita, Escape, memoria, ventana baja, tablas completas) y
  SOLO=configuracion3 comprueba el lugar del formulario y el foco.
- Base, lineamientos, correos y mapa del trámite, sin cambios.

## 2026-12-25 · Bloque 213 · Documentos al día

Parte C del repaso contra las skills, que Liber eligió el 25/12/2026. No cambia ninguna pantalla, regla ni correo.

- ETAPA-1 y ETAPA-2 describen solo lo vigente, contrastado con las pantallas y el código de la versión de prueba 0.162. La historia
  que tenían sigue en DECISIONES, en esta bitácora y en el historial del repositorio. La sección 2e de ETAPA-2 (P159) conserva su número.
- DECISIONES-SIA: dice qué guía manda, los seis perfiles, el espacio contado en el servidor y en el respaldo, y las preguntas
  que siguen abiertas, con tres nuevas (11 a 13).
- LEEME: estado de las etapas, documentos que faltaban en la tabla, correo y espacio, y los grupos ficticios.
- P27 y REGLAS dicen los seis perfiles que usan las pantallas y P28 pide el espacio en los dos lugares. Pendiente nuevo: P253, cierre de la
  sesión por falta de uso. Liber lo decidió el mismo día: 30 minutos la persona, 60 el personal, sin segundo paso al lanzar.

## 2026-12-26 · Bloque 214 · Menú de pruebas del estándar 1.3

Liber lo eligió en la ficha del 25/12/2026, tras el repaso contra las skills. Sustituye el menú propio (bloque 100).

- `construir-sitio.mjs` (paso 2c) copia `menu-de-pruebas/menu-de-pruebas.js` del estándar a `sitio/app/`, del mismo commit que los
  formularios (`cabdd60`), y cambia seis líneas para que sus estilos pasen la política de contenido (P258).
- `app/pruebas.config.js` (nuevo): 12 personas, 48 pantallas, «Un trámite de principio a fin» (17 paradas) y cómo se abre cada
  una. `app/pruebas.css` (nuevo): los estilos de la prueba salen de `apd.css`.
- `app/casos-prueba.js`: cada caso dice qué debe pasar. Dos casos mostraban a otra persona y se corrigen: «Vencida hace más de un
  año» caía en alguien con otra acreditación vigente, y «En espera de grupo», en un dictaminador.
- `app/pruebas.js`: sólo llenar, saltar obligatorias, lo guardado y los avisos. Sale el botón fijo de abajo y lo que las pantallas le
  reservaban.
- Lo fijo de arriba (menú lateral, franjas, visor, encabezados de tabla y barra del examen) baja lo que mide la barra (`--sb-arriba`).
- El recorrido con una sola persona se conserva y se empieza en «En esta pantalla».
- Pruebas: `probar-menu` (nuevo, también en GitHub) pasa por todas las paradas en teléfono y computadora; `herramientas/menu-pruebas.mjs`
  reúne lo que las demás usan del menú. Las revisiones del botón fijo ahora vigilan la barra.
- Revisión de otro hilo: la parada «Atender la cita» abría una cita ya cotejada en parte y ahora abre la de la parada anterior;
  «Cargar una factura ficticia» en «En esta pantalla» pone el PDF y el XML; en teléfono la franja amarilla no repite lo que ya
  dice la barra. `probar-menu` comprueba que la cita se atiende y que la factura se registra.
- Cuatro hallazgos para el estándar: P258 a P261. «Ir al contenido» y los avisos que llegan solos bajan lo que mide la barra.
- La franja enlaza ahora «Proceso y reglas» (`docs/PROCESO-Y-REGLAS.md`) en lugar del mapa del trámite, que queda en el tablero privado.
- Reglas del trámite, base, lineamientos y correos, sin cambios.

## 2026-12-26 · Bloque 215 · Estándar de formularios 1.9.8

Sube de la 1.9.7 (`cabdd60`) a la 1.9.8 (`6bd4e31`), según su CHANGELOG.

- `sitio/formkit/` es la copia de la 1.9.8; `pruebas.yml` y LEEME usan el mismo commit. El menú de pruebas sale de ese commit y no
  cambia.
- Lo escondido no se guarda en el equipo (P255 del estándar). Al subir la versión sin más, quien recuperaba su borrador de
  dictaminador perdía la situación de su licenciatura y, si podía pedir las dos acreditaciones, sus años de experiencia: dependen
  de datos que calcula la página y no van en el borrador. `solicitud.js` los calcula antes de reponer los valores (P262).
- `config-solicitud.js`: un documento escondido tampoco se guarda con el borrador ni vuelve de uno anterior (P263).
- No había rodeos del proyecto que la 1.9.8 resuelva. El cambio de las listas (P256 del estándar) no se nota: las del sistema no
  llevan detalle junto al nombre.
- Pruebas: SOLO=escondido (nuevo) cubre lo anterior y, en las 11 páginas con preguntas condicionales, escribe en lo escondido y
  confirma que no se envía. Sin los dos arreglos, falla en cuatro comprobaciones.
- 130 vistas (65 pantallas y casos, a 390 y 1280 px) comparadas con la 1.9.7: idénticas.
- Base, lineamientos, correos y mapa del trámite, sin cambios.

## 2026-12-26 · Bloque 216 · Contrato entre las pantallas y el servidor (bloque 1 de la mudanza al SIA)

Visto bueno de Liber el 26/12/2026. Solo define la conexión: no hay servidor ni cambian las pantallas o la base.

- `docs/contrato-api.json` (la fuente), `herramientas/generar-contrato.mjs` y su plantilla producen `docs/CONTRATO-API.md`: 100
  llamadas con quién las usa, qué recibe, qué guarda, qué devuelve, sus errores y sus correos.
- La herramienta se detiene si el contrato no coincide con las tablas, los permisos de `apd_api`, los códigos de error, los 33
  esquemas de formularios, las pantallas, los perfiles de los parámetros, los avisos o las acciones de la versión de prueba.
  Corre en las pruebas de GitHub.
- Los campos de cada lectura salen de medir qué lee de verdad cada pantalla durante las pruebas del sitio.
- Archivos: se suben antes que el formulario, uno por uno.
- Lo que falta en la base, lo que debe contestar el SIA y las decisiones de Liber quedan en las secciones 7, 9 y 10.
- Los correos usan los números y los casos de `sitio/app/correos.js`, y la herramienta lo comprueba pantalla por pantalla.
- Pendientes nuevos P264 a P270: lo que se agrega en los bloques siguientes. ETAPA-2, sección 2e, usa el 400 del contrato.
- Lineamientos, correos y mapa del trámite, sin cambios.

## 2026-12-26 · Bloque 217 · Los correos, contra las reglas del SIA

Los 42 correos se revisaron contra las reglas del SIA del 24/12/2026: texto corto con enlace, sin datos personales en el cuerpo ni adjuntos.

- `correos.js`: los textos que se ven en pantalla quedan juntos en `TEXTOS`, uno por correo y caso; cada pantalla solo dice cuál toca.
  Salen nombre, CURP, números de acreditación y expediente, calificación, motivos, observaciones, montos, cuenta y adjuntos. «Ver el correo»
  muestra el botón y, debajo, la dirección escrita. T3 no lleva enlace: la cuenta está bloqueada.
- `tramites.js`: enseña lo que solo decía el correo: por qué se reabrió la solicitud, qué faltó corregir al cerrarse por oportunidades y qué
  adscripción o estudios se corrigieron. En una solicitud reabierta ya no sale además el aviso de inasistencia.
- `pago.js`, `tramites.js` y `documentos.js`: con un cotejo documental regresado después de terminado, el pago ya se verificó: «Mis trámites» dice que no se
  pague otra vez y no muestra los datos de pago ni su hoja; el documento de la cita tampoco (revisión independiente del 26/12/2026).
- Pruebas: SOLO=correos mide cada texto (hasta 480 caracteres, enlace, sin adjuntos), y cada captura revisa que «Ver el correo» no lleve
  datos personales.
- P23: queda pendiente la autorización del SIA para los avisos que no son de cuentas.
- Base, lineamientos y mapa del trámite, sin cambios. La lista de correos del proyecto se actualiza al publicar.

## 2026-12-26 · Bloque 218 · Ficha del proyecto y criterios de aceptación

Parte D del repaso contra las skills del 25/12/2026. Solo documentos.

- `docs/FICHA.md`: problema, dueño, usuarios, indicadores con los campos de la base de donde salen, medición y qué falta para lanzar.
- `docs/CRITERIOS.md`: 30 criterios con su regla, su prueba y su estado. Ninguno se da por cumplido, porque no hay servidor.
- Lo que no consta quedó entre corchetes: nombre del dueño del proceso, personas por perfil y la meta del indicador principal.
- Tres decisiones de Liber en DECISIONES. La renovación desde 90 días antes se construye en otro bloque: mientras, el sistema sigue
  con la ventana de 30 días.
- Sitio, base, lineamientos y correos, sin cambios.

## 2026-12-26 · Bloque 219 · Permisos por perfil en la entrega, la reposición y la asistencia

Sigue al bloque 209: las reglas de la base nombran a quién sí puede. Liber lo aprobó en la ficha del 26/12/2026.

- Parámetro nuevo `perfiles_atienden` (nivel C): atención de trámites y administración cargan los documentos de la cita y de la
  entrega, registran la entrega de la credencial y atienden las reposiciones.
- Asistencia y pase de lista: la persona instructora de ese grupo o la administración, igual que la calificación
  (`apd.lleva_el_grupo`).
- Un documento cargado deja de ser el vigente sólo por las reglas de la base.
- PROCESO-Y-REGLAS y REGLAS, al día. A la vista, sólo un renglón nuevo en «Configuración».
- Lineamientos, correos y pantallas, sin cambios.

## 2026-12-26 · Bloque 220 · Fallas de la auditoría corta de pantallas

Liber eligió corregirlas todas en un solo bloque (26/12/2026): B1-01, B1-02, B1-03, B4-01, B4-02 y P256.

- **Botones de las tablas (B1-01).** Desde 760 px, una tabla con botones que no cabe en su espacio se ve en tarjetas, con su botón
  a la vista (`personal.js`, `acomodaTablas`; `apd.css`, `[data-tarjetas]`). Se mide cada tabla, porque el espacio depende también
  del menú, abierto o plegado. Al medir apareció la misma falla en «Grupos» de Capacitación («Asignar instructor y confirmar») y
  quedó corregida.
- **Asistencia (B4-01).** El aviso trae el nombre de quienes faltan por marcar, con enlace a cada persona (los primeros cinco y
  cuántos más); cada fila dice «Error: falta marcar», ligado a «Sí» y «No». Al marcar a alguien, su error y su enlace se quitan.
- **«Agregar un día inhábil» (B1-02).** Ya no aparece a los perfiles directivo y Capacitación, que no pueden usarlo.
- **«Asistencia por día» (B4-02).** Donde no cabe, recibe el foco del teclado con su nombre y se desplaza con las flechas.
- **Agenda a 320 px (B1-03).** Los días van en dos columnas y ya no se salen de su tarjeta.
- **Menú lateral (P256).** Una sombra en el borde de la lista mientras haya más secciones por ver.
- Pruebas: `SOLO=pantallas26` (nuevo) revisa todo lo anterior y falla con el código previo. `auditar` abre «Configuración»
  también como directivo y Capacitación.
- Para el estándar: P271 (letra en píxeles, B4-03), P272 (tablas que no caben) y P273 (señal del menú).
- Reglas del trámite, base, lineamientos y correos, sin cambios.

## 2026-12-26 · Bloque 221 · Renovar 90 días antes, sin perder vigencia

Decisión de Liber del 26/12/2026; sustituye las del 14/10 (ventana de 30 días y año desde la emisión).

- Base: `dias_antes_renovacion` = 90 y columna nueva `apd.acreditacion.vigente_desde`, que pone la base al emitir: el día siguiente al
  vencimiento anterior si se renueva a tiempo; el de la emisión si ya venció. `vence_en` y los dos años de poda (R62) salen de ahí.
- Situación nueva `por_iniciar`: la renovada ya emitida que todavía no empieza. No opera, no se repone ni se renueva.
- Cancelar la vigente cancela también su renovación por iniciar. Cancelar sólo la renovada deja la anterior hasta su fecha.
- `debe_renovar` mira la acreditación más reciente de ese tipo: con la última cancelada, una anterior vencida ya no obliga a renovar.
- Pantallas: «Mis trámites» enseña las dos y dice con cuál se trabaja; «Verificar», «Acreditaciones», «Entregar», la credencial y el
  comprobante dicen desde qué día vale; correos A0, A1 y A2.
- Datos de prueba: grupo APD-G-2026-007 con cinco renovadas, y un caso nuevo en el menú de pruebas.
- Corregido tras la revisión independiente: si se cancela sólo la renovada, la poda sigue vigente y los dos años se cuentan desde
  la cancelación (`poda_continua_desde`); «Mis trámites» enseña primero la vigente; el correo A8 dice que la anterior vale; una nueva emitida mientras otra vale empieza al día siguiente.
- La que empieza un 29 de febrero vence el 28 de febrero (decisión del 19/10/2026): la base y las pantallas calculaban el 27.
- Cambian los lineamientos (ventana y vigencia) y la lista de correos.

## 2026-12-26 · Bloque 222 · Permisos por perfil en la revisión, la cita y la emisión

Sigue a los bloques 209 y 219. Liber lo aprobó en la ficha del 26/12/2026.

- Los perfiles de `perfiles_atienden` (atención de trámites y administración) revisan los documentos, registran la revisión y lo que
  pasó en la cita, cargan o confirman la fotografía y emiten la acreditación. Queda a nombre de la cuenta en sesión.
- La tarea diaria sigue cerrando las citas que se quedaron en pausa un día anterior (`apd.cerrar_pausas_vencidas`).
- REGLAS, al día. El renglón de «Configuración» cambia de nombre: «Perfiles que revisan, atienden citas y emiten y entregan credenciales».
- PROCESO-Y-REGLAS ya lo decía así en su tabla de permisos. Lineamientos, correos y pantallas, sin cambios.

## 2026-12-27 · Bloque 223 · Permisos por perfil al asignar la cita y al bloquear una cuenta

Continúa el bloque 222. Liber lo aprobó el 27/12/2026.

- La cita de cotejo documental la asignan y reprograman atención de trámites, la Dirección y la administración.
- Una cuenta se bloquea por identidad sólo al registrar en su cita que no es la persona. El estado de una cuenta y el bloqueo de su
  entrada los cambia la Dirección o la administración (`perfiles_reabren`).
- REGLAS, al día. PROCESO-Y-REGLAS ya lo decía así en su tabla de permisos. Lineamientos, correos y pantallas, sin cambios.

## 2026-12-27 · Bloque 224 · El letrero de ayuda dice dónde está el personal de la Secretaría

Liber lo aprobó en la ficha del 27/12/2026.

- «Pídele ayuda a un familiar o a un amigo, o al personal de la Secretaría en el Vivero Nezahualcóyotl», con la dirección y el horario.
- Sale de la plantilla compartida: inicio, «Crea tu cuenta», «Entrar», la solicitud, la corrección de un documento y «Mis trámites».
- Reglas, base, correos y lineamientos, sin cambios.

## 2026-12-27 · Bloque 225 · La cuenta y sus datos de entrada son de la propia persona

Continúa los bloques 222 y 223. Liber lo aprobó en la ficha del 27/12/2026.

- La base reserva a la propia persona crear su cuenta, su contraseña, su correo, su teléfono y la apertura de su sesión.
- La entrada en línea y la carga del registro anterior siguen igual. P55 sigue abierto.
- REGLAS, al día. Lineamientos, correos y pantallas, sin cambios.

## 2026-12-27 · Bloque 226 · La dirección es el enlace al mapa

Petición de Liber del 27/12/2026; ajusta el bloque 188.

- «Lugar de la cita», «Lugar del curso» y «Dónde recogerla»: la dirección completa es el enlace a Google Maps, en azul y con el
  icono al final. Se quita «Abrir en Google Maps». Sin ubicación en `sede_mapa`, la dirección va como texto.
- «Consulta de trámites» usa las mismas tarjetas: el personal también ve la dirección como enlace.
- Pruebas: `SOLO=mapa`, al día. Proceso, lineamientos y correos, sin cambios.

## 2026-12-27 · Bloque 227 · El examen se presenta en el Vivero

Decisión de Liber del 27/12/2026; sustituye la del 17/10/2026 (salón de cómputo del PILARES).

- `examen_lugar` = «Vivero Nezahualcóyotl». Lo muestran «Mis trámites», «Grupos», la ficha del grupo, «Mis grupos» y «Aplicación de
  examen». El aviso de inscripción tenía el lugar escrito a mano: ahora sale del parámetro.
- El pase de lista del último día se llama «Pase de lista del examen»; ninguna pantalla dice «salón de cómputo».
- En «Qué sigue» de «Mis trámites»: «El día 5 presentas el examen. Lugar: …», para que se lea bien con cualquier valor.
- P76 (acuerdo con PILARES) queda resuelto; P75 pide ahora definir el espacio del Vivero y revisar sus computadoras.
- PROCESO-Y-REGLAS (R26, R32 y R36), REGLAS, EXAMEN-SEB y CRITERIOS, al día. Los artículos de los lineamientos y los correos no
  nombraban el PILARES. Los registros con fecha (auditorías, bitácora, maquetas) se quedan como estaban.

## 2026-12-27 · Bloque 228 · El cupo del grupo, lugar por lugar, y sus pasos con la barra del estándar

Liber lo aprobó en la ficha del 27/12/2026, al ver las capturas.

- «Armar grupo», «Agregar personas» y la ficha del grupo muestran un cuadro numerado por lugar, con «Mínimo» y «Límite» bajo el suyo.
  Al empezar el curso, la ficha muestra sólo la cifra. Una sola función, `medidorCupo`, en `app/personal.js`.
- Los pasos del grupo usan la barra de pasos del estándar. Si pasa el plazo para confirmar, el paso dice «el plazo venció el…».
- Base, correos y lineamientos, sin cambios.

## 2026-12-27 · Bloque 229 · Ayuda corta en «¿Qué debe corregir?»

Liber lo aprobó en la ficha del 27/12/2026.

- La ayuda dice dónde lo lee la persona y da un ejemplo: «La persona lo lee en «Mis trámites». Ejemplo: …».
- Igual en el acta de reposición y en el motivo del rechazo.
- Reglas, base, correos y lineamientos, sin cambios.

## 2026-12-27 · Bloque 230 · El material de estudio, sólo con cuenta

Decisión de Liber del 27/12/2026; sustituye la página pública del 18/10/2026.

- `material.html` pide entrar. Sólo se abre con un trámite en espera de curso o con grupo (`APD.examenesPorPreparar`), con el
  material de esa acreditación; quien tiene las dos en curso elige cuál. A los demás les dice cuándo se abre.
- La regla de cuándo se ofrece en «Mis trámites» no cambia; ahora la página usa la misma (`APD.CON_MATERIAL`).
- Si se sale en otra pestaña, el material abierto se cierra.
- En la pantalla del personal se quitan los enlaces a la página pública; cada archivo se abre desde su renglón.
- Contrato de la API: las dos llamadas pasan de «Sin cuenta» a «Trámite de la persona» (`/material` y su archivo). La vista de la
  base `material_publico` se llama ahora `material_publicado`.
- Límite de la versión de prueba: los PDF son archivos del sitio y del repositorio, públicos; quien tenga su dirección los abre. En
  el SIA los entrega la API con la sesión.
- La portada (tarjeta y enlace) la cambia el rediseño de la portada. PROCESO-Y-REGLAS (R70), REGLAS y el catálogo de correos (G1), al
  día. La lista de correos y los lineamientos no cambian.

## 2026-12-27 · Bloque 231 · Portada de dos caminos, contraseña y acceso para personal

Pedido de Liber del 27/12/2026: la portada se veía vacía y mezclaba a quien tramita con quien verifica.

- **Portada** (`index.html`): ilustración propia (`imagenes/portada-arbolado.svg`, sin fotografías ni marcas ajenas) y dos caminos,
  tramitar y verificar. Con la sesión abierta, el primero lleva a «Mis trámites». Sin formulario y sin material de estudio.
- **`pasos-y-requisitos.html`**: lo que estaba al final del inicio, igual.
- **«Mostrar contraseña»** (`app/ver-contrasena.js`): casilla debajo del campo en «Entrar», «Crea tu cuenta», «Crea otra contraseña» y
  «Acceso para personal». El campo lleva `data-sin-mostrar`, del estándar. La casilla la pone el script: el lector de esquemas del
  estándar la tomaba por parte del campo anterior.
- **Contraseña olvidada**: `recuperar.html` y `nueva-contrasena.html`, con el formato propio `codigo-correo`. El botón del
  correo llega a `#codigo`; como se puede abrir en otro equipo, ahí se escribe la CURP y «Tengo un código» lleva directo. La CURP nunca
  va en la dirección. No se manda ningún correo: el código ficticio se dice en la pantalla.
- **`acceso-personal.html`**, simulado con los usuarios ficticios de cada perfil. «Cerrar sesión» del personal lleva ahí.
- Contrato de la API: `cta-olvide` y `cta-codigo` ya tienen su pantalla y su formulario.
- Menú de pruebas: cuatro paradas nuevas. Pruebas: `SOLO=portada`, en teléfono y escritorio.
- Lista de correos: sin cambios (C1 y C3 ya estaban). Lineamientos, base y reglas del trámite, sin cambios.

## 2026-12-27 · Bloque 232 · Página de ayuda para el personal y para quien hace el trámite

Liber la pidió el 27/12/2026 y aprobó la maqueta para ambos. Decisión en `docs/DECISIONES.md`.

- `ayuda.html`: cada perfil ve sus tareas con pasos y el botón a la pantalla, qué hacer si algo se atora, a quién acudir y las
  palabras del sistema. Antes sólo describía las secciones del menú (`DESCRIPCIONES_MENU` y `descripcionDe`, eliminadas).
- `ayuda-tramite.html`, nueva y sin cuenta: qué hacer según el estado de la solicitud, preguntas frecuentes, palabras y con quién acudir.
- `app/ayuda-pinta.js`, común: buscador por inicio de palabra y sin acentos, índice y secciones. Los plazos, horarios, cupos y
  calificaciones salen de los parámetros y los cursos.
- Letrero de ayuda: enlace a la página, en otra pestaña para no perder lo escrito.
- Manuales: su sección está lista y no se muestra hasta que existan (P274, nuevo).
- Pruebas: `SOLO=ayuda` comprueba, por perfil, que haya respuesta para cada sección de su menú y que cada botón o pantalla que se
  nombra exista con ese nombre: si un cambio renombra un botón, la prueba avisa que hay que corregir la ayuda.
- Reglas del trámite, base, lineamientos y correos, sin cambios.

## 2026-12-27 · Bloque 233 · Páginas de error y avisos

Liber lo aprobó en la ficha del 27/12/2026 («Sí, todos»). El inventario está en `docs/PAGINAS-DE-ERROR.md`.

- Siete páginas completas y doce avisos, con una sola pieza (`sistema.js`) que el generador pone en todas las pantallas; sus
  textos y direcciones van aparte (`sistema.config.js`), para que sirva en otro sistema.
- `404.html` y `mantenimiento.html` abren solas, sin el resto del sistema. Las pone el servidor web (P275).
- «¿Necesitas ayuda?» dice a dónde ir y enlaza la página de ayuda (`ayuda-tramite.html`, bloque 232).
- La sesión se cierra a la hora sin uso y a las 12 horas como máximo. Antes no se cerraba en la versión de prueba.
- Una sección que no es del perfil ya no se abre. Un folio ajeno contesta lo mismo que uno que no existe.
- Parámetro nuevo `mantenimiento_programado`, en «Configuración», con sus reglas en la base.
- Menú de pruebas: 23 paradas en «Cuando algo sale mal».
- Pendientes nuevos: P275, P276 y P277. P253 queda al día. Correos y lineamientos, sin cambios hasta decidir P277.

## 2026-12-28 · Bloque 234 · La versión en las páginas que abren solas

- `404.html` y `mantenimiento.html` llevan la versión escrita en el pie y `nueva-version.mjs` no la cambiaba: la 0.176 decía 0.175.
  Ahora la sube junto con las demás. `SOLO=errores` compara las dos.
- Decisiones, pendientes, correos y lineamientos, sin cambios.

## 2026-12-28 · Bloque 235 · Plazo de corrección ampliado por falla del sistema

Liber lo decidió en la ficha del 28/12/2026 («Un día hábil por día de falla»). Cierra P277.

- Base: tablas nuevas `falla_sistema` y `ampliacion_correccion` (a quién y hasta cuándo, para que el calendario no acorte lo avisado),
  y `apd.limite_correccion`. Sólo la administración la registra; de hoy o
  de un día hábil anterior, una vez por día. Se amplía un día hábil a quienes vencían ese día, contado desde el registro.
- «Configuración», sección «Fallas del sistema»: antes de registrar dice cuántas solicitudes se amplían y hasta cuándo.
- «Mis trámites» y la notificación de observaciones dicen el plazo nuevo y por qué. La ayuda del trámite y la del personal lo explican.
- Correo nuevo S11; la lista pasa de 42 a 43.
- Datos ficticios: una solicitud que vence hoy y otra ya ampliada; parada nueva en el menú de pruebas.
- Pruebas: doce casos en `probar-base`, dos en `probar-esquemas` y `SOLO=falla` en `probar-sitio`.
- Lineamientos: art. 30, párrafos segundo y tercero (versión 0.19, en su propio hilo).

## 2026-12-28 · Bloque 236 · «Configuración» avisa antes de perder un cambio sin guardar

Cierra P257.

- Con algo escrito sin guardar, abrir otro valor pregunta «¿Descartar el cambio?»; «Seguir editando» regresa al campo. Al salir de
  la página pregunta el navegador, como en las demás pantallas del personal. «Cancelar» descarta sin preguntar.
- Vale para los cuatro formularios: valores (con el mantenimiento programado), cupos, días inhábiles y fallas del sistema.
- Usa el módulo «cambios» del estándar de formularios, que compara con lo que había al abrir; el generador ya lo copia.
- Pruebas: `SOLO=configuracion3`. Decisiones, correos y lineamientos, sin cambios.

## 2026-12-28 · Bloque 237 · Recuperar la cuenta sin acceso al correo

Cierra P242 y reduce P55 al cambio que hace la propia persona en «Mi perfil».

- «Corregir un dato» tiene «Correo de su cuenta»: sólo con la persona presente (en su cita o en la oficina), con la casilla de
  identidad, el correo dos veces y el motivo. No se ofrece a quien no tiene cuenta en línea; con la cuenta bloqueada dice por qué no.
- Al guardar: dos avisos C4 (al correo nuevo y al anterior), se cierran las sesiones de la cuenta y la pantalla dice qué hace la
  persona antes de irse. La contraseña la crea ella con su código; el personal no la ve.
- Base: dato `correo` en `dato_corregible`, origen `sede` y el contexto `apd.identidad_revisada`; el resto de la cuenta sigue
  siendo sólo de la persona. Errores nuevos: `correccion_sin_identidad`, `correo_cuenta_bloqueada` y `correo_sin_cuenta`.
- La ayuda del trámite y la del personal lo explican. Parada nueva en el menú de pruebas.
- Correos: el texto de C4 queda escrito; la lista sigue en 43. Lineamientos, sin cambios.
- Pruebas: casos nuevos en `probar-base` y `SOLO=corregir-correo` en `probar-sitio`.
- Depende del SIA: que el servidor invalide los códigos ya enviados al correo anterior.
- Pendiente nuevo: P281, lista de estos cambios para la Dirección.

## 2026-12-28 · Bloque 238 · Estándares de acceso, de errores y avisos, y formularios 1.10.1

Pedido de Liber del 27/12/2026: que las páginas de error y la de entrada sean un estándar y cada proyecto solo las adapte.

- Formularios, de 1.9.8 a 1.10.1. Se quitan `ver-contrasena.js`, `data-sin-mostrar` y el formato propio `codigo-correo`: la casilla
  «Mostrar contraseña» y ese formato ya los trae el estándar.
- Acceso 1.1: `entrar.html` y `acceso-personal.html` las pinta el estándar. `recuperar.html` y `nueva-contrasena.html` se quitan;
  ahora son `entrar.html#olvide` y `entrar.html#codigo`. El botón del correo (`index.html#codigo`) sigue sirviendo.
- Errores y avisos 1.0: sustituye a `sistema.js`, `sistema.css`, `arranque.js` y las plantillas de 404 y mantenimiento.
- Corrige de paso lo que el estándar ya había corregido: al volver el internet ya no se recarga encima de lo escrito (pasaba en la
  solicitud con el curso elegido); un envío cortado o con falla del servidor se revisa antes de pedir otro; esa revisión tiene
  límite de tiempo; la primera petición de la sesión se repite si falla; y lo escrito en una ventana cuenta como a medias.
- Cambia a la vista: la entrada lleva la ilustración de la portada; al personal, sin nada a medias, la sesión terminada lo lleva a su
  entrada; la página que no existe solo ofrece ir al inicio.
- La contraseña conserva sus 12 caracteres (P252). Lo comprueban las pruebas.
- El esquema del servidor de las tres partes de la entrada sale de `herramientas/plantillas/acceso/`; una prueba compara sus campos
  con los de la pantalla.
- La entrada conserva «a un familiar o a un amigo» (decisión del 26/10/2026). Al salir porque terminó la sesión, el navegador no pregunta
  si se quiere salir, aunque haya un documento sin guardar.
- «Contraseña olvidada» dice a dónde ir a quien ya no usa ese correo (P242): el texto del estándar no lo traía.
- Pendientes nuevos, para la siguiente versión de los estándares: P278, P279 y P280. P252 y P275, al día.
- Correos: el botón de C4 («Crear otra contraseña») lleva a `entrar.html#olvide`; los textos no cambian.
- Base, reglas del trámite y lineamientos, sin cambios.

## 2026-12-29 · Bloque 239 · «Catálogos» avisa antes de perder un cambio sin guardar

El mismo aviso del bloque 236, ahora en «Catálogos». Pedido de Liber del 29/12/2026.

- Con algo sin guardar, abrir otro cambio (corregir, juntar, ocultar o volver a mostrar) pregunta «¿Descartar el cambio?»; «Seguir
  editando» regresa al campo. Al salir de la página pregunta el navegador. «Cancelar» descarta sin preguntar.
- Usa el módulo «cambios» del estándar de formularios.
- Pruebas: `SOLO=catalogos2`. Decisiones, pendientes, correos y lineamientos, sin cambios.

## 2026-12-29 · Bloque 240 · La bandeja de revisión marca los atrasos en días hábiles

Cierra P199. Liber lo aprobó el 29/12/2026.

- `APD.habilesEntre` cuenta como `apd.dias_habiles_entre`, con el calendario de días inhábiles. La usan la bandeja, el aviso
  «N atrasadas» del menú y el indicador «Por revisar».
- El plazo sale de `dias_habiles_revision`; se quitaron los valores de prueba (3 y 10 días naturales) y la nota «Pendiente … (P02)»,
  que ya estaba resuelto. En ámbar desde 3 días hábiles antes de que venza; atrasada, al pasarlo.
- Textos: columna «Espera (días hábiles)», la cuenta y la nota al pie de la tabla.
- La bandeja abierta en otra pestaña se vuelve a pintar si cambia el plazo o un día inhábil.
- Pruebas: `SOLO=visual` revisa el último día del plazo, el siguiente, un sábado, un día inhábil y otro plazo; `probar-volumen`, al día.
- Correos, base y lineamientos, sin cambios (el art. 29 ya dice diez días).

## 2026-12-29 · Bloque 241 · Operar en el Vivero sin internet

Pedido de Liber del 29/12/2026: que un corte de internet o de luz no detenga el trabajo ni pierda lo marcado (P218).

- Asistencia y pase de lista del examen: sin señal se guardan en el equipo, con la hora real, y se envían solos al volver. Un aviso
  dice cuántos registros esperan; si alguno no se acepta, queda a la vista con su motivo. Pieza nueva: `sitio/app/cola-envio.js`.
- Asistencia: lo marcado sin guardar se conserva si la página se cierra o se apaga el equipo.
- Pase de lista: sin conexión no se generan códigos; salen al volver la señal.
- Cita de cotejo documental: si se corta a la mitad, «Cotejo documental» la señala y al abrirla ofrece seguir donde iba o empezar de
  nuevo. Los documentos se bajan al abrir la cita, para verlos aunque se vaya la señal. El resultado se registra con conexión.
- Sin señal, un enlace a otra pantalla avisa en vez de perder la que está abierta.
- Lo que halló la revisión del PR: la sesión que vence durante el corte ya no cierra la pantalla; un «No llegó» tardío no quita a
  quien ya empezó su examen; y si la persona cargó otro documento a media cita, se pide compararlo otra vez.
- Límites: la pantalla debe estar abierta antes del corte; y lo pendiente vive en ese equipo y en la cuenta de quien lo marcó.
- Menú de pruebas: «Quitar la conexión» en Asistencia, Aplicación de examen y Atender una cita.
- Contrato de la API: apartado «Lo que llega tarde». Decisión SIA 8, cambiada. Correos, base y lineamientos, sin cambios.
- Pruebas: `SOLO=sin-internet`, con la red del navegador apagada, en teléfono y en computadora.

## 2026-12-29 · Bloque 242 · Fallas que se verían en una demostración, y el acuse de la solicitud

Ocho fallas y una más del acuse, encontradas al revisar la 0.181. Liber aprobó corregirlas el 29/12/2026. Casi todas salían solo al
hacer un trámite después de otro: las pruebas empezaban cada caso de cero.

- **Solicitud (C7-01).** El acuse de la solicitud anterior tapaba 24 horas el formulario de la siguiente, el de después de cancelar y
  el de la segunda corrección del mismo día. Ahora solo vuelve al recargar la página en que se envió, y vuelve completo.
- **Examen (E3-01).** El segundo clic de un doble clic en «Enviar mis respuestas» caía en «Sí, enviar mis respuestas». «Sí» no
  responde el primer medio segundo ni a ese segundo clic. Se propone al estándar (P282).
- **Acuse de la solicitud (B3-01).** Lista solo lo que la persona cargó hasta el envío, con la fecha del envío; ya no la factura, la
  fotografía de la credencial, el comprobante de recepción ni las correcciones. Falta que el servidor lo guarde fijo (P283).
- **Citas (C4-06).** El horario de las 9:30 se contaba como «9:30» y se buscaba como «09:30»: nunca salía lleno.
- **Versión de prueba: una sola línea de tiempo (C4-02, C4-03).** `archivos-prueba.js` aplica todo en el orden en que pasó, en vez de
  todas las solicitudes, luego los grupos y al final las acreditaciones. Cancelar a una persona ya no deshace su grupo, y se puede
  iniciar otra solicitud después de cancelar, acreditarse o reprobar.
- **Versión de prueba, lo demás.** La entrega se registra en los cursos de cinco días (C4-01); el aviso «No presentaste tu comprobante
  de pago» no reaparece en una cita posterior (C4-07); el nombre corregido llega a «Verifica una acreditación» (C8-01). Un registro
  dañado se descarta solo, sin descartar los demás de su folio.
- Pruebas: `npm run probar-tramites` (nueva, también en GitHub) recorre los cuatro cursos de punta a punta, dos trámites seguidos de la
  misma persona y un caso por falla, en teléfono y computadora; el doble clic, en siete tamaños. En la 0.183 fallan 41 de sus comprobaciones.
- Base, reglas, correos y lineamientos, sin cambios.

## 2026-12-29 · Bloque 243 · La acreditación se emite el día del examen

Decisiones de Liber del 29/12/2026.

- Base: `apd.emitir_al_aprobar` emite la acreditación al registrar el examen aprobado, con `examen.presentado_en`. También cuando
  la calificación se registra o se recalcula después. Si la factura es PPD, la solicitud se queda en `aprobada` y se emite a mano
  el día en que se confirma el pago, con esa fecha.
- `examen_captura` bloquea primero la acreditación que se renueva, en el mismo orden que la cancelación: las dos a la vez no se traban.
- Pantallas: «Entregar la credencial» queda en dos pasos (identidad y fotografía; comprobante y entrega). «Credenciales por
  entregar» distingue a quien espera el pago de su institución. «Mis trámites», el resultado del examen, la hoja del resultado y la
  ayuda dicen lo mismo.
- Datos ficticios: las 16 acreditaciones del sistema llevan la fecha de su examen; APD-S-2026-00059 es de una alcaldía que paga
  en parcialidades. La exportación ordena la bitácora también por su detalle, para que repetirla no cambie el archivo.
- Pruebas: cuatro casos en `probar-reglas`, 7e y 7f en `probar-concurrencia`, `SOLO=entrega`, `SOLO=fechas`, `SOLO=recorrido` y el
  examen con y sin parcialidades en `probar-examen`.
- Revisión de otro hilo: quien espera el pago de su institución lee lo mismo en «Mis trámites», la hoja del resultado y el examen; si se
  canceló la acreditación que renovaba, las tres dicen que no se emite otra. Pruebas: `SOLO=fechas` y `probar-examen`.
- En la versión de prueba, la emisión ocurre en el momento del examen, dentro de la línea de tiempo del bloque 242: `probar-tramites`
  revisa en los cuatro cursos que al aprobar ya esté emitida, que una cancelación posterior la encuentre y que la entrega no quede antes.
- `SOLO=sin-internet` toca la etiqueta «No» en vez de forzar la casilla oculta: en la 0.185 fallaba en GitHub si la pantalla se
  desplazaba en ese instante. Las pantallas no cambian.
- Correo G4: el texto no cambia. Lineamientos: se anota la excepción en el art. 45.

## 2026-12-29 · Bloque 244 · Cinco fallas de Firefox y Safari, y formularios 1.10.4

Salieron al probar la 0.181 en los motores de Firefox y Safari. Liber aprobó corregir las 2 altas y las 3 medias el 29/12/2026. En Chrome no se
veían, y por eso las pruebas no las encontraban.

- **Safari: la pantalla no iba al paso nuevo, a los errores ni a la confirmación.** Se corrige en el estándar (`FormKit.enfoca`, 1.10.4). Las
  pantallas del proyecto que muestran algo y lo enfocan en el mismo momento usan ahora esa función. La revisión encontró que «Recibimos tu
  solicitud» seguía fuera de la vista: la función comprueba ahora que se vea y, si no, lo trae. `probar-tramites` lo revisa.
- **Safari sin actualizar: el sistema no funcionaba y no avisaba.** `apd.js` usaba `(?<!…)`, que Safari anterior a 16.4 no entiende. Se
  escribió de otra manera, así que funciona en lugar de solo avisar. `solicitud.js` ya no usa `checkVisibility()`, que no existe antes de
  Safari 17.4. ESLint rechaza las dos formas.
- **Safari, cotejo documental: se perdía el primer clic en «Ver el resultado».** El letrero del botón se volvía a escribir al salir del campo.
  `APD.letrero` solo lo escribe si cambió; también en «Revisar».
- **Firefox y Safari: etiquetas de situación fuera de su borde en las tablas del personal.** Estándar 1.10.4. Donde la tabla pasa a tarjetas la
  etiqueta sigue partiéndose.
- **Firefox: las declaraciones seguían marcadas al recargar la solicitud** (P148). Estándar 1.10.4.
- Formularios de 1.10.1 a 1.10.4, sin usar la 1.10.3: movía la página un instante después de enfocar y cuatro pruebas de GitHub lo notaron. La 1.10.2 limita el ancho de las listas desplegables en Safari.
- Quedan P284 (detalles menores) y P33 (iPhone y Android reales). Correos, base y lineamientos, sin cambios.

## 2026-12-29 · Bloque 245 · Documentos, avisos y correos que decían algo incorrecto

Bloque 2 de la revisión del 29/12/2026, aprobado por Liber ese día.

- **Lugar del curso.** La persona leía «Vivero Nezahualcóyotl» y el personal, el aula. Sale de un solo sitio (`APD.lugarDelGrupo`) en
  «Mis trámites», el aviso del curso, la lista de asistencia, la ficha del grupo, «Mis grupos» y el correo G1. Al cambiarlo en
  «Configuración» vale para los grupos sin terminar y se avisa por correo (G2). Fuera de la sede no lleva la dirección del Vivero.
- **Cita en pausa.** Dura el día en que se puso, como en la base, y no el de la cita: la que se atendía un día después nacía vencida.
  En una segunda cita, la pausa ya no queda tapada por la cita nueva.
- **Cierre por oportunidades agotadas (S7).** A quien ya tuvo cita se le dice a dónde acudir si pagó; antes leía que no pagó nada.
  Qué procede con ese pago sigue abierto (P233).
- **T2.** «Con observaciones» dice hasta cuándo se puede corregir; la pausa, que termina ese día.
- **«Mis trámites».** Revisión fuera de plazo: dice que va con retraso, sin prometer una fecha que ya pasó. Examen suspendido: lo dice, con el
  motivo y qué hacer; también la ficha del grupo y el concentrado. Dictaminador con la poda vencida: manda al trámite que sí se puede.
- **Documentos.** Los de un grupo usan las reglas con que se creó; el aviso del curso lleva la hora del examen. La cita y la lista de
  diez personas se imprimen en una hoja (antes, dos). Un documento que no existe ya no ofrece «Imprimir».
- **«Pasos y requisitos».** Solo lo que trae la persona; la constancia de situación fiscal, solo si quiere la factura con sus datos.
- **Personal.** «Revisar» dice qué documentos trae cada renovación; «Factura» no dice «pago verificado» antes de tiempo; el número de
  expediente se actualiza al terminar el cotejo; la ayuda ya no manda a cambiar costos.
- Observaciones: ya no se recortan a media frase.
- **Grupo terminado o cancelado.** Al cerrarlo, la base guarda en `apd.grupo` el lugar del curso, la hora de salida, el lugar del examen y
  su hora (`curso_lugar`, `hora_salida`, `examen_lugar`, `examen_hora`). Un cambio posterior en «Configuración» ya no altera su aviso, su
  lista ni su ficha; antes, el que cambió de lugar volvía a decir la sede al terminar. Lo halló la revisión de otro hilo.
- Contrato de la API: `inscripcion.examen_suspendido`, las tres columnas nuevas del grupo y los correos `G2.lugar` y `S7.con_cita`.
  Lineamientos, sin cambios.
- Sin cambio, a propósito: «Pendientes de revisión documental» y «En espera de grupo» son decisión de Liber del 21/12/2026.
- Pruebas: `SOLO=documentos2`, una comprobación por texto; con el sitio anterior falla.
- Quedan P290 (tres avisos bajo lo que se ve en teléfono) y P291 (cuándo guarda el grupo su lugar).

## 2026-12-29 · Bloque 246 · Reducción anual de la cuota para el personal de la Secretaría

Pedido de Liber del 29/12/2026: la reducción cambia cada año, porque se emite un oficio. Hasta aquí el sistema rechazaba la factura
de quien pagaba con reducción.

- Base: tabla `apd.reduccion_cuota`, una por año, y en `apd.solicitud` la cuota, el porcentaje y el año con que se calculó lo que
  paga cada persona. La factura se compara con lo que se le indicó.
- «Configuración»: apartado «Reducción de cuota para personal de la Secretaría», para registrar la del año y corregirla con motivo.
  Desde 30 días antes de que venza recuerda registrar la siguiente; al vencer se cobra la cuota completa.
- «Revisión documental»: en «Resultado», una pregunta sólo para quien declaró que trabaja en la Secretaría, con lo que pagaría en
  cada caso. «Mis trámites», los datos de pago, la hoja de la cita, el cotejo documental y «Cargar factura» dicen el monto reducido.
- Datos ficticios: la reducción de 2026 y dos personas nuevas (APD-S-2026-00089 y APD-S-2026-00090). Dos paradas en el menú de
  pruebas. Una explicación en «Ayuda».
- Contrato de la API y esquema del formulario nuevo, al día. Correos, sin cambios: no llevan montos.
- Pruebas: unos 20 casos en `probar-reglas`, tres en `probar-esquemas` y `SOLO=reduccion`, en teléfono y computadora.
- Quedan P285 (reducción autorizada después de la cita), P286 (reporte mensual) y P287 (una frase en los lineamientos).
- Revisión de otro hilo: quien deja de ser personal de la Secretaría antes de pagar pierde la reducción, y «Corregir un dato» lo dice
  antes de guardar; no se registra una de más allá del año siguiente; y la de este año se puede corregir aunque haya vencido.

## 2026-12-29 · Bloque 247 · Base de datos y seguridad

Bloque 3 de la auditoría del 29/12/2026, aprobado por Liber ese día.

- Vaciado tras la prueba: también las facturas. Si una tabla nueva no está clasificada, el guion se detiene sin vaciar nada.
- Permisos en la base: los datos de un curso, los requisitos y los catálogos, sólo la administración y con motivo; la solicitud, sólo
  la propia persona; sin derecho a examen, sólo al cerrar el grupo. Un cambio sin decir quién lo hace no se guarda.
- «Configuración»: cada número con su mínimo y su máximo (columnas nuevas `minimo` y `maximo` en `apd.parametro`); los tamaños, en MB.
  Liber confirmó los valores el 29/12/2026 (P289).
- Facturas en pesos y con el total en cifras; correos sin símbolos imposibles (P288 para el estándar); nombres comparados igual en la
  pantalla y en la base; aniversario del 29 de febrero igual en las dos; al cambiar la contraseña se cierran las demás sesiones.
- Orden de bloqueo al cargar documentos, para que dos cambios a la vez no se traben; índice nuevo en las correcciones.
- Pruebas nuevas: `probar-permisos.mjs` (58 escrituras por 17 contextos), `probar-alteradas.mjs` (19 de 19 reglas alteradas
  detectadas), dos escenarios de concurrencia y `SOLO=limites`. Cinco comprobaciones del sitio que pasaban con la lista vacía ya no.
- `npm run auditar`: sus 549 avisos eran falsos (texto para el lector de pantalla, enlaces con espacio suficiente, vistas de la
  entrada y el menú de pruebas). Ya no los cuenta, revisa cuatro pantallas a la vez y sale con error si halla algo. Hoy: 147 pantallas, 682 botones, sin hallazgos;
  con fallas puestas a propósito en una copia, las halla.

## 2026-12-30 · Bloque 248 · Trabajo del personal

Bloque 4 de la auditoría del 29/12/2026, elegido por Liber ese día.

- **Dos personas a la vez.** En asistencia, «Configuración» y «Corregir un dato», antes de guardar se vuelve a leer lo guardado. Si ya
  no es lo que se veía, no se guarda: la pantalla dice quién lo cambió, cuándo y qué dice ahora. Lo escrito sigue ahí y guardar otra
  vez ya es a sabiendas. En asistencia se enseña en qué personas no coincide.
- **Asistencia y examen, con la administración.** Se abren para cualquier grupo y guardan con su nombre; antes usaban el de la persona
  instructora. Los demás perfiles ven la asistencia en la ficha del grupo.
- **Día inhábil.** Al agregarlo, dice qué citas y grupos ya había ese día, con enlaces. La agenda conserva ese día mientras tenga
  citas por atender.
- **Dos cursos a la vez.** Quien ya tiene curso esa semana no se propone ni se puede elegir, y se dice en qué grupo está. La base lo
  rechaza (`persona_en_otro_curso`), también si dos personas inscriben al mismo tiempo. Liber decidió impedirlo (P292).
- **Factura.** Advierte si es a público en general y la persona la pidió a su nombre, o si el total no es el de su cuota (P293).
- **Enlaces.** Los del contenido conservan el perfil de quien está usando la pantalla.
- **Avisos de «se hizo».** Salen una sola vez y solo si se acaba de hacer. Al cancelar, se comprueba que la sesión sea la misma.
- **Listas.** «Revisión documental» y «Credenciales» conservan la búsqueda al volver. En teléfono, la búsqueda y las otras fechas de la
  agenda quedan bajo un botón y la primera cita se ve al abrir.
- Un folio o una persona que no existe se dice; al cancelar una acreditación, el resultado nombra la renovación que también se canceló.
- Contrato de la API: `vio` en la asistencia y en los días inhábiles, y el rechazo nuevo. Correos y lineamientos, sin cambios.
- Pruebas: `SOLO=personal4`, tres casos en `probar-reglas` y uno en `probar-concurrencia` (2g).

## 2026-12-30 · Bloque 249 · Textos de «Configuración»

Bloque 5 de la auditoría del 29/12/2026 (C5-04, C3-01, C5-11 y B4-01), elegido por Liber ese día.

- **Textos.** Los 63 valores dicen qué son y a quién afectan. Se quitaron claves, números de pendiente, fechas de decisiones y
  nombres de variables; su origen está en `docs/DECISIONES.md`. Nueve nombres más claros. Los perfiles se leen por su nombre.
- **Apartados.** Quince, cerrados al abrir, con cuántos valores tienen y cuántos faltan por completar. Dos nuevos: «Pago y factura»
  y «Credencial». Capacitación encuentra abierto «Curso y examen»; la administración, la reducción de cuota si está por vencer.
- **Buscador.** Por nombre, valor o explicación, sin acentos. No esconde el valor que se está cambiando.
- **«Qué es».** El lector de pantalla dice de qué valor es cada uno.
- **«Mi perfil».** Lo que puede hacer cada perfil, completo según la tabla de permisos; se quitó una nota interna.
- La base acepta los temas `pago` y `credencial` (`parametro_tema_ck`). Ningún valor, permiso, correo ni regla cambió.
- Pruebas: `SOLO=configuracion6`. Las anteriores de «Configuración» abren solas los apartados.

## 2026-12-31 · Bloque por asignar · Documentación y contrato con el SIA

Bloque 7 de la auditoría del 29/12/2026 (B3-03, D1-01, D1-02, D1-03, D1-06, E1-12, E2-02, E2-04, B9-01 y F3-01), elegido por
Liber en ficha.

- **Permisos.** La tabla de `PROCESO-Y-REGLAS.md` decía de más o de menos en once filas; se corrigieron y se agregó «Cambiar la semana
  de un grupo». `npm run comprobar-documentos` compara cada celda con el contrato, los parámetros de la base y las pantallas de cada
  perfil. Se prueba a sí misma: cambia cada celda y exige que se note. Corre en GitHub en menos de un segundo.
- **Versiones.** La credencial, el comprobante de recepción y el modelo de resolución citan los Lineamientos 0.20 (decían 0.11), y la
  versión se escribe en un solo lugar. Los documentos vigentes ya no llevan a mano la versión del sistema.
- **Contrato 0.2.** Límites de uso con cifra por llamada (propuesta, P294), la clave de repetición va con su sesión, orden de los
  candados y un solo reintento ante un cruce, y cabeceras de las respuestas. Propone además borrar a los 7 días las cuentas nuevas
  sin confirmar; falta que Liber lo decida (P294). El contrato compara todos los parámetros de perfiles con sus llamadas.
- **Cambio de correo (P55).** El contrato propone que lo haga la persona con un código al correo nuevo, como ya dicen «Mi perfil» y los
  lineamientos. Falta que Liber lo confirme.
- **Servidor web.** `servidor-web/` trae el fragmento y sus cabeceras (P295). Al probarlo con nginx y todas las páginas se vieron dos
  cosas que habrían fallado en el SIA: las páginas de error necesitan su propia política y los módulos del visor de PDF, su tipo.
- **Respaldo.** Cómo se respaldan los archivos junto con la base, qué no trae `pg_dump`, en qué orden se restaura en un servidor
  nuevo y cómo se comprueba.
- **Restos.** Los avisos por correo usan las mismas claves en todas partes; se corrigieron R40, R48, R63, R64, R65 y R75, el calendario de
  días inhábiles, los parámetros del examen y las licencias de qrcode-generator y ESLint.
- No cambian la base, los permisos, los correos ni las pantallas, salvo la versión citada en esos tres documentos.
