'use strict';
const TYPES=['Bovenstuk','Onderstuk','Jurk','Jas','Schoenen','Tas','Accessoire'];
// startplek op het podium: [x, y, breedte], als deel van het podium
const POS={Bovenstuk:[.5,.33,.46],Onderstuk:[.5,.62,.42],Jurk:[.5,.48,.52],Jas:[.5,.4,.56],Schoenen:[.5,.91,.26],Tas:[.8,.58,.24],Accessoire:[.5,.13,.2]};
const Z=['Schoenen','Onderstuk','Bovenstuk','Jurk','Jas','Tas','Accessoire'];
// wat een nieuw kledingstuk vervangt
const SWAP={Bovenstuk:['Bovenstuk','Jurk'],Onderstuk:['Onderstuk','Jurk'],Jurk:['Jurk','Bovenstuk','Onderstuk'],Jas:['Jas'],Schoenen:['Schoenen'],Tas:['Tas'],Accessoire:[]};
const DEFCATS=['Werk','Weekend','Avondje uit','Feest','Vakantie','Sport'];
const $=s=>document.querySelector(s);
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
function h(tag,props={},...kids){const e=document.createElement(tag);
  for(const[k,v]of Object.entries(props)){if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else if(k in e&&k!=='list')e[k]=v;else e.setAttribute(k,v)}
  e.append(...kids.flat().filter(x=>x!=null&&x!==false));return e}
let tt;function toast(m){const t=$('#toast');t.textContent=m;t.classList.toggle('low',!$('#dlg').open);if(t.showPopover){t.popover='manual';try{t.hidePopover()}catch{}t.showPopover()}t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),3500)}

/* ---------- opslag: IndexedDB op het toestel zelf ---------- */
const STORES=['items','sets','photos','meta'];let db=null;
const S={items:[],sets:[],photos:[],cats:DEFCATS.slice(),me:null,stijl:'',del:{},since:null,metaDirty:new Set};
const openDb=()=>new Promise((ok,no)=>{const r=indexedDB.open('kledingkast',1);r.onupgradeneeded=()=>STORES.forEach(s=>r.result.createObjectStore(s,{keyPath:'id'}));r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const tx=(s,mode,fn)=>new Promise((ok,no)=>{const t=db.transaction(s,mode),r=fn(t.objectStore(s));t.oncomplete=()=>ok(r.result);t.onerror=t.onabort=()=>no(t.error)});
const put=async(s,v)=>{if(db)await tx(s,'readwrite',o=>o.put(v))};
const del=async(s,id)=>{if(db)await tx(s,'readwrite',o=>o.delete(id))};
async function load(){if(!db)return;for(const s of['items','sets','photos'])S[s]=(await tx(s,'readonly',o=>o.getAll())).sort((a,b)=>b.at-a.at);
  const m=await tx('meta','readonly',o=>o.getAll());for(const x of m){if(x.id==='cats')S.cats=x.v;if(x.id==='me')S.me=x.v;if(x.id==='stijl')S.stijl=x.v;if(x.id==='del')S.del=x.v;if(x.id==='wie')S.wie=x.v;if(x.id==='since')S.since=x.v;if(x._d)S.metaDirty.add(x.id)}indexPaths()}
const saveDel=()=>put('meta',{id:'del',v:S.del});
async function save(s,v){markDirty(s,v);await put(s,v);const i=S[s].findIndex(x=>x.id===v.id);i<0?S[s].unshift(v):S[s][i]=v;later()}
async function remove(s,id){if(CLOUD){S.del[id]={s,p:S[s].find(x=>x.id===id)?._p};await saveDel()}await del(s,id);S[s]=S[s].filter(x=>x.id!==id);later()}
const setMeta=async(id,v)=>{S[id]=v;S.metaDirty.add(id);await put('meta',{id,v,_d:1});later()};
const urls=new WeakMap();const url=b=>{if(!urls.has(b))urls.set(b,URL.createObjectURL(b));return urls.get(b)};
const guard=fn=>async(...a)=>{try{return await fn(...a)}catch(e){console.error(e);toast(e.name==='QuotaExceededError'?'De opslag van dit toestel is vol. Verwijder foto\'s en probeer opnieuw.':'Dat lukte niet. Probeer het opnieuw.')}};

/* ---------- beeld ---------- */
const loadImg=src=>new Promise((ok,no)=>{const i=new Image;i.onload=()=>ok(i);i.onerror=()=>no(new Error('beeld'));i.src=src});
async function fileCanvas(file,max){const u=URL.createObjectURL(file);try{const i=await loadImg(u),k=Math.min(1,max/Math.max(i.naturalWidth,i.naturalHeight));
  const c=h('canvas',{width:Math.round(i.naturalWidth*k),height:Math.round(i.naturalHeight*k)});c.getContext('2d').drawImage(i,0,0,c.width,c.height);return c}finally{URL.revokeObjectURL(u)}}
const toBlob=(c,t='image/jpeg',q=.88)=>new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(new Error('blob')),t,q));
async function cutBlob(c){const b=await toBlob(c,'image/webp',.9);return b.type==='image/webp'?b:toBlob(c,'image/png')}
function trim(c){const{width:w,height:H}=c,d=c.getContext('2d').getImageData(0,0,w,H).data;let a=w,b=H,x2=-1,y2=-1;
  for(let y=0;y<H;y++)for(let x=0;x<w;x++)if(d[(y*w+x)*4+3]>20){if(x<a)a=x;if(x>x2)x2=x;if(y<b)b=y;if(y>y2)y2=y}
  if(x2<a||(x2-a)*(y2-b)<400)return null;const o=h('canvas',{width:x2-a+1,height:y2-b+1});o.getContext('2d').drawImage(c,-a,-b);return o}
