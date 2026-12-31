# Sistema de Acreditaciones de Poda y Dictaminación · Decisiones para el SIA

Las nueve decisiones que se toman antes de programar (guía del SIA, sección 2). Cada respuesta con su fecha y quién la
tomó; lo que falta, marcado como pendiente.

**Qué guía manda.** La vigente, que está en los archivos privados del Proyecto porque este repositorio es público.
`docs/GUIA-PROYECTOS-SIA.md` es la copia del día de inicio (14/10/2026) y se conserva como registro: en correo, archivos,
espacio y sesiones ya no está al día. Contrastado con la vigente el 25/12/2026.

| # | Decisión | Respuesta | Fecha y quién |
|---|---|---|---|
| 1 | Siglas (esquema, cuenta `apd_api`, ruta, variables) | `apd` (Acreditación de Podadores y Dictaminadores). Variables `APD_DB_USER` y `APD_DB_PASS`. Confirmadas con el SIA: **pendiente** | 2026-10-14 · Liber Saltijeral |
| 2 | ¿Estático o con backend? | Con backend: escribe solicitudes, guarda documentos y lleva cuentas | 2026-10-14 · Liber Saltijeral |
| 3 | ¿Quién entra? | **Solicitantes:** siempre con cuenta propia en el esquema `apd`, creada por ellos mismos; identificador único: CURP. **Personal de la Secretaría**: cuentas del esquema `acceso` del SIA, con los seis perfiles que ya usan las pantallas: atención de trámites, facturación, capacitación, persona instructora, directivo y administración (P27). **Público:** verificación de acreditaciones sin cuenta. Restablecimiento de contraseñas de solicitantes: por correo, con un código de 6 números vigente 15 minutos (decisión 2026-12-24; antes, un enlace) (P23; el sistema no se lanza sin correo, decisión 2026-10-17). **Sesión** (decisión 2026-12-27; antes, 30 minutos la persona y 60 el personal): se cierra a la hora sin uso y a las 12 horas como máximo, con aviso y sin perder lo capturado; sin segundo paso al lanzar. El proyecto lo propone y el SIA lo revisa (P253) | 2026-10-14 · Liber Saltijeral |
| 4 | Capas | Ninguna. No se captura domicilio ni ubicación. El comprobante de domicilio se pide siempre, sólo como documento (P03: Liber, sesión de trabajo del 23/10/2026, deja sin efecto la corrección 13). No se cruza con `territorio` | 2026-10-14 · Liber Saltijeral |
| 5 | Datos personales | **Pendiente.** Se recaban identificación oficial, CURP, comprobante de domicilio, constancia de situación fiscal, estudios declarados, comprobantes de estudios y experiencia, currículum, adscripción, dos fotografías (la de la cuenta y la de la credencial, P50) y la factura del pago que emite la Secretaría. Aviso de privacidad o constancia de la Unidad de Transparencia antes del primer dato real | 2026-10-14 · Liber Saltijeral |
| 6 | Archivos | Sí. Documentos sólo en PDF y fotografías en JPG o PNG, hasta 5 MB cada uno: de 8 a 12 por solicitud nueva y de 2 a 4 por renovación; y el material de estudio, que sube el personal: 3 PDF, hoy unos 13.5 MB, hasta 30 MB cada uno. Con 1,000 solicitudes al año: **de 10 a 20 GB al año** fuera de lo publicado (tope teórico, si todo llegara al máximo: 60 GB). Ese espacio se cuenta **dos veces**: en el servidor y en su respaldo. La ampliación la autoriza la ADIP, no el SIA, y se solicita desde ahora, no al entregar. **Solicitud: pendiente** (P28). Sin espacio autorizado no se cargan datos reales. | 2026-10-14 · Liber Saltijeral |
| 7 | Volumen | 1,000 solicitudes al año. Documentos de uno en uno, organizados por solicitud. La migración del registro de Kobo, por tandas | 2026-10-14 · Liber Saltijeral |
| 8 | ¿Se usa sin señal? | Sí, solo el personal en sede: la asistencia, el pase de lista del examen y la cita de cotejo documental resisten un corte con la pantalla ya abierta. Abrir una pantalla sin señal se ve al pasar al SIA. Lo demás, siempre con conexión | 2026-12-29 · Liber Saltijeral (antes, 2026-10-14: no, siempre con conexión) |
| 9 | Repositorio | `SedemaOficina/acreditaciones-arbolado`, público, sólo con datos ficticios, sin direcciones ni credenciales. La versión de prueba de la parte visible se publica con GitHub Pages | 2026-10-14 · Liber Saltijeral |

