// Reduced two-parameter Gauss-Newton refinement with exact discrete Jv; fixed supplied mask, nonnegative contrasts only.
import { tissueVolume } from './tissue-volume.js';
import { tangentVolume } from './tangent-volume.js';
function refineMaterial(measured,seed,{trainSources=[0],validationSources=[1],iterations=2}={}){
 if(!measured?.finite||measured.spacing!==4||!Array.isArray(seed)||!seed.length||seed.length>80||!Number.isInteger(iterations)||iterations<1||iterations>4)throw Error("Invalid reduced inverse input");
 if(!Array.isArray(trainSources)||!Array.isArray(validationSources)||!Array.isArray(measured.sources)||!Array.isArray(measured.ports))throw Error("Invalid source split");
 const all=[...trainSources,...validationSources];
 if(!trainSources.length||!validationSources.length||new Set(all).size!==all.length||all.some(i=>!measured.sources.includes(i)))throw Error("Invalid disjoint source split");
 const validationSites=new Set(validationSources.map(i=>measured.ports[i].site));
 if(trainSources.some(i=>validationSites.has(measured.ports[i].site)))throw Error("Source sites must be disjoint");
 const opts={steps:measured.steps,spacing:4,array:measured.array};
 const cells=seed.map(({x,y,z})=>({x,y,z})),key=p=>[p.x,p.y,p.z].join(",");
 if(new Set(cells.map(key)).size!==cells.length||cells.some(p=>!measured.grid.some(g=>key(g)===key(p))))throw Error("Invalid seed mask");
 if(seed.some(p=>!Number.isFinite(p.de)||!Number.isFinite(p.ds)||p.de!==seed[0].de||p.ds!==seed[0].ds))throw Error("Uniform seed coefficients required");
 // Restrict to a positive contrast search to avoid nondifferentiable material clamps.
 const clip=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
 let de=clip(seed[0].de,0,20),ds=clip(seed[0].ds,0,.8);
 const patches=(de,ds)=>cells.map(p=>({...p,de,ds}));
 const extract=(s,sources,derivative=false)=>sources.flatMap(a=>s.freqs.flatMap((_,k)=>s.ports.flatMap((p,b)=>p.site===s.ports[a].site||(trainSources.includes(a)&&validationSites.has(p.site))?[]:Array.from((derivative?s.derivative:s.data)[k][s.sources.indexOf(a)].slice(2*b,2*b+2)))));
 const y=extract(measured,trainSources),v=extract(measured,validationSources);
 const loss=(a,b)=>a.reduce((s,x,i)=>s+(x-b[i])**2,0);
 const base=tissueVolume({...opts,sources:all}),b0=loss(y,extract(base,trainSources)),h0=loss(v,extract(base,validationSources));
 if(y.length===0||v.length===0||!Number.isFinite(b0)||!Number.isFinite(h0))throw Error("Invalid observations");
 if(b0<1e-30)return {cells:[],history:[],trainSources,validationSources,reason:"weak-residual"};
 let current=tissueVolume({...opts,sources:all,contrast:patches(de,ds)});
 let train=loss(y,extract(current,trainSources)),held=loss(v,extract(current,validationSources));
 const history=[{iteration:0,de,ds,trainFit:1-train/Math.max(b0,1e-30),validationFit:1-held/Math.max(h0,1e-30)}];
 for(let i=1;i<=iterations;i++){
  const contrast=patches(de,ds),d1=tangentVolume({...opts,sources:trainSources,contrast,direction:patches(1,0)}),d2=tangentVolume({...opts,sources:trainSources,contrast,direction:patches(0,.04)});
  if(!d1.finite||!d2.finite)throw Error("Nonfinite tangent");
  const a=extract(d1,trainSources,true),b=extract(d2,trainSources,true),pred=extract(current,trainSources);
  let aa=0,bb=0,ab=0,ay=0,by=0;for(let j=0;j<a.length;j++){const r=y[j]-pred[j];aa+=a[j]**2;bb+=b[j]**2;ab+=a[j]*b[j];ay+=a[j]*r;by+=b[j]*r;}
  const reg=.001*Math.max(aa,bb,1e-30);aa+=reg;bb+=reg;
  const det=aa*bb-ab*ab;if(!(det>0))break;
  const u=(ay*bb-by*ab)/det,w=(by*aa-ay*ab)/det;
  let improved=false;
  for(const alpha of [1,.5]){
   const nde=clip(de+alpha*u,0,20),nds=clip(ds+alpha*.04*w,0,.8);
   if(nde===de&&nds===ds)continue;
   const candidate=tissueVolume({...opts,sources:all,contrast:patches(nde,nds)}),tr=loss(y,extract(candidate,trainSources));
   if(candidate.finite&&tr<train*.999){
    current=candidate;de=nde;ds=nds;train=tr;held=loss(v,extract(candidate,validationSources));
    history.push({iteration:i,de,ds,trainFit:1-train/Math.max(b0,1e-30),validationFit:1-held/Math.max(h0,1e-30)});improved=true;break;
   }
  }
  if(!improved)break;
 }
 return {cells:patches(de,ds),history,trainSources,validationSources,reason:history.length===1?"no-improvement":history.at(-1).validationFit<history[0].validationFit?"validation-degraded":"experimental-refinement"};
}
export {refineMaterial};
