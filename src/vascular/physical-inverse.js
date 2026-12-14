// Experimental discrete frequency-domain material-template Jacobian. Synthetic research only.
import { dielectric } from './dielectric.js';
function templateKernel(ref,p,i,k,a,b,material){
 const A=ref.fields[k][a],B=ref.fields[k][b],f=ref.freqs[k],theta=2*Math.PI*f*ref.dt;
 const bg=dielectric(p.material,f),t=dielectric(material,f),de=t.er-bg.er,ds=(t.sigma-bg.sigma)*112.9409067*ref.dt/2;
 const ur=-(de*(1-Math.cos(theta))+ds*(1+Math.cos(theta))),ui=-(de-ds)*Math.sin(theta);
 const pr=A[2*i]*B[2*i]-A[2*i+1]*B[2*i+1],pi=A[2*i]*B[2*i+1]+A[2*i+1]*B[2*i];
 return [pr*ur-pi*ui,pr*ui+pi*ur];
}
function ambiguityMap(ref,material="blood"){
 if(!ref.finite||ref.fields.some(f=>f.length!==ref.ax.length))throw Error("Missing reference fields");
 const columns=ref.grid.map((p,i)=>{
 const v=[];for(let k=0;k<ref.freqs.length;k++)for(let a=0;a<ref.ax.length;a++)for(let b=a+1;b<ref.ax.length;b++)v.push(...templateKernel(ref,p,i,k,a,b,material));
 const norm=Math.hypot(...v);return {v:v.map(x=>norm>1e-30?x/norm:0),norm};
 });
 const maxNorm=Math.max(...columns.map(c=>c.norm));
 const cells=ref.grid.map((p,i)=>{
 let ambiguity=0;const c=columns[i];
 if(c.norm>1e-30)for(let j=0;j<columns.length;j++){
  if(Math.hypot(p.x-ref.grid[j].x,p.z-ref.grid[j].z)<12||columns[j].norm<=1e-30)continue;
  const dot=c.v.reduce((s,v,k)=>s+v*columns[j].v[k],0);
  ambiguity=Math.max(ambiguity,Math.min(1,dot));
 }
 return {x:p.x,z:p.z,ambiguity,sensitivity:maxNorm>0?c.norm/maxNorm:0,defined:c.norm>1e-30};
 });
 const sorted=cells.filter(c=>c.defined).map(c=>c.ambiguity).sort((a,b)=>a-b);
 return {cells,median:sorted.length?sorted[Math.floor(sorted.length/2)]:null,defined:sorted.length};
}

function physicalImage(ref,scan,{material="blood",noise=0,seed=1}={}){
 if(!ref.finite||!scan.finite||ref.dx!==scan.dx||ref.cycles!==scan.cycles||ref.layout!==scan.layout||ref.view!==scan.view||ref.freqs.join()!==scan.freqs.join()||ref.fields.some(f=>f.length!==ref.ax.length)||!Number.isFinite(noise)||noise<0||noise>.1||!Number.isInteger(seed))throw Error("Incompatible sweeps");
 const channels=[];for(let k=0;k<ref.freqs.length;k++)for(let a=0;a<ref.ax.length;a++)for(let b=a+1;b<ref.ax.length;b++){const r=ref.data[k][a],s=scan.data[k][a];channels.push({k,a,b,re:s[2*b]-r[2*b],im:s[2*b+1]-r[2*b+1],base:r[2*b]**2+r[2*b+1]**2});}
 const base=channels.reduce((s,c)=>s+c.base,0),sigma=noise*Math.sqrt(base/(2*channels.length));
 let state=seed>>>0;const rand=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return(state+.5)/4294967296;};const normal=()=>Math.sqrt(-2*Math.log(rand()))*Math.cos(2*Math.PI*rand());
 for(const c of channels){c.re+=sigma*normal();c.im+=sigma*normal();}
 const energy=channels.reduce((s,c)=>s+c.re*c.re+c.im*c.im,0);
 const cells=ref.grid.map((p,i)=>{
 let cr=0,ke=0;
 for(const {k,a,b,re,im} of channels){
 const [gr,gi]=templateKernel(ref,p,i,k,a,b,material);
 cr+=gr*re+gi*im;ke+=gr*gr+gi*gi;
 }
 return {x:p.x,z:p.z,sensitivity:Math.sqrt(ke),score:energy>1e-30&&ke>1e-30?Math.max(0,Math.min(1,cr/Math.sqrt(energy*ke))):0};
 });
 const maxSensitivity=Math.max(...cells.map(p=>p.sensitivity));
 for(const p of cells){p.sensitivity/=Math.max(maxSensitivity,1e-30);p.weighted=p.score*Math.pow(p.sensitivity,.15);}
 const peak=cells.reduce((a,b)=>a.score>=b.score?a:b),weightedPeak=cells.reduce((a,b)=>a.weighted>=b.weighted?a:b),relative=Math.sqrt(energy/Math.max(base,1e-30));
 const reason=relative<=.001?"weak-residual":relative>.05?"reference-mismatch":peak.score<.35?"low-coherence":Math.hypot(peak.x-weightedPeak.x,peak.z-weightedPeak.z)>12?"depth-unstable":"candidate";
 return {cells,peak,weightedPeak,relative,channels:channels.length,accepted:reason==="candidate",reason,material};
}
export { physicalImage,ambiguityMap };
