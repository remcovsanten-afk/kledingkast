'use strict';
/* Zet een plat gefotografeerd, uitgeknipt kledingstuk 'in model': recht en hangend, met zacht licht.
   Het resultaat wordt niet opgeslagen; de foto in de kast blijft zoals hij is. */
const SHAPE=9,looks=new WeakMap;
const lookUrl=it=>looks.get(it.img)?.url||url(it.img);
const smooth=(a,r)=>{const o=new Float32Array(a.length);for(let k=0;k<2;k++){for(let i=0;i<a.length;i++){let s=0,n=0;for(let j=Math.max(0,i-r);j<=Math.min(a.length-1,i+r);j++){s+=a[j];n++}o[i]=s/n}a=o.slice()}return a};
const lerp=(a,b,t)=>a+(b-a)*Math.min(1,Math.max(0,t));
function pixels(c){return c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,c.width,c.height)}
/* Hoek van de tailleband: rechte lijn door de bovenrand. */
function tilt(c){const{width:w,height:H}=c,d=pixels(c).data,P=[];const top=x=>{for(let y=0;y<H*.5;y++)if(d[(y*w+x)*4+3]>128)return y;return -1};let l=-1,r=-1;const yb=Math.round(Math.min(H*.3,w*.16));for(let x=0;x<w;x++)if(d[(yb*w+x)*4+3]>128){if(l<0)l=x;r=x}if(r-l<20)return 0;
  for(let x=Math.round(l+(r-l)*.14);x<l+(r-l)*.86;x+=2){const y=top(x);if(y>=0)P.push([x,y])}if(P.length<8)return 0;const S=[];for(let i=0;i<P.length;i+=2)for(let j=i+(P.length>>1);j<P.length;j+=2)S.push((P[j][1]-P[i][1])/(P[j][0]-P[i][0]));S.sort((a,b)=>a-b);return Math.max(-.3,Math.min(.3,Math.atan(S[S.length>>1]||0)))}
function rotate(c,a){if(Math.abs(a)<.012)return c;const s=Math.abs(Math.sin(a)),k=Math.cos(a),o=h('canvas',{width:Math.ceil(c.width*k+c.height*s),height:Math.ceil(c.height*k+c.width*s)}),g=o.getContext('2d');g.translate(o.width/2,o.height/2);g.rotate(-a);g.drawImage(c,-c.width/2,-c.height/2);return trim(o)||c}
/* Per rij: buitenranden en, bij een broek, de opening tussen de pijpen. */
function profile(im,type){const{width:w,height:H,data:d}=im,l=new Float32Array(H),r=new Float32Array(H),gl=new Float32Array(H),gr=new Float32Array(H),gap=new Uint8Array(H);let pl=0,pr=w;
  for(let y=0;y<H;y++){let a=-1,b=-1;for(let x=0;x<w;x++)if(d[(y*w+x)*4+3]>110){if(a<0)a=x;b=x+1}if(a<0){a=pl;b=pr}l[y]=pl=a;r[y]=pr=b;
    if(type==='Onderstuk'&&y>H*.25){let s=-1,bs=0,be=0;for(let x=a;x<=b&&x<w;x++){if(d[(y*w+x)*4+3]<110){if(s<0)s=x}else if(s>=0){if(x-s>be-bs){bs=s;be=x}s=-1}}const m=(bs+be)/2;if(be-bs>w*.012&&m>a+(b-a)*.25&&m<a+(b-a)*.75){gap[y]=1;gl[y]=bs;gr[y]=be}}}
  let yc=-1;if(type==='Onderstuk'){let e=Math.floor(H*.93),n=0;for(let y=e;y>H*.25;y--){if(gap[y]){yc=y;n=0}else if(++n>H*.03)break}if(yc>=0&&e-yc<H*.06)yc=-1;if(yc>=0){for(let y=yc;y<H;y++)if(!gap[y]||y>H*.95){const q=y>yc?y-1:yc;gl[y]=gl[q];gr[y]=gr[q]}}}
  return{l,r,gl,gr,yc}}
