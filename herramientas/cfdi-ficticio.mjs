// XML de una factura ficticia (CFDI 4.0, timbrada) para los datos y las pruebas (bloque 2 de facturación).
// No es una factura real: el emisor es el RFC de pruebas que publica el SAT (EKU9003173C9, «Escuela Kemper Urgate»),
// el sello y el certificado son texto de relleno y el folio fiscal sale de una semilla. La base sólo lee de él los datos;
// la validez fiscal (sello, consulta al SAT) queda para cuando el servidor tenga salida a internet (P219, bloque 6).
import { createHash } from 'node:crypto';

export const RFC_EMISOR_PRUEBA = 'EKU9003173C9';

// Folio fiscal con forma de UUID, siempre el mismo para la misma semilla
export function folioDe(semilla) {
  const h = createHash('md5').update('folio-fiscal:' + semilla).digest('hex').toUpperCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// total: número o texto ya formado (en SQL se puede pasar un marcador y reemplazarlo)
export function cfdiFicticio({ folio, rfcReceptor, nombre, total, fecha = '2026-10-14T10:30:00', metodo = 'PUE', forma = '03', tipo = 'I', version = '4.0', timbre = true }) {
  const t = typeof total === 'number' ? total.toFixed(2) : total;
  return `<?xml version="1.0" encoding="UTF-8"?>
<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital" Version="${version}" Serie="APD" Folio="PRUEBA" Fecha="${fecha}" FormaPago="${forma}" SubTotal="${t}" Moneda="MXN" Total="${t}" TipoDeComprobante="${tipo}" Exportacion="01" MetodoPago="${metodo}" LugarExpedicion="03100" Sello="SELLO-DE-PRUEBA" NoCertificado="00000000000000000000" Certificado="CERTIFICADO-DE-PRUEBA">
  <cfdi:Emisor Rfc="${RFC_EMISOR_PRUEBA}" Nombre="ESCUELA KEMPER URGATE" RegimenFiscal="603"/>
  <cfdi:Receptor Rfc="${esc(rfcReceptor)}" Nombre="${esc(nombre)}" DomicilioFiscalReceptor="03100" RegimenFiscalReceptor="${rfcReceptor === 'XAXX010101000' ? '616' : '605'}" UsoCFDI="${rfcReceptor === 'XAXX010101000' ? 'S01' : 'G03'}"/>
  <cfdi:Conceptos>
    <cfdi:Concepto ClaveProdServ="86101700" Cantidad="1" ClaveUnidad="E48" Descripcion="DATO FICTICIO SIN VALIDEZ FISCAL: CURSO DE ACREDITACION" ValorUnitario="${t}" Importe="${t}" ObjetoImp="01"/>
  </cfdi:Conceptos>
  <cfdi:Complemento>${timbre ? `
    <tfd:TimbreFiscalDigital Version="1.1" UUID="${folio}" FechaTimbrado="${fecha}" RfcProvCertif="SAT970701NN3" SelloCFD="SELLO-DE-PRUEBA" NoCertificadoSAT="00000000000000000000" SelloSAT="SELLO-SAT-DE-PRUEBA"/>` : ''}
  </cfdi:Complemento>
</cfdi:Comprobante>
`;
}
