/* perfil-academico.js · Perfil del dictaminador y experiencia mínima que pide

   El mismo cálculo que apd.perfil_academico y apd.experiencia_minima en la base (decisión 2026-10-15). Sin
   dependencias del navegador: lo usan la página (APD.perfilAcademico y el mínimo de «Experiencia en manejo de
   arbolado», FORMKIT_CONFIG.limitesSegun.experiencia) y el servidor (validaPayload(…, { limitesSegun }),
   herramientas/probar-esquemas.mjs), así que la regla es una sola (estándar 1.1.0, P61).

   perfilAcademico(datos, nivel, estatus, carrera) → { perfil, minimo } o null si aún faltan respuestas.
   minimoExperiencia(catalogo, respuestas) → años que se exigen para enviar (0 mientras el perfil no esté completo, o si
   está por clasificar o no cumple: la Secretaría lo revisa). `catalogo` trae la lista de carreras (apd.carrera). */
(function (global) {
  'use strict';
  /* Mismo criterio que apd.normalizar en la base: sin acentos, minúsculas, sólo letras, números y espacios. */
  const normaliza = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
  const BASICOS = ['ninguna', 'preescolar', 'primaria', 'secundaria', 'preparatoria'];
  const SUPERIORES = ['licenciatura', 'maestria', 'doctorado'];
  const MINIMOS = { licenciatura_afin: 2, disciplina_afin: 5, pasante: 5, tecnica: 5 };
  /* El renglón vigente de un nombre escrito, como apd.catalogo_destino en la base (pantalla «Catálogos», 15/12/2026): el
     que tiene ese nombre o al que lleva como nombre anterior (catalogo_alias), siguiendo las fusiones (fusionada_en). */
  function destinoDe(datos, catalogo, texto) {
    const n = normaliza(texto);
    if (!n) return null;
    const lista = (datos && datos[catalogo]) || [];
    let r = lista.find((x) => x.nombre_normalizado === n) || null;
    if (!r) {
      const a = ((datos && datos.catalogo_alias) || []).find((x) => x.catalogo === catalogo && x.nombre_normalizado === n);
      r = a ? lista.find((x) => x.id === a.destino_id) || null : null;
    }
    for (let i = 0; r && r.fusionada_en && i < 20; i++) r = lista.find((x) => x.id === r.fusionada_en) || r;
    return r;
  }
  /* Antes de la arroba, sólo letras, números y los signos que un correo admite: un emoji u otro símbolo pasa el formato del
     estándar 1.10.1 y la base no lo guarda (apd.correo_valido, 29/12/2026). Va aquí, y no en el estándar, mientras su
     siguiente versión lo resuelve. */
  const correoPosible = (v) => /^[\p{L}\p{N}!#$%&'*+/=?^_`{|}~.-]+@/u.test(String(v || ''));
  function perfilAcademico(datos, nivel, estatus, carrera) {
    if (!nivel) return null;
    // Con posgrado no se pregunta la situación: se asume la licenciatura titulada (decisión 2026-10-18)
    if (nivel === 'maestria' || nivel === 'doctorado') estatus = 'titulado';
    let perfil;
    if (BASICOS.includes(nivel)) perfil = 'no_cumple';
    else if (nivel === 'tecnica') perfil = 'tecnica';
    else if (!estatus) return null;
    else if (nivel === 'licenciatura' && ['en_curso', 'trunco'].includes(estatus)) perfil = 'no_cumple';
    else {
      if (!normaliza(carrera)) return null;
      const c = destinoDe(datos, 'carrera', carrera);
      const grupo = c ? c.grupo : null;
      if (!grupo) perfil = 'por_clasificar';
      else if (grupo === 'no_afin') perfil = 'no_cumple';
      else if (nivel === 'licenciatura' && estatus === 'concluido') perfil = 'pasante';
      else perfil = ['principal', 'afin'].includes(grupo) ? 'licenciatura_afin' : 'disciplina_afin';
    }
    return { perfil, minimo: MINIMOS[perfil] || 5 }; // lo que decide el personal también pide 5 (decisión 2026-10-15)
  }
  /* Respuestas del formulario de solicitud → mínimo de años de experiencia. */
  function minimoExperiencia(catalogo, r) {
    const superior = SUPERIORES.includes(r.nivel_estudios);
    const p = perfilAcademico(catalogo, r.nivel_estudios, superior ? r.estatus_estudios || '' : '', superior ? r.carrera || '' : '');
    // Con perfil por clasificar o que no cumple, menos años no impiden enviar: decide la Secretaría en la revisión
    // documental (decisión de Liber del 14/12/2026). La pantalla sigue diciendo cuántos se piden.
    if (!p || ['por_clasificar', 'no_cumple'].includes(p.perfil)) return 0;
    return p.minimo || 0;
  }
  global.APD_PERFIL_ACADEMICO = { perfilAcademico, minimoExperiencia, normaliza, destinoDe, correoPosible, SUPERIORES };
}(typeof window !== 'undefined' ? window : globalThis));
