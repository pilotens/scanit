// Empirical calibration-library inverse for declared non-human phantom S-parameters only.
import { validateDataset } from './rf-dataset.js';
function calibratedImage(scan,library){
 const validated=validateDataset(scan);if(!validated.ok)throw Error(validated.errors.join("; "));
 if(!library||library.schema!=="scanit.rf.calibration-library.v1"||typeof library.probe!=="string"||!library.probe.trim()||!Array.isArray(library.entries)||library.entries.length<3||library.entries.length>128)throw Error("Invalid calibration library");
 const n=validated.summary.observations;if(n<12||n>2048||n*library.entries.length>100000)throw Error("Unsupported inverse size");
 const signature=d=>JSON.stringify([d.source,d.subject,d.quantity,d.referenceImpedanceOhm,d.complexConvention,d.calibration.id,d.calibration.method,d.calibration.plane,d.calibration.timestamp,d.geometry.frame,d.geometry.units,d.geometry.antennas.map(a=>[a.id,a.x,a.y,a.z]),d.frequenciesHz,d.pairs.map(p=>[p.tx,p.rx])]);
 const sig=signature(scan),vec=v=>v.flat(),diff=(a,b)=>a.map((v,i)=>v-b[i]),norm=v=>Math.hypot(...v),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
 const ref=vec(scan.sweeps.reference.values),y=diff(vec(scan.sweeps.scan.values),ref),noise=norm(diff(vec(scan.sweeps.repeat.values),ref));
 const keys=new Set(),cols=[];
 for(const e of library.entries){
  if(!e||![e.x,e.y,e.z].every(Number.isFinite)||Math.max(Math.abs(e.x),Math.abs(e.y),Math.abs(e.z))>10000)throw Error("Invalid calibration point");
  const key=[e.x,e.y,e.z].join(",");if(keys.has(key))throw Error("Duplicate calibration point");keys.add(key);
  const v=validateDataset(e.dataset);if(!v.ok||signature(e.dataset)!==sig)throw Error("Calibration geometry, frequencies, source or provenance mismatch");
  const r=vec(e.dataset.sweeps.reference.values),rn=norm(diff(vec(e.dataset.sweeps.repeat.values),r));
  if(noise<=0||rn<=0)throw Error("Nonzero repeat measurements required for inversion");
  if(norm(diff(r,ref))>3*Math.max(noise,rn))throw Error("Reference mismatch exceeds exploratory repeatability gate");
  const k=diff(vec(e.dataset.sweeps.scan.values),r);if(norm(k)<5*rn)throw Error("Calibration probe response below repeatability gate");
  cols.push(k);
 }
 const train=[],test=[];for(let i=0;i<n;i++)((i%5===0)?test:train).push(2*i,2*i+1);
 const select=(v,ix)=>ix.map(i=>v[i]),Y=select(y,train),T=select(y,test);
 const rawNorm=norm(y),zero=cols.map(()=>0),coords=library.entries.map(({x,y,z})=>({x,y,z}));
 const output=(coeff,reason,fit=0,held=0,ambiguity=null)=>{
  const max=Math.max(0,...coeff);return {source:scan.source,probe:library.probe,reason,accepted:reason==="experimental-fit",trainFit:fit,holdoutFit:held,ambiguity,deltaToRepeat:rawNorm/noise,trainObservations:train.length/2,holdoutObservations:test.length/2,cells:coords.map((p,i)=>({...p,coefficient:coeff[i],value:max>0?coeff[i]/max:0}))};
 };
 if(rawNorm<3*noise)return output(zero,"weak-residual");
 const A=cols.map(v=>select(v,train)),B=cols.map(v=>select(v,test)),scale=A.map(norm);
 if(scale.some(v=>v<1e-12))throw Error("Unobservable calibration point");
 const U=A.map((v,i)=>v.map(x=>x/scale[i])),m=train.length,N=U.length;
 const fw=x=>{const out=Array(m).fill(0);for(let i=0;i<N;i++)for(let j=0;j<m;j++)out[j]+=U[i][j]*x[i];return out;},adj=v=>U.map(u=>dot(u,v));
 let v=Array.from({length:N},(_,i)=>Math.sin(i*1.173)+.5),L=1;for(let k=0;k<16;k++){v=adj(fw(v));L=norm(v);if(!L)break;v=v.map(x=>x/L);}L=Math.max(1,L*1.2);
 const lambda=.04*Math.max(0,...adj(Y));let x=zero.slice(),z=zero.slice(),t=1;
 for(let k=0;k<180;k++){const g=adj(diff(fw(z),Y)),next=z.map((v,i)=>Math.max(0,v-(g[i]+lambda)/L)),nt=(1+Math.sqrt(1+4*t*t))/2;z=next.map((v,i)=>v+(t-1)/nt*(v-x[i]));x=next;t=nt;}
 const coeff=x.map((v,i)=>v/scale[i]),pred=Array(test.length).fill(0);
 for(let i=0;i<N;i++)for(let j=0;j<test.length;j++)pred[j]+=B[i][j]*coeff[i];
 const fit=1-norm(diff(fw(x),Y))**2/Math.max(1e-30,norm(Y)**2),held=1-norm(diff(pred,T))**2/Math.max(1e-30,norm(T)**2);
 const peak=coeff.indexOf(Math.max(...coeff));
 let ambiguity=0;for(let i=0;i<N;i++)if(i!==peak)ambiguity=Math.max(ambiguity,dot(U[peak],U[i]));
 const reason=fit<.65?"poor-fit":held<.5?"holdout-failed":ambiguity>.98?"ambiguous":"experimental-fit";
 return output(coeff,reason,fit,held,ambiguity);
}

