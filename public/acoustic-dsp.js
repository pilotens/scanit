"use strict";
// ScanIt acoustic bench. Pure numerical routines, shared by browser and offline regressions.

function fft(r,i,inverse=false){const n=r.length;for(let a=1,b=0;a<n;a++){let bit=n>>1;for(;b&bit;bit>>=1)b^=bit;b^=bit;if(a<b){[r[a],r[b]]=[r[b],r[a]];[i[a],i[b]]=[i[b],i[a]]}}for(let len=2;len<=n;len*=2){const angle=(inverse?2:-2)*Math.PI/len,cr=Math.cos(angle),ci=Math.sin(angle);for(let a=0;a<n;a+=len){let wr=1,wi=0;for(let b=0;b<len/2;b++){const x=a+b,y=x+len/2,tr=r[y]*wr-i[y]*wi,ti=r[y]*wi+i[y]*wr;r[y]=r[x]-tr;i[y]=i[x]-ti;r[x]+=tr;i[x]+=ti;const next=wr*cr-wi*ci;wi=wr*ci+wi*cr;wr=next}}}if(inverse)for(let a=0;a<n;a++){r[a]/=n;i[a]/=n}}
function probe(fs){if(!Number.isFinite(fs)||fs<44100||fs>96000)throw Error("Samplingsfrekvens 44,1–96 kHz krävs");const period=Math.round(fs*.125),length=Math.round(fs*.02),samples=new Float32Array(length);for(let k=0;k<length;k++){const t=k/fs;samples[k]=Math.sin(2*Math.PI*(16000*t+0.5*4000/(length/fs)*t*t))*(.5-.5*Math.cos(2*Math.PI*k/(length-1)))}return {period,samples,fs}}

// Thresholds are bench criteria, not calibrated acoustic sensitivity.
const REQUIRED_BURSTS = 32;
const BURSTS = 40;
function analyze(data, fs) {
  const {period:p, samples:probeData}=probe(fs);
  if(data.length < 5*fs || data.length > fs*6.2) throw Error("Ofullständig svepserie");
  let clip=0;
  for(const sample of data) {
    if(!Number.isFinite(sample)) throw Error("Ogiltigt sampel");
    if(Math.abs(sample)>=.995) clip++;
  }
  let n=1;
  while(n < 2*p + probeData.length) n*=2;
  const qr=new Float64Array(n),qi=new Float64Array(n);
  qr.set(probeData); fft(qr,qi);
  const energy=probeData.reduce((sum,v)=>sum+v*v,0);
  const mean=new Float64Array(p),sq=new Float64Array(p),profiles=[];
  const r=new Float64Array(n),im=new Float64Array(n);
  // One non-overlapping interval of candidate start times per burst.
  for(let off=0;off+p+probeData.length-1<=data.length;off+=p) {
    r.fill(0); im.fill(0);
    r.set(data.subarray(off,off+p+probeData.length-1)); fft(r,im);
    for(let j=0;j<n;j++){
      const a=r[j],b=im[j];r[j]=a*qr[j]+b*qi[j];im[j]=b*qr[j]-a*qi[j];
    }
    fft(r,im,true);
    const profile=new Float32Array(p);
    for(let j=0;j<p;j++){
      const v=Math.abs(r[j])/energy;
      profile[j]=v;mean[j]+=v;sq[j]+=v*v;
    }
    profiles.push(profile);
  }
  const frames=profiles.length;
  let peak=0;
  for(let j=0;j<p;j++){
    mean[j]/=frames;
    sq[j]=Math.sqrt(Math.max(0,sq[j]/frames-mean[j]**2));
    if(mean[j]>mean[peak]) peak=j;
  }
  const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)]||0;
  const ratio=mean[peak]/Math.max(median(Array.from(mean)),1e-8);
  const amplitudes=[],hits=[];
  // Strongest per-period response must stay near the common arrival phase.
  const tolerance=Math.round(.00025*fs);
  for(const [index,prof] of profiles.entries()){
    let at=0,noisePower=0;
    for(let j=0;j<p;j++){
      if(prof[j]>prof[at]) at=j;
      const d=Math.abs(j-peak);
      if(Math.min(d,p-d)>tolerance) noisePower+=prof[j]**2;
    }
    const distance=Math.abs(at-peak);
    const noise=Math.sqrt(noisePower/Math.max(1,p-2*tolerance-1));
    if(Math.min(distance,p-distance)<=tolerance && prof[at]>=Math.max(.00003,6*noise)){
      amplitudes.push(prof[at]);hits.push(index);
    }
  }
  const typical=median(amplitudes.slice());
  // Avoid counting leading/trailing noise or a few extreme transients as a train.
  const stable=hits.filter((_,i)=>amplitudes[i]>=typical*.5&&amplitudes[i]<=typical*2);
  let burstCount=0;
  for(const first of stable)burstCount=Math.max(burstCount,stable.filter(i=>i>=first&&i<first+BURSTS).length);
  const stablePeak=typical>0&&mean[peak]<=1.5*typical;
  const passed=burstCount>=REQUIRED_BURSTS&&stablePeak&&mean[peak]>=.00003&&ratio>=6;
  return {schema:"scanit.acoustic.bench.v1",sampleRate:fs,periodSamples:p,frames,
    burstCount,requiredBursts:REQUIRED_BURSTS,expectedBursts:BURSTS,clippedFraction:clip/data.length,
    peakLagSamples:peak,peakToMedian:ratio,peakAmplitude:mean[peak],
    status:clip/data.length>.005?"clipping":passed?"periodic-probe-observed":"probe-not-established",
    mean:Array.from(mean),variation:Array.from(sq),anatomicalImaging:false,
    scope:"Repeated matched-filter response. Direct coupling, room reflections and interference are not separated."};
}
function processingOff(settings){
  return ["echoCancellation","noiseSuppression","autoGainControl"].every(k=>settings?.[k]===false);
}
function comparisonReady(r) {
  return r?.mode==="chirp" && r.source==="live-browser-microphone" && r.status==="periodic-probe-observed"
    && r.playbackEnded===true && Number.isInteger(r.burstCount) && r.burstCount>=REQUIRED_BURSTS
    && r.burstCount<=BURSTS && processingOff(r.trackSettings);
}

