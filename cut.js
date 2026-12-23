'use strict';
/* Automatisch uitknippen en setjes laten aansluiten. */
const N=320;let wk=null,wid=0,cutProgress=null;const wait=new Map;
/* Voor wit op wit: haal schaduw eruit, versterk het contrast en keer de kleuren om. */
function boost(px,R=35,hiP=.98){const n=N*N,L=new Float32Array(n);for(let i=0;i<n;i++)L[i]=(px[i*4]+px[i*4+1]+px[i*4+2])/3;const cl=v=>v<0?0:v>=N?N-1:v;
  for(let k=0;k<3;k++)for(const[a,b]of[[1,N],[N,1]])for(let j=0;j<N;j++){const o=j*b,l=new Float32Array(N);let s=0;for(let x=-R;x<=R;x++)s+=L[o+cl(x)*a];for(let x=0;x<N;x++){l[x]=s/(2*R+1);s+=L[o+cl(x+R+1)*a]-L[o+cl(x-R)*a]}for(let x=0;x<N;x++)L[o+x*a]=l[x]}
  for(let c=0;c<3;c++){const v=new Float32Array(n);for(let i=0;i<n;i++)v[i]=Math.min(255,px[i*4+c]/Math.max(1,L[i])*150);const s=v.slice().sort(),lo=s[n*.02|0],hi=s[n*hiP|0];for(let i=0;i<n;i++)px[i*4+c]=255-(v[i]-lo)/Math.max(1,hi-lo)*255}return px}
function mask(c,strong){if(!wk){wk=new Worker('cut-worker.js',{type:'module'});
    wk.onmessage=({data:d})=>{if(d.progress!=null){cutProgress&&cutProgress(d.progress);return}const w=wait.get(d.id);wait.delete(d.id);d.error?w.no(new Error(d.error)):w.ok(d.m)};
    wk.onerror=e=>{const l=[...wait.values()];wait.clear();wk=null;l.forEach(w=>w.no(new Error(e.message||'worker')))}}
  const s=h('canvas',{width:N,height:N}),g=s.getContext('2d',{willReadFrequently:true});g.fillStyle='#fff';g.fillRect(0,0,N,N);g.imageSmoothingQuality='high';g.drawImage(c,0,0,N,N);
  let px=g.getImageData(0,0,N,N).data;if(strong)px=boost(px);const id=++wid;return new Promise((ok,no)=>{wait.set(id,{ok,no});wk.postMessage({id,px},[px.buffer])})}
/* Houd het grootste vlak over (en stukken die daar minstens 8% van zijn, zoals een tweede schoen). */
function clean(m){const L=new Int32Array(N*N),q=new Int32Array(N*N),sz=[0];for(let i=0;i<N*N;i++){if(L[i]||m[i]<.4)continue;const l=sz.length;let a=0,b=0;q[b++]=i;L[i]=l;
    while(a<b){const p=q[a++],x=p%N;for(const n of[x?p-1:-1,x<N-1?p+1:-1,p-N,p+N])if(n>=0&&n<N*N&&!L[n]&&m[n]>=.4){L[n]=l;q[b++]=n}}sz.push(b)}
  const mx=Math.max(...sz),keep=sz.map(s=>s>mx*.08);keep[0]=true;let n=0,x1=N,y1=N,x2=-1,y2=-1;for(let i=0;i<N*N;i++){if(!keep[L[i]])m[i]=0;else if(m[i]>=.5){n++;const x=i%N,y=i/N|0;if(x<x1)x1=x;if(x>x2)x2=x;if(y<y1)y1=y;if(y>y2)y2=y}}
  // vul gaatjes tot 2% van het vlak: dat is bijna altijd stof die op de achtergrond lijkt
  const V=new Uint8Array(N*N);for(let i=0;i<N*N;i++){if(V[i]||m[i]>=.5)continue;let a=0,b=0,edge=false;q[b++]=i;V[i]=1;while(a<b){const p=q[a++],x=p%N;if(!x||x===N-1||p<N||p>=N*(N-1))edge=true;for(const k of[p-1,p+1,p-N,p+N])if(k>=0&&k<N*N&&Math.abs(k%N-x)<2&&!V[k]&&m[k]<.5){V[k]=1;q[b++]=k}}if(!edge&&b<n*.02)for(let k=0;k<b;k++)m[q[k]]=1}
  return{m,part:n/(N*N),box:[x1/N,y1/N,(x2+1)/N,(y2+1)/N]}}