function calibrationFixture(kind="target"){
 if(!["target","double","null","mismatch","unknown"].includes(kind))throw Error("Invalid fixture");
 const antennas=[[-36,0,-12],[36,0,-12],[0,-36,12],[0,36,12],[-24,24,24],[24,-24,24]].map(([x,y,z],i)=>({id:"A"+i,x,y,z}));
 const pairs=[];for(let a=0;a<antennas.length;a++)for(let b=a+1;b<antennas.length;b++)pairs.push({tx:antennas[a].id,rx:antennas[b].id});
 const frequenciesHz=[600000000,800000000,1000000000,1200000000,1400000000];
 const channels=frequenciesHz.flatMap(f=>pairs.map(p=>({f,a:antennas.find(a=>a.id===p.tx),b:antennas.find(a=>a.id===p.rx)})));
 const reference=channels.map((c,i)=>[.08*Math.cos(i*.47),.08*Math.sin(i*.47)]);
 let seed=8123;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return(seed+.5)/4294967296;};
 const noisy=(values,sigma)=>values.map(v=>v.map(x=>x+sigma*(rand()+rand()+rand()+rand()-2)));
 const response=(p,variant)=>channels.map(({f,a,b},i)=>{
  const d1=Math.hypot(p.x-a.x,p.y-a.y,p.z-a.z),d2=Math.hypot(p.x-b.x,p.y-b.y,p.z-b.z),path=d1+d2;
  const phase=-2*Math.PI*f*1e-9*path/(variant?99:100)+.15*Math.sin(i*.31),amp=.014*Math.exp(-path*.01)*(variant?1+.025*Math.cos(i):1);
  return [amp*Math.cos(phase),amp*Math.sin(phase)];
 });
 const make=(delta,variant=false)=>{
 const id="synthetic-library";const ref=reference.map(v=>[...v]);return {schema:"scanit.rf.phantom.v1",source:"synthetic",subject:"non-human-phantom",quantity:"complex-s-parameter",complexConvention:"re+jim",referenceImpedanceOhm:50,calibration:{id,method:"Algebraic fixture, not instrument or FDTD",plane:"synthetic port",timestamp:"2026-01-01T00:00:00Z"},geometry:{units:"mm",frame:"synthetic xyz",antennas},frequenciesHz,pairs,sweeps:{reference:{calibrationId:id,timestamp:"2026-01-01T00:01:00Z",values:ref},scan:{calibrationId:id,timestamp:"2026-01-01T00:02:00Z",values:noisy(ref.map((v,i)=>v.map((x,j)=>x+delta[i][j])),variant?.00006:.00003)},repeat:{calibrationId:id,timestamp:"2026-01-01T00:03:00Z",values:noisy(ref,.00003)}}};
 };
 const entries=[];for(let z=-12;z<=12;z+=12)for(let y=-12;y<=12;y+=12)for(let x=-12;x<=12;x+=12){const p={x,y,z};entries.push({...p,dataset:make(response(p,false))});}
 const truth=kind==="null"?[]:kind==="double"?[{x:-12,y:12,z:0},{x:12,y:-12,z:12}]:kind==="unknown"?[{x:27,y:25,z:15}]:[{x:12,y:-12,z:0}];
 let delta=channels.map(()=>[0,0]);for(const p of truth){const r=response(p,true);delta=delta.map((v,i)=>v.map((x,j)=>x+r[i][j]));}
 const scan=make(delta,true);if(kind==="mismatch")scan.geometry={...scan.geometry,frame:"mismatched"};
 return {scan,library:{schema:"scanit.rf.calibration-library.v1",probe:"Synthetic positive point contrast, arbitrary units",entries},truth};
}
export { calibratedImage,calibrationFixture };
