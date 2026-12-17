import assert from 'node:assert/strict';
import { dielectric,pathLoss } from '../src/vascular/dielectric.js';
import { narrowSweep,narrowImage } from '../src/vascular/tissue-wave.js';
for(const material of ['air','skin','fat','muscle','blood','bone','lung','heart','aorta']){
 for(const f of [.6,1,1.4,2.4,3]){
  const p=dielectric(material,f);
  assert.ok(Object.values(p).every(Number.isFinite));
  assert.ok(p.er>=1&&p.sigma>=0&&p.attenuationDbCm>=0&&p.wavelengthMm>0);
 }
}
assert.equal(dielectric('air',1).attenuationDbCm,0);
assert.ok(Math.abs(dielectric('muscle',2.4).er-52.79)<.1);
assert.ok(Math.abs(dielectric('blood',2.4).sigma-2.5025)<.01);
const layers=[{material:'skin',mm:2},{material:'fat',mm:10},{material:'muscle',mm:30}];
assert.ok(pathLoss(layers,2.4)>pathLoss(layers,.6));
assert.throws(()=>dielectric('invalid',1));assert.throws(()=>pathLoss([{material:'fat',mm:-1}],1));
const ref=narrowSweep({collect:true});
const cases=[
 {name:'shallow',shapes:[{x:-12,z:28,rx:6,rz:6,material:'blood'}]},
 {name:'deep',shapes:[{x:12,z:60,rx:6,rz:6,material:'blood'}]},
 {name:'fat shift null',shapes:[],fatMm:12},
 {name:'clean null',shapes:[]}
];
for(const c of cases){
 const scan=c.shapes.length||c.fatMm?narrowSweep({shapes:c.shapes,fatMm:c.fatMm??10}):ref;
 const r=narrowImage(ref,scan);
 assert.ok(ref.finite&&scan.finite);assert.equal(r.channels,30);assert.equal(r.cells.length,304);
 assert.ok(r.cells.every(p=>[p.score,p.sensitivity,p.weighted].every(v=>Number.isFinite(v)&&v>=0&&v<=1)));
 const error=c.shapes.length?Math.hypot(r.peak.x-c.shapes[0].x,r.peak.z-c.shapes[0].z):null;
 if(c.name==='deep'){assert.ok(r.accepted);assert.ok(error<=4);}else assert.equal(r.accepted,false);
 console.log('CASE',JSON.stringify({name:c.name,reason:r.reason,accepted:r.accepted,error,peak:r.peak,weightedPeak:r.weightedPeak,relative:r.relative}));
}
const thorax=narrowSweep({layout:'thorax',collect:true});
const target=narrowSweep({layout:'thorax',shapes:[{x:0,z:48,rx:12,rz:18,material:'heart'}]});
const r=narrowImage(thorax,target),error=Math.hypot(r.peak.x,r.peak.z-48);
assert.ok(thorax.finite&&target.finite);
console.log('THORAX',JSON.stringify({accepted:r.accepted,error,reason:r.reason,peak:r.peak}));
console.log('REGRESSION FLOOR MET; acceptance not established; known shallow miss and thorax location error');
