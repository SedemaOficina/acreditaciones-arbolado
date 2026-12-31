# Páginas de error y avisos del sistema

Qué ve la persona, o el personal, cuando algo sale mal. Son 19 casos que aprobó Liber el 27/12/2026: 15 vienen del SIGO y
4 son de este sistema (2, 7, 14 y 18). A la persona se le habla de tú; al personal, de usted.

## 1. Los 19 casos

En la versión de prueba se ven en el menú de pruebas, etapa «Cuando algo sale mal».

### Páginas completas

| # | Caso | Cuándo sale | Qué ofrece |
|---|---|---|---|
| 1 | La página no existe | La dirección está mal escrita o el enlace es viejo | Ir al inicio |
| 2 | El trámite no aparece | El folio no existe o es de otra persona. Contesta lo mismo en los dos casos | Ir a «Mis trámites» o a la lista |
| 3 | Su perfil no abre esta sección | El personal abre una sección que no es de su perfil | Ir a su inicio. Conserva su menú |
| 4 | El sistema falló | El servidor contesta con un error al abrir | Intentar de nuevo. Al personal, copiar los datos para soporte: pantalla, versión y hora |
| 5 | Sistema en mantenimiento | El sistema está apagado o contesta 503 | A qué hora regresar, si se sabe; la cita, el curso y el examen siguen en pie |
| 6 | La sesión terminó, sin nada a medias | Se cumplió el tiempo y no había nada escrito | La página de entrada dice por qué y regresa a donde estaba |
| 7 | El navegador no puede abrirlo | JavaScript apagado o un navegador muy viejo | Qué activar o qué navegador usar, y a dónde ir |

### Avisos dentro de la pantalla

| # | Caso | Cuándo sale | Qué hace |
|---|---|---|---|
| 8 | Viene un mantenimiento | Desde una hora antes del que se programó | Se quita con la ✕ y no vuelve en esa visita |
| 9 | La sesión está por cerrarse | Dos minutos antes | «Seguir aquí» la renueva |
| 10 | La sesión terminó, con algo a medias | Se cumplió el tiempo con algo escrito, también en una ventana | Tapa la pantalla; con la contraseña se continúa donde iba |
| 11 | Sin internet al abrir | No llegaron los datos porque no hay internet | Al volver la señal, los datos se piden solos, sin perder lo escrito |
| 12 | Se fue el internet a la mitad | Se cae la señal con la pantalla abierta | Dice que se puede seguir escribiendo |
| 13 | Volvió el internet | Regresa la señal | Sustituye al aviso 12 |
| 14 | Está tardando mucho | Pasaron 10 segundos sin respuesta | Se quita solo cuando llegan los datos |
| 15 | El envío tardó | El envío se cortó, no recibió respuesta o el servidor falló | Revisa solo si llegó, antes de pedir otro envío |
| 16 | El documento no terminó de subir | Se corta la señal al subir un archivo | «Continuar la subida». Se conecta con la API (P276) |
| 17 | Otra persona ya la atendió | Dos personas del personal revisan la misma solicitud | Quién la revisó, a qué hora y qué decidió |
| 18 | No se pudo verificar | Falla la consulta pública de una acreditación | Dice que todavía no se sabe, no que la credencial sea falsa |
| 19 | Hay una versión nueva | Se publicó un cambio y la pantalla sigue abierta | «Actualizar» |

## 2. La sesión

- Se cierra a la hora sin uso y, como máximo, a las 12 horas de haber entrado. Es la misma regla para todos (`SESION`, en
  `sitio/app/apd.js`).
- Escribir, tocar o elegir un archivo cuenta como uso, en cualquiera de las pestañas. Al terminar, se tapan todas las que tengan
  algo a medias; lo tapado no se ve ni se imprime.
- `examen.html` no lleva esta regla: tiene su código, su tiempo y su propio aviso de conexión. En «Aplicación de examen», la
  pantalla abierta cuenta como uso mientras alguien contesta.
- Sin conexión, en Mis grupos, Asistencia, Aplicación de examen y la cita de cotejo documental la sesión no se da por terminada: se
  perdería la pantalla. Al volver la señal se pregunta y, si venció, se pide entrar (P218, `sitio/app/acceso.config.js`). El
  estándar de acceso 1.1 sí la termina sin conexión: se propone para su siguiente versión.
- En el SIA lo decide el servidor (P253); la página solo avisa.

## 3. Archivos

Desde el 28/12/2026 las páginas, los avisos y sus textos son los del estándar de errores y avisos 1.0, y los casos de la sesión
(3, 6, 9 y 10), los del estándar de acceso 1.1 (`SedemaOficina/estandares-sia`). Aquí solo va lo propio.

| Archivo | Qué es |
|---|---|
| `sitio/errores-y-avisos/` y `sitio/acceso/` | Copias de los dos estándares. **No se editan**: las trae `herramientas/construir-sitio.mjs` |
| `sitio/app/avisos.config.js` | Nombre, trato, soporte, mantenimiento programado y los dos textos propios |
| `sitio/app/acceso.config.js` | La entrada y la sesión: contraseña de 12 caracteres, a dónde se va al entrar y, en la prueba, el servidor simulado |
| `sitio/app/conecta-avisos.js` | Los enciende en cada pantalla y comprueba el perfil |
| `sitio/app/errores-prueba.js` | Provoca los casos con `?error=`. Solo existe en la versión de prueba |

`herramientas/construir-sitio.mjs` pone los dos en todas las páginas: **una página nueva los recibe sola**. También arma
`sitio/404.html` y `sitio/mantenimiento.html` con el estándar y les agrega la versión visible y qué hacer con la cita de hoy.

Desde una pantalla:

- `APD_AVISOS.noEncontrado({ que, folio, hacer })`: el caso 2.
- `APD_AVISOS.revisaSiLlego(error, form, { que, donde, comprueba, llego })`: el caso 15.
- `APD_AVISOS.noTerminoDeSubir(form, { documento, van, de, continua })`: el caso 16.
- `APD_AVISOS.yaLoAtendio({ titulo, texto, hacer })`: el caso 17.
- `APD_AVISOS.noSePudoConsultar(form, { que, reintenta })`: el caso 18.

Si el servidor contesta 401 a un envío, se llama a `APD_SESION.termina()`.

## 4. Mantenimiento programado

La administración lo escribe en «Configuración», tema «Mantenimiento»: el día, desde y hasta. Es el parámetro
`mantenimiento_programado`, de nivel A, con la forma `AAAA-MM-DD HH:MM-HH:MM`, o vacío. No admite un día anterior a hoy ni una
hora final que no sea posterior a la inicial. Solo avisa: no apaga nada.

## 5. Lo que pone el servidor web del SIA

`404.html` y `mantenimiento.html` son un solo archivo cada una, sin nada que pedir aparte, para que abran con el sistema
apagado. Las pone `servidor-web/apd.conf`, por integrar con el SIA (P275 y P295). Llevan sus propias cabeceras
(`apd-cabeceras-errores.conf`): con las de las demás páginas se verían sin formato.

Las dos hablan de tú también en una dirección del personal: el estándar 1.0 arma una sola versión de cada una (P278). La carpeta
del sistema va escrita (`raiz`, en `herramientas/construir-sitio.mjs`): al empaquetar para el SIA hay que cambiarla.

Las respuestas de `/api/` conservan su código y su mensaje: las lee la pantalla.

## 6. Cómo se prueba

`SOLO=errores` en `herramientas/probar-sitio.mjs` provoca los casos en teléfono y computadora y revisa su accesibilidad;
`npm run probar-menu` abre cada parada del menú.
