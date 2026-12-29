/* =========================================================
   cambios.js · Módulo «cambios» · nivel RECOMENDADO

   Cambios sin guardar (FRM-89). Al abrir un formulario de captura se toma
   su huella; si al cerrar cambió, aparece una barra con «Seguir editando» y
   «Cerrar sin guardar». Nunca se pierde lo capturado en silencio.

   Contrato HTML: data-cambios en el <dialog> que contiene el formulario
   (o en un <form> que ocupa la página).
     <dialog class="dialogo" id="d-registro" data-cambios aria-labelledby="t-registro">
       <h2 class="titulo-bloque dialogo-titulo" id="t-registro">Registro</h2>
       <form …>…</form>
       <button type="button" class="btn btn-secundario" data-cierra-dialogo>Cerrar</button>
     </dialog>
   · En un <dialog>: la huella se toma cada vez que se abre; Escape, el botón
     data-cierra-dialogo y el clic fuera de la caja muestran la barra si hay
     cambios, en lugar de cerrar.
   · En un <form> de página: la huella se toma al cargar y, si hay cambios,
     el navegador pregunta antes de salir de la página.
   La barra va dentro del diálogo (un modal tapa lo de fuera), con el foco
   en «Seguir editando», la salida segura.
   Desde código: FormKit.cambios.huella(contenedor) después de llenar el
   formulario o de guardar con éxito; FormKit.cambios.hay(contenedor).
   Un envío recibido de FormKit dentro del contenedor vuelve a tomar la huella.
   Cuenta los controles con nombre (sin los ocultos) y la lista de archivos
   del módulo «archivos».
   ========================================================= */
(function () {
  'use strict';
  const { $, $$ } = FormKit.utilidades;
  const huellas = new WeakMap();

  function valores(c) {
    const partes = [];
    for (const x of $$('input,select,textarea', c)) {
      if (!x.name || x.type === 'hidden' || x.type === 'button' || x.type === 'submit' || x.closest('[data-trampa]')) continue;
      let v;
      if (x.type === 'checkbox' || x.type === 'radio') v = x.checked;
      else if (x.type === 'file') v = [...(x.files || [])].map((f) => f.name);
      else if (x.tagName === 'SELECT' && x.multiple) v = [...x.selectedOptions].map((o) => o.value);
      else v = x.value;
      partes.push([x.name, v]);
    }
    if (FormKit.archivos && FormKit.archivos.de) for (const el of $$('[data-archivos]', c)) {
      const campo = el.closest('[data-campo]');
      if (campo) partes.push([`arch:${campo.dataset.campo}`, (FormKit.archivos.de(campo) || []).map((a) => `${a.nombre}:${a.size}`)]);
    }
    return JSON.stringify(partes);
  }
  const huella = (c) => { huellas.set(c, valores(c)); quitaBarra(c); };
  const hay = (c) => huellas.has(c) && huellas.get(c) !== valores(c);

  function quitaBarra(c) { const b = $('.cambios-barra', c); if (b) b.remove(); }
  function cierraDialogo(d) { quitaBarra(d); if (d.close) d.close(); else d.removeAttribute('open'); }

  function muestraBarra(c) {
    const M = FormKit.config.mensajes;
    let b = $('.cambios-barra', c);
    if (!b) {
      b = document.createElement('div');
      b.className = 'cambios-barra';
      b.setAttribute('role', 'alert');
      const p = document.createElement('p'); p.className = 'cambios-texto';
      p.append(FormKit.icono('alerta'), document.createTextNode(M.cambiosTexto));
      const acc = document.createElement('div'); acc.className = 'cambios-acciones';
      const seguir = document.createElement('button'); seguir.type = 'button'; seguir.className = 'btn btn-secundario'; seguir.dataset.cambiosSeguir = ''; seguir.textContent = M.cambiosSeguir;
      const cerrar = document.createElement('button'); cerrar.type = 'button'; cerrar.className = 'btn btn-peligro-contorno'; cerrar.dataset.cambiosCerrar = ''; cerrar.textContent = M.cambiosCerrar;
      acc.append(seguir, cerrar);
      b.append(p, acc);
      seguir.addEventListener('click', () => { quitaBarra(c); const primero = $('input:not([type="hidden"]),select,textarea', c); if (primero) primero.focus(); });
      cerrar.addEventListener('click', () => {
        c.dispatchEvent(new CustomEvent('formkit:cambios-descartados', { bubbles: true }));
        if (c.tagName === 'DIALOG') cierraDialogo(c); else { quitaBarra(c); huellas.set(c, valores(c)); }
      });
      c.prepend(b);
    }
    FormKit.enfoca($('[data-cambios-seguir]', b));
  }

  /* El diálogo que se abre toma su huella; el que se intenta cerrar con cambios, muestra la barra. */
  function preparaDialogo(d) {
    new MutationObserver(() => { if (d.open) huella(d); else quitaBarra(d); }).observe(d, { attributes: true, attributeFilter: ['open'] });
    if (d.open) huella(d);
    d.addEventListener('cancel', (e) => { if (hay(d)) { e.preventDefault(); muestraBarra(d); } });
  }

  function iniciar() {
    for (const c of $$('[data-cambios]')) {
      if (c.dataset.cambiosListo !== undefined) continue;
      c.dataset.cambiosListo = '';
      if (c.tagName === 'DIALOG') preparaDialogo(c); else huella(c);
      /* Un envío recibido dentro del contenedor es un guardado: la huella nueva es lo guardado. */
      c.addEventListener('formkit:enviado', () => huella(c), true);
    }
    if (document.documentElement.dataset.cambiosEscucha !== undefined) return;
    document.documentElement.dataset.cambiosEscucha = '';
    /* Fase de captura: se adelanta al cierre del módulo «modal» (botón y clic en el velo). */
    document.addEventListener('click', (e) => {
      const ce = e.target.closest && e.target.closest('[data-cierra-dialogo]');
      let d = ce ? ce.closest('dialog[data-cambios]') : null;
      if (!d && e.target instanceof HTMLDialogElement && e.target.matches('[data-cambios]')) {
        const r = e.target.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d = e.target;
      }
      if (d && hay(d)) { e.preventDefault(); e.stopImmediatePropagation(); muestraBarra(d); }
    }, true);
    window.addEventListener('beforeunload', (e) => {
      if ($$('form[data-cambios]').some((f) => hay(f))) { e.preventDefault(); e.returnValue = ''; }
    });
  }

  FormKit.cambios = { huella, hay, cierra: cierraDialogo, inicia: iniciar };
  FormKit.registra('cambios', { selector: '[data-cambios]', fueraDelFormulario: true, iniciar });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
}());
