import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { setTimeout as sleep } from 'node:timers/promises';
const base=new URL(process.env.PAGES_URL || 'https://pilotens.github.io/scanit/');
assert.equal(base.protocol,"https:");
const paths=["acoustic-mvp.html","acoustic-dsp.js","acoustic-lab.js","scanit-input.js"];
async function read(path){
  const u=new URL(path,base);
  u.searchParams.set("v","1.4.1");
  const res=await fetch(u,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!res.ok)throw Error(path+" returned "+res.status);
  return res.text();
}
for(let attempt=1;attempt<=6;attempt++){
  try {
    await Promise.all(paths.map(async path=>{
      const expected=readFileSync(new URL("../public/"+path,import.meta.url),"utf8");
      const actual=await read(path);
      if(actual!==expected)throw Error(path+" differs from checked out source");
    }));
    assert.ok((await read("")).includes("Öppna ljudlabbet"),"lab missing on home screen");
    console.log("Published dashboard, acoustic HTML, detector, interface and AudioWorklet verified");
    break;
  }catch(error){
    if(attempt===6)throw error;
    console.log("Waiting for Pages",attempt,error.message);
    await sleep(10000);
  }
}
