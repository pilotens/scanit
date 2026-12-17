// Explicit single-sphere prior; not unrestricted volume or anatomical imaging.
import {buildPortSystem} from './polarized-volume.js';
function fitCompact(ref,scan,{mode="polarized",radii=[4,6,8,10,12]}={}){
 if(!Array.isArray(scan.sources)||scan.sources.length!==scan.ports.length||scan.sources.some((q,i)=>q!==i)||!scan.finite||ref.array!==scan.array||ref.steps!==scan.steps||ref.freqs.join()!==scan.freqs.join()||JSON.stringify(ref.ports)!==JSON.stringify(scan.ports)||ref.spacing!==4||!Array.isArray(radii)||radii.length<1||radii.length>8||radii.some(r=>!Number.isFinite(r)||r<4||r>12))throw Error("Invalid compact configuration");
 const {channels,train,held,cols,baseline,grid,diagnostics}=buildPortSystem(ref,mode),n=grid.length;
 const y=channels.flatMap(({k,a,b})=>[scan.data[k][a][2*b],scan.data[k][a][2*b+1]]).map((v,i)=>v-baseline[i]);
 const relative=Math.hypot(...y)/Math.max(1e-30,Math.hypot(...baseline)),e0=train.reduce((s,j)=>s+y[j]*y[j],0),h0=held.reduce((s,j)=>s+y[j]*y[j],0);
 if(relative<=.001)return {accepted:false,reason:"weak-residual",relative,candidate:null,trainFit:0,holdoutFit:0,diagnostics};
 const masks=[];
 for(const p of grid)for(const r of radii){
 if(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))+r>20)continue;
 const indices=grid.flatMap((q,i)=>Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z)<=r?[i]:[]);
 if(!indices.length)continue;
 const a=new Float64Array(y.length),b=new Float64Array(y.length);
 for(const i of indices)for(let j=0;j<y.length;j++){a[j]+=cols[i][j];b[j]+=cols[n+i][j];}
 let aa=0,bb=0,ab=0,ay=0,by=0;for(const j of train){aa+=a[j]**2;bb+=b[j]**2;ab+=a[j]*b[j];ay+=a[j]*y[j];by+=b[j]*y[j];}
 const reg=.001*Math.max(aa,bb,1e-30);aa+=reg;bb+=reg;
 // Exact box-constrained two-parameter quadratic minimization (interior and four boundaries).
 const det=aa*bb-ab*ab,clip=v=>Math.max(-2,Math.min(2,v)),candidates=[];
 if(det>0){const u=(ay*bb-by*ab)/det,v=(by*aa-ay*ab)/det;if(Math.abs(u)<=2&&Math.abs(v)<=2)candidates.push([u,v]);}
 for(const u of [-2,2])candidates.push([u,clip((by-ab*u)/bb)]);
 for(const v of [-2,2])candidates.push([clip((ay-ab*v)/aa),v]);
 for(const [u,v] of candidates){let err=0;for(const j of train)err+=(y[j]-a[j]*u-b[j]*v)**2;
 const objective=err+reg*(u*u+v*v);
 masks.push({x:p.x,y:p.y,z:p.z,r,de:10*u,ds:.4*v,objective,err,a,b,u,v});
 }
 }
 if(!masks.length)throw Error("Empty compact search");
 masks.sort((a,b)=>a.objective-b.objective);
 const best=masks[0],alternative=masks.find(p=>Math.hypot(p.x-best.x,p.y-best.y,p.z-best.z)>=8||Math.abs(p.r-best.r)>=4);
 let he=0;for(const j of held)he+=(y[j]-best.a[j]*best.u-best.b[j]*best.v)**2;
 const trainFit=1-best.err/Math.max(1e-30,e0),holdoutFit=1-he/Math.max(1e-30,h0);
 const ambiguity=alternative?alternative.objective/Math.max(best.objective,1e-30):null;
 const reason=trainFit<.4?"insufficient-fit":holdoutFit<.05?"holdout-not-improved":ambiguity!==null&&ambiguity<1.05?"ambiguous":"experimental-fit";
 const {x,y:py,z,r,de,ds}=best;
 return {accepted:reason==="experimental-fit",reason,relative,candidate:{x,y:py,z,r,de,ds},trainFit,holdoutFit,ambiguity,diagnostics};
}

function compactDice(candidate,target){
 if(!candidate||!target)return null;
 let tp=0,fp=0,fn=0;for(let z=-20;z<=20;z+=4)for(let y=-20;y<=20;y+=4)for(let x=-20;x<=20;x+=4){
 const a=Math.hypot(x-candidate.x,y-candidate.y,z-candidate.z)<=candidate.r,b=Math.hypot(x-target.x,y-target.y,z-target.z)<=target.r;if(a&&b)tp++;else if(a)fp++;else if(b)fn++;
 }return 2*tp/(2*tp+fp+fn);
}
export {fitCompact,compactDice};
