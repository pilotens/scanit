import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
const read=p=>readFileSync(new URL('../public/'+p,import.meta.url),'utf8');
const dsp=read("acoustic-dsp.js"),ui=read("acoustic-lab.js"),html=read("acoustic-mvp.html"),worklet=read("scanit-input.js");
let count=0;
function verify(v,name){assert.ok(v,name);count++}

const D=Function(dsp+";return {probe,analyze,compareBench,decodeWav,diagnosticPlan,makeDiagnostic,analyzeDiagnostic,makePulseTest,analyzePulseTest,makeSweep,analyzeSweep,makeCarrier,carrierResult,simulatedTrain,phaseFixture,phaseExperiment,MAX_WAV_BYTES,runBenchChecks}")();
const fs=48000;
for(const c of D.runBenchChecks())verify(c.ok,c.name);
for(const rate of [44100,48000]){
  const gen=D.makeDiagnostic(rate),data=new Float32Array(Math.round(rate*5.55));
  data.set(gen,Math.round(rate*.1));
  const result=D.analyzeDiagnostic(data,rate);
  verify(result.bestHz===14000&&result.referenceCount===2&&Math.abs(result.alignmentMs-100)<=10,"known delay "+rate);
  const clipped=data.slice();clipped.fill(1,0,Math.round(rate*.12));
  verify(D.analyzeDiagnostic(clipped,rate).status==="clipping","reject clipping");
  const control=data.slice();
  for(let i=0;i<Math.round(rate*1.35);i++)if(data[i]!==0)control[i]+=.003*Math.cos(2*Math.PI*14000*i/rate);
  verify(D.analyzeDiagnostic(control,rate).status==="control-failed","coded cross-band control");
  const partial=data.slice();partial.fill(0,0,Math.round(rate*1.4));
  const fail=D.analyzeDiagnostic(partial,rate);
  verify(fail.referenceCount===1&&!fail.referencePassed&&!fail.bestHz,"both references required");
}
const pulse=D.analyzePulseTest(D.makePulseTest(fs),fs);
verify(pulse.referencePassed && pulse.bestHz,"pulses");
verify(D.analyzeSweep(D.makeSweep(fs),fs).rows.every(row=>row.detected),"entire audible sweep");
const flat=D.carrierResult(D.makeCarrier(fs),fs,"fixture","carrier");
verify(flat.status==="carrier-observed","21 kHz");
const nulls=D.phaseExperiment(flat);
verify(nulls.validFrames>100&&nulls.shiftHz.filter(Number.isFinite).every(v=>Math.abs(v)<.001),"constant carrier does not invent a shift");
const one=D.analyze(D.simulatedTrain(fs,1),fs);
const many=D.analyze(D.simulatedTrain(fs,40),fs),echo=D.analyze(D.simulatedTrain(fs,40,.004,.25),fs);
function batch(sample,first,processing=false){
  return Array.from({length:3},(_,i)=>({...sample,source:"live-browser-microphone",mode:"chirp",
    captureId:"test"+(first+i),playbackEnded:true,inputEngine:"worklet",
    signal:{startHz:16000,endHz:20000,durationMs:20,periodMs:125,digitalGain:.005},
    trackSettings:{sampleRate:fs,noiseSuppression:processing,autoGainControl:false,echoCancellation:false}}));
}
const a=batch(many,0),b=batch(echo,3);
verify(D.compareBench(a,batch(many,3)).status==="no-repeatable-change-established","unchanged control");
verify(D.compareBench(a,batch(one,3)).status==="insufficient-evidence","no single burst comparison");
verify(D.compareBench(a,batch(echo,0)).status==="insufficient-evidence","duplicate identifiers");
verify(D.compareBench(batch(many,0,null),batch(echo,3,null)).status==="insufficient-evidence","unknown processing");
const pair=D.compareBench(a,b);
verify(pair.status==="repeatable-response-change"&&Math.abs(pair.candidate.relativeLagMs-4)<.2,"known relative delay");
const fixtureLength=3962148;
const buf=new Uint8Array(fixtureLength),dv=new DataView(buf.buffer);
for(const [offset,str] of [[0,"RIFF"],[8,"WAVEfmt "],[36,"data"]]){
 for(let i=0;i<str.length;i++)buf[offset+i]=str.charCodeAt(i);
}
for(const [offset,num] of [[4,fixtureLength-8],[16,16],[24,fs],[28,2*fs],[40,fixtureLength-44]])dv.setUint32(offset,num,true);
for(const [offset,num] of [[20,1],[22,1],[32,2],[34,16]])dv.setUint16(offset,num,true);
verify(D.MAX_WAV_BYTES>=fixtureLength&&D.decodeWav(buf).samples.length===1981052,"original-sized WAV");
let invalid=false;try{D.decodeWav(buf.subarray(0,50))}catch{invalid=true}
verify(invalid,"truncated PCM rejected");
for(const [,id] of ui.matchAll(/\$\("([^"]+)"\)/g))verify(html.includes('id="'+id+'"'),"missing UI control "+id);
const messages=[];
let registered;
const current={frame:0};
Function("AudioWorkletProcessor","registerProcessor","current",worklet.replaceAll("currentFrame","current.frame"))(
 class {constructor(){this.port={postMessage:msg=>messages.push(msg)}}},
 (name,ctor)=>{if(name==="scanit-input")registered=new ctor()},current
);
const silent=new Float32Array(128),mic=new Float32Array(128).fill(.01);
function processFrame(){registered.process([[mic]],[[silent]]);current.frame+=128}
processFrame();verify(messages.length===0,"no audio before arming");
registered.port.onmessage({data:"record"});
for(let n=0;n<32;n++)processFrame();
verify(messages.length===2&&messages[0].at===128&&messages[1].at===2176&&messages[0].samples.length===2048,"contiguous samples");
verify(silent.every(x=>x===0),"no microphone feedback");

async function scenario(route,attempt){
 const elements={},timers=new Map(),storage=new Map(),events={};let uid=0,time=0;
 const draw={clearRect(){},fillRect(){},fillText(){},beginPath(){},moveTo(){},lineTo(){},stroke(){}};
 for(const [,key] of html.matchAll(/id="(\w+)"/g))elements[key]={disabled:false,value:"",dataset:{},style:{},width:760,height:210,getContext(){return draw},focus(){},scrollIntoView(){}};
 const get=id=>elements[id];
 const key="scanit.latest.bench.v2";
 const prior={schema:"scanit.bench-test.v2",appVersion:"1.1",captureId:"previous",timestamp:"2000-01-01T10:00:00Z",analysis:{mode:"diagnostic",heardReference:"no"},rawAudioIncluded:false};
 storage.set(key,JSON.stringify(prior));
 const localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
 let trackStops=0,processor,media,output,requestResolve;
 const node=()=>({connect(){},disconnect(){},stop(){},start(){}});
 class Context{
   constructor(){this.sampleRate=48000;this.state="running";this.currentTime=0;if(attempt!=="legacy")this.audioWorklet={async addModule(){}}}
   async resume(){} async close(){this.state="closed"}
   createBuffer(_,n){let samples=new Float32Array(n);return {getChannelData:()=>samples}}
   createMediaStreamSource(){return node()}
   createBufferSource(){return output=node()}
   createGain(){return {...node(),gain:{value:1}}}
   createScriptProcessor(){return processor=node()}
 }
 class Worklet{constructor(){processor=this;this.port={postMessage(){},close(){}}}connect(){}disconnect(){}}
 const track={getSettings:()=>({sampleRate:48000,echoCancellation:false}),stop(){trackStops++}};
 const stream={getTracks:()=>[track],getAudioTracks:()=>[track]};
 const window={AudioContext:Context,AudioWorkletNode:Worklet,isSecureContext:true,addEventListener(k,f){events[k]=f}};
 const document={body:{appendChild(){}},getElementById:get,addEventListener(k,f){events[k]=f},createElement(tag){
   if(tag==="audio")return media={remove(){},pause(){},removeAttribute(){},setAttribute(){},load(){},async play(){
      if(attempt==="blocked")throw Error("blocked");if(attempt!=="never")this.onplaying?.();
   }};return {};
 }};
 const navigator={mediaDevices:{getUserMedia(){
   if(attempt==="late")return new Promise(resolve=>requestResolve=resolve);
   return Promise.resolve(stream)
 }},audioSession:{type:"auto"}};
 const params={localStorage,window,document,navigator,URL:{createObjectURL:()=>"stub",revokeObjectURL(){}},
  setTimeout:(fn,ms)=>{timers.set(++uid,{ms,fn});return uid},clearTimeout:id=>timers.delete(id),
  performance:{now:()=>time},crypto:{randomUUID:()=>"abcdefab-0123-4567-abcd-0123456789ab"},
  Blob:class {constructor(b){this.bytes=b[0]}},File:class{constructor(b,name){this.data=b[0];this.name=name}}};
 get("mode").value="diagnostic";get("outputRoute").value=route;get("ok").checked=true;
 const app=Function(...Object.keys(params),dsp+"\n"+ui+"\n;return {session:()=>session,records:()=>records,current:currentTest,generate:makeDiagnostic};")(...Object.values(params));
 verify(get("shareTest").disabled&&get("heardReference").disabled,"previous results are read only");
 const request=get("start").onclick();
 await Promise.resolve();await Promise.resolve();
 if(attempt==="late"){get("stop").onclick();requestResolve(stream)}
 await request;
 if(app.session()){
   for(const at of [0,4096,6144,8192]){
     const warm=new Float32Array(2048);
     if(processor.port)processor.port.onmessage({data:{samples:warm,at}});
     else processor.onaudioprocess({inputBuffer:{getChannelData:()=>warm},outputBuffer:{getChannelData:()=>warm}});
   }
   if(processor.port){
     verify(app.session().warming&&!app.session().recording,"startup discontinuity delays output");
     processor.port.onmessage({data:{samples:new Float32Array(2048),at:10240}});
   }
 }
 if(route==="media"&&app.session())get("playMedia").onclick();
 await Promise.resolve();await Promise.resolve();
 if(attempt==="pagehide")events.pagehide();
 if(attempt==="mute")track.onmute();
 if(app.session()){
   const signal=new Float32Array(129*2048);
   if(attempt!=="silence")signal.set(app.generate(48000),4800);
   for(let i=0;i<129&&app.session();i++){
     const block=signal.subarray(i*2048,(i+1)*2048);
     if(processor.port)processor.port.onmessage({data:{samples:block,at:i*2048+(attempt==="gap"&&i===5?128:0)}});
     else processor.onaudioprocess({inputBuffer:{getChannelData:()=>block},outputBuffer:{getChannelData:()=>new Float32Array(2048)}});
   }
   if(app.session()){
     if(!["missingEnd","never"].includes(attempt))(media||output).onended();
     const ms=attempt==="never"?8500:5500;time=ms;
     [...timers.values()].find(t=>t.ms===ms).fn();
   }
 }
 verify(!app.session()&&trackStops===1,route+" "+attempt+" releases stream");
 const ok=["ended","legacy","silence"].includes(attempt);
 verify(app.records().length===(ok?1:0),route+" "+attempt+" record count");
 verify(get("shareTest").disabled===!ok&&get("downloadTest").disabled===!ok,route+" "+attempt+" sharing");
 get("heardReference").value="yes";get("heardReference").onchange();
 const stored=JSON.parse(storage.get(key));
 if(!ok){
   verify(stored.captureId==="previous"&&stored.analysis.heardReference==="no","no stale mutation");
 }else{
   verify(stored.captureId!=="previous"&&!stored.rawAudioIncluded&&!JSON.stringify(stored).includes("rawAudio\""),"metrics-only file");
   verify(stored.analysis.playbackEnded&&stored.analysis.outputRoute===route,"playback evidence");
   verify(stored.analysis.bestHz===(attempt==="silence"?null:14000),"reference verdict");
   verify(stored.analysis.inputEngine===(attempt==="legacy"?"legacy":"worklet"),"capture engine");
 }
}
for(const [route,names] of [["media",["blocked","never","missingEnd","ended","pagehide"]],["webaudio",["missingEnd","ended","silence","gap","late","mute","legacy"]]]){
 for(const name of names)await scenario(route,name);
}
console.log("ScanIt acoustic regression checks passed",count);
