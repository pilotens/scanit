// Frequency-sampled 2D TMz FDTD: each frequency uses its own frozen Cole-Cole epsilon and conductivity. Not broadband dispersive FDTD.
import { dielectric } from './dielectric.js';
function phantomMaterial(x,z,layout,shapes,fatMm){
 const distance=layout==="bounded"?Math.min(z,88-z,48-Math.abs(x)):z;
 let material=distance<0?"air":distance<2?"skin":distance<2+fatMm?"fat":"muscle";
 if((layout==="thorax"||layout==="bounded")&&distance>=2+fatMm){
  if(Math.abs(x)>14&&Math.abs(x)<42&&Math.hypot((Math.abs(x)-28)/8,(z-21)/5)<=1)material="bone";
  if(Math.hypot((Math.abs(x)-24)/19,(z-58)/26)<=1)material="lung";
 }
 for(const s of shapes)if(Math.hypot((x-s.x)/s.rx,(z-s.z)/s.rz)<=1)material=s.material;
 return material;
}

function narrowSweep({layout="layers",shapes=[],fatMm=10,dx=2,freqs=[.6,1,1.4],cycles=6,collect=false,view="front",probe=null,contrast=[]}={}){
 if(!["layers","thorax","bounded"].includes(layout)||!["front","perimeter"].includes(view)||(view==="perimeter"&&layout!=="bounded")||![1,2].includes(dx)||!Number.isFinite(fatMm)||fatMm<4||fatMm>24||!Number.isInteger(cycles)||cycles<4||cycles>12||!Array.isArray(freqs)||freqs.length<1||freqs.length>5||freqs.some(f=>![.6,1,1.4].includes(f))||new Set(freqs).size!==freqs.length||!Array.isArray(shapes)||shapes.length>4||shapes.some(s=>!s||![s.x,s.z,s.rx,s.rz].every(Number.isFinite)||s.rx<2||s.rz<2||s.rx>25||s.rz>25||Math.abs(s.x)+s.rx>45||s.z-s.rz<2+fatMm||s.z+s.rz>84||!["blood","heart","lung","bone","muscle","fat","aorta"].includes(s.material)))throw Error("Invalid phantom");
 if(probe!==null&&(!probe||![probe.x,probe.z,probe.de,probe.ds].every(Number.isFinite)||probe.x%dx!==0||probe.z%dx!==0||Math.abs(probe.x)>36||probe.z<16||probe.z>76||probe.de<0||probe.de>.5||probe.ds<0||probe.ds>.01))throw Error("Invalid numerical derivative probe");
 if(!Array.isArray(contrast)||contrast.length>304||contrast.some(p=>!p||![p.x,p.z,p.de,p.ds].every(Number.isFinite)||p.x%4!==0||p.z%4!==0||Math.abs(p.x)>36||p.z<16||p.z>76||Math.abs(p.de)>20||Math.abs(p.ds)>.8)||new Set(contrast.map(p=>p.x+":"+p.z)).size!==contrast.length)throw Error("Invalid contrast model");
 const patches=new Map(contrast.map(p=>[p.x+":"+p.z,p]));
 const nx=144/dx,ny=128/dx,n=nx*ny,dt=.002*dx,S=299.792458*dt/dx;
 const sensors=view==="front"?[-40,-20,0,20,40].map(x=>({x,z:-4})): [{x:-40,z:-4},{x:0,z:-4},{x:40,z:-4},{x:-52,z:32},{x:52,z:32},{x:-52,z:64},{x:52,z:64}];
 const ax=sensors.map(p=>p.x),ant=sensors.map(p=>Math.round((p.x+72)/dx)+Math.round((p.z+24)/dx)*nx);
 const grid=[];for(let z=16;z<=76;z+=4)for(let x=-36;x<=36;x+=4)grid.push({x,z,i:Math.round((x+72)/dx)+Math.round((z+24)/dx)*nx,material:phantomMaterial(x,z,layout,shapes,fatMm)});
 const mats=Array.from({length:n},(_,i)=>phantomMaterial((i%nx)*dx-72,Math.floor(i/nx)*dx-24,layout,shapes,fatMm));
 const data=[],fields=[];let finite=true;
 for(const f of freqs){
  const properties=Object.fromEntries([...new Set(mats)].map(m=>[m,dielectric(m,f)]));
  const a=new Float64Array(n),b=new Float64Array(n),damp=new Float64Array(n);
  for(let i=0;i<n;i++){let {er,sigma}=properties[mats[i]];const xx=i%nx*dx-72,zz=Math.floor(i/nx)*dx-24;const p=patches.get(4*Math.floor((xx+2)/4)+":"+4*Math.floor((zz+2)/4));if(p){er=Math.max(1,er+p.de);sigma=Math.max(0,sigma+p.ds);}if(probe&&i%nx*dx-72===probe.x&&Math.floor(i/nx)*dx-24===probe.z){er+=probe.de;sigma+=probe.ds;}const loss=sigma*112.9409067*dt/(2*er);a[i]=(1-loss)/(1+loss);b[i]=S/(er*(1+loss));const x=i%nx,y=Math.floor(i/nx),edge=Math.min(x,y,nx-1-x,ny-1-y)*dx;damp[i]=Math.exp(-.18*Math.max(0,(22-edge)/22)**3);}
  const steps=Math.ceil(cycles/(f*dt)),start=Math.ceil((cycles-2)/(f*dt));
  const source=Float64Array.from({length:steps},(_,t)=>Math.sin(2*Math.PI*f*t*dt)*Math.min(1,t*dt*f/2));
  const sr=source.slice(start).reduce((s,v,t)=>s+v*Math.cos(2*Math.PI*f*(t+start)*dt),0),si=source.slice(start).reduce((s,v,t)=>s-v*Math.sin(2*Math.PI*f*(t+start)*dt),0);
  const recs=[],flds=[];
  for(let tx=0;tx<ant.length;tx++){
   const E=new Float64Array(n),Hx=new Float64Array(n),Hy=new Float64Array(n),r=new Float64Array(ant.length*2),field=new Float64Array(grid.length*2);
   for(let t=0;t<steps;t++){
    for(let i=0;i<n-nx;i++)Hx[i]=(Hx[i]-S*(E[i+nx]-E[i]))*damp[i];
    for(let y=0;y<ny;y++)for(let x=0;x<nx-1;x++){const i=y*nx+x;Hy[i]=(Hy[i]+S*(E[i+1]-E[i]))*damp[i];}
    for(let y=1;y<ny-1;y++)for(let x=1;x<nx-1;x++){const i=y*nx+x;E[i]=(a[i]*E[i]+b[i]*(Hy[i]-Hy[i-1]-Hx[i]+Hx[i-nx]))*damp[i];}
    E[ant[tx]]+=source[t];
    if(t>=start){const c=Math.cos(2*Math.PI*f*t*dt),s=-Math.sin(2*Math.PI*f*t*dt);for(let j=0;j<ant.length;j++){const v=E[ant[j]];r[2*j]+=v*c;r[2*j+1]+=v*s;}if(collect)for(let j=0;j<grid.length;j++){const v=E[grid[j].i];field[2*j]+=v*c;field[2*j+1]+=v*s;}}
   }
   const norm=sr*sr+si*si;for(const ar of [r,field])for(let j=0;j<ar.length;j+=2){const re=ar[j],im=ar[j+1];ar[j]=(re*sr+im*si)/norm;ar[j+1]=(im*sr-re*si)/norm;}
   finite=finite&&E.every(Number.isFinite)&&Hx.every(Number.isFinite)&&Hy.every(Number.isFinite);
   recs.push(r);if(collect)flds.push(field);
  }
  data.push(recs);fields.push(flds);
 }
 return {layout,fatMm,dx,dt,cycles,freqs,ax,sensors,view,grid:grid.map(({x,z,material})=>({x,z,material})),data,fields,finite};
}