function lassoCut(src,pts){const c=h('canvas',{width:src.width,height:src.height}),g=c.getContext('2d');g.beginPath();pts.forEach(p=>g.lineTo(...p));g.closePath();g.clip();g.drawImage(src,0,0);return trim(c)}
function studio(g,W,H){const l=g.createLinearGradient(0,0,0,H);l.addColorStop(0,'#cfc0d7');l.addColorStop(1,'#bba9c5');g.fillStyle=l;g.fillRect(0,0,W,H);
  // een verlichte nis in de kastwand
  const m=W*.045,r=W*.3,p=new Path2D;p.moveTo(m,H-m);p.lineTo(m,m+r);p.quadraticCurveTo(m,m,m+r,m);p.lineTo(W-m-r,m);p.quadraticCurveTo(W-m,m,W-m,m+r);p.lineTo(W-m,H-m);p.closePath();
  const n=g.createRadialGradient(W/2,H*.4,W*.05,W/2,H*.45,W*.85);n.addColorStop(0,'#ffffff');n.addColorStop(.5,'#f3edf6');n.addColorStop(1,'#d9cce0');g.save();g.shadowColor='rgba(255,255,255,.75)';g.shadowBlur=W*.03;g.fillStyle=n;g.fill(p);g.restore();g.strokeStyle='rgba(38,21,47,.13)';g.lineWidth=W*.004;g.stroke(p)}
let nis='';const stageBg=()=>{if(!nis){const c=h('canvas',{width:600,height:800});studio(c.getContext('2d'),600,800);nis=`url(${c.toDataURL('image/jpeg',.9)}) 0 0/100% 100%`}return nis};
const CALM=matchMedia('(prefers-reduced-motion: reduce)');
async function renderSet(set,W=900){const H=W*4/3,c=h('canvas',{width:W,height:H}),g=c.getContext('2d');studio(g,W,H);
  const ph=S.photos.find(p=>p.id===set.photo);if(ph){const i=await loadImg(url(ph.img)),k=Math.max(W/i.width,H/i.height);g.drawImage(i,(W-i.width*k)/2,(H-i.height*k)/2,i.width*k,i.height*k)}
  for(const l of set.layers){const it=S.items.find(i=>i.id===l.item);if(!it)continue;await model(it);const i=layerLook(l,it).img,w=l.w*W,hh=w*i.height/i.width;g.save();g.shadowColor='rgba(30,16,38,.34)';g.shadowBlur=W*.022;g.shadowOffsetY=W*.009;g.translate(l.x*W,l.y*H);g.rotate(l.r*Math.PI/180);g.drawImage(i,-w/2,-hh/2,w,hh);g.restore()}
  return toBlob(c)}

/* ---------- vensters ---------- */
const dlg=$('#dlg');let onClose=null;
function sheet(...kids){dlg.replaceChildren(...kids.flat().filter(Boolean));if(!dlg.open)dlg.showModal();dlg.scrollTop=0}
const shut=()=>{onClose=null;if(dlg.open)dlg.close()};
dlg.addEventListener('close',()=>{const f=onClose;onClose=null;f&&f()});
dlg.addEventListener('click',e=>{if(e.target===dlg&&!dlg.dataset.lock)shut()});
function pick(cb,{accept='image/*',multiple=false}={}){const p=$('#pick');p.value='';p.accept=accept;p.multiple=multiple;p.onchange=()=>{const f=[...p.files];if(f.length)cb(f)};p.click()}
const catChips=sel=>{const box=h('div',{className:'chips wrap'});const draw=()=>box.replaceChildren(...S.cats.map(c=>h('button',{type:'button',className:'chip','aria-pressed':sel.has(c),onclick:()=>{sel.has(c)?sel.delete(c):sel.add(c);draw()}},c)),
  h('button',{type:'button',className:'chip',onclick:guard(async()=>{const n=(prompt('Naam van de nieuwe categorie')||'').trim();if(!n)return;if(!S.cats.includes(n))await setMeta('cats',[...S.cats,n]);sel.add(n);draw()})},'+ Nieuw'));draw();return box};

/* ---------- kledingstuk toevoegen en aanpassen ---------- */
async function addFiles(files){let last='Bovenstuk',ok=0,rek=shop,allRek=true;for(let i=0;i<files.length;i++){let c;try{c=await fileCanvas(files[i],1000)}catch{toast(`${files[i].name} kan niet worden geopend. Bewaar hem als JPG.`);continue}
  const r=await itemForm({type:last,wish:rek},c,files.length>1?`Foto ${i+1} van ${files.length}`:'Nieuw kledingstuk',files.length>1);if(r==='stop')break;if(r!=='skip'){last=r.type;rek=!!r.wish;allRek&&=rek;ok++}}
  if(ok){shop=allRek;fresh=S.items[0]?.id}
  shut();show('kast');if(ok)toast(ok===1?'1 kledingstuk toegevoegd':`${ok} kledingstukken toegevoegd`)}
