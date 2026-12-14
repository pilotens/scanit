// Synthetic 2D research model only. No human data or hardware. Forward quadrature and inverse point dictionary deliberately differ.
function geometry(name){
 const s=(ax,az,bx,bz,r)=>({ax,az,bx,bz,r});
 if(name==="straight")return [s(-30,24,24,45,5)];
 if(name==="wide")return [s(-30,24,24,45,8)];
 if(name==="branch")return [s(-30,39,0,39,6),s(0,39,27,18,4.5),s(0,39,27,60,4.5)];
 if(name==="deep")return [s(-27,57,24,63,5)];
 return [];
}

function inside(x,z,segments,scale){
 return segments.some(s=>{const dx=s.bx-s.ax,dz=s.bz-s.az;const u=Math.max(0,Math.min(1,((x-s.ax)*dx+(z-s.az)*dz)/(dx*dx+dz*dz||1)));return Math.hypot(x-s.ax-u*dx,z-s.az-u*dz)<=s.r*scale;});
}

function simulate(name,noise,seed,mismatch){
 if(!["straight","wide","branch","deep","none"].includes(name)||!Number.isFinite(noise)||noise<0||noise>1||!Number.isInteger(seed)||!Number.isFinite(mismatch)||Math.abs(mismatch)>.15)throw Error("Invalid simulation settings");
 const segments=geometry(name),points=[];
 for(let z=6.75;z<80;z+=1.5)for(let x=-49.5;x<50;x+=1.5){
 const a=inside(x,z,segments,1.08),b=inside(x,z,segments,.92);
 if(a||b)points.push({x,z,mean:(Number(a)+Number(b))*.125,delta:(Number(a)-Number(b))*.25});
 }
 let state=seed>>>0;
 const rand=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return (state+.5)/4294967296;};
 const normal=()=>Math.sqrt(-2*Math.log(rand()))*Math.cos(2*Math.PI*rand());
 const obs=[];
 for(let tx=-54;tx<=54;tx+=12)for(let rx=tx;rx<=54;rx+=12){
 if(rx-tx>36)continue;
 for(let f=1;f<=5.001;f+=.25){
 let mr=0,mi=0,dr=0,di=0;
 for(const p of points){
 const d1=Math.hypot(p.x-tx,p.z),d2=Math.hypot(p.x-rx,p.z),d=d1+d2;
 const delay=d/(100*(1+mismatch*(.4+p.z/100)))+mismatch*.08*Math.sin(p.x/22);
 const amp=Math.exp(-.012*d*(1+mismatch*3))*(.85+.15*p.z/80);
 const phase=-2*Math.PI*f*delay,re=amp*Math.cos(phase),im=amp*Math.sin(phase);
 mr+=p.mean*re;mi+=p.mean*im;dr+=p.delta*re;di+=p.delta*im;
 }
 const staticR=noise*normal(),staticI=noise*normal();
 obs.push({tx,rx,f,mr:mr+staticR,mi:mi+staticI,dr:dr+noise*normal(),di:di+noise*normal()});
 }
 }
 return obs;
}

