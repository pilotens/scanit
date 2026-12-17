// Beam search of connected voxel masks with uniform two-parameter contrast. Exploratory, not anatomical imaging.
import {buildPortSystem} from './polarized-volume.js';
function fitConnected(ref,scan,{beamWidth=6,maxVoxels=48,complexity=.0015,mode="polarized",maxComponents=1,componentPenalty=.01}={}){
 if(!Array.isArray(scan.sources)||scan.sources.length!==scan.ports.length||scan.sources.some((q,i)=>q!==i)||!scan.finite||ref.array!==scan.array||ref.steps!==scan.steps||ref.freqs.join()!==scan.freqs.join()||JSON.stringify(ref.ports)!==JSON.stringify(scan.ports)||ref.spacing!==4||!Number.isInteger(beamWidth)||beamWidth<1||beamWidth>12||!Number.isInteger(maxVoxels)||maxVoxels<1||maxVoxels>80||!Number.isFinite(complexity)||complexity<0||complexity>.05||![1,2].includes(maxComponents)||!Number.isFinite(componentPenalty)||componentPenalty<0||componentPenalty>.1)throw Error("Invalid connected shape options");
 const s=buildPortSystem(ref,mode),{channels,train,held,cols,baseline,grid,diagnostics}=s,n=grid.length;
 const y=channels.flatMap(({k,a,b})=>[scan.data[k][a][2*b],scan.data[k][a][2*b+1]]).map((v,i)=>v-baseline[i]);
 const relative=Math.hypot(...y)/Math.max(1e-30,Math.hypot(...baseline)),e0=train.reduce((v,j)=>v+y[j]*y[j],0),h0=held.reduce((v,j)=>v+y[j]*y[j],0);
 if(relative<=.001)return {accepted:false,reason:"weak-residual",relative,cells:[],trainFit:0,holdoutFit:0,diagnostics};
 const lookup=new Map(grid.map((p,i)=>[[p.x,p.y,p.z].join(","),i]));
 const adjacent=grid.map(({x,y,z})=>[[x-4,y,z],[x+4,y,z],[x,y-4,z],[x,y+4,z],[x,y,z-4],[x,y,z+4]].map(p=>lookup.get(p.join(","))).filter(i=>i!==undefined));
 const clip=v=>Math.max(-2,Math.min(2,v));
 function components(indices){const set=new Set(indices),seen=new Set();let count=0;for(const i of indices){if(seen.has(i))continue;count++;const todo=[i];seen.add(i);while(todo.length)for(const j of adjacent[todo.pop()])if(set.has(j)&&!seen.has(j)){seen.add(j);todo.push(j);}}return count;}
 function evaluate(indices,a,b){
  const count=components(indices);if(count>maxComponents)return null;
  let aa=0,bb=0,ab=0,ay=0,by=0;for(const j of train){aa+=a[j]**2;bb+=b[j]**2;ab+=a[j]*b[j];ay+=a[j]*y[j];by+=b[j]*y[j];}
  const reg=.001*Math.max(aa,bb,1e-30);aa+=reg;bb+=reg;
  const det=aa*bb-ab*ab,c=[];
  if(det>0){const u=(ay*bb-by*ab)/det,v=(by*aa-ay*ab)/det;if(Math.abs(u)<=2&&Math.abs(v)<=2)c.push([u,v]);}
  for(const u of [-2,2])c.push([u,clip((by-ab*u)/bb)]);
  for(const v of [-2,2])c.push([clip((ay-ab*v)/aa),v]);
  let best=null;for(const [u,v] of c){let err=0;for(const j of train)err+=(y[j]-a[j]*u-b[j]*v)**2;
   const score=(err+reg*(u*u+v*v))/Math.max(e0,1e-30)+complexity*indices.length+componentPenalty*(count-1);
   if(best===null||score<best.score)best={indices,a,b,u,v,err,score,count};
  }return best;
 }
 let beam=grid.map((_,i)=>evaluate([i],cols[i],cols[n+i])).sort((a,b)=>a.score-b.score).slice(0,beamWidth),best=beam[0];
 for(let size=2;size<=maxVoxels;size++){
  const candidates=[],seen=new Set();
  for(const p of beam){const set=new Set(p.indices),boundary=new Set(p.indices.flatMap(i=>adjacent[i]).filter(i=>!set.has(i)));
   if(p.count<maxComponents){
    const residual=train.map(j=>y[j]-p.a[j]*p.u-p.b[j]*p.v);
    const seeds=[];
    for(let i=0;i<n;i++){if(set.has(i)||boundary.has(i))continue;let corr=0,norm=0;
     for(let q=0;q<train.length;q++){const j=train[q],v=p.u*cols[i][j]+p.v*cols[n+i][j];corr+=residual[q]*v;norm+=v*v;}
     seeds.push({i,score:norm>1e-30?corr/Math.sqrt(norm):-Infinity});
    }
    seeds.sort((a,b)=>b.score-a.score);for(const q of seeds.slice(0,12))boundary.add(q.i);
   }
   for(const i of boundary){const indices=[...p.indices,i].sort((a,b)=>a-b),key=indices.join(",");if(seen.has(key))continue;seen.add(key);
    const a=Float64Array.from(p.a,(v,j)=>v+cols[i][j]),b=Float64Array.from(p.b,(v,j)=>v+cols[n+i][j]);const next=evaluate(indices,a,b);if(next)candidates.push(next);
   }}
  if(!candidates.length)break;
  beam=candidates.sort((a,b)=>a.score-b.score).slice(0,beamWidth);
  if(beam[0].score<best.score)best=beam[0];
 }
 let he=0;for(const j of held)he+=(y[j]-best.a[j]*best.u-best.b[j]*best.v)**2;
 const trainFit=1-best.err/Math.max(e0,1e-30),holdoutFit=1-he/Math.max(h0,1e-30);
 const reason=trainFit<.4?"insufficient-fit":holdoutFit<.05?"holdout-not-improved":"experimental-fit";
 return {accepted:reason==="experimental-fit",reason,relative,cells:best.indices.map(i=>({...grid[i],de:10*best.u,ds:.4*best.v})),trainFit,holdoutFit,diagnostics,complexity,maxComponents};
}

