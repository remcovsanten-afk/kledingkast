'use strict';
/* De kast: kleding aan hangers, bladeren per rij en slepen naar een andere soort of de prullenbak. */
const svg=(cls,box,inner,ratio)=>{const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox',box);s.setAttribute('class',cls);s.setAttribute('aria-hidden','true');if(ratio)s.setAttribute('preserveAspectRatio',ratio);s.innerHTML=inner;return s};
const hook=()=>svg('hook','0 0 24 40','<path d="M12 40V25q0-4 4-7a8 8 0 1 0-12-7" fill="none" stroke="#8b8492" stroke-width="2.600" stroke-linecap="round"/><path d="M11.300 40V25q0-4 4-7a8 8 0 0 0 1.500-11" fill="none" stroke="#f4f1f6" stroke-width=".8" stroke-linecap="round"/>');
const arms=()=>svg('arms','0 0 120 34','<path d="M60 2C48 4 14 18 4 27q-4 6 4 6 10-1 22-6 16-7 30-7t30 7q12 5 22 6 8 0 4-6C106 18 72 4 60 2z" fill="#b98a5e"/><path d="M60 3C48 5 15 19 6 27q26-15 54-15t54 15C105 19 72 5 60 3z" fill="#dcb58a"/>','none');
const clips=()=>[h('i',{className:'rod'}),h('i',{className:'clip a'}),h('i',{className:'clip b'})];
const PX=2.1,MINI=.54,ROOM={Bovenstuk:[122,142],Onderstuk:[104,150],Jurk:[110,200],Jas:[128,160],Schoenen:[96,60],Tas:[84,90],Accessoire:[70,64]};
let queue=Promise.resolve();
const seen=new IntersectionObserver(l=>{for(const e of l)if(e.isIntersecting){seen.unobserve(e.target);const el=e.target;queue=queue.then(()=>el.isConnected&&hang(el)).catch(x=>console.warn(x))}},{rootMargin:'300px'});
/* Geef het kledingstuk zijn ware verhouding en zet hanger of klemmen op de juiste plek. */
async function hang(el){const it=S.items.find(i=>i.id===el.dataset.id);if(!it||!it.cutout)return;const k=el.classList.contains('small')?MINI:1,m=await model(it),z=await measure(it),g=await garment(it);let w=g.w*PX*k,H=g.h*PX*k;const f=Math.min(1,176*k/w,214*k/H);w*=f;H*=f;
  const im=el.querySelector('img');im.src=m.url;await im.decode?.().catch(()=>{});const t=(z.t||.6)*w;el.style.cssText=`--w:${w.toFixed(1)}px;--h:${H.toFixed(1)}px;--t:${t.toFixed(1)}px;--c:${((z.c-.5)*w).toFixed(1)}px`;el.classList.add('ready')}
function card(it,fn,mini){const [rw,rh]=ROOM[it.type],k=mini?MINI:1,how=!it.cutout?'photo':['Bovenstuk','Jurk','Jas'].includes(it.type)?'top':it.type==='Onderstuk'?'clipped':it.type==='Schoenen'?'stand':'loop';
  const ph=h('span',{className:`ph ${how}${mini?' small':''}`,style:`--w:${rw*k}px;--h:${rh*k}px;--t:${rw*k*.7}px`},how!=='stand'&&hook(),how==='top'&&arms(),h('img',{src:url(it.img),alt:'',draggable:false}),how==='clipped'&&clips(),it.wish&&h('i',{className:'wish'},ico('tag')));ph.dataset.id=it.id;
  const b=h('button',{className:'it','aria-label':(it.name||it.type)+(it.wish?', winkelrek':''),onclick:()=>fn(it),oncontextmenu:e=>e.preventDefault()},ph,h('b',{},it.name||''));if(!mini)grab(b,it);
  if(!mini&&fresh===it.id){b.classList.add('new');fresh='';setTimeout(()=>b.isConnected&&b.scrollIntoView({block:'center',inline:'center',behavior:CALM.matches?'auto':'smooth'}),60)}if(it.cutout)seen.observe(ph);return b}
/* Een rij met pijlen, zodat bladeren ook met de muis kan. */
const spots={};let fresh='';
/* Hangers zwaaien mee met het bladeren en hangen daarna weer stil. */
function sway(box){let a=0,v=0,last=box.scrollLeft,on=false;const step=()=>{const dx=box.scrollLeft-last;last=box.scrollLeft;v=(v+(Math.max(-13,Math.min(13,-dx*.6))-a)*.1)*.87;a+=v;if(!box.isConnected||!dx&&Math.abs(a)<.05&&Math.abs(v)<.05){on=false;box.style.removeProperty('--s');return}box.style.setProperty('--s',a.toFixed(2));requestAnimationFrame(step)};
  box.addEventListener('scroll',()=>{if(!on&&!CALM.matches){on=true;requestAnimationFrame(step)}},{passive:true})}
function rail(cls,kids,key){const box=h('div',{className:'hang '+cls},kids),go=d=>box.scrollBy({left:d*box.clientWidth*.75,behavior:'smooth'}),L=h('button',{className:'arr l','aria-label':'Vorige kleding',onclick:()=>go(-1)},ico('left')),R=h('button',{className:'arr r','aria-label':'Volgende kleding',onclick:()=>go(1)},ico('right')),w=h('div',{className:'railbox'},box,L,R);
  const upd=()=>{if(!box.isConnected)return;L.hidden=box.scrollLeft<8;R.hidden=box.scrollLeft+box.clientWidth>box.scrollWidth-8;spots[key]=box.scrollLeft};L.hidden=R.hidden=true;box.addEventListener('scroll',upd,{passive:true});new ResizeObserver(upd).observe(box);requestAnimationFrame(()=>{if(spots[key])box.scrollLeft=spots[key];upd()});box.upd=upd;sway(box);return w}

/* ---------- slepen: even vasthouden met de vinger, of direct met de muis ---------- */
let drag=null,press=null,dropped=0;
function grab(b,it){b.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse'||e.button)return;press={it,b,x:e.clientX,y:e.clientY}});
  b.addEventListener('touchstart',e=>{letGo();if(e.touches.length>1)return;const t=e.touches[0];press={it,b,x:t.clientX,y:t.clientY,touch:true};press.timer=setTimeout(()=>press&&lift(),380)},{passive:true})}
function letGo(){if(press){clearTimeout(press.timer);press=null}}
function lift(){const{it,b,x,y}=press,p=b.querySelector('.ph');const pic=p.cloneNode(true),g=h('div',{className:'ghost'},h('div',{className:'it'},pic)),from=p.getBoundingClientRect();
  const tray=h('div',{className:'tray'},h('p',{},'Laat los op een soort of op de prullenbak'),TYPES.map(t=>{const z=h('span',{className:t===it.type?'now':''},t);z.dataset.drop=t;return z}),(()=>{const z=h('span',{className:'bin'},ico('trash'),'Prullenbak');z.dataset.drop='weg';return z})(),(()=>{const z=h('span',{className:'rack'},ico('hanger'),it.wish?'Naar mijn kast':'Naar het winkelrek');z.dataset.drop='rek';return z})());
  document.body.append(tray,g);document.body.classList.add('dragging');b.classList.add('lifted');drag={it,b,g,tray,x,y,over:null,pic,from,px:x,a:0,v:0};navigator.vibrate?.(15);follow(x,y);tick()}
function follow(x,y){drag.x=x;drag.y=y;drag.g.style.transform=`translate(${x}px,${y}px)`;const z=document.elementFromPoint(x,y)?.closest('[data-drop]')||null;if(z!==drag.over){drag.over?.classList.remove('over');z?.classList.add('over');drag.over=z;drag.g.classList.toggle('bye',z?.dataset.drop==='weg')}}
function tick(){if(!drag)return;follow(drag.x,drag.y);const D=drag,dx=D.x-D.px;D.px=D.x;if(!CALM.matches){D.v=(D.v+(Math.max(-26,Math.min(26,dx*1.5))-D.a)*.11)*.87;D.a+=D.v;D.pic.style.rotate=D.a.toFixed(2)+'deg'}const top=90,bot=drag.tray.getBoundingClientRect().top;if(drag.y<top)scrollBy(0,-9);else if(drag.y<bot&&drag.y>bot-50)scrollBy(0,9);requestAnimationFrame(tick)}
function move(x,y,e){if(drag){e.preventDefault();follow(x,y)}else if(press){const d=Math.hypot(x-press.x,y-press.y);if(press.touch){if(d>9)letGo()}else if(d>6){lift();follow(x,y)}}}
async function drop(cancel){const d=drag;letGo();if(!d)return;drag=null;dropped=Date.now();const z=cancel?null:d.over,to=z?.dataset.drop,go=to&&to!==d.it.type;document.body.classList.remove('dragging');d.tray.classList.add('gone');
  // naar het gekozen vak vliegen, of terug naar de eigen plek
  const r=go?z.getBoundingClientRect():d.from,x=r.left+r.width/2,y=go?r.top+Math.min(r.height/2,60):r.bottom;if(go)z.classList.add('got');
  try{await d.g.animate([{transform:d.g.style.transform,opacity:1},{transform:`translate(${x}px,${y}px) scale(${go?.2:1})`,opacity:go?.2:1}],{duration:CALM.matches?1:go?280:320,easing:go?'cubic-bezier(.5,0,.8,.6)':'cubic-bezier(.3,1.3,.5,1)',fill:'forwards'}).finished}catch{}
  d.g.remove();d.tray.remove();d.over?.classList.remove('over','got');d.b.classList.remove('lifted');dropped=Date.now();if(!go)return;
  setTimeout(guard(async()=>{const it=S.items.find(i=>i.id===d.it.id);if(!it)return;if(to==='weg'){if(await deleteItem(it)){show();toast('Verwijderd')}}else if(to==='rek'){await toRack(it,!it.wish);show();toast(it.wish?'Hangt nu in je kast':'Hangt nu in het winkelrek')}else{await retype(it,to);fresh=it.id;show();toast('Verplaatst naar '+to)}}),30)}
addEventListener('pointermove',e=>{if(e.pointerType==='mouse')move(e.clientX,e.clientY,e)});
addEventListener('pointerup',e=>{if(e.pointerType==='mouse')drop()});
addEventListener('touchmove',e=>{const t=e.touches[0];move(t.clientX,t.clientY,e)},{passive:false});
addEventListener('touchend',e=>{if(drag)e.preventDefault();drop()},{passive:false});addEventListener('touchcancel',()=>drop(true));addEventListener('blur',()=>drop(true));
addEventListener('keydown',e=>{if(e.key==='Escape'&&drag){e.preventDefault();drop(true)}});
addEventListener('click',e=>{if(Date.now()-dropped<250){e.preventDefault();e.stopPropagation()}},true);
const toRack=(it,wish)=>save('items',{...S.items.find(i=>i.id===it.id),wish});
async function retype(it,type){await save('items',{...it,type});const rank=l=>Z.indexOf(S.items.find(i=>i.id===l.item)?.type);S.sets=S.sets.map(s=>s.layers.some(l=>l.item===it.id)?{...s,v:0,layers:s.layers.slice().sort((a,b)=>rank(a)-rank(b))}:s);setTimeout(upgradeSets,300)}
async function deleteItem(it){const n=S.sets.filter(s=>s.layers.some(l=>l.item===it.id)).length;if(!confirm(n?`Dit zit in ${n} setje(s) en verdwijnt daar ook uit. Verwijderen?`:`${it.name||'Dit kledingstuk'} verwijderen?`))return false;
  await remove('items',it.id);for(const o of S.photos.filter(p=>p.of===it.id))await remove('photos',o.id);W.layers=W.layers.filter(l=>l.item!==it.id);for(const s of S.sets.filter(s=>s.layers.some(l=>l.item===it.id))){s.layers=s.layers.filter(l=>l.item!==it.id);s.thumb=await renderSet(s);await save('sets',s)}lookDb(o=>o.delete(it.id)).catch(()=>{});return true}