function recover(obs,iterations=45){
 if(!Array.isArray(obs)||!obs.length||obs.length>2000||!Number.isInteger(iterations)||iterations<1||iterations>100||obs.some(o=>!o||![o.tx,o.rx,o.f,o.mr,o.mi,o.dr,o.di].every(Number.isFinite)||Math.abs(o.tx)>54||Math.abs(o.rx)>54||o.f<1||o.f>5))throw Error("Invalid RF observations");
 const grid=[];
 for(let z=6;z<=78;z+=3)for(let x=-48;x<=48;x+=3)grid.push({x,z});
 const n=grid.length,m=obs.length*2,A=new Float64Array(n*m),norms=new Float64Array(n), y=new Float64Array(m),dy=new Float64Array(m);
 obs.forEach((o,j)=>{y[2*j]=o.mr;y[2*j+1]=o.mi;dy[2*j]=o.dr;dy[2*j+1]=o.di;});
 grid.forEach((p,i)=>{
 let ss=0;
 obs.forEach((o,j)=>{const d=Math.hypot(p.x-o.tx,p.z)+Math.hypot(p.x-o.rx,p.z),a=Math.exp(-.012*d),ph=-2*Math.PI*o.f*d/100;
 const r=a*Math.cos(ph),q=a*Math.sin(ph);
 A[i*m+2*j]=r;A[i*m+2*j+1]=q;ss+=r*r+q*q;});
 const norm=Math.sqrt(ss);norms[i]=norm;for(let j=0;j<m;j++)A[i*m+j]/=norm;
 });
 const forward=(v)=>{const b=new Float64Array(m);for(let i=0;i<n;i++){const a=v[i];if(a===0)continue;const off=i*m;for(let j=0;j<m;j++)b[j]+=A[off+j]*a;}return b;};
 const adj=(b)=>{const v=new Float64Array(n);for(let i=0;i<n;i++){let s=0;const off=i*m;for(let j=0;j<m;j++)s+=A[off+j]*b[j];v[i]=s;}return v;};
 let v=Float64Array.from({length:n},(_,i)=>Math.sin(i*1.173)+.5),L=1;
 for(let k=0;k<12;k++){v=adj(forward(v));L=Math.sqrt(v.reduce((s,a)=>s+a*a,0));if(L===0)break;for(let i=0;i<n;i++)v[i]/=L;}
 L=Math.max(1,L*1.2);
 const fit=(data)=>{
 const correlation=adj(data),maxCorr=Math.max(0,...correlation);
 const lambda=Math.max(.12,maxCorr*.035);
 let x=new Float64Array(n),z=new Float64Array(n),t=1;
 for(let k=0;k<iterations;k++){
 const r=forward(z);for(let j=0;j<m;j++)r[j]-=data[j];
 const g=adj(r),next=new Float64Array(n),nt=(1+Math.sqrt(1+4*t*t))/2;
 for(let i=0;i<n;i++){next[i]=Math.max(0,z[i]-(g[i]+lambda)/L);z[i]=next[i]+(t-1)/nt*(next[i]-x[i]);}
 x=next;t=nt;
 }
 const fitted=forward(x);let e=0,base=0;
 for(let j=0;j<m;j++){e+=(fitted[j]-data[j])**2;base+=data[j]**2;}
 const quality=base>0?Math.max(0,1-e/base):0;
 const values=Array.from(x,(a,i)=>a/norms[i]);
 return {values,quality};
 };
 const mean=fit(y),pulse=fit(dy);
 const peak=Math.max(...mean.values),pulsePeak=Math.max(...pulse.values);
 const detected=mean.quality>.15&&peak>.04;
 const cells=grid.map((p,i)=>({...p,mean:mean.values[i],pulse:pulse.values[i],mask:detected&&mean.values[i]>=peak*.28}));
 return {cells,quality:mean.quality,pulseQuality:pulse.quality,detected,peak,pulsePeak,channels:obs.length};
}

function assess(name,result){
 const segments=geometry(name);
 let tp=0,fp=0,fn=0,area=0,truthArea=0,minZ=Infinity,maxZ=-Infinity,minX=Infinity,maxX=-Infinity;
 for(const c of result.cells){const truth=inside(c.x,c.z,segments,1);if(truth)truthArea+=9;if(c.mask){area+=9;minZ=Math.min(minZ,c.z);maxZ=Math.max(maxZ,c.z);minX=Math.min(minX,c.x);maxX=Math.max(maxX,c.x);}if(truth&&c.mask)tp++;else if(c.mask)fp++;else if(truth)fn++;}
 const dice=2*tp+fp+fn?2*tp/(2*tp+fp+fn):null;
 const ends=segments.length?[{x:segments[0].ax,z:segments[0].az},...segments.map(s=>({x:s.bx,z:s.bz})).filter(p=>!segments.some(s=>s.ax===p.x&&s.az===p.z))]:[];
 const endpoints=ends.map(p=>({ ...p,covered:result.cells.some(c=>c.mask&&Math.hypot(c.x-p.x,c.z-p.z)<=3)}));
 return {dice,area,truthArea,bounds:area?{minZ,maxZ,minX,maxX}:null,tp,fp,fn,endpoints};
}

function thickness(result,x,z){
 if(!Number.isFinite(x)||!Number.isFinite(z))return null;
 const p=result.cells.find(c=>Math.abs(c.x-x)<=1.5&&Math.abs(c.z-z)<=1.5);
 if(!p||!p.mask)return null;
 let d=Math.min(p.x+49.5,49.5-p.x,p.z-4.5,79.5-p.z);
 for(const c of result.cells)if(!c.mask){
 const dx=Math.max(0,Math.abs(c.x-p.x)-1.5),dz=Math.max(0,Math.abs(c.z-p.z)-1.5);
 d=Math.min(d,Math.hypot(dx,dz));
 }
 return 2*d;
}

function truthCells(name){
 const g=geometry(name),cells=[];
 for(let z=6;z<=78;z+=3)for(let x=-48;x<=48;x+=3)cells.push({x,z,mask:inside(x,z,g,1)});
 return cells;
}
export { simulate, recover, assess, thickness, truthCells };
