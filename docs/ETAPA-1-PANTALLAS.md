# Etapa 1 · Pantallas públicas y de la persona solicitante

Dice solo lo vigente. Cómo se llegó aquí está en `docs/DECISIONES.md` y en `docs/BITACORA-PROYECTO.md`; lo que falta, en
`docs/PENDIENTES.md`. La versión del sitio es la de `VERSION`; la del Estándar de formularios del SIA, la que dice `LEEME.md`.

Todos los datos son ficticios. El envío, el acceso y la consulta están **simulados** sobre `datos/ficticios.json` hasta la
etapa 3: lo que se hace en la prueba se guarda solo en ese navegador (sección 5). A la persona se le habla de tú.

## 1. Pantallas

| Página | Qué hace | Módulos del estándar |
|---|---|---|
| `index.html` | Portada con dos caminos: «Tramita tu acreditación» (entrar o crear cuenta) y «Verifica una acreditación» (sin cuenta). Al pie, «Acceso para personal». Con la sesión abierta, el primer camino lleva a «Mis trámites» | — |
| `pasos-y-requisitos.html` | Cómo es el trámite, cuándo renovar y los requisitos de cada curso. Sin cuenta | — |
| `entrar.html` | La página de entrada del estándar de acceso, en tres partes: entrar con CURP y contraseña (vuelve a la pantalla de la que se venía, `?volver=`); `#olvide`, pedir el código con la CURP, con la misma respuesta haya cuenta o no; y `#codigo`, escribir el código de 6 números que llega al correo (15 minutos) y la contraseña nueva, de 12 caracteres. A `#codigo` se llega también desde el correo (`index.html#codigo`) y con «Tengo un código». El error nunca dice cuál dato falló. En la prueba, el código se dice arriba de la página | identificadores; estándar de acceso |
| `cuenta.html` | «Crea tu cuenta», en cinco pantallas cortas (sección 2) | acuse, archivos, fecha, identificadores, modal, pasos |
| `solicitud.html` | La solicitud, en cuatro pasos (sección 2). Con `?folio=`, «Corregir y reenviar» | acuse, archivos, combo, copiar, estado, modal, otro, pasos, revision |
| `tramites.html` | «Mis trámites»: solicitudes en curso, acreditaciones y solicitudes anteriores (sección 2) | modal |
| `corregir.html` | Con la cita en pausa, cargar ese mismo día el documento que no coincidió. Solo se pide ése | archivos, resultado |
| `documento.html` | Los documentos de un trámite: los que cargó la persona y los que emite la Secretaría. Lo usan la persona y el personal | estado |
| `reposicion.html` | Pedir la reposición de la credencial por pérdida o robo, con el acta, o por deterioro, sin acta. Con observaciones, cargar el acta corregida | archivos, resultado |
| `datos.html` | «Mi perfil»: identidad de solo lectura, con la explicación de qué hacer si un dato está mal; fotografía, que se puede cambiar mientras no esté confirmada y al renovar; y contacto. Una parte a la vez | archivos, estado |
| `verificar.html` | Verificación pública por número de acreditación: nombre, tipo, fechas y si está vigente. Sin cuenta | identificadores |
| `material.html` | Material de estudio por acreditación, con lo que hay que estudiar de cada documento. Con cuenta y un trámite en espera de curso o con grupo | — |
| `ayuda-tramite.html` | Ayuda: qué hacer según lo que dice la solicitud, preguntas frecuentes, palabras del trámite y con quién acudir, con buscador. Sin cuenta | acordeon |
| `examen.html` | El examen en línea, en el Vivero, con un código y sin cuenta. Sus reglas están en `docs/ETAPA-2-PANTALLAS.md`, sección 2b | estado, modal |

El letrero de ayuda (lugar, dirección y horario) sale de un solo fragmento, `herramientas/plantillas/ayuda.html`, con los
parámetros de la base, y enlaza a la página de ayuda, que se abre en otra pestaña para no perder lo escrito. No lleva teléfono ni correo mientras no estén confirmados (P132).

## 2. Cómo funcionan las tres pantallas principales

**Crea tu cuenta** (`cuenta.html`), una pregunta por pantalla y sin barra de pasos:

1. «¿Quién eres?»: nombre, apellidos y CURP, que se comprueba contra el nombre. La fecha de nacimiento y el sexo salen de la CURP.
2. «¿Cómo te avisamos?»: correo, escrito dos veces, y teléfono.
3. «Tu fotografía»: de frente y obligatoria.
4. «Tu contraseña»: de 12 caracteres o más, escrita dos veces, y el aviso de privacidad.
5. «Revisa tus datos»: lo escrito, con «Cambiar» en cada dato. La contraseña no se muestra.

Si la CURP viene del registro de Kobo y el nombre coincide, se activa esa cuenta y se avisa que hay historial. El borrador
guarda el avance sin la contraseña ni la fotografía. Al pasar al SIA, la cuenta se confirma con un código de 6 números enviado
al correo y la contraseña se crea después del código (P252).

**Solicitud** (`solicitud.html`):

1. «Trámite»: poda y derribo o dictaminador técnico. Si es nueva o renovación lo decide el historial y se informa.
2. «Tu perfil»: adscripción, estudios y, para dictaminador, experiencia. Propone lo de la solicitud anterior y lo dice.
3. «Documentos»: si la factura va a nombre de la persona o a público en general, y solo los documentos de ese trámite, en PDF. La identificación y el comprobante de domicilio ya aceptados se
   reutilizan. La lectura automática avisa si un documento no parece el que se pide; no bloquea (P217).
4. «Revisión»: resumen y envío. El acuse da el folio y se puede descargar.

Al corregir, solo se pide lo observado. Hay dos oportunidades (parámetro `oportunidades_correccion`), y la pantalla dice cuántas
quedan. Lo que no coincide en el cotejo documental no cuenta.

**Mis trámites** (`tramites.html`): la ayuda va bajo el título. Cada solicitud muestra, en este orden: curso y folio, la fecha
importante, qué sigue y su botón, datos del pago, otros datos, documentos y cancelar. Los datos bancarios se pueden guardar como
imagen o imprimir. La dirección del lugar es el enlace a Google Maps. Cancelar pide escribir CANCELAR. Una sección vacía no se muestra.

Los textos de estado tienen una sola fuente: `ESTADOS` y `VIGENCIA` en `sitio/app/apd.js`.

Lo que se ve cuando algo sale mal (sin internet, mantenimiento, sesión terminada, un folio que no existe) es igual en todas las
pantallas: `docs/PAGINAS-DE-ERROR.md`.

## 3. Archivos del estándar y orden de carga

`herramientas/construir-sitio.mjs` copia a `sitio/formkit/`, sin cambios, los estilos, el núcleo, las fuentes, los iconos y los
módulos que usa el proyecto. La lista vigente es el contenido de `sitio/formkit/modulos/`. Orden en cada página:

1. `formkit/css/tokens.css`, `base.css`, `nucleo.css`, los estilos de los módulos usados y `app/apd.css`.
2. `app/perfil-academico.js`, `app/apd.js`, `datos/catalogos.js` si hace falta y `app/config-<página>.js`.
3. `formkit/js/validaciones.config.js`; en las pantallas del personal, `app/mensajes-usted.js`; `iconos.js` y `formkit.core.js`.
4. Los módulos, el guion propio de la página y `app/version-visible.js`.

El generador pone además los estándares de acceso y de errores y avisos: `errores-y-avisos/arranque.js` antes que todo;
`app/avisos.config.js` y `errores-y-avisos/avisos.js` después de `app/apd.js`; y, después del núcleo de formularios,
`app/acceso.config.js`, `acceso/sesion.js` (o `acceso/acceso.js` en las páginas de entrada) y `app/conecta-avisos.js`.

Lo que cada página cambia del estándar está en su `app/config-*.js`, explicado en su encabezado. Tres archivos los comparten el
navegador y el servidor: `app/perfil-academico.js` (perfil y experiencia mínima), `app/formatos-propios.js` (carrera y número de
acreditación) y `app/codigo-examen.js`. Con `?simular=error`, `limite` o `lento` se ven las pantallas de falla de los formularios.

## 4. Validación en el servidor

```sh
npm run probar-esquemas -- ../estandares-sia/formularios
```