function warp(src,type){const im=pixels(src),{width:w,height:H,data:d}=im,p=profile(im,type),R=Math.max(2,Math.round(H*.012)),L=smooth(p.l,R),Q=smooth(p.r,R),T=new Float32Array(H),C=new Float32Array(H),G=new Float32Array(H),GL=new Float32Array(H),GR=new Float32Array(H);
  let lean=0;if(type==='Onderstuk'){const wy=Math.min(H-1,Math.round(Math.min(H*.2,w*.09))),wh=(Q[wy]-L[wy])/2,wc=(Q[wy]+L[wy])/2;for(let y=0;y<wy;y++){L[y]=L[wy];Q[y]=Q[wy]}
    // onderrand: niet uitrekken waar de zoom rond of schuin afloopt
    if(p.yc<0){let b=wy;for(let y=H*.5|0;y<H;y++)if(Q[y]-L[y]>Q[b]-L[b])b=y;for(let y=b;y<H;y++){L[y]=L[b];Q[y]=Q[b]}}else{const a=Math.max(p.yc+1,H*.72|0),b=Math.max(a+2,H*.86|0);for(const q of[L,Q,p.gl,p.gr]){const s=(q[b]-q[a])/(b-a);for(let y=b;y<H;y++)q[y]=q[b]+s*(y-b)}}
    if(p.yc>0){const y0=p.yc,n=H-y0,cl=smooth(p.gl.slice(y0),R),cr=smooth(p.gr.slice(y0),R),a=Math.floor(n*.15),b=Math.floor(n*.85),sl=(((L[y0+b]+cl[b])-(L[y0+a]+cl[a]))/2)/(b-a||1),sr=(((Q[y0+b]+cr[b])-(Q[y0+a]+cr[a]))/2)/(b-a||1),cos=(1/Math.hypot(1,sl)+1/Math.hypot(1,sr))/2,c0=(cl[0]+cr[0])/2;lean=Math.max(0,(Math.abs(sl)+Math.abs(sr))/2);
      for(let y=0;y<H;y++){if(y<y0){const t=y/y0;C[y]=lerp(wc,c0,t*t);GL[y]=GR[y]=C[y];T[y]=(Q[y]-L[y])/2*lerp(1,cos*.97,t)}else{const i=y-y0;GL[y]=cl[i];GR[y]=cr[i];G[y]=w*.028*Math.min(1,i/(H*.25));T[y]=((cl[i]-L[y])+(Q[y]-cr[i]))/2*cos*.97+G[y]}}}
    else for(let y=0;y<H;y++){const hw=(Q[y]-L[y])/2;C[y]=GL[y]=GR[y]=lerp(wc,(Q[y]+L[y])/2,y/(H*.12));T[y]=hw>wh?wh+(hw-wh)*.74:hw}
    const S=smooth(T,R);T.set(S)}
  else{let sx=0,n=0;for(let y=H*.45|0;y<H*.9;y++){sx+=(L[y]+Q[y])/2;n++}const c=sx/n,sl=type==='Bovenstuk'&&(Q[H*.75|0]-L[H*.75|0])<Math.max(...Q)-Math.min(...L)-w*.08||type==='Bovenstuk'&&H>w*.95&&Q[H*.3|0]-L[H*.3|0]>w*.8;
    for(let y=0;y<H;y++){C[y]=GL[y]=GR[y]=c;T[y]=Math.max(c,w-c);G[y]=0;const v=y/H;if(sl&&type==='Bovenstuk')T[y]*=1-.075*Math.exp(-Math.pow((v-.74)/.17,2))}
    for(let y=0;y<H;y++)L[y]=c-Math.max(c,w-c),Q[y]=c+Math.max(c,w-c)}
  const mx=Math.ceil(Math.max(...T)*1.03),W2=mx*2,k=Math.round((type==='Onderstuk'?T[Math.min(H-1,Math.round(H*.1))]:w*.42)*.05),o=h('canvas',{width:W2,height:H+k}),og=o.getContext('2d',{willReadFrequently:true}),oi=og.createImageData(W2,H+k),D=oi.data,kw=type==='Onderstuk'?0:w*.42;
  for(let y=0;y<H+k;y++)for(let x=0;x<W2;x++){const X=x+.5-mx,ax=Math.abs(X);let yr=Math.min(H-1,Math.max(0,y-(k>>1)));const dn=lean&&yr>p.yc?lean*Math.min(ax,T[yr])*Math.min(1,(yr-p.yc)/((H-p.yc)*.8)):0;const u=Math.min(1,ax/(kw||T[yr]||1)),sy=y-dn-k*(1-u*u)*(type==='Onderstuk'?Math.max(p.yc>0?0:.12,1-yr/(p.yc>0?Math.min(p.yc,H*.6):H*.8)):1);if(sy<0||sy>H-1)continue;const Y=sy|0;const g=G[Y];if(ax<g*.98)continue;
    const t=(ax-g)/Math.max(1,T[Y]-g);if(t>1.06)continue;const sx=X<0?GL[Y]-t*(GL[Y]-L[Y]):GR[Y]+t*(Q[Y]-GR[Y]);if(sx<0||sx>w-1)continue;const x0=sx|0,x1=Math.min(w-1,x0+1),y1=Math.min(H-1,Y+1),fx=sx-x0,fy=sy-Y,a=(Y*w+x0)*4,b=(Y*w+x1)*4,c=(y1*w+x0)*4,e=(y1*w+x1)*4,A=(1-fx)*(1-fy)*d[a+3],B=fx*(1-fy)*d[b+3],E=(1-fx)*fy*d[c+3],F=fx*fy*d[e+3],s=A+B+E+F;if(s<2)continue;const i=(y*W2+x)*4;for(let q=0;q<3;q++)D[i+q]=(A*d[a+q]+B*d[b+q]+E*d[c+q]+F*d[e+q])/s;D[i+3]=s}
  og.putImageData(oi,0,0);return trim(o)||src}
