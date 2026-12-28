# Páginas de error y avisos del sistema

Qué ve la persona, o el personal, cuando algo sale mal. Son 19 casos que aprobó Liber el 27/12/2026: 15 vienen del SIGO y
4 son de este sistema (2, 7, 14 y 18). A la persona se le habla de tú; al personal, de usted.

## 1. Los 19 casos

En la versión de prueba se ven en el menú de pruebas, etapa «Cuando algo sale mal».

### Páginas completas

| # | Caso | Cuándo sale | Qué ofrece |
|---|---|---|---|
| 1 | La página no existe | La dirección está mal escrita o el enlace es viejo | Ir al inicio. Al personal, su inicio y buscar el trámite |
| 2 | El trámite no aparece | El folio no existe o es de otra persona. Contesta lo mismo en los dos casos | Ir a «Mis trámites» o a la lista |
| 3 | Su perfil no abre esta sección | El personal abre una sección que no es de su perfil | Ir a su inicio. Conserva su menú |
| 4 | El sistema falló | El servidor contesta con un error al abrir | Intentar de nuevo. Al personal, copiar los datos para soporte: pantalla, versión y hora |
| 5 | Sistema en mantenimiento | El sistema está apagado o contesta 503 | A qué hora regresar, si se sabe; la cita, el curso y el examen siguen en pie |
| 6 | La sesión terminó, sin nada a medias | Se cumplió el tiempo y no había nada escrito | «Entra a tu cuenta» dice por qué y regresa a donde estaba |
| 7 | El navegador no puede abrirlo | JavaScript apagado o un navegador muy viejo | Qué activar o qué navegador usar, y a dónde ir |

### Avisos dentro de la pantalla

| # | Caso | Cuándo sale | Qué hace |
|---|---|---|---|
| 8 | Viene un mantenimiento | Desde una hora antes del que se programó | Se quita con la ✕ y no vuelve en esa visita |
| 9 | La sesión está por cerrarse | Dos minutos antes | «Seguir aquí» la renueva |
| 10 | La sesión terminó, con algo a medias | Se cumplió el tiempo con algo escrito. Al personal, siempre | Tapa la pantalla; con la contraseña se continúa donde iba |
| 11 | Sin internet al abrir | No llegaron los datos porque no hay internet | Al volver la señal, la pantalla se carga sola |
| 12 | Se fue el internet a la mitad | Se cae la señal con la pantalla abierta | Dice que se puede seguir escribiendo |
| 13 | Volvió el internet | Regresa la señal | Sustituye al aviso 12 |
| 14 | Está tardando mucho | Pasaron 10 segundos sin respuesta | Se quita solo cuando llegan los datos |
| 15 | El envío tardó | El envío no recibió respuesta | Revisa solo si llegó, antes de pedir otro envío |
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
- En el SIA lo decide el servidor (P253); la página solo avisa.

## 3. Archivos

| Archivo | Qué es |
|---|---|
| `sitio/app/sistema.js` y `sistema.css` | La pieza común. No sabe nada de acreditaciones: sirve en otro sistema |
| `sitio/app/sistema.config.js` | Lo propio de este sistema: textos, direcciones y cómo se conecta |
| `sitio/app/arranque.js` | Se carga primero y detecta un navegador que no puede abrir el sistema |
| `sitio/app/sin-js.css` y el `<noscript>` de cada página | El caso 7 con JavaScript apagado |
| `herramientas/plantillas/fijas/` | De aquí salen `sitio/404.html` y `sitio/mantenimiento.html` |
| `sitio/app/errores-prueba.js` | Provoca los casos con `?error=`. Solo existe en la versión de prueba |

`herramientas/construir-sitio.mjs` pone la pieza en todas las páginas: **una página nueva la recibe sola**. La ventana de la
sesión no usa el módulo «modal» del estándar porque sale también en páginas que no lo cargan.

Desde una pantalla:

- `SISTEMA.noEncontrado({ que, folio, hacer })`: el caso 2.
- `SISTEMA.revisaSiLlego(error, form, { que, comprueba, llego })`: el caso 15.
- `SISTEMA.noTerminoDeSubir(form, { documento, van, de, continua })`: el caso 16.
- `SISTEMA.yaLaAtendio({ titulo, texto, hacer })`: el caso 17.

## 4. Mantenimiento programado

La administración lo escribe en «Configuración», tema «Mantenimiento»: el día, desde y hasta. Es el parámetro
`mantenimiento_programado`, de nivel A, con la forma `AAAA-MM-DD HH:MM-HH:MM`, o vacío. No admite un día anterior a hoy ni una
hora final que no sea posterior a la inicial. Solo avisa: no apaga nada.

## 5. Lo que pone el servidor web del SIA

`404.html` y `mantenimiento.html` son un solo archivo cada una, sin nada que pedir aparte, para que abran con el sistema
apagado. El paquete lleva este fragmento, por integrar con el SIA (P275):

```
error_page 404 /<sitio>/404.html;
error_page 500 502 503 504 /<sitio>/mantenimiento.html;
```

`404.html` arma sus enlaces desde la pantalla anterior. Si se abre directamente, en GitHub Pages usa la primera carpeta y en otro
servidor, la raíz: al empaquetar hay que fijar la carpeta del sistema (`raiz`, en `herramientas/plantillas/fijas/404.js`).

Las respuestas de `/api/` conservan su código y su mensaje: las lee la pantalla.

## 6. Cómo se prueba

`SOLO=errores` en `herramientas/probar-sitio.mjs` provoca los casos en teléfono y computadora y revisa su accesibilidad;
`npm run probar-menu` abre cada parada del menú.
