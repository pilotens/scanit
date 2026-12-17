import assert from 'node:assert/strict';
import { synth, reconstruct } from '../src/vascular/reconstruction.ts';
const cases=[
  {target:{x:-15,z:27},noise:.03,seed:1},
  {target:{x:18,z:48},noise:.08,seed:2},
  {target:{x:7,z:35},noise:.08,seed:3},
  {target:{x:-27,z:66},noise:.15,seed:4},
  {target:null,noise:.08,seed:5},
  {target:null,noise:0,seed:6},
];
for(const c of cases){
  const obs=synth(c.target,c.noise,c.seed);
  assert.equal(obs.length,323);
  const r=reconstruct(obs);
  assert.equal(r.cells.length,825);
  assert.ok(r.cells.every(p=>Number.isFinite(p.score)&&p.score>=0&&p.score<=1));
  assert.equal(r.localized,c.target!==null);
  if(c.target)assert.ok(Math.hypot(r.peak.x-c.target.x,r.peak.z-c.target.z)<=5);
  console.log('PASS',JSON.stringify({target:c.target,noise:c.noise,peak:r.peak,localized:r.localized}));
}
assert.throws(()=>reconstruct([]));
assert.throws(()=>reconstruct([{tx:0,rx:0,f:NaN,re:0,im:0}]));
assert.deepEqual(synth(null,.08,5),synth(null,.08,5));
console.log('PASS input guards and reproducibility');
