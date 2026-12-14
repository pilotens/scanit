// Minimal 3D vector Yee-style FDTD and linearized volume localization. Homogeneous synthetic phantom only.
function volumeSweep({target=null,collect=false,frequency=2,steps=800}={}){
 if(![1.5,2].includes(frequency)||!Number.isInteger(steps)||steps<650||steps>1200||target!==null&&(!target||![target.x,target.y,target.z,target.r,target.delta].every(Number.isFinite)||target.r<4||target.r>12||Math.max(Math.abs(target.x),Math.abs(target.y),Math.abs(target.z))+target.r>24||target.delta<=0||target.delta>6))throw Error("Invalid 3D phantom");
 const N=22,dx=4,dt=.006,S=299.792458*dt/dx,n=N**3,plane=N*N;
 const pos=i=>4*i-44,idx=(x,y,z)=>Math.round((x+44)/4)+N*Math.round((y+44)/4)+plane*Math.round((z+44)/4);
 const sensors=[{x:-28,y:-12,z:-16},{x:28,y:-12,z:-16},{x:0,y:28,z:-16},{x:-28,y:12,z:16},{x:28,y:12,z:16},{x:0,y:-28,z:16}];
 const ant=sensors.map(p=>idx(p.x,p.y,p.z)),grid=[];
 for(let z=-16;z<=16;z+=8)for(let y=-16;y<=16;y+=8)for(let x=-16;x<=16;x+=8)grid.push({x,y,z,i:idx(x,y,z)});
 const a=new Float64Array(n),b=new Float64Array(n),damp=new Float64Array(n);
 for(let z=0;z<N;z++)for(let y=0;y<N;y++)for(let x=0;x<N;x++){const i=x+y*N+z*plane,inside=target&&Math.hypot(pos(x)-target.x,pos(y)-target.y,pos(z)-target.z)<=target.r,eps=6+(inside?target.delta:0),loss=.03*112.9409067*dt/(2*eps);a[i]=(1-loss)/(1+loss);b[i]=S/(eps*(1+loss));const edge=Math.min(x,y,z,N-1-x,N-1-y,N-1-z)*dx;damp[i]=Math.exp(-.22*Math.max(0,(16-edge)/16)**3);}
 const start=steps-Math.ceil(2/(frequency*dt)),wave=Float64Array.from({length:steps},(_,t)=>Math.sin(2*Math.PI*frequency*t*dt)*Math.min(1,t*dt*frequency/2));
 let sr=0,si=0;for(let t=start;t<steps;t++){sr+=wave[t]*Math.cos(2*Math.PI*frequency*t*dt);si-=wave[t]*Math.sin(2*Math.PI*frequency*t*dt);}
 const norm=sr*sr+si*si,normalize=r=>{for(let j=0;j<r.length;j+=2){const re=r[j],im=r[j+1];r[j]=(re*sr+im*si)/norm;r[j+1]=(im*sr-re*si)/norm;}};
 const data=[],fields=[];let finite=true;
 for(let tx=0;tx<ant.length;tx++){
 const Ex=new Float64Array(n),Ey=new Float64Array(n),Ez=new Float64Array(n),Hx=new Float64Array(n),Hy=new Float64Array(n),Hz=new Float64Array(n),rec=new Float64Array(ant.length*2),field=new Float64Array(grid.length*6);
 for(let t=0;t<steps;t++){
  for(let z=0;z<N-1;z++)for(let y=0;y<N-1;y++)for(let x=0;x<N-1;x++){const i=x+y*N+z*plane;
   Hx[i]=(Hx[i]-S*(Ez[i+N]-Ez[i]-Ey[i+plane]+Ey[i]))*damp[i];
   Hy[i]=(Hy[i]-S*(Ex[i+plane]-Ex[i]-Ez[i+1]+Ez[i]))*damp[i];
   Hz[i]=(Hz[i]-S*(Ey[i+1]-Ey[i]-Ex[i+N]+Ex[i]))*damp[i];
  }
  for(let z=1;z<N-1;z++)for(let y=1;y<N-1;y++)for(let x=1;x<N-1;x++){const i=x+y*N+z*plane;
   Ex[i]=(a[i]*Ex[i]+b[i]*(Hz[i]-Hz[i-N]-Hy[i]+Hy[i-plane]))*damp[i];
   Ey[i]=(a[i]*Ey[i]+b[i]*(Hx[i]-Hx[i-plane]-Hz[i]+Hz[i-1]))*damp[i];
   Ez[i]=(a[i]*Ez[i]+b[i]*(Hy[i]-Hy[i-1]-Hx[i]+Hx[i-N]))*damp[i];
  }
  Ez[ant[tx]]+=wave[t];
  if(t>=start){const c=Math.cos(2*Math.PI*frequency*t*dt),s=-Math.sin(2*Math.PI*frequency*t*dt);for(let j=0;j<ant.length;j++){const v=Ez[ant[j]];rec[2*j]+=v*c;rec[2*j+1]+=v*s;}if(collect)for(let j=0;j<grid.length;j++){const i=grid[j].i,off=6*j;field[off]+=Ex[i]*c;field[off+1]+=Ex[i]*s;field[off+2]+=Ey[i]*c;field[off+3]+=Ey[i]*s;field[off+4]+=Ez[i]*c;field[off+5]+=Ez[i]*s;}}
 }
 finite=finite&&[Ex,Ey,Ez,Hx,Hy,Hz].every(v=>v.every(Number.isFinite));
 normalize(rec);normalize(field);data.push(rec);if(collect)fields.push(field);
 }
 return {frequency,dx,dt,steps,sensors,grid:grid.map(({x,y,z})=>({x,y,z})),data,fields,finite};
}

