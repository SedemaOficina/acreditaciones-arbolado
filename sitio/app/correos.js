/* =========================================================
   correos.js · El correo de cada cierre de paso, en pantalla

   Liber (14/12/2026): cada pantalla que cierra un paso confirma como el acuse de la solicitud: dice que se manda un
   correo, a qué dirección, y deja ver lo que dirá, para revisarlo en pantalla antes de que exista el servicio de correo.
   Las claves (S1, T2, G1…) son las de la lista de correos de la plataforma (correo-sia/LISTA-DE-CORREOS.md, en los
   documentos del Proyecto).

   Reglas del SIA (24/12/2026): el correo avisa, no transporta. Es un texto corto con el enlace a la plataforma, donde el
   detalle se lee con sesión; sin adjuntos y sin datos personales en el asunto ni en el cuerpo. Aquí sí van el folio, la
   situación del trámite, las fechas, el lugar y la hora. No van: nombre, CURP, número de acreditación (con él cualquiera
   ve el nombre en «Verificar»), número de expediente, calificación, motivos, observaciones, montos ni cuentas. Todos los
   textos viven en TEXTOS: una pantalla sólo da los datos que su texto usa.

   APD_CORREO.muestra(lugar, { clave, caso, para, a, datos, antes, nota })
     · clave: la de la lista («S5»); caso: la variante, si el correo tiene varias («pausa»);
     · para: 'persona' (pantalla de la persona: «Te enviamos…») o 'personal' («Se envió…»);
     · a: la persona destinataria ({ nombre, correo }) o una lista de ellas (un grupo); sin correo, no se pinta nada;
     · datos: lo que usa el texto (folio, cita, sede…);
     · antes: elemento delante del cual va (por omisión, al final de lugar; si lugar tiene acciones
       [data-resultado-acciones] o .acuse-acciones, antes de ellas);
     · nota: algo que no es parte del correo (un pendiente), debajo de la vista previa.
   Lo pintado se reemplaza si se vuelve a llamar en el mismo lugar.

   En la versión de prueba el correo no sale (no hay servicio de correo): la vista previa lo dice. En el sistema definitivo
   queda el aviso y la vista previa se quita (el correo es el correo).
   ========================================================= */
