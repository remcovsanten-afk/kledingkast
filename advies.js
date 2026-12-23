'use strict';
/* Stijladviseur: stuurt een vraag met kleine kledingfoto's naar de functie 'stylist' bij Supabase, die Claude om advies vraagt.
   Alleen uitgeknipte kleding gaat mee, nooit eigen foto's, en stukken die zij uitzet ook niet. Het tabblad verschijnt pas als de functie werkt. */
const A={order:[],turns:[],focus:[],draft:'',busy:false};
const flag=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k)==='1';localStorage.setItem(k,v?1:0)}catch{return false}};
const aiOn=()=>CLOUD&&!!sess&&flag('kk-ai');
const aiTab=()=>{$('nav [data-tab=advies]').hidden=!aiOn();if(!aiOn()&&tab==='advies')show('kast')};
async function aiCheck(){if(!CLOUD||!sess)return;try{await api('/functions/v1/stylist');flag('kk-ai',true)}catch(e){if(e.status)flag('kk-ai',false)}aiTab()}
const shares=i=>!!i.cutout&&!i.noAi,byNr=n=>S.items.find(i=>i.id===A.order[n-1]),pieces=l=>[...new Set(l||[])].map(byNr).filter(Boolean);

const picOf=new WeakMap;
async function aiPic(it){let p=picOf.get(it.img);if(!p){const i=await loadImg(url(it.img)),k=Math.min(1,336/Math.max(i.width,i.height)),c=h('canvas',{width:Math.max(1,Math.round(i.width*k)),height:Math.max(1,Math.round(i.height*k))}),g=c.getContext('2d');
  // grijs, zodat witte en zwarte kleding allebei goed zichtbaar blijven
  g.fillStyle='#cdc7d0';g.fillRect(0,0,c.width,c.height);g.imageSmoothingQuality='high';g.drawImage(i,0,0,c.width,c.height);p=(await b64(await toBlob(c,'image/jpeg',.82))).split(',')[1];picOf.set(it.img,p)}return p}
async function aiAsk(q,focus){
  // nummers blijven gelijk zolang het gesprek duurt; nieuwe kleding krijgt een nieuw nummer
  if(!A.turns.some(t=>t.res))A.order=[];for(const i of[...S.items].sort((a,b)=>!!a.wish-!!b.wish))if(!A.order.includes(i.id))A.order.push(i.id);
  const nr=id=>A.order.indexOf(id)+1,items=[],w=wears();for(const i of S.items.filter(i=>nr(i.id)<=200).sort((a,b)=>nr(a.id)-nr(b.id)))items.push({n:nr(i.id),type:i.type,name:wornName(i,w),wish:!!i.wish,...(shares(i)&&{img:await aiPic(i)})});
  const said=t=>(t.focus.length?`(Over nummer ${t.focus.map(nr).join(', ')}) `:'')+t.q;
  const history=A.turns.filter(t=>t.res).slice(-8).map(t=>({q:said(t),a:JSON.stringify(t.res)}));
  return(await api('/functions/v1/stylist',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({question:q,items,sets:S.sets.slice(0,100).map(s=>s.layers.map(l=>nr(l.item)).filter(Boolean)),history,focus:focus.map(nr).filter(Boolean),style:S.stijl||''})})).json()}
