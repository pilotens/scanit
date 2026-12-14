// Independent direct harmonic solve of the same discrete TMz equations and boundary convention. Not an external Maxwell validation.
import { dielectric } from './dielectric.js';
import { models } from './debye.js';
import { phantomMaterial } from './tissue-wave.js';
function frequencySweep({layout="bounded",view="front",freqs=[1,1.4],cycles=6,fatMm=10,shapes=[],collect=false,dispersive=false}={}){
 if(!["layers","thorax","bounded"].includes(layout)||!["front","perimeter"].includes(view)||(view==="perimeter"&&layout!=="bounded")||!Array.isArray(freqs)||freqs.length<1||freqs.length>3||freqs.some(f=>![.6,1,1.4].includes(f))||new Set(freqs).size!==freqs.length||!Number.isFinite(fatMm)||fatMm<4||fatMm>24||!Number.isInteger(cycles)||cycles<6||cycles>12||!Array.isArray(shapes)||shapes.length>4||shapes.some(s=>!s||![s.x,s.z,s.rx,s.rz].every(Number.isFinite)||s.rx<2||s.rz<2||s.rx>25||s.rz>25||Math.abs(s.x)+s.rx>45||s.z-s.rz<2+fatMm||s.z+s.rz>84||!Object.hasOwn(models,s.material)||s.material==="air"))throw Error("Invalid frequency-domain model");
 const nx=72,ny=64,dx=2,dt=.004,S=299.792458*dt/dx,w=nx-2,h=ny-2,n=w*h,B=2*w+1;
 const sensors=view==="front"?[-40,-20,0,20,40].map(x=>({x,z:-4})):[{x:-40,z:-4},{x:0,z:-4},{x:40,z:-4},{x:-52,z:32},{x:52,z:32},{x:-52,z:64},{x:52,z:64}];
 const index=(x,z)=>Math.round((z+24)/dx-1)*w+Math.round((x+72)/dx-1);
 const ant=sensors.map(p=>index(p.x,p.z)),ax=sensors.map(p=>p.x),grid=[];
 for(let z=16;z<=76;z+=4)for(let x=-36;x<=36;x+=4)grid.push({x,z,i:index(x,z),material:phantomMaterial(x,z,layout,shapes,fatMm)});
 const damping=(x,y)=>Math.exp(-.18*Math.max(0,(22-Math.min(x,y,nx-1-x,ny-1-y)*dx)/22)**3);
 const data=[],fields=[],residuals=[];
 for(const f of freqs){
 const theta=2*Math.PI*f*dt,ct=Math.cos(theta),st=Math.sin(theta);
 const q=(x,y)=>{const d=damping(x,y),r=ct-d,i=st,den=r*r+i*i;return [S*d*r/den,-S*d*i/den];};
 const R=new Float64Array(n*B),I=new Float64Array(n*B),rows=[];
 const at=(i,j)=>i*B+j-i+w;
 for(let y=1;y<ny-1;y++)for(let x=1;x<nx-1;x++){
 const i=(y-1)*w+x-1,d=damping(x,y),m=phantomMaterial(x*dx-72,y*dx-24,layout,shapes,fatMm),prop=dispersive?models[m]:dielectric(m,f),er=dispersive?prop.epsInf:prop.er,sigma=prop.sigma,g=sigma*112.9409067*dt/2;
 let sum=0,pr=0,pi=0;
 if(dispersive)for(const p of prop.poles){
 const pa=(2*p.tauNs-dt)/(2*p.tauNs+dt),pb=p.delta*dt/(2*p.tauNs+dt);sum+=pb;
 // P at previous time: exp(-j theta) pb (1+d exp(-j theta))/(1-d pa exp(-j theta)).
 const nr=pb*(ct+d*(ct*ct-st*st)),ni=pb*(-st-2*d*ct*st),dr=1-d*pa*ct,di=d*pa*st,den=dr*dr+di*di;
 pr+=(1-pa)*(nr*dr+ni*di)/den;pi+=(1-pa)*(ni*dr-nr*di)/den;
 }
 const den=1/(er+g+sum),num=er-g-sum,b=d*S*den;
 let ar=1-d*den*(num*ct+pr),ai=-d*den*(-num*st+pi);
 const row=[];
 for(const [xx,yy,j,inside] of [[x,y,i+1,x<nx-2],[x-1,y,i-1,x>1],[x,y,i+w,y<ny-2],[x,y-1,i-w,y>1]]){
 const [qr,qi]=q(xx,yy);ar+=b*qr;ai+=b*qi;
 if(inside){R[at(i,j)]=-b*qr;I[at(i,j)]=-b*qi;row.push([j,-b*qr,-b*qi]);}
 }
 R[at(i,i)]=ar;I[at(i,i)]=ai;row.push([i,ar,ai]);rows.push(row);
 }
 // Independent harmonic banded LU (no pivot); require finite pivots and check original residual.
 for(let k=0;k<n;k++){
 const kk=at(k,k),r=R[kk],im=I[kk],den=r*r+im*im;
 if(!Number.isFinite(den)||den<1e-22)throw Error("Ill-conditioned frequency-domain pivot");
 for(let i=k+1;i<=Math.min(n-1,k+w);i++){
 const ik=at(i,k),ar=R[ik],ai=I[ik];if(ar===0&&ai===0)continue;
 const lr=(ar*r+ai*im)/den,li=(ai*r-ar*im)/den;R[ik]=lr;I[ik]=li;
 for(let j=k+1;j<=Math.min(n-1,k+w);j++){
 const kj=at(k,j),ij=at(i,j),ur=R[kj],ui=I[kj];R[ij]-=lr*ur-li*ui;I[ij]-=lr*ui+li*ur;
 }
 }
 }
 const recs=[],flds=[];
 for(const tx of ant){
 const xr=new Float64Array(n),xi=new Float64Array(n);xr[tx]=1;
 for(let i=0;i<n;i++)for(let j=Math.max(0,i-w);j<i;j++){const k=at(i,j);xr[i]-=R[k]*xr[j]-I[k]*xi[j];xi[i]-=R[k]*xi[j]+I[k]*xr[j];}
 for(let i=n-1;i>=0;i--){
 for(let j=i+1;j<=Math.min(n-1,i+w);j++){const k=at(i,j);xr[i]-=R[k]*xr[j]-I[k]*xi[j];xi[i]-=R[k]*xi[j]+I[k]*xr[j];}
 const k=at(i,i),ar=xr[i],ai=xi[i],r=R[k],im=I[k],den=r*r+im*im;xr[i]=(ar*r+ai*im)/den;xi[i]=(ai*r-ar*im)/den;
 }
 let e=0;for(let i=0;i<n;i++){let re=-(i===tx?1:0),im=0;for(const [j,r,q] of rows[i]){re+=r*xr[j]-q*xi[j];im+=r*xi[j]+q*xr[j];}e+=re*re+im*im;}
 const residual=Math.sqrt(e);if(!Number.isFinite(residual)||residual>1e-7)throw Error("Frequency-domain residual too large");residuals.push(residual);
 recs.push(Float64Array.from(ant.flatMap(i=>[xr[i],xi[i]])));if(collect)flds.push(Float64Array.from(grid.flatMap(p=>[xr[p.i],xi[p.i]])));
 }
 data.push(recs);fields.push(flds);
 }
 return {layout,view,fatMm,dx,dt,cycles,freqs,ax,sensors,grid:grid.map(({x,z,material})=>({x,z,material})),data,fields,finite:true,solver:dispersive?"harmonic-debye-v1":"harmonic-frozen-v1",maxResidual:Math.max(...residuals)};
}

function sweepDifference(a,b){
 if(a.freqs.join()!==b.freqs.join()||a.ax.length!==b.ax.length||a.view!==b.view)throw Error("Incompatible comparisons");
 let e=0,n=0;for(let k=0;k<b.freqs.length;k++)for(let i=0;i<b.ax.length;i++)for(let j=i+1;j<b.ax.length;j++)for(let q=0;q<2;q++){const r=a.data[k][i][2*j+q],s=b.data[k][i][2*j+q];e+=(r-s)**2;n+=s*s;}
 return Math.sqrt(e/Math.max(n,1e-30));
}
export { frequencySweep,sweepDifference };
