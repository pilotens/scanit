// Training-only joint refit and relocation of one-cell / adjacent-pair regions. Approximate linearized model.
import {buildPortSystem} from './polarized-volume.js';
function adaptiveSeeds(ref,measured,{trainSources=[0],validationSources=[1],maxRegions=3,passes=3,minGain=.008,shortlist=24,maxRegionCells=2,shapePenalty=.001}={}){
 if(!ref?.finite||!measured?.finite||ref.spacing!==4||measured.spacing!==4||ref.steps!==measured.steps||ref.array!==measured.array||ref.freqs.join()!==measured.freqs.join()||JSON.stringify(ref.ports)!==JSON.stringify(measured.ports)||!Array.isArray(trainSources)||!Array.isArray(validationSources)||!Number.isInteger(maxRegions)||maxRegions<1||maxRegions>4||!Number.isInteger(passes)||passes<1||passes>5||!Number.isInteger(shortlist)||shortlist<4||shortlist>64||!Number.isFinite(minGain)||minGain<=0||minGain>.1||!Number.isInteger(maxRegionCells)||maxRegionCells<2||maxRegionCells>8||!Number.isFinite(shapePenalty)||shapePenalty<0||shapePenalty>.02)throw Error("Invalid adaptive options");
 const all=[...trainSources,...validationSources];if(!trainSources.length||!validationSources.length||new Set(all).size!==all.length||all.some(i=>!Number.isInteger(i)||!measured.sources.includes(i)||!ref.ports[i]))throw Error("Invalid source split");
 const held=new Set(validationSources.map(i=>ref.ports[i].site));if(trainSources.some(i=>held.has(ref.ports[i].site)))throw Error("Source sites overlap");
 const s=buildPortSystem(ref,ref.array),grid=s.grid,n=grid.length,rows=[],obs=[];
 for(let i=0;i<s.channels.length;i++){const {k,a,b}=s.channels[i],tx=trainSources.includes(a)?a:trainSources.includes(b)?b:null;if(tx===null)continue;const rx=tx===a?b:a;if(held.has(ref.ports[rx].site))continue;
 for(let q=0;q<2;q++){rows.push(2*i+q);obs.push(measured.data[k][measured.sources.indexOf(tx)][2*rx+q]-ref.data[k][tx][2*rx+q]);}}
 const e0=obs.reduce((v,x)=>v+x*x,0),m=obs.length;if(!m||!Number.isFinite(e0))throw Error("Invalid training data");
 if(e0<1e-30)return {reason:"weak-residual",regions:[],history:[],trainingReal:m};
 const norm=Math.sqrt(e0),Y=Float64Array.from(obs,v=>v/norm),cols=s.cols.map(c=>Float64Array.from(rows,j=>c[j]/norm)),key=p=>[p.x,p.y,p.z].join(","),idx=new Map(grid.map((p,i)=>[key(p),i])),templates=[];
 const dot=(a,b)=>a.reduce((v,x,j)=>v+x*b[j],0),clip=v=>Math.max(0,Math.min(2,v));
 function makeTemplate(ids){const a=Float64Array.from(Y,(_,j)=>ids.reduce((v,i)=>v+cols[i][j],0)),b=Float64Array.from(Y,(_,j)=>ids.reduce((v,i)=>v+cols[n+i][j],0));return {ids,a,b,aa:dot(a,a),bb:dot(b,b),ab:dot(a,b)};}
 const add=ids=>templates.push(makeTemplate(ids));
 for(let i=0;i<n;i++){const {x,y,z}=grid[i];add([i]);for(const p of [{x:x+4,y,z},{x,y:y+4,z},{x,y,z:z+4}]){const j=idx.get(key(p));if(j!==undefined)add([i,j]);}}
 // Joint bounded least squares by cyclic coordinate descent, with a common small ridge.
 const ridge=1e-5*Math.max(...templates.map(t=>Math.max(t.aa,t.bb)),1e-30);
 function fit(ts){const C=ts.flatMap(t=>[t.a,t.b]),x=new Float64Array(C.length),r=Y.slice(),diag=C.map(c=>dot(c,c)+ridge);
 for(let it=0;it<240;it++){let change=0;for(let i=0;i<C.length;i++){const c=C[i],next=clip(x[i]+(dot(c,r)-ridge*x[i])/diag[i]),d=next-x[i];if(d){for(let j=0;j<m;j++)r[j]-=d*c[j];x[i]=next;change=Math.max(change,Math.abs(d));}}if(change<1e-8)break;}
 const err=dot(r,r);return {ts,x,r,err,score:err+ridge*dot(x,x)};}
 function rank(residual,occupied){const out=[];for(const t of templates){if(t.ids.some(i=>occupied.has(i)))continue;const ay=dot(t.a,residual),by=dot(t.b,residual),aa=t.aa+ridge,bb=t.bb+ridge,ab=t.ab,det=aa*bb-ab*ab,pairs=[];
 if(det>0){const u=(ay*bb-by*ab)/det,v=(by*aa-ay*ab)/det;if(u>=0&&u<=2&&v>=0&&v<=2)pairs.push([u,v]);}
 for(const u of [0,2])pairs.push([u,clip((by-ab*u)/bb)]);for(const v of [0,2])pairs.push([clip((ay-ab*v)/aa),v]);
 let gain=0;for(const [u,v] of pairs)gain=Math.max(gain,2*(u*ay+v*by)-u*u*aa-v*v*bb-2*u*v*ab);
 out.push({t,gain});}return out.sort((a,b)=>b.gain-a.gain).slice(0,shortlist).map(a=>a.t);}
 let current=fit([]);const history=[];
 for(let k=0;k<maxRegions;k++){
 const used=new Set(current.ts.flatMap(t=>t.ids));let best=current;
 for(const t of rank(current.r,used)){const q=fit([...current.ts,t]);if(q.score<best.score)best=q;}
 if(current.err-best.err<minGain)break;
 current=best;history.push({action:"add",count:current.ts.length,trainFit:1-current.err});
 for(let pass=0;pass<passes;pass++){let changed=false;
 for(let i=0;i<current.ts.length;i++){
 const rest=current.ts.filter((_,j)=>i!==j),reduced=fit(rest),occupied=new Set(rest.flatMap(t=>t.ids));let best=current;
 for(const t of rank(reduced.r,occupied)){const ts=current.ts.slice();ts[i]=t;const q=fit(ts);if(q.score<best.score-1e-7)best=q;}
 if(best!==current){current=best;changed=true;history.push({action:"relocate",count:current.ts.length,trainFit:1-current.err});}
 }if(!changed)break;}
 }
 // Optional variable connected masks: grow, shrink, exchange a boundary voxel,
 // and merge adjacent regions. Optimize only training data plus a fixed voxel penalty.
 if(maxRegionCells>2&&current.ts.length){
 const adj=grid.map(({x,y,z})=>[[x-4,y,z],[x+4,y,z],[x,y-4,z],[x,y+4,z],[x,y,z-4],[x,y,z+4]].map(q=>idx.get(q.join(","))).filter(i=>i!==undefined));
 const connected=ids=>{if(!ids.length)return false;const set=new Set(ids),seen=new Set([ids[0]]),todo=[ids[0]];while(todo.length)for(const j of adj[todo.pop()])if(set.has(j)&&!seen.has(j)){seen.add(j);todo.push(j);}return seen.size===ids.length;};
 const boundary=(ids,occupied)=>[...new Set(ids.flatMap(i=>adj[i]))].filter(i=>!ids.includes(i)&&!occupied.has(i));
 const objective=q=>q.score+shapePenalty*q.ts.reduce((v,t)=>v+t.ids.length,0);
 for(let pass=0;pass<passes;pass++){
 let best=current,action="";
 function consider(ts,label){const q=fit(ts);if(objective(q)<objective(best)-1e-7){best=q;action=label;}}
 for(let i=0;i<current.ts.length;i++){
  const t=current.ts[i],rest=current.ts.filter((_,j)=>i!==j),occupied=new Set(rest.flatMap(p=>p.ids)),ids=t.ids,seen=new Set();
  function edit(next,label){next=[...new Set(next)].sort((a,b)=>a-b);const key=next.join(",");if(seen.has(key)||next.length>maxRegionCells||!connected(next))return;seen.add(key);consider([...rest,makeTemplate(next)],label);}
  if(ids.length<maxRegionCells)for(const j of boundary(ids,occupied))edit([...ids,j],"grow");
  if(ids.length>1)for(const drop of ids){const reduced=ids.filter(j=>j!==drop);if(!connected(reduced))continue;edit(reduced,"shrink");for(const j of boundary(reduced,occupied))if(j!==drop)edit([...reduced,j],"exchange");}
 }
 for(let i=0;i<current.ts.length;i++)for(let j=i+1;j<current.ts.length;j++){
  const ids=[...current.ts[i].ids,...current.ts[j].ids].sort((a,b)=>a-b);
  if(ids.length<=maxRegionCells&&connected(ids))consider([...current.ts.filter((_,k)=>k!==i&&k!==j),makeTemplate(ids)],"merge");
 }
 if(best===current)break;current=best;history.push({action,count:current.ts.length,trainFit:1-current.err});
 }
 }
 const regions=current.ts.map((t,i)=>({id:"adaptive-"+(i+1),cells:t.ids.map(j=>{const {x,y,z}=grid[j];return {x,y,z};}),de:10*current.x[2*i],ds:.4*current.x[2*i+1]}));
 return {reason:regions.length?"experimental-seeds":"no-supported-seed",regions,history,trainingReal:m};
}
export {adaptiveSeeds};
