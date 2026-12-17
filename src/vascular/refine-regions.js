// Reduced exact-tangent inversion with disjoint fixed spatial basis regions. Not unrestricted tomography.
import {tissueVolume} from './tissue-volume.js';
import {tangentVolume} from './tangent-volume.js';
function refineRegions(measured,regions,{trainSources=[0],validationSources=[1],iterations=1,ridge=.001,pruneThreshold=0}={}){
 if(!measured?.finite||measured.spacing!==4||!Array.isArray(regions)||regions.length<1||regions.length>4||!Number.isInteger(iterations)||iterations<1||iterations>3||!Number.isFinite(ridge)||ridge<.000001||ridge>.1||!Number.isFinite(pruneThreshold)||pruneThreshold<0||pruneThreshold>.2)throw Error("Invalid region inverse");
 if(!Array.isArray(trainSources)||!Array.isArray(validationSources)||!Array.isArray(measured.sources)||!Array.isArray(measured.ports))throw Error("Invalid source split");
 const all=[...trainSources,...validationSources];
 if(!trainSources.length||!validationSources.length||new Set(all).size!==all.length||all.some(i=>!Number.isInteger(i)||!measured.sources.includes(i)||!measured.ports[i]))throw Error("Invalid disjoint source split");
 const validSites=new Set(validationSources.map(i=>measured.ports[i].site));
 if(trainSources.some(i=>validSites.has(measured.ports[i].site)))throw Error("Source sites overlap");
 const key=p=>[p.x,p.y,p.z].join(","),grid=new Set(measured.grid.map(key)),seen=new Set(),ids=new Set();
 const basis=regions.map(r=>{
  if(!r||typeof r.id!=="string"||!r.id.trim()||ids.has(r.id)||!Array.isArray(r.cells)||!r.cells.length||!Number.isFinite(r.de)||!Number.isFinite(r.ds)||r.de<0||r.de>20||r.ds<0||r.ds>.8)throw Error("Invalid region");
  ids.add(r.id);const cells=r.cells.map(p=>{const k=key(p);if(!grid.has(k)||seen.has(k))throw Error("Regions must be disjoint lattice cells");seen.add(k);return {x:p.x,y:p.y,z:p.z};});
  return {id:r.id,cells,de:r.de,ds:r.ds};
 });
 if(seen.size>80)throw Error("Too many region cells");
 const opts={steps:measured.steps,spacing:4,array:measured.array},n=2*basis.length;
 const pack=x=>basis.flatMap((r,i)=>r.cells.map(p=>({...p,de:x[2*i],ds:.04*x[2*i+1]})));
 const report=x=>basis.map((r,i)=>({id:r.id,de:x[2*i],ds:.04*x[2*i+1]}));
 const extract=(s,sources,derivative=false)=>sources.flatMap(a=>s.freqs.flatMap((_,k)=>s.ports.flatMap((p,b)=>p.site===s.ports[a].site||(trainSources.includes(a)&&validSites.has(p.site))?[]:Array.from((derivative?s.derivative:s.data)[k][s.sources.indexOf(a)].slice(2*b,2*b+2)))));
 const y=extract(measured,trainSources),v=extract(measured,validationSources),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),loss=(a,b)=>a.reduce((s,x,i)=>s+(x-b[i])**2,0);
 const base=tissueVolume({...opts,sources:all}),b0=loss(y,extract(base,trainSources)),h0=loss(v,extract(base,validationSources));
 if(!y.length||!v.length||!Number.isFinite(b0)||!Number.isFinite(h0))throw Error("Invalid observations");
 if(b0<1e-30)return {reason:"weak-residual",regions:[],cells:[],history:[],diagnostics:[],trainSources,validationSources};
 let x=basis.flatMap(r=>[r.de,r.ds/.04]),current=tissueVolume({...opts,sources:all,contrast:pack(x)}),tr=loss(y,extract(current,trainSources)),he=loss(v,extract(current,validationSources));
 const history=[{iteration:0,regions:report(x),trainFit:1-tr/b0,validationFit:1-he/Math.max(h0,1e-30)}],diagnostics=[];
 for(let it=1;it<=iterations;it++){
  const contrast=pack(x),cols=[];
  for(let i=0;i<n;i++){
   const direction=basis[Math.floor(i/2)].cells.map(p=>({...p,de:i%2===0?1:0,ds:i%2===1?.04:0}));
   const d=tangentVolume({...opts,sources:trainSources,contrast,direction});if(!d.finite)throw Error("Nonfinite tangent");
   cols.push(extract(d,trainSources,true));
  }
  const pred=extract(current,trainSources),res=y.map((a,i)=>a-pred[i]),G=cols.map(a=>cols.map(b=>dot(a,b))),rhs=cols.map(a=>dot(a,res));
  const trace=G.reduce((s,a,i)=>s+a[i],0),fro=G.reduce((s,a)=>s+dot(a,a),0);
  const maxDiag=Math.max(...G.map((a,i)=>a[i]),1e-30),lam=ridge*maxDiag;
  diagnostics.push({iteration:it,parameters:n,trainingReal:y.length,effectiveDimension:trace*trace/Math.max(fro,1e-60),ridge:lam});
  // Solve the small regularized normal equations with pivoting.
  const A=G.map((a,i)=>[...a.map((z,j)=>z+(i===j?lam:0)),rhs[i]]);
  for(let k=0;k<n;k++){
   let p=k;for(let i=k+1;i<n;i++)if(Math.abs(A[i][k])>Math.abs(A[p][k]))p=i;
   [A[k],A[p]]=[A[p],A[k]];
   if(Math.abs(A[k][k])<1e-30)throw Error("Singular region inverse");
   const q=A[k][k];for(let j=k;j<=n;j++)A[k][j]/=q;
   for(let i=0;i<n;i++)if(i!==k){const f=A[i][k];for(let j=k;j<=n;j++)A[i][j]-=f*A[k][j];}
  }
  const delta=A.map(a=>a[n]);let improved=false;
  for(const alpha of [1,.5]){
   const next=x.map((a,i)=>Math.max(0,Math.min(20,a+alpha*delta[i])));
   const candidate=tissueVolume({...opts,sources:all,contrast:pack(next)}),err=loss(y,extract(candidate,trainSources));
   if(candidate.finite&&err<tr*.999){
    current=candidate;x=next;tr=err;he=loss(v,extract(current,validationSources));history.push({iteration:it,regions:report(x),trainFit:1-tr/b0,validationFit:1-he/Math.max(h0,1e-30)});improved=true;break;
   }
  }
  if(!improved)break;
 }
 // Propose deletion based on training-fitted amplitudes, then verify with a fresh forward solve.
 const magnitudes=basis.map((_,i)=>Math.hypot(x[2*i]/10,x[2*i+1]/10)),max=Math.max(...magnitudes);
 let pruning={removed:[],proposed:[],accepted:false};
 if(pruneThreshold>0&&max>0){
  const indices=magnitudes.flatMap((v,i)=>v<pruneThreshold*max?[i]:[]);
  if(indices.length&&indices.length<basis.length){
   const next=x.slice();for(const i of indices){next[2*i]=0;next[2*i+1]=0;}
   const proposed=indices.map(i=>basis[i].id);pruning={removed:[],proposed,accepted:false};
   const candidate=tissueVolume({...opts,sources:all,contrast:pack(next)}),err=loss(y,extract(candidate,trainSources));
   // Absolute increase at most 0.1% of uncorrected training squared residual.
   if(candidate.finite&&err<=tr+.001*b0){
    x=next;tr=err;he=loss(v,extract(candidate,validationSources));
    pruning={removed:proposed,proposed,accepted:true};
    history.push({iteration:history.at(-1).iteration+1,regions:report(x),trainFit:1-tr/b0,validationFit:1-he/Math.max(h0,1e-30)});
   }
  }
 }
 return {pruning,reason:history.length===1?"no-improvement":history.at(-1).validationFit<history[0].validationFit?"validation-degraded":"experimental-refinement",regions:report(x),cells:pack(x).filter(p=>p.de!==0||p.ds!==0),history,diagnostics,trainSources,validationSources};
}
export {refineRegions};
