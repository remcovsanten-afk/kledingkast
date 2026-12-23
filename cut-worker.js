// Herkent het kledingstuk (of de persoon) op een foto. Draait op het toestel zelf, los van het scherm.
import * as ort from './ml/ort.wasm.min.mjs';
ort.env.wasm.numThreads=1;ort.env.wasm.wasmPaths=new URL('ml/',import.meta.url).href;
const N=320,SIZE=44173029;let ses=null;
async function model(){const r=await fetch(new URL('ml/silueta.onnx',import.meta.url));if(!r.ok)throw new Error('model '+r.status);
  const rd=r.body.getReader(),buf=new Uint8Array(SIZE);let n=0,p=-1;for(;;){const{done,value}=await rd.read();if(done)break;buf.set(value,n);n+=value.length;const q=Math.floor(n/SIZE*100);if(q!==p){p=q;postMessage({progress:q})}}
  if(n!==SIZE)throw new Error('model onvolledig');return ort.InferenceSession.create(buf,{executionProviders:['wasm']})}
let q=Promise.resolve();
onmessage=({data:{id,px}})=>{q=q.then(async()=>{try{ses??=model();const s=await ses.catch(e=>{ses=null;throw e});
  let mx=1;for(let i=0;i<px.length;i++)if(i%4<3&&px[i]>mx)mx=px[i];const f=new Float32Array(3*N*N),M=[.485,.456,.406],S=[.229,.224,.225];
  for(let i=0;i<N*N;i++)for(let c=0;c<3;c++)f[c*N*N+i]=(px[i*4+c]/mx-M[c])/S[c];
  const out=await s.run({[s.inputNames[0]]:new ort.Tensor('float32',f,[1,3,N,N])}),d=out[s.outputNames[0]].data;let lo=1e9,hi=-1e9;for(let i=0;i<N*N;i++){if(d[i]<lo)lo=d[i];if(d[i]>hi)hi=d[i]}
  const m=new Float32Array(N*N);for(let i=0;i<N*N;i++)m[i]=hi>.3?(d[i]-lo)/(hi-lo):0;postMessage({id,m},[m.buffer])}catch(e){postMessage({id,error:String(e&&e.message||e)})}})};
