// Linearized dual-parameter multi-polarization research inverse. No anatomical interpretation.
function portChannels(sweep,mode="polarized"){
 if(!Array.isArray(sweep.sources)||sweep.sources.length!==sweep.ports.length||sweep.sources.some((q,i)=>q!==i)||!["standard","polarized"].includes(mode)||!sweep.finite||!Array.isArray(sweep.ports)||sweep.ports.length<(mode==="standard"?6:8))throw Error("Invalid port sweep");
 const count=mode==="standard"?6:8,channels=[];
 for(let k=0;k<sweep.freqs.length;k++)for(let a=0;a<count;a++)for(let b=a+1;b<count;b++){
 const p=sweep.ports[a],q=sweep.ports[b];if(p.site===q.site)continue;
 const i=Math.min(p.site,q.site),j=Math.max(p.site,q.site);
 // All frequencies and polarization combinations of a physical site pair stay in one fold.
 channels.push({k,a,b,holdout:(i*7+j)%5===0});
 }
 return channels;
}

function buildPortSystem(ref,mode="polarized"){
 const channels=portChannels(ref,mode);
 if(ref.fields.some(f=>f.length<ref.ports.length))throw Error("Reference fields missing");
 const train=[],held=[];channels.forEach((c,i)=>(c.holdout?held:train).push(2*i,2*i+1));
 const cols=[],n=ref.grid.length;
 for(let mode=0;mode<2;mode++)for(let i=0;i<n;i++){
 const values=channels.flatMap(({k,a,b})=>{
 const A=ref.fields[k][a],B=ref.fields[k][b],theta=2*Math.PI*ref.freqs[k]*ref.dt;
 const de=mode===0?10:0,ds=mode===1?.4*112.9409067*ref.dt/2:0;
 const ur=-(de*(1-Math.cos(theta))+ds*(1+Math.cos(theta))),ui=-(de-ds)*Math.sin(theta);
 let pr=0,pi=0;for(let q=0;q<6;q+=2){const j=6*i+q;pr+=A[j]*B[j]-A[j+1]*B[j+1];pi+=A[j]*B[j+1]+A[j+1]*B[j];}
 const count=(ref.spacing/ref.dx)**3;return [count*(pr*ur-pi*ui),count*(pr*ui+pi*ur)];
 });
 cols.push(values);
 }
 const extract=s=>channels.flatMap(({k,a,b})=>[s.data[k][a][2*b],s.data[k][a][2*b+1]]);
 const baseline=extract(ref);
 // Gram participation ratio: effective dimensionality of the scaled Jacobian, not number of independent measured samples.
 const norms=train.map(j=>cols.reduce((s,c)=>s+c[j]**2,0));
 let trace=norms.reduce((a,b)=>a+b,0),fro=0;
 for(let i=0;i<train.length;i++)for(let j=0;j<=i;j++){let v=0;for(const c of cols)v+=c[train[i]]*c[train[j]];fro+=(i===j?1:2)*v*v;}
 const rank=trace>0&&fro>0?trace*trace/fro:0;
 let reciprocal=0,energy=0;
 for(const {k,a,b} of channels)for(let q=0;q<2;q++){const x=ref.data[k][a][2*b+q],y=ref.data[k][b][2*a+q];reciprocal+=(x-y)**2;energy+=x*x;}
 return {channels,train,held,cols,baseline,grid:ref.grid,spacing:ref.spacing,diagnostics:{observations:channels.length,trainReal:train.length,holdoutReal:held.length,parameters:cols.length,effectiveRank:rank,reciprocityError:Math.sqrt(reciprocal/Math.max(energy,1e-30))}};
}

