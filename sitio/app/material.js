/* material.js · «Material de estudio» (con cuenta; decisión de Liber del 27/12/2026, sustituye la página pública del
   18/10/2026). Los documentos de la Secretaría para preparar el examen, publicados por el personal
   (apd.material_publicado): por cada uno, su edición, su archivo y los apartados que conviene estudiar, con enlace a su
   página del PDF. El examen es a libro cerrado.
   Sólo lo abre quien entró a su cuenta y tiene un trámite en espera de curso o con grupo (APD.examenesPorPreparar), y sólo
   el de la acreditación de ese trámite; con las dos en curso, ?curso=poda|dictaminador elige cuál. En la prueba los PDF son
   archivos sueltos del sitio; en el SIA los entrega la API, que vuelve a comprobar la sesión y el trámite. Un dictaminador ve todos los apartados; quien prepara poda y derribo, los que no son sólo de dictaminación.
   El temario por tema lo confirma la Secretaría (P136). */
(function () {
  'use strict';
  const { el } = APD;
  const $ = (s, r) => (r || document).querySelector(s);
  const params = new URLSearchParams(location.search);
  const TIPOS = { poda: 'Poda y derribo', dictaminador: 'Dictaminador técnico' };

  APD.cargar().then((datos) => {
    const persona = APD.requiereSesion(datos);
    if (!persona) return;
    APD.pintaCorte(datos);
    APD.pintaSesion($('[data-sesion]'), persona);
    // Si en otra pestaña se salió o se entró con otra cuenta, la página se vuelve a abrir con quien esté (o pide entrar)
    APD.alCambiar(() => { if (APD.sesionCambio()) location.reload(); });
    $('[data-cargando]').hidden = true;
    const tipos = APD.examenesPorPreparar(datos, persona);
    $('[data-sin-material]').hidden = tipos.length > 0;
    if (!tipos.length) return;
    $('[data-con-material]').hidden = false;
    const pedido = params.get('curso');
    const elegido = tipos.includes(pedido) ? pedido : tipos[0];
    $(`input[name="curso"][value="${elegido}"]`).checked = true;
    // Con un solo trámite, el material es el de su acreditación: no se pregunta cuál (coherencia de contexto, 13/12/2026)
    const filtro = $('.material-curso');
    filtro.hidden = tipos.length < 2;
    if (tipos.length < 2) {
      filtro.after(el('p', { class: 'material-de-tramite' }, [
        document.createTextNode('Material para la acreditación de '), el('strong', { texto: TIPOS[elegido].toLocaleLowerCase('es-MX') }), document.createTextNode(', la de tu trámite.')]));
    }
    const docs = APD.materialPublicado(datos);
    $('[data-material-vacio]').hidden = docs.length > 0;
    const curso = () => $('input[name="curso"]:checked').value;
    const nuevaPestana = el('span', { class: 'solo-lector', texto: ' (se abre en otra pestaña)' });

    function pinta() {
      const c = curso();
      let apartados = 0;
      $('[data-material]').replaceChildren(...docs
        .filter((m) => !m.tipo_acreditacion || m.tipo_acreditacion === c || c === 'dictaminador')
        .map((m) => {
          // Un apartado en una página que el archivo no tiene no se ofrece (auditoría «intentar romperlo», F4 M4)
          const temas = (m.temas || []).filter((t) => (!t.tipo_acreditacion || t.tipo_acreditacion === c || c === 'dictaminador') && (!(Number(m.paginas) > 0) || Number(t.pagina) <= Number(m.paginas)));
          apartados += temas.length;
          const grande = m.tamano_bytes > 5 * 1048576;
          const id = `doc-${m.clave}`;
          return el('article', { class: 'material-doc', 'aria-labelledby': id }, [
            el('h3', { class: 'material-titulo', id, texto: m.titulo }),
            // Fechas dd/mm/aaaa con el cero (D23: el dato de los ficticios trae «1/04/2016»; queda pedido corregirlo en la base)
            el('p', { class: 'material-edicion', texto: String(m.edicion || '').replace(/(^|[^\d/])(\d)\/(\d{2})\/(\d{4})/g, '$10$2/$3/$4') }),
            el('p', { texto: m.descripcion }),
            el('div', { class: 'material-archivo' }, [
              // Cada enlace dice de qué documento es (auditoría 2026-10-20, B4-07: eran 3 «Abrir el documento» y 3 «Descargar»)
              el('a', { class: 'btn btn-secundario', href: m.url, target: '_blank', rel: 'noopener' }, [
                document.createTextNode('Abrir el documento'), el('span', { class: 'solo-lector', texto: ` ${m.titulo}` }), nuevaPestana.cloneNode(true)]),
              el('a', { class: 'btn-enlace', href: m.url, download: m.nombre_archivo }, [document.createTextNode('Descargar'), el('span', { class: 'solo-lector', texto: ` ${m.titulo}` })]),
              el('span', { class: 'material-peso', texto: `PDF · ${m.paginas} páginas · ${APD.tamano(m.tamano_bytes)}${grande ? ' · conviene descargarlo con wifi' : ''}` })
            ]),
            temas.length ? el('details', { class: 'material-temas' }, [
              el('summary', { texto: `Qué estudiar: ${temas.length === 1 ? '1 apartado' : `${temas.length} apartados`}` }),
              el('ol', { class: 'material-temas-lista' }, temas.map((t) => el('li', {}, [
                el('a', { href: `${m.url}#page=${t.pagina}`, target: '_blank', rel: 'noopener' }, [
                  el('span', { texto: t.titulo }),
                  el('span', { class: 'material-pagina', texto: `pág. ${t.pagina}` }),
                  nuevaPestana.cloneNode(true)]),
                t.tipo_acreditacion === 'dictaminador' && c === 'dictaminador' ? el('span', { class: 'material-solo', texto: 'Dictaminación' }) : null
              ])))
            ]) : null
          ]);
        }));
      const n = $('[data-material]').children.length;
      $('[data-resumen]').textContent = n
        ? `${TIPOS[c]}: ${n === 1 ? '1 documento' : `${n} documentos`} y ${apartados === 1 ? '1 apartado' : `${apartados} apartados`} para estudiar.`
        : '';
    }
    for (const r of document.querySelectorAll('input[name="curso"]')) r.addEventListener('change', pinta);
    pinta();
  }).catch(() => {
    $('[data-cargando]').hidden = false;
    $('[data-cargando]').textContent = 'No se pudo cargar el material de estudio. Intenta de nuevo más tarde.';
  });
}());