function applyMask(src,m){const w=src.width,H=src.height,a=h('canvas',{width:N,height:N}),ag=a.getContext('2d'),im=ag.createImageData(N,N);for(let i=0;i<N*N;i++)im.data[i*4+3]=m[i]*255;ag.putImageData(im,0,0);
  const c=h('canvas',{width:w,height:H}),g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';g.drawImage(a,0,0,w,H);const A=g.getImageData(0,0,w,H).data;g.clearRect(0,0,w,H);g.drawImage(src,0,0);const o=g.getImageData(0,0,w,H),d=o.data;
  for(let i=3;i<d.length;i+=4){let t=Math.min(1,Math.max(0,(A[i]/255-.42)/.36));d[i]=d[i]*t*t*(3-2*t)}g.putImageData(o,0,0);return trim(c)}
/* Eerst grof zoeken, daarna ingezoomd op het kledingstuk voor scherpere randen. Geeft null als er niets is gevonden. */
async function autoCut(src){const r=await findCut(src);return r&&applyMask(r.c,mend(r.c,r.m))}
/* Wit met strepen op een effen achtergrond: het model laat dan stroken weg. Alles wat niet via de achtergrond bereikbaar is en
   binnen de vorm (of het spiegelbeeld ervan) valt, hoort er weer bij. Doet alleen iets als de vorm echt rafelig is. */
function spread(m,r,grow){let a=m;for(const[s,t]of[[1,N],[N,1]]){const o=new Uint8Array(N*N);for(let j=0;j<N;j++)for(let i=0;i<N;i++){let v=grow?0:1;for(let k=Math.max(0,i-r);k<=Math.min(N-1,i+r);k++)if(!!a[j*t+k*s]===grow){v=grow?1:0;break}o[j*t+i*s]=v}a=o}return a}
const close=(m,r)=>spread(spread(m,r,true),r,false);
function mend(c,m){const A=Uint8Array.from(m,v=>v>=.5?1:0);let n=0,x1=N,x2=0;for(let i=0;i<N*N;i++)if(A[i]){n++;const x=i%N;if(x<x1)x1=x;if(x>x2)x2=x}
  const C=close(A,7);let add=0;for(let i=0;i<N*N;i++)add+=C[i]-A[i];if(add<n*.05)return m;
  const s=h('canvas',{width:N,height:N}),g=s.getContext('2d',{willReadFrequently:true});g.fillStyle='#fff';g.fillRect(0,0,N,N);g.imageSmoothingQuality='high';g.drawImage(c,0,0,N,N);const d=g.getImageData(0,0,N,N).data;
  const E=[];for(let i=0;i<N;i++)for(const p of[i,(N-1)*N+i,i*N,i*N+N-1])if(!A[p])E.push(p);if(E.length<N)return m;const bg=[0,1,2].map(k=>{const l=E.map(p=>d[p*4+k]).sort((a,b)=>a-b);return l[l.length>>1]}),off=p=>Math.max(...[0,1,2].map(k=>Math.abs(d[p*4+k]-bg[k])));
  const wild=E.filter(p=>off(p)>10).length;if(wild>E.length*.12)return m; // geen effen achtergrond
  const F=new Uint8Array(N*N),q=E.filter(p=>off(p)<=3);q.forEach(p=>F[p]=1);for(let a=0;a<q.length;a++){const p=q[a],x=p%N;for(const k of[x?p-1:-1,x<N-1?p+1:-1,p-N,p+N])if(k>=0&&k<N*N&&!F[k]&&off(k)<=3){F[k]=1;q.push(k)}}
  // as van het kledingstuk: het midden van de vorm in de bovenste helft is het betrouwbaarst
  let best=(x1+x2)/2,score=-1;for(let ax=Math.round(N*.35)*2;ax<=N*1.3;ax++){let k=0;for(let i=0;i<N*N;i+=3)if(A[i]){const x=ax-i%N;if(x>=0&&x<N&&A[i-i%N+x])k++}if(k>score){score=k;best=ax/2}}
  const M=new Uint8Array(N*N);for(let i=0;i<N*N;i++){const x=Math.round(2*best-i%N);M[i]=A[i]||(x>=0&&x<N&&A[i-i%N+x])?1:0}
  const Z=spread(close(M,9),2,true),core=close(M,7),O=new Uint8Array(N*N);for(let i=0;i<N*N;i++)O[i]=A[i]||Z[i]&&!F[i]||0;
  const P=close(O,5),o=new Float32Array(N*N);for(let i=0;i<N*N;i++)o[i]=P[i]&&(O[i]||core[i])?Math.max(m[i],1):m[i];return clean(o).m}
