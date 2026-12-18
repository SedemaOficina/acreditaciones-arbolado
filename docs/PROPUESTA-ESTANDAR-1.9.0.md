# Propuesta de cambio al Estándar de formularios del SIA (1.8.0 → 1.9.0)

**Asunto:** corregir en el estándar los hallazgos que el Sistema de acreditaciones de poda y dictaminación hoy resuelve por su cuenta.
**Origen:** `acreditaciones-arbolado`, `docs/PENDIENTES.md`, sección «Estándar de formularios (hallazgos para su repositorio)», versión de prueba 0.118.
**Revisado contra:** `estandares-sia/formularios` 1.8.0, commit `0deb341` (sin cambios en `formularios/` hasta `1b080db`, 16/12/2026).
**Fecha:** 2026-12-18 · **Estado:** borrador para aprobación de la persona responsable del Estándar.

## 1. Diagnóstico

- El proyecto registró 29 hallazgos del estándar entre el 17/10 y el 14/12/2026. Casi todos se revisaron por última vez contra la 1.5.1.
- Revisados ahora contra el código de la 1.8.0 (lectura del código, sin repetir en navegador):

| Estado en la 1.8.0 | Cuántos | Claves |
|---|---|---|
| Ya resueltos por el estándar | 6 | P177, P179, P180, P183, P184, P185 |
| Resueltos en parte | 6 | P152, P154, P157, P158, P174, P182 |
| Siguen abiertos | 15 | P153, P155, P156, P166, P173, P175, P176, P178, P181, P186, P187, P188, P220, P221, P225 |
| Propuestas de pieza nueva | 2 | P191, P192 |

- Mientras sigan abiertos, el proyecto mantiene rodeos propios en `app/apd.js`, `app/apd.css`, `app/solicitud.js` y `app/cuenta.js`. Cada rodeo es código que cualquier otro sistema del SIA tendría que repetir.

## 2. Ya resueltos en la 1.8.0 (sólo cerrar en el proyecto)

| Clave | Hallazgo | Dónde quedó resuelto |
|---|---|---|
| P177 | Barra de pasos pegajosa ocupaba 31-34 % del alto en teléfono acostado o con zoom | `pasos.css`: con `max-height: 499px` la barra deja de ser fija |
| P179 | Recuperar o descartar el borrador dejaba el foco en `<body>` | `formkit.core.js`: `restauraBorrador` y `descarta` llevan el foco al aviso |
| P180 | A 390 px la barra medía 141 px y se reservaban 112 | `pasos.js` mide el alto real y lo pone en `--alto-barra-fija-movil` |
| P183 | La revisión pintaba los bloques abiertos y la plantilla decía «Abre cada bloque» | La plantilla ya no trae ese texto |
| P184 | `fechaHora` escribía coma en lugar de «a las» | Se arma con `formatToParts` y la plantilla `{fecha} a las {hora}` |
| P185 | `envioLimite` hablaba en «nosotros» | Redacción impersonal: «Por ahora no se reciben más envíos…» |

**Acción en el proyecto:** pasarlos a «Resueltos» y quitar los rodeos de P179 (`app/solicitud.js`, `app/cuenta.js`) tras probarlo.

## 3. Propuesta para la 1.9.0

Prioridad: **A** = riesgo de dato equivocado o doble envío; **B** = accesibilidad (WCAG 2.2 AA); **C** = acomodo o higiene.

### 3.1 Captura y pegado

| Clave | Prio. | Problema en la 1.8.0 | Cambio propuesto | Rodeo que se quita |
|---|---|---|---|---|
| P152 | A | `fecha-dma` ya reconoce `AAAA-MM-DD` pegado, pero « 2026 - 10 - 21 » con espacios o guiones sueltos sigue dando otra fecha válida | Normalizar lo pegado (quitar espacios, reconocer `AAAA-MM-DD` y `DD-MM-AAAA`) antes de la escritura guiada | Normalizador de `app/apd.js` |
| P155 | A | `maxlength` corta lo pegado antes de limpiarlo (fecha, CURP, RFC, folio fiscal) | Limpiar al pegar (`beforeinput`/`paste`) y medir el largo después | `maxlength` subidos y limpieza en `app/apd.js` |
| P156 | A | En el combo con `data-libre`, la validación del tipo regresa antes de aplicar `data-formato`: acepta sólo puntos o emojis | Aplicar `data-formato` al texto libre del combo como en cualquier campo | `APD.formatoEnCombos` |
| P225 | B | Con la lista abierta nada dice que se puede escribir algo que no está; el aviso sale hasta que no coincide | Mientras lo escrito no coincida, última fila elegible «Usar «…»», contada en el anuncio de resultados | Texto de ayuda propio en carrera y empresa |

### 3.2 Archivos y visor

| Clave | Prio. | Problema en la 1.8.0 | Cambio propuesto | Rodeo que se quita |
|---|---|---|---|---|
| P153 | A | Se acepta un PDF con contraseña (`/Encrypt`) que después nadie puede abrir en el visor | Rechazarlo al cargar con mensaje claro; repetir la regla en `validar.mjs` | `pdfConContrasena` en `app/apd.js` |
| P154 | C | El redondeo del peso ya se corrigió («más de N MB»), pero con un solo archivo sigue aplicando el total por omisión de 25 MB | Con `data-max="1"`, el total es el máximo por archivo | Total declarado a mano en material de estudio |
| P166 | B | Una foto enorme se lee completa antes de revisar su peso (sólo lo que no es foto tiene tope previo) | Tope previo para fotos, p. ej. 4 veces el máximo, antes de leerla | — |
| P181 | B | El visor anuncia el zoom y «Hoja 1 de N» cada vez que carga (`aria-live` en ambos) | Anunciar sólo lo que cambia por una acción de la persona | Rodeo en `app/` al abrir desde la página |
| P220 | C | `destroy()` sobre una carga en curso deja «Worker was terminated» como error de la página | Cancelar la carga anterior (o esperar a que termine) antes de `destroy()` | Filtro `sinRuidoDelVisor` en las pruebas |