/* Alleen gebruiken wat de vorm heeft die we verwachten. */
function tidy(r){const s=v=>typeof v==='string'?v.trim():'',l=v=>Array.isArray(v)?v:[],n=v=>l(v).filter(Number.isInteger);if(!r||!s(r.antwoord))throw new Error('leeg antwoord');
  return{antwoord:s(r.antwoord),setjes:l(r.setjes).slice(0,7).map(o=>({titel:s(o.titel),waarom:s(o.waarom),stukken:n(o.stukken)})),tips:l(r.tips).map(s).filter(Boolean).slice(0,4),ontbreekt:l(r.ontbreekt).slice(0,6).map(o=>({wat:s(o.wat),waarom:s(o.waarom),past_bij:n(o.past_bij)})).filter(o=>o.wat),
   kleuren:l(r.kleuren).slice(0,6).map(o=>({naam:s(o.naam),hex:s(o.hex),waarom:s(o.waarom)})).filter(o=>/^#[0-9a-f]{6}$/i.test(o.hex))}}
const AIERR={toegang:'Dit account heeft geen toegang tot de app.',sleutel:'De adviseur is nog niet goed ingesteld.',tegoed:'Het tegoed voor de adviseur is op.',druk:'De adviseur is even te druk. Probeer het zo nog eens.',groot:'Er zijn te veel foto\'s om mee te sturen.',geweigerd:'Op deze vraag kan ik geen antwoord geven. Stel hem eens anders.'};
const aiFail=e=>e instanceof LoginError?'Log opnieuw in om verder te gaan.':e instanceof TypeError?'Geen verbinding met de adviseur. Controleer je internet.':AIERR[/"code":"(\w+)"/.exec(e.message)?.[1]]||'Dat lukte niet. Probeer het nog eens.';
async function aiSend(q,focus=A.focus,again){q=q.trim();if(!q||A.busy)return;if(!flag('kk-ai-ok')){A.draft=q;A.focus=focus;show('advies');return}
  const t=again||{q,focus};if(!again){A.turns.push(t);A.draft='';A.focus=[]}t.err='';A.busy=true;show('advies');aiEnd();
  try{t.res=tidy(await aiAsk(q,t.focus))}catch(e){console.warn(e);t.err=aiFail(e)}
  A.busy=false;if(!A.turns.includes(t))return;if(tab==='advies'){show();aiEnd()}else toast(t.err?'Het stijladvies is niet gelukt':'Je stijladvies is klaar')}
const aiEnd=()=>requestAnimationFrame(()=>$('.turn:last-of-type')?.scrollIntoView({block:'start',behavior:CALM.matches?'auto':'smooth'}));
/* Vanuit een kledingstuk of setje. */
const aiFrom=(q,ids)=>{shut();aiSend(q,ids)};

/* Leg kledingstukken neer als setje, zonder te raken aan waar zij in Maken mee bezig is. */
function layersOf(its){const was=W.layers,sel=W.sel;W.layers=[];its.forEach(addLayer);const L=W.layers;W.layers=was;W.sel=sel;return L}
let picking=Promise.resolve();
function setPic(o,its,img){const done=()=>{img.src=url(o.pic);img.classList.add('ready')};if(o.pic)return done();
  picking=picking.then(async()=>{if(!o.pic){const L=layersOf(its);await Promise.all(L.map(l=>model(S.items.find(i=>i.id===l.item))));await arrange(L,null);o.pic=await renderSet({layers:L,photo:null},600)}done()}).catch(e=>console.warn(e))}
const thumbs=its=>h('div',{className:'thumbs'},its.map(i=>h('button',{'aria-label':i.name||i.type,onclick:()=>openItem(i)},h('img',{src:url(i.img),alt:''}),i.wish&&h('span',{className:'wish'},ico('tag')))));
function outfit(o){const its=pieces(o.stukken);if(!its.length)return null;const img=h('img',{className:'pic',alt:o.titel});if(its.length>1)setPic(o,its,img);const rek=its.some(i=>i.wish);
  return h('article',{className:'look'},its.length>1&&img,h('div',{},h('h3',{},o.titel),h('p',{},o.waarom),rek&&h('p',{className:'mute'},'Met kleding uit je winkelrek'),thumbs(its),its.length>1&&h('button',{className:'primary',onclick:()=>{reset();W.layers=layersOf(its);W.name=o.titel.slice(0,60);show('maken')}},ico('layers'),'Bekijk als setje')))}
function answer(t){const r=t.res;return[h('p',{className:'say'},r.antwoord),r.setjes.map(outfit),r.tips.length>0&&h('div',{className:'card'},h('h3',{},'Zo draag je het'),h('ul',{},r.tips.map(t=>h('li',{},t)))),
  r.ontbreekt.length>0&&h('div',{className:'card'},h('h3',{},'Dit mist er nog'),r.ontbreekt.map(o=>{const its=pieces(o.past_bij);return h('div',{className:'gap'},h('b',{},o.wat),h('p',{},o.waarom),its.length>0&&h('p',{className:'mute'},'Past bij'),its.length>0&&thumbs(its))})),
  r.kleuren.length>0&&h('div',{className:'card'},h('h3',{},'Kleuren'),r.kleuren.map(o=>{const d=h('i');d.style.background=o.hex;return h('div',{className:'tint'},d,h('div',{},h('b',{},o.naam),h('p',{},o.waarom)))}))]}
/* Vragen per onderwerp. Een vraag met [haken] komt eerst in het tekstvak, zodat zij het stuk ertussen kan aanpassen. */
const TOPICS={Aandoen:['Morgen is het [15 graden en droog]. Wat kan ik aandoen?','Ik ga [uit eten]. Wat doe ik aan?','De dresscode is [smart casual]. Wat past daarbij?','Verras me met een setje dat ik nog niet heb'],
  Plannen:['Maak vijf setjes voor mijn werkweek','Ik ga [een weekend weg]. Wat neem ik mee in mijn koffer?','Maak zo veel mogelijk setjes met zo min mogelijk stukken'],
  'Mijn stijl':['Hoe zou je mijn stijl omschrijven?','Welke kleuren maken mijn setjes completer?','Ik wil er [eleganter] uitzien. Hoe doe ik dat met mijn eigen kleding?'],
  Kopen:['Wat ontbreekt er in mijn kast?','Welke drie stukken leveren mij de meeste nieuwe setjes op?','Wat uit mijn winkelrek is een goede aankoop?'],
  'Mijn kast':['Wat draag ik weinig, en hoe krijg ik daar meer uit?','Welke stukken zitten nog in geen enkel setje, en wat past erbij?','Wat lijkt erg op elkaar of kan misschien weg?','Hoe was en bewaar ik mijn kleding het best?']};let topic='Aandoen';
const styleSheet=()=>{const box=h('textarea',{rows:5,maxLength:600,value:S.stijl||'',placeholder:'Bijvoorbeeld: ik houd van rokken en aardetinten, draag geen hakken en heb het snel koud.'});
  sheet(h('h2',{},'Mijn stijl'),h('p',{},'Wat mag je assistent altijd onthouden? Dit gaat bij elke vraag mee.'),h('label',{className:'f'},'Over mijn stijl (mag leeg)',box),h('div',{className:'row between'},h('button',{onclick:shut},'Annuleren'),h('button',{className:'primary',onclick:guard(async()=>{await setMeta('stijl',box.value.trim());shut();show();toast('Je stijl is bewaard')})},'Bewaren')))};
function vAdvies(){if(!S.items.length)return[h('div',{className:'empty'},ico('spark'),h('h2',{},'Eerst kleding nodig'),h('p',{},'Voeg een paar kledingstukken toe, daarna kan ik je advies geven.'),addBtn())];
  if(!flag('kk-ai-ok'))return[h('div',{className:'empty'},ico('spark'),h('h2',{},'Je fashion assistent'),h('p',{},'Vraag wat je aan kunt naar een etentje, laat je week of koffer plannen, ontdek je stijl of check of een aankoop de moeite waard is.'),
    h('p',{},'Bij elke vraag gaan kleine foto\'s van je uitgeknipte kleding, met naam en soort, hoe vaak je iets draagt en welke stukken samen een setje zijn, naar Claude, een AI van het bedrijf Anthropic. De foto\'s bij Mijn foto en Laat dragen gaan nooit mee.'),h('div',{className:'row'},h('button',{className:'primary',onclick:()=>{flag('kk-ai-ok',true);A.draft&&A.focus.length?aiSend(A.draft):show()}},'Goed, begin maar'),h('button',{onclick:aiShare},'Bekijk welke foto\'s')))];
  const box=h('textarea',{id:'vraag',rows:1,maxLength:1000,value:A.draft,placeholder:'Vraag alles over kleding','aria-label':'Je vraag'}),grow=()=>{box.style.height='auto';box.style.height=Math.min(box.scrollHeight,140)+'px'};
  const go=h('button',{type:'submit',className:'primary',disabled:A.busy,'aria-label':'Versturen'},ico('up'));box.oninput=()=>{A.draft=box.value;grow()};box.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&matchMedia('(hover:hover)').matches){e.preventDefault();aiSend(box.value)}};requestAnimationFrame(grow);
  const fill=raw=>{const q=raw.replace(/[[\]]/g,'');A.draft=q;box.value=q;grow();box.focus();const i=raw.indexOf('['),j=raw.indexOf(']')-1;if(i>=0)box.setSelectionRange(i,j)};
  return[!A.turns.length?h('div',{className:'hello'},h('h2',{},'Waar kan ik mee helpen?'),h('div',{className:'chips'},Object.keys(TOPICS).map(k=>chip(k,k===topic,()=>{topic=k;show()}))),TOPICS[topic].map(q=>{const p=/\[(.*)\]/.exec(q);return h('button',{onclick:()=>p?fill(q):aiSend(q)},ico('spark'),h('span',{},...(p?[q.slice(0,p.index),h('u',{},p[1]),q.slice(p.index+p[0].length)]:[q])))}),h('button',{className:'mine',onclick:styleSheet},ico('user'),h('span',{},h('b',{},'Mijn stijl'),h('br'),S.stijl||'Vertel wat je mooi vindt, dan houd ik daar rekening mee')),h('p',{className:'mute'},'Vragen over één kledingstuk? Tik het aan in je kast en kies Wat past hierbij.'))
    :A.turns.map(t=>{const its=t.focus.map(id=>S.items.find(i=>i.id===id)).filter(Boolean);return h('section',{className:'turn'},h('div',{className:'q'},its.length>0&&h('div',{className:'thumbs'},its.map(i=>h('img',{src:url(i.img),alt:i.name||i.type}))),h('p',{},t.q)),
      t.res?answer(t).flat():t.err?h('div',{className:'card',role:'alert'},h('p',{},t.err),h('button',{disabled:A.busy,onclick:()=>aiSend(t.q,t.focus,t)},'Opnieuw proberen')):h('div',{className:'wait',role:'status'},ico('hanger'),'Ik kijk even in je kast'))}),
   h('form',{className:'askbar',onsubmit:e=>{e.preventDefault();aiSend(box.value)}},box,go),
   h('div',{className:'row aimore'},A.turns.length>0&&h('button',{className:'ghost',disabled:A.busy,onclick:()=>{A.turns=[];A.focus=[];show();scrollTo(0,0)}},'Nieuw gesprek'),h('button',{className:'ghost',onclick:aiShare},'Wat wordt er gedeeld?'))].filter(Boolean)}
function aiShare(){const cut=S.items.filter(i=>i.cutout),rest=S.items.length-cut.length;
  sheet(h('h2',{},'Wat wordt er gedeeld?'),h('p',{},'Alleen als je een vraag stelt: je vraag, deze foto\'s in het klein, met naam en soort, hoe vaak je iets draagt volgens je kalender, welke stukken samen een setje zijn en wat je bij Mijn stijl hebt ingevuld. Tik een foto aan om hem niet mee te sturen, bijvoorbeeld als je er zelf op staat.'),
   h('div',{className:'grid share'},cut.map(it=>{const b=h('button',{'aria-pressed':!it.noAi,'aria-label':it.name||it.type,onclick:guard(async()=>{const c=S.items.find(i=>i.id===it.id);if(!c)return;await save('items',{...c,noAi:!c.noAi});b.setAttribute('aria-pressed',!!c.noAi)})},h('img',{src:url(it.img),alt:'',loading:'lazy'}));return b})),
   rest>0&&h('p',{className:'mute'},`${rest} ${rest===1?'foto is':'foto\'s zijn'} niet uitgeknipt en ${rest===1?'gaat':'gaan'} niet mee. Daarvan deel ik alleen naam en soort.`),h('div',{className:'row between'},h('span'),h('button',{className:'primary',onclick:shut},'Klaar')))}
