import assert from 'node:assert/strict';
import { simulate, recover, assess, thickness } from '../src/vascular/geometry.js';
const cases=[
 {name:'straight',noise:.06,seed:1,mismatch:.012,minDice:.90},
 {name:'wide',noise:.06,seed:2,mismatch:.012,minDice:.90},
 {name:'branch',noise:.08,seed:3,mismatch:.018,minDice:.70},
 {name:'deep',noise:.08,seed:4,mismatch:.02,minDice:.80},
 {name:'none',noise:.08,seed:5,mismatch:.02,minDice:null},
 {name:'branch',noise:.12,seed:6,mismatch:.06,minDice:.70},
];
for(const c of cases){
 const obs=simulate(c.name,c.noise,c.seed,c.mismatch);
 assert.equal(obs.length,578);
 const r=recover(obs);
 const a=assess(c.name,r);
 assert.equal(r.cells.length,825);
 assert.ok(r.cells.every(p=>Number.isFinite(p.mean)&&p.mean>=0&&Number.isFinite(p.pulse)&&p.pulse>=0));
 assert.equal(r.detected,c.name!=='none');
 if(c.minDice!==null) {
  assert.ok(a.dice>=c.minDice);
  assert.ok(a.endpoints.every(p=>p.covered));
 } else assert.equal(a.area,0);
 console.log('REGRESSION',JSON.stringify({name:c.name,dice:a.dice,area:a.area,truthArea:a.truthArea,endpoints:a.endpoints,depth:a.bounds,signalFit:r.quality,pulseFit:r.pulseQuality}));
 if(c.name==='straight'||c.name==='wide'){
  const estimated=thickness(r,-3,36),truth=c.name==='straight'?10:16;
  const error=estimated===null?null:Math.abs(estimated-truth);
  // Known limitation; report explicitly. This is not a passed diameter acceptance test.
  console.log('DIAMETER EXPLORATORY (not acceptance)',JSON.stringify({estimated,truth,error,within2mm:error!==null&&error<=2}));
 }
}
assert.throws(()=>recover([]));
assert.throws(()=>recover([{tx:0,rx:0,f:NaN,mr:0,mi:0,dr:0,di:0}]));
assert.throws(()=>simulate('bad',0,1,0));
assert.deepEqual(simulate('none',.08,5,.02),simulate('none',.08,5,.02));
console.log('PASS regression suite; not physical or clinical validation');