## Versión

Versión actual: la del archivo `VERSION` (historial en `docs/VERSIONES.md`) — de prueba hasta
que el SIA lo instale; la primera instalación es `1`. Visible siempre en la interfaz (guía del SIA, sección 8).

## Preguntas abiertas para el SIA

Conservan su número. La versión completa de la 5, la 6, la 11 y la 13 está en los archivos privados del Proyecto. La 1 y la 9 ya tienen respuesta (abajo), y de la 10 queda una parte.

2. ¿Están libres las siglas `apd` para el esquema, la cuenta y la ruta? (P24)
3. ¿Bajo qué dirección se publica la aplicación? El proyecto espera que su API responda bajo esa misma dirección.
4. ¿Cuál es el límite de subida para la API, y cómo se suben los archivos que lo pasen? El proyecto necesita 5 MB por documento
   de la persona y hasta 30 MB por PDF de material de estudio, que sube el personal; ése podría subirse en partes.
5. Cuentas del personal: ¿se dan de alta como recurso `apd` en `acceso`, con los seis perfiles de la decisión 3 (P27)? ¿Está de
   acuerdo el SIA con el cierre de la sesión de la decisión 3, sin segundo paso al lanzar (P253)?
6. Espacio y carpeta para los archivos: de 10 a 20 GB al año, en el servidor y en el respaldo. (P28)
7. El examen en línea (prototipo construido, en el Vivero Nezahualcóyotl) escribirá calificaciones en esta base: ¿por
   la API del módulo (recomendado, P29) o con su propia cuenta de servicio?
8. ¿Cómo se programa cada noche la tarea que cierra las citas en pausa no retomadas, `apd.cerrar_pausas_vencidas()`, con la
   cuenta del servicio? (P80)
10. ¿Puede la propia persona pedir el código de invitación al registrarse? (P252) Para que la propia persona cambie su correo, ¿puede el SIA agregar un código que confirme el correo nuevo y no sirva para poner contraseña? Es la propuesta, por confirmar (P55); el de quien ya no puede entrar a él lo registra el personal, en persona (P242).
11. Tratamiento de los archivos que cargan las personas.
12. ¿Qué avisos que no son de cuentas se autorizan, y con qué límite de envío? La lista está en `docs/AVISOS-POR-CORREO.md` (P23).
13. Calendario de las pruebas de restauración de la base y los archivos. Los dos respaldos se toman del mismo momento y se restauran
    juntos (`docs/REGLAS.md`, «Respaldo»).
14. ¿El módulo común cuenta peticiones por conexión, por cuenta y por sesión, y son compatibles las cifras que propone el contrato? (P294)
15. ¿Puede integrar el fragmento de `servidor-web/`, y choca alguna de sus cabeceras con las del SIA? (P295)

## Respuestas del SIA

| Pregunta | Respuesta | Fecha |
|---|---|---|
| 1. Servicio de correo: ¿hay uno institucional que el módulo pueda usar? | Sí existe y es común a los sistemas del SIA (guía, sección 5, y backend del SIA, leídos el 24/12/2026). Los avisos que no son de cuentas los autoriza antes el SIA, y van sin datos personales en el cuerpo ni adjuntos (reglas del 24/12/2026). Falta acordar esa autorización, el permiso para `apd`, el límite de envío y cuándo se abre a todas las direcciones | 2026-12-24 |
| 9. ¿Qué formato de contraseña usa el esquema `acceso`? | Ya se conoce (backend del SIA, leído el 24/12/2026) y es el que usan los datos ficticios. P30 resuelto | 2026-12-24 |
| 10. Cambio de correo | El servicio manda los correos, pero sus códigos son sólo para invitación y contraseña olvidada. La cuenta nueva usaría el de invitación; falta confirmar que pueda pedirla la propia persona (P252). Para cambiar de correo no hay código. El de quien ya no puede entrar a él lo registra el personal y ella usa después el código de contraseña olvidada (P242); el que cambia la propia persona está sin decidir (P55) | 2026-12-24 |
