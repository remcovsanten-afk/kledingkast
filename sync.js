'use strict';
/* Login en synchronisatie. Het toestel houdt een eigen kopie; wijzigingen gaan naar Supabase zodra dat kan.
   Per onderdeel: _d = nog te versturen, _e = wijzigingsteller, _p = pad van de foto online, _n = foto nog te versturen. */
const CLOUD=typeof CONFIG!=='undefined'&&!!CONFIG.url&&!!CONFIG.key;
const imgKey=s=>s==='sets'?'thumb':'img';
const pathOf=new WeakMap();
let sess=null,refreshing=null,syncing=null,syncAgain=false,syncTimer=0,syncErr='';
try{sess=JSON.parse(localStorage.getItem('kk-sessie'))}catch{}
const setSess=s=>{sess=s;try{s?localStorage.setItem('kk-sessie',JSON.stringify(s)):localStorage.removeItem('kk-sessie')}catch{}};
class LoginError extends Error{}
async function auth(path,body,method='POST',token){const r=await fetch(CONFIG.url+'/auth/v1/'+path,{method,headers:{apikey:CONFIG.key,'content-type':'application/json',...(token&&{authorization:'Bearer '+token})},body:body&&JSON.stringify(body)});
  const j=await r.json().catch(()=>({}));if(!r.ok){const e=[400,401,403].includes(r.status)?new LoginError(j.error_code||j.msg||'login'):new Error('auth '+r.status);e.code=j.error_code;throw e}return j}
const keep=j=>setSess({a:j.access_token,r:j.refresh_token,x:Date.now()+(j.expires_in-60)*1000,mail:j.user?.email||sess?.mail,u:j.user?.id||sess?.u});
async function token(force){if(!sess)throw new LoginError('geen sessie');if(!force&&Date.now()<sess.x)return sess.a;
  refreshing??=auth('token?grant_type=refresh_token',{refresh_token:sess.r}).then(keep).finally(()=>refreshing=null);await refreshing;return sess.a}
async function api(path,opt={},retry=true){const t=await token();const r=await fetch(CONFIG.url+path,{...opt,headers:{apikey:CONFIG.key,authorization:'Bearer '+t,...opt.headers}});
  if(r.status===401&&retry){await token(true);return api(path,opt,false)}
  if(!r.ok){const e=new Error('server '+r.status+' '+(await r.text()).slice(0,200));e.status=r.status;throw e}return r}