function itemForm(item,base,title,multi,now){return new Promise(done=>{
  const hasOrig=!item.id||S.photos.some(p=>p.of===item.id)||!item.cutout;let cur=now||base,changed=!item.id,cutout=!!item.cutout,mode='',whole=!!item.whole,none=false,run=null;const cv=h('canvas',{className:'cut'});
  const paint=()=>{cv.width=cur.width;cv.height=cur.height;cv.getContext('2d').drawImage(cur,0,0)};paint();
  const tip=h('p',{className:'mute',role:'status'},'Knip het kledingstuk uit, dan past het mooier in een setje.');
  const apply=c=>{if(!c){tip.textContent='Er bleef niets over. Probeer het opnieuw.';return}cur=c;changed=cutout=true;whole=false;paint()};
  const lassoOff=()=>{mode='';cv.classList.remove('lasso')};let job=0;
  const auto=async()=>{lassoOff();const my=++job;cv.classList.add('busy');tip.textContent='Het kledingstuk wordt uitgeknipt. Bewaren mag alvast.';cutProgress=p=>{if(my===job)tip.textContent=p<100?`Eenmalig ophalen: ${p}%`:'Het kledingstuk wordt uitgeknipt. Bewaren mag alvast.'};
    try{const r=run=autoCut(base);r.catch(()=>{});const c=await r;if(my!==job)return;if(c){apply(c);tip.textContent='Uitgeknipt. Niet goed? Omcirkel het kledingstuk zelf.'}else{none=true;tip.textContent='Geen kledingstuk herkend. Kies Omcirkelen en teken er een lijn omheen.'}}
    catch(e){console.warn(e);if(my===job)tip.textContent='Automatisch uitknippen lukt nu niet. Bewaar gerust, dan probeert de app het later opnieuw.';run=null}finally{cutProgress=null;if(my===job)cv.classList.remove('busy')}};
  const halt=()=>{job++;cv.classList.remove('busy')};
  const bWipe=h('button',{type:'button',onclick:auto},'Automatisch');
  const bLasso=h('button',{type:'button',onclick:()=>{halt();mode='lasso';cv.classList.add('lasso');tip.textContent='Teken met je vinger een lijn om het kledingstuk en laat los.'}},'Omcirkelen');
  const bReset=h('button',{type:'button',onclick:()=>{halt();lassoOff();cur=base;cutout=!!item.cutout&&!hasOrig;whole=!cutout;changed=true;paint();tip.textContent='Dit is de oorspronkelijke foto.'}},'Hele foto');
  let pts=null;const at=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)*cv.width/r.width,(e.clientY-r.top)*cv.height/r.height]};
  cv.onpointerdown=e=>{if(!mode)return;e.preventDefault();cv.setPointerCapture(e.pointerId);pts=[at(e)]};
  cv.onpointermove=e=>{if(!pts)return;const p=at(e),g=cv.getContext('2d'),q=pts[pts.length-1];g.strokeStyle='#5B2A6E';g.lineWidth=cv.width/110;g.lineCap='round';g.beginPath();g.moveTo(...q);g.lineTo(...p);g.stroke();pts.push(p)};
  cv.onpointerup=()=>{if(!pts)return;const p=pts;pts=null;const c=p.length>5?lassoCut(cur,p):null;paint();if(c){lassoOff();tip.textContent='Uitgeknipt. Niet goed? Tik op Hele foto en probeer het opnieuw.'}apply(c)};
  cv.onpointercancel=()=>{pts=null;paint()};
  const type=h('select',{},TYPES.map(t=>h('option',{value:t,selected:t===item.type},t))),name=h('input',{value:item.name||'',placeholder:'Bijvoorbeeld: zwarte blazer',maxLength:60}),
   link=h('input',{type:'url',value:item.link||'',placeholder:'https://'}),wish=h('input',{type:'checkbox',checked:!!item.wish});
  const fin=v=>{halt();delete dlg.dataset.lock;onClose=null;done(v)};dlg.dataset.lock=1;onClose=()=>{halt();delete dlg.dataset.lock;done('stop')};if(!item.id)auto();
  sheet(h('h2',{},title),cv,tip,h('div',{className:'row'},bWipe,bLasso,bReset),
   h('label',{className:'f'},'Soort',type),h('label',{className:'f'},'Naam (mag leeg)',name),h('label',{className:'c'},wish,'Heb ik nog niet (winkelrek)'),h('label',{className:'f'},'Link naar de winkel (mag leeg)',link),
   h('div',{className:'row between foot'},h('button',{type:'button',onclick:()=>fin('stop')},multi?'Stoppen':'Annuleren'),multi&&h('button',{type:'button',onclick:()=>fin('skip')},'Overslaan'),
    h('button',{type:'button',className:'primary',onclick:guard(async e=>{let l=link.value.trim();if(l&&!/^https?:\/\//i.test(l))l='https://'+l;if(l){try{new URL(l)}catch{toast('Deze link klopt niet.');return}}
     e.target.disabled=true;halt();try{const it={...item,id:item.id||uid(),at:item.at||Date.now(),type:type.value,name:name.value.trim(),link:l,wish:wish.checked,cutout,whole:!cutout&&whole,cutTry:!cutout&&none?2:0,img:changed?await(cutout?cutBlob(cur):toBlob(cur)):item.img};if(cutout&&changed&&hasOrig)await keepOrig(it.id,await toBlob(base));if(run&&!cutout&&!it.whole&&!none)running.set(it.id,run);await save('items',it);fin(it)}finally{e.target.disabled=false}})},'Bewaren')))})}
async function openItem(it){sheet(h('img',{className:'big',src:url(it.img),alt:it.name||it.type}),h('h2',{},it.name||it.type),h('p',{className:'mute'},it.type+(it.wish?', in het winkelrek':'')),itemLine(it)&&h('p',{className:'mute'},itemLine(it)),
  it.link&&h('p',{},h('a',{href:it.link,target:'_blank',rel:'noopener'},'Bekijk in de winkel')),
  h('div',{className:'row'},h('button',{className:'primary',onclick:()=>{shut();if(W.photo===undefined)W.photo=S.me;if(it.wish)setWant('shop',true);if(EXTRA[it.type])setWant(it.type,true);addLayer(it);show('maken')}},'Gebruik in setje'),aiOn()&&h('button',{onclick:()=>aiFrom('Wat past hier het beste bij?',[it.id])},ico('spark'),'Wat past hierbij?'),aiOn()&&it.wish&&h('button',{onclick:()=>aiFrom('Is dit een goede aankoop voor mij?',[it.id])},ico('tag'),'Goede aankoop?'),it.wish&&h('button',{onclick:guard(async()=>{await toRack(it,false);shut();show();toast('Hangt nu in je kast')})},ico('check'),'Heb ik nu'),
   h('button',{onclick:guard(async()=>{const o=S.photos.find(p=>p.of===it.id),c=await fileCanvas(it.img,1000);await itemForm(it,o?await fileCanvas(o.img,1000):c,'Aanpassen',false,c);shut();show('kast')})},'Aanpassen'),
   h('button',{className:'danger',onclick:guard(async()=>{if(await deleteItem(it)){shut();show('kast')}})},'Verwijderen')))}