Regenera `db/esquemas-formularios/` desde el HTML y prueba cada esquema con el validador del estándar. En la etapa 3 la API:

- valida cada envío con `validaPayload(payload, esquema)` antes de tocar la base;
- calcula `tramite` por su cuenta y **no confía** en `anterior`: la acreditación que se renueva la determina la base
  (`apd.comprobar_elegibilidad`);
- verifica la firma de cada archivo sobre los bytes recibidos, aplica el límite por origen y reconoce la clave de idempotencia;
- pone en `datos` el número de archivos recibidos de cada campo antes de validar;
- al corregir, deja que `apd.comprobar_envio` decida qué documentos son obligatorios (solo lo observado).

Decisiones técnicas que siguen vigentes: el curso va en un dato calculado que no viaja al servidor; la base también comprueba el
dígito verificador de la CURP (`apd.curp_valida`); la experiencia admite medios años; las marcas `[pendiente]` del catálogo no
se muestran a la persona.

## 5. Versión de prueba

Solo existe mientras `VERSION` sea 0.N y se quita al pasar al SIA, junto con el acceso simulado.

- **Datos guardados en el navegador** (`app/archivos-prueba.js`): cuentas, archivos y lo que hace cada perfil. `APD.cargar()` lo
  suma a los ficticios en todas las pantallas y aplica las reglas de la base.
- **Menú de pruebas**: el del estándar `menu-de-pruebas` 1.3. La barra de arriba («Anterior», «Ir a», «Siguiente») pasa por todas las
  pantallas, todos los casos o «Un trámite de principio a fin», y entra con la persona de cada parada; debajo dice con quién se
  está, qué probar y, en los casos, qué debe pasar. «Menú de pruebas» abre lo demás: acciones de la pantalla («Llenar con datos
  ficticios», «Cargar una factura ficticia»…), entrar como otra persona, ir a un caso, cómo responde el sistema y «Empezar de cero».
  - `app/menu-de-pruebas.js`: copia que genera `construir-sitio.mjs`; no se edita aquí (P258).
  - `app/pruebas.config.js`: personas, pantallas, recorrido y cómo se abre cada parada. `app/casos-prueba.js`: los casos.
    **Una pantalla o un caso nuevo entra aquí en el mismo cambio que lo crea**; lo comprueba `npm run probar-menu`.
  - `app/pruebas.js` y `app/pruebas.css`: llenar, saltar obligatorias, lo guardado, los avisos y los estilos de la prueba.
- **Franja amarilla**: la fecha simulada, la fase del trámite y el enlace a `docs/PROCESO-Y-REGLAS.md`.
- **Recorrido del trámite** (`app/recorrido.js`; en el menú, «Recorrer el trámite con una sola persona»): una persona ficticia recorre todo el trámite en 15 pasos, y en cada uno se
  cambia al papel que toca. «Siguiente paso» aparece cuando el paso ya se cumplió en los datos; «Hacerlo por mí» lo cumple.
- **Correos**: cada paso que manda un correo permite verlo en pantalla (`app/correos.js`; lista en `docs/AVISOS-POR-CORREO.md`).

## 6. Hallazgos del Estándar de formularios

Se registran en `docs/pendientes.json`, grupo «estandar»: los abiertos y los resueltos, con la versión que los corrigió.

## 7. Verificación

Los comandos están en `LEEME.md`; los resultados de cada corrida, en la bitácora. Los corre GitHub en cada PR, salvo
`npm run auditar`, que se corre a mano.

Lista para personas, **pendiente**:

- [ ] Recorrido solo con teclado.
- [ ] Lector de pantalla real (NVDA, VoiceOver, TalkBack).
- [ ] iPhone y Android reales, con red limitada; cámara en la carga de documentos y cámara frontal en la fotografía.
- [ ] Firefox y Safari.
- [ ] Alto contraste forzado; impresión del acuse.
- [ ] Contenido revisado por la Dirección (etiquetas, «qué sigue», plazos).
- [ ] Inventario de datos personales y aviso de privacidad con la Unidad de Transparencia (P31).
- [ ] Servidor: validación integrada con los esquemas finales (etapa 3).
- [ ] **Verificado en móvil y en escritorio**, con nombre y fecha de quien probó.
