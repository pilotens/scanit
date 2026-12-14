// Independent 2D TMz Yee-style time-domain research solver; artificial sponge, no physical antenna or validated tissue model.
// E and H are normalized; dx in mm, dt in ns. No human exposure.
function fdtd({eps=4, inclusion=false, steps=1000, dx=2}={}){
 if(!Number.isFinite(eps)||eps<1||eps>20||!Number.isInteger(steps)||steps<400||steps>2400||dx!==2||typeof inclusion!=="boolean")throw Error("Invalid FDTD configuration");
 const nx=100,ny=80,n=nx*ny, c=299.792458,dt=.004, S=c*dt/dx;
 const E=new Float64Array(n),Hx=new Float64Array(n),Hy=new Float64Array(n),er=new Float64Array(n),loss=new Float64Array(n),a=new Float64Array(n),b=new Float64Array(n),damp=new Float64Array(n);
 const tx=25+20*nx,rx=55+20*nx,rx2=25+50*nx;
 for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
  const i=y*nx+x; const inside=inclusion&&Math.hypot((x-40)*dx,(y-33)*dx)<=12;
  er[i]=inside?Math.min(20,eps*2):eps;
  // Artificial absorbing sponge, not a PML. H and E use same taper.
  const edge=Math.min(x,y,nx-1-x,ny-1-y);
  damp[i]=Math.exp(-.16*Math.max(0,(12-edge)/12)**3);
  const sigma=inside?.05:0;
  loss[i]=sigma*112.9409067*dt/(2*er[i]);
  a[i]=(1-loss[i])/(1+loss[i]);b[i]=S/(er[i]*(1+loss[i]));
 }
 const trace=[],trace2=[];let maxField=0;
 for(let t=0;t<steps;t++){
  for(let y=0;y<ny-1;y++)for(let x=0;x<nx;x++){const i=y*nx+x;Hx[i]=(Hx[i]-S*(E[i+nx]-E[i]))*damp[i];}
  for(let y=0;y<ny;y++)for(let x=0;x<nx-1;x++){const i=y*nx+x;Hy[i]=(Hy[i]+S*(E[i+1]-E[i]))*damp[i];}
  for(let y=1;y<ny-1;y++)for(let x=1;x<nx-1;x++){const i=y*nx+x;E[i]=(a[i]*E[i]+b[i]*(Hy[i]-Hy[i-1]-Hx[i]+Hx[i-nx]))*damp[i];}
  const q=Math.PI*2.0*(t*dt-.75);E[tx]+=(1-2*q*q)*Math.exp(-q*q);
  trace.push(E[rx]);trace2.push(E[rx2]);maxField=Math.max(maxField,Math.abs(E[tx]),Math.abs(E[rx]),Math.abs(E[rx2]));
 }
 return {dt,dx,nx,ny,steps,eps,inclusion,trace,trace2,maxField,finite:E.every(Number.isFinite)&&Hx.every(Number.isFinite)&&Hy.every(Number.isFinite)};
}

function arrival(r){
 const peak=Math.max(...r.trace.slice(0,600).map(Math.abs));return r.trace.findIndex(v=>Math.abs(v)>=peak*.12)*r.dt;
}

function compareFields(a,b){
 if(a.dt!==b.dt||a.trace.length!==b.trace.length)throw Error("Incompatible sweeps");
 const residual=a.trace.map((v,i)=>b.trace[i]-v);
 const rms=Math.sqrt(residual.reduce((s,v)=>s+v*v,0)/residual.length);
 const referenceRms=Math.sqrt(a.trace.reduce((s,v)=>s+v*v,0)/a.trace.length);
 return {residual,rms,relativeRms:referenceRms?rms/referenceRms:null};
}
export { fdtd, arrival, compareFields };
