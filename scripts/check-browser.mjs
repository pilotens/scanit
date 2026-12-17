import { chromium, webkit } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import assert from "node:assert/strict";
const files=["acoustic-mvp.html","acoustic-dsp.js","acoustic-lab.js","scanit-input.js"];
const server=createServer((req,res)=>{
  const path=new URL(req.url,"http://localhost").pathname;
  const file=files.find(f=>path==="/scanit/"+f);
  if(!file){res.writeHead(404);res.end();return}
  res.writeHead(200,{"content-type":(file.endsWith(".html")?"text/html":"text/javascript")+"; charset=utf-8"});
  res.end(readFileSync(new URL("../public/"+file,import.meta.url)));
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
try{
 const engine=process.env.SCANIT_WEBKIT==="1"?webkit:chromium;
 const isChrome=engine===chromium;
 const installed=existsSync("/usr/bin/google-chrome");
 const browser=await engine.launch(isChrome?{
  ...(installed?{channel:"chrome"}:{}),
  args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream","--mute-audio"]
 }:{});
 try {
  const page=await browser.newPage({viewport:{width:375,height:812},deviceScaleFactor:2,isMobile:true});
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  page.setDefaultTimeout(15000);
  await page.goto("http://127.0.0.1:"+server.address().port+"/scanit/acoustic-mvp.html?v=1.4.1");
  const width=()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth);
  assert.deepEqual(errors,[]);
  assert.ok(await width(),"mobile layout overflow");
  assert.ok(await page.isDisabled("#start"));
  await page.evaluate(()=>document.querySelector("#selfTest").closest("details").open=true);
  await page.click("#selfTest");
  await page.waitForFunction(()=>document.querySelector("#selfReport").textContent.includes("Syntetiska testdata"));
  assert.equal((await page.textContent("#selfReport")).split("✓").length-1,5);
  // Same dimensions as the upstream WAV. Generated locally; never download recordings in CI.
  const pcm=Buffer.alloc(3962148);
  pcm.write("RIFF",0);pcm.writeUInt32LE(pcm.length-8,4);pcm.write("WAVEfmt ",8);pcm.writeUInt32LE(16,16);
  pcm.writeUInt16LE(1,20);pcm.writeUInt16LE(1,22);pcm.writeUInt32LE(48000,24);pcm.writeUInt32LE(96000,28);
  pcm.writeUInt16LE(2,32);pcm.writeUInt16LE(16,34);pcm.write("data",36);pcm.writeUInt32LE(pcm.length-44,40);
  for(let i=44;i<pcm.length;i+=2)pcm.writeInt16LE(Math.round(1000*Math.sin(Math.PI*21000*(i-44)/48000)),i);
  await page.setInputFiles("#import",{name:"fixture.wav",mimeType:"audio/wav",buffer:pcm});
  await page.waitForFunction(()=>document.querySelector("#verdict").textContent.includes("bärvåg registrerades"));
  assert.ok(await page.isDisabled("#shareTest"),"file import cannot be shared as live device data");
  assert.ok(await width(),"result overflow");
  if(isChrome){
    await page.check("#ok");
    await page.click("#speakerTest");
    await page.waitForFunction(()=>!document.querySelector("#speakerHeard").disabled);
    await page.selectOption("#speakerHeard","unsure");
    for(const route of ["media","webaudio"]){
      await page.selectOption("#outputRoute",route);
      await page.click("#start");
      if(route==="media")await page.click("#playMedia");
      await page.waitForFunction(()=>!document.querySelector("#downloadTest").disabled).catch(async e=>{
        throw Error("No saved "+route+" result: "+await page.textContent("#status")+" "+errors.join(", ")+" "+e.message);
      });
      const test=await page.evaluate(()=>JSON.parse(localStorage.getItem("scanit.latest.bench.v2")));
      assert.equal(test.appVersion,"1.4.1");
      assert.equal(test.analysis.outputRoute,route);
      assert.equal(test.analysis.inputEngine,"worklet");
      assert.ok(test.analysis.playbackEnded);
      assert.equal(test.analysis.bestHz,null,"independent fake microphone should not validate output");
      assert.equal(test.rawAudioIncluded,false);
      assert.ok(await width(),"AUTO result overflow");
      console.log("Chrome synthetic microphone",route,test.analysis.status,test.analysis.inputEngine);
    }
    await page.selectOption("#outputRoute","media");
    await page.click("#start");await page.waitForSelector("#playMedia");await page.click("#stop");
    assert.ok(await page.isDisabled("#downloadTest"));
    assert.ok(await page.isDisabled("#heardReference"));
    await page.reload();assert.ok(await page.isDisabled("#shareTest"));
    assert.ok(await page.isVisible("#oldTest"));
  }
  // Route the actual decoded media and Web Audio buffers to a virtual MediaStream.
  // This is a digital loopback. No acoustic path, device permission or human is involved.
  {
    await page.evaluate(()=>{
      let current,mic;
      const Context=window.AudioContext;
      window.AudioContext=class extends Context{
        constructor(...args){super(...(window.benchRate?[{sampleRate:window.benchRate}]:args));current=this;}
        createBufferSource(){
          const player=super.createBufferSource();
          if(mic)player.connect(mic);
          return player;
        }
      };
      // Pin the mock on navigator. Some engines release and recreate a MediaDevices wrapper.
      Object.defineProperty(navigator,"mediaDevices",{configurable:true,value:{
        getUserMedia:async()=>{
          mic=current.createMediaStreamDestination();
          return mic.stream;
        }
      }});
      // Attach the virtual output before the media element loads or prebuffers its WAV.
      const create=document.createElement.bind(document);
      document.createElement=function(tag,...args){
        const el=create(tag,...args);
        if(tag==="audio"){
          const source=current.createMediaElementSource(el);
          el.loopbackSource=source;
          source.connect(current.destination);
          source.connect(mic);
        }
        return el;
      };
      const explain=window.reportError;
      window.reportError=e=>explain(e)+" ["+e.name+" "+e.message+" "+e.stack+"]";
    });
    await page.check("#ok");
    let failed=false;
    const cases=isChrome?[["webaudio",0],["media",0]]:[["webaudio",0],["media",0],["media",48000],["media",44100]];
    for(const [route,rateOverride] of cases){
      await page.evaluate(hz=>{window.benchRate=hz},rateOverride);
      await page.selectOption("#outputRoute",route);
      await page.click("#start");
      if(route==="media")await page.click("#playMedia").catch(async e=>{throw Error("Not armed: "+await page.textContent("#status")+" "+e.message)});
      await page.waitForFunction(()=>!document.querySelector("#downloadTest").disabled).catch(async e=>{
        throw Error("Loopback "+route+" did not finish: "+await page.textContent("#status")+" "+errors.join(", ")+" "+e.message);
      });
      const test=await page.evaluate(()=>JSON.parse(localStorage.getItem("scanit.latest.bench.v2")));
      const r=test.analysis;
      console.log(engine.name(),"digital loopback",route,r.status,r.referenceCount,r.bestHz,r.alignmentMs,r.inputEngine,
        r.zeroFraction,r.rms,r.mediaStartedMs,r.rows.map(x=>[x.hz,x.repeatCount,Math.round(x.contrastDb)]));
      if(r.bestHz!==14000||r.referenceCount!==2||!r.playbackEnded||!r.shamPassed||r.outputRoute!==route){
        failed=true;
        // Only exercise this on the local, synthetic source. No sample values leave the page.
        const timings=await page.evaluate(()=>{
          if(!location.hostname.startsWith("127.")||!window.isSecureContext)return [];
          const step=Math.round(rate*.01),ranges=[];
          let active=null;
          for(let index=0;index+step<=raw.length;index+=step){
            let energy=0,zeros=0;
            for(let k=index;k<index+step;k++){
              energy+=raw[k]**2;
              if(k&&raw[k-1]<=0&&raw[k]>0)zeros++;
            }
            if(Math.sqrt(energy/step)<.001){active=null;continue}
            const hz=Math.round(zeros*rate/step/100)*100;
            if(!active||Math.abs(hz-active.hz)>550){
              active={t:Math.round(index*1000/rate),length:0,hz};ranges.push(active);
            }
            active.length+=10;
          }
          return ranges.slice(0,40);
        });
        console.log("Virtual test signal windows",r.sampleRate,rateOverride,JSON.stringify(timings));
      }
    }
    assert.equal(failed,false,"all virtual signals must be recognized");
  }
  assert.deepEqual(errors,[]);
  console.log(engine.name(),"mobile UI, offline controls, replay and lifecycle checks passed");
 }finally{await browser.close()}
}finally{server.closeAllConnections();server.close()}