function narrowImage(ref,scan,{noise=0,seed=1}={}){
 if(!ref.finite||!scan.finite||ref.dx!==scan.dx||ref.cycles!==scan.cycles||ref.layout!==scan.layout||ref.view!==scan.view||ref.freqs.join()!==scan.freqs.join()||ref.fields.some(f=>f.length!==ref.ax.length)||!Number.isFinite(noise)||noise<0||noise>.1||!Number.isInteger(seed))throw Error("Incompatible tissue sweeps");
 const channels=[];for(let k=0;k<ref.freqs.length;k++)for(let a=0;a<ref.ax.length;a++)for(let b=a+1;b<ref.ax.length;b++){const r=ref.data[k][a],s=scan.data[k][a];channels.push({k,a,b,re:s[2*b]-r[2*b],im:s[2*b+1]-r[2*b+1],base:r[2*b]**2+r[2*b+1]**2});}
 const base=channels.reduce((s,c)=>s+c.base,0),sigma=noise*Math.sqrt(base/(2*channels.length));
 let state=seed>>>0;const rand=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return(state+.5)/4294967296;};const normal=()=>Math.sqrt(-2*Math.log(rand()))*Math.cos(2*Math.PI*rand());
 for(const c of channels){c.re+=sigma*normal();c.im+=sigma*normal();}
 const energy=channels.reduce((s,c)=>s+c.re*c.re+c.im*c.im,0);
 const cells=ref.grid.map((p,i)=>{
 let cr=0,ci=0,ke=0;
 for(const {k,a,b,re,im} of channels){
 const A=ref.fields[k][a],B=ref.fields[k][b],w=2*Math.PI*ref.freqs[k];
 const gr=(A[2*i]*B[2*i]-A[2*i+1]*B[2*i+1])*w,gi=(A[2*i]*B[2*i+1]+A[2*i+1]*B[2*i])*w;
 cr+=gr*re+gi*im;ci+=gr*im-gi*re;ke+=gr*gr+gi*gi;
 }
 return {x:p.x,z:p.z,sensitivity:Math.sqrt(ke),score:energy>1e-30&&ke>1e-30?Math.min(1,Math.hypot(cr,ci)/Math.sqrt(energy*ke)):0};
 });
 const maxSensitivity=Math.max(...cells.map(p=>p.sensitivity));
 for(const p of cells){p.sensitivity/=Math.max(maxSensitivity,1e-30);p.weighted=p.score*Math.pow(p.sensitivity,.25);}
 const peak=cells.reduce((a,b)=>a.score>=b.score?a:b),weightedPeak=cells.reduce((a,b)=>a.weighted>=b.weighted?a:b),relative=Math.sqrt(energy/Math.max(base,1e-30));
 const reason=relative<=.001?'weak-residual':relative>.05?'reference-mismatch':peak.score<.4?'low-coherence':Math.hypot(peak.x-weightedPeak.x,peak.z-weightedPeak.z)>12?'depth-unstable':'candidate';
 return {cells,peak,weightedPeak,relative,channels:channels.length,detected:relative>.001&&peak.score>.4,accepted:reason==='candidate',reason};
}
export { phantomMaterial,narrowSweep,narrowImage };