/* Licht: stof hangt vrij vlak. Alleen de zijkanten draaien zacht van het licht weg; de diepte komt uit de echte plooien op de foto. */
function light(c){const w=c.width,H=c.height,gw=Math.min(130,w),gh=Math.max(8,Math.round(H*gw/w)),s=h('canvas',{width:gw,height:gh});s.getContext('2d').drawImage(c,0,0,gw,gh);const a=pixels(s).data;let V=new Float32Array(gw*gh).fill(-1);
  for(let y=0;y<gh;y++)for(let x=0;x<gw;){if(a[(y*gw+x)*4+3]<=110){x++;continue}let e=x;while(e<gw&&a[(y*gw+e)*4+3]>110)e++;const n=e-x,k=Math.min(1,n/(gw*.3));for(let q=x;q<e;q++){const u=(q+.5-x)/n*2-1;V[y*gw+q]=1-k*(.09*Math.abs(u)**3+.025*u)}x=e}
  // uitsmeren, vooral van boven naar beneden, zodat er geen strepen of harde randen ontstaan
  for(const[rx,ry]of[[2,6],[2,6],[1,4]]){const o=new Float32Array(V);for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){let m=0,n=0;for(let v=-ry;v<=ry;v++)for(let u=-rx;u<=rx;u++){const X=x+u,Y=y+v;if(X<0||Y<0||X>=gw||Y>=gh)continue;const z=V[Y*gw+X];if(z>=0){m+=z;n++}}if(n)o[y*gw+x]=m/n}V=o}
  const t=h('canvas',{width:gw,height:gh}),tg=t.getContext('2d'),ti=tg.createImageData(gw,gh);for(let i=0;i<V.length;i++){ti.data[i*4]=ti.data[i*4+1]=ti.data[i*4+2]=(V[i]<0?.93:V[i])*200;ti.data[i*4+3]=255}
  tg.putImageData(ti,0,0);const f=h('canvas',{width:w,height:H}),fg=f.getContext('2d',{willReadFrequently:true});fg.imageSmoothingQuality='high';fg.drawImage(t,0,0,w,H);const F=fg.getImageData(0,0,w,H).data,g=c.getContext('2d',{willReadFrequently:true}),im=g.getImageData(0,0,w,H),d=im.data;
  // vage versie van de foto: het verschil daarmee zijn plooien en structuur, die mogen iets duidelijker
  const sw=Math.max(8,w/22|0),b=h('canvas',{width:sw,height:Math.max(8,Math.round(H*sw/w))}),bg=b.getContext('2d');bg.imageSmoothingQuality='high';bg.drawImage(c,0,0,b.width,b.height);fg.clearRect(0,0,w,H);fg.drawImage(b,0,0,w,H);const Q=fg.getImageData(0,0,w,H).data,lum=(p,i)=>p[i]*.3+p[i+1]*.59+p[i+2]*.11;
  // lichte stoffen zijn vaak te donker gefotografeerd
  const hist=new Uint32Array(256);let n=0;for(let i=0;i<d.length;i+=16)if(d[i+3]>200){hist[(d[i]*.3+d[i+1]*.59+d[i+2]*.11)|0]++;n++}const pc=p=>{let s=0;for(let i=0;i<256;i++){s+=hist[i];if(s>=n*p)return i}return 255};const gain=pc(.5)>120?Math.min(1.24,Math.max(1,238/pc(.96))):1;
  for(let i=0;i<d.length;i+=4){if(!d[i+3])continue;const df=Q[i+3]>200?Math.max(-28,Math.min(28,lum(d,i)-lum(Q,i))):0,m=F[i]/200*gain*(1+df*.22/Math.max(60,lum(d,i)));d[i]=Math.min(255,d[i]*m);d[i+1]=Math.min(255,d[i+1]*m);d[i+2]=Math.min(255,d[i+2]*m)}g.putImageData(im,0,0);return c}
