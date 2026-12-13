/* =========================================================
   config-factura.js · Ajustes del formulario «Cargar la factura» (perfil facturación; decisión D5 del 13/12/2026)

   Se carga ANTES que el núcleo. Sólo lo que cambia respecto de validaciones.config.js: un archivo por campo, de 5 MB
   (parámetro tamano_maximo_archivo_bytes de la base); el XML, de 1 MB (lo pide el campo).

   En la etapa 3 la API del personal recibe la factura, la base relee el XML (apd.factura_alta) y aplica sus reglas
   (apd.comprobar_factura), y el formulario se revalida con el esquema derivado de factura.html
   (herramientas/probar-esquemas.mjs).
   ========================================================= */
window.FORMKIT_CONFIG = {
  archivos: { mb: 5, max: 1 }
};