/* ---------- schermen ---------- */
let tab='kast',shop=false,setCat='';
const chip=(t,on,fn)=>h('button',{className:'chip','aria-pressed':on,onclick:fn},t);
const addPick=()=>pick(guard(addFiles),{multiple:true});
const addBtn=()=>h('button',{className:'primary',onclick:addPick},ico('plus'),'Foto\'s toevoegen'),fab=()=>h('button',{className:'fab','aria-label':'Foto\'s toevoegen',onclick:addPick},ico('plus'));
function vKast(){if(!S.items.length)return[h('div',{className:'empty'},ico('hanger'),h('h2',{},'De kast is nog leeg'),h('p',{},'Kies foto\'s van kleding. Je mag er meerdere tegelijk kiezen en loopt ze daarna één voor één langs.'),h('div',{className:'row'},addBtn(),h('button',{onclick:doImport},'Kast openen uit bestand')))];
  const L=S.items.filter(i=>!!i.wish===shop),nw=S.items.filter(i=>i.wish).length;return[h('div',{className:'chips'},chip(`Mijn kast (${S.items.length-nw})`,!shop,()=>{shop=false;show()}),chip(`Winkelrek (${nw})`,shop,()=>{shop=true;show()})),fab(),hangNote(),
  !L.length&&h('div',{className:'empty'},ico('hanger'),h('h2',{},shop?'Het winkelrek is nog leeg':'Je kast is nog leeg'),h('p',{},shop?'Hier hangt kleding die je nog niet hebt. Voeg een foto of schermafbeelding uit een webshop toe, of sleep iets uit je kast hierheen.':'Alles hangt nu in het winkelrek.')),
  TYPES.map(t=>{const l=L.filter(i=>i.type===t);if(!l.length)return null;const sec=h('section',{className:'rail'},h('h3',{},t,h('span',{className:'mute'},l.length)),rail(t==='Schoenen'?'shelf':'',l.map(i=>card(i,openItem)),t+(shop?'-rek':'')));sec.dataset.drop=t;if(shop)sec.classList.add('rek');return sec}).filter(Boolean)].filter(Boolean)}

const W={id:null,layers:[],photo:undefined,sel:-1,type:'',name:'',cats:[]};
const reset=()=>Object.assign(W,{id:null,layers:[],photo:S.me,sel:-1,name:'',cats:[]});
function addLayer(it){W.layers=W.layers.filter(l=>l.item!==it.id&&!SWAP[it.type].includes(S.items.find(i=>i.id===l.item)?.type));const p=POS[it.type],l={item:it.id,x:p[0],y:p[1],w:p[2],r:0},rank=x=>Z.indexOf(S.items.find(i=>i.id===x.item).type);let i=W.layers.findIndex(x=>rank(x)>Z.indexOf(it.type));if(i<0)i=W.layers.length;W.layers.splice(i,0,l);W.sel=-1}
/* Wel of geen jasje en tasje: geldt voor dit setje en voor 'Verras me'. */
const EXTRA={Jas:'jasje',Tas:'tasje'},want={shop:true};try{want.shop=localStorage.getItem('kk-shop')!=='0'}catch{}
const usable=()=>S.items.filter(i=>want.shop||!i.wish);for(const t in EXTRA)try{want[t]=localStorage.getItem('kk-'+t)==='1'}catch{}
const setWant=(t,v)=>{want[t]=v;try{localStorage.setItem('kk-'+t,v?1:0)}catch{}};
const layerOf=t=>W.layers.find(l=>S.items.find(i=>i.id===l.item)?.type===t);
function extras(){if(!W.layers.length)return;for(const t in EXTRA){const has=layerOf(t);if(!want[t]&&has)W.layers=W.layers.filter(l=>l!==has);else if(want[t]&&!has&&(t==='Tas'||layerOf('Bovenstuk')||layerOf('Jurk'))){const l=usable().filter(i=>i.type===t);if(l.length)addLayer(l[Math.random()*l.length|0])}}W.sel=-1}
function surprise(){const own=usable(),r=t=>{const l=own.filter(i=>i.type===t);return l[Math.random()*l.length|0]};const dress=r('Jurk'),top=r('Bovenstuk'),bot=r('Onderstuk');
  const useDress=dress&&(!(top&&bot)||Math.random()<.35);W.layers=[];[...(useDress?[dress]:[top,bot]),r('Schoenen'),want.Tas&&r('Tas'),want.Jas&&r('Jas')].filter(Boolean).forEach(addLayer);
  // met winkelkleding: zorg dat er ook echt iets uit het winkelrek bij zit
  if(want.shop&&!W.layers.some(l=>own.find(i=>i.id===l.item).wish)){const kinds=W.layers.map(l=>own.find(i=>i.id===l.item).type),l=own.filter(i=>i.wish&&kinds.includes(i.type));if(l.length)addLayer(l[Math.random()*l.length|0])}W.sel=-1}
