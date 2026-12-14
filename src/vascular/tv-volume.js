// Joint vector total variation and central-difference derivative diagnostics. Synthetic research only.
import { buildPortSystem } from './polarized-volume.js';
function fitTV(ref,scan,{mode="polarized",tv=.025,ridge=.005,iterations=400}={}){
 if(!Array.isArray(scan.sources)||scan.sources.length!==scan.ports.length||scan.sources.some((q,i)=>q!==i)||!scan.finite||ref.array!==scan.array||ref.steps!==scan.steps||ref.freqs.join()!==scan.freqs.join()||JSON.stringify(ref.ports)!==JSON.stringify(scan.ports)||!Number.isFinite(tv)||tv<0||tv>.2||!Number.isFinite(ridge)||ridge<0||ridge>.1||!Number.isInteger(iterations)||iterations<50||iterations>800)throw Error("Invalid TV configuration");
 const s=buildPortSystem(ref,mode),{channels,train,held,cols,baseline,grid}=s,n=grid.length,dim=2*n,m=train.length;
 const y=channels.flatMap(({k,a,b})=>[scan.data[k][a][2*b],scan.data[k][a][2*b+1]]).map((v,i)=>v-baseline[i]);
 const relative=Math.hypot(...y)/Math.max(1e-30,Math.hypot(...baseline));
 const result=(x,reason,trainFit=0,holdoutFit=0)=>{const cells=grid.map(({x:px,y:py,z},i)=>({x:px,y:py,z,de:10*x[i],ds:.4*x[n+i],magnitude:Math.hypot(x[i],x[n+i])}));return {cells,peak:cells.reduce((a,b)=>a.magnitude>=b.magnitude?a:b),spacing:s.spacing,relative,reason,accepted:reason==="experimental-fit",trainFit,holdoutFit,diagnostics:s.diagnostics,tv,ridge};};
 if(relative<=.001)return result(new Float64Array(dim),"weak-residual");
 const A=cols.map(c=>Float64Array.from(train,j=>c[j]));
 const fw=x=>{const out=new Float64Array(m);for(let i=0;i<dim;i++){const c=A[i],v=x[i];for(let j=0;j<m;j++)out[j]+=c[j]*v;}return out;};
 const adj=v=>Float64Array.from(A,c=>{let q=0;for(let j=0;j<m;j++)q+=c[j]*v[j];return q;});
 let v=Float64Array.from({length:dim},(_,i)=>Math.sin(i*1.173)+.5),L=1;for(let k=0;k<30;k++){v=adj(fw(v));L=Math.hypot(...v);if(!L)break;for(let i=0;i<dim;i++)v[i]/=L;}
 const scale=Math.sqrt(Math.max(1e-30,L*1.2));
 for(const c of A)for(let j=0;j<m;j++)c[j]/=scale;
 const Y=Float64Array.from(train,j=>y[j]/scale),g0=adj(Y),penalty=tv*Math.max(...grid.map((_,i)=>Math.hypot(g0[i],g0[i+n])));
 const lookup=new Map(grid.map((p,i)=>[[p.x,p.y,p.z].join(","),i])),edges=[];
 for(let i=0;i<n;i++){const {x,y,z}=grid[i];for(const q of [[x+s.spacing,y,z],[x,y+s.spacing,z],[x,y,z+s.spacing]]){const j=lookup.get(q.join(","));if(j!==undefined)edges.push([i,j]);}}
 // Chambolle-Pock: joint vector-valued edge TV and L2 data fidelity; ||D||² <=12.
 const step=.2,p=new Float64Array(m),u=new Float64Array(edges.length),w=new Float64Array(edges.length);
 let x=new Float64Array(dim),bar=x.slice();
 for(let it=0;it<iterations;it++){
 const pred=fw(bar);
 for(let j=0;j<m;j++)p[j]=(p[j]+step*(pred[j]-Y[j]))/(1+step);
 const g=adj(p);
 for(let k=0;k<edges.length;k++){const [i,j]=edges[k];let a=u[k]+step*(bar[j]-bar[i]),b=w[k]+step*(bar[j+n]-bar[i+n]);const norm=Math.hypot(a,b),f=norm>0?Math.min(1,penalty/norm):0;a*=f;b*=f;u[k]=a;w[k]=b;g[i]-=a;g[j]+=a;g[i+n]-=b;g[j+n]+=b;}
 const next=Float64Array.from(x,(a,i)=>Math.max(-2,Math.min(2,(a-step*g[i])/(1+step*ridge))));
 bar=Float64Array.from(next,(a,i)=>2*a-x[i]);x=next;
 }
 const fit=ix=>{let e=0,b=0;for(const j of ix){let p=0;for(let i=0;i<dim;i++)p+=cols[i][j]*x[i];e+=(y[j]-p)**2;b+=y[j]*y[j];}return 1-e/Math.max(1e-30,b);};
 const trainFit=fit(train),holdoutFit=fit(held);
 return result(x,trainFit<.4?"insufficient-fit":holdoutFit<.05?"holdout-not-improved":"experimental-fit",trainFit,holdoutFit);
}

function derivativeComparison(ref,plus,minus,{point,de,ds,mode="polarized"}){
 if(![de,ds].every(Number.isFinite)||(!de&&!ds)||!point||![point.x,point.y,point.z].every(Number.isFinite))throw Error("Invalid probe");
 for(const v of [plus,minus])if(!Array.isArray(v.sources)||v.sources.length!==v.ports.length||v.sources.some((q,i)=>q!==i)||!v.finite||ref.array!==v.array||ref.steps!==v.steps||ref.freqs.join()!==v.freqs.join()||JSON.stringify(ref.ports)!==JSON.stringify(v.ports))throw Error("Incompatible perturbation");
 const s=buildPortSystem(ref,mode),i=s.grid.findIndex(p=>p.x===point.x&&p.y===point.y&&p.z===point.z),n=s.grid.length;if(i<0)throw Error("Probe outside lattice");
 let e=0,b=0,power=0,dot=0,nonlinear=0;
 const numerical=[],approx=[];
 for(let j=0;j<s.channels.length;j++){const {k,a,b:rx}=s.channels[j];for(let q=0;q<2;q++){
 const m=2*j+q,up=plus.data[k][a][2*rx+q],down=minus.data[k][a][2*rx+q],v=(up-down)/2,p=de/10*s.cols[i][m]+ds/.4*s.cols[n+i][m];
 numerical.push(v);approx.push(p);e+=(v-p)**2;b+=v*v;power+=p*p;dot+=v*p;nonlinear+=((up+down)/2-s.baseline[m])**2;
 }}
 if(b<1e-30||power<1e-30)throw Error("Unobservable probe");
 return {relativeError:Math.sqrt(e/b),coherence:dot/Math.sqrt(b*power),gain:Math.sqrt(power/b),evenResidual:Math.sqrt(nonlinear/b),observations:s.channels.length,numerical,approx};
}
export { fitTV,derivativeComparison };
