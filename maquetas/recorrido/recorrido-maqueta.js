/* MAQUETA (2026-12-12) · Recorrido del trámite. No es funcional: pinta la barra sobre una pantalla real del sitio para
   aprobar su forma y sus textos antes de construir app/recorrido.js. Vista en window.RECORRIDO_VISTA:
   { paso, hecho, lista, cambio, fecha }. */
(function () {
  'use strict';
  const PERSONA = 'Nadia Ejemplo Simulado';
  const FOLIO = 'APD-S-2026-00071';
  const PASOS = [
    ['Persona solicitante', 'Nadia (tú, como ella)', 'Crea tu cuenta', 'Llena «Crea tu cuenta» y presiona «Crear mi cuenta».', 'Nadia ya tiene cuenta.'],
    ['Persona solicitante', 'Nadia', 'Envía tu solicitud', 'Elige la acreditación de poda, carga los documentos y envía.', `Solicitud ${FOLIO} enviada.`],
    ['Revisión documental', 'María Ejemplo Revisora', 'Revisa la solicitud y valídala con cita', `Revisa los documentos de ${FOLIO} uno por uno y elige «Validar con cita».`, 'Validada; cita el 21 de octubre.'],
    ['Persona solicitante', 'Nadia', 'Mira tu cita y los datos de pago', 'En «Mis trámites», revisa la fecha, el lugar y la referencia de pago.', 'Vio su cita.'],
    ['Cotejo', 'María Ejemplo Revisora', 'Atiende la cita', 'Identidad, documentos originales, pago y factura.', 'Cotejo terminado: en espera de curso.'],
    ['Persona solicitante', 'Nadia', 'Mira que estás en espera de curso', 'En «Mis trámites», revisa qué sigue.', ''],
    ['Grupos', 'María Ejemplo Revisora', 'Arma un grupo con ella', 'Elige el curso, la semana y agrega a Nadia; el recorrido completa el mínimo con personas ficticias.', ''],
    ['Capacitación', 'Patricia Ejemplo Capacitadora', 'Asigna instructor y confirma el grupo', '', ''],
    ['Persona solicitante', 'Nadia', 'Mira tu grupo confirmado', '', ''],
    ['Instructor', 'Laura Ejemplo Instructora', 'Captura la asistencia', 'Días 1 a 4 del curso.', ''],
    ['Instructor', 'Laura Ejemplo Instructora', 'Pasa lista y abre el examen', 'Día 5: pasar lista da a Nadia su código.', ''],
    ['Salón de cómputo', 'Nadia, con su código', 'Presenta el examen', '', ''],
    ['Persona solicitante', 'Nadia', 'Mira tu resultado y recoge tu credencial', 'La entrega todavía no tiene pantalla del personal (P203): se simula.', ''],
    ['Público', 'cualquier persona', 'Verifica la acreditación', '', '']
  ];
  const v = window.RECORRIDO_VISTA || { paso: 1 };
  const k = v.paso - 1;
  const [papel, quien, titulo, que, hecho] = PASOS[k];
  const h = (tag, attrs, hijos) => { const e = document.createElement(tag); for (const [a, b] of Object.entries(attrs || {})) { if (b == null) continue; if (a === 'texto') e.textContent = b; else e.setAttribute(a, b); } for (const c of [].concat(hijos || [])) if (c) e.append(typeof c === 'string' ? document.createTextNode(c) : c); return e; };
  const btn = (t, clase) => h('button', { type: 'button', class: clase || 'btn btn-secundario', texto: t });

  const barra = h('section', { class: 'recorrido', 'aria-label': 'Recorrido del trámite (versión de prueba)' }, h('div', { class: 'recorrido-int' }, [
    h('div', { class: 'recorrido-fila' }, [h('p', { class: 'recorrido-paso', texto: `Recorrido del trámite · paso ${v.paso} de ${PASOS.length}` }), btn("Salir", "btn-enlace")]),
    h('ol', { class: 'recorrido-progreso', 'aria-hidden': 'true' }, PASOS.map((_, i) => h('li', { 'data-e': i < k || (i === k && v.hecho) ? 'hecho' : i === k ? 'ahora' : null }))),
    h('p', { class: 'recorrido-papel' }, [`Eres: ${papel} `, h('span', { texto: `· ${quien}` })]),
    h('p', { class: 'recorrido-que' }, [h('strong', { texto: `${titulo}. ` }), que]),
    v.fecha ? h('p', { class: 'recorrido-simulado', texto: 'La cita es el 21 de octubre y la fecha simulada es el 14: «Atender como si fuera ese día» la abre hoy.' }) : null,
    v.hecho ? h('p', { class: 'recorrido-hecho', role: 'status' }, [h('span', { 'aria-hidden': 'true', texto: '✓' }), `Hecho. ${hecho}`]) : null,
    h('div', { class: 'recorrido-acciones' }, [
      v.hecho ? btn(`Siguiente paso: ${PASOS[k + 1][2].toLowerCase()} →`, 'btn btn-primario') : null,
      v.fecha && !v.hecho ? btn('Atender como si fuera ese día') : null,
      v.hecho ? null : btn('Hacerlo por mí', 'btn-enlace'),
      h('details', v.lista ? { open: '' } : {}, [h('summary', { texto: 'Ver los 14 pasos' }),
        h('ol', { class: 'recorrido-lista' }, PASOS.map(([p, , t], i) => h('li', { 'aria-current': i === k ? 'step' : null }, [
          h('span', { class: `recorrido-num${i < k ? ' recorrido-num-hecho' : i === k ? ' recorrido-num-ahora' : ''}`, 'aria-hidden': 'true', texto: i < k ? '✓' : String(i + 1) }),
          h('span', {}, [t, h('small', { texto: p + (i < k ? ' · hecho' : i === k ? ' · ahora' : '') })])])))])
    ])
  ]));
  const ubic = document.querySelector('.ubicacion-prueba');
  const franja = document.querySelector('.entorno-pruebas');
  if (ubic) ubic.replaceWith(barra); else if (franja) franja.after(barra);

  if (v.cambio) {
    const [papelAntes, quienAntes] = PASOS[k - 1];
    const d = h('dialog', { class: 'recorrido-cambio', 'aria-labelledby': 'rc-t' }, [
      h('p', { class: 'recorrido-paso', texto: `Paso ${v.paso} de ${PASOS.length}` }),
      h('h2', { class: 'titulo-bloque', id: 'rc-t', texto: `Ahora eres: ${papel}` }),
      h('div', { class: 'recorrido-de-a' }, [h('span', {}, ['Antes', h('strong', { texto: `${papelAntes}` })]), h('span', { class: 'flecha', 'aria-hidden': 'true', texto: '→' }), h('span', {}, ['Ahora', h('strong', { texto: `${papel} · ${quien}` })])]),
      h('p', {}, [h('strong', { texto: `${titulo}. ` }), que]),
      h('p', { class: 'menu-pruebas-ayuda', texto: 'El recorrido cerró la sesión anterior y abrió la del personal con su perfil. Nadia sigue igual: lo que hizo queda guardado en este navegador.' }),
      h('div', { class: 'recorrido-acciones' }, [btn('Continuar como revisora', 'btn btn-primario'), btn('Volver al paso anterior', 'btn-enlace')])
    ]);
    document.body.append(d); d.showModal();
  }
}());
