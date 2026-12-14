// Sparse linearized inversion of projected FDTD reference-field data. Synthetic research only.
function invert(system, subset="all"){
 const {grid,kernels,y,channels}=system;
 const ix=channels.flatMap((c,j)=>subset==="all"||(subset==="odd"?c.k%2===1:c.k%2===0)?[2*j,2*j+1]:[]);
 const n=grid.length,m=ix.length,Y=Float64Array.from(ix,j=>y[j]),A=kernels.map(k=>Float64Array.from(ix,j=>k[j]));
 const norm=A.map(a=>Math.hypot(...a));for(let i=0;i<n;i++)for(let j=0;j<m;j++)A[i][j]/=Math.max(norm[i],1e-20);
 const energy=Y.reduce((s,v)=>s+v*v,0);
 const fw=x=>{const out=new Float64Array(m);for(let i=0;i<n;i++)if(x[i]!==0)for(let j=0;j<m;j++)out[j]+=A[i][j]*x[i];return out;};
 const adj=r=>Float64Array.from(A,a=>a.reduce((s,v,j)=>s+v*r[j],0));
 let v=Float64Array.from({length:n},(_,i)=>Math.sin(i*1.173)+.5),L=1;
 for(let k=0;k<15;k++){v=adj(fw(v));L=Math.hypot(...v);if(!L)break;for(let i=0;i<n;i++)v[i]/=L;}
 L=Math.max(1,L*1.15);
 const corr=adj(Y),lambda=.10*Math.max(0,...corr);
 let x=new Float64Array(n),z=new Float64Array(n),t=1;
 for(let k=0;k<120;k++){const r=fw(z);for(let j=0;j<m;j++)r[j]-=Y[j];const g=adj(r),next=new Float64Array(n),nt=(1+Math.sqrt(1+4*t*t))/2;for(let i=0;i<n;i++){next[i]=Math.max(0,z[i]-(g[i]+lambda)/L);z[i]=next[i]+(t-1)/nt*(next[i]-x[i]);}x=next;t=nt;}
 const fitted=fw(x);const fit=energy>1e-20?Math.max(0,1-fitted.reduce((s,a,j)=>s+(a-Y[j])**2,0)/energy):0;
 const vals=Array.from(x),peak=Math.max(...vals),cells=grid.map((p,i)=>({x:p.x,z:p.z,value:peak>1e-12?vals[i]/peak:0,amp:vals[i]}));
 const peaks=[];for(const p of [...cells].sort((a,b)=>b.value-a.value)){if(p.value<.18||peaks.length>=4)break;if(peaks.every(q=>Math.hypot(q.x-p.x,q.z-p.z)>=12)&&cells.every(q=>Math.hypot(q.x-p.x,q.z-p.z)>6||q.value<=p.value))peaks.push(p);}
 return {cells,peaks,fit,energy};
}

function assessMulti(system){
 const all=invert(system),even=invert(system,"even"),odd=invert(system,"odd");
 const relative=Math.sqrt(system.energy/Math.max(system.refEnergy,1e-20));
 const peaks=all.peaks.map(p=>({...p,stable:even.peaks.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<=8)&&odd.peaks.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<=8)}));
 const gate=relative>=.006&&all.fit>=.35;
 const accepted=gate?peaks.filter(p=>p.stable):[];
 const cells=all.cells.map((p,i)=>({...p,agreement:Math.min(p.value,Math.max(...even.cells.filter(q=>Math.hypot(q.x-p.x,q.z-p.z)<=8).map(q=>q.value)),Math.max(...odd.cells.filter(q=>Math.hypot(q.x-p.x,q.z-p.z)<=8).map(q=>q.value)))}));
 return {relative,fit:all.fit,evenFit:even.fit,oddFit:odd.fit,cells,peaks,accepted,reason:relative<.006?"weak-residual":all.fit<.35?"poor-fit":accepted.length===0?"unstable":"candidates"};
}

function matchTargets(result,targets,tolerance=8){
 const candidates=result.accepted;
 // Exhaustive assignment on <=4 candidates, optimize count then sum of error.
 let best={pairs:[],total:Infinity};
 function visit(i,used,pairs,total){
  if(i===targets.length){if(pairs.length>best.pairs.length||(pairs.length===best.pairs.length&&total<best.total))best={pairs:[...pairs],total};return;}
  visit(i+1,used,pairs,total);
  for(let j=0;j<candidates.length;j++){
   if(used.has(j))continue;const error=Math.hypot(targets[i].x-candidates[j].x,targets[i].z-candidates[j].z);
   if(error>tolerance)continue;
   used.add(j);pairs.push({target:i,candidate:j,error});visit(i+1,used,pairs,total+error);pairs.pop();used.delete(j);
  }
 }
 visit(0,new Set(),[],0);
 return {matched:best.pairs.length,missed:targets.length-best.pairs.length,extra:candidates.length-best.pairs.length,pairs:best.pairs,meanError:best.pairs.length?best.total/best.pairs.length:null};
}
export { assessMulti, matchTargets };
