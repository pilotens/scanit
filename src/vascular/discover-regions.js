// Training-only candidate discovery from a lattice of single cells and adjacent pairs; approximate Born screening.
import {buildPortSystem} from './polarized-volume.js';
function discoverRegionSeeds(ref,measured,{trainSources=[0],validationSources=[1],maxRegions=3,minGain=.015}={}){
 if(!ref?.finite||!measured?.finite||ref.spacing!==4||measured.spacing!==4||ref.steps!==measured.steps||ref.array!==measured.array||ref.freqs.join()!==measured.freqs.join()||JSON.stringify(ref.ports)!==JSON.stringify(measured.ports)||!Array.isArray(trainSources)||!Array.isArray(validationSources)||!Number.isInteger(maxRegions)||maxRegions<1||maxRegions>4||!Number.isFinite(minGain)||minGain<=0||minGain>.2)throw Error("Invalid region discovery");
 const all=[...trainSources,...validationSources];if(!trainSources.length||!validationSources.length||new Set(all).size!==all.length||all.some(i=>!Number.isInteger(i)||!measured.sources.includes(i)||!ref.ports[i]))throw Error("Invalid source split");
 const sites=new Set(validationSources.map(i=>ref.ports[i].site));if(trainSources.some(i=>sites.has(ref.ports[i].site)))throw Error("Source sites overlap");
 const s=buildPortSystem(ref,ref.array),n=s.grid.length,rows=[],obs=[];
 for(let i=0;i<s.channels.length;i++){const {k,a,b}=s.channels[i],tx=trainSources.includes(a)?a:trainSources.includes(b)?b:null;if(tx===null)continue;const rx=tx===a?b:a;if(sites.has(ref.ports[rx].site))continue;
  for(let q=0;q<2;q++){rows.push(2*i+q);obs.push(measured.data[k][measured.sources.indexOf(tx)][2*rx+q]-ref.data[k][tx][2*rx+q]);}
 }
 const e0=obs.reduce((s,v)=>s+v*v,0);
 if(!rows.length||!Number.isFinite(e0))throw Error("Invalid training observations");
 if(e0<1e-30)return {reason:"weak-residual",regions:[],history:[],trainingReal:rows.length};
 const cols=s.cols.map(c=>Float64Array.from(rows,j=>c[j])),grid=s.grid,key=p=>[p.x,p.y,p.z].join(","),idx=new Map(grid.map((p,i)=>[key(p),i])),templates=[];
 for(let i=0;i<n;i++){const {x,y,z}=grid[i];templates.push([i]);for(const p of [{x:x+4,y,z},{x,y:y+4,z},{x,y,z:z+4}]){const j=idx.get(key(p));if(j!==undefined)templates.push([i,j]);}}
 const used=new Set(),regions=[],history=[],dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),clip=v=>Math.max(0,Math.min(2,v));
 let residual=Float64Array.from(obs),energy=e0;
 for(let k=0;k<maxRegions;k++){
  let best=null;
  for(const ids of templates){if(ids.some(i=>used.has(i)))continue;
   const a=Float64Array.from(residual,(_,j)=>ids.reduce((v,i)=>v+cols[i][j],0)),b=Float64Array.from(residual,(_,j)=>ids.reduce((v,i)=>v+cols[n+i][j],0));
   let aa=dot(a,a),bb=dot(b,b),ab=dot(a,b),ay=dot(a,residual),by=dot(b,residual);const reg=.001*Math.max(aa,bb,1e-30);aa+=reg;bb+=reg;
   const det=aa*bb-ab*ab,pairs=[];if(det>0){const u=(ay*bb-by*ab)/det,v=(by*aa-ay*ab)/det;if(u>=0&&u<=2&&v>=0&&v<=2)pairs.push([u,v]);}
   for(const u of [0,2])pairs.push([u,clip((by-ab*u)/bb)]);for(const v of [0,2])pairs.push([clip((ay-ab*v)/aa),v]);
   for(const [u,v] of pairs){let err=0;for(let j=0;j<a.length;j++)err+=(residual[j]-u*a[j]-v*b[j])**2;const score=err+reg*(u*u+v*v);if(best===null||score<best.score)best={ids,a,b,u,v,err,score};}
  }
  if(!best||(energy-best.err)/e0<minGain)break;
  const {ids,a,b,u,v,err}=best;ids.forEach(i=>used.add(i));
  regions.push({id:"candidate-"+(k+1),cells:ids.map(i=>{const {x,y,z}=grid[i];return {x,y,z};}),de:10*u,ds:.4*v});
  residual=Float64Array.from(residual,(r,j)=>r-u*a[j]-v*b[j]);energy=err;
  history.push({count:regions.length,trainFit:1-energy/e0});
 }
 return {reason:regions.length?"experimental-seeds":"no-supported-seed",regions,history,trainingReal:rows.length};
}
export {discoverRegionSeeds};