function volumeImage(ref,scan,{noise=0,seed=1}={}){
 if(!ref.finite||!scan.finite||ref.frequency!==scan.frequency||ref.steps!==scan.steps||ref.fields.length!==ref.sensors.length||!Number.isFinite(noise)||noise<0||noise>.1||!Number.isInteger(seed))throw Error("Incompatible 3D sweeps");
 const channels=[];for(let a=0;a<ref.sensors.length;a++)for(let b=a+1;b<ref.sensors.length;b++){channels.push({a,b,re:scan.data[a][2*b]-ref.data[a][2*b],im:scan.data[a][2*b+1]-ref.data[a][2*b+1],base:ref.data[a][2*b]**2+ref.data[a][2*b+1]**2});}
 const base=channels.reduce((s,p)=>s+p.base,0),sigma=noise*Math.sqrt(base/(2*channels.length));
 let state=seed>>>0;const rand=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return(state+.5)/4294967296;};const normal=()=>Math.sqrt(-2*Math.log(rand()))*Math.cos(2*Math.PI*rand());
 for(const c of channels){c.re+=sigma*normal();c.im+=sigma*normal();}
 const energy=channels.reduce((s,p)=>s+p.re*p.re+p.im*p.im,0),theta=2*Math.PI*ref.frequency*ref.dt,ur=(Math.cos(theta)-1)/6,ui=-Math.sin(theta)/6;
 const cells=ref.grid.map((p,i)=>{
 let cr=0,ke=0;
 for(const {a,b,re,im} of channels){const A=ref.fields[a],B=ref.fields[b];let pr=0,pi=0;for(let q=0;q<6;q+=2){const j=6*i+q;pr+=A[j]*B[j]-A[j+1]*B[j+1];pi+=A[j]*B[j+1]+A[j+1]*B[j];}
 const gr=pr*ur-pi*ui,gi=pr*ui+pi*ur;cr+=gr*re+gi*im;ke+=gr*gr+gi*gi;}
 return {...p,score:energy>1e-30&&ke>1e-30?Math.max(0,Math.min(1,cr/Math.sqrt(energy*ke))):0,sensitivity:Math.sqrt(ke)};
 });
 const m=Math.max(...cells.map(c=>c.sensitivity));for(const c of cells)c.sensitivity/=Math.max(m,1e-30);
 const peak=cells.reduce((a,b)=>a.score>=b.score?a:b),relative=Math.sqrt(energy/Math.max(base,1e-30));
 const reason=relative<=Math.max(.001,3*noise)?'weak-residual':peak.score<=.4?'low-coherence':'candidate';
 return {cells,peak,relative,channels:channels.length,accepted:reason==='candidate',reason};
}
export { volumeSweep,volumeImage };