function compareBench(controls,targets){
 const invalid=reason=>({schema:"scanit.acoustic.differential.v1",status:"insufficient-evidence",reason,anatomicalImaging:false});
 if(!Array.isArray(controls)||!Array.isArray(targets)||controls.length!==3||targets.length!==3)return invalid("Tre kontroller och tre föremålsmätningar krävs.");
 const all=[...controls,...targets],fs=all[0]?.sampleRate,p=Math.round(fs*.125);
 if(!Number.isFinite(fs)||fs<44100||fs>96000)return invalid("Samplingsfrekvensen stöds inte.");
 const keys=["sampleRate","channelCount","echoCancellation","noiseSuppression","autoGainControl"], settings=JSON.stringify(keys.map(k=>all[0]?.trackSettings?.[k]??null));
 const sig=r=>JSON.stringify(["startHz","endHz","durationMs","periodMs","digitalGain"].map(k=>r?.signal?.[k]??null));
 if(all.some(r=>r?.schema!=="scanit.acoustic.bench.v1"||r.source!=="live-browser-microphone"||r.sampleRate!==fs||r.periodSamples!==p||r.status!=="periodic-probe-observed"||!(r.frames>=25)||!(r.clippedFraction>=0&&r.clippedFraction<=.005)||!Array.isArray(r.mean)||r.mean.length!==p||r.mean.some(v=>!Number.isFinite(v)||v<0)||!Array.isArray(r.variation)||r.variation.length!==p||r.variation.some(v=>!Number.isFinite(v)||v<0)||sig(r)!=="[16000,20000,20,125,0.005]"||JSON.stringify(keys.map(k=>r.trackSettings?.[k]??null))!==settings))return invalid("Mätningarna har olika inställningar eller otillräcklig kvalitet.");
 if(!all.every(comparisonReady))return invalid("Kräver bekräftad uppspelning, stabila pulser och bekräftat avstängd ljudbehandling.");
 if(all.some(r=>r.inputEngine!==all[0].inputEngine))return invalid("Olika inspelningsmetoder.");
 if(all.some(r=>typeof r.captureId!=="string"||!r.captureId)||new Set(all.map(r=>r.captureId)).size!==6)return invalid("Sex separata mätningar krävs.");
 const smooth=Math.max(2,Math.round(fs*.00012)),guard=Math.round(fs*.001),span=Math.round(fs*.025),mod=i=>(i%p+p)%p;
 const median=xs=>[...xs].sort((a,b)=>a-b)[Math.floor(xs.length/2)];
 const prepared=[];
 for(const r of all){
  const env=new Float64Array(p);for(let i=0;i<p;i++){let sum=0;for(let j=-smooth;j<=smooth;j++)sum+=r.mean[mod(i+j)]**2;env[i]=Math.sqrt(sum/(2*smooth+1))}
  let anchor=0;for(let i=1;i<p;i++)if(env[i]>env[anchor])anchor=i;
  const amplitude=env[anchor];let second=0;for(let i=0;i<p;i++)if(Math.min(mod(i-anchor),mod(anchor-i))>guard)second=Math.max(second,env[i]);
  let scatter=0;
  for(let j=-smooth;j<=smooth;j++)scatter+=r.variation[mod(anchor+j)]**2;
  if(amplitude<.00003||amplitude<1.6*second||Math.sqrt(scatter/(2*smooth+1))>amplitude*.60)return invalid("Stabil referenstopp saknas.");
  const values=Array.from({length:span},(_,i)=>env[mod(anchor+i)]/amplitude);
  prepared.push({anchor,amplitude,values});
 }
 const amplitudes=prepared.map(x=>x.amplitude);if(Math.max(...amplitudes)/Math.min(...amplitudes)>1.5)return invalid("Referensstyrkan varierade för mycket.");
 const baseline=[],target=[],delta=[],controlSpread=[],targetSpread=[];
 for(let i=0;i<span;i++){const a=prepared.slice(0,3).map(x=>x.values[i]),b=prepared.slice(3).map(x=>x.values[i]);baseline.push(median(a));target.push(median(b));delta.push(target[i]-baseline[i]);controlSpread.push(Math.max(...a)-Math.min(...a));targetSpread.push(Math.max(...b)-Math.min(...b))}
 let best=null,run=0,lastSign=0;const minRun=Math.max(2,Math.round(fs*.00015));
 for(let i=guard;i<span;i++){const threshold=Math.max(.035,2.5*controlSpread[i],2.5*targetSpread[i]);if(Math.abs(delta[i])>threshold){const sign=Math.sign(delta[i]);if(sign!==lastSign)run=0;lastSign=sign;run++;if(run>=minRun){const start=i-run+1;for(let j=start;j<=i;j++)if(!best||Math.abs(delta[j])>Math.abs(best.change))best={relativeLagSamples:j,relativeLagMs:1000*j/fs,change:delta[j]}}}else{run=0;lastSign=0}}
 return {schema:"scanit.acoustic.differential.v1",status:best?"repeatable-response-change":"no-repeatable-change-established",sampleRate:fs,guardSamples:guard,anchorType:"dominant-peak-hypothesis",candidate:best,baseline,target,delta,controlSpread,targetSpread,referenceAmplitudeRange:[Math.min(...amplitudes),Math.max(...amplitudes)],captureIds:all.map(r=>r.captureId),anatomicalImaging:false,scope:"Relative normalized acoustic response; not calibrated distance, isolated echo, internal anatomy or medical measurement."};
}

// Independent generic WAV and windowed complex demodulation implementation. No upstream code copied.
const MAX_WAV_BYTES=8*1024*1024;
function decodeWav(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<44||bytes.length>MAX_WAV_BYTES)throw Error("Invalid WAV size");
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),str=(p,n)=>String.fromCharCode(...bytes.subarray(p,p+n));
 if(str(0,4)!=="RIFF"||str(8,4)!=="WAVE"||d.getUint32(4,true)+8!==bytes.length)throw Error("Expected complete RIFF/WAVE");
 let format=null,raw=null;
 for(let p=12;p+8<=bytes.length;){const id=str(p,4),n=d.getUint32(p+4,true),a=p+8;if(a+n>bytes.length)throw Error("Truncated chunk");if(id==="fmt "){if(n<16||format)throw Error("Invalid fmt");format={type:d.getUint16(a,true),channels:d.getUint16(a+2,true),rate:d.getUint32(a+4,true),align:d.getUint16(a+12,true),bits:d.getUint16(a+14,true)};}if(id==="data"){if(raw)throw Error("Multiple data chunks");raw={a,n};}p=a+n+(n%2);}
 if(!format||!raw||format.type!==1||format.channels!==1||format.bits!==16||format.align!==2||format.rate<44000||format.rate>96000||raw.n%2)throw Error("Only mono PCM16 44–96 kHz WAV supported");
 const samples=new Float32Array(raw.n/2);for(let i=0;i<samples.length;i++)samples[i]=d.getInt16(raw.a+2*i,true)/32768;
 return {samples,sampleRate:format.rate};
}

