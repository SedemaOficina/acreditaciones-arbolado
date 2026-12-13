# Aprendizajes · Acreditaciones de arbolado urbano

Registro de lo que costó una vuelta y podría volverse regla de las skills (formato de `reglas-sedema`,
`references/aprendizajes.md`). Se cosecha cuando Liber diga «está listo para lanzar». Sin datos personales, credenciales
ni detalles de infraestructura del SIA.

Lo creó el bloque 7 de la corrección de la auditoría del 12/12/2026 (D1-10). Todas las entradas de abajo son
**propuestas**: se quedan aquí sólo si Liber dice que sí, una por una.

## Propuestos (esperan el sí de Liber)

### 2026-12-12 · «Grupos» contaba un día menos de espera
- **Qué pasó:** `new Date('2026-10-01')` se lee como medianoche en hora universal, que en la Ciudad de México es el día
  anterior; la espera salía corta por un día (auditoría del 12/12, B2-01). Algo parecido ya había pasado el 19/10.
- **Regla propuesta:** una fecha sin hora nunca pasa por `new Date(iso)`; se compara como texto `AAAA-MM-DD` o con la zona
  de la Ciudad explícita.
- **Skill destino:** reglas-sedema → references/interfaz.md (fechas).
- **Tipo:** regla nueva.
- **Estado:** propuesto.

### 2026-12-12 · El folio fiscal se revisaba en un solo sentido
- **Qué pasó:** al agregar la reposición de credencial, su folio fiscal se comparó contra las solicitudes, pero una
  solicitud nueva no se comparaba contra las reposiciones (E2-01).
- **Regla propuesta:** cuando un dato debe ser único entre dos tablas, se valida en los dos sentidos y se prueba con dos
  conexiones, en los dos órdenes.
- **Skill destino:** proyecto-sia → reglas de base de datos.
- **Tipo:** regla nueva.
- **Estado:** propuesto.

### 2026-12-12 · La guía del SIA cambió después de copiarla
- **Qué pasó:** `docs/GUIA-PROYECTOS-SIA.md` es la copia del 14/10; la guía vigente cambió del 27 al 29/10 y pide cosas que
  el proyecto no hace (D1-06). Nadie lo notó en seis semanas.
- **Regla propuesta:** toda guía o estándar copiado al proyecto se compara con su versión vigente en cada cierre de etapa,
  y las diferencias van a pendientes.
- **Skill destino:** proyecto-sia.
- **Tipo:** regla nueva.
- **Estado:** propuesto.

### 2026-12-12 · El LEEME bajaba la última versión del estándar
- **Qué pasó:** las instrucciones decían bajar la versión más reciente del estándar de formularios y «comprobar»; hoy eso
  da la 1.8.0 y el proyecto está construido con la 1.5.1 (D1-05).
- **Regla propuesta:** las instrucciones para bajar un componente compartido usan su etiqueta fija
  (`git clone --branch <etiqueta>`).
- **Skill destino:** formulario-sia.
- **Tipo:** corrige una existente.
- **Estado:** propuesto.

### 2026-12-12 · Una corrección de seguridad se quedó en una pantalla
- **Qué pasó:** el 19/10 se corrigió en «Programar» que la pantalla repitiera texto libre de la dirección; el 12/12 había
  cuatro pantallas más con el mismo patrón (F2-01).
- **Regla propuesta:** una corrección de seguridad de un patrón se busca y se prueba en todas las pantallas antes de
  marcarla «Corregido».
- **Skill destino:** auditoria-profesional → estado «Corregido».
- **Tipo:** regla nueva.
- **Estado:** propuesto.

### 2026-12-11 · Una prueba con fecha real dejó de pasar sola
- **Qué pasó:** el caso «Un grupo no se confirma por debajo del mínimo (4 de 5)» usaba la fecha del día; falló en main desde
  el 02/11/2026 sin que nada cambiara en el código, y se descubrió hasta el 11/12 (bitácora, bloque 98).
- **Regla propuesta:** una prueba nunca depende de la fecha real; usa una fecha simulada fija o la mueve explícitamente.
- **Skill destino:** reglas-sedema → references/construir.md (pruebas).
- **Tipo:** regla nueva.
- **Estado:** propuesto.

### 2026-12-12 · El orden de los eventos dependía del reloj del equipo
- **Qué pasó:** en la versión de prueba, con el reloj del equipo atrasado, la revisión quedaba antes del envío, no se
  aplicaba y el aviso culpaba a «otra revisión al mismo tiempo» (E3-02).
- **Regla propuesta:** cuando la hora la pone el navegador, un evento nuevo nunca queda antes del último que modifica; el
  servidor del SIA pone la hora de verdad.
- **Skill destino:** por decidir (formulario-sia o se queda en el proyecto).
- **Tipo:** sólo de este proyecto, salvo que se repita.
- **Estado:** propuesto.

## Por confirmar antes de proponerlos

- **Política de contenido en `<meta>` y tiempo de carga (D4-01):** con la política en una etiqueta `<meta>`, Chromium pidió
  los scripts uno tras otro. Falta medirlo en otros navegadores antes de volverlo regla (regla 3.5 de reglas-sedema).
