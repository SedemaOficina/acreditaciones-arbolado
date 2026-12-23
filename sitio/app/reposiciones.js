/* reposiciones.js · «Reposiciones por atender» (P140; en su propia página desde el 22/12/2026, decisión de Liber): las actas por
   revisar y las credenciales repuestas por entregar. Cada fila abre «Atender la reposición». Lee los datos ficticios y lo
   registrado en la prueba (APD.cargar); en la etapa 3 los da la API del personal. */
(function () {
  'use strict';
  const { el } = APD;
  const P = APD_PERSONAL;
  const $ = (s) => document.querySelector(s);
  const perfil = P.perfilDePrueba();
  const VERBO = { solicitada: 'Revisar el acta', acta_aceptada: 'Entregar' };

  APD.cargar().then((datos) => {
    P.pintaSesion($('[data-sesion-personal]'), 'reposiciones', perfil);
    const tabla = $('[data-reposiciones-tabla]');
    const cuenta = $('[data-cuenta-reposiciones]');
    // El directivo no atiende reposiciones (P201): si llega por la dirección, se le dice a dónde ir
    if (P.soloConsultaReposicion(perfil)) {
      tabla.hidden = true;
      cuenta.textContent = 'Las atiende el personal del Vivero. Para ver una acreditación, vaya a «Consulta de acreditaciones».';
      return;
    }
    const persona = Object.fromEntries(datos.solicitante.map((p) => [p.id, p]));
    const abiertas = P.reposicionesPorAtender(datos);
    $('[data-filas-reposiciones]').replaceChildren(...abiertas.map(({ r, a }) => {
      const quien = APD.nombreCompleto(persona[a.solicitante_id] || {});
      const verbo = VERBO[r.estado] || 'Ver';
      return el('tr', { 'data-numero': a.numero }, [
        el('td', { texto: quien }),
        el('td', {}, [el('span', { class: 'mono', texto: a.numero })]),
        el('td', { texto: APD.fechaCorta(r.solicitada_en) }),
        el('td', {}, [APD.estadoReposicion(r, true)]),
        el('td', {}, [el('a', { class: 'btn btn-secundario btn-chico', href: P.conPerfil(`atender-reposicion.html?numero=${encodeURIComponent(a.numero)}`, perfil), 'aria-label': `${verbo}: reposición de la credencial de ${quien}`, texto: verbo })])
      ]);
    }));
    tabla.dispatchEvent(new CustomEvent('formkit:tabla'));
    tabla.hidden = !abiertas.length;
    const observadas = abiertas.filter(({ r }) => r.estado === 'con_observaciones').length;
    cuenta.textContent = abiertas.length
      ? `${APD.plural(abiertas.length - observadas, 'espera', 'esperan')} a la Secretaría; ${APD.plural(observadas, 'espera', 'esperan')} el acta corregida.`
      : 'No hay reposiciones por atender.';
  }).catch(() => {
    // Un solo mensaje (auditoría 2026-12-12, B5-01): el personal no debe creer que no hay actas por revisar
    $('[data-reposiciones-tabla]').hidden = true;
    $('[data-cuenta-reposiciones]').textContent = 'No se pudieron cargar las reposiciones. Intente de nuevo más tarde.';
  });
}());