function analyzeCarrier(samples,sampleRate,{carrierHz=21000,windowSeconds=1024/48000}={}){
 if(!(samples instanceof Float32Array)||!Number.isFinite(sampleRate)||sampleRate<44000||sampleRate>96000||!Number.isFinite(carrierHz)||carrierHz<1000||carrierHz>=sampleRate/2||!Number.isFinite(windowSeconds)||windowSeconds<.01||windowSeconds>.1||samples.length<sampleRate||samples.length>sampleRate*180)throw Error("Invalid carrier analysis");
 const n=Math.round(sampleRate*windowSeconds),blocks=Math.floor(samples.length/n),out=[],c=new Float64Array(n),s=new Float64Array(n);
 for(let i=0;i<n;i++){const w=.5-.5*Math.cos(2*Math.PI*i/(n-1));c[i]=w*Math.cos(2*Math.PI*carrierHz*i/sampleRate);s[i]=-w*Math.sin(2*Math.PI*carrierHz*i/sampleRate);}
 let clipped=0,energy=0,previous=0,unwrapped=0;
 for(let b=0;b<blocks;b++){let re=0,im=0,power=0;for(let i=0;i<n;i++){const v=samples[b*n+i];if(!Number.isFinite(v))throw Error("Nonfinite sample");if(Math.abs(v)>=.999)clipped++;power+=v*v;re+=v*c[i];im+=v*s[i];}energy+=power;
 const phase0=Math.atan2(im,re)-2*Math.PI*carrierHz*b*n/sampleRate,phase=Math.atan2(Math.sin(phase0),Math.cos(phase0));const delta=b?Math.atan2(Math.sin(phase-previous),Math.cos(phase-previous)):0;unwrapped+=delta;previous=phase;
 const amplitude=4*Math.hypot(re,im)/(n-1),rms=Math.sqrt(power/n);out.push({t:(b+.5)*n/sampleRate,amplitude,phase,unwrapped,delta,rms,carrierFraction:rms>0?Math.min(1,amplitude**2/(2*rms*rms)):0});}
 const med=a=>{const b=[...a].sort((a,b)=>a-b);return b[Math.floor(b.length/2)]??0;};
 const medianAmplitude=med(out.map(p=>p.amplitude)),medianFraction=med(out.map(p=>p.carrierFraction)),rms=Math.sqrt(energy/(n*blocks)),clippedFraction=clipped/(n*blocks);
 const status=medianAmplitude<.0001||medianFraction<.05?"carrier-not-established":clippedFraction>.01?"clipping":"carrier-observed";
 return {schema:"scanit.acoustic.carrier.v1",sampleRate,carrierHz,windowSamples:n,frameRate:sampleRate/n,duration:samples.length/sampleRate,status,medianAmplitude,medianFraction,rms,clippedFraction,frames:out,scope:"Carrier observation only; not Doppler velocity, blood flow or clinical data."};
}

function diagnosticPlan(fs){
 if(!Number.isFinite(fs)||fs<44100||fs>96000)throw Error("Samplingsfrekvens 44,1–96 kHz krävs");
 return [{hz:1000,gain:.02,code:[1,0,1,1,0,0,1]},{hz:3000,gain:.02,code:[1,1,0,0,1,0,1]},{hz:14000,gain:.005,code:[1,0,0,1,1,0,1]},{hz:14000,gain:.005,code:[1,1,0,1,0,0,1]}].map((r,i)=>({...r,block:i+1,start:.35+i*1.12,chip:.12}));
}
function makeDiagnostic(fs){
 const out=new Float32Array(Math.round(fs*5));
 for(const r of diagnosticPlan(fs))for(let j=0;j<r.code.length;j++){if(!r.code[j])continue;const a=Math.round((r.start+j*r.chip)*fs),b=Math.round((r.start+(j+1)*r.chip)*fs);for(let i=a;i<b;i++){const t=(i-a)/fs,w=Math.min(1,t/.012,(b-i)/fs/.012);out[i]=r.gain*w*Math.sin(2*Math.PI*r.hz*t);}}
 return out;
}
function analyzeDiagnostic(data,fs){
 const plan=diagnosticPlan(fs),n=Math.round(fs*.03),hop=Math.round(fs*.01),win=Float64Array.from({length:n},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(n-1))),sum=win.reduce((a,b)=>a+b,0);
 if(data.length<fs*5||data.length>fs*6.1)throw Error("Ogiltig testlängd");
 let clips=0,energy=0,zeros=0;for(const x of data){if(!Number.isFinite(x))throw Error("Ogiltigt sampel");clips+=Math.abs(x)>=.999?1:0;zeros+=x===0?1:0;energy+=x*x;}
 const median=a=>{const b=a.slice().sort((x,y)=>x-y);return b.length?b[Math.floor(b.length/2)]:0;};
 const db=(a,b)=>Math.max(-120,Math.min(120,20*Math.log10(Math.max(a,1e-12)/Math.max(b,1e-12))));
 const correlation=(a,b)=>{const ma=a.reduce((x,y)=>x+y,0)/a.length,mb=b.reduce((x,y)=>x+y,0)/b.length;let xy=0,xx=0,yy=0;for(let i=0;i<a.length;i++){const x=a[i]-ma,y=b[i]-mb;xy+=x*y;xx+=x*x;yy+=y*y;}return xy/Math.sqrt(Math.max(1e-40,xx*yy));};
 const byHz=new Map();
 for(const hz of new Set(plan.map(r=>r.hz))){
 const refs=[hz,hz-200,hz+200].map(h=>({c:Float64Array.from(win,(v,i)=>v*Math.cos(2*Math.PI*h*i/fs)),s:Float64Array.from(win,(v,i)=>v*Math.sin(2*Math.PI*h*i/fs))}));
 const frames=[];for(let off=0;off+n<=data.length;off+=hop){const amps=refs.map(ref=>{let a=0,b=0;for(let i=0;i<n;i++){a+=data[off+i]*ref.c[i];b+=data[off+i]*ref.s[i];}return 2*Math.hypot(a,b)/sum;});frames.push({t:(off+n/2)/fs,a:amps[0],local:Math.max(amps[1],amps[2])});}byHz.set(hz,frames);
 }
 function measure(r,lag){
 const frames=byHz.get(r.hz),groups=r.code.map((_,j)=>frames.filter(f=>f.t>=r.start+j*r.chip+lag+.035&&f.t<=r.start+(j+1)*r.chip+lag-.035));
 const amps=groups.map(g=>median(g.map(f=>f.a))),locals=groups.map(g=>median(g.map(f=>f.local)));
 const on=amps.filter((_,j)=>r.code[j]),off=amps.filter((_,j)=>!r.code[j]),amp=median(on),background=median(off),chipDb=amps.map(a=>db(a,background)),localChipDb=amps.map((a,j)=>db(a,locals[j]));
 const repeatCount=r.code.filter((v,j)=>v&&chipDb[j]>=10&&localChipDb[j]>=10&&amps[j]>=1e-7&&groups[j].length>=3).length;
 const envelopeCorrelation=correlation(amps,r.code),contrastDb=db(amp,background),localDb=median(localChipDb.filter((_,j)=>r.code[j]));
 const detected=repeatCount===4&&envelopeCorrelation>=.75&&clips/data.length<=.005&&groups.every(g=>g.length>=3);
 return {hz:r.hz,block:r.block,amp,background,contrastDb,localDb,repeatCount,envelopeCorrelation,chipDb,localChipDb,detected};
 }
 // Match transitions too. The middle of a flat chip alone cannot resolve timing.
 function timingScore(r,lag) {
   const frames=byHz.get(r.hz).filter(f=>f.t>=r.start+lag-.07&&f.t<r.start+lag+r.code.length*r.chip+.07);
   const expected=frames.map(f=>{
     const x=f.t-r.start-lag,j=Math.floor(x/r.chip);
     return r.code[j]?Math.min(1,(x-j*r.chip)/.012,((j+1)*r.chip-x)/.012):0;
   });
   return correlation(frames.map(f=>f.a),expected);
 }
 const lags=Array.from({length:76},(_,i)=>(i-15)*.01);
 const refs=lags.map(lag=>{const rows=plan.slice(0,2).map(r=>measure(r,lag));return {lag,rows,passed:rows.filter(r=>r.detected).length,score:rows.reduce((v,r,i)=>v+timingScore(plan[i],lag),0)};}).sort((a,b)=>b.passed-a.passed||b.score-a.score);
 const ref=refs[0],referencePassed=ref.passed===2,rows=ref.rows.slice();
 for(const r of plan.slice(2)){if(referencePassed)rows.push(measure(r,ref.lag));else{const best=lags.map(lag=>({lag,row:measure(r,lag)})).sort((a,b)=>b.row.repeatCount-a.row.repeatCount||b.row.envelopeCorrelation-a.row.envelopeCorrelation)[0];rows.push({...best.row,exploratoryLagMs:Math.round(best.lag*1000),detected:false});}}
 // Check a separate 14 kHz window where only the lower-frequency reference is transmitted.
 const sham={hz:14000,block:0,start:plan[0].start,chip:plan[0].chip,code:plan[0].code},shamRow=measure(sham,ref.lag);
 const shamPassed=referencePassed&&!shamRow.detected,highPassed=referencePassed&&shamPassed&&rows.slice(2).every(r=>r.detected);
 return {schema:"scanit.acoustic.diagnostic.v1",sampleRate:fs,duration:data.length/fs,mode:"diagnostic",status:clips/data.length>.005?"clipping":!referencePassed?(ref.passed?"reference-partial":"reference-not-established"):!shamPassed?"control-failed":highPassed?"diagnostic-response-observed":"reference-only",referencePassed,referenceCount:ref.passed,alignmentMs:referencePassed?Math.round(ref.lag*1000):null,bestHz:highPassed?14000:null,shamPassed,shamCorrelation:shamRow.envelopeCorrelation,shamRepeatCount:shamRow.repeatCount,rows,rms:Math.sqrt(energy/data.length),clippedFraction:clips/data.length,zeroFraction:zeros/data.length,anatomicalImaging:false,scope:"Coded tone-envelope correlation with four on chips and three silent chips per block; reference and cross-band control. Experimental, no isolated echo or calibrated SPL."};
}
function diagnosticMini(r){
 const n=x=>Number.isFinite(x)?Math.round(x):"-";
 return "ScanIt 1.4.1 diagnostic\nHz,block,on/off dB,local dB,repeats,ok\n"+r.rows.map(x=>[x.hz,x.block,n(x.contrastDb),n(x.localDb),x.repeatCount+"/4",x.detected?"Y":"N"].join(",")).join("\n")+"\nref="+r.referenceCount+"/2;lag="+(r.alignmentMs??"-")+";best="+(r.bestHz??"-")+";ctrl="+(r.shamPassed?"Y":"N")+";route="+(r.outputRoute??"-")+";heard="+(r.heardReference??"unknown")+";fs="+r.sampleRate+";clip="+Number(r.clippedFraction.toPrecision(2));
}

