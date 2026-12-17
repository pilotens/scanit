// Independent descriptive analysis of the publicly linked Phonotonos author recording.
// No upstream code or audio copied. Not a reproduction of their full Doppler algorithm.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const path=process.argv[2];if(!path)throw Error('Usage: node scripts/replay-phonotonos.mjs sample.wav');
const raw=readFileSync(path);if(raw.length>32*1024*1024||raw.length<44||raw.toString('ascii',0,4)!=='RIFF'||raw.toString('ascii',8,12)!=='WAVE')throw Error('Expected RIFF/WAVE, max 32 MiB');
let fmt,data;for(let i=12;i+8<=raw.length;){const n=raw.readUInt32LE(i+4),p=i+8;if(p+n>raw.length)throw Error('Truncated WAV chunk');const k=raw.toString('ascii',i,i+4);if(k==='fmt '&&n>=16)fmt={format:raw.readUInt16LE(p),channels:raw.readUInt16LE(p+2),fs:raw.readUInt32LE(p+4),bits:raw.readUInt16LE(p+14)};if(k==='data'&&!data)data={p,n};i=p+n+(n%2);}
if(!fmt||!data||fmt.format!==1||fmt.channels!==1||fmt.fs!==48000||fmt.bits!==16||data.n%2)throw Error('Expected mono 48 kHz PCM16 original research WAV');
const n=data.n/2,fs=fmt.fs,N=1024;if(n<fs||n/fs>120)throw Error('Expected 1–120 seconds');
const win=Array.from({length:N},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(N-1))),w=win.reduce((s,v)=>s+v,0),bins=Array.from({length:Math.floor(n/fs)},()=>({amp:0,n:0,d:0,dn:0}));
let power=0,peak=0,clips=0,prev=null,blocks=0;const at=i=>raw.readInt16LE(data.p+2*i)/32768;
for(let i=0;i<n;i++){const x=at(i);power+=x*x;peak=Math.max(peak,Math.abs(x));if(Math.abs(x)>=.999)clips++;}
for(let k=0;k+N<=n;k+=N){let re=0,im=0;for(let i=0;i<N;i++){const x=at(k+i)*win[i],a=2*Math.PI*21000*(k+i)/fs;re+=x*Math.cos(a);im-=x*Math.sin(a);}const phase=Math.atan2(im,re),delta=prev===null?null:Math.atan2(Math.sin(phase-prev),Math.cos(phase-prev)),b=bins[Math.floor((k+N/2)/fs)];prev=phase;blocks++;if(b){b.amp+=2*Math.hypot(re,im)/w;b.n++;if(delta!==null){b.d+=delta**2;b.dn++;}}}
const blobSha=createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex');
const report={schema:'scanit.phone-only.research-replay.v1',source:'Phonotonos/Phonotonos DataExample/sample.wav if matching digest',expectedBlobSha:'1b087d71aaef2e34aab7250826035771adf276c5',blobSha,sourceMatch:blobSha==='1b087d71aaef2e34aab7250826035771adf276c5',sampleRate:fs,samples:n,duration:n/fs,rms:Math.sqrt(power/n),peak,clipFraction:clips/n,window:N,blocks,carrierHz:21000,carrierDb:bins.map(b=>20*Math.log10(Math.max(1e-12,b.amp/b.n))),phaseRms:bins.map(b=>Math.sqrt(b.d/Math.max(1,b.dn))),scope:'Descriptive acoustic signal analysis only. No blood flow or anatomical inference.'};console.log(JSON.stringify(report,null,2));
