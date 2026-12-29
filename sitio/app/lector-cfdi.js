/* Lector del XML de la factura (CFDI 4.0) · bloque 2 de facturación (decisiones de Liber del 11/12/2026).
   El XML del SAT es un archivo estructurado: se lee con reglas fijas, sin IA ni OCR. En la cita de cotejo se cargan el PDF
   y el XML de la factura y de aquí salen el folio fiscal, el RFC y nombre del receptor, el total, la fecha y el método de
   pago: ya no se capturan a mano. La base vuelve a leer el XML (apd.factura_alta) y no confía en lo que mande la página.
   La consulta del CFDI ante el SAT (vigente o cancelado) queda para cuando el servidor tenga salida a internet (P219).

   APD_CFDI.lee(texto) → { ok, datos, motivo }
     datos: { version, tipo, folio_fiscal, rfc_emisor, nombre_emisor, rfc_receptor, nombre_receptor, total, fecha,
              metodo_pago, forma_pago }
   APD_CFDI.leeArchivo(blob) → la misma respuesta, en promesa
   APD_CFDI.ficticio({ folio, rfc, nombre, total, metodo, forma }) → texto de un XML ficticio, sólo para la versión de
     prueba y su menú (emisor: el RFC de pruebas del SAT; sin sello real). */
(function (global) {
  'use strict';
  const NS_CFDI = 'http://www.sat.gob.mx/cfd/4';
  const NS_TFD = 'http://www.sat.gob.mx/TimbreFiscalDigital';
  const GENERICO = 'XAXX010101000';
  const METODOS = { PUE: 'una sola exhibición', PPD: 'en parcialidades' };

  function lee(texto) {
    const t = String(texto || '');
    if (/<!DOCTYPE/i.test(t)) return { ok: false, motivo: 'El archivo no es el XML de una factura (CFDI 4.0).' };
    let doc;
    try { doc = new DOMParser().parseFromString(t, 'application/xml'); } catch (e) { doc = null; }
    if (!doc || doc.getElementsByTagName('parsererror').length) return { ok: false, motivo: 'El archivo no es un XML que se pueda leer.' };
    const c = doc.documentElement;
    if (!c || c.namespaceURI !== NS_CFDI || c.localName !== 'Comprobante' || c.getAttribute('Version') !== '4.0') {
      return { ok: false, motivo: 'El archivo no es el XML de una factura (CFDI 4.0).' };
    }
    const hijo = (nombre) => c.getElementsByTagNameNS(NS_CFDI, nombre)[0] || null;
    const emisor = hijo('Emisor');
    const receptor = hijo('Receptor');
    const timbre = doc.getElementsByTagNameNS(NS_TFD, 'TimbreFiscalDigital')[0] || null;
    const datos = {
      version: c.getAttribute('Version'),
      tipo: c.getAttribute('TipoDeComprobante') || '',
      folio_fiscal: timbre ? String(timbre.getAttribute('UUID') || '').toUpperCase() : '',
      rfc_emisor: emisor ? String(emisor.getAttribute('Rfc') || '').toUpperCase() : '',
      nombre_emisor: emisor ? emisor.getAttribute('Nombre') || '' : '',
      rfc_receptor: receptor ? String(receptor.getAttribute('Rfc') || '').toUpperCase() : '',
      nombre_receptor: receptor ? receptor.getAttribute('Nombre') || '' : '',
      total: Number(c.getAttribute('Total')),
      fecha: c.getAttribute('Fecha') || '',
      metodo_pago: c.getAttribute('MetodoPago') || '',
      forma_pago: c.getAttribute('FormaPago') || ''
    };
    if (datos.tipo !== 'I') return { ok: false, datos, motivo: 'El XML no es de una factura de ingreso (tipo I): un complemento de pago o una nota de crédito no sirven aquí.' };
    if (!/^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/.test(datos.folio_fiscal)) {
      return { ok: false, datos, motivo: 'El XML no trae el timbre del SAT (folio fiscal): cargue la factura ya timbrada.' };
    }
    // En pesos: las cuotas lo son (29/12/2026; la base: factura_moneda)
    if (c.getAttribute('Moneda') !== 'MXN') return { ok: false, datos, motivo: 'La factura debe estar en pesos mexicanos (moneda MXN).' };
    // El total, sólo cifras y su punto decimal, como lo escribe el SAT (la base: factura_xml_invalido)
    if (!/^[0-9]{1,15}(\.[0-9]{1,6})?$/.test(c.getAttribute('Total') || '')) datos.total = NaN;
    if (!datos.rfc_receptor || !datos.nombre_receptor.trim() || !(datos.total > 0) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(datos.fecha) || !METODOS[datos.metodo_pago]) {
      return { ok: false, datos, motivo: 'Al XML de la factura le falta el receptor, el total, la fecha o el método de pago.' };
    }
    return { ok: true, datos };
  }

  const leeArchivo = (blob) => (blob && blob.text ? blob.text() : Promise.resolve('')).then(lee, () => ({ ok: false, motivo: 'No se pudo leer el archivo.' }));

  const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  function ficticio({ folio, rfc = GENERICO, nombre = 'PUBLICO EN GENERAL', total = 1, metodo = 'PUE', forma = '03', fecha }) {
    const t = Number(total).toFixed(2);
    const f = fecha || new Date(Date.now() - 6 * 3600000).toISOString().slice(0, 19);
    return `<?xml version="1.0" encoding="UTF-8"?>
<cfdi:Comprobante xmlns:cfdi="${NS_CFDI}" xmlns:tfd="${NS_TFD}" Version="4.0" Serie="APD" Folio="PRUEBA" Fecha="${f}" FormaPago="${forma}" SubTotal="${t}" Moneda="MXN" Total="${t}" TipoDeComprobante="I" Exportacion="01" MetodoPago="${metodo}" LugarExpedicion="03100" Sello="SELLO-DE-PRUEBA" NoCertificado="00000000000000000000" Certificado="CERTIFICADO-DE-PRUEBA">
  <cfdi:Emisor Rfc="EKU9003173C9" Nombre="ESCUELA KEMPER URGATE" RegimenFiscal="603"/>
  <cfdi:Receptor Rfc="${esc(rfc)}" Nombre="${esc(nombre)}" DomicilioFiscalReceptor="03100" RegimenFiscalReceptor="${rfc === GENERICO ? '616' : '605'}" UsoCFDI="${rfc === GENERICO ? 'S01' : 'G03'}"/>
  <cfdi:Conceptos><cfdi:Concepto ClaveProdServ="86101700" Cantidad="1" ClaveUnidad="E48" Descripcion="DATO FICTICIO SIN VALIDEZ FISCAL: CURSO DE ACREDITACION" ValorUnitario="${t}" Importe="${t}" ObjetoImp="01"/></cfdi:Conceptos>
  <cfdi:Complemento><tfd:TimbreFiscalDigital Version="1.1" UUID="${folio}" FechaTimbrado="${f}" RfcProvCertif="SAT970701NN3" SelloCFD="SELLO-DE-PRUEBA" NoCertificadoSAT="00000000000000000000" SelloSAT="SELLO-SAT-DE-PRUEBA"/></cfdi:Complemento>
</cfdi:Comprobante>
`;
  }

  global.APD_CFDI = { lee, leeArchivo, ficticio, GENERICO, METODOS };
})(typeof window !== 'undefined' ? window : globalThis);
