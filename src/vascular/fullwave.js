// Synthetic 2D FDTD multi-static reference-field imaging. No human measurements, physical antenna or validated tissue model.
function sweep({background="layered",target=null,targets=null,dx=2,steps=1100,collect=false,layerShift=0}={}){
 if(!["uniform","layered"].includes(background)||![2,1].includes(dx)||!Number.isInteger(steps)||steps<400||steps>2400||!Number.isFinite(layerShift)||Math.abs(layerShift)>4)throw Error("Invalid sweep settings");
 const inclusions=targets===null?(target===null?[]:[target]):targets;
 if((targets!==null&&target!==null)||!Array.isArray(inclusions)||inclusions.length>4||inclusions.some(t=>!t||![t.x,t.z,t.r,t.delta].every(Number.isFinite)||t.r<2||t.r>16||Math.abs(t.x)>32||t.z<16||t.z>65||t.delta<=0||t.delta>12))throw Error("Invalid inclusion");
 const dt=.002*dx,S=299.792458*dt/dx,nx=160/dx,ny=140/dx,n=nx*ny;
 const ax=[-42,-28,-14,0,14,28,42],freqs=[1,1.5,2,2.5,3],antenna=ax.map(x=>Math.round((x+80)/dx)+Math.round(30/dx)*nx);
 const grid=[];for(let z=12;z<=72;z+=4)for(let x=-36;x<=36;x+=4)grid.push({x,z,i:Math.round((x+80)/dx)+Math.round((z+30)/dx)*nx});
 const er=new Float64Array(n),a=new Float64Array(n),b=new Float64Array(n),damp=new Float64Array(n);
 const material=z=>background==="uniform"?[6,.025]:z<0?[3,.005]:z<6?[8,.06]:z<18+layerShift?[4,.025]:[10,.09];
 for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
  const i=y*nx+x,xx=x*dx-80,z=y*dx-30;let [e,sigma]=material(z);
  for(const t of inclusions)if(Math.hypot(xx-t.x,z-t.z)<=t.r)e+=t.delta;
  er[i]=e;const loss=sigma*112.9409067*dt/(2*e);
  a[i]=(1-loss)/(1+loss);b[i]=S/(e*(1+loss));
  const edge=Math.min(x,y,nx-1-x,ny-1-y)*dx;damp[i]=Math.exp(-.16*Math.max(0,(22-edge)/22)**3);
 }
 const cos=freqs.map(f=>Float64Array.from({length:steps},(_,t)=>Math.cos(2*Math.PI*f*t*dt)));
 const sin=freqs.map(f=>Float64Array.from({length:steps},(_,t)=>-Math.sin(2*Math.PI*f*t*dt)));
 const source=Float64Array.from({length:steps},(_,t)=>{const q=Math.PI*2*(t*dt-.75);return (1-2*q*q)*Math.exp(-q*q);});
 const sourceSpectrum=freqs.map((_,k)=>[source.reduce((s,v,t)=>s+v*cos[k][t],0),source.reduce((s,v,t)=>s+v*sin[k][t],0)]);
 const fields=[],data=[];let finite=true;
 for(let tx=0;tx<antenna.length;tx++){
  const E=new Float64Array(n),Hx=new Float64Array(n),Hy=new Float64Array(n);
  const rec=freqs.map(()=>new Float64Array(antenna.length*2));
  const fld=collect?freqs.map(()=>new Float64Array(grid.length*2)):[];
  for(let t=0;t<steps;t++){
   for(let y=0;y<ny-1;y++)for(let x=0;x<nx;x++){const i=y*nx+x;Hx[i]=(Hx[i]-S*(E[i+nx]-E[i]))*damp[i];}
   for(let y=0;y<ny;y++)for(let x=0;x<nx-1;x++){const i=y*nx+x;Hy[i]=(Hy[i]+S*(E[i+1]-E[i]))*damp[i];}
   for(let y=1;y<ny-1;y++)for(let x=1;x<nx-1;x++){const i=y*nx+x;E[i]=(a[i]*E[i]+b[i]*(Hy[i]-Hy[i-1]-Hx[i]+Hx[i-nx]))*damp[i];}
   E[antenna[tx]]+=source[t];
   for(let k=0;k<freqs.length;k++){
    const c=cos[k][t],s=sin[k][t],r=rec[k];
    for(let j=0;j<antenna.length;j++){const v=E[antenna[j]];r[2*j]+=v*c;r[2*j+1]+=v*s;}
    if(collect){const r=fld[k];for(let j=0;j<grid.length;j++){const v=E[grid[j].i];r[2*j]+=v*c;r[2*j+1]+=v*s;}}
   }
  }
  finite=finite&&E.every(Number.isFinite)&&Hx.every(Number.isFinite)&&Hy.every(Number.isFinite);
  data.push(rec);if(collect)fields.push(fld);
 }
 return {background,dx,dt,steps,ax,freqs,grid:grid.map(({x,z,i})=>({x,z,eps:er[i]})),sourceSpectrum,fields,data,finite};
}