function pulsePlan(fs){
 if(!Number.isFinite(fs)||fs<44100||fs>96000)throw Error("Samplingsfrekvens 44,1–96 kHz krävs");
 return [1000,12000,14000,16000].map((hz,i)=>({hz,pulses:[.32,.59,.94].map(t=>({start:t+i*1.04,end:t+i*1.04+.13}))}));
}
function makePulseTest(fs){
 const out=new Float32Array(Math.round(fs*5));
 for(const row of pulsePlan(fs))for(const p of row.pulses){const a=Math.round(p.start*fs),b=Math.round(p.end*fs);for(let i=a;i<b;i++){const t=(i-a)/fs,w=Math.min(1,t/.015,(b-i)/fs/.015);out[i]=.005*w*Math.sin(2*Math.PI*row.hz*t);}}
 return out;
}
function analyzePulseTest(data,fs){
 const plan=pulsePlan(fs),n=Math.round(fs*.04),hop=Math.round(fs*.01),win=Float64Array.from({length:n},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(n-1))),sum=win.reduce((a,b)=>a+b,0);
 if(data.length<fs*5||data.length>fs*6.1)throw Error("Ogiltig testlängd");
 let clips=0,energy=0,zeros=0;for(const x of data){if(!Number.isFinite(x))throw Error("Ogiltigt sampel");clips+=Math.abs(x)>=.999?1:0;zeros+=x===0?1:0;energy+=x*x;}
 const median=a=>{const b=a.slice().sort((x,y)=>x-y);return b.length?b[Math.floor(b.length/2)]:0;};
 const db=(a,b)=>Math.max(-120,Math.min(120,20*Math.log10(Math.max(a,1e-12)/Math.max(b,1e-12))));
 const bands=plan.map(p=>{
 const refs=[p.hz,p.hz-150,p.hz+150].map(hz=>({c:Float64Array.from(win,(v,i)=>v*Math.cos(2*Math.PI*hz*i/fs)),s:Float64Array.from(win,(v,i)=>v*Math.sin(2*Math.PI*hz*i/fs))}));
 const frames=[];for(let off=0;off+n<=data.length;off+=hop){const amps=refs.map(ref=>{let a=0,b=0;for(let i=0;i<n;i++){a+=data[off+i]*ref.c[i];b+=data[off+i]*ref.s[i];}return 2*Math.hypot(a,b)/sum;});frames.push({t:(off+n/2)/fs,a:amps[0],local:Math.max(amps[1],amps[2])});}return {...p,frames};
 });
 function measure(row,lag){
 const p=row.pulses,frames=row.frames;
 const on=p.map(q=>frames.filter(x=>x.t>=q.start+lag+.035&&x.t<=q.end+lag-.035));
 const off=frames.filter(x=>!p.some(q=>x.t>=q.start+lag-.05&&x.t<=q.end+lag+.05)&&x.t>=p[0].start+lag-.25&&x.t<=p[2].end+lag+.24);
 const background=median(off.map(x=>x.a)),amps=on.map(g=>median(g.map(x=>x.a))),locals=on.map(g=>median(g.map(x=>x.local)));
 const pulseDb=amps.map(a=>db(a,background)),localPulseDb=amps.map((a,i)=>db(a,locals[i])),amp=median(amps),contrastDb=median(pulseDb),localDb=median(localPulseDb);
 const repeatCount=pulseDb.filter((v,i)=>v>=10&&localPulseDb[i]>=10&&amps[i]>=1e-7&&on[i].length>=3).length;
 return {hz:row.hz,amp,background,contrastDb,localDb,pulseDb,localPulseDb,repeatCount,detected:repeatCount===3&&clips/data.length<=.005};
 }
 function envelopeScore(row,lag){
 const frames=row.frames.filter(x=>x.t>=Math.max(.02,row.pulses[0].start-.22)&&x.t<=row.pulses[2].end+.65);
 let sx=0,sy=0,sxx=0,syy=0,sxy=0;for(const f of frames){const x=f.a,y=row.pulses.some(p=>f.t>=p.start+lag&&f.t<=p.end+lag)?1:0;sx+=x;sy+=y;sxx+=x*x;syy+=y*y;sxy+=x*y;}
 const k=frames.length;return (k*sxy-sx*sy)/Math.sqrt(Math.max(1e-30,(k*sxx-sx*sx)*(k*syy-sy*sy)));
 }
 const lags=Array.from({length:56},(_,i)=>(i-15)*.01);
 const candidates=row=>lags.map(lag=>({lag,row:measure(row,lag),score:envelopeScore(row,lag)})).sort((a,b)=>b.row.repeatCount-a.row.repeatCount||b.score-a.score);
 const ref=candidates(bands[0])[0],referencePassed=ref.row.detected&&ref.score>=.6;
 const rows=bands.map((row,i)=>{
  if(i===0)return {...ref.row,detected:referencePassed,envelopeCorrelation:ref.score};
  if(referencePassed){const m=measure(row,ref.lag),score=envelopeScore(row,ref.lag);return {...m,envelopeCorrelation:score,detected:m.detected&&score>=.6};}
  const best=candidates(row)[0];return {...best.row,envelopeCorrelation:best.score,exploratoryLagMs:Math.round(best.lag*1000),detected:false};
 });
 const eligible=rows.slice(1).filter(r=>r.detected).sort((a,b)=>Math.min(b.contrastDb,b.localDb)-Math.min(a.contrastDb,a.localDb));
 return {schema:"scanit.acoustic.pulse.v1",sampleRate:fs,duration:data.length/fs,mode:"pulse",status:clips/data.length>.005?"clipping":!referencePassed?"reference-not-established":eligible.length?"pulse-response-observed":"reference-only",referencePassed,alignmentMs:referencePassed?Math.round(ref.lag*1000):null,bestHz:eligible[0]?.hz??null,rows,rms:Math.sqrt(energy/data.length),clippedFraction:clips/data.length,zeroFraction:zeros/data.length,anatomicalImaging:false,scope:"Repeated tone envelope screening with reference alignment; not isolated echoes or calibrated acoustic pressure. Thresholds experimental."};
}
function pulseMini(r){
 const n=v=>Number.isFinite(v)?Math.round(v):"-";
 return "ScanIt 1.4.1 pulse\nHz,on/off dB,local dB,repeats,ok\n"+r.rows.map(x=>[x.hz,n(x.contrastDb),n(x.localDb),x.repeatCount+"/3",x.detected?"Y":"N"].join(",")).join("\n")+"\nref="+(r.referencePassed?"Y":"N")+";lagMs="+(r.alignmentMs??"-")+";best="+(r.bestHz??"-")+";fs="+r.sampleRate+";zero="+Number(r.zeroFraction.toPrecision(2))+";clip="+Number(r.clippedFraction.toPrecision(2));
}
function sweepPlan(fs){
 if(!Number.isFinite(fs)||fs<44100||fs>96000)throw Error("Samplingsfrekvens 44,1–96 kHz krävs");
 return [3000,12000,14000,16000,17000,18000,19000,20000,21000,22000].filter(hz=>hz+300<fs/2).map((hz,i)=>({hz,start:.4+i*.43,end:.4+i*.43+.28}));
}
function makeSweep(fs){
 const out=new Float32Array(Math.round(fs*5)),fade=.025;
 for(const p of sweepPlan(fs)){const a=Math.round(p.start*fs),b=Math.round(p.end*fs);for(let i=a;i<b;i++){const t=(i-a)/fs,w=Math.min(1,t/fade,(b-i)/fs/fade);out[i]=.005*w*Math.sin(2*Math.PI*p.hz*t);}}
 return out;
}
function analyzeSweep(data,fs){
 const plan=sweepPlan(fs),n=Math.round(fs*.04),hop=Math.round(fs*.02),w=Float64Array.from({length:n},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(n-1))),sum=w.reduce((a,b)=>a+b,0);
 if(data.length<fs*5||data.length>fs*6.1)throw Error("Ogiltig kalibreringslängd");
 let clips=0,energy=0;for(const x of data){if(!Number.isFinite(x))throw Error("Ogiltigt sampel");clips+=Math.abs(x)>=.999?1:0;energy+=x*x;}
 const median=a=>{const b=a.slice().sort((x,y)=>x-y);return b.length?b[Math.floor(b.length/2)]:0;};
 const db=(a,b)=>Math.max(-120,Math.min(120,20*Math.log10(Math.max(a,1e-12)/Math.max(b,1e-12))));
 const rows=plan.map(p=>{
  const refs=[p.hz,p.hz-150,p.hz+150].map(hz=>({c:Float64Array.from(w,(v,i)=>v*Math.cos(2*Math.PI*hz*i/fs)),s:Float64Array.from(w,(v,i)=>v*Math.sin(2*Math.PI*hz*i/fs))}));
  const frames=[];
  for(let off=0;off+n<=data.length;off+=hop){const t=(off+n/2)/fs;const amps=refs.map(ref=>{let a=0,b=0;for(let i=0;i<n;i++){a+=data[off+i]*ref.c[i];b+=data[off+i]*ref.s[i];}return 2*Math.hypot(a,b)/sum;});frames.push({t,a:amps[0],local:Math.max(amps[1],amps[2])});}
  const on=frames.filter(x=>x.t>=p.start-.12&&x.t<=p.end+.28),off=frames.filter(x=>x.t<p.start-.24||x.t>p.end+.4);
  let best=null;for(let i=1;i<on.length-1;i++){const group=on.slice(i-1,i+2),a=median(group.map(x=>x.a));if(!best||a>best.a)best={a,local:median(group.map(x=>x.local)),t:on[i].t};}
  const amp=best?.a??0,background=median(off.map(x=>x.a)),contrastDb=db(amp,background),localDb=db(amp,best?.local??0);
  const detected=clips/data.length<=.005&&amp>=1e-5&&contrastDb>=10&&localDb>=10;
  return {hz:p.hz,amp,background,contrastDb,localDb,detected,peakTime:best?.t??null};
 });
 const eligible=rows.filter(x=>x.detected).sort((a,b)=>Math.min(b.contrastDb,b.localDb)-Math.min(a.contrastDb,a.localDb)||b.amp-a.amp);
 return {schema:"scanit.acoustic.sweep.v1",sampleRate:fs,duration:data.length/fs,mode:"sweep",status:clips/data.length>.005?"clipping":eligible.length?"frequency-response-observed":"frequency-response-not-established",bestHz:eligible[0]?.hz??null,rows,rms:Math.sqrt(energy/data.length),clippedFraction:clips/data.length,anatomicalImaging:false,scope:"Relative microphone response to timed low-level tones. Screening thresholds are experimental. Direct coupling, playback leakage and reflections are not separated. No calibrated SPL."};
}
function sweepMini(r){
 const n=v=>Number.isFinite(v)?Math.round(v):"-";
 const head="ScanIt 1.4.1 sweep\nHz,on/off dB,local dB,ok\n";
 return head+r.rows.map(x=>[x.hz,n(x.contrastDb),n(x.localDb),x.detected?"Y":"N"].join(",")).join("\n")+"\nbest="+(r.bestHz??"-")+";fs="+r.sampleRate+";clip="+Number(r.clippedFraction.toPrecision(2))+";EC="+(r.trackSettings?.echoCancellation===false?"0":r.trackSettings?.echoCancellation===true?"1":"?");
}
function makeCarrier(fs,seconds=5){
 if(!Number.isFinite(fs)||fs<44100||fs>96000)throw Error("Samplingsfrekvens 44,1–96 kHz krävs");
 const n=Math.round(fs*seconds),out=new Float32Array(n),fade=Math.round(fs*.05);
 for(let i=0;i<n;i++)out[i]=.005*Math.min(1,i/fade,(n-1-i)/fade)*Math.sin(2*Math.PI*21000*i/fs);
 return out;
}
function carrierResult(raw,fs,source,mode){
 const r=analyzeCarrier(raw,fs);
 const frames=r.frames.map(p=>({...p,phaseStepHz:p.delta*r.frameRate/(2*Math.PI)}));
 return {...r,frames,source,mode,rawCoherentRF:false,anatomicalImaging:false,scope:"21 kHz carrier observation and frame-to-frame phase changes. Not blood-flow velocity, isolated echoes or anatomy."};
}
function spectrum(data,fs){
 const n=4096,hop=n/2;if(data.length<n)return null;
 const bands=[[0,500],[500,2000],[2000,8000],[8000,16000],[16000,20000],[20000,22000],[22000,fs/2+1]],p=new Float64Array(n/2+1),w=Float64Array.from({length:n},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(n-1)));let frames=0;
 for(let a=0;a+n<=data.length;a+=hop){const r=new Float64Array(n),im=new Float64Array(n);let mean=0;for(let i=0;i<n;i++)mean+=data[a+i]/n;for(let i=0;i<n;i++)r[i]=(data[a+i]-mean)*w[i];fft(r,im);for(let i=0;i<p.length;i++)p[i]+=(r[i]*r[i]+im[i]*im[i])*(i===0||i===n/2?1:2);frames++}
 const total=p.reduce((a,b)=>a+b,0),binHz=fs/n,k=Math.round(21000/binHz),near=[];for(let i=1;i<p.length;i++)if(Math.abs(i*binHz-21000)<300&&Math.abs(i*binHz-21000)>35)near.push(p[i]);near.sort((a,b)=>a-b);const noise=near[Math.floor(near.length/2)]||0;
 return {method:"Welch-style Hann window, 50% overlap, mean removed, relative bin energy",binHz,segments:frames,bands:bands.filter(([a,b])=>b>a&&a<fs/2).map(([a,b])=>{let e=0;for(let i=0;i<p.length;i++)if(i*binHz>=a&&i*binHz<b)e+=p[i];return {fromHz:a,toHz:Math.min(b,fs/2),percent:total?100*e/total:0}}),carrierBinAboveLocalMedianDb:noise>0&&p[k]>0?10*Math.log10(p[k]/noise):null,scope:"Relative recorded spectrum; not calibrated SPL or proof of acoustic transmission."};
}
const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function float32Base64(samples){const bytes=new Uint8Array(samples.length*4),d=new DataView(bytes.buffer);for(let i=0;i<samples.length;i++){if(!Number.isFinite(samples[i]))throw Error("Ogiltigt sampel");d.setFloat32(i*4,samples[i],true)}const out=[];let chunk="";for(let i=0;i<bytes.length;i+=3){const a=bytes[i],b=bytes[i+1]||0,c=bytes[i+2]||0;chunk+=alphabet[a>>2]+alphabet[((a&3)<<4)|(b>>4)]+(i+1<bytes.length?alphabet[((b&15)<<2)|(c>>6)]:"=")+(i+2<bytes.length?alphabet[c&63]:"=");if(chunk.length>=16384){out.push(chunk);chunk=""}}out.push(chunk);return out.join("")}
function captureRecord(analysis,samples,fs){return {analysis,rawAudio:{encoding:"base64",sampleFormat:"float32-le",channels:1,sampleRate:fs,sampleCount:samples.length,byteLength:samples.length*4,data:float32Base64(samples)}}}
function buildBundle(records,controls,targets,comparison){return {schema:"scanit.acoustic.bundle.v1",appVersion:"1.4.1",exportedAt:new Date().toISOString(),captures:records,comparison:{controlIds:controls.map(x=>x.captureId),targetIds:targets.map(x=>x.captureId),result:comparison},scope:"Research-only recorded audio and analysis. No medical or anatomical conclusions."}}

