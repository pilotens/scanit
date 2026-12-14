// Independent generic WAV and windowed complex demodulation implementation. No upstream code copied.
function decodeWav(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<44||bytes.length>32*1024*1024)throw Error("Invalid WAV size");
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
export {decodeWav,analyzeCarrier};
