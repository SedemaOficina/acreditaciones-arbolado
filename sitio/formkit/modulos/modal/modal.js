/* =========================================================
   modal.js · Módulo «modal» · nivel RECOMENDADO

   Diálogos con <dialog> nativo: el navegador atrapa el foco, cierra con
   Escape y devuelve el foco a quien lo abrió. Dos usos:
     1. Contenido que hay que leer (aviso de privacidad): botones con
        data-abre-dialogo="id" y data-cierra-dialogo dentro del <dialog>.
     2. Confirmación de una acción con efecto:
        FormKit.confirma(ancla, {titulo, texto, consecuencias, irreversible, si, no, peligro, palabra}) → Promise<boolean>
        Crea un <dialog role="alertdialog"> en el momento y lo retira al cerrar.
        · titulo pregunta por la acción con su objeto («¿Rechazar la solicitud EJ-123?»);
        · consecuencias: lista de lo que pasará («La persona recibe el motivo por correo»);
        · irreversible: true agrega «No se puede deshacer.» con su icono;
        · si repite el verbo de la acción («Rechazar solicitud»), nunca «Aceptar»;
        · no es la salida segura («Volver sin cambios») y recibe el foco;
        · peligro: true para lo destructivo (rechazar, cancelar, eliminar).
        · palabra: 'CANCELAR' pide escribirla para activar el botón (P240). Sólo en lo que no se
          deshace y pesa: pedirla siempre enseña a escribirla sin leer.
        Guardar una nota no pide confirmación; cerrar un trámite sí, con sus consecuencias.
     3. Un diálogo que abre la página: FormKit.abreDialogo(dialogo, { foco }), no showModal():
        showModal() da el foco a la ✕ y un Enter de más lo cierra (P249). dialogo es el elemento o
        su id; foco, un elemento o un selector dentro de él. Sin foco, o si no se ve, va al título.
   Confirmación escrita en un formulario propio (con motivo u otros datos): un campo con
   data-formato="palabra" data-palabra="CANCELAR". El módulo deja el botón de enviar en
   aria-disabled hasta que coincide; el núcleo la comprueba al enviar, y el servidor, al recibir.
   CUÁNDO NO: para errores de campo (van en el campo), para avisos que no
   exigen decisión (van en línea) ni para confirmar acciones recuperables.
   El diálogo va al centro de la pantalla, también en teléfono (modal.css).
   Todo diálogo lleva una ✕ arriba a la derecha («Cerrar»), además de su
   salida segura abajo, que queda fija en los diálogos largos (P231, SIGO):
   el módulo la agrega si el HTML no la trae (.dialogo-x). En una
   confirmación, la ✕ equivale a la salida segura.
   ========================================================= */
