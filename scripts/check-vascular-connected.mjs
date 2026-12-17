import assert from 'node:assert/strict';
import { tissueVolume } from '../src/vascular/tissue-volume.js';
import { tangentVolume } from '../src/vascular/tangent-volume.js';
import { buildPortSystem,fitPortSystem } from '../src/vascular/polarized-volume.js';
import { fitConnected,connectedFixture,connectedMetrics,maskTopology } from '../src/vascular/connected-volume.js';
const opts={steps:800,array:'polarized',spacing:4};
for(const [direction,sources] of [
 [[{x:0,y:0,z:0,de:.1,ds:.001}],[0,6]],
 [[{x:8,y:0,z:0,de:.02,ds:0},{x:0,y:4,z:0,de:0,ds:.0004}],[1,7]]
]){
 const r=tangentVolume({...opts,direction,sources});
 const plus=tissueVolume({...opts,sources,contrast:direction}),minus=tissueVolume({...opts,sources,contrast:direction.map(p=>({...p,de:-p.de,ds:-p.ds}))});
 assert.ok(r.finite&&plus.finite&&minus.finite);
 assert.deepEqual(r.sources,sources);
 assert.throws(()=>buildPortSystem(plus));
 let e=0,b=0,even=0;
 for(let k=0;k<3;k++)for(let i=0;i<sources.length;i++)for(let j=0;j<8;j++){
  if(j===sources[i])continue;
  for(let q=0;q<2;q++){
   const up=plus.data[k][i][2*j+q],dn=minus.data[k][i][2*j+q],v=(up-dn)/2,z=r.derivative[k][i][2*j+q];
   e+=(v-z)**2;b+=v*v;even+=((up+dn)/2-r.data[k][i][2*j+q])**2;
  }
 }
 const relativeError=Math.sqrt(e/b);assert.ok(b>0&&relativeError<1e-4);
 console.log('TANGENT',JSON.stringify({sources,relativeError,evenResidual:Math.sqrt(even/b)}));
}
const ref=tissueVolume({...opts,collect:true});
assert.throws(()=>fitPortSystem(ref,{...ref,sources:[1,0,2,3,4,5,6,7]}));
let allPass=true;
for(const kind of ['elongated','branch','double','null']){
 const truth=connectedFixture(ref.grid,kind),scan=truth.length?tissueVolume({...opts,contrast:truth}):ref;
 const r=fitConnected(ref,scan),m=connectedMetrics(r,truth),t=maskTopology(truth),p=maskTopology(r.cells);
 if(kind==='null'){assert.equal(r.accepted,false);assert.equal(p.components,0);continue;}
 assert.ok(r.accepted&&Number.isFinite(m.dice)&&Number.isFinite(m.centroidError));
 assert.equal(p.components,1);
 if(kind==='branch')assert.ok(m.dice>=.8&&m.centroidError<=4);
 if(kind==='double')assert.equal(t.components,2);
 if(kind==='double'||kind==='branch'){
 const two=fitConnected(ref,scan,{maxComponents:2}),mt=connectedMetrics(two,truth),pt=maskTopology(two.cells);
 assert.ok(two.accepted&&Number.isFinite(mt.dice));
 assert.equal(pt.components,t.components);
 const twoPass=two.accepted&&mt.centroidError<=4&&mt.dice>=.8&&pt.components===t.components;
 allPass=allPass&&twoPass;
 console.log('TWO COMPONENT OPTION',JSON.stringify({kind,...mt,truthTopology:t,predictedTopology:pt,held:two.holdoutFit,pass:twoPass}));
 }
 const pass=r.accepted&&m.centroidError<=4&&m.dice>=.8&&t.components===p.components;
 allPass=allPass&&pass;
 console.log('CONNECTED',JSON.stringify({kind,...m,truthTopology:t,predictedTopology:p,held:r.holdoutFit,pass}));
}
console.log('Research regression passed; connected model geometry acceptance '+(allPass?'PASSED':'FAILED'));
if(process.argv.includes('--acceptance')&&!allPass)process.exitCode=1;
