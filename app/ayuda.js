/* ayuda.js · «Ayuda» del personal (maqueta aprobada por Liber el 27/12/2026; antes, una línea por sección del menú): qué puede
   hacer, qué hacer si algo se atora, a quién acudir y las palabras del sistema. Cada perfil ve sólo lo suyo. Los plazos,
   cupos y tamaños salen de los parámetros y de los cursos; los nombres entre «» son los de los botones y las pantallas
   (los comprueba probar-sitio, SOLO=ayuda). Lo pinta ayuda-pinta.js. */
(function () {
  'use strict';
  const AT = 'revision_cotejo', FA = 'facturacion', CA = 'capacitacion', IN = 'instructor', DI = 'directivo', AD = 'administracion';
  // Contacto que dio Liber el 17/12/2026
  const SOPORTE = 'soporte.sedema.cdmx@gmail.com';

  function contenido(datos) {
    const n = (clave) => APD.parametro(datos, clave);
    const nuevo = APD.curso(datos, 'poda', 'nueva');
    const minimo = nuevo.cupo_minimo;
    // [perfiles, qué quiere hacer, pasos, sección del menú]
    const tareas = [
      [[AT, AD], 'Revisar una solicitud', ['En «Revisión documental», presione «Revisar» en la primera de la lista: es la que más ha esperado.', 'En cada documento, conteste si está bien. Si no, escriba qué debe corregir la persona.', 'Si todo está bien, elija la fecha y presione «Validar y dar la cita».'], 'revision'],
      [[AT, AD], 'Atender una cita de cotejo documental', ['En «Cotejo documental», presione «Atender» cuando llegue la persona.', 'Compruebe que es ella con su identificación oficial.', 'Compare cada original con el archivo que cargó y revise su comprobante de pago.', 'Presione «Registrar la cita».'], 'citas'],
      [[AT, DI, AD], 'Cambiar la fecha de una cita', [`Solo antes del día de la cita y ${n('reprogramaciones_cita') === 1 ? 'una vez' : `hasta ${n('reprogramaciones_cita')} veces`} por solicitud.`, 'En «Consulta de trámites», busque a la persona por CURP, nombre o folio.', 'Presione «Reprogramar la cita», elija la fecha y escriba el motivo.'], 'ventanilla'],
      [[AT, AD], 'Corregir el nombre, la CURP u otro dato de una persona', ['En «Consulta de trámites», busque a la persona.', 'Presione «Corregir un dato», elija cuál y escriba el valor correcto y el motivo.', 'Revise el antes y el después, y presione «Guardar la corrección».'], 'ventanilla'],
      [[AT, AD], 'Cambiar el correo de quien ya no puede entrar a él', ['Solo con la persona presente y su identificación oficial, nunca por teléfono.', 'En «Consulta de trámites», búsquela y presione «Corregir un dato». Elija «Correo de su cuenta».', 'Compruebe su identidad, escriba el correo nuevo y el motivo, y presione «Guardar la corrección».', 'Si olvidó su contraseña, ella crea otra en «¿Olvidaste tu contraseña?».'], 'ventanilla'],
      [[AT, AD], 'Armar un grupo', [`En «Grupos», busque el curso que dice «Ya se puede armar un grupo». Se necesitan ${minimo} personas o más.`, 'Presione «Armar grupo», elija la semana y revise a las personas marcadas.', 'Si un grupo abierto tiene lugares, aparece «Agregar al grupo» en vez de «Armar grupo».'], 'grupos'],
      [[CA, AD], 'Asignar instructor y confirmar un grupo', ['En «Grupos», en «Le toca a usted», presione «Asignar instructor y confirmar».', 'Elija a la persona instructora.', `Presione «Asignar y confirmar el grupo», al menos ${n('dias_anticipacion_grupo')} días antes del curso.`], 'grupos'],
      [[CA, AD], 'Cambiar el cupo o la hora del examen de un grupo', ['En «Grupos», abra el grupo.', 'Presione «Ajustar el cupo» o «Cambiar la hora del examen».', 'Escriba el motivo y guarde. El cupo solo se ajusta antes de confirmar el grupo.'], 'grupos'],
      [[IN], 'Pasar asistencia', ['En «Mis grupos», presione «Pasar asistencia» en el grupo de hoy.', 'Marque Sí o No en cada persona, o «Todas asistieron».', 'Presione «Guardar la asistencia».'], 'mis-grupos'],
      [[IN], 'Aplicar el examen', ['El último día, abra el grupo en «Mis grupos» y pase lista con la fotografía y la identificación oficial.', '«Presente» genera el código de cada persona. Entrégueselo para que entre a su examen.', 'Al terminar, consulte las calificaciones en «Resultados».'], 'mis-grupos'],
      [[FA, AD], 'Cargar una factura', ['En «Facturación», presione «Cargar factura» en la persona.', 'Suba el PDF y el XML. Los datos se leen del XML.', 'Presione «Registrar la factura». La persona pasa a la espera de grupo.'], 'facturacion'],
      [[AT, AD], 'Entregar una credencial', ['En «Credenciales por entregar», presione «Entregar» en la persona.', 'Compruebe su identidad y tome la fotografía.', 'Imprima la credencial y el comprobante, y cargue el comprobante firmado.', 'Presione «Registrar la entrega».'], 'credenciales'],
      [[AT, AD], 'Emitir una acreditación que esperaba el pago', ['Solo pasa con instituciones de gobierno que pagan en parcialidades. Las demás se emiten solas al aprobar.', 'Cuando Facturación confirme que terminó de pagar, presione «Emitir» en «Credenciales por entregar».', 'Se emite con la fecha de ese día.'], 'credenciales'],
      [[AT, AD], 'Reponer una credencial', ['En «Reposiciones por atender», revise el acta si fue por pérdida o robo. Por deterioro no hay acta.', 'Con el pago hecho, cargue el XML de la factura.', 'Entregue la credencial y presione «Registrar la entrega». Por deterioro, reciba antes la dañada.'], 'reposiciones'],
      [[AT, DI, AD], 'Saber en qué va el trámite de una persona', ['En «Consulta de trámites», escriba su CURP, nombre o folio.', 'Verá lo mismo que ella ve en «Mis trámites».'], 'ventanilla'],
      [[AT, DI, AD], 'Cancelar una solicitud', ['En «Consulta de trámites», busque a la persona y presione «Cancelar la solicitud».', 'Elija la causa y escriba el motivo y la palabra CANCELAR. No se puede deshacer.'], 'ventanilla'],
      [[DI, AD], 'Cancelar una acreditación', ['En «Consulta de acreditaciones», presione «Ver» en la acreditación.', 'Presione «Cancelar acreditación» y escriba el motivo y el fundamento.'], 'acreditaciones'],
      [[DI, AD], 'Reabrir una solicitud que se cerró por error', [`Se puede dentro de los ${n('dias_habiles_reabrir')} días hábiles siguientes al cierre.`, 'En «Consulta de trámites», busque a la persona y presione «Reabrir la solicitud».', 'Escriba el motivo. La solicitud regresa al paso en que estaba.'], 'ventanilla'],
      [[DI, AD], 'Regresar un cotejo documental que se concluyó por error', ['Solo mientras la persona no tenga grupo.', 'En «Consulta de trámites», busque a la persona y presione «Regresar el cotejo documental».', 'Escriba el motivo y elija la fecha de su nueva cita.'], 'ventanilla'],
      [[DI, AD], 'Deshacer una entrega que se registró por error', ['En «Consulta de acreditaciones», presione «Ver» en la acreditación.', 'Presione «Deshacer la entrega» y escriba el motivo. La credencial vuelve a estar por entregar.', 'No se puede si ya se pidió su reposición.'], 'acreditaciones'],
      [[DI, AD], 'Desbloquear una cuenta', ['La cuenta se bloquea cuando en la cita no era la persona.', 'Con la identidad aclarada, búsquela en «Consulta de trámites» y presione «Desbloquear la cuenta».', 'Escriba el motivo.'], 'ventanilla'],
      [[AT, CA, DI, AD], 'Ver un grupo que ya terminó', ['En «Grupos terminados», búsquelo por folio o por curso y ábralo: ahí están sus personas y su resultado.'], 'terminados'],
      [[DI], 'Consultar los grupos de un curso', ['En «Grupos» están los que se arman y los que están en curso. Abra uno para ver a sus personas.'], 'grupos'],
      [[AT], 'Consultar una acreditación', ['En «Consulta de acreditaciones», busque por nombre o número y presione «Ver».'], 'acreditaciones'],
      [[DI], 'Consultar un plazo o un horario', ['En «Configuración» están todos los valores que usa el sistema.'], 'configuracion'],
      [[CA, AD], 'Cambiar el material de estudio', ['En «Material de estudio», presione «Reemplazar archivo» o «Agregar un documento».', `Solo PDF, de hasta ${APD.tamano(n('tamano_maximo_material_bytes'))}.`], 'material'],
      [[AD], 'Cambiar un plazo, un horario o un cupo', ['En «Configuración», busque el valor o abra su apartado y presione «Cambiar».', 'Escriba el motivo. Los plazos y los cupos piden también la publicación en la Gaceta.', 'El cambio vale desde que se guarda.'], 'configuracion'],
      [[AD], 'Registrar la reducción de cuota del año', ['En «Configuración», abra «Reducción de cuota para personal de la Secretaría» y presione «Registrar la reducción de otro año».', 'Escriba el porcentaje, las fechas y el oficio que la autoriza.', 'Sin una reducción vigente, se cobra la cuota completa.'], 'configuracion'],
      [[AD], 'Registrar una falla del sistema', ['En «Configuración», abra «Fallas del sistema» y presione «Registrar una falla».', 'Escriba el día y qué falló. Quienes tenían ese día como el último para corregir reciben un día hábil más y un correo.', 'No se puede cambiar después.'], 'configuracion'],
      [[CA], 'Cambiar el horario o el lugar del curso', ['En «Configuración», busque el valor o abra su apartado y presione «Cambiar».', 'Escriba el motivo y guarde.'], 'configuracion'],
      [[AD], 'Juntar dos empresas o carreras repetidas', ['En «Catálogos», busque el nombre repetido.', 'Presione «Juntar con otra» y elija el nombre correcto.'], 'catalogos']
    ];
    const problemas = [
      [[AT, AD], 'La persona no llegó a su cita', [`Abra la cita con «Atender» y presione «No se presentó». Recibe otra fecha; con ${n('inasistencias_cotejo_maximas')} faltas, su solicitud se cierra.`]],
      [[AT, AD], 'Un original no es igual al que cargó', ['Si trae el correcto, puede cargarlo ese mismo día: deje la cita en pausa y presione «Retomar» cuando esté listo.', 'Si no lo trae, su solicitud regresa con observaciones, sin gastar una oportunidad.']],
      [[AT, AD], 'La persona ya terminó su cita y no aparece en «Grupos»', ['Falta su factura. La carga Facturación; después pasa sola a la espera de grupo.']],
      [[AT, CA, AD], 'No aparece «Armar grupo» o no deja confirmarlo', [`Revise tres cosas: que haya ${minimo} personas o más, que falten al menos ${n('dias_anticipacion_grupo')} días para el curso y que no haya ya ${n('grupos_simultaneos_maximo')} grupos esa semana.`]],
      [[AT], 'Cerré una solicitud por error', [`Pida al Directivo o a la Administración del sistema que la reabran. Tienen ${n('dias_habiles_reabrir')} días hábiles desde el cierre.`]],
      [[IN], 'Una persona dice «Sin derecho a examen»', [`No alcanzó la asistencia mínima: ${nuevo.dias_minimos_asistencia} de ${nuevo.dias_duracion} días en curso nuevo, o el día completo en renovación. Si hay un error de captura, corríjalo en «Asistencia» con «Corregir otro día».`]],
      [[AT, IN], 'Se fue el internet en el Vivero', ['No cierre la pantalla: siga trabajando en ella.', 'La asistencia y el pase de lista se guardan en el equipo y se envían solos al volver la señal. Los códigos del examen salen entonces.', 'La cita de cotejo documental conserva lo marcado; su resultado se registra con conexión.', 'Si se apaga el equipo, vuelva a entrar en ese mismo: ahí está lo que marcó.']],
      [[IN], 'Falla la computadora durante el examen', ['Suspenda el examen de esa persona y dele un código nuevo. Conserva sus respuestas y el tiempo que le quedaba.']],
      [[IN], 'No veo un grupo', ['Solo aparecen los grupos que tiene asignados. Si falta uno, pídalo a la Coordinación de capacitación.']],
      [[FA, AD], 'Cargué una factura equivocada', ['Solo se puede quitar mientras la persona no tenga grupo.', 'Ábrala en «Facturadas», presione «Quitar esta factura» y escriba el motivo. Después cargue la correcta.']],
      [[FA], 'No encuentro a la persona', ['Solo aparece cuando ya terminó su cita con el pago verificado. Si falta, consulte a Atención de trámites.']],
      [[DI, AD], 'Piden cambiar una calificación', ['Nadie la cambia a mano. Si la respuesta correcta de una pregunta estaba mal, se corrige la pregunta y el examen vuelve a calcular el resultado.']],
      [[AT, CA, IN, FA, DI, AD], 'La página no carga o no guarda', ['Actualice la página e inténtelo otra vez.', 'Si sigue igual, escriba a soporte con el folio, lo que estaba haciendo y una foto de la pantalla.']]
    ];
    // [para quién aplica, asunto, a quién]
    const contactos = [
      [[AT, IN, FA, CA], 'Reabrir una solicitud, desbloquear una cuenta o cancelar una acreditación', 'Directivo o Administración del sistema'],
      [[AT], 'Regresar un cotejo documental o deshacer una entrega por error', 'Directivo o Administración del sistema'],
      [[IN, FA, CA], 'Datos, documentos o cita de una persona', 'Atención de trámites'],
      [[AT, IN], 'Instructor, fechas y confirmación de un grupo', 'Coordinación de capacitación'],
      [[AT, CA], 'Factura de una persona', 'Facturación'],
      [[AT, CA, DI], 'Cambiar plazos, cupos o días inhábiles', 'Administración del sistema'],
      [[AT, CA, IN, FA, DI, AD], 'Fallas de la plataforma o de su acceso', SOPORTE]
    ];
    const palabras = [
      [[AT, DI, AD, FA], 'Cotejo documental', 'La cita en el Vivero donde se comparan los originales con los archivos que cargó la persona.'],
      [[AT, DI, AD], 'Con observaciones', 'La solicitud regresó a la persona para que corrija un documento.'],
      [[AT, DI, AD, FA], 'Por facturar', 'Ya terminó su cita y pagó; falta su factura para entrar a un grupo.'],
      [[AT, CA, DI, AD], 'En espera de grupo', 'Ya puede tomar el curso y aún no tiene grupo.'],
      [[AT, CA, IN, DI, AD], 'Grupo por confirmar', 'Tiene personas y semana; falta el instructor o la confirmación.'],
      [[AT, CA, DI, AD], 'Grupo combinado', 'Reúne a personas de distintas organizaciones o independientes.'],
      [[AT, CA, IN, DI, AD], 'Sin derecho a examen', 'No alcanzó la asistencia mínima.'],
      [[AT, DI, AD], 'Reposición', 'Otra credencial por pérdida, robo o deterioro, con el mismo número y vigencia.'],
      [[FA, AD], 'XML', 'El archivo de la factura del que el sistema lee el folio fiscal, el RFC y el monto.'],
      [[FA, AD], 'Folio fiscal', 'El número único de la factura, también llamado UUID.'],
      [[AT, CA, IN, FA, DI, AD], 'Folio APD\u2011S', 'El número de la solicitud. Los grupos empiezan con APD\u2011G.']
    ];
    return { tareas, problemas, contactos, palabras };
  }

  APD.cargar().then((datos) => {
    const P = window.APD_PERSONAL, Y = window.APD_AYUDA;
    const perfil = P.perfilDePrueba();
    APD.pintaCorte(datos);
    P.pintaSesion(document.querySelector('[data-sesion-personal]'), 'ayuda', perfil);
    const c = contenido(datos);
    const suyo = (lista) => lista.filter(([perfiles]) => perfiles.includes(perfil)).map(([, ...resto]) => resto);
    const secciones = Object.fromEntries(P.seccionesDelPerfil(perfil).map((s) => [s.clave, s]));
    Y.pinta(document.querySelector('main'), { quien: perfil, busca: 'Busque su duda', secciones: [
      ['tareas', '¿Qué quiere hacer?', suyo(c.tareas).map(([titulo, pasos, clave]) =>
        Y.plegable(titulo, pasos, { numerar: true, href: secciones[clave].href, boton: `Ir a ${secciones[clave].texto}` }))],
      ['problemas', 'Si algo se atora', suyo(c.problemas).map(([titulo, pasos]) => Y.plegable(titulo, pasos))],
      ['contacto', 'A quién acudir', [Y.pares(suyo(c.contactos).map(([asunto, a]) => [asunto, a === SOPORTE ? Y.correo(a) : a]), 'ay-contactos')]],
      ['palabras', 'Palabras del sistema', [Y.pares(suyo(c.palabras), 'ay-palabras')]]
    ], sinResultados: ['No hay resultados. Pruebe con otra palabra o escriba a ', Y.correo(SOPORTE), '.'] });
  }).catch(() => {
    document.querySelector('[data-ayuda-falla]').hidden = false;
  });
}());
