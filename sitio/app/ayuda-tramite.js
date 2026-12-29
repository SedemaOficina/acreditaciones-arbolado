/* ayuda-tramite.js · «Ayuda» para quien hace el trámite (pública, sin cuenta; maqueta aprobada por Liber el 27/12/2026): qué
   hacer según lo que dice su solicitud, preguntas frecuentes, palabras del trámite y con quién acudir. Los plazos, horarios,
   días y calificaciones salen de los parámetros y de los cursos; los nombres de los estados, de APD.ESTADOS. El teléfono y el
   correo salen solos cuando dejen de estar pendientes (P132). Lo pinta ayuda-pinta.js. */
(function () {
  'use strict';
  function contenido(datos) {
    const n = (clave) => APD.parametro(datos, clave);
    const hora = (clave) => APD.parametroTexto(datos, clave).replace(/^0/, '');
    const dias = (k) => APD.plural(k, 'día', 'días');
    const nota = (tipo) => Number(APD.curso(datos, tipo, 'nueva').calificacion_minima).toFixed(1);
    const nuevo = APD.curso(datos, 'poda', 'nueva'), renueva = APD.curso(datos, 'poda', 'renovacion');
    const meses = n('meses_despues_renovacion');
    const sede = APD.sede(datos);
    const E = Object.fromEntries(Object.entries(APD.ESTADOS).map(([k, e]) => [k, e.texto]));
    // [lo que dice su solicitud, qué hacer]
    const estados = [
      [E.borrador, ['Todavía no la envías. Presiona «Continuar solicitud», carga lo que falta y envíala.']],
      [E.enviada, [`No tienes que hacer nada. La revisión tarda hasta ${n('dias_habiles_revision')} días hábiles y el resultado llega a tu correo.`]],
      [E.con_observaciones, ['Un documento necesita corregirse. Presiona «Corregir y reenviar»: ahí dice cuál y por qué.', `Tienes ${n('dias_habiles_correccion')} días hábiles y ${APD.plural(n('oportunidades_correccion'), 'oportunidad', 'oportunidades')}.`]],
      [E.validada_en_linea, ['Paga antes de tu cita con los datos que aparecen en «Mis trámites».', 'Lleva tus documentos originales, tu identificación oficial y tu comprobante de pago. No lleves copias.']],
      [E.lista_para_curso, ['Ya terminaste tu cita. Primero la Secretaría emite la factura de tu pago y después entras a la espera de grupo.', `Cuando se junten al menos ${nuevo.cupo_minimo} personas, te asignamos grupo y te avisamos por correo.`]],
      [E.inscrita, ['Asiste en las fechas que aparecen en «Mis trámites». El último día presentas el examen.']],
      [E.aprobada, ['Aprobaste el examen. Tu acreditación se emite cuando la Secretaría confirme que tu institución terminó de pagar el curso.']],
      [E.acreditada, [`Aprobaste el examen y tu acreditación ya se emitió. Recoge tu credencial ese mismo día, en la oficina del ${sede.nombre}.`, 'Si no pudiste, ve por ella otro día.']],
      [`${E.no_acreditada} o ${E.sin_derecho_examen}`, ['No alcanzaste la calificación o la asistencia mínima. Puedes iniciar una solicitud nueva, con su pago.']],
      [E.rechazada, ['Tus estudios no cumplen lo que se pide para dictaminador técnico. El motivo está en «Mis trámites».', 'Si cuentas con otro grado de estudios, puedes iniciar una solicitud nueva.']],
      ['Cancelada o Cerrada', ['Esa solicitud ya no sigue. El motivo está en «Mis trámites».', 'Puedes iniciar una solicitud nueva.']]
    ];
    const preguntas = [
      ['Tu cuenta', [
        ['Olvidé mi contraseña', ['Escribe tu CURP y presiona «Enviar código».', 'El código llega a tu correo y vence en 15 minutos. Con él creas otra contraseña.'], 'entrar.html#olvide', 'Recuperar mi contraseña'],
        ['Mi nombre o mi CURP están mal', [`Díselo a quien te atienda en tu cita. Si no quieres esperar, ve al ${sede.nombre}.`]],
        ['Cambié de correo o de teléfono', ['Cámbialos en «Mi perfil».'], 'datos.html', 'Ir a Mi perfil'],
        ['Ya no puedo entrar a mi correo', ['Si todavía entras a tu cuenta, cámbialo en «Mi perfil».', `Si no, ve al ${sede.nombre} con tu identificación oficial. Ahí registran tu correo nuevo y creas otra contraseña.`]],
        ['Mi cuenta está bloqueada', [`Ve al ${sede.nombre} con tu identificación oficial para aclararlo.`]]
      ]],
      ['Tus documentos', [
        ['¿Qué documentos necesito?', ['Depende de la acreditación y de si es nueva o renovación.'], 'pasos-y-requisitos.html#t-requisitos', 'Ver los requisitos'],
        ['No puedo cargar un documento', [`Debe ser PDF, medir hasta ${APD.tamano(n('tamano_maximo_archivo_bytes'))} y no tener contraseña.`, 'Si le tomaste una foto, conviértela a PDF antes de cargarla.']],
        ['¿Y si el sistema falla el último día para corregir?', ['La Secretaría amplía tu plazo un día hábil y te avisa por correo. No tienes que pedirlo.', 'Tu fecha nueva aparece en «Mis trámites».'], 'tramites.html', 'Ir a Mis trámites'],
        ['¿Qué comprobante de domicilio sirve?', ['De luz, agua, telefonía o internet, de no más de tres meses.']]
      ]],
      ['Tu cita y tu pago', [
        ['¿Cuánto cuesta y dónde pago?', ['Cuando ya tienes cita, «Mis trámites» te dice el monto y los datos del banco. Paga antes de ir.'], 'tramites.html', 'Ir a Mis trámites'],
        ['No puedo ir a mi cita', [`Avisa antes de ese día en el ${sede.nombre}. ${n('reprogramaciones_cita') === 1 ? 'Se cambia una sola vez.' : `Se cambia hasta ${n('reprogramaciones_cita')} veces.`}`, `Si no avisas y faltas, te damos otra fecha. Con ${n('inasistencias_cotejo_maximas')} faltas, tu solicitud se cierra.`]],
        ['Quiero cancelar mi solicitud', ['En «Mis trámites», presiona «Cancelar esta solicitud».', `Después de tu cotejo documental, pídelo al personal de la Secretaría en el ${sede.nombre}.`], 'tramites.html', 'Ir a Mis trámites'],
        ['¿Puedo pedir factura a mi nombre?', ['Sí. Carga tu constancia de situación fiscal en la solicitud o llévala a tu cita.']]
      ]],
      ['Tu curso y tu examen', [
        ['¿Cuánto dura el curso?', [`${dias(nuevo.dias_duracion)} la primera vez y ${dias(renueva.dias_duracion)} la renovación, de ${hora('curso_hora_entrada')} a ${hora('curso_hora_salida')}, en el ${sede.nombre}.`]],
        ['¿Puedo faltar?', [`En el curso de ${dias(nuevo.dias_duracion)}, hasta ${dias(nuevo.dias_duracion - nuevo.dias_minimos_asistencia)}. En el de renovación, no.`]],
        ['¿Cómo me preparo para el examen?', ['Con el material de estudio: está en «Mis trámites» desde que termina tu cotejo documental. Durante el examen no puedes consultarlo.', `Necesitas ${nota('poda')} en poda y ${nota('dictaminador')} en dictaminador técnico.`], 'tramites.html', 'Ir a Mis trámites']
      ]],
      ['Tu credencial', [
        ['¿Cuándo puedo renovar?', [`Desde ${n('dias_antes_renovacion')} días antes de que venza y hasta ${meses === 12 ? 'un año' : `${meses} meses`} después. Mientras esté vencida, no puedes trabajar con ella.`], 'tramites.html', 'Ir a Mis trámites'],
        ['Perdí mi credencial, me la robaron o se dañó', ['En «Mis trámites», presiona «Pedir la reposición de tu credencial».', 'Por pérdida o robo necesitas el acta. Si se dañó, entrégala al recoger la nueva.'], 'tramites.html', 'Ir a Mis trámites'],
        ['¿Cómo compruebo que una acreditación es válida?', ['Escribe su número en la consulta pública. No necesitas cuenta.'], 'verificar.html', 'Verificar una acreditación']
      ]]
    ];
    const palabrasTu = [
      ['Acreditación', 'El documento de la Secretaría que te permite trabajar en el arbolado urbano. Dura un año.'],
      ['Poda y derribo', 'Para podar o derribar árboles.'],
      ['Dictaminador técnico', `Para dictaminar el arbolado. La primera vez necesitas tener vigente la de poda y derribo, y haberla tenido al menos ${n('anios_poda_dictaminador')} años consecutivos.`],
      ['Cotejo documental', 'La cita donde comparamos tus documentos originales con los que cargaste.'],
      ['Folio', 'El número de tu solicitud. Empieza con APD\u2011S.'],
      ['Días hábiles', 'De lunes a viernes, sin contar los días inhábiles.'],
      ['Reposición', 'Una credencial nueva con el mismo número y la misma vigencia.']
    ];
    return { estados, preguntas, palabrasTu };
  }

  APD.cargar().then((datos) => {
    APD.pintaCorte(datos);
    // Con la sesión abierta, el regreso es a «Mis trámites»
    if (APD.personaDeSesion(datos)) {
      document.querySelector('[data-atras]').setAttribute('href', 'tramites.html');
      document.querySelector('[data-atras-texto]').textContent = 'Mis trámites';
    }
    const Y = window.APD_AYUDA, { el } = APD;
    const c = contenido(datos), sede = APD.sede(datos), informes = APD.informes(datos);
    Y.pinta(document.querySelector('main'), { quien: 'solicitante', busca: 'Busca tu duda', secciones: [
      ['estado', '¿En qué va tu trámite?', [el('p', { class: 'ayuda', texto: 'Busca aquí lo que dice tu solicitud en «Mis trámites».' }), ...c.estados.map(([t, p]) => Y.plegable(t, p))]],
      ['preguntas', 'Preguntas frecuentes', c.preguntas.map(([grupo, lista]) => el('div', { class: 'ay-grupo' }, [el('h3', { texto: grupo }),
        ...lista.map(([t, p, href, boton]) => Y.plegable(t, p, { href, boton }))]))],
      ['palabras', 'Palabras del trámite', [Y.pares(c.palabrasTu, 'ay-palabras')]],
      ['contacto', '¿Con quién acudir?', [el('div', { class: 'ay-item' }, [el('p', {}, ['Al personal de la Secretaría en el ', el('strong', { texto: sede.nombre }), `${sede.direccion ? ` (${sede.direccion.replace(/\.$/, '')})` : ''}, ${informes}.`]),
        el('p', { texto: 'También puede ayudarte un familiar o un amigo.' })])]]
    ], sinResultados: [`No encontramos esa palabra. Prueba con otra o pregunta en el ${sede.nombre}, ${informes}.`] });
  }).catch(() => {
    document.querySelector('[data-ayuda-falla]').hidden = false;
  });
}());