function vMaken(){W.layers=W.layers.filter(l=>S.items.some(i=>i.id===l.item));if(W.photo===undefined)W.photo=S.me;if(!S.items.length)return[h('div',{className:'empty'},ico('layers'),h('h2',{},'Eerst kleding nodig'),h('p',{},'Voeg een paar kledingstukken toe, daarna maak je hier setjes.'),addBtn())];
  const stage=h('div',{className:'stage'});stage.style.background=stageBg();const size=h('input',{type:'range',min:8,max:130,'aria-label':'Grootte'}),rot=h('input',{type:'range',min:-180,max:180,'aria-label':'Draaien'}),bar=h('div',{className:'bar'}),acts=h('div',{className:'bar'}),tools=h('div',{className:'tools'},h('span',{},'Grootte'),size,h('span',{},'Draai'),rot);let els=[];
  const place=i=>{const l=W.layers[i],e=els[i];Object.assign(e.style,{left:l.x*100+'%',top:l.y*100+'%',width:l.w*100+'%',transform:`translate(-50%,-50%) rotate(${l.r}deg)`})};
  const sync=()=>{const l=W.layers[W.sel];els.forEach((e,i)=>e.classList.toggle('sel',i===W.sel));size.disabled=rot.disabled=!l;if(l){size.value=l.w*100;rot.value=l.r}tools.hidden=bar.hidden=!l;acts.hidden=!!l};
  const draw=()=>{const ph=S.photos.find(p=>p.id===W.photo),old=new Map(els.map(e=>[e.dataset.id,[e.style.left,e.style.top,e.style.width]]));els=W.layers.map(l=>h('img',{className:'l',src:layerLook(l,S.items.find(i=>i.id===l.item)).url,alt:'',draggable:false}));
   stage.replaceChildren(...(ph?[h('img',{className:'me',src:url(ph.img),alt:'Jouw foto'})]:[]),...els,...(els.length?[]:[h('div',{className:'hint'},ph?'':'Tik hieronder op kleding om te beginnen')]));els.forEach((e,i)=>{e.dataset.id=W.layers[i].item;place(i);if(CALM.matches)return;
    // bekende kleding schuift naar zijn nieuwe plek, nieuwe kleding valt zacht naar binnen
    const o=old.get(e.dataset.id);if(o){if(o[0]!==e.style.left||o[1]!==e.style.top||o[2]!==e.style.width)e.animate([{left:o[0],top:o[1],width:o[2]},{left:e.style.left,top:e.style.top,width:e.style.width}],{duration:480,easing:'cubic-bezier(.3,1.25,.5,1)'})}
    else e.animate([{translate:'0 -54px',rotate:'-6deg',opacity:0},{translate:'0 7px',rotate:'2.5deg',opacity:1,offset:.55},{translate:'0 -2px',rotate:'-1deg',offset:.8},{translate:'0 0',rotate:'0deg'}],{duration:640,delay:i*80,fill:'backwards',easing:'ease-out'})});sync()};
  const fit=async()=>{const L=W.layers,slow=setTimeout(()=>{if(L===W.layers&&stage.isConnected)draw()},500);try{await Promise.all(L.map(l=>model(S.items.find(i=>i.id===l.item))));await arrange(L,W.photo)}catch(e){console.warn(e)}clearTimeout(slow);if(L===W.layers&&stage.isConnected)draw()};
  const tuckBtn=()=>{const g=t=>W.layers.find(l=>S.items.find(i=>i.id===l.item)?.type===t),t=g('Bovenstuk'),b=g('Onderstuk');if(!t||!b){toast('Kies eerst een bovenstuk en een onderstuk.');return}const was=!!t.tk;t.out=was?1:0;t.man=b.man=0;fit().then(()=>{if(!was&&!t.tk)toast('Dit bovenstuk kan niet worden ingestopt.')})};
  const optBox=h('div',{className:'chips opts'}),opts=()=>{const l=Object.keys(EXTRA).filter(t=>usable().some(i=>i.type===t));const rek=S.items.some(i=>i.wish);optBox.hidden=!l.length&&!rek;optBox.replaceChildren(...(rek?[chip(want.shop?'Met winkelrek':'Alleen eigen kleding',want.shop,()=>{setWant('shop',!want.shop);if(!want.shop){const n=W.layers.length;W.layers=W.layers.filter(l=>!S.items.find(i=>i.id===l.item)?.wish);if(W.layers.length<n)toast('Winkelkleding is uit het setje gehaald');W.sel=-1}extras();opts();fill();fit()})]:[]),...l.map(t=>chip((want[t]?'Met ':'Zonder ')+EXTRA[t],want[t],()=>{setWant(t,!want[t]);extras();opts();fit()})))};
  if(W.layers.length)for(const t in EXTRA)want[t]=!!layerOf(t);if(W.layers.some(l=>S.items.find(i=>i.id===l.item)?.wish))want.shop=true;opts();
  // zelf verschuiven: laat weer het hele bovenstuk zien, ook wat onder het jasje zat
  const loose=()=>{W.layers.forEach((l,i)=>{if(l.un){delete l.un;els[i].src=layerLook(l,S.items.find(x=>x.id===l.item)).url}})};
  const move=d=>{const j=W.sel+d;if(j<0||j>=W.layers.length)return;const[l]=W.layers.splice(W.sel,1);W.layers.splice(j,0,l);W.sel=j;draw()};
  size.oninput=()=>{W.layers[W.sel].w=size.value/100;W.layers[W.sel].man=1;place(W.sel)};rot.oninput=()=>{W.layers[W.sel].r=Math.abs(rot.value)<4?0:+rot.value;W.layers[W.sel].man=1;place(W.sel)};
  // slepen met één vinger, vergroten en draaien met twee
  const P=new Map;let st=null;const start=()=>{const l=W.layers[W.sel];if(!l||!P.size){st=null;return}const[a,b]=[...P.values()];st={l,x:l.x,y:l.y,w:l.w,r:l.r,a:{...a},b:b&&{...b}}};
  const geo=(a,b)=>[Math.hypot(b.x-a.x,b.y-a.y),Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI];
  stage.onpointerdown=e=>{e.preventDefault();stage.setPointerCapture(e.pointerId);if(!P.size){els.forEach(x=>x.getAnimations().forEach(a=>a.finish()));W.sel=els.indexOf(e.target);els[W.sel]?.classList.add('held');sync()}if(P.size<2)P.set(e.pointerId,{x:e.clientX,y:e.clientY});start()};
  stage.onpointermove=e=>{if(!P.has(e.pointerId))return;P.set(e.pointerId,{x:e.clientX,y:e.clientY});if(!st)return;const prevX=st.px??e.clientX;st.px=e.clientX;if(P.size<2&&els[W.sel]&&!CALM.matches)els[W.sel].style.rotate=Math.max(-7,Math.min(7,(e.clientX-prevX)*.8))+'deg';const R=stage.getBoundingClientRect(),[a,b]=[...P.values()],c=b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2}:a,c0=st.b?{x:(st.a.x+st.b.x)/2,y:(st.a.y+st.b.y)/2}:st.a;
   if(!st.l.man&&!b&&Math.hypot(a.x-st.a.x,a.y-st.a.y)<4)return;st.l.man=1;loose();st.l.x=Math.min(1,Math.max(0,st.x+(c.x-c0.x)/R.width));st.l.y=Math.min(1,Math.max(0,st.y+(c.y-c0.y)/R.height));
   if(b&&st.b){const[d,g]=geo(a,b),[d0,g0]=geo(st.a,st.b);st.l.w=Math.min(1.3,Math.max(.08,st.w*d/Math.max(d0,1)));st.l.r=((st.r+g-g0+540)%360+360)%360-180}place(W.sel);sync()};
  stage.onpointerup=stage.onpointercancel=e=>{P.delete(e.pointerId);if(!P.size)els.forEach(x=>{x.classList.remove('held');x.style.rotate=''});start()};
  bar.append(h('button',{onclick:()=>move(1)},ico('up'),'Naar voren'),h('button',{onclick:()=>move(-1)},ico('down'),'Naar achter'),h('button',{onclick:()=>{const t=S.items.find(i=>i.id===W.layers[W.sel].item)?.type;W.layers.splice(W.sel,1);W.sel=-1;if(EXTRA[t]){setWant(t,false);opts()}fit()}},ico('trash'),'Weghalen'),h('button',{onclick:()=>{W.sel=-1;sync()}},ico('check'),'Klaar'));
  acts.append(h('button',{className:'lead',onclick:()=>{surprise();fit()}},ico('spark'),'Verras me'),h('button',{onclick:()=>{W.layers.forEach(l=>l.man=0);fit()}},ico('magic'),'Aansluiten'),h('button',{onclick:tuckBtn},ico('hanger'),'Instoppen'),h('button',{onclick:()=>{if(S.me){W.photo=W.photo?null:S.me;fit()}else openMe()}},ico('user'),'Foto'),h('button',{onclick:()=>{if(!W.layers.length||confirm('Opnieuw beginnen? Wat je nu hebt neergelegd verdwijnt.')){reset();show()}}},ico('trash'),'Leeg'));
  const railWrap=rail('mini',[],'maken'),railBox=railWrap.firstChild,chips=h('div',{className:'chips',style:'padding-bottom:4px'});
  const fill=()=>{const l=usable().filter(i=>!W.type||i.type===W.type);railBox.replaceChildren(...l.map(i=>card(i,x=>{addLayer(x);if(EXTRA[x.type])setWant(x.type,true);extras();opts();fit()},true)));requestAnimationFrame(railBox.upd);chips.replaceChildren(...['',...TYPES.filter(t=>usable().some(i=>i.type===t))].map(t=>chip(t||'Alles',W.type===t,()=>{W.type=t;railBox.scrollLeft=0;fill()})))};
  fill();W.layers.some(l=>!l.man)&&!W.id?fit():(draw(),Promise.all(W.layers.map(l=>model(S.items.find(i=>i.id===l.item)))).then(()=>stage.isConnected&&draw()));return[stage,h('div',{className:'panel'},tools,bar,acts),optBox,chips,railWrap,h('button',{className:'primary wide',onclick:()=>W.layers.length?saveSet():toast('Leg eerst kleding neer.')},W.id?'Setje bijwerken':'Setje bewaren')]}
