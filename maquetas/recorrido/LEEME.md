# Maqueta · Recorrido del trámite (2026-12-12)

No es funcional. `recorrido-maqueta.js` pinta la barra del recorrido sobre una pantalla real del sitio para aprobar
su forma y sus textos antes de construir `app/recorrido.js`. Las capturas se toman inyectando `recorrido.css` y el
guion en cada pantalla, con `window.RECORRIDO_VISTA = { paso, hecho, lista, cambio, fecha }`.
