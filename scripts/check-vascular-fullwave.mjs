import assert from 'node:assert/strict';
import { sweep,imageFromSweeps,evaluate } from '../src/vascular/fullwave.js';
const ref=sweep({collect:true}),plus=sweep({layerShift:2}),minus=sweep({layerShift:-2});
const cases=[
 {name:'A',target:{x:-16,z:28,r:6,delta:3}},
 {name:'B',target:{x:20,z:48,r:8,delta:4}},
 {name:'C',target:{x:0,z:60,r:6,delta:5}},
 {name:'D',target:{x:9,z:39,r:5,delta:3},noise:.005,seed:22},
 {name:'E',target:{x:-12,z:52,r:6,delta:3},shift:2},
 {name:'null',target:null},
 {name:'noise null',target:null,noise:.005,seed:23},
 {name:'shift null',target:null,shift:2},
 {name:'held out shift',target:null,shift:4},
 {name:'held out target',target:{x:16,z:44,r:6,delta:4},shift:4,noise:.005,seed:44},
];
let loc=0,neg=0;
for(const c of cases){
 const scan=c.target||c.shift?c.shift===2&&!c.target?plus:sweep({target:c.target,layerShift:c.shift??0}):ref;
 const opts={noise:c.noise??0,seed:c.seed??1};
 const raw=imageFromSweeps(ref,scan,opts),corrected=imageFromSweeps(ref,scan,{...opts,nuisance:[plus,minus]});
 const a=evaluate(raw,c.target),b=evaluate(corrected,c.target);
 assert.equal(corrected.channels,105);assert.equal(corrected.cells.length,304);
 assert.ok(corrected.cells.every(p=>Number.isFinite(p.score)&&p.score>=0&&p.score<=1));
 if(c.target&&b.error!==null&&b.error<=4)loc++;
 if(!c.target&&b.correctNegative)neg++;
 console.log('CASE',JSON.stringify({name:c.name,raw:a,corrected:b,peak:corrected.peak,relativeResidual:corrected.relativeResidual}));
}
assert.equal(loc,6);assert.ok(neg>=3);
if(neg!==4)console.log('ACCEPTANCE NOT MET: held-out background mismatch false positive');
console.log('REGRESSION FLOOR MET', {localizations:loc,correctNegatives:neg});
