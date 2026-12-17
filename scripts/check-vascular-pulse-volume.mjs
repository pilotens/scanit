import assert from 'node:assert/strict';
import {pulseVolume} from '../src/vascular/pulse-volume.js';
import {fitVolume} from '../src/vascular/pulse-volume-inverse.js';
const cases=[
 {name:'sphere',target:{x:8,y:-8,z:8,r:8,delta:2}},
 {name:'offgrid',target:{x:-5,y:7,z:-9,r:7,delta:2}},
 {name:'weak noise-free',target:{x:0,y:0,z:16,r:4,delta:1}},
 {name:'null',target:null}
];
let pass=true;
for(const c of cases){
 const scan=pulseVolume({target:c.target}),r=fitVolume(scan,{iterations:2});
 assert.ok(scan.finite);assert.equal(r.channels,45);assert.equal(r.state.length,125);
 assert.ok(r.state.every(p=>Number.isFinite(p.de)&&p.de>=0&&p.de<=6));
 if(!c.target){assert.equal(r.accepted,false);console.log('NULL',r.reason);continue;}
 assert.ok(r.accepted&&r.history.at(-1).holdout<.95);
 const t=c.target,error=Math.hypot(r.peak.x-t.x,r.peak.y-t.y,r.peak.z-t.z);
 let tp=0,fp=0,fn=0;for(const p of r.state){const q=Math.hypot(p.x-t.x,p.y-t.y,p.z-t.z)<=t.r,m=r.peak.de>1e-8&&p.de>=r.peak.de*.5;if(q&&m)tp++;else if(m)fp++;else if(q)fn++;}
 const dice=2*tp/(2*tp+fp+fn),geometry=error<=4&&dice>=.8;
 pass=pass&&geometry;
 if(c.name==='sphere')assert.ok(error<=4);
 console.log('PULSE VOLUME',JSON.stringify({name:c.name,error,dice,geometry,holdout:r.history.at(-1).holdout}));
}
assert.throws(()=>pulseVolume({contrast:[{x:1,y:0,z:0,de:1}]}));
console.log('Regression floor passed; geometric acceptance '+(pass?'passed':'FAILED'));
if(process.argv.includes('--acceptance')&&!pass)process.exitCode=1;