const beat=()=>{if(!CALM.matches)$('nav [data-tab=setjes] svg')?.animate([{scale:1},{scale:1.5},{scale:.9},{scale:1.25},{scale:1}],{duration:800})};
function saveSet(){const name=h('input',{value:W.name,maxLength:60,placeholder:'Bijvoorbeeld: borrel vrijdag'}),sel=new Set(W.cats);
  sheet(h('h2',{},W.id?'Setje bijwerken':'Setje bewaren'),h('label',{className:'f'},'Naam (mag leeg)',name),h('h3',{},'Categorieën'),catChips(sel),h('div',{className:'row between'},h('button',{onclick:shut},'Annuleren'),h('button',{className:'primary',onclick:guard(async()=>{
   const old=S.sets.find(s=>s.id===W.id),s={id:W.id||uid(),at:old?old.at:Date.now(),name:name.value.trim(),cats:[...sel],v:SHAPE,photo:W.photo||null,layers:W.layers.map(l=>({...l}))};s.thumb=await renderSet(s);const ids=x=>x.layers.map(l=>l.item).sort().join();if(old&&worn(old)&&ids(old)!==ids(s)&&confirm('De gedragen foto hoort bij de vorige kleding. Die foto verwijderen?'))await dropWorn(old);s.days=S.sets.find(x=>x.id===s.id)?.days||[];await save('sets',s);reset();shut();setCat='';setView='lijst';show('setjes');toast('Setje bewaard');beat()})},'Bewaren')))}