async function findCut(src){let a=clean(await mask(src));if(a.part<.03){const b=clean((await mask(src,true)).map(v=>Math.min(1,v*1.3)));if(b.part>=.06&&b.part<.85)return{c:src,m:b.m}}if(a.part<.015)return null;const[x1,y1,x2,y2]=a.box,mx=(x2-x1)*.08,my=(y2-y1)*.08,X=Math.max(0,x1-mx),Y=Math.max(0,y1-my),W2=Math.min(1,x2+mx)-X,H2=Math.min(1,y2+my)-Y;
  if(W2*H2<.8){const c=h('canvas',{width:Math.round(W2*src.width),height:Math.round(H2*src.height)});c.getContext('2d').drawImage(src,-X*src.width,-Y*src.height);const b=clean(await mask(c)),r=b.part*W2*H2/a.part;if(r>.75&&r<1.35)return{c,m:b.m}}
  return{c:src,m:a.m}}

/* ---------- maten uit de uitgeknipte vorm ---------- */
const sizes=new WeakMap;
async function measure(it){return gauge((await model(it)).img,it)}
function gauge(i,it){if(sizes.has(i))return sizes.get(i);const w=120,H=Math.max(8,Math.round(w*(i.naturalHeight||i.height)/(i.naturalWidth||i.width))),c=h('canvas',{width:w,height:H}),g=c.getContext('2d',{willReadFrequently:true});g.drawImage(i,0,0,w,H);const d=g.getImageData(0,0,w,H).data,on=(x,y)=>d[(y*w+x)*4+3]>110;
  let n=0,sx=0;for(let y=0;y<H;y++)for(let x=0;x<w;x++)if(on(x,y)){n++;sx+=x}const cx=Math.round(sx/Math.max(1,n));
  const ext=y=>{let a=-1,b=-1;for(let x=0;x<w;x++)if(on(x,y)){if(a<0)a=x;b=x}return a<0?null:[a,b+1]},run=y=>{if(!on(cx,y))return ext(y);let a=cx,b=cx;while(a>0&&on(a-1,y))a--;while(b<w-1&&on(b+1,y))b++;return[a,b+1]};
  const med=(f,p,q)=>{const l=[];for(let y=Math.floor(p*H);y<Math.min(H,Math.max(q*H,p*H+1));y++){const r=f(y);r&&l.push(r)}l.sort((a,b)=>a[1]-a[0]-b[1]+b[0]);return l[l.length>>1]};
  let r=null;const solid=n>w*H*.985;if(!solid&&n)r=it.type==='Onderstuk'?med(ext,.08*w/H,.15*w/H):it.type==='Jurk'?(()=>{let m=null;for(let y=Math.floor(H*.2);y<H*.5;y++){const e=run(y);if(e&&(!m||e[1]-e[0]<m[1]-m[0]))m=e}return m})():med(run,.6,.9);
  let hem=1,t0=null;if(!solid&&(it.type==='Bovenstuk'||it.type==='Jas')){let y=H-1;while(y>0&&!on(cx,y))y--;hem=(y+1)/H;
    // mouwen tegen het lijf: dan is de gemeten breedte lijf plus mouwen
    if(r&&(r[1]-r[0])/w>.78&&(hem<.96||it.type==='Jas'))t0=.62}
  const o={hem,long:!!t0||hem<.96,a:H/w,t:t0||(r?Math.max(.15,(r[1]-r[0])/w):null),c:r?(r[0]+r[1])/2/w:.5};sizes.set(i,o);return o}
