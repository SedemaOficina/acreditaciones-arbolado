/* pasos-y-requisitos.js · Pasos y requisitos del trámite: requisitos, plazos y duraciones salen del catálogo de la base
   (datos/ficticios.json), no se escriben a mano en la página. */
(function () {
  'use strict';
  const { el } = APD;

  /* Sólo lo que la persona carga o necesita tener (auditoría 2026-12-29, C5-05): la factura, la fotografía de la credencial y
     el comprobante de recepción los hace el personal, y la acreditación que se renueva ya la encuentra el sistema */
  const loTraeLaPersona = (r) => r.momento === 'en_linea' && !/_anterior$/.test(r.clave);

  function pinta(datos) {
    // Los [data-param] y [data-param-texto] los llena APD.cargar en todas las pantallas (configuración, 13/12/2026)
    const nueva = APD.curso(datos, 'poda', 'nueva');
    const renov = APD.curso(datos, 'poda', 'renovacion');
    const dur = document.querySelector('[data-duraciones]');
    if (dur && nueva && renov) {
      const dias = (n) => `${n} ${n === 1 ? 'día' : 'días'}`;
      dur.textContent = `de ${dias(nueva.dias_duracion)} la primera vez y de ${dias(renov.dias_duracion)} la renovación`;
    }

    const requisito = Object.fromEntries(datos.requisito.map((r) => [r.clave, r]));
    const caja = document.querySelector('[data-requisitos]');
    const bloques = [];
    for (const tipo of ['poda', 'dictaminador']) {
      for (const modalidad of ['nueva', 'renovacion']) {
        const c = APD.curso(datos, tipo, modalidad);
        const filas = datos.requisito_curso
          .filter((rc) => rc.tipo_acreditacion === tipo && rc.modalidad === modalidad && requisito[rc.requisito].activo && loTraeLaPersona(requisito[rc.requisito]))
          .sort((a, b) => a.orden - b.orden);
        const lista = el('ul', { class: 'lista-obs' }, filas.map((rc) => {
          const r = requisito[rc.requisito];
          // La constancia sólo se pide a quien quiere su factura con sus datos, aunque el curso la marque obligatoria (C5-03)
          const soloFactura = r.condicion === 'factura_con_datos';
          const nota = APD.limpia(rc.nota) ? ` ${APD.limpia(rc.nota)}` : '';
          return el('li', {}, [
            el('strong', { texto: r.nombre + (rc.obligatorio && !soloFactura ? '' : ' (si aplica)') }),
            document.createTextNode(`. ${soloFactura ? 'Solo si quieres tu factura con tus datos. ' : ''}${APD.limpia(r.descripcion)}${nota}`),
            // Dónde obtenerlo (p. ej. la CURP en gob.mx), en otra pestaña
            r.enlace ? document.createTextNode(' ') : null,
            r.enlace ? el('a', { href: r.enlace, target: '_blank', rel: 'noopener' }, [document.createTextNode(r.enlace_texto), el('span', { class: 'solo-lector', texto: ' (se abre en otra pestaña)' })]) : null,
            r.enlace ? document.createTextNode('.') : null
          ]);
        }));
        const curso = c ? el('p', { class: 'texto-gris', texto: `Curso de ${c.dias_duracion} ${c.dias_duracion === 1 ? 'día' : 'días'}; asistencia mínima de ${c.dias_minimos_asistencia} ${c.dias_minimos_asistencia === 1 ? 'día' : 'días'}; calificación mínima del examen: ${Number(c.calificacion_minima).toFixed(1)}. Pago de derechos: ${c.pago_monto != null ? Number(c.pago_monto).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' }) : 'pendiente de la Gaceta Oficial'}.` }) : null;
        bloques.push(el('details', { class: 'plegable' }, [
          el('summary', { class: 'plegable-titulo', texto: `${APD.TIPOS[tipo]} · ${APD.MODALIDADES[modalidad].toLowerCase()}` }),
          el('div', { class: 'plegable-cuerpo' }, [lista, modalidad === 'renovacion' ? el('p', { texto: 'Si tu acreditación es del registro anterior de la Secretaría, en tu primera renovación cargas todos los documentos.' }) : null, curso])
        ]));
      }
    }
    caja.replaceChildren(...bloques);
  }

  APD.cargar().then(pinta).catch(() => {
    const caja = document.querySelector('[data-requisitos]');
    if (caja) caja.replaceChildren(el('p', { class: 'vacio', texto: 'No se pudieron cargar los requisitos. Intenta de nuevo más tarde.' }));
  });
}());
