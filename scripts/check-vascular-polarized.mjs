import assert from 'node:assert/strict';
import { tissueVolume } from '../src/vascular/tissue-volume.js';
import { buildPortSystem,fitPortSystem } from '../src/vascular/polarized-volume.js';
import { commonLatticeDice } from '../src/vascular/tissue-volume-inverse.js';
const opts={steps:800,array:'polarized',spacing:4};
const ref=tissueVolume({...opts,collect:true});
assert.ok(ref.finite);assert.equal(ref.ports.length,8);
const sys=buildPortSystem(ref);
assert.equal(sys.diagnostics.observations,78);
assert.equal(sys.diagnostics.parameters,1458);
assert.equal(sys.diagnostics.trainReal,132);assert.equal(sys.diagnostics.holdoutReal,24);
const pairs=new Map();
for(const c of sys.channels){const key=[ref.ports[c.a].site,ref.ports[c.b].site].sort().join(':');if(pairs.has(key))assert.equal(pairs.get(key),c.holdout);else pairs.set(key,c.holdout);}
const standard=buildPortSystem(ref,'standard');
assert.equal(standard.diagnostics.observations,45);
assert.ok(sys.diagnostics.effectiveRank>standard.diagnostics.effectiveRank);
assert.ok(sys.diagnostics.reciprocityError<.01);
const targets=[{x:0,y:0,z:0,r:8,material:'blood'},{x:-3,y:5,z:-5,r:7,material:'blood'}];
let accepted=true;
for(const target of targets){
 const scan=tissueVolume({...opts,target});
 for(const mode of ['standard','polarized']){
  const r=fitPortSystem(ref,scan,{mode}),error=Math.hypot(r.peak.x-target.x,r.peak.y-target.y,r.peak.z-target.z),dice=commonLatticeDice(r,target);
  assert.ok(Number.isFinite(r.trainFit)&&Number.isFinite(r.holdoutFit)&&Number.isFinite(dice));
  assert.ok(r.accepted);
  if(mode==='polarized')accepted=accepted&&error<=4&&dice>=.8;
  console.log('PORT COMPARISON',JSON.stringify({target,mode,error,dice,train:r.trainFit,held:r.holdoutFit,diagnostics:r.diagnostics}));
 }
 for(const sparsity of [.025,.075]){
  const r=fitPortSystem(ref,scan,{sparsity}),error=Math.hypot(r.peak.x-target.x,r.peak.y-target.y,r.peak.z-target.z),dice=commonLatticeDice(r,target);
  assert.ok(Number.isFinite(dice));
  console.log('SPARSE',JSON.stringify({target,sparsity,error,dice,train:r.trainFit,held:r.holdoutFit}));
 }
}
assert.equal(fitPortSystem(ref,ref,{noise:.001,seed:27}).reason,'weak-residual');
const pert=tissueVolume({...opts,contrast:[{x:0,y:0,z:0,de:.1,ds:.001}]});
const idx=ref.grid.findIndex(p=>p.x===0&&p.y===0&&p.z===0),n=ref.grid.length;let e=0,b=0,c=0,dot=0;
for(let i=0;i<sys.channels.length;i++){const {k,a,b:j}=sys.channels[i];for(let q=0;q<2;q++){const m=2*i+q,y=pert.data[k][a][2*j+q]-sys.baseline[m],p=.01*sys.cols[idx][m]+.0025*sys.cols[n+idx][m];e+=(y-p)**2;b+=y*y;c+=p*p;dot+=y*p;}}
const error=Math.sqrt(e/b);assert.ok(Number.isFinite(error)&&error<.25);
console.log('LOCAL DERIVATIVE',JSON.stringify({error,coherence:dot/Math.sqrt(b*c),gain:Math.sqrt(c/b)}));
console.log('Default polarized geometry acceptance '+(accepted?'PASSED':'FAILED')+'; research regression only.');
if(process.argv.includes('--acceptance')&&!accepted)process.exitCode=1;
