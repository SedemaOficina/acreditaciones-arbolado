// PROBAR CABECERAS · Abre todas las páginas de sitio/ servidas por nginx con el fragmento de servidor-web/, en una carpeta
// temporal y con los datos del SIA sustituidos, y revisa que ninguna cabecera estorbe: sin violaciones de la política de
// contenido, sin archivos rechazados por su tipo, y con el visor de PDF y las páginas de error funcionando.
// No corre en GitHub (necesita nginx): se corre al cambiar servidor-web/ o la política. Uso: npm run probar-cabeceras
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
try { execFileSync('nginx', ['-v'], { stdio: 'ignore' }); } catch { console.error('Falta nginx en este equipo: esta prueba lo necesita.'); process.exit(1); }
const PUERTO = Number(process.env.PUERTO) || 8790;
const API = PUERTO + 1;
const tmp = mkdtempSync(join(tmpdir(), 'apd-nginx-'));
const sitio = 'acreditaciones-arbolado';
mkdirSync(join(tmp, 'fragmentos'));
cpSync(join(raiz, 'sitio'), join(tmp, 'web', sitio), { recursive: true });
execFileSync('chmod', ['-R', 'a+rX', tmp]);
for (const f of readdirSync(join(raiz, 'servidor-web')).filter((x) => x.endsWith('.conf'))) {
  writeFileSync(join(tmp, 'fragmentos', f), readFileSync(join(raiz, 'servidor-web', f), 'utf8').replaceAll('/RUTA/DE/LOS/FRAGMENTOS', join(tmp, 'fragmentos'))
    .replaceAll('/RUTA/QUE/DEFINE/EL/SIA', join(tmp, 'web')).replaceAll('BACKEND_DEL_SIA', `127.0.0.1:${API}`).replaceAll('ZONA_DE_LA_ENTRADA', 'entrada').replaceAll('<sitio>', sitio));
}
writeFileSync(join(tmp, 'nginx.conf'), `daemon off; pid ${tmp}/pid; error_log ${tmp}/error.log; events {}
http { include /etc/nginx/mime.types; default_type application/octet-stream; access_log off; client_body_temp_path ${tmp}/c; proxy_temp_path ${tmp}/p; fastcgi_temp_path ${tmp}/f; uwsgi_temp_path ${tmp}/u; scgi_temp_path ${tmp}/s;
limit_req_zone $binary_remote_addr zone=entrada:1m rate=1r/m;
server { listen 127.0.0.1:${PUERTO}; include ${tmp}/fragmentos/apd.conf; } }`);

