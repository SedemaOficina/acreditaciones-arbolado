/* pago.js · Los datos para pagar, para llevarlos a la ventanilla del banco (Liber, 22/12/2026: «un botón como de imprimir
   o guardar en imagen los datos bancarios»). Lo usan «Mis trámites» (los dos botones) y documento.html?doc=pago (la hoja).

   La imagen se dibuja en el navegador, sin enviar nada: lleva los mismos datos que la pantalla y ningún dato personal
   (ni nombre ni CURP; el banco no los pide para recibir el depósito). */
(function (global) {
  'use strict';
  const { el } = APD;

  /* La Secretaría regresó un cotejo documental ya terminado: el pago se verificó entonces y no se pide otra vez */
  const yaPago = (s) => s.estado === 'validada_en_linea' && Boolean(s.lista_para_curso_en);

  /* Los renglones del pago de una solicitud (con su cita) o de la reposición de una credencial (con su acta aceptada).
     Devuelve null si no hay nada que pagar o si falta la cuenta: sin cuenta, la hoja no sirve en la ventanilla. */
  function datosDe(datos, { s, a }) {
    const pago = APD.pago(datos);
    if (!pago.cuenta.length) return null;
    const con = (folio, renglones) => ({ folio, instrucciones: pago.instrucciones, renglones: [...renglones, ...pago.cuenta].filter((p) => p[1]) });
    if (s) {
      if (s.estado !== 'validada_en_linea' || !s.cita_en || s.cotejo_pausa || yaPago(s)) return null;
      const c = APD.curso(datos, s.tipo_acreditacion, s.modalidad) || {};
      const importe = s.pago_monto != null ? s.pago_monto : c.pago_monto;
      return con(s.folio, [['Concepto', c.pago_concepto], ['Monto', importe != null ? APD.moneda(importe) : ''], ['Referencia', s.pago_referencia]]);
    }
    const r = a && APD.reposicionAbierta(datos, a);
    if (!r || r.estado !== 'acta_aceptada') return null;
    return con(a.numero, [['Pago de', 'Reposición de la credencial'], ['Monto', r.pago_monto != null ? APD.moneda(r.pago_monto) : '']]);
  }

  /* El texto en renglones que caben en el ancho */
  function parte(g, texto, ancho) {
    const lineas = [];
    let linea = '';
    String(texto).split(/\s+/).forEach((palabra) => {
      const junta = linea ? `${linea} ${palabra}` : palabra;
      if (linea && g.measureText(junta).width > ancho) { lineas.push(linea); linea = palabra; } else linea = junta;
    });
    return lineas.concat(linea || []);
  }
  const carga = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

  /* La imagen: 1080 px de ancho, vertical, con letra grande para leerla en el teléfono frente a la ventanilla */
  async function imagen(d) {
    const ANCHO = 1080; const M = 64; const COL = 400; const util = ANCHO - 2 * M;
    const TITULO = '700 52px Cabin, sans-serif'; const ETQ = '400 34px Roboto, sans-serif'; const VALOR = '500 40px Roboto, sans-serif'; const NOTA = '400 32px Roboto, sans-serif';
    const color = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
    const [logo] = await Promise.all([carga('formkit/imagenes/logotipo-sedema.png'), ...[TITULO, ETQ, VALOR, NOTA].map((f) => document.fonts.load(f).catch(() => null))]);
    const lienzo = document.createElement('canvas');
    const g = lienzo.getContext('2d');
    g.font = VALOR; const filas = d.renglones.map(([etq, valor]) => ({ etq, lineas: parte(g, valor, util - COL) }));
    g.font = NOTA; const notas = d.instrucciones ? parte(g, d.instrucciones, util) : [];
    const altoFila = (f) => 44 + f.lineas.length * 50;
    const LOGO = logo ? Math.round(logo.height * (560 / logo.width)) : 0;
    lienzo.width = ANCHO;
    lienzo.height = M + LOGO + 28 + 66 + 40 + 74 + 50 + 30 + filas.reduce((n, f) => n + altoFila(f), 0) + 40 + notas.length * 46 + M;
    g.fillStyle = color('--blanco') || 'white'; g.fillRect(0, 0, lienzo.width, lienzo.height);
    g.textBaseline = 'top';
    let y = M;
    if (logo) g.drawImage(logo, M, y, 560, LOGO);
    y += LOGO + 28;
    const guinda = color('--guinda');
    g.fillStyle = guinda; g.fillRect(M, y, util, 4);
    y += 26;
    g.strokeStyle = guinda; g.lineWidth = 2; g.setLineDash([10, 8]); g.strokeRect(M, y, util, 54); g.setLineDash([]);
    g.font = '700 28px Roboto, sans-serif'; g.textAlign = 'center'; g.fillText('VERSIÓN DE PRUEBA · SIN VALIDEZ OFICIAL', ANCHO / 2, y + 14); g.textAlign = 'left';
    y += 98;
    g.font = TITULO; g.fillText('Datos para tu pago', M, y);
    y += 66;
    g.fillStyle = color('--gris'); g.font = ETQ; g.fillText(d.folio, M, y);
    y += 58;
    const raya = () => { g.fillStyle = color('--linea'); g.fillRect(M, y, util, 2); };
    filas.forEach((f) => {
      raya();
      g.fillStyle = color('--gris'); g.font = ETQ; g.fillText(f.etq, M, y + 26);
      g.fillStyle = color('--texto'); g.font = VALOR; f.lineas.forEach((l, i) => g.fillText(l, M + COL, y + 22 + i * 50));
      y += altoFila(f);
    });
    raya();
    y += 36;
    g.fillStyle = color('--texto'); g.font = NOTA; notas.forEach((l) => { g.fillText(l, M, y); y += 46; });
    return new Promise((ok, no) => lienzo.toBlob((b) => (b ? ok(b) : no(new Error('sin imagen'))), 'image/png'));
  }

  /* «Guardar como imagen»: la descarga y lo dice; si el navegador no puede, dice qué hacer */
  function botonImagen(d, clase, dice) {
    const boton = el('button', { type: 'button', class: clase, 'data-pago-imagen': '' }, [APD.icono('descarga'), document.createTextNode('Guardar como imagen')]);
    boton.addEventListener('click', async () => {
      dice.textContent = '';
      try {
        const href = URL.createObjectURL(await imagen(d));
        const a = el('a', { href, download: `datos-para-pagar-${d.folio}.png` });
        document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(href), 60000);
        dice.textContent = 'La imagen se guardó en tus descargas.';
      } catch (e) { dice.textContent = 'No se pudo guardar la imagen. Usa «Imprimir» o toma una captura de pantalla.'; }
    });
    return boton;
  }
  const estadoImagen = () => el('p', { class: 'pago-dice', role: 'status', 'data-pago-dice': '' });

  /* Los dos botones, debajo de la cuenta en «Mis trámites» */
  function botones(datos, de) {
    const d = datosDe(datos, de);
    if (!d) return [];
    const dice = estadoImagen();
    const hoja = `documento.html?doc=pago&${de.s ? `folio=${encodeURIComponent(de.s.folio)}` : `numero=${encodeURIComponent(de.a.numero)}`}&imprimir=1`;
    return [el('div', { class: 'pago-llevar' }, [
      el('p', { texto: 'Lleva estos datos a la ventanilla del banco:' }),
      el('div', { class: 'ficha-acciones' }, [botonImagen(d, 'btn btn-secundario', dice),
        el('a', { class: 'btn btn-secundario', href: hoja, 'data-pago-imprimir': '', texto: 'Imprimir' })]),
      dice])];
  }

  global.APD_PAGO = { yaPago, datosDe, imagen, botones, botonImagen, estadoImagen };
}(window));
