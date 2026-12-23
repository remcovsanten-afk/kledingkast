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
const viewChips=()=>h('div',{className:'chips'},[['lijst','Alle setjes'],['agenda','Kalender']].map(([v,t])=>chip(t,setView===v,()=>{setView=v;month=null;show()})));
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
