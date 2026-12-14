import assert from 'node:assert/strict';
import { calibratedImage,calibrationFixture } from '../src/vascular/calibrated-inverse.js';
for(const kind of ['target','double','null','unknown']){
 const {scan,library,truth}=calibrationFixture(kind),r=calibratedImage(scan,library);
 assert.equal(r.cells.length,27);
 assert.ok(r.cells.every(p=>Number.isFinite(p.value)&&p.value>=0&&p.value<=1));
 if(kind==='target'||kind==='double'){
  assert.equal(r.accepted,true);
  const detected=r.cells.filter(p=>p.value>=.5);
  assert.equal(detected.length,truth.length);
  assert.ok(truth.every(p=>detected.some(q=>q.x===p.x&&q.y===p.y&&q.z===p.z)));
 }else assert.equal(r.accepted,false);
 console.log('CALIBRATED',JSON.stringify({kind,reason:r.reason,fit:r.trainFit,holdout:r.holdoutFit}));
}
const {scan,library}=calibrationFixture('target');
assert.throws(()=>calibratedImage({...scan,geometry:{...scan.geometry,frame:'other'}},library));
assert.throws(()=>calibratedImage({...scan,source:'measured-phantom'},library));
assert.throws(()=>calibratedImage(scan,{...library,entries:[...library.entries,library.entries[0]]}));
assert.throws(()=>calibratedImage({...scan,sweeps:{...scan.sweeps,repeat:{...scan.sweeps.repeat,values:scan.sweeps.reference.values}}},library));
const drift=structuredClone(scan);drift.sweeps.reference.values=drift.sweeps.reference.values.map(([r,i])=>[r+.01,i]);drift.sweeps.repeat.values=drift.sweeps.repeat.values.map(([r,i])=>[r+.01,i]);
assert.throws(()=>calibratedImage(drift,library));
console.log('PASS synthetic calibration library regression; no physical validation');
