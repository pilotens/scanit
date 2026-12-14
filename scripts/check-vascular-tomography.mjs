import assert from 'node:assert/strict';
import {sweep,prepareImaging,imageFromSweeps} from '../src/vascular/fullwave.js';
import {assessMulti,matchTargets} from '../src/vascular/tomography.js';
const ref=sweep({collect:true}),alts=[sweep({layerShift:2}),sweep({layerShift:-2})];
const cases=[
 {name:'two',targets:[{x:-16,z:28,r:6,delta:3},{x:20,z:48,r:8,delta:4}]},
 {name:'same depth',targets:[{x:-20,z:44,r:6,delta:4},{x:20,z:44,r:6,delta:4}]},
 {name:'three',targets:[{x:-24,z:32,r:5,delta:4},{x:20,z:36,r:6,delta:4},{x:0,z:60,r:5,delta:4}]},
 {name:'close',targets:[{x:-4,z:40,r:4,delta:4},{x:8,z:40,r:4,delta:4}]},
 {name:'shift null',targets:[],shift:4},
 {name:'noise null',targets:[],noise:.005},
 {name:'shift two',targets:[{x:-16,z:28,r:6,delta:3},{x:20,z:48,r:8,delta:4}],shift:4,noise:.005},
 {name:'weak',targets:[{x:0,z:60,r:3,delta:1}]},
 {name:'held-out unequal',targets:[{x:-24,z:40,r:7,delta:5},{x:12,z:56,r:4,delta:3}],noise:.006,seed:79},
 {name:'held-out close',targets:[{x:-4,z:48,r:3,delta:4},{x:4,z:48,r:3,delta:4}],noise:.002,seed:90},
 {name:'held-out strong noise null',targets:[],noise:.015,seed:81},
 {name:'clean null',targets:[]},
];
let matched=0,missed=0,extra=0,nulls=0,total=0;
for(const c of cases){
 const scan=c.targets.length||c.shift?sweep({targets:c.targets,layerShift:c.shift??0}):ref;
 const system=prepareImaging(ref,scan,{noise:c.noise??0,seed:c.seed??42,nuisance:alts});
 const r=assessMulti(system),m=matchTargets(r,c.targets,4);
 assert.equal(r.cells.length,304);
 assert.ok(r.cells.every(p=>Number.isFinite(p.value)&&p.value>=0&&p.value<=1&&Number.isFinite(p.agreement)&&p.agreement>=0&&p.agreement<=1));
 if(!c.targets.length){nulls++;assert.equal(r.accepted.length,0);}
 matched+=m.matched;missed+=m.missed;extra+=m.extra;total+=c.targets.length;
 console.log('CASE',JSON.stringify({name:c.name,reason:r.reason,...m,fit:r.fit,relative:r.relative}));
}
assert.equal(total,16);assert.equal(nulls,4);assert.ok(matched>=13);assert.equal(extra,0);
console.log('REGRESSION FLOOR MET', {matched,missed,extra,total,nulls});
if(missed>0)console.log('ACCEPTANCE NOT MET: missed targets remain');
assert.throws(()=>sweep({target:{x:0,z:30,r:4,delta:3},targets:[]}));
assert.throws(()=>sweep({targets:[null]}));
assert.equal(imageFromSweeps(ref,ref).detected,false);