function wav(data,fs){const b=new ArrayBuffer(44+data.length*2),d=new DataView(b);const s=(o,v)=>{for(let k=0;k<v.length;k++)d.setUint8(o+k,v.charCodeAt(k))};s(0,"RIFF");d.setUint32(4,b.byteLength-8,true);s(8,"WAVE");s(12,"fmt ");d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,fs,true);d.setUint32(28,fs*2,true);d.setUint16(32,2,true);d.setUint16(34,16,true);s(36,"data");d.setUint32(40,data.length*2,true);for(let k=0;k<data.length;k++)d.setInt16(44+k*2,Math.round(Math.max(-1,Math.min(1,data[k]))*32767),true);return new Blob([b],{type:"audio/wav"})}

function compact(result){
 const r=result||{},out={};
 const keys=["schema","captureId","timestamp","mode","source","sampleRate","carrierHz","windowSamples","frameRate","duration","periodSamples","status","medianAmplitude","medianFraction","rms","clippedFraction","peakLagSamples","peakToMedian","peakAmplitude","phaseInterpretationAllowed","burstCount","requiredBursts","expectedBursts","playbackEnded","inputEngine"];
 const scalar=v=>typeof v==="number"?(Number.isFinite(v)?Number(v.toPrecision(6)):null):typeof v==="boolean"?v:typeof v==="string"?v.slice(0,100):null;
 for(const k of keys)if(r[k]!=null)out[k]=scalar(r[k]);
 if(r.frames!=null)out.frameCount=scalar(Array.isArray(r.frames)?r.frames.length:r.frames);
 for(const [key,allowed] of [["trackSettings",["sampleRate","channelCount","echoCancellation","noiseSuppression","autoGainControl"]],["signal",["carrierHz","startHz","endHz","durationMs","periodMs","digitalGain","durationSeconds"]]]){
  if(r[key])out[key]=Object.fromEntries(allowed.filter(k=>r[key][k]!=null).map(k=>[k,scalar(r[key][k])]));
 }
 if(r.spectrum){const p=r.spectrum;out.spectrum={binHz:scalar(p.binHz),segments:scalar(p.segments),carrierBinAboveLocalMedianDb:scalar(p.carrierBinAboveLocalMedianDb),bandsHzPercent:(p.bands||[]).slice(0,7).map(b=>[scalar(b.fromHz),scalar(b.toHz),scalar(b.percent)])};}
 return out;
}
function tinyReport(items,session=false){
 if(!session&&items.length===1&&(items[0].analysis||items[0]).mode==="diagnostic"){const value=diagnosticMini(items[0].analysis||items[0]);if(value.length>500)throw Error("Rapporten överskrider kopieringsgränsen.");return value;}
 if(!session&&items.length===1&&(items[0].analysis||items[0]).mode==="pulse"){const value=pulseMini(items[0].analysis||items[0]);if(value.length>500)throw Error("Rapporten överskrider kopieringsgränsen.");return value;}
 if(!session&&items.length===1&&(items[0].analysis||items[0]).mode==="sweep"){const value=sweepMini(items[0].analysis||items[0]);if(value.length>500)throw Error("Rapporten överskrider kopieringsgränsen.");return value;}
 const num=(v,n=2)=>Number.isFinite(v)?Number(v.toPrecision(n)).toString():"-";
 const code=s=>({"carrier-observed":"Y","carrier-not-established":"N","clipping":"C","periodic-probe-observed":"Y","probe-not-established":"N"})[s]||"?";
 const rows=items.slice(-12).map(x=>{
 const r=x.analysis||x;if(r.mode==="diagnostic")return ["D",r.bestHz??"-",r.bestHz?"Y":"N","-","-","-","-"].join(",");if(r.mode==="pulse")return ["U",r.bestHz??"-",r.bestHz?"Y":"N","-","-","-","-"].join(",");if(r.mode==="sweep")return ["S",r.bestHz??"-",r.bestHz?"Y":"N","-","-","-","-"].join(",");const mode=r.mode==="chirp"?"H":r.mode==="passive"?"P":r.mode==="replay"?"R":"T";
 return [mode,r.signal?.carrierHz??r.carrierHz??(mode==="H"?"16-20k":"-"),code(r.status),num(r.medianAmplitude??r.peakAmplitude),num(r.medianFraction??r.peakToMedian),num(r.spectrum?.carrierBinAboveLocalMedianDb),num(r.clippedFraction)].join(",");
 });
 let out="ScanIt 1.4.1 "+(session?"session":"latest")+"\nmode,Hz,ok,amp,frac/ratio,dB,clip\n"+rows.join("\n");
 if(!session&&items.length===1){const r=items[0].analysis||items[0];out+="\nfs="+num(r.sampleRate,6)+";s="+num(r.duration,3)+";rms="+num(r.rms,3)+";EC="+(r.trackSettings?.echoCancellation===false?"0":r.trackSettings?.echoCancellation===true?"1":"?");}
 if(out.length>500&&session){out="ScanIt 1.4.1 session\nmode,Hz,ok,amp,frac/ratio\n"+rows.map(row=>row.split(",").slice(0,5).join(",")).join("\n");}
 if(out.length>500)throw Error("Rapporten är för stor. Kopiera senaste mätningen eller spara filen.");
 return out;
}

