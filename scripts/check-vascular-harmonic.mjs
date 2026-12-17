import assert from 'node:assert/strict';
import { frequencySweep,sweepDifference } from '../src/vascular/frequency-domain.js';
import { narrowSweep } from '../src/vascular/tissue-wave.js';
import { dispersiveSweep } from '../src/vascular/dispersive-sweep.js';
import { nonlinearFit,assessContrast } from '../src/vascular/nonlinear.js';
const opts={layout:'bounded',view:'front',freqs:[1,1.4],cycles:6};
const r=frequencySweep(opts),p=frequencySweep({...opts,dispersive:true});
const frozen=sweepDifference(narrowSweep(opts),r),dispersive=sweepDifference(dispersiveSweep(opts),p);
assert.ok(r.maxResidual<1e-7&&p.maxResidual<1e-7);
assert.ok(frozen<.02&&dispersive<.01);
console.log('HARMONIC CHECK',JSON.stringify({frozen,dispersive,residuals:[r.maxResidual,p.maxResidual]}));
let geometryPass=true;
for(const target of [{x:-12,z:28,rx:6,rz:6,material:'blood'},{x:-7,z:35,rx:5,rz:7,material:'blood'}]){
 const scan=frequencySweep({...opts,dispersive:true,shapes:[target]});
 const fit=nonlinearFit(dispersiveSweep,scan,{iterations:2});
 const m=assessContrast(fit,target);
 const pass=fit.accepted&&m.centerError<=4&&m.dice>=.8;
 geometryPass=geometryPass&&pass;
 assert.ok(scan.maxResidual<1e-7&&Number.isFinite(m.centerError)&&Number.isFinite(m.dice));
 console.log('GEOMETRY ACCEPTANCE',JSON.stringify({target,accepted:fit.accepted,error:m.centerError,dice:m.dice,pass,holdout:fit.history.at(-1).holdout}));
}
console.log('Numerical regression passed; geometry acceptance '+(geometryPass?'passed':'FAILED')+'. No physical acceptance.');
if(process.argv.includes('--acceptance')&&!geometryPass)process.exitCode=1;

let enhancedPass=true;
const enhanced={...opts,view:'perimeter',freqs:[.6,1,1.4]};
for(const target of [{x:-12,z:28,rx:6,rz:6,material:'blood'},{x:-7,z:35,rx:5,rz:7,material:'blood'}]){
 const scan=frequencySweep({...enhanced,dispersive:true,shapes:[target]});
 const fit=nonlinearFit(dispersiveSweep,scan,{iterations:3}),m=assessContrast(fit,target);
 const pass=fit.accepted&&m.centerError<=4&&m.dice>=.8;
 enhancedPass=enhancedPass&&pass;
 assert.ok(scan.maxResidual<1e-7&&Number.isFinite(m.centerError)&&Number.isFinite(m.dice));
 console.log('ENHANCED GEOMETRY',JSON.stringify({target,accepted:fit.accepted,error:m.centerError,dice:m.dice,pass,holdout:fit.history.at(-1).holdout}));
}
console.log('Enhanced configuration geometry acceptance '+(enhancedPass?'passed':'FAILED'));
if(process.argv.includes('--acceptance')&&!enhancedPass)process.exitCode=1;