function fitPortSystem(ref,scan,{mode="polarized",noise=0,seed=1,lambda=.04,sparsity=0}={}){
 if(!Array.isArray(scan.sources)||scan.sources.length!==scan.ports.length||scan.sources.some((q,i)=>q!==i)||!scan.finite||ref.freqs.join()!==scan.freqs.join()||ref.steps!==scan.steps||ref.array!==scan.array||!Number.isFinite(noise)||noise<0||noise>.1||!Number.isInteger(seed)||!Number.isFinite(lambda)||lambda<=0||lambda>1||!Number.isFinite(sparsity)||sparsity<0||sparsity>.2)throw Error("Invalid scan or options");
 const s=buildPortSystem(ref,mode),{channels,train,held,cols,baseline,grid}=s;
 const y=channels.flatMap(({k,a,b})=>[scan.data[k][a][2*b],scan.data[k][a][2*b+1]]).map((v,i)=>v-baseline[i]);
 const rms=Math.hypot(...baseline)/Math.sqrt(baseline.length);
 let rnd=seed>>>0;const rand=()=>{rnd=(Math.imul(rnd,1664525)+1013904223)>>>0;return(rnd+.5)/4294967296;};
 for(let i=0;i<y.length;i++)y[i]+=noise*rms*Math.sqrt(-2*Math.log(rand()))*Math.cos(2*Math.PI*rand());
 const relative=Math.hypot(...y)/Math.max(1e-30,Math.hypot(...baseline)),n=grid.length;
 const result=(x,reason,trainFit=0,holdoutFit=0)=>{
 const cells=grid.map(({x:px,y:py,z},i)=>({x:px,y:py,z,de:10*x[i],ds:.4*x[n+i],magnitude:Math.hypot(x[i],x[n+i])})),peak=cells.reduce((a,b)=>a.magnitude>=b.magnitude?a:b);
 return {cells,peak,spacing:s.spacing,relative,reason,accepted:reason==="experimental-fit",trainFit,holdoutFit,diagnostics:s.diagnostics};
 };
 const dim=cols.length,zero=Array(dim).fill(0);
 if(relative<=Math.max(.001,3*noise))return result(zero,"weak-residual");
 const A=cols.map(c=>train.map(j=>c[j])),Y=train.map(j=>y[j]),m=Y.length;
 const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),norm=a=>Math.hypot(...a);
 const fw=x=>{const out=Array(m).fill(0);for(let i=0;i<dim;i++)for(let j=0;j<m;j++)out[j]+=A[i][j]*x[i];return out;},adj=v=>A.map(c=>dot(c,v));
 let v=Array.from({length:dim},(_,i)=>Math.sin(i*1.173)+.5),L=1;for(let k=0;k<20;k++){v=adj(fw(v));L=norm(v);if(!L)break;v=v.map(a=>a/L);}
 L=Math.max(1e-20,L);const lam=lambda*L,step=1/(1.25*L+lam),initial=adj(Y),groupPenalty=sparsity*Math.max(...grid.map((_,i)=>Math.hypot(initial[i],initial[i+n])));
 let x=zero.slice(),z=x.slice(),t=1;
 for(let k=0;k<150;k++){const g=adj(fw(z).map((v,j)=>v-Y[j])),next=z.map((v,i)=>v-step*(g[i]+lam*v)),nt=(1+Math.sqrt(1+4*t*t))/2;for(let i=0;i<n;i++){const a=Math.hypot(next[i],next[i+n]),shrink=a>0?Math.max(0,1-step*groupPenalty/a):0;next[i]=Math.max(-2,Math.min(2,next[i]*shrink));next[i+n]=Math.max(-2,Math.min(2,next[i+n]*shrink));}z=next.map((v,i)=>v+(t-1)/nt*(v-x[i]));x=next;t=nt;}
 const fit=ix=>{let e=0,b=0;for(const j of ix){let p=0;for(let i=0;i<dim;i++)p+=cols[i][j]*x[i];e+=(y[j]-p)**2;b+=y[j]*y[j];}return 1-e/Math.max(1e-30,b);};
 const trainFit=fit(train),holdoutFit=fit(held);
 return result(x,trainFit<.4?"insufficient-fit":holdoutFit<.05?"holdout-not-improved":"experimental-fit",trainFit,holdoutFit);
}
export { portChannels,buildPortSystem,fitPortSystem };
