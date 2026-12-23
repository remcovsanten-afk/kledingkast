'use strict';
/* 'Laat dragen': deelt de kleding van een setje met een AI-app naar keuze en hangt het resultaat aan het setje.
   De app verstuurt zelf niets; alleen wat zij via het deelmenu kiest, gaat naar buiten. Haar eigen foto zit er nooit bij. */
const wornKey=s=>'set:'+s.id,worn=s=>S.photos.find(p=>p.of===wornKey(s)),cover=s=>worn(s)?.img||s.thumb;
const itemsOf=s=>s.layers.map(l=>S.items.find(i=>i.id===l.item)).filter(Boolean);
const NOUN={Bovenstuk:'bovenstuk',Onderstuk:'broek, short of rok',Jurk:'jurk',Jas:'jas of blazer',Schoenen:'schoenen',Tas:'tas',Accessoire:'accessoire'};
function wearPrompt(its){const has=t=>its.some(i=>i.type===t);return ['Op het plaatje staan de losse kledingstukken van één outfit, plat gefotografeerd:',...its.map((i,n)=>`${n+1}. ${NOUN[i.type]}${i.name?` (${i.name})`:''}`),'',
  'Maak een realistische webshopfoto van een verzonnen volwassen vrouwelijk model dat precies deze kledingstukken samen draagt.',
  'Het model is begin dertig, heeft bruin halflang haar en staat ontspannen, van top tot teen in beeld en recht van voren.',
  'Behoud van elk kledingstuk exact de kleur, print, stof, knopen, pasvorm en lengte. De stof valt natuurlijk om het lichaam, met echte plooien.',
  has('Jas')&&'Draag de jas of blazer open over het bovenstuk.',
  'Laat hangers, prijskaartjes, vlekken en schaduwen van de foto\'s weg.',
  !has('Schoenen')&&'Voeg eenvoudige, neutrale schoenen toe.',!has('Jurk')&&!has('Bovenstuk')&&'Voeg een effen wit T-shirt toe.',!has('Jurk')&&!has('Onderstuk')&&'Voeg een eenvoudige spijkerbroek toe.',
  'Voeg verder niets toe. Lichtgrijze studioachtergrond, zacht licht, staand formaat 3:4, zonder tekst.'].filter(x=>x!==false).join('\n')}
/* Eén plaatje met alle kleding los naast elkaar: dat werkt ook als een app maar één foto aanneemt. */
async function wearSheet(its){const n=its.length,cols=n<2?1:2,rows=Math.ceil(n/cols),C=760,R=n>4?620:820,c=h('canvas',{width:cols*C,height:rows*R}),g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.imageSmoothingQuality='high';
  for(let k=0;k<n;k++){const i=await loadImg(url(its[k].img)),s=Math.min((C-80)/i.width,(R-120)/i.height),x=k%cols*C,y=(k/cols|0)*R;g.drawImage(i,x+(C-i.width*s)/2,y+80+(R-120-i.height*s)/2,i.width*s,i.height*s);g.fillStyle='#26152F';g.font='600 34px sans-serif';g.fillText(String(k+1),x+30,y+52)}
  return new File([await toBlob(c,'image/jpeg',.92)],'kleding.jpg',{type:'image/jpeg'})}
async function openWear(s){const its=itemsOf(s);if(!its.length){toast('Dit setje heeft geen kleding meer.');return}
  const file=await wearSheet(its),text=wearPrompt(its),box=h('textarea',{readOnly:true,rows:5,value:text,'aria-label':'Opdracht voor Gemini'});
  const copy=()=>navigator.clipboard?.writeText?navigator.clipboard.writeText(text).then(()=>true,()=>false):Promise.resolve(false);
  const copied=async p=>{if(await p)toast('Opdracht gekopieerd');else{box.focus();box.select();toast('Kopieer de tekst in het vak zelf.')}};
  sheet(h('h2',{},'Laat dragen'),h('img',{className:'big wear',src:url(file),alt:'De losse kledingstukken van dit setje'}),
   h('ol',{className:'steps'},h('li',{},h('b',{},'Kopieer de opdracht'),box,h('button',{onclick:()=>copied(copy())},'Opdracht kopiëren')),
    h('li',{},h('b',{},'Deel het plaatje met Gemini'),h('p',{className:'mute'},'Staat Gemini niet in het deelmenu? Bewaar het plaatje dan bij je foto\'s en voeg het in Gemini toe.'),h('div',{className:'row'},h('button',{className:'primary',onclick:()=>shareFile(file)},'Plaatje delen'),h('a',{href:'https://gemini.google.com/app',target:'_blank',rel:'noopener'},'Open Gemini'))),
    h('li',{},h('b',{},'Plak de opdracht en verstuur'),h('p',{className:'mute'},'Bewaar de foto die je krijgt.')),
    h('li',{},h('b',{},'Voeg die foto hier toe'),h('div',{className:'row'},h('button',{className:'primary',onclick:()=>addWorn(s.id)},worn(s)?'Andere foto kiezen':'Foto kiezen')))),
   h('p',{className:'mute'},'Alleen deze kledingfoto\'s gaan naar Google, en pas als jij ze deelt. Je eigen foto zit er niet bij.'),h('button',{onclick:()=>openSet(S.sets.find(x=>x.id===s.id)||s)},'Terug'))}
function addWorn(id){pick(guard(async f=>{let c;try{c=await fileCanvas(f[0],1500)}catch{toast('Deze foto kan niet worden geopend.');return}const s=S.sets.find(x=>x.id===id);if(!s){shut();toast('Dit setje bestaat niet meer.');return}
  const old=worn(s);await save('photos',{id:old?old.id:'w-'+id,of:wornKey(s),at:0,img:await toBlob(c,'image/jpeg',.9)});show('setjes');openSet(s);toast('Foto toegevoegd aan je setje')}))}
async function dropWorn(s){const w=worn(s);if(w)await remove('photos',w.id)}
