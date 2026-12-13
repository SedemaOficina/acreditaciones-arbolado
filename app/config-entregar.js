/* =========================================================
   config-entregar.js · Ajustes de «Entregar la credencial» (P203, 13/12/2026)

   Se carga ANTES que el núcleo. La fotografía de la credencial sólo en imagen (requisito foto_credencial: image/jpeg o
   image/png) y el comprobante de recepción firmado en PDF o en foto; uno de cada uno, de hasta 5 MB (parámetro
   tamano_maximo_archivo_bytes). Cada campo dice sus extensiones en el HTML (data-extensiones).

   Lo que se guarda es una SIMULACIÓN (app/entregar.js): sólo en este navegador. En la etapa 3 la API sube los archivos
   (apd.documento_alta, momento «entrega») y la base registra la emisión y la entrega (apd.acreditacion_alta,
   apd.acreditacion_cambio).
   ========================================================= */
window.FORMKIT_CONFIG = {
  archivos: { mb: 5, extensiones: ['pdf', 'jpg', 'jpeg', 'png'], max: 1 },
  mensajes: { archRechazoPeso: 'pasa del máximo de {mb} MB (pesa {peso}). Reduzca su tamaño o elija otro.' }
};
