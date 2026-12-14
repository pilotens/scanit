import assert from 'node:assert/strict';
import { tissueVolume } from '../src/vascular/tissue-volume.js';
import { fitTV,derivativeComparison } from '../src/vascular/tv-volume.js';
import { fitCompact,compactDice } from '../src/vascular/compact-volume.js';
import { commonLatticeDice } from '../src/vascular/tissue-volume-inverse.js';
const opts={steps:800,array:'polarized',spacing:4},ref=tissueVolume({...opts,collect:true});
assert.ok(ref.finite);
const point={x:0,y:0,z:0},de=.1,ds=.001;
const plus=tissueVolume({...opts,contrast:[{...point,de,ds}]}),minus=tissueVolume({...opts,contrast:[{...point,de:-de,ds:-ds}]});
const d=derivativeComparison(ref,plus,minus,{point,de,ds});
assert.ok(d.relativeError<.25&&d.evenResidual<.01);
console.log('CENTRAL DIFFERENCE',JSON.stringify({error:d.relativeError,evenResidual:d.evenResidual,coherence:d.coherence}));
for(const target of [{x:0,y:0,z:0,r:8,material:'blood'},{x:-3,y:5,z:-5,r:7,material:'blood'}]){
 const scan=tissueVolume({...opts,target}),r=fitCompact(ref,scan),error=Math.hypot(r.candidate.x-target.x,r.candidate.y-target.y,r.candidate.z-target.z),dice=compactDice(r.candidate,target);
 assert.ok(r.accepted&&error<=4&&dice>=.8);
 console.log('SPHERE PRIOR',JSON.stringify({target,error,dice,holdout:r.holdoutFit}));
 if(target.x!==0)for(const tv of [.01,.025,.075]){
 const t=fitTV(ref,scan,{tv}),err=Math.hypot(t.peak.x-target.x,t.peak.y-target.y,t.peak.z-target.z);
 assert.ok(t.cells.every(p=>Number.isFinite(p.de)&&Number.isFinite(p.ds)));
 console.log('TV',JSON.stringify({tv,error:err,dice:commonLatticeDice(t,target),holdout:t.holdoutFit}));
 }
}
assert.equal(fitCompact(ref,ref).accepted,false);
const contrast=ref.grid.filter(p=>Math.hypot(p.x/12,p.y/4,p.z/4)<=1).map(({x,y,z})=>({x,y,z,de:5,ds:.3}));
const r=fitCompact(ref,tissueVolume({...opts,contrast}));
let tp=0,fp=0,fn=0;
for(let z=-20;z<=20;z+=4)for(let y=-20;y<=20;y+=4)for(let x=-20;x<=20;x+=4){
 const a=Math.hypot(x/12,y/4,z/4)<=1,b=r.candidate&&Math.hypot(x-r.candidate.x,y-r.candidate.y,z-r.candidate.z)<=r.candidate.r;if(a&&b)tp++;else if(b)fp++;else if(a)fn++;
}
const dice=2*tp/(2*tp+fp+fn),pass=r.accepted&&dice>=.8;
assert.ok(Number.isFinite(dice));
console.log('OUT OF MODEL GEOMETRY',JSON.stringify({dice,signalAccepted:r.accepted,holdout:r.holdoutFit,geometryPass:pass}));
console.log('Sphere-prior regression passed; unrestricted geometry acceptance '+(pass?'PASSED':'FAILED'));
if(process.argv.includes('--acceptance')&&!pass)process.exitCode=1;
