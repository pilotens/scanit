// Independent baseline implementation of standard single-bin DFT.
// Reference research: https://phonotonos.github.io/ (ACM MobiSys 2026).
// Not the Phonotonos nonlinearity cancellation, BEADS or artery detection algorithm.
// No medical inference; no spatial reconstruction.
import { readFile,writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
function analyzeWav(bytes,carrier=21000) {
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const ascii=(o,n)=>String.fromCharCode(...bytes.subarray(o,o+n));
  if(bytes.length<44||ascii(0,4)!=="RIFF"||ascii(8,4)!=="WAVE") throw Error("Expected RIFF/WAVE");
  let fmt,offset,size;
  for(let p=12;p+8<=bytes.length;){
    const tag=ascii(p,4),n=d.getUint32(p+4,true);
    if(p+8+n>bytes.length)throw Error("Truncated WAV chunk");
    if(tag==="fmt "&&n>=16)fmt={format:d.getUint16(p+8,true),channels:d.getUint16(p+10,true),fs:d.getUint32(p+12,true),bits:d.getUint16(p+22,true)};
    if(tag==="data"){offset=p+8;size=n;break;}
    p+=8+n+(n%2);
  }
  if(!fmt||fmt.format!==1||fmt.channels!==1||fmt.bits!==16||!size||size%2)throw Error("Expected mono PCM16 WAV");
  if(!Number.isFinite(carrier)||carrier<=100||carrier+100>=fmt.fs/2)throw Error("Carrier outside supported band");
  const count=size/2,N=Math.round(fmt.fs/46.875),frames=[];
  const taps=Array.from({length:N},(_,i)=>{const a=2*Math.PI*carrier*i/fmt.fs;return [Math.cos(a),Math.sin(a)]});
  let prev=null,unwrapped=0,clipped=0;
  for(let k=0;k+N<=count;k+=N){
    let re=0,im=0,energy=0;
    for(let j=0;j<N;j++){const v=d.getInt16(offset+2*(k+j),true)/32768;re+=v*taps[j][0];im-=v*taps[j][1];energy+=v*v;if(Math.abs(v)>=.995)clipped++;}
    const amp=2*Math.hypot(re,im)/N;
    // Rotate local phase back to the recording's common time origin.
    const raw=Math.atan2(im,re)-2*Math.PI*carrier*k/fmt.fs;
    const phase=Math.atan2(Math.sin(raw),Math.cos(raw));
    if(prev===null)unwrapped=phase;else{const delta=phase-prev;unwrapped+=Math.atan2(Math.sin(delta),Math.cos(delta));}
    prev=phase;
    frames.push({t:(k+N/2)/fmt.fs,amp,phase:unwrapped,rms:Math.sqrt(energy/N)});
  }
  if(frames.length<10)throw Error("Recording too short");
  const median=a=>{const b=[...a].sort((x,y)=>x-y);return b[Math.floor(b.length/2)]};
  const amplitude=median(frames.map(x=>x.amp)),rms=median(frames.map(x=>x.rms));
  const clipping=clipped/(frames.length*N);
  return {format:fmt,carrierHz:carrier,seconds:count/fmt.fs,frameCount:frames.length,frameRateHz:fmt.fs/N,medianCarrier:amplitude,medianRms:rms,clippingFraction:clipping,quality:amplitude>0.001&&clipping<0.01?"carrier-present":"carrier-unconfirmed",frames,interpretation:"Uncalibrated acoustic carrier and phase only; not a verified blood-flow or anatomical measurement."};
}
function fixture(amp,phase,fs=48000,carrier=21000){const n=fs*2,bytes=new Uint8Array(44+2*n),d=new DataView(bytes.buffer);const put=(o,s)=>{for(let i=0;i<s.length;i++)bytes[o+i]=s.charCodeAt(i)};put(0,"RIFF");d.setUint32(4,bytes.length-8,true);put(8,"WAVE");put(12,"fmt ");d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,fs,true);d.setUint32(28,fs*2,true);d.setUint16(32,2,true);d.setUint16(34,16,true);put(36,"data");d.setUint32(40,n*2,true);for(let i=0;i<n;i++)d.setInt16(44+2*i,Math.round(32767*amp*Math.cos(2*Math.PI*carrier*i/fs+phase)),true);return bytes}
function checks(){const a=analyzeWav(fixture(.2,.37));if(Math.abs(a.medianCarrier-.2)>.002||Math.abs(a.frames[0].phase-.37)>.01||a.quality!=="carrier-present")throw Error("Known carrier test failed");if(analyzeWav(fixture(0,0)).quality!=="carrier-unconfirmed")throw Error("Silence gate failed");const b=analyzeWav(fixture(.2,.37,44100,19000),19000);if(Math.abs(b.frames.at(-1).phase-b.frames[0].phase)>.02)throw Error("Noninteger cycles per block phase correction failed");let rejected=false;try{analyzeWav(new Uint8Array(10))}catch{rejected=true}if(!rejected)throw Error("Malformed WAV accepted");return "PASS: known carrier/phase, silence, noninteger cycles, malformed file";}
console.log(checks());
const args=process.argv.slice(2);
if(args.includes('--self-test'))process.exit(0);
const ref='1b087d71aaef2e34aab7250826035771adf276c5';
const source='https://raw.githubusercontent.com/Phonotonos/Phonotonos/main/DataExample/sample.wav';
const bytes=args[0]&&args[0]!=='--reference'?await readFile(args[0]):new Uint8Array(await (async()=>{const r=await fetch(source,{signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error('Reference download failed: '+r.status);return r.arrayBuffer()})());
const sha=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
const isReference=sha===ref;
if((!args[0]||args[0]==='--reference')&&!isReference)throw Error('Reference SHA mismatch');
const report=analyzeWav(bytes,Number(args[1]||21000));
if(isReference&&(Math.abs(report.seconds-41.2719166667)>.01||report.quality!=='carrier-present'))throw Error('Reference regression failed');
const output={...report,source:isReference?'research-author-reference':'local WAV; source unverified',gitBlobSha:sha,anatomicalImaging:false,physiologicalValidation:false};
if(args[2])await writeFile(args[2],JSON.stringify(output,null,2));
const {frames,...summary}=output;console.log(JSON.stringify(summary,null,2));
