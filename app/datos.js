/* datos.js · «Mi perfil» (decisiones 2026-10-15 y 2026-10-17; se carga después del núcleo y los módulos)

   Primero se ve lo que la persona tiene registrado, escrito: fotografía, nombre, datos de identidad (sólo lectura: los
   corrige la Secretaría) y contacto. La adscripción ya no está aquí: se responde en cada solicitud (decisión
   2026-12-11). Cada parte que es suya de mantener tiene «Editar», que abre sus preguntas en su propio formulario del
   estándar (form-contacto, form-foto: data-formkit="manual").
   Sólo se edita una parte a la vez; «Cancelar» la cierra sin guardar. Al guardar, la vista se actualiza y lo dice.
   La fotografía se cambia sólo mientras la Secretaría no la haya confirmado. En la versión de prueba se muestra la que
   se cargó al crear la cuenta o al cambiarla aquí (guardada sólo en este navegador, app/archivos-prueba.js); de las
   personas ficticias no hay imagen y se ven sus iniciales. (El regreso a la solicitud con «?volver=», de la auditoría
   2026-10-18, B6, se quitó con la adscripción: la solicitud ya no manda a «Mi perfil».) */
(function () {
  'use strict';
  const { el } = APD;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const avisa = (c) => APD.avisa(c);
  const SECCIONES = ['foto', 'contacto'];
  const formDe = (k) => document.getElementById(`form-${k}`);

  function nacimientoDe(curp) {
    const aa = Number(curp.slice(4, 6));
    const siglo = /\d/.test(curp[16]) ? 1900 : 2000;
    return `${siglo + aa}-${curp.slice(6, 8)}-${curp.slice(8, 10)}`;
  }

  /* ----- Llenar el formulario de contacto con lo vigente ----- */
  function llenaContacto(p) {
    const f = formDe('contacto');
    for (const [id, v] of [['correo', p.correo], ['correo2', p.correo], ['telefono', p.telefono]]) {
      const c = $(`#${id}`, f); c.value = v == null ? '' : String(v); avisa(c);
    }
  }
  /* ----- Vista: lo registrado, escrito ----- */
  let urlFoto = '';
  function pintaFoto(datos, p) {
    const f = datos.fotografia.find((x) => x.solicitante_id === p.id && x.vigente);
    const confirmada = f && f.estado === 'confirmada' && !p.foto_nueva;
    // El día en la hora de la Ciudad de México, no en UTC (auditoría 2026-10-18, C 5.2); por confirmar es «en marcha»:
    // se confirma en la cita, no le toca hacer nada antes (D6)
    $('[data-foto-estado]').replaceChildren(confirmada
      ? APD.estado(`Fotografía confirmada el ${APD.fechaCorta(f.confirmada_en)}`, 'ok')
      : APD.estado('Fotografía por confirmar en tu cita de cotejo documental', 'marcha'));
    // Ya confirmada, sólo se cambia mientras renueva, hasta su cita de cotejo documental, donde se vuelve a confirmar
    // (P100, Liber, 21/12/2026; la base: foto_confirmada salvo renovación abierta antes del cotejo)
    const renovando = APD.renovacionAntesDeCotejo(datos, p);
    $('[data-foto-cambio]').hidden = Boolean(confirmada) && !renovando;
    $('[data-foto-renovacion]').hidden = !(confirmada && renovando);
    const caja = $('[data-perfil-foto]');
    $('[data-perfil-iniciales]').textContent = `${(p.nombre || '').charAt(0)}${(p.primer_apellido || '').charAt(0)}`;
    const imagen = typeof APD_ARCHIVOS_PRUEBA === 'undefined' ? Promise.resolve(null) : APD_ARCHIVOS_PRUEBA.foto(p.curp);
    imagen.then((r) => {
      const previa = $('img', caja);
      if (previa) previa.remove();
      if (urlFoto) URL.revokeObjectURL(urlFoto);
      urlFoto = '';
      caja.dataset.conImagen = r && r.blob ? 'si' : 'no';
      if (!r || !r.blob) return;
      urlFoto = URL.createObjectURL(r.blob);
      caja.append(el('img', { class: 'perfil-imagen', src: urlFoto, alt: `Tu fotografía: ${APD.nombreCompleto(p)}` }));
    });
  }
  const SEXO = { H: 'Hombre', M: 'Mujer', X: 'No binario' };
  function pinta(datos, p) {
    APD.pintaSesion($('[data-sesion]'), p);
    $('[data-perfil-nombre]').textContent = APD.nombreCompleto(p);
    const curp = p.curp || '';
    $('[data-identidad]').replaceChildren(APD.datosLista([
      ['CURP', curp],
      ['Fecha de nacimiento', curp ? APD.fechaCorta(nacimientoDe(curp)) : ''],
      // El sexo se ve como un dato más, tomado de la CURP (decisión 2026-10-18; ya no en el recuadro de dato interno).
      // Sin el número de expediente: es de la carpeta física y se ve en «Mis trámites» (decisión 2026-10-18)
      ['Sexo', SEXO[p.sexo || curp[10]] || '']
    ]));
    $('[data-vista="contacto"]').replaceChildren(APD.datosLista([
      ['Correo electrónico', p.correo || 'Sin registrar'],
      ['Teléfono', p.telefono || 'Sin registrar']
    ]));
    pintaFoto(datos, p);
  }

  /* ----- Editar: una parte a la vez ----- */
  function abre(k, datos) {
    for (const otra of SECCIONES) if (otra !== k) cierra(otra);
    const p = APD.personaDeSesion(datos);
    if (k === 'contacto') llenaContacto(p);
    const f = formDe(k);
    f.hidden = false;
    const vista = $(`[data-vista="${k}"]`);
    if (vista) vista.hidden = true;
    for (const b of $$(`[data-editar="${k}"]`)) b.hidden = true;
    $(`[data-guardado="${k}"]`).hidden = true;
    const primero = $('input:not([type="hidden"]):not([hidden]), select, button.zona-carga', f);
    if (primero) primero.focus();
  }
  function cierra(k, enfoca) {
    const f = formDe(k);
    if (!f || f.hidden) return;
    f.hidden = true;
    const vista = $(`[data-vista="${k}"]`);
    if (vista) vista.hidden = false;
    for (const b of $$(`[data-editar="${k}"]`)) b.hidden = false;
    if (k === 'foto') { const quita = $('.lista-arch .arch-quitar', f); if (quita) quita.click(); }
    const est = $('[data-estado-envio]', f);
    if (est) est.hidden = true;
    if (enfoca) { const b = $(`[data-editar="${k}"]`); if (b) b.focus(); }
  }
  /* «Hecho»: aviso verde con palomita y título, junto a la sección que se guardó (propuesta «Avisos y confirmaciones»,
     2026-10-17; antes salía sin icono) */
  function guardado(k, [titulo, texto]) {
    const caja = $(`[data-guardado="${k}"]`);
    // La caja ya es el aviso (div.aviso-ok con role=status): FormKit.aviso lo pinta ahí, con su icono, y lo muestra
    FormKit.aviso(caja, { tono: 'ok', titulo, texto: [texto] });
    caja.hidden = false;
  }

  APD.cargar().then((datos) => {
    const p = APD.requiereSesion(datos);
    if (!p) return;
    // Lo último guardado: «Editar» propone esto, no lo de la primera carga (auditoría «intentar romperlo», F1 6: el correo
    // regresaba en silencio al anterior)
    let actuales = datos;
    pinta(datos, p);
    const TEXTOS = {
      contacto: ['Se guardó tu contacto', ''],
      foto: ['Se guardó tu nueva fotografía', 'Se confirma en tu cita de cotejo documental.']
    };
    for (const k of SECCIONES) {
      const f = formDe(k);
      FormKit.iniciar(f, {
        enviar: (payload, ctx) => APD_PERFIL.guarda(k, payload, ctx),
        alEnviar() {
          APD.cargar().then((d) => {
            // Se cierra con los datos ya leídos: «Editar» vuelve a aparecer con lo recién guardado
            actuales = d;
            cierra(k);
            pinta(d, APD.personaDeSesion(d));
            guardado(k, TEXTOS[k]);
            const h = k === 'foto' ? $('#t-perfil') : $(`#t-${k}`);
            h.tabIndex = -1; h.focus();
          });
        },
        alFallar(error) {
          // La sesión cambió en otra pestaña: su mensaje con el enlace para volver a entrar (bloque 2)
          if (APD.muestraRechazo(error, f)) return;
          const aviso = $('[data-estado-envio] .aviso-texto', f);
          if (error && error.mensaje && aviso) aviso.textContent = error.mensaje;
        }
      });
      for (const b of $$(`[data-editar="${k}"]`)) b.addEventListener('click', () => abre(k, actuales));
      $('[data-cancelar]', f).addEventListener('click', () => cierra(k, true));
    }
  }).catch(() => {
    $('[data-perfil-nombre]').textContent = 'No se pudieron cargar tus datos. Intenta de nuevo más tarde.';
  });
}());
