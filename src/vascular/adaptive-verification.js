// Exact forward check of a training-selected adaptive seed model. Validation never selects or updates geometry.
import {adaptiveSeeds} from './adaptive-regions.js';
import {tissueVolume} from './tissue-volume.js';
function verifyAdaptive(ref,measured,options={}){
 const {trainSources=[0],validationSources=[1],relativeTolerance=.12}=options;
 if(!Number.isFinite(relativeTolerance)||relativeTolerance<=0||relativeTolerance>1)throw Error("Invalid residual tolerance");
 const discovery=adaptiveSeeds(ref,measured,options);
 if(!discovery.regions.length)return {discovery,decision:{status:"no-supported-region",candidate:[],trainResidual:null,validationResidual:null,relativeTolerance}};
 const cells=discovery.regions.flatMap(r=>r.cells.map(p=>({...p,de:r.de,ds:r.ds}))),all=[...trainSources,...validationSources];
 const prediction=tissueVolume({steps:ref.steps,spacing:4,array:ref.array,sources:all,contrast:cells});
 if(!prediction.finite)throw Error("Nonfinite prediction");
 const held=new Set(validationSources.map(i=>ref.ports[i].site));
 // Deduplicate physical reciprocal port pairs within each split, in the same manner as screening.
 function residual(sources,training){let e=0,b0=0,count=0;const pairs=new Set();
 for(const a of [...sources].sort((a,b)=>a-b))for(let b=0;b<ref.ports.length;b++){
 if(ref.ports[a].site===ref.ports[b].site||(training&&held.has(ref.ports[b].site)))continue;
 const key=[Math.min(a,b),Math.max(a,b)].join(",");if(pairs.has(key))continue;pairs.add(key);
 for(let k=0;k<ref.freqs.length;k++)for(let q=0;q<2;q++){
 const m=measured.data[k][measured.sources.indexOf(a)][2*b+q],v=prediction.data[k][prediction.sources.indexOf(a)][2*b+q],r=ref.data[k][a][2*b+q];e+=(m-v)**2;b0+=(m-r)**2;count++;
 }}
 return {norm:b0>1e-30?Math.sqrt(e/b0):null,count};}
 const tr=residual(trainSources,true),va=residual(validationSources,false);
 const status=tr.norm===null||va.norm===null?"no-supported-region":tr.norm>relativeTolerance?"training-veto":va.norm>relativeTolerance?"validation-veto":"conditional-support";
 return {discovery,decision:{status,candidate:status==="conditional-support"?cells:[],trainResidual:tr.norm,validationResidual:va.norm,relativeTolerance,trainingReal:tr.count,validationReal:va.count}};
}
export {verifyAdaptive};