function vSetjes(){if(!S.sets.length)return[h('div',{className:'empty'},ico('heart'),h('h2',{},'Nog geen setjes'),h('p',{},'Combineer kleding bij Maken en bewaar wat je leuk vindt.'),h('button',{className:'primary',onclick:()=>show('maken')},'Setje maken'))];if(setView==='agenda')return vAgenda();if(setView==='inzicht')return vInzicht();
  const L=S.sets.filter(s=>!setCat||s.cats.includes(setCat));return[viewChips(),h('div',{className:'chips'},['',...S.cats.filter(c=>S.sets.some(s=>s.cats.includes(c)))].map(c=>chip(c||'Alles',setCat===c,()=>{setCat=c;show()}))),
  h('div',{className:'grid'},L.map(s=>h('button',{className:'set',onclick:()=>openSet(s)},h('img',{src:url(cover(s)),alt:'',loading:'lazy'}),h('div',{},s.name||'Setje',h('div',{className:'mute',style:'padding:0;font-weight:400'},s.cats.join(', '))))))]}
function openSet(s,flat){const w=worn(s),big=w&&!flat?w.img:s.thumb;const its=s.layers.map(l=>S.items.find(i=>i.id===l.item)).filter(Boolean),links=its.filter(i=>i.link);
  sheet(h('img',{className:'big',src:url(big),alt:s.name||'Setje'}),w&&h('div',{className:'chips',style:'justify-content:center'},chip('Gedragen',!flat,()=>openSet(s)),chip('Losse kleding',!!flat,()=>openSet(s,true))),h('h2',{style:'margin-top:12px'},s.name||'Setje'),s.cats.length&&h('p',{className:'mute'},s.cats.join(', ')),wornLine(s)&&h('p',{className:'mute'},wornLine(s)),
   links.map(i=>h('p',{},h('a',{href:i.link,target:'_blank',rel:'noopener'},(i.name||i.type)+' in de winkel'))),
   h('button',{className:w?'wide':'primary wide',style:'margin:4px 0 10px',onclick:guard(()=>openWear(s))},ico('spark'),w?'Opnieuw laten dragen':'Laat dragen'),h('button',{className:'wide',style:'margin:0 0 10px',onclick:()=>planSet(s)},ico('cal'),'In de kalender zetten'),
   aiOn()&&its.length>0&&h('button',{className:'wide',style:'margin:0 0 10px',onclick:()=>aiFrom('Wat vind je van dit setje, en hoe maak ik het completer?',its.map(i=>i.id))},ico('spark'),'Vraag advies over dit setje'),
   h('div',{className:'row'},h('button',{onclick:()=>shareFile(new File([big],'setje.jpg',{type:'image/jpeg'}),[s.name||'Setje uit mijn kledingkast',...links.map(i=>`${i.name||i.type}: ${i.link}`)].join('\n'))},'Delen'),
    h('button',{onclick:()=>{Object.assign(W,{id:s.id,layers:s.layers.map(l=>({...l})),photo:s.photo,sel:-1,name:s.name,cats:s.cats});shut();show('maken')}},'Aanpassen'),
    h('button',{className:'danger',onclick:guard(async()=>{if(!confirm(daysOf(s).length?'Dit setje verwijderen? Het verdwijnt ook uit je kalender.':'Dit setje verwijderen?'))return;await dropWorn(s);await remove('sets',s.id);if(W.id===s.id)reset();if(!S.sets.some(x=>x.cats.includes(setCat)))setCat='';shut();show()})},'Verwijderen')))}
async function shareFile(f,text){if(navigator.canShare&&navigator.canShare({files:[f]})){try{await navigator.share(text?{files:[f],text}:{files:[f]});return}catch(e){if(e.name==='AbortError')return}}
  h('a',{href:url(f),download:f.name}).click();toast('Bestand gedownload')}

/* ---------- eigen foto en reservekopie ---------- */
function openMe(){const g=h('div',{className:'grid',style:'grid-template-columns:repeat(3,1fr)'},S.photos.filter(p=>!p.of).map(p=>h('div',{},h('button',{className:'set',style:p.id===S.me?'outline:3px solid var(--plum)':'','aria-label':'Kies deze foto',onclick:guard(async()=>{await setMeta('me',p.id);W.photo=p.id;openMe();show()})},h('img',{src:url(p.img),alt:''})),
   h('button',{className:'ghost danger',onclick:guard(async()=>{if(!confirm('Deze foto verwijderen? Bewaarde setjes houden hun plaatje.'))return;await remove('photos',p.id);if(S.me===p.id)await setMeta('me',S.photos.find(x=>!x.of)?.id||null);if(W.photo===p.id)W.photo=S.me;openMe();show()})},'Verwijder'))));
  sheet(h('h2',{},'Mijn foto'),h('p',{className:'mute'},'Kies een foto van top tot teen, recht van voren. '+(CLOUD?'Andere accounts in deze app zien je foto niet.':'De foto blijft op dit toestel.')),g,
   h('button',{className:'primary',onclick:()=>pick(guard(async f=>{let c;try{c=await fileCanvas(f[0],1400)}catch{toast('Deze foto kan niet worden geopend.');return}const p={id:uid(),at:Date.now(),img:await toBlob(c)};await save('photos',p);await setMeta('me',p.id);W.photo=p.id;openMe();show()}))},'Foto toevoegen'),
   h('h2',{style:'margin-top:28px'},'Kast in een bestand'),h('p',{className:'mute'},(CLOUD?'':'Alles staat alleen op dit toestel. ')+'Bewaar af en toe een kopie, of geef de kast door aan een andere telefoon. Het bestand bevat ook je eigen foto\'s.'),
   h('div',{className:'row'},h('button',{onclick:guard(doExport)},'Kopie maken'),h('button',{onclick:doImport},'Kast openen uit bestand')),accountBox(),h('div',{className:'row between',style:'margin-top:20px'},h('span'),h('button',{onclick:shut},'Sluiten')))}
