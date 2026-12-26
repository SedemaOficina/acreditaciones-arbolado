// Lo que las pruebas automáticas necesitan del menú de pruebas (el del estándar «menu-de-pruebas»; vive en un shadow DOM
// abierto, donde los selectores de Playwright sí entran, pero document.querySelector no).
export const MENU_BOTON = '[data-menu-de-pruebas] [data-accion="menu"]';
export const MENU = '[data-menu-de-pruebas] dialog';
export const MENU_AVISO = '[data-aviso-prueba="accion"]';
/* La página terminó de armar el menú: ya está la barra y ya se sabe en qué pantalla se está */
export const menuListo = (pg) => pg.locator(MENU_BOTON).waitFor({ timeout: 15000 });
export async function abreMenu(pg) {
  await menuListo(pg);
  if (!(await pg.isVisible(MENU))) await pg.click(MENU_BOTON);
  await pg.locator(MENU).waitFor();
}
export const cierraMenu = (pg) => pg.click(`${MENU} [data-accion="cerrar"]`);
/* Un botón de «En esta pantalla» (cierra el menú); y si está o no */
const deAqui = (pg, texto) => pg.locator(MENU).getByRole('button', { name: texto, exact: true });
export async function accionDelMenu(pg, texto) { await abreMenu(pg); await deAqui(pg, texto).click(); }
export const ofreceElMenu = async (pg, texto) => { await abreMenu(pg); return (await deAqui(pg, texto).count()) === 1; };
/* Los casos que ofrece el menú, con su nombre, en el orden de la lista */
export async function casosDelMenu(pg) {
  await menuListo(pg);
  return pg.evaluate(() => MenuPruebas.recorridos().find((r) => r.clave === 'casos').paradas.map((p) => ({ clave: p.caso, nombre: p.nombre, etapa: p.grupo, prueba: p.prueba, debe: p.debe })));
}
/* Entra con un caso, como lo haría una persona: «Ir a un caso», lo busca y lo elige */
export async function entraComoCaso(pg, clave) {
  const c = (await casosDelMenu(pg)).find((x) => x.clave === clave);
  if (!c) throw new Error(`El menú de pruebas no ofrece el caso «${clave}»`);
  await abreMenu(pg);
  await pg.locator(MENU).getByRole('button', { name: /^Ir a un caso/ }).click();
  await pg.fill(`${MENU} input[type="search"]`, c.nombre);
  await pg.locator(`${MENU} .opcion`).filter({ has: pg.locator(`strong:text-is(${JSON.stringify(c.nombre)})`) }).filter({ hasText: c.prueba }).first().click();
}
/* «Más opciones de prueba» → «Empezar de cero». Devuelve lo que dice que va a borrar */
export async function empiezaDeCero(pg) {
  await abreMenu(pg);
  await pg.click(`${MENU} summary`);
  await pg.click(`${MENU} [data-accion="reiniciar"]`);
  const dice = await pg.locator(`${MENU} .cuerpo > p`).first().textContent();
  await pg.click(`${MENU} [data-accion="reiniciar-si"]`);
  return dice;
}
/* Empieza el recorrido con una sola persona, en el curso que se diga */
export async function recorreConUna(pg, curso) {
  await accionDelMenu(pg, 'Recorrer el trámite con una sola persona');
  await pg.click(`[data-elige-curso] [data-curso="${curso}"]`);
}
/* Para medir qué queda a la vista sin bajar: la franja amarilla y el renglón «Estás como… Qué probar…» sólo existen en la
   versión de prueba y ocupan lugar que en el SIA es de la pantalla. Se quitan sólo al medir; la barra se queda, así que se
   mide con 58 px menos de los que habrá. */
export const sinRenglonDePrueba = (contexto) => contexto.addInitScript(() => {
  document.addEventListener('DOMContentLoaded', () => {
    const h = new CSSStyleSheet();
    h.replaceSync('[data-menu-de-pruebas-nota], .entorno-pruebas { display: none !important; }');
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, h];
  });
});