function makeTestDocument(record){
 const a=record.analysis;
 if(!a||!["diagnostic","pulse","sweep","carrier","chirp"].includes(a.mode)||a.source!=="live-browser-microphone"||!/^[a-f0-9-]{36}$/i.test(a.captureId)||!Number.isFinite(Date.parse(a.timestamp)))throw Error("Endast aktiva tekniska bänktester får sparas.");
 const analysis={mode:a.mode,status:["diagnostic-response-observed","control-failed","reference-partial","pulse-response-observed","reference-only","reference-not-established","frequency-response-observed","frequency-response-not-established","carrier-observed","carrier-not-established","periodic-probe-observed","probe-not-established","clipping"].includes(a.status)?a.status:"unknown"};
 for(const k of ["sampleRate","duration","carrierHz","bestHz","medianAmplitude","medianFraction","rms","clippedFraction","peakLagSamples","peakToMedian","peakAmplitude","periodSamples","frameRate","windowSamples","alignmentMs","zeroFraction","referenceCount","shamCorrelation","shamRepeatCount","mediaStartedMs","captureLeadMs","expectedBursts","requiredBursts","burstCount","trimmedMs"])if(Number.isFinite(a[k]))analysis[k]=a[k];
 if(typeof a.referencePassed==="boolean")analysis.referencePassed=a.referencePassed;
 for(const k of ["shamPassed","playbackEnded","mediaPlayResolved"])if(typeof a[k]==="boolean")analysis[k]=a[k];
 if(["unknown","yes","no","unsure"].includes(a.heardReference))analysis.heardReference=a.heardReference;
 if(["unknown","yes","no","unsure"].includes(a.speakerOnlyHeard))analysis.speakerOnlyHeard=a.speakerOnlyHeard;
 if(["auto","playback","play-and-record","record","ambient","transient","transient-solo","unsupported"].includes(a.audioSessionType))analysis.audioSessionType=a.audioSessionType;
 if(["media","webaudio"].includes(a.outputRoute))analysis.outputRoute=a.outputRoute;
 if(a.bestHz===null)analysis.bestHz=null;
 if(["worklet","legacy"].includes(a.inputEngine))analysis.inputEngine=a.inputEngine;
 analysis.processingOffConfirmed=processingOff(a.trackSettings);
 analysis.anatomicalImaging=false;
 if(Array.isArray(a.rows))analysis.rows=a.rows.slice(0,20).map(r=>{const out={};for(const k of ["hz","amp","background","contrastDb","localDb","peakTime","repeatCount","exploratoryLagMs","envelopeCorrelation","block"])if(Number.isFinite(r[k]))out[k]=r[k];for(const k of ["pulseDb","localPulseDb"])if(Array.isArray(r[k]))out[k]=r[k].slice(0,3).filter(Number.isFinite);for(const k of ["chipDb","localChipDb"])if(Array.isArray(r[k]))out[k]=r[k].slice(0,7).filter(Number.isFinite);out.detected=r.detected===true;return out;});
 if(a.trackSettings){analysis.trackSettings={};for(const k of ["sampleRate","channelCount","echoCancellation","noiseSuppression","autoGainControl"])if(typeof a.trackSettings[k]==="boolean"||Number.isFinite(a.trackSettings[k]))analysis.trackSettings[k]=a.trackSettings[k];}
 if(a.signal){analysis.signal={};for(const k of ["carrierHz","startHz","endHz","durationMs","periodMs","digitalGain","durationSeconds","referenceGain","highFrequencyGain"])if(Number.isFinite(a.signal[k]))analysis.signal[k]=a.signal[k];}
 if(a.mode==="diagnostic"&&a.signal){analysis.signal.tones=diagnosticPlan(a.sampleRate);}
 if(a.spectrum){analysis.spectrum={};if(Number.isFinite(a.spectrum.carrierBinAboveLocalMedianDb))analysis.spectrum.carrierBinAboveLocalMedianDb=a.spectrum.carrierBinAboveLocalMedianDb;if(Array.isArray(a.spectrum.bands))analysis.spectrum.bands=a.spectrum.bands.slice(0,10).map(b=>Object.fromEntries(["fromHz","toHz","percent"].filter(k=>Number.isFinite(b[k])).map(k=>[k,b[k]])));}
 return {schema:"scanit.bench-test.v2",appVersion:"1.4.1",captureId:a.captureId,timestamp:new Date(a.timestamp).toISOString(),rawAudioIncluded:false,analysis};
}

