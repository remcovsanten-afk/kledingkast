'use strict';
/* Outfitkalender. De dagen staan bij het setje zelf (days: ['2026-12-24']), zodat ze meegaan met synchronisatie en reservekopie. */
let setView='lijst',month=null;
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`,day=k=>{const[y,m,d]=k.split('-');return new Date(+y,m-1,+d)},plus=(k,n)=>{const d=day(k);d.setDate(d.getDate()+n);return iso(d)},today=()=>iso(new Date);
const daysOf=s=>s.days||[],onDay=k=>S.sets.filter(s=>daysOf(s).includes(k)),fmt=(k,o)=>day(k).toLocaleDateString('nl-NL',o),long=k=>fmt(k,{weekday:'long',day:'numeric',month:'long'});
const dayName=k=>k===today()?'Vandaag':k===plus(today(),1)?'Morgen':k===plus(today(),-1)?'Gisteren':long(k);
async function setDay(id,k,on){const s=S.sets.find(x=>x.id===id);if(!s)return;const d=daysOf(s).filter(x=>x!==k);if(on)d.push(k);await save('sets',{...s,days:d.sort()})}
/* Regel onder een setje: hoe vaak en wanneer het gedragen is, en wat er nog gepland staat. */
function wornLine(s){const t=today(),was=daysOf(s).filter(k=>k<=t),next=daysOf(s).find(k=>k>t),sh=k=>[t,plus(t,1),plus(t,-1)].includes(k)?dayName(k).toLowerCase():fmt(k,{day:'numeric',month:'long',...(k.slice(0,4)!==t.slice(0,4)&&{year:'numeric'})});
  return[was.length&&`${was.length} keer gedragen, het laatst ${sh(was[was.length-1])}`,next&&`Gepland voor ${sh(next)}`].filter(Boolean).join('. ')}
const viewChips=()=>h('div',{className:'chips'},[['lijst','Alle setjes'],['agenda','Kalender'],['inzicht','Wat draag ik']].map(([v,t])=>chip(t,setView===v,()=>{setView=v;month=null;show()})));
const setName=s=>s.name||'Setje';
function vAgenda(){const t=today();month??=t.slice(0,8)+'01';const first=day(month),n=new Date(first.getFullYear(),first.getMonth()+1,0).getDate(),lead=(first.getDay()+6)%7,go=d=>()=>{month=iso(new Date(first.getFullYear(),first.getMonth()+d,1));show()};
  const cell=k=>{const l=onDay(k),b=h('button',{className:'day','aria-label':long(k)+(l.length?`: ${l.map(setName).join(', ')}`:''),onclick:()=>openDay(k)},l.length>0&&h('img',{src:url(cover(l[0])),alt:''}),h('span',{},+k.slice(8)),l.length>1&&h('i',{},l.length));if(k===t)b.setAttribute('aria-current','date');if(k<t)b.classList.add('past');return b};
  const card=k=>{const l=onDay(k);return h('button',{className:'plan',onclick:()=>openDay(k)},l.length?h('img',{src:url(cover(l[0])),alt:''}):h('span',{className:'none'},ico('plus')),h('span',{},h('b',{},dayName(k)),h('span',{className:'mute'},l.length?l.map(setName).join(', '):'Kies een setje')))};
  return[viewChips(),h('div',{className:'plans'},card(t),card(plus(t,1))),h('section',{className:'cal'},h('div',{className:'row between'},h('button',{'aria-label':'Vorige maand',onclick:go(-1)},ico('left')),h('h2',{role:'status'},fmt(month,{month:'long',year:'numeric'})),h('button',{'aria-label':'Volgende maand',onclick:go(1)},ico('right'))),
    h('div',{className:'days'},['ma','di','wo','do','vr','za','zo'].map(d=>h('small',{'aria-hidden':'true'},d)),Array.from({length:lead},()=>h('span')),Array.from({length:n},(_,i)=>cell(plus(month,i))))),
   month.slice(0,7)!==t.slice(0,7)&&h('button',{onclick:()=>{month=null;show()}},'Terug naar deze maand')]}
/* Eén dag: wat staat er, en kies uit alle setjes. */
function openDay(k){const l=onDay(k),was=k<today(),rest=S.sets.filter(s=>!l.includes(s)),put=(s,on)=>guard(async()=>{await setDay(s.id,k,on);show();if(on){shut();toast(`${setName(s)} staat op ${dayName(k).toLowerCase()}`)}else openDay(k)});
  const title=dayName(k);sheet(h('h2',{},title[0].toUpperCase()+title.slice(1)),title!==long(k)&&h('p',{className:'mute'},long(k)),
   l.map(s=>h('div',{className:'planned'},h('button',{className:'set',onclick:()=>openSet(s)},h('img',{src:url(cover(s)),alt:`${setName(s)} bekijken`})),h('div',{},h('b',{},setName(s)),h('button',{onclick:put(s,false)},'Van deze dag halen')))),
   rest.length>0&&h('h3',{style:'margin:18px 0 12px'},l.length?'Nog een setje toevoegen':was?'Wat droeg je?':'Wat doe je aan?'),
   h('div',{className:'grid three'},rest.map(s=>h('button',{className:'set',onclick:put(s,true)},h('img',{src:url(cover(s)),alt:'',loading:'lazy'}),h('div',{},setName(s))))),
   h('div',{className:'row',style:'margin-top:18px'},h('button',{onclick:shut},'Sluiten')))}
/* Vanuit een setje: kies de dag. */
function planSet(s){const t=today(),inp=h('input',{type:'date',value:t}),back=()=>openSet(S.sets.find(x=>x.id===s.id)||s);
  const add=k=>guard(async()=>{const on=!daysOf(S.sets.find(x=>x.id===s.id)||s).includes(k);await setDay(s.id,k,on);show();planSet(S.sets.find(x=>x.id===s.id));toast(on?`Staat op ${dayName(k).toLowerCase()}`:`Van ${dayName(k).toLowerCase()} gehaald`)});
  const near=Array.from({length:8},(_,i)=>plus(t,i-1)),other=daysOf(s).filter(k=>!near.includes(k));
  sheet(h('h2',{},'Wanneer draag je dit?'),h('p',{className:'mute'},'Tik op een dag om het setje erop te zetten of eraf te halen.'),h('div',{className:'chips wrap'},[...near,...other].map(k=>chip([t,plus(t,1),plus(t,-1)].includes(k)?dayName(k):fmt(k,{weekday:'short',day:'numeric',month:'short'}),daysOf(s).includes(k),add(k)))),
   h('label',{className:'f'},'Andere dag',inp),h('div',{className:'row between'},h('button',{onclick:back},'Terug'),h('button',{className:'primary',onclick:()=>{if(!/^\d{4}-\d\d-\d\d$/.test(inp.value)){toast('Kies eerst een dag.');return}if(daysOf(s).includes(inp.value)){toast('Het setje staat al op die dag.');return}add(inp.value)()}},'Op deze dag zetten')))}

/* ---------- wat draag ik echt ---------- */
const ENOUGH=5,LONG=60,NEW=30; // dagen in de kalender voor er iets te zeggen valt; zo lang niet gedragen; zo kort in de kast telt niet mee
/* Per kledingstuk de dagen waarop het gedragen is. Twee setjes met dezelfde broek op één dag tellen als één keer. */
function wears(){const t=today(),m=new Map,all=new Set;for(const s of S.sets)for(const k of daysOf(s))if(k<=t){all.add(k);for(const l of s.layers){let d=m.get(l.item);if(!d)m.set(l.item,d=new Set);d.add(k)}}
  return{of:id=>[...m.get(id)||[]].sort(),days:all.size}}
const shortDay=k=>fmt(k,{day:'numeric',month:'short',...(k.slice(0,4)!==today().slice(0,4)&&{year:'numeric'})}),times=n=>`${n} keer`;
function itemLine(it){const d=wears().of(it.id);return d.length?`${times(d.length)} gedragen, het laatst ${d.at(-1)===today()?'vandaag':fmt(d.at(-1),{day:'numeric',month:'long',year:'numeric'})}`:''}
/* Korte aantekening achter de naam voor de fashion assistent. De functie knipt namen af op 60 tekens. */
function wornName(it,w){if(it.wish||w.days<ENOUGH)return it.name||'';const d=w.of(it.id),x=d.length?`${d.length}x gedragen, laatst ${shortDay(d.at(-1))}`:'nog niet gedragen',n=(it.name||'').slice(0,57-x.length);return n?`${n} (${x})`:x}
function vInzicht(){const w=wears(),t=today(),mine=S.items.filter(i=>!i.wish),d=new Map(mine.map(i=>[i.id,w.of(i.id)])),n=i=>d.get(i.id).length,worn1=mine.filter(n);
  if(!w.days)return[viewChips(),h('div',{className:'empty'},ico('star'),h('h2',{},'Wat draag je echt?'),h('p',{},'Zet in de kalender wat je aanhebt. Dan zie je hier je favorieten en wat er blijft hangen.'),h('button',{className:'primary',onclick:()=>openDay(t)},'Wat heb je vandaag aan?'))];
  const tile=(i,x)=>h('button',{className:'tile',onclick:()=>openItem(i)},h('span',{},h('img',{src:lookUrl(i),alt:'',loading:'lazy'})),h('b',{},i.name||i.type),h('small',{},x)),row=l=>h('div',{className:'tiles'},l);
  const top=[...worn1].sort((a,b)=>n(b)-n(a)||(d.get(b.id).at(-1)>d.get(a.id).at(-1)?1:-1)).slice(0,6),sets=S.sets.map(s=>[s,daysOf(s).filter(k=>k<=t).length]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]).slice(0,3);
  const planned=new Set(S.sets.filter(s=>daysOf(s).some(k=>k>t)).flatMap(s=>s.layers.map(l=>l.item))),old=plus(t,-LONG),idle=mine.filter(i=>!planned.has(i.id)&&(n(i)?d.get(i.id).at(-1)<old:i.at<day(plus(t,-NEW)).getTime())).sort((a,b)=>(d.get(a.id).at(-1)||'').localeCompare(d.get(b.id).at(-1)||'')||a.at-b.at);
  return[viewChips(),h('section',{className:'cal sum'},h('h2',{},`${worn1.length} van je ${mine.length} stukken gedragen`),h('progress',{max:mine.length||1,value:worn1.length}),h('p',{className:'mute'},`Op basis van ${w.days===1?'1 dag':w.days+' dagen'} in je kalender.${w.days<ENOUGH?' Hoe meer dagen je invult, hoe beter dit klopt.':''}`)),
   top.length>0&&h('section',{},h('h2',{},'Je favorieten'),row(top.map(i=>tile(i,times(n(i)))))),
   sets.length>0&&h('section',{},h('h2',{},'Setjes die je het vaakst draagt'),h('div',{className:'grid three'},sets.map(([s,x])=>h('button',{className:'set',onclick:()=>openSet(s)},h('img',{src:url(cover(s)),alt:''}),h('div',{},setName(s),h('div',{className:'mute',style:'padding:0;font-weight:400'},times(x))))))),
   w.days>=ENOUGH&&h('section',{},h('h2',{},'Toe aan een nieuwe kans'),idle.length?[h('p',{className:'mute'},'Dit heb je al een tijd niet aangehad.'),row(idle.slice(0,12).map(i=>tile(i,n(i)?`laatst ${shortDay(d.get(i.id).at(-1))}`:'nog niet gedragen'))),idle.length>12&&h('p',{className:'mute'},`En nog ${idle.length-12} andere.`),
     aiOn()&&h('button',{className:'primary',onclick:()=>aiFrom('Deze stukken draag ik weinig. Hoe kan ik ze leuk combineren met wat ik wel vaak draag?',idle.slice(0,4).map(i=>i.id))},ico('spark'),'Vraag om ideeën')].flat().filter(Boolean):h('p',{className:'mute'},`Hier komt kleding die je ${LONG} dagen niet aanhad. Nieuwe stukken krijgen eerst een maand de tijd.`))].filter(Boolean)}
