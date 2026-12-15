import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../public/acoustic-bench.html',import.meta.url),'utf8');
const script=html.split('<script>')[1].split('</script>')[0];
new vm.Script(script);
const {probe,analyze}=vm.runInThisContext(script.split('const $=id=>')[0]+';({probe,analyze})');
function fixture(fs,paths){const {period:p,samples:s}=probe(fs),x=new Float32Array(fs*3);for(let k=0;k<x.length;k++)for(const [lag,gain] of paths){const index=(k-lag+p)%p;if(index<s.length)x[k]+=gain*s[index]}return x}
const a=analyze(fixture(48000,[[500,.1],[850,.05]]),48000),b=analyze(fixture(44100,[[700,.1]]),44100);
assert.equal(a.peakLagSamples,500);assert.equal(b.peakLagSamples,700);assert.equal(a.status,'periodic-probe-observed');assert.equal(b.status,'periodic-probe-observed');assert.ok(Math.abs(a.mean[850]-.05)<.002);assert.equal(analyze(new Float32Array(96000),48000).status,'probe-not-established');assert.equal(analyze(new Float32Array(96000).fill(1),48000).status,'clipping');assert.throws(()=>analyze(new Float32Array(400),48000));assert.throws(()=>probe(32000));assert.equal(a.anatomicalImaging,false);console.log('PASS acoustic bench: two echoes, sample rates, silence, clipping, short capture, unsupported rate and provenance');