/* Doelmaat in centimeters van een plat neergelegd kledingstuk, met grenzen voor de lengte. */
const WAIST=43,FIT={Bovenstuk:[42,36,66,.6],Jas:[54,48,125,.6],Jurk:[37,75,138,.5],Onderstuk:[35,27,94,.55]},WIDE={Schoenen:27,Tas:28,Accessoire:20};
/* Met lange mouwen ernaast is de breedte met mouwen de beste maat. */
const LONGW=57,LONGHEM=53;
/* Plat gefotografeerde lange broeken lijken in een setje te lang: iets korter oogt zoals gedragen. */
const LEGS=92;
async function garment(it){const m=await measure(it),f=FIT[it.type];if(it.type==='Bovenstuk'&&m.long){const w=LONGW,hh=Math.min(80,w*m.a);return{w,h:hh,long:true,waist:w*.6,hem:hh*(m.hem||1),dx:(.5-m.c)*w}}let w=f?f[0]/(m.t||f[3]):WIDE[it.type],hh=w*m.a;if(f){const k=Math.min(f[2],Math.max(f[1],hh))/hh;w*=k;hh*=k}if(it.type==='Accessoire'&&hh>28){w*=28/hh;hh=28}if(it.type==='Tas'&&hh>45){w*=45/hh;hh=45}return{w,h:hh,long:m.long,waist:w*(m.t||.55),hem:hh*(m.hem||1),dx:(.5-m.c)*w}}
async function bodyOf(ph){if(ph.body)return ph.body;try{const c=await fileCanvas(ph.img,900),b=clean(await mask(c)),[x1,y1,x2,y2]=b.box;if(b.part<.03||y2-y1<.4)return null;let s=0,n=0;for(let y=Math.floor((y1+(y2-y1)*.2)*N);y<(y1+(y2-y1)*.5)*N;y++)for(let x=0;x<N;x++)if(b.m[y*N+x]>.5){s+=x;n++}
    const body={x:n?s/n/N:(x1+x2)/2,y:y1,h:y2-y1,r:c.height/c.width};const cur=S.photos.find(p=>p.id===ph.id);if(cur){cur.body=body;await save('photos',cur)}return body}catch(e){console.warn(e);return null}}
/* Legt alles wat niet met de hand is verschoven op zijn plek. Maten in cm, 0 = schouders. */
async function arrange(layers,photoId){const L=[];for(const l of layers){const it=S.items.find(i=>i.id===l.item);if(it)L.push({l,it,...await garment(it)})}
  const get=t=>L.find(o=>o.it.type===t),top=get('Bovenstuk')||get('Jurk'),ph=S.photos.find(p=>p.id===photoId);let u,ox=.5,oy,feet=null;
  if(ph){const b=await bodyOf(ph)||{x:.5,y:.06,h:.88,r:4/3},k=Math.max(1,(4/3)/b.r),ih=b.r*k,H=b.h*ih;u=H/168;ox=.5+(b.x-.5)*k;const y0=(4/3-ih)/2+b.y*ih;oy=y0+H*.155;feet=(y0+H-oy)/u}
  // Instoppen: het bovenstuk loopt taps toe naar de taille en verdwijnt achter de band. Lange mouwen kunnen dat niet.
  const low=get('Onderstuk');for(const o of L){delete o.l.tk;if(o===top&&o.it.type==='Bovenstuk'&&low&&o.it.cutout&&low.it.cutout&&!o.long&&!o.l.out&&o.h>WAIST+3&&!o.l.man&&!low.l.man){const cut=Math.min(o.h,WAIST+6);o.l.tk=[WAIST/o.h,cut/o.h,low.waist/o.w].map(x=>+x.toFixed(4));o.h=o.hem=cut}}
  // Jasje: open gedragen, om het bovenstuk of de jurk heen
  const jas=get('Jas'),base=get('Bovenstuk')||get('Jurk');for(const o of L)if(!o.l.man){delete o.l.un;delete o.l.op}
  if(jas&&base&&jas.it.cutout&&base.it.cutout&&!jas.l.man&&!base.l.man){const i=openJacket((await model(jas.it)).img);jas.l.op=1;jas.w=57;jas.h=Math.min(112,jas.w*i.height/i.width);jas.w=jas.h*i.width/i.height;jas.dx=0;jas.hem=jas.h;base.l.un=[.5-base.dx/base.w,Math.min(.5,jas.w*.2/base.w),base.it.type==='Jurk'?Math.min(1,46/base.h):1,base.long?Math.min(1,base.hem/base.h):1].map(x=>+x.toFixed(4))}
  let hem=0,acc=0;for(const o of L){const t=o.it.type;if(t==='Bovenstuk'||t==='Jurk')o.y=0;else if(t==='Jas'){o.y=o.l.op?-1.5:-3;if(!ph&&top&&!o.l.op)o.x=-(top.w+o.w)/2+24}else if(t==='Onderstuk')o.y=top&&top.it.type==='Bovenstuk'?top.tk?WAIST:top.hem<WAIST+3?top.hem-3:Math.max(WAIST,top.hem-o.h*(o.long||top.long?.2:.35)):ph?WAIST-2:0;else continue;hem=Math.max(hem,o.y+o.h)}
  for(const o of L){const t=o.it.type;if(t==='Schoenen'){o.y=feet?feet-o.h+2:hem+2}else if(t==='Tas'){o.y=42;o.x=ph?33:Math.max(38,...L.filter(p=>['Onderstuk','Jurk','Jas'].includes(p.it.type)).map(p=>p.w/2+8))}else if(t==='Accessoire'){o.y=acc?4:-o.h-2;o.x=acc?(acc%2?-44:44):0;acc++}}
  if(!ph&&L.length){const y1=Math.min(...L.map(o=>o.y)),y2=Math.max(...L.map(o=>o.y+o.h)),x1=Math.min(...L.map(o=>(o.x||0)+o.dx-o.w/2)),x2=Math.max(...L.map(o=>(o.x||0)+o.dx+o.w/2));u=Math.min(.0105,4/3*.84/(y2-y1),.84/(x2-x1));ox=.5-(x1+x2)/2*u;oy=(4/3-(y2-y1)*u)/2-y1*u}
  // op haar foto: een kort rokje of short dat onder het bovenstuk verdwijnt, komt eroverheen (ingestopt)
  const bot=get('Onderstuk');if(bot&&top&&top.it.type==='Bovenstuk'){const i=layers.indexOf(bot.l),j=layers.indexOf(top.l),tuck=top.l.tk;if(!bot.l.man&&!top.l.man&&(i>j)!==!!tuck){layers[i]=top.l;layers[j]=bot.l}}
  for(const o of L)if(!o.l.man)Object.assign(o.l,{x:ox+((o.x||0)+o.dx)*u,y:(oy+(o.y+o.h/2)*u)/(4/3),w:o.w*u,r:0})}

