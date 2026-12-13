/* =========================================================
   pestanas.js · Módulo «pestanas» · nivel OPCIONAL

   Pestañas (patrón ARIA tabs): una lista de botones con role="tab" y un
   panel por pestaña. Teclado: flechas izquierda/derecha mueven y activan,
   Inicio/Fin saltan a los extremos; solo la pestaña activa está en el orden
   de tabulación (tabindex rotatorio). CUÁNDO: vistas alternativas del mismo
   contenido (consulta interna, ayuda). CUÁNDO NO: para dividir un
   formulario en partes que deben llenarse todas —eso son pasos—, porque lo
   que está en una pestaña no activa pasa inadvertido.

   Grupos anidados: un grupo puede ir dentro del panel de otro; cada uno
   atiende solo sus pestañas (las de su propia lista) y sus paneles.

   Contrato HTML:
     <div class="pestanas" data-pestanas>
       <div class="pestanas-lista" role="tablist" aria-label="Vistas">
         <button type="button" class="pestana" role="tab" id="p1" aria-controls="panel1" aria-selected="true">Datos</button>
         <button type="button" class="pestana" role="tab" id="p2" aria-controls="panel2" aria-selected="false" tabindex="-1">Historial</button>
       </div>
       <div class="pestanas-panel" role="tabpanel" id="panel1" aria-labelledby="p1" tabindex="0">…</div>
       <div class="pestanas-panel" role="tabpanel" id="panel2" aria-labelledby="p2" tabindex="0" hidden>…</div>
     </div>
   ========================================================= */
(function () {
  'use strict';
  /* La función que activa cada grupo de pestañas, para elegir una desde la página (FormKit.pestanas.elige). */
  const activas = new WeakMap();
  FormKit.registra('pestanas', {
    selector: '[data-pestanas]',
    fueraDelFormulario: true,
    iniciar(form, ctx) {
      const { $$, anuncia } = ctx;
      for (const cont of $$('[data-pestanas]')) {
        if (cont.dataset.listo !== undefined) continue; /* ya iniciado por otro formulario de la página */
        cont.dataset.listo = '';
        /* Solo las pestañas propias: las de un grupo anidado en uno de sus paneles son de ése. */
        const tabs = $$('[role="tab"]', cont).filter((t) => t.closest('[data-pestanas]') === cont);
        /* Si las pestañas no caben, el borde del lado que tiene más se desvanece: se nota que hay
           más y que la lista se desliza. */
        const lista = tabs.length ? tabs[0].closest('[role="tablist"]') : null;
        const desborde = () => { const max = lista.scrollWidth - lista.clientWidth; lista.toggleAttribute('data-mas-antes', lista.scrollLeft > 1); lista.toggleAttribute('data-mas-despues', lista.scrollLeft < max - 1); };
        if (lista) { lista.addEventListener('scroll', desborde, { passive: true }); window.addEventListener('resize', desborde); setTimeout(desborde, 0); }
        /* anunciar: solo cuando la persona cambia de pestaña; al cargar la página no se dice nada. */
        const activa = (tab, foco = true, anunciar = true) => {
          for (const t of tabs) {
            const es = t === tab;
            t.setAttribute('aria-selected', String(es));
            t.tabIndex = es ? 0 : -1;
            const panel = document.getElementById(t.getAttribute('aria-controls'));
            if (panel) panel.hidden = !es;
          }
          if (foco) tab.focus();
          /* La pestaña elegida se ve completa aunque la lista se deslice (solo de lado: la página no se mueve). */
          if (lista) {
            const dx = tab.getBoundingClientRect().left - lista.getBoundingClientRect().left;
            if (dx < 0) lista.scrollLeft += dx; else if (dx + tab.offsetWidth > lista.clientWidth) lista.scrollLeft += dx + tab.offsetWidth - lista.clientWidth;
          }
          if (anunciar) anuncia(FormKit.utilidades.plantilla(FormKit.config.mensajes.pestanaAnuncio, { nombre: tab.textContent.trim() }));
        };
        cont.addEventListener('click', (e) => { const t = e.target.closest('[role="tab"]'); if (t && tabs.includes(t)) activa(t, false); });
        cont.addEventListener('keydown', (e) => {
          const t = e.target.closest('[role="tab"]');
          if (!t || !tabs.includes(t)) return;
          const i = tabs.indexOf(t);
          const mapa = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 };
          if (!(e.key in mapa)) return;
          e.preventDefault();
          activa(tabs[(mapa[e.key] + tabs.length) % tabs.length]);
        });
        const inicial = tabs.find((t) => t.getAttribute('aria-selected') === 'true') || tabs[0];
        if (inicial) activa(inicial, false, false);
        activas.set(cont, activa);
      }
    }
  });
  /* FormKit.pestanas.elige(pestaña, { foco, anuncia }): la página abre una pestaña (por ejemplo, la que la
     persona dejó abierta antes de recargar), sin foco ni anuncio salvo que lo pida. */
  FormKit.pestanas = { elige(tab, { foco = false, anuncia = false } = {}) { const c = tab && tab.closest('[data-pestanas]'); const fn = c && activas.get(c); if (fn) fn(tab, foco, anuncia); } };
}());