(function (global) {
  'use strict';
  const { el } = global.APD;

  /* Nombre de cada correo, como en la lista (para que Liber cruce la pantalla con la lista) */
  const NOMBRES = {
    C4: 'Cambio de correo',
    C6: 'Bienvenida',
    C7: 'Cuenta desbloqueada',
    C8: 'Dato corregido',
    S1: 'Solicitud enviada',
    S2: 'Solicitud con observaciones',
    S5: 'Documentos validados: cita de cotejo documental',
    S6: 'Solicitud rechazada',
    S7: 'Solicitud cerrada: se agotaron las oportunidades de corrección',
    S8: 'Corrección recibida',
    S9: 'Solicitud cancelada',
    S10: 'Solicitud reabierta',
    S11: 'Plazo para corregir ampliado por falla del sistema',
    T2: 'Resultado de la cita',
    T3: 'Cuenta bloqueada por identidad',
    T4: 'Documento correcto recibido',
    T5: 'Cita reprogramada',
    F1: 'Factura disponible',
    G1: 'Grupo asignado',
    G2: 'Cambio o cancelación del grupo, o baja',
    G4: 'Resultado del examen',
    A1: 'Acreditación entregada',
    A8: 'Acreditación cancelada',
    A9: 'Reposición de la credencial'
  };
  const PIE = 'Este correo no recibe respuestas.';
  /* A dónde lleva el botón de cada correo; debajo va la dirección escrita, como pide el SIA */
  const ENLACES = {
    tramites: ['tramites.html', 'Ir a «Mis trámites»'],
    perfil: ['datos.html', 'Ir a «Mi perfil»'],
    entrar: ['entrar.html', 'Entrar'],
    recuperar: ['entrar.html#olvide', 'Crear otra contraseña']
  };
  /* El texto de cada correo: d → [asunto, líneas, enlace]. Sin enlace dicho, «Mis trámites»; null, sin enlace. */
  const TEXTOS = {
    // El personal registró otro correo, con la persona presente (P242): uno al nuevo y otro al anterior
    'C4.nuevo': () => ['Este es el correo de tu cuenta', ['La Secretaría registró este correo en tu cuenta del Sistema de Acreditaciones de Poda y Dictaminación. Aquí te llegarán tus avisos.', 'Si olvidaste tu contraseña, crea otra con un código que te llegará a este correo.'], 'recuperar'],
    'C4.anterior': (d) => ['Cambió el correo de tu cuenta', ['La Secretaría registró otro correo en tu cuenta, a petición de su titular, que se presentó con su identificación oficial. Los avisos ya no llegarán a este correo.', `Si no fuiste tú, ve cuanto antes al ${d.sede} con tu identificación oficial, ${d.informes}.`], null],
    C6: () => ['Tu cuenta está lista', ['Ya tienes cuenta en el Sistema de Acreditaciones de Poda y Dictaminación.', 'Qué sigue: inicia tu solicitud en «Mis trámites».']],
    C7: () => ['Tu cuenta está desbloqueada', ['La Secretaría desbloqueó tu cuenta: ya puedes entrar y, si lo necesitas, iniciar una solicitud nueva.'], 'entrar'],
    'C8.cuenta': (d) => [`Corregimos ${d.dato} en tu cuenta`, ['La Secretaría hizo la corrección que pediste. Revísala en «Mi perfil»: así aparecerá en tu factura y en tu credencial.', 'Si tú no la pediste, comunícate con la Secretaría.'], 'perfil'],
    'C8.solicitud': (d) => [`Corregimos ${d.dato} en tu solicitud ${d.folio}`, ['La Secretaría hizo la corrección que pediste. Revísala en «Mis trámites».', 'Si tú no la pediste, comunícate con la Secretaría.']],
    'C8.factura': (d) => [`Corregimos la factura de tu solicitud ${d.folio}`, ['La Secretaría quitó una factura que se cargó por error en tu solicitud. Te avisamos cuando esté la tuya.', 'Tu solicitud sigue en trámite y conserva su lugar.']],
    'C8.entrega': (d) => ['Tu credencial sigue por entregar', ['La Secretaría había registrado por error la entrega de tu credencial y ya lo corrigió. Tu acreditación conserva su número y su vigencia.', `Recoge tu credencial en la oficina del ${d.sede}. Si ya la tienes, comunícate con la Secretaría.`]],
    S1: (d) => [`Recibimos tu solicitud ${d.folio}`, [`La Secretaría revisa tus documentos en un plazo de hasta ${d.dias} días hábiles y te avisa por correo.`, 'Tu acuse está en «Mis trámites».']],
    S2: (d) => [`Corrige tu solicitud ${d.folio}`, [`Tu solicitud tiene observaciones. Corrígela y vuelve a enviarla a más tardar el ${d.limite}; si no, se cierra.`, d.ultima ? 'Es tu última oportunidad para corregir.' : '', 'Qué corregir está en «Mis trámites».']],
    S5: (d) => [`Ya tienes cita de cotejo documental · ${d.folio}`, [`Tus documentos están completos. Tu cita es el ${d.cita}, en el ${d.sede}.`,
      'Paga antes de tu cita. Lleva los originales de tus documentos, tu identificación oficial y tu comprobante de pago.', d.publico ? 'Si ahora quieres la factura a tu nombre, lleva tu constancia de situación fiscal.' : '',
      'Los datos para pagar y cómo llegar están en «Mis trámites».']],
    S6: (d) => [`Tu solicitud ${d.folio} no procede`, ['La Secretaría revisó tu solicitud y no procede. El motivo está en «Mis trámites».', 'Puedes iniciar una solicitud nueva cuando cumplas los requisitos.']],
    // Con cita de cotejo documental recibió los datos para pagar: no se le dice que no pagó (auditoría 2026-12-29, B2-03)
    'S7.con_cita': (d) => [`Se cerró tu solicitud ${d.folio}`, ['Se agotaron las oportunidades de corrección. Lo que faltó corregir está en «Mis trámites».', `Puedes iniciar una solicitud nueva de inmediato. Si ya pagaste, acude al ${d.sede} con tu comprobante, ${d.informes}.`]],
    S7: (d) => [`Se cerró tu solicitud ${d.folio}`, ['Se agotaron las oportunidades de corrección. Lo que faltó corregir está en «Mis trámites».', 'No pagaste nada por esta solicitud y puedes iniciar una nueva de inmediato.']],
    S8: (d) => [`Recibimos la corrección de tu solicitud ${d.folio}`, ['La Secretaría revisa solo los documentos que corregiste.', 'Te avisamos por correo si todavía falta algo o cuándo es tu cita de cotejo documental.']],
    'S9.persona': (d) => [`Cancelaste tu solicitud ${d.folio}`, [`Tu solicitud quedó cancelada el ${d.fecha}.`, 'Puedes iniciar una solicitud nueva cuando quieras.']],
    'S9.personal': (d) => [`Se canceló tu solicitud ${d.folio}`, [`La Secretaría canceló tu solicitud el ${d.fecha}. El motivo está en «Mis trámites».`, 'Puedes iniciar una solicitud nueva cuando quieras.']],
    'S10.reabierta': (d) => [`Tu solicitud ${d.folio} sigue en trámite`, ['La Secretaría reabrió tu solicitud.', d.cita ? `Tu cita de cotejo documental es el ${d.cita}, en el ${d.sede}.` : '', 'El motivo y qué sigue están en «Mis trámites».']],
    'S10.cotejo': (d) => [`Tu solicitud ${d.folio} sigue en trámite`, ['La Secretaría necesita repetir tu cotejo documental. Conservas tu lugar en la espera de grupo y no pagas otra vez.', `Tu cita es el ${d.cita}, en el ${d.sede}.`, 'El motivo y qué llevar están en «Mis trámites».']],
    // Va a varias personas a la vez: sin folio, como G1
    S11: (d) => [`Tienes hasta el ${d.limite} para corregir tu solicitud`, [`El sistema falló el ${d.fecha}, cuando vencía tu plazo. Por eso lo ampliamos.`, `Corrige tu solicitud y vuelve a enviarla a más tardar el ${d.limite}; si no, se cierra.`, 'Qué corregir está en «Mis trámites».']],
    'T2.terminado': (d) => [`Terminó tu cotejo documental · ${d.folio}`, ['Qué sigue: la Secretaría carga tu factura y después te asigna un grupo del curso. Te avisamos por correo.']],
    'T2.pausa': (d) => [`Carga hoy el documento correcto · ${d.folio}`, ['Tu cotejo documental está en pausa: algo no coincidió con el original.', 'Carga hoy el documento correcto en «Mis trámites» y regresa con la persona que te atiende. La pausa termina hoy.']],
    'T2.con_observaciones': (d) => [`Corrige tu solicitud ${d.folio}`, ['En tu cita, algo no coincidió con el original.', `Qué corregir está en «Mis trámites». Corrígelo ahí y vuelve a enviar tu solicitud a más tardar el ${d.limite}; si no, se cierra.`]],
    'T2.otra_cita': (d) => [`Tu cita nueva de cotejo documental: ${d.cita}`, [`Faltó tu comprobante de pago. Tu cita nueva de la solicitud ${d.folio} es el ${d.cita}, en el ${d.sede}.`, 'Lleva los originales, tu identificación oficial y tu comprobante. Si ya pagaste, no pagues otra vez.']],
    'T2.no_se_presento': (d) => [`Tu cita nueva de cotejo documental: ${d.cita}`, [`No te presentaste a tu cita. Tu cita nueva de la solicitud ${d.folio} es el ${d.cita}, en el ${d.sede}.`, 'Si tampoco te presentas, tu solicitud se cierra.']],
    'T2.cerrar': (d) => [`Se cerró tu solicitud ${d.folio}`, ['No te presentaste a tu cita por segunda vez.', 'Puedes iniciar una solicitud nueva cuando quieras.']],
    // Sin enlace: con la cuenta bloqueada no puede entrar
    T3: (d) => ['Tu cuenta está bloqueada', ['Tu solicitud se concluyó y no puedes entrar a tu cuenta mientras la Secretaría aclara tu caso.', `Para aclararlo, preséntate con tu identificación oficial en el ${d.sede}, ${d.informes}.`], null],
    T4: (d) => [`Recibimos lo que cargaste · ${d.folio}`, [`Regresa hoy con la persona que te atiende en el ${d.sede} para terminar tu cotejo documental.`]],
    T5: (d) => [`Cambió tu cita de cotejo documental: ${d.cita}`, [`Tu cita nueva de la solicitud ${d.folio} es el ${d.cita}, en el ${d.sede}. Sustituye a la del ${d.anterior}.`, 'Lleva los originales, tu identificación oficial y tu comprobante de pago.', 'El motivo está en «Mis trámites».']],
    F1: () => ['Tu factura está disponible', ['Descárgala en «Mis trámites», en «Documentos de esta solicitud».', 'Qué sigue: la Secretaría te asigna un grupo del curso y te avisa las fechas.']],
    G1: (d) => [`Tu curso: ${d.fechas}`, [`Hora de entrada: ${d.hora}. Lugar: ${d.lugar}.`, 'El examen es el último día.', 'El horario, la asistencia mínima y el material de estudio están en «Mis trámites».']],
    // Cambió el lugar en «Configuración» y el grupo ya estaba confirmado; va a varias personas: sin folio, como G1
    'G2.lugar': (d) => [`Cambió el lugar de tu ${d.que}`, [`Lugar nuevo: ${d.lugar}.`, `Las fechas y la hora no cambian.${d.enSede ? ' Cómo llegar está en «Mis trámites».' : ''}`]],
    'G2.hora': (d) => ['Cambió la hora de tu examen', [`Es el ${d.examen}. Lugar: ${d.lugar}.`]],
    'G2.cancelado': () => ['Se canceló tu grupo del curso', ['Vuelves a la espera de grupo y conservas tu lugar por antigüedad.', 'Te avisamos cuando tengas grupo nuevo.']],
    'G2.baja': (d) => ['Saliste de tu grupo del curso', ['La Secretaría te dio de baja de tu grupo. Vuelves a la espera y conservas tu lugar por antigüedad.', `${d.enMarcha ? 'Tomarás el curso completo con otro grupo. ' : ''}Te avisamos cuando tengas grupo nuevo.`]],
    G4: () => ['Ya está el resultado de tu curso', ['Consulta en «Mis trámites» tu resultado y qué sigue.']],
    A1: (d) => ['Recibiste tu credencial', [d.desde ? `Tu acreditación renovada de ${d.tipo} empieza el ${d.desde} y vence el ${d.vence}. Hasta entonces, trabaja con la anterior.` : `Tu acreditación de ${d.tipo} está vigente hasta el ${d.vence}.`, 'Tu credencial y tu comprobante de recepción están en «Mis trámites».']],
    'A8.renovada': (d) => ['Se canceló la renovación de tu acreditación', [`La Secretaría canceló tu acreditación renovada de ${d.tipo}, que empezaba el ${d.desde}.`, `Tu acreditación anterior sigue vigente hasta el ${d.hasta}: puedes seguir trabajando con ella.`, 'El motivo y el fundamento están en «Mis trámites».']],
    A8: (d) => ['Se canceló tu acreditación', [`La Secretaría canceló tu acreditación de ${d.tipo}. Desde el ${d.fecha} no puedes ejercerla.`, 'Si tenías una renovación o una reposición en trámite, o una renovación que todavía no empieza, también se cancelaron.', 'El motivo y el fundamento están en «Mis trámites».']],
    'A9.recibida': (d) => ['Recibimos tu solicitud de reposición', [`La Secretaría revisa el acta de tu credencial de ${d.tipo}. Te avisamos por correo si debes corregirla o si ya puedes pagar.`]],
    'A9.corregida': (d) => ['Recibimos tu acta corregida', [`La Secretaría revisa el acta de tu credencial de ${d.tipo}. Te avisamos por correo si debes corregirla o si ya puedes pagar.`]],
    'A9.deterioro': (d) => ['Paga la reposición de tu credencial y recógela', [`Recibimos tu solicitud de reposición de tu credencial de ${d.tipo}. Los datos para pagar están en «Mis trámites».`, `Recógela en la oficina del ${d.sede} con tu identificación oficial, tu comprobante de pago y la credencial deteriorada.`]],
    'A9.con_observaciones': (d) => ['Corrige el acta de tu reposición', [`El acta de tu credencial de ${d.tipo} tiene observaciones.`, 'Qué corregir está en «Mis trámites». Carga ahí el acta corregida.']],
    'A9.acta_aceptada': (d) => ['Paga la reposición de tu credencial y recógela', [`La Secretaría aceptó el acta de tu credencial de ${d.tipo}. Los datos para pagar están en «Mis trámites».`, `Recógela en la oficina del ${d.sede} con tu identificación oficial y tu comprobante de pago.`]],
    'A9.repuesta': (d) => ['Recibiste tu credencial repuesta', [`Tu credencial de ${d.tipo} conserva su número y su vigencia. La anterior ya no tiene validez.`]],
    'A9.cancelada': (d) => ['Se canceló la reposición de tu credencial', [`La Secretaría canceló la reposición de tu credencial de ${d.tipo}. El motivo está en «Mis trámites».`, 'Tu acreditación sigue vigente. Si todavía necesitas otra credencial, puedes pedirla de nuevo.']],
    'A9.cancelaste': (d) => ['Cancelaste la reposición de tu credencial', [`Tu acreditación de ${d.tipo} sigue vigente.`, 'Si necesitas otra credencial, puedes pedirla de nuevo.']]
  };

  const lista = (a) => [].concat(a || []).filter((x) => x && x.correo);
  const conNombre = (x) => (x.nombre ? `${x.nombre} (${x.correo})` : x.correo);

  function muestra(lugar, { clave, caso = '', para = 'persona', a, datos = {}, antes, nota } = {}) {
    if (!lugar) return null;
    const previo = lugar.querySelector(':scope > [data-correo]');
    if (previo) previo.remove();
    const destinos = lista(a);
    const texto1 = TEXTOS[caso ? `${clave}.${caso}` : clave];
    if (!destinos.length || !texto1) return null;
    const [asunto, lineas, enlace = 'tramites'] = texto1(datos);
    const caja = el('div', { class: 'correo', 'data-correo': clave });

    // El aviso: a quién se manda
    const aviso = el('div', { class: 'aviso correo-aviso' });
    let texto;
    if (para === 'persona') {
      texto = [document.createTextNode('Te enviamos un aviso por correo a '), el('strong', { texto: destinos[0].correo }), document.createTextNode('.')];
    } else if (destinos.length === 1) {
      texto = [document.createTextNode('Se envió un aviso por correo a '), el('strong', { texto: conNombre(destinos[0]) }), document.createTextNode('.')];
    } else {
      texto = [document.createTextNode(`Se envió un aviso por correo a cada una de las ${destinos.length} personas.`)];
    }
    global.FormKit.aviso(aviso, { tono: 'neutro', texto: el('p', {}, texto) });

    // La vista previa: el correo como lo recibirá la persona
    const para1 = destinos.length === 1 ? destinos[0].correo : `${destinos.length} correos, uno por persona`;
    const [pagina, boton] = ENLACES[enlace] || [];
    const vista = el('details', { class: 'correo-vista' }, [
      el('summary', { texto: 'Ver el correo' }),
      el('div', { class: 'correo-cuerpo' }, [
        el('dl', { class: 'correo-cabeza' }, [
          el('div', {}, [el('dt', { texto: 'Para' }), el('dd', { texto: para1 })]),
          el('div', {}, [el('dt', { texto: 'Asunto' }), el('dd', { texto: asunto })])
        ]),
        ...lineas.filter(Boolean).map((l) => el('p', { texto: l })),
        // Como se verá, sin llevar a ningún lado: desde la pantalla del personal, el enlace es de la persona
        pagina ? el('p', { class: 'correo-enlace' }, [el('span', { class: 'correo-boton', texto: boton }), el('span', { class: 'correo-direccion', texto: new URL(pagina, document.baseURI).href })]) : null,
        el('p', { class: 'correo-pie', texto: PIE })
      ].filter(Boolean)),
      el('p', { class: 'correo-nota', texto: `Versión de prueba: el correo todavía no sale. Es el correo ${clave} de la lista de correos de la plataforma («${NOMBRES[clave] || clave}»).` }),
      nota ? el('p', { class: 'correo-nota pendiente', texto: nota }) : null
    ].filter(Boolean));
    caja.append(aviso, vista);

    const ref = antes || lugar.querySelector(':scope > [data-resultado-acciones], :scope > .acuse-acciones');
    if (ref && ref.parentElement === lugar) lugar.insertBefore(caja, ref); else lugar.append(caja);
    return caja;
  }

  /* La persona destinataria a partir de un registro de solicitante */
  const de = (p) => (p ? { nombre: global.APD.nombreCompleto(p), correo: p.correo } : null);

  global.APD_CORREO = { muestra, de, NOMBRES, TEXTOS };
}(window));
