import assert from 'node:assert/strict';
import { dielectric } from '../src/vascular/dielectric.js';
import { models,debyeValue } from '../src/vascular/debye.js';
import { dispersiveRun,transfer,relativeDifference } from '../src/vascular/dispersive.js';
for(const [name,model] of Object.entries(models)){
 assert.ok(model.epsInf>=1&&model.sigma>=0&&model.poles.every(p=>p.tauNs>0&&p.delta>=0));
 for(let i=0;i<=100;i++){
  const f=.3*Math.pow(10,i/100),a=dielectric(name,f),b=debyeValue(model,f);
  assert.ok(Math.abs(a.er-b.er)/a.er<.01);
  assert.ok(Math.abs(a.loss-b.loss)/Math.max(1,a.loss)<.01);
 }
}
const p=dispersiveRun(),t=dispersiveRun({mode:'tone'}),f=dispersiveRun({mode:'tone',frozen:true});
assert.ok([p,t,f].every(r=>r.finite));
const pulseTone=relativeDifference(transfer(p,1),transfer(t,1));
const toneFrozen=relativeDifference(transfer(t,1),transfer(f,1));
assert.ok(pulseTone<.02&&toneFrozen<.02);
console.log('DISPERSIVE SMOKE',JSON.stringify({pulseTone,toneFrozen,finite:true}));
console.log('Not independent solver, mesh, or physical validation.');

// One coarse/fine mesh comparison of the ratio between two probes, cancelling source normalization.
const coarse=dispersiveRun({mode:'tone',durationNs:6,dx:2}),fine=dispersiveRun({mode:'tone',durationNs:6,dx:1});
function probeRatio(t){const [p,q]=t,d=p.re*p.re+p.im*p.im;return {re:(q.re*p.re+q.im*p.im)/d,im:(q.im*p.re-q.re*p.im)/d};}
const meshDiff=relativeDifference([probeRatio(transfer(coarse,1))],[probeRatio(transfer(fine,1))]);
assert.ok(coarse.finite&&fine.finite&&meshDiff<.05);
console.log('MESH SMOKE',JSON.stringify({meshDiff}));
