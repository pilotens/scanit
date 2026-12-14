// Iterative nonlinear full-forward tissue contrast research inverse. No clinical or anatomical claims.
function nonlinearFit(sweep, measured, options={}){
 const {iterations=3,lambda=.06}=options;
 if(!measured.finite||!Number.isInteger(iterations)||iterations<1||iterations>8||!Number.isFinite(lambda)||lambda<=0||lambda>1)throw Error("Invalid inverse configuration");
 // Input consists only of channel data plus known reference geometry, not phantom labels.
 const opts={layout:measured.layout,view:measured.view,dx:measured.dx,freqs:measured.freqs,cycles:measured.cycles,fatMm:options.referenceFatMm??10,collect:true};
 const base=sweep(opts),grid=base.grid;
 const channels=[];for(let k=0;k<base.freqs.length;k++)for(let a=0;a<base.ax.length;a++)for(let b=a+1;b<base.ax.length;b++)channels.push({k,a,b,holdout:(a*7+b+k*3)%5===0});
 if(!channels.some(c=>c.holdout)||!channels.some(c=>!c.holdout))throw Error("Insufficient independent channels");
 const extract=s=>channels.flatMap(({k,a,b})=>[s.data[k][a][2*b],s.data[k][a][2*b+1]]);
 const obs=extract(measured),bg=extract(base),scale=Math.max(1e-20,Math.hypot(...bg));
 const train=[],test=[];channels.forEach((c,j)=>(c.holdout?test:train).push(2*j,2*j+1));
 const loss=(pred,ix)=>ix.reduce((s,j)=>s+(obs[j]-pred[j])**2,0);
 const init=extract(base),train0=loss(init,train),test0=loss(init,test);
 const residual=Math.hypot(...obs.map((v,j)=>v-bg[j]))/scale;
 let state=grid.map(p=>({x:p.x,z:p.z,de:0,ds:0})),current=base,pred=init;
 const history=[{iteration:0,train:train0>1e-30?1:0,holdout:test0>1e-30?1:0,step:0}];
 if(residual<.001||residual>.15)return {state,history,residual,reason:residual<.001?"weak-residual":"reference-mismatch",accepted:false,channels:channels.length,trainChannels:train.length/2,holdoutChannels:test.length/2};
 const n=grid.length;
 for(let it=1;it<=iterations;it++){
  const y=Float64Array.from(train,j=>obs[j]-pred[j]);
  const columns=[];
  for(let mode=0;mode<2;mode++)for(let i=0;i<n;i++){
   const col=channels.flatMap(({k,a,b})=>{
    const A=current.fields[k][a],B=current.fields[k][b],theta=2*Math.PI*base.freqs[k]*base.dt;
    const de=mode===0?10:0,ds=mode===1?.4*112.9409067*base.dt/2:0;
    const ur=-(de*(1-Math.cos(theta))+ds*(1+Math.cos(theta))),ui=-(de-ds)*Math.sin(theta);
    const pr=A[2*i]*B[2*i]-A[2*i+1]*B[2*i+1],pi=A[2*i]*B[2*i+1]+A[2*i+1]*B[2*i];
    // 4 mm block approximated by its central field product times cell count.
    const count=(4/base.dx)**2;
    return [(pr*ur-pi*ui)*count,(pr*ui+pi*ur)*count];
   });
   columns.push(Float64Array.from(train,j=>col[j]));
  }
  const m=train.length,dim=columns.length;
  const fw=v=>{const out=new Float64Array(m);for(let i=0;i<dim;i++){if(v[i]===0)continue;for(let j=0;j<m;j++)out[j]+=columns[i][j]*v[i];}return out;};
  const adj=v=>Float64Array.from(columns,c=>c.reduce((s,a,j)=>s+a*v[j],0));
  let v=Float64Array.from({length:dim},(_,i)=>Math.sin(i*1.173)+.5),L=1;
  for(let k=0;k<16;k++){v=adj(fw(v));L=Math.hypot(...v);if(!L)break;for(let i=0;i<dim;i++)v[i]/=L;}
  L=Math.max(1e-20,L);
  const penalty=lambda*L,step=1/(1.25*L+penalty);
  let u=new Float64Array(dim),z=new Float64Array(dim),t=1;
  for(let k=0;k<80;k++){
   const r=fw(z);for(let j=0;j<m;j++)r[j]-=y[j];const g=adj(r),next=new Float64Array(dim),nt=(1+Math.sqrt(1+4*t*t))/2;
   for(let i=0;i<dim;i++){next[i]=Math.max(-.6,Math.min(.6,z[i]-step*(g[i]+penalty*z[i])));z[i]=next[i]+(t-1)/nt*(next[i]-u[i]);}
   u=next;t=nt;
  }
  let improved=false;
  for(const alpha of [1,.5]){
   const candidate=state.map((p,i)=>({...p,de:Math.max(-20,Math.min(20,p.de+alpha*10*u[i])),ds:Math.max(-.8,Math.min(.8,p.ds+alpha*.4*u[n+i]))}));
   const sim=sweep({...opts,contrast:candidate}),p=extract(sim);
   if(sim.finite&&loss(p,train)<loss(pred,train)*.999){
    current=sim;pred=p;state=candidate;history.push({iteration:it,train:loss(p,train)/Math.max(train0,1e-30),holdout:loss(p,test)/Math.max(test0,1e-30),step:alpha});improved=true;break;
   }
  }
  if(!improved)break;
 }
 const last=history.at(-1),reason=history.length===1?"no-improvement":last.holdout>=.95?"holdout-not-improved":last.train>.6?"insufficient-fit":"experimental-fit";
 return {state,history,residual,reason,accepted:reason==="experimental-fit",channels:channels.length,trainChannels:train.length/2,holdoutChannels:test.length/2};
}

