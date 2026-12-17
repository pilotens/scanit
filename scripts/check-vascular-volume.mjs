import assert from 'node:assert/strict';
import { volumeSweep,volumeImage } from '../src/vascular/volume.js';
const ref=volumeSweep({collect:true});
const cases=[
 {name:'sphere',target:{x:8,y:-8,z:8,r:8,delta:2},noise:0,seed:1},
 {name:'off grid',target:{x:-5,y:7,z:-9,r:7,delta:2},noise:.002,seed:23},
 {name:'weak',target:{x:0,y:0,z:16,r:4,delta:1},noise:.003,seed:91},
 {name:'noise null',target:null,noise:.003,seed:21},
 {name:'clean null',target:null,noise:0,seed:1},
];
for(const c of cases){
 const scan=c.target?volumeSweep({target:c.target}):ref;
 const r=volumeImage(ref,scan,{noise:c.noise,seed:c.seed});
 assert.ok(ref.finite&&scan.finite);
 assert.equal(r.channels,15);assert.equal(r.cells.length,125);
 assert.ok(r.cells.every(p=>Number.isFinite(p.score)&&p.score>=0&&p.score<=1));
 const error=c.target?Math.hypot(r.peak.x-c.target.x,r.peak.y-c.target.y,r.peak.z-c.target.z):null;
 if(c.name==='sphere'||c.name==='off grid')assert.ok(r.accepted&&error<=4);
 else assert.equal(r.accepted,false);
 console.log('CASE',JSON.stringify({name:c.name,error,reason:r.reason,accepted:r.accepted,relative:r.relative}));
}
console.log('REGRESSION FLOOR MET; weak target missed, shape and independent physical validation not established');