const upsert=row=>api('/rest/v1/things?on_conflict=owner,id',{method:'POST',headers:{'content-type':'application/json',prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({...row,owner:sess.u})});
const dropFile=p=>p&&api('/storage/v1/object/kast/'+p,{method:'DELETE'}).catch(e=>console.warn('Oude foto niet opgeruimd',e));

const strip=v=>Object.fromEntries(Object.entries(v).filter(([k])=>!k.startsWith('_')));
/* Aangeroepen vlak voor elke lokale opslag. */
function markDirty(s,v){const cur=S[s].find(x=>x.id===v.id),b=v[imgKey(s)];v._p=cur?._p;v._e=(cur?._e||0)+1;v._d=1;v._n=!v._p||pathOf.get(b)!==v._p?1:0}
function indexPaths(){for(const s of['items','sets','photos'])for(const v of S[s])if(v._p&&!v._n)pathOf.set(v[imgKey(s)],v._p)}
const pending=()=>['items','sets','photos'].reduce((n,s)=>n+S[s].filter(v=>v._d).length,0)+Object.keys(S.del).length+S.metaDirty.size;
const later=()=>{if(!CLOUD||!sess)return;clearTimeout(syncTimer);syncTimer=setTimeout(sync,800)};

/* Elk account heeft een eigen kast. Controleer voor het versturen of de kopie op dit toestel bij dit account hoort. */
async function wipe(){for(const s of STORES)if(db)await tx(s,'readwrite',o=>o.clear());await lookDb(o=>o.clear()).catch(()=>{});try{localStorage.removeItem('kk-ai-ok')}catch{}}
let split=false;
async function claim(){if(!sess.u)await token(true);if(split&&S.wie===sess.u)return;
  await api('/rest/v1/things?select=owner&limit=1');split=true; // mislukt zolang supabase/eigen-kasten.sql nog niet is uitgevoerd
  if(S.wie===sess.u)return;if(S.wie){await wipe();location.reload();return new Promise(()=>{})}
  // Kopie uit de tijd van de gedeelde kast: houd alleen wat online van dit account is, en wat nog nooit online stond.
  const mine=new Set;for(let o=0;;o+=500){const l=await(await api(`/rest/v1/things?select=id&deleted=is.false&order=id&limit=500&offset=${o}`)).json();l.forEach(r=>mine.add(r.id));if(l.length<500)break}
  let gone=0;for(const s of['items','sets','photos'])for(const v of[...S[s]])if(v._p&&!mine.has(v.id)){await del(s,v.id);S[s]=S[s].filter(x=>x.id!==v.id);gone++}
  for(const id in S.del)if(!mine.has(id))delete S.del[id];await saveDel();
  for(const[id,v]of[['cats',DEFCATS.slice()],['me',null],['stijl','']])if(!mine.has('meta-'+id)&&gone){S[id]=v;S.metaDirty.delete(id);await del('meta',id)}
  S.since=null;await del('meta','since');S.wie=sess.u;await put('meta',{id:'wie',v:S.wie});if(gone){reset();show()}}
async function push(){
  for(const s of['photos','items','sets'])for(const id of S[s].filter(v=>v._d).map(v=>v.id)){const v=S[s].find(x=>x.id===id);if(!v||!v._d)continue;
    const e=v._e,k=imgKey(s),b=v[k],row=strip(v);let p=v._p,old=null;delete row[k];
    if(v._n){old=p;p=sess.u+'/'+id+'-'+uid();await api('/storage/v1/object/kast/'+p,{method:'POST',headers:{'content-type':b.type},body:b})}
    await upsert({id,s,data:{...row,path:p},deleted:false});
    const c=S[s].find(x=>x.id===id);if(c){c._p=p;pathOf.set(b,p);if(c._e===e)c._d=c._n=0;else c._n=pathOf.get(c[k])===p?0:1;await put(s,c)}
    else if(S.del[id])S.del[id].p=p; // intussen verwijderd: dan ook dit bestand opruimen
    if(old)await dropFile(old)}
  for(const[id,d]of Object.entries(S.del)){await upsert({id,s:d.s,data:{},deleted:true});await dropFile(d.p);delete S.del[id];await saveDel()}
  for(const id of[...S.metaDirty]){const v=S[id];await upsert({id:'meta-'+id,s:'meta',data:{v},deleted:false});if(S[id]===v){S.metaDirty.delete(id);await put('meta',{id,v})}}}
async function pull(){let rows=[];const since=S.since?new Date(Date.parse(S.since)-60000).toISOString():'1970-01-01T00:00:00Z';
  for(let o=0;;o+=500){const l=await(await api(`/rest/v1/things?select=*&updated_at=gt.${encodeURIComponent(since)}&order=updated_at,id&limit=500&offset=${o}`)).json();rows.push(...l);if(l.length<500)break}
  let changed=false,missed=false;const last=rows.at(-1)?.updated_at,rank={photos:0,items:1,sets:2,meta:3};rows.sort((a,b)=>rank[a.s]-rank[b.s]);
  const todo=rows.filter(r=>r.s==='items'&&!r.deleted).length;let got=0;if(todo)onPull?.(0,todo);
  for(const r of rows){if(r.s==='items'&&!r.deleted)onPull?.(++got,todo);if(r.s==='meta'){const id=r.id.slice(5);if(!['cats','me','stijl'].includes(id)||S.metaDirty.has(id)||JSON.stringify(S[id])===JSON.stringify(r.data.v))continue;S[id]=r.data.v;await put('meta',{id,v:S[id]});if(id==='me'&&!W.layers.length)W.photo=S.me;changed=true;continue}
    if(!['items','sets','photos'].includes(r.s)||S.del[r.id])continue;const cur=()=>S[r.s].find(x=>x.id===r.id);let c=cur();if(c?._d)continue;
    if(r.deleted){if(c){await del(r.s,r.id);S[r.s]=S[r.s].filter(x=>x.id!==r.id);changed=true}continue}
    if(c&&c._u===r.updated_at)continue;const k=imgKey(r.s),{path,...data}=r.data;let b=c&&c._p===path?c[k]:null;
    if(!b)try{b=await(await api('/storage/v1/object/authenticated/kast/'+path)).blob()}catch(e){if(![400,404].includes(e.status))throw e;console.warn(e);missed=true;continue}
    c=cur();if(c?._d||S.del[r.id])continue;const v={...data,id:r.id,[k]:b,_p:path,_u:r.updated_at,_e:c?._e||0,_d:0,_n:0};
    if(r.s==='items'){if(!TYPES.includes(v.type))v.type='Accessoire';if(!/^https?:\/\//i.test(v.link||''))v.link=''}
    pathOf.set(b,path);await put(r.s,v);const i=S[r.s].findIndex(x=>x.id===v.id);i<0?S[r.s].push(v):S[r.s][i]=v;changed=true}
  if(last&&!missed){S.since=last;await put('meta',{id:'since',v:last})}
  if(changed){for(const s of['items','sets','photos'])S[s].sort((a,b)=>b.at-a.at);refresh()}}
/* Teken opnieuw, maar gooi niets onder haar vingers weg terwijl ze een setje maakt. */
function refresh(){const n=W.layers.length;W.layers=W.layers.filter(l=>S.items.some(i=>i.id===l.item));if(W.layers.length!==n)W.sel=-1;if(tab==='advies'&&(A.busy||document.activeElement?.id==='vraag'))return;if(tab!=='maken'||W.layers.length!==n||!W.layers.length)show()}
function sync(){if(!CLOUD||!sess)return Promise.resolve();if(syncing){syncAgain=true;return syncing}
  return syncing=(async()=>{try{do{syncAgain=false;await claim();await push();await pull()}while(syncAgain);syncErr=''}
    catch(e){console.warn(e);if(e instanceof LoginError){setSess(null);loginScreen('Log opnieuw in om verder te gaan.')}else if(e.status===403){syncErr='Dit account heeft geen toegang tot de app.';toast(syncErr)}
      else{syncErr='Nog niet alles is online opgeslagen. Dat wordt vanzelf opnieuw geprobeerd.';clearTimeout(syncTimer);syncTimer=setTimeout(sync,30000)}}
    finally{syncing=null}})()}
if(CLOUD){addEventListener('online',()=>sync());document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()})}

const chrome=on=>{$('nav').hidden=!on;$('#btnMe').hidden=!on;aiTab();document.body.classList.toggle('locked',!on);$('.shut')?.remove();if(!on)document.body.prepend(h('div',{className:'shut'},h('div',{className:'door l'},h('i'),h('i'),h('b')),h('div',{className:'door r'},h('i'),h('i'),h('b'))))};
function loginScreen(msg){if(dlg.open)shut();chrome(false);$('#title').textContent='Kledingkast';$('#sub').textContent='';
  const mail=h('input',{type:'email',autocomplete:'username',required:true,value:''}),pw=h('input',{type:'password',autocomplete:'current-password',required:true}),err=h('p',{role:'alert',className:'danger'},msg||''),btn=h('button',{type:'submit',className:'primary wide'},'Inloggen');
  $('#main').replaceChildren(h('form',{className:'empty',onsubmit:async e=>{e.preventDefault();btn.disabled=true;err.textContent='';try{keep(await auth('token?grant_type=password',{email:mail.value.trim(),password:pw.value}));if(S.wie&&S.wie!==sess.u){const n=pending();if(n&&!confirm(`Op dit toestel staan nog ${n} wijziging(en) van een ander account die niet online staan. Die gaan verloren. Toch doorgaan?`)){setSess(null);return}await wipe();location.reload();return}await openCloset(()=>{chrome(true);show('kast');aiCheck();return sync()})}
    catch(x){console.warn(x);err.textContent=x instanceof LoginError?'E-mailadres of wachtwoord klopt niet.':x instanceof TypeError?'Geen verbinding. Controleer je internet.':'Inloggen lukt nu niet. Probeer het later opnieuw.'}finally{btn.disabled=false}}},
    ico('hanger'),h('h2',{},'Welkom bij je kledingkast'),h('label',{className:'f'},'E-mailadres',mail),h('label',{className:'f'},'Wachtwoord',pw),err,btn))}
async function logout(){await sync();const n=pending();if(!sess)return;if(!confirm(n?`${n} wijziging(en) staan nog niet online en gaan verloren. Toch uitloggen?`:'Uitloggen? De kast blijft online bewaard en verdwijnt van dit toestel.'))return;
  const t=sess.a;setSess(null);clearTimeout(syncTimer);if(syncing)await syncing;auth('logout?scope=local',null,'POST',t).catch(()=>{});await wipe();location.reload()}
function accountBox(){if(!CLOUD)return[];const n=pending();return[h('h2',{style:'margin-top:28px'},'Account'),h('p',{className:'mute'},`Ingelogd als ${sess?.mail||''}. `+(syncErr||(n?`${n} wijziging(en) worden nog online opgeslagen.`:'Alles is online opgeslagen.'))),
  h('div',{className:'row'},h('button',{onclick:passwordSheet},'Wachtwoord wijzigen'),h('button',{className:'danger',onclick:guard(logout)},'Uitloggen'))]}
function passwordSheet(){const a=h('input',{type:'password',autocomplete:'new-password',minLength:10,required:true}),err=h('p',{role:'alert',className:'danger'});
  sheet(h('form',{onsubmit:async e=>{e.preventDefault();try{await auth('user',{password:a.value},'PUT',await token());shut();toast('Wachtwoord gewijzigd')}catch(x){console.warn(x);err.textContent=x.code==='same_password'?'Kies een ander wachtwoord dan je huidige.':'Wijzigen lukte niet. Log uit, log weer in en probeer het opnieuw.'}}},
   h('h2',{},'Wachtwoord wijzigen'),h('label',{className:'f'},'Nieuw wachtwoord (minstens 10 tekens)',a),err,h('div',{className:'row between'},h('button',{type:'button',onclick:shut},'Annuleren'),h('button',{className:'primary',type:'submit'},'Wijzigen'))))}
