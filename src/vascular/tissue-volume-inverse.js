// Signed two-parameter nonlinear inverse for synthetic heterogeneous 3D phantom.
import { tissueVolume } from './tissue-volume.js';
function fitTissueVolume(measured,{iterations=2,spacing=8,noise=0,seed=1}={}){
 if(!Array.isArray(measured.sources)||measured.sources.length!==measured.ports.length||measured.sources.some((q,i)=>q!==i)||!measured.finite||![4,8].includes(spacing)||!Number.isInteger(iterations)||iterations<1||iterations>4||!Number.isFinite(noise)||noise<0||noise>.1||!Number.isInteger(seed))throw Error("Invalid inverse options");
 const opts={steps:measured.steps,spacing,collect:true},base=tissueVolume(opts),grid=base.grid;
 const channels=[];for(let k=0;k<base.freqs.length;k++)for(let a=0;a<base.sensors.length;a++)for(let b=a+1;b<base.sensors.length;b++)channels.push({k,a,b,holdout:(a*7+b+k*3)%5===0});
 const extract=s=>channels.flatMap(({k,a,b})=>[s.data[k][a][2*b],s.data[k][a][2*b+1]]);
 const obs=extract(measured),bg=extract(base),train=[],held=[];
 const rms=Math.hypot(...bg)/Math.sqrt(bg.length);
 let rnd=seed>>>0;const rand=()=>{rnd=(Math.imul(rnd,1664525)+1013904223)>>>0;return(rnd+.5)/4294967296;};
 for(let i=0;i<obs.length;i++)obs[i]+=noise*rms*Math.sqrt(-2*Math.log(rand()))*Math.cos(2*Math.PI*rand());
 channels.forEach((c,i)=>(c.holdout?held:train).push(2*i,2*i+1));
 const loss=(p,ix)=>ix.reduce((s,j)=>s+(obs[j]-p[j])**2,0),t0=loss(bg,train),h0=loss(bg,held);
 const relative=Math.sqrt((t0+h0)/Math.max(1e-30,bg.reduce((s,v)=>s+v*v,0)));
 let state=grid.map(({x,y,z})=>({x,y,z,de:0,ds:0})),pred=bg,current=base;
 const history=[{iteration:0,train:t0>1e-30?1:0,holdout:h0>1e-30?1:0}];
 function result(reason){const cells=state.map(p=>({...p,magnitude:Math.hypot(p.de/10,p.ds/.4)})),peak=cells.reduce((a,b)=>a.magnitude>=b.magnitude?a:b);return {cells,peak,history,relative,reason,accepted:reason==="experimental-fit",channels:channels.length,spacing};}
 if(relative<=Math.max(.001,3*noise))return result("weak-residual");
 for(let it=1;it<=iterations;it++){
 const y=train.map(j=>obs[j]-pred[j]),cols=[],n=grid.length;
 for(let mode=0;mode<2;mode++)for(let i=0;i<n;i++){
 const values=channels.flatMap(({k,a,b})=>{
 const A=current.fields[k][a],B=current.fields[k][b],theta=2*Math.PI*base.freqs[k]*base.dt;
 const de=mode===0?10:0,ds=mode===1?.4*112.9409067*base.dt/2:0;
 const ur=-(de*(1-Math.cos(theta))+ds*(1+Math.cos(theta))),ui=-(de-ds)*Math.sin(theta);
 let pr=0,pi=0;for(let q=0;q<6;q+=2){const j=6*i+q;pr+=A[j]*B[j]-A[j+1]*B[j+1];pi+=A[j]*B[j+1]+A[j+1]*B[j];}
 const count=(spacing/base.dx)**3;return [count*(pr*ur-pi*ui),count*(pr*ui+pi*ur)];
 });
 cols.push(train.map(j=>values[j]));
 }
 const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),norm=a=>Math.hypot(...a),dim=cols.length,m=y.length;
 const fw=x=>{const out=Array(m).fill(0);for(let i=0;i<dim;i++)for(let j=0;j<m;j++)out[j]+=cols[i][j]*x[i];return out;},adj=v=>cols.map(c=>dot(c,v));
 let v=Array.from({length:dim},(_,i)=>Math.sin(i*1.173)+.5),L=1;for(let k=0;k<16;k++){v=adj(fw(v));L=norm(v);if(!L)break;v=v.map(a=>a/L);}
 L=Math.max(1e-20,L);const lam=.04*L,step=1/(1.2*L+lam);
 let x=Array(dim).fill(0),z=x.slice(),t=1;
 for(let k=0;k<100;k++){const g=adj(fw(z).map((v,j)=>v-y[j])),next=z.map((v,i)=>Math.max(-.6,Math.min(.6,v-step*(g[i]+lam*v)))),nt=(1+Math.sqrt(1+4*t*t))/2;z=next.map((v,i)=>v+(t-1)/nt*(v-x[i]));x=next;t=nt;}
 let improved=false;
 for(const alpha of [1,.5]){
 const candidate=state.map((p,i)=>({...p,de:Math.max(-20,Math.min(20,p.de+alpha*10*x[i])),ds:Math.max(-.8,Math.min(.8,p.ds+alpha*.4*x[i+n]))}));
 const sim=tissueVolume({...opts,contrast:candidate}),p=extract(sim);
 if(sim.finite&&loss(p,train)<loss(pred,train)*.999){state=candidate;pred=p;current=sim;history.push({iteration:it,train:loss(p,train)/Math.max(t0,1e-30),holdout:loss(p,held)/Math.max(h0,1e-30)});improved=true;break;}
 }
 if(!improved)break;
 }
 const last=history.at(-1);return result(history.length===1?"no-improvement":last.holdout>=.95?"holdout-not-improved":last.train>.6?"insufficient-fit":"experimental-fit");
}

function assessTissueVolume(result,target){
 if(!target)return {error:null,dice:null};
 const p=result.peak,error=Math.hypot(p.x-target.x,p.y-target.y,p.z-target.z);
 let tp=0,fp=0,fn=0;for(const c of result.cells){const a=Math.hypot(c.x-target.x,c.y-target.y,c.z-target.z)<=target.r,b=p.magnitude>1e-8&&c.magnitude>=.5*p.magnitude;if(a&&b)tp++;else if(b)fp++;else if(a)fn++;}
 return {error,dice:2*tp+fp+fn?2*tp/(2*tp+fp+fn):null};
}

// Compare reconstruction patches on the identical 4 mm forward lattice, including unmodeled margin.
function commonLatticeDice(result,target){
 if(!target)return null;
 const {spacing,peak,cells}=result,lookup=new Map(cells.map(p=>[[p.x,p.y,p.z].join(','),p.magnitude]));
 let tp=0,fp=0,fn=0;
 for(let z=-20;z<=20;z+=4)for(let y=-20;y<=20;y+=4)for(let x=-20;x<=20;x+=4){
  const key=[x,y,z].map(v=>spacing*Math.floor((v+spacing/2)/spacing)).join(',');
  const a=Math.hypot(x-target.x,y-target.y,z-target.z)<=target.r;
  const b=peak.magnitude>1e-8&&(lookup.get(key)??0)>=.5*peak.magnitude;
  if(a&&b)tp++;else if(b)fp++;else if(a)fn++;
 }
 return 2*tp+fp+fn?2*tp/(2*tp+fp+fn):null;
}

export { fitTissueVolume,assessTissueVolume,commonLatticeDice };
