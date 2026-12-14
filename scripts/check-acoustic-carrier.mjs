import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {decodeWav,analyzeCarrier} from '../src/acoustic/carrier.js';
const fs=48000,n=fs*2,buf=new Uint8Array(44+2*n),d=new DataView(buf.buffer);
function str(p,s){for(let i=0;i<s.length;i++)buf[p+i]=s.charCodeAt(i);}
str(0,'RIFF');d.setUint32(4,buf.length-8,true);str(8,'WAVE');str(12,'fmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,fs,true);d.setUint32(28,fs*2,true);d.setUint16(32,2,true);d.setUint16(34,16,true);str(36,'data');d.setUint32(40,2*n,true);
for(let i=0;i<n;i++)d.setInt16(44+2*i,Math.round(32767*.2*Math.cos(2*Math.PI*21000*i/fs+.15)),true);
const w=decodeWav(buf),r=analyzeCarrier(w.samples,w.sampleRate);
assert.equal(r.status,'carrier-observed');assert.ok(Math.abs(r.medianAmplitude-.2)<.0002);
assert.ok(Math.abs(r.frames[5].phase-.15)<.0002);
assert.equal(analyzeCarrier(new Float32Array(n),fs).status,'carrier-not-established');
assert.equal(analyzeCarrier(Float32Array.from({length:n},(_,i)=>.2*Math.sin(2*Math.PI*1000*i/fs)),fs).status,'carrier-not-established');
assert.throws(()=>decodeWav(buf.subarray(0,buf.length-1)));
assert.throws(()=>analyzeCarrier(w.samples,fs,{carrierHz:24000}));
console.log('PASS PCM16 WAV, known carrier amplitude/phase, silence, off-frequency and malformed input.');
if(process.argv[2]){
 const bytes=readFileSync(process.argv[2]),blob=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
 assert.equal(blob,'1b087d71aaef2e34aab7250826035771adf276c5','Not the reviewed upstream sample');
 const a=decodeWav(bytes),{frames,...summary}=analyzeCarrier(a.samples,a.sampleRate);
 assert.equal(a.sampleRate,48000);assert.equal(summary.status,'carrier-observed');assert.ok(Math.abs(summary.duration-41.2719166667)<1e-8);
 console.log('UPSTREAM CARRIER ONLY',JSON.stringify({blob,...summary}));
}