function connectedMetrics(result,truth){
 if(!Array.isArray(truth)||!truth.length||!result.cells.length)return {dice:null,centroidError:null};
 const key=p=>[p.x,p.y,p.z].join(","),a=new Set(result.cells.map(key)),b=new Set(truth.map(key)),tp=[...a].filter(k=>b.has(k)).length;
 const center=p=>["x","y","z"].map(k=>p.reduce((s,v)=>s+v[k],0)/p.length),u=center(result.cells),v=center(truth);
 return {dice:2*tp/(a.size+b.size),centroidError:Math.hypot(...u.map((x,i)=>x-v[i]))};
}

// Six-neighbor lattice topology, not anatomical vessel topology.
function maskTopology(cells){
 const keys=new Set(cells.map(p=>[p.x,p.y,p.z].join(","))),seen=new Set();let components=0,endpoints=0,junctionVoxels=0;
 const neighbors=key=>{const [x,y,z]=key.split(",").map(Number);return [[x-4,y,z],[x+4,y,z],[x,y-4,z],[x,y+4,z],[x,y,z-4],[x,y,z+4]].map(p=>p.join(",")).filter(k=>keys.has(k));};
 for(const k of keys){const degree=neighbors(k).length;if(degree===1)endpoints++;if(degree>=3)junctionVoxels++;if(seen.has(k))continue;components++;const stack=[k];seen.add(k);while(stack.length)for(const j of neighbors(stack.pop()))if(!seen.has(j)){seen.add(j);stack.push(j);}}
 return {components,endpoints,junctionVoxels,voxels:keys.size};
}
function connectedFixture(grid,kind){
 if(!["elongated","branch","double","null"].includes(kind))throw Error("Unknown synthetic fixture");
 const inside=({x,y,z})=>kind==="elongated"?Math.hypot(x/12,y/4,z/4)<=1:kind==="branch"?y===0&&((x===0&&z>=-12&&z<=4)||(z===4&&Math.abs(x)<=12)||(Math.abs(x)===12&&z===8)):kind==="double"?Math.min(Math.hypot(x+8,y,z+8),Math.hypot(x-8,y,z-8))<=4:false;
 return grid.filter(inside).map(({x,y,z})=>({x,y,z,de:5,ds:.3}));
}

export {fitConnected,connectedMetrics,maskTopology,connectedFixture};
