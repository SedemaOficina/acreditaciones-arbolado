/* =========================================================
   correos.js · El correo de cada cierre de paso, en pantalla

   Liber (14/12/2026): cada pantalla que cierra un paso confirma como el acuse de la solicitud: dice que se manda un
   correo, a qué dirección, y deja ver lo que dirá, para revisarlo en pantalla antes de que exista el servicio de correo.
   Las claves (S1, T2, G1…) son las de la lista de correos de la plataforma (correo-sia/LISTA-DE-CORREOS.md, en los
   documentos del Proyecto); el texto de cada correo sale de su «Contenido mínimo».

   APD_CORREO.muestra(lugar, { clave, para, a, asunto, lineas, antes })
     · clave: la de la lista («S5»);
     · para: 'persona' (pantalla de la persona: «Te enviamos…») o 'personal' («Se envió…»);
     · a: la persona destinataria ({ nombre, correo }) o una lista de ellas (un grupo); sin correo, no se pinta nada;
     · asunto y lineas: lo que dice el correo; el pie («Consulta el detalle en “Mis trámites”») lo pone este módulo;
     · antes: elemento delante del cual va (por omisión, al final de lugar; si lugar tiene acciones
       [data-resultado-acciones] o .acuse-acciones, antes de ellas).
   Lo pintado se reemplaza si se vuelve a llamar en el mismo lugar.

   En la versión de prueba el correo no sale (no hay servicio de correo): la vista previa lo dice. En el sistema definitivo
   queda el aviso y la vista previa se quita (el correo es el correo).
   ========================================================= */
(function (global) {
  'use strict';
  const { el } = global.APD;

  /* Nombre de cada correo, como en la lista (para que Liber cruce la pantalla con la lista) */
  const NOMBRES = {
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
  const PIE = 'Consulta el detalle en «Mis trámites». Este correo no recibe respuestas.';

  const lista = (a) => [].concat(a || []).filter((x) => x && x.correo);
  const conNombre = (x) => (x.nombre ? `${x.nombre} (${x.correo})` : x.correo);

  function muestra(lugar, { clave, para = 'persona', a, asunto = '', lineas = [], antes, pie = PIE } = {}) {
    if (!lugar) return null;
    const previo = lugar.querySelector(':scope > [data-correo]');
    if (previo) previo.remove();
    const destinos = lista(a);
    if (!destinos.length) return null;
    const caja = el('div', { class: 'correo', 'data-correo': clave });

    // El aviso: a quién se manda
    const aviso = el('div', { class: 'aviso correo-aviso' });
    let texto;
    if (para === 'persona') {
      texto = [document.createTextNode('Te enviamos un correo con esto a '), el('strong', { texto: destinos[0].correo }), document.createTextNode('.')];
    } else if (destinos.length === 1) {
      texto = [document.createTextNode('Se envió un correo con esto a '), el('strong', { texto: conNombre(destinos[0]) }), document.createTextNode('.')];
    } else {
      texto = [document.createTextNode(`Se envió un correo con esto a cada una de las ${destinos.length} personas.`)];
    }
    global.FormKit.aviso(aviso, { tono: 'neutro', texto: el('p', {}, texto) });

    // La vista previa: el correo como lo recibirá la persona
    const para1 = destinos.length === 1 ? conNombre(destinos[0]) : `${destinos.length} personas: ${destinos.map((x) => x.correo).join(', ')}`;
    const vista = el('details', { class: 'correo-vista' }, [
      el('summary', { texto: 'Ver el correo' }),
      el('div', { class: 'correo-cuerpo' }, [
        el('dl', { class: 'correo-cabeza' }, [
          el('div', {}, [el('dt', { texto: 'Para' }), el('dd', { texto: para1 })]),
          el('div', {}, [el('dt', { texto: 'Asunto' }), el('dd', { texto: asunto })])
        ]),
        ...lineas.filter(Boolean).map((l) => (l instanceof Node ? l : el('p', { texto: l }))),
        pie ? el('p', { class: 'correo-pie', texto: pie }) : null
      ].filter(Boolean)),
      el('p', { class: 'correo-nota', texto: `Versión de prueba: el correo todavía no sale. Es el correo ${clave} de la lista de correos de la plataforma («${NOMBRES[clave] || clave}»).` })
    ]);
    caja.append(aviso, vista);

    const ref = antes || lugar.querySelector(':scope > [data-resultado-acciones], :scope > .acuse-acciones');
    if (ref && ref.parentElement === lugar) lugar.insertBefore(caja, ref); else lugar.append(caja);
    return caja;
  }

  /* Una lista con viñetas dentro del correo (documentos observados, qué llevar) */
  const vinetas = (items) => el('ul', { class: 'correo-lista' }, items.filter(Boolean).map((t) => el('li', { texto: t })));
  /* Cómo y dónde pagar, en los correos que piden un pago (S5 y A9): los mismos datos que «Mis trámites» (APD.pago) */
  const dondePagar = (datos) => {
    const pago = global.APD.pago(datos);
    return [pago.instrucciones, pago.cuenta.length ? vinetas(pago.cuenta.map(([etq, valor]) => `${etq}: ${valor}.`)) : 'Banco y cuenta: por confirmar.'].filter(Boolean);
  };
  /* La persona destinataria a partir de un registro de solicitante */
  const de = (p) => (p ? { nombre: global.APD.nombreCompleto(p), correo: p.correo } : null);

  global.APD_CORREO = { muestra, vinetas, dondePagar, de, NOMBRES };
}(window));