// Phase modulation is a property of the received tone. Its physical source is unknown.
// The optional synchronized disturbance is only available in controlled fixtures.
// Never train the canceller on the measured signal as its own reference.
function phaseExperiment(r,disturbance=null) {
  if(r.status!=="carrier-observed"||r.frames.length<100)return null;
  const frames=r.frames,rate=r.frameRate;
  if(disturbance && (disturbance.length!==frames.length||!disturbance.every(Number.isFinite)))throw Error("Ogiltig störreferens");
  const clean=[],mask=[],weights=[0,0,0,0];
  let origin=0;
  for(let i=0;i<frames.length;i++){
    const f=frames[i];
    const valid=f.carrierFraction>=.05 && f.amplitude>=Math.max(.0001,.15*r.medianAmplitude) && Math.abs(f.delta)<Math.PI*.75;
    mask.push(valid);
    if(!valid||!mask[i-1])origin=f.unwrapped;
    const value=f.unwrapped-origin;
    if(!valid){clean.push(null);continue}
    let estimate=0;
    if(disturbance){
      const x=disturbance[i],prev=disturbance[i-1]??0;
      const features=[x,prev,x*x-.5,x*x*x];
      // Train on changes to reject the arbitrary initial phase and slow drift.
      if(mask[i-1]){
        const older=disturbance[i-2]??0;
        const change=[x-prev,prev-older,x*x-prev*prev,x*x*x-prev*prev*prev];
        let norm=.01,predicted=0;
        for(let j=0;j<weights.length;j++){predicted+=weights[j]*change[j];norm+=change[j]**2}
        const step=.08*(f.delta-predicted)/norm;
        for(let j=0;j<weights.length;j++)weights[j]+=step*change[j];
      }
      for(let j=0;j<weights.length;j++)estimate+=weights[j]*features[j];
    }
    clean.push(value-estimate);
  }
  // Estimate slow phase drift only inside contiguous usable regions.
  const radius=Math.round(rate*.4), residual=new Array(clean.length).fill(null);
  let usable=0;
  for(let i=radius;i<clean.length-radius;i++){
    let sum=0,count=0;
    for(let j=i-radius;j<=i+radius;j++){
      if(clean[j]===null)break;
      sum+=clean[j];count++;
    }
    if(count!==2*radius+1)continue;
    residual[i]=clean[i]-sum/count;
    usable++;
  }
  // Centered seven-frame least-squares slope. Keep gaps and unsupported edges empty.
  const shiftHz=residual.map((v,i)=>{
    if(v===null||i<3||i+3>=residual.length)return null;
    let slope=0;
    for(let k=-3;k<=3;k++){
      if(residual[i+k]===null)return null;
      slope+=k*residual[i+k];
    }
    return slope*rate/(28*2*Math.PI);
  });
  return {method:"continuous-phase / centered local trend",referenceFilter:disturbance?"normalized LMS, external fixture":"none",
    validFrames:usable,frameRate:rate,windowFrames:2*radius+1,residualRadians:residual,shiftHz,
    scope:"Experimental phase residual and apparent frequency change. No velocity, flow, anatomy or clinical interpretation."};
}
function simulatedTrain(fs,count,delay=0,reflection=0){
  const q=probe(fs),data=new Float32Array(Math.round(fs*5.5));
  for(let j=0;j<count;j++){
    const start=Math.round(fs*.1)+j*q.period;
    for(let i=0;i<q.samples.length;i++){
      const v=.005*q.samples[i];
      data[start+i]+=v;
      if(reflection)data[start+i+Math.round(fs*delay)]+=v*reflection;
    }
  }
  return data;
}
function phaseFixture(fs=48000){
  const data=new Float32Array(fs*10),w=2*Math.PI;
  for(let i=0;i<data.length;i++){
    const t=i/fs,noise=Math.sin(w*7*t);
    const target=.06*Math.sin(w*1.25*t);
    data[i]=.01*Math.sin(w*21000*t+target+.18*noise+.035*(noise*noise-.5)+.003*t);
  }
  const tone=carrierResult(data,fs,"synthetic","fixture");
  const reference=tone.frames.map(f=>Math.sin(w*7*f.t));
  const raw=phaseExperiment(tone),filtered=phaseExperiment(tone,reference);
  let before=0,after=0,n=0,shiftError=0;
  for(let i=1;i<tone.frames.length;i++){
    const t=tone.frames[i].t;
    if(t<4||filtered.shiftHz[i]===null||raw.residualRadians[i]===null)continue;
    const expected=.06*Math.sin(w*1.25*t);
    before+=(raw.residualRadians[i]-expected)**2;
    after+=(filtered.residualRadians[i]-expected)**2;
    const expectedShift=.06*1.25*Math.cos(w*1.25*t);
    shiftError+=(filtered.shiftHz[i]-expectedShift)**2;
    n++;
  }
  return {n,before:Math.sqrt(before/n),after:Math.sqrt(after/n),shiftErrorHz:Math.sqrt(shiftError/n)};
}
function runBenchChecks(){
  const fs=48000,signal=makeDiagnostic(fs),yes=analyzeDiagnostic(signal,fs);
  const silence=analyzeDiagnostic(new Float32Array(fs*5),fs);
  const one=analyze(simulatedTrain(fs,1),fs),many=analyze(simulatedTrain(fs,40),fs);
  const phase=phaseFixture();
  return [
    {name:"Två referenser och 14 kHz",ok:yes.referenceCount===2&&yes.bestHz===14000},
    {name:"Tystnad avvisas",ok:!silence.referencePassed&&!silence.bestHz},
    {name:"Ensamt svep avvisas",ok:one.status==="probe-not-established"},
    {name:"40 återkommande svep",ok:many.burstCount===40&&many.status==="periodic-probe-observed"},
    {name:"Känd fasmodulering med separat störreferens",ok:phase.n>200&&phase.after<.025&&phase.after<.3*phase.before&&phase.shiftErrorHz<.03}
  ];
}