function prepareImaging(ref,scan,{noise=0,seed=1,nuisance=[]}={}){
 if(ref.background!==scan.background||ref.dx!==scan.dx||ref.steps!==scan.steps||!ref.finite||!scan.finite||ref.fields.length!==ref.ax.length||!Number.isFinite(noise)||noise<0||noise>.1||!Number.isInteger(seed))throw Error("Incompatible sweeps");
 const mul=(a,b)=>[a[0]*b[0]-a[1]*b[1],a[0]*b[1]+a[1]*b[0]];
 const div=(a,b)=>mul(a,[b[0]/(b[0]**2+b[1]**2),-b[1]/(b[0]**2+b[1]**2)]);
 const y=[],channels=[];
 for(let tx=0;tx<ref.ax.length;tx++)for(let rx=tx+1;rx<ref.ax.length;rx++)for(let k=0;k<ref.freqs.length;k++){
 const r=ref.data[tx][k],s=scan.data[tx][k];y.push(s[2*rx]-r[2*rx],s[2*rx+1]-r[2*rx+1]);channels.push({tx,rx,k});
 }
 const refEnergy=channels.reduce((s,{tx,rx,k})=>s+ref.data[tx][k][2*rx]**2+ref.data[tx][k][2*rx+1]**2,0);
 let state=seed>>>0;
 const rand=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return (state+.5)/4294967296;};
 const normal=()=>Math.sqrt(-2*Math.log(rand()))*Math.cos(2*Math.PI*rand());
 const sigma=noise*Math.sqrt(refEnergy/y.length);
 for(let j=0;j<y.length;j++)y[j]+=sigma*normal();
 const rawEnergy=y.reduce((s,v)=>s+v*v,0);
 const basis=[];
 for(const alt of nuisance){
  if(alt.background!==ref.background||alt.dx!==ref.dx||alt.steps!==ref.steps||!alt.finite)throw Error('Incompatible nuisance reference');
  const v=channels.flatMap(({tx,rx,k})=>[alt.data[tx][k][2*rx]-ref.data[tx][k][2*rx],alt.data[tx][k][2*rx+1]-ref.data[tx][k][2*rx+1]]);
  for(const u of basis){const d=v.reduce((s,a,i)=>s+a*u[i],0);for(let i=0;i<v.length;i++)v[i]-=d*u[i];}
  const norm=Math.hypot(...v);if(norm>1e-12)basis.push(v.map(a=>a/norm));
 }
 const project=v=>{for(const u of basis){const d=v.reduce((s,a,i)=>s+a*u[i],0);for(let i=0;i<v.length;i++)v[i]-=d*u[i];}return v;};
 project(y);
 const energy=y.reduce((s,v)=>s+v*v,0);
 const kernels=ref.grid.map((p,i)=>{
 const kernel=[];
 for(let j=0;j<channels.length;j++){
 const {tx,rx,k}=channels[j],w=2*Math.PI*ref.freqs[k]*ref.dt;
 const a=ref.fields[tx][k],b=ref.fields[rx][k];
 const g=div(mul(mul([a[2*i],a[2*i+1]],[b[2*i],b[2*i+1]]),[(Math.cos(w)-1)/p.eps,-Math.sin(w)/p.eps]),ref.sourceSpectrum[k]);
 kernel.push(g[0],g[1]);
 }
 project(kernel);
 return kernel;
 });
 return {y,kernels,channels,grid:ref.grid,energy,refEnergy,rawEnergy,nuisanceRank:basis.length};
}

function imageFromSweeps(ref,scan,options={}){
 const {y,kernels,channels,grid,energy,refEnergy,rawEnergy,nuisanceRank}=prepareImaging(ref,scan,options);
 const cells=grid.map((p,i)=>{const kernel=kernels[i];const cr=kernel.reduce((s,v,i)=>s+v*y[i],0),ke=kernel.reduce((s,v)=>s+v*v,0);return {x:p.x,z:p.z,score:energy>1e-20&&ke>1e-20?Math.min(1,Math.max(0,cr/Math.sqrt(energy*ke))):0};});
 const peak=cells.reduce((a,b)=>b.score>a.score?b:a),rel=Math.sqrt(energy/Math.max(refEnergy,1e-20));
 return {cells,peak,relativeResidual:rel,rawRelativeResidual:Math.sqrt(rawEnergy/Math.max(refEnergy,1e-20)),nuisanceRank,detected:rel>.0001&&peak.score>.25,channels:channels.length};
}

function evaluate(image,target){
 if(!target)return {error:null,dice:null,correctNegative:!image.detected};
 const error=image.detected?Math.hypot(target.x-image.peak.x,target.z-image.peak.z):null;
 let tp=0,fp=0,fn=0;
 for(const p of image.cells){const truth=Math.hypot(p.x-target.x,p.z-target.z)<=target.r,mask=image.detected&&p.score>=image.peak.score*.5;if(truth&&mask)tp++;else if(mask)fp++;else if(truth)fn++;}
 return {error,dice:2*tp+fp+fn?2*tp/(2*tp+fp+fn):null,correctNegative:null};
}
export { sweep, imageFromSweeps, evaluate, prepareImaging };
