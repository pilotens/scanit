// Exact forward-mode directional derivative of the discrete ADE update, away from material clamps.
// This computes Jv, not a full Jacobian or an adjoint. Synthetic research only.
import { models } from './debye.js';
function tangentVolume({steps=800,spacing=4,array='polarized',direction=[],sources=[0],contrast=[]}={}){
 const target=null,collect=false;
 if(!Array.isArray(direction)||!direction.length||direction.length>729||direction.some(p=>!p||![p.x,p.y,p.z,p.de,p.ds].every(Number.isFinite)||[p.x,p.y,p.z].some(v=>v%spacing!==0||Math.abs(v)>16)||Math.abs(p.de)>20||Math.abs(p.ds)>.8)||new Set(direction.map(p=>[p.x,p.y,p.z].join(','))).size!==direction.length)throw Error('Invalid direction');
 const directions=new Map(direction.map(p=>[[p.x,p.y,p.z].join(','),p]));
 if(!['standard','polarized'].includes(array)||![4,8].includes(spacing)||!Number.isInteger(steps)||steps<800||steps>1200||target!==null&&(!target||![target.x,target.y,target.z,target.r].every(Number.isFinite)||target.r<4||target.r>12||Math.max(Math.abs(target.x),Math.abs(target.y),Math.abs(target.z))+target.r>20||!["blood","heart","bone","fat"].includes(target.material)))throw Error("Invalid tissue volume");
 if(!Array.isArray(contrast)||contrast.length>729||contrast.some(p=>!p||![p.x,p.y,p.z,p.de,p.ds].every(Number.isFinite)||[p.x,p.y,p.z].some(v=>v%spacing!==0||Math.abs(v)>16)||Math.abs(p.de)>20||Math.abs(p.ds)>.8)||new Set(contrast.map(p=>[p.x,p.y,p.z].join(','))).size!==contrast.length)throw Error("Invalid contrast patches");
 const patches=new Map(contrast.map(p=>[[p.x,p.y,p.z].join(','),p]));
 const freqs=[.6,.8,1];
 function material(x,y,z){
  const edge=24-Math.max(Math.abs(x),Math.abs(y),Math.abs(z));
  if(edge<0)return "air";
  if(edge<4)return "skin";
  if(edge<8)return "fat";
  if(target&&Math.hypot(x-target.x,y-target.y,z-target.z)<=target.r)return target.material;
  if(Math.hypot((Math.abs(x)-12)/6,y/12,z/12)<=1)return "lung";
  return "muscle";
 }
 const N=22,dx=4,dt=.006,S=299.792458*dt/dx,n=N**3,plane=N*N;
 const pos=i=>4*i-44,idx=(x,y,z)=>Math.round((x+44)/4)+N*Math.round((y+44)/4)+plane*Math.round((z+44)/4);
 const sensors=[{x:-28,y:-12,z:-16},{x:28,y:-12,z:-16},{x:0,y:28,z:-16},{x:-28,y:12,z:16},{x:28,y:12,z:16},{x:0,y:-28,z:16}];
 const ports=sensors.map((p,i)=>({...p,site:i,pol:'z'}));
 if(array==='polarized')ports.push({...sensors[2],site:2,pol:'x'},{...sensors[5],site:5,pol:'y'});
 if(!Array.isArray(sources)||!sources.length||sources.some(i=>!Number.isInteger(i)||i<0||i>=ports.length)||new Set(sources).size!==sources.length)throw Error('Invalid source subset');
 const ant=ports.map(p=>idx(p.x,p.y,p.z)),grid=[];
 for(let z=-16;z<=16;z+=spacing)for(let y=-16;y<=16;y+=spacing)for(let x=-16;x<=16;x+=spacing)grid.push({x,y,z,i:idx(x,y,z)});
 const a=new Float64Array(n),b=new Float64Array(n),den=new Float64Array(n),damp=new Float64Array(n),deps=new Float64Array(n),dg=new Float64Array(n);
 const tau=[...new Set(Object.values(models).flatMap(m=>m.poles.map(p=>p.tauNs)))].sort((a,b)=>a-b),np=tau.length;
 const pa=tau.map(t=>(2*t-dt)/(2*t+dt)),pb=new Float64Array(n*np),active=new Uint8Array(n);
 for(let z=0;z<N;z++)for(let y=0;y<N;y++)for(let x=0;x<N;x++){
 const i=x+y*N+z*plane,xx=pos(x),yy=pos(y),zz=pos(z),m=models[material(xx,yy,zz)];
 const key=[xx,yy,zz].map(v=>spacing*Math.floor((v+spacing/2)/spacing)).join(','),p=patches.get(key);
 const eps=Math.max(1,m.epsInf+(p?.de??0)),sigma=Math.max(0,m.sigma+(p?.ds??0)),g=sigma*112.9409067*dt/2;let sum=0;
 const v=directions.get(key);if(v){if((v.de!==0&&m.epsInf+(p?.de??0)<=1)||(v.ds!==0&&m.sigma+(p?.ds??0)<=0))throw Error('Direction touches nondifferentiable material clamp');deps[i]=v.de;dg[i]=v.ds*112.9409067*dt/2;}
 for(const pole of m.poles){const k=tau.indexOf(pole.tauNs),v=pole.delta*dt/(2*pole.tauNs+dt);pb[i*np+k]=v;sum+=v;}
 active[i]=m.poles.length?1:0;den[i]=1/(eps+g+sum);a[i]=(eps-g-sum)*den[i];b[i]=S*den[i];
 const edge=Math.min(x,y,z,N-1-x,N-1-y,N-1-z)*dx;damp[i]=Math.exp(-.22*Math.max(0,(16-edge)/16)**3);
 }
 const wave=Float64Array.from({length:steps},(_,t)=>{const q=Math.PI*.8*(t*dt-2.0);return (1-2*q*q)*Math.exp(-q*q);});
 const cos=freqs.map(f=>Float64Array.from({length:steps},(_,t)=>Math.cos(2*Math.PI*f*t*dt))),sin=freqs.map(f=>Float64Array.from({length:steps},(_,t)=>-Math.sin(2*Math.PI*f*t*dt)));
 const spec=freqs.map((_,k)=>[wave.reduce((s,v,t)=>s+v*cos[k][t],0),wave.reduce((s,v,t)=>s+v*sin[k][t],0)]);
 const normalize=(r,k)=>{const [sr,si]=spec[k],norm=sr*sr+si*si;if(norm<1e-16)throw Error('Insufficient pulse spectrum');for(let j=0;j<r.length;j+=2){const re=r[j],im=r[j+1];r[j]=(re*sr+im*si)/norm;r[j+1]=(im*sr-re*si)/norm;}};
 const data=freqs.map(()=>[]),derivative=freqs.map(()=>[]),fields=freqs.map(()=>[]);let finite=true;
 for(const tx of sources){
 const Ex=new Float64Array(n),Ey=new Float64Array(n),Ez=new Float64Array(n),Hx=new Float64Array(n),Hy=new Float64Array(n),Hz=new Float64Array(n),Px=new Float64Array(n*np),Py=new Float64Array(n*np),Pz=new Float64Array(n*np),rec=freqs.map(()=>new Float64Array(ant.length*2)),field=collect?freqs.map(()=>new Float64Array(grid.length*6)):[];
 const dEx=new Float64Array(n),dEy=new Float64Array(n),dEz=new Float64Array(n),dHx=new Float64Array(n),dHy=new Float64Array(n),dHz=new Float64Array(n),dPx=new Float64Array(n*np),dPy=new Float64Array(n*np),dPz=new Float64Array(n*np),drec=freqs.map(()=>new Float64Array(ant.length*2));
 for(let t=0;t<steps;t++){
  for(let z=0;z<N-1;z++)for(let y=0;y<N-1;y++)for(let x=0;x<N-1;x++){const i=x+y*N+z*plane;
   Hx[i]=(Hx[i]-S*(Ez[i+N]-Ez[i]-Ey[i+plane]+Ey[i]))*damp[i];
 dHx[i]=(dHx[i]-S*(dEz[i+N]-dEz[i]-dEy[i+plane]+dEy[i]))*damp[i];
   Hy[i]=(Hy[i]-S*(Ex[i+plane]-Ex[i]-Ez[i+1]+Ez[i]))*damp[i];
 dHy[i]=(dHy[i]-S*(dEx[i+plane]-dEx[i]-dEz[i+1]+dEz[i]))*damp[i];
   Hz[i]=(Hz[i]-S*(Ey[i+1]-Ey[i]-Ex[i+N]+Ex[i]))*damp[i];
 dHz[i]=(dHz[i]-S*(dEy[i+1]-dEy[i]-dEx[i+N]+dEx[i]))*damp[i];
  }
  for(let z=1;z<N-1;z++)for(let y=1;y<N-1;y++)for(let x=1;x<N-1;x++){const i=x+y*N+z*plane;
   {const old=Ex[i],dold=dEx[i],off=i*np;let term=0,dterm=0;if(active[i])for(let k=0;k<np;k++)if(pb[off+k]){term+=(1-pa[k])*Px[off+k];dterm+=(1-pa[k])*dPx[off+k];}const next=a[i]*old+b[i]*(Hz[i]-Hz[i-N]-Hy[i]+Hy[i-plane])+den[i]*term;const dnext=a[i]*dold+b[i]*(dHz[i]-dHz[i-N]-dHy[i]+dHy[i-plane])+den[i]*(dterm+(deps[i]-dg[i])*old-(deps[i]+dg[i])*next);if(active[i])for(let k=0;k<np;k++)if(pb[off+k]){Px[off+k]=(pa[k]*Px[off+k]+pb[off+k]*(next+old))*damp[i];dPx[off+k]=(pa[k]*dPx[off+k]+pb[off+k]*(dnext+dold))*damp[i];}Ex[i]=next*damp[i];dEx[i]=dnext*damp[i];}
   {const old=Ey[i],dold=dEy[i],off=i*np;let term=0,dterm=0;if(active[i])for(let k=0;k<np;k++)if(pb[off+k]){term+=(1-pa[k])*Py[off+k];dterm+=(1-pa[k])*dPy[off+k];}const next=a[i]*old+b[i]*(Hx[i]-Hx[i-plane]-Hz[i]+Hz[i-1])+den[i]*term;const dnext=a[i]*dold+b[i]*(dHx[i]-dHx[i-plane]-dHz[i]+dHz[i-1])+den[i]*(dterm+(deps[i]-dg[i])*old-(deps[i]+dg[i])*next);if(active[i])for(let k=0;k<np;k++)if(pb[off+k]){Py[off+k]=(pa[k]*Py[off+k]+pb[off+k]*(next+old))*damp[i];dPy[off+k]=(pa[k]*dPy[off+k]+pb[off+k]*(dnext+dold))*damp[i];}Ey[i]=next*damp[i];dEy[i]=dnext*damp[i];}
   {const old=Ez[i],dold=dEz[i],off=i*np;let term=0,dterm=0;if(active[i])for(let k=0;k<np;k++)if(pb[off+k]){term+=(1-pa[k])*Pz[off+k];dterm+=(1-pa[k])*dPz[off+k];}const next=a[i]*old+b[i]*(Hy[i]-Hy[i-1]-Hx[i]+Hx[i-N])+den[i]*term;const dnext=a[i]*dold+b[i]*(dHy[i]-dHy[i-1]-dHx[i]+dHx[i-N])+den[i]*(dterm+(deps[i]-dg[i])*old-(deps[i]+dg[i])*next);if(active[i])for(let k=0;k<np;k++)if(pb[off+k]){Pz[off+k]=(pa[k]*Pz[off+k]+pb[off+k]*(next+old))*damp[i];dPz[off+k]=(pa[k]*dPz[off+k]+pb[off+k]*(dnext+dold))*damp[i];}Ez[i]=next*damp[i];dEz[i]=dnext*damp[i];}
  }
  const source=ports[tx].pol==='x'?Ex:ports[tx].pol==='y'?Ey:Ez;source[ant[tx]]+=wave[t];
  for(let k=0;k<freqs.length;k++){const cc=cos[k][t],ss=sin[k][t],r=rec[k];for(let j=0;j<ant.length;j++){const v=(ports[j].pol==='x'?Ex:ports[j].pol==='y'?Ey:Ez)[ant[j]];r[2*j]+=v*cc;r[2*j+1]+=v*ss;const dv=(ports[j].pol==='x'?dEx:ports[j].pol==='y'?dEy:dEz)[ant[j]];drec[k][2*j]+=dv*cc;drec[k][2*j+1]+=dv*ss;}if(collect){const r=field[k];for(let j=0;j<grid.length;j++){const i=grid[j].i,off=6*j;r[off]+=Ex[i]*cc;r[off+1]+=Ex[i]*ss;r[off+2]+=Ey[i]*cc;r[off+3]+=Ey[i]*ss;r[off+4]+=Ez[i]*cc;r[off+5]+=Ez[i]*ss;}}}

 }
 finite=finite&&[Ex,Ey,Ez,Hx,Hy,Hz,Px,Py,Pz,dEx,dEy,dEz,dHx,dHy,dHz,dPx,dPy,dPz].every(v=>v.every(Number.isFinite));
 for(let k=0;k<freqs.length;k++){normalize(rec[k],k);data[k].push(rec[k]);normalize(drec[k],k);derivative[k].push(drec[k]);if(collect){normalize(field[k],k);fields[k].push(field[k]);}}
 }
 return {freqs,dx,dt,steps,spacing,array,sources,derivative,sensors:ports,ports,grid:grid.map(({x,y,z})=>({x,y,z,material:material(x,y,z)})),data,fields,finite};
}

export { tangentVolume };
