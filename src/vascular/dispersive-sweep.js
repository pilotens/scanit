// Multi-static ADE-FDTD pulse sweep, common TissueSweep interface. Simulation only.
import { models } from './debye.js';
import { phantomMaterial } from './tissue-wave.js';
function dispersiveSweep({layout="bounded",shapes=[],fatMm=10,dx=2,freqs=[1,1.4],cycles=6,collect=false,view="front",contrast=[]}={}){
 if(!["layers","thorax","bounded"].includes(layout)||!["front","perimeter"].includes(view)||(view==="perimeter"&&layout!=="bounded")||dx!==2||!Number.isFinite(fatMm)||fatMm<4||fatMm>24||!Number.isInteger(cycles)||cycles<6||cycles>12||!Array.isArray(freqs)||freqs.length<1||freqs.length>5||freqs.some(f=>![.6,1,1.4].includes(f))||new Set(freqs).size!==freqs.length||!Array.isArray(shapes)||shapes.length>4||shapes.some(s=>!s||![s.x,s.z,s.rx,s.rz].every(Number.isFinite)||s.rx<2||s.rz<2||s.rx>25||s.rz>25||Math.abs(s.x)+s.rx>45||s.z-s.rz<2+fatMm||s.z+s.rz>84||!Object.hasOwn(models,s.material)||s.material==="air"))throw Error("Invalid dispersive phantom");
 if(!Array.isArray(contrast)||contrast.length>304||contrast.some(p=>!p||![p.x,p.z,p.de,p.ds].every(Number.isFinite)||p.x%4!==0||p.z%4!==0||Math.abs(p.x)>36||p.z<16||p.z>76||Math.abs(p.de)>20||Math.abs(p.ds)>.8)||new Set(contrast.map(p=>p.x+":"+p.z)).size!==contrast.length)throw Error("Invalid contrast patches");
 const patches=new Map(contrast.map(p=>[p.x+":"+p.z,p]));
 const nx=72,ny=64,n=nx*ny,dt=.004,S=299.792458*dt/dx,steps=Math.ceil(cycles/dt);
 const sensors=view==="front"?[-40,-20,0,20,40].map(x=>({x,z:-4})):[{x:-40,z:-4},{x:0,z:-4},{x:40,z:-4},{x:-52,z:32},{x:52,z:32},{x:-52,z:64},{x:52,z:64}];
 const ax=sensors.map(p=>p.x),ant=sensors.map(p=>Math.round((p.x+72)/dx)+Math.round((p.z+24)/dx)*nx);
 const grid=[];for(let z=16;z<=76;z+=4)for(let x=-36;x<=36;x+=4)grid.push({x,z,i:Math.round((x+72)/dx)+Math.round((z+24)/dx)*nx,material:phantomMaterial(x,z,layout,shapes,fatMm)});
 const tau=[...new Set(Object.values(models).flatMap(m=>m.poles.map(p=>p.tauNs)))].sort((a,b)=>a-b),np=tau.length,pa=tau.map(t=>(2*t-dt)/(2*t+dt)),pb=new Float64Array(n*np),den=new Float64Array(n),num=new Float64Array(n),damp=new Float64Array(n),hasPole=new Uint8Array(n);
 for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
  const i=y*nx+x,xx=x*dx-72,zz=y*dx-24,m=models[phantomMaterial(xx,zz,layout,shapes,fatMm)],p=patches.get(4*Math.floor((xx+2)/4)+":"+4*Math.floor((zz+2)/4));
  const er=Math.max(1,m.epsInf+(p?.de??0)),sigma=Math.max(0,m.sigma+(p?.ds??0)),g=sigma*112.9409067*dt/2;let sum=0;
  for(const pole of m.poles){const k=tau.indexOf(pole.tauNs),b=pole.delta*dt/(2*pole.tauNs+dt);pb[i*np+k]=b;sum+=b;}
  hasPole[i]=m.poles.length?1:0;den[i]=1/(er+g+sum);num[i]=er-g-sum;const edge=Math.min(x,y,nx-1-x,ny-1-y)*dx;damp[i]=Math.exp(-.18*Math.max(0,(22-edge)/22)**3);
 }
 const source=Float64Array.from({length:steps},(_,t)=>{const q=Math.PI*(t*dt-1.5);return (1-2*q*q)*Math.exp(-q*q);});
 const cos=freqs.map(f=>Float64Array.from({length:steps},(_,t)=>Math.cos(2*Math.PI*f*t*dt))),sin=freqs.map(f=>Float64Array.from({length:steps},(_,t)=>-Math.sin(2*Math.PI*f*t*dt)));
 const spec=freqs.map((_,k)=>[source.reduce((s,v,t)=>s+v*cos[k][t],0),source.reduce((s,v,t)=>s+v*sin[k][t],0)]);
 const data=freqs.map(()=>[]),fields=freqs.map(()=>[]);let finite=true;
 for(let tx=0;tx<ant.length;tx++){
  const E=new Float64Array(n),Hx=new Float64Array(n),Hy=new Float64Array(n),P=new Float64Array(n*np);
  const rec=freqs.map(()=>new Float64Array(ant.length*2)),fld=collect?freqs.map(()=>new Float64Array(grid.length*2)):[];
  for(let t=0;t<steps;t++){
   for(let i=0;i<n-nx;i++)Hx[i]=(Hx[i]-S*(E[i+nx]-E[i]))*damp[i];
   for(let y=0;y<ny;y++)for(let x=0;x<nx-1;x++){const i=y*nx+x;Hy[i]=(Hy[i]+S*(E[i+1]-E[i]))*damp[i];}
   for(let y=1;y<ny-1;y++)for(let x=1;x<nx-1;x++){
    const i=y*nx+x,old=E[i],off=i*np;let term=0;
    if(hasPole[i])for(let k=0;k<np;k++)if(pb[off+k]!==0)term+=(1-pa[k])*P[off+k];
    const next=(num[i]*old+term+S*(Hy[i]-Hy[i-1]-Hx[i]+Hx[i-nx]))*den[i];
    if(hasPole[i])for(let k=0;k<np;k++)if(pb[off+k]!==0)P[off+k]=(pa[k]*P[off+k]+pb[off+k]*(next+old))*damp[i];
    E[i]=next*damp[i];
   }
   E[ant[tx]]+=source[t];
   for(let k=0;k<freqs.length;k++){const c=cos[k][t],s=sin[k][t],r=rec[k];for(let j=0;j<ant.length;j++){const v=E[ant[j]];r[2*j]+=v*c;r[2*j+1]+=v*s;}if(collect){const r=fld[k];for(let j=0;j<grid.length;j++){const v=E[grid[j].i];r[2*j]+=v*c;r[2*j+1]+=v*s;}}}
  }
  finite=finite&&[E,Hx,Hy,P].every(a=>a.every(Number.isFinite));
  for(let k=0;k<freqs.length;k++){const [sr,si]=spec[k],d=sr*sr+si*si;if(d<1e-16)throw Error("Missing pulse spectrum");for(const a of collect?[rec[k],fld[k]]:[rec[k]])for(let j=0;j<a.length;j+=2){const r=a[j],i=a[j+1];a[j]=(r*sr+i*si)/d;a[j+1]=(i*sr-r*si)/d;}data[k].push(rec[k]);if(collect)fields[k].push(fld[k]);}
 }
 return {layout,view,fatMm,dx,dt,cycles,freqs,ax,sensors,grid:grid.map(({x,z,material})=>({x,z,material})),data,fields,finite,solver:"ade-pulse-v1"};
}
export { dispersiveSweep };