function calibrateBackground(sweep,measured,{candidates=[8,10,12],nominal=10}={}){
 if(!Array.isArray(candidates)||!candidates.length||candidates.length>5||candidates.some(v=>!Number.isFinite(v)||v<4||v>24)||!Number.isFinite(nominal)||!measured.finite)throw Error("Invalid background calibration");
 const opts={layout:measured.layout,view:measured.view,dx:measured.dx,freqs:measured.freqs,cycles:measured.cycles};
 const score=(r)=>{
 let error=0,base=0,held=0,heldBase=0;
 for(let k=0;k<r.freqs.length;k++)for(let a=0;a<r.ax.length;a++)for(let b=a+1;b<r.ax.length;b++){
 const holdout=(a*7+b+k*3)%5===0;
 for(let j=0;j<2;j++){const v=measured.data[k][a][2*b+j],p=r.data[k][a][2*b+j];if(holdout){held+=(v-p)**2;heldBase+=p*p;}else{error+=(v-p)**2;base+=p*p;}}
 }
 return {train:Math.sqrt(error/Math.max(base,1e-30)),holdout:Math.sqrt(held/Math.max(heldBase,1e-30))};
 };
 const scores=candidates.map(fatMm=>({fatMm,...score(sweep({...opts,fatMm}))}));
 const baseline=scores.find(p=>p.fatMm===nominal);
 if(!baseline)throw Error("Nominal background missing");
 const best=scores.reduce((a,b)=>a.train<=b.train?a:b);
 // Only replace nominal background if fit improves substantially on training channels.
 const selected=best.train<baseline.train*.5?best:baseline;
 return {scores,selected,nominal};
}

function assessContrast(result,truth){
 const cells=result.state.map(p=>({...p,magnitude:Math.hypot(p.de/10,p.ds/.4)})),peak=cells.reduce((a,b)=>a.magnitude>=b.magnitude?a:b);
 if(!truth)return {peak,centerError:null,dice:null};
 let tp=0,fp=0,fn=0;for(const p of cells){const inside=Math.hypot((p.x-truth.x)/truth.rx,(p.z-truth.z)/truth.rz)<=1,mask=peak.magnitude>1e-8&&p.magnitude>=peak.magnitude*.5;if(inside&&mask)tp++;else if(mask)fp++;else if(inside)fn++;}
 return {peak,centerError:Math.hypot(peak.x-truth.x,peak.z-truth.z),dice:2*tp+fp+fn?2*tp/(2*tp+fp+fn):null};
}
export { nonlinearFit, assessContrast, calibrateBackground };