/* Bewaar de vorm op dit toestel, zodat de kast de volgende keer meteen klaarhangt. */
let ldb=null;function lookDb(fn,mode='readwrite'){ldb??=new Promise((ok,no)=>{const r=indexedDB.open('kledingkast-vorm',1);r.onupgradeneeded=()=>r.result.createObjectStore('l',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});return ldb.then(d=>new Promise((ok,no)=>{const t=d.transaction('l',mode),q=fn(t.objectStore('l'));t.oncomplete=()=>ok(q&&q.result);t.onerror=t.onabort=()=>no(t.error)}))}
const busy=new WeakMap;
function model(it){const c=looks.get(it.img);if(c&&c.type===it.type)return Promise.resolve(c);const b=busy.get(it.img);if(b&&b.type===it.type)return b.p;const p=makeModel(it).finally(()=>{if(busy.get(it.img)?.p===p)busy.delete(it.img)});busy.set(it.img,{type:it.type,p});return p}
async function makeModel(it){const sig=[SHAPE,it.type,it.img.size,it.img.type,it._p||''].join('|');if(it.cutout)try{const r=await lookDb(o=>o.get(it.id),'readonly');if(r&&r.sig===sig){const u=URL.createObjectURL(r.img),o={type:it.type,url:u,img:await loadImg(u)};looks.set(it.img,o);return o}}catch(e){console.warn(e)}
  let o={type:it.type,url:url(it.img),img:await loadImg(url(it.img))};
  if(it.cutout)try{let c=trim(await fileCanvas(it.img,800));if(c){if(it.type==='Onderstuk')c=rotate(c,tilt(c));if(FIT[it.type])c=warp(c,it.type);if(it.type==='Bovenstuk'||it.type==='Onderstuk'){const q=gauge(c,it),v=it.type==='Onderstuk'?Math.max(.8,Math.min(1,LEGS/(FIT.Onderstuk[0]/(q.t||.55)*q.a))):q.long?Math.max(.78,Math.min(1,LONGHEM/(LONGW*q.a*q.hem))):1;if(v<.98){const s=h('canvas',{width:c.width,height:Math.round(c.height*v)}),g=s.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(c,0,0,s.width,s.height);c=s}}light(c);const b=await cutBlob(c);o={type:it.type,url:URL.createObjectURL(b),img:c};lookDb(s=>s.put({id:it.id,sig,img:b})).catch(()=>{})}}catch(e){console.warn(e)}
  looks.set(it.img,o);return o}
/* Beeld van een laag: gewoon, of ingestopt als l.tk = [taille, onderkant, breedte van de band], als deel van hoogte en breedte. */
const tucks=new WeakMap;
function layerLook(l,it){const m=looks.get(it.img);if(m&&l.op){const o=openJacket(m.img);return{img:o,url:o.src??=o.toDataURL()}}if(!m||!l.tk&&!l.un)return{url:lookUrl(it),img:m?.img};const key=[l.tk,l.un].join('|');let t=tucks.get(m.img);if(!t||t.key!==key){let img=l.tk?tuckIn(m.img,l.tk):m.img;if(l.un)img=under(img,l.un);t={key,img,url:img.toDataURL()};tucks.set(m.img,t)}return t}
/* Onder een jasje: wat buiten de opening valt (mouwen, schouders) zit in het jasje. un = [midden, halve breedte, tot welke hoogte, zoom]. */
function under(src,[c,hw,to,hem=1]){const w=src.naturalWidth||src.width,H=src.naturalHeight||src.height,o=h('canvas',{width:w,height:H}),g=o.getContext('2d');g.drawImage(src,0,0,w,H);const y=to*H;g.clearRect(0,0,(c-hw)*w,y);g.clearRect((c+hw)*w,0,w,y);if(hem<1)g.clearRect(0,hem*H,w,H);return o}
/* Hang een dichtgeknoopt jasje open: hanger en label weg, de twee voorpanden draaien naar opzij. */
const jackets=new WeakMap;
function openJacket(src){if(jackets.has(src))return jackets.get(src);const w=src.naturalWidth||src.width,H=src.naturalHeight||src.height,c0=h('canvas',{width:w,height:H});c0.getContext('2d').drawImage(src,0,0,w,H);const d=pixels(c0).data,L=new Int32Array(H).fill(-1),R=new Int32Array(H);
  for(let y=0;y<H;y++)for(let x=0;x<w;x++)if(d[(y*w+x)*4+3]>110){if(L[y]<0)L[y]=x;R[y]=x+1}
  let top=0;while(top<H*.2&&(L[top]<0||R[top]-L[top]<w*.3))top++;if(top>=H*.2)top=0;
  const h1=H-top,hh=Math.round(h1*.94),c=h('canvas',{width:w,height:hh}),g=c.getContext('2d'),m=w/2;g.imageSmoothingQuality='high';
  for(let y=0;y<hh;y++){const t=y/hh,sy=top+y*h1/hh,s0=w*.12*Math.max(0,1-t/.5),o0=w*(t<.5?lerp(.125,.115,t/.5):lerp(.115,.17,(t-.5)/.5)),k=(m-o0)/(m-s0),sh=Math.min(1.3,H-sy);if(sh<=0)continue;
    g.drawImage(c0,0,sy,m-s0,sh,0,y,(m-s0)*k,1);g.drawImage(c0,m+s0,sy,m-s0,sh,m+o0,y,(m-s0)*k,1)}
  // rond de punten van de kraag af
  g.globalCompositeOperation='destination-out';for(const s of[-1,1]){const x=m+s*w*.12,r=w*.075;g.beginPath();g.moveTo(x-s*w*.02,-1);g.lineTo(x+s*r,-1);g.quadraticCurveTo(x+s*r*.25,r*.25,x-s*w*.02,r*1.5);g.fill()}g.globalCompositeOperation='source-over';
  jackets.set(src,c);return c}
function tuckIn(src,[ws,cut,band]){const w=src.naturalWidth||src.width,H=src.naturalHeight||src.height,c0=h('canvas',{width:w,height:H});c0.getContext('2d').drawImage(src,0,0,w,H);const d=pixels(c0).data,y1=Math.round(ws*H),h2=Math.round(cut*H),y0=Math.round(y1*.42),L=new Float32Array(H),R=new Float32Array(H);
  let a=0,b=w;for(let y=0;y<H;y++){let s=-1,e=-1;for(let x=0;x<w;x++)if(d[(y*w+x)*4+3]>110){if(s<0)s=x;e=x+1}if(s>=0){a=s;b=e}L[y]=a;R[y]=b}
  const l=smooth(L,Math.round(H*.02)),r=smooth(R,Math.round(H*.02)),c=h('canvas',{width:w,height:h2}),g=c.getContext('2d',{willReadFrequently:true}),mid=w/2;let n=0,s=0;for(let y=y0;y<y1;y++){s+=(l[y]+r[y])/2;n++}const cx=n?s/n:mid;
  for(let y=0;y<h2;y++){const t=Math.min(1,Math.max(0,(y-y0)/(y1-y0))),q=t,rw=r[y]-l[y],goal=Math.min(rw*1.03,band*w*(y>y1?.8:.95)),k=1+(goal/rw-1)*q,m=lerp(0,(l[y]+r[y])/2-cx,q);g.drawImage(c0,0,y,w,1,cx-(cx+m)*k,y,w*k,1)}
  // de stof valt iets donkerder waar hij in de band verdwijnt
  g.globalCompositeOperation='source-atop';const f=g.createLinearGradient(0,y1-H*.05,0,y1);f.addColorStop(0,'rgba(25,15,35,0)');f.addColorStop(1,'rgba(60,45,60,.17)');g.fillStyle=f;g.fillRect(0,0,w,h2);return c}
/* Bestaande setjes één keer in de nieuwe stijl zetten. */
let upgrading=false;async function upgradeSets(){if(upgrading||dlg.open)return;upgrading=true;try{for(const id of S.sets.filter(s=>s.v!==SHAPE).map(s=>s.id)){const s=S.sets.find(x=>x.id===id);if(!s||dlg.open||W.id===id||!s.layers.every(l=>S.items.some(i=>i.id===l.item&&i.cutout)))continue;const L0=s.layers,n={...s,v:SHAPE,layers:s.layers.map(l=>({...l}))};await arrange(n.layers,n.photo);n.thumb=await renderSet(n);if(S.sets.find(x=>x.id===id)===s&&s.layers===L0&&W.id!==id){await save('sets',n);if(tab==='setjes'&&!dlg.open)show()}await new Promise(r=>setTimeout(r,60))}}catch(e){console.warn(e)}finally{upgrading=false}}
