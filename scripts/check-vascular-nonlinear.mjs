import assert from 'node:assert/strict';
import { narrowSweep } from '../src/vascular/tissue-wave.js';
import { nonlinearFit,calibrateBackground,assessContrast } from '../src/vascular/nonlinear.js';
const opts={layout:'bounded',view:'perimeter',freqs:[1,1.4],cycles:6};
const cases=[
 {name:'shallow',target:{x:-12,z:28,rx:6,rz:6,material:'blood'}},
 {name:'deep',target:{x:12,z:64,rx:5,rz:5,material:'blood'}},
 {name:'extended',target:{x:0,z:48,rx:12,rz:18,material:'heart'}}
];
for(const c of cases){
 const scan=narrowSweep({...opts,shapes:[c.target]});
 const fit=nonlinearFit(narrowSweep,scan,{iterations:3});
 const m=assessContrast(fit,c.target);
 assert.ok(fit.history.length>=2);
 assert.ok(fit.history.every((h,i,a)=>i===0||h.train<a[i-1].train));
 assert.ok(fit.history.at(-1).holdout<1);
 assert.ok(fit.state.every(p=>Number.isFinite(p.de)&&Math.abs(p.de)<=20&&Number.isFinite(p.ds)&&Math.abs(p.ds)<=.8));
 console.log('CASE',JSON.stringify({name:c.name,history:fit.history,reason:fit.reason,...m}));
 if(c.name==='shallow')assert.ok(m.centerError<=4&&m.dice>.6);
}
const shift=narrowSweep({...opts,fatMm:12});
const raw=nonlinearFit(narrowSweep,shift,{iterations:1});
assert.equal(raw.reason,'reference-mismatch');
const bg=calibrateBackground(narrowSweep,shift);
assert.equal(bg.selected.fatMm,12);
const corrected=nonlinearFit(narrowSweep,shift,{iterations:1,referenceFatMm:bg.selected.fatMm});
assert.equal(corrected.reason,'weak-residual');
const clean=nonlinearFit(narrowSweep,narrowSweep(opts),{iterations:1});
assert.equal(clean.accepted,false);
console.log('REGRESSION FLOOR MET; geometric acceptance NOT established');
