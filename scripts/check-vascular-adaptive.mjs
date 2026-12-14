import assert from 'node:assert/strict';
import {tissueVolume} from '../src/vascular/tissue-volume.js';
import {adaptiveSeeds} from '../src/vascular/adaptive-regions.js';
import {verifyAdaptive} from '../src/vascular/adaptive-verification.js';
import {adaptiveFixture,adaptiveDice,addSyntheticNoise} from '../src/vascular/adaptive-fixtures.js';
const opts={steps:800,array:'polarized',spacing:4},trainSources=[0,2,3,4,5,6,7];
const ref=tissueVolume({...opts,collect:true}),truth=adaptiveFixture('pair'),scan=tissueVolume({...opts,contrast:truth});
assert.ok(ref.finite&&scan.finite);
for(const sources of [[0],[0,2,3],trainSources]){
 const r=adaptiveSeeds(ref,scan,{trainSources:sources}),dice=adaptiveDice(r.regions,truth);
 assert.ok(Number.isFinite(dice));
 console.log('ARRAY COMPARISON',JSON.stringify({sources,dice,trainingReal:r.trainingReal,history:r.history,regions:r.regions}));
}
const full=verifyAdaptive(ref,scan,{trainSources});
assert.equal(adaptiveDice(full.discovery.regions,truth),1);
assert.equal(full.decision.status,'conditional-support');
assert.equal(full.decision.trainingReal,114);assert.equal(full.decision.validationReal,42);
assert.ok(full.decision.trainResidual<.12&&full.decision.validationResidual<.12);
const mutated={...scan,data:scan.data.map(f=>f.map((v,i)=>i===1?new Float64Array(v.length):v))};
assert.deepEqual(adaptiveSeeds(ref,mutated,{trainSources}),full.discovery);
assert.deepEqual(adaptiveSeeds(ref,ref,{trainSources}).regions,[]);
assert.equal(verifyAdaptive(ref,ref,{trainSources}).decision.status,'no-supported-region');
const irregular=adaptiveFixture('irregular'),other=tissueVolume({...opts,contrast:irregular});
const small=adaptiveSeeds(ref,other,{trainSources}),flex=verifyAdaptive(ref,other,{trainSources,maxRegionCells:6});
const diceSmall=adaptiveDice(small.regions,irregular),diceFlex=adaptiveDice(flex.discovery.regions,irregular);
assert.ok(Number.isFinite(diceSmall)&&Number.isFinite(diceFlex));
assert.ok(flex.discovery.regions.every(r=>r.cells.length<=6));
let allPass=diceFlex>=.8&&flex.decision.status==='conditional-support';
console.log('IRREGULAR',JSON.stringify({diceSmall,diceFlex,decision:flex.decision.status,trainResidual:flex.decision.trainResidual,validationResidual:flex.decision.validationResidual,history:flex.discovery.history}));
for(const level of [.001,.003]){
 const r=adaptiveSeeds(ref,addSyntheticNoise(ref,scan,level,27),{trainSources}),dice=adaptiveDice(r.regions,truth);
 assert.ok(Number.isFinite(dice));allPass=allPass&&dice>=.8;
 console.log('NOISE',JSON.stringify({level,dice,history:r.history,regions:r.regions}));
}
console.log('Adaptive numerical regression passed; irregular/noisy geometry acceptance '+(allPass?'PASSED':'FAILED'));
if(process.argv.includes('--acceptance')&&!allPass)process.exitCode=1;
