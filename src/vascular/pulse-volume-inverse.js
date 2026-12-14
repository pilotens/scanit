// Nonnegative 3D permittivity-contrast fit using repeated vector ADE-FDTD pulse sweeps.
import { pulseVolume } from './pulse-volume.js';
function fitVolume(measured,{iterations=3}={}){
 if(!measured.finite||!Number.isInteger(iterations)||iterations<1||iterations>5)throw Error("Invalid 3D inverse");
 const opts={steps:measured.steps,collect:true},base=pulseVolume(opts),grid=base.grid;
 const channels=[];for(let k=0;k<base.freqs.length;k++)for(let a=0;a<base.sensors.length;a++)for(let b=a+1;b<base.sensors.length;b++)channels.push({k,a,b,holdout:(a*7+b+k*3)%5===0});
 const extract=s=>channels.flatMap(({k,a,b})=>[s.data[k][a][2*b],s.data[k][a][2*b+1]]);
 const obs=extract(measured),bg=extract(base),train=[],held=[];
 channels.forEach((c,i)=>(c.holdout?held:train).push(2*i,2*i+1));
 const loss=(p,ix)=>ix.reduce((s,j)=>s+(obs[j]-p[j])**2,0),t0=loss(bg,train),h0=loss(bg,held);
 const relative=Math.sqrt((t0+h0)/Math.max(1e-30,bg.reduce((s,v)=>s+v*v,0)));
 let state=grid.map(p=>({...p,de:0})),pred=bg,current=base;
 const history=[{iteration:0,train:t0>1e-30?1:0,holdout:h0>1e-30?1:0}];
 function result(reason){const peak=state.reduce((a,b)=>a.de>=b.de?a:b);return {state,peak,history,relative,reason,accepted:reason==="experimental-fit",channels:channels.length};}
 if(relative<.001)return result("weak-residual");
 for(let it=1;it<=iterations;it++){
 const y=train.map(j=>obs[j]-pred[j]),cols=grid.map((p,i)=>{
 const values=channels.flatMap(({k,a,b})=>{
 const A=current.fields[k][a],B=current.fields[k][b],theta=2*Math.PI*base.freqs[k]*base.dt;
 const w=2*Math.PI*base.freqs[k],p0=w*.05,er=4+2/(1+p0*p0),loss=.03/(w*1e9*8.8541878128e-12)+2*p0/(1+p0*p0);
 const ur0=Math.cos(theta)-1,ui0=-Math.sin(theta),den=er*er+loss*loss;
 const ur=(ur0*er-ui0*loss)/den,ui=(ui0*er+ur0*loss)/den;
 let pr=0,pi=0;for(let q=0;q<6;q+=2){const j=6*i+q;pr+=A[j]*B[j]-A[j+1]*B[j+1];pi+=A[j]*B[j+1]+A[j+1]*B[j];}
 return [8*(pr*ur-pi*ui),8*(pr*ui+pi*ur)];
 });
 return train.map(j=>values[j]);
 });
 const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),norm=a=>Math.hypot(...a),n=cols.length,m=y.length;
 const fw=x=>{const out=Array(m).fill(0);for(let i=0;i<n;i++)for(let j=0;j<m;j++)out[j]+=cols[i][j]*x[i];return out;},adj=v=>cols.map(c=>dot(c,v));
 let v=Array.from({length:n},(_,i)=>Math.sin(i*1.173)+.5),L=1;for(let k=0;k<16;k++){v=adj(fw(v));L=norm(v);if(!L)break;v=v.map(a=>a/L);}
 L=Math.max(1e-20,L);const lam=.04*L,step=1/(1.2*L+lam);
 let x=Array(n).fill(0),z=x.slice(),t=1;
 for(let k=0;k<100;k++){const g=adj(fw(z).map((v,j)=>v-y[j])),next=z.map((v,i)=>Math.max(-state[i].de,Math.min(6-state[i].de,v-step*(g[i]+lam*v)))),nt=(1+Math.sqrt(1+4*t*t))/2;z=next.map((v,i)=>v+(t-1)/nt*(v-x[i]));x=next;t=nt;}
 let improved=false;
 for(const alpha of [1,.5]){
 const candidate=state.map((p,i)=>({...p,de:Math.max(0,Math.min(6,p.de+alpha*x[i]))}));
 const sim=pulseVolume({...opts,contrast:candidate}),p=extract(sim);
 if(sim.finite&&loss(p,train)<loss(pred,train)*.999){state=candidate;pred=p;current=sim;history.push({iteration:it,train:loss(p,train)/Math.max(t0,1e-30),holdout:loss(p,held)/Math.max(h0,1e-30)});improved=true;break;}
 }
 if(!improved)break;
 }
 const last=history.at(-1);return result(history.length===1?"no-improvement":last.holdout>=.95?"holdout-not-improved":last.train>.6?"insufficient-fit":"experimental-fit");
}
export { fitVolume };
