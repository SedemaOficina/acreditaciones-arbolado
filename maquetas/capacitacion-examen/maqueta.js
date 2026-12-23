/* MAQUETA (22/12/2026) · Se inyecta sobre aplicar.html y asistencia.html reales. MQ.vista: grupos | lista | curso | resultados */
(async function(){
 const {el,estado}=APD;const q=(s)=>document.querySelector(s);const datos=await APD.cargar();
 const g=datos.grupo.find((x)=>x.folio==='APD-G-2026-003');const F=APD_EXAMEN_GRUPO.personas(datos,g);
 const P=await Promise.all(F.map(async(f)=>({n:APD.nombreCompleto(f.persona),f:f.solicitud.folio,p:f.inscripcion.id===F[1].inscripcion.id?3:4,img:await APD_EXAMEN_GRUPO.fotoDe(f.persona.curp,APD.nombreCompleto(f.persona))})));
 const C=['96D9-FCUR','PGAW-3EEP','6EEJ-4ECC','4D4K-743J','WT7H-9XKA','FTFD-TGYW','X3XF-V4AH','JKH6-VGWU','','R9PM-6CDE'];
 const t=(tag,c,x,h)=>el(tag,Object.assign({class:c||null},x?{texto:x}:{}),h);const b=(x,c)=>el('button',{type:'button',class:`btn ${c||'btn-secundario'} btn-chico`,texto:x});const lk=(x)=>el('button',{type:'button',class:'btn-enlace',texto:x});
 const main=q('#contenido');const caja=el('section',{class:'tarjeta'});main.replaceChildren(caja);
 // Menú: una sola entrada «Mis grupos»
 const as=q('.menu-enlace[data-seccion="asistencia"]');const ap=q('.menu-enlace[data-seccion="aplicar"]');
 if(as&&ap){(ap.closest('li')||ap).remove();const w=document.createTreeWalker(as,NodeFilter.SHOW_TEXT);while(w.nextNode())if(/Asistencia/.test(w.currentNode.data))w.currentNode.data='Mis grupos';as.setAttribute('aria-current','page');}
 const V=MQ.vista;
 if(V==='grupos'){
  const fila=(n,s,e,bt,pr)=>el('div',{class:'mq-g'},[el('div',{},[t('p','mq-nombre',n),t('p','mq-sub',s)]),el('div',{},[e]),bt?b(bt,pr?'btn-primario':''):t('span')]);
  caja.append(t('h2','titulo-paso','Mis grupos'),t('h3','titulo-bloque mq-sec','Hoy · viernes 11 de diciembre'),
   fila('Poda nueva · del 7 al 11 de diciembre · Iztapalapa','Salón de cómputo del PILARES · 9:00 · 10 personas',estado('Día 5 de 5 · examen hoy','pend'),'Pasar lista y aplicar',true),
   t('h3','titulo-bloque mq-sec','Le falta algo'),
   fila('Poda renovación · 4 de diciembre · Tlalpan','Curso de un día · 8 personas',estado('Falta el resultado de 1 persona','error'),'Completar'),
   t('h3','titulo-bloque mq-sec','Próximos'),
   fila('Poda nueva · del 21 al 25 de diciembre','Aula de capacitación del Vivero · 9:00 · 12 personas',estado('Confirmado','ok'),'Ver el grupo'),
   t('h3','titulo-bloque mq-sec','Terminados'),
   fila('Poda nueva · del 30 de noviembre al 4 de diciembre','5 personas · 4 aprobaron, 1 no aprobó',estado('Concluido','ok'),'Ver resultados'));
  return;}
 const paso={lista:0,curso:1,resultados:2}[V];
 const tabs=[['1. Pasar lista',['3 de 10','9 presentes · 1 no llegó','9 presentes · 1 no llegó'][paso]],['2. Examen',['Empieza al dar el primer código','2 terminaron · 7 en curso','9 terminaron'][paso]],['3. Resultados',['Al terminar','2 listos','Completos'][paso]]];
 caja.append(el('div',{class:'mq-cab'},[el('div',{},[t('h2','titulo-paso','Aplicación de examen'),t('p','mq-datos','Poda nueva · del 7 al 11 de diciembre · Iztapalapa · APD-G-2026-003 · Salón de cómputo del PILARES')]),t('p','mq-datos','10 preguntas · 60 minutos · mínimo 7.0')]),
  el('ol',{class:'mq-tabs'},tabs.map(([n,s],i)=>el('li',{},[el('button',{type:'button',class:'mq-tab','data-e':i<paso?'hecho':i===paso?'actual':'','aria-current':i===paso?'step':null},[t('strong','',n),document.createTextNode(s)])]))));
 const fila=(p,medio,acc,al)=>el('li',{class:`mq-fila${al?' mq-alerta':''}`},[el('img',{src:p.img,alt:''}),el('div',{},[t('p','mq-nombre',p.n),t('p','mq-sub',V==='lista'?`${p.p} de 4 días · ${p.f}`:p.f)]),el('div',{},medio),el('div',{class:'mq-acc'},acc)]);
 const ul=el('ul',{class:'mq-lista'});
 if(V==='lista'){
  caja.append(t('p','ayuda','Compare a cada persona con su fotografía y su identificación oficial. Esta lista es la asistencia del día 5.'));
  P.forEach((p,i)=>ul.append(i<2?fila(p,[t('span','mq-codigo',C[i])],[estado('Presente','ok'),lk('Deshacer')]):i===2?fila(p,[t('span','mq-sub','Si llega después, márquela presente.')],[estado('No llegó','error'),lk('Deshacer')]):fila(p,[],[b('Presente'),b('No llegó')])));
  caja.append(ul,el('div',{class:'mq-pie'},[t('p','','2 presentes · 1 no llegó · 7 por pasar lista'),el('div',{class:'mq-acc'},[b('Imprimir los códigos'),b('Seguir con el examen','btn-primario')])]));
 }
 if(V==='curso'){
  const bar=(n,m)=>[t('span','',`${n} de 10 contestadas · quedan ${m} minutos`),el('div',{class:'mq-barra'},[(()=>{const i=document.createElement('i');i.style.width=`${n*10}%`;return i;})()])];
  const acc=()=>[lk('Código nuevo'),lk('Suspender')];
  ul.append(fila(P[3],[estado('Sin conexión desde las 10:42','error'),t('p','mq-sub','4 de 10 contestadas · su tiempo está detenido')],acc(),true),fila(P[4],[estado('Presente, sin empezar','pend'),t('p','mq-codigo',C[4])],acc(),true));
  [[0,7,38],[5,6,38],[6,5,40],[7,8,37],[9,3,41]].forEach(([i,n,m])=>ul.append(fila(P[i],bar(n,m),acc())));
  ul.append(fila(P[1],[estado('Terminó a las 10:51','ok')],[lk('Ver resultado')]),fila(P[8],[estado('Terminó a las 10:55','ok')],[lk('Ver resultado')]));
  caja.append(el('div',{class:'mq-cifras'},[['2','piden atención'],['5','contestando'],['2','terminaron'],['1','no llegó']].map(([a,x])=>el('div',{},[t('b','',a),t('span','',x)]))),ul);
 }
 if(V==='resultados'){
  caja.append(el('div',{class:'mq-sigue'},[el('div',{},[t('p','mq-nombre','7 personas aprobaron: envíelas a la oficina del Vivero por su credencial'),t('p','mq-sub','Ya aparecen en «Credenciales por entregar» de Atención de trámites.')]),b('Imprimir la lista de resultados','btn-primario')]));
  const cal=[8,6,null,9,7,10,8,5,7,9];P.map((p,i)=>[p,cal[i]]).sort((a,z)=>(z[1]??-1)-(a[1]??-1)).forEach(([p,c])=>ul.append(fila(p,[c===null?t('span','mq-sub','Su resultado lo define la Dirección (pendiente)'):t('span','mq-codigo',c.toFixed(1))],[c===null?estado('No llegó','error'):estado(c>=7?'Aprobó':'No aprobó',c>=7?'ok':'error')])));
  caja.append(el('div',{class:'mq-cifras'},[['7','aprobaron'],['2','no aprobaron'],['1','no llegó']].map(([a,x])=>el('div',{},[t('b','',a),t('span','',x)]))),ul);
 }
}());