### 3.3 Envío y borrador

| Clave | Prio. | Problema en la 1.8.0 | Cambio propuesto | Rodeo que se quita |
|---|---|---|---|---|
| P157 | A | El doble envío ya se bloquea con `enviandoAhora`, pero sólo el primer botón se marca ocupado; el segundo se ve activo | Marcar `aria-disabled`/`aria-busy` en todos los botones de envío del formulario | `APD.ocupa` |
| P158 | A | Un rechazo sin campo se muestra con sus palabras sólo si llega dentro de `errores[]`; un `{mensaje}` suelto o con enlace cae en «No se pudo enviar» | Aceptar `{mensaje, enlace}` en el cuerpo del rechazo y pintarlo en el aviso de envío | `APD.muestraRechazo` |
| P186 | B | «Borrador guardado» (región `aria-live`) se vuelve a anunciar en cada guardado | Anunciarlo la primera vez y después sólo si cambia el estado | Rodeo en `app/` |
| P188 | B | El resumen de errores tiene `role="alert"` y además recibe el foco: el lector lo lee dos veces | Quitar `role="alert"` cuando el resumen recibe el foco (una sola vía de anuncio) | — |
| P221 | B | Al recargar en otro paso, `pasos.js` reescribe la entrada del historial con el primero; al recuperar el borrador agrega otra; «Atrás» no cambia nada | Al iniciar, conservar `history.state.formkitPaso`; al restaurar, abrir el paso sin agregar entrada | `rodeaHistorialDelBorrador` en `app/solicitud.js` |

### 3.4 Estilo y acomodo

| Clave | Prio. | Problema en la 1.8.0 | Cambio propuesto | Rodeo que se quita |
|---|---|---|---|---|
| P173 | B | `nucleo.css` no le da color al marcador de posición: 4.41:1 y 4.23:1 sobre fondos de sólo lectura y de error | Color del marcador (`--gris-cl`) y su par en `pares-contraste.json` | Regla en `app/apd.css` |
| P174 | C | Ya se incluye Roboto 500, pero `--peso-semi` (600) se usa en textos de Roboto y el navegador pinta 700 | Usar `--peso-medio` (500) en textos de Roboto, o incluir Roboto 600 | — |
| P176 | C | Con movimiento reducido las transiciones duran `--dur-nula` pero siguen ocurriendo | `transition: none` en ese bloque | — |
| P178 | C | En la bandeja, un `.solo-lector` absoluto se sale de `.tabla-marco` (891 px en ventana de 768) | `position: relative` en `.tabla-marco` | — |
| P182 | B | Las ayudas ya van a 14 px; las bajadas siguen a 14 px en teléfono | Bajada a `--t-base` (16 px) en teléfono | — |
| P187 | B | `.linea-datos-item { white-space: nowrap }` desborda de 21 a 55 px con el espaciado de WCAG 1.4.12 | Partir sólo el dato que no cabe en su renglón (`overflow-wrap: anywhere` en el ítem) | Regla en `app/apd.css` |

### 3.5 Herramientas

| Clave | Prio. | Problema en la 1.8.0 | Cambio propuesto |
|---|---|---|---|
| P175 | C | `auditor-css.mjs` con rutas como argumento no aplica A09 ni A16 (y A13/A15 sólo a lo largo del paquete) | Aplicar todas las reglas en los dos modos |

### 3.6 Piezas nuevas

| Clave | Propuesta | Por qué |
|---|---|---|
| P191 | Variante de urgencia en la familia «te toca actuar» del módulo `estado` (rojo, «N días · atrasada») | El proyecto la pone con un atributo propio; cualquier bandeja con plazos la necesita |
| P192 | Botón compacto del estándar para tablas en computadora, con objetivo de 24 px como mínimo (WCAG 2.5.8) | En filas de 65 solicitudes el botón normal ocupa demasiado; hoy se usa `btn-chico` propio |

## 4. Implementación sugerida

1. **Bloque 1 (A):** P152, P155, P156, P153, P157, P158. Riesgo de dato equivocado o de doble envío.
2. **Bloque 2 (B):** P173, P181, P182, P186, P187, P188, P221, P225, P166.
3. **Bloque 3 (C y piezas nuevas):** P154, P174, P176, P178, P220, P175, P191, P192.
4. Cada cambio con su caso en `pruebas/` y su mutación en `npm run mutaciones`, como en la 1.8.0.
5. Al salir la 1.9.0, el proyecto sube de versión en un bloque propio y quita los rodeos de la última columna.

## 5. Impacto

- Se quitan del proyecto al menos 12 rodeos (`app/apd.js`, `app/apd.css`, `app/solicitud.js`, `app/cuenta.js` y un filtro de pruebas).
- Los demás sistemas del SIA reciben las correcciones sin descubrirlas otra vez.
- La 1.9.0 puede salir junto con la propuesta de la barra lateral v1.4 (tokens e iconos de navegación), que ya está en el repositorio del estándar.

## 6. Salvedad

La clasificación se hizo leyendo el código de la 1.8.0. Antes de cerrar cada clave en el proyecto conviene repetir su caso en navegador (teléfono y escritorio), sobre todo P157, P158, P186 y P188.