const fallas = [];
let revisadas = 0;
const comprueba = (ok, que) => { revisadas += 1; if (!ok) fallas.push(que); };
const recibidas = [];
const api = createServer((q, r) => { recibidas.push([q.method, q.url, q.headers['x-forwarded-for']]); r.writeHead(503, { 'Content-Type': 'application/json' }); r.end('{"codigo":"SIN_SERVICIO"}'); }).listen(API, '127.0.0.1');
const nginx = spawn('nginx', ['-p', tmp, '-c', join(tmp, 'nginx.conf')], { stdio: 'inherit' });
const url = `http://127.0.0.1:${PUERTO}/${sitio}/`;
const espera = (ms) => new Promise((r) => { setTimeout(r, ms); });
let navegador;
try {
  let listo = false;
  for (let i = 0; i < 50 && !listo; i += 1) { await espera(100); listo = await fetch(url).then((r) => r.ok).catch(() => false); }
  if (!listo) throw new Error('nginx no contestó');
  const CABECERAS = ['x-frame-options', 'x-content-type-options', 'referrer-policy', 'permissions-policy', 'content-security-policy'];
  const pide = (ruta, op) => fetch(url + ruta, { redirect: 'manual', ...op });
  for (const [ruta, estado] of [['', 200], ['tramites.html', 200], ['app/apd.js', 200], ['no-existe.html', 404], ['app/no-existe.js', 404], ['api/mis-tramites', 503], ['api/archivos/x', 503], ['vendor/pdfjs-dist/pdf.min.mjs', 200]]) {
    const r = await pide(ruta);
    comprueba(r.status === estado, `/${ruta}: contestó ${r.status} y se esperaba ${estado}`);
    for (const c of CABECERAS) comprueba(r.headers.has(c), `/${ruta}: sin ${c}`);
    comprueba(!r.headers.has('strict-transport-security'), `/${ruta}: lleva Strict-Transport-Security`);
    if (ruta.startsWith('api/')) comprueba(/SIN_SERVICIO/.test(await r.text()), `/${ruta}: perdió el mensaje de la API`);
  }
  const redirige = await fetch(url.slice(0, -1), { redirect: 'manual' });
  comprueba(redirige.status === 301 && redirige.headers.get('location') === `/${sitio}/`, 'la ruta sin diagonal no lleva a la que la tiene');
  // La entrada: el límite cuenta solo los POST; consultar la sesión y salir nunca se frenan
  const sesion = async (method) => (await pide('api/sesion', { method, headers: { 'X-Forwarded-For': '203.0.113.9' } })).status;
  for (const m of ['GET', 'GET', 'DELETE', 'DELETE']) comprueba(await sesion(m) === 503, `${m} de la sesión se frena antes de entrar`);
  comprueba(await sesion('POST') === 503, 'consultar la sesión gasta el límite de la entrada');
  comprueba(await sesion('POST') === 429, 'la entrada no contesta 429 al pasar del límite');
  for (const m of ['GET', 'DELETE']) comprueba(await sesion(m) === 503, `${m} de la sesión se frena después de llegar al límite`);
  const enApi = recibidas.filter(([, u]) => u === '/api/apd/sesion');
  comprueba(enApi.map(([m]) => m).join() === 'GET,GET,DELETE,DELETE,POST,GET,DELETE', `a la API llegaron ${enApi.map(([m]) => m).join()}`);
  comprueba(recibidas.every(([, , de]) => de === '127.0.0.1'), 'la API recibe la conexión que escribió quien llama y no la que ve el servidor web');
  comprueba((await pide('entrada-interna')).status === 404, 'la dirección interna de la entrada se puede pedir desde fuera');

  navegador = await chromium.launch();
  const contexto = await navegador.newContext();
  await contexto.addInitScript(() => { globalThis.__csp = []; document.addEventListener('securitypolicyviolation', (e) => globalThis.__csp.push(`${e.effectiveDirective}: ${e.blockedURI}`)); });
  const personal = new Function(`${readFileSync(join(raiz, 'sitio/app/personal.js'), 'utf8').match(/const TRAMITE = [\s\S]*?const PERFILES_DE_PANTALLA = \{[\s\S]*?\n {2}\};/)[0]} return PERFILES_DE_PANTALLA;`)();
  const abre = async (ruta) => {
    const p = await contexto.newPage();
    const malas = [];
    p.on('console', (m) => { if (m.type() === 'error' && /Content Security|MIME|Refused|Permissions/i.test(m.text())) malas.push(m.text()); });
    p.on('response', (r) => { if (r.status() >= 400 && !r.url().endsWith(ruta)) malas.push(`${r.status()} ${r.url()}`); });
    await p.goto(url + ruta, { waitUntil: 'networkidle' });
    malas.push(...await p.evaluate(() => globalThis.__csp));
    return { p, malas };
  };
  const paginas = readdirSync(join(raiz, 'sitio')).filter((f) => f.endsWith('.html'));
  const porAbrir = paginas.concat('no-existe.html');
  const revisa = async (f) => {
    const { p, malas } = await abre(personal[f] ? `${f}?perfil=${personal[f].includes('administracion') ? 'administracion' : personal[f][0]}` : f);
    comprueba(!malas.length, `${f}: ${[...new Set(malas)].slice(0, 4).join(' · ')}`);
    if (/^(404|mantenimiento|no-existe)/.test(f)) comprueba(await p.evaluate(() => getComputedStyle(document.querySelector('header')).borderBottomWidth) === '4px', `${f}: se ve sin formato`);
    await p.close();
  };
  // De seis en seis
  await Promise.all(Array.from({ length: 6 }, async () => { while (porAbrir.length) await revisa(porAbrir.shift()); }));
  // El visor de PDF: el módulo .mjs con su trabajador, que es lo más delicado con nosniff y la política
  const { p, malas } = await abre('index.html');
  const paginasPdf = await p.evaluate(async () => {
    const base = new URL('vendor/pdfjs-dist/', document.baseURI).href;
    const m = await import(`${base}pdf.min.mjs`);
    m.GlobalWorkerOptions.workerSrc = `${base}pdf.worker.min.mjs`;
    const pdf = `%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 99 99]>>endobj\ntrailer<</Root 1 0 R>>`;
    return (await m.getDocument({ data: new TextEncoder().encode(pdf) }).promise).numPages;
  });
  malas.push(...await p.evaluate(() => globalThis.__csp));
  comprueba(paginasPdf === 1 && !malas.length, `el visor de PDF: ${malas.join(' · ') || 'no abrió'}`);
} catch (e) { fallas.push(e.message); } finally {
  if (navegador) await navegador.close();
  nginx.kill(); api.close(); rmSync(tmp, { recursive: true, force: true });
}
for (const f of fallas) console.log(`MAL  ${f}`);
console.log(`Cabeceras del servidor web: ${revisadas - fallas.length} de ${revisadas} comprobaciones bien.`);
process.exit(fallas.length ? 1 : 0);
