import assert from 'node:assert/strict';
import { narrowSweep,narrowImage } from '../src/vascular/tissue-wave.js';
import { physicalImage,ambiguityMap } from '../src/vascular/physical-inverse.js';
const opts={layout:'bounded',freqs:[1,1.4],cycles:6};
const cases=[
 {name:'shallow',shapes:[{x:-12,z:28,rx:6,rz:6,material:'blood'}],material:'blood'},
 {name:'deep',shapes:[{x:12,z:64,rx:5,rz:5,material:'blood'}],material:'blood'},
 {name:'heart ellipse',shapes:[{x:0,z:48,rx:12,rz:18,material:'heart'}],material:'heart'},
 {name:'shift null',shapes:[],fatMm:12,material:'blood'},
 {name:'clean null',shapes:[],material:'blood'},
];
let correct=0,acceptedErrors=0;
for(const view of ['front','perimeter']){
 const ref=narrowSweep({...opts,view,collect:true});
 const ambiguity=ambiguityMap(ref);
 assert.equal(ambiguity.cells.length,304);
 assert.ok(ambiguity.cells.every(c=>Number.isFinite(c.ambiguity)&&c.ambiguity>=0&&c.ambiguity<=1));
 console.log('AMBIGUITY',JSON.stringify({view,median:ambiguity.median,defined:ambiguity.defined}));
 for(const c of cases){
  const scan=c.shapes.length||c.fatMm?narrowSweep({...opts,view,shapes:c.shapes,fatMm:c.fatMm??10}):ref;
  const old=narrowImage(ref,scan),r=physicalImage(ref,scan,{material:c.material});
  assert.equal(r.channels,view==='front'?20:42);
  assert.ok(ref.finite&&scan.finite);
  assert.ok(r.cells.every(p=>Number.isFinite(p.score)&&p.score>=0&&p.score<=1));
  const error=c.shapes.length?Math.hypot(r.peak.x-c.shapes[0].x,r.peak.z-c.shapes[0].z):null;
  if(!c.shapes.length)assert.equal(r.accepted,false);
  if(c.name==='shallow'){assert.ok(r.accepted&&error<=4);correct++;}
  else if(c.shapes.length&&r.accepted&&error>4)acceptedErrors++;
  console.log('CASE',JSON.stringify({view,name:c.name,error,oldError:c.shapes.length?Math.hypot(old.peak.x-c.shapes[0].x,old.peak.z-c.shapes[0].z):null,accepted:r.accepted,reason:r.reason,relative:r.relative}));
 }
}
assert.equal(correct,2);
console.log('REGRESSION FLOOR MET; acceptance not established', {correct,acceptedErrors});
// Discrete complex Jacobian vs numerical finite perturbation at a single cell.
const p={x:0,z:32,de:.1,ds:.001},o={layout:'bounded',freqs:[1],cycles:6,view:'perimeter'};
const ref=narrowSweep({...o,collect:true}),scan=narrowSweep({...o,probe:p});
const i=ref.grid.findIndex(q=>q.x===p.x&&q.z===p.z);
const theta=2*Math.PI*ref.freqs[0]*ref.dt,ds=p.ds*112.9409067*ref.dt/2;
const ur=-(p.de*(1-Math.cos(theta))+ds*(1+Math.cos(theta))),ui=-(p.de-ds)*Math.sin(theta);
let e=0,b=0,k=0,dot=0;
for(let j=0;j<ref.ax.length;j++)for(let l=j+1;l<ref.ax.length;l++){
 const A=ref.fields[0][j],B=ref.fields[0][l],pr=A[2*i]*B[2*i]-A[2*i+1]*B[2*i+1],pi=A[2*i]*B[2*i+1]+A[2*i+1]*B[2*i];
 const gr=pr*ur-pi*ui,gi=pr*ui+pi*ur;
 const re=scan.data[0][j][2*l]-ref.data[0][j][2*l],im=scan.data[0][j][2*l+1]-ref.data[0][j][2*l+1];
 e+=(re-gr)**2+(im-gi)**2;b+=re**2+im**2;k+=gr**2+gi**2;dot+=re*gr+im*gi;
}
const relativeError=Math.sqrt(e/b),coherence=dot/Math.sqrt(b*k);
assert.ok(relativeError<.1&&coherence>.98);
console.log('JACOBIAN SMOKE',JSON.stringify({relativeError,coherence,gain:Math.sqrt(k/b)}));
