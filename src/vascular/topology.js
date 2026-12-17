// Synthetic geometry mask analysis, not a medical measurement.
function topology(cells){
 const W=33,H=25,N=W*H,step=3;
 if(cells.length!==N||cells.some((c,i)=>c.x!==-48+3*(i%W)||c.z!==6+3*Math.floor(i/W)))throw Error("Invalid geometry grid");
 const mask=Uint8Array.from(cells,c=>Number(c.mask)),sk=mask.slice();
 const idx=(x,y)=>x>=0&&x<W&&y>=0&&y<H?y*W+x:-1;
 const ring=(i,a)=>{const x=i%W,y=Math.floor(i/W);return [[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]].map(([dx,dy])=>a[idx(x+dx,y+dy)]||0);};
 let changed=true;
 while(changed){changed=false;for(let pass=0;pass<2;pass++){const del=[];for(let i=0;i<N;i++){if(!sk[i])continue;const p=ring(i,sk),sum=p.reduce((a,b)=>a+b,0),tr=p.reduce((a,b,j)=>a+Number(b===0&&p[(j+1)%8]===1),0);if(sum<2||sum>6||tr!==1)continue;if(pass===0?(p[0]*p[2]*p[4]||p[2]*p[4]*p[6]):(p[0]*p[2]*p[6]||p[0]*p[4]*p[6]))continue;del.push(i);}for(const i of del)sk[i]=0;changed=changed||del.length>0;}}
 const neighbors=(i,a)=>{const x=i%W,y=Math.floor(i/W),out=[];for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const j=idx(x+dx,y+dy);if(!a[j])continue;if(dx&&dy&&(a[idx(x+dx,y)]||a[idx(x,y+dy)]))continue;out.push(j);}return out;};
 const components=(a)=>{const seen=new Set(),out=[];for(let i=0;i<N;i++){if(!a[i]||seen.has(i))continue;const q=[i];seen.add(i);for(let k=0;k<q.length;k++)for(const j of neighbors(q[k],a))if(!seen.has(j)){seen.add(j);q.push(j);}out.push(q);}return out.sort((a,b)=>b.length-a.length);};
 const distance=(i,j)=>step*Math.hypot(i%W-j%W,Math.floor(i/W)-Math.floor(j/W));
 // Remove short terminal spurs only when they end at an actual junction.
 let pruned=0;for(let pass=0;pass<8;pass++){let removed=false;for(let i=0;i<N;i++){if(!sk[i]||neighbors(i,sk).length!==1)continue;let prev=-1,cur=i,len=0,path=[];while(true){const ns=neighbors(cur,sk),next=ns.filter(j=>j!==prev);if(cur!==i&&ns.length!==2){if(ns.length>=3&&len<=6){for(const k of path)sk[k]=0;pruned+=path.length;removed=true;}break;}if(next.length!==1)break;path.push(cur);len+=distance(cur,next[0]);prev=cur;cur=next[0];if(len>6)break;}}if(!removed)break;}
 const mc=components(mask),sc=components(sk),points=[],ends=[],junctionMask=new Uint8Array(N);
 let length=0,edgeCount=0;for(let i=0;i<N;i++){if(!sk[i])continue;const ns=neighbors(i,sk),p={x:cells[i].x,z:cells[i].z};points.push(p);if(ns.length===1)ends.push(p);if(ns.length>=3)junctionMask[i]=1;for(const j of ns)if(j>i){length+=distance(i,j);edgeCount++;}}
 const junctions=components(junctionMask).map(c=>({x:c.reduce((s,i)=>s+cells[i].x,0)/c.length,z:c.reduce((s,i)=>s+cells[i].z,0)/c.length}));
 const area=mc.reduce((s,c)=>s+c.length*9,0);
 let width=null,extent=null,axisRatio=null;
 // Equivalent capsule width from segmented area and PCA major-axis extent.
 // Only for a single elongated unbranched mask; includes pixel support.
 if(mc.length===1&&sc.length===1&&ends.length===2&&junctions.length===0&&mc[0].length>=5){
 const ps=mc[0].map(i=>cells[i]),mx=ps.reduce((s,p)=>s+p.x,0)/ps.length,mz=ps.reduce((s,p)=>s+p.z,0)/ps.length;
 let xx=0,zz=0,xz=0;for(const p of ps){xx+=(p.x-mx)**2;zz+=(p.z-mz)**2;xz+=(p.x-mx)*(p.z-mz);}
 const angle=.5*Math.atan2(2*xz,xx-zz),ux=Math.cos(angle),uz=Math.sin(angle),proj=ps.map(p=>p.x*ux+p.z*uz);
 extent=Math.max(...proj)-Math.min(...proj)+step*(Math.abs(ux)+Math.abs(uz));
 const delta=Math.hypot(xx-zz,2*xz);axisRatio=Math.sqrt((xx+zz+delta)/Math.max(1e-12,xx+zz-delta));
 const q=1-Math.PI/4,disc=extent*extent-4*q*area;
 if(axisRatio>=2&&disc>=0){const d=2*area/(extent+Math.sqrt(disc));if(d<=extent)width=d;}
 }
 const cycleRank=edgeCount-points.length+sc.length;
 return {points,ends,junctions,cycleRank,maskComponents:mc.length,skeletonComponents:sc.length,largestMaskFraction:area?mc[0].length*9/area:0,length,area,width,extent,axisRatio,pruned};
}
export { topology };
