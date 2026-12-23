'use strict';
/* Wachtscherm na het inloggen: twee kastdeuren die opengaan zodra de kleding binnen is. */
let onPull=null;
const WAITS=['De hangers worden rechtgehangen','De jurken worden gladgestreken','De schoenen worden netjes neergezet','Nog even alles op kleur leggen'];
const DRESS=['M34 30q8 7 16 7t16-7l16 10-6 16-9-3v43H33V53l-9 3-6-16z','M38 30q5 9 12 9t12-9l5 3-3 24 16 41q-30 9-60 0l16-41-3-24z','M33 32h34l7 66H56l-6-44-6 44H26z','M35 32h30l15 56q-30 11-60 0z'];
async function openCloset(work){const calm=matchMedia('(prefers-reduced-motion: reduce)').matches,wait=ms=>new Promise(r=>setTimeout(r,ms)),t0=Date.now();
  const swing=svg('swing','0 0 100 112','<path d="M50 22v-5q0-3 3-5a6 6 0 1 0-9-5" fill="none" stroke="#f1edf4" stroke-width="2.500" stroke-linecap="round"/><path d="M50 21 24 35h52z" fill="none" stroke="#dcb58a" stroke-width="3.500" stroke-linejoin="round"/>'+DRESS.map((d,i)=>`<path class="g g${i}" d="${d}"/>`).join(''));
  const head=h('h2',{},'We maken je kast open'),line=h('p',{},WAITS[0]),bar=h('progress',{max:1,value:0,'aria-label':'Voortgang'}),skip=h('button',{hidden:true},'Alvast openen');bar.removeAttribute('value');
  const box=h('div',{className:'opening',role:'status'},h('div',{className:'door l'},h('i'),h('i'),h('b')),h('div',{className:'door r'},h('i'),h('i'),h('b')),h('div',{className:'inside'},swing,head,line,bar,skip));
  document.body.append(box);const app=[$('#main'),$('nav')];app.forEach(e=>e.inert=true);
  let n=0,counted=false;const talk=setInterval(()=>{if(!counted)line.textContent=WAITS[++n%WAITS.length]},2400),late=setTimeout(()=>skip.hidden=false,15000);
  onPull=(k,all)=>{counted=true;bar.max=all;bar.value=k;line.textContent=`${k} van ${all} ${all===1?'kledingstuk':'kledingstukken'} opgehangen`};
  try{const job=work();await Promise.race([job,new Promise(r=>skip.onclick=r)]);
    if(sess){if(!syncErr)head.textContent='Je kast is klaar';
      // wacht kort tot de kleding die in beeld komt echt aan de hanger hangt
      const ready=()=>[...document.querySelectorAll('.ph')].every(e=>e.classList.contains('ready')||!S.items.find(i=>i.id===e.dataset.id)?.cutout||e.getBoundingClientRect().top>innerHeight||e.getBoundingClientRect().left>innerWidth);
      await wait(Math.max(300,1800-(Date.now()-t0)));for(let i=0;i<25&&!ready();i++)await wait(100);
      box.classList.add('open');await wait(calm?350:1500)}}
  finally{onPull=null;clearInterval(talk);clearTimeout(late);app.forEach(e=>e.inert=false);box.remove()}
  if(sess&&syncErr)toast(syncErr);setTimeout(upgradeSets,1500)}
