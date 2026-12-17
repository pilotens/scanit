"use strict";
const $=id=>document.getElementById(id);
const start=$("start"),stop=$("stop"),labStatus=$("status");
const TEST_KEY="scanit.latest.bench.v2";
const SESSION_BYTES=28*1024*1024;
let session=null,raw=null,rate=0,last=null,latestTest=null,records=[],speakerObservation="unknown";
let importToken=0,reading=false,saved=null,storageBlocked=false;
function message(value,error=false){
  labStatus.textContent=value;
  labStatus.dataset.error=String(error);
}
function reportError(error){
  if(error?.name==="NotAllowedError")return "Åtkomst eller uppspelning nekades. Kontrollera webbplatsens behörigheter.";
  return error?.message||"Kunde inte slutföra testet.";
}
function usedBytes(){return records.reduce((sum,r)=>sum+r.rawAudio.byteLength,0)}
function currentTest(){
  return !session && !reading && latestTest && last && latestTest.captureId===last.captureId ? latestTest : null;
}
function showTest(note){
  const valid=currentTest();
  const observation=valid?.analysis.mode==="diagnostic";
  $("testHeading").textContent=valid?"Aktuell testfil":"Sparade testvärden";
  $("heardReference").disabled=!observation;
  $("observation").hidden=!observation;
  $("heardReference").value=observation?valid.analysis.heardReference:"unknown";
  $("downloadTest").disabled=$("shareTest").disabled=!valid;
  $("eraseTest").disabled=!!session||reading||!(valid||saved||storageBlocked);
  $("oldTest").hidden=!!valid||!saved;
  $("previousFile").disabled=!!session||reading||!saved||!!valid;
  $("testStatus").textContent=note||(valid?"Version "+valid.appVersion+" · "+new Date(valid.timestamp).toLocaleString("sv-SE")+(storageBlocked?" · endast i minnet":" · sparad lokalt"):
    saved?"Tidigare test finns. Det hör inte till det aktuella försöket.":"Ingen aktuell testfil.");
  $("previousLabel").textContent=saved?"Tidigare test "+new Date(saved.timestamp).toLocaleString("sv-SE")+" · version "+saved.appVersion:"";
}
function refreshStart(){
  const busy=!!session||reading,mode=$("mode").value,diag=mode==="diagnostic";
  const full=records.length>=12||usedBytes()+2400000>SESSION_BYTES;
  $("ok").disabled=busy;
  $("outputRoute").disabled=busy||!diag;
  $("routeChoice").hidden=!diag;
  $("speakerTest").disabled=busy||!$("ok").checked;
  $("speakerHeard").disabled=busy||!speakerDone;
  $("selfTest").disabled=busy;
  start.disabled=busy||full||(mode!=="passive"&&!$("ok").checked);
  start.hidden=!!session;
  start.textContent=full?"Exportera och rensa sessionen":diag&&$("outputRoute").value==="media"?"Aktivera mikrofonen":"Starta mätning · 5,5 s";
  $("mode").disabled=busy;
  $("import").disabled=busy||records.length>=12;
  stop.disabled=stop.hidden=!session;
  $("progress").hidden=!session?.recording;
  $("clearAll").disabled=busy||!records.length;
  $("bundle").disabled=$("copyAll").disabled=busy||!records.length;
  $("testBundle").disabled=busy||!records.some(r=>r.test);
  $("copyLatest").disabled=$("json").disabled=$("wav").disabled=busy||!last;
  $("otherRoute").hidden=busy||last?.mode!=="diagnostic";
  $("bundleInfo").textContent=records.length+" av 12 mätningar · "+(usedBytes()/1048576).toFixed(1)+" MiB råljud i minnet.";
  $("instructions").textContent=mode==="passive"?"Spelar in omgivningen i 5,5 sekunder utan uppspelning.":
    diag?($("outputRoute").value==="media"?"Tryck först för mikrofonen och sedan för att spela WAV-filen.":"Web Audio spelar automatiskt efter mikrofonstart.")+
      " Båda metoderna använder samma kodade testtoner.":"Testet använder hörbara eller högfrekventa toner. Behåll låg systemvolym.";
  showTest();refreshComparison();
}
function resetResult(){
  last=null;latestTest=null;raw=null;rate=0;
  $("result").hidden=true;
  $("miniPreview").hidden=true;$("miniPreview").value="";
  for(const key of ["report","bandReport","verdict","plotLabel","routeInfo","ab"])$(key).textContent="";
  $("plot").getContext("2d").clearRect(0,0,760,210);
  $("progress").value=0;
  showTest();refreshComparison();
}
$("ok").onchange=refreshStart;
$("mode").onchange=refreshStart;
$("outputRoute").onchange=refreshStart;
function download(name,blob){const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
$("json").onclick=()=>last&&download("scanit-acoustic-bench.json",new Blob([JSON.stringify(last)],{type:"application/json"}));$("wav").onclick=()=>raw&&download("scanit-acoustic-bench.wav",wav(raw,rate));
function drawCarrier(result){const c=$("plot"),g=c.getContext("2d");g.clearRect(0,0,c.width,c.height);$("plotLabel").textContent="Tid (0–"+result.duration.toFixed(1)+" s). Turkos: amplitud. Orange: fassteg i Hz (ej blodflödeshastighet).";for(const [key,color,mid] of [["amplitude","#8ad9ce",.48],["phaseStepHz","#e8ae68",.75]]){const a=result.frames.map(x=>x[key]);const m=Math.max(1e-8,...a.map(Math.abs));g.strokeStyle=color;g.beginPath();for(let x=0;x<c.width;x++){const i=Math.min(a.length-1,Math.floor(x*a.length/c.width));const y=c.height*mid-c.height*.20*a[i]/m;x?g.lineTo(x,y):g.moveTo(x,y)}g.stroke()}}function draw(result){$("plotLabel").textContent="Relativ tidsfördröjning. Turkos: genomsnittlig respons. Orange: variation." ;const c=$("plot"),g=c.getContext("2d");g.clearRect(0,0,c.width,c.height);const m=Math.max(...result.mean,...result.variation,1e-8);for(const [arr,color] of [[result.mean,"#8ad9ce"],[result.variation,"#e8ae68"]]){g.strokeStyle=color;g.beginPath();for(let x=0;x<c.width;x++){const a=Math.floor(x*arr.length/c.width),b=Math.max(a+1,Math.floor((x+1)*arr.length/c.width));let v=0;for(let j=a;j<b;j++)v=Math.max(v,arr[j]);const y=c.height-8-(c.height-16)*v/m;x?g.lineTo(x,y):g.moveTo(x,y)}g.stroke()}}
function teardown(s){
  for(const key of ["timer","armTimer","watchdog","speakerTimer"])clearTimeout(s[key]);
  if(s.media){
    s.media.onplaying=s.media.onended=s.media.onerror=null;
    try{s.media.pause();s.media.removeAttribute("src");s.media.load();s.media.remove()}catch{}
  }
  if(s.mediaUrl)URL.revokeObjectURL(s.mediaUrl);
  $("playMedia").hidden=true;$("playMedia").disabled=true;
  if(s.processor?.port){
    s.processor.port.onmessage=null;
    s.processor.port.close();
  }
  if(s.processor)s.processor.onaudioprocess=null;
  if(s.player)s.player.onended=null;
  for(const node of [s.player,s.processor,s.source,s.silent])try{node?.disconnect()}catch{}
  try{s.player?.stop()}catch{}
  s.stream?.getTracks().forEach(t=>{t.onended=t.onmute=null;t.stop()});
  if(s.ctx){
    s.ctx.onstatechange=null;
    try{void s.ctx.close().catch(()=>{})}catch{}
  }
  if(navigator.audioSession)try{navigator.audioSession.type="auto"}catch{}
}
function end(s){
  if(session!==s)return false;
  session=null;
  teardown(s);
  return true;
}
function fail(s,reason){
  if(!end(s))return;
  if(s.kind==="speaker"){
    speakerDone=false;
    $("speakerStatus").textContent=reason;
  }
  refreshStart();message(reason,true);
}
function inputBlock(s,block,frame){
  if(session!==s)return;
  // Before any output, let the input clock settle. These blocks are never recorded.
  if(s.warming){
    if(!block?.length)return;
    const consecutive=frame==null || s.warmNext==null || s.warmNext===frame;
    s.warmCount=consecutive?s.warmCount+1:1;
    if(frame!=null)s.warmNext=frame+block.length;
    if(s.warmCount>=4&&!s.track.muted){
      s.warming=false;
      clearTimeout(s.armTimer);
      try{
        if(s.outputRoute==="media")armMedia(s);else startOutput(s);
      }catch(e){fail(s,reportError(e))}
    }
    return;
  }
  if(!s.recording)return;
  if(!block?.length||block.length>8192||s.count+block.length>s.fs*9){
    fail(s,"Ogiltig eller för lång inspelning.");return;
  }
  if(frame!=null){
    if(s.next!=null&&frame!==s.next){fail(s,"Avbrott i mikrofonens ljuddata. Gör om mätningen.");return}
    s.next=frame+block.length;
  }
  s.count+=block.length;
  s.blocks.push(block);
  $("progress").value=Math.min(1,s.count/(5.5*s.fs));
}
async function setUpInput(s){
  const ctx=s.ctx;
  s.source=ctx.createMediaStreamSource(s.stream);
  if(ctx.audioWorklet && window.AudioWorkletNode){
    try{
      await ctx.audioWorklet.addModule("./scanit-input.js?v=1.4.1");
      if(session!==s)return;
      s.processor=new window.AudioWorkletNode(ctx,"scanit-input",{numberOfInputs:1,numberOfOutputs:1,
        channelCount:1,channelCountMode:"explicit",outputChannelCount:[1]});
      s.processor.port.onmessage=({data})=>inputBlock(s,data.samples,data.at);
      s.processor.onprocessorerror=()=>fail(s,"Ljudprocessorn stannade.");
      s.inputEngine="worklet";
    }catch{if(session!==s)return}
  }
  if(!s.processor){
    if(!ctx.createScriptProcessor)throw Error("Webbläsaren saknar stöd för ljudinsamling.");
    s.processor=ctx.createScriptProcessor(2048,1,1);
    s.inputEngine="legacy";
    s.processor.onaudioprocess=e=>{
      if((s.warming||s.recording)&&session===s)inputBlock(s,new Float32Array(e.inputBuffer.getChannelData(0)));
      e.outputBuffer.getChannelData(0).fill(0);
    };
  }
  s.silent=ctx.createGain();s.silent.gain.value=0;
  s.source.connect(s.processor);s.processor.connect(s.silent);s.silent.connect(ctx.destination);
}
function beginRecording(s){
  s.recording=true;s.started=performance.now();
  s.next=null;
  $("progress").hidden=false;
  s.ctx.onstatechange=()=>{if(s.ctx.state!=="running")fail(s,"Ljudsessionen avbröts.")};
  s.watchdog=setTimeout(()=>fail(s,"Ljuduppspelningen tog för lång tid."),8500);
  message("Spelar in. Håll telefonen stilla.");
}
function finish(s){
  if(session!==s)return;
  if(s.mode!=="passive"&&(!s.playbackEnded||(s.outputRoute==="media"&&!s.mediaPlayResolved))){
    fail(s,"Hela uppspelningen kunde inte bekräftas. Ingen analys sparades.");return;
  }
  if(s.ctx.state!=="running"||s.track.muted||s.track.readyState==="ended"){
    fail(s,"Mikrofonen var inte aktiv under hela testet.");return;
  }
  const elapsed=(performance.now()-s.started)/1000;
  const report=s.track.getSettings?.()||{};
  if(Object.keys(s.settings).some(k=>report[k]!==s.settings[k])){
    fail(s,"Ljudinställningarna ändrades under inspelningen. Gör om testet.");return;
  }
  if(s.count<s.fs*5.2||Math.abs(s.count/s.fs-elapsed)>.25){
    fail(s,"Ljuddata saknas eller är osynkroniserad. Gör om mätningen.");return;
  }
  end(s);
  try{
    const whole=new Float32Array(s.count);
    let at=0;for(const b of s.blocks){whole.set(b,at);at+=b.length}
    const trim=Math.max(0,Math.floor(((s.mediaStartedMs||0)-150)*s.fs/1000));
    const signal=whole.slice(trim);
    if(signal.length<s.fs*5.2||signal.length>s.fs*6.1)throw Error("Ogiltig längd efter startjustering.");
    const fs=s.fs,mode=s.mode;
    const source="live-browser-microphone";
    const analysis=mode==="diagnostic"?analyzeDiagnostic(signal,fs):mode==="pulse"?analyzePulseTest(signal,fs):
      mode==="sweep"?analyzeSweep(signal,fs):mode==="chirp"?analyze(signal,fs):carrierResult(signal,fs,source,mode);
    const plan=mode==="diagnostic"?{tones:diagnosticPlan(fs),referenceGain:.02,highFrequencyGain:.005}:
      mode==="chirp"?{startHz:16000,endHz:20000,durationMs:20,periodMs:125,digitalGain:.005}:
      mode==="carrier"?{carrierHz:21000,digitalGain:.005,durationSeconds:5}:
      mode==="passive"?null:{tones:mode==="sweep"?sweepPlan(fs):pulsePlan(fs),digitalGain:.005};
    saveCapture({...analysis,mode,source,trackSettings:s.settings,signal:plan,
      duration:signal.length/fs,physicalTargetUnverified:true,speakerOnlyHeard:s.speakerOnlyHeard,
      heardReference:"unknown",playbackEnded:s.playbackEnded,inputEngine:s.inputEngine,
      outputRoute:s.outputRoute,audioSessionType:s.audioSessionType,mediaPlayResolved:s.mediaPlayResolved,
      mediaStartedMs:s.mediaStartedMs,trimmedMs:1000*trim/fs},signal,fs);
  }catch(e){resetResult();message(reportError(e),true)}
  refreshStart();
}
function startOutput(s){
  beginRecording(s);
  if(s.mode!=="passive"){
    const fs=s.fs;
    let samples;
    switch(s.mode){
      case "diagnostic":samples=makeDiagnostic(fs);break;
      case "pulse":samples=makePulseTest(fs);break;
      case "sweep":samples=makeSweep(fs);break;
      case "carrier":samples=makeCarrier(fs);break;
      case "chirp":{
        const q=probe(fs);
        samples=new Float32Array(q.period*BURSTS);
        for(let i=0;i<BURSTS;i++)for(let j=0;j<q.samples.length;j++)samples[i*q.period+j]=q.samples[j]*.005;
        break;
      }
      default:throw Error("Okänt mätläge.");
    }
    const audio=s.ctx.createBuffer(1,samples.length,fs);
    audio.getChannelData(0).set(samples);
    s.player=s.ctx.createBufferSource();s.player.buffer=audio;s.player.connect(s.ctx.destination);
    s.player.onended=()=>{if(session===s)s.playbackEnded=true};
    s.player.start(s.ctx.currentTime+.1);
  }
  s.timer=setTimeout(()=>finish(s),5500);
}
function armMedia(s){
  s.mediaUrl=URL.createObjectURL(wav(makeDiagnostic(s.fs),s.fs));
  const media=s.media=document.createElement("audio");
  media.setAttribute("playsinline","");
  media.preload="auto";
  media.crossOrigin="anonymous";
  media.hidden=true;
  document.body.appendChild(media);
  media.onerror=()=>fail(s,"WAV-spelaren kunde inte ladda ljudet. Prova metod B.");
  media.onended=()=>{if(session===s)s.playbackEnded=true};
  media.onplaying=()=>{
    if(session!==s||!s.recording||s.mediaStartedMs!==undefined)return;
    s.mediaStartedMs=performance.now()-s.started;
    s.timer=setTimeout(()=>finish(s),5500);
  };
  media.src=s.mediaUrl;
  $("playMedia").hidden=$("playMedia").disabled=false;
  s.armTimer=setTimeout(()=>fail(s,"Ingen teststart på 30 sekunder. Mikrofonen stängdes."),30000);
  message("Mikrofonen är aktiv. Tryck på Spela testet.");
}
$("playMedia").onclick=()=>{
  const s=session;
  if(!s?.media||s.recording)return;
  clearTimeout(s.armTimer);$("playMedia").hidden=$("playMedia").disabled=true;
  try{
    beginRecording(s);
    s.media.play().then(()=>{if(session===s)s.mediaPlayResolved=true},()=>fail(s,"WAV-spelaren blockerades. Prova metod B."));
  }catch(e){fail(s,reportError(e))}
};
start.onclick=async()=>{
  if(session||reading||start.disabled||($("mode").value!=="passive"&&!$("ok").checked))return;
  const mode=$("mode").value;
  const s={kind:"test",mode,blocks:[],count:0,recording:false,speakerOnlyHeard:speakerObservation,
    outputRoute:mode==="diagnostic"?$("outputRoute").value:mode==="passive"?"none":"webaudio",playbackEnded:false};
  session=s;resetResult();refreshStart();message("Begär mikrofonåtkomst…");
  s.armTimer=setTimeout(()=>fail(s,"Tidsgräns för mikrofonstart. Försök igen."),30000);
  try{
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia||!Audio)throw Error("Öppna sidan via HTTPS med mikrofonstöd.");
    if(navigator.audioSession)try{navigator.audioSession.type=mode==="passive"?"auto":"play-and-record"}catch{}
    s.ctx=new Audio();
    await s.ctx.resume();if(session!==s)return;
    const stream=await navigator.mediaDevices.getUserMedia({video:false,audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false,channelCount:1}});
    if(session!==s){stream.getTracks().forEach(t=>t.stop());return}
    s.stream=stream;s.track=stream.getAudioTracks()[0];
    if(!s.track)throw Error("Ingen mikrofon hittades.");
    s.track.onended=()=>fail(s,"Mikrofonen kopplades från.");
    s.track.onmute=()=>{if(s.recording)fail(s,"Mikrofonen tystades. Gör om testet.")};
    if(s.ctx.state!=="running")await s.ctx.resume();
    if(session!==s)return;
    if(s.ctx.state!=="running")throw Error("Ljudkontexten kunde inte starta.");
    s.fs=s.ctx.sampleRate;probe(s.fs);
    s.audioSessionType=navigator.audioSession?.type??"unsupported";
    const actual=s.track.getSettings?.()||{};
    s.settings=Object.fromEntries(["sampleRate","channelCount","echoCancellation","noiseSuppression","autoGainControl"]
      .filter(k=>actual[k]!=null).map(k=>[k,actual[k]]));
    await setUpInput(s);if(session!==s)return;
    clearTimeout(s.armTimer);
    $("routeInfo").textContent=s.fs+" Hz · "+(s.inputEngine==="worklet"?"AudioWorklet":"kompatibilitetsläge")+
      (processingOff(s.settings)?" · ljudbehandling avstängd":" · ljudbehandlingen är inte bekräftat avstängd. Jämförelse med föremål är spärrad.");
    s.warming=true;
    s.warmCount=0;
    message("Kontrollerar att mikrofonen ger stabila ljuddata…");
    s.armTimer=setTimeout(()=>fail(s,"Inga stabila ljuddata. Kontrollera mikrofonen och försök igen."),5000);
    s.processor.port?.postMessage("record");
  }catch(e){fail(s,reportError(e))}
};
function cancelAll(reason){
  if(session)fail(session,reason);
  if(reading){importToken++;reading=false;refreshStart();message(reason,true)}
}
stop.onclick=()=>cancelAll("Avbrutet. Inget nytt resultat sparades.");
document.addEventListener("visibilitychange",()=>{if(document.hidden)cancelAll("Avbrutet när sidan doldes.")});
window.addEventListener("pagehide",()=>cancelAll("Sidan stängdes."));

