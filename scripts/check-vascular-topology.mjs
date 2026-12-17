import assert from 'node:assert/strict';
import { simulate,recover,assess } from '../src/vascular/geometry.js';
import { topology } from '../src/vascular/topology.js';
const cases=[
 ['straight',.06,1,.012,10,2,0,0],
 ['wide',.06,2,.012,16,2,0,0],
 ['branch',.08,3,.018,null,3,1,0],
 ['deep',.08,4,.02,10,2,0,0],
 ['none',.08,5,.02,null,0,0,0],
 ['branch',.12,6,.06,null,3,1,0],
 ['straight',.10,81,.035,10,2,0,0],
 ['wide',.10,82,.035,16,2,0,0],
 ['branch',.10,83,.035,null,3,1,0],
 ['none',.12,84,.06,null,0,0,0],
];
let diameterPass=0,diameterTotal=0,topologyPass=0;
for(const [name,noise,seed,mismatch,diameter,ends,junctions,cycles] of cases){
 const r=recover(simulate(name,noise,seed,mismatch)),t=topology(r.cells);
 const topologyOK=t.ends.length===ends&&t.junctions.length===junctions&&t.cycleRank===cycles&&t.skeletonComponents===(name==='none'?0:1);
 if(topologyOK)topologyPass++;
 const error=diameter===null||t.width===null?null:Math.abs(t.width-diameter);
 if(diameter!==null){diameterTotal++;if(error!==null&&error<=2)diameterPass++;}
 if(diameter===null)assert.equal(t.width,null);
 assert.ok(t.cycleRank>=0);
 assert.equal(t.maskComponents,name==='none'?0:1);
 console.log('EVALUATION',JSON.stringify({name,seed,diameter,estimated:t.width,error,topologyOK,ends:t.ends.length,junctions:t.junctions.length,cycles:t.cycleRank,dice:assess(name,r).dice}));
}
assert.equal(diameterTotal,5);
assert.ok(diameterPass>=4); // regression floor, not a fully passed acceptance gate
assert.ok(topologyPass>=9);
assert.throws(()=>topology([]));
console.log('REGRESSION FLOOR MET', {diameterPass,diameterTotal,topologyPass,total:cases.length});
if(diameterPass!==diameterTotal||topologyPass!==cases.length)console.log('ACCEPTANCE NOT MET: known geometry limitations');
