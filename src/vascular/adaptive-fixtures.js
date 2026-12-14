import {maskTopology} from './connected-volume.js';
import {regionFixture} from './region-fixture.js';
function adaptiveFixture(kind="pair"){
 if(kind==="pair")return regionFixture().truth;
 if(kind==="irregular")return [{x:-8,y:0,z:0},{x:-4,y:0,z:0},{x:-4,y:4,z:0},{x:-4,y:4,z:4},{x:8,y:-4,z:0},{x:8,y:0,z:0}].map((p,i)=>({...p,de:i<4?5:3,ds:i<4?.27:.12}));
 if(kind==="null")return [];
 throw Error("Invalid adaptive fixture");
}
function adaptiveDice(regions,truth){
 const key=p=>[p.x,p.y,p.z].join(","),a=new Set(truth.map(key)),b=new Set(regions.flatMap(r=>r.cells.map(key)));
 return a.size+b.size?2*[...a].filter(k=>b.has(k)).length/(a.size+b.size):null;
}
function addSyntheticNoise(ref,scan,level,seed=27){
 if(!Number.isFinite(level)||level<0||level>.02||!Number.isInteger(seed)||!ref?.finite||!scan?.finite||ref.array!==scan.array||ref.freqs.join()!==scan.freqs.join()||JSON.stringify(ref.sources)!==JSON.stringify(scan.sources))throw Error("Invalid synthetic noise options");
 let sum=0,count=0;
 for(let k=0;k<ref.freqs.length;k++)for(let i=0;i<ref.sources.length;i++)for(let b=0;b<ref.ports.length;b++)if(ref.ports[ref.sources[i]].site!==ref.ports[b].site)for(let q=0;q<2;q++){sum+=ref.data[k][i][2*b+q]**2;count++;}
 const rms=Math.sqrt(sum/count);
 if(!Number.isFinite(rms))throw Error("Invalid reference RMS");
 let state=seed>>>0;const rand=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return(state+.5)/4294967296;};
 return {...scan,data:scan.data.map(f=>f.map(v=>Float64Array.from(v,x=>x+level*rms*Math.sqrt(-2*Math.log(rand()))*Math.cos(2*Math.PI*rand()))))};
}
function adaptiveMetrics(regions,truth){
 const cells=regions.flatMap(r=>r.cells),a=maskTopology(cells),b=maskTopology(truth);
 const center=v=>["x","y","z"].map(k=>v.reduce((sum,p)=>sum+p[k],0)/v.length);
 const u=center(cells),v=center(truth),centroidError=cells.length&&truth.length?Math.hypot(...u.map((x,i)=>x-v[i])):null;
 return {dice:adaptiveDice(regions,truth),centroidError,components:a.components,truthComponents:b.components};
}
export {adaptiveFixture,adaptiveDice,addSyntheticNoise,adaptiveMetrics};