/* ---------- foto's die al in de kast hangen ---------- */
/* whole = zij koos zelf voor de hele foto. cutTry 2 = echt geprobeerd en niets gevonden (1 is van een oude versie en krijgt nog een kans). */
const uncut=()=>S.items.filter(i=>!i.cutout&&!i.whole&&(i.cutTry||0)<2);
const keepOrig=async(id,blob)=>{if(!S.photos.some(p=>p.of===id))await save('photos',{id:'o-'+id,of:id,at:0,img:blob})};
/* Alles wat nog niet is uitgeknipt, wordt vanzelf op de achtergrond afgemaakt. Wacht zolang er een venster open is of iets wordt versleept. */
const running=new Map;let hanging=false,hangErr=false,hangTxt='';
const calm=async()=>{while(dlg.open||drag||press)await new Promise(r=>setTimeout(r,250))};
const say=t=>{hangTxt=t;const e=$('#hang');if(e)e.textContent=t};
/* Sluit de app twee keer onverwacht tijdens dezelfde foto, sla die foto dan over. */
const tries=(id,n)=>{try{if(n==null){const[a,b]=(localStorage.getItem('kk-knip')||'').split('|');return a===id?+b:0}n?localStorage.setItem('kk-knip',id+'|'+n):localStorage.removeItem('kk-knip')}catch{}return 0};
/* Setjes met dit stuk opnieuw laten aansluiten. */
async function redress(id){for(const s of S.sets.filter(s=>s.id!==W.id&&s.layers.some(l=>l.item===id))){const n={...s,v:SHAPE,layers:s.layers.map(l=>({...l,man:0}))};await arrange(n.layers,n.photo);n.thumb=await renderSet(n);const now=S.sets.find(x=>x.id===s.id);if(now)await save('sets',{...n,days:now.days})}
  if(W.layers.some(l=>l.item===id)){W.layers.forEach(l=>l.man=0);await arrange(W.layers,W.photo);if(tab==='maken'&&!dlg.open)show()}}
