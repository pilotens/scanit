// Three-dimensional vector ADE pulse solver; homogeneous artificial single-Debye phantom, not tissue.
function pulseVolume({target=null,collect=false,steps=800,contrast=[]}={}){
 if(!Number.isInteger(steps)||steps<650||steps>1200||target!==null&&(!target||![target.x,target.y,target.z,target.r,target.delta].every(Number.isFinite)||target.r<4||target.r>12||Math.max(Math.abs(target.x),Math.abs(target.y),Math.abs(target.z))+target.r>24||target.delta<=0||target.delta>6))throw Error("Invalid 3D phantom");
 if(!Array.isArray(contrast)||contrast.length>125||contrast.some(p=>!p||![p.x,p.y,p.z,p.de].every(Number.isFinite)||[p.x,p.y,p.z].some(v=>v%8!==0||Math.abs(v)>16)||p.de<-.9||p.de>6)||new Set(contrast.map(p=>[p.x,p.y,p.z].join(','))).size!==contrast.length)throw Error('Invalid 3D contrast');
 const patches=new Map(contrast.map(p=>[[p.x,p.y,p.z].join(','),p.de]));
 const freqs=[1,1.5,2],tau=.05,delta=2;
 const N=22,dx=4,dt=.006,S=299.792458*dt/dx,n=N**3,plane=N*N;
 const pos=i=>4*i-44,idx=(x,y,z)=>Math.round((x+44)/4)+N*Math.round((y+44)/4)+plane*Math.round((z+44)/4);
 const sensors=[{x:-28,y:-12,z:-16},{x:28,y:-12,z:-16},{x:0,y:28,z:-16},{x:-28,y:12,z:16},{x:28,y:12,z:16},{x:0,y:-28,z:16}];
 const ant=sensors.map(p=>idx(p.x,p.y,p.z)),grid=[];
 for(let z=-16;z<=16;z+=8)for(let y=-16;y<=16;y+=8)for(let x=-16;x<=16;x+=8)grid.push({x,y,z,i:idx(x,y,z)});
 const a=new Float64Array(n),b=new Float64Array(n),c=new Float64Array(n),damp=new Float64Array(n);
 const pa=(2*tau-dt)/(2*tau+dt),pb=delta*dt/(2*tau+dt),g=.03*112.9409067*dt/2;
 for(let z=0;z<N;z++)for(let y=0;y<N;y++)for(let x=0;x<N;x++){
 const i=x+y*N+z*plane,xx=pos(x),yy=pos(y),zz=pos(z),inside=target&&Math.hypot(xx-target.x,yy-target.y,zz-target.z)<=target.r;
 const key=[xx,yy,zz].map(v=>8*Math.floor((v+4)/8)).join(',');
 const eps=4+(inside?target.delta:0)+(patches.get(key)??0);
 const den=eps+g+pb;a[i]=(eps-g-pb)/den;b[i]=S/den;c[i]=(1-pa)/den;
 const edge=Math.min(x,y,z,N-1-x,N-1-y,N-1-z)*dx;damp[i]=Math.exp(-.22*Math.max(0,(16-edge)/16)**3);
 }
 const wave=Float64Array.from({length:steps},(_,t)=>{const q=Math.PI*1.5*(t*dt-1.2);return (1-2*q*q)*Math.exp(-q*q);});
 const cos=freqs.map(f=>Float64Array.from({length:steps},(_,t)=>Math.cos(2*Math.PI*f*t*dt))),sin=freqs.map(f=>Float64Array.from({length:steps},(_,t)=>-Math.sin(2*Math.PI*f*t*dt)));
 const spec=freqs.map((_,k)=>[wave.reduce((s,v,t)=>s+v*cos[k][t],0),wave.reduce((s,v,t)=>s+v*sin[k][t],0)]);
 const normalize=(r,k)=>{const [sr,si]=spec[k],norm=sr*sr+si*si;if(norm<1e-16)throw Error('Insufficient pulse spectrum');for(let j=0;j<r.length;j+=2){const re=r[j],im=r[j+1];r[j]=(re*sr+im*si)/norm;r[j+1]=(im*sr-re*si)/norm;}};
 const data=freqs.map(()=>[]),fields=freqs.map(()=>[]);let finite=true;
 for(let tx=0;tx<ant.length;tx++){
 const Ex=new Float64Array(n),Ey=new Float64Array(n),Ez=new Float64Array(n),Hx=new Float64Array(n),Hy=new Float64Array(n),Hz=new Float64Array(n),Px=new Float64Array(n),Py=new Float64Array(n),Pz=new Float64Array(n),rec=freqs.map(()=>new Float64Array(ant.length*2)),field=collect?freqs.map(()=>new Float64Array(grid.length*6)):[];
 for(let t=0;t<steps;t++){
  for(let z=0;z<N-1;z++)for(let y=0;y<N-1;y++)for(let x=0;x<N-1;x++){const i=x+y*N+z*plane;
   Hx[i]=(Hx[i]-S*(Ez[i+N]-Ez[i]-Ey[i+plane]+Ey[i]))*damp[i];
   Hy[i]=(Hy[i]-S*(Ex[i+plane]-Ex[i]-Ez[i+1]+Ez[i]))*damp[i];
   Hz[i]=(Hz[i]-S*(Ey[i+1]-Ey[i]-Ex[i+N]+Ex[i]))*damp[i];
  }
  for(let z=1;z<N-1;z++)for(let y=1;y<N-1;y++)for(let x=1;x<N-1;x++){const i=x+y*N+z*plane;
   {const old=Ex[i],next=a[i]*old+b[i]*(Hz[i]-Hz[i-N]-Hy[i]+Hy[i-plane])+c[i]*Px[i];Px[i]=(pa*Px[i]+pb*(next+old))*damp[i];Ex[i]=next*damp[i];}
   {const old=Ey[i],next=a[i]*old+b[i]*(Hx[i]-Hx[i-plane]-Hz[i]+Hz[i-1])+c[i]*Py[i];Py[i]=(pa*Py[i]+pb*(next+old))*damp[i];Ey[i]=next*damp[i];}
   {const old=Ez[i],next=a[i]*old+b[i]*(Hy[i]-Hy[i-1]-Hx[i]+Hx[i-N])+c[i]*Pz[i];Pz[i]=(pa*Pz[i]+pb*(next+old))*damp[i];Ez[i]=next*damp[i];}
  }
  Ez[ant[tx]]+=wave[t];
  for(let k=0;k<freqs.length;k++){const cc=cos[k][t],ss=sin[k][t],r=rec[k];for(let j=0;j<ant.length;j++){const v=Ez[ant[j]];r[2*j]+=v*cc;r[2*j+1]+=v*ss;}if(collect){const r=field[k];for(let j=0;j<grid.length;j++){const i=grid[j].i,off=6*j;r[off]+=Ex[i]*cc;r[off+1]+=Ex[i]*ss;r[off+2]+=Ey[i]*cc;r[off+3]+=Ey[i]*ss;r[off+4]+=Ez[i]*cc;r[off+5]+=Ez[i]*ss;}}}

 }
 finite=finite&&[Ex,Ey,Ez,Hx,Hy,Hz,Px,Py,Pz].every(v=>v.every(Number.isFinite));
 for(let k=0;k<freqs.length;k++){normalize(rec[k],k);data[k].push(rec[k]);if(collect){normalize(field[k],k);fields[k].push(field[k]);}}
 }
 return {freqs,dx,dt,steps,sensors,grid:grid.map(({x,y,z})=>({x,y,z})),data,fields,finite};
}

export { pulseVolume };