let controls=[],targets=[],comparison=null;
function refreshComparison(){
 const used=last&&[...controls,...targets].some(r=>r.captureId===last.captureId);
 const available=comparisonReady(last)&&!used&&!session&&!reading;
 $("comparisonHint").textContent=last?.mode!=="chirp"?"Välj läget 40 svep för att samla en serie.":
   !processingOff(last.trackSettings)?"Jämförelsen kräver att ekosläckning, brusreducering och nivåreglering är bekräftat avstängda.":
   last.status!=="periodic-probe-observed"?"För få stabila svep för jämförelsen.":
   used?"Mätningen ingår redan i serien.":"Den här mätningen kan läggas till.";
 $("control").disabled=!available||controls.length>=3||targets.length>0;
 $("target").disabled=!available||controls.length!==3||targets.length>=3;
 $("control").textContent="Lägg till senaste som kontroll ("+controls.length+"/3)";
 $("target").textContent="Lägg till senaste som föremål ("+targets.length+"/3)";
}
function updateComparison(){
 refreshComparison();const c=$("diffPlot"),g=c.getContext("2d");g.clearRect(0,0,c.width,c.height);
 comparison=null;$("diffExport").disabled=true;
 $("diffReport").textContent=controls.length+" av 3 kontroller · "+targets.length+" av 3 föremålsmätningar";
 if(controls.length!==3||targets.length!==3)return;
 comparison=compareBench(controls,targets);$("diffExport").disabled=false;
 const labels={"repeatable-response-change":"Reproducerbar skillnad i respons (inte verifierat eko)","no-repeatable-change-established":"Ingen reproducerbar skillnad etablerad","insufficient-evidence":"Otillräckligt underlag"};
 $("diffReport").textContent=labels[comparison.status]+(comparison.reason?"\n"+comparison.reason:"")+(comparison.candidate?"\nRelativ tidsfördröjning: "+comparison.candidate.relativeLagMs.toFixed(2)+" ms":"");
 if(!comparison.baseline)return;
 for(const [a,color] of [[comparison.baseline,"#8ad9ce"],[comparison.target,"#e8ae68"]]){g.strokeStyle=color;g.beginPath();for(let x=0;x<c.width;x++){const i=Math.min(a.length-1,Math.floor(x*a.length/c.width)),y=c.height-8-(c.height-16)*Math.min(1,a[i]);x?g.lineTo(x,y):g.moveTo(x,y)}g.stroke()}
}
$("control").onclick=()=>{if(!$("control").disabled&&last){controls.push(last);updateComparison()}};
$("target").onclick=()=>{if(!$("target").disabled&&last){targets.push(last);updateComparison()}};
$("reset").onclick=()=>{controls=[];targets=[];updateComparison()};
$("diffExport").onclick=()=>comparison&&download("scanit-acoustic-differential.json",new Blob([JSON.stringify({result:comparison,controls,targets})],{type:"application/json"}));
function renderResult(result){if(result.mode==="diagnostic"){const c=$("plot"),g=c.getContext("2d");g.clearRect(0,0,c.width,c.height);$("plotLabel").textContent="Referenser: "+result.referenceCount+"/2 · "+(result.bestHz?"14 kHz kandidat":"Ingen verifierad högfrekvent kandidat")+" · kontroll "+(!result.referencePassed?"ej bedömbar":result.shamPassed?"utan detektion":"underkänd");const w=(c.width-20)/result.rows.length;g.font="18px system-ui";result.rows.forEach((r,i)=>{const x=10+i*w,h=r.repeatCount*32;g.fillStyle=r.detected?"#8ad9ce":"#e8ae68";g.fillRect(x+8,155-h,w-16,h);g.fillText(r.hz/1000+" kHz",x+8,177);g.fillText(r.repeatCount+"/4",x+8,199)});$("report").textContent=diagnosticMini(result);return;}else if(result.mode==="pulse"){const c=$("plot"),g=c.getContext("2d");g.clearRect(0,0,c.width,c.height);$("plotLabel").textContent="Referens: "+(result.referencePassed?"detekterad":"ej etablerad")+" · "+(result.bestHz?result.bestHz+" Hz kandidat":"ingen verifierad högfrekvent kandidat");const width=(c.width-20)/result.rows.length;g.font="18px system-ui";result.rows.forEach((r,i)=>{const x=10+i*width,h=r.repeatCount*44;g.fillStyle=r.detected?"#8ad9ce":"#e8ae68";g.fillRect(x+8,155-h,width-16,h);g.fillText(r.hz/1000+" kHz",x+8,177);g.fillText(r.repeatCount+"/3",x+8,199)});$("report").textContent=pulseMini(result);return;}else if(result.mode==="sweep"){const c=$("plot"),g=c.getContext("2d");g.clearRect(0,0,c.width,c.height);$("plotLabel").textContent="Frekvenstest: "+(result.bestHz?result.bestHz+" Hz har starkast detekterbar respons.":"Ingen frekvens etablerad.")+" Inte verifierade ekon.";const width=(c.width-20)/result.rows.length;g.font="13px system-ui";result.rows.forEach((r,i)=>{const x=10+i*width,h=Math.max(0,Math.min(130,r.contrastDb*3));g.fillStyle=r.detected?"#8ad9ce":"#e8ae68";g.fillRect(x+4,155-h,width-8,h);g.fillText((r.hz/1000)+"k",x+4,177);g.fillText(Math.round(r.contrastDb)+" dB",x+4,195)});$("report").textContent=sweepMini(result);return;}else if(result.mode==="chirp")draw(result);else if(result.status==="carrier-observed")drawCarrier(result);else{$("plot").getContext("2d").clearRect(0,0,$("plot").width,$("plot").height);$("plotLabel").textContent="Ingen etablerad 21 kHz-bärvåg. Fasgraf visas inte.";}$("report").textContent=JSON.stringify(compact(result),null,2)}
async function copyMini(items,whole=false){let value;try{value=tinyReport(items,whole)}catch(e){labStatus.textContent=e.message;return}const preview=$("miniPreview");preview.value=value;preview.hidden=false;try{await navigator.clipboard.writeText(value);labStatus.textContent="Mini kopierad: "+value.length+" tecken."}catch{preview.focus();preview.select();labStatus.textContent="Kopiera markerad minirapport manuellt ("+value.length+" tecken)."}}
function summarize(r){
  if(r.status==="clipping")return "Överstyrning. Mätningen underkändes.";
  if(r.mode==="diagnostic"){
    if(!r.referencePassed)return (r.referenceCount?"Bara en av två referenstoner kunde bekräftas.":"Ingen av referenstonerna kunde bekräftas.")+
      " Resultatet för 14 kHz kan inte bedömas. Prova den andra uppspelningsmetoden med samma volym.";
    if(!r.shamPassed)return "Kontrollen gav en träff i fel tidsfönster. Resultatet underkändes.";
    return r.bestHz?"Båda referenstonerna och båda 14 kHz-blocken registrerades. Signalen kan vara direktljud.":
      "Båda referenstonerna registrerades. 14 kHz kunde inte bekräftas.";
  }
  if(r.mode==="chirp")return r.burstCount+"/40 stabila svep. "+
    (r.status==="periodic-probe-observed"?"En återkommande signal registrerades. Separat eko är inte verifierat.":"Ingen tillräckligt stabil serie.");
  if(r.mode==="pulse"||r.mode==="sweep")return r.bestHz?"Tydligaste frekvens "+r.bestHz+" Hz.":"Ingen säker testfrekvens.";
  return (r.mode==="replay"?"Importerad fil. ":r.mode==="passive"?"Passiv mikrofon. ":"")+
    (r.status==="carrier-observed"?"En 21 kHz-bärvåg registrerades.":"Ingen tydlig 21 kHz-bärvåg.");
}
function showAB(){
  if(last?.mode!=="diagnostic")return;
  $("otherRoute").textContent="Testa metod "+(last.outputRoute==="media"?"B · Web Audio":"A · WAV-spelare");
  const all=records.map(r=>r.analysis).filter(r=>r.mode==="diagnostic");
  const items=["media","webaudio"].map((method,i)=>{
    const r=all.filter(x=>x.outputRoute===method).pop();
    return (i===0?"A":"B")+" · "+(r?r.referenceCount+"/2 referenser · "+(r.bestHz?"14 kHz registrerat":"14 kHz ej bekräftat"):"ej testad");
  });
  $("ab").textContent="Senaste försök i sessionen\n"+items.join("\n");
  $("ab").style.whiteSpace="pre-line";
}
$("otherRoute").onclick=()=>{
  if(session||last?.mode!=="diagnostic")return;
  $("mode").value="diagnostic";
  $("outputRoute").value=last.outputRoute==="media"?"webaudio":"media";
  refreshStart();
  start.scrollIntoView({block:"center"});
  if(!start.disabled)start.click();
};
function writeTest(test){
  latestTest=test;saved=test;
  try{
    const json=JSON.stringify(test);
    if(json.length>30000)throw Error("För stor testfil");
    localStorage.setItem(TEST_KEY,json);storageBlocked=false;
  }catch{storageBlocked=true}
}
function saveCapture(result,data,fs){
  if(records.length>=12||usedBytes()+data.byteLength>SESSION_BYTES)throw Error("Sessionen är full. Exportera och rensa den först.");
  result.timestamp=new Date().toISOString();
  result.captureId=crypto.randomUUID();
  result.spectrum=["sweep","pulse","diagnostic"].includes(result.mode)?null:spectrum(data,fs);
  result.phaseInterpretationAllowed=result.status==="carrier-observed";
  if(result.phaseInterpretationAllowed){
    result.phaseExperiment=phaseExperiment(result);
    result.phaseInterpretationAllowed=(result.phaseExperiment?.validFrames??0)>0;
  }
  const record=captureRecord(result,data,fs);
  if(result.mode!=="passive"&&result.source==="live-browser-microphone"){
    record.test=makeTestDocument(record);
  }
  raw=data;rate=fs;last=result;
  records.push(record);
  if(record.test)writeTest(record.test);
  $("result").hidden=false;
  $("verdict").textContent=summarize(result);
  $("bandReport").textContent=result.spectrum?result.spectrum.bands.map(b=>b.fromHz+"–"+b.toHz+" Hz  "+b.percent.toFixed(3)+" %").join("\n"):"";
  renderResult(result);showAB();
  if(result.phaseExperiment){
    $("bandReport").textContent+="\nAnvändbara fasfönster efter trendborttagning  "+result.phaseExperiment.validFrames+"/"+result.frames.length+
      "\nIngen separat störreferens. Fasdata i analysfilen kan bero på direktljud, rörelse eller andra ljudkällor.";
  }
  if(result.mode==="chirp")$("comparisonPanel").open=true;
  message(result.mode==="replay"?"Den lokala filen analyserades.":"Mätningen är klar.");
}
$("heardReference").onchange=()=>{
  const test=currentTest(),value=$("heardReference").value;
  if(test?.analysis.mode!=="diagnostic"||!["unknown","yes","no","unsure"].includes(value))return;
  last.heardReference=test.analysis.heardReference=value;
  writeTest(test);renderResult(last);showTest();
};
function testFile(test,previous=false){
  return new File([JSON.stringify(test,null,2)],(previous?"scanit-tidigare-":"scanit-")+test.appVersion+"-"+test.timestamp.replace(/[:.]/g,"-")+".json",{type:"application/json"});
}
function downloadTest(test,previous=false){
  if(!test)return;
  const file=testFile(test,previous);download(file.name,file);
}
$("previousFile").onclick=()=>{if(!$("previousFile").disabled)downloadTest(saved,true)};
$("downloadTest").onclick=()=>downloadTest(currentTest());
$("shareTest").onclick=async()=>{
  const test=currentTest();if(!test)return;
  const f=testFile(test);
  try{
    if(navigator.share&&navigator.canShare?.({files:[f]})){
      await navigator.share({files:[f]});return;
    }
  }catch(e){if(e.name==="AbortError")return}
  if(test===currentTest())downloadTest(test);
};
$("eraseTest").onclick=()=>{
  if(session||reading||!window.confirm("Radera den sparade testfilen? Mätningar i den öppna sessionen finns kvar tills du rensar den."))return;
  try{localStorage.removeItem(TEST_KEY);storageBlocked=false}
  catch{showTest("Webbläsaren kunde inte radera filen.");return}
  latestTest=saved=null;showTest("Sparad testfil raderad.");
};
$("copyLatest").onclick=()=>last&&copyMini([last]);
$("copyAll").onclick=()=>records.length&&copyMini(records,true);
$("testBundle").onclick=()=>{
  const tests=records.filter(r=>r.test).map(r=>r.test);
  if(tests.length)download("scanit-tester-1.4.1.json",new Blob([JSON.stringify({schema:"scanit.bench-series.v1",rawAudioIncluded:false,tests})],{type:"application/json"}));
};
$("bundle").onclick=()=>{
  if(!records.length||!window.confirm("Exportera råljud från hela sessionen? Ljudet kan innehålla privata samtal."))return;
  const data=buildBundle(records.map(({analysis,rawAudio})=>({analysis,rawAudio})),controls,targets,comparison);
  download("scanit-acoustic-session.json",new Blob([JSON.stringify(data)],{type:"application/json"}));
};
$("clearAll").onclick=()=>{
  if(session||reading||!window.confirm("Rensa mätningar och råljud i den öppna sessionen?"))return;
  importToken++;records=[];controls=[];targets=[];
  speakerDone=false;speakerObservation="unknown";$("speakerHeard").value="unknown";
  $("speakerStatus").textContent="Högtalaren är inte testad.";
  resetResult();updateComparison();refreshStart();message(saved?"Sessionen rensad. En separat testfil finns kvar.":"Sessionen är rensad.");
};
$("import").onchange=async()=>{
  const f=$("import").files?.[0];$("import").value="";
  if(!f||reading||session||records.length>=12)return;
  const token=++importToken;reading=true;resetResult();refreshStart();message("Läser WAV-filen lokalt…");
  try{
    if(f.size>MAX_WAV_BYTES)throw Error("Max 8 MiB för en WAV-fil.");
    const bytes=await f.arrayBuffer();if(token!==importToken)return;
    const w=decodeWav(new Uint8Array(bytes));
    const r=carrierResult(w.samples,w.sampleRate,"local-import-unverified","replay");
    saveCapture(r,w.samples,w.sampleRate);
    $("result").scrollIntoView?.({block:"start"});
  }catch(e){if(token===importToken)message(reportError(e),true)}
  finally{if(token===importToken){reading=false;refreshStart()}}
};
let speakerDone=false;
$("speakerTest").onclick=async()=>{
  if(session||reading||!$("ok").checked)return;
  const s={kind:"speaker"};session=s;speakerDone=false;speakerObservation="unknown";
  $("speakerHeard").value="unknown";refreshStart();
  s.speakerTimer=setTimeout(()=>fail(s,"Högtalartestet slutfördes inte."),4000);
  try{
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)throw Error("Web Audio saknas.");
    if(navigator.audioSession)try{navigator.audioSession.type="playback"}catch{}
    const ctx=s.ctx=new Audio();
    await ctx.resume();if(session!==s)return;
    if(ctx.state!=="running")throw Error("Ljudkontexten startade inte.");
 const fs=ctx.sampleRate,data=ctx.createBuffer(1,Math.round(fs),fs),out=data.getChannelData(0);
 for(const t0 of [.10,.55]){const a=Math.round(fs*t0),b=a+Math.round(fs*.24);for(let i=a;i<b;i++){const t=(i-a)/fs,w=Math.min(1,t/.025,(b-i)/fs/.025);out[i]=.02*w*Math.sin(2*Math.PI*1000*t);}}
    const player=s.player=ctx.createBufferSource();
    player.buffer=data;player.connect(ctx.destination);
    $("speakerStatus").textContent="Spelar två korta toner utan mikrofon.";
    player.onended=()=>{
      if(!end(s))return;speakerDone=true;
      $("speakerStatus").textContent="Uppspelningen är avslutad. Ange om du hörde tonerna.";
      refreshStart();message("Fortsätt med mikrofontestet.");
    };
    player.start(ctx.currentTime+.05);
  }catch(e){fail(s,reportError(e))}
};
$("speakerHeard").onchange=()=>{speakerObservation=$("speakerHeard").value;$("speakerStatus").textContent=speakerObservation==="yes"?"Högtalaren hördes utan mikrofon. Fortsätt med AUTO.":speakerObservation==="no"?"Ingen hörbar ton. Kontrollera medieljud, ljudutgång och Safari.": "Högtalarobservation registrerad.";};
$("selfTest").onclick=async()=>{
  if(session||reading)return;
  reading=true;refreshStart();$("selfReport").textContent="Kontrollerar kända digitala signaler…";
  const token=++importToken;
  try{
    await new Promise(resolve=>setTimeout(resolve,30));
    if(token!==importToken)return;
    const checks=runBenchChecks();
    $("selfReport").textContent=checks.map(c=>(c.ok?"✓ ":"× ")+c.name).join("\n")+"\nSyntetiska testdata. Ingen fysisk ljudkontroll.";
  }catch(e){$("selfReport").textContent=reportError(e)}
  finally{if(token===importToken){reading=false;refreshStart()}}
};
window.addEventListener("storage",e=>{
  if(e.key!==TEST_KEY&&e.key!==null)return;
  saved=null;latestTest=null;showTest("Lagringen ändrades i en annan flik. Ingen tidigare fil är vald.");
});
try{
  const prev=JSON.parse(localStorage.getItem(TEST_KEY)||"null");
  if(prev?.schema==="scanit.bench-test.v2"&&prev.rawAudioIncluded===false&&prev.analysis?.mode&&
    typeof prev.timestamp==="string"&&Number.isFinite(Date.parse(prev.timestamp))&&/^[0-9.]+$/.test(prev.appVersion))saved=prev;
}catch{storageBlocked=true}
updateComparison();refreshStart();message("Redo. Ingen mikrofon är aktiv.");