async function hangUp(){if(hanging||hangErr||!uncut().length)return;hanging=true;let ok=0,bad=0;try{
  for(let it;(it=uncut()[0]);){await calm();it=S.items.find(i=>i.id===it.id);if(!it||!uncut().includes(it))continue;const old=it.img,n=tries(it.id),l=uncut().length;let c=null;
    say(l===1?'Nog even, bijna klaar.':`Nog ${l} foto's te gaan.`);if(n<2){tries(it.id,n+1);cutProgress=p=>say(p<100?`Eenmalig ophalen: ${p}%`:'Nog even, bijna klaar.');const r=running.get(it.id);running.delete(it.id);c=await(r||autoCut(await fileCanvas(old,1000)));cutProgress=null}
    await calm();const cur=S.items.find(i=>i.id===it.id);if(!cur||cur.img!==old||cur.cutout||cur.whole){tries(it.id,0);continue}
    if(c){await keepOrig(it.id,old);await save('items',{...cur,img:await cutBlob(c),cutout:true,cutTry:0});ok++;
      await redress(it.id)}
    else{bad++;await save('items',{...cur,cutTry:2})}
    tries(it.id,0);if(!dlg.open&&!drag)refresh()}
  }catch(e){console.warn(e);tries('',0);hangErr=true;setTimeout(()=>{hangErr=false;if(tab==='kast'&&!dlg.open)refresh()},60000)}
  finally{cutProgress=null;hanging=false;if(!dlg.open&&!drag)refresh()}
  if(bad)toast(bad===1?'Eén foto lukte niet vanzelf. Open die en kies Aanpassen, dan Omcirkelen.':`${bad} foto's lukten niet vanzelf. Open ze en kies Aanpassen, dan Omcirkelen.`);else if(ok)toast(ok===1?'Hangt netjes in de kast':`${ok} stukken hangen netjes in de kast`)}
/* Eerder rafelig uitgeknipt (zoals strepen op wit)? Knip één keer opnieuw uit de bewaarde foto en houd alleen een duidelijk gavere vorm. */
function rag(c){const s=h('canvas',{width:N,height:N}),g=s.getContext('2d',{willReadFrequently:true}),k=.9*N/Math.max(c.width,c.height),w=c.width*k,H=c.height*k;g.drawImage(c,(N-w)/2,(N-H)/2,w,H);const d=g.getImageData(0,0,N,N).data,A=new Uint8Array(N*N);let n=0,m=0;for(let i=0;i<N*N;i++)if(d[i*4+3]>127)n+=A[i]=1;const C=close(A,7);for(let i=0;i<N*N;i++)m+=C[i]-A[i];return m/Math.max(1,n)}
let mending=false;async function repair(){if(mending||hanging||!db)return;mending=true;let seen=[];try{seen=JSON.parse(localStorage.getItem('kk-gaaf'))||[]}catch{}
  const mark=id=>{seen.push(id);try{localStorage.setItem('kk-gaaf',JSON.stringify(seen))}catch{}};
  try{for(const id of S.items.filter(i=>i.cutout&&FIT[i.type]&&!seen.includes(i.id)).map(i=>i.id)){await calm();const it=S.items.find(i=>i.id===id),o=S.photos.find(p=>p.of===id);if(!it?.cutout)continue;const old=rag(await fileCanvas(it.img,600));if(!o||old<.05){mark(id);continue}
      const c=await autoCut(await fileCanvas(o.img,1000));await calm();const cur=S.items.find(i=>i.id===id);if(!cur||cur.img!==it.img)continue;if(c&&rag(c)<old*.6){await save('items',{...cur,img:await cutBlob(c)});await redress(id);if(!dlg.open&&!drag)refresh()}mark(id)}
  }catch(e){console.warn(e)}finally{mending=false}}
const hangNote=()=>{const n=uncut().length;if(!n)return null;setTimeout(hangUp);return h('div',{className:'note'},h('div',{},h('h3',{},n===1?'1 nieuw stuk wordt opgehangen':`${n} stukken worden opgehangen`),h('p',{className:'mute',id:'hang',role:'status'},hangErr?'Dat lukt nu niet. Controleer je internet.':hangTxt)),hangErr?h('button',{className:'primary',onclick:()=>{hangErr=false;show()}},'Opnieuw'):h('i',{className:'spin'}))};
