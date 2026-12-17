// 2D TMz ADE-FDTD with positive multi-Debye relaxation states. Research-only, restricted fit band 0.3–3 GHz.
import { dielectric } from './dielectric.js';
import { models } from './debye.js';
function dispersiveRun({mode="pulse",frequency=1,material="muscle",layout="slab",frozen=false,durationNs=8,dx=2}={}){
 if(!["pulse","tone"].includes(mode)||!Object.hasOwn(models,material)||!["slab","uniform-air"].includes(layout)||![.6,1,1.4].includes(frequency)||!Number.isFinite(durationNs)||durationNs<5||durationNs>12||![1,2].includes(dx)||frozen&&mode!=="tone")throw Error("Invalid dispersive experiment");
 const nx=128/dx,ny=128/dx,n=nx*ny,dt=.002*dx,S=299.792458*dt/dx,steps=Math.ceil(durationNs/dt);
 const tau=[...new Set(Object.values(models).flatMap(m=>m.poles.map(p=>p.tauNs)))].sort((a,b)=>a-b);
 const np=tau.length,P=Array.from({length:np},()=>new Float64Array(n)),pa=tau.map(t=>(2*t-dt)/(2*t+dt)),pb=Array.from({length:np},()=>new Float64Array(n));
 const E=new Float64Array(n),Hx=new Float64Array(n),Hy=new Float64Array(n),den=new Float64Array(n),numer=new Float64Array(n),damp=new Float64Array(n);
 const tx=Math.round(64/dx)+Math.round(20/dx)*nx,probes=[{x:64,z:42},{x:64,z:70}].map(p=>Math.round(p.x/dx)+Math.round(p.z/dx)*nx);
 for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
  const i=y*nx+x,m=layout==="uniform-air"||y*dx<28?"air":y*dx<30?"skin":y*dx<40?"fat":material;
  const md=models[m],prop=frozen?dielectric(m,frequency):null,er=prop?prop.er:md.epsInf,sigma=prop?prop.sigma:md.sigma,g=sigma*112.9409067*dt/2;
  let sum=0;
  if(!frozen)for(const p of md.poles){const j=tau.indexOf(p.tauNs),b=p.delta*dt/(2*p.tauNs+dt);pb[j][i]=b;sum+=b;}
  den[i]=1/(er+g+sum);numer[i]=er-g-sum;
  const edge=Math.min(x,y,nx-1-x,ny-1-y)*dx;damp[i]=Math.exp(-.18*Math.max(0,(22-edge)/22)**3);
 }
 const traces=probes.map(()=>[]),src=[];let maxField=0;
 for(let t=0;t<steps;t++){
  for(let i=0;i<n-nx;i++)Hx[i]=(Hx[i]-S*(E[i+nx]-E[i]))*damp[i];
  for(let y=0;y<ny;y++)for(let x=0;x<nx-1;x++){const i=y*nx+x;Hy[i]=(Hy[i]+S*(E[i+1]-E[i]))*damp[i];}
  for(let y=1;y<ny-1;y++)for(let x=1;x<nx-1;x++){
   const i=y*nx+x,old=E[i];let pterm=0;
   if(!frozen)for(let k=0;k<np;k++)if(pb[k][i]!==0)pterm+=(1-pa[k])*P[k][i];
   const next=(numer[i]*old+pterm+S*(Hy[i]-Hy[i-1]-Hx[i]+Hx[i-nx]))*den[i];
   if(!frozen)for(let k=0;k<np;k++)if(pb[k][i]!==0)P[k][i]=(pa[k]*P[k][i]+pb[k][i]*(next+old))*damp[i];
   E[i]=next*damp[i];
  }
  const time=t*dt,q=Math.PI*frequency*(time-1.5);
  const v=mode==="pulse"?(1-2*q*q)*Math.exp(-q*q):Math.sin(2*Math.PI*frequency*time)*Math.min(1,time*frequency/2);
  E[tx]+=v;src.push(v);
  for(let j=0;j<probes.length;j++)traces[j].push(E[probes[j]]);
  maxField=Math.max(maxField,Math.abs(E[tx]),...probes.map(i=>Math.abs(E[i])));
 }
 const finite=[E,Hx,Hy,...P].every(a=>a.every(Number.isFinite));
 return {dt,dx,mode,frequency,layout,material,frozen,durationNs,src,traces,finite,maxField};
}

function transfer(run,f){
 if(!Number.isFinite(f)||f<.3||f>3||run.mode==="tone"&&Math.abs(f-run.frequency)>1e-8)throw Error("Invalid spectral comparison");
 const start=run.mode==="tone"?Math.max(0,run.src.length-Math.floor(2/(f*run.dt))):0;
 const fourier=values=>{let re=0,im=0;for(let i=start;i<values.length;i++){const p=2*Math.PI*f*i*run.dt;re+=values[i]*Math.cos(p);im-=values[i]*Math.sin(p);}return [re,im];};
 const [sr,si]=fourier(run.src),d=sr*sr+si*si;
 if(d<1e-16)throw Error("Insufficient source spectrum");
 return run.traces.map(v=>{const [r,i]=fourier(v);return {re:(r*sr+i*si)/d,im:(i*sr-r*si)/d};});
}

function relativeDifference(a,b){
 if(a.length!==b.length||!a.length)throw Error("Mismatched transfer data");
 const e=a.reduce((s,p,i)=>s+(p.re-b[i].re)**2+(p.im-b[i].im)**2,0),n=b.reduce((s,p)=>s+p.re*p.re+p.im*p.im,0);
 return Math.sqrt(e/Math.max(n,1e-30));
}
export { dispersiveRun,transfer,relativeDifference };