(function () {
  'use strict';
  const SEPARA_PIE = 8; /* px entre lo enfocado y el pie: cabe el anillo de foco */
  const seVe = (e) => !!e && e.getClientRects().length > 0;
  function abre(d, foco) {
    if (!d.open) { if (d.showModal) d.showModal(); else d.setAttribute('open', ''); }
    const pedido = typeof foco === 'string' ? d.querySelector(foco) : foco;
    if (seVe(pedido) && d.contains(pedido)) { pedido.focus(); if (document.activeElement === pedido) return; }
    /* El foco va al título, no a la ✕: con el foco en la ✕, un Enter de más cerraba la ventana (GEO-60).
       Sin .dialogo-titulo, al primer encabezado que se vea; sin ninguno, al diálogo mismo. */
    if (!document.activeElement || !document.activeElement.matches('.dialogo-x')) return;
    const t = [d.querySelector('.dialogo-titulo'), ...d.querySelectorAll('h1,h2,h3,h4,h5,h6')].find(seVe) || d;
    if (!t.hasAttribute('tabindex')) t.tabIndex = -1;
    t.focus();
  }
  /* Los botones fijos del pie no tapan lo enfocado (P248, WCAG 2.4.11). El alto del pie depende de
     cuántos botones lleva y de cuántos renglones ocupan: se mide, no se supone. Si el control es más
     alto que el espacio libre, se ve desde su inicio. Si el foco viene de un puntero (ratón, dedo o lápiz) no
     se mueve nada: el control se correría antes del clic y el toque se perdería. */
  let conPuntero = false;
  function libraPie(e) {
    const d = e.target.closest('dialog.dialogo');
    const pie = d && d.querySelector('.dialogo-acciones,.dialogo-cierre');
    if (!pie || pie.contains(e.target) || e.target === d) return;
    /* Lo que el navegador deja libre al seguir el renglón que se escribe. */
    d.style.scrollPaddingBottom = `${pie.offsetHeight + SEPARA_PIE}px`;
    if (conPuntero) return;
    const c = (e.target.closest('label') || e.target).getBoundingClientRect();
    const tapa = c.bottom + SEPARA_PIE - pie.getBoundingClientRect().top;
    const arriba = c.top - d.getBoundingClientRect().top - SEPARA_PIE;
    if (arriba < 0) d.scrollTop += arriba;
    else if (tapa > 0) d.scrollTop += Math.min(tapa, arriba);
  }
  function cierra(d) { if (d.close) d.close(); else d.removeAttribute('open'); }
  /* La ✕ va primero en el orden del teclado, arriba; al abrir, el foco va al
     título (abre), no a la ✕ ni al pie de un diálogo largo. */
  function equis(d, datos) {
    if (d.querySelector(':scope > .dialogo-x')) return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn-icono dialogo-x';
    b.setAttribute('aria-label', FormKit.config.mensajes.dialogoCerrar);
    b.title = FormKit.config.mensajes.dialogoCerrar;
    Object.assign(b.dataset, datos);
    b.appendChild(FormKit.icono('cerrar'));
    d.prepend(b);
  }

  /* Los escuchas del documento se registran una sola vez aunque la página
     tenga varios formularios (cada uno inicia sus módulos). */
  function escucha() {
    if (document.documentElement.dataset.modalListo !== undefined) return;
    document.documentElement.dataset.modalListo = '';
    document.addEventListener('click', (e) => {
      const ab = e.target.closest('[data-abre-dialogo]');
      if (ab) { const d = document.getElementById(ab.dataset.abreDialogo); if (d) abre(d); return; }
      const ce = e.target.closest('[data-cierra-dialogo]');
      if (ce) { const d = ce.closest('dialog'); if (d) cierra(d); }
    });
    document.addEventListener('focusin', libraPie);
    /* Con el dedo, el foco llega después de pointerup: la marca dura hasta el clic. */
    document.addEventListener('pointerdown', () => { conPuntero = true; }, true);
    for (const fin of ['click', 'pointercancel', 'keydown']) document.addEventListener(fin, () => { conPuntero = false; }, true);
    /* Clic en el velo (fuera de la caja) cierra los diálogos que no son de confirmación. */
    document.addEventListener('click', (e) => {
      if (!(e.target instanceof HTMLDialogElement) || e.target.getAttribute('role') === 'alertdialog') return;
      const r = e.target.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) cierra(e.target);
    });
  }

  /* Confirmación escrita (P240): mientras la palabra no coincide, los botones de enviar del
     formulario quedan en aria-disabled; pulsarlos dice qué falta, junto al campo. */
  function esperaPalabra(form, ctx) {
    const pendiente = () => ctx.nombres().find((n) => {
      const el = ctx.envoltura(n);
      return el.dataset.formato === 'palabra' && ctx.activo(n) && (!ctx.valorDe(n) || ctx.validaCampo(n));
    });
    const campos = ctx.nombres().filter((n) => ctx.envoltura(n).dataset.formato === 'palabra');
    if (!campos.length) return;
    for (const n of campos) {
      const el = ctx.envoltura(n);
      /* La palabra se escribe en cada ocasión: nunca vuelve del borrador. Siempre es obligatoria, y vacía dice qué escribir. */
      el.setAttribute('data-sin-borrador', '');
      el.setAttribute('data-requerido', '');
      if (!el.dataset.mensaje) el.dataset.mensaje = FormKit.config.plantilla(ctx.M.fmtPalabra, { palabra: el.dataset.palabra });
    }
    const botones = () => ctx.$$('[data-accion="enviar"],button[type="submit"]', form);
    let enviando = false;
    const marca = () => {
      if (enviando) return;
      const falta = !!pendiente();
      for (const b of botones()) { if (falta) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled'); }
    };
    form.addEventListener('input', marca);
    form.addEventListener('change', marca);
    form.addEventListener('reset', () => setTimeout(marca, 0));
    /* Al terminar el envío, el núcleo quita aria-disabled de los botones: se vuelve a decidir después. */
    form.addEventListener('formkit:enviando', (e) => { enviando = e.detail.enviando; if (!enviando) queueMicrotask(marca); });
    form.addEventListener('click', (e) => {
      const b = e.target.closest('[data-accion="enviar"],button[type="submit"]');
      const n = b && !enviando && b.getAttribute('aria-disabled') === 'true' ? pendiente() : '';
      /* Si la página escribió la palabra por código, sin evento, el botón se pone al día aquí. */
      if (!n) { marca(); return; }
      e.preventDefault();
      ctx.validaYPinta(n);
      ctx.enfocaCampo(n);
    }, true);
    marca();
  }

  FormKit.registra('modal', {
    selector: '[data-abre-dialogo],dialog,[data-formato="palabra"]',
    fueraDelFormulario: true,
    iniciar(form, ctx) {
      for (const d of document.querySelectorAll('dialog.dialogo')) equis(d, { cierraDialogo: '' });
      escucha();
      esperaPalabra(form, ctx);
    }
  });

  FormKit.abreDialogo = function (dialogo, { foco } = {}) {
    const d = typeof dialogo === 'string' ? document.getElementById(dialogo) : dialogo;
    if (!d) return null;
    if (d.matches('.dialogo')) equis(d, { cierraDialogo: '' });
    escucha();
    abre(d, foco);
    return d;
  };

  FormKit.confirma = function (ancla, cfg = {}) {
    const M = FormKit.config.mensajes;
    const { idUnico } = FormKit.utilidades;
    return new Promise((resolve) => {
      const d = document.createElement('dialog');
      d.className = 'dialogo dialogo-confirma';
      d.setAttribute('role', 'alertdialog');
      const idT = idUnico('conf-t'), idD = idUnico('conf-d');
      d.setAttribute('aria-labelledby', idT);
      const h = document.createElement('h2'); h.className = 'titulo-bloque dialogo-titulo'; h.id = idT; h.textContent = cfg.titulo || M.confirmaTitulo;
      /* Texto, consecuencias e «irreversible» forman la descripción que oye el lector. */
      const desc = document.createElement('div'); desc.id = idD; desc.className = 'dialogo-desc';
      if (cfg.texto) { const p = document.createElement('p'); p.className = 'texto-gris'; p.textContent = cfg.texto; desc.appendChild(p); }
      const consecuencias = (cfg.consecuencias || []).filter(Boolean);
      if (consecuencias.length) {
        const t = document.createElement('p'); t.className = 'dialogo-consecuencias-titulo'; t.textContent = M.confirmaConsecuencias;
        const ul = document.createElement('ul'); ul.className = 'dialogo-consecuencias';
        for (const c of consecuencias) { const li = document.createElement('li'); li.textContent = c; ul.appendChild(li); }
        desc.append(t, ul);
      }
      if (cfg.irreversible) {
        const p = document.createElement('p'); p.className = 'dialogo-irreversible';
        p.append(FormKit.icono('alerta'), document.createTextNode(M.confirmaIrreversible));
        desc.appendChild(p);
      }
      if (desc.childNodes.length) d.setAttribute('aria-describedby', idD);
      const acc = document.createElement('div'); acc.className = 'acciones dialogo-acciones';
      const no = document.createElement('button'); no.type = 'button'; no.className = 'btn btn-secundario'; no.textContent = cfg.no || M.confirmaNo; no.dataset.r = 'no';
      const si = document.createElement('button'); si.type = 'button'; si.className = cfg.peligro ? 'btn btn-peligro' : 'btn btn-primario'; si.textContent = cfg.si || M.confirmaSi; si.dataset.r = 'si';
      /* Para quien programa (FRM-36): sin «si», o con una palabra que no dice qué pasa, la consola lo avisa. */
      if (!cfg.si || /^(aceptar|confirmar|s[ií]|ok|de acuerdo|continuar|listo)$/i.test(String(cfg.si).trim())) console.warn(`FormKit.confirma: «si» debe repetir el verbo de la acción («Rechazar solicitud»), no «${String(cfg.si || M.confirmaSi).trim()}».`);
      acc.append(no, si);
      d.append(h, desc);
      /* Confirmación escrita: la misma comprobación que el formato «palabra» de un formulario. */
      let falta = () => '', pide = () => {};
      if (cfg.palabra) {
        const F = FormKit.config.formatos.palabra;
        const palabra = F.normaliza(cfg.palabra); /* en mayúsculas, igual en la etiqueta y en el error */
        const campo = document.createElement('div'); campo.className = 'campo dialogo-palabra';
        const etq = document.createElement('label'); etq.className = 'etiqueta'; etq.textContent = FormKit.config.plantilla(M.palabraEtiqueta, { palabra });
        const ay = document.createElement('p'); ay.className = 'ayuda'; ay.id = idUnico('conf-ay'); ay.textContent = M.palabraAyuda;
        const c = document.createElement('input'); c.className = 'control'; c.type = 'text'; c.id = idUnico('conf-p');
        c.autocomplete = 'off'; c.spellcheck = false; c.setAttribute('autocapitalize', 'characters'); c.setAttribute('aria-required', 'true');
        const err = document.createElement('p'); err.className = 'err'; err.id = idUnico('conf-err');
        err.append(FormKit.icono('error', 'icono icono-sm err-icono'), document.createElement('span'));
        etq.htmlFor = c.id;
        c.setAttribute('aria-describedby', `${ay.id} ${err.id}`);
        campo.append(etq, ay, c, err);
        d.append(campo);
        falta = () => F.valida(F.normaliza(c.value), { palabra }, FormKit.config);
        const pinta = (msg) => {
          err.lastElementChild.textContent = msg ? `${M.prefijoError} ${msg}` : '';
          if (msg) { err.dataset.nivel = 'error'; c.setAttribute('aria-invalid', 'true'); } else { delete err.dataset.nivel; c.removeAttribute('aria-invalid'); }
        };
        pide = () => { pinta(falta()); c.focus(); };
        c.addEventListener('input', () => { si.setAttribute('aria-disabled', String(!!falta())); if (!falta()) pinta(''); });
        si.setAttribute('aria-disabled', 'true');
      }
      d.append(acc);
      equis(d, { r: 'no' });
      document.body.appendChild(d);
      const termina = (ok) => { cierra(d); d.remove(); if (ancla && ancla.focus) ancla.focus(); resolve(ok); };
      d.addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (!b) return; if (b.dataset.r === 'si' && falta()) pide(); else termina(b.dataset.r === 'si'); });
      d.addEventListener('cancel', (e) => { e.preventDefault(); termina(false); });
      abre(d);
      /* El foco inicial va a la opción segura («Volver sin cambios»), no a la que actúa. */
      no.focus();
      FormKit.anuncia(`${h.textContent} ${desc.textContent}`, true);
    });
  };
}());
