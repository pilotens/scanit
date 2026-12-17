import assert from 'node:assert/strict';
import { tissueVolume } from '../src/vascular/tissue-volume.js';
import { fitTissueVolume,assessTissueVolume,commonLatticeDice } from '../src/vascular/tissue-volume-inverse.js';
const target={x:0,y:0,z:0,r:8,material:'blood'};
const scan=tissueVolume({target,steps:800});
let allPass=true;
for(const spacing of [8,4]){
 const r=fitTissueVolume(scan,{spacing,iterations:1}),m=assessTissueVolume(r,target),common=commonLatticeDice(r,target);
 assert.ok(scan.finite);assert.equal(r.channels,45);assert.equal(r.cells.length,spacing===8?125:729);
 assert.ok(r.cells.every(p=>Number.isFinite(p.de)&&Math.abs(p.de)<=20&&Number.isFinite(p.ds)&&Math.abs(p.ds)<=.8));
 assert.ok(m.error<=4&&Number.isFinite(common));
 assert.ok(r.history.at(-1).holdout<1);
 const pass=r.accepted&&m.error<=4&&common>=.8;
 allPass=allPass&&pass;
 console.log('GRID COMPARISON',JSON.stringify({spacing,reason:r.reason,...m,common,history:r.history,pass}));
}
const off={x:-3,y:5,z:-5,r:7,material:'blood'};
const a=fitTissueVolume(tissueVolume({target:off,steps:800}),{spacing:4,iterations:1,noise:.001,seed:27});
const m=assessTissueVolume(a,off),common=commonLatticeDice(a,off);
const pass=a.accepted&&m.error<=4&&common>=.8;
allPass=allPass&&pass;
assert.ok(Number.isFinite(m.error)&&Number.isFinite(common));
console.log('OFF GRID WITH NOISE',JSON.stringify({reason:a.reason,...m,common,pass,history:a.history}));
const n=fitTissueVolume(tissueVolume({steps:800}),{spacing:4,iterations:1,noise:.001,seed:27});
assert.equal(n.accepted,false);
console.log('NOISE NULL',JSON.stringify({reason:n.reason,relative:n.relative}));
assert.throws(()=>tissueVolume({spacing:2}));
console.log('Heterogeneous volume geometry acceptance '+(allPass?'PASSED':'FAILED')+'; numerical regression is not physical validation.');
if(process.argv.includes('--acceptance')&&!allPass)process.exitCode=1;