const b64=b=>new Promise((ok,no)=>{const r=new FileReader;r.onload=()=>ok(r.result);r.onerror=()=>no(r.error);r.readAsDataURL(b)});
function unb64(s){const m=/^data:(image\/(?:png|jpeg|webp));base64,(.*)$/.exec(s);if(!m)throw new Error('beeld');const b=atob(m[2]),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return new Blob([u],{type:m[1]})}
// één regel per onderdeel, zodat ook een grote kast in het geheugen past
async function doExport(){toast('Kopie wordt gemaakt');const parts=[JSON.stringify({kledingkast:1,cats:S.cats,me:S.me,stijl:S.stijl})+'\n'];
  for(const s of['items','photos','sets'])for(const v of S[s]){const k=s==='sets'?'thumb':'img';parts.push(new Blob([JSON.stringify({s,v:{...strip(v),[k]:await b64(v[k])}})+'\n']))}
  const f=new File(parts,`kledingkast-${new Date().toISOString().slice(0,10)}.txt`,{type:'text/plain'});
  sheet(h('h2',{},'De kopie is klaar'),h('p',{},`${S.items.length} kledingstukken en ${S.sets.length} setjes, ${(f.size/1e6).toFixed(1)} MB.`),h('div',{className:'row'},h('button',{className:'primary',onclick:()=>shareFile(f)},'Bewaren of versturen'),h('button',{onclick:shut},'Sluiten')))}
function doImport(){pick(guard(async([f])=>{toast('Kast wordt geopend');const rd=f.stream().getReader(),dec=new TextDecoder;let buf='',head=null,n=0;
  const line=async t=>{if(!t)return;const o=JSON.parse(t);if(!head){if(o.kledingkast!==1)throw new Error('formaat');head=o;return}if(!['items','photos','sets'].includes(o.s))return;const k=o.s==='sets'?'thumb':'img';o.v=strip(o.v);o.v[k]=unb64(o.v[k]);delete S.del[o.v.id];if(o.s==='items'){if(!TYPES.includes(o.v.type))o.v.type='Accessoire';if(!/^https?:\/\//i.test(o.v.link||''))o.v.link='';n++}await save(o.s,o.v)};
  try{for(;;){const{done,value}=await rd.read();buf+=done?dec.decode():dec.decode(value,{stream:true});const l=buf.split('\n');buf=l.pop();for(const x of l)await line(x);if(done){await line(buf);break}}if(!head)throw new Error('leeg')}
  catch(e){if(e.name==='QuotaExceededError')throw e;console.error(e);show();toast(n?`Het bestand is beschadigd. ${n} kledingstukken zijn wel geopend.`:'Dit is geen kledingkastbestand.');return}
  await setMeta('cats',[...new Set([...S.cats,...head.cats])]);if(!S.me&&head.me)await setMeta('me',head.me);if(!S.stijl&&typeof head.stijl==='string'&&head.stijl)await setMeta('stijl',head.stijl);reset();shut();show('kast');toast(`${n} kledingstukken geopend`)}),{accept:'.txt,text/plain'})}

const V={kast:vKast,maken:vMaken,setjes:vSetjes,advies:vAdvies},T={kast:'Kledingkast',maken:'Setje maken',setjes:'Setjes',advies:'Fashion assistent'};
const aantal=(n,a,b)=>n?n+' '+(n===1?a:b):'';
const SUB={kast:()=>{const n=S.items.filter(i=>!!i.wish===shop).length;return shop?(aantal(n,'kledingstuk','kledingstukken')||'Kleding')+' die je nog niet hebt':aantal(n,'kledingstuk','kledingstukken')},maken:()=>W.id?'Je past een bewaard setje aan':'Sleep, vergroot en combineer',setjes:()=>aantal(S.sets.length,'setje','setjes')+(S.sets.length?' bewaard':''),advies:()=>'Advies met jouw eigen kleding'};
let drawn=false;
function show(t=tab){const same=t===tab;tab=t;$('#title').textContent=t==='kast'&&shop?'Winkelrek':T[t];$('#sub').textContent=SUB[t]();const me=S.photos.find(p=>p.id===S.me);$('#btnMe').replaceChildren(me?h('img',{src:url(me.img),alt:''}):ico('user'));if(!same||!drawn){drawn=true;const m=$('#main');m.classList.remove('in');void m.offsetWidth;m.classList.add('in')}$('#main').replaceChildren(...V[t]().flat().filter(Boolean));document.querySelectorAll('nav button').forEach(b=>b.dataset.tab===t?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));if(!same)scrollTo(0,0)}
document.querySelectorAll('nav button').forEach(b=>{b.prepend(ico(b.dataset.i))});document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>show(b.dataset.tab));$('#btnMe').onclick=openMe;
(async()=>{try{db=await openDb();await load();navigator.storage?.persist?.()}catch(e){console.error(e);db=null;toast('Dit is een voorbeeld: hier wordt niets bewaard.')}if(CLOUD&&!sess)loginScreen();else{chrome(true);show();sync();aiCheck()}setTimeout(upgradeSets,4000);setTimeout(repair,9000)
  if('serviceWorker'in navigator&&location.protocol==='https:'){const had=!!navigator.serviceWorker.controller;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!had)return;if(!dlg.open&&!W.layers.length)location.reload();else toast('Er is een nieuwe versie. Sluit de app en open hem opnieuw.')});navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(r=>document.addEventListener('visibilitychange',()=>{if(!document.hidden)r.update().catch(()=>{})})).catch(()=>{})}})();
